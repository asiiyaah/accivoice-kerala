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

    without_fillers = re.sub(r"(?<![\w-])(?:uh|erm|hmm|um)(?![\w-])", " ", transcript, flags=re.IGNORECASE)
    tokens = set(re.findall(r"[a-z]+", without_fillers.lower()))
    if tokens & MANGLISH_HINTS or re.search(r"\b(?:bike|car|bus|lorry|scooter|auto|cycle)-um\b", transcript, re.IGNORECASE):
        return "Manglish"
    if LATIN_SCRIPT.search(without_fillers):
        return "English"
    return "UNKNOWN"
