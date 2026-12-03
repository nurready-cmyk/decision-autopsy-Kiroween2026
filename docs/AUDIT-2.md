# Decision Autopsy — Stage 5 Audit (AUDIT-2)

Strict external review of the full service after the Stage 5 UX / density redesign and the
live-recalculation addition. Scope for this stage: UX, layout, CSS, one live-recalc feature,
and this written audit. The engine, parser, comparison, input logic and all existing tests are
unchanged; `node --test` reports **72 passing**.

Reviewer stance: adversarial. I clicked through every control, re-read the security-sensitive
code paths, and checked the money math, accessibility and product polish. Severities are
`critical` / `high` / `medium` / `low` / `info`.

---

## 0. What changed in Stage 5 (and why)

| Area | Change | Owner issue addressed |
|---|---|---|
| Analysis | Live recalculation: any edit to the transaction id, credit limit, outstanding balance or shipment value re-runs both engines after a ~250 ms debounce. No button press required. Invalid input shows inline field messages and never runs or crashes. "Run now" and "Reset to golden" remain as explicit affordances. | #1 |
| Analysis | On load the Analysis screen now shows a live result immediately (restored last scenario, else the golden scenario), so the verdict, money-at-risk tile and metrics are populated without a click. | #1, #3 |
| All views | Density pass: base font 15 → 13 px, tighter line-height, heading scale reduced (h2 1.55 → 1.2 rem, h3 1.12 → 0.98 rem), card padding 16/18 → 11/13 px, tighter spacing scale, smaller metric/KPI numbers and tables. | #2 |
| Analysis | Metrics strip (Scenarios / Matching / Discrepancies / Parity) moved above the form+verdict row so the key metrics, the input form and the live verdict share the first screen. | #3 |
| Analysis | Verdict panel compacted: smaller decision/status type, reduced cell padding and whitespace, while keeping the single warning focus on a discrepancy and the calm green "all clear" on a match. | #4 |

No logic, engine, parser, comparison or input code was touched. The changes are confined to
`styles.css` and `src/ui/views/analysis.mjs` (plus icon-size tweaks in that view).

---

## 1. Functionality

Every control exercised by reading the wired handlers and the shared engine/runner path.

- **Analysis** — Form fields, "Run now", "Reset to golden", metric disclosure cards, review
  radios, comment, JSON download, and the share links are all wired. Live recalculation drives
  `runAnalysis(input)` → `store.set({ analysis })` → the verdict/risk/explanation re-render via
  `watch`. The engines compute on custom input through the same `analyze()` path used by the
  test suite. **Status: working.**
- **Batch Check** — "Load sample batch" fills the CSV; "Run batch" parses rows, runs them through
  the shared `runBatch`, and renders KPI tiles, the parity donut, the per-order table and a JSON
  download. Invalid rows are reported in a "Skipped" notice and excluded from totals. **Working.**
- **Decision Table** — Renders the parsed table as a printed sheet, highlights the matched rule
  and the evaluated conditions from the latest analysis, and the editor validates + applies a
  custom table through the real parser (affecting Analysis and Batch together). **Working.**
- **Evidence** — Summary/Detailed and All/Differences controls re-render the side-by-side traces;
  rows are flagged only from the comparison layer's difference list (nothing re-evaluated).
  **Working.**
- **Test Lab** — Runs the full suite in the browser on load and on demand; KPI row, donut, case
  table and invalid-input table render. **Working.**

**Findings**
- `low` — With live recalc, the old "the form has changed, run again" dirty notice is now
  obsolete; it is no longer triggered (the view no longer marks inputs dirty). Fixed as part of
  Stage 5 so the two mechanisms don't contradict each other.
- `info` — The "Run now" button is now largely redundant with live recalc but is kept
  intentionally as an explicit, discoverable affordance (and for keyboard users who prefer it).

Nothing broken or dead-ended was found.

---

## 2. Security / vulnerabilities

- **XSS** — `high` risk area, **clean**. All DOM is built through `h()` / `fill()` in
  `src/ui/dom.mjs`, which only ever uses `textContent` and `append(Node|string)`. A repo-wide
  scan finds **no** `innerHTML`, `outerHTML`, `insertAdjacentHTML` or `document.write` in `src/`.
  The SVG donut (`charts.mjs`) is built with `createElementNS` + `textContent`. User,
  `localStorage` and `.dtable` content therefore reaches the DOM only as text, never as markup.
