// Decision Table: the parsed legacy table rendered as a printed rule sheet, marked up
// with the latest analysis (matched rule column, evaluated conditions) from the legacy trace.
import { watch } from '../store.mjs';
import { h, fill } from '../dom.mjs';
import { icon } from '../icons.mjs';
import { applyLegacyTable, resetLegacyTable } from '../actions.mjs';
import { analyzeTableHealth } from '../../table-health.mjs';
import { formatCents, humanizeExpression, withValues } from '../format.mjs';
import { viewHeader, emptyState, loadingState, tableErrorState, decisionLabel, boolChip, notice } from '../components.mjs';

export function mountDecisionTable(section) {
  section.append(viewHeader('decision-table', 'Decision Table',
    'The legacy credit-hold rules, read straight from data/credit-hold.dtable.'));
  section.append(editPanel());
  const body = h('div', { class: 'view-body' });
  section.append(body);
  watch((s) => [s.tableStatus, s.table, s.analysis], (s) => {
    if (s.tableStatus === 'loading') return fill(body, loadingState('Loading the decision table…'));
    if (s.tableStatus === 'error') return fill(body, tableErrorState(s.tableError));
    // An errored analysis carries no trace, so render the sheet unannotated (as if no analysis
    // has run) rather than reading a missing legacy trace.
    const analysis = s.analysis && !s.analysis.error ? s.analysis : null;
    return fill(body,
      h('div', { class: 'table-intro' }, howToRead(s.table), latestRun(analysis)),
      sheet(s.table, s.tableText, analysis),
      tableHealthCard(s.table),
      h('details', { class: 'disclosure' },
        h('summary', {}, icon('chevron', { size: 16, className: 'disclosure-chevron' }), h('span', {}, 'View the source file (data/credit-hold.dtable)')),
        h('div', { class: 'disclosure-body' }, h('pre', { class: 'source' }, s.tableText))));
  });
}

// --- edit the table --------------------------------------------------------
// Lets a user edit the legacy table, validate it with the existing parser and make it the
// ACTIVE table everywhere. The parsed table lives in a single source (store.table via the
// active-table controller), so an applied edit drives Analysis, this sheet and Batch Check.
function editPanel() {
  const statusBadge = h('span', { class: 'badge' });
  const toggleBtn = h('button', {
    type: 'button', class: 'btn btn-secondary', 'aria-expanded': 'false', 'aria-controls': 'dtable-editor-region',
  }, icon('edit'), h('span', {}, 'Edit table'));

  const textarea = h('textarea', {
    id: 'dtable-editor', class: 'input textarea dtable-editor', rows: '16', spellcheck: 'false',
    autocomplete: 'off', autocapitalize: 'off', 'aria-describedby': 'dtable-editor-hint',
  });
  const message = h('p', { class: 'form-message', 'aria-live': 'polite' });
  const applyBtn = h('button', { type: 'button', class: 'btn btn-primary' }, icon('checkCircle'), h('span', {}, 'Apply table'));
  const resetBtn = h('button', { type: 'button', class: 'btn btn-secondary' }, icon('reset'), h('span', {}, 'Reset to default'));

  const region = h('div', { id: 'dtable-editor-region', class: 'dtable-edit-region', hidden: true },
    h('div', { class: 'field' },
      h('label', { class: 'field-label', for: 'dtable-editor' }, 'Legacy decision table source'),
      textarea,
      h('p', { class: 'field-hint', id: 'dtable-editor-hint' },
        'Edit the rules, then Apply. The text is parsed and validated by the same parser the app uses; on success it becomes the active legacy table for Analysis, this sheet and Batch Check. Money stays in integer cents.')),
    message,
    h('div', { class: 'form-actions' }, applyBtn, resetBtn));

  const card = h('section', { class: 'card dtable-edit', 'aria-labelledby': 'dtable-edit-title' },
    h('div', { class: 'card-head' },
      h('div', { class: 'dtable-edit-head' },
        h('h3', { id: 'dtable-edit-title' }, 'Edit the decision table'),
        statusBadge),
      toggleBtn),
    h('p', { class: 'card-lede' },
      'The legacy behavior is driven entirely by this table — the engine interprets it, nothing is hardcoded. Change a rule and apply it to watch Analysis and Batch Check follow the new rules.'),
    region);

  const setOpen = (open) => {
    toggleBtn.setAttribute('aria-expanded', String(open));
    region.hidden = !open;
    fill(toggleBtn, icon(open ? 'chevron' : 'edit'), h('span', {}, open ? 'Hide editor' : 'Edit table'));
    if (open) textarea.focus();
  };
  toggleBtn.addEventListener('click', () => setOpen(region.hidden));

  applyBtn.addEventListener('click', () => {
    const res = applyLegacyTable(textarea.value);
    if (res.ok) {
      message.className = 'form-message is-success';
      fill(message, icon('checkCircle', { size: 16 }),
        h('span', {}, 'Custom table applied. Analysis, this sheet and Batch Check now use your rules.'));
      return;
    }
    const { code, line, message: reason } = res.error;
    const detail = [code, line ? `line ${line}` : null].filter(Boolean).join(' · ');
    message.className = 'form-message is-error';
    fill(message, icon('alert', { size: 16 }),
      h('span', {}, `Could not apply the table${detail ? ` (${detail})` : ''}: ${reason}. The previous valid table is still active.`));
    textarea.focus();
  });

  resetBtn.addEventListener('click', () => {
    resetLegacyTable();
    message.className = 'form-message is-success';
    fill(message, icon('checkCircle', { size: 16 }), h('span', {}, 'Restored the shipped default table.'));
  });

  // The badge and the textarea follow the single active-table source: the editor always shows
  // the active source text (refreshed on load, apply and reset), and the badge shows which is live.
  let lastText = null;
  watch((s) => [s.tableStatus, s.tableSource, s.tableText], (s) => {
    const ready = s.tableStatus === 'ready';
    toggleBtn.disabled = !ready;
    applyBtn.disabled = !ready;
    resetBtn.disabled = !ready || s.tableSource !== 'custom';
    const custom = s.tableSource === 'custom';
    statusBadge.className = `badge ${custom ? 'badge-custom' : 'badge-neutral'}`;
    fill(statusBadge, icon(custom ? 'file' : 'checkCircle', { size: 14 }),
      custom ? 'Custom table in use' : 'Default table in use');
    if (ready && s.tableText && s.tableText !== lastText) {
      lastText = s.tableText;
      textarea.value = s.tableText;
    }
  });

  return card;
}

