# Tasks — Stage 1 Hardening

- [x] 1. Strict batch CSV parsing: exactly 4 cells, quoted cells, tab paste, duplicate
      ids. (R1) — `src/ui/views/batch.mjs`, `src/batch-csv.mjs`, tests.
- [x] 2. Clear/recompute batch results on active-table change. (R2) — `src/ui/views/batch.mjs`.
- [x] 3. Report provenance: source, full text, SHA-256; never mislabel custom. (R3) —
      `src/table-fingerprint.mjs`, `src/ui/report.mjs`, `src/ui/store.mjs`, `src/ui/actions.mjs`.
- [x] 4. Review key includes the table fingerprint. (R4) — `src/ui/storage.mjs`, callers.
- [x] 5. Contain evaluation errors in analysis, batch, suite; dry-run custom tables; safe
      startup restore; reset always works. (R5) — `src/batch.mjs`, `src/ui/runner.mjs`,
      `src/legacy/active-table.mjs`, `src/ui/actions.mjs`, tests.
- [x] 6. Stale/invalid verdict marking + disable download; wire or remove inputsDirty. (R6).
- [x] 7. Honest risk wording for overLimitBy <= 0 and non-money-release divergences. (R7) —
      `src/ui/views/analysis.mjs`.
- [x] 8. Object.hasOwn for DECISION_PHRASES, DECISION_ICONS, LABELS. (R8).
- [x] 9. Test Lab: modern expected = KNOWN DEFECT baseline; custom-table note. (R9).
