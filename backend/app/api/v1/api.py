from fastapi import APIRouter
from app.api.v1.auth import router as auth_router
from app.api.v1.categories import router as categories_router
from app.api.v1.exams import router as exams_router
from app.api.v1.attempts import router as attempts_router
from app.api.v1.leaderboard import router as leaderboard_router
from app.api.v1.admin import router as admin_router
from app.api.v1.users import router as users_router
from app.api.v1.questions import router as questions_router
from app.api.v1.promotions import router as promotions_router
from app.api.v1.subscriptions import admin_subscriptions_router, router as subscriptions_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(categories_router)
api_router.include_router(exams_router)
api_router.include_router(attempts_router)
api_router.include_router(leaderboard_router)
api_router.include_router(admin_router)
api_router.include_router(users_router)
api_router.include_router(questions_router)
api_router.include_router(promotions_router)
api_router.include_router(subscriptions_router)
api_router.include_router(admin_subscriptions_router)
