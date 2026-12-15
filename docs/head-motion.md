# G2 head motion

## Run the probe

Open **Settings → Help → Advanced → Diagnostics → Head motion test** on the phone. Keep the Even app open and wear the connected glasses. Start at pace **100** (SDK default). The SDK offers P100 through P1000 without documenting the unit. The display shows the measured frequency in Hz.

Each prompt lasts three seconds. Face forward and hold still, look up, look down, turn left, turn right, tilt your left ear toward your shoulder, then tilt your right ear toward your shoulder. Move at the start of each prompt and hold the pose until the next one. Keep your gaze level when turning. The phone shows raw X, Y and Z, sample count, arrival rate and still-pose min, max and jitter (population standard deviation). The glasses show the current prompt and compact readings. The summary gives the mean and sample count for the last 1.4 seconds of every pose. Tap **Show summary** and **Copy summary** to share the results. The app stores the last usable calibration and reporting pace locally. Raw samples stay in memory.

Stop on the phone or double-tap the glasses to cancel. The app requests reporting off on completion, cancellation or loss of foreground. Leaving a calibrated Sodium Haze HUD open with its motion option enabled starts a separate reporting session. Reporting can increase battery use.

## Interpret the summary

The SDK 0.0.16 delivers three doubles in system event 8. It does not identify the source, axis order, sign or units.

- Held poses on distinct axes with opposite signs around the still reading suggest angles. The summary names the raw axis and sign for looking up, turning right and tilting right. The HUD uses the measured excursion of the guided poses as its scale.
- A still vector near 1 or 9.8 with approximately constant magnitude across the held poses, level turns close to neutral, and distinct pitch and roll response suggests gravity. The HUD uses the gravity direction for pitch and lateral tilt. Gravity does not measure yaw.
- Repeated movement spikes that return near baseline suggest rates. The probe reports that possibility without integrating them into a pose. Poor separation or too few samples leave the mapping unknown.

The probe estimates these patterns from the seven gestures. It cannot establish firmware sensor semantics or angle units. Repeat on a physical G2 at different paces to determine the real event rate and axis signs and to see whether values hold with the head held at an angle.

## Try Sodium Haze

Set **Settings → HUD home → Sodium Haze → Head-motion HUD (test)** to **On**. The setting starts Off. With no saved calibration it uses the measured G2 mapping at P100, with up-positive X for pitch, right-positive Y for roll, and a gravity magnitude of 1 g. A successful probe replaces that mapping and pace, and the app restores them on restart. Look straight ahead in your normal viewing posture for about half a second when opening the HUD or enabling the option to establish neutral.

While the option is on, Settings shows **Active** when the HUD receives reports, or gives the current reason it is inactive. It shows the sample count since the current activation, whether the IMU is enabled, and the applied pitch and roll offsets. A missing stream is reported after two seconds. When reports resume the HUD captures neutral again. The latest state also appears in Diagnostics.

The HUD smooths the samples. After about 400 ms with a stable offset, the centre midline wings shift vertically by up to 8 px with pitch and rotate about the clock circle's centre by up to ±25° with head roll (artificial-horizon sign: tilting right rotates the wings counter-clockwise to stay level with the real horizon), while the upper crown Centre pointer is an independent data gauge (default `sun.progress` Daylight) never moved by head motion, and the two side ladder caret boxes slide vertically along their spines by up to 8 px (pitch only, zero horizontal drift). They recenter after a return to neutral or a missing stream. A motion-driven repaint is requested at most every 600 ms. The normal HUD diff sends changed quadrants through its existing serialized image path and gives Jarvis animation priority. The centre keep-clear area stays blank and the Off state matches the shipped Sodium Haze golden.

## Physical G2 results (beta 1.0.352, 2026-12-14)

Eugene ran the Head motion test on his G2 at pace P100: 10.0 Hz, n = 210. The readings are an accelerometer in g
(|g| = 1.000 while still; jitter SD 0.010 / 0.008 / 0.004 g, about 0.5 degrees).

| Pose | X | Y | Z |
| --- | ---: | ---: | ---: |
| Hold still, facing forward | -0.221 | -0.040 | 0.975 |
| Look up | 0.551 | -0.236 | 0.809 |
| Look down | -0.699 | 0.145 | 0.691 |
| Turn left | -0.116 | -0.019 | 0.994 |
| Turn right | -0.171 | -0.057 | 0.985 |
| Tilt left (ear toward shoulder) | -0.271 | -0.548 | 0.788 |
| Tilt right (ear toward shoulder) | -0.083 | 0.439 | 0.895 |

Findings: X is pitch (up positive, down negative), Y is roll (tilt left negative, right positive), Z is the vertical
remainder. Turning left or right barely changes any axis, so yaw is not measurable: the glasses report gravity only.
His neutral is not level (X = -0.221, about 13 degrees), so the HUD must calibrate neutral, as it does. The poses
spanned about +33 to -44 degrees of pitch and -33 to +26 degrees of roll from neutral. At P100 the rate is 10 Hz,
enough for drift and settle; a plane-style heading that follows turning cannot be driven by this sensor.
## Simulator

Official Even Hub Simulator 0.9.5 rejects native `imuControl`. With injected 10 Hz reports based on the physical G2 readings, the app started motion on a fresh install, after probing then enabling it, and after probing with the switch already on. Both probe paths re-enabled reporting after the HUD page was acknowledged. SDK 0.0.16 converts an empty host acknowledgement to `false`. The HUD uses incoming reports to confirm reporting in that case. Reloading the app restored the saved probe pace and calibration. The physical host's acknowledgement and the updated HUD's repaint timing and battery impact still need hardware validation.
