// Shared input validation and normalization. Pure; runs in Node and browsers.

export const MONEY_FIELDS = Object.freeze(['creditLimit', 'outstandingBalance', 'shipmentValue']);

export class InputError extends Error {
  constructor(code, field, message) {
    super(message);
    this.name = 'InputError';
    this.code = code; // MISSING | NON_NUMERIC | NEGATIVE | NON_INTEGER | TOO_LARGE | BAD_ID
    this.field = field;
  }
}

export function normalizeInput(raw) {
  if (raw === null || typeof raw !== 'object') {
    throw new InputError('MISSING', null, 'Input must be an object');
  }
  const id = raw.transactionId;
  if (id === undefined || id === null) {
    throw new InputError('MISSING', 'transactionId', 'Missing field: transactionId');
  }
  if (typeof id !== 'string' || id.trim() === '') {
    throw new InputError('BAD_ID', 'transactionId', 'transactionId must be a non-empty string');
  }
  const out = { transactionId: id };
  for (const field of MONEY_FIELDS) {
    const v = raw[field];
    if (v === undefined || v === null) {
      throw new InputError('MISSING', field, `Missing field: ${field}`);
    }
    if (typeof v !== 'number' || Number.isNaN(v) || !Number.isFinite(v)) {
      throw new InputError('NON_NUMERIC', field, `${field} must be a finite number of cents`);
    }
    if (v < 0) throw new InputError('NEGATIVE', field, `${field} must not be negative`);
    if (!Number.isInteger(v)) {
      throw new InputError('NON_INTEGER', field, `${field} must be whole cents`);
    }
    if (v > Number.MAX_SAFE_INTEGER) {
      throw new InputError('TOO_LARGE', field, `${field} exceeds Number.MAX_SAFE_INTEGER`);
    }
    out[field] = v;
  }
  return Object.freeze({
    transactionId: out.transactionId,
    creditLimit: out.creditLimit,
    outstandingBalance: out.outstandingBalance,
    shipmentValue: out.shipmentValue,
  });
}

// Converts a typed dollar amount ("15000", "15,000.50", "$15,000.5") to integer cents.
// Exact decimal arithmetic (no floating point). Throws InputError with the codes above.
const DOLLARS = /^(-)?\s*\$?\s*(-)?\s*(\d+|\d{1,3}(?:,\d{3})+)?(?:\.(\d*))?$/;

export function dollarsToCents(value, field) {
  if (value === undefined || value === null) {
    throw new InputError('MISSING', field, `Missing field: ${field}`);
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new InputError('NON_NUMERIC', field, `${field} must be a dollar amount`);
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new InputError('NON_NUMERIC', field, `${field} must be a dollar amount`);
  }
  const text = String(value).trim();
  if (text === '') throw new InputError('MISSING', field, `Missing field: ${field}`);
  const m = DOLLARS.exec(text);
  if (!m || (m[1] && m[2]) || (m[3] === undefined && !m[4])) {
    throw new InputError('NON_NUMERIC', field, `${field} must be a dollar amount`);
  }
  const fraction = m[4] ?? '';
  if (/[1-9]/.test(fraction.slice(2))) {
    throw new InputError('NON_INTEGER', field, `${field} must be whole cents`);
  }
  const cents = BigInt((m[3] ?? '0').replace(/,/g, '')) * 100n + BigInt(fraction.slice(0, 2).padEnd(2, '0'));
  if ((m[1] || m[2]) && cents > 0n) throw new InputError('NEGATIVE', field, `${field} must not be negative`);
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new InputError('TOO_LARGE', field, `${field} exceeds Number.MAX_SAFE_INTEGER`);
  }
  return Number(cents);
}

// Business rule shared by both engines: HOLD only if exposure > creditLimit.
export function isOverLimit(exposure, creditLimit) {
  return exposure > creditLimit;
}
