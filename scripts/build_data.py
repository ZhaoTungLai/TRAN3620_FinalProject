#!/usr/bin/env python3
"""Build the public corpus from the supplied medical terminology ODS export.

The script uses only the Python standard library. It extracts the ODS XML,
filters for the project's military-medicine domains, merges qualifying public
eSaurus terms, and writes JSON, JavaScript, and CSV files.
"""

from __future__ import annotations

import argparse
import copy
import csv
import json
import re
import zipfile
from collections import Counter
from datetime import date
from pathlib import Path
from urllib.parse import quote_plus
from xml.etree import ElementTree as ET


NS = {
    "office": "urn:oasis:names:tc:opendocument:xmlns:office:1.0",
    "table": "urn:oasis:names:tc:opendocument:xmlns:table:1.0",
    "text": "urn:oasis:names:tc:opendocument:xmlns:text:1.0",
}
TABLE = f"{{{NS['table']}}}table"
ROW = f"{{{NS['table']}}}table-row"
CELL = f"{{{NS['table']}}}table-cell"
COVERED_CELL = f"{{{NS['table']}}}covered-table-cell"
COL_REPEAT = f"{{{NS['table']}}}number-columns-repeated"
ROW_REPEAT = f"{{{NS['table']}}}number-rows-repeated"
TEXT_P = f"{{{NS['text']}}}p"
TEXT_S = f"{{{NS['text']}}}s"
TEXT_TAB = f"{{{NS['text']}}}tab"

RETRIEVED = date.today().isoformat()
REGIONAL_PATH = Path("data/regional_variants.json")
ADDITIONAL_TRANSLATIONS_PATH = Path("data/additional_translations.json")
HUMAN_CHECKS_PATH = Path("data/human_checks.json")
DEFAULT_INPUT_DIR = Path.home() / "Downloads/醫學名詞壓縮檔_XjI5aTE"
DEFAULT_EXTRA_ODS = Path(
    Path.home() / "Downloads/醫學名詞-醫事檢驗名詞壓縮檔_0.ods"
)
DEFAULT_CROSS_STRAIT_ODS = Path(
    Path.home() / "Downloads/兩岸對照名詞-醫學壓縮檔_0.ods"
)
DEFAULT_PATHOLOGY_ODS = Path(
    Path.home() / "Downloads/病理學名詞壓縮檔_0.ods"
)
CROSS_STRAIT_SOURCE_NAME = "兩岸對照名詞-醫學壓縮檔_0.ods"
CROSS_STRAIT_SOURCE_URL = "https://terms.naer.edu.tw/"
CROSS_STRAIT_INCLUDE_TERMS = {
    "analgesic",
    "blood transfusion",
    "cerebral hemorrhage",
    "cold injury",
    "dysentery",
    "electric shock",
    "heat stroke",
    "infectious diseases",
    "mushroom poisoning",
    "radioactive contamination",
}

PATHOLOGY_CATEGORY_OVERRIDES = {
    "128906": "cbrn_exposure",  # Radium poisoning
    "129205": "cbrn_exposure",  # Poisoning by vesicant gases
    "129311": "cbrn_exposure",  # Phosgene poisoning
    "132630": "cbrn_exposure",  # Diphosgene poisoning
    "130083": "cbrn_exposure",  # Mustard-gas poisoning
    "131545": "environmental_injury",  # Hand frostbite
    "131569": "combat_casualty",  # Gunshot fracture
    "131570": "combat_casualty",  # Gunshot contusion
    "131591": "combat_casualty",  # Grazing sword-cut
    "131592": "combat_casualty",  # Grazing shot
    "131810": "environmental_injury",  # Frostbite granuloma
    "132088": "environmental_injury",  # Facial frostbite
    "132989": "combat_casualty",  # Contused gunshot
    "675248": "environmental_injury",  # Bullous frostbite
    "675252": "combat_casualty",  # Bullet wound
    "675479": "environmental_injury",  # Auricular frostbite
    "1094123": "combat_casualty",  # Shell wound
    "1094448": "cbrn_exposure",  # Suffocating gas poisoning
    "1094831": "infectious_disease",  # Trench fever
    "1094832": "environmental_injury",  # Trench foot
    "1095037": "environmental_injury",  # Ulcerated frostbite
    "1095108": "cbrn_exposure",  # Uranium poisoning
    "1095384": "cbrn_exposure",  # War gas poisoning
    "1095385": "combat_casualty",  # War wound
    "1095420": "combat_casualty",  # Wind-contusion
    "1095478": "cbrn_exposure",  # X-ray burns
    "1095481": "cbrn_exposure",  # X-ray sickness
}

CATEGORY_RULES = {
    "medical_treatment": [
        (
            r"\b(?:treatments?|\w*therapy|therapeutic|vaccines?|vaccination needle|"
            r"immuni[sz]ation|analgesic\w*|analgesia|anesthesi\w*|anesthetic\w*|"
            r"resuscitation\w*|tourniquets?|intubation\w*|transfusion\w*|"
            r"(?:artificial|mechanical|positive-pressure) ventilation|"
            r"(?:intermittent (?:mandatory|positive pressure)|synchronized intermittent mandatory) ventilation|"
            r"continuous positive airway pressure|ventilators?|"
            r"extracorporeal (?:membrane )?oxygenation|cardiopulmonary bypass|"
            r"bypass, cardiopulmonary|rehabilitation(?: medicine)?|"
            r"physical therapy|occupational therapy|prosthe\w*|amputee|"
            r"decontaminat\w*|antidotes?|antivenin|antitoxin|antibiotic\w*|"
            r"antimicrobial\w*|chemotherapy|dialysis|debridement|dressings?|"
            r"bandag\w*|splints?|negative pressure wound therapy|pain relief in burns|"
            r"reduction of dislocation|fracture (?:splint|board|bed|box)|"
            r"monitoring|bleeding time|ventilation-perfusion (?:lung scanning|ratio)|"
            r"ventilatory frequency|evacuat\w*|stabiliz\w*|triage|protocols?|"
            r"(?:nasopharyngeal|oropharyngeal) airway|cardiopulmonary support pumps?)\b",
            "medical treatment or prevention",
        )
    ],
    "cbrn_exposure": [
        (
            r"\b(?:chemical (?:agent|agents|burn|burns|injur(?:y|ies)|warfare|contamination)|"
            r"war gas|nerve gas|vesicant|mustard gas|radiation (?:syndrome|sickness|injur(?:y|ies)|"
            r"exposure|burn|burns)|radioactive (?:iodine|isotopes?|contamination)|radiological|"
            r"decontaminat\w*|antidote|cyanide|organophosphate|"
            r"biological (?:agent|agents|warfare))\b",
            "CBRN exposure or hazard",
        )
    ],
    "psych_rehab": [
        (
            r"\b(?:post[- ]traumatic (?:stress|syndrome)|stress disorder|combat stress|"
            r"psychos[ie]s|psychotic|"
            r"psychiatr\w*|anxiet\w*|depressi\w*|insomnia|sleep disorder|sleep disturbance|"
            r"rehabilitation|(?:(?:limb|arm|leg) )?(?:prosthesis|prosthetic limb)|"
            r"amputee|physical therapy|occupational therapy|"
            r"hearing loss|tinnitus|"
            r"mental (?:shock|trauma)|psychic (?:shock|trauma))\b",
            "psychological health",
        )
    ],
    "critical_care": [
        (
            r"\b(?:hemorrhages?|haemorrhages?|bleed(?:ing|s)?|shocks?(?! protein| wave)|hypovolem\w*|"
            r"transfusion\w*|tourniquets?|coagulopath\w*|resuscitation|sepsis|septic\w*|"
            r"gangrene|airway|ventilat\w*|hypox(?:a?emia|ic)|anesthesia\w*|analgesia|analgesic|"
            r"(?:non-?hemolytic |allergic |anaphylactic )?transfusion reactions?|"
            r"cardiopulmonary|intubation|oxygenation)\b",
            "critical illness",
        )
    ],
    "combat_casualty": [
        (
            r"\b(?:wounds?|injured?|injur(?:y|ies)|trauma(?:tic)?|contusions?|lacerations?|"
            r"abrasions?|gunshot|penetrating (?:injur(?:y|ies)|trauma|wounds?)|"
            r"blast (?:injur(?:y|ies)|wave|waves|lung|burn|burns|trauma|effect|effects)|"
            r"burns?|fractures?|amputat\w*|"
            r"crush (?:injur(?:y|ies)|syndrome|wound|wounds|nephritis)|"
            r"dislocations?|sprains?|missile medicine|military medicine)\b",
            "combat casualty and trauma",
        )
    ],
    "environmental_injury": [
        (
            r"\b(?:heat[- ]stroke|heat exhaustion|heat illness|frostbite|cold injur(?:y|ies)|"
            r"hypothermia|hypothermic|high altitude|altitude sickness|decompression sickness|"
            r"poison(?:ed|ing|s)?|toxic(?:ity|ology|osis)?|arsenic|"
            r"carbon monoxide poisoning|"
            r"(?:insect|snake|scorpion|spider) (?:bite|bites|sting|stings)|venomous)\b",
            "environmental or field injury",
        )
    ],
    "infectious_disease": [
        (
            r"\b(?:malaria|dengue|dysentery|typhoid|cholera|"
            r"infection\w*|infectious|immunity|immuni[sz]\w*|sanitation|hygiene|"
            r"vaccin(?:e|es|ia|ation)\w*|"
            r"epidemic (?:arthritic erythema|catarrhal jaundice|"
            r"cerebro-?spinal meningitis|encephalitis|exfoliative dermatitis|"
            r"hemorrhagic disease|hemorrhagic fever|hepatitis|influenza|jaundice|"
            r"keratoconjunctivitis|parotitis|typhus fever)|"
            r"preventive medicine)\b",
            "infectious disease",
        )
    ],
}

