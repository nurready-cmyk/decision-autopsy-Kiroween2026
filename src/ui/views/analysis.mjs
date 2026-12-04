// Analysis (home): suite metrics, scenario form, verdict, review + JSON audit report.
import { CASES } from '../../cases.mjs';
import { MONEY_FIELDS, InputError, normalizeInput, dollarsToCents } from '../../input.mjs';
import { store, watch } from '../store.mjs';
import { h, fill, nextId } from '../dom.mjs';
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

// A verdict link that jumps to the scenario form and focuses it, so the input stays easy to
// reach even when the verdict is shown above the form on small screens.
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
    'Edit any value to compare both engines instantly — the verdict and money at risk update as you type.'));

  const form = scenarioForm();
  const verdict = h('section', { class: 'card verdict', 'aria-labelledby': 'verdict-title' });
  const review = h('section', { class: 'card review', 'aria-labelledby': 'review-title' });
  // The verdict is the first thing visible: the form + verdict grid comes first, and the demo
  // suite metrics strip sits below it. On narrow screens the verdict is reordered above the form.
  section.append(h('div', { class: 'analysis-grid' }, form.el, h('div', { class: 'analysis-results' }, verdict, review)));
  section.append(metricsBlock());

  watch((s) => [s.tableStatus, s.analysis, s.inputsDirty], (s) => renderVerdict(verdict, s));
  mountReview(review);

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
    const panelId = nextId('metric-explain');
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

// ---------------------------------------------------------------------------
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
    return h('div', { class: 'field' },
      h('label', { class: 'field-label', for: id }, fieldLabel(name), money ? h('span', { class: 'field-unit' }, 'USD') : null),
      control,
      h('p', { class: 'field-hint', id: `${id}-hint` }, HINTS[name]),
      errors[name]);
  };

  const runBtn = h('button', { type: 'submit', class: 'btn btn-primary' }, icon('play'), h('span', {}, 'Run now'));
  const resetBtn = h('button', { type: 'button', class: 'btn btn-secondary' }, icon('reset'), h('span', {}, 'Reset to golden'));

  const el = h('form', { class: 'card scenario', novalidate: true, 'aria-labelledby': 'form-title' },
    h('div', { class: 'card-head' },
      h('h3', { id: 'form-title' }, 'Scenario input'),
      badge),
    h('p', { class: 'card-lede' }, 'Amounts in dollars, stored as exact integer cents. The result updates automatically as you type.'),
    ...FIELDS.map(fieldEl),
    formMessage,
    h('div', { class: 'form-actions' }, runBtn, resetBtn));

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
    fill(badge, icon(golden ? 'info' : 'file', { size: 14 }), golden ? 'Demo data · GOLDEN scenario' : 'Custom scenario');
  }

  // Live recalculation: a short debounce after any edit re-runs the analysis automatically,
  // so the verdict, money-at-risk tile and explanation follow the input with no button press.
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
      // The current input matches the shown analysis, so the verdict is current, not stale —
      // clear any dirty flag left by a transient invalid value that was then restored.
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
      markInputsDirty(true); // invalid input: the shown verdict is now stale
      fill(formMessage, icon('alert', { size: 16 }),
        h('span', {}, `Fix ${found.size === 1 ? 'the highlighted field' : `the ${found.size} highlighted fields`} to run the analysis.`));
      formMessage.className = 'form-message is-error';
      inputs[FIELDS.find((f) => found.has(f))].focus();
      return;
    }
    const { tableStatus } = store.get();
    if (tableStatus !== 'ready') {
      formMessage.className = 'form-message is-error';
      fill(formMessage, icon('alert', { size: 16 }), h('span', {},
        tableStatus === 'loading' ? 'The legacy decision table is still loading. Try again in a moment.'
          : 'The legacy decision table is unavailable, so the comparison cannot run.'));
      return;
    }
    const a = runAnalysis(input);
    formMessage.className = 'form-message is-success';
    fill(formMessage, icon('checkCircle', { size: 16 }), h('span', {}, `Analysis complete at ${formatTime(a.runAt)}.`));
  });

  resetBtn.addEventListener('click', () => {
    setValues(GOLDEN);
    if (store.get().tableStatus === 'ready') {
      const a = runAnalysis(normalizeInput(GOLDEN));
      formMessage.className = 'form-message is-success';
      fill(formMessage, icon('checkCircle', { size: 16 }), h('span', {}, `Golden scenario restored and analysed at ${formatTime(a.runAt)}.`));
    }
  });

  setValues(GOLDEN);
  return { el, setValues };
}

