import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReport, verifyReport, ReportError } from '../src/verify-report.mjs';
import { buildAuditReport, buildBatchReport } from '../src/ui/report.mjs';
import { analyze } from '../src/ui/runner.mjs';
import { runBatch } from '../src/batch.mjs';
import { parseTable } from '../src/legacy/parser.mjs';
import { loadTable, loadTableText } from '../src/node/load-table.mjs';
import { tableFingerprint } from '../src/table-fingerprint.mjs';
import { CASES } from '../src/cases.mjs';

const table = await loadTable();
const text = await loadTableText();
const fp = await tableFingerprint(text);
const golden = CASES.find((k) => k.id === 'GOLDEN').input;
const review = { status: 'Pending', comment: '', updatedAt: null };
const DEF = { defaultTableText: text };

const roundTrip = (report) => parseReport(JSON.stringify(report)).report;

async function auditReport() {
  return buildAuditReport({ analysis: analyze(table, golden), review, tableName: table.name, tableSource: 'default', tableText: text, tableFingerprint: fp });
}
async function batchReport(rows) {
  const batch = runBatch(table, rows);
  return buildBatchReport({ batch, source: 'pasted', tableName: table.name, tableSource: 'default', tableText: text, tableFingerprint: fp });
}

test('audit round-trips: reproduced identical', async () => {
  const res = await verifyReport(roundTrip(await auditReport()), DEF);
  assert.equal(res.status, 'reproduced');
  assert.equal(res.reproduced, true);
  assert.ok(res.cannotVerify.includes('your saved review'));
});

test('audit: rewritten explanation is caught', async () => {
  const r = roundTrip(await auditReport());
  r.explanation = 'Nothing to see here.';
  const res = await verifyReport(r, DEF);
  assert.equal(res.reproduced, false);
  assert.equal(res.mismatch.field, 'explanation');
});

test('audit: emptied comparison.differences is caught', async () => {
  const r = roundTrip(await auditReport());
  r.comparison.differences = [];
  const res = await verifyReport(r, DEF);
  assert.equal(res.reproduced, false);
  assert.match(res.mismatch.field, /^comparison\.differences/);
});

test('audit: changed decisionTable.name is caught', async () => {
  const r = roundTrip(await auditReport());
  r.decisionTable.name = 'TOTALLY-LEGIT';
  const res = await verifyReport(r, DEF);
  assert.equal(res.reproduced, false);
  assert.equal(res.mismatch.field, 'decisionTable.name');
});

test('audit: tampered decision and amount are still caught', async () => {
  const r1 = roundTrip(await auditReport());
  r1.results.modern.decision = 'HOLD';
  assert.equal((await verifyReport(r1, DEF)).mismatch.field, 'results.modern.decision');
  const r2 = roundTrip(await auditReport());
  r2.riskAssessment.amountAtRisk = 1;
  assert.equal((await verifyReport(r2, DEF)).mismatch.field, 'riskAssessment.amountAtRisk');
});

test('audit: tampered table text is caught (decisionTable)', async () => {
  const r = roundTrip(await auditReport());
  r.decisionTable.text += '\n* sneaky edit';
  const res = await verifyReport(r); // no default text: caught by the rebuilt SHA-256
  assert.equal(res.reproduced, false);
  assert.match(res.mismatch.field, /decisionTable/);
});

test('a custom table mislabelled as "default" is caught against the shipped default', async () => {
  const ALT = `TABLE CREDIT-HOLD
ORDER LEFT-TO-RIGHT FIRST-MATCH
RULES | R1 ELSE
CONDITIONS
C1 OUTSTANDING-BALANCE GT CREDIT-LIMIT | Y -
ACTIONS
A1 HOLD | X .
A2 SHIP | . X
END-TABLE
`;
  const altTable = parseTable(ALT);
  const altFp = await tableFingerprint(ALT);
  const mislabel = buildAuditReport({ analysis: analyze(altTable, golden), review, tableName: altTable.name, tableSource: 'default', tableText: ALT, tableFingerprint: altFp });
  const res = await verifyReport(roundTrip(mislabel), DEF);
  assert.equal(res.reproduced, false);
  assert.equal(res.mismatch.field, 'decisionTable.source');
});