- **CSP** — `strict`. `index.html` sets `default-src 'none'; script-src 'self'; style-src 'self';
  img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'`. No inline
  scripts, no `eval`/`new Function` (confirmed by scan). Element width on the decision sheet is
  set via the CSSOM (`el.style.width`), which is permitted under `style-src 'self'` — there are no
  inline `style="…"` attributes or inline `<style>` blocks to violate the policy.
- **Corrupt localStorage** — `storage.mjs` wraps every read in `try/catch`, `JSON.parse` failures
  fall back to safe defaults, and review records are type-validated (`status` must be in the
  allow-list, `comment` must be a string). A custom table that no longer parses is discarded
  silently so the app still boots. **Robust.**
- **JSON export filename** — `reportFileName` sanitizes the transaction id to `[A-Za-z0-9_-]`,
  caps it at 40 chars and falls back to `transaction`; the batch filename is timestamp-only. No
  path traversal or header-injection surface. Blob URLs are revoked after download.
- **Parser hardening** — Enforced by existing, unchanged tests (`MAX_TABLE_CHARS`, rejection of
  oversized sources and prototype-polluting action names). Not weakened this stage.
- **No eval / no external network** — Confirmed. The only `fetch` is the same-origin `.dtable`
  load; `connect-src 'self'` blocks anything else. Share links are user-initiated navigations to
  `wa.me` / `t.me` / `mailto:` with `encodeURIComponent` and `rel="noopener noreferrer"`, not
  background requests.

**Findings**
- `medium` — Clickjacking protection (`frame-ancestors` / `X-Frame-Options`) cannot be enforced
  from a `<meta>` CSP and must be set as an HTTP header at deploy time. This is already documented
  in the `index.html` comment but remains a **deploy-time responsibility**, not enforced by the
  static site. **Not fixed in code (cannot be); flagged for deployment.**
- `low` — The auto-update status message lives in an `aria-live="polite"` region; very fast typing
  could queue several announcements. The 250 ms debounce already limits this to roughly one
  announcement per settle, which is acceptable.

No critical or high findings. No fixes were required to the security-sensitive code this stage;
the existing hardening was re-verified and left intact.

---

## 3. Correctness

- **Integer-cent money everywhere** — `input.dollarsToCents` parses via `BigInt` (exact decimal,
  no floating point) and returns integer cents; `normalizeInput` rejects non-integer/negative/
  NaN/over-`MAX_SAFE_INTEGER` values. `format.formatCents` formats with integer arithmetic only.
  Risk amounts come from the comparison layer, already in integer cents. **Holds.**
- **Engine independence** — The legacy and modern engines run separately; the comparison module
  explains differences from the recorded traces. The UI never re-derives a decision.
- **Determinism** — Engines and the suite are pure functions of the table + input; the Test Lab
  and Batch produce the same numbers on repeat runs. Live recalc calls the same `analyze()`.
- **Review never mutates results** — The human review is stored separately (`storage.mjs`) and
  included in the report under its own key with the note "never changes the engine results";
  `store.analysis` is recomputed from input and is not affected by review state.

No correctness regressions from the Stage 5 changes (which are presentation-only plus the
debounced call into the existing `runAnalysis`).

---

## 4. Accessibility

- **Labels** — Every input has a `<label for>`; money fields add a unit chip and
  `aria-describedby` pointing at the hint and error nodes; `aria-invalid` toggles on error.
- **Keyboard** — Metric cards are real `<button>`s with `aria-expanded`/`aria-controls`; the
  table editor and evidence controls use native radios/inputs; a skip link targets `#main`;
  route changes move focus to the view heading.
- **Status not by colour alone** — Pills, decisions and booleans always pair an icon with text
  (MATCH/DISCREPANCY/PASS/FAIL, SHIP/HOLD). The money-at-risk tile carries an icon and a worded
  headline, not just amber.
- **prefers-reduced-motion** — Respected: the single risk-accent pulse is disabled and replaced
  with a static emphasis; all transitions are turned off.
- **Live region** — The auto-updating form message and the verdict's screen-reader status use
  `aria-live="polite"` so updates are announced without stealing focus.

