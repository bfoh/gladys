"""De Gladys Memorial Lodge - interior film scene.

Builds the corridor (entered through the white arch), the Standard, Executive
and Family Twin rooms, their lights and one continuous camera flight.

    blender -b --factory-startup -P build_interior.py -- --tex ./tex --out interior.blend [--stills DIR --res 960]

Metres, Z up. The corridor runs along +Y; the rooms open off its left wall
(x < 0) in the order Standard, Executive, and the Family Twin behind the end wall.
References: media-src/blender-ref/ and pics/. Plan: docs/INTERIOR-FILM.md.
"""
import bpy, bmesh, math, sys, os, argparse
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--tex", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "tex"))
ap.add_argument("--out", default="")
ap.add_argument("--stills", default="")
ap.add_argument("--frames", default="20,150,300,400,500,560,830,1080")
ap.add_argument("--res", type=int, default=960)
ap.add_argument("--samples", type=int, default=32)
ap.add_argument("--engine", default="eevee", choices=["eevee", "cycles"])
ap.add_argument("--sims", default="", help=".blend holding the cloth-simulated SIM_* objects (see simlib.py)")
A = ap.parse_args(argv)
TEX = os.path.abspath(A.tex)

# ---------------------------------------------------------------- reset
for _ob in list(bpy.data.objects):
    if not _ob.name.startswith("SIM_"): bpy.data.objects.remove(_ob, do_unlink=True)
for _c in list(bpy.data.collections): bpy.data.collections.remove(_c)
for _coll in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras, bpy.data.images, bpy.data.worlds):
    for _d in list(_coll):
        if _d.users == 0: _coll.remove(_d)
scene = bpy.context.scene
FPS, END = 24, 1100
scene.render.fps = FPS
scene.frame_start, scene.frame_end = 0, END

COLS = {}
def col(name):
    if name not in COLS:
        c = bpy.data.collections.new(name)
        scene.collection.children.link(c)
        COLS[name] = c
    return COLS[name]

def link(ob, c):
    col(c).objects.link(ob)
    return ob

# cloth-simulated soft goods (bedding, pillows, curtains): already in this file, or appended from --sims
SIMS = {o.name: o for o in bpy.data.objects if o.name.startswith("SIM_")}
if A.sims and os.path.exists(A.sims):
    for _o in SIMS.values():   # a library on disk always wins over copies saved in the scene
        _me = _o.data
        bpy.data.objects.remove(_o, do_unlink=True)
        if _me.users == 0: bpy.data.meshes.remove(_me)
    with bpy.data.libraries.load(A.sims, link=False) as (_src, _dst):
        _dst.objects = [n for n in _src.objects if n.startswith("SIM_")]
    SIMS = {o.name: o for o in _dst.objects if o is not None}
for _o in SIMS.values():
    for _m in list(_o.modifiers): _o.modifiers.remove(_m)
    _o.location = (0, 0, 0); _o.rotation_euler = (0, 0, 0); _o.hide_render = False; _o.hide_viewport = False
    link(_o, "sim")

# ---------------------------------------------------------------- materials
MATS = {}
def _principled(m):
    return next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")

ALIASES = {"Emission Color": ("Emission Color", "Emission"), "Coat Weight": ("Coat Weight", "Clearcoat"),
           "Coat Roughness": ("Coat Roughness", "Clearcoat Roughness"), "Sheen Weight": ("Sheen Weight", "Sheen"),
           "Subsurface Weight": ("Subsurface Weight", "Subsurface"), "Specular IOR Level": ("Specular IOR Level", "Specular")}

def inp(node, key):
    for k in ALIASES.get(key, (key,)):
        if k in node.inputs:
            return node.inputs[k]
    return None

def _set(bsdf, key, val):
    i = inp(bsdf, key)
    if i is not None:
        i.default_value = val

def mat(name, color=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, image=None, emit=None, emit_strength=0.0,
        translucent=0.0, coat=0.0, tint=None):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = _principled(m)
    _set(b, "Base Color", (*color, 1))
    _set(b, "Roughness", rough)
    _set(b, "Metallic", metal)
    if coat:
        _set(b, "Coat Weight", coat)
    if image and not os.path.exists(os.path.join(TEX, image)):
        image = None
    if image:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(os.path.join(TEX, image), check_existing=True)
        col_out = tex.outputs["Color"]
        if tint:
            mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"
            mx.inputs["Factor"].default_value = 1.0
            mx.inputs[7].default_value = (*tint, 1)
            nt.links.new(col_out, mx.inputs[6]); col_out = mx.outputs[2]
        nt.links.new(col_out, b.inputs["Base Color"])
        if emit_strength:
            nt.links.new(col_out, inp(b, "Emission Color"))
    if emit:
        _set(b, "Emission Color", (*emit, 1))
    if emit_strength:
        _set(b, "Emission Strength", emit_strength)
    if translucent:
        out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
        tr = nt.nodes.new("ShaderNodeBsdfTranslucent")
        mix = nt.nodes.new("ShaderNodeMixShader")
        mix.inputs[0].default_value = translucent
        if image:
            nt.links.new(col_out, tr.inputs["Color"])
        else:
            tr.inputs["Color"].default_value = (*color, 1)
        nt.links.new(b.outputs[0], mix.inputs[1])
        nt.links.new(tr.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], out.inputs["Surface"])
    MATS[name] = m
    return m

