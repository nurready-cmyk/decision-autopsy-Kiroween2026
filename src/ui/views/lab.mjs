// Test Lab: all shared cases through both real engines, in the browser.
import { store, watch } from '../store.mjs';
import { h, fill } from '../dom.mjs';
import { icon } from '../icons.mjs';
import { runTestSuite } from '../actions.mjs';
import { boundarySweep } from '../../boundary.mjs';
import { parseReport, verifyReport, ReportError, MAX_REPORT_BYTES } from '../../verify-report.mjs';
import { formatCents, formatDollars, fieldLabel, formatPercent, formatTime, formatRaw } from '../format.mjs';
import { viewHeader, loadingState, tableErrorState, statusPill, decisionLabel, notice } from '../components.mjs';
import { parityDonut } from '../charts.mjs';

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
    const erroredNote = t.errored ? `, ${t.errored} ERRORED` : '';
    fill(runStatus, icon('checkCircle', { size: 16 }),
      h('span', {}, `Test suite completed at ${formatTime(suite.runAt)}: ${t.executed} scenarios, ${t.pass} PASS, ${t.fail} FAIL, ${t.match} MATCH, ${t.discrepancy} DISCREPANCY${erroredNote}.`));
  });

  const toolbar = h('div', { class: 'card lab-toolbar' },
    h('div', { class: 'lab-toolbar-main' },
      runBtn,
      h('p', { class: 'lab-legend' },
        h('strong', {}, 'PASS'), ' = engine behaved as specified; ', h('strong', {}, 'DISCREPANCY'), ' = engines disagree.')),
    runStatus);
  const body = h('div', { class: 'view-body' });
  // The verify card manages its own state and must survive suite/table re-renders, so it lives
  // outside the watch-managed body.
  section.append(toolbar, body, verifyCard());

  watch((s) => [s.tableStatus, s.suite, s.tableSource, s.table], (s) => {
    runBtn.disabled = s.tableStatus !== 'ready';
    if (s.tableStatus === 'loading') return fill(body, loadingState('Loading the engines…'));
    if (s.tableStatus === 'error') return fill(body, tableErrorState(s.tableError));
    if (!s.suite) return fill(body, loadingState('Running the test suite…'));
    if (!runStatus.textContent) {
      fill(runStatus, icon('clock', { size: 16 }),
        h('span', {}, `Last run ${formatTime(s.suite.runAt)}, automatically when the page loaded.`));
    }
    const custom = s.tableSource === 'custom';
    return fill(body, summary(s.suite), boundaryCard(s.table), expectationsNote(custom), casesTable(s.suite, custom), invalidTable(s.suite));
  });
}

// Explains how to read the two "expected" columns. The modern engine carries a deliberate
// migration defect, so its expectation is the KNOWN DEFECT behaviour, and the expectations
// themselves belong to the default shipped table.
function expectationsNote(custom) {
  if (custom) {
    return notice('warning', 'alert',
      h('p', {}, h('strong', {}, 'Custom table active. '),
        h('span', {}, 'The expected decisions below belong to the DEFAULT shipped table, not to your edited rules. '
          + 'PASS/FAIL therefore compares each engine against the default-table expectation.')));
  }
  return notice('info', 'info',
    h('p', {}, h('strong', {}, 'Reading the “modern” column: '),
      h('span', {}, 'the modern engine reproduces a deliberate migration defect, so its expected value is the '
        + 'KNOWN DEFECT decision. A PASS there means the defect behaved as documented — not that the decision is correct.')));
}

