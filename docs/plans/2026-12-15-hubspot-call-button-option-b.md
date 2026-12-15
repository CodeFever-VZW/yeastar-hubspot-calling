# HubSpot Call button → Linkus Desktop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A HubSpot calling provider "Yeastar (Linkus)" whose panel hands the dialled number to Linkus Desktop through a `tel:` link, without HubSpot creating its own call record.

**Architecture:** One static panel page (HTML + a small JS bundle using `@hubspot/calling-extensions-sdk`) hosted on GitHub Pages in the CodeFever-VZW org, plus a project-based HubSpot app that registers the page as a calling extension. All logic is in pure functions (`phone.js`, `panel.js`) tested with `node:test`; the page only wires them to the SDK and the DOM. No server, no secrets.

**Tech Stack:** Node 26 / npm 11 (local), plain ES modules, esbuild (bundle), `node:test`, `@hubspot/calling-extensions-sdk`, HubSpot CLI (`@hubspot/cli`, latest), GitHub Pages via GitHub Actions.

**Spec:** `docs/specs/2026-12-15-hubspot-call-button-design.md` (fallback: `docs/specs/2026-12-15-hubspot-call-button-option-a-api-design.md`)

## Global Constraints
- Provider name exactly: `Yeastar (Linkus)`.
- HubSpot portal: `26056058`. App lives in **CodeFever's** HubSpot developer account; repo and Pages in GitHub org **CodeFever-VZW** (repo name `yeastar-hubspot-calling`, private repo is fine if Pages is allowed on the plan, otherwise public — it holds no secrets).
- `outgoingCall` is always sent with `createEngagement: false`. HubSpot must never create an engagement from this app.
- All user-facing text in Dutch, plain and friendly. Exact copy:
  - Calling: `Linkus belt nu {nummer}. Het gesprek loopt verder in Linkus.`
  - Retry link: `Opnieuw proberen`
  - Help: `Gebeurt er niets? Kijk of Linkus Desktop open is en sta 'Linkus openen' toe in Chrome.`
  - Idle: `Klik in HubSpot op Bellen om via Linkus te bellen.`
  - Bad number: `Dit nummer kan niet gebeld worden: {nummer}`
- No secrets in the repo. Anything account-related (HubSpot personal access key) stays in the HubSpot CLI's local config, which is git-ignored.
- Claude cannot sign in to HubSpot: steps marked **[Jonathan]** need the user.

## Review Focus
1. Numbers HubSpot passes with spaces, dots, dashes or brackets (`+32 (0)9 123 45 67`) → dial the clean E.164 form `+3291234567`, dropping the `(0)`.
2. Belgian national numbers without country code (`0470 12 34 56`) → `+32470123456`; HubSpot sometimes gives `countryCode` separately.
3. Empty / letters-only / extension-suffixed numbers (`+32 9 123 45 67 ext. 12`, `x12`) → show the bad-number message, do not open `tel:`, or strip the extension (decision: strip `ext`/`x`/`#` suffix and dial the main number).
4. A second click on Call while the panel is still open → opens a new `tel:` for the new number; no stale state.
5. Panel opened without HubSpot (direct visit to the Pages URL) → shows the idle text, no errors thrown.

---

### Task 1: Repo, number formatting

**Files:**
- Create: `package.json`, `.gitignore`, `README.md`, `src/phone.js`, `test/phone.test.js`

**Interfaces:**
- Produces: `toTelUri(rawNumber: string, countryCode?: string) -> { ok: true, e164: string, uri: string } | { ok: false, reason: 'empty' | 'invalid' }` in `src/phone.js`. `countryCode` is HubSpot's ISO code (e.g. `'BE'`); default `'BE'` → `+32`. Support only `BE`, `NL`, `FR`, `DE`, `LU`, `GB` prefixes in a small map; unknown code with a national number → `invalid`.

- [ ] **Step 1:** In the project folder: `git init`, `npm init -y`, set `"type": "module"`, script `"test": "node --test"`. `.gitignore`: `node_modules/`, `dist/`, `hubspot.config.yml`, `.env*`.
- [ ] **Step 2: Write failing tests** in `test/phone.test.js`:
  - `toTelUri('+32 9 123 45 67')` → `{ ok: true, e164: '+3291234567', uri: 'tel:+3291234567' }`
  - `toTelUri('+32 (0)9 123.45.67')` → e164 `'+3291234567'`
  - `toTelUri('0470 12 34 56')` → e164 `'+32470123456'`
  - `toTelUri('0470123456', 'NL')` → e164 `'+31470123456'`
  - `toTelUri('0032 470 12 34 56')` → e164 `'+32470123456'`
  - `toTelUri('+32 9 123 45 67 ext. 12')` and `'... x12'` and `'...#12'` → e164 `'+3291234567'`
  - `toTelUri('')`, `toTelUri('   ')`, `toTelUri(undefined)` → `{ ok: false, reason: 'empty' }`
  - `toTelUri('abc')`, `toTelUri('12')` (fewer than 6 digits) → `{ ok: false, reason: 'invalid' }`
