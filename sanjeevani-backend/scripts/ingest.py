"""Index Ayurvedic CSV/JSON datasets into PostgreSQL (pgvector) using Gemini embeddings."""
from __future__ import annotations

import argparse
import asyncio
from dataclasses import dataclass
import json
import os
from pathlib import Path
import sys
import time
from typing import Any

import pandas as pd
from sqlalchemy.dialects.postgresql import insert

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import get_settings  # noqa: E402
from app.db.models import KnowledgeChunk  # noqa: E402
from app.db.session import AsyncSessionLocal  # noqa: E402


@dataclass
class ChunkRecord:
    id: str
    source: str
    title: str
    content: str
    metadata: dict[str, Any]


def resolve_data_dir() -> Path:
    env_dir = os.environ.get("DATA_DIR")
    if env_dir:
        return Path(env_dir).resolve()
    return (BACKEND_ROOT.parent / "data").resolve()


def build_chunks(data_dir: Path) -> list[ChunkRecord]:
    chunks: list[ChunkRecord] = []

    # 1. AyurGenixAI_Dataset.csv -> source="disease"
    ayur_df = pd.read_csv(data_dir / "AyurGenixAI_Dataset.csv", dtype=str).fillna("")
    for idx, row in ayur_df.iterrows():
        disease = row.get("Disease", "").strip()
        symptoms = row.get("Symptoms", "").strip()
        if not disease or not symptoms:
            continue
        dosha = row.get("Doshas", "").strip()
        herbs = row.get("Ayurvedic Herbs", "").strip()
        formulation = row.get("Formulation", "").strip()
        diet = row.get("Diet and Lifestyle Recommendations", "").strip()
        precautions = row.get("Patient Recommendations", "").strip()
        hindi = row.get("Hindi Name", "").strip()
        marathi = row.get("Marathi Name", "").strip()

        parts = [f"Disease: {disease}"]
        if hindi or marathi:
            parts.append(f"Names: {', '.join(x for x in [hindi, marathi] if x)}")
        parts.append(f"Symptoms: {symptoms}")
        if dosha:
            parts.append(f"Dosha: {dosha}")
        if herbs:
            parts.append(f"Herbs: {herbs}")
        if formulation:
            parts.append(f"Formulation: {formulation}")
        if diet:
            parts.append(f"Diet: {diet}")
        if precautions:
            parts.append(f"Precautions: {precautions}")

        chunks.append(
            ChunkRecord(
                id=f"disease:{idx}",
                source="disease",
                title=disease,
                content=" | ".join(parts),
                metadata=row.to_dict(),
            )
        )

    # 2. medicinal_plants_final.csv -> source="plant"
    plants_df = pd.read_csv(data_dir / "medicinal_plants_final.csv", dtype=str).fillna("")
    for idx, row in plants_df.iterrows():
        botanical = row.get("Botanical Name", "").strip()
        if not botanical:
            continue
        sanskrit = row.get("API Sanskrit Names", "").strip()
        trade = row.get("Trade Name", "").strip()
        family = row.get("Family Name", "").strip()
        habit = row.get("Habit", "").strip()
        part_used = row.get("Part(s) Used", "").strip()
        systems = row.get("Med. Sys. Tag", "").strip()

        title = sanskrit or trade or botanical
        parts = [f"Plant: {botanical}"]
        if sanskrit:
            parts.append(f"Sanskrit: {sanskrit}")
        if trade:
            parts.append(f"Common/Trade Name: {trade}")
        if family:
            parts.append(f"Family: {family}")
        if habit:
            parts.append(f"Habit: {habit}")
        if part_used:
            parts.append(f"Part Used: {part_used}")
        if systems:
            parts.append(f"Medical Systems: {systems}")

        chunks.append(
            ChunkRecord(
                id=f"plant:{idx}",
                source="plant",
                title=title,
                content=" | ".join(parts),
                metadata=row.to_dict(),
            )
        )

    # 3. medicines.json -> source="medicine"
    medicines_raw = json.loads((data_dir / "medicines.json").read_text(encoding="utf-8"))
    for raw in medicines_raw:
        med_id = str(raw["id"])
        name = str(raw["name"])
        indications = ", ".join(raw.get("indications", []))
        ingredients = ", ".join(raw.get("keyIngredients", []))
        contraindications = ", ".join(raw.get("contraindications", []))
        content = (
            f"Medicine: {name} ({raw.get('sanskritName', '')}) | "
            f"Category: {raw.get('category', '')} | "
            f"Dosha: {raw.get('doshaEffect', '')} | "
            f"Ingredients: {ingredients} | "
            f"Indications: {indications} | "
            f"Dosage: {raw.get('typicalDosage', '')} | "
            f"Contraindications: {contraindications}"
        )
        chunks.append(
            ChunkRecord(
                id=f"medicine:{med_id}",
                source="medicine",
                title=name,
                content=content,
                metadata=raw,
            )
        )

    # 4. symptoms.json -> source="symptom"
    symptoms_raw = json.loads((data_dir / "symptoms.json").read_text(encoding="utf-8"))
    for raw in symptoms_raw:
        sym_id = str(raw["id"])
        symptom = str(raw["symptom"])
        keywords = ", ".join(raw.get("keywords", []))
        conditions = ", ".join(raw.get("possibleConditions", []))
        herbs = ", ".join(raw.get("recommendedHerbs", []))
        red_flags = ", ".join(raw.get("redFlags", []))
        content = (
            f"Symptom: {symptom} | "
            f"Keywords: {keywords} | "
            f"Dosha: {raw.get('primaryDosha', '')} | "
            f"Possible Conditions: {conditions} | "
            f"Herbs: {herbs} | "
            f"Guidance: {raw.get('guidance', '')} | "
            f"Red Flags: {red_flags}"
        )
        chunks.append(
            ChunkRecord(
                id=f"symptom:{sym_id}",
                source="symptom",
                title=symptom,
                content=content,
                metadata=raw,
            )
        )

    return chunks


