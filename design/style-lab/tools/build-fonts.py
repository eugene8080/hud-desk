"""Build the style lab's font files (2026-12-01).

1. fonts/g2-bitmap-fonts.js: the G2 glasses fonts the HUD Desk app ships, read from the app's own glyph
   tables (app/src/fonts/glyphs.ts and proportional.ts), limited to the characters the lab draws (ASCII,
   Latin-1 and some punctuation), with the labels the app's Compare fonts screen uses (fineLabel in
   app/src/fine-text.ts: a monospace font gets its cell and 'mono'). The lab draws them pixel by pixel on
   a canvas, as the glasses do.
2. fonts/g2/: the app's licence files for those glyph tables, copied unchanged.
3. fonts/outline/: outline fonts found on this PC, copied unchanged (never downloaded), each with its OFL
   text: IBM Plex Mono variable (Blex's source), and from the Garmin watch-face repository Roboto Mono
   variable, Doto variable, Chivo Mono variable, Chakra Petch SemiBold and IBM Plex Mono Regular.
   Where no OFL file sits beside a font, its licence file is the font's own copyright line (name record 0)
   followed by the SIL OFL 1.1 text.

Run from the repository root:
  python -I design/style-lab/tools/build-fonts.py --garmin <watch-face repo>/garmin --plex-var <folder>
where <folder> holds IBMPlexMonoVar-Roman.ttf and its license.txt (IBM's plex-mono-variable release).
The source folders are on the developer's PC and are given as arguments, not written here (public repo);
the copies in design/style-lab/fonts/ are what the lab uses, so the lab does not need this script to run.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

from fontTools.ttLib import TTFont

REPO = Path.cwd()
APP_FONTS = REPO / "app" / "src" / "fonts"
LAB = REPO / "design" / "style-lab"
OUT_JS = LAB / "fonts" / "g2-bitmap-fonts.js"
OUT_G2 = LAB / "fonts" / "g2"
OUT_OUTLINE = LAB / "fonts" / "outline"

# Outline fonts on this PC (copied, never downloaded). licence: an OFL file beside or for the font, or
# None to build one from the font's copyright line and the OFL text. GARMIN and PLEX_VAR_DIR come from
# the command line (main()).
GARMIN = Path(".")
PLEX_VAR_DIR = Path(".")


def outline_sources() -> list[tuple[str, Path, Path | None]]:
    return [
    ("IBMPlexMonoVar-Roman.ttf", PLEX_VAR_DIR / "IBMPlexMonoVar-Roman.ttf", PLEX_VAR_DIR / "license.txt"),
    ("IBMPlexMono-Regular.ttf", GARMIN / "shared/tools/IBMPlexMono-Regular.ttf", GARMIN / "faces/terminal/resources/fonts/OFL.txt"),
    ("RobotoMono-VariableFont_wght.ttf", GARMIN / "faces/grid/tools/RobotoMono-VariableFont_wght.ttf", None),
    ("ChivoMono-VariableFont_wght.ttf", GARMIN / "faces/grid/tools/ChivoMono-VariableFont_wght.ttf", None),
    ("Doto-Variable.ttf", GARMIN / "faces/terminal/tools/Doto-Variable.ttf", None),
    ("ChakraPetch-SemiBold.ttf", GARMIN / "faces/grid/tools/ChakraPetch-SemiBold.ttf", GARMIN / "faces/grid/resources/fonts/OFL.txt"),
    ]


def ofl_source() -> Path:
    """The OFL 1.1 body (from "This Font Software is licensed ..." on) is taken from Chakra Petch's OFL.txt."""
    return GARMIN / "faces/grid/resources/fonts/OFL.txt"

# The app's fonts in Compare fonts order (largest first: FONTS_BY_SIZE = FINE_FONTS reversed), with the
# NAMES of app/src/fine-text.ts and the licence of each table.
APP_FONT_ORDER = ["galmuri14", "sony16", "helv17", "mssans20", "cronyx17", "roboto14", "ark16", "galmuri11",
                  "helv14", "blex14", "ttyp15", "fixed14", "departure", "fixed", "terminus", "gohu", "scientifica"]
