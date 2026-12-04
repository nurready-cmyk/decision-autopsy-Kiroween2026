// localStorage persistence for human review and the last analysed input.
// Engine results are never stored: they are recomputed from the input on load.

const PREFIX = 'decision-autopsy:v1:';

function readJSON(key, fallback) {
  try {
    const raw = globalThis.localStorage?.getItem(PREFIX + key);
    return raw === null || raw === undefined ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    globalThis.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const REVIEW_STATUSES = Object.freeze(['Pending', 'Approved', 'Rejected']);
const EMPTY_REVIEW = Object.freeze({ status: 'Pending', comment: '', updatedAt: null });

// A review belongs to one exact scenario (transaction ID + amounts in cents) AND to the exact
// rules that produced the decision. The table fingerprint is part of the key, so an approval
// recorded against one decision table never carries over to a different rule set.
export function reviewKey(input, fingerprint = '') {
  return JSON.stringify([input.transactionId, input.creditLimit, input.outstandingBalance, input.shipmentValue, fingerprint]);
}

export function loadReview(input, fingerprint = '') {
  const r = readJSON('reviews', {})?.[reviewKey(input, fingerprint)];
  if (!r || !REVIEW_STATUSES.includes(r.status) || typeof r.comment !== 'string') return EMPTY_REVIEW;
  return Object.freeze({ status: r.status, comment: r.comment, updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : null });
}

export function saveReview(input, review, fingerprint = '') {
  const all = readJSON('reviews', {});
  const store = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  store[reviewKey(input, fingerprint)] = { status: review.status, comment: review.comment, updatedAt: review.updatedAt };
  return writeJSON('reviews', store);
}

export function loadLastInput() {
  return readJSON('last-input', null);
}

export function saveLastInput(input) {
  return writeJSON('last-input', input);
}

// Custom legacy decision table. Stored as raw source text so the active table survives a
// reload; the engines never run on anything that has not been re-parsed on load.
const CUSTOM_TABLE_KEY = 'custom-table';

export function loadCustomTable() {
  const text = readJSON(CUSTOM_TABLE_KEY, null);
  return typeof text === 'string' ? text : null;
}

export function saveCustomTable(text) {
  return writeJSON(CUSTOM_TABLE_KEY, String(text));
}

export function clearCustomTable() {
  try {
    globalThis.localStorage?.removeItem(PREFIX + CUSTOM_TABLE_KEY);
    return true;
  } catch {
    return false;
  }
}
