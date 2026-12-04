import { test } from 'node:test';
import assert from 'node:assert/strict';
import { batchTemplateCsv, looksSemicolonSeparated, parseBatchCsv } from '../src/batch-csv.mjs';
import { runBatch } from '../src/batch.mjs';
import { loadTable } from '../src/node/load-table.mjs';

const table = await loadTable();
const cols = { columns: ['externalDecision'] };

test('D3: the template parses with zero invalid and zero skipped rows', () => {
  const { records, invalidRows } = parseBatchCsv(batchTemplateCsv(), cols);
  assert.equal(invalidRows.length, 0);
  assert.equal(records.length, 3);
  const { skipped, totals } = runBatch(table, records);
  assert.equal(skipped.length, 0);
  assert.equal(totals.count, 3);
});

test('the template includes an externalDecision column with HOLD and SHIP examples', () => {
  const { records } = parseBatchCsv(batchTemplateCsv(), cols);
  const externals = records.map((r) => r.externalDecision);
  assert.ok(externals.includes('SHIP'));
  assert.ok(externals.includes('HOLD'));
});

test('looksSemicolonSeparated flags a semicolon file but not comma, tab or quoted CSV', () => {
  assert.equal(looksSemicolonSeparated('SO-1;100000;92000;15000'), true);
  assert.equal(looksSemicolonSeparated('SO-1,100000,92000,15000'), false);
  assert.equal(looksSemicolonSeparated('SO-1\t100000\t92000\t15000'), false);
  assert.equal(looksSemicolonSeparated('SO-1, "100,000", "92,000", "15,000"'), false);
  assert.equal(looksSemicolonSeparated(''), false);
});
