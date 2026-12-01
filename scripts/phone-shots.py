"""Join high-resolution strips of the phone page into one 412 px wide store picture.

The phone pictures (store/screenshots/phone-*.png, site/img/phone/) are taken from the store fixture
(`node scripts/store-preview.mjs --phone`) in Claude in Chrome: the page sits in a 412 px wide iframe,
and each strip is the extension's `zoom` capture of a 412x400 CSS px region saved to disk. On a screen
with a device pixel ratio above 1 that capture is a lossless PNG at device resolution (2.25x on the
bridge PC: 927x900), while the extension's ordinary screenshot is a 1x JPEG. This script puts the strips
together, checks that overlapping strips agree pixel for pixel, crops the requested CSS rows and scales
the result to 412 px wide. docs/website.md ('Phone pictures') has the whole procedure.

Usage:
  python scripts/phone-shots.py NAME --height H [--top T] [--site] SCROLL=STRIP.png [SCROLL=STRIP.png ...]

  NAME    output name, e.g. phone-companion-light; written to store/screenshots/NAME.png.
  SCROLL  the frame's scroll position (CSS px) when the strip was captured; SCROLL x ratio must be a
          whole number of device pixels (at 2.25x: a multiple of 4).
  --top, --height  the CSS rows to keep (from the top of the page).
  --site  also write site/img/phone/NAME.png, reduced to 256 colours (about half the bytes).
"""
from __future__ import annotations

import argparse
import sys
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]
STORE = ROOT / "store" / "screenshots"
SITE = ROOT / "site" / "img" / "phone"
CSS_WIDTH = 412  # The phone width the store and the website show (a common Android CSS width).


@dataclass(frozen=True)
class Strip:
    scroll: float      # CSS px
    image: Image.Image  # RGB, device pixels
    path: Path


def parse_strip(text: str) -> tuple[float, Path]:
    # Split at the FIRST '=': a Windows path holds ':' and '\' but never '='.
    scroll, sep, path = text.partition("=")
    if not sep or not path:
        raise argparse.ArgumentTypeError(f"expected SCROLL=PATH, got {text!r}")
    try:
        value = float(scroll)
    except ValueError as error:
        raise argparse.ArgumentTypeError(f"scroll {scroll!r} is not a number") from error
    if value < 0:
        raise argparse.ArgumentTypeError(f"scroll {value} is negative")
    return value, Path(path)


def load(strips: list[tuple[float, Path]]) -> tuple[list[Strip], float]:
    loaded: list[Strip] = []
    for scroll, path in strips:
        if not path.is_file():
            sys.exit(f"missing strip: {path}")
        with Image.open(path) as image:
            if image.format != "PNG":
                # A JPEG strip would carry compression noise into the picture: refuse it.
                sys.exit(f"{path}: {image.format}, expected a lossless PNG (use the zoom capture)")
            loaded.append(Strip(scroll, image.convert("RGB"), path))
    ratio = loaded[0].image.width / CSS_WIDTH
    for strip in loaded:
        if abs(strip.image.width / CSS_WIDTH - ratio) > 1e-9:
            sys.exit(f"{strip.path}: width {strip.image.width}, the first strip is {loaded[0].image.width}")
    return loaded, ratio


def device(value: float, ratio: float, what: str) -> int:
    pixels = value * ratio
    if abs(pixels - round(pixels)) > 1e-6:
        sys.exit(f"{what} {value} CSS px is {pixels:.3f} device px; choose a value that gives whole pixels")
    return round(pixels)


def runs(rows: list[int]) -> list[tuple[int, int]]:
    """Sorted row numbers as [start, end) runs of consecutive rows."""
    result: list[tuple[int, int]] = []
    for row in rows:
        if result and result[-1][1] == row:
            result[-1] = (result[-1][0], row + 1)
        else:
            result.append((row, row + 1))
    return result


def join(strips: list[Strip], ratio: float) -> tuple[Image.Image, int, bytearray]:
    """One canvas holding every strip at its device offset; a strip that overlaps another must match it."""
    offsets = [device(strip.scroll, ratio, "scroll") for strip in strips]
    first = min(offsets)
    last = max(offset + strip.image.height for offset, strip in zip(offsets, strips))
    canvas = Image.new("RGB", (strips[0].image.width, last - first))
    covered = bytearray(last - first)  # 1 where a row already holds pixels from an earlier strip
    for offset, strip in zip(offsets, strips):
        top = offset - first
        rows = range(top, top + strip.image.height)
        for a, b in runs([row for row in rows if covered[row]]):
            before = canvas.crop((0, a, canvas.width, b))
            after = strip.image.crop((0, a - top, canvas.width, b - top))
            box = ImageChops.difference(before, after).getbbox()
            if box is not None:
                sys.exit(f"{strip.path} differs from an earlier strip in device rows {a + box[1]}-{a + box[3]} "
                         "(the page changed between captures: capture again)")
        canvas.paste(strip.image, (0, top))
        for row in rows:
            covered[row] = 1
    return canvas, first, covered


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("name", help="output name without .png")
    parser.add_argument("--top", type=float, default=0.0, help="first CSS row to keep (default 0)")
    parser.add_argument("--height", type=int, required=True, help="CSS rows to keep; the picture's height")
    parser.add_argument("--site", action="store_true", help="also write the 256-colour website copy")
    parser.add_argument("strips", nargs="+", type=parse_strip, metavar="SCROLL=STRIP.png")
    args = parser.parse_args()
    if not args.name.replace("-", "").isalnum() or not args.name.startswith("phone-"):
        parser.error("name must look like phone-<words>, letters, digits and '-' only")
    if args.height <= 0:
        parser.error("--height must be positive")

    strips, ratio = load(args.strips)
    canvas, first, covered = join(strips, ratio)
    # The crop edges may fall between device pixels (layout positions are fractional): round them.
    y0 = round(args.top * ratio) - first
    y1 = round((args.top + args.height) * ratio) - first
    if y0 < 0 or y1 > canvas.height or not all(covered[y0:y1]):
        sys.exit(f"the strips do not cover CSS rows {args.top}-{args.top + args.height}")
    # Lanczos keeps small text sharper than a box filter at this 2.25:1 reduction.
    picture = canvas.crop((0, y0, canvas.width, y1)).resize((CSS_WIDTH, args.height), Image.Resampling.LANCZOS)

    STORE.mkdir(parents=True, exist_ok=True)
    target = STORE / f"{args.name}.png"
    picture.save(target, optimize=True)
    print(f"{target.relative_to(ROOT)}  {picture.width}x{picture.height}  {target.stat().st_size:,} B")
    if args.site:
        # Median cut keeps the UI's few flat colours exact; Floyd-Steinberg hides banding in the blurred scene
        # behind the glasses strip.
        reduced = picture.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
        SITE.mkdir(parents=True, exist_ok=True)
        copy = SITE / f"{args.name}.png"
        reduced.save(copy, optimize=True)
        print(f"{copy.relative_to(ROOT)}  {reduced.width}x{reduced.height}  {copy.stat().st_size:,} B (256 colours)")


if __name__ == "__main__":
    main()
