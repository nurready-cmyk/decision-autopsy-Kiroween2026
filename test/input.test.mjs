import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dollarsToCents, InputError } from '../src/input.mjs';

// dollarsToCents must convert with exact decimal arithmetic — no floating-point
// multiplication (0.1 * 100 and 19.99 * 100 are not exact in IEEE 754).
const F = 'shipmentValue';

test('dollarsToCents: accepts well-formed amounts (exact integer cents)', () => {
  assert.equal(dollarsToCents('19.99', F), 1999);
  assert.equal(dollarsToCents('0.1', F), 10);
  assert.equal(dollarsToCents('1,000.50', F), 100050);
  assert.equal(dollarsToCents('$92,000', F), 9200000);
  // Values that round wrong under float multiplication; proves exact arithmetic.
  assert.equal(dollarsToCents('4.70', F), 470);
  assert.equal(dollarsToCents('0', F), 0);
});

const rejects = (value, code) => assert.throws(
  () => dollarsToCents(value, F),
  (e) => e instanceof InputError && e.code === code,
  `expected ${JSON.stringify(value)} to be rejected with ${code}`,
);

test('dollarsToCents: rejects more than two decimal places', () => rejects('12.345', 'NON_INTEGER'));
test('dollarsToCents: rejects negative amounts', () => rejects('-5', 'NEGATIVE'));
test('dollarsToCents: rejects scientific notation', () => rejects('1e5', 'NON_NUMERIC'));
test('dollarsToCents: rejects empty input', () => rejects('', 'MISSING'));
test('dollarsToCents: rejects non-numeric text', () => rejects('abc', 'NON_NUMERIC'));
test('dollarsToCents: rejects amounts above MAX_SAFE_INTEGER cents', () => {
  // Number.MAX_SAFE_INTEGER cents == 90071992547409.91 dollars; one cent more must be rejected.
  rejects('90071992547409.92', 'TOO_LARGE');
});
