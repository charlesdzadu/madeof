"""Exports the built tote as a light GLB for the browser.

Run build.py first. Works on copies in a separate scene, so the studio scene is
unchanged. Soft contact shading is baked into vertex colours.
"""

import os

import bpy

SLOTS = {
    "Tote fabric": "fabric",
    "Tote lining": "lining",
    "Tote leather": "leather",
    "Tote cotton thread": "cotton thread",
    "Tote leather thread": "leather thread",
}


def export(path, samples=96):
    source = bpy.data.scenes["Tote"]
    window = bpy.context.window
    window.scene = source

    # The body is dense enough without its smoothing step.
    smooth = bpy.data.objects["Tote body"].modifiers["Smooth"]
    smooth.show_viewport = False
    graph = bpy.context.evaluated_depsgraph_get()
    graph.update()

    old = bpy.data.scenes.get("Tote web")
    if old:
        for ob in list(old.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        scene = old
    else:
        scene = bpy.data.scenes.new("Tote web")

    copies = []
    for ob in [o for o in source.objects if o.type == "MESH" and o.name.startswith("Tote")]:
        mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(graph), depsgraph=graph)
        for i, slot in enumerate(mesh.materials):
            name = SLOTS[slot.name]
            mesh.materials[i] = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        for attribute in list(mesh.color_attributes):
            mesh.color_attributes.remove(attribute)
        shade = mesh.color_attributes.new("Shade", "FLOAT_COLOR", "POINT")
        mesh.color_attributes.active_color = shade
        copy = bpy.data.objects.new("web " + ob.name, mesh)
        scene.collection.objects.link(copy)
        copies.append(copy)
    smooth.show_viewport = True

    ground = bpy.data.meshes.new("web ground")
    ground.from_pydata([(-1, -1, -0.001), (1, -1, -0.001), (1, 1, -0.001), (-1, 1, -0.001)], [], [(0, 1, 2, 3)])
    ground = bpy.data.objects.new("web ground", ground)
    scene.collection.objects.link(ground)

    window.scene = scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.world = scene.world or bpy.data.worlds.new("web world")
    scene.world.light_settings.distance = 0.12
    scene.render.bake.target = "VERTEX_COLORS"
    layer = bpy.context.view_layer
    for ob in copies:
        for other in scene.objects:
            other.select_set(other is ob)
        layer.objects.active = ob
        bpy.ops.object.bake(type="AO")

    for ob in scene.objects:
        ob.select_set(ob in copies)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        use_active_scene=True,
        export_yup=True,
        export_animations=False,
        export_meshopt_compression_enable=True,
        export_vertex_color="ACTIVE",
        export_active_vertex_color_when_no_material=True,
    )
    shades = {}
    for ob in copies:
        values = [c.color[0] for c in ob.data.color_attributes["Shade"].data]
        shades[ob.name] = [round(min(values), 2), round(sum(values) / len(values), 2), round(max(values), 2)]
    triangles = sum(len(p.vertices) - 2 for ob in copies for p in ob.data.polygons)
    window.scene = source
    return {"bytes": os.path.getsize(path), "triangles": triangles, "shade_min_mean_max": shades}
