# Build the scene inside the live Blender of a Blender Studio box.
# ENGINE / SAMPLES come from /project/gladys/engine.txt ("cycles 64" or "eevee 64") when present.
# The cloth-simulated bedding, pillows and curtains come from /project/gladys/sims.blend (made with simlib.py).
import sys, os
P = "/project/gladys/build_interior.py"
eng, smp = "cycles", "64"
cfg = "/project/gladys/engine.txt"
if os.path.exists(cfg):
    eng, smp = open(cfg).read().split()[:2]
sys.argv = ["blender", "--", "--tex", "/project/gladys/tex", "--out", "/project/scene.blend", "--engine", eng, "--samples", smp,
            "--sims", "/project/gladys/sims.blend"]
g = {"__name__": "__main__", "__file__": P}
exec(compile(open(P).read(), P, "exec"), g)
result = g.get("result")
