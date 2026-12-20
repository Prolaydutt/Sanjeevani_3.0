from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.security import get_current_user
from app.db.models import User
from app.schemas.all import HospitalCostRequest, HospitalCostResponse
from app.services.genai_pipeline import estimate_hospital_cost

router = APIRouter(prefix="/api/cost-estimate", tags=["hospital-cost"])


@router.post("", response_model=HospitalCostResponse)
async def estimate_cost(payload: HospitalCostRequest, _: User = Depends(get_current_user)):
    return await estimate_hospital_cost(payload)
