import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewKey } from '../src/ui/storage.mjs';

const input = { transactionId: 'SO-1', creditLimit: 100, outstandingBalance: 60, shipmentValue: 40 };

test('reviewKey includes the table fingerprint so rules sets never collide', () => {
  const a = reviewKey(input, 'fingerprint-A');
  const b = reviewKey(input, 'fingerprint-B');
  assert.notEqual(a, b, 'same scenario under different tables must key differently');
});

test('reviewKey is stable for the same scenario and fingerprint', () => {
  assert.equal(reviewKey(input, 'fp'), reviewKey(input, 'fp'));
});

test('reviewKey changes when any amount changes', () => {
  assert.notEqual(reviewKey(input, 'fp'), reviewKey({ ...input, shipmentValue: 41 }, 'fp'));
});
