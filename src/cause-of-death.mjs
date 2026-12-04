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
// A fixed probe pool: every combination of balance and shipment drawn from {0, one cent, $40k,
// the limit, one cent over the limit, well over} at a $100k limit. This spans below / at /
// one-cent-over / well-over on both axes and exposure exactly at and one cent over the limit.
// It is a FIXED, finite set: when two candidates agree on all of it we report that none of the
// probe orders tried separates them — never that they are identical on every possible input.
const PROBE_LIMIT = d(100000);
const PROBE_VALUES = [0, 1, d(40000), PROBE_LIMIT, PROBE_LIMIT + 1, d(150000)];
const PROBE_POOL = Object.freeze(PROBE_VALUES.flatMap((outstandingBalance, bi) =>
  PROBE_VALUES.map((shipmentValue, si) => Object.freeze({
    transactionId: `PROBE-${bi}-${si}`, creditLimit: PROBE_LIMIT, outstandingBalance, shipmentValue,
  }))));

const sameVector = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// Group the survivors by their answer vector over the whole pool, pick a greedy minimum set of
// probes that distinguishes every separable pair, and report groups that none of the probe orders
// tried separates (NOT a claim of identical behaviour on every possible input).
function separateFits(fits) {
  if (fits.length < 2) return { probes: [], unseparatedGroups: [] };
  const vectors = fits.map((c) => PROBE_POOL.map((p) => c.decide(p)));

  // Survivors that give the same answer on every probe tried — grouped so we can name them.
  const classes = [];
  fits.forEach((c, i) => {
    const cls = classes.find((k) => sameVector(vectors[k.rep], vectors[i]));
    if (cls) cls.members.push(i); else classes.push({ rep: i, members: [i] });
  });
  const unseparatedGroups = classes
    .filter((k) => k.members.length > 1)
    .map((k) => Object.freeze({
      ids: Object.freeze(k.members.map((m) => fits[m].id)),
      labels: Object.freeze(k.members.map((m) => fits[m].label)),
    }));

  // Separable pairs: those that differ somewhere in the pool.
  let pairs = [];
  for (let i = 0; i < fits.length; i += 1) {
    for (let j = i + 1; j < fits.length; j += 1) {
      if (!sameVector(vectors[i], vectors[j])) pairs.push([i, j]);
    }
  }
  // Greedy set cover: repeatedly take the probe distinguishing the most still-uncovered pairs.
  const chosen = [];
  while (pairs.length) {
    let bestP = null;
    let bestCover = [];
    for (const p of PROBE_POOL) {
      const cover = pairs.filter(([i, j]) => fits[i].decide(p) !== fits[j].decide(p));
      if (cover.length > bestCover.length) { bestCover = cover; bestP = p; }
    }
    if (!bestP || bestCover.length === 0) break; // no probe in the pool separates the rest
    chosen.push(bestP);
    const covered = new Set(bestCover.map(([i, j]) => `${i},${j}`));
    pairs = pairs.filter(([i, j]) => !covered.has(`${i},${j}`));
  }
  const probes = chosen.map((input) => Object.freeze({
    input,
    answers: Object.freeze(fits.map((c) => ({ id: c.id, label: c.label, decision: c.decide(input) }))),
  }));
  return { probes: Object.freeze(probes), unseparatedGroups: Object.freeze(unseparatedGroups) };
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
  const { probes, unseparatedGroups } = separateFits(fits);

  const strip = (c) => (c ? Object.freeze({ id: c.id, label: c.label, explained: c.explained }) : null);
  return Object.freeze({
    total,
    candidates: Object.freeze(candidates.map(strip)),
    fits: Object.freeze(fits.map(strip)),
    legacyFits: fits.some((c) => c.id === 'legacy'),
    probes,
    // Groups that none of the probe orders tried could separate (not a claim about all inputs).
    unseparatedGroups,
    best: strip(best),
  });
}
