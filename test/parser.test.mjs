import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTable, TableParseError, MAX_TABLE_CHARS } from '../src/legacy/parser.mjs';
import { loadTable, loadTableText } from '../src/node/load-table.mjs';

const VALID = `TABLE T
ORDER LEFT-TO-RIGHT FIRST-MATCH
COMPUTE EXPOSURE = OUTSTANDING-BALANCE + SHIPMENT-VALUE
RULES | R1 R2 ELSE
CONDITIONS
C1 EXPOSURE GT CREDIT-LIMIT | Y N -
ACTIONS
A1 HOLD | X . X
A2 SHIP | . X .
END-TABLE
`;
const bad = (from, to, code) => {
  const text = VALID.replace(from, to);
  assert.notEqual(text, VALID, 'mutation must change the table');
  assert.throws(() => parseTable(text), (e) => e instanceof TableParseError && e.code === code, `expected ${code}`);
};

test('parses a valid table', () => {
  const t = parseTable(VALID);
  assert.equal(t.name, 'T');
  assert.deepEqual(t.rules.map((r) => r.id), ['R1', 'R2', 'ELSE']);
  assert.deepEqual(t.rules.map((r) => r.action), ['HOLD', 'SHIP', 'HOLD']);
  assert.equal(t.conditions[0].expression, 'exposure > creditLimit');
  assert.ok(Object.isFrozen(t));
});

test('parses data/credit-hold.dtable from disk via loader', async () => {
  const t = await loadTable();
  assert.equal(t.name, 'CREDIT-HOLD');
  assert.ok(t.rules.at(-1).isElse);
  assert.equal(parseTable(await loadTableText()).rules.length, t.rules.length);
});

test('malformed: non-string source', () => assert.throws(() => parseTable(null), TableParseError));
test('malformed: unknown condition operand', () => bad('EXPOSURE GT CREDIT-LIMIT', 'EXPOSURE GT NOPE', 'UNKNOWN_CONDITION'));
test('malformed: unknown operator', () => bad('EXPOSURE GT', 'EXPOSURE XX', 'UNKNOWN_CONDITION'));
test('malformed: no actions', () => assert.throws(
  () => parseTable(VALID.replace(/A1 HOLD.*\n/, '').replace(/A2 SHIP.*\n/, '')),
  (e) => e.code === 'MISSING_ACTION'));
test('malformed: rule with zero actions', () => bad('A2 SHIP | . X .', 'A2 SHIP | . . .', 'RULE_NO_ACTION'));
test('malformed: rule with multiple actions', () => bad('A2 SHIP | . X .', 'A2 SHIP | X X .', 'RULE_MULTIPLE_ACTIONS'));
test('malformed: bad condition entry symbol', () => bad('| Y N -', '| Y Q -', 'BAD_ENTRY'));
test('malformed: bad action entry symbol', () => bad('| X . X', '| X Y X', 'BAD_ENTRY'));
test('malformed: ELSE column must be last / present', () => {
  bad('R1 R2 ELSE', 'R1 R2', 'MISSING_ELSE');
});
test('malformed: entry count mismatch', () => bad('| Y N -', '| Y N', 'COLUMN_MISMATCH'));
test('malformed: duplicate rule id', () => bad('R1 R2 ELSE', 'R1 R1 ELSE', 'DUPLICATE_RULE_ID'));
test('malformed: ELSE condition entry must be dash', () => bad('| Y N -', '| Y N Y', 'BAD_ELSE_ENTRY'));
test('malformed: missing ORDER', () => bad('ORDER LEFT-TO-RIGHT FIRST-MATCH\n', '', 'MISSING_ORDER'));
test('malformed: missing END-TABLE', () => bad('END-TABLE\n', '', 'MISSING_END'));
test('malformed: compute using unknown field', () => bad('OUTSTANDING-BALANCE +', 'GHOST +', 'UNKNOWN_CONDITION'));
test('malformed: separator missing', () => bad('C1 EXPOSURE GT CREDIT-LIMIT | Y N -', 'C1 EXPOSURE GT CREDIT-LIMIT Y N -', 'MISSING_SEPARATOR'));
test('errors carry line numbers', () => {
  try { parseTable(VALID.replace('| Y N -', '| Y Q -')); assert.fail(); } catch (e) { assert.equal(e.line, 6); }
});

// --- hardening -------------------------------------------------------------
test('hardening: rejects a prototype-polluting operand name', () => bad('EXPOSURE GT CREDIT-LIMIT', 'CONSTRUCTOR GT CREDIT-LIMIT', 'FORBIDDEN_NAME'));
test('hardening: rejects a prototype-polluting compute name', () => bad('COMPUTE EXPOSURE =', 'COMPUTE PROTOTYPE =', 'FORBIDDEN_NAME'));
test('hardening: rejects a prototype-polluting action name', () => bad('A1 HOLD', 'A1 CONSTRUCTOR', 'FORBIDDEN_NAME'));
test('hardening: rejects an oversized source', () => {
  assert.throws(() => parseTable('*'.repeat(MAX_TABLE_CHARS + 1)),
    (e) => e instanceof TableParseError && e.code === 'TOO_LARGE');
});
