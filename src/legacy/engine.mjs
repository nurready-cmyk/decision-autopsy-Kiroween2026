// Interprets a parsed decision table. All decision logic comes from the table.
import { normalizeInput } from '../input.mjs';

function applyOp(op, a, b) {
  switch (op) {
    case '>': return a > b;
    case '>=': return a >= b;
    case '<': return a < b;
    case '<=': return a <= b;
    case '==': return a === b;
    case '!=': return a !== b;
    default: throw new Error(`Unsupported operator ${op}`);
  }
}

export function runLegacy(table, rawInput) {
  const input = normalizeInput(rawInput);
  const fieldsRead = [];
  const computedValues = new Map();

  const resolve = (o) => {
    if (o.kind === 'literal') return o.value;
    if (o.kind === 'computed') return computedValues.get(o.name);
    if (!fieldsRead.includes(o.name)) fieldsRead.push(o.name);
    return input[o.name];
  };
  const label = (o) => (o.kind === 'literal' ? String(o.value) : o.name);

  const computed = [];
  for (const c of table.computes) {
    const a = resolve(c.left);
    const b = resolve(c.right);
    const result = c.op === '+' ? a + b : a - b;
    if (!Number.isSafeInteger(result)) {
      throw new RangeError(`Computed ${c.name} = ${result} is outside the safe integer range`);
    }
    computedValues.set(c.name, result);
    computed.push({
      name: c.name,
      expression: c.expression,
      operands: { [label(c.left)]: a, [label(c.right)]: b },
      result,
    });
  }

  const conditions = [];
  const outcome = new Map();
  for (const c of table.conditions) {
    const a = resolve(c.left);
    const b = resolve(c.right);
    const result = applyOp(c.op, a, b);
    outcome.set(c.id, result);
    conditions.push({
      id: c.id,
      expression: c.expression,
      actualValues: { [label(c.left)]: a, [label(c.right)]: b },
      result,
    });
  }

  const matches = (rule) => rule.entries.every(({ conditionId, entry }) =>
    entry === '-' || (entry === 'Y') === outcome.get(conditionId));
  const rule = table.rules.find((r) => !r.isElse && matches(r)) ?? table.rules.find((r) => r.isElse);

  return {
    decision: rule.action,
    trace: { fieldsRead, computed, conditions, matchedRule: rule.id, action: rule.action },
  };
}
