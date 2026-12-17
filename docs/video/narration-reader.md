# HUD Desk Reader tour: narration
Updated: 2026-12-16 (UTC)

One line per tour scene of `docs/video/storyboard-reader.md`, for ElevenLabs (made by the coordinator when Eugene says
go; no credits spent yet). Plain spoken English, no hype words, at most 2.3 words a second of the planned scene length
(checked by count below). Say 'HUD Desk' as "HUD Desk", 'G2' as "G two", 'PDF' as "P D F". Start times are planned; the
build places each clip at its scene's real start and lengthens a scene whose clip is longer. Clip file:
`.local/video/reader/narration/scene-RNN.mp3`.

Wording rules (store/promo-posts-2026-12.md): first person or plain description, no claim about Even's product, nothing
that reads as getting round a paywall (the papers' full text comes from the user's own subscriptions in the PC's
Chrome; say "papers you follow, paid or free", never "free articles"), no real names or data, no hype. Every figure and
quote spoken comes from the real answers in the storyboard's 'AI output'.

| #   | Start | Length | Words | Narration |
|-----|-------|-------:|------:|-----------|
| R01 | 0:00  | 6 s    | 11    | This is the Reader in HUD Desk, on G two glasses. |
| R02 | 0:06  | 8 s    | 16    | Found an article on your phone? Share it from Chrome on Android, and pick HUD Desk. |
| R03 | 0:14  | 6 s    | 10    | On your computer, one click in Chrome sends the page. |
| R04 | 0:20  | 5 s    | 6     | It arrives in the Clipped list. |
| R05 | 0:25  | 7 s    | 11    | The Feed tab holds the papers you follow, paid or free. |
| R06 | 0:32  | 7 s    | 14    | Your computer fetches the full articles ahead of time, so they open at once. |
| R07 | 0:39  | 9 s    | 14    | Each one is the whole article, not a preview. Swipe to turn the page. |
| R08 | 0:48  | 8 s    | 14    | Double tap for the headlines, and read the paper through, one story after another. |
| R09 | 0:56  | 10 s   | 18    | Books open with their contents. Here is The Adventures of Sherlock Holmes, a public-domain book from Project Gutenberg. |
| R10 | 1:06  | 20 s   | 44    | Hold for the menu and ask: how did Holmes solve The Red-Headed League? The model on your computer finds the passages that matter. The League kept the pawnbroker out of his shop, and the assistant's worn knees gave away a tunnel to the bank. |
| R11 | 1:26  | 18 s   | 40    | It reads P D Fs too. This annual report is invented for the demo. Ask for an analysis: free cash flow fell from seventy-five million to two, borrowing paid the dividend, and one customer is thirty-eight percent of a segment. |
| R12 | 1:44  | 6 s    | 9     | Keep on phone saves a copy on your phone. |
| R13 | 1:50  | 12 s   | 26    | On a plane, with no internet and no computer, the Reader still opens. The documents you opened, and the papers' ready articles, are on the phone. |
| R14 | 2:02  | 7 s    | 12    | Pages, contents and bookmarks still work. Ask AI waits for your computer. |
| R15 | 2:09  | 11 s   | 16    | Back online, send the report to a friend's chat. You see the message before it goes. |
| R16 | 2:20  | 10 s   | 18    | Then add a comment. Hold to talk, and Whisper turns your voice into text on your own computer. |
| R17 | 2:30  | 5 s    | 6     | Find HUD Desk on Even Hub. |

Total 155 s (2:35). Highest rate: R10 and R11, 2.2 words a second.

## What each line rests on

- R06, R13: *Ready in advance* preload and the offline sync of those articles (docs/reader.md 'News feeds' and 'Reading
  without the PC'). A paper set to *When I open it* fetches nothing ahead; the line says "the papers' ready articles".
- R10: answer (a) in the storyboard (long-document path, so "finds the passages that matter", not "reads the whole book").
  "Worn knees" and "a tunnel to the bank" are in the answer's step 2 and in the story.
- R11: answer (b) at Effort Off: free cash flow 75.4 -> 2.4 million; dividends 53.5 million against 65 million of new
  borrowing; 38 % of Industrial Sensors revenue from one customer. "Seventy-five million to two" rounds 75.4 and 2.4.
- R14: Pages, Contents, Go to and Bookmarks work on the phone copy; Ask AI, Fetch again, Send to a chat and Delete say
  *This needs your PC*.
- R16: the comment is a Messaging voice reply after Send to a chat, not a field in the share review (no such field in
  1.0.300).

## On-screen captions (tour)

Short captions, one per step, as in the 1.0.233 tour. The note line carries credits.

| #   | Captions in order | Note line |
|-----|-------------------|-----------|
| R01 | The Reader | |
| R02 | In Chrome on Android: Share / Pick HUD Desk / Sent to HUD Desk | Invented page. |
| R03 | On the desktop: one click in Chrome | |
| R04 | It arrives in Clipped | |
| R05 | Tap the tab row / Feed: your papers, paid or free | Invented papers. |
| R06 | A paper's headlines: / ready, - read | |
| R07 | The full article, fetched ahead / Swipe: page by page | |
| R08 | Double tap: back to the headlines / The next story / Or J on a keyboard | |
| R09 | PC Library / Hold, then Contents / Jump to a story | Public-domain book (Project Gutenberg #1661). |
| R10 | Hold, then Ask AI / Ollama: the model on your PC / Type the question / Long document: the most relevant excerpts / The answer | Answer from a local model on this PC. |
| R11 | A PDF from the PC Library / Ask AI / The answer | Invented company and figures. Answer from a local model on this PC. |
| R12 | Hold, then Keep on phone | |
| R13 | Airplane mode / Read from the phone | |
| R14 | Pages and Contents work / Ask AI: This needs your PC | |
| R15 | Send to a chat / Pick the chat / Review / Tap to send | Demo: nothing is sent. |
| R16 | Hold to talk / Whisper on your PC / Tap to send | Demo: nothing is sent. |
| R17 | Find HUD Desk on Even Hub | |
