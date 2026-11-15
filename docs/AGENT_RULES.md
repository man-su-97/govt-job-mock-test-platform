# Agent Rules & Coding Constraints

Every coding agent working on the West Bengal Mock Test Platform MUST adhere to these non-negotiable rules.

---

## 1. Grounding & Non-Hallucination Rules

1. **Source of Truth**: Treat `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/API_CONTRACTS.md`, and existing code as the sole source of truth.
2. **Never Invent**: Never invent API endpoints, database columns, query parameters, environment variables, package dependencies, or library semantics.
3. **Inspect Before Modifying**: Inspect existing files and contracts before modifying or referencing them.
4. **Explicit Assumptions**: If a required detail or edge case is unspecified, explicitly document the assumption or request clarification.
5. **No Fabricated Outputs**: Never fabricate test results, execution logs, coverage metrics, or benchmark numbers.
6. **Citation Requirement**: Cite the exact file path and symbol supporting implementation choices.
7. **Preserve Existing Behavior**: Preserve existing functionality and passing tests unless a task explicitly authorizes a breaking change.
8. **No Weakening**: Never weaken tests, type assertions, or security controls to make a build or test suite pass.

---

## 2. Technical & Code Quality Constraints

### Frontend (Next.js / TypeScript / React)
- **TypeScript Strict Mode**: Zero TypeScript `any`. All props, states, and API responses must be explicitly typed.
- **Mobile-First 360px Viewport**: Layouts must not overflow horizontally on a 360px wide screen.
- **Minimum Touch Targets**: All interactive elements (buttons, radio options, navigation icons) must be at least 44x44 CSS pixels.
- **Static Export Compatible**: Do not use Next.js server actions, middleware, or runtime node server dependencies in client-rendered pages; all dynamic operations call FastAPI directly.
- **Zero Secrets**: Never embed database credentials, Supabase service-role keys, or payment secrets in the frontend.
- **Bilingual Support**: Accommodate both English and Bengali text without text clipping, awkward wrapping, or character distortion.

### Backend (FastAPI / SQLAlchemy / Python)
- **Pydantic Validation**: All incoming requests and outgoing responses must pass strict Pydantic schemas.
- **Async SQLAlchemy 2.0**: Use modern 2.0 select/insert style with explicit session management; no raw string concatenation for SQL.
- **Server Authority**:
  - Scores, negative marks, remaining examination time, and attempt completion are strictly calculated on the backend.
  - Never trust client-submitted scores or deadlines.
  - Students must NEVER receive correct answers or explanations during an active examination.
- **Concurrency & Idempotency**:
  - Autosave must use optimistic concurrency (version checks) to prevent out-of-order stale overrides.
  - Exam initialization and final submission must be idempotent.
- **Timezone Invariance**: All database and API timestamps must be UTC (`datetime.now(timezone.utc)`).

---

## 3. Human Approval Gates

The following modifications require explicit review and approval from the user:
- Schema changes / Alembic migrations affecting existing columns.
- Addition of new external dependencies.
- Modifications to Supabase JWT verification, RLS, or role authorization logic.
- Modifications to exam timer, negative marking formulas, or scoring algorithms.
- Production environment configurations and secrets.
