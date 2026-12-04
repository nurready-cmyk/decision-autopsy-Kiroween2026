// Analysis (home). Redesigned for a single focal point: a quiet inputs row, then the money at
// risk (hero), the two decisions side by side, one trace-derived equation and a plain cause
// sentence, two actions, and everything else folded into a collapsed "Details" disclosure.
// Engines, numbers and the report format are untouched; this file only arranges and formats
// values the engines/comparison/risk layer already produced. DOM + textContent only (strict CSP).
import { CASES } from '../../cases.mjs';
import { MONEY_FIELDS, InputError, normalizeInput, dollarsToCents } from '../../input.mjs';
import { store, watch } from '../store.mjs';
import { h, fill } from '../dom.mjs';
import { icon } from '../icons.mjs';
import { runAnalysis, markInputsDirty } from '../actions.mjs';
import { rootCauseSentence } from '../root-cause.mjs';
import { REVIEW_STATUSES, loadReview, saveReview, loadLastInput } from '../storage.mjs';
import { buildAuditReport, reportFileName, downloadJSON } from '../report.mjs';
import {
  formatCents, formatDollars, centsToInputText, fieldLabel, formatPercent, formatTime, decisionPhrase, humanizeExpression,
} from '../format.mjs';
import {
  viewHeader, decisionLabel, notice, emptyState, loadingState, tableErrorState, boolChip,
} from '../components.mjs';

const GOLDEN = CASES.find((k) => k.id === 'GOLDEN').input;
const FIELDS = ['transactionId', ...MONEY_FIELDS];
// Live deployment, shared alongside the one-line text summary.
const LIVE_URL = 'https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/';
const HINTS = {
  transactionId: 'Any reference, e.g. an order or shipment number.',
  creditLimit: 'Maximum credit agreed with the customer.',
  outstandingBalance: 'Amount the customer already owes.',
  shipmentValue: 'Value of the shipment waiting for release.',
};

function errorMessage(e) {
  switch (e.code) {
    case 'MISSING':
    case 'BAD_ID':
      return e.field === 'transactionId' ? 'Enter a transaction ID.' : `Enter the ${fieldLabel(e.field).toLowerCase()}.`;
    case 'NON_NUMERIC': return 'Enter an amount in dollars, for example 15000 or 15,000.00.';
    case 'NEGATIVE': return 'The amount cannot be negative.';
    case 'NON_INTEGER': return 'Use at most two decimal places (whole cents).';
    case 'TOO_LARGE': return 'This amount is too large to process safely.';
    default: return e.message;
  }
}

const sameInput = (a, b) => Boolean(a && b) && FIELDS.every((f) => a[f] === b[f]);

// A link that jumps to the inputs row and focuses it, so the input stays easy to reach from the
// Details disclosure.
function editValuesLink() {
  const btn = h('button', { type: 'button', class: 'text-link verdict-edit-link' },
    icon('edit', { size: 14 }), h('span', {}, 'Edit values'));
  btn.addEventListener('click', () => {
    const el = document.getElementById('f-creditLimit') || document.getElementById('f-transactionId');
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.focus({ preventScroll: true });
  });
  return btn;
}

export function mountAnalysis(section) {
  section.append(viewHeader('analysis', 'Analysis',
    'One order runs through both engines. Edit any value and the result updates as you type.'));

  const form = scenarioForm();
  // The verdict card keeps the `.verdict` class because the 60-second tour targets it.
  const verdict = h('section', { class: 'card verdict', 'aria-labelledby': 'verdict-title' });

  // Shared, lightweight handle so the main "Download report" action can read the review that the
  // Review card (inside Details) keeps for the current input + table fingerprint.
  const reviewController = { input: null, fingerprint: null, review: null };

  // One collapsed "Details" disclosure holds everything that is not the headline. It is built
  // once so its stateful children (review, metrics) are never rebuilt; only `detailsDynamic` and
  // the review card re-render from the store.
  const detailsDynamic = h('div', { class: 'details-dynamic' });
  const review = h('section', { class: 'card review', 'aria-labelledby': 'review-title' });
  const metrics = metricsBlock();
  const details = h('details', { class: 'disclosure analysis-details' },
    h('summary', {},
      icon('chevron', { size: 16, className: 'disclosure-chevron' }),
      h('span', {}, 'Details'),
      h('span', { class: 'analysis-details-hint' }, 'explanation, rules, timestamps, review, share, demo suite')),
    h('div', { class: 'disclosure-body' }, detailsDynamic, review, metrics));

  section.append(form.el, verdict, details);

  watch((s) => [s.tableStatus, s.analysis, s.inputsDirty, s.tableSource], (s) => renderVerdict(verdict, s, reviewController));
  watch((s) => [s.tableStatus, s.analysis, s.inputsDirty], (s) => renderDetailsDynamic(detailsDynamic, s));
  mountReview(review, reviewController);

  // Once the engines are ready, show a live result immediately: restore the last analysed
  // scenario if one is saved, otherwise analyse the golden scenario already in the form.
  // Results are always recomputed from the input, never stored.
  let restored = false;
  watch((s) => [s.tableStatus], (s) => {
    if (s.tableStatus !== 'ready' || restored) return;
    restored = true;
    const last = loadLastInput();
    if (last) {
      try {
        const input = normalizeInput(last);
        form.setValues(input);
        runAnalysis(input);
        return;
      } catch {
        /* ignore a corrupt saved input; fall back to the golden scenario */
      }
    }
    runAnalysis(normalizeInput(GOLDEN));
  });
}

