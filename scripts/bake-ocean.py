"""Run with Blender --background --factory-startup --python scripts/bake-ocean.py -- <empty staging folder>."""
from pathlib import Path
import sys
import bpy
import numpy as np

out = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
out.mkdir(exist_ok=False)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0
atlas = np.zeros((66, 256, 4), dtype=np.uint8)
N = 64


def diff(a, axis):
    return (np.roll(a, -1, axis) - np.roll(a, 1, axis)) * 0.5


def bake(name, index, size, seed, amplitude, wind, spectrum):
    bpy.ops.mesh.primitive_plane_add(size=size)
    plane = bpy.context.object
    plane.name = name
    plane.location.x = 0 if index == 0 else 23
    mat = bpy.data.materials.new(name + " water")
    mat.diffuse_color = (0.015, 0.085, 0.115, 1)
    mat.roughness = 0.17
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = mat.diffuse_color
    bsdf.inputs["Roughness"].default_value = mat.roughness
    bsdf.inputs["IOR"].default_value = 1.333
    plane.data.materials.append(mat)
    ocean = plane.modifiers.new(name, 'OCEAN')
    ocean.viewport_resolution = ocean.resolution = 8
    ocean.spatial_size = size
    ocean.spectrum = spectrum
    ocean.wind_velocity = wind
    ocean.wave_alignment = 0.28
    ocean.wave_scale = amplitude
    ocean.choppiness = 1.55
    ocean.random_seed = seed
    ocean.time = 4.25
    ocean.use_normals = True
    bpy.context.view_layer.update()
    mesh = plane.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    coords = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", coords)
    xyh = coords.reshape(N+1, N+1, 3)
    assert np.allclose(xyh[:, -1]-xyh[:, 0], (size, 0, 0), atol=1e-4)
    assert np.allclose(xyh[-1]-xyh[0], (0, size, 0), atol=1e-4)
    # Convert Blender XY to east/south (X,-Y). Compression follows the
    # Jacobian of the choppy lateral displacement, independent of height.
    x, y, h = xyh[:N, :N, :].transpose(2, 0, 1)
    cell = size/N
    u = x - np.arange(N)[None, :] * cell
    v = y - np.arange(N)[:, None] * cell
    area = (1+diff(u,1)/cell)*(1+diff(v,0)/cell) - diff(u,0)*diff(v,1)/cell**2
    # The long wavelengths already have live dispersive modes in the game.
    f = np.fft.fftfreq(N)*N
    k = np.hypot(f[:, None], f[None, :])
    h = np.fft.ifft2(np.fft.fft2(h)*np.clip((k-2)/3, 0, 1)).real
    sx, sz = -diff(h, 1), diff(h, 0)
    norm = np.sqrt(np.mean(sx*sx + sz*sz))
    crest = h/h.std()
    folds = np.clip((1-area)/area.std()*.30 + .14 + .12*crest, 0, 1)
    field = np.stack((sx/norm, sz/norm, crest, folds), axis=-1)[::-1]
    print(name, "gradient RMS", round(norm/cell, 4), "coverage", round(folds.mean(), 3))
    # Each level has a wrapped one-texel border for bilinear reads. The
    # terrain atlas does not auto-mipmap across unrelated material pages.
    offset = 128*index
    for n in (64, 32, 16, 8):
        packed = field*np.array([44, 44, 32, 255]) + np.array([128, 128, 128, 0])
        atlas[:n+2, offset:offset+n+2] = np.pad(
            np.clip(np.rint(packed), 0, 255).astype(np.uint8),
            ((1, 1), (1, 1), (0, 0)), mode='wrap')
        print("level", n, "mean squared slope", round(np.mean(np.sum(field[:, :, :2]**2, axis=2)), 3))
        offset += n+2
        field = field.reshape(n//2, 2, n//2, 2, 4).mean((1, 3))


bake("Wind sea", 0, 32, 479, .29, 8, 'JONSWAP')
bake("Short crests", 1, 8, 947, .082, 4.8, 'PHILLIPS')
atlas.tofile(out / "wave-fields-v1.rgba")
bpy.ops.wm.save_as_mainfile(filepath=str(out / "Wind sea.blend"))
# GLB is a static review of the two sampled surfaces. Keep the procedural
# sources separate. The game only consumes the filtered RGBA fields.
for ob in scene.objects:
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=ob.modifiers[0].name)
    assert len(ob.data.uv_layers) == 1
    for face in ob.data.polygons:
        face.use_smooth = True
bpy.ops.wm.save_as_mainfile(filepath=str(out / "Surfaces.blend"))
