// Test Lab: all shared cases through both real engines, in the browser.
import { watch } from '../store.mjs';
import { h, fill } from '../dom.mjs';
import { icon } from '../icons.mjs';
import { runTestSuite } from '../actions.mjs';
import { formatCents, fieldLabel, formatPercent, formatTime, formatRaw } from '../format.mjs';
import { viewHeader, loadingState, tableErrorState, statusPill, decisionLabel } from '../components.mjs';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

export function mountLab(section) {
  section.append(viewHeader('test-lab', 'Test Lab',
    'Run every demo scenario through both engines and see how often they agree.'));

  const runStatus = h('p', { class: 'run-status', 'aria-live': 'polite' });
  const runBtn = h('button', { type: 'button', class: 'btn btn-primary' }, icon('play'), h('span', {}, 'Run test suite'));
  runBtn.addEventListener('click', () => {
    const suite = runTestSuite('manual');
    if (!suite) return;
    const t = suite.totals;
    runStatus.className = 'run-status is-success';
    fill(runStatus, icon('checkCircle', { size: 16 }),
      h('span', {}, `Test suite completed at ${formatTime(suite.runAt)}: ${t.executed} scenarios, ${t.pass} PASS, ${t.fail} FAIL, ${t.match} MATCH, ${t.discrepancy} DISCREPANCY.`));
  });

  const toolbar = h('div', { class: 'card lab-toolbar' },
    h('div', { class: 'lab-toolbar-main' },
      runBtn,
      h('p', { class: 'lab-legend' },
        h('strong', {}, 'PASS'), ' = engine behaved as specified; ', h('strong', {}, 'DISCREPANCY'), ' = engines disagree.')),
    runStatus);
  const body = h('div', { class: 'view-body' });
  section.append(toolbar, body);

  watch((s) => [s.tableStatus, s.suite], (s) => {
    runBtn.disabled = s.tableStatus !== 'ready';
    if (s.tableStatus === 'loading') return fill(body, loadingState('Loading the engines…'));
    if (s.tableStatus === 'error') return fill(body, tableErrorState(s.tableError));
    if (!s.suite) return fill(body, loadingState('Running the test suite…'));
    if (!runStatus.textContent) {
      fill(runStatus, icon('clock', { size: 16 }),
        h('span', {}, `Last run ${formatTime(s.suite.runAt)}, automatically when the page loaded.`));
    }
    return fill(body, summary(s.suite), casesTable(s.suite), invalidTable(s.suite));
  });
}

function donut(t) {
  const r = 52;
  const circumference = 2 * Math.PI * r;
  const share = t.executed ? t.match / t.executed : 0;
  const el = svg('svg', {
    viewBox: '0 0 140 140', width: '124', height: '124', class: 'donut', role: 'img',
    'aria-label': `Parity rate ${formatPercent(t.parityRate)}: ${t.match} of ${t.executed} scenarios match, ${t.discrepancy} discrepancies`,
  });
  const ring = (cls, length, offset) => svg('circle', {
    cx: '70', cy: '70', r: String(r), class: cls, fill: 'none', 'stroke-width': '18',
    'stroke-dasharray': `${length} ${circumference - length}`, 'stroke-dashoffset': String(-offset),
    transform: 'rotate(-90 70 70)',
  });
  el.append(svg('circle', { cx: '70', cy: '70', r: String(r), class: 'donut-track', fill: 'none', 'stroke-width': '18' }));
  if (t.executed) {
    el.append(ring('donut-match', circumference * share, 0));
    if (t.discrepancy) el.append(ring('donut-discrepancy', circumference * (1 - share), circumference * share));
  }
  const label = svg('text', { x: '70', y: '68', 'text-anchor': 'middle', class: 'donut-value' });
  label.textContent = formatPercent(t.parityRate);
  const sub = svg('text', { x: '70', y: '88', 'text-anchor': 'middle', class: 'donut-sub' });
  sub.textContent = 'parity';
  el.append(label, sub);
  return el;
}

// Compact KPI tile: a label and a single number, optionally toned.
function kpiTile(iconName, label, value, tone) {
  return h('div', { class: `kpi ${tone ?? ''}` },
    h('p', { class: 'kpi-label' }, icon(iconName, { size: 14 }), h('span', {}, label)),
    h('p', { class: 'kpi-value' }, String(value)));
}

