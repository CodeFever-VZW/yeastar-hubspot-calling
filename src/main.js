// Browser entry: wires the panel logic to the HubSpot SDK, the page and a tel: hand-off strategy.
import CallingExtensions from '@hubspot/calling-extensions-sdk';
import { createPanel } from './panel.js';
import { isEmbeddedByHubSpot } from './embed.js';

const TEXT = {
  idle: 'Klik in HubSpot op Bellen om via Linkus te bellen.',
  calling: (n) => `Linkus belt nu ${n}. Het gesprek loopt verder in Linkus.`,
  retry: 'Opnieuw proberen',
  help: "Gebeurt er niets? Kijk of Linkus Desktop open is en sta 'Linkus openen' toe in Chrome.",
  error: (n) => `Dit nummer kan niet gebeld worden: ${n}`,
  logged: { pending: 'Gesprek wordt gelogd in HubSpot…', ok: 'Gesprek gelogd in HubSpot.', failed: 'Het gesprek kon niet in HubSpot gelogd worden.' },
  end: 'Gesprek afgerond',
  endHelp: 'Klaar met bellen? Klik op Gesprek afgerond om notities en de uitkomst toe te voegen.',
  ended: (n) => `Gesprek met ${n} afgerond. Vul de notities in HubSpot aan.`,
};

function clickLink(uri, target) {
  const a = document.createElement('a');
  a.href = uri;
  if (target) {
    a.target = target;
    a.rel = 'noopener';
  }
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export const openTelStrategies = {
  iframe: (uri) => clickLink(uri),
  blank: (uri) => clickLink(uri, '_blank'),
  popup: (uri) => {
    const win = window.open('', 'linkus', 'width=200,height=100');
    if (!win) return clickLink(uri);
    win.location.href = uri;
    setTimeout(() => win.close(), 1500);
  },
};

function render(state) {
  const status = document.getElementById('status');
  status.replaceChildren();
  const p = (text, cls) => {
    const el = document.createElement('p');
    el.textContent = text;
    if (cls) el.className = cls;
    status.appendChild(el);
    return el;
  };
  if (state.view === 'calling') {
    p(TEXT.calling(state.number), 'lead');
    p(TEXT.logged[state.logged] ?? '', state.logged === 'failed' ? 'error' : 'status-log');
    const end = document.createElement('button');
    end.type = 'button';
    end.textContent = TEXT.end;
    end.addEventListener('click', () => panel.endCall());
    p('').appendChild(end);
    p(TEXT.endHelp, 'help');
    const retry = document.createElement('a');
    retry.href = state.uri;
    retry.textContent = TEXT.retry;
    p('').appendChild(retry);
    p(TEXT.help, 'help');
  } else if (state.view === 'ended') {
    p(TEXT.ended(state.number), 'lead');
  } else if (state.view === 'error') {
    p(TEXT.error(state.number), 'lead error');
  } else {
    p(TEXT.idle, 'lead');
  }
}

const params = new URLSearchParams(location.search);
const openTel = openTelStrategies[params.get('mode')] ?? openTelStrategies.iframe;
let id = 0;
const newId = () => `linkus-${Date.now()}-${++id}`;

let sdk = { initialized() {}, outgoingCall() {}, callEnded() {}, callCompleted() {} };
const panel = createPanel({ sdk: { initialized: (o) => sdk.initialized(o), outgoingCall: (o) => sdk.outgoingCall(o), callEnded: (o) => sdk.callEnded(o), callCompleted: (o) => sdk.callCompleted(o) }, openTel, render, newId });

render({ view: 'idle' });
const embedded = isEmbeddedByHubSpot({
  isTop: window.top === window,
  ancestorOrigins: location.ancestorOrigins,
  referrer: document.referrer,
});
if (embedded) {
  try {
    sdk = new CallingExtensions({
      debugMode: params.has('debug'),
      eventHandlers: {
        onReady: (data) => panel.onReady(data),
        onDialNumber: (payload) => panel.onDialNumber(payload),
        onCreateEngagementSucceeded: (data) => panel.onCreateEngagementSucceeded(data),
        onCreateEngagementFailed: (data) => panel.onCreateEngagementFailed(data),
        onEndCall: () => panel.onEndCall(),
      },
    });
  } catch (err) {
    console.warn('HubSpot calling SDK not available.', err);
  }
} else {
  // Not inside HubSpot: never start the SDK, so another site cannot make Linkus dial.
  console.warn('Panel not started: it only works inside HubSpot.', Array.from(location.ancestorOrigins ?? []), document.referrer);
}

if (params.has('debug')) window.__panel = panel;
