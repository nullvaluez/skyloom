"""Render only the original planes on transparent film. Four CPU threads."""
import os
from pathlib import Path
import bpy
root=Path(__file__).resolve().parents[4]
study=Path(os.environ.get('SKYLOOM_STUDY',root/'.graphics-review/design-2060'))
for slug,model in [('bane','B-9 BANE'),('shrike','S-48 Shrike')]:
    bpy.ops.wm.open_mainfile(filepath=str(study/'models'/(model+'.blend')))
    sc=next(s for s in bpy.data.scenes if s.name.startswith('Skyloom'))
    sc.render.engine='CYCLES'
    sc.cycles.device='CPU'
    sc.cycles.samples=9
    sc.cycles.denoising_use_gpu=False
    sc.render.threads_mode='FIXED'
    sc.render.threads=4
    sc.render.film_transparent=True
    sc.objects['Sweep'].hide_render=True
    sc.render.resolution_x=920
    sc.render.resolution_y=round(920/sc.camera['aspect'])
    sc.render.image_settings.file_format='WEBP'
    sc.render.image_settings.color_mode='RGBA'
    sc.render.image_settings.quality=93
    sc.render.filepath=str(root/'public/boarding'/(slug+'.webp'))
    bpy.ops.render.render(write_still=True,scene=sc.name)
