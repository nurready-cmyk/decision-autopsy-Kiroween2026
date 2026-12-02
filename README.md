# Decision Autopsy

Resurrect a legacy decision-table credit-hold system, run it beside a modern
rules-engine replacement that carries a deliberate migration defect, and explain
where they diverge from traces recorded during execution.

See `.kiro/specs/decision-autopsy/` for requirements, design, and tasks.

## Stage 1
Core engine, decision-table interpreter, comparison, shared cases, and tests. No UI.

- `data/credit-hold.dtable` — the decision table (source of truth).
- `src/` — portable ES modules (Node + browser): `input`, `legacy/`, `modern/`, `compare`, `cases`.
- `src/node/load-table.mjs` — Node-only file loader (tests); the browser will use `fetch()`.
- `test/` — `node:test` suite.

Run the tests:

```
node --test
```

No dependencies, no `package.json`.

## Stage 2 — UI

A single-page app (vanilla ES modules, no dependencies) over the same Stage 1 engines.
Four views: **Analysis** (run one transaction, see the verdict and explanation, review and
download a JSON audit report), **Decision Table** (the legacy `.dtable` rendered as a printed
rule sheet with the matched rule highlighted), **Evidence** (legacy vs. modern traces side by
side), and **Test Lab** (run all 12 shared cases in the browser: 10 MATCH, 2 DISCREPANCY).

The UI never re-implements the rules — every decision, trace, and comparison comes from
`src/`. It loads the table with `fetch()` + `parseTable`, and all paths are relative so it
works under a GitHub Pages subpath. Reviews are stored in `localStorage` and never change
results. Screenshots of each view are in `docs/screenshots/`.

Run it locally with any static server from the repo root, for example:

```
python3 -m http.server 8000
# then open http://localhost:8000/
```

`index.html` is at the repo root; `styles.css` and `src/ui/` hold the interface.