CATEGORY_PRIORITY = [
    "medical_treatment",
    "cbrn_exposure",
    "psych_rehab",
    "critical_care",
    "environmental_injury",
    "combat_casualty",
    "infectious_disease",
]
BASE_CATEGORY_PRIORITY = [
    category for category in CATEGORY_PRIORITY if category != "medical_treatment"
]
CATEGORY_ORDER = [
    "medical_treatment",
    "combat_casualty",
    "critical_care",
    "cbrn_exposure",
    "environmental_injury",
    "infectious_disease",
    "psych_rehab",
]

TREATMENT_EXCLUSION_PATTERNS = re.compile(
    r"\b(?:antibiotic-associated diarrhea|therapeutic malaria|"
    r"transfusion reaction|transfusion hepatitis|hospital transfusion committee|"
    r"transfusion cell)\b",
    re.IGNORECASE,
)

EXCLUDED_PATTERNS = re.compile(
    r"\b(?:"
    r"blast cell|myeloblast|lymphoblast|blastoma|crush preparation|"
    r"factitial (?:injury|injuries)|dissection wound|sports injur(?:y|ies)|"
    r"occupational injur(?:y|ies)|industrial injur(?:y|ies)|birth injur(?:y|ies)|"
    r"burn's ligament|root fracture|crown fracture|apex fracture|coin-rubbing|"
    r"traumatic occlusion|international society of blood transfusion|hypoxanthine|"
    r"withdrawal bleeding|toxic megacolon|"
    r"fetal\b|foetal\b|neonatal\b|obstetric\w*|pregnan\w*|puerperal\b|"
    r"antepartum\b|intrapartum\b|fetomaternal\b|placental\b|postpartum\b|"
    r"climacteric\b|metropathia\b|midcyclic\b|generative psychosis|"
    r"menstrual\b|ovarian\b|uterine\b|vaginal\b|testicular\b|orchitis\b|"
    r"intrauterine\b|congenital\b|neoplastic\b|dental\b|"
    r"oral rehabilitation|mouth rehabilitation|oral sepsis|gynecomastia\b|"
    r"comsumption\b|psycosis\b|amputataion\b|periatricular\b|"
    r"senile\b|presenile\b|geriatric\b|gestational\b|infantile\b|"
    r"sexual shock|erotic psychosis|myocardial depression|"
    r"hearing loss in sle|toxic goiter|toxic erythema neonatorum|"
    r"bovine\b|porcine\b|avian\b|veterinary\b|estlvo\b|autumnalls\b|chronlca\b|"
    r"epilptic\b|hamangioma\b|sexual shock|gravitation shock|epigastric shock|"
    r"apoplectic shock|colloidoclastic shock|nitritoid shock|"
    r"toxic alopecia|toxic and physiologic alopecia|toxic eruption|toxic purpura|"
    r"toxic leukocytosis|toxic spasm|toxic vertigo|toxic jaundice|toxic hepatitis|"
    r"toxic nephritis|toxic nephrosis|toxic edema|toxic cyanosis|toxic delirium|"
    r"acute toxic encephalitis|toxic oil syndrome|tempeh poisoning|cyanide goiter|"
    r"arsenic keratosis|arsenic neuropathy|arsenic ulcer|industrial poisoning|"
    r"poison ivy|poison oak|poison sumac|toxicosis|toxic dose|toxic nodular goiter|"
    r"toxic epidermal necrolysis|toxic epidemic syndrome|ascorbate cyanide test|"
    r"acetylsalicylic acid chemical injuries|arsenic and mercuric iodides solution|"
    r"arsenic chloride solution|arsenic trioxide|bibron's antidote|fantus' antidote|"
    r"hall antidote|physiological antidote|universal antidote|"
    r"antidote against arsenic|arsenic intoxication|brown recluse spider bite|spider sting"
    r")\b",
    re.IGNORECASE,
)
EXCLUDED_EXACT_TERMS = {
    "depression",
    "epidemic",
    "arsenic",
    "hypothermic",
    "poison",
    "radioactive",
    "toxic",
    "traumatic",
    "vaccinate",
    "cardiopulmonary",
    "cardiopulmonary murmur",
    "hospital transfusion committee",
    "potential trauma",
    "psychiatric",
    "tinnitus",
    "transfusion cell",
    "airway",
}

