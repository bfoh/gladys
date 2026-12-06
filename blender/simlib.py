"""Cloth-simulation helpers for the interior film's soft goods (bedding, pillows, curtains).

Runs in any Blender 5.x Python (the free Higgsfield hosted scene is the test bench).
Every simulated object is named SIM_* and built at its final world position, so the
main build (build_interior.py) only has to append it and give it a material.
"""
import bpy, bmesh, math, random, time
from mathutils import Vector

sc = bpy.context.scene
MT = 0.53  # mattress top


def _coll(name):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name)
        sc.collection.children.link(c)
    return c


def _link(ob, coll="SIM"):
    _coll(coll).objects.link(ob)
    return ob


def drop(prefix):
    for o in [o for o in bpy.data.objects if o.name.startswith(prefix)]:
        me = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        if me and me.users == 0:
            (bpy.data.meshes if isinstance(me, bpy.types.Mesh) else bpy.data.cameras if isinstance(me, bpy.types.Camera)
             else bpy.data.lights if isinstance(me, bpy.types.Light) else bpy.data.curves).remove(me)


def collider(name, lo, hi, friction=40.0, outer=0.006, cuts=8):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector([(lo[i] + hi[i]) / 2 + v.co[i] * abs(hi[i] - lo[i]) for i in range(3)])
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    bm.to_mesh(me)
    bm.free()
    ob = _link(bpy.data.objects.new("TMP_" + name, me), "TMP")
    ob.modifiers.new("col", "COLLISION")
    ob.collision.thickness_outer = outer
    ob.collision.cloth_friction = friction
    return ob


def as_collider(ob, friction=40.0, outer=0.008):
    ob.modifiers.new("col", "COLLISION")
    ob.collision.thickness_outer = outer
    ob.collision.cloth_friction = friction


def grid(name, pts, nu, nv, uvs):
    """Quad grid from (nv+1) rows of (nu+1) points."""
    faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i)
             for j in range(nv) for i in range(nu)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(pts, [], faces)
    uvl = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        poly.use_smooth = True
        for li in poly.loop_indices:
            uvl.data[li].uv = uvs[me.loops[li].vertex_index]
    return _link(bpy.data.objects.new(name, me))


def sheet(name, P, u0, u1, v0, v1, z, res=0.025, tile=1.0):
    """Flat cloth in bed coordinates (u from the headboard, v across)."""
    nu = max(2, round((u1 - u0) / res))
    nv = max(2, round((v1 - v0) / res))
    pts, uvs = [], []
    for j in range(nv + 1):
        v = v0 + (v1 - v0) * j / nv
        for i in range(nu + 1):
            u = u0 + (u1 - u0) * i / nu
            pts.append(P(u, v, z))
            uvs.append((u / tile, v / tile))
    return grid(name, pts, nu, nv, uvs)


def cloth(ob, frames=50, quality=6, mass=0.3, tension=15.0, bending=0.5, selfcol=True, pin=None,
          pressure=None, gravity=1.0, rest_key=None, air=1.0, dist=0.006, collide=True, damp=5.0, grow=0.0):
    md = ob.modifiers.new("cloth", "CLOTH")
    s, c = md.settings, md.collision_settings
    s.quality = quality
    s.mass = mass
    s.tension_stiffness = s.compression_stiffness = tension
    s.shear_stiffness = tension * 0.35
    s.bending_stiffness = bending
    s.tension_damping = s.compression_damping = s.shear_damping = damp
    s.bending_damping = 0.5
    s.air_damping = air
    s.shrink_min = -grow
    s.effector_weights.gravity = gravity
    if pin:
        s.vertex_group_mass = pin
        s.pin_stiffness = 1.0
    if pressure is not None:
        s.use_pressure = True
        s.uniform_pressure_force = pressure
    if rest_key:
        s.rest_shape_key = rest_key
    c.use_collision = collide
    c.distance_min = dist
    c.collision_quality = 3
    c.use_self_collision = selfcol
    c.self_distance_min = dist
    md.point_cache.frame_start = 1
    md.point_cache.frame_end = frames
    return md


