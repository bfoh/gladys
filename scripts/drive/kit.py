"""Small tools for scripts/drive/world.py: a face buffer that becomes a mesh, and node materials. Blender 3.6."""
import math
import os

import bpy
import numpy as np


class Buf:
    """Loose faces, each with its own colour and texture position. One material per buffer name."""

    def __init__(self):
        self.parts = {}

    def add(self, mat, pts, uv=None, col=(1, 1, 1, 1)):
        p = self.parts.setdefault(mat, ([], [], [], []))
        n = len(pts)
        p[0].extend(pts)
        p[1].append(n)
        if uv is None:
            uv = [(0, 0)] * n
        p[2].extend(uv)
        p[3].extend([col] * n)

    def quad(self, mat, a, b, c, d, col=(1, 1, 1, 1), uv0=(0, 0)):
        """A flat four-sided face with its texture laid in metres: across a→b, up a→d."""
        w = math.dist(a, b)
        h = math.dist(a, d)
        u, v = uv0
        self.add(mat, (a, b, c, d), ((u, v), (u + w, v), (u + w, v + h), (u, v + h)), col)

    def build(self, name, materials, collection=None, smooth=()):
        out = []
        for mat, (co, counts, uv, col) in self.parts.items():
            out.append(mesh(f'{name}.{mat}', np.array(co, np.float32), np.array(counts, np.int32), np.array(uv, np.float32), np.array(col, np.float32), materials[mat], collection, mat in smooth))
        return out


def mesh(name, co, counts, uv=None, col=None, material=None, collection=None, smooth=False, index=None):
    me = bpy.data.meshes.new(name)
    loops = int(counts.sum())
    me.vertices.add(len(co))
    me.vertices.foreach_set('co', co.ravel())
    me.loops.add(loops)
    me.loops.foreach_set('vertex_index', np.arange(loops, dtype=np.int32) if index is None else index)
    me.polygons.add(len(counts))
    starts = np.zeros(len(counts), np.int32)
    starts[1:] = np.cumsum(counts)[:-1]
    me.polygons.foreach_set('loop_start', starts)
    me.polygons.foreach_set('loop_total', counts)
    if smooth:
        me.polygons.foreach_set('use_smooth', np.ones(len(counts), bool))
    if uv is not None:
        me.uv_layers.new(name='uv').data.foreach_set('uv', uv.ravel())
    if col is not None:
        me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', col.ravel())
    if material:
        for m in material if isinstance(material, (list, tuple)) else [material]:
            me.materials.append(m)
    me.update(calc_edges=True)
    ob = bpy.data.objects.new(name, me)
    (collection or bpy.context.scene.collection).objects.link(ob)
    return ob


def box(buf, mat, frame, u0, u1, v0, v1, z0, z1, col=(1, 1, 1, 1), skip=''):
    """A box in a frame (u, v) → ground; `skip` leaves out faces: l r f b t d."""
    p = lambda u, v, z: frame(u, v, z)
    if 'f' not in skip:
        buf.quad(mat, p(u0, v0, z0), p(u1, v0, z0), p(u1, v0, z1), p(u0, v0, z1), col, (u0, z0))
    if 'b' not in skip:
        buf.quad(mat, p(u1, v1, z0), p(u0, v1, z0), p(u0, v1, z1), p(u1, v1, z1), col, (-u1, z0))
    if 'l' not in skip:
        buf.quad(mat, p(u0, v1, z0), p(u0, v0, z0), p(u0, v0, z1), p(u0, v1, z1), col, (-v1, z0))
    if 'r' not in skip:
        buf.quad(mat, p(u1, v0, z0), p(u1, v1, z0), p(u1, v1, z1), p(u1, v0, z1), col, (v0, z0))
    if 't' not in skip:
        buf.quad(mat, p(u0, v0, z1), p(u1, v0, z1), p(u1, v1, z1), p(u0, v1, z1), col, (u0, v0))
    if 'd' not in skip:
        buf.quad(mat, p(u0, v1, z0), p(u1, v1, z0), p(u1, v0, z0), p(u0, v0, z0), col, (u0, v0))


def lathe(buf, mat, frame, u, v, profile, n=16, col=(1, 1, 1, 1)):
    """Turns (radius, height) pairs round an upright axis."""
    ring = [(math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)) for i in range(n + 1)]
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        for (c0, s0), (c1, s1) in zip(ring, ring[1:]):
            buf.quad(mat, frame(u + c0 * r0, v + s0 * r0, z0), frame(u + c1 * r0, v + s1 * r0, z0), frame(u + c1 * r1, v + s1 * r1, z1), frame(u + c0 * r1, v + s0 * r1, z1), col)


def rod(buf, mat, a, b, r, n=6, col=(1, 1, 1, 1)):
    """A round bar between two points."""
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    d /= np.linalg.norm(d) or 1
    s = np.cross(d, (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0))
    s /= np.linalg.norm(s)
    t = np.cross(d, s)
    ring = [s * math.cos(2 * math.pi * i / n) * r + t * math.sin(2 * math.pi * i / n) * r for i in range(n + 1)]
    for p, q in zip(ring, ring[1:]):
        buf.quad(mat, tuple(a + p), tuple(a + q), tuple(b + q), tuple(b + p), col)


