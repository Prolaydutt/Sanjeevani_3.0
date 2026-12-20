import { NextResponse } from "next/server";
import { fetchHealthNews } from "@/lib/services/health-news";

export const runtime = "nodejs";

export async function GET() {
  try {
    const result = await fetchHealthNews();
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to load health news.",
      },
      { status: 500 }
    );
  }
}
