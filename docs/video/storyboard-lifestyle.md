# HUD Desk lifestyle video: storyboard and build
Updated: 2026-12-10 (UTC)

Eugene's idea (2026-12-08): four everyday situations, 60-90 s. Each is an AI-made WIDE shot of a person wearing smart
glasses, then a THROUGH-THE-LENS shot: the real HUD Desk display, recorded in the official G2 simulator with the store
fixture (invented data), over an AI-made first-person clip. AI makes only the people and the places, never the display.
Shot prompts: `docs/video/lifestyle-shots.md` (Eugene generates the 8 clips in his Higgsfield account). Until the clips
exist, his four AI stills are the wide shots (below).

Generator: the 1.0.233 tour's pipeline (`docs/video/storyboard-1.0.233.md`): `scripts/make-video.mjs --lifestyle`
(recording and the shot list), `scripts/video-compose.py` (lifestyle section: shots, cuts, joins),
`scripts/video-assets.mjs --lifestyle` (the voice transcripts and the local model's answer), the fixture
`scripts/store-preview.mjs` with `STORE_VIDEO=1` and `STORE_LIFESTYLE=1`. Every clip here is silent; the coordinator adds
music, and in one version narration, on the joined cuts ('Sound' below).

## The four situations

Badges as in the tour (gesture name, or key caps; typed text shows one key cap per character). One caption per situation,
on its wide shot and its POV shot; no step captions.

| #  | Situation    | Caption                                          | Steps on the glasses (input)                                                                                             | Data |
|----|--------------|--------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------|------|
| L1 | Cafe         | At the cafe: code with any Bluetooth keyboard    | POV clip `pov-1-cafe.mp4` once (~10 s, no loop; last frame holds if the shot rounds longer). HUD synced to his hands (measured on `source-720p/pov-1-cafe.mp4`): typing badges/`r`+`retry tests.` until ~3.2 s; Escape leaves the draft; tap contact ~3.50 s (no Tap badge: phone preview tap is a no-op); swipe ~5.10-5.35 s with a Swipe badge and Pg1/3→Pg2/3 at ~5.20 s (`turnGlassPage` → `flipReader` for Coding openReader text; simulator drives ring-down). Fixture: long answered Nightly sync (c90e12), 2+ pages. Switch: `CAFE_PHONE` in make-video.mjs L1. | thread c90e12 (invented, lifestyle long answer) |
| L2 | Plane        | On the plane: your articles and books, offline   | The Reader with the PC out of reach: rows '[Web\|On phone]', '[EPUB\|On phone]'. Tap: the 1897 article ('Read from the phone'); Swipe: page 2; Double tap: back; Swipe: the book; Tap: opens it on its printed contents (where the setup left it: not Project Gutenberg's licence header at its start, coordinator review 2026-12-08); Hold, swipes: Contents; Tap: the Contents list; Swipe: 'I.' of 'A SCANDAL IN BOHEMIA'; Tap: 'To Sherlock Holmes she is always *the* woman.' | public domain: The Sun, 21 Sep 1897; Sherlock Holmes (Gutenberg #1661) |
| L3 | Couch        | On the couch: chats and voice replies            | Tap: Sam's chat (film night on Friday); Hold to talk: 'Listening...'; Release: Whisper's text, 'Tap to send'; Tap: 'sent' | Sam, Ana, Leo: invented |
| L4 | Supermarket  | At the store: ask AI by voice                    | Tap: New chat, the engine list; Tap: Ollama (local model); Hold to talk; Release: the question, 'Tap to send'; Tap: Thinking (dots); the answer from the local model | local answer, below |
| -  | End card     | HUD Desk / for Even Realities G2 / eugene8080.github.io/hud-desk | none                                                                                                    | -    |

The first and the last shot (wide 1, the end card) carry a small fixed line: 'Scenes made with AI. The glasses display is
the real app.' The plane's POV shot carries the public-domain credit line.

Findings while recording (2026-12-08, simulator): the Coding options list is a firmware list. The ring's swipes and taps
move and pick in it; the keyboard's arrows and Enter reach the app (Diagnostics logs them) but do not move or pick there.
Module lists open with the cursor on the module row (row 0): the plane and the store set the cursor with silent swipes
before recording.

Cafe hand-sync (2026-12-08, cafe-swipe): Eugene's tap+swipe POV (`source-720p/pov-1-cafe.mp4`, identical timing to the
FlashVSR 2x `pov-1-cafe.mp4`): duration 10.03 s at 24 fps; typing until ~3.2 s; tap contact peak ~3.50 s (phone-region
motion 3.34-3.55 s); swipe right-to-left ~5.10-5.35 s (motion peak ~5.01-5.22 s). Phone 'On your glasses' strip
(`glasses-strip.ts`): tap does nothing; horizontal swipe left = next page via `turnGlassPage` → `flipReader` (Coding
threads open through `openReader`, so they page). The cafe POV shot sets `once`+`realtime`: the clip plays from the
start with no loop and no crossfade back; a shot longer than the clip holds the last frame. Older Q&A cafe recording
replaced by this hand-synced capture.

## The floating display on the wide shots (Eugene, 2026-12-08)

Like a product film's 'floating display', but always the REAL frames: each wide shot carries a panel that plays that
situation's own recording (the same capture as its POV shot), never anything drawn by AI. In `scripts/video-compose.py`
(LifestyleCut.wide, constants LS_PANEL_* and LS_BACKING*):

- Black keyed out by a screen blend, the frames scaled smoothly to the panel, a green glow; a slight perspective turn (the
  left edge, toward the person, 10 % shorter), as if a panel a little in front of and beside him.
- On the side the person faces, opposite his head (Eugene, 2026-12-08): 16:9 about 35 % of the width beside the head (the
  upper-right third by default; `panel.side: 'left'` mirrors it); 9:16 half the width at the top, the caption below.
  Screen-locked: no tracking. It fades in over 0.3 s from 0.7 s into the shot.
- It plays the capture live on the POV shot's paced clock, from a step per situation (`panel` in
  `scripts/make-video.mjs`): cafe from the start (the Coding list, the question, its options), plane from the start (the
  article and its page turn), couch from the start (the chat, Listening), store from the send ('Tap to send', Thinking,
  then the answer appears).
