from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, EmailStr, Field


# --- Auth ---
class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=100)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=100)


class UserOut(BaseModel):
    id: str
    name: str | None = None
    email: str | None = None
    image: str | None = None


class AuthResponse(BaseModel):
    user: UserOut
    message: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ForgotPasswordResponse(BaseModel):
    message: str


class VerifyOtpRequest(BaseModel):
    email: EmailStr
    otp: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class VerifyOtpResponse(BaseModel):
    reset_token: str
    expires_in_seconds: int = 600


class ResetPasswordRequest(BaseModel):
    reset_token: str = Field(min_length=10)
    new_password: str = Field(min_length=8, max_length=100)


class ResetPasswordResponse(BaseModel):
    message: str


ComplaintCategory = Literal[
    "bug_report",
    "account_issue",
    "ai_accuracy",
    "privacy_security",
    "billing",
    "general_feedback",
]


class ComplaintRequest(BaseModel):
    category: ComplaintCategory
    description: str = Field(min_length=10, max_length=2000)


class ComplaintResponse(BaseModel):
    ticket_id: str
    message: str


# --- Layer 5B: Symptoms (Custom NLP + Parallel Retrieval) ---
class SymptomCheckRequest(BaseModel):
    query: str = Field(min_length=3, max_length=1000)
    age: int | None = Field(default=None, ge=1, le=120)
    prakriti: Literal["unknown", "vata", "pitta", "kapha", "tridoshic"] = "unknown"


class IntentCandidate(BaseModel):
    intent: str
    score: float


class NlpClassificationOut(BaseModel):
    intent: str
    confidence: float
    top_candidates: list[IntentCandidate]
    model_loaded: bool


class ParallelBranchStats(BaseModel):
    csv_branch_count: int
    json_branch_count: int
    execution_ms: int


class AyurGenixRecordOut(BaseModel):
    disease: str
    hindi_name: str
    sanskrit_name: str
    dosha: str
    symptoms: str
    ayurvedic_herbs: str
    formulation: str
    diet_lifestyle: str
    precautions: str
    severity: str


class ScoredCsvMatchOut(BaseModel):
    record: AyurGenixRecordOut
    score: float
    matched_terms: list[str]


class AyurvedicMedicineOut(BaseModel):
    id: str
    name: str
    sanskritName: str
    category: str
    doshaEffect: str
    keyIngredients: list[str]
    indications: list[str]
    typicalDosage: str
    contraindications: list[str]
    classicalReference: str


class SymptomClusterOut(BaseModel):
    id: str
    symptom: str
    keywords: list[str]
    primaryDosha: str
    bodySystem: str
    possibleConditions: list[str]
    redFlags: list[str]
    recommendedHerbs: list[str]
    guidance: str


class MedicinalPlantOut(BaseModel):
    botanical_name: str
    sanskrit_name: str
    common_name: str
    part_used: str
    rasa: str
    virya: str
    vipaka: str
    dosha_action: str
    primary_indications: str
    source_reference: str


class DoshaWeight(BaseModel):
    dosha: str
    weight: int


class AyurvedicSymptomResponse(BaseModel):
    pipeline: str = "Layer 5B · scikit-learn (model.joblib) & Parallel pandas/JSON Retrieval"
    query: str
    nlp_classification: NlpClassificationOut
    parallel_branches: ParallelBranchStats
    matched_conditions: list[ScoredCsvMatchOut]
    matched_formulations: list[AyurvedicMedicineOut]
    matched_symptom_clusters: list[SymptomClusterOut]
    matched_plants: list[MedicinalPlantOut]
    dosha_profile: list[DoshaWeight]
    red_flags: list[str]
    markdown_summary: str


# --- Layer 5A: GenAI Medical Report ---
class MedicalReportRequest(BaseModel):
    report_text: str = Field(default="", max_length=25000)
    file_data_url: str | None = None
    mime_type: str | None = None
    patient_context: str = Field(default="", max_length=500)


class BiomarkerOut(BaseModel):
    name: str
    value: str
    reference_range: str
    status: Literal["normal", "high", "low", "borderline", "unknown"]


