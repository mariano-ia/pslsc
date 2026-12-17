"""
Guirnalda navideña (mini lights clásicas, multicolor) — escena y renders en Blender/Cycles.

Blender se usa como estudio de fotos: modela UN tramo que se repite (dos ondas, diez bombitas) y saca
  - off.npy        la guirnalda apagada (cable, zócalos y vidrio), con alfa
  - bulb-NN.npy    lo que aporta CADA bombita encendida, sola y sobre negro (el vidrio, el filamento
                   y la luz que derrama sobre el cable y las vecinas)
  - meta.json      medidas del encuadre y dónde cae cada bombita
Después tools/holiday/lights_post.py les suma el resplandor, los pasa a WebP y arma el manifiesto.
El sitio solo apila esas imágenes y les mueve la opacidad: no hay 3D en el navegador.

Sin ventana, desde la raíz del repo:
  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/holiday/lights_scene.py -- --out tools/holiday/build

Unidades: 1 unidad de Blender = 1 cm. El tramo mide 60 cm (840 px de CSS a 14 px/cm).
"""
import argparse
import json
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--out", default="tools/holiday/build")
ap.add_argument("--samples", type=int, default=256)
ap.add_argument("--scale", type=float, default=2.0, help="densidad del render respecto del px de CSS")
ap.add_argument("--only", default="", help="'off' o 'bulbs' para rehacer una parte; vacío = todo")
ap.add_argument("--bulbs", default="", help="índices separados por coma (para probar): 0,3")
ap.add_argument("--seed", type=int, default=11)
args = ap.parse_args(argv)
OUT = os.path.abspath(args.out)
os.makedirs(OUT, exist_ok=True)

# ───────────── medidas ─────────────
PX_CM = 14.0          # px de CSS por cm
TILE = 60.0           # ancho del tramo que se repite (cm) → 840 px
SWAG = 30.0           # cada onda
MARGIN = 12.0         # aire a cada lado del tramo en el render (para la luz que cruza el borde)
HEIGHT = 20.0         # alto del encuadre (cm) → 280 px; arriba es el borde de la nav
HOOK_UP = 0.8         # los ganchos quedan apenas arriba del encuadre (escondidos tras la nav)
SAGS = (4.3, 3.7)     # cuánto cuelga cada onda (las dos del tramo no son iguales)
PER_SWAG = 5
N_BULBS = 10          # bombitas del tramo
STRAND_R = 0.13       # radio de cada cable
HELIX_R = 0.145       # radio de la trenza
PITCH = 1.9           # paso de la trenza (cm por vuelta)

# Colores clásicos, en el orden fijo de una tira de verdad: rojo, verde, ámbar, azul, rosa.
COLORS = [
    ("red",   (1.00, 0.014, 0.008), (0.92, 0.07, 0.05)),
    ("green", (0.012, 0.850, 0.070), (0.07, 0.74, 0.14)),
    ("amber", (1.00, 0.400, 0.012), (0.96, 0.52, 0.07)),
    ("blue",  (0.012, 0.070, 1.000), (0.07, 0.16, 0.92)),
    ("pink",  (1.00, 0.028, 0.340), (0.93, 0.10, 0.44)),
]
SHELL_POWER = 3.3      # emisión del vidrio encendido
FILAMENT_POWER = 260.0
CORE_POWER = 38.0      # el halo blanco-cálido alrededor del filamento (lo que la cámara "quema")
SPILL_WATTS = 200.0    # luz puntual de color: lo que la bombita derrama sobre el cable y las vecinas

rng = random.Random(args.seed)
# Inclinación de cada bombita del tramo (periódica: la 0 de un tramo es igual a la 0 del siguiente).
TILT = []
for k in range(N_BULBS):
    a = max(-46, min(46, rng.gauss(0, 20)))      # en el plano (grados)
    b = max(-34, min(34, rng.gauss(0, 17)))      # hacia la cámara / hacia atrás
    jitter = rng.uniform(-0.035, 0.035)          # posición a lo largo de la onda
    front = rng.choice((-1, 1)) * rng.uniform(0.02, 0.10)
    gain = rng.uniform(0.84, 1.12)               # no todas brillan igual
    TILT.append((a, b, jitter, front, gain))


# ───────────── escena limpia ─────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
coll = scene.collection


def link(obj):
    coll.objects.link(obj)
    return obj


