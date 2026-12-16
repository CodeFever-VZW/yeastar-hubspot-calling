# HubSpot Call button → Linkus Desktop (option B) — design

Date: 2026-12-15 · Status: draft for approval

## Intent

CodeFever staff work in HubSpot (portal 26056058) and call through Yeastar Linkus (P-Series Cloud Edition, firmware 84.25.0.27). HubSpot's own **Call** button does nothing with Linkus today; only phone numbers detected by the *Yeastar Linkus for Google* Chrome extension can be clicked. Goal: clicking **Call** in HubSpot makes Linkus Desktop dial the contact immediately.

Call pop-ups, call logging, recordings and contact sync stay with Yeastar's own HubSpot CRM integration. (Its call logging was failing with `INVALID_OWNER_ID 45968876`; fixed by re-linking extensions to active HubSpot users in PBX → Integrations → CRM. Not part of this build.)

## Approaches

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Calling app + server using Yeastar API `call/dial` | Works for Desktop/Web/Mobile, but needs a server holding API keys, toll-fraud protection, hosting | Parked as fallback (`2026-12-15-hubspot-call-button-option-a-api-design.md`) |
| **B** | Calling app hands the number to Linkus Desktop via a `tel:` link | No server, no keys; Linkus Desktop only, per-computer default-app setup, Chrome "Open Linkus?" prompt | **Chosen by Jonathan** after his `tel:+32…` test in Chrome opened Linkus and dialled |
| C | Chrome extension hijacking HubSpot's Call button | Breaks when HubSpot changes its page | Rejected |

## Goals
1. "Yeastar (Linkus)" appears as a calling provider in HubSpot's "Call from" menu.
2. Clicking **Call** (contact, company, task) with that provider opens Linkus Desktop dialling the number.
3. ~~HubSpot creates no call record of its own~~ **Changed 2026-12-16 (Jonathan: "Our app logs calls"):** Yeastar's call journal is rejected by HubSpot (`INVALID_OWNER_ID`, also after re-linking), so the panel has HubSpot create the call record (`createEngagement: true`), owned by the HubSpot user who clicks Call. A "Gesprek afgerond" button (or hanging up in HubSpot) closes the call so HubSpot shows the notes/outcome form. No duration or recording: the panel does not see the end of the Linkus call. Calls dialled straight from Linkus or the Chrome extension get no record. If Yeastar's journal starts working, switch one of the two off to avoid double records.
4. Short Dutch instructions in the panel, including what to do if Linkus doesn't open.

## Non-goals
- Linkus Web or Mobile, incoming calls, call status in HubSpot, call logging by our app.
- Any server or Yeastar API use.
- Marketplace listing; other portals.

## Anti-goals
- Two call records per call.
- A panel that silently does nothing (the user must always see what to do next).

## How it works
1. **HubSpot app** — project-based app (HubSpot CLI, `hs project create`) in **CodeFever's** HubSpot developer account, installed only in portal 26056058. Registers calling settings (`POST /crm/extensions/calling/2026-09/{appId}/settings`: `name: "Yeastar (Linkus)"`, `url`, `width`, `height`, `isReady`).
2. **Panel page** — one static HTML/JS page using `@hubspot/calling-extensions-sdk`, hosted on **GitHub Pages in the CodeFever-VZW GitHub organisation** (my call: free, no secrets, consistent with "CodeFever owns it").
   - `onReady` → `initialized({ isLoggedIn: true, isAvailable: true })`.
   - `onDialNumber(payload)` → open `tel:<number as HubSpot gives it, E.164>`; then `outgoingCall({ createEngagement: true, toNumber, externalCallId: <random>, dialingContext: payload })` and end the session without an engagement.
   - Panel text: "Linkus belt nu +32 … — het gesprek loopt verder in Linkus." plus a **Opnieuw proberen** link (a plain `tel:` link) and a short help line ("Gebeurt er niets? Kijk of Linkus Desktop open is en sta 'Linkus openen' toe in Chrome.").

## Biggest risk → spike first
HubSpot loads the panel in an iframe; a `tel:` link may be blocked there. The first build step is a throwaway spike in a HubSpot developer test account that tries, in order: `window.location`/link click inside the iframe; a link with `target="_blank"`; a tiny pop-up window that opens the `tel:` link and closes. If none works without awkward prompts, fall back to option A.
Also to confirm in the spike: which SDK calls end the session with no engagement.

## Per-computer setup (one-time, documented in a short Dutch how-to)
- Linkus Desktop installed, logged in, set as default app for phone links (the 2-minute test proves it).
- In HubSpot: Call → "Call from" → Yeastar (Linkus) once per user.
- Chrome: tick "Always allow" on the first "Open Linkus?" prompt.

## Constraints
- No secrets exist in this design; the HubSpot developer account login stays with CodeFever.
- Dutch UI text.
- The provider shows for all users of the portal.

## Left to the builder
- Exact `tel:` hand-off technique (from the spike), SDK end-of-call calls, panel styling, number formatting edge cases (extensions, numbers without country code).
- Tests: a small unit test for number formatting; the rest is manual end-to-end with one user.

## Sources
- HubSpot Calling SDK: https://developers.hubspot.com/docs/api/crm/extensions/calling-sdk
- Yeastar HubSpot CRM integration: https://help.yeastar.com/en/p-series-cloud-edition/integrations/hubspot/hubspot-crm-integration-guide.html
