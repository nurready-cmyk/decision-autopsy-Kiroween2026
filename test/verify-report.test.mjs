import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReport, verifyReport, ReportError } from '../src/verify-report.mjs';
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
const review = { status: 'Pending', comment: '', updatedAt: null };

// Round-trip a report through JSON exactly as a downloaded file would be.
const roundTrip = (report) => parseReport(JSON.stringify(report)).report;

async function auditReport() {
  const analysis = analyze(table, golden);
  return buildAuditReport({ analysis, review, tableName: table.name, tableSource: 'default', tableText: text, tableFingerprint: fp });
}

async function batchReport(rows) {
  const batch = runBatch(table, rows);
  return buildBatchReport({ batch, source: 'pasted', tableName: table.name, tableSource: 'default', tableText: text, tableFingerprint: fp });
}

test('audit report round-trips: reproduced identical', async () => {
  const r = roundTrip(await auditReport());
  const res = await verifyReport(r);
  assert.equal(res.kind, 'audit');
  assert.equal(res.reproduced, true);
  assert.equal(res.mismatch, null);
});

test('audit: a tampered decision is caught with stored vs recomputed', async () => {
  const r = roundTrip(await auditReport());
  r.results.modern.decision = 'HOLD'; // real GOLDEN modern decision is SHIP
  const res = await verifyReport(r);
  assert.equal(res.reproduced, false);
  assert.equal(res.mismatch.field, 'modern.decision');
  assert.equal(res.mismatch.stored, 'HOLD');
  assert.equal(res.mismatch.recomputed, 'SHIP');
});

test('audit: a tampered amount is caught', async () => {
  const r = roundTrip(await auditReport());
  r.riskAssessment.amountAtRisk = 1;
  const res = await verifyReport(r);
  assert.equal(res.reproduced, false);
  assert.equal(res.mismatch.field, 'riskAssessment.amountAtRisk');
});

test('audit: tampered table text is caught by the SHA-256 check', async () => {
  const r = roundTrip(await auditReport());
  r.decisionTable.text += '\n* sneaky edit';
  const res = await verifyReport(r);
  assert.equal(res.reproduced, false);
  assert.equal(res.mismatch.field, 'decisionTable.sha256');
});

test('batch report round-trips (incl. an external row): reproduced identical', async () => {
  const r = roundTrip(await batchReport([
    golden,
    { transactionId: 'EXT', creditLimit: 10000000, outstandingBalance: 9200000, shipmentValue: 1500000, externalDecision: 'SHIP' },
  ]));
  const res = await verifyReport(r);
  assert.equal(res.kind, 'batch');
  assert.equal(res.reproduced, true);
  assert.ok(res.notes.some((n) => /external/i.test(n)));
});

test('batch: a tampered total is caught', async () => {
  const r = roundTrip(await batchReport([golden]));
  r.totals.totalAtRisk += 100;
  const res = await verifyReport(r);
  assert.equal(res.reproduced, false);
  assert.equal(res.mismatch.field, 'totals.totalAtRisk');
});

test('batch: a tampered per-row amount is caught', async () => {
  const r = roundTrip(await batchReport([golden]));
  r.results[0].amountAtRisk = 7;
  const res = await verifyReport(r);
  assert.equal(res.reproduced, false);
  assert.equal(res.mismatch.field, 'results[0].amountAtRisk');
});

test('untrusted input: clear errors, no uncaught exceptions', () => {
  assert.throws(() => parseReport('not json'), (e) => e instanceof ReportError && e.code === 'NOT_JSON');
  assert.throws(() => parseReport('[1,2,3]'), (e) => e instanceof ReportError && e.code === 'NOT_OBJECT');
  assert.throws(() => parseReport('{"reportType":"x","schemaVersion":1}'), (e) => e instanceof ReportError && e.code === 'UNSUPPORTED');
  assert.throws(
    () => parseReport(JSON.stringify({ reportType: 'Decision Autopsy audit report', schemaVersion: 3 })),
    (e) => e instanceof ReportError && e.code === 'BAD_SHAPE',
  );
});

test('an unparsable stored table is a clear BAD_TABLE error', async () => {
  const r = roundTrip(await auditReport());
  r.decisionTable.text = 'this is not a table';
  r.decisionTable.sha256 = await tableFingerprint('this is not a table'); // make the SHA match so parsing is reached
  await assert.rejects(() => verifyReport(r), (e) => e instanceof ReportError && e.code === 'BAD_TABLE');
});
