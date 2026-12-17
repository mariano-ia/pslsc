#!/usr/bin/env python3
"""
Compilador de bloques PSL SC para WordPress (constructor visual, widget "HTML").
Genera un archivo autocontenido por bloque en dist/blocks/, listo para copiar y pegar.

Cada bloque:
  - CSS namespaceado bajo .pslsc (no pisa el template, ni el template lo pisa a él)
  - fuentes y assets HOSTEADOS una vez (ASSET_BASE), referenciados por URL
  - JS como data: URI en el atributo src  (WordPress corrompe el JS que va como texto
    dentro de <script>: ve el `<` de `a < b`, cree que abre una etiqueta y escapa los `&`,
    rompiendo `a && b` -> `a &#038;&#038; b`. En los atributos no entra.)
  - full-bleed sin alignfull  +  franja de autodiagnóstico al pie

Correr:  python3 tools/build-blocks.py               (todos)
         python3 tools/build-blocks.py 01b-hero-coleccion t01-coach   (solo esos: no toca los demás de dist/)
Requiere las fuentes subseteadas en <scratchpad>/allfonts/ (ver tools/README.md).
"""
import re, base64, os, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS_DIR = os.environ.get("PSL_FONTS_DIR", "")  # dir con los .woff2 subseteados (para verificar tamaños)
NS = ".pslsc"

# ─────────────────────────────────────────────────────────────── CONFIG
# Decisión del cliente (2026-07-10): dejar los placeholders TAL CUAL. El desarrollador de WordPress
# hace un find-and-replace de estos 4 tokens cuando tenga las URLs reales (ver dist/UPLOAD.md §2).
# __URL_SCHOOL__ (link de la Soccer School) va escrito tal cual en el HTML de 07b-school y del footer: mismo find-and-replace.
# Alternativa equivalente: poner acá los valores reales y re-correr el build.
ASSET_BASE = "__PSL_ASSET_BASE__/"           # ej. "https://www.portstluciesc.com/wp-content/uploads/psl/"
PERMALINKS = {
    "home.html":     "__URL_HOME__",         # ej. "/"          (o "/home/")
    "sumate.html":   "__URL_SUMATE__",       # ej. "/become-a-founder/"
    "partners.html": "__URL_PARTNERS__",     # ej. "/partners/"
}

# Bloques a compilar. Nav (00) y News (08) quedan fuera: son nativos del template de USL.
BLOCKS = [
    ("home", "00c-holiday"),          # Navidad 2026: guirnalda + nieve + vidrio empañado. Se pega en cualquier parte de la Home; se apaga solo por fecha
    ("home", "01-hero"),
    ("home", "01b-hero-coleccion"),   # campaña Charter Collection: se pega EN LUGAR de 01-hero
    ("home", "01c-coleccion"),        # con hero 01d o al terminar la campaña: va DEBAJO de 02-stats (presentación del Head Coach)
    ("home", "01d-hero-groundbreaking"),  # primera palada (hasta el 12/12): se pega EN LUGAR de 01-hero / 01b
    ("home", "01e-banner-groundbreaking"),  # después de la palada (desde el 14/12): en pasado, contador para arriba, DEBAJO de 02-stats
    ("home", "01f-hero-coach"),       # desde el 14/12: Juani de portada (solo presentación), EN LUGAR de 01-hero / 01d
    ("home", "02-stats"), ("home", "03-project"), ("home", "04-proof"),
    ("home", "04b-fixtures"), ("home", "05-jersey"), ("home", "06-founders"),
    ("home", "07b-school"),   # 07-academy ya no va en la Home (lo reemplaza 07b)
    ("home", "09-cierre-footer"),
    ("sumate", "s01-hero"), ("sumate", "s02-benefits"), ("sumate", "s03-plans"),
    ("sumate", "s05-faq"), ("sumate", "s06-cta"),
    ("partners", "p01-hero"), ("partners", "p01b-partners"), ("partners", "p02-opportunity"),
    ("partners", "p03-value"), ("partners", "p04-traction"), ("partners", "p05-contact"),
    ("academy", "a01-hero"), ("academy", "a02-pathway"), ("academy", "a03-method"),
    ("academy", "a05-parents"), ("academy", "a06-faq"), ("academy", "a07-tryouts"),
    ("staff", "st01-staff"),
    ("team", "t02-front-office"),                          # Front Office: reemplaza a /staff/, se puede publicar ya
    ("team", "t00-soccer-staff"), ("team", "t01-coach"),   # Soccer Staff y ficha del DT: desde el viernes del reveal
    # ("team", "t03-roster"),                              # Roster: en pausa (Martín, 05/11), no se publica ni se enlaza
    ("collection", "c01-collection"),                      # Mi colección (/collection): junto con 01c, al terminar la semana del reveal
    ("sede", "v01-hero"), ("sede", "v02-glance"), ("sede", "v03-tour"), ("sede", "v04-matches"),
    ("sede", "v05-tickets"), ("sede", "v06-getting-here"), ("sede", "v07-faq"), ("sede", "v08-home-port"),
]

