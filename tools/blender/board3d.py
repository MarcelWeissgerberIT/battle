# Spieltisch in Perspektive, passend zur three.js-Kamera (src/ui/camera.json).
# Aufruf: Blender -b --factory-startup -P tools/blender/board3d.py -- <ausgabe> <tischtextur.png> [tavern|combat|markers] [breite]
import json
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import (  # noqa: E402
    BRASS, IRON, STEEL, area_light, bolt, clear_scene, emissive, glass_dark, hex_points, link, metal, plain,
    point_light, poly_ring, prism, rect_pts, setup_render, world,
)

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(argv[0])
TEX = os.path.abspath(argv[1])
VARIANTS = [argv[2]] if len(argv) > 2 else ['tavern', 'combat']
WIDTH = int(argv[3]) if len(argv) > 3 else 2400
CAM = json.load(open(os.path.join(HERE, '../../src/ui/camera.json')))
os.makedirs(OUT, exist_ok=True)

CX, ROW_A, ROW_B, FRONT, SLOT = 888, 262, 540, 401, 170


def P(x, y):
    return ((x - 888) / 100.0, (400 - y) / 100.0)


def S(v):
    return v / 100.0


def hexp(r, x, y, pointy=True):
    cx, cy = P(x, y)
    return hex_points(S(r), cx, cy, pointy)


def rectp(x0, y0, x1, y1, ch=0):
    a = P(x0, y1)
    b = P(x1, y0)
    return rect_pts(a[0], a[1], b[0], b[1], S(ch))


def camera():
    cam = bpy.data.cameras.new('Cam')
    cam.lens_unit = 'FOV'
    cam.sensor_fit = 'VERTICAL'
    cam.angle_y = math.radians(CAM['fov'])
    cam.shift_x = CAM['offset'][0] / CAM['h']  # Verschiebung in Einheiten der Höhe (sensor_fit VERTICAL)
    cam.shift_y = -CAM['offset'][1] / CAM['h']
    cam.clip_end = 200
    ob = bpy.data.objects.new('Cam', cam)
    px, py, pz = CAM['pos']
    tx, ty, tz = CAM['target']
    ob.location = (px, -pz, py)
    tgt = bpy.data.objects.new('Tgt', None)
    tgt.location = (tx, -tz, ty)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.scene.collection.objects.link(tgt)
    c = ob.constraints.new('TRACK_TO')
    c.target = tgt
    c.track_axis = 'TRACK_NEGATIVE_Z'
    c.up_axis = 'UP_Y'
    bpy.context.scene.camera = ob