// Verify a downloaded report by re-running it (pure src/verify-report.mjs). Reading the file is
// local only (FileReader) — nothing is uploaded, and verification never touches the store,
// the active table, the current analysis or localStorage.
function verifyCard() {
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', class: 'sr-only', id: 'verify-file' });
  // The input is nested inside the label so keyboard focus (which lands on the hidden input)
  // shows a ring on the button via .file-btn:focus-within.
  const chooseLabel = h('label', { class: 'btn btn-secondary file-btn', for: 'verify-file' }, fileInput, icon('file'), h('span', {}, 'Choose report file (JSON)'));
  const statusP = h('p', { class: 'run-status', 'aria-live': 'polite' });
  const resultBox = h('div', { class: 'verify-result' });

  const cannotList = (res) => (res.cannotVerify.length
    ? h('p', { class: 'field-hint' }, h('strong', {}, 'Not verified: '), h('span', {}, `${res.cannotVerify.join('; ')}.`))
    : null);

  const showError = (msg) => {
    statusP.className = 'run-status is-error';
    fill(statusP, icon('alert', { size: 16 }), h('span', {}, msg));
    fill(resultBox);
  };
  const showResult = (kind, res) => {
    const article = kind === 'audit' ? 'an' : 'a';
    statusP.className = 'run-status';
    fill(statusP, icon('info', { size: 16 }), h('span', {}, `Checked ${article} ${kind} report.`));
    if (res.status === 'reproduced') {
      fill(resultBox, notice('info', 'checkCircle',
        h('p', {}, h('strong', {}, 'Reproduced: identical.'), h('span', {}, ' The stored table and inputs re-run to exactly the stored results.')),
        cannotList(res)));
    } else if (res.status === 'nothing') {
      fill(resultBox, notice('warning', 'alert',
        h('p', {}, h('strong', {}, 'Nothing to verify.'), h('span', {}, ' The report has no result rows to re-run.')),
        cannotList(res)));
    } else {
      const m = res.mismatch;
      fill(resultBox, notice('warning', 'alert',
        h('p', {}, h('strong', {}, 'Not reproduced.'), h('span', {}, ` First difference at ${m.field}.`)),
        h('dl', { class: 'kv' },
          h('dt', {}, 'stored'), h('dd', {}, h('code', {}, String(m.stored))),
          h('dt', {}, 'recomputed'), h('dd', {}, h('code', {}, String(m.recomputed)))),
        cannotList(res)));
    }
  };

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (file.size > MAX_REPORT_BYTES) { showError(`File too large (max ${Math.round(MAX_REPORT_BYTES / (1024 * 1024))} MB).`); fileInput.value = ''; return; }
    const reader = new FileReader();
    reader.onerror = () => { showError('Could not read the file.'); fileInput.value = ''; };
    reader.onload = async () => {
      try {
        const { kind, report } = parseReport(String(reader.result));
        const res = await verifyReport(report, { defaultTableText: store.get().defaultText });
        showResult(kind, res);
      } catch (e) {
        showError(e instanceof ReportError ? e.message : 'Unexpected error while verifying the report.');
      }
      fileInput.value = ''; // allow choosing the same file again
    };
    reader.readAsText(file);
  });

  return h('section', { class: 'card', 'aria-labelledby': 'verify-title' },
    h('div', { class: 'card-head' }, h('h3', { id: 'verify-title' }, 'Verify a downloaded report')),
    h('p', { class: 'card-lede' },
      'Load an audit or batch report you downloaded here. It rebuilds the expected report from the '
      + 'decision table and inputs stored in the file and compares every field (ignoring timestamps and '
      + 'your review), recomputing the table SHA-256 and re-running the engines.'),
    h('div', { class: 'form-actions' }, chooseLabel),
    statusP,
    resultBox,
    h('p', { class: 'field-hint' },
      'This shows the report is reproducible and internally consistent from its own stored table and inputs. '
      + 'It does not prove who produced it, or that the inputs and results were not rewritten together. '
      + 'The file is read in your browser only — nothing is uploaded.'));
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
        parityDonut(t, { noun: 'scenarios' }),
        h('div', { class: 'parity-side' },
          h('ul', { class: 'legend' },
            h('li', { class: 'is-match' }, icon('checkCircle', { size: 16 }), h('span', {}, `${t.match} MATCH`), h('span', { class: 'legend-sub' }, 'engines agree')),
            h('li', { class: 'is-discrepancy' }, icon('alert', { size: 16 }), h('span', {}, `${t.discrepancy} DISCREPANCY`), h('span', { class: 'legend-sub' }, 'engines disagree'))),
          h('p', { class: 'field-hint parity-note' }, `Invalid-input checks: ${t.invalidPass} of ${t.invalidExecuted} rejected as expected (not counted in parity).`)))));
}

