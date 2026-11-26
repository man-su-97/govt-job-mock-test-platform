import uuid
from typing import List, Optional
from pydantic import BaseModel


class TopicBase(BaseModel):
    id: uuid.UUID
    slug: str
    name_en: str
    name_bn: str

    class Config:
        from_attributes = True


class SubjectBase(BaseModel):
    id: uuid.UUID
    slug: str
    name_en: str
    name_bn: str
    topics: List[TopicBase] = []

    class Config:
        from_attributes = True


class CategoryResponse(BaseModel):
    id: uuid.UUID
    slug: str
    name_en: str
    name_bn: Optional[str] = None
    description_en: Optional[str] = None
    is_active: bool
    subjects: List[SubjectBase] = []

    class Config:
        from_attributes = True


class CategoryCreateRequest(BaseModel):
    name_en: str
    name_bn: Optional[str] = None
    slug: Optional[str] = None
    description_en: Optional[str] = None
    icon_name: Optional[str] = None


class CategoryUpdateRequest(BaseModel):
    name_en: Optional[str] = None
    name_bn: Optional[str] = None
    slug: Optional[str] = None
    description_en: Optional[str] = None
    icon_name: Optional[str] = None
    is_active: Optional[bool] = None


class TopicItem(BaseModel):
    id: Optional[uuid.UUID] = None
    slug: str
    name_en: str
    name_bn: Optional[str] = None
    subject: Optional[str] = None
    exam_count: int = 0

    class Config:
        from_attributes = True


class TopicCreateRequest(BaseModel):
    name_en: str
    name_bn: Optional[str] = None
    subject: Optional[str] = "Math"
    slug: Optional[str] = None