- A dark translucent backing (40 % black, soft edges, the scene under it blurred a little) where the panel's area is
  bright or busy (mean luminance above 0.30, or fine detail above 0.035, measured on the shot's first frame); none where
  it is dark and plain. On the four stills all eight wide shots (both cuts) get it.
- A clip whose camera travels more than 3 % of the frame (phase correlation of small grey frames, 6 a second) gets no
  panel, and the build says which clip: the cut to the POV shot then carries the display. Checked 2026-12-08 on test
  clips: a static frame 0 %, a 400 px pan 18.8 % (no panel), a 5 % push-in 2.1 % and the handheld conference-room clip
  0.5 % (panel kept). `out/report.json` lists per cut and situation the source, panel yes/no, the motion and the backing.

Stills (2026-12-08): `still-N-<slug>.jpeg` in the lifestyle folder is the wide shot for situation N while no `wide-N-*`
exists: a 4.8 s Ken Burns push-in (5 %), upscaled with lanczos. Only exact names count (`wide-1-cafe.mp4`,
`pov-1-cafe.mp4`, `still-1-cafe.jpeg`, any of .mp4 .mov .png .jpg .jpeg .webp, a clip first), or the still a situation
names in `scripts/make-video.mjs` (`still`): any other file is a draft and is never used, however new. The cafe's final
still is `still-1-cafe_v2.jpeg` (Eugene, 2026-12-08: final, used by that name, not renamed or copied); a later
`wide-1-cafe` clip still comes first.

Placement rule: by default the panel floats in the upper-right third and the 9:16 cut is centred at 36 % of the width, the
layout the prompts ask for (head in the left third, looking right: the panel on the side he faces). Positions tuned by eye
for one picture are a situation's `panel.fit` in `scripts/make-video.mjs` (x, y, w, side, cropX, backing) and apply only to
that exact file, named with the first 12 hex digits of its SHA-1; any other picture or clip gets the default, the build
logs it and `out/report.json` says `placement`. Tuned 2026-12-08 for the first stills: still-1-cafe.jpeg (head centre),
still-2-plane.jpeg (head right of centre, looking right: the panel over the aisle and overhead bins, about 47 px clear of
his face at 1080p; the 9:16 crop keeps his head left of it), still-3-couch.jpeg (crop only), still-4-store.jpeg. Every
panel is upper right, on the side he faces. The final cafe still (`still-1-cafe_v2.jpeg`: head in the left third, looking
right) has no tuned position, so it takes the default: the panel upper right in front of his gaze, the backing over the
bright windows. Its green lenses are accepted (Eugene, 2026-12-08: a promo convention for 'he is reading something'). The `reference/` subfolder (other people's
product photos) is never read, and no Even marketing image is used.

## Logo (Eugene, 2026-12-08)

The HUD Desk icon he uploaded to Even Hub (`store/icon/hud-desk-icon.png`, 24x24 white pixel art '[>_]'), scaled only by a
whole number with nearest neighbour, with a soft dark shadow: 240 px (x10) on the end card above 'HUD Desk' in both cuts,
and 96 px (x4) on the first shot in the corner opposite the disclaimer line (16:9 bottom right, 9:16 top left), fading
out from 3.0 s over 0.5 s. No other use.

## Offline (the plane)

Demo mode keeps no phone copy (`app/src/main.ts` openOffline), so the plane runs with a non-demo pairing code that carries
an invented address (`https://your-pc.example.ts.net:8443`); the fixture still answers every call and nothing is reached.
Setup: the phone copy's database is cleared, the article and the book are opened once online (the app keeps both), then the
page loads with `&offline=1`: the fixture's health, capabilities and threads calls fail like an unreachable bridge
(TypeError 'Failed to fetch'), and the app opens the Reader on the phone's copy, as in airplane mode. The 'Feed {3}' tab is
the three News articles the app's own background sync saved while online.

## AI output (all local, no cloud, no paid call)

- L4: Windows' speech voice read each candidate question into a WAV, the local whisper.cpp (ggml-base.en, the bridge's
  options) transcribed it, and the transcript went to the local Ollama model `qwen4-35b-a3b-ctx128k:latest` as a
  standalone AI Chat question through the bridge's own AI Chat code (web search off). The answer is accepted only when
  every protein and sugar figure per 100 g is plausible for plain Greek yogurt (protein 8-11.5 g, sugar 2.5-5 g; reference
  about 9-10 g and 3-4 g). First question 'What is the nutrition of plain Greek yogurt per 100 grams? Keep it short.':
  refused (its whole-milk line gave protein ~6.5 g). Second, clearer question 'Plain Greek yogurt, per 100 grams, how much
  protein, sugar, fat and how many calories, answer in four short lines.' (Whisper's text): accepted, protein ~9-10 g,
  sugar ~3-5 g, fat ~0-4 g nonfat/low-fat and ~8-10 g whole milk, ~59-97 kcal; the answer is shown as the model wrote it.
  Both tries are in `.local/store-assets/video-yogurt-answer.json`.
