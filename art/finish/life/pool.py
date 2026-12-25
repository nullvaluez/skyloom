"""LIFE: a waterhole, seen from above: one flat leaf on the ground, its water, its trodden shore and its ragged rim are the material's."""
from sculpt import *


def waterhole(folder):
    r = 27.; m = Parts(); k = 28; rings = [[V(q * r * math.cos(a), .16 - .10 * q, q * r * .72 * math.sin(a)) for a in np.arange(k) * 2 * math.pi / k] for q in (.02, .35, .68, 1.)]
    m.loft(rings, 0, '#8a6a48', 'pool', closed=True); m.m[-1]['n'][:] = (0, 1, 0); one = m.done(); save(folder, 'waterhole', [one, one, one], [(-1, (0, 0, 0))], {'still': (1, lambda p: {})}, pixels=1, flat=1, bands=[0, 30, 90])


KINDS = {'waterhole': waterhole}
