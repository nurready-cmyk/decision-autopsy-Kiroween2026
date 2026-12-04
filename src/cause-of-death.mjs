// "Cause of death": diagnose how an external credit system decides, from the HOLD/SHIP decisions
// it recorded in a batch. Pure — no Node/DOM APIs, no dependencies. Money is integer cents.
//
// It tests a fixed set of simple candidate behaviours against the external decisions and reports
// which ones are CONSISTENT with every row. It never claims proof: several different systems can
// produce the same decisions on a given batch, so the result is always "consistent with N of N",
// and a probe order is offered to tell survivors apart.

// The "same as the legacy table" candidate is injected so it can reflect the ACTIVE table; the
// default is the shipped rule: HOLD only if exposure (balance + shipment) exceeds the limit.
export function defaultLegacyDecide(input) {
  return input.outstandingBalance + input.shipmentValue > input.creditLimit ? 'HOLD' : 'SHIP';
}

export function candidateModels(legacyDecide = defaultLegacyDecide) {
  return [
    { id: 'legacy', label: 'Same as the legacy table', decide: (i) => legacyDecide(i) },
    { id: 'ignores-shipment', label: 'Ignores the shipment value', decide: (i) => (i.outstandingBalance > i.creditLimit ? 'HOLD' : 'SHIP') },
    { id: 'ignores-balance', label: 'Ignores the outstanding balance', decide: (i) => (i.shipmentValue > i.creditLimit ? 'HOLD' : 'SHIP') },
    { id: 'exposure-ge', label: 'Also holds when exposure equals the limit', decide: (i) => (i.outstandingBalance + i.shipmentValue >= i.creditLimit ? 'HOLD' : 'SHIP') },
    { id: 'always-ship', label: 'Always ships', decide: () => 'SHIP' },
    { id: 'always-hold', label: 'Always holds', decide: () => 'HOLD' },
  ];
}

const d = (dollars) => dollars * 100;
// A fixed, deterministic set of valid probe orders spanning the distinguishing cases (exposure at
// the limit, shipment-only over, balance-only over, well within, well over). Used to separate
// candidates that survived the batch.
const PROBES = Object.freeze([
  { transactionId: 'PROBE-AT-LIMIT', creditLimit: d(100000), outstandingBalance: d(40000), shipmentValue: d(60000) },
  { transactionId: 'PROBE-SHIPMENT-OVER', creditLimit: d(100000), outstandingBalance: 0, shipmentValue: d(150000) },
  { transactionId: 'PROBE-BALANCE-OVER', creditLimit: d(100000), outstandingBalance: d(150000), shipmentValue: 0 },
  { transactionId: 'PROBE-WITHIN', creditLimit: d(100000), outstandingBalance: d(10000), shipmentValue: d(10000) },
  { transactionId: 'PROBE-OVER', creditLimit: d(100000), outstandingBalance: d(90000), shipmentValue: d(50000) },
].map((p) => Object.freeze(p)));

// Find a probe on which the surviving candidates disagree (≥2 distinct answers), with each one's
// answer. Returns null when they agree on every probe (indistinguishable on this set).
function findProbe(fits) {
  for (const input of PROBES) {
    const answers = fits.map((c) => ({ id: c.id, label: c.label, decision: c.decide(input) }));
    if (new Set(answers.map((a) => a.decision)).size > 1) {
      return Object.freeze({ input, answers: Object.freeze(answers) });
    }
  }
  return null;
}

// rows: [{ input: {transactionId?, creditLimit, outstandingBalance, shipmentValue}, externalDecision }]
export function diagnoseExternal(rows, { legacyDecide = defaultLegacyDecide } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const total = list.length;
  const models = candidateModels(legacyDecide);

  const candidates = models.map((c) => {
    const explained = list.reduce((n, r) => n + (c.decide(r.input) === r.externalDecision ? 1 : 0), 0);
    return { id: c.id, label: c.label, explained, decide: c.decide };
  });
  candidates.sort((a, b) => b.explained - a.explained);

  const fits = candidates.filter((c) => total > 0 && c.explained === total);
  const best = candidates[0] ?? null;
  const probe = fits.length > 1 ? findProbe(fits) : null;

  const strip = (c) => (c ? Object.freeze({ id: c.id, label: c.label, explained: c.explained }) : null);
  return Object.freeze({
    total,
    candidates: Object.freeze(candidates.map(strip)),
    fits: Object.freeze(fits.map(strip)),
    best: strip(best),
    probe,
  });
}
