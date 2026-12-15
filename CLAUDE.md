# Orca Glass fork
Updated: 2026-12-02

Read the machine-level instructions first. This fork targets Windows desktop
Orca, the Even Realities Android app, and G2 glasses.

## Public repo: no private data in tracked files

This repo is public on GitHub (Eugene, 2026-11-30: scrub the current files; history keeps older text). In every
tracked file write no PC or tailnet names, IP addresses, personal or work mail addresses, local user paths, names
of people from his mail or chats, keys or pairing codes. Use the placeholders (the bridge PC, <pc>,
https://<pc>.<tailnet>.ts.net:8443, <exit IP>, %USERPROFILE%, %OneDrive%, <marker venv>); the real values
are in CLAUDE.local.md (gitignored, loaded by Claude Code; other agents read it when they need a value).
Tests and fixtures use invented people and example.com/example.org addresses.

## Explicit user constraint

Features in worktrees (Eugene, 2026-11-29: "I thought we were supposed to be doing these features in
work trees to reduce context usage"): the coordinator session does not build features or font work
in this checkout. Dispatch each one to an Orca worker in a child worktree (orchestration skill,
`worker-start --worktree new-child`), with a self-contained brief; the worker commits on its branch
and reports; the coordinator reviews, merges, uploads the beta and pushes. Small fixes to notes and
the release step itself stay here.

Agent choice: the Codex-only rule for new agent launches is CANCELLED (Eugene, 2026-11-27: "that
was just worth for before when I was running out of Claude usage"; "use whichever model is
appropriate"). Pick the agent and model per task.
Balance Codex, Cursor and Claude across worker launches (Eugene, 2026-12-04: "you can use codex, cursor, claude
in balance now, i'm at 3 days reset and 44% claude usage"; this replaces the 2026-12-03 Codex/Cursor-only week).
Spread the launches rather than defaulting to one agent; their commits carry their own Agent trailer.
Antigravity joins the mix (Eugene, 2026-12-10: "I have a antigravity ultra plan now. you can also delegate to it ...
balance it out"): `worker-start --agent antigravity` (CLI `agy`, signed in; `agy models` lists Gemini 4 and Claude
models). Check usage, the coordinator's own included, about once an hour in long sessions ("check the usage including
your own once an hour during long sessions") and send new workers to the agents with the most room: Orca's
`orca account list --json` -> `result.rateLimits` (Claude 5-hour and weekly, Codex weekly, Cursor monthly; never
print the account email) and `agy usage` (Antigravity, percent remaining). 2026-12-10 21:40 UTC: Claude 12% 5-hour /
39% weekly, Codex 3% weekly, Cursor 31% monthly, Antigravity 0%.
Video production also goes to Gemini (Eugene, 2026-12-15: "video goes to gemini"). Graphics go to Gemini (Eugene, 2026-12-11, after an A/B of two Rain Archive HUD builds: "Keep the gemini one, discard the
opus one. And use Gemini for graphics from now on, it's much much better"): visual and art work (HUD styles, concept
art, screenshots, rendering) goes to Antigravity on Gemini 4 Neon (`worker-start --agent antigravity --model
gemini-4-neon-xhigh` or `-high`), not Claude or Codex. Graphics workers send image previews to Eugene's Telegram as
they go, not only at the end; UI design work (phone Settings layout, grouping, labels) goes to Gemini too (Eugene,
2026-12-12: "you better send ui design type work to Gemini") (Eugene, 2026-12-11: "keep sending me image previews in telegram so i can steer
earlier"): `python %LOCALAPPDATA%\HudDesk\tg_send_file.py <png> "<caption>"` (bot credential from Windows Credential
Manager; prints only 'sent'). Bugs and features go to workers, not the coordinator ("send the news regression and
dimming to workers, don't do it here").
Stay in step with main (Eugene, 2026-12-12, "why does our code keep regressing?"): every worker brief says merge main at
the start and again before worker_done, make previews only from that merged tree, and keep one worker per area (file
set) at a time; the coordinator merges finished branches at once. Golden HUD images and CI on push guard the rest.
Task size picks the agent before usage does (Eugene, 2026-12-11, after the Cursor worker on Grok 4.7 256K reached 78%
context on the Markets settings redesign: "maybe opus would be a better worker ... or maybe a Gemini model with 1M"):
large, many-file tasks (UI redesigns across the nine i18n files, removals across app and bridge) go to Claude (Opus)
or Antigravity (Gemini, 1M context); Cursor and Codex get contained tasks.
2026-11-04 Eugene authorizes reading his
existing Claude sessions and user-initiated G2 numbered/voice input. Do not
autonomously prompt, launch or submit live Claude choices for tests. Use synthetic
fixtures for interaction tests. Historical upstream code grants no broader scope.

## Terminal policy

Eugene's explicit rule, 2026-11-03: run terminals inside this repo's Orca
workspace/worktree. This applies to every agent working here.

- Use the `orca-cli` skill and Orca-managed terminal tabs for interactive shells
  and long-running development processes: Vite, simulator, test fixtures and
  development helpers. Resolve the current worktree through Orca and target it
  explicitly; do not create a new checkout merely to run a process.
- Use named PowerShell (`pwsh.exe`) tabs, such as `Orca Glass Dev Server` and
  `G2 Simulator`. Reuse an appropriate existing tab or close its confirmed old
  process before replacing it; avoid duplicate servers/simulator instances.
- Do not launch separate cmd/PowerShell windows, ad hoc background shells or
  scheduled-task simulator instances. Do not use the legacy external-window
  simulator launcher as an agent without first adapting it to this policy.
- Verify terminal ownership, process startup and the relevant HTTP/automation
  endpoint before reporting success. Keep process output available in its tab.
- Short-lived reads, builds and tests may use execution tools without opening
  a persistent terminal. The already-authorized Windows bridge sign-in service
  remains a scheduled task; this rule does not remove automatic bridge startup.
- A specific later user request for another launch surface overrides this rule.

## Release policy (supersedes the 2026-11-03 visual review hold)

Eugene, 2026-11-10: "please just upload beta automatically from now on". After a
change passes `npm test` and the app build, bump `app/app.json`, run
`npm run beta:update -- "<changelog>"`, verify the beta channel, restore the
prototype build, then commit and push. Run `npm test` again AFTER the release edits and before the
upload: tests read app/app.json and store/ (2026-11-30: 1.0.118 changed supported_languages after the
test run and main c6a1205 failed tests/session-list.test.mjs until 3b99616). In the same release commit update `store/features.md`
(feature list, "Paste: what's new" starting with the version, and the description block plus
`store/description.txt` when a listed feature changed; `tests/store-features.test.mjs` checks
them). Eugene pastes from that file into Even Hub (2026-11-26). Do not wait for preview approval. This covers
the BETA channel only: public Even Hub publication still needs his explicit request.
When bridge/ changed, set BRIDGE_VERSION in bridge/version.mjs and LATEST_BRIDGE_VERSION in
app/src/bridge-version.ts to the release's app version (2026-12-04: self-hosters see 'Bridge update
available' from it; update-beta.mjs refuses otherwise; `--bridge-unchanged` only for an edit they can skip).
Bridge restarts no longer need his approval (Eugene, 2026-12-04: "you don't need to ask me about restarting
the bridge in the future"): after a release whose bridge part should go live, run `npm run bridge:restart`
(it checks ownership and health), check `/api/capabilities` bridgeVersion, and report it. Simulator or
render previews are still useful evidence: share them with the release report.

## Browser policy

User requires his dedicated agent browser for GitHub/Discord work, not restricted
work Chrome.2026-11-03 he explicitly designated the connected Eugene Chrome profile
with GitHub/Discord open. Confirm the dedicated profile from fresh browser inventory;
do not fall back to <work domain> because it has an existing logged-in tab.

## Current state

Work log: docs/worklog.md. Before you start, read its top entries. Record new work there (newest first, dated UTC,
facts) and update this section in the same commit.

Updated 2026-12-15 UTC from the newest worklog entries:
- 2026-12-15 UTC beta 1.0.365 (app only, bridge 1.0.364): opening animation shows on the G2; Orca board name.
- 2026-12-15 UTC worker boot-fix (Codex GPT-6, task `task_0534875612e1`, NOT merged) gives the G2
  opening animation a bounded handoff to the first screen and records the SDK results in Diagnostics
  and the bridge log. The delayed simulator reproduced zero acknowledgements before the old handoff
  and recorded nine with the fix. The guarded GIF went to Telegram. Physical G2 verification is open.
- 2026-12-15 UTC beta 1.0.364 (bridge 1.0.364): Coding Board (Orca workspaces); history scrubbed; bridge restarted.
- 2026-12-15 UTC worker orca-board (Codex GPT-6, task `task_9e525bdbabfe`, NOT merged) added Orca's
  workspace board to Coding on glasses and phone. The local pipe supplies lane names and order and the
  bridge validates status changes. The real Orca check was read-only. See `docs/session-list.md`.
- 2026-12-15 UTC worker private-styles (`task_b83c8702fe7c`, NOT merged): two unreleased styles moved to a private repository. Public builds offer seven styles. See `docs/hud-home/README.md` for the local library and public-only build option. Integration and the history scrub are with the coordinator.
- 2026-12-15 UTC 1.0.300 PUBLIC on Even Hub (Eugene published it); Finance entry 22 on v1.0.300 awaiting campaign eligibility review; GitHub release v1.0.300 published (tag at 4e6d481).
- 2026-12-15 UTC beta 1.0.363 (bridge 1.0.363): HUD Watch Love and Done reactions; bridge restarted.
- 2026-12-15 UTC beta 1.0.362 (bridge 1.0.362): HUD Watch pointing-up reaction; bridge restarted.
- 2026-12-15 UTC beta 1.0.361 (app only, bridge 1.0.360): seven released styles; two unreleased behind a developer switch.
- 2026-12-15 UTC worker offer-seven (Codex GPT-6, task `task_e312cb07deeb`, NOT merged) restored the seven
  styles from 1.0.300 with Vector Ledger as default. Help > Advanced can show Smoked Twin and Sodium Haze.
  The Finance publication uses approved 1.0.300 and the `store/screenshots/portal-1298/` gallery.
- 2026-12-15 UTC worker hosted-feasibility (task `task_562d6a63bad6`, NOT merged) documented a private Linux
  VPS trial, the headless Orca compatibility checks, OcuClaw's hosting model and source-access limits in
  `docs/hosted-feasibility.md`. The trial has not run.
- 2026-12-15 UTC beta 1.0.360 (bridge 1.0.360): HUD Watch quoted replies and reactions; bridge restarted.
- 2026-12-15 UTC worker watch-reply follow-up (task `task_57e0d0e4e758`, NOT merged) aligned the final two
  reaction keys (`😞`, `😢`) with HUD Watch and added reply and reaction capability flags to chat detail.
- 2026-12-15 UTC worker watch-reply (task `task_a5adf5128bb8`, NOT merged) added quoted chat replies and
  eight message reactions to the HUD Watch bridge. The `chatReply` and `chatReact` flags and write contract
  are in `docs/watch-api.md`. Integration and release are with the coordinator.
- 2026-12-15 UTC worker market-research (task `task_2ae4e2e5b846`, NOT merged) documented the G2 market,
  payment precedents, revenue scenarios and a priced demand test in `docs/market-research.md`.
- 2026-12-15 UTC beta 1.0.359 (app only, bridge 1.0.358): Vector Ledger and Capital Maven only; the Finance submission build (replaces 1.0.357).
- 2026-12-15 UTC worker free-set (task `task_7cc7d374b144`, NOT merged): prepared 1.0.359 for Finance with
  Vector Ledger by default and Capital Maven as the second HUD style. Verified both style pickers on the official
  G2 simulator and prepared the eight Demo images in `store/screenshots/portal-1359/`.
- 2026-12-15 UTC beta 1.0.358 (bridge 1.0.358): AI Chat engine Claude (workspace); bridge restarted.
- 2026-12-15 UTC worker ai-cowork (Codex, task `task_83676906c079`, NOT merged): Claude (workspace)
  uses a PC folder and one Claude Code session per chat. The phone shows the record, transcript folder
  and recent file names. Scratch verification and the connector settings are in docs/ai-chat.md and docs/worklog.md.
- 2026-12-15 UTC beta 1.0.357 (app only, bridge 1.0.351): Vector Ledger only (submission candidate for the Finance entry; 1.0.300 to be withdrawn by Eugene).
- 2026-12-15 UTC worker free-set (task `task_cc34c52f1bc3`, NOT merged): prepared 1.0.357 with Vector Ledger as
  the only offered HUD style. The Finance listing and eight Demo screenshots are in `store/`. Simulator checks
  confirmed the cold-start HUD, glasses menu and phone Settings. The coordinator handles submission.
- 2026-12-15 UTC worker iris-compare (Antigravity Gemini 4 Neon, task `task_ad84429a388e`, NOT merged):
  [docs/iris-ocuclaw-comparison.md](docs/iris-ocuclaw-comparison.md) compares IRIS (v2.1.616) and OcuClaw (v2.2.1)
  against HUD Desk from all 25 exported screenshots and public docs, with a grouped gap table, architectural plans
  (including ChatGPT/Claude Chrome sync + MCP, Modes/live cues, and expanded `"Hey Even"`), pricing/Pro-gating
  takeaways, and a ranked Top 5 next-build list. Research only; open: coordinator review and merge.
- 2026-12-15 UTC worker upstream-prd (task `task_e2c5619cc20b`, NOT merged): `docs/clean-room/upstream-prd.md`
  specifies the independent rewrite, and `docs/clean-room/upstream-inventory.md` maps all 2,080 attributed lines
  and the matching image at `6052e2e`. Independent implementation and the copyright decision are open.
- 2026-12-15 UTC worker premium-research (task `task_4e5b0807bb48`, NOT merged): docs/premium-styles-research.md
  records the Even Hub policy and payment research, repository options, and 2,080 upstream-attributed text lines
  plus one identical binary at `d7fa22e`. Open: Even's review position on the proposed HUD pack.
- 2026-12-15 UTC beta 1.0.356 (app only, bridge 1.0.351): head motion moves only the wings, full roll, Calibrate by the switch.
- 2026-12-15 UTC worker head-motion (task `task_0b5e3df77faf`, NOT merged): Sodium Haze moves only the
  centre wings with pitch and full-circle roll. Calibration lives beside the switch and guides nine steps
  with 30° tilt targets and live progress. Simulator and physical G2 status are in docs/head-motion.md.
- 2026-12-15 UTC beta 1.0.355 (app only, bridge 1.0.351): head-motion HUD fixed, with status under the switch.
- 2026-12-15 UTC worker head-motion (Codex GPT-6.2 Sol, task `task_32d1bf458e81`, NOT merged): Sodium Haze
  starts with the measured G2 mapping, restores saved probe calibrations, and shows IMU status and activity.
  Simulator injection verified both probe orderings and restart. The updated flow awaits a physical G2 check.
- 2026-12-14 UTC beta 1.0.354 (app only, bridge 1.0.351): Sodium Haze ladder tags, rolling wings, Daylight pointer.
- 2026-12-14 UTC worker sodium-haze-2 follow-up (Antigravity Gemini 4 Neon, task `task_43736af9fc02`, NOT merged): built
  Sodium Haze Option A top-cap ladder tags, pitch-only side ladder pointers (no horizontal drift), midline default
  centre wings with smoothed `±25°` artificial-horizon roll rotation (`app/src/imu.ts` `MotionOffset.roll`), and the
  4th centre slot **Centre pointer** (`pointer`, 21 slots, default new catalogue field `sun.progress` "Daylight" in 9
  languages — sweeps sunrise→noon→sunset along the 16-tick crown, parks dimmed left at night, hides when weather is
  missing, never moved by head motion). Verified in official G2 Simulator `0.9.5` (20 guarded flattened captures,
  `keepClear = 0`, Dim-14 `L1 = 0`; rotating wings strip & full HUD board sent to Telegram), `tsc && vite build`, and
  full suite (`2,195` passed, `2` skipped, `0` failed). Open: physical G2 check and coordinator merge.
- 2026-12-14 UTC beta 1.0.353 (app only, bridge 1.0.351): Sodium Haze Centre gauge (time, date, battery).
- 2026-12-14 UTC worker sodium-haze-2 (Antigravity Gemini 4 Neon, task `task_ab8803383550`, NOT merged): split Sodium
  Haze's lower compass arc into an independent **Centre gauge** slot (`gauge`, `kind: 'arc'`, `group: 'centre:gauge'`,
  default `battery.glasses`, 20 slots, 9-language `hudElGauge` Settings labels, tucked fixed-size value readout, signed
  center-zero fill for `%` moves, empty arc with zero fake fill on missing data, crisp Night/Dim-14, fixed arc size
  across Normal/Large/Larger; preserves merged `head-motion` offsets on `main` `9a139da`). Verified in official G2
  Simulator `0.9.5` (8 guarded flattened captures, `keepClear = 0`, Dim-14 `L1 = 0`), `tsc && vite build`, and full
  suite (`2,192` passed, `2` skipped, `0` failed). Sent Part 1 preview, simulator board, and Part 2 side-ladder label
  mockups (`A`/`B`/`C`, mockups only) to Telegram. Open: Eugene's Part 2 ladder label pick, physical G2 check, and
  coordinator merge.
- 2026-12-14 UTC beta 1.0.352 (app only, bridge 1.0.351): Head motion test in Diagnostics; Sodium Haze head-motion test switch.
- 2026-12-14 UTC worker head-motion (Codex GPT-6.2 Sol, task `task_f2ed9088f79c`, NOT merged): added a
  seven-pose G2 head-motion probe and an optional Sodium Haze motion HUD. The official simulator rejected
  native IMU control. Synthetic reports verified the display flow. Physical G2 calibration is open.
  See docs/head-motion.md.
- 2026-12-14 UTC beta 1.0.351 (bridge 1.0.351): Hey Even custom agent test (read-only) on the PC bridge; bridge restarted.
- 2026-12-14 UTC worker even-agent (Codex GPT-6, task `task_bbfee61abe62`, NOT merged): private Hey Even
  pilot reads Beeper and Gmail with a dedicated revocable key. Local fixture checks passed. Setup and on-device
  checks are in docs/even-agent.md.
- 2026-12-14 UTC beta 1.0.350 (app only, bridge 1.0.334): new HUD style Sodium Haze.
- 2026-12-14 UTC worker sodium-haze (Antigravity Gemini 4 Neon, task `task_3f60f36afef8`, NOT merged): built ninth HUD
  style **Sodium Haze** (`sodium-haze`, approved Option A — Collimated Haze; Option B kept as image only) with top
  heading compass + minute/value progress ring, mirrored side tick ladders + caret readouts, numeric trios with
  chevrons, inverted unread alert pill, bottom-centre bracketed module tick-strip, and bottom-left ringed dial framing
  the shared `fine-2` spinning Frosted Iris (19 swappable slots, 9-language Settings labels, Night/Dim-14 crisp via
  `hud-crisp.ts`, Normal/Large/Larger text sizes, `weather.summary` fitting, `0` lit `keepClear`,
  [docs/hud-home/styles/sodium-haze.md](docs/hud-home/styles/sodium-haze.md)). Verified in official G2 Simulator `0.9.5`
  on merged `main` `a734749` (28 flattened captures + guarded 25-frame GIF sent to Telegram labelled simulator speed;
  `Dim-14 L1 = 0`, `keepClear = 0`, 6-step swipe verified), re-verified on merged `main` `a604941` (`tsc`, app build,
  HUD & full suite). Open: physical G2 check and coordinator merge.
- 2026-12-14 UTC worker even-agent-research (Codex, task `task_a2bf8c0adaa1`, NOT merged): documented Even AI's private
  Custom Agent protocol and Chesly's no-PC API. Propose a read-only tailnet pilot first. Chesly needs installed WebView
  validation and vendor answers on authorization and public distribution. See docs/even-ai-agent-and-chesly.md.
- 2026-12-14 UTC beta 1.0.349 (app only, bridge 1.0.334): Temperature and conditions field and Weather cluster.

- 2026-12-14 UTC worker wx-combined (Codex GPT-6.2 Sol, task `task_211fde2d9091`, NOT merged): HUD readouts can
  show temperature with conditions in the selected unit. The separate two-row Weather cluster fits the top-right
  readouts in Vector Ledger and Capital Maven and uses Open-Meteo's hourly rain probability. Demo previews sent
  to Telegram. The coordinator merge and physical G2 check remain open.
- 2026-12-14 UTC beta 1.0.348 (app only, bridge 1.0.334): Prism Chassis Jarvis iris below the dock.
- 2026-12-14 UTC worker cm-iris (Codex GPT-6.2 Sol, task `task_8b728b603061`, NOT merged): Prism Chassis option B
  places the fixed Frosted Iris below the module dock in `fine-2` and sends the steady `fine-3` caption on text
  changes. The Messages drawer keeps all three rows. Guarded Off/Subtle/Full simulator captures passed and
  the Full clip went to Telegram. Open: physical G2 validation and coordinator merge.
- 2026-12-14 UTC beta 1.0.347 (app only, bridge 1.0.334): fixed bottom-left Jarvis iris in five more styles.
- 2026-12-14 UTC worker boot-jarvis (Antigravity Gemini 4 Neon, tasks `task_c333f079b8c6` / `task_6983f06f9079`, NOT merged): added an original
- 2026-12-14 UTC beta 1.0.346 (app only, bridge 1.0.334): Jarvis opening animation beside Starting HUD Desk.
- 2026-12-14 UTC worker cm-iris (Codex GPT-6.2 Sol, task `task_caf558a81255`, NOT merged): built approved
  Smoked Optics option A with a fixed Frosted Iris in the last message rows and all five usage bars above it.
  The Day wash and Night/Dim-14 outline remain visible. Guarded strip and GIF sent to Telegram.
  Full suite passed 2,162 with two skipped on merged startup code. Open: physical G2 check and coordinator merge.
- 2026-12-14 UTC worker cm-iris (Codex GPT-6.2 Sol, task `task_caf558a81255`, NOT merged): Prism Chassis A/B
  sheet compares the whole Messages drawer with a caption below the dock. In B, only the `fine-2` iris needs
  per-frame writes. Telegram sheet sent. Open: choose A or B before app integration.
- 2026-12-14 UTC worker cm-iris (Codex GPT-6.2 Sol, task `task_caf558a81255`, NOT merged): Vector Ledger now keeps
  the Normal iris anchor when switching text sizes. Message-count tests passed and the Vector Ledger golden is
  byte-identical.
- 2026-12-14 UTC worker cm-iris (Codex GPT-6.2 Sol, task `task_caf558a81255`, NOT merged): Smoked Optics mockup
  compares three placements in the lower-left frosted pane in Day, Night and Dim-14. Telegram sheet sent.
  App integration waits on the design choice.
- 2026-12-14 UTC worker cm-iris (Codex GPT-6.2 Sol, task `task_caf558a81255`, NOT merged): Prism Chassis mockup
  fills the projected lower-left drawer with a 32 px iris and caption in Off/Subtle/Full. Telegram sheet sent.
  App integration waits on the design choice.
- 2026-12-14 UTC worker cm-iris (Codex GPT-6.2 Sol, task `task_caf558a81255`, NOT merged): Smoked Twin's fast band
  uses the shared animated Frosted Iris. Guarded simulator captures confirmed visible idle rotation and fair slow-band
  writes. Legacy `phase` callers still animate. Open: physical G2 check and coordinator merge.
- 2026-12-14 UTC worker cm-iris (Codex GPT-6.2 Sol, task `task_caf558a81255`, NOT merged): Veil Meridian Jarvis
  moves to the bottom-left message rows. Caption follows the Off/Subtle/Full perspective, and the fixed iris
  stays unwarped. Guarded simulator strip and GIF went to Telegram. Open: physical G2 check and coordinator merge.
- 2026-12-14 UTC worker cm-iris (Codex GPT-6.2 Sol, task `task_caf558a81255`, NOT merged): Phosphor Strata keeps a
  fixed Frosted Iris in the lower-left Messages panel and preserves its Day fill and Night outline. Guarded
  simulator strip and GIF went to Telegram. Open: physical G2 check and coordinator merge.
- 2026-12-14 UTC worker cm-iris (Codex GPT-6.2 Sol, task `task_caf558a81255`, NOT merged): Archival Index Jarvis
  moves to fixed Blex Mono message rows with the shared Frosted Iris and `fine-2` animator. Guarded Day, Night
  and Dim-14 frames and a new-message GIF went to Telegram. Open: physical G2 check and coordinator merge.
- 2026-12-14 UTC worker cm-iris (Codex GPT-6.2 Sol, task `task_caf558a81255`, NOT merged): Capital Maven Jarvis moves
  to the bottom-left message rows, with the Frosted Iris, matching Blex Mono text and the shared `fine-2` animator.
  The latest message row yields in idle, and the last two yield while active. Day, Night and Dim-14 simulator frames
  and GIF passed the flattened-capture guard. The corrected Telegram clip shows a message arriving while the iris
  keeps its fixed position. Open: physical G2 check and coordinator merge.
- 2026-12-14 UTC worker boot-jarvis (Antigravity Gemini 4 Neon, task `task_c333f079b8c6`, NOT merged): added an original
  Jarvis opening animation on G2 startup (`app/src/boot-jarvis.ts`, `app/src/main.ts`, `app/index.html`, 9 languages).
  Confirmed `"Starting HUD Desk"` comes from the Even app / firmware pre-WebView launch screen (SDK `0.0.16` and
  `app.json` expose no API for it; simulator `pre-startup` = `0` lit px). Sent 3 original concepts to Telegram first
  (**01 Aperture Assembly**, **02 Wireframe Resolve** default, **03 Signal Fold**); kept `CreateStartUpPageContainer`
  unchanged (2 native text containers), rebuilding once during paired cold connect into a 3-container lockup
  (`boot-jarvis` `144 × 96` `<= 192 × 96` beside native `Starting HUD Desk` + `Connecting…`) in parallel with connecting
  so startup is not slowed (`maxConcurrent = 1`, immediate cancel on first screen, crisp solid `L2` at Extra dimming 14
  & `L12` Night, **Settings → Glasses display → Opening animation** default on, 9 languages). Verified in official G2
  Simulator `0.9.5` on `main` `aefc76a` (27 flattened PNGs + 16-frame GIF verified & sent to Telegram labelled simulator
  speed; OFF vs ON sim start-to-first-screen: 50 ms net `107.4` vs `103.5 ms`, 400 ms net `449.3` vs `447.7 ms`, 800 ms
  net `884.8` vs `844.0 ms`), `tsc`, Vite build, and full `npm test` (`2,151 passed, 2 skipped, 0 failed`); documented
  in [docs/g2-animation.md](docs/g2-animation.md). Open: physical G2 BLE check, coordinator merge.
- 2026-12-14 UTC worker vl-iris follow-up (Antigravity Gemini 4 Neon, task `task_a54df69538af`, NOT merged): fixed the
  flat-green simulator GIF / raw PNG capture bug (Even Hub Simulator 0.9.5 `/api/screenshot/glasses` encodes waveguide
  intensity in RGBA alpha over solid `(0, 255, 0)` RGB; PIL `.convert("RGB")` dropped alpha without compositing onto
  black). Added guarded capture scripts (`scripts/proto-vl-iris.mjs`, `scripts/vl-iris-fixture.mjs`) that flatten every
  PNG onto `#000000`, reject single-colour/blank/static frames on both PNGs and decoded GIF frames (unit-tested in
  `tests/hud-vl-jarvis-anim.test.mjs`), re-verified official G2 Simulator 0.9.5 on `main` `9ec3af9` (39 flattened PNGs:
  Day 10 distinct levels / `6,434` lit px / `76–100` iris px diff/frame; Night & Dim-14 `6,258` lit px / `79–92` iris px
  diff/frame; decoded 19-frame GIF verified `171–216` iris px diff/frame), and sent corrected full HUD, strip, and GIF
  to Telegram noting the earlier flat-green mistake. Open: coordinator merge.
- 2026-12-14 UTC beta 1.0.345 (app only, bridge 1.0.334): Vector Ledger spinning frosted iris for Jarvis.
- 2026-12-14 UTC worker vl-iris (Antigravity Gemini 4 Neon, task `task_7923c52dead3`, NOT merged): added the spinning 3D
  ~18 px **Frosted Iris** 6-blade hexagonal optical aperture (`app/src/hud-home/styles/frosted-iris.ts`) to normal
  Vector Ledger's bottom-left MSG-row Jarvis home (`fine-2` only, `0 px` in `keepClear`; Capital Maven & other styles
  unchanged) beside `Jarvis: listening` + animated dots (`.`–`.....`) at `10°/frame` idle / `18°/frame` wake+live with
  3D tilt+precession and `0°` settled lock on command landing (`0` lone `L1` px at Extra dimming 14 & Night via
  `hud-crisp.ts`). Extended `createHudJarvisAnimator` backward-compatibly with `startLoop`/`stopLoop`/`queueInterleaved`
  for 1-for-1 fair interleaving of other quadrants within `<= 2` frames (`maxConcurrent = 1`), added **Settings → Hey
  Jarvis → Animate idle Jarvis mark** (default on, 9 languages), and paused spinning when the glasses screen is off or
  the HUD hides. Official G2 simulator 0.9.5 Day/Night/Dim-14 frame strip & 145 ms/frame animated GIF (labelled
  simulator speed) sent to Telegram; `tsc`, Vite build, and full `npm test` passed on merged `main` `64ce2bb`;
  documented in [docs/g2-animation.md](docs/g2-animation.md). Open: physical G2 check, merge, and beta release.
- 2026-12-14 UTC beta 1.0.344 (app only, bridge 1.0.334): new HUD style Smoked Twin (thin fast and slow bands).
- 2026-12-14 UTC worker smoked-twin (Antigravity Gemini 4 Neon, task `task_02d6a0eae5a7`, NOT merged): implemented the
  eighth HUD style **Smoked Twin** (`smoked-twin`, track 2, `twoBand: true`) — thin two-band Smoked Optics HUD (`hud-fast`
  `192 × 40` = `7,680 B` + `hud-slow` `288 × 60` = `17,280 B` = `24,960 B` `-85.0%` vs 4 quadrants, 3 containers total,
  `188 px` clear centre, `85.7%` clear glass Day / `97.6%` Night & Dim-14 with `0 L1 px`), 6 wide horizontal Smoked Optics
  capsule bars (`SPX`, `NDX`, `NYSE`, `CL 5H`, `CX 1W`, `G2`; dropped `HSI`, `CL 1W`, `CR MO` from defaults, all 13 slots
  swappable, inline msg/code unread badges, 0 lists), `~8 fps` (`125 ms`) `hud-fast`-only animator for module orb glide &
  Hey Jarvis with Slow-band deferral, 3 original Jarvis presences (**Frosted Iris** default, **Prism Gyro**, **Optical Wave**),
  and 9-language **Band layout** + **Jarvis look** Settings pickers (existing 7 styles & goldens untouched). Verified on
  merged `main` `02fed1b` in official G2 Simulator 0.9.5 (desktop IPC: first paint `12.95 ms`, Fast `3.75 ms/frame`, Slow
  `8.6 ms/frame`, Slow deferred=`0`/drained=`1`), sent previews + simulator boards to Telegram, documented in
  [docs/hud-home/styles/smoked-twin.md](docs/hud-home/styles/smoked-twin.md), and passed `tsc && vite build` + full
  `npm test` (`2,140 passed, 2 skipped, 0 failed`). Open: physical G2 check and merge.
- 2026-12-14 UTC worker hud-visboard (Antigravity Gemini 4 Neon, task `task_ba9a80feb81c`, NOT merged): free pre-G2 visual
  development board for the next aviation / Blade Runner / cyberpunk HUD family (**01 Kestrel Telemetry**, **02 Nocturne
  Spinner**, **03 Meridian Aperture**, **04 Signal Monolith**) — free-width top/bottom bands, real fills/gradients/textures/depth
  (smoked glass, radar sweeps, CRT scanlines, inverted knockouts, feathered curved optics, 45° louver hatching, pixel-stepped
  sparkline, gradient-decay slabs), and Jarvis as centrepiece with four original rotating 3D wireframe marks (**Collimated
  Astrolabe**, **Isometric Chrono-Tessera**, **Toroidal Helix Holo-Dome**, **Geodesic Holo-Prism**) + 4-stage Wake/Listen/Think/Answer
  storyboards synthesized from Eugene's 20 references (mood only, zero copied assets). Sent all 9 sheets to Telegram as generated;
  exported all PNGs + linked & single-file offline HTML boards (`vis-dev-2-board.html`, `HUD-Desk-Vis-Dev-2-Board.html`) to
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD vis-dev 2\`; documented in [docs/hud-home/visboard-2.md](docs/hud-home/visboard-2.md).
  No app code or G2 distillation. Open: Eugene's direction/hybrid pick and merge.
- 2026-12-14 UTC worker twin-band-concepts follow-up (Antigravity Gemini 4 Neon, task `task_48b8eba1ad55`, NOT merged):
  added original `1 px` rotating wireframe Jarvis marks (zero OcuClaw octahedron/orbit: **Option A Tumbling Tri-Prism**,
  **Option B Tri-Ring Gyroscope**, **Option C Spinning Hex Lattice**, plus **04 Tachy Wireframe Cube**; slow idle spin →
  wake expand → live spin → settled lock, verified solid `L2` / `L1 = 0` at Dim-14) across all concepts + standalone
  mark options sheet (`00b-jarvis-wireframe-marks.png`), and added **05 Wing Canopy** (OcuClaw-style 3-box full-width
  top band `144+288+144` with only dead-centre `288×88` Fast Core redrawing + centred `288×56` bottom keel = 4 boxes,
  `66.8 KB` `-59.7%`, `0 px` in `keepClear`, Hero Tri-Ring Gyroscope). Sent mark options sheet, 5-concept contact sheet,
  and all 5 boards to Telegram; exported all PNGs & offline HTML gallery to
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD twin-band concepts\`; updated
  [docs/hud-home/twin-band-concepts.md](docs/hud-home/twin-band-concepts.md). Open: Eugene's layout + mark pick and merge.
- 2026-12-14 UTC worker twin-band-concepts (Antigravity Gemini 4 Neon, task `task_a69dc8777135`, NOT merged): four
  original aviation / Blade Runner / cyberpunk twin-band HUD concepts (`01 Vector Canopy`, `02 Spinner Deck`, `03 Meridian
  Reticle`, `04 Cyber Tachymeter`) — strictly 2 centred boxes (`Slow 288×88` with 7 swappable dials, 1–2 bars, msg/code
  icons, time/date/weather + `Fast <=192×60` at `~8.1 fps` with module selector & Hey Jarvis; 2 Slow-Top/Fast-Bottom, 2
  Fast-Top/Slow-Bottom; `35.7–36.9 KB` total `-78%`, `0` fills, `0` native text, `0 px` outside boxes or in `keepClear`,
  verified `hud-crisp.ts` Dim-14 solid `L2`, `L1 = 0`). G2 contact sheet + 4 per-concept boards sent to Telegram and
  exported to `%OneDrive%\Documents Personal\HUD Desk exports\HUD twin-band concepts\`; specs in
  [docs/hud-home/twin-band-concepts.md](docs/hud-home/twin-band-concepts.md). Open: Eugene's pick and merge.
- 2026-12-14 UTC beta 1.0.343 (app only, bridge 1.0.334): usage labels show their reset period in every style.
- 2026-12-14 UTC worker usage-labels (Codex GPT-6.2 Sol, task `task_85484a121d11`, NOT merged): all seven HUD
  styles use the shared provider and reset interval labels. Archival Index's official simulator screenshot went to
  Telegram. [Usage label catalogue](docs/hud-home/README.md#field-catalogue)
- 2026-12-14 UTC worker minimal-hud-concepts (Antigravity Gemini 4 Neon, task `task_1a98b2d745fd`, NOT merged): six
  original minimalist 3-box HUD concepts (`01 Twin Bracket`, `02 Quiet Monolith`, `03 Horizon Slit`, `04 Sidecar Dial`,
  `05 Whisper Margin`, `06 Dual Shard`) — 2 small static boxes + 1 animated `<= 192×96` box (`~8 fps`, `33.7–43.8 KB`
  total `-74%` to `-80%`, `0` native text, `0 px` outside boxes or in `keepClear`, verified Extra dimming 14 crisp
  strokes). Contact sheet + 6 per-direction boards sent to Telegram and exported to
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD minimal concepts\`; specs in
  [docs/hud-home/minimal-concepts.md](docs/hud-home/minimal-concepts.md). Open: Eugene's pick and merge.
- 2026-12-14 UTC beta 1.0.342 (app only, bridge 1.0.334): crisp deep-dimming HUDs; Fast HUD trial removed; L1-L4 level chart.
- 2026-12-14 UTC worker hud-corrupt follow-up (Codex GPT-6.2 Sol, task `task_98f52d5b7693`, NOT merged):
  Night mode and Extra dimming 10–14 draw all seven HUDs and their Jarvis captions as a solid pixel mask.
  The G2 display test ends with a labeled L1–L4 comparison. [Measurements and display test](docs/g2-animation.md)
- 2026-12-14 UTC worker remove-fast-hud (Codex GPT-6.2 Sol, task `task_be4415bab511`, NOT merged): removed the Fast HUD
  trial. A saved opt-in opens the four-quadrant Vector Ledger. The trial measurements are archived in
  [docs/hud-home/fast-vector-ledger.md](docs/hud-home/fast-vector-ledger.md).
- 2026-12-14 UTC beta 1.0.341 (app only, bridge 1.0.334): deep dimming and Night outlines clean; Jarvis matches the theme; one image write at a time.
- 2026-12-14 UTC worker hud-corrupt (Codex GPT-6.2 Sol, task `task_7bd97be6bf03`, NOT merged): fixed Extra dimming 14's
  L1-only pixel output with a shared luminance curve, continuous Prism Chassis Night outlines, and theme-matched Jarvis ink.
  HUD Desk now waits for one SDK image acknowledgement at a time, including across Jarvis, page rebuilds and battery polls.
  Demo histograms, before/after Telegram boards and G2 simulator checks cover all seven styles. Physical G2 verification is open.
- 2026-12-14 UTC beta 1.0.340 (app only, bridge 1.0.334): Vector Ledger Jarvis in the MSG rows with an opening animation.
- 2026-12-14 UTC worker fast-vl2 (Antigravity Gemini 4 Neon, task `task_073cdcae7bd9`, NOT merged): moved normal **Vector
  Ledger**'s Jarvis home into the last 1–2 rows of the bottom-left `MSG` list strictly inside `fine-2` (`x=10..188`,
  exact list font & pitch across Normal/Large/Larger, zero popup/box, `0 px` in `keepClear`; Capital Maven, other 5
  styles & Fast HUD trial v1 untouched) — 1-row idle listening (Row 7, leaves rows 1–6 free), 2-row active (`JARVIS ──── LIVE`
  hairline + words, rows 6–7 yield and restore on close), and 5-pose `fine-2`-only opening animation (`1 × 288×144` =
  `41,472 B`/frame `-50%`, `145 ms` pace `~6.8 fps` on G2) via `createHudJarvisAnimator` (deferring/coalescing other
  quadrants, dropping stale frames, always landing final frame, superseding on new input). Official G2 simulator 0.9.5
  verification board on merged `main` `37ac7b0` sent to Telegram ([docs/g2-animation.md](docs/g2-animation.md)); `tsc`,
  Vite build, `tests/hud-vl-jarvis-anim.test.mjs`, and full suite (`2,103 passed, 2 skipped` + `3/3` standalone
  `antigravity.test.mjs` = `2,106 passed, 2 skipped, 0 failed`) passed. Open: physical G2 check, merge, and beta release.
- 2026-12-14 UTC beta 1.0.339 (app only, bridge 1.0.334): background Battery log for Jarvis drain.
- 2026-12-14 UTC worker battery-log (Codex GPT-6.2 Sol, task `task_744dd6cd0c7b`, NOT merged):
  Settings → Hey Jarvis → Battery log (off by default), 14 days of phone-local readings, and three battery drain
  estimates with measured hours in Diagnostics. Official simulator verified opt-in, retention and aggregate copy.
  Phone preview sent to Telegram with invented readings. The physical battery comparison remains open. See [docs/wake-word.md](docs/wake-word.md).
- 2026-12-14 UTC beta 1.0.338 (app only, bridge 1.0.334): Fast HUD (trial) for Vector Ledger.
- 2026-12-14 UTC beta 1.0.337 (app only, bridge 1.0.334): G2 display speed test in Diagnostics.
- 2026-12-14 UTC worker hud-retile (Antigravity Gemini 4 Neon, task `task_c7b2ca72443e`, NOT merged): opt-in **Fast HUD
  (trial)** for Vector Ledger (`app/src/hud-home/fast-vector-ledger.ts`, Settings > HUD home toggle, 9 languages, off by
  default; other 6 styles & default path untouched) — 3 static art boxes (`64,440 B` once) + 1 animated rail box
  (`6,448 B`, ~4.7 fps ball glide) + 7 native text slots + 1 capture (`12/12`, `0` overlap with `keepClear`, `checkPage`
  clean). Simulator 0.9.5 side-by-side + container map sent to Telegram (`165,888 -> 70,888 B` first paint, `0 img` on
  clock/price/list updates; simulator faster than BLE; see [docs/hud-home/fast-vector-ledger.md](docs/hud-home/fast-vector-ledger.md)).
  `tsc`, Vite build, full suite (`2,092 passed, 2 skipped` on `e6e3730`), and 542 focused tests on merged `main`
  `be8e003` passed. Open: physical G2 check, merge, and beta release.
- 2026-12-14 UTC beta 1.0.336 (app only, bridge 1.0.334): Jarvis fixed slot in the text-page status bar.
- 2026-12-14 UTC worker g2-animation round 2 (Codex GPT-6.2 Sol, task `task_550902dd3cb2`, NOT merged):
  [stock SDK source comparison and G2 display speed test](docs/g2-animation.md) in Settings → Help → Advanced →
  Diagnostics. All ten cases, copy, cancellation and return checked in the official simulator. Beta and physical check are open.
- 2026-12-14 UTC worker jarvis-home follow-up (Antigravity Gemini 4 Neon, task `task_88f6c86ffbdd`, NOT merged): fixed
  bottom status-bar `Jarvis` shifting on text pages (beta 1.0.335 bug) by anchoring steady `Jarvis` to a fixed
  bottom-middle slot (`WAKE_HOME_TEXT_SLOT_NATIVE` `x=254..322` in Native; `pixelTextWakeSlot(font)` in pixel fonts),
  clipping left status/working text before the slot and shortening right hints after it. Added constant-position tests
  (Native, `terminus`, `helv14`); `tsc`, Vite build, and full `npm test` passed (`2,088 passed, 2 skipped, 0 failed`
  on merged `main` `2782257`). Open: physical G2 check, merge, and beta release.
- 2026-12-14 UTC beta 1.0.335 (app only, bridge 1.0.334): Jarvis fixed homes and themed HUD captions; no flashing.
- 2026-12-14 UTC worker jarvis-home (Antigravity Gemini 4 Neon, task `task_99d4af442dcc`, NOT merged): fixed Jarvis home
  on every glasses screen (Row 0 middle on lists/Reader papers/Action Menu, bottom footer bar on text pages & Markets
  detail, and Eugene's approved per-style HUD homes across all seven HUD styles in `app/src/hud-home/styles/jarvis-panel.ts`),
  steady `Jarvis` listening state, 1.5 s in-place initial-wake `Not a command`, and non-flashing dim `…` on follow-up
  chatter. Verified in the official G2 simulator across all 7 HUD styles (Day & Night, Listening & Active), `tsc`, Vite
  build, and full `npm test` (`2,080 passed, 2 skipped, 0 failed` pre-merge; re-verified on merged `main` `222edcd`). Open:
  physical G2 check, merge, and beta release.
- 2026-12-14 UTC worker g2-animation (Codex GPT-6.2 Sol, task `task_5a25b5c60ab6`, NOT merged): five native
  Jarvis reveal steps over the complete Veil Meridian HUD took 308 ms paced in the official simulator.
  Small-image and hybrid comparisons went to Telegram. See [docs/g2-animation.md](docs/g2-animation.md).
  The physical G2 check and app integration remain open.
- 2026-12-14 UTC beta 1.0.334 (bridge 1.0.334): Coding reads Antigravity, OpenCode, Pi, OpenClaude, Grok Build, Hermes; bridge restarted.
- 2026-12-14 UTC worker coding-agy (Codex GPT-6.2 Sol, task `task_e6472aaf83c8`, NOT merged): Coding reads
  Antigravity's Orca-bound transcript or rendered screen. OpenCode, Pi, OpenClaude, Grok Build and Hermes use
  their supported sources and expose the reader fields documented in `docs/session-reader.md`. Antigravity,
  OpenCode 2, Pi and Hermes checked live. Grok reached its free usage limit before a reply. Antigravity G2
  simulator screenshot sent to Telegram.
- 2026-12-14 UTC beta 1.0.333 (bridge 1.0.333): Reddit follows canonical subreddit names (r/EvenRealities); bridge restarted.
- 2026-12-14 UTC worker news-card follow-up (Codex GPT-6.2 Sol, task `task_88ed764eff91`, NOT merged): live Work Chrome
  captures identified EvenRealities' lowercase HTTP 200 client redirect shell. The bridge follows the canonical
  spelling for the same listing and remembers it after success. Isolated replay passed. Production check awaits release.
- 2026-12-14 UTC beta 1.0.332 (bridge 1.0.332): Reddit indent under the username, more listing shapes, denial message; bridge restarted after the Signal cutover.
- 2026-12-14 UTC worker news-card follow-up (Codex GPT-6.2 Sol, task `task_23085d694881`, NOT merged): Reddit wraps
  under the first letter of the username. The listing parser reads wrapped JSON and standalone HTML titles. Reddit's
  network-denial page has localized status. Isolated bridge verified the denial replay and one public post replay.
  Live Work Chrome verification remains open. The running bridge stayed up during the Beeper cutover.
- 2026-12-14 UTC beta 1.0.331 (app only, bridge 1.0.330): every card folds, closed by default; HUD cold open shows Settings with the Glasses preview.
- 2026-12-14 UTC worker cards-collapse (Antigravity Gemini 4 Neon, tasks `task_a02df26830a4` / `task_d48e1f580893`, NOT
  merged): one shared collapsible-card component (`app/src/phone-card.ts`) across every Settings and module-page card
  (including Reader Library/Feed, AI Chat Recent chats, Markets Watchlist, Coding, Email, Messaging, compose/event
  cards, and inner Reader parts / AI engine folds); all start closed, stop persisting open fold state, and collapse
  again on leaving a page or switching tabs (`On your glasses` stays open, `revealSetting` still opens/scrolls). On
  cold open with `Start on the HUD = On`, the phone opens on Settings at the top with only `Glasses preview` expanded
  (live HUD) and closes it on return; `Off` opens the glasses' module page, and later HUD returns keep the current
  phone page. Connection card title matches other card titles with the status dot right-aligned before ms/chevron and
  glasses status shown only when expanded. Sent four 390 px before/after previews to Telegram; added
  `tests/phone-cards-collapse.test.mjs`; `tsc`, app build, and full suite on merged `main` `fbddf8e` passed (`2,067`
  passed, `2` skipped; 1 unrelated `markets-cache.test.mjs` Windows temp `rmdir ENOTEMPTY` flake passed `14/14` on
  rerun). Physical phone check, merge, and beta remain open.
- 2026-12-14 UTC beta 1.0.330 (bridge 1.0.330, extension 1.0.17): Suggested feeds section, Reddit JSON fallback and verification error; bridge restarted.
- 2026-12-14 UTC worker news-card follow-up (Codex GPT-6.2 Sol, task `task_9bcc118be005`, NOT merged): nine-language
  Suggested feeds and Feed options sections, staged Chrome scroll attempts, Reddit JSON fallback, and a specific
  verification-page error. The isolated bridge confirmed the live verification response. Signed-in Chrome capture
  with extension 1.0.17 needs a live check after rollout.
- 2026-12-14 UTC beta 1.0.329 (bridge 1.0.329): full Reddit comments, hanging indent, read marks; bridge restarted.
- 2026-12-14 UTC worker news-card follow-up (Codex GPT-6.2 Sol, task `task_1ba32b94d551`, NOT merged): full Reddit
  bodies, aligned paragraphs and dim continuation labels on page breaks. Reddit read marks follow the post document
  on both screens. Live text, image and video posts kept their opened marks through a feed refresh and bridge restart.
- 2026-12-14 UTC beta 1.0.328 (app only, bridge 1.0.327): compact Settings and module pages.
- 2026-12-14 UTC worker settings-compact (Antigravity Gemini 4 Neon, task `task_90ceae688130`, NOT merged): compact
  visual layout across every Settings card (excluding News feeds) and all six phone module pages — `30 px` select
  controls inside `44 px` `label.row` tap targets, tighter AI Chat engine rows and one-row saved API key (`API key` +
  `✓ Saved on PC` + `Replace · Remove key`, Ollama `467 -> 323 px`), inline label+input rows (`Connection`, `Email`
  Labels/Compose, `Markets` Add/Keys/Threshold, `Reader` Offline/Export/Library), grouped inline actions, and zero
  empty status gaps. Full Settings `3,650 -> 3,097 px` (`-553 px`) at `390 px` (dark & light, 9 languages incl. German,
  `320 px` narrow phone, `0` overflow, `>= 44 px` tap targets); Telegram previews sent; added
  `tests/phone-compact-layout.test.mjs`; `tsc`, app build, and full suite (`2,057 passed, 2 skipped, 0 failed`) passed
  on merged `main` `7cafb72`. Physical phone check, merge, and beta remain open.
- 2026-12-14 UTC beta 1.0.327 (bridge 1.0.327, extension 1.0.16): Reddit comment threads, compact News cards, one-tap Chrome; Jarvis background fix; bridge restarted.
- 2026-12-14 UTC worker jarvis-foreground (Codex GPT-6.2 Sol, task `task_b91266155702`, NOT merged). Glasses input
  and accepted page writes can restore Hey Jarvis when the host omits `FOREGROUND_ENTER`. Real exits still pause.
  Settings names the glasses, phone or WebView pause, and Diagnostics records the lifecycle cause. The G2 simulator
  verified recovery with native input and fixture lifecycle events. Physical G2 verification remains open.
- 2026-12-14 UTC worker news-card (Codex GPT-6.2 Sol, task `task_0f2b2035b274`, NOT merged): compact News feed cards,
  one-tap Chrome site addition with permission status, inline address edits, pasted redirect links and localized errors.
  Reddit posts show threaded replies and refresh them on reopen after a feed read. The G2 simulator checked Native,
  Terminus, the phone preview and Jarvis page navigation.
- 2026-12-14 UTC beta 1.0.326 (bridge 1.0.326, extension 1.0.15): Reddit full lists, pictures, share links; bridge restarted.
- 2026-12-14 UTC worker reddit-feed (Codex GPT-6.2 Sol, task `task_815d8ac28ba4`, NOT merged): Reddit listings
  use Compact view and advance the loading cursor. The generic feed field accepts subreddit share links. Reddit posts
  open pictures in the glasses viewer, and a private RSS 404 or 410 shows the subreddit alternative. A public
  r/canucks meme rendered in the simulator. Live full-page capture through extension 1.0.15 remains open.
- 2026-12-13 UTC beta 1.0.325 (bridge 1.0.325): corner bar fixed; Jarvis follow-up window; bridge restarted.
- 2026-12-13 UTC worker jarvis-2 follow-up (Codex GPT-6.2 Sol, task `task_0797dbdab13b`, NOT merged): Jarvis accepts
  a chain of commands under one wake. The follow-up window defaults to eight seconds and has an off setting and
  5, 8 and 15 second options. A countdown sits above the numbers. Ten simulator page turns made ten transcriptions.
- 2026-12-13 UTC worker jarvis-2 (Codex GPT-6.2 Sol, task `task_0797dbdab13b`, NOT merged): the reserved native Jarvis
  caption fits a full line and pages built with Jarvis off omit the overlays. The official G2 simulator verified the HUD,
  Coding list and replies with a clean corner, including long live and final captions.
- 2026-12-13 UTC beta 1.0.324 (bridge 1.0.324, extension 1.0.14): Reddit in the Reader Feed; bridge restarted. Website Reddit privacy text waits on Eugene.
- 2026-12-13 UTC worker reddit-feed (Codex GPT-6, task `task_23db2bb4a87b`, NOT merged): Reader Feed supports Reddit
  listings and on-demand posts with scores and top comments. Extension 1.0.14 offers the Reddit Chrome domain. A
  public page captured in the dedicated Chrome profile yielded 26 posts through the bridge. Live automatic capture
  in that profile and private RSS are unverified. The store privacy paragraph awaits the website update.
  See [docs/reader.md](docs/reader.md) and [docs/worklog.md](docs/worklog.md).
- 2026-12-13 UTC beta 1.0.323 (bridge 1.0.323): Jarvis captions, short commands, page N and N percent; bridge restarted.
- 2026-12-13 UTC worker jarvis-2 live transcript (Codex GPT-6.2 Sol, task `task_c0d4624e030a`, NOT merged):
  Hey Jarvis captions sit over numbered targets, with short commands, direct page jumps and exact Reader percent jumps.
  Both official simulator replays passed and two screenshots went to Telegram. Median command capture stayed at 1,760 ms,
  with post-capture transcription wait down from 468 to 303 ms. See [docs/wake-word.md](docs/wake-word.md).
- 2026-12-13 UTC beta 1.0.322 (bridge 1.0.322): paper order arrows; four free papers on a fresh install; Settings order. Website privacy text waits on Eugene.
- 2026-12-13 UTC worker feed-order (Codex GPT-6, task `task_572b5b049e5a`, NOT merged): Glasses preview and HUD home
  lead Settings. Feed, Metered and News settings share the paper order with the glasses. A fresh News configuration starts
  with BBC, CBC, The Guardian and CNN. See [docs/reader.md](docs/reader.md).
- 2026-12-13 UTC beta 1.0.321 (bridge 1.0.321): Hey Jarvis red pause reasons, reconnect fix, bridge log lines; bridge restarted.
- 2026-12-13 UTC worker jarvis-2 reconnect fix (Codex GPT-6.2 Sol, task `task_e570b30793db`, NOT merged): the reported
  1.0.320 pause coincided with disconnected glasses. The live bridge detected fixture audio. Settings shows the pause
  reason in red, the app clears stale wear status on reconnect, and bridge lifecycle logs cover start, wake and stop.
  A numbered command succeeded after reconnect in the G2 simulator. See [docs/wake-word.md](docs/wake-word.md).
- 2026-12-13 UTC beta 1.0.320 (bridge 1.0.320): Hey Jarvis numbered targets, own Settings card, faster; bridge restarted.
- 2026-12-13 UTC worker jarvis-2 (Codex GPT-6, task `task_8aa12c6cd5d6`, NOT merged): **Hey Jarvis** has its own
  Settings card, numbers visible G2 targets in place, and opens the selected destination directly. The bridge ends
  command capture on silence and the app reopens a stalled microphone. Median capture fell from 4,000 to 1,760 ms.
  The simulator completed 34 commands. See [docs/wake-word.md](docs/wake-word.md).
- 2026-12-13 UTC beta 1.0.319 (app only, bridge 1.0.316): Settings HUD style first, Start on the HUD select, Settings preview gestures.
- 2026-12-13 UTC beta 1.0.318 (app only, bridge 1.0.316): Reader tab row click / swipe / click; Add free papers on top.
- 2026-12-13 UTC worker settings-hud-preview (Antigravity Gemini 4 Neon, task `task_26ee19da89b0`, NOT merged): moved
  `HUD style` to the first control in Settings > HUD home (right under the Glasses preview screen, gap `342 -> 80 px`),
  moved `Start on the HUD` below `Text perspective` (before `Advanced`) as a compact `On`/`Off` select with hint text
  removed (same `hud-start` pref, 9 languages), and wired Settings > Glasses preview (`#glasses-settings-canvas`) to
  the shared module-preview gestures (tap, double-tap, hold, 4-way HUD/list swipes, `touch-action: none` on the screen
  only). Headless `390 px` check & before/after comparison sent to Telegram from merged `main` `2c72284` (fast-forwarded
  to `55c296f`); TypeScript, app build, and full suite (`2,009 passed, 2 skipped, 0 failed`) passed. Physical Android/G2
  check open. See [docs/session-list.md](docs/session-list.md).
- 2026-12-13 UTC beta 1.0.317 (app only, bridge 1.0.316): HUD Large/Larger grow only the font; elements keep their size.
- 2026-12-13 UTC worker reader-tab-strip (Codex GPT-6, task `task_ea50c41846d5`, NOT merged): click row 1 to choose a
  Reader tab, swipe or use arrows to move the bracket, then click to select. The phone preview follows the ring gestures.
  **Add free papers** sits above the News feeds fold and hides when unavailable. See [docs/reader.md](docs/reader.md).
- 2026-12-13 UTC worker hud-text-fixed-boxes (Antigravity Gemini 4 Neon, task `task_c992be211b1f`, NOT merged): enforced
  fixed Normal element geometry for **HUD text size** (`Large` / `Larger`) across all 7 styles (Day & Night, plus
  Off/Subtle/Full perspective on Veil/Prism); removed all 1.0.314 box/blade/bar/rail expansions (`0` non-text chrome
  pixel diffs vs Normal, `100%` clear centre, `>= 10` contrast on all 7 styles Day & Night, lists drop rows & single
  lines ellipsize inside fixed frames, Normal goldens byte-identical). Sent Veil+Prism and all-7 Day/Night previews to
  Telegram from merged `main` `d5dcd69`; TypeScript, Vite build, HUD bundle check, and full suite (`2,004 passed,
  2 skipped, 0 failed`) passed. Physical G2 check open. See [docs/hud-home/README.md](docs/hud-home/README.md).
- 2026-12-13 UTC beta 1.0.316 (bridge 1.0.316): Reader tabs Feed / Metered / Clipped / PC Library; teaser-only feeds pause.
- 2026-12-13 UTC beta 1.0.315 (bridge 1.0.315): Hey Jarvis test (off by default) on the PC bridge; bridge restarted.
- 2026-12-13 UTC worker news-teaser-stop (Codex GPT-6, task `task_5a7615c61f4c`, NOT merged): Reader now shows Feed,
  Metered, Clipped, PC Library. Subscriber-only preloads pause across refreshes, with a phone Retry and a 24-hour probe.
  Added Los Angeles Times, The Hockey News and the free-paper starter. See [docs/reader.md](docs/reader.md).
- 2026-12-13 UTC worker wake-word follow-up (Codex GPT-6.2 Sol, task `task_581aa5a0fd46`, NOT merged).
  The bridge discovers the three SHA-256-pinned ONNX files in its checkout's ignored `.local/wake-word/` folder.
  An explicit model directory takes precedence. The bridge opened the detector with both environment variables
  unset. See [docs/wake-word.md](docs/wake-word.md).
- 2026-12-13 UTC worker wake-word (Codex GPT-6.2 Sol, task `task_5342b3595b70`, NOT merged). Off-by-default **Hey Jarvis**
  on a directly paired PC bridge, with 11 English commands, nine-language listening status and a five-minute battery
  harness in Diagnostics. At threshold 0.95, 24/24 generated positives, 0 wakes in 80.08 min of ordinary speech and
  39.54/h on the deliberate near-match set. The CC BY-NC-SA 4.0 pretrained assets require separate local setup.
  The simulator opened Coding and its preview went to Telegram. Physical glasses and phone battery figures await
  Eugene's run. See [docs/wake-word.md](docs/wake-word.md).
- 2026-12-13 UTC beta 1.0.314 (app only, bridge 1.0.313): HUD text size (small text only) and Night mode (no fills).
- 2026-12-13 UTC worker hud-text-size (Antigravity Gemini 4 Neon, task `task_4690e039011a`, NOT merged): phone-wide
  **HUD Night mode** (`Off` / `On` / `Automatic after dark`, Open-Meteo sunrise/sunset or `19:00–07:00` phone fallback
  with one-line note, minute-tick switch without reopen) across all 7 HUD styles, stripping all panel fills, washes,
  grain, bevels and glows to `L0` with crisp `1 px` outlines & outlined badges (Smoked Optics `24.34% -> 4.65%`,
  Prism Chassis `32.69% -> 7.84%`, Phosphor Strata `21.08% -> 7.07%` lit pixels), G2 HUD menu `Night mode` (9 languages,
  `<= 24` UTF-8 bytes) and phone Settings next to `HUD text size`. All 7 `Off` Demo goldens byte-identical; Telegram
  3-style and all-7 Day vs Night previews sent; TypeScript, app build, HUD bundle check, and full suite (`1,991 passed,
  2 skipped, 0 failed`) passed on merged `main` `b9fb153`. Physical G2 check open. See
  [docs/hud-home/README.md](docs/hud-home/README.md).
- 2026-12-13 UTC worker hud-text-size (Antigravity Gemini 4 Neon, task `task_4690e039011a`, NOT merged): phone-wide
  **HUD text size** (`Normal` / `Large` +15% / `Larger` +30%) across all 7 HUD styles (clock/date fixed, small text
  grows; Vector Ledger switches pixel `scientifica` to smooth `Blex Mono 400` + CJK fallback at `Large`/`Larger`;
  Veil/Prism keep `>= 4.5 px` perspective far-edge floor; `keepClear` 100% clear), G2 HUD long-press menu `Text size`
  (9 languages, <= 24 UTF-8 bytes) and phone `Settings > HUD home > HUD text size`. All 7 Normal Demo goldens
  byte-identical; Telegram 2-style and all-7 previews sent; TypeScript, app build, HUD bundle check, and full suite
  (1,981 passed, 2 skipped, 0 failed) passed on `main` `4e2826f`. Physical G2 check open. See
  [docs/hud-home/README.md](docs/hud-home/README.md).
- 2026-12-13 UTC beta 1.0.313 (bridge 1.0.313): HUD Watch chat photos as inline PNG (png: 454|320). Bridge restarted.
- 2026-12-13 UTC worker watch-photo-inline (Codex GPT-6, task `task_373c84414569`, NOT merged). HUD Watch can
  request an indexed PNG at 454 or 320 pixels through the authenticated chat photo route. The JPEG link remains
  available for existing clients. See [docs/watch-api.md](docs/watch-api.md).
- 2026-12-13 UTC beta 1.0.312 (app only, bridge 1.0.306): Start on the HUD only picks the opening screen (Eugene confirmed the double-click to the HUD).
- 2026-12-13 UTC worker hud-start-only (Codex GPT-6, task `task_2eb238a01af8`, NOT merged). **Start on the HUD**
  only chooses the cold-open screen. A ring double-click or phone-preview double-tap from the module list
  reaches the HUD with the switch off. The G2 simulator verified this in Demo, and a screenshot went to Telegram.
  Physical G2 verification is open. See [docs/hud-home/README.md](docs/hud-home/README.md).
- 2026-12-13 UTC beta 1.0.311 (app only, bridge 1.0.306): HUD rail swipes wrap around.
- 2026-12-13 UTC worker hud-rail-wrap (Codex GPT-6, task `task_11391cc61502`, NOT merged). Ring swipes wrap
  through the offered modules in both directions, including in No-PC mode. All seven HUD styles passed the
  rendering check. The G2 simulator confirmed both directions in Demo and No-PC mode, and a screenshot went to
  Telegram. Physical G2 verification is open. See [docs/hud-home/README.md](docs/hud-home/README.md).
- 2026-12-13 UTC beta 1.0.310 (app only, bridge 1.0.306): AI Chat answers open at their first row.
- 2026-12-13 UTC worker ai-reply-top (Codex GPT-6, task `task_ea8cc16407c9`, NOT merged). AI Chat opens streamed,
  whole and reopened replies at their first row. Native and Terminus paging and the phone preview were checked
  in the G2 simulator. TypeScript, the app build and the full suite passed. See [docs/ai-chat.md](docs/ai-chat.md).
- 2026-12-13 UTC beta 1.0.309 (app only, bridge 1.0.306): one-click New chat; No-PC gaps fixed; Markets Demo until a key is saved.
- 2026-12-13 UTC worker ai-quick-start (Antigravity Gemini 4 Neon, task `task_0dad8eb58ebb`, NOT merged): G2 AI Chat quick start (3–4 clicks + swipes -> 1 click, 0 swipes; Row 1 `Select models`, Row 2 `New chat` initial cursor), shared phone default (`New chats use` row/sheet + Settings `Default` / `Use for new chats` + fallback notice), Ask AI direct launch, and OpenRouter (phone) transcription pricing units + static/measured regional marks in 9 languages ([docs/ai-chat.md](docs/ai-chat.md)). TypeScript, build, full suite on merged `main` `e7be945` (1,965 passed, 2 skipped, 0 failed), and G2 simulator before/after captures verified and sent to Telegram. Physical hardware and live accounts unchecked.
- 2026-12-13 UTC worker no-pc-gaps (Codex GPT-6.2 Sol, task `task_e5c269109d67`, NOT merged). Fixed the six
  [No-PC gaps](docs/no-pc.md), added labelled Demo Markets with automatic phone sources, and verified the
  native and Terminus module strip in the G2 simulator and phone preview. All seven Demo HUD goldens matched.
- 2026-12-13 UTC beta 1.0.308 (app only, bridge 1.0.306): No-PC test switch; docs/no-pc.md (six gaps open).
- 2026-12-13 UTC worker no-bridge-mode (Codex GPT-6.2 Sol, task `task_722aa021e80c`, NOT merged): persistent phone
  No-PC test, unpaired state and zero bridge requests while on, immediate reconnect when off, markers on the phone and
  G2. Simulator and phone preview coverage and six gaps in [docs/no-pc.md](docs/no-pc.md). TypeScript, build and full
  suite passed. Physical hardware and live provider accounts are unchecked.
- 2026-12-13 UTC beta 1.0.307 (app only, bridge 1.0.306): phone voice defaults to Whisper Large V3 Turbo (works in Hong Kong); picker under Model. docs/cloud-plan.md merged.
- 2026-12-13 UTC worker cloud-plan (Antigravity Gemini 4 Neon, task `task_cf746beda899`, NOT merged). Added
  [docs/cloud-plan.md](docs/cloud-plan.md): hosted "HUD Desk Cloud" plan with live 2026-12-13 pricing/terms checks,
  module feasibility, unit economics ($0.39 light / $1.39 typical / $6.91 uncapped heavy; Markets kept BYOK due to
  Twelve Data $499+/mo Venture and FMP Enterprise display terms), Paddle MoR recommendation (noting Lemon Squeezy
  2026-11-16 sign-up closure / 2027-03-31 shutdown), one-app "No-PC / Managed Cloud" positioning (Option C -> A, not
  called "Pro"), privacy/legal duties, and a 4-stage plan starting with a $0 website waitlist.
- 2026-12-13 UTC worker phone-stt-region (Codex, task `task_db356f62db72`, NOT merged). OpenRouter (phone) uses the
  PC bridge first, with Whisper Large V3 Turbo, Mistral Voxtral Mini Transcribe 3 and Qwen3 ASR 1.7B preferred for
  cloud transcription. A region 403 marks the model for seven days and retries once with an unmarked recommendation.
  The transcriber picker is under Model. An explicit cloud choice handles the final recording after PC live captions.
- 2026-12-12 UTC beta 1.0.306 (bridge 1.0.306): phone OpenRouter voice via PC, region messages, web search, Calendar.
- 2026-12-12 UTC worker key-saved-state (Antigravity Gemini 4 Neon, task `task_c93bd18cf382`, NOT merged). OpenRouter
  (phone) follow-up: bridge-first voice transcription (falling back to audio model or default
  `openai/gpt-4o-mini-transcribe` with explicit `Off` and dynamic provider-labeled `(cloud)` catalog transcribers when
  away); dedicated audio 403 and HTTP/SSE region 403 headlines with 7-day persisted `· Not in your region` picker marks;
  default-off `Web search` switch sending `plugins: [{ id: 'web' }]`; and read-only Calendar via new bridge route
  `GET /api/ai/calendar/context` when connected (one-line `"Calendar off: PC bridge away"` notice when away, zero new
  write access; needs bridge version bump + restart on merge).
- 2026-12-12 UTC beta 1.0.305 (app only, bridge 1.0.303): saved keys look saved; engine labels; OpenRouter error reasons.
- 2026-12-12 UTC worker key-saved-state (Antigravity Gemini 4 Neon, task `task_9aa5ea51f25d`, NOT merged). Shared
  read-only saved API key UI with ASCII-star hints (`sk-or-v1-****abcd` / `Saved on PC`, no `<input>` when saved,
  `Replace` / `Cancel` / `Remove key`, `0 px` layout jump) across all AI Chat & Markets Settings fields; consistent
  glasses/phone AI engine labels (`PC bridge` suffix & badges, `"Web search and Calendar; needs the PC bridge"`); and
  scrubbed OpenRouter (phone) HTTP/in-stream error reasons (`1,935` passed, `2` skipped, `0` failed; three Telegram
  previews sent).
- 2026-12-12 UTC beta 1.0.304 (app only, bridge 1.0.303): phone AI Chat with OpenRouter (own key).
- 2026-12-12 UTC worker ai-phone-merge (Codex, NOT merged). OpenRouter (phone) is integrated with HUD startup,
  offline Reader and current Settings. The approved privacy text is ready for the first beta.
- 2026-12-12 UTC beta 1.0.303 (bridge 1.0.303): HUD Watch pinned Beeper chats first.
- 2026-12-12 UTC worker watch-pins (Codex, NOT merged). HUD Watch uses the completed Beeper chat scan to put
  pinned chats first after network filtering and before the 20-chat cap.
- 2026-12-12 UTC beta 1.0.302 (app only, bridge 1.0.298): Reader Back keeps its place (four audit regressions).
- 2026-12-12 UTC worker reader-back-fixes (Codex, NOT merged). `0d8b970` restores the selected headline, paper and PC folder after Back. A metered Feed fits seven headlines under the tab and budget in nine native body rows. The [regression audit](docs/regression-audit.md) now lists 280 guarded fixes and four unsure.
- 2026-12-12 UTC worker website-markets (Antigravity Gemini 4 Neon, task `task_8ab55b1ea1fd`, NOT merged). Added HUD home
  (seven-style carousel) and Markets (default open tab, four Demo screens, single FMP sign-up link matching
  `FMP_SIGNUP_URL` with affiliate comment) to `site/index.html`, updated to six modules and the "Where each part runs"
  table, fixed `.feature .fine` desktop grid order, verified desktop and 360 px phone in headless Edge, sent seven
  previews to Telegram (Eugene: looks good), and passed `tests/site.test.mjs` (`23/23`) and the full suite (`1,914
  passed, 2 skipped, 0 failed`). Open: coordinator merge to publish when Eugene approves.
- 2026-12-12 UTC regression audit (NOT merged). [284 fixes](docs/regression-audit.md), 276 guarded,
  four undone by `dfb1f1e` in Feed and PC library navigation or layout, four unsure. Six new tests.
- 2026-12-12 UTC beta 1.0.301 (app only, bridge 1.0.298): Coding replies open at the first row.
- 2026-12-12 UTC worker coding-reply-top (Codex, task `task_54fa16b0b7a4`, NOT merged). The glasses and phone
  preview start newly arrived and finished Coding replies on their first row. Browsing older pages pauses live changes.
- 2026-12-12 UTC Eugene SUBMITTED 1.0.300 (HUD home + Markets) to the Finance track, 05:54 UTC, In review (entry 22). Open: approval, then he publishes before 20 Dec 16:00 UTC (store/listing.md).
- 2026-12-12 UTC worker regression-guards (Codex, task `task_29796b229bca`, NOT merged). Added seven 576 × 288,
  16-level Demo HUD golden images and `npm run golden:update`. The Windows test workflow uses Node 24.23.0 and
  runs on every push and on pull requests to main. The first hosted run awaits the coordinator's merge and push.
- 2026-12-12 UTC beta 1.0.300 (app only, bridge 1.0.298): 1.0.299 with the public note: submission candidate.
- 2026-12-12 UTC beta 1.0.299 (app only, bridge 1.0.298): Archival Index rename; submission candidate.
- 2026-12-12 UTC beta 1.0.298 (bridge 1.0.298): News fetch log, swipe-delete, Fetch again.
- 2026-12-12 UTC worker hud-track2-visdev (Antigravity Gemini 4 Neon; task `task_5e7ce9222823`, NOT merged): renamed
  display name `"Rain Archive"` to `"Archival Index"` everywhere user-facing while keeping style id `'rain-archive'` and
  its overrides key; fixed wide-digit (`00:00`/`05:09`) clock truncation in Smoked Optics and Prism Chassis; captured the
  8-file Even Hub portal set `store/screenshots/portal-1298/` (all 7 HUD styles + `08-markets-watchlist.png`, Demo data
  only, `576x288` RGBA), documented the upload order, 8-image portal limit and dropped `1.0.273` shots in
  `store/listing.md` and `store/gallery.html`, and sent the contact sheet to Eugene's Telegram. Full suite: `1,896
  passed, 2 skipped, 0 failed`; `tsc`, Vite build, Track 1 check and store tests pass. No beta, push or merge.
- 2026-12-12 UTC beta 1.0.297 (app only, bridge 1.0.292): Prism 5 stocks; Settings names follow the boxes.
- 2026-12-12 UTC worker news-log (Codex, task `task_077022fe076b`, NOT merged): Chrome 1.0.13 Fetch log and support
  report, phone Feed swipe-delete with Undo, and Fetch again from the phone and G2 headlines and articles.
  Bridge version 1.0.297. Chrome reload and log navigation are in docs/reader.md.
- 2026-12-12 UTC worker hud-style-veil-meridian (Antigravity Gemini 4 Neon; task `task_746474eccfa1`; branch
  `eugene8080/hud-style-veil-meridian` fast-forwarded to `main` `ad8189f`, NOT merged back): **Combined `Price and change
  (%)` (`ticker.quote`) field, Prism Chassis 5-row Middle right box (R6), and visible-element Settings groups across all
  7 styles** — added `ticker.quote` (one picker + ticker picker, all readout slots, live quotes, Demo mapping, dimming,
  9 languages); replaced Prism Chassis's split right-middle slots (`ix1`, `ix2`, `tk1`, `tk2`) with 5 `ticker.quote`
  rows (`mr1..mr5`, `23 px` pitch mirroring `u1..u5`, flat `L1` fills, `PGL(3)` perspective, `minContrast >= 10`, `0`
  clipped, old overrides dropped quietly); mapped Settings headings 1-to-1 to visible drawn elements across all 7 styles
  with non-overlapping `Upper / Middle / Lower / Centre` + `Module bar` labels in all 9 languages (`Upper/Middle/Lower
  left/right box` + `Module bar` on Prism Chassis) and per-style tests. Sent `compare-r6.png` and
  `compare-perspective.png` to Telegram and exported to `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2
  builds\04-prism-chassis\`. Verified `tsc`, Vite build, Track 1 check, and full suite `1,888` passed / `2` skipped / `0`
  failed. Open: merge, beta, Eugene's G2 check.
- 2026-12-12 UTC beta 1.0.296 (app only, bridge 1.0.292): Prism Chassis flat fills.
- 2026-12-12 UTC beta 1.0.295 (app only, bridge 1.0.292): Capital Maven; Vector Ledger lists; Rain index selector.
- 2026-12-12 UTC worker hud-style-veil-meridian (Antigravity Gemini 4 Neon; task `task_ead89560513a`; branch
  `eugene8080/hud-style-veil-meridian` fast-forwarded to `main` `068483e`, NOT merged back): **Prism Chassis round 5**
  (`app/src/hud-home/styles/prism-chassis.ts`) — measured Smoked Optics' quantized interior fill (`L1`) and replaced
  all 7 Prism Chassis panel gradients, fades, diagonal micro-mesh, and corner bloom haze with one uniform flat `L1`
  fill (`PRISM_PANEL_FILL_LEVEL = 1`), preserving all machined bevel outlines and `PGL(3)` vanishing-point perspective
  (`Off / Subtle / Full`). Lifted text contrast to `>= 10` on every run (`Chivo Mono 550–600` + `4×` AA across `Off`,
  `Subtle`, `Full`, and dock; `maxFill = 1`, `0` below `10`, `0` clipped Demo lines, `100%` clear `280 × 152` centre).
  Sent `compare-r5.png` (`now | after`) and `compare-perspective.png` to Telegram and exported to
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\`. Verified `tsc`, Vite build, Track 1 check, and
  full suite `1,881` passed / `2` skipped / `0` failed. Open: merge, beta, Eugene's G2 check.
- 2026-12-12 UTC worker hud-track2-visdev (Antigravity Gemini 4 Neon; task `task_e9664a716902`; branch fast-forwarded to
  `main` `5eb3179`, NOT merged back): **Rain Archive round 5 — Archival Index rail** (`app/src/hud-home/styles/rain-archive.ts`)
  — sent 5 theme-aligned rail selector concepts (`rail-selector-concepts.png`) to Telegram; Eugene picked **Concept 5**.
  Removed the circle orb, 3 trail dots, and dotted horizon completely (`45 -> 0` old trail-band px), replacing them with
  faint `1 px` `L1` vertical slot divider ticks, a crisp `1 px` `L15` underline, and `"— 01 —"`..`"— 06 —"` counter
  (`4.5 px` smooth `Blex Mono`) under the selected module (quiet `L1` dashes under unselected slots; `97.1%` clear glass,
  `100%` clear centre, `0` glow). Sent `compare-r5-index-rail.png`, standalone `2×`, and 6-style `six-style-r5.png` to
  Telegram and exported to `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\`. Verified `tsc`, Vite
  build, Track 1 check, `tests/hud-rain-archive.test.mjs` (`5/5`), and full suite `1,881` passed / `2` skipped / `0`
  failed. Open: merge, beta, Eugene's G2 check.
- 2026-12-12 UTC worker hud-style-smoked-optics (Antigravity Gemini 4 Neon; task `task_00b7290f931a`; branch
  `eugene8080/hud-style-smoked-optics`, NOT merged back): **Vector Ledger & Capital Maven compact top module rail** —
  shrunk the top module rail text from `8.1 px` to `5.5 px` cap (matching Smoked Optics's `5.6 px` rail;
  `global.fontSize: 5.5`, `modules.scale: 1`, `modules.w: 240` with proportional brackets/ball; `time.scale: 2.25` =
  `12.4 px`) in both `docs/hud-home/designs/v1.2-investor.json` (regenerated `hud-design.ts`, `--check` passes, `0`
  safe-edge warnings in `checkChosen`) and `app/src/hud-home/styles/capital-maven.ts` (`95.2%` clear VL / `93.8%` clear
  Capital Maven). Sent updated `compare-r2.png` and `all-seven-styles.png` to Telegram and exported to OneDrive.
  Verified `tsc`, Vite build, `--check`, `tests/hud-*.test.mjs` (`104/104`), and full suite `1,887` passed / `2`
  skipped / `0` failed. Open: merge, beta, Eugene's G2 check.
- 2026-12-12 UTC worker hud-style-smoked-optics (Antigravity Gemini 4 Neon; task `task_a1e5ed99c4e4`; branch
  `eugene8080/hud-style-smoked-optics` merged with `main` `5eb3179`, NOT merged back): **Capital Maven round 2**
  (`app/src/hud-home/styles/capital-maven.ts`) — moved digital clock to top-left corner (`x = 6..78`), removed the
  per-exchange side list and added one status line under the compact 24h market clock (`R = 36`; `"Open: XETRA, LSE ·
  NYSE opens 58m"` / `"All closed · Sydney opens 3h"`), made the 6 LLM bars compact (`108 px` wide, `9 px` pitch, `10`
  segments, `Lower left bars 1..6`), and narrowed the 6 stacked stock boxes (`70 px` wide at `x = 496..566`, `Upper
  right box 1..6`; `93.4%` clear glass, `0` glow, `0` px in `180 × 110` centre). Sent `compare-r2.png` (`marks | after`)
  and 7-style sheet to Telegram and exported to OneDrive. Verified `tsc`, Vite build, `--check`, `tests/hud-*.test.mjs`
  (`104/104`), and full suite `1,887` passed / `2` skipped / `0` failed. Open: merge, beta, Eugene's G2 check.
- 2026-12-12 UTC worker hud-style-smoked-optics (Antigravity Gemini 4 Neon; task `task_3991af2722dc` + `msg_2aecd3954804`;
  branch `eugene8080/hud-style-smoked-optics` merged with `main` `ad434c2`, NOT merged back): **Vector Ledger list
  cleanup & expansion + new Track 1 style "Capital Maven"** — removed Vector Ledger's solo Lower right list (`coding`,
  saved overrides drop quietly), switched Bottom right list (`agenda`) default to `feed.codingMessages`, and expanded
  both mirrored bottom lists (`y = 240`, `w = 178`, `lines = 7`, `keepClear = 180 × 110`, regenerated `hud-design.ts`,
  `--check` passes). Added & registered **Capital Maven** (`app/src/hud-home/styles/capital-maven.ts`, id
  `capital-maven`, Track `1`, zero glow on open glass): 24-hour 8-exchange vector market-hours clock (`Upper left dial`),
  6 compact single-row LLM usage bars (`Lower left bars 1..6`), 6 stacked chamfered stock price boxes (`Upper right box
  1..6`), wide 6-row mirrored `Blex Mono 400` bottom lists (`91.8%` clear, `0` px in `180 × 110` centre). Sent 4-up
  (`mockup | VL now | VL after | Capital Maven`) and 7-style sheet to Telegram and exported to OneDrive. Verified `tsc`,
  Vite build, `--check`, `tests/hud-*.test.mjs` (`104/104`), and full suite `1,887` passed / `2` skipped / `0` failed.
  Open: merge, beta, Eugene's G2 check.
- 2026-12-12 UTC beta 1.0.294 (app only, bridge 1.0.292): Smoked Optics joined rail and box; Veil more rows.
- 2026-12-12 UTC beta 1.0.293 (app only, bridge 1.0.292): Rain Archive option D, circle selector.
- 2026-12-12 UTC worker hud-style-smoked-optics (Antigravity Gemini 4 Neon; task `task_5fd797f124a0`; branch
  `eugene8080/hud-style-smoked-optics` fast-forwarded to `main` `6ca79c0`, NOT merged back): **Smoked Optics round 3**
  (`app/src/hud-home/styles/smoked-optics.ts`) — shrunk top-right wing (`134 × 72 -> 110 × 64 px`, `18 px` chamfer)
  tightly around meeting + markets, visually joined bottom module rail and bottom-right coding box into one continuous
  chamfered silhouette (`traceJoinedRailBr` + `joinedRailBrSdf`, flat bottom rim `y = 272`, `4 px` inner junction bevel,
  zero seam), expanded the coding chamber (`128 × 36 -> 172 × 66 px`, `4` rows × `157 px` text), switched small text to
  `Blex Mono 400` open counters, and clamped rail orb bloom strictly inside the frosted fill (`0` open-glass glow,
  `75.8%` clear, `100%` clear `180 × 110` centre). Sent `compare-r3` and 6-style sheet to Telegram and exported to
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\01-smoked-optics\`. Verified `tsc`, Vite build,
  Track 1 check, `tests/hud-style-smoked-optics.test.mjs` (`9/9`), and full suite `1,881` passed / `2` skipped / `0`
  failed. Open: merge, beta, Eugene's G2 check.
- 2026-12-12 UTC worker hud-style-veil-meridian (Antigravity Gemini 4 Neon; task `task_c1fbbb2eb388`; branch
  `eugene8080/hud-style-veil-meridian` fast-forwarded to `main` `6ca79c0`, NOT merged back): **Veil Meridian round 5**
  (`app/src/hud-home/styles/veil-meridian.ts`, `app/src/main.ts`) — expanded bottom-left `msgs` (`feed.messages`)
  `3 -> 7` rows (`y = 158..236`) and bottom-right `code` (`feed.codingMessages`) `2 -> 6` rows (`y = 158..223`,
  `x0 = 396`) following the side arcs (`Off/Subtle/Full`) by shifting usage bars (`y = 66..130`) and markets
  (`y = 82..130`) upward; bumped live `hudMessages()` to `7` unread chats; unified list rows to single warped `5.0 px`
  Blex Mono 400 runs (`post-warp cap >= 4.5 px`, `minContrast = 10` Subtle/Full, `maxFill = 0`, `0` clipped lines,
  `93.2%` clear glass, `100%` clear `192 × 120` centre, `0` rail overlap). Sent `compare-r5.png`,
  `compare-perspective.png`, and refreshed 6-style `all-styles-combined.png` to Telegram and exported to
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\`. Verified `tsc`, Vite build, Track 1 check, and
  full suite `1,880` passed / `2` skipped / `0` failed. Open: merge, beta, Eugene's G2 check.
- 2026-12-12 UTC worker hud-track2-visdev (Antigravity Gemini 4 Neon; task `task_65001a7b3efd`; branch fast-forwarded to
  `main` `ac2dd08`, NOT merged back): **Rain Archive round 4** (`app/src/hud-home/styles/rain-archive.ts`) — sent 4-way
  `A/B/C/D` backdrop mockups (`mockups-r4-abcd.png`) to Telegram; Eugene picked **Option D** + circle selector. Removed
  the background dot matrix and full-height datum threads completely (`245 -> 0` mid-side px), added broken `1 px` `L1`
  vertical archival margin hairlines beside active data blocks only (open middle), small `3 px` `L2–L3` section ticks,
  and four `L1` optical corner L-marks, and replaced the `7 × 9` raindrop cursor with a crisp symmetric `7 × 7` circle
  orb (`0` glow/halo anywhere, `97.1%` clear glass, `100%` clear centre). Sent `compare-r4.png`, standalone `2×`, and
  updated 6-style `six-style-r4.png` to Telegram and exported to `%OneDrive%\Documents Personal\HUD Desk exports\HUD
  track 2 builds\`. Verified `tsc`, Vite build, Track 1 check, `tests/hud-rain-archive.test.mjs` (`5/5`), and full
  suite `1,880` passed / `2` skipped / `0` failed. Open: merge, beta, Eugene's G2 check.
- 2026-12-12 UTC beta 1.0.292 (bridge 1.0.292): Newest coding messages on the HUD.
- 2026-12-12 UTC beta 1.0.291 (app only, bridge 1.0.282): Prism Chassis true perspective.
- 2026-12-12 UTC worker hud-style-veil-meridian (Antigravity Gemini 4 Neon; task `task_ef179e973e43`; branch
  `eugene8080/hud-style-veil-meridian` fast-forwarded to `main` `ddd9930`, NOT merged back): **Prism Chassis Round 4**
  replaced axonometric parallel blades with true `PGL(3)` planar perspective homography (`createPlaneHomography` /
  `homographyTextWarp` in `text-warp.ts`, derived from concept art `04-prism-chassis/g2-source-raw.png`: horizon
  `y = 144`, `VP_L = (994, 144)`, `VP_R = (-418, 144)`). Every side blade outline, chamfer, bevel, micro-mesh, 50 LLM
  gauge cells, 3 market dividers, icons and text projects through one exact homography (`Off` = flat orthogonal
  rectangles + flush `26 px` dock at `y = 282`; `Subtle` = `52%` convergence + dock `y = 272`; `Full` = `100%`
  convergence `1.10–1.18×` near/far ratio + dock flush at `y = 263`; `capForFarFloor` guarantees far-edge `cap >= 4.52
  px`, `69.3%` clear glass, `280 × 152` clear centre, `maxFill = 1`, `0` clipped Demo lines). Sent 3-panel
  (`concept | 1.0.290 | after`), VP converging-guide debug overlay, `Off/Subtle/Full`, and 6-style sheet to Telegram
  and exported; verified `tsc`, Vite build, Track 1 check, `26/26` targeted HUD tests, and full suite `1,876` passed /
  `2` skipped / `0` failed. Open: merge, beta, G2 check.
- 2026-12-12 UTC worker hud-coding-messages (Codex GPT-6.2 Sol, NOT merged): all six HUD styles default to
  Newest coding messages, with saved Coding alerts still supported. Bridge preview route added. Vector Ledger
  and Phosphor Strata Demo renders sent to Telegram. Open: coordinator merge, bridge version bump and restart,
  beta and physical G2 check.
- 2026-12-12 UTC beta 1.0.290 (app only, bridge 1.0.282): HUD Advanced pickers grouped by box.
- 2026-12-12 UTC beta 1.0.289 (app only, bridge 1.0.282): no glow on Rain Archive / Veil Meridian; Rain clock half
  size, dimmer rain; Veil concept curves. Running: slot pickers grouped by box.
- 2026-12-12 UTC worker hud-style-veil-meridian (Antigravity Gemini 4 Neon; task `task_2952ccb7ba7c`; branch
  `eugene8080/hud-style-veil-meridian` fast-forwarded to `main` `479be24`, NOT merged back): **Veil Meridian Round 4**
  matched concept art (`g2-source-raw.png`) and removed **every glow/bloom/halo everywhere** (`post()` adds `0` lit
  pixels; crisp solid `r = 3.0` `L15` pearl bead; zero clock, date, orb, side, or canopy-sheen glow). Fixed top canopy
  to concave-up `topCanopyY(u) = 32 - 22*(1-u)^2` with weather & next meeting bending along it, and enabled full
  side-curve perspective on every side-panel element (5 LLM bars + labels, 4 Markets rows + 3 dividers, Messages &
  Coding lists + icons in `4×` supersampled `Blex Mono 400`, `VEIL_MIN_WARP_CAP = 4.5`, `Off` = flat). Measured:
  `95.0%` clear glass, `192 × 120` clear centre, `0` glow pixels, `maxFill = 0`, `minContrast = 10` on every run in
  `Subtle` and `Full`, `0` clipped Demo lines. Sent 3-panel (`concept | now | after`) previews & 6-style sheet to
  Telegram and exported; verified `tsc`, Vite build, Track 1 check, `26/26` targeted HUD tests, and full suite `1,876`
  passed / `2` skipped / `0` failed. Open: merge, beta, G2 check.
- 2026-12-12 UTC worker hud-track2-visdev (Antigravity Gemini 4 Neon; task `task_f6cea7895883`; branch fast-forwarded to
  `main` `479be24`, NOT merged back): **Rain Archive round 3** (`app/src/hud-home/styles/rain-archive.ts`) — halved
  clock (`19.5 -> 9.75 px`, rendered `81×20 -> 40×10 px`) with `date` (`y=41`) and `weather` (`y=51`) tucked cleanly
  underneath, removed EVERY glow/bloom/halo across the entire style (`style.post = undefined`, post pixels `1,596 -> 0`,
  orb halo `220 -> 0`, anchor halos `171 -> 0`, crisp `3×3` datum crosshairs & `2×2` trail droplets only), and
  minimized rain-dot veils & outer datum threads to strictly **L1** thinned (`fullVeil` `672` L3 -> `144` L1 px,
  stippled L1 threads `162` L3 -> `80` L1 mid px; clear glass `95.0% -> 97.0%`, `100%` clear centre, `4.5 px` smooth
  Blex Mono floor preserved). Sent `now | after` (`compare-r3.png`), standalone `2×`, and 6-style `six-style-r3.png` to
  Telegram and exported to `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\`. Verified `tsc`, Vite
  build, Track 1 check, `tests/hud-rain-archive.test.mjs` (`5/5`), and full suite `1,876` passed / `2` skipped / `0`
  failed. Open: merge, beta, Eugene's G2 check.
- 2026-12-12 UTC worker hud-style-smoked-optics (Antigravity Gemini 4 Neon; task `task_d7193246d5f0`; branch
  fast-forwarded to `main` `ecc8dd3`, NOT merged back): cleaned up **Settings > HUD home > Advanced** across all 6
  registered styles and all 9 languages: `slotRows()` (`hud-catalog.ts`) + `phone-hud.ts` + `app/index.html` collapse
  repeated `(position, kind)` slots under one group heading (`Top left box`, `Top right box`, `Upper left bars`,
  `Lower left bars`, `Lower right bars`) with compact `1..N` numbers and full-width pickers, never repeat the field name
  in any label, nest dependent pickers directly under their primary picker, keep unique numbered `data-slot-name` /
  `data-slot` IDs, and preserve 0 px picker-stays-in-place scroll stability (verified in headless Edge across Phosphor
  Strata, Prism Chassis, and Vector Ledger; before/after phone screenshots sent to Telegram). Verified `tsc`, app build,
  Track 1 check, and full suite `1,876/1,878` pass (`2` skipped, `0` fail). Open: coordinator merge, beta, and Eugene's
  phone check.
- 2026-12-12 UTC beta 1.0.288 (app only, bridge 1.0.282): Veil side curves; Prism full perspective, aligned dock.
- 2026-12-12 UTC beta 1.0.287 (app only, bridge 1.0.282): Settings wording from his pen review (nine languages).
  Running: Veil side lines, Prism full perspective.
- 2026-12-12 UTC worker hud-style-veil-meridian (Antigravity Gemini 4 Neon; task `task_94137c0300a4`; branch
  `eugene8080/hud-style-veil-meridian` fast-forwarded to `main` `53a94af`, NOT merged back): Round 3 from Eugene's G2
  check of `1.0.286`: removed **Veil Meridian** side crescent washes completely (`CRESCENT_WASH_INK = 0`) leaving thin
  tapered left/right curved lines matching the bottom meridian curve (`94.8%` clear, `192 × 120` clear centre, tight
  `L3` Bayer clock & orb glows kept); brought **Prism Chassis** to full 2-point cockpit perspective (`PRISM_HORIZON_Y
  = 144`, `PRISM_VP_L_X = 1450`, `PRISM_VP_R_X = -874`, `skewX = 0`) so EVERY blade element (clock, date, weather,
  meeting, exchange, all 5 LLM labels & gauges, all 3 market rows & separator lines, messages & coding drawers) renders
  on its blade plane in `Subtle`/`Full` and strictly flat in `Off`, tuned `text-warp.ts` to smooth 16-level optical AA
  (`((raw - 0.06)/0.54)^0.78`, `Blex Mono 400` post-warp `cap >= 4.5 px`, open counters, `0` clipped Demo lines), and
  shortened the bottom module dock (`38 -> 27 px`, `y = 241..268`) flush with the bottom inner corners of `BLADE_BL` /
  `BLADE_BR` (`68.3%` clear, `280 × 152` clear centre, `maxFill = 1`). Previews & 6-style sheet sent to Telegram and
  exported; verified `tsc`, Vite build, Track 1 check, `26/26` targeted HUD tests, and full suite `1,875` passed / `2`
  skipped / `0` failed. Open: merge, beta, G2 check.
- 2026-12-12 UTC beta 1.0.286 (app only, bridge 1.0.282): Veil Bayer glows and readable text; Prism text floor.
  Running: Settings wording from his pen review.
- 2026-12-12 UTC beta 1.0.285 (app only, bridge 1.0.282): Phosphor Strata round 2 (Plex lists, mirrored right side),
  HUD Settings pickers stay in place, numbered slot names. Running: Veil round 2, Prism text floor, Settings wording.
- 2026-12-12 UTC worker Settings pen review (OpenAI Codex GPT-6.2 Sol, NOT merged). Applied 37 strokes and accepted
  proposal edits, localized the compact Settings copy in all nine languages, and sent the change list and light-mode
  after replica to Telegram. Eugene confirmed the two small page-12 taps were accidental and Temp belongs beside its picker.
- 2026-12-12 UTC worker settings-printout HUD picker scroll fix (OpenAI Codex GPT-6.2 Sol, NOT merged). HUD selects
  stay in place and regain focus after a redraw. Verified 152 changes across all six styles at phone width.
  Open: Android device check.
- 2026-12-12 UTC worker hud-style-smoked-optics (Antigravity Gemini 4 Neon; task `task_1f045da334c3`; branch
  fast-forwarded to `main` `225cafc`, NOT merged back): **Phosphor Strata round 2 + unique slot names** across all 6
  registered styles. Readability A/B sent to Telegram confirmed prior Roboto Mono 700 2-pass plugged 7/8 counters
  (`1/8` open) while Rain Archive's single-pass Blex Mono 400 opens `7/8` (`8/8` for Blex 7 px and Scientifica 5×11).
  Applied Blex Mono 400 (`5.0 px` bars / `4.8 px` 4-row lists, `L14–15`), expanded lower-left messages to 4 rows,
  deleted the old right-middle markets and coding boxes, and mirrored the 5 bars (defaults: `SPX`, `NDX`, `NVDA`,
  `0700.HK`, `AAPL` `%` moves growing right-to-left) and 4-row list (`feed.coding`) across `x = 288` (`78.9%` clear,
  `0` clipped Demo rows). Added shared `slotNumbers` (`hud-catalog.ts`) + numbered `slotName`/`slotTitle`
  (`phone-hud.ts`) so every registered style has unique Settings > HUD home slot names (`Lower left bar 1..5`,
  `Lower right bar 1..5`, `Lower left list`, `Lower right list`) with a 6-style uniqueness test; exported
  `compare-r2.png` to `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\02-phosphor-strata\` and sent
  the 6-style combined sheet to Telegram. Verified `tsc`, app build, Track 1 check, and full suite `1,875/1,877` pass
  (`2` skipped, `0` fail). Open: coordinator merge, beta, and Eugene's G2 check.
- 2026-12-12 UTC worker hud-style-veil-meridian (Antigravity Gemini 4 Neon; task `task_8fa5b45fe06e`; branch
  `eugene8080/hud-style-veil-meridian` fast-forwarded to `main` `225cafc`, NOT merged back): switched all three **Veil
  Meridian** glows (bottom orb, clock bloom, side crescent washes) to 8×8 Bayer pattern fade at fixed `L3` ink with a
  `2 px` `L0` text/bar halo (`92.0%` clear, `192 × 120` clear centre) and applied Eugene's confirmed Rain Archive
  small-text floor (`Blex Mono 400`, single crisp `fillText`, `L15`, `<= L1` behind, unwarped `< 6 px` cap) to both
  **Veil Meridian** (`4.8 px` bars/markets/lists, `VEIL_MIN_WARP_CAP = 5.8`, `maxFill = 0`, `minC = 8`, curved rail
  kept) and **Prism Chassis** (`4.6 px` small text, `PRISM_MIN_WARP_CAP = 6.0`, `69.6%` clear, `maxFill = 1`,
  `minC = 8`, `13.5 px` Chakra clock warp + `5.2 px` flat headers kept). Zero slot/layout changes; A/B comparisons
  and refreshed 6-style sheet sent to Telegram and exported. Full suite verified (`26/26` targeted HUD tests, `tsc`,
  Vite build, Track 1 `--check`, `1,873` passed / `2` skipped / `tests/markets.test.mjs` `29/29` on rerun). Open:
  merge, beta, G2 check.
- 2026-12-12 UTC beta 1.0.284 (app only, bridge 1.0.282): all HUD styles at the Vector Ledger / Rain Archive scale,
  Phosphor's right box, Veil's pattern-faded orb, Smoked Strata removed. Open: his G2 check; pattern fade elsewhere.
- 2026-12-12 UTC worker hud-style-veil-meridian (Antigravity Gemini 4 Neon; task `task_381356dadbf1`; branch merged
  `main` `87f2910`, NOT merged back): rescaled **Veil Meridian** (`79.6%` clear, `192 × 120` clear centre, clock
  `13.5`, date/canopy `4.8`, bars `4.7`, exchange `5.0`, markets/lists `4.5`, rail `5.4–5.8` / `184 px` span) and
  **Prism Chassis** (`68.0%` clear, `280 × 152` clear centre, clock `13.5`, date/meeting/rail `5.2` / `174 px` dock,
  weather/exchange/bars/markets/lists `4.5`, blade fills `<= L1`) to match Vector Ledger / Rain Archive with `>= 10`
  real-canvas contrast (`0` clipped Demo strings) across Off/Subtle/Full (`MIN_FULL_WARP_CAP = 5.0`, S-curve hinting in
  `text-warp.ts`). Replaced Veil Meridian's bottom orb spotlight with a small, faint `<= 5 px`, fixed-`L3` 8×8 Bayer
  pattern-faded halo reusing `fine-text.ts`'s exported `dither(k)` / `BAYER8` (kept smooth clock bloom and smooth
  `L4 -> 1` washes after Telegram A/B). Exported `compare-scale.png` (`03-veil-meridian`, `04-prism-chassis`) and
  merged 6-style `all-styles-combined.png` to `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\` and
  sent previews to Telegram. Verified `tsc`, app build, Track 1 check, and full suite `1,874/1,876` pass (`2` skipped,
  `0` fail). Open: coordinator merge, beta, and Eugene's G2 check.
- 2026-12-12 UTC beta 1.0.283 (app only, bridge 1.0.282): universal Extra dimming, HUD style picker in the HUD's
  long-press menu, softer Rain Archive glows. Running: HUD scale workers, Smoked Strata deletion. Open: his G2 check.
- 2026-12-12 UTC worker hud-track2-visdev (Antigravity Gemini 4 Neon; task `task_253d313a3223`; branch on `main`
  `74e061e`, NOT merged back): softened **Rain Archive** (`app/src/hud-home/styles/rain-archive.ts`) glows after G2
  check on beta 1.0.282 — replaced the stepped `108 × 42 px` clock oval with Veil Meridian's tight `r = 3` stroke
  bloom (peak L3, `<= 4 px` spread, matching Veil's L3 / `5 px`), removed the flat `146 × 15 px` meeting pill, kept
  side rain-coordinate dots (L3) and datum threads (capped L4 -> L3), and gave the focal meeting row, side anchor
  halos, and bottom selected `CODE` + raindrop orb tight monotonic 4×4 Bayer-dithered Veil+1 halos (`<= L4` at 1–2 px,
  fading to L1 by 6–8 px, `95.0%` L0 clear glass, `100%` clear centre). Exported BEFORE / AFTER / Veil Meridian
  comparison to `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\05-rain-archive\compare-glow.png` and
  sent previews to Telegram. Verified `tsc`, app build, Track 1 check, `tests/hud-rain-archive.test.mjs` (`5/5`), and
  full suite `1,869/1,871` pass (`2` skipped, `0` fail). Open: coordinator merge, beta, and Eugene's G2 check.
- 2026-12-12 UTC worker extra-dimming (OpenAI Codex GPT-6.2 Sol, NOT merged). Extra dimming applies at the shared
  text and image output for the HUD and all six modules. The HUD long-press menu switches registered HUD styles
  using the phone's preference. G2 simulator verified Off / 7 / 14 on 31 views. Physical G2 verification is open.
- 2026-12-12 UTC worker hud-style-smoked-optics (Antigravity Gemini 4 Neon; task `task_db79e12568b9`; branch merged
  `main` `74e061e`, NOT merged back): deleted **Smoked Strata** (`smoked-strata-hybrid.ts`, test, doc, registry entry,
  table row) and wired `restoreHudStylePrefs` in `app/src/main.ts` so a retired saved selection falls back to
  `vector-ledger` and clears its saved overrides (tested in `tests/hud-complications.test.mjs`); rescaled **Smoked
  Optics** (`78.5%` clear, clock `14.5`, headers/rail `5.5–5.6`, small text `5.0–5.4 px`, rail `178 × 16`, `0` clipped
  Demo lines, `>= 10` contrast) and **Phosphor Strata** (`82.8%` clear, clock `13.5`, meeting/waiting `6.2`, rail
  `5.2–5.6`, small text `5.0–5.2 px`, rail `174 × 19`, `0` clipped Demo lines, uniform `134 px` rectangular right-middle
  markets and coding boxes with bright right edge bars matching the concept art, and `L14–15` / `>= 10` contrast even
  for `'--'`) into the Vector Ledger / Rain Archive scale range with per-role scale tests in each style's test file;
  exported `compare-scale.png` and Phosphor Strata `compare-right-box.png` to
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\` (`01-smoked-optics`, `02-phosphor-strata`) and
  sent 4-up previews to Telegram. Open: coordinator merge, beta, and Eugene's G2 check.
- 2026-12-12 UTC worker settings-printout follow-up (OpenAI Codex GPT-6.2 Sol, NOT merged). Replaced the text
  printouts with the built phone UI in light mode, including 55 native pickers, option lists, margin badges and
  the HUD preview. The proposal includes red and blue markup and an After layout. Open: pen review.
- 2026-12-12 UTC worker settings-printout (OpenAI Codex GPT-6.2 Sol, NOT merged). Added a fixture-only phone Settings
  export and compact copy/layout proposal with matching S-markers. Both HTML/PDF pairs sent to Telegram. The original
  has 15 cards and 1,284 marked blocks. Open: pen review and any later app edits.
- 2026-12-11 UTC beta 1.0.282 (bridge 1.0.282, extension 1.0.12): HUD style fixes, News Chrome-tab recovery, Extra dimming
  in Reader. Open: Eugene reloads the extension in Work Chrome; G2 checks.
- 2026-12-11 UTC worker hud-track2-visdev (Antigravity Gemini 4 Neon; task `task_db48347ebb8c`; branch on `main`
  `5cbb32f`, NOT merged back): switched **Rain Archive** (`app/src/hud-home/styles/rain-archive.ts`) feeds, meters, and
  secondary text under 7 px from Scientifica bitmap to smooth `Blex Mono` sized by cap height (`4.5 px` cap selected
  from `4.0 / 4.5 / 5.0 px` 16-level sweep — full Demo sentences fit without clipping, bundled CJK fallback kept, Gemini
  bloom/veils/bars/orb unchanged, `94.4%` clear glass, `100%` clear centre). Exported before/after/Opus comparison to
  `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\05-rain-archive\compare-small-text.png` and sent
  previews to Telegram. Verified `tsc`, app build, Track 1 check, and full suite `1,860/1,862` pass (`2` skipped, `0`
  fail). Open: coordinator merge, beta, and Eugene's G2 check.
- 2026-12-11 UTC worker news-regression (Codex GPT-6, NOT merged): Work Chrome claimed News jobs across a bridge restart
  and failed at inactive tab creation. Extension 1.0.12 recovers a missing current window when a regular window exists,
  retries a busy tab strip, and reports fixed codes that the bridge retains for front-page refreshes. Live check pending.
- 2026-12-11 UTC worker extra-dimming-reader (OpenAI Codex GPT-6.2 Sol, NOT merged). Native News headlines and
  compact Reader lists now use the saved ink, and native text updates carry it explicitly. The glasses and phone
  explain the four native text levels and the deeper range in pixel fonts. G2 simulator verified the Reader
  module list, headlines and article pages in Native and all 17 pixel fonts. Open: physical G2 at minimum brightness.
- 2026-12-11 UTC beta 1.0.281 (app only): the Gemini Rain Archive (Eugene's pick) replaces the Opus one; compact HUD
  Settings rows. Running: darker fills (Smoked Optics/Strata, Phosphor Strata), perspective text.
- 2026-12-11 UTC worker hud-track2-visdev (Antigravity Gemini 4 Neon; task `task_ec3f22ac4e5e`; branch merged `main`
  `4813fd2`, NOT merged back): replaced `app/src/hud-home/styles/rain-archive.ts` with the approved compact Gemini Rain
  Archive renderer (`HudStyle`, id `'rain-archive'`, `7.0 px` Scientifica floor, `93.6%` clear glass, `100%` clear
  centre), dropped superseded `hud-styles.ts` / `hud-rain-archive.ts`, ported flat compact hairline `Settings > HUD home`
  slot rows (`44 px` tap targets) onto `main`'s 7-style `#hud-style` picker, and moved `tests/hud-rain-archive.test.mjs`
  onto `tests/app-loader.mjs`. Verified `tsc`, app build, Track 1 check, full suite `1,855/1,857` pass (`2` skipped, `0`
  fail), and post-merge Demo preview matching `01-rain-archive-compact.png`. Open: coordinator merge, beta, and G2 check.
- 2026-12-11 UTC worker hud-style-veil-meridian (Antigravity Gemini 4 Neon, NOT merged): 4x supersampled perspective
  text for **Prism Chassis** (angled blades) and **Veil Meridian** (veil arcs) with 8 px legibility guard + per-style
  `Text perspective: Off / Subtle / Full` setting (default Full, stored in style overrides, nine languages), plus softer
  monotonic `L4-5 -> L1 -> L0` Veil Meridian crescent washes and wide pearl glow (with 4x4 Bayer dithering). Previews
  (`compare-perspective.png`, `compare-wash.png`) in `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\`;
  `tsc`, build, and full suite passed (1,856/1,858, 2 skipped, 0 fail). Open: merge, beta, Eugene's G2 check.
- 2026-12-11 UTC worker hud-style-smoked-optics (Antigravity Gemini 4 Neon; NOT merged): G2 contrast & readability fix for
  **Smoked Strata**, **Phosphor Strata**, and **Smoked Optics** (dark `L1` fills with `L1–L2` max grain, Phosphor Strata big
  clock slab converted to dark fill + bright text, inverted knockouts kept only for small urgent pills, text `L14–15` with
  `>= 10` median contrast verified by shared `tests/hud-contrast.mjs` across Demo and `NO MEETINGS`); before/after
  `compare-contrast.png` in `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\` (`01`, `02`, `06`);
  full suite 1,854 pass, 2 skipped, 0 fail. Open: merge, beta, Eugene's G2 check.
- 2026-12-11 UTC beta 1.0.280 (bridge 1.0.280): seven HUD styles in Settings > HUD home > HUD style; CIQ mock company view;
  jagged Demo charts. Next: the original (Gemini) Rain Archive replaces the Opus one; perspective text option.
- 2026-12-11 UTC worker hud-home-v1 (Claude; NOT merged): all seven HUD styles registered and switchable in Settings > HUD
  home (Vector Ledger, Rain Archive, Smoked Optics, Phosphor Strata, Veil Meridian, Prism Chassis, Smoked Strata); shared
  Chakra/Chivo fonts; tests/app-loader.mjs. Open: merge, beta, his G2 check.
- 2026-12-11 UTC worker hud-style-phosphor-strata (OpenAI Codex GPT-6, NOT merged): standalone track 2
  renderer and Demo previews. The 180 × 110 centre is fully clear. Open: style registration and a physical G2 check.
- 2026-12-11 UTC worker hud-home-v1 (Claude; NOT merged): HUD style 'Rain Archive' (track 2, styles/rain-archive.ts) and
  the Settings > HUD home 'HUD style' picker with overrides and Reset per style; portal 01b-hud-rain-archive.png.
- 2026-12-11 UTC worker hud-style-smoked-optics (Antigravity Gemini 4 Neon; NOT merged): standalone track-2 HUD style
  **Smoked Optics** (`app/src/hud-home/styles/smoked-optics.ts`, Chakra Petch subset + OFL under `styles/smoked-optics/`,
  `docs/hud-home/styles/smoked-optics.md`, `tests/hud-style-smoked-optics.test.mjs`), 16-level Demo preview & side-by-side
  compare in `.local/hud-styles/smoked-optics/` and `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\01-smoked-optics\`.
  Open: integrator registration in `styles/index.ts`, Eugene's review, merge.
- 2026-12-11 UTC worker hud-style-veil-meridian (Antigravity Gemini 4 Neon, NOT merged): standalone Track 2 HUD style
  **Veil Meridian** (`app/src/hud-home/styles/veil-meridian.ts`, `HudStyle` contract + Chakra Petch subset, CJK fallback,
  Demo-safe securities, 78.1% clear / 100% clear centre), previews in `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\03-veil-meridian\`,
  docs (`docs/hud-home/styles/veil-meridian.md`), and 7 tests (full suite 1,826/1,828 pass, 2 skipped, 0 fail). Open:
  Eugene's review and registry wiring (`hud-home-v1`).
- 2026-12-11 UTC worker hud-style-prism-chassis (Antigravity Gemini 4 Neon; NOT merged): standalone Track 2 HUD style
  **Prism Chassis** (`app/src/hud-home/styles/prism-chassis.ts` + bundled Chakra Petch / Chivo Mono OFL subsets under
  `prism-chassis/`), implementing `HudStyle` (`styles/types.ts`) with 7 beveled chamfered glass blades, slanted 10-cell
  usage bars, recessed dock + faceted crystal prism cursor, `260x140` 100% clear centre, CJK bitmap fallback, Demo
  invented securities only; previews (`preview.png`, `compare.png`) in `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 builds\04-prism-chassis\`;
  `tsc`, app build, and 1,824/1,826 tests pass (2 skipped, 0 fail). See `docs/hud-home/styles/prism-chassis.md` and `docs/worklog.md`.
- 2026-12-11 UTC worker hud-style-smoked-strata-hybrid (Codex GPT-6, NOT merged): standalone Smoked Strata
  renderer and Demo comparison for Track 2. Open: registry integration and a G2 check. See docs/worklog.md.
- 2026-12-11 UTC worker ciq-mock-company (Codex GPT-6, NOT merged): Capital IQ Mock has the intraday page and all
  nine company pages, including analyst recommendations and 30 invented brokers. Demo and mock prices use seeded
  paths, and Demo indices show three months of daily closes. See docs/worklog.md.
- 2026-12-11 UTC worker flaky-watch-residency (Codex GPT-6, NOT merged): the watch speech residency test
  delivers key-file notifications directly. All 30 loaded runs of tests/watch-api.test.mjs passed. See docs/worklog.md.
- 2026-12-11 UTC worker hud-home-v1 (Claude; NOT merged): HUD style name "Vector Ledger" on the phone card; portal set
  store/screenshots/portal-1280/ (01 HUD home, then 1.0.273's set without email), listing.md and gallery.html. Open: his upload.
- 2026-12-11 UTC beta 1.0.279 (bridge 1.0.279): HUD design v1.2 (glow off, brighter lists, larger rail) and the opt-in
  Capital IQ mock provider (off by default). Open: his G2 check; real Capital IQ sign-in later.
- 2026-12-11 UTC beta 1.0.278 (app only): Shift+Tab = previous module (8BitDo Micro L/R). Open: his check.
- 2026-12-11 UTC worker shift-tab (merged 5ba04ac; Codex GPT-6; NOT merged): Shift+Tab goes to the previous offered module and
  moves the HUD rail ball left. Tab goes forward in both places. The Keys page names both in nine languages.
- 2026-12-11 UTC worker capital-iq-mock (Codex GPT-6, child branch) added an opt-in local **Capital IQ Mock** source for
  the HUD Desk Markets watchlist, quote and synthetic five-minute chart on phone and glasses. Defaults off.
  Full suite 1,810 passed, two skipped. Setup and fixture scope in docs/markets.md. Live S&P integration awaits
  account access and API verification.
- 2026-12-11 UTC beta 1.0.277 (app only): HUD design v1.1 on the glasses (4th list line fits); weather privacy text
  live on the website (22c90b5, Eugene's OK). Open: his phone check of weather, battery and swaps.
- 2026-12-11 UTC HUD design v1.2 (Claude, Eugene's choice; NOT merged): glow off everywhere, MSG / AGENDA lists at
  brightness 15 (the MSG box was blurry on the G2), module rail text 1.25; app bundles v1.2, 'Reset to v1.2'. Open: merge, beta, his G2 check.
- 2026-12-11 UTC worker hud-home-v1 (Claude; NOT merged): the app bundles design v1.1 (lists 9 px up; 4-line lists with
  CJK and emoji checked on screen); 'Reset to v1.1'. Open: merge, beta, his G2 check.
- 2026-12-11 UTC beta 1.0.276 (app only): HUD complications editable in Settings > HUD home (weather, batteries,
  securities, exchanges, usage); adds Even Hub's location permission; weather privacy text HELD for his OK.
- 2026-12-11 UTC worker hud-complications (Claude; NOT merged): HUD complications editable in Settings > HUD home
  (per-phone overrides, Reset to v1, 'Edit on phone'); standard complications incl. weather (Open-Meteo, rounded GPS
  or typed place) and batteries; 15 exchanges, 16 indices; CJK on the HUD. app.json adds the 'location' permission;
  privacy paragraph in store/ and site/ NOT published. Open: merge, beta, his phone check, v1.1 when on main.
- 2026-12-11 UTC beta 1.0.275 (bridge 1.0.275): HUD home page v1 is the start screen (worker hud-home-v1 merged);
  double-click in a module -> HUD, on the HUD -> closes the app; GET /api/hud/agenda. Open: his G2 check.
- 2026-12-11 UTC worker hud-home-v1 (Claude; merged 71acbef, beta 1.0.275): HUD home v1 on the glasses (app/src/hud-home/, the
  editor's renderer copied by scripts/build-hud-home-app.mjs), the start screen (Settings > HUD home), rail ball,
  double-click/Esc/Ctrl+0 back to the HUD, a double-click on the HUD closes the app (review fix), live clock, exchange countdowns, Markets quotes,
  messages, agenda (new GET /api/hud/agenda) and Claude 5-hour. Open: merge, beta, bridge restart, his G2 check.
- 2026-12-11 UTC HUD home page v1 chosen: docs/hud-home/designs/v1-investor.json (Eugene's 'Investor' export);
  editor rounds 2-3 merged (1dae3fd). Open: the glasses build of v1; track 2 concept art (hud-track2-visdev).
- 2026-12-11 UTC worker hud-track2-visdev (Antigravity Gemini 4 Neon; NOT merged, docs only): Track 2 HUD home visual
  development (`docs/hud-home/track-2.md`): 5 original directions (`Smoked Optics`, `Phosphor Strata`, `Veil Meridian`,
  `Prism Chassis`, `Rain Archive`), 10 mood frames + 5 raw & quantized `576 × 288` 16-level green G2 frames and offline
  `vis-dev-board.html` in `%OneDrive%\Documents Personal\HUD Desk exports\HUD track 2 vis-dev\`. Open: Eugene picks a
  direction.
- 2026-12-11 UTC Eugene SUBMITTED 1.0.273 to the Finance track (16:22 UTC, In review; one entry). Beta 1.0.274
  (bridge 1.0.274): saved Markets data tied to the version that wrote it. Open: approval, then he publishes before
  20 Dec 16:00 UTC. Running: hud-home-editor round 3 (Claude, Eugene's comments).
- 2026-12-11 UTC worker markets-cache-version (Codex GPT-6, NOT merged) tied saved Markets records to the bridge or app
  version that wrote them, so a deployment fetches a fresh view when its saved record predates the code. See docs/worklog.md.
- 2026-12-11 UTC worker store-markets-shots (Cursor Grok 4.7; NOT merged): portal set `store/screenshots/portal-1273/`
  for the Finance submission of 1.0.273 (Markets watchlist, Fabrikam overview, ANR page, quarterly EPS, then the
  1.0.232 coding, email, messaging and AI Chat shots). Demo data only. Open: his upload. site/ not touched.
- 2026-12-11 UTC beta 1.0.273 (bridge 1.0.273): Finance submission build: markets-analysts (ANR page, broker page,
  forward analyst counts) and the FunASR warm-up merged; public note and description updated. Open: his G2 check,
  Markets portal screenshots, his submission.
- 2026-12-11 UTC beta 1.0.272 (app only, bridge 1.0.271): 1.0.271 + the corrected network permission text, with the
  public 'new since 1.0.233' note: the Finance submission build (Eugene's choice). Running: markets-analysts
  (Antigravity; ANR-style analyst page, forward analyst counts).
- 2026-12-11 UTC worker markets-analysts (Antigravity Gemini 4 Neon; merged bafd2d0, beta 1.0.273): Bloomberg forward analyst counts on NTM/CY1–CY6 rows (mapped from `1FY..6FY` `BEST_EPS_NUMEST`), Bloomberg ANR analyst-recommendations page second-to-last (left stats column with 4w consensus arrow & `targets/analysts`, right stacked `%Buy/%Hold/%Sell` bars + Target/Price lines + `Spread (Tgt-Px)` area panel, `6M/1Y/2Y/5Y` picker/chips; BDP + BDS `BEST_ANALYST_RECS_BULK` + BDH 2Y weekly / 5Y monthly; FMP summary + quiet-402 history/brokers; Twelve Data omitted; Demo invented) and Analysts broker page last (`N of M, newest first`), 9 languages, no orange in phone palette. Live Bloomberg shape check (NVDA, IBM, 700 HK: 7/7 counts, weekly=108, monthly=62, brokers 40/91, 34/34, 40/82), `tsc`, app build, and 1,765/1,767 tests pass (2 skipped, 0 fail); Demo previews in `.local/markets-analysts/`. See docs/markets.md and docs/worklog.md.
- 2026-12-11 UTC beta 1.0.271 (bridge 1.0.271): worker markets-cache (Antigravity) merged: Markets opens from saved data
  (phone; bridge .local/markets-cache/) and refreshes in the background; FMP rows give their reason; one phone
  watchlist; quota line from 80%. Open: his phone/G2 check. The Finance submission moved to 1.0.272 (entry above).
- 2026-12-11 UTC beta 1.0.270 (app only): 1.0.269 re-uploaded with the public 'new since 1.0.233' note: the build
  Eugene submits to the Finance track.
- 2026-12-11 UTC worker hud-home-editor (Claude; NOT merged): from Eugene's G2 check of 1.0.275 (v1's 4th message line cut at
  the bottom): checks and preview fill every list to its maximum, text or a slot past the screen edge is an error;
  docs/hud-home/designs/v1.1-investor.json = v1 with the two lists 9 px up (clean). Open: beta of v1.1 (coordinator).
- 2026-12-11 UTC worker hud-home-editor round 3 (Claude; NOT merged): mirror pairs, snapping, keep-clear as a force,
  smooth 16-level rendering, the Garmin faces' OFL outline fonts (docs/hud-home/fonts/). Open: Eugene's review.
- 2026-12-11 UTC worker hud-home-editor round 2 (Claude; NOT merged, docs and scripts only): Eugene's comments on the
  editor: five starting designs, HUD Desk's pixel fonts (scripts/build-hud-home-fonts.mjs), full keyboard use, nothing
  decorative (arc = a meter for any field), whole-pixel line weights, a cut-corner high-tech look; design file
  version 2 (v1 imports upgraded). Open: Eugene's review in the worker's terminal, then merge. See docs/worklog.md.
- 2026-12-11 UTC worker hud-home-editor (Claude; merged 8419315, docs only): HUD home design editor docs/hud-home/hud-home-editor.html
  (slots x field catalogue, aircraft-HUD stroke drawing, design file hud-home-design.json). Open: Eugene shapes the design; glasses build later.
- 2026-12-11 UTC worker markets-cache (Antigravity Gemini 4 Neon; merged f9f02b8, beta 1.0.271): saved-first Markets rendering on glasses & phone (no spinner when saved, background replace, old marker on fail, `saved Nms / fresh Nms` Diagnostics, forced Refresh), phone IndexedDB cache (5 MB LRU) + paced background company top-up (<=3/min), bridge `.local/markets-cache/` disk cache surviving restarts with incremental Bloomberg intraday, FMP blank-row fix (every unpriced row shows `?` + reason), ONE unified phone watchlist (Twelve Data order first; Bloomberg separate), minimal 80%/100% quota source line (9 languages, silent on Settings & paid plans), and call savings (0 FMP calls on same-day company reopen; combined radio never calls FMP quote unless Twelve Data fails). 1,753/1,755 tests pass (2 skipped, 0 fail). See docs/markets.md and docs/worklog.md.
- 2026-12-11 UTC beta 1.0.269 (bridge 1.0.269): Finance contest candidate: Markets settings redesign (three radios,
  Yahoo and the Demo radio removed), index charts on free keys (3-month daily + 'Today via SPY'), Usage with Fable and
  Cursor groups. Open: his check, then the Finance submission (store/listing.md draft).
- 2026-12-11 UTC worker markets-settings-finish (Claude; merged, beta 1.0.269): finished the split's WIP: three source radios (Twelve
  Data + FMP default, FMP, Twelve Data; Bloomberg when offered) on phone and glasses, Demo radio and Yahoo (app and bridge)
  removed, keys per radio with 'Get a free key', one terms line. Open: his check.
- 2026-12-11 UTC worker markets-settings-split (Cursor Grok 4.7; merged with markets-settings-finish, beta 1.0.269): phone Markets keeps the watchlist; the data source, keys and move threshold live in a collapsible Settings > Markets card. Open: coordinator merge. Design update in progress: three radios, Yahoo and the Demo radio removed.
- 2026-12-11 UTC worker usage-fable-cursor (Codex GPT-6; merged, beta 1.0.269) added Claude Fable, Cursor model pools and blank missing resets on glasses and phone. See docs/worklog.md.
- 2026-12-11 UTC beta 1.0.268 (bridge 1.0.268): worker coding-ask-dialog (Claude) merged: Claude Code's question dialog
  answered from the G2 (arrow keys + Enter, reviewed free text). Open: his G2 check. Running: markets-settings-finish
  (Claude, contest build), markets-index-charts (Antigravity).
- 2026-12-11 UTC worker coding-ask-dialog (Claude; merged, beta 1.0.268): Claude Code's question dialog from the G2: choices by
  arrow keys + a screen check + Enter (never a digit, which the 'Type something' row typed as text), 'Type something'
  through the usual review, typed text refused while a dialog is on screen. Open: merge, beta, his G2 check (TODOS.md).
- 2026-12-11 UTC worker markets-index-charts (Antigravity Gemini 4 Neon; NOT merged): free-plan index charts (3-month daily close page 1 via FMP EOD light / Twelve Data 1day fallback + 'Today' ETF stand-in page 2 for ^GSPC/SPX->SPY, ^NDX/NDX->QQQ, ^IXIC->QQQ as Nasdaq 100 ETF, ^DJI/INDU->DIA; skipped for HSI; real intraday & stocks unchanged; index quote hides Mkt cap 0 / shares / P/E; UTC-day cache + counters; 9 languages; 1,721/1,723 tests pass, 2 skipped, 0 fail; previews in `.local/markets-index-charts/`).
- 2026-12-11 UTC beta 1.0.267 (bridge 1.0.267, app unchanged): worker watch-dictation-parts (Codex, via the HUD Watch
  coordinator) merged: long watch dictations upload in parts (bodies over about 43.6 KB were cut on the way). Orca
  issue #64010 filed (deletes fail because Orca recreates a terminal in the worktree), comment on #21763.
- 2026-12-11 UTC beta 1.0.266 (app only, bridge 1.0.264): worker reader-airplane (Claude) merged: the Reader is offered
  in airplane mode from any module and opens the phone's copies (broken since 1.0.244). Open: his airplane test.
- 2026-12-11 UTC worker reader-airplane (Claude; merged, beta 1.0.266): the Reader is offered in airplane mode from any module
  (glasses list, strip, Tab/Ctrl+4, phone bar); cause: offline start offered it only when the saved module was 'reader'
  (13f1e27f), exposed by 1.0.244's offline module list (1ab5a784). Open: his airplane test (TODOS.md). See docs/worklog.md.
Updated 2026-12-11 UTC from the newest worklog entries:
- 2026-12-11 UTC Capital IQ Markets feasibility: user wants dummy-data testing. S&P's public REST guide has
  response examples. No public hosted dummy-data endpoint was identified. Local fixtures can exercise the Markets
  adapter. The Marketplace inquiry was never submitted. See docs/worklog.md.
- 2026-12-11 UTC worker ai-phone-openrouter (Codex, NOT merged): phone-owned OpenRouter key, direct AI Chat and IndexedDB history without a PC; see docs/ai-chat.md and docs/worklog.md.
- 2026-12-11 UTC beta 1.0.265 (app only, bridge 1.0.264): worker markets-combined (Antigravity) merged: Twelve Data and
  FMP selectable together; the FMP watchlist key bug fixed. Open: his phone/G2 check with both keys.
- 2026-12-11 UTC beta 1.0.264 (bridge 1.0.264, app unchanged): worker watch-dictation-size (Cursor, via the HUD Watch
  coordinator) merged: the watch dictation log line has bytes= and seconds= (empty long dictations under study).
- 2026-12-11 UTC worker markets-combined (Antigravity Gemini 4 Neon; merged, beta 1.0.265): simultaneous Twelve Data + FMP phone source toggles (checkboxes on phone, independent `[x]`/`[ ]` rows on glasses, no third entry; Twelve Data quotes/intraday + FMP company data with cross-fallbacks, per-page attribution, independent counters, `shotMarketsLicence`) and FMP watchlist-key save bug fix (`deps.changed(next ?? undefined)` + stale `*-key-required` filter); 1,695/1,697 tests pass (2 skipped, 0 failed); previews in `.local/markets-combined/`.
- 2026-12-11 UTC beta 1.0.263 (bridge 1.0.263): Eugene's Messaging tap design merged (worker chat-voice-translate,
  Antigravity): tap hints, a choice bar for several actions, on-demand translation, retry. Open: his G2 check.
- 2026-12-11 UTC beta 1.0.262 (bridge 1.0.262, app unchanged): worker watch-speech-resident (Codex) merged: FunASR stays
  loaded while a watch key exists, so watch dictation never waits for a cold start (was 15 s); about 1.4 GB.
- 2026-12-11 UTC worker watch-speech-resident (Codex; merged, beta 1.0.262): FunASR stays loaded with a watch key by default, retries failures after ten minutes, and watch dictation logs the engine.
- 2026-12-11 UTC worker chat-voice-translate (Antigravity Gemini 4 Neon; merged, beta 1.0.263):
  Eugene's Messaging tap-action design (single-action `[Tap to …]` hints, multi-action `Image Transcribe Translate Link`
  inline choice bar + fallback list, on-demand per-page translation when `Translate: Off` alongside automatic
  `Translate: <language>`, shared script/Latin foreign detection in `app/src/chat-lang.mjs`, transcription reflow
  tracking, working ignore and `[Tap to retry]`, 9 languages, 8 official G2 simulator `-v2` previews). 1,680/1,682
  tests pass (2 skipped, 0 failed). Open: real G2 check.
- 2026-12-11 UTC beta 1.0.261 (bridge 1.0.261, app unchanged): worker watch-transcript-engine (Codex, via the HUD Watch
  coordinator session) merged: watch transcripts carry an optional `engine` for the watch's 'PC bridge: <engine>'.
- 2026-12-11 UTC beta 1.0.260 (bridge 1.0.260): worker usage-antigravity (Codex) merged: Antigravity (Gemini; Claude
  + GPT) on Coding's Usage page, glasses and phone. Open: his check.
- 2026-12-11 UTC beta 1.0.259 (bridge 1.0.259): workers chat-voice-translate (Antigravity) and markets-chart-axes
  follow-up (Cursor) merged: Messaging voice notes transcribe on a click with status-row hints and failure reasons,
  translation into nine languages; every ticker opens on its intraday chart, smaller axis labels; 'OK go'. Open: his
  answer on his tap design (bottom-bar choice of actions) and on Cantonese vs Mandarin (asrLanguage 'yue' pinned);
  HUD Watch build 90,076 B (Dictate first, hud-watch e615ff4) sideloaded
  2026-12-11 07:56Z by the HUD Watch coordinator session (it does every watch sideload); its worker
  watch-transcript-engine (orca-glass, `engine` field on watch transcripts): merged, beta 1.0.261.
- 2026-12-11 UTC Eugene's checks PASSED: G2 dictation (1.0.254), watch dictation (1.0.256), Orca chat view (1.0.257),
  chart axes (1.0.258; follow-ups to markets-chart-axes: smaller axis labels, chart as page 1 of every ticker).
  Quick reply 'OK, go ahead' -> 'OK go' (bridge/config.json, live after restart, version bump at the next release).
  watch-dictate-first (Claude, hud-watch e615ff4, pushed to hud-watch main): Dictate first in both Reply menus.
- 2026-12-11 UTC worker chat-voice-translate (Antigravity; merged, beta 1.0.259): Messaging clicks transcribe voice notes before opening photos, adds 'Transcribe voice notes' menu item, localized status-row hints/progress/failures (glasses native/fine + phone preview), 9-language Translate picker/select with bridge `target` + `chatTranslateTargets` gating, and FunASR `auto` default for Chinese voice notes. See docs/chat.md and docs/worklog.md.
- 2026-12-11 UTC worker markets-chart-axes (Cursor; merged, beta 1.0.259): smaller axis labels (Scientifica on the glasses, 0.82 scale on the phone) and the intraday chart as page 1 of every ticker, index or stock. Open: coordinator merge. See docs/worklog.md.
- 2026-12-11 UTC worker usage-antigravity (Codex; merged, beta 1.0.260) added Antigravity's Gemini and Claude + GPT usage windows to the bridge, glasses and phone. See docs/session-reader.md and docs/worklog.md.
- 2026-12-11 UTC beta 1.0.258 (app only, bridge 1.0.257): worker markets-chart-axes (Cursor) merged: labelled X and Y
  axes on every Markets chart, glasses and phone. Intraday axis times are in the phone's zone (the page's clock).
  Open: his G2/phone check.
- 2026-12-11 UTC beta 1.0.257 (bridge 1.0.257, app unchanged): worker coding-chat-wrap (Claude) merged: Coding pages
  read the same when Orca shows a session in chat view (narrow hidden PTY): transcript first, Orca's agent read, then
  the screen rejoined at its own width. Open: his G2/watch check in chat view (TODOS.md).
- 2026-12-11 UTC beta 1.0.256 (bridge 1.0.256, app unchanged): worker watch-speech-warm (Codex) merged: HUD Watch
  dictation timed out on a cold FunASR start (36.7 s after a restart); the worker now warms on watch activity and at
  start, stays 10 min after watch use, backs off failed warm-ups. Open: his watch dictation check; workers
  markets-chart-axes (Cursor) and coding-chat-wrap (Claude) running.
- 2026-12-11 UTC worker watch-speech-warm (Codex; merged, beta 1.0.256) added background FunASR warm-up with ten-minute failure backoff, a ten-minute watch idle window, dictation stage timings, and a five-second watch wait for busy Whisper. See docs/watch-api.md and docs/worklog.md.
- 2026-12-11 UTC worker coding-chat-wrap (Claude; merged, beta 1.0.257, bridge only): Orca's chat view leaves a session's PTY
  10-22 columns wide and most panes read the screen, so Coding pages broke. Now 'quit' Orca records bind the
  transcript, a narrow pane reads its transcript (else Orca's own `agent read`), and the screen reflow uses a narrow
  capture's own width and rejoins cut paths/URLs; wide captures unchanged. Open: his G2/watch check. See docs/worklog.md.
- 2026-12-11 UTC worker markets-chart-axes (Cursor): labelled X and Y axes on every Markets chart (intraday line, EPS, GAAP EBIT, revenue and EBIT segments) on the glasses and the phone. Merged, beta 1.0.258.
- 2026-12-11 UTC beta 1.0.255 (bridge 1.0.255, app unchanged): worker watch-say-errors (Antigravity) merged: HUD Watch
  send failures answer explicit codes (409 terminal-closed / read-only, 502 send-uncertain, 503 orca-unavailable) and
  every watch 5xx logs a filtered reason. The two coding/say 500s of 2026-12-10/11 stay unexplained (no reason was
  logged then). Open: the watch app's wording (hud-watch).
- 2026-12-11 UTC beta 1.0.254 (bridge 1.0.254): worker voice-path (Codex) merged: voice was off on the bridge PC since
  2026-12-09 (another tool's whisper-cli shim on PATH hid the bundled whisper-server), so Messaging could not dictate a
  reply; the bridge now finds its bundled server, logs what is missing, and a hold with voice off says so.
- 2026-12-11 UTC worker voice-path (Codex; merged, beta 1.0.254) fixed bundled Whisper discovery and added a localized hold status on Messaging, Coding and AI Chat. See docs/worklog.md.
- 2026-12-11 UTC worker watch-say-errors (Antigravity; merged, beta 1.0.255): HUD Watch API adds explicit Coding refusal/delivery codes (`409 terminal-closed`, `409 read-only`, `502 send-uncertain`, `503 orca-unavailable`) and logs one filtered 200-char reason line for every watch answer >= 500 (never `input.text` or tokens); glasses `/api/say` unchanged; 1,618 tests (1,616 pass, 0 fail, 2 skipped); watch repo wording NOT changed. See docs/watch-api.md and docs/worklog.md.
- 2026-12-11 UTC beta 1.0.253 (bridge 1.0.253): workers markets-fmp (Antigravity) and markets-yahoo (Codex) merged:
  FMP phone source with the user's key (company pages, consensus, surprises, segments, intraday); Yahoo Finance as a
  PERSONAL-ONLY bridge source, off unless the bridge's own local setting enables it (steps in CLAUDE.local.md; no
  public instructions). Privacy page naming the Markets sources published. Open: Eugene's FMP free key and checks;
  Yahoo live check of quotes/company (the crumb answered 429 on 2026-12-11).
- 2026-12-11 UTC worker markets-fmp (Antigravity; merged, beta 1.0.253): Financial Modeling
  Prep (`fmp`, label `FMP`) phone source with user's own key (`apikey` query param on simple GET because OPTIONS
  preflight with `apikey` header returned HTTP 401; `app/app.json` whitelist stays `[]`), filling watchlist, intraday
  5-min chart, Price & consensus and CompanyView (valuation, forward multiples with analyst counts, 8-quarter EPS
  surprises, 5 reported years + estimates, LTM, revenue segments; indices `^GSPC`/`^IXIC`/`^DJI` quote + intraday only),
  HTTP 402/403 `'Not in your FMP plan'` per row/section, daily 429 reset (3 PM EST / 20:00 UTC) and UTC-day call counter
  (`FMP calls today: N (this phone)`), nine languages, `FMP_SIGNUP_URL` constant, privacy policy updated (Yahoo kept
  personal-only, out of README/store/site). `tsc`, app build and 1,612 tests (1,610 pass, 0 fail, 2 skipped) passed;
  simulator previews (including picker with/without Yahoo) in `.local/markets-fmp/`. See docs/markets.md and docs/worklog.md.
- 2026-12-11 UTC worker markets-yahoo (Codex; merged in 6f58078), follow-up: Yahoo is personal-only and off by default. Only
  the bridge's local config can enable its capabilities and routes. The phone shows it when that bridge advertises it.
- 2026-12-11 UTC worker markets-yahoo (Codex; merged in 6f58078): opt-in Yahoo Finance through the PC bridge, with
  its own watchlist, company and detail data, and intraday charts. Live charts passed by shape for five symbols.
  Yahoo rate-limited the live crumb. App tsc, build and 1,600 tests (1,598 pass, 0 fail, 2 skipped). See docs/worklog.md.
- 2026-12-10 UTC beta 1.0.252 (app only, bridge 1.0.250): worker markets-marks (Codex) merged: HUD Desk Markets uses the house marks on the glasses
  and phone, with per-provider seen prices and a 1% default threshold in Settings > Markets. App tsc, build and
  1,589 tests (1,587 pass, 0 fail, 2 skipped). Demo simulator captures in `.local/markets-marks/`. See
  docs/worklog.md and docs/markets.md.
- 2026-12-10 UTC beta 1.0.251 (app only, bridge 1.0.250): worker markets-twelve-credits (Antigravity) merged: Twelve
  Data daily-limit messages with the reset time, this phone's credits today, a provider switch reads at once, failed
  rows retry on Refresh. Contest: Finance entry text and 'new since 1.0.199' note due about Sat
  12 Dec (TODOS.md). Open: Eugene's phone/G2 check of 1.0.249 gestures and of the Bloomberg chart (1.0.250).
- 2026-12-10 UTC beta 1.0.250 (bridge 1.0.250): worker markets-intraday-bridge (Cursor) merged: Bloomberg intraday bars
  (GET /api/markets/intraday), so Bloomberg ticker pages draw the intraday chart. Bridge restarted; live route check by
  shape passed (SPX, NDX, HSI, NVDA).
- 2026-12-10 UTC worker markets-twelve-credits (Antigravity; merged, beta 1.0.251, app/docs/tests only): Twelve Data daily-credit
  indicator (glasses row 0 `Daily limit, resets HH:MM`, affected rows `Today's credits used up, resets HH:MM`, phone
  watchlist top banner `Twelve Data: today's credits used up, resets HH:MM`; per-minute `s` <= 90 then `min`), phone
  UTC-day credit counter (`Twelve Data credits today: N (this phone)`, persisted across reloads; `/api_usage` costs 1
  credit so never called), nine languages, and 1.0.248 'no price' fixes (provider switch now refreshes instead of
  rendering bare placeholders; error rows no longer cached for 60 s; minor-unit 3-letter currencies accepted).
  `tsc`, app build and `node --test --test-concurrency=8 tests/*.test.mjs` (1,578 tests, 1,576 pass, 0 fail, 2 skipped)
  passed. See docs/markets.md and docs/worklog.md.
- 2026-12-10 UTC beta 1.0.249 (app only, bridge 1.0.245): workers preview-gestures (Claude) and markets-manual-refresh's
  intraday app follow-up (Codex, 80dd83e) merged. Twelve Data prices and the intraday chart work on his phone.
- 2026-12-10 UTC worker markets-manual-refresh (Codex; merged, beta 1.0.249): every HUD Desk ticker page uses the company
  picture layout. The intraday line appears on the first quote page and after the company overview, with the same
  chart on the phone. Bloomberg waits for the advertised bridge route. Twelve Data shares its credit budget with
  quotes. See docs/markets.md and docs/worklog.md.
- 2026-12-10 UTC worker preview-gestures (Claude; merged, beta 1.0.249, app only): the phone's 'On your glasses' preview is
  the ring: tap = click (a list row: cursor there, then click), double-tap = back (never closes the app), hold = the
  long-press actions as a list (talk pages: the ring's hold), swipes up/down = cursor, left/right = pages. Simulator check
  passed (scripts/check-preview-gestures-simulator.mjs). Open: his phone check. See docs/session-list.md and docs/worklog.md.
- 2026-12-10 UTC beta 1.0.248 (app only, bridge 1.0.245): markets-manual-refresh follow-up (Codex) merged: highlighted ticker headers and
  display choices on both ticker views, chart page hints on the glasses, and a Charts jump on the phone.
  Company tickers stay in their layout while loading and on provider errors. All seven large-cap fixture pages
  fit every font setting. See docs/markets.md and docs/worklog.md.
- 2026-12-10 UTC worker markets-intraday-bridge (Cursor; merged, beta 1.0.250): Bloomberg intraday bars on
  GET /api/markets/intraday (today's session, or the last one before the open; 5-minute bars, at most 120 points).
  Live check: TRADE for SPX, IBM, 700 HK, EURUSD and CL1; 700 HK was not live (before the Hong Kong open). No app
  change, no beta, no bridge restart. See docs/markets.md 'Intraday chart'.
- 2026-12-10 UTC beta 1.0.247 (app only, bridge 1.0.245): worker markets-manual-refresh (Codex) merged: Markets reads on open and
  Refresh. Phone taps share a ticker read with the glasses. Paging, searching and backing out use the
  displayed snapshot. A failed read keeps available data and its time with an old marker. See docs/markets.md.
- 2026-12-10 UTC beta 1.0.246 (app only, bridge 1.0.245): worker markets-company-app (Claude) merged: the Markets
  company view (overview, forward multiples, quarterly beats, fiscal years, EPS/EBIT/segment charts) on the glasses
  and the phone for Bloomberg and Demo data; phone tap opens a ticker on the G2; Twelve Data keeps its quote page.
  Live Bloomberg answer checked by shape through the bridge (NVDA, 700 HK). Open: his G2 and phone check; NTM/CY
  analyst counts are blank from Bloomberg (FY and quarterly counts exist). See docs/markets.md.
- 2026-12-10 UTC beta 1.0.245 (bridge 1.0.245): worker phone-bar-icons (Cursor) merged: the phone bottom bar is icons only
  (aria-label and title keep the name; a filled pill marks the page on screen). The selected icon stacks above
  the pill in the pill's ink (black on the green pill in the dark theme, 11.19:1; the accent on the light tint,
  5.42:1). Seven 44 px buttons, 316 px, fit a 320 px phone. A glasses picture of Markets shows a licence line
  for Bloomberg or Twelve Data and none for Demo. Rebased on main b40052b. npm test 1,529 tests, 1,527 pass,
  0 fail, 2 skipped. Same beta ships the Bloomberg company route (entry below; app pages: worker
  markets-company-app). Open: his phone check. See docs/worklog.md.
- 2026-12-10 UTC beta 1.0.244 (app; bridge 1.0.242): worker markets-twelvedata (Codex) merged: Markets without a PC
  (Twelve Data with the user's own key on the phone, per-source watchlists, 8 requests a minute shared, cached quotes
  with their time). HUD Desk's network whitelist kept [] (coordinator; a listed origin could block every user's
  bridge; Twelve Data works with [] on his installed 1.0.244, 2026-12-10). Open: workers markets-company-bridge (Codex) and
  markets-company-app (Claude) for his investor company view; phone-bar-icons (Cursor). Contest: HUD Desk in the
  Finance track, posts drafted in store/promo-posts-2026-12.md (TODOS.md).
- 2026-12-10 UTC worker markets-company-bridge (Codex; merged 1814ce8, live in bridge 1.0.245): added the private Markets company route,
  Bloomberg fiscal history and product segments, and a 15-minute fundamentals cache. Live checks on IBM, NVDA
  and 700 HK passed both arithmetic checks. NTM and CY analyst counts were empty for all three. Product segment
  EBIT was available for NVDA. See docs/markets.md and docs/worklog.md. App pages and release are separate.
- 2026-12-10 UTC beta 1.0.242 (bridge 1.0.242): worker markets-currency (Cursor) merged: Bloomberg BEst
  EPS, sales and EBITDA are converted into the quote currency with an EQY_FUND_CRNCY override. A minor-unit quote
  keeps Bloomberg's spelling (GBp, ZAr, ILs were checked; the major currency misses the P/E by the 100x minor-unit
  factor). When CRNCY is missing or not three letters, the label is the EQY_FUND_CRNCY answer. Live check, no
  figures: 700 HK price HKD / fund CNY / estimates HKD, P/E yes; BABA price USD / fund CNY / estimates USD, P/E yes;
  SPX and IBM both USD, P/E yes. npm test 1,503 tests, 1,501 pass, 0 fail, 2 skipped. See docs/markets.md.
