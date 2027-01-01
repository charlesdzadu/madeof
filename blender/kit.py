"""Parts shared by the five newer bags: cloth, straps, thread and metal.

Working units are centimetres; Blender meshes are in metres. The front faces -Y.
Every sheet has u to the right and v upwards as seen from outside, so prints are
never mirrored. Texture coordinates count in 20 cm tiles.
"""

import math
import random

import bpy
from mathutils import Vector

CM = 0.01
TILE = 20.0
V = Vector
SLOTS = ("fabric", "hem", "leather", "lining", "cotton thread", "leather thread", "metal", "zip")


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def spow(x, p):
    return math.copysign(abs(x) ** p, x)


def spline(points, per=10):
    p = [points[0] * 2 - points[1]] + list(points) + [points[-1] * 2 - points[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1 : i + 3]
        for k in range(per):
            t = k / per
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    return out + [points[-1].copy()]


def lengths(points):
    run = [0.0]
    for a, b in zip(points, points[1:]):
        run.append(run[-1] + (b - a).length)
    return run


class Along:
    """A path that can be read at any distance."""

    def __init__(self, points, normals=None):
        self.points, self.normals = points, normals or [V((0, -1, 0))] * len(points)
        self.run = lengths(points)
        self.length = self.run[-1]

    def __call__(self, d):
        k = next((n for n in range(1, len(self.run)) if self.run[n] >= d), len(self.run) - 1)
        u = (d - self.run[k - 1]) / max(1e-6, self.run[k] - self.run[k - 1])
        return self.points[k - 1].lerp(self.points[k], u), self.normals[k - 1].lerp(self.normals[k], u).normalized()

    def cut(self, a, b, count):
        pairs = [self(a + (b - a) * i / count) for i in range(count + 1)]
        return [p for p, _ in pairs], [n for _, n in pairs]


class Ring:
    """A rounded outline read by distance: left side, front, right side, back."""

    def __init__(self, w, d, n, count=1440):
        self.pts = []
        for i in range(count + 1):
            a = math.pi + 2 * math.pi * i / count
            self.pts.append((w * spow(math.cos(a), 2 / n), d * spow(math.sin(a), 2 / n)))
        run = [0.0]
        for a, b in zip(self.pts, self.pts[1:]):
            run.append(run[-1] + math.dist(a, b))
        self.run, self.girth, self.last = run, run[-1], 0

    def __call__(self, u):
        d = (u % 1.0) * self.girth
        lo, hi = 0, len(self.run) - 1
        while hi - lo > 1:
            mid = (lo + hi) // 2
            lo, hi = (mid, hi) if self.run[mid] <= d else (lo, mid)
        k = (d - self.run[lo]) / max(1e-9, self.run[hi] - self.run[lo])
        (ax, ay), (bx, by) = self.pts[lo], self.pts[hi]
        return ax + (bx - ax) * k, ay + (by - ay) * k


class Sheet:
    """A panel made of a grid of points. `wrap` closes it in u."""

    def __init__(self, place, nu, nv, wrap=False):
        self.nu, self.nv, self.wrap = nu, nv, wrap
        self.cols = nu if wrap else nu + 1
        self.p = [[V(place(i / nu, j / nv)) for i in range(self.cols)] for j in range(nv + 1)]
        self.refresh()

    def get(self, i, j):
        return self.p[j][i % self.nu if self.wrap else min(max(i, 0), self.nu)]

    def refresh(self):
        self.n = []
        for j in range(self.nv + 1):
            row = []
            for i in range(self.cols):
                du = self.get(i + 1, j) - self.get(i - 1, j)
                dv = self.p[min(j + 1, self.nv)][i] - self.p[max(j - 1, 0)][i]
                n = du.cross(dv)
                row.append(n.normalized() if n.length > 1e-9 else None)
            known = next((n for n in row if n), V((0, 0, 1)))
            self.n.append([n or known for n in row])

    def push(self, amount):
        """Moves each point along its normal by amount(u, v) centimetres."""
        for j in range(self.nv + 1):
            for i in range(self.cols):
                self.p[j][i] = self.p[j][i] + self.n[j][i] * amount(i / self.nu, j / self.nv)
        self.refresh()

    def _mix(self, rows, u, v):
        x, y = u * self.nu, min(max(v, 0), 1) * self.nv
        x = x % self.nu if self.wrap else min(max(x, 0), self.nu)
        a = int(x) if self.wrap else min(int(x), self.nu - 1)
        b = min(int(y), self.nv - 1)
        s, t = x - a, y - b
        c = (a + 1) % self.nu if self.wrap else a + 1
        return (rows[b][a] * (1 - s) + rows[b][c] * s) * (1 - t) + (rows[b + 1][a] * (1 - s) + rows[b + 1][c] * s) * t

    def normal(self, u, v):
        return self._mix(self.n, u, v).normalized()

    def at(self, u, v, off=0.0):
        return self._mix(self.p, u, v) + self.normal(u, v) * off

    def line(self, corners, off=0.0, step=0.4):
        """A line over the surface through (u, v) corners."""
        pts, nrm = [], []
        for (u0, v0), (u1, v1) in zip(corners, corners[1:]):
            count = max(2, round(sum((self.at(u0 + (u1 - u0) * k / 8, v0 + (v1 - v0) * k / 8) - self.at(u0 + (u1 - u0) * (k + 1) / 8, v0 + (v1 - v0) * (k + 1) / 8)).length for k in range(8)) / step))
            for k in range(count + 1):
                if k == 0 and pts:
                    continue
                u, v = u0 + (u1 - u0) * k / count, v0 + (v1 - v0) * k / count
                pts.append(self.at(u, v, off))
                nrm.append(self.normal(u, v))
        return pts, nrm

    def wrinkle(self, pinned, extra=0.03, pressure=0.1, gravity=0.3, frames=45, bending=1.2, seed=3, bump=0.06):
        """Real cloth folds: gives the panel spare fabric, pins its seams and lets it settle."""
        rng = random.Random(seed)
        waves = [(rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), rng.uniform(0, 6.28)) for _ in range(9)]
        verts, pins = [], []
        for j in range(self.nv + 1):
            for i in range(self.cols):
                p = self.p[j][i]
                held = pinned(i / self.nu, j / self.nv, p)
                if held:
                    pins.append(len(verts))
                else:
                    p = p + self.n[j][i] * bump * sum(math.sin(a * p.x + b * p.y + c * p.z + d) for a, b, c, d in waves)
                verts.append(p * CM)
        faces = [
            (j * self.cols + i, j * self.cols + (i + 1) % self.cols, (j + 1) * self.cols + (i + 1) % self.cols, (j + 1) * self.cols + i)
            for j in range(self.nv) for i in range(self.nu)
        ]
        scene = bpy.context.scene
        mesh = bpy.data.meshes.new("cloth")
        mesh.from_pydata(verts, [], faces)
        ob = bpy.data.objects.new("cloth", mesh)
        scene.collection.objects.link(ob)
        ob.vertex_groups.new(name="Pin").add(pins, 1.0, "REPLACE")
        mod = ob.modifiers.new("Cloth", "CLOTH")
        c = mod.settings
        c.quality, c.mass, c.air_damping = 8, 0.01, 2.0
        c.effector_weights.gravity = gravity
        c.tension_stiffness = c.compression_stiffness = 80
        c.shear_stiffness, c.bending_stiffness, c.bending_damping = 40, bending, 0.6
        c.tension_damping = c.compression_damping = c.shear_damping = 12
        c.vertex_group_mass, c.pin_stiffness = "Pin", 5
        c.shrink_min = -extra
        c.use_pressure, c.uniform_pressure_force = True, pressure
        mod.collision_settings.use_collision = False
        mod.point_cache.frame_start, mod.point_cache.frame_end = 1, frames
        scene.frame_start, scene.frame_end = 1, frames
        for f in range(1, frames + 1):
            scene.frame_set(f)
        done = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices
        for n, v in enumerate(done):
            self.p[n // self.cols][n % self.cols] = v.co / CM
        bpy.data.objects.remove(ob, do_unlink=True)
        self.refresh()
        return self


class Bag:
    """Collects geometry per material."""

    def __init__(self, name):
        self.name = name
        self.parts = {slot: ([], [], []) for slot in SLOTS}

    def add(self, slot, verts, faces, uvs=None):
        V0, F0, T0 = self.parts[slot]
        base = len(V0)
        V0 += verts
        F0 += [tuple(base + i for i in f) for f in faces]
        T0 += uvs or [(0.0, 0.0)] * sum(len(f) for f in faces)

    def sheet(self, s, slot, uv, thick=0.0, inner=None, off=0.0):
        """`uv(u, v, middle)` gives centimetres; `middle` is the u of the face, for seams."""
        cols, nv = s.cols, s.nv
        outer = [s.p[j][i] + s.n[j][i] * off for j in range(nv + 1) for i in range(cols)]
        faces, tex = [], []
        for j in range(nv):
            for i in range(s.nu):
                k = (i + 1) % cols
                faces.append((j * cols + i, j * cols + k, (j + 1) * cols + k, (j + 1) * cols + i))
                for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                    x, y = uv(a / s.nu, b / nv, (i + 0.5) / s.nu)
                    tex.append((x / TILE + 0.5, y / TILE + 0.5))
        self.add(slot, outer, faces, tex)
        if not thick:
            return
        back = [s.p[j][i] + s.n[j][i] * (off - thick) for j in range(nv + 1) for i in range(cols)]
        behind = [(1 - x, y) for x, y in tex]  # reads the right way round from behind
        self.add(inner or slot, back, [tuple(reversed(f)) for f in faces], [t for n in range(len(faces)) for t in reversed(behind[n * 4 : n * 4 + 4])])
        # The cut edge, slightly rounded.
        loops = [[(i, 0) for i in range(cols)][:: -1], [(i, nv) for i in range(cols)]]
        closed = s.wrap
        if not closed:
            loops = [[(i, 0) for i in range(cols)] + [(cols - 1, j) for j in range(1, nv + 1)] + [(i, nv) for i in range(cols - 2, -1, -1)] + [(0, j) for j in range(nv - 1, 0, -1)]]
            loops[0].reverse()
            closed = True
        for loop in loops:
            m = len(loop)
            centre = lambda i, j: (i, j)
            ring = []
            for k, (i, j) in enumerate(loop):
                a, b = loop[k - 1], loop[(k + 1) % m]
                along = s.p[b[1]][b[0]] - s.p[a[1]][a[0]]
                n = s.n[j][i]
                out = (n.cross(along) if along.length > 1e-9 else V((0, 0, 0)))
                out = out.normalized() if out.length > 1e-9 else out
                p = s.p[j][i]
                ring.append([p + n * off, p + n * (off - thick * 0.25) + out * thick * 0.35, p + n * (off - thick * 0.75) + out * thick * 0.35, p + n * (off - thick)])
            verts = [q for r in ring for q in r]
            faces = [(k * 4 + c, k * 4 + c + 1, ((k + 1) % m) * 4 + c + 1, ((k + 1) % m) * 4 + c) for k in range(m) for c in range(3)]
            self.add(slot, verts, faces, [(0.5, 0.5)] * (len(faces) * 4))

    def sweep(self, slot, pts, nrm, profile, closed=False, scale=None, caps=True):
        """Pushes an outline along a path. The outline is (across, out) in centimetres."""
        m, count = len(profile), len(pts)
        around = [0.0]
        for k in range(m):
            around.append(around[-1] + math.dist(profile[k], profile[(k + 1) % m]))
        verts, faces, uvs = [], [], []
        run = lengths(pts) + [0]
        run[-1] = run[-2] + (pts[0] - pts[-1]).length
        for i, p in enumerate(pts):
            a = pts[(i - 1) % count] if closed else pts[max(i - 1, 0)]
            b = pts[(i + 1) % count] if closed else pts[min(i + 1, count - 1)]
            t = (b - a).normalized()
            n = nrm[i] - t * nrm[i].dot(t)
            n = n.normalized() if n.length > 1e-6 else t.orthogonal().normalized()
            across = t.cross(n)
            kx, ky = scale(i / max(1, count - 1)) if scale else (1, 1)
            verts += [p + across * x * kx + n * y * ky for x, y in profile]
        for i in range(count if closed else count - 1):
            j = (i + 1) % count
            for k in range(m):
                q = (k + 1) % m
                faces.append((i * m + k, j * m + k, j * m + q, i * m + q))
                uvs += [(0.5 - around[c] / TILE, run[d] / TILE) for c, d in ((k, i), (k, i + 1), (k + 1, i + 1), (k + 1, i))]
        if not closed and caps:
            faces += [tuple(range(m)), tuple(reversed(range((count - 1) * m, count * m)))]
            uvs += [(0, 0)] * (2 * m)
        self.add(slot, verts, faces, uvs)

    def strap(self, slot, pts, nrm, width, thick=0.3, thread="leather thread", inset=0.28, scale=None, closed=False):
        self.sweep(slot, pts, nrm, flat(width, thick), closed, scale)
        if not thread:
            return
        for side in (-1, 1):
            edge = []
            for i, p in enumerate(pts):
                t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
                n = (nrm[i] - t * nrm[i].dot(t)).normalized()
                k = scale(i / (len(pts) - 1))[0] if scale else 1
                edge.append(p + t.cross(n) * side * (width / 2 * k - inset) + n * (thick / 2 + 0.01))
            self.stitches(edge, nrm, thread)

    def cord(self, slot, pts, radius, closed=False, sides=8, scale=None):
        """A round cord. Its frame is carried along the path, so it never twists."""
        n = (pts[1] - pts[0]).orthogonal().normalized()
        nrm = []
        for i in range(len(pts)):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            n = (n - t * n.dot(t)).normalized()
            nrm.append(n)
        self.sweep(slot, pts, nrm, [(radius * math.cos(2 * math.pi * k / sides), radius * math.sin(2 * math.pi * k / sides)) for k in range(sides)], closed, scale)

    def stitches(self, pts, nrm, slot="cotton thread", length=0.34, gap=0.15, radius=0.05):
        path = Along(pts, nrm)
        count = max(1, round(path.length / (length + gap)))
        pitch = path.length / count
        verts, faces = [], []
        sides = 5
        for s in range(count):
            a, na = path(s * pitch + gap / 2)
            b, nb = path((s + 1) * pitch - gap / 2)
            axis = b - a
            if axis.length < 1e-4:
                continue
            side = axis.cross(na + nb).normalized()
            up = side.cross(axis.normalized())
            base = len(verts)
            for i, (swell, lift) in enumerate(((0.4, -0.5), (1.0, 0.3), (1.0, 0.3), (0.4, -0.5))):
                c = a + axis * [0, 0.25, 0.75, 1][i] + up * lift * radius
                for k in range(sides):
                    ang = 2 * math.pi * k / sides
                    verts.append(c + side * math.cos(ang) * swell * radius + up * math.sin(ang) * swell * radius)
            for i in range(3):
                for k in range(sides):
                    q = (k + 1) % sides
                    faces.append((base + i * sides + k, base + (i + 1) * sides + k, base + (i + 1) * sides + q, base + i * sides + q))
        self.add(slot, verts, faces)

    def box_stitch(self, surface, u, v, du, dv, off):
        """The box and cross that hold a strap end."""
        a, b, c, d = (u - du, v - dv), (u + du, v - dv), (u + du, v + dv), (u - du, v + dv)
        for p, q in ((a, b), (c, d), (a, c), (b, d)):
            self.stitches(*surface.line([p, q], off), "leather thread")

    # Metal

    def lathe(self, slot, centre, axis, profile, sides=20):
        """Turns (radius, height) pairs around an axis."""
        axis = V(axis).normalized()
        x = axis.orthogonal().normalized()
        y = axis.cross(x)
        verts = [V(centre) + axis * h + (x * math.cos(2 * math.pi * k / sides) + y * math.sin(2 * math.pi * k / sides)) * r for r, h in profile for k in range(sides)]
        faces = [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for i in range(len(profile) - 1) for k in range(sides)]
        self.add(slot, verts, faces)

    def stud(self, centre, axis, r=0.42, slot="metal"):
        self.lathe(slot, centre, axis, [(r, -0.1), (r, 0.08), (r * 0.9, 0.17), (r * 0.5, 0.25), (0.001, 0.27)])

    def eyelet(self, centre, axis, r=0.5):
        self.lathe("metal", centre, axis, [(r * 0.62, -0.25), (r * 0.62, 0.05), (r * 0.75, 0.16), (r * 1.0, 0.14), (r * 1.2, 0.02), (r * 1.2, -0.12)])

    def loop(self, centre, across, up, outline, wire=0.2, slot="metal"):
        """A closed wire shape. `outline` is a list of (across, up)."""
        across, up = V(across).normalized(), V(up).normalized()
        pts = [V(centre) + across * a + up * b for a, b in outline]
        self.sweep(slot, pts, [across.cross(up)] * len(pts), [(wire * math.cos(k * math.pi / 4), wire * math.sin(k * math.pi / 4)) for k in range(8)], closed=True)

    def buckle(self, centre, across, up, w, h, wire=0.2):
        """Frame and pin."""
        self.loop(centre, across, up, rounded(w, h, 0.5), wire)
        across, up = V(across).normalized(), V(up).normalized()
        out = across.cross(up)
        if out.y > 0 and abs(out.y) > 0.3:
            out = -out
        c = V(centre)
        pin = [c + up * (h / 2) + out * 0.1, c + out * 0.34 + up * (h / 4), c + out * 0.32 - up * (h / 4), c - up * (h / 2 + 0.1) + out * 0.25]
        self.cord("metal", spline(pin, 5), wire * 0.7)

    def zipper(self, pts, nrm, width=2.2, pull=0.12):
        """Tape, teeth, slider and a leather pull."""
        self.sweep("zip", pts, nrm, flat(width, 0.1))
        path = Along(pts, nrm)
        count = int(path.length / 0.3)
        verts, faces = [], []
        for k in range(count):
            p, n = path((k + 0.5) * path.length / count)
            q, _ = path(min(path.length, (k + 0.5) * path.length / count + 0.05))
            t = (q - p).normalized()
            side = t.cross(n) * (1 if k % 2 else -1)
            base = len(verts)
            c = p + side * 0.13 + n * 0.1
            for z in (-1, 1):
                for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    verts.append(c + t * a * 0.1 + side * b * 0.19 + n * z * (0.08 if z > 0 else 0.06))
            faces += [tuple(base + i for i in f) for f in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))]
        self.add("metal", verts, faces)
        p, n = path(path.length * pull)
        q, _ = path(path.length * pull + 0.4)
        t = (q - p).normalized()
        slide = [p + t * a + n * 0.28 for a in (-0.55, -0.2, 0.2, 0.55)]
        self.sweep("metal", slide, [n] * 4, flat(0.95, 0.34), scale=lambda k: (0.75 + 0.5 * k, 1))
        return p + n * 0.5, t, n


