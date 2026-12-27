"""A drawing of a street pack, to see with one's own eyes what the data says: roof faces by the way they look, fronts, entrances, trees, streets.
  python plan.py <street.json> <out.png> [picture width]      Needs pillow, numpy."""
import colorsys, json, math, sys
import numpy as np
from PIL import Image, ImageDraw

pack = json.load(open(sys.argv[1])); W = int(sys.argv[3]) if len(sys.argv) > 3 else 1200; half = pack['made']['half']; Q = 2; S = W*Q/(2*half)
px = lambda p: ((p[0]+half)*S, (half-p[1])*S); im = Image.new('RGB', (W*Q, W*Q), (233, 233, 226)); d = ImageDraw.Draw(im, 'RGBA')
for r in pack['roads']:
    w = {'residential': 7, 'tertiary': 8, 'secondary': 9, 'service': 4, 'pedestrian': 5, 'footway': 1.6}.get(r['kind'], 4); d.line([px(p) for p in r['line']], fill=(200, 200, 198), width=max(1, int(w*S)), joint='curve')
for h in pack['houses']:
    d.polygon([px(p) for p in h['ring']], fill=(150, 150, 150)); c = np.mean(h['ring'], 0)
    for f in sorted(h.get('faces', []), key=lambda f: -f['share']):
        r, g, b = colorsys.hsv_to_rgb(f['faces']/360, min(.65, f['pitch']/45*.65), .9); m = np.mean(h['ring'], 0); d.polygon([px((p[0], p[1])) for p in f['hull']], fill=(int(r*255), int(g*255), int(b*255), 200))
    d.line([px(p) for p in h['ring']+h['ring'][:1]], fill=(40, 40, 40), width=2*Q)
    if 'front' in h: i = h['front']['wall']; n = len(h['ring']); a, b = h['ring'][i], h['ring'][(i+1) % n]; d.line([px(a), px(b)], fill=(20, 20, 220), width=5*Q)
    for q in h.get('numbers', []): x, y = px(q['at']); d.ellipse([x-4*Q, y-4*Q, x+4*Q, y+4*Q], fill=(220, 20, 20))
for t in pack['trees']: x, y = px(t['at']); r = min(6, max(.8, t['r']))*S; d.ellipse([x-r, y-r, x+r, y+r], fill=(60, 130, 50, 60), outline=(40, 100, 40, 200))
im.resize((W, W), Image.LANCZOS).save(sys.argv[2])
