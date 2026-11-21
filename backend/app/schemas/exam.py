import uuid
from datetime import datetime
from decimal import Decimal
from typing import List, Optional
from pydantic import BaseModel


class ExamCategorySimple(BaseModel):
    id: uuid.UUID
    slug: str
    name_en: str
    name_bn: Optional[str] = None
    description_en: Optional[str] = None
    icon_name: Optional[str] = None
    is_active: bool = True

    class Config:
        from_attributes = True


class ExamListItem(BaseModel):
    id: uuid.UUID
    slug: str
    title_en: str
    title_bn: str
    description_en: Optional[str] = None
    description_bn: Optional[str] = None
    category: Optional[ExamCategorySimple] = None
    categories: List[ExamCategorySimple] = []
    is_featured: bool = False
    subject: Optional[str] = None
    chapter: Optional[str] = None
    suitable_for: List[str] = []
    exam_type: str
    duration_minutes: int
    total_marks: Decimal
    positive_marks_per_question: Decimal
    negative_marks_per_question: Decimal
    pass_percentage: Decimal
    is_published: bool = True
    is_free: bool
    question_count: int = 0
    is_scheduled_event: bool = False
    scheduled_start_at: Optional[datetime] = None
    scheduled_end_at: Optional[datetime] = None
    syllabus_notes: Optional[str] = None

    class Config:
        from_attributes = True


class ExamListResponse(BaseModel):
    items: List[ExamListItem]
    total: int
    page: int
    limit: int


class ExamCreate(BaseModel):
    category_id: Optional[uuid.UUID] = None
    category_ids: List[uuid.UUID] = []
    is_featured: bool = False
    slug: str
    title_en: str
    title_bn: str
    description_en: Optional[str] = None
    description_bn: Optional[str] = None
    subject: Optional[str] = None
    chapter: Optional[str] = None
    suitable_for: List[str] = []
    exam_type: str = "FULL_MOCK"
    duration_minutes: int = 120
    total_marks: Decimal = Decimal("100.00")
    positive_marks_per_question: Decimal = Decimal("1.00")
    negative_marks_per_question: Decimal = Decimal("0.33")
    pass_percentage: Decimal = Decimal("40.00")
    is_published: bool = True
    is_free: bool = True
    is_scheduled_event: bool = False
    scheduled_start_at: Optional[datetime] = None
    scheduled_end_at: Optional[datetime] = None
    syllabus_notes: Optional[str] = None
    question_ids: List[uuid.UUID] = []
