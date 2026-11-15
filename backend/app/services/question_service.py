import uuid
from typing import List, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import NotFoundException
from app.db.models.category import Topic
from app.db.models.question import Question, QuestionRevision, QuestionOption
from app.schemas.question import QuestionCreate


class QuestionService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create_question(
        self, payload: QuestionCreate, creator_id: Optional[uuid.UUID] = None
    ) -> Question:
        # Check topic exists
        topic = await self.db.get(Topic, payload.topic_id)
        if not topic:
            raise NotFoundException("Topic not found")

        # Create question entity
        question = Question(
            id=uuid.uuid4(),
            topic_id=payload.topic_id,
            difficulty=payload.difficulty,
            status=payload.status,
        )
        self.db.add(question)
        await self.db.flush()

        # Create first revision (revision_number = 1)
        revision = QuestionRevision(
            id=uuid.uuid4(),
            question_id=question.id,
            revision_number=1,
            statement_en=payload.statement_en,
            statement_bn=payload.statement_bn,
            explanation_en=payload.explanation_en,
            explanation_bn=payload.explanation_bn,
            source_info=payload.source_info,
            created_by=creator_id,
        )
        self.db.add(revision)
        await self.db.flush()

        # Create options
        for opt in payload.options:
            option_record = QuestionOption(
                id=uuid.uuid4(),
                revision_id=revision.id,
                option_key=opt.option_key,
                text_en=opt.text_en,
                text_bn=opt.text_bn,
                is_correct=opt.is_correct,
            )
            self.db.add(option_record)

        question.current_revision_id = revision.id
        await self.db.flush()
        return question

    async def get_question(self, question_id: uuid.UUID) -> Question:
        query = (
            select(Question)
            .options(
                selectinload(Question.revisions).selectinload(QuestionRevision.options),
                selectinload(Question.topic),
            )
            .where(Question.id == question_id)
        )
        res = await self.db.execute(query)
        q = res.scalar_one_or_none()
        if not q:
            raise NotFoundException("Question not found")
        return q
