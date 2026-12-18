# HUD Desk report-only worker brief

Updated 2026-12-18 UTC

Replace each `{{field}}` in the copy sent to the worker.

## Assignment

- Mode `{{hunt-or-verify}}`, unit `{{module}}`, run `{{run-id}}`, unit/evidence slug `{{unit-slug}}`.
- Pinned revision `{{git-sha}}`, automation port `{{port}}`, fixture `{{fixture-and-seed}}`.
- Time budget `{{time-budget}}`, native slot `{{parallel-or-queued}}`.
- For verification `{{candidate-id, expected outcome, exact reproduction steps, and preconditions}}`.

Read `CLAUDE.md`, `docs/bug-hunt/checklist.md`, applicable UI guards and the current Orca instructions. Verify the pinned revision before launch. Hunt only this unit, or reproduce only the assigned candidate in verification mode. Use invented chats, mail, prompts, symbols and settings. Start from Demo unless the assignment specifies another fixture. `scripts/store-preview.mjs` supplies richer invented data. `scripts/simulator-fixture.mjs` supplies synthetic sessions, Beeper, and wake events. Fixture mutations stay local. Use a fake bridge when needed, and leave paths that require real accounts, PCs, agents, provider keys or external sends blocked. Do not fix product code. Use `.local/` for reports, scratch fixtures and captures. Keep the tested checkout intact and report any setup blocker to the coordinator.

## Start and stop

1. Install the locked dependencies if missing (`npm ci` and `npm ci --prefix app`). In the current worktree, resolve the selector with `(orca worktree current --json | ConvertFrom-Json).result.worktree.address.worktree`. Create a named PowerShell tab in that worktree with `orca terminal create --environment local --worktree <selector> --title 'Bug Hunt {{unit-slug}}' --shell pwsh.exe --command 'node scripts/bug-hunt/start-sim.mjs {{port}}' --json`. Append the fixture flag if assigned: `--store`, `--state` or `--wake`. Give each instance its assigned automation port, using the printed app and CDP ports for that instance. Keep all simulator processes in Orca tabs and leave the installed scheduled task alone.
2. Read the startup output. Check `/api/ping` on the automation port, match the app URL in `http://127.0.0.1:<CDP port>/json/list`, and capture a rendered frame before beginning. Use the official simulator's phone WebView for split-surface tests. For existing `scripts/check-*-simulator.mjs` checks, read their headers and set the port and output variables for your instance. Choose only checks that match the fixture and assigned unit.
3. If the coordinator queues native use, run `node scripts/bug-hunt/start-sim.mjs {{port}} --phone` in your named Orca tab and use its local URL in the Orca browser. The store samples run with their mock SDK and generated images. Use matching `node --test` headless checks as appropriate. Record phone/mock and headless coverage separately. When your slot begins, stop the phone fixture first (it uses the same app port), run the native launcher and finish the native checks.
4. Stop your launcher with Ctrl+C at the end and verify that your own fixture, automation and CDP ports close. Close only the Orca tab you opened after it returns to the prompt.

## Worker report

Write `.local/bug-hunt/{{run-id}}/{{unit-slug}}/report.md`. Include the tested SHA, provider, mode, fixture/seed, and coverage with passed/blocked/not-applicable cases per surface; include pending native cases. Record `no candidates` if none were found. For each candidate include:

1. ID (`{{unit-slug}}-NN`), short title and severity. **High** means core workflow blocked or a user-visible destructive effect, **medium** means incorrect behavior with a workaround, and **low** means a cosmetic or minor issue.
2. Screenshot paths under `.local/bug-hunt/{{run-id}}/{{unit-slug}}/` and any minimal synthetic state evidence. For verification use its own slug. Record what evidence is missing and why.
3. Preconditions and numbered steps from a fresh fixture (screen, source, font, input device and exact actions).
4. Expected behavior, observed behavior and repeatability. Specify simulator, mock phone, hardware or headless separately. A fixture failure by itself is a coverage gap. A verifier returns `reproduced`, `could not reproduce` or `blocked` with its own observations.
5. Suggested code area for triage. Leave code changes for a separate approved task.

Use the Orca dispatch's `worker_done` with the absolute report path so the coordinator can collect the report and PNGs. Supply a short summary of findings, test coverage and anything still pending.
