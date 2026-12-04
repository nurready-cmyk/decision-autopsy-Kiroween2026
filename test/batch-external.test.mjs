import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTable } from '../src/node/load-table.mjs';
import { runBatch } from '../src/batch.mjs';
import { parseBatchCsv } from '../src/batch-csv.mjs';

const table = await loadTable();
const cols = { columns: ['externalDecision'] };

// GOLDEN-shaped order: legacy HOLDs (exposure 107,000 > 100,000 limit).
const golden = { transactionId: 'SO-1', creditLimit: 10000000, outstandingBalance: 9200000, shipmentValue: 1500000 };

test('external SHIP vs legacy HOLD is a discrepancy that risks the shipment', () => {
  const { rows } = runBatch(table, [{ ...golden, externalDecision: 'SHIP' }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].legacyDecision, 'HOLD');
  assert.equal(rows[0].modernDecision, 'SHIP');
  assert.equal(rows[0].modernSource, 'external');
  assert.equal(rows[0].status, 'DISCREPANCY');
  assert.equal(rows[0].amountAtRisk, 1500000);
});

test('external HOLD matching legacy HOLD is a match with nothing at risk', () => {
  const { rows } = runBatch(table, [{ ...golden, externalDecision: 'hold' }]); // case-insensitive
  assert.equal(rows[0].status, 'MATCH');
  assert.equal(rows[0].modernSource, 'external');
  assert.equal(rows[0].amountAtRisk, 0);
});

test('an unknown external decision is skipped with a reason', () => {
  const { rows, skipped } = runBatch(table, [{ ...golden, externalDecision: 'MAYBE' }]);
  assert.equal(rows.length, 0);
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].code, 'BAD_EXTERNAL');
  assert.equal(skipped[0].field, 'externalDecision');
});

test('rows without a 5th column still use the built-in demo modern engine', () => {
  const { rows } = runBatch(table, [golden]);
  assert.equal(rows[0].modernSource, 'demo-engine');
  assert.equal(rows[0].modernDecision, 'SHIP'); // the deliberate defect
});

test('end-to-end: a pasted 5-column row flows through parse + runBatch', () => {
  const { records, invalidRows } = parseBatchCsv('SO-1, 100000, 92000, 15000, SHIP', cols);
  assert.equal(invalidRows.length, 0);
  const { rows } = runBatch(table, records);
  assert.equal(rows[0].modernSource, 'external');
  assert.equal(rows[0].status, 'DISCREPANCY');
  assert.equal(rows[0].amountAtRisk, 1500000);
});

test('a discrepancy can carry $0 at risk (external HOLD on a within-limit order)', () => {
  // Exposure $20,000 is far below the $100,000 limit, so the legacy table SHIPs; the external
  // system says HOLD. Decisions differ (DISCREPANCY) but nothing is wrongly released.
  const within = { transactionId: 'W', creditLimit: 10000000, outstandingBalance: 1000000, shipmentValue: 1000000 };
  const { rows } = runBatch(table, [{ ...within, externalDecision: 'HOLD' }]);
  assert.equal(rows[0].legacyDecision, 'SHIP');
  assert.equal(rows[0].modernDecision, 'HOLD');
  assert.equal(rows[0].status, 'DISCREPANCY');
  assert.equal(rows[0].amountAtRisk, 0);
  // So the "money released" count must use amountAtRisk > 0, not the discrepancy count.
  assert.equal(rows.filter((r) => r.amountAtRisk > 0).length, 0);
});
