import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isHubSpotOrigin, isEmbeddedByHubSpot } from '../src/embed.js';

test('HubSpot app origins are trusted', () => {
  for (const o of ['https://app.hubspot.com', 'https://app-eu1.hubspot.com', 'https://app-na2.hubspot.com']) {
    assert.equal(isHubSpotOrigin(o), true, o);
  }
});

test('look-alike and other origins are not trusted', () => {
  for (const o of ['https://evil.com', 'http://app.hubspot.com', 'https://app.hubspot.com.evil.com', 'https://evilhubspot.com', 'https://hubspot.com', 'https://app-eu1.hubspot.com:8443', '', undefined, 'null']) {
    assert.equal(isHubSpotOrigin(o), false, String(o));
  }
});

test('inside HubSpot (all ancestors HubSpot) the panel may start', () => {
  assert.equal(isEmbeddedByHubSpot({ isTop: false, ancestorOrigins: ['https://app-eu1.hubspot.com'] }), true);
  assert.equal(isEmbeddedByHubSpot({ isTop: false, ancestorOrigins: ['https://app-eu1.hubspot.com', 'https://app-eu1.hubspot.com'] }), true);
});

test('a foreign page anywhere in the frame chain blocks the panel', () => {
  assert.equal(isEmbeddedByHubSpot({ isTop: false, ancestorOrigins: ['https://evil.com'] }), false);
  assert.equal(isEmbeddedByHubSpot({ isTop: false, ancestorOrigins: ['https://app.hubspot.com', 'https://evil.com'] }), false);
});

test('opened directly (not in a frame) the panel does not start', () => {
  assert.equal(isEmbeddedByHubSpot({ isTop: true, ancestorOrigins: [] }), false);
});

test('without ancestorOrigins (Firefox) the referrer decides', () => {
  assert.equal(isEmbeddedByHubSpot({ isTop: false, referrer: 'https://app-eu1.hubspot.com/contacts/26056058/record/0-1/1' }), true);
  assert.equal(isEmbeddedByHubSpot({ isTop: false, referrer: 'https://evil.com/page' }), false);
  assert.equal(isEmbeddedByHubSpot({ isTop: false, referrer: '' }), false);
});
