# Orca Glass TODOs
Updated: 2026-12-18

Current beta: **1.0.429** (HUD Desk and HUD Desk+, bridge 1.0.425). Public: **1.0.300** (published on Even Hub 2026-12-15; GitHub release
v1.0.300).
Betas upload automatically after the tests and the build (release policy in CLAUDE.md, since 2026-11-10).
Closed and superseded items, with the reason each closed: [history](docs/todo-history.md).

## Open work

- [ ] **Coordinator handover, open items (2026-12-18 UTC).** Session ended for context size; facts in docs/worklog.md.
  1. HUD Desk+ (com.eugene8080.huddeskplus): PAYMENT MODEL = "pay while you support" (Eugene, 2026-12-18, after the
     removed-tester test showed a removed tester cannot open HUD Desk+ at all the next day; option 3 "keep what you have"
     is CANCELLED). Active membership ($5/mo or $50/yr on Buy Me a Coffee) = tester; when it ends, `npm run plus:testers`
     removes the tester and they fall back to the free HUD Desk. Eugene: edit the BMC membership description that still
     promises keeping what you have.
  2. Buy Me a Coffee: page live (buymeacoffee.com/quietsignal.apps, Stripe payouts connected 2026-12-18, Individual, HK;
     tier "HUD Desk+ Supporter" $5/mo $50/yr being created; welcome note asks for the Even account email). Page URL -> BMC_URL (app/src/support-links.ts), BMC API token in Windows Credential
     Manager for `npm run plus:testers` (dry run first). He forwards quietsignal mail to his personal Gmail himself.
  3. Feedback form: Eugene makes a Google Form in the quietsignal account; set FEEDBACK_FORM_URL and map the prefill
     parameters in docs/feedback.md to the form's entry ids.
  4. DONE 2026-12-18: 550d6515 merged (adapted, share-diff), then the 9 pt print scale (print-type, beta 1.0.425).
     Empty folders links-help, markets-store and share-analysis still on disk (locked); remove later.
  5. FMP affiliate (2026-12-18): FMP agreed commission, a user discount, a coupon code and a quarterly audit; KYC and
     a call pending, then the agreement, then FMP sends the affiliate link and coupon code. FMP asks for a credit: a small
     "Data powered by FMP" label on the glasses and the affiliate link on the phone's Get your key button (BUILT: glasses credit in beta 1.0.422). Eugene's reply sent 2026-12-18 (password via WhatsApp, call booked, credit agreed, asked whether
     coupon sales count across browsers, a soft ask for a small free-plan perk). CALL 2026-12-19 00:27 HKT (record: %OneDrive%\Documents Personal\HUD Desk exports\FMP\): flat 20% off
     every paid plan (e.g. 29 and 69 USD/mo); the coupon is ONLY inside the affiliate link, there is NO code to type at
     checkout, so users must open our link (copy into Chrome is fine); no cookie window. Free tier: they said 150 calls on
     the call, their email says 250/day: unconfirmed. No extra perk (Eugene dropped it). FMP follows up by email.
     App wording with the link (reward + ask): 'Get 20% off any FMP plan with HUD Desk's link. Signing up through it also
     supports HUD Desk, which is free and open source. (Affiliate link)' and 'Open it in your browser: the discount only
     applies through this link.' Same message on the site, video descriptions and socials. When the link arrives: set FMP_SIGNUP_URL,
     run npm run site:redirects, edit site/index.html's FMP link, release. Public Even Hub publishing waits for it.
     2026-12-18 10:02 PT Youhanna Salib (FMP): "The affiliate agreement will be sent shortly via DocuSign". Not
     received by 2026-12-19 (personal inbox and spam, work mailbox checked; quietsignal not checkable here). If still
     missing Monday 21 Dec afternoon PT: nudge Youhanna in the "Financial Modeling Prep - Affiliate Program Inquiry"
     thread (draft text given to Eugene 2026-12-19; he sends). Site placeholder for the link: site/index.html.
     Chesly: reply sent 2026-12-18 (complimentary plan to the supporters' address, discount code, event stream, testers
     offer, privacy wording check, company details). Chesly: Nino 2026-12-18: Starter free to June 2027 on the supporters' account, code HUDDESK (in the app since 1.0.423).
     Live check PASSED 2026-12-18 (throwaway Gmail via app password + Discord; fixes 1.0.426-1.0.429 confirmed).
     Revoke the test app password when done. FMP call: Sat 19 Dec 00:30 HKT (18 Dec 16:30 UTC).
  6. Phone checks 2026-12-18 (Eugene): CONFIRMED share (Markets), HUD names/initials, phone extra pinch and bottom bar,
     Markets cache second-open speed, Hey Jarvis mishearing (works well). WhatsApp images CHECKED: 3 A4 pages arrive in
     order with the caption on page 1; Beeper stacks them, WhatsApp shows 3 separate images (WhatsApp groups only 4+
     photos; not ours to change). Still open: Gmail table alignment, colour themes, money links.
  8. Reddit promise (2026-12-18): Eugene told the user who asked for Claude Code extension side-panel sessions that it
     ships in HUD Desk 1.0.430 and that he will reply in that thread when it is public. When the next public Even
     Hub release (1.0.430 or newer) is live, remind Eugene to reply there (update HUD Desk and the PC bridge).
  7. Open decisions he raised: Report a bug via GitHub copy vs form; the 'power level' public G2 easter egg may move to the
     private repo (not asked yet); optional history purge of old 'power level' changelog text (needs his go).

- [ ] **Glasses screen timeout wake sources (2026-12-16).** Consider opt-in wake for selected background events
  such as Coding approvals or new messages. Head-tilt wake via the IMU is also open.

### High priority

