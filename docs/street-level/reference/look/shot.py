# ---------------------------------------------------------------- sky, camera, picture (runs inside scene.py)
from mathutils import Vector
sun_el, sun_az = opt('sun', 21.), opt('turn', 238.)          # az: compass bearing of the sun with +y as north
wd = bpy.data.worlds.new('w'); S.world = wd; wd.use_nodes = True; t = wd.node_tree; t.nodes.clear(); sky = t.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'; sky.sun_disc = True; sky.sun_size = .53*D2R; sky.sun_elevation = sun_el*D2R; sky.sun_rotation = sun_az*D2R; sky.altitude = 280
for k, v in (('air_density', 1.), ('aerosol_density', .9), ('dust_density', .9), ('ozone_density', 1.4)):
    if hasattr(sky, k): setattr(sky, k, v)
bg = t.nodes.new('ShaderNodeBackground'); bg.inputs[1].default_value = opt('light', .11); o = t.nodes.new('ShaderNodeOutputWorld'); t.links.new(sky.outputs[0], bg.inputs[0]); t.links.new(bg.outputs[0], o.inputs[0])
ex, ey = EYE; ez = float(gz(ex, ey, False)) + 1.65; aim, lens = dict(kerb=((6.55, 0, 2.35), 26), door=((7.62, 0, 1.40), 31), wide=((5.6, 0, 2.1), 20), window=((2.6, -.7, 1.75), 32), drone=((5, 0, 2.6), 34), down=((4.4, -9.4, .0), 30))[VIEW]
if VIEW == 'drone': ez = 9.5
if VIEW == 'down': ez = float(gz(ex, ey, False)) + 1.1
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; co.location = (ex, ey, ez); v = Vector(aim) - Vector((ex, ey, ez)); co.rotation_euler = v.to_track_quat('-Z', 'Y').to_euler(); cam.lens = opt('lens', float(lens)); cam.dof.use_dof = True; cam.dof.focus_distance = v.length; cam.dof.aperture_fstop = opt('stop', 5.6)
r = S.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = opt('w', 960), opt('h', 540); r.resolution_percentage = 100; c = S.cycles; c.device = 'GPU' if opt('gpu', 0) else 'CPU'; c.samples = opt('spp', 64); c.use_adaptive_sampling = True; c.adaptive_threshold = opt('noise', .02); c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'

if opt('gpu', 0): q = bpy.context.preferences.addons['cycles'].preferences; q.compute_device_type = A.get('kind', 'OPTIX'); q.get_devices(); [setattr(d, 'use', d.type == q.compute_device_type) for d in q.devices]
c.max_bounces = 8; c.diffuse_bounces = 4; c.glossy_bounces = 4; c.transmission_bounces = 4; c.transparent_max_bounces = 16; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 6; r.threads_mode = 'FIXED'; r.threads = opt('threads', 4)
if 'crop' in A: r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = (float(v) for v in A['crop'].split(','))
S.view_settings.view_transform = 'AgX'; S.view_settings.look = A.get('look', 'AgX - Medium High Contrast'); S.view_settings.exposure = opt('ev', 0.)
r.image_settings.file_format = 'PNG'; r.filepath = OUT; print('ready', round(time.time()-T0, 1), 's', sum(len(o.data.polygons) for o in S.objects if o.type == 'MESH'), 'faces shown', flush=True); t1_ = time.time(); bpy.ops.render.render(write_still=True); print('picture', round(time.time()-t1_, 1), 's', flush=True)
