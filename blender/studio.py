"""Neutral photo studio for judging the tote. Renders with Cycles."""

import math

import bpy
from mathutils import Vector


def _look(ob, target):
    ob.rotation_euler = (Vector(target) - ob.location).to_track_quat("-Z", "Y").to_euler()


def setup(scene, samples=96, size=(900, 1100)):
    for ob in [o for o in scene.objects if o.name.startswith("Studio")]:
        bpy.data.objects.remove(ob, do_unlink=True)

    def light(name, location, power, width, color):
        data = bpy.data.lights.new("Studio " + name, "AREA")
        data.energy, data.size, data.color = power, width, color
        ob = bpy.data.objects.new("Studio " + name, data)
        ob.location = location
        scene.collection.objects.link(ob)
        _look(ob, (0, 0, 0.2))

    light("key", (-1.5, -0.45, 0.95), 34, 0.45, (1, 0.95, 0.88))
    light("fill", (1.0, -1.6, 0.8), 7, 1.4, (0.92, 0.96, 1))
    light("rim", (0.7, 1.2, 1.1), 6, 0.9, (1, 1, 1))

    # Curved paper backdrop.
    section = [(-2.0, 0.0), (0.7, 0.0)]
    section += [(0.7 + 0.5 * math.sin(a), 0.5 - 0.5 * math.cos(a)) for a in [i * math.pi / 24 for i in range(1, 13)]]
    section += [(1.2, 2.2)]
    verts = [(x, y, z) for y, z in section for x in (-6, 6)]
    faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(section) - 1)]
    mesh = bpy.data.meshes.new("Studio paper")
    mesh.from_pydata(verts, [], faces)
    for p in mesh.polygons:
        p.use_smooth = True
    paper = bpy.data.objects.new("Studio paper", mesh)
    mat = bpy.data.materials.get("Studio paper") or bpy.data.materials.new("Studio paper")
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (0.78, 0.74, 0.68, 1)
    shader.inputs["Roughness"].default_value = 0.95
    mesh.materials.append(mat)
    scene.collection.objects.link(paper)

    world = scene.world or bpy.data.worlds.new("Studio world")
    scene.world = world
    world.use_nodes = True
    background = world.node_tree.nodes.get("Background")
    if background:
        background.inputs[0].default_value = (0.75, 0.8, 0.9, 1)
        background.inputs[1].default_value = 0.25

    data = bpy.data.cameras.new("Studio camera")
    data.lens = 70
    camera = bpy.data.objects.new("Studio camera", data)
    scene.collection.objects.link(camera)
    scene.camera = camera

    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for device in prefs.devices:
            device.use = True
        scene.cycles.device = "GPU"
    except TypeError:
        scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"


def shoot(scene, path, degrees=30, height=0.42, distance=1.75, target=(0, 0, 0.27), lens=70):
    """0 degrees is the front; positive angles walk round to the bag's right side."""
    camera = scene.camera
    a = math.radians(degrees)
    camera.location = (distance * math.sin(a), -distance * math.cos(a), height)
    camera.data.lens = lens
    _look(camera, target)
    paper = bpy.data.objects.get("Studio paper")
    if paper:
        paper.rotation_euler.z = a  # keep the backdrop behind the bag
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True, scene=scene.name)
