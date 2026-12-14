"""The lodge, after the owner's photograph (reference/property-original.jpeg): the house, its complete compound wall,
the walk-in gate with the amber lamps, and the big gate for cars. Proportions are judged from the photograph's own
perspective. The sides and back are not in the photograph: they are kept plain, in the same wall and paint.

Frame: u along the street (right as you face the lodge), v away from the street, metres; the walk-in gate is u = 0."""
import math

import bpy
import numpy as np

from kit import box, lathe, mesh, rod

# Along the street wall.
PIER = -2.95        # the tall pier between the two gates
DRIVE = (-8.0, -3.4)  # the cars' opening
LEFT, RIGHT, BACK = -11.6, 13.4, 25.0
HOUSE = dict(u=-0.7, w=16.4, v=9.6, d=11.6, floor=3.25, top=6.35)
PORCH = dict(u=0.95, w=8.2, d=2.5)
GREY = (1, 1, 1, 1)


def build(buf, frame, ornament):
    """Fills `buf`; returns where its lamps hang, as (kind, u, v, z)."""
    lamps = []
    B = lambda mat, *a, **k: box(buf, mat, frame, *a, **k)

    def coping(u0, u1, v0, v1, z, w=0.07):
        for i, (o, h) in enumerate(((0.03, 0.09), (0.065, 0.09), (0.1, 0.07))):
            B('l_dark', u0 - o * (u1 - u0 < 1.2), u1 + o * (u1 - u0 < 1.2), v0 - o, v1 + o, z + i * 0.09, z + i * 0.09 + h)

    def pier(u, v, w, h):
        a = w / 2
        B('l_dark', u - a, u + a, v - a, v + a, 0, h)
        B('l_dark', u - a - 0.05, u + a + 0.05, v - a - 0.05, v + a + 0.05, 0, 0.3)
        for i, (o, t) in enumerate(((0.035, 0.1), (0.075, 0.1), (0.12, 0.1))):
            B('l_dark', u - a - o, u + a + o, v - a - o, v + a + o, h + i * 0.1, h + i * 0.1 + t)

    def wall(a, b, h=1.78):
        """A run of wall between two corners, in panels between piers."""
        (u0, v0), (u1, v1) = a, b
        long = math.hypot(u1 - u0, v1 - v0)
        along_u = abs(u1 - u0) > abs(v1 - v0)
        t = 0.11
        if along_u:
            lo, hi = sorted((u0, u1))
            B('l_wall', lo, hi, v0 - t, v0 + t, 0, h)
            B('l_dark', lo, hi, v0 - t - 0.03, v0 + t + 0.03, 0, 0.28)
            for i, o in enumerate((0.03, 0.07, 0.1)):
                B('l_dark', lo, hi, v0 - t - o, v0 + t + o, h + i * 0.085, h + i * 0.085 + 0.085)
        else:
            lo, hi = sorted((v0, v1))
            B('l_wall', u0 - t, u0 + t, lo, hi, 0, h)
            B('l_dark', u0 - t - 0.03, u0 + t + 0.03, lo, hi, 0, 0.28)
            for i, o in enumerate((0.03, 0.07, 0.1)):
                B('l_dark', u0 - t - o, u0 + t + o, lo, hi, h + i * 0.085, h + i * 0.085 + 0.085)
        n = max(1, round(long / 3.9))
        for i in range(1, n):
            pier(u0 + (u1 - u0) * i / n, v0 + (v1 - v0) * i / n, 0.42, h + 0.05)

    # The street side, left to right; then the other three sides, closed all the way round.
    wall((LEFT, 0), (DRIVE[0] - 0.8, 0))
    wall((PIER + 0.4, 0), (-1.16, 0), 1.66)
    wall((1.16, 0), (RIGHT, 0), 1.66)
    wall((RIGHT, 0), (RIGHT, BACK))
    wall((RIGHT, BACK), (LEFT, BACK))
    wall((LEFT, BACK), (LEFT, 0))
    for u, v in ((LEFT, 0), (RIGHT, 0), (RIGHT, BACK), (LEFT, BACK)):
        pier(u, v, 0.5, 1.95)
    for u in (PIER, DRIVE[0] - 0.4):
        pier(u, 0, 0.82, 2.62)
        # The white globe lamp on its arm, on the street side of each tall pier.
        s = -1 if u == PIER else 1
        x = u + s * 0.2
        rod(buf, 'l_iron', frame(x, -0.4, 1.75), frame(x, -0.72, 1.82), 0.025, 8)
        rod(buf, 'l_iron', frame(x, -0.72, 1.8), frame(x, -0.72, 1.95), 0.035, 8)
        lathe(buf, 'l_iron', frame, x, -0.72, [(0.03, 1.9), (0.11, 2.03), (0.12, 2.06)], 18)
        ribs = [(0.12 + 0.055 * i / 10 + (0.012 if i % 2 else 0), 2.06 + 0.026 * i) for i in range(11)]
        lathe(buf, 'l_globe', frame, x, -0.72, ribs + [(0.215, 2.33), (0.2, 2.38), (0.14, 2.45), (0.06, 2.5), (0.001, 2.515)], 24)
        lamps.append(('globe', x, -0.72, 2.25))

    house(buf, frame, lamps, box_in(buf, frame))
    return lamps


