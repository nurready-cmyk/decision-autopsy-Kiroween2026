import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rootCauseSentence } from '../src/ui/root-cause.mjs';
import { runLegacy } from '../src/legacy/engine.mjs';
import { runModern } from '../src/modern/engine.mjs';
import { compareResults } from '../src/compare.mjs';
import { loadTable } from '../src/node/load-table.mjs';
import { CASES } from '../src/cases.mjs';

const table = await loadTable();
const analysisFor = (input) => ({ comparison: compareResults(runLegacy(table, input), runModern(input)) });

test('GOLDEN: names the unread field, the recomputed value and the flipped decision, in human labels', () => {
  const s = rootCauseSentence(analysisFor(CASES.find((k) => k.id === 'GOLDEN').input));
  assert.match(s, /never read New shipment value/);
  assert.match(s, /Exposure came out as \$92,000\.00 instead of \$107,000\.00/);
  assert.match(s, /changed the decision from HOLD to SHIP/);
  assert.doesNotMatch(s, /shipmentValue|creditLimit|camelCase/); // human labels only
});

test('a MATCH has no root-cause sentence', () => {
  assert.equal(rootCauseSentence(analysisFor(CASES.find((k) => k.id === 'BELOW_LIMIT').input)), null);
});

test('an errored analysis has no root-cause sentence', () => {
  assert.equal(rootCauseSentence({ error: { message: 'boom' } }), null);
});

test('not hardcoded: it describes whatever difference the traces carry', () => {
  // A synthetic discrepancy on a completely different field/decision.
  const synthetic = {
    comparison: {
      status: 'DISCREPANCY',
      differences: [
        { kind: 'decision', subject: 'decision', legacy: 'SHIP', modern: 'HOLD' },
        { kind: 'field-read', subject: 'creditLimit', legacy: 'read', modern: 'not read' },
      ],
    },
  };
  const s = rootCauseSentence(synthetic);
  assert.match(s, /never read Credit limit/);
  assert.match(s, /changed the decision from SHIP to HOLD/);
  assert.doesNotMatch(s, /shipment/i);
});
