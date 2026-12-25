"""Compare Old TF-IDF/CSV retrieval vs. New pgvector RAG across 25 queries."""
from __future__ import annotations

import asyncio
import json
from pathlib import Path
import sys
import time

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.db.session import AsyncSessionLocal  # noqa: E402
from app.services.nlp_pipeline import run_ayurvedic_nlp_pipeline  # noqa: E402
from app.services.rag_pipeline import run_rag_symptom_pipeline  # noqa: E402


async def run_rag_with_retry(db, query: str, max_retries: int = 4):
    delay = 5.0
    for attempt in range(max_retries):
        try:
            return await run_rag_symptom_pipeline(db, query)
        except Exception as exc:
            msg = str(exc).lower()
            if attempt == max_retries - 1 or not ("429" in msg or "503" in msg or "unavailable" in msg or "resource_exhausted" in msg):
                raise
            await asyncio.sleep(delay)
            delay = min(delay * 2.0, 30.0)


async def main() -> None:
    cases = json.loads((BACKEND_ROOT / "tests" / "eval_25_queries.json").read_text(encoding="utf-8"))

    old_hits = 0
    new_hits = 0
    by_cat: dict[str, dict[str, int]] = {}
    rows = []

    async with AsyncSessionLocal() as db:
        for idx, case in enumerate(cases):
            cat = case["category"]
            by_cat.setdefault(cat, {"total": 0, "old": 0, "new": 0})
            by_cat[cat]["total"] += 1

            expected = case["expected_disease"]
            old_res = await run_ayurvedic_nlp_pipeline(case["query"])
            old_top5 = [c.record.disease for c in old_res.matched_conditions[:5]]

            new_res = await run_rag_with_retry(db, case["query"])
            new_top5 = [c.record.disease for c in new_res.matched_conditions[:5]]

            if expected is None:
                old_ok = len(old_top5) == 0 or (
                    old_res.nlp_classification.confidence < 0.15 and old_res.matched_conditions[0].score <= 5.0
                )
                new_ok = len(new_top5) == 0
            else:
                old_ok = any(d.lower() == expected.lower() for d in old_top5)
                new_ok = any(d.lower() == expected.lower() for d in new_top5)

            if old_ok:
                old_hits += 1
                by_cat[cat]["old"] += 1
            if new_ok:
                new_hits += 1
                by_cat[cat]["new"] += 1

            rows.append(
                {
                    "id": case["id"],
                    "category": cat,
                    "expected": expected,
                    "old_ok": old_ok,
                    "old_top1": old_top5[0] if old_top5 else None,
                    "new_ok": new_ok,
                    "new_top1": new_top5[0] if new_top5 else None,
                }
            )
            print(f"[{idx + 1}/25] {cat:8s} | old={old_ok} ({rows[-1]['old_top1']}) | new={new_ok} ({rows[-1]['new_top1']})", flush=True)
            if idx < len(cases) - 1:
                await asyncio.sleep(4.2)

    summary = {
        "overall": {
            "total": len(cases),
            "old_top5_hits": old_hits,
            "old_top5_pct": round(100.0 * old_hits / len(cases), 1),
            "new_top5_hits": new_hits,
            "new_top5_pct": round(100.0 * new_hits / len(cases), 1),
        },
        "by_category": by_cat,
        "rows": rows,
    }
    out_path = BACKEND_ROOT / "tests" / "eval_25_results.json"
    out_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("\n=== SUMMARY ===")
    print(json.dumps(summary["overall"], indent=2))
    print(json.dumps(summary["by_category"], indent=2))


if __name__ == "__main__":
    asyncio.run(main())
