# Decision Autopsy

> Find hidden decision errors before your new system goes live.

Decision Autopsy resurrects a legacy decision-table credit-hold system, runs it
beside a modern rules-engine replacement that carries a deliberate migration
defect, and explains exactly where and why the two diverge — using traces
recorded during execution, never reconstructed after the fact.

Built for the **Kiroween 2026** hackathon.

## Problem

When a business replaces an old decision system (a credit-hold policy, a pricing
engine, an eligibility check) with a modern rewrite, the rewrite usually passes
its own tests and still ships a subtle behavioral regression. The old rules were
the real source of truth, but nobody can read them anymore, so divergences only
surface in production — after a customer is wrongly put on hold, or wrongly let
through.

## Solution

Decision Autopsy puts both systems side by side on the same inputs and makes the
difference auditable:

- The **legacy** behavior is defined by a human-readable decision table
  (`data/credit-hold.dtable`) that is interpreted directly — it is the source of
  truth, not a reimplementation.
- The **modern** engine is a hand-written rules engine that carries a deliberate,
  realistic migration defect (its exposure calculation ignores shipment value).
- Both engines emit a **trace** as they run. The comparator lines the traces up,
  reports `MATCH` or `DISCREPANCY`, and produces a plain-language explanation of
  the first point of divergence plus a downloadable JSON audit report.

The UI never re-implements any rule. Every verdict, trace, and comparison comes
from the shared engine modules in `src/`.

## Target users

