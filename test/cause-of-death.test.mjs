import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagnoseExternal, candidateModels, defaultLegacyDecide } from '../src/cause-of-death.mjs';
import { faultyExternalSampleCsv } from '../src/sample-batch.mjs';
import { parseBatchCsv } from '../src/batch-csv.mjs';
import { normalizeInput } from '../src/input.mjs';

const d = (dollars) => dollars * 100;
const row = (creditLimit, outstandingBalance, shipmentValue, externalDecision) =>
  ({ input: { transactionId: 'X', creditLimit: d(creditLimit), outstandingBalance: d(outstandingBalance), shipmentValue: d(shipmentValue) }, externalDecision });

// Does the diagnosis's probe set distinguish fits a and b (by id), or are they an inseparable pair?
const answerOf = (probe, id) => probe.answers.find((x) => x.id === id).decision;
function separatedOrGrouped(dx, a, b) {
  const grouped = dx.unseparatedGroups.some((g) => g.ids.includes(a) && g.ids.includes(b));
  const separated = dx.probes.some((p) => answerOf(p, a) !== answerOf(p, b));
  return grouped || separated;
}

test('the faulty-system example is explained only by "ignores the shipment value" (N of N)', () => {
  const { records } = parseBatchCsv(faultyExternalSampleCsv(), { columns: ['externalDecision'] });
  const rows = records.map((r) => ({ input: normalizeInput(r), externalDecision: String(r.externalDecision).toUpperCase() }));
  const dx = diagnoseExternal(rows);
  assert.equal(dx.total, 6);
  assert.deepEqual(dx.fits.map((f) => f.id), ['ignores-shipment']);
  assert.equal(dx.probes.length, 0); // a single survivor needs no probe
  assert.equal(dx.unseparatedGroups.length, 0);
});

test('F1: the probe SET separates every pair of survivors (the 92000/15000/SHIP example)', () => {
  const dx = diagnoseExternal([row(100000, 92000, 15000, 'SHIP')]);
  assert.deepEqual([...dx.fits.map((f) => f.id)].sort(), ['always-ship', 'ignores-balance', 'ignores-shipment']);
  assert.equal(dx.unseparatedGroups.length, 0);
  const ids = dx.fits.map((f) => f.id);
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      assert.ok(dx.probes.some((p) => answerOf(p, ids[i]) !== answerOf(p, ids[j])),
        `no probe separates ${ids[i]} from ${ids[j]}`);
    }
  }
  for (const p of dx.probes) assert.doesNotThrow(() => normalizeInput(p.input));
});

test('F1 property: over many seeded row sets, the probe set separates every separable pair', () => {
  let a = 0x9e3779b9;
  const rand = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const amt = () => Math.floor(rand() * 2000) * 100; // $0..$2000 in whole dollars
  for (let n = 0; n < 300; n += 1) {
    const count = 1 + Math.floor(rand() * 5);
    const rows = [];
    for (let i = 0; i < count; i += 1) {
      rows.push({ input: { transactionId: `R${i}`, creditLimit: amt() + 100, outstandingBalance: amt(), shipmentValue: amt() }, externalDecision: rand() < 0.5 ? 'HOLD' : 'SHIP' });
    }
    const dx = diagnoseExternal(rows);
    const ids = dx.fits.map((f) => f.id);
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        assert.ok(separatedOrGrouped(dx, ids[i], ids[j]), `set #${n}: ${ids[i]} vs ${ids[j]} neither separated nor grouped`);
      }
    }
    for (const p of dx.probes) assert.doesNotThrow(() => normalizeInput(p.input));
  }
});

test('F2: survivors the probe set does not separate are reported as an unseparated group', () => {
  // A custom legacy decider identical to "ignores the shipment value": the two candidates are the
  // same function, so no order can ever tell them apart.
  const legacyDecide = (i) => (i.outstandingBalance > i.creditLimit ? 'HOLD' : 'SHIP');
  const rows = [row(100000, 150000, 10000, 'HOLD'), row(100000, 10000, 10000, 'SHIP'), row(100000, 10000, 150000, 'SHIP')];
  const dx = diagnoseExternal(rows, { legacyDecide });
  const fitIds = dx.fits.map((f) => f.id).sort();
  assert.deepEqual(fitIds, ['ignores-shipment', 'legacy']);
  assert.equal(dx.unseparatedGroups.length, 1);
  assert.deepEqual([...dx.unseparatedGroups[0].ids].sort(), ['ignores-shipment', 'legacy']);
  assert.equal(dx.probes.length, 0); // nothing to separate
});

test('F3: legacyFits is set when every external decision matches the legacy table', () => {
  // External decisions taken straight from the default legacy rule.
  const inputs = [row(100000, 92000, 15000).input, row(100000, 10000, 10000).input, row(100000, 150000, 0).input];
  const rows = inputs.map((input) => ({ input, externalDecision: defaultLegacyDecide(input) }));
  const dx = diagnoseExternal(rows);
  assert.equal(dx.legacyFits, true);
  assert.ok(dx.fits.some((f) => f.id === 'legacy'));
});

test('A5: when nothing explains all, fits is empty and the closest is reported', () => {
  const rows = [row(100, 50, 10, 'HOLD'), row(100, 50, 10, 'SHIP')];
  const dx = diagnoseExternal(rows);
  assert.equal(dx.fits.length, 0);
  assert.equal(dx.legacyFits, false);
  assert.ok(dx.best && dx.best.explained < dx.total);
});

test('A8: the "legacy" candidate reflects the injected (active) table', () => {
  const rows = [row(100, 50, 10, 'HOLD')];
  assert.ok(!diagnoseExternal(rows).fits.some((f) => f.id === 'legacy'));
  assert.ok(diagnoseExternal(rows, { legacyDecide: () => 'HOLD' }).fits.some((f) => f.id === 'legacy'));
});

test('defaultLegacyDecide matches exposure > limit (boundary = SHIP)', () => {
  assert.equal(defaultLegacyDecide({ creditLimit: 100, outstandingBalance: 60, shipmentValue: 40 }), 'SHIP');
  assert.equal(defaultLegacyDecide({ creditLimit: 100, outstandingBalance: 60, shipmentValue: 41 }), 'HOLD');
  assert.ok(candidateModels().length === 6);
});
