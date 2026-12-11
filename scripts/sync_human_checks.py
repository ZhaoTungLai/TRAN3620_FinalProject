#!/usr/bin/env python3
"""Apply the reviewed human-check list to all public corpus outputs."""

from __future__ import annotations

import csv
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
CHECKS_PATH = ROOT / "data/human_checks.json"
CORPUS_PATH = ROOT / "data/corpus.json"
JS_PATH = ROOT / "data/corpus-data.js"
CSV_PATH = ROOT / "data/corpus.csv"


def normalize_english(value: str) -> str:
    return " ".join(value.casefold().split())


def main() -> None:
    checks = json.loads(CHECKS_PATH.read_text(encoding="utf-8"))
    checked_terms = {
        normalize_english(entry["source_text"])
        for entry in checks["checked_entries"]
    }
    expected_ids = {entry["id"] for entry in checks["checked_entries"]}

    payload = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))
    found_ids = set()
    for entry in payload["entries"]:
        checked = normalize_english(entry["source_text"]) in checked_terms
        entry["human_checked"] = "yes" if checked else "no"
        if checked:
            found_ids.add(entry["id"])

    if found_ids != expected_ids:
        raise ValueError(
            "Human-check IDs do not match the corpus: "
            f"expected {sorted(expected_ids)}, found {sorted(found_ids)}"
        )

    checked_count = sum(
        entry["human_checked"] == "yes" for entry in payload["entries"]
    )
    payload["meta"]["human_checked_entries"] = checked_count

    CORPUS_PATH.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    JS_PATH.write_text(
        "window.MEDTERM_CORPUS = "
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace(
            "<", "\\u003c"
        )
        + ";\n",
        encoding="utf-8",
    )

    fields = list(payload["entries"][0])
    with CSV_PATH.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields)
        writer.writeheader()
        writer.writerows(
            {
                **entry,
                "regional": (
                    json.dumps(entry["regional"], ensure_ascii=False)
                    if entry.get("regional")
                    else ""
                ),
                "source_variants": json.dumps(
                    entry.get("source_variants", []),
                    ensure_ascii=False,
                ),
            }
            for entry in payload["entries"]
        )

    print(
        json.dumps(
            {
                "checked_entries": checked_count,
                "checked_ids": sorted(found_ids),
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
