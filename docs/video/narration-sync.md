# Narration-to-slide sync method (reusable for any G2 app video)
Updated: 2026-12-19 (UTC)

Why this exists: placing narration clips from planned beat starts drifts whenever a slide changes inside a beat
(e.g. a question card switching to an answer card) or when a voice line is re-recorded at a different pace. This method
makes sync mechanical and verifiable on the **final rendered video**: the compositor emits the exact rendered cue
timeline (`cues.json`), solves audio placement from declarative word anchors (`sync-<cut>.json`), and refuses delivery
if `scripts/video-sync-check.mjs` reports any violation.

## 1. Rendered cue sheet (`cues.json`)

The compositor must write `<video-dir>/cues.json` directly from its **frame-rendering loop** (recording the first and
last actual rendered frame of every visual element: slide in/out, question card, answer card, zoomed callout, end card)
— never from hand-estimated plan numbers.

```json
{
  "fps": 30,
  "totalFrames": 1696,
  "duration": 56.5333,
  "video": "hud-desk-reader-short-narrated.mp4",
  "beats": [
    { "id": "S6", "start": 32.5333, "end": 45.8667, "startFrame": 976, "endFrame": 1376 }
  ],
  "cues": [
    {
      "id": "s6_question",
      "beat": "S6",
      "kind": "question_card",
      "label": "Fed PDF inflation question card",
      "appear": 36.7333,
      "disappear": 39.0667,
      "appearFrame": 1102,
      "disappearFrame": 1172
    },
    {
      "id": "s6_answer",
      "beat": "S6",
      "kind": "answer_card",
      "label": "Fed PDF answer (b) with zoomed PCE & funds rate",
      "appear": 39.0667,
      "disappear": 45.8667,
      "appearFrame": 1172,
      "disappearFrame": 1376
    }
  ],
  "clips": [
    { "id": "S6b", "file": "short-S6b.mp3", "beat": "S6", "start": 39.2667, "end": 45.2667, "duration": 6.0 }
  ]
}
```

## 2. Declarative sync map (`docs/video/sync-<cut>.json`)

Tracked in git alongside the storyboard. Maps each narration clip to:

- `slideCue` or `slideCues`: the cue ID(s) in `cues.json` whose visible span holds the clip.
- `minLead` / `minTail`: minimum silence before clip start (after the slide appears) and after clip end (before the
  slide disappears).
- `anchors`: word-level rules tying spoken words to specific visual cues:
  - `word`: spoken token to match (case-insensitive, punctuation stripped).
  - `aliases` *(optional)*: alternate Whisper/ASR spellings (e.g. `["4.1%", "4.1"]` for `"four"`, `["pdfs"]` for `"PDF"`).
  - `occurrence` *(optional, 1-indexed)*: pick the Nth match inside the clip window when a word repeats.
  - `cue`: cue ID from `cues.json`.
  - `rule`:
    - `"after_appear"` — `word.start >= cue.appear + minOffset` and `word.start <= cue.disappear` (use for answer cards,
      page turns, or share sheets that must already be visible before the narrator names them).
    - `"while_visible"` — `cue.appear + minOffset <= word.start <= cue.disappear`.
    - `"before_disappear"` — `word.end <= cue.disappear - minOffset`.
  - `minOffset` / `maxOffset` *(optional, seconds)*: lead/lag margin relative to `cue.appear`.

Example entry:

```json
{
  "id": "S6b",
  "beat": "S6",
  "file": "short-S6b.mp3",
  "slideCue": "s6_answer",
  "minLead": 0.15,
  "minTail": 0.30,
  "anchors": [
    { "word": "It", "cue": "s6_answer", "rule": "after_appear", "minOffset": 0.15 },
    { "word": "answer", "cue": "s6_answer", "rule": "after_appear", "minOffset": 0.20 },
    { "word": "four", "aliases": ["4.1%", "4.1"], "occurrence": 1, "cue": "s6_answer", "rule": "after_appear", "minOffset": 0.20 }
  ]
}
```

## 3. Solving clip placement during compose

1. Render each beat (lengthening in 16-frame blocks if needed for clip duration + tail; refuse if total exceeds the
   cut's duration cap, e.g. `58.0 s` for a Short) and record every cue's exact rendered `[appearFrame, disappearFrame)`.
2. For each clip in the sync map, solve `clip.start` from the rendered cue timestamps and ElevenLabs `words.json`:
   ```text
   clip.start = max(
     slide_span.appear + lead,
     max over after_appear/while_visible anchors of (cue.appear + minOffset - word_offset_in_clip),
     previous_clip.end + 0.05
   )
   ```
3. Verify `clip.start + clip.duration <= slide_span.disappear - minTail`, emit `cues.json`, and run
   `scripts/video-sync-check.mjs` as a hard gate before mastering/delivery.

## 4. Verifying the final rendered video (`scripts/video-sync-check.mjs`)

Never rely on the plan or pre-mix timestamps alone. After rendering the final narrated MP4:

1. **Pre-delivery check (ElevenLabs `words.json`, run automatically inside compose):**
   ```sh
   node scripts/video-sync-check.mjs \
     --cues .local/video/<cut>/cues.json \
     --sync docs/video/sync-<cut>.json \
     --words .local/video/<cut>/narration/words.json
   ```
2. **Final render verification (re-measured from the rendered MP4 audio via Eyes):**
   ```sh
   eyes index ".local/video/<cut>/<final-narrated>.mp4"
   node scripts/video-sync-check.mjs \
     --cues .local/video/<cut>/cues.json \
     --sync docs/video/sync-<cut>.json \
     --words .local/video/<cut>/narration/words.json \
     --eyes <eyes-id>
   ```

The script checks:
- Total video duration against `maxDuration` (if set in the sync map).
- Zero overlapping clips.
- Every clip's `start`/`end` against its slide cue span (`minLead`, `minTail`).
- Every word anchor against both ElevenLabs `words.json` (if passed) and Eyes Whisper word timestamps re-measured from
  the final MP4 (if `--eyes` is passed).

Exit code `0` means `0 violations`. Any failure prints a violation table and exits `1`; the compose pipeline refuses to
deliver until fixed. Add `--json` for machine-readable output.