def floor_material():
    m = bpy.data.materials.new('Floor')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (0.38, 0.38, 1)
    img = nt.nodes.new('ShaderNodeTexImage')
    img.image = bpy.data.images.load(TEX)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], img.inputs['Vector'])
    dark = nt.nodes.new('ShaderNodeMixRGB')
    dark.blend_type = 'MULTIPLY'
    dark.inputs['Fac'].default_value = 1.0
    dark.inputs['Color2'].default_value = (0.3, 0.28, 0.27, 1)
    nt.links.new(img.outputs['Color'], dark.inputs['Color1'])
    nt.links.new(dark.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = 0.7
    b.inputs['Roughness'].default_value = 0.55
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.35
    bw = nt.nodes.new('ShaderNodeRGBToBW')
    nt.links.new(img.outputs['Color'], bw.inputs['Color'])
    nt.links.new(bw.outputs['Val'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


def socket_row(name, cy, neon_col):
    neon = emissive(f'Neon{name}', neon_col, 6)
    slab = metal('Slab', (0.045, 0.048, 0.055), rough=0.38)
    prism(f'{name}Slab', rectp(196, cy - 106, 1580, cy + 106, 44), 0, 0.07, slab, bevel=0.02)
    poly_ring(f'{name}Trim', rectp(196, cy - 106, 1580, cy + 106, 44), rectp(204, cy - 98, 1572, cy + 98, 40),
              0.07, 0.09, BRASS(), bevel=0.006)
    for i in range(8):
        x = CX + (i - 3.5) * SLOT
        poly_ring(f'{name}Ring{i}', hexp(97, x, cy), hexp(90, x, cy), 0.07, 0.16, IRON(), bevel=0.012)
        poly_ring(f'{name}Neon{i}', hexp(90.5, x, cy), hexp(88, x, cy), 0.07, 0.1, neon, bevel=0)
        prism(f'{name}Floor{i}', hexp(88.5, x, cy), 0.07, 0.078,
              glass_dark(f'{name}Glass', tuple(c * 0.03 for c in neon_col), rough=0.35), bevel=0.004)
        poly_ring(f'{name}Inner{i}', hexp(46, x, cy), hexp(44, x, cy), 0.078, 0.082,
                  emissive(f'{name}Dim', tuple(c * 0.6 for c in neon_col), 2.0), bevel=0)
        for k, (bx, by) in enumerate(hex_points(S(93.5), *P(x, cy))):
            if k % 2 == 1:
                bolt(f'{name}B{i}{k}', bx, by, 0.16, 0.016, STEEL(), h=0.01)
        if i < 7:
            mx = x + SLOT / 2
            prism(f'{name}Link{i}', rectp(mx - 9, cy - 22, mx + 9, cy + 22, 4), 0.07, 0.11, IRON(), bevel=0.006)
            for dy in (-12, 0, 12):
                prism(f'{name}Led{i}{dy}', rectp(mx - 3, cy + dy - 3, mx + 3, cy + dy + 3), 0.11, 0.115, neon, bevel=0)
    for side in (-1, 1):
        y = cy + side * 101
        x = 236
        seg = 0
        while x < 1540:
            w = 58 if seg % 4 else 120
            prism(f'{name}Strip{side}{seg}', rectp(x, y - 1.8, min(x + w, 1540), y + 1.8), 0.09, 0.097, neon, bevel=0)
            x += w + 14
            seg += 1


def pillar(x, y, h, neon_col):
    cx, cy = P(x, y)
    prism('PilBase', hex_points(0.42, cx, cy, False), 0, 0.25, IRON(), bevel=0.03)
    prism('Pil', hex_points(0.3, cx, cy, False), 0.25, h, metal('PilM', (0.07, 0.07, 0.08), rough=0.4), bevel=0.02)
    prism('PilCap', hex_points(0.4, cx, cy, False), h, h + 0.18, BRASS(), bevel=0.03)
    prism('PilNeon', hex_points(0.305, cx, cy, False), h * 0.35, h * 0.35 + 0.05, emissive('PilN', neon_col, 5), bevel=0)
    prism('PilNeon2', hex_points(0.305, cx, cy, False), h * 0.7, h * 0.7 + 0.05, emissive('PilN', neon_col, 5), bevel=0)
    point_light('PilL', (cx, cy - 0.5, h * 0.5), 60, neon_col, radius=0.3)


def build(variant):
    clear_scene()
    setup_render(WIDTH, int(WIDTH * 10 / 16), samples=192, transparent=False)
    sc = bpy.context.scene
    sc.view_settings.look = 'AgX - Medium High Contrast'
    camera()
    if variant == 'markers':
        world(0.0)
        sc.view_settings.view_transform = 'Standard'
        sc.view_settings.look = 'None'
        sc.cycles.samples = 16
        for (x, y, h), col in (((293, ROW_B, 0), (1, 0, 0)), ((1483, ROW_A, 0), (0, 1, 0)), ((888, FRONT, 0), (0, 0, 1)),
                               ((888, ROW_A, 1.2), (1, 1, 0))):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.08, location=(*P(x, y), h))
            o = bpy.context.active_object
            o.data.materials.append(emissive(f'M{col}', col, 1.0))
        return
    if variant == 'tavern':
        world(0.1, warm=(1.0, 0.7, 0.45), cold=(0.004, 0.006, 0.01))
        a_col, b_col, f_col = (0.12, 0.78, 1.0), (1.0, 0.42, 0.06), (1.0, 0.55, 0.15)
    else:
        world(0.09, warm=(1.0, 0.35, 0.25), cold=(0.008, 0.004, 0.006))
        a_col, b_col, f_col = (1.0, 0.07, 0.05), (1.0, 0.42, 0.06), (1.0, 0.1, 0.05)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, -0.005))
    fl = bpy.context.active_object
    fl.scale = (40, 34, 1)
    fl.data.materials.append(floor_material())
    socket_row('A', ROW_A, a_col)
    socket_row('B', ROW_B, b_col)
    # Frontlinie
    prism('Front', rectp(214, FRONT - 15, 1562, FRONT + 15, 12), 0, 0.03, IRON(), bevel=0.01)
    prism('FrontLine', rectp(230, FRONT - 2.4, 1546, FRONT + 2.4), 0.03, 0.037,
          emissive('FL', f_col, 9 if variant == 'combat' else 4), bevel=0)
    for i in range(18):
        x = 250 + i * 76
        tri = [P(x - 10, FRONT - 7), P(x + 10, FRONT - 7), P(x, FRONT + 7)] if i % 2 else \
              [P(x - 10, FRONT + 7), P(x + 10, FRONT + 7), P(x, FRONT - 7)]
        prism('Chev', tri, 0.03, 0.045, BRASS(), bevel=0.003)
    # hintere Brüstung mit Pfeilern und Kabeln
    prism('Rail', rectp(60, 70, 1716, 120, 12), 0, 0.42, IRON(), bevel=0.04)
    prism('RailTop', rectp(54, 64, 1722, 126, 14), 0.42, 0.5, BRASS(), bevel=0.02)
    prism('RailNeon', rectp(80, 121, 1696, 124), 0.12, 0.3, emissive('RN', a_col, 3), bevel=0)
    for x in (120, 520, 888, 1256, 1656):
        pillar(x, 40, 2.6 if x != 888 else 3.4, a_col)
    # vordere Tischkante
    prism('NearEdge', rectp(40, 690, 1736, 760, 20), 0, 0.22, IRON(), bevel=0.04)
    prism('NearTrim', rectp(40, 686, 1736, 694), 0.22, 0.26, BRASS(), bevel=0.01)
    prism('NearNeon', rectp(70, 694, 1706, 698), 0.12, 0.2, emissive('NN', b_col, 3), bevel=0)
    # Seitenwangen
    for x0, x1 in ((20, 150), (1626, 1756)):
        prism('Side', rectp(x0, 130, x1, 690, 18), 0, 0.3, IRON(), bevel=0.04)
        prism('SideNeon', rectp((x0 + x1) / 2 - 3, 160, (x0 + x1) / 2 + 3, 660), 0.3, 0.32, emissive('SN', b_col, 2.5), bevel=0)
    # Licht
    area_light('KeyL', (-11, 2, 3.5), (-25, -70, 0), 6, 1300, (1.0, 0.8, 0.58))
    area_light('KeyR', (11, -1, 3.5), (25, 70, 0), 6, 900, (0.5, 0.72, 1.0) if variant == 'tavern' else (1.0, 0.3, 0.25))
    area_light('Back', (0, 9, 3), (-75, 0, 0), 10, 600, (1.0, 0.65, 0.4))
    area_light('Top', (0, -2, 12), (0, 0, 0), 9, 250, (0.9, 0.92, 1.0), size_y=6)
    for (x, y) in ((CX - 360, ROW_A), (CX + 360, ROW_B)):
        point_light('Pool', (*P(x, y), 2.2), 140, (1.0, 0.8, 0.6), radius=3)


for v in VARIANTS:
    build(v)
    bpy.context.scene.render.filepath = f'{OUT}/board3d_{v}.png'
    bpy.ops.render.render(write_still=True)
    if v == 'markers':
        img = bpy.data.images.load(f'{OUT}/board3d_{v}.png')
        w, h = img.size
        px = list(img.pixels)
        for name, ch in (('rot', (1, 0, 0)), ('gruen', (0, 1, 0)), ('blau', (0, 0, 1)), ('gelb', (1, 1, 0))):
            sx = sy = n = 0
            for i in range(0, len(px), 4):
                r, g, b = px[i], px[i + 1], px[i + 2]
                hit = (r > 0.5) == bool(ch[0]) and (g > 0.5) == bool(ch[1]) and (b > 0.5) == bool(ch[2]) and (r + g + b) > 0.5
                if hit:
                    j = i // 4
                    sx += j % w
                    sy += j // w
                    n += 1
            if n:
                # Blender speichert von unten nach oben
                print('MARKER', name, round(sx / n / w * 1600), round(1000 - sy / n / h * 1000), n)
print('FERTIG')
