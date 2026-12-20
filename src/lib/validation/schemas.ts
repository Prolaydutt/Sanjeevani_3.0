import { z } from "zod";

/**
 * Layer 3: Application Backend Layer — Zod Input Validation Schemas
 * Used across React Hook Form on the client and Server Actions / API Routes on the backend.
 */

export const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().email("Please enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100),
});

export const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const symptomCheckSchema = z.object({
  query: z
    .string()
    .min(3, "Describe at least one symptom (minimum 3 characters)")
    .max(1000),
  age: z.coerce.number().int().min(1).max(120).optional(),
  prakriti: z
    .enum(["unknown", "vata", "pitta", "kapha", "tridoshic"])
    .optional()
    .default("unknown"),
});

export const medicalReportSchema = z.object({
  reportText: z.string().max(25000).optional().default(""),
  fileDataUrl: z.string().optional(),
  mimeType: z.string().optional(),
  patientContext: z.string().max(500).optional().default(""),
});

export const prescriptionSchema = z.object({
  prescriptionText: z.string().max(15000).optional().default(""),
  fileDataUrl: z.string().optional(),
  mimeType: z.string().optional(),
});

export const medicineCompareSchema = z.object({
  medicineName: z
    .string()
    .min(2, "Enter a medicine name (e.g. Augmentin 625, Crocin, Dolo 650)")
    .max(150),
  preferGeneric: z.boolean().optional().default(true),
  includeAyurvedicContext: z.boolean().optional().default(true),
});

export const hospitalCostSchema = z.object({
  procedure: z
    .string()
    .min(3, "Enter a medical procedure or treatment")
    .max(200),
  city: z.string().min(2, "Enter an Indian city").max(100),
  hospitalTier: z
    .enum(["government", "charitable", "mid-tier-private", "corporate-tertiary"])
    .default("mid-tier-private"),
  roomType: z.enum(["general-ward", "semi-private", "private", "icu"]).default("semi-private"),
  hasInsurance: z.boolean().optional().default(false),
});

export const nearbyFacilitiesSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  type: z.enum(["hospital", "pharmacy", "blood_bank"]).default("hospital"),
  radiusMeters: z.coerce.number().int().min(500).max(25000).default(5000),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type SymptomCheckInput = z.infer<typeof symptomCheckSchema>;
export type MedicalReportInput = z.infer<typeof medicalReportSchema>;
export type PrescriptionInput = z.infer<typeof prescriptionSchema>;
export type MedicineCompareInput = z.infer<typeof medicineCompareSchema>;
export type HospitalCostInput = z.infer<typeof hospitalCostSchema>;
export type NearbyFacilitiesInput = z.infer<typeof nearbyFacilitiesSchema>;
