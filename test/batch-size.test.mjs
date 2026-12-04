import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_BATCH_ROWS } from '../src/batch-csv.mjs';
import { MAX_REPORT_BYTES } from '../src/verify-report.mjs';
import { runBatch } from '../src/batch.mjs';
import { buildBatchReport } from '../src/ui/report.mjs';
import { loadTable, loadTableText } from '../src/node/load-table.mjs';
import { tableFingerprint } from '../src/table-fingerprint.mjs';

const table = await loadTable();
const text = await loadTableText();
const fp = await tableFingerprint(text);

test('F6: a batch report at the row cap fits within the verify size limit', async () => {
  // Build the largest batch the app will run (the view caps at MAX_BATCH_ROWS), serialize the
  // report exactly as downloaded, and confirm it is under MAX_REPORT_BYTES.
  const rows = [];
  for (let i = 0; i < MAX_BATCH_ROWS; i += 1) {
    rows.push({ transactionId: `SO-${i}`, creditLimit: 10000000, outstandingBalance: 9200000, shipmentValue: 1500000 });
  }
  const batch = runBatch(table, rows);
  assert.equal(batch.rows.length, MAX_BATCH_ROWS);
  const report = buildBatchReport({ batch, source: 'pasted', tableName: table.name, tableSource: 'default', tableText: text, tableFingerprint: fp });
  const bytes = `${JSON.stringify(report, null, 2)}\n`.length;
  assert.ok(bytes < MAX_REPORT_BYTES, `capped report is ${bytes} bytes, must be < ${MAX_REPORT_BYTES}`);
});
