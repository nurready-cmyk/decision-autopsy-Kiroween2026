// Shared SVG parity donut, used by the Test Lab and Batch Check. Built with DOM/SVG APIs
// only (no innerHTML); all text is set via textContent, so it stays CSP-safe.
import { formatPercent } from './format.mjs';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

// totals: { executed, match, discrepancy, parityRate }. `noun` names the unit in the
// accessible label (e.g. "scenarios" or "orders").
export function parityDonut(totals, { noun = 'scenarios' } = {}) {
  const r = 52;
  const circumference = 2 * Math.PI * r;
  const share = totals.executed ? totals.match / totals.executed : 0;
  const el = svg('svg', {
    viewBox: '0 0 140 140', width: '124', height: '124', class: 'donut', role: 'img',
    'aria-label': `Parity rate ${formatPercent(totals.parityRate)}: ${totals.match} of ${totals.executed} ${noun} match, ${totals.discrepancy} discrepancies`,
  });
  const ring = (cls, length, offset) => svg('circle', {
    cx: '70', cy: '70', r: String(r), class: cls, fill: 'none', 'stroke-width': '18',
    'stroke-dasharray': `${length} ${circumference - length}`, 'stroke-dashoffset': String(-offset),
    transform: 'rotate(-90 70 70)',
  });
  el.append(svg('circle', { cx: '70', cy: '70', r: String(r), class: 'donut-track', fill: 'none', 'stroke-width': '18' }));
  if (totals.executed) {
    el.append(ring('donut-match', circumference * share, 0));
    if (totals.discrepancy) el.append(ring('donut-discrepancy', circumference * (1 - share), circumference * share));
  }
  const label = svg('text', { x: '70', y: '68', 'text-anchor': 'middle', class: 'donut-value' });
  label.textContent = formatPercent(totals.parityRate);
  const sub = svg('text', { x: '70', y: '88', 'text-anchor': 'middle', class: 'donut-sub' });
  sub.textContent = 'parity';
  el.append(label, sub);
  return el;
}