def wood_mat(name, light, dark, rough=0.4, scale=6.0, coat=0.25):
    """Procedural grain: stretched wave bands mixed between two wood tones."""
    if name in MATS:
        return MATS[name]
    m = mat(name, light, rough, coat=coat)
    nt = m.node_tree; b = _principled(m)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.0, 1.0, 9.0)
    wv = nt.nodes.new("ShaderNodeTexWave"); wv.inputs["Scale"].default_value = scale
    wv.inputs["Distortion"].default_value = 7.0; wv.inputs["Detail"].default_value = 3.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*dark, 1); ramp.color_ramp.elements[1].color = (*light, 1)
    ramp.color_ramp.elements[0].position = 0.25; ramp.color_ramp.elements[1].position = 0.8
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], wv.inputs["Vector"])
    nt.links.new(wv.outputs["Color"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    MATS[name] = m
    return m

# palette, sampled by eye from pics/
M = dict(
    peach=mat("corridor_wall_peach", (0.95, 0.52, 0.27), 0.7),
    white=mat("white_paint", (0.86, 0.86, 0.84), 0.6),
    roomwall=mat("room_wall_grey", (0.72, 0.73, 0.74), 0.75),
    skirting=mat("skirting_dark", (0.10, 0.10, 0.10), 0.4),
    skirting_l=mat("skirting_grey", (0.42, 0.42, 0.41), 0.5),
    slate=mat("floor_slate", image="floor-slate.jpg", rough=0.22),
    pine=mat("ceiling_pine", image="ceiling-pine.jpg", rough=0.45),
    door=mat("door_veneer", image="door-leaf.jpg", rough=0.35, coat=0.3),
    door_dark=mat("door_dark_wood", (0.17, 0.11, 0.08), 0.45),
    frame_oak=mat("door_frame_oak", (0.55, 0.30, 0.10), 0.4),
    win=mat("window_frame", (0.035, 0.037, 0.04), 0.55),
    glass=mat("window_glass", (0.045, 0.06, 0.10), 0.03, 1.0),
    black=mat("black_metal", (0.02, 0.02, 0.02), 0.35, 0.6),
    chrome=mat("chrome", (0.8, 0.8, 0.8), 0.15, 1.0),
    fan=mat("fan_brown", (0.025, 0.014, 0.010), 0.3),
    sheet=mat("sheet_white", (0.88, 0.88, 0.88), 0.85),
    blue=mat("throw_royal_blue", (0.03, 0.10, 0.60), 0.75),
    bedspread=mat("bedspread_tile", image="bedspread-tile.jpg", rough=0.8),
    palm=mat("duvet_palm", image="duvet-palm.jpg", rough=0.85),
    curtain=mat("curtain_stripe", image="curtain-stripe.jpg", rough=0.85, translucent=0.3, tint=(0.72, 0.50, 0.28)),
    curtain_sun=mat("curtain_stripe_sunlit", image="curtain-stripe.jpg", rough=0.85, translucent=0.35, emit_strength=0.12, tint=(0.70, 0.46, 0.24)),
    pine_wood=mat("pine_furniture", (0.78, 0.56, 0.30), 0.45, coat=0.2),
    walnut=mat("walnut", (0.20, 0.10, 0.05), 0.4, coat=0.2),
    walnut_l=mat("walnut_light", (0.55, 0.32, 0.14), 0.45),
    bedwhite=mat("bed_white_paint", (0.85, 0.85, 0.83), 0.4),
    gold=mat("mustard_gold", (0.78, 0.55, 0.05), 0.35),
    red=mat("red_fabric", (0.60, 0.02, 0.03), 0.55),
    redgloss=mat("red_gloss", (0.55, 0.01, 0.02), 0.15),
    flower_w=mat("flower_white", (0.9, 0.9, 0.9), 0.6),
    plastic_w=mat("plastic_white", (0.9, 0.9, 0.88), 0.3),
    fridge_g=mat("fridge_grey", (0.18, 0.18, 0.19), 0.3, 0.5),
    screen=mat("tv_screen", (0.005, 0.005, 0.006), 0.08),
    wardrobe=mat("wardrobe_cream", (0.85, 0.75, 0.50), 0.5),
    table=mat("table_birch", (0.70, 0.55, 0.38), 0.4),
    portrait=mat("print_portrait", image="portrait.jpg", rough=0.5),
    print_exec=mat("print_executive", image="print-executive.jpg", rough=0.5),
    print_std=mat("print_standard", image="print-standard.jpg", rough=0.5),
    print_twin=mat("print_twin", (0.86, 0.84, 0.80), 0.5),
    frame_gold=mat("frame_gold", (0.65, 0.48, 0.22), 0.3, 0.8),
    led_orange=mat("led_orange", (1, 0.4, 0.1), emit=(1.0, 0.27, 0.03), emit_strength=11),
    led_violet=mat("led_violet", (0.7, 0.3, 1), emit=(0.75, 0.35, 1.0), emit_strength=6),
    lamp=mat("lamp_disc", (1, 1, 1), emit=(1.0, 0.95, 0.88), emit_strength=40),
    daylight=mat("window_daylight", (1, 1, 1), emit=(1.0, 0.95, 0.88), emit_strength=6),
)
M["brass"] = mat("brushed_brass", (0.78, 0.60, 0.32), 0.32, 1.0)
M["leaf"] = mat("leaf_green", (0.05, 0.16, 0.04), 0.55)
M["stem"] = mat("stem_green", (0.08, 0.20, 0.05), 0.6)
M["rose"] = mat("rose_red", (0.55, 0.01, 0.03), 0.5)
_set(_principled(M["rose"]), "Subsurface Weight", 0.2)
M["rose_w"] = mat("rose_white", (0.92, 0.90, 0.88), 0.5)
_set(_principled(M["rose_w"]), "Subsurface Weight", 0.2)
for key, img in (("print_std", "print-standard-hd.png"), ("print_exec", "print-executive-hd.png"),
                 ("print_twin", "print-twin-hd.png"), ("portrait", "portrait-hd.png")):
    if os.path.exists(os.path.join(TEX, img)):
        MATS.pop(M[key].name, None)
        M[key] = mat(key + "_hd", image=img, rough=0.45, coat=0.6)
        _set(_principled(M[key]), "Coat Roughness", 0.04)
M["label"] = mat("energy_label", (0.95, 0.78, 0.10), 0.5)
M["vent"] = mat("vent_dark", (0.25, 0.25, 0.25), 0.5)

# ---------------------------------------------------------------- v3 materials: scanned detail maps (Poly Haven, CC0) and patterns
PH = os.path.join(TEX, "ph")
ALIASES["Transmission Weight"] = ("Transmission Weight", "Transmission")

def _img(nt, path, noncolor=True, box_proj=True):
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(path, check_existing=True)
    if noncolor:
        t.image.colorspace_settings.name = "Non-Color"
    if box_proj:
        t.projection = "BOX"; t.projection_blend = 0.25
    return t

def _objmap(nt, size, rot=(0, 0, 0)):
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1 / size, 1 / size, 1 / size)
    mp.inputs["Rotation"].default_value = rot
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    return mp.outputs["Vector"]

def _chain_bump(nt, b, height, strength, dist, invert=False):
    """Add a bump layer in front of whatever already drives the normal."""
    bp = nt.nodes.new("ShaderNodeBump"); bp.invert = invert
    bp.inputs["Strength"].default_value = strength
    if "Distance" in bp.inputs:
        bp.inputs["Distance"].default_value = dist
    nt.links.new(height, bp.inputs["Height"])
    if b.inputs["Normal"].is_linked:
        nt.links.new(b.inputs["Normal"].links[0].from_socket, bp.inputs["Normal"])
    nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return bp

def detail(m, name, size=0.5, bump=0.3, dist=0.002, rough=None, sheen=None):
    """Height (and optionally roughness) map of a scanned surface, box-projected in object space; size = metres per tile."""
    nt = m.node_tree; b = _principled(m)
    if sheen is not None:
        _set(b, "Sheen Weight", sheen)
    dp = os.path.join(PH, name + "_disp.jpg"); rp = os.path.join(PH, name + "_rough.jpg")
    if not os.path.exists(dp):
        nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 300.0 / size
        nt.links.new(nt.nodes.new("ShaderNodeTexCoord").outputs["Object"], nz.inputs["Vector"])
        _chain_bump(nt, b, nz.outputs[0], bump * 0.3, dist)
        return m
    vec = _objmap(nt, size)
    d = _img(nt, dp); nt.links.new(vec, d.inputs["Vector"])
    _chain_bump(nt, b, d.outputs["Color"], bump, dist)
    if rough is not None and os.path.exists(rp):
        rr = _img(nt, rp); nt.links.new(vec, rr.inputs["Vector"])
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["To Min"].default_value = rough[0]; mr.inputs["To Max"].default_value = rough[1]
        nt.links.new(rr.outputs["Color"], mr.inputs["Value"]); nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    return m

def wood_tex(name, base, tint=(1, 1, 1), rough=0.35, coat=0.25, size=1.0, fallback=((0.80, 0.58, 0.32), (0.58, 0.36, 0.15)),
             rot=(0, 0, 0), bump=0.12, uv=False):
    """Scanned veneer (colour, height, roughness), tinted; box-projected unless uv=True."""
    if name in MATS:
        return MATS[name]
    p = os.path.join(PH, base + "_diffuse.jpg")
    if not os.path.exists(p):
        MATS[name] = wood_mat(name, fallback[0], fallback[1], rough)
        return MATS[name]
    m = mat(name, fallback[0], rough, coat=coat)
    nt = m.node_tree; b = _principled(m)
    _set(b, "Coat Roughness", 0.08)
    vec = None if uv else _objmap(nt, size, rot)
    def tex(path, noncolor):
        t = _img(nt, path, noncolor, box_proj=not uv)
        if vec is not None:
            nt.links.new(vec, t.inputs["Vector"])
        return t
    t = tex(p, False)
    mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"
    mx.inputs["Factor"].default_value = 1.0; mx.inputs[7].default_value = (*tint, 1)
    mx.clamp_result = False
    nt.links.new(t.outputs["Color"], mx.inputs[6]); nt.links.new(mx.outputs[2], b.inputs["Base Color"])
    dp = os.path.join(PH, base + "_disp.jpg")
    if os.path.exists(dp):
        _chain_bump(nt, b, tex(dp, True).outputs["Color"], bump, 0.001)
    rp = os.path.join(PH, base + "_rough.jpg")
    if os.path.exists(rp):
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["To Min"].default_value = max(0.03, rough - 0.08); mr.inputs["To Max"].default_value = rough + 0.12
        nt.links.new(tex(rp, True).outputs["Color"], mr.inputs["Value"]); nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    return m

def ramp_stripes(name, stops, period, coord="Object", axis="X", rough=0.8):
    """Hard-edged stripes along one axis. stops = [(start 0..1, (r, g, b)), ...], repeated every `period` units."""
    if name in MATS:
        return MATS[name]
    m = mat(name, stops[0][1], rough)
    nt = m.node_tree; b = _principled(m)
    tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = 1 / period
    frc = nt.nodes.new("ShaderNodeMath"); frc.operation = "FRACT"; frc.name = "frac"
    ramp = nt.nodes.new("ShaderNodeValToRGB"); ramp.name = "stripes"
    ramp.color_ramp.interpolation = "CONSTANT"
    els = ramp.color_ramp.elements
    els[0].position = 0.0; els[0].color = (*stops[0][1], 1)
    els[1].position = stops[1][0]; els[1].color = (*stops[1][1], 1)
    for pos, colr in stops[2:]:
        e = els.new(pos); e.color = (*colr, 1)
    nt.links.new(tc.outputs[coord], sep.inputs[0])
    nt.links.new(sep.outputs[axis], mul.inputs[0])
    nt.links.new(mul.outputs[0], frc.inputs[0])
    nt.links.new(frc.outputs[0], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    return m

def curtain_mat(name="curtain_stripes_v3", Y=(0.80, 0.68, 0.38), K=(0.03, 0.027, 0.025), pos=(0.0, 0.421, 0.632, 0.789), seq="YKYK",
                thru_y=(1.0, 0.86, 0.56), thru_k=(0.05, 0.025, 0.012), period=0.19, mix=0.42):
    """The lodge's eyelet curtains: butter-yellow and black stripes; light from behind turns them cream and brown."""
    cols = [Y if ch == "Y" else K for ch in seq]
    m = ramp_stripes(name, list(zip(pos, cols)), period / 0.8, coord="UV", rough=0.55)
    nt = m.node_tree; b = _principled(m)
    _set(b, "Sheen Weight", 0.3)
    r2 = nt.nodes.new("ShaderNodeValToRGB"); r2.color_ramp.interpolation = "CONSTANT"
    els = r2.color_ramp.elements
    thru = [thru_y if ch == "Y" else thru_k for ch in seq]
    els[0].position = 0.0; els[0].color = (*thru[0], 1); els[1].position = pos[1]; els[1].color = (*thru[1], 1)
    for p_, c_ in zip(pos[2:], thru[2:]):
        e = els.new(p_); e.color = (*c_, 1)
    nt.links.new(nt.nodes["frac"].outputs[0], r2.inputs["Fac"])
    tr = nt.nodes.new("ShaderNodeBsdfTranslucent"); nt.links.new(r2.outputs["Color"], tr.inputs["Color"])
    mixs = nt.nodes.new("ShaderNodeMixShader"); mixs.inputs[0].default_value = mix
    out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
    nt.links.new(b.outputs[0], mixs.inputs[1]); nt.links.new(tr.outputs[0], mixs.inputs[2])
    nt.links.new(mixs.outputs[0], out.inputs["Surface"])
    return detail(m, "crepe_satin", 0.25, 0.15, 0.0008)

def quilted(m, p=0.11, strength=0.45, dist=0.008):
    """Diamond quilting as a bump: a puff inside every diamond of the stitch lines (p in UV units)."""
    nt = m.node_tree; b = _principled(m)
    tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["UV"], sep.inputs[0])
    def wave(op):
        a = nt.nodes.new("ShaderNodeMath"); a.operation = op
        nt.links.new(sep.outputs["X"], a.inputs[0]); nt.links.new(sep.outputs["Y"], a.inputs[1])
        k = nt.nodes.new("ShaderNodeMath"); k.operation = "MULTIPLY"; k.inputs[1].default_value = math.pi / p
        s = nt.nodes.new("ShaderNodeMath"); s.operation = "SINE"
        ab = nt.nodes.new("ShaderNodeMath"); ab.operation = "ABSOLUTE"
        nt.links.new(a.outputs[0], k.inputs[0]); nt.links.new(k.outputs[0], s.inputs[0]); nt.links.new(s.outputs[0], ab.inputs[0])
        return ab.outputs[0]
    mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"
    nt.links.new(wave("ADD"), mul.inputs[0]); nt.links.new(wave("SUBTRACT"), mul.inputs[1])
    pw = nt.nodes.new("ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = 0.6
    nt.links.new(mul.outputs[0], pw.inputs[0])
    _chain_bump(nt, b, pw.outputs[0], strength, dist)
    return m

def tile_mat(name, color, grout, size=(0.6, 0.6), rough=0.3, var=0.05, offset=0.0, tex=None, tint=(1, 1, 1), tex_size=1.4, desat=1.0):
    """Floor tiles: recessed, rougher grout lines; optional scanned surface under the tile colour."""
    if name in MATS:
        return MATS[name]
    m = mat(name, color, rough)
    nt = m.node_tree; b = _principled(m)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    br = nt.nodes.new("ShaderNodeTexBrick"); br.offset = offset
    br.inputs["Scale"].default_value = 1.0
    br.inputs["Brick Width"].default_value = size[0]; br.inputs["Row Height"].default_value = size[1]
    br.inputs["Mortar Size"].default_value = 0.0025
    nt.links.new(tc.outputs["Object"], br.inputs["Vector"])
    p = os.path.join(PH, (tex or "-") + "_diffuse.jpg")
    if tex and os.path.exists(p):
        br.inputs["Color1"].default_value = (1 - var, 1 - var, 1 - var, 1); br.inputs["Color2"].default_value = (1, 1, 1, 1)
        br.inputs["Mortar"].default_value = (*[g / max(c_, 0.01) for g, c_ in zip(grout, color)], 1)
        t = _img(nt, p, False); nt.links.new(_objmap(nt, tex_size), t.inputs["Vector"])
        m1 = nt.nodes.new("ShaderNodeMix"); m1.data_type = "RGBA"; m1.blend_type = "MULTIPLY"
        m1.inputs["Factor"].default_value = 1.0; m1.inputs[7].default_value = (*tint, 1)
        hs = nt.nodes.new("ShaderNodeHueSaturation"); hs.inputs["Saturation"].default_value = desat
        nt.links.new(t.outputs["Color"], hs.inputs["Color"]); nt.links.new(hs.outputs["Color"], m1.inputs[6])
        m2 = nt.nodes.new("ShaderNodeMix"); m2.data_type = "RGBA"; m2.blend_type = "MULTIPLY"
        m2.inputs["Factor"].default_value = 1.0
        nt.links.new(m1.outputs[2], m2.inputs[6]); nt.links.new(br.outputs["Color"], m2.inputs[7])
        nt.links.new(m2.outputs[2], b.inputs["Base Color"])
    else:
        br.inputs["Color1"].default_value = (*[c_ * (1 - var) for c_ in color], 1)
        br.inputs["Color2"].default_value = (*[min(1, c_ * (1 + var)) for c_ in color], 1)
        br.inputs["Mortar"].default_value = (*grout, 1)
        nt.links.new(br.outputs["Color"], b.inputs["Base Color"])
    _chain_bump(nt, b, br.outputs["Fac"], 0.7, 0.0015, invert=True)
    ma = nt.nodes.new("ShaderNodeMath"); ma.operation = "MULTIPLY_ADD"
    ma.inputs[1].default_value = 0.5; ma.inputs[2].default_value = rough
    nt.links.new(br.outputs["Fac"], ma.inputs[0]); nt.links.new(ma.outputs[0], b.inputs["Roughness"])
    return m

def glass_mat(name):
    if name in MATS:
        return MATS[name]
    m = mat(name, (1, 1, 1), 0.02)
    _set(_principled(m), "Transmission Weight", 1.0)
    return m

def _uvscale(m, s):
    """Print size: scale the UVs of the material's own (flat-mapped) picture."""
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type == "TEX_IMAGE" and n.projection == "FLAT" and not n.inputs["Vector"].is_linked:
            tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping")
            mp.inputs["Scale"].default_value = (s, s, s)
            nt.links.new(tc.outputs["UV"], mp.inputs["Vector"]); nt.links.new(mp.outputs["Vector"], n.inputs["Vector"])

def _grade(m, gamma=1.0, sat=1.0):
    """Deepen or mute the material's own picture (gamma > 1 darkens the mid-tones)."""
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type == "TEX_IMAGE" and n.projection == "FLAT":
            outs = [l.to_socket for l in n.outputs["Color"].links]
            g = nt.nodes.new("ShaderNodeGamma"); g.inputs["Gamma"].default_value = gamma
            hs = nt.nodes.new("ShaderNodeHueSaturation"); hs.inputs["Saturation"].default_value = sat
            nt.links.new(n.outputs["Color"], g.inputs["Color"]); nt.links.new(g.outputs["Color"], hs.inputs["Color"])
            for s_ in outs:
                nt.links.new(hs.outputs["Color"], s_)

WALL = dict(size=1.2, bump=0.18, dist=0.0012, rough=(0.55, 0.8))
M["peach"] = detail(mat("corridor_peach_v3", (0.93, 0.55, 0.32), 0.7), "beige_wall_001", **WALL)
M["white"] = detail(mat("white_paint_v3", (0.90, 0.90, 0.88), 0.6), "beige_wall_001", **WALL)
M["roomwall"] = detail(mat("room_wall_v3", (0.84, 0.84, 0.83), 0.75), "beige_wall_001", **WALL)
M["sheet"] = detail(mat("sheet_cotton_v3", (0.90, 0.90, 0.89), 0.8), "stretch_poplin", 0.3, 0.25, 0.0008, sheen=0.1)
M["pillow"] = detail(mat("pillow_cotton_v3", (0.92, 0.92, 0.91), 0.8), "stretch_poplin", 0.3, 0.25, 0.0008, sheen=0.1)
M["blue"] = quilted(detail(mat("throw_blue_v3", (0.004, 0.022, 0.50), 0.55), "polar_fleece", 0.3, 0.3, 0.0015, sheen=0.05))
M["bedspread"] = detail(mat("bedspread_v3", (0.20, 0.26, 0.62), image="bedspread-tile.jpg", rough=0.85), "polar_fleece", 0.35, 0.4, 0.002, sheen=0.1)
M["palm"] = detail(mat("duvet_palm_v3", (0.88, 0.88, 0.88), image="duvet-palm.jpg", rough=0.85), "stretch_poplin", 0.3, 0.3, 0.001, sheen=0.15)
_uvscale(M["bedspread"], 0.45); _grade(M["bedspread"], 1.7, 1.15)
_uvscale(M["palm"], 0.5)
M["red"] = detail(mat("chair_red_v3", (0.40, 0.008, 0.012), 0.7), "rough_linen", 0.12, 0.6, 0.0012, sheen=0.06)
M["curtain"] = curtain_mat()
M["curtain_sun"] = curtain_mat("curtain_twin_v3", Y=(0.66, 0.50, 0.22), K=(0.16, 0.07, 0.03), pos=(0.0, 0.58, 0.82, 0.86, 0.96), seq="YKYKY",
                              thru_y=(1.0, 0.70, 0.28), thru_k=(0.28, 0.11, 0.03), period=0.19, mix=0.55)
M["pine_wood"] = wood_tex("pine_v3", "ash_veneer", (1.8, 1.85, 1.25), 0.3, 0.4, 0.9)
M["walnut"] = wood_tex("walnut_v3", "natural_walnut_veneer", (0.62, 0.42, 0.32), 0.35, 0.3, 0.9, fallback=((0.27, 0.14, 0.07), (0.12, 0.06, 0.03)))
M["amber"] = wood_tex("amber_v3", "cherry_veneer", (1.0, 0.66, 0.36), 0.3, 0.35, 0.7, fallback=((0.62, 0.38, 0.17), (0.40, 0.22, 0.09)))
M["walnut_l"] = M["amber"]
M["table"] = wood_tex("table_v3", "bamboo_veneer", (1.0, 0.92, 0.80), 0.3, 0.3, 0.8, fallback=((0.74, 0.60, 0.43), (0.58, 0.44, 0.29)))
M["pine"] = wood_tex("ceiling_boards_v3", "ash_veneer", (1.8, 1.72, 1.3), 0.14, 0.5, fallback=((0.80, 0.66, 0.45), (0.70, 0.55, 0.35)), uv=True)
M["tile_dark"] = tile_mat("floor_std_v3", (0.11, 0.065, 0.045), (0.03, 0.02, 0.015), (1.2, 0.3), 0.16, 0.12, 0.5,
                          tex="natural_walnut_veneer", tint=(0.55, 0.36, 0.28), tex_size=1.2)
M["tile_light"] = tile_mat("floor_exe_v3", (0.17, 0.168, 0.165), (0.09, 0.09, 0.088), (0.8, 0.8), 0.45, 0.05,
                           tex="marble_01", tint=(0.40, 0.40, 0.405), tex_size=3.0, desat=0.1)
M["tile_white"] = tile_mat("floor_twn_v3", (0.60, 0.60, 0.60), (0.36, 0.36, 0.355), (0.6, 0.6), 0.08, 0.03,
                           tex="marble_01", tint=(1.40, 1.41, 1.44), tex_size=2.4, desat=0.06)
M["armpad"] = mat("arm_pad_grey", (0.06, 0.06, 0.065), 0.5)
M["blackgloss"] = mat("black_gloss", (0.012, 0.012, 0.014), 0.12)
M["glass_clear"] = glass_mat("glass_clear")
M["daylight"] = mat("window_daylight_v3", (1, 1, 1), emit=(1.0, 0.96, 0.90), emit_strength=16)
M["sunlight"] = mat("window_sun_v3", (1, 1, 1), emit=(1.0, 0.86, 0.66), emit_strength=11)
_N = (0.035, 0.035, 0.10)
_O, _R, _G, _V, _Yl = (0.55, 0.22, 0.04), (0.38, 0.04, 0.03), (0.12, 0.25, 0.08), (0.15, 0.05, 0.18), (0.50, 0.40, 0.08)
M["ottoman"] = detail(ramp_stripes("ottoman_v3", [(0.0, _N), (0.10, _R), (0.14, _N), (0.24, _O), (0.27, _N), (0.40, _G), (0.43, _N), (0.52, _R),
                                                  (0.58, _V), (0.70, _Yl), (0.73, _N), (0.84, _O), (0.87, _R), (0.92, _N)],
                                   0.11, "Object", "X", 0.8), "rough_linen", 0.15, 0.5, 0.001, sheen=0.1)
# corridor slate: grout lines of the 4 x 4 checker in the image, as a bump
_s = M["slate"]; _nt = _s.node_tree; _b = _principled(_s)
_set(_b, "Roughness", 0.07)
_grade(_s, 1.0, 0.0)
if _b.inputs["Base Color"].is_linked:
    # real slate comes in mixed lots: every tile of the image's 4 x 4 grid gets its own tone over the grey veining
    _src = _b.inputs["Base Color"].links[0].from_socket
    _tc = _nt.nodes.new("ShaderNodeTexCoord")
    _sc = _nt.nodes.new("ShaderNodeVectorMath"); _sc.operation = "SCALE"; _sc.inputs["Scale"].default_value = 4.0
    _fl = _nt.nodes.new("ShaderNodeVectorMath"); _fl.operation = "FLOOR"
    _wn = _nt.nodes.new("ShaderNodeTexWhiteNoise"); _wn.noise_dimensions = "2D"
    _rp = _nt.nodes.new("ShaderNodeValToRGB"); _rp.color_ramp.interpolation = "CONSTANT"
    _tones = [(0.30, 0.33, 0.38), (0.62, 0.56, 0.47), (0.16, 0.16, 0.17), (0.50, 0.33, 0.24), (0.70, 0.67, 0.62), (0.36, 0.36, 0.37)]
    _els = _rp.color_ramp.elements
    _els[0].position = 0.0; _els[0].color = (*_tones[0], 1); _els[1].position = 1 / 6; _els[1].color = (*_tones[1], 1)
    for _i in range(2, 6):
        _e = _els.new(_i / 6); _e.color = (*_tones[_i], 1)
    _nt.links.new(_tc.outputs["UV"], _sc.inputs[0]); _nt.links.new(_sc.outputs[0], _fl.inputs[0])
    _nt.links.new(_fl.outputs[0], _wn.inputs["Vector"]); _nt.links.new(_wn.outputs["Value"], _rp.inputs["Fac"])
    _m1 = _nt.nodes.new("ShaderNodeMix"); _m1.data_type = "RGBA"; _m1.blend_type = "MULTIPLY"; _m1.clamp_result = False
    _m1.inputs["Factor"].default_value = 1.0
    _m2 = _nt.nodes.new("ShaderNodeMix"); _m2.data_type = "RGBA"; _m2.blend_type = "MULTIPLY"; _m2.clamp_result = False
    _m2.inputs["Factor"].default_value = 1.0; _m2.inputs[7].default_value = (2.4, 2.4, 2.4, 1)
    _nt.links.new(_src, _m1.inputs[6]); _nt.links.new(_rp.outputs["Color"], _m1.inputs[7])
    _nt.links.new(_m1.outputs[2], _m2.inputs[6]); _nt.links.new(_m2.outputs[2], _b.inputs["Base Color"])
_br = _nt.nodes.new("ShaderNodeTexBrick"); _br.offset = 0.0
_br.inputs["Scale"].default_value = 1.0; _br.inputs["Brick Width"].default_value = 0.25; _br.inputs["Row Height"].default_value = 0.25
_br.inputs["Mortar Size"].default_value = 0.0012
_nt.links.new(_nt.nodes.new("ShaderNodeTexCoord").outputs["UV"], _br.inputs["Vector"])
_chain_bump(_nt, _b, _br.outputs["Fac"], 0.7, 0.0015, invert=True)
for _k in ("door", "portrait", "print_std", "print_exec", "print_twin"):
    _set(_principled(M[_k]), "Coat Roughness", 0.05)

# ---------------------------------------------------------------- geometry helpers
def _world_uv(me, tile, offset=Vector()):
    uv = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        n = poly.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co + offset
            if ax == 2:
                u, v = co.x, co.y
            elif ax == 0:
                u, v = co.y, co.z
            else:
                u, v = co.x, co.z
            uv.data[li].uv = (u / tile, v / tile)

def box(name, p0, p1, m, c="props", tile=1.0, bevel=0.0, seg=2, origin=None, subsurf=0):
    """Axis-aligned box from corner p0 to p1. origin = pivot point (for doors)."""
    p0, p1 = Vector(p0), Vector(p1)
    lo = Vector([min(p0[i], p1[i]) for i in range(3)])
    hi = Vector([max(p0[i], p1[i]) for i in range(3)])
    org = Vector(origin) if origin is not None else (lo + hi) / 2
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    d = hi - lo
    for v in bm.verts:
        v.co = Vector((v.co.x * d.x, v.co.y * d.y, v.co.z * d.z)) + (lo + hi) / 2 - org
    bm.to_mesh(me); bm.free()
    _world_uv(me, tile, org)
    me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    ob.location = org
    if bevel:
        bv = ob.modifiers.new("bevel", "BEVEL"); bv.width = bevel; bv.segments = seg
        bv.limit_method = "ANGLE"
    if subsurf:
        ss = ob.modifiers.new("soft", "SUBSURF"); ss.levels = ss.render_levels = subsurf
    return link(ob, c)

def cyl(name, center, r, h, m, c="props", verts=32, r2=None, rot=None):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bm.to_mesh(me); bm.free()
    _world_uv(me, 1.0)
    me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    ob.location = center
    if rot:
        ob.rotation_euler = rot
    for p in me.polygons:
        p.use_smooth = True
    return link(ob, c)

def sphere(name, center, r, m, c="props", scale=(1, 1, 1), sub=2):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bm.to_mesh(me); bm.free()
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    ob.location = center; ob.scale = scale
    return link(ob, c)

def plane(name, corners, m, c="props", uv_fit=True):
    """Quad from 4 corners (counter-clockwise seen from the front); UVs fill 0..1."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([Vector(p) for p in corners], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name="UVMap")
    for li, (u, v) in zip(me.polygons[0].loop_indices, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        uv.data[li].uv = (u, v)
    me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    return link(ob, c)

def wall(name, axis, fixed, a0, a1, z0, z1, thick, m, openings=(), c="walls", inner_sign=1, tile=1.0):
    """A wall along `axis` ('x' or 'y') at `fixed`, from a0 to a1, with rectangular
    openings (center, width, bottom, top). Thickness grows toward inner_sign * -normal."""
    pieces = []
    t0, t1 = (fixed, fixed + thick * inner_sign)
    t0, t1 = min(t0, t1), max(t0, t1)
    def piece(b0, b1, zz0, zz1, i):
        if b1 - b0 < 1e-4 or zz1 - zz0 < 1e-4:
            return
        if axis == "y":
            p0, p1 = (t0, b0, zz0), (t1, b1, zz1)
        else:
            p0, p1 = (b0, t0, zz0), (b1, t1, zz1)
        pieces.append(box(f"{name}_{i}", p0, p1, m, c, tile))
    ops = sorted(openings)
    cur, i = a0, 0
    for (cen, w, ob, ot) in ops:
        s, e = cen - w / 2, cen + w / 2
        piece(cur, s, z0, z1, i); i += 1
        piece(s, e, z0, ob, i); i += 1
        piece(s, e, ot, z1, i); i += 1
        cur = e
    piece(cur, a1, z0, z1, i)
    return pieces

def skirting(name, axis, fixed, a0, a1, side, m, gaps=(), h=0.09, d=0.012):
    """Skirting board on a wall face; side = +1/-1 direction the face points."""
    segs, cur = [], a0
    for (cen, w) in sorted(gaps):
        segs.append((cur, cen - w / 2)); cur = cen + w / 2
    segs.append((cur, a1))
    for i, (s, e) in enumerate(segs):
        if e - s < 0.02:
            continue
        if axis == "y":
            box(f"{name}_{i}", (fixed, s, 0), (fixed + side * d, e, h), m, "trim")
        else:
            box(f"{name}_{i}", (s, fixed, 0), (e, fixed + side * d, h), m, "trim")

def light(name, kind, loc, energy, color=(1, 1, 1), size=0.1, rot=(0, 0, 0), spot=None, c="lights", shadow=True):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy; ld.color = color
    if kind == "AREA":
        ld.size = size
    elif kind in ("POINT", "SPOT"):
        ld.shadow_soft_size = size
    if kind == "SPOT" and spot:
        ld.spot_size = math.radians(spot); ld.spot_blend = 0.6
    if hasattr(ld, "use_shadow"):
        ld.use_shadow = shadow
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc; ob.rotation_euler = rot
    ob.visible_camera = False
    return link(ob, c)

# ---------------------------------------------------------------- layout constants
H = 2.9          # corridor wall height
RH = 2.75        # room ceiling
T = 0.15         # wall thickness
CX = 0.9         # corridor half width
CY1 = 11.0       # corridor end wall (Family Twin door)
DOOR_W, DOOR_H = 0.86, 2.1
STD = dict(y0=1.4, y1=4.4, x1=-5.5, door=1.9, win=3.55)
EXE = dict(y0=4.7, y1=9.6, x1=-5.6, door=5.25, win=8.5)
TWN = dict(x0=-2.4, x1=2.4, y1=15.4)
ARCH_Y, ARCH_W = 1.15, 1.2

# ---------------------------------------------------------------- corridor shell
win_c = 1.35   # window sill centre height
WIN_H, WIN_W = 1.25, 1.0
# left wall (rooms side): door + window per room
lw_open = [(STD["door"], DOOR_W + 0.1, 0, DOOR_H + 0.05), (STD["win"], WIN_W, win_c - WIN_H / 2, win_c + WIN_H / 2),
           (EXE["door"], DOOR_W + 0.1, 0, DOOR_H + 0.05), (EXE["win"], WIN_W, win_c - WIN_H / 2, win_c + WIN_H / 2)]
wall("COR_wall_left", "y", -CX, -0.2, CY1 + T, 0, H, T, M["peach"], lw_open, inner_sign=-1)
# right wall: arch + two windows looking outside
rw_open = [(ARCH_Y, ARCH_W, 0, 2.05), (4.6, WIN_W, win_c - WIN_H / 2, win_c + WIN_H / 2),
           (8.4, WIN_W, win_c - WIN_H / 2, win_c + WIN_H / 2)]
wall("COR_wall_right", "y", CX, -0.2, CY1 + T, 0, H, T, M["peach"], rw_open, inner_sign=1)
# arch: half-disc cut out of the panel above the opening (boolean on one simple box)
arch_panel = next(o for o in COLS["walls"].objects if o.name == "COR_wall_right_2")
cutter = cyl("COR_arch_cutter", (CX + T / 2, ARCH_Y, 2.05), ARCH_W / 2, 0.6, M["white"], "helpers",
             rot=(0, math.radians(90), 0))
cutter.hide_render = True; cutter.display_type = "WIRE"
bo = arch_panel.modifiers.new("arch", "BOOLEAN"); bo.object = cutter; bo.operation = "DIFFERENCE"
# white arch reveal: jambs + a half ring
for s in (-1, 1):
    y = ARCH_Y + s * (ARCH_W / 2 + 0.03)
    box(f"COR_arch_jamb_{s}", (CX - 0.01, y - 0.05, 0), (CX + T + 0.01, y + 0.05, 2.05), M["white"], "trim")
ring = cyl("COR_arch_ring", (CX + T / 2, ARCH_Y, 2.05), ARCH_W / 2 + 0.08, T + 0.02, M["white"], "trim",
           verts=48, rot=(0, math.radians(90), 0))
for nm, kind, r, dz in (("in", "DIFFERENCE", ARCH_W / 2, 0), ("low", "DIFFERENCE", 1.0, -1.0)):
    if nm == "in":
        cut = cyl("COR_arch_ring_cut_in", (CX + T / 2, ARCH_Y, 2.05), ARCH_W / 2, 0.5, M["white"], "helpers",
                  rot=(0, math.radians(90), 0))
    else:
        cut = box("COR_arch_ring_cut_low", (CX - 0.3, ARCH_Y - 1, 1.0), (CX + 0.5, ARCH_Y + 1, 2.05), M["white"], "helpers")
    cut.hide_render = True; cut.display_type = "WIRE"
    m_ = ring.modifiers.new(nm, "BOOLEAN"); m_.object = cut; m_.operation = kind

# end wall with the dark Family Twin door
wall("COR_wall_end", "x", CY1, -CX - T, CX + T, 0, H, T, M["peach"], [(0.0, DOOR_W + 0.1, 0, DOOR_H + 0.05)], inner_sign=1)
wall("COR_wall_start", "x", -0.2, -CX - T, CX + T, 0, H, T, M["peach"], [], inner_sign=-1)
# floor + tray ceiling
box("COR_floor", (-CX, -0.2, -0.05), (CX, CY1, 0), M["slate"], "walls", tile=2.4)
box("COR_ceiling_side_L", (-CX, -0.2, H), (-0.42, CY1, H + 0.05), M["white"], "walls")
box("COR_ceiling_side_R", (0.42, -0.2, H), (CX, CY1, H + 0.05), M["white"], "walls")
box("COR_ceiling_tray", (-0.42, -0.2, H + 0.22), (0.42, CY1, H + 0.27), M["white"], "walls")
for s in (-1, 1):
    box(f"COR_tray_riser_{s}", (s * 0.42 - 0.01, -0.2, H), (s * 0.42 + 0.01, CY1, H + 0.22), M["white"], "walls")
    # orange LED line on the inner edge of each step, violet wash hidden on the side ceiling
    box(f"COR_led_orange_{s}", (s * 0.40 - 0.008, -0.2, H - 0.012), (s * 0.40 + 0.008, CY1, H), M["led_orange"], "lights_geo")
    for k, y in enumerate([1.5, 4.5, 7.5, 10.0]):
        light(f"COR_violet_{s}_{k}", "AREA", (s * 0.66, y, H - 0.2), 42, (0.72, 0.28, 1.0), 0.45,
              rot=(math.pi, 0, 0), shadow=False)
for k, y in enumerate([1.6, 4.4, 7.2, 10.0]):
    cyl(f"COR_downlight_{k}", (0, y, H + 0.215), 0.17, 0.02, M["lamp"], "lights_geo")
    light(f"COR_down_{k}", "AREA", (0, y, H + 0.19), 150, (1.0, 0.92, 0.80), 0.34)
    light(f"COR_up_{k}", "AREA", (0, y, H - 0.25), 30, (1.0, 0.95, 0.90), 0.7, rot=(math.pi, 0, 0), shadow=False)
# close the raised tray at both ends
for nm, y in (("end", CY1), ("start", -0.2 - T)):
    box(f"COR_tray_cap_{nm}", (-0.43, y, H), (0.43, y + T, H + 0.27), M["white"], "walls")
# skirting
skirting("COR_skirt_L", "y", -CX, -0.2, CY1, 1, M["skirting"], [(STD["door"], DOOR_W + 0.1), (EXE["door"], DOOR_W + 0.1)])
skirting("COR_skirt_R", "y", CX, -0.2, CY1, -1, M["skirting"], [(ARCH_Y, ARCH_W + 0.16)])
skirting("COR_skirt_E", "x", CY1, -CX, CX, -1, M["skirting"], [(0.0, DOOR_W + 0.1)])
# black up/down sconces between openings on the left wall, with real light
for k, y in enumerate([2.75, 4.45, 7.4, 9.6]):
    box(f"COR_sconce_{k}", (-CX, y - 0.05, 1.75), (-CX + 0.07, y + 0.05, 1.87), M["black"], "props", bevel=0.005)
    light(f"COR_sconce_up_{k}", "SPOT", (-CX + 0.045, y, 1.885), 150, (1.0, 0.85, 0.65), 0.012, rot=(math.pi, 0, 0), spot=95)
    light(f"COR_sconce_dn_{k}", "SPOT", (-CX + 0.045, y, 1.735), 150, (1.0, 0.85, 0.65), 0.012, rot=(0, 0, 0), spot=95)

# ---------------------------------------------------------------- windows (dark six-pane frames)
def window(name, axis, fixed, cen, side, w=WIN_W, h=WIN_H, zc=win_c, depth=T):
    """Frame centred in the wall's thickness. side=+1 when the wall grows toward +axis."""
    t0, t1 = fixed - side * 0.012, fixed + side * 0.045   # a slim frame at the corridor face
    def bx(nm, a0, a1, z0, z1, m, inset=0.0):
        ta, tb = min(t0, t1) + inset, max(t0, t1) - inset
        if axis == "y":
            box(nm, (ta, a0, z0), (tb, a1, z1), m, "windows")
        else:
            box(nm, (a0, ta, z0), (a1, tb, z1), m, "windows")
    z0, z1, a0, a1, f = zc - h / 2, zc + h / 2, cen - w / 2, cen + w / 2, 0.06
    bx(f"{name}_top", a0, a1, z1 - f, z1, M["win"]); bx(f"{name}_bot", a0, a1, z0, z0 + f, M["win"])
    bx(f"{name}_l", a0, a0 + f, z0, z1, M["win"]); bx(f"{name}_r", a1 - f, a1, z0, z1, M["win"])
    bx(f"{name}_mid", cen - 0.02, cen + 0.02, z0, z1, M["win"], 0.02)
    for i in (1, 2):
        z = z0 + (z1 - z0) * i / 3
        bx(f"{name}_bar{i}", a0, a1, z - 0.015, z + 0.015, M["win"], 0.02)
    bx(f"{name}_glass", a0, a1, z0, z1, M["glass"], 0.0245)

window("COR_win_std", "y", -CX, STD["win"], -1)
window("COR_win_exe", "y", -CX, EXE["win"], -1)
window("COR_win_r1", "y", CX, 4.6, 1)
window("COR_win_r2", "y", CX, 8.4, 1)

# ---------------------------------------------------------------- doors
def door(name, axis, fixed, cen, side, m, hinge=-1, open_frames=None, open_deg=95, frame_m=None):
    """Leaf pivoting on its hinge edge; opens toward `side` (the room). Returns leaf object."""
    w, h, th = DOOR_W, DOOR_H, 0.045
    frame_m = frame_m or M["frame_oak"]
    a_h = cen + hinge * w / 2
    if axis == "y":   # wall along y at x=fixed, room toward side*x
        p0, p1 = (fixed + side * 0.03, cen - w / 2, 0), (fixed + side * 0.03 + side * th, cen + w / 2, h)
        org = (fixed + side * 0.03, a_h, 0)
        for s in (-1, 1):
            box(f"{name}_jamb{s}", (fixed - 0.01 * side, cen + s * (w / 2 + 0.03), 0),
                (fixed + side * (T + 0.01), cen + s * (w / 2 + 0.03) + s * 0.05, h + 0.05), frame_m, "doors")
        box(f"{name}_head", (fixed - 0.01 * side, cen - w / 2 - 0.08, h), (fixed + side * (T + 0.01), cen + w / 2 + 0.08, h + 0.08), frame_m, "doors")
    else:
        p0, p1 = (cen - w / 2, fixed + side * 0.03, 0), (cen + w / 2, fixed + side * 0.03 + side * th, h)
        org = (a_h, fixed + side * 0.03, 0)
        for s in (-1, 1):
            box(f"{name}_jamb{s}", (cen + s * (w / 2 + 0.03), fixed - 0.01 * side, 0),
                (cen + s * (w / 2 + 0.03) + s * 0.05, fixed + side * (T + 0.01), h + 0.05), frame_m, "doors")
        box(f"{name}_head", (cen - w / 2 - 0.08, fixed - 0.01 * side, h), (cen + w / 2 + 0.08, fixed + side * (T + 0.01), h + 0.08), frame_m, "doors")
    leaf = box(f"{name}_leaf", p0, p1, m, "doors", origin=org, bevel=0.004)
    # door face texture: fit UVs to the leaf's big faces
    me = leaf.data
    uv = me.uv_layers["UVMap"]
    lo = Vector([min(v.co[i] for v in me.vertices) for i in range(3)])
    hi = Vector([max(v.co[i] for v in me.vertices) for i in range(3)])
    ax_w = 1 if axis == "y" else 0
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            u = (co[ax_w] - lo[ax_w]) / max(hi[ax_w] - lo[ax_w], 1e-6)
            if poly.normal[ax_w] < 0.5 and ((axis == "y" and poly.normal.x < 0) or (axis == "x" and poly.normal.y < 0)):
                u = 1 - u
            uv.data[li].uv = (u, (co.z - lo.z) / (hi.z - lo.z))
    # lever handle (corridor side)
    hy = cen - hinge * (w / 2 - 0.07)
    if axis == "y":
        box(f"{name}_handle", (fixed + side * 0.03 - side * 0.06, hy - 0.06, 1.0), (fixed + side * 0.03, hy + 0.06, 1.03), M["chrome"], "doors", bevel=0.005)
    else:
        box(f"{name}_handle", (hy - 0.06, fixed + side * 0.03 - side * 0.06, 1.0), (hy + 0.06, fixed + side * 0.03, 1.03), M["chrome"], "doors", bevel=0.005)
    handle = bpy.data.objects[f"{name}_handle"]
    handle.parent = leaf; handle.matrix_parent_inverse = leaf.matrix_world.inverted()
    if open_frames:
        f0, f1 = open_frames
        leaf.rotation_euler = (0, 0, 0); leaf.keyframe_insert("rotation_euler", index=2, frame=f0)
        sign = -hinge * side if axis == "y" else hinge * side
        leaf.rotation_euler = (0, 0, math.radians(open_deg) * sign); leaf.keyframe_insert("rotation_euler", index=2, frame=f1)
    return leaf

# timings (see camera below)
D_STD = (215, 262)
D_EXE = (640, 682)
D_TWN = (895, 940)
door("DOOR_standard", "y", -CX, STD["door"], -1, M["door"], hinge=-1, open_frames=D_STD)
door("DOOR_executive", "y", -CX, EXE["door"], -1, M["door"], hinge=-1, open_frames=D_EXE)
door("DOOR_twin", "x", CY1, 0.0, 1, M["walnut"], hinge=-1, open_frames=D_TWN, frame_m=M["walnut"])

# end-wall portrait, red vase with red + white flowers
_portrait_later = True

def lathe(name, profile, center, m, c="props", segs=40, subsurf=1):
    """Turned shape from (radius, height) pairs, bottom to top; capped at the bottom."""
    me = bpy.data.meshes.new(name)
    verts, faces = [], []
    for (r_, z_) in profile:
        for k in range(segs):
            a_ = k / segs * math.tau
            verts.append((r_ * math.cos(a_), r_ * math.sin(a_), z_))
    for j in range(len(profile) - 1):
        for k in range(segs):
            i0 = j * segs + k; i1 = j * segs + (k + 1) % segs
            faces.append((i0, i1, i1 + segs, i0 + segs))
    faces.append(tuple(reversed(range(segs))))
    me.from_pydata(verts, [], faces)
    me.uv_layers.new(name="UVMap")
    me.materials.append(m)
    for p_ in me.polygons:
        p_.use_smooth = True
    ob = bpy.data.objects.new(name, me); ob.location = center
    if subsurf:
        ss = ob.modifiers.new("soft", "SUBSURF"); ss.levels = ss.render_levels = subsurf
    return link(ob, c)

_rose_tex = None
def rose(name, loc, r, m, c, rnd):
    """Rose head: dense sphere broken into petal-like cells, with a green calyx."""
    global _rose_tex
    if _rose_tex is None:
        _rose_tex = bpy.data.textures.new("rose_cells", "VORONOI")
        _rose_tex.noise_scale = 0.35
    ob = sphere(name, loc, r, m, c, scale=(1, 1, 0.82), sub=3)
    ob.rotation_euler = (rnd.uniform(-0.4, 0.4), rnd.uniform(-0.4, 0.4), rnd.uniform(0, 6.28))
    dp = ob.modifiers.new("petals", "DISPLACE"); dp.texture = _rose_tex; dp.strength = r * 0.45; dp.mid_level = 0.6
    dp.texture_coords = "OBJECT" if False else "LOCAL"
    sphere(name + "_calyx", (loc[0], loc[1], loc[2] - r * 0.75), r * 0.45, M["leaf"], c, scale=(1, 1, 0.5), sub=2)
    return ob

def vase(name, base, h=0.55, r=0.11, c="props", n_flowers=26, m=None):
    """Glossy red vase (turned profile) with a spray of red and white roses, stems and leaves."""
    import random
    rnd = random.Random(sum(map(ord, name)))
    prof = [(r * 0.55, 0.0), (r * 0.85, h * 0.08), (r, h * 0.3), (r * 0.9, h * 0.55), (r * 0.55, h * 0.8),
            (r * 0.48, h * 0.92), (r * 0.62, h)]
    lathe(f"{name}_vase", prof, base, m or M["redgloss"], c)
    top = (base[0], base[1], base[2] + h)
    spread = max(0.08, h * 0.38)
    for i in range(n_flowers):
        a_ = rnd.uniform(0, math.tau); d_ = spread * math.sqrt(rnd.uniform(0, 1))
        z_ = top[2] + h * 0.18 + spread * 0.9 * (1 - (d_ / spread) ** 2) + rnd.uniform(-0.03, 0.03)
        fl = (top[0] + math.cos(a_) * d_, top[1] + math.sin(a_) * d_, z_)
        rr = rnd.uniform(0.032, 0.048) * (h / 0.55) ** 0.4
        rose(f"{name}_rose{i}", fl, rr, M["rose"] if i % 3 else M["rose_w"], c, rnd)
        # stem from the vase mouth to the flower
        mid = Vector(fl) - Vector(top); L_ = mid.length
        st = cyl(f"{name}_stem{i}", ((fl[0] + top[0]) / 2, (fl[1] + top[1]) / 2, (fl[2] + top[2]) / 2), 0.0035, L_, M["stem"], c, verts=8)
        st.rotation_mode = "QUATERNION"; st.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(mid.normalized())
        if i % 2 == 0:
            lf = sphere(f"{name}_leaf{i}", (fl[0] * 0.6 + top[0] * 0.4, fl[1] * 0.6 + top[1] * 0.4, fl[2] * 0.55 + top[2] * 0.45),
                        1.0, M["leaf"], c, scale=(0.045 * h / 0.55 + 0.02, 0.018, 0.003), sub=2)
            lf.rotation_euler = (rnd.uniform(-0.6, 0.6), rnd.uniform(-0.6, 0.6), rnd.uniform(0, 6.28))

vase("COR", (0.55, CY1 - 0.35, 0), h=0.78, r=0.12, n_flowers=34)

# ---------------------------------------------------------------- lobby beyond the arch
LX = CX + T
box("LOB_floor", (LX, -0.6, -0.05), (LX + 3.0, 3.2, 0), M["slate"], "walls", tile=2.4)
box("LOB_ceiling", (LX, -0.6, H), (LX + 3.0, 3.2, H + 0.05), M["white"], "walls")
wall("LOB_wall_far", "y", LX + 3.0, -0.6, 3.2, 0, H, T, M["peach"], inner_sign=1)
wall("LOB_wall_s", "x", -0.6, LX, LX + 3.0, 0, H, T, M["peach"], inner_sign=-1)
wall("LOB_wall_n", "x", 3.2, LX, LX + 3.0, 0, H, T, M["peach"], inner_sign=1)
wall("LOB_wall_w", "y", LX, -0.6 - T, -0.2, 0, H, T, M["peach"], inner_sign=-1)
cyl("LOB_downlight", (LX + 1.5, 1.2, H - 0.01), 0.17, 0.02, M["lamp"], "lights_geo")
light("LOB_light", "AREA", (LX + 1.5, 1.2, H - 0.03), 180, (1.0, 0.92, 0.80), 0.34)
light("LOB_up", "AREA", (LX + 1.5, 1.2, H - 0.3), 30, (1.0, 0.95, 0.9), 0.7, rot=(math.pi, 0, 0), shadow=False)

# ---------------------------------------------------------------- room helpers
def room_shell(key, x0, x1, y0, y1, floor_m, corridor_side=None):
    """Floor, pine ceiling, grey walls; the corridor wall already exists on corridor_side."""
    c = f"room_{key}"
    box(f"{key}_floor", (x0, y0, -0.05), (x1, y1, 0), floor_m, c)
    box(f"{key}_ceiling", (x0, y0, RH), (x1, y1, RH + 0.05), M["pine"], c, tile=1.4)
    return c

def ceiling_fan(name, x, y, z=RH, c="props", spin=True):
    """Canopy, downrod, turned motor housing and three tapered blades on brackets."""
    cyl(f"{name}_canopy", (x, y, z - 0.03), 0.07, 0.06, M["fan"], c)
    cyl(f"{name}_rod", (x, y, z - 0.16), 0.011, 0.22, M["fan"], c, verts=12)
    hub = lathe(f"{name}_hub", [(0.02, 0.07), (0.075, 0.06), (0.10, 0.03), (0.105, 0.0), (0.09, -0.03), (0.05, -0.05), (0.0, -0.055)],
                (x, y, z - 0.30), M["fan"], c, segs=32)
    lathe(f"{name}_lamp", [(0.0, -0.11), (0.045, -0.1), (0.06, -0.07), (0.05, -0.05)], (0, 0, 0), M["plastic_w"], c, segs=24).parent = hub
    blade_outline = [(0.0, -0.035), (0.14, -0.045), (0.58, -0.062), (0.64, -0.05), (0.665, 0.0), (0.64, 0.05), (0.58, 0.062), (0.14, 0.045), (0.0, 0.035)]
    for k in range(3):
        me = bpy.data.meshes.new(f"{name}_blade{k}")
        me.from_pydata([(px + 0.13, py, 0) for px, py in blade_outline], [], [tuple(range(len(blade_outline)))])
        me.materials.append(M["fan"])
        bl = bpy.data.objects.new(f"{name}_blade{k}", me)
        sol = bl.modifiers.new("thick", "SOLIDIFY"); sol.thickness = 0.008
        bv = bl.modifiers.new("edge", "BEVEL"); bv.width = 0.002; bv.segments = 2
        link(bl, c); bl.parent = hub
        bl.rotation_euler = (math.radians(11), 0, k * math.tau / 3)
        bk = box(f"{name}_bracket{k}", (0.07, -0.015, -0.012), (0.19, 0.015, 0.004), M["fan"], c, bevel=0.004)
        bk.parent = hub; bk.rotation_euler = (0, 0, k * math.tau / 3)
    if spin:
        hub.rotation_euler = (0, 0, 0); hub.keyframe_insert("rotation_euler", index=2, frame=0)
        hub.rotation_euler = (0, 0, math.tau * END / (FPS * 3)); hub.keyframe_insert("rotation_euler", index=2, frame=END)
        act = hub.animation_data.action
        curves = list(getattr(act, "fcurves", []) or [])
        if not curves and hasattr(act, "layers"):
            for ly in act.layers:
                for st in ly.strips:
                    for cb in st.channelbags:
                        curves += list(cb.fcurves)
        for fc in curves:
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"
    return hub

def spot_bar(name, x, y, z=RH, c="props", aim=(0, 0, 0), energy=60):
    box(f"{name}_bar", (x - 0.2, y - 0.025, z - 0.04), (x + 0.2, y + 0.025, z), M["black"], c, bevel=0.005)
    for s in (-1, 1):
        cyl(f"{name}_can{s}", (x + s * 0.12, y, z - 0.1), 0.035, 0.12, M["black"], c)
        cyl(f"{name}_lens{s}", (x + s * 0.12, y, z - 0.162), 0.027, 0.004, M["lamp"], c)
        light(f"{name}_spot{s}", "SPOT", (x + s * 0.12, y, z - 0.172), energy, (1.0, 0.95, 0.88), 0.02,
              rot=(aim[0], aim[1] + s * math.radians(9), aim[2]), spot=75)
        light(f"{name}_spill{s}", "POINT", (x + s * 0.12, y, z - 0.2), energy * 0.035, (1.0, 0.95, 0.88), 0.02)

def tube(name, pts, r, m, c):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = r; cu.bevel_resolution = 4; cu.resolution_u = 16; cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER"); sp.bezier_points.add(len(pts) - 1)
    for bp, pt in zip(sp.bezier_points, pts):
        bp.co = pt; bp.handle_left_type = bp.handle_right_type = "AUTO"
    ob = bpy.data.objects.new(name, cu); cu.materials.append(m)
    return link(ob, c)

def framed_print(name, axis, fixed, cen, zc, w, h, side, m, c, frame_w=0.025, depth=0.025):
    """Thin brass frame (four bevelled rails) around a glossy print, standing off the wall."""
    def B(nm, a0, a1, z0, z1, t0, t1, mm):
        if axis == "y":
            return box(nm, (fixed + side * t0, a0, z0), (fixed + side * t1, a1, z1), mm, c, bevel=0.003, seg=2)
        return box(nm, (a0, fixed + side * t0, z0), (a1, fixed + side * t1, z1), mm, c, bevel=0.003, seg=2)
    hw_, hh = w / 2, h / 2
    B(f"{name}_rail_t", cen - hw_, cen + hw_, zc + hh - frame_w, zc + hh, 0.0, depth, M["brass"])
    B(f"{name}_rail_b", cen - hw_, cen + hw_, zc - hh, zc - hh + frame_w, 0.0, depth, M["brass"])
    B(f"{name}_rail_l", cen - hw_, cen - hw_ + frame_w, zc - hh, zc + hh, 0.0, depth, M["brass"])
    B(f"{name}_rail_r", cen + hw_ - frame_w, cen + hw_, zc - hh, zc + hh, 0.0, depth, M["brass"])
    B(f"{name}_back", cen - hw_ + 0.005, cen + hw_ - 0.005, zc - hh + 0.005, zc + hh - 0.005, 0.0, 0.006, M["white"])
    a = fixed + side * (depth - 0.006)
    iw, ih = hw_ - frame_w, hh - frame_w
    side = -side   # image u runs left-to-right for a viewer facing the wall
    if axis == "y":
        pts = [(a, cen + side * iw, zc - ih), (a, cen - side * iw, zc - ih), (a, cen - side * iw, zc + ih), (a, cen + side * iw, zc + ih)]
    else:
        pts = [(cen - side * iw, a, zc - ih), (cen + side * iw, a, zc - ih), (cen + side * iw, a, zc + ih), (cen - side * iw, a, zc + ih)]
    plane(f"{name}_img", pts, m, c)

def ac_unit(name, axis, fixed, cen, z, side, c):
    """Split AC indoor unit: rounded white body, darker air outlet with louvre along the bottom."""
    if axis == "y":
        box(name, (fixed, cen - 0.45, z), (fixed + side * 0.21, cen + 0.45, z + 0.29), M["plastic_w"], c, bevel=0.04, seg=5)
        box(name + "_outlet", (fixed + side * 0.05, cen - 0.4, z - 0.005), (fixed + side * 0.2, cen + 0.4, z + 0.03), M["vent"], c, bevel=0.01)
        box(name + "_louvre", (fixed + side * 0.15, cen - 0.39, z - 0.012), (fixed + side * 0.215, cen + 0.39, z + 0.002), M["plastic_w"], c, bevel=0.004)
        box(name + "_label", (fixed + side * 0.211, cen - 0.38, z + 0.2), (fixed + side * 0.213, cen - 0.30, z + 0.26), M["label"], c)
    else:
        box(name, (cen - 0.45, fixed, z), (cen + 0.45, fixed + side * 0.21, z + 0.29), M["plastic_w"], c, bevel=0.04, seg=5)

def lining(key, y0, y1, door_y, win_y):
    """Room-side face of the corridor wall: grey paint, same door and window openings."""
    wall(f"{key}_lining", "y", -CX - T, y0, y1, 0, RH, 0.006, M["roomwall"],
         [(door_y, DOOR_W + 0.1, 0, DOOR_H + 0.05)] + ([(win_y, WIN_W, win_c - WIN_H / 2, win_c + WIN_H / 2)] if win_y else []),
         c=f"room_{key}", inner_sign=-1)

framed_print("COR_portrait", "x", CY1, -0.735, 1.62, 0.29, 0.40, -1, M["portrait"], "props")
lining("STD", STD["y0"], STD["y1"], STD["door"], None)   # the curtain covers this window
lining("EXE", EXE["y0"], EXE["y1"], EXE["door"], EXE["win"])

# ================================================================ v3 helpers (realism round 3)
from mathutils import Matrix
MT = 0.53   # mattress top, as in simlib.py
BEDS = {"STD": dict(o=(-5.5, 2.95), sgn=1, w=1.45, L=2.0), "EXE": dict(o=(-5.40, 6.45), sgn=1, w=1.85, L=2.05),
        "TW0": dict(o=(2.22, 12.55), sgn=-1, w=1.45, L=2.0), "TW1": dict(o=(2.22, 14.35), sgn=-1, w=1.45, L=2.0)}

def bedP(key):
    b = BEDS[key]; ox, oy = b["o"]; s = b["sgn"]
    return lambda u, v, z: (ox + s * u, oy + v, z)

def bbox(key, nm, u0, u1, v0, v1, z0, z1, m, c, **kw):
    P = bedP(key)
    return box(f"{key}_{nm}", P(u0, v0, z0), P(u1, v1, z1), m, c, **kw)

def sim(name, m, thick=0.0, subsurf=1, shift=(0, 0, 0), src=None, rumple=0.0):
    """A cloth-simulated object from the SIM_ library, dressed with a material (and thickness)."""
    o = SIMS.get(src or name)
    if o is None:
        print("MISSING SIM", name)
        return None
    if src:
        o = link(bpy.data.objects.new(name, o.data), "sim")
    o.data.materials.clear(); o.data.materials.append(m)
    o.location = shift
    if rumple:
        tx = bpy.data.textures.get("rumple") or bpy.data.textures.new("rumple", "CLOUDS")
        tx.noise_scale = 0.3
        dm = o.modifiers.new("rumple", "DISPLACE"); dm.texture = tx; dm.strength = rumple; dm.mid_level = 0.5
        dm.texture_coords = "GLOBAL"
    if thick:
        sol = o.modifiers.new("thick", "SOLIDIFY"); sol.thickness = thick; sol.offset = 1.0
    if subsurf:
        ss = o.modifiers.new("soft", "SUBSURF"); ss.levels = ss.render_levels = subsurf
    return o

def put_pillow(name, src, key, u, v, lean, m=None, c="props", yaw=0.0, lift=0.0):
    """Rigid copy of an inflated pillow, leaning on the headboard (lean in degrees from flat)."""
    s = SIMS.get("SIM_pillow_" + src)
    if s is None:
        return None
    b = BEDS[key]; sg = b["sgn"]; P = bedP(key)
    o = link(bpy.data.objects.new(name, s.data), c)
    a = math.radians(lean)
    z = MT + 0.015 + 0.22 * math.sin(a) + 0.08 * math.cos(a) + lift
    o.matrix_world = Matrix.Translation(P(u, v, z)) @ Matrix.Rotation(a * sg, 4, "Y") @ Matrix.Rotation(math.radians(90) * sg + yaw, 4, "Z")
    if m is not None:
        o.material_slots[0].link = "OBJECT"; o.material_slots[0].material = m
    ss = o.modifiers.new("soft", "SUBSURF"); ss.levels = ss.render_levels = 1
    return o

def board_ceiling(name, x0, x1, y0, y1, z, m, c, along="x", bw=0.10, groove=0.007, depth=0.004):
    """Strip ceiling: boards `bw` wide, a V joint between boards and a fine bead down the middle of each."""
    import random
    rnd = random.Random(sum(map(ord, name)))
    a0, a1 = (y0, y1) if along == "x" else (x0, x1)
    l0, l1 = (x0, x1) if along == "x" else (y0, y1)
    n = int(math.ceil((a1 - a0) / bw))
    verts, faces, uvs = [], [], []
    for k in range(n):
        s = a0 + k * bw; e = min(a1, s + bw); mid = (s + e) / 2
        prof = [(s, depth), (s + groove / 2, 0.0), (mid - 0.004, 0.0), (mid, 0.002), (mid + 0.004, 0.0), (e - groove / 2, 0.0), (e, depth)]
        ou, ov = rnd.uniform(0, 5), rnd.uniform(0, 5)
        base = len(verts)
        for (a, dz) in prof:
            for l in (l0, l1):
                verts.append((l, a, z + dz) if along == "x" else (a, l, z + dz))
                uvs.append(((l - l0) / 1.1 + ou, (a - s) / 1.1 + ov))
        for i in range(len(prof) - 1):
            faces.append((base + 2 * i, base + 2 * i + 1, base + 2 * i + 3, base + 2 * i + 2))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    uvl = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            uvl.data[li].uv = uvs[me.loops[li].vertex_index]
    me.materials.append(m)
    ob = link(bpy.data.objects.new(name, me), c)
    # white trim where the boards meet the walls
    for nm, p0, p1 in (("s", (x0, y0, z - 0.012), (x1, y0 + 0.02, z + 0.004)), ("n", (x0, y1 - 0.02, z - 0.012), (x1, y1, z + 0.004)),
                       ("w", (x0, y0, z - 0.012), (x0 + 0.02, y1, z + 0.004)), ("e", (x1 - 0.02, y0, z - 0.012), (x1, y1, z + 0.004))):
        box(f"{name}_trim_{nm}", p0, p1, M["plastic_w"], c)
    return ob

_RING = None
def hang(simname, axis, wall, side, c, m=None):
    """Simulated curtain on its rod: rings where the fabric crosses the rod, wall brackets, finials."""
    global _RING
    o = sim(simname, m or M["curtain"], subsurf=1)
    if o is None:
        return None
    rings = list(o["rings"]); rz = o["ring_z"]; t = wall + side * o["rod"]
    a0, a1 = rings[0] - 0.12, rings[-1] + 0.12
    L_ = a1 - a0; mid = (a0 + a1) / 2
    if axis == "y":
        cyl(simname + "_rod", (t, mid, rz), 0.011, L_, M["black"], c, verts=16, rot=(math.radians(90), 0, 0))
    else:
        cyl(simname + "_rod", (mid, t, rz), 0.011, L_, M["black"], c, verts=16, rot=(0, math.radians(90), 0))
    if _RING is None:
        R, r_, segs, sides = 0.021, 0.0035, 20, 8
        vs = [((R + r_ * math.cos(j / sides * math.tau)) * math.cos(i / segs * math.tau),
               (R + r_ * math.cos(j / sides * math.tau)) * math.sin(i / segs * math.tau), r_ * math.sin(j / sides * math.tau))
              for i in range(segs) for j in range(sides)]
        fs = [(i * sides + j, ((i + 1) % segs) * sides + j, ((i + 1) % segs) * sides + (j + 1) % sides, i * sides + (j + 1) % sides)
              for i in range(segs) for j in range(sides)]
        _RING = bpy.data.meshes.new("curtain_ring"); _RING.from_pydata(vs, [], fs); _RING.materials.append(M["black"])
        for p_ in _RING.polygons:
            p_.use_smooth = True
    for k, a in enumerate(rings):
        rg = link(bpy.data.objects.new(f"{simname}_ring{k}", _RING), c)
        rg.location = (t, a, rz) if axis == "y" else (a, t, rz)
        rg.rotation_euler = (math.radians(90), 0, 0) if axis == "y" else (0, math.radians(90), 0)
    for k, a in enumerate((a0 + 0.06, mid, a1 - 0.06)):
        lo, hi = sorted((wall, t + side * 0.012))
        if axis == "y":
            box(f"{simname}_bracket{k}", (lo, a - 0.01, rz - 0.012), (hi, a + 0.01, rz + 0.012), M["black"], c)
        else:
            box(f"{simname}_bracket{k}", (a - 0.01, lo, rz - 0.012), (a + 0.01, hi, rz + 0.012), M["black"], c)
    for a in (a0, a1):
        sphere(f"{simname}_finial{a:.2f}", (t, a, rz) if axis == "y" else (a, t, rz), 0.02, M["black"], c)
    return o

def chair_red(name, x, y, rot, c):
    """The lodge's visitor chair: red padded seat and curved back, chrome cantilever frame with grey arm pads."""
    root = bpy.data.objects.new(name, None); link(root, c); root.location = (x, y, 0); root.rotation_euler = (0, 0, rot)
    parts = [box(f"{name}_seat", (-0.225, -0.235, 0.40), (0.225, 0.215, 0.485), M["red"], c, bevel=0.032, seg=4, subsurf=1)]
    nx, nz = 14, 10
    vs = []
    for j in range(nz + 1):
        h = 0.34 * j / nz
        for i in range(nx + 1):
            u = -0.215 + 0.43 * i / nx
            vs.append((u, 0.24 + 0.14 * h - 0.05 * (u / 0.215) ** 2 + 0.012 * math.sin(math.pi * j / nz), 0.535 + h))
    fs = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(nz) for i in range(nx)]
    me = bpy.data.meshes.new(f"{name}_back"); me.from_pydata(vs, [], fs); me.materials.append(M["red"])
    for p_ in me.polygons:
        p_.use_smooth = True
    back = link(bpy.data.objects.new(f"{name}_back", me), c)
    sol = back.modifiers.new("thick", "SOLIDIFY"); sol.thickness = 0.05; sol.offset = 0.0
    ss = back.modifiers.new("soft", "SUBSURF"); ss.levels = ss.render_levels = 2
    parts.append(back)
    for s_ in (-1, 1):
        xs = s_ * 0.255
        parts.append(tube(f"{name}_frame{s_}", [(xs * 0.92, 0.295, 0.78), (xs, 0.26, 0.675), (xs, 0.10, 0.655), (xs, -0.20, 0.655),
                                                (xs, -0.275, 0.60), (xs, -0.285, 0.30), (xs, -0.275, 0.05), (xs, -0.22, 0.012),
                                                (xs, 0.05, 0.012), (xs, 0.27, 0.012)], 0.011, M["chrome"], c))
        parts.append(box(f"{name}_arm{s_}", (xs - 0.022, -0.19, 0.664), (xs + 0.022, 0.10, 0.684), M["armpad"], c, bevel=0.008, seg=3))
    parts.append(tube(f"{name}_cross_floor", [(-0.255, 0.27, 0.012), (0.0, 0.276, 0.012), (0.255, 0.27, 0.012)], 0.011, M["chrome"], c))
    parts.append(tube(f"{name}_cross_seat", [(-0.255, -0.283, 0.405), (0.0, -0.285, 0.405), (0.255, -0.283, 0.405)], 0.010, M["chrome"], c))
    parts.append(tube(f"{name}_cross_back", [(-0.24, 0.285, 0.70), (0.0, 0.31, 0.70), (0.24, 0.285, 0.70)], 0.010, M["chrome"], c))
    for p_ in parts:
        p_.parent = root
    return root

def round_table(name, x, y, c, r=0.32, h=0.72, white=False):
    top = cyl(f"{name}_top", (x, y, h), r, 0.028, M["table"], c, verts=64)
    bv = top.modifiers.new("edge", "BEVEL"); bv.width = 0.008; bv.segments = 3
    met = M["plastic_w"] if white else M["chrome"]
    cyl(f"{name}_pole", (x, y, h / 2), 0.025 if white else 0.022, h, met, c, verts=24)
    lathe(f"{name}_foot", [(0.0, 0.0), (0.21, 0.0), (0.21, 0.008), (0.12, 0.02), (0.03, 0.03), (0.0, 0.032)], (x, y, 0), met, c, segs=48)

def ottoman(name, x, y, c):
    body = cyl(name, (x, y, 0.29), 0.30, 0.34, M["ottoman"], c, verts=64)
    bv = body.modifiers.new("soft", "BEVEL"); bv.width = 0.045; bv.segments = 5; bv.limit_method = "ANGLE"
    lathe(name + "_base", [(0.0, 0.0), (0.35, 0.0), (0.35, 0.012), (0.28, 0.06), (0.21, 0.12), (0.0, 0.12)], (x, y, 0), M["blackgloss"], c, segs=64)

def desk_lamp(name, x, y, z, c):
    cyl(f"{name}_base", (x, y, z + 0.01), 0.055, 0.02, M["plastic_w"], c)
    cyl(f"{name}_stem", (x, y, z + 0.11), 0.008, 0.20, M["plastic_w"], c, verts=12)
    lathe(f"{name}_shade", [(0.015, 0.0), (0.03, -0.01), (0.06, -0.075), (0.058, -0.078), (0.027, -0.014), (0.012, -0.004)],
          (x + 0.03, y, z + 0.235), M["plastic_w"], c, segs=32).rotation_euler = (0, math.radians(25), 0)

def socket(name, axis, fixed, cen, z, side, c, w=0.086):
    lo, hi = sorted((fixed, fixed + side * 0.008)); l2, h2 = sorted((fixed + side * 0.008, fixed + side * 0.011))
    if axis == "y":
        box(name, (lo, cen - w / 2, z - w / 2), (hi, cen + w / 2, z + w / 2), M["plastic_w"], c, bevel=0.003)
        box(name + "_rocker", (l2, cen - 0.012, z - 0.02), (h2, cen + 0.012, z + 0.02), M["plastic_w"], c, bevel=0.001)
    else:
        box(name, (cen - w / 2, lo, z - w / 2), (cen + w / 2, hi, z + w / 2), M["plastic_w"], c, bevel=0.003)
        box(name + "_rocker", (cen - 0.012, l2, z - 0.02), (cen + 0.012, h2, z + 0.02), M["plastic_w"], c, bevel=0.001)

def up_wash(name, loc, energy, size, c):
    """Light thrown back up onto the glossy ceiling by the fittings: gives it its sheen and streaks."""
    return light(name, "AREA", loc, energy, (1.0, 0.93, 0.82), size, rot=(math.pi, 0, 0), c=c, shadow=False)

def soft_fill(name, loc, energy, size, c):
    """Unseen bounce help: no shadow-casting hot spot, no highlight, hidden from the camera."""
    o = light(name, "AREA", loc, energy, (1.0, 0.97, 0.93), size, c=c)
    if hasattr(o.data, "specular_factor"):
        o.data.specular_factor = 0.0
    return o

def mattress(key, c):
    b = BEDS[key]; w, L = b["w"], b["L"]
    bbox(key, "mattress", 0.08, L - 0.02, -w / 2 + 0.03, w / 2 - 0.03, 0.30, MT, M["sheet"], c, bevel=0.05, seg=5)

for _n, _o in SIMS.items():
    if _n.startswith("SIM_pillow"):
        _o.data.materials.clear(); _o.data.materials.append(M["pillow"])
        _o.hide_render = True; _o.hide_viewport = True

# ================================================================ STANDARD (y 1.4-4.4)
x0, x1, y0, y1 = -CX - T, STD["x1"], STD["y0"], STD["y1"]
c = room_shell("STD", x1, x0, y0, y1, M["tile_dark"])
board_ceiling("STD_boards", x1, x0, y0, y1, RH - 0.008, M["pine"], c, along="x")
wall("STD_wall_back", "y", x1, y0 - T, y1 + T, 0, RH, T, M["roomwall"], inner_sign=-1)
wall("STD_wall_s", "x", y0, x1, x0, 0, RH, T, M["roomwall"], inner_sign=-1)
wall("STD_wall_n", "x", y1, x1, x0, 0, RH, T, M["roomwall"], inner_sign=1)
skirting("STD_sk_back", "y", x1, y0, y1, 1, M["skirting"])
skirting("STD_sk_s", "x", y0, x1, x0, 1, M["skirting"])
skirting("STD_sk_n", "x", y1, x1, x0, -1, M["skirting"])
# bed: walnut frame with amber panels (from the photo), simulated blanket and bedspread, three pillows
_w, _L = BEDS["STD"]["w"], BEDS["STD"]["L"]
mattress("STD", c)
bbox("STD", "base", 0.05, _L, -_w / 2, _w / 2, 0.06, 0.30, M["walnut"], c, bevel=0.008)
for _s in (-1, 1):
    for k in range(4):
        _u = 0.16 + k * 0.46
        bbox("STD", f"side{_s}_{k}", _u, _u + 0.36, _s * _w / 2, _s * (_w / 2 + 0.007), 0.09, 0.27, M["amber"], c, bevel=0.003)
for k in range(3):
    _v = -_w / 2 + 0.10 + k * 0.435
    bbox("STD", f"foot_{k}", _L, _L + 0.007, _v, _v + 0.38, 0.09, 0.27, M["amber"], c, bevel=0.003)
bbox("STD", "headboard", -0.001, 0.06, -_w / 2 - 0.04, _w / 2 + 0.04, 0.0, 1.0, M["walnut"], c, bevel=0.012, seg=3)
for k in range(4):
    _v = -0.555 + k * 0.37
    bbox("STD", f"head_panel{k}", 0.06, 0.072, _v - 0.155, _v + 0.155, 0.56, 0.88, M["amber"], c, bevel=0.004)
sim("SIM_STD_blue", M["blue"], 0.012)
sim("SIM_STD_spread", M["bedspread"], 0.006)
put_pillow("STD_pillow_L", "A", "STD", 0.33, -0.37, 38, c=c, yaw=0.05)
put_pillow("STD_pillow_R", "B", "STD", 0.33, 0.37, 36, c=c, yaw=-0.04)
put_pillow("STD_pillow_F", "C", "STD", 0.52, 0.02, 26, c=c, lift=0.03)
framed_print("STD_print", "y", x1, 2.95, 1.85, 0.42, 0.56, 1, M["print_std"], c)
ceiling_fan("STD_fan", -3.2, 2.95, c=c)
# TV wall = the corridor wall's inside face: TV, white fridge, wardrobe, red chair + table, curtain over the window
TVX = x0 - 0.006
# from the door: TV on bare wall with the fridge under it, then the curtained window under the AC, wardrobe in the far corner
box("STD_tv_body", (TVX - 0.045, 2.47, 1.40), (TVX - 0.002, 3.07, 1.76), M["black"], c, bevel=0.004)
box("STD_tv", (TVX - 0.047, 2.482, 1.412), (TVX - 0.044, 3.058, 1.748), M["screen"], c)
box("STD_tv_bracket", (TVX - 0.03, 2.72, 1.5), (TVX, 2.82, 1.65), M["black"], c)
box("STD_tv_box", (TVX - 0.16, 2.62, 1.25), (TVX - 0.01, 2.92, 1.29), M["black"], c, bevel=0.004)
box("STD_fridge", (TVX - 0.52, 2.50, 0.02), (TVX - 0.04, 3.00, 0.86), M["plastic_w"], c, bevel=0.02, seg=3)
box("STD_fridge_top", (TVX - 0.535, 2.49, 0.86), (TVX - 0.03, 3.01, 0.885), M["plastic_w"], c, bevel=0.008)
box("STD_fridge_gap", (TVX - 0.522, 2.50, 0.60), (TVX - 0.518, 3.00, 0.606), M["vent"], c)
box("STD_fridge_handle", (TVX - 0.545, 2.93, 0.66), (TVX - 0.52, 2.955, 0.80), M["chrome"], c, bevel=0.004)
box("STD_fridge_foot", (TVX - 0.5, 2.52, 0.0), (TVX - 0.06, 2.98, 0.02), M["black"], c)
ac_unit("STD_ac", "y", TVX, 3.55, 2.40, -1, c)
WX = TVX - 0.03
box("STD_wardrobe", (WX - 0.55, y1 - 0.50, 0.03), (WX, y1 - 0.02, 1.72), M["wardrobe"], c, bevel=0.012, seg=3)
box("STD_wardrobe_plinth", (WX - 0.53, y1 - 0.47, 0.0), (WX - 0.02, y1 - 0.04, 0.03), M["vent"], c)
box("STD_wardrobe_split", (WX - 0.28, y1 - 0.503, 0.07), (WX - 0.274, y1 - 0.498, 1.68), M["vent"], c)
for _s in (-1, 1):
    box(f"STD_wardrobe_knob{_s}", (WX - 0.277 + _s * 0.04 - 0.006, y1 - 0.525, 0.92), (WX - 0.277 + _s * 0.04 + 0.006, y1 - 0.5, 1.04), M["chrome"], c, bevel=0.004)
hang("SIM_STD_curtain", "y", TVX, -1, c)
chair_red("STD_chair", -1.52, 3.42, math.radians(-100), c)
round_table("STD_table", -2.25, 3.55, c, r=0.24, white=True)
socket("STD_socket", "x", y0, -4.9, 0.75, 1, c)
socket("STD_switch", "x", y0, -1.35, 1.3, 1, c)
spot_bar("STD_spots", -2.3, 2.95, c=c, aim=(0, math.radians(30), 0), energy=1300)
# the bare bulb on the side wall that glares in the photos
box("STD_bulb_base", (-3.95, y1 - 0.03, 1.95), (-3.85, y1, 2.05), M["plastic_w"], c, bevel=0.01)
sphere("STD_bulb", (-3.9, y1 - 0.07, 2.0), 0.032, M["lamp"], c)
light("STD_wall_light", "POINT", (-3.9, y1 - 0.09, 2.0), 420, (1.0, 0.93, 0.84), 0.03, c=c)
up_wash("STD_up", (-3.2, 2.95, RH - 0.5), 40, 1.5, c)
soft_fill("STD_fill", (-3.2, 2.95, RH - 0.06), 8, 1.6, c)

# ================================================================ EXECUTIVE (y 4.7-9.6)
x0, x1, y0, y1 = -CX - T, EXE["x1"], EXE["y0"], EXE["y1"]
c = room_shell("EXE", x1, x0, y0, y1, M["tile_light"])
board_ceiling("EXE_boards", x1, x0, y0, y1, RH - 0.008, M["pine"], c, along="x")
wall("EXE_wall_back", "y", x1, y0 - T, y1 + T, 0, RH, T, M["roomwall"], inner_sign=-1)
wall("EXE_wall_s", "x", y0, x1, x0, 0, RH, T, M["roomwall"], inner_sign=-1)
wall("EXE_wall_n", "x", y1, x1, x0, 0, RH, T, M["roomwall"], inner_sign=1)
skirting("EXE_sk_back", "y", x1, y0, y1, 1, M["skirting_l"])
skirting("EXE_sk_s", "x", y0, x1, x0, 1, M["skirting_l"])
skirting("EXE_sk_n", "x", y1, x1, x0, -1, M["skirting_l"])
BED_Y = BEDS["EXE"]["o"][1]; BX = BEDS["EXE"]["o"][0]
_w, _L = BEDS["EXE"]["w"], BEDS["EXE"]["L"]
mattress("EXE", c)
bbox("EXE", "base", 0.05, _L, -_w / 2, _w / 2, 0.10, 0.30, M["pine_wood"], c, bevel=0.01, seg=3)
bbox("EXE", "plinth", 0.12, _L - 0.07, -_w / 2 + 0.07, _w / 2 - 0.07, 0.0, 0.10, M["vent"], c)

def live_edge(name, x, yc, width, c):
    """Natural-edge pine slab headboard: wavy top edge, rounded by bevel."""
    n = 48
    verts, faces = [], []
    for i in range(n + 1):
        t_ = i / n
        yy = yc - width / 2 + width * t_
        top_ = 1.10 + 0.05 * math.sin(t_ * 6.0 + 0.4) + 0.025 * math.sin(t_ * 17.0 + 1.1) + 0.06 * math.sin(t_ * math.pi)
        verts += [(x, yy, 0.12), (x, yy, top_)]
    for i in range(n):
        k = 2 * i
        faces.append((k, k + 2, k + 3, k + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    _world_uv(me, 1.0)
    me.materials.append(M["pine_wood"])
    ob = bpy.data.objects.new(name, me)
    sol = ob.modifiers.new("thick", "SOLIDIFY"); sol.thickness = 0.05; sol.offset = 1.0
    bv = ob.modifiers.new("edge", "BEVEL"); bv.width = 0.015; bv.segments = 4
    return link(ob, c)
live_edge("EXE_headboard", BX - 0.055, BED_Y, 2.0, c)
for nm, v0, v1, z0, z1 in (("top", -0.86, 0.86, 0.93, 0.945), ("l", -0.86, -0.845, 0.40, 0.945), ("r", 0.845, 0.86, 0.40, 0.945)):
    bbox("EXE", f"head_groove_{nm}", -0.004, -0.001, v0, v1, z0, z1, M["walnut"], c)
sim("SIM_EXE_blue", M["blue"], 0.012, shift=(0.04, 0, 0))
sim("SIM_EXE_spread", M["bedspread"], 0.006, shift=(0.04, 0, 0))
put_pillow("EXE_pillow_BL", "A", "EXE", 0.17, -0.47, 68, c=c)
put_pillow("EXE_pillow_BR", "B", "EXE", 0.17, 0.47, 66, c=c, yaw=0.03)
put_pillow("EXE_pillow_FL", "C", "EXE", 0.37, -0.36, 56, c=c, yaw=-0.05)
put_pillow("EXE_pillow_FR", "A", "EXE", 0.37, 0.38, 58, c=c, yaw=0.04)
hang("SIM_EXE_curtain", "y", x1, 1, c)
box("EXE_window_glow", (x1 + 0.004, BED_Y - 0.35, 0.85), (x1 + 0.012, BED_Y + 1.5, 2.2), M["daylight"], c)
# the window's bars, seen as shadows through the curtain
for k in range(1, 4):
    box(f"EXE_window_mullion{k}", (x1 + 0.014, BED_Y - 0.35 + k * 0.4625 - 0.02, 0.85), (x1 + 0.03, BED_Y - 0.35 + k * 0.4625 + 0.02, 2.2), M["win"], c)
for k in range(1, 3):
    box(f"EXE_window_bar{k}", (x1 + 0.014, BED_Y - 0.35, 0.85 + k * 0.45 - 0.015), (x1 + 0.03, BED_Y + 1.5, 0.85 + k * 0.45 + 0.015), M["win"], c)
ac_unit("EXE_ac", "y", x1, BED_Y - 0.4, 2.40, 1, c)
ottoman("EXE_ottoman", BX + _L + 0.42, BED_Y + 0.35, c)
chair_red("EXE_chair_a", x1 + 0.62, 8.30, math.radians(95), c)
chair_red("EXE_chair_b", x1 + 1.42, 9.02, math.radians(185), c)
round_table("EXE_table", x1 + 0.62, 8.98, c)
vase("EXE_tablevase", (x1 + 0.57, 8.98, 0.735), h=0.15, r=0.055, c=c, n_flowers=7, m=M["glass_clear"])
desk_lamp("EXE_lamp", x1 + 0.80, 9.08, 0.735, c)
# fridge on the right wall with kettle and red mugs
FX = x1 + 2.6
box("EXE_fridge", (FX - 0.27, y1 - 0.5, 0.02), (FX + 0.27, y1 - 0.02, 0.86), M["fridge_g"], c, bevel=0.015, seg=3)
box("EXE_fridge_label", (FX - 0.05, y1 - 0.502, 0.55), (FX + 0.12, y1 - 0.499, 0.75), M["label"], c)
box("EXE_fridge_handle", (FX - 0.25, y1 - 0.53, 0.5), (FX - 0.22, y1 - 0.5, 0.75), M["chrome"], c, bevel=0.005)
box("EXE_fridge_foot", (FX - 0.25, y1 - 0.48, 0.0), (FX + 0.25, y1 - 0.04, 0.02), M["black"], c)
lathe("EXE_kettle", [(0.075, 0.0), (0.085, 0.02), (0.085, 0.12), (0.07, 0.19), (0.04, 0.215), (0.0, 0.22)], (FX + 0.08, y1 - 0.25, 0.86), M["chrome"], c)
cyl("EXE_kettle_base", (FX + 0.08, y1 - 0.25, 0.87), 0.09, 0.02, M["black"], c)
for k in range(2):
    cyl(f"EXE_mug{k}", (FX - 0.15 + k * 0.1, y1 - 0.3, 0.91), 0.04, 0.09, M["redgloss"], c)
framed_print("EXE_print", "x", y1, FX - 0.75, 1.75, 0.45, 0.60, -1, M["print_exec"], c)
vase("EXE_floorvase", (x1 + 0.30, y0 + 0.42, 0), h=0.68, r=0.13, c=c, n_flowers=44)
socket("EXE_socket", "y", x1, BED_Y - 1.25, 1.25, 1, c)
socket("EXE_switch", "x", y0, -1.4, 1.3, 1, c)
ceiling_fan("EXE_fan", -3.5, 7.4, c=c)
spot_bar("EXE_spots", -3.1, BED_Y, c=c, aim=(0, math.radians(27), 0), energy=1100)
spot_bar("EXE_spots2", -2.6, 8.6, c=c, aim=(math.radians(10), math.radians(30), 0), energy=800)
light("EXE_window_day", "AREA", (x1 + 0.35, BED_Y + 0.6, 1.6), 160, (1.0, 0.96, 0.9), 1.6, rot=(0, math.radians(-90), 0), c=c)
up_wash("EXE_up", (-3.4, 7.2, RH - 0.5), 60, 2.2, c)
soft_fill("EXE_fill", (-3.4, 7.2, RH - 0.06), 10, 2.4, c)

# ================================================================ FAMILY TWIN (behind the end wall)
x0, x1, y0, y1 = TWN["x0"], TWN["x1"], CY1 + T, TWN["y1"]
c = room_shell("TWN", x0, x1, y0, y1, M["tile_white"])
board_ceiling("TWN_boards", x0, x1, y0, y1, RH - 0.008, M["pine"], c, along="y")
wall("TWN_wall_l", "y", x0, y0, y1 + T, 0, RH, T, M["roomwall"], inner_sign=-1)
wall("TWN_wall_r", "y", x1, y0, y1 + T, 0, RH, T, M["roomwall"], inner_sign=1)
wall("TWN_wall_far", "x", y1, x0 - T, x1 + T, 0, RH, T, M["roomwall"], inner_sign=1)
wall("TWN_wall_near_L", "x", CY1, x0 - T, -CX - T, 0, RH, T, M["roomwall"], inner_sign=1)
wall("TWN_wall_near_R", "x", CY1, CX + T, x1 + T, 0, RH, T, M["roomwall"], inner_sign=1)
skirting("TWN_sk_l", "y", x0, y0, y1, 1, M["skirting_l"])
skirting("TWN_sk_r", "y", x1, y0, y1, -1, M["skirting_l"])
skirting("TWN_sk_far", "x", y1, x0, x1, -1, M["skirting_l"])
# two doubles: white frames, mustard caps and top rails, palm-print duvets and pillows
for k, key in enumerate(("TW0", "TW1")):
    _w, _L = BEDS[key]["w"], BEDS[key]["L"]
    mattress(key, c)
    bbox(key, "slats", 0.0, _L, -_w / 2, _w / 2, 0.24, 0.30, M["bedwhite"], c)
    for _s in (-1, 1):
        bbox(key, f"rail{_s}", 0.0, _L, _s * (_w / 2 - 0.005), _s * (_w / 2 + 0.035), 0.24, 0.43, M["bedwhite"], c, bevel=0.006)
        bbox(key, f"post_h{_s}", -0.07, 0.0, _s * (_w / 2 + 0.035) - 0.035, _s * (_w / 2 + 0.035) + 0.035, 0.0, 1.12, M["bedwhite"], c, bevel=0.006)
        bbox(key, f"post_f{_s}", _L, _L + 0.07, _s * (_w / 2 + 0.035) - 0.035, _s * (_w / 2 + 0.035) + 0.035, 0.0, 0.66, M["bedwhite"], c, bevel=0.006)
        bbox(key, f"cap_h{_s}", -0.082, 0.012, _s * (_w / 2 + 0.035) - 0.047, _s * (_w / 2 + 0.035) + 0.047, 1.12, 1.19, M["gold"], c, bevel=0.012, seg=3)
        bbox(key, f"cap_f{_s}", _L - 0.012, _L + 0.082, _s * (_w / 2 + 0.035) - 0.047, _s * (_w / 2 + 0.035) + 0.047, 0.66, 0.73, M["gold"], c, bevel=0.012, seg=3)
    bbox(key, "head_panel", -0.055, -0.015, -_w / 2, _w / 2, 0.12, 1.02, M["bedwhite"], c, bevel=0.004)
    bbox(key, "head_rail", -0.07, 0.0, -_w / 2, _w / 2, 1.02, 1.085, M["gold"], c, bevel=0.006)
    bbox(key, "foot_panel", _L + 0.015, _L + 0.055, -_w / 2, _w / 2, 0.12, 0.56, M["bedwhite"], c, bevel=0.004)
    bbox(key, "foot_rail", _L, _L + 0.07, -_w / 2, _w / 2, 0.56, 0.625, M["gold"], c, bevel=0.006)
    if k == 0:
        sim("SIM_TWN_duvet", M["palm"], 0.018, rumple=0.012)
    elif "SIM_TW1_duvet" in SIMS:
        sim("SIM_TW1_duvet", M["palm"], 0.018, rumple=0.012)
    else:
        sim("TW1_duvet", M["palm"], 0.03, shift=(0, BEDS["TW1"]["o"][1] - BEDS["TW0"]["o"][1], 0), src="SIM_TWN_duvet")
    put_pillow(f"{key}_pillow_L", "AB"[k], key, 0.30, -0.36, 16, m=M["palm"], c=c, yaw=0.06)
    put_pillow(f"{key}_pillow_R", "BC"[k], key, 0.31, 0.36, 18, m=M["palm"], c=c, yaw=-0.05)
# bedside tables with mustard drawers: one between the beds, one past the far bed
for nm, NX, NY, hw in (("mid", x1 - 0.42, 13.45, 0.115), ("near", x1 - 0.42, 11.48, 0.2)):
    box(f"TWN_stand_{nm}", (NX - 0.22, NY - hw, 0.04), (NX + 0.22, NY + hw, 0.55), M["bedwhite"], c, bevel=0.01)
    box(f"TWN_stand_{nm}_top", (NX - 0.24, NY - hw - 0.02, 0.55), (NX + 0.24, NY + hw + 0.02, 0.575), M["bedwhite"], c, bevel=0.006)
    for k in range(2):
        box(f"TWN_stand_{nm}_drawer{k}", (NX - 0.228, NY - hw + 0.02, 0.09 + k * 0.22), (NX - 0.22, NY + hw - 0.02, 0.29 + k * 0.22), M["gold"], c, bevel=0.003)
        box(f"TWN_stand_{nm}_pull{k}", (NX - 0.24, NY - 0.05, 0.185 + k * 0.22), (NX - 0.228, NY + 0.05, 0.195 + k * 0.22), M["chrome"], c, bevel=0.003)
vase("TWN_tablevase", (x1 - 0.42, 13.45, 0.575), h=0.13, r=0.045, c=c, n_flowers=6, m=M["glass_clear"])
hang("SIM_TWN_curtain_r", "y", x1, -1, c, M["curtain_sun"])
hang("SIM_TWN_curtain_far", "x", y1, -1, c, M["curtain_sun"])
# sunlit windows behind the curtains: the glow is patchy because the windows are
for k, (a, b) in enumerate(((11.95, 13.15), (13.85, 15.0))):
    box(f"TWN_glow_r{k}", (x1 - 0.012, a, 0.75), (x1 - 0.004, b, 2.2), M["sunlight"], c)
    box(f"TWN_glow_r{k}_bar", (x1 - 0.03, (a + b) / 2 - 0.02, 0.75), (x1 - 0.014, (a + b) / 2 + 0.02, 2.2), M["win"], c)
box("TWN_glow_far", (-1.5, y1 - 0.012, 0.75), (0.5, y1 - 0.004, 2.2), M["sunlight"], c)
box("TWN_glow_far_bar", (-0.52, y1 - 0.03, 0.75), (-0.48, y1 - 0.014, 2.2), M["win"], c)
framed_print("TWN_print", "x", y1, 1.55, 1.75, 0.40, 0.60, -1, M["print_twin"], c)
socket("TWN_switch", "x", CY1 + T, 0.72, 1.3, 1, c)
ceiling_fan("TWN_fan", 0.0, 13.3, c=c)
spot_bar("TWN_spots", -0.3, 13.4, c=c, aim=(0, math.radians(-20), 0), energy=700)
light("TWN_sun_r", "AREA", (x1 - 0.3, 13.4, 1.5), 15, (1.0, 0.84, 0.62), 2.6, rot=(0, math.radians(90), 0), c=c)
light("TWN_sun_far", "AREA", (-0.5, y1 - 0.3, 1.5), 10, (1.0, 0.84, 0.62), 2.2, rot=(math.radians(-90), 0, 0), c=c)
up_wash("TWN_up", (0, 13.3, RH - 0.5), 45, 2.4, c)
soft_fill("TWN_fill", (0, 13.3, RH - 0.06), 8, 2.6, c)

# ================================================================ world
world = bpy.data.worlds.new("World"); scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs["Color"].default_value = (0.45, 0.5, 0.58, 1); bg.inputs["Strength"].default_value = 0.25

# ================================================================ camera flight
cam_d = bpy.data.cameras.new("CAM_main"); cam_d.lens = 20; cam_d.sensor_width = 36
cam_d.clip_start = 0.05
cam = bpy.data.objects.new("CAM_main", cam_d); link(cam, "camera"); scene.camera = cam
tgt = bpy.data.objects.new("CAM_target", None); link(tgt, "camera")
tr = cam.constraints.new("TRACK_TO"); tr.target = tgt; tr.track_axis = "TRACK_NEGATIVE_Z"; tr.up_axis = "UP_Y"

EYE = 1.6
# (frame, camera xyz, target xyz)   beats: docs/INTERIOR-FILM.md
KEYS = [
    (0,    (LX + 2.5, ARCH_Y + 0.2, EYE), (CX, ARCH_Y, 1.45)),                # A  lobby, facing the white arch
    (70,   (CX + 0.35, ARCH_Y, EYE),      (-0.4, ARCH_Y + 2.0, 1.5)),         #    through the arch, turning left
    (130,  (0.15, ARCH_Y + 0.15, EYE),    (0.0, 9.0, 1.5)),                   # B  corridor, one-point view
    (200,  (0.1, STD["door"] - 0.6, EYE), (-0.3, 6.0, 1.5)),
    (250,  (0.15, STD["door"], EYE),      (-3.0, STD["door"] + 0.4, 1.35)),   # C  turn to the Standard door
    (320,  (-1.6, STD["door"] + 0.3, EYE),(-5.5, 2.95, 1.1)),                 #    inside, toward the bed
    (380,  (-2.0, 2.95, 1.55),            (-5.5, 2.95, 1.42)),                 #    hold on the bed
    (420,  (-2.0, 2.95, 1.55),            (-5.5, 2.95, 1.42)),
    (480,  (-3.3, 2.0, 1.55),             (-1.0, 3.05, 1.3)),                 #    turn to the TV wall
    (525,  (-3.3, 2.0, 1.55),             (-1.0, 3.05, 1.3)),
    (575,  (-1.0, STD["door"], EYE),      (1.5, 1.7, 1.5)),                   # D  back out
    (620,  (0.1, 4.4, EYE),               (-0.4, 9.0, 1.5)),
    (675,  (0.1, EXE["door"] - 0.1, EYE), (-3.0, EXE["door"] + 0.4, 1.35)),   # E  turn to the Executive door
    (740,  (-1.5, EXE["door"] + 0.9, EYE),(-5.0, 6.9, 1.15)),
    (810,  (-1.62, 8.88, 1.6),            (-4.9, 7.1, 1.36)),                  #    foot-corner view (plate)
    (850,  (-1.62, 8.88, 1.6),            (-4.9, 7.1, 1.36)),
    (900,  (0.0, 8.6, EYE),               (0.0, 14.0, 1.45)),                 # F  back to the corridor
    (950,  (0.0, 10.3, EYE),              (0.0, 14.0, 1.4)),
    (1010, (-0.4, 11.8, 1.6),             (1.3, 14.8, 0.95)),                 #    into the Family Twin
    (1060, (-2.05, 11.45, 1.65),          (1.2, 14.6, 1.05)),                 #    corner view across both beds
    (1100, (-2.05, 11.45, 1.65),          (1.2, 14.6, 1.05)),
]
for f, cp, tp in KEYS:
    cam.location = cp; cam.keyframe_insert("location", frame=f)
    tgt.location = tp; tgt.keyframe_insert("location", frame=f)

# ================================================================ render settings
r = scene.render
r.resolution_x, r.resolution_y = 1920, 1080
r.resolution_percentage = 100
for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
    try:
        r.engine = eng; break
    except TypeError:
        pass
ee = scene.eevee
for k, v in (("taa_render_samples", A.samples), ("use_raytracing", True), ("use_gtao", True),
             ("use_shadows", True), ("use_soft_shadows", True)):
    if hasattr(ee, k):
        try:
            setattr(ee, k, v)
        except Exception:
            pass
if hasattr(ee, "ray_tracing_options"):
    try:
        ee.ray_tracing_options.resolution_scale = "2"
    except Exception:
        pass
if A.engine == "cycles":
    r.engine = "CYCLES"
    cy = scene.cycles
    cy.samples = A.samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.02
    cy.use_denoising = True
    for dn in ("OPENIMAGEDENOISE", "OPTIX"):
        try:
            cy.denoiser = dn; break
        except TypeError:
            pass
    if hasattr(cy, "denoising_use_gpu"):
        cy.denoising_use_gpu = True
    cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces = 8, 4, 4
    cy.transmission_bounces, cy.transparent_max_bounces = 6, 8
    cy.caustics_reflective = cy.caustics_refractive = False
    cy.sample_clamp_indirect = 6.0
    r.use_persistent_data = True
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for dev in ("OPTIX", "CUDA"):
            try:
                prefs.compute_device_type = dev; break
            except TypeError:
                pass
        prefs.get_devices()
        for d_ in prefs.devices:
            d_.use = d_.type != "CPU"
        cy.device = "GPU" if any(d_.type != "CPU" for d_ in prefs.devices) else "CPU"
    except Exception as e_:
        print("GPU setup failed", e_)
for _vt, _look in (("AgX", "AgX - High Contrast"), ("Filmic", "High Contrast")):
    try:
        scene.view_settings.view_transform = _vt
        scene.view_settings.look = _look
        break
    except Exception:
        pass
scene.view_settings.exposure = 0.3 if A.engine == "eevee" else -2.55
if A.engine == "cycles" and hasattr(scene.view_settings, "use_white_balance"):
    scene.view_settings.use_white_balance = False

# per-space trims without editing this file: tune.json beside the tex folder, e.g. {"STD": 1.2, "exposure": -0.2, "wb": 6000}
import json
_tp = os.path.join(os.path.dirname(TEX), "tune.json")
TUNE = json.load(open(_tp)) if os.path.exists(_tp) else {}
for _l in bpy.data.objects:
    if _l.type == "LIGHT" and _l.name[:3] in TUNE:
        _l.data.energy *= TUNE[_l.name[:3]]
for _k in ("daylight", "sunlight", "led_orange", "lamp"):
    if _k in TUNE:
        _e = inp(_principled(M[_k]), "Emission Strength"); _e.default_value *= TUNE[_k]
scene.view_settings.exposure += TUNE.get("exposure", 0.0)
if "wb" in TUNE and hasattr(scene.view_settings, "white_balance_temperature"):
    scene.view_settings.use_white_balance = True
    scene.view_settings.white_balance_temperature = TUNE["wb"]

result = dict(objects=len(bpy.data.objects), lights=len(bpy.data.lights), engine=r.engine, blender=bpy.app.version_string)
print("BUILD", result)

if A.out:
    bpy.ops.file.pack_all() if False else None
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(A.out), relative_remap=True)

if A.stills:
    os.makedirs(A.stills, exist_ok=True)
    r.resolution_percentage = int(100 * A.res / 1920)
    for f in [int(x) for x in A.frames.split(",") if x]:
        scene.frame_set(f)
        r.filepath = os.path.join(os.path.abspath(A.stills), f"f{f:04d}.jpg")
        r.image_settings.file_format = "JPEG"
        bpy.ops.render.render(write_still=True)
        print("STILL", r.filepath)
