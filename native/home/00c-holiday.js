/**
 * Holiday (Navidad 2026) — guirnalda de luces, nieve y vidrio empañado. Ver 00c-holiday.html.
 *
 * Vanilla, sin dependencias. Todo es decorativo: no toca el contenido de la página (lo único de layout es que
 * en mobile baja unos px el contenido del hero, para que el titular no quede detrás de las bombitas).
 *  - mountLights: cuelga la guirnalda (render de Blender en capas) del borde de arriba de #hero.
 *  - mountSnow:   canvas fijo con pocos copos, muy lentos. Se pausa con la pestaña oculta.
 *  - mountFog:    vidrio empañado al entrar. Un saludo se escribe solo, se dibuja con el mouse o el dedo
 *                 y se despeja solo.
 * Respeta prefers-reduced-motion: sin vaho ni nieve, y las luces quedan fijas.
 */
const HOLIDAY = {
  from: new Date(2026, 11, 1),     // se prende el 1 de diciembre
  until: new Date(2027, 0, 2),     // y se apaga solo el 2 de enero
  fogHold: 8700,                   // ms con el vidrio empañado antes de empezar a despejarse (el saludo tarda ~5 s)
  fogClear: 2700,                  // ms que tarda en despejarse (a la vista, alrededor de 1,5 s: ≈ 10 s en total)
  fogMax: 17000,                   // si están dibujando se espera, pero no más que esto
};

/* LIGHTS:BEGIN — lo escribe tools/holiday/lights_post.py: ancho del tramo y x de cada bombita (px de CSS) */
const LIGHTS = { tile: 840, sprite: 320, bulbs: [-129, -35.5, 72.5, 129.5, 250, 290.5, 389.5, 457.5, 552.5, 662.5] };
/* LIGHTS:END */

