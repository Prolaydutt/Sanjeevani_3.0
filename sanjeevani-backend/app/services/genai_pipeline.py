from __future__ import annotations

import asyncio
import base64
from fastapi import HTTPException, status
from google import genai
from google.genai import types

from app.core.config import get_settings
from app.schemas.all import (
    HospitalCostRequest,
    HospitalCostResponse,
    MedicalReportRequest,
    MedicalReportResponse,
    MedicineCompareRequest,
    MedicineCompareResponse,
    PrescriptionRequest,
    PrescriptionResponse,
)

MODEL_NAME = "gemini-3.5-flash-lite"


def is_gemini_configured() -> bool:
    return bool(get_settings().google_genai_api_key.strip())


def _get_client() -> genai.Client:
    api_key = get_settings().google_genai_api_key.strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="GOOGLE_GENAI_API_KEY is not configured in backend environment.",
        )
    return genai.Client(api_key=api_key)


def _decode_data_url(file_data_url: str, fallback_mime: str = "image/png") -> types.Part:
    header, _, b64 = file_data_url.partition(",")
    mime = fallback_mime
    if "data:" in header and ";" in header:
        mime = header.split("data:", 1)[1].split(";", 1)[0]
    raw_bytes = base64.b64decode(b64 or file_data_url)
    return types.Part.from_bytes(data=raw_bytes, mime_type=mime)


async def analyze_medical_report(req: MedicalReportRequest) -> MedicalReportResponse:
    if not req.report_text.strip() and not req.file_data_url:
        raise HTTPException(status_code=400, detail="Provide report_text or file_data_url.")

    client = _get_client()
    contents: list[types.Part | str] = []
    if req.file_data_url:
        contents.append(_decode_data_url(req.file_data_url, req.mime_type or "image/png"))
    contents.append(
        "\n\n".join(
            p
            for p in [
                "You are a clinical medical report analyst for Sanjeevani. Perform OCR if an image/PDF is attached, extract biomarkers with reference ranges and status, and summarize clearly without diagnosing.",
                f"Patient context: {req.patient_context}" if req.patient_context else "",
                f"Report text:\n{req.report_text}" if req.report_text else "",
            ]
            if p
        )
    )

    resp = await asyncio.to_thread(
        client.models.generate_content,
        model=MODEL_NAME,
        contents=contents,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=MedicalReportResponse,
        ),
    )
    if not resp.parsed:
        raise HTTPException(status_code=502, detail="Gemini returned empty medical report response.")
    return resp.parsed  # type: ignore[return-value]


async def parse_prescription(req: PrescriptionRequest) -> PrescriptionResponse:
    if not req.prescription_text.strip() and not req.file_data_url:
        raise HTTPException(status_code=400, detail="Provide prescription_text or file_data_url.")

    client = _get_client()
    contents: list[types.Part | str] = []
    if req.file_data_url:
        contents.append(_decode_data_url(req.file_data_url, req.mime_type or "image/png"))
    contents.append(
        "\n\n".join(
            p
            for p in [
                "You are a clinical pharmacy parser for Sanjeevani. Extract prescribed medicines, generic salt composition, dosage, frequency, duration, purpose, food timing, and safety checks.",
                f"Prescription text:\n{req.prescription_text}" if req.prescription_text else "",
            ]
            if p
        )
    )

    resp = await asyncio.to_thread(
        client.models.generate_content,
        model=MODEL_NAME,
        contents=contents,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=PrescriptionResponse,
        ),
    )
    if not resp.parsed:
        raise HTTPException(status_code=502, detail="Gemini returned empty prescription response.")
    return resp.parsed  # type: ignore[return-value]


async def compare_medicines(req: MedicineCompareRequest) -> MedicineCompareResponse:
    client = _get_client()
    prompt = (
        f'Analyze the medicine "{req.medicine_name}" for an Indian patient. '
        "Use Google Search grounding to check its active salt composition, Jan Aushadhi generic pricing, and 3-5 Indian brand/generic equivalents with realistic INR strip prices, side effects, and an integrative Ayurvedic support note. "
        f"Prefer generics: {req.prefer_generic}. Include Ayurvedic context: {req.include_ayurvedic_context}."
    )

    # Layer 5A: Gemini Google Search grounding replaces Genkit Web Search Tool
    resp = await asyncio.to_thread(
        client.models.generate_content,
        model=MODEL_NAME,
        contents=prompt,
        config=types.GenerateContentConfig(
            tools=[types.Tool(google_search=types.GoogleSearch())],
            response_mime_type="application/json",
            response_schema=MedicineCompareResponse,
        ),
    )
    if not resp.parsed:
        raise HTTPException(status_code=502, detail="Gemini returned empty medicine comparison.")
    return resp.parsed  # type: ignore[return-value]


async def estimate_hospital_cost(req: HospitalCostRequest) -> HospitalCostResponse:
    client = _get_client()
    prompt = (
        f'Estimate Indian hospital treatment costs in INR for "{req.procedure}" in {req.city}. '
        f"Tier: {req.hospital_tier}, Room: {req.room_type}, Has Insurance: {req.has_insurance}. "
        "Return min/max estimates, itemized breakdown, 4-tier comparison averages, and Ayushman Bharat / CGHS / cashless insurance tips."
    )

    resp = await asyncio.to_thread(
        client.models.generate_content,
        model=MODEL_NAME,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=HospitalCostResponse,
        ),
    )
    if not resp.parsed:
        raise HTTPException(status_code=502, detail="Gemini returned empty cost estimate.")
    return resp.parsed  # type: ignore[return-value]
