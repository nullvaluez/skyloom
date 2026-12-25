"""The monuments of Washington and Buenos Aires. Z is local ground-relative height."""
from math import cos, sin, pi, tau
from build import paint, polar, ring


def palette():
    return (paint("Marble","#ece5d7","limestone",4,lit=.19),
            paint("Cornice","#f3ecdf","limestone",4,lit=.37),
            paint("Foundation","#b9b4a8","ashlar",5,lit=.12),
            paint("Pale bronze roof","#67766f","metal",6,metal=.19,lit=.08),
            paint("Recess","#484342","plain",lit=.04),
            paint("Deep windows","#65584e","panes",4,glow=.68))


def column(m, mat, x, y, bottom, top, r, grooves=False):
    h=top-bottom
    if not m.near:
        m.lathe(mat,[(r,bottom),(.88*r,top)],4 if m.far else 7,x,y)
        return
    if grooves:
        rows=[]
        for z,radius in [(bottom,r),(bottom+.32*h,r*.976),(top-.96*r,.84*r)]:
            rows.append([polar(radius*(.947 if j%2 else 1),tau*j/32,z,x,y) for j in range(32)])
        m.loft(mat,rows)
    else:
        m.lathe(mat,[(r,bottom),(.86*r,top-.95*r)],9,x,y)
    m.lathe(mat,[(r*1.23,bottom),(r*1.23,bottom+.27*r),(r,bottom+.48*r)],9,x,y)
    m.lathe(mat,[(r*.86,top-r),(r,top-.92*r),(.92*r,top-.63*r),(r*1.22,top-.29*r)],9,x,y)
    m.block(mat,x,y,top-.32*r,r*2.59,r*2.59,r*.34)


def stairs(m, mat, x, y, z, width, depth, rise, count, sign=1):
    steps=count if m.near else 4 if not m.far else 1
    for i in range(steps):
        t=(i+.5)/steps
        m.block(mat,x,y+sign*depth*(1-t),z,width,depth/steps+.005,rise*(i+1)/steps,bottom=False)


def pediment(m,mat,x,y,z,w,d,h):
    m.block(mat,x,y,z,w,d,.61)
    for s in [-1,1]:
        side=y+s*d/2
        pts=[(x-w/2,side,z+.6),(x+w/2,side,z+.6),(x,side,z+h)]
        m.face(mat,*(pts if s<0 else reversed(pts)))
        if m.near:
            for p in [pts[0],pts[1]]:
                m.rod(mat,p,pts[2],.36,n=6)
    for s in [-1,1]:
        pts=[(x,y-d/2,z+h),(x+s*w*.5,y-d/2,z+.6),(x+s*w*.5,y+d/2,z+.6),(x,y+d/2,z+h)]
        m.face(mat,*(pts if s>0 else reversed(pts)))


def portico(m, mats, x, y, z, w, h, sign, count):
    marble,trim,stone,roof,shadow,glass=mats
    m.block(stone,x,y,z-1,w,6.3,1)
    for i in range(count):
        column(m,marble,x+(w-2.4)*(i/(count-1)-.5),y+sign*2,z,z+h,.69)
    m.block(trim,x,y,z+h,w+.4,6.9,1.3)
    pediment(m,marble,x,y,z+h+1.3,w+1,7,w*.149)


