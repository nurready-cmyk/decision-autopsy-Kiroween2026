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

// Business rule shared by both engines: HOLD only if exposure > creditLimit.
export function isOverLimit(exposure, creditLimit) {
  return exposure > creditLimit;
}