- L3: Whisper's transcript of 'Count me in. I will pick something funny and bring dessert. See you at seven.' is
  'I will pick something funny and bring dessert. See you at 7.' (Whisper dropped the first three words); the video shows
  Whisper's text.

## Sound: music and narration (coordinator, 2026-12-09 UTC)

Conclusion (2026-12-09, Eugene: v4 'it's fixed'). The audible cause was LEVEL, not the encoder or the resampler: v3 already
used Windows AAC (and its .mov had no AAC) and still sounded wrong; v4 changed no encoder. Measured: ffmpeg's default
44.1->48 kHz resampler differs from soxr by -96 to -106 dB below 16 kHz (-52 dB at 16-20 kHz), inaudible; ffmpeg's
native AAC has about 10 dB more coding error than aac_mf on a null test, not shown to be audible. v4's music-only master
is 4 dB louder than v3 (-10 vs -14 LUFS): this loud, hard-limited track sounds flat and thin turned down. YouTube plays
every upload at -14 LUFS, so viewers hear it at v3's level. Upload the .mp4 (Eugene heard no difference from the PCM
.mov; the .mov files were deleted, and remux from `music/master441-*.wav` if one is needed). The video-pipeline AAC
worker (vp-aac) was stopped and its uncommitted work discarded at his request; video-pipeline main is unchanged.

