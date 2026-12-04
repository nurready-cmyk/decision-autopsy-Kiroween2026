import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableFingerprint } from '../src/table-fingerprint.mjs';
import { loadTableText } from '../src/node/load-table.mjs';

test('tableFingerprint is the hex SHA-256 of the text', async () => {
  // Known SHA-256 of the empty string.
  assert.equal(await tableFingerprint(''),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  // Known SHA-256 of "abc".
  assert.equal(await tableFingerprint('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('tableFingerprint is deterministic and 64 hex chars', async () => {
  const text = await loadTableText();
  const a = await tableFingerprint(text);
  const b = await tableFingerprint(text);
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
});

test('different table text yields a different fingerprint', async () => {
  const base = await loadTableText();
  const changed = `${base}\n* trailing comment`;
  assert.notEqual(await tableFingerprint(base), await tableFingerprint(changed));
});
