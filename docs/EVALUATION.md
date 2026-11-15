# Evaluation-Driven Development (Evals) & Release Gates

## 1. Deterministic Test Hierarchy

1. **Layer 1: Static Evaluation**
   - Frontend: `npm run lint` && `tsc --noEmit`
   - Backend: `ruff check .` && `mypy app`
2. **Layer 2: Unit Testing (Exam Engine & Scoring)**
   - Score calculation formula with negative marks (e.g. +1.0 for correct, -0.33 for wrong, 0 for unattempted).
   - Optimistic concurrency version checks on autosave.
   - Timer deadline calculations across timezones.
   - Idempotent submission handling.
3. **Layer 3: Integration Testing (Real PostgreSQL)**
   - Transactional isolation of concurrent start requests.
   - Attempt answer upsert behavior.
   - Verification that correct answers are omitted from student attempt payloads.
4. **Layer 4: Resilience Testing**
   - Simulated network connection drop and resume.
   - Out-of-order autosave packet arrival (older version arrives after newer version).
   - Attempt expiry handling when network cuts off before student presses submit.

---

## 2. Release Gates Matrix

| Milestone | Gate Criteria |
|-----------|---------------|
| Type Safety | Zero TypeScript compiler errors with `strict: true`; Zero backend typing errors |
| Exam Integrity | 100% passing tests on exam engine, autosave, scoring, and timer |
| Security | Zero unauthenticated or cross-student attempt access; Zero answer key leakage |
| Mobile UX | 360px viewport tested with zero horizontal overflow and >=44px touch targets |
