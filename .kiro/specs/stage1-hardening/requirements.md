# Requirements — Stage 1 Hardening (bugfix spec)

Correctness and honesty fixes found in a pre-submission audit (see `docs/AUDIT.md`,
`docs/AUDIT-2.md`). Business invariants are unchanged: money is integer cents, the
GOLDEN HOLD/SHIP divergence stands, and `exposure == limit` means SHIP.

## Glossary
- **Row / order:** one transaction line `transactionId, creditLimit, outstandingBalance, shipmentValue`.
- **Fingerprint:** SHA-256 of the active decision-table source text.
- **Stale verdict:** a shown analysis whose inputs have since changed or failed validation.

## Acceptance criteria (EARS)

### R1 — Batch CSV parsing is strict
1.1 WHEN a pasted row does not have exactly four cells, the system SHALL skip that row
    with a stated reason and SHALL NOT run it through either engine.
1.2 WHEN a cell is wrapped in double quotes (e.g. `"100,000"`), the system SHALL treat the
    quoted text as one cell and strip the quotes before conversion.
1.3 WHEN a row is tab-separated or mixes tabs and commas, the system SHALL split it into the
    same cells a comma-separated row would yield.
1.4 IF two rows share the same transactionId, THEN the system SHALL flag the duplicate with a
    reason and SHALL NOT silently compute both as independent results.
1.5 WHEN the row `SO-1, 100,000, 92,000, 15,000` is pasted, the system SHALL reject it as
    having too many cells and SHALL NOT compute a decision for it.

### R2 — Batch results track the active table
2.1 WHEN the active decision table changes (apply or reset), the system SHALL clear or recompute
    any batch results so that no stale batch dashboard remains visible against new rules.

### R3 — Reports record the real table provenance
3.1 WHEN an audit or batch report is built, the system SHALL record the table source
    (`default` or `custom`), the full active table text, and its SHA-256 fingerprint.
3.2 IF the active table is custom, THEN the report SHALL NOT label the table source file as
    `data/credit-hold.dtable`.

### R4 — Review key includes the table fingerprint
4.1 WHEN a human review is saved or loaded, the review key SHALL include the active table
    fingerprint so an approval recorded against one rule set never appears against a different one.

### R5 — Evaluation errors are contained
5.1 WHEN the legacy or modern engine throws while analysing a single input, the Analysis view
    SHALL show an error state instead of crashing the app.
5.2 WHEN an engine throws on one batch row, the system SHALL skip only that row (with a reason)
    and still produce totals for the remaining rows.
5.3 WHEN a suite case throws, the Test Lab SHALL record that case as errored and still render.
5.4 BEFORE a custom table is accepted or persisted, the system SHALL dry-run it against every
    shared CASE and SHALL reject it if any case throws.
5.5 IF a persisted custom table fails to load or dry-run at startup, THEN the system SHALL
    discard it, fall back to the default table, and tell the user.
5.6 WHEN the user resets to default, the reset SHALL always succeed.

### R6 — Stale / invalid input is visible
6.1 WHILE the current form input is invalid or its latest evaluation failed, the system SHALL
    mark the shown verdict as stale and SHALL disable report download.
6.2 The dead `markInputsDirty` / `inputsDirty` path SHALL be either wired up to R6.1 or removed.

### R7 — Honest risk wording
7.1 WHEN `overLimitBy <= 0`, the risk text SHALL NOT claim a dollar amount "over" the limit.
7.2 WHERE the decisions differ but are not the legacy-HOLD/modern-SHIP money-release case
    (e.g. custom actions, or legacy SHIP vs modern HOLD), the system SHALL NOT claim
    "$0 at risk / neither would release money" and SHALL instead state what actually differs.

### R8 — Safe object lookups
8.1 The `DECISION_PHRASES`, `DECISION_ICONS` and `LABELS` lookups SHALL use `Object.hasOwn`
    so a key like `constructor` or `toString` cannot resolve to an inherited value.

### R9 — Honest Test Lab expectations
9.1 WHEN the Test Lab shows the modern engine's expected decision, the label SHALL make clear it
    is the KNOWN DEFECT behaviour, so a wrong decision is not presented as a plain PASS.
9.2 WHILE a custom table is active, the Test Lab SHALL explain that the expectations belong to
    the default table.

## Non-functional (unchanged)
- Vanilla ES modules, no dependencies, no `package.json`, strict CSP, `textContent` only.
- Money stays in integer cents. All existing tests keep passing; every fix adds a test.
