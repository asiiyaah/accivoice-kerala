"""Deterministic mock extraction; replace this module with a provider adapter later."""

from __future__ import annotations

import re

from app.services.language_service import detect_language
from app.services.text_normalizer import normalize_for_extraction

CORRECTION_MARKER = re.compile(r"\bCorrection\s+from\s+witness\s*:", re.IGNORECASE)

VEHICLE_PATTERNS: tuple[tuple[str, tuple[str, ...]], ...] = (
    # Malayalam nouns take attached case/conjunction suffixes (e.g. ബൈക്കും).
    ("bike", (r"\bmotorcycle\b", r"\bmotorbike\b", r"\bbike\b", "ബൈക്ക", "മോട്ടോർസൈക്കിൾ")),
    ("scooter", (r"\bscooter\b", "സ്കൂട്ടർ")),
    ("car", (r"\bcar\b", r"\bcars\b", "കാർ", "കാറ്", "കാറും")),
    ("bus", (r"\bbus\b", r"\bbuses\b", "ബസ്")),
    ("lorry", (r"\blorry\b", r"\btruck\b", "ലോറി", "ട്രക്ക്")),
    ("auto", (r"\bauto\b", r"\bautorickshaw\b", r"\brickshaw\b", "ഓട്ടോ")),
    ("bicycle", (r"\bbicycle\b", r"\bcycle\b", "സൈക്കിൾ")),
    ("pedestrian", (r"\bpedestrian\b", r"\bwalker\b", "നടന്നുപോകുന്നയാൾ")),
)

INJURY_NEGATIVE = (
    r"\b(?:nobody|no one|none)\b.{0,30}\b(?:injured|hurt|wounded)\b",
    r"\bnot\s+injured\b",
    r"\bno\s+injuries\b",
    r"\buninjured\b",
    "പരിക്കില്ല",
    "പരിക്കേറ്റിട്ടില്ല",
    "ആർക്കും പരിക്കേറ്റിട്ടില്ല",
    "ആർക്കും പരിക്കില്ല",
    "പരിക്കുകളില്ല",
    "മുറിവില്ല",
    "രക്തസ്രാവമില്ല",
    r"\b(?:injury|parikk|parikku)\s+illa\b",
    r"\b(?:injury|injuries|parikk|parikku)\s+onnum\s+illa\b",
)
INJURY_POSITIVE = (
    r"\binjur(?:y|ed|ies)\b",
    r"\bhurt\b",
    r"\bwound(?:ed)?\b",
    r"\bbleeding\b",
    "പരിക്കേറ്റ",
    "പരിക്ക്",
    "പരിക്കുണ്ട്",
    "പരിക്കുകൾ",
    "മുറിവ്",
    "മുറിവേറ്റ",
    "രക്തസ്രാവം",
    "രക്തം വരുന്നു",
    "പരിക്കു",
    "പരിക്കുകളോടെ",
    # A person's condition being described as serious after an accident indicates injury.
    "ഗുരുതരമാണ്",
    "ഗുരുതരാവസ്ഥ",
    r"\bparikk(?:ettu|undu|ett)\b",
    r"\b(?:injury|injuries)\s+undu\b",
)
ROAD_NEGATIVE = (
    r"\b(?:road|traffic)\s+(?:is\s+)?not\s+blocked\b",
    r"\broad\s+is\s+clear\b",
    r"\btraffic\s+is\s+moving\s+normally\b",
    "തടസ്സമില്ല",
    "ഗതാഗത തടസ്സമില്ല",
    r"\b(?:road\s+)?block\s+alla\b",
)
ROAD_POSITIVE = (
    r"\b(?:road\s+)?blocked\b",
    r"\broadblock\b",
    r"\bblock\s+(?:aayi|anu|aanu)\b",
    r"\broad\s+block\s+(?:aayi|anu|aanu)\b",
    "ഗതാഗത തടസ്സം",
    "തടസ്സമുണ്ട്",
    "റോഡ് ബ്ലോക്ക്",
    "തടസ്സപ്പെട്ടു",
)
CRITICAL_PATTERNS = (
    r"\bunconscious\b",
    r"\bnot breathing\b",
    r"\b(?:heavy|severe) bleeding\b",
    r"\btrapped\b",
    r"\bcritical condition\b",
    "ബോധമില്ല",
    "ശ്വാസമില്ല",
    "കുടുങ്ങി",
    "കനത്ത രക്തസ്രാവം",
    "കഠിനമായ രക്തസ്രാവം",
    "ശ്വാസം എടുക്കുന്നില്ല",
    "ബോധരഹിതനായി",
    "ബോധരഹിതയായി",
    r"\bbodhamilla\b",
    r"\bshwasam\s+illa\b",
    r"\bkudungi\b",
)


