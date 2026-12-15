import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toTelUri } from '../src/phone.js';

const e164 = (raw, cc) => toTelUri(raw, cc).e164;

test('international number with spaces becomes E.164 tel: uri', () => {
  assert.deepEqual(toTelUri('+32 9 123 45 67'), { ok: true, e164: '+3291234567', uri: 'tel:+3291234567' });
});

test('drops (0) and dots', () => {
  assert.equal(e164('+32 (0)9 123.45.67'), '+3291234567');
});

test('Belgian national number gets +32 by default', () => {
  assert.equal(e164('0470 12 34 56'), '+32470123456');
});

test('national number uses the given country code', () => {
  assert.equal(e164('0470123456', 'NL'), '+31470123456');
});

test('00 international prefix becomes +', () => {
  assert.equal(e164('0032 470 12 34 56'), '+32470123456');
});

test('extension suffixes are stripped', () => {
  for (const raw of ['+32 9 123 45 67 ext. 12', '+32 9 123 45 67 x12', '+32 9 123 45 67#12']) {
    assert.equal(e164(raw), '+3291234567', raw);
  }
});

test('empty input is rejected as empty', () => {
  for (const raw of ['', '   ', undefined]) {
    assert.deepEqual(toTelUri(raw), { ok: false, reason: 'empty' });
  }
});

test('letters or too few digits are invalid', () => {
  for (const raw of ['abc', '12']) {
    assert.deepEqual(toTelUri(raw), { ok: false, reason: 'invalid' });
  }
});

test('national number with unknown country code is invalid', () => {
  assert.deepEqual(toTelUri('0470123456', 'XX'), { ok: false, reason: 'invalid' });
});
