import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBatchCsv, splitCells } from '../src/batch-csv.mjs';

test('splitCells: comma delimited, trims whitespace', () => {
  assert.deepEqual(splitCells('SO-1, 100000, 92000, 15000'), ['SO-1', '100000', '92000', '15000']);
});

test('splitCells: quoted cells keep their commas', () => {
  assert.deepEqual(splitCells('SO-1, "100,000", "92,000", "15,000"'), ['SO-1', '100,000', '92,000', '15,000']);
});

test('splitCells: tab-separated paste keeps unquoted thousands separators', () => {
  assert.deepEqual(splitCells('SO-1\t100,000\t92,000\t15,000'), ['SO-1', '100,000', '92,000', '15,000']);
});

test('R1.5: an unquoted row with thousands commas is rejected as too many cells, never computed', () => {
  const { records, invalidRows } = parseBatchCsv('SO-1, 100,000, 92,000, 15,000');
  assert.equal(records.length, 0);
  assert.equal(invalidRows.length, 1);
  assert.equal(invalidRows[0].code, 'BAD_CELL_COUNT');
  assert.equal(invalidRows[0].transactionId, 'SO-1');
});

test('R1.1: a row with too few cells is rejected with a reason', () => {
  const { records, invalidRows } = parseBatchCsv('SO-1, 100000, 92000');
  assert.equal(records.length, 0);
  assert.equal(invalidRows[0].code, 'BAD_CELL_COUNT');
});

test('R1.2/1.3: quoted and tab rows produce one clean record each in cents', () => {
  const quoted = parseBatchCsv('SO-1, "100,000", "92,000", "15,000"');
  assert.equal(quoted.records.length, 1);
  assert.deepEqual(quoted.records[0], {
    transactionId: 'SO-1', creditLimit: 10000000, outstandingBalance: 9200000, shipmentValue: 1500000,
  });
  const tabbed = parseBatchCsv('SO-1\t100,000\t92,000\t15,000');
  assert.deepEqual(tabbed.records[0], quoted.records[0]);
});

test('R1.4: duplicate transaction ids are flagged, only the first is kept', () => {
  const { records, invalidRows } = parseBatchCsv('SO-1, 100000, 10000, 5000\nSO-1, 200000, 20000, 6000');
  assert.equal(records.length, 1);
  assert.equal(records[0].creditLimit, 10000000);
  assert.equal(invalidRows.length, 1);
  assert.equal(invalidRows[0].code, 'DUPLICATE_ID');
  assert.match(invalidRows[0].reason, /duplicate transaction ID/i);
});

test('header row and blank lines are ignored', () => {
  const { records, invalidRows } = parseBatchCsv('transactionId, creditLimit, outstandingBalance, shipmentValue\n\nSO-1, 100000, 50000, 20000\n');
  assert.equal(records.length, 1);
  assert.equal(invalidRows.length, 0);
});

test('a bad money cell is kept as raw text for the shared validation to reject', () => {
  const { records, invalidRows } = parseBatchCsv('SO-1, 100000, abc, 5000');
  assert.equal(invalidRows.length, 0);
  assert.equal(records[0].outstandingBalance, 'abc');
});

test('an optional extra column is accepted when columns is provided', () => {
  const { records, invalidRows } = parseBatchCsv('SO-1, 100000, 92000, 15000, HOLD', { columns: ['externalDecision'] });
  assert.equal(invalidRows.length, 0);
  assert.equal(records[0].externalDecision, 'HOLD');
  // and the 4-cell form still works
  const four = parseBatchCsv('SO-1, 100000, 92000, 15000', { columns: ['externalDecision'] });
  assert.equal(four.records.length, 1);
  assert.equal(four.records[0].externalDecision, undefined);
});