def _matches(text: str, patterns: tuple[str, ...]) -> bool:
    lowered = text.lower()
    return any(re.search(pattern, lowered) if pattern.startswith(r"\b") else pattern in lowered for pattern in patterns)


def _clean_place(value: str) -> str:
    value = value.strip(" \t,.-")
    value = re.split(r"\b(?:and|but|where|with|accident|oru)\b", value, maxsplit=1, flags=re.IGNORECASE)[0]
    return value.strip(" \t,.-") or ""


def _extract_location(text: str) -> str | None:
    # Common Kochi place names and their Malayalam spellings/transliterations.
    known_places = (
        ("Kakkanad", ("കാക്കനാട്",)),
        ("Edappally", ("ഇടപ്പള്ളി",)),
        ("Vyttila", ("വൈറ്റില", "വൈറ്റിലയിൽ")),
        ("Thevara", ("തേവര",)),
        ("Aluva", ("ആലുവ",)),
        ("Kalamassery", ("കളമശ്ശേരി", "കളമശ്ശേരിയിൽ")),
        ("Palarivattom", ("പാലാരിവട്ടം",)),
        ("Kaloor", ("കലൂർ",)),
    )
    for canonical, malayalam_aliases in known_places:
        english_pattern = rf"(?<![A-Za-z]){re.escape(canonical)}(?:\s+(?P<landmark>junction|signal))?(?:[- ]?(?:il|ile|inte|inu|ilaanu|anu))?(?![A-Za-z])"
        match = re.search(english_pattern, text, re.IGNORECASE)
        if match:
            landmark = match.group("landmark")
            return f"{canonical} {landmark.title()}" if landmark else canonical
        for alias in malayalam_aliases:
            match = re.search(
                rf"{re.escape(alias)}\s*(?P<near>ജംഗ്ഷനടുത്ത്|ജംഗ്ഷനിൽ|ജംഗ്ഷനില്|ജംഗ്ഷൻ|സിഗ്നലിൽ|സിഗ്നലില്|സിഗ്നൽ)?",
                text,
            )
            if match:
                landmark = match.group("near")
                suffix = " ജംഗ്ഷൻ" if landmark and landmark.startswith("ജംഗ്ഷ") else " സിഗ്നൽ" if landmark and landmark.startswith("സിഗ്നല") else ""
                return f"{alias}{suffix}"

    # Manglish: Kakkanad junctioninte aduthu -> Kakkanad Junction.
    match = re.search(r"(?P<place>[A-Za-z][A-Za-z0-9' -]{0,60}?)\s+(?:junction|signal)(?:il|inte)?\s*(?:aduthu)?\b", text, re.IGNORECASE)
    if match:
        place = _clean_place(match.group("place"))
        landmark = "Signal" if re.search(r"signal", match.group(0), re.IGNORECASE) else "Junction"
        return f"{place} {landmark}" if place else None

    # Malayalam: കാഞ്ഞാട് ജംഗ്ഷന്റെ അടുത്ത് -> കാഞ്ഞാട് ജംഗ്ഷൻ.
    match = re.search(
        r"(?P<place>[\u0D00-\u0D7F]+)\s+ജംഗ്ഷന്റെ\s+അടുത്ത്\b",
        text,
    )
    if match:
        place = _clean_place(match.group("place"))
        return f"{place} ജംഗ്ഷൻ" if place else None

    # Malayalam: കാക്കനാട് ജംഗ്ഷനടുത്ത് / എറണാകുളത്തിന് സമീപം.
    match = re.search(r"(?P<place>[\u0D00-\u0D7F][\u0D00-\u0D7F\s]{0,60}?)\s*(?P<near>ജംഗ്ഷനടുത്ത്|ജംഗ്ഷനിൽ|ജംഗ്ഷനില്|ജംഗ്ഷന് സമീപം|സിഗ്നലിൽ|സിഗ്നലില്|അടുത്ത്|സമീപം)", text)
    if match:
        place = _clean_place(match.group("place"))
        suffix = " ജംഗ്ഷൻ" if "ജംഗ്ഷനടുത്ത്" in match.group("near") or "ജംഗ്ഷന് സമീപം" in match.group("near") else ""
        return f"{place}{suffix}".strip() or None

    # English and general place phrases. Keep only the explicitly stated place phrase.
    match = re.search(r"\b(?:near|at|in)\s+(?P<place>[^.!?;\n,]+)", text, re.IGNORECASE)
    if match:
        place = _clean_place(match.group("place"))
        if place:
            return place
    return None


