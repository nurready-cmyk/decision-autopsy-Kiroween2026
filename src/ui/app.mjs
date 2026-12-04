// Boot: shell icons, hash router, table loading. Views own their own rendering.
import { store, watch } from './store.mjs';
import { icon } from './icons.mjs';
import { fill } from './dom.mjs';
import { loadLegacyTable } from './actions.mjs';
import { mountAnalysis } from './views/analysis.mjs';
import { mountBatch } from './views/batch.mjs';
import { mountDecisionTable } from './views/decision-table.mjs';
import { mountEvidence } from './views/evidence.mjs';
import { mountLab } from './views/lab.mjs';
import { mountTour } from './tour.mjs';

const ROUTES = {
  analysis: { title: 'Analysis', mount: mountAnalysis },
  'batch-check': { title: 'Batch Check', mount: mountBatch },
  'decision-table': { title: 'Decision Table', mount: mountDecisionTable },
  evidence: { title: 'Evidence', mount: mountEvidence },
  'test-lab': { title: 'Test Lab', mount: mountLab },
};

const routeFromHash = () => {
  const r = location.hash.replace(/^#\/?/, '');
  return Object.hasOwn(ROUTES, r) ? r : null;
};

function show(route, { focus }) {
  for (const section of document.querySelectorAll('[data-view]')) section.hidden = section.dataset.view !== route;
  let active = null;
  for (const link of document.querySelectorAll('[data-route]')) {
    if (link.dataset.route === route) { link.setAttribute('aria-current', 'page'); active = link; }
    else link.removeAttribute('aria-current');
  }
  scrollNavTo(active);
  document.title = `${ROUTES[route].title} · Decision Autopsy`;
  if (focus) {
    window.scrollTo(0, 0);
    document.getElementById(`h-${route}`)?.focus({ preventScroll: true });
  }
}

// On small screens the nav is one horizontally scrollable row; keep the active link fully
// visible by scrolling ONLY the nav container (never the page).
function scrollNavTo(link) {
  const nav = link?.closest('.nav');
  if (!nav || nav.scrollWidth <= nav.clientWidth) return;
  const navRect = nav.getBoundingClientRect();
  const linkRect = link.getBoundingClientRect();
  const pad = 12;
  const left = (linkRect.left - navRect.left) + nav.scrollLeft;
  const right = left + linkRect.width;
  if (left - pad < nav.scrollLeft) nav.scrollLeft = Math.max(0, left - pad);
  else if (right + pad > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = right + pad - nav.clientWidth;
}

function boot() {
  for (const slot of document.querySelectorAll('[data-icon]')) {
    slot.replaceWith(icon(slot.dataset.icon, { size: slot.dataset.icon === 'logo' ? 22 : 18 }));
  }
  document.querySelector('.skip-link').addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('main').focus();
  });

  for (const [route, { mount }] of Object.entries(ROUTES)) {
    mount(document.querySelector(`[data-view="${route}"]`));
  }
  mountTour();
  document.getElementById('boot').remove();

  window.addEventListener('hashchange', () => {
    const route = routeFromHash();
    if (route) show(route, { focus: true });
  });
  show(routeFromHash() ?? 'analysis', { focus: false });

  const status = document.getElementById('table-status');
  watch((s) => [s.tableStatus, s.table, s.tableSource], (s) => {
    status.dataset.state = s.tableStatus;
    if (s.tableStatus === 'ready') {
      const suffix = s.tableSource === 'custom' ? ' · custom' : '';
      fill(status, icon('checkCircle', { size: 16 }), `Legacy table loaded: ${s.table.name}${suffix}`);
    } else if (s.tableStatus === 'error') {
      fill(status, icon('xCircle', { size: 16 }), 'Legacy table unavailable');
    } else {
      fill(status, icon('clock', { size: 16 }), 'Loading legacy table…');
    }
  });

  const restoreWarn = document.getElementById('table-restore-warning');
  watch((s) => [s.tableRestoreWarning], (s) => {
    restoreWarn.hidden = !s.tableRestoreWarning;
    if (s.tableRestoreWarning) fill(restoreWarn, icon('alert', { size: 16 }), s.tableRestoreWarning);
  });

  loadLegacyTable();
}

boot();
