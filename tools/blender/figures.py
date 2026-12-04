# Macht aus Meshy-GLBs spielfertige Figuren: ausrichten, skalieren, Sechseck-Sockel, Textur verkleinern, GLB.
# Aufruf: Blender -b --factory-startup -P tools/blender/figures.py -- <meshy-ordner> <ausgabe-ordner> [ids ...]
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import BRASS, IRON, emissive, hex_points, poly_ring, prism  # noqa: E402

argv = sys.argv[sys.argv.index('--') + 1:]
SRC = os.path.abspath(argv[0])
OUT = os.path.abspath(argv[1])
ONLY = argv[2:]
os.makedirs(OUT, exist_ok=True)
META = json.load(open(os.path.join(HERE, 'figmeta.json')))
TRIBE = {
    'orden': (1.0, 0.5, 0.15), 'schmiede': (0.2, 0.85, 1.0), 'brut': (0.85, 0.25, 1.0),
    'verderbte': (0.45, 1.0, 0.2), 'neutral': (1.0, 0.75, 0.35),
}
PLINTH_H = 0.12
MAX_TEX = 512
TARGET_TRIS = 7000


def wipe():
    for coll in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.textures):
        for x in list(coll):
            coll.remove(x)


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def process(uid):
    src = os.path.join(SRC, f'{uid}.glb')
    if not os.path.exists(src):
        print('FEHLT', uid)
        return
    wipe()
    bpy.ops.import_scene.gltf(filepath=src)
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in bpy.context.scene.objects:
        o.select_set(o in meshes)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    fig = bpy.context.view_layer.objects.active
    # Elternobjekte (Empties) lösen, damit die Transformation stimmt
    mw = fig.matrix_world.copy()
    fig.parent = None
    fig.matrix_world = mw
    for o in list(bpy.context.scene.objects):
        if o is not fig:
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action='DESELECT')
    fig.select_set(True)
    bpy.context.view_layer.objects.active = fig
    meta = META[uid]
    fig.rotation_euler.z += math.radians(meta.get('rot', 0))
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # Größe nach Stufe, Breite begrenzt durch den Sockel
    pts = [fig.matrix_world @ v.co for v in fig.data.vertices]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    h = mx.z - mn.z
    target = 0.85 if meta['token'] else 1.05 + 0.09 * meta['tier']
    s = target / h
    wide = max(mx.x - mn.x, mx.y - mn.y) * s
    if wide > 1.55:
        s *= 1.55 / wide
    cx, cy = (mn.x + mx.x) / 2, (mn.y + mx.y) / 2
    for v in fig.data.vertices:
        v.co = Vector(((v.co.x - cx) * s, (v.co.y - cy) * s, (v.co.z - mn.z) * s + PLINTH_H))
    fig.data.update()
    n = tris(fig)
    if n > TARGET_TRIS * 1.2:
        mod = fig.modifiers.new('Dec', 'DECIMATE')
        mod.ratio = TARGET_TRIS / n
        bpy.ops.object.modifier_apply(modifier='Dec')
    for p in fig.data.polygons:
        p.use_smooth = True
    for img in bpy.data.images:
        if img.size[0] > MAX_TEX:
            img.scale(MAX_TEX, MAX_TEX)
    for m in fig.data.materials:
        if m and m.use_nodes:
            b = m.node_tree.nodes.get('Principled BSDF')
            if b:
                b.inputs['Roughness'].default_value = 0.62
                b.inputs['Metallic'].default_value = 0.15
    fig.name = 'Figure'
    # Sechseck-Sockel in Volksfarbe
    col = TRIBE[meta['tribe']]
    base = prism('Plinth', hex_points(0.74, pointy=False), 0, PLINTH_H, IRON(), bevel=0.02)
    rim = poly_ring('PlinthRim', hex_points(0.745, pointy=False), hex_points(0.69, pointy=False), PLINTH_H - 0.01,
                    PLINTH_H + 0.012, BRASS(), bevel=0.006)
    neon = poly_ring('PlinthNeon', hex_points(0.755, pointy=False), hex_points(0.742, pointy=False), 0.03, 0.08,
                     emissive('Neon', col, 4.0), bevel=0)
    for o in (base, rim, neon):
        for mod in list(o.modifiers):
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.select_all(action='SELECT')
    out = os.path.join(OUT, f'{uid}.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True,
                              export_image_format='JPEG', export_jpeg_quality=78, export_yup=True,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                              export_draco_position_quantization=13, export_draco_normal_quantization=8,
                              export_draco_texcoord_quantization=11)
    print('OK', uid, n, '->', tris(fig), f'{os.path.getsize(out) / 1024:.0f} KB')


ids = ONLY or [f[:-4] for f in sorted(os.listdir(SRC)) if f.endswith('.glb')]
for uid in ids:
    try:
        process(uid)
    except Exception as e:  # eine kaputte Figur soll den Lauf nicht stoppen
        print('FEHLER', uid, e)
print('FERTIG')