function summary(suite) {
  const t = suite.totals;
  return h('div', { class: 'lab-dashboard' },
    h('div', { class: 'kpi-row', role: 'group', 'aria-label': 'Test suite totals' },
      kpiTile('lab', 'Scenarios', t.executed),
      kpiTile('check', 'PASS', t.pass, 'is-match'),
      kpiTile('checkCircle', 'MATCH', t.match, 'is-match'),
      kpiTile('alert', 'Discrepancy', t.discrepancy, t.discrepancy ? 'is-discrepancy' : ''),
      kpiTile('analysis', 'Parity', formatPercent(t.parityRate))),
    h('section', { class: 'card lab-parity', 'aria-labelledby': 'parity-title' },
      h('div', { class: 'card-head' },
        h('h3', { id: 'parity-title' }, 'Parity'),
        h('p', { class: 'card-meta' }, `${t.executed} valid scenarios · ${suite.durationMs.toFixed(1)} ms`)),
      h('div', { class: 'parity-body' },
        donut(t),
        h('div', { class: 'parity-side' },
          h('ul', { class: 'legend' },
            h('li', { class: 'is-match' }, icon('checkCircle', { size: 16 }), h('span', {}, `${t.match} MATCH`), h('span', { class: 'legend-sub' }, 'engines agree')),
            h('li', { class: 'is-discrepancy' }, icon('alert', { size: 16 }), h('span', {}, `${t.discrepancy} DISCREPANCY`), h('span', { class: 'legend-sub' }, 'engines disagree'))),
          h('p', { class: 'field-hint parity-note' }, `Invalid-input checks: ${t.invalidPass} of ${t.invalidExecuted} rejected as expected (not counted in parity).`)))));
}

function casesTable(suite) {
  const money = (input) => h('dl', { class: 'inputs' },
    ['creditLimit', 'outstandingBalance', 'shipmentValue'].map((f) => h('div', {},
      h('dt', {}, fieldLabel(f)), h('dd', {}, formatCents(input[f])))));
  const engine = (result, expected, pass) => h('div', { class: 'engine-result' },
    decisionLabel(result.decision),
    h('span', { class: `expected ${pass ? '' : 'is-fail'}` }, `expected ${expected}`));
  return h('section', { class: 'card', 'aria-labelledby': 'cases-title' },
    h('div', { class: 'card-head' },
      h('h3', { id: 'cases-title' }, 'Scenario results'),
      h('p', { class: 'card-meta' }, 'Source: src/cases.mjs')),
    h('div', { class: 'table-scroll' },
      h('table', { class: 'data-table' },
        h('thead', {}, h('tr', {}, ...['Case', 'Inputs', 'Legacy', 'Modern', 'PASS/FAIL', 'MATCH/DISCREPANCY'].map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', {}, suite.cases.map((k) => {
          const failed = [!k.legacyPass ? 'Legacy' : null, !k.modernPass ? 'Modern' : null].filter(Boolean).join(', ');
          return h('tr', { class: k.comparison.status === 'DISCREPANCY' ? 'is-discrepancy' : '' },
            h('th', { scope: 'row' }, h('code', {}, k.id)),
            h('td', {}, money(k.input)),
            h('td', {}, engine(k.legacy, k.expectedLegacy, k.legacyPass)),
            h('td', {}, engine(k.modern, k.expectedModern, k.modernPass)),
            h('td', {}, k.pass ? statusPill('PASS') : statusPill('FAIL', `FAIL (${failed})`)),
            h('td', {}, statusPill(k.comparison.status)));
        })))));
}

function invalidTable(suite) {
  const outcome = (r) => (r.rejected
    ? h('span', { class: 'rejected' }, icon('xCircle', { size: 14 }), h('span', {}, 'Rejected: '), h('code', {}, r.code))
    : h('span', { class: 'rejected is-fail' }, icon('alert', { size: 14 }), h('span', {}, `Accepted (${r.decision})`)));
  return h('section', { class: 'card', 'aria-labelledby': 'invalid-title' },
    h('div', { class: 'card-head' },
      h('h3', { id: 'invalid-title' }, 'Invalid-input checks'),
      h('p', { class: 'card-meta' }, 'Excluded from parity')),
    h('p', { class: 'card-lede' }, 'Rejected by the shared input validation before either engine runs.'),
    h('div', { class: 'table-scroll' },
      h('table', { class: 'data-table' },
        h('thead', {}, h('tr', {}, ...['Case', 'Invalid input', 'Expected', 'Legacy', 'Modern', 'Result'].map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', {}, suite.invalid.map((k) => h('tr', {},
          h('th', { scope: 'row' }, h('code', {}, k.id)),
          h('td', {}, `${fieldLabel(k.field)}: ${formatRaw(k.input[k.field])}`),
          h('td', {}, h('code', {}, k.code)),
          h('td', {}, outcome(k.legacy)),
          h('td', {}, outcome(k.modern)),
          h('td', {}, k.pass ? statusPill('PASS') : statusPill('FAIL'))))))));
}
