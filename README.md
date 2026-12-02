# Decision Autopsy

Resurrect a legacy decision-table credit-hold system, run it beside a modern
rules-engine replacement that carries a deliberate migration defect, and explain
where they diverge from traces recorded during execution.

See `.kiro/specs/decision-autopsy/` for requirements, design, and tasks.

## Stage 1 (this branch)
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
