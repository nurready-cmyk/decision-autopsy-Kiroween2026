import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateBoundaryCases } from '../src/boundary.mjs';
import { runLegacy } from '../src/legacy/engine.mjs';
import { runModern } from '../src/modern/engine.mjs';
import { runBatch } from '../src/batch.mjs';
import { loadTable } from '../src/node/load-table.mjs';

const table = await loadTable();
const SAMPLE = generateBoundaryCases(1500, 0x51ced);

test('B1: on the default table, legacy HOLD iff balance + shipment > limit', () => {
  for (const input of SAMPLE) {
    const over = input.outstandingBalance + input.shipmentValue > input.creditLimit;
    assert.equal(runLegacy(table, input).decision === 'HOLD', over,
      `${input.transactionId}: balance ${input.outstandingBalance} + shipment ${input.shipmentValue} vs limit ${input.creditLimit}`);
  }
});

test('B2: the modern decision is independent of the shipment value', () => {
  for (const input of SAMPLE) {
    const base = runModern(input).decision;
    for (const shipmentValue of [0, 1, input.creditLimit, input.creditLimit * 2]) {
      assert.equal(runModern({ ...input, shipmentValue }).decision, base,
        `${input.transactionId}: changing shipment to ${shipmentValue} changed the modern decision`);
    }
  }
});

test('B3: batch totals equal the sum over the rows', () => {
  // Feed the generated cases as a batch and check the totals are exactly the per-row aggregates.
  const { rows, totals } = runBatch(table, generateBoundaryCases(1000, 0xba7c4));
  const matches = rows.filter((r) => r.status === 'MATCH').length;
  const totalAtRisk = rows.reduce((sum, r) => sum + r.amountAtRisk, 0);
  assert.equal(totals.count, rows.length);
  assert.equal(totals.matches, matches);
  assert.equal(totals.discrepancies, rows.length - matches);
  assert.equal(totals.totalAtRisk, totalAtRisk);
  assert.equal(totals.parityRate, rows.length ? matches / rows.length : NaN);
});
