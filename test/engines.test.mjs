import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseTable } from '../src/legacy/parser.mjs';
import { runLegacy } from '../src/legacy/engine.mjs';
import { runModern } from '../src/modern/engine.mjs';
import { compareResults, assessRisk } from '../src/compare.mjs';
import { normalizeInput, InputError } from '../src/input.mjs';
import { loadTable } from '../src/node/load-table.mjs';
import { CASES, INVALID_CASES } from '../src/cases.mjs';

const table = await loadTable();

for (const k of CASES) {
  test(`case ${k.id}: legacy ${k.expectedLegacy}, modern ${k.expectedModern}`, () => {
    const l = runLegacy(table, k.input);
    const m = runModern(k.input);
    assert.equal(l.decision, k.expectedLegacy, 'legacy decision');
    assert.equal(m.decision, k.expectedModern, 'modern decision');
    assert.equal(compareResults(l, m).status, k.expectedStatus);
  });
}

test('suite result: 10 MATCH, 2 DISCREPANCY', () => {
  const s = CASES.map((k) => compareResults(runLegacy(table, k.input), runModern(k.input)).status);
  assert.equal(s.filter((x) => x === 'MATCH').length, 10);
  assert.equal(s.filter((x) => x === 'DISCREPANCY').length, 2);
});

test('invalid inputs are rejected by input, both engines', () => {
  for (const k of INVALID_CASES) {
    const check = (e) => e instanceof InputError && e.code === k.code && e.field === k.field;
    assert.throws(() => normalizeInput(k.input), check, k.id);
    assert.throws(() => runLegacy(table, k.input), check, k.id);
    assert.throws(() => runModern(k.input), check, k.id);
  }
});

test('normalized input is frozen integer cents', () => {
  const n = normalizeInput({ transactionId: 'x', creditLimit: 1, outstandingBalance: 2, shipmentValue: 3, extra: 9 });
  assert.ok(Object.isFrozen(n));
  assert.deepEqual(Object.keys(n), ['transactionId', 'creditLimit', 'outstandingBalance', 'shipmentValue']);
  assert.equal(normalizeInput({ transactionId: 'x', creditLimit: Number.MAX_SAFE_INTEGER, outstandingBalance: 0, shipmentValue: 0 }).creditLimit, Number.MAX_SAFE_INTEGER);
});

test('boundary: exposure equal to limit ships, one cent over holds', () => {
  const at = { transactionId: 'a', creditLimit: 100, outstandingBalance: 60, shipmentValue: 40 };
  const over = { ...at, shipmentValue: 41 };
  assert.equal(runLegacy(table, at).decision, 'SHIP');
  assert.equal(runLegacy(table, over).decision, 'HOLD');
  assert.equal(runModern({ ...at, outstandingBalance: 100, shipmentValue: 0 }).decision, 'SHIP');
  assert.equal(runModern({ ...at, outstandingBalance: 101, shipmentValue: 0 }).decision, 'HOLD');
});

test('rule order: first matching rule wins, even if a later rule also matches', () => {
  const t = parseTable(`TABLE O
ORDER LEFT-TO-RIGHT FIRST-MATCH
RULES | R1 R2 ELSE
CONDITIONS
C1 CREDIT-LIMIT GT 0 | Y Y -
ACTIONS
A1 FIRST | X . .
A2 SECOND | . X .
A3 OTHER | . . X
END-TABLE`);
  const r = runLegacy(t, { transactionId: 'o', creditLimit: 5, outstandingBalance: 0, shipmentValue: 0 });
  assert.equal(r.decision, 'FIRST');
  assert.equal(r.trace.matchedRule, 'R1');
});

test('ELSE applies when no rule matches (table drives the result)', () => {
  const t = parseTable(`TABLE E
ORDER LEFT-TO-RIGHT FIRST-MATCH
RULES | R1 ELSE
CONDITIONS
C1 CREDIT-LIMIT GT 100 | Y -
ACTIONS
A1 YES | X .
A2 FALLBACK | . X
END-TABLE`);
  const r = runLegacy(t, { transactionId: 'e', creditLimit: 5, outstandingBalance: 0, shipmentValue: 0 });
  assert.equal(r.decision, 'FALLBACK');
  assert.equal(r.trace.matchedRule, 'ELSE');
});

