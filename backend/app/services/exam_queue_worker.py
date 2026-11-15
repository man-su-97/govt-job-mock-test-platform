from __future__ import annotations

import asyncio
import logging
import traceback
import uuid
from typing import Optional

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.base import utc_now
from app.db.models.exam import Exam, ExamQuestion
from app.db.models.question import Question, QuestionRevision, QuestionOption
from app.db.models.queue import ExamProcessingQueue
from app.db.session import async_session_factory
from app.services.ai_ingestion_service import (
    generate_ai_solution,
    generate_ai_solution_and_bilingual_fill,
)

logger = logging.getLogger("exam_queue_worker")


async def enqueue_exam_processing(
    db: AsyncSession,
    exam_id: uuid.UUID,
    explicit_api_key: Optional[str] = None,
) -> ExamProcessingQueue:
    """
    Creates a PENDING row in ExamProcessingQueue if no active job exists for the exam.
    Updates the Exam.ai_processing_status to PENDING.
    """
    # Check if there is already an active (PENDING or PROCESSING) job
    existing_job_stmt = (
        select(ExamProcessingQueue)
        .where(
            ExamProcessingQueue.exam_id == exam_id,
            ExamProcessingQueue.status.in_(["PENDING", "PROCESSING"]),
        )
        .order_by(ExamProcessingQueue.created_at.desc())
        .limit(1)
    )
    existing_res = await db.execute(existing_job_stmt)
    existing_job = existing_res.scalar_one_or_none()

    if existing_job:
        logger.info(
            "Exam %s already has an active queue job %s (status: %s)",
            exam_id,
            existing_job.id,
            existing_job.status,
        )
        return existing_job

    job = ExamProcessingQueue(
        id=uuid.uuid4(),
        exam_id=exam_id,
        status="PENDING",
        explicit_api_key=explicit_api_key,
    )
    db.add(job)

    exam = await db.get(Exam, exam_id)
    if exam:
        exam.ai_processing_status = "PENDING"

    await db.commit()
    await db.refresh(job)
    logger.info("Enqueued exam %s for AI solution pre-generation (job_id: %s)", exam_id, job.id)
    return job


async def process_next_queued_job(session_factory=async_session_factory) -> bool:
    """
    Pessimistically picks up the oldest PENDING job from ExamProcessingQueue
    using SELECT ... FOR UPDATE SKIP LOCKED.
    Executes the batch derivation and marks the job as COMPLETED or FAILED.
    Returns True if a job was found and processed, False otherwise.
    """
    job_id: Optional[uuid.UUID] = None
    exam_id: Optional[uuid.UUID] = None
    api_key: Optional[str] = None

    # Step 1: Lock the oldest PENDING row and transition it to PROCESSING
    async with session_factory() as db:
        # Determine dialect to safely use skip_locked where supported
        is_postgres = True
        try:
            bind = db.bind
            if bind and bind.dialect.name != "postgresql":
                is_postgres = False
        except Exception:
            is_postgres = True

        stmt = (
            select(ExamProcessingQueue)
            .where(ExamProcessingQueue.status == "PENDING")
            .order_by(ExamProcessingQueue.created_at.asc())
            .limit(1)
        )
        if is_postgres:
            stmt = stmt.with_for_update(skip_locked=True)
        else:
            stmt = stmt.with_for_update()

        res = await db.execute(stmt)
        job = res.scalar_one_or_none()

        if not job:
            return False

        job_id = job.id
        exam_id = job.exam_id
        api_key = job.explicit_api_key

        job.status = "PROCESSING"
        job.updated_at = utc_now()

        exam = await db.get(Exam, exam_id)
        if exam:
            exam.ai_processing_status = "IN_PROGRESS"

        await db.commit()

    logger.info("Picked up job %s for exam %s. Status set to PROCESSING.", job_id, exam_id)

    # Step 2: Execute question batching with error safety
    try:
        await _execute_exam_question_derivations(exam_id=exam_id, explicit_api_key=api_key)

        # Mark job as COMPLETED
        async with session_factory() as db:
            completed_job = await db.get(ExamProcessingQueue, job_id)
            if completed_job:
                completed_job.status = "COMPLETED"
                completed_job.updated_at = utc_now()

            completed_exam = await db.get(Exam, exam_id)
            if completed_exam:
                completed_exam.ai_processing_status = "COMPLETED"

            await db.commit()
            logger.info("Successfully completed AI solution job %s for exam %s", job_id, exam_id)

    except Exception as exc:
        stack_trace = traceback.format_exc()
        logger.error(
            "Failed processing AI solution job %s for exam %s: %s\n%s",
            job_id,
            exam_id,
            exc,
            stack_trace,
        )

        async with session_factory() as db:
            failed_job = await db.get(ExamProcessingQueue, job_id)
            if failed_job:
                failed_job.status = "FAILED"
                failed_job.error_log = stack_trace
                failed_job.updated_at = utc_now()

            failed_exam = await db.get(Exam, exam_id)
            if failed_exam:
                failed_exam.ai_processing_status = "FAILED"

            await db.commit()

    return True


