"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Loader2, Newspaper, RefreshCw } from "lucide-react";
import type { HealthNewsResult } from "@/lib/services/health-news";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function HealthNewsPage() {
  const [data, setData] = useState<HealthNewsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNews = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/news", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch health news.");
      const json = (await res.json()) as HealthNewsResult;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load news.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadNews();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge variant="secondary" className="mb-2">
            Layer 5A · Native Fetch API · WebMD &amp; ScienceDaily RSS Scraper + Static Fallback
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight">Health News</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Curated clinical and medical research headlines aggregated from live RSS feeds.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={loadNews} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Refresh Feeds
        </Button>
      </div>

      {data?.usedFallback && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          External RSS feeds were unreachable or offline — displaying Sanjeevani&apos;s static
          curated health fallback briefings.
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Fetching WebMD &amp; ScienceDaily RSS feeds...
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data?.items.map((item) => (
            <Card key={item.id} className="flex flex-col justify-between">
              <CardHeader>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <Badge variant={item.source === "Sanjeevani Curated" ? "amber" : "secondary"}>
                    {item.source}
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">{item.category}</span>
                </div>
                <CardTitle className="text-base leading-snug">{item.title}</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {item.summary}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between pt-0 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Newspaper className="h-3.5 w-3.5" />
                  {new Date(item.publishedAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
                <a
                  href={item.link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  Read Source <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
