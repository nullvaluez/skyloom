"""Convert the approved Blender studio scenes to the fleet packer's three streams."""
import json, os, sys
from pathlib import Path
from types import SimpleNamespace
import bpy
import numpy as np
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent))
sys.dont_write_bytecode=True
from model import Model, PALETTE, MATERIALS
from fighter import main_leg,nose_leg
from liner import bogie

slug=sys.argv[sys.argv.index('--')+1]
bane=slug=='bane'
study=Path(os.environ.get('SKYLOOM_STUDY',here.parents[3]/'.graphics-review/design-2060'))
out=study/'game'/slug
layout=json.loads((out/'layout.json').read_text())
source=study/'models'/('B-9 BANE.blend' if bane else 'S-48 Shrike.blend')
bpy.ops.wm.read_factory_settings(use_empty=True)
with bpy.data.libraries.load(str(source)) as (lib,load):
    load.collections=[c for c in lib.collections if c[:2] in ('01','02','03','04','05')]
for c in load.collections: bpy.context.scene.collection.children.link(c)
for col in load.collections:
    for obj in col.objects:
        if obj.type!='MESH' or len(obj.data.polygons)<24:continue
        code=obj.data.materials[0].name.split('   /   ')[0]
        ratio=.28 if code in ['A01','A01b','B01','B02'] else .15 if code=='A09' else .115
        obj.modifiers.new('Distance budget','DECIMATE').ratio=ratio
bpy.context.view_layer.update()
deps=bpy.context.evaluated_depsgraph_get()
L,span=(26,51.6) if bane else (20.8,15.2)
model=Model(slug,L)
model.ppm=77 if bane else 174
model.part('cabin','cabin',(0,0,0))
model.part('canopy','canopy',(0,0,0))
if bane:
    clear,main,nose=2.78,.51,.35
    x,z,fwd=4.32,1.52,-8.31
    bogie(model,'main',x,z,-.34,-clear,main,.34,.32,(-.56,.56),(3.17,-.31),((0,0,1),-1.62),.158,.97)
    eye=[-.53,1.86,-7.51]
    engines=[dict(pos=[g*4.23,.87,5.76],radius=.54) for g in (-1,1)]
    lights=dict(tail=[0,.035,12.87],beacon=[0,-.774,1.46],landing=[[g*1.2,-.57,-9.] for g in (-1,1)])
    tips=[[g*25.79,.57,10.22] for g in (-1,1)]
    edges=[(7.7,20.63),(12,22.36),(16.6,19.86),(19.8,21.74),(25.3,24.98)]
    for i,((a,b),(c,d)) in enumerate(zip(edges,edges[1:])):
        model.part('elevon-%d-right'%i,'elevon-right',(a,-.07+.01*(a-13),b-1.09-L/2),
                   (c-a,.02*(c-a),d-b),.32 if i<2 else .22)
else:
    clear,main,nose=2.55,.45,.305
    x,z,fwd=1.88,1.86,-5.93
    main_leg(model,main,.27,-clear,x,z,(1.58,-.81),(.97,-.62))
    eye=[0,.97,-4.55]
    engines=[dict(pos=[g*1.51,-.084,9.34],radius=.49) for g in (-1,1)]
    lights=dict(tail=[0,.12,10.414],beacon=[0,.54,.92],landing=[[g*1.59,-1.05,-2.77] for g in (-1,1)])
    tips=[[g*7.59,-.03,2.96] for g in (-1,1)]
    model.part('stab-right','stab-right',(2.33,0,7.56),(1,0,0),.32)
    model.part('aileron-right','aileron-right',(2.79,.083,2.82),(4.81,-.14,.82),.38)
    model.part('rudder-right','rudder-right',(2.32,.014,6.61),(.587,1,.17),.37)
    model.part('nozzle-right','nozzle',(1.51,-.084,8.13),(0,0,1))
nose_leg(model,nose,.21,-clear,fwd-.05,(-.44 if bane else -.56,fwd),1.61)
model.info.update(span=span,height=clear+(2.34 if bane else 2.70),clearance=clear,eye=eye,engines=engines,
                  tips=tips,lights=lights,metal=[.83]*3,bare=.31 if bane else .17,house=layout['house'],
                  gear=dict(points=[[-x,-clear+main,z],[x,-clear+main,z],[0,-clear+nose,fwd]],radius=main,noseRadius=nose),
                  flex=[8,.52,17.8] if bane else [2.82,.092,4.78],
                  nozzle=None if bane else [1.51,-.084,8.13,1.25])
rig={p['name']:i for i,p in enumerate(model.rig)}
# Keep gear materials only. Studio metal finishes share the same hard-surface palette.
hardware={m:MATERIALS[m] for _,m,*_ in model.parts}
PALETTE[:]=['skin','glass',*sorted(hardware)]
def color(mat):
    name=mat.name.split('   /   ')[0]
    b=mat.node_tree.nodes.get('Principled BSDF')
    emit={'L':2,'R':3,'A11':4,'A12':5}.get(name,0)
    c=tuple(round(x,4) for x in b.inputs['Base Color'].default_value[:3])
    m=(c,round(b.inputs['Roughness'].default_value,3),round(b.inputs['Metallic'].default_value,3),emit,0)
    tag='finish'+str(m)
    if tag not in MATERIALS:
        MATERIALS[tag]=m
        PALETTE.append(tag)
    return tag

