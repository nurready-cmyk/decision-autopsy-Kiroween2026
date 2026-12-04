import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTable } from '../src/legacy/parser.mjs';
import { createActiveTable } from '../src/legacy/active-table.mjs';
import { runBatch } from '../src/batch.mjs';
import { analyze, runSuite } from '../src/ui/runner.mjs';
import { loadTableText } from '../src/node/load-table.mjs';

const defaultText = await loadTableText();

// A table that parses cleanly but overflows the safe-integer range at evaluation: adding
// MAX_SAFE_INTEGER to any positive credit limit pushes the COMPUTE past the safe range, so
// the legacy engine throws a RangeError for every non-zero input.
const OVERFLOW_TABLE = `TABLE OVERFLOW
ORDER LEFT-TO-RIGHT FIRST-MATCH
COMPUTE BIG = CREDIT-LIMIT + 9007199254740991
RULES | R1 ELSE
CONDITIONS
C1 BIG GT CREDIT-LIMIT | Y -
ACTIONS
A1 HOLD | X .
A2 SHIP | . X
END-TABLE
`;

test('runBatch skips only the row whose evaluation throws, still totals the rest', () => {
  const table = parseTable(OVERFLOW_TABLE);
  const rows = [
    { transactionId: 'ZERO', creditLimit: 0, outstandingBalance: 0, shipmentValue: 0 }, // BIG = MAX_SAFE, ok
    { transactionId: 'OVERFLOW', creditLimit: 1000, outstandingBalance: 0, shipmentValue: 0 },
  ];
  const { rows: out, skipped, totals } = runBatch(table, rows);
  assert.equal(out.length, 1);
  assert.equal(out[0].input.transactionId, 'ZERO');
  assert.equal(totals.count, 1);
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].code, 'EVAL_ERROR');
  assert.equal(skipped[0].transactionId, 'OVERFLOW');
});

test('analyze returns an error object instead of throwing', () => {
  const table = parseTable(OVERFLOW_TABLE);
  const a = analyze(table, { transactionId: 'x', creditLimit: 10000000, outstandingBalance: 0, shipmentValue: 0 });
  assert.ok(a.error, 'analysis carries an error');
  assert.equal(a.comparison, undefined);
  assert.equal(a.input.transactionId, 'x');
});

test('runSuite records errored cases and still returns totals', () => {
  const table = parseTable(OVERFLOW_TABLE);
  const suite = runSuite(table, 'test');
  assert.ok(suite.totals.errored > 0, 'some cases errored');
  assert.equal(suite.totals.match + suite.totals.discrepancy + suite.totals.errored, suite.totals.executed);
  assert.ok(suite.cases.every((k) => Object.hasOwn(k, 'errored')));
});

test('active-table dry-run rejects a table that parses but fails to evaluate on the cases', () => {
  const active = createActiveTable(defaultText);
  const res = active.apply(OVERFLOW_TABLE);
  assert.equal(res.ok, false);
  assert.equal(res.error.code, 'DRYRUN_FAILED');
  // The previous (default) table stays active and still evaluates.
  assert.equal(active.isCustom, false);
});

test('reset always succeeds, even right after a rejected apply', () => {
  const active = createActiveTable(defaultText);
  active.apply(OVERFLOW_TABLE); // rejected
  const reset = active.reset();
  assert.equal(reset.ok, true);
  assert.equal(active.isCustom, false);
  assert.equal(active.text, defaultText);
});
