"""Build HD Mono: the phone page's font, a subset of IBM Plex Mono (variable, OFL 1.1), as a TTF.

Why a renamed subset (2026-12-01, D Lens chosen for the phone page): the page uses IBM Plex Mono for
headings (weight 650) and body (400). Shipping the whole variable font (205 KB TTF, 1,045 characters,
weights 100-700) would add more than the rest of the package's text and fonts together, so this script
keeps only what the Latin-script languages of the page need and only the weights it uses:

- characters: printable ASCII, Latin-1, Latin Extended-A (names from mail and chats), the punctuation
  the dictionaries use (quotes, dashes, ellipsis, bullets, arrows, narrow and thin spaces from Intl
  number and date formats), and every other character of the en, fr, de, it and es dictionaries and of
  app/index.html that the font has. CJK, Hangul, kana and other scripts are not in it: the browser
  draws them in the system font.
- weights: the wght axis limited to 400-650 (the variable font stays variable inside that range).
- hinting dropped (phones draw it unhinted); OpenType layout reduced to what these characters use.
- renamed: the OFL reserves the name "Plex" for the unmodified font, and a subset is a Modified Version,
  so every name record that says IBM Plex Mono now says HD Mono (copyright, licence and trademark notices
  are kept as they are).

The TTF it writes is turned into WOFF2 by scripts/build-hd-mono.mjs (Node's built-in Brotli; this PC's
Python has no brotli module). Run from the repository root:

  python -I scripts/build-hd-mono.py <IBMPlexMonoVar-Roman.ttf> <out.ttf> [--static]

<IBMPlexMonoVar-Roman.ttf>: IBM's plex-mono-variable release (OFL 1.1), already on the developer's PC;
never downloaded by this script. --static writes two static instances (out-400.ttf, out-650.ttf)
instead, for a size comparison.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

REPO = Path.cwd()
LATIN_DICTIONARIES = ["en", "fr", "de", "it", "es"]

# Ranges every Latin-script page needs, whatever the dictionaries say today.
BASE = (set(range(0x20, 0x7F)) | set(range(0xA0, 0x100)) | set(range(0x100, 0x180))
        | {0x2009, 0x200A, 0x202F, 0x2007, 0x2010, 0x2011, 0x2012, 0x2013, 0x2014, 0x2018, 0x2019, 0x201A, 0x201C,
           0x201D, 0x201E, 0x2022, 0x2026, 0x2030, 0x2039, 0x203A, 0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193,
           0x2212, 0x2713, 0x00D7})
# Scripts left to the system font even if a dictionary has them (CJK, kana, Hangul, ...).
OTHER_SCRIPT = re.compile(r"[Ͱ-῿⺀-￿]")


def wanted_characters() -> set[int]:
    chars = set(BASE)
    sources = [REPO / "app" / "src" / "i18n" / f"{lang}.ts" for lang in LATIN_DICTIONARIES] + [REPO / "app" / "index.html"]
    for path in sources:
        for ch in path.read_text(encoding="utf-8"):
            if not OTHER_SCRIPT.match(ch) and ord(ch) >= 0x20:
                chars.add(ord(ch))
    return chars


def rename(font: TTFont) -> None:
    """Every name that says IBM Plex Mono (family, full, PostScript, instance names) says HD Mono."""
    for record in font["name"].names:
        if record.nameID in (0, 7, 13, 14):  # copyright, trademark, licence and its URL stay as they are
            continue
        text = record.toUnicode()
        new = (text.replace("IBM Plex Mono Var", "HD Mono").replace("IBMPlexMonoVar", "HDMono")
               .replace("IBM Plex Mono", "HD Mono").replace("IBMPlexMono", "HDMono"))
        if new != text:
            record.string = new
    for record in font["name"].names:
        if record.nameID not in (0, 7, 13, 14):
            assert "Plex" not in record.toUnicode(), f"name {record.nameID} still says Plex: {record.toUnicode()}"


def subset(font: TTFont, chars: set[int]) -> int:
    options = Options()
    options.hinting = False
    options.layout_features = ["ccmp", "locl", "mark", "mkmk", "kern", "liga", "calt"]
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    options.notdef_outline = True
    options.drop_tables += ["DSIG"]
    keep = chars & set(font.getBestCmap())
    sub = Subsetter(options)
    sub.populate(unicodes=sorted(keep))
    sub.subset(font)
    return len(keep)


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    source, out = Path(sys.argv[1]), Path(sys.argv[2])
    static = "--static" in sys.argv[3:]
    chars = wanted_characters()
    if static:
        for weight in (400, 650):
            font = TTFont(source)
            kept = subset(font, chars)
            font = instancer.instantiateVariableFont(font, {"wght": weight})
            rename(font)
            target = out.with_name(f"{out.stem}-{weight}{out.suffix}")
            font.save(target)
            print(f"{target} {target.stat().st_size:,} B, {kept} characters, {len(font.getGlyphOrder())} glyphs")
        return
    # Subset first, then limit the axis (the other order fails inside fontTools' subsetter).
    font = TTFont(source)
    kept = subset(font, chars)
    font = instancer.instantiateVariableFont(font, {"wght": (400, 650)})
    rename(font)
    font.save(out)
    print(f"{out} {out.stat().st_size:,} B, {kept} characters, {len(font.getGlyphOrder())} glyphs, wght 400-650")


if __name__ == "__main__":
    main()
