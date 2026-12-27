"""The vehicle, its pad and what stands round it, out of nothing but numbers. Our own design: two stages, two solids, no brand.
blender --background --python art/finish/rocket/build.py    writes public/finish/rocket/<name>.bin
A file: 'RKT1', parts, then for each part: name (16), triangles' corners n, indices m; positions int16 x3 + pad (scaled by a float32 box), normal int8 x3 + kind uint8, colour uint8 x3 + roughness uint8; index uint32.
Metres, y up as the game has it (x east, z south), nought is the engines' plane in the middle (vehicle) or the deck under it (pad)."""
import bpy, bmesh, math, struct, os, random
from mathutils import Vector, Matrix
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/finish/rocket')
WHITE, CREAM, COAL, STEEL, DARK, ORANGE = (.86,.86,.84,.42), (.80,.78,.73,.5), (.055,.06,.07,.55), (.42,.43,.45,.38), (.13,.135,.15,.6), (.80,.20,.05,.45)
CONC, CONC2, RUST, GREY, LAMP, SOOT = (.50,.49,.46,.95), (.38,.37,.35,.95), (.34,.17,.11,.8), (.46,.48,.50,.6), (1.,.86,.62,.0), (.085,.08,.078,.9)
class Part:
    def __init__(s): s.v=[]; s.f=[]; s.c=[]
    def add(s, verts, faces, col, m=None):
        o=len(s.v); s.v+=[(m@Vector(p) if m else Vector(p)) for p in verts]
        for f in faces: s.f.append(tuple(o+i for i in f)); s.c.append(col)
    def lathe(s, prof, n=48, m=None, cols=None, col=WHITE, a0=0, a1=2*math.pi, close=True):
        full=abs(a1-a0-2*math.pi)<1e-6; k=n if full else n+1; vs=[]
        for r,y in prof:
            for i in range(k): a=a0+(a1-a0)*i/n; vs.append((r*math.sin(a),y,r*math.cos(a)))
        for j in range(len(prof)-1):
            c=(cols[j] if cols else col); fs=[]
            for i in range(n): b=(i+1)%k if full else i+1; fs.append((j*k+i,j*k+b,(j+1)*k+b,(j+1)*k+i))
            s.add(vs,fs,c,m) if j==0 else s.f.extend([tuple(len(s.v)-len(vs)+q for q in f) for f in fs]) or s.c.extend([c]*len(fs))
    def box(s, a, b, col, m=None):
        x0,y0,z0=a; x1,y1,z1=b; v=[(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1),(x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)]
        s.add(v,[(0,1,2,3),(7,6,5,4),(4,5,1,0),(5,6,2,1),(6,7,3,2),(7,4,0,3)],col,m)
    def beam(s, a, b, w, col, h=None, n=4):
        a,b=Vector(a),Vector(b); d=b-a; L=d.length
        if L<1e-6: return
        y=d/L; x=y.cross(Vector((0,1,0)) if abs(y.y)<.95 else Vector((1,0,0))).normalized(); z=x.cross(y); h=h or w; vs=[]
        for p in (a,b):
            for i in range(n):
                t=2*math.pi*(i+.5)/n; q=1.414 if n==4 else 1; vs.append(p+x*(math.cos(t)*w*.5*q)+z*(math.sin(t)*h*.5*q))
        fs=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(range(n))[::-1],tuple(range(n,2*n))]; s.add(vs,fs,col)