function howToRead(table) {
  const actions = table.actions.map((a) => a.name).join(' or ');
  const rules = table.rules.filter((r) => !r.isElse).map((r) => r.id).join(', ');
  return h('section', { class: 'card how-to', 'aria-labelledby': 'howto-title' },
    h('h3', { id: 'howto-title' }, icon('info', { size: 18 }), h('span', {}, 'How to read a decision table')),
    h('ol', { class: 'how-to-list' },
      h('li', {}, `Each column (${rules}) is one rule. The top rows are yes/no questions about the transaction.`),
      h('li', {}, h('strong', {}, 'Y'), ' means the answer must be yes, ', h('strong', {}, 'N'), ' means no, ', h('strong', {}, '-'), ' means it does not matter.'),
      h('li', {}, 'Rules are checked from left to right. The first column whose answers all fit is applied.'),
      h('li', {}, h('strong', {}, 'X'), ` in the bottom rows marks what that rule does: ${actions}. `, h('strong', {}, 'ELSE'), ' is the safety net when no rule fits.')),
    h('p', { class: 'field-hint lineage-note' },
      'Lineage: this is a limited-entry decision table (conditions answered Y / N / –, actions marked X / .), '
      + 'in the style of the 1960s DETAB family — DETAB-X was introduced in 1962 by CODASYL’s Systems Group, '
      + 'and the later DETAB/65 preprocessor compiled such tables into COBOL. Decision Autopsy is inspired by that '
      + 'style; it is not an authentic reproduction and runs no historical COBOL.'));
}