# Terms reached only through broad headwords but whose defining concept does
# not meet any codebook decision rule. These are excluded from the corpus;
# the supplied source files are left unchanged.
NO_FIT_TERMS = {
    # Infections must be explicit. A diarrhea subtype does not become
    # infectious merely because infection can cause diarrhea.
    "acute diarrhea",
    "acute summer diarrhea",
    "antibiotic-associated diarrhea",
    "atonic diarrhea",
    "cachectic diarrhea",
    "catarrhal diarrhea",
    "choleraic diarrhea",
    "chronic diarrhea",
    "Cochin China diarrhea",
    "diarrhea",
    "diarrhea ablactatorum",
    "diarrhoea",
    "drug-induced diarrhea",
    "green diarrhea",
    "hill diarrhea",
    "inflammatory diarrhea",
    "lienteric diarrhea",
    "nervous diarrhea",
    "putrefactive diarrhea",
    "sprue diarrhea",
    "tropical diarrhea",
    # "Epidemic" describes spread, not necessarily an infectious mechanism.
    "epidemic acne",
    "epidemic dropsy",
    "epidemic urticaria",
    "hydroa vacciniforme",
    # Non-human veterinary terms do not describe care for service members.
    "epizootic infection",
    "equine infectious anemia virus",
    "feline infectious enteritis virus",
    "fowl typhoid",
    "hog cholera virus",
    # Localized, menstrual/obstetric, ocular, dental, or otherwise usually
    # non-critical bleeding does not meet the Critical Illness rule.
    "autogenous hemorrhage",
    "alveolar hemorrhage",
    "bleeding",
    "bleeding sickness",
    "breakthrough bleeding",
    "capillary hemorrhage",
    "coagulopathy",
    "cyclic hemorrhage",
    "essential hemorrhage",
    "febrile nonhemolytic transfusion reaction",
    "flame-shaped hemorrhage",
    "functional bleeding",
    "glomerular hemorrhage",
    "implantation bleeding",
    "intermediate hemorrhage",
    "intermediary hemorrhage",
    "nasal hemorrhage",
    "osmotic shock",
    "petechial hemorrhage",
    "placentation bleeding",
    "plasma hemorrhage",
    "postextraction hemorrhage",
    "punctate hemorrhage",
    "serous hemorrhage",
    "slit hemorrhage",
    "splinter hemorrhage",
    "subconjunctival hemorrhage",
    "subhyaloid hemorrhage",
    "vicarious hemorrhage",
    # The term names a general field, symptom, or complication without the
    # action, cause, or severity required by any domain.
    "amputating ulcer",
    "dehydration",
    "military medicine",
    "missile medicine",
    "oxygenation",
    "psychiatric medicine",
    "psychiatry",
    "rehabilitation medicine",
    "alveolar ventilation",
}

CATEGORY_OVERRIDES = {
    # Mental-health conditions whose shared trauma or shock wording would
    # otherwise send them to casualty or critical illness.
    "mental shock": "psych_rehab",
    "psychic shock": "psych_rehab",
    "psychic trauma": "psych_rehab",
    "traumatic delirium": "psych_rehab",
    "traumatic hysteria": "psych_rehab",
    # Exposure injuries caused by physical environments.
    "cutaneous microwave injury": "environmental_injury",
    "decompression injury": "environmental_injury",
    "light injury": "environmental_injury",
    "noise induced hearing loss": "environmental_injury",
    "sound injury": "environmental_injury",
    "sun related injury": "environmental_injury",
    # Electrical exposures are not circulatory shock and therefore belong
    # with the physical environment that caused them.
    "break shock": "environmental_injury",
    "electric shock": "environmental_injury",
    "induction shock": "environmental_injury",
    # Organ injury without a trauma mechanism is primarily a critical-care
    # condition, while stopping hemorrhage is an intervention.
    "acute kidney injury": "critical_care",
    "arrest of hemorrhage": "medical_treatment",
    "preventive medicine": "medical_treatment",
    "typhoid state": "critical_care",
    # Diarrhea remains an Infectious Disease term only when the source term
    # itself establishes an infectious or parasitic cause.
    "dientamoeba diarrhea": "infectious_disease",
    "dysenteric diarrhea": "infectious_disease",
    "traveler s diarrhea": "infectious_disease",
    "tubercular diarrhea": "infectious_disease",
    "zymotic diarrhea": "infectious_disease",
    # Clinical assessment, prevention, or medical-practice terms.
    "alveolar ventilation": "medical_treatment",
    "anti infection vitamin": "medical_treatment",
    "downward ventilation": "medical_treatment",
    "exhausting ventilation": "medical_treatment",
    "natural ventilation": "medical_treatment",
    "oxygenation": "medical_treatment",
    "perflation ventilation": "medical_treatment",
    "plenum ventilation": "medical_treatment",
    "therapeutic malaria": "medical_treatment",
    "upward ventilation": "medical_treatment",
    "vaccinia immune globulin": "medical_treatment",
    "vacuum ventilation": "medical_treatment",
    "ventilation": "medical_treatment",
    # Named infections rather than generic critical-care states.
    "clostridium septicum": "infectious_disease",
    "angina septica": "infectious_disease",
    "post transfusion hepatitis": "infectious_disease",
    "septic arthritis": "infectious_disease",
    "septic endocarditis": "infectious_disease",
    "septic retinitis": "infectious_disease",
    "transfusion hepatitis": "infectious_disease",
}

def ods_text(cell: ET.Element) -> str:
    paragraphs: list[str] = []
    for paragraph in cell.iter(TEXT_P):
        chunks: list[str] = []
        for node in paragraph.iter():
            if node.tag == TEXT_S:
                count = int(node.get(f"{{{NS['text']}}}c", "1"))
                chunks.append(" " * count)
            elif node.tag == TEXT_TAB:
                chunks.append("\t")
            elif node.text:
                chunks.append(node.text)
            elif node.tail:
                chunks.append(node.tail)
        value = "".join(chunks).strip()
        if value:
            paragraphs.append(re.sub(r"\s+", " ", value))
    return " ".join(paragraphs)


def read_ods(path: Path) -> list[dict[str, str]]:
    with zipfile.ZipFile(path) as archive:
        root = ET.fromstring(archive.read("content.xml"))

    table = root.find(f".//{TABLE}")
    if table is None:
        raise ValueError(f"No table found in {path.name}")

    rows: list[list[str]] = []
    for row in table.findall(ROW):
        values: list[str] = []
        for cell in list(row):
            if cell.tag not in {CELL, COVERED_CELL}:
                continue
            repeat = int(cell.get(COL_REPEAT, "1"))
            value = ods_text(cell)
            values.extend([value] * min(repeat, 20))
        row_repeat = int(row.get(ROW_REPEAT, "1"))
        for _ in range(min(row_repeat, 100)):
            rows.append(values)

    if not rows:
        return []

    header = [value.strip() for value in rows[0][:5]]
    expected = ["ID", "英文名稱", "中文名稱", "圖片", "更新日期"]
    if header != expected:
        raise ValueError(f"Unexpected header in {path.name}: {header}")

    records: list[dict[str, str]] = []
    for source_row, values in enumerate(rows[1:], start=2):
        values += [""] * (5 - len(values))
        source_id, english, chinese, image, updated = values[:5]
        if not english or not chinese:
            continue
        records.append(
            {
                "source_id": source_id.strip(),
                "source_text": re.sub(r"\s+", " ", english).strip(),
                "target_text": re.sub(r"\s+", " ", chinese).strip(),
                "source_file": path.name,
                "source_row": str(source_row),
                "source_updated": updated.strip(),
            }
        )
    return records


def first_semicolon_form(value: str) -> str:
    return re.split(r"[；;]", value, maxsplit=1)[0].strip()


def canonicalize_pathology_record(record: dict[str, str], category: str) -> dict[str, str]:
    canonical = dict(record)
    canonical["source_text"] = first_semicolon_form(record["source_text"])
    canonical["target_text"] = first_semicolon_form(record["target_text"])
    canonical["category"] = category
    canonical["key_term"] = CATEGORY_RULES[category][0][1]
    canonical["translation_form"] = translation_form(canonical)
    return canonical


