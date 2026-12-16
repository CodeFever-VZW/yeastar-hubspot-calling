// Registers or updates the "Yeastar (Linkus)" calling settings for the HubSpot app.
// Usage: HUBSPOT_APP_ID=... HUBSPOT_DEVELOPER_API_KEY=... WIDGET_URL=... [IS_READY=true] node scripts/register-calling.mjs
// Credentials come from the environment only; never commit them.
import { chooseMethod } from './calling-settings.mjs';

const { HUBSPOT_APP_ID: appId, HUBSPOT_DEVELOPER_API_KEY: key, WIDGET_URL: url, IS_READY } = process.env;
if (!appId || !key || !url) {
  console.error('Set HUBSPOT_APP_ID, HUBSPOT_DEVELOPER_API_KEY and WIDGET_URL.');
  process.exit(1);
}

const apiBase = process.env.HUBSPOT_API_BASE || "https://api.hubapi.com";
const endpoint = `${apiBase}/crm/extensions/calling/2026-09/${appId}/settings?hapikey=${encodeURIComponent(key)}`;
const settings = {
  name: 'Yeastar (Linkus)',
  url,
  width: 400,
  height: 300,
  isReady: IS_READY === 'true',
  supportsCustomObjects: false,
  supportsInboundCalling: false,
  usesCallingWindow: false,
  usesRemote: true, // remote-only: panel lives in the nav-bar remote, no calling-window tab
};

const existing = await fetch(endpoint);
const method = chooseMethod(existing.status);
if (!method) {
  console.error(`GET failed: ${existing.status} ${await existing.text()}`);
  process.exit(1);
}
const res = await fetch(endpoint, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) });
const body = await res.text();
if (!res.ok) {
  console.error(`${method} failed: ${res.status} ${body}`);
  process.exit(1);
}
console.log(`${method} ok:`, body);
