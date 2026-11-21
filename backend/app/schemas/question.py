import math
import uuid
from typing import Any, List, Optional
from pydantic import BaseModel, Field, field_validator, model_validator


class QuestionOptionPublic(BaseModel):
    id: uuid.UUID
    option_key: str
    text_en: Optional[str] = None
    text_bn: Optional[str] = None
    is_correct: Optional[bool] = None

    class Config:
        from_attributes = True


class QuestionOptionReview(QuestionOptionPublic):
    is_correct: bool


class QuestionOptionResponse(QuestionOptionPublic):
    is_correct: bool = False



class QuestionPublic(BaseModel):
    question_id: uuid.UUID
    order_index: int
    statement_en: Optional[str] = None
    statement_bn: Optional[str] = None
    subject: Optional[str] = None
    chapter: Optional[str] = None
    suitable_for: List[str] = []
    options: List[QuestionOptionPublic]

    class Config:
        from_attributes = True


class QuestionReviewDetail(BaseModel):
    question_id: uuid.UUID
    order_index: int
    statement_en: Optional[str] = None
    statement_bn: Optional[str] = None
    explanation_en: Optional[str] = None
    explanation_bn: Optional[str] = None
    subject: Optional[str] = None
    chapter: Optional[str] = None
    suitable_for: List[str] = []
    options: List[QuestionOptionReview]
    user_selected_option_id: Optional[uuid.UUID] = None
    is_correct_selection: Optional[bool] = None
    is_marked_for_review: Optional[bool] = False

    class Config:
        from_attributes = True


class QuestionAiHintResponse(BaseModel):
    question_id: uuid.UUID
    explanation_en: Optional[str] = None
    explanation_bn: Optional[str] = None
    hint_en: Optional[str] = None
    hint_bn: Optional[str] = None
    cached: bool = False


# Admin Schemas
class QuestionOptionCreate(BaseModel):
    option_key: str = Field(..., max_length=4)
    text_en: Optional[str] = None
    text_bn: Optional[str] = None
    is_correct: bool = False

    @field_validator('text_en', 'text_bn', mode='before')
    def parse_empty_as_none(cls, v):
        if v is None:
            return None
        # Handle pandas NaN
        if isinstance(v, float) and v != v:
            return None
        val = str(v).strip()
        if not val or val.lower() in ("nan", "none", "null"):
            return None
        return val


class QuestionOptionUpdate(BaseModel):
    option_key: Optional[str] = None
    text_en: Optional[str] = None
    text_bn: Optional[str] = None
    is_correct: Optional[bool] = None

    @field_validator('text_en', 'text_bn', mode='before')
    def parse_empty_as_none(cls, v):
        if v is None:
            return None
        # Handle pandas NaN
        if isinstance(v, float) and v != v:
            return None
        val = str(v).strip()
        if not val or val.lower() in ("nan", "none", "null"):
            return None
        return val


class QuestionRevisionCreate(BaseModel):
    statement_en: Optional[str] = None
    statement_bn: Optional[str] = None
    explanation_en: Optional[str] = None
    explanation_bn: Optional[str] = None
    source_info: Optional[str] = None
    options: List[QuestionOptionCreate] = []

    @field_validator('statement_en', 'statement_bn', 'explanation_en', 'explanation_bn', mode='before')
    def parse_empty_as_none(cls, v):
        if v is None:
            return None
        if isinstance(v, float) and v != v:
            return None
        val = str(v).strip()
        if not val or val.lower() in ("nan", "none", "null"):
            return None
        return val


class QuestionCreate(BaseModel):
    topic_id: uuid.UUID
    difficulty: str = "MEDIUM"  # EASY, MEDIUM, HARD
    status: str = "PUBLISHED"
    statement_en: Optional[str] = None
    statement_bn: Optional[str] = None
    explanation_en: Optional[str] = None
    explanation_bn: Optional[str] = None
    source_info: Optional[str] = None
    subject: Optional[str] = None
    chapter: Optional[str] = None
    suitable_for: List[str] = []
    options: List[QuestionOptionCreate]

    @field_validator('statement_en', 'statement_bn', 'explanation_en', 'explanation_bn', mode='before')
    def parse_empty_as_none(cls, v):
        if v is None:
            return None
        if isinstance(v, float) and v != v:
            return None
        val = str(v).strip()
        if not val or val.lower() in ("nan", "none", "null"):
            return None
        return val


class QuestionUpdate(BaseModel):
    topic_id: Optional[uuid.UUID] = None
    difficulty: Optional[str] = None
    status: Optional[str] = None
    statement_en: Optional[str] = None
    statement_bn: Optional[str] = None
    explanation_en: Optional[str] = None
    explanation_bn: Optional[str] = None
    source_info: Optional[str] = None
    subject: Optional[str] = None
    chapter: Optional[str] = None
    suitable_for: Optional[List[str]] = None
    options: Optional[List[QuestionOptionUpdate]] = None

    @field_validator('statement_en', 'statement_bn', 'explanation_en', 'explanation_bn', mode='before')
    def parse_empty_as_none(cls, v):
        if v is None:
            return None
        if isinstance(v, float) and v != v:
            return None
        val = str(v).strip()
        if not val or val.lower() in ("nan", "none", "null"):
            return None
        return val
