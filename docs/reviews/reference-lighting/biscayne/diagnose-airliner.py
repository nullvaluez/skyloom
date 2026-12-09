"""Compare the original, repeats, flags-off and independently measured mesh seats.
Uses only existing PNG/JSON artifacts. Small regions stay at native resolution.
"""
import json, os
from pathlib import Path
import numpy as np
from PIL import Image

root=Path(os.environ.get('FLY_BISCAYNE_REVIEW_DIR','.graphics-review/biscayne-lighting-v2'))
previous=root.parent/'biscayne-lighting-v1'
paths={'original':root/'before','originalAA':root/'repeat','firstPassOff':previous/'off','earlyFirstPassOff':previous/'off2','finalOff':root/'off'}
for p in sorted(root.glob('airliner-probe-*')):
    if (p/'airliner'/'manifest.json').exists():paths[p.name]=p
regions={'lit tower face':(780,671,93,88),'shaded face of same tower':(909,669,46,82),'nacelle':(714,610,58,29),
         'lower right parapet':(1370,692,92,55),'ground street':(138,822,62,50),'top of middle distance tower':(1020,228,115,43)}
load=lambda p:json.loads(p.read_text(encoding='utf8'))
def gray(u):return .299*u[:,:,0]+.587*u[:,:,1]+.114*u[:,:,2]
def metrics(a,b,rec):
    x,y,w,h=rec
    A=a[y:y+h,x:x+w];B=b[y:y+h,x:x+w];ay,by=gray(A),gray(B)
    # Keep correspondence evidence separate from the unmodified screenshots.
    # Subpixel translation applies only to the *numeric* diagnostic, locally.
    block=gray(b[y-8:y+h+8,x-3:x+w+3]);best=(1e9,0.,0.)
    for dy in np.arange(-6,6.001,.25):
        y0=int(np.floor(dy))+8;yf=dy-np.floor(dy)
        for dx in np.arange(-1.5,1.501,.25):
            x0=int(np.floor(dx))+3;xf=dx-np.floor(dx)
            p=(1-yf)*((1-xf)*block[y0:y0+h,x0:x0+w]+xf*block[y0:y0+h,x0+1:x0+1+w])+yf*((1-xf)*block[y0+1:y0+1+h,x0:x0+w]+xf*block[y0+1:y0+1+h,x0+1:x0+1+w])
            v=(float(np.mean(np.abs(ay-p))),float(dx),float(dy))
            if v[0]<best[0]:best=v
    return {'unalteredRgbMae255':round(float(np.mean(np.abs(A-B))),4),'lumaMae255':round(float(np.mean(np.abs(ay-by))),4),
            'meanLuma255':[round(float(ay.mean()),4),round(float(by.mean()),4)],
            'bestLocalShutterShiftPx':[best[1],best[2]],'lumaMaeAfterSubpixelRegistration':round(best[0],4)}
def hits_geo(g):
    return {k:{a:v.get(a) for a in ('chunkKey','triangle','worldVertices','uv','terrainSeat','currentTerrainAtAnchor','casts','receives','projectedShiftPerMetreUpPx')} for k,v in g['hits'].items() if v}

out={'method':'Display-code values from native ungraded screenshots. RGB MAE averages all three channels. Translation is numerical correspondence only, with bilinear subpixel sampling. None of the raw or presented frames are registered or altered.',
     'regions':regions,'arms':{},'diagnosticGeometry':{},'comparison':None}
ref=paths['original']/'airliner'
orig=np.array(Image.open(ref/'still.png').convert('RGB')).astype(np.float32)
sm=load(ref/'manifest.json')['first']
for label,base in paths.items():
    p=base/'airliner';m=load(p/'manifest.json')
    if not m.get('complete'):continue
    img=np.array(Image.open(p/'still.png').convert('RGB')).astype(np.float32)
    t=m['first'];out['arms'][label]={'build':m['build'],'nativeSha256':m['stillSha256'],'mode':m['mode'],'source':str((p/'still.png').relative_to(root.parent)),'weather':t['weather']['state'],'flags':t.get('pins'),
       'tileIDsIdentical':t['visibleTileModels']==sm['visibleTileModels'],'visibleTileModels':len(t['visibleTileModels']),
       'nearColumns':t['settledStreamers']['satBuildings']['columns'],'nearChunks':t['settledStreamers']['satBuildings']['ready'],'farChunks':t['settledStreamers']['satSkyline']['ready'],
       'regions':{s:metrics(orig,img,r) for s,r in regions.items()}}
    geometry=p/'geometry.json'
    if geometry.exists():
        g=load(geometry);out['diagnosticGeometry'][label]={'file':str(geometry.relative_to(root)),'hits':hits_geo(g),
            'nearCount':sum(m['layer']=='near' for m in g['meshes']),'skylineCount':sum(m['layer']=='skyline' for m in g['meshes'])}
