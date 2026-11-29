"""Build the proportional reader fonts' glyph tables (run by hand).

Eugene, 2026-11-29, on the font ladder review page (scripts/font-ladder.mjs): "UW ttyp0 9x17 is too
wide, replace it with something else; add the rest of your fonts, I will decide on the next turn."
These are the 15 proportional pixel fonts of that page that do not overshoot the native font
(capitals <= 16 px, average advance <= native's on the same text, line <= 27 px).

    python -I scripts/build-prop-fonts.py --prop .local/font-ladder/dl/prop --pixellari .local/fonts-prop/Pixellari-16.bdf

Inputs (release archives unpacked into --prop by the font ladder research; read as data, nothing
from them is run):
  font-adobe-75dpi-1.0.4, font-adobe-100dpi-1.0.4, font-bh-75dpi-1.0.4, font-bh-100dpi-1.0.4,
  font-bitstream-75dpi-1.0.4, font-adobe-utopia-100dpi-1.0.5, font-cronyx-cyrillic-1.0.4
  (www.x.org/releases/individual/font/), galmuri/Galmuri14.bdf (Galmuri v2.40.4, OFL-1.1).
  --pixellari: Pixellari.ttf drawn at its 16 px grid by scripts/pixel-font-to-bdf.py (OFL-1.1).
Outputs:
  app/src/fonts/proportional.ts            one table per font
  app/src/fonts/PROPORTIONAL-FONT-LICENSES.txt   every package's COPYING/LICENSE text and each
                                           font's own COPYRIGHT and NOTICE lines (bundled into
                                           FONT-LICENSES.txt by app/vite.config.ts)

Glyphs are copied unchanged: each keeps its advance (DWIDTH) and ink box (BBX) as the BDF has
them, including the accents of capitals that reach above FONT_ASCENT (X11 draws those over the line
above too; the Lucida notice allows the name only for bitmaps "not modified in any way"). The pixels
outside the font's line are counted and printed; printable ASCII must have none. Box drawing, block
elements and Braille are left out on purpose: the reader draws those geometrically, fitted to the
figure width, so tables of them join up.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
# Latin-1, Latin Extended-A, general punctuation (dashes, quotes, bullet, ellipsis), currency,
# the trade mark sign, arrows and the minus sign. Anything else falls back to the CJK table or to
# the WebView font, as in the monospace fonts.
RANGES = [(0x20, 0x7E), (0xA0, 0x17F), (0x2010, 0x2069), (0x20A0, 0x20C0), (0x2122, 0x2122),
          (0x2190, 0x21FF), (0x2212, 0x2212)]
ADOBE75 = "font-adobe-75dpi/font-adobe-75dpi-1.0.4"
ADOBE100 = "font-adobe-100dpi/font-adobe-100dpi-1.0.4"
BH75 = "font-bh-75dpi/font-bh-75dpi-1.0.4"
BH100 = "font-bh-100dpi/font-bh-100dpi-1.0.4"
BITSTREAM75 = "font-bitstream-75dpi/font-bitstream-75dpi-1.0.4"
UTOPIA100 = "font-adobe-utopia-100dpi/font-adobe-utopia-100dpi-1.0.5"
CRONYX = "font-cronyx-cyrillic/font-cronyx-cyrillic-1.0.4"
# Table name, BDF (under --prop unless it is the Pixellari BDF), the package whose licence covers
# it. Smallest capitals first, the order the app lists them in (it reverses for Compare fonts).
FONTS = [
    ("PIXELLARI_16", None, "pixellari"),
    ("CRONYX_17", f"{CRONYX}/crox3h.bdf", CRONYX),
    ("HELVETICA_17", f"{ADOBE100}/helvR12.bdf", ADOBE100),
    ("UTOPIA_17", f"{UTOPIA100}/UTRG__12.bdf", UTOPIA100),
    ("SCHOOLBOOK_17", f"{ADOBE100}/ncenR12.bdf", ADOBE100),
    ("LUCIDA_SANS_17", f"{BH100}/luRS12.bdf", BH100),
    ("TIMES_18", f"{ADOBE75}/timR18.bdf", ADOBE75),
    ("TIMES_20", f"{ADOBE100}/timR14.bdf", ADOBE100),
    ("CHARTER_19", f"{BITSTREAM75}/charR18.bdf", BITSTREAM75),
    ("LUCIDA_BRIGHT_17", f"{BH100}/lubR12.bdf", BH100),
    ("HELVETICA_18", f"{ADOBE75}/helvR18.bdf", ADOBE75),
    ("SCHOOLBOOK_18", f"{ADOBE75}/ncenR18.bdf", ADOBE75),
    ("HELVETICA_20", f"{ADOBE100}/helvR14.bdf", ADOBE100),
    ("CRONYX_20", f"{CRONYX}/crox4h.bdf", CRONYX),
    ("GALMURI_14", "galmuri/Galmuri14.bdf", "galmuri"),
]
# Licence file of each source package (relative to --prop; Pixellari's sits beside its TTF).
LICENCES = {
    ADOBE75: f"{ADOBE75}/COPYING", ADOBE100: f"{ADOBE100}/COPYING", BH75: f"{BH75}/COPYING",
    BH100: f"{BH100}/COPYING", BITSTREAM75: f"{BITSTREAM75}/COPYING", UTOPIA100: f"{UTOPIA100}/COPYING",
    CRONYX: f"{CRONYX}/COPYING", "galmuri": "galmuri/LICENSE.txt", "pixellari": "pixellari/LICENSE",
}
TITLES = {
    ADOBE75: "Adobe Helvetica, Times and New Century Schoolbook, X.Org font-adobe-75dpi 1.0.4",
    ADOBE100: "Adobe Helvetica, Times and New Century Schoolbook, X.Org font-adobe-100dpi 1.0.4",
    BH75: "Bigelow & Holmes Lucida, X.Org font-bh-75dpi 1.0.4",
    BH100: "Bigelow & Holmes Lucida Sans and Lucida Bright, X.Org font-bh-100dpi 1.0.4",
    BITSTREAM75: "Bitstream Charter, X.Org font-bitstream-75dpi 1.0.4",
    UTOPIA100: "Adobe Utopia, X.Org font-adobe-utopia-100dpi 1.0.5",
    CRONYX: "Cronyx Helvetica, X.Org font-cronyx-cyrillic 1.0.4",
    "galmuri": "Galmuri 2.40.4 (c) 2019-2025 Lee Minseo, SIL Open Font License 1.1",
    "pixellari": "Pixellari by Zacchary Dempsey-Plante, SIL Open Font License 1.1 (drawn at its 16 px grid)",
}


def wanted(code: int) -> bool:
    return any(lo <= code <= hi for lo, hi in RANGES)


def unicode_of(code: int, registry: str) -> int | None:
    """The Unicode code point of a BDF ENCODING in the font's charset."""
    if registry in ("ISO10646", "ISO8859"):  # ISO 8859-1 is the first 256 code points of Unicode
        return code if registry == "ISO10646" or code < 256 else None
    if registry == "KOI8":  # Cronyx: KOI8-R; ASCII below 0x80, Cyrillic and box drawing above
        if code < 0x80:
            return code
        try:
            return ord(bytes([code]).decode("koi8_r"))
        except (ValueError, UnicodeDecodeError):
            return None
    raise SystemExit(f"unknown charset registry {registry!r}")


