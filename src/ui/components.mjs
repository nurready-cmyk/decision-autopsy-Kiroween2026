// Shared presentational pieces. Every status is rendered as icon + text.
import { h } from './dom.mjs';
import { icon } from './icons.mjs';
import { loadLegacyTable } from './actions.mjs';

export function viewHeader(route, title, lede) {
  return h('header', { class: 'view-header' },
    h('h2', { id: `h-${route}`, tabindex: '-1' }, title),
    h('p', { class: 'view-lede' }, lede));
}

const STATUS = {
  MATCH: { cls: 'is-match', icon: 'checkCircle', text: 'MATCH' },
  DISCREPANCY: { cls: 'is-discrepancy', icon: 'alert', text: 'DISCREPANCY' },
  PASS: { cls: 'is-match', icon: 'check', text: 'PASS' },
  FAIL: { cls: 'is-discrepancy', icon: 'x', text: 'FAIL' },
};

export function statusPill(kind, text) {
  const s = STATUS[kind];
  return h('span', { class: `pill ${s.cls}` }, icon(s.icon, { size: 14 }), h('span', {}, text ?? s.text));
}

const DECISION_ICONS = { HOLD: 'hold', SHIP: 'ship' };

export function decisionLabel(decision, { size = 16 } = {}) {
  const name = Object.hasOwn(DECISION_ICONS, decision) ? DECISION_ICONS[decision] : 'dotFilled';
  return h('span', { class: 'decision' }, icon(name, { size }), h('span', {}, decision));
}

export function boolChip(value) {
  return h('span', { class: `bool ${value ? 'is-true' : 'is-false'}` },
    icon(value ? 'dotFilled' : 'dotEmpty', { size: 12 }), h('span', {}, value ? 'TRUE' : 'FALSE'));
}

export function notice(kind, iconName, ...children) {
  return h('div', { class: `notice notice-${kind}` }, icon(iconName, { size: 18 }), h('div', { class: 'notice-body' }, ...children));
}

export function emptyState({ iconName = 'info', title, body, action }) {
  return h('div', { class: 'empty-state' },
    h('span', { class: 'empty-icon' }, icon(iconName, { size: 24 })),
    h('p', { class: 'empty-title' }, title),
    body ? h('p', { class: 'empty-body' }, body) : null,
    action ?? null);
}

export function loadingState(text) {
  return h('div', { class: 'empty-state is-loading', role: 'status' },
    h('span', { class: 'empty-icon' }, icon('clock', { size: 24 })),
    h('p', { class: 'empty-title' }, text));
}

export function tableErrorState(err) {
  const detail = [err?.code, err?.line ? `line ${err.line}` : null].filter(Boolean).join(' · ');
  return h('div', { class: 'empty-state is-error', role: 'alert' },
    h('span', { class: 'empty-icon' }, icon('xCircle', { size: 24 })),
    h('p', { class: 'empty-title' }, 'The legacy decision table could not be loaded'),
    h('p', { class: 'empty-body' }, 'Without it the legacy engine cannot run, so no comparison is possible.'),
    h('p', { class: 'empty-detail' }, `${err?.name ?? 'Error'}${detail ? ` (${detail})` : ''}: ${err?.message ?? 'unknown error'}`),
    h('button', { type: 'button', class: 'btn btn-secondary', onClick: () => loadLegacyTable() },
      icon('reset'), h('span', {}, 'Retry loading')));
}

export function linkButton(href, text, iconName = 'arrowRight') {
  return h('a', { class: 'btn btn-secondary', href }, h('span', {}, text), icon(iconName));
}
