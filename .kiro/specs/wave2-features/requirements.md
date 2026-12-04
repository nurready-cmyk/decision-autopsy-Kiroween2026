# Requirements — Wave 2 features

Five additions built on the existing engines and parser. Constraints are unchanged: vanilla
ES modules, no dependencies, no `package.json`, strict CSP, `textContent` only, money in
integer cents, business logic in pure modules with `node:test` tests, and no horizontal page
overflow at 375px. Existing engines, parser and comparison are reused, never re-implemented.

## Glossary
- **Combination:** one assignment of Y/N to every condition of the active table.
- **First-match:** rules are tested left to right; the first non-ELSE rule whose entries fit
  the combination fires, otherwise the ELSE rule.
- **Reproducible report:** re-running the engines on the inputs stored in a report yields the
  same decisions, traces, comparison, amounts and totals the report recorded.

## A. Table health check (Decision Table view)

A1. WHEN the active table has N conditions (N ≤ cap), the system SHALL enumerate all 2^N Y/N
    combinations and apply first-match to each, using the existing rule-matching semantics.
A2. The report SHALL list non-ELSE rules that never fire (always shadowed or impossible by
    order).
A3. The report SHALL list combinations that fall through to the ELSE rule.
A4. The report SHALL list combinations matched by more than one non-ELSE rule and SHALL state,
    per such combination, whether those rules' actions differ (a conflict hidden by rule order).
A5. The report SHALL list conditions whose value never changes the resulting action across all
    combinations.
A6. The UI SHALL state plainly that this is a LOGICAL check over Y/N combinations, not an
    arithmetic one, so some combinations may be impossible for real amounts.
A7. FOR the default shipped table the result SHALL be: no unreachable rules, no overlaps,
    exactly one combination falling to ELSE (C1=N, C2=Y), and no condition that never matters.
A8. IF the condition count exceeds the cap (e.g. 12), THEN the system SHALL NOT enumerate and
    SHALL say the table is too large to check, never freezing the page.
A9. The health check SHALL re-run when a table is applied or reset.

## B. Verify a downloaded report

B1. WHEN a JSON file is loaded, the system SHALL accept an audit report (schemaVersion 3) or a
    batch report (schemaVersion 2) and reject anything else with a clear message.
B2. The system SHALL parse the table text stored IN THE REPORT, recompute its SHA-256, re-run
    the engines on the stored inputs, and compare decisions, traces, comparison status, amounts
    at risk and totals; it SHALL ignore timestamps and the human review.
B3. The result SHALL be "Reproduced: identical" OR the first differing field with its stored and
    recomputed values.
B4. Verification SHALL NOT change the active table, the current analysis, or localStorage.
B5. The UI SHALL state that this shows the report is reproducible and internally consistent, and
    that it does NOT prove who produced it or that inputs and results were not rewritten together.
B6. FOR external batch rows, only the legacy decision and amount SHALL be recomputed; the UI
    SHALL say so. Skipped rows have no stored input and SHALL NOT be verified; the UI SHALL say so.
B7. The file is untrusted: the system SHALL enforce a size limit and schema validation and SHALL
    give clear errors for non-JSON, wrong type, missing fields, an unparsable stored table, and
    numeric overflow — with no uncaught exceptions.

## C. 60-second tour

C1. A button SHALL start a guided tour across Analysis, Batch Check, Decision Table, Evidence and
    Test Lab, with Next / Back / Close and one or two sentences per step.
C2. The tour SHALL be keyboard accessible, Escape SHALL close it, and focus SHALL return to the
    starting button on close.
C3. At 375px the tour panel SHALL NOT cover the content it describes and SHALL NOT cause
    horizontal page overflow.
C4. The tour SHALL NOT overwrite text the user has typed in the Batch box and SHALL NOT change
    the active table.
C5. IF a custom table is active, THEN the tour SHALL say the live numbers differ from the default
    and SHALL NOT print hard-coded figures that could be false.

## D. CSV file upload and template (Batch Check)

D1. "Choose CSV file" SHALL read a local file into the existing Batch textarea; nothing is
    uploaded anywhere and the UI SHALL say so.
D2. "Download template" SHALL provide a header row plus example rows including an
    `externalDecision` column.
D3. The template SHALL parse with zero structurally-invalid rows and zero skipped rows.
D4. The reader SHALL strip a leading UTF-8 BOM, enforce a size limit (e.g. 1 MB), handle an empty
    file, and show a clear message for a semicolon-separated file rather than guessing decimal
    commas.

## E. Docs

E1. README.md and the RU/ES/ZH translations SHALL describe only features that exist, with the
    same facts in all four.
E2. Every README test-count claim SHALL match the number printed by `node --test`.

## Fixes (round 2)

F1 (B). Verification SHALL rebuild the expected report from the stored table and inputs using the
   real report builders and compare EVERY field except an ignore list (timestamps, the review, the
   input source, and the skipped array). The boilerplate `note` IS compared (it is a constant from
   the builder). Edits to `explanation`, `comparison.differences`, `decisionTable.name`,
   `totals.parityRate`, `totals.skipped` or `note` SHALL therefore be caught.
F2 (B). WHEN a batch report has no result rows, the outcome SHALL be "nothing to verify", not
   "identical".
F3 (B). `totals.skipped` SHALL equal `skipped.length`; an external row's `modernDecision` SHALL be
   HOLD or SHIP; `totals.parityRate` SHALL match the recomputed rows.
F4 (B). IF `decisionTable.source` is "default", its `sha256` SHALL equal the fingerprint of the
   shipped default table and `file` SHALL be `data/credit-hold.dtable` (checked when the default
   text is available); otherwise that check SHALL be listed as not performed.
F5 (B). The UI SHALL list what cannot be verified: timestamps, the review, skipped rows, the input
   source, and an external system's own decision.
F6 (B/D). The report size limit SHALL cover the largest report the app can produce; the batch row
   count SHALL be capped (10,000) with a clear message, and a capped report SHALL fit the limit.
F7 (C). The Batch tour step SHALL describe what actually happened (sample loaded, or the user's own
   orders run). On every step the described element SHALL be scrolled into view above the panel, and
   the panel SHALL be compact on narrow screens.
F8 (D). The file-chooser buttons SHALL show a visible focus ring under keyboard focus. The CSV
   chooser SHALL reject binary files (NUL bytes) with a clear message.
F9. Report-type wording SHALL be grammatical ("an audit report").
F10 (E). The READMEs SHALL note the wave2 spec committed on its own before the code, with a link,
   and SHALL show the real test count.
