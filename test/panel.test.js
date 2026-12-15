import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPanel } from '../src/panel.js';

function setup() {
  const calls = { initialized: [], outgoingCall: [], callEnded: [], callCompleted: [], openTel: [], render: [] };
  const sdk = {
    initialized: (o) => calls.initialized.push(o),
    outgoingCall: (o) => calls.outgoingCall.push(o),
    callEnded: (o) => calls.callEnded.push(o),
    callCompleted: (o) => calls.callCompleted.push(o),
  };
  let n = 0;
  const panel = createPanel({
    sdk,
    openTel: (uri) => calls.openTel.push(uri),
    render: (state) => calls.render.push(state),
    newId: () => `id-${++n}`,
  });
  return { panel, calls };
}

test('onReady tells HubSpot the user is logged in and shows idle', () => {
  const { panel, calls } = setup();
  panel.onReady({});
  assert.deepEqual(calls.initialized, [{ isLoggedIn: true, isAvailable: true }]);
  assert.deepEqual(calls.render, [{ view: 'idle' }]);
});

test('onDialNumber opens tel: and reports the call without an engagement', () => {
  const { panel, calls } = setup();
  const payload = { phoneNumber: '+32 9 123 45 67', countryCode: 'BE' };
  panel.onDialNumber(payload);
  assert.deepEqual(calls.openTel, ['tel:+3291234567']);
  assert.equal(calls.outgoingCall.length, 1);
  const call = calls.outgoingCall[0];
  assert.equal(call.createEngagement, false);
  assert.equal(call.toNumber, '+3291234567');
  assert.equal(call.externalCallId, 'id-1');
  assert.equal(call.dialingContext, payload);
  assert.deepEqual(calls.render.at(-1), { view: 'calling', number: '+3291234567', uri: 'tel:+3291234567' });
});

test('an undialable number shows an error and does not call', () => {
  const { panel, calls } = setup();
  panel.onDialNumber({ phoneNumber: 'abc' });
  assert.deepEqual(calls.openTel, []);
  assert.deepEqual(calls.outgoingCall, []);
  assert.deepEqual(calls.render.at(-1), { view: 'error', number: 'abc' });
});

test('a second dial opens the new number', () => {
  const { panel, calls } = setup();
  panel.onDialNumber({ phoneNumber: '+3291234567' });
  panel.onDialNumber({ phoneNumber: '+32470123456' });
  assert.deepEqual(calls.openTel, ['tel:+3291234567', 'tel:+32470123456']);
  assert.deepEqual(calls.outgoingCall.map((c) => c.externalCallId), ['id-1', 'id-2']);
});

test('a full ready + dial cycle never asks HubSpot to create a call record', () => {
  const { panel, calls } = setup();
  panel.onReady({});
  panel.onDialNumber({ phoneNumber: '+32 470 12 34 56' });
  panel.onDialNumber({ phoneNumber: '0470123456' });
  // Spike 2026-12-15: Yeastar owns the call record, so the panel sends no end-of-call events.
  assert.deepEqual(calls.callEnded, []);
  assert.deepEqual(calls.callCompleted, []);
  for (const payload of [...calls.initialized, ...calls.outgoingCall]) {
    assert.notEqual(payload.createEngagement, true);
    assert.equal('engagementId' in payload, false);
  }
});