# Fuentes hosteadas (family, weight, archivo .woff2 en ASSET_BASE fonts/)
FONTS = [
    ("Ferryman", 800, "Ferryman-ExtraBold"), ("Ferryman", 700, "Ferryman-Bold"),
    ("Druk", 500, "Druk-Medium"), ("Druk", 700, "Druk-Bold"),
    ("Druk", 800, "Druk-Heavy"), ("Druk", 900, "Druk-Super"),
    ("Druk Text Wide", 500, "DrukTextWide-Medium"), ("Druk Text Wide", 800, "DrukTextWide-Heavy"),
    ("Proxima Nova", 400, "ProximaNova-Regular"), ("Proxima Nova", 600, "ProximaNova-Semibold"),
    ("Proxima Nova", 700, "ProximaNova-Bold"), ("Cabazon", 400, "Cabazon-Regular"),
]

# Componentes web -> archivos JS (en orden; el config del live-counter va primero para inlinear el import)
COMPONENTS = {
    "psl-live-counter":     ["live-counter/live-counter.config.js", "live-counter/live-counter.js"],
    "psl-fixtures":         ["fixtures/fixtures.js"],
    "psl-jersey-viewer":    ["jersey-viewer/jersey-viewer.js"],
    "psl-founder-id":       ["founder-id/founder-id.js"],
    "psl-departures-board": ["departures-board/departures-board.js"],
    "psl-card":             ["card/card.js"],
    "psl-photo-capture":    ["card/photo-capture.js"],
}
# CSS de cada componente (va junto con su JS; sin esto el componente monta pero queda sin estilar)
COMPONENT_CSS = {
    "psl-live-counter":     "live-counter/live-counter.css",
    "psl-fixtures":         "fixtures/fixtures.css",
    "psl-jersey-viewer":    "jersey-viewer/jersey-viewer.css",
    "psl-founder-id":       "founder-id/founder-id.css",
    "psl-departures-board": "departures-board/departures-board.css",
    "psl-card":             "card/card.css",
    "psl-photo-capture":    "card/photo-capture.css",
}

def read(p): return open(os.path.join(REPO, p), encoding="utf-8").read()

# ─────────────────────────────────────────────────────────────── CSS namespacing
def strip_comments(css): return re.sub(r"/\*.*?\*/", "", css, flags=re.S)

def prefix_selector(sel):
    sel = sel.strip()
    if not sel: return sel
    if sel in (":root", "html", "body"): return NS
    if sel.startswith("html "): return NS + " " + sel[5:]
    if sel.startswith("body "): return NS + " " + sel[5:]
    if sel.startswith("*"):     return NS + " " + sel
    return NS + " " + sel

