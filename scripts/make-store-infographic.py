"""Draw the fictional infographic used by the store preview (scripts/store-preview.mjs).

Eugene, 2026-11-30: the website's Pictures section should show one picture in all four views
(Original Picture, Zoom, AI Readout, AI Labels). A third-party poster was ruled out (someone
else's copyright and marks), so this script draws an invented one: 'Northwind Shoals', an offshore
wind farm that does not exist. No real company, place or person; every figure is made up.

It has what AI Labels needs: printed text at several sizes (title, a headline number, a row of
specifications with drawn icons, a four-step timeline, a footnote). The icons are lines and shapes
drawn here, not an icon font or downloaded art.

Output: .local/store-assets/infographic.png (gitignored, like the store chart and fractal). The store
preview renders it with the bridge's own picture code and asks the local vision model once for the
AI Readout and AI Labels (both cached next to it).

Run: python scripts/make-store-infographic.py
"""
from __future__ import annotations

import logging
import math
import sys
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

LOG = logging.getLogger("make-store-infographic")
ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / ".local" / "store-assets" / "infographic.png"

WIDTH, HEIGHT = 1080, 1200
NAVY = (11, 26, 51)
PANEL = (18, 40, 77)
WHITE = (245, 248, 252)
BLUE = (110, 182, 255)
PALE = (176, 205, 235)
GREY = (140, 160, 190)
LINE = 5  # icon stroke width in px


@dataclass(frozen=True)
class Spec:
    """One column of the specification row: an icon, a value and a label (two lines at most)."""

    icon: str
    value: str
    label: str


# Invented figures for an invented project.
SPECS: tuple[Spec, ...] = (
    Spec("turbine", "84", "turbines"),
    Spec("rotor", "236 m", "rotor width"),
    Spec("waves", "38 m", "water depth"),
    Spec("distance", "42 km", "to the coast"),
    Spec("bolt", "220 kV", "export cable"),
)
TIMELINE: tuple[tuple[str, str], ...] = (
    ("2027", "Seabed survey"),
    ("2028", "Foundations"),
    ("2029", "Turbines"),
    ("2030", "First power"),
)


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    """A TrueType font at `size` px: Arial on Windows, else matplotlib's DejaVu Sans if present.

    Pillow's built-in bitmap font has one tiny size, which would give AI Labels nothing to read, so a
    missing TrueType font is an error rather than a silent fallback.
    """
    names = ["arialbd.ttf", "Arial Bold.ttf", "DejaVuSans-Bold.ttf"] if bold else ["arial.ttf", "Arial.ttf", "DejaVuSans.ttf"]
    candidates: list[str | Path] = list(names)
    try:  # matplotlib ships DejaVu Sans; use it where Arial is not installed (Linux CI, some Macs).
        import matplotlib

        candidates.append(Path(matplotlib.get_data_path()) / "fonts" / "ttf" / names[-1])
    except ImportError:
        LOG.debug("matplotlib not installed; only system fonts are tried")
    for candidate in candidates:
        try:
            return ImageFont.truetype(str(candidate), size)
        except OSError:
            continue
    raise RuntimeError(f"No TrueType font found (tried {', '.join(map(str, candidates))})")


def centred(draw: ImageDraw.ImageDraw, x: float, y: float, text: str, face: ImageFont.FreeTypeFont, fill: tuple[int, int, int]) -> None:
    """Draw `text` with its horizontal centre at x and its top at y."""
    left, _, right, _ = draw.textbbox((0, 0), text, font=face)
    draw.text((x - (right - left) / 2 - left, y), text, font=face, fill=fill)


