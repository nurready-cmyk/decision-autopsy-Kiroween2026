# Decision Autopsy — Stage 2.5 Independent Audit

Reviewer perspective: security engineer, senior JS reviewer, and Kiroween 2026 judge.
Scope: static client-side app (vanilla ES modules, no dependencies). Reviewed `.kiro/specs`,
`.kiro/steering`, all `src/`, `data/credit-hold.dtable`, `test/`, `index.html`, `styles.css`,
and `docs/screenshots/`. The golden flow and every fix were re-verified in a headless browser
over HTTP, and `node --test` was run after each change.

**Test result:** `node --test` → **59 tests, 59 pass, 0 fail** (48 before the audit; +11 added).

---

## A. Security findings

| # | Severity | Finding | Status |
|---|----------|---------|--------|
| A1 | High | Inline event handler `onerror="…"` on the module `<script>` in `index.html` (an inline handler; incompatible with a strict CSP). | **Fixed** |
| A2 | High | No Content-Security-Policy at all. | **Fixed** |
| A3 | Medium | Inline `style` attributes on `<col>` elements would force `style-src 'unsafe-inline'`. | **Fixed** |
| A4 | Medium | Parser had no source-size limit and no explicit prototype-pollution guard. | **Fixed** |
| A5 | Low | localStorage read path for corrupted/hostile JSON. | Already safe — no change |
| A6 | Low | JSON export filename built from the transaction ID. | Already safe — no change |
| A7 | Info | No HTML-injection sinks; no `eval`/`new Function`/inline scripts; no external network. | Confirmed clean |

### Details and fixes

**A1 — inline event handler (High, fixed).** `index.html` set the boot error state through an
inline `onerror` attribute on the module script. Inline handlers are blocked by a strict CSP and
are disallowed by policy. Removed the attribute. Boot failure is now surfaced by a static,
always-visible hint inside `#boot` (advising to serve over HTTP rather than `file://`); on a
successful boot the whole `#boot` node is removed by `app.mjs`, so the hint disappears.

**A2 — Content-Security-Policy (High, fixed).** Added a strict policy as a `<meta http-equiv>`:

```
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:;
connect-src 'self'; base-uri 'none'; form-action 'none'
```

- `script-src 'self'` — no inline/eval script; ES modules load from this origin only.
- `style-src 'self'` — the external stylesheet only; achievable because the one source of inline
  styles (A3) was removed.
- `img-src 'self' data:` — allows the inline `data:` SVG favicon.
- `connect-src 'self'` — the only runtime fetch is the same-origin `data/credit-hold.dtable`.
- `base-uri 'none'`, `form-action 'none'` — defense-in-depth for a page that never navigates away.

Verified in a headless browser: the app boots, the table loads, the golden analysis runs, and the
blob-based **JSON audit report download still works** — with **zero CSP violations and zero console
errors**. Note: `frame-ancestors` is intentionally omitted because it is ignored inside a `<meta>`
CSP; clickjacking protection should be added as an HTTP header (`frame-ancestors` /
`X-Frame-Options`) at deploy time. This is called out again under "What remains".

**A3 — inline styles (Medium, fixed).** The printed rule sheet set `<col style="width:…ch">`
inline, which would have required `style-src 'unsafe-inline'`. Replaced with a `col(width)` helper
that sets `el.style.width` via CSSOM (not governed by `style-src`), so the policy stays `'self'`.

**A4 — parser hardening (Medium, fixed).** `parseTable` now:
- rejects sources larger than `MAX_TABLE_CHARS` (256 KB) with a coded `TOO_LARGE` error, so a
  runaway/hostile table cannot exhaust memory;
- rejects table-controlled names that resolve to `__proto__`, `prototype`, or `constructor`
  (coded `FORBIDDEN_NAME`) for operands, `COMPUTE` names, and action names.

This was **not previously exploitable** — value lookups already use `Map`/`Set`, operand tokens are
constrained to `^[A-Z][A-Z0-9-]*$` (so `__proto__` is impossible), and names only ever become object
*values*, never keys on a shared prototype — but the guard is added as defense-in-depth per the audit
brief. Covered by new parser tests.

**A5 — localStorage robustness (Low, already safe).** `storage.mjs` wraps every `JSON.parse` in
try/catch with a fallback; `loadReview` validates `status` against an allow-list and `comment`
against `typeof === 'string'`; `saveReview` ignores non-object stores; `loadLastInput` is re-validated
through `normalizeInput` inside a try/catch before use. Hostile values cannot crash the app, and
review text only ever reaches the DOM through `textContent`/`<textarea>.value` — no markup injection.
No change required.

