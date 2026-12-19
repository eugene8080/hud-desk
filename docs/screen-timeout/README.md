# G2 screen timeout simulator check

Updated 2026-12-16 UTC.

The official simulator used an isolated WebView2 user-data folder and the synthetic wake-word fixture. The app ran with the 30-second phone setting and the second Keys page open.

1. [Before timeout](before.png) shows the second Keys page.
2. [Blank](blank.png) shows the 576 × 288 frame after 30 seconds. Every RGB channel is zero.
3. [Restored](restored.png) matches the before image pixel for pixel. The first double-click woke the display. The next double-click left the Keys page.
4. The display blanked again. The fixture sent a wake word followed immediately by “voice commands.” Krakora woke the display and opened Voice commands.

Run `scripts/simulator-fixture.mjs` with `ORCA_GLASS_SIM_SCENARIO=wake-word` and `ORCA_GLASS_SIM_PORT=8826`. Point the simulator at `http://127.0.0.1:8826/?code=demo` with automation port 9826 and WebView2 debugging port 9356. Run `node scripts/check-screen-timeout-simulator.mjs` with `ORCA_GLASS_SCREEN_TIMEOUT_JARVIS=1` to verify both paths.

Physical G2 display and temple input still need a hardware check.
