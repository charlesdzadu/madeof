"""Step 1: cut the tote body and let it settle as cloth.

An original design. Working units in this file are centimetres; the Blender
scene is in metres. The front faces -Y. `s` runs around the bag from the middle
of the left side, across the front, to the right side and along the back.
"""

import math
import random

import bpy

CM = 0.01
W, D, H = 30.0, 12.0, 38.0
GIRTH = 2 * (W + D)
STEP = 0.5
COLS = int(GIRTH / STEP)
ROWS = int(H / STEP)
TILE = 20.0
OPENING = 3.2  # half depth of the open top
STRAP_X = 7.2  # distance of each strap from the centre of its panel
SCENE = "Tote"


def rect(s):
    if s < 6:
        return -15.0, -s
    if s < 36:
        return -15 + (s - 6), -6.0
    if s < 48:
        return 15.0, -6 + (s - 36)
    if s < 78:
        return 15 - (s - 48), 6.0
    return -15.0, 6 - (s - 78)


def _lens_table(n=2000):
    def points(half):
        return [
            (half * u, -OPENING * (1 - u * u) ** 1.0)
            for u in ((2 * i / n) - 1 for i in range(n + 1))
        ]

    lo, hi = 15.0, 21.0
    for _ in range(40):
        mid = (lo + hi) / 2
        pts = points(mid)
        length = sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
        lo, hi = (mid, hi) if length < GIRTH / 2 else (lo, mid)
    pts = points(lo)
    run = [0.0]
    for a, b in zip(pts, pts[1:]):
        run.append(run[-1] + math.dist(a, b))
    return pts, run


LENS, RUN = _lens_table()


def lens(s):
    back = s >= GIRTH / 2
    d = s - GIRTH / 2 if back else s
    lo, hi = 0, len(RUN) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        lo, hi = (mid, hi) if RUN[mid] <= d else (lo, mid)
    k = (d - RUN[lo]) / max(1e-9, RUN[hi] - RUN[lo])
    x = LENS[lo][0] + (LENS[hi][0] - LENS[lo][0]) * k
    y = LENS[lo][1] + (LENS[hi][1] - LENS[lo][1]) * k
    return (-x, -y) if back else (x, y)


def wall(s, z):
    w = z / H
    (ax, ay), (bx, by) = rect(s), lens(s)
    return ax + (bx - ax) * w, ay + (by - ay) * w, z


def fresh_scene():
    old = bpy.data.scenes.get(SCENE)
    if old:
        for ob in list(old.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        scene = old
    else:
        scene = bpy.data.scenes.new(SCENE)
    if bpy.context.window:
        bpy.context.window.scene = scene
    scene.unit_settings.system = "METRIC"
    return scene


def body_mesh():
    verts, faces, uvs = [], [], []
    for j in range(ROWS + 1):
        for i in range(COLS):
            verts.append(wall(i * STEP, j * STEP))

    def uv(i, j):
        s = i * STEP
        centre = GIRTH / 4 if i <= COLS // 2 else 3 * GIRTH / 4
        return (s - centre) / TILE + 0.5, (j * STEP - 17.0) / TILE + 0.5

    for j in range(ROWS):
        for i in range(COLS):
            k = (i + 1) % COLS
            faces.append((j * COLS + i, j * COLS + k, (j + 1) * COLS + k, (j + 1) * COLS + i))
            centre = GIRTH / 4 if i < COLS // 2 else 3 * GIRTH / 4
            corner = lambda a, b: ((a * STEP - centre) / TILE + 0.5, (b * STEP - 17.0) / TILE + 0.5)
            uvs += [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)]

    # Base: its outline reuses the bottom row of the walls.
    nx, ny = int(W / STEP), int(D / STEP)
    outline = {}
    for i in range(COLS):
        x, y = rect(i * STEP)
        outline[(round((x + 15) / STEP), round((y + 6) / STEP))] = i
    grid = {}
    for b in range(ny + 1):
        for a in range(nx + 1):
            if (a, b) in outline:
                grid[a, b] = outline[a, b]
            else:
                grid[a, b] = len(verts)
                verts.append((a * STEP - 15, b * STEP - 6, 0.0))
    for b in range(ny):
        for a in range(nx):
            faces.append((grid[a, b], grid[a, b + 1], grid[a + 1, b + 1], grid[a + 1, b]))
            for p, q in ((a, b), (a, b + 1), (a + 1, b + 1), (a + 1, b)):
                uvs.append(((p * STEP - 15) / TILE + 0.5, (q * STEP - 6) / TILE - 0.35))

    mesh = bpy.data.meshes.new("Tote body")
    mesh.from_pydata([[c * CM for c in v] for v in verts], [], faces)
    layer = mesh.uv_layers.new(name="Print")
    for loop, value in zip(layer.data, uvs):
        loop.uv = value
    mesh.validate()
    mesh.update()
    return mesh


