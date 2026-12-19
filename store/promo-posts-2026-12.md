# HUD Desk promo posts and YouTube texts, contest weeks (11-20 December 2026)

Generated: 2026-12-10 (worker promo-posts, Claude Opus 5.5). DRAFT ONLY: nothing is posted or uploaded. Eugene posts
from his own accounts and picks the video versions.

Why now (TODOS.md, the contest row): Even's 'Daily Utility' contest scores usage from Even Hub data: new installs
7-20 Dec, launches per user active in both weeks, and retention from week one (7-13 Dec GMT+8, ends Sun 13 Dec 16:00
UTC) to week two (14-20 Dec); week one needs 10+ users. So the first post goes out by Fri 11 / Sat 12 Dec. HUD Desk
enters the Finance track with its Markets module.

What people can install today: **1.0.199** (public on Even Hub). **1.0.233** (Reader tabs, News feeds, offline
reading) is In Review since 2026-12-08 16:15 UTC (still In Review 2026-12-10 17:30 UTC, TODOS.md). **Markets** is in
the beta (1.0.241 and later; beta now 1.0.243). The posts are written around 1.0.199 and name the newer parts as
coming.

Published by Eugene 2026-12-10 (public): 16:9 narrated version https://www.youtube.com/watch?v=OzjeC5L65EA and the Short, music version, https://www.youtube.com/shorts/MG6FFBWgG-8. The URLs are filled in below.

Wording rules (Eugene, from `store/reddit-reader-post.md` and the brief):

