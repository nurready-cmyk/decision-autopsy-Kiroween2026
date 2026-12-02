# Tech

- Vanilla JS ES modules (`.mjs`), no dependencies, no package.json.
- Business modules (`src/input.mjs`, `src/legacy/*`, `src/modern/*`, `src/compare.mjs`, `src/cases.mjs`) must run in Node and browser: no fs, no Node APIs.
- File access only in `src/node/` (browser uses `fetch()` then `parseTable`).
- `src/modern/` must never import from `src/legacy/`.
- Tests: `node --test` (node:test). Shared cases live in `src/cases.mjs`.
- No hooks.
