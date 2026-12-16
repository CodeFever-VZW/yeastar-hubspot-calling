// Panel logic: reacts to HubSpot calling events, hands the number to Linkus and has HubSpot log the call.
// The SDK, the tel: hand-off and the DOM are passed in, so this file has no browser dependencies.
// HubSpot creates the call record (createEngagement: true) because Yeastar's own call journal
// is rejected by HubSpot (INVALID_OWNER_ID, see docs/spike-results.md).
import { toTelUri } from './phone.js';

export function createPanel({ sdk, openTel, render, newId }) {
  let current = null; // the call shown in the panel
  const awaiting = []; // calls whose engagement id has not arrived yet, oldest first

  const show = () => render({ view: 'calling', number: current.number, uri: current.uri, logged: current.logged });

  function close(call) {
    const { externalCallId, engagementId } = call;
    sdk.callEnded({ externalCallId, engagementId, callEndStatus: 'COMPLETED' });
    sdk.callCompleted({ externalCallId, engagementId, hideWidget: false });
  }

  // Ends the shown call. If HubSpot has not created its record yet, it is closed when the id arrives.
  function finish() {
    if (!current) return;
    const call = current;
    current = null;
    if (call.engagementId !== undefined) close(call);
    else call.closeRequested = true;
    render({ view: 'ended', number: call.number });
  }

  // Engagement events may not say which call they belong to: match by externalCallId, else oldest first.
  function takeAwaiting(data) {
    let i = awaiting.findIndex((c) => c.externalCallId === data?.externalCallId);
    if (i === -1) i = 0;
    return awaiting.splice(i, 1)[0];
  }

  return {
    onReady() {
      sdk.initialized({ isLoggedIn: true, isAvailable: true });
      render({ view: 'idle' });
    },

    onDialNumber(payload) {
      const number = toTelUri(payload?.phoneNumber, payload?.countryCode);
      finish();
      if (!number.ok) {
        render({ view: 'error', number: String(payload?.phoneNumber ?? '') });
        return;
      }
      openTel(number.uri);
      current = { externalCallId: newId(), engagementId: undefined, number: number.e164, uri: number.uri, logged: 'pending' };
      awaiting.push(current);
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
      const call = takeAwaiting(data);
      if (!call) return;
      call.engagementId = data?.engagementId;
      call.logged = 'ok';
      if (call.closeRequested) close(call);
      else if (call === current) show();
    },

    onCreateEngagementFailed(data) {
      const call = takeAwaiting(data);
      if (!call) return;
      call.logged = 'failed';
      if (call === current) show();
    },

    onEndCall() {
      finish();
    },

    endCall() {
      finish();
    },
  };
}
