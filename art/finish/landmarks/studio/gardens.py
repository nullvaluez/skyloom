"""Timber joinery, tiled eaves and the shells of Delhi's Lotus Temple."""
from math import cos, sin, tau, pi
from build import paint, polar, ring


def toji(m):
    wood=paint("Weathered cedar","#6c402a","plain",4,lit=.31)
    deep=paint("Cypress shade","#35251e","plain",3,lit=.13)
    white=paint("Plaster","#e7dabb","limestone",4,lit=.22)
    roof=paint("Kawara grey","#455055","metal",4,metal=.15,lit=.19)
    edge=paint("Rounded tiles","#71797a","metal",3,metal=.18,lit=.26)
    bronze=paint("Sorin","#81734d","metal",4,metal=.41,lit=.54)
    m.block(paint("Stone base","#bbb8a5","ashlar",4),0,0,-2,17.52,17.52,3.07,bottom=False)
    for index in range(5):
        m.part="Storey "+str(index+1)
        z=[1,10.7,18.21,25.24,31.91][index]
        eave=[7.3,14.92,22.25,29.12,35.4][index]
        r=10.56-.74*index
        core=5.92-.58*index
        m.block(deep,0,0,z,core*2,core*2,eave-z+1)
        m.block(wood,0,0,z,2*core+1.45,2*core+1.45,.44)
        m.block(white,0,0,eave-1.87,core*2+.29,core*2+.29,1.72)
        m.block(wood,0,0,eave-.13,2*core+1.5,2*core+1.5,.81)
        for i in range(4):
            a=i*pi/2
            def place(d,t,h):
                return polar(d,a,h,-t*sin(a),t*cos(a))
            if not m.far:
                for j in range(-3,4):
                    t=j*(core/3)
                    m.block(wood,*place(core+.18,t,z+.18),.47,.42,eave-z+.83,a)
                    if m.near:
                        m.block(wood,*place(core+.49,t,eave-.64),1.4,.56,.36,a)
                        m.block(wood,*place(core+.74,t,eave-.37),1.87,1.04,.27,a)
                        m.block(wood,*place(core+.96,t,eave-.08),2.18,.47,.66,a)
                        if j<3:
                            m.block(wood,*place(core+.03,t+core/6,z+.52),.15,core*.248,eave-z-2.35,a)
                if index:
                    for h in [.69,1.28]:
                        m.block(wood,*place(core+.69,0,z+h),.16,core*2+1.8,.15,a)
                    for j in range(13):
                        m.block(wood,*place(core+.69,(j/6-1)*(core+.64),z+.41),.12,.12,.98,a)
            if not index:
                for j in range(4):
                    m.block(white,*place(8.7+.41*j,0,-.48),.49,4.2,1.51-.26*j,a,bottom=False)
            # Each side of the hip sweeps up twice, in section and at the corners.
            def surface(t,u,lift=0):
                d=r*(1-t)+(.85 if index==4 else core-.34)*t
                return place(d,d*u,eave+lift+(6.75 if index==4 else 4.76)*(.28*t+.72*t*t)+1.56*u**4*(1-t)**2)
            steps=[8,4,2][m.lod]
            width=[28,12,4][m.lod]
            for j in range(width):
                u,v=2*j/width-1,2*(j+1)/width-1
                for k in range(steps):
                    t,w=k/steps,(k+1)/steps
                    m.face(roof,surface(t,u),surface(t,v),surface(w,v),surface(w,u))
                    if m.near:
                        m.face(edge,surface(t,u,.024),surface(t,u+.009,.029),surface(w,u+.009,.029),surface(w,u,.024))
                m.face(edge,surface(0,u,-.48),surface(0,v,-.48),surface(0,v),surface(0,u))
                m.face(deep,surface(0,u,-.48),surface(.78,u,-1.43),surface(.78,v,-1.43),surface(0,v,-.48))
                if m.near:
                    m.rod(wood,surface(0,u,-.6),surface(.6,u,-1.13),.097,n=4)
            for j in range(steps):
                m.rod(edge,surface(j/steps,1,.073),surface((j+1)/steps,1,.073),.19,n=5)
            if not m.far:
                m.rod(bronze,surface(.05,1,.07),surface(0,1,.62),.24,.11,n=6)
        if index==4:
            m.block(roof,0,0,41.22,1.94,1.94,1)
    m.part="Nine-ring finial"
    n=[24,12,6][m.lod]
    m.lathe(bronze,[(.85,41.64),(.96,42.58),(.56,43.31),(.18,51.17),(.22,54.2),(.04,54.8)],n,top=True)
    for j in range(9):
        z,r=43.7+.74*j,1.09-.066*j
        m.lathe(bronze,[(.3,z),(r,z+.08),(r,z+.3),(.25,z+.39)],n)
    for j in range(3):
        a=j*pi/3
        m.rod(bronze,polar(.53,a,50.27),polar(.36,a,53.15),.115,n=4)
        m.rod(bronze,polar(-.53,a,50.27),polar(-.36,a,53.15),.115,n=4)


