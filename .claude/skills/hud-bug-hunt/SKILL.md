---
name: hud-bug-hunt
description: Plan and coordinate a report-only HUD Desk regression hunt across Orca agents. Use when Eugene says Run the bug hunt or asks to split a HUD Desk bug hunt by remaining usage.
---

# HUD Desk bug hunt

## Plan and approval

1. Read `CLAUDE.md`, `docs/bug-hunt/checklist.md`, and the installed Orca orchestration guide (`orca skills get orchestration`). Record a run ID (UTC date plus a short suffix) and pin the Git revision of `main` under test, including this skill and the launcher. Record a later revision separately if a retest requires it.
2. From the repo root, run `node scripts/bug-hunt/plan.mjs`. It queries `orca account list --json` and `agy usage --json` and emits only bucket percentages, provider IDs and assignments. For Claude, the effective percentage is the lesser of five-hour and weekly remaining. Use Codex weekly, Cursor monthly, and the lesser of the observed Gemini CLI limits for Antigravity. The consumer Gemini app is separate. If a tool is unavailable or its format changes, report unknown and omit that provider until its percentage can be verified. Never paste raw account output or email addresses.
3. Allocate one hunt unit per module. Skip providers below 10% effective remaining and cap at four hunt units per provider. At each assignment choose the largest remaining percentage divided by (units already assigned + 1). Ties use Claude, Codex, Cursor, Antigravity order. Percentages are weights, with no assumption that an hour or token represents equal quota on different plans. Example: weights 80, 40, 20 and 8 give four, three, one and zero units. If eligible providers hit their caps, show the deferred units. List workers unavailable on the host and rebalance using the same rule among available providers. Gemini via Antigravity is allowed for this report-only hunt and verification.
4. Show Eugene provider × modules, remaining percentages, deferred coverage and rough time. Budget 15–25 minutes per module and 5–10 minutes per verification, in waves of at most four concurrent workers. Show the extra native runtime if the simulator must be queued. Reserve capacity for a second provider to verify candidates and recheck usage before verification, and about hourly in a long run. **Wait for Eugene's go before launching any workers.** A significant change to the approved assignment or time budget goes back to Eugene.

## Phase 1 – Hunt

- Use one report-only Orca worker and one `new-child` worktree for each unit: Coding (sessions and Orca board), Email, Messaging (including search), Reader, AI Chat (including Ask AI), Markets, HUD home and menus (command palette, Jarvis popup, fonts, `?`), Phone Settings.
- Fill `docs/bug-hunt/hunter-brief.md` per unit, save it under `.local/bug-hunt/<run-id>/briefs/`, and dispatch with `orca orchestration worker-start --environment local --worktree new-child --name <unique-name> --base-branch <pinned-sha> --agent <provider> --spec-file <brief> --json`. Use the installed guide's parallel-start recipe for a wave and follow the receipts. Wait for Orca wakes and track each outcome. Use the provider's agent ID shown in the plan. For Antigravity confirm the configured model is Gemini or select an installed Gemini model when needed.
- Assign separate blocks of three free ports, one per active worker, for example 19100, 19103, 19106 and 19109. Each worker launches from its own worktree. In Windows, two official simulator instances with separate WebView profiles worked in an isolation probe. If a host cannot run several native instances, grant one named native slot at a time in wave order. While waiting, workers use `--phone` and module-specific headless tests against synthetic data. Mark coverage by surface and leave native-only cases queued until a slot is available. The built-in simulator phone page and its glasses preview share one session for paired testing.
- Have workers return sanitized reports and evidence locations in `worker_done`. Copy evidence files from each worktree's `.local/bug-hunt/<run-id>/` into the coordinator's directory of the same name, keeping unit-specific subdirs. Check the files exist before closing or removing those worktrees. Report infrastructure gaps and deduplicate candidate bugs before starting verification.

## Phase 2 – Reproduce independently

- For **each candidate**, dispatch a separate verification assignment to a different provider from its reporter in a fresh child worktree. Use the same pinned revision, fixture, font, and surface. Give the numbered reproduction steps and expected result. Have the verifier record its own observed result and separate evidence. Assign to the eligible different provider with the most capacity after accounting for queued work, with at most four verification assignments per provider per wave. Recheck quota before more waves. If no different provider or the necessary surface is available, leave the candidate pending.
- Confirm a candidate only after the verifier reproduces the same user-visible failure. If results disagree, retain both results and document the missing condition. Treat fixture limitations and unsupported input as coverage gaps. Group duplicates under one ID and retain their evidence.

## Report and notify

- Write `docs/bug-hunt/<YYYY-MM-DD>.md` using UTC. If there are several runs in one day, append a run section. Record the tested SHA, participant providers, coverage and blocked cells, the totals, and all independently confirmed bugs. Each confirmed entry has an ID, unit, severity, numbered steps, fixture and settings, expected and actual behavior, reporter and verifier, suggested code area, and both relative screenshot paths under `.local/bug-hunt/`. Keep pending candidates and gaps separate from the confirmed count. Use invented data throughout. Keep raw captures, logs and unredacted reports out of Git.
- Send Eugene a short Telegram summary after the approved hunt. Include the confirmed count, highest severity, any coverage gaps, and the dated report path. Set `$notifyScript` to the absolute `claude_notify.py` path from the machine instructions and `$summary` to the message. Use its Telegram-only functions since the CLI can fall back to WhatsApp. Print the delivery result in Orca and report a failure there.

  ```powershell
  python -I -c "import runpy, sys; helper = runpy.run_path(sys.argv[1]); target = helper['read_telegram'](); target or sys.exit('Telegram is not configured'); helper['send_telegram'](*target, sys.argv[2]); print('sent via Telegram')" $notifyScript $summary
  ```

- Present proposed fixes to Eugene as separate worker briefs after the report. Keep the hunt and verification worktrees report-only.