// ---------------------------------------------------------------------------
function renderVerdict(root, s) {
  if (s.tableStatus === 'loading') return fill(root, loadingState('Loading the legacy decision table…'));
  if (s.tableStatus === 'error') return fill(root, tableErrorState(s.tableError));
  if (!s.analysis) {
    return fill(root,
      h('h3', { id: 'verdict-title', class: 'sr-only' }, 'Verdict'),
      emptyState({
        iconName: 'analysis',
        title: 'No analysis yet',
        body: 'The golden demo scenario is loaded in the form. Run the analysis to compare the legacy and the modern engine.',
      }));
  }

  // The engines could not evaluate this input (e.g. an overflowing COMPUTE in a custom table).
  if (s.analysis.error) {
    return fill(root,
      h('div', { class: 'card-head' },
        h('h3', { id: 'verdict-title' }, 'Verdict'),
        h('p', { class: 'card-meta' }, icon('clock', { size: 14 }), `Transaction ${s.analysis.input.transactionId}`)),
      notice('warning', 'alert',
        h('p', {}, h('strong', {}, 'This scenario could not be evaluated. '),
          h('span', {}, s.analysis.error.message)),
        h('p', {}, 'No decision or money-at-risk is shown because the engines did not return a result. '
          + 'Adjust the input or the decision table and try again. The report download is disabled until a valid analysis runs.')));
  }

  const a = s.analysis;
  const { status, differences, explanation } = a.comparison;
  const match = status === 'MATCH';
  const cause = rootCauseSentence(a);
  const id = a.input.transactionId;
  const lede = match
    ? `Both systems would ${decisionPhrase(a.legacy.decision)} for transaction ${id}.${differences.length ? ' They still work differently inside, so other transactions may not match.' : ''}`
    : `For transaction ${id}, the legacy system would ${decisionPhrase(a.legacy.decision)}, but the new system would ${decisionPhrase(a.modern.decision)}. Going live as-is changes this decision.`;

  const engineCell = (label, result, ruleNote) => h('div', { class: 'verdict-cell' },
    h('p', { class: 'eyebrow' }, label),
    h('p', { class: 'verdict-decision' }, decisionLabel(result.decision, { size: 18 })),
    h('p', { class: 'verdict-sub' }, ruleNote));

  return fill(root,
    h('div', { class: 'card-head' },
      h('h3', { id: 'verdict-title' }, 'Verdict'),
      h('p', { class: 'card-meta' }, icon('clock', { size: 14 }), `Transaction ${id} · analysed ${formatTime(a.runAt)}`)),
    s.inputsDirty ? notice('warning', 'alert', h('p', {}, 'The current input is invalid or has changed since this analysis, so this verdict is stale. Fix the highlighted fields to update it — the report download is disabled until a valid analysis runs.')) : null,
    cause ? h('p', { class: 'root-cause' }, icon('analysis', { size: 16 }), h('span', {}, cause)) : null,
    h('div', { class: `verdict-strip ${match ? 'is-match' : 'is-discrepancy'}` },
      engineCell('Legacy engine', a.legacy, `Rule ${a.legacy.trace.matchedRule} · decision table`),
      engineCell('Modern engine', a.modern, `Rule ${a.modern.trace.matchedRule} · rules engine`),
      h('div', { class: 'verdict-cell verdict-status' },
        h('p', { class: 'eyebrow' }, 'Comparison'),
        h('p', { class: 'verdict-status-text' }, icon(match ? 'checkCircle' : 'alert', { size: 18 }),
          h('span', {}, match ? 'MATCH' : 'DISCREPANCY DETECTED')),
        h('p', { class: 'verdict-sub' }, match ? 'Both engines agree' : 'The engines disagree'))),
    riskTile(a),
    h('p', { class: 'verdict-lede' }, lede),
    shareRow(a),
    h('div', { class: `explanation ${match ? '' : 'is-discrepancy'}` },
      h('h4', {}, 'Explanation'),
      h('p', { class: 'explanation-text' }, explanation),
      h('p', { class: 'explanation-note' }, 'Generated by the comparison module from the traces both engines recorded while running. Amounts are shown in dollars.')),
    match && differences.length ? supportingDifferences(a) : null,
    technicalDetails(a),
    h('div', { class: 'verdict-links' },
      editValuesLink(),
      h('a', { class: 'text-link', href: '#/evidence' }, 'Open the evidence', icon('arrowRight', { size: 14 })),
      h('a', { class: 'text-link', href: '#/decision-table' }, `See rule ${a.legacy.trace.matchedRule} in the decision table`, icon('arrowRight', { size: 14 }))),
    h('p', { class: 'sr-only', role: 'status' }, `Analysis complete: ${match ? 'match' : 'discrepancy detected'}.`));
}

