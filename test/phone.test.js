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

test('a 0 written after the country code is dropped', () => {
  assert.equal(toTelUri('+32 09 123 45 67').e164, '+3291234567');
  assert.equal(toTelUri('0032 0470 12 34 56').e164, '+32470123456');
  assert.equal(toTelUri('+31 06 12345678').e164, '+31612345678');
});

test('more than 15 digits (e.g. two numbers in one field) is invalid', () => {
  assert.equal(toTelUri('+32 470 12 34 56 / 0478 11 22 33').ok, false);
});

test('a country code in brackets is accepted', () => {
  assert.equal(toTelUri('(+32) 470 12 34 56').e164, '+32470123456');
});

test('a note in brackets after the number is ignored', () => {
  assert.equal(toTelUri('0470 12 34 56 (privé)').e164, '+32470123456');
  assert.equal(toTelUri('+32 9 123 45 67 (kantoor)').e164, '+3291234567');
});
