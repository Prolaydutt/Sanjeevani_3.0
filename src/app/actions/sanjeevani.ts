"use server";

import { auth, signOut } from "@/lib/auth";
import { symptomCheckSchema, type SymptomCheckInput } from "@/lib/validation/schemas";
import { runAyurvedicNlpPipeline } from "@/lib/ai/nlp-retriever";
import { fetchHealthNews } from "@/lib/services/health-news";

/**
 * Layer 3: Next.js 16 Server Actions
 * Validates inputs with Zod and dispatches authenticated requests to feature pipelines.
 */

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}

export async function checkAyurvedicSymptomsAction(input: SymptomCheckInput) {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const parsed = symptomCheckSchema.parse(input);
  return runAyurvedicNlpPipeline({
    query: parsed.query,
    prakriti: parsed.prakriti,
  });
}

export async function getHealthNewsAction() {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  return fetchHealthNews();
}