def namespace_css(css):
    css = strip_comments(css)
    out, i, n = [], 0, len(css)
    while i < n:
        m = re.match(r"\s*@(font-face|keyframes|-webkit-keyframes|media|supports|container)([^{]*)\{", css[i:])
        if m:
            at = m.group(1); head = css[i:i + m.end()]
            depth, j = 1, i + m.end()
            while j < n and depth:
                if css[j] == "{": depth += 1
                elif css[j] == "}": depth -= 1
                j += 1
            body = css[i + m.end(): j - 1]
            if at in ("font-face", "keyframes", "-webkit-keyframes"):
                out.append(head + body + "}")
            else:
                out.append(head + namespace_css(body) + "}")
            i = j; continue
        m = re.match(r"([^{}]+)\{([^{}]*)\}", css[i:])
        if not m: i += 1; continue
        sels = [s.strip() for s in m.group(1).split(",") if s.strip()]
        keep = [s for s in sels if s not in ("html", "body")]
        if keep:
            out.append(f"{', '.join(prefix_selector(s) for s in keep)}{{{m.group(2).strip()}}}")
        i += m.end()
    return "\n".join(out)

# ─────────────────────────────────────────────────────────────── fuentes (hosteadas)
def fonts_css():
    return "\n".join(
        f"@font-face{{font-family:'{fam}';font-weight:{wt};font-style:normal;font-display:swap;"
        f"src:url({ASSET_BASE}fonts/{f}.woff2) format('woff2');}}"
        for fam, wt, f in FONTS
    )

# ─────────────────────────────────────────────────────────────── assets -> ASSET_BASE
def rewrite_assets(text):
    return text.replace("/assets/", f"{ASSET_BASE}assets/")

# ─────────────────────────────────────────────────────────────── links cruzados -> permalinks
def rewrite_links(html):
    def sub(m):
        page, anchor = m.group(1) + ".html", (m.group(2) or "")
        return PERMALINKS.get(page, page) + anchor
    return re.sub(r"(home|sumate|partners|pasarela)\.html(#[\w-]+)?", sub, html)

# ─────────────────────────────────────────────────────────────── JS -> data: URI
def js_to_data_uri(js):
    b = "data:text/javascript;base64," + base64.b64encode(js.encode("utf-8")).decode("ascii")
    unsafe = {ord(c): f"%{ord(c):02X}" for c in '%#<>&"\r\n'}
    pct = "data:text/javascript;charset=utf-8," + js.translate(unsafe)
    return pct if len(pct) < len(b) else b

# ─────────────────────────────────────────────────────────────── motion.js (scoped)
def motion_js():
    m = read("native/_patterns/motion.js")
    m = m.replace("const html = document.documentElement;", "")
    m = re.sub(r"function initMotion\(root = document\) \{.*?\n\}",
        "function initMotion(root){root.classList.add('psl-motion');"
        "initReveal(root);initParallax(root);initTilt(root);initSpotlight(root);"
        "initMagnetic(root);initCountdown(root);}", m, flags=re.S)
    m = m.replace("document.addEventListener('DOMContentLoaded', () => initMotion());", "")
    m = m.replace("export { initMotion };", "")
    for fn in ("initNavScroll", "initGrain", "initCursor", "initSeams"):
        m = re.sub(rf"function {fn}\(\) \{{.*?\n\}}\n", "", m, flags=re.S)
    return rewrite_assets(m)

# ─────────────────────────────────────────────────────────────── componentes
def component_js(tag):
    files = COMPONENTS[tag]
    parts = []
    for f in files:
        src = read("custom/" + f)
        if f.endswith(".config.js"):
            src = src.replace("export const", "const")                 # inline del config
        src = re.sub(r"import\s+\{[^}]+\}\s+from\s+'[^']*';", "", src)  # sacar el import del config
        src = re.sub(r"export\s+\{[^}]+\};", "", src)                   # sacar exports
        src = re.sub(r"customElements\.define\('([\w-]+)',\s*(\w+)\);",
                     r"if(!customElements.get('\1'))customElements.define('\1',\2);", src)
        parts.append(rewrite_assets(src))
    return "\n".join(parts)

