"""Offline NLP training script: AyurGenixAI CSV -> TF-IDF + LogisticRegression -> model.joblib."""
from __future__ import annotations

import os
from pathlib import Path
import re
import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline


def normalize_intent(disease: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", disease.lower()).strip("_")
    return f"ayurveda.{slug}"


def resolve_data_dir() -> Path:
    env_dir = os.environ.get("DATA_DIR")
    if env_dir:
        return Path(env_dir).resolve()
    return (Path(__file__).resolve().parents[2] / "data").resolve()


def train() -> Path:
    data_dir = resolve_data_dir()
    csv_path = data_dir / "AyurGenixAI_Dataset.csv"
    model_path = data_dir / "model.joblib"

    if not csv_path.exists():
        raise FileNotFoundError(f"AyurGenixAI CSV not found at {csv_path}")

    df = pd.read_csv(csv_path).fillna("")
    texts: list[str] = []
    labels: list[str] = []

    for _, row in df.iterrows():
        disease = str(row.get("Disease") or row.get("disease") or "").strip()
        symptoms_raw = str(row.get("Symptoms") or row.get("symptoms") or "").strip()
        if not disease or not symptoms_raw:
            continue

        intent = normalize_intent(disease)
        hindi = str(row.get("Hindi Name") or row.get("hindi_name") or "").strip()
        sanskrit = str(row.get("Marathi Name") or row.get("sanskrit_name") or "").strip()
        symptoms = [s.strip() for s in re.split(r"[;,]", symptoms_raw) if s.strip()]

        utterances = {
            disease,
            f"symptoms of {disease}",
            f"ayurvedic remedy for {disease}",
            " ".join(symptoms),
            f"I have {' and '.join(symptoms[:3])}",
            f"experiencing {', '.join(symptoms[:2])}",
        }
        if hindi:
            utterances.update({hindi, f"treatment for {hindi}"})
        if sanskrit:
            utterances.update({sanskrit, f"ayurvedic medicine for {sanskrit}"})

        for sym in symptoms:
            utterances.update({sym, f"I have {sym}", f"suffering from {sym}", f"remedy for {sym}"})

        for u in utterances:
            texts.append(u)
            labels.append(intent)

    pipeline = Pipeline(
        [
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), lowercase=True, stop_words="english")),
            ("clf", LogisticRegression(max_iter=1000, C=5.0)),
        ]
    )
    pipeline.fit(texts, labels)
    joblib.dump(pipeline, model_path)
    print(f"Trained scikit-learn intent model on {len(df)} diseases ({len(texts)} samples) -> {model_path}")
    return model_path


if __name__ == "__main__":
    train()
