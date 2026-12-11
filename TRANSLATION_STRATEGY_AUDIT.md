# Translation Strategy Audit

**Source:** Jeremy Munday, Sara Ramos Pinto, and Jacob Blakesley. 2022.
*Introducing Translation Studies: Theories and Applications*. Routledge.
EBSCOhost. 73-97.

## Purpose

This audit gives every corpus entry a provisional translation strategy based on
the visible English-Chinese pair. It does not modify `data/corpus.json`.

The corpus contains isolated terms rather than translation units in connected
text. Munday et al. also note that procedure boundaries are fuzzy and that a
translation unit may show more than one procedure. Consequently:

- A retained English name, acronym, letter, or figure is coded as direct
  translation by **borrowing**.
- A small number of pairs with clear oblique evidence are assigned a specific
  procedure: transposition, modulation, or equivalence.
- The remaining pairs are direct-translation candidates. Their procedure is
  recorded as **literal or calque** because the isolated term pair usually does
  not provide enough evidence to distinguish those two procedures.
- Pairs whose targets appear semantically unstable are marked **unresolved**.

## Results

| Strategy | Entries |
| --- | ---: |
| Direct | 1,000 |
| Oblique | 5 |
| Unresolved | 2 |
| **Total** | **1,007** |

| Primary procedure | Entries |
| --- | ---: |
| Borrowing | 44 |
| Literal or calque, not separable from surface data | 956 |
| Modulation | 3 |
| Transposition | 1 |
| Equivalence | 1 |
| Unresolved | 2 |

| Confidence | Entries |
| --- | ---: |
| High | 45 |
| Medium | 3 |
| Low | 959 |

The low-confidence count is intentional. It marks entries that require human
judgement rather than hiding uncertainty behind a definitive seven-way label.

## Files

- `data/translation_strategy_audit.csv` - one row per corpus entry, suitable for
  sorting, filtering, and manual review.
- `data/translation_strategy_audit.json` - the same results with corpus counts
  and method metadata.
- `scripts/classify_translation_strategies.py` - reproducible audit generator.

## Recommended Review

Review the five oblique assignments first, then inspect high-frequency source
patterns among the 956 direct-translation candidates. Add new codes when a
repeatable construction, such as a specific adjective-to-noun shift or a stable
idiomatic equivalent, can be documented across several examples.
