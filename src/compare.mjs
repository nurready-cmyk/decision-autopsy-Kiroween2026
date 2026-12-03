// Deterministic comparison of two engine results. No knowledge of any specific defect.

const only = (a, b) => a.filter((x) => !b.includes(x));
const show = (v) => JSON.stringify(v);

// `options.formatValue(value)` lets a caller present money values in the explanation
// (e.g. cents -> "$107,000.00"). It only affects the prose; the structured `differences`
// always carry the raw values. Defaults to identity, so comparison stays deterministic.
export function compareResults(legacy, modern, options = {}) {
  const format = typeof options.formatValue === 'function' ? options.formatValue : (v) => v;
  const differences = [];
  const L = legacy.trace;
  const M = modern.trace;

  if (legacy.decision !== modern.decision) {
    differences.push({ kind: 'decision', subject: 'decision', legacy: legacy.decision, modern: modern.decision });
  }

  for (const f of only(L.fieldsRead, M.fieldsRead).sort()) {
    differences.push({ kind: 'field-read', subject: f, legacy: 'read', modern: 'not read' });
  }
  for (const f of only(M.fieldsRead, L.fieldsRead).sort()) {
    differences.push({ kind: 'field-read', subject: f, legacy: 'not read', modern: 'read' });
  }

  const lc = new Map(L.computed.map((c) => [c.name, c]));
  const mc = new Map(M.computed.map((c) => [c.name, c]));
  for (const name of [...new Set([...lc.keys(), ...mc.keys()])].sort()) {
    const a = lc.get(name);
    const b = mc.get(name);
    if (a && b) {
      if (a.result !== b.result) {
        differences.push({
          kind: 'computed-value', subject: name, legacy: a.result, modern: b.result,
          legacyExpression: a.expression, modernExpression: b.expression,
        });
      }
    } else {
      differences.push({
        kind: 'computed-presence', subject: name,
        legacy: a ? 'computed' : 'not computed', modern: b ? 'computed' : 'not computed',
      });
    }
  }

  const lk = new Map(L.conditions.map((c) => [c.id, c]));
  const mk = new Map(M.conditions.map((c) => [c.id, c]));
  for (const id of [...new Set([...lk.keys(), ...mk.keys()])].sort()) {
    const a = lk.get(id);
    const b = mk.get(id);
    if (a && b) {
      if (a.result !== b.result) {
        differences.push({
          kind: 'condition-outcome', subject: id, legacy: a.result, modern: b.result,
          legacyExpression: a.expression, modernExpression: b.expression,
        });
      }
    } else {
      differences.push({
        kind: 'condition-presence', subject: id,
        legacy: a ? 'evaluated' : 'not evaluated', modern: b ? 'evaluated' : 'not evaluated',
      });
    }
  }

  const status = legacy.decision === modern.decision ? 'MATCH' : 'DISCREPANCY';
  // On MATCH the engines agree, so every trace difference is a "supporting" detail,
  // not a discrepancy. On DISCREPANCY the differences explain the disagreement.
  const category = status === 'MATCH' ? 'supporting' : 'discrepancy';
  const labelled = differences.map((d) => ({ ...d, category }));
  return { status, differences: labelled, explanation: explain(status, legacy.decision, modern.decision, labelled, format) };
}

const TEMPLATES = {
  decision: (d) => `Decisions differ: Legacy returned ${d.legacy}, Modern returned ${d.modern}.`,
  'field-read': (d) => (d.legacy === 'read'
    ? `Legacy read ${d.subject}, Modern did not.`
    : `Modern read ${d.subject}, Legacy did not.`),
  'computed-value': (d, fmt) =>
    `Computed value ${d.subject} was ${fmt(d.legacy)} in Legacy (${d.legacyExpression}) and ${fmt(d.modern)} in Modern (${d.modernExpression}).`,
  'computed-presence': (d) => (d.legacy === 'computed'
    ? `Legacy computed ${d.subject}, Modern did not.`
    : `Modern computed ${d.subject}, Legacy did not.`),
  'condition-outcome': (d) =>
    `Condition ${d.subject} was ${show(d.legacy)} in Legacy (${d.legacyExpression}) and ${show(d.modern)} in Modern (${d.modernExpression}).`,
  'condition-presence': (d) => (d.legacy === 'evaluated'
    ? `Legacy evaluated condition ${d.subject}, Modern did not.`
    : `Modern evaluated condition ${d.subject}, Legacy did not.`),
};

function explain(status, ld, md, differences, fmt = (v) => v) {
  const parts = [];
  if (status === 'MATCH') {
    parts.push(`Both engines returned ${ld}.`);
    if (differences.length) parts.push('Supporting differences (no effect on this matching decision):');
  }
  for (const d of differences) parts.push(TEMPLATES[d.kind](d, fmt));
  return parts.join(' ');
}

// --- Business impact of a disagreement --------------------------------------
// The money a wrong go-live decision would release, in integer cents. A disagreement
// only releases money when the MODERN engine SHIPS a transaction the LEGACY engine HOLDS:
// a shipment goes out that the trusted system would have stopped. In every other case
// (the engines agree, or the disagreement errs the safe way) nothing is wrongly released,
// so amountAtRisk is 0.
//
//   amountAtRisk — the transaction's shipment value (the money wrongly released).
//   overLimitBy  — legacy exposure minus the credit limit (how far past the limit the
//                  legacy engine saw the account). Only meaningful when money is at risk.
//
// `input` is the normalized transaction (integer cents). This stays in the engine/comparison
// layer and is covered by tests; the UI only formats the numbers it returns.
export function assessRisk(legacy, modern, input) {
  const modernShipsLegacyHolds =
    legacy.decision !== modern.decision && legacy.decision === 'HOLD' && modern.decision === 'SHIP';
  if (!modernShipsLegacyHolds) {
    return { amountAtRisk: 0, overLimitBy: 0 };
  }
  const exposure = legacyExposure(legacy, input);
  return {
    amountAtRisk: input.shipmentValue,
    overLimitBy: exposure - input.creditLimit,
  };
}

// Exposure as the legacy engine computed it (outstanding balance + shipment value).
// Prefer the value the engine actually recorded in its trace; fall back to the arithmetic
// if a bare result without a trace is passed in.
function legacyExposure(legacy, input) {
  const computed = legacy.trace?.computed?.find((c) => c.name === 'exposure');
  return computed ? computed.result : input.outstandingBalance + input.shipmentValue;
}
