"""Load-bearing masonry, recessed galleries and vaults. Dimensions are in metres."""
from math import sin, cos, tau, pi
from build import paint, polar, ring
from mall import column


def arch(m, skin, trim, x, y, z, r, spring, height, width, depth):
    """Two jambs joined by a barrel vault, open all the way through."""
    thick=width/2-r
    for side in [-1,1]:
        m.block(skin,x+side*(r+thick/2),y,z,thick,depth,height,bottom=False)
    n=[24,12,6][m.lod]
    for i in range(n):
        def pt(j,d,k=0):
            return (x-(r+k)*cos(pi*j/n), y+d, z+spring+(r+k)*sin(pi*j/n))
        for s in [-1,1]:
            a,b=pt(i,s*depth/2),pt(i+1,s*depth/2)
            row=[a,b,(b[0],b[1],z+height),(a[0],a[1],z+height)]
            m.face(skin,*(row if s<0 else reversed(row)))
            if m.near:
                m.rod(trim,pt(i,s*depth/2,.22),pt(i+1,s*depth/2,.22),.28,n=6)
        m.face(trim,pt(i,-depth/2),pt(i,depth/2),pt(i+1,depth/2),pt(i+1,-depth/2))
    m.block(skin,x,y,z+height-.05,width,depth,.14)


def dome(m, skin, seam, x, y, z, radius, h, ribs, small=False):
    steps=([7,4,2] if small else [15,8,4])[m.lod]
    n=([16,10,5] if small else [64,32,12])[m.lod]
    def profile(t):
        return radius*cos(t*pi*.489),z+h*sin(t*pi*.489)
    m.lathe(skin,[profile(i/steps) for i in range(steps+1)],n,x,y,top=True)
    if m.near:
        for j in range(ribs):
            def at(t):
                r,a=profile(t)
                return polar(r+.045,j*tau/ribs,a+.046,x,y)
            for i in range(steps):
                m.rod(seam,at(i/steps),at((i+1)/steps),.055 if small else .118,n=4)


def india(m):
    stone=paint("Bharatpur sandstone","#c59b71","ashlar",5,lit=.16)
    red=paint("Red sandstone base","#9b6046","ashlar",5,lit=.21)
    warm=paint("Chhajja","#e0bc8a","limestone",4,lit=.32)
    recess=paint("Frieze recess","#85503d","ashlar",3,lit=.08)
    m.part="Triumphal arch"
    arch(m,stone,warm,0,0,-2,4.58,22,31.4,25,12.9)
    for sign in (-1,1):
        x=sign*8.96
        for w,d,z,h,mat in [(10.2,18,-3,4.23,red),(9.62,17.5,1.23,1.2,red),
                            (8.6,15.94,2.43,15.35,stone),(8.99,16.55,17.78,.66,warm),
                            (8.19,15.9,18.42,10.87,stone),(9.7,17.14,28.43,1.24,warm)]:
            m.block(mat,x,0,z,w,d,h)
        for s in [-1,1]:
            m.block(red,x,s*8.02,2.49,6.48,.29,13.72)
            m.block(stone,x,s*8.2,3.28,5.76,.21,12)
            m.block(warm,x,s*8.17,15.58,6.71,.49,.53)
            if m.near:
                for j in range(15):
                    m.block(recess,x,s*8.34,5+j*.614,4.06+.47*sin(j),.034,.048)
                for j in range(6):
                    m.block(warm,x-3.47+j*1.4,s*8.14,28.18,.48,.67,.54)
    m.part="Attic and shallow bowl"
    for z,h,w,d,mat in [(29.4,2.6,27,17,red),(32,1,28,18,warm),(33,3.9,23,13.67,stone),
                        (36.9,.61,24.13,14.37,warm),(37.51,1.16,18,11.9,stone),(38.67,.84,14,9,red)]:
        m.block(mat,0,0,z,w,d,h)
    m.lathe(stone,[(3.55,39.5),(3.55,40.1),(4.67,41.4),(4.67,42),(4.3,42),(2,40.65)],36 if m.near else 12,top=True)
    if not m.far:
        # Masonry capitals on either face.
        letters=[['111','010','010','010','111'],['101','111','111','111','101'],['110','101','101','101','110'],['111','010','010','010','111'],['010','101','111','101','101']]
        for s in [-1,1]:
            for i,glyph in enumerate(letters):
                for j,line in enumerate(glyph):
                    for k,p in enumerate(line):
                        if p=='1':
                            m.block(recess,-s*((i-2)*1.59+(k-1)*.36),6.87*s,35.64-j*.39,.375,.17,.399)


