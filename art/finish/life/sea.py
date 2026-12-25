"""LIFE: what lives in the sea. The humpback with its long white-edged flippers, the dolphin."""
from sculpt import *


def whale(folder):
    dark, pale = '#262b31', '#9a9d9c'; b = Body(.35); b.add((0, 0, -4.6), 1.05, (0, .05, -1.6), 1.62, 0, dark, 'gloss'); b.add((0, .05, -1.6), 1.62, (0, .1, 1.6), 1.25, 0, dark, 'gloss'); b.add((0, .1, 1.6), 1.25, (0, .15, 4.4), .52, 1, dark, 'gloss'); b.add((0, .15, 4.4), .52, (0, .15, 6.4), .20, 2, dark, 'gloss')
    b.egg((0, -.10, -5.2), (.86, .62, 1.5), 0, dark, 'gloss'); b.egg((0, -.62, -3.2), (1.15, .85, 2.6), 0, pale, 'gloss'); b.add((0, 1.28, 1.7), .30, (0, 1.55, 2.25), .07, 1, dark, 'gloss'); lv = b.levels((1200, 420, 130), .30); m = Parts()
    for s, k in ((-1, 3), (1, 4)):
        g = [[V(s * (1.2 + x), -.55 - .05 * x, -2.7 + a + .42 * x), V(s * (1.2 + x), -.50 - .05 * x, -2.2 + a + .42 * x), V(s * (1.2 + x), -.55 - .05 * x, -2.7 + w + .42 * x)] for x, w, a in ((-.3, 1.25, 0), (1.0, 1.15, .02), (2.3, .95, .06), (3.4, .65, .12), (4.0, .2, .1))]; m.loft(g, k, np.array([srgb('#31363b'), srgb('#31363b'), srgb('#b9bab6')] * 5), 'gloss')
        f = [[V(s * x, .15, 6.1 + a), V(s * x, .20, 6.1 + (a + c) / 2), V(s * x, .15, 6.1 + c)] for x, a, c in ((0, -.1, 1.15), (.8, .1, 1.35), (1.7, .55, 1.45), (2.35, 1.15, 1.6))]; m.loft(f, 5, dark, 'gloss')
    for h, r0, r1 in ((1.2, .15, .5), (2.6, .5, 1.1), (4.4, 1.1, .5)): m.lathe([(r0, h), (r1, h + 1.6)], 0, '#f2f6f8', 'mist', 7, at=(0, 0, -3.4))
    hand = m.done(); bones = [(-1, (0, 0, 0)), (0, (0, .1, 1.4)), (1, (0, .15, 4.0)), (0, (-1.1, -.5, -2.3)), (0, (1.1, -.5, -2.3)), (2, (0, .15, 6.0))]
    def swim(p):
        a = 2 * math.pi * p; return {0: (.05 * math.sin(a), 0, 0, 0, .12 * math.sin(a + 1.5), 0), 1: (.12 * math.sin(a - .6), 0, 0), 2: (.20 * math.sin(a - 1.3), 0, 0), 3: (0, .1, -.35 + .12 * math.sin(a)), 4: (0, -.1, .35 - .12 * math.sin(a)), 5: (.42 * math.sin(a - 2.0), 0, 0)}
    def breach(p):
        a = 2 * math.pi * p; return {0: (0, 0, 0), 1: (-.16, 0, .05 * math.sin(a)), 2: (-.28, 0, .1 * math.sin(a)), 3: (0, .3, -1.0 - .5 * math.sin(a)), 4: (0, -.3, .9 + .5 * math.sin(a)), 5: (-.35, 0, 0)}
    save(folder, 'whale', [[lv[0], hand], [lv[1], hand], [lv[2], hand]], bones, {'swim': (24, swim), 'breach': (16, breach)}, pixels=3, body=14)


def dolphin(folder):
    b = Body(.10); b.add((0, 0, -.62), .17, (0, .02, -.1), .235, 0, '#5b6671', 'gloss'); b.add((0, .02, -.1), .235, (0, .03, .45), .15, 0, '#5b6671', 'gloss'); b.add((0, .03, .45), .15, (0, .03, 1.02), .045, 1, '#59636e', 'gloss'); b.add((0, -.03, -.76), .075, (0, -.05, -1.04), .035, 0, '#5b6671', 'gloss'); b.egg((0, -.10, -.18), (.16, .15, .55), 0, '#c9cdcf', 'gloss'); lv = b.levels((520, 200, 70), .055); m = Parts()
    m.raw([V(0, .20, -.08), V(0, .48, .22), V(0, .22, .26)], [(0, 1, 2), (0, 2, 1)], 0, '#4c5660', 'gloss')
    for s in (-1, 1): m.raw([V(s * .15, -.08, -.38), V(s * .46, -.20, -.06), V(s * .16, -.10, -.16)], [(0, 1, 2), (0, 2, 1)], 0, '#4c5660', 'gloss'); m.raw([V(0, .03, .96), V(s * .30, .03, 1.24), V(0, .03, 1.10)], [(0, 1, 2), (0, 2, 1)], 2, '#4c5660', 'gloss')
    save(folder, 'dolphin', [[l, m.done()] for l in lv], [(-1, (0, 0, 0)), (0, (0, .03, .4)), (1, (0, .03, .95))], {'swim': (16, lambda p: {0: (.08 * math.sin(2 * math.pi * p), 0, 0), 1: (.30 * math.sin(2 * math.pi * p - .9), 0, 0), 2: (.45 * math.sin(2 * math.pi * p - 1.7), 0, 0)})}, pixels=2.4)


KINDS = {'whale': whale, 'dolphin': dolphin}
