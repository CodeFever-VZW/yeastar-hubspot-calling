// Panel logic: reacts to HubSpot calling events and hands the number to Linkus.
// The SDK, the tel: hand-off and the DOM are passed in, so this file has no browser dependencies.
import { toTelUri } from './phone.js';

export function createPanel({ sdk, openTel, render, newId }) {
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
      openTel(number.uri);
      sdk.outgoingCall({
        externalCallId: newId(),
        toNumber: number.e164,
        createEngagement: false,
        callStartTime: Date.now(),
        dialingContext: payload,
      });
      render({ view: 'calling', number: number.e164, uri: number.uri });
    },
  };
}
