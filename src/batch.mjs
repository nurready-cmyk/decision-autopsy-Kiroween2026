// Batch evaluation: run many orders through both engines + comparison + risk.
// Pure (no Node/DOM APIs) so it runs in Node tests and in the browser. It reuses the
// shared input validation and the Stage 1 engines/comparison/risk unchanged — it never
// re-implements any rule or money math.
import { normalizeInput, InputError } from './input.mjs';
import { runLegacy } from './legacy/engine.mjs';
import { runModern } from './modern/engine.mjs';
import { compareResults, assessRisk } from './compare.mjs';

// Reads a candidate transaction id off a raw row for the "skipped" record, without trusting
// its type (the row may be malformed). Returns a string id or null.
function rawId(raw) {
  if (raw && typeof raw === 'object' && typeof raw.transactionId === 'string') return raw.transactionId;
  return null;
}

// Decisions an external system may report for the "check your own system" mode.
const EXTERNAL_DECISIONS = new Set(['HOLD', 'SHIP']);

// runBatch(table, transactions)
//   table        — the parsed legacy decision table (the legacy engine needs it; same arg
//                  order as runLegacy/runSuite).
//   transactions — an array of raw rows; money fields are integer cents, exactly like a
//                  normalizeInput record (see src/sample-batch.mjs).
//
// Every row is validated with the shared input validation (normalizeInput). Valid rows run
// through both engines, the comparison and the risk assessment. Invalid rows are collected
// separately as "skipped (invalid)" with a reason and are never counted in parity or totals.
// Money stays in integer cents throughout.
export function runBatch(table, transactions) {
  const list = Array.isArray(transactions) ? transactions : [];
  const rows = [];
  const skipped = [];

  list.forEach((raw, index) => {
    let input;
    try {
      input = normalizeInput(raw);
    } catch (e) {
      if (e instanceof InputError) {
        skipped.push({ index, transactionId: rawId(raw), code: e.code, field: e.field, reason: e.message });
        return;
      }
      throw e;
    }

    // Optional "check your own system" mode: a row may carry the decision the user's OWN
    // (external) system reached for this order. When present, we compare the legacy table
    // against that decision instead of the built-in demo modern engine. We have no trace for
    // an external system — only the legacy trace exists — so only its decision is used.
    const rawExternal = raw && typeof raw === 'object' ? raw.externalDecision : undefined;
    let external = null;
    if (rawExternal !== undefined && rawExternal !== null && String(rawExternal).trim() !== '') {
      external = String(rawExternal).trim().toUpperCase();
      if (!EXTERNAL_DECISIONS.has(external)) {
        skipped.push({ index, transactionId: input.transactionId, code: 'BAD_EXTERNAL', field: 'externalDecision', reason: `externalDecision must be HOLD or SHIP, got "${rawExternal}"` });
        return;
      }
    }

    // An evaluation error on one row (e.g. an overflowing COMPUTE in a custom table) skips
    // only that row with a reason; the rest of the batch still produces totals.
    try {
      const legacy = runLegacy(table, input);
      let modernDecision;
      let modernSource;
      let status;
      let risk;
      if (external) {
        modernDecision = external;
        modernSource = 'external';
        status = legacy.decision === external ? 'MATCH' : 'DISCREPANCY';
        risk = assessRisk(legacy, { decision: external }, input);
      } else {
        const modern = runModern(input);
        modernDecision = modern.decision;
        modernSource = 'demo-engine';
        status = compareResults(legacy, modern).status;
        risk = assessRisk(legacy, modern, input);
      }

      rows.push(Object.freeze({
        input,
        legacyDecision: legacy.decision,
        modernDecision,
        modernSource,
        status,
        amountAtRisk: risk.amountAtRisk,
      }));
    } catch (e) {
      skipped.push({ index, transactionId: input.transactionId, code: 'EVAL_ERROR', field: null, reason: String(e?.message ?? e) });
    }
  });

  const matches = rows.filter((r) => r.status === 'MATCH').length;
  const discrepancies = rows.length - matches;
  const totalAtRisk = rows.reduce((sum, r) => sum + r.amountAtRisk, 0);

  return Object.freeze({
    rows,
    skipped,
    totals: Object.freeze({
      count: rows.length,
      matches,
      discrepancies,
      parityRate: rows.length ? matches / rows.length : NaN,
      totalAtRisk,
    }),
  });
}
