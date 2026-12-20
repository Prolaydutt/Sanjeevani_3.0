from __future__ import annotations

from fastapi import APIRouter

from app.schemas.all import HealthNewsResponse
from app.services.news_service import fetch_health_news

router = APIRouter(prefix="/api/news", tags=["news"])


@router.get("", response_model=HealthNewsResponse)
async def get_health_news():
    return await fetch_health_news()
