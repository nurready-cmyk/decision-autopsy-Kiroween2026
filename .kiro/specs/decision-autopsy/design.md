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

## Stage 2 UI (built)
Single-page app, four hash-routed views over the shared cases: Analysis, Decision
Table, Evidence (trace viewer), Test Lab (run cases, review, JSON export). Vanilla ES
modules, no framework, all relative paths (runs under a GitHub Pages subpath).
```
index.html / styles.css        Shell + design system (navy sidebar, printed rule sheet).
src/browser/load-table.mjs     Browser table loader: fetch() then parseTable (mirrors src/node).
src/ui/store.mjs               Tiny pub/sub store; holds engine outputs, never derives decisions.
src/ui/runner.mjs              Calls the real engines + compareResults for analysis and the suite.
src/ui/actions.mjs             Only writer to the store; loads the table, runs analysis/suite.
src/ui/report.mjs              JSON audit report (input, both traces, comparison, review, timestamp).
src/ui/{dom,icons,format,components,storage}.mjs  View helpers; localStorage review persistence.
src/ui/app.mjs                 Boot + hash router.
src/ui/views/{analysis,decision-table,evidence,lab}.mjs
```
The UI never re-implements rules: every decision, trace, and comparison comes from the
Stage 1 modules. Reviews live in `localStorage` and never alter results. Engine logic,
`data/credit-hold.dtable`, and the tests are unchanged. `docs/screenshots/` holds one
image per view.

## Stage 3 deployment (built)
Published as a static site on GitHub Pages (no build step); MIT license added.

## Later additions (built)
- **Batch Check** (`src/batch.mjs`, `src/batch-csv.mjs`, `src/ui/views/batch.mjs`): many orders
  through both engines at once; strict CSV parsing (exactly four cells, quoted cells, tab paste,
  duplicate-id flagging); an optional 5th column `externalDecision` compares the legacy table
  against the user's own system.
- **Active table + live recalculation** (`src/legacy/active-table.mjs`, `src/ui/views/analysis.mjs`):
  one active legacy table drives Analysis, the sheet and Batch Check; Analysis re-runs automatically
  as the input or the table changes. A custom table is dry-run on every shared case before it is
  accepted or persisted.
- **Boundary sweep + report provenance**: a deterministic seeded sweep (`src/boundary.mjs`) and
  JSON reports that record the table source, full text and SHA-256 (`src/table-fingerprint.mjs`,
  `src/ui/report.mjs`).
