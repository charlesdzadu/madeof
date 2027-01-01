"""Five bags with their own shapes and details. Each function returns a finished Bag."""

import math
import os
import runpy

from mathutils import Vector

_kit = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), "kit.py"))
globals().update({k: v for k, v in _kit.items() if not k.startswith("__")})
V = Vector
pi, sin, cos = math.pi, math.sin, math.cos


def around(girth, middle=15.0, height=1.0, low=0.0):
    """Texture for a panel that wraps the bag: centred on the front, then on the back."""
    def uv(u, v, mid):
        return (u - (0.25 if mid < 0.5 else 0.75)) * girth, low + v * height - middle
    return uv


def bucket():
    """Drawstring bucket: gathered top, 20 eyelets, tasselled cord, leather base."""
    bag = Bag("bucket")
    H, CORD, FOLDS = 29.0, 23.0, 10
    ring = Ring(1, 0.94, 2.05)

    def radius(z, a):
        wide = 12.3 + 0.9 * sin(pi * min(1, z / 24)) - 3.6 * smooth(13, CORD, z) + 1.9 * smooth(CORD, H, z)
        wide -= 1.3 * (1 - min(1, z / 1.6)) ** 2
        fold = smooth(12, CORD, z) * (1 - 0.25 * smooth(CORD, H, z))
        w = cos(FOLDS * (a + pi / 2))
        return wide - fold * 1.2 * w - fold * 0.25 * cos(2 * FOLDS * (a + pi / 2))

    def wall(u, v):
        x, y = ring(u)
        r = radius(v * H, math.atan2(y, x))
        return x * r, y * r, v * H

    body = Sheet(wall, 240, 78, wrap=True)
    body.wrinkle(lambda u, v, p: v * H < 7 or v * H > 21.5 or (v * H > 11 and min(abs(u - 0.5), u, 1 - u) < 0.018), extra=0.035, gravity=0.35, pressure=0.05, seed=5)
    uv = around(80, 14, H)
    bag.sheet(body, "fabric", uv, 0.16, "lining")
    outline = [(p.x, p.y) for p in body.p[2]]
    disc(bag, "lining", [(x * 0.985, y * 0.985) for x, y in outline], 0.9, True)
    for z in (H - 0.5, H - 1.1):
        bag.stitches(*body.line([(0, z / H), (0.9999, z / H)], 0.02, 0.3))

    # Leather cup with a dipped edge.
    TOP = 7.6
    cup_top = lambda u: TOP + 1.5 * cos(4 * pi * (u - 0.25))
    cup = Sheet(lambda u, v: body.at(u, v * cup_top(u) / H, 0.42), 200, 16, wrap=True)
    bag.sheet(cup, "hem", lambda u, v, m: ((u - (0.25 if m < 0.5 else 0.75)) * 80, v * cup_top(u) - 14), 0.26)
    disc(bag, "hem", [(p.x, p.y) for p in cup.p[0]], 0.02, False)
    for inset in (0.035, 0.095):
        n = 300
        bag.stitches([cup.at(k / n, 1 - inset, 0.02) for k in range(n + 1)], [cup.normal(k / n, 1 - inset) for k in range(n + 1)], "leather thread")

    # The cord runs in front of each inward fold and through the cloth between them.
    def crossing(a):
        return V((cos(a), 0.94 * sin(a), 0))
    cord_r = 8.95
    for k in range(2 * FOLDS):
        a = -pi / 2 + (k + 0.5) * pi / FOLDS
        u = min((i / 960 for i in range(960)), key=lambda q: abs(math.remainder(math.atan2(*reversed(ring(q))) - a, 2 * pi)))
        bag.eyelet(body.at(u, CORD / H, 0.02), body.normal(u, CORD / H), 0.52)
    loop = [crossing(-pi / 2 + 0.07 + (2 * pi - 0.14) * k / 200) * cord_r + V((0, 0, CORD)) for k in range(201)]
    front = 0.25
    for side in (-1, 1):
        u = lambda d: front + side * d / 80
        tail = [body.at(u(0.55), 20.6 / H, 1.0), body.at(u(0.9), 18.3 / H, 0.55), body.at(u(2.0), 15.0 / H, 0.45), body.at(u(2.9 if side < 0 else 3.5), (11.6 if side < 0 else 13.2) / H, 0.5)]
        start = loop[0] if side > 0 else loop[-1]
        ahead = loop[2] if side > 0 else loop[-3]
        bag.cord("leather", spline([ahead, start + V((0, -0.3, -0.1)), start + V((side * -0.1, -1.1, -0.9))] + tail, 8), 0.3, sides=9)
        tassel(bag, "leather", tail[-1] + V((0, -0.35, 0.15)), 6.2, seed=4 + side)
    bag.cord("leather", loop, 0.3, sides=9)
    grip = body.at(front, 20.6 / H, 1.0)
    bag.sweep("hem", [grip + V((0, 0, h)) for h in (0.75, 0.4, -0.4, -0.75)], [V((0, -1, 0))] * 4, flat(2.5, 1.25, 0.5))
    bag.stud(grip + V((0, -0.62, 0)), (0, -1, 0), 0.36)

    # Side tabs, rings and the long strap.
    hooks = []
    for u, side in ((0.0, -1), (0.5, 1)):
        pts, nrm = body.line([(u, 11.5 / H), (u, 20.6 / H)], 0.45)
        bag.strap("leather", pts, nrm, 2.2, 0.3)
        for z in (12.6, 14.6):
            bag.stud(body.at(u, z / H, 0.6), body.normal(u, z / H), 0.4)
        top = pts[-1]
        bag.loop(top + V((side * 0.15, 0, 0.9)), (0, 1, 0), (side * 0.25, 0, 1), circle(1.55), 0.2)
        hooks.append(top + V((side * 0.55, 0, 2.55)))
    path = [hooks[0], V((-13.7, 0, 27.5)), V((-14.2, 0.3, 34)), V((-11.6, 0.6, 42)), V((-6.2, 0.8, 47.6)), V((0, 0.9, 49.4)), V((6.2, 0.8, 47.6)), V((11.6, 0.6, 42)), V((14.2, 0.3, 34)), V((13.7, 0, 27.5)), hooks[1]]
    pts = spline(path, 12)
    nrm = [V((p.x / 200, 0, (p.z - 22) / 800 if p.z > 30 else 0)).normalized() if abs(p.x) > 0.1 else V((0, 0, 1)) for p in pts]
    for _ in range(25):
        nrm = [nrm[0]] + [(a + b + c).normalized() for a, b, c in zip(nrm, nrm[1:], nrm[2:])] + [nrm[-1]]
    bag.strap("leather", pts, nrm, 2.3, 0.32)
    for i in (2, len(pts) - 3):
        t = (pts[i + 1] - pts[i - 1]).normalized()
        bag.sweep("leather", [pts[i] - t * 0.45, pts[i] + t * 0.45], [nrm[i]] * 2, flat(2.7, 0.8, 0.2))
    for i in (0, -1):
        bag.loop(pts[i] + V((0, 0, 0.1)), (0, 1, 0), (0, 0, 1), rounded(2.2, 0.9, 0.35, 3), 0.17, "leather")
    k = 26
    t = (pts[k + 1] - pts[k - 1]).normalized()
    bag.buckle(pts[k] + nrm[k] * 0.2, (0, 1, 0), t, 3.1, 2.6)
    for j in (34, 38, 42, 46):
        bag.lathe("metal", pts[j] + nrm[j] * 0.13, nrm[j], [(0.14, 0), (0.17, 0.07), (0.26, 0.05), (0.27, 0)], 12)
    return bag