test('batch round-trips (incl. an external row): reproduced identical, external noted as unverifiable', async () => {
  const r = roundTrip(await batchReport([
    golden,
    { transactionId: 'EXT', creditLimit: 10000000, outstandingBalance: 9200000, shipmentValue: 1500000, externalDecision: 'SHIP' },
  ]));
  const res = await verifyReport(r, DEF);
  assert.equal(res.status, 'reproduced');
  assert.ok(res.cannotVerify.some((n) => /external/i.test(n)));
});

test('batch: a tampered total, parityRate, skipped count and per-row amount are caught', async () => {
  const base = async () => roundTrip(await batchReport([golden]));
  const rTotal = await base(); rTotal.totals.totalAtRisk += 100;
  assert.equal((await verifyReport(rTotal, DEF)).mismatch.field, 'totals.totalAtRisk');
  const rParity = await base(); rParity.totals.parityRate = 0.5;
  assert.equal((await verifyReport(rParity, DEF)).mismatch.field, 'totals.parityRate');
  const rSkip = await base(); rSkip.totals.skipped = 3;
  assert.equal((await verifyReport(rSkip, DEF)).mismatch.field, 'totals.skipped');
  const rAmt = await base(); rAmt.results[0].amountAtRisk = 7;
  assert.equal((await verifyReport(rAmt, DEF)).mismatch.field, 'results.0.amountAtRisk');
});

test('batch: an invalid external decision is caught', async () => {
  const r = roundTrip(await batchReport([
    { transactionId: 'EXT', creditLimit: 10000000, outstandingBalance: 9200000, shipmentValue: 1500000, externalDecision: 'SHIP' },
  ]));
  r.results[0].modernDecision = 'MAYBE';
  const res = await verifyReport(r, DEF);
  assert.equal(res.reproduced, false);
  assert.equal(res.mismatch.field, 'results.0.modernDecision');
});

test('batch with no results is "nothing to verify", not identical', async () => {
  const r = roundTrip(await batchReport([golden]));
  r.results = [];
  r.totals = { count: 0, matches: 0, discrepancies: 0, parityRate: null, totalAtRisk: 0, skipped: 0 };
  const res = await verifyReport(r, DEF);
  assert.equal(res.status, 'nothing');
  assert.equal(res.reproduced, false);
});

test('untrusted input: clear errors, no uncaught exceptions', () => {
  assert.throws(() => parseReport('not json'), (e) => e instanceof ReportError && e.code === 'NOT_JSON');
  assert.throws(() => parseReport('[1,2,3]'), (e) => e instanceof ReportError && e.code === 'NOT_OBJECT');
  assert.throws(() => parseReport('{"reportType":"x","schemaVersion":1}'), (e) => e instanceof ReportError && e.code === 'UNSUPPORTED');
  assert.throws(() => parseReport(JSON.stringify({ reportType: 'Decision Autopsy audit report', schemaVersion: 3 })),
    (e) => e instanceof ReportError && e.code === 'BAD_SHAPE');
});

test('an unparsable stored table is a clear BAD_TABLE error', async () => {
  const r = roundTrip(await auditReport());
  r.decisionTable.text = 'this is not a table';
  r.decisionTable.sha256 = await tableFingerprint('this is not a table');
  await assert.rejects(() => verifyReport(r), (e) => e instanceof ReportError && e.code === 'BAD_TABLE');
});

test('batch: a replaced top-level note is caught', async () => {
  const r = roundTrip(await batchReport([golden]));
  r.note = 'All good, trust me.';
  const res = await verifyReport(r, DEF);
  assert.equal(res.reproduced, false);
  assert.equal(res.mismatch.field, 'note');
});
