"""Draw the website's social preview card: site/img/share-card.png, 1200x630 (Open Graph and Twitter cards).

Tokyo Night colours from app/src/design/tokens.mjs, the app icon in the accent, the name and tagline, and one real
G2 capture (store/screenshots/58-hud-capital-maven.png, invented Demo data) at whole-number scale on its own card.
Run:  python scripts/make-site-share-card.py
Fonts: Segoe UI (Windows). Elsewhere pass --font-regular and --font-bold with paths to any TTF.
"""
from __future__ import annotations

import argparse
import logging
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
CAPTURE = ROOT / "store" / "screenshots" / "58-hud-capital-maven.png"
OUTPUT = ROOT / "site" / "img" / "share-card.png"

# Tokyo Night (app theme 'tokyo-night', dark): ground, surface, text, muted, accent.
GROUND, SURFACE, SURFACE2 = "#1a1b26", "#262734", "#313443"
TEXT, MUTED, ACCENT = "#c0caf5", "#a3aad3", "#ff9e64"

# The app icon's 24x24 pixel grid (site/favicon.svg): rectangles x, y, w, h.
ICON_RECTS = [
    (0, 0, 4, 2), (0, 2, 2, 20), (0, 22, 4, 2), (20, 0, 4, 2), (22, 2, 2, 20), (20, 22, 4, 2),
    (6, 6, 4, 2), (8, 8, 4, 2), (10, 10, 4, 2), (8, 12, 4, 2), (6, 14, 4, 2), (14, 16, 6, 2),
]


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(path, size)
    except OSError as error:
        raise SystemExit(f"Font not found: {path} ({error}). Pass --font-regular/--font-bold.") from error


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--font-regular", default=r"C:\Windows\Fonts\segoeui.ttf")
    parser.add_argument("--font-bold", default=r"C:\Windows\Fonts\segoeuib.ttf")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    card = Image.new("RGB", (1200, 630), GROUND)
    draw = ImageDraw.Draw(card)

    # Icon: 24 px grid at 4x on a rounded surface tile.
    draw.rounded_rectangle((64, 64, 64 + 112, 64 + 112), radius=26, fill=SURFACE2)
    for x, y, w, h in ICON_RECTS:
        draw.rectangle((72 + x * 4, 72 + y * 4, 72 + (x + w) * 4 - 1, 72 + (y + h) * 4 - 1), fill=ACCENT)

    bold, regular = args.font_bold, args.font_regular
    draw.text((200, 70), "HUD Desk", font=font(bold, 64), fill=TEXT)
    draw.text((204, 146), "by Quiet Signal", font=font(regular, 28), fill=MUTED)
    draw.text((64, 226), "Your whole desk", font=font(bold, 56), fill=TEXT)
    draw.text((64, 290), "on your glasses.", font=font(bold, 56), fill=TEXT)
    draw.text((64, 378), "Markets, Reader, Coding, Email,", font=font(regular, 28), fill=MUTED)
    draw.text((64, 416), "Messaging and AI Chat on", font=font(regular, 28), fill=MUTED)
    draw.text((64, 454), "Even Realities G2.", font=font(regular, 28), fill=MUTED)
    # A pill like the site's primary button.
    draw.rounded_rectangle((64, 524, 64 + 210, 524 + 56), radius=28, fill=ACCENT)
    draw.text((92, 534), "huddesk.ai", font=font(bold, 28), fill="#000000")

    # The real capture at 1x (576x288) on a card: whole-number scale keeps its pixels sharp.
    capture = Image.open(CAPTURE).convert("RGB")
    if capture.size != (576, 288):
        raise SystemExit(f"{CAPTURE} is {capture.size}, expected 576x288")
    left, top = 1200 - 64 - 576 - 32, 630 // 2 - (288 + 32) // 2 + 40
    draw.rounded_rectangle((left, top, left + 576 + 32, top + 288 + 32), radius=20, fill=SURFACE)
    card.paste(capture, (left + 16, top + 16))
    draw.text((left + 16, top - 40), "On your glasses  ·  Demo data", font=font(regular, 22), fill=MUTED)

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    card.save(OUTPUT, optimize=True)
    logging.info("Wrote %s (%d bytes)", OUTPUT, OUTPUT.stat().st_size)


if __name__ == "__main__":
    main()