def box_in(buf, frame):
    return lambda mat, *a, **k: box(buf, mat, frame, *a, **k)


def leaves(buf, frame, ornament):
    """The big gate for cars: two leaves, drawn shut, as in the photograph. Returns where each one hinges."""
    B = box_in(buf, frame)
    g0, g1 = DRIVE
    mid = (g0 + g1) / 2
    for a, b in ((g0 + 0.04, mid - 0.015), (mid + 0.015, g1 - 0.04)):
        if (a < mid - 1) != (ornament.side < 0):
            continue
        w = b - a
        for u0, u1 in ((a, a + 0.06), (b - 0.06, b)):
            B('l_iron', u0, u1, -0.04, 0.04, 0.08, 2.18)
        for z in (0.08, 0.66, 1.5, 2.12):
            B('l_iron', a, b, -0.04, 0.04, z, z + 0.06)
        # Four slatted bands over punched sheet, at the top.
        B('l_punched', a, b, 0.0, 0.006, 1.56, 2.12)
        for i in range(4):
            B('l_iron', a, b, -0.03, 0.03, 1.6 + i * 0.135, 1.665 + i * 0.135)
        # Below them: corrugated sheet either side of a framed panel with the gold scrollwork.
        c0, c1 = a + w * 0.3, a + w * 0.7
        B('l_iron', c0, c1, -0.012, 0.012, 0.72, 1.5)
        for u0, u1 in ((c0, c0 + 0.045), (c1 - 0.045, c1)):
            B('l_iron', u0, u1, -0.05, 0.05, 0.72, 1.5)
        for z in (0.74, 1.43):
            B('l_iron', c0, c1, -0.05, 0.05, z, z + 0.045)
        ornament((c0 + c1) / 2, -0.03, 1.11, 0.62)
        for lo, hi in ((a + 0.06, c0), (c1, b - 0.06)):
            n = 9
            for i in range(n):
                x0, x1 = lo + (hi - lo) * i / n, lo + (hi - lo) * (i + 1) / n
                xm = (x0 + x1) / 2
                buf.quad('l_iron', frame(x0, 0.015, 0.72), frame(xm, -0.02, 0.72), frame(xm, -0.02, 1.5), frame(x0, 0.015, 1.5))
                buf.quad('l_iron', frame(xm, -0.02, 0.72), frame(x1, 0.015, 0.72), frame(x1, 0.015, 1.5), frame(xm, -0.02, 1.5))
        # A row of pressed diamonds at the foot.
        n = round(w / 0.26)
        for i in range(n):
            for j in range(2):
                x0, z0 = a + w * i / n, 0.14 + j * 0.26
                x1, z1 = a + w * (i + 1) / n, z0 + 0.26
                c = frame((x0 + x1) / 2, -0.055, (z0 + z1) / 2)
                q = [frame(x0, 0, z0), frame(x1, 0, z0), frame(x1, 0, z1), frame(x0, 0, z1)]
                for k in range(4):
                    buf.add('l_iron', (q[k], q[(k + 1) % 4], c))
        n = round(w / 0.21)
        for i in range(n):
            x = a + w * (i + 0.5) / n
            rod(buf, 'l_iron', frame(x, 0, 2.18), frame(x, 0, 2.23), 0.012)
            lathe(buf, 'l_gold', frame, x, 0, [(0.012, 2.22), (0.026, 2.235), (0.014, 2.255), (0.034, 2.3), (0.02, 2.36), (0.001, 2.42)], 8)