def _location_is_incomplete(text: str, location: str | None) -> bool:
    if location is None:
        return False
    if re.fullmatch(r"(?:the |a |an )?(?:junction|scene|roadside|area|place|nearby)", location, re.IGNORECASE):
        return True
    return bool(
        re.search(
            r"\b(?:near|at)\s+(?:the\s+|a\s+)?(?:junction|scene|roadside)(?:[.!?;,\n]|$)",
            text,
            re.IGNORECASE,
        )
    )


def _extract_vehicles(text: str) -> list[str]:
    found: list[str] = []
    lowered = text.lower()
    for normalized, patterns in VEHICLE_PATTERNS:
        if any(re.search(pattern, lowered) if pattern.startswith(r"\b") else pattern in lowered for pattern in patterns):
            found.append(normalized)
    return found


def _corrected_phrase(text: str) -> tuple[str, str] | None:
    match = re.search(r"\b(?:i\s+)?said\s+(.+?)\s*,?\s+not\s+(.+?)(?:[.!?]|$)", text, re.IGNORECASE)
    if not match:
        return None
    return _clean_place(match.group(1)), _clean_place(match.group(2))


def _is_uncertain(text: str, field: str) -> bool:
    if field == "vehicles":
        return bool(re.search(r"\b(?:not sure|unsure|uncertain)\b.{0,60}\b(?:vehicle|involved|what)\b", text, re.IGNORECASE))
    if field == "location":
        return bool(
            re.search(r"\b(?:not sure|unsure|uncertain|unclear)\b.{0,50}\b(?:where|location|place)\b", text, re.IGNORECASE)
            or re.search(r"\b(?:near|at)\s+(?:the\s+|a\s+)?(?:junction|scene|roadside)(?:[.!?;,\n]|$)", text, re.IGNORECASE)
        )
    if field == "injury_reported":
        uncertainty = r"\b(?:may|might|maybe|possibly|could be|not sure|unsure|uncertain)\b"
        injury = r"\b(?:injur\w*|hurt|wound\w*|bleed\w*)\b"
        return bool(
            re.search(rf"{uncertainty}.{{0,70}}{injury}", text, re.IGNORECASE)
            or re.search(rf"{injury}.{{0,70}}{uncertainty}", text, re.IGNORECASE)
            or re.search(rf"{injury}[^.!\n]{{0,40}}\?", text, re.IGNORECASE)
            or re.search(r"(?:പരിക്കുണ്ടോ|പരിക്കേറ്റിട്ടുണ്ടോ|injury\s+undo)\s*\?*", text, re.IGNORECASE)
        )
    if field == "road_blocked":
        uncertainty = r"\b(?:may|might|maybe|possibly|could be|not sure|unsure|uncertain)\b"
        blockage = r"\b(?:road|traffic|block\w*|obstruction)\b"
        return bool(
            re.search(rf"{uncertainty}.{{0,70}}{blockage}", text, re.IGNORECASE)
            or re.search(rf"{blockage}.{{0,70}}{uncertainty}", text, re.IGNORECASE)
            or re.search(rf"{blockage}[^.!\n]{{0,40}}\?", text, re.IGNORECASE)
            or re.search(r"(?:തടസ്സമുണ്ടോ|ഗതാഗത തടസ്സമുണ്ടോ|block\s+aano)\s*\?*", text, re.IGNORECASE)
        )
    return False


