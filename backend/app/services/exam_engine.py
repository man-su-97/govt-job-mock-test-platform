import inspect
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import List, Optional, Tuple, Union
from fastapi import HTTPException, status
from sqlalchemy import select, and_, or_, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import (
    ExamExpiredException,
    ForbiddenException,
    NotFoundException,
    StaleVersionConflictException,
)
from app.db.base import utc_now
from app.db.models.exam import Exam, ExamQuestion
from app.db.models.attempt import ExamAttempt, AttemptAnswer, AttemptResult
from app.db.models.question import Question, QuestionRevision, QuestionOption
from app.db.models.user import User
from app.services.wallet_service import WalletService
from app.schemas.attempt import (
    AnswerAutosaveRequest,
    AnswerAutosaveResponse,
    AttemptResultDetailResponse,
    AttemptStartResponse,
    AttemptSubmitResponse,
    BatchAnswerSyncRequest,
    BatchAnswerSyncResponse,
    GuestAttemptClaimRequest,
    GuestAttemptClaimResponse,
    QuestionInAttempt,
    SavedAnswerState,
)
from app.schemas.question import (
    QuestionOptionPublic,
    QuestionOptionReview,
    QuestionReviewDetail,
)


class ExamEngineService:
    def __init__(self, db: AsyncSession):
        self.db = db

    @staticmethod
    def _extract_constraint_name(exc: IntegrityError) -> Optional[str]:
        """
        Extracts the exact constraint name from a SQLAlchemy IntegrityError across
        asyncpg, psycopg2, psycopg3, or exact string match fallback.
        Returns the constraint name if found, else None.
        """
        orig = getattr(exc, "orig", None)
        if orig is not None:
            # asyncpg directly exposes .constraint_name on PostgresError
            constraint = getattr(orig, "constraint_name", None)
            if constraint:
                return str(constraint)

            # asyncpg wrapped in __cause__
            cause = getattr(orig, "__cause__", None)
            if cause is not None:
                constraint = getattr(cause, "constraint_name", None)
                if constraint:
                    return str(constraint)

            # psycopg2 / psycopg3 diagnostic record
            diag = getattr(orig, "diag", None)
            if diag is not None:
                constraint = getattr(diag, "constraint_name", None)
                if constraint:
                    return str(constraint)

        # Fallback: check if the exact constraint name is explicitly cited in the exception representation
        # (e.g. asyncpg or mock error strings: 'unique constraint "uq_exam_attempts_user_exam_in_progress"')
        TARGET_CONSTRAINT = "uq_exam_attempts_user_exam_in_progress"
        err_msg = str(exc)
        if TARGET_CONSTRAINT in err_msg:
            return TARGET_CONSTRAINT

        return None

    async def start_or_resume_attempt(
        self,
        exam_id: Union[uuid.UUID, str],
        user_id: uuid.UUID,
        mode: Optional[str] = "EXAM",
    ) -> AttemptStartResponse:
        """
        Idempotently starts a new examination attempt or resumes an existing in-progress attempt.
        Strictly prevents multiple active attempts for the same exam.
        Accepts either an RFC UUID or a human-friendly exam slug.
        """
        # 1. Fetch exam by UUID or slug
        if isinstance(exam_id, uuid.UUID):
            where_exam = (Exam.id == exam_id)
        else:
            try:
                parsed_uuid = uuid.UUID(str(exam_id))
                where_exam = or_(Exam.id == parsed_uuid, Exam.slug == str(exam_id))
            except ValueError:
                where_exam = (Exam.slug == str(exam_id))

        query = (
            select(Exam)
            .options(
                selectinload(Exam.exam_questions)
                .selectinload(ExamQuestion.question)
                .selectinload(Question.revisions)
                .selectinload(QuestionRevision.options)
            )
            .where(where_exam, Exam.is_published.is_(True))
        )
        result = await self.db.execute(query)
        exam = result.scalar_one_or_none()
        if not exam:
            raise NotFoundException("Examination not found or not published")

        now = utc_now()

        # Check if scheduled live event is time-locked
        if getattr(exam, "is_scheduled_event", False) and exam.scheduled_start_at:
            sched_start = exam.scheduled_start_at
            if sched_start.tzinfo is None:
                sched_start = sched_start.replace(tzinfo=timezone.utc)
            if now < sched_start:
                raise ForbiddenException("This live test has not started yet.")

        # Resolve requested attempt mode: client requested mode is sanitized,
        # but topic practice drills strictly default to PRACTICE.
        validated_mode = "PRACTICE" if (mode and str(mode).upper() == "PRACTICE") else "EXAM"
        if exam.exam_type == "TOPIC_PRACTICE":
            validated_mode = "PRACTICE"

        # 2. Check for an existing IN_PROGRESS attempt
        existing_attempt_query = (
            select(ExamAttempt)
            .options(selectinload(ExamAttempt.answers))
            .where(
                ExamAttempt.exam_id == exam.id,
                ExamAttempt.user_id == user_id,
                ExamAttempt.status == "IN_PROGRESS",
            )
        )
        existing_res = await self.db.execute(existing_attempt_query)
        attempt = existing_res.scalar_one_or_none()

        # Check if active attempt has expired in the background (EXAM mode only)
        if attempt:
            validated_mode = getattr(attempt, "attempt_mode", "EXAM") or "EXAM"
            if validated_mode == "EXAM" and attempt.expires_at and now >= attempt.expires_at:
                # Auto-submit / expire
                await self.submit_attempt(attempt.id, user_id, is_auto_expired=True)
                attempt = None

        # Build immutable scoring snapshot from current published exam questions
        snapshot_questions = {}
        for eq in sorted(exam.exam_questions, key=lambda x: x.order_index):
            q = eq.question
            revision = q.revisions[0] if q.revisions else None
            if not revision:
                continue

            correct_opt = next((o for o in revision.options if o.is_correct), None)
            snapshot_questions[str(q.id)] = {
                "question_id": str(q.id),
                "revision_id": str(revision.id),
                "order_index": eq.order_index,
                "correct_option_id": str(correct_opt.id) if correct_opt else None,
                "correct_option_key": correct_opt.option_key if correct_opt else None,
                "statement_en": revision.statement_en,
                "statement_bn": revision.statement_bn,
                "explanation_en": revision.explanation_en,
                "explanation_bn": revision.explanation_bn,
                "subject": q.subject or exam.subject,
                "chapter": q.chapter or exam.chapter,
                "suitable_for": q.suitable_for or exam.suitable_for or [],
                "options": [
                    {
                        "id": str(opt.id),
                        "option_key": opt.option_key,
                        "text_en": opt.text_en,
                        "text_bn": opt.text_bn,
                        "is_correct": opt.is_correct,
                    }
                    for opt in sorted(revision.options, key=lambda o: o.option_key)
                ],
            }

        exam_version = getattr(exam, "version", 1)
        neg_marks = Decimal("0.00") if validated_mode == "PRACTICE" else exam.negative_marks_per_question
        snapshot = {
            "exam_version": exam_version,
            "exam_id": str(exam.id),
            "attempt_mode": validated_mode,
            "total_questions": len(snapshot_questions),
            "positive_marks": str(exam.positive_marks_per_question),
            "negative_marks": str(neg_marks),
            "total_marks": str(exam.total_marks),
            "questions": snapshot_questions,
        }

        if not attempt:
            # 3. Acquire pessimistic lock on the user to serialize concurrent attempt starts
            # and prevent duplicate attempts / double credit deductions under high concurrency
            user_lock_query = select(User.id).where(User.id == user_id).with_for_update()
            await self.db.execute(user_lock_query)

            # Re-check under lock whether another concurrent request just started this attempt
            existing_under_lock = await self.db.execute(existing_attempt_query)
            attempt = existing_under_lock.scalar_one_or_none()

        if not attempt:
            # 4. Check and deduct 1 mock credit idempotently via centralized WalletService
            # Free exams, active scheduled live events, and free practice drills do not deduct credits
            is_active_live_event = False
            if getattr(exam, "is_scheduled_event", False) and exam.scheduled_start_at and exam.scheduled_end_at:
                sched_start = exam.scheduled_start_at if exam.scheduled_start_at.tzinfo else exam.scheduled_start_at.replace(tzinfo=timezone.utc)
                sched_end = exam.scheduled_end_at if exam.scheduled_end_at.tzinfo else exam.scheduled_end_at.replace(tzinfo=timezone.utc)
                if sched_start <= now <= sched_end:
                    is_active_live_event = True

            is_free_attempt = (
                exam.is_free
                or is_active_live_event
                or (validated_mode == "PRACTICE" and exam.exam_type == "TOPIC_PRACTICE")
            )
            attempt_id = uuid.uuid4()
            started_at = now
            expires_at = (started_at + timedelta(minutes=exam.duration_minutes)) if validated_mode == "EXAM" else None

            try:
                nested_tx = self.db.begin_nested()
                if inspect.iscoroutine(nested_tx):
                    nested_tx = await nested_tx
                async with nested_tx:
                    if not is_free_attempt:
                        await WalletService.consume_attempt_credit(self.db, user_id=user_id, attempt_id=attempt_id)

                    # Create new attempt with frozen immutable snapshot
                    attempt = ExamAttempt(
                        id=attempt_id,
                        exam_id=exam.id,
                        user_id=user_id,
                        status="IN_PROGRESS",
                        attempt_mode=validated_mode,
                        started_at=started_at,
                        expires_at=expires_at,
                        exam_version=exam_version,
                        scoring_snapshot=snapshot,
                    )
                    self.db.add(attempt)
                    await self.db.flush()
            except IntegrityError as exc:
                # Concurrency defense-in-depth: Handle collision against partial unique index
                # uq_exam_attempts_user_exam_in_progress gracefully without failing the request.
                # Must match ONLY the exact target constraint name.
                TARGET_CONSTRAINT = "uq_exam_attempts_user_exam_in_progress"
                constraint_name = self._extract_constraint_name(exc)
                if constraint_name != TARGET_CONSTRAINT:
                    raise  # Re-raise unrelated integrity errors (e.g. FK violations, other unique keys)

                # Savepoint was rolled back cleanly, reverting the credit deduction and attempt insert.
                # Retrieve the winning active attempt under lock
                existing_under_lock = await self.db.execute(existing_attempt_query)
                attempt = existing_under_lock.scalar_one_or_none()
                if not attempt:
                    raise

            # If this was our newly created attempt, refresh with answers
            if attempt.id == attempt_id:
                await self.db.refresh(attempt, ["answers"])
            else:
                # Reclaimed winning attempt from collision: restore persisted attempt mode
                validated_mode = getattr(attempt, "attempt_mode", "EXAM") or "EXAM"
                if attempt.scoring_snapshot is None:
                    attempt.scoring_snapshot = snapshot
                    attempt.exam_version = exam_version
                    if not getattr(attempt, "attempt_mode", None):
                        attempt.attempt_mode = validated_mode
                    await self.db.flush()
        else:
            # Resumed attempt (or attempt detected during lock acquisition): restore persisted attempt mode
            validated_mode = getattr(attempt, "attempt_mode", "EXAM") or "EXAM"
            if attempt.scoring_snapshot is None:
                # Upgrade existing in-progress attempt with snapshot
                attempt.scoring_snapshot = snapshot
                attempt.exam_version = exam_version
                if not getattr(attempt, "attempt_mode", None):
                    attempt.attempt_mode = validated_mode
                await self.db.flush()

        # Map answers for quick lookup
        answers_map = {ans.question_id: ans for ans in attempt.answers}
        resolved_attempt_mode = getattr(attempt, "attempt_mode", validated_mode) or validated_mode
        is_practice_mode = resolved_attempt_mode == "PRACTICE"

        # Build student-safe questions (served strictly from the attempt's snapshot to prevent mid-test drift)
        questions_payload: List[QuestionInAttempt] = []
        if attempt.scoring_snapshot and "questions" in attempt.scoring_snapshot:
            snap_q = attempt.scoring_snapshot["questions"]
            for q_id_str, q_info in sorted(snap_q.items(), key=lambda x: x[1].get("order_index", 0)):
                q_id = uuid.UUID(q_id_str)
                public_options = [
                    QuestionOptionPublic(
                        id=uuid.UUID(opt["id"]),
                        option_key=opt["option_key"],
                        text_en=opt["text_en"],
                        text_bn=opt.get("text_bn"),
                        is_correct=opt.get("is_correct", False) if is_practice_mode else None,
                    )
                    for opt in q_info.get("options", [])
                ]
                saved_ans = answers_map.get(q_id)
                saved_state = SavedAnswerState(
                    selected_option_id=saved_ans.selected_option_id if saved_ans else None,
                    is_marked_for_review=saved_ans.is_marked_for_review if saved_ans else False,
                    version=saved_ans.version if saved_ans else 0,
                )
                questions_payload.append(
                    QuestionInAttempt(
                        question_id=q_id,
                        order_index=q_info.get("order_index", 0),
                        statement_en=q_info["statement_en"],
                        statement_bn=q_info.get("statement_bn"),
                        explanation_en=q_info.get("explanation_en"),
                        explanation_bn=q_info.get("explanation_bn"),
                        options=public_options,
                        saved_answer=saved_state,
                    )
                )
        else:
            for eq in sorted(exam.exam_questions, key=lambda x: x.order_index):
                q = eq.question
                revision = q.revisions[0] if q.revisions else None
                if not revision:
                    continue

                public_options = [
                    QuestionOptionPublic(
                        id=opt.id,
                        option_key=opt.option_key,
                        text_en=opt.text_en,
                        text_bn=opt.text_bn,
                        is_correct=opt.is_correct if is_practice_mode else None,
                    )
                    for opt in sorted(revision.options, key=lambda o: o.option_key)
                ]

                saved_ans = answers_map.get(q.id)
                saved_state = SavedAnswerState(
                    selected_option_id=saved_ans.selected_option_id if saved_ans else None,
                    is_marked_for_review=saved_ans.is_marked_for_review if saved_ans else False,
                    version=saved_ans.version if saved_ans else 0,
                )

                questions_payload.append(
                    QuestionInAttempt(
                        question_id=q.id,
                        order_index=eq.order_index,
                        statement_en=revision.statement_en,
                        statement_bn=revision.statement_bn,
                        explanation_en=revision.explanation_en,
                        explanation_bn=revision.explanation_bn,
                        options=public_options,
                        saved_answer=saved_state,
                    )
                )

        return AttemptStartResponse(
            attempt_id=attempt.id,
            exam_id=exam.id,
            status=attempt.status,
            attempt_mode=getattr(attempt, "attempt_mode", validated_mode) or validated_mode,
            duration_minutes=exam.duration_minutes,
            started_at=attempt.started_at or now,
            expires_at=attempt.expires_at,
            server_time=now,
            questions=questions_payload,
        )

    async def autosave_answer(
        self, attempt_id: uuid.UUID, user_id: uuid.UUID, payload: AnswerAutosaveRequest
    ) -> AnswerAutosaveResponse:
        """
        Autosaves a single question response with strict optimistic concurrency control.
        Rejects stale updates if an older version arrives after a newer version.
        """
        # 1. Fetch attempt and verify ownership
        attempt_query = select(ExamAttempt).where(ExamAttempt.id == attempt_id)
        res = await self.db.execute(attempt_query)
        attempt = res.scalar_one_or_none()
        if not attempt:
            raise NotFoundException("Attempt not found")

        if attempt.user_id != user_id:
            raise ForbiddenException("You cannot modify another student's attempt")

        if attempt.status != "IN_PROGRESS":
            raise ExamExpiredException(f"Exam attempt is already {attempt.status}")

        now = utc_now()
        if attempt.expires_at and now >= attempt.expires_at:
            await self.submit_attempt(attempt_id, user_id, is_auto_expired=True)
            raise ExamExpiredException("Exam deadline has elapsed; attempt has been auto-submitted")

        # 2. Check existing answer
        ans_query = select(AttemptAnswer).where(
            AttemptAnswer.attempt_id == attempt_id,
            AttemptAnswer.question_id == payload.question_id,
        )
        ans_res = await self.db.execute(ans_query)
        existing_answer = ans_res.scalar_one_or_none()

        if existing_answer:
            # Optimistic concurrency check
            if payload.version <= existing_answer.version:
                raise StaleVersionConflictException(
                    current_version=existing_answer.version,
                    detail=f"Stale answer rejected (received version {payload.version} <= existing {existing_answer.version})",
                )
            existing_answer.selected_option_id = payload.selected_option_id
            existing_answer.is_marked_for_review = payload.is_marked_for_review
            existing_answer.version = payload.version
            existing_answer.time_spent_seconds += payload.time_spent_seconds
            existing_answer.last_saved_at = now
            saved_answer = existing_answer
        else:
            saved_answer = AttemptAnswer(
                id=uuid.uuid4(),
                attempt_id=attempt_id,
                question_id=payload.question_id,
                selected_option_id=payload.selected_option_id,
                is_marked_for_review=payload.is_marked_for_review,
                version=payload.version,
                time_spent_seconds=payload.time_spent_seconds,
                last_saved_at=now,
            )
            self.db.add(saved_answer)

        await self.db.flush()

        return AnswerAutosaveResponse(
            question_id=saved_answer.question_id,
            selected_option_id=saved_answer.selected_option_id,
            is_marked_for_review=saved_answer.is_marked_for_review,
            version=saved_answer.version,
            last_saved_at=saved_answer.last_saved_at,
        )

    async def _calculate_rank_and_percentile(
        self, exam_id: uuid.UUID, score: Decimal
    ) -> Tuple[int, int, Decimal]:
        """
        Calculates dynamic All-Bengal Rank, total candidates, and percentile
        for a submitted attempt. Strictly filters on official EXAM attempts so practice
        attempts never distort the state leaderboard.
        """
        rank_query = (
            select(func.count(AttemptResult.id))
            .join(ExamAttempt, AttemptResult.attempt_id == ExamAttempt.id)
            .where(
                ExamAttempt.exam_id == exam_id,
                ExamAttempt.attempt_mode == "EXAM",
                ExamAttempt.status.in_(["SUBMITTED", "EXPIRED"]),
                AttemptResult.score > score,
            )
        )
        better_candidates = (await self.db.execute(rank_query)).scalar() or 0
        rank = better_candidates + 1

        total_candidates_query = (
            select(func.count(ExamAttempt.id))
            .where(
                ExamAttempt.exam_id == exam_id,
                ExamAttempt.attempt_mode == "EXAM",
                ExamAttempt.status.in_(["SUBMITTED", "EXPIRED"]),
            )
        )
        total_candidates = (await self.db.execute(total_candidates_query)).scalar() or 1
        if total_candidates > 1:
            percentile = (
                (Decimal(total_candidates - rank) / Decimal(total_candidates) * Decimal("100.00"))
                .quantize(Decimal("0.01"))
            )
        else:
            percentile = Decimal("100.00")

        return rank, total_candidates, percentile

    async def submit_attempt(
        self, attempt_id: uuid.UUID, user_id: uuid.UUID, is_auto_expired: bool = False
    ) -> AttemptSubmitResponse:
        """
        Finalizes an exam attempt idempotently with safe concurrency and immutable grading:
        1. Uses pessimistic row locking (with_for_update) to prevent duplicate submissions or race conditions.
        2. Grades answers strictly against attempt.scoring_snapshot if present (immutable test snapshot),
           preventing mid-test admin edits from altering in-flight grades.
        3. Wraps DB operations in a transaction block that safely rolls back if an exception occurs.
        """
        try:
            # 1. Fetch attempt with pessimistic lock to prevent concurrent double-submission
            query = (
                select(ExamAttempt)
                .options(
                    selectinload(ExamAttempt.answers),
                    selectinload(ExamAttempt.result),
                    selectinload(ExamAttempt.exam).selectinload(Exam.exam_questions)
                    .selectinload(ExamQuestion.question)
                    .selectinload(Question.revisions)
                    .selectinload(QuestionRevision.options),
                )
                .where(ExamAttempt.id == attempt_id)
                .with_for_update()
            )
            res = await self.db.execute(query)
            attempt = res.scalar_one_or_none()
            if not attempt:
                raise NotFoundException("Attempt not found")

            if attempt.user_id != user_id:
                raise ForbiddenException("You cannot submit another student's attempt")

            # 2. Idempotency check: if already submitted, return the existing result
            if attempt.status in ["SUBMITTED", "EXPIRED"]:
                if not attempt.result:
                    await self.db.refresh(attempt, ["result"])

                if attempt.result:
                    r = attempt.result
                    if attempt.attempt_mode == "EXAM":
                        rank, total_candidates, percentile = await self._calculate_rank_and_percentile(
                            attempt.exam_id, r.score
                        )
                    else:
                        rank, total_candidates, percentile = None, None, None
                    return AttemptSubmitResponse(
                        attempt_id=attempt.id,
                        status=attempt.status,
                        attempt_mode=attempt.attempt_mode,
                        submitted_at=attempt.submitted_at or attempt.updated_at,
                        score=r.score,
                        total_marks=attempt.exam.total_marks,
                        total_questions=r.total_questions,
                        attempted_count=r.attempted_count,
                        correct_count=r.correct_count,
                        incorrect_count=r.incorrect_count,
                        unattempted_count=r.unattempted_count,
                        accuracy_percentage=r.accuracy_percentage,
                        rank=rank,
                        total_candidates=total_candidates,
                        percentile=percentile,
                    )

            now = utc_now()
            attempt.status = "EXPIRED" if is_auto_expired else "SUBMITTED"
            attempt.submitted_at = now

            exam = attempt.exam
            answers_map = {ans.question_id: ans for ans in attempt.answers}

            attempted_count = 0
            correct_count = 0
            incorrect_count = 0
            unattempted_count = 0
            raw_score = Decimal("0.00")

            # 3. Grade against scoring_snapshot if present (Immutable Snapshot Pattern)
            if attempt.scoring_snapshot and "questions" in attempt.scoring_snapshot:
                snapshot = attempt.scoring_snapshot
                snap_questions = snapshot.get("questions", {})
                total_questions = snapshot.get("total_questions", len(snap_questions))
                pos_mark = Decimal(str(snapshot.get("positive_marks", exam.positive_marks_per_question)))
                if attempt.attempt_mode == "PRACTICE":
                    neg_mark = Decimal("0.00")
                else:
                    neg_mark = Decimal(str(snapshot.get("negative_marks", exam.negative_marks_per_question)))

                for q_id_str, q_info in snap_questions.items():
                    q_id = uuid.UUID(q_id_str)
                    correct_opt_id_str = q_info.get("correct_option_id")
                    correct_opt_id = uuid.UUID(correct_opt_id_str) if correct_opt_id_str else None

                    user_ans = answers_map.get(q_id)
                    if user_ans and user_ans.selected_option_id:
                        attempted_count += 1
                        if correct_opt_id and user_ans.selected_option_id == correct_opt_id:
                            correct_count += 1
                            raw_score += pos_mark
                        else:
                            incorrect_count += 1
                            raw_score -= neg_mark
                    else:
                        unattempted_count += 1
            else:
                # Fallback to live exam questions for legacy attempts without snapshot
                total_questions = len(exam.exam_questions)
                pos_mark = exam.positive_marks_per_question
                neg_mark = Decimal("0.00") if attempt.attempt_mode == "PRACTICE" else exam.negative_marks_per_question

                for eq in exam.exam_questions:
                    q = eq.question
                    rev = q.revisions[0] if q.revisions else None
                    if not rev:
                        continue

                    correct_opt = next((o for o in rev.options if o.is_correct), None)
                    correct_opt_id = correct_opt.id if correct_opt else None

                    user_ans = answers_map.get(q.id)
                    if user_ans and user_ans.selected_option_id:
                        attempted_count += 1
                        if correct_opt_id and user_ans.selected_option_id == correct_opt_id:
                            correct_count += 1
                            raw_score += pos_mark
                        else:
                            incorrect_count += 1
                            raw_score -= neg_mark
                    else:
                        unattempted_count += 1

            accuracy = (
                Decimal("0.00")
                if attempted_count == 0
                else (Decimal(correct_count) / Decimal(attempted_count) * Decimal("100.00"))
            )

            result_record = AttemptResult(
                id=uuid.uuid4(),
                attempt_id=attempt.id,
                total_questions=total_questions,
                attempted_count=attempted_count,
                correct_count=correct_count,
                incorrect_count=incorrect_count,
                unattempted_count=unattempted_count,
                score=raw_score,
                accuracy_percentage=accuracy.quantize(Decimal("0.01")),
                calculated_at=now,
            )
            self.db.add(result_record)
            await self.db.flush()

            if attempt.attempt_mode == "EXAM":
                rank, total_candidates, percentile = await self._calculate_rank_and_percentile(
                    exam.id, result_record.score
                )
            else:
                rank, total_candidates, percentile = None, None, None

            return AttemptSubmitResponse(
                attempt_id=attempt.id,
                status=attempt.status,
                attempt_mode=attempt.attempt_mode,
                submitted_at=now,
                score=result_record.score,
                total_marks=exam.total_marks,
                total_questions=total_questions,
                attempted_count=attempted_count,
                correct_count=correct_count,
                incorrect_count=incorrect_count,
                unattempted_count=unattempted_count,
                accuracy_percentage=result_record.accuracy_percentage,
                rank=rank,
                total_candidates=total_candidates,
                percentile=percentile,
            )
        except Exception:
            await self.db.rollback()
            raise

    async def get_attempt_result_detail(
        self, attempt_id: uuid.UUID, user_id: uuid.UUID
    ) -> AttemptResultDetailResponse:
        """
        Returns complete post-examination review with question statements, explanations,
        correct answers, and the student's selected choices.
        Strictly disallowed during active IN_PROGRESS attempts.
        Uses scoring_snapshot if present so the review displays the exact test version taken.
        """
        query = (
            select(ExamAttempt)
            .options(
                selectinload(ExamAttempt.result),
                selectinload(ExamAttempt.answers),
                selectinload(ExamAttempt.exam).selectinload(Exam.exam_questions)
                .selectinload(ExamQuestion.question)
                .selectinload(Question.revisions)
                .selectinload(QuestionRevision.options),
            )
            .where(ExamAttempt.id == attempt_id)
        )
        res = await self.db.execute(query)
        attempt = res.scalar_one_or_none()
        if not attempt:
            raise NotFoundException("Attempt not found")

        if attempt.user_id != user_id:
            raise ForbiddenException("You cannot view another student's exam results")

        if attempt.status not in ["SUBMITTED", "EXPIRED"]:
            raise ForbiddenException("Results and answer keys are hidden while examination is in progress")

        result = attempt.result
        if not result:
            # If for any reason result hasn't been computed, compute it now
            submit_res = await self.submit_attempt(attempt_id, user_id)
            # Reload
            res = await self.db.execute(query)
            attempt = res.scalar_one()
            result = attempt.result

        exam = attempt.exam
        answers_map = {ans.question_id: ans for ans in attempt.answers}

        review_questions: List[QuestionReviewDetail] = []
        if attempt.scoring_snapshot and "questions" in attempt.scoring_snapshot:
            snap_q = attempt.scoring_snapshot["questions"]
            for q_id_str, q_info in sorted(snap_q.items(), key=lambda x: x[1].get("order_index", 0)):
                q_id = uuid.UUID(q_id_str)
                options_review = [
                    QuestionOptionReview(
                        id=uuid.UUID(opt["id"]),
                        option_key=opt["option_key"],
                        text_en=opt["text_en"],
                        text_bn=opt.get("text_bn"),
                        is_correct=opt.get("is_correct", False),
                    )
                    for opt in sorted(q_info.get("options", []), key=lambda o: o["option_key"])
                ]

                user_ans = answers_map.get(q_id)
                selected_opt_id = user_ans.selected_option_id if user_ans else None
                is_marked = bool(user_ans.is_marked_for_review) if user_ans else False

                is_correct_selection = None
                if selected_opt_id:
                    correct_opt_id_str = q_info.get("correct_option_id")
                    correct_opt_id = uuid.UUID(correct_opt_id_str) if correct_opt_id_str else None
                    is_correct_selection = bool(correct_opt_id and correct_opt_id == selected_opt_id)

                review_questions.append(
                    QuestionReviewDetail(
                        question_id=q_id,
                        order_index=q_info.get("order_index", 0),
                        statement_en=q_info.get("statement_en", ""),
                        statement_bn=q_info.get("statement_bn"),
                        explanation_en=q_info.get("explanation_en"),
                        explanation_bn=q_info.get("explanation_bn"),
                        subject=q_info.get("subject") or exam.subject or "General",
                        chapter=q_info.get("chapter") or exam.chapter,
                        suitable_for=q_info.get("suitable_for") or exam.suitable_for or [],
                        options=options_review,
                        user_selected_option_id=selected_opt_id,
                        is_correct_selection=is_correct_selection,
                        is_marked_for_review=is_marked,
                    )
                )
        else:
            for eq in sorted(exam.exam_questions, key=lambda x: x.order_index):
                q = eq.question
                rev = q.revisions[0] if q.revisions else None
                if not rev:
                    continue

                options_review = [
                    QuestionOptionReview(
                        id=opt.id,
                        option_key=opt.option_key,
                        text_en=opt.text_en,
                        text_bn=opt.text_bn,
                        is_correct=opt.is_correct,
                    )
                    for opt in sorted(rev.options, key=lambda o: o.option_key)
                ]

                user_ans = answers_map.get(q.id)
                selected_opt_id = user_ans.selected_option_id if user_ans else None
                is_marked = bool(user_ans.is_marked_for_review) if user_ans else False

                is_correct_selection = None
                if selected_opt_id:
                    correct_opt = next((o for o in rev.options if o.is_correct), None)
                    is_correct_selection = bool(correct_opt and correct_opt.id == selected_opt_id)

                review_questions.append(
                    QuestionReviewDetail(
                        question_id=q.id,
                        order_index=eq.order_index,
                        statement_en=rev.statement_en,
                        statement_bn=rev.statement_bn,
                        explanation_en=rev.explanation_en,
                        explanation_bn=rev.explanation_bn,
                        subject=q.subject or exam.subject,
                        chapter=q.chapter or exam.chapter,
                        suitable_for=q.suitable_for or exam.suitable_for or [],
                        options=options_review,
                        user_selected_option_id=selected_opt_id,
                        is_correct_selection=is_correct_selection,
                        is_marked_for_review=is_marked,
                    )
                )

        time_taken = 0
        if attempt.started_at and attempt.submitted_at:
            time_taken = int((attempt.submitted_at - attempt.started_at).total_seconds())

        if attempt.attempt_mode == "EXAM":
            rank, total_candidates, percentile = await self._calculate_rank_and_percentile(
                exam.id, result.score
            )
        else:
            rank, total_candidates, percentile = None, None, None

        pos_mark = (
            Decimal(str(attempt.scoring_snapshot.get("positive_marks", exam.positive_marks_per_question)))
            if (attempt.scoring_snapshot and "positive_marks" in attempt.scoring_snapshot)
            else exam.positive_marks_per_question
        )
        if attempt.attempt_mode == "PRACTICE":
            neg_mark = Decimal("0.00")
        else:
            neg_mark = (
                Decimal(str(attempt.scoring_snapshot.get("negative_marks", exam.negative_marks_per_question)))
                if (attempt.scoring_snapshot and "negative_marks" in attempt.scoring_snapshot)
                else exam.negative_marks_per_question
            )

        return AttemptResultDetailResponse(
            attempt_id=attempt.id,
            exam_id=exam.id,
            exam_title_en=exam.title_en,
            exam_title_bn=exam.title_bn,
            status=attempt.status,
            attempt_mode=attempt.attempt_mode or "EXAM",
            score=result.score,
            total_marks=exam.total_marks,
            total_questions=(
                getattr(result, "total_questions", None)
                or (len(exam.exam_questions) if hasattr(exam, "exam_questions") and exam.exam_questions else None)
                or len(review_questions)
                or 0
            ),
            attempted_count=result.attempted_count,
            correct_count=result.correct_count,
            incorrect_count=result.incorrect_count,
            unattempted_count=result.unattempted_count,
            accuracy_percentage=result.accuracy_percentage,
            positive_marks_per_question=pos_mark,
            negative_marks_per_question=neg_mark,
            rank=rank,
            total_candidates=total_candidates,
            percentile=percentile,
            started_at=attempt.started_at,
            submitted_at=attempt.submitted_at,
            time_taken_seconds=time_taken,
            questions=review_questions,
        )

    async def batch_autosave_answers(
        self, attempt_id: uuid.UUID, user_id: uuid.UUID, payload: BatchAnswerSyncRequest
    ) -> BatchAnswerSyncResponse:
        """
        Processes a batch of queued offline autosave answers in a single transaction.
        Applies latest versions and ignores older versions.
        """
        attempt_query = select(ExamAttempt).where(ExamAttempt.id == attempt_id)
        res = await self.db.execute(attempt_query)
        attempt = res.scalar_one_or_none()
        if not attempt:
            raise NotFoundException("Attempt not found")
        if attempt.user_id != user_id:
            raise ForbiddenException("You cannot modify another student's attempt")

        now = utc_now()
        synced_count = 0

        for item in payload.answers:
            ans_query = select(AttemptAnswer).where(
                AttemptAnswer.attempt_id == attempt_id,
                AttemptAnswer.question_id == item.question_id,
            )
            ans_res = await self.db.execute(ans_query)
            existing_ans = ans_res.scalar_one_or_none()

            if existing_ans:
                if item.version >= existing_ans.version:
                    existing_ans.selected_option_id = item.selected_option_id
                    existing_ans.is_marked_for_review = item.is_marked_for_review
                    existing_ans.version = item.version
                    existing_ans.time_spent_seconds += item.time_spent_seconds
                    existing_ans.last_saved_at = item.client_timestamp or now
                    synced_count += 1
            else:
                new_ans = AttemptAnswer(
                    id=uuid.uuid4(),
                    attempt_id=attempt_id,
                    question_id=item.question_id,
                    selected_option_id=item.selected_option_id,
                    is_marked_for_review=item.is_marked_for_review,
                    version=item.version,
                    time_spent_seconds=item.time_spent_seconds,
                    last_saved_at=item.client_timestamp or now,
                )
                self.db.add(new_ans)
                synced_count += 1

        await self.db.flush()
        return BatchAnswerSyncResponse(
            synced_count=synced_count,
            message=f"Successfully synced {synced_count} answer updates",
        )

    async def get_claimed_guest_attempt(
        self, user_id: uuid.UUID, exam_id: uuid.UUID, attempt_id: Optional[uuid.UUID] = None
    ) -> Optional[GuestAttemptClaimResponse]:
        """Retrieves existing claimed attempt for idempotency."""
        conditions = [
            ExamAttempt.user_id == user_id,
            ExamAttempt.exam_id == exam_id,
            ExamAttempt.status == "SUBMITTED",
        ]
        if attempt_id:
            conditions.append(ExamAttempt.id == attempt_id)

        query = (
            select(ExamAttempt)
            .where(*conditions)
            .options(
                selectinload(ExamAttempt.result),
                selectinload(ExamAttempt.exam),
            )
            .order_by(ExamAttempt.submitted_at.desc())
        )
        res = await self.db.execute(query)
        attempt = res.scalars().first()
        if attempt and attempt.result:
            return GuestAttemptClaimResponse(
                attempt_id=attempt.id,
                exam_id=attempt.exam_id,
                attempt_mode=getattr(attempt, "attempt_mode", "PRACTICE") or "PRACTICE",
                score=attempt.result.score,
                total_marks=attempt.exam.total_marks if attempt.exam else Decimal("0.00"),
                accuracy_percentage=attempt.result.accuracy_percentage,
                status="SUBMITTED",
            )
        return None

    async def claim_guest_attempt(
        self,
        user_id: uuid.UUID,
        payload: GuestAttemptClaimRequest,
        attempt_id: Optional[uuid.UUID] = None,
    ) -> GuestAttemptClaimResponse:
        """
        Records an attempt that was taken locally in guest drill mode,
        linking it to the newly created/authenticated student account.
        Supports deterministic attempt_id binding and idempotency.
        """
        now = utc_now()
        started_at = payload.started_at or (now - timedelta(seconds=max(60, payload.time_taken_seconds)))
        submitted_at = payload.submitted_at or now

        # 1. Resolve exam
        exam = None
        try:
            exam_uuid = uuid.UUID(payload.exam_id)
            eq_query = (
                select(Exam)
                .options(
                    selectinload(Exam.exam_questions)
                    .selectinload(ExamQuestion.question)
                    .selectinload(Question.revisions)
                    .selectinload(QuestionRevision.options)
                )
                .where(Exam.id == exam_uuid)
            )
            res = await self.db.execute(eq_query)
            exam = res.scalar_one_or_none()
        except Exception:
            pass

        if not exam:
            res = await self.db.execute(
                select(Exam)
                .options(
                    selectinload(Exam.exam_questions)
                    .selectinload(ExamQuestion.question)
                    .selectinload(Question.revisions)
                    .selectinload(QuestionRevision.options)
                )
                .where(Exam.slug == payload.exam_id)
            )
            exam = res.scalar_one_or_none()

        if not exam:
            res = await self.db.execute(
                select(Exam)
                .options(
                    selectinload(Exam.exam_questions)
                    .selectinload(ExamQuestion.question)
                    .selectinload(Question.revisions)
                    .selectinload(QuestionRevision.options)
                )
                .where(Exam.is_published.is_(True))
            )
            exam = res.scalars().first()

        if not exam:
            raise NotFoundException("No matching exam available to record attempt")

        # Check for existing idempotent claim
        if attempt_id:
            existing = await self.get_claimed_guest_attempt(user_id, exam.id, attempt_id)
            if existing:
                return existing

        attempt_mode = "PRACTICE" if (payload.mode and str(payload.mode).upper() == "PRACTICE") else "EXAM"
        if exam.exam_type == "TOPIC_PRACTICE":
            attempt_mode = "PRACTICE"

        target_attempt_id = attempt_id or uuid.uuid4()
        attempt = ExamAttempt(
            id=target_attempt_id,
            exam_id=exam.id,
            user_id=user_id,
            status="SUBMITTED",
            attempt_mode=attempt_mode,
            started_at=started_at,
            expires_at=(started_at + timedelta(minutes=exam.duration_minutes)) if attempt_mode == "EXAM" else None,
            submitted_at=submitted_at,
        )
        self.db.add(attempt)
        await self.db.flush()

        # Grade questions
        answers_map = {ans.question_id: ans.selected_option_id for ans in payload.answers}
        total_questions = len(exam.exam_questions)
        attempted_count = 0
        correct_count = 0
        incorrect_count = 0
        unattempted_count = 0
        total_score = Decimal("0.00")

        for eq in exam.exam_questions:
            q = eq.question
            rev = q.revisions[0] if q.revisions else None
            if not rev:
                continue

            user_opt_str = answers_map.get(str(q.id))
            user_opt_uuid = None
            if user_opt_str:
                try:
                    user_opt_uuid = uuid.UUID(user_opt_str)
                except Exception:
                    pass

            correct_opt = next((o for o in rev.options if o.is_correct), None)

            if user_opt_str or user_opt_uuid:
                attempted_count += 1
                if correct_opt and (str(correct_opt.id) == user_opt_str or (user_opt_uuid and correct_opt.id == user_opt_uuid)):
                    correct_count += 1
                    total_score += Decimal(str(exam.positive_marks_per_question))
                else:
                    incorrect_count += 1
                    if attempt_mode != "PRACTICE":
                        total_score -= Decimal(str(exam.negative_marks_per_question))

                ans_record = AttemptAnswer(
                    id=uuid.uuid4(),
                    attempt_id=attempt_id,
                    question_id=q.id,
                    selected_option_id=user_opt_uuid,
                    is_marked_for_review=False,
                    version=1,
                    time_spent_seconds=10,
                    last_saved_at=now,
                )
                self.db.add(ans_record)
            else:
                unattempted_count += 1

        accuracy = Decimal("0.00")
        if attempted_count > 0:
            accuracy = (Decimal(correct_count) / Decimal(attempted_count) * Decimal("100.00")).quantize(Decimal("0.01"))

        result = AttemptResult(
            id=uuid.uuid4(),
            attempt_id=attempt_id,
            score=max(Decimal("0.00"), total_score),
            total_questions=total_questions,
            attempted_count=attempted_count,
            correct_count=correct_count,
            incorrect_count=incorrect_count,
            unattempted_count=unattempted_count,
            accuracy_percentage=accuracy,
            calculated_at=now,
        )
        self.db.add(result)
        await self.db.flush()

        return GuestAttemptClaimResponse(
            attempt_id=attempt_id,
            exam_id=exam.id,
            attempt_mode=attempt_mode,
            score=result.score,
            total_marks=exam.total_marks,
            accuracy_percentage=accuracy,
            status="SUBMITTED",
        )