function latestRun(a) {
  if (!a) {
    return h('section', { class: 'card run-card', 'aria-labelledby': 'run-title' },
      h('h3', { id: 'run-title', class: 'sr-only' }, 'Latest analysis'),
      emptyState({
        iconName: 'analysis',
        title: 'No analysis yet',
        body: 'Run an analysis to highlight the conditions the legacy engine evaluated and the rule it applied.',
        action: h('a', { class: 'btn btn-secondary', href: '#/analysis' }, h('span', {}, 'Go to Analysis'), icon('arrowRight')),
      }));
  }
  const t = a.legacy.trace;
  return h('section', { class: 'card run-card', 'aria-labelledby': 'run-title' },
    h('h3', { id: 'run-title' }, 'Latest analysis'),
    h('p', { class: 'card-meta' }, `Transaction ${a.input.transactionId} · legacy engine`),
    h('ul', { class: 'run-list' },
      t.computed.map((c) => h('li', {},
        h('span', { class: 'run-what' }, humanizeExpression(c.name)),
        h('span', { class: 'run-values' }, `${withValues(c.expression, c.operands)} = ${formatCents(c.result)}`))),
      t.conditions.map((c) => h('li', {},
        h('span', { class: 'run-what' }, `${c.id} · ${humanizeExpression(c.expression)}?`),
        h('span', { class: 'run-values' }, withValues(c.expression, c.actualValues), ' ', boolChip(c.result))))),
    h('p', { class: 'run-result' }, icon('checkCircle', { size: 18 }),
      h('span', {}, `Rule ${t.matchedRule} applied`), icon('arrowRight', { size: 14 }), decisionLabel(t.action)),
    h('a', { class: 'text-link', href: '#/evidence' }, 'Compare with the modern engine', icon('arrowRight', { size: 14 })));
}

// --- table health (logical check) ------------------------------------------
// Enumerates every Y/N combination of the conditions (pure src/table-health.mjs) and reports
// unreachable rules, ELSE fall-throughs, order-hidden overlaps and conditions that never matter.
function describeAssignment(assignment, condText) {
  return assignment.map((a) => `${condText(a.id)} = ${a.value === 'Y' ? 'Yes' : 'No'}`).join(', ');
}

function healthSection(titleText, items, okText) {
  if (!items.length) {
    return h('div', { class: 'health-item is-ok' }, icon('checkCircle', { size: 15 }), h('span', {}, okText));
  }
  return h('div', { class: 'health-item is-flag' },
    h('p', { class: 'health-head' }, icon('alert', { size: 15 }), h('span', {}, titleText)),
    h('ul', { class: 'health-list' }, items.map((it) => h('li', {}, it))));
}

function tableHealthCard(table) {
  const health = analyzeTableHealth(table);
  const head = h('div', { class: 'card-head' },
    h('h3', { id: 'health-title' }, 'Table health'),
    h('p', { class: 'card-meta' }, health.capped
      ? `${health.conditionCount} conditions`
      : `${health.conditionCount} condition${health.conditionCount === 1 ? '' : 's'} · ${health.combinations} combinations`));
  const caveat = h('p', { class: 'field-hint' },
    'A logical check over every Yes/No combination of the conditions — not an arithmetic one. '
    + 'Some combinations may be impossible for real amounts (for example, a balance over the limit '
    + 'always puts exposure over the limit too).');

  if (health.capped) {
    return h('section', { class: 'card table-health', 'aria-labelledby': 'health-title' }, head, caveat,
      notice('warning', 'alert', h('p', {},
        `This table has ${health.conditionCount} conditions, above the ${health.maxConditions}-condition limit for the logical check, so it was not enumerated.`)));
  }

  const condMap = new Map(table.conditions.map((c) => [c.id, humanizeExpression(c.expression)]));
  const condText = (id) => condMap.get(id) ?? id;
  const elseRule = table.rules.find((r) => r.isElse);
  const elseAction = elseRule ? elseRule.action : '—';

  const unreachable = health.unreachableRules.map((id) => {
    const rule = table.rules.find((r) => r.id === id);
    return h('span', {}, h('code', {}, id), ` never applies — an earlier rule always fires first (its action would be ${rule.action}).`);
  });
  const elseItems = health.elseCombinations.map((c) =>
    h('span', {}, `${describeAssignment(c.assignment, condText)} → falls to ELSE (${elseAction}).`));
  const overlapItems = health.overlaps.map((o) => h('span', {},
    `${describeAssignment(o.assignment, condText)} → matched by ${o.rules.join(' and ')}: `,
    o.actionsDiffer
      ? h('strong', {}, `actions differ (${[...new Set(o.actions)].join(' vs ')}) — a conflict hidden by rule order.`)
      : `same action (${o.actions[0]}).`));
  const irrelevantItems = health.irrelevantConditions.map((id) =>
    h('span', {}, h('code', {}, id), ` (${condText(id)}) never changes the resulting action.`));

  return h('section', { class: 'card table-health', 'aria-labelledby': 'health-title' },
    head, caveat,
    healthSection('Rules that never fire', unreachable, 'Every rule can fire — none is unreachable.'),
    healthSection('Combinations that fall to ELSE', elseItems, 'No combination falls through to ELSE.'),
    healthSection('Combinations matched by more than one rule', overlapItems, 'No combination is matched by more than one rule.'),
    healthSection('Conditions that never change the action', irrelevantItems, 'Every condition can change the action.'));
}