def mumbai(m):
    basalt=paint("Yellow basalt","#c09d70","ashlar",3,lit=.19)
    band=paint("Gujarat stonework","#dac397","limestone",2.6,lit=.29)
    shadow=paint("Perforated screens","#6e5339","ashlar",2)
    roof=paint("Cupolas","#867c69","metal",4,metal=.14,lit=.12)
    m.part="Harbour arch"
    arch(m,basalt,band,0,0,-2.3,6.8,14.67,23.5,21,17.42)
    for s in [-1,1]:
        x=s*15.98
        arch(m,basalt,band,x,0,-2.3,2.8,9.3,16.15,11.1,11.64)
        m.block(band,x,0,13.51,11.49,12.49,.81)
        for t in [-1,1]:
            if not m.far:
                for j in range(6):
                    m.block(basalt,x-4.43+j*1.74,6.06*t,14.21,.94,.57,1.28)
            for u in [9.17,20.71]:
                cx,cy=s*u,t*(8.61 if u<10 else 5.64)
                h=22.52 if u<10 else 15.59
                n=[12,8,5][m.lod]
                m.lathe(basalt,[(1.8,-2),(1.8,2.2),(1.52,3),(1.47,h-2.8),(2.18,h-2.26),
                                (2.18,h-1.99),(1.2,h-1.92),(1.2,h)],n,cx,cy,top=True)
                m.lathe(shadow,[(1.25,h-1.94),(1.25,h)],n,cx,cy)
                if not m.far:
                    for a,b,_ in ring(1.51,0,8,cx,cy):
                        column(m,band,a,b,h-1.94,h,.124)
                m.lathe(band,[(1.87,h),(2,h+.31),(1.59,h+.5)],n,cx,cy,top=True)
                dome(m,roof,band,cx,cy,h+.41,1.63,1.85,8,True)
                m.lathe(basalt,[(.27,h+2.2),(.047,h+3.45)],6,cx,cy,top=True)
    m.part="Bullion cornice"
    m.block(band,0,0,20.55,21.79,18.62,.88)
    m.block(basalt,0,0,21.42,20.32,17.21,1.68)
    m.block(band,0,0,23,20.55,17.52,.54)
    if not m.far:
        for side in [-1,1]:
            m.block(shadow,0,side*8.64,21.84,16,.29,.95)
            for i in range(-11,12):
                m.block(band,i*.687,side*8.82,21.78,.33,.31,1.18)
                m.block(basalt,i*.797,side*8.34,23.5,.42,.44,.91)
    dome(m,roof,band,0,0,23.45,7.75,2.47,24)


