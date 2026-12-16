"""Rebuild from the Blender MCP blockout. Run in Blender 5 with --background."""
from pathlib import Path
from math import cos, sin, tau
import json
import sys
import bpy

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'lib/fly/toy-world/worker/sat-buildings/urban-meshes.mjs'


def bake():
    # Local metres, one material role followed by the ordered corner indices.
    # Keep quads intact for the worker's facade UVs and surface repair.
    meshes = {}
    for o in sorted(bpy.context.scene.objects,key=lambda o:o.name):
        if o.type != 'MESH':
            continue
        m = o.data
        points = [[round(v,4) for v in vert.co] for vert in m.vertices]
        faces = [[m.materials[p.material_index].name,*p.vertices] for p in m.polygons]
        assert all(len(f)==5 for f in faces if f[0] in ('wall','glazing'))
        assert len(m.loop_triangles) <= 58
        meshes[o.name] = dict(points=points,faces=faces)
        print(o.name, len(m.loop_triangles), 'triangles')
    assert len(meshes) == 9
    with OUT.open('w',encoding='utf-8',newline='\n') as f:
        f.write('// Generated from art/urban-kit/urban-kit.blend by art/urban-kit/build.py.\n')
        for key, mesh in meshes.items():
            f.write(f'export const {key} = '+json.dumps(mesh,separators=(',',':'))+';\n')


if '--rebuild' not in sys.argv:
    # Ordinary rebakes preserve hand edits to the optimized source.
    bpy.ops.wm.open_mainfile(filepath=str(HERE/'urban-kit.blend'))
    bake()
    sys.exit(0)

bpy.ops.wm.open_mainfile(filepath=str(HERE / 'blockout.blend'))
bpy.context.preferences.filepaths.save_version = 0
bpy.context.scene.unit_settings.system = 'METRIC'
bpy.context.scene.unit_settings.scale_length = 1
parts = {o.name: (o.location.copy(), o.dimensions.copy()) for o in bpy.data.objects}
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()
# Roles become regional vertex colours and the existing facade UV mask in game.
palette = dict(wall=(.52,.43,.34), glazing=(.17,.29,.35), roof=(.34,.36,.37),
               shadow=(.12,.135,.14), zinc=(.46,.51,.53), timber=(.27,.15,.08),
               vent=(.045,.06,.07), tile=(.38,.18,.12), trim=(.64,.61,.54))
materials = {}
for role, rgb in palette.items():
    m = bpy.data.materials.new(role)
    m.diffuse_color = (*rgb, 1)
    m.roughness = .32 if role == 'glazing' else .75
    m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = m.diffuse_color
    shader.inputs['Roughness'].default_value = m.roughness
    materials[role] = m


def rect(section, z):
    x, y, w, d = section
    return [(x+u*w/2, y+v*d/2, z) for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))]


def circle(x, y, r, z, sides=6):
    return [(x+r*cos(tau*i/sides), y+r*sin(tau*i/sides), z) for i in range(sides)]


