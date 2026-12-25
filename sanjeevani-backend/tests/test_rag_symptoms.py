from __future__ import annotations

import os
import sys
import types
from pathlib import Path

import pytest
import pytest_asyncio
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

os.environ.setdefault("JWT_SECRET", "test-jwt-secret-key-for-pytest-suite-only-32chars")

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

try:
    from google import genai as _genai  # noqa: F401
except ImportError:
    google_pkg = sys.modules.setdefault("google", types.ModuleType("google"))
    genai_mod = types.ModuleType("google.genai")
    genai_mod.types = types.SimpleNamespace(Part=object, GenerateContentConfig=object, Tool=object, GoogleSearch=object, EmbedContentConfig=object)
    google_pkg.genai = genai_mod
    sys.modules["google.genai"] = genai_mod

try:
    import feedparser as _feedparser  # noqa: F401
except ImportError:
    sys.modules["feedparser"] = types.ModuleType("feedparser")

from app.db.models import Base, KnowledgeChunk  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.routers import symptoms as symptoms_router  # noqa: E402
from app.services import rag_pipeline  # noqa: E402
from app.services.rag_pipeline import RagSynthesis  # noqa: E402


@pytest_asyncio.fixture
async def rag_session_maker(tmp_path):
    db_file = tmp_path / "test_rag.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_file}", future=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    maker = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def _override_get_db():
        async with maker() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    yield maker
    app.dependency_overrides.clear()
    await engine.dispose()


def _register_and_get_client(client: TestClient) -> None:
    r = client.post(
        "/api/auth/register",
        json={"name": "Test User", "email": "ragtest@example.com", "password": "Password123!"},
    )
    assert r.status_code == 201


def test_emergency_skips_rag_and_nlp(rag_session_maker, monkeypatch):
    called = {"rag": False}

    async def _fail_if_called(*args, **kwargs):
        called["rag"] = True
        raise AssertionError("RAG must not be called on emergency queries")

    monkeypatch.setattr(symptoms_router, "run_rag_symptom_pipeline", _fail_if_called)

    with TestClient(app) as client:
        _register_and_get_client(client)
        res = client.post("/api/symptoms", json={"query": "seene mein dard aur saans nahi aa rahi"})
        assert res.status_code == 200
        body = res.json()
        assert body["pipeline"] == "Emergency Triage Guard (Pre-LLM)"
        assert body["nlp_classification"]["intent"] == "emergency.urgent_care"
        assert not called["rag"]


def test_rag_happy_path_cites_chunk_ids(rag_session_maker, monkeypatch):
    chunk = KnowledgeChunk(
        id="disease:14",
        source="disease",
        title="Acidity",
        content="Disease: Acidity | Symptoms: Heartburn, sour taste",
        metadata_json={
            "Disease": "Acidity",
            "Hindi Name": "अम्लपित्त",
            "Doshas": "Pitta",
            "Symptoms": "Heartburn, sour taste",
            "Ayurvedic Herbs": "Amla, Licorice",
            "Formulation": "Avipattikar Churna",
            "Diet and Lifestyle Recommendations": "Avoid spicy food",
            "Patient Recommendations": "Consult physician if persistent",
            "Symptom Severity": "Mild to Moderate",
        },
        embedding=b"0" * 16,
    )

    monkeypatch.setattr(rag_pipeline, "_get_genai_client", lambda: object())
    monkeypatch.setattr(rag_pipeline, "_embed_query_sync", lambda client, q: [0.1] * 768)

    async def _fake_retrieve(db, vec, limit=5):
        return [(chunk, 0.12)]

    monkeypatch.setattr(rag_pipeline, "retrieve_top_chunks", _fake_retrieve)
    monkeypatch.setattr(
        rag_pipeline,
        "_generate_rag_sync",
        lambda client, q, prakriti, retrieved: RagSynthesis(
            fits_context=True,
            cited_ids=["disease:14"],
            primary_intent="ayurveda.acidity",
            markdown_summary="Based on **[disease:14]**, your symptoms match **Acidity** (Pitta).",
        ),
    )

    with TestClient(app) as client:
        _register_and_get_client(client)
        res = client.post("/api/symptoms", json={"query": "burning sensation in chest after meals"})
        assert res.status_code == 200
        body = res.json()
        assert "pgvector RAG" in body["pipeline"]
        assert "[disease:14]" in body["markdown_summary"]
        assert body["matched_conditions"][0]["record"]["disease"] == "Acidity"


def test_rag_nothing_fits_returns_empty_matches(rag_session_maker, monkeypatch):
    chunk = KnowledgeChunk(
        id="disease:0",
        source="disease",
        title="Cough",
        content="Disease: Cough | Symptoms: Sore throat",
        metadata_json={"Disease": "Cough", "Symptoms": "Sore throat"},
        embedding=b"0" * 16,
    )

    monkeypatch.setattr(rag_pipeline, "_get_genai_client", lambda: object())
    monkeypatch.setattr(rag_pipeline, "_embed_query_sync", lambda client, q: [0.1] * 768)

    async def _fake_retrieve(db, vec, limit=5):
        return [(chunk, 0.85)]

    monkeypatch.setattr(rag_pipeline, "retrieve_top_chunks", _fake_retrieve)
    monkeypatch.setattr(
        rag_pipeline,
        "_generate_rag_sync",
        lambda client, q, prakriti, retrieved: RagSynthesis(
            fits_context=False,
            cited_ids=[],
            primary_intent="rag.no_match",
            markdown_summary="Nothing in the retrieved Sanjeevani knowledge base fits your query.",
        ),
    )

    with TestClient(app) as client:
        _register_and_get_client(client)
        res = client.post("/api/symptoms", json={"query": "my laptop battery is draining fast"})
        assert res.status_code == 200
        body = res.json()
        assert body["matched_conditions"] == []
        assert "Nothing in the retrieved" in body["markdown_summary"]


def test_rag_failure_falls_back_to_nlp_pipeline(rag_session_maker, monkeypatch):
    async def _broken_rag(*args, **kwargs):
        raise RuntimeError("Simulated Gemini outage")

    monkeypatch.setattr(symptoms_router, "run_rag_symptom_pipeline", _broken_rag)

    with TestClient(app) as client:
        _register_and_get_client(client)
        res = client.post("/api/symptoms", json={"query": "sore throat and chest congestion"})
        assert res.status_code == 200
        body = res.json()
        assert "scikit-learn" in body["pipeline"]
        assert body["nlp_classification"]["intent"] == "ayurveda.cough"