def flat(width, thick, r=None):
    """Rounded strap outline."""
    w, h = width / 2, thick / 2
    r = min(h * 0.75, 0.12) if r is None else r
    out = []
    for cx, cy, a0 in ((w - r, h - r, 0), (-w + r, h - r, 90), (-w + r, -h + r, 180), (w - r, -h + r, 270)):
        for k in range(3):
            a = math.radians(a0 + 45 * k)
            out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return out


def rounded(w, h, r, per=5):
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(per + 1):
            a = math.radians(a0 + 90 * k / per)
            out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return out


def circle(r, count=28):
    return [(r * math.cos(2 * math.pi * k / count), r * math.sin(2 * math.pi * k / count)) for k in range(count)]


def dee(w, h, per=12):
    """D-ring: straight on top, round below."""
    return [(w / 2 * math.cos(math.pi * (1 + k / per)), h * math.sin(math.pi * (1 + k / per))) for k in range(per + 1)] + [(w / 2, 0.25), (w / 4, 0.4), (-w / 4, 0.4), (-w / 2, 0.25)]


def tassel(bag, slot, top, length=6.0, r=0.75, strips=13, seed=1):
    """A leather cap with cut strips, hanging straight down."""
    rng = random.Random(seed)
    top = V(top)
    bag.lathe(slot, top, (0, 0, -1), [(0.001, -0.15), (r * 0.5, -0.1), (r * 0.8, 0.15), (r * 0.85, 1.5), (r * 0.72, 1.62)], 16)
    bag.lathe("metal", top + V((0, 0, -1.15)), (0, 0, -1), [(r * 0.86, -0.16), (r * 1.0, -0.12), (r * 1.0, 0.12), (r * 0.86, 0.16)], 18)
    for ring, count in ((0.72, strips), (0.38, strips // 2)):
        for k in range(count):
            a = 2 * math.pi * (k + rng.random() * 0.4) / count
            out = V((math.cos(a), math.sin(a), 0))
            flare = rng.uniform(1.15, 1.6)
            pts = [top + out * r * ring * (1 + (flare - 1) * t) + V((0, 0, -1.4 - (length - 1.4) * t * rng.uniform(0.97, 1.0))) for t in (0, 0.25, 0.5, 0.75, 1)]
            bag.sweep(slot, pts, [out] * 5, flat(0.34, 0.1, 0.03))


def disc(bag, slot, outline, z, up, rings=10, lift=0.0):
    """Fills a flat outline, facing up or down."""
    m = len(outline)
    verts = [V((x * k / rings, y * k / rings, z + lift * (1 - (k / rings) ** 2))) for k in range(1, rings + 1) for x, y in outline] + [V((0, 0, z + lift))]
    faces = []
    for i in range(m):
        q = (i + 1) % m
        faces.append((len(verts) - 1, i, q))
        faces += [(k * m + i, (k + 1) * m + i, (k + 1) * m + q, k * m + q) for k in range(rings - 1)]
    if not up:
        faces = [tuple(reversed(f)) for f in faces]
    way = 1 if up else -1  # reads the right way round from the side you see
    bag.add(slot, verts, faces, [(way * verts[i].x / TILE, verts[i].y / TILE) for f in faces for i in f])
