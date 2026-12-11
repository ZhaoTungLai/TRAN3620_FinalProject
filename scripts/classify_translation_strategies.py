#!/usr/bin/env python3
"""Create a conservative translation-strategy audit from the term corpus.

The corpus records isolated English source terms and Chinese target forms. It
does not contain translation units, sentence context, or translator notes, so
this script distinguishes only what the visible pairs support. Entries without
clear oblique evidence remain a direct-translation candidate, while the
procedure is marked as literal-or-calque rather than guessed.
"""

from __future__ import annotations

import csv
import json
import re
from collections import Counter
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
CORPUS_PATH = ROOT / "data" / "corpus.json"
CSV_PATH = ROOT / "data" / "translation_strategy_audit.csv"
JSON_PATH = ROOT / "data" / "translation_strategy_audit.json"

SOURCE = (
    "Jeremy Munday, Sara Ramos Pinto, and Jacob Blakesley. 2022. "
    "Introducing Translation Studies: Theories and Applications. "
    "Routledge. EBSCOhost. 73-97."
)

# Curated codes for pairs where a procedure is visible enough to record.
# These remain provisional unless confidence is "high".
OVERRIDES = {
    "decompression sickness": {
        "strategy": "oblique",
        "procedure": "transposition",
        "secondary": "",
        "confidence": "medium",
        "evidence": "The process noun 'decompression' becomes the verbal element 減壓.",
    },
    "field block {anesthesia}": {
        "strategy": "oblique",
        "procedure": "modulation",
        "secondary": "transposition",
        "confidence": "high",
        "evidence": "The viewpoint shifts from 'field' to the regional scope 區域性.",
    },
    "tourniquet": {
        "strategy": "oblique",
        "procedure": "modulation",
        "secondary": "equivalence",
        "confidence": "medium",
        "evidence": "止血帶 describes the device's function rather than transferring the source form.",
    },
    "prosthesis": {
        "strategy": "oblique",
        "procedure": "equivalence",
        "secondary": "modulation",
        "confidence": "medium",
        "evidence": "假體 is a conventional whole-term medical equivalent.",
    },
    "shell wound": {
        "strategy": "oblique",
        "procedure": "modulation",
        "secondary": "adaptation",
        "confidence": "low",
        "evidence": "Shell becomes the broader explosive referent 炸彈; adaptation remains a candidate.",
    },
    "frostbite": {
        "strategy": "unresolved",
        "procedure": "unresolved",
        "secondary": "equivalence",
        "confidence": "low",
        "evidence": "凍瘡 commonly refers to chilblains; the target may not be a settled equivalent for frostbite.",
    },
    "typhoid fever": {
        "strategy": "unresolved",
        "procedure": "unresolved",
        "secondary": "amplification (4.1.2)",
        "confidence": "low",
        "evidence": "The target adds 飲食 ('diet'), so the visible pair exceeds the seven procedures in 4.1.1.",
    },
}


def normalized(value: str) -> str:
    return value.strip().casefold()


def has_retained_source_form(source: str, target: str) -> bool:
    """Return true when a Latin letter, figure, or acronym survives in Chinese."""
    if not re.search(r"[A-Za-z0-9]", target):
        return False

    source_tokens = re.findall(r"[A-Za-z0-9]+", source.casefold())
    target_text = target.casefold()
    return any(token in target_text for token in source_tokens)


def classify(entry: dict) -> dict:
    source = entry["source_text"]
    target = entry["target_text"]
    override = OVERRIDES.get(normalized(source))

    if override:
        strategy = override["strategy"]
        procedure = override["procedure"]
        secondary = override["secondary"]
        confidence = override["confidence"]
        evidence = override["evidence"]
    elif has_retained_source_form(source, target):
        strategy = "direct"
        procedure = "borrowing"
        secondary = ""
        confidence = "high"
        evidence = "A source-language name, acronym, letter, or figure is retained."
    else:
        strategy = "direct"
        procedure = "literal_or_calque"
        secondary = ""
        confidence = "low"
        evidence = (
            "No clear oblique marker is visible. Isolated term data cannot "
            "reliably distinguish literal translation from calque."
        )

    return {
        "source_text": source,
        "target_text": target,
        "category": entry["category"],
        "translation_form": entry["translation_form"],
        "strategy": strategy,
        "primary_procedure": procedure,
        "secondary_procedure": secondary,
        "confidence": confidence,
        "needs_human_review": "yes" if confidence != "high" else "no",
        "evidence": evidence,
    }


def main() -> None:
    payload = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))
    rows = [classify(entry) for entry in payload["entries"]]
    rows.sort(
        key=lambda row: (
            row["strategy"],
            row["primary_procedure"],
            row["source_text"].casefold(),
        )
    )

    fieldnames = [
        "source_text",
        "target_text",
        "category",
        "translation_form",
        "strategy",
        "primary_procedure",
        "secondary_procedure",
        "confidence",
        "needs_human_review",
        "evidence",
    ]
    with CSV_PATH.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)

    counts = {
        "strategy": dict(Counter(row["strategy"] for row in rows)),
        "primary_procedure": dict(
            Counter(row["primary_procedure"] for row in rows)
        ),
        "confidence": dict(Counter(row["confidence"] for row in rows)),
    }
    audit = {
        "source": SOURCE,
        "method": (
            "Provisional surface-form audit. A clear retained source form is "
            "coded as direct borrowing. Clear oblique pairs use curated "
            "procedure codes. Other entries remain direct candidates with "
            "literal-or-calque procedure unresolved because term-level data "
            "cannot reliably distinguish those procedures."
        ),
        "entry_count": len(rows),
        "counts": counts,
        "entries": rows,
    }
    JSON_PATH.write_text(
        json.dumps(audit, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(json.dumps({"entry_count": len(rows), "counts": counts}, indent=2))


if __name__ == "__main__":
    main()
