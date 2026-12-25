"""NATURE: puts the rendered cells (leaves.py) together and writes the leaf pack's spec.

  python atlas.py <work dir>       then: node scripts/finish/pack-textures.mjs <work dir>/leaves.json

colour  relative albedo, mean one half over the leaves; alpha = cover
data    normal x, normal y, leaf number (0 = wood), open sky inside the spray
cells.json  the outline of every spray (half width at five heights), so that a card wastes little on air
"""
import json, os, sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sprays import CELLS

work = sys.argv[1]
N, S = 4, 512
names = [c[0] for c in CELLS]


def read(name, kind):
    a = np.asarray(Image.open(os.path.join(work, 'leaves', f'{name}-{kind}.png'))).astype(np.float32)
    a /= 65535. if a.max() > 255 else 255.
    rgb = np.where(a[..., 3:] > 1e-3, a[..., :3] / np.maximum(a[..., 3:], 1e-3), 0)
    return rgb, a[..., 3]


def spread(rgb, w):
    """Push and pull: every empty texel takes the colour of what is near it, so mips do not fringe."""
    if rgb.shape[0] == 1:
        return rgb
    h = rgb.shape[0] // 2
    W = w.reshape(h, 2, h, 2).sum((1, 3))
    low = (rgb * w[..., None]).reshape(h, 2, h, 2, -1).sum((1, 3)) / np.maximum(W, 1e-6)[..., None]
    low = spread(low, np.minimum(1, W))
    up = low.repeat(2, 0).repeat(2, 1)
    k = np.minimum(1, w * 1.02)[..., None]
    return rgb * k + up * (1 - k)


colour, data, cells = np.zeros((N * S, N * S, 4), np.float32), np.zeros((N * S, N * S, 4), np.float32), {}
for i, n in enumerate(names):
    c, a = read(n, 'colour')
    nrm, _ = read(n, 'normal')
    num, _ = read(n, 'number')
    sky, _ = read(n, 'sky')
    leaf = a * (num[..., 0] > .06) if n not in ('barks', 'twigs', 'whips') else a
    mean = (c * leaf[..., None]).sum((0, 1)) / leaf.sum()
    if n != 'barks':
        c = c * .5 / (mean @ [.2126, .7152, .0722])
    s = sky.mean(-1)
    s = s / np.quantile(s[a > .8], .9)
    y, x = divmod(i, N)
    at = np.s_[y * S:(y + 1) * S, x * S:(x + 1) * S]
    colour[at][..., :3] = spread(np.clip(c, 0, 1), a)
    colour[at][..., 3] = a if n != 'barks' else 1
    data[at] = spread(np.clip(np.concatenate([nrm[..., :2], num[..., :1], s[..., None]], -1), 0, 1), a)
    if n == 'ground':
        continue
    rows = []
    for v in (.0, .25, .5, .75, 1.):
        lo, hi = max(0, int((1 - v - .15) * S)), min(S, int((1 - v + .15) * S))
        cols = np.where((a[lo:hi] > .3).any(0))[0]
        rows.append(float(np.abs((cols + .5) / S * 2 - 1).max()) if len(cols) else .05)
    full = np.where((a > .3).any(1))[0]
    cells[n] = {'cell': i, 'half': [round(min(1, r + .02), 3) for r in rows], 'top': round(1 - full.min() / S, 3), 'cover': round(float(a.mean()), 3)}
for name, a in (('colour', colour), ('data', data)):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(os.path.join(work, f'leaves-{name}.png'))
json.dump(cells, open(os.path.join(work, 'cells.json'), 'w'))
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')).replace('\\', '/')
json.dump({'root': root, 'out': 'public/finish/nature/leaves', 'maps': {
    'colour': {'kind': 'color', 'size': N * S, 'quality': 78, 'alpha': True, 'array': False, 'wrap': 'clamp', 'aniso': 4},
    'data': {'kind': 'data', 'size': N * S // 2, 'quality': 82, 'array': False, 'wrap': 'clamp', 'aniso': 4},
}, 'layers': [{'name': 'leaves', 'colour': 'leaves-colour.png', 'data': 'leaves-data.png'}]}, open(os.path.join(work, 'leaves.json'), 'w'))
print({k: (v['cover'], v['half']) for k, v in cells.items()})