// ---------------------------------------------------------------------------
// Inputs: one compact, visually quiet row. Same engine-driven behaviour as before (debounced
// live recalculation, inline validation, reset to golden); only the layout is condensed.
function scenarioForm() {
  const inputs = {};
  const errors = {};
  const touched = new Set();
  const badge = h('span', { class: 'badge' });
  const formMessage = h('p', { class: 'form-message', 'aria-live': 'polite' });

  const fieldEl = (name) => {
    const id = `f-${name}`;
    const money = name !== 'transactionId';
    errors[name] = h('p', { class: 'field-error', id: `${id}-error`, hidden: true });
    inputs[name] = h('input', {
      id,
      name,
      class: 'input',
      type: 'text',
      autocomplete: 'off',
      spellcheck: 'false',
      inputmode: money ? 'decimal' : null,
      'aria-describedby': `${id}-hint ${id}-error`,
    });
    const control = money
      ? h('div', { class: 'input-group' }, h('span', { class: 'input-prefix', 'aria-hidden': 'true' }, '$'), inputs[name])
      : inputs[name];
    return h('div', { class: `srow-field srow-field-${name}` },
      h('label', { class: 'srow-label', for: id }, fieldLabel(name)),
      control,
      // Kept for screen readers (referenced by aria-describedby) but hidden to keep the row quiet.
      h('p', { class: 'field-hint sr-only', id: `${id}-hint` }, HINTS[name]),
      errors[name]);
  };

  const resetBtn = h('button', { type: 'button', class: 'btn btn-secondary srow-reset' }, icon('reset', { size: 14 }), h('span', {}, 'Reset'));

  const el = h('form', { class: 'scenario-row', novalidate: true, 'aria-label': 'Scenario input' },
    h('div', { class: 'srow-fields' }, ...FIELDS.map(fieldEl)),
    h('div', { class: 'srow-foot' }, badge, resetBtn),
    formMessage);

  // Parse with the shared input module: dollarsToCents per amount, normalizeInput for the whole record.
  function read() {
    const found = new Map();
    const candidate = { transactionId: inputs.transactionId.value.trim() };
    for (const f of MONEY_FIELDS) {
      try {
        candidate[f] = dollarsToCents(inputs[f].value, f);
      } catch (e) {
        if (!(e instanceof InputError)) throw e;
        found.set(f, e);
      }
    }
    let input = null;
    try {
      input = normalizeInput(candidate);
    } catch (e) {
      if (!(e instanceof InputError)) throw e;
      if (e.field && !found.has(e.field)) found.set(e.field, e);
    }
    return { input: found.size ? null : input, errors: found };
  }

  function showError(name, err) {
    const box = errors[name];
    inputs[name].setAttribute('aria-invalid', err ? 'true' : 'false');
    box.hidden = !err;
    fill(box, err ? [icon('alert', { size: 14 }), h('span', {}, errorMessage(err))] : []);
  }

  function refreshBadge() {
    const { input } = read();
    const golden = sameInput(input, GOLDEN);
    badge.className = `badge ${golden ? 'badge-demo' : 'badge-neutral'}`;
    fill(badge, icon(golden ? 'info' : 'file', { size: 14 }), golden ? 'Demo · GOLDEN scenario' : 'Custom scenario');
  }

  // Live recalculation: a short debounce after any edit re-runs the analysis automatically.
  // Invalid input shows the inline field messages and never runs (and never crashes).
  const DEBOUNCE_MS = 250;
  let liveTimer = null;
  const liveMessage = (cls, iconName, text) => {
    formMessage.className = `form-message ${cls}`;
    fill(formMessage, icon(iconName, { size: 16 }), h('span', {}, text));
  };
  function liveRun() {
    const { input, errors: found } = read();
    if (!input) {
      for (const f of FIELDS) {
        if (found.has(f)) { touched.add(f); showError(f, found.get(f)); }
      }
      markInputsDirty(true); // invalid input: the shown verdict is now stale
      liveMessage('is-error', 'alert',
        `Enter valid values to update the result — fix the ${found.size === 1 ? 'highlighted field' : `${found.size} highlighted fields`}.`);
      return;
    }
    for (const f of FIELDS) showError(f, null);
    const { tableStatus, analysis } = store.get();
    if (tableStatus !== 'ready') {
      liveMessage('is-error', 'clock',
        tableStatus === 'loading' ? 'The legacy decision table is still loading…' : 'The legacy decision table is unavailable.');
      return;
    }
    if (analysis && !analysis.error && sameInput(input, analysis.input)) {
      // The current input matches the shown analysis, so the verdict is current, not stale.
      markInputsDirty(false);
      formMessage.className = 'form-message';
      fill(formMessage);
      return;
    }
    const a = runAnalysis(input);
    liveMessage('is-success', 'checkCircle', `Updated automatically at ${formatTime(a.runAt)}.`);
  }
  const scheduleLive = () => {
    if (liveTimer) clearTimeout(liveTimer);
    liveTimer = setTimeout(liveRun, DEBOUNCE_MS);
  };

  function setValues(input) {
    inputs.transactionId.value = input.transactionId;
    for (const f of MONEY_FIELDS) inputs[f].value = centsToInputText(input[f]);
    for (const f of FIELDS) showError(f, null);
    touched.clear();
    fill(formMessage);
    refreshBadge();
  }

  for (const name of FIELDS) {
    inputs[name].addEventListener('input', () => {
      if (touched.has(name)) showError(name, read().errors.get(name));
      refreshBadge();
      scheduleLive();
    });
    inputs[name].addEventListener('blur', () => {
      if (inputs[name].value.trim() === '' && !touched.has(name)) return;
      touched.add(name);
      showError(name, read().errors.get(name));
    });
  }

  el.addEventListener('submit', (e) => {
    e.preventDefault();
    const { input, errors: found } = read();
    for (const f of FIELDS) {
      touched.add(f);
      showError(f, found.get(f));
    }
    if (!input) {
      markInputsDirty(true);
      liveMessage('is-error', 'alert', `Fix ${found.size === 1 ? 'the highlighted field' : `the ${found.size} highlighted fields`} to run the analysis.`);
      inputs[FIELDS.find((f) => found.has(f))].focus();
      return;
    }
    const { tableStatus } = store.get();
    if (tableStatus !== 'ready') {
      liveMessage('is-error', 'alert',
        tableStatus === 'loading' ? 'The legacy decision table is still loading. Try again in a moment.'
          : 'The legacy decision table is unavailable, so the comparison cannot run.');
      return;
    }
    const a = runAnalysis(input);
    liveMessage('is-success', 'checkCircle', `Analysis complete at ${formatTime(a.runAt)}.`);
  });

  resetBtn.addEventListener('click', () => {
    setValues(GOLDEN);
    if (store.get().tableStatus === 'ready') {
      const a = runAnalysis(normalizeInput(GOLDEN));
      liveMessage('is-success', 'checkCircle', `Golden scenario restored and analysed at ${formatTime(a.runAt)}.`);
    }
  });

  setValues(GOLDEN);
  return { el, setValues };
}

