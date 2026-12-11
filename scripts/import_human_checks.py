#!/usr/bin/env python3
"""Import an exported checked-entries CSV into persistent build data."""

from __future__ import annotations

import argparse
import csv
import json
from datetime import date
from pathlib import Path

from build_data import normalize_english


DEFAULT_INPUT = Path.home() / "Downloads/medterm-frontline-filtered-2.csv"
DEFAULT_CORPUS = Path("data/corpus.json")
DEFAULT_OUTPUT = Path("data/human_checks.json")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT)
    parser.add_argument("--corpus", type=Path, default=DEFAULT_CORPUS)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()

    with args.input.open(encoding="utf-8-sig", newline="") as stream:
        exported = [
            row
            for row in csv.DictReader(stream)
            if row.get("human_checked", "").strip().casefold() == "yes"
        ]
    corpus = json.loads(args.corpus.read_text(encoding="utf-8"))["entries"]
    corpus_by_key = {
        normalize_english(entry["source_text"]): entry for entry in corpus
    }

    checked_by_key: dict[str, dict[str, str]] = {}
    missing: list[str] = []
    for row in exported:
        key = normalize_english(row["source_text"])
        entry = corpus_by_key.get(key)
        if not entry:
            missing.append(row["source_text"])
            continue
        checked_by_key[key] = {
            "id": entry["id"],
            "source_text": entry["source_text"],
            "target_text": entry["target_text"],
            "category": entry["category"],
        }
    if missing:
        raise SystemExit(
            "Checked terms not found in corpus:\n" + "\n".join(sorted(missing))
        )

    payload = {
        "meta": {
            "imported": date.today().isoformat(),
            "source_file": args.input.name,
            "count": len(checked_by_key),
        },
        "checked_entries": sorted(
            checked_by_key.values(),
            key=lambda row: (
                row["category"],
                row["source_text"].casefold(),
            ),
        ),
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps(payload["meta"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
