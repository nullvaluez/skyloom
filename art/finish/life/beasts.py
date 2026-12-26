"""LIFE: four-legged animals out of one plan: a melted body on twelve bones, a walk whose feet stay where they stand, and a graze."""
from sculpt import *

FL, FR, HL, HR = 4, 6, 8, 10
swing = lambda q: ((.5 - q / .6) if q < .6 else (-.5 + (q - .6) / .4 - math.sin(2 * math.pi * (q - .6) / .4) / (2 * math.pi)), 0 if q < .6 else math.sin(math.pi * (q - .6) / .4))


def quad(folder, name, H, L, chest, belly, rump, wide, neck, head, coat, leg=None, hip=1., tail=.5, step=.62, graze=80, soft=.10, extra=None, more=None, tris=(1900, 620, 170), hoof='#1d1a17', flag='matte', cell=36, sway=1., nod=1.):
    """H: withers; L: shoulder to hip; chest, belly, rump: half heights of the trunk; wide: its half width against them; neck: [(y, z) from its foot to the poll, radii]; head: (length, radius, muzzle radius, droop); coat: (back, belly, legs, head, tail); step: length of a stride against the legs."""
    back, under, legs, face, tuft = coat; Ht = H * hip; z0, z1 = -L / 2, L / 2; b = Body(soft * H); lr = leg or .055 * H; yc, yb, yr = H - chest * 1.02, H * .5 + Ht * .5 - belly * 1.1, Ht - rump * 1.0
    add = lambda a, ra, c, rc, bone, col, fl=flag: b.add(a, ra, c, rc, bone, col, fl)
    # The trunk: ribs, belly, rump, each a flattened ball, back and belly in their own colours.
    b.egg((0, yc, z0 + .08 * L), (chest * wide, chest, chest * 1.05), 0, back, flag); b.egg((0, yb, 0), (belly * wide, belly, L * .52), 0, back, flag); b.egg((0, yr, z1 - .06 * L), (rump * wide, rump, rump * 1.12), 0, back, flag); b.egg((0, yb - belly * .22, 0), (belly * wide * .86, belly * .84, L * .46), 0, under, flag)
    (ny0, nz0), (ny1, nz1), (nr0, nr1) = neck; foot, poll = V(0, ny0, nz0), V(0, ny1, nz1); mid = (foot + poll) / 2 + V(0, -.06 * np.linalg.norm(poll - foot), 0)
    add(foot, nr0, mid, (nr0 + nr1) * .48, 1, back); add(mid, (nr0 + nr1) * .48, poll, nr1, 1, back)
    hl, hr, mr, droop = head; d = V(0, -math.sin(droop), -math.cos(droop)); nose = poll + d * hl
    add(poll, hr, poll + d * hl * .45, hr * .86, 2, face); add(poll + d * hl * .4, hr * .72, nose, mr, 2, face); m = Parts(); m1 = Parts()
    ew = wide * chest * .62; hw = wide * rump * .62; ky, hy = .52 * H * .62, .56 * Ht * .64
    for s, f, h in ((-1, FL, HL), (1, FR, HR)):
        add((s * ew, .60 * H, z0), lr * 1.9, (s * ew * 1.02, ky, z0 + .01 * H), lr * 1.02, f, back if flag != 'matte' else legs); add((s * ew * 1.02, ky, z0 + .01 * H), lr * 1.02, (s * ew, .05 * H, z0), lr * .72, f + 1, legs); add((s * ew, .05 * H, z0), lr * .80, (s * ew, .02 * H, z0 - .012 * H), lr * .86, f + 1, hoof, 'matte')
        add((s * hw, .68 * Ht, z1 - .03 * H), lr * 2.5, (s * hw * 1.04, hy, z1 + .05 * H), lr * 1.10, h, back if flag != 'matte' else legs); add((s * hw * 1.04, hy, z1 + .05 * H), lr * 1.02, (s * hw, .05 * H, z1 + .02 * H), lr * .72, h + 1, legs); add((s * hw, .05 * H, z1 + .02 * H), lr * .80, (s * hw, .02 * H, z1 + .008 * H), lr * .86, h + 1, hoof, 'matte')
    root = V(0, Ht - rump * .55, z1 + rump * .85); add(root, lr * .55, root + V(0, -tail * H * .55, .05 * H), lr * .34, 3, back); add(root + V(0, -tail * H * .5, .05 * H), lr * .42, root + V(0, -tail * H, .035 * H), lr * .5, 3, tuft, 'matte')
    if extra: extra(b, m, m1, dict(H=H, L=L, poll=poll, nose=nose, d=d, foot=foot, hr=hr, yc=yc, z0=z0, z1=z1, chest=chest))
    lv = b.levels(tris, H / cell); hand = m.done() if m.m else None; far = m1.done() if m1.m else hand; out = [[lv[0], hand], [lv[1], hand], [lv[2], far]]
    leg_ = .60 * H; S = step * leg_
    bones = [(-1, (0, 0, 0)), (0, foot), (1, poll), (0, root), (0, (-ew, .60 * H, z0)), (4, (-ew, ky, z0)), (0, (ew, .60 * H, z0)), (6, (ew, ky, z0)), (0, (-hw, .68 * Ht, z1)), (8, (-hw, hy, z1 + .05 * H)), (0, (hw, .68 * Ht, z1)), (10, (hw, hy, z1 + .05 * H)), (2, nose - d * hl * .1)]
    if more: bones += more['bones']
    def walk(p):
        P = {0: (0, 0, .018 * math.sin(2 * math.pi * p) * sway, 0, -.012 * H * math.cos(4 * math.pi * p), 0), 1: (.045 * nod * math.sin(4 * math.pi * p + .6), 0, 0), 2: (-.03 * nod * math.sin(4 * math.pi * p + .2), 0, 0), 3: (.06, 0, .16 * math.sin(2 * math.pi * p))}
        for bone, ph, h in ((HL, 0, .68 * Ht), (FL, .25, .60 * H), (HR, .5, .68 * Ht), (FR, .75, .60 * H)):
            f, up = swing((p + ph) % 1); a = math.asin(max(-.9, min(.9, f * S / h))); P[bone] = (a + .16 * up, 0, 0); P[bone + 1] = (-.75 * up, 0, 0)
        if more: P.update(more['walk'](p))
        return P
    def eat(p):
        a = 2 * math.pi * p; g = math.radians(graze); P = {1: (-g * .72 + .03 * math.sin(a), .10 * math.sin(a), 0), 2: (-g * .28 + .05 * math.sin(3 * a), .06 * math.sin(2 * a), 0), 3: (.05, 0, .28 * math.sin(2 * a) * max(0, math.sin(a))), FL: (.10, 0, 0), FR: (-.07, 0, 0), HL: (-.05, 0, 0), HR: (.05, 0, 0)}
        if more: P.update(more['eat'](p))
        return P
    def run(p):  # a gallop: the hind pair, the fore pair, then all four gathered under the body, clear of the ground
        a = 2 * math.pi * p; P = {0: (.085 * math.sin(a - .5), 0, .02 * math.sin(a) * sway, 0, .055 * H * math.sin(a + 2.2), 0), 1: (.10 - .13 * nod * math.sin(a + .3), 0, 0), 2: (-.06 + .07 * nod * math.sin(a + .9), 0, 0), 3: (.75 + .22 * math.sin(a + 1.), 0, .10 * math.sin(2 * a))}
        for bone, ph, h, lean in ((HL, 0, .68 * Ht, .10), (HR, .90, .68 * Ht, .10), (FL, .56, .60 * H, .02), (FR, .44, .60 * H, .02)):
            q = (p + ph) % 1; f = .5 - q / .26 if q < .26 else -.5 + (q - .26) / .74 - math.sin(2 * math.pi * (q - .26) / .74) / (2 * math.pi); up = 0 if q < .26 else math.sin(math.pi * (q - .26) / .74); P[bone] = (lean + f * 1.30 + .22 * up, 0, 0); P[bone + 1] = (-1.45 * up * (1 if bone in (FL, FR) else .80), 0, 0)
        if more and 'run' in more: P.update(more['run'](p))
        return P
    save(folder, name, out, bones, {'walk': (24, walk), 'eat': (24, eat), 'run': (20, run)}, stride=round(S / .6, 3), tilt=round(L / 2, 3), runs=round(.60 * H * 2 * math.sin(.65) / .26, 3))