# ─────────────────────────────────────────────────────────────── reporter (autodiagnóstico)
REPORTER = """
(function(){
  function el(){return document.getElementById('psl-diag');}
  window.addEventListener('error',function(e){
    var d=el(); if(!d) return;
    d.textContent='\\u274C El JS del bloque fallo: '+(e.message||'error')+'  ('+(e.lineno||'?')+')';
    d.className='psl-diag';
  },true);
  window.__pslDiag=function(){
    var d=el(); if(!d) return;
    d.textContent='\\u2705 JS OK - ancho util '+document.documentElement.clientWidth+'px';
    d.className='psl-diag is-ok';
  };
})();
"""

# ─────────────────────────────────────────────────────────────── JS propio de bloque
def inline_imports(src, path, seen):
    """`import { a, b } from './rel.js';` (ruta relativa, sin alias) -> el código del módulo, sin sus exports.
       WordPress no puede importar módulos: lo compartido (ej. custom/card/charter.js) va dentro de cada bloque."""
    def repl(m):
        rel = os.path.relpath(os.path.normpath(os.path.join(os.path.dirname(os.path.join(REPO, path)),
                                                            m.group(2).split("?")[0])), REPO)
        if rel in seen: return ""
        seen.add(rel)
        dep = inline_imports(read(rel), rel, seen)
        return re.sub(r"export\s+\{[^}]+\};", "", dep)
    return re.sub(r"import\s+\{([^}]+)\}\s+from\s+'(\.[^']+)';\n?", repl, src)

def block_js(path):
    """JS de un bloque que NO es web component (scramble del hero, scrubbing de la timeline,
       linterna de proof, forms). Saca el `export` y el auto-init de DOMContentLoaded (el boot lo
       llama scopeado al bloque), reescribe assets. Devuelve (código, [inits]).
       Toma TODOS los nombres del export: `export { initHeroMorph, initHeroVideo }` -> los dos van
       al boot (antes solo el primero, y el video diferido del hero de la Home nunca arrancaba)."""
    src = read(path)
    m = re.search(r"export\s*\{([^}]+)\}", src)
    inits = [n.strip() for n in m.group(1).split(",") if n.strip()] if m else []
    src = re.sub(r"export\s+\{[^}]+\};", "", src)
    src = inline_imports(src, path, set())
    src = re.sub(r"document\.addEventListener\('DOMContentLoaded'[^;]*;", "", src)
    return rewrite_assets(src), inits

def boot_js(needs_motion, inits, block_id):
    # Cada init(root) se llama sobre la raíz de ESTE bloque (data-psl-block), una sola vez (data-psl-ready).
    # Antes recorría todas las .pslsc de la página y las marcaba con data-psl-booted: con dos bloques con JS en la
    # misma página (ej. 01-hero + 01c), el primero marcaba también la raíz del segundo y su JS nunca corría.
    # data-psl-booted sigue marcando "motion ya iniciado" (lo respetan los bloques compilados antes de este cambio).
    motion = "if(!r.dataset.pslBooted){initMotion(r);}" if needs_motion else ""
    per_root = motion + "".join(f"{i}(r);" for i in inits)
    body = (f"document.querySelectorAll('.pslsc[data-psl-block=\"{block_id}\"]').forEach(function(r){{"
            f"if(r.dataset.pslReady)return;r.dataset.pslReady='1';{per_root}r.dataset.pslBooted='1';}});") if per_root else ""
    return f"""
function pslVw(){{document.documentElement.style.setProperty('--psl-vw',document.documentElement.clientWidth+'px');}}
pslVw(); addEventListener('resize',pslVw,{{passive:true}});
function pslBoot(){{ {body} if(window.__pslDiag) window.__pslDiag(); }}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',pslBoot); else pslBoot();
"""

