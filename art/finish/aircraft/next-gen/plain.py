"""plain.png of SHRIKE and BANE: python plain.py shrike|bane

The colour map a drawn paint lies on (painter.py, PLAIN=1), from the studio's own drawing (design-2060/studio/livery.py): the same joints, doors, studs, vents, seals and
noise, without its camouflage, its dark edges and its lines of colour; letters, emblems and arrows go into the alpha alone, and the game gives them a colour.
"""
import ctypes, os, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[4]; study = Path(os.environ.get('SKYLOOM_STUDY', root / '.graphics-review/design-2060')); sys.path.insert(0, str(study / 'studio'))
import livery as v

slug = sys.argv[1]; bane = slug == 'bane'; v.HERE = study / 'plain'; v.HERE.mkdir(exist_ok=True); base, start, line, poly, save = {}, v.start, v.line, v.poly, v.save
SIGNS = (v.amber, v.pale, v.white)

def blurred(a, s):
    reach = range(-3 * s, 3 * s + 1); k = np.exp(-.5 * (np.array(reach) / s) ** 2); k = (k / k.sum()).astype(np.float32)
    for axis in (0, 1): a = sum(w * np.roll(a, i, axis) for i, w in zip(reach, k))
    return a

def begins(name, w, l, scale, col, rough, metal):
    start(name, w, l, scale, col, rough, metal); base[name] = col; v.marks = Image.new('L', (v.W, v.H)); v.M = ImageDraw.Draw(v.marks); paste = v.coat.paste
    v.coat.paste = lambda what, box=None, mask=None: None if isinstance(what, str) else paste(what, box, mask)      # a patch of camouflage is a colour through a mask

def shape(points, col, mat=None): poly(points, None if isinstance(col, str) else col, mat)

def stroke(points, w, col, mat=None):
    if col in SIGNS and not mat: v.M.line(v.pts(points), 255, max(1, round(v.ppm * w)), 'curve')
    else: line(points, w, col if not isinstance(col, str) or mat or col == v.ink else None, mat)

def letters(x, s, label, size, col, angle=0, stretch=1):
    f = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', max(8, round(size * v.ppm * 1.39))); b = f.getbbox(label); m = Image.new('L', (b[2] - b[0] + 6, b[3] - b[1] + 6)); ImageDraw.Draw(m).text((3 - b[0], 3 - b[1]), label, font=f, fill=255)
    if stretch != 1: m = m.resize((int(m.width * stretch), m.height), Image.Resampling.LANCZOS)
    if angle: m = m.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
    a, b = v.xy(x, s); v.marks.paste(255, (a - m.width // 2, b - m.height // 2), m)

def emblem(x, s, size, col):
    for g in (-1, 1):
        for p in [[(0, -.46), (.51, .15), (.18, .02), (0, -.22)], [(.055, -.055), (.36, .288), (.117, .185), (0, .45)]]: v.M.polygon(v.pts([(x + g * a * size, s + b * size) for a, b in p]), 255)

def ends(): v.marks.save(v.HERE / (v.name + '-marks.png'), compress_level=1); save()

v.start, v.poly, v.line, v.stencil, v.mark, v.save = begins, shape, stroke, letters, emblem, ends
if bane: v.bane()
else: v.shrike(); v.intake()
v.ventral(slug)

# ---- the sheets into one map, where maps.py has them ----
tiles = {'top': (0, 0, 4096, 2192), 'belly': (0, 2192, 3620, 1904)} if bane else {'top': (0, 0, 2824, 4096), 'belly': (2824, 0, 1272, 1730), 'fin': (2824, 1744, 1272, 702), 'inlet': (2824, 2458, 1272, 418)}
sheets = {'top': slug, 'belly': slug + '-lower', 'fin': 'fin', 'inlet': 'inlet'}; out = Image.new('RGBA', (4096, 4096), (186, 186, 186, 0)); lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
for key, (x, y, w, h) in tiles.items():
    load = lambda s, mode: np.asarray(Image.open(v.HERE / f'{sheets[key]}-{s}.png').convert(mode).resize((w, h), Image.Resampling.LANCZOS), np.float32) / 255
    ground = lin(np.array([int(base[sheets[key]][i:i + 2], 16) for i in (1, 3, 5)]) / 255); d = np.clip(lin(load('coat', 'RGB')) / ground * .5, 0, 1); d = np.where(d <= .0031308, d * 12.92, 1.055 * np.maximum(d, 1e-6) ** (1 / 2.4) - .055)
    soft = blurred(d, 4); d = d - soft + .729 + .15 * (soft.mean(2, keepdims=True) - .729)      # the joints stay, the clouds and tints of the old coat go: they read as patches under one even colour
    out.paste(Image.fromarray((np.dstack([d, load('marks', 'L')]) * 255 + .5).clip(0, 255).astype('uint8')), (x, y))
(study / 'game' / slug).mkdir(parents=True, exist_ok=True); out.save(study / 'game' / slug / 'plain.png', compress_level=1); print(slug, 'plain', flush=True)