Masters v4, current (2026-12-09, Eugene on studio headphones: v3 'still sounds compressed and lossy'). v3's null tests
could not see the 44.1->48 kHz resample (both sides were resampled). v4 (`music/lifestyle_master_441.py`): everything at
the sources' own 44.1 kHz (music MP3s 256k, ElevenLabs narration MP3s 128k mono), no resampler anywhere; the music-only
master is the decoded MP3 at -1.0 dB and nothing else (the MP3s decode with samples above full scale: Product Launch 734
samples, +0.97 dBFS; Jonas Blakewood 381, +0.87), the loop joins excepted; -10.0 LUFS, true peak +1.4 dBTP (the source's
own intersample overs). Narrated as in v3 (-15.7 LUFS, -1.0 dBTP). .mov carries the 24-bit WAV as is (-c:a copy).
A/B check: `ab/A-original-mp3-decoded-minus1dB.wav` vs `ab/B-from-our-video-mov.wav`, 0-16.7 s: 91 % of sample frames
identical, the rest 1 LSB at 24-bit (-144 dBFS). Source facts: Product Launch -8.9 LUFS, LRA 3.5 LU, true peak +1.1 dBTP,
crest 10.2 dB (a hard-limited master); Jonas Blakewood -9.6 LUFS, LRA 8.2 LU; both have content to 22 kHz. v3: `music/v3/`.

Masters v3 (2026-12-09, Eugene: 'it lost bass ... take the originals and do the mix again'). Null tests against the
original MP3s found the one lossy step: ffmpeg's own AAC encoder in the .mp4 (null -23 dB overall, -33 dB below 250 Hz;
band levels still within 0.1 dB). `music/lifestyle_master.py` now decodes each original MP3 once to 32-bit float and does
the beds and mixes in float (no 16-bit intermediates; the narrated voice stem alone is limited at -3 dBFS, the music never),
writes 24-bit WAV masters, and the cuts are muxed twice: `out/hud-desk-lifestyle-<cut>-<version>.mov` (PCM 24-bit, for
upload) and `.mp4` (Windows Media Foundation AAC `aac_mf` 320k: null -32.8 dB, -43.9 dB below 250 Hz). Checked: the
music-only .mov nulls -127.9 dB against the original (bit-exact apart from level); the narrated .mov nulls -124.5 dB on
an undocked stretch. Levels: music-only -14.0 LUFS, -2.6 dBTP; narrated -15.7 LUFS, -1.0 dBTP. v1/v2 files: `music/v1/`,
`music/v2/`. (A null test against a seeked MP3 decode is invalid: the 44.1->48 kHz resampler restarts on another sub-sample
grid; decode from the start.) video-pipeline used the same native encoder: worker vp-aac (2026-12-09) adds a choice.

Mix v2 (2026-12-09, Eugene: v1 'lacks bass, narrow', both versions). Measured on v1: the chain kept each source's
spectrum and stereo width exactly (Product Launch is itself narrow: L/R correlation 0.91); only the level differed
(music-only -16 LUFS, the source -9) and in the narrated mix the whole bed sat 15 dB under the voice (correlation 0.98
under the voice, bass 4 dB lower than v2). v2 (`music/lifestyle_mix_v2.py`, AAC 256k): music-only at -14 LUFS (YouTube's
playback reference; peak -4.6 dBFS); narrated: voice -15 LUFS, music -17 LUFS between lines, and under the voice only the
mid channel above about 200 Hz is lowered (-10 dB; bass -2 dB, stereo side -3 dB), so the bed keeps its low end and width
(under the voice: correlation 0.75-0.81, side/mid -8 to -10 dB); -15.7 LUFS, peak -1.3 dBFS. v1 files: `music/v1/`.
The v1 description below is kept for its placements and sources.

Two versions of each joined cut, made from the silent joins with the same picture (`-c:v copy`):
`hud-desk-lifestyle-<16x9|9x16>-music.mp4` (music only, -16 LUFS) and `...-narrated.mp4` (voice -16 LUFS, music
-22 LUFS between lines and 9 dB lower under the voice, 0.25 s down / 0.6 s up, limiter at -1.5 dBFS; measured -15.6
LUFS, peak -1.0 dBFS; with the narrated bed below -15.5 LUFS, -0.9 dBFS). The scene clips stay silent.

Music, music-only version: Pixabay 'Product Launch' (viacheslavstarostin, id 630803, Pixabay Content License; Eugene's
pick 2026-12-09: only 0-20 s, louder after that). 0-16.735 s once, then 10.335-16.735 s (two bars at 75 BPM, 6.400 s) repeated, 20 ms
equal-power joins (9 joins), 3 s fade out on the end card. The loop points were chosen by matching the 3 s of rhythm
before each point; three- and four-bar loops inside 0-20 s matched badly (scores 0.16-0.22 vs 0.37).

