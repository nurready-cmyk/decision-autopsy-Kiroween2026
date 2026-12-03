// Inline SVG icons (24x24 grid, stroke style). Decorative by default (aria-hidden).

const NS = 'http://www.w3.org/2000/svg';
const p = (d) => ['path', { d }];
const c = (cx, cy, r, filled = false) => ['circle', { cx, cy, r, ...(filled ? { fill: 'currentColor', stroke: 'none' } : {}) }];
const r = (x, y, width, height, rx) => ['rect', { x, y, width, height, rx }];

const ICONS = {
  logo: [c(12, 5, 2.2), p('M12 7.2v3.3'), p('M12 10.5c0 3.2-5.5 3.6-5.5 6.4'), p('M12 10.5c0 3.2 5.5 3.6 5.5 6.4'), c(6.5, 19, 2), c(17.5, 19, 2)],
  check: [p('M5 12.5l4.5 4.5L19 7.5')],
  x: [p('M6.5 6.5l11 11M17.5 6.5l-11 11')],
  alert: [p('M12 3.8L2.8 19.6h18.4L12 3.8z'), p('M12 9.8v4.4'), c(12, 16.9, 1, true)],
  info: [c(12, 12, 9), p('M12 11v5.2'), c(12, 7.9, 1, true)],
  eyeOff: [p('M3.5 3.5l17 17'), p('M10.6 6.1c.5-.1.9-.1 1.4-.1 5 0 8.4 4.3 9.4 6-.5.8-1.4 2.1-2.8 3.3'), p('M6.8 7.4C4.6 8.8 3.1 10.9 2.6 12c1 1.7 4.4 6 9.4 6 1.6 0 3-.4 4.2-1'), p('M9.9 9.9a3 3 0 0 0 4.2 4.2')],
  eye: [p('M2.6 12c1-1.7 4.4-6 9.4-6s8.4 4.3 9.4 6c-1 1.7-4.4 6-9.4 6s-8.4-4.3-9.4-6z'), c(12, 12, 3)],
  hold: [c(12, 12, 9), p('M10 9v6M14 9v6')],
  ship: [p('M2.5 6.5h11v9.5h-11z'), p('M13.5 10h4.2l3.3 3.3V16h-7.5'), c(6.5, 17.6, 1.8), c(17, 17.6, 1.8)],
  analysis: [p('M4 4v16h16'), p('M8 15l3.2-4 3 2.4L19 7.5')],
  table: [r(3, 4.5, 18, 15, 2), p('M3 9.5h18M9 9.5v10M15 9.5v10')],
  evidence: [r(3, 4, 7.5, 16, 1.5), r(13.5, 4, 7.5, 16, 1.5), p('M5.5 8.5h2.5M5.5 12h2.5M16 8.5h2.5M16 12h2.5')],
  lab: [p('M9 3.5h6M10 3.5v6L4.8 18.3a1.6 1.6 0 0 0 1.4 2.4h11.6a1.6 1.6 0 0 0 1.4-2.4L14 9.5v-6'), p('M7.3 14.5h9.4')],
  // Batch — stacked order rows, for the Batch Check view.
  batch: [r(3.5, 5, 17, 4, 1.4), r(3.5, 10.5, 17, 4, 1.4), r(3.5, 16, 17, 4, 1.4), p('M6.5 7h2M6.5 12.5h2M6.5 18h2')],
  play: [p('M8 5.5v13l10-6.5z')],
  reset: [p('M4.5 12a7.5 7.5 0 1 0 2.2-5.3'), p('M4.5 4.5v4h4')],
  download: [p('M12 4v11'), p('M7.5 10.5L12 15l4.5-4.5'), p('M5 19.5h14')],
  clock: [c(12, 12, 9), p('M12 7.5V12l3 2')],
  file: [p('M6 3h8l4 4v14H6z'), p('M14 3v4h4')],
  // Pencil — "Edit table" affordance on the Decision Table view.
  edit: [p('M14.5 5.5l4 4'), p('M4 20l.9-3.6a2 2 0 0 1 .5-.9L15.8 5.2a1.8 1.8 0 0 1 2.6 0l.4.4a1.8 1.8 0 0 1 0 2.6L8.5 18.6a2 2 0 0 1-.9.5L4 20z')],
  chevron: [p('M9.5 6l6 6-6 6')],
  arrowRight: [p('M5 12h14'), p('M13 6l6 6-6 6')],
  checkCircle: [c(12, 12, 9), p('M8 12.3l2.7 2.7L16 9.7')],
  xCircle: [c(12, 12, 9), p('M9 9l6 6M15 9l-6 6')],
  pending: [c(12, 12, 9), p('M12 7.5V12l3 2')],
  dotFilled: [c(12, 12, 5, true)],
  dotEmpty: [c(12, 12, 5)],
  notEqual: [p('M5 9.5h14M5 14.5h14'), p('M15 5L9 19')],
  minusCircle: [c(12, 12, 9), p('M8 12h8')],
  shield: [p('M12 3l7.5 3v5.5c0 4.6-3.2 8.4-7.5 9.5-4.3-1.1-7.5-4.9-7.5-9.5V6z'), p('M8.8 12l2.2 2.2 4.2-4.4')],
  // Banknote — replaces the 💸 emoji in the amount-at-risk tile so it renders everywhere.
  banknote: [r(2.5, 6, 19, 12, 2.5), c(12, 12, 2.3), p('M6.5 9.2v5.6M17.5 9.2v5.6')],
  // Share targets, drawn in the same 24x24 stroke style as the rest of the set.
  mail: [r(2.5, 5, 19, 14, 2.5), p('M3.5 7.2l8.5 6 8.5-6')],
  telegram: [p('M21.5 4.2L2.8 11.3l5.6 2.1 2.1 5.9 2.9-3.5 4.4 3.2z'), p('M8.4 13.4L21.5 4.2l-9.1 11.6')],
  whatsapp: [p('M20.5 11.6a7.5 7.5 0 0 1-11 6.6L4.6 19.6l1.4-4.8a7.5 7.5 0 1 1 14.5-3.2z'), c(9, 12, 0.7, true), c(12, 12, 0.7, true), c(15, 12, 0.7, true)],
};

export function icon(name, { size = 16, label = null, className = '' } = {}) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('class', `icon ${className}`.trim());
  svg.setAttribute('focusable', 'false');
  if (label) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
  } else {
    svg.setAttribute('aria-hidden', 'true');
  }
  for (const [tag, attrs] of ICONS[name] ?? ICONS.info) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.append(node);
  }
  return svg;
}