// The business headline: how much money a wrong go-live would release. The amounts come
// from the comparison layer (a.risk, computed and tested there); the UI only formats them.
function riskTile(a) {
  const { amountAtRisk, overLimitBy } = a.risk;
  if (amountAtRisk > 0) {
    const shipment = formatDollars(a.input.shipmentValue);
    const limit = formatDollars(a.input.creditLimit);
    // The "over the limit" clause only makes sense when the legacy engine actually saw the
    // account past its limit (overLimitBy > 0). With a custom table a HOLD can come from a
    // different rule, so we omit the clause rather than print a misleading "$0 over".
    const overClause = overLimitBy > 0
      ? ` — it pushes the customer ${formatDollars(overLimitBy)} over their ${limit} limit.`
      : '.';
    // Money at risk: the one "warning light" on the screen. Focal point, amber accent.
    return h('div', { class: 'risk-tile is-risk is-focus' },
      h('p', { class: 'risk-headline' },
        h('span', { class: 'risk-icon', 'aria-hidden': 'true' }, icon('alert', { size: 18 })),
        h('span', {}, `${formatDollars(amountAtRisk)} at risk`)),
      h('p', { class: 'risk-detail' },
        `The new system would release a ${shipment} shipment the old system would hold${overClause}`));
  }
  const match = a.comparison.status === 'MATCH';
  // Both systems agree with nothing at risk: a calm, positive "all clear" state, no animation.
  if (match) {
    return h('div', { class: 'risk-tile is-safe is-allclear' },
      h('p', { class: 'risk-headline' },
        h('span', { class: 'risk-icon', 'aria-hidden': 'true' }, icon('checkCircle', { size: 18 })),
        h('span', {}, 'All clear — both systems agree')),
      h('p', { class: 'risk-detail' }, 'Both systems reach the same decision. $0 at risk.'));
  }
  // The decisions DIFFER, but this divergence does not release a shipment the old system would
  // hold (e.g. legacy SHIP vs modern HOLD, or custom actions). Rather than claim "$0 at risk",
  // state exactly how the two decisions differ.
  return h('div', { class: 'risk-tile is-diff' },
    h('p', { class: 'risk-headline' },
      h('span', { class: 'risk-icon', 'aria-hidden': 'true' }, icon('alert', { size: 18 })),
      h('span', {}, 'Decisions differ')),
    h('p', { class: 'risk-detail' },
      `The systems disagree: the legacy system would ${decisionPhrase(a.legacy.decision)} `
      + `while the modern system would ${decisionPhrase(a.modern.decision)}. This particular divergence `
      + 'does not release a shipment the old system would hold, so no money-at-risk amount applies here.'));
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
// wa.me and mailto carry the full message; t.me takes the URL and text separately. All encoded.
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
function mountReview(root) {
  let current = null; // { input, review, fingerprint }
  // The review follows both the analysed input AND the active table fingerprint, so an
  // approval recorded against one rule set is never shown against a different one.
  watch((s) => [s.tableStatus, s.analysis, s.tableFingerprint], (s) => {
    if (!s.analysis) {
      current = null;
      return fill(root,
        h('h3', { id: 'review-title' }, 'Review'),
        h('p', { class: 'card-lede' }, 'After an analysis runs, record your decision here and download the audit report.'));
    }
    if (current && current.input === s.analysis.input && current.fingerprint === s.tableFingerprint) return;
    current = {
      input: s.analysis.input,
      fingerprint: s.tableFingerprint,
      review: loadReview(s.analysis.input, s.tableFingerprint),
    };
    renderReview(root, current);
  });
  // The report download follows the stale/invalid flag without re-rendering the whole card.
  watch((s) => [s.inputsDirty], (s) => {
    if (current && current.setDownloadEnabled) current.setDownloadEnabled(!s.inputsDirty);
  });
}

const REVIEW_ICONS = { Pending: 'pending', Approved: 'checkCircle', Rejected: 'xCircle' };

function renderReview(root, current) {
  const saveStatus = h('p', { class: 'save-status', 'aria-live': 'polite' });
  const downloadStatus = h('p', { class: 'download-status', 'aria-live': 'polite' });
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

  const downloadBtn = h('button', { type: 'button', class: 'btn btn-primary' }, icon('download'), h('span', {}, 'Download JSON audit report'));
  const downloadHint = h('p', { class: 'field-hint download-disabled-hint', hidden: true },
    icon('alert', { size: 14 }), h('span', {}, 'The input is invalid or changed, so this verdict is stale. Fix it and let a valid analysis run to enable the report.'));
  // Report download is only available for a valid, freshly analysed scenario.
  current.setDownloadEnabled = (enabled) => {
    downloadBtn.disabled = !enabled;
    downloadHint.hidden = enabled;
  };
  downloadBtn.addEventListener('click', () => {
    const { analysis, table, tableSource, tableText, tableFingerprint } = store.get();
    const report = buildAuditReport({
      analysis, review: current.review, tableName: table.name, tableSource, tableText, tableFingerprint,
    });
    const name = reportFileName(report);
    downloadJSON(name, report);
    downloadStatus.className = 'download-status is-success';
    fill(downloadStatus, icon('checkCircle', { size: 14 }), `Downloaded ${name}`);
  });

  fill(root,
    h('div', { class: 'card-head' },
      h('h3', { id: 'review-title' }, 'Review'),
      h('p', { class: 'card-meta' }, `Transaction ${current.input.transactionId}`)),
    h('p', { class: 'card-lede' }, 'Record your sign-off for this exact scenario. It is stored in this browser only and never changes the engine results.'),
    h('fieldset', { class: 'fieldset' }, h('legend', { class: 'field-label' }, 'Review status'), radios),
    h('div', { class: 'field' }, h('label', { class: 'field-label', for: 'review-comment' }, 'Comment'), comment),
    saveStatus,
    h('div', { class: 'form-actions' }, downloadBtn),
    downloadHint,
    h('p', { class: 'field-hint' }, 'The report contains the input, both engine results and traces, the comparison, the explanation, your review, the decision-table source and its SHA-256, and a timestamp.'),
    downloadStatus);
  showSaved(true);
  current.setDownloadEnabled(!store.get().inputsDirty);
}
