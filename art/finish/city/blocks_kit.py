"""
More facade families for facade_kit.py: what whole parts of the world are built of and its first 24 lack.

  raw_brick   hollow clay brick between a concrete frame, never plastered: Cairo, Medellin, Rio, Lima, Kathmandu
  panel       prefabricated panels with tarred joints, every loggia glazed by its owner: from Berlin to Vladivostok
  flat_cn     tiled flats with cages before the windows, closed balconies, condensers: every Chinese city
  eixample    tall windows, each with an iron balcony and a slatted blind, glazed tribunes: Barcelona

blender --background --factory-startup --python blocks_kit.py -- <out dir> <family,...> [size]
"""
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import facade_kit as kit
from facade_kit import srgb, wall_with_openings, sign_board, dentils

def glazing(B, a, b, z0, z1, y=.2, bars=2, sill=False, mat='frame', fw=.055, transom=None):
    """A pane in a frame: `bars` uprights inside it, a crossbar at the share `transom`."""
    B.box('glass', a+fw, b-fw, y+.03, y+.035, z0+fw, z1-fw)
    for x in (a, b-fw): B.box(mat, x, x+fw, y, y+.06, z0, z1)
    for z in (z0, z1-fw): B.box(mat, a, b, y, y+.06, z, z+fw)
    for i in range(1, bars): x = a+(b-a)*i/bars; B.box(mat, x-fw/2, x+fw/2, y, y+.06, z0, z1)
    if transom: z = z0+(z1-z0)*transom; B.box(mat, a, b, y, y+.06, z-fw/2, z+fw/2)
    if sill: B.box('trim', a-.08, b+.08, -.07, .04, z0-.09, z0)
def rail(B, a, b, y, z, high=.95, mat='iron', pitch=.13):
    B.box(mat, a, b, y-.02, y+.02, z+high-.05, z+high); B.box(mat, a, b, y-.015, y+.015, z+.05, z+.09)
    n = max(2, round((b-a)/pitch))
    for i in range(n+1): x = a+(b-a)*i/n; B.box(mat, x-.011, x+.011, y-.012, y+.012, z+.05, z+high)

