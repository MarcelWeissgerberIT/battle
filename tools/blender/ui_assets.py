# Rendert die Oberflächenteile des Spiels mit transparentem Hintergrund.
# Aufruf: Blender -b --factory-startup -P tools/blender/ui_assets.py -- <ausgabeordner> [teil ...]
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (  # noqa: E402
    BRASS, GOLD, GUN, IRON, STEEL, area_light, bolt, camera_top, clear_scene, cylinder, emissive,
    glass_dark, hex_points, link, metal, poly_ring, prism, rect_pts, render_to, setup_render, world,
)

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'public/assets/ui')
ONLY = set(argv[1:])
os.makedirs(OUT, exist_ok=True)


def lights(s=1.0, key=1.0, warm=(1, 0.88, 0.72)):
    # flache Seitenlichter: Kanten glänzen, ebene Flächen bleiben dunkel
    area_light('Key', (-2.4 * s, 2.4 * s, 1.6 * s), (-50, -40, 0), 1.6 * s, 320 * s * s * key, warm)
    area_light('Rim', (2.4 * s, -2.2 * s, 1.4 * s), (55, 42, 0), 1.2 * s, 220 * s * s * key, (0.55, 0.8, 1))
    area_light('Side', (2.6 * s, 1.8 * s, 1.2 * s), (-45, 55, 0), 1.0 * s, 90 * s * s * key, (1, 0.6, 0.35))


def begin(w, h, scale, samples=128):
    clear_scene()
    setup_render(w, h, samples=samples, transparent=True)
    world(0.55, warm=(1.0, 0.75, 0.5), cold=(0.01, 0.012, 0.02))
    camera_top(scale)


def want(name):
    return not ONLY or name in ONLY


# ---------- Sechseck-Rahmen für Diener ----------
def hex_frame(golden=False, hero=False):
    R = 0.866
    ring_out = GOLD() if golden else IRON()
    lip = metal('GoldBright', (1.0, 0.78, 0.38), rough=0.12) if golden else BRASS()
    poly_ring('Outer', hex_points(R), hex_points(0.79), 0, 0.075, ring_out, bevel=0.014)
    poly_ring('Lip', hex_points(0.792), hex_points(0.752), 0, 0.05, lip, bevel=0.008)
    # Kerben auf den Kanten
    for i in range(6):
        a = math.radians(90 + 60 * i + 30)
        x, y = 0.715 * math.cos(a), 0.715 * math.sin(a)
        ob = prism(f'Notch{i}', [(-0.09, -0.012), (0.09, -0.012), (0.09, 0.012), (-0.09, 0.012)], 0.075, 0.085,
                   lip, bevel=0.004)
        ob.location = (x, y, 0)
        ob.rotation_euler = (0, 0, a + math.pi / 2)
    for i, (x, y) in enumerate(hex_points(0.815)):
        bolt(f'Bolt{i}', x, y, 0.075, 0.032, lip if not golden else GOLD(), h=0.022)
    if hero:
        # Zacken an den Ecken
        for i in range(6):
            a = math.radians(90 + 60 * i)
            tip = 1.0 if i in (0, 3) else 0.96
            pts = [(0.86 * math.cos(a - 0.09), 0.86 * math.sin(a - 0.09)), (tip * math.cos(a), tip * math.sin(a)),
                   (0.86 * math.cos(a + 0.09), 0.86 * math.sin(a + 0.09))]
            prism(f'Spike{i}', pts, 0.0, 0.06, lip, bevel=0.006)


def render_frames():
    for name, golden, hero, size in (('frame', False, False, (432, 480)), ('frame_gold', True, False, (432, 480)),
                                     ('hero_frame', False, True, (432, 480))):
        if not want(name):
            continue
        begin(*size, 2.0)
        lights(1.0)
        hex_frame(golden, hero)
        render_to(f'{OUT}/{name}.png')


def render_taunt():
    if not want('taunt'):
        return
    begin(432, 480, 2.0)
    lights(1.0)
    pts = hex_points(0.985)
    prism('Plate', pts, -0.12, -0.02, IRON(), bevel=0.03)
    poly_ring('Rim', hex_points(0.985), hex_points(0.93), -0.02, 0.0, BRASS(), bevel=0.01)
    for i, (x, y) in enumerate(hex_points(0.955)):
        bolt(f'B{i}', x, y, 0.0, 0.03, STEEL(), h=0.02)
    # Platzhalter für den Diener in der Mitte ausblenden (nur Rand sichtbar)
    render_to(f'{OUT}/taunt.png')


