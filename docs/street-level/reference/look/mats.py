"""Procedural materials. No downloaded texture anywhere."""
import bpy

class Net:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear()
        s.pos = s.n('ShaderNodeNewGeometry').outputs['Position']
    def n(s, kind, ins=None, **props):
        x = s.t.nodes.new(kind)
        for k, v in props.items(): setattr(x, k, v)
        for k, v in (ins or {}).items():
            i = x.inputs[k]
            if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, i)
            else: i.default_value = (*v, 1.) if isinstance(v, tuple) and len(v) == 3 and i.type == 'RGBA' else v
        return x
    def attr(s, name): return s.n('ShaderNodeAttribute', attribute_name=name).outputs['Fac']
    def scale(s, xyz, by=None): return s.n('ShaderNodeVectorMath', {0: by or s.pos, 1: xyz}, operation='MULTIPLY').outputs[0]
    def noise(s, scale, detail=3., rough=.55, stretch=None):
        v = s.scale(stretch) if stretch else s.pos
        return s.n('ShaderNodeTexNoise', {'Vector': v, 'Scale': scale, 'Detail': detail, 'Roughness': rough}).outputs[0]
    def math(s, op, a, b=0., c=0., clamp=False):
        x = s.n('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, x.inputs[i])
            else: x.inputs[i].default_value = v
        return x.outputs[0]
    def fit(s, v, a, b, c, d): return s.n('ShaderNodeMapRange', {'Value': v, 'From Min': a, 'From Max': b, 'To Min': c, 'To Max': d}).outputs[0]
    def ramp(s, v, stops, interp='LINEAR'):
        r = s.n('ShaderNodeValToRGB', {'Fac': v}); e = r.color_ramp.elements; r.color_ramp.interpolation = interp
        while len(e) < len(stops): e.new(.5)
        for q, (p, c) in zip(e, stops): q.position = p; q.color = (*c, 1.)
        return r.outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        x = s.n('ShaderNodeMix', data_type='RGBA', blend_type=mode); ins = [i for i in x.inputs if i.enabled]
        for i, v in zip(ins, (f, a, b)):
            if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, i)
            else: i.default_value = (*v, 1.) if isinstance(v, tuple) else v
        return [o for o in x.outputs if o.enabled][0]
    def times(s, colour, k):
        g = s.n('ShaderNodeCombineColor', {0: k, 1: k, 2: k}).outputs[0]; return s.mix(1., colour, g, 'MULTIPLY')
    def bump(s, h, dist, strength=1., normal=None):
        d = {'Height': h, 'Distance': dist, 'Strength': strength}
        if normal: d['Normal'] = normal
        return s.n('ShaderNodeBump', d).outputs[0]
    def z(s): return s.n('ShaderNodeSeparateXYZ', {0: s.pos}).outputs[2]
    def out(s, shader): s.n('ShaderNodeOutputMaterial', {'Surface': shader}); return s.m
    def pbr(s, colour, rough=.6, normal=None, metal=0., spec=.5, **more):
        d = {'Base Color': colour, 'Roughness': rough, 'Metallic': metal, 'Specular IOR Level': spec, **more}
        if normal: d['Normal'] = normal
        return s.n('ShaderNodeBsdfPrincipled', d).outputs[0]

def vinyl(name, rgb, dirt=.55):
    n = Net(name); c = n.times(rgb, n.fit(n.attr('tone'), 0, 1, .93, 1.05)); c = n.times(c, n.fit(n.noise(.7), .3, .7, .95, 1.05))
    streak = n.noise(1., 4., .6, (9., 9., .55)); low = n.fit(n.z(), .1, 1.5, 1., 0.)
    d = n.math('MULTIPLY', n.math('ADD', n.math('MULTIPLY', low, .8), n.fit(streak, .5, .75, 0., .30), clamp=True), dirt)
    c = n.mix(d, c, (.17, .155, .125))
    grain = n.noise(1., 5., .65, (7., 7., 260.))
    return n.out(n.pbr(c, n.fit(n.noise(3.), .3, .7, .36, .52), n.bump(grain, .0006, .7), spec=.42))

def paint(name, rgb, rough=.38, dirt=.35):
    n = Net(name); d = n.math('MULTIPLY', n.fit(n.noise(1., 4., .6, (12., 12., .8)), .52, .80, 0., 1.), dirt)
    c = n.mix(d, rgb, (.23, .21, .18)); return n.out(n.pbr(c, n.fit(n.noise(5.), .3, .7, rough-.07, rough+.09), n.bump(n.noise(240., 3.), .00025, .5), spec=.45))

def brick(name, stops):
    n = Net(name); c = n.ramp(n.attr('tone'), stops); c = n.times(c, n.fit(n.noise(22., 4., .65), .25, .75, .66, 1.30)); c = n.times(c, n.fit(n.noise(260., 2.), .3, .7, .82, 1.16))
    salt = n.math('MULTIPLY', n.fit(n.noise(2.1, 5., .7), .56, .78, 0., .55), n.fit(n.noise(60., 3.), .35, .65, 0., 1.)); c = n.mix(salt, c, (.52, .47, .42))
    return n.out(n.pbr(c, .88, n.bump(n.noise(170., 5., .7), .0022, .9), spec=.25))

def rough_stone(name, rgb, scale=160., depth=.002, vary=.25):
    n = Net(name); c = n.times(rgb, n.fit(n.noise(3.5, 5., .65), .25, .75, 1-vary, 1+vary)); c = n.times(c, n.fit(n.noise(scale, 3.), .3, .7, .82, 1.15))
    return n.out(n.pbr(c, .9, n.bump(n.noise(scale, 5., .7), depth, .8), spec=.25))

