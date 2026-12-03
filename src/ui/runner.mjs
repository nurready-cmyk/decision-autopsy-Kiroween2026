// Runs the real engines for the UI. No DOM; every decision comes from the engines.
import { CASES, INVALID_CASES } from '../cases.mjs';
import { runLegacy } from '../legacy/engine.mjs';
import { runModern } from '../modern/engine.mjs';
import { compareResults, assessRisk } from '../compare.mjs';
import { InputError } from '../input.mjs';
import { formatCents } from './format.mjs';

// Money values in the business-facing explanation are shown in dollars (e.g. "$107,000.00"),
// consistent with the Evidence screen. The structured differences stay in raw cents.
const moneyExplanation = (v) => (typeof v === 'number' && Number.isSafeInteger(v) ? formatCents(v) : v);

export function analyze(table, input) {
  const legacy = runLegacy(table, input);
  const modern = runModern(input);
  return Object.freeze({
    input,
    legacy,
    modern,
    comparison: compareResults(legacy, modern, { formatValue: moneyExplanation }),
    risk: assessRisk(legacy, modern, input),
    runAt: new Date().toISOString(),
  });
}

function rejection(run) {
  try {
    return { rejected: false, decision: run().decision };
  } catch (e) {
    if (e instanceof InputError) return { rejected: true, code: e.code, field: e.field, message: e.message };
    return { rejected: true, code: e?.name ?? 'Error', field: null, message: String(e?.message ?? e) };
  }
}

// PASS = an engine returned its expected decision. MATCH/DISCREPANCY = the engines agree or not.
export function runSuite(table, trigger) {
  const t0 = performance.now();
  const cases = CASES.map((k) => {
    const legacy = runLegacy(table, k.input);
    const modern = runModern(k.input);
    const comparison = compareResults(legacy, modern);
    const legacyPass = legacy.decision === k.expectedLegacy;
    const modernPass = modern.decision === k.expectedModern;
    return Object.freeze({
      id: k.id,
      input: k.input,
      expectedLegacy: k.expectedLegacy,
      expectedModern: k.expectedModern,
      expectedStatus: k.expectedStatus,
      legacy,
      modern,
      comparison,
      legacyPass,
      modernPass,
      pass: legacyPass && modernPass,
    });
  });
  const invalid = INVALID_CASES.map((k) => {
    const legacy = rejection(() => runLegacy(table, k.input));
    const modern = rejection(() => runModern(k.input));
    const ok = (r) => r.rejected && r.code === k.code && r.field === k.field;
    return Object.freeze({ id: k.id, input: k.input, field: k.field, code: k.code, legacy, modern, pass: ok(legacy) && ok(modern) });
  });
  const durationMs = performance.now() - t0;
  const match = cases.filter((k) => k.comparison.status === 'MATCH').length;
  return Object.freeze({
    trigger,
    runAt: new Date().toISOString(),
    durationMs,
    cases,
    invalid,
    totals: Object.freeze({
      executed: cases.length,
      match,
      discrepancy: cases.length - match,
      pass: cases.filter((k) => k.pass).length,
      fail: cases.filter((k) => !k.pass).length,
      parityRate: cases.length ? match / cases.length : NaN,
      invalidExecuted: invalid.length,
      invalidPass: invalid.filter((k) => k.pass).length,
    }),
  });
}
