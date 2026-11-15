# Security & Verification Specification

## 1. Authentication & Authorization Boundaries
1. **Supabase JWT Verification**:
   - The FastAPI backend validates the JWT issued by Supabase Auth using the project's JWT secret or JWKS public keys.
   - Extracts `sub` (User UUID) and matches against `users` table.
2. **Role Enforcement**:
   - Routes under `/api/v1/admin/*` require role `ADMIN` or `MODERATOR`.
   - Attempt routes (`/api/v1/attempts/*`) strictly verify `attempt.user_id == current_user.id`.
3. **No Direct Client Database Writes**:
   - Supabase PostgREST is disabled or tightly locked down by Row Level Security (RLS) to read-only for public catalog data.
   - All state mutations (attempts, answers, scoring, admin question edits) MUST route through the FastAPI modular monolith.

## 2. Examination Anti-Tamper & Integrity
- **Timer Tampering**: Timer expiration is calculated strictly by `attempt.expires_at <= datetime.now(timezone.utc)`. Any answer submitted post-deadline is rejected or auto-submitted.
- **Answer Leaks**: SQL queries in the student attempt service execute a projection excluding `is_correct` and `explanation`.
- **Duplicate & Simultaneous Starts**: Transaction locks or unique index on `(user_id, exam_id, active_status)` prevent a student from launching parallel conflicting attempts for the same exam.
