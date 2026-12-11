#!/usr/bin/env python3
"""Fetch public eSaurus entries and extract their regional terminology labels.

The script reads the WordPress REST API exposed by esaurus.org, extracts the
Traditional Chinese variant and the explicitly attached Mainland China,
Hong Kong, or Taiwan provenance, and writes a compact local evidence file.
"""

from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.request
from datetime import date
from html import unescape
from pathlib import Path

from lxml import html


API = "https://esaurus.org/wp-json/wp/v2/posts"
PER_PAGE = 100
OUTPUT = Path("data/regional_variants.json")
UA = "MedTerm-Frontline/1.0 (course terminology research)"


def clean(text: str) -> str:
    return re.sub(r"\s+", " ", unescape(text or "").replace("\xa0", " ")).strip()


def fetch_json(url: str, attempts: int = 3) -> tuple[list[dict], int]:
    request = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                data = json.loads(response.read().decode("utf-8"))
                return data, int(response.headers.get("X-WP-TotalPages", "1"))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            if attempt == attempts:
                raise
            time.sleep(attempt)
    return [], 1


def text_before_bracket(element) -> str:
    text = clean(element.text_content())
    return clean(text.split("[", 1)[0])


def region_role(text: str) -> tuple[str, str] | None:
    lowered = text.casefold()
    if "standardized term" in lowered:
        role = "standardized"
    elif "widespread usage" in lowered:
        role = "widespread"
    else:
        return None

    if "china national committee" in lowered or "mainland china medical literature" in lowered:
        return "mainland", role
    if "hong kong" in lowered:
        return "hong_kong", role
    if (
        "taiwan" in lowered
        or "republic of china" in lowered
        or "national academy for educational research" in lowered
    ):
        return "taiwan", role
    return None


def parse_post(post: dict) -> dict | None:
    content = html.fromstring(post["content"]["rendered"])

    heading_button = content.xpath("(.//h2//button[@data-rvtts-text])[1]")
    if not heading_button:
        return None
    english = clean(heading_button[0].get("data-rvtts-text"))

    variants: list[dict] = []
    for variant_heading in content.xpath(".//h3"):
        button = variant_heading.xpath(".//button[@data-rvtts-text]")
        if not button:
            continue
        block = variant_heading.getparent()
        simplified = clean(button[0].get("data-rvtts-text"))
        traditional = ""
        for subheading in block.xpath(".//h4"):
            if "Traditional Chinese" in subheading.text_content():
                traditional = text_before_bracket(subheading)
                break
        if not traditional:
            traditional = simplified

        regions: dict[str, str] = {}
        for paragraph in block.xpath(".//p"):
            parsed = region_role(clean(paragraph.text_content()))
            if parsed:
                region, role = parsed
                if region not in regions or role == "standardized":
                    regions[region] = role

        variants.append(
            {
                "zh_hant": traditional,
                "zh_hans": simplified,
                "regions": regions,
            }
        )

    deduped: dict[str, dict] = {}
    for variant in variants:
        key = re.sub(r"\s+", "", variant["zh_hant"])
        if not key:
            continue
        existing = deduped.get(key)
        if existing:
            existing["regions"].update(variant["regions"])
        else:
            deduped[key] = variant

    variants = sorted(
        deduped.values(),
        key=lambda row: (
            -sum(role == "standardized" for role in row["regions"].values()),
            -len(row["regions"]),
            row["zh_hant"],
        ),
    )
    if not variants:
        return None

    by_region: dict[str, list[dict]] = {
        "mainland": [],
        "hong_kong": [],
        "taiwan": [],
    }
    for variant in variants:
        for region, role in variant["regions"].items():
            by_region[region].append(
                {
                    "zh_hant": variant["zh_hant"],
                    "zh_hans": variant["zh_hans"],
                    "role": role,
                }
            )

    distinct = {re.sub(r"[\s，,；;]", "", v["zh_hant"]) for v in variants}
    return {
        "source_text": english,
        "esaurus_title": clean(html.fromstring(post["title"]["rendered"]).text_content()),
        "url": post.get("link") or f"https://esaurus.org/{post['slug']}/",
        "source_updated": post.get("modified", ""),
        "variants": variants,
        "by_region": by_region,
        "has_variation": len(distinct) > 1,
    }


def main() -> None:
    posts: list[dict] = []
    first, total_pages = fetch_json(
        f"{API}?per_page={PER_PAGE}&page=1"
        "&_fields=id,slug,title,content,modified,link"
    )
    posts.extend(first)

    for page in range(2, total_pages + 1):
        batch, _ = fetch_json(
            f"{API}?per_page={PER_PAGE}&page={page}"
            "&_fields=id,slug,title,content,modified,link"
        )
        posts.extend(batch)
        time.sleep(0.2)

    entries: list[dict] = []
    for post in posts:
        try:
            parsed = parse_post(post)
        except Exception as error:
            print(f"Skipped {post.get('slug')}: {error}")
            continue
        if parsed:
            entries.append(parsed)

    output = {
        "meta": {
            "source": "eSaurus English-Chinese Medical Dictionary",
            "url": "https://esaurus.org",
            "retrieved": date.today().isoformat(),
            "api_entries": len(posts),
            "parsed_entries": len(entries),
            "entries_with_regional_labels": sum(
                any(variant["regions"] for variant in entry["variants"])
                for entry in entries
            ),
            "entries_with_variation": sum(entry["has_variation"] for entry in entries),
            "regions": {
                "mainland": "Mainland China",
                "hong_kong": "Hong Kong SAR",
                "taiwan": "Taiwan",
            },
            "note": (
                "Regional labels reproduce eSaurus's explicit markers. "
                "Traditional Chinese forms are retained for comparison; "
                "Mainland entries may originally appear in simplified script."
            ),
        },
        "entries": entries,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        json.dumps(
            {
                "fetched": len(posts),
                "regional_entries": len(entries),
                "with_variation": output["meta"]["entries_with_variation"],
                "output": str(OUTPUT),
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
