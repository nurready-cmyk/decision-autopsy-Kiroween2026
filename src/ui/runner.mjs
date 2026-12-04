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

// Analyse one input. An evaluation error (e.g. an overflowing COMPUTE in a custom table) is
// caught and returned as { input, error, runAt } so the UI shows an error state instead of
// crashing; callers must check `analysis.error` before reading engine results.
export function analyze(table, input) {
  try {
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
  } catch (e) {
    return Object.freeze({
      input,
      error: { name: e?.name ?? 'Error', message: String(e?.message ?? e) },
      runAt: new Date().toISOString(),
    });
  }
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
    // Contain an evaluation error on one case (a pathological custom table can throw) so the
    // Test Lab records it as errored and still renders the rest of the suite.
    try {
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
        errored: false,
      });
    } catch (e) {
      return Object.freeze({
        id: k.id,
        input: k.input,
        expectedLegacy: k.expectedLegacy,
        expectedModern: k.expectedModern,
        expectedStatus: k.expectedStatus,
        errored: true,
        error: { name: e?.name ?? 'Error', message: String(e?.message ?? e) },
        legacyPass: false,
        modernPass: false,
        pass: false,
      });
    }
  });
  const invalid = INVALID_CASES.map((k) => {
    const legacy = rejection(() => runLegacy(table, k.input));
    const modern = rejection(() => runModern(k.input));
    const ok = (r) => r.rejected && r.code === k.code && r.field === k.field;
    return Object.freeze({ id: k.id, input: k.input, field: k.field, code: k.code, legacy, modern, pass: ok(legacy) && ok(modern) });
  });
  const durationMs = performance.now() - t0;
  const match = cases.filter((k) => !k.errored && k.comparison.status === 'MATCH').length;
  const discrepancy = cases.filter((k) => !k.errored && k.comparison.status === 'DISCREPANCY').length;
  const errored = cases.filter((k) => k.errored).length;
  const compared = match + discrepancy;
  return Object.freeze({
    trigger,
    runAt: new Date().toISOString(),
    durationMs,
    cases,
    invalid,
    totals: Object.freeze({
      executed: cases.length,
      match,
      discrepancy,
      errored,
      pass: cases.filter((k) => k.pass).length,
      fail: cases.filter((k) => !k.pass).length,
      parityRate: compared ? match / compared : NaN,
      invalidExecuted: invalid.length,
      invalidPass: invalid.filter((k) => k.pass).length,
    }),
  });
}