# ---------- Materials ----------

TEX = ''
GROUPS = {}


def hour(name, value=0.0):
    """One number shared by every material that reads it: set it once a frame."""
    if name not in GROUPS:
        g = bpy.data.node_groups.new(f'hour.{name}', 'ShaderNodeTree')
        g.outputs.new('NodeSocketFloat', 'v')
        v = g.nodes.new('ShaderNodeValue')
        v.outputs[0].default_value = value
        o = g.nodes.new('NodeGroupOutput')
        g.links.new(v.outputs[0], o.inputs[0])
        GROUPS[name] = (g, v)
    return GROUPS[name][0]


def set_hour(name, value):
    GROUPS[name][1].outputs[0].default_value = value


class Nodes:
    """Writes a node material as if it were arithmetic."""

    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.p = next(n for n in self.t.nodes if n.type == 'BSDF_PRINCIPLED')
        self.out = next(n for n in self.t.nodes if n.type == 'OUTPUT_MATERIAL')

    def new(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def link(self, a, b):
        self.t.links.new(a, b)

    def put(self, socket, v):
        if isinstance(v, (int, float)):
            socket.default_value = (v, v, v, 1) if socket.type == 'RGBA' else (v, v, v) if socket.type == 'VECTOR' else v
        elif isinstance(v, (tuple, list)):
            socket.default_value = (*v, 1) if socket.type == 'RGBA' and len(v) == 3 else v
        else:
            self.link(v, socket)

    def math(self, op, a, b=0.0, c=0.0, clamp=False):
        n = self.new('ShaderNodeMath', operation=op, use_clamp=clamp)
        for s, v in zip(n.inputs, (a, b, c)):
            self.put(s, v)
        return n.outputs[0]

    def add(self, a, b): return self.math('ADD', a, b)
    def mul(self, a, b): return self.math('MULTIPLY', a, b)
    def sub(self, a, b): return self.math('SUBTRACT', a, b)

    def step(self, v, a, b, smooth=True):
        n = self.new('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP' if smooth else 'LINEAR')
        for s, x in zip(n.inputs, (v, a, b, 0.0, 1.0)):
            self.put(s, x)
        return n.outputs[0]

    def mix(self, t, a, b, blend='MIX'):
        n = self.new('ShaderNodeMixRGB', blend_type=blend)
        self.put(n.inputs[0], t)
        self.put(n.inputs[1], a)
        self.put(n.inputs[2], b)
        return n.outputs[0]

    def where(self):
        return self.new('ShaderNodeNewGeometry').outputs['Position']

    def scaled(self, v, s, turn=0.0):
        n = self.new('ShaderNodeMapping')
        self.put(n.inputs[0], v)
        n.inputs['Scale'].default_value = s if isinstance(s, tuple) else (s, s, s)
        n.inputs['Rotation'].default_value = (0, 0, turn)
        return n.outputs[0]

    def noise(self, v, scale, detail=4.0, rough=0.55):
        n = self.new('ShaderNodeTexNoise')
        self.put(n.inputs['Vector'], v)
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        return n.outputs['Fac']

    def uv(self):
        return self.new('ShaderNodeUVMap', uv_map='uv').outputs[0]

    def col(self):
        n = self.new('ShaderNodeVertexColor', layer_name='col')
        return n.outputs[0], n.outputs[1]

    def split(self, v):
        n = self.new('ShaderNodeSeparateXYZ')
        self.put(n.inputs[0], v)
        return n.outputs

    def rgb(self, v):
        n = self.new('ShaderNodeSeparateRGB')
        self.put(n.inputs[0], v)
        return n.outputs

    def tex(self, name, v, colour=True):
        n = self.new('ShaderNodeTexImage')
        path = os.path.join(TEX, name)
        n.image = bpy.data.images.load(path, check_existing=True)
        n.image.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
        self.put(n.inputs[0], v)
        return n.outputs[0]

    def hsv(self, c, h=0.5, s=1.0, v=1.0):
        n = self.new('ShaderNodeHueSaturation')
        for k, x in (('Hue', h), ('Saturation', s), ('Value', v), ('Color', c)):
            self.put(n.inputs[k], x)
        return n.outputs[0]

    def hour(self, name):
        n = self.new('ShaderNodeGroup')
        n.node_tree = hour(name)
        return n.outputs[0]

    def bump(self, height, strength=0.4, distance=0.02, normal=None):
        n = self.new('ShaderNodeBump')
        n.inputs['Strength'].default_value = strength
        n.inputs['Distance'].default_value = distance
        self.put(n.inputs['Height'], height)
        if normal is not None:
            self.put(n.inputs['Normal'], normal)
        return n.outputs[0]

    def normal(self, colour, strength=1.0):
        n = self.new('ShaderNodeNormalMap', uv_map='uv')
        n.inputs['Strength'].default_value = strength
        self.put(n.inputs['Color'], colour)
        return n.outputs[0]

    def set(self, **kw):
        for k, v in kw.items():
            self.put(self.p.inputs[k.replace('_', ' ')], v)
        return self.m

    def glow(self, colour, strength, seen_only=False):
        e = self.new('ShaderNodeEmission')
        self.put(e.inputs[0], colour)
        self.put(e.inputs[1], strength)
        return e.outputs[0]
