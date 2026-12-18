# PSL SC — Handoff para Santi (implementación WordPress)

Prototipo funcional del sitio de **Port St. Lucie SC**, listo para portar a WordPress.
Es HTML + CSS + JS estándar del navegador — **sin frameworks** (nada de React/Vue/Svelte/JSX ni
templating `{{ }}`). Todo lo que ves corre tal cual en cualquier navegador.

> **Cómo se integra (LO IMPORTANTE):** cada sección del sitio se compila a un **bloque HTML**
> autocontenido y se pega en un widget "HTML" (Custom HTML) del constructor visual de WordPress.
> La **nav** y las **noticias** son nativas del template de USL — no van en estos bloques.
> El paso a paso está en **`dist/UPLOAD.md`**. Leé la **§2** antes de tocar nada.

> **Ramas (desde 2026-10-07):** los bloques para WordPress se compilan desde **`main`**, que tiene solo lo
> que está en producción. `develop` es trabajo en curso del sitio y puede ir adelantada. `school` es otro
> micrositio (Soccer School): no va a WordPress ni usa bloques. Nada sube a `main` sin doble check de
> Mariano. Detalle en la sección "Ramas" del `README.md`.

Última actualización: 2026-08-27 · Contacto de diseño: Mariano.

---

## 1. Estructura del repo

```
tokens/            tokens.css (variables de marca) · fonts.css (@font-face) · tokens.md (de dónde sale cada valor)
native/            bloques "nativos" (HTML + CSS, a veces + JS). 1 archivo = 1 bloque/sección.
  _patterns/       CSS y JS compartidos: motion.css/js (animaciones) · cards.css (.pcard)
  home/            00-nav … 09-cierre-footer   → la HOME
  sumate/          s01-hero … s06-cta          → la página "Become a Founder"
  partners/        p01-hero … p05-contact      → la página Partners
  academy/         a01-hero … a07-tryouts      → la página Academy
  staff/           st01-staff                 → la página Staff (equipo de liderazgo)
custom/            componentes web a medida (Web Components <psl-*>). Cada uno es autocontenido.
  live-counter/    <psl-live-counter>       — banda de métricas / contadores
  fixtures/        <psl-fixtures>           — Matchday (partidos reserva) · ARCHIVADO, ver §7
  jersey-viewer/   <psl-jersey-viewer>      — camiseta 360° que gira con el scroll
  founder-id/      <psl-founder-id>         — BOARDING PASS de fundador (cámara → foto → compartir)
  departures-board/ <psl-departures-board>  — tablero split-flap tipo aeropuerto
  founder-wall/    <psl-founder-wall> + <psl-founder-card>  — muro/carnet (NO montados hoy; ver §7)
assets/            brand/ (logos WebP) · crests/ (escudos rivales) · fonts/ (tipografías) · images/ ·
                   proof/ · staff/ · jersey360/ · videos/
pages/             home · sumate · partners · academy · staff .html  → SOLO para preview (ver §2 y §9)
tools/             build-blocks.py → compila los bloques para WordPress (ver §2). README propio.
dist/              SALIDA para WordPress: blocks/ (pegar), upload/ (hostear), UPLOAD.md (instructivo).
shop/              tienda oficial — mockup A MEDIDA (HTML autocontenido). NO va por bloques (ver §10 y shop/README.md)
docs/              esta guía + auditoria-2026-07-10.md (revisión del prototipo)
external/          contrato del link a la tienda externa (no se construye acá)
vercel.json        config del deploy de preview (Vercel) — no aplica a WordPress
```

**El nombre de archivo dice el orden y la superficie.** `04-proof` = bloque 4. Prefijo `s` = Sumate,
`p` = Partners, `a` = Academy. Cada bloque tiene su `.html` y (casi siempre) su `.css`, algunos + `.js`.

---

## 2. Cómo publicar en WordPress (bloques HTML) — validado en producción

El sitio de USL corre en **WordPress VIP**, muy restringido. Por eso NO se toca el theme: cada sección
se pega como un **bloque "HTML"** del constructor. **Empezá por `dist/UPLOAD.md`** (subir assets, poner
la URL base y los permalinks con un find-and-replace, pegar). Acá va el porqué de cómo está hecho.

Los bloques se generan con **`python3 tools/build-blocks.py`** → `dist/blocks/*.html`. Lo esencial:

- **Todo el CSS cuelga de `.pslsc`** (namespaceado por el compilador). No pisa el template, y un reset
  scopeado impide que el template pise el bloque. Aislamiento en las dos direcciones, verificado.