test('legacy engine follows the table: changing the table changes the decision', () => {
  const flipped = parseTable(`TABLE F
ORDER LEFT-TO-RIGHT FIRST-MATCH
RULES | R1 ELSE
CONDITIONS
C1 CREDIT-LIMIT GT 0 | Y -
ACTIONS
A1 HOLD | X .
A2 SHIP | . X
END-TABLE`);
  assert.equal(runLegacy(flipped, CASES[1].input).decision, 'HOLD');
  assert.equal(runLegacy(table, CASES[1].input).decision, 'SHIP');
});

test('credit-hold table: all four paths (R1, R2, R3 and ELSE shape)', () => {
  const base = { transactionId: 't', creditLimit: 100 };
  assert.equal(runLegacy(table, { ...base, outstandingBalance: 150, shipmentValue: 1 }).trace.matchedRule, 'R1');
  assert.equal(runLegacy(table, { ...base, outstandingBalance: 90, shipmentValue: 20 }).trace.matchedRule, 'R2');
  assert.equal(runLegacy(table, { ...base, outstandingBalance: 90, shipmentValue: 10 }).trace.matchedRule, 'R3');
});

test('ELSE fail-safe: the impossible C1=N,C2=Y combination fires ELSE on a synthetic table', () => {
  // Real credit-hold rules never produce C1=N with C2=Y (balance over limit forces
  // exposure over limit), so ELSE is a documented completeness fail-safe. A synthetic
  // table lets us force that combination and prove ELSE fires with its HOLD action.
  const impossible = parseTable(`TABLE FAILSAFE
ORDER LEFT-TO-RIGHT FIRST-MATCH
RULES | R1 R2 R3 ELSE
CONDITIONS
C1 OUTSTANDING-BALANCE GT CREDIT-LIMIT | Y Y N -
C2 SHIPMENT-VALUE GT CREDIT-LIMIT | Y N N -
ACTIONS
A1 HOLD | X X . X
A2 SHIP | . . X .
END-TABLE`);
  // balance below limit (C1=N) but shipment above limit (C2=Y): no R1/R2/R3 matches.
  const r = runLegacy(impossible, { transactionId: 'fs', creditLimit: 100, outstandingBalance: 50, shipmentValue: 200 });
  assert.equal(r.trace.matchedRule, 'ELSE');
  assert.equal(r.decision, 'HOLD');
  // The real credit-hold table's ELSE column is also a HOLD fail-safe.
  assert.equal(table.rules.at(-1).id, 'ELSE');
  assert.equal(table.rules.at(-1).action, 'HOLD');
});

test('trace: legacy read outstandingBalance and shipmentValue; modern did not read shipmentValue', () => {
  const k = CASES[0].input;
  const l = runLegacy(table, k).trace;
  const m = runModern(k).trace;
  assert.ok(l.fieldsRead.includes('outstandingBalance'));
  assert.ok(l.fieldsRead.includes('shipmentValue'));
  assert.ok(!m.fieldsRead.includes('shipmentValue'));
  assert.deepEqual(m.fieldsRead, ['outstandingBalance', 'creditLimit']);
});

test('trace: recorded values and shape are accurate', () => {
  const l = runLegacy(table, CASES[0].input);
  assert.deepEqual(l.trace.computed, [{
    name: 'exposure', expression: 'outstandingBalance + shipmentValue',
    operands: { outstandingBalance: 9200000, shipmentValue: 1500000 }, result: 10700000,
  }]);
  assert.deepEqual(l.trace.conditions[0], {
    id: 'C1', expression: 'exposure > creditLimit',
    actualValues: { exposure: 10700000, creditLimit: 10000000 }, result: true,
  });
  assert.equal(l.trace.matchedRule, 'R2');
  assert.equal(l.trace.action, 'HOLD');
  const m = runModern(CASES[0].input);
  assert.equal(m.trace.computed[0].result, 9200000);
  assert.equal(m.trace.conditions[0].result, false);
  assert.equal(m.trace.action, 'SHIP');
  for (const t of [l.trace, m.trace]) {
    assert.deepEqual(Object.keys(t).sort(), ['action', 'computed', 'conditions', 'fieldsRead', 'matchedRule']);
  }
});

test('determinism: same input twice gives identical output', () => {
  for (const k of CASES) {
    assert.deepEqual(runLegacy(table, k.input), runLegacy(table, k.input));
    assert.deepEqual(runModern(k.input), runModern(k.input));
    const a = compareResults(runLegacy(table, k.input), runModern(k.input));
    const b = compareResults(runLegacy(table, k.input), runModern(k.input));
    assert.deepEqual(a, b);
  }
});

