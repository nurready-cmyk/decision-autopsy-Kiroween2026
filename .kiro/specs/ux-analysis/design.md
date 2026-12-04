# Design — Analysis screen redesign (UX only)

Scope is two files: `src/ui/views/analysis.mjs` (markup/structure) and `styles.css` (the
Analysis block + responsive rules). No business module, engine, comparison, report helper or
test file is touched.

## Structure

`mountAnalysis(section)` builds a single column:

1. `viewHeader` (unchanged helper).
2. **Inputs row** — `scenarioForm()`, re-marked as a compact `.scenario-row`. Same inputs,
   validation, debounced live run and "reset to golden". Per-field hints become screen-reader
   only (kept for `aria-describedby`) so the row stays quiet.
3. **Verdict card** (`.card.verdict`) — reactive, re-rendered by `renderVerdict` on
   `[tableStatus, analysis, inputsDirty]`. Keeps the `.verdict` class for the tour (E1). Holds:
   hero, the two decision cards, the equation + cause sentence, and the two actions.
4. **Details** — one persistent `<details class="disclosure analysis-details">`, mounted once so
   its stateful children are not rebuilt on every analysis. Body contains:
   - a reactive `detailsDynamic` region (full explanation, supporting/technical differences,
     share row, rule names + timestamps + "edit values"/evidence/table links);
   - the persistent Review card (`mountReview`, status + comment + save only — the download
     button moves to the main actions);
   - the persistent demo suite metrics block (`metricsBlock`).

## Hero / cards / equation

- `riskState(a)` → `'risk' | 'match' | 'diff'` from `a.comparison.status` and
  `a.risk.amountAtRisk` (from the tested risk layer; never recomputed in the UI).
- Hero: `formatDollars(a.risk.amountAtRisk)` for RISK (danger box, the one coloured box);
  "No money at risk" for MATCH/DIFF (neutral, calm).
- Cards: `a.legacy.decision` / `a.modern.decision` via the shared `decisionLabel`. A `notEqual`
  icon when they differ, an "equal" mark when they agree. The new-system card carries the danger
  accent only in the RISK state (B2).
- `buildEquation(a)` returns the equation data **only** when the traces support it (D2):
  - a `computed-value` difference (e.g. `exposure`) and a `field-read` difference where legacy
    read a field the modern engine did not;
  - the un-read field is one of the two operands of the legacy computed value;
  - the other operand equals the modern computed result, the operands sum to the legacy result,
    and `legacyResult − modernResult === missingValue`.
  It exposes `{ terms, legacyTotal, modernTotal, missing, limit, overLimitBy }`, all pulled from
  `a.legacy.trace.computed`, `a.input.creditLimit` and `a.risk.overLimitBy`. If any guard fails
  it returns `null` and only the cause sentence is shown.
- Cause sentence: `rootCauseSentence(a)` (existing, trace-derived, unchanged).

## Report download from the main actions

A small `reviewController = { input, fingerprint, review }` is updated by `mountReview`. The main
"Download report" button reads the current review (preferring the in-memory controller when it
matches the analysed input + fingerprint, else `loadReview`) and calls the unchanged
`buildAuditReport` / `reportFileName` / `downloadJSON`. It is disabled while `inputsDirty` is set.

## CSS

New `.scenario-row`, `.hero`, `.decision-cards`, `.equation`, `.cause`, `.verdict-actions`,
`.analysis-details` blocks replace the old `.analysis-grid` / `.risk-tile` / `.root-cause` /
`.verdict-strip` presentation. One accent (danger) only on `.hero.is-risk` and the accented new
card. Responsive: compact row wraps and hero drops to ~48px below 560px; at 1280×800 the collapsed
Details keeps hero + cards + cause above the fold.
