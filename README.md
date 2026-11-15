# West Bengal Mock Test Platform

A reliable, mobile-first, freemium examination platform engineered specifically for West Bengal competitive examination aspirants (WBCS, WB Police SI/Constable, WBPSC Clerkship, Primary TET, and Food SI).

---

## 1. Architectural Highlights

- **Modular Monolith**: Clean separation between API, database repository, and domain services.
- **Mobile-First UX**: Built for narrow viewports starting from 360px width, minimum 44px touch targets, zero horizontal overflow, and bilingual English & Bengali typography.
- **Server Authority**: Exam timer deadlines, negative marks, and scores are 100% computed on the backend. Correct answers and explanations are strictly withheld from students until submission.
- **Offline & Reconnection Resilience**: Autosave employs optimistic concurrency control (`version` counter) to prevent stale overwrites. Answers are queued and flushed upon network recovery.
- **Curated Question Quality**: AI is strictly restricted to administrative ingestion assistance. All published questions require human verification.

---

## 2. Tech Stack

- **Frontend**: Next.js App Router, TypeScript (Strict Mode), Tailwind CSS, Zustand, Lucide Icons.
- **Backend**: FastAPI (Python 3.11+), Pydantic v2, SQLAlchemy 2.0 Async, asyncpg.
- **Database & Auth**: PostgreSQL (Supabase), Supabase Auth JWT.
- **Deployment**: Cloudflare Pages (Frontend Static Export) + Render / Container (FastAPI) + Supabase (Database).

---

## 3. Repository Structure

```
.
├── backend/
│   ├── app/
│   │   ├── api/v1/         # FastAPI endpoints (auth, exams, attempts, admin)
│   │   ├── core/           # Security, Supabase JWT verification, config, exceptions
│   │   ├── db/
│   │   │   ├── models/     # SQLAlchemy 2.0 async models
│   │   │   ├── base.py     # Declarative Base & UTC timestamp mixin
│   │   │   └── session.py  # Async database session factory
│   │   ├── schemas/        # Strict Pydantic v2 validation contracts
│   │   ├── services/       # Exam engine, optimistic concurrency autosave, scoring
│   │   └── main.py         # App factory, CORS, error handlers
│   ├── tests/
│   │   └── unit/           # Unit tests (scoring, negative marking, concurrency)
│   ├── Dockerfile
│   └── requirements.txt
│
├── frontend/
│   ├── src/
│   │   ├── app/            # Next.js App Router pages (auth, dashboard, exams, exam/[id], result)
│   │   ├── components/     # Mobile-first UI & exam components (Timer, Palette, QuestionCard)
│   │   ├── features/       # Feature views (dashboard, exam engine, results)
│   │   ├── lib/            # Typed ApiClient for FastAPI
│   │   ├── stores/         # Zustand exam store (offline queue, autosave, timer)
│   │   └── types/          # TypeScript domain contracts
│   ├── package.json
│   ├── tailwind.config.ts
│   └── tsconfig.json
│
├── docs/
│   ├── BLUEPRINT.md        # Master blueprint and plan preserved permanently
│   ├── PRD.md              # Product requirements document
│   ├── ARCHITECTURE.md     # System design & exam state machine
│   ├── DATABASE.md         # Relational schema & invariants
│   ├── API_CONTRACTS.md    # OpenAPI endpoint specifications
│   ├── SECURITY.md         # JWT verification & anti-cheat policies
│   ├── AGENT_RULES.md      # Grounding & non-hallucination constraints
│   └── EVALUATION.md       # Deterministic testing layers & release gates
│
├── scripts/
│   └── seed.py             # Database seed script with sample WBCS questions
├── docker-compose.yml
└── README.md
```

---

## 4. Quickstart Guide

### 4.1 Running with Docker Compose
To launch the FastAPI backend and Next.js frontend (connected directly to Supabase Postgres):
```bash
docker compose up --build
```
- API documentation: `http://localhost:8000/api/v1/docs`
- Mobile-first Web UI: `http://localhost:3000`

### 4.2 Running Backend Locally
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Run database connection check
python ../scripts/test_db_connection.py

# Launch development server
uvicorn app.main:app --reload --port 8000
```

### 4.3 Running Frontend Locally
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000` to interact with the mobile-first exam interface.

---

## 5. Running Tests

### Backend Unit & Business Logic Tests (61 Tests)
```bash
docker exec wb_mock_api python -m unittest discover tests -v
# Or run comprehensive test runner on host:
./scripts/run_all_tests.sh
```
Verifies:
- WBCS and WBPSC Clerkship scoring formulas (+1.0 / -0.33, +2.0 / -0.66).
- Optimistic concurrency version checks and atomic autosave.
- 5,000 concurrent student submission simulation with SKIP LOCKED pessimistic queuing.
- Bilingual Bengali Unicode (যুক্তাক্ষর) preservation and rendering.
- Role-based Access Control (RBAC) and bcrypt password verification.

### Frontend Type & Build Checks
```bash
cd frontend
npm run type-check
npm run build
```
