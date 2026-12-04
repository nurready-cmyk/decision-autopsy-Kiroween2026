# Design — Wave 3: "Cause of death"

## A. `src/cause-of-death.mjs` (pure)
- `candidateModels(legacyDecide)` → array of `{ id, label, decide(input) }`:
  - `legacy` → `legacyDecide(input)` (injected; defaults to `balance + shipment > limit`).
  - `ignores-shipment` → `balance > limit`.
  - `ignores-balance` → `shipment > limit`.
  - `exposure-ge` → `balance + shipment >= limit` (holds AT the limit too).
  - `always-ship`, `always-hold`.
  Each `decide` returns `'HOLD'|'SHIP'` from integer-cent fields; no table needed.
- `diagnoseExternal(rows, { legacyDecide } = {})` where `rows = [{ input, externalDecision }]`:
  counts `explained` per candidate, `fits` = those explaining all, `best` = max explained. When
  `fits.length > 1`, pick a `probe` from a fixed deterministic list of valid orders — the first on
  which the surviving candidates give ≥2 distinct answers — and attach each fitting candidate's
  answer. Returns `{ total, candidates[], fits[], best, probe }`. All frozen. Never asserts proof.
- The Batch view computes it from `batch.rows` whose `modernSource === 'external'`, passing
  `legacyDecide = (input) => runLegacy(activeTable, input).decision` so the "same as the legacy
  table" candidate matches the active table. A "Cause of death" card renders the fits as
  "consistent with N of N", the probe (if any), or the closest candidate; always with a
  "consistent with the data, not proof" note. A button loads the faulty-system example
  (`faultyExternalSampleCsv()` in `src/sample-batch.mjs`, chosen so only `ignores-shipment`
  explains all) and runs it.

## B. `test/properties.test.mjs`
Reuses `src/boundary.mjs`'s seeded generator. Asserts B1/B2/B3 over many generated inputs.

## C. `.github/workflows/test.yml`
`actions/checkout` + `actions/setup-node` (Node 22) + `node --test`, triggered on `push` and
`pull_request`. READMEs get the Actions status badge.

## D. Docs
READMEs describe A only (what exists), set the real test count, add the badge. A hook is mentioned
only if `.kiro/hooks/` holds a committed file that has been seen to run (none is planned).