- His own experience in the first person; no claim about Even's product. The company is Even Realities.
- No archive copies and nothing that reads as getting round a paywall.
- No private data: no PC or tailnet names, no real names from mail or chats, no real Bloomberg or other market data.
- No link shorteners (Reddit's spam filter removes them). Website links carry `?ref=<source>` for GoatCounter
  (`docs/website.md`, 'Visit counter').
- Do not ask people to vote, or to use the app to help a contest score. The posts do not mention the contest.
- Plain, concrete English; no hype words.
- Say plainly, in each post and each video description, that some features shown are in the beta and reach the public
  build when Even Realities approves the update.

## 1. Feature table: what is public, what waits

Checked 2026-12-10 against the code at each release, not from memory:

- 1.0.199: `store/features.md` at the release commit cebe783 (`git show cebe783:store/features.md`), the GitHub release
  v1.0.199 notes (`gh release view v1.0.199`), and `app/src/main.ts` at cebe783 for AI Chat voice.
  `docs/release-notes/v1.0.199.md` does not exist in any commit, so it was not used.
- 1.0.233 (the 1.0.232 app re-uploaded, commit ddfc30d): `docs/release-notes/v1.0.233.md` and the 'what's new' note in
  `store/features.md` at ddfc30d.
- Beta: the beta commits 2c8c7cb (1.0.241), 3d7f74a (1.0.242), 9d2ef78 (1.0.243), and `docs/markets.md`.

Shown in: L = lifestyle videos (16:9 and Short, to upload), T = 1.0.233 tour (uploaded), S = 1.0.233 Short (uploaded),
R = Reddit post, D = Discord, P2 = second post (section 7).

| Feature | Shown in | Status | Since / check |
|---|---|---|---|
| Coding: Claude Code, Codex and other sessions live; a question's options; diffs | T, S, R, D | Public 1.0.199 | features.md@cebe783 'Coding' |
| Voice reply with local Whisper (Coding, Messaging): hold, release to review, tap to send | L (couch), T, R | Public 1.0.199 | 'Messaging': 'Voice reply as in Coding' |
| Bluetooth keyboard: `r` reply to an agent, Esc keeps the draft, `?` keys page, Ctrl+1..5 | L (cafe), T, R | Public 1.0.199 | 'Bluetooth keyboard' |
| Swipe the phone's 'On your glasses' preview to turn the glasses' page | L (cafe) | Public 1.0.199 | 1.0.170 |
| Pixel fonts made for the G2, Compare fonts | T | Public 1.0.199 | 'All modules' |
| Email: Gmail or IMAP, newsletter pictures, keyboard reply | T, R, D | Public 1.0.199 | 'Email' |
| Messaging through Beeper: voice notes to text, Translate to English | T, R, D | Public 1.0.199 | 'Messaging' |
| Pictures: Zoom, AI Readout, AI Labels | T | Public 1.0.199 | 'All modules', Images |
| Reader: send from Android's share sheet or the desktop Chrome extension | T, S, R | Public 1.0.199 | 1.0.181 |
| Reader: PDFs and EPUB books with Contents, bookmarks, Find | L (plane), T, R | Public 1.0.199 | 1.0.195-1.0.199 |
| Reader: browse the PC's folders | T, R | Public 1.0.199 | 1.0.196, as a 'Browse PC folders' row (the 'PC Library' tab is 1.0.233) |
| Reader: Ask AI (summary) and Send to a chat | T, S | Public 1.0.199 | 1.0.134, 1.0.154 |
| AI Chat: engine list with a local Ollama model, Claude, Codex, Gemini and more | L (store), T, R, D | Public 1.0.199 | 'AI Chat' |
| AI Chat: ask by voice (hold to talk in a chat) | L (store), R | Public 1.0.199 | `openAi` passes `hold` to `record` (main.ts@cebe783, line 2686) |
| Phone page: live preview of the glasses | T | Public 1.0.199 | 1.0.147 |
| Demo mode without a PC | R, D | Public 1.0.199 | store description at 1.0.199 |
| Reader tabs Clipped / Feed / PC Library | L (plane), T, S, R (coming) | 1.0.233, In Review | 1.0.219, names 1.0.225 |
| News feeds: your papers, access type and monthly allowance, preload, headline markers | T, S, R (coming) | 1.0.233, In Review | 1.0.209-1.0.221 |
| Reading offline from the phone's copies ('On phone' rows) | L (plane), T, R (coming), D | 1.0.233, In Review | 1.0.216 |
| Phone Reader card follows the glasses' list | T (3:41) | 1.0.233, In Review | 1.0.228 |
| Ctrl+6 opens the phone's Settings; red keyboard button; Settings folded into cards | T | 1.0.233, In Review | 1.0.206-1.0.211 |
| Markets: watchlist and detail page; Bloomberg through the bridge; Demo data | R (coming), D, P2 | Beta only, 1.0.241 | 2c8c7cb; estimates' currency fixed in 1.0.242 (3d7f74a) |
| Markets: Twelve Data quotes with the user's own key | R (coming), P2 | In no uploaded build yet | merged 2026-12-10 (287965a); app.json still 1.0.243; open: check on an installed beta (`docs/markets.md`) |
| Module strip on row 0 | not shown, not posted | Beta only, 1.0.243 | 9d2ef78 |

Summary: everything the posts describe as available today, and three of the four lifestyle scenes (cafe, couch,
store), is in public 1.0.199. The plane scene (offline reading, Reader tabs), the Feed and the Reader tabs in the
1.0.233 tour and Short, and the phone changes at the end of the tour wait for 1.0.233. Markets is beta only, and its
Twelve Data source is not yet in any uploaded build.

Note: a self-hoster's bridge comes from the GitHub repo and is current; the glasses and phone app is the version Even
Hub serves. The table is by app version.

## 2. Reddit: r/EvenRealities

Post type: a text post with links (Reddit autolinks plain URLs). Replace `https://www.youtube.com/watch?v=OzjeC5L65EA` and `https://www.youtube.com/shorts/MG6FFBWgG-8` with the two
new YouTube links after the uploads (section 6). Flair: check the subreddit; the 2026-12-03 draft in
`store/launch-posts.md` used EvenHub/AppDev.

### Title options

1. HUD Desk for G2: coding agents, chats, email, articles and AI chat from your own PC (new 1-minute video)
2. I made a 1-minute video of HUD Desk on the G2: a cafe, a plane, a couch, a store
3. HUD Desk update: answer coding agents, chats and a local AI by voice on the G2 (free, open source)

### Body (Reddit markdown, about 250 words with the links)

```markdown
I built HUD Desk for my own G2. It puts what runs on my PC on the glasses. It is free, open source, and nothing goes through a server of mine.

**What the public version (1.0.199) does**

- **Coding:** follow Claude Code, Codex and other agents live. Answer by voice (Whisper runs on your PC) or with a Bluetooth keyboard.
- **Messaging:** WhatsApp, Signal, Telegram and more through Beeper. Voice notes become text. Reply by voice.
- **Email:** Gmail or IMAP, with Gmail's keyboard shortcuts.
- **Reader:** send articles from Android's share sheet or desktop Chrome; open PDFs and EPUB books from your PC, with contents and bookmarks.
- **AI Chat:** a local Ollama model, Claude, Codex, Gemini and more, by voice, or Ask AI about what you are reading.

**Videos**

- 1 minute, four everyday situations (scenes made with AI; the glasses display is the real app): https://www.youtube.com/watch?v=OzjeC5L65EA
- As a Short: https://www.youtube.com/shorts/MG6FFBWgG-8
- 4-minute tour: https://www.youtube.com/watch?v=HtZRN_1xOh0

**Coming:** 1.0.233 adds Reader tabs, News feeds of your papers and offline reading on the phone. Then Markets: a watchlist with Twelve Data quotes (your own free key) or Bloomberg through your PC (needs your Terminal).

Some features in the videos are in the beta. They reach the public build when Even Realities approves the update.

**Install**

- Even Hub: https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass
- Demo mode needs no PC. For your own data: a Windows PC that stays on (Mac untested) and Tailscale on the PC and phone. Setup: https://huddesk.ai/?ref=reddit

iPhone is untested. If something breaks, tell me here or on GitHub: https://github.com/eugene8080/hud-desk
```

Screenshots, if Eugene attaches any: `store/screenshots/` only (invented data). The video links carry the post; for a
gallery, `01-coding-list.png`, `09-messaging.png` and `38-reader-clipped.png` match the text, but 38 shows the 1.0.233
tabs, so caption it 'Reader tabs: in 1.0.233, waiting for approval'.

## 3. Discord: Even Realities server

Post in the channel the server uses for sharing apps (`even-hub-help` is for help questions, `store/launch-posts.md`).
The `< >` round the two non-video links stops Discord from embedding them, so only the video shows a preview.

```markdown
**HUD Desk** for G2: your coding agents, chats, email, articles and AI chat, from your own PC. Free and open source; no server of mine.
New 1-minute video (scenes made with AI; the glasses display is the real app): https://www.youtube.com/watch?v=OzjeC5L65EA
Some features in it (offline reading, the Reader's tabs) are in the beta and reach the public build when Even Realities approves the update. Markets comes after that.
Install from Even Hub (demo mode needs no PC): <https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass>
Setup: <https://huddesk.ai/?ref=discord>
iPhone untested. Tell me what breaks.
```

## 4. YouTube: the two new lifestyle uploads

Files (in the main checkout, gitignored, `.local/video/lifestyle/out/`; read only here, nothing moved or re-rendered):

| File | Shape | Length | Sound |
|---|---|---|---|
| `hud-desk-lifestyle-16x9.mp4` | 1920x1080 | 72.3 s | silent |
| `hud-desk-lifestyle-16x9-music.mp4` | 1920x1080 | 72.3 s | Pixabay 'Product Launch' |
| `hud-desk-lifestyle-16x9-narrated.mp4` | 1920x1080 | 72.3 s | Pixabay 'Background Music' + AI narration |
| `hud-desk-lifestyle-9x16-short.mp4` | 1080x1920 | 58.4 s | silent |
| `hud-desk-lifestyle-9x16-short-music.mp4` | 1080x1920 | 58.4 s | Pixabay 'Product Launch' |
| `hud-desk-lifestyle-9x16-short-narrated.mp4` | 1080x1920 | 58.4 s | Pixabay 'Background Music' + AI narration |

The 58.4 s Short is under 60 s, so a music Content ID claim cannot block it worldwide (the 72.3 s 9:16 upload of
2026-12-09 was blocked for that reason; `docs/video/storyboard-lifestyle.md`, 'YouTube'). Eugene picks music or
narrated; the credit lines below cover both, delete the one not used.

### 16:9 video (a normal upload)

Title (67 characters): **HUD Desk on Even Realities G2: code, chat, read and ask AI by voice**
Alternative (60): Your own PC on G2 glasses: a cafe, a plane, a couch, a store

Description:

```text
HUD Desk puts your own PC on Even Realities G2 glasses: coding agents, chats, articles and books, and AI chat by voice. Free and open source.

Install: in the Even Realities app, open Even Hub and find HUD Desk.
Even Hub: https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass
Website and setup: https://huddesk.ai/?ref=youtube
Source (MIT licence): https://github.com/eugene8080/hud-desk

Some features in this video are in the beta: the plane scene (articles and books read offline from the phone, the Reader's tabs) is HUD Desk 1.0.233. It reaches the public build when Even Realities approves the update. Even Hub has 1.0.199 today; the cafe, couch and store scenes work in it.

0:00 At the cafe: answer a coding agent with any Bluetooth keyboard; swipe on the phone to turn the page
0:14 On the plane: articles and books offline, from the phone's copies (beta)
0:34 On the couch: read a chat, reply by voice (Whisper runs on your PC)
0:48 At the store: ask AI by voice, here a local Ollama model on your PC

What you need: Even Realities G2 and the Even Realities app (Android; iPhone untested). Demo mode works without a PC. For your own data: a Windows PC that stays on (Mac untested) and Tailscale on the PC and the phone. Cloud AI only if you choose it.

Scenes made with AI (people and places). The glasses display is the real app, recorded in the G2 simulator with invented data. Article: "Is There a Santa Claus?", The Sun (New York), 1897, public domain. Book: The Adventures of Sherlock Holmes, Project Gutenberg.
[music version] Music: "Product Launch" by viacheslavstarostin (Pixabay).
[narrated version] Music: "Background Music" by JonasBlakewood (Pixabay). Narration: AI voice (ElevenLabs).

#EvenRealities #SmartGlasses #HUDDesk #OpenSource
```

Chapter times are the shot starts of the 16:9 cut, measured on the files (cafe 0.00 s, plane 14.87 s, couch 34.53 s,
store 48.87 s); each chapter is longer than YouTube's 10 s minimum. The end card (4.8 s) has no chapter.

### 9:16 Short (58.4 s)

Title (57 characters): **HUD Desk on G2 glasses: a cafe, a plane, a couch, a store**
Alternative (61): Code, chat and ask AI on Even Realities G2: HUD Desk in 1 min

Description:

```text
HUD Desk puts your own PC on Even Realities G2 glasses: coding agents, chats, articles and books, and AI chat by voice. Free and open source.

Install: in the Even Realities app, open Even Hub and find HUD Desk.
Even Hub: https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass
Website and setup: https://huddesk.ai/?ref=youtube

Some features in this video are in the beta: the plane scene (reading offline from the phone) is HUD Desk 1.0.233. It reaches the public build when Even Realities approves the update. Even Hub has 1.0.199 today; the cafe, couch and store scenes work in it.

Needs G2 and the Even Realities app (Android; iPhone untested). Demo mode works without a PC; for your own data, a Windows PC and Tailscale.

Scenes made with AI; the glasses display is the real app (G2 simulator, invented data). Article: The Sun (New York), 1897, public domain. Book: The Adventures of Sherlock Holmes, Project Gutenberg.
[music version] Music: "Product Launch" by viacheslavstarostin (Pixabay).
[narrated version] Music: "Background Music" by JonasBlakewood (Pixabay). Narration: AI voice (ElevenLabs).

#EvenRealities #SmartGlasses #HUDDesk
```

Links in a Short's description and comments are not clickable (YouTube's change of 2023; not checked again today).
Set the Short's **Related video** (Studio > the Short > Details) to the 16:9 video, whose description links work.

