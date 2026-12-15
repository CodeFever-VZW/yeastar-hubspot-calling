# Spike results — HubSpot Call button via Linkus (2026-12-15)

Portal: CodeFever main account (26056058), app "Yeastar (Linkus)" installed, calling settings registered with `isReady: false` and opened through the `localStorage` override.

How to reach it: contact → **Call** → **Change provider** → **Yeastar (Linkus)**.

| Mode | Panel shows | Linkus dials | Prompts | Notes |
|------|-------------|--------------|---------|-------|
| `iframe` | yes | yes | Chrome "Open Linkus?" (can be set to always allow) | HubSpot also opened a tab saying "Yeastar (Linkus) doesn't use the calling window" |
| `blank` | not tested | — | — | not needed: `iframe` works |
| `popup` | not tested | — | — | not needed: `iframe` works |

Call record after the call: **none**. HubSpot created no record, as intended (`createEngagement: false`). Yeastar's journal entry is also missing, which matches the known `INVALID_OWNER_ID 45968876` error in the PBX log: the PBX extensions must be re-linked to active HubSpot users (PBX → Integrations → CRM) before Yeastar logs calls.

Decision: `iframe` stays the default mode. The panel sends no end-of-call events.
