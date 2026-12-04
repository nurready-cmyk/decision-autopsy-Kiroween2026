// Evidence: Legacy vs Modern traces side by side. Rows are flagged only from the
// comparison module's difference list; nothing is re-evaluated here.
import { MONEY_FIELDS } from '../../input.mjs';
import { store, watch } from '../store.mjs';
import { h, fill } from '../dom.mjs';
import { icon } from '../icons.mjs';
import { formatCents, fieldLabel, formatTime, humanizeExpression, ordinal, withValues } from '../format.mjs';
import { viewHeader, emptyState, loadingState, tableErrorState, decisionLabel, boolChip, statusPill } from '../components.mjs';

const GROUP = {
  decision: 'decision', 'field-read': 'field', 'computed-value': 'computed', 'computed-presence': 'computed',
  'condition-outcome': 'condition', 'condition-presence': 'condition',
};

export function mountEvidence(section) {
  section.append(viewHeader('evidence', 'Evidence',
    'What each engine read, calculated and decided — recorded while it ran.'));
  const body = h('div', { class: 'view-body' });
  section.append(body);

  const segmented = (legend, name, options, key) => h('fieldset', { class: 'control' },
    h('legend', { class: 'control-label' }, legend),
    h('div', { class: 'segmented' }, options.map(([value, text]) => h('label', { class: 'segment' },
      h('input', { type: 'radio', name, value, checked: store.get()[key] === value, onChange: () => store.set({ [key]: value }) }),
      h('span', { class: 'segment-face' }, text)))));
  const controls = h('div', { class: 'evidence-controls' },
    segmented('View', 'evidence-mode', [['summary', 'Summary'], ['detailed', 'Detailed']], 'evidenceMode'),
    segmented('Show', 'evidence-filter', [['all', 'All'], ['differences', 'Differences only']], 'evidenceFilter'));
  const context = h('div', { class: 'card evidence-context' });
  const results = h('div', { class: 'evidence-results' });
  const ready = h('div', {}, context, controls, results);

  watch((s) => [s.tableStatus, s.analysis, s.evidenceMode, s.evidenceFilter], (s) => {
    if (s.tableStatus === 'loading') return fill(body, loadingState('Loading the engines…'));
    if (s.tableStatus === 'error') return fill(body, tableErrorState(s.tableError));
    if (!s.analysis) {
      return fill(body, h('div', { class: 'card' }, emptyState({
        iconName: 'evidence',
        title: 'No evidence yet',
        body: 'Evidence comes from the traces the engines record during an analysis. Run one first.',
        action: h('a', { class: 'btn btn-primary', href: '#/analysis' }, h('span', {}, 'Go to Analysis'), icon('arrowRight')),
      })));
    }
    if (s.analysis.error) {
      return fill(body, h('div', { class: 'card' }, emptyState({
        iconName: 'alert',
        title: 'This scenario could not be evaluated',
        body: `No evidence to show — the engines did not return a result: ${s.analysis.error.message}. Fix the input or the decision table and run the analysis again.`,
        action: h('a', { class: 'btn btn-primary', href: '#/analysis' }, h('span', {}, 'Go to Analysis'), icon('arrowRight')),
      })));
    }
    if (!body.contains(ready)) fill(body, ready);
    renderContext(context, s.analysis);
    renderResults(results, s.analysis, s.evidenceMode, s.evidenceFilter);
  });
}

function renderContext(root, a) {
  const { status, differences } = a.comparison;
  fill(root,
    h('div', { class: 'context-main' },
      h('p', { class: 'eyebrow' }, 'Transaction'),
      h('p', { class: 'context-id' }, a.input.transactionId),
      statusPill(status, status === 'MATCH' ? 'MATCH' : 'DISCREPANCY DETECTED')),
    h('dl', { class: 'context-values' },
      MONEY_FIELDS.map((f) => h('div', {}, h('dt', {}, fieldLabel(f)), h('dd', {}, formatCents(a.input[f]))))),
    h('p', { class: 'context-meta' },
      icon('clock', { size: 14 }), `Analysed ${formatTime(a.runAt)} · ${differences.length} trace ${differences.length === 1 ? 'difference' : 'differences'} · `,
      h('a', { class: 'text-link', href: '#/analysis' }, 'Change inputs')));
}

