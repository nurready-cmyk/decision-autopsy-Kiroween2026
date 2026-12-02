// Decision-table parser. Takes a string, never touches the file system.

export class TableParseError extends Error {
  constructor(code, message, line) {
    super(line ? `line ${line}: ${message}` : message);
    this.name = 'TableParseError';
    this.code = code;
    this.line = line ?? null;
  }
}

export const DEFAULT_FIELDS = Object.freeze(['creditLimit', 'outstandingBalance', 'shipmentValue']);
const OPERATORS = Object.freeze({ GT: '>', GE: '>=', LT: '<', LE: '<=', EQ: '==', NE: '!=' });
const COND_SYMBOLS = new Set(['Y', 'N', '-']);
const ACTION_SYMBOLS = new Set(['X', '.']);

// Hard cap on source size, so a hostile or runaway table cannot exhaust memory.
export const MAX_TABLE_CHARS = 256 * 1024;
// Names that could reach an object key and pollute a prototype. Rejected everywhere a
// table-controlled name is accepted, even though lookups already use Map/Set.
const FORBIDDEN_NAMES = new Set(['__proto__', 'prototype', 'constructor']);
const isForbiddenName = (name) => FORBIDDEN_NAMES.has(String(name).toLowerCase());

export function kebabToCamel(name) {
  return name.toLowerCase().replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
}

const fail = (code, msg, line) => { throw new TableParseError(code, msg, line); };

function splitRow(content, lineNo) {
  const idx = content.indexOf('|');
  if (idx < 0) fail('MISSING_SEPARATOR', 'expected "|" before rule entries', lineNo);
  return {
    stub: content.slice(0, idx).trim().split(/\s+/).filter(Boolean),
    entries: content.slice(idx + 1).trim().split(/\s+/).filter(Boolean),
  };
}

