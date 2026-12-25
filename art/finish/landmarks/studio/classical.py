"""Silhouettes through the Greek peristyle and the five passages of the Berlin gate."""
from math import sin, cos, tau, pi
from build import paint, ring, polar
from mall import column, palette, pediment


def parthenon(m):
    warm=paint("Pentelic marble","#d1b487","ashlar",5,lit=.16)
    pale=paint("Replacement course","#e6d7b8","limestone",5,lit=.22)
    floor=paint("Stylobate","#b7a588","ashlar",6,lit=.1)
    shade=paint("Cella","#918168","ashlar",4,lit=.1)
    m.part="Crepidoma"
    for j in range(3):
        m.block(floor,0,0,-4+j*1.72,72-j*1.03,34-j*1.03,1.74,bottom=False)
    m.part="Forty-six Doric columns"
    xs=[(i-8)*4.2 for i in range(17)]
    ys=[(j-3.5)*4.09 for j in range(8)]
    for i,x in enumerate(xs):
        for j,y in enumerate(ys):
            if i not in (0,16) and j not in (0,7):
                continue
            if (j==0 and i in (6,8,9)) or (j==7 and i==10):
                height={6:2.3,8:4.1,9:1.24,10:3.68}[i]
                m.lathe(warm,[(.97,1.15),(.89,1.16+height)],10,x,y,top=True)
                continue
            column(m,warm if (i+j)%6 else pale,x,y,1.14,11.61,.962,True)
            if m.near:
                for z in [2.88,4.73,6.61,8.52]:
                    r=.985-.014*(z-1.25)
                    m.lathe(floor,[(r,z),(r,z+.046)],16,x,y)
    if m.far:
        for side in [-1,1]:
            m.block(warm,side*33.6,0,11.6,2.55,31.17,3.93)
            m.block(pale,side*33.6,0,15.49,2.03,12.2,1.54)
            m.block(shade,0,side*10.51,1.15,50,1.48,5.5)
            for end in [-1,1]:
                m.block(warm,end*23.5,14.3*side,11.6,21,2.3,2.92)
        return
    m.part="Broken cella and inner colonnade"
    for side in (-1,1):
        m.block(floor,0,10.51*side,1.15,51,1.18,1.19)
        for i in range(-11,12):
            height=1.1+7.76*(abs(i)/11)**2+.52*sin(i*1.62+side)
            m.block(warm if i%3 else pale,i*2.07,10.51*side,2.33,2.055,1.19,height)
        for j in range(6):
            y=(j-2.5)*3.61
            column(m,pale,26.45*side,y,1.16,10.81,.78)
        for j in (-1,1):
            m.block(warm,side*22.9,j*6.73,1.16,1.5,7.11,9.12)
        m.block(pale,side*22.9,0,9.69,1.65,19.66,1.37)
        for i in range(9):
            x=-18+i*4.1
            z=1.18+.56*((i*37)%7)
            m.lathe(shade,[(.74,1.1),(.7,z)],10,x,6.8*side,top=True)
    m.part="Triglyphs and metopes"
    for s in [-1,1]:
        for i in range(16):
            if (s<0 and 4<=i<=9) or (s>0 and 8<=i<=10):
                continue
            x=xs[i]+2.1
            m.block(warm,x,14.3*s,11.6,4.22,1.9,2.46)
            m.block(pale,x,14.3*s,14.03,4.22,2.42,.55)
            if m.near:
                for dx in (-1.57,.53):
                    m.block(floor,x+dx,s*15.28,12.66,.83,.2,1.25)
                    for u in [-.28,0,.28]:
                        m.block(pale,x+dx+u,s*15.4,12.69,.16,.19,1.19)
        m.block(warm,33.6*s,0,11.6,2.12,30.6,2.51)
        m.block(pale,33.6*s,0,14.11,2.71,31.44,.51)
        # The middle of the eastern pediment has fallen.
        for d in [-1,1]:
            length=7.94 if s>0 else 15.61
            a=(s*33.61,d*15.62,14.72)
            b=(s*33.61,d*(15.62-length),14.72+length*.176)
            m.rod(pale,a,b,.39,n=5)
            if s<0:
                m.face(warm,a,b,(s*33.61,0,14.58))
                m.face(warm,b,a,(s*33.61,0,14.58))
    if m.near:
        for j in range(49):
            m.block(floor,16.4*sin(71*j),5.2*sin(32*j),1.15,1.09+.27*cos(j),.75,.21+.22*(j%3),j*.76)


