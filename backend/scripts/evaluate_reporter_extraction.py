"""Evaluate deterministic reporter extraction against a labeled JSONL corpus.

Run from ``backend`` with ``python -m scripts.evaluate_reporter_extraction``.
The corpus is synthetic and measures only the listed extraction fields; it is
not a clinical, operational, or population-level accuracy claim.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from app.services.ai_extraction import extract_accident_information
from app.services.priority_service import classify_priority

CORPUS = Path(__file__).parents[1] / "data" / "evaluation" / "reporter_extraction_v1.jsonl"
FIELDS = ("location", "injury_reported", "road_blocked", "priority", "language", "uncertain_fields")


def load_cases(path: Path = CORPUS) -> list[dict[str, Any]]:
    with path.open(encoding="utf-8") as stream:
        cases = [json.loads(line) for line in stream if line.strip()]
    if not cases:
        raise ValueError("Evaluation corpus is empty")
    ids = [case["id"] for case in cases]
    if len(ids) != len(set(ids)):
        raise ValueError("Evaluation case IDs must be unique")
    return cases


def _prediction(transcript: str) -> dict[str, Any]:
    result = extract_accident_information(transcript)
    result["vehicles"] = sorted(result["vehicles"])
    result["uncertain_fields"] = sorted(result["uncertain_fields"])
    result["priority"] = classify_priority(
        transcript,
        injury_reported=bool(result["injury_reported"]),
        road_blocked=bool(result["road_blocked"]),
    ).value
    return result


def evaluate(cases: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    cases = cases if cases is not None else load_cases()
    correct = {field: 0 for field in (*FIELDS, "vehicles")}
    vehicle_tp = vehicle_fp = vehicle_fn = 0
    failures: list[dict[str, Any]] = []

    for case in cases:
        transcript = case["transcript"]
        expected = {**case["expected"], "language": case["language"]}
        predicted = _prediction(transcript)
        predicted_fields = {field: predicted.get(field) for field in (*FIELDS, "vehicles")}
        for field in FIELDS:
            if predicted_fields[field] == expected[field]:
                correct[field] += 1
        expected_vehicles = set(expected["vehicles"])
        predicted_vehicles = set(predicted["vehicles"])
        vehicle_tp += len(expected_vehicles & predicted_vehicles)
        vehicle_fp += len(predicted_vehicles - expected_vehicles)
        vehicle_fn += len(expected_vehicles - predicted_vehicles)
        if predicted_fields["vehicles"] == sorted(expected_vehicles):
            correct["vehicles"] += 1
        mismatches = {
            field: {"expected": expected[field], "predicted": predicted_fields[field]}
            for field in (*FIELDS, "vehicles")
            if predicted_fields[field] != (sorted(expected["vehicles"]) if field == "vehicles" else expected[field])
        }
        if mismatches:
            failures.append({"id": case["id"], "mismatches": mismatches})

    denominator = len(cases)
    precision = vehicle_tp / (vehicle_tp + vehicle_fp) if vehicle_tp + vehicle_fp else 0.0
    recall = vehicle_tp / (vehicle_tp + vehicle_fn) if vehicle_tp + vehicle_fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {
        "cases": denominator,
        "field_exact_match": {field: correct[field] / denominator for field in (*FIELDS, "vehicles")},
        "vehicle_micro": {"precision": precision, "recall": recall, "f1": f1},
        "failures": failures,
    }


if __name__ == "__main__":
    print(json.dumps(evaluate(), ensure_ascii=False, indent=2))