def render_gems():
    for name, col in (('gem_atk', (1.0, 0.55, 0.08)), ('gem_hp', (1.0, 0.08, 0.1)), ('gem_tier', (0.2, 0.85, 1.0))):
        if not want(name):
            continue
        begin(144, 144, 0.62)
        lights(0.35)
        poly_ring('Ring', hex_points(0.27), hex_points(0.205), 0, 0.05, IRON(), bevel=0.01)
        poly_ring('Neon', hex_points(0.207), hex_points(0.19), 0, 0.04, emissive(f'Neon{name}', col, 9), bevel=0)
        prism('Core', hex_points(0.192), 0, 0.03, glass_dark(f'Core{name}', tuple(c * 0.08 for c in col)), bevel=0.01)
        for i, (x, y) in enumerate(hex_points(0.24)):
            if i % 2 == 0:
                bolt(f'B{i}', x, y, 0.05, 0.014, BRASS(), h=0.01)
        render_to(f'{OUT}/{name}.png')


def render_coin():
    if not want('coin'):
        return
    begin(160, 160, 0.8)
    lights(0.4)
    coin = cylinder('Coin', 0, 0, 0, 0.32, 0.07, GOLD(), verts=64)
    emb = prism('Emb', hex_points(0.17), 0.035, 0.055, metal('GoldDeep', (0.95, 0.62, 0.22), rough=0.25), bevel=0.012)
    ring = poly_ring('Ring', [(0.27 * math.cos(a), 0.27 * math.sin(a)) for a in [i * math.pi / 24 for i in range(48)]],
                     [(0.24 * math.cos(a), 0.24 * math.sin(a)) for a in [i * math.pi / 24 for i in range(48)]],
                     0.035, 0.05, metal('GoldDeep', (0.95, 0.62, 0.22)), bevel=0.005)
    for i, (x, y) in enumerate(hex_points(0.085, pointy=False)):
        bolt(f'C{i}', x, y, 0.055, 0.018, metal('GoldDeep', (0.95, 0.62, 0.22)), h=0.008)
    render_to(f'{OUT}/coin.png')


def render_buttons():
    if want('btn_hex'):
        begin(240, 240, 1.2)
        lights(0.6)
        poly_ring('Ring', hex_points(0.56), hex_points(0.47), 0, 0.09, IRON(), bevel=0.016)
        poly_ring('Lip', hex_points(0.472), hex_points(0.44), 0, 0.06, BRASS(), bevel=0.008)
        poly_ring('Neon', hex_points(0.442), hex_points(0.425), 0, 0.05, emissive('NeonA', (1, 0.5, 0.1), 8), bevel=0)
        prism('Face', hex_points(0.428), 0, 0.045, glass_dark('Face'), bevel=0.02)
        for i, (x, y) in enumerate(hex_points(0.515)):
            bolt(f'B{i}', x, y, 0.09, 0.022, BRASS(), h=0.015)
        render_to(f'{OUT}/btn_hex.png')
    if want('btn_wide'):
        begin(880, 320, 4.4)
        lights(1.5)
        outer = [(-2.12, 0), (-1.72, 0.7), (1.72, 0.7), (2.12, 0), (1.72, -0.7), (-1.72, -0.7)]
        inner = [(-1.98, 0), (-1.64, 0.58), (1.64, 0.58), (1.98, 0), (1.64, -0.58), (-1.64, -0.58)]
        inner2 = [(-1.94, 0), (-1.615, 0.55), (1.615, 0.55), (1.94, 0), (1.615, -0.55), (-1.615, -0.55)]
        poly_ring('Ring', outer, inner, 0, 0.12, IRON(), bevel=0.025)
        poly_ring('Neon', inner, inner2, 0, 0.07, emissive('NeonW', (1, 0.45, 0.08), 7), bevel=0)
        prism('Face', inner2, 0, 0.06, glass_dark('FaceW', (0.05, 0.025, 0.015)), bevel=0.02)
        for x, y in ((-1.72, 0.64), (1.72, 0.64), (-1.72, -0.64), (1.72, -0.64), (-2.04, 0), (2.04, 0)):
            bolt('B', x, y, 0.12, 0.035, BRASS(), h=0.02)
        render_to(f'{OUT}/btn_wide.png')
    if want('medal'):
        begin(240, 240, 1.2)
        lights(0.6)
        prism('Base', hex_points(0.57, pointy=False), -0.04, 0.04, IRON(), bevel=0.02)
        poly_ring('Ring', hex_points(0.5, pointy=False), hex_points(0.41, pointy=False), 0.04, 0.1, BRASS(), bevel=0.012)
        poly_ring('Neon', hex_points(0.412, pointy=False), hex_points(0.395, pointy=False), 0.04, 0.08,
                  emissive('NeonM', (0.25, 0.9, 1.0), 9), bevel=0)
        prism('Face', hex_points(0.397, pointy=False), 0.04, 0.07, glass_dark('FaceM'), bevel=0.015)
        for i, (x, y) in enumerate(hex_points(0.535, pointy=False)):
            bolt(f'B{i}', x, y, 0.04, 0.02, STEEL(), h=0.015)
        render_to(f'{OUT}/medal.png')