class MedicalReportResponse(BaseModel):
    report_type: str
    extracted_biomarkers: list[BiomarkerOut]
    key_findings: list[str]
    questions_for_doctor: list[str]
    urgent_warnings: list[str]
    markdown_summary: str


# --- Layer 5A: GenAI Prescription ---
class PrescriptionRequest(BaseModel):
    prescription_text: str = Field(default="", max_length=15000)
    file_data_url: str | None = None
    mime_type: str | None = None


class MedicationOut(BaseModel):
    name: str
    generic_composition: str
    dosage: str
    frequency: str
    duration: str
    purpose: str
    instructions: str


class PrescriptionResponse(BaseModel):
    prescriber_or_clinic: str
    diagnosis_or_notes: str
    medications: list[MedicationOut]
    safety_checks: list[str]
    markdown_summary: str


# --- Layer 5A: GenAI Medicine Comparison ---
class MedicineCompareRequest(BaseModel):
    medicine_name: str = Field(min_length=2, max_length=150)
    prefer_generic: bool = True
    include_ayurvedic_context: bool = True


class IndianAlternativeOut(BaseModel):
    brand_or_generic_name: str
    manufacturer: str
    type: Literal["Jan Aushadhi Generic", "Indian Branded Generic", "Branded Equivalent"]
    estimated_price_inr: float
    composition_match: str
    notes: str


class MedicineCompareResponse(BaseModel):
    queried_medicine: str
    active_composition: str
    therapeutic_class: str
    estimated_original_price_inr: float
    indian_alternatives: list[IndianAlternativeOut]
    side_effects_and_warnings: list[str]
    ayurvedic_support_note: str
    markdown_summary: str


# --- Layer 5A: GenAI Hospital Cost ---
class HospitalCostRequest(BaseModel):
    procedure: str = Field(min_length=3, max_length=200)
    city: str = Field(min_length=2, max_length=100)
    hospital_tier: Literal["government", "charitable", "mid-tier-private", "corporate-tertiary"] = "mid-tier-private"
    room_type: Literal["general-ward", "semi-private", "private", "icu"] = "semi-private"
    has_insurance: bool = False


class CostBreakdownItem(BaseModel):
    category: str
    min_inr: float
    max_inr: float


class TierEstimateItem(BaseModel):
    tier: str
    estimated_avg_inr: float


class HospitalCostResponse(BaseModel):
    procedure: str
    city: str
    currency: Literal["INR"] = "INR"
    estimated_min_inr: float
    estimated_max_inr: float
    typical_stay_days: str
    cost_breakdown: list[CostBreakdownItem]
    tier_comparison: list[TierEstimateItem]
    insurance_and_scheme_tips: list[str]
    markdown_summary: str


# --- Layer 6: News & Facilities ---
class HealthNewsItem(BaseModel):
    id: str
    title: str
    summary: str
    link: str
    published_at: str
    source: Literal["WebMD", "ScienceDaily", "Sanjeevani Curated"]
    category: str


class HealthNewsResponse(BaseModel):
    items: list[HealthNewsItem]
    used_fallback: bool
    sources_checked: list[str]
    fetched_at: str


class NearbyFacilitiesRequest(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    type: Literal["hospital", "pharmacy", "blood_bank"] = "hospital"
    radius_meters: int = Field(default=5000, ge=500, le=25000)


class MedicalFacilityOut(BaseModel):
    id: str
    name: str
    address: str
    lat: float
    lng: float
    category: Literal["hospital", "pharmacy", "blood_bank"]
    rating: float | None = None
    user_ratings_total: int | None = None
    open_now: bool | None = None
    place_url: str | None = None


class NearbyFacilitiesResponse(BaseModel):
    facilities: list[MedicalFacilityOut]
    source: Literal["geoapify", "google_places", "demo_fallback"]
    message: str | None = None


class HealthStatusResponse(BaseModel):
    status: str
    db_connected: bool
    nlp_model_loaded: bool
    gemini_configured: bool
    places_configured: bool