// ---------------------------------------------------------------------------
// Verdict: hero (money at risk), the two decisions, the equation + cause, and the two actions.
const riskState = (a) => {
  if (a.comparison.status === 'MATCH') return 'match';
  return a.risk.amountAtRisk > 0 ? 'risk' : 'diff';
};

function heroBlock(a, state) {
  if (state === 'risk') {
    // The one warning light on the screen: the money a wrong go-live would release, as the
    // largest text on the page. Amount comes from the tested risk layer (a.risk.amountAtRisk).
    return h('div', { class: 'hero is-risk' },
      h('p', { class: 'hero-amount' }, formatDollars(a.risk.amountAtRisk)),
      h('p', { class: 'hero-sub' }, 'would be shipped by mistake'));
  }
  return h('div', { class: 'hero is-calm' },
    h('p', { class: 'hero-amount is-text' },
      icon(state === 'match' ? 'checkCircle' : 'info', { size: 26 }),
      h('span', {}, 'No money at risk')),
    h('p', { class: 'hero-sub' }, state === 'match'
      ? 'Both systems reach the same decision.'
      : 'The decisions differ, but nothing would be wrongly shipped.'));
}

function decisionCards(a, state) {
  const match = state === 'match';
  const mark = h('div', { class: 'dcard-mark', 'aria-hidden': 'true' },
    match ? h('span', { class: 'dcard-eq' }, '=') : icon('notEqual', { size: 24 }));
  const srMark = h('span', { class: 'sr-only' }, match ? 'equals' : 'does not equal');
  const card = (label, decision, accent) => h('div', { class: `dcard ${accent ? 'is-risk' : ''}` },
    h('p', { class: 'dcard-label' }, label),
    h('p', { class: 'dcard-decision' }, decisionLabel(decision, { size: 20 })));
  return h('div', { class: 'decision-cards' },
    card('Old system', a.legacy.decision, false),
    mark, srMark,
    card('New system', a.modern.decision, state === 'risk'));
}