class Shell:
    """Keep flat faces separate in the bake, weld their corners for editing."""
    def __init__(self, name, anchor):
        self.name = name
        self.origin = parts[anchor][0].xy
        self.faces = []

    def plate(self, part):
        c, d = parts[part]
        return (c.x-self.origin.x, c.y-self.origin.y, d.x, d.y)

    def face(self, role, points):
        self.faces.append((role, points))

    def bridge(self, a, b, role):
        for i in range(len(a)):
            j = (i+1) % len(a)
            self.face(role, [a[i],a[j],b[j],b[i]])

    def finish(self):
        nodes, faces, slots = {}, [], []
        mesh = bpy.data.meshes.new(self.name)
        for role, points in self.faces:
            if role not in slots:
                slots.append(role)
                mesh.materials.append(materials[role])
            faces.append([nodes.setdefault(tuple(round(v,4) for v in p),len(nodes)) for p in points])
        mesh.from_pydata(list(nodes), [], faces)
        assert not mesh.validate()
        uv = mesh.uv_layers.new(name='Metres')
        for poly, (role, _) in zip(mesh.polygons, self.faces):
            poly.material_index = slots.index(role)
            assert poly.area > .001
            p = mesh.vertices[poly.vertices[0]].co
            u = (mesh.vertices[poly.vertices[1]].co - p).normalized()
            v = poly.normal.cross(u)
            for i in poly.loop_indices:
                d = mesh.vertices[mesh.loops[i].vertex_index].co - p
                uv.data[i].uv = (d.dot(u),d.dot(v))
        obj = bpy.data.objects.new(self.name,mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = (*self.origin,0)


# The long glass elevations turn into metal corner fins. Cut both the podium
# deck and the plant deck around the octagonal shaft, with no internal lids.
def clipped(section,z,cut=2):
    ring = rect(section,z)
    pts = []
    for i,(x,y,_) in enumerate(ring):
        for j in (i-1,(i+1)%4):
            dx,dy = ring[j][0]-x, ring[j][1]-y
            length = abs(dx)+abs(dy)
            pts.append((x+dx*cut/length,y+dy*cut/length,z))
    return pts


def deck(shell, outer, inner, reverse=False):
    for i in range(4):
        a,b = 2*i,2*i+1
        for pts in ([outer[i],inner[b],inner[a]],
                    [outer[i],outer[(i+1)%4],inner[(b+1)%8],inner[b]]):
            shell.face('roof',pts[::-1] if reverse else pts)


s = Shell('harbor','Harbor_Podium')
plinth = s.plate('Harbor_Podium')
shoulder = parts['Harbor_Podium'][1].z
crown = shoulder + parts['Harbor_Shaft'][1].z
shaft = s.plate('Harbor_Shaft')
screen = s.plate('Harbor_Screen')
foot, head = clipped(shaft,shoulder), clipped(shaft,crown)
s.bridge(rect(plinth,0),rect(plinth,shoulder),'wall')
deck(s,rect(plinth,shoulder),foot)
for i in range(8):
    j = (i+1)%8
    s.face('glazing' if i%2 else 'zinc',[foot[i],foot[j],head[j],head[i]])
# Leave clearance between the plant enclosure and the chamfered corners.
screen = (*screen[:2],screen[2]-2,screen[3]-2)
deck(s,rect(screen,crown),head,True)
lid = rect(screen,crown+parts['Harbor_Screen'][1].z)
s.bridge(rect(screen,crown),lid,'shadow')
s.face('trim',lid)
s.finish()

# Rebuild the overlapping massing studies as single exterior skins. The full
# basal plate is retained. Nothing behind a setback is submitted twice.
for name, levels in [
    ('exchange', [('Exchange_Base','wall'),('Exchange_Terrace','wall'),('Exchange_Lantern','glazing')]),
    ('court', [('Court_Base','wall'),('Court_Loft','glazing')]),
    ('lift', [('Lift_Head','zinc'),('Lift_Louvre','shadow')]),
]:
    s = Shell(name,levels[0][0])
    top, z = None, 0
    for part, role in levels:
        profile = s.plate(part)
        base = rect(profile,z)
        if top and top != base:
            s.bridge(top,base,'roof')
        z += parts[part][1].z
        if part == 'Exchange_Lantern':
            sill = rect(profile,z-4)
            top = rect((*profile[:2],profile[2]-6,profile[3]-6),z)
            s.bridge(base,sill,role)
            s.bridge(sill,top,'zinc')
        else:
            top = rect(profile,z)
            s.bridge(base,top,role)
    s.face('roof' if name != 'lift' else 'trim',top)
    s.finish()

# Hipped and clipped-gable roof skins. Eave corners stay at the survey.
for name,cut in [('hip',0),('jerkinhead',.59)]:
    s = Shell(name,'Cottage_Hip')
    profile = s.plate('Cottage_Hip')
    _,_,w,d = profile
    z = parts['Cottage_Hip'][1].z
    a,b,c,e = rect(profile,0)
    l,r = (-w*.29,0,z),(w*.29,0,z)
    if cut:
        # A six-sided pitch is split explicitly to keep the runtime fan convex.
        u,v,m,n = rect((0,0,w,d*(1-cut)),z*cut)
        s.face('tile',[a,b,v,u])
        s.face('tile',[u,v,r,l])
        s.face('tile',[c,e,n,m])
        s.face('tile',[m,n,l,r])
        s.face('trim',[b,c,m,v])
        s.face('trim',[e,a,u,n])
        s.face('tile',[v,m,r])
        s.face('tile',[n,u,l])
    else:
        for face in ([a,b,r,l],[c,e,l,r],[b,c,r],[e,a,l]):
            s.face('tile',face)
    s.finish()

# Three continuous north-light bays with recessed, dark returns.
s = Shell('works','Works_Northlight')
_,_,w,d = s.plate('Works_Northlight')
z = parts['Works_Northlight'][1].z
for i in range(3):
    a,b,c,e = rect((0,(i-1)*d/3,w,d/3),0)
    l,r = (-w/2,c[1]-d/24,z),(w/2,c[1]-d/24,z)
    s.face('zinc',[a,b,r,l])
    s.face('shadow',[l,r,c,e])
    s.face('trim',[b,c,r])
    s.face('trim',[e,a,l])
s.finish()

# Cast curb, timber barrel, metal cone. The transition up from the curb
# doubles as the underside of the slightly wider drum.
s = Shell('cistern','Cistern_Base')
z = parts['Cistern_Base'][1].z
r = parts['Cistern_Drum'][1].x/2
h = z + parts['Cistern_Drum'][1].z
rim = circle(0,0,r,h)
s.bridge(circle(0,0,1.3,0),circle(0,0,r,z),'shadow')
s.bridge(circle(0,0,r,z),rim,'timber')
for i in range(6):
    s.face('zinc',[rim[i-1],rim[i],(0,0,h+parts['Cistern_Cap'][1].z)])
s.finish()

# Two large dark fan openings. Projected covers sit above the case by
# more than two position quantisation steps. No 64-sided fan cylinders.
s = Shell('plant','Plant_Casing')
case = s.plate('Plant_Casing')
z = parts['Plant_Casing'][1].z
s.bridge(rect(case,0),rect(case,z),'zinc')
s.face('trim',rect(case,z))
for part in ('Plant_Intake','Plant_Exhaust'):
    x,y,w,_ = s.plate(part)
    s.face('vent',circle(x,y,w/2,z+parts[part][1].z))
s.finish()

bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'urban-kit.blend'),compress=True)

bake()
