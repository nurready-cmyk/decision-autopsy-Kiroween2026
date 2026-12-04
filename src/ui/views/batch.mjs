// Batch Check: run many orders through both engines at once and show the business result —
// how many decisions would change and the total money that a wrong go-live would release.
// All decisions come from the shared engines via runBatch; this view only collects input,
// formats numbers and draws the dashboard. Text is set via textContent (CSP-safe).
import { store, watch } from '../store.mjs';
import { h, fill } from '../dom.mjs';
import { icon } from '../icons.mjs';
import { runBatch } from '../../batch.mjs';
import { parseBatchCsv, batchTemplateCsv, looksSemicolonSeparated, MAX_CSV_BYTES, MAX_BATCH_ROWS } from '../../batch-csv.mjs';
import { SAMPLE_BATCH, sampleBatchCsv, faultyExternalSampleCsv } from '../../sample-batch.mjs';
import { diagnoseExternal } from '../../cause-of-death.mjs';
import { runLegacy } from '../../legacy/engine.mjs';
import { formatDollars, formatPercent } from '../format.mjs';
import {
  viewHeader, loadingState, tableErrorState, statusPill, decisionLabel, emptyState, notice,
} from '../components.mjs';
import { parityDonut } from '../charts.mjs';
import { buildBatchReport, batchReportFileName, downloadJSON, downloadFile } from '../report.mjs';

// The sample CSV text and CSV tokenizing/validation live in shared, tested pure modules
// (src/sample-batch.mjs, src/batch-csv.mjs); this view only wires them to the DOM.
const sampleCsv = sampleBatchCsv;

