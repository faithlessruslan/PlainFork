# PlainFork brand

PlainFork is a tool that simplifies language. The checker looks for the writing
habits that make text dull and shows the plain version.

The look is two colors and one mark. Off-white paper, off-black ink, a
hand-drawn fork. Nothing else.

## Colors

| Token | Hex | Use | Contrast |
|---|---|---|---|
| paper | `#F7F3EA` | page and image background | 15.8:1 against ink |
| ink | `#1B1916` | text, mark, buttons | 15.8:1 against paper |
| muted | `#6B6862` | secondary text only, 24px and up | 5.0:1 against paper |

No other colors. No gradients, no shadows, no accent hue. Buttons are ink
rectangles with paper text.

The contrast numbers above are measured, not estimated. Muted text is for short
labels and captions. Do not set long copy in muted.

## Type

The wordmark is Inter Regular, outlined to a path so it renders the same
everywhere. Supporting text is Inter Regular too. Download Inter from
<https://rsms.me/inter/>, license SIL OFL 1.1.

Product UI uses the system stack, so pages stay fast:
`system-ui, -apple-system, Segoe UI, Roboto, sans-serif`.

## The mark

A three-tine fork drawn by hand. The lines waver, the tines are uneven, and the
handle leans a little. That is on purpose. Do not smooth it, do not straighten
it, do not redraw it in a geometric style.

The master drawing is `src/mark-source.webp`, white on dark. `tools/trace.py`
turns it into `src/mark.svg` and thickens the stroke by 22 px in source space,
so the fork's lines match the wordmark's stems. Change the `DILATE` value there
to make the lines heavier or lighter, then rerun the trace and the build.

- Line weight: about 8 percent of the mark height. That ratio is what matches
  Inter Regular stems.
- In the lockup the fork is 1.6 times the wordmark cap height.
- Minimum size: 24px tall for the mark, 140px wide for the full lockup.
- Clear space: at least one tine gap on every side, about one third of the mark
  width.
- On light backgrounds use ink. On ink backgrounds use the paper version.
- Never rotate it, outline it, add a shadow, or place it on a photo.

| File | Size | Use |
|---|---|---|
| `logo.svg` | 684x160 | header, docs, light background |
| `logo-paper.svg` | 684x160 | dark background |
| `logo-mark.svg` | 1024 square | app icon source, light background |
| `logo-mark-paper.svg` | 1024 square | dark background |
| `logo-1024.png` | 1024x1024 | directory icons, social avatar |
| `favicon.svg` | 1024 square | browser tab, follows dark mode |
| `favicon-32.png` | 32x32 | browser tab fallback |
| `favicon-180.png` | 180x180 | iOS home screen |
| `favicon-512.png` | 512x512 | PWA and directories |
| `og-image.png` | 1200x630 | link previews |
| `x-banner.png` | 1500x500 | X profile banner |

`og-image.svg` and `x-banner.svg` are the sources for the two rendered images.
`tokens.json` holds the colors and type stacks for code. `preview.png` is a
one-page contact sheet for review.

Still to do: `screenshot-demo.png` and `screenshot-docs.png`, captured after the
site is restyled to this brand.

## Rebuild

```bash
python3 brand/tools/trace.py   # drawing -> src/mark.svg
python3 brand/build.py         # SVG set and PNG exports
```

The build rewrites the SVG files and renders the PNGs with headless Chrome. It
needs Chrome at `/Applications/Google Chrome.app`. The trace step also needs
`numpy`, `Pillow`, and `potracer`.

To change the wordmark text, first regenerate the outlined paths:

```bash
python3 brand/tools/outline.py /path/to/Inter-4.1/extras/ttf
```

That writes `src/type.json`, which the build reads. Keep source design files
(`.ai`, `.psd`, `.fig`, `.sketch`) out of git; only exports are committed.