def ears(at, long, wide, colour, bone=2, up=.5):
    def f(b, m, m1, q):
        for s in (-1, 1): p = q['poll'] + V(s * q['hr'] * .7, q['hr'] * at, q['hr'] * .2); e = p + V(s * long * math.cos(up), long * math.sin(up), .1 * long); m.raw([p + V(0, 0, -wide / 2), e, p + V(0, 0, wide / 2)], [(0, 1, 2), (0, 2, 1)], bone, colour)
    return f


def horn(b, m, m1, pts, r, colour, bone=2, sides=5):
    m.tube(pts, [r * (1 - .85 * i / (len(pts) - 1)) for i in range(len(pts))], bone, colour, 'gloss', sides); m1.tube([pts[0], pts[-1]], [r, r * .4], bone, colour, 'gloss', 3)


def mane(q, colour, high, w, n=7, frm=0., to=1.):
    a, b = q['foot'] + V(0, q['hr'] * .5, 0), q['poll'] + V(0, q['hr'] * .6, 0); return [[a + (b - a) * (frm + (to - frm) * i / (n - 1)) + V(0, 0, 0) for i in range(n)], [a + (b - a) * (frm + (to - frm) * i / (n - 1)) + V(0, high, high * .5) for i in range(n)]]


def elephant(folder):
    skin, dark = '#7c726a', '#625953'
    def x(b, m, m1, q):
        H, n, p = q['H'], q['nose'], q['poll']; t = [n + V(0, .10, .10), n + V(0, -.45, -.18), n + V(0, -1.05, -.16), n + V(0, -1.55, -.05), n + V(0, -1.72, -.22)]
        for i in range(4): b.add(t[i], (.17, .125, .095, .07)[i], t[i + 1], (.125, .095, .07, .05)[i], 12 if i < 2 else 13, skin)
        for s in (-1, 1):
            ear = [p + V(s * .30, .22, .12), p + V(s * .62, .30, .36), p + V(s * .86, .02, .52), p + V(s * .78, -.48, .48), p + V(s * .50, -.78, .30), p + V(s * .30, -.40, .14)]; m.raw([p + V(s * .5, -.1, .30)] + ear, [(0, i + 1, (i + 1) % 6 + 1) for i in range(6)] + [(0, (i + 1) % 6 + 1, i + 1) for i in range(6)], 14 if s < 0 else 15, dark)
            horn(b, m, m1, [n + V(s * .16, -.02, .16), n + V(s * .20, -.34, .02), n + V(s * .19, -.52, -.22), n + V(s * .16, -.50, -.46)], .045, '#e6dcc3')
        m1.m += m.m[:0]
    H = 2.85
    trunk = dict(bones=[(12, (0, 1.4, -2.0)), (2, (-.35, 2.5, -1.25)), (2, (.35, 2.5, -1.25))], walk=lambda p: {12: (.10 * math.sin(2 * math.pi * p), 0, .06 * math.sin(2 * math.pi * p)), 13: (.18 * math.sin(2 * math.pi * p + 1), 0, 0), 14: (0, .20 + .16 * math.sin(4 * math.pi * p), 0), 15: (0, -.20 - .16 * math.sin(4 * math.pi * p), 0)},
                 eat=lambda p: {12: (.45 + .35 * math.sin(2 * math.pi * p), 0, 0), 13: (-.5 - .7 * math.sin(2 * math.pi * p), 0, 0), 14: (0, .25 + .30 * math.sin(6 * math.pi * p), 0), 15: (0, -.25 - .30 * math.sin(6 * math.pi * p), 0)})
    quad(folder, 'elephant', H, 1.75, .72, .80, .74, .84, ((2.25, -1.0), (2.42, -1.50), (.50, .42)), (.62, .42, .22, .95), (skin, '#6d635c', '#6f655d', skin, '#2c2724'), leg=.150, hip=.95, tail=.42, step=.70, graze=6, extra=x, more=trunk, tris=(2300, 700, 200), hoof='#4c4540', cell=40, sway=1.6)


