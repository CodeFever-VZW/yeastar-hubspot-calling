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

## Update 2026-12-16

- Registered remote-only (`usesRemote: true`, `usesCallingWindow: false`): the extra calling-window tab no longer opens.
- Yeastar's call journal still fails after re-linking (`INVALID_OWNER_ID 64880036`, PBX log 20261216). Decision (Jonathan): the panel has HubSpot create the call record (`createEngagement: true`), closed with "Gesprek afgerond" or HubSpot's hang-up.
- Retest in portal 26056058 after deploy (Pages run 49771051316, app build #3): Jonathan reports it works, no extra tab.
- Went live 2026-12-16 10:23: calling settings set to `isReady: true` in portal 26056058 (run by Jonathan). Review fixes deployed in Pages run 49773237091.