- 2026-12-10 UTC beta 1.0.243 (app only, bridge 1.0.242): worker module-strip (Claude) merged: a click on row 0 opens the module strip
  (every offered module in the phone bar's order, the one on screen bracketed; swipe to move, click to switch, click
  the same one / double-click / Esc to close; Tab and Ctrl+1..5 still switch directly). Short forms only where full
  names do not fit (today: native Japanese, AI Chat -> AI). Keys page row 'Module strip, next'. See docs/worklog.md and
  docs/session-list.md 'Module strip'. Open: his G2 check; site/index.html wording (needs his OK).
- 2026-12-10 UTC beta 1.0.241 (bridge 1.0.241; restarted, capabilities show markets): workers markets-core (Claude)
  and markets-phone (Codex) merged. HUD Desk Markets module: Bloomberg through the bridge (bridge/markets.mjs,
  bridge/markets-bloomberg.mjs + .py: Python blpapi worker, BDP, BEST_* 1FY/2FY), glasses watchlist and detail pages,
  phone Markets card, Demo data, nine languages; HUD Markets (`npm run markets:pack`, com.eugene8080.hudmarkets) for
  Even's Finance track: demo data and Twelve Data with the user's own key; shapes in app/src/markets-contract.ts.
  Live field check 2026-12-10: fields all exist; estimates of CNY reporters (700 HK, 9988 HK, BABA US) came in CNY
  under the price currency's label (fixed in beta 1.0.242, entry above). Open: his G2/phone check, Twelve
  Data BYOK terms, creating HUD Markets on Even Hub (TODOS.md). Module strip on row 0: beta 1.0.243 (entry
  above). See docs/markets.md.
