# Vorschau verarbeiteter Figuren aus Spielperspektive: Blender -b -P figpreview.py -- <ordner> <ausgabe.png> ids...
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import area_light, setup_render, world  # noqa: E402

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, IDS = argv[0], argv[1], argv[2:]
for coll in (bpy.data.objects, bpy.data.meshes, bpy.data.materials):
    for x in list(coll):
        coll.remove(x)
setup_render(320 * len(IDS), 420, samples=48, transparent=False)
world(0.6, warm=(0.9, 0.85, 0.8), cold=(0.2, 0.2, 0.22))
for i, uid in enumerate(IDS):
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, f'{uid}.glb'))
    for o in set(bpy.context.scene.objects) - before:
        if o.parent is None:
            o.location.x += (i - (len(IDS) - 1) / 2) * 1.9
bpy.ops.mesh.primitive_plane_add(size=40)
cam = bpy.data.cameras.new('C')
cam.lens_unit = 'FOV'
cam.angle = math.radians(22)
ob = bpy.data.objects.new('C', cam)
bpy.context.scene.collection.objects.link(ob)
ob.location = (0, -9.0, 6.0)
ob.rotation_euler = (math.radians(58), 0, 0)
cam.ortho_scale = 2
bpy.context.scene.camera = ob
cam.sensor_fit = 'VERTICAL'
cam.angle_y = math.radians(16)
area_light('K', (-4, -6, 7), (45, 0, -30), 6, 1500, (1, 0.9, 0.8))
area_light('R', (4, 4, 5), (-45, 0, 150), 5, 900, (0.6, 0.8, 1))
bpy.context.scene.render.filepath = OUT
bpy.ops.render.render(write_still=True)
