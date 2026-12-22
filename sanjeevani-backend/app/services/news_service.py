from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import re
import feedparser
import httpx

from app.schemas.all import HealthNewsItem, HealthNewsResponse

RSS_FEEDS: list[tuple[str, str, str]] = [
    ("https://rssfeeds.webmd.com/rss/rss.aspx?RSSSource=RSS_PUBLIC", "WebMD", "Clinical & Wellness"),
    ("https://www.sciencedaily.com/rss/health_medicine.xml", "ScienceDaily", "Medical Research"),
]

STATIC_FALLBACK: list[HealthNewsItem] = [
    HealthNewsItem(
        id="fallback-1",
        title="Integrating Evidence-Based Ayurveda with Preventive Metabolic Screening",
        summary="Clinical researchers emphasize pairing lifestyle interventions—nutrition, sleep hygiene, and stress reduction—with periodic HbA1c, lipid, and liver function testing.",
        link="https://www.sciencedaily.com/news/health_medicine/",
        published_at=datetime.now(timezone.utc).isoformat(),
        source="Sanjeevani Curated",
        category="Integrative Medicine",
    ),
    HealthNewsItem(
        id="fallback-2",
        title="Understanding Generic Medicine Bioequivalence and Jan Aushadhi Access",
        summary="Generic drugs approved under CDSCO standards contain identical active pharmaceutical ingredients at substantially lower out-of-pocket costs.",
        link="https://www.webmd.com/a-to-z-guides/news",
        published_at=datetime.now(timezone.utc).isoformat(),
        source="Sanjeevani Curated",
        category="Public Health",
    ),
    HealthNewsItem(
        id="fallback-3",
        title="Standardized Botanical Research on Withania somnifera and Curcuma longa",
        summary="Phytochemical standardization improves reproducibility in clinical trials studying adaptogenic and anti-inflammatory medicinal plants.",
        link="https://www.sciencedaily.com/news/health_medicine/",
        published_at=datetime.now(timezone.utc).isoformat(),
        source="Sanjeevani Curated",
        category="Botanical Research",
    ),
]


def _clean_html(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", text)).strip()


async def _fetch_feed(client: httpx.AsyncClient, url: str, source: str, category: str) -> list[HealthNewsItem]:
    try:
        resp = await client.get(url, headers={"User-Agent": "SanjeevaniFastAPI/2.0"})
        if resp.status_code != 200:
            return []
        parsed = feedparser.parse(resp.text)
        items: list[HealthNewsItem] = []
        for idx, entry in enumerate(parsed.entries[:6]):
            title = str(entry.get("title", "")).strip()
            if not title:
                continue
            summary = _clean_html(str(entry.get("summary", entry.get("description", ""))))
            if len(summary) > 260:
                summary = summary[:257] + "..."
            slug = re.sub(r"\W+", "", title[:14])
            items.append(
                HealthNewsItem(
                    id=f"{source.lower()}-{idx}-{slug}",
                    title=title,
                    summary=summary or "Read the full briefing from the publisher.",
                    link=str(entry.get("link", "#")),
                    published_at=str(entry.get("published", datetime.now(timezone.utc).isoformat())),
                    source=source,  # type: ignore[arg-type]
                    category=category,
                )
            )
        return items
    except Exception:
        return []


async def fetch_health_news() -> HealthNewsResponse:
    sources_checked = [src for _, src, _ in RSS_FEEDS]
    async with httpx.AsyncClient(timeout=4.5, follow_redirects=True) as client:
        results = await asyncio.gather(*(_fetch_feed(client, url, src, cat) for url, src, cat in RSS_FEEDS))

    collected = [item for batch in results for item in batch]
    if not collected:
        return HealthNewsResponse(
            items=STATIC_FALLBACK,
            used_fallback=True,
            sources_checked=sources_checked,
            fetched_at=datetime.now(timezone.utc).isoformat(),
        )
    return HealthNewsResponse(
        items=collected[:12],
        used_fallback=False,
        sources_checked=sources_checked,
        fetched_at=datetime.now(timezone.utc).isoformat(),
    )
