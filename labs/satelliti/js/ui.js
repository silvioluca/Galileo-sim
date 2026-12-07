// ui.js — pannello dei controlli, riquadro (la formula e il bilancio dell'energia, il grafico), fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v).replace('-', '−');
/** Una durata leggibile: 47 s, 12 min 30 s, 1 h 32 min, 2 g 4 h. */
const dur = (s) => {
  s = Math.max(0, Math.round(s));
  if (s < 60) return `${s} s`;
  if (s < 3600) { const m = Math.floor(s / 60), r = s % 60; return r ? `${m} min ${r} s` : `${m} min`; }
  if (s < 172800) { const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return m === 60 ? `${h + 1} h` : m ? `${h} h ${m} min` : `${h} h`; }
  const d = Math.floor(s / 86400), h = Math.round((s % 86400) / 3600); return h ? `${d} g ${h} h` : `${d} g`;
};
export const fmt = { num, dur };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
const ink = '#2a2f36', mute = '#5d6570', red = '#c9301c';
const TITLES = { cannon: 'Il cannone di Newton', orbit: 'L\'orbita', geo: 'L\'orbita geostazionaria', escape: 'La velocità di fuga' };

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);
  const km = (v) => `${num(v, 0)} km`;
  /** Un cursore che si aggancia ai valori notevoli quando ci si passa vicino. */
  const snapped = (key, { label, range, snaps = () => [], text }) => slider(key, {
    range, label: () => label, text,
    read: () => state[key],
    write: (v) => { const [lo, hi] = range(), tol = (hi - lo) * 0.012, s = snaps().find((q) => Math.abs(q - v) < tol); state[key] = s ?? v; },
  });

  seg('exp', '', [['cannon', 'Cannone', 'il cannone di Newton: un lancio orizzontale dalla cima di una montagna'], ['orbit', 'Orbite', 'periodo, velocità, aree uguali'], ['geo', 'Geostazionaria', 'la Terra ruota sotto il satellite'], ['escape', 'Fuga', 'un lancio verso l\'alto, anche da altri mondi']], 2);
  snapped('hc', { label: 'Altezza della montagna', range: () => [100, 2000, 10], text: () => km(state.hc) });
  snapped('vc', { label: 'Velocità del proiettile', range: () => [1, 12.5, 0.01], snaps: () => ctx.snapsV(), text: ctx.text.vc });
  snapped('ho', { label: 'Quota del lancio', range: () => [200, 40000, 10], snaps: () => [420, 20182, 35786], text: ctx.text.ho });
  snapped('ko', { label: 'Velocità al lancio', range: () => [0.6, 1.5, 0.001], snaps: () => [1, Math.SQRT2], text: ctx.text.ko });
  snapped('hg', { label: 'Quota dell\'orbita', range: () => [200, 42000, 10], snaps: () => [800, 20182, 35786], text: ctx.text.hg });
  snapped('inc', { label: 'Inclinazione sull\'equatore', range: () => [0, 100, 1], snaps: () => [0], text: () => `${num(state.inc, 0)}°${state.inc > 90 ? ' <small>· retrograda</small>' : state.inc === 90 ? ' <small>· polare</small>' : ''}` });
  seg('body', 'Da dove si lancia', Object.entries(ctx.bodies).map(([k, b]) => [k, b.name, `raggio ${num(b.R / 1000, 0)} km`]), 4);
  snapped('ke', { label: 'Velocità verso l\'alto', range: () => [0.3, 1.4, 0.001], snaps: () => [1], text: ctx.text.ke });
  seg('speed', 'Un secondo vale', [[60, '1 min'], [300, '5 min'], [1200, '20 min'], [3600, '1 h'], [14400, '4 h']], 5);
  toggle('preview', 'Traiettoria prevista', 'tratteggiata, prima e durante il volo');
  toggle('vectors', 'Vettori', 'velocità (blu) e forza di gravità (rosso)');
  toggle('areas', 'Aree uguali', 'il raggio spazza dodici settori in tempi uguali');
  toggle('follow', 'Ruota con la Terra', 'la telecamera gira con la superficie');
  toggle('outline', 'Contorno', 'evidenzia ciò che si muove');
  toggle('labels', 'Etichette');
  seg('quality', 'Qualità di calcolo', [['low', 'Fluida'], ['medium', 'Bilanciata'], ['high', 'Massima']]);

  const chips = (host, list, key) => {
    host.innerHTML = '';
    for (const [id, text, title] of list) {
      const b = document.createElement('button');
      b.className = 'btn'; b.textContent = text; if (title) b.title = title; b.dataset.id = id;
      b.addEventListener('click', () => on(key, id));
      host.appendChild(b);
    }
  };
  chips($('#presets'), ctx.presets, 'preset');
  for (const id of ['go', 'pause', 'reset', 'clear', 'fullscreen']) $(`#${id}`).addEventListener('click', () => on(id));
  const setPanel = (show) => { $('#panel').classList.toggle('collapsed', !show); document.body.classList.toggle('panel-off', !show); on('layout'); };
  $('#hide-panel').addEventListener('click', () => setPanel($('#panel').classList.contains('collapsed')));
  $('#panel-toggle').addEventListener('click', () => setPanel(true));
  $('#scrim').addEventListener('click', () => setPanel(false));

  const plot = $('#plot'), pc = plot.getContext('2d');
  const sch = $('#schema'), sc = sch.getContext('2d');
  let clockTxt = '', kinds = '';
  const text = (t, x, y, { size = 22, col = ink, align = 'left', weight = 600 } = {}) => { sc.font = `${weight} ${size}px ${MONO}`; sc.fillStyle = col; sc.textAlign = align; sc.textBaseline = 'middle'; sc.fillText(t, x, y); };
  /** Testo con i pedici: «v_f» scrive una f piccola, in basso. */
  const rich = (t, x, y, o = {}) => { const s = o.size || 22; t.split(/_(.)/).forEach((p, i) => { if (!p) return; text(p, x, i % 2 ? y + s * 0.28 : y, { ...o, size: i % 2 ? Math.round(s * 0.78) : s }); x += sc.measureText(p).width + (i % 2 ? 1 : 0); }); };
  const MJ = (v) => `${num(Math.abs(v) < 5e3 ? 0 : v / 1e6, Math.abs(v) < 1e7 ? 2 : 1)} MJ/kg`;

  return {
    refresh,
    sync() {
      const e = state.exp;
      document.querySelectorAll('[data-only]').forEach((el) => { el.hidden = !el.dataset.only.split(' ').includes(e); });
      chips($('#views'), ctx.views(), 'view');
      $('#live-title').textContent = TITLES[e];
      const list = ctx.kinds(), key = list.map((x) => x.join()).join('|');
      if (key !== kinds) {
        kinds = key; const host = $('#plot-kind'); host.innerHTML = '';
        for (const [k, t, title] of list) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; b.title = title; b.addEventListener('click', () => { state.plotKind = k; on('plotKind'); }); host.appendChild(b); }
      }
      if (!list.some((x) => x[0] === state.plotKind)) state.plotKind = list[0][0];
      document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind));
    },
    togglePanel() { setPanel($('#panel').classList.contains('collapsed')); },
    setButtons({ go, lit, canGo, pause, canPause }) {
      const b = $('#go'), s = b.querySelector('span'), p = $('#pause');
      if (s.textContent !== go) s.textContent = go;
      b.classList.toggle('lit', lit); b.disabled = !canGo;
      if (p.textContent !== pause) p.textContent = pause;
      p.classList.toggle('on', pause !== 'Pausa'); p.disabled = !canPause;
    },
    setStatus(t, busy) { const s = $('#status'); if (s.textContent !== t) s.textContent = t; s.classList.toggle('busy', !!busy); },
    setFps(v) { $('#fps').textContent = v; },
    setClock(t) { if (t !== clockTxt) { clockTxt = t; $('#clock').innerHTML = t; } },
    setSide(a, b) { const x = $('#side1'), y = $('#side2'); if (x.textContent !== a) x.textContent = a; if (y.textContent !== b) y.textContent = b; },
    setMetrics(cells) {
      const m = $('#metrics');
      if (m.children.length !== cells.length) m.innerHTML = cells.map(() => '<div class="cell"><div class="k"></div><div class="v"></div><div class="s"></div></div>').join('');
      cells.forEach((c, i) => {
        const el = m.children[i], k = `${c.k}|${c.v}|${c.s}`;
        if (el._k === k) return;
        el._k = k; el.children[0].textContent = c.k; el.children[1].innerHTML = c.v; el.children[2].innerHTML = c.s || '&nbsp;'; el.title = (c.s || '').replace(/<[^>]+>/g, ''); el.dataset.p = c.p || 1;
      });
    },
    boot() { $('#boot').classList.add('done'); setTimeout(() => $('#boot').remove(), 900); },
    layout() {
      const panel = $('#panel'), metrics = $('#metrics').getBoundingClientRect();
      return { left: panel.classList.contains('collapsed') ? 0 : panel.getBoundingClientRect().right, metricsTop: metrics.height ? metrics.top : innerHeight };
    },

    /**
     * La formula, il risultato e l'energia per chilogrammo: cinetica, potenziale e totale su un asse con lo zero al centro.
     * d: { formula, result, note, K, U, E, scale, any, eColor, verdict }
     */
    drawEnergy(d) {
      const W = sch.width, Hh = sch.height, x0 = 24, w = W - 48, zx = x0 + w / 2, k = (w / 2) / d.scale;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, Hh);
      rich(d.formula, x0, 28, { size: 23 });
      rich(d.result, x0, 72, { size: 30, weight: 700, col: red });
      if (d.note) {
        // allineata a destra, con i pedici: prima si misura
        let wd = 0; d.note.split(/_(.)/).forEach((q, i) => { sc.font = `500 ${i % 2 ? 16 : 21}px ${MONO}`; wd += sc.measureText(q).width + (i % 2 ? 1 : 0); });
        rich(d.note, W - 24 - wd, 74, { size: 21, col: mute, weight: 500 });
      }
      const row = (y, label, v, col) => {
        text(label, x0, y - 16, { size: 21, col: mute, weight: 500 });
        text(d.any ? MJ(v) : '—', W - 24, y - 16, { size: 21, align: 'right' });
        sc.fillStyle = 'rgba(42,47,54,0.07)'; sc.fillRect(x0, y, w, 22);
        if (!d.any) return;
        const l = Math.max(-w / 2, Math.min(w / 2, v * k));
        sc.fillStyle = col; sc.fillRect(Math.min(zx, zx + l), y, Math.abs(l), 22);
        if (Math.abs(v * k) > w / 2) { sc.fillStyle = '#f7f7f5'; const ex = l > 0 ? x0 + w - 14 : x0 + 8; sc.fillRect(ex, y, 3, 22); sc.fillRect(ex + 6 * Math.sign(l), y, 3, 22); }
      };
      row(124, 'cinetica  ½ v²', d.K, '#e0472c');
      row(184, 'potenziale  −GM/r', d.U, '#2c67dc');
      row(244, 'totale  E', d.E, d.eColor);
      // lo zero
      sc.strokeStyle = 'rgba(18,21,26,0.55)'; sc.lineWidth = 2; sc.beginPath(); sc.moveTo(zx, 112); sc.lineTo(zx, 272); sc.stroke();
      text('0', zx, 288, { size: 19, col: mute, align: 'center', weight: 500 });
      text('legato', zx - 14, 292, { size: 19, col: mute, align: 'right', weight: 500 });
      text('libero', zx + 14, 292, { size: 19, col: mute, align: 'left', weight: 500 });
      sc.textBaseline = 'alphabetic';
    },

    /** Grafico. series: [{x, y, color, width, dash}]; points: [{x, y, color, r, ring, label}] */
    drawPlot({ series = [], points = [], vlines = [], X0, X1, Y0, Y1, xLabel, yLabel, legend }) {
      const W = plot.width, Hh = plot.height, padL = 78, padB = 44, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 21px ${MONO}`; pc.fillStyle = mute;
      const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 150)));
      let ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
      while ((ys / (Y1 - Y0)) * (Hh - padT - padB) < 32) { const p = 10 ** Math.floor(Math.log10(ys) + 1e-9), f = Math.round(ys / p); ys = f === 1 ? 2 * p : f === 2 ? 5 * p : 10 * p; }
      const dec = (s) => (s < 0.0099 ? 3 : s < 0.099 ? 2 : s < 0.99 ? 1 : 0);
      pc.textAlign = 'center';
      const xlw = pc.measureText(xLabel).width + 40;
      for (let x = Math.ceil(X0 / xs - 1e-9) * xs; x <= X1 + 1e-9; x += xs) {
        const p = xOf(x); pc.strokeStyle = Math.abs(x) < xs / 2 ? 'rgba(18,21,26,0.3)' : 'rgba(18,21,26,0.08)'; pc.beginPath(); pc.moveTo(p, padT); pc.lineTo(p, Hh - padB); pc.stroke();
        if (p < W - padR - xlw) pc.fillText(num(Math.abs(x) < xs / 2 ? 0 : x, dec(xs)), p, Hh - 14);
      }
      pc.textAlign = 'right';
      for (let y = Math.ceil(Y0 / ys - 1e-9) * ys; y <= Y1 + 1e-9; y += ys) {
        const p = yOf(y); pc.strokeStyle = Math.abs(y) < ys / 2 ? 'rgba(18,21,26,0.3)' : 'rgba(18,21,26,0.08)'; pc.beginPath(); pc.moveTo(padL, p); pc.lineTo(W - padR, p); pc.stroke();
        pc.fillText(num(Math.abs(y) < ys / 2 ? 0 : y, dec(ys)), padL - 8, p + 7);
      }
      pc.save(); pc.beginPath(); pc.rect(padL, padT - 4, W - padL - padR, Hh - padT - padB + 4); pc.clip();
      for (const v of vlines) { pc.strokeStyle = v.color; pc.lineWidth = 2; pc.setLineDash([4, 5]); pc.beginPath(); pc.moveTo(xOf(v.x), padT); pc.lineTo(xOf(v.x), Hh - padB); pc.stroke(); pc.setLineDash([]); }
      for (const s of series) {
        if (s.x.length < 2) continue;
        pc.strokeStyle = s.color; pc.lineWidth = s.width || 3; pc.setLineDash(s.dash || []); pc.lineJoin = 'round';
        pc.beginPath(); s.x.forEach((x, i) => (i && !(s.breaks && s.breaks.has(i)) ? pc.lineTo(xOf(x), yOf(s.y[i])) : pc.moveTo(xOf(x), yOf(s.y[i])))); pc.stroke(); pc.setLineDash([]);
      }
      for (const p of points) {
        pc.beginPath(); pc.arc(xOf(p.x), yOf(p.y), p.r || 6, 0, Math.PI * 2); pc.fillStyle = p.color; pc.fill(); if (p.ring) { pc.strokeStyle = p.ring; pc.lineWidth = 2.5; pc.stroke(); }
        if (p.label) { pc.font = `600 21px ${MONO}`; const end = xOf(p.x) + 14 + pc.measureText(p.label).width > W - padR; pc.textAlign = end ? 'right' : 'left'; pc.fillStyle = p.ink || p.color; pc.fillText(p.label, xOf(p.x) + (end ? -13 : 13), yOf(p.y) + (p.below ? 26 : -11)); }
      }
      pc.restore();
      const label = (t, x, col) => { const w = pc.measureText(t).width; pc.fillStyle = 'rgba(247,247,245,0.84)'; pc.fillRect((pc.textAlign === 'right' ? x - w : x) - 4, padT - 2, w + 8, 26); pc.fillStyle = col; pc.fillText(t, x, padT + 18); return w; };
      pc.font = `500 21px ${MONO}`; pc.textAlign = 'left'; const yw = label(yLabel, padL + 6, mute);
      pc.textAlign = 'right';
      if (legend) { let lx = W - padR - 6; for (const [t, col] of legend.slice().reverse()) { if (lx - pc.measureText(t).width < padL + yw + 24) break; lx -= label(t, lx, col) + 18; } }
      pc.fillStyle = mute; pc.fillText(xLabel, W - padR, Hh - 14);
      pc.strokeStyle = 'rgba(18,21,26,0.35)'; pc.beginPath(); pc.moveTo(padL - 0.5, padT); pc.lineTo(padL - 0.5, Hh - padB); pc.stroke();
    },
  };
}