- [ ] **Step 3:** `npm test` → FAIL (module not found).
- [ ] **Step 4:** Implement `toTelUri` in `src/phone.js`. Order: strip extension suffix (`/\s*(ext\.?|x|#)\s*\d+$/i`), remove `(0)`, `00` → `+`, drop everything but digits and a leading `+`, leading `0` → country prefix.
- [ ] **Step 5:** `npm test` → all pass.
- [ ] **Step 6:** Commit `add phone number to tel: uri formatting`.

### Task 2: Panel logic and page

**Files:**
- Create: `src/panel.js`, `test/panel.test.js`, `src/main.js`, `public/index.html`, `public/panel.css`, `scripts/build.mjs`
- Modify: `package.json` (deps `@hubspot/calling-extensions-sdk`, devDep `esbuild`; script `"build": "node scripts/build.mjs"`)

**Interfaces:**
- Consumes: `toTelUri` (Task 1).
- Produces: `createPanel({ sdk, openTel, render, newId }) -> { onReady(data), onDialNumber(payload) }` in `src/panel.js`.
  - `sdk`: object with `initialized(obj)`, `outgoingCall(obj)`, `callEnded(obj)`, `callCompleted(obj)` (the CallingExtensions instance).
  - `openTel(uri: string) -> void` — hand-off strategy (Task 3 picks it).
  - `render(state: { view: 'idle' | 'calling' | 'error', number?: string, uri?: string }) -> void`.
  - `newId() -> string` — external call id.
- Produces: `openTelStrategies: { iframe(uri), blank(uri), popup(uri) }` exported from `src/main.js`; strategy chosen by query param `?mode=` (default `iframe` until Task 3 decides).

- [ ] **Step 1: Write failing tests** in `test/panel.test.js` using fake `sdk`/`openTel`/`render` that record calls:
  - `onReady({})` → `sdk.initialized` called once with `{ isLoggedIn: true, isAvailable: true }`; `render` called with `{ view: 'idle' }`.
  - `onDialNumber({ phoneNumber: '+32 9 123 45 67', countryCode: 'BE' })` → `openTel('tel:+3291234567')` called once; `sdk.outgoingCall` called with an object where `createEngagement === false`, `toNumber === '+3291234567'`, `externalCallId === newId()` result, `dialingContext` is the payload; `render` called with `{ view: 'calling', number: '+3291234567', uri: 'tel:+3291234567' }`.
  - `onDialNumber({ phoneNumber: 'abc' })` → `openTel` not called, `sdk.outgoingCall` not called, `render({ view: 'error', number: 'abc' })`.
  - Two `onDialNumber` calls with different numbers → `openTel` called twice with each uri (Review Focus 4).
  - No test asserts `callEnded`/`callCompleted` yet — Task 3 decides those and adds the test.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement `createPanel` in `src/panel.js`.
- [ ] **Step 4:** `npm test` → pass.
- [ ] **Step 5:** Write `src/main.js`: instantiate `CallingExtensions` with `eventHandlers.onReady/onDialNumber` from `createPanel`; `render` writes the Global Constraints copy into `#status`, with the retry link as `<a href="{uri}">Opnieuw proberen</a>` and the help line; strategies:
  - `iframe`: create an `<a href=uri>` and `.click()` it.
  - `blank`: same with `target="_blank" rel="noopener"`.
  - `popup`: `window.open('', 'linkus', 'width=200,height=100')` then set its `location.href = uri` and close it after 1500 ms.
  Wrap SDK construction in try/catch so a direct visit outside HubSpot shows idle without throwing (Review Focus 5).
