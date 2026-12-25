from __future__ import annotations

import os
import sys
import types
from pathlib import Path

# Ensure required env vars exist before importing app modules
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-key-for-pytest-suite-only-32chars")

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

try:
    from google import genai as _genai  # noqa: F401
except ImportError:
    google_pkg = sys.modules.setdefault("google", types.ModuleType("google"))
    genai_mod = types.ModuleType("google.genai")
    genai_mod.types = types.SimpleNamespace(Part=object, GenerateContentConfig=object, Tool=object, GoogleSearch=object)
    google_pkg.genai = genai_mod
    sys.modules["google.genai"] = genai_mod

from app.services.emergency_triage import build_emergency_response, detect_emergency  # noqa: E402


def test_detect_english_emergencies():
    assert detect_emergency("severe chest pain radiating to left arm")[0][0] == "chest_pain"
    assert detect_emergency("I am having difficulty breathing right now")[0][0] == "breathing_difficulty"
    assert detect_emergency("my father fainted and passed out")[0][0] == "fainting"
    assert detect_emergency("heavy bleeding from wound")[0][0] == "heavy_bleeding"
    assert detect_emergency("face drooping and slurred speech")[0][0] == "stroke_signs"
    assert detect_emergency("I have suicidal thoughts and want to die")[0][0] == "suicidal_thoughts"


def test_detect_hinglish_emergencies():
    assert detect_emergency("seene mein dard ho raha hai")[0][0] == "chest_pain"
    assert detect_emergency("saans nahi aa rahi hai aur dum ghut raha hai")[0][0] == "breathing_difficulty"
    assert detect_emergency("wo behosh ho gaya")[0][0] == "fainting"
    assert detect_emergency("bahut khoon beh raha hai")[0][0] == "heavy_bleeding"
    assert detect_emergency("chehra tedha ho gaya aur ek taraf sunn hai")[0][0] == "stroke_signs"
    assert detect_emergency("mujhe khudkushi ke khayal aa rahe hain")[0][0] == "suicidal_thoughts"


def test_non_emergency_and_negation():
    assert detect_emergency("mild burning in stomach after spicy food") == []
    assert detect_emergency("cough with no chest pain and no difficulty breathing") == []


def test_emergency_response_structure():
    matches = detect_emergency("seene mein dard")
    resp = build_emergency_response("seene mein dard", matches)
    assert resp.pipeline == "Emergency Triage Guard (Pre-LLM)"
    assert resp.nlp_classification.intent == "emergency.urgent_care"
    assert resp.red_flags
    assert "112" in resp.markdown_summary
