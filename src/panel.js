// Panel logic: reacts to HubSpot calling events, hands the number to Linkus and has HubSpot log the call.
// The SDK, the tel: hand-off and the DOM are passed in, so this file has no browser dependencies.
// HubSpot creates the call record (createEngagement: true) because Yeastar's own call journal
// is rejected by HubSpot (INVALID_OWNER_ID, see docs/spike-results.md).
import { toTelUri } from './phone.js';

export function createPanel({ sdk, openTel, render, newId }) {
  let current = null; // { externalCallId, engagementId, number, uri, logged }

  const show = () => render({ view: 'calling', number: current.number, uri: current.uri, logged: current.logged });

  function finish() {
    if (!current) return false;
    const { externalCallId, engagementId } = current;
    sdk.callEnded({ externalCallId, engagementId, callEndStatus: 'COMPLETED' });
    sdk.callCompleted({ externalCallId, engagementId, hideWidget: false });
    const number = current.number;
    current = null;
    render({ view: 'ended', number });
    return true;
  }

  return {
    onReady() {
      sdk.initialized({ isLoggedIn: true, isAvailable: true });
      render({ view: 'idle' });
    },

    onDialNumber(payload) {
      const number = toTelUri(payload?.phoneNumber, payload?.countryCode);
      if (!number.ok) {
        render({ view: 'error', number: String(payload?.phoneNumber ?? '') });
        return;
      }
      finish();
      openTel(number.uri);
      current = { externalCallId: newId(), engagementId: undefined, number: number.e164, uri: number.uri, logged: 'pending' };
      sdk.outgoingCall({
        externalCallId: current.externalCallId,
        toNumber: number.e164,
        createEngagement: true,
        callStartTime: Date.now(),
        dialingContext: payload,
      });
      show();
    },

    onCreateEngagementSucceeded(data) {
      if (!current) return;
      current.engagementId = data?.engagementId;
      current.logged = 'ok';
      show();
    },

    onCreateEngagementFailed() {
      if (!current) return;
      current.logged = 'failed';
      show();
    },

    onEndCall() {
      finish();
    },

    endCall() {
      finish();
    },
  };
}