export function mountBatch(section) {
  section.append(viewHeader('batch-check', 'Batch Check',
    'Run many orders through both engines at once and see how many decisions would change and how much money that puts at risk.'));

  let batch = null;

  const textarea = h('textarea', {
    id: 'batch-input', class: 'input textarea batch-input', rows: '8', spellcheck: 'false',
    autocomplete: 'off', 'aria-describedby': 'batch-format', placeholder: 'SO-2001, 100000, 92000, 15000',
  });
  const runStatus = h('p', { class: 'run-status', 'aria-live': 'polite' });
  const loadBtn = h('button', { type: 'button', class: 'btn btn-primary' }, icon('download'), h('span', {}, 'Load sample batch'));
  const runBtn = h('button', { type: 'button', class: 'btn btn-primary' }, icon('play'), h('span', {}, 'Run batch'));
  const exampleBtn = h('button', { type: 'button', class: 'btn btn-secondary' }, icon('download'), h('span', {}, 'Load faulty-system example'));
  const fileInput = h('input', { type: 'file', accept: '.csv,text/csv,text/plain', class: 'sr-only', id: 'batch-file' });
  // Input nested in the label so keyboard focus shows a ring on the button (.file-btn:focus-within).
  const fileLabel = h('label', { class: 'btn btn-secondary file-btn', for: 'batch-file' }, fileInput, icon('file'), h('span', {}, 'Choose CSV file'));
  const templateBtn = h('button', { type: 'button', class: 'btn btn-secondary' }, icon('download'), h('span', {}, 'Download template'));
  const body = h('div', { class: 'view-body' });

  const toolbar = h('section', { class: 'card batch-toolbar', 'aria-labelledby': 'batch-input-title' },
    h('div', { class: 'card-head' },
      h('h3', { id: 'batch-input-title' }, 'Orders to check'),
      h('p', { class: 'card-meta' }, `Sample batch: ${SAMPLE_BATCH.length} orders`)),
    h('p', { class: 'card-lede' }, 'Paste one order per line, or load the deterministic sample batch, then run them all through both engines.'),
    h('div', { class: 'field' },
      h('label', { class: 'field-label', for: 'batch-input' }, 'Orders (CSV)'),
      textarea,
      h('p', { class: 'field-hint', id: 'batch-format' },
        'Format: transactionId, creditLimit, outstandingBalance, shipmentValue — amounts in dollars. '
        + 'Optional 5th column externalDecision (HOLD or SHIP) checks your OWN system against the legacy table instead of the demo engine. '
        + 'Example: SO-2001, 100000, 92000, 15000 — or with your system: SO-2001, 100000, 92000, 15000, SHIP')),
    h('div', { class: 'form-actions' }, loadBtn, exampleBtn, runBtn),
    h('div', { class: 'form-actions' }, fileLabel, templateBtn),
    h('p', { class: 'field-hint' },
      'Choosing a CSV file reads it into the box above — in your browser only; nothing is uploaded. '
      + '“Download template” gives a starter file with the externalDecision column.'),
    runStatus);

  section.append(toolbar, body);

  loadBtn.addEventListener('click', () => {
    textarea.value = sampleCsv();
    runStatus.className = 'run-status';
    fill(runStatus, icon('info', { size: 16 }),
      h('span', {}, `Loaded the sample batch (${SAMPLE_BATCH.length} orders). Select “Run batch” to evaluate them.`));
    textarea.focus();
  });

  exampleBtn.addEventListener('click', () => {
    textarea.value = faultyExternalSampleCsv();
    runBatchNow();
  });

  templateBtn.addEventListener('click', () => {
    downloadFile('decision-autopsy-batch-template.csv', batchTemplateCsv(), 'text/csv');
    runStatus.className = 'run-status';
    fill(runStatus, icon('checkCircle', { size: 16 }), h('span', {}, 'Downloaded decision-autopsy-batch-template.csv.'));
  });

  // "Choose CSV file" reads a local file into the textarea. Nothing is uploaded anywhere. The
  // reader strips a UTF-8 BOM, enforces a size limit, rejects an empty file and warns on a
  // semicolon-separated file rather than guessing decimal commas.
  const fileError = (msg) => { runStatus.className = 'run-status is-error'; fill(runStatus, icon('alert', { size: 16 }), h('span', {}, msg)); };
  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    if (file.size > MAX_CSV_BYTES) { fileError(`That file is too large (max ${Math.round(MAX_CSV_BYTES / 1024)} KB).`); fileInput.value = ''; return; }
    const reader = new FileReader();
    reader.onerror = () => { fileError('Could not read the file.'); fileInput.value = ''; };
    reader.onload = () => {
      let content = String(reader.result);
      if (content.charCodeAt(0) === 0xFEFF) content = content.slice(1); // strip UTF-8 BOM
      if (content.trim() === '') { fileError('That file is empty.'); fileInput.value = ''; return; }
      if (content.includes('\u0000')) {
        fileError('This looks like a binary file (for example a spreadsheet like .xlsx). Please choose a plain-text CSV.');
        fileInput.value = '';
        return;
      }
      if (looksSemicolonSeparated(content)) {
        fileError('This looks semicolon-separated. Please use commas or tabs — we do not guess decimal commas.');
        fileInput.value = '';
        return;
      }
      textarea.value = content;
      runStatus.className = 'run-status';
      fill(runStatus, icon('info', { size: 16 }),
        h('span', {}, `Loaded “${file.name}” into the box (read in your browser; nothing uploaded). Select “Run batch”.`));
      fileInput.value = '';
    };
    reader.readAsText(file);
  });

  const emptyBatchState = () => emptyState({
    iconName: 'batch',
    title: 'No batch run yet',
    body: 'Load the sample batch or paste your own orders, then select “Run batch” to compare every order across both engines.',
  });

  // Run the current textarea contents against the active table and render the dashboard.
  // Used both by the Run button and by the automatic recompute when the active table changes.
  function runBatchNow({ recomputed = false } = {}) {
    const { table, tableStatus } = store.get();
    if (tableStatus !== 'ready') {
      runStatus.className = 'run-status is-error';
      fill(runStatus, icon('alert', { size: 16 }), h('span', {}, 'The legacy decision table is not ready yet. Try again in a moment.'));
      return;
    }
    const { records, invalidRows } = parseBatchCsv(textarea.value, { columns: ['externalDecision'] });
    if (!records.length && !invalidRows.length) {
      batch = null;
      runStatus.className = 'run-status is-error';
      fill(runStatus, icon('alert', { size: 16 }), h('span', {}, 'Enter at least one order, or load the sample batch.'));
      fill(body, emptyBatchState());
      return;
    }
    // Cap the number of orders run so the app never produces a report larger than the verifier
    // accepts, and the page never locks up on a huge paste.
    let capNote = '';
    let toRun = records;
    if (records.length > MAX_BATCH_ROWS) {
      toRun = records.slice(0, MAX_BATCH_ROWS);
      capNote = ` Only the first ${MAX_BATCH_ROWS.toLocaleString('en-US')} of ${records.length.toLocaleString('en-US')} orders were checked (cap).`;
    }
    const source = textarea.value.trim() === sampleCsv() ? 'sample' : 'pasted';
    batch = { ...runBatch(table, toRun), source, invalidRows };
    lastTable = table;
    const t = batch.totals;
    const skippedCount = invalidRows.length + batch.skipped.length;
    runStatus.className = 'run-status is-success';
    const changed = `${t.discrepancies} decision${t.discrepancies === 1 ? '' : 's'} would change`;
    const skippedNote = skippedCount ? `, ${skippedCount} skipped` : '';
    const prefix = recomputed ? 'Recomputed for the updated table' : 'Batch complete';
    fill(runStatus, icon('checkCircle', { size: 16 }),
      h('span', {}, `${prefix}: ${t.count} order${t.count === 1 ? '' : 's'} checked, ${changed}, ${formatDollars(t.totalAtRisk)} at risk${skippedNote}.${capNote}`));
    fill(body, dashboard(batch));
  }

  runBtn.addEventListener('click', () => { runBatchNow(); });

  // The 60-second tour asks the Batch view to run the sample — but never overwrites text the
  // user has already typed; it loads the sample only when the box is empty, then runs.
  window.addEventListener('tour:run-batch', () => {
    if (store.get().tableStatus !== 'ready') return;
    if (textarea.value.trim() === '') textarea.value = sampleCsv();
    runBatchNow();
  });

  let lastTable = store.get().table;
  watch((s) => [s.tableStatus, s.table], (s) => {
    runBtn.disabled = s.tableStatus !== 'ready';
    loadBtn.disabled = s.tableStatus === 'error';

    // The active table changed (edited or reset): any existing results were computed against
    // the previous rules, so recompute them if we can, otherwise drop the stale dashboard.
    if (s.table !== lastTable) {
      lastTable = s.table;
      if (batch && s.tableStatus === 'ready') { runBatchNow({ recomputed: true }); return; }
      batch = null;
    }

    if (batch) return; // keep results once produced
    if (s.tableStatus === 'loading') return fill(body, loadingState('Loading the engines…'));
    if (s.tableStatus === 'error') return fill(body, tableErrorState(s.tableError));
    return fill(body, emptyBatchState());
  });
}

