#!/usr/bin/env python3
"""Turn the drawn fork into the mark.

Input:  src/mark-source.webp, the hand-drawn fork (white on dark).
Output: src/mark.svg, a single filled path on a 1024 square, centered.

The drawing's lines are thinner than the wordmark stems, so the mask is
dilated before tracing: that thickens the stroke evenly and keeps the
hand-drawn wobble in the outline.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
import potrace
from PIL import Image, ImageFilter

BRAND = Path(__file__).resolve().parent.parent
SRC = BRAND / "src"
INK = "#1B1916"
CANVAS = 1024
FILL = 0.90  # art height as a share of the canvas
DILATE = 11  # pixels, source space; +22 px on the stroke width


def bbox(curve):
    xs, ys = [curve.start_point.x], [curve.start_point.y]
    for s in curve.segments:
        pts = [s.c] if s.is_corner else [s.c1, s.c2]
        pts.append(s.end_point)
        for p in pts:
            xs.append(p.x)
            ys.append(p.y)
    return min(xs), min(ys), max(xs), max(ys)


def main() -> None:
    mask = np.array(Image.open(SRC / "mark-source.webp").convert("L")) > 120
    mask = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.MaxFilter(DILATE * 2 + 1))) > 0
    path = potrace.Bitmap(mask).trace(turdsize=8, alphamax=1.0, opttolerance=0.3)
    curves = [c for c in path if (bbox(c)[2] - bbox(c)[0]) < 600]
    curve = max(curves, key=lambda c: (lambda b: (b[2] - b[0]) * (b[3] - b[1]))(bbox(c)))
    x0, y0, x1, y1 = bbox(curve)
    w, h = x1 - x0, y1 - y0
    k = CANVAS * FILL / h
    tx = CANVAS / 2 - (x0 + w / 2) * k
    ty = CANVAS / 2 - (y0 + h / 2) * k

    def p(pt):
        return f"{pt.x * k + tx:.2f} {pt.y * k + ty:.2f}"

    d = [f"M {p(curve.start_point)}"]
    for s in curve.segments:
        if s.is_corner:
            d.append(f"L {p(s.c)}")
            d.append(f"L {p(s.end_point)}")
        else:
            d.append(f"C {p(s.c1)} {p(s.c2)} {p(s.end_point)}")
    d.append("Z")

    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {CANVAS} {CANVAS}" width="{CANVAS}" height="{CANVAS}">\n'
        f'  <g fill="{INK}"><path d="{" ".join(d)}"/></g>\n</svg>\n'
    )
    (SRC / "mark.svg").write_text(svg)
    print(f"art {w * k:.1f} x {h * k:.1f} at x {CANVAS / 2 - w * k / 2:.1f} y {CANVAS / 2 - h * k / 2:.1f}")


if __name__ == "__main__":
    main()
