# HUD Desk work log

Moved here from the "Current work" section of CLAUDE.md on 2026-12-02 UTC (task task_e75301bc27e0). The entries
below the rule are the moved text, unchanged and in the same order.

This is the repo's dated work log, newest entry first: what was done, checked, released and left open.

- Add each new entry at the TOP, directly under the rule, as a new paragraph that starts with the UTC date
  (`2026-12-02 UTC ...`).
- Write facts: what was checked, against what, the result, what is open and who or what it waits on. Record what you
  did NOT do and why.
- In the same commit, update "Current state" in CLAUDE.md.
- The repo is public: the CLAUDE.md rule "Public repo: no private data in tracked files" applies here (placeholders
  only; real values stay in CLAUDE.local.md).
- Older entries are history. Where a newer entry differs from an older one, the newer entry is the fact.

---

2026-12-11 UTC worker markets-settings-finish (Claude Opus 5.5; NOT merged, no beta, no push, no bridge restart): finished
the Markets settings redesign that worker markets-settings-split (Cursor Grok 4.7) left as WIP a4d459b at 87% context.
Design (Eugene, 2026-12-11): Settings > Markets has radios, one choice at a time: Twelve Data + FMP (Recommended, the
default for a new phone), FMP, Twelve Data, and Bloomberg (through your PC) only when the bridge lists it; the glasses'
Data source picker shows the same list (`marketSourceChoices`, moved to app/src/markets.ts so the phone card loads it
without the readers). Only the keys the radio needs, each with 'Get a free key' (one sign-up URL constant per provider)
and 'No key saved yet' when empty; no plan, limit or counter text in the card; one terms line at its foot. A missing
key is named once above the watchlist with a link to the card. Demo data is no longer a radio: it shows only in the
app-wide Demo mode; while Demo mode is on, Settings > Markets edits the saved choice (main.ts marketsChanged re-reads
the demo source). Old saves: `yahoo`, `demo` or nothing load as Twelve Data + FMP. New rule: a phone radio offers
Markets without a PC only when at least one phone key is saved (`phoneSelected`), so a keyless new phone neither shows
nor starts on an empty Markets module (it had made ui tests fail). Yahoo Finance removed: bridge/markets-yahoo.mjs,
tests/markets-yahoo.test.mjs, scripts/markets-yahoo-fields.mjs deleted; bridge/markets.mjs registration, default
watchlist and `markets.yahoo` config; the `provider=yahoo` 404 case in bridge/server.mjs; app i18n keys (nine languages),
picker, delay/error texts and the `shotYahooTerms` share line (WIP); main.ts list-note branch. Checks: `npx --prefix app
tsc -p app --noEmit` exit 0, `npm --prefix app run build` exit 0, `node --test --test-concurrency=8 tests/*.test.mjs` 1,703
tests (1,701 pass, 0 fail, 2 skipped); after merging origin/main (index charts 4c86b58, beta 1.0.268) 1,740 tests (1,738
pass, 0 fail, 2 skipped); tests/markets-index-charts.test.mjs now mounts the card on app/index.html.
Demo previews (360 px, both themes) in `.local/markets-settings/` of the worktree: 01 Markets page, 02 change line,
03 glasses hold menu, 04 glasses Data source picker, 05 Settings folded, 06-08 Settings open with each phone radio.
NOT done: Bloomberg radio preview (Demo mode has no bridge listing Bloomberg); his phone and G2 check; merge, beta,
store/features.md text (release step); docs/markets-phone.md keeps its 2026-12-10 Yahoo probe as history.

2026-12-11 UTC worker markets-settings-split (Cursor Grok 4.7; NOT merged, no beta, no push, no bridge restart): Eugene: the tickers stay on the Markets module, the data source and API key section moves to Settings, and that Settings section must fold. The phone Markets page keeps the watchlist (Up / Down / Remove, Add a ticker, Refresh, the source line, the ticker view and Charts jump) and a daily-limit banner when a read is paused. The source picker, key fields, plan notes, daily counters, terms links and the move threshold are only in Settings > Markets, a card after Reader and before Language, folded by default, its open state kept in phone-settings-open. Under the watchlist, one line names the active source and Change in Settings opens that card (revealSetting). The glasses source picker and the stored settings and keys are unchanged. Each source's control and key stay in the one Markets fold. Demo data offers one provider, so the Settings picker stays hidden and the open card shows the threshold. Checks: `npx --prefix app tsc -p app --noEmit` exit 0, `npm --prefix app run build` exit 0, `node --test --test-concurrency=8 tests/*.test.mjs` 1,699 tests (1,697 pass, 0 fail, 2 skipped). Previews (Demo data, both themes) in `.local/markets-settings-split/`. NOT done: his phone check, beta, merge.

2026-12-11 UTC beta 1.0.268 (bridge 1.0.268): coordinator merged worker coding-ask-dialog (Claude; 6582f3e; merge 2dc04f5).
Eugene answered the coordinator's AskUserQuestion from the G2 and could not select options or type ("514ETF standings
..." arrived). Cause (worker, from the installed Claude Code's select code): a digit selects only on a plain row; on
the 'Type something' row it is typed as text, so his click on 4 moved the cursor there and 5, 1, 4 were typed; his
dictation followed because the narrow chat-view pane hid the menu from the old parser and /api/say did not refuse.
Now: menu kind 'ask' (wide and narrow; tabs, multiSelect, review page, Type something, the PC's cursor), answered with
arrow keys, a fresh screen check, then Enter; Type something types only reviewed text and checks the screen; typed
text is refused while any dialog is on screen; permission prompts keep digits. Coordinator check: Orca `terminal send
--text` delivers ESC[B, ESC[A and CR as raw bytes (1b5b42, 1b5b41, 0d; plain text 6162; no bracketed paste), measured
with a throwaway byte-logging terminal, not a Claude session. NOT done: his G2 check (TODOS.md); the real dialog and
the preview layout are unchecked live. Bridge restart: in this commit.

2026-12-11 UTC worker coding-ask-dialog (Claude Opus 5.5; merged 2dc04f5, beta 1.0.268): Claude
Code's question dialog (AskUserQuestion) from the G2. Cause of Eugene's report ('514' + his dictation in the dialog's
text row, no option selected): HUD Desk sent each choice as a bare digit; Claude Code's select takes a digit as a
hotkey only on a plain row, and on the 'Type something' row types it as text (read from the installed build's select
code, not from a live dialog). The click on 4 moved the cursor into the text row; 5, 1, 4 were typed; his dictation
followed because the dialog's wrapped hint line in a narrow pane hid the menu from the old parser, so /api/say did not
refuse. Now: a kind `ask` menu (bridge/choices.mjs parseAskDialog; wide and narrow screens, tabs, multiSelect,
review page), arrow keys + a screen check + Enter instead of digits (bridge/orca.mjs chooseAsk), 'Type something'
through the usual review with the text typed only after it (POST /api/choice `text`), typed text refused while any
such dialog is on screen (`dialog: true`), glasses rows with the PC's cursor, ticks and descriptions, six labels in nine
languages. Tests: tests/coding-ask-dialog.test.mjs (24, synthetic screens) and two in tests/ui.test.mjs. NOT done: a
live check (synthetic fixtures only, Eugene's rule), the preview layout on a real screen, the watch's free-text flow,
permission prompts' own text rows (still digits). Open: Eugene's G2 check (TODOS.md). See docs/session-reader.md.

2026-12-11 UTC worker markets-index-charts (Antigravity Gemini 4 Neon; NOT merged, no beta/push/restart): index charts
on free FMP and Twelve Data keys (daily 3-month index chart + ETF 'Today' stand-in + clean index quote page). Verified
free provider coverage (documented endpoints and public catalogs, no real keys or market data): FMP Basic (free, 250
calls/day) documents `/stable/historical-price-eod/light` (and `/full`) for index EOD history (`^GSPC`, `^IXIC`, `^DJI`;
non-US/niche indices depend on FMP's free symbol pool), while `/stable/historical-chart/5min` requires Starter+; Twelve
Data public `GET /indices?show_plan=true` (1,429 entries) lists 0 indices on Basic (`HSI` is Pro; major US cash indices
are not on Basic), while public `GET /etf?show_plan=true` confirms `SPY`, `QQQ` and `DIA` are all on Basic (free).
Implemented: (1) 3-month daily close chart as page 1 when an index lacks free intraday bars (`DailySeriesView`,
`dailyAxis`/`dailyPlot`, `dailyDateTicks`, `normalizeFmpDaily` via `/stable/historical-price-eod/light`,
`normalizeTwelveDataDaily` via `/time_series?interval=1day&outputsize=65`, combined FMP-first then Twelve Data routing,
same axis style as intraday without a previous-close line, header e.g. `S&P 500 · daily, 3 months` on glasses and phone);
(2) 'Today' ETF stand-in page right after it for major US indices (`^GSPC`/`SPX` -> `SPY`, `^NDX`/`NDX` -> `QQQ`,
`^IXIC` -> `QQQ` explicitly labelled `Nasdaq 100 ETF` rather than Composite, `^DJI`/`INDU` -> `DIA`; skipped quietly
for indices without a clear US ETF such as `^HSI`/`HSI`), localized across all nine languages (`marketsDailyHeader`,
`marketsStandInTracks`, `marketsStandInEtf`); (3) unchanged behaviour when real index intraday exists (Bloomberg, FMP
paid, Demo) or for stocks; (4) index quote page hides non-applicable fields (never prints `Mkt cap 0`, hides index
market cap, shares and consensus/P/E); (5) daily history cached for the UTC day and counted in per-provider daily
counters (FMP also caches 402 intraday refusals per symbol for 24 h); (6) fixed fractional Y-tick rounding in
`app/src/markets-company-glasses.ts` (`drawAxes`/`drawIntraday`/`drawDaily`) caught during visual preview review.
Stayed out of the Settings > Markets card, source picker and Yahoo code (`markets-settings-split` had not yet merged to
`main`). Checks: `npx --prefix app tsc -p app --noEmit` (0 errors), `npm --prefix app run build` (pass),
`node --test --test-concurrency=8 tests/*.test.mjs` (1,723 tests: 1,721 pass, 0 fail, 2 skipped, including 11 new tests
in `tests/markets-index-charts.test.mjs`). Invented-data previews under `.local/markets-index-charts/`:
`01-glasses-daily.png`, `02-glasses-standin.png`, `03-glasses-ixic-standin.png`, `04-glasses-quote.png`,
`05-phone-index-daily-standin.png`. NOT done: live real-key test on Eugene's phone/G2, merge of `markets-settings-split`
(not yet on `origin/main`), coordinator merge, beta upload, push or bridge restart.

2026-12-11 UTC watch dictation cut, cause (hud-watch 55effe7, via the HUD Watch coordinator): a 16-bit length wrap
on the way from the phone. Every 30 s clip lost exactly 65,536 B (109,146 -> 43,610; 109,005 -> 43,469; 109,077 ->
43,541), so before the parts upload (bridge 1.0.267) any single body up to 65,535 B, about 18 s, arrived whole. The
watch sends 32,768 B parts (build 97,740 B, sideloaded by the HUD Watch coordinator).

2026-12-11 UTC beta 1.0.267 (bridge 1.0.267, app unchanged): coordinator merged worker watch-dictation-parts (Codex;
dcdddbf and review fix 3960b07; merge c077e7d), dispatched and reviewed by the HUD Watch coordinator session. Measured
with the 1.0.264 log fields: the watch recorded 109,146 B (30.6 s) but the bridge received 43,610 B ('bytes=43610
seconds=11.0') and answered with the first 11 s; a 41,513 B clip arrived whole: bodies over about 43.6 KB are cut
between Garmin's phone relay and the bridge with no error. New POST /api/watch/transcribe/part?upload=&part= (parts of
at most 65,536 B, in memory, at most 4 uploads, 120 s after the last part, 1 MB total); transcribe with
upload/parts/total joins them, a missing part answers 409 upload-incomplete with `bytes`; every transcribe answer
carries `bytes`; logs numbers only. Older watch builds unchanged. Bridge restart: in this commit; version sent to the
HUD Watch coordinator, whose parts build waits for it.

Same day, with Eugene's OK: Orca issue stablyai/orca#64010 filed (Orca recreates a terminal in a worktree being
deleted, so the delete fails on Windows) and a comment on stablyai/orca#21763 (retries refused unless they repeat the
first call's --delete-branch choice). Both stuck worktree entries (ai-phone-openrouter, watch-speech-resident) cleared
with the workaround in the entry below.

2026-12-11 UTC Orca 'Delete failed' worktrees (coordinator; Orca 1.4.288, Windows): Eugene asked why deletes keep failing.
Evidence from %APPDATA%\orca\logs (daemon.log, main.trace.ndjson) for watch-speech-resident: 10:02:38 the worker's two
terminals closed (operator_close); 10:33:21 Orca created a NEW shell session in that worktree with no startup command
(nobody asked for it), and the worktree.remove at 10:33:24 failed ('open in another program'); 11:03:03 that shell was
closed and 1.3 s later (11:03:05) Orca created another one, and the remove at 11:03:12 failed again. The same 'Terminal 1'
appears in every listed worktree after an Orca restart. On Windows a process's working folder cannot be removed, so the
recreated shell blocks the delete. Two more causes: Codex worktrees stay locked for some minutes after their terminals
close (agent processes outliving the shell, as in Orca issue #10004, closed 2026-07-24), and after a failed delete Orca
refuses retries ('already accepted removal ... with a different branch choice') unless the retry repeats the first
call's branch option (Orca issue #21763, closed 2026-12-07, a comment says still reproducible on 1.4.290). No open Orca
issue describes the recreated shell (gh search on stablyai/orca, 2026-12-11). What worked: `orca terminal close
--worktree path:<wt> --all`, then at once delete the (empty) folder, then repeat `orca worktree rm` with the SAME
`--delete-branch` choice as the first attempt. Both stuck entries cleared that way.

2026-12-11 UTC worker ai-phone-openrouter (Codex; f0745a5 on eugene8080/ai-phone-openrouter; NOT merged, HELD): AI Chat
engine 'OpenRouter (phone)' with the user's own OpenRouter key on the phone, no PC needed: typed chat, voice where the
model takes audio (else a message), Ask AI on offline Reader copies, chats in IndexedDB beside the bridge's. Browser
CORS checked by the worker: models 200 (473 entries), chat and transcription 401 with an invented key, POST preflight
204. 25 files, +1,203/-89; full suite 1,705 pass, 0 fail, 2 skipped. Privacy paragraph drafted in
docs/privacy-draft-phone-ai.md (on the branch). Eugene's decisions (2026-12-11, AskUserQuestion): ship AFTER the
Finance contest build ("After the contest build"), so the build Even reviews has no new AI code; publish the privacy
paragraph in store/privacy-and-terms.md and site/privacy.html in the SAME release as phone AI's first beta ("With phone
AI's first beta"; a site/ push publishes the website, approved for that release). NOT done: merge, his real-key and G2
check.

2026-12-11 UTC worker watch-dictation-parts review (Codex GPT-6): restored filtered reasons for unexpected
dictation 500 responses. The part route still emits only the numeric log line. A synthetic decoder error
verified the 500 reason log. All 86 watch tests passed. No merge, push, beta or bridge restart.

2026-12-11 UTC worker watch-dictation-parts (Codex GPT-6; merged c077e7d, beta 1.0.267): the
watch recorded 109,146 bytes of Ogg Opus in 30.6 s without recorder truncation. The bridge received
43,610 bytes and returned 200 with 11.0 s of audio transcribed. A 12 s clip of 41,513 bytes arrived whole.
Added watch API v1 part storage, ordered assembly, retryable 409 replies and audio byte counts on transcribe
answers. Uploads stay in memory for up to 120 s after their latest part, with four open uploads at a time.
The fifth evicts the least recently updated upload. Documented the wire contract and numeric part logs.
Watch tests passed 85/85. The full suite reported 1,709 passed, zero failed and two skipped (Windows SIGTERM
and the optional widest-string report). No push, live bridge request, device work or watch app change.

2026-12-11 UTC 1.0.233 is PUBLIC on Even Hub (Eugene's screenshots; `evenhub ls`: 1.0.233 Published, channel public;
1.0.199 now Approved, off the channel). Contest: Create with Even Hub, Daily Utility, Routines, entry 22, version
1.0.233, 'Awaiting campaign eligibility review'; the publish-before-21-Dec rule is met. Eugene asked whether to withdraw
the entry: no (withdrawing drops it; the dialog offers no version change); newer builds go in as normal updates.
Coordinator published GitHub release v1.0.233 (Latest; tag at ddfc30d, the 'Beta 1.0.233' commit) with
hud-desk-1.0.233.ehpk = .local/orca-glass-1.0.233.ehpk (765,606 bytes, SHA-256 5762c0ef...68bc6); Even Hub lists the
published package at 765,630 bytes (it appears to stamp the package on publication; noted in the release). Public lines
in README, store/features.md and CLAUDE.md now say 1.0.233.

2026-12-11 UTC beta 1.0.266 (app only, bridge 1.0.264): coordinator merged worker reader-airplane (Claude; d69db8f;
merge 1e65d6b). Eugene on 1.0.265: "I tested airplane mode and the reader module disappeared. We are advertising that
the reader should work on airplanes!" Verified cause (worker, git blame plus tests that fail on 1.0.265): connect()
offered the Reader offline only when the saved module was 'reader' (13f1e27f, beta 1.0.216); 1ab5a784 (beta 1.0.244)
drew an offline module list and phone bar with Markets but no Reader. Now any failed connect except Demo offers the
Reader on the glasses (module list, strip, Tab, Ctrl+4) and the phone bar; PC modules show 'Cannot reach your PC' with
'Reader works from the phone's copy'. Coordinator review: previews 01-cold-start-coding (glasses and phone) read as
designed. NOT done: his airplane test (TODOS.md); a start with no pairing at all still offers no Reader.

2026-12-11 UTC worker reader-airplane (Claude Opus 5.5; merged 1e65d6b, beta 1.0.266, bridge
untouched): Eugene on 1.0.265: "I tested airplane mode and the reader module disappeared." Verified cause (git blame, then tests
that fail on 1.0.265's code): `connect()`'s offline branch in app/src/main.ts offered the Reader only when the saved module was
'reader' (reader-offline, 13f1e27f, beta 1.0.216). Markets-twelvedata (1ab5a784, beta 1.0.244) kept that condition and replaced the
offline text page with a module list and phone bar that offer Markets, so from any other saved module the Reader was missing from the
list, the strip, Tab/Ctrl+4 and the phone bar (phone.ts renderBar showed only Markets while not connected); the Coding page stayed a
text page, so the glasses had no strip. Not the cause: offeredModules(), the module strip (1.0.243), the phone bar icons (1.0.245), the
offline store opening (it opens at first use). Fix: any failed connect (not Demo) offers the Reader and sets bridgeAway; a PC module
draws 'Cannot reach your PC' as a module list (row 0 strip/Tab, row 1 reconnects, row 2 'Reader works from the phone's copy'); an
empty phone copy shows a second line 'Documents you open are kept here 30 days'; a mid-session unreachable Reader read opens the phone
copy even when empty; the phone bar keeps the Reader offline, its page shows the glasses' offline list without bridge reads or polls.
Two new strings in nine languages (offlineReaderHint, offlineEmptyHow). Tests: 5 new (4 tests/ui.test.mjs, 1
tests/reader-card.test.mjs), all 5 fail on the old main.ts/phone.ts. App tsc and build pass; full suite 1,703 tests, 1,701 pass, 0
fail, 2 skipped. Previews (official simulator, pairing code to https://127.0.0.1:9 so every call is refused, invented documents
seeded through the app's offline-store module): .local/reader-airplane/ 01 cold start on Coding, 02-03 the strip to the Reader, 04 the
offline list, 05 a document 'Read from the phone', 06 no copies; glasses and phone for each. NOT done: Eugene's airplane test on his
phone and G2 (TODOS.md row); the Markets page and Settings > Markets (worker markets-settings-split's area) untouched; a Not-paired
start still offers no Reader (no pairing, so nothing was ever opened). The worktree's app/node_modules is a junction to the main
checkout's (same lockfile at 0ebecd3), not committed.

2026-12-11 UTC beta 1.0.265 (app only, bridge 1.0.264): coordinator merged worker markets-combined (Antigravity;
378713d; merge 5323490). Eugene: "fmp and twelve data seem to be complementary. can we have users enable both" and
"we need to have an option to select FMP and Twelve data simultaneously" (his 1.0.262 screenshots: FMP free filled
the company pages but not intraday or quarterly EPS; Twelve Data filled quote and intraday). Twelve Data and FMP are
independent toggles (phone checkboxes, glasses [x]/[ ] rows; Bloomberg, Yahoo, Demo stay single choices; a source
without a saved key cannot be switched on): quotes and intraday from Twelve Data with FMP fallback, company data from
FMP with Twelve Data fallbacks, one shared watchlist, per-page attribution, separate daily counters. Bug found and
fixed: the FMP watchlist row said 'Add your FMP key on the phone' while the company pages loaded (phone-markets.ts
setKey passed the old settings object to changed(), so marketsChanged() copied stale key-required rows and skipped
the watchlist read). Coordinator review: previews 03-phone-settings-both and 02-glasses-company-overview read as
designed. NOT done: live calls with his keys (his phone check). Draft public note in store/listing.md updated.

2026-12-11 UTC beta 1.0.264 (bridge 1.0.264, app unchanged): coordinator merged worker watch-dictation-size (Cursor;
7cdb330; merge 895d681), dispatched and reviewed by the HUD Watch coordinator session. Eugene's long watch dictations
came back empty ('Nothing to send'; bridge 1.0.262 logged count=0 with inference 10-12 ms, i.e. near-empty audio).
The '[watch] /api/watch/transcribe' line now carries bytes= (request body received; Content-Length for 413/415) and
seconds= (decoded PCM / 32,000), before engine=; response bodies unchanged. With the watch build 93,532 B logging the
bytes it sent, the next long dictation shows whether audio is lost between phone and bridge or arrives silent. Bridge
restart: in this commit; version sent to the HUD Watch coordinator.

2026-12-11 UTC worker markets-combined (Antigravity Gemini 4 Neon; merged 5323490, beta 1.0.265): implemented simultaneous Twelve Data + FMP
selection for HUD Desk Markets on branch `eugene8080/markets-combined` per Eugene's request and design change (independent
toggles, no third combined entry), and fixed the beta 1.0.262 FMP watchlist-key bug. Watchlist-key bug verified cause: in
`app/src/phone-markets.ts`, `setKey()` ran `update()` whose `write()` returned `undefined`, then called
`deps.changed(settings ?? undefined)` passing the old `settings` object (still `provider: 'fmp'`) instead of `undefined`;
in `app/src/main.ts`, `marketsChanged(settings)` saw `previous.answer.provider === settings.provider` (`switched = false`),
so `seedMarketsWatchlist()` copied stale `{ symbol, error: 'fmp-key-required' }` rows back into `marketsWatchlist`, pushed
them back to the phone, and skipped `readMarketsWatchlist()`, while tapping a ticker opened `company()` directly using the
newly saved `fmpKey`. Fix: `phone-markets.ts` now passes `next ?? undefined` to `deps.changed` (so saving/removing a key
clears stale error rows and triggers an immediate watchlist refresh), and `main.ts` `seedMarketsWatchlist` drops stale
`*-key-required` rows once the provider's key is saved. Combined selection and routing (`app/src/markets-combined.ts`,
`app/src/markets-desk.ts`, `app/src/markets-twelve-data.ts`, `app/src/markets.ts`, `app/src/markets-company.ts`,
`app/src/phone-markets.ts`, `app/src/main.ts`, `app/src/share.ts`, `app/index.html`, all nine `app/src/i18n/*.ts` files):
phone Settings → Markets and the glasses' Data source picker offer Bloomberg / Yahoo / Demo as single choices and Twelve
Data and FMP as independent toggles (checkboxes on the phone, `[x]`/`[ ]` toggle rows on the glasses); unkeyed phone
sources stay disabled with their missing-key note and `saveSettings` refuses switching them on; old saved single-provider
settings load unchanged; enabling the second phone source keeps the showing watchlist under `markets-combined-list` (max
30) and removing one key while both are on steps back to the remaining keyed source. With both on (`provider: 'twelve-fmp'`
internally), watchlist quotes and intraday charts route Twelve Data first with FMP fallback, company fundamentals route FMP
first with Twelve Data price fallback only when missing in the same currency (and out-of-plan FMP symbols fall back cleanly
to Twelve Data quote + intraday with `Consensus: Not in your FMP plan`), and quarterly EPS beats route FMP first then
Twelve Data `/earnings` (cached 24 h, probed at most once per key when plan-blocked) else keeping `Quarterly EPS: Not in
your FMP plan`. Every page on glasses and phone names only the provider(s) shown (`Source: Twelve Data`, `Source: FMP`, or
`Source: Twelve Data, FMP` with both delay notes when mixed); glasses row 0 shows `Twelve Data + FMP` (`TD + FMP` when
stale/paged), both daily counters and rate/reset rules stay independent, and `shotMarketsLicence` applies to `twelve-fmp`.
Generated five invented-data Demo-shape previews under `.local/markets-combined/`: `01-glasses-intraday.png`,
`02-glasses-company-overview.png`, `03-phone-settings-both.png`, `04-phone-settings-one-key.png`,
`05-phone-company-combined.png`. Checked: `npx --prefix app tsc -p app --noEmit`, `npm --prefix app run build`, and full
suite `node --test --test-concurrency=8 tests/*.test.mjs` (1,697 tests: 1,695 passed, 0 failed, 2 skipped), including new
`tests/markets-combined.test.mjs` (8 tests) and a glasses picker + key-save regression test in `tests/ui.test.mjs`. Docs
updated in `docs/markets.md`, `store/features.md` (feature list only), `docs/worklog.md`, and `CLAUDE.md`. NOT done: merge
to `main`, push, beta upload, bridge restart, live Twelve Data / FMP API calls, and real G2 / phone hardware check (waits
on coordinator review/merge and Eugene's check).

2026-12-11 UTC beta 1.0.263 (bridge 1.0.263): coordinator merged the chat-voice-translate follow-up (Antigravity; de41511;
merge 36002ee): Eugene's tap design for Messaging pages with his decisions (2026-12-11: translation both automatic and
on demand; short words on the bar with a list fallback; his voice notes are Cantonese, asrLanguage 'yue' kept). One
action: '[Tap for image]' / '[Tap to transcribe]' / '[Tap to translate]' / '[Tap for link]'; two or more: 'Image
Transcribe Translate Link' on the bar, a tap opens the choice (swipe moves, tap runs, double-tap cancels, hold
dictates), native list when the words do not fit; a foreign voice note offers '[Tap to translate]' after its
transcript and the hint follows the reflowed notes; taps ignored while working; failures '[Tap to retry]'. Foreign
detection: app/src/chat-lang.mjs (script for CJK/kana/hangul, a Latin check for other languages), shared with the
bridge (bridge/beeper.mjs imports it), no Ollama call while Translate is Off. Coordinator review: previews
04-multi-action-idle, 05-multi-action-choice, 02-translate-after-transcribe (v2) read as designed. NOT done: his G2
check. Bridge restart: in this commit.

2026-12-11 UTC worker watch-dictation-size (Cursor; merged 895d681, beta 1.0.264): the HUD Watch dictation log line now adds `bytes=` (request body length as received, when known) and `seconds=` (decoded 16 kHz mono 16-bit PCM length, one decimal) after the timing fields and before `engine=`. A failed decode logs `bytes=` and omits `seconds=`. A body refused before decode (413 too-large, 415 bad-audio) logs `bytes=` when the length is known; a chunked body past the limit has no known length, so both fields are omitted. The transcript and the audio stay out of the log, and the watch response body is unchanged. Watch tests: 40 pass, 0 fail. `npm test` after `npm --prefix app ci` (app/node_modules was missing; the run before that was 880 tests, 842 pass, 37 fail, 1 skipped, each fail ERR_MODULE_NOT_FOUND for typescript): 1,680 tests, 1,677 pass, 1 fail, 2 skipped. The failure was tests/antigravity.test.mjs, idle for about 17 minutes in the full run and stopped; alone it passed (3 tests, 3 pass, 8.6 s). Not done: merge, beta, bridge restart, and the CLAUDE.md current-state line (this worker may not edit that file).

2026-12-11 UTC beta 1.0.262 (bridge 1.0.262, app unchanged): coordinator merged worker watch-speech-resident (Codex;
ea8cedb; merge acddf5b). Cause (coordinator, from process start times): Eugene's first watch dictation after a quiet
spell took 17.2 s (workerStart 15.1 s) because FunASR had stopped after its 10-minute watch idle window; whisper-server
ran unchanged since the bridge start (08:16:44 UTC), the FunASR worker started at 08:36:50 UTC with the request. The
HUD Watch coordinator session reported it (first read as Whisper; the watch logs the answer's language). Now FunASR
stays loaded while a watch key exists (`watch.speechResident`, default on; the key file is watched, so creating or
revoking a key applies without a restart); a failed worker restarts after the 10-minute backoff; the watch dictation
log line names the engine. FunASR's resident size on the bridge PC: about 1.4 GB (125 GB RAM). Bridge restart: in
this commit; version sent to the HUD Watch coordinator.

2026-12-11 UTC worktree cleanup (coordinator): removed the finished worker worktrees voice-path, watch-say-errors,
watch-speech-warm, coding-chat-wrap, markets-chart-axes, usage-antigravity, watch-transcript-engine (orca-glass) and
watch-dictate-first (hud-watch), all merged; and eight older empty leftovers (watch-crop, watch-thread-speed,
markets-twelvedata, hermes-filter, markets-phone, markets-manual-refresh, markets-marks, markets-yahoo). What worked,
in order: `orca terminal close --worktree path:<wt> --all`; list reparse points (Get-ChildItem -Recurse -Depth 4
-Attributes ReparsePoint) and delete each LINK alone (coding-chat-wrap's app\node_modules was a junction to the main
checkout's app\node_modules; a recursive delete would have emptied it); `orca worktree rm --worktree path:<wt> --force
--delete-branch`. Why earlier removals left empty folders: Orca reopens a plain 'Terminal 1' shell in every listed
worktree when it restarts (it restarted 2026-12-11 ~05:40 UTC), and that shell's working folder locks the folder; Codex
worktrees also stayed locked for some minutes after their terminals closed. After the folder is gone, Orca answers
'already accepted removal' and still lists the twelve removed worktrees; nothing is left on disk or in git. Kept:
chat-voice-translate (follow-up running), watch-speech-resident (new), huddesk-vid and tailscale-reconnect (other
sessions). Not touched: workspaces\orca-glass\hud-export-test-* (two test folders from 2026-12-10, not worktrees).

2026-12-11 UTC worker watch-speech-resident (Codex GPT-6; merged acddf5b, beta 1.0.262). The bridge 1.0.261 watch dictation
took 17,154 ms, including 15,149 ms waiting for FunASR after its idle timeout. A configured watch key now
keeps FunASR resident by default (about 1.4 GB on the bridge PC). Key setup and revocation apply while the
bridge is running. Self-hosters can set `watch.speechResident` to `false` in `bridge/config.local.json` to use the
10-minute watch idle window. Resident worker exits and failures schedule a background retry after ten
minutes. Watch dictation logs the engine and stage timings. Fake-worker and HTTP tests cover hours of
residency, idle expiry, key setup and revocation, background retry, and engine logging. The full Node suite
ran 1,679 tests (1,677 passed, 0 failed, 2 skipped). This worker held beta, push, merge and bridge restart
per the brief. Live watch verification is pending.

2026-12-11 UTC worker chat-voice-translate (Antigravity Gemini 4 Neon; merged 36002ee, beta 1.0.263): implemented Eugene's Messaging
page tap-action design on branch `eugene8080/chat-voice-translate` (fast-forwarded onto `origin/main` `05c3217`, beta
1.0.261) across glasses native text, every pixel font, the phone's 'On your glasses' preview, and all nine interface
languages. Status row names a single action (`[Tap for image]`, `[Tap to transcribe]`, `[Tap to translate]`,
`[Tap for link]`) and runs it on one tap, or keeps `[Tap&Hold for Input]` when nothing applies; several images on a
page open the first and page to the others in the viewer. Two or more actions appear in fixed order (`Image`,
`Transcribe`, `Translate`, `Link`): tap opens inline choice (`[Image] Transcribe`), swipe moves highlight without
turning pages, tap runs it, double-tap cancels without leaving the chat, and hold closes the choice and starts voice
dictation; if the words do not fit beside the page counter, tap falls back to a selectable native list (`showTextPicker`,
with double-tap back and hold to dictate). Shared foreign-language detection (`app/src/chat-lang.mjs`, also used by
`bridge/beeper.mjs`) uses FunASR's reported language tag for voice notes and deterministic script detection plus a
lightweight local diacritic/function-word scorer for Latin-script text (`en`, `fr`, `de`, `it`, `es`) so `Translate: Off`
makes zero background Ollama calls while unaccented foreign Latin messages still translate to English. Both translation
modes work: `Translate: <language>` stays automatic (no `Translate` action offered), while `Translate: Off` offers
on-demand per-page `[Tap to translate]` into the app language and follows newly transcribed foreign voice notes even
when transcription reflow moves them onto the next page. While working, taps are ignored; failures show `<reason>
[Tap to retry]` and tap retries the failed action. `asrLanguage` default remains `'auto'`. Checked:
`npx --prefix app tsc -p app --noEmit` passed; `npm --prefix app run build` passed;
`node --test --test-concurrency=8 tests/*.test.mjs` ran 1,682 tests (1,680 passed, 0 failed, 2 skipped), including new
tests in `tests/chat-lang.test.mjs`, `tests/beeper.test.mjs`, `tests/glasses-mirror.test.mjs`, `tests/ui-languages.test.mjs`,
and `tests/ui.test.mjs`. Visually verified eight 576x288 official Even G2 simulator previews on synthetic chats under
`.local/chat-voice-translate/` (`01-single-action-transcribe-v2.png` through `08-failure-retry-v2.png`) and closed both
temporary Orca terminals. Reminder before removing this worktree: `app/node_modules` is a Windows directory junction to
the main checkout's `app/node_modules` (unlink it first). NOT done: merge to `main`, push, beta upload, bridge restart,
`bridge/config.local.json` or `store/features.md` edits, and live Beeper / real G2 hardware verification (waits on
coordinator review/merge and Eugene's glasses test).

2026-12-11 UTC beta 1.0.261 (bridge 1.0.261, app unchanged): coordinator merged worker watch-transcript-engine (Codex;
3dac5f2 and 5fb77b3; merge 2a24b6d). Dispatched and reviewed by the HUD Watch coordinator session for Eugene's
request to it ("Transcript: Garmin" / "Transcript: PC bridge, Whisper"); merge, release and restart here.
POST /api/watch/transcribe and /api/watch/chat/transcribe answer an optional `engine` (at most 24 characters):
'FunASR' (yue/auto, chat voice notes), 'Whisper', 'Whisper GPU' (read from whisper.cpp's startup stderr; a GPU worker
that fell back to CPU says 'Whisper'), 'Gemini (cloud)', 'OpenRouter (cloud)'; absent when unknown. The watch writes
'PC bridge: <engine>'. POST /api/transcribe (glasses) and /api/chat/transcribe answer as before. Coordinator review:
whisperWorker resolves { base, engine } on every path, warmWhisper still returns the base; stderr drained after
startup, never logged. Bridge restart: in this commit; version sent to the HUD Watch coordinator.

2026-12-11 UTC beta 1.0.260 (bridge 1.0.260): coordinator merged worker usage-antigravity (Codex; 3b10c54; merge
980ed14). Eugene: "add antigravity to the usage page, orca now detects it" (Orca's account list has `antigravity` with
`session`, `weekly` and `buckets` per model group since 2026-12-11). GET /api/usage adds `antigravity` (Gemini 5-hour
and weekly, `groups.claudeGpt` when Orca reports that group); bucket names and windows are allow-listed and account
metadata, errors and reset descriptions stay off the wire (privacy test with an invented email and account id).
Glasses and phone Usage show 'Antigravity · Gemini' and 'Claude + GPT'. Coordinator review: Demo preview (terminus)
read correctly. The worker's two failures were the midnight fixture bugs fixed on main in 7b58124. NOT done: his
glasses/phone check. Bridge restart: in this commit.

2026-12-11 UTC worker watch-transcript-engine (Codex GPT-6; merged 2a24b6d, beta 1.0.261): added optional
`engine` to both HUD Watch transcription replies. Cantonese and auto dictation and local Messaging voice notes
report `FunASR`. English dictation reports `Whisper` (including GPU-to-CPU fallback), `Whisper GPU`,
`Gemini (cloud)`, or `OpenRouter (cloud)`. The watch adds the `PC bridge:` prefix. New voice-note transcripts keep
the engine in the bridge's in-memory cache. Beeper transcripts without engine metadata omit it. Fake-engine tests
cover all five labels, CPU fallback, fresh and cached voice notes, and the existing phone and glasses response shapes.
Based on beta 1.0.259. All 73 watch tests passed with the shortened labels.
`npm test` ran 1,668 tests (1,666 passed, 0 failed, 2 skipped).
No push, live bridge requests, watch or USB checks, or changes to the watch app.

2026-12-11 UTC beta 1.0.259 (bridge 1.0.259): coordinator merged worker chat-voice-translate (Antigravity; 099766e;
merge d2fa313) and the markets-chart-axes follow-up (Cursor; 6ec3f2d; merge 19cbff4); with 'OK go' (7b58124).
Messaging: verified cause of Eugene's silent voice notes: openChat ran openPageImage before the page's voice notes,
and his page had a [Photo 1] line, so no /api/chat/transcribe ever reached the bridge (1.0.256/1.0.257 logs). Now a
click transcribes first, the long-press menu has 'Transcribe voice notes', the status row says what a click does,
shows progress and failure reasons; Translate offers the nine app languages (bridge `target`, cache keyed by target,
capabilities `chatTranslateTargets`; older bridges English only). FunASR's default language is now `auto`, BUT his
config.local.json pins beeper.asrLanguage 'yue' (Cantonese): asked him whether the notes were Mandarin. Markets: axis
labels in Scientifica on the glasses and 0.82 scale on the phone; the intraday chart is page 1 of every ticker.
Coordinator review: bridge translate route keeps 'en' default and the old two-key body; previews (glasses stock page
1/8, EPS at ttyp0) read correctly. Eugene's own tap design (2026-12-11: hints '[Tap for image]', '[Tap to
transcribe]', '[Tap to translate]', a selection on the bottom bar when a page has two actions) came in after this
worker finished; answered with the coordinator's analysis, follow-up after his reply. tests/chat-voice.test.mjs (new)
now runs its Python snippet with PYTHONIOENCODING=utf-8: it prints Chinese and failed under the cp1252 console code
page on the bridge PC. Full suite 1,660: 1,658 pass, 0 fail, 2 skipped. Bridge restart: in this commit.

2026-12-11 UTC test clock fixes (coordinator): after local midnight (2026-12-11) two tests failed on their fixed
2026-12-10 fixture dates. tests/markets-app.test.mjs phone card: the card formats against the real clock, so its quote
asOf is now `new Date()` (always today). tests/markets-fmp.test.mjs: the fixture date now always reads as an older day,
which adds the date to the list footer; French (546 px) and Korean (540 px) then overflowed the 540 px glasses row, a
real overflow for old quotes too. Shortened `marketsFmpDelay`: fr 'délai selon forfait FMP', ko 'FMP 요금제별 지연'.
Measured with a quote from the day before: every other language fits (de 520, ko 532 before the change, en 513).
tests/watch-who.test.mjs follows the 'OK go' reply. Full suite 1,651: 1,649 pass, 0 fail, 2 skipped.

2026-12-11 UTC Eugene's checks (coordinator): "dictate on the glasses works, dictate on the watch works, viewing orca
chat view works, chart axes work although the font is too big for the axes". So: Messaging/Coding dictation on the
G2 (beta 1.0.254, voice-path) PASSED; HUD Watch dictation (1.0.256, watch-speech-warm) PASSED; Coding in Orca's chat
view (1.0.257, coding-chat-wrap) PASSED (TODOS row closed into docs/todo-history.md); chart axes (1.0.258) work, with
two follow-ups sent to the markets-chart-axes worker (Cursor): smaller axis labels, and the intraday chart as page 1
of every ticker, index or stock ("so that it's uniform"). Same message: the Coding quick reply 'OK, go ahead' sent
'OK, go ahead with that plan'; bridge/config.json now has label and text 'OK go' (Eugene: "change it to just say and
show OK go"; app/src/demo.ts follows). Live after this commit's bridge restart; BRIDGE_VERSION is bumped by the next
release (update-beta.mjs enforces it). "dictate to be the first option above OK" on the watch: worker
watch-dictate-first (Claude) in the hud-watch repo (its own session was not running): Dictate first in both Reply
menus; sideload when the watch is on USB.

2026-12-11 UTC worker chat-voice-translate (Antigravity; merged d2fa313, beta 1.0.259): Eugene reported a WhatsApp chat page on
G2 with several Chinese `[Voice]` lines and one `[Photo 1]` line where the status row showed `[Tap&Hold for Input]
Pg2/2` and clicking did not transcribe or translate, failing silently; he asked for status-row guidance/errors and
translation into all supported app languages. Verified cause: (1) `app/src/main.ts` `openChat` checked
`openPageImage(screen)` before page voice notes, so a page containing `[Photo 1]` went to the photo instead of
transcribing, and the phone preview tap and phone Chats card share that same `openChat` click handler; (2) the status
row showed no click hint, progress, or error (silent catches in `ChatReader.translate`, `ChatReader.transcribe`,
`openChat`, and `openPageImage`); (3) `readBeeperConfig` defaulted `asrLanguage` to `'yue'` instead of `'auto'`
(Mandarin + Cantonese detection). Changes:
- Click order & menu: click on a Messaging page now transcribes untranscribed voice notes on that page first (when
  `chatFeatures.transcribe`), then opens the page's photo on a later click, then opens its https link. Added long-press
  menu item `Transcribe voice notes` (id 1125) whenever any page of the open chat has untranscribed voice notes (all
  pages, newest first, cap 24). Every failure (transcribe, translate, photo open, link open) shows a short localized
  reason in the status row until the next action; no silent `catch(() => {})` on these paths.
- Status row (native text, every pixel font, and phone preview mirror in `app/src/glasses-mirror.ts`): shows idle click
  hints (`Click: transcribe voice note` / `Click: transcribe N voice notes`, `Click: open photo`, `Click: open link`),
  working progress (`Transcribing…` / `Transcribing 2 of 3…`, `Translating…`), or failures (`Transcription failed: …`,
  `Translation failed: …`, `Photo failed: …`, `Link failed: …`), keeping `[Tap&Hold for Input]` when nothing else is
  shown. All nine interface languages updated (`app/src/i18n/*.ts`) and checked against glasses width/byte limits.
- Multi-language translation: long-press row `Translate: Off` / `Translate: <language>` opens a 10-row picker (Off + all
  9 app languages in their own names, current marked with `*`); phone Networks/Settings switch became a matching
  `<select>` sharing `chat-translate` (old saved `true` migrates to `en`). Bridge `POST /api/chat/translate` accepts
  optional `target` (default `en` for older apps), names the target in the Ollama prompt, keys caches by
  `[chatId, messageId, target]`, skips voice notes/lines already in the target language, and advertises
  `chatTranslateTargets` in `GET /api/capabilities` (older bridges without it offer Off + English only and receive no
  `target` field). New voice transcripts translate into the chosen target after transcription.
- FunASR voice notes: `readBeeperConfig` now defaults `asrLanguage` to `'auto'` (honoring explicit `'yue'`/`'zh'`), and
  `bridge/chat-voice.py` falls back cleanly when `request.get("language")` is omitted/null; fake-worker and fake-Python
  tests confirm `auto` detects Mandarin (`zh`), Cantonese (`yue`), mixed (`mul`) and English (`en`).
- Docs & store: updated `docs/chat.md`, `store/features.md` (feature list and description block, NOT what's new), and
  `store/description.txt`.
Checks: `npx --prefix app tsc -p app --noEmit` passed; `npm --prefix app run build` passed; full suite
`node --test --test-concurrency=8 tests/*.test.mjs` ran 1,659 tests (1,655 pass, 2 fail, 2 skipped — the 2 failures are
pre-existing UTC midnight date-rollover assertions in unrelated `tests/markets-app.test.mjs:276` and
`tests/markets-fmp.test.mjs:441` where 2026-12-10 fixtures formatted as `10 Dec 01:00` after 2026-12-11 local midnight;
all Messaging, bridge, i18n, UI, phone, mirror and store tests passed 0 fail). Official G2 simulator previews (invented
fixture, gitignored under `.local/chat-voice-translate/`): `01-voice-notes-hint.png`, `02-transcribing.png`,
`03-failure.png`, `04-context-menu.png`, `05-translate-picker.png`, `06-translated-japanese.png`. This worktree has an
`app/node_modules` junction to the main checkout's (unlink before removing the worktree). NOT done: no live Beeper,
FunASR or Ollama call, no beta upload, no push, no merge, no bridge restart, no edit to `store/features.md` what's-new
block, no edit to unrelated Markets tests.

2026-12-11 UTC worker markets-chart-axes (Cursor; merged 19cbff4, beta 1.0.259): Eugene, after beta 1.0.258 on the G2, "chart axes work although the font is too big for the axes" and the chart should be the first page for an index and a stock. Axis labels are Scientifica (5×11) on the glasses at every page font, and the 12 px face at 0.82 scale on the phone in both themes; the plot takes the space that frees. Every ticker opens on the intraday chart, then the quote or the company overview and the rest of today's pages; with no series, page 1 is one line (`Intraday unavailable: …`; `no data` when the read names no error). Demo previews, invented prices only, in `.local/markets-chart-axes/`: glasses-demo500-terminus-page1-v2.png, glasses-demo500-ttyp0-page1-v2.png, glasses-fbkm-terminus-page1-v2.png, glasses-fbkm-ttyp0-page1-v2.png, glasses-fbkm-terminus-eps-v2.png, glasses-fbkm-ttyp0-eps-v2.png, phone-demo500-page1-dark-v2.png, phone-demo500-page1-light-v2.png, phone-fbkm-page1-dark-v2.png, phone-fbkm-page1-light-v2.png, phone-fbkm-eps-dark-v2.png, phone-fbkm-eps-light-v2.png. They show page 1 as the chart (Pg1/8 for FBKM, Pg1/2 for the index preview) and the EPS chart at page 5. The fixture quote is 10 Dec and this run is 11 Dec, so the watchlist footer includes the date: French `Plus ancien` and Korean `첫 시세` keep that line under 540 px, and the phone source-line test accepts the date. App tsc, app build, and the suite: 1,652 tests, 1,650 pass, 0 fail, 2 skipped. NOT done: beta, push, merge, bridge restart, a live provider check. Stayed out of Messaging.

2026-12-11 UTC worker usage-antigravity (Codex; merged 980ed14, beta 1.0.260): Coding Usage shows Antigravity after Claude,
Codex and Cursor. Both Gemini and Claude + GPT have five-hour and weekly bars on the glasses and phone,
with the existing reset modes. A read-only Orca check found both model pools and missing reset timestamps
for Claude + GPT. The bridge preserves the Gemini windows at the top level and adds normalized groups
without account metadata. Tests cover the four windows, missing or failed Orca records, JSON privacy, phone
rendering and glasses fit at every font. TypeScript and the app build passed.
Full suite: 1,656 tests, 1,652 passed, 2 skipped and 2 failed. Both failures reproduce on the untouched
base commit (Bloomberg watchlist timestamp format and French FMP footer width) and are outside this task.
Demo previews: `.local/usage-antigravity/glasses-terminus.png`, `.local/usage-antigravity/glasses-ttyp15.png`
(the simulator's glasses preview canvas because the framebuffer API returned solid green), and
`.local/usage-antigravity/phone.png` (simulator WebView). NOT done: physical G2 or phone checks
(simulator only). The worker brief holds beta, push, merge and bridge restart. See docs/session-reader.md.

2026-12-11 UTC beta 1.0.258 (app only, bridge 1.0.257): coordinator merged worker markets-chart-axes (Cursor; 4e683a8;
merge c228a37). Eugene: "All of the stock charts, security charts need X and Y axes with labels." Every Markets chart
(intraday line, EPS, GAAP EBIT, revenue and EBIT segments) on the glasses and the phone has a Y axis with nice-step
labels and an X axis with clock times (intraday) or fiscal periods (bars); shared maths in app/src/markets-chart-axes.ts.
Coordinator review: Demo previews (glasses intraday, EPS, EBIT by segment; phone intraday dark, EPS light) read
correctly, no overlap; intraday axis times use the page's clock (the phone's zone, as the page's 'data HH:MM'), not
the exchange's zone the brief named; told Eugene, unchanged until he says. App tsc, build, full suite in this commit.
NOT done: his G2/phone check with Bloomberg, Twelve Data or FMP data.

2026-12-11 UTC beta 1.0.257 (bridge 1.0.257, app unchanged): coordinator merged worker coding-chat-wrap (Claude;
182beed; merge 1fbf817). Eugene: "the G2 display for the sessions only work properly when the orca is on terminal
display; it doesn't wrap properly when it's in chat view". Verified cause (worker, read-only, Orca 1.4.288): Orca's
chat view leaves the hidden PTY 10-22 columns wide and reports no columns; only 3 of 22 live panes had a verified
transcript ('quit'-origin Orca records were refused); the screen reflow counted rows of 40+ columns only, so a
22-column Codex reply reached the glasses as 35 lines and 10-column Claude screens gave no text. Fix: narrow panes
(widest row under 40) answer from the verified transcript's newest turn, else Orca's own agent read, else the screen
rejoined at its own width; 'quit' records bind under the same identity checks; box-drawing rows keep their breaks.
Coordinator review: identity checks unchanged for 'quit'; old vs new reflow identical on the 18 wide live panes
(worker). NOT done: unbound Codex panes still read their (rejoined) screen; choice menus and progress still parse
narrow screen rows; Eugene's G2 and watch check in chat view (TODOS.md). Bridge restart: in this commit.

2026-12-11 UTC beta 1.0.256 (bridge 1.0.256, app unchanged): coordinator merged worker watch-speech-warm (Codex;
0e382a6 and review follow-up b35dc0b; merge e185321). Eugene: "now the watch does not work for voice to text, whereas
the glasses do work". Cause (coordinator, measured): the watch's default language `auto` uses the FunASR worker
(bridge/chat-voice.mjs), which started on demand and stopped after 120 s idle; after the 1.0.254 restart the first
watch dictation took 36.7 s (log `/api/watch/transcribe 200 count=1 36737ms`), longer than the phone waits. Through
the running bridge with an 11 s sample: cold 9.0 s, warm 0.13-0.19 s; local whisper (the glasses) 0.6 s for 11 s and
0.8 s for 33 s of audio. Fix: FunASR warms on any authorized watch request and at bridge start when a watch key
exists, stays 10 min after watch use (Messaging keeps 2 min), a failed warm-up backs off 10 min and logs once; the
watch log line has decode/workerStart/inference ms; a watch `lang=en` dictation waits up to 5 s for a busy Whisper
(the glasses stay fail-fast); the single-flight lock is released only by its owner. Review follow-up asked by the
coordinator: the backoff (python + ffmpeg present but no FunASR models would have spawned a failing worker on every
watch request) and the lock ownership. NOT done: a live watch dictation (Eugene's). Bridge restart: in this commit.

2026-12-11 UTC worker watch-speech-warm review follow-up (Codex; merged e185321, beta 1.0.256). A failed FunASR worker start
pauses background watch warm-up for ten minutes, including when a transcription starts the worker. A background
failure reports once during that window. Transcription requests can still retry at once. Whisper releases only
the lock held by the finishing call. Fake tests cover the backoff deadline, explicit retries, and three
overlapping callers. The full Node suite ran 1,633 tests (1,631 passed, 0 failed, 2 skipped). The worker did NOT
publish a beta, push, merge, restart the bridge, or test on a live watch.

2026-12-11 UTC worker watch-speech-warm (Codex; merged e185321, beta 1.0.256). The bridge starts FunASR in the background after
listen when a watch key is configured and on authorized watch activity outside the public photo link. Watch
activity keeps the process for ten minutes idle. Messaging alone keeps it for two minutes. A watch dictation that
needs to wait for a cold worker still runs, and the request log reports decode, worker startup wait and inference
in milliseconds without the transcript. Local English dictation on the watch waits for a busy Whisper engine for
up to five seconds. Fake-engine tests cover warm-up, idle expiry, dictation timing, the watch busy wait and the
glasses' immediate busy response. The full Node suite ran 1,630 tests (1,628 passed, 0 failed, 2 skipped). The
worker did NOT run live bridge or watch checks, publish a beta, push, merge, restart the bridge, or edit the local
config or watch app.

2026-12-11 UTC worker coding-chat-wrap (Claude; merged 1fbf817, beta 1.0.257). Eugene: "the G2 display for
the sessions only work properly when the orca is on terminal display; it doesn't wrap properly when it's in chat view".
Verified cause (read-only, Orca 1.4.288, his live sessions; no input sent, no view switched): (1) while Orca shows a
session as a chat, the hidden pane's PTY stays narrow: two Claude panes at 10 columns (one had been 142 a few minutes
before), one Codex pane at 22; Orca reports no column count, and `tailRows` wrapped/trailingSpaces do not fit a resized
pane's rows. (2) Only 3 of 22 live agent panes had a verified transcript binding: panes that outlived an Orca restart
carry Orca records with origin 'quit', which the bridge refused (both panes of the main checkout), and the others had
no record in Orca's saved workspace session. (3) The 2026-12-01 screen reflow counted only rows of 40+ columns, so the
22-column Codex reply reached the glasses as 35 lines; a 10-column Claude screen (54 rows, about 400 characters, no
reply marker) gave no text. (4) The watch route keeps the screen text whenever the history does not end with it.
Fix: 'quit' records bind under the same checks (bridge/conversation.mjs); a narrow pane (widest screen row under 40
columns) answers GET /api/thread with the newest turn of its verified transcript (a suffix of GET /api/history, at most
about 20,000 characters), else Orca's own read of the pane agent's transcript (`agent.read`; Orca cuts each message at
about 1,200 characters with '… (truncated)'; GET /api/history source 'orca-agent'), else the screen
(bridge/orca.mjs); the screen reflow uses a confirmed narrow capture's own width (narrowSpan: widest row under 64 and
reached by at least 3 rows) and joins cut paths and URLs without a space at any width (bridge/reader-text.mjs);
box-drawing rows keep their breaks (bridge/unwrap-text.mjs). Wide captures keep the 2026-12-01 inference. Read-only
checks with the new code: old against new reflow on 21 live screens: identical on all 18 wide panes, the 22-column
Codex pane 35 lines -> 2 with the same non-space text; both 10-column Claude panes now read claude-transcript, and the
main checkout pane's newest reply matched Orca's own `agent read` of that pane. Tests: tests/coding-chat-wrap.test.mjs
(13; one invented turn at 80 and at 22-40 columns gives the same text); full suite 1,636 tests, 1,634 pass, 0 fail, 2
skipped. App unchanged (no tsc/build needed). This worktree has an app/node_modules junction to the main checkout's
(unlink it before the worktree is removed). NOT done: his G2 and watch check in chat view; Codex panes have no Orca
session ID, so a Codex pane without a verified transcript still reads its screen (rejoined); a letters-only word cut at a
10-column pane keeps a space ('transcri pt'); choice menus and progress still parse the narrow screen rows; Codex's
'▸ Worked for …' divider row shows inside reply text at every width (existing, not changed). docs/session-reader.md
'Orca chat view: narrow panes and hard wraps'.

2026-12-11 UTC worker markets-chart-axes (Cursor Grok 4.7; merged c228a37, beta 1.0.258): Eugene, "All of the stock charts,
security charts need X and Y axes with labels." Every chart the app draws for a security now has a Y axis and an X
axis on the glasses (576×288) and the phone. Charts: the intraday line (app/src/markets-intraday.ts, drawn in
app/src/markets-company-glasses.ts and app/src/phone-company.ts) and the company EPS, GAAP EBIT, revenue-segment and
EBIT-segment charts (the same two drawers). Shared tick maths in app/src/markets-chart-axes.ts. Y labels are three to
five round steps covering the data, in the unit the page already names (the currency once on the glasses intraday
title when the row has room). X labels are clock times for the intraday chart, in the same device zone as the page's
other times (open, two or three times between, last bar), and the period under each bar, shortened when the names
would overlap. The previous-close dash, the last-point mark, hollow estimates, the LTM checker and the value on each
bar stay. No new provider call. Quote pages and the HUD Markets entry draw no chart. `npx --prefix app tsc -p app
--noEmit` passed. `npm --prefix app run build` passed. `node --test --test-concurrency=8 tests/*.test.mjs`: 1,628
tests, 1,626 pass, 0 fail, 2 skipped. Previews, Demo data only, in .local/markets-chart-axes/ (not tracked):
glasses-fbkm-terminus-eps.png, glasses-fbkm-terminus-ebit.png, glasses-fbkm-terminus-revenue.png,
glasses-fbkm-terminus-seg-ebit.png, glasses-fbkm-terminus-intraday.png, glasses-fbkm-ttyp0-eps.png,
glasses-fbkm-ttyp0-intraday.png, glasses-rlcd-terminus-eps.png, glasses-rlcd-terminus-ebit.png,
glasses-rlcd-terminus-revenue.png, glasses-rlcd-terminus-seg-ebit.png, glasses-rlcd-terminus-intraday.png,
glasses-demo500-terminus-intraday.png, and the same charts on the phone in both themes
(phone-fbkm-intraday/eps/ebit/revenue/seg-ebit and phone-rlcd- the same five, each dark and light, plus
phone-demo500-intraday-dark.png and phone-demo500-intraday-light.png). NOT done: no beta, no push, no merge, no
bridge restart, no live provider check. Bridge speech and Coding text wrapping were left alone.

2026-12-11 UTC beta 1.0.255 (bridge 1.0.255, app unchanged): coordinator merged worker watch-say-errors (Antigravity;
0182571; merge 95ec785). Eugene: "I also had a cannot connect to bridge 500 problem using HUD from my Garmin watch".
Bridge log of the run 2026-12-10 21:56 UTC - 2026-12-11 01:10 UTC: /api/watch/transcribe 200 then
/api/watch/coding/say 500 twice, reason not logged; the watch app words any non-200 as a connection failure. Now:
409 terminal-closed, 409 read-only, 502 send-uncertain (never auto-resend), 503 orca-unavailable, other 500s logged
with a filtered reason line (docs/watch-api.md 'Error codes'). orca() errors carry Orca's own JSON message or a short
code, never execFile's argv (which held the dictated text on terminal send). Review: no caller relied on the raw
execFile error fields. The cause of the two 500s is still unknown (no reason was logged then); the next failure will
name it. NOT done: the watch app's wording (private watch repo). Bridge restart: in this release's commit.

2026-12-11 UTC beta 1.0.254 (bridge 1.0.254): coordinator merged worker voice-path (Codex; 3243496; merge 932724f).
Eugene: "how come I can't send messages from the messaging module". Cause (coordinator, read-only): GET
/api/capabilities answered voice: false since the Claude Eyes install of 2026-12-09 (~18:20 UTC) put a whisper-cli
.cmd shim on PATH; bridge/platform.mjs took the PATH whisper-cli first and looked for whisper-server beside it (none),
so every bridge start since had voice off and a ring hold in a Messaging chat did nothing (AI Chat the same; Coding
tried to record). The phone's typed reply box kept working. Fix: the bundled server under .local/voice/bin is found
independently of a PATH CLI shim (docs/voice-input.md has the order); startup and doctor name a missing server or
model; a hold with voice off shows 'Voice is off on your PC' for 4 s (nine languages). Read-only check on the main
checkout after the merge: the bundled server and CLI resolve, voiceAvailable true. Bridge restart and the live
capabilities check: in this release's commit. Same day, worker watch-say-errors (Antigravity, running): HUD Watch
POST /api/watch/coding/say answered 500 internal twice (2026-12-10 21:56 UTC - 2026-12-11 01:10 UTC) with the reason
unlogged; that worker logs the reason and adds explicit codes.

2026-12-11 UTC worker voice-path (Codex; merged 932724f, beta 1.0.254). Whisper server discovery honors existing environment overrides,
then checks the bundle and PATH, with Homebrew lookup on macOS. The CLI stays paired when available and Windows filters
shell shims from the binaries it can run. A read-only resolution against the main checkout selected both existing
bundled executables even with a `.cmd` shim on PATH. Startup and doctor name the missing server or model. Doctor
reported both missing paths in the worker checkout, which has no local voice bundle.
Messaging, Coding and AI Chat show a localized four-second status on ring and phone preview holds when voice is off.
The UI regression test verifies both gestures, no microphone start, and keyboard reply in Messaging. TypeScript and the
app build passed. The full suite ran 1,617 tests (1,615 passed, 0 failed, 2 skipped). The Eyes install, PATH and bridge
local config were left alone. No beta, merge, push, bridge restart
or live dictation check was performed in the worker.

2026-12-11 UTC worker watch-say-errors (Antigravity; merged 95ec785, beta 1.0.255): HUD Watch bridge API now maps known Coding write/read
refusals and transport failures to explicit HTTP status + error codes and logs a filtered reason line for every watch
answer >= 500 (bridge, docs and tests only; no app change, no `bridge/platform.mjs` or `bridge/whisper.mjs` edit).
Typed error codes attached at their sources without altering the error message text returned on the glasses `/api/say`,
`/api/reply` and `/api/choice` routes: `bridge/orca.mjs` (`terminal-closed` for disconnected/orphaned terminals in
`requireLiveTerminal`; `read-only` for `CHAT_READ_ONLY` in `sendToThread`/`choose` and Hermes terminal-not-gateway in
`requireLiveTerminal`; `orca-unavailable` for `orca()` CLI/JSON failures, also keeping `execFile` argv/`--text` out of
thrown error messages), `bridge/local-agents.mjs` (`read-only` for read-only and in-flight refusals; `send-uncertain`
when resume fails), `bridge/hermes.mjs` (`send-uncertain` on delivery-uncertain/unaccepted sends and answers), and
`bridge/server.mjs` (`orca-unavailable` on fresh `listThreads` failure). `bridge/watch.mjs` maps `terminal-closed` and
`read-only` -> `409`, `send-uncertain` -> `502`, `orca-unavailable` -> `503` (keeping `409 menu-open`, `409 menu-changed`,
`400 unknown-choice`, `404 session-not-found`, `WatchError` and `BeeperError` unchanged), and for every watch answer
>= 500 logs one extra line `[watch] <route> <status> error=<code> reason=<filtered message>` cut to 200 characters
through the same character filter as `POST /api/diag/page`, never logging `input.text`, chat text or tokens.
`docs/watch-api.md` updated with the additive v1 error table (suggested watch wording and retry policy, including never
auto-resending on `502 send-uncertain`) and >= 500 log line format. Checks: `node --test --test-concurrency=8
tests/*.test.mjs` ran 1,618 tests (1,616 pass, 0 fail, 2 skipped), including 6 new tests in
`tests/watch-say-errors.test.mjs` covering every mapping across `coding/say`, `coding/reply`, `coding/choice`,
`coding/thread`, `chat/send`, `chat/read`, real `orca.mjs`/`local-agents.mjs`/`hermes.mjs` error sources, glasses
`/api/say` compatibility, and log filtering/privacy. NOT done: the watch app's own wording lives in the separate private
watch repo and is NOT changed; no live sends to any real terminal or chat; no `bridge/config.local.json` edit, no
version bump, no beta upload, no bridge restart, no push, no merge.

2026-12-11 UTC beta 1.0.253 (bridge 1.0.253): coordinator merged worker markets-yahoo (Codex; f5b921c, 46239f0;
merge 6f58078) and worker markets-fmp (Antigravity; 2176ee1, 7d76a6e, be30d06). FMP: a phone source with the user's own
key (Eugene chose it after the provider comparison in docs/markets-phone.md); review fixed one thing before merge: a
429 with no message counted as the daily limit and would have locked Markets until 20:00 UTC (7d76a6e: per-minute).
The key travels in the apikey query parameter (FMP's header form fails its CORS preflight); never logged or stored in
a URL. A cold company page takes 7-9 calls, a same-day Refresh 1-2. Yahoo: Eugene chose a personal-only source (Yahoo's
terms forbid automated access even on demand): off by default, offered only by a bridge whose own local setting turns
it on; README, store, site and (this release) docs/markets.md carry no instructions; the steps are in the private
notes. Settings changes are now serialised as one read-modify-write at the route. Privacy: store/privacy-and-terms.md
and site/privacy.html name the Markets sources (Bloomberg on the PC; Twelve Data and FMP get the key and the tickers
viewed) and are published with this push (Eugene's OK, 2026-12-11). Main with Yahoo: 1,601 tests, 1,599 pass, 0 fail.
Bridge restart, Yahoo enabled on Eugene's bridge and the live check: in this release's commit.

2026-12-11 UTC worker markets-fmp (Antigravity; merged, beta 1.0.253): HUD Desk Markets Financial Modeling Prep (`fmp`, source
label `FMP`) phone-side data source with the user's own API key (app, docs, tests, store and site privacy text only; no
bridge change, no `app/app.json` edit or version bump), merged with `main` (6f58078, `markets-yahoo`). CORS preflight
probe (2026-12-10 UTC, `Origin: https://example.org` against `https://financialmodelingprep.com/stable/{quote,batch-quote,profile,income-statement}`):
`OPTIONS` with `Access-Control-Request-Headers: apikey` (and `Authorization`, `X-API-Key`) returned HTTP 401 (`ok: false`,
even though `Access-Control-Allow-Headers` lists `apikey`), so WebViews reject header preflights; simple `GET` with
`apikey` query parameter triggers no preflight and returns `Access-Control-Allow-Origin: *`. Key is sent in the `apikey`
query param with `redirect: 'error'`, `credentials: 'omit'`, `cache: 'no-store'`, and never enters logs, Diagnostics,
error strings, DOM text, or stored URLs. Changes:
(1) `app/src/markets-fmp.ts`: `/stable/batch-quote` (falling back to `/stable/quote` on HTTP 402 for Free plans),
`/stable/profile` (cached 24 h to fill missing quote currency), `/stable/income-statement` (5 annual years + 4 quarters
summed for LTM), `/stable/balance-sheet-statement` (quarter with annual fallback for net debt / EV),
`/stable/analyst-estimates` (annual FY1..FY5 EPS, P/E, analyst counts, revenue, EBIT, EBITDA), `/stable/earnings`
(8 quarterly EPS actual vs estimate + surprise, next earnings date), `/stable/revenue-product-segmentation` (annual
revenue segments; segment EBIT omitted with no placeholder because FMP does not offer it),
`/stable/price-target-consensus` and `/stable/grades-consensus` (detail only), and `/stable/historical-chart/5min`
(exchange-timezone latest session, previous close, 120-point thinning). Reporting currency labelled as FMP gives it
without conversion (price-derived ratios omitted if quote and reporting currencies differ). Indices (`^GSPC`, `^IXIC`,
`^DJI`) open quote + intraday only. Single exported `FMP_SIGNUP_URL` constant for the 'Get a free key' link.
(2) Plan limits & call tracking: HTTP 402/403 plan refusals show `Not in your FMP plan` on that watchlist row or
company overview/detail section while the rest of the page renders. Daily 429 (FMP's `'Limit Reach'` or daily wording)
uses FMP's documented 3 PM EST (`20:00 UTC`) reset (or later `Retry-After`) in the same glasses row 0 / row / phone
banner style as Twelve Data; bare or generic 429s (without daily or `'Limit Reach'` wording) stay per-minute limits
using `Retry-After` else 1 minute (`retry in N s` <= 90 s then `N min`). UTC-day call counter (`FMP calls today: N
(this phone)`) persisted across reloads.
(3) Attribution (`Source: FMP`, data/quote time, `delay depends on your FMP plan`), glasses picture licence line
(`share.ts`), per-source watchlists and keys alongside Bloomberg, opt-in Yahoo (bridge) and Twelve Data
(`markets-desk.ts`, `phone-markets.ts`, `main.ts`), 20 new strings across all nine languages (`app/src/i18n/*.ts`).
(4) Docs and privacy: `docs/markets.md`, `docs/markets-phone.md`, `README.md`, `store/features.md`,
`store/privacy-and-terms.md`, and regenerated `site/privacy.html` (Yahoo kept out of README/store/site).
Checks: `npx --prefix app tsc -p app --noEmit` passed; `npm --prefix app run build` passed; `node --test
--test-concurrency=8 tests/*.test.mjs` ran 1,612 tests (1,610 pass, 0 fail, 2 skipped), including 10 synthetic FMP
tests in `tests/markets-fmp.test.mjs`, 1 end-to-end FMP glasses test in `tests/ui.test.mjs`, and both FMP and Yahoo
assertions in `tests/sharing.test.mjs` and `tests/markets-app.test.mjs`. Simulator previews with synthetic FMP fixtures
and Settings source picker (with and without Yahoo advertised) captured in `.local/markets-fmp/`
(`01-phone-settings-fmp.png` .. `08-picker-with-yahoo.png`); named Orca tabs closed after.
NOT done: no live FMP API calls with a key (no key here), no physical G2/phone check, no `app/app.json` bump or
whitelist change, no beta upload, no bridge change/restart, no push.

2026-12-11 UTC worker markets-yahoo (Codex; merged 6f58078, beta 1.0.253), personal-only follow-up: Yahoo is off by default.
The bridge registers and advertises it only when a local setting on that bridge turns it on (steps in the
coordinator's private notes, not in the repo). Disabled Yahoo requests answer `404 not-supported`. The phone hides the option and notice
when its bridge omits Yahoo. Disabling Yahoo leaves its saved watchlist on the PC for a later opt-in. README and
self-hosting references were removed. The local opt-in was later removed from the public docs (beta 1.0.253 entry).
The 51 focused tests, full suite (1,601 tests, 1,599 pass, 0 fail, 2 skipped), TypeScript and app build pass.
The real bridge config and process, versions, beta and public listing were left to the coordinator.

2026-12-11 UTC worker markets-yahoo (Codex; merged 6f58078, beta 1.0.253): added Yahoo Finance as an opt-in source through the PC
bridge. The app keeps a Yahoo watchlist and shows the unofficial endpoint notice in Settings, localized attribution
and exchange delay, and a Yahoo terms line when sharing a glasses picture. Yahoo is advertised without Python or
a Yahoo request. A cold company page takes a quote, summary and fundamentals call, plus an independent call for its
chart. First authenticated use adds a cookie and crumb request. The bridge retries authentication once, keeps all
credentials in memory and uses the existing route caches. Live provider check by shape: Yahoo rate-limited the
crumb, so authenticated quotes and fundamentals were verified with synthetic responses. Live charts for AAPL,
0700.HK, ^GSPC, ^HSI and EURUSD=X returned all chart fields, including the previous close and a session date in
YYYY-MM-DD format. A separate live AAPL fundamentals request returned operating-income records and metadata-only
revenue and diluted EPS series. See docs/markets.md for endpoint and shape details. Bridge and app evidence:
`node --test --test-concurrency=8 tests/*.test.mjs` 1,600 tests (1,598 pass, 0 fail, 2 skipped), app tsc and build
pass. The 77 focused Markets, phone-style and sharing checks pass, including the 360 px selector model and
glasses row widths across nine languages. No version edits, beta upload, bridge restart, push or public listing edits. An authenticated Yahoo live check
and a physical phone/glasses check remain open.

2026-12-10 UTC beta 1.0.252 (app only; bridge 1.0.250): coordinator merged worker markets-marks (Codex; e905648,
merge dff1df2). Eugene asked why the watchlist showed '+' and '-' when the other modules use '/', '-' and the moving
dots; he chose the house marks over direction marks ('^' 'v' '='). Review: app/src/markets-read.ts decides the mark
(reading -> dots, no usable price -> '?', no seen price or a move under the threshold -> '-', a move at or past it ->
'/'); seen prices per provider and symbol (markets-seen-prices, at most 300, oldest out); the baseline and the removal
of dropped tickers run only on the whole-watchlist read, so a one-ticker read cannot forget the others; opening a
ticker (glasses, or a phone tap) records its price. Coordinator looked at the settled Demo capture ('/' on the ticker
that moved past 1%, '?' on the unknown ticker, '-' on the rest). On the merge: app tsc passes; `node --test
--test-concurrency=8 tests/*.test.mjs` 1,589 tests, 1,587 pass, 0 fail, 2 skipped. Same day: research on phone data
sources beyond Twelve Data (data points, popularity, affiliate programmes) for Eugene; the providers FMP, Finnhub,
Alpha Vantage, Polygon/Massive and Twelve Data answer a browser origin with CORS '*', EODHD, Tiingo and Yahoo send none
(coordinator probe, error responses without a key). Tests and upload: in this release's commit.

2026-12-10 UTC worker markets-marks (Codex; merged, beta 1.0.252): HUD Desk watchlists on the glasses and phone use moving
dots while reading, `?` for unavailable, failed or limited quotes, `/` for a move at or above the threshold since
opening the ticker, and `-` for the first usable price or a smaller move. The day's signed change stays on the right.
Opening a ticker on either surface records its displayed quote or company valuation price. Phone storage keeps 300
provider/symbol prices, oldest first, and drops the entry for a removed ticker. Settings > Markets offers 0.5%, 1%
(default), 2% and 5%, with a mark legend in nine languages. Checked all nine at 360 px and captured the native
simulator's moving and settled rows with invented Demo quotes in `.local/markets-marks/`. Both Orca preview tabs
were closed. `node --test --test-concurrency=8 tests/*.test.mjs` ran 1,589 tests, with 1,587 passed, 0 failed and
2 skipped. App tsc and build passed. App/docs/tests only. Version, beta, bridge restart, merge and push left to the
coordinator.

2026-12-10 UTC beta 1.0.251 (app only; bridge 1.0.250): coordinator merged worker markets-twelve-credits
(Antigravity, the first Antigravity worker; 3e9b36b, merge 2e8ec1d) for Eugene's 1.0.248 report ('? no price' on every
Twelve Data row; "maybe there should be an indicator if the user used it up"). Review: a daily 429 sets dailyReset
(next 00:00 UTC, Twelve Data Basic) and rows, row 0 and the phone banner name the reset time; per-minute waits read
seconds up to 90, then minutes; the phone counts its own credits per UTC day (persisted with the rate record);
/api_usage is never called (1 credit a call, per Twelve Data's support page the worker cites). Causes of 1.0.248's rows
found by the worker: a provider switch drew the watchlist without reading it (now refreshMarkets), error rows were
cached for 60 s so Refresh did not retry (no longer cached), and minor-unit currencies such as GBp failed the
3-capital-letter check. On the merge: app tsc passes; `node --test --test-concurrency=8 tests/*.test.mjs` 1,584
tests, 1,582 pass, 0 fail, 2 skipped. Not checked live (no Twelve Data key here). Tests and upload: in this release's
commit.

2026-12-10 UTC beta 1.0.250 (bridge 1.0.250): coordinator merged worker markets-intraday-bridge (Cursor; 8cf8992,
merge c1b5414): Bloomberg IntradayBarRequest (TRADE, then BID / BEST_BID), GET /api/markets/intraday, providers[]
intraday: true. Review: read-only; the route keeps only the contract keys (symbol, source, asOf, delayNote, currency,
session, live, intervalMin, points, previousClose, open, high, low, last); previous close is PX_YEST_CLOSE only for
today's session, else the prior session's last bar; session date in the exchange's zone (MIC map, else
TIME_ZONE_NUM). On the merge: app tsc passes; `node --test --test-concurrency=8 tests/*.test.mjs` 1,578 tests, 1,576
pass, 0 fail, 2 skipped. Eugene's check of 1.0.249 the same day: Twelve Data prices and the AAPL intraday chart work
(after he updated from 1.0.248, whose watchlist read 'no price' on every row); the Bloomberg SPX page had no chart (the
bridge route was not live yet; this release). Worker markets-twelve-credits (Antigravity, the first Antigravity
worker) started for a Twelve Data credit indicator. Uploaded to the beta channel (evenhub ls: 1.0.250 beta). Bridge
restarted (npm run bridge:restart, health 200 after 2.1 s); /api/capabilities bridgeVersion 1.0.250, Bloomberg
intraday: true. Live route check through the private host (shapes only, about 21:55 UTC): SPX Index 82 points,
NDX Index 87 (live), HSI Index 71, NVDA US Equity 80; every answer had a session date, previousClose, open, high,
low, last and currency, not stale, 1.3-2.3 s.

2026-12-10 UTC worker markets-twelve-credits (Antigravity; merged, beta 1.0.251): HUD Desk Markets Twelve Data daily-credit
indicator, UTC-day credit counter, and 1.0.248 'no price' investigation/fixes (app, docs, tests only; no bridge
change). Daily reset rule checked against Twelve Data's official docs (`support.twelvedata.com/en/articles/5615854-credits`
and `twelvedata.com/docs/advanced`): the free Basic plan's 800-credit daily cap resets at 00:00 UTC (`00:00:00`); paid
plans have no daily cap. `/api_usage` checked (`support.twelvedata.com/en/articles/5713553-control-over-api-usage` and
`twelvedata.com/docs/advanced`): costs 1 API credit per request, so HUD Desk never calls it. Changes:
(1) Daily limit reached (`app/src/markets-twelve-data.ts`, `app/src/markets-contract.ts`, `app/src/markets-desk.ts`,
`app/src/markets.ts`, `app/src/phone-markets.ts`): `providerError` now matches Twelve Data's *"for the current day"*
429 wording (in addition to daily/per day/today), persists `dailyReset` (next 00:00 UTC or later `Retry-After`) in the
rate store, sets `dailyLimitReset` on affected rows and the envelope, and throws `twelve-daily:<iso>` on intraday.
Glasses row 0 (`marketsHead`) reads `Daily limit, resets HH:MM` in the phone's time zone (fits `MENU_COUNT`, 270 px,
including `2/2` in all nine languages), each affected glasses row reads `<SYM> · Today's credits used up, resets HH:MM`
(keeping any cached price), detail/intraday errors read `Twelve Data: today's credits used up, resets HH:MM`, and the
phone Markets card shows that full line once at the top of the watchlist rather than on every row. Per-minute limits
keep `retry in N s` up to 90 s and switch to `retry in N min` above 90 s.
(2) Credits used today: `createTwelveDataReader` counts this phone's reserved Twelve Data credits per UTC day (1 per
symbol in `/quote`, 1 per `/time_series`; persisted in rate storage, loaded in `deskMarkets.init()`, reset at 00:00
UTC) and the phone Markets card (Markets page and Settings > Markets) shows `Twelve Data credits today: N (this phone)`.
(3) 1.0.248 'no price' rows: ruled out a single bad symbol in a batched `/quote` corrupting valid rows (errors are
isolated per symbol). Found and fixed three causes: (a) `marketsChanged` in `app/src/main.ts` populated bare
`{ symbol }` placeholders without fetching when switching data source and `marketColumns` rendered any unread row
without `last` as `no price` (now switching provider refreshes quotes, and unread placeholder rows without `error` or
`asOf` leave the right column blank until read); (b) `createTwelveDataReader` cached error rows including `'no price'`
in `cache` with `asOf` for 60 s so Refresh did not retry them for a minute (error rows now go to `failed` only);
(c) `normalizeTwelveDataQuote` rejected mixed-case minor-unit 3-letter currency codes such as `GBp` (widened to
`/^[A-Za-z]{3}$/`).
(4) Added five keys across all nine languages (`app/src/i18n/*.ts`) and updated `docs/markets.md`.
Checks: `npx --prefix app tsc -p app --noEmit` passed; `npm --prefix app run build` passed; `node --test
--test-concurrency=8 tests/*.test.mjs` ran 1,578 tests (1,576 pass, 0 fail, 2 skipped), including new synthetic tests
in `tests/markets-twelve-data.test.mjs`, `tests/markets-app.test.mjs` and `tests/ui.test.mjs`.
NOT done: no live Twelve Data key test, no physical G2/phone check, no `app/app.json` bump, no beta upload, no bridge
restart, no merge or push (coordinator).

2026-12-10 UTC beta 1.0.249 (app only; bridge 1.0.245): coordinator merged worker preview-gestures (Claude;
c4c1a20, merge a625ca6) on top of worker markets-manual-refresh's intraday app follow-up (Codex; 80dd83e, merge
df2f0a5fdd). Review of preview-gestures: the gesture recogniser (app/src/preview-gestures.ts) only classifies; every
gesture goes down the ring's path (main.ts previewGesture -> glassEvent -> onEvent); a hold opens showActionMenu except
where a hold talks; double-tap does nothing where the ring's double-click would close the app; a row tap writes the
cursor first, then clicks. On the merge: app tsc passes; `node --test --test-concurrency=8 tests/*.test.mjs` 1,572
tests, 1,570 pass, 0 fail, 2 skipped. Released without waiting for worker markets-intraday-bridge (Cursor, still
running): until its bridge route is advertised, a Bloomberg ticker page shows 'Intraday unavailable: ...' in place of
the chart; Twelve Data and Demo draw it. Open: Eugene's phone and G2 check (gestures; picture pages, SPX overflow).
Tests and upload: in this release's commit.

2026-12-10 UTC worker markets-manual-refresh (Codex; intraday app follow-up merged, beta 1.0.249): all HUD Desk
ticker pages now use four 288x144 tiles, even with the Native menu font. Quote pages wrap inside their own
picture pagination. The intraday chart opens on page 1 for quote tickers and page 2 after a company's
overview, with the latest session and a dashed previous-close line when available. The phone shows the
same chart. Bloomberg uses the advertised intraday bridge route. Twelve Data serializes each one-credit
time-series request in the rolling budget shared with quote requests. Demo uses invented bars. Synthetic
fixtures cover the prior session, time and baseline, the 120-point limit, route advertisement, layout,
the phone SVG and both page orders. Previews in `.local/markets-intraday-preview/` show invented SPX and
Fabrikam data with Native selected and with UW ttyp0, plus the phone panel.
The app build and TypeScript check passed. npm test ran 1,556 tests with 1,553 passing, 2 skipped and
one temporary-file EPERM in the macOS setup test. That test passed in isolation. The full concurrency-8
rerun had 1,554 pass, 2 skip and 0 fail. Release and live Bloomberg or physical G2 checks remain with
the coordinator.

2026-12-10 UTC worker preview-gestures (Claude; merged, beta 1.0.249, app only): the phone's 'On your glasses' preview
controls the glasses in every module, as the ring does (Eugene: "if I tap and hold it should bring up the context menu if
I double tap, it should also go back ... the glasses is mainly for viewing"). app/src/preview-gestures.ts recognises the
gesture on #glasses-canvas; main.ts previewGesture sends it down the ring's path (glassEvent -> onEvent). Tap = CLICK,
sent 280 ms after the lift unless a second tap starts within 280 ms and 40 px (then one DOUBLE_CLICK, no CLICK); hold =
still 10 px for 400 ms (as hold Space); swipe = 40 px, or a 24 px fling at 0.6 px/ms, on the larger axis. Up/down =
SCROLL_TOP/SCROLL_BOTTOM; left/right = whole pages as since 1.0.170 (the open module strip moves instead). A tap on a
list row moves the cursor there, then clicks (aligned native text: row 0 28 px, then 27 px rows from y 28; compact menu
and native pickers 27 px from y 0/4, Extra dimming's two columns; pixel fonts fineListLayout rows, Terminus 12 px from
y 12; firmware lists 27 px from y 40, sent as the firmware's list click); a heading does nothing; off the rows a plain
CLICK. Hold (accepted by the coordinator): an app cannot open the firmware's long-press popup, so the phone opens the
screen's long-press actions as a list (showActionMenu, the Ctrl+, list); a page where a hold talks (Coding, Messaging,
AI Chat conversations) and a screen without actions (the Email label search) get the ring's LONG_PRESS, then
LONG_PRESS_RELEASE on the lift. Double-tap on a screen without a way back (a module list) does nothing (the ring's
double-click would close the app). Feedback: a ripple, a held ring, a row flash, the swipe arrow. #glasses-canvas has
touch-action none (no scroll, zoom, selection or long-press menu on it); the page scrolls elsewhere; the Settings sample
keeps the page-turn swipe. Hint 'Tap, double-tap, hold or swipe here to control your glasses' (glassesControlHint, nine
languages, two lines at most at 360 and 412 px). Checks: app tsc passes; `node --test --test-concurrency=8
tests/*.test.mjs` 1,568 tests, 1,566 pass, 2 skipped, 0 fail (new: tests/preview-gestures.test.mjs 9 tests; 6 new
'phone preview' tests in tests/ui.test.mjs; one in tests/phone-style.test.mjs; the old preview list-swipe test changed to
the new behaviour: a tap and a vertical drag now act); app build passes. Simulator (official, demo data, 360 x 760 CSS px,
CDP touch events; scripts/check-preview-gestures-simulator.mjs; Vite and simulator in named Orca tabs): every step passed
(swipe down x2 and up move the cursor, a tap on row 4 opens that session, double-tap returns, hold opens the action list,
double-tap leaves it, a tap on row 0 opens the strip, a left swipe moves along it, double-tap closes it, a left swipe on
the one-page list turns nothing, the page never scrolled). The canvas is drawn 320 x 160 CSS px there, so a native row is
about 15 CSS px tall and a Terminus row about 7. Pictures in .local/preview-gestures/ of the worktree (untracked).
NOT done: Eugene's phone and G2 check (TODOS.md); a tap on a module's name in the open strip (row 0 picks the bracketed
one, as a click does); site/index.html; version bump, beta, push (coordinator).

2026-12-10 UTC beta 1.0.248 (app only; bridge 1.0.245): coordinator merged the markets-manual-refresh follow-up
(Codex; commit 56c1da6) for Eugene's G2 check of 1.0.246/1.0.247: a ticker click 'only sometimes' opened the company
view, else the old native-text detail page. Cause found by the worker: the old code skipped the company request when
the capability metadata was missing and fell through to the quote page on any company error; now a company ticker
always opens its layout (loading page, errors in place) and only providers without company support show the quote
page. Also: long-press Refresh / font / extra dimming / background on both ticker views, highlighted ticker row, all
seven pages of a large-cap synthetic fixture fit every font setting in nine languages, 'Swipe for charts, Pg 4-7' on
the glasses and a Charts jump on the phone (Eugene: 'what charts?'). Coordinator looked at the previews (pixel font and
native text, page 1). Started the same day: worker markets-intraday-bridge (Cursor) for the intraday line chart, and
the app side goes to the Markets worker next (Eugene: every security page in the picture style, no native text; a line
chart of today's or the last session). After the release edits: app tsc passes; `node --test --test-concurrency=8`
1,552 tests, 1,550 pass, 2 skipped, 0 fail. beta:update: 1.0.248 on channel beta; 1.0.233 still In Review.
Prototype build restored; no bridge restart (bridge unchanged). NOT done: his G2 check of 1.0.248.

2026-12-10 UTC worker markets-manual-refresh (Codex; ticker follow-up merged, beta 1.0.248): both ticker screens
have a fixed highlighted header and the existing font, extra dimming and background choices. Changing one
returns to the same ticker and page. The early company pages show the chart page range and the phone has a
Charts jump. Company pages use a fixed 576x288 image even in Native mode. The earlier quote fallback used
an SDK-scrollable native body. The earlier company renderer also stopped at the first rejected tile, and
its generic rebuild reset the page offset. The worker reproduced the transfer case with a simulated slow
and rejected tile, then checked retry and paging through all four charts. The initial chart feedback was
about finding the pages. The intermittent detail page could come from a missing company capability flag
or the automatic fallback after any company read error. The company layout now opens while its read runs
and shows real errors with Price and consensus available. An absent route still opens detail. Tests cover a
missing flag, a pending read, an error and explicit recovery. Physical G2 transfer timing and the reported
small scroll remain open.
The invented large-cap fixture fits all 18 picker settings in all nine languages. Native uses Terminus by
default, with two source footer lines for the fixture. The preview contact sheets and the per-font fit and
timing results are in the worktree's ignored `.local/markets-ticker-pages/` directory. In the preview run,
the median renderer time for the four chart pages was 22–32 ms per page with test jobs also running.
Final npm test passed 1,550 of 1,552 with 2 skipped and 0 failures. The app build and TypeScript check passed.
Merge, release and physical-device checks remain with the coordinator.

2026-12-10 UTC worker markets-intraday-bridge (Cursor; merged, beta 1.0.250): the bridge
side of the Markets intraday line. `GET /api/markets/intraday` (pairing token and private-host gate) returns today's
session, or the last one when today's has not started, from one read-only IntradayBarRequest on `//blp/refdata`
(TRADE, then BID, then BEST_BID if TRADE has no bars; interval 5; `gapFillInitialBar` false; times UTC; 96-hour
window; the worker rejects more than five days or an interval outside 1-60). The view keeps the latest bar's
exchange date, at most 120 points. `live` is that date equal to today in the exchange zone and the latest bar at
most 30 minutes old. `previousClose` is `PX_YEST_CLOSE` when the session is today, otherwise the prior session's
last bar. Currency is the quote's `CRNCY`, minor units left as Bloomberg spells them. Cache 60 seconds while live,
15 minutes when not, one request in flight, stale for 30 minutes. Bloomberg's capabilities entry sets `intraday: true`.
Zone: `ID_MIC_PRIM_EXCH` mapped to an IANA name, else `TIME_ZONE_NUM` (FLDS: "Time Zone Number"; a number from -12
to 14 is hours from UTC), else the UTC date.

Live check `node scripts/markets-fields.mjs --intraday` (counts and shapes only, no prices): field info PX_YEST_CLOSE
Double "Yesterday Close Price", TIME_ZONE_NUM Double "Time Zone Number", ID_MIC_PRIM_EXCH String "Primary Exchange
MIC". SPX Index bars=82 points=82 session=9999-99-99 live=yes event=TRADE tried=TRADE zone=utc previous=PX_YEST_CLOSE
(tz empty, mic empty). IBM US Equity bars=81 points=81 live=yes event=TRADE zone=mic previous=PX_YEST_CLOSE (tz a
number in range, mic mapped, offset date matches the MIC date). 700 HK Equity bars=70 points=70 live=no event=TRADE
zone=mic previous=prior-session (offset date matches): the read was before the Hong Kong open, so the latest bar's
exchange date was not today. EURUSD Curncy bars=260 points=120 live=yes event=TRADE zone=utc previous=PX_YEST_CLOSE
(tz empty, mic empty). CL1 Comdty bars=198 points=120 live=yes event=TRADE zone=mic previous=PX_YEST_CLOSE (offset
date matches). TRADE answered all five. BID and BEST_BID were not used.

`node --test --test-concurrency=8 tests/*.test.mjs`: 1,553 tests, 1,551 pass, 2 skipped, 0 fail. App `tsc --noEmit`
passes. `npm --prefix app run build` passes. NOT done: no `app/` edit (the Markets app worker draws the chart and
adds the type), no version bump, no beta upload, no bridge restart, no push. The coordinator merges and releases.

2026-12-10 UTC beta 1.0.247 (app only; bridge 1.0.245): coordinator merged worker markets-manual-refresh (Codex;
commit 0c838db; Eugene: "can't we just only fetch when you hit refresh instead of polling every 15 seconds?"). Review:
every Markets timer is gone (watchlist 15 s / away 60 s / retry 30 s / detail and company 60 s in app/src/main.ts;
none in phone-markets.ts, markets-desk.ts, phone-company.ts). Reads: Markets opened, a ticker opened (glasses click or
phone tap), and refresh (phone button, glasses menu, click on a ticker page). The same worker continues on Eugene's
company-page points (follow-up, not in this beta). Eugene's G2 check the same day: module strip (1.0.243) works,
icon-only bar (1.0.245) works, NVDA company page (1.0.246) works with live Bloomberg data, a little overflow on the
overview, charts not seen yet ('still waiting on the charts'); asked for the usual long-press font/dimming/background
menu and a highlighted top row on the ticker pages (sent to the worker). After the release edits: app tsc passes;
`node --test --test-concurrency=8` 1,547 tests, 1,545 pass, 2 skipped, 0 fail. beta:update: 1.0.247 on channel beta,
802,463 B; 1.0.233 still In Review. Prototype build restored; no bridge restart (bridge unchanged).

2026-12-10 UTC worker markets-manual-refresh (Codex; merged, beta 1.0.247): HUD Desk Markets reads on module and
ticker open and on Refresh. The phone and glasses share the opening read. Returning to the watchlist, paging
and searching use the displayed snapshot. Removed the 15 s watchlist poll, 60 s off-face poll, 30 s failure
retry and 60 s detail and company polls (including the company return from Price and consensus). Refresh
is available on both ticker views and uses the existing nine-language label. Failures keep available data
with the original timestamp and publish the reason. Twelve Data still enforces its rolling request budget.
Tests use invented responses and fake timers. Final npm test: 1,547 total, 1,545 passed, 2 skipped, 0 failed.
App build and TypeScript check passed. An earlier concurrency-8 run hit a Windows EPERM rename in the
self-host configuration test. That test passed alone and in the final npm test. Merge, beta and on-device
checks remain with the coordinator.

2026-12-10 UTC beta 1.0.246 (app only; bridge stays 1.0.245): coordinator reviewed and merged worker
markets-company-app (Claude; merge 228c7b8): Eugene's investor company view (fields from his workbooks' formulas)
on the glasses (up to seven pages as 288x144 tiles: overview with valuation and forward multiples, quarterly EPS,
fiscal years, EPS, GAAP EBIT, revenue and EBIT by segment) and the phone (SVG charts), Demo companies, phone tap opens
a ticker on the G2, the Twelve Data terms note, one source line per page, no company pages for Twelve Data (Eugene's
scope ruling). Merge fix: phone-bar-icons and this worker both declared marketsProviderId in app/src/main.ts; kept one
(the type-checked assignment). Merged tree: app tsc passes; `node --test --test-concurrency=8` 1,542 tests, 1,540
pass, 2 skipped, 0 fail. Live through the running bridge 1.0.245 (shapes and counts only, no values): NVDA US and
700 HK answer /api/markets/company with valuation, 7 forward rows (6 with EPS and P/E, 0 analyst counts), 8 quarters
(8 estimates, 7 adjusted actuals), 5 actual + 5 estimate years, LTM, revenue segments (NVDA 3 series, 700 HK 4),
EBIT segments NVDA only. After the release edits: the same suite 1,540 pass, 0 fail. beta:update: 1.0.246 on
channel beta, 802,137 B; 1.0.233 still In Review. Prototype build restored; no bridge restart (bridge unchanged).
NOT done: the glasses and phone drawn from a
live Bloomberg answer (only Demo renders exist); his G2 and phone check.

2026-12-10 UTC beta 1.0.245 (bridge 1.0.245): coordinator merged worker phone-bar-icons (Cursor) after one review
round (the selected icon was hidden under its pill; fixed: icon above the pill in the pill's ink, 11.19:1 dark,
5.42:1 light) and ships the Bloomberg company route merged earlier (worker markets-company-bridge, Codex; merge
1814ce8): GET /api/markets/company behind the token and the private-host gate, 15-minute fundamentals cache, price
from the quote cache. The app does not call it until worker markets-company-app lands. Eugene's choice for the bar
(2026-12-10): "do i need any text at all? why not just icons?". Merged tree after the release edits: app tsc passes;
`node --test --test-concurrency=8` 1,529 tests, 1,527 pass, 2 skipped, 0 fail. beta:update: 1.0.245 on channel beta,
786,274 B; 1.0.233 still In Review. Prototype build restored. bridge:restart: started via the task, health 200 after
1.6 s; /api/capabilities bridgeVersion 1.0.245, markets.providers bloomberg with company: true. NOT done: his phone
check of the bar.

2026-12-10 UTC worker phone-bar-icons follow-up (Cursor; NOT merged, no beta): the selected bar icon was hidden
under its pill. The pill is a positioned ::before, which paints after an in-flow SVG, so the green pill covered
the icon. The stroke was already --sel-ink, not the pill fill. The icon now stacks above the pill (z-index 1)
and the Settings dot above that (z-index 2). The colour stays --sel-ink: black #000 on #5fd38d in the dark
theme (11.19:1) and #0d6b3b on the 13% accent tint in light (5.42:1). Test: 'the selected bar icon uses the
pill ink, a different colour from the pill, at least 3:1 in both themes'. Rebased onto main b40052b (beta
1.0.244). npm test: 1,529 tests, 1,527 pass, 0 fail, 2 skipped, 167 s. The 12 Demo previews were rendered
again (.local/phone-bar-preview/, English and German, 320 / 360 / 412, Markets and Settings); the Markets
arrow and the Settings gear are black on the green pill. NOT done: no version bump, beta, bridge restart, push.

2026-12-10 UTC worker phone-bar-icons (Cursor; NOT merged, no beta, no bridge restart, no push): the phone's bottom
bar is icons only, so seven buttons fit a 320 px phone, and a glasses picture of Markets names the licence when
the source is Bloomberg or Twelve Data. Eugene, 2026-12-10: "do i need any text at all? why not just icons?".
renderBar draws the icon and sets aria-label and title to the translated name; no name is drawn. Settings keeps
its gear and its down / update aria-label states; the title stays the short name. The shown page's icon sits on
a filled pill (measured 40 by 32 px, 10 px clear of the bottom of a 760 px capture). Each button is a 44 px
target; barWidth(7) is 316 px. AI Chat's icon is a sparkle plus a small plus (a lone sparkle read as the chart
at bar size). The Markets chart's arrow is slightly larger. Coding, Email, Messaging, Reader and the Settings
gear are unchanged. --bar-h is 53 px. The four text sizes are unchanged.
A glasses picture of Markets shows shotMarketsLicence while the provider id is bloomberg or twelve-data (case
insensitive): "Market data on this picture is licensed to you; check your data provider's terms before you share
it." Nine languages. Demo shows no line. Coding, Email, Messaging and AI Chat keep shotPrivate. The provider id
comes from the quotes answer in main.ts (marketsProviderId); phone-markets.ts was not edited. The note is set
only after a quotes read succeeds, so a share before that list returns shows no Markets line.
Headless Chrome, Demo data only, dark, 320 / 360 / 412 px, English and German, Markets selected and Settings
selected: .local/phone-bar-preview/ (12 PNGs, gitignored). The demo offer has no AI Chat, so those bars show six
icons; the seven-button fit is the layout test. The preview stub (scripts/phone-preview-sdk.ts) now exports the
SDK names the phone page imports (DeviceConnectType, DeviceModel, DeviceStatus, the page validator) and toJson,
because the page otherwise failed to load.
npm test: 1,515 tests, 1,512 pass, 1 fail, 2 skipped, 250 s. The failure was tests/reader-news-bridge.test.mjs
"a teaser from the PC's Chrome hides the item" (expected true, got undefined) under the full suite. That file
alone, immediately after: 3 pass, 0 fail. Reader news and the bridge were not edited. A second full run was
stopped after it sat idle past the AI missing-model tests. npx --prefix app tsc -p app --noEmit: exit 0.
npm --prefix app run build: exit 0. NOT done: app/app.json, beta upload, bridge restart, push, store screenshot
regeneration, site/index.html (a site change needs his OK; the home sentence still says a bottom bar switches
modules). His phone check is open. Rebased onto main at b40052b (beta 1.0.244): marketsProviderId stays beside
the Twelve Data desk source.

2026-12-10 UTC worker markets-company-app (Claude; merged 228c7b8, beta 1.0.246): HUD Desk
Markets company view on the glasses and the phone, built against the shared contract and Demo data (the bridge route
of worker markets-company-bridge merged meanwhile; this branch is rebased on it). Glasses: a click on a company's row,
when the provider says company: true (Bloomberg, Demo data), opens up to seven pages drawn as pictures in the reader's
four 288x144 tiles (overview with valuation sum and forward multiples, quarterly EPS, fiscal years with A/E and LTM,
EPS, GAAP EBIT, revenue and EBIT by segment); swipe turns, click reads again, double-click back to the row, long-press
Refresh and Price and consensus (the detail page). Phone: a tap on a ticker opens it on the G2 (Markets first, cursor
on its row; Eugene's request relayed by the coordinator) and its sections under the row with SVG charts (segment hues
checked with the dataviz validator, no orange, no red); without company: true the quote only. Coordinator additions
done: Twelve Data detail page has one source line (the footer) and no 'Estimates require Bloomberg' line (Eugene's
scope ruling: no consensus screens without Bloomberg); Twelve Data terms note under the key field linked to
twelvedata.com/terms (one sentence; it wraps to 2-3 rows at 360 px, since one row holds about 43 characters there);
the forward table shows Analysts only when counts exist; a GAAP-basis quarter gets no worked-out surprise; a stale
company answer says 'old: <reason>'. Also fixed: at 360 px a Twelve Data row's quote time squeezed the ticker to one
character per line (the ticker now keeps 8 characters). Demo data: every invented equity has a company view
(Fabrikam Instruments grower; new Relecloud Launch Systems loss-maker in the default watchlist). Checks: npm test
1,538 tests, 1,536 pass, 0 fail, 2 skipped; app tsc clean; app build 90 modules, index JS 2,151.87 kB (645.53 kB gzip). New tests: tests/markets-company.test.mjs (parse, number style, models,
Demo completeness, glasses fit in 9 reader fonts x 9 languages and tile sizes, phone panel, phone tap, terms note) and
a main.ts test in tests/ui.test.mjs (click, swipe, end of pages, back to the row, index to detail, phone tap from
Coding). Previews (Demo data): .local/company-preview/ in the worker's worktree (glasses pages en/ja/de, phone card at
360 and 412 px light and dark). NOT done: his G2 and phone check; Bloomberg's live answer drawn on the glasses (no
Terminal read by this worker); CLAUDE.md Current state (left to the coordinator at merge); site/ and the store
description; app/app.json, beta, bridge, push (coordinator). See docs/markets.md 'Company view'.

2026-12-10 UTC Eugene's check of beta 1.0.244 (installed from the beta channel, his phone screenshot): Twelve Data
with his own key works with HUD Desk's network whitelist [] (watchlist of four symbols with quote times on the phone
card; the detail page on the glasses). The bridge works in the same build. So [] does not block either origin; the
coordinator's f46ac5c choice stands. Seen in the screenshot: the glasses' Twelve Data detail page shows the source
twice (a body line clipped at the right edge, and the footer); sent to worker markets-company-app. The phone bar with
seven labelled buttons fits his phone (worker phone-bar-icons makes it icon-only for 360 px phones). Open: Twelve
Data's answer on users' own Basic keys (Eugene sends the email; draft in the chat, TODOS.md contest item).

2026-12-10 UTC beta 1.0.244 (app; bridge stays 1.0.242, --bridge-unchanged: the only bridge/ change since 1.0.242
is watch-test-clock's behaviour-neutral summaryWaitMs option, entry below): coordinator merged worker
markets-twelvedata (Codex, dispatched by the watch coordinator; merge 287965a) and, in f46ac5c, set HUD Desk's
app/app.json network whitelist back to [] (the worker had listed https://api.twelvedata.com). Why: Even's networking
page says "Anything not in the whitelist is blocked" and does not say what [] does; HUD Desk has always shipped [] and
reaches each user's own bridge origin (known only from the pairing code), so a listed quotes origin could cut every
user off their PC. Open: Eugene checks Twelve Data with his own key on the installed 1.0.244; only if the WebView
blocks it, test a listed origin on the private HUD Desk Personal package first (docs/markets.md 'Twelve Data in HUD
Desk'). Also merged: worker promo-posts (Claude; store/promo-posts-2026-12.md, drafts only, nothing posted). Tests on
the merged tree: two full runs failed only 'Start-BridgeFromTaskAction under powershell.exe 5.1: caller pipe reaches
EOF' (tests/bridge-restart-fallback.test.mjs; 'sleep child did not write its pid'; five workers loading the PC; the
file passes 11/11 alone, twice); `node --test --test-concurrency=8` passed 1,521 tests, 1,519 pass, 2 skipped, 0 fail.
Workers closed: hermes-filter, markets-core, markets-phone, markets-currency, module-strip, promo-posts (merged;
previews copied to .local/worker-previews/). Started: markets-company-bridge (Codex) and markets-company-app (Claude):
Eugene's investor company view (fields read from the formulas of his two workbooks, no values).

2026-12-10 UTC worker markets-company-bridge (Codex, pending merge). Added the private Bloomberg CompanyView route,
15-minute fundamentals cache with quote repricing and stale fallback, fiscal BDH history and BDS product segments.
Quarterly surprise uses `IS_COMP_EPS_ADJUSTED`. LTM sums four consecutive reported quarters. Live shape checks on
IBM, NVDA and 700 HK returned 5 FY actuals, 5 estimate rows and 7 adjusted quarterly actuals each. TEV and derived
EPS checks passed for all three. NTM and calendar-year analyst counts were empty. Product segment EBIT returned
for NVDA. Focused Markets tests 17 passed. Full `npm test` ran 1,517 tests with 1,515 passed and 2 skipped. App
typecheck and build passed. See docs/markets.md for fields, units and coverage. App edits, version bumps, beta
upload, bridge restart and push were outside this dispatch.

2026-12-10 UTC HUD Watch scroll cache measured on his watch (coordinator; no orca-glass code). hud-watch build
83,484 B (hud-watch 89b7718: content drawn once into tiles and copied per frame, taps deferred during fast flicks,
layout reuses measured items) sideloaded 17:47 UTC (read back identical), app log emptied (read back 0 bytes), his
session (cache On, then Off, then On), log copied back 18:05 UTC: 6,828 bytes, 43 gestures, 15 layout lines, numbers
only, no 'cache=refused'. Gestures with 3+ frames: cache ON median frame 54.5 ms (about 18 fps, range 49-66 ms;
the watch app's Timer floor is 50 ms), draw median 27.5 ms, worst frame 144 ms; cache OFF median frame 73 ms (about
14 fps), draw median 60 ms, worst frame 239 ms. A bubble tap now costs 14-16 ms (estimated about 42 ms before). No
mid-swipe stall (the old log had one 1,618 ms frame). What remains is layout before a screen moves: 1,065-1,443 ms
when a Coding thread opens or an older page lands, 90-548 ms for chats. Every line sent to hud-watch (orchestration
msg_9ac4a7b36dd3). Open: his own impression of the speed; a faster layout is hud-watch's call.
Same evening: the watch-test-clock follow-up merged (tests only): GET /api/watch/summary is again covered over HTTP
through the bridge (200, the counts, at most 160 bytes, the 30 s reuse); tests/watch-api.test.mjs 26/26 three times.

2026-12-10 UTC watch coordinator merged worker watch-test-clock (merge be8b7c5; NO beta, no bridge restart).
BEHAVIOUR-NEUTRAL BRIDGE CHANGE: bridge/watch.mjs createWatch takes summaryWaitMs, default SUMMARY_WAIT (2,700 ms);
bridge/server.mjs passes nothing, so the live summary wait and race are the same as in bridge 1.0.242. A beta whose
'Bridge files changed' check stops on this commit can pass --bridge-unchanged for it. Review: the rewritten test calls
createWatch directly, so no test now sends GET /api/watch/summary over HTTP through createBridge (server wiring,
watch key, 200, 160-byte cap); follow-up sent to the same worker (dispatch ctx_b8b95cb9f597) to add one HTTP test
through serve() without a wall-clock bound. Merged tree, first full run: 1,512 tests, 1,509 pass, 1 fail, 2 skipped;
the failure was tests/reader-delete.test.mjs:70 'a folder document: its file goes to the Recycle Bin ... the scan
does not bring it back' (line 98: the restored file not found by the next scan), unrelated to this merge (Reader
only; passes 5/5 alone): a load flake, open (passed to the Markets coordinator, who owns the Reader releases).
Second full run: 1,512 tests, 1,510 pass, 0 fail, 2 skipped.

2026-12-10 UTC worker watch-test-clock (Cursor; NOT merged, no beta, no bridge restart): the HUD Watch summary
test no longer depends on wall-clock time. Cause, recorded under beta 1.0.243: tests/watch-api.test.mjs
'watch refreshes summary after 30 seconds and bounds a hung refresh' failed once under full-suite load. It waits
the real SUMMARY_WAIT (2,700 ms, a setTimeout in the summary refresh race in bridge/watch.mjs) and then asserts
the answer came within 3,000 ms of performance.now(); under load that took 4.1 s. It passes alone.
createWatch now takes summaryWaitMs, default SUMMARY_WAIT (2,700). The bridge's createWatch call passes nothing,
so the live wait and the race are unchanged. The test calls createWatch with summaryWaitMs 20 and an injected
now: inside 30 s the snapshot is reused and summaryThreads is not called again; after 30 s two concurrent
requests share one refresh; a hung refresh (its promise still pending) answers both with
{ v:1, ask:0, work:0, unread:0, at:0, stale:true }. No wall-clock assertion.
Scan of tests/watch-*.test.mjs: that was the only real timer plus a tight performance.now()/Date.now() bound.
Left as they are: tests/watch-photo.test.mjs sleeps 5 ms inside a fake converter and asserts conversions run one
at a time, not elapsed time; tests/watch-thread-speed.test.mjs already advances an injected clock;
tests/watch-who.test.mjs and tests/watch-crop.test.mjs have no such bound; the other watch-api cases advance an
injected clock (photo link, source cache, public-image rate) and do not bound the wall clock.
Loops while npm test ran beside them: tests/watch-api.test.mjs 20/20 runs, each 25 pass, 0 fail, 0 skipped.
That load suite: 1,512 tests, 1,510 pass, 0 fail, 2 skipped, 196 s. Then npm test once: 1,512 tests, 1,510 pass,
0 fail, 2 skipped, 201 s. tests/antigravity.test.mjs did not stall. NOT done: CLAUDE.md (this brief forbids it;
the coordinator updates Current state on merge), TODOS.md, app/, store/, version files, beta, bridge restart,
push, and no request to the live bridge. app/node_modules was absent, so npm --prefix app ci was run first
(the lockfile only) so the suite could load typescript. Follow-up: GET /api/watch/summary through serve() returns 200 with { v:1, ask:1, work:1, unread:2, at:AT/1000 } in at most 160 bytes, and a second request within 30 s on the injected clock does not call listThreads again; tests/watch-api.test.mjs 10/10 (26 pass, 0 fail each) beside npm test (that suite 1,513 tests, 1,511 pass, 0 fail, 2 skipped).

2026-12-10 UTC worker markets-twelvedata (Codex; NOT merged, no beta): HUD Desk's Markets card is available in
Settings before PC pairing. It offers Twelve Data with a phone-local key and watchlist, Bloomberg through the PC,
and the existing Demo mode. Twelve Data batches up to eight symbols, shares a rolling eight-credit budget across
phone and glasses with local rate reservations, and displays cached quotes with their time during a quota wait.
The detail shows session and 52-week fields, with source, quote time and delay in nine languages. Even's installed
WebView requires the full Twelve Data API origin in the manifest. Pairing rejects that origin as a PC bridge
because the beta packer can derive a default from the first whitelist entry. Synthetic checks cover unpaired and
unreachable PCs, quotas, provenance, key isolation and localization. npm test: 1,520 tests, 1,518 pass, 2 skipped,
0 fail. TypeScript and the app build passed.
The physical G2 and installed-package check, CLAUDE.md current-state update, merge and release remain with the
coordinator. No live data, beta upload, bridge restart, version change or push.

2026-12-10 UTC beta 1.0.243 (app only; bridge stays 1.0.242): coordinator reviewed and merged worker module-strip
(Claude; merge cd47ea2). Review: onEvent takes SCROLL_TOP/BOTTOM, click and double-click only while the strip is open
(a hold still goes to the list); every other page and any other key closes it; choosePhoneModule does the switch;
head writes for the same page join; previews (native and Terminus, English and German, store fixture without
Markets) in the worker's .local/module-strip-preview/. Merged tree: app tsc passes; npm test after the release edits:
first run 1,512 tests, 1,509 pass, 1 fail ('watch refreshes summary after 30 seconds and bounds a hung refresh',
tests/watch-api.test.mjs:422, a wall-clock 3 s bound that took 4.1 s under load; bridge code not in this merge; the
file passed 3 of 3 alone), rerun 1,510 pass, 2 skipped, 0 fail. beta:update: 1.0.243 on channel beta, 777,517 B;
1.0.233 still In Review. Prototype build restored. No bridge restart (bridge unchanged). NOT done: his G2 check; site/index.html still says row 0 switches modules (a
site change needs his OK); a preview with Markets in the strip (the store fixture has no Markets).

2026-12-10 UTC beta 1.0.242 (bridge 1.0.242): coordinator reviewed and merged worker markets-currency (Cursor;
merge 269452c). Review: detail() asks the quote first for CRNCY, then 1FY and 2FY with EQY_FUND_CRNCY set to it (the
provider's request queue still runs them one at a time); the Python worker's override check admits the codes; a quote
with no three-letter CRNCY sends no override and labels with EQY_FUND_CRNCY; minor units (GBp, ZAr, ILs) are sent as
Bloomberg spells them, checked by the worker on the Terminal (yes/no only). The script and the notes print no values.
Merged tree: npm test 1,503 tests, 1,501 pass, 2 skipped, 0 fail (the same after the release edits; one run after
the edits hung in tests/antigravity.test.mjs, as did an orphaned run from 08:08 UTC: both stopped; the file passes
alone in 8 s and the rerun passed in 162 s). beta:update: 1.0.242 on channel beta, 776,146 B; 1.0.233 still In
Review. Prototype build restored. bridge:restart: started via the task, health 200 after 2.1 s; /api/capabilities
bridgeVersion 1.0.242 with markets.providers = bloomberg. Live through the running bridge (codes and yes/no only):
/api/markets/detail 700 HK price HKD estimates HKD, BABA US USD/USD, IBM US USD/USD, 1FY P/E = price / EPS yes
for all three. NOT done: his G2 check of a CNY reporter's detail page.

2026-12-10 UTC Markets live field check (coordinator; read-only, Terminal logged in; no values printed):
`node scripts/markets-fields.mjs`: all 21 fields exist (FLDS); SPX Index, IBM US Equity and 700 HK Equity answer quote
and detail; market cap is in currency units (yes for all three); BEST_SALES under 1e7 for all probed securities, which
matches the provider's 'millions' rule. FAILED: 700 HK Equity's 1FY P/E does not match price / 1FY EPS within 5 %. A
probe straight to bridge/markets-bloomberg.py (yes/no and currency codes only): 700 HK and 9988 HK (price HKD), BABA US
(price USD) have EQY_FUND_CRNCY CNY, so BEST_EPS / BEST_SALES / BEST_EBITDA come in CNY while the glasses label them
with the price currency; with the override EQY_FUND_CRNCY=<the quote's CRNCY> all four pass, BEST_EPS changes, P/E and
target price stay the same; IBM (USD/USD) passes both ways. Fix dispatched: worker markets-currency (Cursor). Same
time, Eugene's request: a module strip on row 0 (click the module button, swipe along Coding ... Markets, click to
switch; short forms when the row is too narrow): worker module-strip (Claude). Both NOT merged.

2026-12-10 UTC worker markets-currency (Cursor; NOT merged, no beta, no bridge restart, no push): Bloomberg consensus
estimates are converted into the quote's currency. BEST_EPS, BEST_SALES and BEST_EBITDA come back in EQY_FUND_CRNCY,
so a listing priced in another currency was labelled with the price currency over unconverted figures.
bridge/markets-bloomberg.mjs detail() reads CRNCY on a quote request first (this provider keeps no quote cache; the
route cache does not pass the row in), then starts the 1FY and 2FY requests together with EQY_FUND_CRNCY set to that
code. The worker still runs one request at a time, so a detail is three reference-data requests. A minor-unit quote
keeps Bloomberg's spelling (lower-case last letter) and that code is the label. Checked on the Terminal, read only,
currency codes and yes/no: VOD, HSBA, SHEL and BARC LN Equity (GBp), NPN SJ Equity (ZAr), TEVA and LUMI IT Equity
(ILs). Overriding to that code made 1FY P/E match price / 1FY EPS within 5 %; overriding to the major currency (GBP,
ZAR, ILS) matched only after scaling EPS by 100, so the major currency is not sent. ILa and ZAc were not the codes
these listings returned. When CRNCY is missing or not three letters, no override is sent and the label is the
EQY_FUND_CRNCY field on the 1FY answer. scripts/markets-fields.mjs prints the price currency, the reporting
EQY_FUND_CRNCY (no override) and the estimates currency, plus the P/E yes/no; the default list adds BABA US Equity
next to SPX Index, IBM US Equity and 700 HK Equity. Live run, no figures printed: all 21 fields found; SPX and IBM
price USD, fund USD, estimates USD, P/E yes; 700 HK price HKD, fund CNY, estimates HKD, P/E yes; BABA price USD,
fund CNY, estimates USD, P/E yes; market cap in currency units yes on all four. npm test 1,503 tests, 1,501 pass,
0 fail, 2 skipped; app tsc and the app build pass. NOT done: no app change (the glasses already show
estimates.currency); no app.json bump, no beta upload, no bridge restart, no push (the coordinator merges and
releases); his G2 and phone check.

2026-12-10 UTC worker module-strip (Claude; NOT merged, no beta, no push; app only, bridge unchanged): the module strip
on row 0 (Eugene, 2026-12-10: click the module at the top left; the top row shows the phone bar's modules; swipe, click
to switch; short forms if needed). A click on row 0 of a module list (or Enter there) clears the button, version and
range and shows every offered module in the phone bar's order (Coding, Email, Messaging, Reader, AI Chat, Markets; no
Settings), the one on screen in brackets, the others with a space in each bracket's place so names do not move. Swipe
forward/back (Right/Down/j/PgDn, Left/Up/k/PgUp) moves the brackets, wrapping; the list cursor stays on row 0, nothing
is read. A click (Enter) on another module switches as the phone bar does (choosePhoneModule: no 400 ms wait); a click
on the module on screen, a double-click (never closes the app here), Esc/Backspace/u close it; Tab, Ctrl+1..5, the
phone's bar (the module on screen too) and any other key close it; a repaint or a refresh in place keeps it. No
unread counts in the strip (the phone bar has none; a changing count would move the names). Swipes reach the app in
every layout: a module list is never a firmware list (native, compact and pixel fonts all capture events in one blank
full-screen text container and draw their own cursor), so the strip intercepts SCROLL_TOP/BOTTOM in onEvent before
the list cursor and no page is rebuilt; queued head writes for the same page join (three quick swipes, one write).
Fit: full names when the strip fits (native: 548 px head less 6 px slack; a pixel font from the button's x to the
right column's end), else the widest names take their short form one at a time; new i18n keys moduleCodingShort ..
moduleMarketsShort in nine languages. Measured: every pixel font fits all six full names in all nine languages; only
native Japanese shortens (AI Chat -> AI, 527 of 542 px; 611 px with full names). Keys page: the full 39-row page has
no room for a row (Misc Fixed 7x14 fits 39), so 'Next module | Tab' became 'Module strip, next | Enter on row 0 · Tab'
in nine languages. The phone's 'On your glasses' mirror draws the strip as one line (rowZeroLayout keeps a centred
title only for 'HUD Desk ...'). Other pages: documents, chats, AI chats and the Markets detail page are text pages with
no module name and no clickable row 0; picker lists with their own head (News feeds, a feed, Browse, Recent, Search,
Share to a chat, '/') never take the cursor on it: no strip there. Tests: npm test 1,511 tests, 1,509 pass, 0 fail,
2 skipped (run twice, the second after the last code change); app tsc and build pass; 8 ui tests that clicked row 0
to cycle now use the strip or Tab. Simulator renders (store fixture, 5 modules, no Markets in it):
.local/module-strip-preview/ in this worktree, native and Terminus, English and German, each list / strip open /
strip on Reader / after the switch. NOT done: Eugene's G2 check; site/index.html still says 'Row 0 of the glasses
switches modules' (a site change needs his OK); the store description block and description.txt (release step).

2026-12-10 UTC HUD Watch swipe timing from his watch (coordinator; no code, no beta). Eugene used the 79,132 B build
(unplugged 13:52:55 UTC, plugged in again 16:40:08 UTC); the coordinator copied the app log
(GARMIN/Apps/LOGS/HudWatch-fenix847mm.TXT, 3,144 bytes, 34 [perf] lines, numbers only) and sent every line to the
hud-watch session (orchestration msg_ae36794afa99). Reading: 26 flicks and 8 drags; median frame interval 78 ms
(about 13 fps, range 52-222 ms); median draw 64.5 ms (40-111 ms), about 80% of each frame, so swiping is limited by
the watch's drawing, not by the bridge. Draws scrolling one way (moved>0, median 67 ms) cost more than the other way
(median 49 ms). One stall: a flick on an 11-item list with a 1,618 ms frame; every other frame's max was 44-95 ms.
Same afternoon, bridge 1.0.241 (restarted by the Markets release), read-only check of 3 Coding sessions through the
watch API: newest page 42-72 ms, same page again 16-17 ms, older page 5-9 ms; the coding list 558 ms on the first call
after the restart. Open: a faster draw (hud-watch's repo); his feel check of the bubble taps. NOT done: no new watch
build (none announced); the log file stays on the watch.

2026-12-10 UTC beta 1.0.241 (bridge 1.0.241): coordinator reviewed and merged worker markets-core (Claude; merge
41a3deb) after markets-phone (merge b53e9d2). Review: /api/markets/* sit behind the pairing token and the
private-host gate; securities are checked against a character allow list before use and reach Python as JSON lines on
stdin (no shell, `python -I`); the worker probes localhost:8194 first and answers terminal-offline fast. Merged tree:
npm test 1,502 tests, 1,500 pass, 2 skipped, 0 fail (the same after the release edits); app tsc and build pass;
`npm run markets:pack` still packs HUD Markets. beta:update: 1.0.241 on channel beta, 776,146 B; 1.0.233 still In
Review (untouched). Prototype build restored. bridge:restart: started via the task, health 200 after 1.6 s;
/api/capabilities bridgeVersion 1.0.241 with markets.providers = bloomberg. NOT done: the live Bloomberg field check
(the Terminal was closed all session; `node scripts/markets-fields.mjs` prints names and status only, never values;
units/currency of CUR_MKT_CAP, BEST_SALES, BEST_EBITDA unverified); Eugene's G2 and phone check; the phone bottom bar
with every module overflows a 360 px wide phone (fits 412 px; docs/markets.md options); News per ticker and WhatsApp
commands (seams in docs/markets.md); HUD Markets on Even Hub (Eugene creates the app; Twelve Data BYOK terms open).

2026-12-10 UTC worker markets-core (Claude; NOT merged, no beta, no bridge restart, no push): HUD Desk Markets module
with Bloomberg through the bridge (docs/markets.md). Bridge: bridge/markets.mjs (provider interface; settings per
provider in .local/markets/settings.json; GET/POST /api/markets/settings, GET /api/markets/quotes, GET
/api/markets/detail behind the token and the private-host gate; 10 s quote and 60 s detail cache, shared in-flight
requests, kept values up to 30 min answered with `stale`; capabilities `markets: { providers }` and 'markets' in
modules when a Python with blpapi is found or markets.enabled is true; off in createBridge unless configured, so test
bridges never look for Python) and bridge/markets-bloomberg.mjs + .py (TCP probe of 127.0.0.1:8194 before each request;
first python/python3 on PATH whose `import blpapi` works, or markets.bloomberg.python; one JSON-lines BDP worker with
one blpapi session, useUTCTime, BEST_* with BEST_FPERIOD_OVERRIDE 1FY / 2FY; 12 s deadline; 10 min idle stop). App:
Markets module (watchlist rows with + / - / =, last and % change, row 0 'Bloomberg 08:00'; 15 s refresh in place;
detail page price + consensus FY1/FY2 EPS, P/E, revenue, EBITDA, EV/EBITDA, target, buy/hold/sell, average rating, next
earnings, source/time/delay line; long-press Refresh and data source), phone Markets card (watchlist with prices,
Up/Down/Remove, Add, source line), Demo data (app/src/markets-demo.ts, invented companies, source 'Demo data'), nine
languages. Merged main (worker markets-phone) into the branch: app/src/markets-contract.ts is the one shapes file
(MarketQuote / MarketEstimates / MarketDetail unchanged; added the envelope, MarketQuotes, settings and provider shapes);
the bridge route HUD Markets calls (GET /api/markets/detail?symbol=&provider=bloomberg) is this one. Checks on the bridge
PC, Terminal closed (bbcomm running, nothing listening on 8194): the real provider found Python 3.14 with blpapi
3.26.4.2 in 182 ms and answered terminal-offline in 2 ms; the real worker with real blpapi and no Terminal answered
ready, then terminal-offline after about 17 s per session start (35 s for two requests), which is why the TCP probe
comes first. Live Terminal check: NOT run (Terminal closed; the coordinator asked Eugene to open it). To run it:
`node scripts/markets-fields.mjs` (read only; field names, datatypes and status only, no values). Unverified until
then: CUR_MKT_CAP in units, BEST_SALES / BEST_EBITDA in millions, the estimates in CRNCY, LAST_UPDATE_DT + TIME as the
UTC trade time. Tests: tests/markets.test.mjs (12, bridge with fakes and a fake worker) and tests/markets-app.test.mjs
(8, rows, widths in nine languages, detail lines, Demo data, the phone card on app/index.html); full npm test 1,502
tests, 1,500 pass, 0 fail, 2 skipped; app tsc and build pass. Simulator previews (Demo data; scripts/simulator-fixture.mjs
now serves api.markets from the Demo data): .local/markets-preview/ in this worktree (list and detail in native text and
in Terminus, the long-press menu). app/node_modules here is a junction to the main checkout's, as in the other worktrees.
NOT done: the live check; his G2 and phone check; a Ctrl shortcut for Markets; minor-unit securities (GBp); News per
ticker and WhatsApp commands (seams only, docs/markets.md); site/ and the store description. Open UI question: with all
six modules the phone's bottom bar has seven buttons, 378-400 px in the Latin languages and Japanese at the 12 px names:
fits a 412 px phone, overflows a 360 px one; a 10 px step would fit but breaks the four-text-sizes rule, so it was not
kept (options in docs/markets.md 'Not done').

2026-12-10 UTC coordinator merged worker markets-phone (Codex; merge b53e9d2; no beta: HUD Desk's own package is
unchanged). Review: app/app.markets.json whitelists only https://api.twelvedata.com; a bridge origin is added only at
pack time from HUD_MARKETS_BRIDGE_ORIGIN (nothing private tracked); the HUD Desk build path is unchanged (vite builds
markets.html only in mode 'markets'). Merged tree: npm test 1,482 tests, 1,480 pass, 2 skipped, 0 fail; app tsc and
build pass; `npm run markets:pack` -> .local/markets/hud-markets-1.0.240.ehpk, 79,140 B, no warnings. Open: (1)
Twelve Data's terms: the Basic plan is "not licensed for commercial use" and a business plan is required when data
is shown to users of an app; whether each user's own free key for their own display is allowed is NOT confirmed
(store/hud-markets.md). (2) HUD Markets has its own glasses/phone UI (app/src/markets-entry.ts) beside the HUD Desk
Markets module that worker markets-core is building; fold them into one after the contest (shared shapes already:
app/src/markets-contract.ts). (3) The public HUD Markets build cannot reach a user's bridge (static whitelist), so
Bloomberg stays in HUD Desk. (4) Real phone and G2 check; creating the app on Even Hub and the Finance submission are
Eugene's steps.

2026-12-10 UTC beta 1.0.240 (bridge 1.0.240, app unchanged): HUD Watch Coding threads fast (coordinator). Why:
Eugene, on the 76,540 B watch build: "swiping in the chats and code feels slow" and "even light is too strong". The
bridge log showed GET /api/watch/coding/thread at 1.3-2.4 s per page while chat pages took 6-15 ms; hud-watch
confirmed chats never wait on the bridge while scrolling, Coding waited on open, after each reply and on older pages.
Worker watch-thread-speed (Codex; entry below): the cost was the orca CLI process for each read (screen 635-1,017 ms,
history 632-986 ms); the bridge now asks Orca over its local Windows pipe (read methods only: terminal.list,
terminal.show, terminal.read, worktree.ps, agent.list; the auth token from Orca's runtime file, never logged; any
error, timeout over 750 ms or unexpected answer falls back to the CLI; sending to terminals still uses the CLI), runs
the list, screen and history reads in parallel, and keeps built older pages for up to 4 sessions (60 s idle) while
the terminal's incarnation, output stamp and transcript file revision match. This also speeds the glasses' Coding
reads (same functions). Review: the transcript path check is kept (moved into transcriptFile); the route log adds
list/thread/history/build/revision ms and cache=0|1. Merge 7e1403f (no conflicts; pushed with the other coordinator
session's ddd86a3). Merged tree: npm test 1,478 tests, 1,476 pass, 0 fail, 2 skipped; app tsc passes. After the
release edits: the same. beta:update: 1.0.240 on channel beta, 765,484 B; prototype build restored. bridge:restart:
health 200 after 1.6 s; GET /api/watch/hello bridge 1.0.240. Live, read only (GET with the watch key on 3 sessions,
times and counts only): newest page (40 lines) 18-51 ms, again 7-36 ms, older page 6-19 ms (were 1.3-2.4 s); log
fields e.g. list=2ms thread=37ms history=38ms build=10ms. The older-page cache did not hit in this check (revision=0ms
cache=0 on two sessions, so the revision read returned nothing there; pages are fast without it). Watch side the same hour (hud-watch c3e0564, 79,132 B, sideloaded 2026-12-10 13:43:18 UTC, read back identical): taps
Faint 15%/6 ms, Light (default) 25%/10 ms, Medium 40%/18 ms, Off (the system's own scroll tap is not reachable from
Connect IQ); glides by elapsed time, flicks 1.7x farther (up to 3 screens); Coding prefetches the older page.
GARMIN/Apps/LOGS and an empty HudWatch-fenix847mm.TXT created on the watch so the app's [perf] lines are written; a
watcher copies it back after he unplugs and reconnects. Cleanup: branches watch-crop, watch-who and
watch-thread-speed deleted (all merged); git no longer lists their worktrees; the watch-who folder is gone. The
watch-crop and watch-thread-speed folders are empty but stay locked by another process (not an Orca terminal: the
one idle shell left in watch-crop was closed; most likely Orca's own folder watch), so Orca still lists both and
refuses to drop them until the folders are deleted. NOT done: his feel check; the [perf] numbers from the watch;
removing those two Orca entries (from Orca's UI, or after an Orca restart, which needs Eugene).

2026-12-10 UTC office download proxy is a block list; HyperFrames' browser downloaded (coordinator; no app or
bridge change). The pc-settings session made the EYWFS download proxy a block list (live 12:51 UTC; record: pc-settings
guides/nas-download-proxy.md 'Block list (2026-12-10)'): every HTTPS host passes except Anthropic and OpenAI names, IP
literals, port 80 and private addresses. So storage.googleapis.com now passes; the 2026-12-09 entry below says
HyperFrames' chrome-headless-shell was not on the proxy's list, which no longer holds. With Eugene's OK ("download
ok") `hyperframes browser ensure` ran through the pinned 0.10.28 launcher with only that process pointed at the office
proxy (26 s): chrome-headless-shell 158.0.8127.107 in the user's HyperFrames cache, 286 MB unpacked; `doctor --json`
Chrome, FFmpeg, FFprobe ok. NOT checked: the proxy's own log for that request.

2026-12-10 UTC worker watch-thread-speed (Codex GPT-6; NOT merged, no beta, no bridge restart). Read-only bridge
functions on three live Windows Orca terminal sessions, sizes and timings only. With a warm session list,
before: list 0 ms, screen 635–1,017 ms, history 632–986 ms, build 0–18 ms, newest 1,287–2,005 ms. After: list
0 ms, screen 3–8 ms, history 5–139 ms, build 0–12 ms, revision checks 4–14 ms, newest 7–156 ms. Four older
cache hits took 3–4 ms total with no screen, history or list read. Targets met for the warm local terminal path.
Standalone cold listing still took 1,154–1,676 ms after the change (1,523 ms before), including Hermes discovery.
The new path reads through Orca's local Windows pipe with CLI fallback, starts independent reads concurrently, and
keeps built older pages for up to four verified sessions with a 60 s idle expiry. File and terminal revision checks
force a fresh read after changes. Saved transcript lookup alone was 1–3 ms after warming, so no new parsed-text cache
was added. The bridge and watch test set passed 75/75 with synthetic fixtures. The full app suite is left for the
merge checkout, which has the app dependencies. No live terminal input, Watch device check, request to the running
bridge, release, or push to main. `CLAUDE.md` is reserved for the coordinator per the dispatch.

2026-12-10 UTC worker markets-phone (Codex GPT-6): `npm run markets:pack` built HUD Markets
(com.eugene8080.hudmarkets, app 1.0.239, 79,013 B, Even CLI warnings empty). Fresh simulator startup and swipe
worked with three fictional quotes. WebView2 rejected Yahoo Finance chart fetch without CORS, and loaded Twelve
Data with its public demo key over the same authorization-header path as a personal key. Provider and key survived
a WebView reload; removing the key removed its quote and switching to Demo repainted the native frame. The Twelve Data detail answer matches the Bloomberg bridge
wire fields and carries source, last quote time when available, and explicit unknown delay. A local bridge-origin
pack accepted a direct pairing and rendered consensus from a synthetic bridge response. HUD Desk's manifest is
unchanged. npm test 1,475 tests, 1,473 pass, 2 skipped, 0 fail; HUD Desk build and standalone tsc pass.
Feasibility and packaging in docs/markets-phone.md. Draft and invented screenshots in store/hud-markets.md.
Open: installed phone/G2 and optional live Bloomberg checks, confirmation of Twelve Data's terms for free BYOK
inside a distributed app, coordinator integration and Even Hub submission. No version bump, upload, bridge restart or push.

2026-12-10 UTC HUD Watch zoom: PASSED on the watch (coordinator; no code change). Eugene: "photos work zoom works"
(watch build 72,796 B, bridge 1.0.239). Bridge log, in order (the log does not record whether a request carried crop;
the multi-second ones are first opens that download from Beeper): photo 200 2,669 ms -> Garmin GET 200 31,605 B; four
photo 200 in 106-150 ms -> one GET 200 44,042 B; photo 200 115 ms -> GET 200 20,525 B; photo 200 3,761 ms (a second
download: another photo, or the first after its 5 minutes) -> GET 200 31,878 B; photo 200 111 ms -> GET 200 21,890 B.
Totals: 8 photo requests (2 downloads, 6 from the kept picture), 5 image fetches, all GET 200 in 0-1 ms with UA
Apache-HttpClient/4.5.14 (Java/21.0.11); no HEAD, retry, 400 or 429. Three kept-picture links were never fetched (the
watch drops a crop for a view the user has left). Reported to hud-watch. Coding thread pages took 1.6-2.4 s each in
the same session (as before 1.0.239). Then the 74,492 B build (Compact default, Line width; rebuilt with hud-watch
ec535e3, sha256 e325567dc6e29df6...) was sideloaded at 2026-12-10 13:07:37 UTC (read back identical). Eugene on it:
"works. wide middle is good, make it the default", and asked for a tap of haptics on each chat bubble; hud-watch built
both (499462e: Wide middle default; main menu > Bubble tap Light/Strong/Off, Light default), 76,540 B, sha256
6df4dcff2a20ca84..., sideloaded 2026-12-10 13:24:32 UTC (read back identical). Open: his verdict on Light vs Strong.

2026-12-10 UTC beta 1.0.239 (bridge 1.0.239, app unchanged): HUD Watch sharp photo zoom and coding threads as chats
(coordinator). Facts first: (1) Eugene opened a photo on the watch through Funnel 443 and it loaded; the public
listener logged one GET 200, 40,250 B, 0 ms, UA 'Apache-HttpClient/4.5.14 (Java/21.0.11)' (no HEAD, no retry) after
POST /api/watch/chat/photo 200 in 3,600 ms. He saw only part of the picture (a spreadsheet screenshot) and asked for
zoom and pan; he also asked for coding threads that look like chats. (2) Contracts agreed with hud-watch: photo `src`
and optional `crop` in SOURCE pixels after EXIF rotation (the coordinator changed hud-watch's proposal from fitted to
source pixels); coding thread `who` + `join` (two strings, not hud-watch's one, so the top line of a page keeps its
role). The 61,440 B cap came from hud-watch's own 2026-12-08 proposal, not a Garmin limit. (3) Workers: watch-crop
(Claude) and watch-who (Cursor), entries below. watch-who: one review fix sent back (8aa2834: a blank row inside a
message stays in it). watch-crop: its terminal was closed (Eugene asked the other coordinator session to close both
workers' terminals) before it committed; that session committed it on the branch (5bdb63b), started a merge, then
reset main and handed the release here. Review of watch-crop: crop numbers reach FFmpeg only as validated integers;
crop and scale run inside FFmpeg (the raw frame stays within 454 x 454); src from FFmpeg's own measure pass; cache 4
pictures / 64 MB / 5 min LRU. Merges ff6e4f9 (watch-who) and 4cab241 (watch-crop); conflicts only in docs/worklog.md
and docs/watch-api.md (both kept). Merged tree: npm test 1,471 tests, 1,468 pass, 1 fail, 2 skipped (the failing
test's name was not captured: the output filter missed the spec reporter's lines); rerun with the spec reporter:
1,469 pass, 0 fail, 2 skipped; app tsc and build pass. After the release edits: 1,469 pass, 0 fail, 2 skipped. beta:update: 1.0.239 on channel
beta, 765,485 B; 1.0.233 still In Review (untouched). Prototype build restored. bridge:restart via the task: health 200 after 2.1 s;
GET /api/watch/hello bridge 1.0.239. Live, read only on Beeper, with the watch key through the tailnet origin (statuses,
times and sizes only): one WhatsApp photo, src 1080 x 1350: whole 200 in 3,593 ms (download + measure), 363 x 454;
then from the kept picture: centre quarter 200 in 119 ms (crop 270,337 540x675 -> 363 x 454), top-left 400 x 400 200
in 133 ms (400 x 400, not enlarged), clamped (x -100, past the bottom) 200 in 118 ms (crop 0,1300 200x50 -> 200 x
50), empty after clamping 400 bad-request, x 1.5 400 bad-request; every url absolute on 443; the log names no token.
(4) Watch builds this day: 69,564 B (hud-watch
049a8b5, coding as chat + photo zoom; sideloaded by hud-watch) and 72,796 B (929079d, Text size Standard/Compact;
sideloaded by the coordinator 2026-12-10 11:09:38 UTC, read back identical). 74,492 B (3318bde: Compact default, Line
width Fit screen / Wide middle) waits for the watch (12 h watcher). NOT done: his zoom on the watch with crops;
removing the two worktrees (after this release, as Eugene asked).

2026-12-10 UTC beta 1.0.238 (app only; bridge stays 1.0.237): coordinator reviewed and merged worker hermes-filter
(Codex; merge 473c7d1). Eugene, 2026-12-10: put Hermes Agent back in the general Filter by Agent list ('All Agents,
Claude, Codex, Cursor, Hermes Agent') and include Hermes under All agents, as less confusing; this reverses the
2026-11-05 split (300663f). Now, glasses and phone page: All agents, Claude, Codex, other agents with sessions, Hermes
Agent last (app/src/filters.ts filterAgents); All agents includes Hermes; a named agent shows only its own sessions;
Hermes stays Unattached in the Sessions toggle. Filter by Workspace under All agents lists the Orca sections, then
Bots / Sessions / Scheduled jobs; the two saved selections ('view-workspaces', 'view-hermes-workspaces') each apply to
their own group, so an old Orca-only selection still shows every Hermes workspace. Review: read the filters.ts,
main.ts and phone.ts diff. Merged tree: npm test 1,449 tests, 1,447 pass, 2 skipped, 0 fail; app tsc and build pass.
After the release edits: npm test the same (the first rerun failed store-features 'Current beta' until features.md
and README named 1.0.238). beta:update refused once: bridge/server.mjs changed after the 1.0.237 stamp (4644ab5,
createBridge's watchConfig default; live behaviour unchanged), so the upload used --bridge-unchanged. 1.0.238 on
channel beta, 765,487 B; 1.0.233 still In Review (untouched). Prototype build restored. No bridge restart (app only).
Worker previews (synthetic): the hermes-filter worktree's .local/hermes-filter-preview/. NOT done: Eugene's G2 and
phone check.

2026-12-10 UTC worker hermes-filter (Codex, app only). Filter by Agent lists All agents, Claude, Codex,
other discovered agents, then Hermes Agent. All agents includes Hermes sessions and offers both sets of
workspace sections. The existing Orca and Hermes workspace preferences apply to their own rows in All
agents, so an old Orca-only selection still includes unrestricted Hermes. A named agent shows its own
sessions. Hermes remains Unattached. The synthetic G2 simulator check verified the agent order, the three
combined workspace pages, seven Hermes sessions and one explicitly confirmed fixture reply. Previews are
`.local/hermes-filter-preview/agent-filter-visible.png` and
`.local/hermes-filter-preview/all-agents-workspaces-visible.png`. Production build and standalone type
check passed. The default test run stalled in Antigravity, which passed 3/3 in isolation. The full
`npm test -- --test-concurrency=4 --test-timeout=180000` rerun passed 1,447, skipped 2 and failed 0.
Coordinator owns merge and release. This worker made no app version, beta, push or bridge changes.

2026-12-10 UTC privacy policy and home page brought up to the current data flows (coordinator; website only, no app or
bridge change). Eugene, 2026-12-10: "update the public privacy page". The policy (store/privacy-and-terms.md ->
site/privacy.html, `npm run site:privacy`) dated 3 Dec still said Whisper on the PC transcribes voice and Ollama reads
pictures; the 2026-12-06 correction had stayed on local branch hold/site-cloud-privacy (a site push publishes). Now,
checked against the code, docs/reader.md 'Where data goes' and docs/local-cloud-ai.md: Voice (OpenRouter or Gemini when
selected for voice), a new Pictures paragraph (AI Readout to Claude, Codex, OpenRouter or Gemini when selected; AI Labels
Ollama only), Messaging voice notes and translation on the PC, Reader (News feeds fetched by the PC, library folders and
online-only files downloaded by their sync client, PDF conversion per document or for every new PDF, the Android share
sheet and the desktop Chrome extension with the add-only key, 'Fetch through the PC's Chrome' with that Chrome profile's
sign-ins, the phone's offline copies), Antigravity added to the AI Chat engines, storage and controls (phone copies,
Clear phone copy). Privacy Policy dated 10 December 2026; Terms of Use unchanged (3 December). Home page: the Coding voice
bullet, the AI Readout caption and the 'Where each part runs' table (voice, pictures, PDF, a new 'Reader links and News'
row, Antigravity). tests/site.test.mjs and tests/store-features.test.mjs pass. Branch hold/site-cloud-privacy deleted
(superseded; its commits are already in main's history). NOT changed: store/launch-posts.md drafts (they say Whisper on
the PC, which stays the default).

2026-12-10 UTC worker watch-who (Cursor Grok 4.7; NOT merged, no beta, no bridge restart): HUD Watch
`GET /api/watch/coding/thread` now returns `who` and `join`, one character per `lines` entry, in that order.
Roles are taken from the formatMessages prefixes before cleaning (`/ ` user, `> ` agent, two spaces continue;
anything else is `?`), then each message is cleaned with the existing plain() pass and wrapped at 80. On a
typical thread the only line-text change is that a user line no longer starts with `/ `; agent lines and
continuations of ordinary prose already lost `> ` and the indent. A user line whose own text starts with a
Markdown quote or a list marker is cleaned too (the `/ ` prefix used to shield that first line). `U`/`A` is
the first display line of a message, `u`/`a` any later source line or wrap; `join` is `-` for a new source
line, `+` for a wrap at a space, `=` for a hard split. A page that continues a message keeps `u` or `a` on
its top line. Both strings count toward the 8,192-byte budget and lose characters from the front when lines
are dropped. Over-budget pages drop those lines before shortening the menu and replies, and the `older`
cursor is rewritten inside that drop so its bytes cannot push the answer over 8,192 (previously fields were
clipped first and `older` was set after the size check). Offsets are into the per-message cleaned text and
stay stable for the same text; a cursor from the live bridge can answer 409 once. Checked: npm test 1,456
tests, 1,454 pass, 2 skipped, 0 fail; `npx --prefix app tsc -p app --noEmit` passed. New tests are
tests/watch-who.test.mjs (synthetic fixtures). docs/watch-api.md describes `who` and `join` with an example
and the one-time 409. A blank or whitespace-only row inside a user or agent message stays in that message, so a trim that turns the two-space blank into an empty line does not open a ? message that later continuations would follow; rechecked npm test 1,457 tests, 1,455 pass, 2 skipped, 0 fail. NOT done: CLAUDE.md Current state (this brief forbids that edit); no merge, no beta,
no bridge restart, no push; the photo route and the photo section of docs/watch-api.md left for watch-crop;
no live bridge request and no real session read.

2026-12-10 UTC worker watch-crop (Claude; NOT merged, no beta, no bridge restart): HUD Watch sharp photo zoom, bridge
only (bridge/watch.mjs, bridge/watch-photo.mjs). Why: Eugene opened a chat photo on his watch (a spreadsheet
screenshot) and saw only part of it; enlarging the 454 px JPEG makes small text unreadable, so hud-watch builds zoom
and pan and asks the bridge for a sharp crop of the region in view. Changed: every POST /api/watch/chat/photo answer
adds `src: { w, h }`, the source size after EXIF rotation, measured by FFmpeg itself (measure(): a filter graph that
writes one grey row of width + height pixels; no second parser of the file). Optional `crop: { x, y, w, h }` in source
pixels: not a plain object (null included), a field missing or not a finite integer, or w/h below 1 -> 400 bad-request
before any Beeper read; clamped to the picture (negative x/y, overshoot); nothing left -> 400 (the photo flag stays).
FFmpeg crops (exact=1) and scales the region inside the process to a size the bridge computes (at most 454 x 454,
aspect kept, never enlarged), so the raw frame piped out stays within 454 x 454 RGBA; the crop numbers reach FFmpeg
only as integers the bridge computed. Same 61,440 B cap and quality-then-size steps. The answer adds the clamped
`crop`. The whole-picture path now also scales to a size the bridge computes (the same round-to-nearest as FFmpeg's
expression; a 4000 x 3 strip gives 454 x 1 instead of a 0-pixel side). Downloaded pictures stay in memory, keyed by
[chat id, message id], until 5 min after the last use (at most 4 and 64 MB, least recently used out first, never on
disk), with their measured size, so a kept picture is neither downloaded nor measured again. A failed download is not
kept; an image-failed conversion (crop or not) removes the photo flag as before and drops the kept picture. Link rules
and bridge/watch-public-img.mjs unchanged. docs/watch-api.md: 'Crop (zoom and pan, 2026-12-10)', src, the 400 cases,
the cache, timings. Checks: in this worktree (no app/node_modules, so the app tests and tsc cannot run here; the worker's full run never reported) the coordinator ran tests/watch-crop.test.mjs, watch-api and watch-public-img: 35 tests, 35 pass (this coordinator again with tests/watch-photo.test.mjs: 41 tests, 41 pass, 0 skipped); the full suite ran on main after the merge (1.0.239 entry); the FFmpeg tests ran (FFmpeg 9.1 on PATH): new
tests/watch-crop.test.mjs (11 tests: crop rules, the measure row, the cache on an injected clock, crops of a
four-colour quadrant JPEG checked by pixel colour, clamping, never enlarged, the cap on noisy crops, EXIF orientation 6:
src 300 x 400 and the rotated top-left quarter is all blue), 3 new route tests in tests/watch-api.test.mjs (400 cases
before any download, src/crop answers, cache reuse, 5-minute expiry, LRU of 4, failed download not kept, image-failed
crop; a real-FFmpeg crop served through the link); `npx --prefix app tsc -p app --noEmit` on main after the merge (1.0.239 entry). Measured
(FFmpeg 9.1, the route function with a stub download, picture kept, median of 7): 4000 x 3000 JPEG of 6.2 MB:
whole picture 184 ms, crop 454 x 454 241 ms (two encodes for its noise), crop 1000 x 750 180 ms, crop 2000 x 1500
186 ms, first request (measure + decode) 355 ms; of 1.1 MB: whole 126 ms, crops 127-133 ms, first 244 ms. Each
answer decodes the whole source again (decoded pixels are not kept). NOT done: no merge, beta, BRIDGE_VERSION bump or
bridge restart (coordinator); CLAUDE.md 'Current state' not updated (the brief excludes that file); no live request
to the bridge, Beeper or his chats; hud-watch not touched; two requests at once for a picture not yet kept both
download it (no shared in-flight download).

2026-12-10 UTC HUD Watch build sideloaded (coordinator; no app or bridge change). hud-watch's newer build replaced
the 60,188 B one in the 2026-12-09 Funnel entry: 60,396 B (hud-watch ea83d77: the 7ac7ac9 changes plus a stricter
photo-URL check), built 2026-12-09 11:51 UTC. The first 12 h watcher ended without the watch (23:53 UTC); a second
one found it at 2026-12-10 07:33:48 UTC, checked the size again before the copy, and hud-watch's tools/sideload.py
copied it to the watch's GARMIN/Apps folder and read it back identical (exit 0). The watch then used the bridge (log:
/api/watch/coding, chats, chat, chat/read, all 200). hud-watch and Eugene (Telegram) told. NOT done: a photo through
Garmin's servers on 443; no public image request from the watch yet (Eugene's next try).

2026-12-09 UTC video skills moved to Eugene's skills repo (coordinator; no app or bridge change). Eugene: the skills
belong in his skills repo, not in loose clones. They are now two plugins there (private repo, commit 8611332):
`video` (eyes, take-one) and `hyperframes` (all nine HeyGen skills; its plugin.json version 0.10.28 is the CLI pin the
launcher reads), byte-for-byte copies at the same upstream commits, each with an UPSTREAM.md (source, commit,
licence, refresh steps). The six junctions in %USERPROFILE%\.claude\skills now point at those copies. Checked after
the move: the launcher still pins 0.10.28 through the junction, Take One doctor 'Ready', `eyes setup` READY. The
clones in the dev folder stay as upstream checkouts (the eyes CLI was installed from one); nothing deleted. NOT done:
the laptop is not linked; the plugins are not installed on claude.ai (marketplace 'Check for updates' is his step).

2026-12-09 UTC video tools installed on the bridge PC (coordinator; no app or bridge change). Eugene asked which of
20 video repos would help; he approved three: Claude Eyes (moritzkremb/claude-eyes a540961, MIT), the HyperFrames skills
(heygen-com/hyperframes 118ede4, Apache-2.0, sparse clone of skills/ only; the repo is 575 MB; CLI 0.10.28, pinned by its
plugin.json) and Take One (talsiach/take-one 7d44ff7, MIT). Clones sit in the dev folder next to this repo, registered as
directory junctions in %USERPROFILE%\.claude\skills: eyes, take-one, hyperframes, hyperframes-cli, hyperframes-registry,
media-use (symbolic links need admin). The skill files were read before registering: nothing harmful; HyperFrames asks
to send usage notes and render feedback to HeyGen, so `telemetry disable` was run and none are sent. Downloads went
through the office download proxy, not the AI tunnel: Eyes' Python wheels (114 MB, installed offline with uv) and the
HyperFrames CLI (into the npx cache). ffmpeg and ffprobe (the Gyan 9.1 build) are hard-linked into
%USERPROFILE%\.local\bin so the tools find them on PATH; Eyes uses a private copy of the bridge's whisper.cpp CPU build
(a whisper-cli.cmd shim) and ggml-base.en. Checked: `eyes setup` READY; HyperFrames `doctor` ok; Take One doctor 'Ready:
the code-only route will run'. Eyes indexed .local/video/lifestyle/out/hud-desk-lifestyle-9x16-narrated.mp4 in 82 s:
15 shots, the narration transcribed, the glasses text read, -15.8 LUFS. NOT done: no HyperFrames or Take One render
yet; HyperFrames' first render downloads chrome-headless-shell 158 (about 100 MB, not on the download proxy's list)
unless HYPERFRAMES_BROWSER_PATH names the installed Chrome; the larger whisper model (large-v3-turbo, about 550 MB) was
not downloaded.

2026-12-09 UTC HUD Watch photos: Funnel moved from :10000 to the standard HTTPS port 443 (coordinator; no beta,
bridge 1.0.237; the only code change is the test-isolation fix at the end of this entry). After Funnel :10000 went on, the watch (Eugene, away from the PC) read chats, sent
a reply and asked for a photo (bridge log: POST /api/watch/chat/photo 200 in 128 ms), and the public listener logged
no request at all: Garmin's image servers never reached :10000 (the only public lines were the coordinator's curl
checks). Garmin forum reports show 404 for most image-proxy failures; none names ports. Next test, the standard
port: `tailscale funnel --bg --https=443 http://127.0.0.1:8789`; config.local.json watch.publicImages.origin is now
the bridge name without a port (backup of the :10000 state in .local/); bridge:restart via the task, health 200
after 1.6 s. A real WhatsApp photo link (POST 200, 4.3 s, 341 x 454, url absolute, no port) through Tailscale's
public Funnel ingress (curl --noproxy with --resolve to the DoH answer): HEAD 200 image/jpeg length 39,247; GET 200
39,247 B (1.9 s); / and /api/watch/chats 404. The same URLs through the shell proxy timed out after 20 s (cause not
checked; no request reached the listener). `tailscale funnel --https=10000 off`: Funnel on 443 only, :8443 still
tailnet only. docs/watch-api.md now gives port 443. NOT done: the photo on the watch through Garmin on 443
(Eugene's next try). Watch build 60,188 B (hud-watch 7ac7ac9: smooth scrolling, full-screen chats, green icon) NOT
sideloaded: the watch was not connected for 4 h; a 12 h watcher waits. Simulator screenshots of that build (mock data
only, taken by the hud-watch session) sent to Eugene's Telegram as one HTML page. Undo: `tailscale funnel
--https=443 off` and remove watch.publicImages.
Found while checking these notes: tests/watch-api.test.mjs 'watch gate applies to preflights ...' failed 8 of 8 runs.
createBridge defaulted watchConfig to the live config.local.json, so once watch.publicImages was set (after the
1.0.237 test run) every test bridge and script read it and tried to bind 8789 (busy under the running bridge),
logging a bind failure that broke that test's log-format check. Fix (coordinator, bridge/server.mjs, 2 lines):
watchConfig defaults to null and only the bridge's own start passes local.watch ?? config.watch, as startReader and
warmCaches already do. WATCH_TEST_FFMPEG set: npm test 1,449 tests, 1,447 pass, 2 skipped, 0 fail. bridge:restart:
health 200 after 1.6 s, 127.0.0.1:8789 owned by the new server, and a fresh real link HEAD 200 (39,247 B) through
the other Funnel ingress address. No beta: the live bridge behaves the same; BRIDGE_VERSION stays 1.0.237 and the
next release carries the change.

2026-12-09 UTC beta 1.0.237 (bridge 1.0.237, app unchanged): coordinator reviewed and merged worker watch-public-img
(Cursor, merge 43c3500; review sent back two fixes, 68dfc6b: the 429 path no longer records a hit per refused
request, so a flood cannot grow the list; the suppressed-refusal line carries the real count). A first Codex start
(watch-funnel) never received its prompt (Orca updated itself mid-start; Codex at 9% of its weekly limit); stopped,
nothing committed. Merged tree and after the release edits, WATCH_TEST_FFMPEG set: npm test 1,449 tests, 1,447 pass,
2 skipped, 0 fail; app build passes. beta:update: 1.0.237 on beta, 765,601 B; 1.0.233 still In Review.
Eugene approved Funnel :10000 directly (2026-12-09, after the hud-watch session's report). config.local.json gained
watch.publicImages {port 8789, origin the bridge name on :10000} (backup in .local/). bridge:restart via the task,
health 200 after 1.6 s; bridgeVersion 1.0.237; 127.0.0.1:8789 owned by the bridge server, 404 for /, /healthz,
/api/watch/chats and an unknown token. `tailscale funnel --bg --https=10000 http://127.0.0.1:8789`: :10000 Funnel
on, :8443 still tailnet only. Public DNS (Cloudflare and Google DoH through the proxy) answers Tailscale's Funnel
ingress for the name. Live check through that ingress (curl --resolve, around the proxy, which refuses CONNECT to
ports other than 443): a real WhatsApp photo link (POST 200, 3.8 s, 255 x 454, url absolute on :10000) -> HEAD 200
image/jpeg length 20,022 without spending a fetch; GET 1-3 200 20,022 B (1.7-3.4 s); GET 4 404; :10000 /api/watch/
chats, /healthz, /api/watch/img/../chats 404; :8443 not reachable there. Log lines name /api/watch/img/* and the UA
only. Worktrees watch-api, watch-paging, watch-photos, watch-public-img and the empty watch-funnel removed through
Orca with their branches (all merged, clean, no junctions). NOT done: the photo on the watch through Garmin's
servers (Eugene's next try; watch build 57,068 B from hud-watch 4a316e6 sideloaded 2026-12-09). Undo:
`tailscale funnel --https=10000 off` and remove watch.publicImages.

2026-12-09 UTC worker watch-public-img (Cursor; NOT merged, no beta, no bridge restart, no Funnel, no config.local
change): public image-only listener for HUD Watch chat photos. Cause of the live 404: Garmin's servers fetch
makeImageRequest and cannot reach the tailnet-only bridge. Bridge: `watch.publicImages: { port, origin }` (off by
default) starts a second node:http server on 127.0.0.1 only for GET/HEAD `/api/watch/img/<token>`; absolute `url` from
POST `/api/watch/chat/photo` when it is up; HEAD peeks without spending a fetch; ~60 req/min then 429; private-host
gate refuses `tailscale-funnel-request` (any value); docs/watch-api.md Funnel command
`tailscale funnel --bg --https=10000 http://127.0.0.1:<port>` (placeholders). npm test / app tsc / app build: see the
worker report. npm test 1,447 / 1,444 pass / 3 skipped / 0 fail; app tsc and build pass. NOT done: merge; beta;
Eugene confirms then coordinator turns Funnel on and sets config.local.

2026-12-09 UTC coordinator: lifestyle sound closed (Eugene: v4 'it's fixed'). Cause: level (v4 music-only -10 LUFS vs
v3 -14), not the AAC encoder (v3 already used aac_mf and PCM) and not the resampler (default swr vs soxr: -96 dB or
less below 16 kHz). Worker vp-aac stopped, its worktree and branch removed with the uncommitted work (his call;
video-pipeline main unchanged at 6fbc700). The .mov files deleted (he heard no difference from the .mp4; the WAV
masters are kept). Upload: the .mp4 files. NOT done: YouTube upload (his).

2026-12-09 UTC coordinator: lifestyle masters v4 at 44.1 kHz with no resampling (Eugene: v3 still lossy on studio
headphones); music-only = the decoded MP3 at -1 dB (A/B with the plain MP3 decode: identical within 1 LSB at 24-bit).
The narrated version's voice is ElevenLabs 128k mono MP3 (the connector's format). Cleanup at his request: worktrees
cafe-swipe and video-tour removed through Orca (leftovers archived in .local/worktrees/), branches deleted; the old
phone-mirror-reader folder removed after closing its leftover shell; 145 test sandboxes (hud-export-test-*,
hud-reader-folders-*, 146 KB) beside the checkouts deleted. Left: the watch-* worktrees (the HUD Watch session's) and
video-pipeline vp-aac (worker still running). NOT done: his listen.

2026-12-09 UTC coordinator: lifestyle masters v3 from the original MP3s (Eugene: 'it lost bass ... not recoverable').
Null tests: the loss was ffmpeg's native AAC encoder in the .mp4 (null -23 dB, -33 dB below 250 Hz), not the edit.
Now float throughout, 24-bit WAV masters, .mov with PCM for upload (music-only nulls -127.9 dB vs the original;
narrated bed -124.5 dB between lines) and .mp4 with Windows aac_mf 320k (null -32.8 dB). Worker vp-aac (Claude) started
in video-pipeline to add an AAC encoder choice (aac_mf). Previews sent. NOT done: his listen; vp-aac review/merge.

2026-12-09 UTC coordinator: lifestyle mix v2 (Eugene: v1 'lacks bass, narrow', both versions). Measured v1: no
change to spectrum or width anywhere in the chain; the causes were level (music-only -16 LUFS vs the source's -9) and,
narrated, the whole bed 15 dB under the voice. v2: music-only -14 LUFS; narrated: louder bed (-17 LUFS) and only the
mid channel above ~200 Hz ducked under the voice (bass +4 dB, much wider than v1). Details: docs/video/
storyboard-lifestyle.md 'Sound'. v1 kept in music/v1/. Previews sent. NOT done: his listen.

2026-12-09 UTC Eugene: leave the raw '**' in the store AI answer ("no one will notice"): the lifestyle video keeps
it, no fix worker started; recorded under TODOS.md known limitations.

2026-12-09 UTC coordinator: narrated lifestyle cuts remixed on Jonas Blakewood 'Background Music' (Pixabay 618629)
at Eugene's request (Product Launch has too many percussion beats under the voice): from 6.089 s, one 8-bar jump
back (36.200 -> 18.421 s), natural ending on the end card; same lines, placements and ducking; -15.5 LUFS, peak
-0.9 dBFS. Music-only cuts unchanged (sha1 of mix-music.wav and both -music.mp4 checked before/after). Preview sent.
NOT done: his listen.

2026-12-09 UTC coordinator: lifestyle sound. Music-only and narrated versions of both joined cuts (72.27 s):
Pixabay 'Product Launch' (630803; Eugene's pick, 0-20 s only) as 0-16.7 s then a 2-bar loop (10.335-16.735 s),
-16 LUFS; narration in ElevenLabs Noah (eleven_v4, 9 lines, about 540 credits), each line inside its own shot, music
ducked under it. Lines, placements, levels: docs/video/storyboard-lifestyle.md 'Sound'. Previews sent to Eugene.
Checked: every line ends before its shot's crossfade; the narrated track differs from the music-only one by voice
level on line 1 and is 6 dB quieter between lines; -15.6 LUFS, peak -1.0 dBFS. NOT done: his listen; YouTube upload
(his); the raw '**' in the store AI answer (an app bug, waiting on his choice).

2026-12-09 UTC coordinator merged worker cafe-swipe (no beta; app unchanged): the lifestyle cafe POV and the
test 'phone preview turns Coding answer pages' merged. The worker's app/src/main.ts edit (a `s.kind === 'text'`
guard and comments in turnGlassPage) was NOT merged: the new test passes on main's app code unchanged, so a swipe
on the phone's glasses preview already paged Coding answers (they open through openReader, so `s.reader` is set).
The worker's first report ('a Coding answer returns false') was wrong, and the coordinator's question to Eugene
('add swipe to Coding') rested on it; he chose to add it, and nothing needed adding. Checked frames: 3.50 s Pg1/3
(hand at the phone), 5.20 s Pg1/3, 5.40 s Swipe badge + Pg2/3. NOT done: music; his check of the cut.

2026-12-09 UTC worker cafe-swipe widened (Cursor; NOT merged, no beta): Eugene chose ADD SWIPE PAGING TO CODING
ANSWERS. App: `turnGlassPage` documents and guards Coding/Email/Messaging/AI Chat text readers
(`s.kind === 'text' && s.reader && !s.voice` → `flipReader`; same path as PageDown and ring SCROLL). Phone strip
tap stays a no-op; list/image/share/comparison behaviour unchanged. Hint `glassesSwipeHint` already always under
the strip (nine languages; no string change). store/features.md and README unchanged (1.0.170 already says
whatever the glasses show). Test: `phone preview turns Coding answer pages...` in tests/ui.test.mjs. npm test
1,443 / 1,441 pass / 2 skipped / 0 fail; app tsc and build pass. Cafe POV re-recorded with the app change
(10.0 s, 19 glasses frames; swipe badge at 5.204 s; g00017 Pg1/3 → g00018 Pg2/3 at 5.251 s). Lifestyle rebuild:
cafe POV 10.13 s; joined 16x9 and 9x16 72.3 s each. Report frames out/cafe-swipe-frames/: 16x9-at-swipe-5.20.jpg
(Pg1/3), 16x9-after-swipe-5.40.jpg (Swipe + Pg2/3). Email/Messaging/AI Chat answers page on the same one-line
path (harmless). NOT done: merge; beta (coordinator); music; his check.

2026-12-09 UTC worker cafe-swipe (Cursor; NOT merged, nothing published): cafe POV hand-sync to Eugene's tap+swipe
clip `pov-1-cafe.mp4` (~10.03 s, measured on `source-720p/pov-1-cafe.mp4`: typing until ~3.2 s, tap contact ~3.50 s,
swipe R→L ~5.10-5.35 s). Phone glasses preview: tap no-op (no Tap badge); swipe left pages a Coding answer
(`openReader` → `flipReader`); simulator drives ring-down at 5.20 s with a Swipe badge, Pg1/3→Pg2/3. Fixture:
lifestyle long answered Nightly sync (c90e12), 2+ pages. POV plays once (`once`+`realtime`, hold last frame; no loop).
Switch: `CAFE_PHONE` in make-video.mjs L1. Rebuilt both cuts (joined 72.3 s each). Cafe POV 10.13 s. Report frames
(out/cafe-swipe-frames/): 16x9-tap-3.50.jpg, 16x9-after-swipe-5.40.jpg (and 9x16 twins). npm test 1,442 / 1,440 pass /
2 skipped / 0 fail. NOT done: merge; music; his check; public push.

2026-12-08 UTC beta 1.0.236 (bridge 1.0.236, app unchanged): coordinator reviewed and merged worker watch-photos
(Claude, merge 5039e95): chat messages carry photo: true; POST /api/watch/chat/photo answers a one-time
/api/watch/img/<token> link (128-bit, 60 s, 3 fetches, memory only) to a JPEG within 454 px and 60 KB; the link
needs no Authorization (Connect IQ makeImageRequest cannot send one) but passes the private-host gate first; the log
names /api/watch/img/* only. Review: gate order checked in handleWatch (host gate, then the link, then the key for
every other route). Merged tree and after the release edits, with WATCH_TEST_FFMPEG set: npm test 1,442 tests,
1,440 pass, 2 skipped, 0 fail; app tsc and build pass. beta:update: 1.0.236 on beta, 765,603 B; 1.0.233 still In
Review. bridge:restart via the task, health 200 after 1.6 s; bridgeVersion 1.0.236. Live, read-only, through the
tailnet origin (statuses and sizes only): one WhatsApp photo -> 200 in 7,079 ms (Beeper download + conversion),
424 x 454; the same request without a key 401; the link served image/jpeg 29,404 B three times (1-3 ms), the 4th
fetch 404. NOT done: the photo on the watch itself (hud-watch build 710b748; the 9.3 simulator's makeImageRequest
makes no request); the 7 s first answer is long for a watch.

2026-12-08 UTC worker watch-photos (Claude; branch eugene8080/watch-photos, NOT merged, no beta, no bridge restart): HUD
Watch can open a chat photo (Eugene compared Garmin's WhatsApp app: 'Photo - Select to view'). Contract in
docs/watch-api.md. (1) GET /api/watch/chat: `photo: true` on a message with an image the glasses' path can fetch (absent
otherwise; text unchanged). (2) POST /api/watch/chat/photo {id, msg} (watch key or pairing token): reads the asset from
Beeper (read only, 25 MB), converts it before answering (bridge/watch-photo.mjs), answers {url: '/api/watch/img/<token>',
w, h}; 404 photo-unavailable, 503 images-unavailable (checked before the download), 502 image-failed (that message then
loses its flag until a restart). (3) GET /api/watch/img/<token>: no Authorization (Connect IQ makeImageRequest cannot send
one), private-host gate first (403, no fetch spent); token 128 random bits base64url, 60 s from the answer, 3 fetches, 8
live, memory only; image/jpeg, no-store. (4) The log names '/api/watch/img/*' and `bytes=`, never the token. Conversion:
FFmpeg stdin only, the image demuxer whitelist plus webp_anim, -max_pixels 100 M, decoded once to RGBA within 454 x 454
(never enlarged), transparency over black, then mjpeg from the raw pixels: quality 2 to 31, then size 1 to 0.35, until
61,440 bytes; every APPn and COM segment removed, one plain JFIF APP0 written. Measured with FFmpeg 9.1 (not on this
PC's PATH): a 3000 x 2000 noise JPEG 223 ms (454 x 303, 51 KB), a 4.5 MB photo-like JPEG 146 ms, a GIF 87 ms. Found:
FFmpeg 9.1 applies a JPEG's EXIF orientation from stdin (orientation 6: 303 x 454 out); bridge/image.mjs (the glasses'
chat picture) refuses an animated WebP sticker because its whitelist lacks webp_anim ('Format not on whitelist'), not
changed here. Checks: npm test 1,442 tests, 1,436 pass, 6 skipped (3 need FFmpeg on PATH), 0 fail; again with
WATCH_TEST_FFMPEG set to that FFmpeg: 1,439 pass, 3 skipped, 0 fail; app tsc and build pass (app/node_modules installed
offline from the npm cache). NOT done: coordinator merge, beta, bridge restart; a live check with a real chat photo; the
watch side (hud-watch); CLAUDE.md 'Current state' (the brief limits this worker's files).

2026-12-08 UTC worker video-lifestyle, part 3 (Claude; NOT merged, nothing published), coordinator review of e970b4e:
(1) plane POV: the book no longer opens on Project Gutenberg's licence header; the online setup jumps it once through
its Contents to 'I. A SCANDAL IN BOHEMIA', so offline it opens on its printed contents, then Hold, Contents, the list,
'I.', 'To Sherlock Holmes she is always *the* woman.' (POV 14.9 s, was 16.5 s). (2) plane wide: the panel moved upper
right over the aisle and overhead bins with the backing (about 47 px clear of his face at 1080p; 9:16 keeps his head
left of it). (3) placement: positions tuned for one picture (`panel.fit` in scripts/make-video.mjs) apply only to that
file (name and SHA-1 prefix); any other picture or clip gets the default (panel upper right, 9:16 crop at 36 %), the
layout the prompts ask for. (4) sources by exact name only (wide-N-<slug>, pov-N-<slug>, still-N-<slug>), or the still a
situation names: Eugene's final cafe still is still-1-cafe_v2.jpeg, used by that name (his files are not renamed or
copied), with the default placement (panel upper right in front of his gaze, backing over the bright windows); other
files in the folder are drafts and never used. (5) logo: the Even Hub icon store/icon/hud-desk-icon.png,
nearest-neighbour whole-number scaling only, 240 px above 'HUD Desk' on the end card and 96 px in the first shot's
corner opposite the disclaimer, fading out after 3 s. Rebuilt both cuts once. NOT done: his Higgsfield clips; music;
merge.

2026-12-08 UTC worker video-lifestyle, part 2 (Claude; NOT merged, nothing published): the wide shots get a floating
display (Eugene): the REAL glasses frames of that situation's recording, black keyed out (screen blend), green glow, a
slight perspective turn, screen-locked, fading in at 0.7 s; 16:9 about 35 % wide beside the head, 9:16 half the width at
the top. It plays the capture live (cafe: list, question, options; plane: the article; couch: chat, Listening; store:
Tap to send, Thinking, the answer appearing). Eugene's four AI stills (still-N-<slug>.jpeg) are the wide shots until his
clips exist: 4.8 s Ken Burns push-in, lanczos. Panel on the side he faces, opposite his head (Eugene): cafe, couch,
store upper right; plane upper left (head right of centre, faces the window). A 40 % dark backing with a slight blur
where the area is bright or busy (decided per shot). A clip whose camera travels over 3 % of the frame gets no panel and
is named in out/report.json (no clip yet; checked on test clips: static 0 %, a pan 18.8 %, a 5 % push-in 2.1 %).
Composition line added to every wide prompt in docs/video/lifestyle-shots.md. The reference/ folder and Even's marketing
images are not used. NOT done: Eugene's Higgsfield clips; music; merge.

2026-12-08 UTC worker video-lifestyle (Claude; branch eugene8080/video-lifestyle, NOT merged; nothing published, no music):
lifestyle video of HUD Desk, four situations, each an AI wide shot then the real glasses display over an AI first-person
clip (docs/video/storyboard-lifestyle.md; prompts docs/video/lifestyle-shots.md). Recorded in the G2 simulator with the
store fixture (STORE_VIDEO=1, STORE_LIFESTYLE=1, invented data): L1 cafe (j/Enter open Claude Code's question, two taps
answer it, r + typed follow-up, Enter, Enter: 'Sent'), L2 plane (Reader with the PC unreachable: '[Web|On phone]',
'[EPUB|On phone]', the 1897 article, the Sherlock Holmes contents, 'I. A SCANDAL IN BOHEMIA', 'Read from the phone'),
L3 couch (Sam's chat, hold to talk, Whisper's text, tap: 'sent'), L4 store (New chat, Ollama, hold to talk, the local
answer). Local AI only: yogurt answer from qwen4-35b-a3b-ctx128k through the bridge's AI Chat code, web off; the first
question was refused by the plausibility check (a protein line said ~6.5 g), the clearer second passed (protein ~9-10 g,
sugar ~3-5 g per 100 g). Found: the Coding options list is a firmware list; in the simulator the keyboard's arrows and
Enter reach the app but do not move or pick in it (the ring's swipes and taps do). Built with placeholders (black name
cards, the tour's blurred conference-room clip): 16:9 and 9:16, 9 shots each, joined 81.9 s with 0.3 s crossfades, silent.
NOT done: Eugene's 8 Higgsfield clips (waits on him); music (coordinator); merge.

2026-12-08 UTC beta 1.0.235 (bridge 1.0.235, app unchanged): coordinator reviewed and merged worker watch-paging
(Cursor, merge 8c1ff4e): GET /api/watch/coding/thread wraps lines at 80 at word boundaries instead of clipping,
takes n=1-40 (default 12) and pages back with an opaque `older`/`before` cursor (source offset + segment +
fingerprint; 409 cursor-expired, 400 malformed). Merged tree and again after the release edits: npm test 1,433
tests, 1,430 pass, 3 skipped, 0 fail; app tsc and build pass. beta:update: 1.0.235 on beta, 765,604 B; 1.0.233
still In Review. bridge:restart via the task, health 200 after 1.6 s; bridgeVersion 1.0.235. Live, read-only,
through the tailnet origin with the watch key (sizes and times only): n=41 -> 400; six Coding sessions, n=40:
sessions with screen text give 40 lines with older pages (313, 146, 38 and 23 source lines; 5 ms to 1.2 s). The
session waiting on a question (s=ask) gives 10 lines and no older page: its screen read is empty (the menu covers
it) and /api/history holds 6 lines (529 characters). The route now reads /api/history on every call (about 0.7 s
when not cached). NOT done: more context for an ask session (TODOS.md); the watch side of paging (hud-watch).

2026-12-08 UTC worker watch-paging (Cursor; branch eugene8080/watch-paging, NOT merged, no beta, no bridge restart): GET /api/watch/coding/thread wraps source lines at 80 characters (word boundaries; hard-split only for a word longer than 80) instead of clipping with …; `n` query 1–40 (default 12 for old watches); `older` / `before` page backward with a source-anchored cursor (409 cursor-expired on /clear-style reset, 400 for a bad cursor); pages continue into saved history when it ends with the screen text. docs/watch-api.md updated. Fixtures only. NOT done: coordinator merge / beta / bridge restart; hud-watch already builds against the contract in parallel.

2026-12-08 UTC worker site-video (Cursor; branch eugene8080/site-video, NOT merged, no push): click-to-load 4-minute tour
on the home page after the hero ('Watch the 4-minute tour', local poster site/img/video/tour-poster.jpg from the 1.0.233
tour mp4 at 1.5 s, iframe to youtube-nocookie only after play; link to the 57 s short). Privacy 'This website' sentence in
store/privacy-and-terms.md + npm run site:privacy (Even Hub PDF not rebuilt). Tests in tests/site.test.mjs; docs/website.md.
NOT done: coordinator merge; site push (needs Eugene's OK); Even Hub description line.

2026-12-08 UTC: Eugene uploaded the promo videos to YouTube (channel QuietSignal): tour https://www.youtube.com/watch?v=HtZRN_1xOh0, short https://youtube.com/shorts/ftVVKovQjOQ; both
answer YouTube oEmbed (public or unlisted). Content ID claim on the music ('Launch Mode', VelarioMusic: the Pixabay
track registered by its artist): YouTube shows no impact on reach and no strike; left as is. Links added to README.md and
store/reddit-reader-post.md (Reddit body and Discord text). Website embed: worker site-video (below). NOT done: Even Hub
description line (after 1.0.233 is approved, not during review).

2026-12-08 UTC: promo video of 1.0.233 DONE (Eugene: 'looks good i think it's ready for release'). Worker video-tour
(Claude, e4f78fe) merged: scripts/make-video.mjs, scripts/video-compose.py, scripts/video-assets.mjs, store-preview
fixture additions, docs/video/storyboard-1.0.233.md and narration-1.0.233.md. Outputs (gitignored, kept in the main
checkout at .local/video/1.0.233/): tour 3:59 1920x1080 (narrated, silent, and -music), short 0:57 1080x1920 (and
-music), 30 scene clips + clean copies + .srt + .mp3 and order.txt for hand editing, 8 short clips, contact sheet.
Sources: simulator store fixture (invented data), Eugene's cleaned sharing captures 50-56, the 1897 public-domain article,
The Adventures of Sherlock Holmes (Project Gutenberg EPUB, public domain), Eugene's own conference-room clip (levelled by
1.7 degrees, blurred). Narration: ElevenLabs voice 'Noah - Confident Canadian Narrator' (9hb1f7xQcMLB90qbYSY3, Eugene's
choice; the first take in 'Jacob L.' was withdrawn), model eleven_v4, about 2,050 credits per full take. Music: Pixabay
'Electronic Corporate' by orvien (pixabay.com/music/corporate-electronic-corporate-612068/, Pixabay Content License, no
credit required; 3:02, looped once with a 4 s crossfade at about 2:58), mixed by the coordinator only into the joined
videos: voice about 14 dB above the music while speaking (sidechain ducking), fades at both ends. NOT done: posting
(Eugene's; after Even approves 1.0.233, Day 1-2 per store/reddit-reader-post.md); a YouTube Content ID check of the track.

2026-12-08 17:58 UTC worker video-tour (Claude; branch eugene8080/video-tour, NOT merged; no beta, no upload, no post): a
promotional video of 1.0.233 from the official G2 simulator with the store fixture. Committed: scripts/make-video.mjs (scene
list and recording: the simulator's automation API for touchpad input and glasses frames at about 8 ms each, CDP for keys and
the phone WebView screencast), scripts/video-compose.py (clips), scripts/video-assets.mjs (local AI answers, the book),
scripts/store-preview.mjs video mode (STORE_VIDEO=1: the 1897 article new in Clipped, a voice note from 'Jo', the
public-domain book in the PC library, a longer invented ferry story; sends, shares and choices answer ok and go nowhere; also
api.diagPage, missing since the page-limits worker and fatal when the simulator rejects a page; prefs value 'none' resets a
saved choice), docs/video/storyboard-1.0.233.md, docs/video/narration-1.0.233.md. Outputs in .local/video/ (gitignored): 30
scene clips in scenes/ (each NN-module-slug.mp4 with captions and narration, -clean.mp4 with badges only and silence, .srt,
.mp3), order.txt (scene 03 left out as a repeat, '# ' line), hud-desk-1.0.233-tour.mp4 and -tour-silent.mp4 239.5 s (1920x1080,
30 fps, H.264 High, AAC 48 kHz; joined with -c copy), hud-desk-1.0.233-short.mp4 56.6 s (8 clips in scenes-short/, 1080x1920,
captions only), hud-desk-1.0.233-contact-sheet.png. Look per Eugene: green light added over his blurred conference-room clip
(no lettering readable), gesture badge per input, one caption per step, glasses scaled 3x/2x nearest neighbour (the short
1.875x smooth). Pacing: after each input at most about 2 s of waiting is kept; nothing sped up. Narration: the coordinator's
ElevenLabs clips (voice Noah; the first voice was withdrawn by Eugene and every clip made with it deleted), each line 0.3 s in
and ending at least 0.5 s before its clip ends (checked: silent below -90 dB there), peaks -4.5 dB. AI output is local only:
the 'Summarize this article' answer from Ollama qwen4-35b-a3b-ctx128k through bridge/ai-chat.mjs createAi (14 s), three
transcripts from local whisper.cpp of Windows speech WAVs, the book through bridge/reader-epub.mjs. Found: digit keys do not
answer a Claude question (the options are a list; narration 19 corrected); the simulator keeps its long-press menu open
across page loads; the app keeps the last module, Reader tab, Extra dimming and library folder across loads (the scenes reset
them); the box diagram breaks in Helvetica 17 (scene 20 uses Terminus 6x12). npm test: 1419 tests, 1416 pass, 0 fail, 3
skipped. NOT done: no music (Eugene adds it at the end); the coordinator's review and merge; Eugene's check of the videos.

2026-12-08 UTC beta 1.0.234 (bridge 1.0.234, app unchanged): coordinator reviewed and merged worker watch-api
(merge 19e3755). Review: the watch key is awaited (`await authorized(req)`), checked only on `/api/watch/*`, after
the private-host gate; chat-voice.py's new language check keeps the configured chat default (beeper.mjs already
limits it to yue/auto/zh). Merged tree and again after the release edits: npm test 1,429 tests, 1,426 pass, 3
skipped, 0 fail; app tsc and build pass. beta:update: 1.0.234 on channel beta, 765,609 B; 1.0.233 still In Review
(untouched). Prototype build restored. bridge:restart: the task did not start it (session 1 Down, session 3
Active), started in this session, health 200 after 2.1 s; bridgeVersion 1.0.234. Live through the tailnet origin
(read-only GETs): /api/watch/hello without a key 401, wrong key 401, pairing token 200 with coding, chat,
transcribe true and langs en, yue, auto; /api/watch/summary 200, 51 bytes. Through 127.0.0.1 the watch routes
answer 403 private-route, as mail and chat do. Watch key made with `npm run watch:key -- new`, written straight
into hud-watch's gitignored config.local.json (never printed); with it: /api/watch/hello and /api/watch/coding
200; /api/capabilities, /api/threads, /api/chat/list, /api/mail/threads, /api/reader/list, /api/ai/chats 401.
Store what's new now names 1.0.234 (bridge only); the 1.0.233 public note stays in docs/release-notes/v1.0.233.md.
NOT done: any request from the watch itself (Garmin Connect path) or a dictation from the watch: they wait on the
hud-watch sideload (Eugene) and on Connect IQ 6.0.3 for the microphone (the fenix847mm device file is still 6.0.2;
his watch runs firmware 24.20, CIQ level not yet read). Connect IQ SDK 9.3.0 installed 2026-12-08 at
%APPDATA%\Garmin\ConnectIQ\Sdks (download through EYWFS/JDownloader, zip size = server Content-Length).

2026-12-08 UTC worker watch-api (Codex): added the private HUD Watch API v1 and hash-only `watch:key` command.
Coding, Beeper and dictation use the existing bridge paths. English follows the phone's voice setting and
Cantonese/automatic detection use local FunASR. Fixture HTTP checks include key rotation and scope, host and
menu gates, UTF-8 limits, the summary deadline, and FFmpeg-generated Ogg Opus and WAV. App type check and
production build passed. Full `npm test`: 1,429 tests, 1,426 passed, 3 skipped, 0 failed, including all 10
watch tests. NOT done: the watch simulator and hardware checks, live Coding/Chat writes, or the
coordinator's merge, version bumps, beta upload and restart. Contract and compatibility details in docs/watch-api.md.

2026-12-08 UTC: HUD Watch started (Eugene approved the plan): a Garmin Connect IQ app (tactix 8 = Connect IQ device
fenix847mm) for WhatsApp and Coding approvals with voice dictation, in a separate private repo `hud-watch` (Claude
session there, from its docs/handover-2026-12-08.md). The bridge part stays HERE: worker `watch-api` (Codex, child
worktree, dispatch ctx_ab47b4da1a80) builds `/api/watch/*`, a watch key that opens only those routes, and Ogg Opus
transcription, per the draft contract in hud-watch docs/bridge-contract.md; it publishes the final contract as
docs/watch-api.md. Basis checked 2026-12-08: Connect IQ API 6.0.3 (SDK 9.3) added `Toybox.Audio.Capture` and lists the
fēnix 8 47/51 mm incl. tactix 8; this PC has SDK 9.2.0, whose fenix847mm file says CIQ 6.0.2. NOT done: merge, beta,
bridge restart (coordinator, after the worker reports); SDK 9.3 install and watch firmware update (Eugene).

2026-12-08 16:15 UTC: Eugene SUBMITTED 1.0.233 for public review, entered in the Even Hub campaign 'Create with Even
Hub: Daily Utility', track Routines (entry text: the coordinator's draft; read-only now). `evenhub ls`: 1.0.233 In Review
(channel beta), 1.0.199 Published public. Listing: description store/description.txt (1,810 characters), tags claude,
codex, email, chat, news (he swapped 'message' for 'news'), the 8 shots of store/screenshots/portal-1232/. Campaign
facts (rules page 2026-12-04, terms PDF 2026-11-20 he saved): organizer Hong Kong Even Realities Limited; up to 3 x USD 500
per track; the entered version must be PUBLISHED (not only approved) before 21 Dec 2026 00:00 GMT+8, no grace period;
usage window 7-20 Dec counts 30%; results 3 Jan 2027; winners give payment details by 6 Jan; terms: non-exclusive
licence only to judge/administer, publicity only on accepting a prize. NOT done: Even's approval; his 'Publish to Even
Hub' after approval (before 21 Dec); then GitHub release v1.0.233 and his Reddit/Discord posts.

2026-12-08 UTC beta 1.0.233: the 1.0.232 app with the public note. Eugene had the 1.0.232 listing ready to submit; the
1.0.232 build carries its beta note ('If the glasses refuse a page ...') and Even Hub keeps the note with the build (the
1.0.171 and 1.0.178 precedent), so 1.0.233 = the same app re-uploaded with the 'new since 1.0.199' note (444 characters,
store/features.md and store/listing.md). App only; BRIDGE_VERSION stays 1.0.232. Release notes draft renamed
docs/release-notes/v1.0.233.md; Reddit/Discord drafts say 1.0.233. Checks: tsc clean; npm test 1419 tests, 1417 pass,
0 fail; beta:update RC 0, `evenhub ls`: 1.0.233 Private, channel beta, its note 'new since 1.0.199'; app build RC 0.
NOT done: his submit of 1.0.233.

2026-12-08 UTC: portal set for 1.0.232 rebalanced (Eugene: 'your screenshots are reader heavy. you need to show all of the
capabilities'). store/screenshots/portal-1232/ now: 01 coding with translation, 02 Reader Feed, 03 the 1897 full
article, 04 email, 05 messaging with translation, 06 pictures (AI Labels), 07 AI Chat, 08 voice tap-to-send; byte-
identical copies of existing captures (portal/ from 1.0.145 and the new Reader ones). Out: the architecture page, the
older invented article, Clipped list, headlines, PC Library, the engine list. store/gallery.html and store/listing.md
list the new set. NOT done: his upload and submit.

2026-12-08 UTC: WEBSITE PUBLISHED with Eugene's OK ('ok looks good'). Merged eugene8080/store-1232 in full (d1062a4: module
tabs, Reader text, 'Send to HUD Desk' with his 7 real sharing captures 50-56 cleaned by the coordinator, the demo
article link, store/screenshots 12 and 24 recaptures, gallery and post updates); site/ checked identical to the branch
(old site/img/glasses 12 and 15 removed as on the branch). npm test 1419 tests, 1417 pass, 0 fail. His Even Hub texts
(what's new 444 characters, description 1,810) and the screenshot folder were sent to his Telegram. NOT done: his Even
Hub submit of 1.0.232; after approval GitHub release v1.0.232 (docs/release-notes/v1.0.232.md) and his posts. Deploy: the push's pages run
48098034741 failed (GitHub fault, as with the demo page); a fresh workflow_dispatch run 48098173562 succeeded. Live
check: home, demo page, site.js, style.css and the share images answer 200; the home page has the tabs, 'Send to HUD
Desk' and 'Ctrl+1 to 6'.

2026-12-08 UTC worker store-1232 sharing captures (Claude; branch eugene8080/store-1232; NOT merged, nothing pushed or published): Eugene's real
captures of sharing the demo page (cleaned by the coordinator) are in `store/screenshots/` as 50-56 (`50-share-android-menu`, `51-share-android-sheet`,
`52-share-android-added`, `53-share-chrome-button`, `54-share-chrome-menu`, `55-share-chrome-bookmark`, `56-share-android-bookmark`); the site's copies (all but 50)
are in `site/img/share/` (the 576x288 glasses-copy test covers only `site/img/glasses/`). New: 'Send to HUD Desk' section in `store/gallery.html`; 'Send to HUD
Desk: three ways in' in the site's Reader tab (Android share sheet 51/52, extension 53/54, bookmark 56/55 with the local-network line); Reddit post screenshot list
and Discord attachments (51, 53, 52); `store/listing.md` checklist marked done; `docs/reader.md` notes the local-network prompt (from his captures; Chrome does not
document it for a tailnet address). Checked the images by eye: no bookmarks bar, profile picture, other tabs or PC address. Captions checked against docs/reader.md
(share target installs from Chrome's menu; the extension's button copies the page you see, badge OK, context menu). NOT done: the 'Send page' wording in the old
checklist was replaced by the real menu text 'Send this page to HUD Desk'; no site push; 50 stays out of the website (weight; optional).

2026-12-08 UTC worker store-1232 follow-up (Claude; branch eugene8080/store-1232; NOT merged, nothing pushed or published): Eugene: the listing
lacks screenshots of sharing from Android and Chrome (extension and bookmark). Main (97e5093, 1.0.199 public) fast-forwarded into the branch; main had
left out `site/` and the review-fix versions of `store/screenshots/12-reader-list.png` and `24-keys.png`, so those were restored from fa95d71 (the
site tabs and Reader text are therefore on this branch only). Added: `site/demo/is-there-a-santa-claus.html` (the 1897 editorial, verbatim as the fixture,
NewsArticle JSON-LD, the GoatCounter tag, the demo note) linked from the Reader tab ('Try it: share this page to HUD Desk'); `tests/demo-article.test.mjs`
(the bridge's own reading of that file as a shared link and as a page posted by the bookmark or extension: whole text, headline as title, ready, engine
readability / browser); the capture checklist in `store/listing.md` (files 50-53, steps, where they go). NOT done: the four real captures (Eugene's phone
and desktop Chrome; the site must be live first), image slots for them, a site push (needs Eugene's OK).

2026-12-08 UTC: demo article page published ALONE (Eugene chose 'Demo page only' for the sharing screenshots; the
website itself stays held until it goes live once with them). From branch eugene8080/store-1232 (4ff633b):
site/demo/is-there-a-santa-claus.html (the 1897 editorial, public domain; nothing on the live site links to it yet),
the additive site/style.css rules it needs (tab and demo classes appended; the live index.html uses none of them),
and tests/demo-article.test.mjs. npm test 1419 tests, 1417 pass, 0 fail. NOT done: Eugene's captures 50-53 on that
page; then the coordinator adds them and publishes the whole site with his OK. Deploy: the push's pages run failed
('No artifacts named github-pages', a GitHub timing fault); its re-run failed on 2 artifacts; a fresh workflow_dispatch
run succeeded; the page answers HTTP 200 with its h1, the home page still 200. Link sent to his Telegram.

2026-12-08 UTC 1.0.199 PUBLIC + GitHub release v1.0.199. Eugene: 'version 1.0.199 is already alive no need to
withdraw'; `evenhub ls`: 1.0.199 Published, channel public (1.0.178 and 1.0.171 Approved, no channel). GitHub release
v1.0.199 created (tag at cebe783, the 1.0.199 release commit; Latest; v1.0.171 no longer Latest), asset
hud-desk-1.0.199.ehpk = `evenhub download 1.0.199` (721,041 B, sha256 f9b32e74c443fffa280db9e91ab8f22f6effb01f8b865c907c7e94446ac4d50e);
the copy downloaded back from GitHub hashes equal. Private check: 1.0.199 network whitelist []; `git grep` of app/ at
cebe783 for the CLAUDE.local.md values found nothing. The 1.0.232 submission texts now say 'new since 1.0.199'
(store/features.md and store/listing.md what's-new, 444 characters; docs/release-notes/v1.0.232.md without the
items already public in 1.0.199, and without the sign-up-box item). README, TODOS, CLAUDE.md public lines updated.
Eugene was sent self-contained previews of store/gallery.html and the held website on Telegram (images inlined, no
visit counter). NOT done: his review; website approval; his Even Hub submit of 1.0.232.

2026-12-08 UTC: coordinator merged worker store-1232 (Claude; e6a74d3, 074a9b7, fa95d71) WITHOUT site/ and without
the recaptured store/screenshots/12-reader-list.png and 24-keys.png (site/img copies them; tests/ check they match).
Those stay on local branch eugene8080/store-1232 (worktree kept) until Eugene approves the website: a push of site/
deploys GitHub Pages. On his OK: `git checkout eugene8080/store-1232 -- site/ store/screenshots/12-reader-list.png
store/screenshots/24-keys.png`, test, commit, push. Coordinator rewrote the store/features.md what's-new paste text
(450 characters, 'new since 1.0.171'). Checks on merged main: tsc clean; npm test 1416 tests, 1414 pass, 0 fail.
NOT done: his review of the portal screenshots, the store text and store/reddit-reader-post.md; the site approval;
the Even Hub step (withdraw 1.0.199 from review, submit 1.0.232, upload store/screenshots/portal-1232/), which is his.

2026-12-08 UTC worker store-1232 (Claude; branch eugene8080/store-1232; NOT merged, no beta, no version bump, nothing uploaded,
pushed or published): material for the 1.0.232 public listing (Eugene: update the store listing from 1.0.199 to 1.0.232; public on
Even Hub is still 1.0.171, 1.0.178 approved, 1.0.199 in review 2026-12-05). Done: (1) `store/description.txt` and the features.md
description block (1,811 characters; Reader tabs, Antigravity, Ctrl+1-6) and 'Paste: what's new' (351 characters, starts
'1.0.232'). (2) Screenshots 38-48 and `phone-reader.png` from the store fixture on the official simulator (576x288; phone
360x760), gallery section 'New in 1.0.232' with a proposed 8-image portal set in `store/screenshots/portal-1232/`. The fixture
(`scripts/store-preview.mjs`) gained four invented papers (subscription, metered 3/5, free stories, free), a PC library and one
REAL text: 'Is There a Santa Claus?', The Sun (New York), 21 September 1897, public domain (words from Wikisource, one API read,
`scripts/store-fixture-santa.md`); caption 'Public-domain example: The Sun (New York), 21 September 1897.' on the site, gallery
and Reddit draft. (3) `site/index.html`: module tabs (Reader first, Coding, Email, Messaging, AI Chat, Set up; `site.js`
setupTabs; WAI-ARIA, arrows, hash; open without JavaScript), new Reader and AI Chat text and slides, phone Reader figure,
'Ctrl+1 to 6'. Checked the tabs in the simulator's WebView (hash opens a tab, ArrowRight moves it). (4) `docs/release-notes/v1.0.232.md`
(DRAFT), `store/reddit-reader-post.md` (Reddit post, Discord version, posting order), `docs/website.md` note, listing.md status.
Facts: the bridge has 21 presets from 12 papers (the brief said 13 papers); no NYT name or text anywhere in public material.
NOT done: no Even Hub action, no site publish (a push of `site/` deploys it: needs Eugene's OK), no GitHub release, no post,
no review of the 8 other languages' store text, no check of site tabs on a phone or in Safari. Open: the old picture
`24-keys.png` still shows Ctrl+1-5 (not recaptured); Eugene decides the portal set and when to submit.

2026-12-08 UTC: Eugene checked on the G2 and phone (beta 1.0.232): the Reader tabs Clipped / Feed / PC Library, the News
headline markers (/ - dots o), 'Using font' / 'Extra dimming' in the News lists, and the phone Reader card following
the glasses: all 'OK'. The matching TODOS items are checked.

2026-12-08 UTC: Eugene checked beta 1.0.232: 'antigravity works now' (new Antigravity chat opens on the G2) and the
Settings > AI Chat engine cards ('yes it's good now'). The bridge log has no '[app] page rejected' line, so the page was
accepted on the first try: the 24-byte engine menu name cap fixed it (the 32-byte cap of 1.0.231 did not). The G2's
practical menu-name limit is below the documented 32 bytes; keep menu names <= 24 bytes. TODOS item closed.

2026-12-08 UTC beta 1.0.232: worker page-limits merged (Claude, f527ee4). Eugene on 1.0.231: the new Antigravity chat still ended at 'AI
chat failed: HUD Desk 1.0.231: glasses rejected the screen update' (show() path); no empty row was left. The worker's
validator passes every AI Chat page for 7 engine scenarios in 9 languages, so the cause is NOT reproduced; the 24-byte
engine menu cap and the no-menu retry are guesses; a rejected page now logs its container sizes to the bridge
('[app] page rejected ...'). Version: app 1.0.232; bridge/ changed (POST /api/diag/page), BRIDGE_VERSION and
LATEST_BRIDGE_VERSION 1.0.232. Checks on merged main: tsc clean; npm test 1416 tests, 1414 pass, 0 fail; beta:update RC
0, channel beta = 1.0.232; app build RC 0; bridge:restart health 200 after 1.5 s; bridgeVersion 1.0.232. NOT done: his
retry; read the bridge log line if it fails.

2026-12-08 UTC worker page-limits (Claude; branch eugene8080/page-limits; app + a small bridge route, NO version bump, beta, restart or push): a new
Antigravity chat still ended at 'AI chat failed: ... glasses rejected the screen update' on beta 1.0.231 (menu names were 32 bytes by then).
(1) app/src/page-limits.ts: checkPage / fitPage / describePage over the documented limits (containers 12 total, 8 text, 4 image, 4 list, one
event-capture container, names 16 chars, text content 1000 bytes on a page and 2000 on an upgrade, list 20 items of 64 bytes, menu 10 items of 32
bytes, geometry inside 576x288, image 20..288 x 20..144). main.ts rebuildPage and upgradeText run every page through it, cut a cuttable field and
keep the finding in Diagnostics ('Page limits (...)'); a full ui.test.mjs sweep found no existing page over any limit. (2) A rejected page: Diagnostics
and POST /api/diag/page (pairing token; the bridge logs '[app] page rejected kind=... text:body=10B list:...=8items/max40B menu=5items/max24B | <limits
passed or the field over its limit>', sizes only; old bridges 404 and the app ignores it). (3) Tests: tests/ui.test.mjs runs the AI Chat new-chat flow for
Antigravity (Gemini 4 Hydrogen, effort Default and Low), Claude, Codex, Cursor, OpenRouter and Ollama with long model names, in all nine languages, and
checks every page (own validator + the SDK's) and every upgrade. RESULT: every page passes both validators, so the page Eugene's G2 rejects is NOT over any
documented limit and I could not reproduce it offline; the cause is still unknown. What I changed on that basis: the AI Engine menu name is clipped to 24
bytes (the 32-byte form 'Engine: Antigravity Gemini 4 ...' was the one long menu name on a chat page; the existing Antigravity test fails with a 32-byte cap
and passes with 24), and show() now retries a rejected text page with its menu: first with short ASCII names (20 bytes), then with no menu, keeps the choice
for that screen's redraws (`menuFallback`) and notes it in Diagnostics ('short names for this screen' / 'this screen has none'). Each rejected try is reported
as above, so the next failure names the page's sizes in the bridge log (`[app] page rejected`). The old 'a failed start deletes the empty chat' test now
rejects all three tries. (4) Settings > AI Chat: each engine is an inset card (--bg under --surface, 1px --ctl-line outline, 12 px between cards, an
accent left edge while open); tests/phone-style.test.mjs checks the rule and the contrast (>= 3:1) in both themes; not seen on a phone. Checks: tsc clean; npm
test 1416 tests, 1413 pass, 0 fail, 3 skipped; app build RC 0. NOT done: his G2 check; the cause of the rejection (if the menu was not it, the first
'[app] page rejected' line after a failure says what to look at); the public site/store copy; merge, beta, bridge restart (BRIDGE_VERSION unchanged, so a
bridge restart is needed only to get the new route; an old bridge just ignores the report).

2026-12-08 UTC beta 1.0.231: worker ai-page-reject merged (Cursor, fec8c25): cause of 'glasses rejected the screen update' on a new
Antigravity chat: the chat page's long-press Engine row 'Engine: Antigravity Gemini 4 Hydrogen · Low' (44 UTF-8 bytes)
over the 32-byte menu limit; AI Chat's menu names were not clipped like the Reader's. Now clipped everywhere; a failed
new-chat open deletes the empty chat (Eugene asked). App only, BRIDGE_VERSION stays 1.0.230. Checks on merged main:
tsc clean; npm test 1404 tests, 1402 pass, 0 fail; beta:update RC 0, channel beta = 1.0.231; app build RC 0. NOT
done: his G2 check.

2026-12-08 UTC worker ai-page-reject (Cursor; branch eugene8080/ai-page-reject; app only, no version bump, beta, restart or push):
Eugene on beta 1.0.230 G2: new Antigravity chat with effort shows 'AI chat failed …: glasses rejected the screen update';
bridge creates the chat (POST /api/ai/chats 200), Claude works, list rows with '[Antigravity · Gemini 4 H…]' are fine.
Cause: readerMenu clipped long-press names to 32 UTF-8 bytes only for DocReader pages with structure; AI Chat returned
unclipped labels, and 'Engine: Antigravity Gemini 4 Hydrogen · Low' is 44 bytes so the firmware rejects the chat page.
Fix: always clip every reader menu name to 32 bytes (same as document menus). Also: when a brand-new create's speak/
reader page fails to open, delete that empty chat (POST …/delete) so no row remains; picked delete-on-fail over create-
on-first-send (simpler, bridge already created the chat). Engine switch on an existing chat does not delete. Tests
(tests/ui.test.mjs): Antigravity new-chat with effort reaches the speak page and every menu itemName is ≤32 bytes
(fails before the clip); a rejected start deletes the empty chat and Claude still opens afterwards. Checks: tsc clean;
npm test 1404 tests, 1401 pass, 0 fail, 3 skipped; app build RC 0. NOT done: his G2 check; coordinator merge / beta;
existing empty Antigravity rows from today's attempts (swipe away; no special clean-up).

2026-12-08 UTC beta 1.0.230: workers ai-flap (Claude, 720874f), fold-anchor (Cursor), reader-busy (Claude, 0492a3a), location-back (tests)
merged. ai-flap causes: Antigravity's 60 s catalog expired and the next check returned [] on timeout (availability
flapped; Eugene's phone showed 'Needs setup' at 13:42 his time while other checks showed it available); a bare 'AI chat
failed' from aiError for unknown messages; the paper list opened from a filtered Feed tab (showOfflineNewsList) had no
Location row. Version: app 1.0.230; bridge/ changed, BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.230. Checks on
merged main: tsc clean; npm test 1403 tests, 1401 pass, 0 fail; beta:update RC 0, channel beta = 1.0.230; app build
RC 0; bridge:restart health 200 after 1.5 s; bridgeVersion 1.0.230; Antigravity available in 9 of 9 checks over 90 s
(across a catalog expiry). NOT done: his checks.

2026-12-08 UTC worker ai-flap (Claude; branch eugene8080/ai-flap; app and bridge code changed, NO version bump, beta, restart or push): four items from
Eugene's phone check on beta 1.0.229. (1) Antigravity 'Needs setup' flapping: bridge/ai-engines.mjs `signedInAntigravityModels` raced a fresh
`agy models` call against 7 s on every 60 s expiry and answered [] on a timeout, so `available` was false for that request. Now
stale-while-revalidate (`refreshAntigravityCatalog`): the last good list answers while one refresh runs; a timeout or failure keeps it and
logs `[ai] antigravity: model list refresh failed (<code>); keeping the last list`; only `authentication failed` from the CLI, or never having
had a list, reports unavailable (an answer's sign-in failure still clears the cache). Test: tests/antigravity.test.mjs 'availability does
not flip ...' (mocked Date, slow / timing-out / signed-out fake CLI). (2) Bare 'AI chat failed': `aiError` (app/src/ai-chat.ts) mapped every
message it did not know to the bare title; aiNotice (main.ts, used by openAi after a chat is created, pickers, menus) passes the raw message, so
any non-code failure (a network error, a throw from the reader open) showed no reason. `aiError` now returns 'AI chat failed: <reason>'
(control characters stripped, 80 characters) and the bare title only when no reason exists; aiNotice also logs `AI Chat: <reason>` to
Diagnostics; a failed new chat returns to the engine list after the notice. I could not see the failing call on his glasses (no bridge log
of the cause: POST /api/ai/chats 200, then no messages), so the CAUSE of that one open is still unknown; the next occurrence names it. Tests:
tests/ai-list-fail.test.mjs (aiError), tests/ui.test.mjs 'a new chat that fails shows the reason'. (3) One-way Location row: reproduced with
the real order, which location-back had not tried: Feed tab -> paper -> Location: All (filtered) -> back to the Feed tab (filter shared, so now
on) -> the same paper. That open uses `showOfflineNewsList` (the filtered Feed tab's phone-copy list), which had no Location row. Added
`offlineNewsLocationMenu`; switching to All opens the online list (`showNewsList`). The test failed before the fix (no Location row) and passes
after. (4) Removed the Settings > Local or cloud AI 'AI Chat' note row (app skips an `ai-chat` row; `localCloudAiChat` and
`localCloudAiChatNote` removed in nine languages; the bridge still sends the row, older apps still draw it). Docs: docs/ai-chat.md,
docs/reader.md, docs/local-cloud-ai.md. NOT done: version bump, beta, bridge restart, push (brief); his G2 / phone checks; the root cause of
the one bare failure; removing the `ai-chat` row from bridge/local-cloud-ai.mjs and the demo (kept so old apps and tests do not change).

2026-12-08 UTC worker location-back (Claude; branch eugene8080/location-back; app only, no version bump, beta, restart or push): Eugene on
beta 1.0.229: in the Bloomberg headline list 'Location: All' shows, a click filters, and then 'Location: All' is gone: "a
one-way street". Read: `showNewsListOnPhone` (the filtered paper list) already sets `menuActions: newsPhoneMenu(state)`, which
reads 'Location: Phone' and toggles back; `withListMenu` appends Font and Extra dimming; the tab lists use `phoneOnlyMenu`. I
could NOT reproduce the missing row in the UI harness, so app/src/main.ts is unchanged. Added tests/ui.test.mjs 'Location row:
switches back ...' (Native and Terminus list font): paper list All -> Phone -> All -> Phone, exactly one Location row each
time, Font and Extra dimming rows present in every state; the Feed tab follows and switches back; the empty filtered paper
list (one note) keeps the row; Clipped round trip. All pass on the current code. Open: the on-device cause. Candidates not
testable here: the glasses' firmware menu keeping the page's first menu, or a click dropped by `if (current === screen)` in the
menu click handler (app/src/main.ts ~7625) while a redraw is in flight. NOT done: a code fix (no reproduction, a guess would
risk the working tabs); his G2 check; coordinator merge. Needs from him: after the click on 'Location: Phone', does the long
press open a menu at all, and what rows does it list (Diagnostics log line if any).

2026-12-08 UTC worker reader-busy (Claude; branch eugene8080/reader-busy; app only, no version bump, beta, restart or push): Eugene: "I want
the same symbol that we see in coding when the session is thinking. the two moving dots" on Reader rows being processed or fetched. Found
already in place (news-markers and earlier): `busy` on Clipped rows with status 'converting' (readerColumns), on PC Library files
converting or downloading (reader-browse entryColumns / recentColumns; the bridge reports a download as 'converting' with `downloading`),
and on fetching headlines; main.ts syncLoadingDots runs the same MENU_DOTS animation for every module / pickHead list, 500 ms a step
native, 1 s a step in pixel-font lists; the Clipped list already re-reads every 3 s while one converts and the headline list every 5 s.
Gaps fixed: (1) the PC Library folder page and the Recently opened page never re-read, so a file's dots (and its '/' afterwards) stayed
as drawn until the user moved; both now re-read in place every 3 s while a row converts or downloads, keeping the cursor, and stop when
none does; (2) the phone card (reader-mirror.ts MirrorRow.busy, phone.ts workingSign, app/index.html .doc-work) draws a pulsing dot
before the title of each in-progress row, with the spoken name `readerWorking` in nine languages; no animation under reduced motion.
A 'waiting' PDF (waits for his engine choice) stays without dots: nothing runs. Tests (tests/ui.test.mjs 'Reader busy', tests/reader-card.test.mjs):
Clipped converting animates (frame advances) and stops when ready, native and terminus; library file downloading, folder page and
Recent re-read and stop; fetching headline native and terminus; mirrorRows carries busy. Checks: tsc clean; app build RC 0;
npm test 1394 tests, 1391 pass, 0 fail, 3 skipped. NOT done: his G2 check (pixel-font dot speed is the existing 1 s); a phone-card render test of the
dot (only the mirror row carries are tested); merge, version bump, beta (coordinator).

2026-12-08 UTC worker fold-anchor (Cursor; branch eugene8080/fold-anchor; app only, no version bump, beta, restart or push): Eugene on
beta 1.0.229: "whenever I expand and collapse those llm provider drop-downs the entire screen shifts it needs to not shift around when I
click on the drop down it should be locked to the one that I'm pressing." Fix: `keepInPlace` in app/src/phone.ts measures the tapped row's
top, runs the open/close, then `scrollBy` by the difference (AI Chat engine heads re-find the row after `renderAiSettings` rebuilds the
list); wired on FOLDS, CLOSED_FOLDS, SETTINGS_FOLDS, the connection card toggle, and each AI provider head. CSS: `overflow-anchor: none` on
`.prov-b` and `[id$="-fold"]`, `auto` on `.prov-h` / `.card-toggle` so the browser does not fight the correction. Tests in
tests/reader-card.test.mjs: keepInPlace unit (upper body closes; replaced row), Settings fold tap, AI Codex open across re-render; source
checks for the CSS. Checks: tsc clean; npm test 1392 tests, 1389 pass, 0 fail, 3 skipped; app build RC 0. NOT done: his phone check;
coordinator merge / beta / push.

2026-12-07 UTC beta 1.0.229: worker location-row merged (Cursor, ab14a2a): offlineUsable no longer needs an already opened store;
connect and showNewsList open it, so 'Location: All / Phone' shows online in every tab and paper list (cause: the lazy
store open, and paper lists opened it only when the filter was already on). Still absent without a tab row, offline and in
Demo. App only, BRIDGE_VERSION stays 1.0.226. Checks on merged main: tsc clean; npm test 1389 tests, 1387 pass, 0 fail,
2 skipped; beta:update RC 0, channel beta = 1.0.229; app build RC 0. NOT done: his G2 check.

2026-12-07 UTC worker location-row (Cursor; branch eugene8080/location-row; app only, no version bump, beta, restart or push): Eugene on
beta 1.0.228 G2: "in the context menu the location phone and location all context menu is not there anywhere" (Clipped / Feed /
PC Library and every paper list). Cause: `offlineUsable()` required `offlineStore !== null`, and the store opened lazily
(first Reader path or the 4 s sync); a paper list only called `openOffline()` when the filter was already on, so
`newsPhoneMenu` / `phoneOnlyMenu` dropped id 1133 while the store was still null. Fix: `offlineUsable` = `!demoConnection`
(same rule as Settings `copyAvailable`); `openSavedOrHome` awaits `openOffline()` when Reader is offered before the first
list; `showNewsList` always opens the store online before the menu and |P marks. Kept: no Location row without a tab row
(`lead > 0`); none offline; none in Demo. Tests: `Location row: cold start...` in tests/ui.test.mjs (capabilities-first
trace; Clipped / Feed / PC Library / paper; Demo absent). Checks: tsc clean; npm test 1389 tests, 1386 pass, 0 fail,
3 skipped; app build RC 0. NOT done: his G2 check; coordinator merge / beta / push.

2026-12-07 UTC beta 1.0.228: worker phone-mirror-reader merged (Claude, fc3abd5 + 05f6e43, main 1.0.227 merged into its branch): the
phone's Documents card follows the glasses' Reader list and the 'Location: All / Phone' value row (Eugene's wording) in
nine languages. App only, BRIDGE_VERSION stays 1.0.226. Checks on merged main: tsc clean; npm test 1388 tests, 1386
pass, 0 fail, 2 skipped; beta:update RC 0, channel beta = 1.0.228; app build RC 0. NOT done: his phone/G2 check.

2026-12-07 UTC worker phone-mirror-reader (Claude Sonnet 5.5; branch eugene8080/phone-mirror-reader; app only, no version bump, beta, restart or push):
Eugene: "I want the document section of the reader module in the even app to reflect the articles that I have up on my G2 screen ...
right now it's just showing articles from the clipped module". The Documents card now draws the glasses' Reader list. New
app/src/reader-mirror.ts (row model `MirrorRow` / `ReaderMirror`, `mirrorRows`, `mirrorTitle`, `mirrorTabs`; type-only imports). main.ts: a Reader list
passes `mirror: { tab, place, lead, items }` to `showModuleList`, which publishes its columns (tab row skipped), range, tab counts and a click per row
(`publishReaderMirror`); the glasses' own list screens (a paper's headlines, library folder, Recently opened, offline feeds and offline headlines)
publish before `show`. A tap on a row without a document runs the glasses' click through `pickFromPhone` (goes to the Reader module first);
a tab tap runs `selectReaderTabFromPhone` (the glasses' tab switch, `readerHome(0, 1)`). phone.ts: title = tab and place (+ ` |P`), range line, a
segmented `#docs-tabs` (hidden with fewer than two tabs), document rows keep share / swipe delete / Keep on phone / conversions, other rows are plain
buttons; with no mirror yet it draws the Clipped list it read itself. app/index.html: `docs-tabs`, `docs-range`; the title lost its data-i18n (phone.ts sets it).
Docs: docs/reader.md 'The phone's Documents card follows the glasses'. Checked: tsc clean; tests/reader-card.test.mjs 51 pass (8 new: title and place, rows with
markers and |P in order, tap on a headline, tap on a document, folders, tab control and switch, Only on phone, last state kept, helpers, a source check that
every Reader list publishes). NOT done: his phone and G2 check; main.ts glue has no runtime test (main.ts is the browser entry; the source check
covers that each list publishes); the card shows the glasses' page, not the full 32-document list the old card read (no paging buttons here: the glasses' page turns move
it); a tap on a non-document row while the glasses are in another module runs the glasses click on the last list's state (stale closure), not checked on a device;
no change to store/features.md, site/ or CLAUDE.md "Current state" (no release; the coordinator adds it on merge).
Addendum (coordinator, after merging main = beta 1.0.227): the long-press row 'Only on phone' / 'Show all' (id 1133; Reader tabs and a paper's headline list) is now a
value row showing the current setting, 'Location: All' or 'Location: Phone' (keys readerLocationAll / readerLocationPhone replace readerOnlyPhone /
readerShowAll in nine languages; a click switches it). The phone card shows 'Location: Phone' after the page range while the filter is on (the title no longer
carries `|P`). The filtered paper list (showNewsListOnPhone, from phone-filter-feeds) publishes to the card too. tests/ui.test.mjs menu asserts updated.
2026-12-07 UTC beta 1.0.227: worker phone-filter-feeds merged (Claude, aa25881): 'Only on phone' / 'Show all' (menu id 1133) in each paper's
online headline list, sharing the Feed tab's state; the filtered list shows phone copies with |P, the head '[Paper|P]',
paged and counted locally; offline unchanged. Not done (worker): a metered paper's budget text while filtered; no filter row
on the feeds-list page. App only, BRIDGE_VERSION stays 1.0.226. Checks on merged main: tsc clean; npm test 1379 tests,
1377 pass, 0 fail, 2 skipped; beta:update RC 0, channel beta = 1.0.227; app build RC 0.

2026-12-07 UTC worker phone-filter-feeds (Claude; app only, no version bump): 'Only on phone' / 'Show all' (id 1133) in each paper's
online headline list. One shared state with the Feed tab (`news` in `reader-tab-phone`): on in a paper = on in the Feed tab
and every paper, and the reverse. Filtered list = headlines with a phone copy (newest first), paged and counted locally,
rows `|P`, head `[Paper|P]` (`markHead` in app/src/reader-tabs.ts), click opens the copy, double-click returns; code
`showNewsListOnPhone` and `newsPhoneMenu` in app/src/main.ts. Offline unchanged. Tests: three 'Paper filter' tests in
tests/ui.test.mjs (head mark fit in Native and every pixel font in nine languages; row, on/off, paging and counts, shared
state, opening a copy; offline). Docs: docs/reader.md. NOT done: his G2 check; a metered paper's budget text is not shown
while filtered; the feeds-list page has no filter row; no beta, restart or push (coordinator).

2026-12-07 UTC beta 1.0.226: worker archive-teaser merged (Cursor, 95820e8): archiveTeaserWhy makes a Wayback copy fail on short text, a
missing paywalled part, a word-count shortfall or paywall wording; fetchLink logs archive=full|teaser; recheckPartials
demotes saved engine=archive records that fail, with no page load. Also in this beta: the flaky-convert test seams in
bridge/reader-engines.mjs (merged 4ccf766 without a beta). Version: app 1.0.226; bridge/ changed, BRIDGE_VERSION and
LATEST_BRIDGE_VERSION 1.0.226. Checks on merged main: tsc clean; npm test 1376 tests, 1374 pass, 0 fail, 2 skipped;
beta:update RC 0, channel beta = 1.0.226; app build RC 0; bridge:restart exit 0 (health 200 after 3.1 s); bridgeVersion
1.0.226. Live: Financial Times home 2 ready (the two real free stories, engine=browser), 9 subscriber (was 5 ready / 6):
the three archive paywall copies, his 'The bond yield that rules the world' among them, demoted at start.

2026-12-07 UTC worker archive-teaser (Cursor; branch eugene8080/archive-teaser; no version bump, beta, restart or push): a Wayback
copy of a paywall page is not an article. Cause (coordinator, live bridge 1.0.224): Eugene opened an FT home headline that
listed ready but showed no article; three of five ready FT items had engine=archive with 162-164 words of 'subscribe' /
'unlock' (the archive's snapshot of FT's paywall page). Done: (1) `archiveTeaserWhy` / `hasPaywallPrompt` in
bridge/reader-markdown.mjs — short, word-count shortfall, missing paywalled part, or paywall wording (per-sentence
PAYWALL_PROMPT, including subscribe to unlock / unlock this article / subscribe to read); bare schema.org 'not free'
alone still does not fail an archive copy. (2) `fullCopy` / `fetchLink` in bridge/reader.mjs use it; log `archive=full` /
`archive=teaser`. (3) `recheckPartials` demotes ready engine=archive records whose saved text fails, no page load (his
three FT items leave ready at the next start or refresh). Chrome and bridge copies unchanged. Tests (tests/reader-paywall.test.mjs,
invented HTML only): FT-like archive snapshot is a teaser; full archive stays ready; recheck demotes a saved archive
paywall copy; prior Chrome/bridge cases pass. Docs: docs/reader.md. NOT done: coordinator merge, beta, bridge restart;
his G2 / live FT check.

2026-12-07 UTC worker flaky-convert (Cursor; branch eugene8080/flaky-convert; NOT merged, no beta, no restart, no push):
make 'Reader engines: an unavailable engine is 409; a failed or timed-out conversion keeps the earlier text' deterministic.
Cause: the timeout case spawned a real `sleep` stub with `timeouts.agent = 700`, then asserted `Date.now() - started < 10_000`.
`runProcess` on timeout kills the tree and waits up to 10 s for exit; under full-suite load that kill-wait pushed elapsed
past 10 s (failures at 12.7-14.5 s; file alone 12/12). Fix: `runProcess` accepts test seams `spawn` / `killTree` /
`setTimeout` / `clearTimeout` / `killWaitMs` (default still 10 s); `createEngines` takes `processOptions` and passes them
through. The test arms a held fake child and injected timers, fires the configured 700 ms agent timeout, asserts
`Claude timed out` and that the child was killed — no wall clock, no real sleep. Proof: 30/30
`node --test tests/reader-convert.test.mjs` while eight other test files ran in parallel; two full `npm test` runs
1369 / 1366 pass / 0 fail / 3 skipped; tsc clean; app build RC 0. TODOS item closed. NOT done: coordinator merge (no
version bump, beta, restart or push).

2026-12-07 UTC beta 1.0.225: worker reader-tabs-2 merged (Claude, 535bd1d): tabs Clipped / Feed / PC Library in nine languages (Eugene's
names), the '|P' mark on online rows that have a phone copy (Clipped, Feed headlines, library files, Recently opened), and
a per-tab 'Only on phone' / 'Show all' long-press row (pref reader-tab-phone; the tab shows |P; a filtered tab is drawn
from the phone copy). Fit tested for Native and every pixel font in all languages with filters on. Not offered with only
the Clipped tab; PC Library roots and Recently opened are not filtered. App only, BRIDGE_VERSION stays 1.0.224. Checks on
merged main: tsc clean; first npm test 1373 / 1370 pass / 1 fail (the known load-only 'Reader engines' test; worker
flaky-convert (Cursor) started for it), second run 1373 / 1371 pass / 0 fail / 2 skipped; beta:update RC 0, channel beta
= 1.0.225; app build RC 0. NOT done: his G2 check.

2026-12-07 UTC worker reader-tabs-2 (Claude Sonnet 5.5; branch eugene8080/reader-tabs-2, app only, no version bump, beta, restart or push): Reader tabs
renamed Saved -> Clipped, News -> Feed, PC -> PC Library in nine languages (app/src/i18n/*.ts readerTabSaved/News/Pc; ids and the `reader-tab`
pref unchanged). Phone mark: online rows with a copy in the offline store end `|P` inside the brackets (`[Web|20:04|P]`; ASCII, every font draws it) in
Clipped, Feed headlines (Reader list and a feed's list), library file rows and Recently opened; offline unchanged. 'Only on phone' / 'Show all'
long-press row (id 1133, nine languages) per tab, pref `reader-tab-phone`, tab shows `|P`; a filtered tab is drawn by readerOfflineHome from the phone's
copy (paging, range count and tab count follow; PC Library lists library copies; Delete/Keep as online; Refresh calls readerHome).
Helpers in app/src/reader-tabs.ts (withPhoneMark, markRow, parsePhoneOnly, pagePhoneRows). Checked: tsc, tests/ui.test.mjs (old tab-name asserts
updated; four new 'Reader tabs 2' tests: names + fit for Native and every pixel font in all nine languages with and without filter flags, mark, filter on
and off, paging 1-8/9-10 of 10, per-tab state, restore from storage, offline unchanged). Not done: the filter is not offered with only the Clipped tab
(no tab row to show it); the PC Library roots and Recently opened are not filtered (they need the PC; the filter lists library copies instead); no G2
check; no change to site/ or store/features.md (no release). Phone page: no text there named the tabs.

2026-12-07 UTC beta 1.0.224: worker page-scroll-2 merged (Cursor, fead0ee): a scrolled front page waits 4 s quiet at the bottom (2 s if never
scrolled) and scrolls again when the page grows; the links log line adds articles=M; a page feed with 0 article links keeps
its last list. Extension 1.0.11 (Eugene reloads). Version: app 1.0.224; bridge/ changed, BRIDGE_VERSION and
LATEST_BRIDGE_VERSION 1.0.224. Checks on merged main: tsc clean; first npm test 1369 / 1366 pass / 1 fail (the known
load-only 'Reader engines ... keeps the earlier text', now a TODOS item), second run 1369 / 1367 pass / 0 fail / 2
skipped; beta:update RC 0, channel beta = 1.0.224; app build RC 0; bridge:restart exit 0; bridgeVersion 1.0.224. Also:
Eugene chose the tab design: three tabs
'Clipped', 'Feed', 'PC Library', a phone mark on rows, and an 'Only on phone' filter (worker reader-tabs-2 next).

2026-12-07 UTC worker page-scroll-2 (Cursor; branch eugene8080/page-scroll-2; NOT merged, no beta, no restart, no push):
wait for the lazy list at the bottom of a front page; log what was copied. Cause (coordinator live, extension 1.0.10
reloaded in Work Chrome): Sportsnet Canucks overview `links=391 scrolled=yes` then `items=0 via=chrome` — the copy ended
after 2 s quiet at the bottom while the news list was still fetching. Done: (1) extension 1.0.11 `linksStep`: after any
scroll, once at the bottom require 4 s quiet; when page height grows at the bottom, stick to the new bottom and restart
that quiet; a short page that never scrolled stays on the 2 s quiet; budget/copy reserve unchanged. (2) bridge links-job
log adds `articles=M` (parsePage count with the feed's rule/site from fetchPage). (3) a page feed whose HTML yields 0
article links keeps its last list and logs `no article links`. Old/new bridge and extension combinations stay compatible.
Tests: invented pages / fake chrome (list 3 s after bottom; static short page in 2 s; articles= in the log; keep-last-list).
Checks: tsc clean; app build RC 0; npm test 1358 tests, 1355 pass, 0 fail, 3 skipped. Docs: docs/reader.md. NOT done:
Eugene reloads extension 1.0.11 in Work Chrome; live Sportsnet check; coordinator release (no app/beta bump here).

2026-12-07 UTC beta 1.0.223: worker news-fonts merged (Claude, 1222bee): 'Using font' and 'Extra dimming' in the long-press menus of the
News headline and feed lists (online and offline) and the library lists, back to the same list, page and row; the offline
Saved tab and its count exclude News articles (Eugene's addendum). The worker's note: the separate feed-list functions
(openNews / openNewsOffline) have no caller since the tab row (the News tab draws inside the Reader module list, which
already has the module long-press rows). App only, BRIDGE_VERSION stays 1.0.221. Checks on merged main: tsc clean; npm
test 1364 tests, 1362 pass, 0 fail, 2 skipped; beta:update RC 0, channel beta = 1.0.223; app build RC 0. Open: Eugene's tab-naming question (Saved / News / PC / Shared): advice given, waits on his choice.

2026-12-07 UTC worker news-fonts (Claude, branch of main at beta 1.0.221; not released): the font and Extra dimming rows in the long-press menu of the News and library lists.
Eugene: "I also want each of the newspaper submenus to have options to use our fonts". Done in app/src/main.ts: (1) `withListMenu(screen, redraw)` adds
'Using font: <name>' and 'Extra dimming' to a pickHead list's menuActions (after any rows it already has) and sets `listRedraw`; `listFontAction(after)` and
`openListFonts(up, after)` take the list to draw again (module lists keep showModule). A font choice, a dimming choice and a back-out all return to the SAME list,
page and row, drawn in the new font; `repage` keeps the same item under the cursor when the font changes the page size. (2) The menu-click handler, the Ctrl+,
menu and the phone's Extra dimming redraw now also serve a list with `listRedraw` (they ran only for module lists). (3) Lists changed: the News headline list
(showNewsList), the News feed list (showNewsFeeds), the offline News feed and headline lists, the library roots list, a library folder page, Recently opened.
NOT changed, on purpose: Send to a chat and the other short choice pickers (chat picker, '/' picker, mail picker); the search results list (its rows are loaded for
a page size, so a font change needs a new search). The News feed list and offline feed list are reachable only through openNews/openNewsOffline, which nothing calls
now (the Reader's News tab replaced them): wired, not covered by a test. Addendum from the coordinator (Eugene, after his airplane-mode test): the offline Saved tab
and its {n} count list only phone copies without newsFeed (shared links, extension sends, links added in the app); News articles show under the News tab only
(`readerOfflineHome`). Tests (tests/ui.test.mjs, end of file): headline list rows, same row after Back from Compare fonts, after Extra dimming back and choice, after
a pixel font (a tap then opens the fourth headline); library folder list; roots and Recently opened; offline headline list; offline Saved tab with a link and a News
article. NOT done: no G2 check; no version bump, beta, restart or push (brief).

2026-12-07 UTC beta 1.0.222: worker ai-list-fail merged (Cursor). It reproduced the live row shapes in the UI harness and blamed
Object.hasOwn in aiEffortName/aiEfforts on older WebViews (only effort rows call it); it swapped it for
Object.prototype.hasOwnProperty.call, added a per-row fallback, and made aiHome's catch log the error (diag) and show
'AI chat failed: <reason>' with New chat still selectable. Coordinator's check: the theory does not fit his phone, because
app/src/glasses-strip.ts:12 calls Object.hasOwn for his saved scene and his phone draws the strip with that scene; the
change is harmless, the cause stays open until the glasses show the reason. App only: bridge/ unchanged, BRIDGE_VERSION
stays 1.0.221, no restart. Checks on merged main: tsc clean; npm test 1359 tests, 1357 pass, 0 fail, 2 skipped;
beta:update RC 0, channel beta = 1.0.222; app build RC 0. Also 2026-12-07: Eugene's airplane-mode test of
offline reading passed ('airplane mode works'); he asked that Saved hold only shared and added articles, not News (offline
Saved listed every phone copy): sent to worker news-fonts. Extension 1.0.10 reloaded by him; the Sportsnet overview copy
had links=391 scrolled=yes but items=0: worker page-scroll-2 started.

2026-12-07 UTC worker ai-list-fail (Cursor, branch eugene8080/ai-list-fail; not released): glasses AI Chat showed
'AI chat failed' right after starting an Antigravity chat with a separate effort (live rows: empty-title Antigravity
`gemini-4-hydrogen-low` + `effort: 'low'` + modelLabel, Claude and Antigravity `auto` without effort; phone Recent
chats fine; GET /api/ai/chats 200, no POST .../messages). Cause: `Object.hasOwn` in `aiEffortName` / `aiEfforts`
(Chrome 93+; Even's WebView can be older) — only effort rows call it, so opening or listing those chats threw into
aiHome's empty catch / openAi's aiNotice. Fix: `Object.prototype.hasOwnProperty.call` (as fine-text/main already do);
`aiTitle` tolerates a non-string title; null effort no longer prints 'Default' on the status/right label; aiHome catch
logs to diag and shows 'AI chat failed: <reason>' with New chat still selectable; a single bad row falls back instead
of killing the list. Tests: tests/ai-list-fail.test.mjs (no Object.hasOwn VM), ui.test.mjs live row shapes, throwing
row, dead list fetch, Antigravity engine→model→effort→voice→send. App only. NOT done: version bump, beta, push;
Eugene's G2 check of a new Antigravity chat with effort.

2026-12-07 UTC beta 1.0.221: worker news-markers merged (Claude, 8a1dbc9, and the follow-up 23d883f after Eugene asked 'what happened
to the Wall Street journal?': both WSJ feeds showed nothing ready because they were 'When I open it'; the coordinator set
FT, WSJ World and WSJ front page to 'ahead' on his bridge, and the follow-up changed the WSJ and FT preset defaults).
Coordinator read the summary: headline markers as above; syncLoadingDots now starts for pickHead lists; bridge list rows
carry opened:true for a ready opened article (old bridges: none). Version: app 1.0.221; bridge/ changed, BRIDGE_VERSION
and LATEST_BRIDGE_VERSION 1.0.221. Checks on merged main: tsc clean; npm test 1353 tests, 1351 pass, 0 fail, 2 skipped;
beta:update RC 0, channel beta = 1.0.221; app build RC 0; bridge:restart exit 0 (health 200 after 11.3 s); bridgeVersion
1.0.221; BBC list rows carry `opened` (1 of 29); modes: NYT, FT, WSJ World, WSJ front page ahead; Economist, Washington
Post, SCMP open. NOT done: his G2 check.

2026-12-07 UTC worker news-markers (Claude, branch eugene8080/news-markers; not released): gutter markers on the News headline rows.
Eugene: "the news articles are missing the moving dots when processing / for unread - for read ... a symbol for articles that are
not yet fetched". Done: (1) `headlineMarker` in app/src/reader-news.ts: `/` ready and unopened, `-` opened, '' while fetching (the dots
draw the gutter), `o` (NEWS_NOT_FETCHED) for new, unopened ('When I open it'), summary, failed, partial and subscriber rows; the right
label is unchanged. `o` chosen because it is ASCII (native font, and every pixel font: the test checks `missingGlyphs` for all of them),
it reads as an empty place, and it differs from `/`, `-` and the dots. (2) Cause of the missing dots: main.ts show() started
`syncLoadingDots` only for lists with `s.module`; the feed's headline list is a `pickHead` list, so no timer ran. Now `s.module || s.pickHead`
(the Reader's News tab, a module list, already animated). The 5 s re-read builds a new screen each time; the dot step is 500 ms (1 s in
pixel lists), so the frame still advances between reads. (3) 'Opened': the bridge's GET /api/reader/news/list rows carry `opened: true`
for a ready article whose Reader record is opened (same test as the unread count); older bridges send none (unopened). (4) The offline News
lists pass `opened` from the phone copy; they list only saved articles, so they show `/` and `-` and never `o`. Tests: tests/reader-news-app.test.mjs
(markers), tests/ui.test.mjs 'News gutter' (tab list, feed list with stepping dots and the re-read to opened, every pixel font draws `o` and the
dots, offline), tests/reader-news.test.mjs (opened on rows, matches the tab count). Docs: docs/reader.md 'News feeds'. NOT done: version
bump, beta, bridge restart, push (brief); the bridge `opened` field needs a bridge restart to be live (until then every ready headline shows
`/`); Eugene's G2 check.
2026-12-07 UTC news-markers follow-up (coordinator request): the WSJ presets (the WSJ constant, so the front page too) and FT default to preloadMode 'ahead' (free-stories papers; both WSJ feeds showed nothing ready as 'When I open it'); only Washington Post, SCMP and The Economist stay 'open'. A feed whose user saved a mode keeps it (test: FT saved 'open' stays). Live feeds were switched by the coordinator. NOT done: restart (the new defaults reach only feeds with no saved mode, after a bridge restart).

2026-12-07 UTC beta 1.0.220: worker page-scroll merged (Cursor, 560d435). Coordinator read the extension diff: links jobs (front pages,
Chrome-read feeds) run linksProbe in the tab: count same-site https links, scroll one view down per probe, copy when the
count has not grown for 2 s (LINKS_QUIET_MS) or at the copy reserve; XML feeds copy when complete; article jobs unchanged.
The claim carries `links`; the bridge log adds links=N scrolled=yes|no. Extension 1.0.10 (Eugene reloads it in his Work
Chrome); old/new bridge and extension combinations stay compatible. Version: app 1.0.220; bridge/ changed, BRIDGE_VERSION
and LATEST_BRIDGE_VERSION 1.0.220. Checks on merged main: tsc clean; npm test 1347 tests, 1345 pass, 0 fail, 2 skipped;
beta:update RC 0, channel beta = 1.0.220; app build RC 0; bridge:restart exit 0; bridgeVersion 1.0.220. Also 2026-12-07:
Eugene checked the Reader tab row on the G2 ('the cycling through saved news and PC works now'; 'double clicking back out
shows the same tab selected'). Antigravity 'AI chat failed' is the glasses' AI Chat list failing to draw (main.ts aiHome
catch, tr('aiUnavailable')), not the engine: worker ai-list-fail (Cursor) started. NOT done: his Reload of extension
1.0.10; a live read of the Sportsnet Canucks overview page.

2026-12-07 UTC worker page-scroll (Cursor; branch eugene8080/page-scroll; NOT merged, no beta, no restart, no push): front-page
Chrome jobs (`links: true`) no longer wait for readyState `complete`. Cause (coordinator live): Sportsnet Canucks overview
claimed in Work Chrome after 25.8 s with no page (`claimed_to_page_ms=-`); the list at the bottom is script-built and lazy.
Extension 1.0.10 (`extension/manifest.json`): once interactive, `linksProbe` scrolls the background tab in steps and copies
when the same-site https link count is quiet for 2 s, or at the capture budget minus the 3 s copy reserve; XML feed jobs
still copy on `complete` without the scroll settle; article jobs keep the paywall / placeholder / article-text rules.
Claim returns `links: true` (`bridge/reader-browser.mjs`); the page POST may send `linkCount` / `linksGrew`; `browserNote`
adds `links=<n> scrolled=yes|no` on the existing `browser job … links` line. Old bridge + new extension and new bridge +
1.0.9 keep working (the new step runs only when the claim carries `links`). Tests: invented pages and a fake chrome object
in `tests/extension.test.mjs` (copy before complete; scroll adds links; article unchanged; deadline holds);
`tests/reader-browser.test.mjs` claim shape. Checks: tsc clean; app build RC 0; npm test 1343 / 1339 pass / 1 fail
(load-only flake, different file each full run: reader-convert then reader-library; each file alone 12/12 and 15/15);
extension+reader-browser 58/58. Docs: `docs/reader.md` (News front pages + Fetch through the PC's Chrome). NOT done: no
live Sportsnet check (no network); Eugene must Reload the unpacked extension in his Work Chrome; coordinator releases
(no app/beta bump here).

2026-12-07 UTC beta 1.0.219: worker reader-tabs merged (Cursor, dfb1f1e). Coordinator read the summary and the diff stat: app/src/reader-tabs.ts
(the tab row, counts, cycling, restore via the phone key 'reader-tab' in demo-mode's keys), main.ts readerHome, a small
bridge field (News unread on the overview; older bridges omit it, the News tab then has no count). One tab row keeps eight
content rows in the native font. Version: app 1.0.219; bridge/ changed, BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.219.
Checks on merged main: tsc clean; npm test 1341 tests, 1339 pass, 0 fail, 2 skipped; beta:update RC 0, channel beta =
1.0.219; app build RC 0; bridge:restart exit 0 (health 200 after 2 s); bridgeVersion 1.0.219; GET /api/reader/news
unread 81. NOT done: his G2 check of the tab row.

2026-12-07 UTC worker reader-tabs (Cursor, branch eugene8080/reader-tabs; not released): Reader list tab row
`[Saved {n}]  News {n}  PC` replaces the *Browse PC folders* and *News* lead rows. Eugene: cycle the three categories
on row 1 with brackets on the selected tab; move `{n}` from after Reader onto Saved and News. Done: (1) `app/src/reader-tabs.ts`
builds and fits the row (native + Terminus; labels shorten before counts); nine-language short labels. (2) `readerHome` /
`readerOfflineHome`: one tab row when News and/or PC exist; Saved = documents, News = feeds or one feed's headlines under
the tab, PC = Recently opened + roots (offline PC: *This needs your PC*); click/Enter cycles, Left/Right on the tab switch,
cursor stays on row 1; row 0 is `[Reader]` without `{n}` when tabs show (module switch keeps the count); `reader-tab` in
`SHARED_PREF_KEYS`. (3) Bridge: `unread` on each feed and on `GET /api/reader/news` (ready, not opened); older bridges omit
it (no News braces). Stayed out of news-fixes-2 teaser code. (4) Tests: ui lead-row tests updated to the tab row; restore,
keyboard, offline, Terminus fit; key-awake SHARED_PREF_KEYS. Docs: docs/reader.md 'Reader list tabs', README, this entry.
Checks: tsc, npm test, app build (this worker). NOT done: version bump, beta, bridge restart, push (brief); Eugene's G2
check of the tab row.

2026-12-07 UTC beta 1.0.218: worker paywall-prompt merged (Claude, 20108b8). Coordinator read the summary: PAYWALL_PROMPT applied per
sentence to paywall wording, newsletter sentences skipped; recheckPartials also covers link records added by hand; a listed
page feed's failed Chrome read keeps the last list and logs the reason (cause of the WSJ front page's HTTP 401:
fetchPage returned null on any Chrome failure and the refresh fell through to the bridge fetch; found from the code). The
worker could not run tsc in its worktree; the coordinator runs it on merged main. Its full test run had the known load-only
failure 'Reader engines: an unavailable engine is 409 ...' (passes alone). Version: app 1.0.218; bridge/ changed,
BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.218. Checks on merged main: tsc clean; npm test 1339 tests, 1337 pass, 0
fail, 2 skipped; beta:update RC 0, channel beta = 1.0.218; app build RC 0; bridge:restart exit 0 (health 200 after
2.1 s); bridgeVersion 1.0.218. Live: his hand-added Canucks article re-checked at start ('declared-full (1592 words,
saved text re-checked)'), now ready; The Province 8/10, Canucks (The Province) 10/22, Iain MacIntyre (Sportsnet) 9/10
ready. He pressed Allow for sportsnet.ca in the Work profile (he had not before): Sportsnet stories now load via Chrome
(6,728 chars in ~25 s). The Sportsnet Canucks overview page is still 0 items (Chrome claimed it after 25.8 s, no page):
worker page-scroll (Cursor) started for scrolling lazy lists in front-page jobs (extension 1.0.10). Open from 2026-12-07:
Sportsnet jobs are not claimed by the Work profile (CNN jobs are): sportsnet.ca is likely allowed in the other profile;
waits on Eugene's check of the Work profile's options.

2026-12-07 UTC worker paywall-prompt (Claude; branch commit, not merged, no version bump): a newsletter sign-up box is not a paywall prompt. fullLengthText now judges the last 600 characters one sentence or line at a time with paywall wording only (subscribe, sign in, log in, 'subscribers only', 'already a member', 'to continue reading', 'unlock this article', a sign-up to read); a sentence naming a newsletter is skipped. Bare 'sign up' no longer counts. Cause of the Canucks article (theprovince.com, 1,637 words) staying a teaser: its tail held 'sign up' and 'newsletter'. recheckPartials no longer requires a News record: a link added by hand is re-checked at the next bridge start (and before any feed refresh). Page feeds: a listed site's front page is read through Chrome only; fetchPage returns a reason (site not on the Chrome list, Chrome not connected, queue full, no profile took the job, no page, address not public); the refresh fails with it, keeps the last list and logs 'failed (Chrome did not read the page (<reason>))'. Cause of the WSJ 401 (found by reading the code, not live): fetchPage returned null for any Chrome failure and the refresh then fell through to the bridge fetch, which WSJ refuses. Retry is the next refresh (list open after 5 minutes, or the 30-minute timer). Tests added offline (tests/reader-paywall.test.mjs, tests/reader-news.test.mjs). NOT done: live check on the Canucks article or WSJ (no network); retry when Chrome returns (no hook for page feeds); which of the three failure reasons WSJ actually hit is unknown until the log shows it; bridge restart; version bump; beta.

2026-12-07 UTC beta 1.0.217: worker news-fixes-2 merged (Claude, 7d0f5b3; it merged main into its branch first, because it started
before 1.0.215 was committed). Coordinator read the summary and the diff: not-free pages of at least 800 words with no
subscribe / sign-in / log-in prompt in the last 600 characters are full (`paywall=declared-full`); a declared wordCount of
150 or more keeps the existing 50 % rule (not raised to 85 %, to leave Bloomberg-like cases as they are); recheckPartials
turns saved News partials ready from their saved text (800 words, clean ending) at load and before each refresh; titles:
heading or label first, then the first 4-20 word text, summaries last, bare kickers stripped, headline+subtitle cut. The
1.0.215 test 'longest title wins' became 'first wins'. Version: app 1.0.217; bridge/ changed, BRIDGE_VERSION and
LATEST_BRIDGE_VERSION 1.0.217; extension/lib unchanged. Checks on merged main: tsc clean; first npm test 1337 tests, 1334
pass, 1 fail ('Reader engines: ... a failed or timed-out conversion keeps the earlier text', 14.5 s; its file alone 12/12;
load-only), second full run 1337 / 1335 pass / 0 fail / 2 skipped; beta:update RC 0, channel beta = 1.0.217; app build
RC 0; bridge:restart exit 0 (health 200 after 2 s); bridgeVersion 1.0.217. Live: The Province 9 of 10 ready (was 0;
`paywall=declared-full (801-1917 words)`). Eugene asked for Canucks stories: The Province's Canucks category feed
(/category/sports/hockey/nhl/vancouver-canucks/feed/) read 50 items but its newest was 62 h old and mixed other sports:
removed; the Canucks section page added as a page feed 'Canucks (The Province)' (22 Canucks headlines via=chrome). His
article (no-satisfaction-toughest-road-trip-awaits, a Canucks Live page) added with POST /api/reader/link (add-only key):
1,637 words saved but kept a teaser because PAYWALL_PROMPT matches a newsletter 'sign up' box. Sportsnet pages he asked
for added as page feeds: Iain MacIntyre insider page (10 Canucks headlines via the bridge fetch) and the Canucks overview
(0 items: script-built); Sportsnet articles are script-built too (bridge fetch got 10 characters); sportsnet.ca added to
his Chrome list by the coordinator (his request); his Allow in the Work profile is open. The WSJ front page's latest
refresh was `http=401` through the bridge fetch instead of Chrome. Worker paywall-prompt started for the last two.

2026-12-07 UTC worker news-fixes-2 (Claude; branch eugene8080/news-fixes-2, main merged in first because 1.0.215's title code was
not on the branch; NOT merged to main, no beta, no restart, no push): (1) Teaser decision, bridge/reader-markdown.mjs
`teaserOf`/`declaredFull`/`fullLengthText`: a page declared not free, no declared part missing, no usable word count, is a
full article when its extracted text has at least 800 words and no subscribe / sign-in / log-in / sign-up prompt in the last
600 characters; with a declared count of 150 or more the old 50 % rule still decides; a count under 150 words uses the new
rule with 85 % (`FULL_SHARE`) only when the count is positive. Short pages, 'part missing' (Bloomberg-like) and 'word count'
teasers are unchanged. Logged `paywall=declared-full` in bridge/reader.mjs (link fetch and Chrome job). News access type
unchanged. (2) Saved partials: `recheckPartials` in bridge/reader.mjs re-reads the saved text of News link records marked
partial and makes a passing one ready (no page load); it runs at the end of load() and before each feed refresh
(bridge/reader-news.mjs, hook `recheck`). It judges by text only (the declared markup is not stored), so a saved text of 800+
words with a clean ending is taken as whole. (3) Front-page titles, bridge/reader-news.mjs: rank heading/label > 4-20 word
text > short, 21-25 words or cut off with an ellipsis > summary over 25 words; first among equals wins (was: longest); bare
kicker words stripped when an upper-case word follows; headline+subtitle anchors give their heading child or first block.
Tests: tests/reader-paywall.test.mjs (Province-shaped full page, short and prompt-ending and part-missing teasers,
fullLengthText, a link fetch ready with the log line, a saved-partial re-check), tests/reader-news.test.mjs (kickers,
headline+subtitle, WSJ headline and summary anchors; the 1.0.215 'longest title wins' assertion changed to first wins). All on
invented HTML. Extension: extension/lib/page-access.js NOT changed, so no extension version bump. NOT done: no live check
against theprovince.com, CNN or WSJ (no network, by the brief); the bridge is not restarted, so the saved Province partials
turn ready only after the next restart or feed refresh of a bridge that has this change.

2026-12-07 UTC beta 1.0.216: workers reader-offline (Claude, 13f1e27; merge commit 9a06c51) and filter-label (Cursor, 7b16314)
merged. Coordinator read reader-offline: app/src/offline-store.ts (IndexedDB, else chunked SDK storage), offline-sync.ts
(reads only, a few documents at a time, stops quietly when unreachable; queued places/bookmarks sent first),
phone-offline.ts (Settings > Reader > Offline reading). Merge conflicts with news-allowance resolved by hand: i18n keys from
both sides, main.ts imports, and the offline feed list's row: feedColumns now takes an access type the phone copy does not
have, so offline rows show '[n]' saved headlines. The tab row 'Saved News PC' and the unread counts in it were NOT built by
reader-offline; next worker. filter-label: mail.ts / chat.ts pack names with ', ' into the right column, '+N' for the rest.
App only: bridge/ unchanged, BRIDGE_VERSION stays 1.0.215, no restart. Checks on merged main: tsc clean; npm test 1329
tests, 1327 pass, 0 fail, 2 skipped; beta:update RC 0, channel beta = 1.0.216; app build RC 0. NOT done: his airplane-mode
test; his G2 check of the filter row.

2026-12-07 UTC worker filter-label (Cursor, branch eugene8080/filter-label; not released): Email and Messaging filter
rows list every selected name that fits the right column ('Primary, Newsletters'), not only the first plus '+N'.
mailFilterColumn packs names joined by ', ' against glassWidth/RIGHT_ROOM (native) or a caller-supplied measure
(fineMeasure + RIGHT_LABEL_ROOM for a pixel font); one name that does not fit alone is still shortened with '…'.
Phone Labels/Networks cards stay checkboxes; the glasses-list mirror shows the same packed right label (CSS may wrap).
Tests: two names that fit, many with '+N', a long single name, Terminus, Messaging networks. Checks: tsc, npm test,
app build. NOT done: version bump, beta, push (coordinator); Eugene's G2 look at Primary + Newsletters on the filter row.

2026-12-07 UTC worker reader-offline (Claude, branch eugene8080/reader-offline; not released): Reader documents and News read on the glasses with no PC.
Eugene: "for my reading module in particular I want to be able to access these to read say while I'm on a plane or a subway where I have
no internet access and no connection to my desktop ... basically they need to be saved to the phone". Done: (1) app/src/offline-store.ts:
IndexedDB first (persist() asked, estimate() read, used only after a write/read/delete check), else the SDK's setLocalStorage in chunks
(chunk size found on the phone by probeChunkChars, kept under 'offline.chunk', default 8 K characters until then; header written last);
records: id, title, kind, source label, text, structure, place, bookmarks, no images; index kept apart from the text. (2) Saved: every
document opened (30 days after its last open), News articles ready in 'Ready in advance' feeds (7 days after leaving the feed if never
opened), 'Keep on phone' (glasses document menu, Reader list menu, button on the phone's document list; never evicted automatically);
100 MB limit (Settings, 25 MB to 1 GB, also 90 % of the platform quota), oldest unpinned evicted first. (3) app/src/offline-sync.ts: runs 4 s
after connect and every 15 min, three documents at once, reads only; sends queued places and bookmarks first (newest timestamp wins: only a
library document has openedAt, others send the phone's place). No bridge change; old bridges work. (4) Offline: connect() failing with an
unreachable error (airplane mode is detected at once from navigator.onLine) while Reader is the saved module opens readerOfflineHome
('[PDF|On phone]' rows, News row for saved feeds, no Browse row, document view with pages/contents/find on stored text, places and bookmarks
queued); Ask AI, Fetch again, Send to a chat, Delete say 'This needs your PC'; Refresh and a 30 s probe reconnect. Other modules and Demo
keep today's behaviour. (5) Settings > Reader > Offline reading (folds like the other parts; nine languages; storage in use, used/limit,
quota, persisted, last sync, counts, limit, Sync now, Clear phone copy with a confirmation); privacy text in the part's note and in
docs/reader.md 'Privacy'. (6) Tests: tests/reader-offline.test.mjs (fake IndexedDB, fake SDK storage: backends, fallback, probe, save, evict,
pin, expiry, queue), tests/reader-offline-sync.test.mjs (sync, DocReader link, nine-language fit, Settings part), tests/ui.test.mjs (offline
Reader list, open, queue, saved News, other modules). Docs: docs/reader.md 'Reading without the PC', README, store/features.md feature list.
EXACT TEST FOR EUGENE (needs this build on the phone; Reader must be the last-used module): 1. Open HUD Desk while connected, open two or
three documents (and 'Keep on phone' one), leave News feeds on 'Ready in advance'. 2. Settings > Reader > Offline reading: wait for 'Last
sync' to show a time and 'documents saved' to count them; note 'Storage' (IndexedDB or SDK, with the chunk size) and 'Protected from
automatic clearing'. 3. Airplane mode on. 4. Close the Even app completely and reopen it. 5. Open HUD Desk: it should open the Reader list with
'[Kind|On phone]' rows (not 'Cannot reach your PC'); open a document, turn pages, long-press for Contents/Find. 6. Report: did the plugin
open at all with no internet, did the list survive the restart, how long it took to show, the Storage line. 7. Airplane mode off: the place
you read is sent at the next sync (Settings 'changes waiting to send' goes to 0). NOT done: (a) ADDENDA 1 and 2 from the coordinator
(Reader list tab row '[Saved {n}]  News {n}  PC' replacing 'Browse PC folders' and 'News', unread counts moved into it): not started; it
rewrites the lead rows that many ui tests and the news-allowance worker's News code rely on, so it needs its own worker on top of this branch;
(b) nothing was run on a real phone or glasses: whether the plugin opens offline, IndexedDB persistence across Even restarts and its quota,
the SDK's size limit, and the offline start time are unknown; (c) offline find uses the stored text as a phrase search (the bridge's word
search is not reproduced); (d) a News article opened from a 'When I open it' feed is saved only if opened while connected; (e) no version
bump, beta, bridge restart or push (the brief); (f) the offline list is reached only when Reader was the saved module (Coding etc. keep the
offline page, per the brief).

2026-12-07 UTC beta 1.0.215: worker news-allowance merged (Cursor, 3cacdcc) with the follow-up Orca started for the two queued
addenda (40467dd; it did start this time). Coordinator read the diffs: access types with preset defaults (metered:
Washington Post, SCMP, Economist; free-stories: NYT, FT, WSJ; subscription: Bloomberg; free: the rest); 'used' per site
per UTC month, schema.org isAccessibleForFree true not counted (extension/lib/page-access.js now also returns `free`; no
extension version change, older extensions still work); a captured meter banner preferred; front-page titles: heading,
aria-label or longest text, kickers and ages stripped, photo credits never, rows under 4 words without a heading dropped;
WSJ rule '-<8 hex>'. Version: app 1.0.215; bridge/ changed, BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.215. Checks on
merged main: tsc clean; npm test 1305 tests, 1303 pass, 0 fail, 2 skipped; beta:update RC 0, channel beta = 1.0.215; app
build RC 0; bridge:restart exit 0 (health 200 after 2.1 s); bridgeVersion 1.0.215. Live: access types as the presets
say; CNN and WSJ front pages re-read via=chrome, 0 of 40 titles under 4 words each, no photo credits or tickers. Still
wrong: WSJ titles are the summary sentences (longest text won), CNN keeps bare 'Analysis' kickers and one
headline+subtitle run-on; The Province shows only summaries because 6 of 10 complete articles (1,236-2,244 words, no
subscribe prompt) were classed 'teaser (not free, ...)'. Worker news-fixes-2 (Claude) started for both. NOT done: his
G2/phone check; a real meter banner seen live.

2026-12-07 UTC worker news-allowance (Cursor, branch eugene8080/news-allowance): each News feed has an access type and
metered papers show used/total. Eugene: "you should show in the news feed list which ones have a monthly allowance and show
how many used out of how many total in which other ones just have preset free articles". Done: access
`subscription`|`metered`|`free-stories`|`free` on feeds and presets (Bloomberg subscription; WaPo/SCMP/Economist metered;
NYT/FT/WSJ free-stories; BBC/CBC/Guardian/Province/CNN free; custom free); phone select + metered allowance (1–100);
used per site per UTC month in `news.json` meters (full loads that are not schema.org free; pageAccess now reports
`free`); `parseMeter` prefers a captured banner ("N of M free articles", "N free articles left", "You have N articles
remaining"); glasses right label Subscribed / Free stories / Free / `2/5` / `2 used` / Used up; phone Used this month
line. Exhausted still allows open. Addenda (same branch): front-page titles pick the best anchor (heading/aria, else
longest; never photo credits; strip age/kicker; drop under-4-word non-heading); WSJ page rule = `-` + 8 hex; metered
headline list row 0 shows the budget; known-free headlines show Free. Docs: docs/reader.md. Checks: tsc, npm test, app
build (this worker). NOT done: version bump, beta, bridge restart, push (brief); live re-check of CNN/WSJ titles after
the fix; his G2/phone check.

2026-12-07 UTC beta 1.0.214: workers news-sources (Cursor, ec753c9) and news-sources-2 (Claude, a649230, same branch; Orca's automatic
follow-up for the queued addenda stuck at awaiting_agent and was stopped, the coordinator started news-sources-2 with one
combined brief) merged. Coordinator read the diffs: front-page jobs make no Reader record (addBrowserPage keeps the HTML
for links); extension 1.0.9 copies an XML document as its XML text only when contentType is XML; MAX_FEEDS 30; presets
carry paper, site, paywall and mode ('open' for Washington Post, SCMP, Economist, FT, WSJ); SUBSCRIBER_STREAK_STOP 3.
Merge conflicts resolved by hand: tests/ui.test.mjs (both new tests kept), CLAUDE.md and this log (both sides kept).
Version: app 1.0.214; bridge/ changed, BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.214; extension 1.0.9 (Eugene reloads
it in his Work Chrome). Checks on merged main: tsc clean; npm test 1300 tests, 1298 pass, 0 fail, 2 skipped; beta:update RC
0, channel beta = 1.0.214; app build RC 0; bridge:restart exit 0 (this session, health 200 after 1.6 s); bridgeVersion
1.0.214. Live: his 8 URL feeds got their presets on load (bbc, cbc, guardian, economist, ft, wapoWorld, wsjWorld, scmp);
mode 'open' for Economist, FT, Washington Post, WSJ, SCMP, 'ahead' for the rest; preload set back to 10; preloads
through the Work profile (04f1fd) ready in 4-5 s; feeds read via=fetch. theguardian.com is now on his Chrome list, but
the Guardian feed's Chrome job was not claimed in 90 s (`queued_to_claimed_ms=-`), so the feed stays 'HTTP 403': the
Work profile's extension has not allowed theguardian.com and still runs 1.0.8. NOT done: his Allow of theguardian.com
and Reload to 1.0.9 in the Work profile; his G2 look at the paged feed list.

2026-12-07 UTC worker news-sources-2 (Claude, branch eugene8080/news-sources, builds on ec753c9; not released): 30 feeds, feeds read through Chrome, WSJ, readers without a subscription, per-feed preload mode, paged feed list. Eugene: "for users of our app who do not have a Bloomberg subscription, make sure they have an RSS feed to get the free articles too"; "my goal is to do what we did with New York times and show the articles that are free"; on metered sites the background preload may use up the monthly free articles; the glasses' feed list overflowed with 10 feeds. Done: (1) MAX_FEEDS 30 (bridge, phone); the glasses' feed list now pages (main.ts showNewsFeeds: listRows()-1 rows a page, count label, cursor kept on the feed, row 0 never the cursor; tests/ui.test.mjs with 10 and 30 feeds, native and Terminus; the brief's 'already pages' was wrong). (2) A feed whose own fetch is refused (401/403/429/451, other 4xx except 404/410) and whose site is on the Chrome list is loaded by the PC's Chrome with the front-page job; extension 1.0.9 (manifest bump, send-core.js copyPage) sends an XML document as its XML text; chromeFeedText also reads an older capture of Chrome's XML viewer (#webkit-xml-viewer-source-xml). Not checked live: the XML capture in real Chrome (no network). Log lines end `via=fetch|chrome`. Coordinator correction: the feed that answers 403 is The Guardian (not The Economist); theguardian.com is not on his Chrome list, so that feed needs the site added. (3) WSJ presets: World, Markets, U.S. Business, Technology, Politics (feeds.content.dowjones.io, skip /video/ and /podcasts/) and a front page (page kind, generic rule, not checked against the live page). Add select grouped by newspaper (`paper`), a note for `paywall` presets. 21 presets. (4) A preset with the same URL attaches to an existing URL feed on load (readNews) and on add (no 409; the user's name stays, the default host name becomes the preset's). (5) No readable article in a feed: its headlines list as `summary` rows (marker Summary, nine languages), a click opens the feed's description as the Preview document, no page load; as soon as one article is readable the list shows only readable ones (this replaces the brief's 'readable first, summary rows follow': coordinator clarification, Eugene's NYT model). Limits: per feed and refresh the preload stops after 3 subscriber-only results in a row; a feed whose last 20 tries (`recent` in news.json) gave no readable article tries at most 2 items per refresh. Phone status line 'No full articles with this login: headlines and summaries'. (6) Per-feed preload mode (coordinator addendum): `preloadMode` 'ahead' | 'open'; 'open' (default for Washington Post, SCMP, Economist, FT, WSJ presets and matching URL feeds) fetches nothing in the background, lists every headline (unknown ones `unopened`, marked Summary, a click fetches), hides known subscriber-only ones with 'Only articles I can read' on; phone select per feed with a note; POST settings `{ preloadMode: { id, value } }`. In 'open' feeds the feed's description is reachable only from the failure page after an open, not from an unopened row. Docs: docs/reader.md 'News feeds', README, store/features.md feature list (not whatsnew). Tests offline: 30 feeds, 403 through a fake Chrome job, preset attach, all-teaser summaries and the 3-in-a-row stop, the 20-try rule, one free story among teasers, WSJ skip rules, preload modes, phone select and groups, feed-list paging. NOT done: version bump, BRIDGE_VERSION, beta, bridge restart, push (coordinator); a live Chrome load of any feed or front page; adding theguardian.com to his Chrome list; installing extension 1.0.9 (Reload; the beta install doc still says 1.0.8); a real-device look at the paged feed list.

2026-12-07 UTC worker news-sources (Cursor, task task_39c892335ec6, branch eugene8080/news-sources): News front pages through the
PC's Chrome, and presets for nine more sources. Eugene, on beta 1.0.211: CNN as a News source that reads the site's front page
through Chrome and takes article links in page order (CNN RSS is dead); also BBC, CBC, The Economist, FT, The Guardian, The
Washington Post, the South China Morning Post and The Vancouver Province. Done: settings.json `news.feeds[].kind` is `rss` or
`page` (absent = rss; an old settings file still loads). A page feed's URL is a home page. Refresh: if the site is on 'Fetch
through the PC's Chrome', one Chrome job that is not a Reader document (the bridge keeps the returned HTML, makes no record);
else the bridge's own fetch. Links: document order, https, same host or a subdomain of the listed site, at most 40. CNN and
Washington Post: a dated path; The Province: `/news/` plus a hyphen slug (checked 2026-12-07: `/news/<slug>` and
`/news/<section>/<slug>`; the plain homepage HTML had no article hrefs). Custom front page: generic rule (2+ segments, last a
hyphen slug or a dated path; video/audio/account/section indexes dropped). Title = link text or heading; no description. Then
the same preload, pace, cap, 'Only articles I can read', expiry. Presets (15): Bloomberg, NYT, BBC News top stories, CBC top
stories, The Guardian international, The Economist latest, Financial Times home, Washington Post world/politics/U.S., South China
Morning Post news, The Province, CNN front page, Washington Post front page, The Province front page. Skip rules as specified.
Phone: one select 'Add a news source' + Add; already-added presets omitted; the address form chooses Feed (RSS/Atom) or Front
page. Each preset has a site, so the status line and Chrome-list button still work. i18n: new strings in nine languages. Docs:
docs/reader.md, README, store/features.md feature list (not whatsnew). Research GET 2026-12-07: edition.cnn.com and
washingtonpost.com HTML from this PC included dated article links (a proxy fetch earlier saw an app shell); theprovince.com
still 10 hrefs, no articles. Capture: a home page waits for readyState complete / body text under the current copyPage rules,
so the extension is unchanged (1.0.8). Bridge-side: addBrowserPage for a links job accepts HTML without Readability's 100
characters. Chrome copy still refuses HTML over 5 MB. Checks: tsc clean; npm test 1281 tests, 1278 pass, 0 fail, 3 skipped;
app build ok. NOT done: version bump, beta, BRIDGE_VERSION, bridge restart, push
(coordinator); live Chrome load of these front pages; Eugene adding sites to the Chrome list and extension grants; raising
MAX_FEEDS above 10.

2026-12-07 UTC beta 1.0.213: worker heading-cursor merged (Cursor). Coordinator read the diff: show() snaps a selected heading to the
nearest selectable row (snapListCursor); the swipe step returns (stays) when the next row is past either end or a heading
and there is no page to turn; the dimming list keeps its wrap. App only: bridge/ unchanged, BRIDGE_VERSION stays 1.0.212,
no restart. Checks on merged main: tsc clean; npm test 1284 tests, 1282 pass, 0 fail, 2 skipped; beta:update RC 0,
channel beta = 1.0.213; app build RC 0. Also 2026-12-07: Eugene asked for the Wall Street Journal and
for readers without a Bloomberg subscription to still get its free articles; sent to worker news-sources as an addendum
(WSJ feeds on feeds.content.dowjones.io checked live: RSSWorldNews 71 items, RSSMarketsMain 61, WSJcomUSBusiness 85,
RSSWSJD 40, RSSUSnews 40, socialpoliticsfeed 21, RSSOpinion 100, RSSLifestyle 55; the old feeds.a.dj.com feeds stopped
2025-01-27; all 10 Bloomberg reads in his subscriber Chrome declared a paywall). NOT done: his G2 check.

2026-12-07 UTC worker heading-cursor (Cursor, branch eugene8080/heading-cursor): the glasses' cursor no longer lands on a list's heading row.
Eugene, on the G2 (beta 1.0.212): "On the new news page on the G2, the top row shows news feeds and you can move the cursor to it but you
can't click on it which is a little bit misleading. I don't think the cursor should be able to reach that." Cause: pixel-font and native
aligned lists step with SCROLL_TOP/SCROLL_BOTTOM; headings are skipped, then when there is no page to turn the old clamp
`Math.max(0, Math.min(items.length - 1, next))` put the cursor on row 0. News feeds (pickHead, headings [0], no onPreviousPage) hit this
from row 1 going up. Done (app only; bridge/ untouched; main.ts change is the cursor snap and the step, not openNews): (1) show() moves a
`selected` that sits on a heading to the nearest selectable row; a list that is only headings keeps selected -1. (2) A step past the first
or last selectable row with no page to turn leaves the cursor where it is; the extra-dimming list keeps its wrap; paging
(onPreviousPage / onNextPage) is unchanged; module-list row 0 stays selectable. Bluetooth keyboard Up/Down already send the same scroll
events. (3) Native list font: a pickHead list is alignedList, so the firmware page has no ListContainer; the head is a separate text
container (MENU_HEAD), as the pixel layout draws it in the tile head. The compact fallback is compatibility text, still no firmware list.
The firmware cursor cannot reach that heading, so a click on it is not remapped to Back. Prompt/new-session firmware lists have no heading
row. Tests: tests/ui.test.mjs 'list cursor: a heading row is never selected...' (News feeds native and Terminus, headlines, library roots,
module list row 0, news paging from row 1, PDF conversion picker with lead headings). Checks: tsc clean; npm test 1284 tests, 1281 pass,
0 fail, 3 skipped (ffmpeg, SIGTERM on Windows, widest-string report); app build RC 0. NOT done: no version bump, beta, bridge restart or
push (coordinator); no G2 check; News sources worker may still edit openNews in the same file.

2026-12-07 UTC beta 1.0.212: worker ai-missing-model merged (Claude). Coordinator read the diff: CATALOG_ENGINES = local, codex,
cursor, openrouter; engines() keeps such an engine on defaultModel with `missingModel` when the saved model is absent from
a catalog that has real models (an empty or failed catalog changes nothing); send() moves a chat whose model left the
catalog to the engine's current model, logs `[ai] <engine> chat model missing, using <model>`, and saves it with the
reply's `replacedModel`. Side effect the worker noted: a saved Codex model hidden from the list counts as missing.
Version: app 1.0.212; bridge/ changed, BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.212. Checks on merged main: tsc
clean; npm test 1283 tests, 1281 pass, 0 fail, 2 skipped; beta:update RC 0, channel beta = 1.0.212; app build RC 0;
bridge:restart exit 0 (this session, health 200 after 1.5 s); bridgeVersion 1.0.212; all seven engines available. NOT done: a real-phone look at the note.

2026-12-07 UTC worker ai-missing-model (Claude, branch eugene8080/ai-missing-model): an engine whose saved model is gone no longer
disappears from AI Chat. Cause (found by the coordinator, bridge 1.0.210): the saved local model was no longer installed, so
`engines()` set `ready = catalog.includes(model)` false and the app hid Ollama. Done: (1) bridge/ai-engines.mjs: for local, codex,
cursor, openrouter (new export CATALOG_ENGINES) with a non-empty catalog (codex/cursor: more than 'auto') and a saved model not in it,
the row uses the default model (preferred if installed, else the first) and carries `missingModel` = the saved name; local stays
available. An empty catalog still gives local `available: false`. Claude (any alias works), Gemini (cache) and Antigravity unchanged.
(2) bridge/ai-chat.mjs send(): the smaller change, not the error path: if the chat's model is not in its engine's current list (same
engines), the turn uses the engine's current model, the chat record's model is updated (modelLabel and effort cleared), the reply
carries that model and `replacedModel`, log `[ai] <engine> chat model missing, using <model>`. Uses the cached engine list (10 s), not a
fresh probe. (3) Phone Settings > AI Chat: note 'Saved model {0} is not installed; using {1}' (aiModelMissing, nine languages) under the
engine's controls while `missingModel` is set; api.ts AiEngine.missingModel. (4) tests/ai-missing-model.test.mjs (6 tests, fake Ollama
and provider, no network). (5) docs/ai-chat.md 'A saved model that is no longer installed'. NOT done: no version bump, beta, bridge
restart or push (coordinator); no look at the note in a real phone browser; `replacedModel` is not shown on the phone or glasses beyond
the new model label; Codex's catalog lists only visibility 'list' models, so a saved hidden Codex model now counts as missing.

2026-12-07 UTC beta 1.0.211: worker settings-collapse merged (Claude). Coordinator read the diff: SETTINGS_FOLDS (12 cards, 6 Reader
parts) use the existing card-toggle markup and renderFolds(); state in the phone pref 'phone-settings-open' (added to
PHONE_PREF_KEYS); revealSetting(id) walks up from the element, opens each fold and the page, saves, then scrolls. Merge
conflict in app/src/phone-news.ts resolved by hand: the worker's 'Open Fetch through the PC's Chrome' button kept, with
news-fixes' label.check switch. App only: bridge/ unchanged, BRIDGE_VERSION stays 1.0.210, no restart. Checks on merged
main: tsc clean; npm test 1277 tests, 1275 pass, 0 fail, 2 skipped; beta:update RC 0, channel beta = 1.0.211; app build
RC 0. NOT done: a real-browser or dark-theme look (the worker had none either); his phone check.

2026-12-07 UTC worker settings-collapse (Claude, branch eugene8080/settings-collapse): collapsible Settings sections on the phone page.
Eugene, on beta 1.0.209 with a screenshot of Settings > Reader: "the fetched through PC's chrome text was very difficult to find you
need to bold it or make it bigger. also our settings menu is far too large now we need to make each section collapsible". Done (app
only; bridge/ untouched): (1) the 12 Settings cards after the connection card (Appearance, Glasses display, Glasses preview, Bluetooth
keyboard, Local or cloud AI, AI Chat, Calendars, Email accounts, Messaging networks, Reader, Language, Help) use the module cards'
`card-toggle` markup (h4.card-t > button#<name>-toggle, chevron, aria-expanded, aria-controls <name>-fold); fold names set-appearance,
set-display, set-preview, set-keyboard, set-localcloud, set-ai, set-calendar, set-mailaccounts, set-chatnets, set-reader, set-language,
set-help; each title keeps its old id (aria-labelledby unchanged); folded by default; the opened ones are saved on the phone under the new
pref 'phone-settings-open' (main.ts PHONE_PREF_KEYS; not in demo-mode's SHARED_PREF_KEYS, so demo mode keeps its own list, as 'phone-open'
does). The connection card keeps its own status button: open while unpaired or offline, folded when connected (unchanged). The bridge-update
notice sits in that card outside any fold, so nothing hides it. (2) The Reader card's parts fold one level down (h5.send-part > button
.card-toggle.part-toggle, bold): part-library, part-news, part-bookmark, part-share, part-ext and a NEW part-browser 'Fetch through the PC's
Chrome' (div#send-browser, now a sibling of the extension part inside Send to HUD Desk, holding send-browser-sites, -help, -save, -status; all
ids kept; the label became aria-label on the textarea). (3) phone.ts revealSetting(id) opens every fold above an element (and the Send to HUD
Desk disclosure), shows the Settings page, saves the folds, then scrollIntoView; exported on the phone object. Callers found: the News status
button (new). Not routed through it because nothing needs it: the bridge-update notice and warn dot (the dot is the bar's Settings button; the
notice is in the connection card, always visible), Ctrl+6 and the bar's Settings button (top of the page, nothing opens), the keyboard-warning
button (phone-header.ts; it does not point into Settings; checked), and no module page links to a Settings part. The only scrollIntoView or
focus call into Settings in app/src is the new one. (4) News feeds status: a feed with chrome === false gets the button 'Open "Fetch through the
PC's Chrome"' (i18n newsOpenChromeList, nine languages) that calls reveal('send-browser-sites'); phone-news.ts changed in that one place and a
new optional `reveal` dep. Tests: tests/reader-card.test.mjs (every card folds, default folded, state kept across a reload, connection card
open when unpaired, Reader parts fold, the new part holds the site list, revealSetting), tests/reader-news-app.test.mjs (the button),
tests/reader-send.test.mjs (heading markup, four parts). Docs: docs/reader.md 'Fetch through the PC's Chrome'. NOT done: no version bump, beta,
bridge restart or push (coordinator); no site/ or store/ edit; no look at the page in a real phone browser or in the dark theme (the fold CSS
reuses the module cards' rules and theme variables; two small rules added in app/index.html after `.card-toggle .chip:empty`).

2026-12-07 UTC beta 1.0.210: worker news-fixes merged (Cursor). Coordinator read the diff: readerPageSize native = 8 less each lead
row after the first; the News switch is label.check + role=switch; reader-news.mjs pauses a feed after one preload whose
failure chromeCanFix() and whose site is not on the Chrome list (the try is not counted, item.chromeWait), and
chromeListChanged() (called from POST /api/reader/settings when browserSites change) resets those items and pumps.
Items that failed before this build carry no chromeWait, so their used tries stay. Version: app 1.0.210; bridge/ changed,
BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.210. Checks on merged main: tsc clean; npm test 1272 tests, 1270 pass,
0 fail, 2 skipped; beta:update RC 0, channel beta = 1.0.210; app build RC 0; bridge:restart exit 0 (this session, health
200 after 1.6 s); bridgeVersion 1.0.210. Live after the restart: Bloomberg 18 items, 10 ready; NYT 21 items, 11 ready,
0 failed (the 1.0.209 preload's later refreshes fetched the earlier failures through Chrome).
Live NYT, same day, before this release (bridge 1.0.209): Eugene saved nytimes.com (and edition.cnn.com) on the Chrome
list and allowed both in the extension options of one Chrome profile (short id bdf4f6). POST /api/reader/news/open:
story 3 ready through bdf4f6 in 11 s (paywall=present); story 1 failed once `load-timeout:status-loading` (the
extension's 23 s CAPTURE_MS), then ready in 8.8 s (11,261 characters); story 2 failed twice with the same code. CNN:
its RSS (http://rss.cnn.com/rss/edition.rss; no https) was last built 2024-08-22, newest item 2023-03-31, so no CNN feed
was added. NOT done: the NYT load timeouts are not investigated; settings-collapse (Claude) still running.

2026-12-07 UTC worker news-fixes (Cursor, task task_682fa22f5fcd, branch eugene8080/news-fixes): three fixes to Reader News
after beta 1.0.209. (1) Glasses: Native Reader list overflowed with 'Browse PC folders' and 'News' (row 0 + 2 lead rows + 8
documents = 11 rows; Native has 10). `readerPageSize` now shrinks the Native page by lead rows beyond the first (8 with
none or one lead, 7 with both). Pixel fonts already subtracted `readerLead()`. Tests: Native browse only (unchanged
1-8), news only (1-8), browse + news (1-7, Next/Previous page, cursor kept on a document after a refresh); Terminus with
both leads requests `listRows - 1 - 2`. (2) Phone: Settings > Reader > News feeds 'Only articles I can read' is
`<label class="check"><input type="checkbox" role="switch">` with the label beside it, as the other Settings switches;
the old `#news-list .library-root label.row` rule is gone. (3) Bridge: a preload failure that only the PC's Chrome can
fix (`chromeCanFix`) while the site is not on 'Fetch through the PC's Chrome' pauses that feed until the next refresh
(one probe per refresh), does not count the try, logs `news feed=<id> paused (site not on the Chrome list)` once per
refresh; adding the site (POST /api/reader/settings browserSites) resumes those items at once with tries reset; untried
items stay 'new' and fetch when opened; a feed the bridge's own fetch can read is unchanged. Tests: fake hooks, injected
clock, no network. Checks: tsc clean; npm test 1272 tests, 1269 pass, 0 fail, 3 skipped; app build ok. NOT done: version bump, beta, bridge restart, push (coordinator); live NYT
preload after adding nytimes.com to the Chrome list; Eugene's G2 check of the Native list.

2026-12-07 UTC beta 1.0.209: worker news-feed merged (Claude). Coordinator read the diff: bridge/reader-news.mjs decides which links
to fetch and when; the fetch is the Reader's link path (linkIn with `news: <feed id>`), so Chrome, Wayback and the paywall
rules are unchanged; record.chromeTeaser is set only when a Chrome profile claimed the job and returned a teaser, so a
bridge-only teaser is never hidden as 'subscriber only'; the preload waits while a link the user asked for is fetched;
drop() removes only records that carry `news`; logs carry feed ids, record ids and counts, no titles or links.
Version: app 1.0.209; bridge/ changed, so BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.209. Checks on merged main: tsc
clean; npm test 1269 tests, 1267 pass, 0 fail, 2 skipped; beta:update RC 0, channel beta = 1.0.209; app build RC 0.
Bridge restarted (npm run bridge:restart exit 0; started in this session, health 200 after 1.5 s); /api/capabilities
bridgeVersion 1.0.209. Live: the Chrome list has bloomberg.com, not nytimes.com, so only the Bloomberg preset was added
(POST /api/reader/news/settings, Eugene's choice 'just Bloomberg now front page', preload 10). First refresh from the
bridge itself: `news feed=<id> http=200 items=17 new=17 queued=10` (20 feed items less 3 video/audio). Preload, about
7 min: 10 of 10 `result=ready`, all engine=browser through his PC's Chrome (two profiles), 2.2-20.3 s each,
`paywall=appeared` (2) or `present` (8); 290-635 words each, none flagged as a teaser; the 10 records are not in the
main Reader list (GET /api/reader/list). The headline list shows 17 rows: 10 ready, 7 new. NOT done: the NYT
preset (waits on nytimes.com in his Chrome list and the extension grant); 'Keep in Reader' and a phone Home > Reader
headline list (worker, recorded above); his G2 check.

2026-12-07 UTC worker news-feed (Claude, task task_9455c04dbf0e, branch eugene8080/news-feed): Reader News, full articles from
a news feed. Eugene (TODOS.md 'News of his subscriptions, full text'): "1.go 2. just Bloomberg now front page. 3. 10"; later
the New York Times' free stories ("you do need to log in to access the free articles"). Done: bridge/reader-news.mjs
(settings.json `news` validated like `library`: https, at most 10 feeds, unique ids, preload 0-20 default 10; RSS 2.0 and
Atom read with the public fetch, 2 MB, 5 redirects, ENTITY refused; the feed's order kept; Bloomberg skip rule for
/news/videos/ and /news/audio/; presets bloomberg and nyt; refresh at start, every 30 min, and on a list open older than
5 min; one refresh per feed at a time; preload = N READABLE articles, in feed order, one at a time with a 30 s pause, at
most 100 fetches per feed per UTC day, a failure once per refresh and 3 times in all; per-feed 'Only articles I can read'
(default on): a PC-Chrome teaser is hidden, retried once after 24 h; a bridge-only teaser stays listed). The fetch is the
Reader's own link path (linkIn with `news: <feed id>`, so Chrome, Wayback and the paywall rules are unchanged; record.chromeTeaser
marks a teaser that Chrome itself got). News records are kept out of the main list, unread count and search; expiry removes
only records carrying `news`, 48 h after the item left the feed; a link the user shares takes the article into the list.
Routes: GET /api/reader/news, POST /api/reader/news/settings, GET /api/reader/news/list, POST /api/reader/news/open and
/preview; capabilities.readerNews (number of feeds). Glasses: Reader list 'News' row after 'Browse PC folders', a feed list
when there are several, headline rows with age or state, the article in the normal view, double-click back to the same
row, a fetch that fails shows its reason and a click reads the feed's description as a document marked Preview. Phone:
Settings > Reader > News feeds (presets, address, remove, switch, preload, a status line per feed that also says when the
site is not on the Chrome list). 32 strings in nine languages. Docs: docs/reader.md 'News feeds (2026-12-07)' and the Bridge
API rows, README, store/features.md feature list. Tests: tests/reader-news.test.mjs (service on fake hooks and an injected
clock: order, skip rule, N readable, pace, priority, cap, expiry, retry, settings, no feed = no request),
tests/reader-news-bridge.test.mjs (routes; a Chrome teaser through the real browser-job routes), tests/reader-news-app.test.mjs
(rows in nine languages, phone settings), News tests in tests/ui.test.mjs. Checks: tsc clean; npm test 1269 tests, 1266 pass,
0 fail, 3 skipped; app build ok. No new dependency (linkedom was there), no extension change. NOT done: version bump,
beta, bridge restart, push (coordinator); BRIDGE_VERSION and LATEST_BRIDGE_VERSION are not changed (bridge/ changed: the
release sets both); 'Keep in Reader' (the article menu is at its row limit; sharing the link keeps it); a Home > Reader
headline list on the phone; the bridge's own fetch of the real feeds is NOT checked (the log line `news feed=<id> http=...`
shows it after the release); nothing run against Chrome or a G2; the feed and the Chrome-list entry for nytimes.com
are Eugene's steps (the phone adds the presets; the site is not added to 'Fetch through the PC's Chrome' automatically).

2026-12-07 UTC: Eugene checked Ctrl+6 on beta 1.0.208 ("yes all three work": Ctrl+6 shows Settings, Ctrl+6
again shows the module page, Ctrl+6 in the reply box types nothing). Its TODOS item moved to docs/todo-history.md.
Open from it: site/index.html and the store gallery still say Ctrl+1-5 (a site push needs his approval).

2026-12-07 UTC beta 1.0.208: worker ctrl6-settings merged (Cursor). Eugene: "keyboard : ctrl + 6 should be settings. we
shtop at Ctrl + 5". Coordinator read the diff: ideKey case '6' calls phone.showSettings (now exported; the bar's
Settings button) or, on Settings, phone.showModulePage; the glasses do not change; Ctrl+1..5 keep the phone on Settings
(his 2026-12-03 rule); keysAll 'Modules, Settings' row in nine languages; README and store/features.md feature list.
App only: bridge/ unchanged, BRIDGE_VERSION stays 1.0.205, no restart. Checks on merged main after the release edits: tsc clean; app build ok; beta channel 1.0.208. npm test: the
first full run had 1 failure, tests/setup-macos.test.mjs 'Could not update ... config.json: EPERM' after its 2 s
rename retry (scripts/setup-macos-config.mjs; a file lock under full-suite load, unrelated code); the file alone
passed 5 of 5; a second full run: 1245 tests, 1243 pass, 2 skipped, 0 fail. If it fails again, lengthen that
retry.
Also: Eugene checked the red keyboard button on 1.0.207 ("all 6 work": red at start and after a screen lock, dashed
after the tap, green on the first key, switch off = grey, both themes); its TODOS item moved to docs/todo-history.md.
NOT done: site/index.html and the store gallery still say Ctrl+1-5 (a site push needs his approval); his phone check
of Ctrl+6.

2026-12-07 UTC worker ctrl6-settings (Cursor, task task_c6d4ac1aba5e, branch eugene8080/ctrl6-settings). Eugene,
2026-12-07, with a Bluetooth keyboard: "keyboard : ctrl + 6 should be settings. we stop at Ctrl + 5". Done: Ctrl+6
(Ctrl or Meta, not with Alt) does what the bar's Settings button does: the phone shows Settings at the top; the
glasses stay. Ctrl+6 while Settings is showing returns the module page (showModulePage), so the keyboard can leave
Settings. Ctrl+1..5 on Settings still keep the phone on Settings (2026-12-03). Same as those keys in a focused
draft box: the box keeps the key; draft-keys.ts does not type a 6 (Ctrl/Meta are never text). keysAll (nine
languages): 'Modules, Settings' / Ctrl+1-5 · 6, same row count; fit tests pass. Feature list, README Keyboard,
main.ts IDE-keys comment. Tests: Ctrl+6 Settings and back; glasses module unchanged; Ctrl+2 on Settings stays;
help names Ctrl+6; Ctrl+6 in the reply box does not type 6; one offered module; unpaired. Checks: tsc clean;
npm test 1245 (1242 pass, 3 skipped, 0 fail); app build ok. App only: bridge/ unchanged. NOT done: version
bump, "Paste: what's new", beta upload, push (coordinator); his phone check; site/index.html still says
Ctrl+1 to 5 (a site/ push deploys the website); store listing and gallery still describe the old keys
screenshot; TODOS.md left for the coordinator.

2026-12-07 UTC beta 1.0.207: worker key-red-always merged (Claude). Eugene on 1.0.206: "keyboard is not obvious enough i
think it just needs to be red even if 'never connected' I just opened the app after update. i use BT keyboard many
times, it did not show red." Cause: 1.0.206 saved 'phone-keys-seen' only from its own first key, so his earlier
keyboard use did not count. Coordinator read the diff: off is red whenever the Settings switch 'phone-key-warn' is on
(default); KEYS_SEEN_KEY, keysSeen, keyWarns and the SHARED_PREF_KEYS entry removed; tests updated. App only: bridge/
unchanged, BRIDGE_VERSION stays 1.0.205, no restart. Checks on merged main after the release edits: tsc clean; npm test 1243 (1241 pass, 2
skipped, 0 fail); app build ok; beta channel 1.0.207. Also recorded (TODOS.md NYT item): Eugene, after 1.0.205, NYT works logged in, fails logged out
("acceptable"); the bridge log since the 1.0.205 restart shows one NYT link refused by the site on the bridge's own
fetch (nytimes.com still not on the Chrome list) and no desktop page sends, so the logged-out case has not reached the
second pass yet. NOT done: his phone check of the red button; his NYT Chrome-list step.

2026-12-07 UTC worker key-red-always (Claude, task task_ca61bbdcb0c6, branch eugene8080/key-red-always). Eugene,
2026-12-07, after updating to 1.0.206: "keyboard is not obvious enough i think it just needs to be red even if 'never
connected' ... i use BT keyboard many times, it did not show red." Done: the keyboard button is red whenever the state
is off, on every phone from the first start. The only condition is the Settings switch 'Red keyboard button when keys
stop' (phone-key-warn, on by default; off gives quiet grey). Armed (green dashed) and working (accent fill) unchanged.
Removed the 'phone-keys-seen' flag: KEYS_SEEN_KEY, keysSeen and its save in keyArrived, its SHARED_PREF_KEYS entry,
and keyWarns (trivial now; showKeyFocus uses keyWarnOn). An old saved 'phone-keys-seen' value is harmless, no
migration. Comments in app/src/phone-header.ts, app/src/main.ts, app/src/demo-mode.ts, app/index.html and the two
feature-list sentences in store/features.md updated. Tests: tests/phone-header.test.mjs, tests/ui.test.mjs,
tests/key-awake.test.mjs (a fresh phone is red at start; the switch off gives grey; reload with the switch off is
grey); tests/phone-keys.test.mjs needed no change. Checks: tsc clean; npm test 1243 (1240 pass, 3 skipped, 0 fail);
app build ok. App only: bridge/ unchanged. NOT done: version bump, "Paste: what's new" block, beta upload, push (the
coordinator's release step); his phone check.

2026-12-07 UTC beta 1.0.206: worker key-warning merged (Cursor). Coordinator read the app diff: phone-header.ts
keyButtonClass(state, warn) gives quiet / 'warn' (red) / 'wait' (green dashed) / 'on' (accent); keyWarns(seen, on);
the flag 'phone-keys-seen' is saved on the first key (keyArrived) and the switch 'phone-key-warn' in Settings >
Bluetooth keyboard (on unless saved 'off'); both are SHARED_PREF_KEYS (a demo switch keeps them). Every keyboard look
has a 2px border (the quiet one was 1px), so the header row does not move; the width model counts it
(KEY_BORDER_PX 2, TOOL_BORDER_PX 1 for Black screen). Dark: --bad fill, black ink; light: #c5221f, white ink; no
orange. Coordinator fix at the merge: a triple space in store/features.md. App only: bridge/ unchanged,
BRIDGE_VERSION stays 1.0.205, no restart. Checks on merged main after the release edits: tsc clean; npm test 1243 (1241 pass, 2
skipped, 0 fail); app build ok; beta channel 1.0.206. NOT done: his phone check (TODOS.md).

2026-12-07 UTC worker key-warning (Cursor, task task_242186f0717b, branch eugene8080/key-warning). Eugene,
2026-12-07: "the even app's keyboard button needs to be a very obvious warning color when the keyboard is not
connected"; chose option 1, red fill, "only on a phone that has used a keyboard" (no orange or amber: his
2026-11-30 "I don't like the orange color"). Done: the header keyboard button has four looks that keep the
same 2 px border so the row does not move: quiet grey (off, before a key has ever arrived, or the Settings
switch off); red fill (`--key-warn` / `--key-warn-ink`: dark `--bad` #ff5f56 with black ink, light #c5221f
with white) when off after this phone has used a keyboard; green dashed outline while armed; accent fill
while working. First key saves phone-only `phone-keys-seen` = '1' (shared across demo, like the theme and
keep-awake; a demo switch does not clear it). Settings > Bluetooth keyboard: 'Red keyboard button when keys
stop', on by default, saved `phone-key-warn`. Warning title/aria 'BT keyboard not connected: tap' (nine
languages); the visible word is unchanged. App only: bridge/ unchanged. Checks: tsc clean; npm test 1236
(1233 pass, 3 skipped, 0 fail); app build ok. Header still fits 360 px in all nine languages (the extra
1 px of border each side). NOT done: version bump, beta upload, push (coordinator); a live phone check
(his, after release); the optional one-line note under the switch (the card already has the keep-awake
note).

2026-12-07 UTC beta 1.0.205: worker modal-wall merged (Claude). The first start of this task on Codex (2026-12-07) sat at
an empty prompt with no commits: the brief never reached it (Codex also showed under 10% of its weekly limit left);
the coordinator stopped it and restarted the same task on Claude in the same worktree. Coordinator read the bridge
diff: articleFromDocument runs a second Readability pass only when the page has a dialog or aria-hidden/inert content
and the first pass found under 500 characters; dialogs removed, hiding lifted; the second pass wins at 2x and +100
characters; a first pass that is only the box's own words gives null (422). Coordinator change at the merge: the page
is kept as serialized HTML before the first pass and parsed into the spare document only when the second pass runs
(most pages carry aria-hidden icons, so the worker's version parsed a second copy of nearly every page). Bridge
changed: BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.205. Checks on merged main: tsc clean; npm test 1242 (1240 pass, 2 skipped,
0 fail) before and after the release edits; app build ok; beta channel 1.0.205. Bridge restarted 2026-12-07 (npm run
bridge:restart exit 0; started in this session, session 1 still Down; health 200 after 1.6 s); /api/capabilities
bridgeVersion 1.0.205. NOT done: a live NYT check (his: add nytimes.com to 'Fetch through the PC's Chrome' and
allow it in the extension, then share a gift link; TODOS.md). Also: worker key-warning (Cursor) dispatched for
Eugene's choice from .local/keyboard-warning-options.html: option 1 (red fill while keys are not arriving; green
dashed outline while waiting; green while working), only on a phone that has used a keyboard, with a Settings
switch; no orange (his 2026-11-30 rule).

2026-12-07 UTC worker modal-wall (Claude, task task_1e93c2f34ef4, branch eugene8080/modal-wall). Gift article behind a
sign-up box: the page's app root is (likely) aria-hidden while the box is open, and Readability drops aria-hidden
nodes (inert it keeps; the box with role=dialog + aria-modal it removes itself). articleFromDocument now reads a
spare copy when the page has a dialog or aria-hidden/inert content AND the first pass found under 500 characters
(MODAL_LITTLE_TEXT): dialogs removed, aria-hidden/inert lifted; used when it has at least 2x the characters and 100
more (MODAL_CLEARLY_MORE, MODAL_MIN_GAIN). A first pass that is only the box's own text, with nothing behind it,
returns null (422). A page with no dialog and no hidden content is parsed once, as before; the title comes from the
second pass's heading. Log: `modal=unhidden` on the `page id=` line and in a Chrome job's note. Extension unchanged
(copyPage's drop list does not remove the text); no version bump. Tests: tests/reader-modal.test.mjs (7, synthetic).
NOT done: no live NYT check (his gift link, the mechanism is unverified on the live page); no bridge restart,
BRIDGE_VERSION bump, beta or push (coordinator).

2026-12-07 UTC beta 1.0.204: worker chat-link-reader merged (3e16a8e, Claude). Coordinator read the app diff: links come from each
message's own text (app/src/chat.ts textLinks/chatLink), the long-press row and the click (photo, then voice notes to
transcribe, then the page's links) add through POST /api/reader/add and the PDF flow; backToPage restores the chat's
module, page and reply target; PDFs from Chat and Email share that way back (one code path). App only: bridge/
unchanged, BRIDGE_VERSION stays 1.0.202, no restart. Checks on merged main: tsc clean; npm test and app build (see
the release commit). NOT done: a live G2 check (his; TODOS.md). Also recorded: the NYT gift article sign-up box
(Eugene, 2026-12-07). Bridge log: Android share refused by the site (nytimes.com not on his Chrome site list, only
bloomberg.com); two extension sends with the box open answered 422 (under 100 characters); a send after he closed it
gave the full article (7,976 characters). Not checked on the live page (the Claude Chrome extension was not
connected). Worker modal-wall (Codex) dispatched for a second Readability pass without the modal. Adding nytimes.com
to the Chrome site list and allowing it in the extension is his step (a saved setting and a Chrome permission prompt).

2026-12-07 UTC worker chat-link-reader (Claude Opus 5.5, task task_d5d59731be65, branch eugene8080/chat-link-reader;
app only, bridge/ unchanged). Eugene, 2026-12-06, on a forwarded article in a WhatsApp group: "when someone sends an
article link like this to my WhatsApp can I have a option in the context menu or maybe just one click to send over to
the article fetching?" Done: app/src/chat.ts textLinks/chatLink collect each message's https links from its own text
(a wrapped link is one link), with the reader-text line each starts on (per-line English rows and '\r' breaks
counted); trailing . , ; : ! ? quotes * and a ) ] } the address did not open are dropped; the query is kept, the
#fragment dropped, the host lower-cased; an address stops at a space, < > " `, CJK text or CJK punctuation, or a
glued next http(s)://; plain http is skipped; one entry per address at its newest place; translations add none. Every
network the chat list shows. Glasses (app/src/main.ts): long-press 'Open link in Reader' (id 1124; with a link and the
Reader module; a Chat page has at most seven rows) takes the page's link at once, or 'Which link?' (newest nine, rows
'host/path' cut at 48 bytes) for several, or the conversation's when the page has none. The chat click is now: photo;
else voice notes to transcribe (when the PC can transcribe; before, a voice-note page with transcription off ignored
the click and now falls to the link); else the page's links only. POST /api/reader/add { url }, then the PDF flow
('Adding it to the Reader…', 'Converting…', the article; a refusal shows the bridge's reason). Back: double-click from
the article, the waiting page, the failed-link page and (PDF under 'Ask each time') the engine choice page returns to
the same chat page in Messaging (backToPage restores the module and reply target). Chat and Email PDFs take the same
way back: one code path (addToReader, openWhenReady returnTo), so the PDF test now expects the chat page. Side effect:
a library file that opens on the failed-link or choice page now goes back to its folder page, not the Reader list.
Strings readerOpenLink, readerLinkChoose in nine languages (ja 'リンクを開く': 'リンクをリーダーで開く' is 33 bytes); keysAll's
Enter row now names the link ('Open picture, link' and translations). Docs: README, store/features.md (feature list
only), docs/chat.md, docs/reader.md 'Links from Messaging', TODOS.md, CLAUDE.md. Tests (fakes, invented example.*
addresses): extraction (wrap, punctuation, brackets, query, http, duplicates, translation, CJK, CRLF, line numbers,
labels), menu row with/without link or Reader, one link at once, picker, conversation fallback, click order, refusal,
failed fetch, back to the same page; language fit for the new strings and a 192-byte link adding page. Checks: tsc
clean; npm test 1235 (1232 pass, 3 skipped: ffmpeg absent, Windows SIGTERM, optional width report; 0 fail); app build
ok. NOT done: Email links (bridge/mail-text.mjs drops link addresses; out of scope); a link inside a Beeper HTML anchor
whose text is not the address (bridge/chat-text.mjs keeps the anchor text only; would need a bridge change); version
bump, beta upload, bridge restart, push (coordinator); live G2 check (waits on release).

2026-12-06 UTC beta 1.0.203: worker space-hold merged (7446ff1, Cursor). Coordinator read the app diff: keydown arms a
400 ms timer (auto-repeat ignored), the timer sends LONG_PRESS through glassEvent, keyup sends LONG_PRESS_RELEASE or,
for a short press, the Reader page turn that Space did before (now on key up); blur, page hide, resetGlassHold and
another key release a pending or active hold; text boxes and typed queries still type a space. App only: bridge/
unchanged, BRIDGE_VERSION stays 1.0.202, no restart. CLAUDE.md: restored the indentation the worker's edit dropped
on five lines. Checks on merged main: tsc clean; npm test 1230 (1228 pass, 2 skipped, 0 fail); app build ok. NOT done: a live
check with a Bluetooth keyboard (his; TODOS.md). Eugene is choosing a keypad (tita vibecode preferred over Ulanzi
AU05, which connects through a USB-C receiver only; seller questions in Chinese given to him in chat).

2026-12-06 UTC worker space-hold (Cursor, task task_cb477be37c13, branch eugene8080/space-hold).
Hold Space outside text boxes and drafts is the ring's hold: keydown arms SPACE_HOLD_MS (400 ms; past a
page-turn tap, still a deliberate hold), the timer fires LONG_PRESS through glassEvent, key up fires
LONG_PRESS_RELEASE; a short keyup pages (Shift+Space previous). Auto-repeat ignored; blur, visibility hide,
resetGlassHold and another key clear a pending or active Space hold so a lost key-up cannot leave a
recording running. Space in a text box, draft or typed Find/Open query still types. keysAll (nine languages)
keeps one Space row (`Page, talk` / `Space · hold Space`; Shift+Space still pages and is listed in
store/features.md) so the keys page still fits every pixel font. README, store/features.md, docs/reader.md
and TODOS.md (Garmin remote) updated. UI tests cover short page, hold, release, repeat, blur and a text box.
tsc clean; npm test 1230 (1227 pass, 3 skipped, 0 fail); app build ok. No version bump, beta upload, bridge
restart or push (coordinator releases). Live G2/phone check waits on release.

2026-12-06 UTC beta 1.0.202: worker cloud-label-prefer merged (248c349 and follow-up b576a83, Codex). Coordinator read the
bridge diff: the picture response carries engine, model and modelLabel resolved before the read; a stale
expectedEngine/expectedModel from the app returns the new target before any work (comparison only, it selects
nothing); readouts are cached per engine and model; AI Labels run only on local Ollama (cloud labels returned none
before); 'auto' passes no --model and shows as the engine's default; Marker GPU is reported only when its venv's
Surya settings say cuda/mps (one cached probe). Prefer cloud: pictures Claude, Codex, OpenRouter, Gemini; voice
OpenRouter, Gemini; PDFs Claude first (Eugene's ruling). HELD: the branch's site/index.html, site/privacy.html and
store/privacy-and-terms.md corrections (voice and pictures can go to a cloud engine since 1.0.200), because a push of
site/ deploys the public website and needs his approval; kept on local branch hold/site-cloud-privacy (the site test
needs site/privacy.html and store/privacy-and-terms.md to change together). The app.json microphone permission text
(cloud transcription possible) is in this beta. Merge conflicts in CLAUDE.md, TODOS.md, docs/worklog.md resolved
(all entries kept). Checks on merged main: tsc clean; npm test 1229 (1227 pass, 2 skipped, 0 fail); app build ok. Bridge 1.0.202. Also
recorded: his Bluetooth keypad question and the keypad spec (TODOS.md 'Garmin watch remote'). NOT done: a live
check of the model labels (his); the hold key (offered, not dispatched); the website publication (his approval).

2026-12-06 UTC worker cloud-label-prefer follow-up (Codex, task task_ae675c5ec4d2).
Picture status in the glasses viewer and phone preview uses the bridge's model ID, display label and
local/cloud location. The bridge compares the viewer's last known target before dispatch and keys the
readout cache by engine and model. Reader list and item state report the active PDF processor and model,
including a switch from Marker to the text layer and background library upgrades. Reader and picture
cloud CLIs show the engine's default model when no model is passed. Marker reports GPU if its standard
virtual environment confirms a CUDA or MPS device, otherwise the status says local. Labels are localized
in all nine languages. TypeScript and the app build passed. `npm test` ran 1,229 tests (1,226 passed,
0 failed, 3 skipped: ffmpeg absent from PATH, Windows SIGTERM, optional string-width report).
Checks used fakes. Live G2 and phone verification wait for release. No version bump, beta upload,
bridge restart or push in this worktree.

2026-12-06 UTC worker cloud-label-prefer (Codex, task task_c59c62de6b3b).
The glasses and phone preview name the engine during a slow AI Readout in all nine languages. The usual
picture responses carry the bridge's current choice. A read with a stale expected engine gets the new
choice before dispatch, then the app retries. Readouts are cached per picture and engine. AI Labels
overlays use Ollama vision. With a cloud choice the app skips Labels and the bridge avoids a second cloud
read. Updated microphone permission copy and user-facing picture, voice and PDF descriptions to reflect
local and cloud routing. Prefer cloud tries Claude, Codex, OpenRouter, Gemini for pictures and OpenRouter,
Gemini for voice. Prefer local without Ollama vision uses the same cloud picture order. PDFs still try
Claude then Codex for Prefer cloud. TypeScript and the app build passed. `npm test` ran 1,229 tests
(1,226 pass, 0 fail, 3 skipped: ffmpeg absent from PATH, Windows SIGTERM, optional string-width report).
Checks used fake AI providers. Live glasses and phone preview checks wait for release. No bridge restart,
version bump, beta upload or push in this worktree.

2026-12-06 UTC after beta 1.0.201: Claude picture reading works live. Bridge log after the 1.0.201 restart: five mail
pictures `local-cloud task=image choice=claude duration=8910-19665ms`, none failed. Eugene saw 'Reading the picture
with the local AI…' while Claude read: app/src/main.ts shows the fixed key imageReading for every engine (text
only). He then pressed Prefer cloud: settings.json prefer cloud, voice gemini, image gemini (1.0.200 pick order;
Gemini is refused for this PC). His rulings: "make Claude the default when I click prefer cloud". Worker
cloud-label-prefer started (Codex, ctx_168ec5bd1587): the label names the engine that reads; Prefer cloud picks
Claude for pictures (voice: OpenRouter before Gemini, the display order). His idea: a Garmin tactix 8 watch app as a
remote for HUD Desk and the G2 (TODOS.md 'Garmin watch remote'). NOT done: a Codex picture reading; the watch remote
(his decision on scope and repo).

2026-12-06 UTC beta 1.0.201: worker cloud-pictures-fix merged (a0bc701, Claude). Coordinator read the bridge and app diff:
localCloudAgents gives { file, prefix: [] } from the real cli(); readImageCloud refuses any other shape; the new
`reason=` log field carries fixed codes only (LocalCloudError, safeAiFailure, EngineError codes without
failureCode); Prefer cloud/local searches PREFER_PICK_ORDER (1.0.200's order), so the switch picks what it picked
before. Merge conflicts in CLAUDE.md and TODOS.md (worker's text kept) and docs/worklog.md (both entries kept).
Checks on merged main: tsc clean; npm test 1226 (1224 pass, 2 skipped, 0 fail); app build ok. Bridge changed: BRIDGE_VERSION and
LATEST_BRIDGE_VERSION 1.0.201. NOT done: a live Claude or Codex picture reading (Eugene's recheck, TODOS.md).

2026-12-06 UTC worker cloud-pictures-fix (Claude Opus 5.5, task task_ecb3e844fb72; not merged, no release).
Task A, bug live since beta 1.0.200: Settings > Local or cloud AI > Picture reading = Claude failed on every mail
picture; bridge log `claude run via proxy ...` then `local-cloud task=image choice=claude failed duration=10ms`.
Cause verified in the code: bridge/server.mjs built the dispatch's `claudeCommand`/`codexCommand` from
bridge/local-agents.mjs cli(), which returns the executable's path STRING or null; bridge/local-cloud-dispatch.mjs
readImageCloud spawns `command.file` with `command.prefix` (the { file, prefix } shape of bridge/reader-engines.mjs
command()). command.file was undefined, so runProcess's spawn threw, it rejected 'Claude did not start', and failCloud
turned that into 'engine failed'. Codex picture reading had the same defect. The 1.0.200 tests passed because their
fakes already used { file, prefix }. Fix: new exported `localCloudAgents(config, { findCli })` in
bridge/local-cloud-dispatch.mjs turns cli()'s string into { file, prefix: [] }; server.mjs passes that one builder to
both createLocalCloudDispatch and createLocalCloudAi (which reads only the booleans). readImageCloud now refuses a
command without a string `file` ('engine unavailable', log line `command is not { file, prefix }`) instead of
spawning undefined, and every failed voice/picture log line adds `reason=` with a fixed code only (LocalCloudError,
AiError via safeAiFailure, or runProcess's EngineError such as 'Claude did not start'; anything else 'error').
Other readers checked: createLocalCloudAi availability uses only `claude`/`codex` booleans (correct before and
after); the PDF row reads the Reader settings, whose commands come from reader-engines command() (correct shape).
Tests (tests/local-cloud-ai.test.mjs, fakes only, nothing spawned): the REAL cli() with an explicit absolute
command to an empty `claude.exe`/`codex.exe` returns a string and localCloudAgents makes { file, prefix: [] }; the
dispatch over that builder spawns exactly that file with claudeArgs / codexArgs (picture written first, --image
picture.png, no --model for 'auto'); the 1.0.200 bare-string shape is refused with nothing spawned; a CLI that does
not start logs `reason=Claude did not start`.
Task B (Eugene: "group anti-gravity and Gemini together at the bottom"): bridge/ai-engines.mjs ENGINE_NAMES order is
now local, claude, codex, cursor, openrouter, antigravity, gemini (ENGINE_IDS = its keys). Dependencies checked:
engines() probes all ids in parallel (order = phone Settings > AI Chat sections); ai-chat.mjs validates ids with
includes(); capabilities.ai is used by the app only for whether AI Chat is offered; tests use ENGINE_IDS itself
(ai-chat test's `ENGINE_IDS.slice(1)` still means 'all but local', its CLI runs stay claude, codex, cursor,
antigravity). App: app/src/ai-chat.ts `names` (orders aiEngineRows: glasses picker and the phone's chat engine sheet)
and the AiEngineId union reordered the same way. Positional choices left as they are, on purpose, because they mean
'top of the list shown': the glasses picker's start row (Local stays first), the phone chat sheet's fallback engine
when the chat's own is unavailable (rows[0]; differs only when Local, Claude, Codex and Cursor are all unavailable:
OpenRouter instead of Antigravity), and phone Settings > AI Chat's first-view open section (first engine needing set-up).
Local or cloud AI: voice choices now local-cpu, local-gpu, openrouter, gemini; picture reading local, openrouter,
claude, codex, gemini (VOICE_CHOICES/IMAGE_CHOICES and the rows; the demo's voice row too). Stored values unchanged.
setPrefer picked the first available choice BY POSITION, so the reorder would have changed it; it now searches
PREFER_PICK_ORDER (1.0.200's order): Prefer cloud still takes Gemini when available, Prefer local without an Ollama
vision model still falls back to Gemini first. Tests: tests/local-cloud-ai.test.mjs (row order; picks with all
available, no Gemini key, Gemini only, no keys, Prefer local without vision) and new tests/ai-engine-order.test.mjs
(ENGINE_IDS, aiEngineRows from two scrambled inputs, the AiEngineId union). Docs: docs/local-cloud-ai.md (table order,
Prefer cloud's fixed order, reason=, the Claude/Codex CLI source and the 1.0.200 defect), docs/ai-chat.md (picker
order), docs/reader.md (privacy table order, reason= in logs), README.md and the store/features.md feature list
(engine order; Local or cloud AI choice order). Not touched in store/: the paste blocks (description, review notes,
what's new) and store/description.txt: the release writes those.
Checks: `npx --prefix app tsc -p app --noEmit` clean; `npm test` 1226 tests, 1223 pass, 0 fail, 3 skipped (shell
HTTPS_PROXY set); `npm --prefix app run build` ok. app/node_modules was missing in this worktree: installed with
`npm --prefix app ci --offline` (local npm cache only, no network). NOT done: no version bump, BRIDGE_VERSION or
LATEST_BRIDGE_VERSION change (bridge/ changed: the release sets them), no beta upload, no bridge restart, no push, no
live Claude/Codex/Gemini/OpenRouter call; Eugene's recheck of Claude and Codex picture reading waits on that release
(TODOS.md). Open for Eugene, if he wants it: Prefer cloud now picks Gemini although Gemini is shown last (kept as
1.0.200 by the brief's rule; Gemini is refused for the proxy's Canadian exit per the 2026-12-03 entries); changing the
pick is one list, PREFER_PICK_ORDER in bridge/local-cloud-ai.mjs.

2026-12-06 UTC Eugene's phone check of beta 1.0.200: picture reading 'Cloud: Claude' fails on every mail picture (glasses: 'Image 3 of 3
is unavailable (read-failed)'). Bridge log: 'claude run via proxy ...' then 'local-cloud task=image choice=claude
failed duration=7-26ms', so the CLI never starts. Cause (coordinator's reading): bridge/server.mjs gives the
dispatch `cli()`'s path string as claudeCommand/codexCommand, but bridge/local-cloud-dispatch.mjs reads
command.file and command.prefix; spawn(undefined) throws. Codex picture reading has the same defect; the 1.0.200
tests used `{ file, prefix }` fakes. Google engines, facts for his questions: AI Chat 'Gemini' is the Gemini API
with the AI Studio key in .local/gemini-key.txt (made 2026-11-30, billing added; project likely in his work
organisation, unconfirmed); Google refuses it with 'User location is not supported for the API use' both direct
and through the proxy's exit (2026-12-03). 'Antigravity' is the agy CLI signed in with his personal Google account
(agy cli.log); its free plan lists only Gemini 4 Hydrogen. Antigravity's pages (models, pricing, plans; read
2026-12-06): Free and Google AI Plus get Hydrogen only; paid Google AI Pro adds Gemini 4 Neon, Gemini 4 Carbon,
Orchestrator and Claude Sonnet/Opus 5.5 (Claude not on Pro trials), with quotas refreshed every five hours; Workspace
accounts get only a starter quota (Pro and Ultra need a personal account); the CLI uses the account's plan. Worker
cloud-pictures-fix started (Claude, ctx_c90a5ec859f7): fix the command shape with a test on the real `cli()`
value, and his request to group Antigravity and Gemini at the bottom of the engine lists. NOT done: the fix
(worker); a live cloud picture reading (his next try after the release); any plan change (his decision).

2026-12-05 UTC beta 1.0.200: worker ai-local-cloud merged (8832cb8, review fixes 5b14f7f, 2d4a0f1 and 0d09565, merge of main 065805f; Cursor).
Coordinator review of 5b14f7f found one defect: AI Chat's Codex model defaults to 'auto', which AI Chat never passes to
the CLI, but picture reading passed it as '--model auto'; 2d4a0f1 omits --model for 'auto' (Claude and Codex) with a
test. Second finding: the phone showed 'Download larger Whisper model' but the bridge wires no downloader, so the
button always failed; 0d09565 shows it only when a downloader exists and otherwise names the file and folder for
placing it by hand (no real download added: a 547 MB bridge download's route around the Vancouver tunnel is not
ruled on). The worker's merge of main had dropped its own first worklog entry; restored below. Checks on merged main: tsc
clean; npm test 1216 (1214 pass, 2 skipped, 0 fail) with the shell's HTTPS_PROXY set; app build ok. Bridge changed:
BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.200. NOT done: any live cloud call, an in-app GPU model download; Eugene's
phone check (TODOS.md).

2026-12-05 UTC worker ai-local-cloud review (Cursor, task task_7a3cbbd91272): coordinator review of 8832cb8.
Fixed Claude/Codex image env to use createCloudRoute.checked()/proxyEnv (full process.env + proxy, not proxy-only).
Cloud voice/picture models come from AI Chat engine settings (modelForModality); OpenRouter rows require catalog
input modalities; no hard-coded model IDs. Claude picture.png uses Reader PDF Read-tool args (claudeArgs:
--tools Read, --allowedTools Read(./**), dontAsk + safe-mode) and names the file in the prompt. Decision: no
second model picker — grey out with why when the AI Chat model lacks audio/image. Merged origin/main (betas
through 1.0.199). Checks and commit in the same worker turn.

2026-12-05 UTC worker ai-local-cloud (Cursor, task task_2a87e9fda64f): Eugene asked for phone Settings to switch
local vs cloud for voice, PDF and picture reading (facts: Whisper is CPU with `-ng`; Marker uses the GPU when
local; AI Labels is Ollama-only today; AI Chat already has per-chat engines). Built **Settings → Local or cloud
AI**: Prefer local / Prefer cloud / Mixed; GPU status from `nvidia-smi` (read-only thresholds); rows for voice
(local CPU, local GPU + user-started larger model download, Gemini, OpenRouter), Cantonese voice notes (local
FunASR only), PDF (same Reader setting), picture reading (Ollama / Gemini / OpenRouter / Claude / Codex), and an
AI Chat pointer. Bridge persists `.local/ai-local-cloud/settings.json`, exposes `/api/local-cloud-ai` and
`capabilities.localCloudAi`; pipelines read the row and surface cloud failures without silent fallback (no
'Cloud, else local'). Docs: docs/local-cloud-ai.md; reader privacy table updated. Nine languages. Tests with
fakes. Checks: tsc clean, app build ok, focused local-cloud-ai 7/7, full `npm test` with HTTPS_PROXY unset
1180 (1177 pass, 3 skipped, 0 fail). With HTTPS_PROXY set, two remote-address refusal tests fail alone
(proxy path) and pass with proxy unset. Bridge/ changed (version bump at release). NOT done: live download,
release, bridge restart, Eugene's phone/G2 check (TODOS.md).

2026-12-05 UTC Node 24.23.0 on the bridge PC (Eugene chose 'You do it now' after worker flaky-tests-2's finding). Coordinator repro first,
with a 15-line script (local HTTP server, 10 POSTs on new connections, close) spawned 1,920 times 32 at a time by a
Node driver that reads exact exit codes: 24.15.0 12 of 1,920 exited 0xC0000409 (Git Bash's sh shows them as 127).
`nvm install 24.23.0` (nodejs.org, current 24.x LTS, released 2026-11-30). `nvm use 24.23.0` removed nvm's nodejs
link and printed 'Now using' but created no new link (its elevation did not complete), so `node` was off the PATH for
new processes for about two minutes; the coordinator created the link as a directory junction to the v24.23.0 folder
(no admin needed; nvm list shows 24.23.0 in use). The global tools are per Node version under nvm, so they were
reinstalled at the same versions (claude-code 2.1.322, codex 0.173.0, even-terminal 0.10.5, opencode 2.0.27,
openclaude 0.33.0, yarn 1.22.22); npm 11.21.3 skipped their install scripts, and each still starts (versions printed;
even-terminal's node-pty spawned a console). 24.15.0 stays installed (`nvm use 24.15.0` undoes it). `npm run
bridge:restart` exit 0 (this-session fallback; health 4.1 s); supervisor and server node.exe both 24.23.0; tailnet
bridgeVersion 1.0.199. After: the repro 0 of 3,840 on 24.23.0; npm test 1205 (1203 pass, 2 skipped, 0 fail). NOT done:
the laptop (not checked). Also 2026-12-05: Eugene's Yahoo retry sent his account password (10-11 characters); Yahoo
needs a 16-letter app password (TODOS.md).

2026-12-05 UTC worker flaky-tests-2 (Claude Opus 5.5, task_c431bcd6a63e, branch eugene8080/flaky-tests-2): the two
load-only failures of the 1.0.196 release runs. Method as worker flaky-tests: snapshots of the tree (before 181db59;
after = this branch on 576b759) run whole by `node --test tests/*.test.mjs`, one run at a time; 'load' = 24 parallel
copies of one file x 2 rounds beside 16 busy threads. Installed Node 24.15.0 unless named; HTTPS_PROXY set (the PC's
local proxy) in every run.
(1) tests/reader-chrome-retry.test.mjs: a TEST race. A Chrome job ends at its deadline by the injected clock
(bridge/reader-browser.mjs live()) and also by the bridge's own setTimeout, in real time. The file used 1-2 s
deadlines, so a claim, the page post and the page's parse in a worker raced that timer; under load the job ended first
('browser job unavailable', or the bridge's fetch decided: 'readability' instead of 'browser', the reported failure).
The product deadline is 90 s: no product race. Fix: the fixture's deadline is 60 s (the timer never fires within a
test; under the 180 s freshness) and expire() ends a job by the clock (clock += deadline, then a poll finds the job
expired and live() finishes it with the longest teaser). The reported test and 'a retry that gives a preview again'
use it; every page post now checks its answer. The two tests where no profile ever claims keep short real deadlines
(the timer firing is the event they wait for; nothing races it). Breaking `unclaimed = !claimed` in bridge/reader.mjs
fails the rewritten test. Load: 38/48 and 45/48 copies failed before (9 different tests) -> 7/48 after, all one test's
own 10 s timeout guard ('an authenticated wake socket counts as Chrome returning'; that file took 141 s instead of
about 14 s). Full runs: assertion failures in this file 4 of 14 before -> 0 of 33 after.
(2) tests/chat-share.test.mjs file-level 'test failed' (no subtest named, fewer tests counted): NOT a test fault. The
file's process crashed: Node 24.15.0 on Windows ends a process with exit code 0xC0000409 (fail-fast), no output and no
event-log entry. In the soaks the same death hit reader-chrome-retry (1.6 s in, no test reported), reader-archive and
hermes (exit code 3221226505 from the TAP reporter; an exit probe preloaded through NODE_OPTIONS saw no 'exit' event
and no process.exit call). Reproduced with no project code: a 15-line script (a local http server, 10 POSTs each on a
new connection, close) crashed in 8 of 1,920 runs 32 at a time and 2 of 600 one at a time, during its 4th or 6th
request. With server and client in separate processes only clients crashed (5 of 3,840); four long-running servers
answered about 38,400 requests without a crash. Per Node build, 3,840 runs each: 24.15.0 16 crashes; 24.16.0 (libuv
1.51.0 -> 1.52.1), 24.23.0 and 22.23.5 none (official zips, SHA256 checked, run from a scratch folder; nothing
installed). No third-party DLL is loaded in node.exe. The 2026-11-27 TODOS item (tests/local-agents.test.mjs failing at
file level about one run in three) has the same signature, and the bridge's 2026-12-02 crash at boot (0xC0000409) is
probably the same defect. Fix: update Node to the current 24.x on both PCs (TODOS.md item rewritten). No test change
can prevent it, and none was made for it.
(3) tests/self-host.test.mjs 'Windows setup creates a minimal local config...' failed once in the after-runs: a
PRODUCT race in scripts/self-host-config.mjs (the Windows setup's config writer). Renaming the pending file over
bridge/config.local.json got EPERM while another process still held the file. It now retries EPERM, EACCES and EBUSY
for up to 2 s, on Windows only, as scripts/setup-macos-config.mjs has done since 2026-12-04 (a copy, since that
script's test runs it alone). A new test drives the retry with a stand-in rename and clock; it fails without the
retry. scripts/ only: no BRIDGE_VERSION change.
Full runs: before (181db59, plain) 3 of 6 failed (the reported chrome-retry assertion; chrome-retry and reader-archive
processes crashed); before + 8 busy threads + exit probe 4 of 8 (3 chrome-retry assertions; hermes crashed
0xC0000409, the same run also had the reader-library failure below). After: 181db59 + the chrome-retry fix 0 of 6;
576b759 + it: Node 24.15.0 1 of 10 (the self-host EPERM, fixed after), Node 24.23.0 0 of 10; all fixes, Node 24.15.0:
`npm test` 1203 (1200 pass, 3 skipped, 0 fail), then 6 more runs: 2 of the 7 failed, both the Node crash (list-pdf and
reader-routes processes, exit 0xC0000409), no other failure. The two files alone, 3 times each: 11/11 and 16/16. tsc
clean (no app change).
Seen, NOT fixed (outside the two tests): tests/reader-library.test.mjs 'an online-only file ... then opens' failed
once with 8 busy threads ('3 !== 2' attempts): its second, real read races the test's 200 ms attemptMs and counts as
slow; an attemptMs far above a disk read (10 s) would remove the race. The wake-socket tests' 10 s timeout guards
cancel only under the artificial load (reader-chrome-retry 7/48; reader-browser, unchanged, 5/48 before and 9/48
after). Once, with 32 copies of tests/hermes.test.mjs at a time, 11 `python tests/hermes_client_test.py` children hung
idle for 12 minutes (stopped by hand); execFileSync there has no timeout, so such a hang would also hang `npm test`.
Cause not looked into. NOT done: Node not updated on any PC (Eugene's decision; the running bridge then needs
`npm run bridge:restart`); no release, no bridge restart; the Node crash script stays in scratch (described above).

2026-12-05 UTC TODOS.md cleanup (coordinator; Eugene asked what is left or stale while worker flaky-tests-2 runs). Each open
item was checked against this log, git and GitHub: Send to a chat merged (6f6abc7, beta 1.0.154) and used 2026-12-02;
Gmail sign-in done 2026-12-03 (both accounts, shared client); Sharing tried 2026-12-02; the Quick Tunnel removed in
beta 1.0.73; Even closed SDK request #44 on 2026-12-04 (outside their scope) and acknowledged #45. 29 items moved
to docs/todo-history.md with the reason each closed; new open items for the two running workers (ai-local-cloud,
flaky-tests-2), the Yahoo check and 'Email when the bridge PC is off'; the reboot and Hermes checks rewritten under
Optional verification. CLAUDE.md Current state: the reader-toc and restart-session interim lines folded in, the
Gmail sign-in wait removed. NOT done: nothing reopened or checked on the G2; the 2026-11 G2 checks of the old font
tiles and phone page closed as superseded, not as confirmed.

2026-12-05 UTC beta 1.0.199: reader-toc final fixes merged (528a784; 9afaf98, ea7f89e, Codex). The worker's 9afaf98 passed its fixtures
but not Eugene's book (back matter still level 2; one title missed): the coordinator measured the real shape (contents
over two PDF pages, x of parts 66-75 on page 3 and back matter 84 on page 4; the body title's last word damaged in the
text layer plus footnote digits) and sent it back; ea7f89e fixes both. Read-only run on the book: 47 entries, all targets
on their titles (12 at a page top), levels: 12 at level 1, 35 at level 2. Checks on merged main: tsc clean; npm test run 1
failed the known load-only reader-chrome-retry assertion (worker flaky-tests-2 on it), run 2 1204 (1202 pass, 0 fail).
Process note: the merge commit was made by a command chain whose test step's failure was masked by a following grep;
the second run was taken before any push. Bridge changed: BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.199. The first
beta upload exited 1 without the build on the channel; the retry listed 1.0.199 on beta. Bridge restarted, tailnet
bridgeVersion 1.0.199.

2026-12-05 UTC worker reader-toc follow-up (Codex GPT-6, based on main 576b759): the printed contents
assigns top-level parts and unlabelled all-caps rows and level-two lettered sections before comparing
indentation within each contents page. The title fallback requires the letter and preceding words to
match before allowing a one-character difference in the final word, after removing glued footnote
digits. An invented two-page PDF reproduced the shifted back-matter indentation and verified the jump
to a damaged title below a similar title. TypeScript, the app build and all 64 focused tests passed.
With HTTPS_PROXY unset, full npm test ran 1204 tests (1201 passed, 3 skipped, 0 failed). Bridge code
changed. Version 4 remains the pending sidecar version. The coordinator will check the original PDF
read-only before release.

2026-12-05 UTC worker reader-toc follow-up (Codex GPT-6, based on main 576b759): unlabelled,
all-caps printed contents rows aligned with the parts or joined without their own indentation are
top-level, and an I following H continues
the lettered sequence. On the mapped page, title matching now folds words split across lines and
can match the title text when the transcription drops its section label. Version 4 refreshes older
printed sidecars on reopen. Invented PDF fixtures cover aligned and joined back matter, an indented heading,
a long fragmented title more than 400 characters down the page, and a lettered entry after a running
header. TypeScript and the app build passed, as did all 63 focused Reader tests. With HTTPS_PROXY unset,
the final full run had 1203 tests (1200 passed, 3 skipped, 0 failed). A previous full run during overlapping
reruns failed in the Windows restart test's fixture cleanup with EPERM. That test file passed 5/5 alone.
Bridge code changed. No live library access, release or bridge restart in this worker.
The existing PDF still needs the G2 check after release.

2026-12-05 UTC beta 1.0.198: reader-toc follow-up merged (89560a1, Codex). Read-only run on Eugene's 219-page PDF with the branch code:
47 printed entries; every lettered section at level 2 under its part; 33 targets on the section title in the page, 12
at a page start where the title is at the top of its page, 2 at a page start although the title is further down (a
long title, a section 'I.' read as a roman part); back matter after the last part (Epilogue, Afterword, indexes,
glossary) at level 2 instead of 1. Checks on merged main: tsc clean, npm test 1202 (1200 pass, 2 skipped, 0 fail).
Bridge changed: BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.198. Beta on the channel; bridge restarted, tailnet
bridgeVersion 1.0.198.

2026-12-05 UTC worker reader-toc follow-up (Codex GPT-6, based on main c7284de): lettered sections sit
one level below their Roman-numbered part even when the labels are also Roman numerals or the PDF text
layer joins several entries. Printed contents jumps find the first matching title after a running header,
including titles joined to preceding prose, wrapped titles, and titles with punctuation or glued footnote
numbers. Unmatched titles keep the page start. Version 3 refreshes the printed entries saved by beta
1.0.197 on reopen when the original PDF is available. Invented fixtures verified nested levels and target
offsets, as well as a version 2 sidecar upgrade. Checks with HTTPS_PROXY unset: tsc and app build passed,
focused tests 62/62, full npm test 1202 (1199 passed, 3 skipped, 0 failed). Bridge code changed.
No live library access, release or
bridge restart in this worker. The existing PDF still needs the G2 check after release.

2026-12-05 UTC beta 1.0.197: worker reader-toc merged (ecb2041; a3db4c1, Codex). Checked read-only on Eugene's 219-page PDF with the
branch code before merging: contentsSource 'printed', 47 entries, parts and sections on the right PDF pages (offset 0 in
that book). Open, sent back to the worker: lettered sections alternate between level 2 and level 1 (C and D under a part
come out as level 1), and several targets are the page start (the running header) instead of the section title further
down the page. Checks on merged main: tsc clean, npm test 1201 (1199 pass, 2 skipped, 0 fail), app build ok. Bridge
changed: BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.197. Beta on the channel; bridge restarted (this-session
fallback), tailnet bridgeVersion 1.0.197.

2026-12-05 UTC worker reader-toc (Codex GPT-6): PDFs with no built-in outline now use the book's printed
contents when the first 15 physical pages contain it and at least two different printed pages agree on the
same best offset. This handles dot leaders, rows joined in the text layer, part and subsection levels, and
title or page-start targets. Marker output retains the printed contents with offsets in the new text, and
Marker OCR can supply printed contents on scanned pages. The bridge logs a fixed reason for unresolved page
numbering. The heading fallback drops text-layer separators, lowercase fragments and overlong lines and
removes glued footnote numbers. Contents names its source on G2, and an empty list keeps Go to page. Version 2
sidecars rebuild on document open without rewriting the saved text. Invented PDF and UI fixtures cover
the source order, page mapping, filtered and empty headings, and the upgrade path. Checks with HTTPS_PROXY
unset: tsc clean, focused tests 432 (431 passed, 1 skipped, 0 failed), full npm test 1201 (1198 passed,
3 skipped, 0 failed), app build passed with Vite's chunk size warning. Bridge code changed. No release,
version bump, live bridge restart or access to the user's
library in this worker. The reopened PDF and the post-Marker contents still need a live G2 check after release.
2026-12-05 UTC first live library open (bridge 1.0.196): Eugene opened a 219-page PDF from a library folder; it was an online-only OneDrive file: `library open ... online-only`, then `engine=text ready 2895ms`, then the Marker upgrade started. Reading works (Eugene). Contents did not: pdf.js finds no outline and no page labels in that PDF, so the sidecar's 11 entries came from the text layer's heading guesses (the title split in two, five '* * * * *' separators, a lower-case fragment, a title with a footnote number glued on). The book has a printed table of contents on PDF page 3 (dot leaders, printed page numbers, part titles with run-together sub-entries). Worker reader-toc (Codex) dispatched: printed contents with a page-offset match, filtered heading fallback, source order outline > printed > Marker headings > filtered headings, sidecar rebuilt on next open.

2026-12-05 UTC beta 1.0.196: worker reader-browse merged (c4fb894; 28e3a45 + main merge 65fffba, Claude). Review: browse and open walk
root + relative path one step at a time with lstat, refuse links and junctions at every step, then require the real path
to equal the walked path inside the root's real path; listing reads names and lstat only. In its main merge the worker
routed the library's background conversion through transcribedPdf (so Marker's page markers from reader-navigate are
handled) and opens a library EPUB through the EPUB conversion. Checks on merged main: tsc clean, npm test 1196 (1194
pass, 2 skipped, 0 fail), app build ok. Bridge changed: BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.196. Not checked
live: a real OneDrive/Dropbox/Google Drive online-only download (TODOS.md). Full suite after the release edits: run 1
failed tests/chat-share.test.mjs at file level (no detail; 16/16 alone x3), run 2 failed one timing assertion in
tests/reader-chrome-retry.test.mjs (Chrome job deadline under load: 'readability' instead of 'browser'; 11/11 alone x3),
run 3 1196 (1194 pass, 0 fail): both load-only, not in the merged code; sent to a worker to harden. Beta on the
channel; bridge restarted (this-session fallback), tailnet bridgeVersion 1.0.196. Worker ai-local-cloud (Cursor) still
running.

2026-12-05 UTC worker reader-browse merge of main (Claude Opus 5.5, task task_e94e590f8907): the coordinator approved
28e3a45's design and asked for main (beta 1.0.195: reader-navigate; 1.0.194: ai-switch-engine) merged into the branch
with both features kept. Conflicts resolved in app/src/api.ts and app/src/main.ts (the capabilities types: main's
aiChatEngine plus readerLibrary), app/src/reader-module.ts (DocReader keeps both textLength and structure), docs/reader.md
(the library's settings.json note with main's docs/<id>.json sidecar; main's EPUB limits with the library limits),
CLAUDE.md, TODOS.md and this log (reader-browse newest first, then main's entries unchanged). Joined to reader-navigate:
.epub is in the browse filter (kindOf already listed it), a library EPUB opens through the Reader's EPUB conversion
(chapters, the book's title, Contents), a library PDF's text layer keeps its page structure, and the background
Marker/Claude/Codex run goes through transcribedPdf (page markers become Go to page; before this the library called the
engine directly, which would have left Marker's new --paginate_output markers in the text). The coordinator's note: the
Reader folder's types label (readerFolderTypes) now says EPUB in all nine languages, and Settings > Reader > Library folders
shows the same line. Checks (worker's shell, HTTPS_PROXY set): tsc clean; node --test on the touched files
(reader-library 15, reader-browse 5, reader-navigate, reader-module, reader-card, phone-keys, sharing, ui-languages, ui)
483 (482 pass, 1 skipped, 0 fail); full npm test 1196 (1193 pass, 3 skipped, 0 fail); app build ok. NOT done: no merge to main, release or bridge
restart; nothing live (as in the entry below).

2026-12-05 UTC worker reader-browse (Claude Opus 5.5, task task_7cb36d58e63d, branch eugene8080/reader-browse): Reader
library folders. Request (Eugene, 2026-12-05): "can the even app have an option to add a folder on the PC or in a cloud
location such as onedrive Dropbox, Google drive, where users store all of their reading material. and instead of loading
all these documents you can just navigate around this directory before selecting the PDF or document you want to read."
Built: (1) bridge/reader-library.mjs: library folders in the Reader's settings.json (`library`, at most 20, the Reader
folder's rules via validateReaderFolder with a macOS-only exception for ~/Library/CloudStorage/<provider>, stored as the
real path, duplicates and a 21st refused), suggestions (Documents, Desktop, OneDrive from its variables and registry
values, Dropbox from info.json, Google Drive for desktop from fixed drives whose volume label mentions Google or has the
'<account> - Google…' form, cut at 32 characters as seen on the bridge PC, and a 'My Drive' root folder); GET
/api/reader/browse (one folder: readdir + lstat only, folders first, name or modified order, pages, first 2,000 names and
32 steps per request, links and junctions never shown or followed, each step checked and the real path inside the root);
POST /api/reader/open (source 'library'; reused while size and modified time are unchanged, a changed file converted
again in place with the place in proportion; a PDF on the text layer first, then Marker / Claude / Codex as the PDF
conversion setting says, in the background with the document readable (`upgrading`); an online-only file (1 KB or more
with no allocation: AllocationSize 0 / dataless) or a read slower than 1.5 s shows `downloading` with the client's name,
attempts of 60 s with 15/30/60/120 s pauses, 'file not downloaded' after 10 minutes; at most two library reads at once);
GET /api/reader/recent; `length` in POST /api/reader/position moves a place read in an older text in proportion; a
library conversion cut off by a stop converts again on the next open. Read-only: Delete removes the library copy only.
Capability `readerLibrary`. (2) Glasses: the Reader list's first row 'Browse PC folders' (a row, not a menu row; Native
keeps 8 documents a page), the library page (Recently opened, the folders with their sync client), folder pages (row 1
the sort, [Folder], [PDF|2.4 MB], [PDF|Online|80 MB], [PDF|35%]; row 0 the place shortened from the left), Back up a
folder to the row it came from, the last folder per library folder and the sort kept on the phone, a waiting page
('Downloading from OneDrive…', 'Converting…') that opens the document when ready, the status row 'Converting with
Marker (local)…' while the background engine runs, the Delete page's 'The file on the PC stays.' (3) Phone: Home > Reader
'Library' card (above Documents, so Add to Reader stays last) and Settings > Reader 'Library folders' (suggestions, path
and name, Rename, Remove). Nine languages. Files: app/src/reader-browse.ts, app/src/phone-library.ts, main.ts, phone.ts,
reader-module.ts (DocReader sends the text length; library Delete note), api.ts, index.html, i18n; docs/reader.md
'Library folders' and the API, Privacy, Limits and Status parts. Bridge changed: the coordinator sets BRIDGE_VERSION at
release. Checks (worker's shell, HTTPS_PROXY set): tsc clean; node --test tests/reader-library.test.mjs 14/14,
tests/reader-browse.test.mjs 5/5, ui.test.mjs 'Library' 3/3; full npm test 1177 (1174 pass, 3 skipped, 0 fail), twice; app build ok. NOT done: no
bridge restart, no release, no live run against a real OneDrive, Dropbox or Google Drive download, the Google Drive
online-only flag not checked, macOS not run, the phone card not seen in the Even WebView, the glasses screens not seen
in the simulator or on a G2 (tests only); Eugene's real folders, library and config untouched. Open: TODOS.md 'Reader
library folders: browse and open on demand' until his G2 check.

2026-12-05 UTC beta 1.0.195: worker reader-navigate merged (5608195; c8da390, Codex). Review: bridge/reader-epub.mjs reads the ZIP in
memory from its central directory (10,000 entries, 16 MB per entry, 100 MB inflated, inflateRaw with maxOutputLength,
local/central header cross-checks, path validation against traversal), refuses DRM (rights.xml, encryption.xml with
encrypted keys or data other than font obfuscation, ZIP encryption flag); bridge/reader-structure.mjs holds pages,
contents and links per document. In the merge: tests/bridge-restart-fallback.test.mjs's pipe test failed once in the full
run with EPERM on its temp-folder cleanup (passed alone 3/3); fixed in the test (the child's cwd is the system temp
folder; a leftover temp folder no longer fails it). Checks on merged main: tsc clean, npm test 1173 (1171 pass, 2
skipped, 0 fail), app build ok. Store description's Reader line names EPUB and navigation. Bridge changed:
BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.195. Beta on the channel; bridge restarted (this-session fallback),
tailnet bridgeVersion 1.0.195. Worker reader-browse (Claude) still running.

2026-12-05 UTC worker reader-navigate (Codex, task task_4d5963d214d1): Eugene requested page and contents
jumps, bookmarks, Find and remembered locations for longer PDFs and EPUBs. The bridge now saves
digest-checked navigation sidecars, uses pdf.js outlines with physical page starts, accepts EPUB spine
text with EPUB 3 nav or EPUB 2 NCX, and keeps bookmarks across restarts and copies them into new PDF
versions. Marker uses explicit delimiters. Claude/Codex use physical page numbers when their delimiters
match the source page count. The G2 menu offers Contents, links on the current page, numeric jumps,
Bookmarks, Find and a one-step return. The status row shows source page or section and percentage as
space permits. Added nine-language labels and synthetic bridge and controller coverage. The phone's
Reader card opens documents on the glasses; there is no phone reading view. Folder browsing is separate.
Checks: TypeScript and the app build passed. The focused run passed 452 with 1 skipped; the final
voice and menu-width checks passed separately. Final `npm test` with no `HTTPS_PROXY` set ran 1,165
tests (1,161 passed, 3 skipped, 1 failed). The Chrome preview re-share assertion passed in isolation
with its file (11/11). The Windows restart pipe test failed in an earlier run and also passed in
isolation with its file (11/11).
Bridge changed. No live provider calls, user-library changes, release or bridge restart. The physical
G2 check remains open in TODOS.md. See [Reader navigation](reader.md#navigate-on-the-glasses).
2026-12-05 UTC beta 1.0.194: worker ai-switch-engine merged (34f30de; 41f7b98, 4434cb9, Codex). Review: the switch route validates
engine, model and effort against what the bridge offers and refuses while a turn runs (409); older answers are labelled
with the chat's engine on read; Antigravity's listed IDs are grouped by name with efforts as variants and the exact ID is
sent; a source chat (`item`) never starts with the calendar. Also in Eugene's live use before this: a 270k-token PDF ran
the long-document mode on both Claude/opus (3 calls, good) and Antigravity/auto (4 calls, weak; model unknown), which
led to the attribution part. Checks on merged main: tsc clean, npm test 1163 (1161 pass, 2 skipped, 0 fail), app build
ok. Bridge changed: BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.194 (1.0.193 had no bridge change). Beta on the channel;
`npm run bridge:restart` exit 0 via the this-session fallback (session 1 still 'Down'), health 2.5 s; tailnet
capabilities bridgeVersion 1.0.194.

2026-12-05 UTC worker ai-switch-engine effort follow-up (Codex, task_aebe2e3de9b1): separated Model and
Effort in phone Settings, the new-chat picker and the open chat's Engine switch on glasses and phone.
Antigravity's four listed Gemini 4 Hydrogen variants form one model, with Low, Medium, High and Extra high.
The bridge sends the matching catalog ID and defaults to the saved variant or the first listed variant.
Claude sends `--effort`, Codex sets `model_reasoning_effort` from its catalog, Cursor groups named CLI variants
when offered, Gemini sends thinking configuration, OpenRouter uses `reasoning.effort` on models that list it,
and Ollama uses the model's advertised thinking settings. Effort is stored per chat and per engine preset.
Phone Settings explains in nine languages that more Gemini models are available through Gemini or
OpenRouter. Fake CLI runs and HTTP responses verify the exact IDs and request arguments. Bridge/ changed.
TypeScript, app build and 36 targeted tests passed with `HTTPS_PROXY` unset. Full suite: 1,163 total,
1,159 pass, 3 skipped and 1 failure. The PowerShell 5.1 pipe test in `tests/bridge-restart-fallback.test.mjs`
again hit a temporary-directory cleanup `EPERM` and passed alone. The earlier Gemini quota assertion passed
after updating it for the new Default effort field. No live AI calls, user state edits, release or bridge
restart. The G2 check is pending (TODOS.md).

2026-12-05 UTC worker ai-switch-engine (Codex, task_aebe2e3de9b1): added **Engine** to the G2 AI chat
long-press menu, shared the engine/model picker with **New chat**, and made the engine/model label in the
phone's **Recent chats** open its picker. The bridge checks the current catalog, rejects changes during a turn
and saves the switch with a **Now** line at its place in the history. The next turn uses the new model's budget
with the existing conversation and source. Each answer carries an engine/model byline. Auto uses model metadata
from Codex's startup header, Cursor's stream, or Antigravity's result when supplied. Antigravity's documented
result can omit the selected model, in which case the byline says `auto`. Auto long-document answers identify
the engine's model choice in the opening line. Fresh **Ask AI…** chats from Reader, Email and Messaging start
with Calendar off. Standalone chats use the phone setting. Added localized labels for all nine languages.
Checks with `HTTPS_PROXY` unset: TypeScript and app build passed. Targeted tests passed (473 total, 472 pass,
1 skip). A full run passed (1,160 total, 1,157 pass, 3 skips). The final run had 1,156 pass, 3 skips and
one failure, an `EPERM` removing the temporary directory in the PowerShell 5.1 pipe test in
`tests/bridge-restart-fallback.test.mjs`. That test passes alone. Tests use synthetic records, provider
responses and SDK events. No live AI or Calendar requests, personal state changes, release or bridge
restart. Bridge/ changed. Open until Eugene's G2 check (TODOS.md).

2026-12-05 UTC beta 1.0.193: worker restart-session merged (e0d2c7a, ab935c9, ddcdff1; fad72e8, 02811d7, 570afd9, Cursor). Live:
a piped `npm run bridge:restart` with sessions 1 'Down' and 3 'Active' returned exit 0 after 82 s, 'Started via: this
session (...)', /healthz 200 after 1.5 s; tailnet bridgeVersion 1.0.192. The app part (glasses 'Cannot reach your PC' for
network failures via app/src/guard-error.ts; the Coding error title from moduleLabel) is in this beta. bridge/ unchanged:
BRIDGE_VERSION stays 1.0.192. Checks on merged main: tsc clean; npm test run 1 had one failure (not captured; the test
command's pipe hid it and the merge commit ddcdff1 was made before it was seen), run 2 1155 (1153 pass, 2 skipped, 0
fail); app build ok.

2026-12-05 UTC worker restart-session pipe fix (Cursor, task_492b33251f7c): live restart of 02811d7/ab935c9 worked (`Started via: this session ...`, health 200 in 1.5 s, exit 0), but the caller's pipe hung for minutes because `Start-BridgeFromTaskAction` used `UseShellExecute=$false` and the long-lived bridge tree inherited stdout/stderr. Fix: `UseShellExecute=$true` with `WindowStyle Hidden` (ShellExecute does not inherit handles). Test: start a 20 s sleep via the function under powershell.exe 5.1 and assert the caller's pipe reaches EOF within 8 s while the child is still running. Checks (worker's shell, HTTPS_PROXY set): node --test bridge-restart-fallback + restart-bridge 16/16; full npm test 1148 (1143 pass, 3 skipped, 2 fail under the proxy only). Did not run `npm run bridge:restart`. Bridge/ unchanged.

2026-12-05 UTC worker restart-session fix (Cursor, task_71a5fea6a4cc): live `npm run bridge:restart` after fad72e8/e0d2c7a stopped the bridge, the task start missed (two sessions), then the fallback failed with `invalid JSON: Expected property name or '}' in JSON at position 1` and left the bridge down (coordinator started it by hand). Cause: package.json uses powershell.exe 5.1, which strips embedded double quotes when `--decide $payload` is a native argv, so node saw `{healthy:false,...}`. Fix: pass the payload via `HUD_DESK_BRIDGE_FALLBACK_JSON` (`--decide-env`); keep `--decide` / `--decide-stdin` for tests; `Resolve-BridgeSessionFallback` always has a PowerShell-local plan and still falls back when the helper fails (prints a Note). Tests: Resolve under powershell.exe 5.1 with quoted state strings, and helper exit non-zero still fallback. Checks: tsc clean; node --test bridge-restart-fallback + restart-bridge 15/15; full npm test 1147 (1142 pass, 3 skipped, 2 fail under HTTPS_PROXY: images + reader-convert remote-failed vs remote-refused). Did not run `npm run bridge:restart` (coordinator will). Bridge/ unchanged.
2026-12-05 UTC restart fallback works live (main ab935c9, worker fix 02811d7): `logoff 1` (Eugene) left session 1 'Down'. `npm run bridge:restart` with both sessions: the task start missed, then 'Started via: this session (the task did not start it: more than one logon session (session 1 Down, session 3 Active) ...)', /healthz 200 after 1.5 s, exit 0; tailnet bridgeVersion 1.0.192. Found: the started bridge inherits the script's stdout/stderr (ProcessStartInfo UseShellExecute false), so a caller reading the output never gets EOF (the coordinator's command hung over 5 minutes); the coordinator restarted the bridge once more from a shell that does not hold that pipe (healthz 200 after 2 s). Sent back to the worker: start without handle inheritance. Not released yet (beta with the glasses 'Cannot reach your PC' screen and the Coding title waits on that fix).

2026-12-05 UTC worker restart-session fix (Cursor, task_71a5fea6a4cc): live `npm run bridge:restart` after fad72e8/e0d2c7a stopped the bridge, the task start missed (two sessions), then the fallback failed with `invalid JSON: Expected property name or '}' in JSON at position 1` and left the bridge down (coordinator started it by hand). Cause: package.json uses powershell.exe 5.1, which strips embedded double quotes when `--decide $payload` is a native argv, so node saw `{healthy:false,...}`. Fix: pass the payload via `HUD_DESK_BRIDGE_FALLBACK_JSON` (`--decide-env`); keep `--decide` / `--decide-stdin` for tests; `Resolve-BridgeSessionFallback` always has a PowerShell-local plan and still falls back when the helper fails (prints a Note). Tests: Resolve under powershell.exe 5.1 with quoted state strings, and helper exit non-zero still fallback. Did not run `npm run bridge:restart` (coordinator will). Bridge/ unchanged.
2026-12-05 UTC live test of the restart fallback failed (bridge down about 80 s): after merging worker restart-session (e0d2c7a), `npm run bridge:restart` stopped the 1.0.192 bridge, the task start missed (two logon sessions), and the fallback stopped with `invalid JSON: Expected property name ... at position 1`: package.json runs the script under powershell.exe (Windows PowerShell 5.1), which drops the embedded double quotes of the JSON passed to node as a native argument. The script exited 1 with the bridge down; the coordinator started scripts/start-windows.ps1 in the active session (healthz 200 after 2 s). Sent back to the worker: pass the payload by stdin, decide in PowerShell when the helper fails, test under powershell.exe 5.1. Not released; `npm run bridge:restart` must not be relied on in this two-session state until the fix is merged and tested live.

2026-12-05 UTC worker restart-session (Cursor, branch eugene8080/restart-session, task_792d387c4bfc): bridge restart fallback when the Interactive task starts in another logon session, and glasses guard screens for unreachable bridge. Facts (bridge 1.0.191, 08:00 UTC): `npm run bridge:restart` stopped the bridge, Start-ScheduledTask returned success (LastTaskResult 0), but no process appeared in the Active remote session and /healthz never answered (twice); `quser` had session 1 Down since 2026-12-02 and session 3 Active; recovery was Start-Process of the task's conhost/pwsh command in session 3. Built: (1) scripts/restart-bridge.ps1 — after the task-start health wait fails, if nothing listens and Find-BridgeTree is down, start the task's exact action in the current session, wait for health again, print `Started via: task` or `Started via: this session (the task did not start it: <reason>)`; reason from scripts/bridge-restart-fallback.mjs when `quser` lists more than one session; never log off or touch another session; exit non-zero and never claim health when it failed. (2) app/src/main.ts Coding guard title = moduleLabel('coding'); app/src/guard-error.ts maps fetch TypeError / timeout / 'Bridge is not connected' to offlineTitle/offline. (3) tests/bridge-restart-fallback.test.mjs, tests/guard-error.test.mjs; docs/self-host.md 'Restart the bridge by hand' and troubleshooting. Bridge/ unchanged. Checks (shell HTTPS_PROXY=http://127.0.0.1:18889): tsc clean; node --test bridge-restart-fallback + guard-error + restart-bridge 12+5+5 pass; full npm test 1144 (1139 pass, 3 skipped, 2 fail: tests/images.test.mjs and tests/reader-convert.test.mjs remote-failed vs remote-refused under the proxy; both pass alone with NODE_OPTIONS cleared / no proxy guard); app build ok. NOT done / not verified live: did not run `npm run bridge:restart`, did not stop/start the real bridge or change the task; open TODOS 'Bridge restart with two logon sessions' until the coordinator's next live restart.

2026-12-05 UTC beta 1.0.192: worker ai-large-source merged (1a0d53d; b974d56, Codex). Review: estimateTokens (Latin letters and
spaces / 3, one per CJK character and per other byte; long unbroken runs counted as bytes), per-engine input budgets
(Gemini catalog inputTokenLimit, else 32k; OpenRouter catalog context_length / top_provider / max_prompt_tokens minus
output, else 8k; Claude 200k, Codex 200k or its models_cache window, Antigravity 128k; Cursor unchanged at 12,000
characters), bridge/ai-long-document.mjs (sections of about 1,600 characters, ranked excerpts with labels, map-reduce at
most 12 calls with 1,200-character notes, a per-chat cache up to 4 MB keyed by document digest and revision). The
OpenRouter catalog may now be read without the proxy during a turn when no proxy is configured (turns already go
direct then); with Eugene's proxy configured nothing changes. Checks on merged main: tsc clean, npm test 1139 (1137
pass, 2 skipped, 0 fail), app build ok. Bridge changed: BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.192. The first beta upload ended without the build on
the channel; the second listed 1.0.192 on beta. Restart: the task still launches into the 'Down' session, so the
coordinator stopped the session-3 start script (its supervisor stops the bridge) and started it again in session 3;
/healthz 200 after 2 s; tailnet capabilities bridgeVersion 1.0.192.

2026-12-05 UTC worker ai-large-source (Codex, task task_444b68017148): bridge 1.0.190 rejected a
27 MB PDF's Reader conversion (659,339 characters, 661,039 UTF-8 bytes, about 85,000 words) in Gemini
before generation. The old byte limits were 160 KB for Claude, 96 KB each for Codex, Antigravity and
OpenRouter, and 240 KB for Gemini, or the smaller catalog limit. Cursor's 12,000-character argument cap
remains. A Gemini catalog model reports about one million input tokens.

The bridge estimates one token per three Latin letters or spaces and one per CJK character or ASCII
punctuation/digit, with UTF-8 counts for long unbroken runs and other scripts. It uses Gemini's input
limit (32,768 fallback) and OpenRouter's model and top-provider limits (8,192 context fallback). CLI
defaults are 200,000 for Claude and Codex, and 128,000 for Antigravity. An explicit Codex model can use its
CLI catalog's effective window. Ollama keeps `num_ctx`. The bridge reserves framing, tools and output
where applicable, measures the full history and calendar, and logs only size, limit, engine and mode
for budgeting. Sources for these estimates and windows are linked in
[AI Chat context and storage](ai-chat.md#context-and-storage).

An oversized Reader source uses labelled excerpts, or up to 11 chunk calls plus one combining call for
a whole-document request. A 4 MiB per-chat cache reuses the Reader snapshot, section offsets and short
notes, subject to the library revision. The app localizes the mode, progress and size details in all
nine languages. The bridge still sends `context too large` on refusal. No live generation, provider API
verification, changes to user state, release, version bump or bridge restart. The PDF's live check
remains open in TODOS.md. Bridge changed, so the release needs a bridge version bump.

Checks: TypeScript and app build passed. Focused Node tests: 80 total, 79 passed and one skipped.
The first full run found the Antigravity fixture's obsolete 32,000-character CJK threshold. With the
fixture aligned to the 128,000-token window, its file passed alone and the final full `npm test`
passed with 1,128 total, 1,125 passed, three skipped and zero failures.
2026-12-05 UTC bridge restart for 1.0.191 failed (outage about 08:00-08:06 UTC; the phone showed 'Error: Failed to fetch'): `npm run bridge:restart` stopped the 1.0.190 bridge, started the task 'HUD Desk Bridge' (LastTaskResult 0), but no process started in the active session and /healthz did not answer within 60 s (twice). Cause: the user has two logon sessions on the bridge PC: session 1 'Down' since 2026-12-02 and session 3 (remote desktop, active since 07:24 UTC); the task's 'Interactive only' launch went to session 1, where nothing started (no PowerShell or node process appeared in session 3). The 07:24 logon trigger had started it in session 3. Recovery 08:06 UTC: the coordinator started scripts/start-windows.ps1 in session 3 with the task's exact command (conhost --headless pwsh -File ...); /healthz 200 after 2 s; tailnet /api/capabilities bridgeVersion 1.0.191; the supervisor (restart-on-crash) runs under it. Correction: release commit d7f3ad2 says 'bridge restarted (bridgeVersion 1.0.191)'; that was written before the failed check and is true only from 08:06 UTC. Not done: session 1 not logged off (his decision); `npm run bridge:restart` has no fallback for this case yet.

2026-12-05 UTC beta 1.0.191: worker chrome-retry merged (e93663c; c605326, Claude). Review: CHROME_CAN_FIX limits automatic retries to
a paywall preview and 'site refused' / 'fetch failed' with no archive copy, on listed sites, saved while no profile had
checked in (or a Chrome job nobody claimed); a return is a check-in after more than the 180 s freshness (poll or wake
socket); passes run one at a time, 10 records, each once per return, newest mark first, 24 h window, Chrome job only
(no bridge refetch), a Chrome teaser drops the mark (no loop); a full page keeps the reading place by character; the
mark persists in index.json; Fetch again and a re-shared preview go through Chrome when eligible. The phone row shows a
note in nine languages. Not done (worker): short links are matched to the Chrome list by their own host; the glasses list
shows no note. Bridge changed: BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.191. Checks on merged main: tsc clean, npm
test 1132 (1130 pass, 2 skipped, 0 fail), app build ok. Worker ai-large-source (Codex) runs in parallel.

2026-12-05 UTC worker chrome-retry (Claude Opus 5.5, task_c75b091968b6, branch eugene8080/chrome-retry): previews
completed when the PC's Chrome returns, and Fetch again through Chrome. Facts (bridge 1.0.190, extension 1.0.8): a
shared link goes to Chrome only when a profile checked in within 180 s, fewer than 20 jobs wait and its site is listed;
with Chrome closed the bridge's own fetch saves a subscriber article as a preview, and Fetch again called scheduleLink
directly (never Chrome). Correction to the brief: sharing a preview again already fetched it again (a preview is a
failed document, so linkIn's 'Added again' branch took it), but dropped its text first. Built (bridge/reader.mjs,
bridge/reader-browser.mjs, bridge/reader-browser-wake.mjs): (1) Fetch again of a listed link goes through Chrome when a
profile is eligible and the address is public (Chrome job, then the bridge fetch at the job deadline; a failure keeps
the old text), else as before. (2) Sharing a preview again keeps its text until the new fetch ends, through Chrome when
eligible. (3) A bridge fetch of a listed link made while Chrome was away (no check-in within 180 s, or a Chrome job
nobody claimed) that ends as a preview, 'site refused the fetch, no archive copy' or 'fetch failed, no archive copy'
is marked (record.chromeRetry, kept in index.json). At Chrome's return (a poll or an authenticated wake socket after
180 s without a check-in; a bridge restart counts) one pass asks Chrome for up to 10 marked links, one at a time,
Chrome only (no bridge fetch); marks older than 24 h are dropped; each link at most once per return; a teaser from
Chrome leaves the document and drops the mark; an unclaimed retry leaves the document and keeps the mark for the next
return. A full page keeps the reader's place by character (a preview is the article's start; before, every new text
moved the place in proportion) and the opened state. (4) URL-free logs: 'chrome retry id=<id> marked (<reason>)',
'chrome returned (poll|wake): <n> retries queued, <m> left, <k> expired', 'chrome retry id=<id> unchanged
(teaser|not claimed|no page)', and retry=returned|refetch|shared-again on the browser job, browser timing and ready
lines. (5) docs/reader.md 'When the PC's Chrome is closed, and Fetch again'; the phone's Reader row adds 'fetched again
when the PC's Chrome is open' (readerChromeLater, nine languages, agent translations; list item chromeRetry: true).
(6) tests/reader-chrome-retry.test.mjs, 11 tests with a fake clock and fake polls; with the return hook and refetch's
Chrome path disabled, 9 of them fail. Checks: tsc clean; node --test on tests/reader-chrome-retry, reader-browser,
reader-link and reader-paywall 47/47; full npm test 1132 tests, 1129 pass, 3 skipped (no ffmpeg, no SIGTERM on Windows, a report-only test), 0 fail; app build ok. Bridge changed (the
coordinator sets BRIDGE_VERSION at release); extension unchanged, so no headless smoke. NOT done: no live check (no
real Chrome, site, bridge or restart touched); a short link (t.co) is still matched to the Chrome list by its own
host, so its preview is neither sent to Chrome nor marked; the glasses' list shows no note (the phone row only).

2026-12-05 UTC live check of extension 1.0.8 (bridge 1.0.190): the article that had ended with `Loading...` was shared again: `placeholder=filled wait=3944ms`, ready 8.8 s, no `Loading...` block, but no credit line either (the extraction drops that element; cause not examined; Eugene: not a huge problem). Also seen: a shared link to the news site's image host (no file extension) became a Reader 'pdf' record (title v0.pdf) and was still 'converting' minutes later; not examined.

2026-12-05 UTC beta 1.0.190: worker loading-placeholder merged (7e24543; 893fd8b + review fixes 4b26cf5, Cursor). Review: one
rule (extension/lib/page-access.js isLoadingPlaceholder) for the fetch tab's wait and the bridge's markdown drop; the drop
removes only a block whose whole text is 'loading' with or without dots; review asked for a 5 s cap from first sighting
whatever the tab status (news tabs often never report 'complete', so 'quiet' alone would hold about 20 s), visible
elements only, and a cheap text-length gate before innerText (the probe runs every 250 ms); all three applied. The
worker's two full-suite failures (tests/images.test.mjs, tests/reader-convert.test.mjs) came from HTTPS_PROXY in its
shell; on main: tsc clean, npm test 1121 (1119 pass, 2 skipped, 0 fail), app build ok. Bridge changed: BRIDGE_VERSION and
LATEST_BRIDGE_VERSION 1.0.190.

2026-12-05 UTC worker loading-placeholder review fixes (Cursor, task_f6c59672003b): after review of 893fd8b,
three changes before merge. (1) PLACEHOLDER_MAX_MS = 5 s from the first sighting, outcome `cap`, independent of
tab status — quiet only starts on 'complete', and news tabs often stay 'loading', so without the cap a never-
filling placeholder held until the ~20 s budget. (2) pageAccess skips non-rendered elements
(`checkVisibility?.() === false` or no client rects). (3) Cheap `textContent` length <= 16 before reading
innerText. Tests: loading-tab never-fill -> `cap` at 5 s; hidden placeholder -> no wait. Prior worklog entry
below still describes the feature. Checks (worker's shell, HTTPS_PROXY set): tsc clean; app build ok; full npm
test 1121 tests, 1116 pass, 3 skipped, 2 fail (`tests/images.test.mjs` and `tests/reader-convert.test.mjs`,
remote-failed vs remote-refused under the proxy; both pass on main); smoke 25/25.

2026-12-05 UTC worker loading-placeholder (Cursor, task_ff6a7a76d5da, branch eugene8080/loading-placeholder): with
bridge 1.0.189 and extension 1.0.7, a Chrome-fetched article (`wake=push`, claimed_to_page ~2 s, `paywall=present`)
ended with a markdown block that was exactly `Loading...`. The same page on the phone shows an italic contributor
credit in that place; the site's script fills it after the body, and the push wake copied before that ran (one
known case). Extension 1.0.8: background jobs only hold the copy while the article region has an element whose
whole visible text is a loading placeholder (`loading` / `loading...` / `loading…`), until it fills (`filled`),
or 2.5 s of a complete unchanged tab (`quiet`), or 3 s before the capture budget (`budget`). Same hold state and
`copyBy` clock as the paywall wait (the two run in parallel; they do not stack). Page body carries
`placeholder` / `placeholderWaitMs`; the bridge logs them on the `engine=browser ready` line and accepts older
extensions. Bridge: every path drops a markdown block that is only a loading placeholder (shared
`isLoadingPlaceholder` in extension/lib/page-access.js); a paragraph that merely contains "loading" is kept.
Toolbar / bookmark copy unchanged. Docs: docs/reader.md 'Fetch through the PC's Chrome'; TODOS.md item open for
his live check. Bridge code changed (coordinator sets BRIDGE_VERSION at release). No release, no bridge restart,
no Chrome profile or live-site requests. Checks on this branch: tsc clean; app build ok; focused tests
(extension, reader-convert, reader-browser, reader-paywall) 77/78 (the one fail is
`Reader links: private, local and tailnet addresses…` in tests/reader-convert.test.mjs, remote-failed vs
remote-refused under HTTPS_PROXY; same alone); full `npm test` 1120 tests, 1115 pass, 3 skipped, 2 fail (that
convert test plus `remote pictures: private…` in tests/images.test.mjs — same HTTPS_PROXY cause, fails alone);
headless smoke `scripts/check-send-share.mjs` 25/25 including the delayed-credit Loading... fixture.
2026-12-05 UTC CI 'test' workflow: GitHub Actions had failed on every push to main since 2026-12-01 (last green run 46619717235; Eugene gets a failure mail per push). Latest runs (macOS and Windows) failed on one test only: tests/reader-delete.test.mjs 'a folder document ... Recycle Bin' compared the stub's root with the temp path as created, while the bridge passes fs.promises.realpath of it (macOS /var -> /private/var; the Windows runner's temp path carries the 8.3 short name RUNNER~1). Fixed in the test (realpathSync.native); passes locally 8/8; GitHub run 47492319210 green on macOS and Windows. Runs on 2026-12-04 also failed on an IMAP preset test on Windows (not failing in the latest runs; not examined further).

2026-12-05 UTC Chrome push wake confirmed live (bridge 1.0.189, extension 1.0.7 in both Chrome profiles): Eugene shared one Bloomberg link from
Android, then three. Bridge log: all four `browser timing ... wake=push`, queued_to_claimed_ms 6-7, claimed_to_page_ms
1303-3255; `engine=browser ready` 1439-3387 ms after the share; two profile tags (the three shared together were split
across both profiles); all `paywall=present wait=0ms`; full text, 1,211 to 4,730 characters. Before the push wake, the
same day: 9.1-52.9 s (alarm wait plus one job per alarm). A WebSocket handshake through the tailnet HTTPS front end was
checked before the share (101, wrong key refused with 1008). Not checked: a long idle period (hours) before a share,
a PC sleep/wake, or a bridge restart while Chrome stays open (the alarm reopens the socket; untested live).

2026-12-05 UTC beta 1.0.189: worker fast-start merged (993efbe; 1abd7fe + main merge 29ac92a, Codex). Review: bridge
reader-browser-wake.mjs accepts a WebSocket upgrade only on the exact wake path behind the private-host gate, rate-limits
upgrades (32 per 10 s, 16 connections, 4 per key), authenticates with the add-only key as the first message (5 s), drops
idle sockets after 45 s (the extension's keepalive is 20 s, inside Chrome's 30 s service-worker idle window per Chrome's
WebSocket page), sends only 'job available'; key replacement terminates all sockets. Extension 1.0.7: wake on notice,
30 s alarm fallback that also reopens the socket, up to 20 jobs per pass, images/media/fonts blocked in the fetch tab only
(frames kept). Bridge logs `browser timing id=... queued_to_claimed_ms= claimed_to_page_ms= wake=`. Not verified: the
WebSocket through the tailnet HTTPS front end (tested against a local bridge only). Live result of 1.0.188 before this
release (06:26 UTC): two Android shares in full, `paywall=appeared wait=2220ms` and `paywall=present wait=0ms`, both by the
second profile (the subscriber profile had lost its site grant after a remove/re-add; he granted it again). Bridge changed:
BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.189. Checks on merged main: tsc clean; npm test 1114 (1112 pass, 2 skipped,
0 fail); app build ok.

2026-12-05 UTC worker fast-start merged main `dd52bd5` (beta 1.0.188) into its branch before integration.
Extension 1.0.7 combines push and queue drain with the declared-paywall wait. The browser job logs retain
the profile tag and paywall result, and the timing line still records the wake source and both durations.
An integration test drove the real poller with a fake WebSocket notice. Its fixture filled the declared part
1.5 seconds after the first read, and the bridge saved the full article on the first claim.
TypeScript and the app build passed. Focused tests passed 52/52, and local headless Chrome smoke passed 22/22.
The full suite ran 1,114 tests with 1,111 passes, 3 skips and no failures. The live Android and tailnet checks
remain open.

2026-12-05 UTC worker fast-start (Codex, awaiting merge). With bridge 1.0.187 and extension 1.0.5,
Android shares took 9.1, 10.9, 29.9 and 52.9 seconds to reach Ready. The last three were shared together.
Chrome took one job per 30-second alarm. Bridge copy/post/convert took about 0.13 seconds, and the phone
bookmark took about 0.2 seconds with the page already loaded.

Extension 1.0.7 now polls when the bridge sends a private WebSocket notice, with a first-message add-only key,
a 20-second keepalive, reconnect backoff and the existing 30-second fallback alarm. Each pass takes up to
20 jobs, polling again after each capture. Chrome blocks images, media and fonts only in the capture tab.
Subframes can still load for subscriptions and embedded article content. The bridge caps and rate-limits
upgrades, drops subscribers on key rotation and emits a URL-free timing line for each job.

Checks on the worker branch: TypeScript and app build passed, focused tests 39/39, local headless smoke 19/19.
Headless Chrome claimed a queued job on a push after 32 seconds idle with its alarm cleared and the debugger
detached. The first full run had 1,097 passes, 3 skips and one file-level failure in
`tests/reader-link.test.mjs`. That file passed 6/6 alone. The full rerun passed 1,103 with 3 skips.
The final full run included the bridge shutdown test and passed 1,104 of 1,107 with 3 skips and no failures.
Bridge code changed. The release coordinator sets the bridge version. No release, restart, changes to the live
bridge or Chrome profiles, or requests to news sites. The live HTTPS path and Android share timing await the
owner's check after release (TODOS.md 'Chrome fetch starts on a push').

2026-12-05 UTC beta 1.0.188: worker paywall-wait merged (4ed0a90; db3a5e0, Claude). Review: one schema.org paywall rule
(extension/lib/page-access.js pageAccess/partMissing, self-contained for injection) now used by the bridge's teaserOf
and by the extension's fetch tab; extension 1.0.6 holds the copy while a declared part is missing (fills -> copy;
4 s of a complete, unchanged tab -> copy what is there; 3 s before the 23 s budget -> copy); pages without a declared
paywall copy as in 1.0.5. The bridge logs `profile=<6 hex>` and `paywall=<outcome> wait=<ms>ms` on the browser job
lines. Seen in review, not changed: a tab that never reports 'complete' waits until the budget (about 20 s) before a
not-signed-in profile hands on. Bridge changed: BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.188. Checks on merged
main: tsc clean; npm test run 1 had one file-level failure (tests/local-agents.test.mjs, passes alone 6/6, two
workers running at the time), run 2 1108 tests (1106 pass, 2 skipped, 0 fail); app build ok. Worker fast-start
(Codex) runs in parallel: push wake instead of the 30 s alarm, queue drain, lighter fetch tab.

2026-12-05 UTC worker paywall-wait (Claude Opus 5.5, task_0d4eccdbbfcb, branch eugene8080/paywall-wait): the Chrome fetch
waits for a declared paywalled part before it copies; extension 1.0.6; bridge/ changed (BRIDGE_VERSION and
LATEST_BRIDGE_VERSION at release, left to the coordinator).
Reason (2026-12-05 UTC, bridge 1.0.187, extension 1.0.5 in two Chrome profiles; profile A signed in to the news site as
a paying subscriber, profile B not signed in, both with the site grant): 05:40 UTC one shared /news/features/ article
came through profile A in full (10,121 characters, 9.1 s from share to ready); earlier the same day, with 1.0.5 in
profile A only, three more came in full (10.9 s, 29.9 s, 52.9 s). 05:49 UTC two more shares (one /news/features/, one
/news/articles/): each job was tried once by each profile (profile B's history shows one visit per article); the
bridge logged all four attempts as `browser job id=... teaser (part missing, 624|670 chars)`, and both links ended
`failed (paywalled, no archive copy)` at 92 s, so profile A sent teasers. Extension 1.0.4 copied 1.2 s after Chrome's
'complete' and got this site's full text; 1.0.5 copies once readyState is not 'loading' and article paragraphs hold
100 characters, 1.2 s after the navigation starts. Cause VERIFIED by Eugene's manual check (about 06:00 UTC, relayed by
the coordinator): he opened both failed articles in profile A, waited until the full text showed and clicked the
toolbar button; both arrived in full with the declared part present (38,390 characters, where the background copy had
624; 3,150, where it had 670). Profile A's session was fine: the background copy ran before the site's script filled
the paywalled part.
Built: (1) extension/lib/page-access.js holds ONE self-contained `pageAccess(doc, drop)` (the schema.org reading moved
out of bridge/reader-markdown.mjs unchanged: JSON-LD item, array and @graph, mainEntity, hasPart cssSelector, wordCount,
microdata) and `partMissing` (the 500-character part rule). The bridge imports both (teaserOf uses partMissing); the
extension injects the same function into the fetch tab (with `drop`, so the part is measured without the scripts and
styles the copy drops, which equals the bridge's count on the copy). (2) extension/lib/browser-jobs.js: each 250 ms
reading runs pageAccess first; no copy while the document is still being parsed. When a declared part is missing, the
copy is held until the part holds its text ('appeared', copy at once), or the tab is 'complete' and the part is
unchanged for 4 s ('quiet'), or 3 s before the capture budget ends ('budget'). A page without a declared paywall is
copied as early as in 1.0.5. Why 4 s: 1.0.4's 1.2 s after 'complete' was enough for this site, and Chrome runs a
background tab's timers at most once a second, so 4 s covers about three slowed timer steps, while a profile that is
not signed in still hands the job on about 4 s after its page loads. (3) The page result carries `paywall` and
`paywallWaitMs` only when the page declared a paywall. The bridge logs them as `paywall=<outcome> wait=<ms>ms` on the
`browser job ... teaser` and `engine=browser ready` lines. Every `browser job` line and a job's ready line show
`profile=<first 6 hex of the extension's random profile ID>` (kept on the job at claim). It accepts 1.0.5 pages
(neither field) and logs nothing of malformed values. (4) PAYWALL_OUTCOMES in extension/lib/browser-sites.js;
manifest 1.0.6; docs/reader.md 'Fetch through the PC's Chrome' has the readiness rule.
Tests: tests/extension.test.mjs (fake clock in the fake Chrome): part filled 2 s later -> copied at that reading,
'appeared' 2000 ms; never filled -> 'quiet' after 4 s, and a part that keeps changing restarts the quiet period;
Chrome still loading -> 'budget' at 20.2 s of 23 s, and 1 s for a job with 5 s left; no declared paywall -> copied at
the first reading with no extra fields; part already there -> 'present'; the same function in a bare context with only
`document` (proves no module-level reference) agrees with the bridge for an item, an array, an @graph and microdata,
and teaserOf agrees; a script-only part is counted as the copy will be; end to end through a test bridge, a page that
fills its part is saved in full on the first attempt. tests/reader-browser.test.mjs: the log fields, a 1.0.5 page,
malformed values, another profile's tag on its failure; two old exact log assertions now end in `profile=111111`.
scripts/check-send-share.mjs: a local page that fills its declared part 1.5 s after load, read by pageAccess in
headless Chrome (missing at 0 characters, then 616) and copied in full.
Checks: `npx --prefix app tsc -p app --noEmit` clean; extension 30/30, reader-browser 10/10, reader-paywall 15/15;
`npm test` 1108 tests, 1105 pass, 3 skipped, 0 fail (the first run in this new worktree had 24 files fail with
ERR_MODULE_NOT_FOUND for app/node_modules/typescript: no app/node_modules yet; after an app/node_modules junction to the
main checkout's, as other worktrees had, 0 fail); `npm --prefix app run build` ok; headless smoke 21/21 (3 new).
NOT done: no release, no bridge restart, no store/features.md text (release step); not checked live (Eugene: load
extension 1.0.6 in both profiles, share a paywalled article; profile A's line should read `paywall=appeared` or
`present`); the in-page wait uses only the part rule, not the declared-wordCount rule (that one needs Readability,
which the page does not run); two profiles polling at once not checked live; the 30 s alarm unchanged. This
worktree has an app/node_modules junction (unlink it before the worktree is removed).

2026-12-04 UTC Send to HUD Desk confirmed live (bridge 1.0.187, extension 1.0.5): Eugene removed and re-added the extension in his Work profile (he
reported that a Reload alone did not make it work; the bridge log shows no failed Chrome job between the 1.0.187
restart and the re-add, so the cause is not known), then shared three Bloomberg links from Android. All three came
back through his Chrome (`engine=browser ready` after 10.9 s, 29.9 s and 52.9 s; 5,867 to 6,717 characters): the
data-center article that had failed before (now titled by its visible headline, not the SEO title), the same day's
evening newsletter on the chip curbs (a separate article with its own headline: 0 of its 23 long blocks appear in the
first) and a new article. No repeated blocks in any of them. Records: CLAUDE.md lines of four merged workers no longer
say 'awaiting merge'; TODOS.md item closed; docs/reader.md 'Updates' says to remove and load the extension again when
a Reload does not take. Not checked: two Chrome profiles at once (he uses only the Work profile now), the bridge
fallback after a grant is removed, the options page's removed-grants count.

2026-12-04 UTC beta 1.0.187: worker flaky-tests merged (e118b45; aa85dab, Claude). Review: the ai-chat 38 ms failure was a test race (the
test settled its fake provider before the bridge called it), not a product race; two product races fixed: raw() no
longer destroys the socket past its limit and respond() writes an early answer (413, 401) in full with Connection:
close, then discards the rest of the body (64 MB / 10 s caps) before closing; scan() runs one more pass for a request
made during a scan. Tests use held fakes, an injected supervisor clock and event order instead of stopwatch bounds.
Merge housekeeping: a duplicate TODOS item and a stale pc-fetch bullet in CLAUDE.md from the branch's base removed.
Bridge changed: BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.187. Checks on merged main: tsc clean, npm test 1101 (1099
pass, 2 skipped, 0 fail) on the first full run, app build ok; after the release edits again 1099 pass, 0 fail.
Uploaded and promoted (1.0.187 beta); bridge restarted, bridgeVersion 1.0.187.

2026-12-04 UTC worker flaky-tests (Claude Opus 5.5, task_2e0fcf980655, branch eugene8080/flaky-tests): the test suite made
reliable under load; two product races fixed in bridge/ (BRIDGE_VERSION bump at release, left to the coordinator).
Method: soak.mjs (scratch, not committed) ran the whole suite from snapshots of HEAD 00381a3 (before) and of the fixed
tree (after), one step at a time on the same 32-thread PC: '+CPU' = 16 busy threads beside node --test's default 31
files; 'c64' = --test-concurrency=64; 'plain' = no extra load. Before: 14 runs (+CPU 6, c64 4, plain 4), 10 failed.
After: 20 runs (+CPU 6, c64 4, `npm test` 10), 0 failed (`npm test` 10/10: 1088 tests, 1085 pass, 3 skipped, 0 fail).
Per test, cause -> fix, failures before -> after:
(1) tests/ai-chat.test.mjs 'turn acknowledgement...': a TEST race, not a product race. POST .../messages answers
before the bridge calls the provider (it first reads the key file, on libuv's thread pool); the test settled the
provider's promise right after three more requests, so under load `finish` was still undefined ('TypeError: finish
is not a function', the 38 ms failure). Reproduced with the thread pool held busy (UV_THREADPOOL_SIZE=1 and a
looping pbkdf2): 4/5 failed -> 0/5 after the fix (wait for the provider call, as the read-marks test has done since
2026-12-03). Ruled out in bridge/ai-chat.mjs: `pending` is set before the acknowledgement (409s and `working` are
synchronous); a turn never reads the engine list (create() takes a fresh probe; send() uses the record's engine);
every engine-cache write checks its settings generation, so a probe started before a settings change cannot fill
the cache after it. New deterministic test: the turn's source read held, the chat stays working, 409 for a second
question and a delete, the engine not called; then the turn completes. Soaks: 0/14 before (the thread-pool case
needs the busy pool), 0/20 after.
(2) tests/threads-speed.test.mjs (cold parallel start; after a pause; freshness): wall-clock bounds (skew < 200 ms,
cold < 1.2 s with a 1 s fake, < 0.5 s after a pause) failed at 1.2-2.7 s. Now orders of events with held fakes:
both halves start while both are held; a read after a pause answers while both refreshes are held. Breaking
bridge/server.mjs (sequential halves; no Orca SWR) or bridge/local-agents.mjs (no process SWR) fails the new tests.
Cold parallel start 6/14 -> 0/20. The file now runs in about 1 s alone (no fixed sleeps).
(3) tests/chat-share.test.mjs 65,537-byte 413: a PRODUCT behaviour. Node closes a `Connection: close` socket as soon
as the answer is written; the rest of the upload then meets a closed socket and the reset can erase the unread 413.
A chunked body past the limit always ended in a reset (the `for await` read destroyed the socket). bridge/server.mjs:
raw() stops at the limit without destroying the socket; respond() (all of send() and the page-form answer) writes an
early answer in full with Connection: close, then reads and discards the rest of the body (at most 64 MB or 10 s),
then closes (RFC 9112 section 9.6). The tests now take only 413 (a reset was accepted for the chunked case and for
share-image's announced 8 MB+1); a new raw-socket test checks the order 413 read, body sent, clean close, for an
announced and a chunked body (fails on the old server). 3/14 -> 0/20. Changed for clients: an early answer to a
request whose body is still arriving (413, 401 before the read, 415) closes the connection after the discard, also
for keep-alive clients (before: Node discarded without a bound on keep-alive, closed at once on Connection: close).
(4) tests/supervisor.test.mjs 'a run longer than the reset time...': a 'quick' crash's uptime included Node starting
the child, > 600 ms under load, so the backoff reset (delays [20, 20, 20, 40]). scripts/start.mjs superviseBridge
takes `now` (durations only; report files still by wall clock); the test harness uses a clock that stands still and
the reset test moves it 900 ms while the third run is up (asserts uptimes [0, 0, 900, 0]). Without the reset line the
test fails. 7/14 -> 0/20; '20, 40, 60, 60' 1/14 -> 0/20.
(5) tests/reader-folder.test.mjs 'changed files converted again': a PRODUCT race. scan() gave a caller the scan in
flight, which may have listed the folder before the change behind the request: the test's own scan joined the
watcher's 1.5 s debounced scan; on the bridge, a change made during a scan waited for the next watcher event or the
60 s backstop. bridge/reader.mjs: a scan asked for during a scan makes it do one more pass; every caller's promise
settles after that pass (cleared synchronously, so no caller joins a scan that has decided to stop). New
deterministic test (the running scan held in a file read, the change and the request made meanwhile, no watcher):
fails on the old reader.mjs. 1/14 -> 0/20.
(6) tests/mail-warm.test.mjs: 'kept selections ... keeps refreshing' counted refreshes in 200 ms; 'kept' < 300 ms,
'stale' < 1,000 ms, capabilities < 150 ms (the 161 ms failure). Now: refreshes waited for by count; a 60 s cold
budget with every Gmail call (or the Orca listing) held, so an answer can come only from kept values and a page that
waited for the budget fails within() after 10 s; dropped selections checked by order (an Inbox read sent after them
answers, they do not, until Gmail is let go). The until() timeout 5 -> 15 s (an event wait, not a speed bound).
Breaking bridge/mail.mjs (wait for a ready list) or the capabilities Orca flag fails them. Capabilities 1/14 -> 0/20.
(7) tests/startup-speed.test.mjs engine SWR (< 250 ms; 258 and 655 ms seen): the refresh is already held, so the
answer itself proves it; the bound and the 0.4-0.8 s polling loops became event waits. 2/14 -> 0/20.
(8) tests/hermes.test.mjs (merge < 100 ms with a 10 ms wait): the listing is held until merge has answered; a merge
that waited fails by the test's 10 s timeout. (9) scripts/setup-macos-config.mjs: a rename that fails with EPERM,
EACCES or EBUSY is tried again for up to 2 s on Windows only (as npm's graceful-fs; the test runs this macOS script
under Git Bash). (8) and (9) and reader-files / reader-page 'as whole files' were not seen in the 14 runs before; no
other change for the last two. Other checks: tsc clean; app build ok. NOT done: BRIDGE_VERSION, app.json and
LATEST_BRIDGE_VERSION (coordinator); bridge restart, beta, Even Hub; no deterministic test of the Windows rename
retry (no way to hold a file open exclusively from the test); the budget tests stay on the wall clock by design and
did not fail (reader-module 300-page paging < 3 s and a mapping < 50 ms, reader-convert < 10 s, widget < 3 s,
reader-paywall 140 ms-5 s); tests/local-agents.test.mjs (TODOS 'Intermittent test', 2026-11-27) did not fail in these
34 runs and was not changed.

2026-12-04 UTC beta 1.0.186: worker capture-ready merged (dfbefa7; 233cbe6, Codex). Review: the title is the article's visible h1 (inside
main/article first; hidden, aside and nav headings skipped), else og:title, else another h1, else the host; Readability's
title (the SEO one on Bloomberg) is no longer used; duplicate blocks are dropped only when adjacent or repeated within
the first 600 characters (blocks up to 280 characters); extension 1.0.5 decides readiness from the page within the
job's deadline. Bridge changed (bridge/reader-markdown.mjs): BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.186. Checks
on merged main: tsc clean; npm test 1098 with one known load failure (chat-share oversized body, 15/15 alone); app
build ok. Release-file tests 408/408 after the edits; uploaded and promoted (1.0.186 beta); bridge restarted, bridgeVersion 1.0.186.
NOT done: Reload of the extension in his Work profile and the data-center share.

2026-12-04 UTC worker capture-ready (Codex GPT-6, task_9584050b1560) built extension 1.0.5.
Background jobs check the DOM within the existing 23-second capture cap, so a second main-frame load
can finish and an interactive article can be copied while media is still loading. Final URL and host
grant checks apply. New fixed diagnostics identify Chrome error pages, tab steps and the last known
tab status at timeout. The bridge accepts the new codes through the shared extension helper.
The bridge's shared article parser now prefers the visible article H1 and then the Open Graph title.
Chrome captures, bookmark submissions and direct fetches use that title in the library and Markdown.
The parser removes exact adjacent blocks and short repeats within the first 600 characters of an article,
keeping distant repetitions. Fixtures exercise conflicting titles, three consecutive copies and a distant repeat.
TypeScript and the app build passed. The extension passed 24/24, the focused suite 93/93 and headless
Chrome smoke 18/18 with a synthetic HTTPS second navigation and a withheld image.
The full suite ran 1,098 tests (1,095 passed, 3 skipped, 0 failed).
NOT done: release, bridge restart, extension Reload or live share. No real Chrome profile, bridge data,
settings, library or pairing key was used, and article checks used local fixtures.

2026-12-04 UTC two Bloomberg pages via the bookmark (Eugene sent both with the Android Chrome bookmark to show they differ): the Evening Briefing Americas
newsletter page (7,072 characters) and the data-center story at the address he had shared (6,512 characters,
filling the failed document); different articles, and the shared address did hold the data-center story, named in
the Reader by its SEO title, which reads close to the newsletter's headline. The newsletter text repeats its intro
sentences three times (hidden duplicate blocks kept by the capture). Added to worker capture-ready: drop duplicated
blocks; the visible-headline title also on the bookmark path.

2026-12-04 UTC Bloomberg page headlines (Eugene: 'it's not the same one retitled they are two completely different articles'; the Xi article
was fine). The coordinator read the link's page again (dedicated profile): the visible <h1> is the article he shared
('Billions in Data Center Deals Grind to Halt After Chip Curbs'; og:title and twitter:title the same words), while
document.title and the JSON-LD NewsArticle headline (published 2026-11-25, the same page) carry a different SEO
headline ('US AI Chip Curbs Stall Billions in Asia Data Center Loans and Deals'), which the share sheet also passed
as the title. So the Reader named his article with a headline that reads as another story; the earlier entry's
'retitled' wording is corrected by this. Added to worker capture-ready (resent; its first start showed an empty
prompt): title by the article's visible headline (h1, else og:title), also on the bridge's own fetch path.

2026-12-04 UTC Chrome fetch on 1.0.185: Eugene: 'one article worked'. Bridge log: one Bloomberg share captured through Chrome (engine browser,
6,862 characters, 32.7 s); another link failed twice with 'navigation-failed' (then the bridge's teaser, later
'site refused'). His 'wrong article' was the same article: Bloomberg retitles stories while the URL keeps the first
headline (the coordinator opened the link in the dedicated profile, exit IP checked: HTTP 200, no redirect, one
article, canonical = the link, og:title the URL's headline, document.title the new one, readyState still
'interactive'). Cause suspected: capture() requires tab status 'complete' after the 1.2 s settle; a page that goes
back to 'loading' fails. Dispatched worker capture-ready (Codex): readiness from the page (or wait for the next
'complete'), detailed navigation-failed codes, tests with fake status flips.

2026-12-04 UTC beta 1.0.185: worker ext-cleanup merged (50798bb; b911d41, Codex). Review: navigationRules allocates the two lowest free
session rule IDs from getSessionRules (no longer tabId * 2 + 1/+ 2) and removes them by ID; capture() returns specific codes
(no-host-access from permissions.contains or 'Cannot access contents', navigation-blocked, navigation-failed,
load-timeout, login-or-challenge, page-too-large, script-failed, rule-failed); the bridge accepts and logs those codes
(and the old reason strings from older copies); the options page cleans host grants to the bridge plus the listed sites
(never on a failed site read) and shows the last failure. Bridge changed: BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.185.
Checks on merged main: tsc clean, npm test 1095 (1093 pass, 2 skipped, 0 fail), app build ok. After the release edits
the release-file tests passed (408/408). Uploaded and promoted (1.0.185 beta); bridge restarted, bridgeVersion 1.0.185.
NOT done: Reload of the extension in his Work profile and a Bloomberg share.

2026-12-04 UTC worker ext-cleanup (Codex GPT-6, task_b96de8f0e646) built Chrome extension 1.0.4.
Options remove obsolete grants after Save, on site list load, and on key removal. A failed site read
preserves the last confirmed site grants. Until the first successful site read after upgrade, options
preserve grants shaped like supported site patterns. Options show the removal count in nine languages.
Chrome fetch failures store a fixed code and UTC time in the profile. The bridge accepts the new and
legacy codes and logs a validated HTTP status when available. Blocked navigation reports omit the
redirect destination, which can be hidden by Chrome under the current permissions.
Session rule IDs are now allocated independently of Chrome's tab IDs, which can be near the signed
32-bit limit. Synthetic high-ID captures passed, including sequential reuse and recovery of a tab
and rules left by a terminated worker.
TypeScript and the app build passed. Extension tests passed 22/22, and the combined extension,
Reader browser, send-core and share-app checks passed 44/44. The final full suite reported 1094 tests,
1089 passing, 3 skipped, and 2 failures. Reader folder settings passed 4/4 alone, and supervisor backoff
passed in isolation (14 passed, 1 Windows skip). An earlier full run's threads timing failure also
passed alone (4/4).
NOT done: release, bridge restart or real-profile verification. Validation used fake Chrome APIs and
test bridges. The live profiles, bridge data, configuration, Reader library and setup key were untouched.

2026-12-04 UTC Chrome fetch job: cause found (second Bloomberg share; bridge 'browser job ... (capture failed)', then the bridge's own fetch refused
by the site, 10.0 s). Eugene's service-worker Network tab: browser-jobs poll, claim (0.4 kB), fail (0 kB), poll; no
page post. extension/lib/browser-jobs.js numbers its two declarativeNetRequest rules tabId * 2 + 1 and + 2; tab IDs
in his long-running Chrome are about 2.1e9 (the coordinator's own tabs in the same Chrome process today: 2104405739),
so the rule IDs pass Chrome's 32-bit limit (2147483647), updateSessionRules rejects them and capture() fails. The
worker's headless smoke test used a fresh Chrome with small tab IDs. Sent to worker ext-cleanup as its third item:
allocate rule IDs independent of the tab ID, tests with tab IDs near 2^31. Also seen: Bloomberg now refuses the
bridge's own fetch (not only a teaser).

2026-12-04 UTC first real Chrome fetch job (bridge 1.0.184, extension 1.0.3 in his Work profile): his Bloomberg share became a browser job; the
extension claimed it and reported 'capture failed'; the bridge's own fetch was then refused by the site ('site refused
the fetch, no archive copy', 25.3 s, no text at all). His chrome://extensions screenshot listed the bloomberg.com
pattern, the bridge and two garbled hosts from the first broken setup code under site access, with switches that may
be off; cause of the capture failure not known (most likely no host access to the site). Asked him to check the
options page's grant and, if granted, the service worker console. Dispatched worker ext-cleanup (Codex,
task_b96de8f0e646): the extension removes host grants it no longer needs (his 'yes have the extension clean this
up itself'), plus specific capture-failure reason codes logged by the bridge (no full URL or message text).

2026-12-04 UTC beta 1.0.184: worker job-claim merged (7f9bd83; 41b0435, Codex). Review: poll lists {id, host} of jobs this copy has not
tried; a claim records the copy (at most eight per job); a teaser releases the claim and keeps the longest teaser for the
deadline. Why now: Eugene set the extension up in his Work profile (removed it from the dedicated profile, whose
ZeroOmega proxy cannot reach the tailnet bridge: healthz direct 200, through 127.0.0.1:18889 no answer) and loaded the
repo folder, which already held extension 1.0.3, while the bridge ran 1.0.183; his Bloomberg share was answered
'pending' and fetched by the bridge itself (teaser 'part missing', 612 characters, failed 'paywalled, no archive copy')
because no extension poll had reached the bridge within 3 minutes. Checks on merged main: tsc clean; npm test 1089 with
two known timing failures under the flaky-tests worker's load (supervisor backoff, threads-speed parallel start), both
passing alone (18/18 with 1 skipped). Bridge changed: BRIDGE_VERSION and LATEST_BRIDGE_VERSION 1.0.184. After the release
edits every test reading app.json, store/ or the version files passed (10 files, 408/408). Uploaded and promoted (1.0.184
beta); bridge restarted (no approval needed since 2026-12-04), capabilities bridgeVersion 1.0.184. NOT done: his re-share.

2026-12-04 UTC worker job-claim (Codex GPT-6, task_2236872cf607, branch eugene8080/job-claim) built
multi-profile Chrome fetch in extension 1.0.3. Polling returns job IDs and hostnames so each copy can
check its own Chrome grant before claiming. The full URL comes with the claim. The bridge accepts one
active claim and up to eight distinct profiles per job. A teaser releases the claim for another profile
and only the longest captured teaser stays in memory. A full capture finishes the job. The original
90-second deadline still applies. On expiry the bridge tries its usual fetch and archive, then keeps the
longest teaser as a Paywall partial if no full copy is available. The options page shows this profile's
grants and asks users to grant each site only in the profile signed in to it, in nine languages.
Targeted tests passed 32/32, including two fake Chrome profiles on one test bridge. Full npm test
ran 1089 tests (1086 passed, 3 skipped, 0 failed). TypeScript and app build passed. NOT done: bridge and
app version bumps, beta update, bridge restart or Even Hub changes. The tests used synthetic profiles,
libraries and keys. Live Reload and Android share checks are pending after the coordinator's release.

2026-12-04 UTC bridge RESTARTED for beta 1.0.183 without asking: Eugene, 2026-12-04: "you can restart the bridge and you don't need to ask me about
restarting the bridge in the future" (CLAUDE.md release policy and the auto-beta-upload memory updated). Health 200
after 1.6 s; capabilities bridgeVersion 1.0.183. Eugene saved bloomberg.com as the only 'Fetch through the PC's
Chrome' site. Dispatched worker flaky-tests (Claude, task_2e0fcf980655): the load-sensitive tests, the ai-chat
38 ms failure first (product race or test race). Coordinator review finding on pc-fetch: a copy of the extension
claims a job before checking its own site grant, so with copies in two profiles the copy without the grant (or
without the site login) can win and the bridge falls back to the teaser; dispatched worker job-claim (Codex): claim
only with the grant, a teaser from one copy does not end the job while another may bring the full page, the
options page shows the grants. Until then: grant bloomberg.com only in the profile logged in to Bloomberg and
remove the setup in the other profile.

2026-12-04 UTC beta 1.0.183: worker pc-fetch merged (8c261dd; 7710f35, Codex). Review: bridge/reader-browser.mjs keeps an in-memory job
queue (max 20, one claim per job, 90 s deadline, eligible only when an extension polled within 3 minutes and the host is
on the list); the extension (1.0.2) polls with chrome.alarms every 30 s, opens each job in an inactive tab whose top-level
navigation declarativeNetRequest session rules limit to https GET on the listed sites, captures with the toolbar's
cleaning, sends it with the job's claim, and closes the tab; leftover tabs and rules are removed after a service-worker
restart; failures and expiry fall back to the bridge fetch with Paywall handling. New permissions in the extension:
alarms, declarativeNetRequest; host access per listed site asked on the options page. Bridge changed: BRIDGE_VERSION and
LATEST_BRIDGE_VERSION 1.0.183. Checks on merged main: tsc clean; npm test 1085, the first run with one threads-speed
timing failure under load, the rerun 1083 pass, 2 skipped, 0 fail; app build ok. NOT done: bridge restart (his
approval); Reload of the extension in his Work and dedicated profiles; his site list and access grants; a real share.
After the release edits one full run failed tests/chat-share.test.mjs (oversized body, known) and tests/ai-chat.test.mjs
'turn acknowledgement, conflict and context error are visible to the reader without writing a partial turn' in 38 ms
(an assertion, not a timeout; 27/27 alone three times; the rerun 1083 pass, 0 fail). Uploaded and promoted (1.0.183
beta). The ai-chat failure is in today's engine-cache area: to be checked as a possible product race, not only a flake.

2026-12-04 UTC worker pc-fetch (Codex GPT-6, task_2d1967f547cf, branch eugene8080/pc-fetch) built
Fetch through the PC's Chrome. The phone's Reader domain list is empty by default and available in nine
languages. A matching share or Add link can queue a capture if the extension polled within three minutes.
Extension 1.0.2 uses a 30-second alarm and an inactive tab, with a separate Chrome grant per domain and
top-level HTTPS navigation limited to approved hosts. Each job takes one claim and has a 90-second deadline.
The bridge uses its usual fetch and Paywall handling after expiry, missing access, a teaser, or another
capture failure. The add-only key can list, claim and report these jobs and cannot read the library.
Checks: tsc and app build passed. Targeted tests 131 (130 pass, 1 skip). Full npm test 1085 (1082 pass,
3 skips, 0 failures). A concurrent run missed the Hermes timing threshold. Hermes passed 9/9 alone, and
the full standalone rerun passed. Temporary-profile Chrome smoke passed 16/16, including the job alarm.
Windows locked one profile from the failed smoke attempt, and the tool blocked its manual removal.
NOT done: bridge and app version bumps, beta release and bridge restart are for the coordinator. No real
Chrome profile, Reader library, key or config.local.json was used or changed. The live Android share and
subscriber-site permission prompt still need checking.

2026-12-04 UTC bridge RESTARTED for beta 1.0.182 (Eugene: 'yes restart the bridge. dispatch it . also help me install the extension to the dedicated
browser which is open'). Health 200 after 3.2 s; capabilities bridgeVersion 1.0.182. Explained why the share sheet
cannot do what the bookmark does (the share target receives a link only; Chrome's site isolation keeps another
site's page and login out of reach; the bookmark runs inside the article page) and that Floccus/bookmark apps also
hand over an address only. Dispatched worker pc-fetch (Codex, task_2d1967f547cf): links of sites on a user list are
fetched by the extension in a background tab of the PC's logged-in Chrome (job queue on the bridge, claim and
deadline, fallback to the bridge fetch; the add-only key widened to list/claim/report those jobs only). Extension
installed by the coordinator (Orca computer use) into the dedicated Chrome profile: new tab, chrome://extensions,
Developer mode on, Load unpacked of the repo's extension/ folder, its options page opened, the setup code put on
the clipboard with `npm run send:code -- --origin <bridge origin>` (key never shown); Enter in the address bar and
the folder picker's Select Folder came forward briefly. NOT done by the coordinator: pasting the code, Save and
Chrome's access prompt (his clicks; the code holds the add-only key).

2026-12-04 UTC beta 1.0.182: worker paywall-share merged (6f7a1e8; a558429, Claude). Review: teaserOf in bridge/reader-markdown.mjs (under
500 characters; a declared wordCount of 150+ with under half of it extracted; isAccessibleForFree false unless the
part its cssSelector names is in the page); an archive copy replaces a teaser only when it is not a teaser itself and
holds 1.2x the text; else the document stays failed with the start kept and `partial: true`; POST /api/reader/link
{ wait: true } waits at most 15 s and reports only that document's status; { check: true } is the extension's key
check (the logged 400 came from the old empty-body check, not from a share). Bridge changed, so BRIDGE_VERSION and
LATEST_BRIDGE_VERSION are 1.0.182. Checks on merged main: tsc clean, npm test 1073 (1071 pass, 2 skipped, 0 fail), app
build ok. After the release edits two full runs each had one load failure (threads-speed parallel-start timing; then
reader-page.test.mjs as a file), each passing alone; the third full run was 1071 pass, 0 fail. Uploaded and promoted
(evenhub ls: 1.0.182 beta). The suite is now load-sensitive often enough to fix (TODOS). NOT done: bridge restart (his approval); Reload of the extension in his Work profile; his check with a real
paywalled share from the phone.

2026-12-04 UTC worker paywall-share (Claude Opus 5.5, task_195abe609857; Eugene on 1.0.181: "the Chrome version desktop work
well but the Android version only saved the first two paragraphs of the article"). Built on branch
eugene8080/paywall-share. (1) Teaser detection (bridge/reader-markdown.mjs pageAccess/teaserOf): a fetched page is a
teaser when under 500 characters (as before), or it declares a wordCount of 150+ and the article holds under half of
those words (0.5: teasers are 10-30 % of an article, Readability keeps 80-100 % of a full one), or, with no word
count, it declares isAccessibleForFree false (JSON-LD incl. @graph, hasPart, mainEntity; microdata) unless the part its
cssSelector names is in the page with 500+ characters. Bloomberg (one read-only fetch of one public article through
fetchPublic from this PC, no login or CAPTCHA): JSON-LD NewsArticle isAccessibleForFree false (boolean) on the
article and on hasPart {WebPageElement, cssSelector '.paywall'}, no wordCount, no microdata, no '.paywall' element in
the HTML; Readability got 577 characters (passed the old rule); new verdict 'part missing'. Fixture
tests/fixtures/reader/paywall-jsonld.html copies only that JSON-LD structure (invented text). (2) Archive first, then
partial (bridge/reader.mjs): a Wayback copy wins (engine archive) when it is not itself a teaser and holds 1.2x the
teaser's text; else the document keeps the longest start, failed with 'paywalled, no archive copy', `partial: true`
on the record and the list item (also for teasers kept before today). Glasses list '[Web|Paywall]', status row
'Only the start (paywall)', phone card the same (readerPaywallShort, readerPartial; nine languages). A short link's
landing address is kept so the page sent later from the browser fills the partial document. (3) POST
/api/reader/link { wait: true } waits up to 15 s (LINK_WAIT_MS) for that link's own fetch and answers { ok, id, title,
existing?, status: ready|partial|failed|pending, reason? } (that document only; status now in every answer); the
share page and the extension's 'Send this link' send wait and say Added / only the start (paywall) + how to send the
page / could not get it + how / still fetching (six new texts in nine languages; client limits 20 -> 30 s; extension
1.0.1). (4) The 400: the share page never posts without a link; the logged '/api/reader/link 400 host=-' matches the
extension options page's key check (an empty body answers 400 'url' by design), run when Eugene pasted the setup
code. The check now sends { check: true } -> 200 { ok, check } (old 400 still read as 'works'). sharedLink also takes
android-app:// and intent:// deep links that carry a web address and bare www. addresses, and sends http links as
https; a share with no web link says so with how to share from Chrome. Checks: tsc clean; app build OK; npm test
1073 tests, 1070 pass, 0 fail, 3 skipped; new tests/reader-paywall.test.mjs 15; send-core, share-app, extension, reader-link, reader-module and
ui-languages tests extended. NOT done: no bridge restart (until then the bridge answers without status and the
clients say what they said before), BRIDGE_VERSION and app/src/bridge-version.ts left for the release, no app.json
bump, no beta, no Even Hub; config.local.json untouched; not tested on his phone, in his Chrome or with a real
paywalled share; Readability on other paywalled sites (NYT, FT, WSJ) not checked; site/ and store/ not edited.

2026-12-04 UTC Android share gave a paywall teaser (Eugene: 'the Chrome version desktop work well but the Android version only saved the first two
paragraphs of the article'). Same Bloomberg article: the desktop extension sent the page DOM (engine browser,
6,329 characters); the share sheet sent the link and the bridge's own fetch got the teaser (engine readability,
897 characters), accepted as a full article because the teaser rule is only TINY_ARTICLE (500), so no archive
fallback ran. Also in the log: one /api/reader/link 400 with no host (a share without a usable URL). Explained: a
shared link never carries his login; for subscriber articles on the phone the Chrome bookmark sends what Chrome
shows. Eugene: 'yes' to a fix. Dispatched worker paywall-share (Claude, task_195abe609857): teaser detection from
schema.org isAccessibleForFree=false or a declared wordCount far above the text, archive copy first, else the
document marked partial; the link route can wait for its own result so the share app and the extension say
'only the start came through' with the bookmark advice; the 400 payload shapes.

2026-12-04 UTC Send to HUD Desk set up on Eugene's devices: the desktop extension, loaded unpacked in his Chrome profile 'Work', first saved a garbled origin
(https://<pc> cut short and followed by 19 lowercase letters and digits, :8443; source of that pasted code unknown; asked him
whether it came from the phone's Copy button) and said the bridge did not answer. `npm run send:code` without
--origin fails on his PC (config.local.json has no publicOrigin); the coordinator ran it with --origin from
.local/personal.json, which copied the code to the PC clipboard (key never printed). After his paste: 'Saved. The
bridge answered and the key works.' Phone: the /share/ page in Chrome says 'Saved on this phone. This phone is set
up.' NOT yet seen: the share app installed and a real share; a real page or link sent from the extension.

2026-12-04 UTC bridge RESTARTED for beta 1.0.181 (Eugene: 'restart bridge'). Health 200 after 1.6 s; through the tailnet origin capabilities reports
bridgeVersion 1.0.181 and readerLink true; /share/ answers 200 and its manifest has the share_target. Eugene asked
whether the coordinator could install the desktop extension with the computer-use skill; the only open Chrome
window was the profile 'Eugene (AI — Dedicated Proxy)'; asked which profile (and that he pastes the setup code
himself, as it holds the add-only key); he answered 'never mind I will do it myself later'. NOT done: nothing
changed in Chrome; his phone and desktop checks of the share app and the extension.

2026-12-04 UTC beta 1.0.181: worker send-share merged (c63df33; 03d1c2f, Claude). Review: POST /api/reader/link takes only the add-only key
(the bridge token is refused), public https addresses only (assertPublicUrl before anything is added), a 64 KB body
limit, the page route's CORS and Private Network Access handling; /share/ serves a fixed file list behind the
private-host gate with a strict CSP and no third-party requests; the setup address carries the key in the URL
fragment; the extension asks host access for the bridge origin only (optional_host_permissions) and keeps its
settings in chrome.storage.local; GET/POST /api/reader/bookmarklet add a `setup` field. Bridge changed, so
BRIDGE_VERSION and LATEST_BRIDGE_VERSION are 1.0.181. Checks on merged main: tsc clean, npm test 1056 (1054 pass, 2
skipped, 0 fail), app build ok. NOT done: bridge restart (his approval; until then his phone shows 'Bridge update
available'); his checks (install the share app from Chrome on the phone and share from another app; load the
extension unpacked, paste the setup code, send a page and a link); site/ and store/ texts (his approval).

2026-12-04 UTC worker send-share (Claude Opus 5.5, task_a4f49cded621; Eugene: 'do the side load route for chrome desktop',
'do the android share sheet'). Built on branch eugene8080/send-share: POST /api/reader/link (add-only key only; the
bridge token gets 401; public https hosts only via assertPublicUrl before anything is added; http refused, not
upgraded; 64 KB body; CORS/PNA as the page route; answers { ok, id, title, existing? } at once, then the bridge
fetches); the bookmark route also answers `setup` (`<origin>/share/#key=<key>`, the key in the fragment);
capabilities.readerLink. Android share target served under /share/ (bridge/share-app.mjs, bridge/share/: fixed file
list behind the private-host gate, strict CSP, manifest with a GET share_target, 192/512 icons from the app icon,
a service worker that caches the pages so the share page can say the bridge did not answer). Desktop Chrome
extension in extension/ (MV3, loaded unpacked; button, page and link menus, Alt+Shift+H; activeTab, scripting,
contextMenus, storage; host access only for the bridge's host, asked on the options page; setup kept in
chrome.storage.local). Shared browser code extension/lib/send-core.js (setup code, share-payload parser, page copy
= the bookmark's cleaning, texts in nine languages), served to the share pages too. `npm run send:code` prints the
setup code on the PC (read only; never makes a key). Phone: Settings > Reader > 'Send to HUD Desk' (renamed from
'Send pages from Chrome') with Bookmark, Share from other apps (Android) and Desktop Chrome extension parts, nine
languages. Checks: tsc clean; app build OK; npm test 1051 tests, 1048 pass, 0 fail, 3 skipped (third run; run 1
failed tests/setup-macos.test.mjs with EPERM on a temp rename and run 2 tests/mail-warm.test.mjs at 161 ms over a
150 ms limit, both under load, both pass alone); new tests: reader-link 6, share-app 6, send-core 6, extension 9,
reader-send 5 (was 3); scripts/check-send-share.mjs in headless
Chrome 158 (temporary profile, localhost only, other traffic to a dead proxy): 15/15, which found Chrome's warning
for a share_target without enctype (fixed). NOT done: no bridge restart, BRIDGE_VERSION and
app/src/bridge-version.ts left for the release, no beta, no Even Hub; site/ and store/ not edited (the website's
Reader text and store/features.md would name the share sheet and the extension; Eugene's approval); not tested on a
real phone (share sheet, WebAPK install; the bridge's :8443 port is a possible cause if HUD Desk does not appear in
the share sheet) or in his own Chrome (permission prompt, a real send, Local Network Access on the tailnet).

2026-12-04 UTC beta 1.0.180: worker dimming-grid merged (5aefc97; 9a8587f, Codex). Review: the picker is its own screen (title row, two
measured columns, the saved check as a small bitmap because the native font can lack the glyph); showTextPicker lost
its unused wrap/title parameters and its one other caller (the AI engine picker) was updated; module lists get
'Extra dimming' (id 1006) after the font item; native module lists now pass the ink as text colour (a visible change:
Extra dimming dims native lists too). Simulator screenshots in the worker's .local (archived to
.local/worktrees/dimming-grid): the two-column picker and the Coding menu with 'Extra dimming: Off'. Checks on merged
main: tsc clean, npm test 1027 (1025 pass, 2 skipped, 0 fail), app build ok. App only; BRIDGE_VERSION stays 1.0.177.
NOT done: his G2 check. Known flaky under load, to fix later: tests/threads-speed.test.mjs cold timing (worker saw it
once), chat-share oversized body, supervisor backoff, reader-files.

2026-12-04 UTC worker dimming-grid (Codex) put all 15 Extra dimming choices on one native page. Off
through 7 sit on the left and 8–14 on the right. Swipes follow the levels in order and wrap at the ends.
A bitmap check stays beside the saved level because the simulator's native font omits the check glyph.
Coding, Email, Messaging, Reader and AI Chat lists get the action beside Font in the long-press menu
and Ctrl+, list. The reader action keeps ID 1107, the module action uses 1006, and saved
`reader-ink` values stay 1–15. The phone Settings row uses the saved value. Pixel-font lists render the
new ink on return and native lists use the SDK text color.

The official simulator opened the picker from Coding's long-press menu and showed all 15 choices,
wrap, the saved check in either column, and the return to Coding after save or cancel. The simulator
fixture needed a local, ignored copy to supply its missing `isAiHandle` export. The SDK payload
showed native text color 1 at dimming 14. TypeScript and the app build passed. The focused UI suite
passed 325 tests. The full suite passed 1,024 with 3 skipped on rerun after the first run's sole failure,
the cold `/api/threads` timing assertion under concurrent test load. The coordinator handles the release.
G2 brightness and the phone Settings display remain unchecked on hardware. Bridge changes, app version
bump, beta upload, bridge restart and Even Hub work were outside this worker's scope.

2026-12-04 UTC Extra dimming works on Eugene's G2 (beta 1.0.179: 'extra dimming works'). His follow-up: 'can you make the numbers in two columns
instead of on two pages? can you add extra dimming to the main menu is not just the session menus.' Dispatched
worker dimming-grid (Codex, task_bc465674388d): the picker's 15 choices on one page in two columns (cursor order
Off..14 across columns, wrap, check mark), and an 'Extra dimming' item in every module list's long-press menu next
to the menu font item (and in Ctrl+,), returning to the list. App only.

2026-12-04 UTC beta 1.0.179: worker extra-dimming merged (fa255f2; f1a8d94, Codex). Review: display-only mapping (15 - ink, 15 = Off),
the picker title row only when a title is passed (other pickers unchanged), phone stepper + = more dimming with
bounds. App only; BRIDGE_VERSION stays 1.0.177. Checks on merged main: tsc clean; the first full npm test had one
failure, tests/chat-share.test.mjs 'a 65,536-byte WhatsApp text ... 65,537 bytes is 413' (the server ends the
oversized upload and the client sometimes sees a connection reset instead of the 413 under load; the worker saw it
twice too; 15/15 alone; the rerun 1023 pass, 0 fail); app build ok. NOT done: his phone/G2 check; site/,
store/gallery.html and design/style-lab still say App brightness (his approval). Known flaky tests to fix later:
chat-share oversized body, supervisor backoff timing, reader-files under load.

2026-12-04 UTC worker extra-dimming (Codex): renamed App Brightness to Extra dimming in nine languages. The
glasses menu item (1107) follows Background and opens a titled picker with Off, then 1–14 and a check on the
saved choice. The phone's Glasses display stepper increases dimming with + and explains where to set the
glasses' brightness. The display uses 15 minus the stored ink level, and zero is labeled Off. The existing
`reader-ink` values and native and pixel rendering carry over without migration. Updated README and reader
docs. TypeScript and the app build passed. Focused tests: 397 passed, 1 skipped. Two default `npm test` runs
each had 1021 pass, 3 skips, and one failure in `tests/chat-share.test.mjs` (the oversized body connection reset
before the expected HTTP 413). The chat-share file passed alone (15/15), and the complete suite at four-file
concurrency passed (1022 passed, 3 skipped, 0 failed). Release and G2/phone checks remain open. This app-only
change did not touch the bridge, bump app.json, upload a beta, restart the bridge, or touch Even Hub. The
website, store gallery and style lab still use the old label and await approval (TODOS.md).

2026-12-04 UTC worker send-share dispatched (Eugene: 'do the side load route for chrome desktop', 'do the android share sheet'). Claude,
task_a4f49cded621, one worker because both need the same new bridge route: POST /api/reader/link opened only by
the add-only page key (public http(s) addresses only, as the existing add path). Part A: an installable web app
the bridge serves under /share/ with a share_target, so Android's share sheet offers 'HUD Desk' in any app (link
only; the bridge fetches it); the key reaches it through the URL fragment or paste. Part B: a Manifest V3 extension
in extension/, loaded unpacked from the user's clone (toolbar button, context menus, shortcut; host access only to
the user's bridge origin). No Chrome Web Store, no site/ or store/ edits (his approval).

2026-12-04 UTC Send to HUD Desk bookmark: Eugene asked whether to build a Chrome Web Store or sideloaded extension for sending articles, and
whether it would work on the phone. Answer given: extensions run only in desktop Chrome (not Chrome on Android; iPhone
would need an App Store app); the existing bookmark already works in Chrome on desktop and phone; an extension would
add only sites whose CSP blocks the bookmark, plus a toolbar button; Web Store = $5 once, review, auto-updates;
sideloaded = free, Developer mode, manual updates; for the phone, an Android share target (a small installable web app
the bridge serves) would add 'Share -> HUD Desk' from any app (link only; the bridge fetches it). Eugene: the bookmark
is tested and works ('I have already tested this and it works'); docs/reader.md updated. NOT started: extension or
share target (his decision).

2026-12-04 UTC worker extra-dimming dispatched (Eugene: 'dispatch as described'). Codex, task_60e860f0422c: 'App brightness' becomes 'Extra
dimming' on the glasses and the phone; display scale flipped (Off = today's 15, then 1..14, 14 = today's 1; the
stored reader-ink value unchanged); phone row last in Glasses display with the note that the glasses' own
brightness is set in the Even app; glasses item stays after Background. Told Eugene HUD Desk cannot add to the
Even app's own brightness menu. Website, gallery and design lab left alone (his approval needed).

2026-12-04 UTC G2 TIMINGS CONFIRMED on Eugene's phone and G2 (his Settings > Diagnostics screenshot, beta 1.0.178, bridge
1.0.177): startup 'OK 834ms', 'h32 t0 c31 d789' (bridge check 32 ms, Coding list skipped for a non-Coding start,
capabilities 31 ms, first screen drawn 789 ms); 'Email open 470ms', 'bridge 28ms (1x) · glasses 441ms' (one read,
no retries). Before the speed work: Email 8-10 s per account (bridge cold waits of 3 s with retries), capabilities
1.4-5.7 s cold. What remains is the glasses draw (the Even app's page send), not the bridge; no further work planned
on it. Also seen: 'Glasses status: connected, battery=46, worn=true, in case=?' (no in-case report while out of the
case). 'Slow cold start' closed in TODOS.md.

2026-12-04 UTC 1.0.178 SUBMITTED for public review by Eugene ('submitted'). The coordinator, at his request ('browers is ready for you'), checked
the dedicated browser's exit IP (matched route.json), opened Even Hub > HUD Desk: 1.0.177 back to Private (his
withdrawal), 1.0.178 Beta with the 'new since 1.0.171' change log in its build details; on Store listing > Publish to
hub it selected build v1.0.178 and stopped before 'Submit for review' (his click; 'Delist from Even HUB' below it
was pointed out as the button not to press). After his click the portal shows v1.0.178 'In review', submitted
2026-12-04 08:17 his local time (15:17 UTC). Store description unchanged. On approval: GitHub release v1.0.178 with
the uploaded .ehpk and the first-update steps for older clones (docs/self-host.md 'Update the bridge'); Public
lines in README, store/features.md, store/listing.md and CLAUDE.md.

2026-12-04 UTC beta 1.0.178: the same app as 1.0.177, uploaded with a 'new since 1.0.171' note for the public submission
(Eugene: 'withdraw and resubmit with the full note'). Note (463 characters): faster start, faster Email and
Coding list, the glasses status line, the bridge update dot and command (first time: the self-host guide), AI
engines after a settings change, Diagnostics timings. BRIDGE_VERSION stays 1.0.177 (no bridge change since; the
upload guard passes), so bridges already on 1.0.177 show no notice. Checks: the first full npm test run failed
tests/reader-files.test.mjs as a file under load (passed alone 2/2; the rerun was 1020 pass, 0 fail); uploaded and
promoted (evenhub ls: 1.0.178 beta). Eugene withdrew 1.0.177 from review himself. NOT done by the coordinator:
the 1.0.178 submission click (his).

2026-12-04 UTC bridge RESTARTED for beta 1.0.177 (Eugene: 'i do see the bridge update now. so restart the brige for me please': his phone on
1.0.177 showed the notice against bridge 1.0.176, as designed). Health 200 after 2.1 s; capabilities reports
bridgeVersion 1.0.177. Through the tailnet origin: GET /api/threads 17-78 ms after 5 s and 10 s pauses (193 ms on the
first read after the warm; before: 2.3-2.8 s after any pause), 62 rows as before; capabilities 13-41 ms.
PUBLIC REVIEW: Eugene submitted 1.0.177 to Even Hub review (his portal screenshot: v1.0.177 'In review', submitted
2026-12-04 08:06 his local time = 15:06 UTC). Points raised with him: (1) the portal takes a build's own upload note as
the public what's new (1.0.171 precedent); 1.0.177's note describes only 1.0.177 (warn dot, Coding list), not what
changed since public 1.0.171 (1.0.172-1.0.176: glasses status line, faster start, Email caches, bridge update notice
and command); the 1.0.171 route was a same-app build uploaded with a combined changelog. (2) Public users' bridges send
no version, so every self-hoster will see 'Bridge update available' once 1.0.177 is public, but their clones predate
`npm run bridge:update`: npm says 'Missing script'; docs/self-host.md 'Update the bridge' has the one-time manual
steps. NOT done: GitHub release v1.0.177 (only after Even Hub approves; its notes should carry the first-update steps).

2026-12-04 UTC beta 1.0.177: notice-threads merged (9515f5b; b05f9eb = the Cursor worker's uncommitted tree plus coordinator
review fixes, committed by the coordinator after Cursor's service failed). Bridge changed, so BRIDGE_VERSION and
LATEST_BRIDGE_VERSION are 1.0.177 with app.json. Checks on merged main: tsc clean, npm test 1022 (1020 pass, 2
skipped, 0 fail), app build ok. NOT done: bridge restart (needs Eugene's approval; his phone shows the yellow dot
and 'Bridge update available' until then, his bridge reporting 1.0.176); live /api/threads re-measure; his checks.

2026-12-04 UTC worker notice-threads (Cursor, task_96da20de2782): bridge-update notice made prominent, and GET /api/threads
after a pause no longer stacks Orca + process scan. App: Settings bar warn-coloured `#settings-dot` (`--warn`) while
an update is available and connected (red still wins when the bridge is down; never in Demo); `#bridge-update-notice`
uses `--warn-text`; `bridgeUpdateShort` for the button's accessible name (all langs). Bridge: `listThreads` starts
`agents.prepareProcesses()` beside the Orca listing; Orca listing and the process table are both stale-while-revalidate
(kept while a refresh runs; first call still waits; process warmed at listen). Freshness: a kept Coding listing at most
`orcaSnapshotMs` (a few seconds; the app polls every 3 s) is fine — the next read gets the refresh; not fine is a state
that stays wrong until another user action, or two sequential slow halves. Excluded always comes from the Orca half
being served, so an Orca session never also appears as a local-agent row across halves of different ages. Tests:
tests/phone-keys.test.mjs (dot show/hide/demo/red-wins + warn style); tests/threads-speed.test.mjs (parallel start,
kept process while refresh, excluded across ages, freshness). Fake timings (Orca 400 ms, process 1.0 s): after a pause
5 ms (warm 13 ms); before, the same fakes sequential were ~1.4 s (live through the tailnet was 2.3-2.8 s).
The worker did not finish: its Cursor service failed ('Server error ... failed 4 times') and cut off each npm test
and build after ~1.5 min, so it never committed or reported; the coordinator stopped it and reviewed the uncommitted
tree. Coordinator review fixes: prepareProcesses() does nothing while local agents are off (list() never scanned
then); the process-table warm at listen runs only with warmCaches (the bridge's own start), so test bridges no longer
each spawn a real PowerShell scan (the likely reason its runs dragged); tests/threads-speed.test.mjs 'after a pause'
makes one earlier read itself instead of relying on that warm. Checks in the worktree after the fixes: tsc clean,
npm test 1022 (1019 pass, 3 skipped, 0 fail), app build ok. NOT done: no BRIDGE_VERSION / app.json bump (coordinator at release); no bridge restart;
no beta:update; no Even Hub; no live /api/threads re-measure after restart.

2026-12-04 UTC worker notice-threads dispatched (Eugene: 'yes dispatch both'; he asked whether the bridge notice is prominent: it is a
grey note line in the Settings connection card only). Cursor, task_96da20de2782: (1) a warning-colour dot on the
bottom bar's Settings button and the notice line in the warning text colour while an update is available (the red
bridge-down dot wins; nothing on the glasses; never in Demo); (2) GET /api/threads after a pause: start the local
agents' process scan with the Orca listing instead of after it, keep the scan's last result (refreshed in the
background, warmed at start), a stated freshness rule for Coding rows, excluded handles correct across halves.

2026-12-04 UTC bridge RESTARTED for beta 1.0.176 (Eugene: 'restart bridge'). Health 200 after 1.6 s. Through the tailnet origin: capabilities
reports bridgeVersion 1.0.176 (so his phone's 'Bridge update available' clears), no widget field; capabilities
34-68 ms at every check (12 s and 40 s pauses; was 1.27-1.46 s after a pause). Email per account: 3.0 s for both
Inbox pages 20 s after the restart and for one 12 s later (the warm at listen still loading through Gmail), then
7-31 ms; labels 7-34 ms. NEW FINDING: GET /api/threads takes 2.3-2.8 s after any pause over 3 s (9-36 ms right
after). Cause measured from Node with the bridge's own modules: the Orca listing (three orca CLI calls in parallel,
0.3-1.5 s) and then the local agents list, whose Windows process scan (PowerShell Get-CimInstance, ~1.0 s, cached
5 s) runs only after the Orca listing because it waits for Orca's excluded handles; the two add up. It matters for
a Coding start and every Coding list refresh. NOT done: no fix yet (a candidate: run the process scan in parallel
with the Orca listing and keep both as values refreshed in the background); his G2 Diagnostics lines.

2026-12-04 UTC beta 1.0.176: worker mail-warm merged (c4dc562; 7106910, Claude). Review: sound. Summaries, sort dates and
unread labels survive an order reload while the thread's historyId is unchanged (an unknown historyId counts as
changed); idle selections keep their ids (12 per account, Inbox never dropped) and answer `stale` while one reload
runs, the app reading again through its loading retry; mail.warm() runs only from the bridge's own start
(warmCaches), so tests count their own calls; capabilities takes Orca's flag from the last listing and keeps image
read, Chat features and the proxy route, each refreshed in the background. Merge: both workers had fixed the same AI
engine race; main's 7a85046 version kept in bridge/ai-chat.mjs, and mail-warm's regression test, appended to
tests/startup-speed.test.mjs, passes against it. Bridge changed, so BRIDGE_VERSION and LATEST_BRIDGE_VERSION are
1.0.176 with app.json. Checks on merged main: tsc clean, npm test 1018 (1016 pass, 2 skipped, 0 fail), app build ok.
NOT done: bridge restart (needs Eugene's approval); his G2 check of the 'Email open' and startup Diagnostics lines.

2026-12-04 UTC Email warm caches (worker eugene8080/mail-warm, task task_550fc0b9f334, Claude Opus 5.5). Eugene on beta
1.0.174 after the restart: 'email module takes 8-10 seconds to load per account still'. Causes checked in the code:
(1) resetMetadata dropped every summary, sort date and unread-label set each time the order snapshot reloaded
(every refreshSeconds, 120 s in his config), so each open after 2 minutes fetched the page's summaries again;
(2) a label selection unused for two refresh intervals was deleted, so the next open waited coldWaitMs (3 s) and
answered loading; (3) nothing loaded before the first request after a start, and the app's mail.list reads accounts
and every account's labels (labels, then category counts, each up to 3 s cold) before the threads page.
Done, bridge/mail.mjs: the order list asks threads(id,historyId); a thread's cached summary, sort date and unread
labels stay while the order shows the historyId they were fetched under (an unknown historyId counts as changed, so
a list without it behaves as before; a new message or a read/star change changes it, so the next read after the
refresh that saw it fetches that thread again). Idle selections stop refreshing but keep their ids; used again they
answer at once with `stale: true` while one background reload runs; at most 12 idle ones per account (most recent
first); the Inbox selection is never dropped and keeps refreshing. mail.warm() at listen: health, label catalog,
labels, category counts, order, unread, PDF ids and the Inbox selection of each account, then the first 16 Inbox
summaries; it runs only with createBridge warmCaches (the bridge's own start), so tests count only their own calls.
bridge/server.mjs: capabilities takes Orca's flag from the last listing (orcaKnown; a listing older than 3 s
reloads in the background) and kept values for imaging.readable (60 s), Chat features (60 s) and the reader proxy
route (30 s), each reloaded in the background and warmed at listen with warmCaches. App: MailPage.stale; mailHome
reads a stale page again through its loading retry (no moving-dot row, exact total); preload retries a stale page;
Diagnostics keeps one retained line per Email open, replaced by the next: 'Email open {total}ms / bridge {ms}
({reads}x) · glasses {ms}' (bridge = time in mail.list over all attempts, glasses = draw time; the rest is the 1.5 s
retry waits; a mailbox switch counts from the click). Found while testing, from 1ec3472: POST /api/ai/settings during
the listen-time engine probe shared that probe and cached its old list (npm test under load: capabilities.ai lacked
'openrouter', 2 of 2 full runs). Fixed in bridge/ai-chat.mjs with an engine generation (a change drops the in-flight
probe; an older probe does not fill the cache); the new regression test fails without the fix.
Tests: tests/mail-warm.test.mjs (6: historyId keep and refetch, fallback without historyIds, idle selection stale +
one reload, the bound and the Inbox, warm at start without delaying listen, capabilities with a 400 ms Orca listing)
and one in tests/startup-speed.test.mjs. Checks: `npx --prefix app tsc -p app --noEmit` clean; `npm test` 1001 tests,
998 passed, 0 failed, 3 skipped (two runs); `npm --prefix app run build` ok (existing chunk-size warning).
Fake timings (scratchpad benchmark: fake Gmail at 150 ms a call, main's bridge/mail.mjs against this branch, the
app's 1.5 s retry included): first open 2 s after a start 799 -> 1 ms; Inbox after an order refresh 683 -> 1 ms
(9 -> 0 Gmail calls); a label again after a 3.3 s pause (refreshSeconds 1) 461 -> 1 ms. Capabilities after a pause
with a 400 ms Orca listing: 4 ms (before: it waited for the listing).
NOT done: no bridge restart (needs Eugene's approval), no app.json bump, no beta:update, no Even Hub; no G2 check
of the 'Email open' line. Not changed: GET /api/threads still waits for a fresh Orca listing after 3 s (the Coding
list must show current agent states; ~0.7-1.05 s after a pause); the all-accounts view's sort dates are not warmed
(the app shows one mailbox at a time); a failed background reload still makes that list's read throw until the
next good reload (existing behaviour). Cost: from bridge start each account refreshes health, labels, category
counts, order, unread, PDF ids and Inbox ids every refreshSeconds (before: from the first Email use, which the app's
preload makes 2 s after each connect).

2026-12-04 UTC beta 1.0.175: worker bridge-update merged (84b3e14; be2f57e + 7a85046, Codex). Review: sound. The updater
refuses tracked changes, a detached HEAD, no upstream, a non-fast-forward and upstream changes to protected local
paths (.local/, config.local.json, tokens, keys); installs root dependencies only on package changes (--omit=dev,
as setup does) and rebuilds app/dist only when it exists and app files changed; restarts through
scripts/restart-bridge.ps1 or the LaunchAgent and checks loopback health. The beta guard compares bridge/ changes
since the last bridge/version.mjs commit with app.json (passes for this release: both 1.0.175). Coordinator
finding during review: the worker's once-failing AI key-files test was a real race from startup-speed (an engine
probe started before a settings change could store the old list); the worker fixed it in 7a85046 with settings
generations and a deterministic test. Checks on merged main: tsc clean, npm test 1011 (1009 pass, 2 skipped, 0
fail), app build ok. After the release edits one full run failed tests/supervisor.test.mjs 'a run longer than
the reset time starts the backoff again at the first step' (timing under load; it passed alone 3/3 and the next
full run was 1009 pass, 0 fail; unrelated to this merge). Uploaded and promoted to beta (evenhub ls: beta
1.0.175, public 1.0.171). CLAUDE.md release policy now names the BRIDGE_VERSION rule. NOT done: bridge restart (needs
Eugene's approval; until then his phone shows 'Bridge update available', as his bridge sends no version); a
live self-host update run; Eugene's check of the notice.

2026-12-04 UTC AI engine settings race (worker eugene8080/bridge-update): a slow startup or background
probe could supply the old engine list after a settings write. Each settings invalidation advances a
generation. A probe shares work within its generation and can cache its result only while that
generation is current. Fresh callers follow the new generation if settings change while they wait.
A controlled startup probe reproduced the wait before the fix. After the fix, the settings write,
settings read and capabilities read completed while the old probe was blocked, and the capabilities
result stayed current after the old probe returned. TypeScript and the app build passed. npm test ran
1011 tests (1008 passed, 3 skipped, 0 failed). NOT done: bridge restart, manifest bump or upload.

2026-12-04 UTC self-host bridge updates (worker eugene8080/bridge-update): capabilities now reports
bridge version 1.0.175. Phone Settings shows a localized update notice for an older bridge, including
one that omits the version. `npm run bridge:update` fetches and fast-forwards a clean tracking branch,
installs changed dependencies, rebuilds an existing browser app when its files changed, restarts the
platform service and checks loopback health. Dry run prints the plan. The beta uploader checks the
bridge stamp against the release version when bridge files changed. Windows and macOS self-host
guides cover first-time updates from clones that predate the command. NOT done: real fetch or restart,
local config edit, app manifest bump or Even Hub upload (reserved for the coordinator). Live phone
and platform startup checks remain open. TypeScript and the app build passed. The final npm test run
reported 1010 tests (1007 passed, 3 skipped, 0 failed). The preceding run failed the existing
AI key-files capability assertion once; it passed on its own and on the final full run.

2026-12-04 UTC bridge updates for other users (Eugene asked whether other users learn that the bridge updated; answer: no). Facts: self-hosters
clone the repo and run setup (docs/self-host.md); the Even Hub app updates itself, the bridge never does; no doc
names an update step; older bridges keep working because capabilities hide what they lack. Eugene: 'yes dispatch
it'. Worker bridge-update (Codex, task_8f0092a0490f): bridge/version.mjs BRIDGE_VERSION in capabilities, an app
constant tested equal to it, a Settings line 'Bridge update available' when the bridge is older or sends no
version (nothing on the glasses, never in Demo), `npm run bridge:update` (fast-forward only, refuses local
changes, npm install only on lock changes, restart and health check, --dry-run), docs, and a release guard in
scripts/update-beta.mjs (bridge/ changed without a BRIDGE_VERSION bump refuses unless --bridge-unchanged). NOT
in scope by his choice: a phone button that updates the PC; any server call.

2026-12-04 UTC bridge RESTARTED for beta 1.0.174 (Eugene: 'restart bridge'). npm run bridge:restart: new supervisor, server and whisper
processes; healthz 200 after 1.6 s. Checked through the tailnet origin: /api/widget and /api/widget/key answer 404
and capabilities has no widget field (widget.enabled false is live: HUD Desk Personal is off on the bridge);
capabilities lists all seven AI engines. Timing after the restart: capabilities 28 ms right after a call but
1.27-1.46 s after 12-30 s idle, threads 0.7-1.05 s: the AI engine cache works, another await (Orca snapshot
first suspect) still costs about 1.3 s after a pause.
Email (Eugene: 'email module takes 8-10 seconds to load per account still'). Bridge log right after the restart:
/api/mail/labels and /api/mail/threads each stopped at coldWaitMs 3000 with loading (count=0 several times), so
the app retried every 1.5 s. Warm minutes later: per account INBOX 822 ms then 33 ms; all accounts 2413 ms then
30 ms. Code causes: resetMetadata() drops every summary and date whenever the order snapshot reloads (every
refreshSeconds, 120 s); a label selection is deleted after 4 min idle and starts cold; nothing warms at bridge
start. Dispatched worker mail-warm (Claude, task_550fc0b9f334): keep summaries across order refreshes (Gmail
historyId), stale-while-revalidate for idle selections, warm at start, capabilities' remaining slow await, an Email
timing line in Diagnostics (bridge vs glasses draw). NOT done: no code change here; his G2 timing line from
1.0.174 not yet read.

2026-12-04 UTC beta 1.0.174: worker startup-speed merged (72d6685; 1ec3472, Cursor). Review: sound. Bridge
capabilities runs imaging, AI engines, Orca, chat features and reader proxy with Promise.all; the AI engine list
is stale-while-revalidate (10 s, one refresh in flight, a failing probe keeps the last list, the first result is
awaited so a cold bridge cannot hide the AI module); generation (create) and GET /api/ai/settings still probe
fresh; settings changes invalidate the list; the Orca snapshot and engine list are warmed at listen. App: health
and capabilities start together, threads only when Coding is the start module, the retained diagOk line adds
h/t/c/d ms. Noted, not changed: a cold Orca snapshot (3 s cache, ~1 s listing) still bounds capabilities and threads
to about 1 s after a pause. Checks on merged main: tsc clean, npm test 994 (992 pass, 2 skipped, 0 fail; the
worker's 2 proxy-environment failures did not recur), app build ok. NOT done: bridge restart (needs Eugene's
approval; until then the app part alone saves the serial threads wait); his G2 timing check (Diagnostics line
h/t/c/d); the Email-start first-page cache (follow-up in TODOS.md).

2026-12-04 UTC cold start (worker eugene8080/startup-speed, task task_949704972739): glasses stayed on
'Connecting to Orca...' while health → threads → capabilities ran serially and capabilities awaited imaging,
AI engines, Orca, chat features and reader proxy one after another (Eugene: startup screen on for very long;
PC-side cold GET /api/capabilities 1.4-5.7 s, /api/ai/engines 3.5 s, /api/threads 0.9-1.0 s). Done: app
connect starts capabilities with health, fetches threads only when the saved start module is Coding (or
unset), and the retained diagOk line adds step ms h/t/c/d (health, threads, capabilities, first-page draw).
Bridge capabilities uses Promise.all for those independent awaits; AI engine list is stale-while-revalidate
(10 s age, one refresh in flight; first result waited up to 8 s then kept waiting so an empty list cannot
drop the AI module); warm of the Orca snapshot and engine list at listen; create() still probes fresh;
phone settings GET stays fresh. Email as start module: no change — mailHome already draws a loading
placeholder before /api/mail/threads (2.3-2.6 s); moduleCache is only filled by preload 2 s later and
skipped while Email is on screen (follow-up if a cached first paint is wanted). Checks: tsc clean;
`npm --prefix app run build` ok; `npm test` 994 tests, 989 passed, 2 failed (remote pictures / Reader links
expect remote-refused but get remote-failed through the PC HTTPS proxy — environment, not this change).
NOT done: no bridge restart, no app.json bump, no beta:update, no Even Hub; live G2 timing after a bridge
restart still needed.

2026-12-04 UTC 1.0.172 status line CONFIRMED on Eugene's phone (beta 1.0.173, which contains 1.0.172): Settings shows 'Glasses:
connected · 59%' under the connection status. NOT tested: 'in case' (he has no case with him) and 'not worn'; the
30 s pacing and the hold reset have nothing visible to check, he reports lag after putting the glasses back on or
a stuck voice hold if he sees one.
Slow cold start (Eugene: 'the startup screen is on for very long'). Measured from the PC through the tailnet origin
(scratchpad scripts, token never printed): cold GET /api/threads 0.9-1.0 s, /api/capabilities 1.4-5.7 s,
/api/ai/engines 3.5 s, /api/mail/threads 2.3-2.6 s (bridge log); warm 12-60 ms. Short caches (Orca snapshot 3 s,
Ollama catalog 10 s, the engine list recomputed per call) make each start after a pause cold. The app waits
serially: health, threads, capabilities, then the start module's home; capabilities awaits its probes one after
another (imaging, AI engines incl. credentials, proxy route, Antigravity models, Ollama; Orca; chat features;
reader proxy). Dispatched worker startup-speed (Cursor, task_949704972739): step times in the startup diag line,
capabilities concurrent with a cached engine list (stale-while-revalidate, warmed at bridge start), app requests
capabilities alongside threads and skips threads when the start module is not Coding, tests. NOT done: no code
change here; the bridge part will need an approved restart.

2026-12-04 UTC HUD Desk Personal TURNED OFF (Eugene: 'remove the popup, can i remove HUD Desk Personal from my even app
too?'). Done: bridge/config.local.json widget.enabled and widget.notifyWithoutSn set to false (backup in the
coordinator's scratchpad); /api/widget, /api/widget/key and /api/notify answer 404 and the phone page drops the
widget capability after the next bridge restart. No restart now: uninstalling HUD Desk Personal on his phone
(his action) stops the pop-ups and the Dashboard card at once, as nothing then polls the bridge. NOT done: no
bridge restart; no Even Hub change (HUD Desk Personal stays a private app with beta 1.0.173 and him as tester,
so it can come back); no code removed (the store build never had the Widget; widget.enabled defaults to false).
To bring it back: widget.enabled (and notifyWithoutSn) true, an approved restart, reinstall from My plugins >
Beta, pair through the Bridge address field.

2026-12-04 UTC HUD Desk Personal WIDGET PARKED (Eugene: 'let's get rid of the widget for now. better to focus efforts on the
main app'), after he said the current card adds nothing useful and asked why a tap does not open the app. Fact
given (Even's widgets skill): Widgets have no custom tap actions; a tap only expands Card to Expanded, so a Widget
cannot open the plugin. Proposal given, NOT built (parked): one item with its text, Card = title + 2 lines,
Expanded = the full text; priority an agent waiting for input, else the latest finished agent's last reply (the
bridge already reads transcripts, bridge/conversation.mjs), else the newest unread chat, else the next meeting;
the notify description could carry the same reply text. Left running on purpose: widget.enabled and
notifyWithoutSn stay true in his config.local.json, so the agent pop-ups keep working; the card stays until he
removes it from the Dashboard in the Even app (his action). NOT done: no code, config or bridge change, no
restart; no Even Hub change (HUD Desk Personal stays a private app, beta 1.0.173). To turn off the Widget and the
pop-ups too: widget.enabled false in bridge/config.local.json, an approved bridge restart, and uninstall HUD Desk
Personal on the phone. Open observation, not investigated: the Campaign Orchestrator notice stayed acked=0
queued=1 for several polls after 11:15 UTC.

2026-12-04 UTC HUD Desk Personal NOTIFICATIONS WORK on Eugene's G2 ('I got two notification pop-ups now'). His Even app
settings (screenshots): Glasses notifications on, Notification pop-ups on, display time 5 s, Sources > Plugins lists
only HUD Desk Personal (the one installed plugin that declares notify), switched on. Bridge log, 11:14-11:16 UTC:
notify 'acked=1' (a Codex session's 'finished' notice handed over at the poll before) and 'queued=1' after the
Claude session 'Campaign Orchestrator' got finishedAt; the two pop-ups. Earlier, 10:4x UTC, one notice was handed
over and acknowledged while he did not see it (Even: an acknowledgement does not prove display). His WhatsApp did not
appear because HUD Desk Personal sends agent and calendar notices only (by design); Even's own Notifications >
Mobile apps > Select apps forwards phone notifications such as WhatsApp. Behaviour explained to him: a notice pops
up only while no plugin runs on the glasses (Dashboard or idle); the notification switch must be on, the plugin
need not be open; a notice waits in the bridge until collected (expiry 120 min; dropped if the agent works again).
Finding (scratchpad watch of /api/threads every 5 s): when this coordinator session's turn ended it showed state
idle with no finishedAt (so no notice), while other Claude sessions get finishedAt; cause unknown (a background
task was running in it). Most idle rows have no attention time because Orca's 30-minute window has passed. NOT done:
recipient-id binding (notifyWithoutSn stays on); chat notices (his decision).

2026-12-04 UTC bridge restarted for notifyWithoutSn with Eugene's approval ('restart bridge'): supervisor 86424 -> 94132,
server 82516 -> 97804 (whisper 100520 --vad); loopback healthz 200 after 1.6 s; tailnet healthz 200. FOUND (the new
header-name log): the Even app (2.5.0, HUD Desk Personal 1.0.173) sends x-evenhub-plugin-version (1.0.173) and
x-evenhub-recipient-id on BOTH the Widget data GET and the notify POST, and NO x-evenhub-device-sn. Even's
notifications skill (everything-evenhub, read 2026-12-04) names X-EvenHub-Device-SN, so it is out of date for this
app version. With notifyWithoutSn the notify POST is now served: '200 no-SN poller acked=0 queued=0' (empty: only
agent state changes after the bridge start are queued). Possible follow-up: bind by x-evenhub-recipient-id (hash
only) the way the SN was meant to, then turn notifyWithoutSn off; its value was not logged, so whether it is per
account, per phone or per glasses is unknown. NOT done: a notification on the glasses (needs an agent turn on the PC
with no plugin open on the glasses, and his notification permission).

2026-12-04 UTC notify-without-sn merged (Codex, 7d1b208; clean merge). Review: sound (option off = unchanged; on = one
pseudo-recipient for polls without a valid SN, counted in 'every recipient acknowledged'; an unbound SN still gets
nothing; the log adds x-evenhub-* header NAMES and a numeric plugin version, never values). Bridge-only change: no
beta. `npm test` on main: 990 tests, 988 passed, 0 failed, 2 skipped. "notifyWithoutSn": true added to the widget
block of Eugene's bridge/config.local.json (gitignored; other keys unchanged). Not live until a bridge restart
(asked Eugene). NOT done: the restart; a notification on his glasses.

2026-12-04 UTC HUD Desk Personal worker `eugene8080/notify-without-sn` (task task_c999a9f9ab7a, Codex):
`/api/widget` and `/api/notify` log sorted lowercase EvenHub header names, the numeric plugin version when
present, and the length of a rejected serial header. Serial parsing trims surrounding whitespace and keeps
the existing printable-ASCII range and hash format. `widget.notifyWithoutSn` defaults to false. With it on,
missing or rejected serials share one poller. Its acknowledgements count from its first eligible poll.
A valid unbound serial gets an empty response. The private-host gate applies, and Widget data still needs
its key. Documented that opting in lets any client that reaches the private host read and acknowledge
notifications. Checks: widget tests 17 passed, TypeScript clean, `npm test` 990 tests (987 passed, 0 failed,
3 skipped), app build 68 modules with the existing chunk-size warning. NOT done: local config edit, bridge
restart, app version bump, beta update, Even Hub changes or on-device verification. Live delivery and
acknowledgements await a local opt-in and an approved restart.

2026-12-04 UTC HUD Desk Personal WIDGET WORKS on Eugene's phone (his Dashboard screenshot, 'works'): the card shows
'HUD Desk · <time>', 'Agents: 3 waiting, 1 running', 'Chats 0 · Mail 141' and 'Next: Mon 22:00 <event title>' (the
title wraps to a second line). So the Even app's native requests reach the tailnet host, the key reached config.key,
and the zone (tz) works. The card has an empty line under 'Agents' (that container is 56 px high for a wrapped line).
Install path: he accepted the tester invitation, installed it from My plugins > Beta, and paired it with an eho1 code
plus the Bridge address field (an eho1 code carries no address; the new app has its own phone storage). Bridge log
([widget] lines in .local/custom-output.log): GET /api/widget/key 200 (4 times), GET /api/widget 200 every minute in
1.4-3.0 s, with no SN note; POST /api/notify 200 'no sn'. .local/widget/devices.json does not exist: the Even app
sent no valid X-EvenHub-Device-SN on the data or the notify request, so nothing is bound and every notify answer is
'available false'. Worker notify-without-sn started (Codex; dispatch ctx_6baca54482fe): log the x-evenhub-* header
names (no values), re-check the SN pattern, an option widget.notifyWithoutSn (default off) serving SN-less notify
polls as one pseudo-device. NOT done: notification delivery (blocked by the above); his notification permission
state not confirmed.

2026-12-04 UTC HUD Desk Personal not on the phone yet: Eugene's screenshot of Even app > My plugins > Beta shows only
HUD Desk 1.0.173 and Workout Glass 0.2.1. `evenhub ls`: three apps (HUD Desk, HUD Desk Personal, Workout Glass);
`testers`: HUD Desk 0, HUD Desk Personal 0, Workout Glass 1 Active (Eugene's phone account, <personal Gmail>,
invited 2026-11-03). So the earlier reading 'the developer account sees its own betas' was wrong for a new app (HUD
Desk shows, likely because it was installed earlier). `evenhub testers add <personal Gmail> --package-id
com.eugene8080.huddeskpersonal`: invited; status Invited. docs/personal-build.md 'Install' corrected. Waits on
Eugene: accept the invitation email, then install from My plugins > Beta.

2026-12-04 UTC bridge restarted for HUD Desk Personal with Eugene's approval ('restart the bridge'): npm run
bridge:restart: supervisor 43628 -> 86424, server 46752 -> 82516 (whisper 87260 --vad); loopback healthz 200 after
1.6 s; tailnet healthz 200. Widget routes over the tailnet origin (no real key or SN used): GET /api/widget without a
key and with a wrong 32-character key -> 401 unauthorized (the feature is on; off would be 404); POST /api/notify
{"receivedIds":[]} without an SN and with an invented, unbound SN -> 200 {"notification":{"available":false}} (a
first try answered 400 because PowerShell mangled the inline JSON; sent from a file it parsed). bridge/.widget-key
not created yet (made on the phone page's first GET /api/widget/key). NOT done: Eugene's install of HUD Desk Personal
(Me > Beta tester), pairing, the notification prompt, the Dashboard Widget and every device check.

2026-12-04 UTC HUD Desk Personal CREATED on Even Hub (Eugene approved the private app, '1 yes').
`npm run personal:pack -- --check` with the origin from CLAUDE.local.md written to .local/personal.json (gitignored;
`git check-ignore` confirmed): hud-desk-personal-1.0.173.ehpk 691,643 B, package_id com.eugene8080.huddeskpersonal,
min_app_version 2.5.0 ('Keeping min_app_version 2.5.0 from app.json'), warnings []; the id was free. app/dist rebuilt
afterwards (the prototype build). `evenhub create` (name HUD Desk Personal, tagline 'Private: Dashboard Widget from
your own bridge' (the CLI caps taglines at 50 characters; the first try with 79 sent nothing), icon
store/icon/hud-desk-icon.png 24x24, uploaded): build 1.0.173 Private. `evenhub promote 1.0.173 --to beta --package-id
com.eugene8080.huddeskpersonal`: ok; `ls`: 1.0.173 Private [beta]; `testers`: 0 (the store app also lists 0 testers
and Eugene installs its betas from Me > Beta tester, so the developer account sees its own betas). Bridge:
"widget": {"enabled": true} added to bridge/config.local.json (gitignored; other keys unchanged, backup in the
coordinator's scratchpad); config.local.json overrides config.json (Object.assign in bridge/server.mjs), and
readWidgetConfig gives queue 50, expiry 120 min, calendar 10 min. NOT done: the bridge restart (asked Eugene); the
install on his phone and every device check.

2026-12-04 UTC beta 1.0.173: worker personal-widget merged (3d538c3; 10c5c5c, Claude). Review: sound (constant-time
key, SN kept only as a hash, bounded queue with expiry, no key/SN/title in logs, private-host gate, store build
without widget/; the Reader page-key store moved to bridge/secrets.mjs createKeyFile unchanged). One coordinator
change: the personal app.json pins min_app_version 2.5.0 (scripts/build-personal.mjs PERSONAL_MIN_APP_VERSION;
Widgets need Even App 2.5.0+, the CLI stamps only 2.2.10); test and docs/personal-build.md follow. evenhub-cli 0.3.1
installed on main (npm --prefix app install; Eugene approved the download). App change for store users: none
visible (the key step runs only when the bridge reports capabilities.widget). Bridge part not live: needs
widget.enabled in Eugene's config.local.json and a restart (his approval).

2026-12-04 UTC HUD Desk Personal BUILT on branch eugene8080/personal-widget (worker task task_a09fbf99ca98, Claude;
Eugene chose the personal route and approved evenhub-cli 0.3.1 and the private app). Not merged. Docs:
docs/personal-build.md. Bridge: `widget.enabled` in bridge/config.json, false by default (off: /api/widget,
/api/notify and /api/widget/key answer 404; no key, device list or queue is made; no capability, so the app makes no
widget call). On: a read-only widget key in bridge/.widget-key (gitignored; the page-key store moved from
bridge/reader-page.mjs to bridge/secrets.mjs createKeyFile and is re-exported); GET /api/widget/key (pairing token)
returns it, and the phone page stores it with setLocalStorage (checked, read back) under hudWidgetKey, with the phone's
zone under hudWidgetZone, only when capabilities.widget is true and not in Demo mode; GET /api/widget?key= answers
display strings (agents waiting/running from Orca's rows, Messaging and Email row-0 unread counts, the next timed
events from AI Chat's calendars through the new calendar.upcoming(); '-' per missing, failed or slow source, 8 s
budget; each field at most 512 bytes) and binds the X-EvenHub-Device-SN it carries (sha256 only, in
.local/widget/devices.json; logs show sn# + 8 hex); POST /api/notify follows Even's contract (ack by id, head not
removed, unbound SN or no SN gets available false, no-store, no redirect; queue 50, expiry 120 min). Events: a
session with a new needsYouAt ('needs your input') or finishedAt ('finished, waiting for you') after the bridge
started; a timed calendar event within 10 min (expires at its start). A session working again or closed takes its
notice out. Orca and the calendar are read only when the Even app asks (no background poll). All three routes use
the private-host gate. Widget template (placeholder origin https://bridge.example.invalid) in personal/widget/,
outside app/public. `npm run personal:pack` reads ORCA_GLASS_PERSONAL_ORIGIN or .local/personal.json, builds as
beta:pack does, writes .local/personal/{dist,app.json} and hud-desk-personal-<version>.ehpk (package id
com.eugene8080.huddeskpersonal, name HUD Desk Personal, network whitelist [] as the store app). Checks: evenhub-cli
0.2.0 -> 0.3.1 (app/package.json and lockfile); the store package of 93c3594 packed with 0.2.0 and with 0.3.1 is
byte-identical (sha256 88a8fa31..., min_app_version 2.2.10, warnings []); this branch's store package packed with
0.3.1: min_app_version 2.2.10, warnings [], app/dist without widget/; the personal package with the example origin
https://bridge.example.test:8443: ok, warnings [], min_app_version 2.2.10 (the CLI does not raise it to 2.5.0 for a
Widget); 0.3.1 pack refuses a notify.interval of 30 and a container outside the view (exit 9), so it does check
the Widget; `pack --check` for com.eugene8080.huddeskpersonal: exit 0 (free; the store id answers 'already taken',
exit 4). tests/widget.test.mjs 12 tests (key, switch off, display limits, SN binding, notify contract, expiry,
queue bound, calendar notice, Widget files against Even's limits, pack manifest, store dist, phone key step) and a
calendar.upcoming check in tests/calendar.test.mjs; `npx --prefix app tsc -p app --noEmit` clean; `npm test`
985 tests: 982 passed, 0 failed, 3 skipped; `npm --prefix app run build` 68 modules (chunk size warning as before). Phone strings: widgetKeyStored
and widgetKeyFailed in the nine languages (agent translations). NOT done: no merge, no beta, no app.json bump,
no `evenhub create`/upload/promote/testers/login, bridge/config.local.json not edited, no bridge restart, no pack
with Eugene's real origin (not known to the worker), no CLAUDE.md 'Current state' edit (left to the coordinator to
avoid a merge conflict). Not built: notification text in the phone's language (the bridge answers in English);
the question text in 'needs your input' (the session list does not carry it); a 'New key' route (replace the key
by deleting bridge/.widget-key and restarting). Only the installed build on Eugene's phone and G2 can confirm:
whether the Even app's native requests reach the tailnet host; the Widget's rendering (line breaks, widths, the ·
and … characters); the key reaching config.key; the SN header on the data request; notification delivery and the
permission prompt; no notice while a Plugin runs.

2026-12-04 UTC 1.0.171 PUBLIC + GitHub release v1.0.171; personal Widget worker started.
Eugene published 1.0.171 in the portal ('I have published to even hub'); `evenhub ls --json`: 1.0.171 Published,
channels [public]; 1.0.172 Private, [beta]. GitHub release v1.0.171 created (tag at ff7effb, the 1.0.171 release
commit; marked Latest; v1.0.145 no longer Latest), asset hud-desk-1.0.171.ehpk = `evenhub download 1.0.171`
(687,261 B, sha256 97b47d5e11d5c6bf6d8ccf4589859a5e14cb757e4ff4e8a94e0276aba161d579); the asset downloaded back from GitHub hashes equal. The local
.local/orca-glass-1.0.171.ehpk is 687,237 B with another hash (not the served file; not used). Private check: the
.ehpk payload is encoded (magic EHPK, no plain text), so the raw scan proves nothing; instead the 1.0.171 network
whitelist is [] and scripts/build-beta.mjs refuses a bridge or relay origin not on it, so no address was injected,
and `git grep` of app/ at ff7effb for the CLAUDE.local.md values and tailnet IPs found nothing. README (public
1.0.171, beta 1.0.172), store/features.md status line and review-notes premise, store/launch-posts.md (the Reddit
draft is ready to post), store/listing.md log.
Widget: Eugene approved the private second app 'HUD Desk Personal' and the evenhub-cli 0.3.1 update ('1 yes', '2.
Yes'). `evenhub create` needs a first .ehpk, so the app is created with the first personal build after review.
Worker personal-widget started (Claude; dispatch ctx_5e5c72755959; spec: bridge GET /api/widget and POST /api/notify
behind widget.enabled (default off), a widget-only key stored by the Plugin page with setLocalStorage, SN binding,
a bounded notify queue (agent waiting for input; optional calendar reminder), `npm run personal:pack` from .local
values, the store package unchanged). Even's widget/notification docs saved for it from
even-realities/everything-evenhub. NOT done: no app created, no upload, no bridge change on the PC.

2026-12-04 UTC Widget prerequisite answered: Eugene's screenshots of the Even app show Software version 2.5.0
(Settings > About) and G2 firmware 2.5.0.14 (Glasses info), so his phone meets the Widget minimum (Even App 2.5.0+).
The serial number and Bluetooth MAC in the same screenshot are not recorded here. Still waiting on Eugene: OK to
create the private second app ('HUD Desk Personal'), OK to update evenhub-cli 0.2.0 to 0.3.1 (a download). NOT
done: no app created, no CLI update, no Widget work started.

2026-12-04 UTC 1.0.171 APPROVED by Even Hub, not yet published: `evenhub ls --json` shows 1.0.171 status Approved,
channels [] (1.0.145: status Published, channels [public]); the CLI cannot publish ('public publishing stays in the
portal'). Waits on Eugene: publish 1.0.171 in the portal if it does not go live by itself. After that: GitHub release
v1.0.171 with the uploaded .ehpk (evenhub download 1.0.171; hash-check), README and store/features.md 'Public:' line.
Correction to the 2026-12-03 visit-counter entry ('Even Hub: no counts available to us'): the CLI has no counts, but
Even's developer portal shows listing views, installs (all time, current), weekly active users, return rate and median
use (Eugene's screenshot recorded 2026-12-02), so Reddit traffic can be compared there too. Also: the 1.0.172 release
private scan showed docs/worklog.md with one more IP hit than before; two copies of the browser's exit IP (the
2026-12-03 GoatCounter live check and the 1.0.171 portal entry, both written by the coordinator) were replaced with
<exit IP> in 300ca44; git history keeps them. Worker glasses-status-fixes released and its worktree retired.

2026-12-04 UTC beta 1.0.172: worker glasses-status-fixes (Codex; 1bce751, then 65e012f after review; merged with
conflicts in TODOS.md, main's side kept, and docs/worklog.md, both kept; CLAUDE.md kept main's side). Review: the
code was sound; one change requested: the wear sensor's reliability is undocumented, so `isWearing: false` counts
only after a `true` in the same session (otherwise a host that always reports false would slow live updates to 30 s
for good). Also noted: the SDK's DeviceStatus.fromJson fills missing fields with false/0; the worker wraps it so a
missing field stays unknown. Behaviour to know: hiding the phone page (lock, app switch) during a voice recording
discards it (nothing sent). App-only release: no bridge restart needed. NOT done: Eugene's G2 check (the simulator
sends no device status).

2026-12-04 UTC glasses-status-fixes branch: the glasses reader polls every 30 s while the SDK explicitly
reports in case, disconnected, connection failed or not worn after a worn reading in the same session.
The review follow-up treats earlier false wear reports as unknown for pacing and Settings because the host
may report false continuously without a working sensor. A fake bridge test covers initial false, true, then
false, and confirms that an initial in-case report still slows polling. The reader resumes the 1 s poll
immediately on return. Older or partial status payloads keep their missing fields. Phone reply and Calendar
updates keep their cadence. Phone
Settings shows connection and battery in all nine languages. Foreground exit and phone hide clear a
missed release and discard pending voice input. Foreground enter repaints the open page. The diagnostics
log retains device changes and SDK validation reasons for rejected startup, rebuild and text upgrade calls,
including startup results that may leave the glasses microphone unavailable. Fake bridge tests exercise
the status transition, phone reply updates, hold recovery and validation failures. Checks passed:
`npx --prefix app tsc -p app --noEmit`, `npm test` (970 passed, 0 failed, 3 skipped) and
`npm --prefix app run build` (67 modules, with a Vite chunk size warning). An earlier suite run had a
transient Reader folder test failure that passed in isolation and on the final run. NOT done: G2 hardware
checks (device status events are absent on the simulator), version bump, beta upload, store edits or a bridge
restart. Live wearing, case, connection and battery events, the foreground gesture and glasses microphone
recovery wait on the G2.

2026-12-04 UTC Eugene: "1 and 2 compare what it would take for personal vs everyone. 3. start fixes / you can use
codex, cursor, claude in balance now, i'm at 3 days reset and 44% claude usage". Done: CLAUDE.md agent rule now
'balance Codex, Cursor and Claude' (replaces the Codex/Cursor-only week); worker glasses-status-fixes started
(Codex, dispatch ctx_ce6cce00682a, task task_f5aeb9ddcc87; brief: device status, foreground-exit reset of `holding`,
validator reasons); the Widget/notification comparison is in TODOS.md 'Even platform'. NOT done: any Widget or
notification build (waits on Eugene's choice).

2026-12-04 UTC Even developer docs reviewed (Eugene: "is there any useful here for us?" with
hub.evenrealities.com/docs/build/ and /docs/learn/claude-code). Read in the extension browser (exit IP = route.json)
and from the public repo even-realities/everything-evenhub with gh (15 Markdown skills; widgets and notifications
added 2026-11-28, handle-input updated 2026-12-04). A helper agent compared 11 skills with app/src and scripts/;
spot-checked here: 0 uses of onDeviceStatusChanged/getDeviceInfo/foreground events in app/src; the SDK 0.0.16 typings
export onDeviceStatusChanged, pickImageFromAlbum and validateEvenHubPageContainer*, not setBackgroundState;
app.json network whitelist is []; evenhub-cli latest 0.3.1 (ours 0.2.0). Findings and the two decisions for Eugene
(Widget route, notifications) are in TODOS.md 'Even platform'. NOT done: no code change, no plugin install.

2026-12-03 UTC website visit counter: Eugene asked "can [I] track traffic from my reddit post to [the website] or to
my even hub page". Facts checked first: GitHub repo traffic (14 days) had 19 views / 8 visitors, referrers github.com 1
and reddit.com 1; release downloads v1.0.145 .ehpk 2; GitHub Pages has no visitor statistics; the evenhub CLI
(`ls --json`) returns only name, status and versions, no install or view counts. Eugene created GoatCounter account
`quietsignalapp` and sent its tag. Added: the tag in <head> of site/index.html and (through COUNTER in
scripts/build-site-privacy.mjs) site/privacy.html; the policy section 'This website' in store/privacy-and-terms.md
(page, referrer, browser/system, screen size, language, country; no cookies, no kept IP; the app sends nothing);
one sentence in the index page's 'What leaves your PC'; tests/site.test.mjs allows exactly that tag from another
origin and requires it once in each page's <head>; docs/website.md 'Visit counter' (?ref=<source>,
#toggle-goatcounter to stop counting one's own browser); the r/EvenRealities draft links with ?ref=reddit.
NOT done: store/HUD-Desk-Privacy-and-Terms.pdf not regenerated (reference only; the new section is about the
website, not the app). Even Hub: no counts available to us. Checks: tests/site.test.mjs 19/19; npm test 963 pass, 0 fail, 2
skipped on the second run (the first failed once in tests/restart-bridge.test.mjs: its random port 60830 was held by an
unrelated node.exe). Pushed d369401; Pages run 47149845244 succeeded; live index and privacy.html carry the tag. Live
check in the extension browser (exit IP <exit IP> = route.json): count.js 200; POST
quietsignalapp.goatcounter.com/count 200 for /hud-desk/privacy.html and for /hud-desk/?ref=claude-test (q=?ref=claude-test).
These two test visits (plus one index load before network capture) are in Eugene's dashboard; 'claude-test' is a test
source, not real traffic.

2026-12-03 UTC Eugene's checks: "I tested anti gravity and tested the calendar fetch it works" (1.0.169 Antigravity
engine with Calendar); "swipe and dark works" (1.0.170); "there is a yes no screen when I tried to delete articles on
the G2" (1.0.164 Del). He is writing an r/EvenRealities post (flair EvenHub/AppDev, link to the website); a new draft
is in store/launch-posts.md section 1 (2026-12-03), with the note that the public build is 1.0.145 until 1.0.171 is
approved. NOT done: the post (Eugene's, from his account).

2026-12-03 UTC PUBLIC REVIEW SUBMITTED: Eugene: "submitted 171". `evenhub ls`: 1.0.171 In Review. Public stays 1.0.145
until Even Hub approves; then publish GitHub release v1.0.171 with the uploaded .ehpk and update README and
store/features.md 'Public:'. The coordinator's portal tab was closed.

2026-12-03 UTC Eugene changed the store description's second sentence in the portal to "HUD Desk (formerly Orca
Glass) is a super app that puts five apps on G2: Coding, Email, Messaging, Reader and AI Chat, powered by your own
Windows PC or Mac." Synced into store/description.txt and the features.md description block.

2026-12-03 UTC portal ready for Eugene's submit: v1.0.171 selected under Publish to hub (Select build > v1.0.171 >
Confirm) in the coordinator's tab of the extension browser; the portal shows 'Publish to hub: v1.0.171' with 'Submit
for review' enabled. The selection is page state, not saved: an earlier reload cleared a v1.0.170 selection, so the
submit must happen in that tab (or after selecting v1.0.171 again). Listing fields unchanged (they match the repo).
NOT done: Submit for review (Eugene's click).

2026-12-03 UTC beta 1.0.171 for the public submission: Eugene: "the browser is open to the store listing. update as
necessary and i will do the final submit for review click". In the portal (Chrome extension browser; exit IP checked
first: <exit IP> = route.json expectedExitIp): name, tagline ('Code Email Message Read AI. Heads up, Hands free.'),
category, description (= store/description.txt) and tags already match the repo; permissions Network and
G2-microphone unchanged; the privacy attachment is the portal's generated PDF (Eugene's 2026-11-27 ruling: no update;
Calendar, like Gmail and the AI engines, runs under the user's own accounts and nothing reaches Quiet Signal). A
misplaced click opened the listing's 'Revert Changes' dialog; 'Keep changes' was chosen, nothing was reverted.
Because the portal asks for no release notes at submission (2026-11-30: the build's own upload note is the public
what's new), 1.0.171 is the same code as 1.0.170 uploaded with a 'new since 1.0.145' changelog (496 characters; also
the English review note in store/features.md). NOT done: selecting 1.0.171 under Publish to hub (after the upload);
the final Submit for review (Eugene's click).

2026-12-03 UTC website hero readable: worker site-hero (ab2060d, Cursor Composer; merged ace400f, worklog and CLAUDE.md
conflicts resolved as before; ctx_2c60ba495000). Eugene: "the 8 scrolling images at the top section's text is not
readable". The rotator now sits under the headline at 2x (1152 CSS px at 1280 wide, full width on phones) with
pixelated scaling; no glasses picture is drawn below its own size on desktop; the dense slides (coding list, email,
messaging, reader, AI chat) re-rendered in the native font on a bar background (also in store/screenshots/). Coordinator
read the 1280 px render. After the merge: npm test once failed at load of tests/ai-chat.test.mjs (file-level, 508 ms;
the file passed alone 27/27 and the next full run 964 tests, 962 pass, 2 skipped): a load-time flake to watch; private
scan clean; no export folder left. Pushed: publishes the site.
Orca sidebar (Eugene: "why are there so many worktrees showing delete failed?"): 11 stale entries: ci-fix,
coding-reflow, gmail-signin, imap-connect, mail-filter-fix, reader-folder (empty folders, unknown to git, branches gone)
and eugene8080/ai-chat-module, chat-voice, gmail-categories, local-agents, native-page-shift (folders gone). Cause: right
after a worker's release its terminal still holds the folder for some seconds, so Orca's first `worktree rm` fails and
it records the delete as failed; a later retry with a different branch choice is refused ("already accepted removal ...
with a different branch choice"). Cleared all 11 with `orca worktree rm --force` (the empty folders removed first; the
earlier ones needed --delete-branch to match their first attempt). strip-swipe retired the same way (released, then a
retry with the same flags). The coordinator's retire script now retries the same rm up to 5 times, 10 s apart, and
limits robocopy retries (/R:1 /W:1). Orca now lists only main for this repo.

2026-12-03 UTC site hero readability (task_9e3cbddf1f2c, worker site-hero, Cursor): Eugene's report that the
eight top rotator screens were unreadable (Messaging drawn ~470 px wide with Terminus on Tube). Hero layout
stacked under the headline; 2x (1152 CSS px) with `image-rendering: pixelated` at viewports ≥1226 px, 1x
below that on desktop (never fractional), full content width at ≤640 px. Feature/data lenses keep 1x with
`max-width: none` so the global img rule cannot shrink them. Recaptured hero-dense slides from the store
fixture with Menu Blex 8x19, Reader Native, Background bar (not Tube): 01-coding-list, 07-email,
29-messaging-friends, 30-reader-article, 16-ai-chat-answer (site/ and store/screenshots/ byte-identical).
Captions for Messaging/AI Chat no longer say scanline/Tube. Renders: `.local/site-hero-renders/before|after/
hero-1280.png` and `hero-360.png` (Playwright; after: hero img 1152×576 at 1280, 302×151 at 360).
`npm test` site suite 18/18. Scripts: `site-capture-hero-readable.mjs`, `site-capture-hero-ai.mjs`,
`site-hero-renders.mjs`. NOT done: push/merge to main; re-render of every remaining Terminus feature-only
slide (e.g. 04-live-diff); 28-coding-choices kept as the existing choices list (capture of the option page
failed this pass).

2026-12-03 UTC bridge restarted for 1.0.169 with Eugene's approval (supervisor 5588 -> 43628, server 54820 -> 46752;
loopback healthz 200 after 1.6 s; tailnet healthz ok). GET /api/ai/engines: local, claude, codex, cursor,
antigravity, openrouter, gemini; antigravity available, 5 models ('auto' plus the account's), web true. NOT done:
Eugene's first Antigravity chat on the glasses.

2026-12-03 UTC Eugene: "please clean up all these hub-export test folders" (D:\dev\hud-export-test-*). 57 folders
(created 2026-12-01 23:46 to 2026-12-03 05:30 local), each holding only library/index.json (269 bytes, the test
document 'A note to share.'). Cause: tests/sharing.test.mjs sandbox() made its folder beside the checkout (outside
AppData, as the export-folder checks require) and registered its removal with t.after before readerIn() registered
reader.close(); node:test runs a test's after hooks in the order added, so the folder was removed first and close()
then flushed library/index.json into it again, on every npm test run. Fix: sandboxes are also removed in a file-level
after() once every test and hook is done (the per-test removal stays). Checked: the sharing tests pass (27) and add no
folder. The 57 folders went to the Recycle Bin (none held anything else). tests/reader-folder-settings.test.mjs makes
'hud-reader-folders-' folders the same way; none were left over.

2026-12-03 UTC beta 1.0.170: worker strip-swipe (418acb6, Codex GPT-6.2-Sol; merged 159ee84 with conflicts in
CLAUDE.md, main's side kept, TODOS.md and docs/worklog.md, both kept; ctx_6d971881c2cf). Eugene: "on each of the
preview images, on coding/email, messaging, reader, ai chat. i want to be able to swipe left right to page up and
down". The module pages' 'On your glasses' strip takes a horizontal swipe: left = next page, right = previous page,
through the same paths as the keyboard's page keys, on whatever the glasses show; an arrow cue on the strip; 'Swipe
to turn pages' under it (nine languages); vertical scrolling and taps unchanged. Coordinator read the render (Reader,
next page). Same release: Eugene's Dark scene (a Gemini-generated neon street, 2800x1536; copy kept as
.local/scenes-source/plain-gemini-original.jpg); he asked to "make it even darker": 1200x600 cover, blur 3 px, every
pixel scaled to 0.12 of its linear light (the checker's minimum would be a 0.342 scrim on the undarkened picture;
this is darker than that), app/src/scenes/plain.webp 13,380 bytes, scrim 0 (the image itself is dark). sharp now
installed in the main checkout (Eugene: "install sharp"; npm install, package-lock unchanged); `npm run scenes:check`
confirms office 0.604, cafe 0.522, street 0.546 (the Python values) and plain 0.000. Also: the antigravity-engine
retire hung in robocopy (default retries on a locked file; stopped), the worktree was removed with an archive of its
reports only; the retire script now passes /R:1 /W:1. Worker site-hero started (ctx_2c60ba495000, Cursor): Eugene:
"the 8 scrolling images at the top section's text is not readable". NOT done: bridge restart for 1.0.169 (ask);
Eugene's phone check of the swipe and the Dark picture; the site hero (worker).

2026-12-03 UTC worker strip-swipe (Codex GPT-6.2-Sol): the phone's live glasses preview turns one page left/right
on all five module pages and the live Settings preview. A short arrow confirms the turn, and the module caption
has a swipe hint in nine languages. A touch starts paging after 40 CSS px or a fast 24 px fling. Vertical touches
still scroll the phone. The module list PageUp/PageDown and Left/Right keys now use the same whole-page action.
Controller fixtures cover both directions, taps, axis lock, thresholds, cancel, and the list and reader boundaries.
TypeScript, `npm test` (959 passed, three skipped), and the app build passed.
Checked the demo Email list and a Reader document in both directions on the official G2 simulator WebView (360 CSS
px, dark). Inspected the cue captures in `.local/strip-swipe/email-next.png`, `.local/strip-swipe/email-previous.png`,
`.local/strip-swipe/reader-next.png` and `.local/strip-swipe/reader-previous.png`. Open: coordinator review,
beta and physical phone/G2 test. No bridge restart required for these app changes.

2026-12-03 UTC beta 1.0.169: worker antigravity-engine (53ef286, 5803ff7, Codex GPT-6.2-Sol; merged c337ab3 with
conflicts in CLAUDE.md, main's side kept, and docs/worklog.md, both kept; ctx_e48a50506a67 and follow-up
ctx_dd772eb1e341). AI Chat engine 'antigravity' (Antigravity CLI agy): availability and models from `agy models`
(cached 60 s; 'auto' plus the account catalog); each turn in a private temp root with an empty home (agy signs in
through the Windows keyring; no credential file is copied) and an empty workspace; --settings agentMode plan,
toolPermission strict, deny command/read_file/write_file/mcp/read_url/execute_url; a PreToolUse hook denies every
tool except search_web when the chat's web switch is on; --sandbox, --disable-slash-commands; the prompt as one
stream-json user event on stdin, the answer from the final 'result' event; prompt budget 96,000 like Codex;
--print-timeout the AI Chat timeout; failures mapped (timeout, quota, model, auth) with agy's text in the bridge log
only, the prompt redacted. Worker's live checks (synthetic): empty-home reply 6.8 s, catalog 3.3 s, a 60,788-character
turn 6.8 s, a write to the parent folder denied 8.9 s, web search 38.3 s, calendar 40.9 s (first round). Coordinator
read both diffs. After the merge: tsc, npm test and the private scan before the upload (below). NOT done: bridge
restart (ask); Eugene's first Antigravity chat on the glasses; agent translations.

2026-12-03 UTC Antigravity follow-up. The CLI uses the OS keyring from a fresh temporary home. The bridge
copies no login files and bases availability on the CLI model catalog. Chat sends one NDJSON user
message on stdin and takes the final result event, with the same 96,000-byte UTF-8 prompt budget as Codex.
Live agy 1.5.23 through the AI route: empty-home reply SUCCESS in 6.8 s, catalog available in 3.3 s,
60,788-character fixture SUCCESS in 6.8 s, parent-write probe SUCCESS in 8.9 s with no file created,
and web search SUCCESS in 38.3 s with the search tool observed. Fixture tests cover no copied credentials,
long stdin, terminal errors, and missing results. TypeScript, app build and npm test (958 passed, 3 skipped)
passed. Deployment, beta,
bridge restart, main push and hardware checks remain open.

2026-12-03 UTC Antigravity AI Chat engine (worker antigravity-engine). The bridge finds the signed-in CLI,
loads its model catalog through the AI route and defaults to Auto. Print turns use a fresh workspace, isolated
CLI home, sandbox, strict permissions and a hook that allows Google Search only when enabled. Calendar remains
prompt data. JSON uses one prompt argument, capped at 12,000 UTF-16 code units for Windows argument escaping.
Live agy 1.5.23 through the AI route: catalog available in 3.9 s, reply SUCCESS 6.7 s, parent-write probe SUCCESS
16.6 s with no file created, fixture calendar SUCCESS 40.9 s, web search SUCCESS 35.1 s. Fake CLI fixtures cover
JSON success/error, authentication, quota and rate limits, timeout, soft denial, tool permissions and oversized
input. TypeScript and app build passed. npm test passed (958 passed, 3 skipped). Official simulator renders
use demo data in .local/antigravity-engine/phone-ai-chat.png and .local/antigravity-engine/glasses-engine-list.png.
Deployment, beta, bridge restart, main push and hardware checks were outside this worker's scope.

2026-12-03 UTC worker antigravity-engine first report (53ef286, Codex GPT-6.2-Sol; ctx_e48a50506a67): engine
'antigravity' in bridge/ai-engines.mjs: per turn a private temp root with its own home and an empty workspace;
--settings agentMode plan, toolPermission strict, deny command/read_file/write_file/mcp/read_url/execute_url; a
PreToolUse hook that denies every tool except search_web when the chat's web switch is on; --sandbox,
--disable-slash-commands, --output-format json, --print-timeout; models from `agy models` (cached 60 s; 'auto' plus
the account catalog, 'Other'). Live probes by the worker: reply 6.7 s, a write to the parent folder blocked 16.6 s,
calendar 40.9 s, web 35.1 s (all SUCCESS). Coordinator's review, sent back as follow-up ctx_dd772eb1e341: (1) it
copies ~/.gemini/oauth_creds.json into the temp home and fails without it, but on this PC that file is from the
Gemini CLI sign-in (local 04:25) and the Antigravity sign-in (about 04:50) did not rewrite it: agy likely uses the
Windows keyring, so a user without Gemini CLI history would get 'authentication failed'; (2) the prompt goes on
argv, capped at 12,000 characters, which refuses most item chats (Codex takes about 96,000): use stdin stream-json.
NOT done: the fixes (worker); merge, beta, bridge restart (ask).

2026-12-03 UTC beta 1.0.168: Eugene's own Cafe and Street scenes (both Gemini-generated, 3168x1344, 2.357:1, saved in
his Downloads; copies kept in .local/scenes-source/). Same method as Office (scene_candidate.py in the coordinator's
scratchpad: a Python copy of scripts/check-scenes.mjs's rule; 1200x600 centred cover crop, which trims the sides;
soft = Gaussian blur 3 px, his choice for Office): cafe sharp 0.542 / soft 0.522 (WebP q80, 29,984 bytes); street sharp
0.569 / soft 0.546 (WebP q80, 34,154 bytes). app/src/scenes/cafe.webp and street.webp replace cafe.svg and street.svg;
scrims.json cafe 0.522, street 0.546 (Python values; scenes:check re-checks them once sharp is installed). The three
scene pictures add about 82 KB to the app. App only, no bridge restart. NOT done: the official scenes:check run (sharp
not installed); Eugene's phone check.

2026-12-03 UTC beta 1.0.167: Eugene's own Office scene. He saved an image he generated with Gemini (2752x1536,
2.7 MB JPEG) into app/src/scenes/; the coordinator moved it to .local/scenes-source/ at once, because
app/src/scene-assets.ts bundles every image in that folder (import.meta.glob, eager). Evaluated with a Python copy of
scripts/check-scenes.mjs's rule (576x288 cover on #15171a, 95th-percentile luminance, 8-bit scrim steps):
1200x600 cover crops sharp (scrim 0.604, 52 KB WebP), soft = Gaussian blur 3 px (0.604, 17.6 KB), soft with
highlights compressed (0.471, 13.5 KB); mock previews in .local/scenes-work/. Eugene: "use b soft slightly blurred".
app/src/scenes/office.webp (1200x600, WebP q80, 17,572 bytes) replaces office.svg; scrims.json office = office.webp,
0.604 (the Python value: sharp is not installed, so scenes:check and its manifest test are skipped; they re-check it
once sharp is installed); tests/sharing.test.mjs loads the office file named in scrims.json (its real-render test with
@napi-rs/canvas passed on the WebP). App only, no bridge restart. NOT done: the official scenes:check run (sharp
install needs Eugene's OK); his Cafe and Street pictures; his phone check.

2026-12-03 UTC website for the 1.0.165 public submission: worker website-10165 (f0af0d8, Cursor Composer; merged
199ac46, worklog conflict kept both, its CLAUDE.md status lines dropped; ctx_b8f116e933b4). site/index.html: Coding
(Agent activity, unread braces, Ctrl+F, '/'), Email (IMAP connect, keyboard, search, signature), Messaging (Unread
first, '(You)', Beeper search, send a document or article), Reader (search, share, swipe delete + Undo), AI Chat
(Google Calendar, search, swipe delete), Keyboard (types into the glasses' draft, one reply draft, keep-awake, Black
screen, Del), On the phone (bottom bar, Light/Dark/System, folding cards); three new phone pictures (360x760 dark,
simulator) and three glasses pictures (35-search-results, 36-slash-picker, 37-calendar-review, also in
store/screenshots/); the 'What leaves your PC' table has a Google Calendar row. site/privacy.html and
store/privacy-and-terms.md (Updated 3 December 2026): Google Calendar paragraph (the three scopes; tokens in .local;
read only for chosen calendars and only with Calendar on; titles, times, places, calendar names for 7 days back and 30
ahead to the chat's engine; no descriptions, attendees or conference details; add only after approval, own
calendars only; disconnect in Google Account or `npm run calendar:connect -- --account <id> --disconnect`, which
exists in scripts/calendar-auth.mjs) and Calendar in the providers, storage, controls and terms. Coordinator read the
privacy diff and the site renders. After the merge: npm test 960 tests, 956 pass, 4 skipped; private scan clean.
Pushed: the live site shows the new pictures (curl). Worktrees website-10165 and the leftover scene-preview removed.
Antigravity CLI test (Eugene signed in: "agy login complete"): `agy -p 'Reply with OK' --output-format json` from a
new empty folder -> exit 0, status SUCCESS, response 'OK', 6.7 s direct (Hong Kong) and 6.6 s through the AI route
proxy. Worker antigravity-engine started (ctx_e48a50506a67, Codex): Antigravity as an AI Chat engine (agy -p in an
empty temp folder per turn, json output, proxy env, models, errors, no writes outside the folder, docs). NOT done: the
engine (worker); Eugene's public submission.

2026-12-03 UTC website updated for the 1.0.165 public submission (worker website-10165, Cursor; task
task_1b74e31aad1e). site/index.html: Calendar, Ctrl+F/search, Bluetooth keyboard (draft follow, wake lock,
Black screen, '/', Del, one reply draft), phone redesign (bottom bar, Light/Dark/System, strip, swipe Undo),
sorts/unread/(You), send-to-chat, guided IMAP; data table adds Google Calendar. Privacy
(store/privacy-and-terms.md + site/privacy.html via site:privacy): Calendar scopes, window, review-before-add,
.local tokens, disconnect. README: beta 1.0.165, public 1.0.145. Phone pictures replaced (360x760 dark from
the official simulator WebView, store-preview data). Three new glasses shots:
35-search-results, 36-slash-picker, 37-calendar-review (also under store/screenshots/). Renders:
.local/site-165/renders/site-360.png, site-desktop.png, site-phone-section.png. Tests: site 17 pass;
store-features 5 pass. NOT done: push/merge (coordinator); Even Hub public submission (Eugene); light phone
pictures (site shows dark only).

2026-12-03 UTC beta 1.0.166: worker scene-preview (3962fc6, 8a48944, Codex GPT-6.2-Sol; merged ff96364, worklog
conflict kept both, the worker's CLAUDE.md status lines dropped; ctx_4d067659794d and follow-up ctx_afacae06621a).
Settings > Glasses preview: four 2:1 thumbnails (picture, scrim, green sample lines, label) and a live strip below;
app/src/scene-assets.ts takes office/cafe/street (and optional plain) as .webp/.jpg/.jpeg/.png/.svg;
app/src/scenes/scrims.json generated by `npm run scenes:check` (scripts/check-scenes.mjs: size, aspect, format,
bytes, the tint for 4.5:1 on the 95th-percentile luminance after a cover crop; warns off 2:1, under 1000x500, over
150 KB, tint over 0.7); today's SVGs measure office 0.593, cafe 0.538, street 0.506 (lab 0.594, 0.540, 0.512);
docs/scenes.md with the phone-based spec (1200x600, up to 1600x800). Review finding fixed in 8a48944: sharp is a root
devDependency, so the user setups now run `npm ci --omit=dev` (Windows, macOS; docs/relay.md and
docs/email-providers.md match); tests/scenes.test.mjs skips its two image tests without sharp; check-scenes prints an
install hint. The main checkout has no sharp (installing it is a download for Eugene to approve when he adds his
images). Coordinator read the render (Settings dark 360) and the setup diff. Worker: npm test 957 pass, 3 skipped
with sharp; 955 pass, 5 skipped without. App and setup only, no bridge restart. NOT done: Eugene's phone check; his
new images; agent translations.

2026-12-03 UTC Windows and macOS bridge setup now install root runtime dependencies with `npm ci --omit=dev`.
Self-host email and relay instructions use the same command. The scene checker prints one install hint if sharp
is absent. The scene manifest and app tests still run in that configuration. Raster fixtures and shipped SVGs
are remeasured when sharp is installed. Windows dry run, macOS setup fixtures, TypeScript and app build passed.
`npm test`: 957 passed and 3 skipped with sharp, 955 passed and 5 skipped with it temporarily hidden.
The live setup scripts were not run. No beta upload, bridge restart or main push was in scope.

2026-12-03 UTC Settings > Glasses preview shows all four 2:1 scene thumbnails with selected state and a live mirror
below them. The module strip and shared pictures use the same image and tint. `npm run scenes:check` measures the
center-cropped scene, warns about image specs and generates app/src/scenes/scrims.json. The shipped SVGs measured
Office 0.593, Cafe 0.538, Street 0.506. Dark keeps its gradient. docs/scenes.md gives the phone preview's image spec
(1200 × 600 px preferred). Verified all nine languages at 360 CSS px, scene selection and contrast in the official G2
simulator WebView. Dark and light renders are in .local/scene-preview/. TypeScript and app build passed.
`npm test`: 956 passed and 3 skipped. The local package is 594,052 bytes, down 783 bytes. No beta upload, bridge
restart or main push was in scope. Phone hardware verification remains open.

2026-12-03 UTC Gemini CLI 0.72.0: Eugene's Google sign-in succeeded, then the CLI answered "This client is no longer
supported for Gemini Code Assist for individuals ... migrate to the Antigravity suite" (Google ended Gemini CLI and
Code Assist for free, AI Pro and Ultra personal accounts on 2026-06-18; API-key and enterprise use continue; sources:
github.com/google-gemini/gemini-cli issue 28229, 9to5google 2026-06-17). The coordinator's headless test never reached
Google (exit 55: untrusted folder). Gemini CLI uninstalled again (~/.gemini left: Antigravity can import it).
Eugene: "need to migrate to https://antigravity.google/" and approved installing the Antigravity CLI. Read first: the
official install.ps1 (7,165 chars) downloads a manifest and agy.exe from Google's Cloud Run updater host, checks
SHA-512, installs under %LOCALAPPDATA%\agy\bin, no admin. Installed: agy 1.5.23 (agy.exe 239.8 MB), on PATH.
Antigravity CLI facts (antigravity.google docs, read 2026-12-03): headless `agy -p` with --output-format
text/json/stream-json, --model, --effort; cached credentials from one interactive `agy` sign-in (personal Google
account; "Google Workspace plans don't include Antigravity plans"); personal Free, Pro and Ultra plans; headless
'auto' mode runs workspace edits and safe commands, other approvals soft-denied (exit 0, stderr notice); no flag to
disable tools (permissions rules in ~/.gemini/antigravity-cli/settings.json; --sandbox). Eugene's news link: Google
added Hong Kong and Macau as Antigravity regions on 2026-12-03. NOT done: his interactive `agy` sign-in; one 'Reply
with OK' test; an Antigravity engine in AI Chat (worker, after the test).

2026-12-03 UTC Eugene: "yes install gemini cli and update the website", with a news link that Google's FAQ added Hong
Kong and Macau as supported regions for Google Antigravity on 2026-12-03 (direct access, no VPN); and on the scene
images: "the images are just for the even app, not for the G2, not sure why you are quote the G2's pixels?" (right:
they are only the phone page's background; the 2:1 shape comes from the preview box, the size from the phone: the
box is about 344 CSS px wide, about 1,000-1,200 device px; spec now 1200x600, sent to worker scene-preview as
msg_7aa450fb5988). Gemini CLI installed globally on the bridge PC (npm @google/gemini-cli, 0.72.0). Worker
website-10165 started (ctx_b8f116e933b4, Cursor): site/index.html to 1.0.165 (calendar, search, keyboard, phone
redesign, swipe delete, sorts, send to a chat, IMAP), phone pictures of the new design, and Google Calendar in
site/privacy.html and store/privacy-and-terms.md (neither mentioned it), README version lines. NOT done: Eugene's
Gemini CLI sign-in (a real terminal: the first-run sign-in menu is interactive), then one 'Reply with OK' direct
and one through the proxy; the website build (worker).

2026-12-03 UTC Eugene's phone and G2 checks: "yes one tap on the screen does bring it back" (1.0.162 reconnect);
"typing from settings works now, r, c, a, f works from settings too", "pressing the message box bring up reply menu on
G2", "slash commands work", "coding refresh buttom moved correctly" (1.0.163); "reader: swipe to delete and undo works"
(1.0.164). Not reported yet: the screen-timeout case (1.0.160), Del on the glasses, AI Chat swipe, the bottom bar
against the gesture bar. Gemini key: "i'm pretty sure gemini was using a project within <work domain>" (his work
organisation; the Even-G2-Chat AI Studio project is the likely one, unconfirmed). He asks about Gemini through the
Gemini/Antigravity CLI or a Google AI Pro plan (HKD 1,588/year) instead of the AI Studio key; answered (no CLI on
this PC; suggested a free Gemini CLI sign-in test before buying; waiting on his OK to install). Public submission:
store/features.md "Paste: review release notes" rewritten for new since 1.0.145 (eight locales, agent
translations); other items listed for him (website, README, screenshots). Worker scene-preview started
(ctx_4d067659794d, Codex): scene thumbnails and a live preview in Settings > Glasses preview, raster scene images
with scrims computed by `npm run scenes:check`, docs/scenes.md with the image spec. NOT done: the build (worker);
the website update (asks Eugene); the submission (Eugene).

2026-12-03 UTC bridge restarted for 1.0.165 with Eugene's approval (supervisor 62012 -> 5588, server 51384 -> 54820;
loopback healthz 200 after 4.6 s; tailnet healthz ok); both calendars still connected (work 9, personal 7, canAdd).
Worktrees: gemini-rejected retired (workers released); the leftover swipe-delete folder removed on a second `orca
worktree rm` (removed: true). NOT done: Eugene's next Gemini chat should show 'Gemini: Google refuses this location'.

2026-12-03 UTC beta 1.0.165: worker gemini-rejected (c46c77a, e2a9e27, Cursor; the second commit is the follow-up
ctx_c2c0606763a2 that the coordinator's queued reply started after the first worker_done; merged daa5f37 with
conflicts in CLAUDE.md, main's side kept, and docs/worklog.md, both entries kept; tests/ai-chat.test.mjs merged
cleanly and keeps the race fix). Coordinator read the bridge diff (providerFailure: Gemini 400 FAILED_PRECONDITION
'user location is not supported' -> 'location unsupported'; model-not-found -> 'model unavailable'; Google's
status/message in the bridge log only, AIza keys masked; createAiEngines passes aiRouteFile() to createCloudRoute;
resolveCloudProxy: reader.cloudProxy, then route.json (loopback or tailnet proxy, expectedExitIp set), then Claude
settings). Eugene's Gemini key: .local/gemini-key.txt (bridge keySources gemini = file), made in Google AI Studio on
2026-11-30; the account and project are not recorded (likely the Even-G2-Chat AI Studio project, unconfirmed). NOT
done: bridge restart (ask); live Gemini answers (Google refuses the proxy's Canadian exit too; exit choice is
Eugene's; OpenRouter's Gemini models are the workaround); agent translations.

2026-12-03 UTC Gemini location hardening shipped (worker gemini-rejected, follow-up task_11bfc70a4c36 after
task_994715f2c40c). Cause: Google HTTP 400 FAILED_PRECONDITION "User location is not supported for the API use"
(9 live calls total earlier: 6 direct, 3 through route.json; models gemini-3.1-flash-lite /
gemini-flash-lite-latest). Proxy exit country Canada; Google still refuses it. Bridge: resolveCloudProxy prefers
PcSettings AiRouting route.json before Claude settings; glasses string 'location unsupported' -> "Google refuses
this location" (nine languages; shown as "Gemini: …"); Google's raw status/message only in the bridge log; other
400s stay 'request rejected'. Fake-transport tests for fail and OK with/without calendar and web. NOT done: live
answers (blocked on Google's side / exit choice is Eugene's); no more live requests; no beta; no bridge restart;
no push of main.

2026-12-03 UTC retire of worktree swipe-delete (after 1.0.164): branch merged and deleted, git worktree pruned, worker
terminal released (orchestration worker-release ctx_82a2f10c7a7a: closed_exited_terminal), but `orca worktree rm`
refuses: "...\swipe-delete is open in another program"; no process command line names the folder. The folder stays
under Orca's workspaces folder and Orca still lists it. NOT done: its removal (retry with the next retire, or after
an Orca restart).

2026-12-03 UTC beta 1.0.164: worker swipe-delete (3dfd2d6, Codex GPT-6.2-Sol; merged bef15c0 with conflicts in
CLAUDE.md, main's side kept, and docs/worklog.md, both entries kept; ctx_82a2f10c7a7a). Del: Yes/No (No selected) for
Reader and AI Chat rows and open items; Email's existing Trash ('#', 'z' undoes); Messaging and Coding ignore it; ?
page in nine languages. Phone: Reader and AI Chat (Recent chats) rows lose their trash buttons; app/src/swipe-delete.ts
slides the row over a red trash area; past the threshold it deletes, short of it snaps back; vertical scroll and tap
kept. One 5 s Undo bar above the module bar; the row is hidden on the phone and the glasses list meanwhile; the delete
request goes when the 5 s end, at once on a second swipe or page hide/close, sent with fetch keepalive (also through
the relay transport) so it survives the page closing. The bridge is unchanged (its delete routes). Glasses
hold-to-delete in Reader kept; the phone rows had no hold handler. Coordinator read the main.ts / api.ts /
relay-transport.ts diff and renders (Reader mid-swipe, Undo bar, glasses Yes/No). Worker: npm test 952 pass, 3
skipped. App only, no bridge restart. NOT done: Eugene's phone and G2 test; a delete during a relay shutdown;
agent translations.
Same commit: tests/ai-chat.test.mjs 'AI Chat read marks' flaked a second time (15 s timeout at the second
turn). Cause: a race in the test, not the bridge: POST .../messages answers before the bridge calls the
provider, so on a loaded PC finish.reject() hit the first, already settled turn and the second never ended. The
test now counts provider calls and waits for each before settling it. After the fix: the file 26/26, npm test
955 tests, 953 pass, 2 skipped.

2026-12-03 UTC The swipe-delete worktree adds Del to the Reader and AI Chat list rows and open items with Yes/No
(No selected), and uses Email's existing Trash and z Undo. Messaging and Coding ignore Del. The keys page names
Del in all nine languages. Phone Reader and Recent chats rows reveal a red trash area on a left swipe. One
five-second Undo sits above the module bar and hides the affected row on both lists. A second swipe, page hide
or page close commits the pending request. The app uses the existing bridge endpoints with fetch keepalive.
Reader hold-to-delete remains on the glasses. The phone rows previously used trash buttons and had no hold
handler. TypeScript, app build and npm test passed (952 passed, 3 skipped). The official G2 simulator WebView
at 360 px dark verified touch scrolling, snapback, tap, swipe, Undo and the Del prompt. Simulator demo API
checks covered timer expiry, a second swipe and simulated page hide. Renders inspected under
`.local/swipe-delete-renders/`. NOT done: physical phone/G2 or relay shutdown checks, beta upload, bridge restart
or push. All deletion checks used fixtures or demo data.

2026-12-03 UTC bridge restarted for 1.0.163 with Eugene's approval (supervisor 35724 -> 62012, server 62996 -> 51384;
loopback healthz 200 after 2.1 s; tailnet healthz ok). capabilities.slashCommands = claude, codex; search unchanged.
After the restart the bridge loaded the new HUD Desk Gmail client: both calendars still connected (work 9, personal
7, canAdd). Gemini worker (ctx_c73fe6a78e2b) so far: 6 direct requests (no proxy) all HTTP 400 FAILED_PRECONDITION
'User location is not supported for the API use.' (models.list and generateContent; with and without google_search),
so the PC's direct route is refused by Gemini's location check. Coordinator allowed 3 more 'Reply with OK' requests
through the bridge's own route.json proxy, asked whether the bridge passes that proxy to Gemini at all, and a clear
glasses string for this error. NOT done: the fix (worker); a restart for it (ask).

2026-12-03 UTC beta 1.0.163: worker keys-follow-glasses (2f43bbf; merged a467be7; ctx_c3351d3827c7, Claude, started
before the Codex/Cursor rule). (1) The Coding page's only refresh button is the Usage card's (Sessions has none); it
now sits left of the fold chevron. (2) Settings > Bluetooth keyboard: the second Black screen button and its note
removed (nine languages). (3) Option 2: a typing key with no text box focused shows the draft's module page, focuses
its box and types that key itself (app/src/draft-keys.ts, preventDefault), later keys reach the box natively, so each
key lands once and in order (simulator: typed from Settings, every key once); r/c/a/f work from Settings; a focused
Settings field keeps its keys; Tab and Ctrl+1..5 move the phone's module page with the glasses, Settings stays. One
reply draft, two views (Eugene's option 2): a tap on the phone's reply box opens the glasses' reply page for the
box's item with its text; every change shows on both; Esc or an empty box closes it; with text the page stays; the
phone's Review and Send drive the glasses' review with one shared send guard. When a page lies over the reader (the ?
page, Ctrl+P, menus) the reply page opens over it, names the box's item and returns to it. (4) '/' picker in a Coding
session: row 0 '[Commands] /co|', command + description, filtered as typed; Up/Down, Tab/Enter/click fills
'/command ', Esc closes keeping the text. GET /api/commands (bridge/slash-commands.mjs, capabilities.slashCommands)
lists built-ins (read from the installed Claude Code 2.1.322 and codex-cli 0.172.0), .claude/commands (project, user),
user-invocable skills and Codex prompts (/prompts:<name>), names and front-matter descriptions only, 4 KB heads,
capped. Only Orca terminals running Claude Code or Codex get it: local: sessions resume with claude -p / codex exec
(no interactive slash commands), Hermes uses prompt.submit, chat: is read-only. Coordinator read
bridge/slash-commands.mjs, the server route and renders (picker native, Messaging reply on glasses and phone, Usage
refresh). Worker: npm test 949 tests, 946 pass, 3 skipped. NOT done: bridge restart (ask); no live slash command sent;
Eugene's phone test; Codex /prompts: form not checked on 0.172.0; agent translations.
Same day, Eugene: "calendar works, for codex, claude, cursor, openrouter. have not tried ollama because my GPU is
busy. gemini says request rejected whether i'm asking for calendar or not." Workers started under the Codex/Cursor
rule: swipe-delete (ctx_82a2f10c7a7a, Codex: Del on the glasses with Yes/No for AI Chat and Reader, '#' for Email,
nothing for Messaging and Coding; phone swipe left to delete with a red trash background and a 5 s Undo that holds the
delete request) and gemini-rejected (ctx_c73fe6a78e2b, Cursor: find and fix Gemini's 'request rejected', at most 6
live 'Reply with OK' requests).

2026-12-03 UTC Google project move done (steps 3-4, Eugene ran each command). npm run mail:connect -- --account
personal and work: the shared HUD Desk client (downloaded to .local/google-oauth-client.json), unverified-app screen,
no Workspace block on the work account; both tokens now carry oauthClient with oauthClientSource 'hud-desk'. A
second copy of the personal sign-in (started twice) was left waiting; coordinator stopped it after the first one
saved. Read-only check (one Gmail GET /profile per account, booleans only): both refresh and reach their own
mailbox. npm run calendar:connect -- --account personal and work: all three calendar scopes granted. The live bridge
read both without a restart (GET /api/ai/calendar, counts only): work connected, 9 calendars, canAdd; personal
connected, 7 calendars, canAdd. The running bridge still holds the old client file in memory for mail until its next
restart (its old refresh tokens stay valid); Hermes' own tokens are separate and unchanged. Backup of the old config
and tokens: .local/backup/2026-12-03-google-project-move/. NOT done: Eugene's live AI Chat test ("what's on
tomorrow", then one test event through the review page); his public submission (held until the calendar works).

2026-12-03 UTC Eugene: "please use codex and cursor when you lauch sessions this week until my claude usage resets
in 5d11h" (08:49 UTC, so until about 2026-12-08 20:00 UTC). CLAUDE.md "Explicit user constraint" records it: new
workers start with --agent codex (default) or --agent cursor (a second one in parallel). The running Claude worker
keys-follow-glasses (ctx_c3351d3827c7) is left to finish: restarting it in Codex would repeat its work.

2026-12-03 UTC Google project move, steps 1-2 done. Step 1 (Eugene): Google Calendar API enabled in project hud-desk
(his screenshot: API/Service Details, Status Enabled). Step 2 (coordinator): read-only check first (booleans only):
both Gmail tokens (work, personal) carry no oauthClient and no oauthClientSource, so they refresh with the configured
client file (mail.oauthClientFile, project hermes-agent); no calendar tokens yet; the shared client file
.local/google-oauth-client.json is not present (mail:connect downloads it from the google-client release). Backed up
bridge/config.local.json, .local/mail/work.json and personal.json to .local/backup/2026-12-03-google-project-move/,
then removed mail.oauthClientFile from bridge/config.local.json (gitignored). With no client in the token and none
configured, scripts/mail-auth.mjs uses the shared HUD Desk client (useSharedClient). The running bridge keeps the
client it loaded at start; a restart before both reconnects would stop mail for an account not yet reconnected.
Rollback: copy the three files back. NOT done: steps 3-4 (Eugene: npm run mail:connect -- --account personal, then
work; npm run calendar:connect -- --account personal, then work). If Google blocks the work account (Workspace app
access control), the fallback is a per-account oauthClientFile for work only, pointing at the old client file.

2026-12-03 UTC added to worker keys-follow-glasses (msg_c3e5325f9e87). Eugene: "on the G2, you have to press "r" to
reply. in the phone app, the reply box is always there. therefore you might be typing in the message box on the phone
but not see anything on the G2 ... 2) click on the existing message box on the phone opens the reply page on the G2.
Either way, i want the user to be able to see the message being typed into the G2 and the phone app at the same
time." Coordinator's ruling: his option 2. Coding, Messaging and AI Chat: the phone reply box taking the focus opens
the glasses' reply page for the box's item with its text; every change redraws the glasses (one draft, two views, as
Email's compose); Esc or an empty blur closes it, a draft with text is kept; send stays review-then-send; Email keeps
its own compose path, shared code. NOT done: the build (worker).

2026-12-03 UTC Eugene: "Sort: Recent/Agent activity - this toggle doesn't seem to do anything? maybe it's just the
state of my coding agents happen to be the same for both toggles?" Read-only check of the live GET /api/threads
(counts only): capabilities.codingSort recent + activity; 52 sessions, needsYouAt on none, finishedAt on 2 (both within
30 min), 2 working; in the Recent order the 2 working sessions are rows 0-1 and the 2 finished rows 2-3. Agent
activity puts finished-and-unread above working, so it differs only while those two are unread on the glasses; once
read, both orders are the same. Answer: it works; with no agent waiting for him, the agents with news are already the
newest output. Worker keys-follow-glasses started (ctx_c3351d3827c7, Claude): Coding refresh button left of the
chevron; Settings' middle Black screen button and its note removed; option 2 of his two ("BT typing continues full
functionality on the G2s screen ... even if user navigates to settings on the phone app"; coordinator's ruling): a
typing key for a draft open on the glasses switches the phone to the draft's page and lands in its box, draft keys
work from Settings, the phone follows the keyboard's module switches; '/' in a Coding session opens a slash-command
picker (built-in plus custom commands listed read-only by the bridge, only where the send path runs a slash
command). NOT done: the build (worker).

2026-12-03 UTC 1.0.162 release checks: npm test after the release edits failed twice in bridge tests the merge did
not touch, then passed: run 1 tests/self-host.test.mjs (EPERM on the rename of a temp config.local.json, a Windows file
lock), run 2 tests/ai-chat.test.mjs 'AI Chat read marks' (condition not met in 15 s); each file passed alone (2/2,
26/26); run 3 clean (931 tests, 929 pass, 2 skipped). Both look like load flakes (the live bridge and Whisper run on
this PC); watch for a repeat. Eugene opened the Google Calendar API page in project hud-desk (account the HUD Desk
Google account) and was told to press Enable (step 1 of the Google project move); steps 2-4 wait on his word.

2026-12-03 UTC beta 1.0.162: worker phone-layout (ba47af9; merged 5c8b5d6; ctx_e6c7bcb64b2a). Phone page: one bar
fixed at the foot of every page with the offered modules, then Settings (a module button also switches the glasses;
Settings does not; German and Italian name it 'Optionen' / 'Opzioni' so six buttons fit at 360 px in nine
languages; viewport-fit=cover with the safe-area inset); Home / Settings left the header. 'Connected to your PC' is
the first Settings card; the app opens on Settings when not paired; a red dot on Settings when offline or not paired.
Filters (Coding), Mailbox (Email) and Add to Reader fold with the Sessions chevron pattern, closed by default, saved as
'phone-open'; Add to Reader moved below Documents (the Reader status line moved into Documents). Black screen moved
into the header left of the keyboard button. Keyboard after an unlock: the worker found that no page code restores
the keys (pressKeyButton only blurs, focuses the body, arms the state and holds the screen): the touch itself gives
the WebView Android's key focus back. So after the page is hidden and shown while keys were in use, a banner 'Tap
anywhere to reconnect the keyboard' shows and the first tap anywhere does the keyboard button's job. Coordinator read
renders 01b (six buttons, forced AI Chat: the demo offers none), 08 (Add to Reader open below Documents), 09
(Settings with the connection card first), 12 (German, Black screen in the header), 14 (reconnect banner); 360x760
CSS px dark, simulator WebView. Worker: npm test 931 tests, 928 pass, 3 skipped. App only, no bridge restart. NOT
done: Eugene's phone test (the reconnect tap after a real power-button lock: the renders simulated it; whether the
Even WebView reports a gesture-bar inset); a closed Filters card shows no summary of the active filter; changed
strings are agent translations.

2026-12-03 UTC Eugene's phone test of 1.0.160 (keyboard keep-awake): "I see screen on: wake lock" (his Even app
WebView grants the Screen Wake Lock API; the video fallback is not used); "Black screen in pocket works"; the screen
timeout case "Not yet tested"; after a power-button lock and unlock "HUD desk not get the BT keyboard back, I have to
presss the keyboard again" (as the worker expected: the page's focus() does not take Android's key focus back).
Worker phone-layout started (ctx_e6c7bcb64b2a, Claude) for his layout request: "'The connect to PC' card should be
moved to the Settings page. On the coding page in the phone app, Filters section should be collapsible. On email
page, mailbox section should be collapsible. On Reader page, Add to reader should be collapsible and the card to be
moved to the bottom below documents card. For the Coding/email/messaging/reader/ai chat buttons, can you pin those to
the bottom they are always there? And can you move settings there so there is no home/setting button at the top
anymore". Brief adds (coordinator's defaults): open on Settings when not paired, a red dot on Settings when the bridge
is not connected, the three cards collapsed by default and remembered, the Black screen button into the header, and
after an unlock a "Tap anywhere to reconnect the keyboard" banner where the first tap does the keyboard button's job.
NOT done: the build (worker); Eugene's screen-timeout test.

2026-12-03 UTC bridge restarted for 1.0.161 with Eugene's approval (npm run bridge:restart: supervisor 42996 ->
35724, server 37040 -> 62996; loopback healthz 200 after 1.6 s; tailnet healthz ok). Read-only check (counts only):
capabilities.search = coding, email, chat, reader, ai; GET /api/ai/search?q=the answered 8 rows, each with a snippet.
NOT done: Eugene's G2 check of find, search and marks; no search of Gmail, Beeper, Reader or Coding from here.

2026-12-03 UTC beta 1.0.161: worker list-find (797bb75, 314d118, 0b3f00c = main 1.0.160 merged in by the worker,
a1b3ef9; merged a899428; ctx_e47e9f68d0e4). List find: Ctrl+F on the Coding, Email, Messaging, Reader and AI Chat
lists puts 'Find: <query>|' in row 0 (in place of the version); typing moves the cursor to the first row whose shown
text holds the query (case and accents ignored; app/src/text-match.mjs, app/src/list-find.ts); F3 / Shift+F3 next and
previous across pages (at most 10 extra pages read), wrapping with a note. Enter: content search, read-only routes
GET /api/mail/search (Gmail threads.list q=<query>, whole mailbox, Spam/Trash out, 100 ids, Gmail's snippet; IMAP
TEXT search; Gmail over IMAP only the catalogue window), /api/chat/search (Beeper Desktop GET /v1/messages/search,
allowlisted query/limit 20/cursor; up to 5 requests or 40 chats), /api/reader/search (5 s budget), /api/ai/search,
/api/threads/search (the app's listed handles, at most 30, 3 at a time, 8 s, 'N of M read' when cut); query 1-100
characters, 100 results, cached 60 s for paging; capabilities.search lists the modules (an older bridge: 'Search:
update the bridge'). Results under '[Search: <query>]' with the snippet of the row under the cursor in the last row;
a result opens on its first matching page with Find carried over (F3 goes on); Esc back to the results, then the list
(cursor kept). Find marks (Eugene: "The searched term is not highlighted or boxed or shown in anyway"): pixel fonts
draw a reverse-video box (ink 8, after halo and scanlines) over every match on the page; native font '▷match◁' with
the pages cut with the markers (the simulator's native font draws ▷◁, not ⟦⟧ ⟨⟩ ❮❯ ⌜⌝); Esc clears; ? page names
Shift+F3. Coordinator read the bridge diff (server, beeper, mail) and renders 2, 4, 15, 16, 18 (Email find, Search
results with snippet, native and Terminus marks on Dim replies and Frame). Worker: npm test 926 tests, 923 pass, 3
skipped (one earlier run had a chat-share 413 test reset under load; passed alone and in 3 other runs). NOT done:
bridge restart (ask); no search on real Gmail, IMAP, Reader, AI or Coding data (fakes, demo; Beeper only a read-only
probe, counts only); G2 checks of the ▷◁ glyphs in the firmware font, the label widths and the mark brightness;
opening a mail or chat from the results does not mark it read; agent translations.

2026-12-02 UTC beta 1.0.160: worker keyboard-awake (ff33cd0, 1a5b07e; merged a9fef6f; ctx_d927a75f3d37).
app/src/key-awake.ts: every key and the keyboard button's press hold the screen; let go 10 minutes after the last key
(KEY_AWAKE_IDLE_MS); asked for again when the page is shown. Method 1: navigator.wakeLock.request('screen') (MDN marks
Android WebView as Chrome 84+; Chromium's aw_permission_manager.cc grants WAKE_LOCK_SCREEN; needs a secure context,
unknown how the Even app serves plugins). Method 2: a muted looping 16x16 black VP8 clip (516 B data URL) stretched
over the viewport, transparent, untouchable (Blink's VideoWakeLock holds the display only for a video over 20 % of
the viewport, so NoSleep's tiny video would hold nothing). Settings > Bluetooth keyboard: 'Keep the phone awake for
the keyboard' (on by default, key phone-key-awake), the status (wake lock / video / not available), a Black screen
button; the keyboard hint's second line shows the status. app/src/black-cover.ts: Black screen (a floating button
bottom right while the keyboard is in use, because the 360 px header has no room in German or Italian; and in
Settings): black cover, touches cancelled, one finger held still 1 s leaves, keys still drive the glasses, closes
when the page is hidden. Limit (confirmed): a power-button lock still stops the keys (Android gives a locked
phone's keys to the lock screen). Coordinator read key-awake.ts, the main.ts diff and the renders (Settings card,
working hint, cover hint; 360 px dark, simulator WebView, which granted the wake lock and used the video when the
iframe blocked it). Worker: npm test 901 tests, 898 pass, 3 skipped. App only, no bridge restart. NOT done: Eugene's
phone test (which method his WebView allows, screen kept on, keys after an unlock without a tap: the page asks for
the focus, the Even app decides); the floating button covers part of the lowest row while it shows (the page gets
bottom padding); 11 strings x 8 languages are agent translations; site text unchanged (public release only).

2026-12-02 UTC added to worker list-find (msg_3a01537285cb). Eugene, trying the reader's Ctrl+F: "The ? Menu does
not show shift F3 for previous, does it work? The searched term is not highlighted or boxed or shown in anyway.
Should we add highlighting or underline or boxing? ... I want to make sure the search highlighting works with that"
(the turn backgrounds). Coordinator read the code: Shift+F3 already steps back (ideKey, app/src/main.ts:4145); the ?
page's IDE line names only 'Ctrl+F · F3'. Defaults sent: the ? page names Shift+F3; pixel fonts mark every match on
the found page in reverse video at a mid ink level (underline and frame are already turn backgrounds; reverse video
is brighter than every band; halo off inside the box); native text puts the match between two marker characters
with the layout computed with them; no marks in lists. NOT done: the build (worker); Eugene's G2 check.

2026-12-02 UTC worker list-find started (ctx_e47e9f68d0e4, Claude). Eugene: "For BT keyboard shortcuts, I also want
Ctrl F and F3 allow searching on the main Code/message/email/reader/AI chat menus. Not sure if I should allow the
search to allow searching just the titles of the content as well. what do you think will work better?"
Coordinator's recommendation (sent to Eugene, he may steer): two levels. Typing after Ctrl+F finds in the list's
shown text (title, sender, preview), cursor jumps, F3 / Shift+F3 next / previous across pages; Enter searches the
content on the PC (Gmail search of the whole mailbox, IMAP TEXT, Beeper message search if the API has one, Reader
document text, AI chat text, Coding transcripts with a cost bound), results list 'Search: <query>' with the snippet
in the status row; opening a result lands on the match and F3 continues inside it. Reason: titles alone repeat
Ctrl+P; content alone is slow per key and moves the cursor to rows with no visible match. NOT done: the build
(worker); Eugene's G2 check.

2026-12-02 UTC worker keyboard-awake started (ctx_d927a75f3d37, Claude). Eugene: "when I'm using the BT keyboard
with the even app and g2. The second I lock my phone or turn off the phone's screen, the BT keyboard stops working.
can you make it keep working?" Coordinator's reading for the brief: with the screen off or locked, Android gives
keys to the lock screen, so the page can only keep the screen on: a screen wake lock while keys arrive (fallback if
the Even app's WebView lacks the API; released after 10 minutes without a key; phone Settings switch, on by
default), a black cover for the pocket (touches ignored, one exit gesture), keys again after an unlock without a
tap if the page can. A manual lock (power button) will still stop the keys. NOT done: the build (worker); Eugene's
phone test.

2026-12-02 UTC Google project for Eugene's own mail and calendar (answer to "why are we still using the Hermes
agent project"): his work and personal Gmail tokens were connected with his own OAuth client in project
hermes-agent (mail.oauthClientFile in bridge/config.local.json) before the HUD Desk project existed and were left
there on 2026-11-30; calendar:connect follows the client of the mail token, so it would use that project too. The
dedicated HUD Desk project (id hud-desk) is owned by the HUD Desk Google account, not his work organisation, so it
is not in his project list. Recommended: move both accounts to it (not Even-G2-Chat, an AI Studio Gemini-key
project). Steps: (1) Eugene enables the Google Calendar API in project hud-desk; (2) coordinator backs up
.local/mail/*.json and bridge/config.local.json and removes mail.oauthClientFile, just before (3) Eugene runs npm
run mail:connect -- --account personal / work (unverified-app screen: Advanced, continue) and (4) npm run
calendar:connect -- --account personal / work. Risk: his Workspace may block an unverified outside app for the work
account (allow it in the Admin console, or keep only work on the old project). NOT done: all four steps (waiting on
Eugene's step 1).

2026-12-02 UTC bridge restarted for 1.0.159 with Eugene's approval: supervisor 42996, server 37040, whisper 37028
--vad; loopback healthz 200 after 9.2 s (1.6 s before), tailnet 200; capabilities.aiCalendar present; GET
/api/ai/calendar 200: accounts work and personal, 0 calendars, canAdd false (not connected yet); mail ok, ok; one
whisper-server; no crash lines. Mail's OAuth client is Eugene's own installed client (its project is named in
CLAUDE.local.md terms only: his Hermes Google Cloud project). Worktree ai-calendar retired (branch never pushed).
NOT done (Eugene): enable the Google Calendar API in that project, then npm run calendar:connect -- --account work
and -- --account personal; a real calendar question and event on the G2.

2026-12-02 UTC beta 1.0.159: worker ai-calendar (fb3c688, 0fb28e8, dd20caa, 222cea8, f0105d5 = main a0f61e1 merged
in by the worker; merged 7320d9c; ctx_a5b6b42a703a). bridge/calendar.mjs: Google Calendar API v3, allowlist of three
requests (GET users/me/calendarList, GET calendars/<id>/events, POST calendars/<id>/events with a body the bridge
builds); scopes calendar.calendarlist.readonly + calendar.events.readonly (required) and calendar.events.owned
(optional, add; chosen over calendar.events, which also writes to others' shared calendars; no add-only scope
exists); own token file .local/calendar/<id>.json, the mail token is never written; npm run calendar:connect --
--account <id> (scripts/calendar-auth.mjs) uses the client that issued the mail token. Per-chat Calendar switch
(long-press 1130, '[Calendar]' on each question that carries it), window 7 days back to 30 ahead in the phone's zone,
cached 1 min, per event title/time/location/calendar/tentative only; cloud engines only in a chat where the user
picked them. Add: one hud-event block per answer, validated (dates, order, length <= 14 days, range, owner
calendars only, one block); a review page opens once (click adds, double-click cancels; 'Review event' 1131 reopens);
phone Add / Cancel; once per send ID and the Google event ID derived from the proposal ID ('hd' + UUID hex), so a
repeat answers 409. Phone Settings > Calendars: per-calendar switches, default calendar, 'Calendar on in new AI
chats' (off by default), connection state with the command. docs/calendar.md. Worker's read-only finding: both Gmail
tokens come from Eugene's own OAuth client (mail.oauthClientFile, not project hud-desk), so the Google Calendar API
must be enabled in that project (not checkable without the owner); the shared hud-desk client is production and
unverified: calendar scopes get the same unverified-app screen as gmail.modify, 100-user lifetime cap. Coordinator
read the report, the allowlist, insert and the AI rules. Worker: npm test 883 tests, 880 pass, 3 skipped. NOT done:
bridge restart (ask); Eugene's calendar:connect per account and the Calendar API check; a live consent, a real event,
the G2 check; strings are agent translations; the phone's Add card has no render (tests only).

2026-12-02 UTC bridge restarted for 1.0.158 with Eugene's approval: supervisor 43740, server 55500, whisper 60580
--vad; loopback and tailnet healthz 200; GET /api/ai/chats 8 rows with the unread field (0 unread, 0 working now); the
chat list (1,040 chats) has 1 row with selfName (the owner's own chat); mail ok, ok; one whisper-server. Worktree
module-badges retired (branch never pushed).

2026-12-02 UTC beta 1.0.158: worker module-badges (945f329, d92c814, 2e9c953, a523055; merged a45a853, no
conflicts with font-fastest; ctx_44c69ab2cccd). Row 0 of every module: the unread count in braces ('[Messaging {4}]',
none at zero; all row 0 numbers were unread counts: Coding '/' sessions, Email unread threads of the filter, Messaging
chats with unread, Reader never-opened documents, AI Chat new); the range '1-8 of 56' and the phone module tabs
unchanged; Japanese Coding is now 'コード' so '{99}' fits. AI Chat rows reuse Coding's readMarker (moving dot while a
reply is made, '/' a turn finished and not opened, '-' read); POST /api/ai/chats/<id>/read, marks in
.local/ai-chats/reads.json; the phone's Recent chats show them. Owner's own chat: Beeper has no self-chat flag (read-only
GETs, field names only); the WhatsApp self-chat is 'single' titled with the account's displayText (the number), its
participants only the owner (isSelf, or the account's phone number); it shows '<fullName> (You)' (chatSelf, nine
languages) on the glasses list, both Send to a chat pickers, the review and reply targets; 1 of 1,040 real chats
renamed. Coordinator read the report and renders (German Native modules sheet and AI Chat list). After the merge: tsc
OK, npm test 866 tests, 864 pass, 2 skipped. NOT done: bridge restart (ask); an AI chat made from the self-chat still
takes Beeper's raw title (bridge/ai-chat.mjs createItemContext; left to avoid overlap with ai-calendar); npm run
sim:check fails at load (scripts/simulator-fixture.mjs lacks the isAiHandle export; found by the worker, not fixed);
chatSelf and 'コード' are agent translations; Eugene's G2 check.

2026-12-02 UTC beta 1.0.157: worker font-fastest (f2c2272, merged c946f84; ctx_1bdc6a1b061a): the phone Menu font
picker's native option reads 'Native ~10x27 (Fastest)' in nine languages (key menuFontNativeFastest); the closed row's
chip keeps 'Native ~10x27' (option data-row-text, app/src/pick-rows.ts pickText) because the simulator WebView at 360 px
cut the longer text in es, fr and it; the glasses 'Font:' row and the phone's Reader font picker (the only other font
picker) unchanged. Coordinator read the diff and the open-list render (360 px dark). Worker: npm test 857 tests, 854
pass, 3 skipped. App only, no bridge restart. Same commit: the store description gains Eugene's AI Chat sentence 'It
can search the web, and check or add events in your Google Calendar.' (1,497 characters); Eugene: "I'm adding the
version with the calendar and I'm holding off publishing until the AI calendar integration is added". NOT done:
Eugene's phone check; the calendar build (worker ai-calendar).

2026-12-02 UTC Eugene added one line to the portal description ("added one line only"): 'Streamlined UI with
animated menus and pixel fonts custom formatted for the G2.' after the Pictures paragraph (full stop added in the
portal afterwards, Eugene: "added the fullstop"); store/description.txt and the features.md block match it (1,425
characters).

2026-12-02 UTC Eugene typed a request into the module-badges worker by mistake; it forwarded it (msg_0c7546a9dd59)
without acting: "for menu font on the phone, say "Native ~10x27 (Fastest)" I want people to understand that they
will slow down the menu if they use non-native fonts." Worker font-fastest (claude, ctx_1bdc6a1b061a, task
task_c3ebfec8ac6e): the phone Menu font picker's native option in nine languages; the glasses 'Font:' row unchanged
(about 210 px per menu row); other phone font pickers reported, not changed.

2026-12-02 UTC Even Hub listing for the next beta submission, set by Eugene in the portal (his screenshot; repo copy
checked identical by diff): tagline 'Code Email Message Read AI. Heads up, Hands free.'; the teaser description
(1,344 characters, the coordinator's polish of his edit: Reader says PDFs go through AI, articles are extracted;
Pictures says AI describes the picture); tags claude, codex, email, chat, message (orca dropped). store/description.txt,
the features.md block, the Tags line and store/listing.md updated. tests/store-features.test.mjs now checks only the
module names and the website link (the teaser no longer lists menus and views); npm test 855 tests, 853 pass,
2 skipped. NOT done: store/gallery.html's profile block (scripts/store-previews.py regenerates it).

2026-12-02 UTC bridge restarted for 1.0.156 with Eugene's approval: supervisor 50328, server 57904, whisper 15372
--vad; loopback and tailnet healthz 200; capabilities chatSort [recent, unread], codingSort [recent, activity]; GET
/api/chat/list?sort=unread first 40 rows: 4 unread, all before the read ones; /api/threads 49 rows, 1 with finishedAt,
0 needsYouAt; mail ok, ok; one whisper-server. Worktree sort-options retired (branch never pushed).
New requests from Eugene, dispatched (claude workers, in parallel; both touch AI Chat, split by area):
- module-badges (ctx_44c69ab2cccd, task_1397d2f6fbe1): "for each of the modules for the unread messages it should be in
  a {} ie. [Messaging {4}]"; AI Chat rows with Coding's '/', '-' and processing marks; his WhatsApp self-chat shows his
  phone number where WhatsApp shows his name with '(you)'.
- ai-calendar (ctx_a5b6b42a703a, task_2e447fa5c822): "for ai chat, can you give that module access to the users logged
  in calendars?"; his choices: read and add events, a phone section to choose calendars, Google calendars after a
  one-time consent on the PC. Adds are reviewed and sent once; no edits or deletes.
NOT done: Eugene's G2 and phone check of 1.0.156.

2026-12-02 UTC beta 1.0.156: worker sort-options (a9b6ba8 + 047cce3, merged 358a995; dispatch ctx_e4bf6d232b7b).
Messaging 'Unread first': GET /api/chat/list ?sort=recent|unread (anything else 400), sorted before paging (unread
chats newest first, then read chats newest first; during the first partial scan the page waits for more than `end`
unread matches or the 3 s cold wait), capabilities.chatSort; glasses Filter by Network row 'Sort: [Recent] Unread
first' (the page still opens on Done), phone Networks card; saved 'chat-sort' shared by glasses and phone; both Send to
a chat pickers follow it (the phone picker still lists every network). Coding 'Agent activity': Orca's rule read
read-only from its renderer bundle (Orca 1.4: ui.sortBy 'smart', "Agents that need attention, then most recent
activity"; per workspace class 1 blocked/waiting, 2 done not cancelled within 30 min, 3 working, 4 stale, 5 rest;
hook status fresh within 30 min), quoted in bridge/activity.mjs; the bridge adds needsYouAt / finishedAt from `orca
worktree ps` (capabilities.codingSort); app/src/sort.ts orders needs you > finished and unread ('/') > working >
rest, ties by class time then lastOutputAt; differs from Orca: sessions not workspaces, a read finished session drops,
no stale class, no title-only permission prompts, plain CLI/Hermes have no hook status. Long-press menu row id 1005
'Sort:' before Font, a Filter by Agent row, phone Filters card; saved 'coding-sort'; the selected session stays
selected after a re-sort. Under Unread first an opened chat moves into the read block and the cursor keeps its row
number (it lands on the next chat). Coordinator read the bridge diff, the report and renders (German Native coding
list in activity order, chat filter, long-press menu; phone 360 px Filters card). Worker: npm test 855 tests, 851
pass, 3 skipped, supervisor backoff test flaky under load only. NOT done: bridge restart (ask); Eugene's G2 and phone
check; strings are agent translations.

2026-12-02 UTC store description direction (Eugene): "I feel like it should be more exciting. on the entire store that
has all five modules and from what I can tell it's probably the best terminal best email reader best chat app" and "we
have the entire website they can go to the website for our additional features this is just a description to get them
excited". Coordinator drafts: a fuller one (1,998 characters) and a teaser that links the website (1,261 characters,
sent to Eugene by Telegram at his request); both avoid 'best' and 'only' (unverified claims) and say 'five apps on G2'.
Recorded the purpose in store/features.md. NOT done: the portal text (Eugene's); once he adopts a teaser,
tests/store-features.test.mjs's required feature words (picture views, backgrounds, filters, Usage, App Brightness)
need narrowing to the module names and the site link.

2026-12-02 UTC store description = Eugene's revised portal text (he pasted it; repo copy checked identical by diff):
'Pictures:' kept, the Info link /hud-desk/, 'Runs on your PC; cloud AI only if you pick it. Try the demo without a PC.'
removed, a blank line before Info; 1,909 characters; tests/store-features.test.mjs 5/5. NOT done: store/gallery.html's
profile block still shows the older text (scripts/store-previews.py regenerates it with the next preview run).

2026-12-02 UTC store description synced to the text Eugene put in the Even Hub portal for the next beta
submission (tagline line dropped from the description; 'with modules for Coding, Email, Messaging, Reader and AI Chat';
'Keyboard: BT support with Gmail and VS Code-style shortcuts.'; new Info line), with two coordinator changes he still
has to make in the portal: the Info link https://eugene8080.github.io/ answers 404, so it reads
https://eugene8080.github.io/hud-desk/ (200); that adds 9 characters to his text (exactly 2,000, the portal limit),
so 'Modules feature viewing of pictures:' became 'Picture viewing in modules:' (2,000 again).
tests/store-features.test.mjs 5/5 pass. NOT done: the portal edit (Eugene's).

2026-12-02 UTC Eugene on 1.0.155: "great it works" (a web article sent to a chat carries its text). New requests:
"messaging: I want an option in the filter menu to sort by unread both in the g2n on the app"; "coding: in orca I'm
able to sort by "agent activity" ... when a agent by their needs my attention or is recently finished it goes to the
top. can you add that sorting option to the context menu on the G2 as well as to the phone app" (screenshot: Orca's
phone app, Workspace options > Sort by = Agent Activity; Orca's bundle has sortBy smart, recent, repo, name, manual).
Worker sort-options (claude, dispatch ctx_e4bf6d232b7b, task task_7c5f001b7d9e): Messaging 'Unread first' sorted by
the bridge before paging, one saved preference for glasses and phone, the Send to a chat picker follows it; Coding
'Agent activity' after reading Orca's own rule (read-only), needs-you first, then unseen finished, then working, then
by last activity, stable selection. NOT yet seen: how WhatsApp shows a .txt attachment.

2026-12-02 UTC bridge restarted for 1.0.155 with Eugene's approval ('Yes, restart now'), npm run bridge:restart: old
supervisor 50780, server 48896, whisper 53188 stopped; new supervisor 46420, server 56580, whisper 37552 --vad; loopback
healthz 200 after 1.6 s, tailnet healthz 200; capabilities chatShare true; mail ok, ok; one whisper-server. GET
/api/chat/list (40 recent chats, counts only): WhatsApp 37 chats share cap 65,536/65,536 bytes (text/caption),
Telegram 3 chats 4,096/1,024. Worktree share-article-text retired (.local archived to .local/worktrees, local and
GitHub branch deleted). NOT done: Eugene's first real article send on 1.0.155.

2026-12-02 UTC beta 1.0.155: worker share-article-text (72a9e47 + de887c4, merged d03d20a; dispatches
ctx_b11901ad551b and follow-up ctx_e24206f64db2): a web article sent to a chat = title, original link, blank line, its
text as chat Markdown (new shared app/src/chat-article.mjs used by bridge, app and demo: headings -> **bold** lines,
links 'words (url)', pictures dropped, tables one line per row; Beeper's messages send docs and local GET /v1/spec 5.0.0:
'Plain text and Markdown are accepted and converted to Beeper rich text'), HUD Desk line. Per-chat cap in UTF-8 bytes
(shareLimit on GET /api/chat/list; share() refuses over it with 413 'too long for this chat'): Beeper's
Chat.capabilities when sent, else mautrix connectors' MaxTextLength (WhatsApp 65,536, Signal 65,536, Slack 40,000,
Instagram/Messenger 20,000, X 10,000, LinkedIn 8,000, Telegram 4,096 / captions 1,024), Discord 2,000, Beeper/Matrix
24,000, else 4,000 (iMessage, Google Messages, unknown). The approved read-only GET /v1/accounts showed 5 accounts and no
capabilities keys, so the table applies today. Over the cap: title, link, 'The full text is attached as a file.', HUD
Desk line, with <title>.txt (text/plain added to the Beeper allowlist; POST /api/chat/share attach:true). Glasses review:
To, title, link, first ~200 bytes, '... + N more characters of article text', footer (over cap: the Attached line);
phone review: the whole message in a scroll box. Coordinator review found POST /api/chat/share read at most 64 KB while
a text may be 65,536 bytes (a long WhatsApp article would fail as 'bad request'); de887c4 reads that route up to
6 x 65,536 + 16 KB (JSON worst-case escaping) and answers 413 'too long for this chat' past it; other chat routes keep
64 KB. Coordinator read chat-article.mjs, the bridge diff and the glasses (German, Native, in and over cap) and phone
(360 px dark) renders. Worker: tsc OK, build OK, npm test 839 tests, 836 pass, 3 skipped by design. Eugene's first real
send (1.0.154, two sends: glasses then phone) is the entry below. Coordinator slip: after the upload a
stray 'npm run beta:update -- --help' (the script has no --help; it takes any text as the changelog) ran self-check,
build and an upload of 1.0.155 again; evenhub ls afterwards shows one 1.0.155 on beta, 560,657 B, with the right
changelog, so the repeat did not replace it. NOT done: bridge restart (new routes and caps; ask);
a real article send on 1.0.155 (stub Beeper only); how WhatsApp shows Beeper's rich text and a .txt.

2026-12-02 UTC Eugene's first real Send to a chat (1.0.154, WhatsApp self-chat): two sends of one paywalled web
article, the first from the glasses, the second from the phone (bridge log: each preceded by its own GET
/api/reader/share review fetch; chat list count 8 then 40), both delivered as title + link + HUD Desk line. Eugene:
"Shared a article but it only send the article link. Where is the text?" (1.0.154 sent a web article as its link by
design; the link is useless for a paywalled page). README bumped to beta 1.0.154 (60e1745). Worker share-article-text
(claude, dispatch ctx_b11901ad551b, task task_28e31f2e8d98): a web article sends title, link, the article text as
chat-friendly plain text and the footer; per-network text cap from Beeper/network docs (unknown network 4,000), over
the cap the text goes as an attached text file; review equals the sent text; non-link documents unchanged. NOT yet
seen: which share paths the Even WebView offers on the phone panel; how WhatsApp shows a .md with a caption.

2026-12-02 UTC bridge restarted for 1.0.154 with Eugene's approval ('Yes, restart now') via npm run bridge:restart:
old supervisor 33848/server 19756/whisper 38584 stopped, none left; new supervisor 50780, server 48896, whisper 53188
--vad; loopback healthz 200 after 1.6 s, tailnet healthz 200; capabilities chatShare true, readerExport true; mail
work and personal ok. Worktree share-to-chat retired (junction unlinked, local and GitHub branch deleted). NOT done:
Eugene's first real Send to a chat.

2026-12-02 UTC beta 1.0.154: worker share-to-chat (b97fd3b, merged; first dispatch ctx_942752ec4338 lost in an Orca
restart with a clean worktree, rerun ctx_a537283f8f5f): Reader document menu row 'Send to a chat…' (id 1122; <= 180 px
in all nine languages after the simulator cut the German row) -> Messaging list as a picker (own row 0, Filter by
Network, paging) -> review page ('To: <chat> [network]', exact message, attached file), click sends once per send id,
double-click cancels; phone document panel and glasses-picture sheet 'Send to a chat' (search recent chats, review,
Send once); the picture sheet shows only what works (no long-press hint; Share only where canShare takes files; Copy
picture only where ClipboardItem.supports('image/png'); Save on the PC). Bridge: GET /api/reader/share, POST
/api/chat/share {chatId, readerId, text, sendId} (the bridge reads the file from the library), POST
/api/chat/share-image (PNG <= 8 MB); token + private-host gate; once per sendId for 10 min; 'delivery uncertain' sends
are never repeated under the same id; nothing private logged; capabilities.chatShare. Beeper Desktop API attachments
(developers.beeper.com upload_base64 and messages send; local GET /v1/spec 5.0.0 on Beeper Desktop 4.3.366): POST
/v1/assets/upload/base64 then POST /v1/chats/{id}/messages with attachment; the allowlist grew by exactly those two
shapes (PDF, Markdown, PNG; 50 MB cap). Web article = title + original link (+ HUD Desk line when on); other documents
attach the PDF, else the Markdown as .md. Coordinator read the Beeper allowlist and share() code, viewed the German
native review (PDF) and phone document review and picture sheet (360 px dark). NOT done: bridge restart (new routes
and allowlist; ask); Eugene's first real send (no real Beeper send was made; stub transport only), how WhatsApp shows a
.md with a caption, which share paths the Even WebView offers.

2026-12-02 UTC bridge restarted with Eugene's approval ('You run it now') through the new npm run bridge:restart
(first real run): old supervisor 9740/server 38064/whisper 42424 and the startup pwsh 5956 stopped, none left
running; new supervisor 33848, server 19756 (Node report flags on), whisper 38584 --vad; loopback healthz 200 after
1.1 s, tailnet healthz 200; one whisper-server process; no crash log yet. Restart-on-crash is now live.

2026-12-02 UTC bridge-resilience merged (e911a33; scripts and bridge only, no app change, no beta): scripts/start.mjs
restarts bridge/server.mjs after an unrequested exit (2/5/15/30/60 s, reset after a 5 min run, gives up with exit 1
after more than 10 crashes or port waits in 15 min), one line per exit in .local/bridge-crashes.log (time, code in dec
and hex, uptime, restart number, last 20 output lines with token= scrubbed), server stderr kept on stderr, Node
diagnostic reports on fatal errors to .local/reports (newest 10); no restart after a stop signal or when the startup
script exits (HUD_DESK_PARENT_PID: Stop-ScheduledTask now stops the bridge); new bridge/lifecycle.mjs makes the server
leave through process.exit on IPC shutdown, a closed IPC channel or a stop signal, so whisper-server is stopped, not
orphaned. start-windows.ps1 keeps custom-output/error.log as .1 and retries a supervisor that fails within 30 s (twice
at most). scripts/restart-bridge.ps1 = npm run bridge:restart (-DryRun): refuses a port 8787 holder that is not this
checkout's supervisor tree (pid file, command lines, creation times against PID reuse) and a task that starts another
copy; stops the task and that tree only, starts the task, waits for loopback healthz (no proxy). Task name only in
scripts/windows-bridge.ps1. macOS LaunchAgent already KeepAlive. Coordinator read restart-bridge.ps1, windows-bridge.ps1,
lifecycle.mjs and the supervisor; after the merge tsc OK, npm test 808 tests, 806 pass, 2 skipped by design; private
scan unchanged; read-only dry run on the live tree listed supervisor 9740, server 38064, whisper 42424 --vad and their
pwsh/conhost parents only. Worker CI run 46865724574 (Windows): new tests passed; reader-delete fails there as on main
(temp-path alias). NOT live until the bridge restarts (asked Eugene); the first real restart kills the old server after
5 s (it has no IPC handler). The desktop shortcut %OneDrive%\Desktop\Restart HUD Desk Bridge.cmd now runs
restart-bridge.ps1. The 0xC0000409 cause is still unknown.

2026-12-02 UTC worklog-move merged (18b69f4, branch point bca2395; no main commits after it): the CLAUDE.md "Current
work" log moved here unchanged (coordinator re-checked: the old log after its heading line equals this file from byte
909 to the end; CLAUDE.md policy part unchanged except the Updated stamp); CLAUDE.md 309,304 -> 6,494 chars (CRLF) with a
"Current state" block; AGENTS.md, docs/store-listing-task.md and docs/super-app-task.md re-pointed here; npm test 788
tests, 786 pass, 2 skipped (worker). Coordinator also fixed CLAUDE.md line 11 (a TAB had replaced 't' in 'the bridge PC'
since the 2026-11-30 scrub) and updated Current state (Eugene's 1.0.153 share try happened: the picture sheet offered no
Share, long-press did nothing, Save on the PC worked; handled by share-to-chat). The coordinator's release scripts
(outside the repo) now write here. NOT done: none of the moved entries edited.

2026-12-02 UTC the pc-settings Claude session asked (Orca dispatch msg_e58864732074, 'on Eugene's instruction') to move
the CLAUDE.md work log to docs/worklog.md via a fresh session. Coordinator measured CLAUDE.md 309,304 chars (3,655
lines; policy 4,992, log 304,312; 405 commits) and asked Eugene: 'Yes, via a worker'. Worker worklog-move (claude,
dispatch ctx_c5bc8b29bad5, task task_e75301bc27e0): byte-for-byte move, 'Current state' block (<= ~1,500 chars),
re-point logging instructions, CLAUDE.md under 10,000 chars.

2026-12-02 UTC Eugene: 'yes' to restart-on-crash, and 'add a cmd to my desktop so i can manually do it'. Worker
bridge-resilience (claude, dispatch ctx_44354f5c3d02, task task_6693e09c1850): scripts/start.mjs restarts the server
after a crash (backoff, cap ~10 in 15 min), .local/bridge-crashes.log with exit code and the last output lines, Node
diagnostic reports on fatal errors, start-windows.ps1 rotates its logs and retries a fast supervisor exit (the task's
own restart never fires: conhost reports 0), scripts/restart-bridge.ps1 + npm run bridge:restart (ownership checks,
healthz wait, -DryRun). Desktop shortcut made by the coordinator (outside the repo): %OneDrive%\Desktop\Restart HUD Desk
Bridge.cmd runs scripts/restart-bridge.ps1 when it exists; until then it starts the task only when nothing listens on
8787 (run once with the bridge up: reported 'already running', nothing changed). Bridge restart needed after merge (ask).

2026-12-02 UTC (bridge PC local 03:00) BRIDGE DOWN after Eugene's reboot at 02:52 local: the logon task started the
supervisor at 02:52:44; the server exited 3221226505 (0xC0000409, a native fast-fail) 7 s later, after printing its
listen line; supervisor and start-windows.ps1 exited and nothing restarted it (task Ready, last result 0); no Windows
crash record for node; stderr empty. Not reproduced: an isolated probe of the Reader watcher (realpath + fs.watch
recursive) on the new %OneDrive%\Documents Personal\HUD Desk Reader folder survived 20 s. Cause unknown (boot-time
OneDrive/Orca state suspected, unproven). Direct internet through the exit node is still down after the reboot (Google
times out direct; the 127.0.0.1:18889 proxy works), so Email stays unavailable even with the bridge up. Worker
share-to-chat (dispatch ctx_942752ec4338) was lost in the Orca restart with a clean worktree; restarted as dispatch
ctx_a537283f8f5f on the same worktree. Bridge started with Eugene's approval ('Yes, start it now', 03:17 local):
supervisor 9740, server 38064, whisper 42424 --vad, up 60 s+, local and tailnet healthz 200. Clue: the crashed start never
printed 'Local speech engine ready'. The restarted worker stopped once on 'API Error: Connection lost mid-response'
(flaky network); told to continue (msg_e249a839f713).
Direct internet back at ~03:20 local (Google answers direct; git push works). Email OK: accounts work and
personal ok; Inbox page 0 8 rows each (work loading for ~6 s first). NOT done: a supervisor restart-on-crash fix (the
start script and Task Scheduler leave the bridge down after a crash; the task reports result 0); cause of the crash.

2026-12-02 UTC GitHub release v1.0.145 PUBLISHED (Eugene chose 'Testers + public releases'): tag v1.0.145 at
6172951 (the 1.0.145 release commit), marked Latest (google-client no longer Latest), asset hud-desk-1.0.145.ehpk = the
exact uploaded package (482,433 B, sha256 7a31af97...a635; the public download re-hashed equal). A rebuild of 6172951 is
not byte-identical (CRLF checkout 482,276 B, LF 481,702 B; the packer is deterministic, so the Nov 30 working files
differed, likely line endings); its 5 dist files scanned clean (only match: the bridge-address placeholder). The first
create hit a proxy drop (127.0.0.1:18889 refused; the ssh proxy was back seconds later) and left a draft; the asset was
uploaded to it and it was published. README: public 1.0.145, beta 1.0.153, Testing group via quietsignal.apps@gmail.com
(Even account email), a release per public version (06a59e1). Rule from here: when Even Hub approves a public version,
publish GitHub release v<version> with the uploaded .ehpk and its notes; betas stay off GitHub.
Eugene's Reader folder moved (his request): %OneDrive%\Documents Personal\HUD Desk Reader through POST
/api/reader/settings (created, watching, source phone; no restart); exports default to %OneDrive%\Documents
Personal\HUD Desk exports next to it (GET /api/reader/exports source default). His one saved export (.md, 10,499 B)
moved there from the old exports folder; the old Reader and exports folders are empty and left in place.

2026-12-02 UTC PUBLIC: Even Hub approved v1.0.145 (Eugene's portal screenshot: 'Your project is Live', current version
v1.0.145 Public, uploaded Nov 30; listing views 565, installs all time 56, current 44, weekly active users 7, weekly
return 14.29 %, median use 1.17 min/user/week, likes 2, 152 versions). Beta is 1.0.153. Eugene asked about GitHub
releases with the newer builds for people who want the latest and Even Hub's 'Upload a build': that button uploads
versions of HIS app in his developer portal; the CLI says each account has a namespace, so another account cannot
upload com.eugene8080.orcaglass (they would rebuild from source under their own id). The way to give others the
latest beta is the Testing group (evenhub testers add <email>; Even app > Me > Beta tester). GitHub Releases today: only
google-client (shown as Latest). Asked him before any public release.

2026-12-01 UTC beta 1.0.153: worker sharing (61a2d7e, merged): Reader card share icon -> panel (footer 'Converted on Even
G2 with HUD Desk · <site>' on by default, remembered; Share -> clipboard -> copy command -> selectable text box; Save on
the PC); new bridge/reader-export.mjs: GET/POST /api/reader/exports, POST /api/reader/export (.md, 4 MB) and
/api/reader/export-image (PNG only, 8 MB), behind the token + private-host gate; folder = phone choice, else
config reader.exportFolder, else 'HUD Desk exports' next to the Reader folder; refused inside the Reader folder before
creation and rechecked before each write (validateReaderFolder checks too); exclusive create, ' (2)' suffix, no title in
the log; /api/reader/doc returns url for links. Glasses picture (app/src/glasses-shot.ts, 1152x576 PNG over the strip
scene, '[>_] HUD Desk' mark, private-content warning on Coding/Email/Messaging/AI Chat). Mail signature (Settings >
Email accounts, off by default, put into the body at review, once per draft). Settings > Help > Diagnostics line shows
what the WebView offers and the last share path. No glasses long-press Share row. Coordinator read reader-export.mjs and
the server wiring, viewed the share panel, glasses picture sheet, mail signature switch (360 px dark/light) and one PNG.
32 new strings x 9 languages are agent translations. NOT done: bridge restart (export routes, doc url; ask), Eugene's
first share try (which path the Even WebView takes is unverified).
Bridge restarted with Eugene's approval (2026-12-02 UTC, 'Yes, restart now'): old supervisor 134500/server 124948/whisper
92556 (ownership checked; supervisor, server and conhost still running 3 s after Stop-ScheduledTask, killed); new supervisor
160668, server 38740, whisper 142020 --vad; local and tailnet healthz 200; readerExport true; GET /api/reader/exports 200:
source default, %OneDrive%\HUD Desk exports (next to the Reader folder, not made until the first save). Nothing written.
Worktree sharing retired (branch never pushed; local branch deleted).

2026-12-01 UTC Eugene asked whether the Reader document sharing was built: no, only queued in TODOS.md (e1c464b).
Worker sharing (claude, dispatch ctx_594e67e8937d, task task_ae982589d2d6): Reader export via share sheet / copy / save on
the PC (export folder outside the watched Reader folder; optional HUD Desk footer, on by default), a PNG of the glasses
screen, optional mail signature (off by default, in the reviewed body). Web Share and clipboard in the Even WebView are
unverified: the worker adds a Settings > Log diagnostic. Export route needs a bridge restart after merge (ask).

2026-12-01 UTC beta 1.0.152: worker session-filters (bdfbb05 + b2bfef3, merged): Sessions filter All / Orca Panes /
Unattached (saved values unchanged; zh/ja/ko 独立/獨立/독립; ja 'All' = 全て to stay at 47 of 48 bytes), 'All agents';
no divider/placeholder option in any phone select (Android drew a radio for them); rows '[repo/worktree/Agent]', worktree
shortened first with '...' (native fits '[orca-glass/phon.../Claude]', Terminus whole); bridge/workspace-label.mjs names
unattached folders from Orca's worktrees (their worktree id, so the picker groups them with the panes), git commondir,
Orca's orca-worktree-removals.json or settings.workspaceDir layout, else the folder; transcripts over 64 MiB (Claude,
Codex, local CLI, Pi) read from their last 64 MiB at the first whole record, identity from the head, absolute [Image N]
offsets; phone glasses strip draws row 0's range. Worker also fixed the store fixture's ?prefs/?lang seeds (broken since
1.0.148). Coordinator read the tail-read and label code, viewed phone filters/strip and native/Terminus de renders.
German 'Orca-Bereiche' shares 'Bereich' with 'Arbeitsbereich' (agent translation). NOT done: bridge restart (labels and
the long-transcript fix need it; ask), Eugene's G2 check.
Bridge restarted with Eugene's approval ('Yes, restart now'): old supervisor 44980/server 159800/whisper 36332 (ownership
checked; supervisor, server and conhost still running 3 s after Stop-ScheduledTask, killed); new supervisor 134500, server
124948, whisper 92556 --vad; local and tailnet healthz 200. Read-only: the coordinator row reads claude-transcript again
(465 messages, 250,787 chars, limited, 0.6 s; was terminal-buffer 1,125 chars); unattached rows of retired worktrees now
labelled 'orca-glass / <worktree>'. Worktree session-filters retired (local and GitHub branch deleted).

2026-12-01 UTC Eugene on 1.0.151 (phone screenshots): rename the session origin choice to All / Orca Panes / Unattached
(glasses and phone), 'All Coding Sessions' -> 'All agents', Android's select picker draws a radio for the divider
option, unattached rows from a child worktree show the worktree folder ('phone-lists') instead of repo + worktree, and
the coordinator session shows little or nothing on the G2. Cause of the last (read-only check): its Claude transcript
is 83 MB; bridge/conversation.mjs refuses transcripts over 64 MiB, so the row falls back to terminal-buffer (about
1,100 characters, whatever the terminal screen holds at that moment, so it comes and goes). Worker session-filters
(claude, dispatch ctx_4aec90b93e73, task task_846c07ab1f47): all five, incl. tail-reading transcripts over the limit
with absolute offsets. Bridge restart needed after merge (ask). Transcript retention facts: ~/.claude/projects 809
files 3.8 GB back to 2026-09, ~/.codex/sessions 388 files 2.0 GB back to 2026-10; cleanupPeriodDays not set.

2026-12-01 UTC beta 1.0.151: worker phone-lists (979da00, merged fec9e7d; app only, no bridge restart): phone Home cards
Sessions, Mail and Chats show the rows of the glasses' last list page per module (same filter, page, order, marks, right
column, cursor row marked, range chip; follow page/filter/refresh/cursor) and a tap opens the row through the list's own
glasses click handler (keyed: a refreshed list opens the right row or says it has gone); Sessions, Usage, Labels, Mail,
Networks and Chats collapse (phone pref 'phone-closed', open by default); Recent AI chats trash icon with in-place
Yes, delete / No (POST /api/ai/chats/<id>/delete; a chat open on the glasses returns to the AI Chat list). Seven new
strings are agent translations. List cards sit above the filters (worker's choice). Coordinator viewed the 360 px dark
and light renders (archived to .local/worktrees/phone-lists/). Worktree phone-lists retired (removed through Orca, junction
unlinked, local and GitHub branch deleted). NOT done: Eugene's phone check.

2026-12-01 UTC coding-reflow follow-up merged (59be3ca, bridge only): Orca's reported pane columns when available, else
the wrap width estimated per block from continuation pairs (a 109-char outlier no longer sets it); list items and
deeper paragraphs joined at their text column, markers kept. Bridge restarted with Eugene's approval: new supervisor
44980, server 159800, whisper 36332 --vad; healthz 200. Live re-measure: terminal-buffer agent 63% -> 47% -> 3% (1 left:
a 240-char line, a real break), transcript user 8%, transcript agent 0%. Worktree coding-reflow retired. NOT done: G2
check of a Coding session in Terminus/Scientifica.

2026-12-01 UTC coding-reflow merged (4104feb; bridge only: conversation.mjs, orca.mjs, new unwrap-text.mjs shared with
mail-text/reader-text; no app change, no beta): terminal-buffer rows rejoined by pane width, user-turn prose rejoined
conservatively; lists, code, menus, [Image N] rows, latest-response offset and hanging indent kept. Synthetic breaks
4/5 -> 0 (80 cols), 2/3 -> 0 (120), 3/4 -> 0 (118-col brief). Coordinator viewed before/after (Terminus, Scientifica).
735 tests, 734 pass, 1 skipped. Bridge restarted with Eugene's approval: new supervisor 159672, server 136076, whisper
159292 --vad; healthz 200. Live re-measure: transcript user turns 28% -> 8% broken, transcript agent 0%, terminal-buffer
agent 63% -> 47% (20 of 21 in ONE session: buffer max line 109 while rows wrap at 71-81, so the width inference failed;
wrapped list items not joined). Follow-up sent to the worker (width per block or Orca columns; list continuations).
NOT done: G2 check.

2026-12-01 UTC Eugene asked (phone page): delete AI chats from the phone; Coding: pick sessions from the phone (list =
the glasses' current page only) + collapsible Sessions and Usage; Email: collapsible Labels + pick threads (glasses page
only); then Messaging: collapsible Networks + pick chats. Worker phone-lists (claude, dispatch ctx_b0cfe66089f0, task
task_f4393deb4206; Messaging as follow-up). Tap = open on the glasses (as Reader/recent AI chats do); delete uses the
existing POST /api/ai/chats/<id>/delete with a Yes/No confirmation; collapse state remembered, default open. App-only
expected (no bridge restart).

2026-12-01 UTC Eugene: 'A lot of the fonts are not using the full width' = the Coding reader, small monospace and
proportional fonts (asked). The app wraps at full width (fineLayout 574 px); the TEXT arrives broken. Live /api/history,
56 sessions, counts only (long line >= 40 chars, no closing punctuation, next line lower case, outside code): transcript
agent turns 0/5,974 broken; terminal-buffer agent turns 34/54 (63%) at the pane width (77, continuation indent 2);
transcript user turns 582/2,081 (28%; pasted text and briefs wrapped ~70-120). Worker coding-reflow (codex, dispatch
ctx_c2034fa4f757, task task_7dae7213d15d): rejoin terminal rows by pane width, conservative unwrapPlain-style rejoin of
user prose, keep markers/images/menus. Bridge restart needed after merge (ask).

2026-12-01 UTC website LIVE with the 1.0.150 phone pictures: pages run 46659081417 first failed (deploy-pages 'No
artifacts named github-pages' right after a successful upload; the artifact existed, 391,966 B), re-run of the failed
job succeeded; live phone-companion/-setup/-ai-chat match site/img/phone byte for byte, sizes 1204/552/639. Worktree
site-phone retired (.local archived to .local/worktrees/site-phone, junction unlinked, branch deleted).

2026-12-01 UTC site-phone merged (f0b0017): six phone pictures recaptured from 1.0.150 (store fixture --phone, localhost
only, scripts/phone-shots.py, procedure in docs/website.md): store/screenshots/phone-*.png dark+light and the three
site/img/phone pictures (width/height, alt text). Coordinator viewed the three site pictures (1.0.150, strip aligned,
sample data, masked key). Pushed to main = Pages deploy. Worker found: the phone 'On your glasses' strip leaves out
row 0's range '1-7 of 7' that the glasses draw (not fixed).

2026-12-01 UTC Eugene chose ONE website change: new phone pictures (not the email/theme/Reader text). The store phone
pictures (1cc8efa) show 1.0.146 and the pre-1.0.149 glasses-strip overlap, so worker site-phone (claude, dispatch
ctx_2d1425d6750f, task task_8d40c8a1910c) recaptures all six from the current build and swaps the three site/img/phone
pictures (width/height, alt text). Then merge + push to main = Pages deploys (pages.yml on site/** changes).

2026-12-01 UTC worktrees retired (Eugene asked): mail-filter-fix, reader-folder, imap-connect (each merged into main and
clean; never pushed to GitHub); reader-folder .local archived to .local/worktrees/reader-folder (the others had none);
git worktrees pruned, local branches deleted; main app/node_modules 21 entries before and after. Their empty folders
stay locked by Orca (orca worktree rm: 'open in another program'; no terminals there): clear after an Orca restart or
from the sidebar. Website: last deploy d6f14a2 (pages run 2026-12-01 03:57 UTC, success); site/ unchanged since 296bb04,
so it lacks the phone redesign pictures (store has new dark and light ones), Light/Dark/System, guided mailbox connect
(Gmail sign-in, Yahoo/AOL/iCloud/Fastmail) and the Reader folder setting. Asked Eugene before changing it.

2026-12-01 UTC Eugene: 'just skip outlook for now' (TODOS.md queued item 2 updated) and 'I am unable to find any app
password field anywhere in Yahoo! security'. Yahoo: the app-password generator depends on 2-step verification and
Yahoo's eligibility (account age, recognized browser); his page shows 2-step verification off. OAuth fallback needs
Yahoo's commercial mail-access review (form; outward, his call). Waiting on Eugene.

2026-12-01 UTC Microsoft (Graph) app registration BLOCKED on a directory: Eugene made quietsignal.app@outlook.com (no s;
signed in in Chrome Profile 5, exit IP checked). entra.microsoft.com signs in through the organizations endpoint, so it
opens his work directory (Global Administrator) and never the Outlook account; a personal account cannot own an app
without a directory. Eugene chose a new free Quiet Signal directory: Entra Manage tenants > Create shows 'Customers must
own a paid license to create Microsoft Entra Workforce tenant' and needs an Azure Subscription + Resource group; the
work directory has no subscription. Wizard closed, nothing created (3 tenants as before; External tenants cannot host a
personal-account app). Asked Eugene on Telegram: Azure free account on the Outlook account (he enters the card) or wait.

2026-12-01 UTC imap-connect diagnostics merged (9f834da; scripts/mail-connect-imap.mjs + tests only, no app change, no
beta): a failed check prints the server reply redacted (password, spaced form, base64 LOGIN/PLAIN forms, address; 200
chars), the character count after removing spaces, a 16-letter hint for Yahoo/AOL, and a normal-password warning. Eugene:
Yahoo's Security page shows no Create app password (2-step verification off; this browser listed as an unrecognized
device in Vancouver = the PC's exit); Yahoo's help limits app passwords to browsers signed in for several days.

2026-12-01 UTC Eugene's first live Yahoo run (beta 1.0.150 command): 'IMAP sign-in failed'. Checked: TLS to
imap.mail.yahoo.com:993 ok; Yahoo offers AUTH=PLAIN/XOAUTH2/OAUTHBEARER; the tool sends user = full address, pass = the
entered password, so Yahoo refused the credentials (likely the normal password or an incomplete copy; Yahoo's reply text
is hidden by the tool). Follow-up to worker imap-connect (ctx_7673aa4ab646): print Yahoo's reply redacted (password,
base64 AUTH forms, address), the character count (Yahoo app passwords are 16 letters), a normal-password warning.
Eugene to retry with a fresh app password. Microsoft: Eugene chose a new quietsignal.apps@outlook.com account (he creates it).

2026-12-01 UTC beta 1.0.150: worker imap-connect (a30d3f1, merged): npm run mail:connect -- --provider
yahoo|aol|icloud|fastmail|imap (hidden app-password prompt, IMAP login + SMTP AUTH check without sending, password alone
in .local/mail/<account>-password.txt with private ACL, config.local.json merge), Windows/macOS setup menu step, phone
Email accounts 'Add a mailbox' row (nine languages), Yahoo folder names/search compatibility; tests use a loopback TLS
stub only. NOT done: Eugene's live Yahoo test (run the command, then a bridge restart). Microsoft: Eugene chose Graph and
signed in to outlook.live.com in Chrome Profile 5; app registration next.

2026-12-01 UTC Yahoo Mail: today only generic IMAP/SMTP (docs/email-providers.md rows for Yahoo and AOL; manual password
file + config.local.json block + restart; never tried with a real Yahoo account; no categories). Eugene chose a guided
connect then a test: worker imap-connect (codex, dispatch ctx_7673aa4ab646, task task_0a70396acd37): npm run mail:connect
-- --provider yahoo|aol|icloud|fastmail|imap (hidden password input, login + SMTP AUTH check, private password file, config
merge), setup-script step, phone 'Add a mailbox' row, Yahoo folder specifics. Then Eugene's live Yahoo test.

2026-12-01 UTC beta 1.0.149: worker reader-folder (5ec01ae, merged clean on top of 1.0.148; report
reader-folder/.local/reader-folder-review/report.md): GET/POST /api/reader/settings carry the folder (path, exists,
watching, count, source, suggestions, accepted types), saved in .local/reader/settings.json over config.local.json;
bridge/reader-folder-settings.mjs validateReaderFolder refuses relative/malformed paths, drive/volume roots, admin
shares, system and program folders, the profile root and its ancestors, AppData/Library, dot-folders, the repo and its
ancestors, links/junctions, unreadable paths, files, missing folders unless create (parent must exist); watcher switch
keeps library items. Phone Reader card + Settings > Reader: path chip with Copy, types, count, Change folder sheet.
Native glasses mirror: right column right-aligned on the same row. Coordinator read the validation code.
714 tests, 713 pass, 1 skipped by design (after the release edits); beta 1.0.149 CLI verified 534,320 B; prototype build
restored. Bridge restarted with Eugene's approval: new supervisor 12692, server 146596, whisper 140544 --vad; healthz 200;
GET /api/reader/settings folder exists, watching, 0 files, source config, accepted .pdf .txt .md .markdown. NOT done:
his phone check.

2026-12-01 UTC beta 1.0.148: worker mail-filter-fix (fd5e314, merged): bridge listThreads skips unknown account/label ids
(ignored[] in the answer; malformed input still 400; falls back to Inbox), the app prunes stale mail/chat/agent/workspace
ids when lists arrive and resets to Inbox with a one-line note, Demo mode uses its own preferences namespace (the user's
prefs are never written by the demo). Regression test reproduces the demo on/off case.
Tests after the release edits (708: 707 pass, 1 skipped by design); beta 1.0.148 CLI verified 528,645 B; prototype build
restored. Bridge restarted with Eugene's approval: new supervisor 143532, server 150648, whisper 25808 --vad; healthz 200;
the stale filter 'home:INBOX,work:INBOX' now answers 200 with ignored ['home:INBOX']. NOT done: his phone check.

2026-12-01 UTC BUG: Eugene sees 'Email unavailable' on 1.0.147. Live check: /api/mail/accounts 200 (work, personal ok, gmail);
every app GET /api/mail/threads answers 400. Cause (most likely): the demo (app/src/demo.ts mailboxes work + home) wrote
its mailbox/label picks into the real prefs (mail-labels, mail-accounts); the 1.0.147 demo switch restores only the
pairing, so the filter names 'home' and bridge/mail.mjs accountOf() refuses the page. Urgent worker mail-filter-fix
(codex, dispatch ctx_9edb9e7fb4a2, task task_99e341b13b31): bridge skips unknown ids (ignored[]), app prunes stale ids
and resets to Inbox, demo gets its own prefs namespace / restores all prefs, same pruning for chat/agent/workspace
filters. Next: release + bridge restart (ask).

2026-12-01 UTC Eugene asked where to drop Reader files and to see/change the folder from the app. Answered: reader.folder =
%OneDrive%\HUD Desk Reader on the bridge PC (empty now; subfolders read to depth 10; also reachable from the phone's
OneDrive app), types .pdf .txt .md .markdown. Worker reader-folder (codex, dispatch ctx_b1c7926bef9f, task
task_9053eb155d03): folder in GET/POST /api/reader/settings (saved in .local/reader/settings.json, strict validation
refusing system/profile/dot/repo folders and links), phone Reader card + Settings > Reader showing the path (copy), types,
count and a Change folder sheet; also fix the Home glasses mirror (approximate Native text) drawing the right column over
the titles and wrapping it. Bridge restart needed after merge.

2026-12-01 UTC old branches deleted on GitHub (Eugene: 'delete the old branches too'): 13 worker branches, each checked to be an
ancestor of origin/main first (no open PRs): eugene8080/chart-labels, chat-module, chat-voice, ci-fix, local-agents,
mail-imap, reader-highlight, relay, setup-mac, setup-win, style-lab, super-app-ui, and super-app-bridge. GitHub and the
local checkout now have only main (plus the google-client release tag). Policy from here: delete a worker branch on
GitHub when its worktree is retired.

2026-12-01 UTC worktrees retired (Eugene asked): style-lab and website removed through Orca (worktree rm --force --delete-branch;
.local archived to .local/worktrees/<name>/; servers 8810/8797 stopped with them); tailscale serve --https=8446 off (only
:8443 bridge remains); ci-fix and gmail-signin: files and git registration gone, local branches deleted (git branch -d),
but their empty folders stay locked by Orca and Orca still lists them; gmail-categories and native-page-shift empty folders
removed. Orca's '3 discovered worktrees' (chat-voice, local-agents, ai-chat-module) are not on disk or in git; Orca
remembers them (their origin branches still exist; kept). Both clear after an Orca restart or from the sidebar. main
app/node_modules intact (21 entries). The style lab stays on main in design/style-lab.

2026-12-01 UTC beta 1.0.147: phone-page worker (1cc8efa on eugene8080/style-lab, merged; report
style-lab/.local/phone-parity/report.md, side-by-side pairs in .../phone-parity/pairs/): Demo mode switch with a saved
pairing slot (byte-for-byte restore + reconnect; Save while in demo leaves demo; older demo without a slot returns to the
pairing form); parity with the lab: legend, live 'On your glasses' strip (pixel fonts and pictures exact, native text
approximate; Settings > Glasses preview), module icons, green value chips, collapsible AI Chat providers, Email accounts
(provider tag needs a bridge restart: /api/mail/accounts now sends provider), Messaging networks, Help, recent AI chats,
pairing help 'Where is my code? npm run pair' + website setup link, Reader actions in one row (Delete beside the title:
in the row Text+Claude+Codex needed 337 of 312 px at 360; AI model shown as muted text as in the lab). Coordinator
checked home-coding-dark pair and the Reader before/after. QR pairing page proposed in the report, not built.
702 tests, 701 pass, 1 skipped by design (after the release edits); beta 1.0.147 CLI verified 526,788 B; packed dist scanned
clean; prototype build restored. Bridge restarted with Eugene's approval: old supervisor 120544/server 133480/whisper 134484;
new supervisor 148496, server 152908, whisper 149280 --vad; local and tailnet healthz 200; /api/mail/accounts: work and
personal ok, provider gmail. NOT done: his phone check.

2026-12-01 UTC Eugene on 1.0.146: 'Try the demo' cleared his pairing (pairing code re-sent to his Telegram via claude_notify,
not printed); missing vs the lab: glasses strip, module tab icons (plain text), value chips not shaded/coloured,
AI Chat providers not collapsible, Email accounts card; and 'where do users find the pairing code without AI'. All sent
to the phone-page worker (follow-ups of ctx_e63b66853577): demo as a toggle that saves and restores the pairing, live
glasses strip over a scene, icons, chips, collapsible providers, Email accounts card, a 'Where is my code? npm run
pair' line; a PC-side pairing page/QR proposed only. Next beta 1.0.147.

2026-12-01 UTC beta 1.0.146: phone page restyle (style-lab worker, f5cdc09, merged with the lab design/style-lab): D Lens
tokens (Eugene's dark and light sets), HD Mono = IBM Plex Mono variable subset to woff2 (20,672 B; renamed for the OFL
'Plex' reserved name; OFL in FONT-LICENSES.txt), Settings > Appearance Light/Dark/System first (local storage
'phone-theme', default System, nine languages; 'Following your phone: Dark/Light' shows what the WebView reports).
Light text shades for error #b3261e and warning #8a5300 (his #ff5f56/#ffb000 kept for dots). Worker's fixture check:
216 views (360/412 px, nine languages, both themes) without overflow, target under 44 px or text under 4.5:1. Package
482,276 -> 507,103 B (worker). Phone store pictures recaptured (dark + -light); site/ untouched (ask Eugene first).
678 tests, 677 pass, 1 skipped by design (after the release edits); beta 1.0.146 CLI verified 506,901 B; packed dist scanned
clean; prototype build restored. App-only, no bridge restart. NOT done: his phone check (and whether System follows his
phone's dark mode in the Even WebView); tailnet share :8446 for the lab still on (turn off when he is done).

2026-12-01 UTC Eugene chose D Lens for the phone page (dark, compact, Lens green #5fd38d, IBM Plex Mono heading 650 + body, base
14.5 px ratio 1.22: 12/14.5/17.5/21.5, pad 12, gap 8, row/tap 44, radius 14/8; tokens pasted in chat) and wants a
Light/Dark/System choice in the app. Sent to the style-lab worker (follow-up of ctx_355a86ac8c00): restyle the real phone
page with D's component rules, light = the lab's D light set, Appearance setting (default System, prefers-color-scheme;
fallback Dark if the Even WebView does not report it), Plex Mono variable from .local/font-src converted to a subset
woff2 and renamed (OFL Reserved Font Name 'Plex'), nine languages, no overflow at 360/412, recaptured phone store
pictures; site/ untouched until Eugene confirms.

2026-12-01 UTC style lab keyboard control (00b2d74 on eugene8080/style-lab, pushed branch): Tab order, radio groups with one
tab stop and arrow selection, native range sliders (Shift x10, PageUp/Down, Home/End), font comboboxes (arrows apply
live, type-ahead, Enter opens, Esc cancels), quick keys 1-4/T/C/[ ]/R/? (not while typing). Verified with key presses in
Orca's browser (PC and 390 px). Rule slip reported by the worker: its type-ahead test landed on two Google fonts (Exo 2,
Rajdhani), so Orca's browser made two fonts.googleapis.com requests WITHOUT the verified proxy route (global rule:
agent browsers verify the exit IP first). Eugene told. Not done: his own Bluetooth keyboard check.

2026-12-01 UTC style lab round 3 (eugene8080/style-lab 34dfec6 accents, aa8fec9 fonts; branch pushed, not merged): D's accent
presets were all near-white in dark (preset table, not the swatch code): now Lens green/Teal/Blue/Violet/Coral/Amber per
theme + neutral Ink/Graphite, live contrast check (lowest 4.8:1 light, 7.6:1 dark). Three searchable font pickers
(Heading, Body, Glasses values): system stacks; 17 G2 fonts drawn pixel-true on canvas from the app's glyph tables
(1x/2x/3x, headings and values only); local OFL outline fonts copied (Plex Mono, Roboto Mono, Chivo Mono, Doto, Chakra
Petch, Departure); Eugene's Garmin editor FONT_GROUPS (55) and a UI-sans group loaded from Google Fonts on demand in the
LAB only. Sweep: monospace body fonts at 16 px spill at 360 px; UW ttyp0 8x15 at 2x spills in C. Eugene notified on
Telegram. Waiting for his pick.

2026-12-01 UTC style lab round 2 (8aaafba on eugene8080/style-lab, pushed branch; follow-ups after Eugene viewed it on his
phone): text size sliders per direction (base 12-18 px, ratio 1.10-1.40, per-step overrides, presets incl. today's
app = body 15/title 18/notes 12/labels 13/numbers 20 px measured from store/screenshots/phone-*.png), phone view (one
frame, Fit/360/412, controls in a bottom sheet), see-through glasses preview (transparent native captures over our
own SVG scenes Office/Cafe/Street/Plain dark, scrim tuned to 4.5:1), D light softened (green tint selections, light
green chips). Tap targets stay 44 px at all sizes. Eugene notified on Telegram. Waiting for his pick.

2026-12-01 UTC Eugene away from the PC asked for a phone link to the style lab: tailscale serve --bg --https=8446
http://127.0.0.1:8810 (tailnet only; :8443 bridge entry unchanged); check 200; link sent to his Telegram via
claude_notify. Turn off when the design is chosen: tailscale serve --https=8446 off.

2026-12-01 UTC style lab ready (worker style-lab, claude, dispatch ctx_7c1cca170644; d8f14a0 on eugene8080/style-lab, branch
pushed, not merged; report style-lab/.local/style-lab/report.md): design/style-lab with HUD Desk's Home and Settings
from invented data at 360 and 412 px in four directions (A Phosphor terminal, B Grouped cards light/dark, C HUD panels
magenta/green/amber, D Lens = worker's proposal: grouped rows and segmented controls, the glasses' green and pixel font
only on values the glasses also show), live controls and a CSS/JSON token export; checks: 4 type sizes, tap targets >=
44 px, 20 px chevrons, WCAG AA. Served at http://127.0.0.1:8810/ (Orca tab 'Style Lab Server 8810'), opened in
Eugene's Chrome. Font candidates needing his OK to download: Inter, IBM Plex Sans, Space Grotesk, JetBrains Mono (OFL).
Waiting on his choice; then a worker ports the tokens and component rules into app/ (phone page only).

2026-12-01 UTC gmail-signin merged and pushed (b34b6cf, merge c1d0082; GitHub accepted: no client id/secret in the pushed
commits). npm run mail:connect: downloads the google-client release file (follows GitHub's redirect) into
.local/google-oauth-client.json with a shape check, loopback 127.0.0.1 random port + PKCE + state, offline consent for
gmail.modify, saves the token with its issuing client, profile check, config entry; optional step in both setup
scripts; Google calls refuse redirects. Eugene's mailboxes keep mail.oauthClientFile (the old client). 668 tests, 667
pass, 1 skipped by design. Bridge restarted with Eugene's approval: old supervisor 125160/server 120612/whisper 122468 (two
short-lived orca.exe children had exited); new supervisor 120544, server 133480, whisper 134484 --vad; local and tailnet
healthz 200. NOT done: his first live mail:connect.

2026-12-01 UTC Google client handling changed (Eugene, after reading another AI's review: the repo is public, so GitHub
secret scanning may report a committed secret to Google, which may disable it): the client stays OUT of the code.
Release 'google-client' published (tag on main, not marked latest) with asset hud-desk-google-client.json (the Desktop
client file; download checked 200, 397 B; values never printed). The gmail-signin worker (follow-up to
ctx_d432abd52719) rewrites its branch so no commit holds the id/secret, and the bridge/setup download the asset into
.local/google-oauth-client.json with a shape check; rotation = replace the asset. Eugene does NOT need to use the
GitHub 'allow secret' links.

2026-12-01 UTC CI green on main again (ci-fix d36b9b9 merged 898bf95; run 46574179050 passed macOS + Windows; cause: temp
path aliases on the runners). gmail-signin (16eb3e3) merged locally but GitHub PUSH PROTECTION refused it (Google
OAuth client id + secret in bridge/gmail-client.mjs); local main reset to origin/main (--keep; nothing lost, the
branch holds it). Eugene chose 'Allow it once on GitHub': he opens the two unblock links from the push error, then
the coordinator re-merges and pushes. Eugene: ask him before any further website change. Phone page redesign: he chose
an HTML style lab (worker style-lab, claude, dispatch ctx_7c1cca170644, task task_65699dbccba0: design/style-lab with
the real phone screens, 3-4 directions incl. phosphor terminal and grouped cards, live font/accent/density controls,
token export; no app change).

2026-12-01 UTC WEBSITE LIVE: https://eugene8080.github.io/hud-desk/ (Eugene had the website worker turn on GitHub Pages,
workflow source, HTTPS; coordinator merged d6f14a2 and pushed; pages run 46572228047 succeeded; index and
privacy.html 200; worker recorded it in docs/website.md e925120). Google sign-in app PUBLISHED: Branding home page
https://eugene8080.github.io/hud-desk/, privacy .../privacy.html, terms .../privacy.html#terms-of-use, authorized
domain eugene8080.github.io (saved, reloaded); Audience: In production, External, unverified, 0/100 user cap (Google
shows 'Your app requires verification'). Workers started: gmail-signin (codex, dispatch ctx_d432abd52719,
task task_b021a7f56dcc: HUD Desk client as the bridge default, old tokens keep their client, npm run mail:connect,
setup scripts, docs) and ci-fix (codex, dispatch ctx_6d64820c9df2, task task_fb6cd8966150: the GitHub Actions test
workflow failed 99 of the last 100 pushes, macOS and Windows: 'bridge discovers ... resume argv with Orca absent'
and 'Reader engines: Claude and Codex run only on request ...'; may push its own branch for CI). Coordinator note:
a browser typing slip put the three URLs into the console search box (nothing saved); fixed by clicking fields.

2026-11-30 UTC website round 2 (worker website, follow-ups ctx_c73aff484231 and later; 296bb04 on eugene8080/website, NOT
merged or published; report website/.local/website/report.md): tube look (3 px scanlines, every third row ~38 %
darker, device-pixel snapped, glow, vignette, rolling band off for reduced motion, WCAG AA body text); all 26 glasses
pictures recaptured with Blex 8x19 / Terminus 6x12 / Tube 1/2 / Halo off (10 came out identical: those screens use
neither); new 27-28 Claude choices, 29 friends chat (Jo), 30 newspaper-style article, 31-34 invented Northwind Shoals
infographic in Original/Zoom/AI Readout/AI Labels (real local model output; AI Labels shrinks '1.2 GW'); AI Chat 16 =
Eugene's concerts prompt (he told the worker directly); issue-form links; portal 01-08 updated in the repo only (the
Even Hub listing is untouched during the review). Coordinator viewed 16, 28-31, 34 and the 1280 top: invented content
only. Site 510,395 B. Publishing (Pages on, then merge + push) waits for Eugene's review.

2026-11-30 UTC GitHub issue forms (Eugene chose 'Bug report + feature request forms'; Issues were already on since
2026-11-27): .github/ISSUE_TEMPLATE/bug_report.yml (module, what happened, steps, HUD Desk version, bridge OS, phone,
optional log lines, a public-repo privacy warning; label bug), feature_request.yml (label enhancement), config.yml
(blank issues off). Private vulnerability reporting is OFF, so no security contact link (turning it on is Eugene's
call). Pages and Discussions unchanged.

2026-11-30 UTC Google sign-in app for HUD Desk (Eugene approved each step; created by the coordinator in Chrome Profile 5,
Google account quietsignal.apps@gmail.com): project 'HUD Desk' (id hud-desk, number 960708728202, no organization, no
billing); Gmail API enabled; Google Auth Platform: app name HUD Desk, user support and developer contact
quietsignal.apps@gmail.com, audience External, Google API Services User Data Policy accepted (Eugene: 'Yes, agree and
create'); Data access: one restricted scope gmail.modify; client 'HUD Desk bridge', type Desktop app (redirect
http://localhost). Client file in .local/google-oauth-client-hud-desk.json (gitignored; Chrome first saved it to the
OneDrive Downloads folder for ~1 min, then moved). Publishing status still Testing: 'Publish app' needs the Branding
page completed (home page, privacy policy link, authorized domain) = the website once live (eugene8080.github.io).
No logo on purpose (a logo forces verification outside Testing). NOT done: Branding links + Publish app; the bridge
worker that makes this client the default (bring-your-own kept); his mailboxes stay on the old hermes-agent client.
Website follow-up sent (ctx_c73aff484231): tube/CRT look like his Garmin terminal face; all app pictures recaptured with
Menu font Blex 8x19, Reader font Terminus 6x12, Background Tube 1/2, Halo off. The public review screenshots stay as
submitted until the review ends.

2026-11-30 UTC website built, NOT published (worker website, claude, dispatch ctx_1f1f8ef348b8; d036c69 on eugene8080/website,
not merged; report website/.local/website/report.md): site/ (index with rotating G2 captures and all sections,
privacy.html generated from store/privacy-and-terms.md by npm run site:privacy, Departure Mono 1.500 woff2 under OFL
with licence, 405,436 B, nothing from other origins), .github/workflows/pages.yml (deploys site/ on push to main
touching site/** or manually), tests/site.test.mjs, docs/website.md. Even Hub link
https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass (shows the old 1.0.36 listing until approval).
Previews sent to Eugene. Publishing order: enable GitHub Pages (Source: GitHub Actions) first, then merge and push
(else the first run fails at configure-pages); both wait for his approval. Google sign-in: recommended a shared
Quiet Signal OAuth app (External, In production, unverified: free under 100 Gmail users; verification later, CASA
maybe not needed since Gmail data stays on the user's PC; community-reported Tier 2 CASA ~US-675/yr if required);
waiting for him to sign in to Google Cloud as Quiet Signal in Chrome Profile 5. Guided onboarding (phone checklist
with live step status): proposed, waiting for his go.

2026-11-30 UTC Eugene asked: apply for the Even Enterprise SDK alpha? build a website like ocuclaw.com for HUD Desk?
Enterprise facts (read in Chrome Profile 5 from enterprise.evenrealities.com, its FAQ and the Hub Enterprise tab):
your own Flutter/Android/iOS phone app drives G2 directly over Bluetooth (text, lists, images, menus, interaction
and motion events, audio and IMU), no Even app or Even sign-in for end users; licenses per glasses serial + app id
(no free licenses during the alpha); needs Enterprise firmware, which Even pushes to the account's glasses on
approval; OTA firmware updates through the app. Coordinator advice: not for the public HUD Desk (every user would
need enterprise firmware and a license); only for a later native Android HUD Desk, and not on his only pair of
glasses while it is unknown whether the Even app and Even Hub plugins still work on Enterprise firmware. Website:
recommended (GitHub Pages, one page, pixel look, screenshots, privacy page); asked him.

2026-11-30 UTC PUBLIC REVIEW SUBMITTED: Eugene confirmed beta 1.0.145 on G2 ('page flip and Gmail categories work').
In Chrome Profile 5 (still signed in; his own browser had timed out, nothing was lost) v1.0.145 was selected under
Publish to hub and submitted for review: portal 'Submitted Nov 30, 2026 6:56 PM' (portal time), 'In review /
Awaiting review'; CLI ls 1.0.145 In Review. No release-notes form appeared (store/features.md 'Paste: review release
notes' unused this time). Listing as submitted: name HUD Desk, tagline unchanged, category Productivity, description =
store/description.txt (1,995 chars), 8 screenshots store/screenshots/portal/, privacy PDF regenerated with AI declared.
Public stays 1.0.36 until Even approves. Waiting on Even Realities.

2026-11-30 UTC Even Hub portal (Chrome Profile 5, exit IP checked = route.json expectedExitIp): privacy wizard regenerated
with 'AI technology used' ticked (Eugene chose; contact details kept as he chose; permissions microphone + local
network; third-party list empty); Description = store/description.txt (1,995 chars, now names Gmail categories) and
Category Productivity; Preview = the 8 portal screenshots in order. Reloaded: all persisted; pending listing changes
Basic info, Preview, Description, Privacy. NOT done: Select build (1.0.145), review release notes, Submit for review
(after Eugene's G2 check of 1.0.145's page turns and Gmail categories). Worktrees native-page-shift and
gmail-categories removed (empty folders left locked by Orca; branches deleted).

2026-11-30 UTC beta 1.0.145. (1) Codex worker native-page-shift (dispatch ctx_73174cfc5c13; 8cd8e17, merged; report
native-page-shift/.local/native-page-shift/report.md): in the official simulator a swipe animates the native
event-capture container; the reader body owned input, so the text moved 15 px and back on every page turn (present
since the first book-style paging commit b718e21; 1.0.31 too); separately nine near-limit rows could make a tenth
native line (wide tables; 1.0.130/1.0.131) so the first swipe scrolled the body 27 px. Fix: the blank reader head
captures gestures; native pagination and table fitting share a 540 px budget with measured ASCII advances and a
minimum width for non-ASCII; U+2028/U+2029 counted as rows; one body textContainerUpgrade per turn, no rebuild
(checked in Coding, Email, Messaging, Reader prose and table, AI Chat; voice round trip). G2 check pending.
(2) gmail-categories follow-up (dispatch ctx_99dc5a87f8a2; d2c025b, merged): a category lists Inbox AND the
category (repeated labelIds) in the usual window, several picks are a union; its unread count = Inbox AND category
AND UNREAD ids, all dates, up to 10 pages of 500 per category (then the cap with '+'), refreshed with the label
counts (mail refreshSeconds); up to 50 threads.list GETs + 5 label reads per account per refresh. Same scope and
allowlist.
645 tests, 644 pass, 1 skipped by design (after the release edits); beta 1.0.145 CLI verified 482,433 B; packed dist
scanned clean; prototype build restored. Bridge restarted with Eugene's approval: new supervisor 125160, server 120612,
whisper 122468 --vad; local and tailnet healthz 200. Live read-only counts (Inbox + categories only): work Primary 681
(Gmail app showed 680 earlier), Promotions 425, Social 0, Updates 2,406, Forums 1; personal Primary 108, Promotions and
Updates at the cap (5000+), Social 42, Forums 1; computing took under ~1 min after the restart (unreadPending first).
NOT done: G2 check of the page turns and the counts. Eugene chose to declare AI in the portal privacy wizard.

2026-11-30 UTC beta 1.0.144: Codex worker gmail-categories (dispatch ctx_b50c7d183762; bb6d5e9, merged). Gmail
labels list: Inbox, then Primary/Promotions/Social/Updates/Forums (CATEGORY_* system labels the account has; a
category Gmail reports with threadsTotal 0 is hidden), then user labels sorted; names localized in nine languages
(native picker max 344/544 px, filter summary 227/242 px); saved picks kept; same gmail.modify scope and GET
allowlist; IMAP shows no categories. docs/email-providers.md: Yahoo Mail and AOL rows (existing IMAP/SMTP code,
app passwords; checked against the providers' public help). Outlook (Microsoft OAuth) still queued. Fixtures only.
642 tests, 641 pass, 1 skipped by design (after the release edits); beta 1.0.144 CLI verified 482,239 B; packed dist
scanned clean; prototype build restored. Bridge restarted with Eugene's approval: new supervisor 129304, server 86464,
whisper 104244 --vad; local and tailnet healthz 200. Live read-only labels check (ids, names and counts of Inbox and
categories only): both accounts list Inbox then the five categories then user labels; but counts are whole-category
(one account: Primary unread 4,049 vs 680 in the Gmail app, which counts in:inbox category:primary). Follow-up sent to
the worker: category = Inbox AND category for the list and the unread count (bridge restart again after merge).

2026-11-30 UTC store-refresh merged (worker claude, dispatch ctx_84fe38b35fdd + follow-up ctx_e15613a51138; 968962e,
20f4ca5, b91dee7, bb38316): fixture with AI Chat (six engines), *PDF* marks, Reader engine column and a fitted table,
architecture page with a Cloud AI box; 26 glasses captures, 3 phone pages, portal set store/screenshots/portal/
01-architecture, 02-coding-reader, 03-email, 04-messaging-translate, 05-reader-table, 06-ai-chat, 07-chart-ai-labels,
08-voice (transparent originals; coordinator viewed all 8 + phone-ai-chat: invented data only, keys masked). README,
gallery, listing, launch-posts updated. No app/src change. After the merge one full run failed at file level in
tests/reader-pdf-engine.test.mjs (14/14 alone; the next full run 637 tests, 636 pass, 1 skipped): a fourth
load-flaky file. Private-data scan of tracked files clean after the merge.

2026-11-30 UTC before the public submission: Eugene reported native-text pages bouncing on a swipe-down page turn
(regression; 'fix that before submitting'): Codex worker native-page-shift (dispatch ctx_73174cfc5c13, task
task_8500790b448b; hypothesis to test: 1.0.131 table-fit U+2028/U+2029 joins make a page taller than the body).
He asked which queued items fit this release: Gmail categories (bridge keeps only INBOX + user labels today) and a
Yahoo row in docs/email-providers.md went to Codex worker gmail-categories (dispatch ctx_b50c7d183762, task
task_7a53305b0100; bridge restart after merge, ask); Outlook (Microsoft OAuth) and the per-feature AI choice stay
queued. store-refresh follow-up (shorter Email subject, recapture 03-email): dispatch ctx_e15613a51138.

2026-11-30 UTC Eugene confirmed beta 1.0.143 (no bridge address in the package) connects on his phone (paired with
the eho3 code): the empty network whitelist is not enforced against the paired address. Public submission no longer
blocked by the whitelist risk. Open before submitting: store-refresh screenshots (worker ctx_84fe38b35fdd), the
portal privacy wizard's AI declaration (asked; no answer yet), category Productivity.

2026-11-30 UTC store texts for the public submission: store/description.txt (+ features.md block) AI Chat line now says
'on its own or about a document, email or chat; web search optional' (1,977 chars; two phrases trimmed); review
release notes unchanged (they already cover everything since 1.0.36). store/privacy-and-terms.md rewritten for
Messaging, Reader (Wayback save publishes a capture; bookmark add-only key), AI Chat (cloud engines get the question,
history and item text under the user's key; Ollama web search), self-host setup and pairing code; PDF re-rendered
(3 pages, no private data). The portal keeps its wizard-generated PDF (Eugene: keep the contact phone and address).
Category to change to Productivity in the portal (Eugene chose).

2026-11-30 UTC public-repo scrub (Eugene chose 'Scrub the current files'; git history keeps older text): 24 tracked
files changed: the bridge PC and tailnet names, IPs, work domain, personal mail, local user paths, the wiki
project's name and the Marker/ASR venv paths became placeholders; contact names in docs, tests and examples
became invented ones (Sam Lee, Riverly, Harbour Office, chats A and B); bridge/usage.mjs accepts a loopback or
Tailscale (100.64.0.0/10) proxy host instead of one listed address (route.json's 127.0.0.1 proxy unchanged, so no
bridge restart needed). Real values in CLAUDE.local.md (gitignored); rule 'Public repo: no private data in
tracked files' added above. Rescan of tracked files: no host, PC name, mail, path, IP, contact name, key or
pairing code left (remaining mail addresses: the public support address, placeholders, font licence authors).
tsc and 637 tests (636 pass, 1 skipped by design). Eugene's three queued items are in TODOS.md (Open work, first).

2026-11-30 UTC beta 1.0.143 (coordinator; release-step files only): Eugene asked to update the images and description,
upload to Even Hub and request a review, and 'make sure there's no private data or API keys uploaded'. Found: every
package up to 1.0.142 carried https://<his PC>.<his tailnet>.ts.net:8443 in app.json's network whitelist and as the
built-in default bridge origin. Now: network whitelist [] (the CLI schema allows it: optional, default []), new
permission text, scripts/build-beta.mjs builds with no default origin unless ORCA_GLASS_BRIDGE_ORIGIN names a
whitelisted one, tests/pairing.test.mjs requires a manifest with no host (and no ts.net/pscap text),
scripts/pair-custom.mjs takes the origin from the environment only. The phone pairs with eho3 (address inside).
Risk: if the Even app enforces the whitelist per host, the phone stops connecting (1.0.93 showed a non-whitelisted
port connecting): Eugene to confirm 1.0.143 connects before the review submission. Store screenshots: worker
store-refresh (claude, dispatch ctx_84fe38b35fdd, task task_f7ae0e83e409). Tracked-file scan: no API keys or pairing
codes in the repo; the public repo does contain his PC/tailnet name, work mail domain, personal mail and local paths
in CLAUDE.md and docs (pre-existing, not part of the Even Hub upload).
637 tests, 636 pass, 1 skipped by design (after the release edits); beta 1.0.143 CLI verified 481,602 B (build log:
'Bridge: none in the package'); the packed dist and app.json scanned: no PC/tailnet name, mail, path, key or pairing
code; prototype build restored.

2026-11-30 UTC beta 1.0.142: Codex worker follow-up ctx_2ceef6d815e3 (6c790e7, merged). ollama.com web failures map
to clear reasons (402 'out of credits', 401/403 'authentication failed', 429 'rate limited', else 'web request
failed'), all retryWithoutWeb: a Local chat answers once without tools with the fallback note (credit case says why);
the active key is marked out of credits on the phone after a 402; docs/ai-chat.md says Ollama web search needs usage
credits. Stubbed tests only (no live ollama.com call by the worker).
637 tests, 636 pass, 1 skipped by design (after the release edits); beta 1.0.142 CLI verified 482,638 B; prototype
build restored. Bridge restarted with Eugene's approval: old supervisor 112276/server 123476/whisper 115804
(ownership checked, no other children); new supervisor 125496, server 43028, whisper 94312 --vad; local and tailnet
healthz 200. NOT done: his first Local chat with Web search on after the fix.

2026-11-30 UTC worktrees cleaned (Eugene: 'can you clean up the completed worktrees'): ai-chat, list-fonts, page-size,
pdf-engine, phone-header, reader-app, reader-bridge, row0-range, session-source, table-fit removed through Orca
(worktree rm --force --delete-branch; each merged into main and clean, rechecked first); their .local files archived
to .local/worktrees/<name>/ (ai-chat had none); app/node_modules junctions unlinked first (main app/node_modules 21
entries before and after); page-size had its own node_modules, the first removal hit a lock and a retry worked;
local branches deleted, origin branches kept. Kept: ai-chat-module (Ollama 402 fix running). The lost-worker
escalation for the old Claude ai-chat task (task_47094d61ec0f, stopped at a usage limit) was answered by marking it
completed with a note: superseded by ai-chat-module (task_e167db6e4717), released in 1.0.134 (the CLI has no
cancelled status).

2026-11-30 UTC Eugene: 'ollama: AI chat failed on g2 ... the model seems to refuse to do web searches'. Cause (one live
'test' search with his key via 127.0.0.1:18889): POST https://ollama.com/api/web_search -> HTTP 402 'Add usage credits
to use web search, or subscribe ...' (free account, no credits; Ollama's docs page still says only a free account is
required; the coordinator had told him search was free: corrected). Ollama server log: each failed chat made one
/api/chat and then the web call failed; providerFailure has no 402 case for ollama.com -> 'engine failed'. Fix sent
to the AI Chat worker (dispatch ctx_2ceef6d815e3, task task_2fed8c2cd822): web failures retry without web with a note,
clear reasons, phone line about usage credits, docs. Bridge restart needed after merge (ask). Workaround now: Local's
Web search switch off.

2026-11-30 UTC beta 1.0.141: Codex worker follow-up ctx_f9abcd12844e (a8f1b4c, merged; report
ai-chat-module/.local/ai-chat-gemini-pricing-report.md). Gemini prices from https://aistudio.google.com/docs/pricing
as of 2026-11-30 (Hydrogen $1.50/$7.50, Neon $3/$15, Carbon and Argon $2/$10 until Dec 1 then $4/$20, Flash
3.8/3.6 $0.75/$3.75 until 2027-01-01 then $1.50/$7.50, Flash-Lite 3.5 $0.30/$2.50, 3.1 Pro Preview $2/$12 (<=200k)
and $4/$18; Search grounding $14 per 1,000 after 5,000 shared monthly; Hydrogen text free-tier eligible, not
grounding); the pasted Gemini summary gave future Carbon/Argon rates and said all Gemini 4 need a paid tier (Google
lists Hydrogen text as free). Aliases unpriced unless the catalog names their exact target. Filter: no Gemini 1.x/2.x,
retired/rerouted, superseded previews, media/embedding; requires generateContent; saved filtered id under Other….
Card: one section per provider, 76 px name column, controls at x=109 px (Eugene: 'only the provider name should be on
the left side ...'). Renders ai-chat-module/.local/ai-chat-card-360.png and -412.png (coordinator checked 412).
635 tests, 634 pass, 1 skipped by design (after the release edits); beta 1.0.141 CLI verified 482,234 B; prototype
build restored. Bridge restarted with Eugene's approval: old supervisor 95004/server 122924/whisper 124456; a
powershell.exe child (129872) was running at the check and had exited by the leftover check (not killed; the
Reader's Recycle Bin call or the Documents lookup use PowerShell); new supervisor 112276, server 123476, whisper
115804 --vad; local and tailnet healthz 200.

2026-11-30 UTC Eugene added billing to his AI Studio project for HUD Desk's Gemini key: 'I'm doing this because I'm
testing it for other users not because I need more web searches'. docs/ai-chat.md now says Free tier keys answer
plain chats and Search grounding needs a billed project (with the observed 429 text). Gemini web search with the
billed project not yet tried (his next chat, or one synthetic request if he asks).

2026-11-30 UTC beta 1.0.140: Gemini/OpenRouter web fallback (Codex worker follow-up ctx_3d23d9083316; 7bafcbc,
merged): saved per-engine Web search switches (default on), one no-web retry for Gemini 429 RESOURCE_EXHAUSTED
and qualifying OpenRouter web-plugin errors with a note on the answer, reasons 'quota used up (plan or billing)'
and 'model busy'. Eugene asked whether Gemini needs billing: answered that plain chats pass the free tier (the
probe without search got 503, not 429), search grounding needs billing; free-tier projects are not charged;
postpaid billing gives budget alerts only; his Posang Wiki key is 'Tier 1 · Prepay' (behaviour on empty credit
not verified).
633 tests, 632 pass, 1 skipped by design (after the release edits); beta 1.0.140 CLI verified 482,046 B; prototype
build restored. Bridge restarted with Eugene's approval for 1.0.139 + 1.0.140: old supervisor 128736/server 119752/
whisper 123908 (ownership checked); new supervisor 95004, server 122924, whisper 124456 --vad; local and tailnet
healthz 200. NOT done: his first Gemini chat after the fallback.

2026-11-30 UTC beta 1.0.139: model dropdowns (Codex worker follow-up ctx_1f231bb9a05a; 3ea5606, merged): six
localized selects with 'Other…' and saved custom ids, Codex 'auto' + local cache with rejection labels,
on-demand Cursor loading, OpenRouter searchable catalog with verified recommendations and prices (public list,
cached 24 h, through the proxy). The Gemini fallback/web-switch task was resent as the next follow-up
(ctx_3d23d9083316). 628 tests, 627 pass, 1 skipped by design (after the release edits); beta 1.0.139 CLI verified
481,346 B; prototype build restored. NOT done: bridge restart for the catalogs (ask).

2026-11-30 UTC Gemini 'rate limited' diagnosed (Eugene approved two synthetic requests; key via curl stdin config,
proxy 127.0.0.1:18889, gemini-4-hydrogen): with google_search -> 429 RESOURCE_EXHAUSTED 'You exceeded your current
quota, please check your plan and billing details' with only a google.rpc.Help detail (no QuotaFailure/RetryInfo,
so ai-quota.mjs could show nothing more); without the tool -> 503 UNAVAILABLE high demand (quota passed). So the
free plan's Search grounding quota is the limit. Queued for the AI Chat worker after the dropdowns: retry
without web on that 429 with a note, clearer reasons (plan/billing; model busy), a per-engine Web search switch
on the phone. OpenRouter key swapped by Eugene (file, 73 B, sk-or- prefix; available with deepseek/deepseek-chat).

2026-11-30 UTC beta 1.0.138: quota diagnostics (Codex worker follow-up ctx_a359330d79b9; 6b6eb74, merged):
Gemini 429 QuotaFailure/RetryInfo details (free tier, metric, model, limit, billing needed, grounding quota,
retry delay) and OpenRouter 402 (no credits) vs 429 in the shown reason and the bridge log (sanitized, no
prompt, no key). Eugene asked for model dropdowns for every engine (Claude, Codex, Cursor, OpenRouter
curated chat models filtered by OpenRouter's public list, 'Other…'): sent as the worker's next task (dispatch
ctx_1f231bb9a05a). 624 tests, 623 pass, 1 skipped by design (after the release edits); beta 1.0.138 CLI
verified 479,400 B; prototype build restored. Bridge restarted with Eugene's approval: old supervisor 126424/
server 52816/whisper 125840 (ownership checked); new supervisor 128736, server 119752, whisper 123908 --vad;
local and tailnet healthz 200.

2026-11-30 UTC beta 1.0.137: Eugene: 'similar to code, AI chat should also show the top of the latest
response. right now it's showing me the bottom'. Codex worker follow-up ctx_05c24b671a41 (37be095, merged):
every AI Chat entry point opens at the first line of the latest answer, moves there once when a new answer
arrives, last page before the first answer. App-only. Eugene then saw 'Gemini: Rate limited'; follow-up
ctx_a359330d79b9 running (put Google's 429 QuotaFailure/RetryInfo details and OpenRouter 402/429 reasons
into the shown reason and log; bridge, needs a restart). 620 tests, 619 pass, 1 skipped by design (after the
release edits); beta 1.0.137 CLI verified 477,593 B; prototype build restored.

2026-11-30 UTC Cursor fixed (Codex worker follow-up ctx_8b3f093fe30b; c6793f3, merged 231117c; bridge only, no
beta): the extra approved synthetic test captured 'Error: Sandbox mode is enabled but not available on this
system. Sandbox requires macOS or Linux.' -> on win32 Cursor runs '-p --output-format text --mode ask
--sandbox disabled --workspace <temp> --trust --model <m>' with the temp permissions allowlist (web only) and
the pre-tool deny hook (no --force/--yolo); confirmation exited 0 with OK. On Windows the guard is Cursor's ask
mode + deny list + hook, not an OS sandbox. Redacted first stderr line now logged as '[ai] cursor failed: ...'.
tsc, 617 tests (616 pass, 1 skipped by design). Bridge restarted with Eugene's approval: old supervisor
124560/server 110428/whisper 124960 (ownership checked); new supervisor 126424, server 52816, whisper 125840
--vad; local and tailnet healthz 200. NOT done: his first real Cursor chat.

2026-11-30 UTC beta 1.0.136: AI Chat follow-up (Codex worker, dispatch ctx_1fc8e86f2ab2; 98228e6; merged
4d9fab9; report ai-chat-module/.local/ai-followup-report.md). Authorized live diagnostics (one synthetic
'Reply with OK.' + one confirmation per engine, from the worktree's adapter, through 127.0.0.1:18889):
Codex: the bridge's Codex CLI is 0.154.0 (PATH has 0.172.0) and gpt-6.2-sol from 0.172's cache gave HTTP
400 model_not_found for his ChatGPT account -> preset 'auto' omits --model: confirmed OK. Cursor: exit 1,
its project .cursor/cli.json rejected 'version'/'sandbox' -> schema fixed, still fails with a generic
reason: cause unknown (live budget used). Gemini: gemini-flash-latest 503 high demand, then 429 rate
limited -> new chats prefer gemini-flash-lite-latest; overload/rate-limit reasons shown; generation
unverified. Shipped: web tools (Claude WebSearch/WebFetch; Codex web_search="live" in AI Chat only, PDF
conversion keeps disabled; Cursor WebFetch + pre-tool hook; Gemini google_search; OpenRouter web plugin;
Ollama via https://ollama.com/api/web_search|web_fetch with .local/ollama-key.txt or a phone key, max 5
tool calls), general vs source prompts, persisted safe failure reasons ('[ai] <engine> failed:
<reason>'), 'AI chat failed', twelve-dot key masks with source/Replace/Remove. OpenRouter key: Eugene
saved it in .local/openrouter-key.txt (73 B); no model preset yet. He asked about OpenRouter's 'Connect
a tool' (tracing): advised to skip it. 615 tests, 614 pass, 1 skipped by design (after the release edits);
beta 1.0.136 CLI verified 477,098 B; prototype build restored. Bridge restarted with Eugene's approval:
old supervisor 114328/server 112916/whisper 91964 (+ a short-lived orca.exe child; ownership checked); new
supervisor 124560, server 110428, whisper 124960 --vad; healthz 200; engines: local qwen3.8:27b, claude
sonnet, codex auto, cursor auto, gemini gemini-flash-lite-latest available; openrouter unavailable (no
model preset). He approved one more synthetic Cursor test with full error capture (follow-up
ctx_8b3f093fe30b). NOT done: Cursor fix; a live Gemini answer; Ollama web needs an Ollama API key.

2026-11-30 UTC Eugene: 'why doesn't local ollama have web search'. Ollama 0.40.19 has 'ollama signin'; ~/.ollama
key pair exists; no OLLAMA_API_KEY. Sent to the AI Chat worker (msg_564033d8b791): web_search/web_fetch tools
for tool-capable local models, served by Ollama's hosted web search (signed-in route or .local/ollama-key.txt),
through the cloud proxy; label 'local model, web via ollama.com'. Created empty .local/openrouter-key.txt
(gitignored) at his request; whether to make an OpenRouter key is his choice (prepaid, pay per use).

2026-11-30 UTC bridge restarted for 1.0.135 with Eugene's approval: old supervisor 118348/server 120296/whisper
120600; new supervisor 114328, server 112916, whisper 91964 --vad; healthz 200; chat list size=22 -> 22 items
(total 200, still counting). Eugene on AI Chat: Local and Claude answered but refused ('supplied source text'
instruction also in standalone chats); Codex, Cursor, Gemini 'AI messaging unavailable' (no reason saved).
Gemini key valid (model list through the proxy: 9 models). He chose web search in new and item chats, and
one synthetic live test per engine for Codex, Cursor, Gemini. Sent to the Codex worker (dispatch
ctx_1fc8e86f2ab2, task task_4fb1d5e8d4ca). Review release notes rewritten for the next submission (since
1.0.36: Email, Messaging, Reader, AI Chat; nine languages incl. both zh scripts).

2026-11-30 UTC beta 1.0.135: page-size (Codex, dispatch ctx_a8485855d63c, follow-up ctx_0b38f4c3a375;
5b36b0d, main merge eda8217, d614573; merged 7ce4dd8). Chat/Reader routes take size 1-40, Email cap 40,
default 8; the app asks for the rows the menu font shows: Coding 7/19/21, Messaging 8/20/22, Reader
8/21/23, Email 8/20/22 (7/19/21 with a mailbox switch), AI Chat 8/20/22 (Native/Terminus/Scientifica).
Costs (worker): cold Beeper waits only for the requested previews + next-page lookahead; Gmail up to 40
cold metadata GETs; IMAP reuses its index. The first coordinator merge (before AI Chat was in the branch)
broke tsc (BRIDGE_PAGE_SIZE) and 2 AI Chat tests; that local merge was reset to origin/main (not pushed)
and the worker merged main and fixed it. Release check now includes `npx --prefix app tsc -p app
--noEmit`. Eugene asked about 'the eight release notes': the store description is one English text;
the review release notes are per supported_language (Even Hub docs); suggested pasting the English note
into every field; answer pending; they need rewriting before a submission anyway. 612 tests, 611 pass, 1
skipped by design (after the release edits); beta 1.0.135 CLI verified 474,302 B; prototype build restored.
NOT done: bridge restart for the page sizes (ask).

2026-11-30 UTC beta 1.0.134: AI Chat by the Codex worker ai-chat-module (dispatch ctx_e3eca95d167b;
8ffde7b on top of the Claude worker's plan 1909818; merged 559cc1e; report
ai-chat-module/.local/ai-chat-report.md, docs/ai-chat.md). Row 0: Coding, Email, Messaging (renamed from
Chat; ids/routes 'chat' unchanged), Reader, AI Chat. Engines: Ollama (/api/chat, shared GPU queue,
num_ctx or 4096 default), Claude (`claude -p --safe-mode --tools "" --permission-mode dontAsk
--strict-mcp-config --no-session-persistence`), Codex (`codex exec --sandbox read-only
--ignore-user-config --ephemeral`, web search off), Cursor (its node CLI `-p --mode ask --sandbox enabled
--workspace TEMP --trust`, deny list + pre-tool deny hook; argv limit 12,000 chars), OpenRouter and Gemini
over HTTPS with the user's key (phone key in .local/ai-chats/<name>-key wins over
.local/<name>-key.txt). All cloud engines via the Reader cloud proxy (CONNECT for HTTPS) with the 3 s
check. Chats in .local/ai-chats/chats/<uuid>.json, presets in .local/ai-chats/settings.json. Store test
now requires 'Messaging' and 'AI Chat' in store/description.txt from 1.0.134: description rewritten
(intro, top row, Messaging header, AI Chat line, shorter Coding and 'cloud AI' lines). The review
release notes in store/features.md still name 'Chat' and predate the bookmark/delete/PDF/AI Chat work:
update before submitting. Description 2,000 chars exactly. 604 tests, 603 pass, 1 skipped by design (after the
release edits); beta 1.0.134 CLI verified 473,170 B; prototype build restored. (A first try of the
release script stopped at 2,066 chars; the chained upload then failed for lack of a note; nothing was
uploaded; the chain now stops when the script fails.) Bridge restarted with Eugene's approval ('Yes, restart
now'): old supervisor 113244/server 114724/whisper 108732 (ownership checked); new supervisor 118348, server
120296, whisper 120600 --vad; local and tailnet healthz 200; modules coding+email+chat+reader+ai; engines
(read-only GET /api/ai/engines, no prompt): local qwen3.8:27b, claude sonnet, codex gpt-6.2-sol, cursor
auto, gemini gemini-flash-latest available (key from .local/gemini-key.txt), openrouter unavailable (no
key). NOT done: first real AI chat (Eugene), Gemini model list on the phone, G2 check.

2026-11-30 UTC Eugene: 'the chat menu seems to only show eight chats even if I switch to a font that can hold
many more rows ... displays the maximum number allowed'. Cause: bridge page sizes fixed (beeper.mjs
PAGE_SIZE 8, reader list 8; Email size capped 20). Dispatched page-size (Codex, dispatch
ctx_a8485855d63c, task task_34a73ecaf8d4): size param 1..40 for chat/reader lists, Email cap 40, the app
asks for the rows the menu font shows. Bridge restart needed after merge. Gemini key: Eugene added it
(.local/gemini-key.txt: one 53-char line, not the old 39-char AIza form; validity unchecked).

2026-11-30 UTC Eugene made a Gemini API key in Google AI Studio for AI Chat ('is there a env file I can add
that to'). The bridge reads no .env (the repo .env is gitignored and holds no NAME=value lines); told
him to put the key alone in .local/gemini-key.txt (gitignored), never in chat. Sent to the AI Chat
worker (msg_a0c5274a22b8): a sixth engine Gemini (generativelanguage.googleapis.com, cloud proxy, no
tools, models listed by the key), keys for Gemini and OpenRouter from the phone card or
.local/gemini-key.txt / .local/openrouter-key.txt (phone wins; source shown, key never).

2026-11-30 UTC the Claude ai-chat worker (ctx_8295f2c3f919) stopped at a Claude usage limit before any
feature code; its survey and plan are docs/ai-chat.md on eugene8080/ai-chat (1909818, not merged).
Eugene added: an 'AI Chat' module (continue item chats, start standalone chats) and rename the 'Chat'
module to 'Messaging' (he wrote 'Messenging'). Redispatched to a Codex worker (ai-chat-module, dispatch
ctx_e3eca95d167b, task task_e167db6e4717; start not observed by Orca at dispatch time
(turn_start_unobserved), not resent): merge eugene8080/ai-chat first; internal ids ('chat', /api/chat)
unchanged; cloud engines through 1.0.133's cloud proxy. Worktree ai-chat (blocked Claude worker) left
open.

2026-11-30 UTC beta 1.0.133: pdf-engine follow-ups (ctx_ea002d123376; 6cee5c8 column, bd96bf5 proxy +
versions, head bf45810; merged d9965ff; report pdf-engine/.local/pdf-engine/report-column-proxy-
versions.md). Column '[PDF|Marker|09:04]' in pixel Menu fonts, '[PDF|Marker]' in Native (all nine
languages drop the time in Native under Eugene's rule; widest pixel fr 229 of 242 px). Cloud proxy:
reader.cloudProxy, else Claude Code settings.json env HTTPS/ALL/HTTP_PROXY, else none; set in the child
env of Claude and Codex with NO_PROXY loopback; 3 s TCP check refuses the run ('proxy not reachable',
never direct); capability readerCloudProxy; the bridge PC resolves 127.0.0.1:18889 from Claude Code's
settings. Versions: converting a PDF that has text adds a document (pdfId shared); Delete takes one
version; the folder file / stored PDF goes only with the last. Fetch again / Save to Wayback still
replace an article's text. After merging, one full run failed at file level in
tests/reader-page.test.mjs (14/14 alone twice; two later full runs 590 tests, 589 pass): a third
load-flaky file today with relay.test.mjs and setup-macos.test.mjs (not fixed). Beta 1.0.133 CLI verified
468,343 B (tests after the release edits 590/589/1 skipped); prototype build restored. Bridge restarted
with Eugene's approval ('Yes, restart now'): old supervisor 94168/server 96388/whisper 84368 (ownership
checked, no conversion running); new supervisor 113244, server 114724, whisper 108732 --vad; local and
tailnet healthz 200; readerCloudProxy 127.0.0.1:18889 from claude-settings.

2026-11-30 UTC AI chat (Eugene: 'can we add a AI Chat feature to the context menu of the doc
reader/email? ... let's chat about it first before executing'). Coordinator proposed; his decisions:
'1. (a) but I want local AI, Claude, codex, cursor, openrouter (so that people can simply enter the API
key) 2. (a) 3. yes add to chat as well 4. (a)' = pick the engine on the glasses each chat (Local
Ollama, Claude, Codex, Cursor, OpenRouter; local first), models preset on the phone, OpenRouter key
entered on the phone and stored only on the bridge PC; chats stored with the item on the PC
(Continue / New); in Reader documents, Email threads and Chat conversations ('Ask AI…'); a chat opens
empty. Cloud engines through the cloud proxy (pdf-engine work). Found: Cursor agent CLI at
%USERPROFILE%/AppData/Local/cursor-agent/cursor-agent.ps1 (2026.11.22: -p, --output-format, --model,
--plan); local models qwen3.8:27b (+ ctx32k/64k/128k variants), qwopus-pi-128k, Qwopus3.8 Coder Flash.
Dispatched ai-chat (dispatch ctx_8295f2c3f919, task task_47094d61ec0f, claude, child worktree). No real
engine runs in tests. Bridge restart needed after merge (ask).

2026-11-30 UTC Eugene converted a contact's pitch-deck PDF with Claude ('how is it being sent to Claude
servers? ... is it on <pc>?'). Read-only: the document is ready, engine claude, 6,771 chars; no
claude process running afterwards (the bridge's child `claude -p --safe-mode ...
--no-session-persistence` in a temp folder, exited). He asked: '1) is that claude process being run
within my SSH proxy ? I want it through the proxy 2) the new transcription should not overwrite the old
one ...'. Facts: the bridge's environment has no proxy (no HTTP(S)_PROXY/ALL_PROXY at User or Machine
scope); his proxy is only in ~/.claude/settings.json env (http://127.0.0.1:18889 = route.json
proxyUrl); --safe-mode's help says it disables customizations 'and more', so whether that env applied
is NOT proven (no live test run: project rule). Direct and proxied exit IP both <exit IP> =
expectedExitIp (whole-PC Tailscale exit), so the traffic left from the Vancouver IP either way, but not
provably through the SSH proxy. Codex has no proxy in ~/.codex/config.toml. Sent to the pdf-engine
worker (msg_39ac95b75d87): reader.cloudProxy (default: the Claude settings env proxy) passed explicitly
to Claude and Codex runs, a reachability check that blocks a run instead of going direct, the proxy shown
on the phone; and conversions add a new version instead of overwriting (shared source PDF; a folder file
recycled only when its last version is deleted). Bridge restart needed after merge.

2026-11-30 UTC beta 1.0.132: pdf-engine (dispatch ctx_2876bbc20eea, follow-up ctx_b6a43d5b3af2;
edb42de + merge dc76877; report pdf-engine/.local/pdf-engine/report.md). Bridge setting 'PDF
conversion' in .local/reader/settings.json (local default, text, ask, claude, codex), GET/POST
/api/reader/settings, capability readerPdfEngines, ReaderItem status 'waiting' + convertingWith; cloud
only for PDFs added after the change; an interrupted or CLI-less cloud run waits instead of being sent.
Glasses: one 'Convert…' row (id 1110; coordinator chose option A) -> choice page, local first, cursor
on the first local engine; menu row 'PDFs: <value>' (id 1119); labels 'Marker (local)' etc. in nine
languages (widest ja/ko 202 of 210 px). Phone: Settings card + waiting buttons. Merge conflict only in
the reader-module.ts header (resolved by the worker; table-fit position mapping unchanged). 572 tests,
571 pass, 1 skipped by design (after the release edits); beta 1.0.132 CLI verified 467,220 B; prototype
build restored. Bridge restarted with his approval ('Yes, restart now'): old supervisor 85920/server 90340/
whisper 91556 (ownership checked; no conversion child running); new supervisor 94168, server 96388,
whisper 84368 --vad; local and tailnet healthz 200; readerPdfEngines local/text/ask/claude/codex;
GET /api/reader/settings pdfEngine local. NOT done: G2/phone check.

2026-11-30 UTC beta 1.0.131: table-fit (dispatch ctx_8de533f0ee1f; a12e142, merged; report
table-fit/.local/table-fit/report.md). fitMarkdownTables (app/src/fine-text.ts) in every reader layout
incl. native text, Chat and AI Readout: fits -> unchanged; else cells wrapped in columns (min = longest
word capped at 12 figures, short columns whole, rest shared); else tight 'a|b' separators; else
'Header: value' blocks (1 px rule between; native: blank row); native pads with 5 px spaces to
absolute column positions, rows <= 552 px. A table row stays one text line (screen rows joined by
U+2028, block header/rule lines U+2029 in text.ts), so Chat voice/PDF line indexes and Reader
positions keep working. Coordinator looked at terminus-after-p1 (10-column table fits) and
native-after-p1 (blocks). 544 tests, 543 pass, 1 skipped by design (after the release edits); beta
1.0.131 CLI verified 460,575 B; prototype build restored. Not done: no repeated header when a table
crosses pages; G2 check.

2026-11-30 UTC beta 1.0.130: Eugene: 'should say Sam Lee *PDF*'. Reader worker (dispatch
ctx_8296b16d2073; 6c261b2) set PDF_MARK '*PDF*' (literal asterisks, part of titleSuffix): native 55 px,
pixel Menu fonts 30-53 px; width tests pass. App-only, no restart. 522 tests, 521 pass, 1 skipped by
design (after the release edits); beta 1.0.130 CLI verified 458,906 B; prototype build restored.

2026-11-30 UTC bridge restarted at Eugene's request ('restart bridge') for 1.0.129's PDF marks: old
supervisor 68240/server 82508/whisper 13400 (a powershell.exe child 88568 was listed and had exited by
the leftover check; ownership checked); new supervisor 85920, server 90340, whisper 91556 --vad; local
and tailnet healthz 200. Read-only counts: work and personal Inbox page 0, 7 rows each, 0 with hasPdf
(the Gmail PDF query runs every 120 s; not re-checked); Chat pages 0-3, 32 chats, 1 with hasPdf.
pdf-engine still running (needs another restart after merge).

2026-11-30 UTC beta 1.0.129: PDF mark (reader-bridge follow-up ctx_e92d516834df; 431251d + merge
6a1107c, merged fbc33c8; report reader-bridge/.local/list-pdf-report.md). ' PDF' after the title and
its {N} in titleSuffix (kept whole; native 39 px, pixel Menu fonts 20-38 px). hasPdf: Gmail one
read-only ids-only threads.list q 'newer_than:30d filename:pdf' per account every 120 s (GET threads,
already allowlisted); IMAP BODYSTRUCTURE in the listing FETCH; Beeper the chat preview's attachments
or the batch last read for that chat (no history read per poll). 522 tests, 521 pass, 1 skipped by
design (after the release edits); beta 1.0.129 CLI verified 459,125 B; prototype build restored.
Bridge part needs a restart.

2026-11-30 UTC Eugene: 'It's also not clear what is doing the PDF transcription, whether it's the
local AI, Claude, or codex ... give the user the option to choose instead of just doing it. Some people
might not want to pay tokens.' Fact: the automatic engine is local (Marker, else the text layer);
Claude/Codex only per document after a confirmation, on the PC's CLI logins (plan limits). Dispatched
pdf-engine (dispatch ctx_2876bbc20eea, task task_4182b6360ac7): a bridge-stored 'PDF conversion'
setting (Local default / Text only / Ask each time / Claude / Codex), an Ask flow on glasses and phone,
labels 'Marker (local)', 'Claude (cloud)' etc. wherever an engine shows. Bridge restart needed after
merge (ask).

2026-11-30 UTC Eugene confirmed on the G2/phone: a chat PDF, an email PDF and a phone upload
all worked in the Reader (1.0.128 after the restart). Asked: Marker tables overflow even in
Scientifica ('a command to tell that not to make the tables overflow unless you have a better
suggestion'); coordinator chose a display-side fit (wrap cells within columns, else one
'Header: value' block per row), dispatched table-fit (ctx_8de533f0ee1f, task task_c5ceef40b1f8). And a
PDF mark on Email and Chat list rows: follow-up to the reader-bridge worker (ctx_e92d516834df, task
task_84d1a080f0a1); bridge part may need a restart.

2026-11-30 UTC beta 1.0.128. (1) reader-bridge follow-up (dispatch ctx_179798e88d28; c419e10 + merge
db502a0, merged 8870c57; report reader-bridge/.local/reader-files-report.md): Chat and Email PDF
attachments as '[PDF: name.pdf]', long-press 'Open PDF in Reader' (picker for several) -> POST
/api/chat/pdf or /api/mail/pdf (read-only download: Beeper GET /v1/assets/serve, Gmail attachments.get,
IMAP part; no allowlist change), Reader sources chat/mail/upload, GET /api/reader/item, phone 'Choose
file' -> POST /api/reader/upload (50 MB, PDF/txt/md), capability readerFiles; stubbed Beeper/Gmail only;
the worker also fixed a start-up race (an interrupted stored PDF queued without await). (2) phone-header
(dispatch ctx_605207b3ad47; 6cf1df9, merged d23d3e4; report phone-header/.local/phone-header/report.md):
the keyboard button is a header tab left of Home (icon + word where it fits), grey off/armed, green
working, no orange; hints in a bubble under the header; phone-header.ts fitHeader shrinks in five steps
at 360 px (zh/ja/ko word; en/es icon; fr/de/it tighter padding/title). After merging: one full npm test
run failed 'macOS setup config updater preserves unrelated fields and is idempotent'
(tests/setup-macos.test.mjs, spawns Git Bash); it passed 3/3 alone and the next two full runs (flaky
under load; not fixed). 516 tests, 515 pass, 1 skipped by design (after the release edits); beta
1.0.128 CLI verified 459,150 B; prototype build restored. Bridge restarted with his approval ('Yes,
restart now'): old supervisor 70552/server 66840/whisper 68580 (+ a short-lived orca.exe child; ownership
checked); new supervisor 68240, server 82508, whisper 13400 --vad; local and tailnet healthz 200;
readerFiles and readerDelete true. NOT done: his first real WhatsApp PDF, mail PDF and phone picker
try; phone header check.

2026-11-30 UTC dispatched phone-header (dispatch ctx_605207b3ad47, task task_532f5b8bf59a, claude, child
worktree). Eugene: 'the enable BT button can go next to the home button. so we can save a row. also just
make it go from grey to green I don't like the orange color.' #key-focus into the header row between
the title and Home; grey off/armed, green working; short label in nine languages at 360 px.

2026-11-30 UTC Eugene: 'how do I load pdfs to reader from the phone. for example if I have a pdf from
WhatsApp'. Answer: HUD Desk (an Even Hub plugin page) cannot be an Android share/Open-with target;
today: WhatsApp > Share > OneDrive > HUD Desk Reader (personal OneDrive root, synced to the watched
folder; not tried end to end). He chose (asked) all three builds: PDFs in Chat (Beeper attachment ->
Reader), PDFs in Email attachments, a phone Reader-card upload button (the Even WebView file picker is
unverified). Sent to the reader-bridge worker (dispatch ctx_179798e88d28, task task_8235edc96728).
Bridge restart needed after merge (ask).

2026-11-30 UTC beta 1.0.127: reader-bridge follow-up (dispatch ctx_ad4db226b18d; 0fe0f1a + merge
13abcf8, merged 1758132; report reader-bridge/.local/reader-delete-report.md). Delete: a hold in a
document, on a failed link's page or on a list row (the Reader had no hold handler; the firmware menu
is a separate gesture) plus Delete rows 1114/1117 in the long-press menus -> Yes/No screen (No first);
phone in-place 'Yes, delete' / 'No'; POST /api/reader/delete (Remove kept), capability readerDelete;
folder files to the Recycle Bin via powershell.exe with an argument list, -EncodedCommand fixed script,
the path in an environment variable, Microsoft.VisualBasic DeleteFile SendToRecycleBin, only for a
real file whose realpath is inside the folder (coordinator read the checks). Tap a title on the phone
opens it on the glasses. Lists re-read every 20 s (3 s while converting) and on Refresh (id 1001),
cursor kept. The worker's one real PowerShell run used a missing temp path (nothing moved). 500 tests,
499 pass, 1 skipped by design (after the release edits).; beta 1.0.127 CLI verified 455,047 B; prototype build
restored. Bridge restarted (Eugene had said 'restart the bridge' for this work): old supervisor 65104/
server 67728/whisper 69204 (ownership checked); new supervisor 70552, server 66840, whisper 68580 --vad;
local and tailnet healthz 200; readerDelete, readerPage, readerArchive true. NOT done: his first real
delete (a folder file to the Recycle Bin) and G2 check.

2026-11-30 UTC bridge restarted at Eugene's request ('restart bridge', repeated after being told no bridge
code had changed since the last restart): old supervisor 56316/server 55556/whisper 7392 (ownership: pid
file, server parent, 8787 owner); new supervisor 65104, server 67728, whisper 69204 --vad; local healthz
200; tailnet healthz 200 (curl needs --noproxy here; the first plain curl try failed with exit 56).
Same code as before; the delete/refresh work still needs its own restart after merge.

2026-11-30 UTC Eugene: 'the reader menu needs a refresh button to get new articles I think' -> added to
the reader-bridge task (msg_696dd119df4c: Refresh row id 1001 in the glasses Reader list menu, a poll
while the list shows, phone card re-read + Refresh button). He also said 'restart the bridge': no bridge
code changed since the last restart (5dd9ba2; git log -- bridge/ empty), so a restart now changes
nothing; his approval is used for the restart that the delete/refresh work needs once merged.

2026-11-30 UTC Eugene: a Bloomberg article (he is signed in; Terminal user) loaded only its head in
the Reader: the bridge fetches as an anonymous visitor, so the site serves its preview. Answer: send
the page from the signed-in Chrome with the Send to HUD Desk bookmark (works in desktop Chrome; his
login never reaches the bridge). Made for him: .local/send-to-hud-desk-pc.html (gitignored; holds the
add-only key; a draggable 'HUD Desk' bookmark for the PC's bookmarks bar), from GET
/api/reader/bookmarklet with origin https://<pc>.<tailnet>.ts.net:8443. Not done: reading his
Chrome cookies or the Terminal API for news (not proposed). He also asked: open a document on the G2
by tapping it in the Even app; delete from the G2 (Reader list and inside a document) with a Yes/No
screen, synced to phone and PC; asked, he chose 'Move to Recycle Bin' for folder files. Sent to the
reader-bridge worker (dispatch ctx_ad4db226b18d, task task_4172700a0a27). Bridge part needs a restart.

2026-11-30 UTC beta 1.0.126: row0-range follow-up (dispatch ctx_2106a669b5fb; 7d7fdea + merge
b5bcdce, merged 133caae). Eugene: 'are there too many to count if so you can just say 1-7 of many'
(asked: 'of many' for both an older bridge and totalExact false). rangeOfMany per language: en '1-7 of
many', de '1-7 von vielen', fr '1-7 sur plusieurs', it '1-7 di molti', es '1-7 de muchos', ja '1-7 /
多数', ko '다수 중 1-7', zh-Hans '1-7，共多项', zh-Hant '1-7，共多項'; widest fr 175 of 204 px to page 10;
past item ~1,000 fr/de/es drop the version (tested). App-only, no restart. 485 tests, 484 pass, 1
skipped by design (after the release edits); beta 1.0.126 CLI verified 454,094 B; prototype build restored.

2026-11-30 UTC bridge restarted again with Eugene's approval ('Yes, restart now') for 1.0.125's Send to HUD
Desk routes: old supervisor 59224/server 57076/whisper 54012 (ownership: pid file, server parent, 8787
owner); new supervisor 56316, server 55556, whisper 7392 --vad; local and tailnet healthz 200;
capabilities readerPage present, readerArchive true. Read-only: OPTIONS /api/reader/page from origin
https://www.nytimes.com -> 204 with allow-origin echoed, allow-headers authorization, content-type,
allow-private-network true; POST with the main bridge token -> 401 (add-only key required). Nothing sent.

2026-11-30 UTC bridge restarted with Eugene's approval ('Yes, restart now'; he saw Email/Chat row 0
show '1-7' with no total: the running bridge predated 1.0.123/1.0.124): old supervisor 45492/server
20492/whisper 40480/python 58832 (ownership checked: pid file, tree, 8787 owner); new supervisor
59224, server 57076, whisper 54012 --vad; local and tailnet healthz 200; capabilities
modules coding+email+chat+reader, readerArchive true. Read-only counts: Chat total 1,040 exact; work
Inbox total 118 and personal 774, exact (first cold read still loading rows). He chose '1-7 of many'
when there is no total (older bridge or still counting): follow-up to row0-range (dispatch
ctx_2106a669b5fb, task task_7aec8e647faa).

2026-11-30 UTC beta 1.0.125: Send to HUD Desk (reader-bridge follow-up ctx_b00ba78c1916; bdb18d4 +
84f3493 + 9343d87, merged 889f805; report reader-bridge/.local/send-to-hud-desk-report.md): add-only
key .local/reader/page-key (the bridge token is refused by the page routes; New key replaces it), POST
/api/reader/page (CORS + Private Network Access preflights), /api/reader/page-form (CSP fallback in a
new tab), GET/POST /api/reader/bookmarklet, engine 'browser', archive.today/Wayback snapshots stored
under the original URL with archiveUrl, toolbars stripped; phone Reader card 'Send pages from Chrome'
in nine languages. Checked by the worker in desktop Chrome on localhost pages only (no CSP: fetch;
connect-src 'self': form tab; + form-action 'self': paste advice). 485 tests, 484 pass, 1 skipped by
design (after the release edits); beta 1.0.125 CLI verified 454,081 B; prototype build restored. NOT done: bridge restart for its routes (ask Eugene); his first real
send from Android Chrome (Private Network Access prompt and popup behaviour unverified).

2026-11-30 UTC beta 1.0.124: worker row0-range (dispatch ctx_c0fc8e709a96, follow-up ctx_0b051cb7c9fa;
3fe6eda + main merge 27fdc8e, merged into main 1cb7b34; report row0-range/.local/row0-range/report.md).
Row 0: '[Module unread]' left (none when 0), 'HUD Desk <version>' centred (gives way only when the row
is too full), 'start-end of total' right, Intl number format per language; Coding counts and ranges
only the sessions shown (codingThreads with view-origin, provider, selection; checked on pages 1-2).
Bridge (restart needed): Email total/totalExact = the mail.windowDays (30) window's thread count, exact
once every id list is loaded (Eugene's 16,454 example was the whole label; coordinator chose the
reachable count, 'window'); Chat total exact once Beeper's list is fully read. Fonts: Eugene reversed
the unification, so list-text (Menu font) and the reader font stay separate; phone Settings card has
'Menu font' beside 'Reader font', linked both ways. Live read-only (counts): work Inbox 118 and
personal 770 threads in 30 days, Beeper 1,040 chats. 467 tests, 466 pass, 1 skipped by design (after
the release edits); beta 1.0.124 CLI verified 448,025 B; prototype build restored. NOT done: bridge restart (1.0.123 + 1.0.124 bridge parts; Eugene asked whether to
restart once after the bookmark lands), G2/phone checks.

2026-11-30 UTC beta 1.0.123: reader-bridge follow-up (dispatch ctx_f56765186bc4; 5264d8a, merged
d63ea21; report reader-bridge/.local/reader-archive-report.md). POST /api/reader/refetch and
/api/reader/archive (Save Page Now behind a confirmation, availability polled ~3 min, errors like
'Wayback could not save it (HTTP 520)'), capability readerArchive; app: 'Fetch again' (link, not
converting) and 'Save to Wayback…' (failed link) in the document menu and phone card, a failed link
opens on its reason and the two choices; nine languages (widest es 'Guardar en Wayback…' 201 px).
Stubbed fetches only; no real Save Page Now sent by the worker. 454 tests, 453 pass, 1 skipped by
design (after the release edits); beta 1.0.123 CLI verified 447,185 B; prototype build restored. The
bridge part needs a restart (asked of Eugene). Send to HUD Desk
bookmark dispatched to the same worker (ctx_b00ba78c1916, task task_9a824ea645cf) with archive.today
/ Wayback snapshot pages added (Eugene: 'what if it's not a gifted link and just an old archived
article?').

2026-11-30 UTC Eugene: 'for the CAPTCHA or bot check on archive.today, can I just click manually from
G2 or the even app to get past that page?' Answer: no: the G2 cannot render reCAPTCHA; a solved
CAPTCHA clears only the browser that solved it (the bridge fetches separately and got the CAPTCHA
page for archive.ph/92MeY); the Even WebView reaches only whitelisted origins and cannot read another
origin's page. He chose (asked) 'Send to HUD Desk': a bookmark in his phone's Chrome sends the page he
sees (NYT gift link, a page he passed a CAPTCHA on) to the Reader; an add-only Reader key; CORS + Private
Network Access preflights; form-POST fallback when a site's CSP blocks fetch; phone Reader card shows
the bookmark code. Brief written (session scratchpad followup-send-page.md); QUEUED for the
reader-bridge worker after it reports Fetch again / Save to Wayback (same files). Needs a bridge
restart (ask).

2026-11-30 UTC beta 1.0.122: session-source follow-ups (99fd1d3 bracketed row; ebcbae1 CJK word;
merged 0bb1bbe). Eugene: 'Sessions : All [Orca] Outside Orca with the square brackets indicating the
selection'. filters.ts originToggleRow; widest native es 337 / ja 322 px of 544 (ja 42 of 48 bytes);
every pixel font draws it whole. zh/ja read 'Orca Orca 以外' with the first translation; the worker
chose '非 Orca' (zh-Hans, zh-Hant, ja) and '비 Orca' (ko) over 'others' because the word also stands
alone in the Filter by Agent label ('[非 Orca · Claude]'); a test checks no outside word starts with
the Orca word. 435 tests, 434 pass, 1 skipped by design (after the release edits); beta 1.0.122 CLI
verified 444,630 B; prototype build restored. NOT done: G2 check.

2026-11-30 UTC Eugene reversed the font unification: 'go back to separating the fonts for the menus
versus the reader pages ... because I do want the menu pages to be faster. but this time make sure
that the font selection is also available on the even app settings so that the user can select the
font separately for menu and the reader'. Sent to row0-range (msg_fe0cb9272e90): keep 1.0.120's
list-text menu font and the reader font separate, names 'Menu font' / 'Reader font', phone Settings
'Glasses reader' card gets a Menu font select beside Reader font; row 0 and bridge totals unchanged.
And: 'on the G2 can you show sessions in a row like Sessions : All [Orca] Outside Orca with the square
brackets indicating the selection' -> follow-up to session-source (dispatch ctx_f070b34e9aa7, task
task_2e5fa29cc67e).

2026-11-30 UTC Reader links refused by sites (Eugene: two NYT gift links failed 'site refused the
fetch, no archive copy'; he archived one on archive.ph by hand: 'is it possible to do the manual steps
... can it get past the captcha step? ... notify the human or Claude channels/Hermes agent ... a
refresh option'). Checked: the bridge never uses archive.ph (design: CAPTCHAs); a plain GET of his
snapshot archive.ph/92MeY and of archive.ph/newest/<url> from this PC returns the reCAPTCHA page, so
archive.ph is closed to the bridge for saving and reading; no CAPTCHA solving by the bridge or any
agent. With his OK ('Yes, test it'): one anonymous Wayback Save Page Now GET for the first article ->
HTTP 520, no capture (availability API empty). With his OK ('Test a PC browser fetch'): headless
Chrome (temporary profile, route.json proxy, browser exit IP <exit IP> = expectedExitIp, default
user agent) on the gift link -> NYT's captcha-delivery bot challenge (1,620 B, no article); stopped
there, profile deleted, no browser fallback built. Paste the text on the phone works today. He chose
to build Wayback + Fetch again anyway: follow-up to the reader-bridge worker (dispatch
ctx_f56765186bc4, task task_05137af64b55): POST /api/reader/refetch, POST /api/reader/archive (Save
Page Now, per document behind a confirmation: it publishes the link publicly; coordinator's rule, not
automatic), app menu + phone card rows, nine languages. Bridge part needs a restart (ask).

2026-11-30 UTC beta 1.0.121: worker session-source (dispatch ctx_96f9b4341ad9; 912edf1, merged
0140173; report session-source/.local/session-source/report.md). Setting view-origin: All (default),
Orca (panes + chat:), Outside Orca (local: + hermes:; Hermes there because Filter by Agent already
isolates it), row 0 of every Filter by Agent / Filter by Workspace page (click cycles), applied to the
Coding list, its count (app/src/main.ts count argument only) and the Filter by Agent label ([Orca],
[Outside Orca · Claude]); phone Filters card three-way. Live read-only counts: 57 rows = Orca panes 14,
Orca chat 1, plain CLI 30, Hermes 12; Coding list All 45, Orca 15, Outside 30. Ctrl+P finder still
lists all sessions. 432 tests, 431 pass, 1 skipped by design (after the release edits); beta 1.0.121 CLI verified
444,733 B; prototype build restored. NOT done: G2
and phone check.

2026-11-30 UTC dispatched row0-range (dispatch ctx_c0fc8e709a96, task task_6cca885308a8, claude,
child worktree). Eugene: 'unify the font menu into one single one for the main menu and the
sessions' and row 0 of Coding/Email/Chat/Reader lists: unread next to the module on the left
('[Email 388]'), 'HUD Desk <version>' centred, the range shown on the right ('1-10 of 16,454'), no
'N sessions'/'N unread' on the right. Undoes 1.0.120's separate list font (reader font for both).
Email/Chat totals need bridge fields total/totalExact (single Gmail label: labels.get threadsTotal;
IMAP STATUS; else inexact '120+'), so a bridge restart will be needed (ask Eugene). session-source
told about the row-0 overlap (msg_39f86c406e29).

2026-11-30 UTC dispatched session-source (dispatch ctx_96f9b4341ad9, task task_9e428691c9e4, claude,
child worktree). Eugene: 'in filter by session or filter by workspace, we need a toggle to show only
orca sessions or sessions outside orca. because there are a lot of background sessions I cannot see
that our clogging up the sessions list'. App-only: Sessions All (default) / Orca (Orca terminals +
chat: rows) / Outside Orca (local: plain CLI + hermes:, worker to confirm Hermes's place) as the first
row of Filter by Agent and Filter by Workspace, on the phone Filters card too; live counts per origin
read-only. Open worktrees: reader-bridge, reader-app, list-fonts (merged; closing asked of Eugene),
session-source (running).

2026-11-30 UTC beta 1.0.120: worker list-fonts (dispatch ctx_0fab08eda3ef, task task_7d7eb76e657f;
197368a + merge a2a74a1, merged 17739ed; report list-fonts/.local/list-fonts/report.md, archived to
.local/worktrees when the worktree closes). Eugene: 'the main menu also gets the same option of fonts
as the sessions themselves ... add the font selection to the main menu's context menu too'. List font
'list-text', separate from the reader font, Native default; Coding, Email, Chat, Reader lists and the
agent/workspace/label/network pickers drawn as the reader's four tiles, rows from y 144 (Native 10,
Terminus 6x12 22, Scientifica 5x11 24 rows); 'Font: <name>' (id 1004) ends every module list menu
(widest 208 px, fr). Worker asked (pixel move > 2x native); coordinator chose its option B: busy dot
every 1 s in pixel lists (PIXEL_LIST_DOT_MS; 0 = still mark), pending dot writes dropped on a swipe.
Simulator median/worst ms per slow swipe: Native 2.8/5.6, Terminus 11.0/20.2, Scientifica 11.3/23.4;
page turn 8.3 vs 47 ms; G2 estimate ~2.2x native per move (from published host-call timings, not
measured). 427 tests, 426 pass, 1 skipped by design (after the release edits), build pass; beta
1.0.120 CLI verified 444,058 B; prototype build restored. NOT done:
G2 check (decides whether B or a still mark), a phone control for the list font, Chat/Reader page
size (8, bridge-fixed).

2026-11-30 UTC beta 1.0.119: the Reader. Workers reader-bridge (dispatch ctx_01f3d3073106; 36f15ef,
merged 04a0148; report .local of its worktree: reader-bridge-report.md) and reader-app
(ctx_c40bb748ed78; e224266, merged 2692f98; report reader-app/.local/reader-app/report.md). Bridge:
.local/reader library, /api/reader/list|doc|add|position|convert|remove behind token + private-host
gate, capability modules+reader and readerEngines; links via fetchPublic (generalised from
remote-image) + Readability -> Markdown, Wayback fallback, no archive.today; folder watch + 60 s
scan, links/junctions not followed, never writes there; PDFs Marker when configured else pdf.js text
layer; Claude (`claude -p --safe-mode --tools Read --permission-mode dontAsk --allowedTools Read(./**)
--strict-mcp-config --no-session-persistence --output-format text`) and Codex (`codex exec --sandbox
read-only --ignore-user-config --ephemeral ... --image pages`) only per document; flags checked
present in Claude Code 2.1.322 and codex-cli 0.172.0 (help text only). New deps @mozilla/readability
0.6.0 Apache-2.0, linkedom 0.18.15 ISC, pdfjs-dist 6.5.438 Apache-2.0 (optional @napi-rs/canvas
1.2.1 MIT); npm install in main. Real Marker on a synthetic 2-page PDF: 29.8 s. App: Reader fourth in
row 0 (count = unread documents), 8-row list, opens at the saved character offset in any font,
position saved 1.5 s after a page turn, long-press Convert (offered engines; Claude/Codex/Remove ask
first), phone Reader card, 41 strings in nine languages, demo + store-preview documents; keys page row
'Modules Ctrl+1 2 3 4'. Eugene chose (asked): folder %OneDrive%\HUD Desk Reader (Windows'
Documents known folder on the bridge PC is %OneDrive%\Onenote Links, so the default was wrong);
config.local.json reader { folder, markerPath <marker venv>\Scripts\marker_single.exe }
(gitignored; backup in the session scratchpad). Bridge restarted with his approval ('Yes, restart
now'): old supervisor 17084/server 13532/whisper 4884 (ownership checked: pid file, tree, 8787 owner);
new supervisor 45492, server 20492, whisper 40480 --vad; local and tailnet healthz 200; read-only:
modules coding+email+chat+reader, readerEngines text/marker/claude/codex all true, library empty, the
folder exists. Store: description rewritten with a Reader section (Pictures, Keyboard, Display lines
shortened; 'Runs on your PC; Claude and Codex only when you pick them'), review release notes for
1.0.119 in eight languages (description 1,998 chars). 417 tests, 416 pass, 1 skipped by design (run
after the release edits), build pass; beta 1.0.119 CLI verified 441,709 B; prototype build restored.
NOT done: first real link/PDF/Claude/Codex conversion (Eugene's); G2
check; Mac run; the phone card cannot show the folder path (needs a contract field).

2026-11-30 UTC dispatched (run run_f2dcd8e55c36, claude workers in child worktrees; briefs carry a
shared bridge API contract for /api/reader/*):
(1) reader-bridge (dispatch ctx_01f3d3073106, task task_b2fa56522d3c) and (2) reader-app
(ctx_c40bb748ed78, task_b0691272016a). Eugene: 'can we just build the reader now so it's done then
submit to evenhub with the reader included?'; asked and chose: intake = paste a link or text on the
phone page + a watched PC folder (Documents\HUD Desk Reader); formats = web articles (Readability;
Wayback fallback; never archive.today), PDF, text, Markdown (no EPUB); PDF engines = Marker when set
up (his: <marker venv>/Scripts/marker_single.exe, to go in config.local.json reader.markerPath
after merge), the PDF text layer for everyone, and per document Claude or Codex ('also Codex, Per
document in addtion to Claude') through the user's own CLI logins, read-only, with a confirmation
page. Workers may not run the real Claude/Codex CLIs (stubs only). The 1.0.118 public submission waits
for the Reader (Eugene).
(3) list-fonts (ctx_0fab08eda3ef, task_7d7eb76e657f). Eugene: 'the main menu also gets the same
option of fonts as the sessions themselves, not just the Native font ... add the font selection to the
main menu's context menu too'. Coordinator's default: a list font separate from the reader font
(Native default); worker to measure cursor-move time (1.0.10's image list was rejected as too slow).

2026-11-30 UTC store texts (Eugene, in the portal's Edit description dialog): it has Category, one
About field (2,000) and Tags (5), no language choice; Basic info has one tagline. So the translated
store/description.<tag>.txt files, store/translations.json and the 'Paste: other languages' taglines
were deleted at his request ('delete them?' after 'Should I delete them?'; still in git at 33f23ba).
Kept: the per-language review release notes (store/features.md 'Paste: review release notes'; a test
now checks one note per app.json supported_languages entry) and the app's nine menu languages.
Description edits the same day (33f23ba): 'Reader:' -> 'Display:' (Eugene: 'we haven't built the
reader yet right? why is that in the description?'; the line described the reading view, the Reader
module is not built), licence lines -> 'Source: ...' + 'Fork of: https://github.com/2ero20ne/orca-glass
under MIT License' (his wording), category Productivity (his suggestion, agreed). Portal: Eugene is
pasting the description himself; review of v1.0.94 cancel, screenshots and the 1.0.118 submission are
his clicks (the agent's cancel-review click was refused by the auto-mode check). 377 tests, 376 pass,
1 skipped by design.

2026-11-30 UTC Eugene: 'go ahead' (to: cancel the v1.0.94 review, update the description, submit
1.0.118 for review with release notes in the eight supported languages). Prepared: store/features.md
'Paste: review release notes (public submission of 1.0.118)' (en, zh with Simplified then
Traditional, fr, de, it, ja, ko, es; 151-265 chars; agent translations). In the portal (Chrome
Profile 5, exit IP checked) the cancel-review control is the x on the 'Review in progress...' bar in
Store listing > Publish to hub (the docs also name Builds > build detail > Cancel review); the
agent's click on it was refused by Claude Code's auto-mode safety check ('Destructive or Unwanted
Actions'), so NOTHING was changed: v1.0.94 still In review, description and screenshots unchanged,
nothing submitted. Waiting on Eugene to cancel the review himself (or approve the agent doing it in
a mode that allows it). Per the 1.0.97 entry the listing's screenshots include Outline (removed in
1.0.97; not re-checked today): check and replace before submitting (store/screenshots/21-chart-labels.png is the current picture view).

2026-11-30 UTC Eugene: 'close the worker worktrees. i have signed into the portal now'.
(1) Worktrees: blex-pixels, chart-labels, chat-all-off, chat-times, cjk-glyphs, dim-backgrounds,
store-languages, ui-languages (all merged into main, clean) removed through Orca (worktree rm
--force); each app/node_modules junction unlinked first (main's app/node_modules intact, 21
entries before and after); local branches deleted (git branch -d); origin worker branches kept.
Their .local files archived first to .local/worktrees/<name>/ (gitignored; so the report and preview
paths under %USERPROFILE%/orca/workspaces/orca-glass/<name>/.local/ in older entries now live
there); the Fusion Pixel download to .local/font-src/fusion-pixel-12-bdf-2026.11.10/ (12 files,
75,009,566 B). The empty chat-voice folder was deleted; Orca still lists it (its removal was
accepted 2026-11-27 with another branch choice): remove it in Orca's sidebar or it clears after an
Orca restart.
(2) Portal (Chrome Profile 5, exit IP <exit IP> = expectedExitIp, read-only): the Store listing
has one name (HUD Desk), one tagline and one description, no language switch; every Edit control is
inert while v1.0.94 is In review (submitted 2026-11-27 16:23 portal time, still 'Awaiting review';
the description in review still names Outline, removed in 1.0.97). Public v1.0.36; beta v1.0.118.
Even Hub docs (docs/ship/app-submission, updated 2026-10-09): 'When you submit for review you
provide release notes for each supported_language' (now eight: en, zh, fr, de, it, ja, ko, es);
no mention of per-language descriptions or taglines. docs/ship/packaging: supported_languages valid
values en, de, fr, es, it, zh, ja, ko. So per-language description fields remain unverified (the
editor is locked during the review). Key stats on the listing page: listing views 558, installs
all time 52, current 41, weekly active users 7, weekly return rate 14.29 %, median use 3.64 min per
user per week, likes 2. Nothing edited, submitted or withdrawn.

2026-11-30 UTC store-languages follow-up merged (merge 0f0a30f on its branch, merged into main 3b99616;
report %USERPROFILE%/orca/workspaces/orca-glass/store-languages/.local/store-languages-report-2.md).
All nine descriptions use the app's 1.0.118 words (a new test pins them per language); the glyph
claim says Chinese, Japanese and Korean. Characters: en 1,990, ja 1,330, zh-Hans 1,101, zh-Hant
1,128, ko 1,326, fr 1,986, de 1,988, it 1,979, es 1,981; store/translations.json has the new hash.
Differences kept on purpose (report): scanlines not Tube, de 'Hintergründe' where the menu says
'Stil', es 'fuentes' where the menu says 'Letra', others. The worker found main c6a1205 (beta 1.0.118)
failing npm test: tests/session-list.test.mjs still expected supported_languages ['en'] (the
coordinator changed app.json in the release step after running the tests); fixed by its test change,
now 379 tests, 378 pass, 1 skipped by design, build pass. The uploaded 1.0.118 package is not
affected (the failure was a test expectation). App unchanged, no beta. Per-language listing check
(read-only, same day): Chrome Profile 5 exit IP <exit IP> = route.json expectedExitIp; the
Even Hub portal asked to sign in (hub.evenrealities.com/login; the agent does not sign in), so the
Store listing page was not seen. Even Hub CLI `update --help`: one --name (1..20), --tagline
(1..50), --description (1..2000; the earlier '1,024' note was wrong), no language option; the
manifest's supported_languages is the only language field found. Whether the portal takes a
description per language: still unknown (Eugene can look under Store listing). Nothing pasted;
native reviews pending.

2026-11-30 UTC beta 1.0.118: worker ui-languages (dispatch ctx_7209ad633357, task task_858b1dc81bab;
53df6bb + 33e22a7, merged d74e6e8; report
%USERPROFILE%/orca/workspaces/orca-glass/ui-languages/.local/ui-languages/report.md). Menus in en,
zh-Hans, zh-Hant, fr, de, it, ja, ko, es, one file each in app/src/i18n/ (agent translations, native
review pending). Phone Settings > Language: Automatic first (navigator.languages; zh-TW/HK/MO/Hant ->
zh-Hant, other zh -> zh-Hans; re-read on languagechange), saved en/ja kept; installs with nothing
saved now follow the phone. SDK 0.0.16 has no Even-app language (getUserInfo: uid, name, avatar,
country); whether the Even WebView reports the Even app's or Android's language: unverified.
Chat Yesterday/weekday and Usage times localized; Compare fonts sample per language. Width test
(tests/ui-languages.test.mjs) measures non-ASCII at 21 px Arial, CJK/Hangul 21 px (firmware CJK
advance unmeasured); it shortened de/fr/es/it strings and five existing Japanese ones ('フォント:'
-> '書体:', 'すべてのコーディングセッション' -> 'すべてのセッション', 'アーカイブしました' ->
'アーカイブ済み', '[クリックで選択]' -> '[クリック:選択]', 'トークン消費中' -> 'トークン燃焼').
Gesture terms confirmed from Even's pages for de and ja only. app/app.json supported_languages
en, zh, fr, de, it, ja, ko, es (the CLI's list; one zh). 374 tests pass, 1 skipped (the width-report
test, skipped by design), build pass; beta 1.0.118 CLI verified 431,225 B, changelog's non-ASCII
intact (ls --json); prototype build restored. Not translated: bridge messages, Email list dates ('29 Nov');
voice input for new languages uses the English Whisper path. Pixel-font gaps (old): Cronyx 17
ASCII only (accents fall back to the WebView font), Sony 8x16/Cronyx lack '…' and '’'.
NOT done: G2 check; native reviews; store-languages (held) to align its menu terms with app/src/i18n/
and say Korean in the glyph claim.

2026-11-30 UTC beta 1.0.117: worker cjk-glyphs (dispatch ctx_822e93d2418d, task task_604d55808586;
9818cfe, merged d3971a5; report %USERPROFILE%/orca/workspaces/orca-glass/cjk-glyphs/.local/cjk-glyphs/report.md).
Download with Eugene's OK (2026-11-30, by name and size): fusion-pixel-font-12px-monospaced-bdf-
v2026.11.10.zip, 37,505,562 B, sha256 bbf8efa3...b2c0a5, GitHub TakWolf/fusion-pixel-font; its
zh_HK BDF = the pinned FUSION_SHA256 (same release); kept as data in the worker's
.local/font-src/ (not copied to this checkout). CJK_12 6,590 -> 12,248 glyphs: 2,350 KS X 1001
Hangul + 94 compatibility jamo (ko variant), 3,214 GB2312 Hanzi (zh_hans; 3,513 already present keep
their HK rows, 636 of them differ from the zh_hans shape), 36 rare level-2 Hanzi in no variant left
out (GB2312_ABSENT); old glyphs and Latin tables byte-identical; isWide adds U+A960-A97F;
build-fine-fonts.py pins every variant, --wide-extend. Table gzipped 104,865 -> 172,430 B; app JS
993,543 -> 1,299,095 B. Licence file unchanged (the zip's four notices were in it); FONT-LICENSES
heading names zh_HK, ko and zh_hans. 358 tests, build pass; beta 1.0.117 CLI verified 402,056 B
(was 323,498); prototype build restored. Preview checked:
.../cjk-glyphs/.local/cjk-glyphs/chat-ko-zh-hans-terminus.png. NOT done: G2 check; NFD Hangul
(conjoining jamo) still drawn by the WebView font; in 11 px-line fonts (Scientifica, GohuFont) CJK
rows touch (as Han did before); the store description's glyph claim ('with Chinese and Japanese')
waits for the store-languages follow-up (that branch holds the description block).

2026-11-30 UTC store-languages reported (d78bd70 on eugene8080/store-languages, NOT merged; report
%USERPROFILE%/orca/workspaces/orca-glass/store-languages/.local/store-languages-report.md):
English block 1,989 chars now says 'Menus in English, 简体中文, 繁體中文, Français, Deutsch, Italiano,
日本語, 한국어 and Español' (so it is held until ui-languages merges, or it would claim menus that do
not exist); store/description.{ja,zh-Hans,zh-Hant,ko,fr,de,it,es}.txt (1,099-1,989 chars, 29 lines
each), taglines (<= 50 chars, the Even Hub CLI limit) in store/features.md 'Paste: other languages',
store/translations.json sha256 test (a changed English fails until re-translated). Its menu terms
were chosen without the app's new strings: align them with ui-languages' i18n before release.
Found: app/app.json supported_languages is ["en"]; the Even Hub CLI accepts en, de, fr, es, it, zh,
ja, ko (one 'zh'); set it in the release that ships the nine languages. The CLI caps --description at
1,024 chars (the portal paste takes 2,000). Portal per-language fields: not checked.

2026-11-30 UTC beta 1.0.116 (Eugene: 'when I'm in chat filtering networks, when all networks is on,
clicking on all networks should turn everything off.'). Worker chat-all-off (dispatch
ctx_e2dfb89dd397, task task_71f422376cd9; 86d034d, merged 361ac79): Chat.toggle(null) from all ->
none (empty Set, saved '[]'), from none or some -> all; one network from none selects just it; the
glasses picker keeps its cursor on the All row. With no network the Chat list shows only the Filter
row ('[None]', '0 unread chats', no bridge call). Phone list unchanged (no All row). 355 tests,
build pass; beta 1.0.116 CLI verified 323,498 bytes; prototype build restored. App-only. NOT done:
G2 check.

2026-11-30 UTC dispatched (run run_f2dcd8e55c36, claude workers in child worktrees under
%USERPROFILE%/orca/workspaces/orca-glass/; briefs self-contained, no beta/bridge/push by workers):
(1) ui-languages (dispatch ctx_7209ad633357, task task_858b1dc81bab). Eugene: 'I think we should
mirror the even apps own language support.' App menus in Even's nine: en, zh-Hans, zh-Hant, fr,
de, it, ja, ko, es; with nothing saved the phone's language (Automatic), saved en/ja kept; Chat
'Yesterday'/weekday localized; every glasses string measured against its width limit; bridge
strings listed, not translated. (2) store-languages (ctx_7784f16bbe48, task_d412004f2069).
Eugene: 'yes, we should translate ... the app description in the different languages for the
store.' store/description.<tag>.txt for the eight non-English languages (ja refreshed from the
current English), taglines, store/translations.json hash test so a changed English description
fails until re-translated. Whether the Even Hub portal takes per-language text: NOT checked.
(3) chat-all-off (ctx_e2dfb89dd397, task_71f422376cd9). Eugene: 'when all networks is on, clicking
on all networks should turn everything off.' Chat.toggle(null) from all -> none (saved '[]').
NOT started: Korean (Hangul) and Simplified Chinese glyphs in the pixel fonts. They need the
Fusion Pixel 12 px monospaced BDF release (fusion-pixel-font-12px-monospaced-bdf-v2026.11.10.zip,
37,505,562 B, GitHub TakWolf/fusion-pixel-font, the release the zh_HK table came from); download
asked of Eugene. All translations are agent translations; native review pending.

2026-11-29 UTC beta 1.0.115 (Eugene: 'use the user phone's time zone instead. this should be
dynamic as this app is public. would it be better to have a timezone selector on the phone rather
than a dynamic change?'; coordinator recommended automatic, no selector). Worker chat-times
follow-up (dispatch ctx_827e3e475a17, task task_96319f648128; fff1818, merged). chat.ts chatTime/
chatColumns read the WebView's zone at every call (Intl.DateTimeFormat().resolvedOptions().timeZone)
and cache formatters by that zone name (a formatter made without timeZone keeps its creation zone;
checked in V8); main.ts no longer passes the bridge zone; bridge timeZone field and bridgeTimeZone
removed (live at the next bridge restart; the running bridge still sends it and the app ignores it).
353 tests, build pass; beta 1.0.115 CLI verified 323,479 bytes; prototype build restored. NOT done: whether the Even app's Android WebView reports a zone change
without an app restart (unverified on a phone; Usage 'Phone' mode has the same open check); G2 check.

2026-11-29 UTC bridge restarted with Eugene's approval ('yes restart the bridge') for 1.0.113's
bridge parts: old supervisor 18600/server 18932/whisper 22848 (ownership checked: pid file, tree,
8787 owner); new supervisor 17084, server 13532, whisper 4884 --vad; local and tailnet healthz 200;
modules coding+email+chat, imageLabels true. Read-only, counts only (GET, tailnet origin: the chat
routes answer 403 on 127.0.0.1): chat page 0 8 rows, all with unreadCount, 3 unread with a count,
0 marked-unread without one; timeZone America/Whitehorse (the PC's Windows zone, Yukon Standard Time,
UTC-7), so Chat time labels follow Yukon days and times. Coding: the plain Claude rows of this repo
now read 'Orca Glass super app S0 E1 orchestration' (ai-title): three of them (this session's
current transcript, busy, plus two earlier transcripts with the same ai-title, idle), beside the
Orca terminal row; Orca still has no pane/session record for this terminal. G2 check pending.

2026-11-29 UTC Eugene (on 1.0.113's Compare backgrounds page): 'the background pixel brightness
looks the same as the foreground text ... maybe it's a eye trick. can you double check?' Checked
(read-only): the 1.0.113 page rendered from git 24e3df9 (Terminus, App brightness 15) hands the
Even app text/labels at 255 (Ink 15, 8,474 px) and every pattern pixel at 17 (Ink 1, 16,961 px with
Halo on); Dim replies' sample at 136/153 (Ink 8-9), 1px frame Ink 2, Left bar Ink 5, Underline Ink
4. The SDK passes raw 0-255 greys; the Even app converts them to the glasses' 4-bit greys
(ImageRawDataUpdateResult imageToGray4Failed). So the app is right; what the G2 shows for low greys
is unmeasured. Hints the G2's low greys are much brighter than 1/15: G2oom draws on/off dots, not
greys; Eugene called 1.0.83's 16-grey pictures 'all bad'. Asked Eugene for two G2 checks: (1) is the
Dim replies sample (Ink 8-9) dimmer than the other samples; (2) reader text at App brightness 1
(text then at Ink 1) vs 15. If greys barely dim, Dim replies and App brightness do little on the
pixel fonts and only pixel density dims (1.0.114's approach). Result (Eugene, same day): his App
brightness was 2, so text was Ink 2 and backgrounds Ink 1 (drawTurnRows keeps one step below the
text); 'with app brightness at 15, i can see the difference between the foreground and background
pixels'. G2 greys work. 1.0.114's half-density patterns kept: at low App brightness only density
can dim a background further.

2026-11-29 UTC beta 1.0.114 (Eugene: 'for the backgrounds with actual backgrounds, can you dim the
background's pixels? ie dim the lines, ink, dots, tube. also make dim replies the default and place
it second after none.'). The patterns were already at Ink 1 (inkByte 17), the lowest grey above
black; Eugene chose 'Fewer pixels' (asked). Worker dim-backgrounds (claude, dispatch
ctx_65c8c724d3b0, task task_96701c0ba739; a5a38f6, merged; report
%USERPROFILE%/orca/workspaces/orca-glass/dim-backgrounds/.local/backgrounds-dim/report.md, previews
in the same folder). Every lit band lights half its 1.0.112 pixels at Ink 1 (measured 0.4996-0.5018):
Ink 5/16, 1/4, 1/8; Lines 1/6, 1/8 dotted on the same rows (alternate lines offset 1 px); Dots 1/6
(8x8 Bayer 10/64), 1/8 (its lattice turned 45 degrees, x = 5y mod 8), 1/16; Tube 1/4, 1/8, 1/2
(scanlines and text-on-scanline dimming unchanged). All 16 options draw distinct pixels. Order None,
Dim replies, then as before, frame/bar/underline last; DEFAULT_TURN_BACKGROUND dimreplies; ids
unchanged, so a saved choice stays on its option (now at half); unknown value -> Dim replies. Widest
menu row 'Background: Dim replies' 207 px (< ~210). 353 tests, build pass; beta 1.0.114 CLI
verified 323,373 bytes; prototype build restored. NOT done: G2 check;
Japanese label widths not measured; store screenshot 17-backgrounds still shows the old options.
Eugene's phone keeps its saved background (he can pick Dim replies).

2026-11-29 UTC beta 1.0.113: worker chat-times (claude, dispatch ctx_244c05da2873, task
task_cd9fde0859a2; d9c0120 + ff97cbc, merged a4500c2; report
%USERPROFILE%/orca/workspaces/orca-glass/chat-times/.local/chat-times-report.md). (1) Chat rows in
WhatsApp Desktop style (Eugene: 'Riverly (in person){3} [22:17|WhatsApp]'): '{N}' after the title
(SessionColumns.titleSuffix, kept whole when menuTitle/compactRow shorten the title; marked-unread
with no count and read chats get none), right column [label|network] ('|' replaces '/'); chat.ts
chatTime by calendar day: today HH:MM, Yesterday, 2-7 days the weekday, 8+ DD/MM/YYYY, a future time
= today (his examples fit today = Monday 30/11/2026; he wrote 11/29, a Sunday). Days in the bridge
PC's IANA zone: bridge/beeper.mjs sends timeZone with each /api/chat list answer and unreadCount per
item; older bridge or unknown zone -> the phone's zone, no '{N}'. Widest common label
[30/09/2026|Messenger] 217 px of 242; longer network names shortened with '...'. The phone page has no
chat rows. Leading '/'/'-' read marks kept. (2) Eugene on G2 after his reboot: this coordinator showed
as 'for the backgrounds with actual...' (Orca: 'Orca Glass super app S0 E1 orchestration'). Cause
(read-only): live /api/threads had both the Orca terminal row and a plain Claude Code row; Claude
resumed into a new transcript (b14cc95b...) whose first user message is that request, and Orca's
profile-state.db has no pane/session record for this terminal since the reboot (bindings []), so the
plain row is not hidden. Fix: bridge/local-agents.mjs titles plain Claude rows by the newest
{"type":"ai-title"} record (Claude's own name), first prompt as fallback. The duplicate row itself
stays until Orca records the binding (why it has not: unverified). 350 tests, build pass; beta 1.0.113 CLI verified 323,222 bytes;
prototype build restored. NOT done: bridge restart (unreadCount, timeZone, ai-title need it; ask Eugene); G2 check. Until the restart the
app shows the new labels in the phone's zone without '{N}'.

2026-11-29 UTC beta 1.0.112: Blex missing pixels fixed (Eugene on 1.0.110: 'blex is now missing
pixels, in particular at the top and the bottom of characters'). Done by Orca worker blex-pixels
(claude, dispatch ctx_19edd9304f9f, task task_02f879dfcda3), commit 7118224, merged 6a220f7; its
report: %USERPROFILE%/orca/workspaces/orca-glass/blex-pixels/.local/blex-pixels-report.md. Cause
(measured against FreeType's anti-aliased drawing, 366 app glyphs): at wght 200 (stems 0.45 px) the
1-bit drawing cut stroke ends off in 146 glyphs (727 px; tops of b h n p u N, m's bottom row, M's
right stem), drew 67 glyphs a row high (composites above their own base letter) and shortened bars
(24 glyphs with an ink box >= 2 px smaller than Regular; T's bar 5 of 8). Fix: wght 250 + new
pixel-font-to-bdf.py --restore (align_rows puts each glyph on the anti-aliased drawing's rows,
restore_ends lights dropped stroke-end pixels and never makes a 2 px run; the build stops if a glyph
is off its rows or has a dropped pixel) and --ranges (BDF limited to the app's code points). After:
0 dropped, 0 off rows, 0 short boxes; 22 px restored in 19 glyphs, 61 moved down; 2 px parts in 24
glyphs (joins and solid marks; the bitcoin sign's touching bars). Why 250: 240 lost s's terminal,
255-275 draw a 2 px diaeresis dot. New test 'Blex keeps the tops and bottoms of its letters' (fails
on 1.0.110: 'm bottom row 13 !== 14'). Coordinator: merged, BDF copied to .local/fonts-prop, table
rebuilt here identical (line endings aside), 342 tests, build pass, review page regenerated.
Preview %USERPROFILE%/orca/workspaces/orca-glass/blex-pixels/.local/font-steps/blex-missing-pixels-wght250.png.
App-only. NOT done: G2 check.

2026-11-29 UTC beta 1.0.111 (Eugene: 'can you enable selecting the font, background, app brightness
in the even android app settings page?'). Phone Settings tab, first card 'Glasses reader'
(app/index.html #reader-card): Font (Native ~10x27 + Compare fonts' labels, 'mono' included),
Background (the Background menu's names), Halo checkbox, App brightness 15..1. phone.ts renderReader()
fills them from PhoneDeps.reader(); changes go through main.ts setReaderFont/Background/Halo/Ink, which
save the same storage keys as the glasses (reader-text + reader-font, reader-turn-bg, reader-halo,
reader-ink), refuse values not on the lists, and redraw an open reader or comparison page
(redrawReaderSettings; a comparison's '>' moves). Glasses-side choices call phone.render(). Lists are
rebuilt only when their options change and a focused list keeps its value (the page redraws on polls;
Android's picker may be open). New test (stubbed phone page): saves, redraw at ink 7, refusals,
phone redrawn after a glasses font choice. 341 tests, typecheck, build pass. NOT done: the phone page
not looked at on the phone or in a browser (no preview run); G2/phone check pending.

2026-11-29 UTC beta 1.0.110 (Eugene: 'The IBM Plex copy has non-single pixel thickness as well.
Please fix that.'; then 'check all the ones that you drew custom and make sure they are a single pixel
width'). Blex (Plex Regular from the Garmin repo) had 2 px parts in 31 ASCII glyphs: 2x2 dots
(. : ; ! ? i j), comma, curve corners (0 Q a g &), diagonal steps (2 z < > k), '"' merged into a 4x4
block. Only Regular and Bold were on this PC; Eugene approved downloading IBM's variable font (GitHub
IBM/plex, @ibm/plex-mono-variable@1.0.0, plex-mono-variable.zip 1,231,040 B, sha256 46bbde4a...,
data only, .local/font-src/plex-mono-variable-1.0.0/IBMPlexMonoVar-Roman.ttf, Version 1.000, wght
100-700, hinted; licence = the same OFL with RFN 'Plex'). Weights at 14 px (+ --thin): 100 8 thick
but C and = break, 200 6 (* 4 M N W w), 300 15, 400 30. Blex = ExtraLight + --thin. New in thin_stems:
a 2 px run whose two columns belong mostly to different outline pieces (outline_topology now returns
each piece's per-pixel share at the pen position) is two touching marks, not a stem: each goes to the
column where the hinted anti-aliased drawing has it (ExtraLight '"' was '##' -> one mark after the
cut; now '#.#'; also left and right double quotes). Joins kept 2 px (Eugene chose 'Keep 2 px at joins').
Blex app glyphs with 2 px parts: 26 of 366 (ASCII * 4 M N W w; others: accented N W, « ‹ ×, ® ¶ •,
ď's caron, ₦ ₩ ₫ ₴); 9 new glyphs from the newer font (dashes, overline, 4 blank spaces). Roboto's app
table unchanged by the split rule. Survey of the self-drawn fonts (scratch thick_survey.py, ASCII):
Blex 6 (joins), Roboto 8 (joins: M N V W ^ v w y), MS Sans Serif 20 4 (& 4 M N, the font's own
20 px bitmaps), Departure 0 (its 132 non-ASCII are heavy box lines, blocks, solid shapes). 340 tests,
build pass. Preview .local/font-steps/blex-thin-1.0.110.png. App-only. NOT done: G2 check.

2026-11-29 UTC beta 1.0.109 (Eugene: 'roboto mono is not adhering to single pixel thickness can you
fix it'). Survey (scratch thick_survey.py: exactly-2 runs on >= 3 rows/columns and 2x2 blocks): Roboto
Mono Regular at 14 px had 26 ASCII glyphs with 2 px parts (diagonals 2 px a step: k x y z K N V Z 7
4; curve corners: a b d g 8 R; 2x2 dots . : ;). Its variable font's wght axis (100-700): 100 Thin 8
glyphs but breaks '!' apart, 200 ExtraLight 8 (M N V W ^ v w y), 300 11, 400 26. Fix:
pixel-font-to-bdf.py --weight W (Pillow set_variation_by_axes; outline checks at the same fontTools
location); Roboto 8x19 = ExtraLight + --thin. thin_stems: a column that alone goes on past both ends
of a 2 px run is a stem going through and is kept (ExtraLight's M had its left stem jog to the
diagonal's column); an end both columns pass (bars, J's top) decides nothing. Blex's app table is
unchanged by it (9 Cyrillic/No. glyphs outside the app's ranges differ). Roboto: 311 app glyphs
change; 2 px left only where strokes meet, in M N V W ^ v w y (Helvetica 17 and Galmuri14 have the
same at A M V X / M N X). Roboto Mono's OFL names no Reserved Font Name, so 'Roboto' stays. Build
reports beta (U+03B2, not in the app) with its counter closed at ExtraLight. 340 tests, build pass.
Preview .local/font-steps/roboto-thin-1.0.109.png. App-only. NOT done: G2 check.

2026-11-29 UTC beta 1.0.108 (Eugene on Compare fonts: 'narrow [the gap] between native text and the
first font in the list so that the gap between the two rows is the same as the other gaps'; the
'swipe to choose click to use double click to go back' text and the page number in Terminus 6x12,
'scientifica looks too small compared to the rest'; 'make the "swipe" left aligned with the font
names'). Measured between letters (name + 'Quick brown fox'; box drawing fills each row's line):
Native's letters y 8..23 in store/screenshots/native/18-compare-fonts.png (NATIVE_LETTER_ROWS); the
pixel rows 3-10 px apart on page 1 (median 7.5), 4-5 on page 2 (median 5); under Native 14 and 12.
NATIVE_COMPARE_ROW 30 -> 23 gives 7 and 5 (the first row's line now starts at y 27, inside the
transparent Native text container y 2-29). Back row: COMPARE_BACK_FONT 'terminus', its text's first
ink at labelX (x 14, the names'), page number still right-aligned; COMPARE_BOTTOM keeps the back row's
line 2 px above the frame (without it a 12th font fit on page 1 and Terminus's descenders touched the
frame); pages stay 11 + 6. New test pins the gap (within the page's gaps, within 1 px of their
median), the Terminus 'S' at x 14 and the bottom margin; it fails on 1.0.107. 340 tests, build pass.
Previews .local/font-steps/prop/compare-{1,2}-1.0.108.png (Native row composited from the simulator
capture, sentence at x 173). App-only. NOT done: G2 check; the store screenshot 18-compare-fonts
still shows the 1.0.102 layout.

2026-11-29 UTC beta 1.0.107 (Eugene on 1.0.106: 'The IBM Plex Copy [Mono] font is missing some
pixels. For example, the X and the W, the lines are not continuous. ... double check all of the
fonts that you drew'). Cause: 1.0.106's pixel-font-to-bdf.py --thin cut one column of every 2 px
run on 3+ rows, also where two 1 px strokes meet: M W w x (and Ŵ ŵ ₡; Cyrillic М м х ҳ and Ẁ-ẅ
outside the app's ranges) had strokes cut off (capital X was intact; lowercase x was split).
Fix (scripts/pixel-font-to-bdf.py): thin_stems cuts only if the lit pixels around every removed
pixel stay one 8-connected group and the glyph keeps its pieces and counters, else tries the other
column, else keeps the run 2 px (11 glyphs, e.g. W's middle peak, x's crossing). New for every
outline font: outline_topology counts the outline's pieces and counters unhinted at 16x16 samples
per pixel; join_breaks fills a 1-bit gap only when the glyph has more pieces than its outline,
through pixels the hinted anti-aliased drawing covers >= 35 %; the build fails if a break is left.
(Two earlier tries that placed the unhinted outline over the 1-bit drawing were wrong: hinting moves
accents and macrons ~1 px, so they thickened macrons and joined tildes to letters; not shipped.)
Findings: IBM Plex Mono's '#' (open bars), dotted '0' and fraction slash with a gap (also in ¼ ½ ¾)
are its design (checked at 28-40 px). Roboto Mono: 3 real FreeType gaps (Ӆ Ӎ Ԓ, tail cut from the
stem), joined; Cyrillic is not in the app, so the app's Roboto table is unchanged. MS Sans Serif 20
is the font's 20 px bitmap strike (BDF rebuilt byte-identical). Check of every app table against its
source file (scratch source_compare.py): Terminus, Misc Fixed 6x13 and 7x14, UW ttyp0 8x15/9x17,
Helvetica 14/17, Galmuri11/14, Ark Pixel 16, Cronyx 17, Sony 8x16, MS Sans Serif 20 identical pixel
for pixel; Scientifica loses 2 pixels its font draws outside the 5x11 cell (top of U+00A6, left of
U+019D); CJK_12: 130 half-width glyphs centred (+3 px, no pixel lost), U+3031/3032 (vertical-text
marks taller than the cell) clipped. Departure Mono and GohuFont: official releases downloaded
again with Eugene's OK (2026-11-29, data only, .local/font-src/: DepartureMono-1.500.zip 82,890 B
sha256 bf3e4805..., GohuFont tag 2.1 gohufont-uni-11.bdf 200,325 B sha256 c6bbb029...). GohuFont: all
946 glyphs identical to the BDF. Departure: all 1,069 glyphs equal a fresh FreeType drawing, no ink
outside the 7x14 cell, every outline point on a whole pixel at 11 px, 1-bit = anti-aliased >= 50 %
everywhere (largest grey sliver 4/255); its (c) and (R) with open sides are the design. New test: every reader font draws A-Z, a-z (not i j) and 1-9 as one
8-connected piece (fails on 1.0.106 with 'blex14 M: 2 pieces'). 339 tests, build pass. Preview
.local/font-steps/blex-fix-1.0.107.png; review page regenerated. App-only. NOT done: G2 check.

2026-11-29 UTC beta 1.0.106 (Eugene: 'menu can you add a mono suffix to the names of the fonts that
are mono? what happened to IBM Plex mono, can you add it?'). Compare fonts (the selector) labels
every monospace font '<name> <cell> mono' (cell fonts, and Sony/Roboto/Blex on the proportional
path, isMonospace = one ASCII advance); Roboto Mono 14 shows as 'Roboto 8x19 mono' (Departure
precedent). The long-press menu row keeps the name without 'mono' (fineMenuLabel): with it,
'Font: Misc Fixed 7x14 mono' is 238 px, past the ~210 px the glasses show. Labels now end at up to
x 157, so main.ts compareGap pads Native's row with spaces until its sentence starts right of
every label (6 spaces, sentence at x 173, was 2 / x 153); all pixel sentences follow. IBM Plex
Mono (the Garmin grid face's typeface; left out in 1.0.105 because FreeType's 1-bit drawing gives
I l f T k 2 px stems at 13-14 px): pixel-font-to-bdf.py --thin keeps one column of any stem drawn
exactly 2 px wide on 3+ rows (the column the anti-aliased drawing covers more); 14 px, 8 px cell,
capitals 10, line 19; named Blex (the OFL reserves 'Plex'; a converted font is a Modified Version;
Blex is the name others use for converted Plex). 338 tests, build pass; beta 1.0.106 CLI verified
321,390 bytes; prototype build restored; review page has Blex (stem/bar 1/1). Previews
.local/font-steps/prop/compare-*-with-native.png (Native row from the store screenshot, its
sentence shifted to x 173). App-only. NOT done: G2 check.

2026-11-29 UTC beta 1.0.105 (Eugene on 1.0.104: 'keep galmuri14,helvetica 17, cronyx17. remove the rest
of the new ones. I only want thin, single pixel thick fonts. are there more options single pixel
thick?'; then 'are there any fonts from my Garmin watch faces from the Claude widget repos we can
use? I liked those fonts.'). Kept tables byte-identical to 1.0.104; the other 12 removed (saved
choices move to Helvetica 17 for capitals 11-12, Galmuri14 for 13-14; UW ttyp0 9x17 now to
Helvetica 17). Thin survey (scratch: thin_survey.py, thin_survey2.py; every BDF under
.local/font-ladder/dl, pixel TTF/OTB at their grid, SerenityOS, Plan 9, Wine strikes, and the
Garmin faces' typefaces drawn by FreeType mono at 11-26 px; thin = median left-stem width of
HIlnhdiu 1 px and the bars of E F H 1 px; calibrated: Helvetica 17, Cronyx 17, Galmuri14, Lucida
Bright 17 thin; Helvetica 20, Pixellari 2 px). Thin within native, capitals >= 11, sans: Sony
8x16 (mono, cap 13, 97 %, line 16), MS Sans Serif 20 (Wine strike, cap 12, 81 %, LGPL 2.1+),
Roboto Mono 14 (Garmin repo, 8 px cell via new pixel-font-to-bdf.py --cell, cap 11, 98 %), Ark
Pixel 16 proportional (cap 11, 81 %, line 22, OFL; same designer as the app's CJK font), Galmuri11
(cap 11, 77 %), Helvetica 14 (cap 11, 72 %): all six added on trial. Not added: Lucida Bright 17
(thin but removed by Eugene; serif), screen8x16 (= Sony), Pebbleton 14 (line 14 too tight), the
thin serifs (Times 17, Schoolbook 14, Charter 12, Cronyx Times). Nothing thin with capitals 15-16
fits native's width. Garmin faces: grid face = IBM Plex Mono Regular (2 px stems at every size
when drawn in 1-bit), terminal face = Doto (crisp 1 px dots only at a 2 px pitch, where a letter is
12 px wide, 145 % of native; at 13-14 px it fits but loses the dot look); Chivo Mono thin only at
cap 9. 338 tests (new: every proportional font draws 1 px stems and bars), build pass; beta
1.0.105 CLI verified 317,593 bytes; prototype build restored. Previews .local/font-steps/prop/. App-only. NOT done: G2
check; Eugene's pick among the six; MS Sans Serif is LGPL (licence text bundled; keeping it
needs the source pointer kept too).
Then (Eugene: 'did you update the HTML?'; it had only the statuses): scripts/font-ladder.mjs now
shows the app's 1.0.105 fonts as the ladder (5 monospace steps, then the 3 kept and 6 trial fonts
by capitals), the 12 removed in section 5, UW ttyp0 9x17 in Alternates, and stem/bar stroke
columns (all 14 app fonts 1/1; removed ones 2-3 px except Lucida Bright 17). Page checked by
running its script on a stub DOM (no errors, tables filled); not opened in a browser this time.

2026-11-29 UTC beta 1.0.104 (Eugene: 'on the font selector menu the font names are not left aligned
make them all left aligned with native. UW type 9 by 17 is to[o wide] ... replace that with something
else. add the rest of your fonts I will decide on the next turn'). Compare fonts: every label's first
ink at Native's label x 14 (FINE_NATIVE_ROW x 4 + native '>' 10; store screenshot 18: ink 4-10 and
from 14), the marked row's '>' from x 4 (x 2 when a font's '>' is wider, Charter), sample sentences
aligned by ink at x 153 (Pixellari's Q has a 2 px bearing); two pages (10 + 12 fonts) under the
Native row, page counter on the back row. UW ttyp0 9x17 out of the app (its table stays in
glyphs.ts for the review page and is tree-shaken from the bundle); a saved ttyp17 opens as
Pixellari. The review page's 15 proportional fonts within native added on trial:
app/src/fonts/proportional.ts from scripts/build-prop-fonts.py (X.Org BDFs, Galmuri14.bdf,
Pixellari drawn at 16 px by scripts/pixel-font-to-bdf.py into .local/fonts-prop/; Latin-1, Latin
Extended-A, punctuation, arrows; glyphs unchanged, accents above the ascent included); ASCII
identical to the review page for all 15 (checked). Licences: app/src/fonts/PROPORTIONAL-FONT-
LICENSES.txt (each package's COPYING plus each BDF's COPYRIGHT/NOTICE), bundled in
FONT-LICENSES.txt. Labels: family + pixel size where there are two sizes ('Helvetica 17'), else
the family ('Lucida Bright', 'Charter', 'Utopia', 'Pixellari', 'Galmuri14'), so every label ends by
x 142. Renderer: a proportional font's layout unit is 1 px (unitOf), a character is its glyph's
advance, wide 13 px, box drawing/Braille/missing = figure width; text 2 px inside the frame (570
px); Markdown tables padded to the pixel with spaces + U+200A; Left bar swaps '/' for blank of the
same width; keys page, Usage and Compare backgrounds use the largest monospace font no taller
(UW ttyp0 8x15, keys in Misc Fixed 7x14). Bug found: Bitstream Charter's BDF pads 8 px rows to 16
bits; scripts/font-ladder.mjs kept the padding, so the review page drew 11 Charter ASCII glyphs
wrong (metrics unaffected); fixed there and in the new builder, page regenerated. 337 tests,
build pass; beta 1.0.104 CLI verified 331,154 bytes (+41 KB); prototype build restored. Previews
.local/font-steps/prop/ (Compare pages with the simulator's native row composited). App-only.
NOT done: simulator or G2 check; Eugene's pick (then drop the others). Before any public release
of a kept font: Helvetica, Times and New Century Schoolbook are Linotype trademarks (rename);
Lucida may be named only for unmodified bitmaps (they are); Charter/Bitstream names allowed with
these images; Utopia's licence gives no explicit right to modify (format converted, glyphs not).
Pixellari has no curly quotes, dashes or arrows (WebView fallback draws them).

2026-11-29 UTC beta 1.0.103 (Eugene on the font ladder page: 'add steps 4,5,6. 7 to 10 are too
wide'): Misc Fixed 7x14 (ucs-fonts 7x14.bdf, public domain; the cached ucs 6x13 rebuilds the app's
FIXED table byte-identically, so it is the same Misc Fixed), UW ttyp0 8x15 and 9x17 (ttyp0 License,
app/src/fonts/TTYP0-LICENSE.txt, bundled in FONT-LICENSES.txt). scripts/build-fine-fonts.py: ttyp0's
default build ported (mkshallow line by line, odd size overrides, unicode.mgl IFDEF/COPYTO/PUT;
VARIANTS.dat must be default; glyphs unchanged, so no rename needed) and --only TABLE,... to rebuild
tables in place. ASCII identical to the review page's reader; box drawing keeps ttyp0's mid-cell
row. Ids fixed14/ttyp15/ttyp17, labels 'Misc Fixed 7x14', 'UW ttyp0 8x15', 'UW ttyp0 9x17'; Compare
fonts largest first; its sample column still starts at Native's x (labels now measured per row:
'UW ttyp0 9x17' ends at x 148 < 153). Fixed-row screens fall back to the largest font that fits:
keys page ('?', 37 rows) in Misc Fixed 7x14 for both ttyp0 sizes; Compare backgrounds in 8x15 for
9x17. Previews .local/font-steps/*.png checked. 335 tests, build pass; beta 1.0.103 CLI verified
290,133 bytes (+37 KB); prototype build restored. App-only. G2 check pending. Steps 7-10 (Terminus
10x18 and up) not added: too wide (Eugene).
Then (same request: 'find some non-mono spaced pixel fonts ... not as wide. I don't want them to over
shoot the native font'): research worker searched X.Org bitmaps, Google Fonts pixel families, Ark/
Fusion Pixel, Galmuri, Pixellari, Plan 9, SerenityOS, Wine (downloads in .local/font-ladder/dl/prop/,
data only, nothing run). scripts/font-ladder.mjs now reads proportional BDFs (per-glyph advance and
box) and wraps pages by pixel width; scripts/pixel-font-to-bdf.py draws pixel TTF/OTB at their grid
(FreeType mono) for it. Overshoot rule, measured on the page text (words joined by single spaces):
capitals <= 16, average advance <= native's on the same text (8.26 px here; 8.85 on plain prose,
so the % column is the fair figure), line <= 27. Suggested steps 7-9: Helvetica 17px (X11 100dpi
helvR12, cap 12, 84 %), Lucida Bright 17px (lubR12, serif, cap 13, 95 %; no sans at 13), Galmuri14
(OFL, cap 14, 97 %). 12 more fit (Helvetica 18/20px 2 px stems, Cronyx Helvetica, Lucida Sans,
Times, NCS, Charter, Utopia, Pixellari cap 11); Lucida Sans/Bright 18px (102-103 %) and Helvetica
24px overshoot. Nothing proportional with capitals 15-16 within native's width was found. UW ttyp0
9x17 is 109 % of native on this text. Licence notes: Helvetica/Times/Lucida/Charter names are
trademarks (rename if shipped); Utopia has no explicit modify right; Galmuri's Latin-1 provenance
caveat (its README). Page checked in Chrome Profile 5 over localhost (Orca tab, closed after).
NOT done: no proportional font in the app (needs Eugene's pick and pixel-width wrapping for pixel
fonts; Markdown tables would no longer line up by padding).

2026-11-29 UTC Eugene: 'my personal email is not loading'. Live bridge (supervisor 57432): accounts
work ok, personal ok; Inbox page 0 8 rows each; but the app's /api/mail/threads calls answered 502
'network'. Read-only probe (counts and status codes only): 47 of 54 personal labels failed through
the bridge; direct Gmail threads.list (fields=threads(id),nextPageToken, newer_than:30d) answers
HTTP 204 No Content with no body for 48 of 53 user labels (no thread in the window). bridge/gmail.mjs
read the empty body as a failure -> MailError 'network' 502, and one such label in the filter fails
the whole page. Fix: a 204 answer is an empty result ({}). Test in tests/mail-routes.test.mjs fails
on the old code, passes now; 335 tests pass. Bridge restarted with Eugene's approval: old supervisor
57432/server 52428/whisper 7452 (ownership checked: pid file, tree, 8787 owner); new supervisor
16100, server 46496, whisper 36268 --vad; local and tailnet healthz ok; every label lists with 200
(personal 54/54, work 143/143; counts only). G2 check pending (Eugene).

2026-11-29 UTC font ladder review page (Eugene: pixel fonts stepping pixel by pixel from Scientifica
to native ~10x27, width going up smoothly too; 'put them in an HTML for me to review'). Generator
scripts/font-ladder.mjs -> .local/font-ladder/font-ladder.html (self-contained; zoom 1-4x, sample
box). Sources downloaded into .local/font-ladder/dl/ (Terminus 4.49.1 SourceForge 648,345 B; Spleen
2.1.0 GitHub 485,631 B; UW ttyp0 2.1 MPI 2,658,507 B; Tamzen 5 BDFs GitHub; Sony 8x16/12x24
freedesktop) + cached ucs-fonts; parsed as data, no archive code run (ttyp0's odd sizes rebuilt in
JS as its Makefile does). Suggested ladder, capitals/x-height/advance: Scientifica 5x11 7/5/5,
Terminus 6x12 8/6/6, Misc Fixed 6x13 9/6/6, Misc Fixed 7x14 10/7/7, UW ttyp0 8x15 10/7/8, UW ttyp0
9x17 11/8/9 (only cap-11 font found), Terminus 10x18 12/9/10, 10x20 13/9/10, 11x22 14/10/11, 12x24
15/11/12; native 16/11, 8.85 px per character over ordinary text (~64 a line; Terminus 12x24 fits
47). No monospace bitmap font with 16 px capitals found (ttyp0 14x30 17, Terminus 14x28 18).
Alternates listed with Eugene's earlier removals (Terminus 8x14/8x16, Misc Fixed 8x13/10x20
2026-11-12, 9x15 2026-11-26, Spleen 8x16 2026-11-09). Checked in Chrome Profile 5 over a
localhost server (Orca tab, closed after). NOT done: no font added to the app (waits for Eugene's
picks); licences checked for review only (Terminus RFN, ttyp0 rename-if-modified).

2026-11-28 beta 1.0.102 (Eugene: on Compare fonts, line the quick brown fox sentences up on their
left; measure the native text's dimensions and add them to the menu; 'the 7x14 font looks smaller than
the 6x13 font. Can you confirm?'). Measured letters from the glyph tables (cap height / x-height / ink
width): Departure 7x14 8/6/5, Misc Fixed 6x13 9/6/5, Terminus 6x12 8/6/5, GohuFont 6x11 8/5/5,
Scientifica 5x11 7/5/4: confirmed, Departure's capitals are 1 px shorter than Misc Fixed's (its cell
adds spacing, not letter size). Native text (official simulator's native renderer, store native
captures 05 and 18): lines 27 px apart, capitals 16, x-height 11, ascender-descender 21; letters 4-17 px,
a-z average 9.8 (GLASS_ADVANCE). No font file: the simulator exe embeds no sfnt/woff; its web assets
are compressed. Label 'Native ~10x27' (NATIVE_SIZE in app/src/fine-text.ts; 'Font: Native ~10x27'
175 px, 'Font: Native text ~10x27' 213 px > ~210 px menu row; ja '標準 ~10x27', width unverified on
G2). Compare fonts: pixel rows draw the label, then the sample at one x = where the glasses start
Native's sentence (FINE_NATIVE_ROW x + measured width of '>Native ~10x27  '; unselected marker is two
spaces = '>' 10 px). Simulator capture (store fixture, Vite reload): Q at x 151/152 native, 153 (154
Departure) pixel fonts. Store screenshot 18-compare-fonts replaced with that capture. 334 tests, build
pass; beta 1.0.102 CLI verified 253,220 bytes; prototype build restored. App-only. G2 check pending.

2026-11-28 bridge restarted with Eugene's approval for 1.0.101 (AI Labels for any picture with
text): old supervisor 55984/server 53304/whisper 49668 (ownership checked: pid file, tree, 8787
owner); new supervisor 57432, server 52428, whisper 7452 --vad; healthz ok; modules
coding+email+chat, imageLabels true; mail work ok, personal ok. Live, GET only, on the newsletter's
pictures: gradient infographic (photo style) AI Labels answered 'labels', 29 drawn, 0.82 s after 12 s
of fit/zoom (first reading after the restart, model likely loading: labelCount not yet on the zoom
answer); rocket photo zoom labelCount 0, AI Labels answered 'fit'. G2 check pending (Eugene).

2026-11-28 beta 1.0.101 (Eugene: in a newsletter in his work mail, of two text-heavy infographics only
one had AI Labels on the G2; 'I want the AI labels on both'; asked why). Cause: AI Labels was offered
only for pictureStyle 'graphic' (>70 % of pixels in the 3 fullest of 16 grey bins); his slate-gradient
infographic scored 65 % (photo), the black-space one 74 % (graphic); the mail's two real photos 44 %.
Fix: bridge/image.mjs reads every opened picture in the background (not only charts), records
labelCount (lines the model found) and adds it to every later answer; AI Labels on a photo-style
picture with 0 lines answers as fit (photo style). App: AI Labels offered for any picture until an
answer says labelCount 0 (view.noText). Real model on the mail's 4 pictures (private, evaluation only,
.local/balerion-test/, never commit): photos 0 lines (6.0 s, 1.2 s), black infographic 46 read/36
drawn (8.0 s), gradient infographic 51/29 (8.1 s); preview of the gradient one checked: readable, a few
doubled words where the original was not fully cleared. New tests fail on 1.0.100 code, pass now.
333 tests, build pass; beta 1.0.101 CLI verified 253,120 bytes; prototype build restored. Store text:
'AI Labels (its printed text redrawn sharp)' (1,993 chars), Japanese line, README, docs/pictures.md.
NOT done: bridge restart (the bridge part needs it; ask Eugene). Cost: ~5 s GPU per picture opened,
photos included. Original Picture still draws the gradient infographic in photo style (not changed).

2026-11-28 beta 1.0.100 (Eugene: 'emails are currently opening on the last page, but it should open on
the first page'; Chat right (top of the latest message), Coding right (top of the latest response)).
Cause: 1.0.98 gave Email Chat's fill-from-the-newest-row paging; a one-message mail (openingOffset 0)
took the whole-text fill-back branch and opened on its last page. Fix: readerLayout's fill-back is
Chat only; Email is back to the pre-1.0.98 rule (earlier messages page forward, newest starts its own
page, open there; a one-message mail opens on page 1); keepReaderLine's newest-page hold is Chat only.
Test 'Email opens on the first page of the newest message' fails on 1.0.99's main.ts, passes now.
331 tests, build pass; beta 1.0.100 CLI verified 253,102 bytes; prototype build restored. features.md,
docs/chat.md, docs/email.md updated. App-only, no bridge restart. G2 check pending.

2026-11-28 bridge restarted with Eugene's approval for the network fix (24c2db8): old supervisor
40216/server 27904/whisper 72216 (ownership checked: pid file, tree, 8787 owner); new supervisor
55984, server 53304, whisper 49668 --vad; local and tailnet healthz ok. Read-only, counts only:
/api/mail/accounts work ok, personal ok (2.1 s cold); labels work 143, personal 54; Inbox page 0
8 rows each (loading on the first cold read, complete on the second); modules coding+email+chat,
imageLabels true. Email works again.

2026-11-28 Eugene (phone, after the 1.0.99 restart): 'why is email unavailable?' Both mailboxes
answered ok:false error 'network'. Cause: Node fetch to oauth2.googleapis.com (and www.google.com)
failed with UND_ERR_CONNECT_TIMEOUT at 10.6 s while curl connected in ~1 s. Through the PC's
Tailscale exit node (<exit node IP>) IPv4 to the token server connects in ~270 ms and IPv6 never
connects; Node tries one address at a time and drops each after 250 ms, so it abandoned IPv4 and hung
on IPv6. Measured: per-address limit 1000/2500 ms -> token server, google.com, Gmail answer in
<0.9 s. Fix (bridge only): bridge/network.mjs patientConnections() (1500 ms per address, ipv4first),
called once in bridge/server.mjs before listen; tests/network.test.mjs. Repro of the bridge's own
/profile health check with the fix: work and personal ok, addresses match. 330 tests pass. The old
bridge process had probably kept connections from before (unverified). NOT done: bridge restart
(needed for the fix; ask Eugene). No app change, no beta.

2026-11-28 bridge restarted with Eugene's approval for 1.0.99 (shared reading, background reading,
Outline -> fit mapping) and 1.0.97's RETIRED_VIEWS: old supervisor 53748/server 29976/whisper 64852
(ownership checked: pid file, tree, 8787 owner); new supervisor 40216, server 27904, whisper 72216
--vad; local and tailnet healthz ok; capabilities images, imageRead, imageLabels true, modules
coding+email+chat, orca true; POST /api/image/idle answers 200 {ok:true} (new route live). G2 check
of the faster AI Labels pending (Eugene).

2026-11-28 beta 1.0.99: worker chart-labels follow-ups merged (77e4361, fast-forward; dispatch
ctx_2411c2acaf2f). Measured (3 runs per chart, image new, real bridge path; report private at
.local/chart-test/report-shared-reading.md): labels as the 2nd turn of the readout conversation with
centre points 2.8-3.9 s vs 4.4-5.8 s, same accuracy, readout unchanged; one-call V5/V6 lost values (not
used); no-position V2 misplaced values (not used). Built: order Original, Zoom, AI Readout, AI Labels;
background reading from opening a chart (one model call at a time, stopped on leaving via POST
/api/image/idle); at 3 s per view both AI views wait ~0 s; GPU ~5 s per chart opened. 329 tests pass
here, build pass; beta 1.0.99 CLI verified 253,069 bytes; prototype build restored. Store description
and Japanese line reordered (1,987 chars); store fixture got imageIdle. NOT done: bridge restart (the
new call and background reading need it; ask Eugene), G2 check. Open: Chat translation shares the GPU
outside the image queue.

2026-11-28 beta 1.0.98 (Eugene: the chat 'defaults to showing just one message on the last page', sometimes
the second last too, then a full page; two of his chats, A and B). Cause: readerLayout cut
Chat/Email at the newest message (openingOffset) and paged the earlier part forward, so the newest message
sat alone and the leftover landed just before it. Fix: readerPages fromEnd (pages fill from the last row
back); a newest message that fits one page -> whole text from the end, else earlier part from the end +
newest forward; keepReaderLine keeps a reader on the newest page when translations reflow. Read-only,
counts-only check through the bridge (GET; no read marks; no text printed), rows per page old -> new:
A Terminus 22|1|1 -> 2|22, Scientifica 22|1 -> 23; B Terminus 19|1 -> 20, Scientifica 18|1 -> 19.
Coding paging unchanged (forward; its pre-response part can show the same leftover pattern, not reported).
324 tests, build pass; beta 1.0.98 CLI verified 252,947 bytes; prototype build restored. App-only.

2026-11-28 Eugene: AI Readout and AI Labels should share one reading if that is faster; order for charts
Original, Zoom, AI Readout, AI Labels; 'test if that's faster'. Today they are two separate model calls
(the worker's one-call test made the readout worse). Follow-up sent to the chart-labels worker
(dispatch ctx_2411c2acaf2f, task_08531d4e9c87): change the order; measure V0 today, V1 readout fed
into labels, V2 labels without boxes, V3 one conversation reusing the image prefix, V4 background
prefetch when a chart opens, and combinations; build the fastest that keeps label accuracy and
readout quality. Waiting on the worker.

2026-11-28 Eugene on G2: "AI labels work great" (1.0.96 after the restart). Then: "remove the outline image
option completely. graphs or otherwise". Beta 1.0.97: views Original Picture, AI Labels (charts), Zoom,
AI Readout. Removed from app (ImageMode, cycle, n-key guard, i18n), bridge (VIEWS, outline()), store
fixture, tests, docs, README, gallery, listing; screenshots 10-outline deleted. thinEdges stays (the
photo style uses it). Bridge maps an older app's 'outline' request to 'fit' (RETIRED_VIEWS; test in
tests/images.test.mjs); live after the next bridge restart (not needed now: the running bridge still
serves Outline to older apps). Store description: Outline -> 'AI Labels (chart text redrawn sharp)',
1,996 chars; Japanese line updated. 323 tests, build pass; beta 1.0.97 CLI verified 252,859 bytes;
prototype build restored. NOT done (portal, asked Eugene): the Even Hub listing still shows the
10-outline screenshot and the description still says Outline (1.0.94 in review).

2026-11-28 bridge restarted with Eugene's approval for 1.0.95 (Orca bell) and 1.0.96 (AI Labels): old
supervisor 40464/server 44168/whisper 72344 (ownership checked: pid file, tree, 8787 owner); new
supervisor 53748, server 29976, whisper 64852 --vad; local and tailnet healthz ok. Read-only check:
capabilities imageLabels true (images, imageRead true; modules coding+email+chat; orca true);
/api/threads 53 rows: idle with Orca's bell 3, idle read 6, working 1, unknown 1, no flag 42 (plain
CLI and Hermes rows, new-output rule). G2 check of both features pending (Eugene).

2026-11-28 beta 1.0.96: AI Labels merged (worker chart-labels, claude, ctx_eaabec0ab8af, 55ca73d,
fast-forward). Charts only, cycle Original Picture, AI Labels, Zoom, Outline, AI Readout; capability
imageLabels. bridge/chart-labels.mjs: one cached Ollama JSON call for the words; positions from the
picture's own ink (model boxes were 1-14 px off median, up to 24); app draws Scientifica 5x11 with a
1 px halo, priority and tick thinning. Worker evidence (private, .local/chart-test/report.md and
previews/): 3 synthetic charts all lines on their words, anchors within 1.9 px; Bloomberg 27/27 lines
matched, 26 drawn ('23' thinned against '21'); 4-5.5 s warm, 10.8 s cold. Coordinator saw on the
previews: Bloomberg 'IPO price' lands on the dashed line; invented chart drops the '36' tick.
322 tests pass here (the worker's skipped ffmpeg test runs here), build pass; beta 1.0.96 CLI verified
252,912 bytes; prototype build restored. Store fixture serves AI Labels for the invented chart (answer
cached .local/store-assets/markets-chart-labels.json); screenshot 21-chart-labels in README, gallery,
listing. NOT done: bridge restart (AI Labels and 1.0.95's Orca bell need it; asked Eugene), G2 check.
Worker worktree chart-labels left open (kept-open worker).

2026-11-27 Eugene: his 'Anthropic takes the win' Bloomberg newsletter chart renders well on G2 and its
AI Readout is great; add such renders to the GitHub images, and build a view that puts the AI's
reading back on the chart in Scientifica ('use worker session'). (1) README images: Eugene chose a
look-alike chart (Bloomberg's is copyrighted, from his work mail). scripts/make-store-chart.py draws
a fictional 'Nimbus Robotics' line chart -> .local/store-assets/markets-chart.png; store fixture adds
a Market Desk newsletter with it; real local AI Readout cached in .local/store-assets/
markets-chart-readout.txt. New shots store/screenshots/19-chart-picture, 20-chart-readout (+ native),
04-coding-list recaptured with 1.0.95 '/' and '-' marks; README, gallery, listing updated. Portal
screenshots NOT changed (1.0.94 in review; portal max 8). (2) Worker chart-labels (claude,
dispatch ctx_eaabec0ab8af, child worktree %USERPROFILE%/orca/workspaces/orca-glass/chart-labels):
'AI Labels' view. Test chart: Bloomberg original saved once (with the bridge's fetchPublicImage) to
.local/chart-test/anthropic-chart.jpg, evaluation only, nothing derived from it may be committed.
Bridge restart for 1.0.95's bell: asked, no answer yet; not restarted.

2026-11-27 beta 1.0.95 (Eugene: Orca shows a bell for unread sessions and a dot for read; use '/'
unread and '-' read in Coding, like Email/Chat). app/src/coding-read.ts: Orca rows use Orca's
agent activity.unread + activity.sortAt (bridge/activity.mjs orcaReadState; chats matched by
orcaSessionId in `orca worktree ps`); other rows unread on new output since last opened on the
glasses (stamps in storage 'coding-seen', PC clock only; first sight = read). Opening marks read on
the glasses only (Orca CLI clears unread per worktree, not per session). 311 tests, build pass;
beta 1.0.95 CLI verified 251,696 bytes; prototype build restored. Live read-only run of the new
listThreads: 22 rows, idle+bell 2, idle 6, working 1, unknown 1, Hermes (no flag) 12. Orca's bell
needs an approved bridge restart (not done); until then Orca rows use the new-output rule.

2026-11-27 Eugene approved ('yes'): working branch renamed `main`. GitHub: default set to
windows-android-codex, old `main` (upstream mirror 6315d7f, = upstream/main, no PRs/protection)
deleted, windows-android-codex renamed `main` with GitHub's rename (old /tree/windows-android-codex
links 302 to /tree/main; git clone does NOT follow it), Issues enabled. Local: branch renamed, tracks
origin/main. **Work on `main` from now on.** Setup one-liners now plain `git clone` (pwsh parse and
bash -n pass); store source link shortened to https://github.com/eugene8080/hud-desk (description
1,967 chars); privacy PDF regenerated. The Even Hub description in review still has the old
/tree link (redirects); update it with the next description edit. Branch names in older entries
below are historical.

2026-11-27 Eugene: 'how do i get people to use my app?', then 'yes draft'. Drafts in
store/launch-posts.md (Reddit x3, Discord, Show HN, X, note to Even, 45 s video script; images
from the store fixture only). Found: GitHub default branch `main` is upstream 6315d7f (visitors see
the old Orca Glass README; main is an ancestor of windows-android-codex) and Issues are disabled;
both need Eugene's yes, not changed. README corrected (Orca optional, IMAP, macOS link, beta
1.0.94). Usage bars need Orca (bridge/orca.mjs rateLimits); the submitted store description lists
them under Coding without saying so (not edited while in review). Nothing posted.

2026-11-27 Eugene: "close the worker worktrees. go ahead and update evenhub and submit the latest
version for review". Worktrees relay, local-agents, mail-imap, setup-win, setup-mac removed with
their local branches (worker terminals closed; local-agents' leftover empty folder pruned by hand;
origin branches kept; main node_modules intact). Even Hub: the 1.0.93 review had been withdrawn
(build shows Private); description updated to store/description.txt (1,993 chars: Orca optional,
Windows PC or Mac, IMAP, Tailscale on the phone, one-command setup); v1.0.94 selected and SUBMITTED
for review (Nov 27 4:23 PM portal time, "In review / Awaiting review"). Screenshots, name, tagline,
icon unchanged. The setup is still untested on a second machine and on a real Mac.

2026-11-27 beta 1.0.94: self-host setup merged. setup-mac eebc64d (merge f559ee9: scripts/setup-macos.sh,
docs/self-host-macos.md, LaunchAgent gets Node's absolute path) and setup-win 0d71631 (merge: eho3
pairing code = base64url(publicOrigin) + token, address precedence typed > code > build;
scripts/setup-windows.ps1 with -DryRun/-Voice, docs/self-host.md, README; store description drops
"not offered yet", says one command on Windows or macOS). 304 tests, build pass; beta 1.0.94 CLI
verified 251,354 bytes; prototype build restored. Eugene switched the Even Hub review build himself:
CLI shows 1.0.93 "In Review". Not done: a real setup on a second machine (the laptop suggested: also the
different-host whitelist proof) and on a real Mac; the store description change waits for that.

2026-11-27 Even Hub status (read-only portal check): public v1.0.36 live; v1.0.91 submitted
Nov 27 1:29 PM, "In review / Awaiting review". Advice given: leave 1.0.91 in review (listing matches
it); submit the next public build after the self-host setup ships in a beta, one outside user has
self-hosted, and the description drops "self-service setup ... not offered yet".

2026-11-27 Eugene chose: destroy the relay droplet (done: hud-relay deleted in DigitalOcean, only
sg-exit remains; host key removed from ~/.ssh/known_hosts; the SSH key 'hud-desk-relay' stays in his
DO account and ~/.ssh for a future relay) and start one-command self-host setup for Windows and Mac.
Run run_79e62279f8cf, Codex workers in child worktrees: setup-win (ctx_f4a43715e810: eho3 pairing
code carrying publicOrigin, app parse + precedence, scripts/setup-windows.ps1, docs/self-host.md,
README) and setup-mac (ctx_3ed426c1ad58: scripts/setup-macos.sh, docs/self-host-macos.md). Both
dry-run only on the bridge PC (live bridge). Eugene cleared the phone's Bridge address; `tailscale serve
--https=8444 off` done 2026-11-27 (only :8443 remains; healthz ok).

2026-11-27 whitelist test PASSED (Eugene, G2/Android, beta 1.0.93): Bridge address
https://<pc>.<tailnet>.ts.net:8444 (not whitelisted) connected. Only the port differed; other
apps cover different hosts. Self-hosters can type their own Tailscale address; the relay is optional.
Eugene's phone is currently on :8444; keep `tailscale serve` :8444 until he clears the field. Droplet
hud-relay (US$6/month) still idle; keep/destroy is his decision. docs/growth-options.md updated.

2026-11-27 whitelist test (Eugene asked whether Claude Code G2 / upstream need a relay): upstream
whitelists only ntfy.sh yet fetched trycloudflare tunnels; Claude Code G2 takes a user-typed URL.
Beta 1.0.93 (295 tests, CLI verified 251,093 bytes, prototype build restored) adds Settings >
Bridge address (parseOrigin: https host[:port] only; stored as 'bridge-origin'; eho1 only).
tailscale serve added https :8444 (tailnet only) -> 127.0.0.1:8787, not in the whitelist. Waiting on
Eugene: type https://<pc>.<tailnet>.ts.net:8444 in Settings and report connect/blocked. The
droplet hud-relay (146.190.110.60, SGP1, US$6/month, created with his approval) is up but the relay
install is PAUSED until this result. docs/growth-options.md has the evidence.

2026-11-27 relay hosting chosen by Eugene: DigitalOcean droplet + Tailscale Funnel address (free
.ts.net name, no domain). SSH key created with his OK: ~/.ssh/hud-desk-relay (no passphrase; public
key comment hud-desk-relay@the bridge PC). PAUSED before any purchase: Eugene asked whether he needs the
VPS himself; answer: no, it is only for other users (his phone stays on the direct tailnet path).
Nothing created in DigitalOcean. His account has one droplet, sg-exit (SGP1, 1 GB; likely his
Singapore exit node): do not host the public relay there. When he wants other users: Basic/Regular
plan (~US$4-6/month), not the US$32 default the create page preselects. Details docs/relay.md.

2026-11-27 bridge restarted with Eugene's approval for 1.0.92's bridge code (old supervisor 72036/
server 65452/whisper 9024; new supervisor 40464, server 44168, whisper 72344 --vad); local and tailnet
healthz ok. Counts-only check: modules coding+email+chat, orca true, localAgents claude+codex with
resume found, 55 Coding rows (about 30 plain CLI sessions, most read-only while a CLI runs). Relay
still off (no relay block); IMAP not configured.

2026-11-27 beta 1.0.92: the three growth workers (run run_b1377f132b90) reported succeeded and were
merged by the coordinator: relay cba0b4b (merge d6610f1; docs/relay.md, eho2 pairing, relay off by
default), local-agents 63eed2a (merge 156bec1; docs/local-agents.md, plain Claude Code/Codex sessions,
ON by default, replies only via `claude -p --resume` / `codex exec resume` with read-only guards),
mail-imap fc5b322 (merge 5d1f1b4; docs/email-providers.md, imapflow/nodemailer/mailparser, Outlook.com
needs Microsoft OAuth, not done). Conflicts resolved in bridge/server.mjs (routes passed to relay
handlers), app/src/i18n.ts, TODOS.md, package.json/lock. 294 tests, build pass. Beta 1.0.92 uploaded,
CLI verified 250,725 bytes; prototype build restored. NOT done: bridge restart (new bridge code incl.
local agents not live; ask Eugene), relay hosting/domain (Eugene), live IMAP/consent checks.

2026-11-27 growth steps dispatched (Eugene: "start step 1", then one worker per step in its own
worktree; see docs/growth-options.md). Run run_b1377f132b90, Codex workers in child worktrees under
%USERPROFILE%/orca/workspaces/orca-glass/: relay (step 1: relay at one fixed origin + end-to-end
encryption + pairing v2, because Even's whitelist takes full origins only, no wildcards;
dispatch ctx_bd8cc41e35d7), local-agents (step 2: plain Claude Code / Codex sessions without Orca;
ctx_2ba72376710a), mail-imap (step 3: IMAP/SMTP provider + bring-your-own Google project;
ctx_2737e645d94a). Workers may not restart the bridge, upload betas, deploy, or send real
messages/emails/prompts; the coordinator merges. Relay hosting/domain is Eugene's decision (open).

2026-11-27 beta 1.0.91 (Eugene: "do all the not done things", Usage bars as drawing code, swap the
kettle for the fractal, restart the bridge). Usage page is a drawn tile page (renderUsagePage in
app/src/fine-text.ts; usagePage() model in app/src/main.ts; click redraws via paintFine, no native
usage-reset container any more). Bridge restarted with his approval: old supervisor 71096/server
71952/whisper 65728; scheduled task re-registered from its own XML as 'HUD Desk Bridge' (old task
removed); new supervisor 72036, server 65452, whisper 9024 --vad; local and tailnet healthz ok; the
AI Readout JPEG fix is now live. GitHub repo renamed eugene8080/orca-glass -> eugene8080/hud-desk
(old URL 301-redirects; origin updated; local folder D:/dev/orca-glass unchanged). Privacy policy
rewritten for HUD Desk with Email/Chat/pictures (store/privacy-and-terms.md ->
store/HUD-Desk-Privacy-and-Terms.pdf). Japanese description rewritten for 1.0.91 (agent
translation, native review pending). Store fixture: fractal replaces the kettle everywhere. 282 tests.

2026-11-27 beta 1.0.90, renamed **HUD Desk** (Eugene chose it; plugin ID unchanged) and listing refresh
(Eugene: new description covering everything, new screenshots). Name changed in app.json, glasses
title row, phone page, pairing text, native-router reply, README, store files; kept in historical
docs, the 'Orca Glass Bridge' task, the privacy PDF/markdown. Fixes found while capturing: CJK in
Scientifica 5x11 overlapped (12 px glyph in 10 px) -> wideCells 3 there (fineCells/fineMeasure/
alignMarkdownTables take the font); AI Readout: Ollama 400 on a progressive JPEG -> bridge forModel
converts everything but PNG (live after an approved bridge restart, NOT restarted). 281 tests,
build pass. Store: 15 screenshots in store/screenshots (fixture scripts/store-preview.mjs; kettle
photo in gitignored .local/store-assets), store/description.txt 1,959 chars, README rewritten.
Portal (Even Hub, Chrome Profile 5, browser IP = route.json expectedExitIp) saved and re-read after
reload: name HUD Desk, tagline 'Agents, inbox, chats. Heads up, hands free.' (Eugene chose), icon
store/icon/hud-desk-icon.png ([>_], Eugene chose; ink must be #F4F4F4), description with '(renamed from
Orca Glass)', tags orca claude codex email chat, 8 screenshots (portal maximum) uploaded as the
TRANSPARENT simulator originals (opaque copies show a black box over the portal's Environment photo).
Store: 18 screenshots (architecture diagram, live diff, Mandelbrot outline added for a 'techie' look).
Not done: glasses Usage bars (text page; needs drawing code), Japanese description, privacy PDF name,
bridge restart for the JPEG fix. No review submitted.

2026-11-27 beta 1.0.89 (Eugene: the translated 'WINDOW MECHANISM REPAIR' list 'lost all its
formatting'; wants the translation on the next row). Bridge /api/chat/translate: message text is split
into lines; only lines with non-ASCII characters go to the model, without their bullet/number (one
batched request); answer textLines (English or null per line), cached per message text. App
withEnglishLines: each line, then '(English)' on the next row indented under the line's text; voice
transcripts keep the whole-text '(English)'. 279 tests, build pass. Bridge restarted with Eugene's
approval (old supervisor 70992/server 44288/whisper 72152; new supervisor 71096, server 71952, whisper
65728 --vad); healthz ok; his WINDOW MECHANISM REPAIR message: 47 lines, 18 translated in 4.2 s, each
under its line (layout checked in the scratchpad only).

2026-11-27 beta 1.0.88 (Eugene: '<ul><li> and others' in a WhatsApp group via Beeper). Beeper's
message text carries the chat app's formatting as HTML. bridge/chat-text.mjs chatHtmlToText: ul/ol/li
('• ', 'N. ' with start=, nested indent), p/div/h*/tr/pre/br line breaks, blockquote '> ', mx-reply
fallback dropped, other tags stripped, entities decoded; used for every chat message's text in
bridge/beeper.mjs. Read-only scan of 60 recent chats (981 messages, 142 with HTML): tags br li ul ol
strong em a p code span del, entities amp quot gt lt nbsp; none left after conversion (counts only,
no text kept). 278 tests, build pass. Bridge restarted with Eugene's approval (old supervisor
13584/server 69656/whisper 53264; new supervisor 70992, server 44288, whisper 72152 --vad); healthz ok;
live: 24 chats, 445 messages through /api/chat/messages, 0 with tags left, 10 with bullets.

2026-11-27 beta 1.0.87 (Eugene: inline images not showing, e.g. the Bloomberg 'Holiday washout'
newsletter). Newsletter pictures are <img src=https://...> links, not MIME parts. bridge/mail-text.mjs
htmlImages + [[img:K]] markers in htmlToText; bridge/mail.mjs messagePictures (cid: -> its part; remote
https kept unless HTML size <= 48 px or an ad/tracking server, AD_IMAGE) and messageWithPictures (reads
the HTML part when it has placeable pictures); route GET /api/mail/image?remote=K; bridge/remote-image.mjs
fetchPublicImage: https on 443 only, no IP literals or credentials, DNS checked inside the socket
lookup (private, loopback, link-local, CGNAT incl. tailnet refused), re-checked per redirect (3),
10 MB, 15 s. Fetched only when opened (the sender may see that it was opened). On his Bloomberg mail:
26 img tags, 10 story pictures kept and placed, 6 sli.bloomberg.com ad slots skipped; banner converts
crisp. 276 tests, build pass. Bridge restarted with Eugene's approval (old supervisor
71716/server 70740/whisper 44092; new supervisor 13584, server 69656, whisper 53264 --vad); healthz ok;
live: his Bloomberg mail lists 10 pictures with 10 in-place markers, the first opens.

2026-11-27 beta 1.0.86 (Eugene: Coding [session/agent] not right-aligned and titles cut off, Email
titles cut off, Chat dates not right-aligned; wants [27Nov/Signal]). Symptoms = the compact fallback,
which one rejected aligned rebuild latched for the whole run (compactMenuOnly). Likely trigger: fast
keyboard navigation overlapping page rebuilds (unverified: the phone log line 'aligned layout
rejected' was not read). Fix: rebuildPage() serializes rebuildPageContainer; a rejected aligned menu is
retried once; compact for that screen only, latched after 3 rejected screens in a row; an accepted
aligned page resets the count. Chat: bridge list items carry network; chatColumns right =
[27Nov/Signal]. 271 tests, build pass. Bridge restarted with Eugene's approval (old supervisor
71220/server 71024/whisper 72348; new supervisor 71716, server 70740, whisper 44092 --vad); healthz ok;
live chat list page 0: 8 rows, network on each (WhatsApp 7, Signal 1).

2026-11-27 beta 1.0.85 (Eugene: views 'Picture, Zoom, AI Readout', then 'or maybe try to improve the
outline first... lines too thick'; caption blocked the border). Views Original Picture, Zoom, Outline,
AI Readout (Outline kept pending his G2 look). bridge/image.mjs thinEdges: Sobel + non-maximum
suppression (4 sectors) + hysteresis (high 0.3, low 0.12 of the 98th percentile) -> 1 px lines, used by
Outline and the photo style. AI Readout page: renderTextPage (frame only, no divider/status) +
captionTiles 'AI Readout p/n'; captionTiles now inside the 1 px frame. 270 tests, build pass.
Bridge restarted with Eugene's approval (old supervisor 31924/server 32568/whisper 72204; new
supervisor 71220, server 71024, whisper 72348 --vad); healthz ok; live Outline of his kettle photo checked.

2026-11-27 beta 1.0.84. (1) This session: Eugene on G2 1.0.83, 'AI read is good. The actual pictures
are all bad', with the r/EvenRealities G2oom post (gamma 0.45, Sobel edges, non-edge 60 %, Bayer 4x4).
Even FAQ/display docs: image containers 4-bit (16 levels), 288x144 max, ~800 ms full-screen refresh.
bridge/image.mjs: pictureStyle (3 largest of 16 histogram bins > 70 % = graphic) -> flatLevels (stretch,
4 flat levels, no dither) for charts/screenshots; g2Picture for photos (stretch, gamma 0.45, Sobel > 0.3
-> 15, else Bayer 4x4 on/off of 60 % fill, black below 30 %); negative decided in the bridge before the
edges (auto mean > 0.6, or negative=on/off); answers carry style and negative. Checked on 4 of his
pictures (scratchpad only). (2) Session 6-property-valuations-98 (uncommitted in this tree, Eugene's
requests 16:40-17:20 UTC, included here at its request): 'Enable BT keyboard' button #key-focus with
states off/armed/working (replaces the hidden banner); one layer back from Ctrl+, / Ctrl+Shift+P pages
(Up/enterPage/leavePage); Halo on by default, HALO_RADIUS 2, key reader-halo. 269 tests, build pass.
Bridge restarted with Eugene's approval (old supervisor 12028/server 56184/whisper 41124; new
supervisor 31924, server 32568, whisper 72204 --vad); healthz ok; live: his chart = graphic (negative,
zoom 4 sections), kettle photo = photo; negative=off honoured.

2026-11-27 beta 1.0.83 (Eugene on G2: arrows work; keyboard still needs a tap in the Even app;
Ctrl+Tab list opens but Tab does not move; Ctrl+F showed 'nd'; Ctrl+, flashed; pictures hard to
read, 'emboss/outline? AI even?'). Looked at four of his own WhatsApp pictures (with permission;
kept in the scratchpad only): size is the main loss (1600x675 chart -> 576x288). bridge/image.mjs v2:
ffmpeg decodes once to PGM <= 2400 px (cached, 6), views fit (stretch 1-99 %, dither), zoom (>= 2x
fit or cover, sections in reading order), outline (Sobel on the picture alone), read (Ollama
vision model = visionModel or beeper.translationModel; qwen3.8:27b read the KPI chart correctly in
20 s); routes take view/region; capabilities.imageRead. App: click cycles views, swipe sections /
text pages / pictures, n negative, caption box. Keys page: renderKeysPage, two columns, 36 rows,
every font. Status notes prefixed (statusNote) so a Coding reader does not drop 2 chars. Ctrl+,
and palette menu actions open their page directly. Recent list: Tab with or without Ctrl, keyup
fallback, wraps; Ctrl+E. Keyboard focus cannot be taken by the page (Android needs a tap); phone
banner #key-focus shows while document.hasFocus() is false. 266 tests, build pass. Bridge part
(views, read) needs an approved restart. Restarted with Eugene's approval (old supervisor 63052/
server 62336/whisper 65408; new supervisor 12028, server 56184, whisper 41124 --vad); healthz ok;
imageRead true; his chart: zoom 4 sections 107 ms, outline 29 ms, read 7 s (values correct).

2026-11-27 beta 1.0.82. IDE keys (Eugene chose all eight + Ctrl+,): ideKey() in app/src/main.ts;
Ctrl+, lists the screen's menuActions (the firmware popup cannot be opened by an app); finder list
(Ctrl+P per-module items, Ctrl+Shift+P commands); Ctrl+Tab recent (keyup Control opens); Ctrl+F
find (status row, Enter/F3); Ctrl+1/2/3, Ctrl+Home/End, Ctrl+R, Ctrl+N; Alt+Left/Right history of
lists and conversations. Font/Background rows open Compare pages directly (lists removed); Native
row in its own container fine-native (G2 1.0.81: it scrolled inside the swipe container); fonts
large to small; Halo is row 0 of Compare backgrounds. Keyboard focus taken at start, pageshow,
visibility and on every glasses gesture (Eugene: keys dead until a module toggle; unverified on
G2). [Read-only] question answered: Orca 1.4.277 CLI has no send-to-chat (only chat rename;
terminal send exists), so Orca chats stay read-only; terminal sessions take input any time and the
agent CLI queues it. 266 tests, build pass. App-only; no bridge restart.

2026-11-27 beta 1.0.81. Images (Eugene chose Chat photos, Email images, Coding screenshots):
bridge/image.mjs decodes with ffmpeg (stdin only, image demuxers, one frame, 25 MB, 20 s), fits
576x288, Floyd-Steinberg to 16 levels, packs 2 px/byte; routes POST /api/chat/image (Beeper asset
of an img attachment), GET /api/mail/image (Gmail part >= 2 KB, inline or attachments.get, newly
allowlisted GET), GET /api/history/image (Claude image blocks / Codex input_image, re-read from the
record's byte offset; [Image N] rows in the history); capabilities.images. App: click on a page
opens its first picture (Chat: before voice transcription), swipe moves, click negative (mean >
0.6 opens negative), double-click back. Also: Native text row in Compare fonts (FINE_CAPTURE text
at zOrder 5 above the tiles; G2 check pending), Tube 1/8 removed (saved -> Tube 1/4), Left bar
cell-2 px, arrow keys by key/old name/code/keyCode with keyup fallback and a diag log line (Eugene:
Up/Down dead on the home list while j/k worked; cause unverified, Even's Flutter host suspected),
Up/Down/Left/Right/PageUp/PageDown page the reader, keys page nine rows action | keys.
262 tests, build pass; real ffmpeg pipeline checked on a generated picture (71 ms).
Bridge restarted with Eugene's approval (old supervisor 65368/server 64840/whisper 64288; new
supervisor 63052, server 62336, whisper 65408 --vad); local and tailnet healthz ok; capabilities
images true; image routes refuse bad input with 400 (no content opened).

2026-11-27 beta 1.0.80 (Eugene: choose directly in the font and background preview pages).
Comparison screens keep compareSelected; swipe moves the '>' (wraps), click uses it (fonts via
setReaderText, backgrounds via chooseBackground) and returns to the reader, double-click returns
unchanged. Only changed tiles re-send. 255 tests, build pass. Next: image support (Chat photos,
Email images, Coding screenshots), bridge restart approved by Eugene for it.

2026-11-27 beta 1.0.79 (Eugene picked all four terminal-style options after asking what early
terminals used): Left bar (2px at Ink 5 in the first text column, replacing '/'; Departure fills
the width, so no margin bar), Underline (1px at Ink 4 under the letters), Dim replies (non-user
rows at 55 %; mapped to None in Email readers), Halo toggle (pref reader-turn-halo; background
pixels touching a letter cleared). Background menu: Compare, Halo, 17 options (two pages);
comparison row gap shrinks per font (backgroundGap). 254 tests, build pass, previews checked.
Bridge restarted for 1.0.78 with Eugene's approval (old supervisor 64448/server 64364/whisper
67084; new supervisor 65368, server 64840, whisper 64288 --vad); local and tailnet healthz ok;
new mail routes answer (refused-input checks only: modify bogus 400, send no recipient 400,
compose bad mode 400; nothing reached Gmail, no mail sent).

2026-11-27 beta 1.0.78 (Eugene: 'standard Gmail keyboard shortcuts as much as possible. Pc
shortcuts', delete, compose, archive (e), reply, reply all; Ctrl+Enter like Gmail, then review
and Enter sends; Gmail keys everywhere). App: gmailKey() in app/src/main.ts (j/k, o, u, Space,
Tab, ?, c r a f e # Shift+U Shift+I s z; r = reply in Coding/Chat); drafts on the glasses (voice
page layout) typed in phone boxes compose-to/cc/subject/body or reply-text (app/src/compose.ts);
Esc keeps the draft; Esc/u on a module list never exits. 1.0.76's Space-hold and letter-starts-reply
are gone (voice: glasses hold). Bridge: bridge/mail-compose.mjs (addresses, reply fields, quote,
RFC 5322 raw built by the bridge, header injection refused), gmail.mjs allowlist + one-label
modify UNREAD/INBOX/STARRED, threads trash/untrash, messages.send; mail.mjs routes POST
/api/mail/modify, GET /api/mail/compose, POST /api/mail/send (sendId: one send per id, 10 min).
Same gmail.modify scope, no new consent. 252 tests, build pass, synthetic only (no real mail
sent or changed). Bridge part needs an approved restart; until then actions/sends answer 404.

2026-11-27 beta 1.0.77 (Eugene: remove Lines 1/8; add Dots 1/4, Dots 1/8, Tube x dim, Tube xx dim).
14 options: None, Ink 5/8, 1/2, 1/4, Lines 1/3 (default), 1/4, Dots 1/3, 1/4, 1/8, Tube 1/2, 1/4,
1/8, Tube, 1px frame. Dots 1/4 (id dots14) staggers the quarter (Ink 1/4 is the square 2x2 grid of
the same density); Dots 1/8 = Bayer 2/16. Tube x/xx dim are Tube dim with a 1/4- and 1/8-lit band;
the Tube dims are labelled by band fraction (Tube 1/2 = old Tube dim) because 'Background: Tube xx
dim' measured 218 px, past the ~210 px menu row. Saved lines8 falls back to Lines 1/3. Background
menu: page 1 Compare..Dots 1/8, page 2 the Tubes and 1px frame. 244 tests, build pass. G2 pending.

2026-11-27 beta 1.0.76 (Eugene: Bluetooth keyboard support; 'tap and hold does not work in coding'
- it was the orchestration row, a read-only Orca chat). Status row of a read-only chat reads
[Read-only] instead of the hold hint. Keyboard (window keydown/keyup on the phone page, only while
it is open in the Even app): in a text box Enter reviews then sends, Shift+Enter newline, Esc blurs;
otherwise Up/Down swipe, Enter click, Esc/Backspace back, Tab cycles module, Space held = hold
(keyup releases), a letter in an open Coding/Chat reader starts a reply in #reply-text; in the
Email label picker letters/Backspace build a search (redraw 0.4 s after the last key). The phone
reply box now has a target for Chat chats too (api.chat.send), none for read-only Orca chats.
244 tests, build pass. G2/phone check pending (keyboard events in the Even WebView unverified).

2026-11-27 bridge restarted with Eugene's approval for 1.0.75 (old supervisor 3012/server 57676/whisper
61824; new supervisor 64448, server 64364, whisper 67084 --vad). Local and tailnet healthz ok.
/api/threads over the tailnet: 27 rows, 2 Orca chats (this orca-glass Claude chat, busy; a Cursor
chat in Bots, idle), both readOnly.

2026-11-27 beta 1.0.75. (1) Eugene: G2 did not show this Orca chat or other worktree sessions. Cause:
this coordinator runs as an Orca CHAT (ORCA_STRUCTURED_SESSION=1, session 73dad998...), and the bridge
listed only `orca terminal list` panes. bridge/orca-chats.mjs adds chats from `orca agent list`
(handle chat:<orcaSessionId>, readOnly) and reads them with `orca agent read <id> --limit 100`
(messages only, tools dropped, source orca-chat). Orca 1.4.277 CLI has no send-to-chat command, so
sends/choices to a chat are refused and the app has no hold-to-reply for it. Live check (no restart):
2 chats listed (this one, a Cursor chat), this one read as 30 messages, send refused. (2) Email
preloads in the background when Email is offered and not on screen (2 s after connect, then every
3 min; incomplete cold pages re-read every 3 s up to 5 times; empty cold answers not cached); not in
demo. 239 tests, build pass. Bridge part (chats) live after the next approved restart.

2026-11-27 chat-voice worktree retired (Eugene asked): branch merged (1.0.74), worker terminal and
three idle shells closed, contents removed, git worktree pruned, local branch deleted (origin branch
kept). The now-empty folder %USERPROFILE%/orca/workspaces/orca-glass/chat-voice stays locked by
another process (most likely Orca itself), so Orca still lists it; remove it from Orca's sidebar or
it clears after an Orca restart. Orca was not restarted by the agent.

2026-11-27 beta 1.0.74: merged the Fusion Pixel 12 zh_HK CJK table (Codex worker ctx_d4dbfd4e5187,
caceaa3, merge 2035a92): 6,557 Fusion glyphs, 1 alias (㩒 -> 撳), 32 Shinonome fallbacks; table
355,723 B raw / 104,865 B gzipped; Latin tables byte-identical; OFL licence bundled
(app/src/fonts/FUSION-PIXEL-LICENSE.txt). The worker's worker_done (msg_b5875b09a243) arrived while
the coordinator was not woken; the coordinator told Eugene it was still running until he asked.
235 tests, build pass. Preview: chat-voice worktree .local/fusion-preview/cantonese-reader.png.

2026-11-27 bridge restarted with Eugene's approval for 1.0.73 (old supervisor 6768/server 62660/
whisper 62444/tunnel watcher 56512/cloudflared 11712; new supervisor 3012, server 57676, whisper
61824 --vad; no tunnel or cloudflared process). Local and tailnet healthz ok; capabilities over the
tailnet: modules coding+email+chat, voice true, chatFeatures transcribe true, translate true.

2026-11-27 beta 1.0.73: Tailscale only (Eugene). Removed tunnel/watch.mjs, tunnel/quick.yml and the
tunnel from scripts/start.mjs; app/src/pairing.ts no longer polls ntfy.sh (hmac.ts deleted);
app/app.json whitelist is the tailnet origin only; doctor checks Tailscale instead of cloudflared;
scripts/pair.mjs creates the secrets itself; pair-custom.mjs uses the manifest origin;
docs/windows-android.md updated (tunnel section marked historical). 234 tests, build, doctor pass.
The running supervisor still starts the old tunnel watcher + cloudflared until the next approved
bridge restart (which also makes 1.0.72's chatFeatures live).

2026-11-27 beta 1.0.72 (Eugene: turn off unavailable features automatically). Bridge capabilities
report chatFeatures {transcribe, translate}: ffmpeg + Python interpreter found; Ollama answers
/api/show for the configured local model (1-minute cache, never throws). App hides Translate (menu
1108, phone checkbox with a note) and ignores transcription clicks when false; re-reads on each chat
open; missing field = both offered. 233 tests, build pass. Bridge part live after the next approved
restart (on the bridge PC both engines exist, so nothing changes visibly). Answered: the Cloudflare quick
tunnel (tunnel/watch.mjs + cloudflared) is upstream's phone-to-PC route; the packaged app only
whitelists the tailnet origin and ntfy.sh, so it is unused here; for other users the question is
whether Even Hub accepts a wildcard origin (e.g. *.ts.net:8443), unverified.

2026-11-27 beta 1.0.71 (Eugene, second pass on backgrounds): Ink 5/8, Ink 1/2, Ink 1/4 (solid Ink 1,
7/8, 3/4 removed; Ink 1/2 and 1/4 are pixel-identical to the old Dots 1/2 and 1/4, so a saved
dots2/dots4 maps to ink12/ink14 and those Dots entries are gone; Dots 1/3 stays); Lines 1/3
(default), 1/4, 1/8 (1/2 removed); Tube dim and Tube (Tube turns and Tube wide removed); 1px frame
joins consecutive user messages, across blank rows between them, into one frame. 231 tests, build
pass. Cleanup: D:/dev/messenger-glass deleted (nothing unpushed; INTERNAL.md not needed per Eugene),
its scheduled tasks unregistered, its Orca project hidden (the CLI cannot remove a project; remove
it in Orca's sidebar). Public Tailscale Funnel on 443 (marine-traffic-app, 127.0.0.1:8600) turned
off at Eugene's request; :8443 tailnet-only Orca Glass entry kept and healthy. Eugene: g2new revoked,
GazeChat uninstalled from the phone, builtproper/gazechat PR #1 closed.

2026-11-27 beta 1.0.70 (Eugene: three dimmer Ink 1 options, Tube turns with more space and dim,
Dots 1/3 and 1/4). Fills come from one 4x4 Bayer dither in absolute coordinates: Ink 1 7/8 (14/16),
3/4 (12/16), 5/8 (10/16), Dots 1/2 (8/16, the checker as before), 1/3 (5/16), 1/4 (4/16). Tube
wide: scanline pitch 4; Tube dim: pitch 3 with a checker band; text on a scanline row dims to 62 %
at each variant's pitch. 15 options; Compare backgrounds is the first row of the Background menu;
the comparison is one row per option (fits Departure 7x14). 230 tests, build pass. Cleanup the same
day (Eugene asked): merged orca-glass worktrees chat-module, reader-highlight, super-app-bridge,
super-app-ui removed through Orca with local branches (node_modules junctions in two of them
unlinked first; main deps verified intact); their merged origin branches kept. D:/dev/gazechat
deleted (everything on the archived GitHub repo). g2new revoked by Eugene. The retired mail facade,
Orca Glass Email and Hermes's Google tokens share one OAuth client (project 213943968205): do NOT
revoke 'the app' in the Google account, that would cut off Orca Glass and Hermes. Deleting
D:/dev/messenger-glass (its .local holds the facade's refresh token) is the retirement for it.

2026-11-27 bridge restarted with Eugene's approval for 1.0.69 (old supervisor 20716/server 21108/
whisper 21832/tunnel 21128+cloudflared 21500; new supervisor 6768, server 62660, tunnel watcher
56512, whisper 62444 --vad); local and tailnet healthz ok. Counts-only check (GET only, nothing
opened for display, nothing marked read): modules coding+email+chat; chat page 0 8 rows/8 unread;
first page's chats carry media tags File 4, Photo 20, Sticker 1, Video 3, Voice 6 (no Beeper
transcripts); no '<br>' left in text; Email both Inboxes 7 rows loading:false on the second read.
GazeChat retired (Eugene chose): README notes pushed (gazechat 8e68029, messenger-glass 25c40d6),
both GitHub repos archived; upstream PR builtproper/gazechat#1 left open (not chosen). Left for
Eugene: revoke Beeper token g2new, revoke the mail facade's Gmail grant, decide on the Even Hub app
com.eugene8080.gazechat. First real transcription/translation/mark-read: Eugene on G2.

2026-11-27 beta 1.0.69. Merged Codex worker chat-voice (3ee0d14, merge 716ec39): Chat shows voice
notes/media tags, a click transcribes the page's voice notes (bridge POST /api/chat/transcribe ->
Beeper GET /v1/assets/serve -> ffmpeg -> FunASR SenseVoice yue + OpenCC s2hk in a warm Python
worker, bridge/chat-voice.py), Translate: English via local Ollama (POST /api/chat/translate).
Coordinator added: opening an unread chat marks it read (POST /api/chat/read -> Beeper POST
/v1/chats/{id}/read, empty body; Eugene asked); <br> in Beeper text shows as a line break (app +
bridge); Backgrounds menu as its own long-press row (id 1109) with Lines 1/3 default, 1px frame
back, Compare backgrounds moved inside. config.local.json beeper block now has asrPython
(<asr venv>), ffmpegPath (winget Gyan.FFmpeg 9.1), asrLanguage yue, asrScript s2hk,
translationModel qwen3.8:27b. Bridge features need an approved restart. GazeChat retired at
Eugene's request: scheduled tasks 'Messenger Glass - Mail facade' and '- STT' disabled and their
processes stopped; tailscale serve :8448 (STT, 8797) and :8449 (mail facade, 8798) removed;
orca-glass :8443 and the Funnel on 443 (8600) untouched. Not done (outward, confirm first):
archive GitHub eugene8080/gazechat (and messenger-glass?), close builtproper/gazechat PR #1,
Even Hub app com.eugene8080.gazechat, revoke Beeper token g2new and the facade's Gmail grant.
Fusion Pixel 12 zh_HK CJK table (common set, Eugene chose) dispatched to the Codex worker
(ctx_d4dbfd4e5187).

2026-11-27 beta 1.0.68 (user: chat spacing good; put the Background menu back to try the lined
options; lines should look like the tube TV of his Garmin terminal watch face,
claude-usage-widget garmin/faces/terminal: SCAN_PITCH 3, dark rows y % 3 == 2, text on a scanline
38 % dimmer). Background picker and Compare backgrounds restored: None, Ink 1, Lines 1/2, Lines
1/3, Dots 1/2 (default), Tube turns (scanlines over user turns, letters included), Tube (whole
screen scanned: frame, text, status). Ink 2/3, Dots 1/4, 1px frame not restored; a saved one
falls back to Dots 1/2. 221 tests, build pass; render previews checked. Also 2026-11-27: Eugene
said his Cantonese transcription is tuned in his wiki project (FunASR SenseVoice-Small yue + OpenCC
s2hk, _meta/asr-benchmark-2026-09-17.md); sent to the voice worker (msg_cf53edc5118c) with
<asr venv> and the winget ffmpeg path; worker told not to open his wiki project raw/ or
wiki/. Chinese pixel-font research (Traditional + HK Cantonese coverage) running.

2026-11-27 beta 1.0.67 (user on G2 after the reboot: chat works, Email loading screen works; wants
to toggle between the work and personal mailbox instead of filtering both). Email shows one
mailbox at a time: with two or more, the row under row 0 shows the address and a click switches
to the next (in place, loading dot); Filter by Label lists only that mailbox; seven threads a page
(eight with one mailbox); phone page has one radio choice per address. Pref mail-accounts keeps
off = every other account; a saved two-on filter narrows to the first one on. Chat reader has no
blank row between messages. 220 tests, build pass. Requested next: show voice messages, click to
transcribe, and an option to translate (esp. Chinese) to English as 'original (English)'. Facts:
bridge/beeper.mjs drops messages without text; Beeper Message.type has VOICE/AUDIO and attachments
(isVoiceNote, duration, id mxc://, optional transcription); GET /v1/assets/serve streams a file.
Local engines available: whisper.cpp (only ggml-base.en, English-only), Ollama 0.40.18 with
qwen3.8:27b, RTX 5090, Ryzen 9 9950X3D; no ffmpeg.

2026-11-27 the bridge PC rebooted (boot 01:41:57 local); the sign-in task restarted the bridge with the
1.0.65/1.0.66 bridge code and the beeper block: supervisor 20716, server 21108, whisper 21832
--vad, tunnel watcher 21128 / cloudflared 21500; local and tailnet healthz ok. Read-only check
(counts only, no POST, no chat opened): modules coding+email+chat, chat networks 4, chat page 0
8 rows / 6 unread / hasMore, chat cf-ray 403. Mail: both Inboxes had 8 rows from the first read
but loading:true for 20-30 s, because the flag counted the mailbox-wide UNREAD scan (no date
window, 500 a page), which only feeds the row-0 count. Fixed in the bridge: loading now means
order, label index, ranking or a visible summary is missing (test added, 219 pass); live after
the next approved restart. Until then the app may re-read a complete page quietly and show
'Loading more...' under a short page for up to ~45 s after a bridge start. Cursor: Orca rewrote
~/.cursor/hooks.json at 01:54 after the reboot and kept the pc-settings title hook (survival
confirmed).

2026-11-27 beta 1.0.66 (user on G2 after 1.0.65: picked Dots 1/2; first Email open now fills; asked
for an animated Email loading screen and for frozen text while the glasses show 'connection lost').
Email: with nothing cached, a list with Filter + 'Loading email…' and the moving gutter dot shows at
once, then rows fill in place; an incomplete page keeps a 'Loading more…' dot row while it re-reads;
a failed first load shows Email unavailable. Reader: Dots 1/2 (1px checker at Ink 1) is the only
user-turn style; Background picker, Compare backgrounds, other options and strings removed. 218
tests, build pass. Connection lost: drawn by the glasses when Bluetooth to the phone drops; the app
runs on the phone and can send nothing then. SDK 0.0.16 has onDeviceStatusChanged (phone side) but
no way to keep the last page on the lenses; not built. Beeper: Eugene put his Orca Glass token in
.env (gitignored, never committed); copied without printing to .local/beeper-token.txt (the bridge
accepts token files under .local/ only) and added the beeper block to bridge/config.local.json.
Live after the next bridge restart (ask); then a read-only check, no sends.

2026-11-27 beta 1.0.65 (user on G2 after 1.0.64: Email / and -- work; asked for '-' instead of '--',
a fix for the first Email open showing one thread, Ink 1 for now, dimmer and patterned backgrounds).
Read mark '-' in Email and Chat. First-open cause: bridge listThreads returns what arrived within
its 3 s cold wait and the app never asked again. Bridge now returns loading:true for an incomplete
page (not live until a bridge restart); the app re-reads every 1.5 s, at most 10 times, redrawing
rows in place, and treats a short page with hasMore as incomplete on older bridges. Backgrounds:
None, Ink 1 (default), Lines 1/2, Lines 1/3, Dots 1/2, Dots 1/4, 1px frame; Ink 2/3 removed (saved
value falls back to Ink 1). Patterns at Ink 1 in absolute coordinates. Compare backgrounds puts
labels left of the sample so all seven fit in every font. 217 tests, build pass. G2 pick pending.
Eugene asked whether GazeChat's Beeper token can be reused; answered (works, separate token advised).

2026-11-26 beta 1.0.64: Chat module (Codex worker d481b54 + base merge 7528dc8, merged 4e7f417).
Bridge bridge/beeper.mjs: Beeper Desktop API on 127.0.0.1:23373, token file .local/beeper-token.txt,
allowlist GET /v1/accounts, GET /v1/chats, GET/POST /v1/chats/{id}/messages (POST text only);
routes /api/chat/* behind the token and private-host gate; offered only with a `beeper` block.
App: [Chat] on row 0, Filter by Network (glasses + phone), reader, voice reply with review; no
automatic replay; opening does not mark read. 215 tests, build pass; simulator synthetic only.
Live: needs Eugene's Orca Glass Beeper token, a `beeper` block in config.local.json and a bridge
restart (ask). Never send to a real chat in testing; the first real send is Eugene's own.

2026-11-26 Cursor tab names are global now (Eugene: "meant to be a global setting, not for this repo").
pc-settings dace6b8 (Codex worker ctx_f9d7691874ce, fast-forwarded to origin/main): user-level Cursor
beforeSubmitPrompt hook ~/.cursor/hooks/pc-settings-orca-title.py, installed and live-verified on
new scratch Cursor sessions; Orca's own hook entries kept. Guide: pc-settings
guides/orca-cursor-tab-titles.md. Orca-restart survival not yet observed (worker kept the desktop
running). The uncommitted orca-glass prototype (cursor-title.mjs, nameCursorTabs, Cursor-ready
title retention) was removed from this checkout; a copy is in .local/cursor-title-prototype.patch
(+ the two .mjs files). The running bridge keeps the prototype in memory until its next restart.

2026-11-26 beta 1.0.63: reader worker efc03a6 (merged 33c9166) highlights user turns in pixel-font
modes (Background: None/Ink 1/2/3/1px frame, default Ink 2, pref reader-turn-bg; Compare
backgrounds screen); native text unchanged (SDK 0.0.16 has no text background). Removed Misc Fixed
9x15, GohuFont 8x14, Shinonome 6x12 (SHINONOME_K12 Japanese table kept; saved removed font falls
back to Terminus). Coordinator fix: blank rows ending a user turn are not highlighted. Email marks
/ unread, -- read. 205 tests, build pass. App-only; no restart. G2 choice of background pending.

2026-11-26 E2 live: Eugene completed the personal consent (.local/mail/personal.json, scope
gmail.modify only) and approved a restart. Old tree supervisor 70236/server 80148/whisper 78156/
tunnel 23316; new supervisor 43672, server 52048, whisper 36876 --vad, tunnel watcher 60488;
local and tailnet healthz ok. Read-only live check (counts only): both accounts ok with the
configured address, labels 143 work / 54 personal, Inbox page 0 returns 8 threads each, cf-ray
403. Unreleased: Email marks unread '/' and read '--' (d6ae554); Japanese store description
rewritten for 1.0.62 (f5a9f9c, native review pending). Dispatched Codex workers (run
run_5b2c33f58055): reader user-turn background + Compare backgrounds + remove Misc Fixed 9x15,
GohuFont 8x14, Shinonome 6x12 (ctx_0cb6366b760e); Chat module with voice replies (ctx_1f9653766d58;
needs Eugene's Orca Glass Beeper token for the live check); global Cursor tab names in pc-settings
(ctx_f9d7691874ce; then remove the uncommitted Cursor-title prototype from this checkout).

2026-11-26 beta 1.0.62 (user on G2 after 1.0.61: "G2 voice chat works"; asked for the address
instead of W, the personal account plus Filter by email address, and [] around Coding/Email).
Row 0 reads [Coding]/[Email]. Bridge /api/mail/accounts now returns the configured address (behind
token + private-host gate). App: account checkboxes on the phone (Filter by email address) and as
the address rows of the glasses label picker; letters [W]/[H] on thread rows when two mailboxes are
on; a mailbox seen for the first time gets its Inbox (pref mail-accounts {off, known}). Personal
account added to the gitignored config (id personal, short P, .local/mail/personal.json); consent by
Eugene pending; needs a bridge restart (ask). 199 tests, typecheck/build pass. Uncommitted
Cursor-title files (2026-11-11, origin unrecorded) are loaded by the live bridge, which runs from
this checkout; decision on keep/drop pending with Eugene.

2026-11-26 beta 1.0.61 (user-requested follow-ups): phone module switch linked with row 0;
Filter by Label on the phone (search box, shared picks); voice search in the glasses label
picker (hold, release, all-words match); cached rows on module switch (simulator warm switch
~830 -> ~410 ms; settle 0.6 -> 0.4 s). App worker commit 679f1aa, merged a631660. Bridge reflow/
history fix 62d1e31 live after a restart Eugene approved (old supervisor 78988/server 17624;
new 70236/80148, whisper 78156 --vad); live line stats confirm reflow. Phone preview checked
by screenshot; glasses PNGs solid green (automation-verified). G2 check pending.

2026-11-26 user on G2 1.0.60: live mark-read works; Coding switch ~2 s, Email ~1 s; email rows
end early. Cause measured on live threads (counts only): plain text hard-wrapped at 74-75
columns, and Outlook-style quoted history (From:/Sent:, wrote:) repeating earlier messages
(500-660 lines a message). Fixed in the bridge (62d1e31: unwrapPlain, withoutHistory; 18-24
lines after); not live until a bridge restart. Requested and sent to the app Codex worker
(dispatch ctx_d8670365bba1): phone module switch + Filter by Label, voice search in the label
picker (hold), faster switching from cached rows. New `store/features.md`: feature list and
Even Hub paste blocks, release-policy rule above; `store/description.txt` regenerated from it
(1,714 chars); `store/description.ja.txt` is now out of date.

2026-11-26 super app S0 + E1 released as beta 1.0.60 (Claude coordinator, Orca Run
run_5b2c33f58055; Codex workers built bridge c76b828 and app b269735, merged fe10bb9).
Row 0 is the module selector (click cycles Coding/Email, title centred, count right);
Email: label picker, eight threads a page, shared reader, opening marks the thread read.
Bridge offers Email only with a `mail` block; Gmail allowlist and private-host gate
(cf-ray / non-tailnet Host -> 403) tested. 181 tests, app build pass. Beta 1.0.60
uploaded/promoted, CLI verified 206,235 bytes; prototype dist restored. Work-account
consent done by Eugene (token in .local/mail/, read-only profile check ok). Bridge
restarted with his approval (old supervisor 23112/server 3744; new 78988/17624, whisper
84652 --vad); local and tailnet healthz ok; live read: modules coding+email, account ok,
labels and first Inbox page load, both gate refusals 403. Tunnel metrics 20261/ready 200.
Simulator screenshots solid green (automation-verified only). G2 check pending; live
mark-read only on a thread Eugene names. 1.0.59 showed 'In Review' in the CLI list.

2026-11-26 user decisions for Email: `gmail.modify`; read only, opening a thread marks it read in Gmail; no send, no drafts, no archive for now; work account first, personal later; click on row 0 cycles modules; all work in this repo. Brief `docs/super-app-task.md` revised (Decisions table; Gmail endpoint allowlist; E2 is now the personal account). No app or bridge code changed.

2026-11-26 user: put Email (Gmail), Chat (Beeper) and a later Reader into Orca Glass beside Coding, one app; module selector on row 0 left, "Orca-glass [version]" centred; email first. Brief written for the implementing agent: `docs/super-app-task.md` (private details in untracked `INTERNAL.md`). No app or bridge code changed; no beta, no bridge restart. Work list: `TODOS.md` Open work, first item.

2026-11-12 user: App Brightness wraps the same way as the font list. A swipe past 15 lands on 1, and a swipe past 1 lands on 15. The levels in between still page ten at a time. 164 tests. Beta 1.0.59 uploaded/promoted, CLI verified 203,582 bytes; prototype dist restored. App-only. G2 check pending.

2026-11-12 user: the font list wraps. A swipe past the first row lands on the last, and a swipe past the last lands on the first. App Brightness still pages and does not wrap. 164 tests. Beta 1.0.58 uploaded/promoted, CLI verified 203,585 bytes; prototype dist restored. App-only. G2 check pending.

2026-11-12 user: the reader menu reads Font: with the current face, and App Brightness: with the level. 164 tests. Beta 1.0.57 uploaded/promoted, CLI verified 203,582 bytes; prototype dist restored. App-only. G2 check pending.

2026-11-12 user: fonts, including Compare fonts, move to one list opened from the reader menu. Brightness is renamed App brightness, distinct from the system Brightness row. The list is steps 15 down to 1 (0 is not offered), ten rows a page with no blank row between levels; a swipe past the last row shows 5 through 1. 164 tests. Beta 1.0.56 uploaded/promoted, CLI verified 203,570 bytes; prototype dist restored. App-only. G2 check pending.

2026-11-12 user: remove Terminus 8x16, Terminus 8x14, Misc Fixed 8x13 and Departure 7x11. The long-press menu shows Misc Fixed 9x15, GohuFont 8x14, Departure 7x14, Misc Fixed 6x13 and Shinonome 6x12. Smaller fonts lists Terminus 6x12, GohuFont 6x11 and Scientifica 5x11. Brightness stays. 164 tests. Beta 1.0.55 uploaded/promoted, CLI verified 203,352 bytes; prototype dist restored. App-only. G2 check pending.

2026-11-12 user: the reader is sometimes too bright. The panel has 16 ink steps, 0 through 15; the reader menu Brightness opens that list and redraws the font and frame at the chosen step. Native text only has five SDK steps, so its letters move in coarser jumps while the frame uses the full 0–15. Default stays 15. Departure 7x14 moved onto Smaller fonts so the menu still fits ten entries. 164 tests. Beta 1.0.54 uploaded/promoted, CLI verified 231,437 bytes; prototype dist restored. App-only. G2 check pending.

2026-11-12 user: remove Misc Fixed 10x20; add Terminus 8x14, Terminus 8x16 and GohuFont 8x14, the native bitmap cells from the same releases already in the app. The long-press menu shows Misc Fixed 9x15, Terminus 8x16, Terminus 8x14, GohuFont 8x14, Misc Fixed 8x13 and Departure 7x14. Smaller fonts lists Departure 7x11, Misc Fixed 6x13, Shinonome, Terminus 6x12, GohuFont 6x11 and Scientifica. 163 tests. Beta 1.0.53 uploaded/promoted, CLI verified 231,113 bytes; prototype dist restored. App-only. G2 check pending.

2026-11-12 user: add Misc Fixed 8x13, 9x15 and 10x20, the public-domain bitmap faces at those native cells. The glasses menu holds ten entries, so the long-press menu shows those three, both Departure sizes and Misc Fixed 6x13; Smaller fonts lists Shinonome, Terminus, GohuFont and Scientifica. Compare fonts is one line per face so all ten fit. 163 tests. Beta 1.0.52 uploaded/promoted, CLI verified 245,229 bytes; prototype dist restored. App-only. Superseded the same day by 1.0.53, which removes 10x20.

2026-11-11 user: Departure Mono 7px wraps short of the right edge, and the narrower small fonts leave unused width on the G2. The small-text column was the native reader's 560px, which is two 7px cells short of the 574px inside the 1px frame and leaves a gap for 5px and 6px cells. Each font now uses every whole cell that fits, and sentences wrap to that same width (Departure 82 columns, 6px fonts 95, Scientifica 114). 160 tests. Beta 1.0.51 uploaded/promoted, CLI verified 180,884 bytes; prototype dist restored. App-only. User confirmed on G2 that the narrower small fonts (5px and 6px) wrap to the full width. Departure Mono 7px wrap still pending.

2026-11-11 user: chats stop loading when the Android screen turns off; they want to keep working with the screen off. Workout Glass keeps its countdown because it does not stop on pagehide and restores the saved run if Even recreates the page. Orca Glass was clearing every poll on pagehide. Beta 1.0.50 keeps the polls running, reopens the chat that was on screen, and drops a bridge read that stalls for 8 seconds so the next poll can try again. 160 tests. Uploaded/promoted, CLI verified beta channel 180,950 bytes; prototype dist restored. App-only. Confirmed on G2 with the phone closed and locked.

2026-11-10 user: re-enable Japanese and Mac (chose both, Japanese first); language switch in the
phone app only; code/comments not translated. J1 UI dictionary (6f1061f) + J3 Shinonome fonts.
152 tests. Beta1.0.48 uploaded/promoted automatically, 180,892 bytes; prototype dist restored.
Native review of Japanese and G2 check pending. Plan: docs/i18n-mac-plan.md.

2026-11-10 user screenshot: wrapped rows must hang under the text after '/ ' and '> '. Fixed in
readerPages (also list markers; wrap-point spaces dropped). 148 tests. Beta1.0.47 uploaded/
promoted automatically per release policy, CLI verified 105,611 bytes; prototype dist
restored. App-only. G2 check pending.

2026-11-10 user: 'upload beta. please just upload beta automatically from now on'. Beta1.0.46
uploaded/promoted, CLI verified 105,503 bytes; 146 tests; prototype dist restored. Release
policy above rewritten: beta uploads are automatic after tests/build; public and bridge
restarts unchanged. G2 check pending: font list menu.

2026-11-10 user: reader menu should show the current font then all fonts large to small
(incl. native) instead of Next/Prev. Built (unreleased): Using line + Native + six fonts +
Compare fonts. Answered: all fonts native; Departure 7x14 vs 7x11 differ only in line
spacing. 146 tests. App-only: needs beta 1.0.46.

2026-11-10 user: 'upload beta'. Beta1.0.45 uploaded/promoted, CLI verified 105,620 bytes.
146 tests pass; prototype dist restored. App-only, no bridge restart. G2 check pending:
six fonts (Departure 7x11), Filter by Agent cues, Compare fonts two-line layout.

2026-11-10 user: remove Spleen/Monogram/Cozette/Pixeloid/JetBrains; add Departure 11px; agent
picker needs a visible next-page cue, no title/divider/back row. Built (unreleased): five
fonts + Departure 7x11 (ASCII rows 2..12, 80x24); default Terminus; agent picker ten rows
with 'v more below'/'^ more above' cues; Compare fonts two lines per font. 146 tests.
App-only: needs beta 1.0.45 (no bridge change).

2026-11-10 user: restart bridge and upload beta. Bridge restarted after ownership check
(old 54676/57080/70704; new supervisor76360, server33636, whisper11296 --vad); local and
stable HTTPS healthz ok. Live HTTP check: Cursor Composer-2.5, OpenCode2 Qwopus3.8-27B-
Coder-Flash, OpenClaude GPT-5.6 Sol high, Pi Qwopus-Pi-128k, Hermes Auto. Beta1.0.44
uploaded/promoted, CLI verified 126,838 bytes. 146 tests; prototype dist restored. G2
check pending: models, Filter by Agent paging, Compare fonts.

2026-11-10 user: models missing for all but Pi; Filter by Agent cut off; replace test
pattern with a font comparison. Built (unreleased): modelName()/footer models for Cursor,
OpenCode, OpenClaude, Hermes model from gateway (live check: every agent shows a model);
agent picker pages at nine rows; 'Compare fonts' screen. 146 tests. Needs bridge restart
+ beta 1.0.44. OpenCode2 missing from Orca Android's + menu is Orca's own (not Orca Glass).

2026-11-10 user relaunched Pi; Orca records its session (key,id,transcriptPath); bridge
reads pi-transcript live (2 messages, Qwopus-Pi-128k). Bridge restarted after ownership
check (old 46344/10480/85852; new supervisor54676, server57080, whisper70704 --vad; three
old child PIDs had already exited); local and stable HTTPS healthz ok. Beta1.0.43
uploaded/promoted, CLI verified 126,935 bytes. 144 tests; prototype dist restored. G2
check pending: Cursor, OpenCode 2, Pi readers; OpenClaude screen; Hermes CLI row.

2026-11-09 user chose to load Orca's Pi extension. pc-settings c6d4045: Start-PiVps.ps1
adds -e orca-agent-status.ts. Bridge Pi reader added (exact session ID; current branch;
no thinking/tools); app accepts pi-transcript. 144 tests. Pending: user relaunches Pi so
Orca records the session; then bridge restart + beta 1.0.43.

2026-11-09 user opened Pi/OpenClaude/OpenCode/Hermes/Cursor panes. Read-only live check:
Cursor and OpenCode 2 transcripts work; OpenClaude screen works (Orca keeps no session
record, so no transcript link); Hermes CLI reads as gateway row 'hi'; Pi blocked: its
pc-settings launcher passes --no-extensions so Orca's Pi extension cannot record the
session. Fixed OpenCode Ollama model label (bridge, not yet restarted). Decision on Pi
launcher pending with user (other repo).

2026-11-09 user: 'upload beta'. Bridge restarted after ownership check (old 72872/71132/
71672; new supervisor46344, server10480, whisper85852 --vad); local and stable HTTPS
healthz ok. Beta1.0.42 uploaded/promoted, CLI verified beta channel 126,930 bytes. 143
tests pass; prototype dist restored. G2 check pending: Cursor and OpenCode 2 sessions,
aligned tables. Pi not found on this PC (asked user how it is started); OpenClaude,
OpenCode and Hermes CLI panes not yet seen live.

2026-11-09 user: tables should line up (app pads Markdown tables in small modes),
solid test patches blotchy too (panel/waveguide, recorded), Cursor showed 'conversation-
only text unavailable'; make it work for Cursor, OpenCode, OpenCode 2, Pi, OpenClaude,
Hermes CLI. Built (unreleased): Cursor store + screen readers, OpenCode 2 reader,
OpenClaude via Claude paths; Pi not installed, Hermes CLI symptom unknown. 143 tests;
live read-only checks for Cursor and OpenCode 2. Needs bridge restart + beta 1.0.42.

2026-11-09 user: 'upload beta'. Beta1.0.41 uploaded/promoted, CLI verified beta channel
126,496 bytes. 137 tests pass; prototype dist restored. App-only. G2 pending: solid
patches (brightness), new fonts. Global rule added: chat tables as padded monospace.

2026-11-09 user asks to test uneven brightness and add five more mono pixel fonts with
sizes in the menu. Built (unreleased): Cozette, Terminus, GohuFont, scientifica, Misc
Fixed from official sources via a generic BDF reader (old tables byte-identical); menu
becomes native / Small|Using / Next / Prev / test pattern with WxH (labels fit ~210px);
test pattern gets 100/50/25% solid patches. 137 tests. Terminus RFN flagged.

2026-11-09 user: 'upload beta'. Beta1.0.40 uploaded/promoted, CLI verified beta channel
88,334 bytes. 137 tests pass; prototype dist restored. App-only, no bridge restart. G2
checks pending: five fonts, 1px lines, 2/3px checkers, scanner, page-turn time.

2026-11-09 user: remove Spleen 8x16. Removed from menu, fonts, glyph table and builder;
137 tests pass; simulator menu verified. Unreleased.

2026-11-09 user picks 'Scanner sweep' as the tile-mode thinking indicator (native keeps
Braille). Built: 8-segment light with grey tail, steps with the 1/s status frame; only the
bottom-left tile changes per frame. 137 tests; simulator verified. Unreleased.

2026-11-09 user adds Departure Mono, monogram, Pixeloid Mono (mono only) and asks for 1px
borders/dividers everywhere. Built (unreleased): all six small fonts as bitmap tables at
native grids, monospace enforced; geometric box drawing; native frame/divider 1px; test
pattern adds 2px/3px checkers. G2: gratings uniform, 1px checker blotchy. Pixeloid RFN
flagged. 136 tests; simulator verified all three new fonts and 1px native lines.

2026-11-09 user: 'Upload Beta.' Beta1.0.39 uploaded/promoted, CLI verified beta channel
75,794 bytes. 136 tests pass; prototype dist restored. App-only, no bridge restart. G2
checks pending: test pattern (1:1 vs scaled), three fonts, page-turn time.

2026-11-09 user asks model first in the status row so it stops shifting as working words
rotate. Native and small: 'Opus5.5 /Waiting', 'Opus5.5 [spinner] Thinking...'; native spinner
image x = 16 + model width (model change rebuilds the page). 136 tests; simulator verified.

2026-11-09 user: add Spleen 8x16, JetBrains Mono looked anti-aliased on G2, check panel
resolution, draw the whole screen in the tiles, name fonts plainly. Done (unreleased):
full-screen tiles incl. status row (Braille spinner 1/s, minute timer), all fonts from
bitmap tables (JBM via FreeType mono 6x14), Display test pattern. Panel 640x350 vs
canvas 576x288 per published sources; 1:1 vs scaled unknown. 136 tests; simulator verified.

2026-11-09 user: 'upload beta'. Beta1.0.38 (small-text reader) uploaded/promoted, CLI
verified beta channel 94,654 bytes. 136 tests pass; prototype dist restored. App-only,
no bridge restart. G2 legibility (6x12) and page-turn time pending.

2026-11-09 small-text reader built (preview, not released): reader long-press menu
Text native/small pixel/small mono; pages drawn as four 280x122 image tiles (Spleen 6x12
93x20, JetBrains Mono 11px on/off 84x18). Status row stays native; Braille spinner image
replaced by native ASCII spinner in small mode (5th image not allowed). User constraint:
status row may shrink only without tiles and with an animated Braille spinner -- not
possible within the 4-image limit; reported. Simulator restarted in tab term_34a87732
(app/node_modules/.bin/evenhub-simulator.cmd); verified paging, menu, diagrams. 136 tests.

2026-11-06 user approves phone page ("looks good. public beta"). Beta1.0.37 uploaded/promoted,
CLI verified beta channel 54,819 bytes; public now 1.0.36 Published. 135 tests pass;
prototype dist restored. App-only, no bridge restart. Phone/G2 check pending.

2026-11-06 Claude in Chrome connected (one browser). Only Chrome Profile 5 'AI - Dedicated
Proxy' has the Claude extension, so the connection is Profile 5. Its proxy is the ZeroOmega
extension (no Chrome proxy pref); stored profile 'Vancouver - van-brume' = 127.0.0.1:18889 =
route.json proxyUrl, bypass 127.0.0.1/[::1]/localhost. Active ZeroOmega profile NOT verified
(extension pages blocked to the agent). Browser ipify = <exit IP> = expectedExitIp, but
Tailscale whole-PC exit is ON and direct curl also exits <exit IP>, so the IP cannot prove
proxy use: external browsing NOT cleared, none done beyond the IP check. Localhost phone preview
verified in Profile 5 (workspace toggle, Absolute resets); restored to defaults, tab LEFT OPEN.
Headless screenshot script removed at user request.

2026-11-06 user approves phone page rebuild (dark theme) modelled on OcuClaw's layout:
Home = connection bar, Filter by Agent/Workspace (shared with glasses, two-way redraw),
Usage with reset modes and bars, reply box; Settings = setup and log. app/src/phone.ts,
app/src/filters.ts (glasses pickers now use the same helpers). 135 tests/build pass.
Dev-only phone preview scripts/phone-preview.mjs (stub SDK scripts/phone-preview-sdk.ts)
runs in Orca tab Phone Preview term_099ceb20 on 8796, LEFT OPEN. Claude in Chrome was not
connected; screenshots via headless Chrome. No beta upload or bridge change yet.

2026-11-05 user requests fresh1.0.36 screenshots/listing check, then takes over
manual uploads. Portal in Eugene Chrome confirms public1.0.36 LIVE; newer portal
"Orca + Hermes" description preserved/synchronized locally. Captured eight real
native renderer images with fictional data; app tree identical to releasedd352cbf.
Capture exports store green in RGB and text in alpha; composite onto black for
viewable uploads. Eight576x288 RGB images visually inspected and pixel-verified
against source RGBA. New store fixture8792 and simulator9899 in named Orca tabs
(term_bb340eb4-486a-4bbe-8273-3cbb3af71c85 / term_8a6a2f1a-c915-47b3-bd1a-4d5871088067)
LEFT OPEN. Gallery/listing updated. User uploads files in store/screenshots, not
native. No new screenshot set SAVED to portal by agent. Preview removals were
unsaved; Escape subsequently cancels. Do not claim portal assets updated until
user confirms or rechecked. No review submission/channel/app/bridge change or
real provider input. Generated-policy findings remain unresolved.

2026-11-05 user answered AMC questions in Telegram and asks to build answering from the
glasses. Open single-select Hermes question is now the reader choice menu (bridge only):
clarify.respond with the exact choice text, only if gateway prompt id still matches;
open-ended answered by voice; multi-select/approvals stay Telegram/Desktop. Attach
(session.resume) at most every10s while attention. 134 Node +16 Python synthetic tests
pass. Bridge restarted (old8108/57176/84952; new72872/71132/71672 --vad); local/stable
HTTPS healthz ok. No app/beta change, no live answer sent. First real G2 answer pending.

2026-11-05 bridge restarted for Hermes question display (old55704/80588/10560; new
8108/57176/84952 --vad); local/stableHTTPS healthz ok.

2026-11-05 user reports Hermes AMC clarify question missing in Orca Glass and reply
failing. Cause: question is a clarify tool call (excluded) and resume reports a pending
prompt. Read-only fix shows pending questions from SessionDB; send error now says to
answer in Telegram/Desktop. 133 Node + 10 Python tests pass; live read-only check shows
both questions. User chose show-first, answer-from-glasses next.

2026-11-05 Eugene reports he submitted the public release. Fresh read-only portal
inspection in dedicated Eugene Chrome confirmsv1.0.36 In review, Review in progress,
Submitted and Awaiting review. Public remains1.0.23; not approved/published yet.
Updated store/listing.md and TODOS.md to wait on Even Hub review. Description
remains saved1.0.36 text. Privacy attachment not reopened/replaced; prior inspection
remains the last verified state. No agent submit, app/bridge/beta change or message.

2026-11-05 public-release handoff: reached dedicated Eugene Chrome/window10228026
through Orca computer-use (browser getTab fails timeoutMs). Saved exact1630-char
store/description.txt and verified normalized persisted text after reload. Selected
v1.0.36 in Publish to hub > Select build, confirmed selection only. FINAL Submit
for review NOT clicked; user explicitly asks confirmation after description and
privacy inspection. Current attached generated PDF opened in Chrome:3 pages,
effectiveNov4, AI Used: No, phone/address, developer retention/uninstall/server-
deletion language, reverse-engineering ban; specific data categories/sharing text
absent. Corrected repo policy remains unattached. Details in store/listing.md and
TODOS.md. User decision pending: submit with current attachment or hold/correct.
Read-only CLI beta1.0.36=51,971bytes, public1.0.23 unchanged. No app/bridge/beta
change, final review submission or messages. PDF/URL/personal contacts not committed.
Portal left on selected1.0.36 and Submit for review; PDF tab remains open.

2026-11-05 user approves 1.0.36 (separate Hermes/Orca filters + Hermes Bots/Sessions/
Scheduled jobs). Beta1.0.36 uploaded/promoted51,971bytes, public1.0.23.132 tests pass.
Bridge restarted (old5356/81532/70068; new55704/80588/10560 --vad); healthz ok.
User asks to publish publicly: CLI cannot (portal only); confirmation of blockers pending.

2026-11-05 user confirms 1.0.35 picker layout/heading skip on G2; Hermes-only list did not
meet the need. Implemented separate Hermes/Orca agent filters, workspace pages and saved
selections, and the new Filter by Agent text page with a non-selectable divider.
132 tests pass; simulator verified; preview LEFT OPEN. Release (beta 1.0.36 + bridge
restart for Hermes grouping) after approval.

2026-11-05 user requests Hermes picker sections Bots/Sessions/Scheduled jobs (7/2/2 in
Hermes Desktop). Bridge groups each Hermes session (desktop=Session, cron=job, else
Bot) and lists all bots (profile.yaml ui_meta.title) and jobs (cron/jobs.json). Live
read-only check matches 7/2/2. 132 tests pass; simulator verified; preview LEFT OPEN.
Release needs beta AND bridge restart after approval. 1.0.35 was already uploaded.

2026-11-05 user approves picker (Recent first, no title) plus Hermes-only workspace list.
Beta1.0.35 uploaded/promoted51,570bytes, public1.0.23.129 tests pass. Bridge restarted
(old supervisor33692/server21376/whisper84936; new5356/81532/70068 --vad); local/
stableHTTPS healthz ok. G2 check pending.

2026-11-05 user confirms Whisper VAD fix on G2 and marks swipe-down refresh, usage
reset modes, swipe-only paging and Claude/Cursor usage done (TODOS rows closed). User
requests workspace picker without title and with Recent workspaces first; implemented,
128 tests pass, simulator verified, preview LEFT OPEN. Release needs beta upload AND
bridge restart (lastActivityAt) after approval.

2026-11-05 user approves bridge restart for Whisper VAD. Verified supervisor33076/
server49736/whisper62748, stopped task and tree, restarted. New supervisor33692,
server21376, whisper84936 with --vad; local/stableHTTPS healthz ok. G2 check pending.

2026-11-05 user reports a silent hold transcribing as 'you'/'Thank you'. Reproduced with
synthetic noise; fixed with whisper-server --vad + Silero model (hash-verified download
to .local/voice, added to setup-voice.ps1). 127 tests pass. Production bridge NOT
restarted yet; no app/beta change. Codex had already recorded 1.0.34 G2 confirmation
(738e3a4); no duplicate entry written.

2026-11-05 user reports "yes everything works". Read current shared state first:
Claude has since released1.0.34 (f95eeca), superseding this thread's1.0.29 page
layout. Record overall G2 acceptance of current reader/status/full-screen voice
feature group; close1.0.34 check and superseded book-style reader1.0.29 row in
TODOS.md. Not individual edge-case proof or unrelated usage/Hermes acceptance.
Documentation only; no runtime/test/release/bridge change. Details archived in
docs/todo-history.md.

2026-11-05 user approves nine-row/status-row/full-screen voice. Beta1.0.34
uploaded/promoted; channel verified51,240bytes, public remains1.0.23.126 tests
pass; prototype dist restored. Bridge restarted after verifying ownership (old
supervisor48356/server35092): new supervisor33076, server49736; local/stableHTTPS
healthz ok. Simulator remains OPEN. G2 check pending.

2026-11-05 user requests nine chat rows + one status row ('/Waiting Opus5.5
[Tap&Hold for Input] Pg77/78') and a full-screen voice page that returns to the
bottom chat page. Implemented with bridge model labels (transcript or Codex footer).
126 tests/build/typecheck pass; simulator verified; fixture restarted in its tab
(model field added) and simulator restarted. Preview LEFT OPEN. Release needs beta
upload AND bridge restart after approval. Explicit user choice supersedes the old
no-rebuild voice overlay rule.

2026-11-04 user approves open-at-latest-response. Beta1.0.33 uploaded/promoted;
channel verified50,898bytes, public remains1.0.23.123 tests pass; prototype dist
restored. App-only, no bridge restart. Orca CLI briefly returned runtime_unavailable
after the previous commit; reconnected by this release. G2 check pending.

2026-11-04 user requests opening a session at the top of the latest LLM response.
Reader pages break before the last assistant message after the last user line and
open there once; live/refresh still follow newest page.123 tests/build pass;
read-only check of this Claude session and simulator Page4of5 verified. Preview
LEFT OPEN; no beta upload.

2026-11-04 user approves swipe-down refresh. Beta1.0.32 uploaded/promoted; channel
verified50,727bytes, public remains1.0.23.122 tests pass; prototype dist restored.
App-only, no bridge restart. Simulator remains OPEN. G2 check pending.

2026-11-04 user confirms typed-list fix on G2 (this Claude session); row closed.
User requests swipe-down refresh: on the reader's last page it unfreezes, shows
Refreshing…, polls at once, jumps to newest page.122 tests/build pass; simulator
verified frozen Page3of3 -> Page5of5. Preview LEFT OPEN; no beta upload.

2026-11-04 user approves bridge restart for choice-parser fix. Verified scheduled
task supervisor85400/server82304 owned8787, stopped task and tree, restarted task.
New supervisor48356 (.local/custom.pid), server35092; local/stableHTTPS healthz ok.
Agent shell HTTPS_PROXY returns403; check tailnet URL with --noproxy. G2 pending.

2026-11-04 user confirms beta1.0.31 (no title, seven rows, page counter, full-width
text) works on G2; TODOS rows closed. User reports typed '❯ 1) / 2)' message in
porttracker Campaign Orchestrator shown as Claude choices. bridge/choices.mjs now
rejects menus with a later reply/prompt row/input footer below.121 tests pass;
read-only live-screen check keeps real menu, rejects typed list. Production bridge
NOT restarted (fix inactive). No live choice sent; no app/beta change.

2026-11-04 user approves no-title/seven-row reader. Beta1.0.31 uploaded/promoted;
channel verified50,650bytes, public remains1.0.23.118 tests pass; prototype dist
restored. App-only, no bridge restart. Simulator remains OPEN. G2 check pending.

2026-11-04 user requests chat view without session-name row and reports Page20/21
of21 cut off on G2. Reader head blank (container retained), body starts y4 with
seven rows; nativeRight slack6px.118 tests/build/doctor pass. Simulator synthetic
146-line chat shows Page20/21 of21 fully; preview LEFT OPEN on Page20of21.
No beta upload; approval and G2 pending.

2026-11-04 user approves full-width text preview. Beta1.0.30 uploaded/promoted;
channel verified50,632bytes, public remains1.0.23.118 tests pass; prototype
dist restored. App-only release, no bridge restart. Simulator remains OPEN.
G2 check pending (rows reach right edge without wrapping onto a second line).

2026-11-04 user reports session screens stop8-10 letters short of right edge.
Cause: Arial21px measurement wider than native font. Measured ASCII advances in
native simulator; reader wraps at552/560px, list titles fill to own label, labels/
hint keep3px slack.118 tests/build/doctor pass. Simulator restarted twice in its
existing tab (Vite reload returned app home; double-click exited); preview LEFT OPEN
on synthetic reader page1of2 (9900/8791). No beta upload; 1.0.29 unchanged.
Preview approval and G2 check pending.

2026-11-04 user approves book-reader beta upload. Beta1.0.29 uploaded/promoted;
channel verified50,436bytes, public remains1.0.23.116 tests pass; beta package
and restored prototype builds pass. StableHTTPS health ok. App-only release,
no production bridge restart needed. Native simulator remains OPEN. G2 page flip,
bottom counter, nested list completeness and voice-position confirmation pending.
No real provider input or public publication; unrelated screenshot retained.

2026-11-04 user reports Campaign list numbering/missing items and requests Books-style
reader pages. Read-only saved Claude history matches source nested bullets plus
1-5 sublist; user corrected initial1-19 claim after supplying actual terminal
screenshot. Preserve source list structure; no numbering rewrite. Existing reader
loaded only the final900-byte section and never changed sections on swipe, making
older sections unreachable. Reader now builds measured native six-row/900-byte
pages, opens latest, swipes whole pages with clamped ends and Page X of Y in the
bottom hint's third row. No extra containers or image-rendered text. Browsing
freezes text/page count; status/choice detection continues. Send or reopening
resumes live latest pages. Voice hides hint/counter, retains three input rows,
and restores exact page after cancel. Page/body writes serialize with live writes;
rapid gestures coalesce; hold waits for pending page writes and checks release.
116 tests/build/doctor pass. Native synthetic8791/9900 check traverses8 pages both
directions, retains every character/nested bullet/two-digit item1-19, clamps first
page, and verifies recording/cancel never rewrites body or rebuilds. Preview LEFT
OPEN on Page6of8 in existing root fixture/simulator tabs. Screenshot API remains
solid green, so capture is not visual proof. User visual approval/G2 pending;
no beta upload/bridge restart/live prompt. Beta1.0.28 unchanged.

2026-11-04 user approves Hermes beta and requests worktree/branch cleanup.
PR #2 merged as5a48a6f; beta1.0.28 uploaded/promoted, channel verified49,867bytes;
public remains1.0.23.113 tests/doctor and beta/prototype builds pass. Scheduled
bridge restarted after verified listener/supervisor ownership; supervisor85400,
local/stableHTTPS health pass. StableHTTPS lists28 sessions including15 Hermes.
No real prompts/resumes/replies submitted; physical G2/confirmed Hermes reply
still pending. Closed all three feature tabs, preserved synthetic preview files
under main .local/hermes-merged-preview, unlinked dependency junction without
following it. Orca removal initially left a locked empty directory; after tabs
stopped, explicitly removed the verified empty directory and Orca completed
removal. Worktree/local branch/origin branch now absent; main dependencies intact.
Existing root usage preview and unrelated user screenshot retained. No Hermes
installation/config/model change or public publication. Even Hub description
still reflects the prior1.0.27 README refresh; not edited during this release.


2026-11-04 user authorizes Hermes PR fixes and conflict resolution. Feature branch
now integrates current windows-android-codex c5d30c7 (including usage reset modes).
Both P2 findings fixed: stored reads use installed canonical display projection,
with hidden/model-only defensive exclusions and stdout restoration; compressed
picker rows validate root timestamp plus exact compression tip/source. Replaced
or newly compressed targets still fail closed.113 combined Node tests (including
seven Python helper cases), build and doctor pass. Installed canonical projection
synthetic smoke excludes hidden/model-only scaffolds; read-only discovery15,
unavailableProfiles0, three stored reads succeed without exposing chat in logs.
Native fixture interaction check passes on8795/9902 with synthetic confirmed send
only. Preview restarted in its existing named Orca tabs and LEFT OPEN. Screenshot
API returns solid green; capture is not visual/hardware proof. User visual review,
PR merge and release remain pending; beta1.0.27/production unchanged. No real
prompt/resume/reply or Hermes runtime/config changes. See docs/hermes-pr-review.md.


2026-11-04 Hermes adapter implemented in child eugene8080/hermes-bridge from
8caa276, pending coordinator review. Stable hermes/Hermes identity across models;
installed authenticated gateway transport covers live and stored Desktop/profile
sessions without another installation or runtime. Exact profile/session/owner
checks protect reads and confirmed replies; reciprocal Orca pane/profile receipts
assign workspaces, otherwise explicit Hermes profile groups.107 tests/build/doctor
pass; read-only discovery found15 Hermes sessions, including both live/stored
Desktop history. No live prompts, production restart/config change or beta upload.
Native synthetic preview LEFT OPEN in child workspace: fixture8795
term_9c62e87a-7074-4277-ba84-08ec0d2facde; simulator9902
term_9eb00df6-46b1-4ce7-b587-b60b47e26e5b. Seven mixed-model Hermes sessions plus
Codex/Claude; filter, reader and one exact confirmed synthetic reply verified.
See docs/hermes-bridge.md for plan, limits and review steps. Main checkout's
unrelated usage changes/screenshot untouched; G2 and real confirmed reply pending.

2026-11-04 user requests Hermes PR creation during code review. Created
https://github.com/eugene8080/orca-glass/pull/2 from eugene8080/hermes-bridge at
d02caff into windows-android-codex; open, merge conflicts in shared notes/TODOs.
Completed review finds two P2 issues: stored model-replay history renders
hidden display_kind rows, and compressed picker parent timestamps fail physical
child-row identity checks. Both synthetically reproduced against the helper;
second uses installed gateway _picker_row mapping. Existing107 tests pass but
miss these cases. Findings/reproduction recorded in docs/hermes-pr-review.md and
PR body. No real prompt/reply/resume, code fix, merge or deployment. Beta1.0.27
unchanged. Fixes and combined integration tests required before merge.

2026-11-04 user requests Even Hub README refresh and Hermes-bridge status.
Updated store description in dedicated Eugene Chrome's existing Even Hub tab,
Store listing > Description > Edit > Confirm. Reload confirms persisted beta1.0.27
text (1535 source characters), distinguishes public1.0.23, documents workspace
multi-filter/labels, swipe paging, Claude reader/choices, voice and reset modes.
Hermes explicitly marked development-only. No build promotion/review submission.
README.md synchronized; historical1.0.21 screenshots labelled as historical.
Portal currently confirms public1.0.23 live and beta1.0.27. Earlier listing
preparation notes claiming no publication are historical, not current status.
Browser connector failed; documented Orca computer-use operated the same verified
Eugene Chrome window10228026 instead. Screenshot .local/evenhub-readme-updated.png.
Hermes branch eugene8080/hermes-bridge atd02caff checked read-only in its worktree:
107 tests/build/doctor pass, live discovery15 sessions/unavailableProfiles0;
fixture8795 has9 synthetic rows, native automation9902 returns pong. Merge-tree
check against current main reports conflicts only in CLAUDE.md/TODOS.md; source
files auto-merge, but combined integration is not tested or approved. No PR exists.
Existing worker preview remains open. No prompts/replies, merge, deployment,
profile/runtime/config changes or model calls. Pending integration review and
G2/user-confirmed reply testing; current beta has no Hermes support.

2026-11-04 user approves Usage reset toggle beta.1.0.27 uploaded/promoted;
beta channel verified (49,865 bytes), public remains1.0.23.107 tests/build/doctor
passed for implementation; beta/prototype builds pass. Production bridge restarted
after verified listener/supervisor ownership; new supervisor86600 recorded in
.local/custom.pid. Local/stableHTTPS health pass; stableHTTPS usage supplies exact
reset timestamps and computer labels for Codex weekly, Claude session/weekly and
Cursor monthly. Physical phone/G2 timezone and toggle confirmation pending.
Simulator remains OPEN. No provider prompts or public publication.

2026-11-04 user requests Usage reset selector: computer local reset time,
phone local reset time, and "absolute" meaning remaining duration (2d5h12m).
Bridge now retains provider resetsAt epoch milliseconds and computes
computerResetDescription in its own OS time zone (America/Whitehorse observed).
Codex proxy fallback also retains reset instant; output remains allowlisted.
Read-only Orca usage check: Codex1, Claude2, Cursor1 timestamp-bearing windows.
Usage adds native top Reset selector; Click cycles Computer/Phone/Absolute,
persists usage-reset-mode, and updates three text containers without rebuilding
or re-fetching provider usage. Phone mode uses the WebView Intl local time zone;
Absolute subtracts current time from the exact reset instant, rounded up to a
minute/clamped0m. It refreshes every minute while the page is not being scrolled;
scroll pauses refresh to preserve native position. Double-click returns home.
Missing timestamps show Reset time unavailable in Phone/Absolute rather than
parsing ambiguous weekday labels. Original labels remain computer fallback.
107 tests/build/doctor pass. Synthetic native simulator verified all three modes,
calendar-day difference (Hong Kong computer fixture vs Whitehorse simulator phone),
remaining duration and unclipped top selector. Physical phone/G2 zone check pending.
Preview LEFT OPEN on Absolute; fixture8791 in
term_ef24fead-13e6-4db5-8c38-7e7ed00b332e, simulator9900 in
term_34a87732-acb9-4933-9f39-8885dd5949e1. Previous preview tabs were closed per
user request; these two named tabs are for this new feature's review.
No production bridge restart or beta upload; beta1.0.26 unchanged. Next release
requires both beta app update and bridge restart after user approval.

2026-11-04 user requests unused-tab cleanup in this workspace. Closed completed
G2 Menu Swipe Preview (term_ca89245d-e79b-4863-89c1-a65ddb9e8f8e) and isolated
fixture/Vite tab (term_fb9c320c-6a93-402e-b6bb-748a21072f5e). Orca confirms both
PTYs killed; two Codex agent sessions retained. No embedded browser tabs existed.
Production bridge health remains ok. Preview is now CLOSED at user's request;
recreate named Orca-managed preview processes when needed for the next change.

2026-11-04 user explicitly approves swipe-only paging beta after observing old
Previous/Next rows on installed1.0.25. Beta1.0.26 uploaded/promoted and channel
verified (49,179 bytes); public remains1.0.23.101 tests/build/doctor passed for
implementation; beta and restored prototype builds pass. StableHTTPS health ok.
App-only update; no bridge restart required. Simulator remains OPEN for review.
G2 paging confirmation pending; user must install1.0.26 in the Even app.

2026-11-04 user confirms workspace filter beta1.0.25 works on G2, then requests
removal of Previous/Next rows from main sessions and workspace checkbox picker.
Both now page on a swipe beyond the last/first row; next page selects first row,
previous selects last. Outer ends clamp without wrapping. Filter/Done/All rows
remain available on each page; capacity is seven sessions/checks plus two controls.
Page changes wait for old native cursor writes, suppress spinner writes and
repeated gestures/clicks during fetch, and cannot reopen a screen after system exit.
Checkbox selection/persistence remains unchanged; Agent filter's separate native
list is outside this change.101 tests/build/doctor pass. Native simulator verified
sessions00-06 ->07-13 and reverse selecting06; workspace picker07-13 without
navigation rows. Synthetic fixture has15 sessions/workspaces; no live input.
Preview LEFT OPEN on root workspace, simulator9900 in
term_ca89245d-e79b-4863-89c1-a65ddb9e8f8e; fixture8791 reused in
term_fb9c320c-6a93-402e-b6bb-748a21072f5e. Await preview approval before beta;
production bridge/beta1.0.25 unchanged. Prior workspace-filter G2 todo closed.

2026-11-04 user approves workspace-filter beta and requests local/origin branch
cleanup after PR completion. PR https://github.com/eugene8080/orca-glass/pull/1
merged into windows-android-codex as653b005 (merge preserves feature commits).
Beta1.0.25 uploaded/promoted and channel verified (49,081 bytes); public remains
1.0.23.97 tests/build/doctor passed for feature; beta/prototype builds pass.
Production scheduled bridge restarted after verifying listener/supervisor; new
supervisor55188 recorded in .local/custom.pid. Local/stableHTTPS health pass;
14 live sessions all include workspaceId/workspaceName metadata. G2 test pending.
Verified feature HEAD fully merged and worktree clean. Saved synthetic reviewed
captures under main .local/workspace-filter-reviewed-preview. Closed two feature
preview tabs plus verified empty default pwsh. Unlinked dependency junction without
following it; Orca removed feature worktree and local branch, origin branch deleted.
Verified feature path/local/origin branch absent and main dependencies intact.
No live provider input or public-channel change. User screenshot remains untouched.

2026-11-04 workspace-filter feature is isolated in Orca child worktree
%USERPROFILE%/orca/workspaces/orca-glass/workspace-filter on feature/workspace-filter,
based on windows-android-codex984ddbd. User requests a second session-list row
Filter by Workspace, multi-selection [x]/[ ], and right labels [workspace/Agent].
Implemented native text picker with Done/All workspaces and five workspace rows
per page. Toggles retain cursor position, persist exact Orca IDs, combine with
agent filter, and keep unavailable selections visible for clearing. All mode is
separate from explicit selection; explicit empty selection shows None. Child
worktrees remain distinct in picker; session labels use compact project names.
Thread API adds workspaceId/workspaceName/workspaceLabel. Metadata right column
widened to248px atx328; session titles use measured native width to prevent wraps.
Session paging reserves both filter rows (six first-page/five later sessions).
97 tests/build/doctor pass. Read-only live discovery identifies all14 sessions
across5 workspaces. Synthetic native preview verifies row placement, two checked
workspaces, unchanged toggle cursor and filtered rows with porttracker/Claude and
orca-glass/Codex labels. No live provider input, production restart or beta upload.
Beta1.0.24 remains live; feature branch not merged. Preview approval/G2 test pending.
Old approved-preview simulator closed; new preview LEFT OPEN in this worktree:
fixture8793 term_738e43fc-73ef-4113-85d5-2948b8812a54;
simulator9900 term_2f02b678-1002-4d32-bc22-74f64a7aeb5d.
app/node_modules is an ignored junction to the main worktree's installed deps.

2026-11-04 user confirms beta1.0.24 works on G2 after upload. Claude saved-chat /
blank-reader fix, concise progress and numbered-input feature group accepted;
move those items to Completed in TODOS.md. This is overall release confirmation,
not separate evidence for every native/voice edge case. Usage confirmation and
SDK popup/auto-follow requests remain open. Documentation only; no runtime change.

2026-11-04 user approves upload of the Claude reader/progress/numbered-input
preview. Beta1.0.24 uploaded/promoted; channel verified (48,244 bytes), public
channel remains1.0.23.91 tests/build/doctor passed for implementation; beta package
build and restored prototype build pass. Verified production listener/supervisor
before restarting scheduled bridge; new supervisor52988, .local/custom.pid updated.
Local/stableHTTPS health pass;13 connected sessions. Read-only Campaign session
history returns claude-transcript,442 messages/280956 characters. No live Claude
prompts/choices submitted. Native simulator stays OPEN; G2 verification pending.

2026-11-04 user requests short Claude thinking/progress and numbered prompt
controls with voice remaining default. Existing Claude session reading plus
user-initiated G2 selection/voice are authorized; no autonomous Claude prompts,
launches or live choice submissions for testing. readThread now returns a brief
public terminal activity summary (tool category or harness status word), never
tool arguments/results or transcript thinking. Saved chat stays visible; blank
live frames retain prior reply. Only Claude Working readers append one progress
line; native swipe still freezes body writes.
Claude AskUserQuestion parser supports wrapped descriptions, divider before the
final Chat about this option and native Enter-to-select footer. Full question +
options fingerprint invalidates stale choices, ignoring cursor movement. Reader
Click opens choices only while a current prompt exists; pick then Click confirms,
double cancels. Hold remains voice; reviewed spoken digits/one-nine/option N go
through captured menu ID and server revalidation, never free-text fallback. To
write a custom response, select Type something first, then use normal voice.
91 tests/build/doctor pass. Native simulator verified retained reply + Reading
files, five choices, full selected description, and native/voice option2 sends
only to synthetic fixture. Live screenshot's Campaign prompt had cleared at
read-only check (no live choice sent). User says Even Terminal chat presentation
is better; structural saved chat remains preferred, SDK auto-follow gap persists.
Simulator LEFT OPEN for review; production bridge and beta1.0.23 unchanged.
Preview approval required before next beta; G2 checks pending.

2026-11-03 Claude blank-reader diagnosis: user-directed read-only inspection of
LGT archive Retrieval in porttracker found terminal buffer occupied by filtered
tools and current Claude reply marker U+25CF unsupported by the old parser.
Exact Orca pane/incarnation/provider-session binding identifies saved Claude
JSONL; adapter now reads main user/assistant text blocks, excludes tools,
reasoning, sidechains and metadata, validates session/workspace/storage identity.
Current shell cwd may change after the transcript's initial workspace record.
App opens/polls verified claude-transcript alongside codex-transcript. Read-only
check returned654 messages/378501 characters; no private content committed.
83 synthetic tests/build/doctor pass; native simulator shows synthetic saved
reply while Working. Simulator LEFT OPEN. No Claude prompts/launches, production
bridge restart or beta upload; installed1.0.23 unchanged, preview approval pending.

2026-11-03 user approves usage preview and requests beta upload.1.0.23 uploaded/
promoted; channel verified (47,519 bytes).79 tests/build/doctor passed before
release. Production bridge restarted after verifying listener/parent process;
old .local/custom.pid was stale, corrected to newly verified supervisor PID.
Local and stableHTTPS usage endpoints return ok for Codex, Claude and Cursor;
observed Codex weekly64%, Claude5h4%/weekly2%, Cursor monthly~2.02%. Only usage
metadata read; no model prompts, Claude launches or provider browser interaction.
Ordinary prototype dist restored; simulator/Usage Preview kept OPEN. G2 usage
rendering remains pending user confirmation. No public publication.

2026-11-03 user supplies regenerated three-page policy PDF. Read/render confirms
blank optional rows remove specific sharing/categories, but AI unchecked yields
literal AI Used No (not no AI collection). Fixed retention/server/uninstall claims,
phone/address and reverse-engineering prohibition persist. Custom approved PDF
remains recommended; no new portal action or submission. Details store/listing.md.

2026-11-03 user requests Cursor/Claude usage from existing Orca sessions. Orca
account list reports Claude session3%/weekly2%, Cursor monthly~2.02%, Codex weekly
~64%. Bridge usage previously returned only Codex. New collectUsage retains all
three provider windows, strips account/auth metadata and raw errors, preserves
Claude/Cursor even if Codex proxy fallback fails. UI adds Monthly label and one-
decimal percentage display, provider display names.79 tests/build pass. Native
simulator verified all three using a sanitized real Orca usage snapshot injected
into isolated fixture; no agent prompts, Claude launch or authenticated provider
browser access. Production bridge NOT restarted; installed beta remains1.0.22.
Next1.0.23 after user simulator approval. Simulator left OPEN on Usage.
User also requests close unused pwsh tabs in this workspace: closed unconnected
Dev Server5173 (term_771aa5b7-f4dd-48de-82d2-a1644eca22ae) and Store Preview8792
(term_8e847b51-490a-482e-8dc1-02b3a280ac87); neither had active TCP clients.
Empty shell already exited. Both agent panes retained; simulator
term_70868121-7d70-44ee-9021-ae43e2bc4468 and Usage Preview8791
term_fb9c320c-6a93-402e-b6bb-748a21072f5e remain healthy. Keep simulator open.

2026-11-03 user requests store/icon cleanup: retained only selected
orca-glass-icon.png and matching orca-glass-icon.xcf, hashes unchanged. Removed
unused studies/previews/README; gallery now enlarges native PNG directly. Earlier
history below refers to removed studies retained in Git history. Third-party form
guidance: omit inactive prototype ntfy/Cloudflare; identify Tailscale and user-
configured LLM accounts as dependencies without claiming developer data sharing.
No portal regeneration or submission during this cleanup.

2026-11-03 user approves corrected PDF and requests review submission. Refreshed
portal still opens the exact original generated-PDF URL, not corrected local PDF.
Current beta1.0.22 manifest/build script still hard-code the private PC origin;
cannot serve arbitrary users' own bridges. No Submit for review clicked: approved
document replacement and public connection/setup remain concrete blockers. User
approval of corrected PDF recorded; no need to request that approval again.

2026-11-03 privacy generator completed and auto-attached PDF (no separate save),
all checklist items complete. Download/read shows misleading developer collection/
retention/sharing, reverse-engineering prohibition, and embedded phone/address.
CDN document retrieved without auth; no raw personal details/URL committed. User
corrects scope: own PC/Tailscale/LLM accounts, no Quiet Signal app-data collection
or sharing. Prepared store/Orca-Glass-Privacy-and-Terms.pdf plus Markdown/source
renderer: two pages visually checked, text/PII exclusions verified, MIT retained.
Portal replacement pending: inspected Edit offers fixed generator only; custom
upload not found. Existing generated attachment remains; do not submit it. No
review/publication/support message. User review PDF available via store/gallery.html.

2026-11-03 physical G2 confirmation: user confirms full-width session text and
marks remaining native-menu/moving-dot/selected-row slash checks done. Includes
retained OS controls and the already-confirmed Refresh/New Session/Usage actions.
TODOS.md moves reader-width and remaining G2 checklist into Completed. No related
hardware checks remain pending. Documentation only; no code/runtime/beta change.

2026-11-03 user approves full-width simulator preview and requests beta upload.
Beta1.0.22 uploaded/promoted; channel verified (47,461 bytes).76 tests/build/doctor
passed for width change; ordinary prototype dist restored after packaging. Existing
scheduled bridge supervisor identity verified and restarted to load formatter.
Local/tailnet HTTPS health ok; five live agent sessions; selected terminal-buffer
history now includes134-character source lines (no fixed50-character wrapping).
No transcript content printed for verification. Simulator remains OPEN on isolated
long-text preview; G2 width check pending. No public store submission/publication.

2026-11-03 reader-width preview: removed bridge's fixed50-character wrapping;
native proportional-font renderer now wraps original paragraphs to container width.
Explicit paragraph/code/source-terminal line breaks and / > role prefixes retained.
Reader body widened from544px at x16 to560px at x8, paddingLength0; six-row height,
frame/divider and three-row voice area unchanged.76 tests/build pass; official
native simulator long synthetic conversation reaches right edge without clipping.
No production bridge restart or beta upload: preview approval pending. Live bridge
retains cached old formatter until an approved restart. Next release1.0.22.
Simulator LEFT OPEN on long sample reader, automation9899; fixture8791 in Orca
terminal term_0867f568-c985-4b46-81a8-8aa32900bb98, simulator in
term_70868121-7d70-44ee-9021-ae43e2bc4468. Fixture sample saved in ignored
.local/reader-width-fixture.json. Store preview8792 retained separately.

2026-11-03 user enters phone/address themselves and asks to complete privacy
wizard. Portal now shows Quiet Signal and Personal Information complete. Selected
microphone/local network only; data collection AI checked, location unchecked;
entered voice audio/transcripts/agent-session data with local transcription and
confirmed-reply purposes. Next click blocked by Chrome extension UI. No final
privacy save/review/publication. Await user closing extension panel to continue;
do not bypass browser block or copy phone/address into repo. Source checks:
app manifest, bridge/whisper.mjs, bridge/server.mjs and app/src/pairing.ts.

2026-11-03 phone-publicity check: official Developer Terms3.1 allow display of
developer contact details but do not specify telephone. OcuClaw web catalogue
listing shows name, no contact section; mobile visibility not verified. Cannot
confirm phone stays private. Findings/sources in store/listing.md. No phone
entered or support message sent; contact wizard still unsaved.

2026-11-03 user chooses Quiet Signal and creates quietsignal.apps@gmail.com
for public support. Entered both in portal contact wizard, leaving phone/address
blank. Next returns Contact telephone is required; form NOT saved. Phone public
visibility and address requiredness remain unknown. No placeholder/personal
phone entered. Await chosen support number or clarification from Even; no publish.

2026-11-03 listing checklist: description was incomplete because Category was
unset. Saved AI category through portal; App description now complete. Privacy
wizard starts with contact information; Developer name required, email explicitly
public, phone/address fields present but requiredness unverified. No contact data
saved. User concerned about spam: prefer handle/dedicated support address; await
chosen public contact, leave personal phone/address blank. Privacy/terms remain
unfinished; no review/publication.

2026-11-03 user approves earlier store/icon/orca-glass-icon-preview.png,
explicitly correcting the v2 selection. Matching native24x24 orca-glass-icon.png
saved through Even Hub CLI update (success); refreshed portal visibly shows
the selected icon and App icon checklist complete. No build/promotion/review/
publication. Gallery updated to selected earlier design; v2 retained as study.

2026-11-03 user replaces icon starting point with store/icon/orca-glass-no-glasses.xcf.
Source26x24 retained unchanged. GIMP produces cleaned26x24 source with hidden
reference and no-glasses24x24 v2 adaptation; dimensions/colour/alpha/2x2-block
checks pass. Both revised XCFs opened in existing GIMP Icon Preview terminal.
store/gallery.html now shows revised versions. Visual approval pending; no
portal icon upload, beta change or public submission.

2026-11-03 user selects bottom-left orca-with-glasses design and requests GIMP
editing. GIMP3.2.6 Python-Fu produces layered731x731 cleaned master (hidden
original crop retained) and simplified24x24 candidate with2x2 blocks. PNG
dimensions/colour/alpha/block checks pass. Files in store/icon; preview added
to store/gallery.html. GIMP remains open in repo Orca terminal GIMP Icon Preview.
Candidate awaits user review; portal icon unchanged. No beta/public upload.

2026-11-03 Even Hub profile/screenshots prepared at user request. Name/tagline/
description saved; five native576x288 screenshots and stock Office cover saved
in portal. Session list has fictional Cursor/Pi/Claude/Codex/OpenCode; reader/
voice samples remain Codex. Sixth contextual-menu screenshot is supplemental/local.
User explicitly requires preview BEFORE Publish; no submission/publication or
beta change. Original2ero20ne attribution now in description/README; build emits
unchanged MIT LICENSE.txt plus ATTRIBUTION.txt, build and byte comparison pass.
Legal assets need a later version upload. Public blockers: one-PC-pinned origin,
blank developer/privacy fields, name consistency, existing hardware checks.
See store/listing.md and store/gallery.html. Isolated preview8792 and simulator9899
remain open in Orca pwsh terminals; no real agent/microphone interaction.

2026-11-03 user requests TODO follow-ups to monitor both filed SDK requests.
Added two unchecked entries to TODOS.md with GitHub44/45 and corresponding Discord
thread links, expected capabilities and awaiting-maintainer-response status.
This is task tracking only; no scheduled watcher/automation was requested or created.
Documentation only; no application/beta change.

2026-11-03 user authorizes external SDK request filing. Dedicated Eugene Chrome:
GitHub everything-evenhub issues44 (native popup) and45 (scroll-to-bottom) created;
separate even-hub-help Discord forum posts created and linked. User clarifies popup
PRIMARY use case is hold-to-talk with MORE visible input rows and NO session text
movement/reset when input window closes. Issue44 body edited accordingly and explicit
Discord-thread clarification posted; published content verified. All links in
 docs/sdk-feature-requests.md. This replaces prior no-submission status for these
requests only; no broader permission to send messages inferred. Await SDK response.
No application/runtime/beta changes.

2026-11-03 user narrows SDK priorities to native near-field framed popups and
native scroll-to-bottom/auto-follow of newest LLM text. Read-only Discord browser
search finds even-hub-help is a forum with existing SDK feature-request posts;
authentication thread cross-links official GitHub issue25 for tracking. Related
Oct31 SDK scroll/selection discussion found, no exact popup/auto-follow duplicate
identified in bounded inspected results. Submission guidance and links recorded in
 docs/sdk-feature-requests.md. No Discord message or GitHub issue submitted.

2026-11-03 user marks Compact native-text session menu trial done and asks TODO
cleanup. TODOS.md rewritten as current open work, optional verification/limitations,
confirmed completions and deferred scope. Full previous log preserved in
 docs/todo-history.md with explicit historical/superseded warning; compact trial
row closed there too. Remaining active items: latest1.0.21 G2 checks, identify bold
bar, final-only response filtering. Reboot and long-idle checks are optional
verification gaps, not current failures. No code/runtime/beta changes or tests.

2026-11-03 user explicitly confirms "Phone Failed to fetch follow-up" resolved.
TODOS.md row closed as Resolved; user confirmed. Exact earlier transient cause
remains unproven. Documentation only; no runtime/code/beta change.

2026-11-03 user explicitly marks "Menu compatibility diagnosis and smaller
markers" done. Corresponding TODOS.md history row closed. This confirmation is
scoped to that task; unrelated G2 checks and scrollbar request remain unchanged.
Documentation only, no beta/code change.

2026-11-03 user explicitly requests beta upload.1.0.21 uploaded/promoted and
channel verified (46,512 bytes): contextual Refresh/New Session/Usage, denser list,
selected-marker wrap fix.75 tests/build passed before release; ordinary prototype
dist restored. Simulator remains OPEN for review; G2 verification pending.
User asks for prior Even SDK feature requests for Discord; see
 docs/sdk-feature-requests.md. No message/ticket sent by agent.

2026-11-03 user requests move Refresh sessions/New Session/Usage to contextual
menu. Implemented session-list-only first-level actions1001/1002/1003; Filter by
Agent stays first list row. Native reader contextual menu remains OS-only. List
capacity now7 terminals first page/6 later (navigation rows fit nine native rows).
Marker-wrap preview fix retained.75 tests/build pass; native simulator verified
Refresh, New Session workspace picker (no launch), Usage demo and popup labels.
Leave popup OPEN for user approval in existing simulator terminal
term_f3709459-44be-4b71-b9a5-9ac192a45f0d. No beta uploaded: current beta1.0.20,
next release1.0.21 only after approval. Preview still shows1.0.20 manifest define.
Simulator omits OS Display off/Brightness/Close; hardware must verify those remain.

2026-11-03 user screenshot shows trailing idle slash displaced below row when
working session selected. Reproduced native marker-column wrap: arrow+separator+
three dot cells exceed narrow gutter. Unreleased preview fix removes separator,
uses32px gutter (title starts unchanged), at most four characters/selected busy
row.74 tests/build pass; simulator selected Fix flaky across all three dot frames:
changes confined to marker pixels, following idle row crop identical. Left simulator
OPEN with working row selected for review. Label still1.0.20, beta1.0.20 unchanged;
this fix is NOT uploaded. Bump next release to1.0.21 only after user preview approval.
Preview terminal term_f3709459-44be-4b71-b9a5-9ac192a45f0d remains running.

2026-11-03 user approves simulator: "looks good all aligned". Beta1.0.20
uploaded/promoted and channel verified (46,434 bytes),74 tests/build previously
passed. Native dot/title alignment G2 check pending. Simulator intentionally left
open in demo per review policy; ordinary prototype dist restored. Reader/bar
unchanged, scrollbar location question remains unanswered. No new1.0.21 work.

2026-11-03 unreleased1.0.20 aligns all session-list titles to the idle-session
start: adds one space to working titles, removes two from action-title padding.
Marker gutter stays separate; no activity-driven body rewrites remain.74 tests
and build pass; native simulator title/right-label crop identical across dot
frames. Version1.0.20 visible in demo; Vite restarted to refresh manifest define.
Preview left OPEN for user approval in Orca terminal
term_f3709459-44be-4b71-b9a5-9ac192a45f0d, dev server
term_771aa5b7-f4dd-48de-82d2-a1644eca22ae. Beta stays1.0.19; no1.0.20 upload.
Refresh sessions retained per user: activity polls3s, dot500ms, full roster on
Refresh/home. User asks remove bold vertical bar when opening active session;
likely native right-edge reader scrollbar, but location confirmation pending.
Installed SDK0.0.16 TextContainerProperty has no scrollbar visibility control.
Do not break native scrolling or claim the bar removed. Reader unchanged.

2026-11-03 beta1.0.19 replaces session-list raster markers with native text
in six containers. Working marker is one middle-height dot in three positions
('·  ', ' · ', '  ·'),500ms frames. Marker shares cursor gutter and serial/coalesced
updates; session titles/right labels never change on animation frames. Activity
poll updates title spacing only on busy transitions; Click waits for pending
spacing/cursor writes. All session names moved two spaces (~12px) left; working
session alone omits one additional space. Action titles retain their column.
Usage uses native smaller lozenge ◊ in marker gutter; ⋄ was missing in simulator
font and was rejected. Usage title aligns with other actions. Reader/voice unchanged.
74 tests/build/doctor pass. Native simulator frame diff confined to marker gutter,
label crop identical during swipe; navigation opens correct reader.1.0.19 beta
uploaded/promoted and channel verified (46,534 bytes);1.0.18 superseded by final
spacing/diamond/navigation guard changes. G2 animation/spacing check pending.
Simulator restored to unpaired localhost5173/?code= preview in Orca pwsh terminal
term_efcd8848-4201-42ff-9d4c-79257493a567. Ordinary prototype dist restored.

2026-11-03 native expanding middle-dot session-list trial is uncommitted1.0.18
source only, not beta.73 tests/build/doctor pass but simulator screenshot diff
shows working-session title movement during text replacement; do not ship this.
User says animation too wide, asks exact one-pixel outward steps. Public native
text cannot control intra-glyph pixel positions. Asked tighter approximate native
text versus exact-pixel drawn dots; answer pending. Preserve1.0.17 beta and all
hardware-confirmed alignment/gap behavior. Reader animation unchanged. Simulator
currently temporary demo in Orca terminal term_32039336-fb99-43b8-bbf1-8dd00e790806;
restore unpaired localhost5173/?code= preview when trial work finishes.

2026-11-03 user confirms no blank row between Orca-glass version title and
Filter by Agent on G2. Header gap check closed in TODOS.md. Count/filter right
alignment and shell exclusion also confirmed. Session-list spinner remains
unresolved: G2 accepts aligned native text/static fallback but rejects image
profile. No further layout confirmation pending; exact image rejection cause
still needs investigation. Documentation only; no new beta.

2026-11-03 user confirms selected filter ([All sessions]/agent) is right-aligned
on the Filter by Agent row on G2. Both count/filter alignment checks closed in
TODOS.md. Header-to-first-row gap remains unconfirmed; spinner unresolved.
Documentation only; no new beta. Next one-at-a-time check: title gap removal.

2026-11-03 user confirms connected-terminal count is right-aligned on G2 after
1.0.17 aligned native text/static fallback. Count alignment hardware check closed.
Selected-filter alignment and header gap remain unconfirmed; spinner unresolved.
Documentation only; no new beta. Next one-at-a-time check: selected filter alignment.

2026-11-03 G2 follow-up: user reports Menu layout Aligned native text (Static
markers) after1.0.17. This proves six-text aligned fallback accepted and full
marker-image profile rejected; shorter strips alone did not resolve rejection.
Spinner remains unresolved, and exact image/container constraint is unknown.
Count/filter visual alignment and header gap remain hardware-unconfirmed. Next
one-at-a-time check: connected-terminal count right alignment. No code/beta change.

2026-11-03 user confirms phone Menu Layout: Compact compatibility. This profile
intentionally disables marker images/animation and uses inline count/filter labels,
explaining reported symptoms without proving why G2 rejects the aligned profile.
Beta1.0.17 uploaded/promoted; channel verified (46,786 bytes). It tries short session-only84/28px image strips instead of144/116px strips;
image rejection now tries six aligned native text containers with static markers
before the proven three-text compact recovery. Persistent phone mode distinguishes
all three.73 tests/build/doctor pass. Native simulator spinner frames differ only
inside marker gutter; label crop is identical across swipe. Physical G2 acceptance
and right alignment remain pending. Header gap removal and shell exclusion included;
shell exclusion already hardware-confirmed. Reader/voice unchanged. Simulator restored
to unpaired localhost5173 preview in named Orca pwsh tab
term_e2a166c1-fe0a-4eb2-911a-59ec15288e82 after synthetic demo checks.

2026-11-03 user confirms1.0.16 runs on G2 again after phone Chrome healthz showed
ok:true. Earlier Failed to fetch report recovered; exact transient cause unknown.
Two old simulator instances stopped (standalone scheduled task and old cmd tab).
New named pwsh Orca terminals in this worktree: Dev Server
term_12e62966-65a9-47c3-bf80-00b73998961f (Vite5173 HTTP200), G2 Simulator
term_93ef9e42-e649-4968-85cf-b95d10f323c5 (desktop session1, automation9899 pong).
One simulator process remains; scheduled simulator task stopped. Preview uses
localhost5173 and currently needs its local pairing code; no demo substitution.
User explicitly requests repo terminal policy above. No beta upload; list spinner
still awaits phone layout-mode diagnosis.1.0.17 gap/shell source remains unreleased.

2026-11-03 user confirms current Filter row/contextual removal, native footer,
terminal UI chrome removal and voice send/cancel/chat retention. Count/provider
alignment meaning clarified, not newly verified. List spinner still failing.
Re-asked exact persistent phone Menu layout label; answer required to distinguish
disabled fallback from aligned renderer. Do not infer mode from missing transient
Status text. No spinner code change or new beta yet.

Unreleased1.0.17 source removes title-to-first-row gap (menu begins y28) and
excludes non-agent shell panes using agentIdentity or exact-pane agentType, no
provider allowlist. Actual cmd pane has neither field; four agent sessions
remain (Codex, Codex, Claude, Pi). Bridge restarted; frontend gap verified in
native simulator.72 tests/build pass. Hold beta upload pending spinner diagnosis.

2026-11-03 session-list Braille still not spinning per user. Asked phone Menu
layout label and exact marker (blank/slash/asterisk/static Braille); response
pending. Local exact-pane bridge reports orca-glass beta busy, so upstream state
is currently correct; rendering/mode not established. No new code/beta yet.
User asks remaining TODO confirmations: added current hardware-check list above
historical rows. Only spinner diagnosis, filter placement/alignment, native footer,
chrome filtering and voice completion need current checks; do not re-test
superseded/cancelled historical designs.

2026-11-03 user explicitly confirms on G2: host shutdown/load failure and screen
rejection recovered; input can fill all three transcription rows; session-menu
text no longer shifts during up/down swipes. These checks are hardware-confirmed.
Do not infer new confirmation of spinner, filter-row placement, native hint font,
exact alignment or terminal-chrome removal from this report. Documentation only.

2026-11-03 user confirms1.0.15 on menu and both Android/G2 open; startup recovery
is hardware-confirmed. No compatibility Status message seen does not prove mode,
as transient status can be overwritten.1.0.16 adds persistent phone layout label.
Filter by Agent is now first session-list row, selected filter on its right;
Refresh second, then New/Usage/sessions. Contextual menu has OS controls only.
First page can show4 sessions; later pages3 to leave both navigation actions.

Voice review/provisional captions omit headings, giving all three81px rows to
transcription. Click still sends; double-click cancels. Timer/input hint converted
from raster to native text with measured right padding; status/draft font now
matches. Braille/static marker icons remain tiny images only. Menu polls session
activity every3s so spinners can start/stop after opening; image strips layer
above title gutter and contain all icons so idle markers aren't erased. Native
cursor remains independent, stale marker frames coalesced; exit clears timers.
71 tests/build pass. Native simulator shows all three draft rows, cancel retains
chat pixels; SDK voice check no rebuild/body writes, exactly one fake send.
Native timer13m32s and hint verified in demo. G2 retest pending for1.0.16.
Beta1.0.16 uploaded/promoted and channel verified (46,614 bytes).

2026-11-03 force-stop clears host-load error but phone still shows our rejected
screen update.1.0.15 starts with minimal two-text native bootstrap, then rebuilds
the requested layout. Startup result1 can recover by rebuilding bootstrap once.
If aligned menu rejected, rebuild three-text compact fallback with blank input
capture and inline count/filter/provider labels; latch that mode for rest of app
run and skip marker images. Fallback uses one text update per move and supports
navigation; aligned layout still available where accepted. Widened cursor16→24px
to remove another firmware-size risk. Phone heading shows actual package version.
68 tests/build pass; official simulator forced aligned rejection via isolated
fixture, native fallback/cursor/session-reader verified visually. Normal startup
also checked. No claim of hardware recovery until G2 retest. See docs/session-list.md.
Beta1.0.15 uploaded/promoted and channel verified (46,390 bytes).

2026-11-03 follow-up after1.0.14 instructions: phone screenshot says Failed to
load: Bad state: Host shutdown did not complete; user also reports Glasses
rejected the screen update. Installed version not reconfirmed. The screenshot
message is outside Orca Glass's own strings and indicates Even host load/lifecycle
failure, not evidence that page compatibility is fixed. Asked Android Force stop
Even Realities, reopen and report host error vs normal open vs G2 page rejection.
No new app/beta change. Related public host-exit/image issue18 is not proof this
exact shutdown failure has the same cause. Await recovery result before changes.

2026-11-03 G2 rejects1.0.13 startup with result1. Candidate1.0.14 reduces menu
from9 to8 containers, merges markers into title column, normalizes IDs1..8 and
layers0..7. Prior menu had zOrder9 with9 containers; this is a compatibility
suspect, not a hardware-proven root cause. Blank capture/cursor/native columns
and tiny Braille strips retained. Startup latch is set before the one-shot call
so rejected startup recovery uses rebuild rather than repeating create.
67 tests/build pass, including ID/layer coverage and rejected-start recovery;
simulator menu/reader open. Reader/voice layout unchanged. G2 retest pending.
Beta1.0.14 uploaded/promoted and channel verified (46,064 bytes).

2026-11-03 user confirms1.0.12 G2 speed fixed but text shifts on swipes.1.0.13
separates blank event capture, static native text columns and cursor-only update.
Header version/count and Refresh filter/provider tags use dedicated right columns
with measured space padding (native has no alignment flag). Idle / and Refresh *;
active Braille uses only two20px-wide marker strips, no label/screen rasterization,
500ms serial guarded animation. Native simulator static title/right columns pixel
identical after swipe. G2 stability/alignment/spinner/speed check pending.

User authorizes larger reserved input area: six native chat rows (162px at y32),
three input rows (81px at y202), retaining title. Review shows one instruction
and two transcription rows. No separate screen. Synthetic native review/cancel/
send has no rebuild/body write; chat pixels identical after cancel.66 tests/build/
doctor pass. Existing small border images grow to84px height within reserved area.

User asks to remove terminal UI chrome across harnesses. Shared trailing-region
filter removes Codex input placeholder/model/path/session/shortcut footer and
recognized Claude/generic composer hints; real messages quoting them retained.
Actual Codex screen pattern verified; Claude tests synthetic only. Unknown agent
conversation parsing remains unsupported; no final-response-only change. See
docs/session-list.md and docs/session-reader.md.
Beta1.0.13 uploaded/promoted and channel verified (46,081 bytes).
Actual Codex readThread tail no longer ends in input chrome; Exited(status)
background-helper tool notices also excluded. G2 validation pending.

2026-11-02 user authorizes Nick-style native-text menu trial.1.0.12 sessions
page uses one multiline TextContainerProperty with > selection cursor; four
terminals/page, up to9 compact lines. Swipe updates one text container, no images
or animation timer. Rapid swipes coalesce to latest selected row; navigation
waits for pending cursor writes before reusing BODY. Filter page remains native
list; reader/voice unchanged. Row titles truncate at48 UTF-8 bytes preserving
handle/provider suffix.63 tests/build pass; official simulator compact rows,
cursor movement, selected session and contextual filter verified. G2 speed
trial pending; this follows published pattern, not verified Books source.
Beta1.0.12 uploaded/promoted and channel verified (45,260 bytes).

2026-11-02 Books v3.2.1 investigation only: exact Books source not found among
Nick Ustinov's29 public repos; optional app/source link requested. His public
even-g2-notes documents native-text custom menus (one text upgrade per cursor
move) and measured per-host-call overhead. Our1.0.10 navigation called
paintSessionList without its previous-pixels cache, causing all four image tiles
to upload serially on each move; no coalescing, so swipes could backlog. Native
text custom layouts may provide density without that image queue; not proof of
Books implementation.1.0.11 native list remains unchanged. See
docs/books-rendering-investigation.md for pinned sources and timing caveats.

2026-11-02 user rejects1.0.10 custom session-list rendering as too slow and
requests native text.1.0.11 restores native header/ListContainerProperty,
removes all session-list images and animation timers. Version/count/filter/
providers inline; / idle, * active, ? unknown snapshots. Native selection/scroll,
15 terminals/page.62 tests/build pass; native simulator selects reader correctly.
Reader/voice unchanged; English-only and /images ignore retained. G2 check pending.
Beta1.0.11 uploaded/promoted and channel verified (44,992 bytes).

2026-11-02 beta1.0.10 session-list redesign: version from app manifest, right
aligned total connected count/filter/provider labels, * Refresh, / idle and
raster Braille for active rows. Session list alone uses four image tiles plus
app-owned highlight/page selection (four terminals/page); animations update
changed tiles without rebuild or selection reset. Reader retains native scrolling.
List activity now joins exact worktree/pane state rather than terminal titles.
62 tests/build/doctor pass; native simulator row selection→reader, contextual
filter and right-aligned [Codex] verified; screenshot diff confined to spinner.
User requests /images ignored and English-only fork: root/images ignored,
manifest/UI/demo/templates/server/STT fixed English, legacy language preference
migrated, old language controls removed. Japanese README marked historical.
Live bridge reports busy/idle/unknown and legacy lang=ja prompts return English.
Unknown activity renders ? rather than falsely claiming idle. G2 check pending.
Beta1.0.10 uploaded/promoted and channel verified (45,860 bytes).

2026-11-02 user cancels six-row voice overlay; retain existing1.0.9 layout.
No layout choice remains pending. User asks whether verbose tool/thinking text
is already filtered to main response. Inspection: visibleMessage excludes tool
records/internal analysis but explicitly retains assistant commentary alongside
final_answer, plus unphased assistant messages. Terminal fallback uses heuristic
role/tool markers and cannot reliably distinguish progress commentary from final
answers. Thus current reader is not final-response-only. No filter code changed
for this question; do not claim full main-response filtering already exists.

2026-11-02 user leaves menu unchanged and explicitly declines app-managed Click
page advance; Click stays no-op. Six-row voice overlay trial failed native checks:
enlarged foreground image tiles cover chat but clearing leaves black regions;
background tiles plus separate native text overlap unchanged chat. Brightness-only
updates did not dim in simulator; sending a one-character partial update replaced
the body and lost position. All experimental source changes reverted, ordinary
1.0.9 build restored, simulator restored to localhost8787 demo. No new beta.
Asked layout preference: retain current chat/small voice area or reserve six voice
rows upfront (leaving about1–2 native chat rows). Await that answer before changing
layout. Trial screenshots under .local/large-overlay-*, native-large-*, partial-*.

2026-11-02 voice-border trial1.0.9: user authorizes bordered input overlay
provided mounted chat never refreshes/resets behind it. Added two precreated
280x64 image border tiles in reserved footer; capture/review toggles pixels only,
never rebuilds or updates body. Border tiles behind voice text (tested: images
above text masked it).59 tests/build pass; isolated native simulator fake audio
review/cancel/send: no rebuild/body write, one complete fake send, chat text crop
pixel-identical. Scrollbar alone changes as it fades. Normal polling resumes after
successful send. Native chat still owns swipes; no optical-depth claim.
Sequential contextual menus cannot auto-open via public API; replacement needs
another Menu gesture and always includes system slots. No native scroll/End/
Page Down command exists; click remains no-op pending a supported alternative.
One worktree is sufficient because all changes touch shared reader controller.
Beta1.0.9 uploaded/promoted and channel verified (47,673 bytes); G2 trial pending.

2026-11-02 user confirms Filter by Agent works on G2 and includes Pi and
Cursor alongside Claude/Codex. Dynamic provider discovery/filter behavior is
hardware-confirmed. This does not verify near-field submenu depth or reading
conversation content for those providers. Documentation only.

2026-11-02 user confirms spacing issue fixed on G2: no more restartedor.
Terminal row-boundary spacing repair is hardware-confirmed. Documentation only.

2026-11-02 user confirms phone listing showed1.0.6 and has now updated to1.0.8.
Phone update-availability report resolved by user confirmation. This does not
explain the historical CLI tester-roster Invited status. No new build needed.

2026-11-02 user confirms menu label Filter by Agent on physical G2.
Label verification complete; this does not verify a near-field filter submenu.

2026-11-02 further beta1.0.8 G2 confirmation: Braille spinner is visible,
thinking/pondering labels animate, dots cycle . / .. / ..., and response timer
is present. This verifies rendering/animation and timer visibility; exact
five-second cadence and numerical timer accuracy were not explicitly checked.
Documentation only; no new build needed.

2026-11-02 user verifies beta1.0.8 on physical G2: session click does nothing,
frame and divider are present, slash appears before Waiting input, and
[Tap & hold to input] is visible. These four checks are hardware-confirmed.
Spinner/timing, provider duration, filter rename and voice flow are not newly
verified by this report. Documentation only; no new build needed.

2026-11-02 reader1.0.8 supersedes click controls: session click does nothing,
including numbered terminal choices; removed Resume/Earlier/Later/Back menu.
Voice review click-to-send remains. Idle slash is native text rather than an
image. Frame/divider now borderColor15 (SDK white), width2; previous level1
was too dim on G2. Menu/page renamed Filter by Agent.58 tests/build pass;
native simulator shows slash/bright frame/divider and click leaves identical
pixels. Beta1.0.8 uploaded/promoted and channel verified (47,455 bytes).
G2 check pending. See docs/session-reader.md.

2026-11-02 reader1.0.7: solid frame/divider, compact / user and > assistant
turns, tools/reasoning excluded. Bottom status has Gray8 Braille spinner (native
simulator font omits Braille), five-second word rotation and 500ms dots. Hint is
rasterized right-aligned; elapsed duration immediately precedes it, sourced only
from Codex's actual Working status line via activity.elapsedSeconds, never a UI
clock. Missing/unsupported duration stays hidden; cleared when not working.
62 tests/build/doctor pass; official native simulator screenshots show spinner,
word changes and stable13m32s fixture timer with unchanged chat pixels. Live
selected session activity returned working/1282 seconds. Bottom review/native
scroll preserved; no agent input or Claude tests. See docs/session-reader.md.
Beta1.0.7 uploaded/promoted and channel verified (47,887 bytes). Physical G2
validation remains pending. Filter submenu depth remains unresolved.

2026-11-02 G2 confirms beta1.0.6 Display off/View options/Brightness/Close all
present; simulator-only missing system rows is not a G2 regression. User asks
rename Filter Agents and native near-field filter submenu. Rename prepared in
source/tests;56 tests/build pass. Latest SDK0.0.16 has first-level actions only,
closes popup on selection, no submenu/open-menu/optical-depth API. Asked choice:
put agent choices directly in native Menu, or retain renamed normal-distance
filter page. No new beta uploaded while that design choice is pending.

2026-11-02 beta1.0.6: sessions-list contextual menu adds View options >;
session reader has system-only menu. Provider filter persists (All Sessions,
Claude, Codex plus providers in current local sessions); selected label has ✓.
Native OS owns Display off, Brightness and Close, including order/close wording;
SDK cannot set exact close toast. App manifest/portal display name now Orca Glass.
56 tests/build/doctor pass; simulator verified menu action/filter and removal
inside a reader. Simulator omits OS slots; G2 brightness/off/close/glyph checks
remain pending. No app-owned scrolling, fake display-off, or provider launch.

2026-11-02 latest user ruling: retain smooth native scrolling; reject app-owned
line scrolling; remove separate review screen and restore bottom-panel review.
Beta1.0.5 implements that rollback plus fixed status payload (no layout fields
in textContainerUpgrade) and initial activity fetch. Simulator visually verified
Working/Waiting/live reply; reader pixels identical through record/review/cancel/
send, no rebuild/body writes in native log.50 tests/build/doctor pass; beta1.0.5
uploaded/promoted. G2 retest pending. Draft swipes are not separately focused;
do not claim they are. This supersedes candidate/review rulings below.

2026-11-02 user rejected beta1.0.4 review rebuild/chat reset and reported
Status unavailable on G2. Candidate1.0.5 restores bottom-panel review and removes
the full-page fallback; initial activity is fetched before reader rendering.
Do not upload/promote another beta before simulator interaction checks. Automated
simulator launch was rejected (blocked by policy); user asked to run npm run
sim:check. scripts/simulator-fixture.mjs uses real SDK/rendering with fake
sessions/audio. Native chat movement during bottom-panel review remains
unverified; SDK cannot switch isEventCapture via textContainerUpgrade. See
docs/simulator-check.md. Prior1.0.4 no-rebuild exception below is revoked.

2026-11-02 beta1.0.4 supersedes prior no-rebuild review constraint: after hold
release, a dedicated review page owns scrolling through the full transcript,
click sends once/double cancels. Returning rebuilds the selected chat block;
native pixel scroll position cannot be restored. Saved-history source loss now
falls back to live screen, and rejected live uploads retry without marking text
displayed. 50 tests/build/doctor pass; beta1.0.4 channel verified. G2 retest pending.

2026-11-02 beta1.0.3/1.0.4: reader's reserved bottom voice area shows Working…,
Waiting for input, Needs attention or Status unavailable using exact-pane Orca
activity, not the mutable terminal title. Status polls while reader text is
paused; capture/review owns the panel, then status resumes without chat rebuild.
Cancel retains paused text. 47 tests/build/doctor pass; live endpoint verified
working and waiting; beta channel1.0.3 verified. Phone/G2 retest pending.

2026-11-02: user requested removal of the Codex-only existing-session filter.
List/read/history/reply now accept all connected non-orphaned local terminals,
including OpenCode child workers. This authorizes user-directed existing-session
access across providers; it does not authorize agent-run Claude tests or launches.
New-session creation and the separate native AI router remain Codex-only.
Saved Codex transcript identity checks remain; other providers use terminal text.

2026-11-01 live replies after Send: successful voice submission now restarts
reader polling in place, using the original saved-history/terminal source. No
page rebuild is needed to dismiss the voice area. Cancel leaves reading paused.
Scrolling pauses updates again. This supersedes the earlier requirement to choose
Resume latest output after every send. 36 tests/build pass; hardware retest pending.

2026-11-01 hardware confirmed foreground text is transparent and overlaps the
chat. Replaced overlapping layout with a reserved bottom quarter: voice area
x0/y216/576x72, reader x0/y40/576x168, 8px gap. Chat remains mounted through
record/review/dismiss. The bottom quarter stays reserved when empty; this is not
an opaque popup. 36 mocked tests/build pass; hardware layout retest pending.

2026-11-01 foreground-panel regression: Eugene reported hold did nothing.
Exact native cause is unconfirmed. Initialize the panel with a dimmed space
instead of an empty string, show/hide with textColor 4/0, and fall back to the
standard recording screen if a panel update rejects. Hold/release prioritization
now checks all event envelopes; phone Status reports hold and recording stages.
36 mocked tests/build pass. Hardware retest pending; fallback can reset reader
position. No ticket submitted and no provider inference or Claude tests.

2026-11-01 voice foreground panel: reader pages pre-create a blank 288x144
text container at zOrderIndex 2 above the persistent chat. Hold/captions/review
update only that container; Send/Cancel clears its text without rebuilding or
rewriting the reader. Polling remains paused until Resume latest output. Hardware
must confirm empty-container transparency, overlapping text appearance, and
scroll retention. No optical depth control is claimed. No ticket submitted.

2026-11-01 latest voice ruling: release finishes transcription and displays the
text with Click=send / Double=cancel. No automatic submission. Draft remains
cancellable on system exit and sends at most once. User explicitly said not to
submit any SDK ticket. Native Terminal visibly auto-scrolls from top to bottom,
but installed SDK 0.0.16/public reference exposes no command to reproduce that;
auto-scroll remains unimplemented. Keep the working native reader intact.

2026-11-01 hardware correction: Eugene received "Glasses could not load the
selected text" with the 2,000-byte reader. Restored the known-working 900-byte
budget, keeping intact blocks, end-aligned latest text, and no replacement on
scroll gestures. Larger update support on this device is unverified. This
supersedes the size in the entry below. Same URL/QR; hardware retest pending.

2026-11-01 latest reader revision supersedes bottom-first windows and automatic
section switching below. Eugene rejected five-line chunks. Reader now sends intact
blocks up to 2,000 UTF-8 bytes via empty-page + textContainerUpgrade when needed.
Blocks fill from the end so latest is not a short remainder. Scroll events only
pause polling; firmware owns movement. Earlier/Later controls switch full blocks.
Native Even Terminal host returns up to ten whole messages but its native mobile
renderer is not in the installed Windows package. Matching its full history span
is not achieved. Hardware retest pending; existing QR/runtime unchanged.

2026-11-01 approved UI: hold directly from chat starts voice regardless of old
recording-mode preference; release sends, double-click cancels. Single click opens
only Resume latest output / Earlier text / Later text / Back to conversation, or
actual numbered choices. Upward navigation temporarily shows the bottom six-row
window of the previous section first, then traverses its remaining windows. No
native scroll-position API is claimed. Native Even Terminal was also restarted
at Eugene's request through the existing pc-settings proxy launcher; see
docs/native-terminal.md for verified runtime facts.

2026-11-01 history update: bridge/conversation.mjs reads Orca's profile-state.db
read-only and uses the exact recorded pane/incarnation/Codex session association to
load saved user/assistant messages. No folder/newest-file guessing. This session
returned 163 saved messages versus a terminal screen. Missing associations fall
back to the terminal buffer. Text boundary events now load adjacent sections;
hardware smoothness at section transitions is pending. See docs/voice-input.md.

2026-11-01 current ruling (supersedes older runtime notes below): Eugene rejected
the separate native Even AI spoken-navigation router. Keep the custom visual UI.
Warm local Whisper with incremental previews and firmware overflow scrolling are
implemented; hardware verification remains pending. Hold release sends final text
once; tap mode retains review. See docs/voice-input.md.

Read TODOS.md and docs/native-terminal.md before continuing setup. The active
route is official Even Terminal over Tailscale, with Codex as default. Its
provider default does not prohibit a client from selecting another provider.
The user chose to develop the custom Orca bridge on 2026-10-31, with sentences as
primary input and exact choices only for explicit menus. Reuse upstream code.
Public Even Hub SDK exposes PCM, not native transcription; reuse the upstream
Whisper flow with Windows support. See docs/voice-input.md for verified scope.
The experimental fork uses a local Node bridge and an HTTPS Cloudflare Quick Tunnel;
that runtime was started for hardware testing on 2026-11-01. Local/HTTPS checks
passed; Eugene confirmed G2 display, tap/hold capture and correct local transcription.
See docs/windows-android.md and .local/custom.pid. Native Even AI echo was also
confirmed; its endpoint now runs in Codex-routing mode after explicit voice target
selection. See docs/native-ai-voice.md. Native Codex send awaits hardware verification.
Direct Even WebView-to-Orca mobile protocol transport is not implemented.
Do not claim phone or glasses verification from desktop tests or mock menus.

Use `npm test`, `npm --prefix app run build`, and `npm run doctor` for local checks.
Pairing tokens, local runtime state, and QR files stay untracked. Stage explicit
paths only. No public marketplace publication without a user request.
