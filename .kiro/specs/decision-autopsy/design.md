# Design — Decision Autopsy

## Module map (built in Stage 1)
```
data/credit-hold.dtable     Decision table, DETAB-inspired. Source of truth.
src/input.mjs               normalizeInput -> frozen integer-cent object; InputError.
src/legacy/parser.mjs       parseTable(text) -> frozen table; TableParseError (coded, line no).
src/legacy/engine.mjs       runLegacy(table, input) -> {decision, trace}.
src/modern/engine.mjs       runModern(input) -> {decision, trace}. Defect; no legacy import.
src/compare.mjs             compareResults(legacy, modern) -> {status, differences, explanation}.
src/cases.mjs               CASES (12) + INVALID_CASES. Shared by tests and future Test Lab.
src/node/load-table.mjs     Node-only fs loader (tests). Browser uses fetch() instead.
test/parser.test.mjs        Parser valid + each malformed case.
test/engines.test.mjs       Cases, boundaries, order, ELSE, traces, determinism, independence.
```

## Decision table
- **Computed:** `EXPOSURE = OUTSTANDING-BALANCE + SHIPMENT-VALUE`.
- **C1:** `EXPOSURE GT CREDIT-LIMIT`  **C2:** `OUTSTANDING-BALANCE GT CREDIT-LIMIT`.
- **Rules (first match wins, left to right):**
  | C1 | C2 | Rule | Action | Meaning |
  |----|----|------|--------|---------|
  | Y  | Y  | R1   | HOLD   | balance alone already over the limit |
  | Y  | N  | R2   | HOLD   | shipment pushes exposure over (e.g. GOLDEN) |
  | N  | N  | R3   | SHIP   | within the limit |
  | N  | Y  | ELSE | HOLD   | logically impossible; documented fail-safe |

## Engine contract
Both engines return `{decision, trace}` where `trace = {fieldsRead, computed:[{name,
expression, operands, result}], conditions:[{id, expression, actualValues, result}],
matchedRule, action}`. The legacy engine resolves operands against the parsed table,
recording every field it reads; the modern engine records that it never reads
shipment value.

## Comparison
Diffs the two traces field by field. `status` is MATCH/DISCREPANCY based only on the
decisions. Each difference carries a `category` ("supporting" on MATCH, "discrepancy"
on DISCREPANCY). The explanation concatenates per-kind generic templates, so it
describes whatever the traces differ on rather than this specific bug.

## Portability
Business modules import only each other and standard JS. `src/node/load-table.mjs` is
the single module using `node:fs`; the Stage 2 browser build replaces it with `fetch()`.

## Stage 2 UI (planned, not built)
Single-page app, four views over the shared cases: Analysis, Decision Table, Evidence
(trace viewer), Test Lab (run cases, review, JSON export). Loads the table via `fetch()`.

## Stage 3 deployment (planned, not built)
Static GitHub Pages deploy; MIT license.
