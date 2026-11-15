# System Architecture & Design Specification

## 1. Modular Monolith Architecture

The platform operates as a clean, decoupled modular monolith:

```
[Mobile / Web Client]
   (Next.js App Router, Static Pages on Cloudflare Pages)
         │
         │ REST / JSON (JWT in Authorization Header)
         ▼
[Backend Modular Monolith]
   (FastAPI on Render / Container)
   ├── api/v1/ (Routing & Input Serialization)
   ├── core/ (Security, Config, Error Handlers, Supabase JWT verification)
   ├── services/ (Domain Logic: Exam Engine, Scoring, Ingestion)
   ├── repositories/ (Database access abstractions)
   └── db/ (SQLAlchemy 2.0 Async Models, Alembic Migrations)
         │
         ├──► [Supabase PostgreSQL] (Transactional data & RLS)
         ├──► [Supabase Auth] (JWT verification & Identity)
         └──► [Gemini 1.5 / 2.0 API] (Admin ingestion drafting only)
```

---

## 2. Examination Engine State Machine

```
               [ User requests exam start ]
                            │
                            ▼
                    ┌───────────────┐
                    │  NOT_STARTED  │
                    └───────┬───────┘
                            │ (verify eligibility, snapshot exam, compute expires_at)
                            ▼
                    ┌───────────────┐
         ┌─────────►│  IN_PROGRESS  │◄─────────┐
         │          └───────┬───────┘          │
(Autosave answer,           │                  │ (Autosave answer,
 version = v + 1)           │                  │  version = v + 1)
         └──────────────────┘                  │
                            │                  │
            ┌───────────────┴───────────────┐  │
            │                               │  │
    (Explicit Submit)             (Server Timer Expired)
            │                               │
            ▼                               ▼
    ┌───────────────┐               ┌───────────────┐
    │   SUBMITTED   │               │    EXPIRED    │
    └───────┬───────┘               └───────┬───────┘
            │                               │
            └───────────────┬───────────────┘
                            ▼
           [ Server computes score & accuracy; ]
           [ Persists ExamResult; unmasks keys ]
```

### Allowed State Transitions
- `NOT_STARTED` -> `IN_PROGRESS`
- `IN_PROGRESS` -> `SUBMITTED`
- `IN_PROGRESS` -> `EXPIRED`
- `IN_PROGRESS` -> `CANCELLED`
- No transitions permitted out of `SUBMITTED`, `EXPIRED`, or `CANCELLED`.

---

## 3. Concurrency & Network Loss Resilience

### Optimistic Concurrency on Autosave
1. When an attempt starts, client receives attempt ID and question roster.
2. For each question, an answer record maintains an integer `version` field starting at `0`.
3. When student selects or changes an option:
   - Client increments local `version`.
   - Sends payload: `{ question_id: uuid, selected_option_id: uuid, version: N }`.
4. Backend verifies that incoming `version > current_persisted_version`.
   - If true: persists new answer and new version.
   - If false (stale delayed packet arriving after a newer answer): rejects change, returns current persisted answer.
5. In case of network disconnection:
   - Client marks state as "Offline - changes queued".
   - Answers are saved in local IndexedDB / Zustand storage.
   - Upon reconnection, pending answers are dispatched in sequential order.

---

## 4. Security & Data Protection
- **Zero Answer Leakage**: The serialization schema for `ExamQuestion` during an active attempt strictly excludes `is_correct` and `explanation`.
- **JWT Authorization**: All `/api/v1/attempts/*` endpoints verify that `attempt.user_id == current_user.id`.
- **Server Clock Authority**: The remaining duration is calculated as `max(0, expires_at - now_utc)`. Client-side clock manipulation has no effect.
