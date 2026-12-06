# Full render inside the live Blender (GPU). Skips frames already on disk, so it can be re-run.
# Settings from /project/gladys/final.txt: "SAMPLES STEP" (STEP 2 = every other frame).
import bpy, os, time
sc = bpy.context.scene; r = sc.render
smp, step = 64, 1
cfg = "/project/gladys/final.txt"
if os.path.exists(cfg):
    a, b = open(cfg).read().split()[:2]; smp, step = int(a), int(b)
r.resolution_x, r.resolution_y, r.resolution_percentage = 1280, 720, 100
if r.engine == "CYCLES":
    sc.cycles.samples = smp
else:
    sc.eevee.taa_render_samples = smp
r.image_settings.file_format = "JPEG"; r.image_settings.quality = 93
os.makedirs("/project/gladys/frames", exist_ok=True)
t0 = time.time(); done = 0
for f in range(sc.frame_start, sc.frame_end + 1, step):
    p = f"/project/gladys/frames/{f:04d}.jpg"
    if os.path.exists(p):
        continue
    sc.frame_set(f); r.filepath = p
    bpy.ops.render.render(write_still=True); done += 1
result = {"rendered": done, "seconds": round(time.time() - t0, 1)}