def prop_string(lines: list[str], key: str) -> str | None:
    for line in lines:
        if line.startswith(key + " "):
            value = line[len(key) + 1:].strip()
            return value[1:-1].strip() if value.startswith('"') and value.endswith('"') else value
    return None


def read_bdf(path: Path) -> dict:
    lines = path.read_text(encoding="utf-8" if "galmuri" in str(path).lower() else "latin-1").splitlines()
    ascent, descent = int(prop_string(lines, "FONT_ASCENT")), int(prop_string(lines, "FONT_DESCENT"))
    registry = (prop_string(lines, "CHARSET_REGISTRY") or "").upper()
    if not registry:  # Pixellari's BDF from pixel-font-to-bdf.py names no charset: its codes are Unicode
        registry = "ISO10646"
    height = ascent + descent
    glyphs: dict[int, tuple[int, int, int, int, int, list[int]]] = {}
    clipped = clipped_ascii = 0
    i = 0
    while i < len(lines):
        if not lines[i].startswith("STARTCHAR"):
            i += 1
            continue
        code = adv = bbx = None
        hex_rows: list[str] = []
        i += 1
        while not lines[i].startswith("ENDCHAR"):
            parts = lines[i].split()
            if parts[0] == "ENCODING":
                code = int(parts[1])
            elif parts[0] == "DWIDTH":
                adv = int(parts[1])
            elif parts[0] == "BBX":
                bbx = tuple(int(v) for v in parts[1:5])
            elif parts[0] == "BITMAP":
                i += 1
                while not lines[i].startswith("ENDCHAR"):
                    hex_rows.append(lines[i].strip())
                    i += 1
                break
            i += 1
        uni = unicode_of(code, registry) if code is not None and code >= 0 else None
        if uni is None or not wanted(uni) or adv is None or adv <= 0 or bbx is None:
            continue
        w, h, xo, yo = bbx
        if len(hex_rows) != h:
            raise SystemExit(f"{path.name} U+{uni:04X}: {len(hex_rows)} bitmap rows for BBX height {h}")
        # A row is the glyph's w pixels padded to whole bytes, high bit first; some fonts pad further
        # (Bitstream Charter writes 8 px rows as 16 bits, '3c00'). Drop the extra low-order bytes so
        # every row is exactly ceil(w / 8) bytes, the form the app reads.
        nbytes = (w + 7) // 8
        rows = []
        for value in hex_rows:
            extra = len(value) - 2 * nbytes
            if extra < 0 or extra % 2:
                raise SystemExit(f"{path.name} U+{uni:04X}: row {value!r} is short for a {w} px glyph")
            row = int(value, 16)
            if row & ((1 << (4 * extra)) - 1):
                raise SystemExit(f"{path.name} U+{uni:04X}: ink in the padding of row {value!r}")
            rows.append(row >> (4 * extra))
        if w > 32:
            raise SystemExit(f"{path.name} U+{uni:04X}: {w} px wide; the app's row format holds 32")
        # Rows of the line box (0 = top of the ascent) the glyph's bitmap rows land on; ink outside
        # [0, height) is counted, not removed.
        top = ascent - (yo + h)
        outside = sum(bin(rows[r]).count("1") for r in range(h) if not 0 <= top + r < height)
        clipped += outside
        if outside and uni <= 0x7E:
            clipped_ascii += outside
        if not any(rows):  # a blank glyph (space): no box, only the advance
            w = h = xo = yo = 0
            rows = []
        glyphs[uni] = (adv, w, h, xo, yo, rows)
    if clipped_ascii:
        raise SystemExit(f"{path.name}: {clipped_ascii} ASCII pixels fall outside the line")
    missing = [chr(c) for c in range(0x20, 0x7F) if c not in glyphs]
    if missing:
        raise SystemExit(f"{path.name}: no glyph for {''.join(missing)!r}")
    return {"ascent": ascent, "height": height, "glyphs": glyphs, "clipped": clipped,
            "copyright": prop_string(lines, "COPYRIGHT"), "notice": prop_string(lines, "NOTICE"),
            "font": prop_string(lines, "FONT")}


