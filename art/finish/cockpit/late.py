"""What a bake can still take on afterwards: the pieces of a layout marked `late`, written to work/<id>.late.json; `node pack.mjs <id>` gives them the light of the surface beside them.
blender --background --factory-startup --python late.py -- vector talon ...     (skylark:seam takes only the pieces marked late='seam': the others were in the layout when it was baked)"""
import importlib, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import bpy
from kit import *
for ID, _, only in (a.partition(':') for a in sys.argv[sys.argv.index('--') + 1:]):
    bpy.ops.wm.read_factory_settings(use_empty=True); K = importlib.import_module('layout_' + ID).build(); P = [p for p in K.pieces if (p.get('late') == only if only else p.get('late'))]
    json.dump([dict(mat=p['mat'], part=p['part'], V=np.round(p['V'], 5).tolist(), F=p['F'], U=[[[round(float(c), 4) for c in u] for u in f] for f in p['U']], rgb=p['rgb'][0] if p.get('rgb') is not None else MATERIALS[list(MATERIALS)[p['mat']]][0]) for p in P],
              open(os.path.join(HERE, 'work', ID + '.late.json'), 'w'), default=lambda a: [round(float(x), 4) for x in a]); print('LATE', ID, len(P), 'pieces', sum(len(p['F']) for p in P), 'faces')