def house(buf, frame, lamps, B):
    # ---- The yard ----
    B('l_paving', LEFT + 0.2, RIGHT - 0.2, 0.2, HOUSE['v'], 0.02, 0.05, skip='d')
    B('l_paving', DRIVE[0], DRIVE[1], -2.6, 0.2, 0.02, 0.055, skip='d')
    B('l_paving', LEFT + 0.2, RIGHT - 0.2, HOUSE['v'], BACK - 0.2, 0.0, 0.03, skip='d')

    # ---- The house ----
    hu, hw, hv, hd, fl, top = (HOUSE[k] for k in ('u', 'w', 'v', 'd', 'floor', 'top'))
    u0, u1, v1 = hu - hw / 2, hu + hw / 2, hv + hd
    B('l_wall', u0, u1, hv, v1, 0, top, skip='d')
    B('l_dark', u0 - 0.03, u1 + 0.03, hv - 0.03, v1 + 0.03, 0, 0.45, skip='d')
    pu, pw, pd = PORCH['u'], PORCH['w'], PORCH['d']
    p0, p1, pv = pu - pw / 2, pu + pw / 2, hv - pd
    B('l_wall', p0, p1, pv, hv, fl - 0.3, fl)
    B('l_tile', p0 + 0.02, p1 - 0.02, pv + 0.02, hv, fl, fl + 0.015)
    B('l_wall', p0, p1, pv, hv, top - 0.66, top)
    B('l_tile', p0, p1, pv - 0.2, hv, 0.05, 0.18)
    for z0, z1 in ((0.18, fl - 0.3), (fl, top - 0.66)):
        B('l_cream', p0 + 0.05, p1 - 0.05, hv - 0.035, hv - 0.005, z0, z1)
    for i in range(5):
        u, v = p0 + 0.32 + (pw - 0.64) * i / 4, pv + 0.32
        for z0, z1 in ((0.18, fl - 0.3), (fl, top - 0.66)):
            lathe(buf, 'l_dark', frame, u, v, [(0.27, z0), (0.27, z0 + 0.1), (0.2, z0 + 0.16), (0.185, z1 - 0.42)], 20)
            lathe(buf, 'l_white', frame, u, v, [(0.19, z1 - 0.42), (0.225, z1 - 0.39), (0.2, z1 - 0.35), (0.24, z1 - 0.24), (0.215, z1 - 0.2), (0.3, z1 - 0.09), (0.27, z1 - 0.07)], 16)
            B('l_white', u - 0.31, u + 0.31, v - 0.31, v + 0.31, z1 - 0.08, z1)
    # Steel rails, between the columns and back along each end.
    def rail(a, b):
        for k in range(7):
            z = fl + 0.14 + k * 0.145
            rod(buf, 'l_steel', frame(*a, z), frame(*b, z), 0.028 if k == 6 else 0.014, 8)
        n = max(1, round(math.dist(a, b) / 0.95))
        for i in range(n + 1):
            x = [a[j] + (b[j] - a[j]) * i / n for j in (0, 1)]
            rod(buf, 'l_steel', frame(*x, fl), frame(*x, fl + 1.02), 0.022, 8)
    rail((p0 + 0.14, pv + 0.14), (p1 - 0.14, pv + 0.14))
    rail((p0 + 0.14, pv + 0.14), (p0 + 0.14, hv))
    rail((p1 - 0.14, pv + 0.14), (p1 - 0.14, hv))

    def window(u, v, z, w, h, lit, face=-1, side=False):
        """A sliding window with glazing bars, in a dark frame. `side`: it looks along u instead of v."""
        def at(x0, x1, y0, y1, z0, z1, mat, col=(1, 1, 1, 1)):
            if side:
                B(mat, u + min(face * y0, face * y1), u + max(face * y0, face * y1), v + x0, v + x1, z0, z1, col)
            else:
                B(mat, u + x0, u + x1, v + min(face * y0, face * y1), v + max(face * y0, face * y1), z0, z1, col)
        a = w / 2
        at(-a - 0.09, a + 0.09, 0, 0.07, z - 0.09, z, 'l_dark')
        at(-a - 0.09, a + 0.09, 0, 0.07, z + h, z + h + 0.09, 'l_dark')
        at(-a - 0.09, -a, 0, 0.07, z, z + h, 'l_dark')
        at(a, a + 0.09, 0, 0.07, z, z + h, 'l_dark')
        at(-a, a, 0.004, 0.012, z, z + h, 'pane', (lit, lit, 0.4, 1))
        for k in range(1, 4):
            x = -a + w * k / 4
            at(x - (0.03 if k == 2 else 0.013), x + (0.03 if k == 2 else 0.013), 0.012, 0.04, z, z + h, 'l_dark')
        for k in (1, 2):
            at(-a, a, 0.012, 0.03, z + h * k / 3 - 0.013, z + h * k / 3 + 0.013, 'l_dark')

    up, down = fl + 0.95, 0.95
    for z, on in ((up, (1, 1)), (down, (1, 0))):
        window((u0 + p0) / 2, hv, z, 1.7, 1.35, on[0])
        window((u1 + p1) / 2, hv, z, 1.35, 1.35, on[1])
        for k, lit in ((-2.9, 1), (-0.9, 1), (2.9, 1)):
            window(pu + k, hv - 0.035, z, 1.25, 1.3, lit if z == up else 1)
    for z in (0.18, fl):
        B('l_dark', pu + 0.42, pu + 1.7, hv - 0.1, hv - 0.03, z, z + 2.3)
        B('l_door', pu + 0.5, pu + 1.62, hv - 0.12, hv - 0.09, z, z + 2.2)
    for v in (hv + 2.2, hv + 5.8, hv + 9.4):
        for z in (up, down):
            window(u1, v, z, 1.4, 1.3, 1 if v < hv + 9 else 0, 1, True)
            window(u0, v, z, 1.4, 1.3, 1 if v > hv + 3 else 0, -1, True)
    for u in (-5.4, -1.5, 3.4):
        for z in (up, down):
            window(u, v1, z, 1.4, 1.3, 0, 1)
    # Cooling units on the right-hand side, as in the photograph.
    for v in (hv + 1.0, hv + 4.0):
        B('l_white', u1 + 0.05, u1 + 0.35, v - 0.4, v + 0.4, up + 0.2, up + 0.75)

    # ---- The roof: brown sheet in standing seams, gutters, and the two gablets ----
    def hip(a0, a1, b0, b1, z, rise, along_v=False):
        """A hipped roof on a rectangle, with its seams standing proud and its gutter round the eaves."""
        w, d = a1 - a0, b1 - b0
        k = min(w, d) / 2
        if w >= d:
            r0, r1 = (a0 + k, b0 + k), (a1 - k, b0 + k)
        else:
            r0, r1 = (a0 + k, b0 + k), (a0 + k, b1 - k)
        sides = [((a0, b0), (a1, b0), r0 if w >= d else r0, r1 if w >= d else r0), ((a1, b0), (a1, b1), r1 if w >= d else r0, r1), ((a1, b1), (a0, b1), r1, r0 if w >= d else r1), ((a0, b1), (a0, b0), r0 if w >= d else r1, r0)]
        for p, q, t0, t1 in sides:
            L = math.dist(p, q)
            e = np.array([(q[0] - p[0]) / L, (q[1] - p[1]) / L])
            n = np.array([-e[1], e[0]])
            slope = math.hypot(k, rise)
            P = lambda s, h, lift=0.0: frame(*(np.array(p) + e * s + n * h * k), z + h * rise + lift)
            s0, s1 = np.dot(np.array(t0) - p, e), np.dot(np.array(t1) - p, e)
            pts = [P(0, 0), P(L, 0), P(s1, 1)] + ([P(s0, 1)] if s1 - s0 > 0.01 else [])
            uv = [(0, 0), (L, 0), (s1, slope)] + ([(s0, slope)] if s1 - s0 > 0.01 else [])
            buf.add('l_roof', pts, uv, (*GREY[:3], 1))
            m = int(L / 0.42)
            for i in range(m + 1):
                s = L * i / m
                h = min(1, s / max(s0, 0.01), (L - s) / max(L - s1, 0.01))
                if h < 0.05:
                    continue
                a, b, o = P(s, 0), P(s, h * 0.995), 0.016
                A, Bq = P(s - o, 0, 0.05), P(s + o, 0, 0.05)
                C, D = P(s + o, h * 0.995, 0.05), P(s - o, h * 0.995, 0.05)
                buf.quad('l_roof', A, Bq, C, D)
                buf.quad('l_roof', P(s - o, 0), A, D, P(s - o, h * 0.995))
                buf.quad('l_roof', Bq, P(s + o, 0), P(s + o, h * 0.995), C)
            rod(buf, 'l_iron', frame(*(np.array(p) - n * 0.07), z - 0.06), frame(*(np.array(q) - n * 0.07), z - 0.06), 0.065, 8)
        for a, b in (((a0, b0), r0), ((a1, b0), r1 if w >= d else r0), ((a1, b1), r1), ((a0, b1), r0 if w >= d else r1), (r0, r1)):
            za, zb = (z + rise if a == r0 and b == r1 else z), z + rise
            rod(buf, 'l_roof', frame(*a, za + 0.03), frame(*b, zb + 0.03), 0.07, 8)
        box(buf, 'l_iron', frame, a0, a1, b0, b1, z - 0.2, z - 0.005, skip='t')
    over = 0.85
    hip(u0 - over, u1 + over, hv - over, v1 + over, top + 0.2, 3.05)
    hip(p0 - 0.75, p1 + 0.75, pv - 0.75, pv - 0.75 + 8.6, top + 0.2, 2.35)
    for gu, gv, s in ((-1.9, hv + 2.2, 1.0), (1.5, hv + 0.6, 0.94)):
        z = top + 2.35
        a, b, c, r = (gu - 1.55 * s, gv, z), (gu + 1.55 * s, gv, z), (gu, gv, z + 1.05 * s), (gu, gv + 3.4, z + 1.05 * s)
        a2, b2 = (gu - 1.55 * s, gv + 3.4, z), (gu + 1.55 * s, gv + 3.4, z)
        F = lambda q: frame(*q)
        e = 0.16
        buf.add('l_iron', [F((a[0] + .1, gv + e, z)), F((b[0] - .1, gv + e, z)), F((gu, gv + e, z + 1.0 * s))])
        buf.quad('l_roof', F(a), F(a2), F(r), F(c))
        buf.quad('l_roof', F(b2), F(b), F(c), F(r))
        for q in (a, b):
            rod(buf, 'l_iron', F(q), F(c), 0.07, 8)
        B('l_dark', gu - 0.62 * s, gu + 0.62 * s, gv + 0.1, gv + 0.15, z + 0.12, z + 0.56 * s)
        for k in (-1, 0, 1):
            B('pane', gu + (k * 0.38 - 0.16) * s, gu + (k * 0.38 + 0.16) * s, gv + 0.085, gv + 0.1, z + 0.17, z + 0.5 * s, (0, 0, 0.5, 1))
    for u, v in ((u0 + 0.9, hv), (u1 - 0.5, hv), (p0 - 0.15, hv)):
        rod(buf, 'l_iron', frame(u, v - 0.07, 0.1), frame(u, v - 0.07, top), 0.05, 8)
    lamps += [('egg', -0.86, 0, 2.66), ('egg', 0.86, 0, 2.66), ('porch', pu, pv + 1.2, top - 0.75), ('porch', pu, pv + 1.2, fl - 0.4)]
