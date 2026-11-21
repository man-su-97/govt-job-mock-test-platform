"""add_partial_unique_index_for_in_progress_attempts

Revision ID: 20261116_0011
Revises: 20261116_0010
Create Date: 2026-11-16 21:00:00.000000

Objective:
Enforce database-level defense-in-depth against race conditions that could create
multiple concurrent IN_PROGRESS attempts for the same registered user and exam.

Index:
CREATE UNIQUE INDEX uq_exam_attempts_user_exam_in_progress
ON exam_attempts (user_id, exam_id)
WHERE status = 'IN_PROGRESS'
AND user_id IS NOT NULL;

CONCURRENTLY Assessment & Alembic Transaction Implications:
In PostgreSQL, CREATE INDEX CONCURRENTLY cannot run inside a transaction block.
Standard Alembic runs each revision within a transaction context (`with context.begin_transaction()`).
Attempting to issue `CONCURRENTLY` inside a standard Alembic migration raises an immediate
PostgreSQL error (`ActiveSqlTransactionError: CREATE INDEX CONCURRENTLY cannot run inside a transaction block`).
Furthermore, if a concurrent index build fails midway, PostgreSQL leaves an INVALID index behind
requiring manual DBA cleanup. Because current dataset size is modest and transactional consistency is paramount,
standard transactional DDL is used here so that duplicate pre-check failures and constraint applications
roll back atomically. For multi-million-row production instances requiring zero write locks, DBAs may execute
the candidate DDL concurrently outside Alembic migration blocks during scheduled maintenance windows.
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '20261116_0011'
down_revision: Union[str, None] = '20261116_0010'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    try:
        insp = sa.inspect(conn)
        existing_indices = [idx['name'] for idx in insp.get_indexes('exam_attempts')]
    except Exception:
        existing_indices = []

    if 'uq_exam_attempts_user_exam_in_progress' not in existing_indices:
        # Phase 2: Duplicate Data Safety Check (Fail-Closed)
        # Detect whether any existing duplicate active attempts exist before applying index.
        # Fail closed: If duplicate check fails to execute or discovers duplicates, abort migration immediately.
        # Never silently delete or modify data, and never silently bypass the check.
        duplicate_check_query = sa.text("""
            SELECT user_id, exam_id, COUNT(*) as cnt
            FROM exam_attempts
            WHERE status = 'IN_PROGRESS'
            AND user_id IS NOT NULL
            GROUP BY user_id, exam_id
            HAVING COUNT(*) > 1;
        """)
        try:
            res = conn.execute(duplicate_check_query)
            duplicates = res.fetchall()
        except Exception as exc:
            raise RuntimeError(
                f"Migration aborted: Duplicate active attempts safety check failed to execute: {exc}"
            ) from exc

        if duplicates:
            dup_summary = ", ".join(
                f"(user_id={d[0]}, exam_id={d[1]}, count={d[2]})" for d in duplicates[:5]
            )
            raise RuntimeError(
                f"Migration halted: Detected {len(duplicates)} duplicate active (IN_PROGRESS) attempt groups. "
                f"Sample duplicates: [{dup_summary}]. "
                f"Manual data remediation is required before applying unique constraint."
            )

        # Create the partial unique index
        op.create_index(
            'uq_exam_attempts_user_exam_in_progress',
            'exam_attempts',
            ['user_id', 'exam_id'],
            unique=True,
            postgresql_where=sa.text("status = 'IN_PROGRESS' AND user_id IS NOT NULL"),
        )


def downgrade() -> None:
    conn = op.get_bind()
    try:
        insp = sa.inspect(conn)
        existing_indices = [idx['name'] for idx in insp.get_indexes('exam_attempts')]
    except Exception:
        existing_indices = []

    if 'uq_exam_attempts_user_exam_in_progress' in existing_indices:
        op.drop_index('uq_exam_attempts_user_exam_in_progress', table_name='exam_attempts')
