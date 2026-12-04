# Gemeinsame Helfer für die Blender-Skripte (Blender 4.4, Cycles).
# Bühnenmaß: 1 Bühnenpixel = 0.01 Blender-Einheiten.
import math
import bmesh
import bpy


def setup_render(width, height, samples=96, transparent=True):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except Exception:
        sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x = width
    sc.render.resolution_y = height
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Punchy'
    sc.cycles.max_bounces = 6


def clear_scene():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for c in list(bpy.data.curves):
        bpy.data.curves.remove(c)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
    for l in list(bpy.data.lights):
        bpy.data.lights.remove(l)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)


def world(strength=0.35, warm=(0.9, 0.62, 0.38), cold=(0.05, 0.07, 0.1)):
    w = bpy.context.scene.world or bpy.data.worlds.new('World')
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 2.5
    noise.inputs['Detail'].default_value = 3
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.45
    ramp.color_ramp.elements[0].color = (*cold, 1)
    ramp.color_ramp.elements[1].position = 0.7
    ramp.color_ramp.elements[1].color = (*warm, 1)
    nt.links.new(tc.outputs['Generated'], noise.inputs['Vector'])
    nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])


def camera_top(ortho_scale, x=0.0, y=0.0, z=20.0):
    cam = bpy.data.cameras.new('Cam')
    cam.type = 'ORTHO'
    cam.ortho_scale = ortho_scale
    cam.clip_end = 100
    ob = bpy.data.objects.new('Cam', cam)
    ob.location = (x, y, z)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.scene.camera = ob
    return ob


def area_light(name, loc, rot, size, energy, color=(1, 1, 1), size_y=None):
    l = bpy.data.lights.new(name, 'AREA')
    l.energy = energy
    l.color = color
    l.size = size
    if size_y:
        l.shape = 'RECTANGLE'
        l.size_y = size_y
    ob = bpy.data.objects.new(name, l)
    ob.location = loc
    ob.rotation_euler = [math.radians(a) for a in rot]
    bpy.context.scene.collection.objects.link(ob)
    return ob


def point_light(name, loc, energy, color=(1, 0.6, 0.3), radius=0.1):
    l = bpy.data.lights.new(name, 'POINT')
    l.energy = energy
    l.color = color
    l.shadow_soft_size = radius
    ob = bpy.data.objects.new(name, l)
    ob.location = loc
    bpy.context.scene.collection.objects.link(ob)
    return ob


def studio_lights(scale=1.0, key=600, rim=250):
    area_light('Key', (-3 * scale, 3 * scale, 6 * scale), (-30, -30, 0), 4 * scale, key * scale * scale, (1, 0.93, 0.85))
    area_light('Rim', (3 * scale, -3 * scale, 4 * scale), (40, 35, 0), 3 * scale, rim * scale * scale, (0.75, 0.85, 1))
    area_light('Top', (0, 0, 8 * scale), (0, 0, 0), 6 * scale, 120 * scale * scale, (1, 1, 1))


# ---------- Materialien ----------
def _noise_rough(nt, bsdf, base, spread, scale):
    tc = nt.nodes.new('ShaderNodeTexCoord')
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 10
    noise.inputs['Roughness'].default_value = 0.6
    nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (base - spread, base - spread, base - spread, 1)
    ramp.color_ramp.elements[1].color = (base + spread, base + spread, base + spread, 1)
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[1].position = 0.7
    nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Roughness'])
    # feine Kratzer als Relief
    n2 = nt.nodes.new('ShaderNodeTexNoise')
    n2.inputs['Scale'].default_value = scale * 6
    n2.inputs['Detail'].default_value = 12
    nt.links.new(tc.outputs['Object'], n2.inputs['Vector'])
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.12
    bump.inputs['Distance'].default_value = 0.002
    nt.links.new(n2.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])


