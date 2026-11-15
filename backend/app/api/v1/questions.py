import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Header, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import NotFoundException
from app.db.models.question import Question, QuestionRevision
from app.db.session import get_db
from app.schemas.question import QuestionAiHintResponse
from app.services.ai_ingestion_service import generate_ai_solution

router = APIRouter(tags=["Questions & AI Solutions"])


@router.post("/questions/{question_id}/ai-hint", response_model=QuestionAiHintResponse)
@router.post("/exams/{exam_id}/questions/{question_id}/ai-hint", response_model=QuestionAiHintResponse)
async def get_or_generate_question_ai_hint(
    question_id: uuid.UUID,
    exam_id: Optional[str] = None,
    x_gemini_key: Optional[str] = Header(None),
    db: AsyncSession = Depends(get_db),
):
    """
    Lazy Evaluation AI Solution Pipeline:
    Cache-First Pattern:
    1. If explanation_en or explanation_bn is already in the database, returns immediately (0 latency).
    2. If NULL, calls Gemini 1.5 Flash to derive step-by-step mathematical steps,
       persists them to the database row for zero subsequent cost, and returns the result.
    """
    query = (
        select(Question)
        .options(
            selectinload(Question.revisions).selectinload(QuestionRevision.options)
        )
        .where(Question.id == question_id)
    )
    result = await db.execute(query)
    question = result.scalar_one_or_none()
    if not question:
        raise NotFoundException("Question not found")

    revision = question.revisions[0] if question.revisions else None
    if not revision:
        raise NotFoundException("Question revision not found")

    # Step 1: Cache-First check
    has_explanation = bool(
        (revision.explanation_en and revision.explanation_en.strip())
        or (revision.explanation_bn and revision.explanation_bn.strip())
    )
    if has_explanation:
        return QuestionAiHintResponse(
            question_id=question.id,
            explanation_en=revision.explanation_en,
            explanation_bn=revision.explanation_bn,
            hint_en=None,
            hint_bn=None,
            cached=True,
        )

    # Step 2: Lazy evaluation via Gemini
    options_dict = {
        opt.option_key: (opt.text_bn or opt.text_en or "")
        for opt in sorted(revision.options, key=lambda o: o.option_key)
    }
    correct_opt = next((o for o in revision.options if o.is_correct), None)
    correct_key = correct_opt.option_key if correct_opt else "A"

    ai_solution = await generate_ai_solution(
        statement_en=revision.statement_en,
        statement_bn=revision.statement_bn,
        options=options_dict,
        correct_key=correct_key,
        explicit_api_key=x_gemini_key,
    )

    # Step 3: Persist to database row to ensure global cache for all students
    gen_exp_en = ai_solution.get("explanation_en")
    gen_exp_bn = ai_solution.get("explanation_bn")

    if gen_exp_en:
        revision.explanation_en = gen_exp_en
    if gen_exp_bn:
        revision.explanation_bn = gen_exp_bn

    await db.commit()
    await db.refresh(revision)

    return QuestionAiHintResponse(
        question_id=question.id,
        explanation_en=revision.explanation_en,
        explanation_bn=revision.explanation_bn,
        hint_en=ai_solution.get("hint_en"),
        hint_bn=ai_solution.get("hint_bn"),
        cached=False,
    )