// One visual equation, built ONLY from the recorded traces. It is returned only when the traces
// actually show the pattern it would draw: a computed value (e.g. exposure) that differs because
// the modern engine never read one of its two operands, with arithmetic consistent across both
// traces. Otherwise null — no equation is drawn and no cause is claimed that the traces do not show.
function buildEquation(a) {
  if (!a || a.error || a.comparison.status !== 'DISCREPANCY') return null;
  const diffs = a.comparison.differences ?? [];
  const computedDiff = diffs.find((d) => d.kind === 'computed-value');
  const unread = diffs.find((d) => d.kind === 'field-read' && d.legacy === 'read' && d.modern === 'not read');
  if (!computedDiff || !unread) return null;
  const legacyC = a.legacy.trace.computed.find((c) => c.name === computedDiff.subject);
  const modernC = a.modern.trace.computed.find((c) => c.name === computedDiff.subject);
  if (!legacyC || !modernC) return null;
  const operands = Object.entries(legacyC.operands);
  if (operands.length !== 2) return null;
  const missingEntry = operands.find(([k]) => k === unread.subject);
  const keptEntry = operands.find(([k]) => k !== unread.subject);
  if (!missingEntry || !keptEntry) return null;
  const missingValue = missingEntry[1];
  const keptValue = keptEntry[1];
  if (!Number.isSafeInteger(missingValue) || !Number.isSafeInteger(keptValue)) return null;
  // The equation must be literally true per the traces: the two operands sum to the legacy total,
  // the modern engine used only the operand it read, and the gap is exactly the un-read amount.
  if (keptValue + missingValue !== legacyC.result) return null;
  if (modernC.result !== keptValue) return null;
  if (legacyC.result - modernC.result !== missingValue) return null;
  return {
    computedLabel: fieldLabel(legacyC.name),
    terms: operands.map(([k, v]) => ({ label: fieldLabel(k), value: v })),
    legacyTotal: legacyC.result,
    modernTotal: modernC.result,
    missing: { label: fieldLabel(unread.subject), value: missingValue },
    limit: a.input.creditLimit,
  };
}

const eqTerm = (value, caption) => h('span', { class: 'eq-term' },
  h('span', { class: 'eq-num' }, formatDollars(value)),
  caption ? h('span', { class: 'eq-cap' }, caption) : null);

// Over / at / within the limit — read straight off the trace totals, never a claimed decision.
function limitRel(total, limit) {
  if (total > limit) return `over the ${formatDollars(limit)} limit`;
  if (total === limit) return `at the ${formatDollars(limit)} limit`;
  return `within the ${formatDollars(limit)} limit`;
}

function equationBlock(eq) {
  const [t1, t2] = eq.terms;
  return h('div', { class: 'equation', role: 'group', 'aria-label': 'How the two systems reached different totals' },
    h('div', { class: 'eq-row' },
      h('span', { class: 'eq-side' }, 'Old'),
      eqTerm(t1.value, t1.label),
      h('span', { class: 'eq-op' }, '+'),
      eqTerm(t2.value, t2.label),
      h('span', { class: 'eq-op' }, '='),
      eqTerm(eq.legacyTotal, eq.computedLabel),
      h('span', { class: 'eq-rel' }, limitRel(eq.legacyTotal, eq.limit))),
    h('div', { class: 'eq-row eq-row-new' },
      h('span', { class: 'eq-side' }, 'New'),
      eqTerm(eq.modernTotal, eq.computedLabel),
      h('span', { class: 'eq-missing' }, h('span', { class: 'eq-num' }, formatDollars(eq.missing.value)), h('span', { class: 'eq-cap' }, 'missing')),
      h('span', { class: 'eq-rel' }, limitRel(eq.modernTotal, eq.limit))));
}

function downloadReport(reviewController, statusEl) {
  const { analysis, table, tableSource, tableText, tableFingerprint } = store.get();
  if (!analysis || analysis.error || !table) return;
  const matches = reviewController
    && reviewController.input === analysis.input && reviewController.fingerprint === tableFingerprint;
  const review = matches && reviewController.review
    ? reviewController.review
    : loadReview(analysis.input, tableFingerprint);
  const report = buildAuditReport({
    analysis, review, tableName: table.name, tableSource, tableText, tableFingerprint,
  });
  const name = reportFileName(report);
  downloadJSON(name, report);
  if (statusEl) {
    statusEl.className = 'download-status is-success';
    fill(statusEl, icon('checkCircle', { size: 14 }), `Downloaded ${name}`);
  }
}