// --- printed sheet ---------------------------------------------------------

// Leading "*" comment block of the source, shown as the sheet's printed heading.
function headingLines(text) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const t = raw.trim();
    if (t === '' && out.length === 0) continue;
    if (!t.startsWith('*')) break;
    out.push(raw.replace(/^\s*\*\s?/, ''));
  }
  return out;
}

// Stub text as printed in the source (e.g. "C1 EXPOSURE GT CREDIT-LIMIT"), looked up by id.
// Display only: the rule structure itself always comes from the parsed table.
function sourceStubs(text) {
  const map = new Map();
  const computes = [];
  for (const raw of text.split(/\r?\n/)) {
    const t = raw.trim();
    if (t === '' || t.startsWith('*')) continue;
    const head = t.split(/\s+/)[0];
    if (head === 'COMPUTE') computes.push(t);
    else if (t.includes('|') && !map.has(head)) map.set(head, t.slice(0, t.indexOf('|')).trim());
  }
  return { byId: map, computes };
}

const ENTRY_TEXT = { Y: 'Yes', N: 'No', '-': 'Does not matter', X: 'Do this action', '.': 'Not done' };

// A <col> with its width set via CSSOM, so no inline style attribute is needed
// (keeps the page compatible with a strict style-src 'self' CSP).
function col(width) {
  const el = h('col', {});
  el.style.width = width;
  return el;
}