- **Fuentes y assets hosteados** una vez en `ASSET_BASE` (ver `dist/upload/` + la carpeta `/assets` del
  repo), referenciados por URL. Fuentes subseteadas a WOFF2 (1,16 MB → 127 KB). Cada bloque queda liviano.
- **Full-bleed sin `alignfull`** (el theme no lo soporta): `.pslsc--bleed` usa `--psl-vw` (ancho real,
  sin la barra de scroll).
- **Autodiagnóstico**: cada bloque trae una franja al pie que se pone **verde** si el JS corrió, o
  **roja con el error** si algo falló. Cuando el bloque funciona, se puede borrar (`<p class="psl-diag">`
  + el primer `<script>`).

### ⚠️ LA TRAMPA: WordPress corrompe el JavaScript que va como texto en un `<script>`

WordPress procesa el **contenido** de las etiquetas `<script>` como si fuera HTML. En cuanto ve un `<`
seguido más adelante de un `&` (p. ej. `if (a < b && c)`), cree que abrió una etiqueta y escapa los
`&`: `&&` se convierte en `&#038;&#038;` → **SyntaxError, y muere todo el script**. También inyecta
`decoding="async"` en cualquier `<img` que encuentre dentro de un template literal de JS.

**Solución (ya aplicada por el compilador):** el JS NO va como texto adentro del `<script>`. Va como
**data URI en el atributo `src`** — los filtros de WP no tocan los atributos:
```html
<script type="module" src="data:text/javascript;charset=utf-8,...(el JS aquí)..."></script>
```
Regla: **nunca pegar JS como texto dentro de un `<script>` en este WordPress.** Ni siquiera en un
comentario HTML conviene escribir `<` junto a `&` o la palabra "script" entre signos.

### Otras cosas confirmadas del entorno (WP VIP)

- Los `<script>` **no** se borran ni se bloquean (no hay CSP restrictiva, no hay KSES agresivo).
- Los `type="module"` inline (vía data URI) **sí** se ejecutan, una sola vez por URL.
- El tamaño no trunca (una sonda de 218 KB pasó entera).
- Si en el futuro se quisiera un `.js` hosteado aparte, tiene que ir en el **mismo dominio** de WP
  (los `type="module"` y `@font-face` cross-origin exigen `Access-Control-Allow-Origin`).

---

## 3. Sistema de diseño

**Color (brandbook):** aquamarine `#AAF6E6` (principal) · negro `#0C0C0A` · blanco · red marine
`#FF0033` (acento). Las secciones alternan `.surface-ink` (oscura) y `.surface-paper` (clara).
El **naranja está prohibido** por manual de marca. Todo sale de `tokens/tokens.css` (variables CSS).

**Tipografía (self-hosted, `@font-face` en `tokens/fonts.css`):**
- `--font-display` **Druk** (peso 800) — títulos de sección, números grandes
- `--font-label` **Druk Text Wide** — kickers, labels, nav
- `--font-body` **Proxima Nova** — texto, UI, botones, inputs
- `--font-hero` **Ferryman** / `--font-detail` **Cabazon** — hero y detalles puntuales

**Primitivas reutilizables (`tokens.css`):** `.psl-container` (ancho máximo + padding) ·
`.surface-ink/paper/aqua` · `.psl-kicker` (kicker numerado, ej "05 — FOUNDING MEMBERS") · `.psl-h2` ·
`.psl-btn` + `.cta-primary` / `.cta-secondary` (botones) · `.tnum` (tabular-nums para números).

**Animaciones compartidas:** `native/_patterns/motion.css` + `motion.js` manejan `[data-reveal]`
(aparición al scrollear), parallax, etc. Son `@keyframes` CSS + `requestAnimationFrame` vanilla, cero
librerías. Todo respeta `prefers-reduced-motion`.

---

## 4. Assets (ya optimizados)

Los assets que se cargan están en **WebP** (imágenes) y **H.264** (videos, recomprimidos). Las fuentes
son self-hosted. Formatos:
- **Logos** `assets/brand/`: `crest-aqua.webp`, `crest-black.webp`, `anchor-aqua.webp`,
  `anchor-black.webp` (con transparencia).
