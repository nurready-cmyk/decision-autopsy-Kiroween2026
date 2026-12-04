// Re-run a downloaded Decision Autopsy report and check it reproduces. Pure and async (SHA-256
// via Web Crypto); no Node/DOM APIs, no store, no localStorage. It reuses the real parser and
// engines, so "reproduced" means the stored inputs actually yield the stored results.
//
// Honesty: this proves the report is INTERNALLY CONSISTENT and reproducible from its own stored
// table and inputs. It does NOT prove who produced it, nor that the inputs and results were not
// rewritten together — a forger who recomputes consistently would also pass.

import { parseTable, TableParseError } from './legacy/parser.mjs';
import { runLegacy } from './legacy/engine.mjs';
import { runModern } from './modern/engine.mjs';
import { compareResults, assessRisk } from './compare.mjs';
import { InputError } from './input.mjs';
import { tableFingerprint } from './table-fingerprint.mjs';

export const MAX_REPORT_BYTES = 2 * 1024 * 1024; // 2 MB

export class ReportError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ReportError';
    this.code = code; // TOO_LARGE | NOT_JSON | NOT_OBJECT | UNSUPPORTED | BAD_SHAPE | BAD_TABLE | RECOMPUTE_FAILED
  }
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => deepEqual(a[k], b[k]));
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const short = (v) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s && s.length > 300 ? `${s.slice(0, 300)}…` : s;
};

// Parse and validate an untrusted report file. Throws ReportError with a clear code/message.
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

async function checkTable(report) {
  const recomputed = await tableFingerprint(report.decisionTable.text);
  const stored = report.decisionTable.sha256;
  if (recomputed !== stored) {
    return { table: null, mismatch: { field: 'decisionTable.sha256', stored: short(stored), recomputed } };
  }
  let table;
  try {
    table = parseTable(report.decisionTable.text);
  } catch (e) {
    const where = e instanceof TableParseError ? ` (${e.code})` : '';
    throw new ReportError('BAD_TABLE', `The stored decision table does not parse${where}: ${e.message}`);
  }
  return { table, mismatch: null };
}

function result(kind, mismatch, notes) {
  return Object.freeze({ kind, reproduced: !mismatch, mismatch: mismatch ?? null, notes: Object.freeze(notes) });
}

async function verifyAudit(report) {
  const { table, mismatch } = await checkTable(report);
  if (mismatch) return result('audit', mismatch, []);

  let legacy;
  let modern;
  try {
    legacy = runLegacy(table, report.input);
    modern = runModern(report.input);
  } catch (e) {
    const code = e instanceof InputError ? e.code : (e?.name ?? 'Error');
    throw new ReportError('RECOMPUTE_FAILED', `Could not re-run the engines on the stored input (${code}): ${e.message}`);
  }
  const comparison = compareResults(legacy, modern);
  const risk = assessRisk(legacy, modern, report.input);
  const storedRisk = isObj(report.riskAssessment) ? report.riskAssessment : {};

  const checks = [
    ['legacy.decision', report.results.legacy.decision, legacy.decision],
    ['modern.decision', report.results.modern.decision, modern.decision],
    ['comparison.status', report.comparison.status, comparison.status],
    ['riskAssessment.amountAtRisk', storedRisk.amountAtRisk, risk.amountAtRisk],
    ['riskAssessment.overLimitBy', storedRisk.overLimitBy, risk.overLimitBy],
  ];
  for (const [field, stored, recomputed] of checks) {
    if (stored !== recomputed) return result('audit', { field, stored: short(stored), recomputed: short(recomputed) }, []);
  }
  if (!deepEqual(report.results.legacy.trace, legacy.trace)) {
    return result('audit', { field: 'legacy.trace', stored: short(report.results.legacy.trace), recomputed: short(legacy.trace) }, []);
  }
  if (!deepEqual(report.results.modern.trace, modern.trace)) {
    return result('audit', { field: 'modern.trace', stored: short(report.results.modern.trace), recomputed: short(modern.trace) }, []);
  }
  return result('audit', null, ['Timestamps and the human review are not part of this check.']);
}