def raw_brick(M):
    w, h = 3.4, 2.9; D = random.Random(5)
    M.make('brick', albedo=(.50,.50,.50), tint=1., rough=.95, brick=(.32, .20, .013, .20), noise=.14, stain=.20)
    M.make('frame0', albedo=srgb('#9b958a'), rough=.95, noise=.16, stain=.28); M.make('trim', albedo=srgb('#8e887d'), rough=.95, stain=.25); M.make('render', albedo=(.62,.60,.57), tint=.55, rough=.95, noise=.12, stain=.30)
    M.make('frame', albedo=srgb('#a5a7a4'), rough=.5); M.make('glass', albedo=(.02,.022,.024), rough=.10, glass=1.); M.make('dark', albedo=srgb('#17130f'), rough=.95); M.make('iron', albedo=srgb('#4a433c'), rough=.7)
    M.make('shut', albedo=srgb('#6e7679'), rough=.55, noise=.10, stain=.25); M.make('shut2', albedo=srgb('#4f6f7e'), rough=.55, noise=.10, stain=.25); M.make('wood', albedo=srgb('#6b4a33'), rough=.8, stain=.2)
    for n, c in (('c0', '#cfcabf'), ('c1', '#8f5148'), ('c2', '#5d7187'), ('c3', '#b9a37a')): M.make(n, albedo=srgb(c), rough=.95)
    def frame(B, X, Z):
        B.box('frame0', X-.17, X+.17, -.02, .3, Z, Z+h); B.box('frame0', X, X+w, -.035, .3, Z-.02, Z+.22)
    def typical(B, X, Z, c, r):
        k = (c*3+r*5+1) % 8; frame(B, X, Z)
        if k in (0, 3, 6):                                                        # a window under an iron grille, one in three never glazed
            a, b, z0, z1 = X+.95, X+2.35, Z+1.02, Z+2.2; wall_with_openings(B, 'brick', X, X+w, Z, Z+h, [(a, b, z0, z1)], .3, .015)
            B.box('dark', a, b, .28, .3, z0, z1); k != 6 and glazing(B, a, b, z0, z1, .16, 2); B.box('trim', a-.12, b+.12, -.04, .04, z1, z1+.16); B.box('trim', a-.08, b+.08, -.09, .04, z0-.08, z0)
            if k == 0: [B.box('iron', a+i*(b-a)/8-.011, a+i*(b-a)/8+.011, -.03, -.01, z0, z1) for i in range(9)]; B.box('iron', a, b, -.03, -.01, z0+.55, z0+.58)
        elif k in (1, 4, 7):                                                      # a balcony on a bare slab, washing over the rail
            a, b, z1 = X+.75, X+1.75, Z+2.25; wall_with_openings(B, 'brick', X, X+w, Z, Z+h, [(a, b, Z+.22, z1), (X+2.15, X+2.85, Z+1.1, z1)], .3, .015); B.box('dark', a, X+2.85, .28, .3, Z+.22, z1)
            glazing(B, X+2.15, X+2.85, Z+1.1, z1, .16, 1); B.box('wood' if k == 1 else 'frame', a+.04, a+.5, .16, .2, Z+.22, z1-.04)
            B.box('frame0', X+.30, X+3.05, -.95, .02, Z+.06, Z+.22)
            if k == 4: B.box('brick', X+.30, X+3.05, -.95, -.80, Z+.22, Z+1.12); B.box('frame0', X+.28, X+3.07, -.98, -.78, Z+1.12, Z+1.2)
            else: rail(B, X+.32, X+3.03, -.92, Z+.18, 1.0)
            if (c*3+r*2) % 5 < 2: [B.box(f'c{(i*3+r+c) % 4}', X+.45+i*.5, X+.45+i*.5+.36, -1.0, -.97, Z+1.2-.45-.2*((i+r) % 2), Z+1.2) for i in range(5) if (i*2+c+r) % 5 > 1]
        else:                                                                     # plastered by the one who lives there, or a hole for a machine
            a, b, z0, z1 = X+.6, X+1.5, Z+1.1, Z+2.15; q = [(a, b, z0, z1), (X+2.0, X+2.9, z0, z1)]; wall_with_openings(B, 'render' if k == 5 else 'brick', X+.17, X+w-.17, Z+.22, Z+h, q, .3, .01 if k == 5 else .015); B.box('dark', a, X+2.9, .28, .3, z0, z1)
            for o in q: glazing(B, o[0], o[1], o[2], o[3], .15, 2); B.box('trim', o[0]-.06, o[1]+.06, -.07, .04, z0-.08, z0)
    def belt(B, X, Z, c, r): typical(B, X, Z, (c+1) % 4, r+1)
    def ground(B, X, Z, c, r):
        frame(B, X, Z); B.box('frame0', X, X+w, -.05, .3, Z+2.35, Z+h); a, b = X+.25, X+w-.25; m = ('shut', 'dark', 'shut2', 'shut')[c]; B.box(m, a, b, .10 if m != 'dark' else .55, .6, Z, Z+2.35)
        if m == 'dark': [B.box(f'c{(i*2+1) % 4}', a+.15+i*.5, a+.5+i*.5, .2, .5, Z, Z+.5+.3*(i % 3)) for i in range(5)]; B.poly('shut2', [(a, Z+2.2), (b, Z+2.2), (b, Z+2.27), (a, Z+2.27)], -1.1, .1)
        else: [B.box('dark', a, b, .085, .10, Z+z*.16, Z+z*.16+.018) for z in range(1, 15)]
    def top(B, X, Z, c, r): typical(B, X, Z, c+2, r); B.box('brick', X, X+w, -.01, .3, Z+2.45, Z+h); B.box('frame0', X, X+w, -.05, .3, Z+2.36, Z+2.5)
    def blank(B, X, Z, c, r): frame(B, X, Z); B.box('brick', X, X+w, .012, .3, Z, Z+h); (c == 2) and (B.box('dark', X+1.3, X+1.85, .005, .02, Z+1.5, Z+2.05), B.box('trim', X+1.25, X+1.9, -.03, .02, Z+1.44, Z+1.5))
    return dict(name='raw_brick', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, typical, top, blank], recess=.14, back='brick')

