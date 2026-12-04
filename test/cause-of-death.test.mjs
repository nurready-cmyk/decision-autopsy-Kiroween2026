import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagnoseExternal, candidateModels, defaultLegacyDecide } from '../src/cause-of-death.mjs';
import { faultyExternalSampleCsv } from '../src/sample-batch.mjs';
import { parseBatchCsv } from '../src/batch-csv.mjs';
import { normalizeInput } from '../src/input.mjs';

const d = (dollars) => dollars * 100;
const row = (creditLimit, outstandingBalance, shipmentValue, externalDecision) =>
  ({ input: { transactionId: 'X', creditLimit: d(creditLimit), outstandingBalance: d(outstandingBalance), shipmentValue: d(shipmentValue) }, externalDecision });

test('the faulty-system example is explained only by "ignores the shipment value" (N of N)', () => {
  const { records } = parseBatchCsv(faultyExternalSampleCsv(), { columns: ['externalDecision'] });
  const rows = records.map((r) => ({
    input: normalizeInput(r),
    externalDecision: String(r.externalDecision).toUpperCase(),
  }));
  const dx = diagnoseExternal(rows);
  assert.equal(dx.total, 6);
  assert.deepEqual(dx.fits.map((f) => f.id), ['ignores-shipment']);
  assert.equal(dx.fits[0].explained, 6);
  assert.equal(dx.probe, null); // a single survivor needs no probe
});

test('A4: when several candidates survive, the probe really separates them', () => {
  // Rows where legacy, ignores-shipment and exposure-ge all agree (balance and exposure on the
  // same side of the limit), so more than one candidate explains all.
  const rows = [row(100, 150, 10, 'HOLD'), row(100, 10, 10, 'SHIP')];
  const dx = diagnoseExternal(rows);
  const ids = dx.fits.map((f) => f.id);
  assert.ok(ids.length >= 2, `expected several survivors, got ${ids.join(', ')}`);
  assert.ok(dx.probe, 'a probe is offered');
  // The probe is a valid order and the survivors genuinely disagree on it.
  assert.doesNotThrow(() => normalizeInput(dx.probe.input));
  assert.ok(new Set(dx.probe.answers.map((a) => a.decision)).size > 1);
  // Each stated answer matches re-applying that candidate to the probe input.
  const models = Object.fromEntries(candidateModels().map((c) => [c.id, c.decide]));
  for (const a of dx.probe.answers) assert.equal(a.decision, models[a.id](dx.probe.input));
});

test('A5: when nothing explains all, fits is empty and the closest is reported', () => {
  // Identical input with contradictory external decisions: no deterministic rule explains both.
  const rows = [row(100, 50, 10, 'HOLD'), row(100, 50, 10, 'SHIP')];
  const dx = diagnoseExternal(rows);
  assert.equal(dx.fits.length, 0);
  assert.ok(dx.best);
  assert.ok(dx.best.explained < dx.total);
  assert.equal(dx.best.explained, 1); // any candidate matches exactly one of the two
});

test('A8: the "legacy" candidate reflects the injected (active) table', () => {
  // A within-limit order that the external system HOLDs. The default legacy rule SHIPs, so
  // "legacy" does not fit; a custom active table that always HOLDs makes "legacy" fit.
  const rows = [row(100, 50, 10, 'HOLD')];
  const withDefault = diagnoseExternal(rows);
  assert.ok(!withDefault.fits.some((f) => f.id === 'legacy'));
  const withCustom = diagnoseExternal(rows, { legacyDecide: () => 'HOLD' });
  assert.ok(withCustom.fits.some((f) => f.id === 'legacy'));
});

test('defaultLegacyDecide matches exposure > limit (boundary = SHIP)', () => {
  assert.equal(defaultLegacyDecide({ creditLimit: 100, outstandingBalance: 60, shipmentValue: 40 }), 'SHIP'); // == limit
  assert.equal(defaultLegacyDecide({ creditLimit: 100, outstandingBalance: 60, shipmentValue: 41 }), 'HOLD'); // one over
});
