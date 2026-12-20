from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.security import get_current_user
from app.db.models import User
from app.schemas.all import MedicalReportRequest, MedicalReportResponse
from app.services.genai_pipeline import analyze_medical_report

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.post("", response_model=MedicalReportResponse)
async def process_report(payload: MedicalReportRequest, _: User = Depends(get_current_user)):
    return await analyze_medical_report(payload)