function fieldCell(trace, input, name, mode) {
  const idx = trace.fieldsRead.indexOf(name);
  const value = Object.hasOwn(input, name) ? formatCents(input[name]) : '—';
  if (idx < 0) {
    return h('div', { class: 'not-read' },
      h('p', { class: 'not-read-title' }, icon('eyeOff', { size: 18 }), h('span', {}, 'NOT READ')),
      h('p', { class: 'not-read-body' }, `This engine never used the value. ${value} was in the input and was ignored.`));
  }
  return h('div', { class: 'cell-read' },
    h('p', { class: 'cell-main' }, icon('eye', { size: 16 }), h('span', {}, 'Read'), h('span', { class: 'cell-value' }, value)),
    mode === 'detailed' ? h('p', { class: 'cell-sub' }, `${ordinal(idx + 1)} field read · `, h('code', {}, name)) : null);
}

function computedCell(trace, name, mode) {
  const c = trace.computed.find((x) => x.name === name);
  if (!c) return h('p', { class: 'cell-muted' }, icon('minusCircle', { size: 16 }), h('span', {}, 'Not calculated'));
  if (mode === 'summary') return h('p', { class: 'cell-main' }, h('span', { class: 'cell-value' }, formatCents(c.result)));
  return h('div', {},
    h('p', { class: 'cell-formula' }, h('code', {}, `${c.name} = ${c.expression}`)),
    h('p', { class: 'cell-sub' }, `${withValues(c.expression, c.operands)} = `, h('strong', {}, formatCents(c.result))));
}

function conditionCell(trace, id, mode) {
  const c = trace.conditions.find((x) => x.id === id);
  if (!c) return h('p', { class: 'cell-muted' }, icon('minusCircle', { size: 16 }), h('span', {}, 'Not evaluated'));
  if (mode === 'summary') return h('p', { class: 'cell-main' }, boolChip(c.result));
  return h('div', {},
    h('p', { class: 'cell-formula' }, h('code', {}, c.expression)),
    h('p', { class: 'cell-sub' }, withValues(c.expression, c.actualValues), ' ', icon('arrowRight', { size: 12 }), ' ', boolChip(c.result)));
}

const union = (...lists) => [...new Set(lists.flat())];

function sections(a, mode) {
  const L = a.legacy.trace;
  const M = a.modern.trace;
  const fields = union(MONEY_FIELDS, L.fieldsRead, M.fieldsRead);
  const computed = union(L.computed.map((c) => c.name), M.computed.map((c) => c.name));
  const conditions = union(L.conditions.map((c) => c.id), M.conditions.map((c) => c.id));
  const condLabel = (id) => {
    const c = L.conditions.find((x) => x.id === id) ?? M.conditions.find((x) => x.id === id);
    return `${id} · ${humanizeExpression(c.expression)}`;
  };
  return [
    { title: 'Outcome', rows: [
      { key: 'decision:decision', label: 'Decision', legacy: decisionLabel(a.legacy.decision), modern: decisionLabel(a.modern.decision) },
      { key: 'rule', label: 'Matched rule', legacy: h('code', {}, L.matchedRule), modern: h('code', {}, M.matchedRule),
        note: mode === 'detailed' ? 'Rule names come from each engine; they are not compared.' : null },
      mode === 'detailed' ? { key: 'action', label: 'Action', legacy: h('code', {}, L.action), modern: h('code', {}, M.action) } : null,
    ].filter(Boolean) },
    { title: 'Fields read', rows: fields.map((f) => ({
      key: `field:${f}`, label: fieldLabel(f), tech: mode === 'detailed' ? f : null,
      legacy: fieldCell(L, a.input, f, mode), modern: fieldCell(M, a.input, f, mode),
    })) },
    { title: 'Calculations', rows: computed.map((n) => ({
      key: `computed:${n}`, label: fieldLabel(n), tech: mode === 'detailed' ? n : null,
      legacy: computedCell(L, n, mode), modern: computedCell(M, n, mode),
    })) },
    { title: 'Conditions', rows: conditions.map((id) => ({
      key: `condition:${id}`, label: condLabel(id),
      legacy: conditionCell(L, id, mode), modern: conditionCell(M, id, mode),
    })) },
  ];
}

