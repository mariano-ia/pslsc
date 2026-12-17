"""
Copia estática de la Home (con el bloque Holiday) para mostrarla fuera de WordPress y fuera de este repo,
colgada de una subcarpeta de otro sitio (ej. https://www.yacare.io/holidays/).

  python3 tools/holiday/export_preview.py <carpeta destino> [--base /holidays]

Qué hace:
  - pages/home.html pasa a ser index.html de la carpeta (sus "../" se vuelven "<base>/").
  - Copia el código que la Home carga (tokens/, native/_patterns/, native/home/, custom/) y SOLO los assets que
    usa la Home por defecto (los de otros heros y otras páginas no viajan).
  - Reescribe las rutas absolutas: /assets/… → <base>/assets/… ; los links del sitio (/joinus/, /news/…) van al
    sitio real y los de /home/ a la propia copia.
  - Marca la copia como vista previa: no se indexa (robots) y el vaho sale en cada carga (data-holiday-preview).
No toca nada de este repo: solo escribe en la carpeta destino (la borra y la vuelve a armar).
"""
import argparse
import os
import re
import shutil

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SITE = "https://www.portstluciesc.com"
# Bloques de la Home tal como se ve hoy sin parámetros (ver el ensamblador de pages/home.html).
BLOCKS = ["00-nav", "00c-holiday", "01f-hero-coach", "02-stats", "01e-banner-groundbreaking", "03-project",
          "04b-fixtures", "05-jersey", "06-founders", "07b-school", "08-news", "09-cierre-footer"]
CODE_DIRS = ["tokens", "native/_patterns", "native/home", "custom"]
ASSET_DIRS = ["assets/jersey360", "assets/holiday"]          # nombres armados por JS: van enteras
TEXT = (".html", ".css", ".js", ".json", ".svg")
ASSET_RE = re.compile(r"(?:\.\.)?/assets/[A-Za-z0-9_./%-]+\.(?:webp|png|jpe?g|svg|gif|avif|ico|mp4|webm|otf|ttf|woff2?|json)")

ap = argparse.ArgumentParser()
ap.add_argument("dest")
ap.add_argument("--base", default="/holidays")
args = ap.parse_args()
BASE = "/" + args.base.strip("/")
DEST = os.path.abspath(args.dest)
assert not DEST.startswith(REPO + os.sep) and DEST != REPO, "el destino va fuera de este repo"


def skip(name):                       # duplicados del sync del Escritorio ("archivo 2.ext") y basura del sistema
    return name.startswith(".") or re.search(r" \d+(\.[A-Za-z0-9]+)?$", name) is not None


def rewrite(text):
    text = re.sub(r"(?<![\w.])/assets/", BASE + "/assets/", text)
    text = re.sub(r'href="/home/(#[^"]*)?"', lambda m: f'href="{BASE}/{m.group(1) or ""}"', text)
    text = re.sub(r'href="/(?!' + re.escape(BASE.strip("/")) + r'/)([a-z0-9][^"]*)"', lambda m: f'href="{SITE}/{m.group(1)}"', text)
    return text


def put(rel, data=None, text=None):
    path = os.path.join(DEST, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if text is not None:
        open(path, "w", encoding="utf-8").write(text)
    else:
        shutil.copyfile(os.path.join(REPO, data), path)


if os.path.isdir(DEST):
    shutil.rmtree(DEST)
os.makedirs(DEST)

assets, scanned = set(), 0
def scan(rel, text):
    global scanned
    scanned += 1
    for m in ASSET_RE.findall(text):
        assets.add(m.lstrip(".").lstrip("/"))

# código
default_files = {f"native/home/{b}{ext}" for b in BLOCKS for ext in (".html", ".css", ".js")}
for d in CODE_DIRS:
    for root, dirs, files in os.walk(os.path.join(REPO, d)):
        dirs[:] = [x for x in dirs if not skip(x) and x != "__pycache__"]
        for name in files:
            if skip(name):
                continue
            rel = os.path.relpath(os.path.join(root, name), REPO)
            if name.endswith(TEXT):
                src = open(os.path.join(REPO, rel), encoding="utf-8").read()
                if d != "native/home" or rel in default_files:      # los assets de otros heros no viajan
                    scan(rel, src)
                put(rel, text=rewrite(src))
            else:
                put(rel, data=rel)

# la página
page = open(os.path.join(REPO, "pages/home.html"), encoding="utf-8").read()
scan("pages/home.html", page)
# Rutas absolutas con la base, no "./": así la página también anda si se entra sin la barra final (…/holidays).
page = re.sub(r"""(["'`(])\.\./""", lambda m: m.group(1) + BASE + "/", page)
page = rewrite(page)
page, n1 = re.subn(r"<html([^>]*)>", r"<html\1 data-holiday-preview>", page, count=1)
page, n2 = re.subn(r"(<meta charset=[^>]*>)", r'\1\n  <meta name="robots" content="noindex, nofollow" />', page, count=1)
assert n1 == 1 and n2 == 1, "no encontré <html> o <meta charset> en pages/home.html"
put("index.html", text=page)

# assets
for d in ASSET_DIRS:
    for name in sorted(os.listdir(os.path.join(REPO, d))):
        if not skip(name) and os.path.isfile(os.path.join(REPO, d, name)):
            assets.add(f"{d}/{name}")
missing = []
for rel in sorted(assets):
    if os.path.isfile(os.path.join(REPO, rel)):
        put(rel, data=rel)
    else:
        missing.append(rel)

total = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(DEST) for f in fs)
count = sum(len(fs) for _, _, fs in os.walk(DEST))
print(f"{count} archivos · {total / 1048576:.1f} MB → {DEST}  (base {BASE}/)")
if missing:
    print("referenciados pero no están en el repo (se omiten):", ", ".join(missing[:12]))