- [ ] **Step 6:** `public/index.html` loads `panel.css` and `dist/main.js`; `scripts/build.mjs` bundles `src/main.js` → `public/dist/main.js` (esbuild, `format: 'iife'`, minify).
- [ ] **Step 7:** `npm run build`, then serve `public/` locally (`npx serve public`) and open it in the browser pane: idle text visible, console has no errors. Calling `window.__panel.onDialNumber({phoneNumber:'+3291234567'})` from the console (expose `__panel` only when `?debug=1`) shows the calling text.
- [ ] **Step 8:** Commit `add calling panel`.

### Task 3: Hosting, HubSpot app, and the iframe spike

**Files:**
- Create: `.github/workflows/pages.yml`, `hubspot/` (project from the CLI template), `scripts/register-calling.mjs`, `docs/spike-results.md`
- Modify: `src/main.js` (default `mode`), `src/panel.js` + `test/panel.test.js` (end-of-call calls)

**Interfaces:**
- Consumes: built `public/` (Task 2).
- Produces: public widget URL `https://codefever-vzw.github.io/yeastar-hubspot-calling/` (or the Pages URL GitHub assigns); a HubSpot app id; the chosen `mode`.

- [ ] **Step 1:** Create repo `CodeFever-VZW/yeastar-hubspot-calling` with `gh repo create`, push. Workflow `pages.yml`: on push to `main`, `npm ci`, `npm test`, `npm run build`, upload `public/` with `actions/upload-pages-artifact`, `actions/deploy-pages`. Enable Pages (source: GitHub Actions). Verify: the URL shows the idle text.
- [ ] **Step 2: [Jonathan]** Install the HubSpot CLI (`npm i -g @hubspot/cli`) and run `hs account auth` against a **developer test account** created from CodeFever's HubSpot developer account.
- [ ] **Step 3:** `hs project create` (app, distribution restricted to specific accounts, static auth) in `hubspot/`. Required scopes: whatever the current calling-extension docs list (contacts + timeline per the SDK docs). If the CLI's current platform version lets the calling extension be declared in the project config, use that; otherwise `scripts/register-calling.mjs` calls `POST https://api.hubapi.com/crm/extensions/calling/2026-09/{appId}/settings` with `{ name: 'Yeastar (Linkus)', url: <widget URL>, width: 400, height: 300, isReady: false }`, reading credentials from env only. Add the widget URL to `permittedUrls.iframe` if the project config has that field. `hs project upload`; install into the test account.
- [ ] **Step 4: Spike [Jonathan + Claude].** On a test contact with a real number, click Call → "Call from" → Yeastar (Linkus), once per mode by changing the registered `url` to `…/?mode=iframe`, `?mode=blank`, `?mode=popup`. Record per mode in `docs/spike-results.md`: did Linkus open and dial, what prompts appeared, any console errors. Also record what the contact timeline shows after the call: **no** HubSpot-created call record allowed; Yeastar's journal entry expected (needs the PBX user re-linking done).
- [ ] **Step 5:** Decide: the first mode that dials without extra prompts becomes the default in `src/main.js`. If none works → stop and report; the fallback is option A (spec file named above).
- [ ] **Step 6:** Pin the end-of-call behaviour the spike showed works without creating an engagement (expected: `callEnded({ externalCallId })` then `callCompleted({ hideWidget: false })` with no `engagementId`, or nothing at all). Add a test in `test/panel.test.js` that asserts exactly those calls and that no call ever passes `createEngagement: true` or an `engagementId`. `npm test` → pass.
- [ ] **Step 7:** Commit `pick tel hand-off mode from spike` and push; Pages redeploys.

### Task 4: Go live in CodeFever's portal

**Files:**
- Create: `docs/handleiding-nl.md`
- Modify: `README.md`

- [ ] **Step 1:** `docs/handleiding-nl.md` (Dutch, one page): Linkus Desktop as default app for phone links (Windows: Standaard-apps → TEL; Mac: FaceTime → Instellingen → Standaard voor gesprekken), the 2-minute `tel:` test, choosing "Yeastar (Linkus)" under "Bellen vanuit" in HubSpot once, ticking "Altijd toestaan" in Chrome, what to do if nothing happens.
- [ ] **Step 2: [Jonathan]** Install the app in portal 26056058 (Distribution → Install). Set `isReady: true` (re-run `register-calling.mjs` or project config).
- [ ] **Step 3:** End-to-end check with one real user: click Call on a real contact → Linkus dials; after hang-up exactly one call record on the timeline (Yeastar's). Note result in `docs/spike-results.md`.
- [ ] **Step 4:** `README.md`: what it is, the URL, how to deploy, how to update calling settings, link to both specs. Commit `go live` and push.
