// ui.js — pannello dei controlli, riquadro (lo schema con il bilancio dell'energia, il grafico), fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v).replace('-', '−');
export const fmt = { num };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
const ink = '#2a2f36', mute = '#5d6570', red = '#c9301c';
const KEY = { hot: '#e0472c', water: '#4a9fd8', cup: '#b08a35', ice: '#86cfe8', melt: '#2c67dc', loss: '#9aa1ab' };
const TITLES = { mix: 'La mescolanza', elec: 'Il riscaldatore', joule: 'Il mulinello di Joule' };

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);
  const g = (v) => `${num(v, 0)} g`, C = (v, d = 0) => `${num(v, d)} °C`;
  const mass = (key, label, min, max, step = 5) => slider(key, { range: () => [typeof min === 'function' ? min() : min, max, step], read: () => state[key], write: (v) => { state[key] = v; }, label: () => label, text: () => g(state[key]) });
  const temp = (key, label, min, max, step = 1) => slider(key, { range: () => [min, max, step], read: () => state[key], write: (v) => { state[key] = v; }, label: () => label, text: () => C(state[key], step < 1 ? 1 : 0) });

  seg('exp', '', [['mix', 'Mescolanze', 'acqua calda, metalli e ghiaccio'], ['elec', 'Riscaldatore', 'una resistenza immersa nel liquido'], ['joule', 'Mulinello', 'il lavoro dei pesi scalda l\'acqua']]);
  seg('add', 'Che cosa si aggiunge', [['water', 'Acqua calda', 'per trovare la massa equivalente del calorimetro'], ['metal', 'Metallo', 'per trovare il calore specifico'], ['ice', 'Ghiaccio', 'per trovare il calore latente di fusione']]);
  mass('m1', 'Acqua nel vaso', () => (state.add === 'metal' ? 170 : 100), 250);
  temp('T1', 'Temperatura dell\'acqua', 2, 60);
  mass('m2', 'Acqua calda', 50, 200);
  temp('T2', 'Temperatura dell\'acqua calda', 30, 95);
  seg('metal', 'Metallo, tolto dall\'acqua a 100 °C', Object.entries(ctx.metals).map(([k, m]) => [k, m.name, m.secret ? 'da riconoscere dal calore specifico' : `massa molare ${num(m.M, 1)} g/mol`]), 3);
  mass('mm', 'Massa del campione', 50, 150);
  mass('mi', 'Ghiaccio', 10, 60);
  temp('Ti', 'Temperatura del ghiaccio', -20, 0);
  seg('cont', 'Contenitore', [['dewar', 'Calorimetro', 'il vaso dentro l\'isolante, con il coperchio'], ['beaker', 'Bicchiere', 'lo stesso vaso, scoperto e senza isolante']]);
  seg('liq', 'Liquido', Object.entries(ctx.liquids).map(([k, l]) => [k, l.name]), 2);
  mass('ml', 'Massa del liquido', 150, 300);
  temp('Tl', 'Temperatura di partenza', 5, 40, 0.5);
  slider('V', { range: () => [2, 12, 0.5], read: () => state.V, write: (v) => { state.V = v; }, label: () => 'Tensione', text: ctx.text.V });
  slider('dur', { range: () => [1, 10, 0.5], read: () => state.dur, write: (v) => { state.dur = v; }, label: () => 'Durata', text: () => `${num(state.dur, state.dur % 1 ? 1 : 0)} min` });
  slider('M', { range: () => [5, 15, 0.01], read: () => state.M, write: (v) => { state.M = v; }, label: () => 'Massa di ciascun peso', text: () => `${num(state.M, 2)} kg` });
  slider('n', { range: () => [1, 30, 1], read: () => state.n, write: (v) => { state.n = v; }, label: () => 'Discese', text: () => `${state.n} <small>· da 1,60 m</small>` });
  slider('mw', { range: () => [4.5, 6.5, 0.01], read: () => state.mw, write: (v) => { state.mw = v; }, label: () => 'Acqua nel recipiente', text: () => `${num(state.mw, 2)} kg` });
  slider('off', { range: () => [-0.3, 0.3, 0.01], read: () => state.off, write: (v) => { state.off = v; }, label: () => 'Partenza rispetto all\'aria', text: () => `${state.off > 0.001 ? '+' : ''}${num(Math.abs(state.off) < 0.001 ? 0 : state.off, 2)} °C` });
  temp('Ta', 'Temperatura dell\'aria', 10, 30);
  toggle('stir', 'Agitatore', 'mescola l\'acqua: gli scambi sono più rapidi');
  toggle('corr', 'Correggi le dispersioni', 'prolunga le due rette del grafico, prima e dopo');
  toggle('useMe', 'Conta il calorimetro', 'con la sua massa equivalente d\'acqua');
  seg('speed', 'Tempo', [[1, '1×', 'Tempo reale'], [10, '10×'], [30, '30×'], [60, '60×']]);
  toggle('cutaway', 'Spaccato', 'apre davanti l\'isolante o il recipiente di rame');
  toggle('colors', 'Colore della temperatura', 'l\'acqua va dal blu al rosso');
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
  /** Testo con i pedici: «m_e» scrive una e piccola, in basso. */
  const rich = (t, x, y, o = {}) => { const s = o.size || 22; t.split(/_(.)/).forEach((p, i) => { if (!p) return; text(p, x, i % 2 ? y + s * 0.28 : y, { ...o, size: i % 2 ? Math.round(s * 0.78) : s }); x += sc.measureText(p).width + (i % 2 ? 1 : 0); }); };
  const kJ = (v) => (Math.abs(v) >= 1000 ? `${num(v / 1000, 2)} kJ` : `${num(v, 0)} J`);

  return {
    refresh,
    sync() {
      const e = state.exp;
      document.querySelectorAll('[data-only]').forEach((el) => { el.hidden = !el.dataset.only.split(' ').some((x) => x === e || x === `${e}-${state.add}`); });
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

    /** La formula, il valore ricavato e il bilancio. d: { formula, result, note, inn: [{name, v, key}], out, inLabel, outLabel } */
    drawEnergy(d) {
      const W = sch.width, Hh = sch.height, x0 = 24, w = W - 48;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, Hh);
      rich(d.formula, x0, 28, { size: 23 });
      rich(d.result, x0, 72, { size: 30, weight: 700, col: red });
      if (d.note) text(d.note, W - 24, 74, { size: 21, col: mute, align: 'right', weight: 500 });
      const sum = (l) => l.reduce((s, e) => s + e.v, 0), top = Math.max(sum(d.inn), sum(d.out), 1e-6), any = d.any;
      const bar = (y, list, label) => {
        text(label, x0, y - 17, { size: 21, col: mute, weight: 500 });
        text(any ? kJ(sum(list)) : '—', W - 24, y - 17, { size: 21, align: 'right' });
        sc.fillStyle = 'rgba(42,47,54,0.07)'; sc.fillRect(x0, y, w, 26);
        if (!any) return;
        let x = x0;
        for (const e of list) { const l = (w * e.v) / top; sc.fillStyle = KEY[e.key]; sc.fillRect(x, y, l, 26); if (l > 2) { sc.fillStyle = '#f7f7f5'; sc.fillRect(x + l - 1.5, y, 1.5, 26); } x += l; }
      };
      bar(132, d.inn, d.inLabel); bar(202, d.out, d.outLabel);
      // la legenda, su due righe
      let x = x0, y = 252;
      for (const e of d.inn.concat(d.out)) {
        sc.font = `500 21px ${MONO}`;
        const t = any ? `${e.name} ${kJ(e.v)}` : e.name, tw = sc.measureText(t).width + 24;
        if (x + tw > W - 16) { x = x0; y += 32; }
        if (y > Hh - 10) break;
        sc.fillStyle = KEY[e.key]; sc.fillRect(x, y - 8, 15, 15);
        text(t, x + 21, y, { size: 21, weight: 500 });
        x += tw + 16;
      }
      sc.textBaseline = 'alphabetic';
    },

    /** Grafico. series: [{x, y, color, width, dash}]; points: [{x, y, color, r, ring}] */
    drawPlot({ series = [], points = [], vlines = [], X0, X1, Y0, Y1, xLabel, yLabel, legend }) {
      const W = plot.width, Hh = plot.height, padL = 78, padB = 44, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 21px ${MONO}`; pc.fillStyle = mute;
      const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 150)));
      let ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
      // mai etichette più fitte di 32 px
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
        pc.beginPath(); s.x.forEach((x, i) => (i ? pc.lineTo(xOf(x), yOf(s.y[i])) : pc.moveTo(xOf(x), yOf(s.y[i])))); pc.stroke(); pc.setLineDash([]);
      }
      for (const p of points) { pc.beginPath(); pc.arc(xOf(p.x), yOf(p.y), p.r || 6, 0, Math.PI * 2); pc.fillStyle = p.color; pc.fill(); if (p.ring) { pc.strokeStyle = p.ring; pc.lineWidth = 2.5; pc.stroke(); } if (p.label) { pc.font = `600 21px ${MONO}`; const end = xOf(p.x) + 14 + pc.measureText(p.label).width > W - padR; pc.textAlign = end ? 'right' : 'left'; pc.fillStyle = p.ink || p.color; pc.fillText(p.label, xOf(p.x) + (end ? 4 : 13), yOf(p.y) + (p.below ? 26 : -11)); } }
      pc.restore();
      // le scritte sopra le curve, su un velo chiaro
      const label = (t, x, col) => { const w = pc.measureText(t).width; pc.fillStyle = 'rgba(247,247,245,0.84)'; pc.fillRect((pc.textAlign === 'right' ? x - w : x) - 4, padT - 2, w + 8, 26); pc.fillStyle = col; pc.fillText(t, x, padT + 18); return w; };
      pc.font = `500 21px ${MONO}`; pc.textAlign = 'left'; const yw = label(yLabel, padL + 6, mute);
      pc.textAlign = 'right';
      if (legend) { let lx = W - padR - 6; for (const [t, col] of legend.slice().reverse()) { if (lx - pc.measureText(t).width < padL + yw + 24) break; lx -= label(t, lx, col) + 18; } }
      pc.fillStyle = mute; pc.fillText(xLabel, W - padR, Hh - 14);
      pc.strokeStyle = 'rgba(18,21,26,0.35)'; pc.beginPath(); pc.moveTo(padL - 0.5, padT); pc.lineTo(padL - 0.5, Hh - padB); pc.stroke();
    },
  };
}
