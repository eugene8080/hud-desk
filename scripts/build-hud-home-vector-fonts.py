"""Subsets the Garmin faces' outline fonts for the HUD home editor.

Usage: python scripts/build-hud-home-vector-fonts.py <folder of the Garmin faces repository>

Reads the five OFL fonts the Garmin watch faces use (paths below, relative to that repository),
keeps only the characters a HUD needs (printable ASCII, degree sign, middle dot, ellipsis) and
their variation axes, and writes, under docs/hud-home/fonts/:
  <id>.ttf       the subset font (TrueType; the page embeds it as base64)
  metrics.json   per font: units per em, cap height, ascender, descender, axes, advance widths
Then run `node scripts/build-hud-home-fonts.mjs` to write them into the page.

Licences: every font here is under the SIL Open Font License 1.1 (each font's own name table says
so; the OFL texts are in docs/hud-home/fonts/*-OFL.txt). A subset is a Modified Version under the
OFL. IBM Plex Mono declares the Reserved Font Name "Plex", so its subset is renamed "Blex Mono"
(as the app's pixel table of it is called Blex); the other four declare no reserved name.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

# id -> (path in the Garmin faces repository, display name, new family name or None)
FONTS: dict[str, tuple[str, str, str | None]] = {
    "chakra": ("garmin/faces/grid/tools/ChakraPetch-SemiBold.ttf", "Chakra Petch SemiBold", None),
    "chivo": ("garmin/faces/grid/tools/ChivoMono-VariableFont_wght.ttf", "Chivo Mono", None),
    "robotomono": ("garmin/faces/grid/tools/RobotoMono-VariableFont_wght.ttf", "Roboto Mono", None),
    "blexmono": ("garmin/shared/tools/IBMPlexMono-Regular.ttf", "Blex Mono (IBM Plex Mono)", "Blex Mono"),
    "doto": ("garmin/faces/terminal/tools/Doto-Variable.ttf", "Doto", None),
}
KEEP = list(range(0x20, 0x7F)) + [0xB0, 0xB7, 0x2026]
OUT = Path("docs/hud-home/fonts")


def rename(font: TTFont, family: str) -> None:
    """Replace every family-bearing name record (1, 4, 6, 16, 21) so no reserved name remains."""
    style = font["name"].getDebugName(2) or "Regular"
    values = {1: family, 4: f"{family} {style}".strip(), 6: f"{family.replace(' ', '')}-{style}", 16: family, 21: family}
    for rec in font["name"].names:
        if rec.nameID in values:
            rec.string = values[rec.nameID]


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    src = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    metrics: dict[str, dict] = {}
    for fid, (rel, name, family) in FONTS.items():
        path = src / rel
        if not path.is_file():
            raise SystemExit(f"missing font file: {rel}")
        font = TTFont(path)
        lic = font["name"].getDebugName(13) or ""
        if "Open Font License" not in lic:
            raise SystemExit(f"{rel}: its name table does not say SIL Open Font License; not embedding it")
        opts = subset.Options()
        opts.layout_features = ["kern"]  # no ligatures or alternates: the HUD draws plain text
        opts.name_IDs = ["*"]
        opts.notdef_outline = True
        opts.drop_tables += ["DSIG"]
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=KEEP)
        sub.subset(font)
        if "fvar" in font and any(a.axisTag == "ROND" for a in font["fvar"].axes):
            # Doto's roundness axis: pinned to square dots (the HUD's angular look), after the subset,
            # which halves the file; its weight axis stays.
            font = instancer.instantiateVariableFont(font, {"ROND": 0})
        if family:
            rename(font, family)
        font.save(OUT / f"{fid}.ttf")
        upm = font["head"].unitsPerEm
        cmap = font.getBestCmap()
        hmtx = font["hmtx"]
        adv = {format(cp, "x"): hmtx[g][0] for cp, g in sorted(cmap.items()) if cp in KEEP}
        os2 = font["OS/2"]
        cap = getattr(os2, "sCapHeight", 0) or round(upm * 0.7)
        axes = {a.axisTag: [a.minValue, a.defaultValue, a.maxValue] for a in font["fvar"].axes} if "fvar" in font else {}
        metrics[fid] = {
            "name": name, "family": family or font["name"].getDebugName(1), "upm": upm, "cap": cap,
            "asc": font["hhea"].ascent, "desc": font["hhea"].descent, "axes": axes, "adv": adv,
            "copyright": font["name"].getDebugName(0),
        }
        print(f"{fid}: {(OUT / f'{fid}.ttf').stat().st_size} bytes, {len(adv)} characters, axes {list(axes)}")
    (OUT / "metrics.json").write_text(json.dumps(metrics, indent=1) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