- [ ] **Replace the Hey Jarvis wake word before the public release (Eugene, 2026-12-18).** Why: the openWakeWord
  hey_jarvis weights are CC BY-NC-SA 4.0 (non-commercial; HUD Desk+ is paid) and JARVIS is a Marvel trademark for
  voice-assistant software. Name: **Krakora**, phrase "Okay Krakora" (Eugene, 2026-12-18: "Ok krakora is the best I
  think"; chosen over Huddy, Huckleberry, Hudson, Hudini for false-wake risk).
  Done on branch `eugene8080/krakora` (worker krakora, 2026-12-19, not yet merged or released): the name and phrase are
  ONE setting (`app/src/assistant-name.ts`, Settings → Voice; `{name}`/`{phrase}` in all nine dictionaries; the name
  ends with "…" where a slot is too narrow, the other words stay); Settings has an advanced custom-model slot (path,
  phrase, threshold); the bridge loads `bridge/models/krakora.onnx` or the custom file and never hey_jarvis; the
  `?` voice page is one section with Go to / Answers sub-labels and no Hey Even rows; trademark searches 2026-12-18:
  USPTO and EUIPO no KRAKORA or KRAKOA record, WIPO Global Brand Database no record containing "krakora" (its
  phonetic search did not load). Model `bridge/models/krakora.onnx` (205,409 bytes, MIT, our own weights) trained
  2026-12-19 with openWakeWord's tools on licence-clean data; at the shipped threshold 0.995: 3.4 false wakes/h on
  openWakeWord's held-out set, 0.33/h on 3.1 h of real meetings, 99.5% synthetic recall (hey_jarvis on the same audio:
  0.28/h, 0/h, 95.3%); "Hey Krakora" not added (+36 to 74% false wakes). Figures in
  [docs/wake-word.md](docs/wake-word.md#okay-krakora-model).
  Open: (1) Eugene runs `npm run wake:test` (20 takes through the G2 microphone, plus `--quiet 300`) and decides the
  threshold and whether "Hey Krakora" is worth adding (the comparison model's figures are in the same section);
  (2) the private HUD styles (smoked-twin, sodium-band, in the private repo) still draw 'JARVIS' and '[Hey Jarvis]'
  literals: switch them to `assistantLabel()` / the standby labels the app passes; (3) a native speaker's check of the
  new Settings strings (agent translations); (4) false wakes on varied audio are about ten times hey_jarvis's: round 2
  with FSD50K (43,379 CC0/CC BY clips) measured WORSE in both forms tried (2026-12-19, docs/wake-word.md "Round 2"), so
  round 1 stays; the next lever is more training runs or another negative mix, not shipped data; (5) the phrase is now
  **"Krakora"** (Eugene, 2026-12-19: "just Krakora works best"; "Okay/Hey Krakora" open Gemini on Android); the round-1
  model (renamed bridge/models/krakora.onnx) wakes on it with 97.0% clean / 90.2% noisy synthetic recall at 0.995;
  Eugene's `npm run wake:test` saying "Krakora" alone decides whether the threshold moves. His G2 run with "okay
  krakora": 19/20 (2026-12-19).
- [ ] **Website revamp (Eugene, 2026-12-19, later).** "our website was copied from ocuclaw's website when this was
  still a pet project ... The website needs a revamp so it doesn't look copied". Rebuild site/ from the phone app's own
  look (HUD Desk Classic theme, phone UI). The domain move was handled separately on 2026-12-19 UTC.
  GitHub Pages serves `https://huddesk.ai/` with HTTPS enforced and redirects old paths and referral
  queries, including both Markets sign-up links. The canonical-link changes are ready to merge and
  deploy. Eugene still needs to verify domain ownership in his GitHub account; see `docs/website.md`.
  Videos and store art must not borrow from the current site meanwhile.
  2026-12-19 UTC: rebuilt on branch `eugene8080/website-revamp` in Eugene's pick C (the app's colour themes, Tokyo
  Night default, theme switcher; no terminal look), with four click-to-play videos, With or without your PC, HUD Desk+,
  Questions, JSON-LD, robots.txt, sitemap.xml and llms.txt (`docs/website.md`). Open: coordinator merge, then the
  Pages deploy on push to main; partner links stay off until Eugene says (hidden placeholders in `site/index.html`);
  `store/HUD-Desk-Privacy-and-Terms.pdf` not re-rendered for the one-sentence 'This website' change.
- [ ] **App name "HUD Desk" (2026-12-18).** huddesk.com (Pleasant Products LLC, Denver) sells a "HUD Desk"
  subscription indexing US Department of Housing and Urban Development records for multifamily lenders. No (R) or TM
  seen on its pages (checked 2026-12-18). Dates checked 2026-12-18: huddesk.com registered 2026-12-15 05:37 UTC
  (Verisign RDAP); our public use as HUD Desk from 2026-11-27 (beta 1.0.90 "renamed HUD Desk" on Even Hub, repo renamed
  eugene8080/hud-desk the same day, commits 2192be5d and cac653f5); r/EvenRealities post about 2026-12-03. So we used
  the name publicly about 18 days before their domain existed; their own first use date is not known. Paid use (HUD
  Desk+ supporters) from 2026-12-18. Different market, same name for software. USPTO search
  2026-12-18 (tmsearch.uspto.gov): no HUD DESK or HUDDESK record; live HUD marks in class 9 include HUD (C & Z Tech
  Limited, NZ, serial 87922179), HUD (HUD Studio Limited, NZ, 79257459), HUD (Sangoma US Inc., 86576695 and 78752454),
  HUD (HUD Software Platforms Ltd, IL, 79388701, classes 9 and 42) and V-HUD (Everysight, head-mounted displays,
  97298070); a pending HUD application by the US Department of Housing and Urban Development (89001682, all classes).
  EUIPO eSearch 2026-12-18: no HUD DESK or HUDDESK record. Not legal advice; Eugene decides keep, file his own mark, or
  rename before the public Even Hub release.

- [ ] **Hey Jarvis Understanding and stock lookup (2026-12-15).** Check loose commands, numbered confirmation and
  spoken ticker lookup on the paired G2 after integration. The OpenRouter phone provider needs a user key for a live
  latency check. Details in [docs/voice-commands.md](docs/voice-commands.md).

- [x] **Opening animation not visible on the G2 (Eugene, 2026-12-15). CONFIRMED working on his G2 with beta 1.0.365 (2026-12-15).** Beta 1.0.346's Jarvis animation beside
  Starting HUD Desk shows in the simulator but not on his glasses. Worker boot-fix is finding the cause
  with startup timing evidence and making it visible (a short guaranteed display time).

- [ ] **Promo videos for public 1.0.300 (Eugene, 2026-12-15).** Tour (16:9) and Short (9:16) of HUD home and
  Markets, captured from tag v1.0.300 with Demo data; worker video-300g (Gemini). Then Eugene uploads to
  YouTube. Goal: traffic for the Finance entry and FMP sign-ups. Tour PUBLISHED 2026-12-15 with description:
  https://youtu.be/UrxNhBCVZ6w, posted on Reddit by Eugene. Short: NOT needed (Eugene, 2026-12-18).

- [ ] **Hey Even read-only pilot (2026-12-14).** After integration, check Custom Agent Save, summaries,
  a follow-up, revocation and switching back to Even Agent on the paired phone and G2. See docs/even-agent.md.

- [ ] **FMP affiliate link (Eugene, 2026-12-15).** Eugene joins FMP's affiliate programme and sends the link;
  then FMP_SIGNUP_URL (app/src/markets-fmp.ts) and the video descriptions use it, with an "affiliate link"
  disclosure.

- [ ] **G2 checks of recent betas (2026-12-15).** Head-motion wings and Calibrate: CONFIRMED by Eugene 2026-12-15.
  Still open: the iris Jarvis on all styles, Claude (workspace) in AI Chat, the Coding Board (1.0.364), and a
  Battery log day with the idle iris spin on, then a day with it off.

- [ ] **Finance entry status (2026-12-15).** 1.0.300 is public and entry 22 stays on v1.0.300,
  awaiting Even's campaign eligibility review; nothing to submit. Older notes on the entry follow.

- [ ] **HUD Desk enters Even's 'Daily Utility' contest in the Finance track, with its Markets module (Eugene,
  2026-12-10: "i want to win it"; then "switch to finance and drop HUD market entry").** SUBMITTED 2026-12-11 16:22 UTC by Eugene: build 1.0.273, Finance track, entry text in store/listing.md; the portal replaced the Routines entry (one entry: Finance, v1.0.273, In review). Open: Even's review, then he publishes 1.0.273 before 20 Dec 16:00 UTC. The separate HUD Markets app
  is NOT entered (can be created after the contest; `npm run markets:pack` and store/hud-markets.md stay). Why
  (rules at hub.evenrealities.com/challenge, read 2026-12-10): usage evidence (30%) is not limited to the nominated
  version: new installs 7-20 Dec, launches per user active in both weeks 7-13 and 14-20 Dec, average session,
  retention 7-13 -> 14-20 Dec (needs 10+ users in the base week; N/A is not scored as zero). HUD Desk has public users
  already; HUD Markets would have started at zero about 16 Dec. One cash award per creator across all tracks; no
  'duplicate works' to bypass the limits. Scoring: track fit 20 ('a clear task within the chosen track, supported by
  the app's actual behavior'), user value 30 (includes 'the substantive improvement for an updated app'), usability
  and reliability 20 ('working use on glasses'; a 3 'completes the task independently with a reproducible result'),
  usage 30. Finance: 'Identify the data source, timestamps and any delay'; no transaction execution; demos with
  demo or synthetic data. Deadline: the nominated version reviewed AND published before 21 Dec 00:00 GMT+8
  (= 20 Dec 16:00 UTC), no grace period.
  Entry route: HUD Desk is entered in Routines with 1.0.233 (In Review since 2026-12-08 16:15 UTC; still In Review
  2026-12-10 17:30 UTC). A replacement does not need a withdrawal: 'To nominate a new version, explicitly select Add
  to submission when submitting the update'; if it fails review or misses the deadline 'the previous valid entry
  version remains in place'. The rules do not say whether the track can change on a replacement (section 4: 'choose
  Add to submission, and select a track'). If the form keeps Routines, withdraw and re-enter in Finance by about
  13 Dec (withdrawal removes the entry and 'an earlier review cannot be reused'). Publish 1.0.233 when Even approves
  it (fallback entry; every week-1 user counts).
  Data sources in HUD Desk's Markets: Bloomberg through the bridge (consensus estimates; needs the user's own
  Terminal), Twelve Data on the phone with the user's own free key (no PC; quotes only; chosen 2026-12-10 over
  Finnhub and Financial Modeling Prep, docs/markets-phone.md; Yahoo refused: no CORS, terms 6.10.9), Demo data
  (invented, for screenshots and reviewers). Twelve Data terms: Basic 'is not licensed for commercial use' and they do
  not address a free app where each user brings a key (store/hud-markets.md 'Internal release notes'). Eugene's
  decision 2026-12-10: keep bring-your-own-key, no email to Twelve Data ("i'm comfortable w bring your own key"); the
  phone shows 'Uses your own Twelve Data account; Twelve Data's terms apply to your key' (worker markets-company-app).
  Twelve Data works on his installed 1.0.244 (whitelist [], 2026-12-10).
  Work: worker markets-twelvedata (Codex, dispatched 2026-12-10 by the watch coordinator; merged by the Markets
  coordinator): Twelve Data source in HUD Desk, working with no bridge paired. Phone bar on a 360 px phone: Eugene
  2026-12-10 "do i need any text at all? why not just icons?" -> worker phone-bar-icons (Cursor): icons only, names
  as accessible labels, a gear for Settings, fits 320 px; the same worker adds a licence note before a glasses
  picture of Markets (Bloomberg or Twelve Data) is shared. Both NOT merged. Open before submitting: Eugene's G2 and
  phone check of Markets; then the coordinator drafts the Finance entry text and a 'new since 1.0.199' note, Eugene
  uploads with Add to submission choosing Finance (target 12-13 Dec) and publishes after approval.
  Posts (corrected 2026-12-10): retention counts only users active in week one (7-13 Dec GMT+8, ends Sun 13 Dec
  16:00 UTC) who return 14-20 Dec, launches per active user also needs users in both weeks, and week one needs 10+
  users or retention is N/A. So the first Reddit/Discord post goes out by Fri 11 / Sat 12 Dec, a second when the
  Finance version is public. What people install today is public 1.0.199 (1.0.233 still In Review);
  store/reddit-reader-post.md shows 1.0.233's Reader tabs, so post it only saying those parts are in the beta, or
  rewrite it around what 1.0.199 has. Eugene chose a new post on 1.0.199 (store/promo-posts-2026-12.md). DONE
  2026-12-10: lifestyle videos public on YouTube (16:9 narrated https://www.youtube.com/watch?v=OzjeC5L65EA, Short
  music https://www.youtube.com/shorts/MG6FFBWgG-8; tour description updated), Reddit r/EvenRealities post with the
  16:9 video uploaded natively (about 19:30 UTC), Discord post in even-hub-projects (tag demo; its title shows
  literal ** to remove). Next: answer comments; the second post when the Finance version is public.
  Earlier the same day (superseded): one codebase, two apps, HUD Desk kept in Routines and HUD Markets in Finance.
  No real Bloomberg data in the repo, screenshots or store material.

- [ ] **Monetisation (2026-12-15).** Keep HUD Desk free (docs/market-research.md); the two unreleased styles
  live in the private repository (done, see Completed). Next: FMP affiliate (above), a 2-4 week demand
  test, and a hosted trial only if Eugene decides (docs/hosted-feasibility.md).

### Other open work

- [ ] **Switch agents mid-session (Eugene, 2026-12-15).** Orca 1.4.302+ can move a chat to another installed agent
  from its composer. Checked 1.4.310. The CLI and plugin API have no switch operation. The local pipe's internal
  native-chat picker stages a target and the next send applies it. Add "Switch agent" to Coding on the glasses and
  phone when Orca exposes a supported chat-only selection operation. [Investigation](docs/session-reader.md#switching-the-agent-in-an-orca-chat-2026-12-15-utc)
  The separate Codex workspace engine for AI Chat (same folder, mail tools, Codex's own scratch, switch with Claude
  (workspace) mid-chat) was built 2026-12-15 on branch `eugene8080/codex-workspace` (docs/ai-chat.md, 'Codex
  (workspace) and switching mid-chat'). Open: merge and beta (coordinator), then Eugene's live check.

- [ ] **Promo videos for 1.0.300 (2026-12-15).** Tour approved (synced, B-Normal); 4K in %OneDrive%\Documents
  Personal\HUD Desk exports\Promo 1.0.300\ with youtube-description.txt. DONE 2026-12-15: on YouTube with the
  description (https://youtu.be/UrxNhBCVZ6w; affiliate placeholder line removed), link in the FMP draft (unsent).
  Open: promotion (Reddit/Discord) when Eugene asks; FMP affiliate link into the description when FMP sends it;
  thumbnail pick; the Short (re-render in B-Normal with synced cuts) when he asks.

- [ ] **Windows temp-file races in tests (2026-12-11).** Under full parallel load with workers running suites:
  tests/markets.test.mjs fails cleanup with ENOTEMPTY (rmdir of a markets-cache temp folder while cache writes
  are still settling) and tests/self-host.test.mjs with EPERM (rename of config.local.json.*.tmp). Both pass alone
  3/3. Fix: await the cache's flush before removing the folder; retry the rename in the test helper as the
  product code does.

- [ ] **Weather privacy: website done, portal PDF open (2026-12-11).** Eugene OK'd the paragraph; it is live on
  site/privacy.html and in store/privacy-and-terms.md (22c90b5). Open: replace the portal's Privacy PDF with the build
  that goes public, and tell him that build adds the Location permission.

- [ ] **Claude Code question dialog from the G2 (worker coding-ask-dialog, 2026-12-11; beta 1.0.268): Eugene's G2 check.**
  After the merge and beta: in Coding, on a Claude session showing an AskUserQuestion dialog, (1) click an option: it
  is selected (not typed); (2) a multiSelect question: clicks tick rows, 'Submit' submits; (3) 'Type something…' ->
  dictate or type in the phone's reply box -> review -> the text appears in the dialog's row and is submitted; (4) with
  the session in Orca's chat view (narrow pane) the dialog still reads, or the glasses say the pane is too narrow and
  refuse typed text. Not checked live by the worker (synthetic fixtures only). docs/session-reader.md

- [ ] **Held until after the Finance contest entry (Eugene's Orca Kanban, 2026-12-11):** Capital IQ in Markets,
  8BitDo Micro support, FMP affiliate in the app and website. For the affiliate task: the 'Get a free key' links
  come from one constant per provider (FMP_SIGNUP_URL and the Twelve Data one added by worker
  markets-settings-split); change those rather than adding links. A site/ push publishes the website: Eugene's OK.

- [ ] **AI Chat from the phone.** After coordinator integration and the first beta, check typed chat, voice with an
  audio model, and Ask AI on an offline Reader copy with a real OpenRouter key on the phone and G2.

- [ ] **AI Chat Gmail drafts (2026-12-15).** After the bridge release, Eugene checks a workspace reply draft with a
  working-folder attachment. Verify the recipient, thread and attachment in Gmail Drafts and the **Draft saved**
  status on the phone and G2. The worker used fixture mailboxes.

- [ ] **Phone preview as the ring (worker preview-gestures, 2026-12-10): Eugene's phone check.** On the phone's 'On your
  glasses' preview: tap a list row (it opens), double-tap (back), hold (the long-press menu as a list; talks on a Coding,
  Messaging or AI Chat conversation), swipe up/down (cursor) and left/right (pages), in native text and one pixel font. Report
  whether rows are big enough to hit (about 15 CSS px native, 7 px Terminus on a 360 px phone) and whether the 280 ms
  tap wait feels slow. docs/session-list.md 'The phone's preview as the ring'.

- [ ] **Module strip on row 0 (worker module-strip, 2026-12-10): Eugene's G2 check.** Click row 0 of a list: row 0
  shows the modules in the phone bar's order with the one on screen in brackets; swipe to another, click to switch;
  click the same one or double-click to close. Check in native text and one pixel font, and with a keyboard (Enter on
  row 0, Left/Right, Enter, Esc). Also open: site/index.html still says 'Row 0 of the glasses switches modules' (a
  site change needs his OK). docs/session-list.md 'Module strip'.

- [ ] **HUD Watch: little context for a session waiting on a question.** 2026-12-08 live check (beta 1.0.235):
  for a Claude session at a choice menu the screen read is empty (the menu covers it) and /api/history gives 6
  lines, so the watch shows about 10 lines and cannot page back, exactly when Eugene must choose 1-5. Sessions
  with screen text page fine (up to 313 lines). Options: keep the last non-empty screen text per handle from
  before the menu opened, or read the agent's own saved transcript for Orca terminals running Claude Code or
  Codex. Check what the glasses show for the same session first.

- [ ] **A reply typed into a non-empty agent input box is appended to it.** 2026-12-08: Eugene's first reply from HUD Watch (POST /api/watch/coding/say) reached a Claude session as 'wat' + his text: the session's input box already held 'wat' (a draft typed at the PC), and sendToThread types the text and presses Enter. The glasses' /api/say and quick replies use the same path. Decide: refuse with 'input box not empty' (show the draft) or clear it first; never delete a PC draft silently.

- [ ] **HUD Watch bridge API.** Merged and live since beta 1.0.234 (2026-12-08; bridge restarted, live checks in docs/worklog.md; watch key made). First request from the watch itself: PASSED 2026-12-08 (Bridge check through Garmin Connect and the phone's Tailscale: Bridge 1.0.234, Coding, Chat, Voice yes). Watch paging merged (beta 1.0.235). Watch photos merged (beta 1.0.236): `photo: true`, POST `/api/watch/chat/photo` -> one-time `/api/watch/img/<token>` (60 s, 3 fetches). Live 2026-12-09: the watch got 404 because Garmin's image servers fetch `makeImageRequest` and cannot reach the tailnet-only bridge. Worker watch-public-img (Cursor) merged, beta 1.0.237, Funnel on since 2026-12-09 (Eugene approved; :10000 first, moved to 443 the same day because Garmin's image servers never reached :10000; live checks through Funnel's ingress in docs/worklog.md): optional public image listener (`watch.publicImages` `{ port, origin }`, off by default) on `127.0.0.1` for GET/HEAD `/api/watch/img/<token>` only; absolute `url` when on; HEAD does not spend a fetch; private-host gate refuses `tailscale-funnel-request`; Funnel command documented for the coordinator after Eugene confirms. Photo through Garmin's servers on 443: PASSED 2026-12-10 (one GET 200, 40,250 B, UA Apache-HttpClient). Beta 1.0.239 (bridge 1.0.239): workers watch-crop (Claude; `src` in every photo answer, optional `crop` in source pixels, 5-minute source cache) and watch-who (Cursor; `who`/`join` per coding thread line for chat bubbles) merged. Zoom with crops on the watch: PASSED 2026-12-10 ("photos work zoom works"; log in docs/worklog.md). Open: a dictation from the watch (M1): tactix 8 firmware 24.20 reports Connect IQ 6.0.1; mic API needs 6.0.3. Before HUD Watch M4 (glance): summary still near its 2.7 s deadline (cached 3 s snapshot). Watch side: hud-watch (accepts absolute URL whose host matches the bridge host). [API contract](docs/watch-api.md)

- [ ] **Chat links to the Reader (Eugene, 2026-12-06: "when someone sends an article link like this to my WhatsApp
  can I have a option in the context menu or maybe just one click to send over to the article fetching?").** Worker
  chat-link-reader (Claude, 2026-12-07 UTC; app only; merged, beta 1.0.204): long-press 'Open link in Reader' and a click on a page with no
  photo or voice note to transcribe add the page's https link (several: 'Which link?' picker) through POST
  /api/reader/add; double-click from the article returns to the chat page (Chat and Email PDFs too). Tests: fakes
  only. Waits on Eugene's G2 check on a forwarded article in WhatsApp (the
  long link that wraps over two rows), a gift link, and back to the same chat page. [Links from Messaging]
  (docs/reader.md)

- [ ] **NYT gift article behind a sign-up box (Eugene, 2026-12-07: "after about five seconds it tries to get you to
  sign up or log in ... this interferes with the converter").** Bridge log 2026-12-07: his Android share failed
  ('site refused the fetch, no archive copy'; nytimes.com is not on his Chrome site list, only bloomberg.com); two
  desktop-extension sends with the box open: 422, under 100 characters of text; a send after he closed the box:
  the full article (7,976 characters). The text was in the copied page but invisible to Readability (likely the
  modal's aria-hidden/inert on the rest of the page; not checked live: the Claude Chrome extension was not
  connected). Worker modal-wall (Claude, merged 2026-12-07, beta 1.0.205, bridge 1.0.205): a second pass without
  the dialogs and the aria-hidden/inert marks when the first finds under 500 characters. Eugene's step:
  phone Settings > Reader > 'Fetch through the PC's Chrome', add nytimes.com, then allow it in the desktop
  extension's options; after the modal-wall beta, share an NYT gift link from Android and send one from desktop
  Chrome with the box open. 2026-12-07 after 1.0.205 (Eugene): logged in to NYT (even a free account) it works;
  logged out it fails ("I guess that's acceptable"). Bridge log since the 1.0.205 restart: one NYT link
  failed 'site refused the fetch, no archive copy' (the bridge's own fetch; Chrome not asked because nytimes.com
  is still not on the list); one NYT link answered 'ready' in 191 ms (a document already in the Reader); no
  desktop page sends. So the logged-out case has not yet reached the 1.0.205 second pass: it needs the list
  entry above first.

- [ ] **Local or cloud AI in phone Settings (Eugene, 2026-12-05: "Yes dispatch the local or cloud AI section").** One
  Settings section with a row per task (voice to text, Cantonese voice notes, PDF conversion, picture reading, a
  pointer to AI Chat's engines): where it runs now, the local and cloud choices this PC can use (cloud only through
  services already set up), what leaves the PC on a cloud choice, a 'Prefer local / Prefer cloud' switch and a GPU
  status line. Facts 2026-12-05: voice to text is whisper-server ggml-base.en on the CPU (`-ng`); PDF conversion
  'local' is Marker on the GPU, else the text layer; picture reading is a local Ollama vision model only. Worker
  ai-local-cloud (Cursor) built it and fixed the coordinator's review findings (CLI environment; AI Chat's model
  per engine, no hard-coded IDs; 'auto' passes no --model). Merged 2026-12-05, beta 1.0.200, bridge 1.0.200.
  Waits on Eugene: open phone Settings > Local or cloud AI, check the rows and the GPU line, try one cloud
  picture reading and one cloud voice input. Not checked live: any cloud call; the GPU Whisper row (its larger
  model, about 547 MB, is placed by hand: no in-app download, because a bridge download's route around the
  Vancouver tunnel is not ruled on). Replaces item 3 of 'Queued by Eugene (2026-11-30)'.
  2026-12-06: Picture reading = Claude failed on every mail picture in about 10 ms (bridge log); cause: the CLI
  path reached the dispatch as a bare string, so nothing was started (Codex the same). Worker cloud-pictures-fix
  fixed it with tests (worklog 2026-12-06): merged, beta 1.0.201, bridge 1.0.201. Claude confirmed live
  2026-12-06 (five mail pictures, 9-20 s each). Waits on Eugene: one Codex picture reading.
  Worker cloud-label-prefer (merged, beta 1.0.202, bridge 1.0.202): tap Prefer cloud and check that the picture
  row picks Claude when available. Open a picture's AI Readout and check that both the glasses and phone
  preview name the model and local/cloud location while it reads. Check the same on a converting PDF.
  [Local or cloud AI](docs/local-cloud-ai.md)

- [ ] **Garmin watch remote (idea, Eugene 2026-12-06).** "controlling the G2 with the glasses and the ring is not
  very good and the garmin is always on my arm"; his watch: tactix 8 (51 mm, AMOLED). He asks whether it is a
  separate repo that serves the G2 in general. Facts: the Connect IQ store app 'Controller' (watch buttons ->
  phone -> glasses apps) lists his watch as not compatible; the HUD Desk app has no push channel from the
  bridge today (it polls); Even's own G2 features take input only from the glasses and the ring. Waits on
  Eugene: scope (HUD Desk only, or more) and the repo; then a feasibility spike.
  Bluetooth keypad instead (his question, 2026-12-06; he chooses a device later). HUD Desk already takes any
  Bluetooth keyboard: Up/Down rows, Left/Right and PgUp/PgDn pages, Enter open, Esc/Backspace back, Space next
  Reader page (short press), hold Space = the ring's hold (talk / long-press menus), Tab next module
  (app/src/main.ts key map; worker space-hold merged, beta 1.0.203; his check with any Bluetooth keyboard:
  hold Space on a Coding reply screen to talk, and on a list for its long-press menu). The ring and temples send five gestures (SDK
  OsEventTypeList): swipe up, swipe down, tap, double tap, hold (with release). A pad microphone does not
  help: HUD Desk records the G2 microphone through the Even app.
  Keypad spec given to him: Bluetooth keyboard mode (not touch emulation, not volume/media keys, which Android
  keeps), keys remappable and stored on the device, normal key-up events; 5 keys (Up, Down, Enter, Esc, Hold)
  cover the ring, 7 add Left/Right; a dial (turn = Up/Down, press = Enter) + 3 keys or a 5-way D-pad + Esc +
  Hold fit best. Limit: keys reach HUD Desk only while the Even app is in front and the phone is awake.

- [ ] **News of his subscriptions, full text (idea, Eugene 2026-12-07).** "even Labs provides a default
  newsreader widget. but it mainly provides short previews"; he wants full-length articles from his subscriptions,
  preloaded, in a scrollable and selectable list. Facts (Even's widgets skill, even-realities/everything-evenhub,
  read 2026-12-07): a third-party Widget is text and images only, at most 8 text containers of 512 bytes each,
  refreshed every 60 s or more, Card 352x288 / Expanded 576x288, no custom tap actions (a tap only expands the
  Card). It cannot scroll, select or open the Plugin, so a Widget cannot show full articles. Proposal given, NOT
  built: a News list in the Reader. The bridge reads the RSS/Atom feeds he names, the glasses list the headlines
  (Reader list: scroll, select, open), the full text comes through the existing link path (bridge fetch, paywall
  check, the PC's Chrome for listed sites; Bloomberg ready 1.4-3.4 s after an Android share), with a slow
  background preload of the newest N per feed. Eugene, 2026-12-07: "1.go 2. just Bloomberg now front page. 3. 10".
  Feed checked 2026-12-07: https://feeds.bloomberg.com/news.rss (301 to bloomberg.com/feeds/news.rss, RSS 2.0,
  20 items in front-page order, not time order; videos and audio have no text). Worker news-feed (Claude, dispatch
  ctx_4a4620c24166) merged, beta 1.0.209, bridge 1.0.209 (worklog). Not built: 'Keep in Reader' (sharing the
  link keeps an article) and a headline list on the phone's Home > Reader. Live 2026-12-07: Bloomberg feed set on
  his bridge; 10 of 10 preloaded in full through his PC's Chrome (worklog '2026-12-07 UTC beta 1.0.209'). He
  added the NYT preset himself on the phone the same day while nytimes.com was NOT on his Chrome list: every story
  failed 'site refused the fetch, no archive copy' (11 by 15:0x UTC), and the G2 showed them all as failed. His
  step: nytimes.com on 'Fetch through the PC's Chrome', the extension grant, logged in to NYT in that profile.
  He added nytimes.com to the list (Save sites) at about 15:00 UTC. Test 15:0x UTC, NYT item 1 opened through
  POST /api/reader/news/open: `queued_to_claimed_ms=-` (no Chrome profile claimed it in 90 s), then the bridge's
  fetch was refused. So the extension grant for nytimes.com is still missing (Bloomberg jobs are claimed).
  Worker settings-collapse (Claude, merged, beta 1.0.211; his phone check open): Eugene, same day: "the
  fetched through PC's chrome text was very difficult to find ... our settings menu is far too large now we
  need to make each section collapsible".
  His screenshot of nytimes.com: a homepage box 'These top stories are free to read' with the feed's items 1 and
  More sources (Eugene, 2026-12-07: CNN "the front page thing", BBC, CBC, The Economist, FT, The Guardian, The
  Washington Post, the South China Morning Post, The Province): worker news-sources (Cursor, dispatch
  ctx_9a3b16684b7d, started 2026-12-07): a 'front page' kind read through the PC's Chrome (CNN's RSS stopped in
  2024) and presets with live feeds for the others (checked 2026-12-07; brief in the worklog when merged). Economist,
  FT, Washington Post and SCMP articles refuse or paywall a plain fetch: his step is each on the Chrome list, the
  extension grant and his login in that Chrome profile.
  2026-12-07 ~16:0x UTC: his Chrome list on the bridge already had bloomberg.com, nytimes.com, edition.cnn.com,
  bbc.com, cbc.ca, economist.com, ft.com, washingtonpost.com, scmp.com, theprovince.com. At his request ("Can you add
  those sites to the dedicated Chrome browser extension yourself, or use the computer skill") the coordinator
  pressed Refresh sites, then Allow site + Chrome's Allow for the 7 new ones in the extension's options in the
  'AI — Dedicated Proxy' profile (orca computer; Chrome came to the front); all 10 read back 'Allowed'. Open: his
  login to the Economist, FT, Washington Post and SCMP in that profile (he types passwords, not an agent). He wants
  The Province mainly for sport: its RSS preset (mostly sport) suits that.
  Later the same day: he logged in to the Economist, FT, Washington Post and SCMP in his Work profile only, added
  wsj.com to the list, and pressed Allow for all 11 sites in the Work profile's extension (his screenshot). He wants
  every fetch in the Work profile: the dedicated profile's fetches load his SSH proxy (see the Vancouver-tunnel note).
  Plan: 'Remove the key' in the dedicated profile's extension options (no dialog; undo = paste the setup code). Not
  done by the coordinator: the click needs the real mouse on Windows (orca: background_unavailable) and he was using
  that window; waits on Eugene (his click, or his OK to take the foreground). Check NYT login in the Work profile.
  Done by Eugene ~17:0x UTC: 'Remove the key' in the dedicated profile (his screenshot: 'Removed. Nothing is sent
  until you paste a code again'). Another session reported the tunnel at ~140 channels (Chrome ~129); the coordinator
  set News preload 0 while the dedicated profile (bdf4f6) still claimed jobs with its window closed (tunnel 16->35 on
  one fetch), then back to 10 after the key was removed. Work-profile (04f1fd) Chrome fetches left the tunnel flat
  (12-15 connections), the bridge (node) holds no tunnel connection. Custom feeds added on his bridge (he asked when
  he sees the other papers): BBC, CBC, Guardian, Economist, FT, Washington Post world, WSJ World, SCMP; The Province
  refused ('at most 10 feeds'); the feed that answers 403 to the bridge's own fetch is The Guardian (first noted as
  the Economist by mistake; the Economist feed reads 100 items). Both sent to news-sources.
  Eugene: only Bloomberg is a paid subscription; NYT, Economist, FT, Washington Post, SCMP are free logins. Goal (his
  words): 'do what we did with New York times and show the articles that are free'. Metered sites (his point: the
  preload may use up the monthly free articles): global preload set to 0 on his bridge ~17:2x UTC (page loads so far:
  Economist 3, SCMP 2, Washington Post, FT, WSJ 0). news-sources ec753c9 (front pages, 15 presets) done; follow-up
  worker news-sources-2 (Claude, dispatch ctx_6af0ede8a2be; Orca's automatic follow-up stuck at awaiting_agent, stopped):
  WSJ presets, free-first / summaries only when nothing is free, 3-in-a-row and 20-try limits, 30 feeds, refused
  feeds read through Chrome, presets attached to URL feeds, per-feed preload mode ('When I open it' for metered sites).
  Merged with news-sources as beta 1.0.214 (bridge 1.0.214, extension 1.0.9). After the release: restore preload 10
  and check each paper live (worklog '2026-12-07 UTC beta 1.0.214').
  Next, after news-sources-2 is merged (Eugene, same day: "show in the news feed list which ones have a monthly
  allowance and show how many used out of how many total in which other ones just have preset free articles"):
  worker news-allowance, brief ready in the coordinator's scratchpad (spec-news-allowance.md): access type per feed
  (subscription / metered / free-stories / free; preset defaults unverified, user can change), 'used of total' for
  metered sites from the site's own meter banner in captured pages or HUD Desk's own count, total entered on the
  phone when no banner. Merged with its follow-up (front-page titles, WSJ '-<8 hex>' rule, budget in a metered
  headline list's row 0) as beta 1.0.215, bridge 1.0.215. His check: the feed list's type column, a metered paper.
  Guardian, 2026-12-07 after his Allow in the Work profile: the next feed read was `http=200 items=100 via=fetch` (the
  earlier 403 did not repeat), first article ready through the Work profile's Chrome in 2.7 s. Extension 1.0.9 Reload
  not confirmed (not needed for this feed now).
  He confirmed 'extension updated' (1.0.9). Added on his request: The Province (RSS, 10 rows, mostly sport), CNN front
  page and WSJ front page: both read via=chrome through the Work profile (CNN 9.7 s, WSJ 15.6 s, 40 rows each). Faults:
  CNN titles from photo-credit links and '2 hrs ago' / '• Analysis' prefixes (18 of 40 under 4 words); WSJ generic rule
  took a market ticker and section links. Fix sent to news-allowance as an addendum (queued, Orca could not notify);
  WSJ rule: last path segment ends '-<8 hex>' (518 of 569 saved WSJ feed links).
  2. Found on 1.0.209, fixed in beta 1.0.210 (worker news-fixes, Cursor, merged): the native
  Reader list shows a scroll bar with both 'Browse PC folders' and 'News' (8 documents a page + 2 lead rows); the
  phone's 'Only articles I can read' is a large plain checkbox, not the Settings switch; a feed whose site is not
  on the Chrome list spends its 3 tries per item on refused fetches. His check on the G2: Reader list > News > a
  headline > full text > double-click back.
  NYT free stories (Eugene, same day: "some New York times article are free to read ... you do need to log in"):
  sent to the worker as an addendum. Facts: NYT Top Stories RSS (rss.nytimes.com .../HomePage.xml, 20 items) has
  no free flag; his example free story is item 3; the page answers 403 to a plain fetch. So the bridge tries
  each item through the PC's Chrome (logged in) and keeps the full ones; preload = 10 readable; per-feed switch
  'Only articles I can read' (on) hides Chrome teasers. His steps: nytimes.com on 'Fetch through the PC's
  Chrome', the extension grant, and staying logged in to NYT in that Chrome profile.

- [ ] **Reader offline: documents and News saved on the phone (Eugene, 2026-12-07: "I want to be able to access
  these to read say while I'm on a plane or a subway where I have no internet access and no connection to my
  desktop ... they need to be saved to the phone").** The 2026-11-26 plan (docs/super-app-task.md 'Storage') had
  an offline cache; never built. Worker reader-offline (Claude, started 2026-12-07): IndexedDB store with an SDK
  setLocalStorage fallback, News ready articles + opened documents (30 days) + 'Keep on phone' pins, 100 MB limit,
  offline Reader list and News, positions synced later, Settings > Reader > Offline reading. Unknown until his
  phone test: the plugin opening with no internet, IndexedDB persistence and quota in the Even app.
  Added to the same worker (it owns readerHome): Eugene, same day, the Reader list's row 1 as a tab row '[Saved]  News
  PC' (click cycles, the rows below switch), replacing the lead rows 'Browse PC folders' and 'News'; and the unread
  {n} moved from row 0 into the tabs. reader-offline merged as beta 1.0.216 WITHOUT the tab row (the worker: it rewrites
  lead rows that many tests and the News code depend on); worker reader-tabs (Cursor, merged, beta 1.0.219; his G2 check of the tab row open). His test of
  offline reading (airplane mode) is in the worklog entry of reader-offline.

- [ ] **AI Chat list fails with Antigravity chats (2026-12-07).** 'AI chat failed' on the glasses = aiHome's catch
  (tr('aiUnavailable')); the bridge got no POST .../messages for those chats. Worker ai-list-fail (Cursor, merged,
  beta 1.0.222): the page now shows 'AI chat failed: <reason>' and keeps New chat; a per-row fallback. Its cause
  (Object.hasOwn missing in an older WebView) does NOT hold for his phone: glasses-strip.ts calls Object.hasOwn for
  his saved scene and the strip draws. Real cause unknown: waits on the reason his glasses show on the next try.
  Ollama, 2026-12-07 ~04:00 his time: Settings showed 'Needs setup' for Ollama because the Ollama app was not running
  (no process, port 11434 closed; it ran at ~15:00 UTC). The coordinator started 'ollama app.exe' again; local is available
  with 6 models. Why it stopped is not known. Idea, not started: Settings could say 'Ollama is not running on the PC'
  instead of 'Needs setup'.

- [ ] **'Only on phone' in each paper's list (Eugene, 2026-12-07: "add the only on phone option to the context menu even
  when I go into each newspaper page for example the Bloomberg page").** Worker phone-filter-feeds (Claude, merged,
  beta 1.0.227; shared with the Feed tab's switch). His G2 check open.
  Eugene, same day: the row should read 'Location: Phone' / 'Location: All' (current value, click switches): sent to
  worker phone-mirror-reader as an addendum.
  Sportsnet: the Canucks team overview, /news/ and /nhl/teams/vancouver-canucks/ pages give 0 story links through the
  Work Chrome even with extension 1.0.11 (links=391 scrolled=yes articles=0): the list loads only in a visible tab
  (a background tab is not drawn). Those feeds were removed; Iain MacIntyre's insider page (works) stays.

- [ ] **Archive copies of paywall pages counted as articles (2026-12-07).** FT 'The bond yield that rules the world'
  listed ready: engine=archive, 164 words with 'Subscribe to unlock this article' (3 of 5 FT ready items). Worker
  archive-teaser (Cursor, merged, beta 1.0.226): archive copies pass the teaser check; saved ones demoted.

- [ ] **'Location: All / Phone' missing everywhere on 1.0.228 (Eugene, 2026-12-07).** phoneOnlyMenu and newsPhoneMenu need
  offlineUsable() (offlineStore !== null); the store opens lazily, likely null online. Worker location-row (Cursor,
  merged, beta 1.0.229; his G2 check open). Also: 'anti gravity is not there at all' (same day): the bridge lists it available (0.0 s); where it is
  missing in the app waits on Eugene.

- [ ] **Open 2026-12-08 (Eugene):** (a) paper list 'Location: Phone' is one-way: worker location-back (Claude). (b) Phone
  Settings drop-downs shift the page: worker fold-anchor (Cursor). (c) Coding dots on Reader rows in progress (Clipped
  converting, PC Library downloading, Feed fetching): worker reader-busy (Claude). (d) Antigravity new chat still 'AI
  chat failed' on 1.0.229; the bridge created the chat (POST /api/ai/chats 52 ms), no message sent; waits on the text
  after 'AI chat failed:' (or the phone's 'AI Chat list: ...' line).

- [ ] **Public listing 1.0.232 (Eugene, 2026-12-08: 'update store listing from 1.0.199 to the latest 1.0.232').**
  1.0.199 is already public (no withdraw needed; GitHub release v1.0.199 done 2026-12-08). Ready on main:
  store/description.txt, store/features.md what's-new ('new since 1.0.199'), store/screenshots/portal-1232/ (8 shots),
  store/gallery.html, docs/release-notes/v1.0.233.md, store/reddit-reader-post.md. Waiting on Eugene: review; OK for
  website published 2026-12-08 (his OK); 1.0.233 SUBMITTED 2026-12-08 16:15 UTC (In Review),
  entered in the Even Hub campaign, track Routines. Waiting on Even's approval, then Eugene's 'Publish to Even Hub'
  BEFORE 21 Dec 2026 00:00 GMT+8 (campaign rule, no grace period).
  Sharing screenshots (Eugene, 2026-12-08: missing Android/extension/bookmark): the branch adds the public-domain
  demo page site/demo/is-there-a-santa-claus.html (4ff633b) and a capture checklist (files 50-53) in its
  store/listing.md; after the site is live Eugene captures them, the coordinator adds them to gallery/site/post. On approval by Even: GitHub release v1.0.232 with the .ehpk, then the Reddit/Discord posts (his).

- [ ] **Promo video 1.0.233 ready (2026-12-08), on YouTube (channel QuietSignal): tour https://www.youtube.com/watch?v=HtZRN_1xOh0, short https://youtube.com/shorts/ftVVKovQjOQ.** Files: .local/video/1.0.233/
  (tour 3:59 with music, short 0:57 with music, scene clips to edit). Eugene posts: Day 1-2 YouTube Shorts and X, linked
  in the Reddit thread (store/reddit-reader-post.md). Remake: node scripts/make-video.mjs (docs/video/storyboard-1.0.233.md).

- [ ] **Lifestyle video (Eugene, 2026-12-08): four situations, AI-made scenes, the real glasses display.** Built from
  his Higgsfield clips (wide-N-<slug>.mp4, pov-N-<slug>.mp4 in the main checkout's .local/video/lifestyle/): 16:9 and 9:16
  cuts, 72.3 s, music-only and narrated (masters v4, his OK 2026-12-09). YouTube blocked the 9:16 cut as a Short
  (2026-12-09: a Short over one minute with a Content ID claim). 2026-12-10: the Short cut, 58.4 s:
  out/hud-desk-lifestyle-9x16-short-music.mp4 and -narrated.mp4 (rebuild: `node scripts/make-video.mjs --lifestyle --cut
  short`, then music/lifestyle_master_short.py). PUBLISHED by Eugene on YouTube as a Short, 2026-12-10:
  https://www.youtube.com/shorts/MG6FFBWgG-8 (hud-desk-lifestyle-9x16-short-music.mp4, music-only). Open: which track the claim names (Studio, claim
  details) is still unread. Storyboard: docs/video/storyboard-lifestyle.md 'The Short'.

- [ ] **Glasses cursor lands on a list's heading (Eugene, 2026-12-07, beta 1.0.212: "the top row shows news feeds
  and you can move the cursor to it but you can't click on it").** Cause: main.ts cursor step skips headings, then
  clamps to row 0 when no previous page exists. Same in every pickHead list (News feeds, headlines, library browser,
  Send to a chat, text pickers). Worker heading-cursor (Cursor, merged, beta 1.0.213). Native font: the head is
  drawn outside the firmware list, so it was never reachable there. His G2 check: News > swipe up on row 1.

- [ ] **AI Chat: Ollama gone, Antigravity 'does not work' (Eugene, 2026-12-07).** Ollama: the saved local model
  qwen4-35b-a3b-ctx32k:latest is no longer installed (Ollama has qwen4-35b-a3b-ctx128k:latest), so the bridge marked
  the engine unavailable and the app hid it. Fixed on his bridge: POST /api/ai/settings models.local =
  qwen4-35b-a3b-ctx128k:latest; capabilities.ai lists 'local' again. Code fix: worker ai-missing-model (Claude,
  merged, beta 1.0.212, bridge 1.0.212). Antigravity: a bridge test (new chat, one message, then deleted)
  answered 'OK' in 73 s (slow). His Antigravity chat of 15:38 UTC got voice text (local CPU) but the app never
  sent the message (no POST .../messages in the bridge log). Waits on Eugene: what the glasses showed.

- [ ] **Node 24.15.0 crashes on Windows: update Node on both PCs (2026-12-05).** Cause of the file-level 'test
  failed' with no subtest named (tests/local-agents.test.mjs 2026-11-27, tests/chat-share.test.mjs 2026-12-05, and
  in worker flaky-tests-2's runs reader-chrome-retry, reader-archive, hermes, list-pdf, reader-routes): the test
  file's process ends with exit code 0xC0000409 (fail-fast), no output and no event-log entry. A 15-line script with no project code (a local HTTP
  server, 10 POSTs each on a new connection, close) does the same in 16 of 3,840 runs on Node 24.15.0 (2 of 600 when
  run one at a time); the client side crashes, a long-running server did not (about 38,000 requests). Node 24.16.0,
  24.23.0 and 22.23.5: 0 of 3,840 each. 24.16.0 moved libuv 1.51.0 -> 1.52.1. Not a test race; nothing in the tests
  can prevent it. The bridge's 2026-12-02 crash at boot (0xC0000409, cause unknown) is probably the same defect.
  DONE on the bridge PC 2026-12-05 (Eugene's choice): Node 24.23.0 through nvm-windows, the global tools reinstalled
  at the same versions, the bridge restarted on it; the coordinator's repro: 12 of 1,920 crashes on 24.15.0, 0 of
  3,840 on 24.23.0. Open: the laptop (check `node -v`; if below 24.16.0, `nvm install 24.23.0`, `nvm use
  24.23.0`, then reinstall the global tools listed by `npm ls -g --depth=0` under the old version). Details:
  docs/worklog.md 2026-12-05 'worker flaky-tests-2' and 'Node 24.23.0 on the bridge PC'.

- [ ] **Load-only test failures (2026-12-05).** Worker flaky-tests-2 (Claude, merged 2026-12-05): the
  tests/reader-chrome-retry.test.mjs:236 race fixed (jobs end by the injected clock; assertion failures 4 of 14
  full runs before, 0 of 33 after); tests/chat-share.test.mjs's file-level failure is the Node crash above; a
  Windows setup rename race fixed in scripts/self-host-config.mjs. Fixed by the coordinator 2026-12-05:
  tests/bridge-restart-fallback.test.mjs cleanup EPERM. Seen by that worker, NOT fixed: tests/reader-library.test.mjs
  'an online-only file ... then opens' races its 200 ms attemptMs under extra load; the wake-socket tests' 10 s
  guards cancel under artificial load only; once, parallel `python tests/hermes_client_test.py` children hung
  (execFileSync there has no timeout, so a hang would hang `npm test`). Watched, not seen since 2026-12-04:
  reader-files / reader-page 'as whole files', the Hermes threshold, the setup-macos EPERM. Rule for new tests: assert the order of events (hold the slow fake, then
  check what answered), never a stopwatch bound, unless the test is a stated performance budget.

- [ ] **Reader library folders: browse and open on demand (2026-12-05).** Eugene: "can the even app have an option to
  add a folder on the PC or in a cloud location such as onedrive Dropbox, Google drive, where users store all of their
  reading material. and instead of loading all these documents you can just navigate around this directory before
  selecting the PDF or document you want to read." Worker reader-browse (Claude, branch eugene8080/reader-browse):
  library folders in the Reader's settings.json (phone: Settings > Reader > Library folders; suggestions Documents,
  Desktop, OneDrive, Dropbox, Google Drive), GET /api/reader/browse (one folder, lstat only, no links), POST
  /api/reader/open (a document on demand; PDF on the text layer first, then Marker/Claude/Codex per the setting in the
  background; online-only files show 'Downloading from <client>'), GET /api/reader/recent; glasses: the Reader list's
  first row 'Browse PC folders'; phone: Home > Reader 'Library' card. Bridge changed (BRIDGE_VERSION at release).
  Main (beta 1.0.195) merged into the branch 2026-12-05: an EPUB in a library folder opens through reader-navigate's
  EPUB conversion (Contents work), and Settings > Reader's types line says EPUB. Merged 2026-12-05, beta 1.0.196
  (bridge 1.0.196). Live 2026-12-05: his first library PDF, an online-only OneDrive file, downloaded and
  opened on the text layer in 2.9 s.
  Open until Eugene's G2 check: add a OneDrive or Google Drive folder, browse it, open an online-only PDF (the
  download message, then the text), read on, see Marker's text the next time it opens, and open an EPUB from it.
  [Library folders](docs/reader.md#library-folders-2026-12-05)

- [ ] **Reader: contents, pages, bookmarks, find, EPUB (2026-12-05).** Check on the G2 with a PDF and an
  EPUB. Open Contents, follow a chapter and a link, jump by page or percentage, use Back to where I was,
  save and delete a bookmark, run Find and return to the saved location after reopening. Include native and
  a small font, and voice input if enabled. Merged 2026-12-05, beta 1.0.195 (bridge 1.0.195).
  Printed contents (reader-toc, betas 1.0.197-1.0.199; read-only check 2026-12-05 on his 219-page book: 47
  entries, every jump on its title, 12 top-level rows and 35 sections): close and reopen that book on the G2
  (its sidecar refreshes on open), confirm Contents says Printed, the lettered sections one level below their
  part, the front and back matter at the top level, and the jumps on the titles. Repeat after Marker's text
  replaces the text layer.
  [Reader navigation](docs/reader.md#navigate-on-the-glasses)

- [ ] **Change a chat's engine; Ask AI without the calendar** (2026-12-05). On G2, open an AI chat, long-press
  **Engine**, select a different model and send a follow-up. Check the **Now** line, both answers' engine/model
  labels, and the new model in the list. Check Antigravity's grouped model and separate Effort picker in phone
  Settings and on G2. With **New chats** on, confirm a fresh Reader **Ask AI…** chat starts
  with Calendar off, and a fresh standalone chat starts with it on. Merged 2026-12-05, beta 1.0.194 (bridge
  1.0.194). Open until Eugene's G2 check.

- [ ] **AI Chat on large documents (2026-12-05).** On bridge 1.0.190, Gemini refused a Reader PDF
  converted to 659,339 characters and 661,039 UTF-8 bytes before sending it. The worker adds per-model
  token budgets, excerpt-based answers and a bounded whole-document mode. Open until a live check on
  that 27 MB PDF confirms that a large-window Gemini model takes the full text and that a smaller
  window gives a labelled answer from excerpts. Merged 2026-12-05, beta 1.0.192 (bridge 1.0.192).
  [AI Chat context and storage](docs/ai-chat.md#context-and-storage)

- [ ] **Previews completed when Chrome returns (2026-12-05).** Problem (Eugene, 2026-12-05): with Chrome closed on
  the PC, a subscriber article shared from the phone is saved as a preview and stays one; Fetch again never used
  Chrome. Worker chrome-retry (Claude, task_c75b091968b6, branch eugene8080/chrome-retry): Fetch again goes through
  Chrome when a profile is eligible (`retry=refetch`); a listed site's preview saved while Chrome was away is marked
  and asked of Chrome when a profile next checks in (24 h window, 10 per pass, once per return, `retry=returned`);
  sharing a preview again keeps its text until the new fetch ends (docs/reader.md 'When the PC's Chrome is closed,
  and Fetch again'). Merged 2026-12-05, beta 1.0.191 (bridge 1.0.191, restarted). Open until Eugene's live
  check: close Chrome on the PC for more than 3 minutes, share a subscriber article of a listed site from the phone
  (expect '[Web|Paywall]', the phone row '... · fetched again when the PC's Chrome is open', and the log line
  `chrome retry id=<id> marked`); open Chrome and expect `chrome returned (wake): 1 retries queued` and
  `engine=browser ready ... retry=returned` within about a minute, the article in full; also tap Fetch again on a
  preview with Chrome open and expect `retry=refetch`.

- [ ] **Extra dimming (2026-12-04).** Beta 1.0.179 introduced the Off–14 scale in nine languages and kept the saved
  ink. The dimming-grid worker put all levels on one page and added the picker to the five module lists' long-press
  and Ctrl+, menus (merged 2026-12-04, beta 1.0.180). Check the picker, menu and native and pixel-font list dimming on G2, and check the
  phone Settings row against a previously saved level. The old label still appears in `site/index.html`, `store/gallery.html`,
  `design/style-lab/lab.js` and the stepper comment in `design/style-lab/phone.css`. Those edits await approval.

- [ ] **Bridge update notice for self-hosters (Eugene, 2026-12-04: 'yes dispatch it').** Worker bridge-update
  (Codex, task_8f0092a0490f; be2f57e + 7a85046, merged 2026-12-04, beta 1.0.175): bridge/version.mjs BRIDGE_VERSION 1.0.175 in
  capabilities, a phone Settings notice for an older bridge, `npm run bridge:update`, docs, the beta release
  guard; 7a85046 also fixes an AI engine cache race from startup-speed (a probe started before a settings
  change could store the old list). Worker notice-threads (Cursor, task_96da20de2782): Settings bar warn dot
  (`--warn`) while an update is available, notice line `--warn-text`, red still wins when the bridge is down;
  phone tests cover show/hide/demo/red-wins. Open: check the notice against an older bridge and that it clears
  after an update of a self-host clone; live Windows scheduled-task and macOS LaunchAgent update runs; Eugene's
  phone check of the warn dot.

- [ ] **Email: Yahoo live check (2026-11-30, from 'Queued by Eugene').** Guided Yahoo, AOL, iCloud, Fastmail and
  custom IMAP setup is built and covered by synthetic fixtures. Eugene's first Yahoo run (2026-12-01) was refused
  (AUTHENTICATIONFAILED): his Yahoo Security page offers no 'Create app password' (2-step verification off).
  2026-12-05 retry: the wizard received 10 and 11 characters (his account password, not a 16-letter app password);
  Yahoo answered 'Invalid credentials'. Waits on Eugene: turn on 2-step verification, generate an app password, then
  run `npm run mail:connect -- --provider yahoo --account yahoo` from the HUD Desk folder. Fallback 'Sign in with Yahoo' (IMAP XOAUTH2) needs Yahoo's
  commercial mail-access review: his call, not started. Outlook / Microsoft 365: skipped (Eugene, 2026-12-01).
  [Email setup](docs/email-providers.md)

- [ ] **Email when the bridge PC is off (Eugene's question, 2026-11-26).** Options were given in the reply that
  day; no decision yet. Decision: Eugene.

- [ ] **Email row overlap (2026-11-27):** in the store fixture, 'Field Notes Daily - Morning briefing:
  picture of the week' runs into its time '23:05' with no gap (simulator, beta 1.0.95). The title
  fit should leave the label gap. Not investigated yet.

- [ ] **Even platform: unused SDK calls (2026-12-04).** Still open: pickImageFromAlbum / captureImageFromCamera (a
  photo into AI Chat or a chat) and timeouts on bridge calls. The docs' background snapshot/restore API is absent
  from SDK 0.0.16. Device status 'in case' / 'not worn' not tested. Widget and notifications: built as HUD Desk
  Personal ([personal build](docs/personal-build.md)), worked on his phone and G2, then parked by Eugene 2026-12-04;
  the private Even Hub app stays. The store-build routes and parked ideas: docs/todo-history.md (2026-12-05).

- [ ] **Even SDK request: scroll-to-bottom and auto-follow:** [GitHub #45](https://github.com/even-realities/everything-evenhub/issues/45)
  and [Discord thread](https://discord.com/channels/1301124787740868620/1484753075590664332/threads/1567124754475909202).
  Even acknowledged it on 2026-12-04 (follow new text, keep the position while the wearer reads older text); open,
  no date given. Another developer asked in the same issue for the scroll position and scroll events. Our request
  #44 (native popups) was closed by Even the same day as outside their SDK scope.

- [ ] **Launch posts (2026-11-27):** drafts for r/EvenRealities, Even Discord, r/ClaudeAI,
  r/beeper, Show HN, X, a note to Even and a 45 s video script in
  [store/launch-posts.md](store/launch-posts.md). Gate before posting: Even's approval of a
  public build is met (public 1.0.171, 2026-12-04); open: a setup run on a second PC and a demo clip from the store
  fixture. The drafts describe the 1.0.94 features: refresh them first. Done 2026-11-27: branch
  renamed `main` (GitHub default), Issues enabled. Eugene posts from his own accounts.

- [ ] **Windows self-host setup (2026-11-27):** one-command setup and eho3 pairing
  implemented. See [docs/self-host.md](docs/self-host.md). Real installation on a
  separate PC and phone pairing with a build that supports eho3 remain to be checked.

- [ ] **Public relay for self-hosters (2026-11-27):** implementation and local checks in
  `docs/relay.md`. A relay host and origin remain to be chosen. A release needs the exact
  origin in the network manifest and a packaged WebView check on a phone.

- [ ] **Japanese and macOS support -- J1 (UI) and J3 (fonts) in beta 1.0.48; J2 voice code in tree; J4 listing; macOS source+CI done, hardware open:** user 2026-11-10 chose "Both,
  Japanese first". Plan and progress: docs/i18n-mac-plan.md, paths in docs/macos.md.
  macOS stages 1-3 committed 2026-11-10 (platform layer, launchd/setup scripts, GitHub
  Actions). Verified on Windows CI paths + 158 tests; macOS job runs tests, build and
  healthz smoke only. Not verified: Mac Orca/G2/mic, LaunchAgent, J2 on glasses, J4.
  The Japanese listing text needs a native reader (from the 2026-11-27 listing item).

- [ ] **Main-response-only filtering:** tool records/internal reasoning and terminal
  footer chrome are filtered, but public assistant progress commentary remains.
  Final-only filtering was requested earlier and is not implemented.2026-11-04
  user now requests some progress; a compact live activity line is prepared, while
  broader assistant-commentary condensation remains open. See
  [reader details](docs/session-reader.md).

## Optional verification / known limitations

- [ ] **Automatic startup after a real reboot:** 2026-11-27 the sign-in task started the bridge after a reboot.
  2026-12-02 the bridge crashed at boot (0xC0000409, cause unknown) and Eugene approved a manual start;
  restart-on-crash is live since. Next check: the reboot that clears the 'Down' session 1 (CLAUDE.md, Bridge).
- [ ] **Hermes on the G2 (2026-11-05):** built and checked with synthetic fixtures and read-only live listings:
  answering an open single-select Hermes question from the glasses (clarify.respond), the separate Hermes and Orca
  filters, and the Bots / Sessions / Scheduled jobs picker (beta 1.0.36). Not seen on the G2: a real answer and the
  filter pages; no failure reported. [Hermes bridge](docs/hermes-bridge.md)
- **AI Chat answers show raw Markdown bold (`**`):** seen 2026-12-08 in the lifestyle video's store scene (a local
  Ollama answer with `**Protein**`-style labels drawn as-is on the glasses). Eugene, 2026-12-09: leave it ("no one will
  notice"); the video keeps it and no worker is started. Fix only if he asks.
- **Other provider conversations:** list/filter discovers Pi, Cursor and OpenCode,
  but safe terminal conversation parsing currently recognizes Codex/Claude only.
  Unknown formats cannot be claimed as fully supported readers. Claude live
  testing remains prohibited without explicit authorization.

## Completed / confirmed

- [x] **DONE 2026-12-15 (beta 1.0.364): private repository created, two styles moved, public history rewritten and force-pushed (main eaabdbd5); GitHub may serve the orphaned commits by SHA until it purges them.** **Hold back Smoked Twin and Sodium Haze (Eugene, 2026-12-15, approved).** He publishes the approved 1.0.300
  (seven styles) for the Finance entry; public builds offer those seven (worker offer-seven); Smoked Twin and Sodium
  Haze sit behind a developer switch. APPROVED by Eugene in chat 2026-12-15: create a private GitHub repository for
  held-back and future styles, move the two styles there, and remove them from the public repository's history
  (git filter-repo + force push) after offer-seven is merged and no worker branch is open. Billing is NOT planned
  (docs/market-research.md: keep HUD Desk free; FMP affiliate later; hosted trial study: worker hosted-feasibility).

- [x] **News headline markers (Eugene, 2026-12-07: "the news articles are missing the moving dots when processing / for
  unread - for read ... we need a symbol for articles that are not yet fetched").** headlineColumns had marker ''.
  Worker news-markers (Claude, merged, beta 1.0.221): '/' fetched unopened, '-' opened, moving dots while fetching,
  'o' not fetched (ASCII, every font), offline list too. His G2 check open.

- [x] **Fonts in the News lists (Eugene, 2026-12-07: "each of the newspaper submenus to have options to use our
  fonts").** The News feed list and headline lists (pickHead lists) lack the module lists' long-press rows 'Using
  font' and 'Extra dimming' (main.ts showModuleList adds them). Worker news-fonts (Claude, merged, beta 1.0.223);
  also the library browser lists. His G2 check open.

- [x] **Phone Reader card follows the glasses (Eugene, 2026-12-07: "I want the document section of the reader module in
  the even app to reflect the articles that I have up on my G2 screen").** Worker phone-mirror-reader (Claude,
  started): the Documents card shows the glasses' tab and place (Clipped / Feed · paper / PC Library · folder), its
  rows, taps open on the glasses, a tab switch on the phone moves the glasses.

- [x] **New Antigravity chat: 'AI chat failed HUD Desk 1.0.230: glasses rejected the screen update' (Eugene,
  2026-12-08).** Bridge side fine (available 9/9 over 90 s, chat created). He also asked: a failed start must not
  leave a chat row. Worker ai-page-reject (Cursor, started). His 1.0.230 checks passed: paper Location both ways,
  Reader dots, phone folds steady. Stale empty folder phone-mirror-reader stays locked by a process (harmless).
  CLOSED 2026-12-08: Eugene on beta 1.0.232: 'antigravity works now'; Settings engine cards 'good now'. No '[app] page
  rejected' report reached the bridge, so the first page was accepted: the fix was the AI engine menu name cap of 24
  bytes (1.0.231's 32-byte cap was not enough). Fact for later pages: the G2 menu-name limit is below the documented
  32 bytes in practice; keep menu names at 24 bytes or less.

- [x] **Flaky under load: 'Reader engines: an unavailable engine is 409; a failed or timed-out conversion keeps the
  earlier text' (tests/reader-convert.test.mjs).** Closed 2026-12-07 by worker flaky-convert (Cursor): cause was the
  real 700 ms agent timeout plus up to 10 s kill-wait racing `Date.now()-started < 10_000` under full-suite load.
  Seams on `runProcess` / `createEngines.processOptions`; test uses a held fake child and injected timers. Proof:
  30/30 file runs with other tests in parallel; two full `npm test` 1369 / 1366 pass / 0 fail / 3 skipped.

- [x] Workspace picker without title, ten rows, Recent workspaces first, cursor skips
  headings -- user confirms beta1.0.35 on G2, 2026-11-05. (Its Hermes-only list did not
  meet the need; superseded by the separate Hermes/Orca pages row in Open work.)
- [x] Silent hold no longer transcribed as 'you' (Whisper Silero VAD) — user confirms
  on G2 'Could not hear anything' for silence and normal transcription, 2026-11-05.
- [x] Swipe down on the last page refreshes the reader (beta1.0.32) — user confirmed
  done, 2026-11-05.
- [x] Usage reset-time modes Computer/Phone/Absolute (beta1.0.27) — user confirmed
  done, 2026-11-05.
- [x] Swipe-only menu paging, no Previous/Next rows (beta1.0.26) — user confirmed
  done, 2026-11-05.
- [x] Claude five-hour/weekly and Cursor monthly usage (beta1.0.23) — user confirmed
  done, 2026-11-05.
- [x] Open a session at the top of the latest response — user confirms beta1.0.33
  works on G2, 2026-11-05.
- [x] Typed '❯ 1) / 2)' message no longer shown as Claude choices (bridge/choices.mjs
  rejects menus with later reply/prompt/input footer) — user confirms on G2 using
  this Claude session, 2026-11-04.
- [x] Reader without title row, seven chat rows, two-digit Page X of Y fits (6px
  right slack) — user confirms beta1.0.31 works on G2,2026-11-04.
- [x] Full-width text with measured firmware glyph widths (reader wrap552/560px,
  list titles to their label, flush-right labels) — confirmed with beta1.0.31 on G2,
  2026-11-04. See [reader details](docs/session-reader.md).
- [x] Even Hub description and repository README refreshed for beta1.0.27,
  with public1.0.23 distinction; saved portal text verified after reload2026-11-04.
  Hermes branch health/status checked without submitting agent input.
- [x] Workspace multi-filter and [workspace/Agent] session labels â€” user confirms
  beta1.0.25 works on G2,2026-11-04. Follow-up removes paging rows; tracked above.
- [x] Claude saved chat / blank-reader recovery, concise working progress and
  numbered-input feature group â€” user confirms beta1.0.24 works on G2,2026-11-04.
  Overall release accepted; native/voice/stale-question edge cases also covered by
 91 synthetic tests and simulator checks. See [reader details](docs/session-reader.md).
- [x] Full-width session reader â€” user confirmed on G2, beta1.0.22,2026-11-03.
  Native wrapping uses560px body at x8, padding0; fixed50-character wrapping removed.
- [x] Remaining native-menu checks â€” Display off/Brightness/Close, moving dot,
  and no displaced slash when a working session is selected; user marks the
  remaining G2 checklist done2026-11-03. No further checks pending for these items.
- [x] Three contextual actions (Refresh sessions, New Session, Usage) work on G2
  â€” user confirmed2026-11-03 for beta1.0.21.
- [x] Bold vertical bar is gone â€” user confirmed resolved2026-11-03; exact cause
  not established. No further scrollbar-removal work required for this report.
- [x] Compact native-text session menu trial â€” user marks done2026-11-03.
- [x] Menu compatibility diagnosis and smaller markers â€” user marks done2026-11-03.
- [x] Phone Failed to fetch follow-up â€” user marks resolved2026-11-03.
- [x] Android/G2 startup/load rejection recovery; menu speed and stationary text.
- [x] Count/filter/provider alignment, no blank title row, plain cmd.exe excluded.
- [x] Three-row transcription, native footer text, voice completion/chat retention.
- [x] Terminal UI chrome/merged-space fixes; Working/Waiting and reader animation.
- [x] Dynamic agent filtering, English-only fork and /images ignore.
- [x] Codex usage restored; user confirmed working in the conversation.
- [x] Orca-workspace terminal policy and simulator placement.
- [x] Private beta installation/update flow established; current1.0.23 uploaded.

## Deferred / closed scope

- [Even SDK requests](docs/sdk-feature-requests.md): native scroll controls/offset
  preservation, voice overlay/STT, contextual submenus, text controls and optional
  scrollbar visibility. Main popup/auto-follow requests filed with user authorization
  as GitHub #44/#45 and separate Discord threads; links/status in that document.
- Six-row overlay and app-managed Click paging cancelled; separate review screen
  removed. Single Click in a session stays no-op except voice review Send.
- Native Even AI router abandoned in favour of custom Orca Glass UI. Old native
  Terminal pairing/QR trials are historical, not active blockers for this beta.
- Direct mobile-protocol transport deferred; public marketplace preparation is
  now requested (profile/assets only), with the release work listed above.
- Historical numbered-choice trials are not a current task; do not submit agent
  input for verification without authorization.
