# Reddit and Discord posts: the Reader in HUD Desk 1.0.233

Generated: 2026-12-08 (worker store-1232; draft only, nothing posted). Needs Eugene's review and his own account to post.
Facts checked 2026-12-08 against `bridge/reader-news.mjs`, `app/src/phone-news.ts`, `docs/reader.md` and `docs/self-host.md`.
Wording rules (Eugene): his own experience, no claim about Even's product; no archive copies and nothing that reads as
getting round a paywall; no private data. Post only after the 1.0.233 listing is public on Even Hub (or say it is a beta).

## Posting order

Rules for every community: read its self-promotion rules and pick the flair first; post in one community per day; answer
comments the same day. Link the website with the source tag, no link shorteners (Reddit's spam filter removes them).

1. Day 0: r/EvenRealities (link `https://eugene8080.github.io/hud-desk/?ref=reddit`), then the Even Realities Discord
   channel the server uses for sharing apps, the same day or the next (link `https://eugene8080.github.io/hud-desk/?ref=discord`).
2. Day 1-2: the short video on X (uploaded to YouTube 2026-12-08: Short https://youtube.com/shorts/ftVVKovQjOQ, tour https://www.youtube.com/watch?v=HtZRN_1xOh0; channel QuietSignal).
   Link the video in the Reddit thread. Record it from the simulator with the store fixture (docs/website.md).
3. Later: r/smartglasses, once the first thread has settled (read its rules; some subreddits want a flair or an
   announcement day).

## Reddit: title options

1. I read whole news articles on my G2 now, not teasers (HUD Desk 1.0.233)
2. A Reader for G2 that shows the full article: your own papers, share from Android, offline on the phone
3. Reading the news on the G2: Clipped, Feed and PC Library tabs (open source, runs on your PC)

## Reddit: body (Reddit markdown, about 250 words)

I wanted to read the news on my G2 without squinting at previews. With the built-in reader I mostly got the teaser, so I
built a Reader into HUD Desk, my open-source plugin for the G2.

**What it does**

- **Clipped**: share a page from Android's share sheet, or from desktop Chrome with the extension, and the whole article
  lands on the glasses. PDFs and EPUB books too, with contents, bookmarks and find.
- **Feed**: a tab of your papers. Each shows what you get from it (subscribed, free stories, free, or how much of your
  monthly allowance is used). Headlines have markers for fetched, opened and not fetched yet.
- **PC Library**: browse your own folders on the PC and open a file.
- **Offline**: the phone keeps what you opened, so it works on a plane.

**Full text, exactly**

You get the full article when it is free, when it is one of a metered paper's free stories, or when you subscribe to the
site and are signed in to it in Chrome on your PC (the extension uses your own login). If a page only gives a teaser, the
row says so.

**Your own papers**

On the phone: Settings > Reader > News. Pick from 21 presets (12 papers), or type an address: an RSS/Atom feed, or a
paper's front page (Kind: Front page). Up to 30 feeds, no fork and no code edit. An RSS feed works everywhere. A front
page that is not a preset uses a general rule (article links with a date or a long slug), so most news sites work, but not
every one. For a site you subscribe to, add it to "Fetch through the PC's Chrome" and allow it in the extension.

**What you need**

- A Windows PC that stays on (macOS untested), with Tailscale on the PC and your phone.
- The bridge: one setup command in PowerShell as Administrator; it asks before it installs Git, Node.js or Tailscale.
- The Even Realities app on your phone; HUD Desk installs from Even Hub. I have not timed a first install for someone else; allow an evening, most of it the
  Tailscale and Windows prompts.

Free, MIT licence, runs on your own machine; cloud AI only if you pick it.

Video tour (4 min): https://www.youtube.com/watch?v=HtZRN_1xOh0
Website: https://eugene8080.github.io/hud-desk/?ref=reddit
Source: https://github.com/eugene8080/hud-desk
Even Hub: https://hub.evenrealities.com/catalogue/com.eugene8080.orcaglass

iPhone untested. If something breaks, tell me.

## Screenshots to attach (all in `store/screenshots/`, invented data except the one public-domain article)

1. `39-reader-feed.png`: the Feed tab with the access type of each paper.
2. `40-reader-headlines.png`: a paper's headlines with the markers.
3. `46-reader-article-public-domain-p1.png`, `47-reader-article-public-domain-p2.png`: a full article, pages 1 and 2 of 3.
   Caption: "Public-domain example: The Sun (New York), 21 September 1897."
4. `38-reader-clipped.png` and `phone-reader.png`: the tabs on the glasses and on the phone.
5. Sharing, real captures of the public-domain demo page (`store/screenshots/`): `51-share-android-sheet.png` (Android share sheet
   with HUD Desk), `52-share-android-added.png` (the share page: Added to HUD Desk) and `53-share-chrome-button.png` (the Chrome
   extension button with its OK badge and the Sent note). Best three if Reddit's limit is tight: 51, 53, 52.

## Even Realities Discord (about 80 words)

Attach `39-reader-feed.png`, `46-reader-article-public-domain-p1.png`, `51-share-android-sheet.png` and `53-share-chrome-button.png`
(`38-reader-clipped.png` if the channel allows more).

> **HUD Desk 1.0.233 has a new Reader** for the G2: the whole article, not a teaser. Tabs: Clipped (share from Android or
> Chrome), Feed (your papers, with free stories first and your monthly allowance shown) and PC Library. Add your own papers
> on the phone (RSS or a front page). Reads offline from the phone. Free and open source; runs on your own PC over
> Tailscale. https://eugene8080.github.io/hud-desk/?ref=discord
> 57-second video: https://youtube.com/shorts/ftVVKovQjOQ
> iPhone untested. Tell me what breaks.
