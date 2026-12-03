// Batch Check: run many orders through both engines at once and show the business result —
// how many decisions would change and the total money that a wrong go-live would release.
// All decisions come from the shared engines via runBatch; this view only collects input,
// formats numbers and draws the dashboard. Text is set via textContent (CSP-safe).
import { store, watch } from '../store.mjs';
import { h, fill } from '../dom.mjs';
import { icon } from '../icons.mjs';
import { runBatch } from '../../batch.mjs';
import { SAMPLE_BATCH } from '../../sample-batch.mjs';
import { dollarsToCents } from '../../input.mjs';
import { formatDollars, formatPercent } from '../format.mjs';
import {
  viewHeader, loadingState, tableErrorState, statusPill, decisionLabel, emptyState, notice,
} from '../components.mjs';
import { parityDonut } from '../charts.mjs';
import { buildBatchReport, batchReportFileName, downloadJSON } from '../report.mjs';

const MONEY_COLS = ['creditLimit', 'outstandingBalance', 'shipmentValue'];

// cents -> plain dollar text with no grouping ("100000" or "100000.50"), for the CSV textarea.
function centsToDollarText(cents) {
  const whole = Math.trunc(cents / 100);
  const frac = cents % 100;
  return frac ? `${whole}.${String(frac).padStart(2, '0')}` : String(whole);
}

// The sample batch rendered as pasteable CSV rows (amounts in dollars).
function sampleCsv() {
  return SAMPLE_BATCH
    .map((o) => [o.transactionId, centsToDollarText(o.creditLimit), centsToDollarText(o.outstandingBalance), centsToDollarText(o.shipmentValue)].join(', '))
    .join('\n');
}

// Parse pasted CSV (dollars) into raw records with money in integer cents, ready for runBatch.
// Each money cell is converted with the shared dollarsToCents; a cell that will not convert is
// kept as its raw text (and a missing cell left absent) so runBatch's shared input validation
// rejects the row with a reason. Blank lines and an optional header line are ignored.
function parseBatchCsv(text) {
  const records = [];
  for (const line of String(text).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    const cells = trimmed.split(',').map((cell) => cell.trim());
    if ((cells[0] ?? '').toLowerCase() === 'transactionid') continue; // header row
    const record = { transactionId: cells[0] ?? '' };
    MONEY_COLS.forEach((field, i) => {
      const raw = cells[i + 1];
      if (raw === undefined || raw === '') return; // leave absent → validation reports MISSING
      try {
        record[field] = dollarsToCents(raw, field);
      } catch {
        record[field] = raw; // keep the bad text; shared validation will reject it
      }
    });
    records.push(record);
  }
  return records;
}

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
        'Format: transactionId, creditLimit, outstandingBalance, shipmentValue — amounts in dollars. Example: SO-2001, 100000, 92000, 15000')),
    h('div', { class: 'form-actions' }, loadBtn, runBtn),
    runStatus);

  section.append(toolbar, body);

  loadBtn.addEventListener('click', () => {
    textarea.value = sampleCsv();
    runStatus.className = 'run-status';
    fill(runStatus, icon('info', { size: 16 }),
      h('span', {}, `Loaded the sample batch (${SAMPLE_BATCH.length} orders). Select “Run batch” to evaluate them.`));
    textarea.focus();
  });

  runBtn.addEventListener('click', () => {
    const { table, tableStatus } = store.get();
    if (tableStatus !== 'ready') {
      runStatus.className = 'run-status is-error';
      return fill(runStatus, icon('alert', { size: 16 }), h('span', {}, 'The legacy decision table is not ready yet. Try again in a moment.'));
    }
    const records = parseBatchCsv(textarea.value);
    if (!records.length) {
      runStatus.className = 'run-status is-error';
      return fill(runStatus, icon('alert', { size: 16 }), h('span', {}, 'Enter at least one order, or load the sample batch.'));
    }
    const source = textarea.value.trim() === sampleCsv() ? 'sample' : 'pasted';
    batch = { ...runBatch(table, records), source };
    const t = batch.totals;
    runStatus.className = 'run-status is-success';
    const changed = `${t.discrepancies} decision${t.discrepancies === 1 ? '' : 's'} would change`;
    const skippedNote = batch.skipped.length ? `, ${batch.skipped.length} skipped` : '';
    fill(runStatus, icon('checkCircle', { size: 16 }),
      h('span', {}, `Batch complete: ${t.count} order${t.count === 1 ? '' : 's'} checked, ${changed}, ${formatDollars(t.totalAtRisk)} at risk${skippedNote}.`));
    fill(body, dashboard(batch));
    return undefined;
  });

  watch((s) => [s.tableStatus], (s) => {
    runBtn.disabled = s.tableStatus !== 'ready';
    loadBtn.disabled = s.tableStatus === 'error';
    if (batch) return; // keep results once produced
    if (s.tableStatus === 'loading') return fill(body, loadingState('Loading the engines…'));
    if (s.tableStatus === 'error') return fill(body, tableErrorState(s.tableError));
    return fill(body, emptyState({
      iconName: 'batch',
      title: 'No batch run yet',
      body: 'Load the sample batch or paste your own orders, then select “Run batch” to compare every order across both engines.',
    }));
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

function parityCard(t) {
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
          `${formatDollars(t.totalAtRisk)} would be released by the new system across ${t.discrepancies} order${t.discrepancies === 1 ? '' : 's'}.`))));
}