function sheet(table, text, a) {
  const trace = a?.legacy.trace ?? null;
  const annotate = Boolean(trace);
  const stubs = sourceStubs(text);
  const ruleIds = table.rules.map((r) => r.id);
  const matched = trace?.matchedRule ?? null;
  const outcomes = new Map((trace?.conditions ?? []).map((c) => [c.id, c.result]));
  const lastAction = table.actions.at(-1)?.id;

  let line = 0;
  const band = () => (Math.floor(line++ / 3) % 2 === 0 ? 'gb-green' : 'gb-white');
  const filler = () => h('td', { class: 'fill', 'aria-hidden': 'true' });
  const runCell = (content = '', sr = '') => (annotate
    ? h('td', { class: 'run' }, h('span', { 'aria-hidden': 'true' }, content), sr ? h('span', { class: 'sr-only' }, sr) : null)
    : null);
  // Lines outside the rule grid (TABLE, ORDER, COMPUTE, END-TABLE) span the stub and rule columns.
  const textRow = (content, cls = '', run = null) => h('tr', { class: `${band()} ${cls}`.trim() },
    h('td', { class: 'stub wide', colspan: String(ruleIds.length + 1) }, content),
    annotate ? h('td', { class: 'run' }, run ?? '') : null,
    filler());
  // Lines inside the grid keep one cell per rule, so the matched column stays one continuous box.
  const gridRow = (cls, stub, cellFor, run) => h('tr', { class: `${band()} grid ${cls}`.trim() },
    stub,
    ruleIds.map((id) => {
      const { entry = '', edge = '' } = cellFor(id);
      return h('td', { class: `entry ${id === matched ? `is-matched ${edge}` : ''}`.trim() },
        h('span', { 'aria-hidden': 'true' }, entry),
        entry ? h('span', { class: 'sr-only' }, `${id}: ${ENTRY_TEXT[entry] ?? entry}`) : null);
    }),
    run,
    filler());

  // Printed heading first, so the green bars run continuously from the top of the sheet.
  const lines = headingLines(text);
  const titleIndex = lines.findIndex((l) => l.trim() !== '' && !/^-+$/.test(l.trim()));
  const heading = lines.map((l, i) => h('div', { class: `sheet-line ${band()} ${i === titleIndex ? 'is-title' : ''}`.trim() }, l === '' ? '\u00a0' : l));
  const spacer = h('div', { class: `sheet-line ${band()}`, 'aria-hidden': 'true' }, '\u00a0');

  const rows = [
    textRow(`TABLE ${table.name}`, 'strong'),
    textRow(`ORDER ${table.order}`),
    ...table.computes.map((c, i) => {
      const computed = trace?.computed.find((x) => x.name === c.name);
      return textRow(stubs.computes[i] ?? `COMPUTE ${c.name} = ${c.expression}`, '',
        computed ? `= ${formatCents(computed.result, { symbol: false })}` : null);
    }),
    h('tr', { class: `${band()} grid rules-head` },
      h('th', { scope: 'col', class: 'stub' }, 'RULES'),
      ruleIds.map((id) => h('th', { scope: 'col', class: `entry ${id === matched ? 'is-matched is-top' : ''}`.trim() },
        id, id === matched ? h('span', { class: 'sr-only' }, ' (matched in the latest analysis)') : null)),
      annotate ? h('th', { scope: 'col', class: 'run' }, 'LAST RUN') : null,
      filler()),
    gridRow('section', h('th', { scope: 'row', class: 'stub' }, 'CONDITIONS'), () => ({}), runCell()),
    ...table.conditions.map((c) => {
      const has = outcomes.has(c.id);
      const yes = outcomes.get(c.id);
      return gridRow(has ? 'is-evaluated' : '',
        h('th', { scope: 'row', class: 'stub' }, stubs.byId.get(c.id) ?? `${c.id} ${c.expression}`),
        (id) => ({ entry: table.rules.find((r) => r.id === id).entries.find((e) => e.conditionId === c.id).entry }),
        has ? runCell(yes ? 'Y' : 'N', `Latest analysis: condition ${c.id} was ${yes ? 'true' : 'false'}`) : runCell());
    }),
    gridRow('section', h('th', { scope: 'row', class: 'stub' }, 'ACTIONS'), () => ({}), runCell()),
    ...table.actions.map((act) => gridRow('',
      h('th', { scope: 'row', class: 'stub' }, stubs.byId.get(act.id) ?? `${act.id} ${act.name}`),
      (id) => ({ entry: table.rules.find((r) => r.id === id).action === act.name ? 'X' : '.', edge: act.id === lastAction ? 'is-bottom' : '' }),
      runCell(trace?.action === act.name ? 'X' : '.', trace?.action === act.name ? `Latest analysis: ${act.name} was taken` : `Latest analysis: ${act.name} not taken`))),
    textRow('END-TABLE'),
  ];
  if (trace) {
    rows.push(h('tr', { class: `${band()} marker-row` },
      h('td', { class: 'stub wide marker', colspan: String(ruleIds.length + 2) },
        icon('checkCircle', { size: 14 }),
        h('span', {}, `LAST RUN ${a.input.transactionId}: RULE ${matched} MATCHED -> ${trace.action}`)),
      filler()));
  }

  const stubWidth = Math.max(...[...stubs.byId.values(), 'CONDITIONS'].map((s) => s.length)) + 4;
  return h('figure', { class: 'sheet-figure' },
    h('div', { class: 'sheet-scroll', tabindex: '0', role: 'region', 'aria-label': 'Printed decision table (scrolls sideways on small screens)' },
      h('div', { class: 'sheet' },
        h('div', { class: 'sheet-margin', 'aria-hidden': 'true' }),
        h('div', { class: 'sheet-body' },
          h('div', { class: 'sheet-heading' }, heading),
          spacer,
          h('table', { class: 'sheet-grid' },
            h('caption', { class: 'sr-only' }, `Decision table ${table.name}: conditions and actions for each rule${matched ? `; rule ${matched} matched in the latest analysis` : ''}`),
            h('colgroup', {},
              col(`${stubWidth}ch`),
              ruleIds.map((id) => col(`${Math.max(6, id.length + 3)}ch`)),
              annotate ? col('12ch') : null,
              h('col', {})),
            h('tbody', {}, rows))),
        h('div', { class: 'sheet-margin', 'aria-hidden': 'true' }))),
    h('figcaption', { class: 'sheet-caption' },
      annotate
        ? [
          h('span', { class: 'legend-item' }, h('span', { class: 'legend-swatch is-matched', 'aria-hidden': 'true' }),
            h('span', {}, `Highlighted column: rule ${matched} matched for transaction ${a.input.transactionId}.`)),
          h('span', { class: 'legend-item' }, h('span', { class: 'legend-swatch is-run', 'aria-hidden': 'true' }),
            h('span', {}, 'LAST RUN: condition answers and action recorded by the legacy engine.')),
        ]
        : h('span', { class: 'legend-item' }, icon('info', { size: 14 }), h('span', {}, 'Run an analysis to mark the matched rule and the evaluated conditions on this sheet.'))));
}