// Boundary sweep: a deterministic seeded set of orders clustered at the credit limit, run
// through both engines, reporting how many decisions diverge and the smallest counterexample.
function boundaryCard(table) {
  if (!table) return null;
  const sweep = boundarySweep(table, { count: 1000 });
  const sm = sweep.smallest;
  return h('section', { class: 'card', 'aria-labelledby': 'sweep-title' },
    h('div', { class: 'card-head' },
      h('h3', { id: 'sweep-title' }, 'Boundary sweep'),
      h('p', { class: 'card-meta' }, `${sweep.total} seeded orders · seed ${sweep.seed}`)),
    h('p', { class: 'card-lede' },
      `A deterministic generator builds ${sweep.total} orders whose exposure lands within a few cents of the credit limit, then runs each through both engines. Same seed, same result every time.`),
    h('div', { class: 'kpi-row', role: 'group', 'aria-label': 'Boundary sweep totals' },
      kpiTile('batch', 'Orders swept', sweep.total),
      kpiTile('alert', 'Divergences', sweep.divergences, sweep.divergences ? 'is-discrepancy' : 'is-match')),
    sm ? smallestNote(sm) : h('p', { class: 'field-hint' }, 'No divergence found across the swept range for this table.'));
}

// Describe where the smallest counterexample's exposure sits relative to the limit, without
// printing a misleading "$0.00 over" when a custom table holds exactly at the limit.
function boundaryWhere(overLimitBy) {
  if (overLimitBy > 0) return `just ${formatCents(overLimitBy)} over the limit`;
  if (overLimitBy === 0) return 'exactly at the limit';
  return `${formatCents(Math.abs(overLimitBy))} below the limit`;
}

function smallestNote(sm) {
  return h('p', { class: 'field-hint' },
    `Smallest counterexample: ${sm.input.transactionId} — exposure ${boundaryWhere(sm.overLimitBy)}, `
    + `legacy ${sm.legacyDecision}, modern ${sm.modernDecision}, ${formatDollars(sm.amountAtRisk)} at risk. `
    + 'This is the smallest gap at which the two engines still disagree.');
}

function casesTable(suite, custom) {
  const money = (input) => h('dl', { class: 'inputs' },
    ['creditLimit', 'outstandingBalance', 'shipmentValue'].map((f) => h('div', {},
      h('dt', {}, fieldLabel(f)), h('dd', {}, formatCents(input[f])))));
  const legacyCell = (k) => h('div', { class: 'engine-result' },
    decisionLabel(k.legacy.decision),
    h('span', { class: `expected ${k.legacyPass ? '' : 'is-fail'}` }, `expected ${k.expectedLegacy}`));
  // The modern engine's expected value is the documented DEFECT baseline, not a correct answer.
  const modernCell = (k) => h('div', { class: 'engine-result' },
    decisionLabel(k.modern.decision),
    h('span', { class: `expected ${k.modernPass ? '' : 'is-fail'}` },
      `${custom ? 'default-table ' : ''}known-defect baseline: ${k.expectedModern}`));
  const erroredRow = (k) => h('tr', { class: 'is-discrepancy' },
    h('th', { scope: 'row' }, h('code', {}, k.id)),
    h('td', {}, money(k.input)),
    h('td', { colspan: '3' }, h('span', { class: 'rejected is-fail' },
      icon('alert', { size: 14 }), h('span', {}, `Evaluation error: ${k.error.message}`))),
    h('td', {}, statusPill('FAIL')));
  return h('section', { class: 'card', 'aria-labelledby': 'cases-title' },
    h('div', { class: 'card-head' },
      h('h3', { id: 'cases-title' }, 'Scenario results'),
      h('p', { class: 'card-meta' }, 'Source: src/cases.mjs')),
    h('div', { class: 'table-scroll' },
      h('table', { class: 'data-table' },
        h('thead', {}, h('tr', {}, ...['Case', 'Inputs', 'Legacy', 'Modern', 'PASS/FAIL', 'MATCH/DISCREPANCY'].map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', {}, suite.cases.map((k) => {
          if (k.errored) return erroredRow(k);
          const failed = [!k.legacyPass ? 'Legacy' : null, !k.modernPass ? 'Modern' : null].filter(Boolean).join(', ');
          return h('tr', { class: k.comparison.status === 'DISCREPANCY' ? 'is-discrepancy' : '' },
            h('th', { scope: 'row' }, h('code', {}, k.id)),
            h('td', {}, money(k.input)),
            h('td', {}, legacyCell(k)),
            h('td', {}, modernCell(k)),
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
