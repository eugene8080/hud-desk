# Messaging bug-hunt smoke run

Generated: 2026-12-18 (UTC)

One report-only unit, run by Codex on Windows. Native Demo and the mock phone were first exercised at `3e6ac4e1`. The updated state fixture was checked at `de0ed8a1` with the hunt tooling in the working tree. Evidence directory `.local/bug-hunt/2026-12-18/messaging-smoke/`. The screenshots contain invented data.

## Results

| Check | Expected | Observed | Evidence in the directory above |
| --- | --- | --- | --- |
| Native Demo list search | Ctrl+3 opens Messaging. Ctrl+F starts search. `gro` narrows the list; Enter selects its first row. | The list narrowed from ten chats to Reading group and Walking group. Enter moved the cursor to Reading group. | `1-messaging-search-row.png`, `3-search-typed-gro.png`, `4-search-in-list.png` |
| Clear and no matches | Clear restores the list. A query with no hits gives an empty result and a retry action. Esc clears it. | The Clear target restored ten chats. `qzx` showed `No chat matches qzx` and `Try again`. Esc restored the unfiltered list. | `4e-search-cleared-by-clear.png`, `5-search-no-match.png`, `6-search-cleared.png` |
| Back target | Open Reading group from `gro` results and return with Esc. | Esc restored the two results, query and selected row. | `7-open-filtered-chat-visible.png`, `8-back-to-filtered-chat-list-visible.png` |
| Shared state and unread | With `--state`, open Messaging and its Chats card. Type `group 4` in glasses search, Enter into the matches and Enter to open. The phone field follows. After Esc the same search is available, the fake backend records the read, and sends remain at zero. | The phone field read `group 4`. The Beeper journal recorded the read for Sample group 4, its refreshed list row became read, and the send journal remained empty. | `10-state-paired-search.png`, `11-state-open-chat.png`, `12-state-back-to-search.png` |
| Mock phone fallback | Open the fixture's Messaging page in the Orca browser and type `qzx` in its Chats search field. | The module and **On your glasses** mock preview rendered. The Chats card reported `No chat matches qzx`. | `9-mock-phone-no-match.png` |

The initial state fixture omitted the requested chat page size and the mark-read method, which forced legacy Find and prevented this route from exercising read receipts. The tooling now passes the page size in hunt mode and routes mark-read to the fake Beeper transport. Demo still shows `not marked read` on the sample unread conversation because its API has no chat read handler. The stateful fixture supplies that coverage. No product bug was confirmed and no independent verification was scheduled for this smoke run.

## Parallel simulator probe

Two Orca-managed PowerShell tabs in the same worktree ran the official simulator on automation ports 19100 and 19103, with app ports 19101 and 19104, CDP ports 19102 and 19105, and freshly allocated WebView profiles. All six ports listened on IPv4 loopback. Each CDP endpoint reported its own app URL. While the Messaging keys ran on 19100, the idle glasses screenshot hash on 19103 stayed identical. The launcher rejected a second use of an occupied port block. Workers in a real hunt use these same port blocks and profiles from separate child worktrees.

This smoke covered native keyboard search and Back, one phone/glasses field sync, fake unread state and the mock phone startup. Font permutations, the gesture matrix, physical hardware, source switching, resume and the other seven modules remain outside this smoke.
