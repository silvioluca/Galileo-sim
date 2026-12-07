// ui.js — pannello dei controlli, riquadro (la data, la scheda del corpo scelto, il grafico), fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v).replace('-', '−');
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
/** 5,97 · 10²⁴ */
const sci = (v, d = 2) => { const e = Math.floor(Math.log10(Math.abs(v))), m = v / 10 ** e; return `${num(m, d)} · 10${String(e).split('').map((c) => SUP[c]).join('')}`; };
/** Una durata in giorni, leggibile: 87,97 giorni, 11,86 anni, 23 h 56 min. */
const days = (d) => {
  const a = Math.abs(d);
  if (a < 2) { const h = Math.floor(a * 24), m = Math.round((a * 24 - h) * 60); return m === 60 ? `${h + 1} h` : `${h} h ${m} min`; }
  if (a < 3 * 365.25) return `${num(a, a < 100 ? 2 : 1)} giorni`;
  return `${num(a / 365.25, a < 100 * 365.25 ? 2 : 1)} anni`;
};
export const fmt = { num, sci, days };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
const mute = '#5d6570';

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { toggle, seg, refresh } = createControls(state, on);

  seg('exp', '', [['system', 'Il sistema', 'i pianeti attorno al Sole: un clic su un pianeta per i suoi dati'], ['k1', 'Ellissi', 'prima legge di Keplero: le orbite sono ellissi con il Sole in un fuoco'], ['k2', 'Aree', 'seconda legge di Keplero: in tempi uguali il raggio spazza aree uguali'], ['k3', 'Periodi', 'terza legge di Keplero: T² è proporzionale ad a³']], 2);
  seg('scale', 'Le distanze', [['lin', 'Lineari', 'in proporzione: 1 UA = 15 cm della scena'], ['log', 'Logaritmiche', 'ogni passo moltiplica la distanza: si vedono insieme i pianeti vicini e quelli lontani']]);
  toggle('trueSize', 'Grandezze vere', 'Sole e pianeti nella stessa scala delle distanze');
  toggle('extras', 'Plutone e la cometa di Halley');
  seg('sel', 'Il corpo', ctx.bodies.map((b) => [b.key, b.name, `${b.kind}`]), 3);
  toggle('strings', 'Il filo del giardiniere', 'dai due fuochi al pianeta: la somma non cambia');
  toggle('sectors', 'Dodici settori', 'ognuno percorso in un dodicesimo del periodo');
  seg('speed', 'Un secondo vale', [[1, '1 giorno'], [7, '1 settimana'], [30, '1 mese'], [100, '100 giorni'], [365.25, '1 anno'], [3652.5, '10 anni']], 3);
  toggle('vectors', 'Vettori', 'velocità (blu) e forza di gravità (rosso) del corpo scelto');
  toggle('orbits', 'Orbite');
  toggle('outline', 'Contorno', 'evidenzia il corpo scelto');
  toggle('labels', 'Etichette', 'un clic sul nome sceglie il corpo');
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
  for (const id of ['go', 'reset', 'peri', 'fullscreen']) $(`#${id}`).addEventListener('click', () => on(id));
  const setPanel = (show) => { $('#panel').classList.toggle('collapsed', !show); document.body.classList.toggle('panel-off', !show); on('layout'); };
  $('#hide-panel').addEventListener('click', () => setPanel($('#panel').classList.contains('collapsed')));
  $('#panel-toggle').addEventListener('click', () => setPanel(true));
  $('#scrim').addEventListener('click', () => setPanel(false));

  const plot = $('#plot'), pc = plot.getContext('2d');
  let clockTxt = '', kinds = '', cardKey = '';

  return {
    refresh,
    sync() {
      const e = state.exp;
      document.querySelectorAll('[data-only]').forEach((el) => { el.hidden = !el.dataset.only.split(' ').includes(e); });
      $('[data-ctl="trueSize"]').hidden = state.scale !== 'lin';
      chips($('#views'), ctx.views(), 'view');
      const list = ctx.kinds(), key = list.map((x) => x.join()).join('|');
      if (key !== kinds) {
        kinds = key; const host = $('#plot-kind'); host.innerHTML = '';
        for (const [k, t, title] of list) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; b.title = title; b.addEventListener('click', () => { state.plotKind = k; on('plotKind'); }); host.appendChild(b); }
      }
      if (!list.some((x) => x[0] === state.plotKind)) state.plotKind = list[0][0];
      document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind));
    },
    togglePanel() { setPanel($('#panel').classList.contains('collapsed')); },
    setButtons({ go, lit }) {
      const b = $('#go'), s = b.querySelector('span');
      if (s.textContent !== go) s.textContent = go;
      b.classList.toggle('lit', lit);
    },
    setTitle(t) { const el = $('#live-title'); if (el.textContent !== t) el.textContent = t; },
    setStatus(t, busy) { const s = $('#status'); if (s.textContent !== t) s.textContent = t; s.classList.toggle('busy', !!busy); },
    setFps(v) { $('#fps').textContent = v; },
    setClock(t) { if (t !== clockTxt) { clockTxt = t; $('#clock').innerHTML = t; } },
    setSide(a, b) { const x = $('#side1'), y = $('#side2'); if (x.textContent !== a) x.textContent = a; if (y.textContent !== b) y.textContent = b; },
    /** La scheda del corpo: due colonne di righe [nome, valore, nota]. */
    setCard(key, cols) {
      const html = cols.map(([title, rows]) => `<div class="col"><h3>${title}</h3><dl>${rows.map(([k, v, s]) => `<div${s ? ` title="${s}"` : ''}><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`).join('');
      if (html === cardKey) return;
      cardKey = html; $('#card').innerHTML = html; void key;
    },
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
     * Grafico. series: [{x, y, color, width, dash}]; points: [{x, y, color, r, ring, label, below}];
     * bars: [{x, w, y, color, label}]; vlines/hlines: [{x|y, color}]; xt/yt: tacche date [[valore, testo]].
     */
    drawPlot({ series = [], points = [], bars = [], vlines = [], hlines = [], X0, X1, Y0, Y1, xLabel, yLabel, legend, xt, yt }) {
      const W = plot.width, Hh = plot.height, padL = 78, padB = 44, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 21px ${MONO}`; pc.fillStyle = mute;
      const dec = (s) => (s < 0.0099 ? 3 : s < 0.099 ? 2 : s < 0.99 ? 1 : 0);
      if (!xt) {
        const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 150)));
        xt = []; for (let x = Math.ceil(X0 / xs - 1e-9) * xs; x <= X1 + 1e-9; x += xs) xt.push([x, num(Math.abs(x) < xs / 2 ? 0 : x, dec(xs))]);
      }
      if (!yt) {
        let ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
        while ((ys / (Y1 - Y0)) * (Hh - padT - padB) < 32) { const p = 10 ** Math.floor(Math.log10(ys) + 1e-9), f = Math.round(ys / p); ys = f === 1 ? 2 * p : f === 2 ? 5 * p : 10 * p; }
        yt = []; for (let y = Math.ceil(Y0 / ys - 1e-9) * ys; y <= Y1 + 1e-9; y += ys) yt.push([y, num(Math.abs(y) < ys / 2 ? 0 : y, dec(ys))]);
      }
      pc.textAlign = 'center';
      const xlw = pc.measureText(xLabel).width + 40;
      for (const [x, t] of xt) {
        const p = xOf(x); pc.strokeStyle = 'rgba(18,21,26,0.08)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(p, padT); pc.lineTo(p, Hh - padB); pc.stroke();
        if (t && p < W - padR - xlw) pc.fillText(t, p, Hh - 14);
      }
      pc.textAlign = 'right';
      for (const [y, t] of yt) {
        const p = yOf(y); pc.strokeStyle = 'rgba(18,21,26,0.08)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(padL, p); pc.lineTo(W - padR, p); pc.stroke();
        pc.fillText(t, padL - 8, p + 7);
      }
      pc.save(); pc.beginPath(); pc.rect(padL, padT - 4, W - padL - padR, Hh - padT - padB + 4); pc.clip();
      for (const b of bars) {
        const x0 = xOf(b.x - b.w / 2), x1 = xOf(b.x + b.w / 2), y0 = yOf(Math.max(Y0, 0)), y1 = yOf(b.y);
        pc.fillStyle = b.color; pc.fillRect(x0, Math.min(y0, y1), x1 - x0, Math.abs(y1 - y0));
      }
      for (const v of vlines) { pc.strokeStyle = v.color; pc.lineWidth = 2; pc.setLineDash([4, 5]); pc.beginPath(); pc.moveTo(xOf(v.x), padT); pc.lineTo(xOf(v.x), Hh - padB); pc.stroke(); pc.setLineDash([]); }
      for (const h of hlines) { pc.strokeStyle = h.color; pc.lineWidth = 2; pc.setLineDash([4, 5]); pc.beginPath(); pc.moveTo(padL, yOf(h.y)); pc.lineTo(W - padR, yOf(h.y)); pc.stroke(); pc.setLineDash([]); }
      for (const s of series) {
        if (s.x.length < 2) continue;
        pc.strokeStyle = s.color; pc.lineWidth = s.width || 3; pc.setLineDash(s.dash || []); pc.lineJoin = 'round';
        pc.beginPath(); s.x.forEach((x, i) => (i ? pc.lineTo(xOf(x), yOf(s.y[i])) : pc.moveTo(xOf(x), yOf(s.y[i])))); pc.stroke(); pc.setLineDash([]);
      }
      for (const b of bars) if (b.label) { pc.font = `600 19px ${MONO}`; pc.textAlign = 'center'; pc.fillStyle = b.ink || mute; pc.fillText(b.label, xOf(b.x), yOf(b.y) - 9); }
      for (const p of points) {
        pc.beginPath(); pc.arc(xOf(p.x), yOf(p.y), p.r || 6, 0, Math.PI * 2); pc.fillStyle = p.color; pc.fill(); if (p.ring) { pc.strokeStyle = p.ring; pc.lineWidth = 2.5; pc.stroke(); }
        if (p.label) { pc.font = `600 21px ${MONO}`; const end = p.left || xOf(p.x) + 14 + pc.measureText(p.label).width > W - padR; pc.textAlign = end ? 'right' : 'left'; pc.fillStyle = p.ink || p.color; pc.fillText(p.label, xOf(p.x) + (end ? -13 : 13), yOf(p.y) + (p.below ? 26 : -11)); }
      }
      pc.restore();
      const label = (t, x, col) => { const w = pc.measureText(t).width; pc.fillStyle = 'rgba(247,247,245,0.84)'; pc.fillRect((pc.textAlign === 'right' ? x - w : x) - 4, padT - 2, w + 8, 26); pc.fillStyle = col; pc.fillText(t, x, padT + 18); return w; };
      pc.font = `500 21px ${MONO}`; pc.textAlign = 'left'; const yw = label(yLabel, padL + 6, mute);
      pc.textAlign = 'right';
      if (legend) { let lx = W - padR - 6; for (const [t, col] of legend.slice().reverse()) { if (lx - pc.measureText(t).width < padL + yw + 24) break; lx -= label(t, lx, col) + 18; } }
      pc.fillStyle = mute; pc.fillText(xLabel, W - padR, Hh - 14);
      pc.strokeStyle = 'rgba(18,21,26,0.35)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(padL - 0.5, padT); pc.lineTo(padL - 0.5, Hh - padB); pc.stroke();
    },
  };
}
