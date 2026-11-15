# Database Design & Invariants

## 1. Relational Entity Overview

```
[exam_categories]
   ▲
   └── [subjects]
          ▲
          └── [topics]
                 ▲
                 └── [questions] ──1:N──► [question_revisions]
                                                 │
                                                 ├──1:N──► [question_options]
                                                 │
[exams] ──1:N──► [exam_sections] ──1:N──► [exam_questions]
   │
   └──1:N──► [exam_attempts]
                   │
                   ├──1:N──► [attempt_answers]
                   └──1:1──► [attempt_results]
```

---

## 2. Table Specifications

### 2.1 `users` (Mirrored from Supabase Auth)
- `id`: UUID (Primary Key, matches `auth.users.id`)
- `email`: VARCHAR(255) NOT NULL UNIQUE
- `full_name`: VARCHAR(255)
- `role`: VARCHAR(32) NOT NULL DEFAULT 'STUDENT' (`STUDENT`, `ADMIN`, `MODERATOR`)
- `preferred_language`: VARCHAR(10) NOT NULL DEFAULT 'en' (`en`, `bn`)
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()

### 2.2 `exam_categories`
- `id`: UUID PRIMARY KEY DEFAULT gen_random_uuid()
- `slug`: VARCHAR(64) NOT NULL UNIQUE (e.g., `wbcs-prelims`, `wb-police-si`)
- `name_en`: VARCHAR(255) NOT NULL
- `name_bn`: VARCHAR(255) NOT NULL
- `is_active`: BOOLEAN NOT NULL DEFAULT TRUE

### 2.3 `subjects` & `topics`
- `subjects`: `id`, `category_id`, `name_en`, `name_bn`, `slug`
- `topics`: `id`, `subject_id`, `name_en`, `name_bn`, `slug`

### 2.4 `questions` & `question_revisions`
- `questions`:
  - `id`: UUID PRIMARY KEY DEFAULT gen_random_uuid()
  - `current_revision_id`: UUID NULL (foreign key to `question_revisions`)
  - `topic_id`: UUID NOT NULL REFERENCES `topics(id)`
  - `difficulty`: VARCHAR(16) NOT NULL (`EASY`, `MEDIUM`, `HARD`)
  - `status`: VARCHAR(16) NOT NULL (`DRAFT`, `IN_REVIEW`, `PUBLISHED`, `ARCHIVED`)
  - `created_at`, `updated_at`: TIMESTAMPTZ
