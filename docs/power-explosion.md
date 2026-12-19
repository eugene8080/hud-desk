# Power level 200,000,000: overload, then an explosion

Updated: 2026-12-16

The hidden Krakora command "detect power level" (also "power level", "detect power", "detect level", and the HUD
long-press menu's first row) reads a random power level. Since 2026-12-16 the reading runs from 1 to 200,000,000, and
a reading of exactly 200,000,000 ends in an explosion.

Eugene (2026-12-16): "detect power level should go from 1 to 200,000,000. and if it hits 200 million, it should flash
overload and then jarvis explodes (with an explode sound) with the explosion lasting another 10 seconds (10 sec build
up, 10 second explosion animation) after which a static screen fills two middle rectangles (like the sodium visor
dimensions). and user can say exit or stop or back to cancel out of the long animation."

Eugene (2026-12-16, on betas 1.0.396-1.0.398, with an annotated frame strip): "The cloud explosion is too cartoon like.
Especially the first cloud which has edges that are too sharp. Also get rid of the last static screen and just keep the
cloud with static sound. The static screen loads too slowly." Since then the cloud is drawn from fractal noise with a
dithered, particle edge, there is no static screen, and the hiss plays under the dissipating cloud.

![HUD build-up and explosion on the simulator](power-explosion/strip.png)

Animated: [power-explosion/boom.gif](power-explosion/boom.gif). The build-up on a surface without the HUD readout (the
Coding list): [power-explosion/list-buildup.png](power-explosion/list-buildup.png).

## Readings

`randomPowerLevel` in `app/src/wake-word.ts`:

- 1 in 10 scans (`POWER_LEVEL_EXPLOSION_SHARE`, 0.1) reads exactly 200,000,000.
- The rest keep the earlier skew over 1 .. 199,999,999: about 85% below 9,000,000, about 15% from 9,000,000 (OVERLOAD).
- Never 0.
- 9,000,000 .. 199,999,999 flash OVERLOAD and lock as before; nothing else changes for them.

## The sequence

```
phase        length  glasses                                   phone sound
-----------  ------  ----------------------------------------  ---------------------------
build-up     10.0 s  counter climbs, pegs at 200,000,000 over  beeps speed up (to 45 ms
                     the last 10% of the scan; OVERLOAD        apart) into one continuous
                     flashes faster and faster (every 4th      tone that rises to the end;
                     frame down to every frame)                OVERLOAD pulses close in
explosion    10.0 s  full screen: a glow blooms from the       crack, deep boom, rumble,
                     centre (0-1 s), one faint broken shock    crackling debris
                     ring; a hot fireball swells into a
                     turbulent cloud that rises and spreads
  dissipate  from 5 s  the cloud thins from its edges, sheds   the rumble cross-fades into
                     drifting particles and dims; black by     TV-static hiss (full by
                     9.7 s                                     7 s), all silent at 10 s
end                  the page underneath comes back exactly
```

- Build-up on the HUD styles with a power readout: the HUD's own Krakora panel draws it (`runPowerLevelEasterEgg` in
  `app/src/main.ts`, with the 200M timeline from `buildPowerLevelTimeline`). Its animator's end starts the explosion.
- Build-up on every other surface (lists, readers, Markets, HUD styles without a readout): the takeover draws it in the
  Sodium band, a scanner reticle at the left and the reading at the right (`renderBuildupFrame`).
- The band numbers come from the private style module `app/src/hud-home/styles/private/sodium-band.ts` (`BAND_Y0` 72,
  `BAND_H` 144). Public builds have no private modules, so `app/src/power-level-explosion.ts` holds them as constants.

## The cloud

`renderExplosionFrame` in `app/src/power-level-explosion.ts` (a pure function of the seeded scene and the time):

- Shape: an elliptical falloff from the centre (flatter below, domed on top), cut into by four octaves of value noise.
  The noise cuts little at first (a glowing ball) and deeply once it billows. Each octave is rotated by its own angle
  (no horizontal or vertical grain) and drifts upward at its own speed, the fine ones faster, so the cloud boils and
  rises. From 5 s an erosion term eats it from the thin parts inward.
