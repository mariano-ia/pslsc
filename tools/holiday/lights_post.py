"""
Guirnalda navideña — posproceso de los renders de tools/holiday/lights_scene.py.

  off.npy      → assets/holiday/lights-plate.webp   el tramo apagado, con alfa; se repite en horizontal
  bulb-NN.npy  → assets/holiday/bulb-NN.webp        cada bombita encendida: vidrio, filamento, resplandor y
                                                    la luz que derrama. Va ENCIMA del tramo, con alfa normal.
  …            → assets/holiday/lights.json         medidas (px de CSS) para ubicar cada bombita
  …            → <build>/preview.png                todo prendido sobre fondo oscuro, para mirar

El resplandor se calcula acá (suma de desenfoques sobre el render en alto rango), no en el navegador.
Cada bombita encendida se guarda "despremultiplicada": alfa = cuánta luz hay, color = el tono. Así se compone
con alfa normal (sin mix-blend-mode) y se puede prender y apagar moviendo solo la opacidad.

  python3 tools/holiday/lights_post.py [--build tools/holiday/build] [--out assets/holiday]
"""
import argparse
import json
import os

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ap = argparse.ArgumentParser()
ap.add_argument("--build", default="tools/holiday/build")
ap.add_argument("--out", default="assets/holiday")
ap.add_argument("--preview-only", action="store_true")
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
meta = json.load(open(os.path.join(args.build, "meta.json")))
S = meta["scale"]                       # px de render por px de CSS
RW, RH = meta["render"]
PXCM = meta["px_cm"] * S                # px de render por cm
M = int(round(meta["margin_cm"] * PXCM))
TW = int(round(meta["tile_cm"] * PXCM))

# ── ajustes de look ──
OFF_EXPOSURE = 1.05      # la guirnalda apagada: se ve, pero en penumbra (el sitio es oscuro)
ON_EXPOSURE = 0.9
# resplandor: (sigma en px de CSS, peso). El angosto pega el brillo al vidrio; el ancho es la luz en el aire.
BLOOM = [(1.6, 0.22), (5.0, 0.11), (15.0, 0.060), (44.0, 0.032)]
SPRITE_W = 320           # ancho (px de CSS) del recorte de cada bombita encendida
PLATE_H = 150            # alto (px de CSS) del tramo apagado
QUALITY = 88


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def tonemap(x, exposure):
    return srgb(1.0 - np.exp(-exposure * np.maximum(x, 0)))


def load(name):
    return np.load(os.path.join(args.build, name + ".npy")).astype(np.float32)


def bloom(rgb):
    out = rgb.copy()
    for sigma, weight in BLOOM:
        s = sigma * S
        out += weight * np.stack([gaussian_filter(rgb[..., c], s, mode="constant") for c in range(3)], axis=-1)
    return out


def edge_fade(w, h, side=0.16, bottom=0.22):
    """Ventana: 1 en el centro, 0 en los costados y abajo, para que el recorte no tenga borde."""
    x = np.linspace(0, 1, w)
    y = np.linspace(0, 1, h)
    fx = np.clip(np.minimum(x, 1 - x) / side, 0, 1)
    fy = np.clip((1 - y) / bottom, 0, 1)
    smooth = lambda t: t * t * (3 - 2 * t)
    return smooth(fy)[:, None] * smooth(fx)[None, :]


# ── tramo apagado ──
off = load("off")
alpha = np.clip(off[..., 3], 0, 1)
rgb = off[..., :3] / np.maximum(alpha[..., None], 1e-4)        # el EXR viene premultiplicado
plate = np.dstack([tonemap(rgb, OFF_EXPOSURE), alpha])
ph = int(PLATE_H * S)
plate_tile = plate[:ph, M:M + TW]
assert plate[ph:, :, 3].max() < 0.02, "el tramo apagado se corta: subir PLATE_H"

