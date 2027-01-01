"""Step 2: hem, seams, thread and leather handles, fitted to the settled cloth."""

import math

import bpy
from mathutils import Vector

CM = 0.01


class Surface:
    """Looks up a point on the settled bag from its position on the flat pattern."""

    def __init__(self, mesh, cfg):
        self.cfg = cfg
        cols, rows = cfg["COLS"], cfg["ROWS"]
        self.co = [mesh.vertices[n].co.copy() for n in range(cols * (rows + 1))]
        self.no = [mesh.vertices[n].normal.copy() for n in range(cols * (rows + 1))]

    def _mix(self, data, s, z):
        cols, rows, step = self.cfg["COLS"], self.cfg["ROWS"], self.cfg["STEP"]
        i, j = (s / step) % cols, min(max(z / step, 0), rows - 1e-6)
        a, b = int(i), int(j)
        u, v = i - a, j - b
        g = lambda p, q: data[q * cols + p % cols]
        return (g(a, b) * (1 - u) + g(a + 1, b) * u) * (1 - v) + (g(a, b + 1) * (1 - u) + g(a + 1, b + 1) * u) * v

    def normal(self, s, z):
        return self._mix(self.no, s, z).normalized()

    def point(self, s, z, off=0.0):
        top = self.cfg["H"]
        p = self._mix(self.co, s, z) + self.normal(s, min(z, top)) * off * CM
        return p + Vector((0, 0, max(0, z - top) * CM))


