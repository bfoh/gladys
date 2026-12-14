"""The film of the drive to the lodge ("Find us"), path-traced in Blender 3.6 with Cycles.

    blender -b --python scripts/drive/world.py -- <folder> <out> <set d|m> <frames "1-250" or "3,40"> [samples] [scale%] [GPU]

<folder> is media-src/drive: world.json (town.mjs), track.json (track.mjs), parts.* (parts.mjs) and assets/ (fetch.py).
On this Mac start Blender with --gpu-backend opengl; it has no Metal device to find.

True here: the streets, the route, the buildings on the map, all from OpenStreetMap. Made up, and the page says so:
what each of those buildings looks like, the plainer houses where the map has none, every tree, pole and parked car.
Ground is x east, y north, z up, metres from the lodge's pin."""
import json
import math
import os
import random
import sys
import time

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import kit  # noqa: E402
import lodge  # noqa: E402
from kit import Buf, Nodes, box, lathe, mesh, rod, set_hour  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
HERE, OUT, SET, WHICH = ARGS[:4]
SAMPLES = int(ARGS[4]) if len(ARGS) > 4 else 64
SCALE = int(ARGS[5]) if len(ARGS) > 5 else 100
GPU = len(ARGS) > 6 and ARGS[6] == 'GPU'
ASSETS = os.path.join(HERE, 'assets')
kit.TEX = os.path.join(ASSETS, 'tex')
R = random.Random(41)
T0 = time.time()
say = lambda *a: print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)

WORLD = json.load(open(os.path.join(HERE, 'world.json')))
TRACK = json.load(open(os.path.join(HERE, 'track.json')))
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
for n in ('night', 'glow', 'ribbon', 'span', 'lamps', 'tails'):
    kit.hour(n, 0.0)

PATH = np.column_stack((TRACK['path']['x'], -np.array(TRACK['path']['z'])))
CENTRE = np.array(WORLD['route'], float).reshape(-1, 2) * (1, -1)
JUNCTIONS = np.array(TRACK['path']['junctions'], float) * (1, -1)
TURNS = TRACK['path']['turns']
FRAMES = TRACK['sets'][SET]['frames']
CAR = 1.15  # the guest's car against its model: 5.75 m long, as a full-size SUV is


# ---------- Where things are ----------

def fine(points, step):
    out = [points[0]]
    for a, b in zip(points, points[1:]):
        n = max(1, int(math.dist(a, b) / step))
        out += [tuple(np.array(a) + (np.array(b) - a) * (i + 1) / n) for i in range(n)]
    return np.array(out)


