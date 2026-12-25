"""LIFE: people at what they do out of doors: on skis, on a board in the surf. Eleven bones, colours of their own."""
from sculpt import *

# 0 hips 1 chest 2 head 3 l.arm 4 l.fore 5 r.arm 6 r.fore 7 l.leg 8 l.shin 9 r.leg 10 r.shin 11 what they stand on
J = {0: (0, .95, 0), 1: (0, 1.08, 0), 2: (0, 1.52, 0), 3: (-.19, 1.42, 0), 4: (-.24, 1.14, -.02), 5: (.19, 1.42, 0), 6: (.24, 1.14, -.02), 7: (-.10, .92, 0), 8: (-.11, .50, -.02), 9: (.10, .92, 0), 10: (.11, .50, -.02), 11: (0, .06, 0)}
BONES = [(-1, J[0]), (0, J[1]), (1, J[2]), (1, J[3]), (3, J[4]), (1, J[5]), (5, J[6]), (0, J[7]), (7, J[8]), (0, J[9]), (9, J[10]), (-1, J[11])]


def person(jacket, trousers, skin, cap, bulk=1., flags=('own', 'own2'), shoes='#1c1c1e', hands='#1d1d20'):
    b = Body(.045); f, g = flags; k = bulk
    b.add((0, .98, 0), .145 * k, (0, 1.16, 0), .15 * k, 0, jacket, f); b.add((0, 1.16, 0), .15 * k, (0, 1.40, .0), .165 * k, 1, jacket, f); b.add((0, 1.46, .0), .06, (0, 1.55, 0), .055, 2, skin); b.egg((0, 1.68, -.01), (.088, .115, .105), 2, skin); b.egg((0, 1.735, .012), (.105, .085, .115), 2, cap)
    for s, a, l in ((-1, 3, 7), (1, 5, 9)):
        b.add((s * .19, 1.41, 0), .068 * k, (s * .24, 1.15, -.02), .054 * k, a, jacket, f); b.add((s * .24, 1.14, -.02), .052 * k, (s * .25, .90, -.05), .040 * k, a + 1, jacket, f); b.egg((s * .25, .85, -.06), (.040, .055, .045), a + 1, hands)
        b.add((s * .10, .93, 0), .096 * k, (s * .11, .52, -.02), .066 * k, l, trousers, g); b.add((s * .11, .50, -.02), .064 * k, (s * .11, .16, .01), .054 * k, l + 1, trousers, g); b.add((s * .11, .10, .05), .055, (s * .11, .08, -.13), .05, l + 1, shoes)
    return b


def skier(folder):
    b = person('#c8c8c8', '#b0b0b0', '#c99a78', '#1c1d22', 1.12); lv = b.levels((1100, 340, 90), .042); m = Parts(); far = Parts()
    for s in (-1, 1):
        m.loft([[V(s * .11 - w, .045 + y, z), V(s * .11 + w, .045 + y, z)] for z, w, y in ((-.95, .02, .16), (-.80, .05, .03), (-.4, .045, 0), (.0, .042, 0), (.6, .05, 0), (.72, .045, .01))], 11, '#d04a28'); far.box((s * .11, .05, -.1), (.10, .03, 1.7), 11, '#d04a28')
        m.tube([V(s * .27, .92, -.08), V(s * .33, .12, .42)], .012, 4 if s < 0 else 6, '#2a2c30', sides=3)
    out = [[lv[0], m.done()], [lv[1], m.done()], [lv[2], far.done()]]
    def turn(p):
        a = 2 * math.pi * p; lean = .34 * math.sin(a); down = .10 + .05 * math.cos(2 * a)
        return {0: (-.10, -.32 * math.cos(a), lean * .8, .16 * math.sin(a), -down, 0), 1: (-.30, .25 * math.cos(a), -lean * .55), 2: (.22, .10 * math.cos(a), -lean * .3), 3: (.55, 0, -.45 - .2 * lean), 4: (.65, 0, 0), 5: (.55, 0, .45 - .2 * lean), 6: (.65, 0, 0),
                7: (.62, 0, 0), 8: (-1.02, 0, 0), 9: (.62, 0, 0), 10: (-1.02, 0, 0), 11: (0, -.42 * math.cos(a), lean * .9, .10 * math.sin(a), 0, -.03)}
    save(folder, 'skier', out, BONES, {'ski': (32, turn)}, pixels=2.4)


def surfer(folder):
    b = person('#c9a184', '#c0c0c0', '#c9a184', '#3a2a1c', .92, ('matte', 'own'), '#c9a184', '#c9a184'); lv = b.levels((1000, 320, 90), .042); m = Parts()
    ring = [(0, -1.25, .10), (.16, -1.0, .05), (.26, -.5, .02), (.29, 0, .01), (.25, .6, .015), (.12, 1.15, .03), (0, 1.22, .035)]; m.raw([V(0, .06, 0)] + [V(x, .045 + y, z) for x, z, y in ring] + [V(-x, .045 + y, z) for x, z, y in ring[-2:0:-1]], [(0, i + 1, (i + 1) % 12 + 1) for i in range(12)] + [(0, (i + 1) % 12 + 1, i + 1) for i in range(12)], 11, '#f1ede2', split=False)
    out = [[l, m.done()] for l in lv]
    def ride(p):
        a = 2 * math.pi * p; s = math.sin(a)
        return {0: (0, -1.25 + .1 * s, 0, 0, -.22 + .03 * s, 0), 1: (-.25, .55, .1 * s), 2: (.1, .6, 0), 3: (.15, 0, -1.25 - .15 * s), 4: (.2, 0, -.2), 5: (.2, 0, 1.15 - .15 * s), 6: (.35, 0, .25), 7: (.55, 0, -.42), 8: (-1.0, 0, 0), 9: (.7, 0, .42), 10: (-1.1, 0, 0), 11: (.05 * s, 0, .10 * math.cos(a))}
    save(folder, 'surfer', out, BONES, {'ride': (32, ride)}, pixels=2.2)


KINDS = {'skier': skier, 'surfer': surfer}