def read_cross_strait_ods(path: Path) -> list[dict[str, str]]:
    """Read the supplied six-column Taiwan/Mainland comparison export."""
    with zipfile.ZipFile(path) as archive:
        root = ET.fromstring(archive.read("content.xml"))

    table = root.find(f".//{TABLE}")
    if table is None:
        raise ValueError(f"No table found in {path.name}")

    rows: list[list[str]] = []
    for row in table.findall(ROW):
        values: list[str] = []
        for cell in list(row):
            if cell.tag not in {CELL, COVERED_CELL}:
                continue
            repeat = int(cell.get(COL_REPEAT, "1"))
            values.extend([ods_text(cell)] * min(repeat, 20))
        row_repeat = int(row.get(ROW_REPEAT, "1"))
        for _ in range(min(row_repeat, 100)):
            rows.append(values)

    if not rows:
        return []

    header = [value.strip() for value in rows[0][:6]]
    expected = ["ID", "英文名稱", "中文名稱", "圖片", "中國大陸譯名", "更新日期"]
    if header != expected:
        raise ValueError(f"Unexpected cross-strait header in {path.name}: {header}")

    records: list[dict[str, str]] = []
    for source_row, values in enumerate(rows[1:], start=2):
        values += [""] * (6 - len(values))
        source_id, english, taiwan, image, mainland, updated = values[:6]
        if not english or not taiwan or not mainland:
            continue
        records.append(
            {
                "source_id": source_id.strip(),
                "source_text": re.sub(r"\s+", " ", english).strip(),
                "target_text": re.sub(r"\s+", " ", taiwan).strip(),
                "mainland_text": re.sub(r"\s+", " ", mainland).strip(),
                "source_file": path.name,
                "source_row": str(source_row),
                "source_updated": updated.strip(),
                "source_url": (
                    "https://terms.naer.edu.tw/search/"
                    f"?query_term={quote_plus(english)}&query_field=title&query_op=and"
                ),
            }
        )
    return records


def concept_match(text: str, category: str) -> str | None:
    if category == "medical_treatment" and TREATMENT_EXCLUSION_PATTERNS.search(text):
        return None
    for pattern, label in CATEGORY_RULES[category]:
        if re.search(pattern, text, flags=re.IGNORECASE):
            return label
    return None


def military_category(record: dict[str, str]) -> tuple[str, str] | None:
    text = record["source_text"]
    normalized = normalize_english(text)
    override = CATEGORY_OVERRIDES.get(normalized)
    if override:
        return override, CATEGORY_RULES[override][0][1]
    base_match: tuple[str, str] | None = None
    for category in BASE_CATEGORY_PRIORITY:
        label = concept_match(text, category)
        if label:
            base_match = (category, label)
            break
    if base_match is None:
        return None
    treatment_label = concept_match(text, "medical_treatment")
    if treatment_label:
        return "medical_treatment", treatment_label
    return base_match


def semantic_context_ok(source: str, target: str) -> bool:
    if "depression" in source.casefold() and not re.search(r"抑鬱|憂鬱", target):
        return False
    if "anesthesia" in source.casefold() and "麻醉" not in target:
        return False
    return True


def translation_form(record: dict[str, str]) -> str:
    source = record["source_text"]
    target = record["target_text"]
    has_latin = bool(re.search(r"[A-Za-z]", target))
    has_number = bool(re.search(r"\d", target))
    is_eponym = "氏" in target or (has_latin and bool(re.search(r"[A-Z][a-z]+'s\b", source)))

    if is_eponym:
        return "eponym_retained"
    if has_latin or has_number or "{" in target or "}" in target:
        return "hybrid_notation"
    if re.search(r"[；;]", target):
        return "synonym_set"
    return "single_equivalent"


def eligible(record: dict[str, str]) -> bool:
    source = record["source_text"].strip()
    target = record["target_text"].strip()
    if len(source) > 90 or len(target) > 70:
        return False
    if not re.search(r"[\u3400-\u9fff]", target):
        return False
    if source.casefold() == target.casefold():
        return False
    if (
        source.casefold().strip() in EXCLUDED_EXACT_TERMS
        or source.casefold().strip() in NO_FIT_TERMS
    ):
        return False
    if EXCLUDED_PATTERNS.search(source):
        return False
    if not semantic_context_ok(source, target):
        return False
    return True


def normalize_english(value: str) -> str:
    value = value.casefold().replace("’", "'").replace("–", "-").replace("—", "-")
    value = re.sub(r"\{[^}]*\}", " ", value)
    value = re.sub(r"\([^)]*\)", " ", value)
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def load_human_checked_terms(path: Path = HUMAN_CHECKS_PATH) -> set[str]:
    if not path.exists():
        return set()
    payload = json.loads(path.read_text(encoding="utf-8"))
    return {
        normalize_english(entry["source_text"])
        for entry in payload.get("checked_entries", [])
    }


HUMAN_CHECKED_TERMS = load_human_checked_terms()


def normalize_chinese(value: str) -> str:
    return re.sub(r"[\s，,；;、（）(){}]", "", value).strip()


def load_regional_index() -> tuple[
    dict[str, list[dict]],
    dict[str, list[dict]],
    dict[str, str | int],
    list[dict],
]:
    if not REGIONAL_PATH.exists():
        return {}, {}, {}, []
    payload = json.loads(REGIONAL_PATH.read_text(encoding="utf-8"))
    english_index: dict[str, list[dict]] = {}
    chinese_index: dict[str, list[dict]] = {}
    for entry in payload.get("entries", []):
        key = normalize_english(entry.get("source_text", ""))
        if key:
            english_index.setdefault(key, []).append(entry)
        for variant in entry.get("variants", []):
            for form in (variant.get("zh_hant", ""), variant.get("zh_hans", "")):
                form_key = normalize_chinese(form)
                if form_key:
                    chinese_index.setdefault(form_key, []).append(entry)
    meta = payload.get("meta", {})
    return english_index, chinese_index, {
        "source": meta.get("source", "eSaurus"),
        "source_url": meta.get("url", "https://esaurus.org"),
        "retrieved": meta.get("retrieved", ""),
        "api_entries": meta.get("api_entries", 0),
        "entries_with_variation": meta.get("entries_with_variation", 0),
    }, payload.get("entries", [])


def preferred_by_region(entry: dict) -> dict[str, list[dict]]:
    preferred: dict[str, list[dict]] = {}
    for region in ("mainland", "hong_kong", "taiwan"):
        rows = entry.get("by_region", {}).get(region, [])
        if not rows:
            preferred[region] = []
            continue
        standardized = [row for row in rows if row.get("role") == "standardized"]
        preferred[region] = standardized or rows
    return preferred


def has_region_difference(entry: dict) -> bool:
    preferred = preferred_by_region(entry)
    signatures = {
        tuple(
            sorted(
                normalize_chinese(row.get("zh_hant") or row.get("zh_hans", ""))
                for row in rows
                if row.get("zh_hant") or row.get("zh_hans")
            )
        )
        for rows in preferred.values()
        if rows
    }
    if len(signatures) > 1:
        return True

    cross_signatures: set[tuple[str, ...]] = set()
    for region in ("mainland", "hong_kong", "taiwan"):
        forms = tuple(
            sorted(
                normalize_chinese(variant.get("zh_hant") or variant.get("zh_hans", ""))
                for variant in entry.get("variants", [])
                if variant.get("source_label") == "兩岸對照"
                and region in variant.get("regions", {})
                and (variant.get("zh_hant") or variant.get("zh_hans"))
            )
        )
        if forms:
            cross_signatures.add(forms)
    return len(cross_signatures) > 1


ROLE_PRIORITY = {
    "cross_strait": 1,
    "widespread": 2,
    "standardized": 3,
}


