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

        q_id = uuid.uuid4()
        rev_id = uuid.uuid4()

        # Create question entity
        question = Question(
            id=q_id,
            topic_id=payload.topic_id,
            difficulty=payload.difficulty,
            status=payload.status,
            current_revision_id=rev_id,
            subject=payload.subject if hasattr(payload, "subject") else None,
            chapter=payload.chapter if hasattr(payload, "chapter") else None,
            suitable_for=payload.suitable_for if hasattr(payload, "suitable_for") else [],
        )

        # Create first revision (revision_number = 1)
        revision = QuestionRevision(
            id=rev_id,
            question_id=q_id,
            revision_number=1,
            statement_en=payload.statement_en,
            statement_bn=payload.statement_bn,
            explanation_en=payload.explanation_en,
            explanation_bn=payload.explanation_bn,
            source_info=payload.source_info,
            created_by=creator_id,
        )

        self.db.add(question)
        self.db.add(revision)

        # Create options
        for opt in payload.options:
            option_record = QuestionOption(
                id=uuid.uuid4(),
                revision_id=rev_id,
                option_key=opt.option_key,
                text_en=opt.text_en,
                text_bn=opt.text_bn,
                is_correct=opt.is_correct,
            )
            self.db.add(option_record)

        await self.db.flush()
        return question

    async def bulk_create_questions(
        self,
        items: List[QuestionCreate],
        creator_id: Optional[uuid.UUID] = None,
    ) -> List[Question]:
        """High-efficiency batch creation of questions, revisions, and options in a single round-trip."""
        if not items:
            return []

        # Validate topics in a single query
        topic_ids = {item.topic_id for item in items}
        topic_res = await self.db.execute(select(Topic.id).where(Topic.id.in_(topic_ids)))
        valid_topic_ids = set(topic_res.scalars().all())
        missing = topic_ids - valid_topic_ids
        if missing:
            raise NotFoundException(f"Topic(s) not found: {missing}")

        questions: List[Question] = []
        revisions: List[QuestionRevision] = []
        options: List[QuestionOption] = []

        for item in items:
            q_id = uuid.uuid4()
            rev_id = uuid.uuid4()

            q = Question(
                id=q_id,
                topic_id=item.topic_id,
                difficulty=item.difficulty,
                status=item.status,
                current_revision_id=rev_id,
                subject=item.subject if hasattr(item, "subject") else None,
                chapter=item.chapter if hasattr(item, "chapter") else None,
                suitable_for=item.suitable_for if hasattr(item, "suitable_for") else [],
            )
            rev = QuestionRevision(
                id=rev_id,
                question_id=q_id,
                revision_number=1,
                statement_en=item.statement_en,
                statement_bn=item.statement_bn,
                explanation_en=item.explanation_en,
                explanation_bn=item.explanation_bn,
                source_info=item.source_info,
                created_by=creator_id,
            )
            for opt in item.options:
                opt_record = QuestionOption(
                    id=uuid.uuid4(),
                    revision_id=rev_id,
                    option_key=opt.option_key,
                    text_en=opt.text_en,
                    text_bn=opt.text_bn,
                    is_correct=opt.is_correct,
                )
                options.append(opt_record)

            questions.append(q)
            revisions.append(rev)

        self.db.add_all(questions)
        self.db.add_all(revisions)
        self.db.add_all(options)
        await self.db.flush()
        return questions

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