TABLE_OF = {
    "scientifica": "SCIENTIFICA", "gohu": "GOHU", "terminus": "TERMINUS", "fixed": "FIXED", "departure": "DEPARTURE_MONO",
    "fixed14": "FIXED14", "ttyp15": "TTYP0_15", "blex14": "BLEX_MONO_14", "helv14": "HELVETICA_14",
    "galmuri11": "GALMURI_11", "ark16": "ARK_PIXEL_16", "roboto14": "ROBOTO_MONO_14", "cronyx17": "CRONYX_17",
    "mssans20": "MS_SANS_SERIF_20", "helv17": "HELVETICA_17", "sony16": "SONY_16", "galmuri14": "GALMURI_14",
}
NAMES = {
    "scientifica": "Scientifica", "gohu": "GohuFont", "terminus": "Terminus", "fixed": "Misc Fixed", "departure": "Departure",
    "fixed14": "Misc Fixed", "ttyp15": "UW ttyp0", "blex14": "Blex", "helv14": "Helvetica 14", "galmuri11": "Galmuri11",
    "ark16": "Ark Pixel 16", "roboto14": "Roboto", "cronyx17": "Cronyx 17", "mssans20": "MS Sans Serif 20",
    "helv17": "Helvetica 17", "sony16": "Sony", "galmuri14": "Galmuri14",
}
LICENCE = {
    "scientifica": ("OFL-1.1", "g2/SCIENTIFICA-OFL.txt"), "gohu": ("WTFPL", "g2/GOHUFONT-LICENSE.txt"),
    "terminus": ("OFL-1.1", "g2/TERMINUS-OFL.txt"), "fixed": ("public domain", "g2/MISC-FIXED-COPYING.txt"),
    "departure": ("OFL-1.1", "DEPARTURE-MONO-OFL.txt"), "fixed14": ("public domain", "g2/MISC-FIXED-COPYING.txt"),
    "ttyp15": ("ttyp0 License", "g2/TTYP0-LICENSE.txt"),
    "blex14": ("OFL-1.1 (IBM Plex Mono, renamed: 'Plex' is reserved)", "g2/PROPORTIONAL-FONT-LICENSES.txt"),
    "helv14": ("X11/Adobe bitmap notice; Helvetica is a Linotype trademark", "g2/PROPORTIONAL-FONT-LICENSES.txt"),
    "galmuri11": ("OFL-1.1", "g2/PROPORTIONAL-FONT-LICENSES.txt"), "ark16": ("OFL-1.1", "g2/PROPORTIONAL-FONT-LICENSES.txt"),
    "roboto14": ("OFL-1.1 (Roboto Mono)", "g2/PROPORTIONAL-FONT-LICENSES.txt"),
    "cronyx17": ("Cronyx X11 notice", "g2/PROPORTIONAL-FONT-LICENSES.txt"),
    "mssans20": ("LGPL-2.1-or-later (Wine)", "g2/PROPORTIONAL-FONT-LICENSES.txt"),
    "helv17": ("X11/Adobe bitmap notice; Helvetica is a Linotype trademark", "g2/PROPORTIONAL-FONT-LICENSES.txt"),
    "sony16": ("Sony X11 notice", "g2/PROPORTIONAL-FONT-LICENSES.txt"),
    "galmuri14": ("OFL-1.1", "g2/PROPORTIONAL-FONT-LICENSES.txt"),
}
APP_LICENCE_FILES = ["TERMINUS-OFL.txt", "GOHUFONT-LICENSE.txt", "SCIENTIFICA-OFL.txt", "MISC-FIXED-COPYING.txt",
                     "TTYP0-LICENSE.txt", "PROPORTIONAL-FONT-LICENSES.txt"]

# Characters the lab draws: printable ASCII, Latin-1, and the punctuation its strings use.
KEEP = set(range(0x20, 0x7F)) | set(range(0xA0, 0x100)) | {0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D,
                                                             0x2022, 0x2026, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212}

# Both files: "export const NAME = { meta..., glyphs: '...' };" (proportional.ts adds "as const").
TABLE_RE = re.compile(r"^export const (\w+) = \{ (.*?)glyphs: '([^']*)' \}(?: as const)?;?\s*$")


def read_tables(path: Path) -> dict[str, dict]:
    tables = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        m = TABLE_RE.match(line)
        if not m:
            continue
        name, meta, glyphs = m.groups()
        fields = dict(re.findall(r"(\w+): (\w+)", meta))
        tables[name] = {"meta": fields, "glyphs": glyphs}
    return tables


