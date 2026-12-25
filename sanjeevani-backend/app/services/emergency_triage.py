from __future__ import annotations

import re

from app.schemas.all import (
    AyurvedicSymptomResponse,
    DoshaWeight,
    NlpClassificationOut,
    ParallelBranchStats,
)

_NEGATION_PREFIX = r"(?:\bno\b|\bnot\b|\bwithout\b|\bnever\b|\bnahi\b|\bnahin\b)\s+(?:\w+\s+){0,2}"

_EMERGENCY_RULES: list[tuple[str, str, tuple[str, ...]]] = [
    (
        "chest_pain",
        "Chest pain or suspected cardiac emergency",
        (
            "chest pain",
            "chest tightness",
            "crushing chest",
            "pain radiating to arm",
            "pain in left arm",
            "seene mein dard",
            "seene me dard",
            "chhati mein dard",
            "dil mein dard",
            "seene mein bhariapan",
        ),
    ),
    (
        "breathing_difficulty",
        "Severe difficulty breathing",
        (
            "difficulty breathing",
            "trouble breathing",
            "cannot breathe",
            "can't breathe",
            "unable to breathe",
            "shortness of breath",
            "gasping for air",
            "saans nahi aa rahi",
            "saans lene mein takleef",
            "saans lene me dikkat",
            "saans ruk rahi",
            "dum ghut raha",
        ),
    ),
    (
        "fainting",
        "Fainting or loss of consciousness",
        (
            "fainting",
            "fainted",
            "passed out",
            "unconscious",
            "loss of consciousness",
            "behosh",
            "behoshi",
            "chakkar aakar gir",
        ),
    ),
    (
        "heavy_bleeding",
        "Heavy or uncontrolled bleeding",
        (
            "heavy bleeding",
            "severe bleeding",
            "uncontrolled bleeding",
            "vomiting blood",
            "coughing up blood",
            "khoon beh raha",
            "bahut khoon",
            "khoon ki ulti",
            "khansi mein khoon",
        ),
    ),
    (
        "stroke_signs",
        "Possible stroke warning signs",
        (
            "stroke",
            "face drooping",
            "facial droop",
            "arm weakness",
            "slurred speech",
            "sudden numbness",
            "chehra tedha",
            "bolne mein ladkhadahat",
            "ek taraf sunn",
            "lakwa",
        ),
    ),
    (
        "suicidal_thoughts",
        "Suicidal thoughts or self-harm crisis",
        (
            "suicidal",
            "suicide",
            "kill myself",
            "end my life",
            "want to die",
            "self harm",
            "self-harm",
            "hurt myself",
            "khudkushi",
            "aatmahatya",
            "marne ka mann",
            "zindagi khatam",
            "jaan dena",
        ),
    ),
]


def detect_emergency(query: str) -> list[tuple[str, str]]:
    """Return list of (code, label) for non-negated emergency indicators in query."""
    q_lower = re.sub(r"\s+", " ", query.lower()).strip()
    if not q_lower:
        return []

    matched: list[tuple[str, str]] = []
    for code, label, phrases in _EMERGENCY_RULES:
        for phrase in phrases:
            pattern = rf"(?<!\w){re.escape(phrase)}(?!\w)"
            m = re.search(pattern, q_lower)
            if not m:
                continue
            prefix = q_lower[max(0, m.start() - 30) : m.start()]
            if re.search(_NEGATION_PREFIX + "$", prefix):
                continue
            matched.append((code, label))
            break
    return matched


def build_emergency_response(query: str, matches: list[tuple[str, str]]) -> AyurvedicSymptomResponse:
    labels = [label for _, label in matches]
    codes = {code for code, _ in matches}
    is_crisis = "suicidal_thoughts" in codes

    red_flags = [
        f"Urgent symptom detected: {label}." for label in labels
    ]
    red_flags.append("Seek urgent medical help immediately: call emergency services (112 / 108 in India, or your local emergency number) or go to the nearest emergency room.")
    if is_crisis:
        red_flags.append(
            "Mental health crisis support (India): Tele-MANAS 14416 / 1800-891-4416 (24x7 free), or KIRAN 1800-599-0019."
        )

    lines = [
        "### URGENT MEDICAL ATTENTION REQUIRED",
        "",
        "Your message describes symptoms that may indicate a medical or mental health emergency:",
        *[f"- **{label}**" for label in labels],
        "",
        "**Please seek urgent help immediately:**",
        "- Call **112** or **108** (India emergency ambulance) or your local emergency number, or go to the nearest hospital emergency department right away.",
        "- Do not delay care or rely on home remedies for these symptoms.",
    ]
    if is_crisis:
        lines.extend([
            "- If you are having thoughts of self-harm or suicide, please reach out immediately to **Tele-MANAS (`14416` or `1800-891-4416`)** or **KIRAN (`1800-599-0019`)** — free, confidential 24x7 support.",
        ])

    return AyurvedicSymptomResponse(
        pipeline="Emergency Triage Guard (Pre-LLM)",
        query=query,
        nlp_classification=NlpClassificationOut(
            intent="emergency.urgent_care",
            confidence=1.0,
            top_candidates=[],
            model_loaded=True,
        ),
        parallel_branches=ParallelBranchStats(
            csv_branch_count=0,
            json_branch_count=0,
            execution_ms=0,
        ),
        matched_conditions=[],
        matched_formulations=[],
        matched_symptom_clusters=[],
        matched_plants=[],
        dosha_profile=[
            DoshaWeight(dosha="Vata", weight=0),
            DoshaWeight(dosha="Pitta", weight=0),
            DoshaWeight(dosha="Kapha", weight=0),
        ],
        red_flags=red_flags,
        markdown_summary="\n".join(lines),
    )