function actionsRow(reviewController, stale) {
  const status = h('p', { class: 'download-status', 'aria-live': 'polite' });
  const hint = h('p', { class: 'field-hint download-disabled-hint' },
    icon('alert', { size: 14 }),
    h('span', {}, 'The input is invalid or changed, so the result is outdated. Let a valid analysis run to enable the report.'));
  hint.hidden = !stale;
  const dl = h('button', { type: 'button', class: 'btn btn-secondary' }, icon('download'), h('span', {}, 'Download report'));
  dl.disabled = stale;
  dl.addEventListener('click', () => downloadReport(reviewController, status));
  return h('div', { class: 'verdict-actions-wrap' },
    h('div', { class: 'verdict-actions' },
      h('a', { class: 'btn btn-primary', href: '#/evidence' }, h('span', {}, 'See evidence'), icon('arrowRight', { size: 15 })),
      dl),
    status, hint);
}

function renderVerdict(root, s, reviewController) {
  if (s.tableStatus === 'loading') {
    return fill(root, h('h3', { id: 'verdict-title', class: 'sr-only' }, 'Verdict'), loadingState('Loading the legacy decision table…'));
  }
  if (s.tableStatus === 'error') {
    return fill(root, h('h3', { id: 'verdict-title', class: 'sr-only' }, 'Verdict'), tableErrorState(s.tableError));
  }
  if (!s.analysis) {
    return fill(root, h('h3', { id: 'verdict-title', class: 'sr-only' }, 'Verdict'),
      emptyState({
        iconName: 'analysis',
        title: 'No analysis yet',
        body: 'The golden demo scenario is loaded above. Edit any value to compare the legacy and the modern engine.',
      }));
  }
  const a = s.analysis;
  if (a.error) {
    // The engines could not evaluate this input (e.g. an overflowing COMPUTE in a custom table).
    return fill(root,
      h('h3', { id: 'verdict-title', class: 'sr-only' }, 'Verdict'),
      notice('warning', 'alert',
        h('p', {}, h('strong', {}, 'This scenario could not be evaluated. '), h('span', {}, a.error.message)),
        h('p', {}, 'No decision or money at risk is shown because the engines did not return a result. '
          + 'Adjust the input or the decision table and try again. The report download is disabled until a valid analysis runs.')));
  }

  const state = riskState(a);
  const stale = s.inputsDirty;
  const eq = buildEquation(a);
  const cause = rootCauseSentence(a);

  return fill(root,
    h('h3', { id: 'verdict-title', class: 'sr-only' }, 'Verdict'),
    stale
      ? notice('warning', 'alert', h('p', {}, 'The input is invalid or has changed since this analysis, so the result below is outdated. '
        + 'Fix the highlighted fields to update it — the report download is disabled until a valid analysis runs.'))
      : null,
    h('div', { class: `verdict-body is-${state} ${stale ? 'is-stale' : ''}` },
      heroBlock(a, state),
      decisionCards(a, state),
      eq ? equationBlock(eq) : null,
      cause ? h('p', { class: 'cause' }, cause) : null,
      s.tableSource === 'custom'
        ? h('p', { class: 'verdict-note' }, icon('info', { size: 13 }), h('span', {}, 'Values come from the custom decision table you applied.'))
        : null),
    actionsRow(reviewController, stale),
    h('p', { class: 'sr-only', role: 'status' },
      state === 'match' ? 'Analysis complete: both systems agree, no money at risk.'
        : state === 'risk' ? `Analysis complete: discrepancy, ${formatDollars(a.risk.amountAtRisk)} at risk.`
          : 'Analysis complete: the decisions differ, no money at risk.'));
}

