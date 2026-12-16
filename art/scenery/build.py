"""Blender 5.0.1. Bake edited local meshes, or use -- --rebuild to retopologize the MCP study."""
import bpy
from pathlib import Path
from math import pi, cos, sin
import sys
import json

root = Path(__file__).resolve().parent
target = root.parents[1] / 'lib/fly/scenery-meshes.mjs'
source = root / 'scenery.blend'


def bake():
    models = {}
    for obj in sorted(bpy.context.scene.objects, key=lambda o:o.name):
        if obj.type != 'MESH':
            continue
        mesh = obj.data
        assert all(abs(s-1)<1e-5 for s in obj.scale)
        # Y up in Three. The scale property describes the game's local unit
        # envelope, independent of the object's placement on the study sheet.
        sx, sy, sz = obj['units']
        points = [[round(v.co.x/sx,6),round(v.co.z/sz,6),round(-v.co.y/sy,6)] for v in mesh.vertices]
        faces = [[mesh.materials[f.material_index].name, *f.vertices] for f in mesh.polygons]
        models[obj.name] = dict(points=points, faces=faces)
        assert all(p.area>1e-7 for p in mesh.polygons)
        print(obj.name, len(mesh.loop_triangles))
    assert len(models)==8
    with target.open('w',encoding='utf8',newline='\n') as out:
        out.write('// Baked from art/scenery/scenery.blend. Y up, local instance units.\n')
        for key,data in models.items():
            out.write('export const '+key+' = '+json.dumps(data,separators=(',',':'))+';\n')


if '--rebuild' not in sys.argv:
    bpy.ops.wm.open_mainfile(filepath=str(source))
    bake()
    sys.exit(0)

bpy.ops.wm.open_mainfile(filepath=str(root/'blockout.blend'))
bpy.context.preferences.filepaths.save_version=0
bpy.context.scene.unit_settings.system='METRIC'
parts={o.name:(o.location.copy(),o.dimensions.copy()) for o in bpy.context.scene.objects}
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()
colors=dict(wall=(.6,.49,.36),roof=(.21,.22,.24),paint=(.42,.16,.105),
            glass=(.05,.094,.14),front=(.84,.78,.5),rear=(.47,.06,.025),
            metal=(.28,.31,.32),lamp=(.98,.8,.42),concrete=(.44,.41,.39),
            orange=(.85,.12,.02),stripe=(.84,.84,.78),rock=(.34,.32,.27),
            shrub=(.14,.25,.085),leaves=(.095,.24,.08))
mats={}
for name,c in colors.items():
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*c,1)
    m.use_nodes=True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=m.diffuse_color
    mats[name]=m


def rect(x,y,w,d,z):
    return [(x+u*w/2,y+v*d/2,z) for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))]


def circle(n,r,z,x=0,y=0,angle=0):
    return [(x+r*cos(angle+i*2*pi/n),y+r*sin(angle+i*2*pi/n),z) for i in range(n)]


class Model:
    def __init__(self,key,part,units):
        self.key,self.part,self.units=key,part,units
        self.verts,self.faces,self.roles={},[],[]

    def face(self,role,pts):
        self.faces.append([self.verts.setdefault(tuple(round(x,6) for x in p),len(self.verts)) for p in pts])
        self.roles.append(role)

    def walls(self,roles,bottom,top):
        for i,a in enumerate(bottom):
            j=(i+1)%len(bottom)
            role=roles if isinstance(roles,str) else roles[i]
            if role:
                self.face(role,[a,bottom[j],top[j],top[i]])

    def finish(self):
        mesh=bpy.data.meshes.new(self.key)
        mesh.from_pydata(list(self.verts),[],self.faces)
        assert not mesh.validate()
        slots=list(dict.fromkeys(self.roles))
        for role in slots:
            mesh.materials.append(mats[role])
        layer=mesh.uv_layers.new(name='Surface')
        for poly,role in zip(mesh.polygons,self.roles):
            poly.material_index=slots.index(role)
            p=mesh.vertices[poly.vertices[0]].co
            u=(mesh.vertices[poly.vertices[1]].co-p).normalized()
            v=poly.normal.cross(u)
            for i in poly.loop_indices:
                d=mesh.vertices[mesh.loops[i].vertex_index].co-p
                layer.data[i].uv=(d.dot(u),d.dot(v))
        obj=bpy.data.objects.new(self.key,mesh)
        bpy.context.collection.objects.link(obj)
        obj.location=(*parts[self.part][0].xy,0)
        obj['units']=self.units


