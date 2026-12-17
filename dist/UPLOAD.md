# Publicar los bloques en WordPress — paso a paso

Los 25 bloques del sitio, listos para pegar en widgets **HTML** del constructor visual.
Validado en el WordPress real de USL (WP VIP) con el bloque más complejo del sitio.

Nav y News **no** están acá: son nativas del template de USL.

---

## Una sola vez: subir los assets y configurar el build

Todos los bloques comparten fuentes, imágenes y videos. Se suben **una vez** y cada bloque los
referencia por URL (se cachean entre páginas).

### 1. Subir las fuentes y los assets

A un lugar del **mismo dominio** de WordPress (en VIP, lo natural es `/wp-content/uploads/psl/`),
subí **dos cosas** para que quede esta estructura:

```
…/wp-content/uploads/psl/
   fonts/     ← subir dist/upload/fonts/  (12 .woff2, 160 KB)
   assets/    ← subir la carpeta /assets del repo  (brand, crests, images, partners, proof, staff, videos, jersey360, holiday)
```

Las fuentes woff2 subseteadas están en `dist/upload/fonts/`. Los assets (imágenes, videos, camiseta 360)
son los del repo en `/assets` — no se duplican en `dist/upload/` para no inflar el repo. Los archivos
sin usar que el `.gitignore` excluye (`anchor-white.png`, `360_shirt.mp4`, etc.) no hacen falta subirlos.

> **Mismo dominio, importante.** Los `<script type="module">` y los `@font-face` cross-origin exigen
> cabecera `Access-Control-Allow-Origin`. Hosteando bajo el dominio de WP no hay que configurar nada.

### 2. Rellenar 5 tokens (find-and-replace)

Los bloques en `dist/blocks/` traen 5 placeholders a propósito. Cuando tengas las URLs reales,
hacé un **find-and-replace** de estos 6 tokens (en los archivos de `dist/blocks/`, o directamente
en los bloques ya pegados en WordPress). Son únicos y greppables:

| Token (buscar) | Reemplazar por (ejemplo) | Qué es |
|---|---|---|
| `__PSL_ASSET_BASE__` | `https://www.portstluciesc.com/wp-content/uploads/psl` | Dónde subiste `dist/upload/`. **Sin barra final** (los bloques ya la ponen). |
| `__URL_HOME__` | `/` | Permalink de Home |
| `__URL_SUMATE__` | `/become-a-founder/` | Permalink de la página de Founders |
| `__URL_PARTNERS__` | `/partners/` | Permalink de Partners |
| `__URL_SCHOOL__` | `https://…` (**a definir**) | Sitio de la Soccer School: botón "Register now" de `home/07b-school` y link del footer |
| `__URL_GROUNDBREAKING__` | `https://stadium.portstluciesc.com/` | Micrositio del estadio: `home/01d-hero-groundbreaking` (también con el ancla `#postcards`), `home/01e-banner-groundbreaking` y el link "Explore the build" de `home/03-project` y `partners/p02-opportunity`. **Con barra final.** |

`__PSL_ASSET_BASE__` aparece en cada bloque (fuentes + imágenes); los `__URL_*__` solo en los bloques
que enlazan a otras páginas (nav-CTAs, footer). Ningún bloque queda sin al menos el asset base.
(La página Academy no tiene su propio `__URL_*__` porque nada enlaza a ella entre bloques compilados;
el link a Academy vive en la nav, que es del template.)

> Equivalente: en vez del find-and-replace, se pueden poner esos valores en `ASSET_BASE` y `PERMALINKS`
> arriba de `tools/build-blocks.py` y correr `python3 tools/build-blocks.py` — regenera todo con las
> URLs reales. Cualquiera de los dos caminos sirve.

---

## Por cada bloque: copiar y pegar

1. Abrir el `.html` del bloque en `dist/blocks/`, copiar **todo**.
2. En la página de WordPress, agregar un bloque **HTML** (Custom HTML) y pegar.
3. Publicar y mirar **la página publicada** (no la previa del editor).
4. Al pie del bloque hay una franja de autodiagnóstico:
   - **Verde** → todo corrió bien. Borrar el `<p class="psl-diag">` y el primer `<script>` (el reporter),
     o dejarlos (son inofensivos).
   - **Roja con un error** → ahí está el motivo exacto. Mandámelo.

Qué bloque va en qué página:

| Página WP | Bloques (en orden) |
|---|---|
| Home | 01-hero · 02-stats · 03-project · 04b-fixtures · 05-jersey · 06-founders · 07b-school · 09-cierre-footer (`07b-school` reemplaza a `07-academy`: sacar Academy de la Home y pegar la School en su lugar) |
| Become a Founder | s01-hero · s02-benefits · s03-plans · s05-faq · s06-cta |
| Partners | p01-hero · p01b-partners · p02-opportunity · p03-value · p04-traction · p05-contact |
| Academy | a01-hero · a02-pathway · a03-method · a05-parents · a06-faq · a07-tryouts |

Nav (00) y News (08) no están en la lista: son bloques nativos del template de USL.

**Charter Collection (solo durante la campaña):** en Home, `01b-hero-coleccion` se pega **en lugar de** `01-hero`,
nunca los dos: el juego se juega ahí.

Bloques de la campaña (todos en `dist/blocks/`): `psl-home-01b-hero-coleccion`, `psl-home-01c-coleccion`,
`psl-team-t02-front-office`, `psl-team-t00-soccer-staff` y `psl-team-t01-coach`. Para recompilar solo esos:
`python3 tools/build-blocks.py 01b-hero-coleccion 01c-coleccion t02-front-office t00-soccer-staff t01-coach`.
`psl-team-t03-roster` (Roster) está en pausa: no se publica. `c01-collection` (Mi colección) todavía no se compila
ni se publica.

Todo lo del DT (nombre, fotos, preguntas, pistas, ficha) **no está en el repo**: llega por
`__COLECCION_API__`, un endpoint que responde según la fecha. La excepción es la silueta de la carta cerrada
(`assets/cards/cc-001-silhouette.webp`): es pública desde el viernes 27/11 y el estado la referencia en `card.figure.src`
con URL absoluta. Contrato, calendario y requisitos (sin caché, hora ET,
CORS): `docs/charter-collection-state.md`. El contenido real va en un paquete privado aparte, no por GitHub.

Qué se pega cada día en Home (el juego cambia solo según la fecha: lo resuelve el estado de `__COLECCION_API__`,
no hay que tocar bloques entre el viernes 27 de noviembre y el martes 1 de diciembre). Calendario actualizado el
16/11: el reveal es el **lunes 30 de noviembre a la 1:00 PM ET** (13 hs de Miami):

| Cuándo | Home |
|---|---|
| Hasta el jueves 26 | Hero de Groundbreaking solo: `01d-hero-groundbreaking` en lugar de `01-hero`, sin `01e` ni `01c` (la Charter Collection todavía no aparece en Home) |
| Viernes 27, antes de las 10:00 AM ET | Sacar `01d-hero-groundbreaking`, pegar `01b-hero-coleccion` en su lugar y sumar `01e-banner-groundbreaking` debajo de `02-stats` (combinación A, abajo) |
| Viernes 27 a lunes 30 | Nada: cada día a las 10:00 AM ET el estado libera la pregunta y la pista (tres preguntas oficiales, viernes a domingo; el lunes, pista libre) |
| Lunes 30, 12:00 PM ET | Cierre del Coach Reveal Challenge: el registro deja de aceptar respuestas y el estado suma las correctas |
| Lunes 30, 1:00 PM ET (reveal) | Nada en Home. Publicar Soccer Staff (`t00-soccer-staff`) y la ficha del Head Coach (`t01-coach`) |
| Martes 1/12 en adelante | Pasar a la combinación B de Groundbreaking (abajo). Sin Groundbreaking, nada: el hero pasa solo a la foto del coach, sin preguntas (botones "Meet the coach" y "Meet the staff"). La Collector ya no se reclama (es del juego); la Card No. 001 se pide por mail en la ficha del DT |
| Fin de campaña (fecha que define el club) | Sacar `01b-hero-coleccion` (o `01d`), volver a pegar `01-hero` y dejar `01c-coleccion` **debajo de `02-stats`**. Con eso se cierra el reclamo de la Collector |
| Más adelante (cuando haya más cartas) | Publicar **Mi colección** en `/collection/` (`c01-collection`). **No va en esta campaña** |

**Groundbreaking (primera palada, hasta el sábado 12/12/2026) y Juani conviven en Home.** Uno va de hero y el otro de
banner. Orden en Home: **hero → `02-stats` (los números) → banner** (el banner va tercero, antes de `03-project`).
Dos combinaciones:

| Combinación | Hero (en lugar de `01-hero`) | Banner (debajo de `02-stats`) |
|---|---|---|
| A · Juani arriba | `01b-hero-coleccion` | `01e-banner-groundbreaking` |
| B · Groundbreaking arriba | `01d-hero-groundbreaking` | `01c-coleccion` |

