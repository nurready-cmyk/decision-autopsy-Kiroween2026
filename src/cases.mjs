// Shared test cases (Node tests now, browser Test Lab later). Money in integer cents.
// PASS/FAIL: each engine returned its expected decision.
// MATCH/DISCREPANCY: engines agree or not.

const c = (id, creditLimit, outstandingBalance, shipmentValue, expectedLegacy, expectedModern) =>
  Object.freeze({
    id,
    input: Object.freeze({ transactionId: id, creditLimit, outstandingBalance, shipmentValue }),
    expectedLegacy,
    expectedModern,
    expectedStatus: expectedLegacy === expectedModern ? 'MATCH' : 'DISCREPANCY',
  });

export const CASES = Object.freeze([
  c('GOLDEN', 10000000, 9200000, 1500000, 'HOLD', 'SHIP'),
  c('BELOW_LIMIT', 10000000, 5000000, 2000000, 'SHIP', 'SHIP'),
  c('EXACT_BOUNDARY', 10000000, 8500000, 1500000, 'SHIP', 'SHIP'),
  c('ONE_CENT_OVER', 10000000, 8500000, 1500001, 'HOLD', 'SHIP'),
  c('BALANCE_OVER_LIMIT', 10000000, 10500000, 1000000, 'HOLD', 'HOLD'),
  c('ZERO_SHIPMENT', 10000000, 9000000, 0, 'SHIP', 'SHIP'),
  c('ZERO_BALANCE', 10000000, 0, 3000000, 'SHIP', 'SHIP'),
  c('BALANCE_AT_LIMIT', 10000000, 10000000, 0, 'SHIP', 'SHIP'),
  c('BALANCE_ONE_CENT_OVER', 10000000, 10000001, 0, 'HOLD', 'HOLD'),
  c('SMALL_ACCOUNT', 50000, 20000, 10000, 'SHIP', 'SHIP'),
  c('LARGE_ACCOUNT', 500000000, 450000000, 49999999, 'SHIP', 'SHIP'),
  c('DEEP_OVERDUE', 2000000, 5000000, 500000, 'HOLD', 'HOLD'),
]);

const base = { transactionId: 'INVALID', creditLimit: 10000000, outstandingBalance: 5000000, shipmentValue: 1000000 };
const without = (k) => { const o = { ...base }; delete o[k]; return o; };

export const INVALID_CASES = Object.freeze([
  { id: 'MISSING_CREDIT_LIMIT', input: without('creditLimit'), code: 'MISSING', field: 'creditLimit' },
  { id: 'MISSING_BALANCE', input: without('outstandingBalance'), code: 'MISSING', field: 'outstandingBalance' },
  { id: 'MISSING_SHIPMENT', input: without('shipmentValue'), code: 'MISSING', field: 'shipmentValue' },
  { id: 'MISSING_ID', input: without('transactionId'), code: 'MISSING', field: 'transactionId' },
  { id: 'NEGATIVE_BALANCE', input: { ...base, outstandingBalance: -1 }, code: 'NEGATIVE', field: 'outstandingBalance' },
  { id: 'NEGATIVE_LIMIT', input: { ...base, creditLimit: -100 }, code: 'NEGATIVE', field: 'creditLimit' },
  { id: 'NON_NUMERIC_STRING', input: { ...base, shipmentValue: '1500000' }, code: 'NON_NUMERIC', field: 'shipmentValue' },
  { id: 'NON_NUMERIC_NAN', input: { ...base, creditLimit: NaN }, code: 'NON_NUMERIC', field: 'creditLimit' },
  { id: 'FRACTIONAL_CENTS', input: { ...base, shipmentValue: 100.5 }, code: 'NON_INTEGER', field: 'shipmentValue' },
  { id: 'ABOVE_MAX_SAFE', input: { ...base, creditLimit: Number.MAX_SAFE_INTEGER + 2 }, code: 'TOO_LARGE', field: 'creditLimit' },
]);
