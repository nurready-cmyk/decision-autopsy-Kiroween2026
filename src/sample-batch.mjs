// A deterministic set of 24 realistic shipment orders for the Batch Check view and tests.
// Money is integer cents; `d(dollars)` turns a whole-dollar figure into cents.
//
// Decision rules (see data/credit-hold.dtable): the legacy engine HOLDs when
// outstandingBalance + shipmentValue > creditLimit; the modern engine ignores the shipment,
// so it HOLDs only when outstandingBalance > creditLimit. A DISCREPANCY (legacy HOLD /
// modern SHIP) therefore happens exactly when the balance is within the limit but the new
// shipment pushes exposure over it — and the whole shipment is the money wrongly released.
//
// Intended composition (verified in test/batch.test.mjs):
//   count          = 24   (all rows valid)
//   matches        = 19   (14 agree SHIP, 5 agree HOLD)
//   discrepancies  =  5   (SO-2001..SO-2005: legacy HOLD, modern SHIP)
//   totalAtRisk    = 9_250_000 cents = $92,500.00
//                    (15,000 + 10,000 + 50,000 + 5,000 + 12,500 dollars of shipment)

const d = (dollars) => dollars * 100;
const order = (transactionId, creditLimit, outstandingBalance, shipmentValue) => Object.freeze({
  transactionId,
  creditLimit: d(creditLimit),
  outstandingBalance: d(outstandingBalance),
  shipmentValue: d(shipmentValue),
});

export const SAMPLE_BATCH = Object.freeze([
  // --- Within the limit: both engines SHIP (14 rows) ---
  order('SO-1001', 50000, 20000, 10000),
  order('SO-1002', 100000, 40000, 25000),
  order('SO-1003', 25000, 10000, 5000),
  order('SO-1004', 75000, 50000, 20000),
  order('SO-1005', 200000, 120000, 50000),
  order('SO-1006', 15000, 5000, 2500),
  order('SO-1007', 60000, 30000, 29999), // exposure 59,999 — just under the limit
  order('SO-1008', 500000, 250000, 100000),
  order('SO-1009', 40000, 0, 15000), // zero balance
  order('SO-1010', 90000, 45000, 30000),
  order('SO-1011', 120000, 80000, 40000), // exposure exactly at the limit → SHIP
  order('SO-1016', 250000, 100000, 80000),
  order('SO-1017', 18000, 9000, 4000),
  order('SO-1018', 65000, 65000, 0), // balance at the limit, no new shipment

  // --- Balance already over the limit: both engines HOLD (5 rows, no money at risk) ---
  order('SO-1012', 30000, 35000, 5000),
  order('SO-1013', 50000, 60000, 10000),
  order('SO-1014', 100000, 150000, 20000),
  order('SO-1015', 45000, 48000, 3000),
  order('SO-1019', 80000, 85000, 1000),

  // --- Shipment pushes exposure over the limit: legacy HOLD, modern SHIP (5 discrepancies) ---
  order('SO-2001', 100000, 92000, 15000), // $15,000 at risk
  order('SO-2002', 50000, 45000, 10000), // $10,000 at risk
  order('SO-2003', 200000, 180000, 50000), // $50,000 at risk
  order('SO-2004', 30000, 29000, 5000), // $5,000 at risk
  order('SO-2005', 75000, 70000, 12500), // $12,500 at risk
]);

// Documented totals, exported so the UI can show the expected result alongside the live run
// and the test can assert against a single source of truth.
export const SAMPLE_BATCH_TOTALS = Object.freeze({
  count: 24,
  matches: 19,
  discrepancies: 5,
  totalAtRisk: 9_250_000,
});

// The sample batch rendered as pasteable CSV rows (amounts in dollars). Shared by the Batch view
// (its "Load sample batch" button) and the tour, so they agree on exactly what the sample text is.
function centsToDollarText(cents) {
  const whole = Math.trunc(cents / 100);
  const frac = cents % 100;
  return frac ? `${whole}.${String(frac).padStart(2, '0')}` : String(whole);
}

export function sampleBatchCsv() {
  return SAMPLE_BATCH
    .map((o) => [o.transactionId, centsToDollarText(o.creditLimit), centsToDollarText(o.outstandingBalance), centsToDollarText(o.shipmentValue)].join(', '))
    .join('\n');
}

// True when a Batch textarea holds the sample batch: empty (the tour will load it) or exactly the
// sample text (a previous run left it there). Used to describe truthfully what a tour run did.
export function isSampleBatchText(text) {
  const t = String(text ?? '').trim();
  return t === '' || t === sampleBatchCsv().trim();
}

// A short batch from a FAULTY external system that ignores the shipment value, with its own
// HOLD/SHIP decision in the 5th column. The decisions are exactly what an "ignores shipment"
// system outputs, so only that candidate explains all of them (see the cause-of-death tests).
export function faultyExternalSampleCsv() {
  return [
    'transactionId, creditLimit, outstandingBalance, shipmentValue, externalDecision',
    'SO-F1, 100000, 40000, 25000, SHIP',
    'SO-F2, 100000, 92000, 15000, SHIP',
    'SO-F3, 50000, 60000, 10000, HOLD',
    'SO-F4, 200000, 180000, 50000, SHIP',
    'SO-F5, 30000, 35000, 5000, HOLD',
    'SO-F6, 75000, 70000, 12500, SHIP',
  ].join('\n');
}