### Pinned comment (both new videos; on the Short the links show as text)

```text
Install HUD Desk from Even Hub: https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass
Setup and every feature: https://huddesk.ai/?ref=youtube
Offline reading (the plane) is in 1.0.233, which waits for Even Realities' approval; Even Hub has 1.0.199 today.
Questions and bug reports: here, or https://github.com/eugene8080/hud-desk/issues
```

## 5. YouTube: the two videos already uploaded (what to change)

Read from the public pages on 2026-12-10. Both have the same title, 'HUD Desk for Even Realities G2 - The Superapp for
Code, Read, Message, AI Chat, Email', and the same description. That description already has the install links with
`?ref=youtube` (a 'Get it' block: Website, Even Hub, Source), but near the end. It does not say that its 'New: the
Reader' items are 1.0.233, which is not public yet.

Tour, https://www.youtube.com/watch?v=HtZRN_1xOh0 (4:00):

1. Move the 'Get it' block (Website, Even Hub, Source) up, to directly after the first paragraph. YouTube shows only
   the first lines before 'more'.
2. Replace the heading line 'New: the Reader' and its four bullets with:

   ```text
   Public on Even Hub today: HUD Desk 1.0.199. Parts of this video are from 1.0.233: the Reader's Clipped, Feed and PC Library tabs, the newspaper Feed, reading offline from the phone, Ctrl+6 and the phone's Reader card and red keyboard button (3:41). They are in the beta now and reach the public build when Even Realities approves the update.

   The Reader
   • Share an article from Android or Chrome and read it on your glasses.
   • Feed (1.0.233): your newspapers as headline lists. Free stories first, your subscriptions through your own sign-in in Chrome, your monthly allowance shown.
   • Ask AI to summarize an article, or send it to a friend's chat.
   • Books and PDFs open with their table of contents. Copies on your phone read offline (1.0.233).
   ```

   The first bullet drops 'the whole article ... not a teaser': under Eugene's wording rule it can read as getting
   round a paywall. Keep it if he prefers his own words.