# ── bombitas ──
sprites = []
lit_sum = np.zeros((RH, RW, 3), np.float32)
for b in meta["bulbs"]:
    path = os.path.join(args.build, f"bulb-{b['k']:02d}.npy")
    if not os.path.exists(path):
        continue
    hdr = bloom(load(f"bulb-{b['k']:02d}")[..., :3])
    lit_sum += hdr
    disp = tonemap(hdr, ON_EXPOSURE)
    cx = int(round(b["center"][0]))
    half = int(SPRITE_W * S / 2)
    x0 = cx - half
    crop = disp[:, x0:x0 + 2 * half]
    a = crop.max(axis=-1)
    col = crop / np.maximum(a[..., None], 1e-4)
    a = a * edge_fade(crop.shape[1], crop.shape[0])
    sprites.append({"k": b["k"], "color": b["color"], "x": round((x0 - M) / S, 2), "rgba": np.dstack([col, a]),
                    "cx": round((b["center"][0] - M) / S, 2), "cy": round(b["center"][1] / S, 2)})


def save_webp(arr, path, quality=QUALITY):
    im = Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8), "RGBA")
    im.save(path, "WEBP", quality=quality, method=6, alpha_quality=100)
    return os.path.getsize(path)


# ── vista previa: todo prendido sobre el fondo del sitio ──
def over(dst, src_rgba, x, y=0):
    h, w = src_rgba.shape[:2]
    x0, x1 = max(x, 0), min(x + w, dst.shape[1])
    if x1 <= x0:
        return
    s = src_rgba[: dst.shape[0] - y, x0 - x:x1 - x]
    d = dst[y:y + s.shape[0], x0:x1]
    d[:] = s[..., :3] * s[..., 3:4] + d * (1 - s[..., 3:4])


def preview(path, lit=None, repeats=2):
    w = TW * repeats
    canvas = np.zeros((RH, w, 3), np.float32) + np.array([12, 12, 10], np.float32) / 255
    for r in range(repeats):
        over(canvas, plate_tile, r * TW)
    for r in range(-1, repeats + 1):
        for sp in sprites:
            if lit is None or sp["k"] in lit:
                over(canvas, sp["rgba"], int(round(sp["x"] * S)) + r * TW)
    Image.fromarray((np.clip(canvas, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path)


preview(os.path.join(args.build, "preview.png"))
preview(os.path.join(args.build, "preview-off.png"), lit=set())
print("preview →", os.path.join(args.build, "preview.png"))
if args.preview_only:
    raise SystemExit

total = save_webp(plate_tile, os.path.join(args.out, "lights-plate.webp"), 90)
print(f"lights-plate.webp  {plate_tile.shape[1]}x{plate_tile.shape[0]}  {total / 1024:.0f} KB")
for sp in sprites:
    n = save_webp(sp["rgba"], os.path.join(args.out, f"bulb-{sp['k']:02d}.webp"))
    total += n
    print(f"bulb-{sp['k']:02d}.webp  {sp['rgba'].shape[1]}x{sp['rgba'].shape[0]}  {n / 1024:.0f} KB  ({sp['color']})")
manifest = {
    "tile": round(TW / S), "plateHeight": PLATE_H, "spriteWidth": SPRITE_W, "spriteHeight": round(RH / S),
    "bulbs": [{"k": sp["k"], "color": sp["color"], "x": sp["x"], "cx": sp["cx"], "cy": sp["cy"]} for sp in sprites],
}
json.dump(manifest, open(os.path.join(args.out, "lights.json"), "w"), indent=1)
# La constante LIGHTS del bloque sale de acá, para que el JS nunca quede desfasado del render.
js_path = "native/home/00c-holiday.js"
if os.path.exists(js_path):
    import re
    js = open(js_path, encoding="utf-8").read()
    line = "const LIGHTS = { tile: %d, sprite: %d, bulbs: [%s] };" % (
        manifest["tile"], SPRITE_W, ", ".join("%g" % b["x"] for b in manifest["bulbs"]))
    js2 = re.sub(r"(/\* LIGHTS:BEGIN[^\n]*\n).*?(\n/\* LIGHTS:END \*/)", lambda m: m.group(1) + line + m.group(2), js, flags=re.S)
    if js2 != js:
        open(js_path, "w", encoding="utf-8").write(js2)
        print("LIGHTS actualizado en", js_path)
print(f"total {total / 1024:.0f} KB → {args.out}")
print(json.dumps(manifest))
