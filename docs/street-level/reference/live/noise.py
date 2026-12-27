"""How wide do the two noises spread? Blender's own against the live page's lattice."""
import bpy, numpy as np, sys
rng = np.random.default_rng(1); n = 60000; P = rng.uniform(0, 400, (n, 3)).astype(np.float32)
me = bpy.data.meshes.new('p'); me.vertices.add(n); me.vertices.foreach_set('co', P.ravel()); me.update(); o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o)
combos = [(3, .55), (4, .6), (4, .65), (5, .65), (5, .7), (6, .68), (2, .55)]
t = bpy.data.node_groups.new('g', 'GeometryNodeTree'); t.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); t.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
last = t.nodes.new('NodeGroupInput').outputs[0]; pos = t.nodes.new('GeometryNodeInputPosition').outputs[0]
for i, (d, r) in enumerate(combos):
    x = t.nodes.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = 1.; x.inputs['Detail'].default_value = d; x.inputs['Roughness'].default_value = r; t.links.new(pos, x.inputs['Vector'])
    s = t.nodes.new('GeometryNodeStoreNamedAttribute'); s.data_type = 'FLOAT'; s.domain = 'POINT'; s.inputs['Name'].default_value = f'n{i}'; t.links.new(last, s.inputs['Geometry']); t.links.new(x.outputs[0], s.inputs['Value']); last = s.outputs['Geometry']
out = t.nodes.new('NodeGroupOutput'); t.links.new(last, out.inputs[0]); m = o.modifiers.new('m', 'NODES'); m.node_group = t
e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
# the live page's lattice
N = 64; s = 7; L = np.empty(N**3)
for i in range(N**3): s = (s*1664525 + 1013904223) & 0xffffffff; L[i] = s >> 24
L = (L/255).reshape(N, N, N)       # z, y, x
def n3(p):
    q = p - .5; i = np.floor(q).astype(int); f = q - i; v = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): v = v + L[(i[:, 2]+c) % N, (i[:, 1]+b) % N, (i[:, 0]+a) % N]*(f[:, 0] if a else 1-f[:, 0])*(f[:, 1] if b else 1-f[:, 1])*(f[:, 2] if c else 1-f[:, 2])
    return v
def fbm(p, o, r, k=1.15):
    a, s, t = 1., 0, 0
    for _ in range(o): s = s + a*(n3(p)-.5); t += a; a *= r; p = p*2.03+[17.3, 5.1, 9.7]
    return .5+s/t*k
fit = lambda v, a, b, c, d: c+(d-c)*np.clip((v-a)/(b-a), 0, 1)
for i, (d, r) in enumerate(combos):
    a = np.empty(n, np.float32); e.attributes[f'n{i}'].data.foreach_get('value', a); b = fbm(P.astype(float), d, r)
    print(f'detail {d} rough {r}: Blender mean {a.mean():.3f} spread {a.std():.4f} | live mean {b.mean():.3f} spread {b.std():.4f} | right factor {1.15*a.std()/b.std():.2f}', end='')
    if (d, r) == (5, .7): print(f' | salt on brick: Blender {fit(a, .56, .78, 0, .55).mean():.4f} live {fit(b, .56, .78, 0, .55).mean():.4f}', end='')
    print()