def write(name, parts):
    os.makedirs(OUT,exist_ok=True); f=open(os.path.join(OUT,name+'.bin'),'wb'); f.write(b'RKT1'+struct.pack('<I',len(parts))); tris=0
    for pn,p in parts:
        me=bpy.data.meshes.new(pn); me.from_pydata([tuple(v) for v in p.v],[],p.f); bm=bmesh.new(); bm.from_mesh(me)
        lay=bm.faces.layers.int.new('c'); bm.faces.ensure_lookup_table(); keep=list(p.c)
        for fa in bm.faces: fa[lay]=fa.index
        bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
        for fa in bm.faces: fa.smooth=True
        bmesh.ops.split_edges(bm,edges=[e for e in bm.edges if len(e.link_faces)==2 and e.calc_face_angle(0)>math.radians(32)]); bm.normal_update()
        bmesh.ops.triangulate(bm,faces=bm.faces); bm.normal_update(); vs={}; V=[]; I=[]
        for fa in bm.faces:
            col=keep[fa[lay]]
            for l in fa.loops:
                k=(l.vert.index,col)
                if k not in vs: vs[k]=len(V); V.append((l.vert.co.copy(),l.vert.normal.copy(),col))
                I.append(vs[k])
        box=max(max(abs(q) for q in v[0]) for v in V); f.write(pn.encode().ljust(16,b'\0')+struct.pack('<IIf',len(V),len(I),box))
        for co,n,c in V: f.write(struct.pack('<4h',*[round(q/box*32767) for q in co],0))
        for co,n,c in V: f.write(struct.pack('<3bB',*[round(max(-1,min(1,q))*127) for q in n],255 if c is LAMP else 0))
        for co,n,c in V: f.write(struct.pack('<4B',*[round(min(1,max(0,q))*255) for q in c]))
        f.write(struct.pack('<%dI'%len(I),*I)); tris+=len(I)//3; bm.free()
    print(name,'triangles',tris,'KB',f.tell()//1024); f.close()
R=1.95
def bell(p,x,z,r=.52,h=1.5,y=0): p.lathe([(r,y-h),(r*.93,y-h*.72),(r*.72,y-h*.36),(r*.42,y-h*.06),(r*.34,y),(0.01,y+.05)],16,Matrix.Translation((x,0,z)),cols=[SOOT,DARK,STEEL,STEEL,DARK])
def fin(p,a,out): # a lattice fin, folded up along the hull (0) or stood out (1)
    m=Matrix.Rotation(a,4,'Y')@Matrix.Translation((0,43.2,R+.12)); f=m@Matrix.Rotation(math.radians(90*out),4,'X')
    q=Part()
    for i in range(7): x=-.95+1.9*i/6; q.box((x-.025,0,0),(x+.025,2.3,.28),DARK); 
    for i in range(8): y=2.3*i/7; q.box((-.97,y-.025,0),(.97,y+.025,.28),DARK)
    q.box((-.3,-.5,-.1),(.3,.05,.3),STEEL); p.add([v for v in q.v],q.f,DARK,f)
def leg(p,a,out): # out 0 folded along the hull .. 1 on its feet
    m=Matrix.Rotation(a,4,'Y')@Matrix.Translation((0,1.4,R)); t=math.radians(112*out); q=Part(); L=9.8
    q.add([(-.62,0,.02),(.62,0,.02),(.34,L*.72,.02),(-.34,L*.72,.02),(-.5,0,.34),(.5,0,.34),(.22,L*.72,.26),(-.22,L*.72,.26)],[(0,3,2,1),(4,5,6,7),(0,1,5,4),(2,3,7,6),(1,2,6,5),(3,0,4,7)],COAL); q.beam((0,L*.7,.12),(0,L,.12),.34,DARK,n=8); q.lathe([(.62,L-.08),(.62,L+.12),(.01,L+.2)],16,Matrix.Translation((0,0,.12)),col=DARK)
    p.add(q.v,q.f,COAL,m@Matrix.Rotation(t,4,'X'))
    foot=m@Matrix.Rotation(t,4,'X')@Vector((0,L*.62,.1)); p.beam(m@Vector((0,7.2,-.1)),foot,.2,STEEL,n=8)
def first(fins=0,legs=0,landed=False):
    p=Part(); burn=[(.62,.60,.57,.6)]*1; prof=[(1.75,.0),(R,.5),(R,2.2),(R,2.25),(R,14),(R,14.05),(R,27),(R,27.05),(R,27.6),(R,27.65),(R,40.6),(R,40.65),(R,41.1),(R,41.15),(R,42.1)]
    soot=(.40,.385,.37,.7); c=[COAL,COAL,DARK,soot if landed else WHITE,DARK,WHITE,DARK,WHITE,DARK,WHITE,ORANGE,ORANGE,WHITE,WHITE]
    if landed: c[5]=(.60,.59,.57,.6)
    p.lathe(prof,56,cols=c); p.lathe([(0.01,.02),(1.75,0)],56,col=SOOT); p.lathe([(R,42.1),(R+.01,42.2),(R+.01,46.6)],56,col=COAL); p.lathe([(R,46.6),(R-.15,46.6),(R-.15,45.2),(.01,45.0)],40,col=DARK)
    bell(p,0,0)
    for i in range(8): a=2*math.pi*(i+.5)/8; bell(p,1.28*math.sin(a),1.28*math.cos(a))
    for s in (-1,1): p.box((R*.985*s-.09,2.3,-.16),(R*.985*s+.09,42,.16),CREAM)
    for i in range(4): a=math.pi/4+i*math.pi/2; fin(p,a,fins); leg(p,a,legs)
    return p
def upper():
    p=Part(); p.lathe([(R,46.6),(R,46.65),(R,55.4),(R,55.45),(R,56.1),(R,56.15),(2.05,56.6),(2.6,58.3),(2.62,58.5),(2.62,65.6),(2.5,67.4),(2.1,69.3),(1.45,70.9),(.75,71.9),(.01,72.3)],56,cols=[DARK,WHITE,DARK,ORANGE,DARK,CREAM,WHITE,WHITE,WHITE,WHITE,WHITE,WHITE,WHITE,WHITE])
    for s in (-1,1): p.box((-.05,58.4,2.6*s-.05),(.05,66,2.6*s+.05),CREAM)
    p.lathe([(.95,44.4),(.86,45.0),(.6,45.9),(.28,46.5),(.01,46.6)],24,cols=[DARK,STEEL,STEEL,DARK]); return p
def solid(s):
    p=Part(); m=Matrix.Translation((s*2.92,0,0)); p.lathe([(.86,-.9),(.78,-.4),(.5,.35),(.82,.5),(.82,1.6),(.82,1.65),(.82,6.8),(.82,6.85),(.82,12.2),(.82,12.25),(.82,17.4),(.82,17.45),(.66,18.9),(.36,20.1),(.01,20.6)],32,m,cols=[SOOT,DARK,DARK,COAL,DARK,WHITE,DARK,WHITE,DARK,WHITE,DARK,WHITE,WHITE,WHITE]); p.box((s*1.95-.1,2.6,-.12),(s*2.2+.1,3,.12),STEEL); p.box((s*1.95-.1,15.6,-.12),(s*2.2+.1,16,.12),STEEL); return p
def lattice(p,x,z,w,y0,y1,step,col,leg=.9,br=.32,floors=None):
    h=w/2; cs=[(x-h,z-h),(x+h,z-h),(x+h,z+h),(x-h,z+h)]
    for cx,cz in cs: p.beam((cx,y0,cz),(cx,y1,cz),leg,col)
    y=y0; k=0
    while y<y1-.1:
        t=min(y1,y+step)
        for i in range(4):
            a,b=cs[i],cs[(i+1)%4]; p.beam((a[0],t,a[1]),(b[0],t,b[1]),br*1.3,col); p.beam((a[0],y,a[1]),(b[0],t,b[1]),br,col) if (k+i)%2 else p.beam((b[0],y,b[1]),(a[0],t,a[1]),br,col)
        if floors: p.box((x-h-1.2,t-.12,z-h-1.2),(x+h+1.2,t+.12,z+h+1.2),floors); [p.beam((x+sx*(h+1.2),t+1.1,z-h-1.2),(x+sx*(h+1.2),t+1.1,z+h+1.2),.09,col) for sx in(-1,1)]; [p.beam((x-h-1.2,t+1.1,z+sz*(h+1.2)),(x+h+1.2,t+1.1,z+sz*(h+1.2)),.09,col) for sz in(-1,1)]
        y=t; k+=1
def pad():
    p=Part(); T=17.0  # the engines stand so high over the ground: `STAND` in ascent.js
    # the mound: two ramps of concrete with the trench between them, north to south
    for s in (-1,1): p.add([(s*9,0,-58),(s*44,0,-70),(s*44,0,70),(s*9,0,58),(s*9,9.5,-46),(s*30,9.5,-46),(s*30,9.5,46),(s*9,9.5,46)],[(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],CONC)
    p.box((-9,-.2,-120),(9,.15,120),CONC2); p.add([(-9,.1,-16),(9,.1,-16),(9,8.5,0),(-9,8.5,0),(-9,.1,16),(9,.1,16)],[(0,1,2,3),(3,2,5,4)],SOOT)
    # the table it stands on, with the hole
    for a,b in (((-21,9.5,-17),(-4.6,14.6,17)),((4.6,9.5,-17),(21,14.6,17)),((-4.6,9.5,-17),(4.6,14.6,-4)),((-4.6,9.5,4),(4.6,14.6,17))): p.box(a,b,GREY)
    for x in (-3.4,3.4):
        for z in (-3.0,3.0): p.beam((x,14.6,z),(x*.62,T+.4,z*.62),.5,DARK)
    for i in range(16): a=2*math.pi*i/16; p.beam((12*math.sin(a),14.6,12*math.cos(a)),(12*math.sin(a),17.2,12*math.cos(a)),.5,ORANGE,n=8); p.beam((12*math.sin(a),17.2,12*math.cos(a)),(10.6*math.sin(a),17.9,10.6*math.cos(a)),.62,ORANGE,n=8)
    # the tower, and its two arms
    lattice(p,-19,0,11,14.6,98,6.4,RUST,.95,.34,(.30,.31,.33,.8)); p.box((-22.5,14.6,-3.4),(-15.5,96,3.4),(.33,.18,.13,.85)); p.beam((-19,98,0),(-19,124,0),1.0,WHITE,n=10); p.beam((-19,98,0),(-19,104,0),2.2,GREY,n=10)
    for y,w in ((57.5,1.6),(72,2.4)):
        for dz in (-w,w):
            p.beam((-13.5,y+T-14,dz),(-2.9,y+T-14,dz*.7),.3,GREY); p.beam((-13.5,y+T-11.2,dz),(-2.9,y+T-11.2,dz*.7),.3,GREY)
            for i in range(5): x0=-13.5+2.12*i; p.beam((x0,y+T-14,dz),(x0+2.12,y+T-11.2,dz),.16,GREY)
        p.box((-13.5,y+T-14.1,-w),(-2.9,y+T-13.9,w),(.30,.31,.33,.8))
    # three masts that take the lightning, and the wires between them
    M=[(-62,-46),(-62,46),(58,0)]
    for x,z in M: lattice(p,x,z,6,0,118,8,GREY,.5,.2); p.beam((x,118,z),(x,142,z),.9,WHITE,n=8)
    for i in range(3):
        a,b=M[i],M[(i+1)%3]; q=[]
        for j in range(13): t=j/12; q.append((a[0]+(b[0]-a[0])*t,140-9*4*t*(1-t),a[1]+(b[1]-a[1])*t))
        for j in range(12): p.beam(q[j],q[j+1],.12,DARK,n=3)
    # water: a tank on legs, tanks for what it drinks, pipes
    for i in range(6): a=2*math.pi*i/6; p.beam((74+7*math.sin(a),0,-74+7*math.cos(a)),(74+4*math.sin(a),62,-74+4*math.cos(a)),.9,WHITE,n=8)
    p.beam((74,0,-74),(74,62,-74),2.4,WHITE,n=12); p.lathe([(.01,58),(4,59),(8,63),(9,67.5),(8,72),(4,75.5),(.01,76.6)],28,Matrix.Translation((74,0,-74)),col=WHITE)
    for x,z,r in ((-128,66,10),(108,92,8.5)): p.lathe([(r*math.cos(t*math.pi/16),r+2.5+r*math.sin(t*math.pi/16)) if abs(t)<8 else (.01,r+2.5+r*(1 if t>0 else -1)) for t in range(-8,9)],36,Matrix.Translation((x,0,z)),col=WHITE); [p.beam((x+r*.8*math.sin(a),0,z+r*.8*math.cos(a)),(x+r*.8*math.sin(a),r+1,z+r*.8*math.cos(a)),.5,GREY) for a in [k*math.pi/4 for k in range(8)]]; p.beam((x*.92,1.2,z*.92),(x*.25,1.2,z*.3),.7,GREY,n=8)
    for x,z,w,d,h in ((-92,-40,22,12,6),(-88,-14,12,9,4.5),(64,44,16,10,5),(-40,84,12,8,4)): p.box((x-w/2,0,z-d/2),(x+w/2,h,z+d/2),CREAM); p.box((x-w/2-.3,h,z-d/2-.3),(x+w/2+.3,h+.5,z+d/2+.3),GREY)
    l=Part(); L=[]
    for y in range(21,98,6): L+=[(-13.0,y+.9,-6.4),(-13.0,y+.9,6.4),(-25.2,y+.9,0)]
    for x,z in ((-46,-60),(-46,60),(46,-60),(46,60)): p.beam((x,0,z),(x,24,z),.5,GREY); p.box((x-2.2,23.4,z-.5),(x+2.2,25.6,z+.5),DARK); L+=[(x+d,24.6,z-.6*(1 if z>0 else -1)) for d in (-1.5,-.5,.5,1.5)]
    for x,y,z in L: l.box((x-.28,y-.28,z-.28),(x+.28,y+.28,z+.28),LAMP)
    r=Part(); [r.box((x-.4,y-.4,z-.4),(x+.4,y+.4,z+.4),LAMP) for x,y,z in [(-19,124.4,0)]+[(m[0],142.4,m[1]) for m in M]+[(74,77.2,-74)]]
    return p,l,r
def home():
    p=Part(); p.lathe([(43,0.),(43,.35),(.01,.4)],72,col=CONC2); p.lathe([(30,.42),(28,.43)],72,col=WHITE); p.lathe([(10,.42),(8.6,.43)],48,col=WHITE)
    for a in (45,135): m=Matrix.Rotation(math.radians(a),4,'Y'); p.box((-7,.40,-.8),(7,.44,.8),WHITE,m)
    return p
bpy.ops.wm.read_factory_settings(use_empty=True)
write('vehicle',[('first',first()),('first1',first(1)),('first2',first(1,.5)),('first3',first(1,1,True)),('upper',upper()),('solidL',solid(-1)),('solidR',solid(1))])
a,b,c=pad(); write('pad',[('stand',a),('lamps',b),('red',c)]); write('home',[('home',home())])
