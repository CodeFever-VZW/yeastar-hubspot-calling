import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseMethod } from '../scripts/calling-settings.mjs';

test('existing settings are updated', () => {
  assert.equal(chooseMethod(200), 'PATCH');
});

test('missing settings are created', () => {
  assert.equal(chooseMethod(404), 'POST');
});

test('a wrong key or server error stops instead of creating', () => {
  assert.equal(chooseMethod(401), null);
  assert.equal(chooseMethod(400), null);
  assert.equal(chooseMethod(500), null);
});
