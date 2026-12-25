"""Three Asian skylines. The glazed surfaces use the city's actual window shader."""
from math import cos, sin, tau, pi
from build import paint, polar, ring
from metalwork import antenna, deck, materials, rail


def wall(name, tint, facade, seed, base, high, floors, bay):
    return paint(name, tint, "metal", 8, facade=facade, seed=seed, base=base,
                 storey=(high-base)/floors, floors=floors, bay=bay)


def pearl(m):
    mats=materials()
    stone, white, glass, dark, light, red=mats
    ruby=paint("Rose glass","#9b425b","metal",5,metal=.69,crown=.44)
    pink=paint("Pearl facets","#cc7387","metal",4,metal=.63,crown=.36)
    champagne=paint("Ring lattice","#dbbf9d","metal",5,metal=.31,lit=.32)
    n=[60,28,12][m.lod]
    m.part="Exhibition hall"
    m.lathe(stone,[(43,-3),(43,5),(35.5,7.8)],n)
    deck(m,glass,white,35.5,7.7,12,60)
    m.lathe(white,[(38,11.9),(38,13.1),(30,15),(18,17.7),(0,18)],n)
    m.part="Tripod and three lift shafts"
    for i in range(3):
        a=tau*i/3
        x,y,_=polar(9.1,a,0)
        m.lathe(stone,[(4.4,0),(4.4,289)],n//2,x,y)
        m.rod(white,polar(47.5,a,-3),polar(10,a,87),4.85,3.84,n//2)
        if not m.far:
            for j in [-1,1]:
                m.rod(light,polar(13.27,a+j*.084,17),polar(13.27,a+j*.084,272),.21,n=5)
            for z in [115,141,166,190,215,240,259]:
                m.rod(dark,polar(9.1,a,z),polar(9.1,a+tau/3,z),1.6,n=6)
    shaft=wall("Lift lobby","#567487","curtain",93,120,260,35,3)
    m.lathe(shaft,[(6.9,110),(6.9,275)],n//2)
    def sphere(centre,radius,sides,rows,lined):
        for i in range(rows):
            a,b=pi*((i/rows)-.5),pi*(((i+1)/rows)-.5)
            bottom=ring(radius*cos(a),centre+radius*sin(a),sides)
            top=ring(radius*cos(b),centre+radius*sin(b),sides)
            for j in range(sides):
                color=ruby if (i+j//3)%4 else pink
                m.face(color,bottom[j-1],bottom[j],top[j],top[j-1])
            if lined and 0<i<rows:
                r=radius*cos(a)
                m.lathe(champagne,[(r+.06,centre+radius*sin(a)-.097),(r+.06,centre+radius*sin(a)+.097)],sides)
        if lined:
            for j in range(0,sides,2):
                a=tau*j/sides
                for i in range(2,rows-2):
                    def p(t):
                        return polar((radius+.069)*cos(t),a,centre+(radius+.069)*sin(t))
                    m.rod(champagne,p(pi*(i/rows-.5)),p(pi*((i+1)/rows-.5)),.115,n=4)
    for j,(z,r) in enumerate([(98,25),(274,22.5),(350,8)]):
        m.part=["Lower pearl","Upper pearl","Space capsule"][j]
        sphere(z,r,n if j<2 else n//2,[18,10,6][m.lod],m.near and j<2)
        m.lathe(white,[(r+.6,z-3.2),(r+.6,z-2.38),(r,z-2.38)],n)
        deck(m,glass,dark,r+.24,z-2.38,z+1.72,n)
        m.lathe(light,[(r+.33,z+1.68),(r+.33,z+2.34)],n)
        if j<2 and m.near:
            rail(m,white,r+.59,z-2.38)
    m.part="Five suspended hotel pods"
    for i in range(5):
        z=127.2+22.95*i
        sphere(z,9.2,n//2,[10,6,4][m.lod],False)
        m.lathe(light,[(9.26,z-.39),(9.26,z+.39)],n//2)
    m.part="Three podium pearls"
    for j in range(3):
        a=j*tau/3
        x,y,_=polar(40.6,a,0)
        m.lathe(ruby,[(6.4,9),(8,12),(8.8,15),(8.25,18),(6.27,21),(1.9,23.3)],n//2,x,y,top=True)
        m.lathe(light,[(8.93,14),(8.93,14.6)],n//2,x,y)
    m.part="Upper support"
    m.lathe(white,[(9.5,291),(6.7,300),(4.2,347)],n//2)
    for z in [297,300,304,309]:
        m.lathe(dark,[(8.3,z),(9.8,z+.98),(9.8,z+1.52),(6.3,z+1.52)],n//2)
    antenna(m,mats,[(355,4.4),(392,2.9),(426,1.93),(456,.76),(468,.24)],7)


def taipei(m):
    mats=materials()
    concrete,white,glass,dark,light,_=mats
    green=paint("Jade mullions","#609592","metal",5,metal=.38,lit=.17)
    pale=paint("Recessed sunshades","#afd0bf","metal",5,metal=.27,lit=.11)
    gold=paint("Fortune coins","#d1a461","metal",3,metal=.45,lit=.48)
    m.part="Stepped base and corner pylons"
    def plan(r,z,cut):
        return [(u*cos(a)-v*sin(a),u*sin(a)+v*cos(a),z)
                for a in [0,pi/2,pi,pi*1.5] for u,v in [(r-cut,-r),(r,-r+cut)]]
    # Retail wings to the north and west. The lower entrance pushes out
    # towards the plaza and has a glass canopy on a pair of steel fans.
    mall=wall("Retail fronts","#819495","curtain",74,-3,29,6,3.64)
    for x,y,w,d,h in [(-34,65,108,65,33),(-63,0,52,65,25)]:
        m.block(mall,x,y,-4,w,d,h+4,bottom=False)
        m.block(pale,x,y,h,w+1.2,d+1.2,.82)
        m.block(dark,x,y,h+.81,w-2,d-2,.25)
        if not m.far:
            for i in range(1,6):
                m.block(green,x,y,h*i/6,w+.83,d+.83,.73,bottom=False)
            for j in [-1,1]:
                m.block(pale,x+j*w*.32,y,h+1.02,14,20,2.22)
                for i in range(6):
                    m.block(green,x+j*w*.32,y+3*i-7.5,h+3.24,13.56,1.2,.36)
    m.block(green,-35,0,-4,7,64,29,bottom=False)
    m.block(glass,-40,58,34,42,36,5)
    for s in range(4):
        a=s*pi/2
        m.block(pale,*polar(31.82,a,1),3.9,59,1.4,a)
        for j in range(1,20):
            h=j*4.26
            if m.near:
                m.block(green,*polar(33.1-.107*h,a,h),1.06,54-.188*h,.23,a)
    if not m.far:
        for j in range(-6,7):
            m.block(pale,j*2.19,-37.1,8.34,.18,11.38,.39)
        m.block(glass,0,-37.1,8.24,27,11.2,.23)
        for x in [-10,10]:
            for s in [-1,1]:
                m.rod(green,(x,-38,0),(x+s*3,-41,8.42),.26,n=6)
    m.part="Tapered base and corner pylons"
    m.loft(wall("Plinth glass","#6c9c98","curtain",157,-4,94,24,3.1),
           [plan(33.3,-4,5.1),plan(22.9,94,3)],top=True)
    for a in [pi*.25,pi*.75,pi*1.25,pi*1.75]:
        m.rod(green,polar(43.2,a,-4),polar(30,a,96),2.65,1.8,5)
    if not m.far:
        for i in range(4):
            a=i*pi/2
            x,y,_=polar(25.56,a,0)
            # Relief coin with an open square centre on the main setback.
            for j in range(24):
                def coin(r,t):
                    return polar(26.4,a,79.4+r*sin(t),-r*cos(t)*sin(a),r*cos(t)*cos(a))
                m.rod(gold,coin(6.4,j*tau/24),coin(6.4,(j+1)*tau/24),.48,n=5)
            for s in [-1,1]:
                m.block(gold,x-2.45*s*sin(a),y+2.45*s*cos(a),76.77,2,.48,5.21,a)
                m.block(gold,x,y,79.4+2.46*s,2,5.38,.43,a)
    for i in range(8):
        z=94+36.75*i
        m.part=f"Bamboo section {i+1}"
        shell=wall("Teal vision glass","#638e8c","owtc",34+i*17,z,z+34,8,2.98)
        m.loft(shell,[plan(22.05,z,3.1),plan(26.64,z+34,3.1)])
        m.loft(green,[plan(26.64,z+34,3.1),plan(27.01,z+36.35,3.1),plan(22.05,z+36.75,3.1)])
        m.strip(light,plan(26.97,z+35.33,3.1),plan(27.04,z+35.8,3.1))
        for side in range(4):
            a=pi*side/2
            def post(r,t,h):
                return polar(r,a,z+h,-t*sin(a),t*cos(a))
            if not m.far:
                for s in [-1,1]:
                    m.rod(pale,post(22.25,s*18.84,0),post(26.81,s*23.41,34.2),.58,n=4)
                    m.rod(green,post(26.5,s*21.77,29),post(29.23,s*23.96,36.85),1.5,.9,5)
                if m.near:
                    for j in range(-6,7):
                        m.rod(green,post(22.13,j*2.86,0),post(26.75,j*3.52,34.1),.116,n=4)
                    # Curled ornamental brackets under each projecting cornice.
                    for s in [-1,1]:
                        for j in range(15):
                            def curl(t):
                                r=2.19-.074*t
                                return post(28.1,s*(20.6+r*cos(.53*t)),32.59+r*sin(.53*t))
                            m.rod(pale,curl(j),curl(j+1),.32,n=5)
                    for j in range(1,8):
                        h=4.25*j
                        r=22.16+.135*h
                        m.rod(green,post(r,-r+3,h),post(r,r-3,h),.165,n=4)
    m.part="Lantern"
    m.face(dark,*plan(22.06,388,3.1))
    for j,(z,top,r) in enumerate([(388,405,17.6),(405,426,12.5),(426,440,9.6),(440,448,6.85)]):
        m.loft(wall("Crown glass","#86aea8","curtain",51+j,z,top,round((top-z)/4),2.75),
               [plan(r,z,1.5),plan(r+.84,top,1.5)])
        m.loft(green,[plan(r+1,top-.7,1.5),plan(r+1,top+.25,1.5)],top=True)
    antenna(m,mats,[(448,4.64),(459,3.7),(476,2.3),(498,1.15),(508,.16)])


def seoul(m):
    mats=materials()
    stone,white,glass,dark,light,red=mats
    n=[48,24,10][m.lod]
    m.part="Lower pavilion"
    m.lathe(stone,[(14,-8),(14,4),(10,9)],n,top=True)
    deck(m,glass,white,10,8.5,12,36,1.66)
    m.lathe(white,[(12,12),(12,13),(5.4,13.2)],n)
    m.part="Concrete spine"
    m.lathe(stone,[(6.7,11),(5.5,32),(4.4,90),(5.7,132)],n)
    if m.near:
        for i in range(12):
            a=i*tau/12
            m.rod(white,polar(6.72,a,11),polar(5.52,a,32),.14,n=5)
            m.rod(white,polar(5.52,a,32),polar(4.46,a,90),.14,n=5)
    m.part="Observation galleries"
    m.lathe(white,[(4.45,89),(9.4,95),(11.7,97.3),(11.7,100),(8,101)],n)
    for z,r in [(100,8.5),(107.4,8.7),(115,11.6),(120,11.5),(126,9.5)]:
        deck(m,glass,dark,r,z,z+4.4,48,.21)
        m.lathe(white,[(r+.21,z+4.4),(r+1.1,z+4.6),(r+1.1,z+5.5),(5.1,z+5.7)],n)
        m.lathe(light,[(r+1.14,z+4.79),(r+1.14,z+5.15)],n)
    rail(m,white,12.1,125.52)
    m.lathe(dark,[(5.4,130),(5.35,152)],n)
    for z in range(132,153,4):
        m.lathe(white,[(5.3,z),(7.9,z+.16),(7.9,z+.66),(5.3,z+.9)],n)
    antenna(m,mats,[(152,3.63),(199,2.23),(219,1.65),(228,.81),(237,.18)],7)


MODELS={"oriental-pearl":pearl,"taipei-101":taipei,"n-seoul":seoul}
