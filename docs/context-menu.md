# Native contextual menu
Updated: 2026-11-03

## Current behavior

2026-12-02: the Coding list's long-press menu adds `Sort: Recent` / `Sort: Agent activity` (id 1005, before
`Font:`) while the bridge sends Orca's times (docs/session-list.md, Sort). A click selects the other order.

Beta1.0.21 adds Refresh sessions, New Session and Usage as native first-level
contextual actions on the sessions list only. Filter by Agent stays first in the
list. Reader/other pages omit custom actions. OS owns Display off, Brightness and
Close; simulator omits those slots, so G2 retention still needs confirmation.
75 tests/build pass; native simulator routes all three actions without agent launch.
User explicitly requested beta upload2026-11-03; beta channel1.0.21 verified.

## Latest user confirmation and requested revision

2026-11-02 user explicitly confirmed beta1.0.6 on physical G2 has Display off,
View options, Brightness and Close. The reported missing system rows below were
a Windows simulator difference, not a confirmed hardware regression. This also
confirms the user obtained1.0.6 despite the earlier phone-update/roster mismatch.

User requested renaming View options to Filter Agents and keeping the choices
inside the native bordered near-field popup. Display labels are renamed in
source/tests;56 tests/build pass. No new beta uploaded yet. Rechecked installed
and registry-latest SDK0.0.16 and official contextual-menu docs: MenuItemProperty
supports only itemName/itemID; selecting an action closes the popup. No nested
submenu, programmatic menu-open or optical-depth field exists. A solid border
on an ordinary app list would not make it a native near-field popup.

Asked user to choose supported alternatives: put each agent choice directly in
the native Menu, or retain Filter Agents > with the normal-distance filter page.
Do not silently change the requested menu layout or claim a simulated border
provides optical depth. Pending that choice, the installed beta remains1.0.6.

## Open regression report

2026-11-02 user supplied Windows simulator screenshots showing only View options
and reported that Display off/Brightness/Close existed before1.0.6. Asked whether
the controls are also missing on physical G2; not yet answered.1.0.5 had no
menuObject;1.0.6 declares only View options, following the documented additive
contract. The discrepancy remains unresolved. Do not claim the complete native
menu was simulator-verified, assume hardware retention from the docs, or add
nonfunctional copies of OS controls. No new beta/code change for this report yet.

## Implementation

Beta1.0.6 adds one first-level OS menu action, `View options >`, only to the
sessions-list page. Every session/reader/voice/other page omits menuObject, which
clears custom entries while preserving permanent OS controls.

Selecting View options closes the native overlay and opens an in-app list:

```text
<-
All Sessions ✓
Claude
Codex
[other providers represented in connected local Orca terminals]
```

Selection filters the existing session list and persists through SDK local
storage under view-provider. All Sessions is the default; ✓ marks the selected
option. A filter with no sessions shows zero sessions, not another provider's
sessions. Provider identity is Orca agentIdentity (for example OpenCode), not an
invented inference about which underlying model it uses. No provider is launched
or sent input by viewing/selecting a filter. New-session launch restrictions are
unchanged. Long provider rosters paginate instead of silently dropping options.

## OS-owned behavior and limits

The SDK exposes only custom first-level action labels/IDs. Display off, Brightness
and Close are permanent system slots, absent from the custom menu definition.
Display off uses real OS display-off behavior; Brightness uses the G2's native
brightness bar. We do not simulate these with blank pages or textColor changes.
Close is native exit. Its row/order/exit toast cannot be set through SDK0.0.16.
The exact requested Display off / View options / Brightness / Close ordering and
literal Orca Glass CLosed text therefore cannot be guaranteed by this plugin.
App display name was changed from Orca Glass Windows to Orca Glass in both
manifest and unpublished portal listing, so native naming uses Orca Glass.

Foreground enter/exit from opening/dismissing Menu is not app exit. The existing
reader and polling remain mounted; stale View options events inside a session
are ignored. Real SYSTEM_EXIT/ABNORMAL_EXIT cleanup remains unchanged.

## Verification

-56 tests, TypeScript/Vite build and doctor pass. Tests cover menu scoping,
  system-overlay events, discovered providers, persistence, check label,
  zero-match filter and restoring All Sessions, without real provider input.
- Official simulator0.9.5, desktop session1, Vite5173 demo mode: context_menu
  displays View options >; selecting it opens filter page. Codex selection
  visibly reduces list to one synthetic Codex session. Its reader has no custom
  View options entry when Menu is opened. Native-menu animations need about
  650ms to settle before screenshots. Screenshots under ignored .local/menu-*.
- Simulator draws only custom entries, not permanent firmware system slots.
  Thus native display-off, brightness bar, Close toast/order and ✓ glyph
  appearance remain G2 checks; payload checkmark is covered by app tests.
- Uploaded/promoted beta1.0.6 (46,466 bytes); beta channel verified. No public
  marketplace publication, real inference, Claude interaction or firmware change.

Reference: [official contextual-menu contract](https://hub.evenrealities.com/docs/build/contextual-menu).