def run(frames):
    t = time.time()
    for f in range(1, frames + 1):
        sc.frame_set(f)
    return round(time.time() - t, 1)


def bake(*obs, up=None):
    """Freeze the simulated shape into each object's mesh and drop the physics."""
    dg = bpy.context.evaluated_depsgraph_get()
    new = [bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg) for o in obs]
    for o, me in zip(obs, new):
        old = o.data
        for m in list(o.modifiers):
            o.modifiers.remove(m)
        if old.shape_keys:
            o.shape_key_clear()
        o.vertex_groups.clear()
        o.data = me
        bpy.data.meshes.remove(old)
        me.name = o.name
        if up is not None:
            me.update()
            n = sum((p.normal * p.area for p in me.polygons), Vector())
            if n.dot(Vector(up)) < 0:
                me.flip_normals()
        for p in me.polygons:
            p.use_smooth = True
    sc.frame_set(1)
    return [o.name for o in obs]


def bounds(ob):
    cs = [ob.matrix_world @ v.co for v in ob.data.vertices]
    return [[round(min(c[i] for c in cs), 3) for i in range(3)], [round(max(c[i] for c in cs), 3) for i in range(3)]]


# ---------------------------------------------------------------- beds (must match build_interior.py)
def bedP(ox, oy, sgn):
    return lambda u, v, z: (ox + sgn * u, oy + v, z)


BEDS = {
    "STD": dict(P=bedP(-5.5, 2.95, 1), w=1.45, L=2.0),
    "EXE": dict(P=bedP(-5.44, 6.45, 1), w=1.85, L=2.05),
    "TWN": dict(P=bedP(2.22, 12.55, -1), w=1.45, L=2.0),
    "TW1": dict(P=bedP(2.22, 14.35, -1), w=1.45, L=2.0),
}


def bed_colliders(key, rails=False):
    b = BEDS[key]
    P, w, L = b["P"], b["w"], b["L"]
    out = [collider(key + "_mattress", P(0.08, -w / 2 + 0.03, 0.30), P(L - 0.02, w / 2 - 0.03, MT)),
           collider(key + "_base", P(0.05, -w / 2, 0.06), P(L, w / 2, 0.30)),
           collider(key + "_floor", P(-1.0, -2.5, -0.2), P(L + 1.5, 2.5, 0.0), cuts=2)]
    if rails:
        out += [collider(key + "_railL", P(0.0, -w / 2 - 0.035, 0.1), P(L, -w / 2 + 0.035, 0.43), cuts=4),
                collider(key + "_railR", P(0.0, w / 2 - 0.035, 0.1), P(L, w / 2 + 0.035, 0.43), cuts=4),
                collider(key + "_foot", P(L - 0.04, -w / 2 - 0.04, 0.1), P(L + 0.04, w / 2 + 0.04, 0.62), cuts=4)]
    return out


def bedding(key, blue=(0.72, 1.40, 0.36), spread=(1.25, 0.45, 0.42), frames=(45, 60), res=0.025, tile=0.9, grow=0.012):
    """Blue blanket band first, then the printed bedspread laid over its foot-side edge.
    blue = (u0, u1, side drop); spread = (u0, foot drop, side drop)."""
    b = BEDS[key]
    P, w, L = b["P"], b["w"], b["L"]
    bed_colliders(key)
    log = {}
    bl = sheet(f"SIM_{key}_blue", P, blue[0], blue[1], -w / 2 - blue[2], w / 2 + blue[2], MT + 0.02, res, tile=0.6)
    cloth(bl, frames[0], mass=0.5, tension=20, bending=1.2)
    log["blue_s"] = run(frames[0])
    bake(bl, up=(0, 0, 1))
    as_collider(bl)
    sp = sheet(f"SIM_{key}_spread", P, spread[0], L + spread[1], -w / 2 - spread[2], w / 2 + spread[2], MT + 0.05, res, tile=tile)
    cloth(sp, frames[1], mass=0.4, tension=18, bending=0.8, grow=grow)
    log["spread_s"] = run(frames[1])
    bake(sp, up=(0, 0, 1))
    for m in list(bl.modifiers):
        bl.modifiers.remove(m)
    log["blue"] = bounds(bl)
    log["spread"] = bounds(sp)
    drop("TMP_")
    return log