# ─────────────────────────────────────────────────────────────── base / reset / bleed / diag
def base_css():
    return f"""{NS}, {NS} *, {NS} *::before, {NS} *::after {{ box-sizing: border-box; }}
{NS} {{ width:100%; font-family:var(--font-body); color:var(--color-text); line-height:normal; -webkit-font-smoothing:antialiased; }}
{NS} h1,{NS} h2,{NS} h3,{NS} h4,{NS} h5,{NS} h6,{NS} p,{NS} ul,{NS} ol,{NS} li,{NS} figure,{NS} blockquote,{NS} dl,{NS} dd {{ margin:0; padding:0; color:inherit; font:inherit; text-transform:none; }}
{NS} ul,{NS} ol {{ list-style:none; }}
{NS} a {{ color:inherit; text-decoration:none; }}
{NS} img,{NS} video,{NS} canvas,{NS} svg {{ display:block; max-width:100%; }}
{NS} button,{NS} input,{NS} textarea,{NS} select {{ font:inherit; color:inherit; }}
{NS} ::selection {{ background:var(--color-aqua); color:var(--color-black); }}
{NS}--bleed {{ width:var(--psl-vw,100vw); max-width:var(--psl-vw,100vw); margin-left:calc(50% - var(--psl-vw,100vw)/2); margin-right:calc(50% - var(--psl-vw,100vw)/2); }}
{NS} .psl-diag {{ font:12px/1.5 ui-monospace,Menlo,monospace; margin-top:16px; padding:9px 12px; border-radius:6px; background:#FF0033; color:#fff; word-break:break-word; }}
{NS} .psl-diag.is-ok {{ background:rgba(14,140,121,.12); color:var(--color-aqua-deep); }}"""

# ─────────────────────────────────────────────────────────────── build de un bloque
def load_overrides(page):
    """native/{page}/overrides.json: bloques derivados de otro ({"from": "home/01-hero", "replace": [[a, b], ...]}).
       Mismo archivo que usa la página de preview, así la regla vive en un solo lugar."""
    import json
    path = os.path.join(REPO, f"native/{page}/overrides.json")
    return json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}

