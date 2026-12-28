"""The jacket of the pilot, sewn as a tube and dropped over his chest by Blender's cloth (cloth.py). Sleeves and trousers are made by folds.py: there Blender's arm folded through its own cloth.   writes work/body/jacket.npy, a grid (along, round, 3)

  slot.cjs blender -- ecores.sh blender --background --factory-startup -t 8 --python limbs.py"""
import os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
from cloth import drape
WORK = os.path.join(HERE, '..', 'work', 'body'); os.makedirs(WORK, exist_ok=True)

WHAT = {
    'jacket': lambda: drape([(0, .30, 0), (0, .20, .004), (0, .10, .006), (0, 0, .004), (0, -.12, 0), (0, -.23, -.004), (0, -.30, -.006)], 3, first=(0, 0, 1), down=(0, 9.81, 0), body=((.095, .155), (.100, .160), (.100, .152), (.104, .152), (.110, .166), (.104, .165), (.080, .120)), cloth=((.112, .172), (.118, .178), (.116, .168), (.122, .172), (.130, .186), (.120, .180), (.088, .126)), slack=1.13, twist=.12, ns=120, na=112, pin=(.04, .95), move=30, rest=44, stiff=(16., 10., .8), weight=.32, air=-1.4),
}
for name in sys.argv[sys.argv.index('--') + 1:] or WHAT:
    t = time.time(); V = WHAT[name](); np.save(os.path.join(WORK, name + '.npy'), V); print('LOG', name, V.shape, '%.0f s' % (time.time() - t), 'from', V.reshape(-1, 3).min(0).round(3), 'to', V.reshape(-1, 3).max(0).round(3), flush=True)
