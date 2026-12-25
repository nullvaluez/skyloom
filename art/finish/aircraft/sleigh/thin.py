"""blender -b -P thin.py -- <dir> : in.npz (V, T, n) becomes out.npz with about n triangles"""
import sys
import bpy, numpy as np
d = sys.argv[-1]; q = np.load(d + '/in.npz'); V, T, n = q['V'], q['T'], int(q['n'])
bpy.ops.wm.read_factory_settings(use_empty=True)
m = bpy.data.meshes.new('m'); m.vertices.add(len(V)); m.vertices.foreach_set('co', V.astype(np.float32).ravel()); m.loops.add(T.size); m.loops.foreach_set('vertex_index', T.astype(np.int32).ravel()); m.polygons.add(len(T)); m.polygons.foreach_set('loop_start', np.arange(0, T.size, 3, dtype=np.int32)); m.update(calc_edges=True)
o = bpy.data.objects.new('m', m); bpy.context.collection.objects.link(o); mod = o.modifiers.new('d', 'DECIMATE'); mod.ratio = n / len(T); mod.use_collapse_triangulate = True
e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); W = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', W); F = np.empty(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', F)
np.savez(d + '/out.npz', V=W.reshape(-1, 3), T=F.reshape(-1, 3))
