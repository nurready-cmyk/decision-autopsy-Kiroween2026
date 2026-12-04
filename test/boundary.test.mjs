import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateBoundaryCases, boundarySweep, DEFAULT_SEED } from '../src/boundary.mjs';
import { runLegacy } from '../src/legacy/engine.mjs';
import { runModern } from '../src/modern/engine.mjs';
import { parseTable } from '../src/legacy/parser.mjs';
import { loadTable } from '../src/node/load-table.mjs';

const table = await loadTable();

test('generator is deterministic: same seed yields identical cases', () => {
  const a = generateBoundaryCases(1000, DEFAULT_SEED);
  const b = generateBoundaryCases(1000, DEFAULT_SEED);
  assert.deepEqual(a, b);
  assert.equal(a.length, 1000);
});

test('a different seed yields a different set', () => {
  const a = generateBoundaryCases(1000, DEFAULT_SEED);
  const b = generateBoundaryCases(1000, DEFAULT_SEED + 1);
  assert.notDeepEqual(a, b);
});

test('property: on the default table legacy HOLD iff balance + shipment > limit', () => {
  for (const input of generateBoundaryCases(1000)) {
    const exposure = input.outstandingBalance + input.shipmentValue;
    const expectHold = exposure > input.creditLimit;
    assert.equal(runLegacy(table, input).decision === 'HOLD', expectHold,
      `${input.transactionId}: exposure ${exposure} vs limit ${input.creditLimit}`);
  }
});

test('property: all money stays integer cents and non-negative', () => {
  for (const input of generateBoundaryCases(1000)) {
    for (const f of ['creditLimit', 'outstandingBalance', 'shipmentValue']) {
      assert.ok(Number.isSafeInteger(input[f]) && input[f] >= 0, `${f} = ${input[f]}`);
    }
  }
});

test('property: engines never mutate their input', () => {
  for (const input of generateBoundaryCases(200)) {
    const snapshot = JSON.stringify(input);
    runLegacy(table, input);
    runModern(input);
    assert.equal(JSON.stringify(input), snapshot, 'input must be unchanged after both engines run');
  }
});

test('property: both engines are deterministic across repeated runs', () => {
  for (const input of generateBoundaryCases(200)) {
    assert.deepEqual(runLegacy(table, input), runLegacy(table, input));
    assert.deepEqual(runModern(input), runModern(input));
  }
});

test('boundary sweep: >=1000 cases, finds divergences and a one-cent-over counterexample', () => {
  const sweep = boundarySweep(table, { count: 1000 });
  assert.equal(sweep.total, 1000);
  assert.ok(sweep.divergences > 0, 'the defect produces divergences near the limit');
  assert.ok(sweep.smallest, 'a smallest counterexample exists');
  // The smallest counterexample is exactly one cent over the limit.
  assert.equal(sweep.smallest.overLimitBy, 1);
  assert.equal(sweep.smallest.legacyDecision, 'HOLD');
  assert.equal(sweep.smallest.modernDecision, 'SHIP');
  assert.equal(sweep.smallest.amountAtRisk, sweep.smallest.input.shipmentValue);
});

test('boundary sweep is deterministic', () => {
  assert.deepEqual(boundarySweep(table, { count: 500 }), boundarySweep(table, { count: 500 }));
});

test('boundary sweep: a table that holds AT the limit yields a counterexample exactly at the limit (overLimitBy 0)', () => {
  // GE table: HOLD when exposure is at or above the limit. The smallest divergence is then at
  // exposure == limit, so overLimitBy must be exactly 0 (the UI must say "exactly at the limit").
  const geTable = parseTable(`TABLE GE
ORDER LEFT-TO-RIGHT FIRST-MATCH
COMPUTE EXPOSURE = OUTSTANDING-BALANCE + SHIPMENT-VALUE
RULES | R1 ELSE
CONDITIONS
C1 EXPOSURE GE CREDIT-LIMIT | Y -
ACTIONS
A1 HOLD | X .
A2 SHIP | . X
END-TABLE`);
  const sweep = boundarySweep(geTable, { count: 1000 });
  assert.ok(sweep.divergences > 0);
  assert.equal(sweep.smallest.overLimitBy, 0);
  assert.equal(sweep.smallest.legacyDecision, 'HOLD');
  assert.equal(sweep.smallest.modernDecision, 'SHIP');
});
