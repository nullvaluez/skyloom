"""Build the editable Z-up landmarks, then export one Y-up GLB per distance.
blender -b -t 6 --factory-startup --python-exit-code 1 -P art/finish/landmarks/studio/build.py -- all
"""
import json
import sys
from collections import defaultdict
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[3] / ".graphics-review/atlas"
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True


def polar(r, a, z, x=0, y=0):
    return (x + r * cos(a), y + r * sin(a), z)


def ring(r, z, n, x=0, y=0, angle=0):
    return [polar(r, angle + tau * i / n, z, x, y) for i in range(n)]


def paint(name, color, sheet="limestone", size=6, **light):
    rgb = [int(color[i:i+2], 16) / 255 for i in (1, 3, 5)]
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = [((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92 for v in rgb] + [1]
    mat.metallic = light.get("metal", .45 if sheet in ("metal", "stainless", "copper") else 0)
    mat.roughness = .3 if sheet in ("metal", "panes", "stainless", "copper") else .72
    mat["surface"] = json.dumps(dict(sheet=sheet, tint=color, size=size, **light))
    return mat


def coated(name, color, sheet="limestone", size=6, **light):
    """Give the editable scene and standard glTF viewers the sheet's base response."""
    mat = paint(name, color, sheet, size, **light)
    # Roughness on a Skyloom surface is a multiplier on the packed sheet.
    base = {"metal": .34, "panes": .15, "lampglass": .12, "copper": .53,
            "granite": .61, "concrete": .82, "roof_gravel": .91}.get(sheet, .72)
    mat.roughness = min(1, base * light.get("rough", 1))
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = mat.roughness
    shader.inputs["Metallic"].default_value = mat.metallic
    return mat


class Model:
    """Keep architecture editable by part. Each object shares the same surveyed origin."""
    def __init__(self, lod):
        self.lod = lod
        self.near = lod == 0
        self.far = lod == 2
        self.part = "Base"
        self.faces = defaultdict(list)
        self.curves = set()
        self.transform = lambda p: p

    def face(self, mat, *points):
        self.faces[self.part].append((mat, [self.transform(p) for p in points]))

    def strip(self, mat, low, high, closed=True):
        for i in range(0 if closed else 1, len(low)):
            self.face(mat, low[i-1], low[i], high[i], high[i-1])

    def loft(self, mat, rows, bottom=False, top=False):
        if bottom:
            self.face(mat, *reversed(rows[0]))
        for a, b in zip(rows, rows[1:]):
            self.strip(mat, a, b)
        if top:
            self.face(mat, *rows[-1])

    def lathe(self, mat, profile, n, x=0, y=0, **caps):
        self.loft(mat, [ring(r, z, n, x, y) for r, z in profile], **caps)

    def block(self, mat, x, y, z, w, d, h, a=0, bottom=True):
        self.loft(mat, [[(x + u*w*cos(a) - v*d*sin(a), y + u*w*sin(a) + v*d*cos(a), t)
                         for u, v in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5))]
                        for t in (z, z+h)], top=True, bottom=bottom)

    def rod(self, mat, p, q, r, end=None, n=5):
        axis = (Vector(q) - Vector(p)).normalized()
        u = axis.cross(Vector((0, 0, 1) if abs(axis.z) < .9 else (1, 0, 0))).normalized()
        v = axis.cross(u)
        self.loft(mat, [[tuple(Vector(o) + radius * (u*cos(i*tau/n) + v*sin(i*tau/n)))
                         for i in range(n)] for o, radius in [(p, r), (q, end or r)]])

    def finish(self, collection):
        count = 0
        for part, faces in self.faces.items():
            me = bpy.data.meshes.new(part)
            lookup, mats = {}, {}
            polys, slots = [], []
            for mat, points in faces:
                ids = [lookup.setdefault(tuple(round(x, 5) for x in p), len(lookup)) for p in points]
                ids = list(dict.fromkeys(ids))
                if len(ids) < 3:
                    continue
                polys.append(ids)
                slots.append(mats.setdefault(mat, len(mats)))
            me.from_pydata(list(lookup), [], polys)
            for mat in mats:
                me.materials.append(mat)
            scales = [json.loads(mat["surface"])["size"] for mat in mats]
            uv = me.uv_layers.new(name="Metres")
            for face, slot in zip(me.polygons, slots):
                face.material_index = slot
                normal = face.normal
                # Match the game's repeating wall/roof sheets. Keep vertical joints
                # level even on sloping faces and coordinates inside the packed range.
                u = Vector((1, 0, 0)) if abs(normal.z) > .88 else Vector((-normal.y, normal.x, 0)).normalized()
                v = normal.cross(u)
                for i in face.loop_indices:
                    p = me.vertices[me.loops[i].vertex_index].co
                    uv.data[i].uv = (p.dot(u) / scales[slot], p.dot(v) / scales[slot])
            me.update()
            if part in self.curves:
                # Retain hard seams at ledges, jambs and the edges of folded metal.
                for face in me.polygons:
                    face.use_smooth = True
                me.set_sharp_from_angle(angle=tau / 14)
            me.calc_loop_triangles()
            count += len(me.loop_triangles)
            obj = bpy.data.objects.new(part, me)
            collection.objects.link(obj)
        return count


