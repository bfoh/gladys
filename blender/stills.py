# Preview stills from the live scene. Settings from /project/gladys/stills.txt: "WIDTH SAMPLES f1,f2,..."
import bpy, os, time
sc = bpy.context.scene; r = sc.render
w, smp, frames = 960, 48, "20,150,330,400,500,620,760,830,1010,1080"
cfg = "/project/gladys/stills.txt"
if os.path.exists(cfg):
    w, smp, frames = open(cfg).read().split()[:3]
out = "/project/gladys/stills"; os.makedirs(out, exist_ok=True)
r.resolution_x, r.resolution_y, r.resolution_percentage = int(w), int(int(w) * 9 / 16), 100
if r.engine == "CYCLES":
    sc.cycles.samples = int(smp)
else:
    sc.eevee.taa_render_samples = int(smp)
r.image_settings.file_format = "JPEG"; r.image_settings.quality = 92
times = {}
for f in [int(x) for x in frames.split(",")]:
    sc.frame_set(f)
    r.filepath = f"{out}/f{f:04d}.jpg"
    t = time.time(); bpy.ops.render.render(write_still=True); times[f] = round(time.time() - t, 2)
result = {"engine": r.engine, "times": times}
