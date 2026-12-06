# Final render settings: 1920x1080, Eevee 64 samples, numbered JPEG frames.
# blender -b /project/scene.blend -P set_full.py -a      (or -f N for one test frame)
import bpy
sc = bpy.context.scene
r = sc.render
r.resolution_x, r.resolution_y, r.resolution_percentage = 1920, 1080, 100
sc.eevee.taa_render_samples = 64
r.image_settings.file_format = "JPEG"
r.image_settings.quality = 93
r.filepath = "/project/gladys/frames/####"
r.use_overwrite = False
r.use_placeholder = True