Music, narrated version (Eugene, 2026-12-09: 'Product Launch' has too many percussion beats under the voice):
Pixabay 'Background Music' (JonasBlakewood, id 618629, Pixabay Content License), 60.4 s, 107.9 BPM. It plays from
6.089 s (a bar line in its intro; 0.5 s fade in) to 36.200 s, jumps back 8 bars (two turns of its 4-bar chord cycle) to
18.421 s (20 ms join at 30.11 s in the cut), and plays on to its own ending, which lands on the end card (music 72.09 s;
1.5 s fade at the end). 5- and 6-bar jumps would have fit the length without the intro skip but cut across the chord
cycle. Script `music/narrated_bed.py`, mixer `music/lifestyle_mix_narrated.py` (writes only `mix-narrated.wav`).

Narration: ElevenLabs, voice 'Noah - Confident Canadian Narrator', eleven_v4, one take per line (about 540 credits).
Each line stays inside its own shot (the cut's shots start at 0, 5.03, 14.86, 19.89, 34.52, 39.55, 48.85, 53.88 and
67.45 s; 0.3 s crossfades):

| Shot        | At (s)  | Line |
|-------------|---------|------|
| cafe wide   | 0.50    | This is HUD Desk: your computer on G two glasses. |
| cafe POV    | 5.52    | At the cafe, type to your coding agent on any Bluetooth keyboard. Swipe on the phone to turn the page. ('Swipe' at 10.0 s; his swipe 10.2 s) |
| plane wide  | 15.30   | On a plane, your computer is out of reach. |
| plane POV   | 20.40   | Articles and books you have opened stay on your phone, so the Reader still works. Tap to open, swipe to turn the page. |
| couch wide  | 34.95   | On the couch, read your chats on the glasses. |
| couch POV   | 42.35   | Hold to talk. Whisper turns your voice into text on your own computer. Tap to send. |
| store wide  | 49.30   | At the store, ask AI by voice. |
| store POV   | 54.88 / 62.38 | Pick an engine, even a local model on your own computer. / Ask your question, and the answer appears in front of you. (one take split at its pause, so 'the answer appears' meets the answer at 63.9 s) |
| end card    | 67.90   | HUD Desk, for Even Realities G two. |

Files (gitignored, in the lifestyle folder): `narration/n1-...mp3` to `n9-...mp3`, `music/` (the track, `bed-loop.wav`,
`voice-stem.wav`, `mix-music.wav`, `mix-narrated.wav`, and the two scripts that made them: `music_loop.py`,
`lifestyle_mix.py`). A rebuilt cut with other shot lengths needs the placements above checked again.

## YouTube: a Short over 60 s with a music claim is blocked (2026-12-09 UTC)

Eugene uploaded the 9:16 cut (72.3 s, shown as 1:13) as a Short. YouTube blocked it globally: 'claimed content that
exceeds the length limits set by the copyright holder'; no strike. YouTube's rule (support.google.com/youtube/answer/15424877):
any Short longer than 1 minute with an active Content ID claim of any type is blocked worldwide. The limit is the
Short's length, not the length of the music in it. Which track and which claimant: not yet read (Studio, claim details).
Ways out: dispute the claim with the Pixabay licence (the Short plays again when the claim is released); a 9:16 cut of
59 s or less (a claim then only takes the ads); or music with no Content ID claim (YouTube Audio Library). The 16:9
version uploaded as a normal video is not under this rule.

## The Short: 9:16, 58.4 s (2026-12-10 UTC)

Eugene, 2026-12-10: "make the vertical Short 59 s or less". A third cut, `9x16-short`: the 9:16 layout, the same four
situations and end card, shorter shots. Each scene's `short` in `scripts/make-video.mjs` (and `SHORT_END`) sets its
lengths, rounded up to whole 16-frame blocks; a POV keeps the 9:16 cut's pacing up to its cut, so everything inside a
shot happens at the same second as in the 9:16 cut. `scripts/video-compose.py` refuses to join a Short over 59 s and
deletes the old file. Build: `node scripts/make-video.mjs --lifestyle --cut short` (the other cuts are not touched).

