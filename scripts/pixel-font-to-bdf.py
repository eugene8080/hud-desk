"""Rasterise a pixel font (TTF/OTF drawn on a pixel grid, or an OTB bitmap strike) to a BDF at its
native pixel size, for the font ladder review page (scripts/font-ladder.mjs reads BDF only). Run by
hand; nothing from the font package is executed.

    python -I scripts/pixel-font-to-bdf.py FONT PPEM OUT.bdf [--first 0x20 --last 0x7e]

Each glyph is drawn by FreeType in monochrome mode (Pillow fontmode "1": hinted, no anti-aliasing),
the way scripts/build-fine-fonts.py draws Departure Mono. A pixel font only stays crisp at a whole
multiple of its grid, so the script refuses a size whose advances are not whole pixels and reports
the font's own grid (em / the largest step all outline coordinates share) next to the size asked for.
Proportional fonts are expected: every glyph keeps its own advance (DWIDTH) and ink box (BBX).
"""
from __future__ import annotations

import argparse
import sys
from functools import reduce
from math import gcd
from pathlib import Path


def grid_size(font_path: Path) -> int | None:
    """Em size in pixels at which one outline step is one pixel; None for bitmap-only fonts."""
    from fontTools.pens.recordingPen import RecordingPen
    from fontTools.ttLib import TTFont
    font = TTFont(str(font_path))
    if "glyf" not in font and "CFF " not in font:
        return None
    cmap, glyphs = font.getBestCmap(), font.getGlyphSet()
    values = []
    for code in range(0x21, 0x7F):
        if code in cmap:
            values.append(font["hmtx"][cmap[code]][0])
            pen = RecordingPen()
            glyphs[cmap[code]].draw(pen)
            values += [abs(round(v)) for _, pts in pen.value for pt in pts for v in pt]
    unit = reduce(gcd, [v for v in values if v], 0)
    upm = font["head"].unitsPerEm
    return upm // unit if unit and upm % unit == 0 else None


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("font", type=Path)
    ap.add_argument("ppem", type=int)
    ap.add_argument("out", type=Path)
    ap.add_argument("--first", type=lambda v: int(v, 0), default=0x20)
    ap.add_argument("--last", type=lambda v: int(v, 0), default=0x7E)
    args = ap.parse_args()
    from fontTools.ttLib import TTFont
    from PIL import Image, ImageDraw, ImageFont

    covered = set(TTFont(str(args.font)).getBestCmap())
    font = ImageFont.truetype(str(args.font), args.ppem)
    ascent, descent = font.getmetrics()
    pad = args.ppem  # room for ink outside the advance (negative side bearings, descenders)
    records: list[str] = []
    fractional = []
    for code in range(args.first, args.last + 1):
        if code not in covered:
            continue
        ch = chr(code)
        length = font.getlength(ch)
        advance = round(length)
        if abs(length - advance) > 1e-6:
            fractional.append(f"{ch!r} {length}")
            continue
        img = Image.new("1", (advance + 2 * pad, ascent + descent + 2 * pad), 0)
        draw = ImageDraw.Draw(img)
        draw.fontmode = "1"
        draw.text((pad, pad), ch, font=font, fill=1)  # anchor 'la': top of the ascent at y = pad
        box = img.getbbox()
        if box is None:
            w = h = xoff = 0
            yoff = 0
            rows: list[str] = []
        else:
            x0, y0, x1, y1 = box
            w, h = x1 - x0, y1 - y0
            baseline = pad + ascent
            xoff, yoff = x0 - pad, baseline - y1  # BDF: offsets of the ink box from the origin
            nbytes = (w + 7) // 8
            rows = []
            for y in range(y0, y1):
                bits = 0
                for x in range(x0, x1):
                    if img.getpixel((x, y)):
                        bits |= 1 << (nbytes * 8 - 1 - (x - x0))
                rows.append(f"{bits:0{nbytes * 2}X}")
        records.append("\n".join([f"STARTCHAR U+{code:04X}", f"ENCODING {code}", f"SWIDTH {advance * 1000 // args.ppem} 0",
                                  f"DWIDTH {advance} 0", f"BBX {w} {h} {xoff} {yoff}", "BITMAP", *rows, "ENDCHAR"]))
    if fractional:
        sys.exit(f"{args.font.name} at {args.ppem} px is not on its pixel grid (fractional advances: "
                 f"{', '.join(fractional[:5])}); its grid is {grid_size(args.font)} px")
    name = args.font.stem
    args.out.write_text("\n".join([
        "STARTFONT 2.1", f"FONT -{name}-{args.ppem}px", f"SIZE {args.ppem} 75 75",
        f"FONTBOUNDINGBOX {args.ppem * 2} {ascent + descent} 0 {-descent}",
        f"COMMENT Rasterised by scripts/pixel-font-to-bdf.py from {args.font.name} at {args.ppem} px (FreeType mono)",
        "STARTPROPERTIES 2", f"FONT_ASCENT {ascent}", f"FONT_DESCENT {descent}", "ENDPROPERTIES",
        f"CHARS {len(records)}", *records, "ENDFONT", ""]), encoding="ascii")
    print(f"{args.out}: {len(records)} glyphs, ascent {ascent}, descent {descent}, grid {grid_size(args.font)} px")


if __name__ == "__main__":
    main()
