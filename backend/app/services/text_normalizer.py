"""Conservative normalization for matching noisy transcripts; never changes the echoed text."""

import re

FILLER_PATTERN = re.compile(r"(?<![\w-])(?:uh|erm|hmm|um)(?![\w-])", re.IGNORECASE)
REPEATED_WORD_PATTERN = re.compile(r"\b(?P<word>[\w'-]+)(?:\s+(?P=word)\b)+", re.IGNORECASE)
NEGATION_WORDS = {"no", "not", "never", "illa"}

KNOWN_TRANSCRIPTION_VARIANTS = {
    "accidant": "accident",
    "accidnet": "accident",
    "acident": "accident",
    "accidentt": "accident",
    "injurd": "injured",
    "injuried": "injured",
    "injurry": "injury",
    "vechile": "vehicle",
    "vechicle": "vehicle",
    "vehical": "vehicle",
    "vheicle": "vehicle",
    "bloacked": "blocked",
    "bloked": "blocked",
    "blockd": "blocked",
    "blokced": "blocked",
    "unconsious": "unconscious",
}


def normalize_for_extraction(transcript: str) -> str:
    """Normalize common ASR noise for matching while leaving the source transcript intact."""
    text = FILLER_PATTERN.sub(" ", transcript)

    def collapse_repeat(match: re.Match[str]) -> str:
        word = match.group("word")
        # Repeated negation can change meaning; leave it for explicit uncertainty handling.
        return match.group(0) if word.casefold() in NEGATION_WORDS else word

    text = REPEATED_WORD_PATTERN.sub(collapse_repeat, text)

    for noisy, normalized in KNOWN_TRANSCRIPTION_VARIANTS.items():
        text = re.sub(rf"\b{noisy}\b", normalized, text, flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", text).strip()