const holPrng = (seed) => () => {           // mulberry32: mismo titileo en cada carga y en cada resize
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* ══════════ 1 · Guirnalda ══════════ */
function mountLights() {
  const start = (hero) => {
    if (hero.querySelector(':scope > .hol-lights')) return;
    const wrap = document.createElement('div');
    wrap.className = 'hol-lights';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = '<div class="hol-lights__plate"></div>';
    // Antes del contenido: queda delante del fondo del hero y detrás del texto y de la foto.
    hero.insertBefore(wrap, hero.querySelector(':scope > .psl-container'));
    hero.classList.add('hol-lit');
    if (getComputedStyle(hero).position === 'static') hero.style.position = 'relative';

    let key = '';
    const build = () => {
      const s = parseFloat(getComputedStyle(wrap).getPropertyValue('--hol-s')) || 1;
      const w = wrap.clientWidth;
      if (!w || key === `${w}|${s}`) return;
      key = `${w}|${s}`;
      wrap.querySelectorAll('.hol-bulb').forEach((b) => b.remove());
      const tile = LIGHTS.tile * s;
      const n = Math.ceil(w / tile) + 1;
      const x0 = Math.round((w - n * tile) / 2);          // el dibujo queda centrado
      wrap.style.setProperty('--hol-x', `${x0}px`);
      const rand = holPrng(20261225);
      const frag = document.createDocumentFragment();
      let order = 0;
      for (let t = -1; t <= n; t++) {
        LIGHTS.bulbs.forEach((bx, k) => {
          const r1 = rand(), r2 = rand(), r3 = rand();
          const left = x0 + t * tile + bx * s;
          if (left > w || left + LIGHTS.sprite * s < 0) return;
          const b = document.createElement('i');
          b.className = `hol-bulb hol-bulb--${k}`;
          // Cuatro de cada cinco se prenden y se apagan (titilan, parpadean o respiran), cada una a su ritmo;
          // el resto queda fija. Ciclos de 5 a 11 s, con medio a un segundo apagadas: en todo momento hay dos o tres sin luz.
          const anim = r1 < 0.40 ? 'hol-twinkle' : r1 < 0.62 ? 'hol-blink' : r1 < 0.80 ? 'hol-breathe' : 'hol-steady';
          const dur = anim === 'hol-steady' ? 3 + r2 * 4 : anim === 'hol-breathe' ? 6.5 + r2 * 4.5 : 5 + r2 * 5.5;
          b.style.setProperty('--x', `${left.toFixed(1)}px`);
          b.style.setProperty('--anim', anim);
          b.style.setProperty('--dur', `${dur.toFixed(2)}s`);
          b.style.setProperty('--on', `${(0.2 + order * 0.05).toFixed(2)}s`);
          b.style.setProperty('--delay', `${(1.8 + r3 * dur).toFixed(2)}s`);
          order += 1;
          frag.appendChild(b);
        });
      }
      wrap.appendChild(frag);
    };
    build();
    if (window.ResizeObserver) new ResizeObserver(build).observe(wrap);
    else window.addEventListener('resize', build, { passive: true });

    // Se enchufa recién cuando las imágenes están: sin bombitas que aparecen de a pedazos.
    const urls = new Set();
    wrap.querySelectorAll('.hol-lights__plate, .hol-bulb').forEach((el) => {
      const m = /url\(["']?([^"')]+)["']?\)/.exec(getComputedStyle(el).backgroundImage);
      if (m) urls.add(m[1]);
    });
    const load = (src) => new Promise((res) => { const im = new Image(); im.onload = im.onerror = res; im.src = src; });
    Promise.race([Promise.all([...urls].map(load)), new Promise((res) => setTimeout(res, 5000))])
      .then(() => wrap.classList.add('is-on'));
  };

  const find = () => document.getElementById('hero');
  if (find()) { start(find()); return; }
  // En la preview los bloques se inyectan después: esperar al hero.
  const mo = new MutationObserver(() => { if (find()) { mo.disconnect(); start(find()); } });
  mo.observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(() => mo.disconnect(), 20000);
}

/* ══════════ 2 · Nieve ══════════ */
function mountSnow(layer) {
  const canvas = document.createElement('canvas');
  canvas.className = 'hol-snow';
  canvas.setAttribute('aria-hidden', 'true');
  layer.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Un copo = un punto blando (fuera de foco). Se dibuja una vez y se estampa.
  const SP = 64;
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = SP;
  const sctx = sprite.getContext('2d');
  const grad = sctx.createRadialGradient(SP / 2, SP / 2, 0, SP / 2, SP / 2, SP / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.32, 'rgba(255,255,255,.8)');
  grad.addColorStop(0.68, 'rgba(255,255,255,.2)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, SP, SP);

  let w = 0, h = 0, flakes = [], raf = 0, last = 0;
  const make = (anywhere) => {
    const z = Math.pow(Math.random(), 1.7);                 // casi todos lejos: chicos, lentos y tenues
    const near = z > 0.8;
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -14,
      z,
      r: near ? 5 + Math.random() * 3.5 : 1.5 + z * 3.4,     // radio en px de CSS
      vy: 8 + z * 24 + Math.random() * 5,                    // px por segundo: tardan medio minuto en cruzar
      a: near ? 0.26 : 0.34 + z * 0.5,
      sway: 4 + Math.random() * 12,
      f: 0.22 + Math.random() * 0.5,
      ph: Math.random() * 6.283,
    };
  };
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const want = Math.round(Math.min(64, Math.max(20, (w * h) / 24000)));
    while (flakes.length < want) flakes.push(make(true));
    flakes.length = want;
  };
  const frame = (t) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    const wind = Math.sin(t / 9000) * 5 + Math.sin(t / 23000) * 3;
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.vy * dt;
      f.x += (wind * (0.4 + f.z) + Math.cos(f.ph + (t / 1000) * f.f) * f.sway) * dt;
      if (f.y - f.r > h) Object.assign(f, make(false));
      if (f.x < -12) f.x = w + 10; else if (f.x > w + 12) f.x = -10;
      ctx.globalAlpha = f.a;
      ctx.drawImage(sprite, f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
    }
  };
  resize();
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) { last = 0; raf = requestAnimationFrame(frame); }
  });
  raf = requestAnimationFrame(frame);
  requestAnimationFrame(() => canvas.classList.add('is-on'));
}