# Continuous pitched envelope, three-sided lean-to. No plate under the hip.
w,d,h=parts['House'][1]
rise=parts['Ridge'][1].z
s=Model('home','House',(w,d,h+rise))
rim=rect(0,0,w,d,h)
s.walls('wall',rect(0,0,w,d,0),rim)
a,b,c,e=rim
l,r=(-w*.285,0,h+rise),(w*.285,0,h+rise)
for face in [[a,b,r,l],[b,c,r],[c,e,l,r],[e,a,l]]:
    s.face('roof',face)
lean=rect(7,0,2,3.8,2.56)
lean=[(x,y,z+(8-x)*.23) for x,y,z in lean]
s.walls(['wall','wall','wall',None],rect(7,0,2,3.8,0),lean)
s.face('roof',lean)
s.finish()

# The bonnet and rear deck join directly to the sloped glass. Lights have
# separate face roles for the parked / moving night atlas.
w,d,h=parts['Sedan'][1]
s=Model('sedan','Sedan',(w,d,1.85))
belt=rect(0,0,w,d,.84)
s.walls(['paint','front','paint','rear'],rect(0,0,w*.96,d*.96,.11),belt)
a,b,c,e=belt
p,q,r,t=rect(-.2,0,2.85,d,.84)
top=rect(-.31,0,1.76,d*.84,1.48)
s.face('paint',[a,p,t,e])
s.face('paint',[q,b,c,r])
s.walls('glass',[p,q,r,t],top)
s.face('paint',top)
s.finish()

s=Model('streetlight','Post',(4.5,4.5,7.52))
s.walls('metal',circle(3,.126,0),circle(3,.073,7.2,.72))
bottom=rect(.72,0,.78,.39,7.2)
top=rect(.72,0,.58,.31,7.52)
s.walls('metal',bottom,top)
s.face('metal',top)
s.face('lamp',bottom[::-1])
s.finish()

# A continuous striped sleeve instead of a second cylinder on the same skin.
s=Model('apronCone','Cone',(1,1,1))
foot=rect(0,0,.38,.38,.04)
s.walls('orange',rect(0,0,.38,.38,0),foot)
s.face('orange',foot)
ring=circle(6,.16,.04)
for z,role in ((.36,'orange'),(.48,'stripe'),(.70,'orange')):
    upper=circle(6,.16-.125*(z-.04)/.66,z)
    s.walls(role,ring,upper)
    ring=upper
s.face('orange',ring)
s.finish()

# The mapped deck supplies the cap. The foot is embedded in terrain.
w,d,h=parts['Pier'][1]
s=Model('pier','Pier',(w/2,d/2,h))
s.walls('concrete',rect(0,0,w*.81,d*.60,0),rect(0,0,w,d,h))
s.finish()

for name,role,part,n in [('outcrop','rock','Outcrop',6),('bush','shrub','Scrub',5)]:
    w,d,h=parts[part][1]
    s=Model(name,part,(w,d,h))
    base=circle(n,.32,-.08 if name=='outcrop' else 0)
    mid=circle(n,.5,.45,angle=.16)
    mid=[(x,y,z+.092*sin(i*3.8)) for i,(x,y,z) in enumerate(mid)]
    cap=[(x,y,.78+.18*x-.09*y) for x,y,z in circle(n,.31,0,.13,-.06,.29)]
    scale=lambda p:(p[0]*w,p[1]*d,p[2]*h)
    for i in range(n):
        a,b,c,e=map(scale,[base[i-1],base[i],mid[i],mid[i-1]])
        s.face(role,[a,b,c])
        s.face(role,[a,c,e])
        if name=='outcrop':
            s.face(role,[e,c,scale(cap[i])])
            s.face(role,[e,scale(cap[i]),scale(cap[i-1])])
        else:
            s.face(role,[e,c,scale((.135,-.06,1))])
    if name=='outcrop':
        s.face(role,list(map(scale,cap)))
    s.finish()

# Four scanned atlas views, two bent canopy planes and two straight infills.
# The two-triangle far billboard stays camera-facing at its original root.
s=Model('tree','Broadleaf',(4,4,11))
for view in range(4):
    angle=view*pi/4
    dx,dy=cos(angle),sin(angle)
    last=None
    for z in ([0,.52,1] if view%2==0 else [0,1]):
        bow=.55 if z==.52 else 0
        row=[(4*(dx*side+dy*bow),4*(dy*side-dx*bow),z*11) for side in [-1,1]]
        if last:
            s.face('leaves',[last[0],last[1],row[1],row[0]])
        last=row
s.finish()

bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(source),compress=True)
bake()
