"""Lightweight language labeling for the deterministic local extraction demo."""

import re

MALAYALAM_SCRIPT = re.compile(r"[\u0D00-\u0D7F]")
LATIN_SCRIPT = re.compile(r"[A-Za-z]")
MANGLISH_HINTS = {
    "aduthu",
    "aduthulla",
    "aanu",
    "anu",
    "aayi",
    "alla",
    "undayi",
    "undu",
    "illa",
    "oru",
    "parikkettu",
    "parikkundu",
    "junctioninte",
    "roadil",
}


def detect_language(transcript: str) -> str:
    """Return a best-effort script/language label, not a translation claim."""
    if MALAYALAM_SCRIPT.search(transcript):
        return "Malayalam"

    tokens = set(re.findall(r"[a-z]+", transcript.lower()))
    if tokens & MANGLISH_HINTS or any(token.endswith("um") for token in tokens):
        return "Manglish"
    if LATIN_SCRIPT.search(transcript):
        return "English"
    return "UNKNOWN"