| Shot       | 9:16 (s) | Short (s) | What the Short leaves out |
|------------|---------:|----------:|---------------------------|
| cafe wide  |    5.333 |     4.800 | the last 0.53 s |
| cafe POV   |   10.133 |     7.467 | the end of his hands clip, 2.3 s after the swipe's page turn |
| plane wide |    5.333 |     4.267 | the last 1.07 s |
| plane POV  |   14.933 |     8.533 | everything from the hold (`until: 5`): the Contents menu, the list and the chapter ('To Sherlock Holmes she is always *the* woman.'); it ends on the book's printed contents, 2.0 s after the book opens |
| couch wide |    5.333 |     4.267 | the last 1.07 s |
| couch POV  |    9.600 |     9.600 | nothing |
| store wide |    5.333 |     4.267 | the last 1.07 s |
| store POV  |   13.867 |    13.333 | 0.53 s of the answer's hold (the answer is on screen 3.6 s) |
| end card   |    4.800 |     4.267 | 0.53 s |
| joined     |   72.267 |    58.400 | 8 crossfades of 0.3 s in both |

Shot starts in the Short: 0, 4.500, 11.667, 15.633, 23.867, 27.833, 37.133, 41.100 and 54.133 s.

The POV framing stays the centred 9:16 crop (Eugene, 2026-12-10: "no good, go back to the original sub 1 minute
version"). Tried the same day and rejected, both 9:16 cuts: (1) a crop moved per situation (cafe centred at 66 % of
the clip's width, plane 35 %, store 42 %) to show the phone swipe and the plane finger: "shows half the keyboard";
(2) the cafe and plane clips as a wider band at the bottom with black above (cafe 24-86 % of the width, plane 6-77 %):
"no good". Code reverted (commits 99c5f8d and 57346eb). He chose the original framing over both, knowing the centred
crop leaves out the cafe phone (67-78 % of the clip's width) and the plane hand (23-37 %).

Sound (script `music/lifestyle_master_short.py` in the lifestyle folder, gitignored like the other mix scripts; the same
v4 chain: 44.1 kHz, no resampler, float, 24-bit WAV masters `music/master441-short-music.wav` and `-narrated.wav`, muxed
with `-c:v copy` and Windows `aac_mf` 320k):

- Music-only: Product Launch 0-16.735 s, then the same two-bar loop (joins at 16.74, 23.14 ... 55.14 s), 3 s fade out on
  the end card; the decoded MP3 at -1.0 dB. -10.0 LUFS, true peak +1.4 dBTP (the source's own overs, as v4).
- Narrated: Jonas Blakewood from 1.640 s (a bar line in its intro, two bars before v4's 6.089 s; its beat comes in at
  6.3 s, during the cafe POV) to its own ending with no jump; 0.5 s fade in, 0.6 s fade out with the picture; the cut
  ends 0.36 s before the track's last decay (below -50 dB). Voice, bed and ducking as v4. -16.2 LUFS (v4 -15.7: more of
  the Short is under the voice), true peak -1.0 dBTP.
- Narration: the same nine takes, each at the same offset inside its shot as in the 9:16 cut (the script reads the shot
  starts of both cuts from the clips and stops if a line would reach the next shot's crossfade): 0.500, 4.987 ('Swipe'
  at 9.44 s, his swipe 9.70 s), 12.100, 16.133, 24.283, 30.617, 37.567, 42.080 / 49.580 (n8 split as in v4; 'the
  answer appears' with the answer at 50.8 s) and 54.567 s.

Output in `out/`: `hud-desk-lifestyle-9x16-short-music.mp4` and `hud-desk-lifestyle-9x16-short-narrated.mp4`, 1080x1920,
picture 58.400 s, AAC 58.421 s (the encoder's last frame). For YouTube: upload one of these as the Short. The 72.3 s
9:16 joined files (`hud-desk-lifestyle-9x16.mp4`, `-music.mp4`, `-narrated.mp4`) were deleted 2026-12-10 at Eugene's
request ("delete these three that are over one minute"); their shot clips in `out/9x16/` and the WAV masters remain.
A build with no `--cut` (or `--cut 9x16`) makes the silent `hud-desk-lifestyle-9x16.mp4` again.

## The Short rendered with HyperFrames (2026-12-10 UTC)

Eugene, 2026-12-10: "render the lifestyle short with hyperframes. start a new folder. don't overright". Made: the same cut
through HyperFrames (CLI 0.10.28 through the pinned plugin launcher), with no extras: no new titles, captions or
transitions (those wait on his answer). Nothing in `out/`, `out/9x16-short/` or `music/` changed: the project reads byte
copies, SHA-1 checked against the sources (`asset-sha1.txt`).

- Folder `hyperframes/` in the lifestyle folder (gitignored): the project `lifestyle-short/` (`index.html` is the whole
  composition; `assets/shots/` the nine shot clips of `out/9x16-short/`; `assets/sound/` the two WAV masters;
  `assets/vendor/gsap.min.js` GSAP 3.15.0 from the CLI's own vendored copy, so the render browser fetches no CDN), the
  renders in `hyperframes/out/`, and two measuring scripts, `compare_with_ffmpeg_cut.py` and `contact_sheet.py`.
- Composition: the nine shots as `<video>` clips on two alternating lanes at the Short's shot starts (frames 0, 135,
  350, 469, 716, 835, 1114, 1233, 1624; times rounded down to 4 decimals, so no shot loses its first frame). Each
  incoming shot's opacity rises linearly over 0.3 s (the same mix as ffmpeg's xfade=fade); the first shot fades in from
  black over 0.5 s, the end card out over 0.6 s. One `<audio>` carries the master; the variable `soundtrack` (music only
  by default, or narrated) picks it. `check`: 0 errors, one warning `first_frame_empty` (frame 0 is black, as in the
  published file).
- Render: `render --quality delivery --fps 30 -o ../out/hud-desk-lifestyle-9x16-short-hf-music.mp4`, and the same with
  `--variables '{"soundtrack":"assets/sound/master441-short-narrated.wav"}'` for `-hf-narrated.mp4` (1 min 12 s and
  1 min 5 s). Telemetry off (`HYPERFRAMES_NO_TELEMETRY=1`); no usage note or feedback sent to HeyGen. The preview
  (Studio) was not started: it is a long-running server (CLAUDE.md 'Terminal policy') and opens the default browser.

Measured against the published files (`hyperframes/out/compare-music.json`, `compare-narrated.json`,
`contact-hf-vs-published.png`):

|                     | Published (ffmpeg join)                        | HyperFrames                                        |
|---------------------|------------------------------------------------|----------------------------------------------------|
| Picture             | 58.400 s, 1752 frames, H.264 High yuv420p 30 fps | 58.400 s, 1752 frames, H.264 High yuv420p 30 fps |
| Video bit rate      | 4.8 Mbit/s, a key frame every 1 s, no colour tags | 9.3 Mbit/s, 8 key frames (every 8.3 s), tagged BT.709 |
| File (music only)   | 37,572,201 B                                   | 69,593,348 B                                       |
| Sound               | AAC-LC 44.1 kHz 320 kbit/s (Windows aac_mf), 58.421 s | AAC-LC 48 kHz 192 kbit/s (ffmpeg's own AAC), 58.400 s |
| Music-only level    | -10.1 LUFS, true peak +0.5 dBTP                | -11.4 LUFS, true peak -1.3 dBTP                    |
| Narrated level      | -16.2 LUFS, true peak -1.0 dBTP                | -16.2 LUFS, true peak -1.1 dBTP                    |

- Timing: the same. Per-frame PSNR, HyperFrames against published: median 39.5 dB, minimum 35.8 dB, no frame under
  35 dB. In every shot the same frame matches better than the published frame one before or after, so no shot slipped
  by a frame. Sound against the master: lag 0.0 ms.
- Picture fidelity: the published file is closer to the shot clips, at half the bit rate. Six mid-shot frames against
  the source clips: published luma 48.5-55.9 dB, chroma 48.2-58.3 dB; HyperFrames luma 45.7-49.1 dB, chroma 40.7-48.6 dB.
  In the glasses panel of the four POV shots, HyperFrames chroma is 36.4-40.4 dB (published 44.9-48.7 dB). The
  difference sits on thin saturated green: the glasses' text and 'HUD Desk' (the contact sheet's |diff| x8 row).
  HyperFrames decodes each clip to images and composites them in the browser; the published join mixes in yuv420p. The
  exact lossy step inside HyperFrames is not traced. Whether it shows at normal size: not checked by Eugene.
- Colour: mean difference under 0.5 of 255 levels (Y +0.2, U and V -0.4): no matrix or range shift.
- Music-only sound: HyperFrames turns the loud passages down. Of the 0.5 s windows, those whose master peak is above
  -3 dBFS (111 of 116) lose 0.1-1.75 dB (median 1.2 dB); the quieter ones pass at 0 dB. Sample peak -1.5 dBFS. A hand
  run of the CLI's own ffmpeg mix (amix normalize=0, float, 48 kHz) and AAC steps keeps the level (-10.1 LUFS,
  +0.5 dBFS), so the limiting happens in another stage of the render (not traced). Null test after level match: the
  residual is 23.1 dB below the music and 25.6 dB below the narrated mix, which is ffmpeg's own AAC encoder (the v3
  notes above measured -23 dB for it). YouTube plays both files at -14 LUFS, so the level difference is not heard
  there; the limiting still changes the music-only track's peaks.
- Narrated sound: level unchanged (gain -0.04 dB); the narrated master peaks at -1.0 dBTP and passes.
- Claude Eyes (narrated render): 58.4 s, nine scenes S1-S9 (15 cuts: the glasses' page changes inside the POV shots
  count as cuts), all nine narration lines in the transcript, and the glasses text read by OCR (the code, the 1897
  article, the yogurt answer).
- The two HyperFrames renders have identical pictures (PSNR inf).

To edit it in Studio: `node %USERPROFILE%\.claude\skills\hyperframes\scripts\plugin-cli.mjs preview` in
`hyperframes/lifestyle-short/` (an Orca terminal tab).

## Build

```
# once: the voice transcripts and the checked answer (Ollama on 127.0.0.1:11434, local Whisper)
node scripts/video-assets.mjs --lifestyle
# Orca terminal tabs (CLAUDE.md 'Terminal policy'):
#   'Store fixture':  $env:STORE_VIDEO='1'; $env:STORE_LIFESTYLE='1'; node scripts/store-preview.mjs   (ffmpeg on PATH)
#   'G2 Simulator':   as in scripts/make-video.mjs's header
node scripts/make-video.mjs --lifestyle --capture        # record L1-L4, then build
node scripts/make-video.mjs --lifestyle                  # build again from the recordings (e.g. when the AI clips arrive)
node scripts/make-video.mjs --lifestyle --join           # join the order.txt lists again
node scripts/make-video.mjs --lifestyle --cut short      # build and join only the vertical Short (also: 16x9, 9x16)
```

Folder: `VIDEO_LIFESTYLE_DIR`, else the main checkout's `.local/video/lifestyle/` (gitignored). Eugene's clips go in it as
`wide-N-<slug>.mp4` and `pov-N-<slug>.mp4` (N = 1 cafe, 2 plane, 3 couch, 4 store; exact names only, a clip before a
picture; a wide shot falls back to `still-N-<slug>`). The build picks them up by itself; until a source exists its shot is a placeholder:

- wide: a black card with the situation's name where the head will be and the expected file name, the floating panel in
  its place; clip name `NN-<slug>-wide-placeholder.mp4`;
- POV: the tour's conference-room clip (`.local/video/background/`), blurred hard and dimmed, behind the glasses;
  `NN-<slug>-pov-placeholder.mp4`.

With the clips: a wide shot is cut to 5 s from 0.3 s in (all the clip has when it is shorter, never more than 6 s),
cover-cropped to the cut's shape (the 9:16 cut around the situation's cropX: the head and the space right of it). A POV clip is blurred a little (sigma 1.2 at 854 px)
and darkened to 86 %; a longer recording loops it with a 1 s crossfade, except a scene with `once`/`realtime` (cafe): the
clip plays once from the start and the last frame holds. The end card sits over the last wide shot, blurred and dark.

Output in `<folder>/out/`:

- `16x9/` (1920x1080), `9x16/` and `9x16-short/` (1080x1920; the Short, below): one clip per shot, `01-cafe-wide`, `02-cafe-pov`, ... `09-end`; the tour's
  clip format (H.264 High yuv420p, 30 fps, GOP 30 closed, AAC 48 kHz silent track, whole 16-frame blocks), so any subset
  joins with `-c copy`. `order.txt` per folder: delete or add lines; a hand-edited list is kept (it may name a placeholder
  or its real clip: the build finds the other).
- `hud-desk-lifestyle-16x9.mp4`, `hud-desk-lifestyle-9x16.mp4`, `hud-desk-lifestyle-9x16-short.mp4`: the shots of each
  order.txt with 0.3 s crossfades, a 0.5 s fade in and 0.6 s fade out, silent. The Short is refused (and its old file
  deleted) when its shots would join to more than 59 s.
- `hud-desk-lifestyle-contact-sheet.png`: one frame per shot, a row per cut. `capture/LN/`: the recordings.
