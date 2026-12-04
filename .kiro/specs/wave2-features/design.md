# Design — Wave 2 features

All decision logic is reused from the existing modules (`src/legacy/engine.mjs`,
`src/modern/engine.mjs`, `src/compare.mjs`, `src/legacy/parser.mjs`,
`src/table-fingerprint.mjs`). New business logic lives in pure modules with `node:test`
coverage; views only collect input and render via `textContent`.

## A. Table health — `src/table-health.mjs` (pure)
`analyzeTableHealth(table, { maxConditions = 12 })`:
- If `table.conditions.length > maxConditions` → `{ capped: true, conditionCount, maxConditions }`.
- Else enumerate `2^N` combinations. For each, a condition id → 'Y'/'N' map. A rule matches when
  every entry is `-` or `(entry === 'Y') === (value === 'Y')` (identical to the engine). First
  non-ELSE match fires; otherwise ELSE.
- Returns `{ conditionCount, combinations, unreachableRules, elseCombinations, overlaps,
  irrelevantConditions, hasElse }`:
  - `unreachableRules`: non-ELSE rule ids that are never the first match.
  - `elseCombinations`: assignments with no non-ELSE match.
  - `overlaps`: `{ assignment, rules, actions, actionsDiffer }` for combinations with >1 non-ELSE
    match.
  - `irrelevantConditions`: ids where flipping the value never changes the fired action, for any
    assignment of the others.
- Assignments are arrays of `{ id, value }` so the view can humanise condition expressions.
- The view (`decision-table.mjs`) renders a "Table health" card, states the LOGICAL-check caveat,
  and re-renders via the existing `watch` on `[tableStatus, table, analysis]` (so Apply/Reset
  refresh it).

## B. Verify report — `src/verify-report.mjs` (pure, async)
- `MAX_REPORT_BYTES`, `ReportError(code, message)`.
- `parseReport(text)`: JSON.parse (coded `NOT_JSON`), object check (`NOT_OBJECT`), dispatch on
  `reportType` + `schemaVersion` (`UNSUPPORTED`), shallow shape validation (`BAD_SHAPE`).
- `verifyReport(report)` async → `{ kind, reproduced, mismatch | null, checks, notes }`.
  - Table: `parseTable(decisionTable.text)` (coded `BAD_TABLE`), `tableFingerprint` recompute vs
    stored `sha256`.
  - Audit: re-run `runLegacy`/`runModern`/`compareResults`/`assessRisk` on `input`; compare in
    order: table SHA-256, legacy decision, modern decision, comparison status, amountAtRisk,
    overLimitBy, legacy trace, modern trace. First failing comparison → `mismatch { field,
    stored, recomputed }`.
  - Batch: for each `results` row recompute legacy; for `modernSource === 'demo-engine'` recompute
    modern, for `'external'` take the stored decision as given (note added); recompute status and
    `assessRisk` amount; then recompute totals. Compare per-row then totals. `skipped` rows carry
    no input → not verified (note with count).
  - Overflow guard: any recomputed/stored money outside `Number.isSafeInteger` → `mismatch` with a
    clear field rather than throwing.
- Pure: never imports UI, never touches the store or localStorage. The view reads a File with
  `FileReader.readAsText` (size limit, empty-file and semicolon messages) and renders the result.

## C. Tour — `src/ui/tour.mjs`
- A fixed bottom panel (not a full-screen modal) so the described view stays visible; `body`
  gets bottom padding while active so nothing is hidden at 375px. Built with DOM APIs only.
- Steps: `[{ route, title, body }]`. Entering a step sets `location.hash`. For Batch it dispatches
  a `tour:run-batch` CustomEvent; the Batch view loads+runs the sample only when the textarea is
  empty, otherwise runs the user's own text (never overwrites).
- Next / Back / Close buttons; Escape closes; focus moves into the panel on open and back to the
  trigger button on close. A custom-table note is shown instead of hard-coded figures when
  `store.tableSource === 'custom'`.
- Trigger button added to the sidebar; mounted from `app.mjs`.

## D. CSV upload + template — `src/batch-csv.mjs` additions (pure) + `batch.mjs` (view)
- `batchTemplateCsv()` returns a header + example rows (incl. `externalDecision`), designed to
  parse with zero invalid and zero skipped rows.
- `looksSemicolonSeparated(text)` (pure): the first non-empty line splits to one cell by comma/tab
  but several by `;`.
- The view adds a hidden `<input type="file">` ("Choose CSV file") and a "Download template"
  button. The reader strips a leading BOM, enforces `MAX_CSV_BYTES` (1 MB), handles the empty file,
  and shows the semicolon message; it only ever writes into the textarea (nothing is uploaded).

## E. Docs
Update README.md + RU/ES/ZH with concise, identical descriptions of A–D, and set every
test-count claim to the number `node --test` prints after the features land.

## 375px / CSP
New scrollers get `position: relative` (sr-only containment, as in Wave 1). No inline styles,
scripts or `innerHTML`; all text via `textContent`. File reading is local only (FileReader), so
`connect-src 'self'` is unaffected.

## Fixes (round 2)
- `verifyReport(report, { defaultTableText } = {})`: parse the stored table, recompute SHA-256, then
  REBUILD the expected report with `buildAuditReport`/`buildBatchReport` from the stored table + inputs
  (batch: reconstruct transactions from `results`, validating each external `modernDecision` is
  HOLD/SHIP) and deep-compare for the first differing path. Audit ignores `[timestamp,
  analysisRunAt, review]`; batch ignores `[timestamp, inputSource, skipped, totals.skipped]` — the
  constant `note` IS compared. Separately assert `totals.skipped ===
  skipped.length`, and for a `default` source assert `sha256 === tableFingerprint(defaultTableText)`.
  Empty `results` → `status: 'nothing'`. The result gains `status` ('reproduced'|'mismatch'|'nothing')
  and `cannotVerify` (phrases for the UI). `MAX_REPORT_BYTES` raised to 8 MB.
- `MAX_BATCH_ROWS = 10000` (src/batch-csv.mjs): the Batch view caps the rows it runs and says so; a
  report built from the cap stays under `MAX_REPORT_BYTES` (tested).
- Tour: each step has a `target` selector that is scrolled into view (fallback to the route heading);
  step 2's text reflects whether the sample or the user's own text ran; `.tour-panel` is compact at
  ≤560px.
- File choosers: the `<input type=file>` is nested inside its label; `.file-btn:focus-within` shows the
  shared focus ring. The CSV reader rejects NUL-byte (binary) files. The verify status article is fixed
  ("an audit report").
