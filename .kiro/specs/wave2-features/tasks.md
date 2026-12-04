# Tasks — Wave 2 features

- [x] 0. Spec committed (requirements, design, tasks).
- [x] A. Table health check: pure `src/table-health.mjs` + tests; "Table health" card in the
      Decision Table view with the LOGICAL-check caveat; re-run on Apply/Reset; condition cap. (A1–A9)
- [x] B. Verify report: pure `src/verify-report.mjs` + tests (round-trip audit & batch; tampered
      decision, amount, total, table text); verify panel in the UI; untrusted-file handling. (B1–B7)
- [x] C. 60-second tour: `src/ui/tour.mjs` overlay with Next/Back/Close, Escape, focus return,
      375px-safe, no batch/table side effects, custom-table note. (C1–C5)
- [x] D. CSV upload + template: `batchTemplateCsv()` and `looksSemicolonSeparated()` (pure) + tests;
      "Choose CSV file" and "Download template" in Batch Check; BOM/size/empty/semicolon handling. (D1–D4)
- [x] E. Docs: README EN/RU/ES/ZH describe only real features, same facts; test count set to the
      number `node --test` prints. (E1–E2)

## Fixes (round 2)
- [x] F1-F5. Verify by rebuild-and-compare-every-field; parityRate/skipped-count/external checks;
      default-source fingerprint; "nothing to verify"; list what cannot be verified. Tests per case.
- [x] F6. Raise MAX_REPORT_BYTES; cap batch rows (10,000) with a message; test a capped report fits.
- [x] F7. Tour: truthful Batch-step text; scroll the described element into view; compact panel.
- [x] F8. Focus ring on file-chooser buttons; reject binary CSV files.
- [x] F9. "an audit report" grammar.
- [x] F10. READMEs: wave2 spec (committed first) linked; real test count.