def preferred_role(left: str, right: str) -> str:
    return left if ROLE_PRIORITY.get(left, 0) >= ROLE_PRIORITY.get(right, 0) else right


def regional_sources(entry: dict) -> list[dict[str, str]]:
    existing = entry.get("sources")
    if existing:
        return copy.deepcopy(existing)
    return [
        {
            "name": entry.get("source_name", "eSaurus English-Chinese Medical Dictionary"),
            "url": entry.get("url", "https://esaurus.org"),
            "updated": entry.get("source_updated", ""),
        }
    ]


def build_preferred_rows(variants: list[dict]) -> dict[str, list[dict]]:
    result: dict[str, list[dict]] = {
        "mainland": [],
        "hong_kong": [],
        "taiwan": [],
    }
    for variant in variants:
        for region, role in variant.get("regions", {}).items():
            if region not in result:
                continue
            result[region].append(
                {
                    "zh_hant": variant.get("zh_hant", ""),
                    "zh_hans": variant.get("zh_hans", ""),
                    "role": role,
                    "source_label": variant.get("source_label", ""),
                }
            )
    return result


def cross_strait_entry(
    record: dict[str, str],
    source_name: str = CROSS_STRAIT_SOURCE_NAME,
    source_label: str = "兩岸對照",
) -> dict:
    """Convert one cross-strait ODS row to the shared regional-evidence shape."""
    split_pattern = re.compile(r"[；;]")
    taiwan_forms = [
        re.sub(r"\s+", " ", form).strip()
        for form in split_pattern.split(record["target_text"])
        if form.strip()
    ]
    mainland_forms = [
        re.sub(r"\s+", " ", form).strip()
        for form in split_pattern.split(record["mainland_text"])
        if form.strip()
    ]
    source = {
        "name": source_name,
        "url": record["source_url"],
        "updated": record["source_updated"],
        "source_id": record["source_id"],
        "row": record["source_row"],
    }
    variants = [
        {
            "zh_hant": form,
            "zh_hans": "",
            "regions": {"taiwan": "cross_strait"},
            "source_label": source_label,
            "source_id": record["source_id"],
            "source_row": record["source_row"],
            "source_url": record["source_url"],
        }
        for form in taiwan_forms
    ] + [
        {
            "zh_hant": "",
            "zh_hans": form,
            "regions": {"mainland": "cross_strait"},
            "source_label": source_label,
            "source_id": record["source_id"],
            "source_row": record["source_row"],
            "source_url": record["source_url"],
        }
        for form in mainland_forms
    ]
    entry = {
        "source_text": record["source_text"],
        "url": record["source_url"],
        "source_name": source_name,
        "source_updated": record["source_updated"],
        "sources": [source],
        "variants": variants,
    }
    entry["by_region"] = build_preferred_rows(variants)
    entry["has_variation"] = True
    return entry


def merge_regional_records(records: list[dict]) -> list[dict]:
    """Merge eSaurus and cross-strait evidence for the same English term."""
    buckets: dict[str, list[dict]] = {}
    for record in records:
        key = normalize_english(record.get("source_text", ""))
        if key:
            buckets.setdefault(key, []).append(record)

    merged_records: list[dict] = []
    for rows in buckets.values():
        merged = copy.deepcopy(rows[0])
        variants_by_form: dict[tuple[str, str], dict] = {}
        sources: list[dict[str, str]] = []
        for row in rows:
            for source in regional_sources(row):
                identity = (source.get("name", ""), source.get("source_id", ""))
                if identity not in {
                    (source_row.get("name", ""), source_row.get("source_id", ""))
                    for source_row in sources
                }:
                    sources.append(source)
            for variant in row.get("variants", []):
                form_key = (
                    normalize_chinese(variant.get("zh_hant", ""))
                    or normalize_chinese(variant.get("zh_hans", "")),
                )
                if not form_key[0]:
                    continue
                existing = variants_by_form.get(form_key)
                if existing is None:
                    variants_by_form[form_key] = copy.deepcopy(variant)
                    continue
                existing_regions = existing.setdefault("regions", {})
                for region, role in variant.get("regions", {}).items():
                    existing_regions[region] = preferred_role(
                        existing_regions.get(region, ""), role
                    )
                if not existing.get("source_label") and variant.get("source_label"):
                    existing["source_label"] = variant["source_label"]

        variants = list(variants_by_form.values())
        merged["sources"] = sources
        merged["source_name"] = "; ".join(
            dict.fromkeys(source.get("name", "") for source in sources if source.get("name"))
        )
        merged["url"] = sources[0].get("url", merged.get("url", "")) if sources else ""
        merged["source_updated"] = max(
            (row.get("source_updated", "") for row in rows), default=""
        )
        merged["variants"] = variants
        merged["by_region"] = build_preferred_rows(variants)
        merged["has_variation"] = bool(
            any(variant.get("regions") for variant in variants)
        )
        merged_records.append(merged)
    return merged_records


def regional_payload(entry: dict) -> dict:
    sources = regional_sources(entry)
    return {
        "source": "; ".join(
            dict.fromkeys(source.get("name", "") for source in sources if source.get("name"))
        ),
        "sources": sources,
        "url": entry.get("url", ""),
        "source_updated": entry.get("source_updated", ""),
        "has_variation": entry.get("has_variation", False),
        "has_region_difference": has_region_difference(entry),
        "preferred_by_region": preferred_by_region(entry),
        "variants": entry.get("variants", []),
        "by_region": entry.get("by_region", {}),
    }


def build_source_translation_index(records: list[dict[str, str]]) -> dict[str, list[dict[str, str]]]:
    index: dict[str, list[dict[str, str]]] = {}
    for record in records:
        aliases = [
            alias.strip()
            for alias in re.split(r"[；;]", record["source_text"])
            if alias.strip()
        ]
        for alias in aliases or [record["source_text"]]:
            key = normalize_english(alias)
            if key:
                index.setdefault(key, []).append(record)
    return index


def attach_source_variants(
    entries: list[dict[str, object]],
    source_index: dict[str, list[dict[str, str]]],
) -> None:
    for entry in entries:
        key = normalize_english(entry["source_text"])
        seen_forms = {normalize_chinese(entry["target_text"])}
        variants: list[dict[str, str]] = copy.deepcopy(
            entry.get("source_variants", [])
        )
        seen_forms.update(
            normalize_chinese(variant.get("target_text", ""))
            for variant in variants
            if variant.get("target_text")
        )
        for record in source_index.get(key, []):
            form_key = normalize_chinese(record["target_text"])
            if not form_key or form_key in seen_forms:
                continue
            seen_forms.add(form_key)
            variants.append(
                {
                    "target_text": record["target_text"],
                    "source_file": record["source_file"],
                    "source_id": record["source_id"],
                    "source_row": record["source_row"],
                    "source_updated": record["source_updated"],
                    "source_url": (
                        "https://terms.naer.edu.tw/search/"
                        f"?query_term={quote_plus(entry['source_text'])}"
                        "&query_field=title&query_op=and"
                    ),
                }
            )
        variants.sort(
            key=lambda row: (
                row["source_file"],
                row["source_id"],
                row["source_row"],
            )
        )
        entry["source_variants"] = variants
        entry["source_variant_count"] = len(variants)
        if variants:
            entry["translation_form"] = "synonym_set"


def load_additional_translations(path: Path = ADDITIONAL_TRANSLATIONS_PATH) -> dict:
    if not path.exists():
        return {"meta": {}, "entries": []}
    return json.loads(path.read_text(encoding="utf-8"))