- **Escudos de rivales** `assets/crests/`: `fc-miami-city.webp`, `hollywood-fc.webp` (WebP con alpha,
  ~120px de lado, recortados al alpha). Bajados del sitio oficial de cada club y **guardados en el
  repo** — el bloque Matchday no linkea imágenes de terceros. Al sumar un rival nuevo: mismo formato,
  nombre en kebab-case, y referenciarlo desde `MATCHES` en `custom/fixtures/fixtures.js`.
- **Logos de partners** `assets/partners/`: `adidas.webp`, `vixon.webp`, `ayonic.webp`, `hps.webp`
  (blanco monocromo con alpha, recortados al alpha) para la franja P01b de Partners. En `hps.webp`
  (Helping People Succeed) se sacó el sol en degradé del emblema: en blanco monocromo quedaba como
  una mancha gris. Los originales a color
  (SVG/PNG) están en `docs/partners-logos/`. Al sumar un partner: mismo formato, un `<li>` en
  `native/partners/p01b-partners.html` y su alto en el CSS para que pese igual que el resto.
- **Fotos**: `assets/images/pslsc_academy.webp` (foto academia), `assets/images/luka-card.webp`
  (mascota Luka para el boarding pass), `assets/proof/stadium-aerial.webp` (render del estadio, Home 04)
  y `assets/proof/stadium-iso-night.webp` (render aéreo nocturno; sale de `docs/PSL-Renders.pdf` p.2).
- **Camiseta 360°**: `assets/jersey360/f_00.webp … f_89.webp` (90 cuadros; los usa el jersey-viewer).
- **Videos hero** (H.264, muteados, en loop, faststart, **sin pista de audio**, 1280×720):
  - `hero.mp4` + `hero-poster.webp` — Home (estadio en obra)
  - `founder-hero.mp4` + `founder-hero-poster.webp` — Sumate (bandera del club flameando)
  - `partners-hero.mp4` + `partners-hero-poster.webp` — Partners (estructura de acero al atardecer)
  - `hero_academy.mp4` — Academy

Las `<img>` de contenido llevan `width`/`height` (evita saltos de layout / CLS), `loading="lazy"` y
`decoding="async"`. El `.gitignore` excluye archivos sin usar (fuentes OTF sin cargar, `360_shirt.mp4`
fuente, logos sueltos) — no hace falta subirlos a WordPress.

---

## 5. Idioma: SOLO INGLÉS

El sitio es **English-only**. Ya se removió todo el sistema bilingüe EN/ES (el switch de la nav, los
`data-es`, el `i18n.js` y los helpers `L()` de los componentes). No hay nada que traducir ni cablear
de idioma.

---

## 6. Páginas y bloques

Buscá `HANDOFF (WP):` en los comentarios del código para encontrar lo que hay que cablear
(endpoints, forms). Cada componente `<psl-*>` corre hoy con **datos demo**; el contrato de API real
está documentado en su `.js`. **Nav (00) y News (08) son del template de USL** — no se compilan.

### HOME (`pages/home.html`)

| # | Bloque | Superficie | Qué es / a implementar |
|---|---|---|---|
| 00 | Nav (crest + CTA "Become a Founder") | ink | **Del template.** Sticky. Suma el banderín de la Soccer School — ver "Nav · banderín Soccer School" abajo. |
| 01 | Hero + video + efecto "born" | ink | Video de fondo `hero.mp4`. La última palabra del título hace scramble (`01-hero.js`). |
| 02 | Stats band | ink | `<psl-live-counter variant="stats">` — ver §7. |
| 03 | The project (timeline horizontal que se dibuja con el scroll) | paper | HTML + `03-project.js`. |
| 04 | Proof / construction schedule | ink | "Peek" del render con linterna → click revela la timeline de obra. Client-side (`04-proof.js`). |
| 04b | **Divider** (ex Matchday) | ink | Sólo una línea. El módulo Matchday está archivado — ver §7. |
| 05 | Jersey / Shop | ink | `<psl-jersey-viewer>` (360°) + CTA "Buy now" a la tienda externa (ver `external/`). |
| 06 | **Founders** | paper | `<psl-founder-id>` (boarding pass con cámara) + `<psl-departures-board>` (tablero split-flap) + CTA. |
| 07 | ~~Academy (teaser)~~ | — | **Sale de la Home** (sacarlo también en WP): lo reemplaza 07b, que usa la misma foto. Academy sigue en la nav y el footer. El bloque queda en el repo. |
| 07b | **Soccer School** | ink | Póster de la campaña (foto + título en onda + "Register now") y cinta de categorías. HTML + CSS, sin JS. Link `__URL_SCHOOL__`. |
| 08 | News ("From the build") | paper | **Del template.** |
| 09 | Newsletter + Footer | ink | Form de suscripción (`09-cierre-footer.js`) — ver §7. |