def backpack():
    """Flap backpack: two buckled straps, a zipped pocket, padded shoulder straps."""
    bag = Bag("backpack")
    ring = Ring(14.5, 6.6, 3.4)
    G, DOME = ring.girth, 31.0
    TOTAL = 42.5

    def wall(u, v):
        s = v * TOTAL
        x, y = ring(u)
        if s < 2.4:
            a = s / 2.4 * pi / 2
            return x * (1 - 0.055 * (1 - sin(a))), y * (1 - 0.13 * (1 - sin(a))), 1.6 * (1 - cos(a))
        if s < DOME:
            return x, y, 1.6 + (s - 2.4)
        a = (s - DOME) / (TOTAL - DOME) * pi / 2
        return x * (1 - 0.3 * (1 - cos(a))), y * (0.04 + 0.96 * cos(a) ** 0.8), 30.2 + 8.2 * sin(a)

    body = Sheet(wall, 200, 96, wrap=True)
    body.wrinkle(lambda u, v, p: v < 0.14 or v > 0.9 or p.y > 5.6, extra=0.03, pressure=0.08, gravity=0.3, seed=9)
    # Keep the cloth behind the flap and the pocket.
    for row in body.p:
        for p in row:
            if p.y < -6.5:
                p.y = -6.5 - 0.55 * math.tanh((-6.5 - p.y) / 0.55)
    body.refresh()
    bag.sheet(body, "fabric", around(G, 18, TOTAL))
    disc(bag, "hem", [(p.x, p.y) for p in body.p[0]], 0.0, False)
    V_OF = lambda z: (z + 0.8) / TOTAL
    FRONT = 0.25
    at_x = lambda x: FRONT + x / G

    # Base in the flap's material.
    base = Sheet(lambda u, v: body.at(u, v * V_OF(6.2), 0.22), 180, 14, wrap=True)
    bag.sheet(base, "hem", around(G, 18, 7), 0.2)
    bag.stitches(*base.line([(0, 0.93), (0.9999, 0.93)], 0.02, 0.3), "leather thread")

    # Flap: from the back, over the top, down the front.
    side = [V((0, y, z)) for y, z in ((6.9, 30.5), (6.7, 34.5), (4.9, 38.3), (1.6, 40.0), (-2.6, 39.6), (-6.0, 37.0), (-7.7, 32.5), (-8.1, 27), (-8.1, 22), (-7.9, 18.6))]
    fold = Along(spline(side, 10))
    L = fold.length

    def flap_at(u, v):
        d = v * L
        p = fold(d)[0]
        q = fold(min(L, d + 0.2))[0] if d < L - 0.2 else p
        r = fold(max(0, d - 0.2))[0]
        t = (q - r).normalized()
        n = V((0, t.z, -t.y))  # out of the bag
        left = L - d
        half = 13.9 - (5.0 - math.sqrt(max(0, 25 - (5.0 - left) ** 2)) if left < 5 else 0)
        x = (1 - 2 * u) * half * -1
        drop = 1.7 * abs(x / 13.9) ** 4
        return V((x, p.y, p.z)) - n * drop

    # v runs down the front, so flip it to keep the print upright there.
    flap = Sheet(lambda u, v: flap_at(u, 1 - v), 90, 100)
    flap.push(lambda u, v: 0.10 * sin(7 * u + 9 * v) * sin(5 * v - 3 * u + 1) + 0.05 * sin(19 * u - 13 * v))
    uv_flap = lambda u, v, m: (flap_at(u, 1 - v).x, v * L - 9)
    bag.sheet(flap, "hem", uv_flap, 0.34)
    edge = [(0.03, 0.97), (0.03, 0.14), (0.035, 0.1), (0.045, 0.06), (0.07, 0.022), (0.93, 0.022), (0.955, 0.06), (0.965, 0.1), (0.97, 0.14), (0.97, 0.97)]
    for extra in (0, 0.02):
        bag.stitches(*flap.line([(0.5 + (u - 0.5) * (1 - 2 * extra), v + (extra * 0.7 if v < 0.5 else 0)) for u, v in edge], 0.02), "leather thread")

    # Two straps with buckles.
    for x in (-6.4, 6.4):
        u = lambda v: 0.5 + x / 27.8 if v > 0.12 else 0.5 + x / (2 * max(8.9, 13.9 - (5 - math.sqrt(max(0, 25 - (5 - v * L) ** 2)) if v * L < 5 else 0)))
        vs = [0.66 - 0.655 * k / 40 for k in range(41)]
        pts = [flap.at(u(v), v, 0.2) for v in vs]
        nrm = [flap.normal(u(v), v) for v in vs]
        pts += [V((x, -8.2, 17.6)), V((x, -8.15, 16.6)), V((x, -8.1, 15.8))]
        nrm += [V((0, -1, 0))] * 3
        end = len(pts) - 1
        bag.strap("leather", pts, nrm, 2.5, 0.32, scale=lambda k: (1 if k < 0.97 else 0.72, 1))
        bag.box_stitch(flap, u(0.64), 0.64, 0.03, 0.02, 0.38)
        b = flap.at(u(0.1), 0.1, 0.5)
        bag.buckle(b, (1, 0, 0), (0, 0, 1), 3.5, 2.7, 0.22)
        keeper = flap.at(u(0.04), 0.04, 0.42)
        bag.sweep("leather", [keeper + V((0, 0, h)) for h in (0.45, -0.45)], [V((0, -1, 0))] * 2, flat(3.0, 0.5))
        for v in (0.17, 0.22, 0.27):
            bag.lathe("metal", flap.at(u(v), v, 0.36), flap.normal(u(v), v), [(0.13, 0), (0.16, 0.07), (0.25, 0.05), (0.26, 0)], 12)

    # Full front pocket with a curved zip.
    def pocket_at(u, v):
        a, b = sin(pi / 2 * (2 * u - 1)), sin(pi / 2 * (2 * v - 1))
        puff = (max(0, 1 - abs(a) ** 5)) ** 0.5 * (max(0, 1 - abs(b) ** 4)) ** 0.5
        corner = 1 - 0.1 * abs(a) ** 6 * abs(b) ** 6
        return a * 10.4 * corner, -6.3 - 3.3 * puff, 9.3 + b * 6.4 * corner
    pocket = Sheet(pocket_at, 76, 48)
    pocket.wrinkle(lambda u, v, p: p.y > -6.9 or u in (0, 1) or v in (0, 1) or abs(v - 0.69) < 0.05, extra=0.02, pressure=0.25, gravity=0.3, seed=2, bump=0.03)
    bag.sheet(pocket, "lining", lambda u, v, m: (pocket_at(u, v)[0] * 1.1, (pocket_at(u, v)[2] - 9.3) * 1.1))
    rim = [pocket_at(u, v) for u, v in [(k / 60, 0) for k in range(60)] + [(1, k / 40) for k in range(40)] + [(1 - k / 60, 1) for k in range(60)] + [(0, 1 - k / 40) for k in range(40)]]
    bag.cord("hem", [V((x, -7.25, z)) for x, _, z in rim], 0.34, closed=True)
    line = [(0.13 + 0.74 * k / 40, 0.66 + 0.05 * sin(pi * k / 40)) for k in range(41)]
    p, t, n = bag.zipper([pocket.at(u, v, 0.05) for u, v in line], [pocket.normal(u, v) for u, v in line], 1.7, 0.9)
    bag.loop(p + V((0, -0.05, -0.55)), (1, 0, 0), (0, 0, 1), rounded(0.7, 1.1, 0.3, 3), 0.09)
    bag.strap("leather", [p + V((0, -0.1, -0.9 - 0.6 * k)) for k in range(5)], [V((0, -1, 0))] * 5, 0.95, 0.22, None)

    # Back: padded shoulder straps, webbing and a carry loop.
    for s in (-1, 1):
        path = [V((s * 3.6, 7.1, 33.0)), V((s * 4.0, 8.9, 35.6)), V((s * 5.2, 11.2, 33.2)), V((s * 7.0, 12.4, 27)), V((s * 8.4, 11.9, 20.5)), V((s * 9.3, 10.4, 15))]
        pts = spline(path, 10)
        nrm = [V((0, 0.35, 1)).normalized().lerp(V((s * 0.15, 1, 0.12)).normalized(), smooth(0.12, 0.45, k / (len(pts) - 1))) for k in range(len(pts))]
        bag.strap("leather", pts, nrm, 5.4, 1.05, inset=0.45, scale=lambda k: (0.72 + 0.28 * sin(pi * min(1, k * 1.15)) ** 0.6 if k < 0.87 else 0.72 - 1.2 * (k - 0.87), 1 if k < 0.9 else 1 - 4 * (k - 0.9)))
        end = pts[-1]
        bag.buckle(end + V((0, 0.1, -0.5)), (1, 0, 0), (0, 0.3, 1), 3.2, 1.9, 0.2)
        web = spline([end + V((0, 0, -0.2)), V((s * 10.0, 9.0, 11.0)), V((s * 10.8, 7.7, 7.6)), V((s * 11.1, 6.6, 5.6)), V((s * 11.2, 5.2, 4.4))], 8)
        bag.strap("leather", web, [V((0, 1, 0))] * len(web), 2.0, 0.24)
    grip = spline([V((-3.0, 7.3, 33.5)), V((-3.0, 7.9, 37.5)), V((-2.5, 7.7, 41.6)), V((0, 7.4, 43.4)), V((2.5, 7.7, 41.6)), V((3.0, 7.9, 37.5)), V((3.0, 7.3, 33.5))], 8)
    gn = [V((p.x, 0.0, max(0, p.z - 39) * 1.2)).normalized() if p.z > 37 else V((p.x, 2.5, 0)).normalized() for p in grip]
    bag.strap("leather", grip, gn, 2.2, 0.55)
    bag.strap("hem", [V((x, 7.35, 32.8)) for x in (-5.8, -3, 0, 3, 5.8)], [V((0, 1, 0))] * 5, 2.6, 0.3)
    return bag


