# Tasks — Decision Autopsy

Core (Stage 1), UI (Stage 2) and deployment (Stage 3) are done. The hardening round has
its own bugfix spec in `.kiro/specs/stage1-hardening/`.

- [x] 1. **Shared input** — `src/input.mjs`: normalize to frozen integer cents;
      reject missing/negative/non-numeric/non-integer/above-MAX_SAFE. (Req 5)
- [x] 2. **Legacy decision table + parser** — `data/credit-hold.dtable` and
      `src/legacy/parser.mjs` (string in, coded errors, frozen table). (Req 1-3)
- [x] 3. **Legacy engine** — `src/legacy/engine.mjs`: interprets the parsed table,
      records a full trace, no hardcoded logic. (Req 1, 6)
- [x] 4. **Modern engine** — `src/modern/engine.mjs`: balance-only exposure defect,
      trace shows shipment value unread, no legacy import. (Req 4, 6)
- [x] 5. **Comparison** — `src/compare.mjs`: deterministic diff, MATCH/DISCREPANCY,
      supporting-vs-discrepancy labelling, template-built explanation. (Req 7)
- [x] 6. **Shared cases + tests** — `src/cases.mjs` (12 + invalid) and
      `node --test` suite: parser, cases, boundary, order, ELSE fail-safe, traces,
      determinism, engine independence. (Req 6-8)
- [x] 7. **Stage 2 UI** — single-page app over the shared cases: Analysis, Decision
      Table, Evidence trace viewer, Test Lab with review and JSON export; load the
      table via `fetch()` + `parseTable`. `index.html` + `styles.css` + `src/ui/`
      (store, views, runner, report) and `src/browser/load-table.mjs`; engine logic,
      the `.dtable`, and tests unchanged. (Req 1-8)
- [x] 8. **Batch Check** — run many orders through both engines at once; totals, parity and
      money at risk; CSV paste; optional 5th column to check an external system. `src/batch.mjs`,
      `src/batch-csv.mjs`, `src/ui/views/batch.mjs`. (Req 7-8)
- [x] 9. **Table editor + live recalculation** — edit the legacy table in-app; a single active
      table drives Analysis, the sheet and Batch Check; Analysis re-runs automatically as the
      input or table changes. `src/legacy/active-table.mjs`, `src/ui/views/analysis.mjs`.
- [x] 10. **Stage 3 deployment** — published to GitHub Pages as a static site; MIT license added.
