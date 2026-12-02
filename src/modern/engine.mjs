// Modern rules engine. Deliberate migration defect: exposure ignores shipmentValue.
// Must not import from src/legacy/.
import { normalizeInput, isOverLimit } from '../input.mjs';

export function runModern(rawInput) {
  const input = normalizeInput(rawInput);
  const fieldsRead = [];
  const read = (name) => {
    if (!fieldsRead.includes(name)) fieldsRead.push(name);
    return input[name];
  };

  // DEFECT: exposure = outstanding balance only.
  const outstandingBalance = read('outstandingBalance');
  const exposure = outstandingBalance;
  const computed = [{
    name: 'exposure',
    expression: 'outstandingBalance',
    operands: { outstandingBalance },
    result: exposure,
  }];

  const creditLimit = read('creditLimit');
  const over = isOverLimit(exposure, creditLimit);
  const conditions = [{
    id: 'C1',
    expression: 'exposure > creditLimit',
    actualValues: { exposure, creditLimit },
    result: over,
  }];

  const decision = over ? 'HOLD' : 'SHIP';
  return {
    decision,
    trace: {
      fieldsRead,
      computed,
      conditions,
      matchedRule: over ? 'HOLD_WHEN_OVER_LIMIT' : 'DEFAULT_SHIP',
      action: decision,
    },
  };
}