def kit_ease(v, a, b):
    t = min(1.0, max(0.0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


class Near:
    """Finds points close by, from a grid of cells."""

    def __init__(self, cell):
        self.c, self.g = cell, {}

    def put(self, x, y, v):
        self.g.setdefault((int(x // self.c), int(y // self.c)), []).append((x, y, v))

    def around(self, x, y, r):
        k = int(r // self.c) + 1
        cx, cy = int(x // self.c), int(y // self.c)
        for i in range(cx - k, cx + k + 1):
            for j in range(cy - k, cy + k + 1):
                yield from self.g.get((i, j), ())


HALF = (5.0, 3.7, 2.9, 1.9)
STREETS = [(s['kind'], [(x, -y) for x, y in s['points']]) for s in WORLD['streets']]
road = Near(12)
for si, (kind, pts) in enumerate(STREETS):
    for x, y in fine(pts, 4):
        road.put(x, y, (HALF[kind], si))
way = Near(20)
FINE_WAY = fine(CENTRE, 5)
for i, (x, y) in enumerate(FINE_WAY):
    way.put(x, y, i)


def road_gap(x, y, skip=-1):
    return min((math.hypot(x - a, y - b) - h for a, b, (h, s) in road.around(x, y, 12) if s != skip), default=12)


def way_gap(x, y, reach=240):
    return min((math.hypot(x - a, y - b) for a, b, _ in way.around(x, y, reach)), default=reach)


# The camera's line of sight, every other frame: nothing made up may stand in it.
def lines_of(films):
    out = []
    for fr in films:
        for f in fr[::2]:
            e, c = f['eye'], f['car']
            if f['range'] < 300:
                out.append((np.array([e[0], -e[2], e[1]]), np.array([c['x'], -c['z'], 0.6])))
                if f['range'] < 110 and f is not fr[0]:
                    t = f['target']
                    out.append((np.array([e[0], -e[2], e[1]]), np.array([t[0], -t[2], t[1]])))
    return np.array([s[0] for s in out]), np.array([s[1] for s in out])


# The town is laid out for the first pair of films (track.mjs says why); NOW is the camera of the film being made.
SIGHT = lines_of(TRACK['sight'])
NOW = lines_of([FRAMES])


def in_sight(x, y, r, h, lines=SIGHT):
    """Does something r wide and h tall at x, y cut a line between the camera and the car?"""
    SA, SB = lines
    d = SB[:, :2] - SA[:, :2]
    t = ((x - SA[:, 0]) * d[:, 0] + (y - SA[:, 1]) * d[:, 1]) / (d ** 2).sum(1)
    t = np.clip(t, 0, 1)
    gap = np.hypot(SA[:, 0] + d[:, 0] * t - x, SA[:, 1] + d[:, 1] * t - y)
    z = SA[:, 2] + (SB[:, 2] - SA[:, 2]) * t
    return bool(((gap < r) & (z < h) & (t < 0.995)).any())


# ---------- Materials ----------

def materials():
    M = {}

    # Earth: red laterite where people live and walk, grass and weeds where they do not.
    n = Nodes('ground')
    w = n.where()
    warp = n.noise(w, 0.011, 5, 0.62)
    spots = n.noise(w, 0.07, 5, 0.6)
    small = n.noise(w, 0.45, 4, 0.6)
    bare = n.tex('@bare', w) if False else None
    img = n.new('ShaderNodeTexImage', extension='EXTEND')
    img.image = bare_map()
    n.put(img.inputs[0], n.scaled(n.uv(), 1.0))
    lived, shade, _ = n.rgb(img.outputs[0])
    worn = n.step(n.add(n.add(lived, n.mul(n.sub(spots, 0.5), 1.0)), n.mul(n.sub(small, 0.5), 0.45)), 0.36, 0.62)
    soil_a = n.tex('red_laterite_soil_stones_diff.jpg', n.scaled(w, 0.28))
    soil_b = n.tex('dirt_aerial_02_diff.jpg', n.scaled(w, 0.05, 0.6))
    soil = n.mix(0.5, n.hsv(soil_a, 0.5, 0.95, 1.15), n.hsv(soil_b, 0.49, 1.1, 1.2), 'MIX')
    soil = n.mix(0.55, soil, n.mix(warp, (0.30, 0.125, 0.055), (0.42, 0.215, 0.115)))
    grass_a = n.hsv(n.tex('leafy_grass_diff.jpg', n.scaled(w, 0.42, 0.3)), 0.53, 1.0, 0.85)
    grass_b = n.hsv(n.tex('aerial_grass_rock_diff.jpg', n.scaled(w, 0.07, 1.1)), 0.535, 1.0, 0.85)
    green = n.mix(0.5, grass_a, grass_b)
    patchy = n.noise(w, 0.16, 6, 0.7)
    green = n.mix(0.62, green, n.mix(n.step(n.add(n.mul(warp, 0.5), n.mul(patchy, 0.5)), 0.38, 0.62), (0.021, 0.037, 0.012), (0.074, 0.083, 0.032)))
    green = n.mix(n.mul(n.step(n.noise(w, 0.9, 5, 0.75), 0.42, 0.62), 0.6), green, n.hsv(green, 0.5, 1.0, 0.45))
    dry = n.mix(n.mul(n.step(n.noise(w, 0.05, 6, 0.7), 0.5, 0.68), 0.75), green, (0.17, 0.14, 0.062))
    dry = n.mix(n.mul(n.step(n.noise(w, 0.021, 7, 0.75), 0.56, 0.64), 0.8), dry, soil)
    base = n.mix(worn, dry, soil)
    base = n.mix(n.mul(n.step(n.noise(w, 0.0035, 4), 0.35, 0.7), 0.25), base, n.hsv(base, 0.5, 1.0, 0.65))
    n.set(Base_Color=base, Roughness=0.95, Specular=0.2, Normal=n.bump(n.add(small, n.mul(n.noise(w, 3.0, 4), 0.4)), 0.5, 0.09))
    M['ground'] = n.m

    # Side streets: packed laterite, with paler wheel tracks and loose edges. `col` red is 1 in the middle, 0 at the edge.
    n = Nodes('laterite')
    w = n.where()
    c, seed = n.col()
    mid, across, _ = n.rgb(c)
    spots = n.noise(w, 0.35, 5, 0.62)
    soil = n.mix(0.5, n.hsv(n.tex('red_laterite_soil_stones_diff.jpg', n.scaled(w, 0.3)), 0.5, 0.95, 1.3), n.hsv(n.tex('red_dirt_mud_01_diff.jpg', n.scaled(w, 0.22, 0.8)), 0.505, 0.9, 1.25))
    soil = n.mix(0.5, soil, n.mix(n.noise(w, 0.05, 4), (0.36, 0.165, 0.078), (0.46, 0.25, 0.14)))
    track = n.math('SUBTRACT', 1.0, n.math('ABSOLUTE', n.mul(n.sub(n.math('ABSOLUTE', across), 0.36), 5.5)))
    soil = n.mix(n.mul(n.step(track, 0.0, 0.9), 0.5), soil, (0.52, 0.31, 0.185))
    edge = n.step(n.add(mid, n.mul(n.sub(spots, 0.5), 1.1)), 0.14, 0.42)
    n.set(Base_Color=soil, Roughness=0.95, Specular=0.2, Alpha=edge, Normal=n.bump(n.add(spots, n.mul(n.noise(w, 2.4, 4), 0.5)), 0.5, 0.07))
    M['laterite'] = n.m

    # The driven roads: black tarmac, as the client asked, with a little red dust blown in from the edges.
    n = Nodes('tar')
    w = n.where()
    c, seed = n.col()
    mid, across, _ = n.rgb(c)
    along, off, _ = n.split(n.uv())
    off = n.math('ABSOLUTE', off)
    grain = n.hsv(n.tex('asphalt_04_diff.jpg', n.scaled(w, 0.33)), 0.5, 0.15, 1.0)
    stones = n.noise(w, 85.0, 2, 0.6)
    black = n.mix(0.3, (0.0125, 0.0125, 0.0135), n.mix(1.0, grain, (0.1, 0.1, 0.105), 'MULTIPLY'))
    black = n.mix(n.mul(n.step(n.noise(w, 0.09, 5), 0.42, 0.72), 0.55), black, (0.027, 0.0265, 0.0265))
    black = n.mix(n.mul(n.step(stones, 0.5, 0.72), 0.5), black, (0.055, 0.053, 0.05))
    # Where wheels run it is worn smooth and pale; between them, oil has dripped.
    band = lambda at, half: n.sub(1.0, n.step(n.math('ABSOLUTE', n.sub(off, at)), half * 0.3, half))
    worn = n.mul(n.add(band(1.15, 0.6), band(2.75, 0.6)), n.add(0.45, n.mul(n.noise(w, 0.16, 4), 0.8)))
    oil = n.mul(band(1.95, 0.5), n.step(n.noise(w, 0.5, 5, 0.65), 0.42, 0.7))
    black = n.mix(n.mul(worn, 0.5), black, (0.04, 0.039, 0.038))
    black = n.mix(n.mul(oil, 0.65), black, (0.005, 0.005, 0.0055))
    # Repairs: square patches of newer, blacker tarmac with a sealed edge.
    cell = n.new('ShaderNodeCombineXYZ')
    n.put(cell.inputs[0], n.math('FLOOR', n.mul(along, 0.14)))
    n.put(cell.inputs[1], n.math('FLOOR', n.mul(n.split(n.uv())[1], 0.42)))
    pick = n.new('ShaderNodeTexWhiteNoise', noise_dimensions='2D')
    n.link(cell.outputs[0], pick.inputs[0])
    u, v = n.math('FRACT', n.mul(along, 0.14)), n.math('FRACT', n.mul(n.split(n.uv())[1], 0.42))
    inner = n.mul(n.mul(n.step(u, 0.10, 0.104), n.sub(1.0, n.step(u, 0.62, 0.624))), n.mul(n.step(v, 0.06, 0.075), n.sub(1.0, n.step(v, 0.9, 0.915))))
    patch = n.mul(n.math('GREATER_THAN', pick.outputs[0], 0.93), inner)
    black = n.mix(n.mul(patch, 0.8), black, n.mix(n.mul(stones, 0.6), (0.006, 0.006, 0.0068), (0.02, 0.02, 0.021)))
    # Cracks, sealed here and there, in the older stretches.
    vor = n.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
    warp = n.new('ShaderNodeVectorMath', operation='ADD')
    n.put(warp.inputs[0], w)
    nz = n.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 1.3
    nz.inputs['Detail'].default_value = 5
    n.put(nz.inputs['Vector'], w)
    n.link(nz.outputs['Color'], warp.inputs[1])
    n.link(warp.outputs[0], vor.inputs['Vector'])
    vor.inputs['Scale'].default_value = 0.42
    crack = n.mul(n.sub(1.0, n.step(vor.outputs[0], 0.004, 0.011)), n.step(n.noise(w, 0.06, 4), 0.5, 0.6))
    black = n.mix(n.mul(crack, 0.9), black, (0.0035, 0.0035, 0.0035))
    dust = n.mul(n.step(n.add(n.sub(1.0, mid), n.mul(n.sub(n.noise(w, 0.5, 5, 0.65), 0.5), 1.1)), 0.7, 1.2), 0.7)
    film = n.mul(n.step(n.noise(w, 0.035, 6, 0.7), 0.52, 0.78), 0.2)
    edge = n.step(n.add(mid, n.mul(n.sub(n.noise(w, 1.1, 4), 0.5), 0.2)), 0.035, 0.07)
    rough = n.sub(n.add(0.62, n.mul(n.noise(w, 0.6, 3), 0.25)), n.add(n.mul(worn, 0.12), n.mul(oil, 0.22)))
    high = n.sub(n.add(n.mul(n.tex('asphalt_04_rough.jpg', n.scaled(w, 0.6), False), 0.5), n.mul(stones, 0.6)), n.mul(crack, 1.6))
    n.set(Base_Color=n.mix(n.math('MAXIMUM', dust, film), black, (0.2, 0.1, 0.055)), Roughness=rough, Specular=0.42, Alpha=edge, Normal=n.bump(high, 0.5, 0.014))
    M['tar'] = n.m

    n = Nodes('paint_line')
    w = n.where()
    wear = n.mul(n.step(n.noise(w, 2.2, 5, 0.7), 0.36, 0.5), n.add(0.72, n.mul(n.step(n.noise(w, 14.0, 3), 0.4, 0.6), 0.28)))
    n.set(Base_Color=n.mix(n.noise(w, 0.7, 5), (0.5, 0.47, 0.42), (0.72, 0.7, 0.66)), Roughness=0.7, Alpha=n.add(0.12, n.mul(wear, 0.82)))
    M['line'] = n.m

    n = Nodes('concrete')
    w = n.where()
    c, _ = n.col()
    n.set(Base_Color=n.mix(1.0, n.mix(n.noise(w, 0.8, 5), (0.23, 0.21, 0.19), (0.4, 0.37, 0.33)), c, 'MULTIPLY'), Roughness=0.9, Specular=0.2)
    M['concrete'] = n.m

    # Plaster: the house's own paint, red earth splashed up from the ground, streaks below the eaves.
    n = Nodes('wall')
    w = n.where()
    c, seed = n.col()
    x, y, z = n.split(w)
    plaster = n.hsv(n.tex('painted_plaster_wall_diff.jpg', n.scaled(n.uv(), 0.35)), 0.5, 0.0, 1.0)
    paint = n.mix(0.35, c, n.mix(1.0, c, n.mix(1.0, plaster, (1.7, 1.7, 1.7), 'MULTIPLY'), 'MULTIPLY'))
    streak = n.noise(n.scaled(w, (2.2, 2.2, 0.16)), 1.0, 5, 0.65)
    paint = n.mix(n.mul(n.step(streak, 0.48, 0.78), 0.42), paint, n.mix(1.0, paint, (0.42, 0.36, 0.3), 'MULTIPLY'))
    splash = n.math('SUBTRACT', 1.0, n.step(n.add(z, n.mul(n.sub(n.noise(w, 1.4, 5), 0.5), 0.9)), 0.1, 0.95))
    n.set(Base_Color=n.mix(n.mul(splash, 0.75), paint, (0.31, 0.155, 0.085)), Roughness=0.88, Specular=0.25)
    M['wall'] = n.m

    n = Nodes('block')
    c, _ = n.col()
    b = n.hsv(n.tex('concrete_block_wall_diff.jpg', n.scaled(n.uv(), 0.4)), 0.5, 0.6, 1.15)
    n.set(Base_Color=n.mix(0.5, b, n.mix(1.0, b, c, 'MULTIPLY')), Roughness=0.95, Specular=0.2)
    M['block'] = n.m

    # Roof sheet: colour from the house, ribs from the photograph, rust that runs down the slope.
    n = Nodes('roof')
    uv = n.uv()
    w = n.where()
    c, rusty = n.col()
    u, v, _ = n.split(uv)
    ribs = n.tex('box_profile_metal_sheet_diff.jpg', n.scaled(uv, 0.42))
    ribs = n.hsv(ribs, 0.5, 0.0, 1.0)
    sheet = n.mix(0.65, c, n.mix(1.0, c, n.mix(1.0, ribs, (1.9, 1.9, 1.9), 'MULTIPLY'), 'MULTIPLY'))
    lap = n.math('LESS_THAN', n.math('FRACT', n.mul(v, 0.36)), 0.035)
    sheet = n.mix(n.mul(lap, 0.5), sheet, (0.03, 0.025, 0.02))
    run = n.noise(n.scaled(uv, (1.5, 0.2, 1)), 1.0, 6, 0.7)
    patch = n.noise(w, 0.22, 5, 0.65)
    rust = n.step(n.add(n.mul(run, 0.6), n.add(n.mul(patch, 0.55), n.mul(n.sub(rusty, 0.5), 0.62))), 0.55, 0.82)
    iron = n.hsv(n.tex('rusty_corrugated_iron_diff.jpg', n.scaled(uv, 0.4)), 0.5, 0.95, 1.0)
    panel = n.new('ShaderNodeTexWhiteNoise', noise_dimensions='2D')
    flo = n.new('ShaderNodeVectorMath', operation='FLOOR')
    n.put(flo.inputs[0], n.scaled(uv, (1.25, 0.36, 1)))
    n.link(flo.outputs[0], panel.inputs[0])
    sheet = n.mix(1.0, sheet, n.add(0.86, n.mul(panel.outputs[0], 0.26)), 'MULTIPLY')
    n.set(Base_Color=n.mix(rust, sheet, iron), Roughness=n.add(0.42, n.mul(rust, 0.45)), Metallic=n.mul(n.sub(1.0, rust), 0.25), Specular=0.4, Normal=n.bump(n.math('SINE', n.mul(u, 33.0)), 0.6, 0.016))
    M['roof'] = n.m

    n = Nodes('pane')
    c, _ = n.col()
    lit, odd, _ = n.rgb(c)
    # Drawn curtains: soft folds, brighter towards the middle of the room.
    px, pz, _ = n.split(n.uv())
    fold = n.add(0.72, n.mul(n.math('SINE', n.add(n.mul(px, 38.0), n.mul(odd, 20.0))), 0.16))
    dim = n.add(0.55, n.mul(n.noise(n.where(), 0.9, 3), 0.8))
    glow = n.mul(n.mul(lit, n.hour('night')), n.mul(fold, dim))
    n.set(Base_Color=(0.018, 0.022, 0.026), Roughness=0.12, Specular=0.8, Emission=n.mix(odd, (1.0, 0.43, 0.11), (1.0, 0.62, 0.27)), Emission_Strength=glow)
    M['pane'] = n.m

    def plain(name, colour, rough=0.6, **k):
        q = Nodes(name)
        q.set(Base_Color=colour, Roughness=rough, **k)
        M[name] = q.m
        return q

    n = Nodes('flat')  # painted things: frames, doors, kiosks, tanks
    c, _ = n.col()
    w = n.where()
    n.set(Base_Color=n.mix(n.mul(n.step(n.noise(w, 1.7, 5, 0.7), 0.5, 0.8), 0.35), c, n.mix(1.0, c, (0.5, 0.4, 0.32), 'MULTIPLY')), Roughness=0.55)
    M['flat'] = n.m
    plain('wire', (0.015, 0.015, 0.016), 0.6)
    plain('wood', (0.11, 0.078, 0.055), 0.9)

    # The lodge's own.
    for name, colour in (('l_wall', (0.335, 0.375, 0.41)), ('l_dark', (0.098, 0.115, 0.137))):
        n = Nodes(name)
        w = n.where()
        tone = n.mix(n.noise(w, 1.2, 5), tuple(x * 0.9 for x in colour), tuple(x * 1.1 for x in colour))
        z = n.split(w)[2]
        foot = n.math('SUBTRACT', 1.0, n.step(n.add(z, n.mul(n.sub(n.noise(w, 2, 5), 0.5), 0.5)), 0.05, 0.5))
        n.set(Base_Color=n.mix(n.mul(foot, 0.3), tone, (0.26, 0.17, 0.12)), Roughness=0.72, Specular=0.3, Normal=n.bump(n.noise(w, 7, 5), 0.18, 0.01))
        M[name] = n.m
    n = Nodes('l_roof')
    w = n.where()
    n.set(Base_Color=n.mix(n.noise(w, 0.8, 5), (0.112, 0.083, 0.071), (0.155, 0.118, 0.1)), Roughness=0.48, Metallic=0.25)
    M['l_roof'] = n.m
    plain('l_cream', (0.72, 0.54, 0.25), 0.8)
    plain('l_white', (0.82, 0.81, 0.78), 0.6)
    plain('l_tile', (0.42, 0.36, 0.3), 0.3)
    plain('l_steel', (0.75, 0.76, 0.77), 0.18, Metallic=1.0)
    plain('l_iron', (0.012, 0.0125, 0.014), 0.34, Specular=0.6)
    plain('l_gold', (0.83, 0.55, 0.17), 0.26, Metallic=1.0)
    plain('l_door', (0.075, 0.04, 0.024), 0.4)
    n = Nodes('l_punched')
    uv = n.uv()
    x, z, _ = n.split(n.scaled(uv, 46.0))
    hole = n.math('GREATER_THAN', n.mul(n.math('SINE', n.mul(x, 3.1416)), n.math('SINE', n.mul(z, 3.1416))), 0.25)
    n.set(Base_Color=(0.014, 0.014, 0.015), Roughness=0.5, Alpha=n.sub(1.0, n.mul(hole, 0.85)))
    M['l_punched'] = n.m
    n = Nodes('l_paving')
    w = n.where()
    b = n.new('ShaderNodeTexBrick')
    n.put(b.inputs['Vector'], w)
    for k, v in (('Scale', 1.0), ('Brick Width', 0.22), ('Row Height', 0.11), ('Mortar Size', 0.006)):
        b.inputs[k].default_value = v
    b.inputs['Color1'].default_value = (0.235, 0.12, 0.085, 1)
    b.inputs['Color2'].default_value = (0.3, 0.17, 0.125, 1)
    b.inputs['Mortar'].default_value = (0.12, 0.1, 0.085, 1)
    n.set(Base_Color=n.mix(n.mul(n.noise(w, 0.5, 5), 0.5), b.outputs[0], (0.23, 0.17, 0.13)), Roughness=0.85)
    M['l_paving'] = n.m
    n = Nodes('l_globe')
    n.set(Base_Color=(0.85, 0.85, 0.83), Roughness=0.3, Subsurface=0.0, Emission=(1.0, 0.86, 0.66), Emission_Strength=n.mul(n.hour('glow'), 1.0))
    M['l_globe'] = n.m
    n = Nodes('egg')
    t = n.new('ShaderNodeBsdfTransparent')
    n.put(t.inputs[0], (1.0, 0.62, 0.24))
    g = n.new('ShaderNodeBsdfGlossy')
    g.inputs['Roughness'].default_value = 0.06
    f = n.new('ShaderNodeLayerWeight')
    f.inputs[0].default_value = 0.25
    s1 = n.new('ShaderNodeMixShader')
    n.link(f.outputs[1], s1.inputs[0])
    n.link(t.outputs[0], s1.inputs[1])
    n.link(g.outputs[0], s1.inputs[2])
    a = n.new('ShaderNodeAddShader')
    n.link(s1.outputs[0], a.inputs[0])
    n.link(n.glow((1.0, 0.43, 0.08), n.mul(n.hour('glow'), 0.5)), a.inputs[1])
    n.link(a.outputs[0], n.out.inputs[0])
    M['egg'] = n.m
    n = Nodes('bulb')
    n.set(Base_Color=(0.9, 0.6, 0.25), Emission=(1.0, 0.6, 0.2), Emission_Strength=n.mul(n.hour('glow'), 5.0))
    M['bulb'] = n.m

    # The guest's car, and the others.
    for name, colour in (('paint', (0.085, 0.0055, 0.016)), ('paint_white', (0.75, 0.75, 0.73)), ('paint_silver', (0.4, 0.41, 0.42)), ('paint_black', (0.012, 0.012, 0.014)), ('paint_blue', (0.03, 0.07, 0.2)), ('paint_red', (0.33, 0.02, 0.015)), ('paint_yellow', (0.72, 0.34, 0.015))):
        n = Nodes(name)
        w = n.new('ShaderNodeTexCoord').outputs['Object']
        z = n.split(w)[2]
        # Metal flake under lacquer, and a film of road dust that thickens towards the sills.
        flake = n.noise(w, 260.0, 2)
        dust = n.mul(n.sub(1.0, n.step(n.add(z, n.mul(n.sub(n.noise(w, 3.0, 5), 0.5), 0.35)), 0.36, 0.9)), 0.2)
        n.set(Base_Color=n.mix(dust, n.mix(n.mul(flake, 0.35), colour, tuple(min(1, c * 1.9 + 0.01) for c in colour)), (0.27, 0.15, 0.085)), Roughness=n.add(0.3, n.mul(dust, 0.9)), Metallic=0.45, Clearcoat=n.sub(1.0, n.mul(dust, 1.6)), Clearcoat_Roughness=0.03)
        M[name] = n.m
    plain('trim', (0.014, 0.013, 0.014), 0.6)
    plain('hollow', (0.004, 0.004, 0.004), 1.0)
    plain('rubber', (0.012, 0.012, 0.012), 0.85)
    plain('alloy', (0.7, 0.68, 0.65), 0.25, Metallic=1.0)
    plain('glass', (0.006, 0.007, 0.009), 0.03, Specular=0.8, Clearcoat=1.0)
    plain('lens', (0.09, 0.003, 0.005), 0.06, Clearcoat=1.0)
    plain('plate', (0.55, 0.5, 0.36), 0.45)
    M['gold'] = M['l_gold']
    n = Nodes('lamps')
    n.set(Base_Color=(0.8, 0.8, 0.78), Roughness=0.1, Emission=(1.0, 0.93, 0.78), Emission_Strength=n.mul(n.hour('lamps'), 14.0))
    M['lamps'] = n.m
    n = Nodes('tails')
    n.set(Base_Color=(0.28, 0.006, 0.008), Roughness=0.15, Emission=(1.0, 0.02, 0.015), Emission_Strength=n.mul(n.hour('tails'), 4.0))
    M['tails'] = n.m

    # Leaves let some light through.
    def leaf(name, dark, light, through=0.35, rough=0.5):
        q = Nodes(name)
        info = q.new('ShaderNodeObjectInfo')
        c, seed = q.col()
        tone = q.mix(q.math('FRACT', q.add(q.mul(seed, 0.75), q.mul(info.outputs['Random'], 0.6))), dark, light)
        tone = q.hsv(tone, q.add(0.485, q.mul(info.outputs['Random'], 0.03)), 1.0, q.add(0.8, q.mul(info.outputs['Random'], 0.45)))
        q.set(Base_Color=tone, Roughness=rough, Specular=0.35)
        tr = q.new('ShaderNodeBsdfTranslucent')
        q.put(tr.inputs[0], q.hsv(tone, 0.495, 1.0, 1.35))
        ms = q.new('ShaderNodeMixShader')
        ms.inputs[0].default_value = through
        q.link(q.p.outputs[0], ms.inputs[1])
        q.link(tr.outputs[0], ms.inputs[2])
        q.link(ms.outputs[0], q.out.inputs[0])
        M[name] = q.m
    leaf('mango', (0.016, 0.034, 0.007), (0.05, 0.083, 0.017))
    leaf('neem', (0.035, 0.065, 0.012), (0.1, 0.14, 0.03), 0.4)
    leaf('cassia', (0.045, 0.085, 0.015), (0.13, 0.17, 0.035), 0.4)
    leaf('palm', (0.028, 0.055, 0.012), (0.085, 0.12, 0.03), 0.3, 0.4)
    leaf('banana', (0.06, 0.115, 0.018), (0.15, 0.215, 0.04), 0.45, 0.35)
    leaf('dead', (0.16, 0.1, 0.045), (0.27, 0.18, 0.085), 0.2, 0.8)
    leaf('weed', (0.035, 0.058, 0.015), (0.125, 0.135, 0.045), 0.35)
    leaf('straw', (0.16, 0.125, 0.055), (0.3, 0.235, 0.11), 0.3, 0.7)
    n = Nodes('bark')
    w = n.where()
    n.set(Base_Color=n.mix(n.noise(n.scaled(w, (6, 6, 1.5)), 1.0, 5), (0.055, 0.042, 0.032), (0.19, 0.155, 0.125)), Roughness=0.95)
    M['bark'] = n.m

    # The way: an amber line laid on the road, with arrows running along it. uv is metres along, and -1 to 1 across.
    n = Nodes('ribbon')
    u, v, _ = n.split(n.uv())
    span = n.hour('span')
    s = n.math('FRACT', n.math('DIVIDE', n.add(u, n.mul(n.math('ABSOLUTE', v), n.mul(span, 0.16))), span))
    arrow = n.mul(n.step(s, 0.5, 0.53), n.sub(1.0, n.step(s, 0.67, 0.7)))
    inside = n.sub(1.0, n.step(n.math('ABSOLUTE', v), 0.62, 0.7))
    tone = n.mix(n.mul(arrow, inside), (1.0, 0.36, 0.015), (1.0, 0.9, 0.66))
    soft = n.sub(1.0, n.step(n.math('ABSOLUTE', v), 0.9, 1.0))
    c, seen = n.col()
    t = n.new('ShaderNodeBsdfTransparent')
    ms = n.new('ShaderNodeMixShader')
    n.put(ms.inputs[0], n.mul(soft, seen))
    n.link(t.outputs[0], ms.inputs[1])
    n.link(n.glow(tone, n.hour('ribbon')), ms.inputs[2])
    n.link(ms.outputs[0], n.out.inputs[0])
    M['ribbon'] = n.m
    return M


AREA = (-5200.0, -4200.0, 3900.0, 4600.0)  # x0, y0, x1, y1


def bare_map():
    """How lived-in each patch of ground is: 1 in a swept compound or on a verge, 0 out in the green."""
    px = 2.5
    x0, y0, x1, y1 = AREA
    W, H = int((x1 - x0) / px), int((y1 - y0) / px)
    a = np.zeros((H, W), np.float32)

    def stamp(x, y, v):
        i, j = ((x - x0) / px).astype(int), ((y - y0) / px).astype(int)
        ok = (i >= 0) & (j >= 0) & (i < W) & (j < H)
        np.add.at(a, (j[ok], i[ok]), v)
    h = np.array([q[:4] for q in WORLD['houses']], float)
    for dx in np.linspace(-0.7, 0.7, 6):
        for dy in np.linspace(-0.7, 0.7, 6):
            stamp(h[:, 0] + dx * h[:, 2], -h[:, 1] + dy * h[:, 3], 1.0)
    for kind, pts in STREETS:
        f = fine(pts, 2.0)
        for o in (-4, -1.5, 1.5, 4):
            stamp(f[:, 0] + o, f[:, 1] + o, 0.45)

    def blur(m, sigma):
        fy, fx = np.fft.fftfreq(H), np.fft.rfftfreq(W)
        g = np.exp(-2 * (math.pi * sigma / px) ** 2 * (fy[:, None] ** 2 + fx[None, :] ** 2))
        return np.fft.irfft2(np.fft.rfft2(m) * g, s=m.shape).astype(np.float32)
    close, wide = blur(a, 5.5), blur(a, 26)
    live = np.clip(close * 1.25 + wide * 0.75, 0, 1)
    im = bpy.data.images.new('bare', W, H, float_buffer=False, alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    buf = np.ones((H, W, 4), np.float32)
    buf[..., 0] = live
    buf[..., 1] = np.clip(wide, 0, 1)
    im.pixels.foreach_set(buf.ravel())
    im.pack()
    return im


# ---------- Ground and roads ----------

def ground(M):
    x0, y0, x1, y1 = AREA
    far = 9000
    xs = [-far, x0, x1, far]
    ys = [-far, y0, y1, far]
    co, uv = [], []
    for i in range(3):
        for j in range(3):
            for x, y in ((xs[i], ys[j]), (xs[i + 1], ys[j]), (xs[i + 1], ys[j + 1]), (xs[i], ys[j + 1])):
                co.append((x, y, 0))
                uv.append(((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)))
    mesh('ground', np.array(co, np.float32), np.full(9, 4, np.int32), np.array(uv, np.float32), None, M['ground'])


def strip(points, offsets, z, colours, name, mat, M, keep=None, close=False):
    """A ribbon along a line: at each point one vertex per offset. `keep` drops stretches."""
    p = np.array(points, float)
    d = np.gradient(p, axis=0)
    d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)
    side = np.column_stack((-d[:, 1], d[:, 0]))
    along = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))))
    off = np.array(offsets, float)
    off = np.broadcast_to(off, (len(p), off.shape[-1])) if off.ndim == 1 else off
    rows = p[:, None, :] + side[:, None, :] * off[:, :, None]
    k = off.shape[1]
    co = np.zeros((len(p), k, 3), np.float32)
    co[..., :2] = rows
    # A hair's breadth between neighbours: see-through faces lying in one plane render black.
    co[..., 2] = z + (np.arange(len(p)) % 7)[:, None] * 0.002
    i = np.arange(len(p) - 1)
    if keep is not None:
        i = i[keep[:-1] & keep[1:]]
    quads, uvs, cols = [], [], []
    colours = np.array(colours, np.float32)
    for j in range(k - 1):
        quads.append(np.stack((co[i, j + 1], co[i, j], co[i + 1, j], co[i + 1, j + 1]), 1))
        U = np.stack((along[i], along[i], along[i + 1], along[i + 1]), 1)
        V = np.stack((off[i, j + 1], off[i, j], off[i + 1, j], off[i + 1, j + 1]), 1)
        uvs.append(np.stack((U, V), 2))
        cols.append(np.broadcast_to(np.stack((colours[j + 1], colours[j], colours[j], colours[j + 1])), (len(i), 4, 4)))
    return np.concatenate(quads).reshape(-1, 3), np.concatenate(uvs).reshape(-1, 2), np.concatenate(cols).reshape(-1, 4)


def lay(name, parts, M, mat):
    if not parts:
        return None
    co = np.concatenate([p[0] for p in parts]).astype(np.float32)
    return mesh(name, co, np.full(len(co) // 4, 4, np.int32), np.concatenate([p[1] for p in parts]).astype(np.float32), np.concatenate([p[2] for p in parts]).astype(np.float32), M[mat])


def smooth(points, step=2.0, soft=2.2):
    p = fine(points, step)
    if len(p) < 6:
        return p
    k = np.exp(-np.arange(-3, 4) ** 2 / (2 * soft))
    k /= k.sum()
    q = np.pad(p, ((3, 3), (0, 0)), 'edge')
    out = np.column_stack([np.convolve(q[:, i], k, 'valid') for i in (0, 1)])
    out[0], out[-1] = p[0], p[-1]
    return out


def roads(M):
    earth, tar, lines, drains = [], [], [], []
    band = lambda h, s: ([-h - s, -h, -h * 0.5, 0, h * 0.5, h, h + s], [(0, -1, 0, 1), (0.45, -0.8, 0, 1), (1, -0.4, 0, 1), (1, 0, 0, 1), (1, 0.4, 0, 1), (0.45, 0.8, 0, 1), (0, 1, 0, 1)])
    flat = lambda h: ([-h, -h + 0.5, -h + 1.4, h - 1.4, h - 0.5, h], [(0, -1, 0, 1), (0.35, -0.8, 0, 1), (1, -0.5, 0, 1), (1, 0.5, 0, 1), (0.35, 0.8, 0, 1), (0, 1, 0, 1)])
    black = []
    for si, (kind, pts) in enumerate(STREETS):
        p = smooth(pts, 3.0 if kind < 2 else 5.0)
        if len(p) < 2:
            continue
        if kind >= 2:
            earth.append(strip(p, *(lambda b: (b[0], 0.025 + 0.004 * (si % 5), b[1]))(band(HALF[kind] - 0.4, 1.5)), 'e', 'laterite', M))
        else:
            h = HALF[kind]
            earth.append(strip(p, *(lambda b: (b[0], 0.05, b[1]))(band(h + 1.4, 2.2)), 'e', 'laterite', M))
            black.append((p, h, 0.075 if kind else 0.085, kind, si))
    # The lodge's own two streets, from the second turning to its gate and on past it.
    own = CENTRE[np.hypot(*(CENTRE - JUNCTIONS[1]).T).argmin():]
    tail = own[-1] + (own[-1] - own[-2]) / np.linalg.norm(own[-1] - own[-2]) * 34
    own = np.vstack((own, tail))
    for _ in range(5):
        own = smooth(own, 2.0)
    earth.append(strip(own, *(lambda b: (b[0], 0.05, b[1]))(band(4.2, 1.8)), 'e', 'laterite', M))
    black.append((own, 3.15, 0.08, 2, -2))
    for p, h, z, kind, si in black:
        o, c = flat(h)
        tar.append(strip(p, o, z, c, 't', 'tar', M))
        white = [(1, 1, 1, 1)] * 2
        clearof = np.array([road_gap(x, y, si) if si >= 0 else 9 for x, y in p]) > 0.6
        if kind < 2:
            q = smooth(p, 0.75, 1.0)
            s = np.concatenate(([0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))))
            open_ = np.array([min((math.hypot(x - a, y - b) for a, b in JUNCTIONS[: 1 if kind else 0]), default=99) for x, y in q]) > 9.5
            dashes = (s % 9.0) < 4.0
            if kind and SET == 'd':
                # Down the long run the marks stand twice as far apart, as they do on open road. The film moves four
                # metres a picture there: marks nine metres apart would be close to running backwards.
                apart = [np.hypot(*(q - J).T) for J in JUNCTIONS[:2]]
                dashes = np.where((apart[0] > 140) & (apart[1] > 98), (s % 18.0) < 6.0, dashes)
            lines.append(strip(q, [-0.075, 0.075], z + 0.012, white, 'l', 'line', M, dashes & open_))
            if kind == 0:
                for e in (-h + 0.45, h - 0.45):
                    lines.append(strip(p, [e - 0.06, e + 0.06], z + 0.012, white, 'l', 'line', M, clearof))
            # Open concrete drains along both sides, broken where a street joins.
            for sgn in (-1, 1):
                b = sgn * (h + 1.9)
                near = np.array([way_gap(x, y, 60) < 50 for x, y in p])
                d = np.gradient(p, axis=0)
                d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)
                mouth = np.array([road_gap(x, y, si) for x, y in p + np.column_stack((-d[:, 1], d[:, 0])) * b]) > 3.4
                drains.append(strip(p, [b - 0.42, b - 0.24, b - 0.2, b + 0.2, b + 0.24, b + 0.42], 0.11, [(1, 1, 1, 1), (1, 1, 1, 1), (0.1, 0.1, 0.1, 1), (0.1, 0.1, 0.1, 1), (1, 1, 1, 1), (1, 1, 1, 1)], 'd', 'concrete', M, clearof & near & mouth))
    # Where the driven roads meet, the inside corners are cut on a curve.
    for k, J in enumerate(JUNCTIONS):
        i = int(np.hypot(*(CENTRE - J).T).argmin())
        unit = lambda v: v / np.linalg.norm(v)
        came, goes = unit(CENTRE[i - 1] - J), unit(CENTRE[i + 1] - J)
        h0, h1 = ((5.0, 3.7), (3.7, 3.15), (3.15, 3.15))[k]
        arms = [(came, goes)] + ([(-came, goes)] if k < 2 else [])
        for A, B in arms:
            # The corner is where the two road edges on this side cross.
            na = np.array([-A[1], A[0]])
            na = na if na @ B > 0 else -na
            nb = np.array([-B[1], B[0]])
            nb = nb if nb @ A > 0 else -nb
            try:
                t = np.linalg.solve(np.column_stack((A, -B)), nb * h1 - na * h0)
            except np.linalg.LinAlgError:
                continue
            C = J + na * h0 + A * t[0]
            cut = (7.0, 5.0, 4.0)[k]
            P, Q = C + A * cut, C + B * cut
            arc = [(1 - u) ** 2 * P + 2 * u * (1 - u) * (C * 0.93 + (P + Q) * 0.035) + u ** 2 * Q for u in np.linspace(0, 1, 11)]
            back = C - (na * 1.6 + nb * 1.6)
            co, col = [], []
            # The patch reaches in under both roads, whose ragged edges would show the earth there.
            arc = [P - na * 1.6, *arc, Q - nb * 1.6]
            for p, q in zip(arc, arc[1:]):
                co += [(*back, 0.072), (*p, 0.072), (*q, 0.072), (*back, 0.072)]
                rag = lambda v: 1.0 if v is arc[0] or v is arc[-1] else 0.1
                col += [(1, 0, 0, 1), (rag(p), 0, 0, 1), (rag(q), 0, 0, 1), (1, 0, 0, 1)]
            if k == 2:
                continue  # only a bend: no road goes on
            # And a solid piece across the mouth of the side road.
            m0 = J + B * (h0 - 1.2) / max(0.3, B @ na)
            w = nb * (h1 - 0.7)
            lift = 2.6 / max(0.3, B @ na)
            sq = [m0 - w, m0 + w, m0 + w + B * lift, m0 - w + B * lift]
            tar.append((np.array([(*v, 0.0735) for v in sq]), np.zeros((4, 2)), np.array([(1, 0, 0, 1)] * 4)))
            tar.append((np.array(co), np.zeros((len(co), 2)), np.array(col)))
    lay('earth', earth, M, 'laterite')
    lay('tar', tar, M, 'tar')
    lay('lines', lines, M, 'line')
    lay('drains', drains, M, 'concrete')


def LODGE(u, v, z):
    """The lodge's own frame (lodge.py): u along the street, v back from it."""
    e, o = np.array(WORLD['lodge']['east']) * (1, -1), np.array(WORLD['lodge']['at']) * (1, -1)
    return (o[0] + e[0] * u - e[1] * v, o[1] + e[1] * u + e[0] * v, z + 0.06)


# ---------- Houses ----------

PAINTS = [(0.76, 0.66, 0.47), (0.8, 0.74, 0.62), (0.7, 0.47, 0.26), (0.78, 0.76, 0.7), (0.62, 0.33, 0.2), (0.36, 0.48, 0.55), (0.72, 0.58, 0.31), (0.55, 0.6, 0.42), (0.74, 0.5, 0.42), (0.6, 0.57, 0.51), (0.8, 0.77, 0.72), (0.5, 0.4, 0.3)]
ROOFS = [((0.42, 0.42, 0.42), 0.45, 5), ((0.34, 0.335, 0.33), 0.62, 5), ((0.27, 0.2, 0.16), 0.95, 4), ((0.2, 0.048, 0.03), 0.4, 3), ((0.105, 0.065, 0.05), 0.22, 3), ((0.035, 0.085, 0.05), 0.3, 1), ((0.04, 0.085, 0.17), 0.3, 1), ((0.3, 0.1, 0.06), 0.55, 2)]
ROOF_BAG = [i for i, r in enumerate(ROOFS) for _ in range(r[2])]


def framer(x, y, angle, z=0.0):
    """Map angle is measured in x east, z south; u runs along the house's width, v to its back."""
    c, s = math.cos(angle), -math.sin(angle)
    return lambda u, v, h: (x + c * u - s * v, y + s * u + c * v, z + h)


def house(buf, x, y, w, d, angle, near):
    r = R.random
    if w < d:
        w, d, angle = d, w, angle + math.pi / 2
    # Turn the front to the nearest street.
    F = framer(x, y, angle)
    if road_gap(*F(0, d / 2 + 3, 0)[:2]) < road_gap(*F(0, -d / 2 - 3, 0)[:2]):
        angle += math.pi
        F = framer(x, y, angle)
    paint = PAINTS[int(r() * len(PAINTS))]
    paint = tuple(min(0.85, c * (0.82 + 0.3 * r())) for c in paint)
    col = (*paint, r())
    trim = ((0.75, 0.74, 0.7), (0.12, 0.07, 0.045), (0.2, 0.2, 0.2), (0.16, 0.05, 0.03))[int(r() * 4)]
    storeys = 2 if w * d > 110 and r() < 0.2 else 1
    H = 2.9 * storeys + 0.35
    a, b = w / 2, d / 2
    kind = 'bare' if near < 900 and r() < 0.075 else 'gable' if r() < 0.34 else 'hip'
    if kind == 'bare':
        # Half built, as so many are: sandcrete blocks, rooms open to the sky, starter bars on the columns.
        h = 1.4 + 1.8 * r()
        grey = (0.9 + 0.2 * r(),) * 3 + (1,)
        t = 0.09
        for u0, u1, v0, v1 in ((-a, a, -b - t, -b + t), (-a, a, b - t, b + t), (-a - t, -a + t, -b, b), (a - t, a + t, -b, b), (-0.1, 0.1, -b, b), (-a, a, -0.1, 0.1)):
            box(buf, 'block', F, u0, u1, v0, v1, 0, h * (0.8 + 0.2 * r()), grey, 'd')
        if near < 260:
            for u in (-a, 0, a):
                for v in (-b, 0, b):
                    box(buf, 'concrete', F, u - 0.12, u + 0.12, v - 0.12, v + 0.12, 0, h + 0.5, (1, 1, 1, 1), 'd')
                    rod(buf, 'wire', F(u, v, h + 0.5), F(u, v, h + 1.1), 0.02, 4)
        return
    box(buf, 'wall', F, -a, a, -b, b, 0, H, col, 'td')
    ri = ROOF_BAG[int(r() * len(ROOF_BAG))]
    shade = 0.85 + 0.3 * r()
    roof = (*(c * shade for c in ROOFS[ri][0]), min(1, max(0, ROOFS[ri][1] + (r() - 0.5) * 0.45)))
    o = 0.55 + 0.2 * r()
    k = b + o
    rise = k * (0.42 + 0.16 * r())
    A, B = a + o, b + o
    fascia = (*((0.7, 0.68, 0.64) if r() < 0.4 else (0.07, 0.045, 0.035)), 1)
    e = H - 0.05

    def slope(points, along, up):
        buf.add('roof', [F(*p) for p in points], [(p[along], math.hypot(p[2] - e, (B - abs(p[1])) if up else (A - abs(p[0])))) for p in points], roof)
    top = e + rise
    if kind == 'hip':
        g = max(0.02, A - B)
        slope([(-A, -B, e), (A, -B, e), (g, 0, top), (-g, 0, top)], 0, 1)
        slope([(A, B, e), (-A, B, e), (-g, 0, top), (g, 0, top)], 0, 1)
        slope([(A, -B, e), (A, B, e), (g, 0, top)], 1, 0)
        slope([(-A, B, e), (-A, -B, e), (-g, 0, top)], 1, 0)
        edges = [((-A, -B), (A, -B)), ((A, -B), (A, B)), ((A, B), (-A, B)), ((-A, B), (-A, -B))]
        if near < 260:
            for p in ((-A, -B), (A, -B), (A, B), (-A, B)):
                rod(buf, 'roof', F(*p, e + 0.02), F(math.copysign(g, p[0]), 0, top + 0.02), 0.07, 5, roof)
    else:
        slope([(-A, -B, e), (A, -B, e), (A, 0, top), (-A, 0, top)], 0, 1)
        slope([(A, B, e), (-A, B, e), (-A, 0, top), (A, 0, top)], 0, 1)
        for s in (-1, 1):
            buf.add('wall', [F(s * a, -b, H - 0.1), F(s * a, b, H - 0.1), F(s * a, 0, H - 0.1 + rise * b / B)], None, col)
        edges = [((-A, -B), (A, -B)), ((A, B), (-A, B))]
    if near < 260:
        rod(buf, 'roof', F(-(A if kind == 'gable' else g), 0, top + 0.02), F(A if kind == 'gable' else g, 0, top + 0.02), 0.08, 5, roof)
    for p, q in edges:
        buf.quad('flat', F(*p, e - 0.22), F(*q, e - 0.22), F(*q, e + 0.01), F(*p, e + 0.01), fascia)
    buf.quad('flat', F(-A, B, e - 0.02), F(A, B, e - 0.02), F(A, -B, e - 0.02), F(-A, -B, e - 0.02), (0.35, 0.32, 0.28, 1))

    # Windows and doors, on every side.
    for L, P, D in ((w, lambda s, out, z: F(s, -b - out, z), 1), (w, lambda s, out, z: F(-s, b + out, z), 0), (d, lambda s, out, z: F(a + out, s, z), 0), (d, lambda s, out, z: F(-a - out, -s, z), 0)):
        n = max(1, int(L / 3.1))
        for f in range(storeys):
            for i in range(n):
                s = (i + 0.5) / n * L - L / 2
                z = 1.05 + f * 2.95
                if D and f == 0 and i == n // 2:
                    c = ((0.16, 0.07, 0.035), (0.3, 0.16, 0.08), (0.07, 0.1, 0.15))[int(r() * 3)]
                    buf.quad('flat', P(s - 0.5, 0.03, 0.1), P(s + 0.5, 0.03, 0.1), P(s + 0.5, 0.03, 2.25), P(s - 0.5, 0.03, 2.25), (*c, 1))
                    continue
                if r() < 0.12:
                    continue
                hw = 0.55 + 0.2 * r()
                lit = 1.0 if r() < 0.42 else 0.0
                buf.quad('pane', P(s - hw, 0.02, z), P(s + hw, 0.02, z), P(s + hw, 0.02, z + 1.15), P(s - hw, 0.02, z + 1.15), (lit * (0.5 + 0.8 * r()), r(), 0, 1))
                if near < 260:
                    t = (*trim, 1)
                    for x0, x1, z0, z1 in ((-hw - 0.07, hw + 0.07, -0.08, 0), (-hw - 0.07, hw + 0.07, 1.15, 1.23), (-hw - 0.07, -hw, 0, 1.15), (hw, hw + 0.07, 0, 1.15), (-0.03, 0.03, 0, 1.15), (-hw, hw, 0.36, 0.385), (-hw, hw, 0.76, 0.785)):
                        buf.quad('flat', P(s + x0, 0.05, z + z0), P(s + x1, 0.05, z + z0), P(s + x1, 0.05, z + z1), P(s + x0, 0.05, z + z1), t)
    # A porch across part of the front.
    if near < 500 and r() < 0.55:
        pw, pd = w * (0.35 + 0.4 * r()), 1.7 + 0.8 * r()
        pu = (w - pw) / 2 * (2 * r() - 1)
        v0 = -b - pd
        box(buf, 'concrete', F, pu - pw / 2, pu + pw / 2, v0, -b, 0, 0.16, (1, 1, 1, 1), 'db')
        z = 2.45
        pts = [(pu - pw / 2 - 0.3, v0 - 0.35, z), (pu + pw / 2 + 0.3, v0 - 0.35, z), (pu + pw / 2 + 0.3, -b, z + 0.5), (pu - pw / 2 - 0.3, -b, z + 0.5)]
        buf.add('roof', [F(*p) for p in pts], [(p[0], p[1]) for p in pts], roof)
        buf.quad('flat', F(*pts[0][:2], z - 0.18), F(*pts[1][:2], z - 0.18), F(*pts[1]), F(*pts[0]), fascia)
        n = max(2, int(pw / 2.4) + 1)
        for i in range(n):
            u = pu - pw / 2 + 0.12 + (pw - 0.24) * i / (n - 1)
            box(buf, 'wall', F, u - 0.11, u + 0.11, v0, v0 + 0.22, 0.1, z, col, 'td')
    # A black water tank on its stand.
    if near < 500 and r() < 0.22:
        u, v = a + 1.5, b - 1.2
        if road_gap(*F(u, v, 0)[:2]) > 1.6:
            h = 2.2 if r() < 0.5 else 0.3
            for i in (-0.55, 0.55):
                for j in (-0.55, 0.55):
                    box(buf, 'concrete', F, u + i - 0.1, u + i + 0.1, v + j - 0.1, v + j + 0.1, 0, h, (1, 1, 1, 1), 'd')
            box(buf, 'concrete', F, u - 0.75, u + 0.75, v - 0.75, v + 0.75, h, h + 0.12)
            c = (0.016, 0.016, 0.018, 1) if r() < 0.75 else (0.03, 0.1, 0.25, 1)
            z = h + 0.12
            lathe(buf, 'flat', F, u, v, [(0.62, z), (0.62, z + 0.28), (0.585, z + 0.31), (0.62, z + 0.34), (0.62, z + 0.7), (0.585, z + 0.73), (0.62, z + 0.76), (0.62, z + 1.1), (0.45, z + 1.32), (0.18, z + 1.42), (0.18, z + 1.5), (0.001, z + 1.5)], 14, c)
    # A wall round the compound, left open where the gate is.
    if near < 300 and r() < 0.42:
        m = [2.2 + 3.2 * r() for _ in range(4)]
        u0, u1, v0, v1 = -a - m[0], a + m[1], -b - m[2], b + m[3]
        ring = [F(u, v, 0)[:2] for u, v in [(u0 + (u1 - u0) * i / 6, q) for i in range(7) for q in (v0, v1)] + [(q, v0 + (v1 - v0) * i / 6) for i in range(7) for q in (u0, u1)]]
        if all(road_gap(*p) > 0.7 for p in ring) and not any(math.hypot(px - p[0], py - p[1]) < rr for p in ring for px, py, (rr, who) in homes.around(*p, 14) if who != (x, y)) and min(math.hypot(*p) for p in ring) > 34:
            h = 1.7 + 0.4 * r()
            stuff, c = ('block', (1, 1, 1, 1)) if r() < 0.55 else ('wall', col)
            t = 0.075
            gate = u0 + (u1 - u0) * (0.2 + 0.5 * r())
            for q in ((u0, gate - 1.6, v0 - t, v0 + t), (gate + 1.6, u1, v0 - t, v0 + t), (u0, u1, v1 - t, v1 + t), (u0 - t, u0 + t, v0, v1), (u1 - t, u1 + t, v0, v1)):
                if q[1] - q[0] > 0.05:
                    box(buf, stuff, F, *q, 0, h, c, 'd')
                    box(buf, 'concrete', F, q[0] - 0.04, q[1] + 0.04, q[2] - 0.04, q[3] + 0.04, h, h + 0.07, (0.9, 0.9, 0.9, 1), 'd')
            for u in (gate - 1.6, gate + 1.6):
                box(buf, 'concrete', F, u - 0.2, u + 0.2, v0 - 0.2, v0 + 0.2, 0, h + 0.35, (1, 1, 1, 1), 'd')
            g = ((0.02, 0.02, 0.022), (0.2, 0.03, 0.02), (0.03, 0.07, 0.15), (0.05, 0.09, 0.05))[int(r() * 4)]
            box(buf, 'flat', F, gate - 1.4, gate + 1.4, v0 - 0.03, v0 + 0.03, 0.08, h - 0.05, (*g, 1))


homes = Near(20)
KEEP_OFF = 29.0  # the lodge's own ground


def houses(M):
    buf = Buf()
    kept = []
    for x, z, w, d, a, real in WORLD['houses']:
        y = -z
        near = way_gap(x, y, 1000) if abs(x) < 2600 and abs(y) < 1400 else 1000
        # The lodge's compound, and the ground the last shot looks over.
        if math.hypot(x - LODGE(1, 11, 0)[0], y - LODGE(1, 11, 0)[1]) < KEEP_OFF or (near < 260 and in_sight(x, y, max(w, d) * 0.5, 4.5)):
            continue
        kept.append((x, y, w, d, a, near))
        homes.put(x, y, (math.hypot(w, d) / 2, (x, y)))
    for q in kept:
        # One that stands in the way of the moved camera is still worked out, so that chance runs on as before.
        gone = q[5] < 260 and in_sight(q[0], q[1], max(q[2], q[3]) * 0.5, 4.5, NOW)
        house(Buf() if gone else buf, *q)
        if gone:
            say('house out of the way', round(q[0]), round(q[1]))
    for ob in buf.build('town', M):
        pass
    say(len(kept), 'houses')


# ---------- Growing things ----------

def store():
    c = bpy.data.collections.new('store')
    return c


def crown(mat, name, M, size, trunk, seed, lumps, leaves, leaf, flat=0.8, droop=0.35, open_=0.0):
    """A broad-leaved tree, `size` across: a forked trunk and leaves in rosettes over lumps of crown."""
    g = random.Random(seed)
    buf = Buf()
    rad = size / 2
    heart = np.array([0, 0, trunk + rad * flat * 0.85])
    tips = []
    for i in range(lumps):
        # Lumps sit on the outside of one big dome.
        z = 1 - 1.55 * (i + 0.5) / lumps
        a = i * 2.39996 + g.uniform(-0.35, 0.35)
        q = math.sqrt(max(0, 1 - z * z))
        k = g.uniform(0.55, 0.8)
        c = heart + np.array([math.cos(a) * q * rad * k, math.sin(a) * q * rad * k, z * rad * flat * k])
        tips.append((c, rad * g.uniform(0.34, 0.5)))
    base = np.array([0, 0, -0.2])
    fork = np.array([g.uniform(-.3, .3), g.uniform(-.3, .3), trunk * 0.75])
    rod(buf, 'bark', base, fork, size * 0.026 + 0.05, 8)
    for c, r in tips[::1]:
        mid = fork + (c - fork) * 0.5 + np.array([0, 0, -0.1 * rad])
        rod(buf, 'bark', fork, mid, size * 0.011 + 0.02, 5)
        rod(buf, 'bark', mid, c, size * 0.006 + 0.012, 4)
    rs = np.random.default_rng(seed)
    n = leaves
    weight = np.array([r ** 2 for _, r in tips])
    pick = rs.choice(len(tips), n, p=weight / weight.sum())
    C = np.array([c for c, _ in tips])[pick]
    Rr = np.array([r for _, r in tips])[pick]
    d = rs.normal(size=(n, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    d[:, 2] = np.where(d[:, 2] < -0.35, -d[:, 2] * 0.6, d[:, 2])
    depth = 1 - rs.random(n) ** 2.2 * 0.5
    pos = C + d * (Rr * depth)[:, None] * np.array([1, 1, flat])
    ok = rs.random(n) > open_
    pos, d = pos[ok], d[ok]
    n = len(pos)
    # Ten leaves to a rosette, each a pair of triangles folded along the rib.
    per = 9
    ax = np.repeat(d * 0.75 + rs.normal(size=(n, 3)) * 0.3, per, 0)
    ax /= np.linalg.norm(ax, axis=1, keepdims=True)
    out = rs.normal(size=(n * per, 3)) + ax * 0.5
    out -= ax * (out * ax).sum(1, keepdims=True) * 0.75
    out[:, 2] -= droop
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    side = np.cross(ax, out)
    side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-6)
    long = leaf[0] * rs.uniform(0.7, 1.25, n * per)[:, None]
    wide = leaf[1] * rs.uniform(0.8, 1.2, n * per)[:, None]
    p0 = np.repeat(pos, per, 0) + rs.normal(size=(n * per, 3)) * leaf[0] * 0.35
    mid = p0 + out * long * 0.5 + ax * wide * 0.1
    tip = p0 + out * long - np.array([0, 0, 1]) * long * 0.12
    co = np.stack((p0, mid - side * wide, tip, mid + side * wide), 1).reshape(-1, 3).astype(np.float32)
    inner = np.repeat(np.repeat(depth[ok], per), 4)
    col = np.zeros((len(co), 4), np.float32)
    col[:, 3] = np.repeat(rs.random(n * per), 4) * 0.7 + np.clip(inner - 0.6, 0, 0.4) * 0.7
    return buf, (mat, co, col)


def finish(name, buf, leaves, M, c):
    """One object from bark and leaves together, so that it can be planted many times."""
    obs = buf.build(name, M, c) if buf.parts else []
    for mat, co, col in leaves:
        obs.append(mesh(f'{name}.{mat}', co, np.full(len(co) // 4, 4, np.int32), None, col, M[mat], c))
    if len(obs) > 1:
        with bpy.context.temp_override(active_object=obs[0], selected_editable_objects=obs, selected_objects=obs, object=obs[0]):
            bpy.ops.object.join()
    obs[0].name = name
    return obs[0]


def fronds(seed, n, length, start, lift, leaflets=34, width=0.045, reach=0.55, curl=1.5, mat='palm'):
    g = np.random.default_rng(seed)
    co, col = [], []
    for i in range(n):
        a = i * 2.39996 + g.uniform(-0.2, 0.2)
        up = lift[0] + (lift[1] - lift[0]) * (i / n) ** 0.8 + g.uniform(-0.1, 0.1)
        L = length * g.uniform(0.85, 1.1)
        h = np.array([math.cos(a), math.sin(a), 0])
        s = np.array([-h[1], h[0], 0])
        t = np.linspace(0.06, 1, leaflets)
        ang = up - curl * t ** 1.6
        step = np.diff(np.concatenate(([0], t))) * L
        spine = np.array(start) + np.cumsum(step * np.cos(ang))[:, None] * h + np.cumsum(step * np.sin(ang))[:, None] * np.array([0, 0, 1])
        tan = np.cos(ang)[:, None] * h + np.sin(ang)[:, None] * np.array([0, 0, 1])
        size = reach * np.sin(np.clip(t * 2.7 + 0.25, 0, math.pi)) ** 0.6 * length / 3.6
        tone = g.random()
        for sg in (-1, 1):
            out = s * sg * 0.8 + tan * 0.55 + np.array([0, 0, -0.32]) + g.normal(size=(leaflets, 3)) * 0.12
            out /= np.linalg.norm(out, axis=1, keepdims=True)
            e = spine + out * size[:, None]
            e[:, 2] -= size * 0.22
            m = (spine + e) / 2
            m[:, 2] += size * 0.06
            w = tan * width * length / 3.6
            co.append(np.stack((spine, m - w, e, m + w), 1).reshape(-1, 3))
            col.append(np.column_stack((np.zeros((leaflets * 4, 3)), np.full(leaflets * 4, tone))))
        # The rib.
        r = s * 0.022
        q = np.stack((spine[:-1] - r, spine[:-1] + r, spine[1:] + r * 0.6, spine[1:] - r * 0.6), 1).reshape(-1, 3)
        co.append(q)
        col.append(np.column_stack((np.zeros((len(q), 3)), np.full(len(q), 0.9))))
    return mat, np.concatenate(co).astype(np.float32), np.concatenate(col).astype(np.float32)


def palm(name, M, c, seed, tall, lean=0.0, oil=False):
    g = random.Random(seed)
    buf = Buf()
    pts = [(lean * (t ** 1.7) * tall, 0, t * tall) for t in np.linspace(0, 1, 9)]
    pts[0] = (0, 0, -0.2)
    r = 0.24 if oil else 0.14
    for i, (p, q) in enumerate(zip(pts, pts[1:])):
        rod(buf, 'bark', p, q, r * (1.15 - 0.04 * i), 9)
    top = pts[-1]
    kinds = [fronds(seed, 30 if oil else 22, 3.9 if oil else 4.2, top, (1.45, -0.35) if oil else (1.35, -0.45), curl=1.35 if oil else 1.6, reach=0.62)]
    kinds.append(fronds(seed + 9, 5, 3.2, (top[0], 0, top[2] - 0.2), (-0.5, -1.0), curl=0.7, mat='dead'))
    return finish(name, buf, kinds, M, c)


def banana(name, M, c, seed):
    g = np.random.default_rng(seed)
    buf = Buf()
    co, col = [], []
    for k in range(g.integers(3, 6)):
        bx, by = g.uniform(-0.9, 0.9, 2)
        tall = g.uniform(1.5, 2.8)
        rod(buf, 'bark', (bx, by, -0.1), (bx, by, tall), 0.1, 8)
        for i in range(8):
            a = i * 2.39996 + g.uniform(-.3, .3)
            h, s = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
            L, W = g.uniform(1.6, 2.4), g.uniform(0.26, 0.36)
            t = np.linspace(0, 1, 13)
            ang = g.uniform(0.7, 1.35) - 1.9 * t ** 1.3
            spine = np.array([bx, by, tall]) + np.cumsum(np.cos(ang) / 13 * L)[:, None] * h + np.cumsum(np.sin(ang) / 13 * L)[:, None] * np.array([0, 0, 1])
            w = W * np.sin(np.clip(t * 2.9 + 0.12, 0, math.pi)) ** 0.5
            tone = g.random()
            for sg in (-1, 1):
                edge = spine + s * sg * w[:, None] + np.array([0, 0, 0.35]) * w[:, None]
                # Torn by the wind: each strip hangs a little differently.
                for j in range(12):
                    drop = np.array([0, 0, -abs(g.normal()) * 0.12])
                    co.append(np.array([spine[j], spine[j + 1], edge[j + 1] + drop, edge[j] + drop]))
                    col += [(0, 0, 0, tone)] * 4
    return finish(name, buf, [('banana', np.concatenate(co).astype(np.float32), np.array(col, np.float32))], M, c)


def clump(name, M, c, seed, blades=90, tall=1.1, spread=0.5, mat='weed'):
    """Rough grass, waist high."""
    g = np.random.default_rng(seed)
    a = g.uniform(0, 6.283, blades)
    r = spread * np.sqrt(g.random(blades)) * 0.6
    base = np.column_stack((np.cos(a) * r, np.sin(a) * r, np.zeros(blades)))
    lean = np.column_stack((np.cos(a), np.sin(a), np.zeros(blades))) * g.uniform(0.15, 0.75, (blades, 1)) + g.normal(size=(blades, 3)) * 0.12
    h = tall * g.uniform(0.5, 1.15, (blades, 1))
    mid = base + lean * h * 0.4 + np.array([0, 0, 1]) * h * 0.65
    tip = base + lean * h * 1.0 + np.array([0, 0, 1]) * h * 0.95
    side = np.column_stack((-np.sin(a), np.cos(a), np.zeros(blades))) * 0.014
    co = np.concatenate((np.stack((base - side, base + side, mid + side, mid - side), 1), np.stack((mid - side, mid + side, tip + side * 0.1, tip - side * 0.1), 1))).reshape(-1, 3).astype(np.float32)
    col = np.zeros((len(co), 4), np.float32)
    col[:, 3] = np.tile(np.repeat(g.random(blades), 4), 2)
    return mesh(name, co, np.full(len(co) // 4, 4, np.int32), None, col, M[mat], c)


def scans(M, c):
    """Scanned shrubs and weeds (Poly Haven, CC0), greened to match."""
    want = {'jacaranda_tree': ['jacaranda_tree_LOD1'], 'tree_small_02': ['tree_small_02_LOD1'], 'shrub_02': [f'shrub_02_{k}_LOD1' for k in 'abcd'], 'island_tree_02': ['island_tree_02_LOD1'], 'island_tree_01': ['island_tree_01_LOD1'], 'grass_medium_02': [f'grass_medium_02_{k}' for k in 'abcde']}
    out = {}
    for lib, names in want.items():
        with bpy.data.libraries.load(os.path.join(ASSETS, lib, f'{lib}.blend')) as (src, dst):
            dst.objects = [n for n in names if n in src.objects]
        for ob in dst.objects:
            ob.parent = None
            ob.modifiers.clear()
            ob.matrix_world.identity()
            c.objects.link(ob)
            for s in ob.material_slots:
                m = s.material
                if not m or m.get('greened'):
                    continue
                m['greened'] = 1
                if 'jacaranda' in lib:
                    continue
                if 'leav' in m.name or 'shrub' in m.name or 'searsia' in m.name or 'grass' in m.name:
                    p = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
                    if p and p.inputs['Base Color'].is_linked:
                        src_s = p.inputs['Base Color'].links[0].from_socket
                        h = m.node_tree.nodes.new('ShaderNodeHueSaturation')
                        h.inputs['Hue'].default_value = 0.53
                        h.inputs['Saturation'].default_value = 1.25
                        h.inputs['Value'].default_value = 0.75
                        m.node_tree.links.new(src_s, h.inputs['Color'])
                        m.node_tree.links.new(h.outputs[0], p.inputs['Base Color'])
            out.setdefault(lib, []).append(ob)
    return out


def scatter(name, ob, places):
    """Plants one object at every (x, y, z, size, turn): one small square of a mesh for each."""
    if not places:
        return
    p = np.array(places, float)
    dx, dy, dz = ob.dimensions
    if dz * p[:, 3].max() > 2.5:
        clear = [not in_sight(x, y, max(dx, dy) * 0.46 * k, dz * k, NOW) if min(abs(NOW[0][:, 0] - x) + abs(NOW[0][:, 1] - y)) < 120 else True for x, y, _, k, _ in p]
        if not all(clear):
            say(name, clear.count(False), 'out of the way')
        p = p[np.array(clear)]
        if not len(p):
            return
    c, s = np.cos(p[:, 4]), np.sin(p[:, 4])
    h = p[:, 3] * 0.5
    co = np.zeros((len(p), 4, 3), np.float32)
    for k, (a, b) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        co[:, k, 0] = p[:, 0] + (c * a - s * b) * h
        co[:, k, 1] = p[:, 1] + (s * a + c * b) * h
        co[:, k, 2] = p[:, 2]
    host = mesh(f'plant.{name}', co.reshape(-1, 3), np.full(len(p), 4, np.int32))
    host.instance_type = 'FACES'
    host.use_instance_faces_scale = True
    host.show_instancer_for_render = False
    # A linked copy of the object hangs from the host, and stands on each of its faces.
    kid = bpy.data.objects.new(f'{name}.kid', ob.data)
    SC.collection.objects.link(kid)
    kid.parent = host


def plants(M):
    c = store()
    made = {
        'mango': [(finish(f'mango{i}', b, [l], M, c), s) for i, (s, (b, l)) in enumerate((s, crown('mango', 'mango', M, s, t, 20 + s, 15, 3400, (0.2, 0.034), 0.78)) for s, t in ((8, 1.9), (10, 2.2), (7, 1.7)))],
        'neem': [(finish(f'neem{i}', b, [l], M, c), s) for i, (s, (b, l)) in enumerate((s, crown('neem', 'neem', M, s, t, 50 + s, 19, 3800, (0.15, 0.027), 0.95, 0.5, 0.12)) for s, t in ((7, 2.6), (9, 3.2)))],
        'cassia': [(finish(f'cassia{i}', b, [l], M, c), s) for i, (s, (b, l)) in enumerate((s, crown('cassia', 'cassia', M, s, t, 80 + s, 12, 2400, (0.16, 0.036), 0.85, 0.3, 0.2)) for s, t in ((5, 1.8), (6, 2.6)))],
        'oil': [(palm(f'oil{i}', M, c, 100 + i, h, 0.0, True), 8) for i, h in enumerate((4.5, 7.0))],
        'coco': [(palm(f'coco{i}', M, c, 120 + i, h, l), 8) for i, (h, l) in enumerate(((8.5, 0.12), (11, 0.2), (6.5, 0.05)))],
        'banana': [(banana(f'banana{i}', M, c, 140 + i), 4) for i in range(3)],
    }
    lib = scans(M, c)
    rough = [clump(f'clump{i}', M, c, 200 + i, 80 + 20 * i, 0.7 + 0.18 * i, 0.45 + 0.1 * i) for i in range(4)]
    say('trees grown')
    places = {}
    put = lambda ob, *v: places.setdefault(ob.name, (ob, []))[1].append(v)
    n = 0
    for x, z, size in WORLD['trees']:
        y = -z
        if math.hypot(x - LODGE(1, 12, 0)[0], y - LODGE(1, 12, 0)[1]) < 25 or abs(x) > 3600 or abs(y) > 3600:
            continue
        if any(math.hypot(x - a, y - b) < r * 0.75 + size * 0.22 for a, b, (r, _) in homes.around(x, y, 16)):
            continue
        near = way_gap(x, y, 160)
        if near < 150 and (near < 3.9 + size * 0.36 or in_sight(x, y, size * 0.62, size * 1.15)):
            continue
        q = (R.random() * 0.55 + 0.45 * (0.5 + 0.5 * math.sin(x * 0.021 + 2) * math.cos(y * 0.027))) % 1
        kind = 'mango' if q < 0.3 else 'neem' if q < 0.52 else 'cassia' if q < 0.68 else 'oil' if q < 0.79 else 'coco' if q < 0.89 else 'banana'
        if near < 130 and kind in ('mango', 'neem', 'cassia') and R.random() < 0.62:
            # Close to the road, where a guest looks hardest, most of them are scanned from life.
            j = R.random()
            name, k = ('jacaranda_tree', size / 24 * 1.12) if j < 0.6 else ('tree_small_02', size / 4.2) if j < 0.78 else (R.choice(('island_tree_01', 'island_tree_02')), size / 4.8)
            put(lib[name][0], x, y, -0.05, k * R.uniform(0.9, 1.15), R.random() * 6.283)
            n += 1
            continue
        ob, across = R.choice(made[kind])
        k = (0.75 + 0.5 * R.random()) if kind in ('oil', 'coco', 'banana') else size / across
        put(ob, x, y, 0.0, k, R.random() * 6.283)
        n += 1
    # The green beyond the map's edge, and the bush between the houses.
    for _ in range(16000):
        x, y = R.uniform(-6500, 5000), R.uniform(-5500, 5500)
        if -3900 < x < 2500 and -2300 < y < 3300:
            continue
        ob, across = R.choice(made['mango'] + made['neem'] + made['oil'])
        put(ob, x, y, 0.0, R.uniform(0.7, 1.4), R.random() * 6.283)
    # Round the lodge: a palm beyond the wall on the right, as in the photograph, and shade behind.
    for kind, i, u, v, k in (('oil', 0, 18.5, 9, 1.0), ('oil', 1, 20.5, 16, 0.95), ('mango', 0, -8, 31, 1.0), ('neem', 1, 5, 33, 1.0), ('coco', 0, 15.5, 30, 1.0), ('mango', 2, -18, 12, 0.9), ('banana', 0, -14.5, 18, 1.0), ('banana', 1, 16, 21, 1.0)):
        x, y, _ = LODGE(u, v, 0)
        put(made[kind][i][0], x, y, 0.0, k, u)
    # Undergrowth and grass where the camera comes low.
    patch = lambda x, y: math.sin(x * 0.043 + 1.3) * math.sin(y * 0.051 + 0.4) + 0.55 * math.sin(x * 0.117 + y * 0.093)
    small = [(o, 1.1) for o in lib.get('shrub_02', [])] + []
    trees = [(o, 1.0) for k in ('island_tree_01', 'island_tree_02') for o in lib.get(k, [])]
    tufts = lib.get('grass_medium_02', [])
    say('grass', [tuple(round(v, 2) for v in o.dimensions) for o in tufts])
    for x0, y0 in FINE_WAY:
        low = min(math.hypot(x0 - a, y0 - b) for a, b in JUNCTIONS) < 170 or math.hypot(x0, y0) < 120
        for _ in range(64 if low else 34):
            a, r = R.random() * 6.283, 5 + 62 * R.random() ** 0.8
            x, y = x0 + math.cos(a) * r, y0 + math.sin(a) * r
            if road_gap(x, y) < 0.9 or way_gap(x, y, 30) < 5.2 or math.hypot(x - LODGE(1, 12, 0)[0], y - LODGE(1, 12, 0)[1]) < 21 or any(math.hypot(x - p, y - q) < rr * 0.85 for p, q, (rr, _) in homes.around(x, y, 12)):
                continue
            q = R.random()
            if q < 0.2:
                o, k = R.choice(small)
                put(o, x, y, 0.0, k * R.uniform(0.6, 1.5), R.random() * 6.283)
            elif q < 0.22 and trees and not in_sight(x, y, 3, 5):
                o, k = R.choice(trees)
                put(o, x, y, 0.0, k * R.uniform(0.8, 1.4), R.random() * 6.283)
            elif q < 0.85 and patch(x, y) > -0.15:
                for _ in range(4):
                    a, b = x + R.gauss(0, 1.3), y + R.gauss(0, 1.3)
                    if road_gap(a, b) < 1.1 or way_gap(a, b, 30) < 5.6:
                        continue
                    put(R.choice(rough), a, b, 0.0, R.uniform(0.6, 1.35), R.random() * 6.283)
            elif tufts and low:
                for _ in range(5):
                    put(R.choice(tufts), x + R.gauss(0, 0.9), y + R.gauss(0, 0.9), 0.0, R.uniform(0.8, 1.9), R.random() * 6.283)
    # Grass to the edge of the earth verge: short and thick, with dry stalks in it, all along the way.
    straw = [clump(f'straw{i}', M, c, 300 + i, 60, 0.55 + 0.12 * i, 0.4, 'straw') for i in range(2)]
    short = [clump(f'short{i}', M, c, 320 + i, 130, 0.26 + 0.07 * i, 0.75) for i in range(4)]
    first = PATH[min(len(PATH) - 1, int(TURNS[0] - 215))]
    for x0, y0 in FINE_WAY[::1]:
        d0 = math.hypot(x0 - first[0], y0 - first[1])
        if min(way_gap(x0, y0), 1) > 1:
            continue
        for _ in range(1500 if d0 < 45 else 300):
            a, r = R.random() * 6.283, 6 + (30 if d0 < 60 else 34) * R.random() ** 0.9
            x, y = x0 + math.cos(a) * r, y0 + math.sin(a) * r
            gap, off = road_gap(x, y), way_gap(x, y, 40)
            # Thinner where people walk, and only the odd tuft out on the bare verge.
            if gap < 1.2 or off < 6.4 or R.random() > (0.12 if gap < 2.7 or off < 7.4 else 1.0 if patch(x * 1.7, y * 1.7) > -0.5 else 0.45):
                continue
            if math.hypot(x - LODGE(1, 12, 0)[0], y - LODGE(1, 12, 0)[1]) < 21 or any(math.hypot(x - p, y - q) < rr * 0.9 for p, q, (rr, _) in homes.around(x, y, 12)):
                continue
            j = R.random()
            o = R.choice(short) if j < 0.8 else R.choice(tufts) if j < 0.93 and tufts else R.choice(straw)
            put(o, x, y, 0.0, R.uniform(0.75, 1.5), R.random() * 6.283)
    for name, (ob, list_) in places.items():
        scatter(name, ob, list_)
    say(n, 'trees,', sum(len(v[1]) for v in places.values()), 'plants in all')


# ---------- Along the road ----------

def roadside(M):
    buf = Buf()
    G = lambda x, y, z: (x, y, z)
    lamps = []
    # Poles and wires down one side of the two main roads, and into the lodge's street.
    legs = [(fine(CENTRE[: np.hypot(*(CENTRE - JUNCTIONS[0]).T).argmin() + 1], 1.0), 8.6), (fine(CENTRE[np.hypot(*(CENTRE - JUNCTIONS[0]).T).argmin(): np.hypot(*(CENTRE - JUNCTIONS[1]).T).argmin() + 1], 1.0), 7.2), (fine(CENTRE[np.hypot(*(CENTRE - JUNCTIONS[1]).T).argmin():], 1.0), -5.0)]
    for p, off in legs:
        d = np.gradient(p, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        side = np.column_stack((-d[:, 1], d[:, 0]))
        tops = []
        for i in range(14, len(p) - 6, 38):
            x, y = p[i] + side[i] * off
            if road_gap(x, y) < 0.8 or math.hypot(x - 2, y - 2) < 13:
                continue
            if in_sight(x, y, 1.3, 8.0):
                tops.append(None) if False else None
            h = 8.2
            rod(buf, 'wood', (x, y, 0), (x, y, h), 0.12, 9)
            a, b = np.array([x, y]) - side[i] * 0.9, np.array([x, y]) + side[i] * 0.9
            rod(buf, 'wood', (*a, h - 0.35), (*b, h - 0.35), 0.055, 6)
            ends = []
            for t in (-0.8, 0, 0.8):
                q = np.array([x, y]) + side[i] * t
                lathe(buf, 'flat', lambda u, v, z: (u, v, z), q[0], q[1], [(0.05, h - 0.3), (0.06, h - 0.22), (0.03, h - 0.14), (0.001, h - 0.1)], 8, (0.3, 0.16, 0.1, 1))
                ends.append((*q, h - 0.12))
            if min(math.hypot(x - a, y - b) for a, b in JUNCTIONS) < 75 or R.random() < 0.3:
                arm = np.array([x, y]) - side[i] * math.copysign(1.9, off)
                rod(buf, 'l_steel', (x, y, h - 1.1), (*arm, h - 0.75), 0.03, 6)
                box(buf, 'flat', lambda u, v, z, A=arm: (A[0] + u, A[1] + v, z), -0.12, 0.12, -0.3, 0.3, h - 0.8, h - 0.68, (0.5, 0.5, 0.5, 1))
                lamps.append((arm[0], arm[1], h - 0.86))
            if tops:
                for s, e in zip(tops[-1], ends):
                    q = [np.array(s) + (np.array(e) - s) * t - np.array([0, 0, 0.9 * 4 * t * (1 - t)]) for t in np.linspace(0, 1, 9)]
                    for a, b in zip(q, q[1:]):
                        rod(buf, 'wire', a, b, 0.016, 3)
            tops.append(ends)
    # Small shops and parasols beside the main road, with no names on them.
    bright = [(0.03, 0.12, 0.36), (0.42, 0.03, 0.025), (0.55, 0.36, 0.03), (0.03, 0.2, 0.09), (0.5, 0.5, 0.47), (0.36, 0.12, 0.03)]
    n = 0
    for p, off in legs[:2]:
        for i in range(0, len(p) - 4, 9):
            far = min(math.hypot(p[i][0] - a, p[i][1] - b) for a, b in JUNCTIONS[:1])
            if R.random() > (0.62 if far < 190 else 0.16):
                continue
            d = p[min(i + 2, len(p) - 1)] - p[max(0, i - 2)]
            ang = math.atan2(d[1], d[0])
            sgn = R.choice((-1, 1))
            o = sgn * (abs(off) + R.uniform(2.2, 4.0))
            x, y = p[i] + np.array([-math.sin(ang), math.cos(ang)]) * o
            if road_gap(x, y) < 2.4 or any(math.hypot(x - a, y - b) < r + 1.6 for a, b, (r, _) in homes.around(x, y, 14)) or in_sight(x, y, 1.8, 3.0):
                continue
            homes.put(x, y, (2.0, (x, y)))
            F = (lambda X, Y, A: lambda u, v, z: (X + math.cos(A) * u - math.sin(A) * v, Y + math.sin(A) * u + math.cos(A) * v, z))(x, y, ang + (0 if sgn > 0 else math.pi))
            c = (*R.choice(bright), 1)
            if R.random() < 0.68:
                w, dd = R.choice(((1.2, 1.1), (1.5, 1.2), (3.0, 1.22)))
                dull = tuple(x * 0.72 + 0.02 for x in c[:3])
                box(buf, 'roof', F, -w, w, -dd, dd, 0.2, 2.3, (*dull, R.uniform(0.3, 0.62)))
                for u in (-w, w):
                    for v in (-dd, dd):
                        box(buf, 'concrete', F, u - 0.14, u + 0.14, v - 0.14, v + 0.14, 0, 0.22)
                        box(buf, 'flat', F, u - 0.04, u + 0.04, v - 0.04, v + 0.04, 0.2, 2.32, (*(x * 0.5 for x in dull), 1))
                # Its hatch stands open over a counter, with goods on the shelves behind.
                hw = w * 0.72
                box(buf, 'flat', F, -hw, hw, -dd - 0.015, -dd, 1.0, 1.95, (0.012, 0.011, 0.01, 1))
                box(buf, 'wood', F, -hw - 0.05, hw + 0.05, -dd - 0.34, -dd, 0.96, 1.0)
                for j in range(int(hw * 9)):
                    u, k = -hw + 0.08 + j * 0.215, R.random()
                    for zz in (1.0, 1.36, 1.66):
                        if R.random() < 0.8:
                            t = R.choice(((0.5, 0.06, 0.03), (0.55, 0.4, 0.05), (0.05, 0.16, 0.4), (0.6, 0.58, 0.52), (0.08, 0.28, 0.1), (0.5, 0.24, 0.04)))
                            box(buf, 'flat', F, u, u + R.uniform(0.1, 0.18), -dd - 0.06, -dd - 0.02, zz, zz + R.uniform(0.12, 0.27), (*t, 1))
                box(buf, 'wood', F, w + 0.5, w + 1.5, -dd - 0.7, -dd - 0.4, 0.36, 0.42)
                for u in (w + 0.6, w + 1.4):
                    box(buf, 'wood', F, u - 0.03, u + 0.03, -dd - 0.66, -dd - 0.44, 0, 0.36)
                buf.quad('roof', F(-w - 0.25, -dd - 1.1, 2.2), F(w + 0.25, -dd - 1.1, 2.2), F(w + 0.25, dd + 0.2, 2.55), F(-w - 0.25, dd + 0.2, 2.55), (0.4, 0.39, 0.38, 0.5))
                for u in (-w, w):
                    rod(buf, 'wood', F(u, -dd - 0.95, 0), F(u, -dd - 0.95, 2.22), 0.035, 5)
            else:
                k = 8
                for j in range(k):
                    a0, a1 = 2 * math.pi * j / k, 2 * math.pi * (j + 1) / k
                    e = (*(bright[4] if j % 2 else c[:3]), 1) if len(c) == 4 else c
                    buf.add('flat', [F(1.35 * math.cos(a0), 1.35 * math.sin(a0), 2.05), F(1.35 * math.cos(a1), 1.35 * math.sin(a1), 2.05), F(0, 0, 2.55)], None, (*e[:3], 1))
                rod(buf, 'wood', F(0, 0, 0), F(0, 0, 2.5), 0.025, 5)
                box(buf, 'wood', F, -0.8, 0.8, -0.4, 0.4, 0.62, 0.7)
                for j in range(3):
                    box(buf, 'flat', F, -0.7 + j * 0.5, -0.35 + j * 0.5, -0.3, 0.3, 0.7, 0.85, (*R.choice(((0.5, 0.2, 0.02), (0.35, 0.03, 0.02), (0.15, 0.25, 0.03))), 1))
            n += 1
    buf.build('roadside', M)
    say(n, 'stalls,', len(lamps), 'street lamps')
    return lamps


# ---------- Vehicles and the lodge ----------

def load_parts():
    info = json.load(open(os.path.join(HERE, 'parts.json')))
    data = np.fromfile(os.path.join(HERE, 'parts.bin'), np.float32)
    out = {}
    for p in info['list']:
        a = data[p['offset']: p['offset'] + p['corners'] * 6].reshape(-1, 6)
        out.setdefault(p['owner'], []).append((p['material'], a[:, :3], a[:, 3:]))
    return info['hubs'], out


def solid(name, parts, M, rename=None, flip=True):
    """Triangles from three.js (x right, y up, z near) as a Blender mesh, keeping their own normals."""
    co, no, counts, idx, mats = [], [], [], [], []
    for mat, p, n in parts:
        m = M[(rename or {}).get(mat, mat)]
        if m not in mats:
            mats.append(m)
        co.append(p)
        no.append(n)
        idx.append(np.full(len(p) // 3, mats.index(m), np.int32))
    co, no = np.concatenate(co), np.concatenate(no)
    turn = lambda a: np.column_stack((a[:, 0], -a[:, 2], a[:, 1])).astype(np.float32)
    ob = mesh(name, turn(co), np.full(len(co) // 3, 3, np.int32), np.zeros((len(co), 2), np.float32), np.ones((len(co), 4), np.float32), mats, smooth=True)
    ob.data.polygons.foreach_set('material_index', np.concatenate(idx))
    ob.data.use_auto_smooth = True
    ob.data.normals_split_custom_set(turn(no).tolist())
    return ob


def cars(M, hubs, parts):
    body = solid('car', parts['car'], M)
    body.scale = (CAR,) * 3
    wheels = []
    for i, h in enumerate(hubs):
        w = solid(f'wheel{i}', parts[f'wheel{i}'], M)
        steer = bpy.data.objects.new(f'hub{i}', None)
        SC.collection.objects.link(steer)
        steer.parent = body
        steer.location = (h[12], -h[14], h[13])
        steer.scale = [float(np.linalg.norm(h[:3]))] * 3
        flip = bpy.data.objects.new(f'side{i}', None)
        SC.collection.objects.link(flip)
        flip.parent = steer
        flip.rotation_euler = (0, 0, math.pi if h[0] < 0 else 0)
        w.parent = flip
        wheels.append((steer, w, h[0] < 0, h[12] > 0))
    # Others, standing at the roadside and in the yards.
    n = 0
    others = {}
    for colour, _ in (('paint_white', 0), ('paint_silver', 0), ('paint_black', 0), ('paint_blue', 0), ('paint_red', 0), ('paint_yellow', 0)):
        other = [(m, p, q) for m, p, q in parts['car']]
        for i, h in enumerate(hubs):
            t = np.array(h).reshape(4, 4).T
            other += [(m, p @ t[:3, :3].T + t[:3, 3], q @ t[:3, :3].T) for m, p, q in parts[f'wheel{i}']]
        ob = solid(colour, other, M, {'paint': colour, 'lamps': 'alloy', 'tails': 'paint_red'})
        SC.collection.objects.unlink(ob)
        places = []
        for _ in range(900):
            x0, y0 = FINE_WAY[int(R.random() * len(FINE_WAY))]
            a, r = R.random() * 6.283, R.uniform(8, 120)
            x, y = x0 + math.cos(a) * r, y0 + math.sin(a) * r
            gap = road_gap(x, y)
            if not 1.2 < gap < 5 or way_gap(x, y, 30) < 8.5 or math.hypot(x, y) < 30 or len(places) > 13 or any(math.hypot(x - p, y - q) < rr + 1.9 for p, q, (rr, _) in homes.around(x, y, 14)) or in_sight(x, y, 2.5, 1.7):
                continue
            s = min(((math.hypot(x - p, y - q), v[1]) for p, q, v in road.around(x, y, 12)))[1]
            f = fine(STREETS[s][1], 4)
            i = int(np.hypot(f[:, 0] - x, f[:, 1] - y).argmin())
            dd = f[min(i + 1, len(f) - 1)] - f[max(i - 1, 0)]
            homes.put(x, y, (2.3, (x, y)))
            places.append((x, y, 0.06, 1.0, math.atan2(dd[1], dd[0]) + (math.pi if R.random() < 0.5 else 0)))
            n += 1
        scatter(colour, ob, places)
        others[colour] = ob
    say(n, 'parked cars')
    # A little traffic the other way. Each passes the guest's car at a set place on the road, well clear of the turnings.
    coming = []
    for colour, meets, k in (('paint_white', TURNS[0] - 95, 0.98), ('paint_silver', TURNS[0] + 330, 0.92), ('paint_blue', TURNS[0] + 620, 1.0), ('paint_white', TURNS[0] + 905, 0.94)):
        ob = bpy.data.objects.new('coming', others[colour].data)
        ob.scale = (k, k, k * 0.94)
        SC.collection.objects.link(ob)
        coming.append((ob, meets))
    return body, wheels, coming


def the_lodge(M, parts):
    # The street runs past it; the gate stands back from its edge.
    e = np.array(WORLD['lodge']['east']) * (1, -1)
    n = np.array([-e[1], e[0]])
    o = np.array(WORLD['lodge']['at']) * (1, -1)
    frame = lambda u, v, z: (o[0] + e[0] * u + n[0] * v, o[1] + e[1] * u + n[1] * v, z + 0.06)
    buf = Buf()
    gold = [p for p in parts['gate'] if p[0] == 'gold']
    co = gold[0][1]
    # The scrollwork alone: the gold between the gate's middle rails.
    tri = co.reshape(-1, 3, 3)
    keep = (tri[:, :, 1].max(1) < 1.75)
    scroll = tri[keep]
    mid = (scroll.reshape(-1, 3).max(0) + scroll.reshape(-1, 3).min(0)) / 2
    tall = np.ptp(scroll.reshape(-1, 3)[:, 1])
    # It is taken with its leaf swung open: turn it flat again.
    flat = scroll - mid
    ang = math.atan2(*np.linalg.svd(flat.reshape(-1, 3)[:, [0, 2]][::7], full_matrices=False)[2][0][::-1])
    rot = np.stack((flat[..., 0] * math.cos(ang) + flat[..., 2] * math.sin(ang), flat[..., 1], -flat[..., 0] * math.sin(ang) + flat[..., 2] * math.cos(ang)), -1)
    extra = []

    ornament = None
    lamps = lodge.build(buf, frame, ornament)
    buf.build('lodge', M)
    # The big gate's two leaves, each hung on its own hinge so that they can swing into the yard.
    doors = []
    for side in (-1, 1):
        u = lodge.DRIVE[0] if side < 0 else lodge.DRIVE[1]
        hinge = bpy.data.objects.new('hinge', None)
        SC.collection.objects.link(hinge)
        hinge.location = frame(u, 0.02, 0)
        flat_frame = lambda a, b, z, U=u: (a - U, b, z)
        extra.clear()

        def ornament_at(a, b, z, size, F=flat_frame):
            k = size / tall
            extra.append(np.array([F(a + q[0], b - abs(q[2]) - 0.02, z + q[1]) for q in rot.reshape(-1, 3) * k], np.float32))
        ornament_at.side = side
        leaf = Buf()
        lodge.leaves(leaf, flat_frame, ornament_at)
        obs = leaf.build(f'leaf{side}', M)
        ex = np.concatenate(extra)
        obs.append(mesh(f'leaf{side}.gold', ex, np.full(len(ex) // 3, 3, np.int32), None, None, M['l_gold']))
        for ob in obs:
            ob.parent = hinge
        doors.append((hinge, side, math.atan2(e[1], e[0])))
    # The walk-in gate, from its own model (scripts/gate).
    g = solid('gate', parts['gate'], M, {'post': 'l_dark', 'wall': 'l_wall', 'iron': 'l_iron', 'gold': 'l_gold', 'mesh': 'l_iron', 'slab': 'concrete', 'kerb': 'concrete', 'paver': 'l_paving', 'socket': 'l_iron', 'glass': 'egg'})
    g.location = frame(0, 0.0, 0.06)
    g.rotation_euler = (0, 0, math.atan2(e[1], e[0]))
    say('the lodge: gate at', [round(v, 1) for v in o], 'street turned', round(math.degrees(math.atan2(e[1], e[0])), 1))
    return [(k, *frame(u, v, z)) for k, u, v, z in lamps], frame, doors


# ---------- Light, camera, and the frames ----------

def light(name, kind, where, colour, size, **k):
    d = bpy.data.lights.new(name, kind)
    d.color = colour
    d.shadow_soft_size = size
    for a, v in k.items():
        setattr(d, a, v)
    ob = bpy.data.objects.new(name, d)
    ob.location = where
    SC.collection.objects.link(ob)
    return ob


def main():
    M = materials()
    say('materials')
    ground(M)
    roads(M)
    say('roads')
    houses(M)
    hubs, parts = load_parts()
    lamps, frame, doors = the_lodge(M, parts)
    street = roadside(M)
    car, wheels, coming = cars(M, hubs, parts)
    plants(M)

    amber, white = (1.0, 0.5, 0.15), (1.0, 0.8, 0.56)
    lights = []
    for k, x, y, z in lamps:
        if k == 'egg':
            lights.append((light('egg', 'POINT', (x, y - 0.3, z + 0.35), amber, 0.18), 190))
        elif k == 'globe':
            lights.append((light('globe', 'POINT', (x, y - 0.35, z), white, 0.2), 120))
        else:
            lights.append((light('porch', 'POINT', (x, y, z), (1.0, 0.62, 0.28), 0.4), 130))
    for dx, v in ((-6, 4), (3, 4), (9, 4)):
        lights.append((light('yard', 'POINT', frame(dx, v, 1.1), (1.0, 0.6, 0.26), 0.3), 60))
    for x, y, z in street:
        if min(math.hypot(x - a, y - b) for a, b in JUNCTIONS[1:]) < 130:
            s = light('street', 'SPOT', (x, y, z), (1.0, 0.74, 0.45), 0.15, spot_size=2.5, spot_blend=0.8)
            lights.append((s, 900))
    beams = []
    for s in (-1, 1):
        b = light('beam', 'SPOT', (2.6, s * 0.69, 1.0), (1.0, 0.9, 0.72), 0.06, spot_size=0.95, spot_blend=1.0)
        b.parent = car
        b.rotation_euler = (math.radians(84), 0, math.radians(-90))
        beams.append(b)
    tail = light('tail', 'POINT', (-2.85, 0, 1.0), (1.0, 0.03, 0.02), 0.2)
    tail.parent = car

    w = bpy.data.worlds.new('sky')
    SC.world = w
    w.use_nodes = True
    t = w.node_tree
    bg = next(n for n in t.nodes if n.type == 'BACKGROUND')
    sky = t.nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'NISHITA'
    sky.sun_size = math.radians(1.1)
    sky.altitude = 300
    sky.air_density, sky.dust_density, sky.ozone_density = 1.15, 1.5, 1.6
    add = t.nodes.new('ShaderNodeMixRGB')
    add.blend_type = 'ADD'
    add.inputs[0].default_value = 1
    t.links.new(sky.outputs[0], add.inputs[1])
    t.links.new(add.outputs[0], bg.inputs[0])

    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    SC.collection.objects.link(cam)
    SC.camera = cam
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.clip_start, cam.data.clip_end = 0.5, 30000

    r = SC.render
    r.engine = 'CYCLES'
    r.resolution_x, r.resolution_y, r.resolution_percentage = TRACK['sets'][SET]['width'], TRACK['sets'][SET]['height'], SCALE
    r.use_persistent_data = True
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGB'
    cy = SC.cycles
    cy.samples = SAMPLES
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.02
    cy.use_denoising = True
    cy.denoiser = 'OPENIMAGEDENOISE'
    cy.max_bounces, cy.diffuse_bounces, cy.glossy_bounces, cy.transmission_bounces, cy.transparent_max_bounces = 6, 3, 2, 3, 48
    cy.sample_clamp_indirect = 4
    cy.use_light_tree = True
    cy.caustics_reflective = cy.caustics_refractive = False
    if GPU:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA'):
            try:
                prefs.compute_device_type = kind
                prefs.get_devices()
                if any(d.type == kind for d in prefs.devices):
                    break
            except TypeError:
                continue
        for d in prefs.devices:
            d.use = d.type != 'CPU'
        cy.device = 'GPU'
        say('devices', [(d.name, d.use) for d in prefs.devices])
    SC.view_settings.view_transform = 'Filmic'
    SC.view_settings.look = 'Medium High Contrast'

    # Haze with distance, laid over the picture by depth.
    vl = SC.view_layers[0]
    vl.use_pass_z = True
    SC.use_nodes = True
    ct = SC.node_tree
    for n in list(ct.nodes):
        ct.nodes.remove(n)
    rl = ct.nodes.new('CompositorNodeRLayers')
    out = ct.nodes.new('CompositorNodeComposite')
    far = ct.nodes.new('CompositorNodeMapRange')
    far.use_clamp = True
    far.inputs[1].default_value, far.inputs[2].default_value, far.inputs[3].default_value = 35, 520, 0
    haze = ct.nodes.new('CompositorNodeMixRGB')
    ct.links.new(rl.outputs['Depth'], far.inputs[0])
    ct.links.new(far.outputs[0], haze.inputs[0])
    ct.links.new(rl.outputs['Image'], haze.inputs[1])
    glare = ct.nodes.new('CompositorNodeGlare')
    glare.glare_type = 'FOG_GLOW'
    glare.quality = 'HIGH'
    glare.size = 7
    glare.mix = -0.55
    ct.links.new(haze.outputs[0], glare.inputs[0])
    ct.links.new(glare.outputs[0], out.inputs[0])

    ribbon = {'ob': None}

    def draw_ribbon(f):
        """The line as far as it has been drawn: wider from high up, broader and brighter through each turning."""
        if ribbon['ob']:
            me = ribbon['ob'].data
            bpy.data.objects.remove(ribbon['ob'])
            bpy.data.meshes.remove(me)
            ribbon['ob'] = None
        s0 = max(0.0, f['car']['travelled'] + 3.9 if f['range'] < 700 else 0.0)
        s1 = f['drawn']
        if s1 - s0 < 1:
            return
        high = min(1.0, max(0.0, (f['range'] - 420) / 2200))
        half = 0.5 + 12.0 * high + 0.75 * min(1, max(0, (f['range'] - 95) / 330))
        s = np.arange(s0, s1, 1.0)
        q = np.column_stack([np.interp(s, np.arange(len(PATH)), PATH[:, i]) for i in (0, 1)])
        d = np.gradient(q, axis=0)
        d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6)
        n = np.column_stack((-d[:, 1], d[:, 0]))
        # The arrows keep step with the car down the long run, for the same reason as the marks on the road.
        along = s - f.get('flow', 0.0)
        bend = sum(np.exp(-((s - t) / 15.0) ** 2) for t in TURNS)
        h = half * (1 + 0.75 * np.clip(bend, 0, 1) * (1 - high))
        fade = np.clip((s - s0) / (4 + f['range'] * 0.03), 0, 1) if f['range'] < 700 else np.ones(len(s))
        L, Rr = q + n * h[:, None], q - n * h[:, None]
        z = 0.14 + 2.2 * high
        i = np.arange(len(s) - 1)
        Z = np.full(len(i), z)
        c3 = lambda p, j: np.column_stack((p[j], Z))
        co = np.stack((c3(Rr, i), c3(Rr, i + 1), c3(L, i + 1), c3(L, i)), 1).reshape(-1, 3).astype(np.float32)
        uv = np.stack((np.column_stack((along[i], -np.ones(len(i)))), np.column_stack((along[i + 1], -np.ones(len(i)))), np.column_stack((along[i + 1], np.ones(len(i)))), np.column_stack((along[i], np.ones(len(i))))), 1).reshape(-1, 2).astype(np.float32)
        a = np.stack((fade[i], fade[i + 1], fade[i + 1], fade[i]), 1).reshape(-1)
        col = np.ones((len(co), 4), np.float32)
        col[:, 3] = a
        ribbon['ob'] = mesh('ribbon', co, np.full(len(i), 4, np.int32), uv, col, M['ribbon'])
        ribbon['ob'].visible_shadow = False
        ribbon['ob'].visible_diffuse = f['night'] > 0.05
        set_hour('span', 7.0 * max(1.0, half / 0.75))

    def mixed(keys, v):
        return float(np.interp(v, [k[0] for k in keys], [k[1] for k in keys]))

    def pose(f):
        g, night = f['gold'], f['night']
        # The sun comes round from the south-west and sets; the sky stays lit a while after it.
        day = g + night
        elev = mixed(((0, 44), (0.5, 24), (1, 7.5), (1.35, 0.8), (1.6, -2.2), (2, -5.5)), day)
        sky.sun_elevation = math.radians(elev)
        sky.sun_rotation = math.radians(mixed(((0, 208), (1, 246), (2, 250)), day))
        sky.sun_disc = elev > -0.5
        bg.inputs[1].default_value = 1.0
        ev = mixed(((0, -4.35), (0.5, -4.0), (1, -2.85), (1.35, -1.0), (1.6, 0.55), (2, 1.4)), day)
        SC.view_settings.exposure = ev
        gain = 2 ** -ev
        blue = 0.5 * kit_ease(night, 0.02, 0.6) * gain
        add.inputs[2].default_value = (blue * 0.3, blue * 0.47, blue, 1)
        on = max(0.0, min(1.0, (night - 0.12) / 0.55))
        set_hour('night', on * 1.0 * gain)
        set_hour('glow', on * 2.2 * gain)
        set_hour('ribbon', (0.95 + 0.35 * night) * gain)
        for ob, watts in lights:
            ob.data.energy = watts * on * gain * 0.62
        on *= f['lamps']
        set_hour('lamps', on * gain)
        set_hour('tails', (on + 1.6 * f['brake']) * gain)
        for b in beams:
            b.data.energy = 2600 * on * gain * 0.62
        tail.data.energy = (7 * on + 9 * f['brake'] * night) * gain
        day_haze, dusk, dark = np.array((0.62, 0.64, 0.66)), np.array((0.78, 0.5, 0.33)), np.array((0.035, 0.045, 0.085))
        tint = day_haze * (1 - g) + dusk * g
        tint = tint * (1 - night) + dark * night
        haze.inputs[2].default_value = (*(tint * gain), 1)
        far.inputs[4].default_value = 0.2 + 0.1 * g * (1 - night) - 0.06 * night

        e = f['eye']
        cam.data.angle_y = math.radians(f['fov'])
        W, H = r.resolution_x, r.resolution_y
        big = max(W, H)
        # Blender counts shift in units of the fitted side.
        cam.data.shift_x = (0.5 - f['focus'][0]) * W / H
        cam.data.shift_y = (f['focus'][1] - 0.5)
        cam.data.clip_start = max(0.5, f['range'] * 0.02)
        # A long lens close to its subject: the car is sharp and the trees behind it soften. From further off all is sharp.
        cam.data.dof.use_dof = f['range'] < 36
        cam.data.dof.focus_distance = math.dist((e[0], e[1], e[2]), (f['car']['x'], 1.0, f['car']['z']))
        cam.data.dof.aperture_fstop = 1.2 + max(0.0, f['range'] - 15) * 0.5

        draw_ribbon(f)

    def move(i):
        """Everything that moves, set down as a key on picture i: what lies between two keys is the blur."""
        f = FRAMES[max(0, min(len(FRAMES) - 1, i - 1))]
        e, t3 = f['eye'], f['target']
        E, T = np.array([e[0], -e[2], e[1]]), np.array([t3[0], -t3[2], t3[1]])
        fw = (T - E) / np.linalg.norm(T - E)
        right = np.cross(fw, (0, 0, 1))
        right /= np.linalg.norm(right)
        up = np.cross(right, fw)
        cam.location = E
        q = Matrix(np.column_stack((right, up, -fw)).tolist()).to_quaternion()
        if cam.rotation_quaternion.dot(q) < 0:
            q.negate()
        cam.rotation_quaternion = q
        cam.keyframe_insert('location', frame=i)
        cam.keyframe_insert('rotation_quaternion', frame=i)
        c = f['car']
        car.location = (c['x'], -c['z'], 0.1)
        car.rotation_euler = (0, 0, -c['heading'])
        car.keyframe_insert('location', frame=i)
        car.keyframe_insert('rotation_euler', frame=i)
        for steer, wheel, flipped, front in wheels:
            if front:
                steer.rotation_euler = (0, 0, -c['steer'])
                steer.keyframe_insert('rotation_euler', frame=i)
            roll = c['travelled'] / 0.415 / CAR
            wheel.rotation_euler = (0, roll if flipped is False else -roll, 0)
            wheel.keyframe_insert('rotation_euler', frame=i)
        for hinge, side, turn in doors:
            hinge.rotation_euler = (0, 0, turn + (1 if side < 0 else -1) * math.radians(84) * f['open'])
            hinge.keyframe_insert('rotation_euler', frame=i)
        for ob, meets in coming:
            at = meets + (meets - c['travelled']) * 0.85
            seen = abs(at - c['travelled']) < 330
            k = max(1.0, min(len(PATH) - 3.0, at))
            x, y = (np.interp(k, np.arange(len(PATH)), PATH[:, j]) for j in (0, 1))
            x1, y1 = (np.interp(k + 2, np.arange(len(PATH)), PATH[:, j]) for j in (0, 1))
            turn = math.atan2(y1 - y, x1 - x)
            # The guest keeps to the middle of the right-hand lane (shot.ts): theirs is as far to the other side.
            off = 4.5 if at < TURNS[0] else 3.7
            ob.location = (x - math.sin(turn) * off, y + math.cos(turn) * off, 0.1 if seen else -50)
            ob.rotation_euler = (0, 0, turn + math.pi)
            ob.keyframe_insert('location', frame=i)
            ob.keyframe_insert('rotation_euler', frame=i)

    want = []
    for part in WHICH.split(','):
        a, _, b = part.partition('-')
        want += list(range(int(a), int(b or a) + 1))
    os.makedirs(OUT, exist_ok=True)
    from mathutils import Matrix
    cam.rotation_mode = 'QUATERNION'
    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
    for i in sorted({k for i in want for k in (i - 1, i, i + 1)}):
        move(i)
    r.use_motion_blur = True
    r.motion_blur_shutter = 0.07
    cy.motion_blur_position = 'CENTER'
    say('ready')
    for i in want:
        path = os.path.join(OUT, f'{i:04d}.png')
        if os.path.exists(path) and len(want) > 12:
            continue
        SC.frame_set(i)
        pose(FRAMES[i - 1])
        r.filepath = path
        bpy.ops.render.render(write_still=True)
        say('frame', i)


main()