def make(scene, name, verts, faces, material, uvs=None, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    if uvs:
        layer = mesh.uv_layers.new(name="Print")
        for loop, value in zip(layer.data, uvs):
            loop.uv = value
    mesh.polygons.foreach_set("use_smooth", [smooth] * len(mesh.polygons))
    mesh.materials.append(material)
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(ob)
    return ob


def print_uv(s, z, front, cfg):
    centre = cfg["GIRTH"] / 4 if front else 3 * cfg["GIRTH"] / 4
    return (s - centre) / cfg["TILE"] + 0.5, (z - 17.0) / cfg["TILE"] + 0.5


def hem(scene, surf, cfg, material, depth=2.8):
    """The top edge folded over: outside, across the top and down the inside."""
    top, cols, step = cfg["H"], cfg["COLS"], cfg["STEP"]
    low = top - depth
    path = [(low, 0.0), (low, 0.1), (low + 0.12, 0.15), (low + 0.9, 0.13), (low + 1.8, 0.13), (top - 0.25, 0.15),
            (top + 0.02, 0.08), (top + 0.1, -0.08), (top + 0.02, -0.25), (top - 0.3, -0.32), (low + 1, -0.3), (low, -0.28)]
    verts = [surf.point(i * step, z, off) for z, off in path for i in range(cols)]
    faces, uvs = [], []
    for j in range(len(path) - 1):
        for i in range(cols):
            k = (i + 1) % cols
            faces.append((j * cols + i, j * cols + k, (j + 1) * cols + k, (j + 1) * cols + i))
            front = i < cols // 2
            for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                uvs.append(print_uv(a * step, path[b][0], front, cfg))
    return make(scene, "Tote hem", verts, faces, material, uvs)


def crease_side_seams(mesh, cfg):
    cols, rows = cfg["COLS"], cfg["ROWS"]
    normals = [v.normal.copy() for v in mesh.vertices]
    for j in range(rows + 1):
        for seam in (0, cols // 2):
            for shift, depth in ((0, 0.16), (1, 0.03), (-1, 0.03)):
                n = j * cols + (seam + shift) % cols
                mesh.vertices[n].co -= normals[n] * depth * CM
    mesh.update()


class Thread:
    """Collects small rounded stitches into one mesh."""

    def __init__(self, radius=0.05):
        self.verts, self.faces, self.r = [], [], radius

    def stitch(self, a, b, normal):
        axis = b - a
        length = axis.length
        axis.normalize()
        side = axis.cross(normal).normalized()
        up = side.cross(axis)
        rings, sides = 5, 6
        start = len(self.verts)
        for i in range(rings):
            t = i / (rings - 1)
            swell = [0.35, 0.9, 1.0, 0.9, 0.35][i] * self.r * CM
            sink = [-0.6, 0.1, 0.35, 0.1, -0.6][i] * self.r * CM
            centre = a + axis * length * t + up * sink
            for k in range(sides):
                ang = 2 * math.pi * k / sides
                self.verts.append(centre + side * math.cos(ang) * swell + up * math.sin(ang) * swell)
        for i in range(rings - 1):
            for k in range(sides):
                q = (k + 1) % sides
                self.faces.append((start + i * sides + k, start + (i + 1) * sides + k, start + (i + 1) * sides + q, start + i * sides + q))

    def along(self, points, normals, length=0.32, gap=0.13):
        run = [0.0]
        for a, b in zip(points, points[1:]):
            run.append(run[-1] + (b - a).length / CM)

        def at(d):
            k = next((n for n in range(1, len(run)) if run[n] >= d), len(run) - 1)
            u = (d - run[k - 1]) / max(1e-6, run[k] - run[k - 1])
            return points[k - 1].lerp(points[k], u), normals[k - 1].lerp(normals[k], u).normalized()

        count = max(1, round(run[-1] / (length + gap)))
        pitch = run[-1] / count
        for n in range(count):
            a, na = at(n * pitch + gap / 2)
            b, nb = at((n + 1) * pitch - gap / 2)
            self.stitch(a, b, (na + nb).normalized())


def surface_line(surf, start, end, off, count=60):
    pts, nrm = [], []
    for i in range(count + 1):
        t = i / count
        s, z = start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t
        pts.append(surf.point(s, z, off))
        nrm.append(surf.normal(s, z))
    return pts, nrm


def _spline(points, per=10):
    out = []
    p = [points[0]] + points + [points[-1]]
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
        for k in range(per):
            t = k / per
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [points[-1]]


def strap(scene, surf, cfg, front, material, thread, lean, rise=15.5, width=2.5, thick=0.34):
    top = cfg["H"]
    mid = cfg["GIRTH"] * (0.25 if front else 0.75)
    ends = [mid - cfg["STRAP_X"], mid + cfg["STRAP_X"]]
    low = top - 6.6
    lift = 0.2 + thick / 2

    def leg(s):
        zs = [low + (top - low) * i / 8 for i in range(9)]
        return [(surf.point(s, z, lift), surf.normal(s, z)) for z in zs]

    left, right = leg(ends[0]), leg(ends[1])
    a, b = left[-1][0], right[-1][0]
    out = Vector((0, -1 if front else 1, 0))
    centre = (a + b) / 2
    half = (b - a) / 2
    arch = [(0.97, 0.22), (0.86, 0.5), (0.62, 0.78), (0.32, 0.95)]
    tilt = lambda h: out * lean * CM * h ** 1.5 + Vector((0, 0, rise * CM * h))
    rise_pts = [(centre - half * k + tilt(h), None) for k, h in arch]
    fall_pts = [(centre + half * k + tilt(h), None) for k, h in reversed(arch)]
    controls = left + rise_pts + [(centre + tilt(1.0), None)] + fall_pts + list(reversed(right))
    facing = (out + Vector((0, 0, -lean / rise * 0.9))).normalized()
    # Ease from the cloth's angle to the handle's own angle, so the leather bends without a kink.
    count = len(controls)
    normals = []
    for i, (_, n) in enumerate(controls):
        k = min(1.0, max(0.0, (min(i, count - 1 - i) - 2) / 7))
        k = k * k * (3 - 2 * k)
        normals.append(facing if n is None else n.lerp(facing, k).normalized())
    pts = _spline([p for p, _ in controls])
    nrm = [n.normalized() for n in _spline(normals)]
    # Relax the path where the leather leaves the bag. The stitched ends stay put.
    fixed = 45
    for _ in range(60):
        for line in (pts, nrm):
            old = list(line)
            for i in range(fixed, len(line) - fixed):
                line[i] = (old[i - 1] + old[i] * 2 + old[i + 1]) / 4
    nrm = [n.normalized() for n in nrm]

    # Rounded rectangular profile.
    w, h, r = width / 2, thick / 2, 0.11
    profile = []
    for cx, cy, a0 in ((w - r, h - r, 0), (-w + r, h - r, 90), (-w + r, -h + r, 180), (w - r, -h + r, 270)):
        for k in range(4):
            ang = math.radians(a0 + 30 * k)
            profile.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    m = len(profile)
    around = [0.0]  # real distance around the strap, so the grain is not stretched
    for k in range(m):
        (x0, y0), (x1, y1) = profile[k], profile[(k + 1) % m]
        around.append(around[-1] + math.hypot(x1 - x0, y1 - y0))
    verts, faces, uvs, frames = [], [], [], []
    run = 0.0
    lengths = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        n = (nrm[i] - t * nrm[i].dot(t)).normalized()
        across = t.cross(n)
        frames.append((p, across, n))
        if i:
            run += (p - pts[i - 1]).length / CM
        lengths.append(run)
        verts += [p + across * u * CM + n * v * CM for u, v in profile]
    for i in range(len(pts) - 1):
        for k in range(m):
            q = (k + 1) % m
            faces.append((i * m + k, (i + 1) * m + k, (i + 1) * m + q, i * m + q))
            uvs += [(around[a] / 8, lengths[b] / 8) for a, b in ((k, i), (k, i + 1), (k + 1, i + 1), (k + 1, i))]
    faces += [tuple(range(m)), tuple(reversed(range((len(pts) - 1) * m, len(pts) * m)))]
    uvs += [(0, 0)] * (2 * m)
    ob = make(scene, "Tote handle " + ("front" if front else "back"), verts, faces, material, uvs)

    face = thick / 2 + 0.01
    for side in (-1, 1):
        edge = [p + ac * side * (w - 0.3) * CM + n * face * CM for p, ac, n in frames]
        thread.along(edge, [n for _, _, n in frames])
    # The box and cross that hold each end.
    over = lift + face
    for s in ends:
        x, z0, z1 = w - 0.3, low + 0.35, low + 2.3
        for p, q in (((s - x, z0), (s + x, z0)), ((s - x, z1), (s + x, z1)), ((s - x, z0), (s + x, z1)), ((s - x, z1), (s + x, z0))):
            thread.along(*surface_line(surf, p, q, over, 16))
    return ob


def dress(scene, cfg, materials):
    body = bpy.data.objects["Tote body"]
    crease_side_seams(body.data, cfg)
    surf = Surface(body.data, cfg)
    for p in body.data.polygons:
        p.use_smooth = True
    body.data.materials.clear()
    body.data.materials.append(materials["fabric"])
    body.data.materials.append(materials["lining"])
    shell = body.modifiers.new("Fabric thickness", "SOLIDIFY")
    shell.thickness = 0.1 * CM
    shell.offset = -1
    shell.material_offset = 1
    soft = body.modifiers.new("Smooth", "SUBSURF")
    soft.levels = soft.render_levels = 1

    edge = hem(scene, surf, cfg, materials["fabric"])
    soft = edge.modifiers.new("Smooth", "SUBSURF")
    soft.levels = soft.render_levels = 1

    cotton, waxed = Thread(0.045), Thread(0.055)
    top = cfg["H"]
    for z in (top - 2.5, top - 0.45):
        cotton.along(*surface_line(surf, (0.01, z), (cfg["GIRTH"] - 0.01, z), 0.14, 336))
    strap(scene, surf, cfg, True, materials["leather"], waxed, lean=2.6)
    strap(scene, surf, cfg, False, materials["leather"], waxed, lean=0.8, rise=15.0)
    make(scene, "Tote hem thread", cotton.verts, cotton.faces, materials["cotton thread"])
    make(scene, "Tote handle thread", waxed.verts, waxed.faces, materials["leather thread"])


def build_materials(print_path):
    def fresh(name):
        mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        mat.use_nodes = True
        tree = mat.node_tree
        for node in [n for n in tree.nodes if n.type not in {"BSDF_PRINCIPLED", "OUTPUT_MATERIAL"}]:
            tree.nodes.remove(node)
        return mat, tree, next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")

    def weave(tree, shader, strength=0.4):
        uv = tree.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "Print"
        add = tree.nodes.new("ShaderNodeMath")
        add.operation = "MAXIMUM"
        for i, direction in enumerate(("X", "Y")):
            wave = tree.nodes.new("ShaderNodeTexWave")
            wave.bands_direction = direction
            wave.inputs["Scale"].default_value = 52
            wave.inputs["Distortion"].default_value = 0.8
            wave.inputs["Detail"].default_value = 2
            tree.links.new(uv.outputs[0], wave.inputs["Vector"])
            tree.links.new(wave.outputs[1], add.inputs[i])
        bump = tree.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = strength
        bump.inputs["Distance"].default_value = 0.0004
        tree.links.new(add.outputs[0], bump.inputs["Height"])
        tree.links.new(bump.outputs[0], shader.inputs["Normal"])
        return uv

    made = {}
    mat, tree, shader = fresh("Tote fabric")
    uv = weave(tree, shader)
    shader.inputs["Roughness"].default_value = 0.88
    shader.inputs["Sheen Weight"].default_value = 0.15
    if print_path:
        image = tree.nodes.new("ShaderNodeTexImage")
        image.image = bpy.data.images.load(print_path, check_existing=True)
        tree.links.new(uv.outputs[0], image.inputs["Vector"])
        tree.links.new(image.outputs["Color"], shader.inputs["Base Color"])
    else:
        shader.inputs["Base Color"].default_value = (0.66, 0.58, 0.45, 1)
    made["fabric"] = mat

    mat, tree, shader = fresh("Tote lining")
    weave(tree, shader)
    shader.inputs["Base Color"].default_value = (0.5, 0.43, 0.33, 1)
    shader.inputs["Roughness"].default_value = 0.92
    made["lining"] = mat

    mat, tree, shader = fresh("Tote leather")
    coord = tree.nodes.new("ShaderNodeTexCoord")
    grain = tree.nodes.new("ShaderNodeTexVoronoi")
    grain.inputs["Scale"].default_value = 700
    stain = tree.nodes.new("ShaderNodeTexNoise")
    stain.inputs["Scale"].default_value = 28
    stain.inputs["Detail"].default_value = 6
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.3, 0.75
    ramp.color_ramp.elements[0].color = (0.2, 0.075, 0.025, 1)
    ramp.color_ramp.elements[1].color = (0.36, 0.155, 0.055, 1)
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.25
    bump.inputs["Distance"].default_value = 0.0003
    for node in (grain, stain):
        tree.links.new(coord.outputs["Object"], node.inputs["Vector"])
    tree.links.new(stain.outputs[0], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], shader.inputs["Base Color"])
    tree.links.new(grain.outputs["Distance"], bump.inputs["Height"])
    tree.links.new(bump.outputs[0], shader.inputs["Normal"])
    shader.inputs["Roughness"].default_value = 0.48
    made["leather"] = mat

    for name, color in (("cotton thread", (0.75, 0.68, 0.55, 1)), ("leather thread", (0.72, 0.58, 0.38, 1))):
        mat, tree, shader = fresh("Tote " + name)
        shader.inputs["Base Color"].default_value = color
        shader.inputs["Roughness"].default_value = 0.7
        made[name] = mat
    return made