/* ══════════ 3 · Vidrio empañado ══════════
   El vidrio es UN elemento con backdrop-filter (desenfoca de verdad lo que hay atrás) más el velo de la
   condensación. Lo dibujado es su máscara: un canvas chico donde opaco = vaho y transparente = despejado.
   La máscara se le pasa como imagen (data URL). Dos cosas que no son obvias y costaron probar:
     - Safari no acepta un <mask> de SVG como máscara de un elemento HTML (Chrome sí): por eso es una imagen.
     - Safari NO dibuja el elemento mientras la imagen de la máscara está cargando: si se cambia la url en cada
       cuadro, el vaho desaparece entero mientras se dibuja. Por eso cada imagen se precarga (decode) y recién
       ahí se cambia. Con precarga no parpadea ni en Chrome ni en WebKit. */
function mountFog(layer, params) {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const WIDTH = coarse ? 26 : 30;                 // ancho de la yema (px de CSS)
  const PASSES = [[10, 0.4], [4.5, 0.55], [0, 1]];   // tres pasadas: el borde del trazo no es un corte seco

  const fog = document.createElement('div');
  fog.className = 'hol-fog';
  fog.innerHTML = `
    <div class="hol-fog__glass"></div>
    <canvas class="hol-fog__ink"></canvas>
    <div class="hol-fog__tip"></div>
    <div class="hol-fog__hint">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16c2.6-7 4.6 3.4 7.4-2.4S15 16 17.6 9.6 20.4 8 21 7"/></svg>
      <span>Draw on the glass</span>
      <button type="button" class="hol-fog__skip" tabindex="-1">Skip</button>
    </div>`;
  const glass = fog.querySelector('.hol-fog__glass');
  // Tinta: las letras del saludo, oscuras y translúcidas, encima del vidrio. Sin esto el saludo solo "deja ver"
  // el sitio, y sobre un titular blanco o una foto no se lee. Lo que dibuja la gente no lleva tinta: ahí se espía.
  const ink = fog.querySelector('.hol-fog__ink');
  const ictx = ink.getContext('2d');
  const tip = fog.querySelector('.hol-fog__tip');
  const hint = fog.querySelector('.hol-fog__hint');
  const skip = fog.querySelector('.hol-fog__skip');

  const supports = (d) => window.CSS && CSS.supports && CSS.supports(d);
  if (!supports('backdrop-filter: blur(1px)') && !supports('-webkit-backdrop-filter: blur(1px)')) fog.classList.add('no-blur');

  // Grano fino de la condensación (se genera una vez).
  try {
    const n = document.createElement('canvas');
    n.width = n.height = 220;
    const nctx = n.getContext('2d');
    const img = nctx.createImageData(220, 220);
    for (let i = 0; i < 220 * 220; i++) {
      const v = Math.random();
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
      img.data[i * 4 + 3] = v > 0.99 ? 46 + Math.random() * 34 : v > 0.9 ? 18 : v * 12;
    }
    nctx.putImageData(img, 0, 0);
    glass.style.setProperty('--hol-grain', `url(${n.toDataURL('image/png')})`);
  } catch (err) { /* sin grano */ }

  const ring = encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="13" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.8)" stroke-width="1.5"/></svg>');
  fog.style.cursor = `url("data:image/svg+xml,${ring}") 16 16, crosshair`;
  layer.appendChild(fog);

  /* ── la máscara ── */
  const strokes = [];                   // { pts: [[x, y], …], width }  en px de CSS
  const blobs = [];                     // parches por donde se retira el vaho: { x, y, r, wait, now }
  let grow = 0;                         // al despejarse, lo dibujado se va abriendo
  let vw = 0, vh = 0, scale = 0.5, dirty = false, busy = false, held = null;
  let mask = document.createElement('canvas');
  let mctx = mask.getContext('2d');
  // ?fogmask=canvas (solo para probar en Safari): la máscara es un canvas vivo de CSS, sin pasar por imagen.
  const live = params.get('fogmask') === 'canvas' && typeof document.getCSSCanvasContext === 'function';

  const sizeMask = () => {
    vw = window.innerWidth;
    vh = window.innerHeight;
    scale = Math.min(0.5, Math.sqrt(300000 / Math.max(1, vw * vh)));    // chica: se codifica en cada cuadro
    const mw = Math.max(2, Math.ceil(vw * scale)), mh = Math.max(2, Math.ceil(vh * scale));
    if (live) {
      mctx = document.getCSSCanvasContext('2d', 'holfog', mw, mh);
      mask = mctx.canvas;
      glass.style.setProperty('-webkit-mask-image', '-webkit-canvas(holfog)');
    } else {
      mask.width = mw;
      mask.height = mh;
    }
    ink.width = mw;
    ink.height = mh;
    dirty = true;
  };
  const trace = (pts) => {
    mctx.beginPath();
    mctx.moveTo(pts[0][0], pts[0][1]);
    if (pts.length === 1) { mctx.lineTo(pts[0][0] + 0.01, pts[0][1]); return; }
    for (let i = 1; i < pts.length - 1; i++) {
      mctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    }
    mctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  };
  const paintMask = () => {
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.globalCompositeOperation = 'source-over';
    mctx.globalAlpha = 1;
    mctx.clearRect(0, 0, mask.width, mask.height);
    mctx.fillStyle = '#000';
    mctx.fillRect(0, 0, mask.width, mask.height);
    mctx.setTransform(scale, 0, 0, scale, 0, 0);          // de acá en más, coordenadas en px de CSS
    mctx.globalCompositeOperation = 'destination-out';
    mctx.lineCap = mctx.lineJoin = 'round';
    for (const [extra, alpha] of PASSES) {
      mctx.globalAlpha = alpha;
      for (const s of strokes) {
        if (!s.pts.length) continue;
        trace(s.pts);
        mctx.lineWidth = s.width + extra * (s.soft || 1) + grow;
        mctx.stroke();
      }
    }
    mctx.globalAlpha = 1;
    for (const b of blobs) {
      if (b.now <= 0) continue;
      const g = mctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.now);
      g.addColorStop(0, 'rgba(0,0,0,.85)');
      g.addColorStop(0.38, 'rgba(0,0,0,.46)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      mctx.fillStyle = g;
      mctx.beginPath();
      mctx.arc(b.x, b.y, b.now, 0, 6.2832);
      mctx.fill();
    }
  };
  const paintInk = () => {
    // Opaca en el canvas; la transparencia se la da la opacidad del elemento (así los cruces no se oscurecen de más).
    ictx.setTransform(1, 0, 0, 1, 0, 0);
    ictx.clearRect(0, 0, ink.width, ink.height);
    ictx.setTransform(scale, 0, 0, scale, 0, 0);
    ictx.strokeStyle = '#070c0b';
    ictx.lineCap = ictx.lineJoin = 'round';
    const from = mctx;                    // trace() dibuja en mctx: se lo presta un momento
    mctx = ictx;
    for (const s of strokes) {
      if (!s.ink || !s.pts.length) continue;
      trace(s.pts);
      ictx.lineWidth = s.width + 1.5;
      ictx.stroke();
    }
    mctx = from;
  };
  const deliver = () => {
    if (!dirty || busy) return;
    dirty = false;
    paintMask();
    if (state === 'on') paintInk();
    if (live) return;
    busy = true;
    const url = mask.toDataURL('image/png');
    const im = new Image();
    const apply = () => {
      if (state !== 'done') {
        glass.style.setProperty('-webkit-mask-image', `url(${url})`);
        glass.style.setProperty('mask-image', `url(${url})`);
      }
      held = im;                         // la imagen queda viva mientras es la máscara
      busy = false;
    };
    im.src = url;
    if (im.decode) im.decode().then(apply, apply); else { im.onload = im.onerror = apply; }
  };

  const newStroke = (width) => { const s = { pts: [], width }; strokes.push(s); return s; };
  const addPoint = (s, x, y, min = 2.5) => {
    const lastPt = s.pts[s.pts.length - 1];
    if (lastPt && Math.hypot(x - lastPt[0], y - lastPt[1]) < min) return false;
    s.pts.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
    dirty = true;
    return true;
  };

  /* ── gotas: del trazo se desprende agua que baja despacio ── */
  const drips = [];
  const spawnDrip = (x, y, wait) => {
    if (drips.length >= 14) return;
    const s = newStroke(2.6 + Math.random() * 2.2);
    s.pts.push([x, y]);
    drips.push({ s, x, y, len: 34 + Math.random() * 150, run: 0, v: 46 + Math.random() * 54, ph: Math.random() * 6.283, wait });
  };
  const dripsFrom = (s) => {
    if (s.pts.length < 2) return;
    let low = s.pts[0];
    s.pts.forEach((p) => { if (p[1] > low[1]) low = p; });
    spawnDrip(low[0], low[1] + s.width * 0.42, 500 + Math.random() * 900);
    for (let i = 6; i < s.pts.length; i += 14) {
      if (Math.random() < 0.3) spawnDrip(s.pts[i][0], s.pts[i][1] + s.width * 0.42, 900 + Math.random() * 2600);
    }
  };

  /* ── la pista: "Happy Holidays" escrito a mano, trazo por trazo ──
     Letras de un solo trazo, en el orden en que se escriben. Unidades: altura de mayúscula = 1; x a la derecha,
     y hacia abajo; línea de base en 0, altura de x en -0.62, descendentes hasta +0.34.
     { letra: [ancho de avance, [trazo, …]] } con cada trazo como [x0, y0, x1, y1, …] (puntos de paso). */
  const GLYPHS = {"H":[0.76,[[0.02,-1.0,0.0,-0.5,0.03,0.0],[0.5,-1.0,0.5,-0.5,0.52,0.0],[0.01,-0.5,0.26,-0.53,0.51,-0.5]]],"a":[0.66,[[0.44,-0.47,0.35,-0.59,0.23,-0.63,0.1,-0.56,0.03,-0.34,0.08,-0.1,0.22,-0.01,0.36,-0.1,0.44,-0.36],[0.45,-0.62,0.45,-0.28,0.48,-0.06,0.57,0.0]]],"d":[0.66,[[0.44,-0.48,0.34,-0.6,0.22,-0.63,0.09,-0.55,0.03,-0.33,0.08,-0.1,0.22,-0.01,0.36,-0.1,0.44,-0.32],[0.46,-1.02,0.46,-0.5,0.47,-0.1,0.51,0.0]]],"i":[0.25,[[0.05,-0.6,0.05,-0.3,0.06,0.0],[0.05,-0.87]]],"l":[0.28,[[0.05,-1.02,0.05,-0.5,0.06,-0.12,0.13,0.0]]],"o":[0.62,[[0.28,-0.62,0.12,-0.56,0.03,-0.34,0.08,-0.1,0.24,0.0,0.4,-0.08,0.48,-0.3,0.42,-0.54,0.26,-0.63]]],"p":[0.62,[[0.05,-0.62,0.05,-0.1,0.06,0.34],[0.06,-0.42,0.16,-0.58,0.3,-0.63,0.43,-0.52,0.47,-0.3,0.4,-0.08,0.26,0.0,0.12,-0.04,0.06,-0.14]]],"s":[0.54,[[0.4,-0.52,0.28,-0.62,0.14,-0.6,0.06,-0.46,0.16,-0.34,0.32,-0.26,0.39,-0.13,0.3,-0.02,0.16,0.0,0.04,-0.09]]],"y":[0.58,[[0.02,-0.62,0.12,-0.3,0.24,-0.04],[0.48,-0.62,0.34,-0.25,0.2,0.08,0.08,0.29,-0.03,0.34]]]};
  const GREETING = { wide: ['Happy Holidays'], narrow: ['Happy', 'Holidays'] };   // solo con letras que estén en GLYPHS
  const LETTER_MS = 385;                           // ritmo de escritura: entre dos y tres letras por segundo
  const smooth = (flat) => {                       // Catmull-Rom por los puntos de paso → trazo denso
    const pts = [];
    for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
    if (pts.length < 3) return pts;
    const P = [pts[0], ...pts, pts[pts.length - 1]], out = [];
    for (let i = 1; i < P.length - 2; i++) {
      for (let j = 0; j < 7; j++) {
        const t = j / 7, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((k) => 0.5 * (2 * P[i][k] + (P[i + 1][k] - P[i - 1][k]) * t
          + (2 * P[i - 1][k] - 5 * P[i][k] + 4 * P[i + 1][k] - P[i + 2][k]) * t2
          + (3 * P[i][k] - P[i - 1][k] - 3 * P[i + 1][k] + P[i + 2][k]) * t3)));
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  };
  const greeting = () => {
    const narrow = vw < 720;
    const lines = narrow ? GREETING.narrow : GREETING.wide;
    const widthOf = (text) => [...text].reduce((w, ch) => w + (GLYPHS[ch] ? GLYPHS[ch][0] : 0.5), 0);
    const em = Math.min(narrow ? 78 : 104, (vw * (narrow ? 0.78 : 0.84)) / Math.max(...lines.map(widthOf)));
    const lead = em * 1.44;
    const hero = document.getElementById('hero');
    const top = hero ? Math.max(0, hero.getBoundingClientRect().top) : vh * 0.08;      // justo debajo de la nav
    // Escritorio: una línea en la franja oscura de arriba del hero, sobre las luces. Mobile: dos líneas al centro.
    let y = narrow ? Math.max(top + em * 1.2, vh * 0.47 - (lead * (lines.length - 1) + em * 0.34) / 2) : top + em * 1.46;
    const rand = holPrng(7);                        // la misma letra en cada carga: está elegida, no librada al azar
    const items = [];
    let total = 0, pen = null;                      // pen: dónde quedó el dedo al terminar el trazo anterior
    for (const text of lines) {
      let x = (vw - widthOf(text) * em) / 2;
      for (const ch of text) {
        const glyph = GLYPHS[ch];
        const rot = (rand() - 0.5) * 0.09, size = 0.95 + rand() * 0.1, dy = (rand() - 0.5) * 0.06, gap = (rand() - 0.4) * 0.035;
        if (glyph) {
          for (const flat of glyph[1]) {
            const pts = smooth(flat).map(([px, py]) => {
              const sx = px * size, sy = py * size;
              const rx = sx * Math.cos(rot) - sy * Math.sin(rot), ry = sx * Math.sin(rot) + sy * Math.cos(rot);
              return [Math.round((x + (rx - ry * 0.09) * em) * 10) / 10, Math.round((y + (ry + dy) * em) * 10) / 10];   // 0.09: algo inclinada
            });
            if (pen) {                              // levantar el dedo y llevarlo al próximo trazo también lleva tiempo
              const hop = { gap: true, from: pen, to: pts[0], len: em * 0.14 + Math.hypot(pts[0][0] - pen[0], pts[0][1] - pen[1]) * 0.5 };
              items.push(hop);
              total += hop.len;
            }
            let len = em * 0.16;                    // un punto (el de la i) también lleva su tiempo
            for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
            items.push({ pts, len, s: null });
            total += len;
            pen = pts[pts.length - 1];
          }
        }
        x += ((glyph ? glyph[0] : 0.5) + gap) * em;
      }
      y += lead;
    }
    // tinta: más cargada en mobile, donde el saludo cae sobre el titular y la foto
    const dur = lines.join('').replace(/ /g, '').length * LETTER_MS;       // "Happy Holidays": 13 letras, 5 s
    return { items, total, width: Math.max(9, em * 0.155), tint: narrow ? 0.74 : 0.4, start: performance.now(), dur, drips: 0 };
  };

  /* ── estado y reloj ── */
  let state = 'on', t0 = 0, cur = null, lastDraw = 0, raf = 0, prev = 0;
  let demo = null;                      // el saludo que se escribe solo: { items, total, width, start, dur }
  let tClear = 0, clearDur = 0;

  const finish = () => {
    if (state === 'done') return;
    state = 'done';
    cancelAnimationFrame(raf);
    window.removeEventListener('wheel', quick);
    window.removeEventListener('keydown', quick);
    window.removeEventListener('resize', sizeMask);
    fog.remove();
  };
  const clear = (fast) => {
    if (state !== 'on') return;
    state = 'out';
    cur = null;
    demo = null;
    fog.classList.add('is-out');         // deja de recibir clics: el sitio ya se puede usar
    tip.classList.remove('is-on');
    clearDur = fast ? 950 : HOLIDAY.fogClear;
    tClear = performance.now();
    const reach = Math.hypot(vw, vh);
    for (let i = 0; i < 10; i++) {       // el vaho no se va parejo: se retira por parches, blandos y encimados
      blobs.push({ x: Math.random() * vw, y: Math.random() * vh, r: reach * (0.3 + Math.random() * 0.34), wait: Math.random() * 0.45, now: 0 });
    }
    glass.style.transition = `opacity ${clearDur}ms cubic-bezier(.5,.05,.6,.95)`;
    glass.style.opacity = '0';
    ink.style.transition = `opacity ${Math.round(clearDur * 0.55)}ms ease`;
    ink.style.opacity = '0';
    setTimeout(finish, clearDur + 140);
  };
  function quick() { clear(true); }

  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - prev) / 1000 || 0);
    prev = now;

    if (demo) {
      const p = Math.min(1, (now - demo.start) / demo.dur);
      let left = (p * 0.82 + (p * p * (3 - 2 * p)) * 0.18) * demo.total;     // parejo, con arranque y final suaves
      let head = null;
      for (const it of demo.items) {
        if (left <= 0) break;
        if (it.gap) {                                // el dedo en el aire, yendo al próximo trazo
          const k = Math.min(1, left / it.len);
          head = [it.from[0] + (it.to[0] - it.from[0]) * k, it.from[1] + (it.to[1] - it.from[1]) * k];
          left -= it.len;
          continue;
        }
        const upto = Math.max(1, Math.round(Math.min(1, left / it.len) * it.pts.length));
        if (!it.s) { it.s = newStroke(demo.width); it.s.soft = 0.5; it.s.ink = true; }
        if (it.s.pts.length !== upto) {
          it.s.pts = it.pts.slice(0, upto);
          dirty = true;
          if (upto === it.pts.length && it.pts.length > 1 && demo.drips < 6 && Math.random() < 0.24) {   // alguna letra chorrea
            demo.drips += 1;
            let low = it.pts[0];
            it.pts.forEach((q) => { if (q[1] > low[1]) low = q; });
            spawnDrip(low[0], low[1] + demo.width * 0.42, 500 + Math.random() * 2200);
          }
        }
        head = it.pts[upto - 1];
        left -= it.len;
      }
      if (head) tip.style.transform = `translate(${head[0]}px, ${head[1]}px)`;
      if (p >= 1) { tip.classList.remove('is-on'); demo = null; }
    }

    for (const d of drips) {
      if (d.wait > 0) { d.wait -= dt * 1000; continue; }
      if (d.run >= d.len) continue;
      const slow = 1 - (d.run / d.len) * 0.75;               // arranca y se va frenando
      d.run += d.v * slow * dt;
      d.y += d.v * slow * dt;
      d.x += Math.sin(d.ph + d.run * 0.07) * 0.22;
      addPoint(d.s, d.x, d.y, 1.5);
    }

    if (state === 'on' && t0) {
      const elapsed = now - t0;
      skip.style.setProperty('--left', Math.max(0, 1 - elapsed / HOLIDAY.fogHold).toFixed(3));
      const drawing = cur || now - lastDraw < 1100;
      if (elapsed >= HOLIDAY.fogHold && (!drawing || elapsed >= HOLIDAY.fogMax)) clear(false);
    } else if (state === 'out') {
      const p = Math.min(1, (now - tClear) / clearDur);
      grow = p * p * 150;
      for (const b of blobs) {
        const q = Math.max(0, (p - b.wait) / (1 - b.wait));
        b.now = b.r * (q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2);
      }
      dirty = true;
    }
    deliver();
  };

  /* ── dibujar ── */
  fog.addEventListener('pointerdown', (e) => {
    if (state !== 'on' || e.target.closest('.hol-fog__hint') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    cur = newStroke(WIDTH);
    addPoint(cur, e.clientX, e.clientY, 0);
    lastDraw = performance.now();
    try { fog.setPointerCapture(e.pointerId); } catch (err) { /* puntero ya suelto */ }
  });
  fog.addEventListener('pointermove', (e) => {
    if (!cur || state !== 'on') return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    let moved = false;
    (evs.length ? evs : [e]).forEach((ev) => { moved = addPoint(cur, ev.clientX, ev.clientY) || moved; });
    if (moved) lastDraw = performance.now();
  });
  const lift = () => { if (cur) { dripsFrom(cur); cur = null; lastDraw = performance.now(); } };
  fog.addEventListener('pointerup', lift);
  fog.addEventListener('pointercancel', lift);
  fog.addEventListener('contextmenu', (e) => e.preventDefault());
  skip.addEventListener('click', quick);
  window.addEventListener('wheel', quick, { passive: true });    // scrollear lo despeja al instante
  window.addEventListener('keydown', quick);
  window.addEventListener('resize', sizeMask, { passive: true });
  sizeMask();
  dirty = false;                                                  // sin trazos todavía: sin máscara, vaho entero

  // El reloj arranca con la página ya cargada (o a los 2,8 s, lo que pase primero).
  const begin = () => {
    if (t0 || state !== 'on') return;
    t0 = performance.now();
    hint.classList.add('is-on');
    setTimeout(() => {
      if (state !== 'on' || cur || strokes.length) return;       // si ya están dibujando, no hace falta la pista
      demo = greeting();
      ink.style.opacity = String(demo.tint);
      tip.style.setProperty('--tip', `${Math.round(demo.width + 12)}px`);
      tip.classList.add('is-on');
    }, 550);
  };
  if (document.readyState === 'complete') setTimeout(begin, 300);
  else window.addEventListener('load', () => setTimeout(begin, 300), { once: true });
  setTimeout(begin, 2800);
  setTimeout(finish, HOLIDAY.fogMax + HOLIDAY.fogClear + 4000);   // por las dudas: nunca queda tapando
  raf = requestAnimationFrame(tick);
}