// ---------------------------------------------------------------------------
// Details (collapsed): the long explanation, rule names, timestamps, supporting/technical
// differences and the share row. The Review card and the demo suite metrics live in the same
// disclosure but are mounted once (below), so they are not rebuilt here.
function renderDetailsDynamic(root, s) {
  const a = s.analysis;
  if (s.tableStatus !== 'ready' || !a || a.error) {
    return fill(root, h('p', { class: 'card-lede' }, 'The full breakdown appears here once a valid analysis has run.'));
  }
  const { status, differences, explanation } = a.comparison;
  const match = status === 'MATCH';
  const id = a.input.transactionId;
  const lede = match
    ? `Both systems would ${decisionPhrase(a.legacy.decision)} for transaction ${id}.${differences.length ? ' They still work differently inside, so other transactions may not match.' : ''}`
    : `For transaction ${id}, the legacy system would ${decisionPhrase(a.legacy.decision)}, but the new system would ${decisionPhrase(a.modern.decision)}. Going live as-is changes this decision.`;

  return fill(root,
    h('p', { class: 'card-meta details-meta' }, icon('clock', { size: 14 }),
      `Transaction ${id} · analysed ${formatTime(a.runAt)} · legacy rule ${a.legacy.trace.matchedRule} · modern rule ${a.modern.trace.matchedRule}`),
    h('div', { class: `explanation ${match ? '' : 'is-discrepancy'}` },
      h('h4', {}, 'Explanation'),
      h('p', { class: 'explanation-text' }, explanation),
      h('p', { class: 'explanation-note' }, 'Generated by the comparison module from the traces both engines recorded while running. Amounts are shown in dollars.')),
    h('p', { class: 'verdict-lede' }, lede),
    match && differences.length ? supportingDifferences(a) : null,
    technicalDetails(a),
    shareRow(a),
    h('div', { class: 'verdict-links' },
      editValuesLink(),
      h('a', { class: 'text-link', href: '#/evidence' }, 'Open the evidence', icon('arrowRight', { size: 14 })),
      h('a', { class: 'text-link', href: '#/decision-table' }, `See rule ${a.legacy.trace.matchedRule} in the decision table`, icon('arrowRight', { size: 14 }))));
}

// ---------------------------------------------------------------------------
function metricsBlock() {
  const meta = h('p', { class: 'block-meta' });
  const cards = h('div', { class: 'metrics' });
  const block = h('section', { class: 'metrics-block', 'aria-labelledby': 'metrics-title' },
    h('div', { class: 'block-head' },
      h('div', {},
        h('h3', { id: 'metrics-title' }, 'Demo test suite results'),
        meta),
      h('a', { class: 'text-link', href: '#/test-lab' }, 'Open Test Lab', icon('arrowRight', { size: 14 }))),
    cards);

  // Static (non-interactive) card used while the suite is loading or unavailable.
  const staticCard = (iconName, label, value, sub) => h('div', { class: 'metric is-static' },
    h('p', { class: 'metric-label' }, icon(iconName, { size: 15 }), h('span', {}, label)),
    h('p', { class: 'metric-value' }, value),
    h('p', { class: 'metric-sub' }, sub));

  // Clickable + keyboard-focusable disclosure: activating a card reveals a one-line,
  // plain-language explanation of its number. Text is set via textContent (strict CSP).
  const card = (iconName, label, value, explainText, tone) => {
    const panelId = `metric-explain-${label.toLowerCase().replace(/\s+/g, '-')}`;
    const explain = h('p', { class: 'metric-explain', id: panelId, hidden: true, role: 'region' }, explainText);
    const btn = h('button', {
      type: 'button', class: `metric ${tone ?? ''}`, 'aria-expanded': 'false', 'aria-controls': panelId,
    },
    h('span', { class: 'metric-label' }, icon(iconName, { size: 15 }), h('span', {}, label)),
    h('span', { class: 'metric-value' }, value),
    h('span', { class: 'metric-hint' }, icon('info', { size: 13 }), h('span', {}, 'What is this?')));
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      explain.hidden = open;
    });
    return h('div', { class: 'metric-wrap' }, btn, explain);
  };

  watch((s) => [s.tableStatus, s.suite], (s) => {
    if (s.tableStatus === 'error') {
      fill(meta, 'The suite could not run: the legacy decision table did not load.');
      fill(cards, ...['Scenarios executed', 'Matching', 'Discrepancies', 'Parity rate'].map((l) => staticCard('info', l, '—', 'Not available')));
      return;
    }
    if (!s.suite) {
      fill(meta, 'Running the demo scenarios with the real engines…');
      fill(cards, ...['Scenarios executed', 'Matching', 'Discrepancies', 'Parity rate'].map((l) => staticCard('clock', l, '—', 'Running…')));
      return;
    }
    const t = s.suite.totals;
    fill(meta, `${t.executed} scenarios run with the real engines at ${formatTime(s.suite.runAt)}. Tap a card to see what each number means.`);
    fill(cards,
      card('lab', 'Scenarios', String(t.executed), `${t.executed} = orders we ran through both systems`),
      card('checkCircle', 'Matching', String(t.match), `${t.match} = both systems agreed`, 'is-match'),
      card('alert', 'Discrepancies', String(t.discrepancy), `${t.discrepancy} = the systems disagreed`, t.discrepancy ? 'is-discrepancy' : ''),
      card('analysis', 'Parity rate', formatPercent(t.parityRate), `${formatPercent(t.parityRate)} = how often they agreed`));
  });
  return block;
}