def panel(M):
    w, h = 3.2, 2.7
    M.make('panel', albedo=(.50,.50,.50), tint=1., rough=.93, noise=.07, stain=.13); M.make('panel2', albedo=(.40,.40,.40), tint=1., rough=.93, noise=.08, stain=.18); M.make('joint', albedo=srgb('#4a4742'), rough=.95, stain=.2); M.make('trim', albedo=(.44,.44,.43), tint=.6, rough=.9, stain=.15)
    M.make('frame', albedo=srgb('#dfdfda'), rough=.45); M.make('wood', albedo=srgb('#7b5636'), rough=.8, stain=.15); M.make('blue', albedo=srgb('#7d929f'), rough=.7, stain=.25); M.make('ochre', albedo=srgb('#ab9673'), rough=.8, stain=.2); M.make('grn', albedo=srgb('#6f8a72'), rough=.8, stain=.2)
    M.make('glass', albedo=(.02,.022,.024), rough=.07, glass=1.); M.make('dark', albedo=srgb('#1b1c1c'), rough=.9); M.make('iron', albedo=srgb('#55595a'), rough=.6); M.make('unit', albedo=srgb('#d9d9d2'), rough=.5)
    def joints(B, X, Z): B.box('joint', X-.045, X+.045, -.012, .02, Z, Z+h); B.box('joint', X, X+w, -.012, .02, Z-.035, Z+.035)
    def pane(B, X, Z, c, r):                                                      # three lights, one with a small sash to air the room
        a, b, z0, z1 = X+.75, X+2.45, Z+.82, Z+2.28; wall_with_openings(B, 'panel', X, X+w, Z, Z+h, [(a, b, z0, z1)]); m = 'wood' if (c*5+r*3) % 4 == 0 else 'frame'; glazing(B, a, b, z0, z1, .17, 1, True, m, .06)
        B.box(m, a+1.08, a+1.15, .16, .23, z0, z1); B.box(m, a+1.12, b, .16, .23, z0+1.0, z0+1.06); (c+r*2) % 7 == 3 and B.box('unit', a+.1, a+.85, -.34, .0, z0-.72, z0-.2)
    def loggia(B, X, Z, c, r):                                                    # the owner decides: open, white plastic, old wood, half boarded
        k = ((1, 4, 0, 2), (4, 5, 1, 3))[c-1][r]; B.box('panel2', X, X+.16, -.02, .9, Z, Z+h); B.box('panel2', X+w-.16, X+w, -.02, .9, Z, Z+h); B.box('trim', X, X+w, -.08, .9, Z-.02, Z+.16); front = ('panel2', 'blue', 'panel2', 'ochre', 'panel', 'panel2')[k]
        B.box(front, X+.1, X+w-.1, -.10, -.03, Z+.16, Z+1.12); B.box('dark', X+.16, X+w-.16, .82, .9, Z+.16, Z+h)
        if k in (0, 3): glazing(B, X+.7, X+1.5, Z+.2, Z+2.3, .74, 1, False, 'frame'); glazing(B, X+1.7, X+2.6, Z+.95, Z+2.3, .74, 1, False, 'frame'); B.box('iron', X+.1, X+w-.1, -.07, -.04, Z+1.16, Z+1.2)
        else: glazing(B, X+.12, X+w-.12, Z+1.12, Z+2.58, -.07, (4, 5, 3, 4, 6, 4)[k], False, ('frame', 'frame', 'wood', 'frame', 'frame', 'wood')[k], .05, .72 if k in (2, 5) else None)
    def typical(B, X, Z, c, r): (loggia if c in (1, 2) else pane)(B, X, Z, c, r); joints(B, X, Z)
    def belt(B, X, Z, c, r): typical(B, X, Z, c, r+2)
    def ground(B, X, Z, c, r):
        if c == 0: wall_with_openings(B, 'panel2', X, X+w, Z, Z+h, [(X+.9, X+2.3, Z, Z+2.1)]); B.box('dark', X+.9, X+2.3, .3, .34, Z, Z+2.1); B.box('iron', X+1.0, X+1.7, .22, .28, Z, Z+2.0); B.box('trim', X+.5, X+2.7, -1.3, .05, Z+2.2, Z+2.36); [B.box('iron', x, x+.06, -1.25, -1.19, Z, Z+2.2) for x in (X+.6, X+2.54)]
        else: a, b, z0, z1 = X+.75, X+2.45, Z+.95, Z+2.28; wall_with_openings(B, 'panel2', X, X+w, Z, Z+h, [(a, b, z0, z1)]); glazing(B, a, b, z0, z1, .17, 2, True); c != 3 and [B.box('iron', a+i*(b-a)/9-.012, a+i*(b-a)/9+.012, -.06, -.03, z0, z1) for i in range(10)]
        B.box('joint', X, X+w, -.03, .02, Z+.0, Z+.45); joints(B, X, Z)
    def top(B, X, Z, c, r): typical(B, X, Z, c, r+1); B.box('panel2', X, X+w, -.12, .3, Z+2.5, Z+h); B.box('joint', X, X+w, -.13, -.11, Z+2.48, Z+2.51)
    def blank(B, X, Z, c, r): B.box('panel', X, X+w, 0, .3, Z, Z+h); joints(B, X, Z)
    return dict(name='panel', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, typical, top, blank], recess=.17, back='panel2')