// ---------------------------------------------------------------------------
function kpiTile(iconName, label, value, tone) {
  return h('div', { class: `kpi ${tone ?? ''}` },
    h('p', { class: 'kpi-label' }, icon(iconName, { size: 14 }), h('span', {}, label)),
    h('p', { class: 'kpi-value' }, String(value)));
}

function kpiRow(t) {
  return h('div', { class: 'kpi-row is-four', role: 'group', 'aria-label': 'Batch totals' },
    kpiTile('batch', 'Orders checked', t.count),
    kpiTile('alert', 'Decisions changed', t.discrepancies, t.discrepancies ? 'is-discrepancy' : 'is-match'),
    kpiTile('banknote', 'Money at risk', formatDollars(t.totalAtRisk), t.totalAtRisk > 0 ? 'is-discrepancy' : 'is-match'),
    kpiTile('analysis', 'Parity rate', formatPercent(t.parityRate), t.discrepancies ? '' : 'is-match'));
}

function parityCard(batch) {
  const t = batch.totals;
  // Only orders that actually release money (amountAtRisk > 0) are counted here; a discrepancy
  // that errs the safe way (e.g. legacy SHIP / modern HOLD) releases nothing.
  const atRiskCount = batch.rows.filter((r) => r.amountAtRisk > 0).length;
  const donutTotals = { executed: t.count, match: t.matches, discrepancy: t.discrepancies, parityRate: t.parityRate };
  return h('section', { class: 'card lab-parity', 'aria-labelledby': 'batch-parity-title' },
    h('div', { class: 'card-head' },
      h('h3', { id: 'batch-parity-title' }, 'Parity'),
      h('p', { class: 'card-meta' }, `${t.count} order${t.count === 1 ? '' : 's'} checked`)),
    h('div', { class: 'parity-body' },
      parityDonut(donutTotals, { noun: 'orders' }),
      h('div', { class: 'parity-side' },
        h('ul', { class: 'legend' },
          h('li', { class: 'is-match' }, icon('checkCircle', { size: 16 }), h('span', {}, `${t.matches} MATCH`), h('span', { class: 'legend-sub' }, 'engines agree')),
          h('li', { class: 'is-discrepancy' }, icon('alert', { size: 16 }), h('span', {}, `${t.discrepancies} DISCREPANCY`), h('span', { class: 'legend-sub' }, 'decision would change'))),
        h('p', { class: 'field-hint parity-note' },
          `${formatDollars(t.totalAtRisk)} would be released across ${atRiskCount} order${atRiskCount === 1 ? '' : 's'} that the old system would hold.`))));
}