test('comparison: GOLDEN differences are found from the traces', () => {
  const r = compareResults(runLegacy(table, CASES[0].input), runModern(CASES[0].input));
  assert.equal(r.status, 'DISCREPANCY');
  const kinds = r.differences.map((d) => `${d.kind}:${d.subject}`);
  assert.deepEqual(kinds, ['decision:decision', 'field-read:shipmentValue', 'computed-value:exposure', 'condition-outcome:C1', 'condition-presence:C2']);
});

test('explanation is built from the differences, not fixed text', () => {
  const r = compareResults(runLegacy(table, CASES[0].input), runModern(CASES[0].input));
  assert.match(r.explanation, /Legacy read shipmentValue, Modern did not\./);
  assert.match(r.explanation, /Legacy returned HOLD, Modern returned SHIP/);
  // Synthetic results with a different shape yield a different, matching explanation.
  const mk = (decision, fieldsRead) => ({ decision, trace: { fieldsRead, computed: [], conditions: [], matchedRule: 'X', action: decision } });
  const s = compareResults(mk('SHIP', ['a']), mk('HOLD', ['a', 'zzz']));
  assert.match(s.explanation, /Modern read zzz, Legacy did not\./);
  assert.doesNotMatch(s.explanation, /shipmentValue/);
  const same = compareResults(mk('SHIP', ['a']), mk('SHIP', ['a']));
  assert.equal(same.status, 'MATCH');
  assert.deepEqual(same.differences, []);
  assert.equal(same.explanation, 'Both engines returned SHIP.');
});

test('MATCH cases can still report internal differences', () => {
  const r = compareResults(runLegacy(table, CASES[1].input), runModern(CASES[1].input));
  assert.equal(r.status, 'MATCH');
  assert.ok(r.differences.some((d) => d.kind === 'field-read'));
});

// --- amount at risk ---------------------------------------------------------
const caseById = (id) => CASES.find((k) => k.id === id);
const riskFor = (id) => {
  const k = caseById(id);
  return assessRisk(runLegacy(table, k.input), runModern(k.input), normalizeInput(k.input));
};

test('amountAtRisk: GOLDEN releases the whole shipment and is $7,000 over the limit', () => {
  const risk = riskFor('GOLDEN');
  assert.equal(risk.amountAtRisk, 1500000); // the $15,000 shipment wrongly released
  assert.equal(risk.overLimitBy, 700000); // legacy exposure $107,000 - $100,000 limit
});

test('amountAtRisk: a matching case puts no money at risk', () => {
  const risk = riskFor('BELOW_LIMIT'); // both engines SHIP
  assert.equal(risk.amountAtRisk, 0);
  assert.equal(risk.overLimitBy, 0);
});

test('amountAtRisk: ONE_CENT_OVER releases exactly its shipment value', () => {
  const risk = riskFor('ONE_CENT_OVER');
  assert.equal(risk.amountAtRisk, caseById('ONE_CENT_OVER').input.shipmentValue);
  assert.equal(risk.amountAtRisk, 1500001);
});

// --- engine independence ---------------------------------------------------
async function importsOf(file) {
  const src = await readFile(file, 'utf8');
  return [...src.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
}

test('independence: modern import graph never touches legacy', async () => {
  const seen = new Set();
  const walk = async (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const spec of await importsOf(file)) {
      assert.ok(!/legacy/i.test(spec), `${file} imports ${spec}`);
      if (spec.startsWith('.')) await walk(new URL(spec, pathToFileURL(file)).pathname);
    }
  };
  await walk(new URL('../src/modern/engine.mjs', import.meta.url).pathname);
  assert.ok(seen.size >= 2);
});

test('independence: modern engine runs and passes with src/legacy absent', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'modern-only-'));
  try {
    const src = new URL('../src/', import.meta.url).pathname;
    await cp(join(src, 'modern'), join(dir, 'src/modern'), { recursive: true });
    await cp(join(src, 'input.mjs'), join(dir, 'src/input.mjs'));
    await cp(join(src, 'cases.mjs'), join(dir, 'src/cases.mjs'));
    const { runModern: run } = await import(pathToFileURL(join(dir, 'src/modern/engine.mjs')).href);
    const { CASES: cs } = await import(pathToFileURL(join(dir, 'src/cases.mjs')).href);
    for (const k of cs) assert.equal(run(k.input).decision, k.expectedModern, k.id);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
