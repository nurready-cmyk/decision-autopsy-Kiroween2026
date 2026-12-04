import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTableHealth } from '../src/table-health.mjs';
import { parseTable } from '../src/legacy/parser.mjs';
import { loadTable } from '../src/node/load-table.mjs';

const table = await loadTable();

test('A7: default table — no unreachable rules, no overlaps, one ELSE combo (C1=N,C2=Y), nothing irrelevant', () => {
  const h = analyzeTableHealth(table);
  assert.equal(h.capped, false);
  assert.equal(h.conditionCount, 2);
  assert.equal(h.combinations, 4);
  assert.deepEqual(h.unreachableRules, []);
  assert.deepEqual(h.overlaps, []);
  assert.deepEqual(h.irrelevantConditions, []);
  assert.equal(h.elseCombinations.length, 1);
  const combo = Object.fromEntries(h.elseCombinations[0].assignment.map((a) => [a.id, a.value]));
  assert.deepEqual(combo, { C1: 'N', C2: 'Y' });
});

test('detects an unreachable rule, an order-hidden conflict, an ELSE combo and an irrelevant condition', () => {
  // R1 and R2 both require C1=Y but give different actions; R1 is first, so R2 never fires.
  // When C1=N nothing matches → ELSE (HOLD). The action is HOLD whether C1 is Y or N, so C1 is
  // irrelevant to the outcome.
  const t = parseTable(`TABLE SYN
ORDER LEFT-TO-RIGHT FIRST-MATCH
RULES | R1 R2 ELSE
CONDITIONS
C1 CREDIT-LIMIT GT 0 | Y Y -
ACTIONS
A1 HOLD | X . X
A2 SHIP | . X .
END-TABLE`);
  const h = analyzeTableHealth(t);
  assert.deepEqual(h.unreachableRules, ['R2']);
  assert.equal(h.overlaps.length, 1);
  assert.deepEqual(h.overlaps[0].rules, ['R1', 'R2']);
  assert.equal(h.overlaps[0].actionsDiffer, true);
  assert.equal(h.elseCombinations.length, 1);
  assert.deepEqual(h.irrelevantConditions, ['C1']);
});

test('A8: a condition count over the cap is reported, not enumerated', () => {
  const h = analyzeTableHealth(table, { maxConditions: 1 });
  assert.equal(h.capped, true);
  assert.equal(h.conditionCount, 2);
  assert.equal(h.maxConditions, 1);
  assert.equal(h.combinations, undefined);
});

test('overlap with identical actions is reported but not flagged as a conflict', () => {
  // Both rules match C1=Y and both HOLD: an overlap, but actions do not differ.
  const t = parseTable(`TABLE SAME
ORDER LEFT-TO-RIGHT FIRST-MATCH
RULES | R1 R2 ELSE
CONDITIONS
C1 CREDIT-LIMIT GT 0 | Y Y -
ACTIONS
A1 HOLD | X X X
A2 SHIP | . . .
END-TABLE`);
  const h = analyzeTableHealth(t);
  assert.equal(h.overlaps.length, 1);
  assert.equal(h.overlaps[0].actionsDiffer, false);
  assert.deepEqual(h.unreachableRules, ['R2']);
});
