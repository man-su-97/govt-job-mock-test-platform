import uuid
from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import AuthenticatedUser, get_current_user
from app.db.models.attempt import ExamAttempt, AttemptResult
from app.db.models.user import User
from app.db.session import get_db
from app.schemas.attempt import LeaderboardEntry, LeaderboardResponse

router = APIRouter(prefix="/leaderboard", tags=["Leaderboard & Rankings"])


@router.get("", response_model=LeaderboardResponse)
async def get_all_bengal_leaderboard(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns the All-Bengal aspirant leaderboard.
    Ranks students based on aggregate score, test completions, and accuracy.
    Marks the authenticated student's entry and reports their exact position.
    """
    current_user_id = uuid.UUID(current_user.id)

    # 1. Fetch all student accounts
    users_query = select(User).where(User.role == "STUDENT")
    users_res = await db.execute(users_query)
    students = users_res.scalars().all()

    # 2. Fetch completed attempt results grouped by user
    results_query = (
        select(
            ExamAttempt.user_id,
            func.count(AttemptResult.id).label("test_count"),
            func.sum(AttemptResult.score).label("total_score"),
            func.avg(AttemptResult.accuracy_percentage).label("avg_accuracy"),
        )
        .join(AttemptResult, AttemptResult.attempt_id == ExamAttempt.id)
        .where(
            ExamAttempt.status.in_(["SUBMITTED", "EXPIRED"]),
            ExamAttempt.attempt_mode == "EXAM",
        )
        .group_by(ExamAttempt.user_id)
    )
    res = await db.execute(results_query)
    user_stats = {
        row.user_id: {
            "test_count": row.test_count or 0,
            "total_score": row.total_score or Decimal("0.00"),
            "avg_accuracy": (row.avg_accuracy or Decimal("0.00")).quantize(Decimal("0.01")),
        }
        for row in res.all()
    }

    # 3. Build ranking list
    raw_entries = []
    for s in students:
        stats = user_stats.get(
            s.id,
            {"test_count": 0, "total_score": Decimal("0.00"), "avg_accuracy": Decimal("0.00")},
        )
        display_name = s.full_name or s.email.split("@")[0].title()
        batch_name = s.batch_name or "General 2025 Aspirant Batch"

        raw_entries.append({
            "user_id": s.id,
            "full_name": display_name,
            "batch_name": batch_name,
            "tests_completed": stats["test_count"],
            "total_score": stats["total_score"],
            "average_accuracy": stats["avg_accuracy"],
            "is_current_user": bool(s.id == current_user_id),
        })

    # Sort descending by total score, then avg accuracy, then tests completed
    raw_entries.sort(
        key=lambda x: (x["total_score"], x["average_accuracy"], x["tests_completed"]),
        reverse=True,
    )

    # Assign 1-indexed ranks
    leaderboard_entries: List[LeaderboardEntry] = []
    my_rank: Optional[int] = None

    for idx, item in enumerate(raw_entries, start=1):
        if item["is_current_user"]:
            my_rank = idx
        leaderboard_entries.append(
            LeaderboardEntry(
                rank=idx,
                user_id=item["user_id"],
                full_name=item["full_name"],
                batch_name=item["batch_name"],
                tests_completed=item["tests_completed"],
                total_score=item["total_score"],
                average_accuracy=item["average_accuracy"],
                is_current_user=item["is_current_user"],
            )
        )

    # If current user is not in the student list for any reason, add at end
    if my_rank is None and current_user:
        my_rank = len(leaderboard_entries) + 1

    return LeaderboardResponse(
        my_rank=my_rank,
        total_participants=len(leaderboard_entries),
        entries=leaderboard_entries[:50],  # Return top 50
    )