def duvet(key, u0=0.52, over=0.10, frames=50, grow=0.06, res=0.025):
    """Thick duvet lying inside the bed frame, a little oversized so it rumples."""
    b = BEDS[key]
    P, w, L = b["P"], b["w"], b["L"]
    bed_colliders(key, rails=True)
    d = sheet(f"SIM_{key}_duvet", P, u0, L - 0.07, -w / 2 - over, w / 2 + over, MT + 0.04, res, tile=0.9)
    cloth(d, frames, mass=0.6, tension=15, bending=1.2, grow=grow)
    t = run(frames)
    bake(d, up=(0, 0, 1))
    log = {"duvet_s": t, "duvet": bounds(d)}
    drop("TMP_")
    return log


# ---------------------------------------------------------------- pillows
def pillow(name, w=0.72, d=0.48, res=0.016, pressure=5.0, frames=28, seed=1):
    """Two rectangles of cotton sewn at the rim and inflated: real seams, corner ears and puckers."""
    rnd = random.Random(seed)
    nx, ny = round(w / res), round(d / res)
    pts, uvs = [], []
    for side in (1, -1):
        for j in range(ny + 1):
            for i in range(nx + 1):
                x, y = -w / 2 + w * i / nx, -d / 2 + d * j / ny
                edge = min(i, nx - i, j, ny - j)
                z = side * (0.002 * min(edge, 3) / 3 + rnd.uniform(0, 0.0008))
                pts.append((x, y, z if edge else 0.0))
                uvs.append((x / 0.9, y / 0.9))
    off = (nx + 1) * (ny + 1)
    faces = []
    for j in range(ny):
        for i in range(nx):
            k = j * (nx + 1) + i
            faces.append((k, k + 1, k + nx + 2, k + nx + 1))
            faces.append((off + k, off + k + nx + 1, off + k + nx + 2, off + k + 1))
    me = bpy.data.meshes.new(name)
    me.from_pydata(pts, [], faces)
    uvl = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            uvl.data[li].uv = uvs[me.loops[li].vertex_index]
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(me)
    bm.free()
    ob = _link(bpy.data.objects.new(name, me))
    cloth(ob, frames, quality=8, mass=0.25, tension=30, bending=0.08, selfcol=False, pressure=pressure,
          gravity=0.0, collide=False, air=3.0)
    return ob


# ---------------------------------------------------------------- eyelet curtains
def _half_wave(sr, sf):
    """Amplitude and x(s) table for half a sine wave of chord sr and arc length sf."""
    def arc(A, n=200):
        L, px, py = 0.0, 0.0, 0.0
        tab = [(0.0, 0.0)]
        for i in range(1, n + 1):
            x = sr * i / n
            y = A * math.sin(math.pi * x / sr)
            L += math.hypot(x - px, y - py)
            px, py = x, y
            tab.append((L, x))
        return L, tab
    lo, hi = 0.0, sr * 2
    for _ in range(40):
        mid = (lo + hi) / 2
        if arc(mid)[0] < sf:
            lo = mid
        else:
            hi = mid
    A = (lo + hi) / 2
    return A, arc(A)[1]


