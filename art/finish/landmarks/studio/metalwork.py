"""Observation decks. Local Z is measured from the survey point in metres."""
from math import cos, sin, pi, tau
from build import paint, polar, ring


def materials():
    return (paint("Warm concrete", "#cfc8bb", "concrete", 8, lit=.052),
            paint("White steel", "#e2e3e0", "metal", 6, metal=.23, lit=.2),
            paint("Glass", "#405566", "metal", 6, metal=.68, crown=.085),
            paint("Graphite", "#495157", "metal", 6, metal=.42),
            paint("Edge lights", "#e0dbcb", "metal", 6, glow=.64, group=1),
            paint("Aviation red", "#ba4734", "metal", 6, metal=.14, lit=.19))


def deck(m, glass, alloy, r, lo, top, bands, out=0):
    """Wrap a glazed gallery around a flared or cylindrical frame."""
    n = [bands, max(12, bands//2), 10][m.lod]
    rows=[ring(r,lo,n),ring(r+out,top,n)]
    if m.far:
        m.strip(glass,*rows)
        return
    # A few occupied bays behind the mullions, in the landmark lamp group.
    windows=paint("Gallery light","#bcac8a","panes",4.5,glow=.56)
    low,high=rows
    for i in range(n):
        lit=((i*11+int(lo))%17)<6
        m.face(windows if lit else glass,low[i-1],low[i],high[i],high[i-1])
    if m.near:
        for i in range(n):
            a = tau*i/n
            m.rod(alloy, polar(r+.027,a,lo), polar(r+out+.027,a,top), .087, n=4)


def rail(m, mat, r, z, n=48):
    if not m.near:
        return
    for y in (z+.49,z+1.03):
        m.lathe(mat, [(r,y-.035),(r,y+.044)], n)
    for x,y,_ in ring(r,0,n):
        m.block(mat,x,y,z,.09,.09,1.04,bottom=False)


def antenna(m, mats, levels, bands=0):
    _,white,_,dark,bright,red=mats
    m.part = "Transmission mast"
    n = [16,8,5][m.lod]
    for i,((z,r),(h,r1)) in enumerate(zip(levels,levels[1:])):
        steps = bands if i==0 and bands else 1
        for j in range(steps):
            def line(t):
                return r+(r1-r)*t, z+(h-z)*t
            m.lathe(red if j%2 else white, [line(j/steps),line((j+1)/steps)], n, top=i==len(levels)-2 and j==steps-1)
        if m.far or i==len(levels)-2:
            continue
        m.lathe(dark, [(r1,h-1.7),(r1+.77,h-1.2),(r1+.77,h-.38),(r1,h)], n)
        m.lathe(bright, [(r1+.8,h-.64),(r1+.8,h-.38)], n)
        if m.near:
            for x,y,_ in ring(r1+.11,0,8):
                m.block(white,x,y,z,.16,.16,h-z)


def needle(m):
    mats=materials()
    concrete,white,glass,dark,light,_=mats
    n=[64,28,12][m.lod]
    m.part="Pavilion"
    m.lathe(concrete,[(19,-3),(19,.8),(12,1.6)],n,top=True)
    deck(m,glass,white,12,1.5,7,44,3)
    m.lathe(white,[(15,7),(16,7.4),(16,7.9),(10,9.3),(0,9.3)],n)
    m.part="Three pairs of hourglass legs"
    m.lathe(dark,[(4.34,0),(4.34,138)],max(6,n//2))
    steps=[22,10,4][m.lod]
    for j in range(3):
        a=j*tau/3
        def leg(t,side):
            r=5.25+26*(t-.575)**2+3.8*t**6
            return polar(r,a,1+138*t,-side*(.94+3.2*(1-t)**3)*sin(a),side*(.94+3.2*(1-t)**3)*cos(a))
        for side in (-1,1):
            rails=[]
            for i in range(steps+1):
                t=i/steps
                x,y,z=leg(t,side)
                w=.49+.32*abs(2*t-1)
                rails.append([polar(u,a,z,x-v*sin(a),y+v*cos(a)) for u,v in [(-1.02,-w),(1.02,-w),(1.02,w),(-1.02,w)]])
            m.loft(white,rails)
            if m.near:
                for i in range(steps):
                    p,q=leg(i/steps,side),leg((i+1)/steps,side)
                    m.rod(light,polar(1.03,a,p[2],p[0],p[1]),polar(1.03,a,q[2],q[0],q[1]),.078,n=4)
        if not m.far:
            for i in range(2,19):
                m.rod(white,leg(i/19,1),leg(i/19,-1),.17,n=4)
            b=a+pi/3
            for v in [-.69,.69]:
                x,y,_=polar(4.5,b,0,-v*sin(b),v*cos(b))
                m.block(white,x,y,6,.23,.23,132,b)
    m.part="Lower service floor"
    m.lathe(white,[(5.7,26),(8.7,27.3),(8.7,30.4),(5.7,31)],n)
    m.lathe(glass,[(8.76,27.6),(8.76,29.83)],n)
    m.part="Saucer and observation levels"
    m.lathe(white,[(5.1,128.2),(8,131.7),(16.9,136),(19.3,137.6),(19.3,138.4),(14.3,139.3)],n)
    deck(m,glass,white,14.32,139.27,144.45,60,2.5)
    m.lathe(light,[(16.85,144),(17.25,144.54),(17.25,145.08)],n)
    deck(m,glass,white,17.25,145.08,149.87,60,1.57)
    m.lathe(white,[(18.82,149.87),(20.82,150.38),(20.82,151.07),(14.1,151.29)],n)
    deck(m,glass,white,14.1,151.28,156.1,56,-1.32)
    m.lathe(white,[(12.75,156.1),(19.4,156.55),(19.4,157.24),(13.5,158.9),(5.3,161.3),(2.6,161.3)],n)
    m.lathe(light,[(19.42,156.65),(19.42,157.13)],n)
    rail(m,white,20.12,151.1)
    if m.near:
        for i in range(48):
            a=i*tau/48
            m.rod(dark,polar(5.1,a,161.38),polar(19.4,a,157.29),.063,n=4)
            m.rod(white,polar(7.8,a,131.45),polar(19.23,a,137.49),.135,n=4)
    antenna(m,mats,[(161.2,2.78),(166,2.22),(169.6,1.43),(173,.65),(184.4,.13)])


def cn(m):
    mats=materials()
    stone,white,glass,dark,light,red=mats
    n=[64,28,12][m.lod]
    m.part="Y section and elevator slots"
    # Three tapering, deeply incised buttresses. Never fill the space between them.
    m.lathe(glass,[(11,-2),(6.45,335)],n)
    for i in range(3):
        a=i*tau/3
        floors=[(-3,28.7,9.9),(22,23.8,9.45),(116,17.7,7.3),(265,11.3,5.4),(333,9.6,4.7)]
        rows=[]
        for z,r,w in floors:
            rows.append([polar(u,a,z,-v*sin(a),v*cos(a)) for u,v in [(1,-w*.9),(r-3,-w),(r,-w*.46),(r,w*.46),(r-3,w),(1,w*.9)]])
        m.loft(stone,rows)
        if m.far:
            continue
        for j in range(len(rows)-1):
            for k in (2,3):
                p,q=rows[j][k],rows[j+1][k]
                m.rod(light,p,q,.178,n=4)
                if m.near:
                    for t in [.25,.5,.75]:
                        def on(row):
                            return tuple(x+(y-x)*t for x,y in zip(row[2],row[3]))
                        m.rod(white,on(rows[j]),on(rows[j+1]),.115,n=4)
        for s in [-1,1]:
            b=a+pi/3
            m.rod(dark,polar(11,b+s*.06,0),polar(6.5,b+s*.1,332),.53,n=5)
    m.part="Radome and glass galleries"
    m.lathe(stone,[(9,326),(16.6,330),(21.8,332),(22.7,335.7),(22.7,341),(21.2,342)],n)
    for z,h,r in [(332,.7,21.9),(339.5,.68,22.84),(342,1.3,22),(346,1.35,22.15),(351,1.3,22.32),(355.6,.85,21.15)]:
        m.lathe(light if z in [332,346,355.6] else white,[(r,z),(r,z+h),(r-1.3,z+h)],n)
    for low,high,r in [(341.5,346,21.3),(347.2,351,21.7),(352,356,21.32)]:
        deck(m,glass,dark,r,low,high,72,.36)
    m.lathe(white,[(21.3,355.95),(20.4,359),(18.7,363),(16.2,365),(9.2,367)],n)
    m.lathe(stone,[(8.55,365),(5.45,440),(5.45,451)],n//2)
    m.lathe(dark,[(5.48,436),(8.6,443),(8.6,445.6)],n)
    deck(m,glass,white,8.6,445.5,448.5,36)
    m.lathe(white,[(8.7,448.5),(8.7,449.4),(6.8,454),(5,457)],n)
    m.lathe(light,[(8.65,443),(8.65,443.9)],n)
    rail(m,dark,21.87,356)
    if not m.far:
        for j in range(18):
            a=tau*j/18
            m.rod(white,polar(8.63,a,443),polar(6.8,a,454),.115,n=4)
        for z in (338,342,351,366,376,396,416,449):
            r=22.99 if z<356 else 9-(z-366)*.034
            m.lathe(red if z==416 else dark,[(r,z),(r,z+.33)],n)
    antenna(m,mats,[(456,5.5),(480,4.34),(499,3.16),(512,2.7),(533,1.67),(553.33,.42)],5)


def auckland(m):
    mats=materials()
    concrete,white,glass,dark,glow,red=mats
    n=[56,24,10][m.lod]
    m.part="Raked fins and concrete shaft"
    m.lathe(concrete,[(7.2,-2),(6.2,145),(6.2,220)],n)
    for j in range(8):
        a=j*tau/8
        def fin(z,r,w):
            return [polar(u,a,z,-v*sin(a),v*cos(a)) for u,v in [(4,-w),(r,-w*.6),(r,w*.6),(4,w)]]
        m.loft(concrete,[fin(-3,15,1.49),fin(96,7.38,1.15),fin(147,7.13,.86),fin(168,12.8,.88)])
        if not m.far:
            m.rod(glow,polar(7,a,145),polar(13,a,169),.16,n=4)
    m.part="Main pod and Sky Deck"
    m.lathe(concrete,[(9,156),(14.7,172),(16.1,175),(16.1,180)],n)
    for z in (176,180.5,185.3,190.1,194.9):
        r=16+(z-176)*.166
        deck(m,glass,dark,r,z,z+4.1,48,.58)
        m.lathe(glow if z>183 else white,[(r+.71,z+4),(r+.71,z+4.84)],n)
    m.lathe(white,[(20,198.9),(20,199.7),(13.5,200.4),(9,202.3),(7,202.4)],n)
    m.lathe(dark,[(7,201),(7,217),(10,219)],n)
    deck(m,glass,white,10,219,222,32,-1.1)
    m.lathe(glow,[(9,222),(9,222.78),(4.4,225)],n)
    rail(m,white,19.1,199.8)
    if not m.far:
        for h in [202,206,209,212,215]:
            m.lathe(white,[(6.98,h),(9.2,h),(9.2,h+.5),(6.9,h+.5)],n)
    antenna(m,mats,[(224,4.56),(245,4),(261,3),(296,2.53),(314,1.1),(328,.25)],5)


def berlin(m):
    mats=materials()
    concrete,white,glass,dark,light,red=mats
    plate=paint("Pressed stainless facets","#bdc5c9","metal",4,metal=.79,lit=.17)
    n=[64,32,12][m.lod]
    m.part="Shaft and service galleries"
    m.lathe(concrete,[(8.1,-3),(6.4,96),(4.7,196),(4,247)],n)
    for h,r in [(188,6.4),(191,6.2),(235,7.22),(239,6.77),(254,6.3),(260,6.3)]:
        m.lathe(dark,[(r-.9,h),(r,h+1),(r,h+1.8),(4,h+2)],n)
        rail(m,white,r,h+1.61,24)
    m.part="Faceted sphere and revolving restaurant"
    levels=[32,16,8][m.lod]
    for i in range(levels):
        t0=(i/levels-.5)*pi
        t1=((i+1)/levels-.5)*pi
        a,b=ring(16*cos(t0),207+16*sin(t0),n),ring(16*cos(t1),207+16*sin(t1),n)
        if not m.near:
            m.strip(plate,a,b)
            continue
        for j in range(n):
            centre=polar(16.24*cos((t0+t1)/2),(j-.5)*tau/n,207+16.24*sin((t0+t1)/2))
            p=[a[j-1],a[j],b[j],b[j-1]]
            for k in range(4):
                m.face(plate,p[k-1],p[k],centre)
    for low in (203,207):
        deck(m,glass,white,16.31,low,low+3,68)
        m.lathe(light,[(16.33,low+3),(16.33,low+3.37)],n)
    antenna(m,mats,[(221,4.7),(261,3.62),(304,2.52),(346,1.66),(368,.41)])
    for z,r,h in [(266,3.74,9),(283,3.21,9),(305,2.6,10),(326,2.22,9),(345,1.81,8),(360,1,5)]:
        m.lathe(red,[(r,z),(r*.94,z+h)],n//2)


def cairo(m):
    mats=materials()
    concrete,white,glass,dark,light,red=mats
    stone=paint("Granite lattice","#d3b99b","granite",6,lit=.29)
    core=paint("Shadow inside petals","#645240","louvres",5,lit=.12)
    m.part="Granite plinth"
    n=[64,24,12][m.lod]
    m.lathe(stone,[(12,-2),(12,4),(10,6),(9.4,11)],n)
    deck(m,glass,stone,10.2,5,10.5,48)
    m.part="Lotus trellis"
    m.lathe(core,[(8,10),(6,68),(6,124),(9,147)],n)
    if m.far:
        m.lathe(stone,[(10,10),(7.4,64),(7.4,120),(11.85,147)],n)
    else:
        # Staggered half-bays meet exactly on each diamond.
        def vertex(i,j):
            z=10+136*j/32
            r=7.45+2.44*max(0,1-j/13)**2+4.76*max(0,(j-23)/9)**2
            return polar(r,(i+.5*(j%2))*tau/14,z)
        for j in range(32):
            for i in range(14):
                for s in [0,1]:
                    m.rod(stone,vertex(i,j),vertex(i+s-(1-j%2),j+1),.35 if j<25 else .44,n=6 if m.near else 3)
                if m.near and j%2==1:
                    p=vertex(i,j)
                    m.lathe(stone,[(.52,p[2]-.53),(.51,p[2]+.5)],6,p[0],p[1])
    m.part="Crown and observation ring"
    m.lathe(stone,[(12.1,145),(12.6,146.8),(12.6,148.3),(10.7,149)],n)
    deck(m,glass,white,10.7,149,153.7,52)
    m.lathe(light,[(11.8,153.7),(11.8,154.43),(6.2,154.43)],n)
    rail(m,stone,11.52,154.4)
    m.lathe(concrete,[(6.2,154),(5,158.6),(2.8,161)],n)
    antenna(m,mats,[(160,2.8),(165,2.6),(170,1.2),(184,.6),(187,.16)],3)


def lift(m):
    m.part="Panoramic lift"
    enamel=paint("Ochre enamel","#d69b33","metal",3,metal=.34,lit=.58)
    window=paint("Lift glazing","#9aafb1","panes",3,glow=.78)
    if m.far:
        m.block(enamel,4.95,0,0,1.48,1.68,3.4)
        return
    m.block(enamel,4.95,0,0,1.48,1.68,1.14)
    m.block(window,4.95,0,1.14,1.39,1.61,1.81)
    m.block(enamel,4.95,0,2.95,1.48,1.68,.45)
    if m.near:
        for side in (-1,1):
            m.block(enamel,5.62,side*.76,.98,.13,.12,2.14)
            m.block(enamel,4.28,side*.76,.98,.14,.12,2.14)


MODELS={"space-needle":needle,"needle-lift":lift,"cn-tower":cn,"sky-tower":auckland,"fernsehturm":berlin,"cairo-tower":cairo}
