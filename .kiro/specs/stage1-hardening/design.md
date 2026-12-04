# Design — Stage 1 Hardening

## Table fingerprint (R3, R4)
A new pure helper `tableFingerprint(text)` in `src/table-fingerprint.mjs` returns a hex
SHA-256 of the table source using Web Crypto (`crypto.subtle.digest`), available in both
Node 22 and modern browsers. It is async; callers that need it synchronously (report
building) are passed a precomputed fingerprint from the store.

The store gains `tableFingerprint` alongside `tableText` / `tableSource`, recomputed
whenever the active table changes (`publishActiveTable`). Reports read it from the store.

## Batch CSV (R1)
`parseBatchCsv` is rewritten to:
- split each line on tabs OR commas, honouring double-quoted cells (`"100,000"` → one cell);
- require exactly four cells, else push a `skipped`-style `{ reason }` record;
- detect duplicate transaction ids across rows.
Invalid structural rows are returned as `invalidRows` (distinct from engine-validation
`skipped`) so the view can list both. `runBatch` is unchanged; the view pre-filters
structural problems and merges them into the skipped display.

## Report provenance (R3)
`buildAuditReport` / `buildBatchReport` take `{ tableSource, tableText, tableFingerprint }`
and emit `decisionTable: { name, source: 'default'|'custom', file, text, sha256 }`.
`file` is `data/credit-hold.dtable` only when source is `default`.

## Review key (R4)
`reviewKey(input, fingerprint)` appends the fingerprint. Callers pass the active
fingerprint from the store.

## Error containment (R5)
- `analyze` wraps engine calls; on throw returns `{ error }` and the verdict renders an
  error state. `runAnalysis` still persists only on success.
- `runBatch` wraps each row's engine calls in try/catch; a throw becomes a skipped row
  with code `EVAL_ERROR`.
- `runSuite` wraps each case; a throw becomes `{ errored: true }`.
- `active-table.apply` dry-runs all CASES through the parsed table before accepting; a
  throw is reported as a coded error `DRYRUN_FAILED`. Startup restore uses the same path
  and, on failure, clears storage and sets a `tableRestoreWarning` in the store.

## Stale input (R6)
`inputsDirty` is kept and actually set true when the form becomes invalid or an eval
fails, and false after a successful analysis. The verdict shows a stale banner and the
review's download button is disabled while dirty/invalid.

## Risk wording (R7)
`riskTile` branches on the real shape: money-at-risk (legacy HOLD / modern SHIP), a
generic "decisions differ" state for any other DISCREPANCY, and the all-clear MATCH
state. The over-limit sentence is only shown when `overLimitBy > 0`.

## Safe lookups (R8)
Replace truthy lookups with `Object.hasOwn(MAP, key) ? MAP[key] : fallback`.

## Test Lab wording (R9)
Rename the modern "expected X" chip to "defect baseline: X" with a tooltip/subtext, and
add a note when a custom table is active.