def curtain(name, axis, wall, a0, a1, z0, z1, side, fullness=1.35, rod=0.075, ring=0.105, res=0.016, vres=0.03,
            frames=45, bending=0.06, seed=1, stripe=0.8, tension=60.0, jitter=0.012):
    """Fabric panel hung on eyelets: starts gathered in S-folds on the rod and relaxes under gravity
    toward its flat rest shape, so the folds open and wander toward the hem like real cloth."""
    rnd = random.Random(seed)
    W = a1 - a0
    N = max(2, 2 * round(W / (2 * ring)))
    sr = W / N
    sf = sr * fullness
    A, tab = _half_wave(sr, sf)
    Wf = N * sf
    nu = round(Wf / res)
    nv = round((z1 - z0) / vres)
    ph = rnd.uniform(0, 6.28)

    def gathered(s):
        k = min(N - 1, int(s / sf))
        loc = s - k * sf
        j = min(len(tab) - 2, max(0, int(loc / sf * (len(tab) - 1))))
        (L0, x0), (L1, x1) = tab[j], tab[j + 1]
        x = x0 + (x1 - x0) * ((loc - L0) / (L1 - L0) if L1 > L0 else 0)
        y = A * math.sin(math.pi * x / sr) * (1 if k % 2 == 0 else -1)
        return a0 + k * sr + x, y

    flat, gath, uvs, pins = [], [], [], []
    for j in range(nv + 1):
        z = z0 + (z1 - z0) * j / nv
        for i in range(nu + 1):
            s = Wf * i / nu
            a, y = gathered(s)
            a += jitter * (1 - (z - z0) / (z1 - z0)) * math.sin(s * 2.3 + ph)
            dw = rod + y
            gath.append((wall + side * dw, a, z) if axis == "y" else (a, wall + side * dw, z))
            af = a0 + W / 2 + (s - Wf / 2)
            flat.append((wall + side * rod, af, z) if axis == "y" else (af, wall + side * rod, z))
            uvs.append((s / stripe, (z - z0) / stripe))
            near = abs(s / sf - round(s / sf)) * sf
            if z >= z1 - 0.075 and near < res * 1.1:
                pins.append(j * (nu + 1) + i)
    ob = grid(name, flat, nu, nv, uvs)
    ob.shape_key_add(name="Basis")
    k = ob.shape_key_add(name="gathered")
    for i, co in enumerate(gath):
        k.data[i].co = co
    k.value = 1.0
    vg = ob.vertex_groups.new(name="pin")
    vg.add(pins, 1.0, "REPLACE")
    cloth(ob, frames, quality=6, mass=0.25, tension=tension, bending=bending, selfcol=False, pin="pin",
          rest_key=ob.data.shape_keys.key_blocks["Basis"], air=2.0, dist=0.004)
    ob["rings"] = [a0 + i * sr for i in range(N + 1)]
    ob["ring_z"] = z1 - 0.04
    ob["rod"] = rod
    return ob


# ---------------------------------------------------------------- quick look
def preview(target_file, cam, look, lens=24, res=(640, 360), spp=20, sun=(0.9, 0.2, 0.6)):
    """Clay Cycles still for judging shapes on the test bench."""
    cd = bpy.data.cameras.new("TMP_cam")
    cd.lens = lens
    co = _link(bpy.data.objects.new("TMP_cam", cd), "TMP")
    co.location = cam
    d = Vector(look) - Vector(cam)
    co.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    ld = bpy.data.lights.new("TMP_sun", "SUN")
    ld.energy = 1.6
    ld.angle = 0.3
    lo = _link(bpy.data.objects.new("TMP_sun", ld), "TMP")
    lo.rotation_euler = sun
    if not sc.world:
        sc.world = bpy.data.worlds.new("W")
    sc.world.use_nodes = True
    bg = next(n for n in sc.world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.8, 0.85, 0.9, 1)
    bg.inputs[1].default_value = 0.35
    clay = bpy.data.materials.get("TMP_clay") or bpy.data.materials.new("TMP_clay")
    clay.diffuse_color = (0.45, 0.45, 0.47, 1)
    sc.view_layers[0].material_override = clay
    r = sc.render
    r.engine = "CYCLES"
    sc.cycles.samples = spp
    sc.cycles.use_denoising = True
    r.resolution_x, r.resolution_y, r.resolution_percentage = res[0], res[1], 100
    sc.camera = co
    r.image_settings.media_type = "IMAGE"
    r.image_settings.file_format = "JPEG"
    r.filepath = str(target_file.path)
    t = time.time()
    bpy.ops.render.render(write_still=True)
    target_file.publish()
    sc.view_layers[0].material_override = None
    drop("TMP_")
    return round(time.time() - t, 1)
