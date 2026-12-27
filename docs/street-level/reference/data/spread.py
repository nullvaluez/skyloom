import json, sys, numpy as np
from shapely.geometry import Polygon
from shapely import minimum_rotated_rectangle as mrr
for f in sys.argv[1:]:
    d=json.load(open(f)); H=[h for h in d['houses'] if h['area']>=60]; q=lambda v:[round(float(x),2) for x in np.percentile([x for x in v if x is not None],[10,25,50,75,90])]
    P=[Polygon(h['ring']).buffer(0) for h in H]
    print(f, len(H),'houses; 10 25 50 75 90 %')
    print(' area      ',q([h['area'] for h in H]))
    print(' front wall',q([h['front']['length'] for h in H if h.get('front')]))
    W=[];D=[]
    for h,p in zip(H,P):
        r=np.array(mrr(p).exterior.coords)[:4]; a,b=np.linalg.norm(r[1]-r[0]),np.linalg.norm(r[2]-r[1]); t=np.radians((h['front'] or {}).get('turn',0)) if h.get('front') else 0
        n=np.array([np.sin(t),np.cos(t)]); e=(r[1]-r[0])/a; along=abs(e@n)<.7; W.append(a if along else b); D.append(b if along else a)
    print(' width along street',q(W)); print(' depth',q(D))
    print(' ridge',q([h['ridge'] for h in H if h.get('ridge')])); print(' eave ',q([h['eave'] for h in H if h.get('eave')]))
    print(' main pitch',q([max(h['faces'],key=lambda x:x['share'])['pitch'] for h in H if h.get('faces')])); allp=[x['pitch'] for h in H for x in h.get('faces',[]) if x['pitch']>8]; print(' every sloped face',q(allp), len(allp))
    print(' faces a house',q([len(h['faces']) for h in H if h.get('faces')])); print(' flat faces share', round(np.mean([x['pitch']<8 for h in H for x in h.get('faces',[])]),2))
    print(' front to road',q([h['front']['to_road'] for h in H if h.get('front')]))
    gap=[min([p.distance(o) for j,o in enumerate(P) if j!=i] or [99]) for i,p in enumerate(P)]; print(' gap to the next house',q(gap),'touching',round(np.mean(np.array(gap)<.4),2))
    print(' ridge along street', round(np.mean([abs(np.cos(np.radians(max(h['faces'],key=lambda x:x['share'])['faces']-h['front']['turn'])))>.7 for h in H if h.get('faces') and h.get('front')]),2))
    print(' corners',q([len(h['ring']) for h in H]))
    print(' numbers per house', np.unique([len(h.get('numbers', [])) for h in H],return_counts=True))
    T=[t.get('height',t.get('h')) for t in d['trees']]; print(' trees',len(T),q(T))