**A6 — export filename (Low, already safe).** `reportFileName` sanitizes the transaction ID with
`replace(/[^A-Za-z0-9_-]+/g, '-')`, caps it to 40 chars, and falls back to `transaction`. No path
traversal, extension spoofing, or separator injection is possible. No change required.

**A7 — injection / code-exec / network (Info, confirmed clean).** Repo-wide search found **no**
`innerHTML`, `insertAdjacentHTML`, `outerHTML`, `document.write`, `eval`, or `new Function`. All DOM is
built with `document.createElement`/`createElementNS` and `textContent` via the `h()`/`fill()` helpers
in `dom.mjs`. The only network activity is the same-origin `fetch()` of the decision table.

---

## B. Correctness findings

| # | Severity | Finding | Status |
|---|----------|---------|--------|
| B1 | — | `dollarsToCents` must avoid floating-point multiplication. | Already correct — **tests added** |
| B2 | — | Engine independence, determinism, review never mutates results. | Confirmed |

**B1 — `dollarsToCents` (tests added).** The implementation already uses exact `BigInt` decimal
arithmetic (parse integer and fractional parts, `×100n`, pad cents), so there is no floating-point
multiplication. Added `test/input.test.mjs` with the required cases, all passing:

| Input | Expected |
|-------|----------|
| `"19.99"` | `1999` |
| `"0.1"` | `10` |
| `"1,000.50"` | `100050` |
| `"$92,000"` | `9200000` |
| `"4.70"` | `470` (float trap: `4.70*100 = 469.999…`) |
| `"12.345"` | rejected `NON_INTEGER` |
| `"-5"` | rejected `NEGATIVE` |
| `"1e5"` | rejected `NON_NUMERIC` |
| `""` | rejected `MISSING` |
| `"abc"` | rejected `NON_NUMERIC` |
| `"90071992547409.92"` | rejected `TOO_LARGE` (one cent over `MAX_SAFE_INTEGER`) |

**B2 — independence / determinism / review (confirmed).**
- *Independence:* `src/modern/engine.mjs` imports only `src/input.mjs`. Existing tests statically walk
  the modern import graph asserting nothing matches `/legacy/i`, and re-run the modern engine with
  `src/legacy` physically absent. Steering (`tech.md`) enforces the rule. ✔
- *Determinism:* both engines are pure (no `Date`/`random`); `compareResults` sorts its field/key
  iteration. The determinism test (same input twice → deep-equal output) passes. ✔
- *Review never mutates results:* the store holds engine outputs as produced and never derives
  decisions; reviews live in `localStorage` keyed by the exact scenario; the audit report carries an
  explicit note. Confirmed in-browser — editing the review does not change the verdict. ✔

---

## C. Code quality & accessibility (report-only; out of the "fix now" scope)

- **aria-live on the verdict (Medium a11y, not fixed):** the verdict is re-rendered with `fill()`,
  which replaces the `sr-only role="status"` node together with the content. A screen reader may not
  reliably announce the new decision because the live region is recreated rather than updated.
  Recommendation: keep one persistent `aria-live="polite"` region outside the re-rendered subtree.
- **Status color contrast (pass):** computed WCAG contrast for the status text on its tinted
  background — green `#216844` on `#E8F3EC` ≈ **5.9:1**, red `#9B332E` on `#FBEBEA` ≈ **6.2:1** — both
  exceed the 4.5:1 AA threshold for normal text. Color is also never the only signal: every status
  pairs an icon with a text label (MATCH/DISCREPANCY, PASS/FAIL, TRUE/FALSE). ✔
- **Keyboard/focus:** skip link, `:focus-visible` rings, heading focus on route change, and a
  focusable scroll region for the wide sheet are all present and sensible. ✔
- **Minor:** `lab.mjs` re-declares a local `svg()` namespace helper that duplicates the one in
  `icons.mjs`; worth consolidating. No debug/`console.*` leftovers were found. Dead boot CSS was
  removed as part of A1.

---

## UI fixes requested from the screenshots

- **Decision Table "Rule R2 applied □ HOLD" missing-glyph box — Fixed.** The run-result code already
  renders an SVG arrow icon (`icon('arrowRight')`); the committed screenshot was **stale** and predated
  that polish. Verified in-browser that the element renders three SVG icons (check → arrow → HOLD) with
  no literal arrow character, and **regenerated the screenshot**, which now shows "Rule R2 applied → HOLD".
- **Analysis EXPLANATION showed raw cents (`10700000`) — Fixed.** Added an optional `formatValue` hook
  to `compareResults`; the UI (`runner.analyze`) now formats money as dollars in the business-facing
  explanation (`$107,000.00`, `$92,000.00`), consistent with the Evidence screen, and the note was
  updated to "Amounts are shown in dollars." The structured `differences` list and comparison
  determinism are unchanged, so all Node tests still pass (the formatter defaults to identity).