def build_js() -> list[dict]:
    tables = {**read_tables(APP_FONTS / "glyphs.ts"), **read_tables(APP_FONTS / "proportional.ts")}
    fonts = []
    for fid in APP_FONT_ORDER:
        t = tables[TABLE_OF[fid]]
        meta, prop = t["meta"], t["meta"].get("prop") == "true"
        entries = [e for e in t["glyphs"].split(";") if e and int(e.split(":")[0], 16) in KEEP]
        height, ascent = int(meta["height"]), int(meta["ascent"])
        if prop:
            adv = {int(e.split(":")[0], 16): int(e.split(":")[1].split(",")[0]) for e in entries}
            mono = len({adv.get(c) for c in range(0x21, 0x7F)}) == 1
            label = f"{NAMES[fid]} {adv[0x30]}x{height} mono" if mono else NAMES[fid]
            width = adv[0x30] if mono else None
        else:
            width = int(meta["width"])
            mono = True
            label = f"{NAMES[fid]} {width}x{height} mono"
        licence, licence_file = LICENCE[fid]
        fonts.append({"id": fid, "label": label, "kind": "prop" if prop else "cell", "width": width, "height": height,
                      "ascent": ascent, "mono": mono, "licence": licence, "licenceFile": licence_file,
                      "glyphs": ";".join(entries)})
    header = (
        "// Generated by design/style-lab/tools/build-fonts.py from app/src/fonts/glyphs.ts and proportional.ts.\n"
        "// Do not edit by hand. The HUD Desk app's G2 fonts, ASCII + Latin-1 + some punctuation only, labelled as the\n"
        "// app's Compare fonts screen labels them. Cell entries: hex code point ':' one byte per row (two above 8 px),\n"
        "// high bit = leftmost pixel. Proportional entries: hex ':' advance,width,height,xoff,yoff,rows (BDF box from\n"
        "// the pen on the baseline). Licences: fonts/g2/ and fonts/DEPARTURE-MONO-OFL.txt; MS Sans Serif 20 is Wine's\n"
        "// (LGPL 2.1 or later; source: app/src/fonts/proportional.ts, built by scripts/build-prop-fonts.py).\n"
    )
    OUT_JS.write_text(header + "window.G2_FONTS = " + json.dumps(fonts, indent=0, ensure_ascii=True) + ";\n",
                      encoding="utf-8", newline="\n")
    return fonts


def ofl_body() -> str:
    text = ofl_source().read_text(encoding="utf-8")
    start = text.index("This Font Software is licensed")
    return text[start:]


def copy_fonts() -> list[str]:
    OUT_G2.mkdir(parents=True, exist_ok=True)
    OUT_OUTLINE.mkdir(parents=True, exist_ok=True)
    for name in APP_LICENCE_FILES:
        shutil.copyfile(APP_FONTS / name, OUT_G2 / name)
    done = []
    for name, src, licence in outline_sources():
        shutil.copyfile(src, OUT_OUTLINE / name)
        stem = name.rsplit(".", 1)[0]
        target = OUT_OUTLINE / f"{stem}-OFL.txt"
        if licence is not None:
            shutil.copyfile(licence, target)
        else:
            copyright_line = TTFont(src, lazy=True)["name"].getDebugName(0)
            target.write_text(f"{copyright_line}\n\n{ofl_body()}", encoding="utf-8", newline="\n")
        done.append(f"{name} ({src.stat().st_size:,} B) + {target.name}")
    return done


if __name__ == "__main__":
    if not (APP_FONTS / "glyphs.ts").exists():
        sys.exit("run from the repository root")
    parser = argparse.ArgumentParser(description="Build the style lab's font files.")
    parser.add_argument("--garmin", type=Path, required=True, help="the watch-face repository's garmin/ folder")
    parser.add_argument("--plex-var", type=Path, required=True, help="folder with IBMPlexMonoVar-Roman.ttf and license.txt")
    args = parser.parse_args()
    GARMIN, PLEX_VAR_DIR = args.garmin, args.plex_var
    for _, src, licence in outline_sources():
        for path in (src, licence):
            if path is not None and not path.exists():
                sys.exit(f"missing: {path}")
    fonts = build_js()
    for f in fonts:
        print(f"{f['id']:12} {f['label']:22} {f['kind']:5} h{f['height']} glyphs {len(f['glyphs'].split(';'))}")
    print(f"{OUT_JS} {OUT_JS.stat().st_size:,} B")
    for line in copy_fonts():
        print(line)