### SUMATE (`pages/sumate.html`) — página "Become a Founder"
S01 hero (video `founder-hero.mp4`) · S02 beneficios · **S03 precio único $35** (alta de fundador) ·
S05 FAQ (`<details>` nativo, sin JS) · S06 CTA final.
> S04 (muro buscable, `<psl-founder-wall>`) se **sacó de la página** por pedido del cliente (2026-07-10).
> El bloque `s04-wall.*` y el componente siguen en el repo por si vuelve (no se compilan).

### PARTNERS (`pages/partners.html`)
P01 hero (video `partners-hero.mp4` + divider animado) · **P02 oportunidad** (reusa la timeline
scroll-scrubbed de la Home: `.ptl` de `03-project.css` + `initProjectTimeline` de `03-project.js`) ·
P03 "Three ways this pays back" · **P04 tracción** (`<psl-live-counter variant="sponsor">`) ·
**P05 contacto** (form de contacto; el botón de descarga del partner deck se sacó el 2026-08-25).

### ACADEMY (`pages/academy.html`)
A01 hero (video `hero_academy.mp4`) · **A02 pathway** (reusa la misma timeline `.ptl` +
`initProjectTimeline`) · A03 método · A05 parents · A06 FAQ · **A07 tryouts** (form `a07-tryouts.js`).

### STAFF (`pages/staff.html`) — equipo de liderazgo
ST01 (`native/staff/st01-staff.*`): header oscuro ("Leadership") + dos grupos en superficie clara
(Executive Leadership · Sporting Leadership). Cada persona es una tarjeta `<details>` nativa: foto
4:5 + nombre + rol en el `<summary>`, y la bio se abre al click (el `+` rota a `×`). **Cero JS**
(acordeón nativo; el bloque no arrastra `motion.js`). La grilla usa `align-items:start`, así abrir
una tarjeta no estira a las vecinas. Fotos en `assets/staff/*.webp` (6, del mismo photoshoot).
**Sean McDaniel** no tiene foto de origen → placeholder de marca con iniciales; reemplazar el `div`
`.scard__media--ph` por un `<img class="scard__media">` cuando exista la foto. En WordPress: crear
la página, pegar el bloque compilado y **agregar "Staff" al menú del template de USL** (la nav no
sale de estos bloques). Contenido (nombres/roles/bios) tomado del sitio en producción.

### SEDE 2027 (`pages/temporarystadium.html`) — estadio temporal · EN DESARROLLO (rama `feature/sede-2027`)
V01 hero (video provisorio + boarding ticket) · V02 de un vistazo · V03 recorrido (6 capítulos, `v03-tour.js`) ·
V04 partidos (pestañas, `v04-matches.js`) · V05 entradas (plano por zonas, `v05-tickets.js`) · V06 cómo llegar ·
V07 FAQ (`<details>`, sin JS) · V08 "Home port" (único bloque con la identidad del estadio propio).
**Los datos de la sede son ficticios** hasta que el club la confirme: lista completa en `native/sede/DATOS.md`
y marcados con `HANDOFF:` en cada bloque. Código de sede: rombo arena = sede temporal · círculo aquamarine =
estadio propio (tokens `--color-sand`, `--color-sand-deep`, `--color-sea`). **Página oculta**: permalink
`/temporarystadium/`, sin ítem en la nav ni links desde el sitio; solo se llega con el link directo (en WP: sin
menú y con noindex).

### Nav · banderín Soccer School (`native/home/00-nav.*`)
En el prototipo, "Soccer School" entra a la barra después de Partners, al lado del CTA:
- **Desktop**: al pasar el mouse (o con foco de teclado) las letras flamean y se abre un panel debajo de la barra
  con el póster de la School y "Register now". Es solo CSS (`:has()`); en touch, el primer toque abre el panel
  (`00-nav.js`).
- **Mobile (< 1000px)**: banderín centrado en la barra + menú hamburguesa con los links, el póster de la School y
  el CTA.
- Respeta "reducir movimiento" (sin flameo ni transiciones).

**HANDOFF (WP)**: la nav real es la del template de USL, que ya se reestiliza desde `docs/header-additional-css.css`.
Para llevar el banderín:
1. En el menú de WordPress, agregar el ítem "Soccer School" después de Partners, con link a la School y la clase
   CSS `psl-school` (opción "Clases CSS" del ítem de menú).