function resultsCard(batch) {
  const amountCell = (cents) => (cents > 0
    ? h('span', { class: 'batch-risk' }, formatDollars(cents))
    : h('span', { class: 'batch-risk is-zero' }, '—'));
  // The "compared against" column: either the built-in demo modern engine, or the decision
  // the user's own external system reported (tagged, since we have no trace for it).
  const comparedCell = (r) => (r.modernSource === 'external'
    ? h('div', { class: 'batch-compared' }, decisionLabel(r.modernDecision), h('span', { class: 'batch-tag' }, 'your system'))
    : decisionLabel(r.modernDecision));
  const hasExternal = batch.rows.some((r) => r.modernSource === 'external');
  const row = (r) => h('tr', { class: r.status === 'DISCREPANCY' ? 'is-discrepancy' : '' },
    h('th', { scope: 'row' }, h('code', {}, r.input.transactionId)),
    h('td', {}, decisionLabel(r.legacyDecision)),
    h('td', {}, comparedCell(r)),
    h('td', {}, statusPill(r.status)),
    h('td', {}, amountCell(r.amountAtRisk)));
  const tableScroll = h('div', { class: 'table-scroll' },
    h('table', { class: 'data-table' },
      h('thead', {}, h('tr', {}, ...['Order', 'Legacy', 'Modern / your system', 'Status', 'Amount at risk'].map((col) => h('th', { scope: 'col' }, col)))),
      h('tbody', {}, batch.rows.map(row))));
  const externalNote = hasExternal
    ? h('p', { class: 'field-hint batch-external-note' },
      'Rows tagged “your system” were compared against the decision you supplied. An external '
      + 'system’s internal reasoning is not available here, so only the legacy engine’s trace exists for those orders. '
      + 'The built-in modern engine remains the demo for rows without a 5th column.')
    : null;
  return h('section', { class: 'card', 'aria-labelledby': 'batch-results-title' },
    h('div', { class: 'card-head' },
      h('h3', { id: 'batch-results-title' }, 'Order results'),
      h('p', { class: 'card-meta' }, `${batch.totals.count} checked · ${batch.totals.discrepancies} changed`)),
    tableScroll,
    externalNote);
}

function skippedNotice(batch) {
  const invalid = batch.invalidRows ?? [];
  const all = [...invalid, ...batch.skipped];
  return notice('warning', 'alert',
    h('p', {}, h('strong', {}, `Skipped: ${all.length}`),
      h('span', {}, ' — these rows were not computed and are excluded from parity and totals. Malformed rows'
        + ' (wrong number of cells or a duplicate transaction ID) are rejected before either engine runs;'
        + ' the rest failed the shared input validation.')),
    h('ul', { class: 'batch-skip-list' },
      all.map((s) => h('li', {},
        h('code', {}, s.transactionId ? s.transactionId : `row ${s.index + 1}`),
        h('span', {}, ` — ${s.reason}`)))));
}

function downloadCard(batch) {
  const status = h('p', { class: 'download-status', 'aria-live': 'polite' });
  const btn = h('button', { type: 'button', class: 'btn btn-primary' }, icon('download'), h('span', {}, 'Download batch report (JSON)'));
  btn.addEventListener('click', () => {
    const { table, tableSource, tableText, tableFingerprint } = store.get();
    const report = buildBatchReport({
      batch, source: batch.source, tableName: table?.name, tableSource, tableText, tableFingerprint,
    });
    const name = batchReportFileName(report);
    downloadJSON(name, report);
    status.className = 'download-status is-success';
    fill(status, icon('checkCircle', { size: 14 }), `Downloaded ${name}`);
  });
  return h('section', { class: 'card', 'aria-labelledby': 'batch-download-title' },
    h('div', { class: 'card-head' }, h('h3', { id: 'batch-download-title' }, 'Batch report')),
    h('p', { class: 'card-lede' }, 'Download every order’s legacy and modern decision, status and amount at risk, plus the totals and any skipped rows.'),
    h('div', { class: 'form-actions' }, btn),
    status);
}

