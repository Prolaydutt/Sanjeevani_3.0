from __future__ import annotations

import asyncio
import logging
import re
import time
from typing import Any

from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.models import KnowledgeChunk
from app.schemas.all import (
    AyurGenixRecordOut,
    AyurvedicMedicineOut,
    AyurvedicSymptomResponse,
    DoshaWeight,
    IntentCandidate,
    MedicinalPlantOut,
    NlpClassificationOut,
    ParallelBranchStats,
    ScoredCsvMatchOut,
    SymptomClusterOut,
)

logger = logging.getLogger(__name__)

EMBED_MODEL = "gemini-embedding-001"
GEN_MODEL = "gemini-3.5-flash-lite"


class RagSynthesis(BaseModel):
    fits_context: bool = Field(
        description="True if at least one retrieved chunk is relevant to the user's symptoms; False if none fit."
    )
    cited_ids: list[str] = Field(
        default_factory=list,
        description="Exact chunk IDs (e.g. 'disease:14', 'plant:3') cited in the answer.",
    )
    primary_intent: str = Field(
        default="rag.no_match",
        description="Normalized slug like 'ayurveda.acidity' if a disease matches, else 'rag.no_match'.",
    )
    markdown_summary: str = Field(
        description="Grounded Markdown summary using ONLY the retrieved chunks and citing their IDs in [id] format."
    )


def _get_genai_client() -> genai.Client:
    api_key = get_settings().google_genai_api_key.strip()
    if not api_key:
        raise RuntimeError("GOOGLE_GENAI_API_KEY is not configured.")
    return genai.Client(api_key=api_key)


def _embed_query_sync(client: genai.Client, query: str) -> list[float]:
    res = client.models.embed_content(
        model=EMBED_MODEL,
        contents=[query],
        config=types.EmbedContentConfig(task_type="RETRIEVAL_QUERY", output_dimensionality=768),
    )
    return [float(v) for v in res.embeddings[0].values]


async def retrieve_top_chunks(
    db: AsyncSession,
    query_vec: list[float],
    limit: int = 5,
) -> list[tuple[KnowledgeChunk, float]]:
    vec_literal = "[" + ",".join(f"{float(v):.8f}" for v in query_vec) + "]"
    stmt = text(
        """
        SELECT id, source, title, content, metadata,
               (embedding <=> CAST(:vec AS vector)) AS distance
        FROM knowledge_chunks
        ORDER BY embedding <=> CAST(:vec AS vector)
        LIMIT :lim
        """
    )
    result = await db.execute(stmt, {"vec": vec_literal, "lim": limit})
    rows: list[tuple[KnowledgeChunk, float]] = []
    for row in result.mappings().all():
        chunk = KnowledgeChunk(
            id=row["id"],
            source=row["source"],
            title=row["title"],
            content=row["content"],
            metadata_json=row["metadata"],
            embedding=[],
        )
        rows.append((chunk, float(row["distance"])))
    return rows


def _generate_rag_sync(
    client: genai.Client,
    query: str,
    prakriti: str,
    retrieved: list[tuple[KnowledgeChunk, float]],
) -> RagSynthesis:
    chunks_block = "\n\n".join(
        f"[{chunk.id}] (source={chunk.source}, similarity={max(0.0, 1.0 - dist):.3f})\n{chunk.content}"
        for chunk, dist in retrieved
    )

    prakriti_line = f"Patient Prakriti: {prakriti}" if prakriti and prakriti != "unknown" else ""
    prompt = "\n".join(
        p
        for p in [
            "You are Sanjeevani's clinical & Ayurvedic RAG assistant.",
            "Rules:",
            "1. Answer ONLY from the retrieved knowledge chunks below. Do NOT invent diseases, herbs, dosages, or claims outside them.",
            "2. Cite the exact chunk IDs in square brackets (e.g. [disease:14], [plant:22], [symptom:fever]) for every fact you state.",
            "3. If none of the chunks fit the user's query (e.g. unrelated topic, nonsense, or symptoms not covered), set fits_context=false, cited_ids=[], primary_intent='rag.no_match', and clearly tell the user that nothing in the retrieved Sanjeevani knowledge base fits their query.",
            f"User query: {query}",
            prakriti_line,
            "",
            "Retrieved knowledge chunks:",
            chunks_block,
        ]
        if p != ""
    )

    resp = client.models.generate_content(
        model=GEN_MODEL,
        contents=[prompt],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=RagSynthesis,
        ),
    )
    if not resp.parsed:
        raise RuntimeError("Gemini returned empty RAG synthesis.")
    return resp.parsed  # type: ignore[return-value]


def _chunk_to_condition(chunk: KnowledgeChunk, similarity: float) -> ScoredCsvMatchOut:
    m: dict[str, Any] = chunk.metadata_json or {}
    return ScoredCsvMatchOut(
        record=AyurGenixRecordOut(
            disease=str(m.get("Disease") or chunk.title),
            hindi_name=str(m.get("Hindi Name") or ""),
            sanskrit_name=str(m.get("Marathi Name") or ""),
            dosha=str(m.get("Doshas") or ""),
            symptoms=str(m.get("Symptoms") or ""),
            ayurvedic_herbs=str(m.get("Ayurvedic Herbs") or ""),
            formulation=str(m.get("Formulation") or ""),
            diet_lifestyle=str(m.get("Diet and Lifestyle Recommendations") or ""),
            precautions=str(m.get("Patient Recommendations") or ""),
            severity=str(m.get("Symptom Severity") or ""),
        ),
        score=round(similarity * 10.0, 2),
        matched_terms=[chunk.id],
    )