def giraffe(folder):
    def x(b, m, m1, q):
        p = q['poll']; ears(.6, .22, .10, '#a8855a')(b, m, m1, q)
        for s in (-1, 1): m.tube([p + V(s * .06, .10, .02), p + V(s * .07, .27, .05)], [.022, .034], 2, '#3a2a1c', 'matte', 4)
        r = mane(q, '#6b4226', .10, .02); m.loft(r, 1, '#6b4226')
    quad(folder, 'giraffe', 2.95, 1.10, .52, .50, .44, .66, ((2.62, -.72), (4.62, -1.55), (.27, .12)), (.52, .125, .075, .55), ('#b98d58', '#cbb089', '#d8c6a4', '#b89262', '#2b1d14'), leg=.085, hip=.90, tail=.32, step=.78, graze=22, extra=x, tris=(2300, 700, 190), flag='giraffe', cell=52, nod=.8)


def zebra(folder):
    def x(b, m, m1, q):
        ears(.7, .16, .07, '#d8d2c6', up=1.1)(b, m, m1, q); m.loft(mane(q, '', .10, .02), 1, '#4a4540')
    quad(folder, 'zebra', 1.32, .88, .335, .335, .325, .70, ((1.10, -.60), (1.48, -.98), (.19, .115)), (.42, .115, .07, .75), ('#e8e4da', '#efece4', '#dedad0', '#dcd8ce', '#1a1716'), leg=.052, tail=.42, extra=x, flag='zebra')