export function parseTable(text, options = {}) {
  if (typeof text !== 'string') fail('BAD_SOURCE', 'parseTable expects a string');
  if (text.length > MAX_TABLE_CHARS) {
    fail('TOO_LARGE', `table source exceeds ${MAX_TABLE_CHARS} characters`);
  }
  const fields = new Set(options.fields ?? DEFAULT_FIELDS);
  const lines = text.split(/\r?\n/).map((raw, i) => ({ raw, no: i + 1 }))
    .filter((l) => l.raw.trim() !== '' && !l.raw.trim().startsWith('*'));

  let name = null;
  let order = null;
  let section = null;
  let ruleIds = null;
  let ended = false;
  const computes = [];
  const conditionRows = [];
  const actionRows = [];

  for (const { raw, no } of lines) {
    const t = raw.trim();
    if (ended) fail('TRAILING_CONTENT', 'content after END-TABLE', no);
    if (t === 'END-TABLE') { ended = true; continue; }
    const head = t.split(/\s+/)[0];

    if (head === 'TABLE') {
      const p = t.split(/\s+/);
      if (name !== null) fail('DUPLICATE_HEADER', 'duplicate TABLE header', no);
      if (p.length !== 2) fail('BAD_HEADER', 'TABLE requires exactly one name', no);
      name = p[1];
    } else if (head === 'ORDER') {
      const p = t.split(/\s+/);
      if (p.length !== 3 || p[1] !== 'LEFT-TO-RIGHT' || p[2] !== 'FIRST-MATCH') {
        fail('BAD_ORDER', 'ORDER must be "ORDER LEFT-TO-RIGHT FIRST-MATCH"', no);
      }
      order = 'LEFT-TO-RIGHT FIRST-MATCH';
    } else if (head === 'COMPUTE') {
      computes.push(parseCompute(t, no, fields, computes));
    } else if (head === 'RULES') {
      if (ruleIds) fail('DUPLICATE_RULES', 'duplicate RULES header', no);
      const { stub, entries } = splitRow(t, no);
      if (stub.length !== 1) fail('BAD_RULES_HEADER', 'RULES header has extra text', no);
      ruleIds = entries;
    } else if (head === 'CONDITIONS' || head === 'ACTIONS') {
      if (t !== head) fail('BAD_SECTION', `${head} takes no arguments`, no);
      section = head;
    } else if (section === 'CONDITIONS') {
      const { stub, entries } = splitRow(t, no);
      conditionRows.push({ stub, entries, no });
    } else if (section === 'ACTIONS') {
      const { stub, entries } = splitRow(t, no);
      actionRows.push({ stub, entries, no });
    } else {
      fail('UNEXPECTED_LINE', `unrecognized line: ${t}`, no);
    }
  }

  if (name === null) fail('MISSING_HEADER', 'missing TABLE header');
  if (order === null) fail('MISSING_ORDER', 'missing ORDER (evaluation order must be documented)');
  if (!ended) fail('MISSING_END', 'missing END-TABLE');
  if (!ruleIds) fail('MISSING_RULES', 'missing RULES header');
  if (conditionRows.length === 0) fail('MISSING_CONDITIONS', 'table has no conditions');
  if (actionRows.length === 0) fail('MISSING_ACTION', 'table has no actions');

  // Rule ids
  const seenRule = new Set();
  ruleIds.forEach((id, i) => {
    const isElse = id === 'ELSE';
    if (!isElse && !/^R[0-9]+$/.test(id)) fail('BAD_RULE_ID', `bad rule id "${id}"`);
    if (isElse && i !== ruleIds.length - 1) fail('ELSE_NOT_LAST', 'ELSE must be the last column');
    if (seenRule.has(id)) fail('DUPLICATE_RULE_ID', `duplicate rule id ${id}`);
    seenRule.add(id);
  });
  if (ruleIds[ruleIds.length - 1] !== 'ELSE') fail('MISSING_ELSE', 'missing ELSE column');
  if (ruleIds.length < 2) fail('NO_RULES', 'table has an ELSE column but no rules');

  // Conditions
  const computedNames = new Set(computes.map((c) => c.name));
  const conditions = [];
  const seenCond = new Set();
  for (const row of conditionRows) {
    const [id, l, op, r, ...extra] = row.stub;
    if (!id || !/^C[0-9]+$/.test(id)) fail('BAD_CONDITION_ID', `bad condition id "${id ?? ''}"`, row.no);
    if (seenCond.has(id)) fail('DUPLICATE_CONDITION', `duplicate condition ${id}`, row.no);
    seenCond.add(id);
    if (!l || !op || !r || extra.length) {
      fail('UNKNOWN_CONDITION', `condition ${id} must be "<operand> <op> <operand>"`, row.no);
    }
    if (!(op in OPERATORS)) fail('UNKNOWN_CONDITION', `condition ${id}: unknown operator ${op}`, row.no);
    const left = operand(l, fields, computedNames, `condition ${id}`, row.no);
    const right = operand(r, fields, computedNames, `condition ${id}`, row.no);
    if (row.entries.length !== ruleIds.length) {
      fail('COLUMN_MISMATCH', `condition ${id} has ${row.entries.length} entries, expected ${ruleIds.length}`, row.no);
    }
    row.entries.forEach((e, i) => {
      if (!COND_SYMBOLS.has(e)) fail('BAD_ENTRY', `condition ${id}: bad entry "${e}" (use Y, N or -)`, row.no);
      if (ruleIds[i] === 'ELSE' && e !== '-') fail('BAD_ELSE_ENTRY', `condition ${id}: ELSE column must use "-"`, row.no);
    });
    conditions.push({
      id, left, op: OPERATORS[op], right,
      expression: `${operandText(left)} ${OPERATORS[op]} ${operandText(right)}`,
      entries: row.entries,
    });
  }

  // Actions
  const actions = [];
  const seenAct = new Set();
  const seenActName = new Set();
  for (const row of actionRows) {
    const [id, aname, ...extra] = row.stub;
    if (!id || !/^A[0-9]+$/.test(id)) fail('BAD_ACTION_ID', `bad action id "${id ?? ''}"`, row.no);
    if (!aname || extra.length) fail('BAD_ACTION', `action ${id} must have exactly one name`, row.no);
    if (isForbiddenName(aname)) fail('FORBIDDEN_NAME', `action ${id}: "${aname}" is a reserved name`, row.no);
    if (seenAct.has(id) || seenActName.has(aname)) fail('DUPLICATE_ACTION', `duplicate action ${id} ${aname}`, row.no);
    seenAct.add(id); seenActName.add(aname);
    if (row.entries.length !== ruleIds.length) {
      fail('COLUMN_MISMATCH', `action ${id} has ${row.entries.length} entries, expected ${ruleIds.length}`, row.no);
    }
    row.entries.forEach((e) => {
      if (!ACTION_SYMBOLS.has(e)) fail('BAD_ENTRY', `action ${id}: bad entry "${e}" (use X or .)`, row.no);
    });
    actions.push({ id, name: aname, entries: row.entries });
  }

  // Each rule column: exactly one action
  const rules = ruleIds.map((rid, i) => {
    const marked = actions.filter((a) => a.entries[i] === 'X');
    if (marked.length === 0) fail('RULE_NO_ACTION', `rule ${rid} has no action`);
    if (marked.length > 1) fail('RULE_MULTIPLE_ACTIONS', `rule ${rid} has multiple actions (${marked.map((a) => a.id).join(', ')})`);
    return Object.freeze({
      id: rid,
      isElse: rid === 'ELSE',
      entries: Object.freeze(conditions.map((c) => Object.freeze({ conditionId: c.id, entry: c.entries[i] }))),
      action: marked[0].name,
    });
  });

  const table = {
    name,
    order,
    computes: computes.map((c) => Object.freeze(c)),
    conditions: conditions.map(({ entries, ...c }) => Object.freeze(c)),
    actions: actions.map((a) => Object.freeze({ id: a.id, name: a.name })),
    rules,
  };
  table.computes = Object.freeze(table.computes);
  table.conditions = Object.freeze(table.conditions);
  table.actions = Object.freeze(table.actions);
  table.rules = Object.freeze(table.rules);
  return Object.freeze(table);
}

