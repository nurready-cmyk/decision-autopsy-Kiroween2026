// Re-run a downloaded Decision Autopsy report and check it reproduces. Pure and async (SHA-256
// via Web Crypto); no DOM, no store, no localStorage. It rebuilds the expected report from the
// table and inputs stored in the file, using the SAME builders the app uses, then compares every
// field except a small ignore list — so an edit anywhere (explanation, differences, a name, a
// total) is caught, not just the few fields a hand-written check happened to look at.
//
// Honesty: this proves the report is INTERNALLY CONSISTENT and reproducible from its own stored
// table and inputs. It does NOT prove who produced it, nor that inputs and results were not
// rewritten together — a forger who recomputes consistently would also pass.

import { parseTable, TableParseError } from './legacy/parser.mjs';
import { runBatch } from './batch.mjs';
import { analyze } from './ui/runner.mjs';
import { buildAuditReport, buildBatchReport } from './ui/report.mjs';
import { tableFingerprint } from './table-fingerprint.mjs';

export const MAX_REPORT_BYTES = 8 * 1024 * 1024; // 8 MB — covers the largest report the app makes

const EMPTY_REVIEW = { status: 'Pending', comment: '', updatedAt: null };

export class ReportError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ReportError';
    this.code = code; // TOO_LARGE | NOT_JSON | NOT_OBJECT | UNSUPPORTED | BAD_SHAPE | BAD_TABLE | RECOMPUTE_FAILED
  }
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const short = (v) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s && s.length > 300 ? `${s.slice(0, 300)}…` : s;
};

// First differing path between the rebuilt (expected) report and the loaded (actual) one, skipping
// any dotted path in `ignore`. Returns { field, stored, recomputed } or null.
function firstDiff(expected, actual, ignore, path = '') {
  if (ignore.has(path)) return null;
  if (expected === actual) return null;
  const te = typeof expected;
  if (te !== 'object' || te !== typeof actual || expected === null || actual === null
      || Array.isArray(expected) !== Array.isArray(actual)) {
    return { field: path || '(root)', stored: short(actual), recomputed: short(expected) };
  }
  const keys = [...Object.keys(expected)];
  for (const k of Object.keys(actual)) if (!keys.includes(k)) keys.push(k);
  for (const k of keys) {
    const d = firstDiff(expected[k], actual[k], ignore, path ? `${path}.${k}` : k);
    if (d) return d;
  }
  return null;
}

function result(kind, status, mismatch, cannotVerify, notes = []) {
  return Object.freeze({
    kind,
    status, // 'reproduced' | 'mismatch' | 'nothing'
    reproduced: status === 'reproduced',
    mismatch: mismatch ?? null,
    cannotVerify: Object.freeze(cannotVerify),
    notes: Object.freeze(notes),
  });
}

export function parseReport(text) {
  if (typeof text !== 'string') throw new ReportError('NOT_JSON', 'The report must be text.');
  if (text.length > MAX_REPORT_BYTES) throw new ReportError('TOO_LARGE', `The file is larger than ${MAX_REPORT_BYTES} bytes.`);
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ReportError('NOT_JSON', 'This file is not valid JSON.');
  }
  if (!isObj(data)) throw new ReportError('NOT_OBJECT', 'The report must be a JSON object.');

  const audit = data.reportType === 'Decision Autopsy audit report' && data.schemaVersion === 3;
  const batch = data.reportType === 'Decision Autopsy batch report' && data.schemaVersion === 2;
  if (!audit && !batch) {
    throw new ReportError('UNSUPPORTED', 'Not a supported report (audit schema 3 or batch schema 2).');
  }
  if (!isObj(data.decisionTable) || typeof data.decisionTable.text !== 'string') {
    throw new ReportError('BAD_SHAPE', 'The report is missing its decision-table source text.');
  }
  if (audit) {
    if (!isObj(data.input) || !isObj(data.results) || !isObj(data.results.legacy) || !isObj(data.results.modern) || !isObj(data.comparison)) {
      throw new ReportError('BAD_SHAPE', 'The audit report is missing input, results or comparison.');
    }
  } else if (!Array.isArray(data.results) || !isObj(data.totals)) {
    throw new ReportError('BAD_SHAPE', 'The batch report is missing results or totals.');
  }
  return { kind: audit ? 'audit' : 'batch', report: data };
}

function parseStoredTable(report) {
  try {
    return parseTable(report.decisionTable.text);
  } catch (e) {
    const where = e instanceof TableParseError ? ` (${e.code})` : '';
    throw new ReportError('BAD_TABLE', `The stored decision table does not parse${where}: ${e.message}`);
  }
}

// For a "default" source, the stored table must be the shipped default. Returns a mismatch or null;
// pushes a note to `cannotVerify` when the default text was not supplied.
async function checkDefaultSource(report, fp, defaultTableText, cannotVerify) {
  if (report.decisionTable.source !== 'default') return null;
  if (typeof defaultTableText !== 'string') {
    cannotVerify.push('whether a "default" table truly matches the shipped default (default text not available here)');
    return null;
  }
  const dfp = await tableFingerprint(defaultTableText);
  if (fp !== dfp) {
    return { field: 'decisionTable.source', stored: 'default', recomputed: `custom — sha256 ${short(fp)} does not match the shipped default table` };
  }
  return null;
}

