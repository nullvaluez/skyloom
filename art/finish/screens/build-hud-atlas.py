"""The flight HUD's glyph atlas: one distance field for Skyloom Runway (numbers) and Barlow Condensed (words).
  python art/finish/screens/build-runway-font.py public/finish/screens/SkyloomRunway.ttf
  python art/finish/screens/build-runway-font.py public/finish/screens/SkyloomRunway-Bold.ttf 122
  python art/finish/screens/build-hud-atlas.py
Writes hud-sdf.png (red = distance, 0.5 on the outline, `spread` px to either end) and hud-sdf.json.
Needs Pillow and numpy; fonts are the two already shipped (Barlow Condensed is OFL, Runway is ours)."""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
OUT = os.path.join(ROOT, 'public', 'finish', 'screens')
FONTS = os.path.join(ROOT, 'public', 'fonts')
OVER, SIZE = 8, 1024
WORDS = ''.join(map(chr, range(32, 127))) + '¡¿°·–—…‘’“”ʻʼßÆØÞæøþðıŁłŒœ' + ''.join(
    chr(c) for c in range(0xC0, 0x17F) if chr(c).isalpha())
SETS = [
    ('run', 96, 14, '0123456789NESWLCR.,:/-−+° ', [os.path.join(OUT, 'SkyloomRunway.ttf')]),
    ('num', 46, 8, '0123456789NESW.,:-−° ', [os.path.join(OUT, 'SkyloomRunway-Bold.ttf')]),
    ('ui', 46, 8, WORDS, [os.path.join(FONTS, f'barlow-condensed-{f}-700-normal.woff2') for f in ('latin', 'latin-ext')]),
]


def field(font, ch, spread):
    """Signed distance at the final resolution, from the outline drawn OVER times larger."""
    x0, y0, x1, y1 = font.getbbox(ch, anchor='ls')
    if x1 <= x0 or y1 <= y0:
        return None
    pad = spread * OVER
    x0, y0 = (np.floor(np.array([x0, y0]) / OVER) * OVER).astype(int) - pad
    w, h = (int(np.ceil((x1 + pad - x0) / OVER)), int(np.ceil((y1 + pad - y0) / OVER)))
    im = Image.new('L', (w * OVER, h * OVER), 0)
    ImageDraw.Draw(im).text((-x0, -y0), ch, font=font, fill=255, anchor='ls')
    ink = np.asarray(im) > 127
    edge = np.zeros_like(ink)
    edge[:, 1:] |= ink[:, 1:] != ink[:, :-1]
    edge[1:, :] |= ink[1:, :] != ink[:-1, :]
    ey, ex = np.nonzero(edge)
    cx = (np.arange(w) + .5) * OVER
    cy = (np.arange(h) + .5) * OVER
    out = np.empty((h, w))
    for j, y in enumerate(cy):
        dy = (ey - y) ** 2
        for i in range(0, w, 16):
            out[j, i:i + 16] = np.sqrt(((ex[None, :] - cx[i:i + 16, None]) ** 2 + dy[None, :]).min(1))
    inside = ink[(cy.astype(int))[:, None], cx.astype(int)[None, :]]
    d = np.where(inside, out, -out) / pad
    return np.clip(d * .5 + .5, 0, 1), x0 / OVER, y0 / OVER


sheet = np.zeros((SIZE, SIZE), np.uint8)
meta = {'size': SIZE, 'fonts': {}}
jobs = []
for name, em, spread, chars, files in SETS:
    fonts = [ImageFont.truetype(f, em * OVER) for f in files]
    missing = [f.getmask('\uffff').getbbox() for f in fonts]
    glyphs = meta['fonts'][name] = {'spread': spread, 'glyphs': {}}
    for ch in dict.fromkeys(chars):
        for f, gone in zip(fonts, missing):
            box = f.getmask(ch).getbbox()
            if ch == ' ' or (box and box != gone):
                got = field(f, ch, spread)
                glyphs['glyphs'][ch] = [round(f.getlength(ch) / OVER / em, 4)]
                if got:
                    jobs.append((got[0], glyphs['glyphs'][ch], got[1], got[2], em))
                break
jobs.sort(key=lambda j: -j[0].shape[0])
x = y = row = 0
for d, g, ox, oy, em in jobs:
    h, w = d.shape
    if x + w > SIZE:
        x, y, row = 0, y + row, 0
    if y + h > SIZE:
        raise SystemExit('atlas full')
    sheet[y:y + h, x:x + w] = np.round(d * 255)
    # advance, then in ems: left, top (up positive), width, height; then the cell in texels
    g += [round(ox / em, 4), round(-oy / em, 4), round(w / em, 4), round(h / em, 4), x, y, w, h]
    x += w
    row = max(row, h)
Image.fromarray(sheet).save(os.path.join(OUT, 'hud-sdf.png'), optimize=True)
json.dump(meta, open(os.path.join(OUT, 'hud-sdf.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(jobs), 'glyphs, rows to', y + row, {k: len(v['glyphs']) for k, v in meta['fonts'].items()})