def _chunk_to_plant(chunk: KnowledgeChunk) -> MedicinalPlantOut:
    m: dict[str, Any] = chunk.metadata_json or {}
    source = str(m.get("Source") or "").strip()
    systems = str(m.get("Med. Sys. Tag") or "").strip()
    ref = f"{source} · Systems: {systems}".strip(" ·") if (source or systems) else ""
    return MedicinalPlantOut(
        botanical_name=str(m.get("Botanical Name") or chunk.title),
        sanskrit_name=str(m.get("API Sanskrit Names") or ""),
        common_name=str(m.get("Trade Name") or ""),
        part_used=str(m.get("Part(s) Used") or ""),
        rasa="",
        virya="",
        vipaka="",
        dosha_action="",
        primary_indications="",
        source_reference=ref,
    )


def _compute_dosha(conditions: list[ScoredCsvMatchOut], clusters: list[SymptomClusterOut]) -> list[DoshaWeight]:
    counts = {"Vata": 0, "Pitta": 0, "Kapha": 0}
    for c in conditions:
        d = c.record.dosha.lower()
        w = max(1, round(c.score))
        if "vata" in d:
            counts["Vata"] += w
        if "pitta" in d:
            counts["Pitta"] += w
        if "kapha" in d:
            counts["Kapha"] += w
    for cl in clusters:
        d = cl.primaryDosha.lower()
        if "vata" in d:
            counts["Vata"] += 3
        if "pitta" in d:
            counts["Pitta"] += 3
        if "kapha" in d:
            counts["Kapha"] += 3
    total = sum(counts.values()) or 1
    return [DoshaWeight(dosha=k, weight=round((v / total) * 100)) for k, v in counts.items()]


async def run_rag_symptom_pipeline(
    db: AsyncSession,
    query: str,
    prakriti: str = "unknown",
) -> AyurvedicSymptomResponse:
    started = time.perf_counter()
    client = _get_genai_client()

    query_vec = await asyncio.to_thread(_embed_query_sync, client, query)
    retrieved = await retrieve_top_chunks(db, query_vec, limit=5)
    if not retrieved:
        raise RuntimeError("No chunks found in knowledge_chunks table.")

    synthesis = await asyncio.to_thread(_generate_rag_sync, client, query, prakriti, retrieved)

    conditions: list[ScoredCsvMatchOut] = []
    plants: list[MedicinalPlantOut] = []
    medicines: list[AyurvedicMedicineOut] = []
    clusters: list[SymptomClusterOut] = []

    if synthesis.fits_context:
        for chunk, dist in retrieved:
            sim = max(0.0, 1.0 - dist)
            if chunk.source == "disease":
                conditions.append(_chunk_to_condition(chunk, sim))
            elif chunk.source == "plant":
                plants.append(_chunk_to_plant(chunk))
            elif chunk.source == "medicine":
                medicines.append(AyurvedicMedicineOut(**chunk.metadata_json))
            elif chunk.source == "symptom":
                clusters.append(SymptomClusterOut(**chunk.metadata_json))

    top_sim = max(0.0, 1.0 - retrieved[0][1]) if retrieved else 0.0
    candidates = [
        IntentCandidate(intent=chunk.id, score=round(max(0.0, 1.0 - dist), 3))
        for chunk, dist in retrieved[:4]
    ]
    red_flags = list(dict.fromkeys(flag for cl in clusters for flag in cl.redFlags))

    intent_slug = synthesis.primary_intent
    if synthesis.fits_context and intent_slug == "rag.no_match" and conditions:
        slug = re.sub(r"[^a-z0-9]+", "_", conditions[0].record.disease.lower()).strip("_")
        intent_slug = f"ayurveda.{slug}"

    return AyurvedicSymptomResponse(
        pipeline="Layer 5 · pgvector RAG (gemini-embedding-001 + gemini-3.5-flash-lite)",
        query=query,
        nlp_classification=NlpClassificationOut(
            intent=intent_slug,
            confidence=round(top_sim, 3) if synthesis.fits_context else 0.0,
            top_candidates=candidates,
            model_loaded=True,
        ),
        parallel_branches=ParallelBranchStats(
            csv_branch_count=len(conditions) + len(plants),
            json_branch_count=len(medicines) + len(clusters),
            execution_ms=int((time.perf_counter() - started) * 1000),
        ),
        matched_conditions=conditions,
        matched_formulations=medicines,
        matched_symptom_clusters=clusters,
        matched_plants=plants,
        dosha_profile=_compute_dosha(conditions, clusters),
        red_flags=red_flags,
        markdown_summary=synthesis.markdown_summary,
    )
