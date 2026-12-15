# HubSpot Call button → Linkus (Yeastar) — design

Date: 2026-12-15 · Status: **parked** — superseded by option B (2026-12-15-hubspot-call-button-design.md). Kept as fallback.

## Intent

The team works in HubSpot and calls through Yeastar Linkus. Today a call can only be started from HubSpot by clicking a phone number that the **Yeastar Linkus for Google** Chrome extension detected. HubSpot's own **Call** button on a contact or company does nothing with Linkus. The goal: clicking **Call** in HubSpot rings the user's Linkus straight away and connects them to the contact, the same way the Chrome extension does.

Everything else (call pop-up, contact sync, call logging to the contact's timeline, recordings) stays with Yeastar's own HubSpot CRM integration, which is already set up on the PBX. That integration was failing to log calls because an extension was linked to a HubSpot owner that no longer exists (`INVALID_OWNER_ID 45968876` in the PBX log of 2026-12-15). That is fixed in the PBX settings by re-linking users and is **not** part of this build.

## Environment (from PBX system log, 2026-12-15)

- Yeastar P-Series **Cloud Edition**, firmware 84.25.0.27, **Enterprise Plan** (includes the API).
- Linkus Desktop clients 1.25.4 – 1.28.3; PBX Linkus component 1.26.1.2.
- HubSpot portal 26056058.
- Yeastar HubSpot CRM integration active (call journal, call pop-up, contact sync).

## Goals

1. A calling provider **"Yeastar (Linkus)"** appears in HubSpot's call menu ("Call from") for every user of the portal.
2. Clicking **Call** on a contact/company (or from a task) with that provider selected makes the PBX ring the user's own extension (Linkus Desktop / Web / Mobile, whatever they are logged into). When they answer, the PBX dials the contact's number.
3. The widget shows clear status in Dutch: ringing your Linkus, error messages people can act on.
4. Exactly one call record per call. Default: HubSpot does **not** create an engagement (`createEngagement: false`) and Yeastar's call journal logs the call.
   **Fallback (decided by Jonathan):** if testing shows Yeastar's journal does not log calls started via the API `call/dial`, our app logs those calls itself (HubSpot engagement via the SDK, `createEngagement: true` + `callCompleted`), only for calls started from the Call button. All other calls stay with Yeastar's journal. The first end-to-end test must settle which path applies.

## Non-goals

- Incoming calls, call pop-up, call logging, recordings, contact sync: all stay with Yeastar's integration.
- Live call status in the widget (answered, duration, hang-up from HubSpot). v1 starts the call and gets out of the way.
- Listing on the HubSpot App Marketplace or supporting other HubSpot portals.
- Replacing the Chrome extension; both keep working side by side.

## Anti-goals (would be a failure even if it "works")

- **Toll fraud / abuse:** anyone who finds the server URL must not be able to make the PBX dial arbitrary numbers (premium/international).
- Two call records per call on the contact.
- Calls going out from the wrong person's extension.
- Secrets (Yeastar Client Secret, HubSpot token) in the code or the repo.

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| **A** | HubSpot calling app + small server that calls the Yeastar API `call/dial` | Works for Linkus Desktop, Web and Mobile; no browser prompts. Needs an always-on server holding the API credentials. | **Chosen by Jonathan** |
| B | Calling app that hands the number to Linkus Desktop via a `tel:` link | No server, but only works where Linkus Desktop is installed and set as the default calling app; browser "Open Linkus?" prompts; not for Linkus Web. | Rejected |
| C | Chrome extension that takes over HubSpot's Call button | Breaks whenever HubSpot changes its page. | Rejected |

## How it works

### User flow
1. First time: user clicks **Call** on a contact and picks **Yeastar (Linkus)** in the "Call from" provider menu. HubSpot remembers the choice per user (no admin default exists).
2. Clicking a number → the widget opens in HubSpot's call panel showing "Je Linkus gaat over… Neem op om te verbinden met +32 …".
3. The user's Linkus rings; they answer; the PBX dials the contact. The call now runs entirely in Linkus.
4. The widget shows "Gesprek loopt in Linkus" with a **Sluiten** button.
5. When the call ends, Yeastar's call journal writes the call to the contact's timeline (existing behaviour).

### Parts
1. **HubSpot app** (new developer platform, project-based; created with the HubSpot CLI `hs project create`, distribution restricted to portal 26056058, static-token auth). Legacy public apps can no longer be created (since June 2026). Scopes: contacts read (and companies read) and whatever the calling extension requires (docs mention contacts + timeline).
   - Calling settings registered via `POST https://api.hubapi.com/crm/extensions/calling/2026-09/{appId}/settings` with `name: "Yeastar (Linkus)"`, `url` = widget URL, `width`/`height`, `isReady: false` while testing, then `true`.
2. **Widget** — static HTML/JS page served over HTTPS, built with `@hubspot/calling-extensions-sdk`.
   - On `onReady`: store `ownerId`/`userId`/`portalId`; call `initialized({ isLoggedIn: true, isAvailable: true })`.
   - On `onDialNumber(payload)`: call the server `POST /api/dial` with the dial payload; on success call `outgoingCall({ externalCallId: <Yeastar call_id>, toNumber, createEngagement: false, dialingContext: payload, callStartTime })`. Then show status. Closing: `callEnded` / `callCompleted({ hideWidget: true })` without engagement, or simply let the user close it — builder to verify which SDK calls are needed so HubSpot creates **no** engagement (docs imply `createEngagement: false` does this; must be confirmed in testing).
3. **Server** — Netlify Functions (Node/TypeScript). **Ownership (decided by Jonathan):** the HubSpot developer account, the HubSpot app and the Netlify site are all owned by **CodeFever**, not JRVS; secrets live in CodeFever's Netlify environment. The widget URL is the CodeFever Netlify site (or a CodeFever subdomain) and must be settled before `hs project create`. One public endpoint, `POST /api/dial`:
   1. Validate the request (see Security).
   2. Resolve **who**: HubSpot owner → email via HubSpot Owners API (using the app's token) → Yeastar extension via `GET /openapi/v1.0/extension/search` matching `email_addr`. An optional override map (env var `EXTENSION_MAP`, JSON `{ "email": "1003" }`) wins over the email match.
   3. Resolve **what**: normalise the number to what the PBX outbound rules expect (E.164 → the format Linkus uses today; builder checks one existing outbound CDR in `cdrlog` for the format).
   4. Call `POST /openapi/v1.0/call/dial` with `caller` = extension, `callee` = number, `auto_answer: "no"`. Return `{ call_id }` or a readable error.
   - **Yeastar token handling:** `POST /openapi/v1.0/get_token` (Client ID/Secret as username/password); access token lives 30 min, refresh token 24 h; **max 8 valid tokens per API app**. The server must cache the token (Netlify Blobs) and refresh it via `refresh_token`, never fetch a new one per request. Every request sends `User-Agent: OpenAPI`.
   - IP restriction on the Yeastar API is optional; leave it off (Netlify IPs change) and rely on the checks below.

### Security (my call — please check)
The dial endpoint can make the company phone system call out, so:
- **Only numbers that exist on a HubSpot record can be dialled:** the server looks up the record from the dial payload (`objectId`, `objectType`) via the HubSpot API and only dials if the number matches one of that record's phone fields. This blocks toll fraud even if the URL leaks.
- The **caller extension is never taken from the browser**; it comes from the owner lookup on the server.
- **Destination allowlist on the server** (env var `ALLOWED_COUNTRY_CODES`, set to `32`: **Belgium only**, decided by Jonathan) and a block on premium/special ranges (e.g. Belgian 090x, 0900, 070, 077), because outsiders can put numbers on HubSpot records through forms and imports. *(builder-check finding; my call)*
- A simple rate limit per owner (e.g. 10 dials/minute). No reliance on `Origin`/`Referer`: the widget is served from our own host and the headers can be forged.
- Residual risk accepted: someone who forges a request could make a colleague's Linkus ring for a real HubSpot contact. Low impact.

### Configuration (env vars on Netlify, never in git)
`YEASTAR_BASE_URL` (e.g. `https://<name>.yeastarcloud.com`), `YEASTAR_CLIENT_ID`, `YEASTAR_CLIENT_SECRET`, `HUBSPOT_ACCESS_TOKEN` (app token), `HUBSPOT_PORTAL_ID=26056058`, optional `EXTENSION_MAP`.

PBX side: Integrations → API → enable, create Client ID/Secret. No event monitors needed for v1.

## Errors the user can see (Dutch)
- No extension found for you → "Je HubSpot-gebruiker is niet gekoppeld aan een Yeastar-toestel. Vraag de beheerder."
- Number not on the record → "Dit nummer staat niet bij dit contact."
- PBX/API down or token problem → "De telefooncentrale reageert niet. Probeer opnieuw of bel via Linkus."
- Yeastar `errcode` ≠ 0 → show `errmsg` with a generic Dutch prefix.

## Constraints
- Never commit secrets; `.env.example` only.
- Dutch UI text for staff.
- HubSpot calling apps appear for all users of the installed portal (no subset).
- Yeastar API: GET/POST only, HTTPS 443, rate limits undocumented.

## Left to the builder
- Exact SDK calls to end the widget session without creating an engagement (verify `createEngagement: false` in a test portal/test install before go-live).
- Whether the widget URL must be listed in `permittedUrls.iframe` in the project config.
- Number normalisation details (check existing CDRs).
- Widget styling (plain, readable; HubSpot-like).
- Test approach: unit tests for number normalisation, owner→extension resolution, token cache; manual end-to-end test with one extension.

## Sources
- Yeastar Make a Call: https://help.yeastar.com/en/p-series-cloud-edition/developer-guide/make-a-call.html
- Yeastar auth: https://help.yeastar.com/en/p-series-cloud-edition/developer-guide/get-access-token.html, refresh-access-token.html, authorization-rule.html
- Yeastar extension search: https://help.yeastar.com/en/p-series-cloud-edition/developer-guide/search-specific-extensions.html
- Yeastar enable API: https://help.yeastar.com/en/p-series-cloud-edition/developer-guide/enable-yeastar-p-series-pbx-api.html
- HubSpot Calling SDK: https://developers.hubspot.com/docs/api/crm/extensions/calling-sdk
- Yeastar HubSpot CRM integration: https://help.yeastar.com/en/p-series-cloud-edition/integrations/hubspot/hubspot-crm-integration-guide.html
