# Power level 200,000,000: overload, then an explosion

Updated: 2026-12-16

The hidden Jarvis command "detect power level" (also "power level", "detect power", "detect level", and the HUD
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

- Build-up on the HUD styles with a power readout: the HUD's own Jarvis panel draws it (`runPowerLevelEasterEgg` in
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
  it", "go back", "Hey Jarvis, stop"); a longer sentence never cancels (`isPowerExplosionCancel`).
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
                                             player
app/src/power-level-sound.ts                 200M build-up schedule
app/src/wake-word.ts                         readings, 200M timeline, held window
app/src/screen-timeout.ts                    cover / coverImage / uncover
app/src/main.ts                              hooks: start, voice and ring cancel,
                                             wake captions off during the sequence
tests/power-explosion.test.mjs               unit tests
tests/ui.test.mjs                            the list takeover and double-click
scripts/check-power-explosion-simulator.mjs  simulator run and captures
scripts/render-power-explosion-preview.mjs   WAV preview
```
