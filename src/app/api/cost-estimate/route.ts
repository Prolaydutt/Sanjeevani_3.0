import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { hospitalCostSchema } from "@/lib/validation/schemas";
import { isGeminiConfigured } from "@/lib/ai/genkit";
import { hospitalCostFlow } from "@/lib/ai/genkit-flows";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = hospitalCostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid cost estimation query" },
        { status: 400 }
      );
    }

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        {
          error:
            "GOOGLE_GENAI_API_KEY is not configured. Add it to .env to run the Layer 4A Hospital Cost Estimation flow.",
        },
        { status: 503 }
      );
    }

    const result = await hospitalCostFlow(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to estimate hospital costs.",
      },
      { status: 500 }
    );
  }
}
