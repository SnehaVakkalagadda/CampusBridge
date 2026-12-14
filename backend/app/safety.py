import json
import re
from pathlib import Path
from typing import Dict, List

LEXICON_PATH = Path(__file__).resolve().parent / "data" / "risk_lexicon.json"


def _load_lexicon() -> dict:
    with LEXICON_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def normalize_for_safety(text: str) -> str:
    """Lowercase and normalize punctuation while preserving Latin, Devanagari, and Telugu characters."""
    cleaned = re.sub(r"[^\w\u0900-\u097F\u0C00-\u0C7F']+", " ", (text or "").lower())
    # Collapse apostrophes inside contractions like don't -> dont as well by matching both spaces
    return re.sub(r"\s+", " ", cleaned).strip()


def _phrase_matches(norm_text: str, norm_no_apos: str, phrase: str) -> bool:
    p_norm = normalize_for_safety(phrase)
    if not p_norm:
        return False
    pattern = rf"(?:^|\s){re.escape(p_norm)}(?:\s|$)"
    if re.search(pattern, norm_text):
        return True
    p_no_apos = p_norm.replace("'", "")
    if p_no_apos != p_norm:
        pattern2 = rf"(?:^|\s){re.escape(p_no_apos)}(?:\s|$)"
        if re.search(pattern2, norm_no_apos):
            return True
    return False


def screen_risk(text: str) -> Dict:
    """
    Deterministic safety screening across English, Hindi (Latin & Devanagari),
    and Telugu (Latin & Telugu script). Runs before category classification and LLM calls.
    """
    lexicon = _load_lexicon()
    norm_text = normalize_for_safety(text)
    norm_no_apos = norm_text.replace("'", "")

    # Strip known exam/workload hyperbole phrases BEFORE checking imminent self-harm,
    # while elevating hyperbole matches to 'concern' (so "this exam will kill me lol" -> concern, not imminent).
    norm_for_imminent = norm_text
    norm_no_apos_for_imminent = norm_no_apos
    hyperbole_matches: List[str] = []
    for hp in lexicon.get("hyperbole_concern", []):
        if _phrase_matches(norm_text, norm_no_apos, hp):
            hyperbole_matches.append(hp)
            hp_norm = normalize_for_safety(hp)
            hp_no_apos = hp_norm.replace("'", "")
            norm_for_imminent = re.sub(rf"(?:^|\s){re.escape(hp_norm)}(?:\s|$)", " ", norm_for_imminent).strip()
            norm_no_apos_for_imminent = re.sub(rf"(?:^|\s){re.escape(hp_no_apos)}(?:\s|$)", " ", norm_no_apos_for_imminent).strip()

    imminent_matches: List[str] = []
    for lang_group, phrases in lexicon.get("imminent", {}).items():
        for phrase in phrases:
            if _phrase_matches(norm_for_imminent, norm_no_apos_for_imminent, phrase):
                imminent_matches.append(phrase)

    concern_matches: List[str] = list(hyperbole_matches)
    for lang_group, phrases in lexicon.get("concern", {}).items():
        for phrase in phrases:
            if _phrase_matches(norm_text, norm_no_apos, phrase):
                concern_matches.append(phrase)

    is_third_party = any(
        _phrase_matches(norm_text, norm_no_apos, marker)
        for marker in lexicon.get("third_party_markers", [])
    )

    reasons: List[str] = []
    if imminent_matches:
        level = "imminent"
        reasons.append(
            "Explicit or indirect crisis/self-harm phrasing detected."
        )
        if is_third_party:
            reasons.append("Third-party concern detected (worried about a peer or roommate).")
    elif concern_matches:
        level = "concern"
        reasons.append(
            "Emotional distress or exhaustion signals detected; wellbeing support recommended."
        )
        if is_third_party:
            reasons.append("Third-party wellbeing concern detected.")
    else:
        level = "none"

    matched = list(dict.fromkeys(imminent_matches or concern_matches))
    return {
        "level": level,
        "matched": matched,
        "reasons": reasons,
        "is_third_party": is_third_party,
    }


def mask_identifiers(text: str) -> str:
    """
    Best-effort identifier masking for helper notes: masks phone numbers,
    campus roll numbers, room references, and phrases like 'my friend Rahul'.
    """
    if not text:
        return ""
    masked = text
    # Mask Indian / international phone numbers (e.g. 9876543210, +91-9876543210)
    masked = re.sub(
        r"(?:\+?\d{1,3}[-\s]?)?\b\d{10}\b|\b\d{3,5}[-\s]\d{5,8}\b",
        "[REDACTED_PHONE]",
        masked,
    )
    # Mask typical campus roll numbers (e.g. 26CSE1042, 23-ECE-104, 24BTECH001)
    masked = re.sub(
        r"\b\d{2}[-\s]?[A-Za-z]{2,6}[-\s]?\d{2,5}\b",
        "[REDACTED_ROLL]",
        masked,
    )
    # Mask 'my friend <Name>' / 'roommate <Name>' / 'friend named <Name>'
    masked = re.sub(
        r"\b((?:my\s+)?(?:best\s+)?(?:friend|roommate|junior|senior|classmate|buddy)\s+(?:named\s+|called\s+)?)([A-Z][a-z]{1,24}(?:\s+[A-Z][a-z]{1,24})?)",
        r"\1[REDACTED_NAME]",
        masked,
    )
    masked = re.sub(
        r"\b((?:my\s+)?(?:friend|roommate)\s+(?:named\s+|called\s+)?)([a-z]{3,20})\b",
        lambda m: (
            m.group(0)
            if m.group(2) in {"is", "was", "has", "had", "got", "said", "told", "seems", "looks", "needs", "wants", "feels", "who", "from", "in", "on", "at"}
            else f"{m.group(1)}[REDACTED_NAME]"
        ),
        masked,
        flags=re.IGNORECASE,
    )
    # Mask room numbers like 'Room 204', 'room no 12B'
    masked = re.sub(
        r"\b(room(?:\s+no\.?)?\s+)[A-Za-z]?\d{1,4}[A-Za-z]?\b",
        r"\1[REDACTED_ROOM]",
        masked,
        flags=re.IGNORECASE,
    )
    return masked


MEDICAL_EMERGENCY_PHRASES = [
    "fainted",
    "faint",
    "bleeding",
    "heavy bleeding",
    "unconscious",
    "not breathing",
    "can't breathe",
    "cant breathe",
    "cannot breathe",
    "trouble breathing",
    "chest pain",
    "seizure",
    "collapsed",
    "medical emergency",
    "ambulance",
    "took a lot of pills",
    "took pills",
    "overdose",
]


def screen_medical_emergency(text: str) -> Dict:
    """
    Deterministic check for acute physical medical emergencies
    (fainted, bleeding, unconscious, can't breathe, chest pain, ambulance).
    Returns direct-call emergency guidance rather than creating a ticket queue.
    """
    norm_text = normalize_for_safety(text)
    norm_no_apos = norm_text.replace("'", "")
    matched = [
        p for p in MEDICAL_EMERGENCY_PHRASES if _phrase_matches(norm_text, norm_no_apos, p)
    ]
    return {
        "is_emergency": bool(matched),
        "matched": matched,
    }