def principled(mat):
    mat.use_nodes = True
    return mat.node_tree.nodes["Principled BSDF"]


# ───────────── materiales ─────────────
def mat_plastic(name, color, rough=0.42, coat=0.15):
    m = bpy.data.materials.new(name)
    p = principled(m)
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Specular IOR Level"].default_value = 0.5
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = 0.12
    return m


MAT_WIRE = mat_plastic("wire", (0.007, 0.062, 0.020), 0.30, coat=0.4)
MAT_SOCKET = mat_plastic("socket", (0.006, 0.056, 0.018), 0.42, coat=0.22)
MAT_BASE = mat_plastic("bulb-base", (0.010, 0.070, 0.026), 0.5)

MAT_POST = bpy.data.materials.new("post")
_p = principled(MAT_POST)
_p.inputs["Base Color"].default_value = (0.62, 0.60, 0.56, 1)
_p.inputs["Metallic"].default_value = 1.0
_p.inputs["Roughness"].default_value = 0.3

MAT_BEAD = bpy.data.materials.new("bead")
_p = principled(MAT_BEAD)
_p.inputs["Base Color"].default_value = (0.9, 0.9, 0.9, 1)
_p.inputs["Transmission Weight"].default_value = 1.0
_p.inputs["Roughness"].default_value = 0.1


def mat_glass(name, tint_emit, tint_glass):
    """Vidrio de color. Encendido, además emite (más cerca del filamento que en la base y la punta)."""
    m = bpy.data.materials.new(name)
    nt = m.node_tree if m.use_nodes else None
    p = principled(m)
    nt = m.node_tree
    p.inputs["Base Color"].default_value = (*tint_glass, 1)
    p.inputs["Transmission Weight"].default_value = 1.0
    p.inputs["Roughness"].default_value = 0.10
    p.inputs["IOR"].default_value = 1.5
    p.inputs["Emission Color"].default_value = (*tint_emit, 1)
    power = nt.nodes.new("ShaderNodeValue")
    power.name = power.label = "power"
    power.outputs[0].default_value = 0.0
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeMapRange")           # z del vidrio (1.4 … 3.45) → 0 … 1
    ramp.inputs["From Min"].default_value = 1.45
    ramp.inputs["From Max"].default_value = 3.45
    curve = nt.nodes.new("ShaderNodeValToRGB")
    cr = curve.color_ramp
    cr.interpolation = "B_SPLINE"
    cr.elements[0].position, cr.elements[0].color = 0.0, (0.30, 0.30, 0.30, 1)
    cr.elements[1].position, cr.elements[1].color = 1.0, (0.40, 0.40, 0.40, 1)
    mid = cr.elements.new(0.46)
    mid.color = (1, 1, 1, 1)
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Value"])
    nt.links.new(ramp.outputs["Result"], curve.inputs["Fac"])
    nt.links.new(curve.outputs["Color"], mul.inputs[0])
    nt.links.new(power.outputs[0], mul.inputs[1])
    nt.links.new(mul.outputs[0], p.inputs["Emission Strength"])
    return m


def mat_filament(name):
    m = bpy.data.materials.new(name)
    p = principled(m)
    nt = m.node_tree
    p.inputs["Base Color"].default_value = (0.05, 0.04, 0.03, 1)
    p.inputs["Roughness"].default_value = 0.4
    p.inputs["Metallic"].default_value = 1.0
    p.inputs["Emission Color"].default_value = (1.0, 0.74, 0.42, 1)
    power = nt.nodes.new("ShaderNodeValue")
    power.name = power.label = "power"
    power.outputs[0].default_value = 0.0
    nt.links.new(power.outputs[0], p.inputs["Emission Strength"])
    m.cycles.emission_sampling = "NONE"      # se ve, pero no ilumina: de eso se ocupa la luz puntual de color
    return m


