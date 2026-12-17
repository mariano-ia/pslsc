/**
 * Holiday (Navidad 2026) — guirnalda de luces, nieve y vidrio empañado. Ver 00c-holiday.html.
 *
 * Vanilla, sin dependencias. Todo es decorativo: no toca el contenido de la página (lo único de layout es que
 * en mobile baja unos px el contenido del hero, para que el titular no quede detrás de las bombitas).
 *  - mountLights: cuelga la guirnalda (render de Blender en capas) del borde de arriba de #hero.
 *  - mountSnow:   canvas fijo con pocos copos, muy lentos. Se pausa con la pestaña oculta.
 *  - mountFog:    vidrio empañado al entrar. Se dibuja con el mouse o el dedo y se despeja solo.
 * Respeta prefers-reduced-motion: sin vaho ni nieve, y las luces quedan fijas.
 */
const HOLIDAY = {
  from: new Date(2026, 11, 1),     // se prende el 1 de diciembre
  until: new Date(2027, 0, 2),     // y se apaga solo el 2 de enero
  fogHold: 7300,                   // ms con el vidrio empañado antes de empezar a despejarse
  fogClear: 2700,                  // ms que tarda en despejarse (≈ 10 s en total)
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
    <div class="hol-fog__tip"></div>
    <div class="hol-fog__hint">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16c2.6-7 4.6 3.4 7.4-2.4S15 16 17.6 9.6 20.4 8 21 7"/></svg>
      <span>Draw on the glass</span>
      <button type="button" class="hol-fog__skip" tabindex="-1">Skip</button>
    </div>`;
  const glass = fog.querySelector('.hol-fog__glass');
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
        mctx.lineWidth = s.width + extra + grow;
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
  const deliver = () => {
    if (!dirty || busy) return;
    dirty = false;
    paintMask();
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

  /* ── la pista: una estrella que se dibuja sola ── */
  const starPoints = () => {
    const R = Math.max(74, Math.min(118, Math.min(vw, vh) * 0.135));      // radio de las puntas
    const cx = vw * 0.5, cy = vh * (coarse ? 0.42 : 0.45);
    const wob = [1.0, 0.44, 1.04, 0.47, 0.97, 0.43, 1.03, 0.46, 0.98, 0.45, 1.02];   // a mano alzada: ninguna punta igual
    const v = wob.map((k, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 5 + (i % 3 - 1) * 0.035;
      return [cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k];
    });
    v[10] = [v[0][0] + 5, v[0][1] - 3];                                    // cierra un poco pasado, como a mano
    const pts = [];
    for (let i = 0; i < v.length - 1; i++) {
      for (let j = 0; j < 7; j++) {
        const t = j / 7, bow = Math.sin(t * Math.PI) * 0.05 * (i % 2 ? -1 : 1);
        const dx = v[i + 1][0] - v[i][0], dy = v[i + 1][1] - v[i][1];
        pts.push([v[i][0] + dx * t - dy * bow, v[i][1] + dy * t + dx * bow]);
      }
    }
    pts.push(v[10]);
    return pts;
  };

  /* ── estado y reloj ── */
  let state = 'on', t0 = 0, cur = null, lastDraw = 0, raf = 0, prev = 0;
  let demo = null;                      // { pts, s, start }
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
    setTimeout(finish, clearDur + 140);
  };
  function quick() { clear(true); }

  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - prev) / 1000 || 0);
    prev = now;

    if (demo) {
      const p = Math.min(1, (now - demo.start) / 1700);
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const upto = Math.max(1, Math.round(e * demo.pts.length));
      if (upto !== demo.s.pts.length) { demo.s.pts = demo.pts.slice(0, upto); dirty = true; }
      const head = demo.pts[upto - 1];
      tip.style.transform = `translate(${head[0]}px, ${head[1]}px)`;
      if (p >= 1) { tip.classList.remove('is-on'); dripsFrom(demo.s); demo = null; }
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
      demo = { pts: starPoints(), s: newStroke(WIDTH - 6), start: performance.now() };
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

  // Vaho: una vez por visita. En localhost sale siempre, para poder probarlo. ?fog=1 / ?fog=0 lo fuerzan.
  const KEY = 'psl-holiday-fog';
  let seen = false;
  try { seen = sessionStorage.getItem(KEY) === '1'; } catch (err) { /* sin storage */ }
  const local = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  const fog = params.has('fog') ? params.get('fog') !== '0' : (!seen || local);
  if (fog) {
    try { sessionStorage.setItem(KEY, '1'); } catch (err) { /* sin storage */ }
    mountFog(layer, params);
  }
}

export { initHoliday };
