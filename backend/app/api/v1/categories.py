from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from typing import List

from app.db.models.category import ExamCategory, Subject
from app.db.session import get_db
from app.schemas.category import CategoryResponse

router = APIRouter(prefix="/categories", tags=["Exam Categories"])


@router.get("", response_model=List[CategoryResponse])
async def list_categories(db: AsyncSession = Depends(get_db)):
    """
    Returns all active exam categories with their full nested subject and topic hierarchy.
    Used by the student dashboard to populate the 3-level filter: Exam → Subject → Chapter.
    """
    query = (
        select(ExamCategory)
        .options(
            selectinload(ExamCategory.subjects).selectinload(Subject.topics)
        )
        .where(ExamCategory.is_active.is_(True))
        .order_by(ExamCategory.name_en)
    )
    res = await db.execute(query)
    categories = res.scalars().all()
    return [CategoryResponse.model_validate(c) for c in categories]