2. Pasar los estilos del banderín y del panel de `00-nav.css` al CSS adicional del header, apuntando a
   `#menu-main-menu > li.psl-school > a` en lugar de `.nav__school`.
3. El lockup del banderín, las letras en onda y el panel son markup que el menú de WP no genera: hace falta un
   script chico en el header que los inyecte (mismo markup que `00-nav.html`). El menú mobile ya lo trae el
   template; el póster va al final de ese menú.

### Navegación entre páginas
El **nav y el footer** (00 / 09) van iguales en todas las páginas. Sus links usan `archivo.html#ancla`;
el compilador los reescribe a los permalinks reales de WordPress (find-and-replace de `__URL_*__`,
ver `dist/UPLOAD.md`). Los anclas dentro de la misma página (ej. `#join`) funcionan solos.

---

## 7. Componentes web y contratos de API

Todos son `customElements.define` (API nativa del navegador). Se insertan como una etiqueta HTML.
Hoy corren con datos demo; **conectar el endpoint real reemplazando la función de datos indicada**.

> ⚠️ **El contador de producción NO es el del repo (2026-10).** En WordPress (Santi) la variante
> `sponsor` ya trae Monthly Impressions, Monthly Reach y Deposits Captured reales; en este repo esas
> tres siguen en `_demoData()`. **No pegar el contador compilado desde el repo encima del de WP** (se
> perderían los datos reales). Los cambios de texto del cierre de Founding Members hay que aplicarlos
> a mano en la versión de WP:
> - Label de la métrica `founders` en `stats` (Home) y `sponsor` (Partners): "Founding Members" → **"Members"**.
>   La key del dato sigue siendo `founders`; cada depósito individual cuenta como un miembro.
> - Toast de la Home: "+1 Founding member" → **"+1 Member"**.
> - (Opcional) valor de respaldo de `founders` si el Sheet no responde: 974 → 1027.

- **`<psl-live-counter variant="stats|fan|reservation|sponsor">`** — banda de métricas.
  Contrato: `GET /api/live-counter?scope=…`. Schema completo en `custom/live-counter/live-counter.config.js`.
  Reemplazar `_demoData()` por `fetch(this.config.endpoint)`. Las métricas enteras hacen count-up 0→valor
  al entrar en viewport. La línea "Updated in real time" es opt-in por variante (`showUpdated: true`);
  `stats` y `sponsor` la tienen apagada, igual que el pie `note`.
  **Variante `sponsor` (P04, actualizada 2026-08-27)**: Members (antes Founding Members, 2026-10) · Monthly Impressions
  (1.100.000) · Monthly Reach (240.000) · Deposits Captured — ese orden lo pidió el cliente.
  Las 4 son fotos de un momento — ninguna pide
  serie histórica. Salieron del contrato `lastJoined` (para sponsor) y `founderGrowthPercent`: ese
  porcentaje era el único campo que obligaba a guardar el padrón mes a mes, y bajaba solo en un mes
  flojo. El endpoint tiene que devolver `founders`, `monthlyReach`, `monthlyImpressions` y
  `depositsCaptured`.

