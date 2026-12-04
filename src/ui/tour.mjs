// A short guided tour across the five views. It navigates by hash (reusing the router) and
// shows one or two sentences per step in a fixed bottom panel that never covers the view it
// describes. It never changes the active table and never overwrites text in the Batch box; for
// the Batch step it asks the Batch view (via a CustomEvent) to run the sample only if the box is
// empty. Built with DOM APIs and textContent only (strict CSP).
import { store } from './store.mjs';
import { h, fill } from './dom.mjs';
import { icon } from './icons.mjs';
import { isSampleBatchText } from '../sample-batch.mjs';

const STEPS = [
  { route: 'analysis', title: 'Analysis', target: '.verdict',
    body: 'Start here. One order runs through both engines; the verdict shows each decision, the money at risk and a one-line root cause. Edit any amount and it updates as you type.' },
  { route: 'batch-check', title: 'Batch Check', run: true, target: '.batch-dashboard',
    body: 'Run many orders at once to see how many decisions would change and how much money that puts at risk.' },
  { route: 'decision-table', title: 'Decision Table', target: '.sheet-figure',
    body: 'The legacy rules are read from a file and executed, with the matched rule highlighted. "Table health" checks the rules for gaps, overlaps and dead conditions.' },
  { route: 'evidence', title: 'Evidence', target: '.evidence-results',
    body: 'Exactly what each engine read, calculated and decided, side by side — recorded while it ran, never reconstructed.' },
  { route: 'test-lab', title: 'Test Lab', target: '#sweep-title',
    body: 'Every scenario through the real engines, a boundary sweep around the limit, and a tool to verify a downloaded report by re-running it.' },
];

export function mountTour() {
  const trigger = document.getElementById('tour-btn');
  if (!trigger) return;
  let index = 0;

  const stepLabel = h('p', { class: 'tour-step' });
  const title = h('h3', { class: 'tour-title', id: 'tour-title' });
  const bodyP = h('p', { class: 'tour-body' });
  const customNote = h('p', { class: 'tour-note', hidden: true });
  const backBtn = h('button', { type: 'button', class: 'btn btn-secondary' }, h('span', {}, 'Back'));
  const nextBtn = h('button', { type: 'button', class: 'btn btn-primary' });
  const closeBtn = h('button', { type: 'button', class: 'btn btn-secondary tour-close', 'aria-label': 'Close tour' }, icon('x', { size: 16 }), h('span', {}, 'Close'));
  const panel = h('div', { class: 'tour-panel', tabindex: '-1' },
    h('div', { class: 'tour-head' }, stepLabel, closeBtn),
    title, bodyP, customNote,
    h('div', { class: 'tour-actions' }, backBtn, nextBtn));
  const overlay = h('div', { class: 'tour', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'tour-title', hidden: true }, panel);
  document.body.append(overlay);

  const setNextLabel = () => {
    const last = index === STEPS.length - 1;
    fill(nextBtn, h('span', {}, last ? 'Finish' : 'Next'), last ? icon('checkCircle', { size: 15 }) : icon('arrowRight', { size: 14 }));
  };

  function scrollToTarget(step) {
    const el = (step.target && document.querySelector(step.target)) || document.getElementById(`h-${step.route}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function render() {
    const step = STEPS[index];
    if (location.hash !== `#/${step.route}`) location.hash = `#/${step.route}`;
    stepLabel.textContent = `Step ${index + 1} of ${STEPS.length}`;
    title.textContent = step.title;
    let body = step.body;
    if (step.run) {
      // Decide what will run BEFORE dispatching: the Batch view runs the sample when the box is
      // empty OR already holds the sample (e.g. a previous tour run left it there); otherwise it
      // runs the user's own text. Match the sentence to that.
      const ta = document.getElementById('batch-input');
      body += isSampleBatchText(ta ? ta.value : '')
        ? ' The sample batch has been run for you.'
        : ' Your own pasted orders have been run (your text was kept).';
      window.dispatchEvent(new CustomEvent('tour:run-batch'));
    }
    bodyP.textContent = body;
    const custom = store.get().tableSource === 'custom';
    customNote.hidden = !custom;
    if (custom) customNote.textContent = 'A custom table is active, so the live numbers differ from the default demo.';
    backBtn.disabled = index === 0;
    setNextLabel();
    // After the router switches view and the batch (if any) renders, bring the described element
    // above the panel, then move focus into the panel without undoing that scroll.
    setTimeout(() => { scrollToTarget(step); nextBtn.focus({ preventScroll: true }); }, 60);
  }

  function open() {
    index = 0;
    overlay.hidden = false;
    document.body.classList.add('tour-active');
    render();
  }
  function close() {
    overlay.hidden = true;
    document.body.classList.remove('tour-active');
    trigger.focus();
  }

  trigger.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  backBtn.addEventListener('click', () => { if (index > 0) { index -= 1; render(); } });
  nextBtn.addEventListener('click', () => { if (index < STEPS.length - 1) { index += 1; render(); } else close(); });
  document.addEventListener('keydown', (e) => {
    if (overlay.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
}
