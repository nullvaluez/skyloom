"""Station 09, the fire boat. blender --background --factory-startup -P art/finish/encounters/build-boat.py -- FOLDER
writes station09.glb, station09-mid.glb and station09-far.glb there; boat.mjs beside this file packs them for the game.
Ships in metres. X bow, Y port, Z up. GLB converts to +X bow, +Y up, -Z port.
The origin is the centre of the waterplane. No external art, fonts or add-ons."""
import bpy, math, os, sys, json, random
from math import sin,cos,pi,sqrt
from mathutils import Vector,Matrix
from pathlib import Path
OUT=Path(sys.argv[sys.argv.index('--')+1])
OUT.mkdir(parents=True,exist_ok=True)
# class, sRGB. Mesh colour is stored as a linear corner attribute.
pal={'red':'c4261c','scarlet':'ed3924','maroon':'731914','ink':'0e1d29','glass':'193f51','trim':'dde2d8','cream':'f8f3df','rubber':'162028','pad':'374449','zinc':'a4b4bb','dark':'4e606c','deck':'65757b','yellow':'ffb236','ochre':'c78429','black':'090f16','orange':'ff5810','white':'fffdeb','brass':'e9ac56','light':'fff2bf','green':'25ffa6','port':'ff1608','strobe':'479eff','blue':'26719e','sky':'3b667c','wine':'912215'}
def rgb(k):
    return tuple(((int(pal[k][i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))
mats={}
def mat(k):
    tag={'glass':'Bridge glass','sky':'Bridge glass','zinc':'Satin metal','brass':'Satin metal','light':'Work lights','port':'Port','green':'Starboard','strobe':'Blue flash'}.get(k,'Marine paint')
    if tag not in mats:
        m=bpy.data.materials.new(tag);m.use_nodes=True;t=m.node_tree;bs=t.nodes.get('Principled BSDF')
        vc=t.nodes.new('ShaderNodeVertexColor');vc.layer_name='Color';vc.location=(-520,100)
        t.links.new(vc.outputs['Color'],bs.inputs['Base Color'])
        bs.inputs['Roughness'].default_value={'Bridge glass':.155,'Satin metal':.31}.get(tag,.39)
        bs.inputs['Metallic'].default_value={'Bridge glass':.5,'Satin metal':.68}.get(tag,.1)
        if k in ('light','green','port','strobe'):
            bs.inputs['Emission Color'].default_value=(*rgb(k),1)
            bs.inputs['Emission Strength'].default_value=2 if k=='light' else 4
        mats[tag]=m
    return mats[tag]
def mesh(name,v,f,k,bevel=0,smooth=False):
    m=bpy.data.meshes.new(name);m.from_pydata(v,[],f);m.update()
    o=bpy.data.objects.new(name,m);coll.objects.link(o)
    colors=k if isinstance(k,list) else [k]*len(f)
    c=m.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
    for p,key in zip(m.polygons,colors):
        ma=mat(key);ix=m.materials.find(ma.name)
        if ix<0:ix=len(m.materials);m.materials.append(ma)
        p.material_index=ix;p.use_smooth=smooth
        value=(*rgb(key),1)
        for i in p.loop_indices:c.data[i].color=value
    if bevel>0 and D==2:
        b=o.modifiers.new('Radiused corners','BEVEL');b.width=bevel;b.segments=2;b.limit_method='ANGLE';b.harden_normals=True
    return o
def box(n,p,d,c,b=0,rot=(0,0,0)):
    x,y,z=[t/2 for t in d]
    o=mesh(n,[(u*x,v*y,w*z) for w in (-1,1) for u,v in [(-1,-1),(1,-1),(1,1),(-1,1)]],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],c,b)
    o.location=p;o.rotation_euler=rot
    return o
def pipe(n,a,b,r,k,s=8,r2=None):
    a=Vector(a);b=Vector(b);w=b-a
    if w.length<.0001:return
    u=w.orthogonal().normalized();v=w.normalized().cross(u);s=max(4,s if D==2 else (s*2//3 if D else 5))
    vs=[pos+(u*cos(i*2*pi/s)+v*sin(i*2*pi/s))*rad for pos,rad in [(a,r),(b,r if r2==None else r2)] for i in range(s)]
    f=[(i,(i+1)%s,s+(i+1)%s,i+s) for i in range(s)]+[tuple(reversed(range(s))),tuple(range(s,s*2))]
    o=mesh(n,vs,f,k)
    for p in list(o.data.polygons)[:-2]:p.use_smooth=True
    return o
def line(n,points,r,k,s=7):
    for a,b in zip(points,points[1:]):pipe(n,a,b,r,k,s)
def ring(n,p,r,w,col,axis='y',count=24):
    q=lambda a:Vector(p)+(Vector((r*cos(a),0,r*sin(a))) if axis=='y' else Vector((r*cos(a),r*sin(a),0)))
    for i in range(count):pipe(n,q(2*pi*i/count),q(2*pi*(i+1)/count),w,col[i*len(col)//count],6)
def text(n,label,p,size,side,col):
    cr=bpy.data.curves.new(n,'FONT');cr.body=label;cr.align_x='CENTER';cr.align_y='CENTER';cr.size=size;cr.extrude=.004;cr.resolution_u=3
    o=bpy.data.objects.new(n,cr);coll.objects.link(o);o.location=p;o.rotation_euler=(pi/2,0,pi if side==1 else 0)
    dg=bpy.context.evaluated_depsgraph_get();m=bpy.data.meshes.new_from_object(o.evaluated_get(dg));bpy.data.objects.remove(o,do_unlink=True)
    new=mesh(n,[v.co[:] for v in m.vertices],[f.vertices[:] for f in m.polygons],col);new.location=p;new.rotation_euler=(pi/2,0,pi if side==1 else 0);bpy.data.meshes.remove(m)
def group(name):
    global coll
    coll=bpy.data.collections.new(name);bpy.context.scene.collection.children.link(coll)
def hull():
    group('01   Hull and sheer')
    # keel to sheer with angled chines, a rising bow and two rub rails.
    stations=[(-14.2,3.1,1.55),(-13.7,3.58,1.62),(-10,3.98,1.7),(-4,4.1,1.78),(3,4.09,1.84),(7.6,3.85,1.99),(10.4,3.2,2.32),(12.8,2.08,2.7),(14.55,.88,2.97),(15.35,.045,3.09)]
    levels=[(-1.75,.35,-.8),(-.86,.84,-.5),(-.08,.95,-.35),(.19,.964,-.31),(.33,.97,-.28),(.835,1,-.055),(.86,1,-.04),(.997,1,0),(1,.97,0)]
    v=[];f=[];colors=[];rows=[]
    for z,r,dx in levels:
        row=[]
        for s,xs in [(1,stations[::-1]),(-1,stations)]:
            for x,w,h in xs:row.append((x+dx*max(0,(x-6)/6),s*w*r,z if z<.4 else h*z))
        rows.append(row);v+=row
    m=len(rows[0])
    for i,k in enumerate(['maroon','ink','ink','cream','red','cream','red','yellow']):
        for j in range(m):
            a=i*m+j;b=i*m+(j+1)%m;f.append((a,b,b+m,a+m));colors.append(k)
    f.append(tuple(reversed(range(m))));colors.append('ink')
    for i in range(9):
        a=8*m+i;b=8*m+m-1-i;f.append((a,a+1,b-1,b));colors.append('deck')
    mesh('09 | welded hull',v,f,colors)
    if D:
        for j in [5,8]:line('Extruded rub rail',rows[j]+[rows[j][0]],.118 if j==5 else .072,'rubber',9)
        for s in [-1,1]:
            pts=[(x,s*w*.947,h+.05) for x,w,h in stations]
            for j in ([.51,1.04] if D==2 else [1.04]):line('Safety rail',[(x,y,z+j) for x,y,z in pts],.036,'zinc')
            for i,((x,y,z),(a,b,c)) in enumerate(zip(pts,pts[1:])):
                for t in ([0,.333,.666] if D==2 and a-x>3 else [0]):
                    u=x+(a-x)*t;v=y+(b-y)*t;w=z+(c-z)*t
                    pipe('Stanchion',(u,v,w-.09),(u,v,w+1.05),.04,'trim')
            for x in [-10,-7,-4,4,8]:
                y=s*(4.12 if -8<x<5 else 3.91)
                pipe('Fender',(x-.15,y,1.52),(x+.16,y*1.015,.54),.183,'rubber',12)
                if D==2:
                    pipe('Fender line',(x-.16,y,1.51),(x-.25,y*.91,2.52),.022,'ochre')
                    pipe('Fender cap',(x-.15,y,1.52),(x-.14,y,1.43),.19,'dark')
            if D==2:
                text('Hull callsign','F I R E    •    0 9',(0,s*4.098,1.04),.66,s,'cream')
                for i in range(3):
                    x=6+i*.53
                    box('Reflective chevron',(x,s*(4.1-(x-3)*.052),1.12),(.28,.066,1.16),'cream' if i!=1 else 'orange',0,(0,.4,-s*.06))
    return stations
def deck():
    group('02   Wheelhouse')
    box('Main saloon',(-.7,0,3.09),(13.1,5.79,2.72),'cream',.145)
    box('Red boot stripe',(-.7,0,2.18),(13.2,5.84,.67),'red',.06)
    box('Boat deck',(-.7,0,4.57),(13.68,6.24,.29),'trim',.09)
    box('Deck edge',(-.7,0,4.48),(13.79,6.31,.14),'ink',.025)
    box('Bridge',(1,0,5.82),(7.45,5.16,2.46),'cream',.15)
    box('Window band',(1,0,6.13),(7.51,5.21,1.27),'ink',.04)
    box('Flying roof',(1,0,7.14),(8.44,5.99,.29),'scarlet',.10)
    box('Roof rim',(1,0,6.95),(8.51,6.04,.14),'trim',.04)
    for s in [-1,1]:
        for i in range(6):
            x=-2.09+i*1.237
            box('Gasket',(x,s*2.615,6.15),(1.17,.064,1.19),'trim',.036)
            box('Glazing',(x,s*2.66,6.15),(1.045,.05,1.07),'glass' if i%3 else 'sky',.033)
        for i in range(5):
            y=-2.025+i*1.013
            if s<0:
                box('Windshield rim',(4.89,y,6.13),(.36,.995,1.26),'trim',.035,(0,.10,0))
                box('Windshield',(5.057,y,6.13),(.052,.884,1.112),'glass' if i%2 else 'sky',.018,(0,.10,0))
                if D==2:
                    pipe('Wiper',(5.13,y-.34,5.57),(5.16,y+.21,6.29),.025,'ink')
                    pipe('Blade',(5.16,y+.04,6.04),(5.19,y+.36,6.52),.026,'ink')
            if D:
                box('Forward seal' if s<0 else 'Aft seal',((5.88 if s<0 else -7.28),y,3.55),(.16,.92,.91),'ink',.035)
                box('Front pane',((5.98 if s<0 else -7.39),y,3.55),(.075,.79,.76),'sky' if i%2 else 'glass',.026)
        if D==2:
            for i in range(3):
                box('Vent',(5.89,s*1.5,2.89-.12*i),(.17,1.32,.068),'dark')
            for i in range(4):
                box('Skylight rim',(-2.6+i*1.22,s*1.68,7.315),(.92,.86,.07),'ink',.025)
                box('Skylight',(-2.6+i*1.22,s*1.68,7.365),(.78,.72,.04),'sky')
            for i in range(4):
                y=s*(.68+i*.51)
                line('Pump manifold',[(6.18,y,2.2),(6.42,y,2.68),(7.01,y,2.68),(7.3,y,2.19)],.12,'red',9)
                pipe('Valve stem',(6.7,y,2.67),(6.7,y,2.97),.06,'zinc')
                ring('Valve handle',(6.7,y,2.99),.155,.026,['yellow'],'z',10)
            for u in [-.21,.21]:
                line('Bow rail',[(10.22,s*(1.69+u),2.24),(10.55,s*(1.69+u),2.82),(12.1,s*(1.69+u),2.91)],.055,'zinc')
            pipe('Capstan',(12.91,s*.86,2.6),(12.91,s*.86,3.17),.245,'dark',12)
            pipe('Capstan flange',(12.91,s*.86,3.17),(12.91,s*.86,3.24),.32,'zinc',12)
            for i in range(3):
                box('Foam tank',(-8.92,s*(1.03+i*.87),2.42),(1.15,.78,1.2),'trim',.1)
                box('Tank strap',(-8.92,s*(1.03+i*.87),2.43),(.13,.814,1.24),'orange')
        for i in range(8):
            x=-6.3+i*1.594
            if i in (1,6):
                box('Weather door',(x,s*2.93,3.14),(1.2,.13,2.31),'zinc',.07)
                box('Door inset',(x,s*3.01,3.14),(1.04,.085,2.17),'trim',.055)
                box('Port',(x,s*3.07,3.61),(.74,.06,.65),'glass',.05)
                if D:box('Latch',(x+.25,s*3.16,3.12),(.27,.092,.065),'ink')
            else:
                box('Saloon frame',(x,s*2.92,3.59),(1.31,.11,.96),'ink',.05)
                box('Saloon glass',(x,s*2.99,3.59),(1.17,.05,.8),'glass',.035)
        if D:
            box('Bridge trim',(1,s*2.637,5.12),(7.4,.067,.52),'red')
            if D==2:text('Callsign','RESCUE    /    09',(1,s*2.69,5.12),.42,s,'white')
            for x in [-6.4,-3.8,-1.25,1.45,4.5]:box('Deck lamps',(x,s*3,4.29),(.68,.16,.072),'light')
            box('Running light',(4.65,s*2.9,7.35),(.32,.26,.2),'green' if s<0 else 'port')
            for x in [-5.9,3.3]:
                if D==2:ring('Life ring',(x,s*3.17,2.77),.365,.087,['orange','orange','white']*4)
            # The two inclined exhaust trunks
            box('Stack',(-4.49,s*1.72,5.61),(1.48,1.24,2.34),'red',.08,(0,-.23,0))
            box('Stack hood',(-4.78,s*1.72,6.74),(1.58,1.32,.41),'ink',.08,(0,-.23,0))
            for j in range(4 if D==2 else 1):box('Louvres',(-4.67+j*.051,s*2.35,6.37-j*.2),(1.16,.03,.088),'ink',0,(0,-.23,0))
            for j in range(2):
                y=s*(1.25+j*1.42)
                pipe('Hose drum',(-10.6,y-.52,2.67),(-10.6,y+.52,2.67),.72,'ochre',16)
                for u in [-.54,.54]:pipe('Reel flange',(-10.6,y+u-.05,2.67),(-10.6,y+u+.05,2.67),.81,'red',18)
                if D==2:
                    for h in range(6):
                        u=y-.46+.18*h
                        pipe('Coiled hose',(-10.6,u,2.67),(-10.6,u+.09,2.67),.741,'yellow',14)
            for x in [-12.4,8.65,10.75]:
                z=1.84 if x<0 else 2.33 if x<10 else 2.67
                box('Cleat pad',(x,s*2.25,z),(.93,.55,.15),'ink')
                for j in [-.26,.26]:pipe('Bitt',(x+j,s*2.25,z),(x+j,s*2.25,z+.39),.135,'zinc')
            if D==2:
                for x in [-2,0.3,2.6,4.6]:pipe('Bridge post',(x,s*2.98,4.71),(x,s*2.98,5.64),.04,'zinc')
                pipe('Bridge rail',(-2,s*2.98,5.64),(4.6,s*2.98,5.64),.035,'zinc')
                for j in range(9):pipe('Rung',(-7.36,s*1.67-.3,2.15+j*.29),(-7.36,s*1.67+.3,2.15+j*.29),.032,'zinc')
                for j in [-.3,.3]:pipe('Ladder',(-7.36,s*1.67+j,1.95),(-7.36,s*1.67+j,4.88),.041,'trim')
    group('03   Radar, lights & mast')
    pipe('Mast',(-1.63,0,7.2),(-1.85,0,12.1),.19,'trim',10,.072)
    for z,w in [(8,4.2),(9.65,3.22),(11.03,2.2)]:
        box('Spreader',(-1.72,0,z),(.27,w,.13),'trim',.02)
        if D:
            for s in [-1,1]:
                pipe('Knee',(-1.73,0,z-.7),(-1.72,s*w*.45,z),.05,'zinc')
                pipe('Receiver',(-1.72,s*w*.46,z),(-1.72,s*w*.46,z+1.53),.03,'ink')
                box('Beacon',(-1.72,s*w*.5,z+.15),(.17,.16,.2),'strobe' if z<9 else 'light')
    if D:
        pipe('Scanner',(1.19,0,7.25),(1.19,0,8.22),.36,'trim')
        box('Radar sweep',(1.19,0,8.29),(.27,3.65,.3),'cream',.05)
        for s in [-1,1]:
            pipe('VHF',(2,s*2.13,7.18),(1.47,s*2.13,10.35),.035,'dark')
            pipe('Flood housing',(3.87,s*2,7.52),(4.31,s*2,7.52),.23,'ink')
            pipe('Search lens',(4.31,s*2,7.52),(4.33,s*2,7.52),.21,'light')
        pipe('Beacon',(-1.85,0,12.1),(-1.85,0,12.35),.105,'port')
    group('04   Water monitors')
    for x,z,sgn in [(9.41,2.25,1),(-12.54,1.79,-1),(4,7.31,1)]:
        pipe('Foundation',(x,0,z-.22),(x,0,z+.2),.66,'ink',16)
        pipe('Stem',(x,0,z+.2),(x,0,z+1.53),.326,'scarlet',14)
        pipe('Pivot',(x,-.49,z+1.55),(x,.49,z+1.55),.384,'red',14)
        tip=(x+.92*sgn,0,z+2.56)
        pipe('Throw tube',(x,0,z+1.54),tip,.245,'scarlet',14,.165)
        pipe('Nozzle',tip,(x+1.14*sgn,0,z+2.81),.207,'zinc',14,.158)
        if D:
            for j in [.24,.84,1.16]:pipe('Joint',(x,0,z+j),(x,0,z+j+.09),.39,'zinc',12)
            for s in [-1,1]:pipe('Pump line',(x,0,z+.81),(x,s*1.53,z+.06),.163,'red')
            if D==2:ring('Valve',(x,-.53,z+1.52),.26,.04,['yellow'],count=12)
    for n,p in [('jetBow',(10.55,0,5.06)),('jetStern',(-13.68,0,4.60)),('jetRoof',(5.14,0,10.12)),('mastTop',(-1.85,0,12.35))]:
        o=bpy.data.objects.new(n,None);coll.objects.link(o);o.location=p;o.empty_display_size=.1
def export(detail,name):
    global D
    D=detail;bpy.ops.wm.read_factory_settings(use_empty=True);mats.clear()
    bpy.context.scene.unit_settings.system='METRIC';bpy.context.scene.unit_settings.scale_length=1
    hull();deck()
    if D==2:
        bpy.context.scene['description']='Station 09 | rescue vessel. 29.55 m. Bow +X, Z up. Origin on design waterplane.'
    # Collapse static hardware for rendering. Keep the source organised and editable.
    bpy.ops.object.select_all(action='DESELECT')
    for ob in list(bpy.context.scene.objects):
        if ob.type=='MESH':ob.select_set(True);bpy.context.view_layer.objects.active=ob
    bpy.ops.object.convert(target='MESH');bpy.ops.object.join()
    ob=bpy.context.object;ob.name='Station09'
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',export_yup=True,export_apply=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_materials='EXPORT',export_texcoords=False,export_animations=False)
    print('EXPORTED',name,len(ob.data.polygons),len(ob.data.materials))
for d,n in enumerate(['station09-far','station09-mid','station09']):export(d,n)

