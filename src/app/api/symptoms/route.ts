import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { symptomCheckSchema } from "@/lib/validation/schemas";
import { runAyurvedicNlpPipeline } from "@/lib/ai/nlp-retriever";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = symptomCheckSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid symptom query" },
        { status: 400 }
      );
    }

    const result = await runAyurvedicNlpPipeline({
      query: parsed.data.query,
      prakriti: parsed.data.prakriti,
    });

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Ayurvedic NLP pipeline failed.",
      },
      { status: 500 }
    );
  }
}