def horse(folder):
    def x(b, m, m1, q):
        ears(.8, .13, .06, '#6a4a30', up=1.2)(b, m, m1, q); m.loft(mane(q, '', -.16, .02), 1, '#1d1512')
    quad(folder, 'horse', 1.55, 1.05, .37, .37, .37, .66, ((1.30, -.70), (1.86, -1.18), (.22, .12)), (.50, .125, .075, .78), ('#6b4226', '#5f3b22', '#3a2417', '#5e3a22', '#15100e'), leg=.056, tail=.52, extra=x)


def wildebeest(folder):
    def x(b, m, m1, q):
        p = q['poll']; ears(.4, .16, .07, '#3b3733', up=0)(b, m, m1, q); m.loft(mane(q, '', .15, .02), 1, '#17140f'); m.raw([q['nose'] + V(0, -.02, .1), q['foot'] + V(0, -.30, -.05), q['foot'] + V(0, -.02, -.12)], [(0, 1, 2), (0, 2, 1)], 1, '#1b1713')
        for s in (-1, 1): horn(b, m, m1, [p + V(s * .06, .08, 0), p + V(s * .26, .05, -.02), p + V(s * .33, .20, -.04), p + V(s * .22, .30, -.05)], .035, '#1c1a18')
    quad(folder, 'wildebeest', 1.38, .95, .40, .34, .30, .62, ((1.14, -.66), (1.24, -1.02), (.22, .13)), (.44, .125, .085, 1.0), ('#5b554e', '#4c4640', '#3a3531', '#2a2622', '#14110f'), leg=.047, hip=.86, tail=.50, extra=x)


def camel(folder, rider=False):
    def x(b, m, m1, q):
        H = q['H']; b.add((0, H * .97, .05), .30, (0, H * 1.17, .08), .13, 0, '#a17c4d', soft=.22); b.add(q['foot'] + V(0, -.05, .05), .22, q['foot'] + V(0, -.18, -.22), .17, 1, '#b48e5c'); ears(.7, .09, .06, '#8c6a40', up=1.0)(b, m, m1, q)
        if rider:
            y = H * 1.10; m.box((0, y - .02, .03), (.72, .10, .95), 0, '#8f1d22'); m.box((0, y - .32, .03), (.84, .55, .62), 0, '#23406e', taper=(.8, 1)); m1.box((0, y - .2, .03), (.8, .6, .7), 0, '#5d2230')
            w = Body(.06); w.add((0, y + .12, .02), .17, (0, y + .52, .0), .16, 0, '#e9e2d2'); w.egg((0, y + .80, -.02), (.10, .125, .115), 0, '#8a5b3c'); w.add((0, y + .86, .01), .125, (0, y + .74, .09), .11, 0, '#d9d2c3')
            for s in (-1, 1): w.add((s * .19, y + .52, 0), .065, (s * .22, y + .28, -.20), .05, 0, '#e2dbcb'); w.add((s * .22, y + .28, -.20), .05, (s * .08, y + .24, -.40), .04, 0, '#dcd5c5'); w.add((s * .14, y + .06, -.05), .10, (s * .34, y - .10, -.34), .075, 0, '#ddd6c6'); w.add((s * .34, y - .10, -.34), .07, (s * .33, y - .45, -.30), .05, 0, '#d2cab9')
            q['rider'] = w
    # A rider is another melted body: levels of his own, joined to those of the camel.
    name = 'camelrider' if rider else 'camel'; keep = {}
    def y(b, m, m1, q):
        x(b, m, m1, q)
        if rider:
            for i, k in enumerate(q['rider'].levels((420, 0, 60), .035)): (m if i == 0 else m1).m.append(k) if k is not None else None
    quad(folder, name, 1.86, 1.12, .40, .42, .36, .72, ((1.36, -.76), (2.12, -1.52), (.19, .115)), (.46, .115, .08, .38), ('#ab8552', '#b48f5e', '#a8834f', '#a9834f', '#5a4025'), leg=.062, tail=.34, step=.74, graze=86, extra=y, hoof='#6b5337')


