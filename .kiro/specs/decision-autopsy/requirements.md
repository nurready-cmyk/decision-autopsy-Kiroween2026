# Requirements — Decision Autopsy

## Purpose
Resurrect a legacy decision-table credit-hold system, run it beside a modern
rules-engine replacement that carries a deliberate migration defect, and show and
explain where they diverge from traces recorded during execution.

## Glossary
- **Exposure (correct):** outstanding balance + shipment value.
- **HOLD/SHIP rule:** HOLD only if exposure > credit limit. Equal to the limit means SHIP.
- **Money:** integer cents throughout.
- **PASS/FAIL:** an engine returned its expected decision for a case.
- **MATCH/DISCREPANCY:** the two engines agree (MATCH) or not (DISCREPANCY) on a case.

## Functional requirements
1. **Legacy engine** interprets a plain-text decision table. The table is the only
   source of decision logic; no decision is hardcoded in the engine.
2. **Decision table** (`data/credit-hold.dtable`) is 1960s-DETAB-inspired: condition
   stubs/entries (Y/N/-), action stubs/entries (X/.), rule IDs (R1..), documented
   evaluation order, and an ELSE column as a completeness fail-safe.
3. **Parser** takes a string (no file access), validates syntax and semantics, and
   throws explicit, coded errors for malformed tables (unknown condition, missing
   action, rule with zero or multiple actions, bad entry symbol, and more).
4. **Modern engine** reproduces the migration defect: exposure = outstanding balance
   only (shipment value ignored). It must not import or read from `src/legacy/`.
5. **Shared input** validates and normalizes to a frozen object of integer cents.
   Rejects missing, negative, non-numeric, non-integer-cent, and above-MAX_SAFE values.
6. **Traces** are recorded during execution (never reconstructed): fields read,
   computed values, condition outcomes, matched rule, action. Legacy trace shows it
   read outstanding balance and shipment value; modern shows shipment value unread.
7. **Comparison** is deterministic: compares decisions, fields read, computed values,
   and condition outcomes; returns MATCH/DISCREPANCY, a difference list, and an
   explanation assembled from generic templates (not fixed to this specific defect).
   On MATCH, trace differences are labelled "supporting differences", not discrepancies.
8. **Shared cases** (`src/cases.mjs`) drive Node tests now and the browser Test Lab
   later. Twelve cases yield 10 MATCH and 2 DISCREPANCY (GOLDEN, ONE_CENT_OVER).
   Invalid-input cases are exported separately.

## Non-functional requirements
- Vanilla JS ES modules (`.mjs`), no dependencies, no `package.json`.
- Business modules run unchanged in Node and the browser (no Node APIs). File access
  lives only in `src/node/`; the browser will use `fetch()` then `parseTable`.
- Tests run with `node --test`.
