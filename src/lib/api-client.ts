export interface UserProfile {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

export interface AuthResponse {
  user: UserProfile;
  message: string;
}

export interface ForgotPasswordResponse {
  message: string;
}

export interface VerifyOtpResponse {
  reset_token: string;
  expires_in_seconds: number;
}

export interface ResetPasswordResponse {
  message: string;
}

export type ComplaintCategory =
  | "bug_report"
  | "account_issue"
  | "ai_accuracy"
  | "privacy_security"
  | "billing"
  | "general_feedback";

export interface ComplaintResponse {
  ticket_id: string;
  message: string;
}

export interface HealthStatus {
  status: string;
  db_connected: boolean;
  nlp_model_loaded: boolean;
  gemini_configured: boolean;
  places_configured: boolean;
}

export interface AyurvedicSymptomResponse {
  pipeline: string;
  query: string;
  nlp_classification: {
    intent: string;
    confidence: number;
    top_candidates: Array<{ intent: string; score: number }>;
    model_loaded: boolean;
  };
  parallel_branches: {
    csv_branch_count: number;
    json_branch_count: number;
    execution_ms: number;
  };
  matched_conditions: Array<{
    record: {
      disease: string;
      hindi_name: string;
      sanskrit_name: string;
      dosha: string;
      symptoms: string;
      ayurvedic_herbs: string;
      formulation: string;
      diet_lifestyle: string;
      precautions: string;
      severity: string;
    };
    score: number;
    matched_terms: string[];
  }>;
  matched_formulations: Array<{
    id: string;
    name: string;
    sanskritName: string;
    category: string;
    doshaEffect: string;
    keyIngredients: string[];
    indications: string[];
    typicalDosage: string;
    contraindications: string[];
    classicalReference: string;
  }>;
  matched_plants: Array<{
    botanical_name: string;
    sanskrit_name: string;
    common_name: string;
    part_used: string;
    rasa: string;
    virya: string;
    vipaka: string;
    dosha_action: string;
    primary_indications: string;
    source_reference: string;
  }>;
  dosha_profile: Array<{ dosha: string; weight: number }>;
  red_flags: string[];
  markdown_summary: string;
}

export interface MedicalReportResponse {
  report_type: string;
  extracted_biomarkers: Array<{
    name: string;
    value: string;
    reference_range: string;
    status: "normal" | "high" | "low" | "borderline" | "unknown";
  }>;
  key_findings: string[];
  questions_for_doctor: string[];
  urgent_warnings: string[];
  markdown_summary: string;
}

export interface PrescriptionResponse {
  prescriber_or_clinic: string;
  diagnosis_or_notes: string;
  medications: Array<{
    name: string;
    generic_composition: string;
    dosage: string;
    frequency: string;
    duration: string;
    purpose: string;
    instructions: string;
  }>;
  safety_checks: string[];
  markdown_summary: string;
}

export interface MedicineCompareResponse {
  queried_medicine: string;
  active_composition: string;
  therapeutic_class: string;
  estimated_original_price_inr: number;
  indian_alternatives: Array<{
    brand_or_generic_name: string;
    manufacturer: string;
    type: "Jan Aushadhi Generic" | "Indian Branded Generic" | "Branded Equivalent";
    estimated_price_inr: number;
    composition_match: string;
    notes: string;
  }>;
  side_effects_and_warnings: string[];
  ayurvedic_support_note: string;
  markdown_summary: string;
}

export interface HospitalCostResponse {
  procedure: string;
  city: string;
  currency: "INR";
  estimated_min_inr: number;
  estimated_max_inr: number;
  typical_stay_days: string;
  cost_breakdown: Array<{ category: string; min_inr: number; max_inr: number }>;
  tier_comparison: Array<{ tier: string; estimated_avg_inr: number }>;
  insurance_and_scheme_tips: string[];
  markdown_summary: string;
}

export interface HealthNewsResponse {
  items: Array<{
    id: string;
    title: string;
    summary: string;
    link: string;
    published_at: string;
    source: "WebMD" | "ScienceDaily" | "Sanjeevani Curated";
    category: string;
  }>;
  used_fallback: boolean;
  sources_checked: string[];
  fetched_at: string;
}

export type FacilityCategory = "hospital" | "pharmacy" | "blood_bank";

export interface MedicalFacility {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  category: FacilityCategory;
  rating?: number | null;
  user_ratings_total?: number | null;
  open_now?: boolean | null;
  place_url?: string | null;
}

export interface NearbyFacilitiesResponse {
  facilities: MedicalFacility[];
  source: "geoapify" | "google_places" | "demo_fallback";
  message?: string | null;
}

export function getApiUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");
  return `${base}${path}`;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(getApiUrl(path), {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as { detail?: string; error?: string } & T;
  if (!res.ok) {
    throw new Error(data.detail || data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const apiClient = {
  health: () => apiRequest<HealthStatus>("/api/health", { method: "GET" }),
  me: () => apiRequest<UserProfile>("/api/auth/me", { method: "GET" }),
  login: (body: { email: string; password: string }) =>
    apiRequest<AuthResponse>("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
  register: (body: { name: string; email: string; password: string }) =>
    apiRequest<AuthResponse>("/api/auth/register", { method: "POST", body: JSON.stringify(body) }),
  logout: () => apiRequest<{ message: string }>("/api/auth/logout", { method: "POST" }),
  forgotPassword: (body: { email: string }) =>
    apiRequest<ForgotPasswordResponse>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  verifyOtp: (body: { email: string; otp: string }) =>
    apiRequest<VerifyOtpResponse>("/api/auth/verify-otp", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  resetPassword: (body: { reset_token: string; new_password: string }) =>
    apiRequest<ResetPasswordResponse>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  submitComplaint: (body: { category: ComplaintCategory; description: string }) =>
    apiRequest<ComplaintResponse>("/api/support/complaint", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  checkSymptoms: (body: { query: string; prakriti?: string; age?: number }) =>
    apiRequest<AyurvedicSymptomResponse>("/api/symptoms", { method: "POST", body: JSON.stringify(body) }),
  analyzeReport: (body: {
    report_text?: string;
    file_data_url?: string;
    mime_type?: string;
    patient_context?: string;
  }) => apiRequest<MedicalReportResponse>("/api/reports", { method: "POST", body: JSON.stringify(body) }),
  parsePrescription: (body: {
    prescription_text?: string;
    file_data_url?: string;
    mime_type?: string;
  }) => apiRequest<PrescriptionResponse>("/api/prescriptions", { method: "POST", body: JSON.stringify(body) }),
  compareMedicine: (body: {
    medicine_name: string;
    prefer_generic?: boolean;
    include_ayurvedic_context?: boolean;
  }) => apiRequest<MedicineCompareResponse>("/api/medicines", { method: "POST", body: JSON.stringify(body) }),
  estimateCost: (body: {
    procedure: string;
    city: string;
    hospital_tier: string;
    room_type: string;
    has_insurance: boolean;
  }) => apiRequest<HospitalCostResponse>("/api/cost-estimate", { method: "POST", body: JSON.stringify(body) }),
  getNews: () => apiRequest<HealthNewsResponse>("/api/news", { method: "GET" }),
  nearbyFacilities: (body: {
    lat: number;
    lng: number;
    type: FacilityCategory;
    radius_meters: number;
  }) => apiRequest<NearbyFacilitiesResponse>("/api/facilities", { method: "POST", body: JSON.stringify(body) }),
};
