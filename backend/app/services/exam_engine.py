import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import List, Optional, Tuple, Union
from fastapi import HTTPException, status
from sqlalchemy import select, and_, or_, func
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

    async def start_or_resume_attempt(
        self, exam_id: Union[uuid.UUID, str], user_id: uuid.UUID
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

        now = utc_now()

        # Check if active attempt has expired in the background
        if attempt:
            if attempt.expires_at and now >= attempt.expires_at:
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
        snapshot = {
            "exam_version": exam_version,
            "exam_id": str(exam.id),
            "total_questions": len(snapshot_questions),
            "positive_marks": str(exam.positive_marks_per_question),
            "negative_marks": str(exam.negative_marks_per_question),
            "total_marks": str(exam.total_marks),
            "questions": snapshot_questions,
        }

        if not attempt:
            # 3. Check and deduct 1 mock credit with pessimistic row locking (with_for_update)
            user_lock_query = select(User).where(User.id == user_id).with_for_update()
            user_lock_res = await self.db.execute(user_lock_query)
            user_row = user_lock_res.scalar_one_or_none()
            if not user_row:
                raise NotFoundException("User not found")

            if user_row.mock_credits <= 0:
                raise HTTPException(
                    status_code=status.HTTP_402_PAYMENT_REQUIRED,
                    detail="You have used all 20 free mock credits. Please upgrade or contact support for additional credits.",
                )

            user_row.mock_credits -= 1
            await self.db.flush()

            # Create new attempt with frozen immutable snapshot
            started_at = now
            expires_at = started_at + timedelta(minutes=exam.duration_minutes)
            attempt = ExamAttempt(
                id=uuid.uuid4(),
                exam_id=exam.id,
                user_id=user_id,
                status="IN_PROGRESS",
                started_at=started_at,
                expires_at=expires_at,
                exam_version=exam_version,
                scoring_snapshot=snapshot,
            )
            self.db.add(attempt)
            await self.db.flush()
            # Reload with answers
            await self.db.refresh(attempt, ["answers"])
        elif attempt.scoring_snapshot is None:
            # Upgrade existing in-progress attempt with snapshot
            attempt.scoring_snapshot = snapshot
            attempt.exam_version = exam_version
            await self.db.flush()

        # Map answers for quick lookup
        answers_map = {ans.question_id: ans for ans in attempt.answers}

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
                        is_correct=opt.get("is_correct", False),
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
                        is_correct=opt.is_correct,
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
            duration_minutes=exam.duration_minutes,
            started_at=attempt.started_at or now,
            expires_at=attempt.expires_at or now,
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
        for a submitted attempt.
        """
        rank_query = (
            select(func.count(AttemptResult.id))
            .join(ExamAttempt, AttemptResult.attempt_id == ExamAttempt.id)
            .where(
                ExamAttempt.exam_id == exam_id,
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
                    rank, total_candidates, percentile = await self._calculate_rank_and_percentile(
                        attempt.exam_id, r.score
                    )
                    return AttemptSubmitResponse(
                        attempt_id=attempt.id,
                        status=attempt.status,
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
                neg_mark = exam.negative_marks_per_question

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

            rank, total_candidates, percentile = await self._calculate_rank_and_percentile(
                exam.id, result_record.score
            )

            return AttemptSubmitResponse(
                attempt_id=attempt.id,
                status=attempt.status,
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
                    )
                )

        time_taken = 0
        if attempt.started_at and attempt.submitted_at:
            time_taken = int((attempt.submitted_at - attempt.started_at).total_seconds())

        rank, total_candidates, percentile = await self._calculate_rank_and_percentile(
            exam.id, result.score
        )

        return AttemptResultDetailResponse(
            attempt_id=attempt.id,
            exam_id=exam.id,
            exam_title_en=exam.title_en,
            exam_title_bn=exam.title_bn,
            status=attempt.status,
            score=result.score,
            total_marks=exam.total_marks,
            total_questions=result.total_questions,
            attempted_count=result.attempted_count,
            correct_count=result.correct_count,
            incorrect_count=result.incorrect_count,
            unattempted_count=result.unattempted_count,
            accuracy_percentage=result.accuracy_percentage,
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

    async def claim_guest_attempt(
        self, user_id: uuid.UUID, payload: GuestAttemptClaimRequest
    ) -> GuestAttemptClaimResponse:
        """
        Records an attempt that was taken locally in guest drill mode,
        linking it to the newly created/authenticated student account.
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

        attempt_id = uuid.uuid4()
        attempt = ExamAttempt(
            id=attempt_id,
            exam_id=exam.id,
            user_id=user_id,
            status="SUBMITTED",
            started_at=started_at,
            expires_at=started_at + timedelta(minutes=exam.duration_minutes),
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
            score=result.score,
            total_marks=exam.total_marks,
            accuracy_percentage=accuracy,
            status="SUBMITTED",
        )