- 2026-12-10 UTC beta 1.0.240 (bridge 1.0.240, app unchanged): worker watch-thread-speed (Codex) merged: the bridge
  reads Orca (terminal list/show/read, worktree ps, agent list) over Orca's local Windows pipe, falling back to the
  orca CLI on any failure; the watch coding thread route reads in parallel and serves older pages from memory while
  the terminal and transcript revision match. Worker's read-only measure: newest page 1.3-2.0 s -> 7-156 ms, older
  pages 3-4 ms. Watch build 79,132 B (lighter taps, faster glides, Coding prefetch) sideloaded with an empty app log
  file for [perf] lines. His swipe log (2026-12-10, 34 lines, sent to hud-watch): median frame 78 ms, draw 64.5 ms
  (about 80%), so swiping is draw-bound on the watch; bridge Coding pages 5-72 ms on 1.0.241. Build 83,484 B (scroll
  cache) measured the same evening: about 18 fps with the cache against 14 without, taps 15 ms; layout on opening a
  Coding thread (about 1.1 s) is what remains (hud-watch). See docs/worklog.md.
- 2026-12-10 UTC beta 1.0.239 (bridge 1.0.239, app unchanged): workers watch-crop (Claude) and watch-who (Cursor)
  merged for HUD Watch: `src` in every chat photo answer and an optional `crop` (source pixels, clamped, never
  enlarged; downloaded pictures kept 5 min in memory) for sharp zoom; `who`/`join` per coding thread line for chat
  bubbles. The photo through Garmin's servers on 443 PASSED (2026-12-10). Watch builds 69,564 B (hud-watch) and
  72,796 B and 74,492 B (coordinator) sideloaded. His zoom with crops PASSED the same day ("photos
  work zoom works"; 6 requests from the kept picture at 106-150 ms, Garmin fetched 20-44 KB JPEGs). See docs/worklog.md.
- 2026-12-10 UTC beta 1.0.238 (app only, bridge 1.0.237): worker hermes-filter (Codex) merged: Filter by Agent reads
  All agents, Claude, Codex, other agents, Hermes Agent last; All agents includes Hermes; under All agents the
  workspace picker lists Orca sections then Hermes Bots / Sessions / Scheduled jobs, each group on its own saved
  selection. Reverses the 2026-11-05 split at Eugene's request. His G2 and phone check open.
Updated 2026-12-10 UTC from the newest worklog entries:
- 2026-12-10 UTC phone Tailscale stuck (Claude, worktree tailscale-reconnect; exploration, no code): the app can tell
  'Tailscale off on the phone' (fast fail) from 'stuck or PC asleep' (timeout) but cannot reconnect it (no SDK call;
  Tailscale's connect action is not web-reachable); a phone automation app can. Options A/B/C wait on Eugene.
  docs/tailscale-reconnect.md.
- 2026-12-10 UTC lifestyle Short rendered with HyperFrames (worktree huddesk-vid, Claude; Eugene's request): same cut, no
  extras, in the new gitignored `.local/video/lifestyle/hyperframes/` (project `lifestyle-short/`, renders
  `out/...-hf-music.mp4` and `-hf-narrated.mp4`); nothing in out/ or music/ changed. Timing identical; the picture is
  further from the shot clips than the published file (green glasses text), and the music-only sound is limited about
  1.2 dB. Open: whether he wants HyperFrames extras. See docs/video/storyboard-lifestyle.md.
- 2026-12-10 UTC lifestyle Short (worktree huddesk-vid, Claude; branch not merged): a third cut 9x16-short at 58.4 s
  (YouTube blocks a claimed Short over one minute); `node scripts/make-video.mjs --lifestyle --cut short`, sound by
  music/lifestyle_master_short.py; out/hud-desk-lifestyle-9x16-short-music.mp4 and -narrated.mp4. PUBLISHED on
  YouTube by Eugene 2026-12-10 (music-only): https://www.youtube.com/shorts/MG6FFBWgG-8. See
  docs/worklog.md and docs/video/storyboard-lifestyle.md 'The Short'. Same day two other 9:16 POV framings (a moved
  crop; a band with black above) were rejected by Eugene and reverted: the Short keeps the centred crop.
- 2026-12-10 UTC privacy policy (coordinator; website only): store/privacy-and-terms.md and site/privacy.html now
  name the cloud choices for voice and pictures, Antigravity in AI Chat, News feeds, library folders, the share sheet,
  the Chrome extension and the phone's offline copies; home page 'Where each part runs' table to match. Published with
  Eugene's OK. See docs/worklog.md.
- 2026-12-10 UTC HUD Watch build 60,396 B (hud-watch ea83d77) sideloaded to his watch (read back identical); the
  watch used the bridge after it. Open: his photo try through Garmin's servers on 443. See docs/worklog.md.
- 2026-12-09 UTC video tools (coordinator): Claude Eyes, the HyperFrames skills and Take One installed as Claude skills
  on the bridge PC; the skill files live in Eugene's skills repo (plugins `video` and `hyperframes`), linked by
  junctions in %USERPROFILE%\.claude\skills; HyperFrames telemetry off; Eyes checked on the lifestyle cut. See
  docs/worklog.md.
- 2026-12-09 UTC HUD Watch photos: Funnel moved from :10000 to port 443 (coordinator; no beta). The watch asked for a
  photo and Garmin's image servers never reached :10000 (no request logged). On 443 a real link passes through
  Funnel's public ingress (HEAD/GET 200, other paths 404); :10000 off. Open: Eugene's photo try on the watch (the
  newer 60,396 B build was sideloaded 2026-12-10, entry above). Undo: `tailscale funnel --https=443 off`.
  Same day, no beta: createBridge no longer reads the live watch block by default (only the bridge's own start
  passes it); test bridges had tried to bind the listener's port once it was set.
- 2026-12-09 UTC beta 1.0.237 (bridge 1.0.237, app unchanged): worker watch-public-img (Cursor) merged: Garmin's
  servers (not the phone) fetch makeImageRequest, so watch photos 404'd on the tailnet-only bridge. Optional second
  listener on 127.0.0.1 (watch.publicImages {port, origin}) answers only GET/HEAD /api/watch/img/<token>; Funnel
  pointed at it on :10000 (Eugene approved 2026-12-09; moved to 443 the same day, entry above); the private-host gate
  refuses Tailscale-Funnel-Request. Live check in the worklog.
- 2026-12-09 UTC lifestyle sound (coordinator): music-only versions on Pixabay 'Product Launch' (0-16.7 s + 2-bar
  loop); narrated versions on Jonas Blakewood 'Background Music' (8-bar jump; Noah, 9 lines, each inside its shot). docs/video/storyboard-lifestyle.md
  'Sound'. Sound fixed 2026-12-09 (v4; the cause was level); upload the .mp4 files. The store answer's raw '**':
  Eugene 2026-12-09 'leave it' (TODOS.md known limitations).
- 2026-12-09 UTC worker cafe-swipe (Cursor, merged; no beta, app unchanged): lifestyle cafe POV plays Eugene's
  tap+swipe clip once, the glasses turn Pg1/3 -> Pg2/3 on his swipe frame (~5.20 s) with a Swipe badge; cuts 72.3 s.
  A phone-preview swipe already paged Coding answers (the new test passes on main's app code), so the worker's
  app/src/main.ts edit was not merged; the test was. See docs/worklog.md.
- 2026-12-08 UTC beta 1.0.236 (bridge 1.0.236, app unchanged): worker watch-photos (Claude) merged: HUD Watch chat
  photos: messages carry photo: true; POST /api/watch/chat/photo -> a one-time /api/watch/img/<token> link (60 s,
  3 fetches, no Authorization, private-host gate) to a JPEG within 454 px and 60 KB. Live check in the worklog.
- 2026-12-08 UTC worker video-lifestyle (Claude; NOT merged, nothing published): lifestyle video, 4 situations (cafe keyboard,
  plane offline Reader, couch voice reply, store AI Chat by voice with a checked local Ollama answer). Wide shots: Eugene's
  AI stills (Ken Burns; exact file names only, drafts ignored) with a floating panel of the REAL recorded glasses frames on
  the side he faces (positions tuned per picture apply only to that file); POV shots still on placeholders.
  `node scripts/make-video.mjs --lifestyle`, docs/video/storyboard-lifestyle.md, prompts docs/video/lifestyle-shots.md.
  Cafe uses his final still-1-cafe_v2.jpeg by name; HUD Desk icon on the end card and first shot. Waits on his
  Higgsfield clips; music by the coordinator. See docs/worklog.md.
- 2026-12-08 UTC beta 1.0.235 (bridge 1.0.235, app unchanged): worker watch-paging (Cursor) merged: the HUD Watch
  thread route wraps lines at 80 instead of clipping, takes n=1-40 (default 12) and pages back with an opaque
  `older`/`before` cursor (409 cursor-expired). Bridge restarted; live check in the worklog. Watch side: hud-watch.
- 2026-12-08 UTC worker site-video (Cursor; NOT merged, no push): click-to-load YouTube tour on the home page after the hero
  (local poster, youtube-nocookie iframe only after play; short link; privacy 'This website' sentence). See docs/worklog.md.
- 2026-12-08 UTC worker video-tour (Claude; NOT merged, nothing published): promotional video of 1.0.233 from the simulator
  with the store fixture (STORE_VIDEO=1): scripts/make-video.mjs, scripts/video-compose.py, scripts/video-assets.mjs,
  docs/video/storyboard-1.0.233.md; 30 scene clips + order.txt in .local/video/scenes/, tour 239.5 s with narration and silent,
  short 56.6 s. AI output local only. See docs/worklog.md.
- 2026-12-08 UTC beta 1.0.234 (bridge 1.0.234, app unchanged): worker watch-api (Codex) merged: HUD Watch bridge API
  v1 (docs/watch-api.md): `/api/watch/*`, a watch key (`npm run watch:key -- new|revoke|status`, hash in .local/)
  that opens only those routes, Ogg Opus / WAV dictation (en = the phone's voice setting, yue/auto = local FunASR).
  Bridge restarted; live checks passed (worklog). The key is made and in hud-watch's config.local.json. Watch app:
  private repo hud-watch (M0 done there). His watch checks open.
- 2026-12-08 UTC beta 1.0.233 (app only, bridge 1.0.232): the 1.0.232 app re-uploaded with the public 'new since
  1.0.199' note for the Even Hub submission (the note belongs to the build). SUBMITTED by Eugene 2026-12-08 16:15 UTC
  (In Review), entered in Even's 'Daily Utility' campaign, track Routines: must be PUBLISHED before 21 Dec 00:00 GMT+8.
- 2026-12-08 UTC worker store-1232 (Claude; NOT merged, no beta, nothing published): 1.0.232 listing material: store text
  (description 1,811 characters, what's new 351), screenshots 38-48 + phone-reader (fixture now has invented papers, a PC library
  and one public-domain article, 'Is There a Santa Claus?', The Sun, 1897), gallery, website module tabs + Reader text (site/ NOT to
  merge without Eugene's OK), docs/release-notes/v1.0.232.md (draft), store/reddit-reader-post.md. See docs/worklog.md.
- 2026-12-08 UTC beta 1.0.232 (bridge 1.0.232): worker page-limits (Claude): preflight page validator
  (app/src/page-limits.ts), rejected-page report to Diagnostics and POST /api/diag/page ('[app] page rejected ...',
  sizes only), AI engine menu names 24 bytes, a rejected text page retries with short menu names then no menu,
  Settings > AI Chat engine cards. Cause of the Antigravity page rejection NOT found (passes every documented limit).
- 2026-12-08 UTC worker page-limits (Claude; NOT merged, no beta): page preflight validator (app/src/page-limits.ts) in rebuildPage/upgradeText; a
  rejected page is recorded in Diagnostics and sent to the bridge (POST /api/diag/page -> '[app] page rejected ...', sizes only); AI Engine menu name
  at most 24 bytes; a rejected text page retries with short menu names, then no menu; Settings > AI Chat engines are separate cards. The Antigravity
  page passes every documented limit in all nine languages, so the cause is NOT found. NOT done: his G2 check; coordinator merge / beta / restart.
- 2026-12-08 UTC beta 1.0.231 (app only, bridge 1.0.230): worker ai-page-reject (Cursor): every Reader long-press
  menu name clipped to 32 UTF-8 bytes (AI Chat skipped that clip; 'Engine: Antigravity Gemini 4 Hydrogen · Low' was
  44 bytes and the glasses rejected the chat page); a failed new-chat open deletes the empty chat. His G2 check open.
- 2026-12-08 UTC worker ai-page-reject (Cursor; NOT merged, no beta): Antigravity new-chat page rejected — AI Engine menu
  label over 32 UTF-8 bytes; reader menus always clip; empty new chat deleted on failed start. App only. NOT done: his G2
  check; coordinator merge / beta.
- 2026-12-08 UTC beta 1.0.230 (bridge 1.0.230): workers ai-flap (Claude: Antigravity catalog stale-while-revalidate,
  AI Chat failures show the reason, paper Location row both ways, Settings 'AI Chat' note row removed), fold-anchor
  (Cursor: phone folds keep the tapped row), reader-busy (Claude: Coding dots on Reader rows in progress),
  location-back (tests only). His G2/phone checks open.
- 2026-12-08 UTC worker ai-flap (Claude; NOT merged, no beta): Antigravity availability no longer flaps (stale-while-revalidate catalog);
  AI Chat failures always show a reason ('AI chat failed: <reason>'), a failed new chat returns to the engine list; a paper opened from
  the filtered Feed tab has the Location row (it had none); Settings > Local or cloud AI 'AI Chat' note row removed. App + bridge. NOT done:
  his checks; coordinator merge / beta / bridge restart; cause of the one bare 'AI chat failed' is still unknown.
- 2026-12-08 UTC worker fold-anchor (Cursor; NOT merged, no beta): opening or closing an AI Chat engine drop-down or a Settings /
  Reader / module card fold keeps the tapped row on screen (`keepInPlace` + overflow-anchor CSS). App only. NOT done: his phone
  check; coordinator merge / beta.
- 2026-12-07 UTC worker location-row (Cursor; merged, beta 1.0.229): Location: All / Phone missing on G2 — `offlineUsable`
  no longer waits for `offlineStore !== null`; store opens at connect; paper list opens it online before the menu.
  App only. NOT done: his G2 check; coordinator merge / beta.
- 2026-12-07 UTC worker phone-mirror-reader (Claude, merged, beta 1.0.228; app only): the phone's Reader Documents
  card draws the glasses' Reader list (tab and place in the title, Clipped/Feed/PC Library control with counts, the
  same rows and marks, a tap runs the glasses' click, a phone tab choice moves the glasses, offline copies); the
  long-press row 1133 reads 'Location: All' / 'Location: Phone'. His check open.
- 2026-12-07 UTC worker phone-filter-feeds (Claude; app only, merged, beta 1.0.227): 'Only on phone' / 'Show all' in each paper's
  headline list, one state shared with the Feed tab (on in one = on in all); filtered list = phone copies with `|P`, head
  `[Paper|P]`; offline unchanged. NOT done: his G2 check; coordinator merge and release.
- 2026-12-07 UTC worker archive-teaser (Cursor; merged, beta 1.0.226, bridge 1.0.226): a Wayback copy of a
  paywall page is a teaser (`archiveTeaserWhy`: short / part missing / word count / paywall wording); log archive=full|
  teaser; recheck demotes ready archive paywall saves. NOT done: merge, beta, restart; his live FT check.
- 2026-12-07 UTC worker flaky-convert (Cursor; NOT merged, no beta): the load-only 'Reader engines ... keeps the earlier
  text' failure was the real 700 ms timeout + up to 10 s kill-wait vs a wall-clock bound; held fake + injected timers;
  30/30 under parallel load; two full npm test 0 fail. TODOS item closed. Awaits coordinator merge.
- 2026-12-07 UTC worker reader-tabs-2 (Claude, merged, beta 1.0.225; app only): tabs renamed Clipped / Feed /
  PC Library (nine languages); online rows with a phone copy end `|P`; long-press 'Only on phone' / 'Show all' per tab (pref
  `reader-tab-phone`, tab shows `|P`). Offline unchanged. NOT done: his G2 check; coordinator merge and release.
- 2026-12-07 UTC worker page-scroll-2 (Cursor; merged, beta 1.0.224, bridge 1.0.224, extension 1.0.11): after a scroll, front-page
  links jobs wait 4 s quiet at the bottom (2 s if never scrolled); height growth at the bottom re-scrolls and restarts
  that quiet; log adds `articles=M`; a page feed with 0 article links keeps its last list (`no article links`).
  Extension 1.0.11. NOT done: his Reload of 1.0.11; live Sportsnet; coordinator release.
- 2026-12-07 UTC worker news-fonts (Claude, merged, beta 1.0.223; app only): 'Using font' and 'Extra dimming' in the
  long-press menu of the News headline/feed lists (online, offline) and the library lists, returning to the same row;
  the offline Saved tab and its count exclude News articles (Eugene: Saved is for shared/added articles).
- 2026-12-07 UTC worker ai-list-fail (Cursor, merged, beta 1.0.222; app only): glasses 'AI chat failed' after Antigravity +
 effort — `Object.hasOwn` in aiEffortName/aiEfforts on older WebViews; hasOwnProperty.call, safer aiHome catch with
 reason + New chat, per-row fallback; tests offline. NOT done: beta/push; his G2 check.
- 2026-12-07 UTC worker news-markers (Claude, merged, beta 1.0.221, bridge 1.0.221): News headline gutter '/'
 fetched unopened, '-' opened (bridge rows carry opened), moving dots while fetching (the dots ran only for module
 lists; pickHead lists now too), 'o' not fetched; offline lists too. WSJ and FT presets default to 'ahead' (free-
 stories papers); only Washington Post, SCMP, Economist stay 'open'. His G2 check open.
- 2026-12-07 UTC worker page-scroll (Cursor; merged, beta 1.0.220, bridge 1.0.220, extension 1.0.10): front-page Chrome jobs scroll lazy lists and copy without
 waiting for `complete` (extension 1.0.10); claim carries `links`; log `links=<n> scrolled=yes|no`. NOT done: his Reload
 of the extension in Work Chrome; live Sportsnet check; coordinator beta/restart.
- 2026-12-07 UTC worker reader-tabs (Cursor, merged, beta 1.0.219, bridge 1.0.219): Reader list row 1 is
 `[Saved {n}]  News {n}  PC` (tabs that exist only; click cycles; Left/Right on the row; counts on Saved/News; row 0
 without `{n}` when tabs show; `reader-tab` kept on the phone). Small bridge `unread` on news overview; old bridges OK.
 Stayed out of news-fixes-2. NOT done: beta/push; his G2 check.
- 2026-12-07 UTC worker paywall-prompt (Claude, merged, beta 1.0.218, bridge 1.0.218): the paywall tail check reads
  paywall wording only, sentence by sentence, skipping a sentence that names a newsletter; the saved-partial re-check
  covers hand-added links (at bridge start, before a feed refresh); a listed page feed whose Chrome read fails keeps
  its last list and logs why (never the bridge fetch; the WSJ front page's HTTP 401 cause).
- 2026-12-07 UTC worker news-fixes-2 (Claude, merged, beta 1.0.217, bridge 1.0.217): a page declared not free
  but 800+ words with no subscribe/sign-in prompt at the end is a full article (`paywall=declared-full`); saved News partials
  that pass are re-checked to ready at start and before a feed refresh; front-page titles: heading/label first, else the first
  4-20 word text, summaries last, bare kickers stripped, headline+subtitle anchors cut to the headline. Extension unchanged. NOT
  done: live check on the Province, CNN, WSJ (no network); bridge restart.
- 2026-12-07 UTC worker filter-label (Cursor, merged, beta 1.0.216; app only): Email/Messaging filter rows list
 every selected name that fits ('Primary, Newsletters'), not 'Primary +1'; app only. Awaits his G2 check.
- 2026-12-07 UTC worker reader-offline (Claude, merged, beta 1.0.216; app only, bridge 1.0.215; tab row done by
 reader-tabs): the phone keeps opened documents, ready News articles and pinned ones (IndexedDB, else chunked SDK storage, 100 MB); with the bridge away the Reader opens on that copy ('On phone'); places and bookmarks queue and sync. App only, no bridge change. Needs Eugene's airplane-mode test (worklog).
- 2026-12-07 UTC worker news-allowance (Cursor, merged with its follow-up, beta 1.0.215, bridge 1.0.215): feed access type
 (subscription / metered / free-stories / free) with preset defaults; metered used/total per site per UTC month (schema.org
 free skipped; site meter banner preferred); glasses labels and phone select/allowance/used line; front-page title cleanup
 and WSJ hex rule; metered headline budget in row 0; Free on known-free headlines. Live 1.0.215 (worklog); his check open.
- 2026-12-07 UTC worker news-sources-2 (Claude, merged, beta 1.0.214, bridge 1.0.214, extension 1.0.9): 30 feeds; a feed the bridge's fetch is
 refused (403) is read through the PC's Chrome (extension 1.0.9 sends XML as text); WSJ presets (five feeds and a front page), the add select
 grouped by newspaper; a preset attaches to a URL feed with the same address; a feed with no readable article lists headline summaries
 (page-load limits: 3 subscriber-only in a row, 2 per refresh after 20 empty tries); per-feed preload mode 'Ready in advance' / 'When I
 open it' (default 'open' for metered papers); the glasses' feed list pages. Live check and his Reload of
 extension 1.0.9: TODOS.md 'News of his subscriptions, full text'.
- 2026-12-07 UTC worker news-sources (Cursor, merged with news-sources-2, beta 1.0.214): News `kind: page` front pages
  (Chrome HTML job, no Reader record) plus presets BBC, CBC, Guardian, Economist, FT, Washington Post, SCMP, The Province, CNN.
  Phone add is one select (news-sources-2 then raised MAX_FEEDS to 30).
- 2026-12-07 UTC worker heading-cursor (Cursor, merged, beta 1.0.213; app only, bridge 1.0.212): a list heading is never
  the cursor. A step past the first or last selectable row with no page to turn stays; show() moves a selected heading to the
  nearest selectable row. Native pickHead lists draw the head outside any firmware list, so that row is unreachable there too.
  Module-list row 0 stays selectable. Awaits his G2 check (TODOS.md).
- 2026-12-07 UTC worker ai-missing-model (Claude, merged, beta 1.0.212, bridge 1.0.212): an engine whose saved
  model left a non-empty catalog (local, codex, cursor, openrouter) stays available on its default model with
  `missingModel`; the phone notes it; a chat whose model is gone answers on the current model (`replacedModel`).
  Cause: Eugene's saved Ollama model qwen4-35b-a3b-ctx32k was removed, so Ollama vanished from AI Chat; the
  coordinator set qwen4-35b-a3b-ctx128k on his bridge the same day. Antigravity: open (TODOS.md).
- 2026-12-07 UTC worker settings-collapse (Claude, merged, beta 1.0.211; app only, bridge 1.0.210): every
  Settings card after the connection card and the Reader card's six parts fold with the card-toggle pattern,
  folded by default, opened ones kept in 'phone-settings-open'; 'Fetch through the PC's Chrome' is its own
  Reader part (ids kept); phone.revealSetting(id) opens the folds and scrolls; the News status line's button
  opens that part. Eugene: "our settings menu is far too large now". Awaits his phone check (TODOS.md).
- 2026-12-07 UTC worker news-fixes (Cursor, merged, beta 1.0.210, bridge 1.0.210): Native Reader list
  page size shrinks by a second lead row (Browse + News: seven documents); phone News 'Only articles I
  can read' is the Settings switch; a preload refusal Chrome can fix while the site is not on the Chrome
  list pauses that feed until the next refresh (one probe), resumes when the site is added. Open: his G2
  check (TODOS.md 'News of his subscriptions, full text').
- 2026-12-07 UTC worker news-feed (Claude, merged, beta 1.0.209, bridge 1.0.209): Reader News: feeds
  (Bloomberg front page, NYT top stories, any RSS/Atom; none by default), preload N readable articles one every 30 s
  through the Reader's link path (PC Chrome for listed sites), 'Only articles I can read', headlines in the Reader list's
  News row, kept out of the main list, expire 48 h after leaving the feed. Live check of the real feeds and
  Eugene's G2 check: TODOS.md 'News of his subscriptions, full text'.
- 2026-12-07 UTC worker ctrl6-settings (Cursor, merged, beta 1.0.208; app only, bridge 1.0.205): Ctrl+6 shows the
  phone's Settings page (the bar's Settings button); Ctrl+6 again shows the module page; the glasses stay.
  Ctrl+1..5 on Settings still keep Settings. keysAll names Ctrl+6 in nine languages. Eugene checked it on 1.0.208
  (2026-12-07: "yes all three work"). NOT done: site/index.html and the store gallery still say Ctrl+1-5 (a site push needs his OK).
- 2026-12-07 UTC workers key-warning (Cursor, beta 1.0.206) and key-red-always (Claude, beta 1.0.207); app
  only, bridge 1.0.205: the phone header's keyboard button is a red fill whenever keys are not arriving, on
  every phone from the first start (1.0.206 waited for a first key and stayed grey for him; Eugene: "it just
  needs to be red even if 'never connected'"); Settings switch 'Red keyboard button when keys stop', on by
  default. Armed is a green dashed outline; working stays the accent fill.
  Eugene chose option 1 of .local/keyboard-warning-options.html; no orange (his 2026-11-30 rule). Eugene
  checked it on 1.0.207 (2026-12-07: "all 6 work"); closed in docs/todo-history.md.
- 2026-12-07 UTC worker chat-link-reader (Claude, merged, beta 1.0.204; app only, bridge 1.0.202): a chat's
  https links open in the Reader from the glasses: long-press 'Open link in Reader' (id 1124; picker 'Which link?'
  for several), or a click on a page with no photo and no voice note to transcribe. Links come from each message's
  own text (app/src/chat.ts textLinks). Double-click from the document returns to the chat page; Chat and Email
  PDFs now do the same. Email offers no links (mail text drops addresses). Awaits his G2 check (TODOS.md).
- 2026-12-07 UTC NYT gift article: a sign-up box appears about 5 s after load. Bridge log: his Android share
  failed (the site refuses the bridge's fetch; nytimes.com is not on his 'Fetch through the PC's Chrome' list,
  only bloomberg.com); two extension sends with the box open got 422 (under 100 characters); a send after he
  closed it got the full article. Worker modal-wall (Claude; the first start on Codex never took the brief;
  merged, beta 1.0.205, bridge 1.0.205 live 2026-12-07): under 500 characters on a page with a dialog or aria-hidden/inert
  content, a second Readability pass without the dialogs and the hiding, kept at 2x and +100 characters; log
  `modal=unhidden`; a box-only page is still refused. Not checked on the live page. Adding nytimes.com to
  the list and allowing it in the extension is his step (TODOS.md).
- 2026-12-06 UTC worker space-hold (Cursor, merged, beta 1.0.203; app only): hold Space = the ring's hold
  (SPACE_HOLD_MS 400, glassEvent LONG_PRESS / RELEASE; short Space still pages; text boxes type). keysAll,
  README, store/features.md, docs/reader.md, TODOS.md. Bridge unchanged (1.0.202). Awaits his check with a
  Bluetooth keyboard (TODOS.md).
- 2026-12-06 UTC worker cloud-label-prefer (Codex, merged, beta 1.0.202) follow-up: picture and PDF progress
  shows the bridge's exact
  model and local/cloud location in nine languages. An unnamed CLI model displays as the engine's
  default. Marker shows GPU when its runtime confirms it (worklog). Bridge 1.0.202. Awaits his G2/phone check.
  The held site/ and store/privacy-and-terms.md corrections for cloud voice/pictures were published 2026-12-10
  (Eugene's OK; entry at the top of this list).
- 2026-12-06 UTC worker cloud-label-prefer: AI Readout names the bridge's selected engine in all nine languages.
  The picture response supplies the engine and the bridge caches readouts per engine. AI Labels is available with
  Ollama vision. Prefer cloud takes Claude for pictures and PDFs and OpenRouter for voice when available
  (worklog). Merged with the follow-up, beta 1.0.202.
- 2026-12-06 UTC worker cloud-pictures-fix (Claude, merged, beta 1.0.201): Local or cloud AI picture reading with
  Claude or Codex never started in 1.0.200 (cli()'s path string reached the dispatch, which spawns { file, prefix });
  fixed with one builder, localCloudAgents in bridge/local-cloud-dispatch.mjs, and tests over the real cli(); failed
  lines log `reason=`. Engine lists put Google's two last: AI Chat local, claude, codex, cursor, openrouter,
  antigravity, gemini (bridge ENGINE_IDS and app/src/ai-chat.ts); Local or cloud AI rows list Gemini last; Prefer cloud
  keeps its 1.0.200 pick (PREFER_PICK_ORDER). Bridge 1.0.201 (worklog). Eugene's recheck of a Claude and a Codex
  picture is open (TODOS.md). Google accounts and plans for his questions: worklog 2026-12-06.
- 2026-12-05 UTC worker ai-local-cloud (Cursor, merged, beta 1.0.200): phone Settings > Local or cloud AI (voice
  to text CPU/GPU/Gemini/OpenRouter, picture reading Ollama/Gemini/OpenRouter/Claude/Codex, PDF conversion = the
  Reader setting, Cantonese local only; Prefer local/cloud/Mixed; GPU line). Cloud rows use AI Chat's model for
  that engine ('auto' = no --model) through the cloud proxy, the CLIs with the full environment; no silent
  fallback. Bridge 1.0.200 (worklog). Awaits Eugene's phone check (TODOS.md).
- 2026-12-05 UTC worker flaky-tests-2 (Claude, merged; tests and scripts only, no beta): reader-chrome-retry made
  deterministic (60 s job deadline, jobs ended by the injected clock with expire()). chat-share's file-level failure
  is a Node 24.15.0 crash (exit 0xC0000409) of short-lived HTTP-client processes, about 1 in 250-500; Node 24.16.0 and
  later do not crash. The bridge PC runs Node 24.23.0 since 2026-12-05 (bridge restarted on it); the laptop is
  not checked (TODOS.md). scripts/self-host-config.mjs retries a
  transient Windows rename (EPERM). No bridge/ change.
- 2026-12-05 UTC worker reader-toc (Codex, merged, betas 1.0.197-1.0.199): Reader PDF Contents now prefers the built-in outline, then the
  printed contents, then headings. The bridge verifies the printed page offset against chapter titles and
  rebuilds older sidecars on open. The glasses list shows the source. Bridge 1.0.197 live (worklog). On his
  219-page book (read-only runs): 47 printed entries on the right pages; beta 1.0.198 nests every lettered section
  under its part; beta 1.0.199 (read-only check on the same book): all 47 targets on their titles, levels right
  (12 top-level: front matter, parts I-V, back matter; 35 sections). G2 check pending (TODOS.md).
- 2026-12-05 UTC worker reader-browse (Claude, merged, beta 1.0.196): Reader library folders (Eugene: add a
  PC, OneDrive, Dropbox or Google Drive folder and navigate it instead of importing everything). Bridge:
  bridge/reader-library.mjs (roots in settings.json, browse one folder by lstat, open on demand, Recent, text layer
  first then the setting's engine in the background, 'Downloading from <client>' for online-only files). Glasses: the
  Reader list's first row 'Browse PC folders'; phone: Home > Reader 'Library', Settings > Reader 'Library folders'.
  Main (beta 1.0.195: reader-navigate, ai-switch-engine) merged into the branch 2026-12-05: a library EPUB opens through
  reader-navigate's EPUB conversion, library PDFs keep page structure; the folder types label says EPUB (nine
  languages). Bridge 1.0.196 live (worklog). Awaits his G2 check (TODOS.md).
- 2026-12-05 UTC worker reader-navigate (Codex, merged, beta 1.0.195): Reader contents, physical PDF pages, percentage jumps,
  bookmarks, document Find, internal links and local EPUB conversion. Bridge changed. The phone still
  opens documents on the glasses. Bridge 1.0.195 live (worklog). Awaits Eugene's G2 check (TODOS.md).
- 2026-12-05 UTC worker ai-switch-engine (Codex, merged, beta 1.0.194): AI Chat's Engine menu and the phone's Recent chats can
  switch the engine, model and effort between turns. Settings and both chat pickers show effort separately
  when the selected model supports it. Antigravity groups effort variants and sends the exact listed ID.
  Reader, Email and Messaging Ask AI chats start with Calendar off. Bridge 1.0.194 live (worklog). The G2 check
  is pending (TODOS.md).
- 2026-12-05 UTC worker restart-session (Cursor, merged, beta 1.0.193): `npm run bridge:restart` falls back to
  the current session when the task starts in another logon session (Windows PowerShell 5.1 safe; no handle
  inheritance); live 2026-12-05: piped restart exit 0 after 82 s, 'Started via: this session', health 1.5 s.
  Glasses: 'Cannot reach your PC' for network failures; the Coding error title is the module name. Bridge/
  unchanged. Session 1 is still 'Down' after `logoff 1`, `rwinsta 1` and `reset session 1` from an admin
  terminal (2026-12-05); only a PC restart clears it. Until then each restart waits 60 s on the task first.
- 2026-12-05 UTC worker ai-large-source (Codex, merged, beta 1.0.192): AI Chat budgets estimated tokens against each model's
  known window and uses labelled excerpts or bounded chunk summaries for oversized Reader sources.
  Bridge 1.0.192 live (see the worklog for the restart). Awaits his live check on the large PDF (TODOS.md).
- 2026-12-05 UTC worker chrome-retry (Claude, merged, beta 1.0.191): a listed
  site's preview saved while the PC's Chrome was away is asked of Chrome when a profile next checks in (24 h, 10 per
  pass, once per return); Fetch again goes through Chrome when a profile is eligible; a re-shared preview keeps its
  text until the new fetch ends. Bridge 1.0.191 restarted 2026-12-05. Awaits his live check (TODOS.md).
- 2026-12-05 UTC worker loading-placeholder (Cursor, merged, beta 1.0.190): Chrome push wake can copy before a late
  credit line's script replaces a `Loading...` element; extension 1.0.8 holds the background-job copy for
  that placeholder (same hold clock as the paywall wait), and the bridge drops any leftover placeholder
  block from article markdown. Bridge 1.0.190 restarted 2026-12-05. Live-checked 2026-12-05: no `Loading...`
  block (`placeholder=filled`); the credit line itself is dropped by extraction (minor, per Eugene).
- 2026-12-05 UTC worker fast-start (Codex, merged, beta 1.0.189): extension 1.0.7 wakes on a private bridge
  WebSocket notice, drains up to 20 jobs per pass, and blocks images, media and fonts in its capture tab.
  The alarm fallback stays in place. The bridge logs queue-to-claim and claim-to-page times and the
  wake source. Bridge 1.0.189 restarted 2026-12-05. Confirmed live 2026-12-05: four Android shares
  `wake=push`, claimed in 6-7 ms, ready 1.4-3.4 s after the share (was 9-53 s), both profiles used (TODOS.md).
- Chrome fetch waits for paywalled text (worker paywall-wait, Claude, merged 2026-12-05, beta
  1.0.188). Extension 1.0.6 runs the bridge's schema.org reading (extension/lib/page-access.js) in the fetch tab. It
  holds the copy while a declared paywalled part is missing: until the part fills, or 4 s of a complete tab, or 3 s
  before the budget ends. The bridge logs `profile=` and `paywall=`. Cause verified 2026-12-05: 1.0.5 copied a
  subscriber's page before the site filled the part. Bridge 1.0.188 restarted 2026-12-05. Confirmed live
  2026-12-05 06:26 UTC: two Android shares in full, `paywall=appeared wait=2220ms` and `paywall=present` (TODOS.md).
- Desktop Chrome extension 1.0.5 (worker capture-ready, Codex): background jobs can copy interactive
  articles while Chrome is still loading, or wait through another navigation within the same deadline.
  The bridge logs the new failure details and uses the article headline for fetched and submitted pages,
  collapsing repeated blocks in the article text. Merged, beta 1.0.186. Confirmed live 2026-12-04 (bridge
  1.0.187): three Bloomberg shares from Android captured through his Work profile's Chrome in 11-53 s, full
  text, visible headlines, no repeated blocks. He removed and re-added the extension first (a Reload alone
  did not work for him; cause not known).
- Desktop Chrome extension 1.0.4 (worker ext-cleanup, Codex): options remove stale host grants, preserve
  confirmed site grants when the site list is unavailable, and display the last Chrome fetch failure
  code and UTC time. Session rule IDs are independent of Chrome tab IDs, avoiding overflow.
  The bridge accepts and logs the fixed codes. Merged, beta 1.0.185.
- Fetch through the PC's Chrome (worker job-claim, Codex, merged, beta 1.0.184): extension 1.0.3
  checks this profile's site grant before claiming. A teaser releases the claim for another profile for
  the rest of the original 90-second deadline. The bridge tries its usual fetch on expiry and keeps the
  longest teaser if no full article is available. Live with one profile (Work) since 2026-12-04; two
  profiles at once not checked live (he removed it from the dedicated profile).
- Reliable test suite (worker flaky-tests, Claude, merged 2026-12-04, beta 1.0.187): load-only failures
  fixed by ordering checks (held fakes, an injected supervisor clock); two bridge fixes (an early 413 reaches the
  client: bridge/server.mjs respond(); a scan asked for during a scan gets one more pass: bridge/reader.mjs). Full
  runs before -> after: 10/14 failed -> 0/20. Bridge 1.0.187 restarted 2026-12-04 (TODOS.md).
- Paywalled links (worker paywall-share, Claude, merged, beta 1.0.182): teaser detection from
  schema.org isAccessibleForFree/wordCount (Bloomberg: isAccessibleForFree false + hasPart '.paywall' missing), archive
  first then a partial '[Web|Paywall]' document, POST /api/reader/link wait:true answers ready/partial/failed/pending
  for the share page and the extension (1.0.1), the extension's key check no longer logs a 400. Live; a teaser
  now sends a listed site's link to the PC's Chrome (confirmed 2026-12-04).
- Extra dimming (workers extra-dimming and dimming-grid, Codex, 2026-12-04): 'App brightness' renamed, Off through
  14 (bigger = dimmer; saved `reader-ink` unchanged), all 15 on one page in two columns, in every module list's
  long-press menu; betas 1.0.179 and 1.0.180. 1.0.179 works on his G2; 1.0.180 awaits his check.
- Send to HUD Desk from Android's share sheet and a desktop Chrome extension (worker send-share, Claude, merged
  2026-12-04): POST /api/reader/link (add-only key), the share target under /share/, extension/ (loaded unpacked),
  `npm run send:code`, phone Settings > Reader > Send to HUD Desk parts; headless Chrome check 15/15. Beta
  1.0.181, bridge version 1.0.181, bridge restarted 2026-12-04. Desktop extension works on his PC; the share
  sheet gave a paywall teaser -> worker paywall-share merged, beta 1.0.182 (bridge version 1.0.182; restart
  done 2026-12-04); worker pc-fetch merged, beta 1.0.183 (bridge 1.0.183, extension 1.0.2); worker job-claim merged, beta 1.0.184 (bridge 1.0.184,
  extension 1.0.3); worker ext-cleanup merged, beta 1.0.185 (bridge 1.0.185, extension 1.0.4: rule-ID
  overflow fix, grant cleanup, failure codes); worker capture-ready merged, beta 1.0.186 (bridge 1.0.186,
  extension 1.0.5: DOM readiness, visible-headline titles, duplicate blocks). Confirmed 2026-12-04: Android
  shares of Bloomberg articles arrive in full through his Work profile's Chrome (TODOS.md; docs/reader.md
  'Share from other apps and the desktop extension').
- Notice + Coding list (worker notice-threads, Cursor; finished by the coordinator after Cursor service errors;
  merged 2026-12-04, beta 1.0.177, bridge version 1.0.177): Settings warn dot + `--warn-text` notice for bridge
  updates; GET /api/threads with parallel, kept Orca and process halves. Bridge restarted 2026-12-04 (notice
  seen on his phone before it; threads 17-78 ms after a pause). 1.0.177 was submitted for public review
  2026-12-04 15:06 UTC, then withdrawn by Eugene's choice for its short note; 1.0.178 (same app, 'new since
  1.0.171' note) SUBMITTED by him 2026-12-04 15:17 UTC (portal: In review). `evenhub ls` 2026-12-05 18:4x UTC:
  1.0.178 Approved (on no channel; public channel still 1.0.171), 1.0.199 In Review (not submitted by the
  coordinator); which goes public waits on Eugene. On publication: GitHub release v<that version> with
  the .ehpk and the first-update steps for
  older clones (docs/self-host.md 'Update the bridge'); Public lines in README/store/CLAUDE.md.
- Bridge updates for self-hosters (worker bridge-update, merged 2026-12-04, beta 1.0.175): BRIDGE_VERSION
  1.0.175 in capabilities, a phone Settings notice for an older bridge, `npm run bridge:update`; includes the
  AI engine cache race fix. Live on his bridge since the 2026-12-04 restarts; a live self-host update is unchecked.
- Email warm caches (worker mail-warm, merged 2026-12-04): summaries kept while Gmail's historyId is unchanged,
  idle selections answer from kept ids (stale, the app reads again), mail warmed at listen, capabilities from
  kept probes (Orca, image read, Chat features, proxy), a Diagnostics 'Email open' line. Beta 1.0.176 (bridge
  version 1.0.176), bridge restarted for it 2026-12-04. Confirmed on his G2 2026-12-04 (1.0.178): startup 834 ms
  (h32 t0 c31 d789), Email open 470 ms (bridge 28 ms, glasses 441 ms); 'Slow cold start' closed in TODOS.md.

- Releases: public v1.0.300 on Even Hub (published by Eugene 2026-12-15) and GitHub release v1.0.300 (Latest); beta
  1.0.365. When Even Hub
  approves a public version, publish GitHub release v<version> with the uploaded .ehpk; betas stay off GitHub.
- Bridge: started with Eugene's approval on 2026-12-02 after a crash at boot (0xC0000409, cause unknown).
  Restart-on-crash is live since the 2026-12-02 restart (crash lines in .local/bridge-crashes.log). Restart with
  npm run bridge:restart or Eugene's desktop shortcut (no approval needed since 2026-12-04). 2026-12-05: with two
  logon sessions (a 'Down' session 1 and the active remote session) the task started nothing in the Active
  session; recovered by starting scripts/start-windows.ps1 there with the task's command. Since beta
  1.0.193 bridge:restart does that itself (live-checked 2026-12-05, exit 0 after 82 s).
- HUD Desk Personal (merged 2026-12-04, beta 1.0.173; docs/personal-build.md): a private second Even Hub app
  (com.eugene8080.huddeskpersonal) with a Widget and notifications served by the bridge (TODOS.md 'Even
  platform'). Created on Even Hub 2026-12-04: build 1.0.173 on its own beta channel (tester: Eugene, invited). widget.enabled
  is true in Eugene's config.local.json; live since the 2026-12-04 restart. The Widget works on his phone;
  notify polls arrive without a device SN (the Even app sends x-evenhub-recipient-id). widget.notifyWithoutSn
  is on in his config.local.json; notifications work on his G2 (2026-12-04). TURNED OFF 2026-12-04 (Eugene: focus on
  the main app; remove the pop-ups): widget.enabled false in his config.local.json (live after the next
  restart); he uninstalls it on the phone; the private Even Hub app stays. Pack it with
  `npm run personal:pack` (origin from .local/personal.json); upload with evenhub upload --package-id
  com.eugene8080.huddeskpersonal when the personal build should follow a beta. 1.0.172 (glasses status,
  missed-release reset, page-rejection reasons): status line confirmed on his phone 2026-12-04. Slow cold
  start: worker startup-speed merged, beta 1.0.174 (2026-12-04); bridge restarted for it 2026-12-04 (also
  makes widget.enabled false live). Email 8-10 s: fixed by worker mail-warm (beta 1.0.176; Email open
  470 ms on his G2). Website hero readable (published 2026-12-03). Website counts visits with GoatCounter
  (account quietsignalapp, Eugene's; docs/website.md 'Visit counter') since 2026-12-03. Orca lists only main for this repo.
  1.0.169's bridge part (Antigravity engine) is live (restarted 2026-12-03). Gemini CLI is dead
  for personal accounts (uninstalled). Website describes 1.0.165 (published 2026-12-03). 1.0.165's bridge part is live (restarted 2026-12-03); Gemini stays refused by Google for the
  proxy's Canadian exit (Eugene's call; OpenRouter's Gemini models work). Eugene's checks passed for 1.0.162-1.0.164
  (keyboard reconnect, typing from Settings, reply box, '/', refresh, Reader swipe + Undo). 1.0.163's bridge part
  ('/' picker) is live (restarted 2026-12-03); waits on Eugene's phone test. 1.0.161's
  bridge part (content search) is live (restarted 2026-12-03); waits on Eugene's G2 check. 1.0.160: wake lock works on his
  phone, Black screen works; screen-timeout case not yet tested. 1.0.159's bridge part is live (restarted 2026-12-02). His mail and calendars use project hud-desk
  since 2026-12-03 (both calendars connected). Calendar works with Codex, Claude, Cursor, OpenRouter
  (Eugene, 2026-12-03); Gemini fails (worker); Ollama not tried. He holds the public submission until the calendar works.
- Waiting on Eugene (each NOT done in its entry): G2 checks of 1.0.152 and of the Coding reflow (Terminus/Scientifica); the G2 checks in TODOS.md
  'Open work'; Yahoo (no app password: his 2-step verification is off). Outlook/Microsoft: skipped for
  now (Eugene, 2026-12-01). Older betas' open checks: see their entries.
- Open work list: TODOS.md, "Open work".

Local checks: `npm test`, `npm --prefix app run build`, `npm run doctor`; before a release also
`npx --prefix app tsc -p app --noEmit`. Pairing tokens, local runtime state and QR files stay untracked.
