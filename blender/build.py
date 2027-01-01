"""Builds the realistic tote (version B) in its own Blender scene.

In Blender's Python console:
    import runpy; runpy.run_path("<project>/blender/build.py")["build"]()
Pass print_path to put a square fabric image on the bag.
"""

import os
import runpy

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))

# Crisp cotton canvas, chosen from side-by-side renders on December 27, 2026.
CANVAS = dict(frames=60, bending=1.5, mass=0.01, gravity=0.4, pressure=0.1, squash=0.97, seed=7)


def build(print_path=None, samples=128, size=(1000, 1250)):
    cloth = runpy.run_path(os.path.join(HERE, "tote_cloth.py"))
    details = runpy.run_path(os.path.join(HERE, "tote_details.py"))
    studio = runpy.run_path(os.path.join(HERE, "studio.py"))
    report = cloth["simulate"](**CANVAS)
    scene = bpy.data.scenes[cloth["SCENE"]]
    details["dress"](scene, cloth, details["build_materials"](print_path))
    studio["setup"](scene, samples=samples, size=size)
    return dict(report=report, scene=scene, studio=studio, details=details)