Para pasar de una a otra se cambian los dos bloques de lugar, nada más (no hay que tocar código). Nunca dos heroes ni
dos banners juntos. `01e` lleva el video de la intro del micrositio (corre una vez y queda la foto aérea).
Todo usa `assets/groundbreaking/` (incluye los videos de la intro: `banner-intro-720.mp4`, 3 MB, para el banner y el hero en mobile, e `intro-1080.mp4`, 5,7 MB, para el hero desde 1100 px) y `__URL_GROUNDBREAKING__`.
Para recompilar solo esos: `python3 tools/build-blocks.py 01d-hero-groundbreaking 01e-banner-groundbreaking`.

**Después de la primera palada (desde el lunes 14/12/2026): Juani de portada y el Groundbreaking en pasado.**

| Hero (en lugar de `01-hero` / `01d`) | Banner (debajo de `02-stats`) |
|---|---|
| `01f-hero-coach` | `01e-banner-groundbreaking` (versión nueva) |

- Sacar `01d-hero-groundbreaking` y, si está, `01c-coleccion` (sería la misma presentación de Juani dos veces).
- `01f-hero-coach` es solo presentación: foto, título, nombre, una línea y los botones "Meet the coach" (`__URL_COACH__`,
  hoy `/head-coach/`) y "Meet the staff" (`__URL_TEAM__`, hoy `/soccer-staff/`). Sin juego, sin carta y sin
  `__COLECCION_API__`. Imagen nueva: `assets/cards/cc-001-presentation.webp` (subirla con el resto de `assets/`).
- `01e-banner-groundbreaking` cambió: "We broke ground." y el contador pasa a contar **desde** la palada (12/12, 12 PM
  ET) en días, horas y minutos ("Building since the first shovel"). Botones: "See the first day" (la nota del 13/12,
  link relativo `/news/2026/12/13/history-starts-here-port-st-lucie-sc-breaks-ground-on-future-stadium/`; si cambia
  el permalink, ajustarlo en el bloque) y "Visit the stadium site" (`__URL_GROUNDBREAKING__`). El fondo sigue siendo
  la intro del micrositio hasta que lleguen las fotos de la ceremonia.
- Recompilar: `python3 tools/build-blocks.py 01e-banner-groundbreaking 01f-hero-coach`.

**`04-proof` ya no va en Home** (el estadio ahora lo cuenta Groundbreaking): si está pegado, sacarlo.

`01c-coleccion` es la presentación del Head Coach en formato banner (foto, Card No. 001, "Meet the coach" y "Meet the
staff"): no habla de la colección. Usa el mismo `__COLECCION_API__` (tiene que seguir respondiendo con la carta
revelada después de la campaña), `__URL_COACH__` y `__URL_TEAM__` (Soccer Staff).
Si el estado no responde, el bloque queda oculto.

**Mi colección (`c01-collection`, `/collection/`), para más adelante:** las cartas de la persona, las que faltan como siluetas y el link
para abrirla en otro dispositivo. Reemplazos: `__COLECCION_API__`, `__URL_COACH__` y `__COLLECTION_API__` (el servidor
del link). Sin `__COLLECTION_API__` la página funciona con lo guardado en el dispositivo y no ofrece el link: se puede
publicar así y sumar el servidor después. Contrato del servidor (endpoints, tokens, errores):
`docs/charter-collection-server.md`. Usa el recorte de MediaPipe igual que el hero (la persona puede sumar su foto ahí).

**Club (menú de USL y las páginas):**

- El menú de USL queda **como está hoy** (Home, Teams, Shop, Youth, Staff, News, Partners, Events): "Staff" sigue
  llevando a `/staff/`, que redirige a Front Office. **Soccer Staff** (`/soccer-staff/`) se llega desde la navegación
  de arriba de las páginas del Club, recién desde el viernes del reveal: antes no existe para nadie. Roster está en pausa
  (no se publica ni se enlaza; `t03-roster` queda en el repo).
- `/staff/` redirige (301) a `/front-office/`. **Antes del lunes de arranque:** Front Office reemplaza a la página
  `/staff/` actual, que hoy muestra al futuro Head Coach como Academy Director. `st01-staff` se retira. Coordinar con
  marketing.
- Cada página del Club y la ficha llevan arriba la misma navegación ("Front Office · Soccer Staff"). Reemplazos:
  `__URL_FRONT_OFFICE__` y `__URL_TEAM__` (Soccer Staff). En Front Office esa navegación aparece sola cuando
  `__COLECCION_API__` dice que el Head Coach ya se reveló (antes queda oculta): no hay que tocar el bloque el viernes.
