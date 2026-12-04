// Logical health check for a parsed decision table. Pure: no Node/DOM APIs, no dependencies.
// It enumerates every Y/N combination of the table's conditions and applies the SAME
// first-match rule the engine uses, so the findings describe the table's logic exactly.
//
// This is a LOGICAL check over Y/N combinations, not an arithmetic one: it does not know that,
// for real money, some combinations are impossible (e.g. balance over the limit forces exposure
// over the limit). The UI states that caveat; a combination flagged here may never occur for
// real amounts.

// Does a rule's entry pattern fit a Y/N assignment? Identical to the engine's matcher:
// a '-' entry is a wildcard, otherwise 'Y'/'N' must equal the condition's truth value.
function ruleMatches(rule, values) {
  return rule.entries.every(({ conditionId, entry }) =>
    entry === '-' || (entry === 'Y') === (values[conditionId] === true));
}

export function analyzeTableHealth(table, { maxConditions = 12 } = {}) {
  const conditions = table.conditions;
  const n = conditions.length;
  if (n > maxConditions) {
    return Object.freeze({ capped: true, conditionCount: n, maxConditions });
  }

  const nonElse = table.rules.filter((r) => !r.isElse);
  const elseRule = table.rules.find((r) => r.isElse) ?? null;
  const total = 2 ** n;

  const fired = new Set();
  const elseCombinations = [];
  const overlaps = [];
  const actionByCombo = new Array(total);

  for (let mask = 0; mask < total; mask += 1) {
    const values = {};
    const assignment = [];
    for (let i = 0; i < n; i += 1) {
      const isY = ((mask >> i) & 1) === 1;
      values[conditions[i].id] = isY;
      assignment.push({ id: conditions[i].id, value: isY ? 'Y' : 'N' });
    }

    const matching = nonElse.filter((r) => ruleMatches(r, values));
    const firedRule = matching.length > 0 ? matching[0] : elseRule;

    if (matching.length === 0) elseCombinations.push(Object.freeze({ assignment: Object.freeze(assignment) }));
    if (matching.length > 1) {
      const actions = matching.map((r) => r.action);
      overlaps.push(Object.freeze({
        assignment: Object.freeze(assignment),
        rules: Object.freeze(matching.map((r) => r.id)),
        actions: Object.freeze(actions),
        actionsDiffer: new Set(actions).size > 1,
      }));
    }
    if (firedRule) fired.add(firedRule.id);
    actionByCombo[mask] = firedRule ? firedRule.action : null;
  }

  const unreachableRules = nonElse.filter((r) => !fired.has(r.id)).map((r) => r.id);

  // A condition "matters" if flipping its value changes the fired action for some assignment of
  // the others. One whose value never changes the action is reported as irrelevant.
  const irrelevantConditions = [];
  for (let i = 0; i < n; i += 1) {
    let matters = false;
    for (let mask = 0; mask < total && !matters; mask += 1) {
      if (((mask >> i) & 1) === 1) continue; // compare each bit-off mask with its bit-on pair
      if (actionByCombo[mask] !== actionByCombo[mask | (1 << i)]) matters = true;
    }
    if (!matters) irrelevantConditions.push(conditions[i].id);
  }

  return Object.freeze({
    capped: false,
    conditionCount: n,
    combinations: total,
    hasElse: Boolean(elseRule),
    unreachableRules: Object.freeze(unreachableRules),
    elseCombinations: Object.freeze(elseCombinations),
    overlaps: Object.freeze(overlaps),
    irrelevantConditions: Object.freeze(irrelevantConditions),
  });
}
