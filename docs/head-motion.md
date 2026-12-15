# G2 head motion

## Calibrate

For Sodium Haze or Sodium Band, select the unlocked style in **Settings → HUD home** and tap **Calibrate** beside **Head motion HUD**. Keep the Even app open and wear the connected glasses. The optional **Report pace** control starts at P100 or your last saved pace. The display shows the measured rate in Hz.

Face straight ahead, tilt up, come back to neutral, tilt down, come back to neutral, tilt left, come back to neutral, tilt right, then come back to neutral once more. Aim for about 30° on each tilt. The glasses and phone show the current angle relative to neutral, a progress bar, and the step number. A step normally takes about 2.5 seconds. Hold a tilt between 20° and 40° for one second to qualify. After five seconds the app uses the angle reached and continues. For each neutral, aim to return within 5° of straight ahead.

Tap **Stop calibration** or double-tap the glasses to cancel. The app requests reporting off on completion, cancellation or loss of foreground. Reporting can increase battery use.

## Interpret the summary

The phone shows raw X, Y and Z, sample count, arrival rate and initial still-pose min, max and standard deviation. **Show summary** gives the last 1.2 seconds of each held pose, the mean of the five neutral holds, and the change from the preceding neutral for each tilt. **Copy summary** copies these readings. Raw samples stay in memory.

**Settings → Help → Advanced → Diagnostics** shows the latest IMU start result and the number of reports received since that request. A positive count confirms that events reached the app even if the host gave no positive acknowledgement.

The app pauses motion when you leave the HUD, hide the phone page, or disconnect the glasses. If the host misses a foreground event, a newly acknowledged HUD tile can resume motion. Calibrate can open its prompt after a missed foreground event when the host acknowledges the calibration page. The paired bridge log records the pause reason, start result and report counts. It receives no raw motion readings or calibration data.

Each neutral is compared with the mean of the other four. The summary flags any hold that differs by at least 8° and keeps the previous calibration. A successful run saves the pitch and roll mapping, magnitude, report pace and date locally. The gravity sensor measures pitch and roll. Turning about the gravity axis leaves the readings unchanged, so turns are absent from the calibration.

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

Official Even Hub Simulator 0.9.5 rejects native `imuControl`. With injected 10 Hz reports, the app completed all nine calibration steps, displayed live progress at 18° toward the 30° target, and saved a dated calibration. SDK 0.0.16 converts an empty host acknowledgement to `false`. Incoming reports confirm the stream in that case. The updated calibration, repaint timing and battery impact still need physical G2 validation.