function operandText(o) {
  return o.kind === 'literal' ? String(o.value) : o.name;
}

function operand(token, fields, computedNames, where, line) {
  if (/^[0-9]+$/.test(token)) {
    const value = Number(token);
    if (!Number.isSafeInteger(value)) fail('BAD_LITERAL', `${where}: literal ${token} too large`, line);
    return Object.freeze({ kind: 'literal', value });
  }
  if (!/^[A-Z][A-Z0-9-]*$/.test(token)) fail('UNKNOWN_CONDITION', `${where}: bad operand "${token}"`, line);
  const n = kebabToCamel(token);
  if (isForbiddenName(n)) fail('FORBIDDEN_NAME', `${where}: "${token}" is a reserved name`, line);
  if (computedNames.has(n)) return Object.freeze({ kind: 'computed', name: n });
  if (fields.has(n)) return Object.freeze({ kind: 'field', name: n });
  return fail('UNKNOWN_CONDITION', `${where}: unknown operand ${token}`, line);
}

function parseCompute(t, no, fields, previous) {
  const m = /^COMPUTE\s+([A-Z][A-Z0-9-]*)\s*=\s*(\S+)\s+([+-])\s+(\S+)$/.exec(t);
  if (!m) fail('BAD_COMPUTE', 'COMPUTE must be "COMPUTE NAME = A + B" or "A - B"', no);
  const cname = kebabToCamel(m[1]);
  if (isForbiddenName(cname)) fail('FORBIDDEN_NAME', `COMPUTE ${m[1]} is a reserved name`, no);
  if (fields.has(cname) || previous.some((c) => c.name === cname)) {
    fail('DUPLICATE_COMPUTE', `compute name ${m[1]} already defined`, no);
  }
  const known = new Set(previous.map((c) => c.name));
  const left = operand(m[2], fields, known, `COMPUTE ${m[1]}`, no);
  const right = operand(m[4], fields, known, `COMPUTE ${m[1]}`, no);
  return { name: cname, left, op: m[3], right, expression: `${operandText(left)} ${m[3]} ${operandText(right)}` };
}