def encode(code: int, glyph: tuple[int, int, int, int, int, list[int]]) -> str:
    # 'code:advance,w,h,xoff,yoff,rows': rows as in the BDF, 2 hex digits per started 8 px
    # (the high bit of the first byte is the glyph's leftmost pixel); none for a blank glyph.
    adv, w, h, xo, yo, rows = glyph
    digits = 2 * ((w + 7) // 8)
    return f"{code:x}:{adv},{w},{h},{xo},{yo}," + "".join(f"{r:0{digits}x}" for r in rows)


HEADER = (
    "// Generated by scripts/build-prop-fonts.py. Do not edit by hand.\n"
    "// Proportional pixel fonts for the small-text reader, glyphs unchanged from their BDFs.\n"
    "// Notices and licences: fonts/PROPORTIONAL-FONT-LICENSES.txt (Adobe/DEC X11, Bigelow & Holmes,\n"
    "// Bitstream, Adobe Utopia, Cronyx; Galmuri and Pixellari under the SIL Open Font License 1.1).\n"
    "// Helvetica, Times and New Century Schoolbook are trademarks of Linotype-Hell AG and/or its\n"
    "// subsidiaries; Lucida is a registered trademark of Bigelow & Holmes; Charter of Bitstream Inc.;\n"
    "// Utopia of Adobe Systems Incorporated.\n"
    "// Entry: hex code point ':' advance,width,height,xoff,yoff,rows (BDF BBX offsets from the pen\n"
    "// position on the baseline; rows in hex, 2 digits per started 8 px, high bit = leftmost pixel).\n"
    "// height = the font's line (ascent + descent); ascent = rows above the baseline.\n"
)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--prop", type=Path, required=True, help="folder holding the unpacked font packages")
    ap.add_argument("--pixellari", type=Path, required=True, help="Pixellari-16.bdf from pixel-font-to-bdf.py")
    args = ap.parse_args()
    out_dir = REPO / "app" / "src" / "fonts"
    tables, notices = [], {}
    for name, rel, package in FONTS:
        path = args.pixellari if rel is None else args.prop / rel
        font = read_bdf(path)
        glyphs = font["glyphs"]
        body = ";".join(encode(code, glyphs[code]) for code in sorted(glyphs))
        tables.append(f"export const {name} = {{ prop: true, height: {font['height']}, ascent: {font['ascent']}, glyphs: '{body}' }} as const;\n")
        notices.setdefault(package, []).append((path.name, font))
        print(f"{name}: {path.name}, line {font['height']}, ascent {font['ascent']}, {len(glyphs)} glyphs, "
              f"{len(body)} chars, {font['clipped']} pixels drawn outside the line (accents; none in ASCII)")
    (out_dir / "proportional.ts").write_text(HEADER + "".join(tables), encoding="utf-8", newline="\n")

    parts = ["Proportional pixel fonts of the small-text reader (app/src/fonts/proportional.ts), copied\n"
             "from their BDF files with the glyphs unchanged (scripts/build-prop-fonts.py).\n"]
    for package, fonts in notices.items():
        parts.append("\n" + "=" * 78 + f"\n{TITLES[package]}\n")
        for file, font in fonts:
            lines = [f"  {file}: {font['font']}"]
            if font["copyright"]:
                lines.append(f"    {font['copyright']}")
            if font["notice"]:
                lines.append(f"    {font['notice']}")
            parts.append("\n".join(lines) + "\n")
        parts.append("\n" + (args.prop / LICENCES[package]).read_text(encoding="utf-8").strip() + "\n")
    licence = "".join(parts)
    if any(ord(c) < 9 or 13 < ord(c) < 32 or 0x7F <= ord(c) <= 0x9F for c in licence):
        sys.exit("control characters in the licence text")
    (out_dir / "PROPORTIONAL-FONT-LICENSES.txt").write_text(licence, encoding="utf-8", newline="\n")
    print("ok", (out_dir / "proportional.ts").stat().st_size, "bytes")


if __name__ == "__main__":
    main()