3. Keep the chapters, 'What you need' and the credits as they are.

Short, https://youtube.com/shorts/ftVVKovQjOQ (57 s):

1. Replace the whole description: it is the tour's, and its chapter list (0:17 to 3:41) points to times the Short does
   not have. Use the Short description of section 4 with this beta paragraph instead of the plane one:

   ```text
   Most of this Short is HUD Desk 1.0.233: the Reader's Feed and Clipped tabs and your papers' headlines. 1.0.233 is in the beta and reaches the public build when Even Realities approves the update. Even Hub has 1.0.199 today: sharing an article, page by page reading, Ask AI and answering Claude Code work in it.
   ```

   and these credits: 'Demo data is invented. Article: "Is There a Santa Claus?", The Sun (New York), 1897, public
   domain.', then only those of the current credit lines that apply to the Short (it shows no book; the
   storyboard, `docs/video/storyboard-1.0.233.md`, plans it with captions and no narration, so check whether the
   Narration and Music lines apply before keeping them).
2. Optional: a title of its own, so the two videos do not share one, for example 'Read articles and answer Claude
   Code on G2 glasses: HUD Desk' (60 characters).
3. Set its Related video to the tour.

## 6. Schedule, 11-20 December (UTC)

| When (UTC) | What | Notes |
|---|---|---|
| Thu 10 Dec | Eugene reads this file, picks music or narrated, edits the two old descriptions (section 5) | no upload |
| Fri 11 Dec, by 13:00 | Upload the 16:9 lifestyle video and the 58.4 s Short (section 4); pinned comments; the Short's Related video | allow an hour for HD processing; paste the two URLs into sections 2 and 3 |
| Fri 11 Dec, about 14:00 | Reddit r/EvenRealities (section 2) | 14:00 UTC is 09:00 US Eastern and 22:00 GMT+8; answer comments the same day |
| Sat 12 Dec | Discord message (section 3) | one community per day |
| Sat 12 - Sun 13 Dec | Eugene uploads the Finance version with 'Add to submission' (TODOS.md; not a post) | target 12-13 Dec |
| Sun 13 Dec 16:00 | Week one ends | no new post; answer comments |
| When Even approves 1.0.233 | Eugene publishes it; edit the Reddit post's 'Coming' line ('1.0.233 is now public: ...'); reply once in the Discord thread; change the beta paragraphs of all four YouTube descriptions | not a new Reddit post |
| When the Finance version is public (review time unknown; 1.0.233 has been in review since 8 Dec) | Second Reddit post (section 7), Discord the next day | only after it installs from Even Hub |
| Sat 19 Dec | Last day for the second post | if the Finance version is not public by then: one comment in the first thread instead, saying Markets is in the beta |
| Sun 20 Dec 16:00 | Contest deadline: the nominated version reviewed and published | no posts that ask for use |

