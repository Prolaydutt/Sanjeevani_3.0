from __future__ import annotations

import asyncio
import json
import re
import time
from typing import Any
import joblib
import pandas as pd

from app.core.config import get_settings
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

STOP_WORDS = {
    "i", "have", "am", "feeling", "experiencing", "with", "and", "or", "the", "a",
    "an", "my", "in", "on", "for", "of", "to", "from", "since", "days", "mild",
    "severe", "very", "pain", "problem",
}

_MODEL_CACHE: Any | None = None


def _normalize_intent_slug(disease: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", disease.lower()).strip("_")
    return f"ayurveda.{slug}"


def _tokenize(text: str) -> list[str]:
    cleaned = re.sub(r"[^a-z0-9\s]", " ", text.lower())
    return [t for t in cleaned.split() if len(t) >= 2 and t not in STOP_WORDS]


def load_nlp_model() -> tuple[Any | None, bool]:
    global _MODEL_CACHE
    if _MODEL_CACHE is not None:
        return _MODEL_CACHE, True
    model_path = get_settings().resolved_data_dir / "model.joblib"
    if not model_path.exists():
        return None, False
    _MODEL_CACHE = joblib.load(model_path)
    return _MODEL_CACHE, True


def _csv_branch_sync(query: str, tokens: list[str], predicted_intent: str) -> tuple[list[ScoredCsvMatchOut], list[MedicinalPlantOut]]:
    data_dir = get_settings().resolved_data_dir
    ayur_df = pd.read_csv(data_dir / "AyurGenixAI_Dataset.csv").fillna("")
    plants_df = pd.read_csv(data_dir / "medicinal_plants_final.csv").fillna("")
    q_lower = query.lower()

    scored_conditions: list[ScoredCsvMatchOut] = []
    for _, row in ayur_df.iterrows():
        disease = str(row.get("Disease") or row.get("disease") or "").strip()
        symptoms = str(row.get("Symptoms") or row.get("symptoms") or "").strip()
        if not disease or not symptoms:
            continue

        hindi_name = str(row.get("Hindi Name") or row.get("hindi_name") or "")
        marathi_name = str(row.get("Marathi Name") or "")
        sanskrit_name = str(row.get("sanskrit_name") or marathi_name)
        dosha = str(row.get("Doshas") or row.get("dosha") or "")
        ayurvedic_herbs = str(row.get("Ayurvedic Herbs") or row.get("ayurvedic_herbs") or "")
        formulation = str(row.get("Formulation") or row.get("formulation") or "")
        diet_lifestyle = str(row.get("Diet and Lifestyle Recommendations") or row.get("diet_lifestyle") or "")
        precautions = str(row.get("Patient Recommendations") or row.get("precautions") or "")
        severity = str(row.get("Symptom Severity") or row.get("severity") or "")

        score = 0.0
        matched_terms: list[str] = []
        if _normalize_intent_slug(disease) == predicted_intent:
            score += 5.0
            matched_terms.append("NLP Intent Match")

        for sym in [s.strip().lower() for s in re.split(r"[;,]", symptoms) if s.strip()]:
            if sym in q_lower:
                score += 4.0
                matched_terms.append(sym)

        searchable = " ".join([
            disease,
            hindi_name,
            sanskrit_name,
            symptoms,
            ayurvedic_herbs,
        ]).lower()

        for tok in tokens:
            if tok in searchable:
                score += 1.5
                if tok not in matched_terms:
                    matched_terms.append(tok)

        if score > 0:
            scored_conditions.append(
                ScoredCsvMatchOut(
                    record=AyurGenixRecordOut(
                        disease=disease,
                        hindi_name=hindi_name,
                        sanskrit_name=sanskrit_name,
                        dosha=dosha,
                        symptoms=symptoms,
                        ayurvedic_herbs=ayurvedic_herbs,
                        formulation=formulation,
                        diet_lifestyle=diet_lifestyle,
                        precautions=precautions,
                        severity=severity,
                    ),
                    score=score,
                    matched_terms=matched_terms,
                )
            )

    scored_conditions.sort(key=lambda item: item.score, reverse=True)
    top_conditions = scored_conditions[:4]
    top_herbs_text = " ".join(c.record.ayurvedic_herbs.lower() for c in top_conditions)

    scored_plants: list[tuple[float, MedicinalPlantOut]] = []
    for _, row in plants_df.iterrows():
        botanical_name = str(row.get("Botanical Name") or row.get("botanical_name") or "").strip()
        sanskrit_name = str(row.get("API Sanskrit Names") or row.get("sanskrit_name") or "").strip()
        common_name = str(row.get("Trade Name") or row.get("common_name") or "").strip()
        part_used = str(row.get("Part(s) Used") or row.get("part_used") or "").strip()
        source_reference = str(row.get("Source") or row.get("source_reference") or "").strip()
        med_sys_tag = str(row.get("Med. Sys. Tag") or "").strip()
        family_name = str(row.get("Family Name") or "").strip()
        habit = str(row.get("Habit") or "").strip()

        # Med. Sys. Tag holds medical system codes (e.g. AFU), not clinical indications.
        primary_indications = str(row.get("primary_indications") or "").strip()
        rasa = str(row.get("rasa") or "").strip()
        virya = str(row.get("virya") or "").strip()
        vipaka = str(row.get("vipaka") or "").strip()
        dosha_action = str(row.get("dosha_action") or "").strip()

        if not source_reference and med_sys_tag:
            source_reference = f"Systems: {med_sys_tag}"
        elif med_sys_tag:
            source_reference = f"{source_reference} · Systems: {med_sys_tag}"
        if family_name or habit:
            meta = " · ".join(p for p in [family_name, habit] if p)
            source_reference = f"{source_reference} ({meta})" if source_reference else meta

        score = 0.0
        plant_keys = f"{sanskrit_name} {common_name} {botanical_name}".lower()
        indications = primary_indications.lower()
        for tok in tokens:
            if tok in indications:
                score += 2.0
            if tok in plant_keys:
                score += 3.0
        for st in re.split(r"[\s/,]+", sanskrit_name.lower()):
            if len(st) > 3 and st in top_herbs_text:
                score += 3.0
        for ct in re.split(r"[\s/,]+", common_name.lower()):
            if len(ct) > 3 and ct in top_herbs_text:
                score += 2.5
        if score > 0:
            scored_plants.append(
                (
                    score,
                    MedicinalPlantOut(
                        botanical_name=botanical_name,
                        sanskrit_name=sanskrit_name,
                        common_name=common_name,
                        part_used=part_used,
                        rasa=rasa,
                        virya=virya,
                        vipaka=vipaka,
                        dosha_action=dosha_action,
                        primary_indications=primary_indications,
                        source_reference=source_reference,
                    ),
                )
            )

    scored_plants.sort(key=lambda item: item[0], reverse=True)
    return top_conditions, [p for _, p in scored_plants[:5]]


def _json_branch_sync(query: str, tokens: list[str]) -> tuple[list[AyurvedicMedicineOut], list[SymptomClusterOut]]:
    data_dir = get_settings().resolved_data_dir
    medicines_raw = json.loads((data_dir / "medicines.json").read_text(encoding="utf-8"))
    symptoms_raw = json.loads((data_dir / "symptoms.json").read_text(encoding="utf-8"))
    q_lower = query.lower()

    matched_clusters: list[tuple[float, SymptomClusterOut]] = []
    for raw in symptoms_raw:
        score = 0.0
        for kw in raw.get("keywords", []):
            if kw.lower() in q_lower:
                score += 4.0
        haystack = f"{raw.get('symptom', '')} {' '.join(raw.get('keywords', []))} {' '.join(raw.get('possibleConditions', []))}".lower()
        for tok in tokens:
            if tok in haystack:
                score += 1.5
        if score > 0:
            matched_clusters.append((score, SymptomClusterOut(**raw)))

    matched_clusters.sort(key=lambda item: item[0], reverse=True)
    top_clusters = [c for _, c in matched_clusters[:3]]
    cluster_conds = " ".join(cond for c in top_clusters for cond in c.possibleConditions).lower()

    matched_meds: list[tuple[float, AyurvedicMedicineOut]] = []
    for raw in medicines_raw:
        score = 0.0
        for ind in raw.get("indications", []):
            if ind.lower() in q_lower:
                score += 4.0
            if ind.lower() in cluster_conds:
                score += 2.0
        haystack = f"{raw.get('name', '')} {' '.join(raw.get('indications', []))} {' '.join(raw.get('keyIngredients', []))}".lower()
        for tok in tokens:
            if tok in haystack:
                score += 1.5
        if score > 0:
            matched_meds.append((score, AyurvedicMedicineOut(**raw)))

    matched_meds.sort(key=lambda item: item[0], reverse=True)
    return [m for _, m in matched_meds[:4]], top_clusters


def _compute_dosha(conditions: list[ScoredCsvMatchOut], clusters: list[SymptomClusterOut]) -> list[DoshaWeight]:
    counts = {"Vata": 0, "Pitta": 0, "Kapha": 0}
    for c in conditions:
        d = c.record.dosha.lower()
        w = round(c.score)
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


def _build_markdown(
    query: str,
    prakriti: str,
    conditions: list[ScoredCsvMatchOut],
    medicines: list[AyurvedicMedicineOut],
    plants: list[MedicinalPlantOut],
    red_flags: list[str],
) -> str:
    if not conditions and not medicines:
        return (
            f"### No Exact Ayurvedic Match Found\n\n"
            f"No direct match was found in the local AyurGenixAI dataset for **\"{query}\"**.\n\n"
            f"- Try describing specific symptoms (e.g., *fever and chills*, *burning acidity*, *joint stiffness*)."
        )
    parts: list[str] = []
    if conditions:
        p = conditions[0].record
        prakriti_note = f" (Patient Prakriti: {prakriti.upper()})" if prakriti and prakriti != "unknown" else ""
        parts.append(
            f"### Primary Ayurvedic Assessment: {p.disease}\n\n"
            f"- **Classical / Regional Name:** {p.sanskrit_name} ({p.hindi_name})\n"
            f"- **Dosha Involvement:** {p.dosha}{prakriti_note}\n"
            f"- **Key Herbs:** {', '.join(p.ayurvedic_herbs.split(';'))}\n"
            f"- **Classical Formulations:** {', '.join(p.formulation.split(';'))}\n"
            f"- **Diet & Lifestyle (Pathya):** {p.diet_lifestyle}\n\n"
            f"> **Clinical Precaution:** {p.precautions}"
        )
    if medicines:
        med_lines = "\n".join(
            f"- **{m.name}** (*{m.category}*, {m.doshaEffect}): {m.typicalDosage}. *Avoid in:* {', '.join(m.contraindications)}."
            for m in medicines[:3]
        )
        parts.append(f"### Classical Formulations (JSON Knowledge Branch)\n\n{med_lines}")
    if plants:
        plant_lines = "\n".join(
            f"- **{pl.sanskrit_name}** (*{pl.botanical_name}*): Part used — {pl.part_used}; Virya — {pl.virya}; Action — {pl.dosha_action}."
            for pl in plants[:3]
        )
        parts.append(f"### Supporting Medicinal Plants (NMPB / FRLHT)\n\n{plant_lines}")
    if red_flags:
        parts.append("### When to Seek Immediate Medical Care\n\n" + "\n".join(f"- {f}" for f in red_flags))
    return "\n\n".join(parts)


async def run_ayurvedic_nlp_pipeline(query: str, prakriti: str = "unknown") -> AyurvedicSymptomResponse:
    started = time.perf_counter()
    tokens = _tokenize(query)
    model, model_loaded = load_nlp_model()

    predicted_intent = "None"
    confidence = 0.0
    top_candidates: list[IntentCandidate] = []

    if model is not None:
        probs = model.predict_proba([query])[0]
        classes = model.classes_
        ranked = sorted(zip(classes, probs), key=lambda x: x[1], reverse=True)
        if ranked:
            predicted_intent = str(ranked[0][0])
            confidence = round(float(ranked[0][1]), 3)
            top_candidates = [IntentCandidate(intent=str(c), score=round(float(s), 3)) for c, s in ranked[:4]]

    # Parallel CSV (pandas) and JSON retrieval branches
    (conditions, plants), (medicines, clusters) = await asyncio.gather(
        asyncio.to_thread(_csv_branch_sync, query, tokens, predicted_intent),
        asyncio.to_thread(_json_branch_sync, query, tokens),
    )

    red_flags = list(dict.fromkeys(flag for c in clusters for flag in c.redFlags))
    dosha_profile = _compute_dosha(conditions, clusters)
    markdown = _build_markdown(query, prakriti, conditions, medicines, plants, red_flags)

    return AyurvedicSymptomResponse(
        query=query,
        nlp_classification=NlpClassificationOut(
            intent=predicted_intent,
            confidence=confidence,
            top_candidates=top_candidates,
            model_loaded=model_loaded,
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
        dosha_profile=dosha_profile,
        red_flags=red_flags,
        markdown_summary=markdown,
    )