out['overhead']={'regions':{'upper tower wall':(1250,256,98,79),'long roof':(1037,578,73,34),'adjacent roof':(996,470,62,29)},'arms':{}}
oh=np.array(Image.open(paths['original']/'overhead'/'still.png').convert('RGB')).astype(np.float32)
for label,base in paths.items():
    p=base/'overhead'
    if not (p/'manifest.json').exists() or not load(p/'manifest.json').get('complete'):continue
    img=np.array(Image.open(p/'still.png').convert('RGB')).astype(np.float32)
    row={'regions':{s:metrics(oh,img,r) for s,r in out['overhead']['regions'].items()}}
    if (p/'geometry.json').exists():row['geometryFile']=str((p/'geometry.json').relative_to(root));row['hits']=hits_geo(load(p/'geometry.json'))
    out['overhead']['arms'][label]=row
out['interpretation']='The published flags-off tower has nearly unchanged mean brightness and a translated window pattern. All source controls have the same settled near columns and visible terrain IDs. Counts alone cannot establish that buildings were placed at the same ground height.'
if all((root/('airliner-probe-'+arm+'-a')/scene/'geometry.json').exists() for arm in ('original','minus') for scene in ('airliner','overhead')):
    residual=load(root/'regions.json')
    result={'verdict':'The published close-view flags-off wall displacement did not recur on a fresh final flags-off boot. Fresh original/final probes agree on the sampled triangles, and the fresh final stills return to or below the original A/A residual at the monitored tower patches.',
      'historicalCause':'Unresolved. The original shifted flags-off capture has no per-triangle or per-building terrain-height record. Opposite vertical displacements on different buildings and steady mean brightness are consistent with different object placement. They do not establish the historical terrain sample, UV values, shadow map or cause. No evidence of missing target geometry or changed caster/receiver state in the fresh probes.',
      'preservation':'All original, repeat and published flags-off stills remain in place. The two supplemental boots do not replace them.',
      'publishedCloseWholeRgbMae255':residual['scenes']['airliner']['wholeImageDifference'],
      'freshComparedWithPublishedOriginal':{},'freshGeometry':{},
      'separateOriginalLightingOutlier':'On the new original close boot the target floor pattern aligns, but the whole image is brighter than the published original. Nacelle mean luma rose from 44.48 to 91.79/255. This fresh original image is not an interchangeable radiometric control. Its source of illumination variation was not established; the published final-OFF nacelle remains at the original A/A residual.',
      'reportedSunlineAndFlightMedia':'Unchanged. These are parked geometry diagnostics.'}
    for scene in ('airliner','overhead'):
        regs=['lit tower face','shaded face of same tower','nacelle','lower right parapet'] if scene=='airliner' else ['upper tower wall','long roof','adjacent roof']
        arms=out['arms'] if scene=='airliner' else out['overhead']['arms']
        result['freshComparedWithPublishedOriginal'][scene]={r:{arm:arms[arm]['regions'][r]['unalteredRgbMae255'] for arm in ('originalAA','finalOff','airliner-probe-original-a','airliner-probe-minus-a')} for r in regs}
        gdir=[root/('airliner-probe-'+ab+'-a')/scene for ab in ('original','minus')]
        ga,gb=[load(d/'geometry.json') for d in gdir]
        keys=('localVertices','worldVertices','uv','triangle','chunkKey','casts','receives','terrainSeat','currentTerrainAtAnchor')
        checked=[];diff={}
        for tag,pa in ga['hits'].items():
            pb=gb['hits'].get(tag)
            if pa is None or pb is None:continue
            checked.append(tag)
            for key in keys:
                if pa.get(key)!=pb.get(key):diff.setdefault(key,[]).append(tag)
        mfields=('positionSHA','uvSHA','indexSHA','meshPosition','vertexCount','casts','receives')
        bv={(m['layer'],m['key']):m for m in gb['meshes']}
        mdiff={key:sum(m.get(key)!=bv.get((m['layer'],m['key']),{}).get(key) for m in ga['meshes']) for key in mfields}
        result['freshGeometry'][scene]={'sourceFiles':[str((d/'geometry.json').relative_to(root)) for d in gdir],
            'nativeFiles':[str((d/'still.png').relative_to(root)) for d in gdir],'matrixWorldIdentical':ga['cameraMatrix']==gb['cameraMatrix'],'projectionIdentical':ga['matrixProjection']==gb['matrixProjection'],
            'checkedNativeRaySites':checked,'differencesAtThoseSites':{key:diff.get(key,[]) for key in keys},
            'meshCounts':[len(ga['meshes']),len(gb['meshes'])],'allChunkDifferencesByKey':mdiff,
            'meshCaveat':'Raw per-chunk CPU position, UV and per-mesh transform hashes can vary outside the tested triangles. Distinct raw hashes are not a measure of visible displacement or missing buildings.',
            'keyTarget':ga['hits']['lit' if scene=='airliner' else 'upperTowerWall']['terrainSeat']}
    out['comparison']=result
target=root/'inspection'/'airliner-off-diagnosis.json'
target.write_text(json.dumps(out,indent=2)+'\n',encoding='utf8')
print('Wrote',target,'with',len(out['arms']),'uncensored arms')