def sheep(folder):
    quad(folder, 'sheep', .70, .50, .235, .25, .24, .86, ((.58, -.32), (.74, -.50), (.13, .075)), (.20, .078, .05, .75), ('#d8d1bf', '#cfc7b4', '#26221f', '#24201d', '#cfc7b4'), leg=.028, tail=.24, extra=ears(.4, .10, .05, '#24201d', up=0), tris=(1100, 380, 110), cell=26)


def bison(folder):
    def x(b, m, m1, q):
        p = q['poll']; b.add((0, 1.42, -.42), .36, (0, 1.36, -.02), .30, 0, '#33220f'); b.add(p + V(0, -.25, -.1), .19, p + V(0, -.55, .0), .07, 2, '#1c120b')
        for s in (-1, 1): horn(b, m, m1, [p + V(s * .18, .10, 0), p + V(s * .32, .14, 0), p + V(s * .36, .30, 0)], .035, '#1c1a18'); b.add((s * .28, .82, -.50), .15, (s * .24, .50, -.52), .10, FL if s < 0 else FR, '#24180d')
    quad(folder, 'bison', 1.62, 1.02, .52, .43, .37, .66, ((1.24, -.68), (1.14, -1.08), (.33, .23)), (.42, .21, .12, 1.0), ('#4b331d', '#432d19', '#2f2013', '#20150c', '#160f0a'), leg=.058, hip=.86, tail=.36, extra=x, graze=48)


def reindeer(folder):
    def x(b, m, m1, q):
        p = q['poll']; ears(.5, .13, .06, '#7d6c59', up=.4)(b, m, m1, q); b.add(q['foot'] + V(0, -.05, -.06), .15, q['foot'] + V(0, .18, -.24), .12, 1, '#d9d2c4')
        for s in (-1, 1):
            horn(b, m, m1, [p + V(s * .05, .07, .02), p + V(s * .22, .30, .16), p + V(s * .30, .58, .14), p + V(s * .20, .82, -.02)], .022, '#8b7355', sides=4)
            for a, e in (((.09, .14, .06), (.10, .24, -.18)), ((.25, .40, .16), (.30, .52, -.02)), ((.29, .56, .14), (.40, .72, .16))): m.tube([p + V(s * a[0], a[1], a[2]), p + V(s * e[0], e[1], e[2])], [.014, .006], 2, '#8b7355', 'matte', 3)
    quad(folder, 'reindeer', 1.12, .80, .285, .29, .27, .68, ((.92, -.54), (1.20, -.88), (.17, .10)), (.34, .10, .065, .75), ('#7b6a58', '#a39884', '#4d4136', '#6a5a49', '#e3ded4'), leg=.038, tail=.12, extra=x)


def llama(folder):
    quad(folder, 'llama', 1.05, .62, .26, .27, .26, .78, ((.92, -.40), (1.52, -.58), (.15, .095)), (.24, .09, .055, .35), ('#e6dcc8', '#dcd1bb', '#cfc3ab', '#d9cdb6', '#d9cdb6'), leg=.040, tail=.18, graze=95, extra=ears(.9, .13, .05, '#c9bda4', up=1.4), tris=(1300, 420, 120), cell=30)


def buffalo(folder):
    def x(b, m, m1, q):
        p = q['poll']
        for s in (-1, 1): horn(b, m, m1, [p + V(s * .10, .08, 0), p + V(s * .40, .10, .10), p + V(s * .62, .16, .34), p + V(s * .60, .22, .58)], .055, '#2b2927')
        ears(.1, .18, .09, '#2f2c2a', up=-.1)(b, m, m1, q)
    quad(folder, 'buffalo', 1.35, 1.10, .40, .44, .38, .78, ((1.10, -.72), (1.12, -1.12), (.24, .16)), (.44, .155, .11, .80), ('#3b3836', '#35322f', '#3d3936', '#34312f', '#1a1816'), leg=.058, tail=.42, extra=x, graze=60)


