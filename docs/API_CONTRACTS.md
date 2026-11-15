# API Contracts Specification (v1)

Base URL: `/api/v1`
Authorization: `Bearer <Supabase_JWT>`

---

## 1. Authentication & User Profile

### `GET /api/v1/auth/me`
**Response 200**:
```json
{
  "id": "uuid",
  "email": "student@example.com",
  "full_name": "Raju Mondal",
  "role": "STUDENT",
  "preferred_language": "bn",
  "created_at": "2026-11-12T10:00:00Z"
}
```

### `PATCH /api/v1/auth/me`
**Request**:
```json
{
  "full_name": "Raju Mondal",
  "preferred_language": "bn"
}
```

---

## 2. Examination Discovery

### `GET /api/v1/exams`
Query Parameters:
- `category_slug` (optional): string
- `exam_type` (optional): `FULL_MOCK` | `SECTIONAL` | `TOPIC_PRACTICE`
- `is_free` (optional): boolean
- `page` (default 1), `limit` (default 20)

**Response 200**:
```json
{
  "items": [
    {
      "id": "uuid",
      "slug": "wbcs-prelims-2024-mock-01",
      "title_en": "WBCS Prelims 2024 Mock 1",
      "title_bn": "WBCS প্রিলিমস ২০২৪ মক ১",
      "category": {
        "slug": "wbcs",
        "name_en": "WBCS",
        "name_bn": "ডব্লিউবিসিএস"
      },
      "exam_type": "FULL_MOCK",
      "duration_minutes": 150,
      "total_questions": 200,
      "total_marks": 200.0,
      "positive_marks_per_question": 1.0,
      "negative_marks_per_question": 0.33,
      "is_free": true
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 20
}
```

### `GET /api/v1/exams/{id}`
Returns examination metadata and section breakdown without revealing questions.

---

## 3. Examination Engine (Critical Path)

### `POST /api/v1/attempts/start`
Starts a new attempt or resumes an existing active attempt for the authenticated student.
**Request**:
```json
{
  "exam_id": "uuid"
}
```
**Response 200 / 201**:
```json
{
  "attempt_id": "uuid",
  "exam_id": "uuid",
  "status": "IN_PROGRESS",
  "started_at": "2026-11-12T12:00:00Z",
  "expires_at": "2026-11-12T14:30:00Z",
  "server_time": "2026-11-12T12:00:01Z",
  "questions": [
    {
      "question_id": "uuid",
      "order_index": 1,
      "statement_en": "Who is known as the Father of the Bengali Renaissance?",
      "statement_bn": "কাকে বাংলার নবজাগরণের জনক বলা হয়?",
      "options": [
        { "id": "opt-1", "option_key": "A", "text_en": "Raja Ram Mohan Roy", "text_bn": "রাজা রামমোহন রায়" },
        { "id": "opt-2", "option_key": "B", "text_en": "Ishwar Chandra Vidyasagar", "text_bn": "ঈশ্বরচন্দ্র বিদ্যাসাগর" },
        { "id": "opt-3", "option_key": "C", "text_en": "Swami Vivekananda", "text_bn": "স্বামী বিবেকানন্দ" },
        { "id": "opt-4", "option_key": "D", "text_en": "Rabindranath Tagore", "text_bn": "রবীন্দ্রনাথ ঠাকুর" }
      ],
      "saved_answer": {
        "selected_option_id": null,
        "is_marked_for_review": false,
        "version": 0
      }
    }
  ]
}
```
*Note: `is_correct` and `explanation` are strictly suppressed.*

### `PUT /api/v1/attempts/{attempt_id}/answers`
Autosaves or updates the answer to a question using optimistic concurrency.
**Request**:
```json
{
  "question_id": "uuid",
  "selected_option_id": "opt-1",
  "is_marked_for_review": false,
  "version": 1,
  "time_spent_seconds": 25
}
```
**Response 200**:
```json
{
  "question_id": "uuid",
  "selected_option_id": "opt-1",
  "is_marked_for_review": false,
  "version": 1,
  "last_saved_at": "2026-11-12T12:01:25Z"
}
```
**Response 409 (Conflict - Stale version)**:
```json
{
  "detail": "STALE_VERSION",
  "current_version": 2,
  "current_answer": { ... }
}
```

### `POST /api/v1/attempts/{attempt_id}/submit`
Idempotent final submission. Enforces score calculation on backend.
**Request**:
```json
{
  "client_submit_time": "2026-11-12T14:28:10Z"
}
```
**Response 200**:
```json
{
  "attempt_id": "uuid",
  "status": "SUBMITTED",
  "submitted_at": "2026-11-12T14:28:11Z",
  "score": 152.34,
  "total_marks": 200.0,
  "total_questions": 200,
  "attempted_count": 180,
  "correct_count": 160,
  "incorrect_count": 20,
  "unattempted_count": 20,
  "accuracy_percentage": 88.89
}
```

### `GET /api/v1/attempts/{attempt_id}/results`
Returns comprehensive score breakdown and full question review with correct answers revealed.
Only accessible when `attempt.status` is `SUBMITTED` or `EXPIRED`.