def icon(draw: ImageDraw.ImageDraw, kind: str, cx: float, cy: float) -> None:
    """A simple line icon, about 100 px square, centred on (cx, cy)."""
    if kind == "turbine":
        hub = (cx, cy - 18)
        draw.line([(cx, cy + 50), hub], fill=BLUE, width=LINE)  # tower
        for angle in (90, 210, 330):  # three blades, 120 degrees apart
            rad = math.radians(angle)
            draw.line([hub, (hub[0] + 40 * math.cos(rad), hub[1] - 40 * math.sin(rad))], fill=BLUE, width=LINE)
        draw.ellipse([hub[0] - 6, hub[1] - 6, hub[0] + 6, hub[1] + 6], fill=WHITE)
        draw.line([(cx - 30, cy + 50), (cx + 30, cy + 50)], fill=BLUE, width=LINE)
    elif kind == "rotor":
        draw.ellipse([cx - 44, cy - 44, cx + 44, cy + 44], outline=BLUE, width=LINE)
        draw.line([(cx - 44, cy), (cx + 44, cy)], fill=WHITE, width=3)  # the diameter
        draw.polygon([(cx - 44, cy), (cx - 32, cy - 8), (cx - 32, cy + 8)], fill=WHITE)
        draw.polygon([(cx + 44, cy), (cx + 32, cy - 8), (cx + 32, cy + 8)], fill=WHITE)
    elif kind == "waves":
        for row in range(3):  # three wave lines, each a run of small arcs
            y = cy - 28 + row * 26
            for k in range(4):
                x0 = cx - 48 + k * 24
                draw.arc([x0, y - 10, x0 + 24, y + 10], start=180, end=360, fill=BLUE, width=LINE - 1)
        draw.line([(cx, cy - 48), (cx, cy + 48)], fill=WHITE, width=3)  # depth rule
        draw.polygon([(cx, cy + 50), (cx - 8, cy + 38), (cx + 8, cy + 38)], fill=WHITE)
    elif kind == "distance":
        draw.line([(cx - 48, cy - 40), (cx - 48, cy + 40)], fill=BLUE, width=LINE)  # coast
        draw.line([(cx - 40, cy), (cx + 44, cy)], fill=WHITE, width=3)
        draw.polygon([(cx + 48, cy), (cx + 36, cy - 9), (cx + 36, cy + 9)], fill=WHITE)
        draw.polygon([(cx - 42, cy), (cx - 30, cy - 9), (cx - 30, cy + 9)], fill=WHITE)
        draw.ellipse([cx + 30, cy - 46, cx + 46, cy - 30], outline=BLUE, width=LINE - 1)  # the farm
    elif kind == "bolt":
        draw.polygon([(cx + 8, cy - 50), (cx - 26, cy + 6), (cx - 2, cy + 6), (cx - 12, cy + 50), (cx + 26, cy - 8), (cx + 2, cy - 8)],
                     outline=BLUE, width=LINE)
    else:
        raise ValueError(f"Unknown icon {kind!r}")


def draw(path: Path) -> None:
    if len(SPECS) != 5 or len(TIMELINE) != 4:
        raise ValueError("The layout is drawn for five specifications and four timeline steps")
    image = Image.new("RGB", (WIDTH, HEIGHT), NAVY)
    d = ImageDraw.Draw(image)

    # Title block.
    d.text((60, 48), "NORTHWIND SHOALS", font=font(66, bold=True), fill=WHITE)
    d.text((62, 132), "An offshore wind farm, explained", font=font(32), fill=PALE)

    # Headline number in a box.
    d.rounded_rectangle([60, 200, 1020, 430], radius=18, fill=PANEL, outline=BLUE, width=4)
    d.text((100, 232), "1.2 GW", font=font(128, bold=True), fill=WHITE)
    d.text((610, 262), "planned capacity", font=font(34, bold=True), fill=BLUE)
    d.text((610, 312), "about 900,000 homes", font=font(30), fill=PALE)
    d.text((610, 356), "from 2031", font=font(30), fill=PALE)

    # Specification row: five columns of icon, value, label.
    d.text((60, 478), "KEY SPECIFICATIONS", font=font(28, bold=True), fill=BLUE)
    column = (WIDTH - 120) / len(SPECS)
    for i, spec in enumerate(SPECS):
        cx = 60 + column * (i + 0.5)
        icon(d, spec.icon, cx, 590)
        centred(d, cx, 664, spec.value, font(42, bold=True), WHITE)
        centred(d, cx, 718, spec.label, font(26), PALE)
    d.line([(60, 778), (1020, 778)], fill=PANEL, width=3)

    # Timeline: four steps on one line.
    d.text((60, 808), "TIMELINE", font=font(28, bold=True), fill=BLUE)
    xs = [140 + k * (800 / (len(TIMELINE) - 1)) for k in range(len(TIMELINE))]
    d.line([(xs[0], 930), (xs[-1], 930)], fill=BLUE, width=6)
    for x, (year, step) in zip(xs, TIMELINE):
        centred(d, x, 862, year, font(36, bold=True), WHITE)
        d.ellipse([x - 16, 914, x + 16, 946], fill=NAVY, outline=WHITE, width=5)
        centred(d, x, 968, step, font(28), PALE)

    # Footnote.
    d.line([(60, 1080), (1020, 1080)], fill=PANEL, width=3)
    d.text((60, 1100), "Fictional sample data. Northwind Shoals is not a real project or place.", font=font(24), fill=GREY)
    d.text((60, 1136), "Drawn for HUD Desk store pictures.", font=font(24), fill=GREY)

    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, optimize=True)
    LOG.info("Wrote %s (%d x %d, %d bytes)", path, WIDTH, HEIGHT, path.stat().st_size)


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    try:
        draw(OUTPUT)
    except (OSError, RuntimeError, ValueError) as error:
        LOG.error("Could not draw the infographic: %s", error)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
