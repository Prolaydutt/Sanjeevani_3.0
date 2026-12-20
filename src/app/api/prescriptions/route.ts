import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prescriptionSchema } from "@/lib/validation/schemas";
import { isGeminiConfigured } from "@/lib/ai/genkit";
import { prescriptionParserFlow } from "@/lib/ai/genkit-flows";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = prescriptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid prescription input" },
        { status: 400 }
      );
    }

    if (!parsed.data.prescriptionText.trim() && !parsed.data.fileDataUrl) {
      return NextResponse.json(
        { error: "Please paste prescription text or upload a prescription image/PDF." },
        { status: 400 }
      );
    }

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        {
          error:
            "GOOGLE_GENAI_API_KEY is not configured. Add it to .env to run the Layer 4A Gemini 2.5 Flash prescription parser.",
        },
        { status: 503 }
      );
    }

    const result = await prescriptionParserFlow(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to parse prescription.",
      },
      { status: 500 }
    );
  }
}
