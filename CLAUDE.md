# Orca Glass fork
Updated: 2026-12-18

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
Gemini is for photos and video ONLY (Eugene, 2026-12-16: "gemini for photos and video later. gemini work in
phases and monitor the usage limit. but stop using gemini for all other coding tasks"). This overrides the graphics
and UI-design rules below for anything that is code (HUD styles, phone UI): those go to Claude, Codex or Cursor.
Gemini workers run media work in phases (stills, then capture/render) and check `agy usage` between phases, stopping
when the weekly Gemini bucket is low. Claude writes storyboards and narration.
Gemini app for art when the CLI bucket is low (Eugene, 2026-12-16: "my Gemini app usage is separate from Gemini code cli ... in the future you can ask me to generate art there as long as you provide me prompts. in fact that's how we made our first lifestyle video"): his Gemini app (Ultra) has its own limits, separate from the Antigravity CLI's Gemini bucket. When `agy usage` is low, or for one-off stills, write ready-to-paste prompts (size, background, what must NOT be in the image, e.g. no text or scene for overlay layers) and ask Eugene to run them in the Gemini app and drop the results in the exports folder (real path in CLAUDE.local.md); a worker then picks them up.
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

Eugene, 2026-11-10: "please just upload beta automatically from now on". Do not wait for preview approval. This covers
the BETA channel only: public Even Hub publication still needs his explicit request.

One command does the release (Eugene, 2026-12-18, scripts/release.mjs):

    npm run release -- "<user changelog text>" --agent "<provider model>" [--worklog "<technical entry>"] [--no-plus] [--dry-run]

It bumps the next patch version (app/app.json, README), writes CHANGELOG.md and what it generates (README block,
site, the app's What's new, store/features.md), sets BRIDGE_VERSION and LATEST_BRIDGE_VERSION only when `bridge/` changed since
the last release (tag `beta-<version>`), runs the control-character gate, tsc, the public suite (0 failures) and the private
suite (only failures not listed in `.local/private-known-failures.txt`; write that baseline with
`npm run release -- --record-known-failures`), adds the worklog entry, uploads HUD Desk and then HUD Desk+ (check `evenhub ls`
before any retry, at most 3 attempts), commits explicit paths with the trailers, tags `beta-<version>`, pushes the branch, the
tag and the private repo, runs `npm run bridge:restart` when the bridge changed, and prints a summary. A failure before the
first upload restores the edited files and uploads nothing. After an upload it stops and says how to finish with `--resume`.
Trailers: `--agent` or RELEASE_AGENT (required), RELEASE_CO_AUTHOR and RELEASE_CLAUDE_SESSION for the other two lines; none is
hard-coded. A dirty tree aborts; pass `--include <path>` for each uncommitted file that belongs to the release. Run `--dry-run`
first when unsure: it writes nothing. The user changelog is for users: plain words, no internal detail. `store/features.md`
descriptions (the listing blocks and `store/description.txt`) still need a hand edit when a listed feature changes.

Workers never edit release version numbers (Eugene, 2026-12-18): not `app/app.json` "version", `bridge/version.mjs`,
`app/src/bridge-version.ts`, README "beta is", nor `CHANGELOG.md` entries. Only the release command on main sets them.
`scripts/worker-check.mjs` (CI step on every non-main branch, `npm run worker:check` locally) fails a branch that changes the
three version values; CI was chosen over a convention alone because a worker that forgets cannot be caught by reading.
Add worklog entries at the top of `docs/worklog.md`: `.gitattributes` merges it with `merge=union`, so two branches that
each add an entry do not conflict (check the merged file once: both entries stay, order is arbitrary).

Private-name guard (Eugene, 2026-12-18): run `npm run hooks:install` once in each clone (the hooks work in every worktree of
it). The tracked `.githooks/` pre-commit and commit-msg hooks refuse a commit whose staged lines, file names or message
contain a private feature name; CI runs the same guard on each push. The names are base64 in `scripts/private-name-guard.mjs`
plus `<git-common-dir>/private-names.txt`; never write one in a tracked file.

HUD Desk+ supporters' beta (Eugene, 2026-12-18: Buy Me a Coffee on the quietsignal Gmail, supporters invited as
beta testers of the never-published app com.eugene8080.huddeskplus, "everything else ... is a go"): after every
HUD Desk beta upload the HUD Desk+ upload follows (`npm run release` does it; `--no-plus` skips; by hand: `npm run plus:update -- "<changelog>"`, same version, premium unlocked, then check
`evenhub ls com.eugene8080.huddeskplus`). Tester sync: `npm run plus:testers` (dry run; `-- --apply` after the dry run
matches); supporter emails never go into tracked files or chat. docs/supporters.md has the flow.
Bridge restarts no longer need his approval (Eugene, 2026-12-04: "you don't need to ask me about restarting
the bridge in the future"): after a release whose bridge part should go live, run `npm run bridge:restart`
(it checks ownership and health), check `/api/capabilities` bridgeVersion, and report it. Simulator or
render previews are still useful evidence: share them with the release report.

## Videos

HUD Desk videos (Eugene, 2026-12-19): the on-screen text says "HUD Desk by Quiet Signal" (title or end card, with
huddesk.ai) and the closing narration names it ("Find HUD Desk by Quiet Signal on Even Hub"). Narration is synced
with the `video-narration-image-sync` skill (eugene8080-skills, video plugin): a cue sheet from the render, word
anchors in `docs/video/sync-<cut>.json`, and `scripts/video-sync-check.mjs` at 0 violations before delivery.

## Browser policy

User requires his dedicated agent browser for GitHub/Discord work, not restricted
work Chrome.2026-11-03 he explicitly designated the connected Eugene Chrome profile
with GitHub/Discord open. Confirm the dedicated profile from fresh browser inventory;
do not fall back to <work domain> because it has an existing logged-in tab.

## Work log and status

Status and history live in docs/worklog.md (newest first, dated UTC, facts), not here (Eugene, 2026-12-15:
CLAUDE.md holds rules only). Before you start, read its top entries; record new work there. Open work: TODOS.md.
Product and design facts belong in README.md and docs/ (architecture, module docs).

Local checks: `npm test`, `npm --prefix app run build`, `npm run doctor`; before a release also
`npx --prefix app tsc -p app --noEmit`. Pairing tokens, local runtime state and QR files stay untracked.
