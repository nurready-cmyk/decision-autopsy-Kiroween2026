// Presentation-only formatting. No decision logic lives here.

// Integer cents -> "$107,000.00" using exact integer arithmetic.
export function formatCents(cents, { symbol = true } = {}) {
  if (!Number.isSafeInteger(cents)) return String(cents);
  const abs = Math.abs(cents);
  const whole = (abs - (abs % 100)) / 100;
  const frac = String(abs % 100).padStart(2, '0');
  return `${cents < 0 ? '-' : ''}${symbol ? '$' : ''}${whole.toLocaleString('en-US')}.${frac}`;
}

// Value shown in a dollar input field (the field has its own "$" prefix).
export const centsToInputText = (cents) => formatCents(cents, { symbol: false });

// Headline dollars: like formatCents but drops a trailing ".00" so whole-dollar amounts
// read "$15,000" rather than "$15,000.00". Amounts with cents keep them ("$15,000.01").
export function formatDollars(cents) {
  const full = formatCents(cents);
  return full.endsWith('.00') ? full.slice(0, -3) : full;
}

const LABELS = {
  transactionId: 'Transaction ID',
  creditLimit: 'Credit limit',
  outstandingBalance: 'Outstanding balance',
  shipmentValue: 'New shipment value',
  exposure: 'Exposure',
};

export function fieldLabel(name) {
  if (Object.hasOwn(LABELS, name)) return LABELS[name];
  const words = String(name).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const OP_WORDS = { '>': 'is above', '>=': 'is at or above', '<': 'is below', '<=': 'is at or below', '==': 'equals', '!=': 'differs from' };

// "exposure > creditLimit" -> "Exposure is above credit limit"
export function humanizeExpression(expression) {
  const text = String(expression)
    .replace(/[<>!=]=?/g, (op) => OP_WORDS[op] ?? op)
    .replace(/\b[a-z][A-Za-z0-9]*\b/g, (id) => (Object.hasOwn(LABELS, id) || /[A-Z]/.test(id) ? fieldLabel(id).toLowerCase() : id));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// "exposure > creditLimit" + {exposure: 10700000, ...} -> "$107,000.00 > $100,000.00"
export function withValues(expression, values) {
  return String(expression).replace(/\b[a-z][A-Za-z0-9]*\b/g, (id) =>
    (Object.hasOwn(values, id) ? formatCents(values[id]) : id));
}

export const formatPercent = (ratio) => (Number.isFinite(ratio) ? `${(ratio * 100).toFixed(1)}%` : '—');

export function formatTime(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

export function formatDateTime(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'medium' });
}

export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

// Raw (possibly invalid) input value, for the invalid-input block of the Test Lab.
export function formatRaw(value) {
  if (value === undefined) return '(missing)';
  if (typeof value === 'string') return `"${value}" (text)`;
  if (typeof value === 'number' && Number.isNaN(value)) return 'NaN';
  return String(value);
}

const DECISION_PHRASES = { HOLD: 'hold the shipment for credit review', SHIP: 'release the shipment' };
export const decisionPhrase = (decision) =>
  (Object.hasOwn(DECISION_PHRASES, decision) ? DECISION_PHRASES[decision] : `return ${decision}`);