## 7. Second post (when the Finance version is public): draft to finish then

Finish only when the version is public. Check before posting: which data sources that build has (Twelve Data is
merged but not yet checked on an installed build, `docs/markets.md`); the open Twelve Data question on a free app where
each user brings a key (TODOS.md); screenshots with Demo data only, no real Bloomberg or other market data.

Title options:

1. HUD Desk <version>: a Markets watchlist on the G2, with the source and data time on every page
2. Stock prices on the G2: HUD Desk now has Markets (Twelve Data with your own key, or Bloomberg through your PC)

Body:

```markdown
HUD Desk <version> is now on Even Hub with a Markets module: a watchlist on the glasses and a detail page per ticker. Every page names its source, the data time and the delay. It reads prices only: no trading, no orders.

- **Twelve Data:** quotes with your own free API key, entered on the phone.
- **Bloomberg:** if you have a Terminal on your PC, prices and consensus estimates come through the HUD Desk bridge.
- **Demo data:** invented prices, to try it with neither.

<Demo data screenshots: the watchlist and one detail page>

Install: https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass
Setup: https://huddesk.ai/?ref=reddit
Earlier post: <link to the first post>
```

## 8. What Eugene must do himself

1. **Reddit:** read r/EvenRealities' rules on self-promotion and repeat posts. `store/launch-posts.md` has a draft of
   2026-12-03 as his link post (flair EvenHub/AppDev); if that went up, this one is an update post. Pick the flair. Post
   from his own account; answer comments the same day.