// One-line, plain summary of the result for sharing (never the JSON file). Money is shown
// in dollars; the amounts come from the comparison/risk layer, the UI only formats them.
function shareSummary(a) {
  const id = a.input.transactionId;
  const status = a.comparison.status;
  const risk = a.risk.amountAtRisk > 0 ? `${formatDollars(a.risk.amountAtRisk)} at risk` : 'nothing at risk';
  return `Decision Autopsy — transaction ${id}: legacy ${a.legacy.decision} vs modern ${a.modern.decision} (${status}), ${risk}.`;
}

// "Share result" row: WhatsApp / Telegram / Email, each pre-filled with the summary + live URL.
function shareRow(a) {
  const summary = shareSummary(a);
  const message = `${summary} ${LIVE_URL}`;
  const subject = `Decision Autopsy result — transaction ${a.input.transactionId} (${a.comparison.status})`;
  const targets = [
    ['whatsapp', 'WhatsApp', `https://wa.me/?text=${encodeURIComponent(message)}`],
    ['telegram', 'Telegram', `https://t.me/share/url?url=${encodeURIComponent(LIVE_URL)}&text=${encodeURIComponent(summary)}`],
    ['mail', 'Email', `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`],
  ];
  return h('div', { class: 'share-row' },
    h('p', { class: 'share-label' }, 'Share result'),
    h('div', { class: 'share-actions' },
      targets.map(([iconName, text, href]) => h('a', {
        class: 'btn btn-secondary share-btn', href, target: '_blank', rel: 'noopener noreferrer',
      }, icon(iconName, { size: 16 }), h('span', {}, text)))),
    h('p', { class: 'share-note' }, 'Sharing sends a short text summary and the live link, not the JSON file.'));
}

function conditionText(a, id) {
  const c = a.legacy.trace.conditions.find((x) => x.id === id) ?? a.modern.trace.conditions.find((x) => x.id === id);
  return c ? humanizeExpression(c.expression) : id;
}

// One business-readable row per comparison difference (never recomputed, only formatted).
export function describeDifference(d, a) {
  const money = (v) => (typeof v === 'number' ? formatCents(v) : v);
  switch (d.kind) {
    case 'decision': return { what: 'Decision', legacy: d.legacy, modern: d.modern };
    case 'field-read': return { what: `${fieldLabel(d.subject)} (input field)`, legacy: d.legacy, modern: d.modern };
    case 'computed-value': return { what: `${fieldLabel(d.subject)} (calculated)`, legacy: money(d.legacy), modern: money(d.modern) };
    case 'computed-presence': return { what: `${fieldLabel(d.subject)} (calculated)`, legacy: d.legacy, modern: d.modern };
    case 'condition-outcome': return { what: `${d.subject}: ${conditionText(a, d.subject)}`, legacy: String(d.legacy).toUpperCase(), modern: String(d.modern).toUpperCase() };
    case 'condition-presence': return { what: `${d.subject}: ${conditionText(a, d.subject)}`, legacy: d.legacy, modern: d.modern };
    default: return { what: d.subject, legacy: String(d.legacy), modern: String(d.modern) };
  }
}

function supportingDifferences(a) {
  return h('div', { class: 'supporting' },
    h('h4', {}, icon('info', { size: 16 }), h('span', {}, 'Supporting differences')),
    h('p', { class: 'supporting-lede' }, 'These differences did not change the decision for this transaction. They show where the engines work differently.'),
    h('table', { class: 'mini-table' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'What differs'), h('th', { scope: 'col' }, 'Legacy'), h('th', { scope: 'col' }, 'Modern'))),
      h('tbody', {}, a.comparison.differences.map((d) => {
        const r = describeDifference(d, a);
        return h('tr', {}, h('th', { scope: 'row' }, r.what), h('td', {}, r.legacy), h('td', {}, r.modern));
      }))));
}

function technicalDetails(a) {
  const { differences } = a.comparison;
  const raw = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
  return h('details', { class: 'disclosure' },
    h('summary', {}, icon('chevron', { size: 16, className: 'disclosure-chevron' }), h('span', {}, 'Technical explanation')),
    h('div', { class: 'disclosure-body' },
      h('dl', { class: 'kv' },
        h('dt', {}, 'Status'), h('dd', {}, h('code', {}, a.comparison.status)),
        h('dt', {}, 'Matched rule'), h('dd', {}, h('code', {}, `legacy ${a.legacy.trace.matchedRule}`), ' · ', h('code', {}, `modern ${a.modern.trace.matchedRule}`)),
        h('dt', {}, 'Input (cents)'), h('dd', {}, h('code', {}, JSON.stringify(a.input))),
        h('dt', {}, 'Conditions'), h('dd', {},
          ...a.legacy.trace.conditions.map((c) => h('span', { class: 'kv-item' }, h('code', {}, `legacy ${c.id}: ${c.expression}`), ' ', boolChip(c.result))),
          ...a.modern.trace.conditions.map((c) => h('span', { class: 'kv-item' }, h('code', {}, `modern ${c.id}: ${c.expression}`), ' ', boolChip(c.result))))),
      differences.length
        ? h('table', { class: 'mini-table mono' },
          h('caption', {}, `${differences.length} differences found in the traces (category: ${differences[0].category})`),
          h('thead', {}, h('tr', {}, ...['kind', 'subject', 'legacy', 'modern', 'expressions'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', {}, differences.map((d) => h('tr', {},
            h('td', {}, d.kind), h('td', {}, d.subject), h('td', {}, raw(d.legacy)), h('td', {}, raw(d.modern)),
            h('td', {}, d.legacyExpression ? `${d.legacyExpression} | ${d.modernExpression}` : '—')))))
        : h('p', {}, 'The traces show no differences.')));
}

