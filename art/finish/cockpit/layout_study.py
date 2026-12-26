"""Seat view from the approved BANE and Shrike Blender kit. No studio horizon or still HUD."""
import os, sys
from pathlib import Path
from kit import Kit, MAT, MATERIALS, R, bpy, bmesh, np
from cabin import glass

HERE = Path(__file__).resolve().parent
STUDY = Path(os.environ.get('SKYLOOM_STUDY', HERE.parents[2] / '.graphics-review/design-2060'))
sys.path.insert(0, str(STUDY / 'studio/deck'))
import deck_shell
from flightkit import controls

SEAT = dict(head=(.27, .20, .15), eye=(0, 0, .012))
PAGES = dict(primary='pcd', mode='mcp4', route='ufc', power='eicas2', radio='stby')


def reduce_mesh(K, p, ratio):
    me = bpy.data.meshes.new('detail')
    me.from_pydata(p['V'].tolist(), [], p['F'])
    me.update()
    obj = bpy.data.objects.new('detail', me)
    bpy.context.scene.collection.objects.link(obj)
    obj.modifiers.new('reduce', 'DECIMATE').ratio = ratio
    bm = bmesh.new()
    bm.from_object(obj, bpy.context.evaluated_depsgraph_get())
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(me)
    K.add(bm, list(MAT)[p['mat']], p['sheet'])
    return K.pieces.pop()


def build(bomber):
    K = Kit()
    K.tints.update(wall=(.033,.046,.06) if bomber else (.023,.072,.087),
                   panel=(.024,.031,.038), black=(.009,.013,.018),
                   leather=(.015,.020,.027), key=(.051,.061,.074),
                   trim=(.55,.264,.086) if bomber else (.066,.384,.405))
    sections = []
    deck_shell.assemble(K, bomber, lambda name: sections.append((name, len(K.pieces), len(K.labels))))
    sections.append(('', len(K.pieces), len(K.labels)))
    names = list(K.parts)
    K.parts = {'fixed':None, 'stick':K.parts['Stick grip'], 'throttle':K.parts['throttle']}
    keep, words = [], []
    for (section, a, b), (_, c, d) in zip(sections, sections[1:]):
        if section == 'Helmet and oxygen mask':
            continue
        for label in K.labels[b:d]:
            label['part'] = 0
            if label['ink'] in ('gold', 'silver'): label['ink'] = 'ink'
            words.append(label)
        for p in K.pieces[a:c]:
            name = names[p['part']]
            v = p['V']
            # No seat bolts, straps behind the eye, or hidden helmet inside the camera.
            if section == 'Pilot seat' and (len(v) < 35 or v[:,2].max() < -.38): continue
            if v[:,2].max() < -.73 or (v[:,1].max() < -.125 and len(v) < 28): continue
            if len(v)>1500:
                p=reduce_mesh(K,p,max(.024,min(.44,4200/len(v))))
            if 'page' in p: p['page'] = PAGES[p['page']]
            p['part'] = 1 if name in ('Stick grip','Right glove','Sleeve R') else 2 if name in ('throttle','Left glove','Sleeve L') else 0
            if name.startswith('Sleeve '):
                t = np.clip((p['V'][:,1]-.105)/.15,0,1)
                p['bend'] = t*t*(3-2*t)
            keep.append(p)
    K.pieces, K.labels = keep, words
    for x in ((0,1.06) if bomber else (0,)):
        K.lamp('flood',(x,.61,-.11),.55,.018,.44,(R(-100),0,0))
        K.lamp('glow',(x,.61,-.31),.48,.17,.18,(R(82),0,0))
    controls.hand_lamps(K,lambda y:(.47,-.15),1)
    controls.hand_lamps(K,lambda y:(.47,-.15),-1)
    for side in (-1,1):
        if bomber:
            grid = [[(.53+side*(1.14-.1*t)*s,1.29-.76*t-.42*s,-.13+.53*t) for s in np.linspace(0,1,21)] for t in np.linspace(0,1,15)]
        else:
            grid = [[(side*.461*np.sin(a),-.37+1.6*t,.413*np.cos(a)-.099) for a in np.linspace(0,np.pi/2,15)] for t in np.linspace(0,1,27)]
        glass(K,grid)
    return K