// "Cause of death": when the batch carries external decisions, diagnose how that external system
// behaves. The "same as the legacy table" candidate uses the ACTIVE table via runLegacy, so a
// custom table is honoured. Phrased as "consistent with N of N" — never proof.
function causeOfDeathCard(batch) {
  const externalRows = batch.rows
    .filter((r) => r.modernSource === 'external')
    .map((r) => ({ input: r.input, externalDecision: r.modernDecision }));
  if (!externalRows.length) return null;

  const { table } = store.get();
  const dx = diagnoseExternal(externalRows, { legacyDecide: (input) => runLegacy(table, input).decision });
  const nOfN = (c) => `consistent with ${c.explained} of ${dx.total}`;
  const others = dx.fits.filter((f) => f.id !== 'legacy');

  const body = [];
  if (dx.legacyFits) {
    // Every external decision matched the legacy table — lead with that, not a "cause of death".
    body.push(h('p', { class: 'cod-verdict' }, icon('checkCircle', { size: 16 }),
      h('span', {}, h('strong', {}, 'No disagreement with the legacy table.'),
        ` The external system reached the same decision as the legacy table on ${dx.total === 1 ? 'the only order' : `all ${dx.total} orders`}.`)));
    if (others.length) {
      body.push(h('p', { class: 'field-hint' }, 'Other simple behaviours that also fit the data (cannot be ruled out):'));
      body.push(h('ul', { class: 'health-list' }, others.map((f) => h('li', {}, f.label))));
    }
  } else if (dx.fits.length === 1) {
    body.push(h('p', { class: 'cod-verdict' }, icon('analysis', { size: 16 }),
      h('span', {}, h('strong', {}, dx.fits[0].label), ` — ${nOfN(dx.fits[0])}.`)));
  } else if (dx.fits.length > 1) {
    body.push(h('p', { class: 'cod-verdict' }, icon('alert', { size: 16 }),
      h('span', {}, `${dx.fits.length} behaviours fit equally (each ${nOfN(dx.fits[0])}):`)));
    body.push(h('ul', { class: 'health-list' }, dx.fits.map((f) => h('li', {}, f.label))));
  } else {
    body.push(h('p', { class: 'cod-verdict' }, icon('alert', { size: 16 }),
      h('span', {}, `No single behaviour explains all ${dx.total}. Closest: `, h('strong', {}, dx.best.label), ` — ${nOfN(dx.best)}.`)));
  }

  // The smallest set of probe orders that tells the surviving behaviours apart.
  if (dx.probes.length) {
    body.push(h('p', { class: 'field-hint' },
      `Run ${dx.probes.length === 1 ? 'this probe order' : `these ${dx.probes.length} probe orders`} to tell the surviving behaviours apart:`));
    body.push(h('ol', { class: 'health-list' }, dx.probes.map((p) => h('li', {},
      h('span', {}, `credit limit ${formatDollars(p.input.creditLimit)}, balance ${formatDollars(p.input.outstandingBalance)}, shipment ${formatDollars(p.input.shipmentValue)}:`),
      h('ul', { class: 'health-list' }, p.answers.map((a) => h('li', {}, `${a.label}: `, decisionLabel(a.decision))))))));
  }
  // Behaviours that none of the probe orders tried could separate are named explicitly — this is
  // a statement about the probes tried, not a claim that they behave identically on every input.
  for (const g of dx.unseparatedGroups) {
    body.push(h('p', { class: 'field-hint' },
      h('strong', {}, 'None of the probe orders tried separates these: '),
      h('span', {}, `${g.labels.join('; ')}. Trying other orders might still tell them apart.`)));
  }

  return h('section', { class: 'card cause-of-death', 'aria-labelledby': 'cod-title' },
    h('div', { class: 'card-head' },
      h('h3', { id: 'cod-title' }, 'Cause of death'),
      h('p', { class: 'card-meta' }, `${dx.total} external decision${dx.total === 1 ? '' : 's'}`)),
    h('p', { class: 'card-lede' }, 'Which simple behaviour best explains the decisions your external system recorded in this batch.'),
    ...body,
    h('p', { class: 'field-hint' }, 'Consistent with the data, not proof — different systems can produce the same decisions on this batch.'));
}

function dashboard(batch) {
  return h('div', { class: 'batch-dashboard' },
    kpiRow(batch.totals),
    parityCard(batch),
    causeOfDeathCard(batch),
    resultsCard(batch),
    (batch.skipped.length || (batch.invalidRows && batch.invalidRows.length)) ? skippedNotice(batch) : null,
    downloadCard(batch));
}