function renderResults(root, a, mode, filter) {
  const { status, differences } = a.comparison;
  const flagged = new Set(differences.map((d) => `${GROUP[d.kind] ?? d.kind}:${d.subject}`));
  const match = status === 'MATCH';
  const tag = () => (match
    ? h('span', { class: 'diff-tag is-supporting' }, icon('info', { size: 14 }), h('span', {}, 'Supporting difference'))
    : h('span', { class: 'diff-tag is-discrepancy' }, icon('notEqual', { size: 14 }), h('span', {}, 'Differs')));

  const groups = sections(a, mode)
    .map((sec) => ({ ...sec, rows: sec.rows.filter((r) => filter === 'all' || flagged.has(r.key)) }))
    .filter((sec) => sec.rows.length);

  if (!groups.length) {
    return fill(root, h('div', { class: 'card' }, emptyState({
      iconName: 'checkCircle',
      title: 'No differences',
      body: 'Both traces recorded the same fields, values and condition outcomes for this transaction.',
    })));
  }

  const table = h('table', { class: `evidence-table mode-${mode}` },
    h('caption', { class: 'sr-only' }, `Evidence for transaction ${a.input.transactionId}: legacy engine versus modern engine`),
    h('colgroup', {}, h('col', { class: 'col-item' }), h('col', { class: 'col-engine' }), h('col', { class: 'col-engine' })),
    h('thead', {}, h('tr', {},
      h('th', { scope: 'col' }, 'Evidence'),
      h('th', { scope: 'col' }, h('span', { class: 'engine-name' }, 'Legacy engine'), h('span', { class: 'engine-sub' }, 'Decision table (source of truth)')),
      h('th', { scope: 'col' }, h('span', { class: 'engine-name' }, 'Modern engine'), h('span', { class: 'engine-sub' }, 'Rules engine replacement')))),
    groups.map((sec) => h('tbody', {},
      h('tr', { class: 'section-row' }, h('th', { scope: 'colgroup', colspan: '3' }, sec.title)),
      sec.rows.map((r) => {
        const isFlagged = flagged.has(r.key);
        return h('tr', { class: isFlagged ? `is-flagged ${match ? 'is-supporting' : 'is-discrepancy'}` : '' },
          h('th', { scope: 'row', class: 'item' },
            h('span', { class: 'item-label' }, r.label),
            r.tech ? h('code', { class: 'item-tech' }, r.tech) : null,
            r.note ? h('span', { class: 'item-note' }, r.note) : null,
            isFlagged ? tag() : null),
          h('td', {}, r.legacy),
          h('td', {}, r.modern));
      }))));

  fill(root, h('div', { class: 'evidence-scroll' }, table),
    mode === 'detailed'
      ? h('div', { class: 'raw-traces' },
        ['legacy', 'modern'].map((k) => h('details', { class: 'disclosure' },
          h('summary', {}, icon('chevron', { size: 16, className: 'disclosure-chevron' }), h('span', {}, `${k === 'legacy' ? 'Legacy' : 'Modern'} trace (raw JSON)`)),
          h('div', { class: 'disclosure-body' }, h('pre', { class: 'source' }, JSON.stringify(a[k], null, 2))))))
      : null);
}
