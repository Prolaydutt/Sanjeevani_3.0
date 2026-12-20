import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { medicalReportSchema } from "@/lib/validation/schemas";
import { isGeminiConfigured } from "@/lib/ai/genkit";
import { medicalReportFlow } from "@/lib/ai/genkit-flows";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = medicalReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid report input" },
        { status: 400 }
      );
    }

    if (!parsed.data.reportText.trim() && !parsed.data.fileDataUrl) {
      return NextResponse.json(
        { error: "Please paste medical report text or upload a report file." },
        { status: 400 }
      );
    }

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        {
          error:
            "GOOGLE_GENAI_API_KEY is not configured. Add it to .env to run the Layer 4A Gemini 2.5 Flash medical report pipeline.",
        },
        { status: 503 }
      );
    }

    const result = await medicalReportFlow(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to process medical report.",
      },
      { status: 500 }
    );
  }
}
