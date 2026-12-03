import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createActiveTable } from '../src/legacy/active-table.mjs';
import { TableParseError } from '../src/legacy/parser.mjs';
import { runLegacy } from '../src/legacy/engine.mjs';
import { loadTableText } from '../src/node/load-table.mjs';
import { CASES } from '../src/cases.mjs';

const defaultText = await loadTableText();

// GOLDEN: the shipment pushes exposure over the limit while the balance alone stays under it,
// so the shipped table applies rule R2 → HOLD.
const golden = CASES.find((k) => k.id === 'GOLDEN').input;

// An alternative table that holds only when the balance alone is over the limit, ignoring the
// shipment. It is interpreted by the same parser and engine (no engine logic changes); it just
// expresses different rules, so GOLDEN flips HOLD → SHIP.
const ALT = `TABLE CREDIT-HOLD
ORDER LEFT-TO-RIGHT FIRST-MATCH
RULES | R1 ELSE
CONDITIONS
C1 OUTSTANDING-BALANCE GT CREDIT-LIMIT | Y -
ACTIONS
A1 HOLD | X .
A2 SHIP | . X
END-TABLE
`;

test('applying a valid alternative table changes the legacy decision for a given input', () => {
  const active = createActiveTable(defaultText);
  assert.equal(active.isCustom, false);
  assert.equal(runLegacy(active.table, golden).decision, 'HOLD'); // shipped rules HOLD

  const res = active.apply(ALT);
  assert.equal(res.ok, true);
  assert.equal(active.isCustom, true);
  assert.equal(active.text, ALT);
  assert.equal(runLegacy(active.table, golden).decision, 'SHIP'); // edited rules SHIP

  // Reset restores the shipped default and its decision.
  active.reset();
  assert.equal(active.isCustom, false);
  assert.equal(active.text, defaultText);
  assert.equal(runLegacy(active.table, golden).decision, 'HOLD');
});

test('an invalid edited table is rejected with the parser coded error and the previous table stays active', () => {
  const active = createActiveTable(defaultText);

  // Make a valid custom table active first, so we can prove IT survives a later bad edit.
  assert.equal(active.apply(ALT).ok, true);
  const before = active.table;
  assert.equal(runLegacy(active.table, golden).decision, 'SHIP');

  // An invalid condition entry ("Q") is rejected by the existing parser with a coded error
  // that carries the offending line number.
  const broken = ALT.replace('| Y -', '| Q -');
  const res = active.apply(broken);
  assert.equal(res.ok, false);
  assert.ok(res.error instanceof TableParseError);
  assert.equal(res.error.code, 'BAD_ENTRY');
  assert.equal(res.error.line, 5);

  // The previously valid (custom) table is untouched and still drives the decision.
  assert.equal(active.table, before);
  assert.equal(active.isCustom, true);
  assert.equal(active.text, ALT);
  assert.equal(runLegacy(active.table, golden).decision, 'SHIP');
});

test('createActiveTable surfaces a broken shipped default rather than hiding it', () => {
  assert.throws(() => createActiveTable('not a table'), TableParseError);
});
