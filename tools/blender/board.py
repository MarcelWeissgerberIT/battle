# Spieltisch: zwei Reihen mit je 8 Sechseck-Plätzen, Neonleisten, Tavernen- und Kampflicht.
# Aufruf: Blender -b --factory-startup -P tools/blender/board.py -- <ausgabeordner> <tischtextur.png> [tavern|combat] [breite]
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (  # noqa: E402
    BRASS, GUN, IRON, STEEL, area_light, bolt, camera_top, clear_scene, emissive, glass_dark, hex_points, link,
    metal, plain, point_light, poly_ring, prism, rect_pts, render_to, setup_render, world,
)

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(argv[0])
TEX = os.path.abspath(argv[1])
VARIANTS = [argv[2]] if len(argv) > 2 else ['tavern', 'combat']
WIDTH = int(argv[3]) if len(argv) > 3 else 2400
os.makedirs(OUT, exist_ok=True)

# Bühnenmaße (müssen zur CSS-Aufteilung passen)
CX = 888
ROW_A = 262
ROW_B = 540
FRONT = 401
SLOT = 170
HEX_R = 86.6
KEEPER = (888, 84)
HERO = (888, 718)
POWER = (1015, 728)
FIGHT = (1430, 728)
MEDAL = (700, 84)
REROLL = (1075, 84)
FREEZE = (1170, 84)


def P(x, y):
    return ((x - 800) / 100.0, (500 - y) / 100.0)


def S(v):
    return v / 100.0


def hexp(r, x, y, pointy=True):
    cx, cy = P(x, y)
    return hex_points(S(r), cx, cy, pointy)


def rectp(x0, y0, x1, y1, ch=0):
    a = P(x0, y1)
    b = P(x1, y0)
    return rect_pts(a[0], a[1], b[0], b[1], S(ch))


