# Decision Autopsy

Compares a legacy decision-table credit-hold system with its modern rules-engine
replacement, shows where they diverge, and explains why from recorded traces.

- Legacy: `data/credit-hold.dtable` is the source of truth. HOLD if exposure (balance + shipment) > credit limit.
- Modern: deliberately defective. Exposure ignores shipment value.
- Equal to the limit means SHIP. Money is integer cents.
- PASS/FAIL = engine returned its expected decision. MATCH/DISCREPANCY = engines agree or not.
- Traces are recorded during execution, never reconstructed. Explanations come from generic templates.
