import { z } from "genkit";
import { ai } from "./genkit";

/**
 * Layer 4A: Genkit Web Search Tool
 * Supports medicine composition and Indian alternative-related information.
 */
export const webSearchTool = ai.defineTool(
  {
    name: "webSearchTool",
    description:
      "Search the web for pharmaceutical salt composition, Indian brand equivalents, Jan Aushadhi generic pricing, and safety summaries.",
    inputSchema: z.object({
      query: z
        .string()
        .describe("Search query for drug composition, Indian brand, or generic alternatives"),
    }),
    outputSchema: z.object({
      source: z.string(),
      results: z.array(
        z.object({
          title: z.string(),
          snippet: z.string(),
          url: z.string(),
        })
      ),
    }),
  },
  async ({ query }) => {
    const tavilyKey = process.env.TAVILY_API_KEY?.trim();

    if (tavilyKey) {
      try {
        const res = await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            api_key: tavilyKey,
            query,
            search_depth: "basic",
            max_results: 4,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            results?: Array<{ title: string; content: string; url: string }>;
          };
          if (data.results?.length) {
            return {
              source: "tavily_web_search",
              results: data.results.map((r) => ({
                title: r.title,
                snippet: r.content.slice(0, 400),
                url: r.url,
              })),
            };
          }
        }
      } catch {
        // Fall through to DuckDuckGo / Wikipedia fallback
      }
    }

    // Native Fetch fallback to DuckDuckGo Instant Answer API
    try {
      const ddgUrl = new URL("https://api.duckduckgo.com/");
      ddgUrl.searchParams.set("q", query);
      ddgUrl.searchParams.set("format", "json");
      ddgUrl.searchParams.set("no_html", "1");

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(ddgUrl.toString(), { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const data = (await res.json()) as {
          Heading?: string;
          AbstractText?: string;
          AbstractURL?: string;
          RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
        };
        const results: Array<{ title: string; snippet: string; url: string }> = [];
        if (data.AbstractText) {
          results.push({
            title: data.Heading || query,
            snippet: data.AbstractText.slice(0, 400),
            url: data.AbstractURL || "https://duckduckgo.com",
          });
        }
        for (const topic of (data.RelatedTopics ?? []).slice(0, 3)) {
          if (topic.Text) {
            results.push({
              title: topic.Text.split(" - ")[0] || query,
              snippet: topic.Text.slice(0, 300),
              url: topic.FirstURL || "https://duckduckgo.com",
            });
          }
        }
        if (results.length > 0) {
          return { source: "duckduckgo_instant_answer", results };
        }
      }
    } catch {
      // Fallback below if offline or rate-limited
    }

    return {
      source: "internal_clinical_reference_fallback",
      results: [
        {
          title: `Reference lookup for ${query}`,
          snippet:
            "Live external search returned no instant snippet. Verify active pharmaceutical ingredients (API), CDSCO approval, and Pradhan Mantri Bhartiya Janaushadhi Pariyojana (PMBJP) generic equivalence with a licensed pharmacist.",
          url: "https://janaushadhi.gov.in/",
        },
      ],
    };
  }
);