def flat_cn(M):
    w, h = 3.3, 2.9
    M.make('tile', albedo=(.52,.52,.52), tint=1., rough=.55, brick=(.20, .06, .006, .07), noise=.06, stain=.20); M.make('tile2', albedo=(.40,.40,.40), tint=.9, rough=.6, noise=.06, stain=.2); M.make('trim', albedo=(.60,.59,.57), tint=.25, rough=.8, stain=.22)
    M.make('frame', albedo=srgb('#c3c8c9'), rough=.4); M.make('green', albedo=srgb('#4f6b62'), rough=.5); M.make('glass', albedo=(.018,.026,.028), rough=.06, glass=1.); M.make('steel', albedo=srgb('#aab0b2'), rough=.35); M.make('dark', albedo=srgb('#1c1f20'), rough=.85); M.make('unit', albedo=srgb('#dcdcd4'), rough=.5, stain=.12); M.make('pipe', albedo=srgb('#c9c7bd'), rough=.6, stain=.25); M.make('shop', albedo=srgb('#8d9294'), rough=.5)
    for n, c in (('sg_red', '#b3271f'), ('sg_yel', '#d8a92e'), ('sg_blu', '#2452a0'), ('sg_grn', '#2f7a4d'), ('sg_whi', '#e8e6de'), ('sg_blk', '#1d1d1d')): M.make(n, albedo=srgb(c), rough=.6)
    def cage(B, a, b, z0, z1, out=.48):
        for x in range(9): u = a+(b-a)*x/8; B.box('steel', u-.010, u+.010, -out-.01, -out+.01, z0, z1)
        for z in (z0, z0+(z1-z0)*.33, z0+(z1-z0)*.66, z1): B.box('steel', a, b, -out-.012, -out+.012, z-.012, z+.012)
        for u in (a, b): [B.box('steel', u-.01, u+.01, -out, 0, z-.012, z+.012) for z in (z0, z1)]
        B.box('steel', a, b, -out, 0, z0-.02, z0)
    def pane(B, X, Z, c, r):
        a, b, z0, z1 = X+.8, X+2.5, Z+.85, Z+2.3; wall_with_openings(B, 'tile', X, X+w, Z, Z+h, [(a, b, z0, z1)]); glazing(B, a, b, z0, z1, .12, 2, True, 'green' if (c+r) % 3 == 0 else 'frame'); (c*3+r*5) % 4 < 2 and cage(B, a-.05, b+.05, z0-.12, z1+.02)
        (c*5+r*3) % 3 and B.box('unit', X+.02, X+.72, -.40, -.05, Z+.30, Z+.82); B.box('pipe', X+2.98, X+3.09, -.14, -.03, Z, Z+h)
    def balcony(B, X, Z, c, r):                                                   # closed with panes long ago; a few still open
        B.box('trim', X+.02, X+w-.02, -1.05, .1, Z-.04, Z+.14); B.box('tile2', X+.02, X+w-.02, -1.05, -.93, Z+.14, Z+1.05); B.box('dark', X+.1, X+w-.1, .5, .55, Z+.14, Z+h); B.box('tile', X-.02, X+.10, -.2, .5, Z, Z+h); B.box('tile', X+w-.10, X+w+.02, -.2, .5, Z, Z+h)
        if (c*3+r*7) % 5: glazing(B, X+.05, X+w-.05, Z+1.05, Z+2.76, -1.03, 4, False, 'green' if (c+r*2) % 4 == 1 else 'frame', .05, .7)
        else: glazing(B, X+.6, X+2.7, Z+.2, Z+2.4, .4, 3); [B.box('sg_whi' if i % 2 else 'sg_blu', X+.5+i*.55, X+.9+i*.55, -.5, -.47, Z+1.6, Z+2.4) for i in range(4)]
    def typical(B, X, Z, c, r): (balcony if c in (1, 2) else pane)(B, X, Z, c, r)
    def belt(B, X, Z, c, r): typical(B, X, Z, c, r+1); B.box('trim', X, X+w, -.06, .02, Z-.02, Z+.14)
    def ground(B, X, Z, c, r):
        m, i = (('sg_red', 'sg_yel'), ('sg_blu', 'sg_whi'), ('sg_yel', 'sg_red'), ('sg_grn', 'sg_whi'))[c]; B.box('dark', X, X+w, .6, .7, Z, Z+h); B.box('tile2', X-.15, X+.15, -.05, .6, Z, Z+h); B.box('glass', X+.15, X+w-.15, .25, .255, Z, Z+2.0); [B.box('shop', X+t*w-.03, X+t*w+.03, .18, .3, Z, Z+2.0) for t in (.06, .5, .94)]; sign_board(B, X+.05, X+w-.05, Z+2.02, Z+2.84, -.35, m, i, c+11)
    def top(B, X, Z, c, r): typical(B, X, Z, c, r); B.box('trim', X, X+w, -.5, .3, Z+2.70, Z+2.82); B.box('tile2', X, X+w, -.08, .3, Z+2.82, Z+h)
    def blank(B, X, Z, c, r): B.box('tile', X, X+w, 0, .3, Z, Z+h); B.box('trim', X, X+w, -.015, .01, Z-.02, Z+.06); c == 1 and B.box('pipe', X+1.5, X+1.61, -.13, -.02, Z, Z+h)
    return dict(name='flat_cn', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, typical, top, blank], recess=.12, back='tile2')