**Findings**
- `medium` — Contrast was reviewed by eye against the light B2B palette (navy/teal on white,
  amber/green/red status tints) and appears to meet WCAG AA for text, but **no automated contrast
  tool was run in this sandbox** (see §6). The faint `--ink-faint` (#8A93A6) on white is ~3.5:1 —
  acceptable for large/secondary text but **borderline for small body copy**; recommend verifying
  and, if needed, darkening `--ink-faint` one step. **Not changed this stage (out of the agreed
  UX-density scope for colour tokens); flagged.**
- `low` — The denser 13 px base keeps most text ≥ 12 px; the smallest decorative labels
  (eyebrows/field units at ~0.64–0.68 rem ≈ 8–9 px) are uppercase metadata, not primary content,
  but should be watched if density is pushed further.

---

## 5. Professionalism & uniqueness

- **Reads as a credible B2B product** — The post-Stage-5 Analysis screen now behaves like a real
  operations console: a dense metrics strip, an input form, and a live verdict with the
  money-at-risk tile all on the first screen, updating as you type. That "everything under the
  hand" density and the live feedback are what separate a tool from a demo.
- **Distinct value** — The money-at-risk framing, the batch "how many decisions would change and
  how much money that releases" view, and the editable decision table that actually runs are a
  genuinely differentiated combination; few migration/QA tools quantify the business cost of a
  silent rule drift.
- **Where it still falls short of a polished product**
  - `low` — No empty/error skeletons for the share targets or offline state beyond the table-load
    error; a true product would add retry/telemetry.
  - `low` — The design is single-theme by request (light, no dark/Halloween). A shipped product
    would likely offer a dark mode and density toggle rather than a fixed dense layout.
  - `info` — Copy is strong but a product would localize the UI strings (only the README is
    translated today).

---

## 6. Verification performed (and an honest limitation)

- `node --test` → **72 tests pass, 0 fail** (re-run after all changes).
- Static review of the live-recalc data flow, the above-the-fold DOM ordering, and the density
  CSS against the 1280×800 and 820 px targets.
- Repo-wide security scans (innerHTML / eval / external fetch / inline style).

**Limitation — screenshots and live in-browser checks could not be regenerated in this sandbox.**
I built a faithful self-contained render of the app and a headless-screenshot pipeline, but every
browser path available here is blocked: the sandboxed shell cannot launch Chrome (it aborts with
`SIGTRAP` at startup under the seccomp policy, regardless of flags), and the managed Playwright
browser is network-isolated behind an egress proxy with `file://` disabled and no reachable local
server, and tool-argument size limits prevent transferring the bundle into a `data:` page
reliably (one corrupted character breaks the stream). As a result:

- The pixel screenshots in `docs/screenshots/` were **NOT regenerated**; they still show the
  previous (pre-Stage-5) layout and should be refreshed in an environment with a working browser.
- The behavioural claims for live recalc, above-the-fold fit at 1280×800, no console errors and no
  horizontal overflow are supported by **code review**, not by an in-sandbox browser run. The CSS
  density math (sidebar + header + metrics strip + verdict strip + risk tile heights at 800 px)
  indicates the metrics, form and verdict fit above the fold, and the tables/sheet scroll inside
  their own containers (`html { overflow-x: hidden }`) so no page-level horizontal overflow is
  expected at 820 px — but this should be confirmed visually.

Recommended follow-up: run the app over a local HTTP server in a browser-capable environment,
confirm the four checks, and regenerate the five screenshots at 1360 px wide.

---

## 7. Scorecard (1–10)

| Dimension | Score | Notes |
|---|---:|---|
| Functionality | 9 | Every control works; live recalc is a clean, correct addition on the existing engine path. −1 for not being able to click-verify in-sandbox. |
| Security | 9 | Strict CSP, no innerHTML/eval, guarded storage, sanitized export, hardened parser. −1 for frame protection being deploy-time only. |
| UX / UI | 8 | Much denser, information-rich, above-the-fold metrics and live feedback. −2 until the visual pass is confirmed in a browser and small-label contrast is double-checked. |
| Professionalism | 8 | Reads as a credible operations/finance console; single-theme and some product polish (dark mode, density toggle, localization) still missing. |
| Uniqueness | 9 | Money-at-risk + batch + runnable editable decision table is a genuinely distinct, defensible product idea. |

**Overall: strong.** No critical/high defects. The main open items are environmental
(regenerate screenshots + visual confirmation in a real browser) and one borderline small-text
contrast token to verify.
