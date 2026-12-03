import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTable } from '../src/node/load-table.mjs';
import { runBatch } from '../src/batch.mjs';
import { SAMPLE_BATCH, SAMPLE_BATCH_TOTALS } from '../src/sample-batch.mjs';

const table = await loadTable();

test('runBatch over the sample returns the documented totals', () => {
  const { rows, totals } = runBatch(table, SAMPLE_BATCH);
  assert.equal(rows.length, SAMPLE_BATCH.length);
  assert.equal(totals.count, SAMPLE_BATCH_TOTALS.count);
  assert.equal(totals.matches, SAMPLE_BATCH_TOTALS.matches);
  assert.equal(totals.discrepancies, SAMPLE_BATCH_TOTALS.discrepancies);
  assert.equal(totals.totalAtRisk, SAMPLE_BATCH_TOTALS.totalAtRisk);
  assert.equal(totals.count, 24);
  assert.equal(totals.matches, 19);
  assert.equal(totals.discrepancies, 5);
  assert.equal(totals.totalAtRisk, 9_250_000);
  assert.equal(totals.parityRate, 19 / 24);
});

test('totalAtRisk equals the summed per-row amountAtRisk', () => {
  const { rows, totals } = runBatch(table, SAMPLE_BATCH);
  const sum = rows.reduce((acc, r) => acc + r.amountAtRisk, 0);
  assert.equal(totals.totalAtRisk, sum);
});

test('every discrepancy is legacy HOLD / modern SHIP and risks exactly its shipment', () => {
  const { rows } = runBatch(table, SAMPLE_BATCH);
  const discrepancies = rows.filter((r) => r.status === 'DISCREPANCY');
  assert.equal(discrepancies.length, 5);
  for (const r of discrepancies) {
    assert.equal(r.legacyDecision, 'HOLD');
    assert.equal(r.modernDecision, 'SHIP');
    assert.equal(r.amountAtRisk, r.input.shipmentValue);
    assert.ok(r.amountAtRisk > 0);
  }
});

test('matching rows put no money at risk', () => {
  const { rows } = runBatch(table, SAMPLE_BATCH);
  for (const r of rows.filter((x) => x.status === 'MATCH')) assert.equal(r.amountAtRisk, 0);
});

test('money stays in integer cents and inputs are the normalized records', () => {
  const { rows } = runBatch(table, SAMPLE_BATCH);
  for (const r of rows) {
    assert.ok(Number.isSafeInteger(r.amountAtRisk));
    assert.deepEqual(Object.keys(r.input), ['transactionId', 'creditLimit', 'outstandingBalance', 'shipmentValue']);
  }
});

test('invalid rows are skipped with a reason and never counted in parity or totals', () => {
  const mixed = [
    SAMPLE_BATCH[0], // valid SHIP/SHIP
    { transactionId: 'BAD-NEGATIVE', creditLimit: 10000000, outstandingBalance: -1, shipmentValue: 1000 },
    { transactionId: '', creditLimit: 100, outstandingBalance: 1, shipmentValue: 1 }, // BAD_ID
    { transactionId: 'BAD-MISSING', creditLimit: 100, outstandingBalance: 1 }, // MISSING shipmentValue
    { transactionId: 'BAD-TEXT', creditLimit: 100, outstandingBalance: '500', shipmentValue: 1 }, // NON_NUMERIC
    SAMPLE_BATCH[14], // valid HOLD/HOLD (SO-1012)
    SAMPLE_BATCH[19], // valid DISCREPANCY (SO-2001, $15,000 at risk)
  ];
  const { rows, skipped, totals } = runBatch(table, mixed);

  assert.equal(rows.length, 3);
  assert.equal(totals.count, 3);
  assert.equal(skipped.length, 4);

  for (const s of skipped) {
    assert.ok(typeof s.reason === 'string' && s.reason.length > 0, 'each skipped row has a reason');
    assert.ok(typeof s.code === 'string' && s.code.length > 0, 'each skipped row has a code');
  }
  assert.deepEqual(skipped.map((s) => s.code), ['NEGATIVE', 'BAD_ID', 'MISSING', 'NON_NUMERIC']);
  assert.deepEqual(skipped.map((s) => s.field), ['outstandingBalance', 'transactionId', 'shipmentValue', 'outstandingBalance']);

  // Totals reflect only the valid rows; the one discrepancy carries its $15,000 shipment.
  assert.equal(totals.matches, 2);
  assert.equal(totals.discrepancies, 1);
  assert.equal(totals.totalAtRisk, 1_500_000);
  assert.equal(totals.totalAtRisk, rows.reduce((acc, r) => acc + r.amountAtRisk, 0));
});

test('an empty batch yields empty results and no NaN crash', () => {
  const { rows, skipped, totals } = runBatch(table, []);
  assert.equal(rows.length, 0);
  assert.equal(skipped.length, 0);
  assert.equal(totals.count, 0);
  assert.equal(totals.totalAtRisk, 0);
  assert.ok(Number.isNaN(totals.parityRate));
});
