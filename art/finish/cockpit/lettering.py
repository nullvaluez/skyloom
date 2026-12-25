"""Printed lettering for decals and data plates: Barlow Condensed 700 (public/licenses) as signed distances, 48 cells of 64 px.
python lettering.py    writes work/print.field and work/print.json for pack.mjs"""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); WORK = os.path.join(HERE, 'work'); os.makedirs(WORK, exist_ok=True)
CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,-/:%()+&!°'; CELL, X0, Y0, SPAN, REACH, K = 64, -2.3, -1.8, 9.6, 1.2, 10      # units: capitals are 6 high, as in font.js
font = ImageFont.truetype(os.path.join(HERE, '../../../public/fonts/barlow-condensed-latin-700-normal.woff2'), 1000); x0, y0, x1, y1 = font.getbbox('H'); cap = y1 - y0
font = ImageFont.truetype(font.path, round(1000 * 6 / SPAN * CELL * K / cap)); x0, y0, x1, y1 = font.getbbox('H'); base = y1; px = CELL * K / SPAN; field = np.zeros((6 * CELL, 8 * CELL), np.uint8); adv = {}
for g, c in enumerate(CHARS):
    im = Image.new('L', (CELL * K, CELL * K)); ImageDraw.Draw(im).text((-X0 * px, CELL * K + Y0 * px - base), c, font=font, fill=255); a = np.asarray(im)[::-1] > 127; adv[c] = round(font.getlength(c) / px, 3)      # rows run upward
    e = np.argwhere((a[1:, 1:] != a[:-1, 1:]) | (a[1:, 1:] != a[1:, :-1])) + .5; q = (np.arange(CELL) + .5) * K; yy, xx = np.meshgrid(q, q, indexing='ij'); d = np.full((CELL, CELL), 9e9)
    for part in np.array_split(e, max(1, len(e) // 400)): d = np.minimum(d, np.sqrt((yy[..., None] - part[:, 0]) ** 2 + (xx[..., None] - part[:, 1]) ** 2).min(-1))
    inside = a[q.astype(int)[:, None], q.astype(int)[None]]; s = np.where(inside, d, -d) / px; r, col = divmod(g, 8); field[r * CELL:(r + 1) * CELL, col * CELL:(col + 1) * CELL] = np.uint8(np.clip(.5 + s / (2 * REACH), 0, 1) * 255 + .5)
field.tofile(os.path.join(WORK, 'print.field')); json.dump(dict(chars=CHARS, advance=adv), open(os.path.join(WORK, 'print.json'), 'w')); print('print font', field.shape, 'M', adv['M'], 'I', adv['I'])
