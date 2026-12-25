from __future__ import annotations

import logging
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.db.models import User
from app.db.session import get_db
from app.schemas.all import AyurvedicSymptomResponse, SymptomCheckRequest
from app.services.emergency_triage import build_emergency_response, detect_emergency
from app.services.nlp_pipeline import run_ayurvedic_nlp_pipeline
from app.services.rag_pipeline import run_rag_symptom_pipeline

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/symptoms", tags=["symptoms"])


@router.post("", response_model=AyurvedicSymptomResponse)
async def check_symptoms(
    payload: SymptomCheckRequest,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    emergency_matches = detect_emergency(payload.query)
    if emergency_matches:
        return build_emergency_response(payload.query, emergency_matches)

    try:
        return await run_rag_symptom_pipeline(db=db, query=payload.query, prakriti=payload.prakriti)
    except Exception as exc:
        logger.warning("RAG symptom pipeline failed (%s); falling back to local NLP pipeline.", exc.__class__.__name__)
        return await run_ayurvedic_nlp_pipeline(query=payload.query, prakriti=payload.prakriti)
