import asyncio
import uuid
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select, text

from app.api.v1.api import api_router
from app.core.config import settings
from app.core.exceptions import DomainException
from app.core.security import hash_password
from app.db.base import Base
from app.db.models.user import User
from app.db.session import async_session_factory, engine
from app.services.exam_queue_worker import run_exam_queue_worker


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure database schema is migrated and columns exist
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            await conn.execute(
                text(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS hashed_password VARCHAR(255);"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(255);"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(32) DEFAULT 'STUDENT';"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS preferred_language VARCHAR(10) DEFAULT 'en';"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_tier VARCHAR(32) DEFAULT 'FREE';"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS batch_name VARCHAR(128) DEFAULT 'General 2025 Aspirant Batch';"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(32) DEFAULT 'ACTIVE';"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_number VARCHAR(20);"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS mock_credits INTEGER DEFAULT 25;"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;"
                )
            )
            await conn.execute(
                text(
                    """
                    CREATE TABLE IF NOT EXISTS auth_events (
                        id UUID PRIMARY KEY,
                        event_type VARCHAR(32) NOT NULL,
                        email VARCHAR(255) NOT NULL,
                        ip_address VARCHAR(45),
                        failure_reason VARCHAR(255),
                        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                    );
                    """
                )
            )
            await conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_auth_events_created_at ON auth_events (created_at DESC);"
                )
            )
            await conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_auth_events_event_type ON auth_events (event_type);"
                )
            )
            await conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_auth_events_email ON auth_events (email);"
                )
            )
            # Exams taxonomy columns
            await conn.execute(
                text(
                    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS subject VARCHAR(64);"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS chapter VARCHAR(255);"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS suitable_for JSON DEFAULT '[]'::json;"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS ai_processing_status VARCHAR(32) DEFAULT 'NONE';"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS ai_total_questions INTEGER DEFAULT 0;"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS ai_processed_questions INTEGER DEFAULT 0;"
                )
            )
            # Live & Scheduled Event Columns
            await conn.execute(
                text(
                    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS is_scheduled_event BOOLEAN DEFAULT FALSE;"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS scheduled_start_at TIMESTAMPTZ;"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS scheduled_end_at TIMESTAMPTZ;"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS syllabus_notes TEXT;"
                )
            )
            # Questions taxonomy columns
            await conn.execute(
                text(
                    "ALTER TABLE questions ADD COLUMN IF NOT EXISTS subject VARCHAR(64);"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE questions ADD COLUMN IF NOT EXISTS chapter VARCHAR(255);"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE questions ADD COLUMN IF NOT EXISTS suitable_for JSON DEFAULT '[]'::json;"
                )
            )
            # Test Versioning and Immutable Snapshot Columns
            await conn.execute(
                text(
                    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS exam_version INTEGER DEFAULT 1;"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS scoring_snapshot JSON;"
                )
            )
            await conn.execute(
                text(
                    "ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS attempt_mode VARCHAR(32) DEFAULT 'EXAM';"
                )
            )
            # Concurrency & Performance Indexes for 5,000 Concurrent Submissions
            await conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_exam_attempts_exam_status ON exam_attempts(exam_id, status);"
                )
            )
            await conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_attempt_results_score ON attempt_results(score DESC);"
                )
            )
            await conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_attempt_answers_attempt_q ON attempt_answers(attempt_id, question_id);"
                )
            )
            # Persistent AI Solution Processing Queue Table
            await conn.execute(
                text(
                    """
                    CREATE TABLE IF NOT EXISTS exam_processing_queue (
                        id UUID PRIMARY KEY,
                        exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
                        status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
                        error_log TEXT,
                        explicit_api_key VARCHAR(255),
                        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
                    );
                    """
                )
            )
            await conn.execute(
                text("CREATE INDEX IF NOT EXISTS ix_exam_processing_queue_exam_id ON exam_processing_queue(exam_id);")
            )
            await conn.execute(
                text("CREATE INDEX IF NOT EXISTS ix_exam_processing_queue_status ON exam_processing_queue(status);")
            )
            await conn.execute(
                text("CREATE INDEX IF NOT EXISTS ix_exam_processing_queue_created_at ON exam_processing_queue(created_at);")
            )
            # AI System Settings Table
            await conn.execute(
                text(
                    """
                    CREATE TABLE IF NOT EXISTS ai_settings (
                        id VARCHAR(64) PRIMARY KEY DEFAULT 'default',
                        provider VARCHAR(32) NOT NULL DEFAULT 'openai',
                        model_name VARCHAR(128) NOT NULL DEFAULT 'gpt-4o-mini',
                        api_key TEXT,
                        custom_base_url VARCHAR(512),
                        created_at TIMESTAMPTZ DEFAULT NOW(),
                        updated_at TIMESTAMPTZ DEFAULT NOW()
                    );
                    """
                )
            )
            with suppress(Exception):
                await conn.execute(
                    text("ALTER TABLE question_revisions ALTER COLUMN statement_en DROP NOT NULL;")
                )
            with suppress(Exception):
                await conn.execute(
                    text("ALTER TABLE question_options ALTER COLUMN text_en DROP NOT NULL;")
                )
            print("Database schema verified and columns ensured.")
    except Exception as e:
        print(f"Schema migration error: {e}")

    # Seed default Admin and Demo Student accounts in non-production environments only
    if settings.ENVIRONMENT.lower() != "production":
        try:
            async with async_session_factory() as db:
                admin_res = await db.execute(
                    select(User).where(User.email == "admin@wbcs.gov.in")
                )
                if not admin_res.scalar_one_or_none():
                    admin_user = User(
                        id=uuid.UUID("00000000-0000-0000-0000-000000000099"),
                        email="admin@wbcs.gov.in",
                        hashed_password=hash_password("admin123"),
                        full_name="WBPSC Exam Controller",
                        role="ADMIN",
                        preferred_language="en",
                        subscription_tier="PREMIUM",
                        batch_name="WBPSC Staff & Controllers",
                    )
                    db.add(admin_user)
                    await db.commit()
                    print("Seeded Admin: admin@wbcs.gov.in")

                student_res = await db.execute(
                    select(User).where(User.email == "student@wbcsaspirant.in")
                )
                if not student_res.scalar_one_or_none():
                    student_user = User(
                        id=uuid.UUID("00000000-0000-0000-0000-000000000001"),
                        email="student@wbcsaspirant.in",
                        hashed_password=hash_password("password123"),
                        full_name="Demo Aspirant",
                        role="STUDENT",
                        preferred_language="en",
                        subscription_tier="FREE",
                        batch_name="WBCS 2025 Foundation Batch",
                    )
                    db.add(student_user)
                    await db.commit()
                    print("Seeded Demo Student: student@wbcsaspirant.in")
        except Exception as e:
            print(f"Initial user seed error: {e}")

    # Start persistent database queue worker (poll interval = 10s)
    worker_task = asyncio.create_task(run_exam_queue_worker(poll_interval=10))

    try:
        yield
    finally:
        worker_task.cancel()
        with suppress(asyncio.CancelledError):
            await worker_task


app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    docs_url=f"{settings.API_V1_STR}/docs",
    redoc_url=f"{settings.API_V1_STR}/redoc",
    lifespan=lifespan,
)

# CORS setup configured via BACKEND_CORS_ORIGINS environment variable
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(DomainException)
async def domain_exception_handler(request: Request, exc: DomainException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    import logging
    logger = logging.getLogger("uvicorn.error")
    logger.error(
        "Unhandled server exception on %s %s: %s",
        request.method,
        request.url.path,
        exc,
        exc_info=True,
    )
    if settings.ENVIRONMENT.lower() == "production":
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "An internal server error occurred. Please contact support."},
        )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": f"An unexpected error occurred: {str(exc)}"},
    )


@app.get("/health", tags=["Health"])
@app.get("/api/v1/health", tags=["Health"])
async def health_check():
    return {
        "status": "healthy",
        "service": "wb-mock-platform-api",
        "environment": settings.ENVIRONMENT,
    }


app.include_router(api_router, prefix=settings.API_V1_STR)