def build(name, draw):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    bpy.context.preferences.filepaths.save_version = 0
    counts = []
    for level, label in enumerate(["Flypast", "Approach", "Horizon"]):
        collection = bpy.data.collections.new(label)
        bpy.context.scene.collection.children.link(collection)
        model = Model(level)
        draw(model)
        counts.append(model.finish(collection))
        bpy.context.view_layer.update()
        bpy.ops.object.select_all(action='DESELECT')
        for obj in collection.objects:
            obj.select_set(True)
        bpy.ops.export_scene.gltf(filepath=str(OUT / "export" / f"{name}-{level}.glb"), use_selection=True,
                                  export_format='GLB', export_extras=True, export_animations=False, export_yup=True,
                                  export_texcoords=True, export_normals=True)
        collection.hide_viewport = collection.hide_render = level > 0
    assert counts[0] > counts[1] > counts[2] > 0, (name, counts)
    corners = [p for obj in bpy.context.scene.objects for p in obj.bound_box]
    low, high = min(p[2] for p in corners), max(p[2] for p in corners)
    size = max(high-low, *(2*abs(v) for p in corners for v in p[:2]))
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.clip_end = max(1000, size*5)
            area.spaces.active.region_3d.view_distance = size*1.64
            area.spaces.active.region_3d.view_location = (0, 0, (low+high)/2)
            area.spaces.active.shading.color_type = 'MATERIAL'
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "edit" / (name + ".blend")), compress=True)
    print(name, counts, flush=True)


if __name__ == "__main__":
    from monuments import MODELS
    from masonry import pisa, castillo
    from lotus import museum
    import metalwork
    MODELS.update(metalwork.MODELS)
    import east
    MODELS.update(east.MODELS)
    import mall
    MODELS.update(mall.MODELS)
    import classical
    MODELS.update(classical.MODELS)
    import arches
    MODELS.update(arches.MODELS)
    import gardens
    MODELS.update(gardens.MODELS)
    from bowl import stadium
    MODELS["green-point"] = stadium
    import america
    MODELS.update(america.MODELS)
    import us_towers
    MODELS.update(us_towers.MODELS)
    import us_civic
    MODELS.update(us_civic.MODELS)
    import us_extra
    MODELS.update(us_extra.MODELS)
    MODELS.update({"leaning-tower": pisa, "el-castillo": castillo, "artscience": museum})
    for folder in ("export", "edit"):
        (OUT / folder).mkdir(parents=True, exist_ok=True)
    requested = sys.argv[sys.argv.index("--")+1:]
    for name in (MODELS if requested == ["all"] else requested):
        build(name, MODELS[name])
