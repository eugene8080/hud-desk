# G2 head motion

## Run the probe

Open **Settings → Help → Advanced → Diagnostics → Head motion test** on the phone. Keep the Even app open and wear the connected glasses. Start at pace **100** (SDK default). The SDK offers P100 through P1000 without documenting the unit. The display shows the measured frequency in Hz.

Each prompt lasts three seconds. Face forward and hold still, look up, look down, turn left, turn right, tilt your left ear toward your shoulder, then tilt your right ear toward your shoulder. Move at the start of each prompt and hold the pose until the next one. Keep your gaze level when turning. The phone shows raw X, Y and Z, sample count, arrival rate and still-pose min, max and jitter (population standard deviation). The glasses show the current prompt and compact readings. The summary gives the mean and sample count for the last 1.4 seconds of every pose. Tap **Show summary** and **Copy summary** to share the results. The app keeps the numbers in memory and sends nothing to the bridge.

Stop on the phone or double-tap the glasses to cancel. The app requests reporting off on completion, cancellation or loss of foreground. Leaving a calibrated Sodium Haze HUD open with its motion option enabled starts a separate reporting session. Reporting can increase battery use.

## Interpret the summary

The SDK 0.0.16 delivers three doubles in system event 8. It does not identify the source, axis order, sign or units.

- Held poses on distinct axes with opposite signs around the still reading suggest angles. The summary names the raw axis and sign for looking up, turning right and tilting right. The HUD uses the measured excursion of the guided poses as its scale.
- A still vector near 1 or 9.8 with approximately constant magnitude across the held poses, level turns close to neutral, and distinct pitch and roll response suggests gravity. The HUD uses the gravity direction for pitch and lateral tilt. Gravity does not measure yaw.
- Repeated movement spikes that return near baseline suggest rates. The probe reports that possibility without integrating them into a pose. Poor separation or too few samples leave the mapping unknown.

The probe estimates these patterns from the seven gestures. It cannot establish firmware sensor semantics or angle units. Repeat on a physical G2 at different paces to determine the real event rate and axis signs and to see whether values hold with the head held at an angle.

## Try Sodium Haze

After a probe run finds a usable pose, set **Settings → HUD home → Sodium Haze → Head-motion HUD (test)** to **On**. The setting starts Off. The calibration lives for the current app session. Face straight ahead for the first half second when opening the HUD or enabling the option to establish neutral.

The HUD smooths the samples. After about 400 ms with a stable offset, the heading brackets, caret and two side value boxes move by up to 12 px horizontally and 8 px vertically. They recenter after a return to neutral or a missing stream. A motion-driven repaint is requested at most every 600 ms. The normal HUD diff sends changed quadrants through its existing serialized image path and gives Jarvis animation priority. The centre keep-clear area stays blank and the Off state matches the shipped Sodium Haze golden.

## Simulator

Official Even Hub Simulator 0.9.5 rejected the native `imuControl` call as an unknown method and emitted zero IMU reports. A separate simulator run injected synthetic 10 Hz system events into the app's event handler. It exercised the guided phone and glasses displays, calibrated three signed axes, moved the requested indicators and returned them to the original image. These captures measure rendering only. Physical report pace, signal meaning, BLE repaint timing and battery impact remain to be checked on the glasses.