async function verifyBatch(report) {
  const { table, mismatch } = await checkTable(report);
  if (mismatch) return result('batch', mismatch, []);

  let externalRows = 0;
  let recomputedMatches = 0;
  let recomputedTotalAtRisk = 0;

  for (let i = 0; i < report.results.length; i += 1) {
    const row = report.results[i];
    if (!isObj(row) || !isObj(row.input)) {
      return result('batch', { field: `results[${i}].input`, stored: short(row && row.input), recomputed: '(an input object)' }, []);
    }
    let legacy;
    try {
      legacy = runLegacy(table, row.input);
    } catch (e) {
      const code = e instanceof InputError ? e.code : (e?.name ?? 'Error');
      throw new ReportError('RECOMPUTE_FAILED', `Row ${i + 1}: could not re-run the engine on the stored input (${code}): ${e.message}`);
    }
    if (legacy.decision !== row.legacyDecision) {
      return result('batch', { field: `results[${i}].legacyDecision`, stored: short(row.legacyDecision), recomputed: legacy.decision }, []);
    }

    const source = row.modernSource ?? 'demo-engine';
    let modernDecision;
    if (source === 'external') {
      externalRows += 1;
      modernDecision = row.modernDecision; // external decision is taken as given; not recomputable
    } else {
      modernDecision = runModern(row.input).decision;
      if (modernDecision !== row.modernDecision) {
        return result('batch', { field: `results[${i}].modernDecision`, stored: short(row.modernDecision), recomputed: modernDecision }, []);
      }
    }

    const status = legacy.decision === modernDecision ? 'MATCH' : 'DISCREPANCY';
    if (status !== row.status) {
      return result('batch', { field: `results[${i}].status`, stored: short(row.status), recomputed: status }, []);
    }
    const amount = assessRisk(legacy, { decision: modernDecision }, row.input).amountAtRisk;
    if (amount !== row.amountAtRisk) {
      return result('batch', { field: `results[${i}].amountAtRisk`, stored: short(row.amountAtRisk), recomputed: amount }, []);
    }
    if (status === 'MATCH') recomputedMatches += 1;
    recomputedTotalAtRisk += amount;
  }

  const t = report.totals;
  const totalChecks = [
    ['totals.count', t.count, report.results.length],
    ['totals.matches', t.matches, recomputedMatches],
    ['totals.discrepancies', t.discrepancies, report.results.length - recomputedMatches],
    ['totals.totalAtRisk', t.totalAtRisk, recomputedTotalAtRisk],
  ];
  for (const [field, stored, recomputed] of totalChecks) {
    if (stored !== recomputed) return result('batch', { field, stored: short(stored), recomputed: short(recomputed) }, []);
  }

  const notes = ['Timestamps are not part of this check.'];
  if (externalRows > 0) {
    notes.push(`${externalRows} external row${externalRows === 1 ? '' : 's'}: only the legacy decision and amount were recomputed — an external system's own decision is taken as recorded.`);
  }
  const skipped = Array.isArray(report.skipped) ? report.skipped.length : 0;
  if (skipped > 0) notes.push(`${skipped} skipped row${skipped === 1 ? '' : 's'} have no stored input and were not verified.`);
  return result('batch', null, notes);
}

export async function verifyReport(report) {
  if (!isObj(report)) throw new ReportError('NOT_OBJECT', 'The report must be an object.');
  if (report.reportType === 'Decision Autopsy audit report' && report.schemaVersion === 3) return verifyAudit(report);
  if (report.reportType === 'Decision Autopsy batch report' && report.schemaVersion === 2) return verifyBatch(report);
  throw new ReportError('UNSUPPORTED', 'Not a supported report (audit schema 3 or batch schema 2).');
}