def embed(client: Any, texts: list[str], task: str, max_retries: int = 5) -> list[list[float]]:
    from google.genai import types

    delay = 2.0
    for attempt in range(max_retries):
        try:
            res = client.models.embed_content(
                model="gemini-embedding-001",
                contents=texts,
                config=types.EmbedContentConfig(task_type=task, output_dimensionality=768),
            )
            return [list(e.values) for e in res.embeddings]
        except Exception as exc:
            msg = str(exc).lower()
            is_rate_limit = "429" in msg or "resource_exhausted" in msg or "quota" in msg
            if attempt == max_retries - 1 or not is_rate_limit:
                raise
            print(f"Rate limited on batch (attempt {attempt + 1}/{max_retries}); sleeping {delay:.1f}s...")
            time.sleep(delay)
            delay = min(delay * 2.0, 60.0)
    raise RuntimeError("Unreachable")


def embed_query(client: Any, query: str) -> list[float]:
    return embed(client, [query], task="RETRIEVAL_QUERY")[0]


async def upsert_chunks(chunks: list[ChunkRecord], vectors: list[list[float]]) -> None:
    async with AsyncSessionLocal() as session:
        for chunk, vec in zip(chunks, vectors):
            stmt = (
                insert(KnowledgeChunk)
                .values(
                    id=chunk.id,
                    source=chunk.source,
                    title=chunk.title,
                    content=chunk.content,
                    metadata_json=chunk.metadata,
                    embedding=vec,
                )
                .on_conflict_do_update(
                    index_elements=["id"],
                    set_={
                        "source": chunk.source,
                        "title": chunk.title,
                        "content": chunk.content,
                        "metadata": chunk.metadata,
                        "embedding": vec,
                    },
                )
            )
            await session.execute(stmt)
        await session.commit()


async def get_existing_ids() -> set[str]:
    from sqlalchemy import select
    async with AsyncSessionLocal() as session:
        res = await session.execute(select(KnowledgeChunk.id))
        return {row[0] for row in res.fetchall()}


async def run_ingest(batch_size: int = 50, dry_run: bool = False, force: bool = False) -> None:
    data_dir = resolve_data_dir()
    chunks = build_chunks(data_dir)
    print(f"Built {len(chunks)} chunks from {data_dir}")

    if dry_run:
        for src in ("disease", "plant", "medicine", "symptom"):
            sample = next((c for c in chunks if c.source == src), None)
            count = sum(1 for c in chunks if c.source == src)
            print(f"  - {src}: {count} chunks | sample={sample.id if sample else 'none'}")
        return

    if not force:
        existing_ids = await get_existing_ids()
        if existing_ids:
            chunks = [c for c in chunks if c.id not in existing_ids]
            print(f"Skipping {len(existing_ids)} already-indexed chunks; {len(chunks)} remaining.")
            if not chunks:
                print("All chunks are already indexed.")
                return

    from google import genai

    settings = get_settings()
    api_key = settings.google_genai_api_key.strip()
    if not api_key:
        raise RuntimeError("GOOGLE_GENAI_API_KEY is required for ingest.")

    client = genai.Client(api_key=api_key)
    total = len(chunks)
    for start in range(0, total, batch_size):
        batch = chunks[start : start + batch_size]
        vectors = embed(client, [c.content for c in batch], task="RETRIEVAL_DOCUMENT")
        await upsert_chunks(batch, vectors)
        print(f"Upserted {min(start + batch_size, total)}/{total} chunks")


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest Sanjeevani knowledge base into pgvector.")
    parser.add_argument("--batch-size", type=int, default=50)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--force", action="store_true", help="Re-embed and overwrite already-indexed chunks")
    args = parser.parse_args()
    asyncio.run(run_ingest(batch_size=args.batch_size, dry_run=args.dry_run, force=args.force))


if __name__ == "__main__":
    main()