/* ══════════ arranque ══════════ */
function initHoliday() {
  if (window.__pslHoliday) return;
  const params = new URLSearchParams(window.location.search);
  const force = params.get('holiday');
  const now = new Date();
  if (force === 'off' || (force !== 'on' && (now < HOLIDAY.from || now >= HOLIDAY.until))) return;
  window.__pslHoliday = true;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Capas fijas fuera de los bloques. El .pslsc es solo para que les llegue el CSS del bloque compilado.
  const ns = document.createElement('div');
  ns.className = 'pslsc';
  const layer = document.createElement('div');
  layer.className = 'hol';
  ns.appendChild(layer);
  document.body.appendChild(ns);

  mountLights();
  if (reduce) return;
  mountSnow(layer);

  // Vaho: una vez por visita. En localhost y en una copia de vista previa (<html data-holiday-preview>, la arma
  // tools/holiday/export_preview.py) sale siempre, para poder probarlo y mostrarlo. ?fog=1 / ?fog=0 lo fuerzan.
  const KEY = 'psl-holiday-fog';
  let seen = false;
  try { seen = sessionStorage.getItem(KEY) === '1'; } catch (err) { /* sin storage */ }
  const local = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)
    || document.documentElement.hasAttribute('data-holiday-preview');
  const fog = params.has('fog') ? params.get('fog') !== '0' : (!seen || local);
  if (fog) {
    try { sessionStorage.setItem(KEY, '1'); } catch (err) { /* sin storage */ }
    mountFog(layer, params);
  }
}

export { initHoliday };
