"""Step 4: Blender's own last step (AgX, medium high contrast) as a table for the page, so that both pictures are developed alike.
  python tone.py <folder>
A well-known formula for AgX put middle grey at 128 instead of 118 and washed out every strong colour: red 171, 55, 41 instead of 160, 26, 0. Send known colours through both last steps before comparing two pictures."""
import bpy, numpy as np, os, sys, tempfile
N, LOW, TOP = 48, .002, 64.                                              # colours a side; darkest step; brightest light in the table
axis = LOW*((TOP+LOW)/LOW)**(np.arange(N)/(N-1))-LOW                     # even steps in stops, and 0 is 0
S = bpy.context.scene; v = S.view_settings; v.view_transform = 'AgX'; v.look = 'AgX - Medium High Contrast'; v.exposure = 0; v.gamma = 1; S.render.dither_intensity = 0
o = S.render.image_settings; o.file_format = 'PNG'; o.color_mode = 'RGB'; o.color_depth = '16'
def develop(c):
    """Linear colours (n, 3) as Blender writes them into a picture, 0 to 1."""
    n = len(c); im = bpy.data.images.new('t', n, 1, float_buffer=True, alpha=False) if n < 4096 else bpy.data.images.new('t', N*N, N, float_buffer=True, alpha=False); im.colorspace_settings.name = 'Linear Rec.709'
    px = np.ones((n, 4), np.float32); px[:, :3] = c; im.pixels.foreach_set(px.ravel()); im.update(); f = os.path.join(tempfile.mkdtemp(), 't.png'); im.save_render(f, scene=S)
    r = bpy.data.images.load(f); r.colorspace_settings.name = 'Non-Color'; q = np.empty(n*4, np.float32); r.pixels.foreach_get(q); os.remove(f); return q.reshape(-1, 4)[:, :3]
b, g, r = np.meshgrid(axis, axis, axis, indexing='ij'); table = develop(np.stack([r, g, b], -1).reshape(-1, 3)); table.astype(np.float32).tofile(os.path.join(sys.argv[-1], 'tone.bin'))
# read back between the steps, as the graphics card does
C = np.random.default_rng(1).uniform(0, 1, (4000, 3))**3*4; u = (np.log2(C+LOW)-np.log2(LOW))/(np.log2(TOP+LOW)-np.log2(LOW))*(N-1); i = np.minimum(u.astype(int), N-2); f = u-i; got = 0; T = table.reshape(N, N, N, 3)
for k in range(8):
    d = np.array([k & 1, k >> 1 & 1, k >> 2]); j = i+d; got = got + T[j[:, 2], j[:, 1], j[:, 0]]*np.prod(np.where(d, f, 1-f), 1)[:, None]
e = np.abs(got-develop(C[:4000]))*255; print('table', table.shape, 'middle grey', (develop(np.full((1, 3), .18))*255).round(), ' off by', e.mean().round(2), 'of 255 in the mean,', np.percentile(e, 99).round(2), 'at most in 99 of 100')