- **Test Lab invalid-input "Result" pill overflow — Fixed.** The long label "PASS · rejected as
  expected" was shortened to "PASS"; the meaning is still carried by the Expected and Legacy/Modern
  ("Rejected: CODE") columns and the card lede.
- **Sidebar "Credit-hold migration" vs product "Decision Autopsy" — intentional, left as-is.**
  "Decision Autopsy" is the product/tool (header brand, `<title>`, tagline). The sidebar's *Project*
  field names the specific migration under analysis. The two labels describe different things and are
  coherent; no change.

---

## What remains (not in this stage's scope)

- **Stage 3 deployment** (`tasks.md` #8): publish to GitHub Pages and add an MIT `LICENSE`. Judges
  need a live URL; today the app only runs from a local HTTP server.
- **Clickjacking header:** add `frame-ancestors`/`X-Frame-Options` as an HTTP response header at
  deploy time (cannot be expressed in a `<meta>` CSP).
- **aria-live** persistent region for the verdict (see C).

---

## D. Hackathon scorecard — Kiroween 2026, "Resurrection"

Scores are 1–10 with repo evidence.

| Criterion | Score | Evidence |
|-----------|:----:|----------|
| Idea originality | 8 | Resurrects a 1960s DETAB-style decision table (`data/credit-hold.dtable`, table-driven `legacy/engine.mjs`) and runs it beside a modern rules engine to expose a silent migration defect. The "Decision Autopsy" framing is distinctive. |
| Resurrection fit | 9 | Directly on-theme: a legacy decision system is brought back to life and made to testify against its replacement. The whole premise is resurrection. |
| Technical implementation | 8 | Clean module boundaries; no hardcoded decisions (engine interprets the parsed table); traces recorded during execution; deterministic comparison from generic templates; exact integer-cent math via `BigInt`; frozen immutable structures; shared cases drive both Node tests and the browser Test Lab; vanilla ESM runs unchanged in Node and the browser. 59 passing tests. Loses points only for pending deployment and the aria-live gap. |
| Design & UX (from screenshots) | 8 | Polished B2B SaaS shell; the signature "green-bar printed rule sheet" is a memorable visual; consistent icon-plus-text status system; clear four-view narrative (Analysis → Decision Table → Evidence → Test Lab); donut parity chart. Dense tables and minor a11y gaps hold it just below top marks. |
| Business value | 7 | Targets a real, costly problem — silent decision changes during legacy→modern migrations — with an auditable report, human sign-off, and PASS/MATCH framing. Currently demonstrated on one domain (credit-hold); the pattern generalizes but isn't yet shown doing so. |
| Kiro usage (specs/steering/tasks/PRs) | 8 | Complete spec set (requirements/design/tasks with checked stages); steering encodes real guardrails (`modern` must not import `legacy`; business modules free of Node APIs; file access isolated to `src/node/`); clean staged PR history (`stage-1-core`, `stage-2-ui` merged). Strong spec-driven workflow; could show more (no hooks/MCP — intentionally). |
| Demo readiness (3-min video) | 8 | Golden scenario pre-loaded; the HOLD-vs-SHIP discrepancy is an immediately legible story (modern engine ignores shipment value); Test Lab shows 10 MATCH / 2 DISCREPANCY and a downloadable audit. Needs a hosted URL and a recorded walkthrough to be fully demo-ready. |

**Overall ≈ 8.0 / 10** — a strong, on-theme, well-engineered entry; the main gap to winning is
shipping it (live URL + video) and tightening accessibility.

### Top 5 improvements — ranked by impact-on-winning vs effort (each < 2 h; NOT implemented here)

1. **Deploy Stage 3 to GitHub Pages + add MIT `LICENSE`** (~30 min). Highest impact: judges can open a
   live URL instead of cloning. Already specced as `tasks.md` #8; relative paths are deploy-ready.
2. **Record the 3-minute demo video** around the golden-scenario narrative and link it from the repo
   (~1 h). Directly lifts the "demo readiness" score and how judges first experience the project.
3. **Add a persistent `aria-live` verdict region + confirm AA with a tool** (~45 min). Low effort,
   closes the one concrete accessibility gap and signals production quality.
4. **Surface the business impact of a flip in the verdict** — e.g. a badge like "This flip releases
   $107,000.00 that the legacy system would have held" (~1.5 h). Makes business value tangible in the
   first screen a judge sees; reuses existing trace data.
5. **Let the user edit / load an alternative `.dtable` in-app** (or ship a second example table)
   (~1.5–2 h). Demonstrates generality beyond credit-hold, reinforcing both originality and business
   value. The parser already takes a string and is now size/pollution-hardened.