def metal(name, color, rough=0.35, spread=0.12, scale=30.0, coat=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = 1.0
    b.inputs['Coat Weight'].default_value = coat
    _noise_rough(nt, b, rough, spread, scale)
    return m


def emissive(name, color, strength=6.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Emission Color'].default_value = (*color, 1)
    b.inputs['Emission Strength'].default_value = strength
    b.inputs['Roughness'].default_value = 0.3
    return m


def glass_dark(name, tint=(0.02, 0.025, 0.03), rough=0.12):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*tint, 1)
    b.inputs['Metallic'].default_value = 0.2
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = 0.6
    b.inputs['Coat Roughness'].default_value = 0.25
    return m


def plain(name, color, rough=0.6, metallic=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metallic
    return m


IRON = lambda: metal('Iron', (0.08, 0.085, 0.095), rough=0.42)
GUN = lambda: metal('Gunmetal', (0.17, 0.18, 0.2), rough=0.32)
BRASS = lambda: metal('Brass', (0.78, 0.5, 0.2), rough=0.28, spread=0.1)
GOLD = lambda: metal('Gold', (1.0, 0.7, 0.28), rough=0.18, spread=0.06)
STEEL = lambda: metal('Steel', (0.55, 0.57, 0.6), rough=0.25)


# ---------- Geometrie ----------
def hex_points(r, cx=0.0, cy=0.0, pointy=True):
    off = 90 if pointy else 0
    return [(cx + r * math.cos(math.radians(off + 60 * i)), cy + r * math.sin(math.radians(off + 60 * i))) for i in range(6)]


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def poly_ring(name, outer, inner, z0, z1, mat, bevel=0.01, segs=3):
    """Ring zwischen zwei Polygonen (gleiche Eckenzahl), extrudiert von z0 bis z1."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    n = len(outer)
    vo0 = [bm.verts.new((x, y, z0)) for x, y in outer]
    vi0 = [bm.verts.new((x, y, z0)) for x, y in inner]
    vo1 = [bm.verts.new((x, y, z1)) for x, y in outer]
    vi1 = [bm.verts.new((x, y, z1)) for x, y in inner]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((vo1[i], vo1[j], vi1[j], vi1[i]))  # oben
        bm.faces.new((vo0[j], vo0[i], vi0[i], vi0[j]))  # unten
        bm.faces.new((vo0[i], vo0[j], vo1[j], vo1[i]))  # außen
        bm.faces.new((vi0[j], vi0[i], vi1[i], vi1[j]))  # innen
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me))
    ob.data.materials.append(mat)
    if bevel:
        mod = ob.modifiers.new('Bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = segs
        mod.limit_method = 'ANGLE'
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def prism(name, pts, z0, z1, mat, bevel=0.01, segs=3):
    """Gefülltes Prisma aus einem Polygon."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    v0 = [bm.verts.new((x, y, z0)) for x, y in pts]
    v1 = [bm.verts.new((x, y, z1)) for x, y in pts]
    bm.faces.new(v1)
    bm.faces.new(list(reversed(v0)))
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((v0[i], v0[j], v1[j], v1[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me))
    ob.data.materials.append(mat)
    if bevel:
        mod = ob.modifiers.new('Bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = segs
        mod.limit_method = 'ANGLE'
    return ob


def rect_pts(x0, y0, x1, y1, ch=0.0):
    """Rechteck mit abgeschrägten Ecken (ch = Fase)."""
    if ch <= 0:
        return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    return [(x0 + ch, y0), (x1 - ch, y0), (x1, y0 + ch), (x1, y1 - ch), (x1 - ch, y1), (x0 + ch, y1), (x0, y1 - ch), (x0, y0 + ch)]


def bolt(name, x, y, z, r, mat, h=0.02):
    pts = hex_points(r, x, y, pointy=False)
    return prism(name, pts, z, z + h, mat, bevel=r * 0.25, segs=2)


def cylinder(name, x, y, z, r, depth, mat, verts=32, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=(x, y, z), rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat)
    mod = ob.modifiers.new('Bevel', 'BEVEL')
    mod.width = min(r, depth) * 0.15
    mod.segments = 3
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def render_to(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