def shingle(name, stops):
    n = Net(name); c = n.ramp(n.attr('tone'), stops)
    v = n.n('ShaderNodeTexVoronoi', {'Vector': n.pos, 'Scale': 620.}); g = n.n('ShaderNodeSeparateColor', {0: v.outputs['Color']}).outputs[0]
    c = n.times(c, n.fit(g, 0, 1, .62, 1.42)); c = n.times(c, n.fit(n.noise(.55, 4., .6), .3, .7, .86, 1.12))
    c = n.mix(n.fit(n.noise(1., 4., .6, (1.5, .5, .5)), .56, .80, 0., .30), c, (.055, .06, .05))
    return n.out(n.pbr(c, .93, n.bump(v.outputs['Distance'], .0011, .8), spec=.25))

def concrete(name, rgb=(.40, .385, .355), oil=False, broom=(4., 210., 4.)):
    n = Net(name); c = n.times(rgb, n.fit(n.attr('tone'), 0, 1, .88, 1.10)); c = n.times(c, n.fit(n.noise(1.1, 6., .68), .25, .75, .74, 1.20)); c = n.times(c, n.fit(n.noise(130., 3.), .3, .7, .84, 1.12))
    c = n.mix(n.fit(n.noise(4.6, 5., .7), .60, .80, 0., .5), c, (.17, .155, .125))
    if oil:
        x, y = (n.n('ShaderNodeSeparateXYZ', {0: n.pos}).outputs[i] for i in (0, 1)); a = n.math('MINIMUM', n.math('ABSOLUTE', n.math('SUBTRACT', x, oil)), n.math('ABSOLUTE', n.math('SUBTRACT', x, oil+2.6)))
        c = n.mix(n.math('MULTIPLY', n.fit(a, .15, .8, 1., 0.), n.fit(n.noise(2.3, 5., .7), .45, .72, 0., .55)), c, (.06, .055, .05))
    h = n.math('ADD', n.math('MULTIPLY', n.noise(1., 3., .5, broom), .7), n.math('MULTIPLY', n.noise(300., 3.), .45))
    return n.out(n.pbr(c, n.fit(n.noise(2.), .3, .7, .78, .92), n.bump(h, .0016, .8), spec=.3))

def asphalt(name):
    n = Net(name); v = n.n('ShaderNodeTexVoronoi', {'Vector': n.pos, 'Scale': 95.}); g = n.n('ShaderNodeSeparateColor', {0: v.outputs['Color']}).outputs[0]
    c = n.ramp(g, [(0., (.045, .045, .047)), (.55, (.085, .084, .083)), (.85, (.15, .145, .135)), (1., (.24, .225, .20))]); c = n.times(c, n.fit(n.noise(.5, 6., .65), .25, .75, .72, 1.25))
    return n.out(n.pbr(c, .82, n.bump(n.math('ADD', v.outputs['Distance'], n.math('MULTIPLY', n.noise(320., 2.), .4)), .0055, .85), spec=.35))

def blades(name, stops, through=.38):
    n = Net(name); c = n.ramp(n.attr('tone'), stops); c = n.times(c, n.fit(n.noise(.55, 3.), .3, .7, .78, 1.20)); c = n.mix(n.fit(n.attr('h'), 0., .45, .75, 0.), c, (.115, .10, .055))
    a = n.pbr(c, .48, spec=.35); b = n.n('ShaderNodeBsdfTranslucent', {'Color': n.mix(.35, c, (.42, .50, .06), 'MIX')}).outputs[0]
    return n.out(n.n('ShaderNodeMixShader', {0: through, 1: a, 2: b}).outputs[0])

def bark(name, rgb=(.105, .092, .078)):
    n = Net(name); h = n.noise(1., 5., .7, (34., 34., 6.)); c = n.times(rgb, n.fit(h, .25, .75, .45, 1.6)); return n.out(n.pbr(c, .92, n.bump(h, .008, .9), spec=.2))

def cloth(name, rgb, through=.45):
    n = Net(name); a = n.pbr(rgb, .95, n.bump(n.noise(900., 1.), .0004, .4), spec=.1); b = n.n('ShaderNodeBsdfTranslucent', {'Color': rgb}).outputs[0]
    return n.out(n.n('ShaderNodeMixShader', {0: through, 1: a, 2: b}).outputs[0])

def glass(name, wave=.35):
    n = Net(name); nor = n.bump(n.noise(1.6, 2., .4), .0035, wave); ior = n.fit(n.n('ShaderNodeNewGeometry').outputs['Backfacing'], 0., 1., 1.52, 1/1.52); f = n.n('ShaderNodeFresnel', {'IOR': ior, 'Normal': nor}).outputs[0]
    f = n.math('MULTIPLY', f, 1.85, clamp=True); g = n.n('ShaderNodeBsdfAnisotropic', {'Color': (.98, 1., .99), 'Roughness': .0, 'Normal': nor}).outputs[0]
    t = n.n('ShaderNodeBsdfTransparent', {'Color': (.80, .86, .84)}).outputs[0]; return n.out(n.n('ShaderNodeMixShader', {0: f, 1: t, 2: g}).outputs[0])

def plain(name, rgb, rough=.6, metal=0., spec=.5):
    n = Net(name); return n.out(n.pbr(rgb, rough, metal=metal, spec=spec))

def metal(name, rgb, rough=.3):
    n = Net(name); return n.out(n.pbr(rgb, n.fit(n.noise(40., 3.), .3, .7, rough-.08, rough+.14), n.bump(n.noise(300., 2.), .0002, .4), metal=1.))

def light(name, rgb, power):
    n = Net(name); return n.out(n.n('ShaderNodeEmission', {'Color': rgb, 'Strength': power}).outputs[0])