def render_card():
    if not want('card'):
        return
    begin(460, 620, 3.1)
    lights(1.2)
    body = prism('Body', rect_pts(-1.1, -1.5, 1.1, 1.5, 0.16), 0, 0.06, IRON(), bevel=0.02)
    cutter = prism('Cut', rect_pts(-0.98, -0.02, 0.98, 1.38, 0.1), -0.2, 0.3, IRON(), bevel=0)
    cutter.hide_render = True
    mod = body.modifiers.new('Cut', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.object = cutter
    mod.solver = 'EXACT'
    body.modifiers.move(1, 0)
    poly_ring('WinRim', rect_pts(-1.01, -0.05, 1.01, 1.41, 0.12), rect_pts(-0.98, -0.02, 0.98, 1.38, 0.1), 0.03,
              0.085, BRASS(), bevel=0.008)
    # Namensplatte für zwei Zeilen
    prism('Plate', rect_pts(-1.06, -0.74, 1.06, 0.04, 0.12), 0.06, 0.11, GUN(), bevel=0.012)
    poly_ring('PlateNeon', rect_pts(-1.0, -0.68, 1.0, -0.02, 0.1), rect_pts(-0.985, -0.665, 0.985, -0.035, 0.09),
              0.11, 0.12, emissive('NeonC', (1, 0.5, 0.12), 5), bevel=0)
    prism('PlateFace', rect_pts(-0.985, -0.665, 0.985, -0.035, 0.09), 0.11, 0.116,
          glass_dark('PlateG', (0.03, 0.022, 0.016)), bevel=0.006)
    prism('Text', rect_pts(-0.96, -1.4, 0.96, -0.84, 0.08), 0.055, 0.07, glass_dark('TextG', (0.03, 0.03, 0.035)),
          bevel=0.01)
    for x, y in ((-0.98, 1.38), (0.98, 1.38), (-0.98, -1.4), (0.98, -1.4)):
        bolt('B', x, y, 0.06, 0.035, BRASS(), h=0.02)
    render_to(f'{OUT}/card.png')


def render_logo():
    if not want('logo'):
        return
    clear_scene()
    setup_render(1600, 400, samples=128, transparent=True)
    world(0.3)
    fonts = ['/System/Library/Fonts/Supplemental/Copperplate.ttc', '/System/Library/Fonts/Supplemental/Herculanum.ttf']
    font = None
    for f in fonts:
        try:
            font = bpy.data.fonts.load(f)
            break
        except Exception:
            continue
    cu = bpy.data.curves.new('Logo', 'FONT')
    cu.body = 'IRON REQUIEM'
    if font:
        cu.font = font
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    cu.extrude = 0.06
    cu.bevel_depth = 0.012
    cu.bevel_resolution = 3
    cu.space_character = 1.08
    ob = link(bpy.data.objects.new('Logo', cu))
    ob.data.materials.append(metal('LogoBrass', (0.92, 0.62, 0.26), rough=0.24, spread=0.04, scale=6))
    bpy.context.view_layer.update()
    w, h = ob.dimensions.x, ob.dimensions.y
    scale = w * 1.06
    bpy.context.scene.render.resolution_y = max(120, int(1600 * (h * 1.5) / scale))
    camera_top(scale)
    world(0.25, warm=(1.0, 0.8, 0.55), cold=(0.05, 0.04, 0.03))
    area_light('KeyT', (0, h * 3, 1.2), (-70, 0, 0), w, 700, (1, 0.85, 0.65), size_y=0.6)
    area_light('KeyB', (0, -h * 3, 1.2), (70, 0, 0), w, 420, (0.6, 0.8, 1), size_y=0.6)
    area_light('KeyL', (-w * 0.6, 0, 1.0), (0, -70, 0), 1.5, 160, (1, 0.6, 0.3))
    render_to(f'{OUT}/logo.png')


render_frames()
render_taunt()
render_gems()
render_coin()
render_buttons()
render_card()
render_logo()
print('FERTIG', OUT)
