import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleBatchCsv, isSampleBatchText, SAMPLE_BATCH, SAMPLE_BATCH_TOTALS } from '../src/sample-batch.mjs';
import { parseBatchCsv } from '../src/batch-csv.mjs';
import { runBatch } from '../src/batch.mjs';
import { loadTable } from '../src/node/load-table.mjs';

const table = await loadTable();

test('sampleBatchCsv parses to the full sample with zero invalid and zero skipped', () => {
  const { records, invalidRows } = parseBatchCsv(sampleBatchCsv(), { columns: ['externalDecision'] });
  assert.equal(invalidRows.length, 0);
  assert.equal(records.length, SAMPLE_BATCH.length);
  const { skipped, totals } = runBatch(table, records);
  assert.equal(skipped.length, 0);
  assert.equal(totals.count, SAMPLE_BATCH_TOTALS.count);
  assert.equal(totals.totalAtRisk, SAMPLE_BATCH_TOTALS.totalAtRisk);
});

test('isSampleBatchText: empty or exactly the sample counts as the sample; user text does not', () => {
  assert.equal(isSampleBatchText(''), true);
  assert.equal(isSampleBatchText('   '), true);
  assert.equal(isSampleBatchText(sampleBatchCsv()), true);
  assert.equal(isSampleBatchText(`${sampleBatchCsv()}\n`), true); // a trailing newline still matches
  assert.equal(isSampleBatchText('SO-9, 100, 50, 10'), false);
  assert.equal(isSampleBatchText(`${sampleBatchCsv()}\nSO-9, 100, 50, 10`), false); // sample plus extra = user's own
});
