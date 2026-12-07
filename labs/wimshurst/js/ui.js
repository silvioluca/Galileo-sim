// ui.js — pannello dei controlli, riquadro (lo schema dei dischi e dei terminali, il grafico), fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v).replace('-', '−');
const signed = (v, d) => { const r = Math.abs(v) < 0.5 * 10 ** -d ? 0 : v; return `${r > 0 ? '+' : ''}${num(r, d)}`; };
/** Una carica in µC, con il segno. */
const uC = (q, d = 2) => signed(q * 1e6, d);
const kV = (v, d = 0) => signed(v / 1000, d);
const uA = (i, d = 2) => num(Math.abs(i) < 0.5e-6 * 10 ** -d ? 0 : i * 1e6, d);
export const fmt = { num, uC, kV, uA, signed };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
const ink = '#2a2f36', mute = '#5d6570', POS = '#d8342a', NEG = '#2c67dc', BG = '#f7f7f5', METAL = '#9aa1ab', BRASS = '#b8913f', VIOLET = '#7b5cc4', AMBER = '#e0a020';

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);

  toggle('motor', 'Gira la manovella', 'una mano gira la manovella a ritmo costante');
  slider('crank', { range: () => [0.3, 2.5, 0.1], read: () => state.crank, write: (v) => { state.crank = v; }, label: () => 'Giri della manovella', text: () => `${num(state.crank, 1)} al secondo` });
  seg('dir', 'Verso', [['fwd', 'Giusto', 'i settori passano prima davanti alle spazzole, poi ai pettini'], ['rev', 'Al contrario', 'la manovella gira all\'indietro']]);
  toggle('brushes', 'Spazzole neutralizzatrici', 'le due barre con le spazzole che collegano settori opposti dello stesso disco');
  toggle('jars', 'Bottiglie di Leida', 'la lamina che unisce le armature esterne delle due bottiglie');
  slider('gap', { range: () => [0.5, 10, 0.5], read: () => state.gap, write: (v) => { state.gap = v; }, label: () => 'Distanza delle sfere', text: () => `${num(state.gap, 1)} cm` });
  slider('hum', { range: () => [20, 90, 5], read: () => state.hum, write: (v) => { state.hum = v; }, label: () => 'Umidità dell\'aria', text: () => `${state.hum} %` });
  toggle('charges', 'Mostra le cariche', 'un segno sui settori carichi, sulle sfere e sulle bottiglie');
  toggle('outline', 'Contorno', 'evidenzia ciò che si muove');
  toggle('labels', 'Etichette');
  slider('ambient', { range: () => [0, 1, 0.01], read: () => state.ambient, write: (v) => { state.ambient = v; }, label: () => 'Luce ambiente', text: () => (state.ambient < 0.03 ? 'buio' : `${Math.round(state.ambient * 100)} %`) });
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
  chips($('#views'), ctx.views, 'view');
  for (const id of ['go', 'pause', 'act', 'reset', 'fullscreen', 'discharge']) $(`#${id}`).addEventListener('click', () => on(id));
  const setPanel = (show) => { $('#panel').classList.toggle('collapsed', !show); document.body.classList.toggle('panel-off', !show); on('layout'); };
  $('#hide-panel').addEventListener('click', () => setPanel($('#panel').classList.contains('collapsed')));
  $('#panel-toggle').addEventListener('click', () => setPanel(true));
  $('#scrim').addEventListener('click', () => setPanel(false));
  {
    const host = $('#plot-kind');
    for (const [k, t, title] of ctx.kinds) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; b.title = title; b.addEventListener('click', () => { state.plotKind = k; on('plotKind'); }); host.appendChild(b); }
  }

  const plot = $('#plot'), pc = plot.getContext('2d');
  const sch = $('#schema'), sc = sch.getContext('2d');
  let clockTxt = '';
  const text = (t, x, y, { size = 21, col = ink, align = 'left', weight = 500 } = {}) => { sc.font = `${weight} ${size}px ${MONO}`; sc.fillStyle = col; sc.textAlign = align; sc.textBaseline = 'middle'; sc.fillText(t, x, y); };
  const sign = (x, y, s, r = 7) => {
    sc.fillStyle = '#ffffff'; sc.beginPath(); sc.arc(x, y, r + 1.5, 0, Math.PI * 2); sc.fill();
    sc.fillStyle = s > 0 ? POS : NEG; sc.beginPath(); sc.arc(x, y, r, 0, Math.PI * 2); sc.fill();
    sc.fillStyle = '#fff'; const a = r * 0.58, b = Math.max(1.6, r * 0.24);
    sc.fillRect(x - a, y - b / 2, 2 * a, b); if (s > 0) sc.fillRect(x - b / 2, y - a, b, 2 * a);
  };
  const line = (pts, col, w = 3, dash) => { sc.strokeStyle = col; sc.lineWidth = w; sc.setLineDash(dash || []); sc.beginPath(); pts.forEach(([x, y], i) => (i ? sc.lineTo(x, y) : sc.moveTo(x, y))); sc.stroke(); sc.setLineDash([]); };

  /** I dischi visti da davanti: l'anello esterno è il disco davanti, quello interno il disco dietro. */
  function diskPanel(x0, w, d) {
    text('I dischi', x0 + 14, 20, { size: 19, col: mute });
    const cx = x0 + w / 2, cy = 128, R1 = 92, R2 = 66, n = d.qA.length, pitch = (2 * Math.PI) / n;
    sc.strokeStyle = 'rgba(42,47,54,0.14)'; sc.lineWidth = 1.5;
    for (const R of [R1, R2]) { sc.beginPath(); sc.arc(cx, cy, R, 0, Math.PI * 2); sc.stroke(); }
    // le barre: continua quella davanti, tratteggiata quella dietro (sullo schermo y va in giù)
    if (d.brushes) for (const [a, R, dash] of [[d.barA, R1, null], [d.barB, R2, [6, 5]]]) line([[cx - R * Math.cos(a), cy + R * Math.sin(a)], [cx + R * Math.cos(a), cy - R * Math.sin(a)]], BRASS, 2.5, dash);
    // i pettini, a destra e a sinistra
    for (const s of [-1, 1]) { line([[cx + s * (R2 - 12), cy], [cx + s * (R1 + 12), cy]], BRASS, 4); }
    const draw = (q, ph, R) => {
      for (let k = 0; k < n; k++) {
        const a = ph + k * pitch, x = cx + R * Math.cos(a), y = cy - R * Math.sin(a), f = Math.min(1, Math.abs(q[k]) / d.qmax);
        if (f > 0.12) sign(x, y, Math.sign(q[k]), 4 + 3.5 * f);
        else { sc.fillStyle = METAL; sc.beginPath(); sc.arc(x, y, 3, 0, Math.PI * 2); sc.fill(); }
      }
    };
    draw(d.qA, d.phA, R1); draw(d.qB, d.phB, R2);
    // il verso di rotazione
    const arrow = (R, dir) => { const a0 = 2.1, a1 = a0 + dir * 0.5; sc.strokeStyle = mute; sc.lineWidth = 2; sc.beginPath(); sc.arc(cx, cy, R + (dir > 0 ? 14 : -14), -a0, -a1, dir > 0); sc.stroke(); const x = cx + (R + (dir > 0 ? 14 : -14)) * Math.cos(a1), y = cy - (R + (dir > 0 ? 14 : -14)) * Math.sin(a1), t = a1 + dir * Math.PI / 2; sc.fillStyle = mute; sc.beginPath(); sc.moveTo(x + 7 * Math.cos(t), y - 7 * Math.sin(t)); sc.lineTo(x - 5 * Math.sin(t), y - 5 * Math.cos(t)); sc.lineTo(x + 5 * Math.sin(t), y + 5 * Math.cos(t)); sc.fill(); };
    if (d.w) { arrow(R1, Math.sign(d.w)); arrow(R2, -Math.sign(d.w)); }
    text(`settori ${num(d.level * 1e9, 1)} nC`, x0 + 14, 272);
    text(`dischi ${num(Math.abs(d.w) / (2 * Math.PI), 1)} giri/s`, x0 + 14, 298, { col: mute });
  }
  /** I terminali: le due sfere, la tensione fra loro e quella a cui scocca la scintilla. */
  function termPanel(x0, w, d) {
    text('Lo spinterometro', x0 + 14, 20, { size: 19, col: mute });
    const cy = 92, r = 30, gp = Math.max(8, Math.min(70, d.gap * 900)), cx = x0 + w / 2;
    for (const [s, V] of [[-1, d.VL], [1, d.VR]]) {
      const x = cx + s * (gp / 2 + r);
      line([[x + s * r, cy], [x0 + (s > 0 ? w - 8 : 8), cy]], BRASS, 5);
      sc.fillStyle = '#e3d2a6'; sc.beginPath(); sc.arc(x, cy, r, 0, Math.PI * 2); sc.fill(); sc.strokeStyle = BRASS; sc.lineWidth = 2; sc.stroke();
      const nS = Math.min(6, Math.round(Math.abs(V) / 9e3));
      for (let i = 0; i < nS; i++) { const a = Math.PI + (s > 0 ? Math.PI : 0) + ((i - (nS - 1) / 2) * 0.42); sign(x + (r - 9) * Math.cos(a), cy + (r - 9) * Math.sin(a), Math.sign(V), 6); }
      text(`${kV(V)}`, x, cy + r + 22, { size: 19, align: 'center', col: mute });
    }
    if (d.spark) { sc.strokeStyle = VIOLET; sc.lineWidth = 3; sc.beginPath(); for (let i = 0; i <= 6; i++) { const x = cx - gp / 2 + (gp * i) / 6, y = cy + (i % 2 ? -6 : 6) * (i && i < 6 ? 1 : 0); i ? sc.lineTo(x, y) : sc.moveTo(x, y); } sc.stroke(); }
    // la tensione rispetto a quella di scarica
    const gx = x0 + 14, gw = w - 28, gy = 168, f = Math.min(1, Math.abs(d.dV) / d.Vb);
    sc.fillStyle = 'rgba(42,47,54,0.1)'; sc.fillRect(gx, gy, gw, 10);
    sc.fillStyle = f > 0.97 ? AMBER : ink; sc.fillRect(gx, gy, gw * f, 10);
    text(`scocca a ${num(d.Vb / 1000, 0)} kV`, x0 + 14, 196, { size: 19, col: mute });
    text(`${num(Math.abs(d.dV) / 1000, 1)} kV`, x0 + 14, 246, { weight: 700 });
    text(`distanza ${num(d.gap * 100, 1)} cm`, x0 + 14, 272);
    text(d.jars ? 'con le bottiglie' : 'senza bottiglie', x0 + 14, 298, { col: mute });
  }
  /** Dove va la carica: la corrente dei pettini e quelle che se ne vanno. */
  function flowPanel(x0, w, d) {
    text('Entra ed esce', x0 + 14, 20, { size: 19, col: mute });
    const rows = [['pettini', d.comb, BRASS], ['aria', d.leak, '#6e8fae'], ['corona', d.corona, VIOLET], ['scintille', d.spark, AMBER]];
    const top = Math.max(0.2e-6, ...rows.map((r) => Math.abs(r[1]))), bx = x0 + 128, bw = w - 128 - 16;
    rows.forEach(([t, v, col], i) => {
      const y = 60 + i * 40;
      text(t, x0 + 14, y, { size: 19, col: i ? mute : ink });
      sc.fillStyle = 'rgba(42,47,54,0.08)'; sc.fillRect(bx, y - 8, bw, 16);
      sc.fillStyle = col; sc.fillRect(bx, y - 8, bw * Math.min(1, Math.abs(v) / top), 16);
    });
    text(`pettini ${uA(d.comb)} µA`, x0 + 14, 246);
    text(d.state, x0 + 14, 272, { weight: 700 });
    text(d.note, x0 + 14, 298, { col: mute });
  }

  return {
    refresh,
    sync() {
      document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind));
    },
    togglePanel() { setPanel($('#panel').classList.contains('collapsed')); },
    setButtons({ go, lit, pause, act, actOn, canAct, busy }) {
      const b = $('#go'), s = b.querySelector('span'), p = $('#pause'), a = $('#act');
      if (s.textContent !== go) s.textContent = go;
      b.classList.toggle('lit', lit);
      if (p.textContent !== pause) p.textContent = pause;
      p.classList.toggle('on', pause !== 'Pausa');
      if (a.textContent !== act) a.textContent = act;
      a.classList.toggle('on', !!actOn); a.disabled = !canAct;
      $('#discharge').disabled = !!busy;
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

    /** Lo schema: i dischi, lo spinterometro, il bilancio delle correnti. */
    drawSchema(d) {
      const W = sch.width, Hh = sch.height, w = W / 3;
      sc.fillStyle = BG; sc.fillRect(0, 0, W, Hh);
      sc.strokeStyle = 'rgba(18,21,26,0.1)'; sc.lineWidth = 1;
      for (const x of [w, 2 * w]) { sc.beginPath(); sc.moveTo(x + 0.5, 10); sc.lineTo(x + 0.5, Hh - 10); sc.stroke(); }
      diskPanel(0, w, d.disk); termPanel(w, w, d.term); flowPanel(2 * w, w, d.flow);
      sc.textBaseline = 'alphabetic';
    },

    /** Grafico. series: [{x, y, color, width, dash}]; points: [{x, y, color, r, ring}]; hlines: [{y, color}] */
    drawPlot({ series = [], points = [], hlines = [], X0, X1, Y0, Y1, xLabel, yLabel, legend }) {
      const W = plot.width, Hh = plot.height, padL = 78, padB = 44, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = BG; pc.fillRect(0, 0, W, Hh);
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
      for (const h of hlines) { pc.strokeStyle = h.color; pc.lineWidth = 2; pc.setLineDash([6, 6]); pc.beginPath(); pc.moveTo(padL, yOf(h.y)); pc.lineTo(W - padR, yOf(h.y)); pc.stroke(); pc.setLineDash([]); }
      for (const s of series) {
        if (s.x.length < 2) continue;
        pc.strokeStyle = s.color; pc.lineWidth = s.width || 3; pc.setLineDash(s.dash || []); pc.lineJoin = 'round';
        pc.beginPath(); s.x.forEach((x, i) => (i ? pc.lineTo(xOf(x), yOf(s.y[i])) : pc.moveTo(xOf(x), yOf(s.y[i])))); pc.stroke(); pc.setLineDash([]);
      }
      for (const p of points) { pc.beginPath(); pc.arc(xOf(p.x), yOf(p.y), p.r || 6, 0, Math.PI * 2); pc.fillStyle = p.color; pc.fill(); if (p.ring) { pc.strokeStyle = p.ring; pc.lineWidth = 2.5; pc.stroke(); } }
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