function resultsCard(batch) {
  const amountCell = (cents) => (cents > 0
    ? h('span', { class: 'batch-risk' }, formatDollars(cents))
    : h('span', { class: 'batch-risk is-zero' }, '—'));
  return h('section', { class: 'card', 'aria-labelledby': 'batch-results-title' },
    h('div', { class: 'card-head' },
      h('h3', { id: 'batch-results-title' }, 'Order results'),
      h('p', { class: 'card-meta' }, `${batch.totals.count} checked · ${batch.totals.discrepancies} changed`)),
    h('div', { class: 'table-scroll' },
      h('table', { class: 'data-table' },
        h('thead', {}, h('tr', {}, ...['Order', 'Legacy', 'Modern', 'Status', 'Amount at risk'].map((col) => h('th', { scope: 'col' }, col)))),
        h('tbody', {}, batch.rows.map((r) => h('tr', { class: r.status === 'DISCREPANCY' ? 'is-discrepancy' : '' },
          h('th', { scope: 'row' }, h('code', {}, r.input.transactionId)),
          h('td', {}, decisionLabel(r.legacyDecision)),
          h('td', {}, decisionLabel(r.modernDecision)),
          h('td', {}, statusPill(r.status)),
          h('td', {}, amountCell(r.amountAtRisk))))))));
}

function skippedNotice(skipped) {
  return notice('warning', 'alert',
    h('p', {}, h('strong', {}, `Skipped (invalid): ${skipped.length}`),
      h('span', {}, ' — these rows failed the shared input validation and are excluded from parity and totals.')),
    h('ul', { class: 'batch-skip-list' },
      skipped.map((s) => h('li', {},
        h('code', {}, s.transactionId ? s.transactionId : `row ${s.index + 1}`),
        h('span', {}, ` — ${s.reason}`)))));
}

function downloadCard(batch) {
  const status = h('p', { class: 'download-status', 'aria-live': 'polite' });
  const btn = h('button', { type: 'button', class: 'btn btn-primary' }, icon('download'), h('span', {}, 'Download batch report (JSON)'));
  btn.addEventListener('click', () => {
    const { table } = store.get();
    const report = buildBatchReport({ batch, source: batch.source, tableName: table?.name });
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

function dashboard(batch) {
  return h('div', { class: 'batch-dashboard' },
    kpiRow(batch.totals),
    parityCard(batch.totals),
    resultsCard(batch),
    batch.skipped.length ? skippedNotice(batch.skipped) : null,
    downloadCard(batch));
}