- **`<psl-fixtures>`** (Matchday) — partidos del equipo reserva. **ARCHIVADO (2026-08-27).**
  El bloque 04b ya no lo monta: `native/home/04b-fixtures.html` tiene el `<section class="matchday">`
  comentado entero y en su lugar emite un `<section class="divider">` — una sola línea entre 04 Proof
  y 05 Jersey, que son los dos `surface-ink` y sin este bloque en el medio se pegaban en una mancha
  negra larga. El componente (`custom/fixtures/`) queda intacto y con el fixture real cargado.
  Motivo del archivado: la temporada 2026 cierra el 3 de octubre y quedaban dos fechas — un carrusel
  de "próximos partidos" con una tarjeta y media no se sostenía.
  **Para restaurarlo**: descomentar el `<section class="matchday">` y el CSS archivado al pie de
  `04b-fixtures.css`, borrar el `<section class="divider">` y sus reglas, descomentar las dos líneas
  de `fixtures.css`/`fixtures.js` en `pages/home.html`, y correr `python3 tools/build-blocks.py`.
  Detalle del componente:
  Contrato: `GET /api/fixtures?team=reserve` → `[{ competition, kickoff:ISO, venue, home:{name,abbr,crest},
  away:{…} }]`. El countdown ("in 3 days") se calcula del `kickoff`.
  **Los datos son reales** y están cargados a mano en `MATCHES` (`custom/fixtures/fixtures.js`).
  Fuente: calendario del club (portstluciesc.com/events → categoría *Academy Games*, consultado el
  2026-08-27), verificado contra el scheduler de la liga
  (`modular11.com/league-schedule/usl-academy` → Port St. Lucie SC = `academy=1484`, U20, división
  South Florida). La **temporada 2026 son 10 fechas y cierra el 3 de octubre**; las dos que quedaban
  por delante a esa fecha son las cargadas, las dos de visitante:
  **Sat Sep 5, 6:00 PM** vs FC Miami City (Msgr. Edward Pace HS, Miami Gardens) y
  **Sat Oct 3, 3:00 PM** vs Hollywood FC (Dowdy Field, Hollywood).
  Noviembre y diciembre están vacíos porque la temporada terminó, no porque falte cargar datos.
  Cuál es el "próximo" y cuáles van al strip **se deriva de la fecha**, no se hardcodea: el bloque no
  anuncia un partido ya jugado. Con una sola fecha por delante las flechas no se dibujan, y cuando no
  queda ninguna el strip avisa que cerró la temporada en vez de mostrar un carrusel vacío.
  Al cargar la temporada nueva: actualizar `MATCHES` y la constante `SEASON`, sumar el escudo de cada
  rival a `assets/crests/` (ver §4) y correr `tools/build-blocks.py`.

- **`<psl-departures-board>`** (tablero split-flap del bloque Founders) — figura metafórica de fundadores
  "abordando el vuelo PSL·2027". Los asientos son **aleatorios a propósito** (no es un contador real —
  así no "infla" números). Contrato opcional: `GET /api/founders/recent` → `[{ name, from }]` para las
  filas. Detalle en `custom/departures-board/departures-board.js`.

- **`<psl-founder-id>`** (boarding pass, bloque Founders) — el usuario saca una foto con la cámara (o
  sube una), se arma el pase y lo comparte como IMAGEN. **NO necesita backend** — todo se compone en un
  `<canvas>` en el dispositivo (la foto nunca se sube; es un feature de privacidad, está escrito en la
  card). Requiere **HTTPS** (el sitio de WP ya lo es) para `getUserMedia`; como el bloque vive en la
  página (no en un iframe), la cámara funciona sin permisos extra. Si no hay permiso, cae a "subir foto"
  solo — nunca se rompe. Detalle en `custom/founder-id/founder-id.js`.

- **`<psl-jersey-viewer>`** (bloque Jersey) — camiseta 360° hecha con una secuencia de 90 cuadros WebP
  (`assets/jersey360/`) que se dibuja en canvas según el scroll. No necesita backend. Para cambiar el kit:
  reemplazar la secuencia manteniendo nombres y relación de aspecto (recorte 4:5).

- **`<psl-founder-wall>` / `<psl-founder-card>`** — muro público buscable y carnet compartible.
  **Hoy no están montados en ninguna página** (el muro S04 de Sumate se sacó; la Home usa el boarding
  pass). Quedan en `custom/founder-wall/` por si se re-montan. Contrato del muro:
  `GET /api/founders?number=…`.

### Formularios (POST a implementar — hoy muestran confirmación SIN enviar nada)

> ⚠️ Los tres formularios hoy **fingen éxito** (validan y muestran un mensaje, pero no mandan nada).
> **Hay que cablearlos antes de lanzar** o se pierden los leads.

- **Newsletter** (Home 09 / footer): `native/home/09-cierre-footer.js` → hoy va por el form 8 de ActiveCampaign
  (proxy oculto, ver el comentario del `.js`). Pide **Full name + Email**: el form 8 de AC tiene que tener el
  campo estándar "Full Name" (`fullname`); si no lo tiene, el mail se suscribe igual pero el nombre no se guarda.
- **Contacto Partners** (P05): `native/partners/p05-contact.js` → `POST /api/partner-contact { name, company, email, message }`.
  (El botón "Download the partner deck" se sacó por pedido del cliente, 2026-08-25 — está en el
  historial de git si vuelve. El CTA del hero "Request the partner deck" sigue bajando al form.)
