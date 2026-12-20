import { z } from "genkit";
import { googleAI } from "@genkit-ai/google-genai";
import { ai } from "./genkit";
import { webSearchTool } from "./web-search-tool";

/**
 * Layer 4A: Generative AI Pipeline — Feature-Specific Genkit Flows
 * Uses Gemini 2.5 Flash and Zod structured input/output validation.
 */

// 1. Medical Report OCR & Summarization Flow
export const MedicalReportInputSchema = z.object({
  reportText: z.string().optional().default(""),
  fileDataUrl: z.string().optional(),
  mimeType: z.string().optional(),
  patientContext: z.string().optional().default(""),
});

export const MedicalReportOutputSchema = z.object({
  reportType: z.string(),
  extractedBiomarkers: z.array(
    z.object({
      name: z.string(),
      value: z.string(),
      referenceRange: z.string(),
      status: z.enum(["normal", "high", "low", "borderline", "unknown"]),
    })
  ),
  keyFindings: z.array(z.string()),
  questionsForDoctor: z.array(z.string()),
  urgentWarnings: z.array(z.string()),
  markdownSummary: z.string(),
});

export const medicalReportFlow = ai.defineFlow(
  {
    name: "medicalReportFlow",
    inputSchema: MedicalReportInputSchema,
    outputSchema: MedicalReportOutputSchema,
  },
  async (input) => {
    const promptParts: Array<{ text: string } | { media: { url: string; contentType?: string } }> = [];

    if (input.fileDataUrl) {
      promptParts.push({
        media: {
          url: input.fileDataUrl,
          contentType: input.mimeType || "image/png",
        },
      });
    }

    promptParts.push({
      text: [
        "You are a clinical medical report analyst for Sanjeevani.",
        "Perform OCR if an image/PDF is attached, extract all measurable lab biomarkers with their reference ranges and status, and summarize the report clearly in patient-friendly language without making a definitive diagnosis.",
        input.patientContext ? `Patient context: ${input.patientContext}` : "",
        input.reportText ? `Report text:\n${input.reportText}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
    });

    const { output } = await ai.generate({
      model: googleAI.model("gemini-2.5-flash"),
      prompt: promptParts,
      output: { schema: MedicalReportOutputSchema },
    });

    if (!output) {
      throw new Error("Gemini 2.5 Flash returned no structured medical report output.");
    }
    return output;
  }
);

// 2. Prescription Parsing Flow
export const PrescriptionInputSchema = z.object({
  prescriptionText: z.string().optional().default(""),
  fileDataUrl: z.string().optional(),
  mimeType: z.string().optional(),
});

export const PrescriptionOutputSchema = z.object({
  prescriberOrClinic: z.string(),
  diagnosisOrNotes: z.string(),
  medications: z.array(
    z.object({
      name: z.string(),
      genericComposition: z.string(),
      dosage: z.string(),
      frequency: z.string(),
      duration: z.string(),
      purpose: z.string(),
      instructions: z.string(),
    })
  ),
  safetyChecks: z.array(z.string()),
  markdownSummary: z.string(),
});

export const prescriptionParserFlow = ai.defineFlow(
  {
    name: "prescriptionParserFlow",
    inputSchema: PrescriptionInputSchema,
    outputSchema: PrescriptionOutputSchema,
  },
  async (input) => {
    const promptParts: Array<{ text: string } | { media: { url: string; contentType?: string } }> = [];

    if (input.fileDataUrl) {
      promptParts.push({
        media: {
          url: input.fileDataUrl,
          contentType: input.mimeType || "image/png",
        },
      });
    }

    promptParts.push({
      text: [
        "You are a clinical pharmacy parser for Sanjeevani.",
        "Read the attached prescription image/PDF or text. Extract every prescribed medicine, infer its standard generic salt composition, dosage, frequency (e.g., OD/BD/TID), duration, purpose, food timing, and highlight any potential duplicate therapies or safety questions to confirm with the pharmacist.",
        input.prescriptionText ? `Prescription text:\n${input.prescriptionText}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
    });

    const { output } = await ai.generate({
      model: googleAI.model("gemini-2.5-flash"),
      prompt: promptParts,
      output: { schema: PrescriptionOutputSchema },
    });

    if (!output) {
      throw new Error("Gemini 2.5 Flash returned no structured prescription output.");
    }
    return output;
  }
);

// 3. Medicine Comparison & Indian Alternatives Flow (uses Genkit Web Search Tool)
export const MedicineComparisonInputSchema = z.object({
  medicineName: z.string(),
  preferGeneric: z.boolean().default(true),
  includeAyurvedicContext: z.boolean().default(true),
});

export const MedicineComparisonOutputSchema = z.object({
  queriedMedicine: z.string(),
  activeComposition: z.string(),
  therapeuticClass: z.string(),
  estimatedOriginalPriceInr: z.number(),
  indianAlternatives: z.array(
    z.object({
      brandOrGenericName: z.string(),
      manufacturer: z.string(),
      type: z.enum(["Jan Aushadhi Generic", "Indian Branded Generic", "Branded Equivalent"]),
      estimatedPriceInr: z.number(),
      compositionMatch: z.string(),
      notes: z.string(),
    })
  ),
  sideEffectsAndWarnings: z.array(z.string()),
  ayurvedicSupportNote: z.string(),
  markdownSummary: z.string(),
});

export const medicineComparisonFlow = ai.defineFlow(
  {
    name: "medicineComparisonFlow",
    inputSchema: MedicineComparisonInputSchema,
    outputSchema: MedicineComparisonOutputSchema,
  },
  async (input) => {
    const { output } = await ai.generate({
      model: googleAI.model("gemini-2.5-flash"),
      tools: [webSearchTool],
      prompt: [
        `Analyze the medicine "${input.medicineName}" for an Indian patient.`,
        "Use webSearchTool to check its active salt composition and Indian generic/brand equivalents (including Jan Aushadhi options where applicable).",
        "Provide realistic INR strip/unit price estimates, compare 3-5 Indian alternatives, list key side effects/warnings, and include an integrative Ayurvedic support note if relevant (clearly distinguishing supportive wellness from prescription therapy).",
        `Prefer generic recommendations: ${input.preferGeneric}. Include Ayurvedic context: ${input.includeAyurvedicContext}.`,
      ].join("\n"),
      output: { schema: MedicineComparisonOutputSchema },
    });

    if (!output) {
      throw new Error("Gemini 2.5 Flash returned no structured medicine comparison.");
    }
    return output;
  }
);

// 4. Hospital Cost Estimation Flow
export const HospitalCostInputSchema = z.object({
  procedure: z.string(),
  city: z.string(),
  hospitalTier: z.enum([
    "government",
    "charitable",
    "mid-tier-private",
    "corporate-tertiary",
  ]),
  roomType: z.enum(["general-ward", "semi-private", "private", "icu"]),
  hasInsurance: z.boolean().default(false),
});

export const HospitalCostOutputSchema = z.object({
  procedure: z.string(),
  city: z.string(),
  currency: z.literal("INR"),
  estimatedMinInr: z.number(),
  estimatedMaxInr: z.number(),
  typicalStayDays: z.string(),
  costBreakdown: z.array(
    z.object({
      category: z.string(),
      minInr: z.number(),
      maxInr: z.number(),
    })
  ),
  tierComparison: z.array(
    z.object({
      tier: z.string(),
      estimatedAvgInr: z.number(),
    })
  ),
  insuranceAndSchemeTips: z.array(z.string()),
  markdownSummary: z.string(),
});

export const hospitalCostFlow = ai.defineFlow(
  {
    name: "hospitalCostFlow",
    inputSchema: HospitalCostInputSchema,
    outputSchema: HospitalCostOutputSchema,
  },
  async (input) => {
    const { output } = await ai.generate({
      model: googleAI.model("gemini-2.5-flash"),
      prompt: [
        "You are a healthcare cost transparency advisor for India.",
        `Estimate hospital treatment costs in INR for: "${input.procedure}" in ${input.city}, India.`,
        `Selected Hospital Tier: ${input.hospitalTier}. Room Type: ${input.roomType}. Has Health Insurance: ${input.hasInsurance}.`,
        "Return realistic min/max estimates, itemized breakdown (Surgeon/Doctor fees, Room/OT charges, Diagnostics & Consumables, Medicines & Post-op), a comparison across all 4 hospital tiers for charting, and practical Ayushman Bharat / CGHS / cashless insurance tips.",
      ].join("\n"),
      output: { schema: HospitalCostOutputSchema },
    });

    if (!output) {
      throw new Error("Gemini 2.5 Flash returned no structured cost estimate.");
    }
    return output;
  }
);