def mat_core(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    add = nt.nodes.new("ShaderNodeAddShader")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (1.0, 0.80, 0.52, 1)
    power = nt.nodes.new("ShaderNodeValue")
    power.name = power.label = "power"
    power.outputs[0].default_value = 0.0
    nt.links.new(power.outputs[0], em.inputs["Strength"])
    nt.links.new(tr.outputs[0], add.inputs[0])
    nt.links.new(em.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs["Surface"])
    m.cycles.emission_sampling = "NONE"
    return m


# ───────────── geometría ─────────────
def lathe(name, profile, seg=32):
    """Sólido de revolución alrededor de Z. profile = [(radio, z), …]"""
    verts, faces = [], []
    for r, z in profile:
        for k in range(seg):
            a = 2 * math.pi * k / seg
            verts.append((r * math.cos(a), r * math.sin(a), z))
    for i in range(len(profile) - 1):
        for k in range(seg):
            a, b = i * seg + k, i * seg + (k + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    return mesh


# El eje +Z de la malla es "hacia la punta": 0 = arriba del zócalo, 3.45 = punta del vidrio.
SOCKET_PROFILE = [
    (0.00, -0.06), (0.27, -0.06), (0.345, 0.00), (0.37, 0.10), (0.37, 0.22), (0.405, 0.26), (0.405, 0.36),
    (0.365, 0.40), (0.36, 1.16), (0.40, 1.21), (0.40, 1.44), (0.37, 1.50), (0.27, 1.50), (0.26, 1.34), (0.00, 1.34),
]
BASE_PROFILE = [(0.00, 1.30), (0.235, 1.30), (0.235, 1.50), (0.215, 1.56), (0.00, 1.56)]
GLASS_PROFILE = [
    (0.195, 1.42), (0.225, 1.52), (0.285, 1.72), (0.312, 2.00), (0.318, 2.35), (0.300, 2.68), (0.250, 2.98),
    (0.170, 3.22), (0.092, 3.35), (0.046, 3.41), (0.00, 3.45),
]


def curve_obj(name, points, radius, mat, res=6):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    sp = cu.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for p, co in zip(sp.points, points):
        p.co = (co[0], co[1], co[2], 1)
    cu.bevel_depth = radius
    cu.bevel_resolution = res
    cu.use_fill_caps = True
    ob = link(bpy.data.objects.new(name, cu))
    ob.data.materials.append(mat)
    return ob


def swag_points(x0, sag, n=700):
    """Centro del cable de una onda: parábola entre dos ganchos. Devuelve puntos, tangentes y largo acumulado."""
    pts = []
    for i in range(n + 1):
        u = i / n
        pts.append(Vector((x0 + u * SWAG, HOOK_UP - (sag + HOOK_UP) * 4 * u * (1 - u), 0)))
    tans, acc = [], [0.0]
    for i in range(len(pts)):
        a, b = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
        tans.append((b - a).normalized())
        if i:
            acc.append(acc[-1] + (pts[i] - pts[i - 1]).length)
    return pts, tans, acc


BULBS = []      # bombitas del tramo central: {k, glass, filament, lamp, center}


def build_bulb(gidx, origin, tangent):
    k = gidx % N_BULBS
    cname, emit, tint = COLORS[k % len(COLORS)]
    a, b, _, front, gain = TILT[k]
    # Cuelga hacia abajo, con su inclinación propia; el zócalo sale perpendicular al cable, no a plomo.
    down = Vector((0, -1, 0)).lerp(Vector((tangent.y, -tangent.x, 0)), 0.35).normalized()
    ra, rb = math.radians(a), math.radians(b)
    d = Vector((down.x * math.cos(ra) - down.y * math.sin(ra), down.x * math.sin(ra) + down.y * math.cos(ra), 0))
    d = Vector((d.x * math.cos(rb), d.y * math.cos(rb), math.sin(rb))).normalized()
    rot = d.to_track_quat("Z", "Y")
    loc = origin + Vector((0, 0, front)) - d * 0.05
    central = 0 <= gidx < N_BULBS
    tag = f"{gidx:+03d}"

    def place(ob):
        ob.rotation_mode = "QUATERNION"
        ob.rotation_quaternion = rot
        ob.location = loc
        return ob

    sock = place(link(bpy.data.objects.new(f"socket{tag}", lathe(f"socket{tag}", SOCKET_PROFILE))))
    sock.data.materials.append(MAT_SOCKET)
    sock.modifiers.new("sub", "SUBSURF").render_levels = 1
    base = place(link(bpy.data.objects.new(f"base{tag}", lathe(f"base{tag}", BASE_PROFILE, 24))))
    base.data.materials.append(MAT_BASE)

    gmat = mat_glass(f"glass{tag}", emit, tint)
    glass = place(link(bpy.data.objects.new(f"glass{tag}", lathe(f"glass{tag}", GLASS_PROFILE))))
    glass.data.materials.append(gmat)
    sub = glass.modifiers.new("sub", "SUBSURF")
    sub.levels = sub.render_levels = 2
    sol = glass.modifiers.new("wall", "SOLIDIFY")
    sol.thickness = 0.032
    sol.offset = -1
    glass.visible_shadow = False       # la luz de adentro tiene que poder salir

    # Adentro: dos postes, la perla de vidrio que los une y el filamento.
    fmat = mat_filament(f"filament{tag}")
    for sx in (-1, 1):
        post = place(curve_obj(f"post{tag}{sx}", [(sx * 0.075, 0, 1.50), (sx * 0.085, 0, 1.95), (sx * 0.07, 0, 2.36)], 0.014, MAT_POST, 2))
        post.visible_shadow = False
    bead = place(link(bpy.data.objects.new(f"bead{tag}", lathe(f"bead{tag}", [(0, 1.84), (0.075, 1.87), (0.10, 1.93), (0.075, 1.99), (0, 2.02)], 16))))
    bead.data.materials.append(MAT_BEAD)
    bead.scale = (1.25, 0.8, 1)
    bead.visible_shadow = False
    arc = [(-0.07 + 0.14 * i / 16, 0.012 * math.sin(i * 2.4), 2.36 + 0.07 * math.sin(math.pi * i / 16)) for i in range(17)]
    fil = place(curve_obj(f"filament{tag}", arc, 0.011, fmat, 2))
    fil.visible_shadow = False

    cmat = mat_core(f"core{tag}")
    core = place(link(bpy.data.objects.new(f"core{tag}", lathe(f"core{tag}", [(0, 2.20), (0.060, 2.26), (0.095, 2.39), (0.060, 2.52), (0, 2.58)], 16))))
    core.data.materials.append(cmat)
    core.modifiers.new("sub", "SUBSURF").render_levels = 2
    core.visible_shadow = False

    lamp_data = bpy.data.lights.new(f"spill{tag}", "POINT")
    lamp_data.color = emit
    lamp_data.energy = SPILL_WATTS
    lamp_data.shadow_soft_size = 0.22
    lamp = link(bpy.data.objects.new(f"spill{tag}", lamp_data))
    lamp.location = loc + d * 2.6
    lamp.visible_camera = False
    lamp.hide_render = True

    if central:
        BULBS.append({"k": k, "color": cname, "glass": gmat, "filament": fmat, "core": cmat, "lamp": lamp, "gain": gain,
                      "center": loc + d * 2.45, "tip": loc + d * 3.45, "top": loc.copy()})


# Ondas: una de más a cada lado del tramo, para que la luz que cruza el borde tenga a quién pegarle.
for s in range(-1, 3):
    pts, tans, acc = swag_points(s * SWAG, SAGS[s % 2])
    total = acc[-1]
    for j in range(2):
        strand = []
        for p, t, a in zip(pts, tans, acc):
            n = Vector((-t.y, t.x, 0))
            th = 2 * math.pi * a / PITCH + j * math.pi + s * 0.7
            strand.append(p + HELIX_R * (math.cos(th) * n + math.sin(th) * Vector((0, 0, 1))))
        curve_obj(f"wire{s}{j}", strand, STRAND_R, MAT_WIRE)
    for i in range(PER_SWAG):
        gidx = s * PER_SWAG + i
        f = (i + 0.5) / PER_SWAG + TILT[gidx % N_BULBS][2]
        target = f * total
        idx = min(range(len(acc)), key=lambda q: abs(acc[q] - target))
        build_bulb(gidx, pts[idx], tans[idx])

BULBS.sort(key=lambda b: b["k"])

# ───────────── cámara ortográfica (sin perspectiva: el tramo tiene que repetirse sin costura) ─────────────
FRAME_W = TILE + 2 * MARGIN
cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam_data.ortho_scale = FRAME_W
cam_data.clip_start, cam_data.clip_end = 1, 500
cam = link(bpy.data.objects.new("cam", cam_data))
cam.location = (TILE / 2, -HEIGHT / 2, 100)
scene.camera = cam
RW = int(round(FRAME_W * PX_CM * args.scale))
RH = int(round(HEIGHT * PX_CM * args.scale))
scene.render.resolution_x, scene.render.resolution_y = RW, RH
scene.render.resolution_percentage = 100


def to_px(v):
    return [(v.x + MARGIN) / FRAME_W * RW, (-v.y) / HEIGHT * RH]


# ───────────── luz de ambiente (solo para la toma apagada) ─────────────
world = bpy.data.worlds.new("world")
world.use_nodes = True
scene.world = world
wn = world.node_tree
bg = wn.nodes["Background"]
env = wn.nodes.new("ShaderNodeTexEnvironment")
hdri = os.path.join(bpy.utils.resource_path("LOCAL"), "datafiles", "studiolights", "world", "interior.exr")
env.image = bpy.data.images.load(hdri)
mapping = wn.nodes.new("ShaderNodeMapping")
mapping.inputs["Rotation"].default_value = (0, 0, math.radians(215))
tcw = wn.nodes.new("ShaderNodeTexCoord")
wn.links.new(tcw.outputs["Generated"], mapping.inputs["Vector"])
wn.links.new(mapping.outputs["Vector"], env.inputs["Vector"])
wn.links.new(env.outputs["Color"], bg.inputs["Color"])
AMBIENT = 0.26

key_data = bpy.data.lights.new("key", "AREA")
key_data.shape = "RECTANGLE"
key_data.size, key_data.size_y = 110, 26
key_data.energy = 46000
key_data.color = (1.0, 0.96, 0.9)
key = link(bpy.data.objects.new("key", key_data))
key.location = (TILE / 2 - 20, 55, 85)
key.rotation_euler = (math.radians(-38), math.radians(-8), 0)

# ───────────── Cycles ─────────────
scene.render.engine = "CYCLES"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for dev in prefs.devices:
        dev.use = True
    scene.cycles.device = "GPU"
except Exception as err:                      # sin GPU sigue en CPU
    print("GPU no disponible:", err)
cy = scene.cycles
cy.samples = args.samples
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.01
cy.use_denoising = True
cy.max_bounces, cy.transmission_bounces, cy.glossy_bounces, cy.diffuse_bounces = 14, 14, 6, 3
cy.caustics_reflective = cy.caustics_refractive = False
cy.sample_clamp_indirect = 8
scene.render.film_transparent = True
scene.view_settings.view_transform = "Standard"
img = scene.render.image_settings
if hasattr(img, "media_type"):
    img.media_type = "IMAGE"
img.file_format = "OPEN_EXR"
img.color_mode = "RGBA"
img.color_depth = "32"


def render(name):
    path = os.path.join(OUT, name + ".exr")
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path)
    w, h = im.size
    buf = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(buf)
    bpy.data.images.remove(im)
    arr = buf.reshape(h, w, 4)[::-1]          # Blender cuenta las filas desde abajo
    np.save(os.path.join(OUT, name + ".npy"), arr.astype(np.float16))
    os.remove(path)
    print(f"[holiday] {name}: {w}x{h}  max={float(arr[..., :3].max()):.2f}")


def set_on(bulb, on):
    g = bulb["gain"] if on else 0.0
    bulb["glass"].node_tree.nodes["power"].outputs[0].default_value = SHELL_POWER * g
    bulb["filament"].node_tree.nodes["power"].outputs[0].default_value = FILAMENT_POWER * g
    bulb["core"].node_tree.nodes["power"].outputs[0].default_value = CORE_POWER * g
    bulb["lamp"].data.energy = SPILL_WATTS * g
    bulb["lamp"].hide_render = not on


only_bulbs = [int(x) for x in args.bulbs.split(",") if x.strip() != ""]

if args.only in ("", "off"):
    bg.inputs["Strength"].default_value = AMBIENT
    key.hide_render = False
    render("off")

if args.only in ("", "bulbs"):
    bg.inputs["Strength"].default_value = 0.0
    key.hide_render = True
    for bulb in BULBS:
        if only_bulbs and bulb["k"] not in only_bulbs:
            continue
        set_on(bulb, True)
        render(f"bulb-{bulb['k']:02d}")
        set_on(bulb, False)

meta = {
    "scale": args.scale, "px_cm": PX_CM, "tile_cm": TILE, "margin_cm": MARGIN, "height_cm": HEIGHT,
    "render": [RW, RH],
    "bulbs": [{"k": b["k"], "color": b["color"], "center": to_px(b["center"]), "tip": to_px(b["tip"]), "top": to_px(b["top"])} for b in BULBS],
}
with open(os.path.join(OUT, "meta.json"), "w") as fh:
    json.dump(meta, fh, indent=1)
print("[holiday] listo →", OUT)
