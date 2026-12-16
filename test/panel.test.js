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

test('onDialNumber opens tel: and asks HubSpot to log the call', () => {
  const { panel, calls } = setup();
  const payload = { phoneNumber: '+32 9 123 45 67', countryCode: 'BE' };
  panel.onDialNumber(payload);
  assert.deepEqual(calls.openTel, ['tel:+3291234567']);
  assert.equal(calls.outgoingCall.length, 1);
  const call = calls.outgoingCall[0];
  assert.equal(call.createEngagement, true);
  assert.equal(call.toNumber, '+3291234567');
  assert.equal(call.externalCallId, 'id-1');
  assert.equal(call.dialingContext, payload);
  assert.deepEqual(calls.render.at(-1), { view: 'calling', number: '+3291234567', uri: 'tel:+3291234567', logged: 'pending' });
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

test('a created engagement is shown as logged', () => {
  const { panel, calls } = setup();
  panel.onDialNumber({ phoneNumber: '+3291234567' });
  panel.onCreateEngagementSucceeded({ engagementId: 555 });
  assert.deepEqual(calls.render.at(-1), { view: 'calling', number: '+3291234567', uri: 'tel:+3291234567', logged: 'ok' });
});

test('a failed engagement is shown, the call itself still goes through Linkus', () => {
  const { panel, calls } = setup();
  panel.onDialNumber({ phoneNumber: '+3291234567' });
  panel.onCreateEngagementFailed({});
  assert.deepEqual(calls.openTel, ['tel:+3291234567']);
  assert.equal(calls.render.at(-1).logged, 'failed');
});

test('endCall closes the logged call so HubSpot shows the notes form', () => {
  const { panel, calls } = setup();
  panel.onDialNumber({ phoneNumber: '+3291234567' });
  panel.onCreateEngagementSucceeded({ engagementId: 555 });
  panel.endCall();
  assert.deepEqual(calls.callEnded, [{ externalCallId: 'id-1', engagementId: 555, callEndStatus: 'COMPLETED' }]);
  assert.deepEqual(calls.callCompleted, [{ externalCallId: 'id-1', engagementId: 555, hideWidget: false }]);
  assert.deepEqual(calls.render.at(-1), { view: 'ended', number: '+3291234567' });
});

test('hanging up in HubSpot (onEndCall) closes the call the same way', () => {
  const { panel, calls } = setup();
  panel.onDialNumber({ phoneNumber: '+3291234567' });
  panel.onCreateEngagementSucceeded({ engagementId: 7 });
  panel.onEndCall();
  assert.equal(calls.callEnded.length, 1);
  assert.equal(calls.callCompleted.length, 1);
});

test('a call is closed only once', () => {
  const { panel, calls } = setup();
  panel.onDialNumber({ phoneNumber: '+3291234567' });
  panel.onCreateEngagementSucceeded({ engagementId: 7 });
  panel.endCall();
  panel.onEndCall();
  panel.endCall();
  assert.equal(calls.callEnded.length, 1);
  assert.equal(calls.callCompleted.length, 1);
});

test('endCall without an open call does nothing', () => {
  const { panel, calls } = setup();
  panel.endCall();
  assert.deepEqual(calls.callEnded, []);
  assert.deepEqual(calls.callCompleted, []);
});

test('dialling again closes the previous open call first', () => {
  const { panel, calls } = setup();
  panel.onDialNumber({ phoneNumber: '+3291234567' });
  panel.onCreateEngagementSucceeded({ engagementId: 1 });
  panel.onDialNumber({ phoneNumber: '+32470123456' });
  assert.deepEqual(calls.callCompleted, [{ externalCallId: 'id-1', engagementId: 1, hideWidget: false }]);
  panel.onCreateEngagementSucceeded({ engagementId: 2 });
  panel.endCall();
  assert.deepEqual(calls.callCompleted.at(-1), { externalCallId: 'id-2', engagementId: 2, hideWidget: false });
});

test('review: quick double dial gives each call its own engagement', () => {
  const { panel, calls } = setup();
  panel.onDialNumber({ phoneNumber: '+3291234567' });
  panel.onDialNumber({ phoneNumber: '+32470123456' });
  panel.onCreateEngagementSucceeded({ engagementId: 1 });
  panel.onCreateEngagementSucceeded({ engagementId: 2 });
  panel.endCall();
  assert.deepEqual(calls.callCompleted, [
    { externalCallId: 'id-1', engagementId: 1, hideWidget: false },
    { externalCallId: 'id-2', engagementId: 2, hideWidget: false },
  ]);
  assert.ok(calls.callEnded.every((c) => c.engagementId !== undefined));
});

test('review: engagement events are matched by externalCallId when HubSpot sends it', () => {
  const { panel, calls } = setup();
  panel.onDialNumber({ phoneNumber: '+3291234567' });
  panel.onDialNumber({ phoneNumber: '+32470123456' });
  panel.onCreateEngagementSucceeded({ externalCallId: 'id-2', engagementId: 2 });
  panel.onCreateEngagementSucceeded({ externalCallId: 'id-1', engagementId: 1 });
  panel.endCall();
  assert.deepEqual(calls.callCompleted.map((c) => [c.externalCallId, c.engagementId]), [['id-1', 1], ['id-2', 2]]);
});

test('review: ending before the engagement exists closes it once the id arrives', () => {
  const { panel, calls } = setup();
  panel.onDialNumber({ phoneNumber: '+3291234567' });
  panel.endCall();
  assert.deepEqual(calls.callEnded, []);
  assert.deepEqual(calls.render.at(-1), { view: 'ended', number: '+3291234567' });
  panel.onCreateEngagementSucceeded({ engagementId: 5 });
  assert.deepEqual(calls.callEnded, [{ externalCallId: 'id-1', engagementId: 5, callEndStatus: 'COMPLETED' }]);
  assert.deepEqual(calls.callCompleted, [{ externalCallId: 'id-1', engagementId: 5, hideWidget: false }]);
  assert.deepEqual(calls.render.at(-1), { view: 'ended', number: '+3291234567' });
});

test('review: a bad number closes the open call before showing the error', () => {
  const { panel, calls } = setup();
  panel.onDialNumber({ phoneNumber: '+3291234567' });
  panel.onCreateEngagementSucceeded({ engagementId: 9 });
  panel.onDialNumber({ phoneNumber: 'abc' });
  assert.equal(calls.callCompleted.length, 1);
  assert.deepEqual(calls.render.at(-1), { view: 'error', number: 'abc' });
});
