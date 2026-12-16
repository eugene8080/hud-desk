# Power level 200,000,000: overload, explosion, static

Updated: 2026-12-16

The hidden Jarvis command "detect power level" (also "power level", "detect power", "detect level", and the HUD
long-press menu's first row) reads a random power level. Since 2026-12-16 the reading runs from 1 to 200,000,000, and
a reading of exactly 200,000,000 ends in an explosion.

Eugene (2026-12-16): "detect power level should go from 1 to 200,000,000. and if it hits 200 million, it should flash
overload and then jarvis explodes (with an explode sound) with the explosion lasting another 10 seconds (10 sec build
up, 10 second explosion animation) after which a static screen fills two middle rectangles (like the sodium visor
dimensions). and user can say exit or stop or back to cancel out of the long animation."

![HUD build-up, explosion and static on the simulator](power-explosion/strip.png)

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
explosion    10.0 s  full screen: white flash (0.4 s), a       crack, deep boom, rumble,
                     billowing fireball, three shockwave       crackling debris, fading
                     rings, debris streaks, then a rising      out over the last 1.5 s
                     smoke cloud with falling embers, black
static        5.0 s  TV snow in the two Sodium Visor band      faint hiss
                     rectangles (288 x 144 at y 72, x 0 and
                     x 288), fading in and out
end                  the page underneath comes back exactly
```

- Build-up on the HUD styles with a power readout: the HUD's own Jarvis panel draws it (`runPowerLevelEasterEgg` in
  `app/src/main.ts`, with the 200M timeline from `buildPowerLevelTimeline`). Its animator's end starts the explosion.
- Build-up on every other surface (lists, readers, Markets, HUD styles without a readout): the takeover draws it in the
  Sodium band, a scanner reticle at the left and the reading at the right (`renderBuildupFrame`).
- The band numbers come from the private style module `app/src/hud-home/styles/private/sodium-band.ts` (`BAND_Y0` 72,
  `BAND_H` 144). Public builds have no private modules, so `app/src/power-level-explosion.ts` holds them as constants.

## Cancel

At any point of the build-up, explosion or static:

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
288 x 144 tiles; layout `band`: the two Sodium band rectangles.

## Frame rate on the G2

One 288 x 144 image write takes about 145-150 ms on the G2. The controller renders a frame for the current time,
writes only the tiles that changed (coalesced), and starts each pass at the next tile. Expected on the G2: about 1.6
full-screen passes a second in the explosion (four tiles) and about 3.3 in the build-up and static (two tiles). The
white flash holds for 0.4 s so all four tiles show it. The simulator writes faster (about 29 tile writes a second);
see the worklog entry for the measured numbers.

## Sound

`app/src/power-level-explosion-sound.ts`: the explosion and the hiss are computed samples (seeded, original synthesis)
played through the phone's Web Audio context shared with the build-up sound, and only when the power level sound is
on (Settings, "Power level sound"). The build-up uses the oscillator schedule in `app/src/power-level-sound.ts`.
`scripts/render-power-explosion-preview.mjs` writes the whole 25 s sound to a WAV.

The sound plays on the phone and the microphone is on the glasses, so the explosion should not reach the wake word.
Every utterance heard during the sequence and every phase change are logged to the bridge log (`[power-explosion]`)
to check that on the G2 against the `[wake-word]` capture lines.

## Code

```
file                                         what
-------------------------------------------  ----------------------------------------
app/src/power-level-explosion.ts             layouts, renderers, cancel words, the
                                             sequence controller
app/src/power-level-explosion-sound.ts       explosion and hiss samples, player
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