def build_block(page, name):
    src_page = page
    own_html = os.path.join(REPO, f"native/{page}/{name}.html")
    ov = load_overrides(page).get(name)
    if not os.path.exists(own_html) and ov:
        src_page, src_name = ov["from"].split("/", 1)
        html = read(f"native/{src_page}/{src_name}.html")
        for a, b in ov["replace"]:
            assert a in html, f"override de {page}/{name}: no se encontró el texto a reemplazar: {a[:60]}"
            html = html.replace(a, b)
    else:
        html = read(f"native/{page}/{name}.html")
    html = re.sub(r"<!--.*?-->", "", html, flags=re.S).strip()   # sin comentarios (rompen el parser de WP)

    # Lo que el bloque REALMENTE usa se detecta sobre el HTML sin comentarios: un bloque archivado
    # entre <!-- --> no tiene que arrastrar su componente ni el motion al bundle (ver 04b-fixtures).
    live = re.sub(r"<!--.*?-->", " ", html, flags=re.S)
    comps = sorted(set(re.findall(r"<(psl-[a-z-]+)", live)))
    uses_pcard = bool(re.search(r"\bpcard\b", live))
    uses_clubnav = bool(re.search(r"\bclubnav\b", live))   # navegación común del Club (t00–t03)
    # Soccer Staff usa las tarjetas de Front Office; su tarjeta la arma el JS, así que se busca también ahí
    own_js_path = os.path.join(REPO, f"native/{src_page}/{name}.js")
    own_js_src = read(f"native/{src_page}/{name}.js") if os.path.exists(own_js_path) else ""
    uses_scard = bool(re.search(r"\bscard\b", live + own_js_src)) and name != "t02-front-office"
    uses_ptl   = bool(re.search(r"\bptl\b", live)) and name != "03-project"
    needs_motion = bool(re.search(r"data-(reveal|parallax|tilt|spotlight|magnetic|countdown)", live))

    # CSS: tokens + motion + deps compartidas + propio (si tiene) + CSS de cada componente.
    # Algunos bloques no tienen CSS propio (ej. a02-pathway reusa .ptl de 03-project).
    css_files = ["tokens/tokens.css", "native/_patterns/motion.css"]
    if uses_pcard: css_files.append("native/_patterns/cards.css")
    if uses_clubnav: css_files.append("native/_patterns/club-nav.css")
    if uses_scard: css_files.append("native/team/t02-front-office.css")
    if uses_ptl:   css_files.append("native/home/03-project.css")
    own_css = f"native/{src_page}/{name}.css"
    if os.path.exists(os.path.join(REPO, own_css)): css_files.append(own_css)
    for c in comps:
        if c in COMPONENT_CSS: css_files.append("custom/" + COMPONENT_CSS[c])
    css = rewrite_assets("\n".join(namespace_css(read(f)) for f in css_files))   # url(/assets/...) en CSS también va a ASSET_BASE

    # JS de bloque propio (native/{page}/{name}.js) + compartido (la timeline .ptl reusa
    # 03-project.js igual que su CSS). Cada uno aporta su init, que el boot llama scopeado.
    block_mods = []
    own_js = f"native/{src_page}/{name}.js"
    if os.path.exists(os.path.join(REPO, own_js)):
        block_mods.append(block_js(own_js))
    if uses_ptl:
        block_mods.append(block_js("native/home/03-project.js"))
    block_inits = [i for _, inits in block_mods for i in inits]

    # JS: motion (si hace falta) + componentes + JS de bloque + boot
    js_parts = []
    if needs_motion:
        js_parts.append(motion_js())
    for c in comps:
        if c in COMPONENTS: js_parts.append(component_js(c))
    for code, _ in block_mods:
        js_parts.append(code)
    js_parts.append(boot_js(needs_motion, block_inits, f"{page}/{name}"))
    js = "\n".join(js_parts)

    html = rewrite_links(rewrite_assets(html))

    diag = '<p class="psl-diag" id="psl-diag">&#10060; El script del bloque no se ejecuto (o fue removido)</p>'
    scripts = (f'<script src="{js_to_data_uri(REPORTER)}"></script>\n'
               f'<script type="module" src="{js_to_data_uri(js)}"></script>')

    return f"""<!-- PSL SC - bloque {page}/{name}. Pegar en un widget HTML de WordPress.
     Assets y fuentes hosteados en {ASSET_BASE} (ver dist/UPLOAD.md).
     El JS va como data: URI en el src (WordPress corrompe el JS que va como texto). -->
<style>
{fonts_css()}
{base_css()}
{css}
</style>

<div class="pslsc pslsc--bleed" data-psl-block="{page}/{name}">
{html}
{diag}
</div>

{scripts}
"""

# ─────────────────────────────────────────────────────────────── main
if __name__ == "__main__":
    outdir = os.path.join(REPO, "dist", "blocks")
    os.makedirs(outdir, exist_ok=True)
    total = 0
    only = set(sys.argv[1:])   # nombres de bloque: compila solo esos (ej. los de una campaña) sin regenerar el resto
    unknown = only - {n for _, n in BLOCKS}
    if unknown: sys.exit(f"Bloques que no están en BLOCKS: {', '.join(sorted(unknown))}")
    print(f"ASSET_BASE = {ASSET_BASE}")
    print(f"permalinks = {PERMALINKS}\n")
    todo = [(p, n) for p, n in BLOCKS if not only or n in only]
    for page, name in todo:
        html = build_block(page, name)
        out = os.path.join(outdir, f"psl-{page}-{name}.html")
        open(out, "w", encoding="utf-8").write(html)
        total += len(html.encode())
        print(f"  {page}/{name:16} {len(html.encode())/1024:6.1f} KB")
    print(f"\n  {len(todo)} bloques · {total/1024:.0f} KB en total (sin contar assets hosteados)")
