import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAuditReport, buildBatchReport } from '../src/ui/report.mjs';
import { analyze } from '../src/ui/runner.mjs';
import { runBatch } from '../src/batch.mjs';
import { loadTable, loadTableText } from '../src/node/load-table.mjs';
import { tableFingerprint } from '../src/table-fingerprint.mjs';
import { CASES } from '../src/cases.mjs';

const table = await loadTable();
const text = await loadTableText();
const fp = await tableFingerprint(text);
const golden = CASES.find((k) => k.id === 'GOLDEN').input;
const review = { status: 'Approved', comment: 'ok', updatedAt: '2026-01-01T00:00:00.000Z' };

test('audit report records default provenance: source, file, full text and sha256', () => {
  const analysis = analyze(table, golden);
  const r = buildAuditReport({
    analysis, review, tableName: table.name, tableSource: 'default', tableText: text, tableFingerprint: fp,
  });
  assert.equal(r.decisionTable.source, 'default');
  assert.equal(r.decisionTable.file, 'data/credit-hold.dtable');
  assert.equal(r.decisionTable.sha256, fp);
  assert.equal(r.decisionTable.text, text);
});

test('audit report never labels a custom table as the shipped file', () => {
  const analysis = analyze(table, golden);
  const r = buildAuditReport({
    analysis, review, tableName: 'CREDIT-HOLD', tableSource: 'custom', tableText: 'TABLE X ...', tableFingerprint: 'deadbeef',
  });
  assert.equal(r.decisionTable.source, 'custom');
  assert.equal(r.decisionTable.file, null);
  assert.notEqual(r.decisionTable.file, 'data/credit-hold.dtable');
  assert.equal(r.decisionTable.sha256, 'deadbeef');
  assert.equal(r.decisionTable.text, 'TABLE X ...');
});

test('batch report carries table provenance and lists structural + validation skips', () => {
  const base = runBatch(table, [golden, { transactionId: 'BAD', creditLimit: 100, outstandingBalance: -1, shipmentValue: 1 }]);
  const batch = { ...base, invalidRows: [{ index: 9, transactionId: 'SO-DUP', code: 'DUPLICATE_ID', reason: 'duplicate transaction ID "SO-DUP"' }] };
  const r = buildBatchReport({
    batch, source: 'pasted', tableName: table.name, tableSource: 'custom', tableText: 'TABLE C', tableFingerprint: 'abc123',
  });
  assert.equal(r.decisionTable.source, 'custom');
  assert.equal(r.decisionTable.file, null);
  assert.equal(r.decisionTable.sha256, 'abc123');
  // one structural + one validation skip
  assert.equal(r.totals.skipped, 2);
  assert.deepEqual(r.skipped.map((s) => s.stage), ['structure', 'validation']);
  assert.equal(r.skipped[0].code, 'DUPLICATE_ID');
});

test('batch report records modernSource per row and explains it in the note', () => {
  const base = runBatch(table, [golden, { ...golden, transactionId: 'EXT', externalDecision: 'SHIP' }]);
  const r = buildBatchReport({
    batch: { ...base, invalidRows: [] }, source: 'pasted', tableName: table.name,
    tableSource: 'default', tableText: text, tableFingerprint: fp,
  });
  assert.deepEqual(r.results.map((x) => x.modernSource), ['demo-engine', 'external']);
  assert.match(r.note, /modernSource/);
  assert.match(r.note, /external/);
});
