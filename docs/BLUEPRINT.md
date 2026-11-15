# Final execution blueprint: West Bengal Mock Test Platform

This document preserves the foundational blueprint, product requirements, architectural decisions, and agent operating model for the West Bengal Mock Test Platform.

---

## 1. Project Direction

- **Audience**: West Bengal competitive examination aspirants (WBCS, WB Police SI/Constable, WBPSC Clerkship, Food SI, Primary TET, etc.).
- **Product**: Mobile-first examination engine for full-length mock examinations and topic-wise practice.
- **Business Model**: Freemium (free tier mock tests + practice questions, future premium tiers/credits).
- **Question Bank**: Admin-curated + AI-assisted ingestion with mandatory human verification before publishing.
- **Design Strategy**: Mobile-first (designed strictly from 360px viewport upwards; minimum 44px touch targets; Bengali & English bilingual support).
- **Initial Budget Target**: ₹0/month infrastructure (Cloudflare Pages + Render Free / Container + Supabase PostgreSQL & Auth).

### Core Technology Stack
- **Frontend**: Next.js App Router, TypeScript (Strict Mode), Tailwind CSS, Zustand, TanStack Query.
- **Backend**: FastAPI (Python 3.11+), Pydantic v2, SQLAlchemy 2.0 Async, asyncpg, Alembic.
- **Database & Auth**: Supabase PostgreSQL, Supabase Auth (JWT verification).
- **AI**: Gemini API, strictly bounded to admin-side extraction, parsing, and draft question generation. Never in student exam critical path.
- **Deployment**: Static export on Cloudflare Pages, FastAPI container on Render, Supabase Managed Database.

---

## 2. Core Architectural Invariants

1. **Deterministic Authority**:
   - Scores, deadlines, attempt states, and permissions are 100% computed and enforced by the server.
   - Frontend timers are display-only countdowns.
   - Correct answer keys are never delivered to a student client during an active attempt.
2. **Offline-Resilience & Autosave**:
   - Autosave uses optimistic concurrency versioning (`version` counter) to avoid overwriting newer answers with stale retries.
   - Unsaved state is queued on the client and flushed when connectivity recovers.
3. **Database Invariants**:
   - One answer per attempt/question via unique constraint `(attempt_id, question_id)`.
   - Published questions and question revisions are immutable; edits create new revisions.
   - Idempotent attempt initialization and idempotent submission.
   - UTC timezone-aware timestamps everywhere.

---

## 3. Repository Structure

```
wb-mock-platform/
│
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── (auth)/
│   │   │   ├── (student)/
│   │   │   ├── (admin)/
│   │   │   └── layout.tsx
│   │   ├── components/
│   │   │   ├── ui/
│   │   │   ├── layout/
│   │   │   ├── exam/
│   │   │   └── feedback/
│   │   ├── features/
│   │   │   ├── authentication/
│   │   │   ├── dashboard/
│   │   │   ├── exams/
│   │   │   ├── practice/
│   │   │   ├── results/
│   │   │   └── admin/
│   │   ├── lib/
│   │   ├── hooks/
│   │   ├── stores/
│   │   ├── schemas/
│   │   └── types/
│   ├── public/
│   ├── tests/
│   └── next.config.ts
│
├── backend/
│   ├── app/
│   │   ├── api/v1/
│   │   ├── core/
│   │   ├── db/
│   │   │   ├── models/
│   │   │   └── session.py
│   │   ├── schemas/
│   │   ├── repositories/
│   │   ├── services/
│   │   ├── integrations/
│   │   └── main.py
│   ├── migrations/
│   ├── tests/
│   │   ├── unit/
│   │   ├── integration/
│   │   └── contract/
│   ├── Dockerfile
│   └── requirements.txt
│
├── contracts/
│   ├── api/
│   └── schemas/
│
├── docs/
│   ├── BLUEPRINT.md
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE.md
│   ├── API_CONTRACTS.md
│   ├── SECURITY.md
│   ├── AGENT_RULES.md
│   └── EVALUATION.md
│
├── scripts/
│   ├── seed.py
│   └── backup.sh
│
├── docker-compose.yml
└── README.md
```