def extract_accident_information(transcript: str) -> dict[str, object]:
    """Extract known fields using transparent rules; this is not an AI provider call."""
    sections = CORRECTION_MARKER.split(transcript)
    original = normalize_for_extraction(sections[0])
    corrections = [normalize_for_extraction(section) for section in sections[1:]]
    location = _extract_location(original)
    vehicles = _extract_vehicles(original)
    injury_reported = False if _matches(original, INJURY_NEGATIVE) else _matches(original, INJURY_POSITIVE)
    injury_mentioned = _matches(original, INJURY_NEGATIVE) or _matches(original, INJURY_POSITIVE)
    road_blocked = False if _matches(original, ROAD_NEGATIVE) else _matches(original, ROAD_POSITIVE)
    road_mentioned = _matches(original, ROAD_NEGATIVE) or _matches(original, ROAD_POSITIVE)
    uncertain_fields = {field for field in ("location", "vehicles", "injury_reported", "road_blocked") if _is_uncertain(original, field)}
    if _location_is_incomplete(original, location):
        uncertain_fields.add("location")
    if "location" in uncertain_fields:
        location = None
    if "vehicles" in uncertain_fields:
        vehicles = []
    if "injury_reported" in uncertain_fields:
        injury_reported, injury_mentioned = False, False
    if "road_blocked" in uncertain_fields:
        road_blocked, road_mentioned = False, False

    for correction in corrections:
        replacement = _corrected_phrase(correction)
        corrected_vehicle_override = False
        corrected_location_override = False
        if replacement:
            corrected, rejected = replacement
            corrected_vehicles = _extract_vehicles(corrected)
            rejected_vehicles = _extract_vehicles(rejected)
            if corrected_vehicles or rejected_vehicles:
                vehicles = corrected_vehicles
                corrected_vehicle_override = True
                uncertain_fields.discard("vehicles")
            elif _matches(corrected, INJURY_NEGATIVE + INJURY_POSITIVE) or _matches(rejected, INJURY_NEGATIVE + INJURY_POSITIVE):
                injury_reported = _matches(corrected, INJURY_POSITIVE) and not _matches(corrected, INJURY_NEGATIVE)
                injury_mentioned = True
                uncertain_fields.discard("injury_reported")
            elif _matches(corrected, ROAD_NEGATIVE + ROAD_POSITIVE) or _matches(rejected, ROAD_NEGATIVE + ROAD_POSITIVE):
                road_blocked = _matches(corrected, ROAD_POSITIVE) and not _matches(corrected, ROAD_NEGATIVE)
                road_mentioned = True
                uncertain_fields.discard("road_blocked")
            else:
                location = corrected or None
                uncertain_fields.discard("location")
                corrected_location_override = True

        correction_location = None if corrected_location_override else _extract_location(correction)
        if correction_location:
            location = correction_location
            uncertain_fields.discard("location")
        correction_vehicles = _extract_vehicles(correction)
        if correction_vehicles and not corrected_vehicle_override:
            vehicles = correction_vehicles
            uncertain_fields.discard("vehicles")
        if _matches(correction, INJURY_NEGATIVE):
            injury_reported, injury_mentioned = False, True
            uncertain_fields.discard("injury_reported")
        elif _matches(correction, INJURY_POSITIVE):
            injury_reported, injury_mentioned = True, True
            uncertain_fields.discard("injury_reported")
        if _matches(correction, ROAD_NEGATIVE):
            road_blocked, road_mentioned = False, True
            uncertain_fields.discard("road_blocked")
        elif _matches(correction, ROAD_POSITIVE):
            road_blocked, road_mentioned = True, True
            uncertain_fields.discard("road_blocked")

    if "location" in uncertain_fields:
        location = None
    if "vehicles" in uncertain_fields:
        vehicles = []

    missing_fields: list[str] = []
    if location is None:
        missing_fields.append("location")
    if not vehicles:
        missing_fields.append("vehicles")
    if not injury_mentioned:
        missing_fields.append("injury_reported")
    if not road_mentioned:
        missing_fields.append("road_blocked")

    return {
        "location": location,
        "vehicles": vehicles,
        "injury_reported": injury_reported,
        "road_blocked": road_blocked,
        "language": detect_language(transcript),
        "missing_fields": missing_fields,
        "uncertain_fields": sorted(uncertain_fields),
    }


def is_critical_report(transcript: str) -> bool:
    """Recognize only explicit immediate danger language for CRITICAL priority."""
    normalized = normalize_for_extraction(transcript)
    normalized = re.sub(
        r"\b(?:not\s+(?:unconscious|trapped|in\s+critical\s+condition)|no\s+(?:heavy|severe)\s+bleeding)\b",
        " ",
        normalized,
        flags=re.IGNORECASE,
    )
    return _matches(normalized, CRITICAL_PATTERNS)