def question_needs_processing(rev: QuestionRevision) -> bool:
    """
    Determines if a question requires AI processing:
    - Missing or empty solution in English or Bengali
    - Missing or empty statement in English or Bengali
    - Statements are identical (copy-pasted across languages)
    - Any option missing English or Bengali text
    """
    has_sol = bool(
        (rev.explanation_en and rev.explanation_en.strip())
        or (rev.explanation_bn and rev.explanation_bn.strip())
    )
    if not has_sol:
        return True

    st_en = (rev.statement_en or "").strip()
    st_bn = (rev.statement_bn or "").strip()
    if not st_en or not st_bn:
        return True
    if st_en.lower() == st_bn.lower():
        return True

    for opt in rev.options:
        opt_en = (opt.text_en or "").strip()
        opt_bn = (opt.text_bn or "").strip()
        if not opt_en or not opt_bn:
            return True
        if opt_en.lower() == opt_bn.lower() and not opt_en.replace(".", "").isdigit():
            return True

    return False


async def _execute_exam_question_derivations(
    exam_id: uuid.UUID,
    explicit_api_key: Optional[str] = None,
) -> None:
    """
    Iterates through questions for an exam, finding those lacking solutions or bilingual translations,
    and runs unified AI derivation & gap filling using asyncio.Semaphore(3) and Gemini 1.5 Flash.
    """
    async with async_session_factory() as db:
        exam = await db.get(Exam, exam_id)
        if not exam:
            logger.warning("Exam %s not found during queue derivation execution", exam_id)
            return

        query = (
            select(ExamQuestion)
            .options(
                selectinload(ExamQuestion.question)
                .selectinload(Question.revisions)
                .selectinload(QuestionRevision.options)
            )
            .where(ExamQuestion.exam_id == exam_id)
            .order_by(ExamQuestion.order_index)
        )
        res = await db.execute(query)
        eq_list = res.scalars().all()

        total_q = len(eq_list)
        exam.ai_total_questions = total_q

        questions_to_process = []
        already_processed = 0
        for eq in eq_list:
            q = eq.question
            rev = q.revisions[0] if q.revisions else None
            if not rev:
                continue
            if not question_needs_processing(rev):
                already_processed += 1
            else:
                questions_to_process.append(rev)

        exam.ai_processed_questions = already_processed
        await db.commit()

        if not questions_to_process:
            logger.info("All %d questions in exam %s already have complete bilingual solutions & text.", total_q, exam_id)
            return

        sem = asyncio.Semaphore(3)

        async def process_single_question(rev: QuestionRevision):
            async with sem:
                try:
                    options_data = [
                        {
                            "key": opt.option_key,
                            "text_en": opt.text_en or "",
                            "text_bn": opt.text_bn or "",
                            "is_correct": opt.is_correct,
                        }
                        for opt in sorted(rev.options, key=lambda o: o.option_key)
                    ]
                    correct_opt = next((o for o in rev.options if o.is_correct), None)
                    correct_key = correct_opt.option_key if correct_opt else "A"

                    ai_data = await generate_ai_solution_and_bilingual_fill(
                        statement_en=rev.statement_en,
                        statement_bn=rev.statement_bn,
                        options_data=options_data,
                        correct_key=correct_key,
                        explicit_api_key=explicit_api_key,
                    )

                    async with async_session_factory() as inner_db:
                        target_rev_res = await inner_db.execute(
                            select(QuestionRevision)
                            .options(selectinload(QuestionRevision.options))
                            .where(QuestionRevision.id == rev.id)
                        )
                        target_rev = target_rev_res.scalar_one_or_none()
                        if target_rev:
                            # 1. Update step-by-step solutions ONLY if not already present
                            sol_en = ai_data.get("solution_en") or ai_data.get("explanation_en")
                            sol_bn = ai_data.get("solution_bn") or ai_data.get("explanation_bn")
                            if sol_en and (not target_rev.explanation_en or not target_rev.explanation_en.strip()):
                                target_rev.explanation_en = sol_en
                            if sol_bn and (not target_rev.explanation_bn or not target_rev.explanation_bn.strip()):
                                target_rev.explanation_bn = sol_bn

                            # 2. Update Statements (Bilingual Gap Filling) ONLY if missing or empty
                            trans_st_en = ai_data.get("translated_statement_en")
                            trans_st_bn = ai_data.get("translated_statement_bn")

                            if trans_st_en and (not target_rev.statement_en or not target_rev.statement_en.strip()):
                                target_rev.statement_en = trans_st_en.strip()
                            if trans_st_bn and (not target_rev.statement_bn or not target_rev.statement_bn.strip()):
                                target_rev.statement_bn = trans_st_bn.strip()

                            # Disambiguate identical copy-pasted statements
                            if target_rev.statement_en and target_rev.statement_bn and (target_rev.statement_en.strip().lower() == target_rev.statement_bn.strip().lower()):
                                if trans_st_bn and not any(ord(c) >= 0x0980 and ord(c) <= 0x09FF for c in target_rev.statement_bn):
                                    target_rev.statement_bn = trans_st_bn.strip()
                                elif trans_st_en and any(ord(c) >= 0x0980 and ord(c) <= 0x09FF for c in target_rev.statement_en):
                                    target_rev.statement_en = trans_st_en.strip()

                            # 3. Update Options (Bilingual Gap Filling)
                            trans_opts_en = ai_data.get("translated_options_en") or {}
                            trans_opts_bn = ai_data.get("translated_options_bn") or {}

                            def extract_opt_val(source, key: str, index: int) -> Optional[str]:
                                if isinstance(source, dict):
                                    val = source.get(key) or source.get(key.lower()) or source.get(str(index))
                                    return str(val).strip() if val is not None else None
                                elif isinstance(source, list) and 0 <= index < len(source):
                                    val = source[index]
                                    return str(val).strip() if val is not None else None
                                return None

                            for idx, opt in enumerate(sorted(target_rev.options, key=lambda o: o.option_key)):
                                opt_key = opt.option_key
                                new_en = extract_opt_val(trans_opts_en, opt_key, idx)
                                new_bn = extract_opt_val(trans_opts_bn, opt_key, idx)

                                if new_en and (not opt.text_en or not opt.text_en.strip()):
                                    opt.text_en = new_en
                                if new_bn and (not opt.text_bn or not opt.text_bn.strip()):
                                    opt.text_bn = new_bn

                                # Handle copy-pasted options
                                if opt.text_en and opt.text_bn and (opt.text_en.strip().lower() == opt.text_bn.strip().lower()):
                                    if new_bn and not any(ord(c) >= 0x0980 and ord(c) <= 0x09FF for c in opt.text_bn):
                                        opt.text_bn = new_bn
                                    elif new_en and any(ord(c) >= 0x0980 and ord(c) <= 0x09FF for c in opt.text_en):
                                        opt.text_en = new_en

                        target_exam = await inner_db.get(Exam, exam_id)
                        if target_exam:
                            target_exam.ai_processed_questions += 1
                        await inner_db.commit()
                except Exception as e:
                    logger.error("Error generating AI solution & translation for revision %s: %s", rev.id, e)

        tasks = [process_single_question(rev) for rev in questions_to_process]
        await asyncio.gather(*tasks, return_exceptions=True)


async def run_exam_queue_worker(poll_interval: int = 10) -> None:
    """
    Background worker loop for FastAPI lifespan.
    Polls ExamProcessingQueue every `poll_interval` seconds for PENDING jobs.
    """
    logger.info("ExamProcessingQueue background worker started (interval: %ds).", poll_interval)
    while True:
        try:
            processed = await process_next_queued_job()
            # If a job was processed, sleep a short tick before checking for the next job;
            # otherwise wait the full poll interval.
            await asyncio.sleep(1 if processed else poll_interval)
        except asyncio.CancelledError:
            logger.info("ExamProcessingQueue background worker received cancellation signal. Exiting.")
            break
        except Exception as exc:
            logger.error("Unexpected error in ExamProcessingQueue worker loop: %s", exc)
            await asyncio.sleep(poll_interval)
