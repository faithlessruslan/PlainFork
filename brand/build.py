#!/usr/bin/env python3
"""Build the PlainFork brand assets.

Writes SVG files into brand/ and renders the PNG exports with headless Chrome.
Run from the repo root:  python3 brand/build.py

Sources:
  src/mark.svg   hand-drawn fork, 1024 canvas, ink on transparent
  src/type.json  outlined Inter paths (see tools/outline.py)

Palette: paper #F7F3EA, ink #1B1916, muted #6B6862.
"""
import json
import re
import subprocess
import tempfile
from pathlib import Path

BRAND = Path(__file__).resolve().parent
SRC = BRAND / "src"
PAPER = "#F7F3EA"
INK = "#1B1916"
MUTED = "#6B6862"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

TYPE = json.loads((SRC / "type.json").read_text())
CAP = TYPE["capHeight"]
ITEMS = TYPE["items"]

# Bounds of the fork art inside the 1024 square, stroke included,
# after the centering offset below is applied.
X0, Y0, W, H = 280.53, 85.74, 466.02, 912.44
CENTER = "translate(-1.54 -29.96)"

MARK = re.search(r"<g[^>]*>.*</g>", (SRC / "mark.svg").read_text(), re.S).group(0)


def mark_group(color: str) -> str:
    """Fork art, centered in the 1024 square, in the given stroke color."""
    return f'<g transform="{CENTER}">' + MARK.replace(INK, color) + "</g>"


def mark_square(color: str = INK, bg: str | None = None) -> str:
    rect = f'<rect width="1024" height="1024" fill="{bg}"/>' if bg else ""
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">'
        f"{rect}{mark_group(color)}</svg>\n"
    )


def lockup(cap: int = 100, color: str = INK) -> tuple[str, float, float]:
    """Fork plus wordmark. Returns (svg, width, height)."""
    k = cap * 1.7 / H
    art_w = W * k
    gap = cap * 0.3
    wx = art_w + gap
    wk = cap / CAP
    width = wx + ITEMS["wordmark"]["advance"] * wk
    height = cap * 1.7
    baseline = height / 2 + cap / 2
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:.2f} {height:.2f}" '
        f'width="{width:.2f}" height="{height:.2f}">'
        f'<g transform="translate({-X0 * k:.2f} {-Y0 * k:.2f}) scale({k:.6f})">{MARK.replace(INK, color)}</g>'
        f'<path fill="{color}" d="{ITEMS["wordmark"]["d"]}" transform="translate({wx:.2f} {baseline:.2f}) scale({wk:.6f})"/>'
        "</svg>\n"
    )
    return svg, width, height


def text_path(key: str, x: float, y: float, size: float, fill: str, anchor: str = "start") -> str:
    item = ITEMS[key]
    w = item["advance"] * size / 1000
    dx = (x - w / 2) if anchor == "middle" else x
    return f'<path d="{item["d"]}" fill="{fill}" transform="translate({dx:.2f} {y:.2f}) scale({size / 1000:.6f})"/>'


def scroll_svg(w: int, h: int) -> str:
    """Open Graph image: paper field, centered lockup, tagline, address."""
    lk, lw, lh = lockup(96)
    scale = 1.0
    x = (w - lw * scale) / 2
    y = 168
    parts = [f'<rect width="{w}" height="{h}" fill="{PAPER}"/>']
    parts.append(f'<g transform="translate({x:.2f} {y:.2f}) scale({scale})">{inner(lk)}</g>')
    parts.append(text_path("tagline", w / 2, y + lh + 92, 42, INK, "middle"))
    parts.append(text_path("url", w / 2, y + lh + 232, 24, MUTED, "middle"))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">' + "".join(parts) + "</svg>\n"


def banner_svg(w: int = 1500, h: int = 500) -> str:
    lk, lw, lh = lockup(120)
    x = (w - lw) / 2
    y = 88
    parts = [f'<rect width="{w}" height="{h}" fill="{PAPER}"/>']
    parts.append(f'<g transform="translate({x:.2f} {y:.2f})">{inner(lk)}</g>')
    parts.append(text_path("tagline", w / 2, y + lh + 92, 46, INK, "middle"))
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">' + "".join(parts) + "</svg>\n"


def inner(svg: str) -> str:
    return re.sub(r"^<svg[^>]*>", "", svg).replace("</svg>\n", "").replace("</svg>", "")


def render(svg: str, w: int, h: int, out: Path, transparent: bool = True) -> None:
    """Rasterise an SVG at exactly w x h using headless Chrome."""
    svg = re.sub(r'width="[\d.]+" height="[\d.]+"', f'width="{w}" height="{h}"', svg, count=1)
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "render.svg"
        src.write_text(svg)
        cmd = [
            CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
            f"--user-data-dir={tmp}/profile", "--force-device-scale-factor=1",
            f"--window-size={w},{h}", f"--screenshot={out}", f"file://{src}",
        ]
        if transparent:
            cmd.insert(-2, "--default-background-color=00000000")
        subprocess.run(cmd, check=True, capture_output=True)
    print(f"{out.relative_to(BRAND)}  {w}x{h}")


def main() -> None:
    svgs = {
        "logo.svg": lockup(100)[0],
        "logo-paper.svg": lockup(100, PAPER)[0],
        "logo-mark.svg": mark_square(),
        "logo-mark-paper.svg": mark_square(PAPER),
        "favicon.svg": mark_square().replace(
            "</svg>",
            "<style>@media (prefers-color-scheme:dark){path{stroke:#F7F3EA}}</style></svg>",
        ),
        "og-image.svg": scroll_svg(1200, 630),
        "x-banner.svg": banner_svg(),
    }
    for name, svg in svgs.items():
        (BRAND / name).write_text(svg)
        print("wrote", name)

    # The site and directory listings only need the PNGs, but the SVGs stay
    # alongside them so the mark can be used at any size.
    render(mark_square(), 1024, 1024, BRAND / "logo-1024.png")
    render(mark_square(bg=PAPER), 512, 512, BRAND / "favicon-512.png", transparent=False)
    render(mark_square(bg=PAPER), 180, 180, BRAND / "favicon-180.png", transparent=False)
    render(mark_square(), 32, 32, BRAND / "favicon-32.png")
    render(scroll_svg(1200, 630), 1200, 630, BRAND / "og-image.png", transparent=False)
    render(banner_svg(), 1500, 500, BRAND / "x-banner.png", transparent=False)

    tokens = {
        "paper": PAPER,
        "ink": INK,
        "muted": MUTED,
        "mark": "hand-drawn fork, three tines",
        "type": {"brand": "Inter SemiBold", "ui": "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"},
    }
    (BRAND / "tokens.json").write_text(json.dumps(tokens, indent=1) + "\n")
    print("wrote tokens.json")


if __name__ == "__main__":
    main()