def existing_regional_record(entry: dict) -> dict | None:
    regional = entry.get("regional")
    if not regional:
        return None
    return {
        "source_text": entry["source_text"],
        "source_name": regional.get("source", ""),
        "url": regional.get("url", ""),
        "source_updated": regional.get("source_updated", ""),
        "sources": copy.deepcopy(regional.get("sources", [])),
        "variants": copy.deepcopy(regional.get("variants", [])),
    }


def attach_additional_translations(
    entries: list[dict[str, object]],
    payload: dict,
) -> dict[str, int]:
    """Attach ODS translation evidence to existing entries without adding rows."""
    records_by_key = {
        normalize_english(record["source_text"]): record
        for record in payload.get("entries", [])
    }
    matched_entries = 0
    source_variants_added = 0
    regional_variants_added = 0
    for entry in entries:
        additional = records_by_key.get(normalize_english(entry["source_text"]))
        if not additional:
            continue
        matched_entries += 1

        source_records = additional.get("source_records", [])
        if source_records:
            before = len(entry.get("source_variants", []))
            attach_source_variants(
                [entry],
                build_source_translation_index(source_records),
            )
            source_variants_added += len(entry.get("source_variants", [])) - before

        cross_records = additional.get("cross_strait_records", [])
        if cross_records:
            before = len((entry.get("regional") or {}).get("variants", []))
            records = [existing_regional_record(entry)]
            records.extend(
                cross_strait_entry(
                    record,
                    source_name=record["source_file"],
                    source_label="兩岸對照",
                )
                for record in cross_records
            )
            merged = merge_regional_records([record for record in records if record])
            if merged:
                entry["regional"] = regional_payload(merged[0])
                regional_variants_added += (
                    len(entry["regional"].get("variants", [])) - before
                )

    return {
        "matched_entries": matched_entries,
        "source_variants_added": source_variants_added,
        "regional_variants_added": regional_variants_added,
    }


def build_regional_glossary(entries: list[dict]) -> list[dict]:
    glossary: list[dict] = []
    for entry in entries:
        if not has_region_difference(entry):
            continue
        source_text = entry.get("source_text", "")
        if (
            source_text.casefold().strip() in EXCLUDED_EXACT_TERMS
            or source_text.casefold().strip() in NO_FIT_TERMS
            or EXCLUDED_PATTERNS.search(source_text)
        ):
            continue
        preferred = preferred_by_region(entry)
        chosen_rows = (
            preferred.get("taiwan")
            or preferred.get("hong_kong")
            or preferred.get("mainland")
            or entry.get("variants", [])
        )
        target = chosen_rows[0]["zh_hant"] if chosen_rows else ""
        if not target or not semantic_context_ok(entry.get("source_text", ""), target):
            continue
        match = military_category({"source_text": entry.get("source_text", "")})
        category = match[0] if match else None
        if not category:
            continue
        glossary.append(
            {
                "id": f"RG-{len(glossary) + 1:03d}",
                "source_text": entry["source_text"],
                "category": category,
                "url": entry["url"],
                "source_updated": entry.get("source_updated", ""),
                "variants": entry.get("variants", []),
                "preferred_by_region": preferred,
            }
        )
    return glossary


def find_regional_entry(
    record: dict[str, str],
    english_index: dict[str, list[dict]],
    chinese_index: dict[str, list[dict]],
) -> dict | None:
    english_key = normalize_english(record["source_text"])
    candidates = list(english_index.get(english_key, []))

    target_keys = [
        key
        for key in (
            normalize_chinese(part) for part in re.split(r"[；;，,]", record["target_text"])
        )
        if key
    ]
    for candidate in candidates:
        forms = {
            normalize_chinese(variant.get("zh_hant", ""))
            for variant in candidate.get("variants", [])
        }
        if any(key in forms for key in target_keys):
            return candidate
    if candidates:
        return candidates[0]

    chinese_candidates: dict[int, dict] = {}
    for target_key in target_keys:
        for candidate in chinese_index.get(target_key, []):
            chinese_candidates[id(candidate)] = candidate
    if not chinese_candidates:
        return None

    source_tokens = {
        token
        for token in english_key.split()
        if token
        not in {"a", "an", "and", "of", "the", "in", "with", "after", "following"}
    }

    def score(candidate: dict) -> tuple[int, int]:
        candidate_key = normalize_english(candidate.get("source_text", ""))
        candidate_tokens = set(candidate_key.split())
        overlap = len(source_tokens & candidate_tokens)
        contains = int(
            bool(english_key)
            and (english_key in candidate_key or candidate_key in english_key)
        )
        return overlap * 2 + contains, -len(candidate_key)

    ranked = sorted(chinese_candidates.values(), key=score, reverse=True)
    best = ranked[0]
    best_overlap = score(best)[0]
    return best if best_overlap > 0 or len(ranked) == 1 else None


def enrich(
    record: dict[str, str],
    index: int,
    regional: dict | None,
) -> dict[str, object]:
    entry_id = f"MM-{index:03d}"
    source_id = record["source_id"]
    source_url = (
        "https://terms.naer.edu.tw/search/"
        f"?query_term={quote_plus(record['source_text'])}&query_field=title&query_op=and"
        if source_id
        else "https://terms.naer.edu.tw/"
    )
    regional_data = regional_payload(regional) if regional else None
    return {
        "id": entry_id,
        "source_text": record["source_text"],
        "target_text": record["target_text"],
        "source": (
            f"{record['source_file']}, row {record['source_row']}, term ID {source_id}; "
            f"retrieved {RETRIEVED}"
        ),
        "source_url": source_url,
        "category": record["category"],
        "translation_form": (
            "synonym_set"
            if regional_data and regional_data["has_region_difference"]
            else record["translation_form"]
        ),
        "human_checked": (
            "yes"
            if normalize_english(record["source_text"]) in HUMAN_CHECKED_TERMS
            else "no"
        ),
        "unit": "term",
        "key_term": record["key_term"],
        "source_id": source_id,
        "source_file": record["source_file"],
        "source_row": record["source_row"],
        "source_updated": record["source_updated"],
        "notes": (
            "Selected because the source term belongs to a military-relevant "
            "clinical concept; this does not imply that every term is used "
            "exclusively in military care."
        ),
        "regional": regional_data,
    }