def torii(m):
    red=paint("Vermilion lacquer","#c1391d","metal",4,metal=.036,lit=.39)
    dark=paint("Cedar and black cladding","#412f23","metal",3,metal=.12,lit=.26)
    copper=paint("Copper ridge","#516963","metal",4,metal=.45,lit=.31)
    gold=paint("Gilt escutcheons","#e9b953","metal",3,metal=.35,lit=.67)
    n=[24,12,6][m.lod]
    for side in [-1,1]:
        m.part="Main camphor trunk "+str(side)
        x=side*5.46
        m.lathe(dark,[(.95,-3),(.95,.64),(.91,.89)],n,x)
        m.lathe(red,[(.92,.77),(.94,3.87),(.89,8.21),(.81,11.6),(.78,14.71)],n,x,top=True)
        for s in [-1,1]:
            m.lathe(red,[(.54,-2),(.52,6.05),(.43,10.05)],n,x,s*4.83,top=True)
            m.lathe(dark,[(.58,-2),(.56,.86)],n,x,s*4.83)
            m.block(dark,x,4.83*s,10,1.41,1.63,.15)
        for h in [2.1,8.67]:
            m.block(red,x,0,h,.61,11.94,.62)
        for h in [11,13.96]:
            m.lathe(dark,[(.94,h),(.94,h+.25),(.79,h+.29)],n,x)
    m.part="Lintel and tablet"
    m.block(red,0,0,10.71,16.91,.67,.93)
    m.block(red,0,0,11.52,.94,.67,3.16)
    m.block(red,0,0,14.28,20.46,1.34,.67)
    for s in [-1,1]:
        m.block(gold,0,s*.46,11.72,1.69,.24,2.61)
        m.block(dark,0,s*.58,11.81,1.53,.13,2.41)
        if m.near:
            for j in range(4):
                m.block(gold,0,s*.67,12.17+j*.49,.46,.11,.15)
    m.part="Upswept roof"
    count=[30,12,6][m.lod]
    def beam(width,base,depth,rise):
        return [[(x*width,y,base+rise*x**4+z) for y,z in [(-depth,0),(depth,0),(depth,.52),(-depth,.52)]]
                for x in [2*i/count-1 for i in range(count+1)]]
    m.loft(red,beam(11.71,14.75,.88,1.04),top=True,bottom=True)
    m.loft(copper,beam(12.08,15.26,1.17,1.05),top=True,bottom=True)
    m.loft(dark,beam(12,15.71,.31,.51),top=True,bottom=True)


def lotus(m):
    marble=paint("Pentelic marble","#eeebe4","limestone",3.1,lit=.23)
    rim=paint("Petal edges","#fffdf4","concrete",4,lit=.35)
    shade=paint("Shell soffits","#baafa1","concrete",6,lit=.15)
    pool=paint("Reflecting ponds","#3b878a","metal",34,metal=.51,crown=.12)
    glass=paint("Entry doors","#5e797b","panes",4,glow=.31)
    n=[72,36,18][m.lod]
    m.part="Nine pools and approach paths"
    m.lathe(shade,[(50.3,-2.9),(50.3,.49),(28,.49),(26,1.32)],n,top=True)
    m.lathe(glass,[(20.1,1.31),(20.1,8.85),(15,12)],n,top=True)
    for i in range(9):
        a=tau*i/9
        def p(r,t,z):
            return polar(r,a,-.01+z,-t*sin(a),t*cos(a))
        for j in range(10):
            def edge(k):
                return (i+k*.082+.091)*tau/9
            m.face(pool,polar(31,edge(j),.63),polar(48,edge(j),.63),
                   polar(48,edge(j+1),.63),polar(31,edge(j+1),.63))
        m.block(marble,*p(37,0,.5),22.65,4.11,.61,a)
        if m.near:
            for j in range(7):
                m.block(shade,*p(45.71+j*.66,0,.46),.7,4.2,.74-j*.113,a)
    # Nine inner petals, nine outer shells and nine low entrance leaves.
    # The outer shell of each rank folds back to its own ridge.
    for rank,(base,tip,height,width,sweep) in enumerate([(19,32.7,9.64,9,0),(21.62,11.68,24.8,7.73,2.3),(13.8,2.15,34.3,5.66,4.45)]):
        m.part=["Entry canopies","Outer whorl","Inner whorl"][rank]
        rows=[15,7,4][m.lod]
        cols=[10,6,4][m.lod]
        for j in range(9):
            a=(j+.5*(rank==1))*tau/9
            def leaf(t,u,h=0):
                side=(1.008-t**2.15)*width
                r=base+(tip-base)*t+sweep*sin(pi*t)
                z=1.28+(height-1.28)*t
                if rank==0:
                    z=1.08+(height-1.08)*sin(t*1.44)-3.45*u*u*(1-t)
                    r=base+(tip-base)*t
                    side=width*(1-.82*t*t)
                else:
                    r+=(1-u*u)*side*.43
                    z-=side*u*u*.11
                return polar(r,a,z+h,-u*side*sin(a),u*side*cos(a))
            for i in range(rows):
                t,f=i/rows,(i+1)/rows
                for c in range(cols):
                    u,v=2*c/cols-1,2*(c+1)/cols-1
                    pts=[leaf(t,u),leaf(t,v),leaf(f,v),leaf(f,u)]
                    if rank==0:
                        pts.reverse()
                    m.face(marble,*pts)
                    if not m.far:
                        m.face(shade,*[(x,y,z-.21) for x,y,z in reversed(pts)])
                if m.near:
                    for u in [-1,0,1]:
                        m.rod(rim,leaf(t,u,.019),leaf(f,u,.019),.127,n=5)
            if rank==0:
                for s in [-1,1]:
                    m.rod(marble,leaf(0,s),leaf(.86,s),.59,.19,n=7)


MODELS={"toji":toji,"great-torii":torii,"lotus-temple":lotus}