def floor_material():
    m = bpy.data.materials.new('Floor')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (2.6, 2.6, 1)
    img = nt.nodes.new('ShaderNodeTexImage')
    img.image = bpy.data.images.load(TEX)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], img.inputs['Vector'])
    dark = nt.nodes.new('ShaderNodeMixRGB')
    dark.blend_type = 'MULTIPLY'
    dark.inputs['Fac'].default_value = 1.0
    dark.inputs['Color2'].default_value = (0.32, 0.3, 0.3, 1)
    nt.links.new(img.outputs['Color'], dark.inputs['Color1'])
    nt.links.new(dark.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = 0.75
    inv = nt.nodes.new('ShaderNodeInvert')
    nt.links.new(img.outputs['Color'], inv.inputs['Color'])
    rough = nt.nodes.new('ShaderNodeMapRange')
    rough.inputs['To Min'].default_value = 0.35
    rough.inputs['To Max'].default_value = 0.8
    bw = nt.nodes.new('ShaderNodeRGBToBW')
    nt.links.new(inv.outputs['Color'], bw.inputs['Color'])
    nt.links.new(bw.outputs['Val'], rough.inputs['Value'])
    nt.links.new(rough.outputs['Result'], b.inputs['Roughness'])
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.35
    bump.inputs['Distance'].default_value = 0.01
    bw2 = nt.nodes.new('ShaderNodeRGBToBW')
    nt.links.new(img.outputs['Color'], bw2.inputs['Color'])
    nt.links.new(bw2.outputs['Val'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


def socket_row(name, cy, neon, inner_tint):
    # Grundplatte der Reihe
    prism(f'{name}Slab', rectp(196, cy - 106, 1580, cy + 106, 44), 0, 0.07, metal('Slab', (0.045, 0.048, 0.055), rough=0.38), bevel=0.02)
    poly_ring(f'{name}Trim', rectp(196, cy - 106, 1580, cy + 106, 44), rectp(204, cy - 98, 1572, cy + 98, 40),
              0.07, 0.09, BRASS(), bevel=0.006)
    for i in range(8):
        x = CX + (i - 3.5) * SLOT
        poly_ring(f'{name}Ring{i}', hexp(97, x, cy), hexp(90, x, cy), 0.07, 0.15, IRON(), bevel=0.012)
        poly_ring(f'{name}Neon{i}', hexp(90.5, x, cy), hexp(88, x, cy), 0.07, 0.1, neon, bevel=0)
        prism(f'{name}Floor{i}', hexp(88.5, x, cy), 0.07, 0.078, glass_dark(f'{name}Glass', inner_tint, rough=0.35), bevel=0.004)
        # inneres Wabenmuster
        poly_ring(f'{name}Inner{i}', hexp(46, x, cy), hexp(44, x, cy), 0.078, 0.082,
                  emissive(f'{name}Dim', tuple(c * 0.6 for c in neon_color[name]), 2.5), bevel=0)
        for k, (bx, by) in enumerate(hex_points(S(93.5), *P(x, cy))):
            if k % 2 == 1:
                bolt(f'{name}B{i}{k}', bx, by, 0.15, 0.016, STEEL(), h=0.01)
        if i < 7:
            mx = x + SLOT / 2
            prism(f'{name}Link{i}', rectp(mx - 9, cy - 22, mx + 9, cy + 22, 4), 0.07, 0.11, IRON(), bevel=0.006)
            for dy in (-12, 0, 12):
                prism(f'{name}Led{i}{dy}', rectp(mx - 3, cy + dy - 3, mx + 3, cy + dy + 3), 0.11, 0.115, neon, bevel=0)
    # segmentierte Neonleisten oben und unten
    for side in (-1, 1):
        y = cy + side * 101
        x = 236
        seg = 0
        while x < 1540:
            w = 58 if seg % 4 else 120
            prism(f'{name}Strip{side}{seg}', rectp(x, y - 1.6, min(x + w, 1540), y + 1.6), 0.09, 0.096, neon, bevel=0)
            x += w + 14
            seg += 1


neon_color = {}


def build(variant):
    clear_scene()
    setup_render(WIDTH, int(WIDTH * 10 / 16), samples=160, transparent=False)
    sc = bpy.context.scene
    sc.view_settings.look = 'AgX - Medium High Contrast'
    if variant == 'tavern':
        world(0.12, warm=(1.0, 0.7, 0.45), cold=(0.004, 0.006, 0.01))
        a_col, b_col, f_col = (0.12, 0.78, 1.0), (1.0, 0.42, 0.06), (1.0, 0.55, 0.15)
    else:
        world(0.1, warm=(1.0, 0.35, 0.25), cold=(0.008, 0.004, 0.006))
        a_col, b_col, f_col = (1.0, 0.07, 0.05), (1.0, 0.42, 0.06), (1.0, 0.1, 0.05)
    neon_color['A'] = a_col
    neon_color['B'] = b_col
    camera_top(16.0, 0, 0, 30)

    # Boden
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, -0.01))
    fl = bpy.context.active_object
    fl.scale = (16.6, 10.6, 1)
    fl.data.materials.append(floor_material())

    # Rangliste links
    poly_ring('LB', rectp(6, 6, 174, 994, 18), rectp(18, 18, 162, 982, 12), 0, 0.09, IRON(), bevel=0.016)
    prism('LBFloor', rectp(18, 18, 162, 982, 12), 0, 0.02, glass_dark('LBGlass', (0.006, 0.007, 0.01), rough=0.4), bevel=0)
    prism('LBNeon', rectp(165, 40, 168, 960), 0.02, 0.095, emissive('LBN', a_col, 2), bevel=0)
    for y in range(60, 990, 116):
        bolt('LBb', *P(12, y), 0.09, 0.02, BRASS(), h=0.012)

    # Kopfleiste mit Händler-Sockel und Tastenplätzen
    head = [P(560, 4), P(1216, 4), P(1236, 60), P(1216, 164), P(560, 164), P(540, 60)]
    prism('Head', head, 0, 0.06, metal('Slab', (0.045, 0.048, 0.055), rough=0.38), bevel=0.02)
    poly_ring('HeadTrim', head, [P(572, 14), P(1204, 14), P(1222, 60), P(1204, 154), P(572, 154), P(554, 60)],
              0.06, 0.08, BRASS(), bevel=0.006)
    poly_ring('Keeper', hexp(80, *KEEPER), hexp(70, *KEEPER), 0.06, 0.16, IRON(), bevel=0.014)
    poly_ring('KeeperNeon', hexp(71, *KEEPER), hexp(68, *KEEPER), 0.06, 0.1, emissive('KN', a_col, 4), bevel=0)
    for pos in (MEDAL, REROLL, FREEZE):
        poly_ring('Pad', hexp(58, *pos), hexp(51, *pos), 0.06, 0.12, IRON(), bevel=0.01)

    # Reihen
    socket_row('A', ROW_A, emissive('NeonA', a_col, 6), tuple(c * 0.03 for c in a_col))
    socket_row('B', ROW_B, emissive('NeonB', b_col, 6), tuple(c * 0.03 for c in b_col))

    # Frontlinie
    prism('Front', rectp(214, FRONT - 15, 1562, FRONT + 15, 12), 0, 0.03, IRON(), bevel=0.01)
    prism('FrontLine', rectp(230, FRONT - 2.2, 1546, FRONT + 2.2), 0.03, 0.036,
          emissive('FL', f_col, 9 if variant == 'combat' else 4), bevel=0)
    for i in range(18):
        x = 250 + i * 76
        tri = [P(x - 10, FRONT - 7), P(x + 10, FRONT - 7), P(x, FRONT + 7)] if i % 2 else \
              [P(x - 10, FRONT + 7), P(x + 10, FRONT + 7), P(x, FRONT - 7)]
        prism('Chev', tri, 0.03, 0.045, BRASS(), bevel=0.003)

    # Unterer Bereich: Heldensockel, Fähigkeit, Kampfknopf, Handablage
    poly_ring('Hero', hexp(80, *HERO), hexp(70, *HERO), 0, 0.12, IRON(), bevel=0.014)
    poly_ring('HeroNeon', hexp(71, *HERO), hexp(68, *HERO), 0, 0.08, emissive('HN', b_col, 4), bevel=0)
    poly_ring('PowerPad', hexp(60, *POWER), hexp(52, *POWER), 0, 0.1, IRON(), bevel=0.01)
    fx, fy = FIGHT
    fight_out = [P(fx - 168, fy), P(fx - 124, fy - 62), P(fx + 124, fy - 62), P(fx + 168, fy), P(fx + 124, fy + 62),
                 P(fx - 124, fy + 62)]
    fight_in = [P(fx - 156, fy), P(fx - 117, fy - 55), P(fx + 117, fy - 55), P(fx + 156, fy), P(fx + 117, fy + 55),
                P(fx - 117, fy + 55)]
    poly_ring('FightPad', fight_out, fight_in, 0, 0.09, IRON(), bevel=0.012)
    poly_ring('Tray', rectp(290, 796, 1486, 1014, 26), rectp(304, 810, 1472, 1014, 20), 0, 0.08, IRON(), bevel=0.014)
    prism('TrayFloor', rectp(304, 810, 1472, 1014, 20), 0, 0.02, glass_dark('TrayGlass', (0.008, 0.007, 0.006), rough=0.4),
          bevel=0)
    prism('TrayNeon', rectp(320, 812, 1456, 815), 0.02, 0.085, emissive('TN', b_col, 2.5), bevel=0)
    # Goldanzeige
    poly_ring('GoldPad', hexp(52, 690, 728, False), hexp(45, 690, 728, False), 0, 0.09, IRON(), bevel=0.01)

    # Lüftungsgitter in den unteren Ecken
    for x0 in (196, 1500):
        for k in range(9):
            y = 816 + k * 18
            prism('Vent', rectp(x0, y, x0 + 78, y + 9, 3), 0, 0.05, IRON(), bevel=0.004)
        prism('VentGlow', rectp(x0 + 4, 812, x0 + 74, 990), -0.005, 0.0, emissive('VG', b_col, 0.5), bevel=0)

    # Kabelstränge
    for pts in ([(176, 300), (190, 330), (190, 470), (176, 500)], [(1600, 200), (1586, 260), (1586, 600), (1600, 650)],
                [(540, 60), (470, 120), (300, 140), (190, 160)], [(1236, 60), (1320, 110), (1500, 130), (1600, 140)]):
        cu = bpy.data.curves.new('Cable', 'CURVE')
        cu.dimensions = '3D'
        cu.bevel_depth = 0.035
        cu.bevel_resolution = 4
        sp = cu.splines.new('BEZIER')
        sp.bezier_points.add(len(pts) - 1)
        for bp, (x, y) in zip(sp.bezier_points, pts):
            bp.co = (*P(x, y), 0.05)
            bp.handle_left_type = bp.handle_right_type = 'AUTO'
        ob = link(bpy.data.objects.new('Cable', cu))
        ob.data.materials.append(plain('Rubber', (0.02, 0.02, 0.022), rough=0.45))

    # Licht
    # nur Streiflicht von den Seiten: Kanten glänzen, Flächen bleiben dunkel
    area_light('KeyL', (-11, 3, 2.2), (-20, -78, 0), 5, 1400, (1.0, 0.8, 0.58))
    area_light('KeyR', (11, -2, 2.2), (20, 78, 0), 5, 1000, (0.5, 0.72, 1.0) if variant == 'tavern' else (1.0, 0.3, 0.25))
    area_light('KeyT', (0, 8, 2.0), (-78, 0, 0), 8, 700, (1.0, 0.7, 0.45))
    for (x, y) in ((CX - 300, ROW_A), (CX + 300, ROW_B)):
        point_light('Pool', (*P(x, y), 2.2), 160, (1.0, 0.8, 0.6), radius=3)


for v in VARIANTS:
    build(v)
    render_to(f'{OUT}/board_{v}.png')
print('FERTIG')