- **Tryouts** (Academy A07): `native/academy/a07-tryouts.js` → `POST /api/academy/tryout-request`.
- **Alta de fundador** (Sumate S03): un solo plan vigente (2026-08, hasta nuevo aviso): seña de
  ticket de **$35** ("Founding price"). El CTA lleva `data-signup="founder"`.
  Cablear a `POST /api/founder-signup { plan: "founder", name, email, city, depositAmount: 35 }`
  → `201 { founderNumber, tier }`. La seña es **reembolsable hasta 2027** y **1 depósito = 1 season
  pass** (para varios asientos, varios depósitos — ver FAQ S05). Hoy el CTA scrollea a `#join`
  (deferido) hasta que exista el flujo real. Los planes anteriores (Free $0 / Founder $25 /
  Premium $150) quedan en el historial de git por si vuelven.

---

## 8. Pendientes / deuda técnica

- **Formularios sin backend** (ver §7): los cuatro forms necesitan su endpoint. Es lo más importante.
- **`<psl-founder-wall>` / `<psl-founder-card>`**: existen pero sin sección montada. Definir si vuelven.
- **Nav en mobile**: la nav es del template de USL, así que su responsive lo maneja el theme.
- Revisión completa del prototipo (contraste, código muerto, etc.) en `docs/auditoria-2026-07-10.md`.

---

## 9. Preview local

Servir la raíz del repo con cualquier server estático y abrir las páginas:
```
python3 -m http.server 4321
# → http://localhost:4321/pages/home.html   (sumate · partners · academy)
```
Al editar CSS/JS, subir el `?v=N` en `pages/*.html` para saltear el caché del navegador.
> ⚠️ **No alcanza con el `?v=` de la página.** Un componente puede importar otro archivo con su
> propio cache-buster — hoy `live-counter.js` hace `import … from './live-counter.config.js?v=9'`.
> Si editás ese config y sólo subís el de la página, el navegador sigue sirviendo la config vieja:
> el cambio está en el archivo pero no se ve en pantalla. Subí **los dos**. (Pasó el 2026-08-27.)
> Al verificar un cambio, recargá con caché tibia, no sólo en una ventana nueva.
Nada de esto (el server, el `?v=`, el fetch de bloques) se traspasa a WordPress — es andamiaje de preview.
Para ver los **bloques ya compilados** funcionando, ver `dist/README.md`.
La **tienda** se ve en `http://localhost:4321/shop/` (ver §10).

---

## 10. Tienda (`shop/`) — a medida, NO por bloques

La tienda oficial es un mockup **a medida**: un único HTML autocontenido en `shop/index.html`.
**No se compila a bloques ni pasa por `tools/build-blocks.py`** — se construye aparte. Detalle completo
en **`shop/README.md`**. Lo esencial para el handoff:

- **Autocontenida**: CSS/JS inline y **fuentes de marca embebidas** (Druk, Proxima, Cabazon, Ferryman).
  Alineada a `tokens/tokens.css` (misma paleta y tipografías; el hero usa Ferryman como la home).
- **Assets** en `shop/assets/` (crest, mascot en WebP con alpha, 4 fotos de categoría en WebP). Rutas
  absolutas `/shop/assets/…`.
- **A cablear**: el catálogo/imágenes salen de un dataset **demo** de Soccer Locker (`…s3…`) — reemplazar
  por el real; el carrito/checkout son mock. El link "Become a Founder" apunta a la **URL de preview de
  Vercel** — cambiar por el permalink real. El newsletter es mock.
- **Relación con el sitio**: el nav del sitio ("Shop") y el "Buy now" de la camiseta salen hoy a la
  tienda externa de Soccer Locker (`shop.myuniformsoccerlocker.com/...`). Definir si esta tienda a medida
  la reemplaza.

---

## Footer: redes sociales (2026-10-07)

`native/home/09-cierre-footer` suma una columna **Follow** con seis íconos SVG inline (Instagram, Facebook, X, TikTok,
YouTube, LinkedIn), links canónicos sin parámetros de tracking, `target="_blank" rel="noopener noreferrer"`.
Compilado en `psl-home-09-cierre-footer.html`: **volver a pegar este bloque en todas las páginas** (Home, Founders,
Partners, Academy) para que el footer nuevo aparezca en todas.

Nota del compilador (mismo día): ahora también reescribe `url(/assets/…)` **dentro del CSS** a `__PSL_ASSET_BASE__`
(antes solo HTML y JS; el poster de fondo del hero quedaba con ruta rota en WP). Al recompilar todos los bloques,
cualquier asset referenciado desde CSS queda correcto.

---

## Soccer School — micrositio aparte (rama `school`)