- `question_revisions`:
  - `id`: UUID PRIMARY KEY DEFAULT gen_random_uuid()
  - `question_id`: UUID NOT NULL REFERENCES `questions(id)`
  - `revision_number`: INT NOT NULL
  - `statement_en`: TEXT NOT NULL
  - `statement_bn`: TEXT NULL
  - `explanation_en`: TEXT NULL
  - `explanation_bn`: TEXT NULL
  - `source_info`: TEXT NULL (e.g., "WBCS Prelims 2022 Q43")
  - `created_by`: UUID REFERENCES `users(id)`
  - `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
  - UNIQUE(`question_id`, `revision_number`)
- `question_options`:
  - `id`: UUID PRIMARY KEY DEFAULT gen_random_uuid()
  - `revision_id`: UUID NOT NULL REFERENCES `question_revisions(id)`
  - `option_key`: VARCHAR(4) NOT NULL (`A`, `B`, `C`, `D`)
  - `text_en`: TEXT NOT NULL
  - `text_bn`: TEXT NULL
  - `is_correct`: BOOLEAN NOT NULL DEFAULT FALSE

### 2.5 `exams` & `exam_questions`
- `exams`:
  - `id`: UUID PRIMARY KEY DEFAULT gen_random_uuid()
  - `category_id`: UUID NOT NULL REFERENCES `exam_categories(id)`
  - `slug`: VARCHAR(128) NOT NULL UNIQUE
  - `title_en`: VARCHAR(255) NOT NULL
  - `title_bn`: VARCHAR(255) NOT NULL
  - `exam_type`: VARCHAR(32) NOT NULL (`FULL_MOCK`, `SECTIONAL`, `TOPIC_PRACTICE`)
  - `duration_minutes`: INT NOT NULL (e.g., 150 for WBCS)
  - `total_marks`: NUMERIC(6, 2) NOT NULL
  - `positive_marks_per_question`: NUMERIC(4, 2) NOT NULL DEFAULT 1.00
  - `negative_marks_per_question`: NUMERIC(4, 2) NOT NULL DEFAULT 0.33
  - `is_published`: BOOLEAN NOT NULL DEFAULT FALSE
  - `is_free`: BOOLEAN NOT NULL DEFAULT TRUE
- `exam_questions`:
  - `id`: UUID PRIMARY KEY DEFAULT gen_random_uuid()
  - `exam_id`: UUID NOT NULL REFERENCES `exams(id)`
  - `question_id`: UUID NOT NULL REFERENCES `questions(id)`
  - `order_index`: INT NOT NULL
  - `marks_weight`: NUMERIC(4, 2) NULL
  - UNIQUE(`exam_id`, `question_id`)
  - UNIQUE(`exam_id`, `order_index`)

### 2.6 `exam_attempts` & `attempt_answers`
- `exam_attempts`:
  - `id`: UUID PRIMARY KEY DEFAULT gen_random_uuid()
  - `exam_id`: UUID NOT NULL REFERENCES `exams(id)`
  - `user_id`: UUID NOT NULL REFERENCES `users(id)`
  - `status`: VARCHAR(32) NOT NULL DEFAULT 'NOT_STARTED' (`NOT_STARTED`, `IN_PROGRESS`, `SUBMITTED`, `EXPIRED`, `CANCELLED`)
  - `started_at`: TIMESTAMPTZ NULL
  - `expires_at`: TIMESTAMPTZ NULL
  - `submitted_at`: TIMESTAMPTZ NULL
  - `client_ip`: VARCHAR(45) NULL
  - `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
  - UNIQUE(`user_id`, `exam_id`, `started_at`)
- `attempt_answers`:
  - `id`: UUID PRIMARY KEY DEFAULT gen_random_uuid()
  - `attempt_id`: UUID NOT NULL REFERENCES `exam_attempts(id)` ON DELETE CASCADE
  - `question_id`: UUID NOT NULL REFERENCES `questions(id)`
  - `selected_option_id`: UUID NULL REFERENCES `question_options(id)`
  - `is_marked_for_review`: BOOLEAN NOT NULL DEFAULT FALSE
  - `version`: INT NOT NULL DEFAULT 1
  - `time_spent_seconds`: INT NOT NULL DEFAULT 0
  - `last_saved_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
  - UNIQUE(`attempt_id`, `question_id`)
- `attempt_results`:
  - `id`: UUID PRIMARY KEY DEFAULT gen_random_uuid()
  - `attempt_id`: UUID NOT NULL UNIQUE REFERENCES `exam_attempts(id)` ON DELETE CASCADE
  - `total_questions`: INT NOT NULL
  - `attempted_count`: INT NOT NULL
  - `correct_count`: INT NOT NULL
  - `incorrect_count`: INT NOT NULL
  - `unattempted_count`: INT NOT NULL
  - `score`: NUMERIC(6, 2) NOT NULL
  - `accuracy_percentage`: NUMERIC(5, 2) NOT NULL
  - `calculated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()

---

## 3. Database Invariants
1. **Answer Immutability during Review**: Attempt answers cannot be modified once `attempt.status` is `SUBMITTED` or `EXPIRED`.
2. **Correct Answer Secrecy**: The database views and API queries for student attempt retrieval explicitly project options without `is_correct`.
3. **Idempotent Results**: Attempt calculation is run strictly once in a serialized transaction. Repeated submission calls return the existing `attempt_results` record.
