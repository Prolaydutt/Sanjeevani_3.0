from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.security import get_current_user
from app.db.models import User
from app.schemas.all import MedicineCompareRequest, MedicineCompareResponse
from app.services.genai_pipeline import compare_medicines

router = APIRouter(prefix="/api/medicines", tags=["medicines"])


@router.post("", response_model=MedicineCompareResponse)
async def compare_medicine(payload: MedicineCompareRequest, _: User = Depends(get_current_user)):
    return await compare_medicines(payload)