def eixample(M):
    w, h = 2.8, 3.7
    M.make('render', albedo=(.51,.51,.51), tint=1., rough=.92, ashlar=(w/2, h/9, .006), noise=.08, stain=.15); M.make('stone', albedo=(.58,.55,.50), tint=.35, rough=.88, noise=.08, stain=.18); M.make('trim', albedo=(.60,.57,.52), tint=.3, rough=.88, noise=.07, stain=.18)
    M.make('iron', albedo=srgb('#22241f'), rough=.6); M.make('blind', albedo=srgb('#4e6148'), rough=.8, stain=.1); M.make('blind2', albedo=srgb('#7a5638'), rough=.8, stain=.1); M.make('frame', albedo=srgb('#d9d3c4'), rough=.6); M.make('wood', albedo=srgb('#5a3f2b'), rough=.7); M.make('glass', albedo=(.02,.022,.024), rough=.07, glass=1.); M.make('dark', albedo=srgb('#171614'), rough=.9); M.make('awn', albedo=srgb('#3f6b4c'), rough=.9); M.make('awn2', albedo=srgb('#b0603a'), rough=.9)
    def window(B, X, Z, c, r):
        a, b, z0, z1 = X+.80, X+2.0, Z+.12, Z+2.85; wall_with_openings(B, 'render', X, X+w, Z, Z+h, [(a, b, z0, z1)]); glazing(B, a, b, z0, z1, .24, 2, False, 'wood' if c % 2 else 'frame', .06, .78)
        for q in ((a-.17, a), (b, b+.17)): B.box('stone', q[0], q[1], -.05, .03, z0, z1+.02)
        B.box('stone', a-.25, b+.25, -.10, .03, z1+.02, z1+.26); B.box('stone', a-.32, b+.32, -.20, .03, z1+.26, z1+.36)
        k = (c*5+r*3) % 7; low = z1-(z1-z0)*(.0, .55, .25, .8, .0, .4, .62)[k]                      # the slatted blind, let down as far as somebody liked
        if low < z1-.05: B.box('blind2' if (c+r) % 3 == 0 else 'blind', a+.03, b-.03, .10, .15, low, z1); [B.box('dark', a+.03, b-.03, .095, .10, z, z+.012) for z in [low+i*.09 for i in range(int((z1-low)/.09))]]
        B.box('trim', X+.45, X+2.35, -.62, .02, Z-.02, Z+.12); [B.box('trim', x, x+.14, -.42, 0, Z-.30, Z-.02) for x in (X+.6, X+2.06)]; rail(B, X+.48, X+2.32, -.59, Z+.08, 1.0, 'iron', .105); [B.box('iron', x-.015, x+.015, -.59, 0, Z+1.03, Z+1.07) for x in (X+.49, X+2.31)]
    def tribune(B, X, Z, c, r):                                                   # a glazed bay before the drawing room
        B.box('render', X, X+w, 0, .3, Z, Z+h); a, b = X+.2, X+w-.2; B.box('trim', a, b, -.95, 0, Z-.05, Z+.55); B.box('trim', a-.06, b+.06, -1.0, 0, Z+3.0, Z+3.22); B.box('dark', a+.1, b-.1, -.55, -.5, Z+.55, Z+3.0); glazing(B, a, b, Z+.55, Z+3.0, -.95, 4, False, 'wood', .06, .74)
        for x in (a, b-.06): B.box('wood', x, x+.06, -.95, 0, Z+.55, Z+.62); B.box('wood', x, x+.06, -.95, 0, Z+2.94, Z+3.0)
    def typical(B, X, Z, c, r): window(B, X, Z, c, r)
    def belt(B, X, Z, c, r): (tribune if c == 1 else window)(B, X, Z, c, r); B.box('trim', X, X+w, -.12, .02, Z+3.55, Z+h)
    def ground(B, X, Z, c, r):
        cx, r0 = X+w/2, 1.0; B.box('stone', X, cx-r0, -.05, .6, Z, Z+2.2); B.box('stone', cx+r0, X+w, -.05, .6, Z, Z+2.2); B.arch_wall('stone', X, X+w, -.05, .6, 0, Z+h, cx, r0, Z+2.2); B.box('dark', X, X+w, .7, .75, Z, Z+h); B.box('glass', cx-r0, cx+r0, .5, .505, Z+.35, Z+2.9); [B.box('wood', x-.04, x+.04, .42, .55, Z, Z+3.0) for x in (cx-r0+.05, cx, cx+r0-.05)]; B.box('wood', cx-r0, cx+r0, .42, .55, Z+2.2, Z+2.3)
        c % 2 and B.poly('awn' if c == 1 else 'awn2', [(cx-1.1, Z+2.25), (cx+1.1, Z+2.25), (cx+1.1, Z+2.35), (cx-1.1, Z+2.35)], -1.25, -.05)
    def second(B, X, Z, c, r): (tribune if c in (1, 2) else window)(B, X, Z, c, r); B.box('trim', X, X+w, -.14, .02, Z+3.52, Z+h)
    def top(B, X, Z, c, r):
        a, b, z0, z1 = X+.85, X+1.95, Z+.35, Z+2.0; wall_with_openings(B, 'render', X, X+w, Z, Z+h, [(a, b, z0, z1)]); glazing(B, a, b, z0, z1, .22, 2, False, 'frame', .06); B.box('stone', a-.14, b+.14, -.06, .03, z1, z1+.16); B.box('trim', X, X+w, -.45, .3, Z+2.62, Z+2.86); dentils(B, 'trim', X, X+w, -.36, 0, Z+2.40, Z+2.62, .35, .5); B.box('trim', X, X+w, -.10, .3, Z+2.86, Z+h)
    def blank(B, X, Z, c, r): B.box('render', X, X+w, 0, .3, Z, Z+h)
    return dict(name='eixample', w=w, h=h, shaft=[typical, typical, typical, belt], trim=[ground, second, top, blank], recess=.24, back='render')

kit.FAMILIES.update(raw_brick=raw_brick, panel=panel, flat_cn=flat_cn, eixample=eixample)
if __name__ == '__main__': kit.main()
