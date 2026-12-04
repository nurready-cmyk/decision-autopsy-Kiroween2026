# Requirements — Analysis screen redesign (UX only)

Redesign ONLY the Analysis screen's layout and visual hierarchy. The screen currently reads
like a newspaper: form, suite metrics, verdict strip, risk tile, explanation, share and review
all compete, so there is no focal point. Nothing about the engines, the numbers, the audit
report format, or any other screen changes. Constraints unchanged: vanilla ES modules, no
dependencies, no `package.json`, strict CSP, `textContent` only, integer cents.

## Goal
G1. In ~3 seconds a first-time visitor SHALL see the money at risk (the single largest thing on
    the page).
G2. In ~10 seconds they SHALL understand why: two decisions that differ, and one equation + one
    plain sentence naming the cause.

## A. Layout order (top to bottom)
A1. Inputs SHALL be one compact, visually quiet row: transaction ID, credit limit, outstanding
    balance, new shipment value. Live recalculation, validation and "reset to golden" are kept.
A2. Hero: the amount at risk SHALL be, by far, the largest text on the page (~64–80px desktop,
    ~48px mobile) with one short line: "would be shipped by mistake".
A3. Two large, equal cards: "Old system: <decision>" and "New system: <decision>", with a clear
    "not equal" mark between them (and an "equal" mark when they agree).
A4. One visual equation, derived from the traces: the legacy exposure sum (balance + shipment =
    exposure) shown over the limit, and the modern figure with the un-read amount shown as
    missing. One plain sentence of cause under it.
A5. Two actions: "See evidence" (primary) and "Download report".
A6. Everything else — the long explanation, rule names, timestamps, review (status/comment/save),
    share buttons, supporting/technical differences, and the demo suite metrics — SHALL move into
    a single collapsed "Details" disclosure. Nothing is removed.

## B. Visual rules
B1. Each fact SHALL appear once: the amount in the hero, the decisions in the cards, the numbers
    in the equation, the cause in one sentence, timestamps/rules only in Details.
B2. One accent colour (danger) SHALL be used, and only on the hero and the SHIP card; everything
    else is neutral.
B3. At most one bordered coloured box SHALL be on screen at a time.
B4. Generous white space; simple English.

## C. States (all designed)
C1. RISK (modern SHIPs what legacy HOLDs, money at risk > 0): danger hero with the amount, the
    two differing cards, the equation and the cause sentence.
C2. MATCH: calm, no danger accent, hero reads "No money at risk", cards show the same decision
    with an "equal" mark, no discrepancy equation.
C3. DISCREPANCY with no money at risk: neutral hero ("No money at risk"), the two differing cards,
    the cause sentence; the equation is shown only when the traces support it.
C4. Invalid input / outdated result: a stale warning is shown and the hero is visibly dimmed; the
    report download is disabled until a valid analysis runs.
C5. Custom decision table active: the screen still works and says so quietly; all values still
    come from the engines.
C6. Loading / table-load error / engine-evaluation error: existing states are preserved.

## D. Honesty and provenance
D1. Every value (hero amount, decisions, equation terms, limit, over-limit, cause) SHALL come
    from the engine results / comparison / risk layer or the recorded traces. Nothing is
    hard-coded.
D2. The equation SHALL be built only when the recorded traces support it (a computed-value
    difference whose missing operand is exactly the field the modern engine did not read, and
    whose arithmetic is consistent with both traces). Otherwise only the cause sentence is shown.
    The equation SHALL NOT claim a cause the traces do not show.

## E. Compatibility
E1. The 60-second tour SHALL keep working: its Analysis step targets `.verdict`, so the verdict
    region keeps that class.
E2. At 1280×800 the hero, both cards and the cause SHALL be visible without scrolling.
E3. At 375px there SHALL be no horizontal scroll.
E4. `node --test` SHALL stay green (151 tests); no engine, comparison, report or test file
    changes.
