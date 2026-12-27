"""flown-outline.py <flown dir> <silhouettes.json> ids... : the airliners from above for the hangar's line of shapes, traced from their nets"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw

PX = 14      # a metre
def trace(mask):
    """the outer border of the largest thing in it, walked with the wall on the left hand"""
    y, x = np.argwhere(mask)[0]; start = (x, y); at, d, out = start, 0, []; go = ((1, 0), (0, 1), (-1, 0), (0, -1)); full = lambda p: 0 <= p[0] < mask.shape[1] and 0 <= p[1] < mask.shape[0] and mask[p[1], p[0]]
    while True:      # corners of the texels, clockwise
        out.append(at); cx, cy = at; right = {0: (cx, cy), 1: (cx - 1, cy), 2: (cx - 1, cy - 1), 3: (cx, cy - 1)}[d]; left = {0: (cx, cy - 1), 1: (cx, cy), 2: (cx - 1, cy), 3: (cx - 1, cy - 1)}[d]
        if full(left): d = (d - 1) % 4
        elif not full(right): d = (d + 1) % 4; 
        if full(left) or full(right): at = (cx + go[d][0], cy + go[d][1])
        else: at = (cx + go[d][0], cy + go[d][1])
        if at == start and len(out) > 4: return np.array(out, float)
        if len(out) > 40000: raise SystemExit('the border does not close')
def simple(p, e):
    """Douglas and Peucker"""
    keep = np.zeros(len(p), bool); keep[[0, -1]] = True; todo = [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        v = p[b] - p[a]; n = np.hypot(*v); q = p[a + 1:b] - p[a]; d = np.abs(q[:, 0] * v[1] - q[:, 1] * v[0]) / n if n > 1e-9 else np.hypot(q[:, 0], q[:, 1]); i = int(d.argmax())
        if d[i] > e: keep[a + 1 + i] = True; todo += [(a, a + 1 + i), (a + 1 + i, b)]
    return p[keep]

src, out = sys.argv[1:3]; all_ = json.load(open(out, encoding='utf8'))
for i in sys.argv[3:]:
    m = json.load(open(os.path.join(src, i, 'model.json'))); raw = open(os.path.join(src, i, 'raw.bin'), 'rb').read(); get = lambda e: np.frombuffer(raw, e[1], int(np.prod(e[2])), e[0]).reshape(e[2]); w, l = m['span'], m['length']
    im = Image.new('1', (int(w * PX) + 9, int(l * PX) + 9)); draw = ImageDraw.Draw(im); away = {k for k, p in enumerate(m['parts']) if p['name'].startswith(('gear', 'wheel'))}
    for name in ('skin', 'hard'):
        q = m['meshes'][name]; P = get(q['position'])[:, [0, 2]] * PX + [im.width / 2, im.height / 2]; F = get(q['index']).reshape(-1, 3); r = get(q['rig'])[:, 0]
        for t in F[~np.isin(r[F[:, 0]], list(away))]: draw.polygon([tuple(P[k]) for k in t], fill=1)
    a = np.asarray(im); a = a | a[:, ::-1]; p = simple(trace(a), .85); p = (p - [im.width / 2, im.height / 2]) / PX
    all_[i] = dict(w=round(w, 2), l=round(l, 2), d='M' + 'L'.join(f'{x:.2f} {y:.2f}' for x, y in p) + 'Z'); print(i, len(p), 'points')
json.dump(all_, open(out, 'w', encoding='utf8'), separators=(',', ':'))