def weekender():
    """Barrel travel bag: round ends, long zip, wrapped handles, luggage tag, metal feet."""
    bag = Bag("weekender")
    L = 46.0
    ring = Ring(12.2, 12.6, 2.5)
    G = ring.girth

    # From underneath, up the front, over the top and down the back.
    def wall(u, v):
        a, b = ring(v + 0.25)
        end = 1 - 0.06 * abs(2 * u - 1) ** 7
        z = 12.6 + b * end
        z -= 1.1 * sin(pi * u) * max(0, b / 12.6) ** 3  # a little sag along the zip
        side = -1 if v % 1.0 < 0.5 else 1
        return (u - 0.5) * L, side * abs(a) * end, z if z > 1.5 else 0.45 + 0.7 * z

    body = Sheet(wall, 116, 168)
    body.wrinkle(lambda u, v, p: u < 0.02 or u > 0.98 or min(v, 1 - v) * G < 14.3 or abs(v - 0.5) < 0.021 or (p.z < 21 and abs(abs(p.x) - 9.6) < 1.7), extra=0.045, pressure=0.11, gravity=0.55, seed=12, bump=0.08)
    nv = body.nv

    # Front and back are two panels, so the print stands upright on both.
    for first, last, turn in ((0, nv // 2, 1), (nv // 2, nv, -1)):
        panel = Sheet(lambda u, v: body.p[first + round(v * (last - first))][round(u * body.nu)], body.nu, last - first)
        for j in range(panel.nv + 1):
            panel.n[j] = body.n[first + j]
        bag.sheet(panel, "fabric", lambda u, v, m: (turn * (u - 0.5) * L, (v if turn > 0 else 1 - v) * G / 2 - 15))

    # Round ends, slightly domed, with piping.
    for s in (-1, 1):
        rim = [body.at(0 if s < 0 else 1, k / 168) for k in range(168)]
        mid = V((s * 23, 0, 12.6))
        if s > 0:
            rim = rim[::-1]
        def cap(u, v):
            a = rim[round(u * 168) % 168]
            k = 1 - v
            return a.lerp(mid, v) + V((s * 1.5 * (1 - k ** 2.2), 0, 0))
        dome = Sheet(cap, 168, 14, wrap=True)
        if dome.normal(0.3, 0.5).x * s < 0:
            rim.reverse()
            dome = Sheet(cap, 168, 14, wrap=True)
        bag.sheet(dome, "lining", lambda u, v, m: (cap(u, v).y * s, cap(u, v).z - 12.6))
        bag.cord("hem", rim, 0.42, closed=True)
        bag.stitches(*dome.line([(0, 0.13), (0.9999, 0.13)], 0.02, 0.35))
        # Leather pull tab with a ring.
        pts = [V((s * (24.75 - 0.06 * k + 0.25 * sin(k / 8 * pi)), 0, 15.2 + 5.6 * k / 8)) for k in range(9)]
        bag.strap("hem", pts, [V((s, 0, 0))] * 9, 3.0, 0.34)
        bag.loop(V((s * 24.9, 0, 21.2)), (0, 1, 0), (s * 0.3, 0, 1), dee(3.2, 1.9), 0.22)
        for z in (16.2, 18.4):
            bag.stud(V((s * 25.0, 0, z)), (s, 0, 0), 0.4)

    # Leather underside that climbs both faces.
    RISE = 13.5
    def tray_at(u, v):
        d = (2 * v - 1) * RISE
        return body.at(0.012 + 0.976 * u, (d / G) % 1.0, 0.25)
    tray = Sheet(tray_at, 100, 56)
    # Two halves, so the print stands upright on the front and the back.
    for first, turn in ((0, -1), (28, 1)):
        half = Sheet(lambda u, v: tray.p[first + round(v * 28)][round(u * 100)], 100, 28)
        for j in range(29):
            half.n[j] = tray.n[first + j]
        bag.sheet(half, "hem", lambda u, v, m: (turn * (u - 0.5) * L, (v if turn > 0 else 1 - v) * RISE - 15), 0.22)
    for v in (0.03, 0.075):
        for w in (v, 1 - v):
            bag.stitches(*tray.line([(0.005 + 0.99 * k / 40, w) for k in range(41)], 0.02), "leather thread")
    for x in (-17, 17):
        for y in (-5, 5):
            bag.lathe("metal", (x, y, 0.5), (0, 0, -1), [(0.95, -0.25), (0.95, 0.1), (0.8, 0.38), (0.4, 0.5), (0.001, 0.5)])

    # Zip along the top.
    top = [0.045 + 0.91 * k / 70 for k in range(71)]
    p, t, n = bag.zipper([body.at(u, 0.5, 0.08) for u in top], [body.normal(u, 0.5) for u in top], 2.8, 0.2)
    pull = spline([p, p + t * -1.0 + n * 0.35, p + t * -2.6 + n * 0.1, p + t * -4.2 + n * -0.15], 4)
    bag.strap("hem", pull, [n] * len(pull), 1.0, 0.22, None)
    for a, b in ((0.012, 0.07), (0.93, 0.988)):
        pts, nrm = body.line([(a, 0.5), (b, 0.5)], 0.3)
        bag.strap("hem", pts, nrm, 4.0, 0.28)

    # Handles start under the bag, so they carry the weight.
    X = 9.6
    for s in (1, -1):
        v_at = lambda d: (s * d / G) % 1.0
        leg = lambda x: [(body.at(0.5 + x / L, v_at(d), 0.72), body.normal(0.5 + x / L, v_at(d))) for d in [1 + 23.5 * k / 26 for k in range(27)]]
        def calm(line):
            # Leather is stiffer than canvas, so it skips the small folds.
            for _ in range(14):
                line = line[:1] + [((a + b * 2 + c) / 4, ((m + n * 2 + o) / 4).normalized()) for (a, m), (b, n), (c, o) in zip(line, line[1:], line[2:])] + line[-1:]
            return line
        left, right = calm(leg(-X)), calm(leg(X))
        a, b = left[-1][0], right[-1][0]
        out = V((0, -s, 0))
        peak = 15.5 if s > 0 else 14.2
        arch = []
        for k, h, lean in ((1.0, 0.22, 0.02), (0.93, 0.48, 0.2), (0.74, 0.76, 0.45), (0.42, 0.95, 0.62), (0, 1.0, 0.68)):
            arch.append((k, h, lean))
        def over(k, h, lean):
            c = (a + b) / 2
            return V((X * k, c.y * (1 - lean), c.z + peak * h))
        mids = [over(-k, h, l) for k, h, l in arch] + [over(k, h, l) for k, h, l in reversed(arch[:-1])]
        pts = [q for q, _ in left] + spline([a] + mids + [b], 9)[1:-1] + [q for q, _ in right][::-1]
        facing = (out + V((0, 0, 0.35))).normalized()
        nrm = [m for _, m in left] + [facing] * (len(pts) - 54) + [m for _, m in right][::-1]
        for _ in range(40):
            nrm = [nrm[0]] + [((p + q * 2 + r) / 4).normalized() for p, q, r in zip(nrm, nrm[1:], nrm[2:])] + [nrm[-1]]
        for _ in range(6):
            pts = pts[:22] + [(p + q * 2 + r) / 4 for p, q, r in zip(pts[21:], pts[22:-22], pts[23:])] + pts[-22:]
        bag.strap("leather", pts, nrm, 3.0, 0.36)
        mid = len(pts) // 2
        wrap = range(mid - 15, mid + 16)
        bag.sweep("leather", [pts[i] for i in wrap], [nrm[i] for i in wrap], flat(2.5, 1.5, 0.7), scale=lambda k: (1, 1) if 0.04 < k < 0.96 else (0.92, 0.85))
        bag.stitches([pts[i] + nrm[i] * 0.77 for i in wrap], [nrm[i] for i in wrap], "leather thread")
        for x in (-X, X):
            for d in (18.6, 21.4):
                bag.stud(body.at(0.5 + x / L, v_at(d), 0.92), body.normal(0.5 + x / L, v_at(d)), 0.45)

    # Luggage tag.
    hang = body.at(0.5 - X / L, 23.2 / G, 1.15)
    face = lambda x, z: V((-X - 1.0 + x + 0.16 * (z - 20), min(hang.y - 0.55, body.at(0.5 + (-X - 1 + x) / L, max(0.05, (z + 2) / G), 1.0).y) - 0.25, z))
    bag.cord("hem", spline([hang + V((1.9, -0.1, 0.5)), hang + V((0.4, -0.7, 0.9)), face(0.2, 18.9), face(0, 18.1)], 6), 0.2)
    tag = [face(0, 18.6 - 8.2 * k / 10) for k in range(11)]
    bag.strap("hem", tag, [V((0, -1, 0.06)).normalized()] * 11, 4.6, 0.3, scale=lambda k: (0.55 + 0.45 * smooth(0, 0.22, k), 1))
    bag.strap("lining", tag[3:10], [V((0, -1, 0.06)).normalized()] * 7, 3.0, 0.42, None)
    bag.lathe("metal", tag[1] + V((0, -0.14, 0)), (0, -1, 0), [(0.2, 0), (0.24, 0.1), (0.42, 0.07), (0.44, 0)], 16)
    return bag


def quilted():
    """Small quilted bag: padded diamonds, turn lock, chain laced with leather."""
    bag = Bag("quilted")
    ring = Ring(12.6, 3.9, 4.5)
    G, CELL, H = 64.0, 4.0, 16.0
    TOTAL = 20.0

    def puff(s, z):
        a, b = abs(sin(pi * (s + z) / CELL)), abs(sin(pi * (s - z) / CELL))
        fine = 1 + 0.10 * sin(2.3 * s + 1.1 * z) * sin(1.7 * z - 0.9 * s)
        return 0.62 * (a * b) ** 0.42 * fine

    def wall(u, v):
        x, y = ring(u)
        s = v * TOTAL
        if s < 1.5:
            a = s / 1.5 * pi / 2
            return x * (1 - 0.07 * (1 - sin(a))), y * (1 - 0.24 * (1 - sin(a))), 1.0 * (1 - cos(a))
        if s < H:
            k = smooth(6, H, s)
            return x, y * (1 - 0.16 * k), s - 0.5
        a = (s - H) / (TOTAL - H) * pi / 2
        return x * (1 - 0.10 * (1 - cos(a))), y * 0.84 * cos(a) ** 0.9, 15.5 + 1.0 * sin(a)

    body = Sheet(wall, 320, 100, wrap=True)
    fade = lambda v: smooth(0.01, 0.09, v) * (1 - smooth(0.78, 0.86, v))
    body.push(lambda u, v: puff((u - 0.25) * G, v * TOTAL) * fade(v))
    bag.sheet(body, "fabric", around(G, 9, TOTAL))
    disc(bag, "fabric", [(p.x, p.y) for p in body.p[0]], 0.0, False)
    for lean in (1, -1):
        for k in range(16):
            for v0, v1 in ((0.08, 0.3), (0.3, 0.55), (0.55, 0.78)):
                line = [(0.25 + (k * CELL - lean * v * TOTAL) / G, v) for v in (v0 + (v1 - v0) * i / 10 for i in range(11))]
                bag.stitches([body.at(u, v, 0.07) for u, v in line], [body.normal(u, v) for u, v in line], length=0.42, gap=0.2, radius=0.045)

    # Quilted flap.
    side = [V((0, y, z)) for y, z in ((4.35, 11.5), (4.35, 14.2), (3.5, 16.6), (1.0, 17.5), (-1.6, 17.5), (-3.9, 16.5), (-4.85, 14.0), (-5.05, 10.5), (-5.05, 6.2))]
    fold = Along(spline(side, 12))
    L = fold.length
    R = 5.5

    def half_at(left):
        return 12.5 - (R - math.sqrt(max(0, R * R - (R - left) ** 2)) if left < R else 0)

    def flap_at(u, v):
        d = (1 - v) * L
        p, _ = fold(d)
        t = (fold(min(L, d + 0.25))[0] - fold(max(0, d - 0.25))[0]).normalized()
        x = (2 * u - 1) * half_at(v * L)
        return V((x, p.y, p.z)) - V((0, t.z, -t.y)) * 0.9 * abs(x / 12.5) ** 5

    flap = Sheet(flap_at, 130, 104)
    across = lambda u, v: (2 * u - 1) * half_at(v * L)
    def border(u, v):
        x, z = across(u, v), v * L
        return min(1, max(0, min(half_at(z) - abs(x), z * 0.9)) / 0.9)
    flap.push(lambda u, v: puff(across(u, v), v * L) * smooth(0.35, 1, border(u, v)) * (1 - smooth(0.9, 0.99, v)))
    bag.sheet(flap, "hem", lambda u, v, m: (across(u, v), v * L - 9), 0.3)
    for lean in (1, -1):
        for k in range(-9, 10):
            run = []
            for i in range(121):
                z = 0.5 + (L * 0.93 - 0.5) * i / 120
                x = k * CELL - lean * z
                if abs(x) < half_at(z) - 0.75:
                    u = 0.5 + x / (2 * half_at(z))
                    run.append((flap.at(u, z / L, 0.03), flap.normal(u, z / L)))
            if len(run) > 6:
                bag.stitches([p for p, _ in run], [n for _, n in run], length=0.42, gap=0.2, radius=0.045)
    rim = [(0, 1 - 0.99 * k / 60) for k in range(61)] + [(k / 50, 0) for k in range(1, 50)] + [(1, 0.99 * k / 60 + 0.01) for k in range(60)]
    bag.cord("lining", [flap.at(u, v, -0.1) for u, v in rim], 0.27)

    # Turn lock on a leather patch.
    c = flap.at(0.5, 0.155, 0.35)
    c.y = min(c.y, -5.75)
    facing = V((0, -1, 0))
    bag.sweep("lining", [c + V((0, 0, h)) for h in (1.5, 0.8, 0, -0.8, -1.5)], [facing] * 5, flat(4.6, 0.3), scale=lambda k: (0.72 + 0.28 * sin(pi * k), 1))
    oval = [(1.55 * cos(a), 0.95 * sin(a)) for a in (2 * pi * k / 32 for k in range(32))]
    for grow, lift in ((1.0, 0.18), (0.72, 0.3)):
        verts = [c + V((x * grow, -lift, z * grow)) for x, z in oval] + [c + V((x * grow * 1.08, -lift + 0.14, z * grow * 1.08)) for x, z in oval] + [c + V((0, -lift - 0.03, 0))]
        m = len(oval)
        bag.add("metal", verts, [(64, k, (k + 1) % m) for k in range(m)] + [(m + k, m + (k + 1) % m, (k + 1) % m, k) for k in range(m)])
    bag.cord("metal", [c + V((0, -0.3, 0)), c + V((0, -0.9, 0))], 0.25, sides=12)
    bag.sweep("metal", [c + V((0, -0.95, h)) for h in (0.8, 0.6, 0, -0.6, -0.8)], [facing] * 5, flat(0.62, 0.34, 0.14), scale=lambda k: (0.6 + 0.4 * sin(pi * k) ** 0.4, 1))

    # Side tabs and the laced chain.
    for s in (-1, 1):
        u = 0.0 if s < 0 else 0.5
        pts = [V((s * (13.55 + (0.12 if k % 7 else 0)), 0, 9.5 + 0.9 * k)) for k in range(8)]
        bag.strap("lining", pts, [V((s, 0, 0))] * 8, 2.2, 0.3)
        bag.stud(pts[2] + V((s * 0.15, 0, 0)), (s, 0, 0), 0.4)
        bag.loop(pts[-1] + V((s * 0.1, 0, 0.7)), (0, 1, 0), (s * 0.15, 0, 1), circle(1.15), 0.2)
    path = spline([V((-13.8, 0, 17.6)), V((-14.2, 0, 22)), V((-13.3, 0.4, 28.5)), V((-10.6, 0.8, 35)), V((-5.9, 1.1, 39.2)), V((0, 1.2, 40.6)), V((5.9, 1.1, 39.2)), V((10.6, 0.8, 35)), V((13.3, 0.4, 28.5)), V((14.2, 0, 22)), V((13.8, 0, 17.6))], 12)
    nrm = [V((p.x, 0, max(0, p.z - 24) * 0.7)).normalized() for p in path]
    chain = Along(path, nrm)
    PAD, PITCH = 15.0, 1.42
    mid = chain.length / 2
    reach = mid - PAD / 2
    count = round(reach / PITCH)
    link = rounded(1.45, 2.1, 0.7, 4)
    for sidewise in (0, 1):
        for k in range(count):
            d = (k + 0.5) * reach / count
            if sidewise:
                d = chain.length - d
            p, n = chain(d)
            t = (chain(min(chain.length, d + 0.3))[0] - chain(max(0, d - 0.3))[0]).normalized()
            w = t.cross(n)
            tilt = 0.62 if k % 2 else -0.62
            bag.loop(p, w * cos(tilt) + n * sin(tilt), t, link, 0.17)
        ends = (0, reach + 0.6) if not sidewise else (mid + PAD / 2 - 0.6, chain.length)
        pts, ns = chain.cut(*ends, count * 6)
        bag.sweep("leather", [p + n * 0.24 * sin(pi * k / 6) for k, (p, n) in enumerate(zip(pts, ns))], ns, flat(0.62, 0.2))
    pts, ns = chain.cut(mid - PAD / 2, mid + PAD / 2, 40)
    bag.strap("leather", pts, ns, 3.0, 0.42, scale=lambda k: (0.38 + 0.62 * smooth(0, 0.16, min(k, 1 - k)), 1))
    return bag


def moon():
    """Half-moon shoulder bag: curved gusset, gathered top, piping, big rings, tassel."""
    bag = Bag("moon")
    SWEEP = math.radians(97)
    outer = lambda s: V((18.2 * sin(SWEEP * s), 0, 18.5 - 18.5 * cos(SWEEP * s)))
    inner = lambda s: V((14.6 * sin(pi / 2 * s), 0, 21.8 - 9.6 * cos(pi / 2 * s) ** 1.15))
    thick = lambda s: 0.75 + 3.3 * max(0, 1 - abs(s) ** 2.6) ** 0.8

    def face(front):
        def place(u, v):
            s = (2 * u - 1) * (1 if front else -1)
            p = outer(s).lerp(inner(s), v)
            lens = max(0, 1 - abs(s) ** 4)
            y = thick(s) * (1 - v) + 0.75 * v + 1.9 * lens * sin(pi * min(1, v * 1.02)) ** 0.75
            # Gathers that open out from the zip.
            pleat = 0.42 * smooth(0.45, 1, v) * (1 - smooth(0.5, 0.72, abs(s))) * cos(2 * pi * 9 * s)
            y += pleat * (1 - 0.55 * smooth(0.9, 1, v))
            return V((p.x, -y if front else y, p.z))
        return place

    faces = []
    for front in (True, False):
        place = face(front)
        f = Sheet(place, 170, 54)
        f.wrinkle(lambda u, v, p: u < 0.01 or u > 0.99 or v < 0.11 or v > 0.95, extra=0.028, pressure=0.16, gravity=0.3, bending=2.5, seed=6 if front else 8, bump=0.05)
        bag.sheet(f, "fabric", lambda u, v, m: (place(u, v).x * (1 if front else -1), place(u, v).z - 9))
        faces.append(f)
        edge = [f.at(k / 170, 0, 0.05) for k in range(171)]
        bag.cord("hem", edge, 0.42)
        row = [(0.02 + 0.96 * k / 120, 0.035) for k in range(121)]
        bag.stitches([f.at(u, v, 0.02) for u, v in row], [f.normal(u, v) for u, v in row])
        row = [(0.06 + 0.88 * k / 120, 0.93) for k in range(121)]
        bag.stitches([f.at(u, v, 0.02) for u, v in row], [f.normal(u, v) for u, v in row])

    # Gusset under the bag, a little hollow between its two seams.
    def under(u, v):
        s = 2 * u - 1
        w = thick(s)
        a = outer(s)
        inward = (V((0, 0, 14)) - a).normalized()
        return V((a.x, w * (1 - 2 * v), a.z)) + inward * (0.35 - 0.45 * sin(pi * v)) * 1.0
    gusset = Sheet(under, 150, 18)
    bag.sheet(gusset, "lining", lambda u, v, m: ((2 * u - 1) * 31, (v - 0.5) * 2 * thick(2 * u - 1)))

    # Zip along the curved top.
    row = [-0.86 + 1.72 * k / 80 for k in range(81)]
    pts = [inner(s) + V((0, 0, 0.12)) for s in row]
    nrm = []
    for k in range(81):
        t = (pts[min(k + 1, 80)] - pts[max(k - 1, 0)]).normalized()
        nrm.append(V((-t.z, 0, t.x)))
    p, t, n = bag.zipper(pts, nrm, 2.0, 0.24)
    pull = spline([p, p + V((-0.3, -1.0, 0.15)), p + V((-0.5, -2.0, -1.0)), p + V((-0.6, -3.3, -2.6)), p + V((-0.65, -3.75, -4.4))], 5)
    bag.strap("hem", pull, [V((0, -1, 0.5)).normalized()] * len(pull), 1.0, 0.24, None)

    # Leather ends folded through big rings, then the wide strap.
    rings = []
    for s in (-1, 1):
        tip = (outer(s) + inner(s)) / 2
        way = V((s * 0.18, 0, 1)).normalized()
        out = V((1, 0, -s * 0.18 * 1)).normalized()
        low, high = tip - way * 4.6, tip + way * 2.2
        pts = [low + V((0, -1.75, 0)), low.lerp(high, 0.4) + V((0, -1.5, 0)), low.lerp(high, 0.8) + V((0, -1.0, 0)), high + V((0, -0.3, 0)), high + V((0, 0.3, 0)), low.lerp(high, 0.8) + V((0, 1.0, 0)), low.lerp(high, 0.4) + V((0, 1.5, 0)), low + V((0, 1.75, 0))]
        loop = spline(pts, 6)
        ns = []
        for k, q in enumerate(loop):
            along = (loop[min(k + 1, len(loop) - 1)] - loop[max(k - 1, 0)]).normalized()
            ns.append(out.cross(along) * -1)
        if ns[2].y > 0:
            ns = [-q for q in ns]
        bag.strap("hem", loop, ns, 4.3, 0.34)
        for y in (-1, 1):
            bag.stud(low.lerp(high, 0.16) + V((0, y * 1.95, 0)), (0, y, 0), 0.45)
        centre = high + way * 1.35
        bag.loop(centre, out, way, circle(2.05, 36), 0.27)
        rings.append(centre + way * 1.9)
    a, b = rings
    lift = [V((a.x - 0.5, 0, a.z + 4)), V((-15.6, 0.3, a.z + 10)), V((-11.2, 0.7, a.z + 16.6)), V((-5.5, 1.0, a.z + 20.2)), V((0, 1.1, a.z + 21.2))]
    path = spline([a] + lift + [V((-q.x, q.y, q.z)) for q in lift[-2::-1]] + [b], 12)
    ns = [V((q.x, 0, max(0, q.z - a.z - 3) * 0.75)).normalized() for q in path]
    bag.strap("leather", path, ns, 4.6, 0.44, scale=lambda k: (0.55 + 0.45 * smooth(0.02, 0.3, min(k, 1 - k)), 1))
    for end in (0, -1):
        # Folded ends with a keeper.
        i = 3 if end == 0 else len(path) - 4
        t = (path[i + 1] - path[i - 1]).normalized()
        bag.sweep("leather", [path[i] - t * 0.5, path[i] + t * 0.5], [ns[i]] * 2, flat(3.1, 0.9, 0.2))
        bag.loop(path[0 if end == 0 else -1], (0, 1, 0), t, rounded(2.9, 0.8, 0.35, 3), 0.17, "leather")

    # Tassel on the right-hand ring.
    hook = b - V((0, 0, 3.7)) + V((-1.0, -1.4, 0))
    bag.cord("hem", spline([hook + V((0, 1.4, 0.3)), hook + V((0, 0.2, 0.2)), hook + V((0.1, -1.4, -1.6)), hook + V((0.2, -1.9, -3.6))], 6), 0.17)
    tassel(bag, "hem", hook + V((0.2, -1.9, -3.5)), 7.5, 0.95, 17, 7)
    return bag


BAGS = {f.__name__: f for f in (bucket, backpack, weekender, quilted, moon)}
