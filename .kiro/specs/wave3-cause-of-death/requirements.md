# Requirements — Wave 3: "Cause of death"

Diagnose how an external credit system decides, from the HOLD/SHIP decisions it recorded in a
Batch Check run. Constraints unchanged: vanilla ES modules, no dependencies, no `package.json`,
integer cents, `textContent` only, strict CSP. No AI, no server. Existing engines/parser reused.

## Glossary
- **Candidate behaviour:** a simple, fixed hypothesis about how the external system decides,
  expressed as a pure function `input -> HOLD | SHIP`.
- **Explains:** a candidate "explains" a row when its decision equals the external decision there.
- **Probe:** a valid order on which two surviving candidates disagree, used to tell them apart.

## A. Cause-of-death diagnosis (Batch Check, external rows only)
A1. The diagnosis SHALL run only over rows that carry an `externalDecision` (HOLD/SHIP).
A2. Candidate behaviours SHALL be: same as the legacy table; ignores the shipment value; ignores
    the outstanding balance; also holds when exposure equals the limit; always SHIP; always HOLD.
A3. For each candidate the system SHALL count how many external decisions it explains, and SHALL
    show the candidates that explain ALL of them.
A4. IF more than one candidate explains all, THEN the system SHALL show one probe order (valid
    input) on which they disagree and what each would answer.
A5. IF no candidate explains all, THEN the system SHALL say so and show the closest candidate with
    its count.
A6. The system SHALL NEVER claim proof: it SHALL phrase fit as "consistent with N of N".
A7. A button SHALL load a short example batch from a faulty external system (one that ignores the
    shipment value), with amounts in dollars and an `externalDecision` column.
A8. The "same as the legacy table" candidate SHALL reflect the ACTIVE legacy table (so a custom
    table is honoured); the pure module SHALL take the legacy decider by injection and default to
    the shipped rule (exposure > limit → HOLD).
A9. The module SHALL be pure (no Node/DOM APIs) with `node:test` coverage including: a probe that
    really separates the surviving candidates; a none-fits case; and a custom active table.

## B. Property tests (node:test + seeded generator)
B1. On the default table, legacy HOLD iff `balance + shipment > limit`.
B2. The modern decision SHALL be independent of the shipment value.
B3. Batch totals SHALL equal the sum over rows (count, matches, discrepancies, totalAtRisk).

## C. Continuous integration
C1. A GitHub Actions workflow SHALL run `node --test` on push and pull_request.
C2. The READMEs SHALL show the workflow status badge.

## D. Docs
D1. The READMEs (4 languages) SHALL describe only what exists, with the real `node --test` count.
D2. A Kiro hook SHALL be mentioned only if a hook file is committed under `.kiro/hooks/` and has
    been seen to run.