El micrositio del **PSLSC Soccer School** es otro sitio: **no va a WordPress** ni usa bloques, y vive solo en la
**rama `school`** (código, assets, spec y plan). En esta rama no está. La v1 se mergeó a `main` el 2026-10-07,
antes de separar la rama, y sale de `main` en el próximo pase de `develop` a producción (con doble check).
Detalle y pendientes: `school/README.md` en la rama `school`.

---

## Holiday — Navidad 2026 (`native/home/00c-holiday.*`) · LISTO PARA IMPLEMENTAR en WordPress (2026-12-18)

Tres capas de temporada sobre la **Home**, en un solo bloque que no ocupa lugar en la página:

**Cómo tiene que quedar:** https://www.yacare.io/holidays — copia estática de la Home con el bloque puesto.
Ahí el vaho sale en cada carga, para poder repetirlo; en el sitio real sale una vez por visita.

| Capa | Qué hace | Cómo está hecha |
|---|---|---|
| **Guirnalda** | Luces clásicas multicolor colgando del borde de arriba del hero (el que esté: busca `#hero`), detrás del texto y de la foto. Se enchufan en cascada y después titilan, cada una a su ritmo. | Render de **Blender** (Cycles) en capas: `assets/holiday/lights-plate.webp` (el tramo apagado, se repite en horizontal) + `bulb-00…09.webp` (cada bombita encendida, con su resplandor y la luz que derrama). El navegador solo mueve opacidades. 166 KB en total. |
| **Nieve** | Pocos copos, muy lentos, por toda la página. No recibe clics y queda debajo de la nav. | Un `<canvas>` fijo. Se pausa con la pestaña oculta. |
| **Vidrio empañado** | Al entrar, la pantalla arranca empañada. Un saludo, **"Happy Holidays"**, se escribe solo a mano alzada en unos 5 s (hace de pista), se puede dibujar con el mouse o el dedo, y a los ~10 s se despeja sola. "Skip", la rueda del mouse o cualquier tecla lo despejan al instante. Una vez por visita (`sessionStorage`). | Un elemento con `backdrop-filter` (desenfoque real) cuya **máscara** es un canvas chico. Las letras del saludo son trazos propios (`GLYPHS` en el `.js`, solo las 9 que usa la frase; para otro texto hay que dibujar las que falten) y llevan una tinta oscura encima para que se lean sobre cualquier fondo. |

- **Se prende y se apaga solo por fecha**: del 1-dic-2026 al 2-ene-2027 (`HOLIDAY` en el `.js`). Para sacarlo antes, borrar el bloque.
- **`prefers-reduced-motion`**: sin vaho ni nieve, y las luces quedan fijas.
- **Preview**: `?holiday=off` lo apaga · `?holiday=on` lo fuerza fuera de fecha · `?fog=1` / `?fog=0` fuerza o saltea el vaho.
  En `localhost` el vaho sale en cada carga, para poder probarlo.
- **Layout**: lo único que mueve es el contenido del hero en mobile (30 px hacia abajo) para que el titular no quede detrás de las bombitas.

**Regenerar las luces** (cambiar colores, forma, cantidad): `tools/holiday/` — ver `tools/README.md`.

**La trampa de Safari (por qué la máscara va como va).** Safari no acepta un `<mask>` de SVG como máscara de un
elemento HTML, y no dibuja el elemento mientras la imagen de la máscara está cargando: si se cambia la url en cada
cuadro, el vaho desaparece entero mientras se dibuja. Por eso cada cuadro de la máscara se **precarga** (`decode()`)
y recién ahí se cambia. Probado en Chromium y en WebKit (el motor de Safari) con video cuadro por cuadro: no parpadea.

**HANDOFF (WP) — pendiente de validar en el sitio real:**
1. Subir `assets/holiday/` junto con el resto de `/assets` a `ASSET_BASE`.
2. Pegar `dist/blocks/psl-home-00c-holiday.html` en la Home (en cualquier parte; conviene arriba de todo).
3. **Validar que el vaho quede por encima de la nav del template** (va con `position: fixed` y `z-index` máximo, colgado
   de `<body>`): en la prueba local con una nav simulada funciona, falta verlo contra el header real de USL.
4. En WordPress el JS corre después de que la página ya pintó: puede verse el sitio nítido un instante antes del vaho.
   Si molesta, la salida es un script chico **bloqueante** (data URI, no módulo) arriba del bloque que ponga el vaho antes
   del primer cuadro.
5. Falta la prueba en un **iPhone real** (Safari de iOS): está verificado en el motor, no en el dispositivo.
