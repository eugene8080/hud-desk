# Glasses preview scenes

Updated 2026-12-03 UTC

- **Frame.** Use a **2:1** image to match the preview box in the Even app. Export at **1200 × 600 px**, up to **1600 × 800 px**. The box spans most of a 360 CSS px phone screen, so at 2.5–3.5× pixel density it can use roughly 800–1200 physical pixels across.
- **File.** Use a static **sRGB WebP**, or JPEG, at about **80 KB or less** per scene. PNG and SVG also work. The three included SVGs are 576 × 288 and scale as vectors.
- **Composition.** Use a first-person, eye-level view with soft focus and mid-to-dark tones. Keep bright windows, sky, and lamps away from the upper middle, where much of the green text appears. Brighter highlights need a darker tint over the whole image.
- **Rights.** Use images you have the right to redistribute in this public repo and app. Examples include your own photos, AI images you generated with redistribution rights, and CC0, Unsplash, or Pexels images under their licence terms. A web search can help you find a source and check its licence. Avoid recognizable faces without permission and visible brand logos.

## Replace a scene

1. Put the new image in [app/src/scenes/](../app/src/scenes/). Use the base name `office`, `cafe`, or `street` and a lowercase `.webp`, `.jpg`, `.jpeg`, `.png`, or `.svg` extension. Keep one file per scene and remove the old file if the extension changes. Add `plain` with one of those extensions to replace Dark. With no `plain` image, Dark uses the built-in gradient.
2. Run `npm install` in the repo root first to install the `sharp` dev dependency, then run `npm run scenes:check`. The checker reports dimensions, aspect ratio, format, file size, and tint opacity for each scene. It checks for a 2:1 frame, at least 1000 × 500 px, at most 150 KB, and a tint of at most 0.7. The tint targets 4.5:1 for full green text against the 95th-percentile background luminance, measured after scaling and center-cropping to fill the frame.
3. Include the image and generated [app/src/scenes/scrims.json](../app/src/scenes/scrims.json) in the change. Open **Settings → Glasses preview** to see the four thumbnails and the live screen. The module strip and shared pictures use the same scene choices.