async function verifyAudit(report, defaultTableText) {
  const cannotVerify = ['the report timestamps', 'your saved review'];
  const fp = await tableFingerprint(report.decisionTable.text);
  const table = parseStoredTable(report);

  const prov = await checkDefaultSource(report, fp, defaultTableText, cannotVerify);
  if (prov) return result('audit', 'mismatch', prov, cannotVerify);

  let analysis;
  try {
    analysis = analyze(table, report.input);
  } catch (e) {
    throw new ReportError('RECOMPUTE_FAILED', `Could not re-run the engines on the stored input: ${e.message}`);
  }
  if (analysis.error) {
    throw new ReportError('RECOMPUTE_FAILED', `The stored input does not evaluate: ${analysis.error.message}`);
  }

  const expected = buildAuditReport({
    analysis,
    review: EMPTY_REVIEW,
    tableName: table.name,
    tableSource: report.decisionTable.source,
    tableText: report.decisionTable.text,
    tableFingerprint: fp,
  });
  const ignore = new Set(['timestamp', 'analysisRunAt', 'review']);
  const diff = firstDiff(expected, report, ignore);
  return result('audit', diff ? 'mismatch' : 'reproduced', diff, cannotVerify);
}

async function verifyBatch(report, defaultTableText) {
  const cannotVerify = ['the report timestamps', 'the input source', 'skipped rows (no stored input)'];
  const fp = await tableFingerprint(report.decisionTable.text);
  const table = parseStoredTable(report);

  const prov = await checkDefaultSource(report, fp, defaultTableText, cannotVerify);
  if (prov) return result('batch', 'mismatch', prov, cannotVerify);

  if (report.results.length === 0) {
    return result('batch', 'nothing', null, cannotVerify, ['The report has no result rows, so there is nothing to re-run.']);
  }

  const txs = [];
  let externalRows = 0;
  for (let i = 0; i < report.results.length; i += 1) {
    const r = report.results[i];
    if (!isObj(r) || !isObj(r.input)) {
      return result('batch', 'mismatch', { field: `results.${i}.input`, stored: short(r && r.input), recomputed: '(an input object)' }, cannotVerify);
    }
    const src = r.modernSource ?? 'demo-engine';
    if (src === 'external') {
      externalRows += 1;
      if (r.modernDecision !== 'HOLD' && r.modernDecision !== 'SHIP') {
        return result('batch', 'mismatch', { field: `results.${i}.modernDecision`, stored: short(r.modernDecision), recomputed: 'HOLD or SHIP' }, cannotVerify);
      }
      txs.push({ ...r.input, externalDecision: r.modernDecision });
    } else {
      txs.push({ ...r.input });
    }
  }
  if (externalRows > 0) cannotVerify.push("an external system's own HOLD/SHIP decision");

  let batch;
  try {
    batch = runBatch(table, txs);
  } catch (e) {
    throw new ReportError('RECOMPUTE_FAILED', `Could not re-run the batch on the stored inputs: ${e.message}`);
  }
  if (batch.skipped.length > 0) {
    const s = batch.skipped[0];
    return result('batch', 'mismatch',
      { field: `results.${s.index}.input`, stored: short(report.results[s.index] && report.results[s.index].input), recomputed: `a valid order (${s.reason})` },
      cannotVerify);
  }

  const expected = buildBatchReport({
    batch: { ...batch, invalidRows: [] },
    source: report.inputSource,
    tableName: table.name,
    tableSource: report.decisionTable.source,
    tableText: report.decisionTable.text,
    tableFingerprint: fp,
  });
  // `note` is a constant produced by buildBatchReport, so it IS compared (a replaced note is caught).
  const ignore = new Set(['timestamp', 'inputSource', 'skipped', 'totals.skipped']);
  const diff = firstDiff(expected, report, ignore);
  if (diff) return result('batch', 'mismatch', diff, cannotVerify);

  // skipped is ignored in the field compare (its rows cannot be re-run), but its count must be
  // internally consistent with the reported skipped array.
  const skippedLen = Array.isArray(report.skipped) ? report.skipped.length : 0;
  if (report.totals.skipped !== skippedLen) {
    return result('batch', 'mismatch', { field: 'totals.skipped', stored: short(report.totals.skipped), recomputed: skippedLen }, cannotVerify);
  }
  return result('batch', 'reproduced', null, cannotVerify);
}

export async function verifyReport(report, { defaultTableText } = {}) {
  if (!isObj(report)) throw new ReportError('NOT_OBJECT', 'The report must be an object.');
  if (report.reportType === 'Decision Autopsy audit report' && report.schemaVersion === 3) return verifyAudit(report, defaultTableText);
  if (report.reportType === 'Decision Autopsy batch report' && report.schemaVersion === 2) return verifyBatch(report, defaultTableText);
  throw new ReportError('UNSUPPORTED', 'Not a supported report (audit schema 3 or batch schema 2).');
}