- **Engineers** migrating or refactoring a legacy decision/rules system who need
  to prove the new implementation matches (or to pinpoint where it doesn't).
- **QA and risk/compliance reviewers** who need an auditable, exportable record
  of why two systems disagreed on a given transaction.
- **Kiroween 2026 reviewers** evaluating the project.

## Main features

All four views run entirely in the browser over the same Stage 1 engines:

- **Analysis** — run one transaction, see the verdict and a plain-language
  explanation, review it, and download a JSON audit report.
- **Decision Table** — the legacy `.dtable` rendered as a printed rule sheet with
  the matched rule highlighted. You can also **edit the table in place**: change a
  rule, apply it (it is parsed and validated by the same parser), and both Analysis
  and Batch Check immediately run against your edited rules. A custom table is kept
  in `localStorage` until you reset to the shipped default.
- **Evidence** — the legacy and modern execution traces shown side by side.
- **Test Lab** — runs all shared cases in the browser (10 `MATCH`, 2
  `DISCREPANCY`).

Supporting qualities:

- **Deterministic & offline.** No network calls, no backend, no telemetry — the
  sidebar note "Runs entirely in your browser. No data leaves this page." is
  literally true.
- **Exact money math.** Monetary values are handled as integer cents using exact
  `BigInt` conversion (no floating-point multiply).
- **Hardened input parsing.** The decision-table parser rejects oversized input
  (`TOO_LARGE`) and prototype-pollution field names (`FORBIDDEN_NAME`).
- **Strict CSP.** `index.html` ships a strict Content-Security-Policy and uses no
  inline scripts, `eval`, or `innerHTML`.
- **Reviews persist locally.** Analysis reviews are stored in `localStorage` and
  never change engine results.

## Architecture

Decision Autopsy is a **fully client-side single-page application**. There is no
backend server, database, or external/AI service — the complete business logic
runs as portable ES modules in the browser (and in Node for tests).

```
            data/credit-hold.dtable   (source of truth)
                        │
                        ▼  parseTable
        ┌───────────────────────────────────────────┐
        │              shared engines (src/)          │
        │                                             │
        │  input.mjs ──▶ legacy/ (table interpreter)  │
        │            └─▶ modern/ (rules engine, buggy)│
        │                     │                       │
        │               compare.mjs  ──▶ MATCH /      │
        │                                 DISCREPANCY │
        └───────────────────────────────────────────┘
               ▲                              ▲
   node/load-table.mjs (fs)      browser/load-table.mjs (fetch)
               ▲                              ▲
        test/ (node:test)              src/ui/ (SPA views)
```

Design rules enforced across the codebase (see `.kiro/steering/`):

- Business modules (`input`, `legacy/*`, `modern/*`, `compare`, `cases`) use **no
  Node APIs**, so the same code runs in Node and the browser.
- File access lives only in `src/node/` (Node, `fs`) and `src/browser/`
  (browser, `fetch`).
- `src/modern/` must never import from `src/legacy/`, keeping the two engines
  independent.
- Traces are recorded during execution, never reconstructed.

## Technology stack

- **Language:** vanilla JavaScript, ES modules (`.mjs`).
- **Runtime:** Node.js ≥ 18 (developed/tested on Node 22); any modern browser.
- **UI:** hand-written SPA — DOM APIs, hash-based routing, no framework.
- **Testing:** the built-in `node:test` runner (no test dependencies).
- **Dependencies:** none. There is intentionally **no `package.json`** and no
  build step.
- **Storage:** browser `localStorage` (reviews only).

## Project structure

```
.
├── index.html                 # SPA entry point (strict CSP, module script)
├── styles.css                 # UI styles
├── data/
│   └── credit-hold.dtable      # Legacy decision table — source of truth
├── src/
│   ├── input.mjs               # Input normalization (dollars → integer cents)
│   ├── compare.mjs             # Legacy vs. modern trace comparison
│   ├── cases.mjs               # Shared test cases (used by tests and Test Lab)
│   ├── legacy/
│   │   ├── parser.mjs          # .dtable parser (hardened)
│   │   ├── engine.mjs          # Decision-table interpreter
│   │   └── active-table.mjs    # Single source for the active (editable) table
│   ├── modern/
│   │   └── engine.mjs          # Modern rules engine (deliberate defect)
│   ├── node/load-table.mjs     # Node-only table loader (fs) — used by tests
│   ├── browser/load-table.mjs  # Browser table loader (fetch)
│   └── ui/                      # SPA: app, store, router, views/, components
├── test/
│   ├── engines.test.mjs        # Engine + comparison tests
│   ├── parser.test.mjs         # Parser tests (incl. hardening)
│   └── input.test.mjs          # Money conversion tests
├── docs/
│   ├── AUDIT.md                # Stage 2.5 security/correctness audit
│   └── screenshots/            # One screenshot per view
└── .kiro/                       # Specs and steering (requirements, design, tasks)
```

## Installation

No installation and no dependencies are required — you only need the two
runtimes used for the two workflows:

- **Node.js ≥ 18** to run the test suite.
- **A modern web browser** and any static file server to run the app.

```bash
git clone https://github.com/nurready-cmyk/decision-autopsy-Kiroween2026.git
cd decision-autopsy-Kiroween2026
```

## Environment configuration

None. Decision Autopsy has no environment variables, API keys, or configuration
files, and makes no network requests at runtime. Nothing needs to be set up
before running it.

## Running locally

Serve the repository root over HTTP with any static server (ES modules and
`fetch()` require `http://`, not `file://`):

```bash
python3 -m http.server 8000
# then open http://localhost:8000/
```

`index.html` is at the repo root; `styles.css` and `src/ui/` hold the interface.
All asset paths are relative, so the app also works from a subpath (e.g. GitHub
Pages).

## Running tests

```bash
node --test
```

This runs the full `node:test` suite (72 tests across the engines, parser, input
conversion, batch run and the active decision table). No flags or dependencies
needed.

## Deployment

The app is fully static, so it deploys to any static host. For **GitHub Pages**:

1. Push to `main` (done).
2. In the repository's **Settings → Pages**, set **Source** to *Deploy from a
   branch*, branch `main`, folder `/ (root)`.
3. The site serves `index.html` from the repo root. Because all paths are
   relative, it works correctly under the `/{repo-name}/` project subpath.

Any other static host (Netlify, Vercel static, S3 + CloudFront, `nginx`) works
the same way: serve the repository root as static files; there is no build step.

## Example usage

In the **Analysis** view, enter a transaction, for example:

| Field             | Value     |
| ----------------- | --------- |
| Account balance   | `$92,000` |
| Shipment value    | `$15,000` |
| Credit limit      | `$100,000`|

- **Legacy** computes exposure as balance + shipment = `$107,000` > `$100,000`
  → **HOLD**.
- **Modern** ignores the shipment value, so exposure = `$92,000` ≤ `$100,000`
  → **SHIP**.
- The comparator reports a **DISCREPANCY**, explains that the modern engine
  omitted the shipment from exposure, and lets you download the JSON audit
  report. The **Evidence** view shows both traces side by side.

Run the full set in the **Test Lab** to see all shared cases classified as
`MATCH` or `DISCREPANCY` in the browser.

## Documentation

- `docs/AUDIT.md` — independent Stage 2.5 security & correctness audit with
  findings, severities, and verification notes.
- `.kiro/specs/decision-autopsy/` — requirements, design, and tasks.
- `.kiro/steering/` — product and technical constraints enforced across the code.
