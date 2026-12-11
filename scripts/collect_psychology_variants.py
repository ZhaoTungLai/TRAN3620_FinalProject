#!/usr/bin/env python3
"""Collect psychology terminology translations that match existing corpus entries.

The generated JSON is consumed by build_data.py as variant-only evidence. It
never creates new website entries; unmatched ODS rows are ignored.
"""

from __future__ import annotations

import argparse
import json
import re
from collections import defaultdict
from datetime import date
from pathlib import Path

from build_data import normalize_english, read_cross_strait_ods, read_ods


DEFAULT_PSYCHOLOGY_DIR = Path.home() / "Downloads/心理學名詞壓縮檔"
DEFAULT_CROSS_STRAIT = Path(
    Path.home() / "Downloads/心理學名詞-兩岸心理學名詞壓縮檔_0.ods"
)
DEFAULT_CORPUS = Path("data/corpus.json")
DEFAULT_OUTPUT = Path("data/additional_translations.json")


def split_forms(value: str) -> list[str]:
    return [
        re.sub(r"\s+", " ", form).strip()
        for form in re.split(r"[、；;，,]", value)
        if form.strip()
    ]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--psychology-input",
        action="append",
        type=Path,
        help="Five-column psychology ODS file or directory; repeat to combine sources.",
    )
    parser.add_argument(
        "--cross-strait",
        type=Path,
        default=DEFAULT_CROSS_STRAIT,
    )
    parser.add_argument("--corpus", type=Path, default=DEFAULT_CORPUS)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()

    inputs = args.psychology_input or [DEFAULT_PSYCHOLOGY_DIR]
    files: list[Path] = []
    for input_path in inputs:
        if input_path.is_dir():
            files.extend(sorted(input_path.glob("*.ods")))
        elif input_path.suffix.casefold() == ".ods":
            files.append(input_path)
    files = sorted({path.resolve() for path in files})
    if not files:
        raise SystemExit("No psychology ODS files found.")

    entries = json.loads(args.corpus.read_text(encoding="utf-8")).get(
        "entries", []
    )
    existing_keys = {normalize_english(entry["source_text"]) for entry in entries}
    existing_by_key = {
        normalize_english(entry["source_text"]): entry for entry in entries
    }

    source_records = [
        record for path in files for record in read_ods(path)
    ]
    cross_records = (
        read_cross_strait_ods(args.cross_strait)
        if args.cross_strait.exists()
        else []
    )

    matched: dict[str, dict[str, list[dict[str, str]]]] = defaultdict(
        lambda: {"source_records": [], "cross_strait_records": []}
    )
    seen_source_records: set[tuple[str, str, str, str]] = set()
    for record in source_records:
        key = normalize_english(record["source_text"])
        if key not in existing_keys:
            continue
        for form in split_forms(record["target_text"]):
            identity = (
                record["source_file"],
                record["source_id"],
                record["source_row"],
                form,
            )
            if identity in seen_source_records:
                continue
            seen_source_records.add(identity)
            matched[key]["source_records"].append(
                {**record, "target_text": form}
            )

    for record in cross_records:
        key = normalize_english(record["source_text"])
        if key in existing_keys:
            matched[key]["cross_strait_records"].append(record)

    payload_entries = []
    for key in sorted(
        matched,
        key=lambda item: existing_by_key[item]["source_text"].casefold(),
    ):
        entry = existing_by_key[key]
        payload_entries.append(
            {
                "source_text": entry["source_text"],
                "source_records": matched[key]["source_records"],
                "cross_strait_records": matched[key]["cross_strait_records"],
            }
        )

    payload = {
        "meta": {
            "generated": date.today().isoformat(),
            "scope": "Translation variants matched to existing corpus entries only",
            "matching": "Exact normalized English source term",
            "source_rows": len(source_records) + len(cross_records),
            "psychology_source_rows": len(source_records),
            "cross_strait_source_rows": len(cross_records),
            "matched_entries": len(payload_entries),
            "source_files": [
                *[path.name for path in files],
                *([args.cross_strait.name] if cross_records else []),
            ],
        },
        "entries": payload_entries,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps(payload["meta"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