def enrich_esaurus_entry(entry: dict, category: str, index: int) -> dict[str, object]:
    preferred = entry.get("preferred_by_region") or preferred_by_region(entry)
    chosen_rows = (
        preferred.get("taiwan")
        or preferred.get("hong_kong")
        or preferred.get("mainland")
        or entry.get("variants", [])
    )
    target = chosen_rows[0]["zh_hant"] if chosen_rows else ""
    record = {
        "source_text": entry["source_text"],
        "target_text": target,
        "category": category,
        "translation_form": translation_form(
            {
                "source_text": entry["source_text"],
                "target_text": target,
            }
        ),
        "key_term": next(
            (
                label
                for _pattern, label in CATEGORY_RULES[category]
                if concept_match(entry["source_text"], category)
            ),
            "regional terminology",
        ),
    }
    regional = regional_payload(entry)
    source_names = [source.get("name", "") for source in regional["sources"]]
    source_ids = [
        source.get("source_id", "")
        for source in regional["sources"]
        if source.get("source_id")
    ]
    source_rows = [
        source.get("row", "")
        for source in regional["sources"]
        if source.get("row")
    ]
    return {
        "id": f"ES-{index:04d}",
        "source_text": record["source_text"],
        "target_text": record["target_text"],
        "source": (
            f"{'; '.join(dict.fromkeys(source_names)) or 'Regional terminology source'}; "
            f"updated {entry.get('source_updated', 'unknown')}; {entry.get('url', '')}"
        ),
        "source_url": entry.get("url", ""),
        "category": record["category"],
        "translation_form": (
            "synonym_set"
            if regional["has_region_difference"]
            else record["translation_form"]
        ),
        "human_checked": (
            "yes"
            if normalize_english(record["source_text"]) in HUMAN_CHECKED_TERMS
            else "no"
        ),
        "unit": "term",
        "key_term": record["key_term"],
        "source_id": source_ids[0] if source_ids else f"ES-{index:04d}",
        "source_file": "; ".join(dict.fromkeys(source_names)),
        "source_row": source_rows[0] if source_rows else "",
        "source_updated": entry.get("source_updated", ""),
        "notes": (
            "Matched the project's military-medicine filters in a regional "
            "terminology source. "
            "Translation variants are metadata and do not count as separate "
            "word entries."
        ),
        "regional": regional,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--input",
        action="append",
        type=Path,
        help="ODS file or directory; repeat to combine multiple sources.",
    )
    parser.add_argument("--output", type=Path, default=Path("data/corpus.json"))
    parser.add_argument("--csv", type=Path, default=Path("data/corpus.csv"))
    parser.add_argument(
        "--js",
        type=Path,
        default=Path("data/corpus-data.js"),
    )
    parser.add_argument(
        "--regional-glossary",
        type=Path,
        default=Path("data/regional_glossary.json"),
    )
    parser.add_argument(
        "--cross-strait",
        type=Path,
        default=DEFAULT_CROSS_STRAIT_ODS,
        help="Six-column Taiwan/Mainland medical terminology ODS export.",
    )
    parser.add_argument(
        "--pathology",
        type=Path,
        default=DEFAULT_PATHOLOGY_ODS,
        help="Pathology terminology ODS export used for the curated military subset.",
    )
    args = parser.parse_args()

    input_paths = args.input or [DEFAULT_INPUT_DIR, DEFAULT_EXTRA_ODS]
    files: list[Path] = []
    for input_path in input_paths:
        if input_path.is_dir():
            files.extend(sorted(input_path.glob("*.ods")))
        elif input_path.suffix.casefold() == ".ods":
            files.append(input_path)
    files = sorted({path.resolve() for path in files})
    if not files:
        raise SystemExit("No ODS files found in the supplied input paths.")

    source_records: list[dict[str, str]] = []
    for path in files:
        source_records.extend(read_ods(path))
    cross_strait_records = (
        read_cross_strait_ods(args.cross_strait)
        if args.cross_strait.exists()
        else []
    )
    pathology_records = (
        read_ods(args.pathology)
        if args.pathology.exists()
        else []
    )

    pair_keys: set[tuple[str, str]] = set()
    all_english_keys: set[str] = set()
    deduped: dict[str, dict[str, str]] = {}
    for record in source_records:
        pair_keys.add((record["source_text"].casefold(), record["target_text"]))
        key = normalize_english(record["source_text"])
        all_english_keys.add(key)
        existing = deduped.get(key)
        if existing is None or record["source_updated"] > existing["source_updated"]:
            deduped[key] = record
    for record in cross_strait_records:
        pair_keys.add((record["source_text"].casefold(), record["target_text"]))
        all_english_keys.add(normalize_english(record["source_text"]))
    for record in pathology_records:
        pair_keys.add((record["source_text"].casefold(), record["target_text"]))
        all_english_keys.add(normalize_english(record["source_text"]))

    cross_selected_by_key: dict[str, dict[str, str]] = {}
    for record in cross_strait_records:
        key = normalize_english(record["source_text"])
        if key not in CROSS_STRAIT_INCLUDE_TERMS or not eligible(record):
            continue
        existing = cross_selected_by_key.get(key)
        if existing is None or record["source_updated"] > existing["source_updated"]:
            cross_selected_by_key[key] = record

    cross_new_keys: set[str] = set()
    for key, record in cross_selected_by_key.items():
        if key not in deduped:
            deduped[key] = record
            cross_new_keys.add(key)

    pathology_by_id = {
        record["source_id"]: record
        for record in pathology_records
        if record["source_id"] in PATHOLOGY_CATEGORY_OVERRIDES
    }
    pathology_selected = [
        canonicalize_pathology_record(
            pathology_by_id[source_id],
            category,
        )
        for source_id, category in PATHOLOGY_CATEGORY_OVERRIDES.items()
        if source_id in pathology_by_id
    ]
    pathology_new_keys: set[str] = set()
    for record in pathology_selected:
        key = normalize_english(record["source_text"])
        if key not in deduped:
            deduped[key] = record
            pathology_new_keys.add(key)

    candidates: list[dict[str, str]] = []
    for record in deduped.values():
        if not eligible(record):
            continue
        if record.get("category") in CATEGORY_RULES and record.get("key_term"):
            category = record["category"]
            key_term = record["key_term"]
        else:
            match = military_category(record)
            if not match:
                continue
            category, key_term = match
        record = dict(record)
        record["category"] = category
        record["key_term"] = key_term
        record["translation_form"] = translation_form(record)
        candidates.append(record)

    (
        _regional_english_index,
        _regional_chinese_index,
        regional_meta,
        regional_entries,
    ) = load_regional_index()
    regional_entries = merge_regional_records(
        [
            *regional_entries,
            *[cross_strait_entry(record) for record in cross_selected_by_key.values()],
        ]
    )
    regional_english_index: dict[str, list[dict]] = {}
    regional_chinese_index: dict[str, list[dict]] = {}
    for entry in regional_entries:
        english_key = normalize_english(entry.get("source_text", ""))
        if english_key:
            regional_english_index.setdefault(english_key, []).append(entry)
        for variant in entry.get("variants", []):
            if variant.get("source_label") == "兩岸對照":
                continue
            for form in (variant.get("zh_hant", ""), variant.get("zh_hans", "")):
                form_key = normalize_chinese(form)
                if form_key:
                    regional_chinese_index.setdefault(form_key, []).append(entry)
    regional_glossary = build_regional_glossary(regional_entries)
    ods_entries = [
        enrich(
            record,
            index,
            find_regional_entry(
                record, regional_english_index, regional_chinese_index
            ),
        )
        for index, record in enumerate(candidates, start=1)
    ]

    ods_keys = {normalize_english(row["source_text"]) for row in ods_entries}
    eSaurus_unique: dict[str, dict] = {}
    for entry in regional_entries:
        key = normalize_english(entry.get("source_text", ""))
        if not key:
            continue
        existing = eSaurus_unique.get(key)
        if (
            existing is None
            or entry.get("source_updated", "") > existing.get("source_updated", "")
        ):
            eSaurus_unique[key] = entry

    esaurus_candidates: list[tuple[dict, str]] = []
    for entry in eSaurus_unique.values():
        source_text = entry.get("source_text", "")
        if (
            source_text.casefold().strip() in EXCLUDED_EXACT_TERMS
            or source_text.casefold().strip() in NO_FIT_TERMS
            or EXCLUDED_PATTERNS.search(source_text)
        ):
            continue
        match = military_category({"source_text": entry.get("source_text", "")})
        category = match[0] if match else None
        if not category:
            continue
        preferred = preferred_by_region(entry)
        chosen_rows = (
            preferred.get("taiwan")
            or preferred.get("hong_kong")
            or preferred.get("mainland")
            or entry.get("variants", [])
        )
        target = chosen_rows[0]["zh_hant"] if chosen_rows else ""
        if (
            not target
            or entry["source_text"].casefold() == target.casefold()
            or not semantic_context_ok(entry["source_text"], target)
        ):
            continue
        esaurus_candidates.append((entry, category))

    esaurus_only = [
        (entry, category)
        for entry, category in esaurus_candidates
        if normalize_english(entry["source_text"]) not in ods_keys
    ]
    esaurus_entries = [
        enrich_esaurus_entry(entry, category, index)
        for index, (entry, category) in enumerate(esaurus_only, start=1)
    ]
    entries = [*ods_entries, *esaurus_entries]
    source_translation_index = build_source_translation_index(
        [*source_records, *pathology_records]
    )
    attach_source_variants(entries, source_translation_index)
    additional_translations = load_additional_translations()
    additional_stats = attach_additional_translations(
        entries,
        additional_translations,
    )
    category_counts = Counter(row["category"] for row in entries)
    form_counts = Counter(row["translation_form"] for row in entries)
    candidate_counts = Counter(row["category"] for row in candidates)
    regional_matches = sum(bool(row["regional"]) for row in entries)
    regional_variations = sum(
        bool(row["regional"] and row["regional"]["has_region_difference"])
        for row in entries
    )
    source_variation_count = sum(
        bool(row.get("source_variants")) for row in entries
    )
    region_coverage = {
        region: sum(
            bool(row["regional"] and row["regional"]["by_region"].get(region))
            for row in entries
        )
        for region in ("mainland", "hong_kong", "taiwan")
    }
    cross_strait_variation_entries = sum(
        bool(
            row["regional"]
            and any(
                source.get("name") == CROSS_STRAIT_SOURCE_NAME
                for source in row["regional"].get("sources", [])
            )
            and row["regional"]["has_region_difference"]
        )
        for row in entries
    )
    payload = {
        "meta": {
            "title": "MedTerm Frontline",
            "subtitle": "Military-connected medical terminology in English and Traditional Chinese",
            "generated": RETRIEVED,
            "retrieved": RETRIEVED,
            "source_rows": (
                len(source_records)
                + len(cross_strait_records)
                + len(pathology_records)
            ),
            "primary_ods_source_rows": len(source_records),
            "cross_strait_source_rows": len(cross_strait_records),
            "pathology_source_rows": len(pathology_records),
            "unique_pairs": len(pair_keys),
            "unique_english_terms": len(all_english_keys),
            "ods_candidate_entries": len(candidates),
            "entry_count": len(entries),
            "ods_entries": len(ods_entries),
            "esaurus_entries": len(esaurus_entries),
            "esaurus_military_candidates": len(esaurus_candidates),
            "cross_strait_selected_entries": len(cross_selected_by_key),
            "cross_strait_new_entries": len(cross_new_keys),
            "cross_strait_variation_entries": cross_strait_variation_entries,
            "pathology_selected_entries": len(pathology_selected),
            "pathology_new_entries": len(pathology_new_keys),
            "human_checked_entries": sum(
                row["human_checked"] == "yes" for row in entries
            ),
            "category_candidates": dict(candidate_counts),
            "category_counts": dict(category_counts),
            "translation_form_counts": dict(form_counts),
            "regional_matches": regional_matches,
            "regional_variation_count": regional_variations,
            "source_variation_count": source_variation_count,
            "additional_translation_source_rows": int(
                additional_translations.get("meta", {}).get("source_rows", 0)
            ),
            "additional_translation_matched_entries": additional_stats[
                "matched_entries"
            ],
            "additional_translation_source_variants_added": additional_stats[
                "source_variants_added"
            ],
            "additional_translation_regional_variants_added": additional_stats[
                "regional_variants_added"
            ],
            "additional_translation_sources": additional_translations.get(
                "meta", {}
            ).get("source_files", []),
            "region_coverage": region_coverage,
            "regional_source": regional_meta,
            "cross_strait_source": {
                "source": CROSS_STRAIT_SOURCE_NAME,
                "url": CROSS_STRAIT_SOURCE_URL,
                "rows": len(cross_strait_records),
                "selected_entries": len(cross_selected_by_key),
                "new_entries": len(cross_new_keys),
            },
            "source_files": [
                *[path.name for path in files],
                *(
                    [args.cross_strait.name]
                    if cross_strait_records
                    else []
                ),
                *(
                    [args.pathology.name]
                    if pathology_records
                    else []
                ),
                *additional_translations.get("meta", {}).get("source_files", []),
            ],
            "source_format": (
                "English–Traditional Chinese ODS terminology exports, the "
                "Taiwan/Mainland cross-strait ODS comparison, a curated "
                "pathology subset, eSaurus regional terminology records, and "
                "matched additional translation variants from supplied ODS files"
            ),
            "selection": (
                "Exhaustive inclusion of all unique terms passing the documented "
                "military-medicine filters across the five supplied medical ODS "
                "files where applicable, plus curated cross-strait and pathology "
                "subsets and eSaurus. Additional translation ODS files enrich only "
                "existing English terms. Regional forms are metadata and do not "
                "create additional entries."
            ),
        },
        "entries": entries,
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    args.js.parent.mkdir(parents=True, exist_ok=True)
    args.js.write_text(
        "window.MEDTERM_CORPUS = "
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace(
            "<", "\\u003c"
        )
        + ";\n",
        encoding="utf-8",
    )

    glossary_payload = {
        "meta": {
            "title": "Regional terminology glossary",
            "source": regional_meta,
            "cross_strait": {
                "source": CROSS_STRAIT_SOURCE_NAME,
                "url": CROSS_STRAIT_SOURCE_URL,
                "rows": len(cross_strait_records),
                "selected_entries": len(cross_selected_by_key),
            },
            "entries": len(regional_glossary),
            "note": (
                "Rows are restricted to English terms that match the project's "
                "military-medicine concept filters and for which eSaurus or "
                "the supplied cross-strait comparison records region-specific forms."
            ),
        },
        "entries": regional_glossary,
    }
    args.regional_glossary.parent.mkdir(parents=True, exist_ok=True)
    args.regional_glossary.write_text(
        json.dumps(glossary_payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    fields = list(entries[0])
    args.csv.parent.mkdir(parents=True, exist_ok=True)
    with args.csv.open("w", encoding="utf-8-sig", newline="") as stream:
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
            for entry in entries
        )

    print(
        json.dumps(
            {
                "source_rows": (
                    len(source_records)
                    + len(cross_strait_records)
                    + len(pathology_records)
                ),
                "primary_ods_source_rows": len(source_records),
                "cross_strait_source_rows": len(cross_strait_records),
                "pathology_source_rows": len(pathology_records),
                "unique_pairs": len(pair_keys),
                "unique_english_terms": len(all_english_keys),
                "candidates": len(candidates),
                "candidate_counts": candidate_counts,
                "entry_counts": category_counts,
                "ods_entries": len(ods_entries),
                "esaurus_entries": len(esaurus_entries),
                "cross_strait_selected_entries": len(cross_selected_by_key),
                "cross_strait_new_entries": len(cross_new_keys),
                "cross_strait_variation_entries": cross_strait_variation_entries,
                "pathology_selected_entries": len(pathology_selected),
                "pathology_new_entries": len(pathology_new_keys),
                "form_counts": form_counts,
                "regional_matches": regional_matches,
                "regional_variations": regional_variations,
                "source_variation_count": source_variation_count,
                "regional_glossary_entries": len(regional_glossary),
                "output": str(args.output),
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
