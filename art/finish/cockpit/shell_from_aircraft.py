"""Sill, nose, aft deck, canopy arch and glass of an aircraft in seat axes (x right, y forward, z up), taken from
AIRCRAFT's shape files so inside and outside agree: python shell_from_aircraft.py vector|f35|mustang|talon|dart|whisper [folder of the shape files]    writes <id>_shell.json"""
import importlib, json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.dont_write_bytecode = True; ID = sys.argv[1]; sys.path.insert(0, sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '../aircraft'))
# eye: metres above the datum and aft of the nose tip; nose: stations from the tip to the glass; aft: how far the deck behind the seat is kept
EY, ES, nose_to, aft_to = dict(vector=(.575, 5.47, 3.62, 9.2), f35=(.700, 3.75, 2.24, 7.4), mustang=(.740, 4.02, 3.02, 7.0), talon=(.585, 4.50, 2.70, 8.4), dart=(.840, 3.16, 2.08, 7.0), whisper=(.265, 1.60, .46, 3.0))[ID]
m = importlib.import_module(ID)
if ID in ('dart', 'whisper'): GLASS0, GLASS1, glass_end, glass_w, mid = *dict(dart=(2.10, 4.36), whisper=(.48, 2.10))[ID], m.glass_end, m.glass_w, m.ZC; edge_x = lambda s: float(m.half(s)) * .93; deck_top = lambda x, s: m.BODY.y_top(x, s)
elif ID == 'mustang':                                      # a round body with a bubble on it: heights come from its rings
    GLASS0, GLASS1, glass_end, glass_w = 3.05, 5.16, m.glass_end, m.glass_w; mid = m.ZC; edge_x = lambda s: float(m.half(s)) * .93
    deck_top = lambda x, s: m.BODY.y_top(x, s)
else: GLASS0, GLASS1, deck_top, edge_x, glass_end, glass_w = (getattr(m, k) for k in ('GLASS0', 'GLASS1', 'deck_top', 'edge_x', 'glass_end', 'glass_w')); mid = m.L / 2
r = lambda v: round(float(v), 4)
bare = lambda x, s, hump: deck_top(x, s, hump) if ID == 'vector' else deck_top(x, s)
foot = (lambda s: float(m.sill(s))) if ID in ('mustang', 'dart', 'whisper') else (lambda s: deck_top(glass_w(s), s))
sill = [[r(ES - s), r(glass_w(s)), r(foot(s) - EY)] for s in np.linspace(GLASS1, GLASS0, 48)]
t = np.sin(np.linspace(-1, 1, 25) * np.pi / 2)
nose = [[[r(edge_x(s) * k), r(ES - s), r(bare(edge_x(s) * k, s, bool(s > 3.3)) - EY)] for k in t] for s in (np.linspace(1.1, nose_to, 14) if ID == 'mustang' else np.linspace(.03, nose_to, 14) if ID == 'whisper' else [.03, .12, .3, .6, *np.linspace(1.0, nose_to, 16)])]
aft = [[[r(x), r(ES - s), r(deck_top(x, s) - EY)] for x in np.linspace(-.9, .9, 25)] for s in np.linspace(GLASS1 + .03, aft_to, 8)]
se = GLASS1
for _ in range(30): se = float(glass_end(glass_w(se)))
arch = [[r(x), r(ES - glass_end(x)), r(deck_top(x, glass_end(x)) - EY)] for x in np.linspace(-1, 1, 41) * float(glass_w(se))]
# the glass: rows from the front point to the aft edge, columns even along the arc
glass = []
for k in np.linspace(0, 1, 57):
    row = []
    for q in np.linspace(-1, 1, 33):
        s = GLASS0 + .012
        for _ in range(12): x = q * float(glass_w(s)); s = GLASS0 + .012 + (float(glass_end(x)) - GLASS0 - .012) * k
        row.append([x, ES - s, float(deck_top(x, s)) - EY])
    row = np.array(row); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(row, axis=0), axis=1))]); u = np.linspace(0, d[-1], 33); glass.append([[r(np.interp(v, d, row[:, i])) for i in range(3)] for v in u])
json.dump(dict(eye=[0, EY, ES - mid], sill=sill, nose=nose, aft=aft, arch=arch, glass=glass), open(os.path.join(HERE, ID + '_shell.json'), 'w'), separators=(',', ':'))
print(ID, 'sill at the eye', [round(float(np.interp(0, [p[0] for p in sill], [p[i] for p in sill])), 3) for i in (1, 2)], 'crown', max(p[2] for row in glass for p in row))
