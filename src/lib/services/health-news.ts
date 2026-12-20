/**
 * Layer 5A: External Services and Integrations — Health News
 * Technologies: Native Fetch API; RSS XML Scraper; WebMD RSS; ScienceDaily RSS; static news fallback.
 */

export interface HealthNewsItem {
  id: string;
  title: string;
  summary: string;
  link: string;
  publishedAt: string;
  source: "WebMD" | "ScienceDaily" | "Sanjeevani Curated";
  category: string;
}

export interface HealthNewsResult {
  items: HealthNewsItem[];
  usedFallback: boolean;
  sourcesChecked: string[];
  fetchedAt: string;
}

const RSS_FEEDS: Array<{
  url: string;
  source: "WebMD" | "ScienceDaily";
  category: string;
}> = [
  {
    url: "https://rssfeeds.webmd.com/rss/rss.aspx?RSSSource=RSS_PUBLIC",
    source: "WebMD",
    category: "Clinical & Wellness",
  },
  {
    url: "https://www.sciencedaily.com/rss/health_medicine.xml",
    source: "ScienceDaily",
    category: "Medical Research",
  },
];

const STATIC_NEWS_FALLBACK: HealthNewsItem[] = [
  {
    id: "fallback-1",
    title: "Integrating Evidence-Based Ayurveda with Preventive Metabolic Screening",
    summary:
      "Clinical researchers emphasize pairing lifestyle interventions—mindful nutrition, sleep hygiene, and stress reduction—with periodic HbA1c, lipid, and liver function testing.",
    link: "https://www.sciencedaily.com/news/health_medicine/",
    publishedAt: new Date().toISOString(),
    source: "Sanjeevani Curated",
    category: "Integrative Medicine",
  },
  {
    id: "fallback-2",
    title: "Understanding Generic Medicine Bioequivalence and Jan Aushadhi Access",
    summary:
      "Generic drugs approved under CDSCO standards contain identical active pharmaceutical ingredients (APIs) at substantially lower out-of-pocket costs compared to branded formulations.",
    link: "https://www.webmd.com/a-to-z-guides/news",
    publishedAt: new Date().toISOString(),
    source: "Sanjeevani Curated",
    category: "Public Health",
  },
  {
    id: "fallback-3",
    title: "Respiratory Wellness: Managing Seasonal Allergic Rhinitis & Air Quality",
    summary:
      "Monitoring PM2.5 exposure, using saline nasal irrigation, and recognizing early asthma warning signs help reduce acute respiratory exacerbations.",
    link: "https://www.webmd.com/allergies/default.htm",
    publishedAt: new Date().toISOString(),
    source: "Sanjeevani Curated",
    category: "Respiratory Health",
  },
  {
    id: "fallback-4",
    title: "Standardized Botanical Research on Withania somnifera and Curcuma longa",
    summary:
      "Modern phytochemical standardization is improving reproducibility in clinical trials examining adaptogenic and anti-inflammatory medicinal plants documented by NMPB and FRLHT.",
    link: "https://www.sciencedaily.com/news/health_medicine/",
    publishedAt: new Date().toISOString(),
    source: "Sanjeevani Curated",
    category: "Botanical Research",
  },
  {
    id: "fallback-5",
    title: "Navigating Hospital Cost Transparency and Ayushman Bharat Coverage",
    summary:
      "Comparing government, charitable, and NABH-accredited private tier hospital packages helps patients plan planned surgeries and verify cashless insurance pre-authorization.",
    link: "https://www.webmd.com/health-insurance/default.htm",
    publishedAt: new Date().toISOString(),
    source: "Sanjeevani Curated",
    category: "Healthcare Economics",
  },
];

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = block.match(regex);
  return match ? decodeXmlEntities(match[1]) : "";
}

function parseRssItems(
  xml: string,
  source: "WebMD" | "ScienceDaily",
  category: string
): HealthNewsItem[] {
  const itemMatches = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];
  return itemMatches
    .slice(0, 6)
    .map((itemXml, index) => {
      const title = extractTag(itemXml, "title");
      const rawDescription = extractTag(itemXml, "description");
      const link = extractTag(itemXml, "link") || "#";
      const pubDate = extractTag(itemXml, "pubDate") || new Date().toISOString();

      return {
        id: `${source.toLowerCase()}-${index}-${title.slice(0, 16).replace(/\W+/g, "")}`,
        title,
        summary:
          rawDescription.length > 260
            ? `${rawDescription.slice(0, 257)}...`
            : rawDescription || "Read the full health briefing from the publisher.",
        link,
        publishedAt: pubDate,
        source,
        category,
      };
    })
    .filter((item) => item.title.length > 0);
}

export async function fetchHealthNews(): Promise<HealthNewsResult> {
  const sourcesChecked: string[] = [];
  const collected: HealthNewsItem[] = [];

  await Promise.all(
    RSS_FEEDS.map(async (feed) => {
      sourcesChecked.push(feed.source);
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4500);
        const res = await fetch(feed.url, {
          signal: controller.signal,
          headers: {
            "User-Agent": "SanjeevaniHealthPlatform/2.0 (RSS Reader)",
            Accept: "application/rss+xml, application/xml, text/xml",
          },
          next: { revalidate: 1800 },
        });
        clearTimeout(timeout);

        if (!res.ok) return;
        const xml = await res.text();
        const parsed = parseRssItems(xml, feed.source, feed.category);
        collected.push(...parsed);
      } catch {
        // Individual feed unavailable; static fallback handles empty aggregate
      }
    })
  );

  if (collected.length === 0) {
    return {
      items: STATIC_NEWS_FALLBACK,
      usedFallback: true,
      sourcesChecked,
      fetchedAt: new Date().toISOString(),
    };
  }

  return {
    items: collected.slice(0, 12),
    usedFallback: false,
    sourcesChecked,
    fetchedAt: new Date().toISOString(),
  };
}