- **Soccer Staff** (`t00-soccer-staff`) tiene el mismo formato que Front Office (cabecera oscura, tarjetas sobre claro;
  reusa el CSS de `t02`, lo suma `build-blocks.py`). Por ahora muestra solo al Head Coach, como tarjeta que lleva a su
  ficha. Al pie, "Every first, a card." como **Coming soon** (sin link: Mi colección todavía no se publica). La carta
  no va en esta página.
- La ficha (`t01-coach`) tiene, al pie, el apartado "Charter Collection · Card No. 001": la carta y un form para
  recibirla por mail (`__AC_CARD_FORM__`, ver `docs/charter-collection-activecampaign.md`). La Collector no se reclama acá.
- Soccer Staff y la ficha **no están disponibles hasta el reveal**: se publican el viernes y, si alguien las abre antes,
  vuelven solas a Front Office (`__URL_FRONT_OFFICE__`). Front Office (`t02-front-office`) reemplaza a `/staff/` y se
  puede publicar ya.
**Coach Reveal Challenge (premios):** el hero trae los premios y las bases oficiales completas (diálogo que se abre con
`portstluciesc.com/#official-rules`, el link para Instagram). Cada respuesta de quien se inscribe va a
`__CHALLENGE_API__`, un registro con la hora del servidor del que salen los ganadores. Contrato y regla de ranking:
`docs/charter-collection-challenge.md`. Sin ese endpoint nadie se puede inscribir (se juega igual, sin premios).

Reemplazos: `__COLECCION_API__` (URL del estado por fecha), `__CHALLENGE_API__` (registro del challenge), `__URL_COACH__` (permalink de la ficha), `__URL_TEAM__` (equipo, hoy `/staff/`) y, en el hero,
`__AC_ACCOUNT__`, `__AC_COLLECTION_FORM__` y `__AC_FIELD_CONSENT__` (`field[NN]` del form de
ActiveCampaign, que además es el que pone la etiqueta); en la ficha, `__AC_ACCOUNT__`, `__AC_CARD_FORM__` y
`__AC_FIELD_CONSENT__`. Sin esos datos el form valida, pero no envía. Qué crear en
ActiveCampaign (form, campos, etiqueta y mails): `docs/charter-collection-activecampaign.md`.

**Recorte de la foto de la Collector (MediaPipe):** correr `tools/fetch-mediapipe.sh`. Baja unos 19 MB a
`assets/vendor/mediapipe/`, que no van al repo, y esa carpeta se sube junto con el resto de `assets/` a `ASSET_BASE`.
WordPress no deja subir `.mjs`, `.wasm` ni `.tflite` por defecto, así que hay que habilitar esos tipos o subirlos por
FTP. El servidor tiene que mandar `application/wasm` para el `.wasm` y `text/javascript` para el `.mjs`. Si
`ASSET_BASE` es otro dominio, además tiene que mandar `Access-Control-Allow-Origin` (también lo necesita la imagen
para compartir). Si falta algo de esto, el recorte no corre y la carta usa la foto entera: no se rompe.

---

## ⚠️ La trampa de WordPress (por qué el JS va como lo va)

WordPress procesa el **contenido** de las etiquetas `<script>` como si fuera HTML: en cuanto ve un `<`
seguido más adelante de un `&` (p. ej. `if (a < b && c)`), escapa los `&` y rompe el script.
Por eso el compilador mete el JS como **data URI en el atributo `src`** (los atributos no se filtran).
**Regla: nunca pegar JavaScript como texto dentro de un `<script>` en este WordPress.**

---

## Pendientes de cableado (el compilador ya dejó todo listo, falta el backend)

Estas cosas quedan como el dev decida — el markup y el contrato están, pero no hay backend en el prototipo:

- **Alta de fundador** (s03-plans): los 3 CTA scrollean a la banda de cierre (`#join`) por ahora.
  Cada uno lleva `data-signup="free|founder|premium"`. Cablear a `POST /api/founder-signup`.
- **Formularios** (newsletter en 09-cierre-footer, contacto en p05-contact): **hoy muestran un mensaje
  de éxito sin enviar nada.** Antes de lanzar hay que cablearlos (WPForms o endpoint), o se pierden los
  leads. Contrato del payload en el `.js` de cada bloque.
- **Partner deck** (p05-contact): el link "Download the partner deck" baja al form de contacto hasta que
  exista el PDF. Cuando exista, poner su URL.

Detalle completo en `docs/auditoria-2026-07-10.md`.
