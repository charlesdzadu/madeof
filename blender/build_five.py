"""Builds, renders or exports the five newer bags without opening Blender.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/build_five.py -- bucket --render out/ --export
"""

import math
import os
import runpy
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
COLORS = {
    "fabric": (0.66, 0.58, 0.45), "hem": (0.10, 0.045, 0.03), "leather": (0.33, 0.14, 0.05), "lining": (0.42, 0.11, 0.06),
    "cotton thread": (0.8, 0.74, 0.6), "leather thread": (0.75, 0.6, 0.4), "metal": (0.83, 0.62, 0.32), "zip": (0.03, 0.03, 0.035),
}


def objects(bag):
    scene = bpy.context.scene
    for ob in list(scene.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    made = []
    for slot, (verts, faces, uvs) in bag.parts.items():
        if not verts:
            continue
        mesh = bpy.data.meshes.new(f"{bag.name} {slot}")
        mesh.from_pydata([v * 0.01 for v in verts], [], faces)
        layer = mesh.uv_layers.new(name="Print")
        layer.data.foreach_set("uv", [c for t in uvs for c in t])
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        mat = bpy.data.materials.get(slot) or bpy.data.materials.new(slot)
        mat.use_nodes = True
        shader = mat.node_tree.nodes["Principled BSDF"]
        shader.inputs["Base Color"].default_value = (*COLORS[slot], 1)
        shader.inputs["Metallic"].default_value = 1.0 if slot == "metal" else 0.0
        shader.inputs["Roughness"].default_value = {"metal": 0.28, "leather": 0.5, "hem": 0.5}.get(slot, 0.88)
        mesh.materials.append(mat)
        if slot in ("metal", "leather", "hem", "lining"):
            mesh.set_sharp_from_angle(angle=math.radians(50))
        ob = bpy.data.objects.new(mesh.name, mesh)
        scene.collection.objects.link(ob)
        made.append(ob)
    return made


def checker():
    """A lettered-feeling test print: shows scale, direction and mirroring."""
    image = bpy.data.images.new("check", 256, 256)
    px = []
    for y in range(256):
        for x in range(256):
            a = (x // 32 + y // 32) % 2
            arrow = abs(x - 128) < (200 - y) * 0.35 and 100 < y < 200
            px += (0.8, 0.15, 0.1, 1) if arrow else (0.1, 0.28, 0.27, 1) if a else (0.85, 0.78, 0.62, 1)
    image.pixels = px
    for slot in ("fabric",):
        tree = bpy.data.materials[slot].node_tree
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        tree.links.new(node.outputs[0], tree.nodes["Principled BSDF"].inputs["Base Color"])


def render(bag, folder, views=(28, 205, 90), samples=40, size=(760, 860), check=False):
    studio = runpy.run_path(os.path.join(HERE, "studio.py"))
    scene = bpy.context.scene
    studio["setup"](scene, samples=samples, size=size)
    if check:
        checker()
    top = max(v.z for v in bag.parts["leather"][0]) * 0.01
    for a in views:
        studio["shoot"](scene, os.path.join(folder, f"{bag.name}-{a}{'-c' if check else ''}.png"), degrees=a, height=top * 0.5 + 0.22, distance=1.25, target=(0, 0, top * 0.48))


def export(made, path, samples=96):
    scene = bpy.context.scene
    for ob in [o for o in scene.objects if o not in made]:
        bpy.data.objects.remove(ob, do_unlink=True)
    ground = bpy.data.meshes.new("ground")
    ground.from_pydata([(-1, -1, -0.001), (1, -1, -0.001), (1, 1, -0.001), (-1, 1, -0.001)], [], [(0, 1, 2, 3)])
    scene.collection.objects.link(bpy.data.objects.new("ground", ground))
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.world = scene.world or bpy.data.worlds.new("web world")
    scene.world.light_settings.distance = 0.12
    scene.render.bake.target = "VERTEX_COLORS"
    for ob in made:
        shade = ob.data.color_attributes.new("Shade", "FLOAT_COLOR", "POINT")
        ob.data.color_attributes.active_color = shade
    for ob in made:
        for other in scene.objects:
            other.select_set(other is ob)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.bake(type="AO")
    for ob in scene.objects:
        ob.select_set(ob in made)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_animations=False,
        export_materials="EXPORT", export_meshopt_compression_enable=True, export_vertex_color="ACTIVE",
        export_active_vertex_color_when_no_material=True,
    )
    return os.path.getsize(path)


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    names = [a for a in args if not a.startswith("-") and "/" not in a]
    bags = runpy.run_path(os.path.join(HERE, "five_bags.py"))["BAGS"]
    for name in names:
        bag = bags[name]()
        low = min(v.z for part in bag.parts.values() for v in part[0])
        for part in bag.parts.values():
            for v in part[0]:
                v.z -= low  # stands on the floor
        made = objects(bag)
        every = [v for part in bag.parts.values() for v in part[0]]
        size = [round(max(v[i] for v in every) - min(v[i] for v in every), 1) for i in range(3)]
        print("BAG", name, "cm", size, "lowest", round(min(v.z for v in every), 2), "points", len(every), {k: len(p[0]) for k, p in bag.parts.items()})
        if "--export" in args:
            print("FILE", name, export(made, os.path.join(HERE, "..", "public", "models", name + ".glb")))
        if "--render" in args:
            folder = args[args.index("--render") + 1]
            render(bag, folder, check="--check" in args)