def quadriga(m):
    bronze=paint("Verdigris","#59877a","metal",3,metal=.24,lit=.39)
    m.part="Quadriga"
    m.block(bronze,0,-.56,21.18,3,2.53,.52)
    if m.far:
        m.block(bronze,0,0,21.66,5.5,3.66,1.75)
        m.rod(bronze,(0,-1,21.65),(0,-1,25.9),.47,.19,n=5)
        return
    # The horses face local north, towards Pariser Platz. Curved backs,
    # arched necks, knees at different phases and the bridles remain separate.
    def body(x,y,z,w,d,h):
        m.loft(bronze,[[(x+w*cos(a)*cos(t),y+d*sin(a)*cos(t),z+h*sin(t))
                        for a in [k*tau/9 for k in range(9)]] for t in [-pi/2,-.91,-.29,.39,1,pi/2]])
    for j in range(4):
        x=(j-1.5)*1.5
        body(x,1.36,22.71,.48,1.29,.59)
        body(x,2.27,23.27,.38,.53,.84)
        body(x,2.7,23.93,.29,.56,.29)
        body(x,3.09,23.7,.23,.31,.25)
        for s in [-1,1]:
            m.rod(bronze,(x+s*.16,2.44,24.02),(x+s*.18,2.38,24.44),.11,.018,n=5)
            for b in [-1,1]:
                r=.48*sin(j*2.81+s*1.73+b)
                hip=(x+s*.27,1.38+b*.74,22.74)
                knee=(x+s*.3,1.38+b*.92+r,21.92+max(0,r*.59))
                hoof=(x+s*.31,1.28+b*.97+r*1.46,21.17+max(0,r*.72))
                m.rod(bronze,hip,knee,.21,.146,n=6)
                m.rod(bronze,knee,hoof,.133,.103,n=5)
            if m.near:
                m.rod(bronze,(x+s*.23,2.81,23.72),(s*.31,-.9,23.42),.039,n=4)
        m.rod(bronze,(x,.38,22.89),(x+.16,-.42,21.73),.214,.086)
    m.rod(bronze,(-3.24,.45,22.16),(3.24,.45,22.16),.087)
    for s in [-1,1]:
        for j in range(16):
            def wheel(a):
                return (s*1.28,-.81+.8*cos(a),21.98+.8*sin(a))
            m.rod(bronze,wheel(j*pi/8),wheel((j+1)*pi/8),.084,n=4)
            if j%2==0:
                m.rod(bronze,(s*1.28,-.81,21.98),wheel(j*pi/8),.053,n=4)
        m.rod(bronze,(s*.16,-1,23.64),(s*1.6,-1.65,24.9),.42,.09,n=6)
    m.lathe(bronze,[(.63,21.33),(.31,23.23),(.48,23.73),(.18,24.18),(.25,24.44),(.1,24.68)],9,0,-1,top=True)
    m.rod(bronze,(.62,-.81,21.73),(.62,-.81,26),.072)
    m.rod(bronze,(-.01,-.81,25.69),(1.25,-.81,25.69),.095)


def gate(m):
    marble,trim,stone,roof,shadow,glass=palette()
    warm=paint("Elbe sandstone","#c6ab83","limestone",5,lit=.26)
    m.part="Five passages"
    m.block(stone,0,0,-1.8,35,12.8,2.09,bottom=False)
    for x in [-15.2,-9.38,-3.56,3.56,9.38,15.2]:
        m.block(warm,x,0,.22,1.47,8.88,13.71)
        for s in [-1,1]:
            column(m,warm,x,4.76*s,.22,14.44,.91,True)
            if m.near:
                for k in range(5):
                    m.block(stone,x,(k-2)*1.61,8.2,1.54,1.26,3.66)
    m.part="Entablature"
    for w,d,z,h,mat in [(33,11.55,13.87,2.61,warm),(34.2,12.84,16.48,.8,trim),
                        (31.74,10.28,17.25,2.19,warm),(32.3,10.93,19.4,.39,trim),
                        (12.79,11.7,19.78,1.43,stone)]:
        m.block(mat,0,0,z,w,d,h)
    for s in [-1,1]:
        if m.near:
            for i in range(27):
                m.block(stone,(i-13)*1.19,s*5.81,15.19,.47,.48,1.23)
                m.block(trim,(i-13)*1.19,s*5.25,17.64,.91,.29,1.39)
        m.part="Guardhouses"
        x=25.1*s
        m.block(stone,x,0,-2.7,16.8,15.5,3.48,bottom=False)
        m.block(warm,x,0,.74,13.08,9.2,8.7)
        for side in [-1,1]:
            for i in range(6):
                column(m,marble,x+(i-2.5)*2.79,side*6.47,.71,9.43,.48)
            m.block(shadow,x,side*4.65,.7,2.68,.23,5.68)
        m.block(warm,x,0,9.29,16.68,14.74,1.56)
        pediment(m,roof,x,0,10.82,17,15.2,3)
    quadriga(m)


MODELS={"brandenburg-gate":gate,"parthenon":parthenon}
