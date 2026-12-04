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

## Fixes (round 1)
- `diagnoseExternal` now returns `{ total, candidates, fits, legacyFits, probes, unseparatedGroups,
  best }`. A fixed probe POOL is the 6×6 grid of {balance, shipment} ∈ {0, 1¢, $40k, limit,
  limit+1¢, $150k} at a $100k limit (covers below / at / one-cent-over / well-over on both axes and
  exposure exactly at and one over the limit). Over this pool:
  - Two fits are *separable* iff their answer vectors over the pool differ. Fits with identical
    vectors form an *unseparated group* — none of the probe orders tried separates them (reported
    when size ≥ 2). This is a statement about the fixed probe pool, not a claim of identical
    behaviour on every possible input.
  - `probes` is a greedy minimum set cover: repeatedly pick the pool order distinguishing the most
    still-unseparated separable pairs, until every separable pair is covered. Each probe carries
    every fit's answer.
  - `legacyFits` = the `legacy` candidate explains all rows.
- The Batch "Cause of death" card leads with "No disagreement with the legacy table" when
  `legacyFits`, then lists other fits; otherwise it names the single fit, or lists several fits with
  the probe SET and any "none of the probe orders tried separates these" note, or the closest
  candidate when none fits. Always
  "consistent with N of N", never proof.
