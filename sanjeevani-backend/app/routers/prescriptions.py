from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.security import get_current_user
from app.db.models import User
from app.schemas.all import PrescriptionRequest, PrescriptionResponse
from app.services.genai_pipeline import parse_prescription

router = APIRouter(prefix="/api/prescriptions", tags=["prescriptions"])


@router.post("", response_model=PrescriptionResponse)
async def parse_rx(payload: PrescriptionRequest, _: User = Depends(get_current_user)):
    return await parse_prescription(payload)
