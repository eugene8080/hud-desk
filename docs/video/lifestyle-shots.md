# HUD Desk lifestyle video: Higgsfield shot prompts

Generated: 2026-12-08. Updated: 2026-12-08 (the floating display on the wide shots). Eugene generates these in his
Higgsfield account; the coordinator's worker composites the REAL HUD Desk display over the POV clips, and as a floating
panel beside the person's head on the wide shots. AI makes only the people and the places, never the glasses' display.
Storyboard and build: docs/video/storyboard-lifestyle.md.

## For every shot

- 16:9, 1920x1080 or higher, 24-30 fps. Wide shots 6-8 s, POV clips 10-12 s.
- Add the composition line to every WIDE prompt (Eugene, 2026-12-08), as the last sentence:
  "Composition: his head in the left third of the frame, turned slightly to the right; leave the upper-right third clear and uncluttered (soft, out-of-focus background) for a floating display that will be added later. No screen, no hologram, no text in the image. Camera static or very slow."
  The build floats the real HUD Desk display in that upper-right third (the panel), screen-locked; a camera that moves
  more than about 3 % of the frame over the shot gets no panel (the cut to the POV shot shows the display). The 9:16
  cut keeps the head and the space right of it, not the middle.
- No readable text, logos, brand names or screens anywhere. No celebrity or real-person likeness.
- Same person in all four wide shots: use Higgsfield's character / reference feature with the same description, and a
  photo of Eugene's own G2 as the glasses reference (not Even's marketing photos).
- PERSON (edit as you like, then keep it identical): "a man in his late 30s with short dark hair and a navy overshirt,
  wearing slim black smart glasses that look like ordinary prescription glasses".

## 1. Cafe: coding with a Bluetooth keyboard

Wide: "Medium shot at eye level. PERSON sits at a small wooden table in a bright, quiet cafe, typing on a compact
wireless keyboard; a phone lies flat on the table beside it. He looks straight ahead through his glasses, not down at
the keyboard, focused, a slight smile. Soft morning window light, warm tones, shallow depth of field, other customers
blurred far behind. Slow push-in. No text, no logos, no visible screens. Composition: his head in the left third of the frame, turned slightly to the right; leave the upper-right third clear and uncluttered (soft, out-of-focus background) for a floating display that will be added later. No screen, no hologram, no text in the image. Camera static or very slow."

POV: "First-person view at eye level from a cafe table: the near edge of a wooden table with a compact keyboard at the
bottom of the frame, a coffee cup to one side, the cafe interior softly out of focus ahead. Almost static camera with a
tiny natural sway. The centre of the frame is calm and mid-dark. No people close, no readable text or logos."

## 2. Plane: reading saved articles and a book

Wide: "Medium close-up from the aisle. PERSON sits in a window seat of a calm airplane cabin at night, reading light
low, leaning back, gaze resting straight ahead, relaxed and absorbed as if reading. Now and then his thumb taps a slim
ring on his index finger. Dark sky in the window. Soft warm cabin light, shallow depth of field, gentle engine-hum
stillness. No text, no logos. Composition: his head in the left third of the frame, turned slightly to the right; leave the upper-right third clear and uncluttered (soft, out-of-focus background) for a floating display that will be added later. No screen, no hologram, no text in the image. Camera static or very slow."

POV: "First-person view from an airplane window seat at night: the seat back and a closed tray table straight ahead,
the cabin dimly lit, the window at the left edge showing a dark sky. Static camera with a faint vibration. Centre calm
and dark. No people, no readable text or logos."

## 3. Couch: messaging friends, lying back

Wide: "Medium shot from slightly above. PERSON lies on a sofa in a cosy living room in the evening, head on a cushion,
looking up at the ceiling through his glasses, smiling as if reading messages, then saying a short sentence quietly.
Warm lamp light, soft shadows, shallow depth of field. No phone in hand, no text, no logos. Composition: his head in the left third of the frame, turned slightly to the right; leave the upper-right third clear and uncluttered (soft, out-of-focus background) for a floating display that will be added later. No screen, no hologram, no text in the image. Camera static or very slow."

POV: "First-person view lying on a sofa, looking straight up at a plain living-room ceiling, a warm lamp glow at one
edge, evening. Static camera with a very slow subtle drift. Centre calm and mid-dark. No text."

## 4. Supermarket: asking AI about nutrition

Wide: "Medium shot in a clean supermarket aisle with generic unlabelled products. PERSON holds a plain white yogurt tub
with no readable label, looks at it, then looks straight ahead and says a short question quietly. Bright even light,
shallow depth of field. No brand names, no readable labels, no other faces close. Composition: his head in the left third of the frame, turned slightly to the right; leave the upper-right third clear and uncluttered (soft, out-of-focus background) for a floating display that will be added later. No screen, no hologram, no text in the image. Camera static or very slow."

POV: "First-person view in a supermarket dairy aisle: shelves of plain, unlabelled tubs and bottles softly out of focus,
one plain white tub held low at the bottom of the frame. Almost static, slight natural sway. Centre calm. No readable
labels, no brand names, no people close."

## Stills first

Eugene's AI stills (still-1-cafe, still-2-plane, still-3-couch, still-4-store, about 1344x756) are the wide shots until
the clips exist: a 4.8 s slow push-in, upscaled with lanczos. Only the exact file names are used, plus a still a situation
names in scripts/make-video.mjs (the cafe's final still is still-1-cafe_v2.jpeg, used by that name); other files are drafts. The panel floats in the upper-right third, on the side he faces; positions tuned for one
picture apply only to that exact file (`panel.fit` in scripts/make-video.mjs), so a redo or a clip that follows the
composition line above gets the default placement. Nothing from the lifestyle folder's reference/ subfolder (other people's product photos) goes into the video,
and none of Even's marketing images is used as a reference or an overlay.

## Save as

wide-1-cafe.mp4, pov-1-cafe.mp4, wide-2-plane.mp4, pov-2-plane.mp4, wide-3-couch.mp4, pov-3-couch.mp4,
wide-4-store.mp4, pov-4-store.mp4 in the main checkout's .local/video/lifestyle/ (or tell the coordinator where they are).
The build takes, for situation N, exactly these names (a clip .mp4/.mov before a picture .png/.jpg/.jpeg/.webp), and for a
wide shot without one the still-N-<slug> picture. Any other name is treated as a draft and ignored.