def group_for(name,category,pts):
    x,h,z=pts.T
    a=abs(x)
    s=z+L/2
    key=np.zeros(len(x),dtype=int)
    if category=='glass':return key+rig['canopy']
    if bane:
        key[(a<2.48)&(s>1.35)&(s<7.1)&(h>.31)]=rig['cabin']
        for i,((start,b),(end,d)) in enumerate(zip(edges,edges[1:])):
            lo=b+(d-b)*(a-start)/(end-start)-1.09
            mask=(a>=start)&(a<end)&(s>lo)
            for sign,side in [(-1,'left'),(1,'right')]:
                key[mask&(sign*x>0)]=rig['elevon-%d-%s'%(i,side)]
    else:
        if name.startswith(('Canopy','Pilot','Tracker','Sill','Upper deck','Glareshield','Nose seal','Guide','Display','Headrest','HUD')):
            return key+rig['cabin']
        key[(a<.94)&(s>3.06)&(s<7.9)&(h>.17)]=rig['cabin']
        side='right' if x.mean()>0 else 'left'
        if name.lower().startswith('wing') or name.startswith('Static wick'):
            key[(a>3.08)&(a<7.34)&(s>13.22+.17*(a-2.79))]=rig['aileron-'+side]
        if name.lower().startswith('tail') and 'pivot' not in name and (a>2.2).all():
            key[:]=rig['stab-'+side]
        if name.lower().startswith('fin'):
            key[(h>.13)&(s>17+.17*h)]=rig['rudder-'+side]
        if name.startswith(('Iris','Heat stain','Leaves','Bore','Hot edge','Internal liner','Actuator')):
            key[s>18.45]=rig['nozzle-'+side]
    return key

def axis(v):return np.column_stack((v[:,0],v[:,2],-v[:,1]))

def surface(obj):
    mat=obj.data.materials[0]
    code=mat.name.split('   /   ')[0]
    tile={'A01':'top','A01b':'belly','B01':'fin','B02':'inlet'}.get(code)
    category='skin' if tile else 'glass' if code=='A09' else 'hard'
    name=obj.name
    if category=='hard' and max(obj.dimensions)<(.069 if bane else .037):return
    me=obj.evaluated_get(deps).to_mesh()
    if not me.polygons:return
    me.calc_loop_triangles()
    t=np.empty(len(me.loop_triangles)*3,dtype='i')
    me.loop_triangles.foreach_get('loops',t)
    vi=np.empty(len(me.loops),dtype='i')
    me.loops.foreach_get('vertex_index',vi)
    co=np.empty(len(me.vertices)*3,dtype='f')
    me.vertices.foreach_get('co',co)
    v=axis(co.reshape(-1,3))[vi[t]]
    cn=np.empty(len(me.loops)*3,dtype='f')
    me.corner_normals.foreach_get('vector',cn)
    n=axis(cn.reshape(-1,3))[t]
    uv=np.zeros((len(t),2),dtype='f')
    if tile:
        read=np.empty(len(me.loops)*2,dtype='f')
        me.uv_layers.active.data.foreach_get('uv',read)
        u,b=read.reshape(-1,2)[t].T
        X,Y,W,H=layout['tiles'][tile]
        uv[:,0]=(X+.5+np.clip(u,0,1)*(W-1))/4096
        uv[:,1]=(Y+.5+np.clip(1-b,0,1)*(H-1))/4096
    obj.evaluated_get(deps).to_mesh_clear()
    group=group_for(name,category,v.reshape(-1,3,3).mean(1))
    m=color(mat) if category=='hard' else category
    for i in np.unique(group):
        indices=np.flatnonzero(np.repeat(group==i,3))
        data=SimpleNamespace(V=v[indices],N=n[indices],UVN=uv[indices],F=np.arange(len(indices)).reshape(-1,3))
        model.parts.append([model.rig[i]['name'],m,0,None,data])

for c in load.collections:
    for obj in c.objects:
        if obj.type=='MESH':surface(obj)
print('Palette',len(PALETTE),'parts',len(model.rig),flush=True)
assert len(PALETTE)<=48
ao=[]
for part,mat,_,_,data in model.parts:
    if not hasattr(data,'UVN'):data.UVN=np.zeros((len(data.V),2))
    ao.append(np.full(len(data.V),.83 if 'gear' in part else .96))
raw={}
with (out/'raw.bin').open('wb') as stream:
    for k,m in model.arrays(ao).items():
        raw[k]={}
        for name,a in m.items():
            raw[k][name]=[stream.tell(),a.dtype.str,list(a.shape)]
            stream.write(a.tobytes())
            stream.write(bytes(-a.nbytes%4))
palette=[[*MATERIALS[m][0],*(*MATERIALS[m][1:],0)[:4]] for m in PALETTE]
(out/'model.json').write_text(json.dumps(dict(length=L,slug=slug,ppm=model.ppm,palette=palette,
                              parts=model.rig,meshes=raw,**model.info)))
