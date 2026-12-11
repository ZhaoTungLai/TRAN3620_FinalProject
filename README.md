# MedTerm Frontline

A static bilingual corpus explorer for every unique English–Traditional Chinese
military-connected medical term that passes the documented filters across the
supplied files and eSaurus. Regional variants are metadata on the same word
entry and never count as additional entries.
The site includes three linked, switchable visualizations, seven care domains,
a sortable and exportable data table, inline CN / HK / TW translation tabs, a
codebook, and source notes. Medical treatments and preventive interventions are
classified separately from injuries, diseases, symptoms, and hazardous
exposures. Only the selected visualization is shown at a time. The
`Human check` control in the data grid toggles a visible `Human-checked` badge,
updates the checked filter and CSV export, and persists locally in the browser.

## Preview locally

Double-click `Open MedTerm Frontline.command`, or open `index.html` directly in
a browser. The site now includes `data/corpus-data.js`, so it works without a
local web server.

The optional server workflow remains available:

```bash
python3 -m http.server 8000
```

The explorer uses the embedded corpus when opened directly and falls back to
`data/corpus.json` when served over HTTP.

## Rebuild the corpus

The build script reads all ODS files in the supplied terminology folder:

```bash
python3 scripts/build_data.py
```

To use another folder:

```bash
python3 scripts/build_data.py --input /path/to/ods-folder
```

Inputs:

- `醫學名詞壓縮檔_0.ods`
- `醫學名詞壓縮檔_1.ods`
- `醫學名詞壓縮檔_2.ods`
- `醫學名詞壓縮檔_3.ods`
- `醫學名詞-醫事檢驗名詞壓縮檔_0.ods`
- `兩岸對照名詞-醫學壓縮檔_0.ods` (Taiwan/Mainland comparison)
- `病理學名詞壓縮檔_0.ods` (curated military pathology subset)
- `data/additional_translations.json` (variant-only evidence matched to existing entries)

Outputs:

- `data/corpus.json`
- `data/corpus.csv`
- `data/corpus-data.js`
- `data/regional_glossary.json`
- `data/additional_translations.json`

The script deduplicates by normalized English term, applies boundary-aware
military-relevance filters, and includes every qualifying unique term instead of
sampling. It preserves the source ID, file, row number, source URL, and update
date for each entry.

## Refresh the regional evidence

The regional comparison data combines the supplied Taiwan/Mainland ODS
comparison with the public eSaurus WordPress API:

```bash
python3 scripts/fetch_esaurus.py
python3 scripts/build_data.py
```

`fetch_esaurus.py` stores all retrieved eSaurus entries in
`data/regional_variants.json`. The current build contains 1,007 entries:
952 supplied-ODS terms and 55 additional eSaurus terms.
The build script also creates:

- `data/regional_glossary.json` — 41 military-connected comparison rows with
  different preferred forms across Mainland China, Hong Kong, or Taiwan.
- a `regional` evidence field inside `data/corpus.json` for matched terms.

The site reports a region only when eSaurus labels the form as standardized or
widely used, or when the supplied Taiwan/Mainland comparison explicitly lists
it. A missing Hong Kong label is displayed as "no form labeled", not as proof
that the form is unused.

The cross-strait export contains 885 rows. A curated set of 10 terms with a
clear operational-care rationale is used: five add entries and five enrich
existing entries. Unrelated medical rows and broad keyword false matches such
as "septic tank" are excluded.

The pathology export contains 7,283 rows. A curated set of 27 battlefield,
ballistic, chemical, radiological, frostbite, and trench-related terms is used.
Two overlap with existing sources, so 25 unique entries are added.

Across the ODS files, 159 existing English entries have a different Chinese
translation in at least one overlapping source. These forms are stored as
`source_variants` and shown through compact “Other translations” tabs.
Selecting a tab updates the Source ID link to that source record. Variants do
not create additional word entries.

## Add translation variants

The psychology exports are variant-only sources. They are matched to existing
entries by normalized English term and never add unmatched rows to the
corpus:

```bash
python3 scripts/collect_psychology_variants.py
python3 scripts/build_data.py
```

The collector reads the two psychology terminology exports and the psychology
Taiwan/Mainland comparison. The current import checked 15,976 source rows,
matched 25 existing entries, and added source and regional translation forms
without changing the 1,007-entry corpus count.

## Deploy to GitHub Pages

1. Create a public GitHub repository.
2. Upload the contents of this folder, keeping `index.html` at the repository
   root.
3. Open **Settings → Pages**.
4. Choose the `main` branch and `/ (root)`.
5. After GitHub publishes the site, open the generated URL and test search,
   filters, chart clicks, language switching, table sorting, and CSV export.

## Before submitting

- Complete the required personal spot checks. Reviewed entries are listed in
  `data/human_checks.json`; run `scripts/sync_human_checks.py` after changing
  that list to update the JSON, JavaScript, and CSV outputs together.
- The current data marks 70 reviewed entries as `human_checked = yes`. Import
  a new checked export with `python3 scripts/import_human_checks.py`, then run
  `python3 scripts/sync_human_checks.py` to update all public outputs.
- Confirm the project framing and codebook definitions in your own voice.
- Check the source repository's current terms of use before public
  redistribution.
- Test every URL parameter and the mobile layout on the published site.

## Main files

- `index.html` — interactive corpus explorer
- `codebook.html` — domain and surface-form rules
- `ai-use.html` — bilingual AI use declaration and human-check status
- `sources.html` — sources, attribution, and method notes
- `learning-report.html` — learning report and embedded report figures
- `Open MedTerm Frontline.command` — double-click launcher for macOS
- `assets/explorer.js` — filters, visuals, table, and URL state
- `assets/styles.css` — responsive visual design
- `assets/report/` — report screenshots extracted from the supplied Word document
- `data/regional_variants.json` — cached public eSaurus regional evidence
- `data/regional_glossary.json` — filtered 41-entry regional comparison set
- `data/additional_translations.json` — matched variant-only ODS evidence
- `data/human_checks.json` — persistent reviewed-term list
- `scripts/build_data.py` — reproducible corpus builder
- `scripts/collect_psychology_variants.py` — psychology variant matcher
- `scripts/import_human_checks.py` — checked-export importer
- `scripts/sync_human_checks.py` — checked-state synchronizer
- `scripts/fetch_esaurus.py` — public regional terminology importer

Older report and standalone-region pages are preserved with non-served
`.disabled` extensions in `archive/`.