def capitol(m):
    mats=palette()
    marble,trim,stone,roof,shadow,glass=mats
    n=[72,36,16][m.lod]
    copper=paint("Statue patina","#455651","metal",4,metal=.18,lit=.42)
    for x,w,d,h in [(0,56,45,25),(-76,76,57,22.5),(76,76,57,22.5)]:
        m.part={0:"Central pavilion",-76:"Senate wing",76:"House wing"}[x]
        m.block(stone,x,0,-15,w+3,d+3,21,bottom=False)
        m.block(marble,x,0,5.9,w,d,h-6)
        m.block(trim,x,0,5.8,w+1.6,d+1.6,.81)
        m.block(trim,x,0,h-1.2,w+1.6,d+1.6,1.24)
        m.block(roof,x,0,h,w-.45,d-.45,.36)
        if x:
            m.block(trim,x,0,h+.35,41,32,1.7)
            m.block(roof,x,0,h+2.04,38,29,.55)
            if m.near:
                for j in range(-5,6):
                    m.block(glass,x+2.72*j,0,h+2.61,2.24,18,.28)
        for s in [-1,1]:
            portico(m,mats,x,s*(d*.5+2.72),7.2 if not x else 6.3,32 if not x else 36,13.4,s,10)
            stairs(m,marble,x,s*(d*.5+4.7),-1.7,29,15.8,9 if not x else 8,28,s)
            if m.far:
                continue
            for j in range(17 if x else 13):
                a=x+(j-(8 if x else 6))*4.2
                for z in [2,7.4,14.25]:
                    m.block(glass,a,s*(d*.5+.02),z,1.91,.16,2.65 if z==2 else 4.5)
                    if m.near:
                        m.block(trim,a,s*(d*.5+.12),z-.25,2.57,.56,.32)
                        m.block(trim,a,s*(d*.5+.12),z+(2.65 if z==2 else 4.5),2.49,.44,.26)
                        m.block(trim,a,s*(d*.5+.12),z,.095,.15,4.4 if z!=2 else 2.6)
                if m.near:
                    column(m,marble,a+1.76,s*(d*.5+1.25),6.4,h-1.17,.49)
            if x:
                for j in range(-6,7):
                    column(m,marble,x+37.94*(1 if x>0 else -1),j*4.17,6.4,h-1.12,.56)
            if m.near:
                for j in range(int(w/1.42)):
                    m.block(marble,x-w/2+1+j*1.42,s*(d*.5-.22),h,.37,.52,1.24)
                m.block(trim,x,s*(d*.5-.22),h+1.14,w,.78,.31)
    for s in [-1,1]:
        m.block(marble,33*s,0,-11,11.2,33,31,bottom=False)
        m.block(roof,33*s,0,20,11.2,33,.74)
    m.part="Cast iron drum"
    m.lathe(marble,[(21.6,24),(21.6,30),(18.4,31.66),(14.3,31.75),(14.3,51)],n)
    m.lathe(trim,[(16.4,31),(18,32),(18,33.1),(14,33.1)],n)
    m.lathe(trim,[(14,45.2),(17.87,45.2),(17.87,46.9),(18.4,47.4),(18.4,48.15),
                  (15.8,48.3),(15.8,52),(16.3,52.4),(16.3,53.1),(14.6,53.2)],n)
    if not m.far:
        for i in range(36):
            a=i*tau/36
            column(m,marble,*polar(16.2,a,33.1)[:2],33.1,45.29,.64)
            for r,z,h,w in [(14.26,34.4,7.6,1.73),(15.77,49,2.11,1.42)]:
                m.block(glass,*polar(r,a+pi/36,z),.33,w,h,a+pi/36)
    m.part="Ribbed dome"
    rows=[16,8,4][m.lod]
    def shell(t):
        return 14.96*cos(t*1.365),53+18.7*sin(t*1.365)
    m.lathe(marble,[shell(i/rows) for i in range(rows+1)],n,top=True)
    if not m.far:
        for i in range(36 if m.near else 18):
            a=i*tau/(36 if m.near else 18)
            for j in range(rows):
                def rib(t):
                    r,z=shell(t)
                    return polar(r+.09,a,z)
                m.rod(trim,rib(j/rows),rib((j+1)/rows),.23,n=4)
    m.part="Lantern and finial"
    m.lathe(trim,[(3.45,70),(4,71),(4,72),(2.18,72),(2.18,76),(3.42,76.4),
                  (3.42,77),(2.72,78),(1.86,79),(1.67,81),(1.2,82.1)],n//2,top=True)
    for x,y,_ in ring(3,0,12):
        column(m,trim,x,y,71.9,76.53,.27)
    m.lathe(copper,[(1.04,82),(.82,83.8),(.57,85.18),(.87,86.1),(.42,86.51),(.51,87.13),(.1,88)],12 if m.near else 6,top=True)
    m.rod(copper,(1.1,0,82),(.89,0,86.6),.11,n=5)


def lincoln(m):
    marble,trim,stone,roof,shadow,glass=palette()
    m.part="Terraces and east steps"
    for j in range(4):
        m.block(stone,0,0,-8+j*2.9,60-1.1*j,40-j,2.92,bottom=False)
    stairs(m,marble,0,18,-7,34,29,10.72,50)
    m.block(marble,0,0,3.53,56.3,36.7,1.05)
    m.part="Doric colonnade"
    for i in range(12):
        for j in range(8):
            if i in (0,11) or j in (0,7):
                column(m,marble,(i-5.5)*4.73,(j-3.5)*4.76,4.53,18.08,1.14,True)
    m.part="Memorial chamber"
    m.block(marble,0,-2.2,4.43,42.8,22.4,13.79)
    m.block(shadow,0,9.07,4.46,35,.2,12.1)
    for x in [-18,-13,-8,8,13,18]:
        column(m,trim,x,10.4,4.5,18,.94,True)
    m.part="Stepped attic and skylight"
    for w,d,z,h,mat in [(54.97,36.4,18,2.6,marble),(56,37.1,20.56,1,trim),(54,35,21.56,2.1,marble),
                        (55,36,23.66,.9,trim),(49.3,31,24.53,2.9,marble),(50,31.8,27.41,.7,trim),
                        (44,26,28.11,1,roof),(39,22,29.11,.78,stone)]:
        m.block(mat,0,0,z,w,d,h)
    if m.near:
        for side in [-1,1]:
            for j in range(-16,17):
                m.block(trim,j*1.56,side*17.58,21.8,1.1,.39,1.42)
                m.block(stone,j*1.56,side*15.56,25.14,.56,.33,1.72)
            for j in range(78):
                m.block(trim,-26.1+.68*j,side*18.26,20.08,.33,.52,.53)
        for j in range(-8,9):
            m.block(glass,j*2.2,0,29.91,1.97,15,.09)


def jefferson(m):
    mats=palette()
    marble,trim,stone,roof,shadow,glass=mats
    n=[72,32,16][m.lod]
    m.part="Plinth and portico"
    m.lathe(stone,[(34,-6),(34,.42),(29.4,.42),(29.4,2.7),(24.3,2.73),(24.3,8.4),(18,8.4)],n,top=True)
    stairs(m,trim,0,22,-2.1,27,19,10.5,43)
    portico(m,mats,0,20.4,8.24,30,14.54,1,8)
    m.part="Ionic ring"
    m.lathe(shadow,[(15.68,8.2),(15.68,23.5)],n)
    for j in range(26):
        a=pi/2+.76+j*(tau-1.52)/25
        column(m,marble,*polar(21.41,a,8.3)[:2],8.36,22.8,.86,True)
        column(m,stone,*polar(16.94,a,8.3)[:2],8.36,22.8,.63)
    m.part="Copper dome"
    m.lathe(trim,[(16,22.74),(22.9,22.77),(22.9,25.2),(23.44,25.6),(23.44,26.4),
                  (18.85,26.58),(18.85,29.07),(19.56,29.07),(19.56,29.72)],n)
    steps=[14,7,3][m.lod]
    def arc(t):
        return 19.64*cos(t*pi*.487),29.7+9.3*sin(t*pi*.487)
    m.lathe(roof,[arc(i/steps) for i in range(steps+1)],n,top=True)
    if m.near:
        for j in range(48):
            def rib(t):
                r,z=arc(t)
                return polar(r,tau*j/48,z+.057)
            for i in range(steps):
                m.rod(stone,rib(i/steps),rib((i+1)/steps),.051,n=4)


def obelisk(m, dc):
    marble,trim,stone,roof,shadow,glass=palette()
    w,b,z,h=(16.8,10.51,152.4,169.3) if dc else (6.8,3.82,60,67.5)
    def square(t):
        r=(w+(b-w)*max(0,t/z))/2
        return [(-r,-r,t),(r,-r,t),(r,r,t),(-r,r,t)]
    m.part="Stone shaft"
    m.strip(stone,square(-3),square(46 if dc else 1.1))
    m.strip(marble,square(46 if dc else 1.1),square(z))
    m.strip(trim,square(z),[(0,0,h)]*4)
    m.block(stone,0,0,-1.8,w+2.3,w+2.3,2.03,bottom=False)
    if not m.far:
        for i in range(4):
            a=i*pi/2
            for t in [-1.63,1.63] if dc else [0]:
                m.block(shadow,*polar(b/2+.061,a,z-2.3,-t*sin(a),t*cos(a)),.24,1.09 if dc else .67,1.24,a)
            if i==0 or (not dc and i==1):
                m.block(shadow,*polar(w*.498,a,.22),.32,1.92,3.36,a)
    if not dc:
        if m.near:
            m.part="Base and lettering panels"
            for i in range(3):
                m.block(trim,0,0,.2+i*.21,9.5-i*.7,9.5-i*.7,.24)
            for j in range(4):
                a=tau*j/4
                for k in range(6):
                    m.block(stone,*polar(3.184+.005*k,a,9.47-k*.27),.09,1.76-.16*(k%3),.084,a)
        return
    if m.far:
        return
    m.part="Ring of fifty flags"
    red=paint("Flag red","#984148","cloth",2)
    blue=paint("Flag blue","#324378","cloth",2)
    for i in range(50):
        x,y,_=polar(38.4,tau*i/50,0)
        m.rod(stone,(x,y,-2),(x,y,7.64),.062,n=5)
        count=13 if m.near else 3
        for j in range(count):
            def at(u,v):
                return (x+2.36*u,y+.21*sin(6.4*u+.71*i)*u,7.52-1.28*v-.22*u+.071*sin(7*u+i))
            for k in range(4 if m.near else 1):
                step=.25 if m.near else 1
                pts=[at(k*step,j/count),at((k+1)*step,j/count),at((k+1)*step,(j+1)/count),at(k*step,(j+1)/count)]
                mat=blue if m.near and j<7 and k<2 else trim if j%2 else red
                m.face(mat,*pts)
                m.face(mat,*reversed(pts))


MODELS={"us-capitol":capitol,"lincoln-memorial":lincoln,"jefferson-memorial":jefferson,
        "washington-monument":lambda m: obelisk(m,True),"obelisco":lambda m: obelisk(m,False)}