def simulate(frames=90, squash=0.968, pressure=1.4, seed=7, bending=30.0, mass=0.1, gravity=0.35, stretch=80):
    scene = fresh_scene()
    mesh = body_mesh()
    body = bpy.data.objects.new("Tote body", mesh)
    scene.collection.objects.link(body)

    # The rest shape is the cut fabric. The start shape is slightly lower, so the
    # cloth has spare length and has to fold.
    body.shape_key_add(name="Basis")
    rest = body.shape_key_add(name="Cut fabric")
    rng = random.Random(seed)
    waves = [(rng.uniform(0.15, 0.55), rng.uniform(-0.5, 0.5), rng.uniform(0, 6.28)) for _ in range(9)]
    basis = body.data.shape_keys.key_blocks["Basis"]
    for n in range((ROWS + 1) * COLS):
        i, j = n % COLS, n // COLS
        s, z = i * STEP, j * STEP
        x, y, _ = wall(s, z)
        belly = math.sin(math.pi * min(1, z / H))
        bump = 0.10 * belly * sum(math.sin(a * s + b * z + c) for a, b, c in waves)
        sign = -1 if s < GIRTH / 2 else 1
        basis.data[n].co = (x * CM, (y + sign * bump) * CM, z * squash * CM)
    rest.value = 0.0

    pin = body.vertex_groups.new(name="Pin")
    for n, v in enumerate(rest.data):
        x, y, z = (c / CM for c in v.co)
        if n >= (ROWS + 1) * COLS and abs(x) < 12 and abs(y) < 3.5:
            pin.add([n], 1.0, "REPLACE")
        if z > H - 4 and abs(abs(x) - STRAP_X) < 1.3:
            pin.add([n], 1.0, "REPLACE")

    floor_mesh = bpy.data.meshes.new("Sim floor")
    floor_mesh.from_pydata([(-1, -1, -0.002), (1, -1, -0.002), (1, 1, -0.002), (-1, 1, -0.002)], [], [(0, 1, 2, 3)])
    floor = bpy.data.objects.new("Sim floor", floor_mesh)
    scene.collection.objects.link(floor)
    floor.modifiers.new("Collision", "COLLISION")
    floor.collision.thickness_outer = 0.002
    floor.collision.cloth_friction = 20

    mod = body.modifiers.new("Cloth", "CLOTH")
    c = mod.settings
    c.quality = 10
    c.mass = mass
    c.effector_weights.gravity = gravity
    c.air_damping = 2.0
    c.tension_stiffness = c.compression_stiffness = stretch
    c.shear_stiffness = stretch * 0.5
    c.bending_stiffness = bending
    c.tension_damping = c.compression_damping = c.shear_damping = 12
    c.bending_damping = 0.6
    c.vertex_group_mass = "Pin"
    c.pin_stiffness = 5
    c.rest_shape_key = rest
    c.use_pressure = True
    c.uniform_pressure_force = pressure
    mod.collision_settings.use_collision = True
    mod.collision_settings.distance_min = 0.002
    mod.collision_settings.use_self_collision = True
    mod.collision_settings.self_distance_min = 0.0015
    mod.point_cache.frame_start = 1
    mod.point_cache.frame_end = frames
    scene.frame_start, scene.frame_end = 1, frames

    previous, drift = None, 0.0
    for f in range(1, frames + 1):
        scene.frame_set(f)
        if f >= frames - 1:
            settled = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
            now = [v.co.copy() for v in settled.data.vertices]
            if previous:
                drift = max((a - b).length for a, b in zip(previous, now)) / CM
            previous = now

    body.modifiers.remove(mod)
    body.shape_key_clear()
    for v, co in zip(mesh.vertices, previous):
        v.co = co
    mesh.update()
    bpy.data.objects.remove(floor, do_unlink=True)
    xs, ys, zs = zip(*[(v.x / CM, v.y / CM, v.z / CM) for v in previous])
    return {
        "drift_cm_last_frame": round(drift, 4),
        "size_cm": [round(max(a) - min(a), 1) for a in (xs, ys, zs)],
        "lowest_cm": round(min(zs), 2),
        "vertices": len(previous),
    }
