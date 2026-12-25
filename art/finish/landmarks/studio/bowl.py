"""Green Point. A lifting saddle roof around a rectangular bowl, in real metres."""
from math import cos, sin, tau, copysign
from build import paint, polar


def stadium(m):
    veil=paint("Fibreglass veil","#dcdad6","cloth",6,lit=.27)
    clear=paint("Roof glazing","#85989b","metal",6,metal=.48,crown=.26)
    deck=paint("White roof","#ebebe6","cloth",8,lit=.18)
    ribs=paint("Radial trusses","#b8bcbd","metal",6,metal=.21,lit=.33)
    bright=paint("Floodlights","#e8f2ff","metal",4,glow=1.28,group=1)
    grey=paint("Concourses","#9a9994","concrete",7,lit=.14)
    shadow=paint("Inset gates","#43484b","louvres",5)
    seating=[paint("Seating "+str(i),color,"seats",6,lit=.16) for i,color in enumerate(["#a5b2b7","#91a6ad","#a4b3b4","#b8bcb7"])]
    lawn=paint("Pitch","#729349","pitch",20,crown=.33)
    stripe=paint("White lines","#e7e6dc","plain",7,crown=.36)
    n=[144,72,28][m.lod]
    def shape(a,b,h,power=1,curve=0):
        def pow1(t):
            return copysign(abs(t)**power,t)
        return [(a*pow1(cos(t)),b*pow1(sin(t)),h+curve*cos(t)**2) for t in [i*tau/n for i in range(n)]]
    m.part="Fabric and glazing"
    rim=shape(139.8,131,38.5,.96,8.4)
    shoulder=shape(137,128.5,40.4,.96,7.6)
    truss=shape(105,87,41,.82,5.5)
    hole=shape(91,71,40.2,.74,4.4)
    m.loft(grey,[shape(119,110,-7),shape(122,114,5)])
    m.loft(veil,[shape(122,114,5),shape(134,125,25),rim])
    if not m.far:
        gates=shape(121.4,113.2,0)
        for i in range(0,n,2 if m.near else 1):
            x,y,_=gates[i]
            m.block(shadow,x,y,-.6,2.46,8.6,5.47,tau*i/n)
            if m.near:
                m.block(ribs,x,y,4.66,4.1,9.5,.29,tau*i/n)
    m.strip(ribs,rim,shoulder)
    m.strip(deck,shoulder,truss)
    m.strip(clear,truss,hole)
    m.strip(bright,hole,shape(91,71,38.8,.74,4.4))
    m.strip(grey,shape(91,71,38.8,.74,4.4),shape(137,128,37.21,.96,7.6))
    m.part="Bowl"
    m.face(lawn,*shape(70,48,2,.54))
    tiers=[(70,48,2.4,94,72,13.2),(94,72,15.1,103,82,20.1),(103,82,22.5,121,104,34.8)]
    for j,(a,b,z,c,d,h) in enumerate(tiers):
        p=shape(a,b,z,.54+j*.094)
        q=shape(c,d,h,.634+j*.094)
        m.strip(shadow,p,shape(a,b,z-1.93,.54+j*.094))
        for i in range(n):
            m.face(seating[(i//4+j)%4],p[i-1],q[i-1],q[i],p[i])
            if i%3==0 and m.near:
                m.rod(grey,p[i],q[i],.51,n=4)
            if i%6==0 and not m.far:
                x,y,_=q[i]
                m.block(shadow,x*.982,y*.982,h-1.43,2.62,2.62,1.3,i*tau/n)
    if m.far:
        return
    m.part="Radial trusses"
    for i in range(0,n,2 if m.near else 1):
        m.rod(ribs,shoulder[i],truss[i],.27,n=4)
        m.rod(ribs,truss[i],hole[i],.22,n=4)
        if m.near:
            x,y,z=hole[i]
            m.rod(bright,(x,y,z-.43),(x*.98,y*.98,z-.42),.52,n=4)
            m.rod(ribs,shoulder[i],truss[i-1],.11,n=4)
            m.rod(ribs,shoulder[i],truss[(i+1)%n],.11,n=4)
            m.rod(ribs,rim[i],(rim[i][0]*.957,rim[i][1]*.957,24.5),.13,n=4)
            m.rod(ribs,(rim[i][0]*.957,rim[i][1]*.957,24.5),(rim[i][0]*.874,rim[i][1]*.872,3.7),.13,n=4)
    for h in [5.7,15.4,24.93]:
        r=122.11+.6*(h-5)
        m.strip(ribs,shape(r,114.11+.55*(h-5),h),shape(r+.15,114.25+.55*(h-5),h+.24))
    m.part="Pitch markings and goals"
    def line(x,y,u,v,w=.19):
        m.block(stripe,x,y,2.05,u+w,v+w,.048,bottom=False)
    for side in (-1,1):
        line(side*52.5,0,0,68)
        line(0,side*34,105,0)
        for end,w in [(36,40.32),(47,18.32)]:
            line(side*end,0,0,w)
            for sign in (-1,1):
                line(side*(52.5+end)/2,sign*w/2,52.5-end,0)
        for s in [-1,1]:
            m.rod(stripe,(side*52.5,3.66*s,2),(side*52.5,3.66*s,4.44),.107)
        m.rod(stripe,(side*52.5,-3.66,4.44),(side*52.5,3.66,4.44),.107)
        m.lathe(stripe,[(.31,2.05),(.31,2.11)],9,side*41.5,0,top=True)
    line(0,0,0,68)
    for i in range(36):
        m.rod(stripe,polar(9.15,tau*i/36,2.11),polar(9.15,tau*(i+1)/36,2.11),.108,n=4)
