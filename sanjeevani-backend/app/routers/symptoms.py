from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.security import get_current_user
from app.db.models import User
from app.schemas.all import AyurvedicSymptomResponse, SymptomCheckRequest
from app.services.nlp_pipeline import run_ayurvedic_nlp_pipeline

router = APIRouter(prefix="/api/symptoms", tags=["symptoms"])


@router.post("", response_model=AyurvedicSymptomResponse)
async def check_symptoms(payload: SymptomCheckRequest, _: User = Depends(get_current_user)):
    return await run_ayurvedic_nlp_pipeline(query=payload.query, prakriti=payload.prakriti)
