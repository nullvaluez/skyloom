"""The two wings of Casa Rosada and the west stair at Teotihuacán."""
from math import cos, sin, pi
from build import paint
from arches import arch
from mall import column, pediment


def rosada(m):
    plaster=paint("Rose limewash","#d98d7d","limestone",5,lit=.21)
    pale=paint("Balustrades","#efc3a9","limestone",4,lit=.32)
    brick=paint("Pink quoins","#ad6653","ashlar",4,lit=.12)
    dark=paint("Loggia shadow","#6c4137","plain")
    panes=paint("Glazing","#a7a998","panes",5,glow=.46)
    slate=paint("Mansards","#576269","metal",4,metal=.19,lit=.08)
    copper=paint("Ironwork","#494b44","metal",4,metal=.28,lit=.1)
    m.part="Courtyards"
    m.block(brick,0,0,-6,107,78,6.57,bottom=False)
    for x in [-45.4,0,45.4]:
        m.block(plaster,x,-3.25,0,15.4,71.5,19)
        m.block(slate,x,-3.25,19,15.58,71.86,.47)
    for s in [-1,1]:
        m.block(plaster,0,s*25,0,103.7,20,18.2)
        m.block(slate,0,s*25,18.2,104,20.6,.73)
    m.block(plaster,0,-36,0,100,7,18.3)
    m.part="Central entrance"
    arch(m,plaster,pale,0,37.61,0,5.45,9.46,22.8,19.01,6.47)
    arch(m,brick,pale,0,35.34,0,4.95,9.02,20.44,16.57,3.7)
    m.block(dark,0,35.19,.41,10.2,.29,14.19)
    m.block(panes,0,35.39,1.29,8.88,.16,9.45)
    m.block(pale,0,40.89,15.5,19.54,.77,.69)
    m.block(pale,0,40.89,21.46,19.54,.77,.45)
    if not m.far:
        for sign in [-1,1]:
            for x in [6.08,8.63]:
                column(m,pale,sign*x,40.97,.32,15.6,.51)
                column(m,pale,sign*x,40.97,16.1,21.54,.39)
        for x in [-3.39,0,3.39]:
            m.block(brick,x,40.92,16.56,2.81,.39,4)
            m.block(panes,x,41.15,16.87,2.19,.35,3.4)
            m.block(pale,x,41.21,16.57,2.78,.64,.35)
        if m.near:
            for j in range(-12,13):
                m.block(copper,j*.39,39.47,.42,.071,.1,7.47)
            for z in [1.4,6.24,7.86]:
                m.block(copper,0,39.47,z,9.85,.14,.14)
            for j in range(-10,11):
                m.block(pale,j*.85,40.98,22.12,.34,.68,.71)
    m.block(pale,0,37,22.77,19.82,8.1,.72)
    pediment(m,plaster,0,37,23.49,19.85,8.18,3.52)
    for s in [-1,1]:
        m.part="Arcaded wing" if s<0 else "Balconies"
        x=s*30.91
        m.block(dark,x,34.92,1.57,42,.43,16.84)
        m.block(brick,x,36,-3,43,7,4.63)
        for h in [7.3,13,18.8]:
            m.block(pale,x,36,h,43.15,7.85,.57)
        for j in range(9):
            u=x+(j-4)*4.6
            for floor,z in enumerate([1.6,7.85,13.51]):
                m.block(panes,u,35.31,z+.51,2.61,.28,3.77)
                if m.far:
                    continue
                if floor==0 or (s<0 and floor==1):
                    arch(m,plaster,pale,u,38,z,1.65,3.25,5.68,4.62,1.61)
                else:
                    m.block(plaster,u-1.98,37.57,z,.91,4.8,5.66)
                    m.block(plaster,u,38.5,z+4.6,4.64,2.29,1.12)
                    if m.near:
                        column(m,pale,u-1.99,40,z,z+4.93,.31)
                        m.block(copper,u,40.18,z+1.17,4.53,.14,.12)
                        for d in range(8):
                            m.block(pale,u-1.63+d*.47,40.17,z,.16,.26,1.17)
            if m.near:
                m.block(pale,u,39,19.37,3.71,.67,1.09)
                m.block(brick,u,39.31,19.57,3.08,.23,.65)
        for t in [-1,1]:
            q=x+t*17.39
            m.block(plaster,q,30.38,0,9,18,20)
            m.block(pale,q,30.4,19.5,9.91,19,.85)
            m.loft(slate,[[(q+a*w,30.4+b*d,z) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
                          for w,d,z in [(4.78,9.21,20.26),(3.08,6.82,24.76)]],top=True)
            if not m.far:
                for h in [1.88,8.22,13.9]:
                    for dx in [-1.84,1.84]:
                        m.block(panes,q+dx,39.44,h,1.94,.32,3.92)
                        m.block(pale,q+dx,39.67,h+3.83,2.79,.84,.41)
        if not m.far:
            for j in range(14):
                for z in [2.2,8,13.89]:
                    m.block(panes,s*53.19,j*5.15-34,z,.16,2.18,3.85)
            for i in range(22):
                for z in [2.2,8,13.89]:
                    m.block(panes,s*(i+.5)*2.24,-39.55,z,1.45,.22,3.85)
    m.part="Roof lanterns"
    for x in [-27,27]:
        m.block(pale,x,-23,18.9,27,12,.78)
        m.block(slate,x,-23,19.6,26.6,11.5,.53)
        if m.near:
            for j in range(11):
                m.block(panes,x-11+2.2*j,-23,20.1,1.95,10.7,.27)
    m.rod(copper,(0,33,24.56),(0,33,31.83),.087,n=5)
    blue=paint("Blue cloth","#69b8df","cloth",3,lit=.42)
    white=paint("White cloth","#f6f1df","cloth",3,lit=.5)
    if not m.far:
        for i in range(3):
            for j in range(8):
                def corner(t,h):
                    return (t*.59,33+.32*sin(.92*t),31.8-.91*h-.064*t)
                points=[corner(j,i),corner(j+1,i),corner(j+1,i+1),corner(j,i+1)]
                m.face(white if i==1 else blue,*points)
                m.face(white if i==1 else blue,*reversed(points))
        gold=paint("Sun","#f5bf45","plain")
        m.block(gold,2.36,33.03,30.02,.53,.23,.51)


def sun(m):
    # The building sits on a DEM mound. Match the surrounding plain and carry
    # the batter below it so all four elevations meet the drawn terrain.
    colors=["#796952","#8f795f","#9e886e","#917d63","#ac9676"]
    stone=[paint("Volcanic masonry "+str(i),c,"ashlar",4.5,lit=.045) for i,c in enumerate(colors)]
    ledge=paint("Repaired edges","#b19a79","ashlar",4.6,lit=.08)
    m.part="Five sloping platforms"
    platforms=[(-10,0,124,112),(0,17,112,85),(17,33,78.3,56),(33,49,49.3,34.2),(49,60,29.1,18.1),(60,65,15.73,10.3)]
    for tier,(z,top,a,b) in enumerate(platforms):
        for i in range(4):
            angle=pi*i/2
            def p(t,r,h):
                return (r*cos(angle)-t*r*sin(angle),r*sin(angle)+t*r*cos(angle),h)
            cols,rows=([30,7,1][m.lod],[7,2,1][m.lod])
            for j in range(cols):
                l,r=2*j/cols-1,2*(j+1)/cols-1
                def point(t,q):
                    height=z+(top-z)*q
                    k=a+(b-a)*q
                    if m.near:
                        k+=.24*sin(103*t+5.87*q)*sin(pi*q)*(1-abs(t))
                    return p(t,k,height)
                for h in range(rows):
                    mat=stone[1+int((1+sin(32*j+2.5*h+i*4)) * 1.49)]
                    m.face(mat,point(l,h/rows),point(r,h/rows),point(r,(h+1)/rows),point(l,(h+1)/rows))
                inner=platforms[tier+1][2] if tier+1<len(platforms) else 0
                m.face(stone[3],p(l,b,top),p(r,b,top),p(r,inner,top),p(l,inner,top))
    m.part="Western projection and stair"
    for j,(bottom,top,a,b) in enumerate([(0,17,131,105),(17,33,100,68),(33,49,66,39),(49,60,37,20),(60,65,19,10)]):
        width=[17,14,11,8,6][j]
        count=[round((top-bottom)*3.7),6,1][m.lod]
        for t in range(count):
            x=-a+(a-b)*t/count
            dx=(a-b)/count
            z=bottom+(top-bottom)*t/count
            dz=(top-bottom)/count
            if m.near:
                m.face(stone[t%3],(x,width,z),(x,-width,z),(x,-width,z+dz),(x,width,z+dz))
                m.face(ledge,(x,-width,z+dz),(x+dx,-width,z+dz),(x+dx,width,z+dz),(x,width,z+dz))
            else:
                m.face(stone[2],(x,width,z),(x,-width,z),(x+dx,-width,z+dz),(x+dx,width,z+dz))
        # Flank walls return under the landings between the stepped flights.
        runout=[6.1,13.43,6.12,4.85,3.9][j]
        m.block(stone[0],-b+runout/2,0,bottom-7,runout,2*width,top-bottom+6.99,bottom=False)
        for s in [-1,1]:
            y=s*width
            for offset in [0,s*1.73]:
                pts=[(-a,y+offset,bottom-8),(-b,y+offset,bottom-8),(-b,y+offset,top+.82),(-a,y+offset,bottom+.82)]
                m.face(stone[2],*pts)
                m.face(stone[2],*reversed(pts))
            m.rod(ledge,(-a,y,bottom+.73),(-b,y,top+.73),.91,n=4)
            m.rod(ledge,(-a,y*.47,bottom+.36),(-b,y*.47,top+.36),.46,n=4)


MODELS={"casa-rosada":rosada,"pyramid-sun":sun}
