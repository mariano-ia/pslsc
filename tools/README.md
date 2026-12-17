# tools/ — compilador de bloques para WordPress

## `build-blocks.py` — el compilador

Genera los 25 bloques del sitio en `dist/blocks/`, cada uno paste-ready para un widget HTML de
WordPress. Es manifest-driven: detecta de cada bloque qué CSS, JS, componentes y assets necesita.

```
python3 tools/build-blocks.py
```

Antes de correrlo para producción, editar arriba del archivo:
- `ASSET_BASE` — la URL donde subiste `dist/upload/` (mismo dominio de WP).
- `PERMALINKS` — los permalinks reales de Home / Founders / Partners.

Ver **`dist/UPLOAD.md`** para el flujo completo.

### Qué hace por cada bloque
- Namespacea todo el CSS bajo `.pslsc` (aislamiento bidireccional con el template).
- Referencia fuentes y assets hosteados por URL (`ASSET_BASE`).
- Empaqueta el JS como **data URI en el `src`** (WordPress corrompe el JS que va como texto — ver UPLOAD.md).
- Agrega full-bleed (`.pslsc--bleed`) y la franja de autodiagnóstico.
- Reescribe los links entre páginas a los permalinks reales.

## Las fuentes (WOFF2 subseteadas)

`dist/upload/fonts/*.woff2` son las 12 fuentes de marca subseteadas a Latin (1,16 MB → 127 KB).
Para regenerarlas hace falta `fonttools` + `brotli`:

```bash
python3 -m venv fontenv && ./fontenv/bin/pip install fonttools brotli
U="U+0020-007E,U+00A0-00FF,U+0100-017F,U+2013,U+2014,U+2018-201D,U+2022,U+00B7,U+2192,U+2713,U+00D7,U+2039,U+203A"
for f in Ferryman-ExtraBold Ferryman-Bold Druk-Medium Druk-Bold Druk-Heavy Druk-Super \
         DrukTextWide-Medium DrukTextWide-Heavy ProximaNova-Regular ProximaNova-Semibold ProximaNova-Bold; do
  ./fontenv/bin/pyftsubset "assets/fonts/$f.otf" --unicodes="$U" --flavor=woff2 \
    --layout-features='' --no-hinting --desubroutinize --output-file="dist/upload/fonts/$f.woff2"
done
./fontenv/bin/pyftsubset "assets/fonts/Cabazon_W01_Regular.ttf" --unicodes="$U" --flavor=woff2 \
  --layout-features='' --no-hinting --output-file="dist/upload/fonts/Cabazon-Regular.woff2"
```

Si agregás glifos (p. ej. acentos poco comunes que tipeen los usuarios), ampliá el rango `U+…` y
regenerá. La lista `FONTS` en `build-blocks.py` tiene que coincidir con los archivos generados.

## Nota histórica — el piloto todo-inline

El primer piloto (`06 · Founders`) se compiló con TODO embebido (fuentes e imágenes como data URI,
cero peticiones externas) y se validó en el sitio real. Ese enfoque no escala: los bloques con video
y la camiseta de 90 frames no se pueden embeber. Por eso todo el sitio usa `build-blocks.py`
(assets hosteados). Quedan como referencia solo las sondas de diagnóstico en `dist/_pilot/`.

### Bloques derivados (`native/<página>/overrides.json`)

Una página puede reutilizar un bloque de otra cambiando solo texto: `{"01-hero": {"from": "home/01-hero",
"replace": [[antes, después], …]}}`. Si no existe `native/<página>/<bloque>.html`, el compilador toma el origen,
aplica los reemplazos y usa el CSS/JS del origen. La página de preview lee el mismo archivo. (Hoy ninguna página
lo usa en `develop`; Season Tickets, que lo usa, vive en la rama `season-tickets`.)

## `kie.py` — cliente de kie.ai para los videos de Luca

Upload de imágenes, creación de tareas (`jobs/createTask`), polling y descarga. Sin secretos: lee
`KIE_API_KEY` del entorno. Cómo se usa y con qué modelos: **`docs/luca-video-playbook.md`**.

```bash
export KIE_API_KEY=…
python3 tools/kie.py upload frame.png      # imprime la URL pública temporal
```

## `holiday/` — la guirnalda navideña (Blender)

Las luces del bloque `home/00c-holiday` son un render: Blender se usa como estudio de fotos, no hay 3D en el sitio.
Requisitos: **Blender 5.2** en `/Applications` y Python 3 con `numpy`, `scipy` y `pillow`. Desde la raíz del repo:

```bash
# 1. escena + renders (sin ventana, ~3 min en un M4): el tramo apagado y cada bombita encendida, sola → tools/holiday/build/
/Applications/Blender.app/Contents/MacOS/Blender -b -P tools/holiday/lights_scene.py -- --out tools/holiday/build --samples 320
# 2. resplandor, recortes y WebP → assets/holiday/  (y actualiza la constante LIGHTS de native/home/00c-holiday.js)
python3 tools/holiday/lights_post.py
```

- **`lights_scene.py`** modela un tramo que se repite sin costura (60 cm = 840 px: dos ondas, diez bombitas): cable
  trenzado, zócalos, vidrio de color con sus postes y filamento. Saca una toma apagada con alfa y **una toma por
  bombita encendida**, sola y sobre negro, en alto rango. Colores, potencia e inclinación están arriba del archivo
  (`COLORS`, `SHELL_POWER`, `SPILL_WATTS`, `--seed`). Para probar rápido: `--samples 48 --bulbs 0,3`.
- **`lights_post.py`** le suma el resplandor (suma de desenfoques sobre el alto rango), pasa a sRGB y guarda cada
  bombita "despremultiplicada" (alfa = cuánta luz, color = el tono): así se compone con alfa normal, sin
  `mix-blend-mode`, y titilar es mover la opacidad. Deja `build/preview.png` (todo prendido) para mirar antes de exportar.
- `tools/holiday/build/` son intermedios pesados: no van al repo.

### Vista previa fuera de WordPress (`export_preview.py`)

Para mostrar la Home con el bloque Holiday sin publicarla: arma una **copia estática** colgada de una subcarpeta de
otro sitio (hoy `https://www.yacare.io/holidays/`, en `public/holidays/` del repo de Yacaré).

```bash
python3 tools/holiday/export_preview.py <carpeta destino> --base /holidays
```

Lleva solo lo que la Home carga por defecto (216 archivos, 7 MB), reescribe `/assets/…` a `<base>/assets/…`, manda los
links del sitio al sitio real, y marca la copia como vista previa: **no se indexa** y el vaho sale en cada carga. Es una
copia: si cambia el bloque, hay que volver a exportar y a subir.