- Shading: the billows are brighter than the gaps, the fine octaves add grain inside them, and a white-hot core cools
  over the first two seconds.
- Dither by perceived brightness. The simulator's captures show the 16 levels unevenly: level 1 at about 38% of full
  green, level 4 at 70%, every level from 9 up at 100% (`PERCEIVED`). A gray ramp therefore looks flat and bright, so
  the falloff comes from how many pixels are lit: each pixel rounds at random between the two levels around its wanted
  brightness, and below level 1 it is off or level 1. The faint edge is sparse, dim specks.
- Cost: about 90 ms a frame in Node on the PC (noise on a 2-pixel grid, interpolated). The glasses write is the limit.

## Cancel

At any point of the build-up or the explosion (including while the cloud dissipates under the hiss):

- Say **exit**, **stop**, **back** or **cancel**, without the wake word. Up to two other words may come with it ("stop
  it", "go back", "Okay Krakora, stop"); a longer sentence never cancels (`isPowerExplosionCancel`).
- Or double-click the ring.

Animation and sound stop at once and the page underneath comes back. All other ring input during the sequence is
swallowed. Any other words heard are ignored and logged (`Power level explosion: heard "..." (ignored, <phase>)`).

How the voice cancel works: when the sequence starts, `wakeWord.openWindow(until)` (`app/src/wake-word.ts`) holds a
follow-up window (no wake word) until the sequence's end. Each utterance in it goes to `runWakeCommand`, which during
the sequence only checks the cancel words. The window survives the wake word's normal restarts and closes with
`closeWindow()` at the end. A bridge without follow-up capture drops the window, so there only the double-click
cancels.

## Restoring the page exactly

The takeover is a cover in the screen-timeout layer (`cover`, `coverImage`, `uncover` in `app/src/screen-timeout.ts`):

- While covered, the app's own writes (clock, HUD feed, page changes) go to the logical page in the mirror only, as
  they do while the screen sleeps. The cover's own page and tiles go to the glasses.
- `uncover` rebuilds the logical page with its latest text and pixels, so the page comes back exactly, including
  changes made under the cover.
- The screen timeout does not run while covered, and input does not wake it.
- An app exit or a FOREGROUND_EXIT ends the sequence without a restore; the app's normal foreground repaint takes over.

The takeover page: container 1 is a full-screen, borderless, empty text with event capture (as the screen-timeout blank
page), so the app, its ring events and the microphone stay mounted; the image tiles sit above it. Layout `full`: four
288 x 144 tiles (the explosion); layout `band`: the two Sodium band rectangles (the takeover's own build-up).

## Frame rate on the G2

One 288 x 144 image write takes about 145-150 ms on the G2. The controller renders a frame for the current time,
writes only the tiles that changed (coalesced), and starts each pass at the next tile. Every noise frame changes all
four tiles, so the explosion is write-bound: expected on the G2 about 1.4-1.6 full-screen passes a second (four writes
plus a render of about 90 ms), and about 3.3 in the takeover's build-up (two tiles). Each pass draws the frame for its
own time, so a slow display shows fewer frames of the same 10 s, not a slower explosion. The bloom's core holds for
0.25 s and then spreads over about a second, so the first pass shows the core and the next the wide glow. Simulator,
2026-12-16: 8.1 passes (31.8 tile writes) a second; G2 not yet measured.

## Sound

`app/src/power-level-explosion-sound.ts`: the explosion is one 10 s buffer of computed samples (seeded, original
synthesis): crack, boom, rumble and debris crackles; from 5 s the rumble cross-fades into TV-static hiss (full at 7 s,
gone rumble at 8 s), and everything fades out over the last 1.2 s. `POWER_EXPLOSION_HISS_FROM` is also when the cloud
starts to dissipate. It plays through the phone's Web Audio context shared with the build-up sound, and only when the
power level sound is on (Settings, "Power level sound"). The build-up uses the oscillator schedule in
`app/src/power-level-sound.ts`. `scripts/render-power-explosion-preview.mjs` writes the whole 20 s sound to a WAV.

### Sound timing: from what the glasses show

Eugene (2026-12-16, beta 1.0.399 on the G2): "explosion is smooth now. But the audio always cuts out just before the
200m number refreshes onto the screen". The build-up sound ran on the nominal 145 ms frame clock, the G2 showed the
frames later (one image write takes 145-900 ms), and the boom started at the explosion phase, before the cover page and
its first tile were on the glasses: the tone ended, then silence, then the boom. On the HUD, the explosion phase also
closed the Krakora panel with `clearWakeCaption`, which stopped the build-up sound outright. The sound itself is
unchanged (samples and cue schedule identical to 1.0.399); only the playback changed. Since then
(`createPowerExplosionAudio` in `app/src/power-level-explosion-sound.ts`):

- One AudioContext for the whole sequence (the build-up player's, shared with the explosion player); nothing closes or
  suspends it. `clearWakeCaption` no longer stops the power level sound while the sequence runs.
- Every stop of either player logs its reason (`Power level sound stopped (command): <reason>`, `Power explosion sound
  stopped: <reason>`); during the sequence these lines also go to the bridge log next to the phase lines.

- The build-up sound steps by the frames the glasses have SHOWN: the HUD animator reports each acknowledged frame
  (`onShown` in `app/src/hud-home/hud-jarvis-anim.ts`), the takeover's build-up reports the frame of each pass after
  its first acknowledged tile. The lock phase starts when a lock frame is shown, from that frame's offset.
- The continuous tones (the scan's spin and tone, the lock's rising tone; cues with `hold`) reach their end pitch and
  HOLD there until the next phase starts or the boom takes over, so a late frame never leaves a gap.
- The boom starts when the explosion's first tile write is acknowledged (`deps.shown`), and the held tone fades out
  over 30 ms at that moment. If no explosion write is acknowledged within 1.5 s (`POWER_FIRST_FRAME_GRACE_MS`), the
  boom starts anyway.
- The explosion's 10 s are counted from that same moment, so the cloud's dissipation, the cross-fade into hiss and the
  end stay with the sound. A pass stops between tiles once the 10 s are up, so the end is at most one tile write late.
- The Settings sound test (`preview`) has no glasses and still plays on the nominal clock, with no holds.

`tests/power-explosion-sound-sync.test.mjs` drives the real sound code through a fake AudioContext against fake
glasses that acknowledge each write 300-900 ms late: no silence over 100 ms from the build-up into the boom, the boom
within 50 ms of the first explosion acknowledgement, for both the takeover and the HUD animator, and the handover is
the only stop. `tests/ui.test.mjs` ("the HUD 200M build-up sound is not stopped before the explosion is shown") runs
the real app on the HUD: no stop between the sound's start and the handover (it fails with the old `clearWakeCaption`).

The sound plays on the phone and the microphone is on the glasses, so the explosion should not reach the wake word.
Every utterance heard during the sequence and every phase change are logged to the bridge log (`[power-explosion]`)
to check that on the G2 against the `[wake-word]` capture lines.

## Code

```
file                                         what
-------------------------------------------  ----------------------------------------
app/src/power-level-explosion.ts             layouts, renderers, cancel words, the
                                             sequence controller
app/src/power-level-explosion-sound.ts       explosion samples (hiss in the fade),
                                             player, sound timing (shown frames)
app/src/power-level-sound.ts                 200M build-up schedule, held tones
app/src/hud-home/hud-jarvis-anim.ts          onShown: frame acknowledged
app/src/wake-word.ts                         readings, 200M timeline, held window
app/src/screen-timeout.ts                    cover / coverImage / uncover
app/src/main.ts                              hooks: start, voice and ring cancel,
                                             wake captions off during the sequence
tests/power-explosion.test.mjs               unit tests
tests/power-explosion-sound-sync.test.mjs    sound against late glasses
tests/ui.test.mjs                            the list takeover and double-click
scripts/check-power-explosion-simulator.mjs  simulator run and captures
scripts/render-power-explosion-preview.mjs   WAV preview
```
