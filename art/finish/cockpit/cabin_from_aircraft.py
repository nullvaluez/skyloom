"""Rings, windscreen and side windows of a closed cabin in seat axes (x right, y forward, z up; metres), taken from AIRCRAFT's shape files:
python cabin_from_aircraft.py skylark [folder of the shape files]    writes <id>_cabin.json"""
import importlib, json, math, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.dont_write_bytecode = True; ID = sys.argv[1]; sys.path.insert(0, sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '../aircraft')); np.seterr(all='ignore')
# eye: right of the middle, above the datum, aft of the nose tip; stations of the cabin; where the windscreen's azimuth is measured from
EX, EY, ES, s0, s1, HUB = dict(skylark=(-.26, .76, 3.02, 1.70, 4.90, 3.05))[ID]
m = importlib.import_module(ID); r4 = lambda v: round(float(v), 4)
seat = lambda x, y, s: [r4(x - EX), r4(ES - s), r4(y - EY)]


def ring(s):
    """the outline at a station, from the belly's middle over the right side to the crown"""
    q = np.asarray(m.BODY.ring(s)); q = q[q[:, 0] >= -1e-6]; return q[np.argsort(np.arctan2(q[:, 1] - float(m.mid(s)), q[:, 0]))]


def side_x(s, y):
    q = ring(s); return float(np.interp(y, q[:, 1], q[:, 0])) if q[:, 1].min() < y < q[:, 1].max() else 0.


def on_screen(az, y):
    """where the windscreen's skin stands at an azimuth and a height"""
    st = np.linspace(s0 - .1, 2.75, 400); a = np.array([math.degrees(math.atan2(side_x(s, y), HUB - s)) for s in st]); ok = np.array([side_x(s, y) > 0 for s in st]); i = int(np.argmin(np.where(ok, abs(a - az), 1e9))); return side_x(st[i], y), y, st[i]


rings = []
for s in np.linspace(s0, s1, 65):
    q = ring(s); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); u = np.linspace(0, d[-1], 49); rings.append([[r4(np.interp(v, d, q[:, i])) for i in (0, 1)] for v in u])
screens = []
for a0, a1, b0, b1, t0, t1 in m.PANES: screens.append([[r4(v) for v in on_screen(*p)] for p in ((a0, b0), (a1, b1), (a1, t1), (a0, t0))])      # foot inner, foot outer, head outer, head inner: x, y, station
json.dump(dict(eye=[EX, EY, ES - m.ZC], at=[EX, EY, ES], stations=[r4(s) for s in np.linspace(s0, s1, 65)], rings=rings, screens=screens, sides=[[[r4(side_x(s, min(y, float(m.top(s)) - .045))), r4(min(y, float(m.top(s)) - .045)), s] for s, y in w] for w in m.SIDE], top=[[r4(s), r4(m.top(s))] for s in np.linspace(.6, 2.4, 19)], half=[[r4(s), r4(m.half(s))] for s in np.linspace(.6, 2.4, 19)]), open(os.path.join(HERE, ID + '_cabin.json'), 'w'), separators=(',', ':'))
print(ID, 'half width at the eye', r4(m.half(ES)), 'roof above the eye', r4(float(m.top(ES)) - EY)); print('screen corners in seat axes', [seat(*p) for p in screens[0]]); print('sides', [[seat(x, y, s) for x, y, s in w] for w in json.load(open(os.path.join(HERE, ID + '_cabin.json')))['sides']])