def yak(folder):
    def x(b, m, m1, q):
        p = q['poll']; b.egg((0, .72, 0), (.33, .34, .66), 0, '#1b1613'); b.add((0, 1.34, -.36), .24, (0, 1.26, -.05), .22, 0, '#241d18')
        for s in (-1, 1): horn(b, m, m1, [p + V(s * .10, .10, 0), p + V(s * .34, .16, -.02), p + V(s * .42, .38, -.04)], .032, '#3a3733')
    quad(folder, 'yak', 1.42, .98, .40, .42, .37, .78, ((1.10, -.66), (1.05, -1.02), (.26, .16)), (.36, .145, .09, .9), ('#231c17', '#1d1713', '#1f1915', '#231d19', '#0f0c0a'), leg=.052, tail=.52, extra=x, graze=52)


def kangaroo(folder):
    """Upright, on great hind legs and a tail; its walk is a leap."""
    fur, pale = '#8b6f55', '#b8a48a'; b = Body(.05); b.egg((0, .62, .06), (.17, .24, .22), 0, fur); b.add((0, .72, .0), .16, (0, 1.05, -.18), .10, 0, fur); b.add((0, .66, -.08), .13, (0, .95, -.22), .07, 0, pale); b.add((0, 1.05, -.18), .075, (0, 1.24, -.24), .06, 1, fur); b.add((0, 1.28, -.25), .07, (0, 1.23, -.42), .038, 2, fur)
    b.add((0, .50, .24), .10, (0, .22, .62), .062, 3, fur); b.add((0, .22, .62), .062, (0, .07, 1.06), .03, 3, fur); m = Parts()
    for s, f, h in ((-1, 4, 8), (1, 6, 10)):
        b.add((s * .09, .98, -.20), .042, (s * .11, .78, -.30), .028, f, fur); b.add((s * .11, .78, -.30), .026, (s * .08, .72, -.42), .02, f + 1, '#5b4635'); b.add((s * .14, .56, .10), .13, (s * .17, .36, -.12), .072, h, fur); b.add((s * .17, .36, -.12), .055, (s * .16, .12, .16), .034, h + 1, fur); b.add((s * .16, .06, .16), .034, (s * .16, .035, -.24), .024, h + 1, '#5b4635')
        m.raw([V(s * .03, 1.33, -.23), V(s * .09, 1.52, -.20), V(s * .08, 1.33, -.19)], [(0, 1, 2), (0, 2, 1)], 2, '#7a6049')
    lv = b.levels((1300, 420, 120), .034); hand = m.done(); bones = [(-1, (0, .3, 0)), (0, (0, 1.05, -.18)), (1, (0, 1.26, -.25)), (0, (0, .50, .24)), (0, (-.09, .98, -.2)), (4, (-.11, .78, -.3)), (0, (.09, .98, -.2)), (6, (.11, .78, -.3)), (0, (-.14, .56, .10)), (8, (-.17, .36, -.12)), (0, (.14, .56, .10)), (10, (.17, .36, -.12))]
    def hop(p):
        a = 2 * math.pi * p; air = max(0, math.sin(math.pi * (p - .30) / .70)) if p > .30 else 0; push = math.sin(math.pi * p / .30) if p < .30 else 0
        return {0: (-.55 + .18 * math.sin(a), 0, 0, 0, .55 * air - .10 * push, 0), 1: (.35, 0, 0), 2: (.10, 0, 0), 3: (.50 - .45 * math.cos(a), 0, 0), 4: (.4, 0, 0), 6: (.4, 0, 0), **{h: (.85 * math.cos(math.pi * p) * (1 if p < .3 else 1), 0, 0) for h in (8, 10)}, **{h: (-.9 * push + .5 * air, 0, 0) for h in (9, 11)}}
    def eat(p):
        a = 2 * math.pi * p; return {0: (-.75 + .02 * math.sin(a), 0, 0), 1: (-.35, .1 * math.sin(a), 0), 2: (-.2 + .06 * math.sin(3 * a), 0, 0), 3: (.62, 0, 0), 4: (.5, 0, 0), 6: (.5, 0, 0), 8: (.72, 0, 0), 10: (.72, 0, 0)}
    save(folder, 'kangaroo', [[lv[0], hand], [lv[1], hand], [lv[2]]], bones, {'walk': (24, hop), 'eat': (24, eat)}, stride=3.4, tilt=.4)


KINDS = {f.__name__: f for f in (elephant, giraffe, zebra, horse, wildebeest, camel, sheep, bison, reindeer, llama, buffalo, yak, kangaroo)}
KINDS['camelrider'] = lambda folder: camel(folder, True)
