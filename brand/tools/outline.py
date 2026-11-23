#!/usr/bin/env python3
"""Outline the brand type into path data.

Input:  Inter release 4.1 (extras/ttf/*.ttf). Download from rsms.me/inter.
Output: src/type.json  (paths at font size 1000, baseline at y=0, cap 727.5)

Run: python3 brand/tools/outline.py /path/to/Inter-4.1/extras/ttf
"""
import json
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.misc.transform import Transform

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "src" / "type.json"
SIZE = 1000

ITEMS = {
    "wordmark": ("SemiBold", "PlainFork"),
    "tagline": ("Regular", "A tool to simplify language."),
    "url": ("Regular", "plainfork.com"),
}


def outline(font_dir: Path, weight: str, text: str, size: int = SIZE):
    font = TTFont(font_dir / f"Inter-{weight}.ttf")
    upm = font["head"].unitsPerEm
    cmap = font.getBestCmap()
    glyphs = font.getGlyphSet()
    hmtx = font["hmtx"]
    scale = size / upm
    x = 0.0
    parts = []
    for ch in text:
        name = cmap[ord(ch)]
        pen = SVGPathPen(glyphs)
        glyphs[name].draw(TransformPen(pen, Transform(scale, 0, 0, -scale, x, 0)))
        parts.append(pen.getCommands())
        x += hmtx[name][0] * scale
    return "".join(parts), x, font["OS/2"].sCapHeight * scale


def main() -> None:
    font_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    if font_dir is None or not (font_dir / "Inter-SemiBold.ttf").exists():
        raise SystemExit("usage: outline.py <dir with Inter-SemiBold.ttf>")
    items = {}
    for key, (weight, text) in ITEMS.items():
        d, width, cap = outline(font_dir, weight, text)
        items[key] = {"d": d, "advance": round(width, 2)}
        print(f"{key}: {width:.1f} units")
    OUT.write_text(json.dumps({"font": "Inter 4.1, SIL Open Font License", "size": SIZE, "capHeight": round(cap, 2), "items": items}, indent=1) + "\n")
    print("wrote", OUT)


if __name__ == "__main__":
    main()
