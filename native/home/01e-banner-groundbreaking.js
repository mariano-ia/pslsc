/* Bloque 01e · Banner Groundbreaking (fase "Después") — contador para arriba + video de fondo que corre una vez.
   initGbSince: cuenta el tiempo DESDE la primera palada (fecha en data-gb-since) en días, horas y minutos, y muestra
   la tira (sin JS queda oculta). Si la fecha todavía no llegó, la tira no aparece: nunca muestra un tiempo negativo.
   initGbVideo vive en 01d-hero-groundbreaking.js (el hero usaba el mismo video); el build lo mete dentro de este bloque. */
import { initGbVideo } from './01d-hero-groundbreaking.js';

function initGbSince(root = document) {
  root.querySelectorAll('[data-gb-since]').forEach((el) => {
    if (el.dataset.gbBound) return;
    el.dataset.gbBound = '1';
    const since = new Date(el.dataset.gbSince).getTime();
    if (Number.isNaN(since) || Date.now() < since) return;
    const out = {};
    el.querySelectorAll('[data-u]').forEach((n) => { out[n.dataset.u] = n; });
    const pad = (n) => String(n).padStart(2, '0');
    const tick = () => {
      const s = Math.max(0, Math.floor((Date.now() - since) / 1000));
      if (out.d) out.d.textContent = pad(Math.floor(s / 86400));
      if (out.h) out.h.textContent = pad(Math.floor(s / 3600) % 24);
      if (out.m) out.m.textContent = pad(Math.floor(s / 60) % 60);
    };
    tick();
    el.hidden = false;
    setInterval(tick, 1000);   // solo cambia el minuto, pero así nunca queda atrasado al volver a la pestaña
  });
}

export { initGbSince, initGbVideo };