def hagia(m):
    lead=paint("Lead sheathing","#818984","metal",5,metal=.25,lit=.067)
    trim=paint("Lead joints","#adb2aa","metal",4,metal=.31,lit=.09)
    rose=paint("Ochre plaster","#c88266","limestone",6,lit=.26)
    stone=paint("Limestone piers","#d5b89b","ashlar",6,lit=.22)
    pale=paint("Pale marble","#e5d6b5","limestone",5,lit=.37)
    reveal=paint("Window reveals","#644239","ashlar",3,lit=.038)
    window=paint("Lantern glass","#a68655","panes",3,glow=.59)
    gold=paint("Gilded finials","#e0ad48","metal",3,metal=.45,lit=.89)
    def lantern(x,y,z,r,h,bays,mat,small=False):
        sides=([16,12,8] if small else [72,36,16])[m.lod]
        m.lathe(mat,[(r+1,z-1.33),(r+.93,z-.84),(r,z-.6),(r,z+3.33),(r+.5,z+3.51)],sides,x,y,top=True)
        if not m.far:
            for i in range(bays):
                a=tau*i/bays
                m.block(window,*polar(r-.018,a,z+.12,x,y),.24,1 if not small else .68,2.39,a)
                if m.near and not small:
                    m.block(pale,*polar(r+.09,a+pi/bays,z-.14,x,y),.46,.55,3.55,a+pi/bays)
        dome(m,lead,trim,x,y,z+3.48,r+.51,h,bays,small)
        if not m.far:
            m.lathe(gold,[(.51,z+h+3.29),(.48,z+h+3.96),(.18,z+h+4.2),(.1,z+h+5.4)],10,x,y,top=True)
    m.part="Nave and buttresses"
    m.block(rose,0,0,-8,77,66,30,bottom=False)
    m.block(lead,0,0,21.96,77.68,66.49,.89)
    m.block(stone,0,0,22.8,64.86,44.2,6.6)
    m.block(rose,0,0,26.6,37.9,37.4,12.53)
    m.block(stone,-43.13,0,-4,10,74,22.45)
    m.block(lead,-43.13,0,18.4,10.8,74.51,.52)
    for s in [-1,1]:
        for j in range(-4,5):
            x=j*8.03
            m.block(stone,x,32*s,-6,3,10.92,24.65)
            m.block(lead,x,32*s,18.63,3.2,11.28,.57)
            if m.far:
                continue
            for k in range(2):
                m.block(reveal,x+2.68+k*2.3,33.13*s,6,1.66,.42,7.64)
                m.block(window,x+2.68+k*2.3,33.34*s,6.34,1.05,.11,6.64)
                m.block(window,x+2.68+k*2.3,33.05*s,15.93,1.32,.32,3.78)
        for t in [-1,1]:
            x=16.26*t
            for j in range(3):
                h=39.2-7*j
                m.block(stone,x,s*(20.4+5*j),-1,6.69,6.14,h)
                m.block(lead,x,s*(20.4+5*j),h-1.07,7.11,6.73,.84)
            lantern(26*s,18.2*t,21.7,7.01,5.75,12,rose,True)
            if not m.far:
                lantern(31*s,26.6*t,18.5,5.12,4.33,10,stone,True)
        # Half domes run into the central nave. Their inner halves are occluded.
        lantern(s*18.9,0,25.66,15.32,10.28,28,rose)
        m.block(rose,0,s*19.35,24,25,3.11,6.1)
        if not m.far:
            for i in range(-6,7):
                for j in range(2):
                    m.block(window,i*1.71,s*19.1,31+j*3.56,.94,.24,2.46)
            for i in range(18):
                def p(t):
                    return (12.08*cos(pi*t/18),s*19.2,27.5+11.7*sin(pi*t/18))
                m.rod(stone,p(i),p(i+1),.88,n=6)
    m.part="Main ribbed dome"
    lantern(0,0,37.5,15.64,14.69,40,rose)
    m.part="Outer galleries"
    if not m.far:
        for j in range(8):
            dome(m,lead,trim,-43.42,8.46*j-29.61,18.73,4.12,2.91,6,True)
            m.block(reveal,-48.2,8.46*j-29.61,1,1.1,4.73,10.84)
            m.block(window,-48.81,8.46*j-29.61,6.74,.27,3.12,4.58)
    m.part="Eastern apse and blind arcades"
    m.lathe(rose,[(11.29,-5),(11.29,21.77),(10.72,24.2)], [24,14,8][m.lod],36.66,0,top=True)
    lantern(36.66,0,20.12,10.73,6.87,16,stone,True)
    for sign in [-1,1]:
        for j in range(4):
            y=sign*(11.9+6.33*j)
            m.block(stone,40.33,y,-5.7,7.84,2.23,23.74)
            m.block(lead,40.33,y,17.92,8.14,2.68,.46)
        if not m.far:
            for j in range(3):
                y=sign*(15.02+6.33*j)
                m.transform=lambda p:(39.16+p[1],y-p[0],p[2])
                arch(m,rose,pale,0,0,1,1.94,11.8,15.62,6.27,1.25)
                m.block(reveal,0,-.5,1,4,.41,12.6)
                for x in [-.88,.88]:
                    for z in [3.2,9.2]:
                        m.block(window,x,-.26,z,1.16,.13,3.81)
                m.transform=lambda p:p
            for z in (2.1,8.2,14.57,21.2):
                m.block(stone,38.49,sign*21.1,z,.98,23.82,.58)
    if not m.far:
        for z in (2.1,8.2,14.57,21.2):
            m.lathe(pale,[(11.42,z),(11.45,z+.38)],24,36.66,0)
        for j in range(11):
            a=pi*(j-5)/10
            for z in [4.61,11.46,17.41]:
                m.block(reveal,*polar(11.22,a,z,36.66),.46,1.71,4.23,a)
                m.block(window,*polar(11.49,a,z+.23,36.66),.16,1.12,3.41,a)
    m.part="Minaret terraces"
    for x,y,w,d,h in [(-46,-32,17,12,13),(-46,33,19,13,14),(36,-31,19,11,10),(42,35,26,11,12)]:
        m.block(stone,x,y,-6,w,d,h+6,bottom=False)
        m.block(lead,x,y,h,w+.45,d+.55,.65)
        if not m.far:
            for i in range(5):
                m.block(reveal,x+w*(i-2)/6,y+(1 if y>0 else -1)*d/2,3.3,1.68,.33,5.23)
    for i,(x,y) in enumerate([(-53.2,-33.3),(-53.85,39.1),(52.47,39.84),(43.66,-32.61)]):
        m.part="Minaret "+str(i+1)
        skin=rose if i==3 else pale
        h=72 if i<2 else 69.6
        r=2.81 if i<2 else 2.15
        count=[20,12,7][m.lod]
        m.lathe(skin,[(4.09,-6),(4.09,19),(3.9,23.7),(r,27),(r-.5,48),
                      (r+1,49.8),(r+1.13,50.8),(r+1.13,51.62),(r-.83,51.64),(r-.92,59)],count,x,y,top=True)
        m.lathe(lead,[(r-.5,58.51),(r-.5,59.21),(.27,h-1.7)],count,x,y)
        m.lathe(gold,[(.29,h-1.9),(.31,h-.78),(.05,h)],8,x,y,top=True)
        if m.far:
            continue
        for z in [25.78,47.77,49.49,51.43,58.33]:
            rad=r+1.17 if z==51.43 else r+.91 if z==49.49 else r-.33 if z>26 else r+.7
            m.lathe(stone,[(rad,z),(rad,z+.29)],count,x,y)
        if m.near:
            for a in range(20):
                px,py,_=polar(r+1.03,a*tau/20,0,x,y)
                m.rod(pale,(px,py,51.58),(px,py,52.71),.108,n=4)
            m.lathe(pale,[(r+1.11,52.62),(r+1.11,52.85)],count,x,y)


MODELS={"india-gate":india,"gateway-india":mumbai,"hagia-sophia":hagia}
