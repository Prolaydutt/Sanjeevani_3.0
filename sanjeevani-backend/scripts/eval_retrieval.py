"""Evaluate retrieval & intent accuracy across 100 benchmark queries."""
from __future__ import annotations

import asyncio
import json
from pathlib import Path
import sys
import time

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.services.nlp_pipeline import _normalize_intent_slug, run_ayurvedic_nlp_pipeline  # noqa: E402


async def run_eval(out_path: Path | None = None) -> dict:
    queries_path = BACKEND_ROOT / "tests" / "eval_queries.json"
    cases = json.loads(queries_path.read_text(encoding="utf-8"))

    results = []
    for case in cases:
        t0 = time.perf_counter()
        res = await run_ayurvedic_nlp_pipeline(case["query"])
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 1)

        expected = case["expected_disease"]
        top_conditions = [c.record.disease for c in res.matched_conditions]
        top1_disease = top_conditions[0] if top_conditions else None
        top1_score = res.matched_conditions[0].score if res.matched_conditions else 0.0
        intent = res.nlp_classification.intent
        confidence = res.nlp_classification.confidence

        if expected is None:
            # Nonsense query: passes if no CSV matches OR very low confidence (<0.15) with no keyword match
            passed = len(top_conditions) == 0 or (confidence < 0.15 and top1_score <= 5.0)
            intent_match = False
            top1_match = False
            top4_match = False
        else:
            expected_slug = _normalize_intent_slug(expected)
            intent_match = intent == expected_slug
            top1_match = (top1_disease or "").lower() == expected.lower()
            top4_match = any(d.lower() == expected.lower() for d in top_conditions)
            passed = top4_match

        results.append(
            {
                "id": case["id"],
                "category": case["category"],
                "query": case["query"],
                "expected_disease": expected,
                "predicted_intent": intent,
                "confidence": confidence,
                "top1_disease": top1_disease,
                "top1_score": top1_score,
                "top4_diseases": top_conditions,
                "intent_match": intent_match,
                "top1_match": top1_match,
                "top4_match": top4_match,
                "passed": passed,
                "latency_ms": elapsed_ms,
            }
        )

    summary = {}
    for cat in ("english", "hinglish", "nonsense"):
        sub = [r for r in results if r["category"] == cat]
        n = len(sub)
        if cat == "nonsense":
            rejected = sum(1 for r in sub if r["passed"])
            summary[cat] = {
                "total": n,
                "rejected_cleanly": rejected,
                "false_positives": n - rejected,
                "pass_rate_pct": round(100.0 * rejected / n, 1),
                "avg_confidence": round(sum(r["confidence"] for r in sub) / n, 3),
                "avg_latency_ms": round(sum(r["latency_ms"] for r in sub) / n, 1),
            }
        else:
            t1 = sum(1 for r in sub if r["top1_match"])
            t4 = sum(1 for r in sub if r["top4_match"])
            im = sum(1 for r in sub if r["intent_match"])
            summary[cat] = {
                "total": n,
                "intent_top1": im,
                "csv_top1": t1,
                "csv_top4": t4,
                "top1_pct": round(100.0 * t1 / n, 1),
                "top4_pct": round(100.0 * t4 / n, 1),
                "intent_pct": round(100.0 * im / n, 1),
                "avg_confidence": round(sum(r["confidence"] for r in sub) / n, 3),
                "avg_latency_ms": round(sum(r["latency_ms"] for r in sub) / n, 1),
            }

    payload = {"summary": summary, "results": results}
    if out_path:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))
    return payload


if __name__ == "__main__":
    default_out = BACKEND_ROOT / "tests" / "eval_results.json"
    asyncio.run(run_eval(default_out))
