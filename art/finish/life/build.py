"""LIFE: builds the models into public/finish/life/<kind>.bin.
   blender --background --factory-startup --python art/finish/life/build.py -- hawk gull ...   (no names: all of them)"""
import importlib, os, sys, time, traceback
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
OUT = os.path.normpath(os.path.join(HERE, '..', '..', '..', 'public', 'finish', 'life')); os.makedirs(OUT, exist_ok=True)
kinds = {}
for f in ('birds', 'craft', 'beasts', 'people', 'sea', 'balloon', 'tuff', 'pool'):
    if os.path.exists(os.path.join(HERE, f + '.py')): kinds.update(importlib.import_module(f).KINDS)
names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for n in names or kinds:
    t = time.time()
    try: kinds[n](OUT)
    except Exception: print('LIFE FAILED', n); traceback.print_exc()
    print('LIFE', n, '%.1f s' % (time.time() - t))
