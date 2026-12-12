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

    imminent_matches: List[str] = []
    for lang_group, phrases in lexicon.get("imminent", {}).items():
        for phrase in phrases:
            if _phrase_matches(norm_text, norm_no_apos, phrase):
                imminent_matches.append(phrase)

    concern_matches: List[str] = []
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
