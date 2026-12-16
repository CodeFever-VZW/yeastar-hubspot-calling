# Yeastar (Linkus) calling for HubSpot

Makes HubSpot's **Call** button dial straight through Linkus Desktop, and has HubSpot log the call on the contact.

How it works: HubSpot loads a small panel (a static page) through its Calling Extensions SDK. When you click Call, the panel opens a `tel:` link, which Linkus Desktop picks up and dials. The panel asks HubSpot to create the call record (`createEngagement: true`) and closes it when you click **Gesprek afgerond** or hang up in HubSpot. There is no server and no secret in this repo.

- Panel: https://codefever-vzw.github.io/yeastar-hubspot-calling/ (modes: `?mode=iframe` default, `blank`, `popup`; `?debug=1` exposes `window.__panel`)
- HubSpot app: project `hubspot/`, app id 67035146, installed in CodeFever's portal 26056058
- Guide for colleagues (Dutch): [docs/handleiding-nl.md](docs/handleiding-nl.md)
- Design: [docs/specs/2026-12-15-hubspot-call-button-design.md](docs/specs/2026-12-15-hubspot-call-button-design.md) (parked API alternative: [option A](docs/specs/2026-12-15-hubspot-call-button-option-a-api-design.md))
- Test results: [docs/spike-results.md](docs/spike-results.md)

## Develop

```bash
npm install
npm test
npm run build   # bundles src/ into public/dist/main.js
```

## Deploy the panel

The panel is live for every colleague, so a push to `main` does **not** deploy. Release by starting the workflow by hand once `main` is tested:

```bash
gh workflow run pages.yml --ref main
```

The build writes `public/index.html` from `src/index.html` with a content hash on the script and stylesheet, so a release reaches colleagues within GitHub Pages' ~10-minute page cache.

## Update the HubSpot app

```bash
cd hubspot && npx hs project upload --account personal && npx hs project install-app --account personal
```

## Update the calling settings

The script only creates settings when HubSpot answers 404; any other error stops it. Needs the **developer API key of portal 26056058** (the account that owns the app; a test-account key gives `APP_NOT_OWNED_BY_PORTAL`). The portal is on HubSpot's EU servers. Run in your own terminal (not the Claude chat input, which can't take typed input); the key is read hidden and never stored. The command is for zsh, the Mac default; in bash use `read -s -p "Developer API key: " KEY` instead of `read -s "KEY?Developer API key: "`.

```bash
read -s "KEY?Developer API key: " && echo && HUBSPOT_API_BASE=https://api-eu1.hubapi.com HUBSPOT_APP_ID=67035146 HUBSPOT_DEVELOPER_API_KEY="$KEY" WIDGET_URL="https://codefever-vzw.github.io/yeastar-hubspot-calling/?mode=iframe" IS_READY=true node scripts/register-calling.mjs; unset KEY
```

`IS_READY=false` hides the provider from everyone; then test with the `localStorage` key `LocalSettings:Calling:CallingExtensions` in your own browser.

## Known limits

- Only calls started with HubSpot's Call button are logged; no duration or recording.
- The key goes in the URL (`?hapikey=`), because that is how HubSpot's calling-settings API takes a developer API key. The script never prints it.
- For a national number (`0470…`) the country comes from what HubSpot passes as `countryCode`, default Belgium.
- Yeastar's own call journal is rejected by HubSpot (`INVALID_OWNER_ID`). If it is fixed, switch one of the two off to avoid double records.