2. **Discord:** find the server's channel for sharing apps; read its rules; post from his own account.
3. **YouTube (channel QuietSignal):** upload the two lifestyle videos (his choice of music or narrated). In Details:
   'Altered or synthetic content' Yes (the people and places are AI-made); Made for kids No. Add the pinned comment;
   set the Short's Related video. If a music claim appears, dispute it with the Pixabay licence. Decide what to do
   with the blocked 72.3 s Short of 2026-12-09 (private or deleted). Edit the two old descriptions (section 5).
4. **Links:** paste the two new YouTube URLs into sections 2 and 3 before posting.
5. **When 1.0.233 or the Finance version is approved:** publish it in the portal, then do the edits in the schedule.
6. **Beta questions:** someone who asks for the beta can follow 'Newer builds' in the README; do not post the beta
   route in the main text.
7. **Afterwards:** GoatCounter (`docs/website.md`) shows the `?ref=reddit`, `?ref=discord` and `?ref=youtube` visits;
   Even's developer portal shows installs and weekly users.

## Not verified, not done

- Not verified: r/EvenRealities' and the Discord server's current rules and flairs (no browsing of those pages); the
  current YouTube rule on links in Shorts (from knowledge of the 2023 change); how long Even's review of 1.0.233 or
  the Finance version takes.
- Not done: no post, no upload, no change on YouTube, Reddit, Discord or Even Hub; no new video or screenshot (there is
  no Markets video; the second post needs Demo data screenshots); no app or bridge change; TODOS.md and
  `docs/worklog.md` not edited (the coordinator records the merge).

## 8. Reader tour (published 2026-12-19)

- YouTube, public 2026-12-19: https://youtu.be/6WYhAJ1o3lg, "HUD Desk Reader: your newspapers, books and PDFs on Even
  Realities G2" (2:35, 4K, narrated; source file `.local/video/reader/hud-desk-reader-tour-narrated-4k.mp4`, texts in
  `.local/video/reader/youtube-texts.md`). Beta note in the description (shows 1.0.443; public Even Hub is 1.0.300).
  Content ID claim "Launch Mode" (VelarioMusic) on the Pixabay track "Electronic Corporate" by orvien: no impact on
  reach, not a strike; not disputed.
- Discord, 2026-12-19: reply in the HUD Desk post in #even-hub-projects with the video link and the beta note
  (`?ref=discord`).
- Reddit r/EvenRealities: posted by Eugene 2026-12-19, title "I read the news, books and PDFs on my G2 now: HUD Desk
  Reader tour (2:35)", flair EvenHub/AppDev, video uploaded natively plus the YouTube link (`?ref=reddit`). Claude in
  Chrome cannot open reddit.com (enforced extension block, checked 2026-12-19), so Reddit posts stay manual.
- Discord: a second reply with the 1.0.300 video (https://youtu.be/UrxNhBCVZ6w), missing from the thread until now,
  and a third with the 4-minute 1.0.233 tour (https://youtu.be/HtZRN_1xOh0); both posted by Eugene 2026-12-19. The
  thread now has all four videos.
- YouTube Short, public 2026-12-19: https://youtube.com/shorts/CTJTIBP6Jj4, "Your news, books and PDFs on Even
  Realities G2 | HUD Desk by Quiet Signal #Shorts" (57.6 s, 9:16, narrated; file
  `.local/video/reader/hud-desk-reader-short-narrated.mp4`; portrait thumbnail "Read the news on your G2"; sync check
  0 violations). Same Content ID claim as the tour (no impact). Form filled by the coordinator, Publish approved by Eugene.
- Short follow-ups 2026-12-19 (Eugene's go): pinned comment on the Short "Full 2:35 tour of the Reader:
  https://youtu.be/6WYhAJ1o3lg · Website: huddesk.ai"; Discord reply in the HUD Desk thread "And the Reader as a
  58-second Short: https://youtube.com/shorts/CTJTIBP6Jj4" (sent by the coordinator).
