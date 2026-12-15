# G2 head motion

## Calibrate

Turn on **Settings → Help → Advanced → Show unreleased HUD styles**. Open **Settings → HUD home**, select **Sodium Haze (Unreleased)**, and tap **Calibrate** beside **Head-motion HUD (test)**. Keep the Even app open and wear the connected glasses. The optional **Report pace** control starts at P100 or your last saved pace. The display shows the measured rate in Hz.

Face straight ahead, tilt up, come back to neutral, tilt down, come back to neutral, tilt left, come back to neutral, tilt right, then come back to neutral once more. Aim for about 30° on each tilt. The glasses and phone show the current angle relative to neutral, a progress bar, and the step number. A step normally takes about 2.5 seconds. Hold a tilt between 20° and 40° for one second to qualify. After five seconds the app uses the angle reached and continues. For each neutral, aim to return within 5° of straight ahead.

Tap **Stop calibration** or double-tap the glasses to cancel. The app requests reporting off on completion, cancellation or loss of foreground. Reporting can increase battery use.

## Interpret the summary

The phone shows raw X, Y and Z, sample count, arrival rate and initial still-pose min, max and standard deviation. **Show summary** gives the last 1.2 seconds of each held pose, the mean of the five neutral holds, and the change from the preceding neutral for each tilt. **Copy summary** copies these readings. Raw samples stay in memory.

Each neutral is compared with the mean of the other four. The summary flags any hold that differs by at least 8° and keeps the previous calibration. A successful run saves the pitch and roll mapping, magnitude, report pace and date locally. The gravity sensor measures pitch and roll. Turning about the gravity axis leaves the readings unchanged, so turns are absent from the calibration.

## Try Sodium Haze

Set **Settings → HUD home → Sodium Haze → Head-motion HUD (test)** to **On**. The setting starts Off. **Default for G2** uses the measured G2 mapping at P100, with up-positive X for pitch, right-positive Y for roll, and a gravity magnitude of 1 g. A successful calibration replaces that mapping and displays its date. Older saved calibrations remain usable and show that the date is unavailable. Adopt your normal viewing posture for about half a second when opening the HUD or enabling the option to establish neutral.

While the option is on, Settings shows **Active** when the HUD receives reports, or gives the current reason it is inactive. It shows the sample count since the current activation, whether the IMU is enabled, and the applied pitch and roll offsets. A missing stream is reported after two seconds. When reports resume the HUD captures neutral again. The latest state also appears in Diagnostics.

Only the centre wings respond. Pitch moves them up or down by up to 8 px. Roll rotates them through a full circle, with the opposite rotation to the head and an inverted wing profile at 180°. At steep roll angles the wings shorten as needed to keep the tips inside the clock band. The app tracks the continuous pitch and roll solution from gravity and holds roll near straight up or down, where the sensor cannot resolve it. The side ladder readouts and Centre pointer follow their selected data fields.

The HUD smooths readings, waits about 400 ms for a stable offset, and requests motion-driven repaints at most every 600 ms. The normal HUD diff updates changed quadrants and gives Jarvis animation priority. The centre keep-clear area stays blank and the Off state matches the shipped Sodium Haze golden.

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

Official Even Hub Simulator 0.9.5 rejects native `imuControl`. With injected 10 Hz reports, the app completed all nine calibration steps, displayed live progress at 18° toward the 30° target, and saved a dated calibration. It rendered the wings every 45° through a full roll, preserved the ladder pixels, and returned pixel-for-pixel to the neutral frame. SDK 0.0.16 converts an empty host acknowledgement to `false`. Incoming reports confirm the stream in that case. The updated calibration, repaint timing and battery impact still need physical G2 validation.
