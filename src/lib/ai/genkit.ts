import { genkit } from "genkit";
import { googleAI } from "@genkit-ai/google-genai";

/**
 * Layer 4A: Generative AI Pipeline — Firebase Genkit + Google Gemini 2.5 Flash
 */
export const ai = genkit({
  plugins: [
    googleAI({
      apiKey: process.env.GOOGLE_GENAI_API_KEY,
    }),
  ],
  model: googleAI.model("gemini-2.5-flash"),
});

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GOOGLE_GENAI_API_KEY?.trim());
}