// ---------------------------------------------------------------------------
function mountReview(root, reviewController) {
  let current = null; // { input, review, fingerprint }
  // The review follows both the analysed input AND the active table fingerprint, so an
  // approval recorded against one rule set is never shown against a different one.
  watch((s) => [s.tableStatus, s.analysis, s.tableFingerprint], (s) => {
    if (!s.analysis || s.analysis.error) {
      current = null;
      reviewController.input = null;
      reviewController.fingerprint = null;
      reviewController.review = null;
      return fill(root,
        h('h3', { id: 'review-title' }, 'Review'),
        h('p', { class: 'card-lede' }, 'After a valid analysis runs, record your decision here. It is saved in this browser and included in the downloaded report.'));
    }
    if (current && current.input === s.analysis.input && current.fingerprint === s.tableFingerprint) return;
    current = {
      input: s.analysis.input,
      fingerprint: s.tableFingerprint,
      review: loadReview(s.analysis.input, s.tableFingerprint),
    };
    reviewController.input = current.input;
    reviewController.fingerprint = current.fingerprint;
    reviewController.review = current.review;
    renderReview(root, current, reviewController);
  });
}

const REVIEW_ICONS = { Pending: 'pending', Approved: 'checkCircle', Rejected: 'xCircle' };

function renderReview(root, current, reviewController) {
  const saveStatus = h('p', { class: 'save-status', 'aria-live': 'polite' });
  const showSaved = (ok) => {
    const r = current.review;
    if (!ok) {
      saveStatus.className = 'save-status is-warning';
      return fill(saveStatus, icon('alert', { size: 14 }), 'Could not save in this browser (storage unavailable). The review is still included in the download.');
    }
    saveStatus.className = 'save-status';
    return fill(saveStatus, icon(r.updatedAt ? 'checkCircle' : 'info', { size: 14 }),
      r.updatedAt ? `Saved in this browser at ${formatTime(r.updatedAt)}` : 'Not reviewed yet');
  };
  const update = (patch) => {
    current.review = Object.freeze({ ...current.review, ...patch, updatedAt: new Date().toISOString() });
    reviewController.review = current.review;
    showSaved(saveReview(current.input, current.review, current.fingerprint));
  };

  const radios = h('div', { class: 'segmented review-status' },
    REVIEW_STATUSES.map((st) => h('label', { class: `segment segment-${st.toLowerCase()}` },
      h('input', { type: 'radio', name: 'review-status', value: st, checked: current.review.status === st, onChange: () => update({ status: st }) }),
      h('span', { class: 'segment-face' }, icon(REVIEW_ICONS[st], { size: 16 }), h('span', {}, st)))));
  const comment = h('textarea', {
    id: 'review-comment', class: 'input textarea', rows: '3', maxlength: '2000',
    placeholder: 'For example: modern engine ignores the new shipment value; block go-live until fixed.',
  });
  comment.value = current.review.comment;
  comment.addEventListener('input', () => update({ comment: comment.value }));

  fill(root,
    h('div', { class: 'card-head' },
      h('h3', { id: 'review-title' }, 'Review'),
      h('p', { class: 'card-meta' }, `Transaction ${current.input.transactionId}`)),
    h('p', { class: 'card-lede' }, 'Record your sign-off for this exact scenario. It is stored in this browser only and never changes the engine results. Use "Download report" above to save the full JSON audit report, which includes this review.'),
    h('fieldset', { class: 'fieldset' }, h('legend', { class: 'field-label' }, 'Review status'), radios),
    h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'review-comment' }, 'Comment'), comment),
    saveStatus,
    h('p', { class: 'field-hint' }, 'The report contains the input, both engine results and traces, the comparison, the explanation, your review, the decision-table source and its SHA-256, and a timestamp.'));
  showSaved(true);
}
