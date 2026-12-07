// ui.js — pannello dei controlli, riquadro (lo schema del generatore, il grafico), fascia delle misure. Nessuna fisica qui.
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
const ink = '#2a2f36', mute = '#5d6570', POS = '#d8342a', NEG = '#2c67dc', BG = '#f7f7f5', METAL = '#9aa1ab', BELTC = '#c99a5e', VIOLET = '#7b5cc4';

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);

  toggle('motor', 'Motore acceso', 'il motore fa girare la cinghia');
  slider('speed', { range: () => [2, 10, 0.5], read: () => state.speed, write: (v) => { state.speed = v; }, label: () => 'Velocità della cinghia', text: () => `${num(state.speed, 1)} m/s` });
  seg('roller', 'Rullo in basso', [['teflon', 'Teflon', 'il teflon strappa elettroni alla gomma: la cinghia porta su carica positiva'], ['nylon', 'Nylon', 'il nylon cede elettroni alla gomma: la cinghia porta su carica negativa']]);
  slider('R', { range: () => [8, 15, 0.5], read: () => state.R, write: (v) => { state.R = v; }, label: () => 'Raggio della cupola', text: () => `${num(state.R, 1)} cm` });
  slider('hum', { range: () => [20, 90, 5], read: () => state.hum, write: (v) => { state.hum = v; }, label: () => 'Umidità dell\'aria', text: () => `${state.hum} %` });
  toggle('ball', 'Sfera di scarica', 'una sfera d\'ottone su un\'asta, collegata a terra');
  slider('gap', { range: () => [1, 30, 0.5], read: () => state.gap, write: (v) => { state.gap = v; }, label: () => 'Distanza dalla cupola', text: () => `${num(state.gap, 1)} cm`, disabled: () => !state.ball });
  seg('acc', 'Sulla cupola', [['none', 'Niente'], ['hair', 'Strisce', 'un ciuffo di strisce di carta velina incollato in cima'], ['plates', 'Piattini', 'cinque piattini di alluminio impilati'], ['point', 'Punta', 'un ago d\'acciaio avvitato sulla cupola, davanti a una candela']]);
  toggle('cut', 'Spaccato', 'toglie uno spicchio della cupola, per vedere il pettino in alto');
  toggle('charges', 'Mostra le cariche', 'un segno per ogni porzione di carica in eccesso');
  toggle('field', 'Mostra il campo', 'frecce nel piano verticale che passa per la cupola e la sfera: più scure dove il campo è più forte');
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
  for (const id of ['go', 'pause', 'act', 'reset', 'fullscreen', 'discharge', 'replates']) $(`#${id}`).addEventListener('click', () => on(id));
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
  const earth = (x, y) => { line([[x, y], [x, y + 10]], ink, 2.5); for (const [w, k] of [[16, 10], [10, 16], [4, 22]]) line([[x - w / 2, y + k], [x + w / 2, y + k]], ink, 2.5); };

  /** La cinghia: i due rulli, i pettini, la carica che sale sul tratto davanti. */
  function beltPanel(x0, w, d) {
    text('La cinghia', x0 + 14, 20, { size: 19, col: mute });
    const cx = x0 + w / 2 - 6, yT = 86, yB = 184, r = 15, xl = cx - r, xr = cx + r;
    // la cupola, accennata
    sc.strokeStyle = METAL; sc.lineWidth = 3; sc.beginPath(); sc.arc(cx, yT - 2, 40, Math.PI * 0.66, Math.PI * 2.34); sc.stroke();
    sc.strokeStyle = BELTC; sc.lineWidth = 6;
    sc.beginPath(); sc.moveTo(xl, yB); sc.lineTo(xl, yT); sc.arc(cx, yT, r, Math.PI, 0); sc.lineTo(xr, yB); sc.arc(cx, yB, r, 0, Math.PI); sc.stroke();
    for (const [y, col] of [[yT, METAL], [yB, d.roller === 'nylon' ? '#d9c79c' : '#e7e6df']]) { sc.fillStyle = col; sc.beginPath(); sc.arc(cx, y, r - 5, 0, Math.PI * 2); sc.fill(); sc.strokeStyle = 'rgba(42,47,54,0.35)'; sc.lineWidth = 1.5; sc.stroke(); }
    // i pettini, a destra (dove la cinghia sale)
    for (const y of [yT, yB]) { line([[xr + 26, y - 12], [xr + 26, y + 12]], '#b8913f', 4); for (let k = -1; k <= 1; k++) line([[xr + 26, y + k * 8], [xr + 9, y + k * 8]], '#b8913f', 2); }
    line([[xr + 26, yB + 12], [xr + 26, yB + 26]], ink, 2.5); earth(xr + 26, yB + 26);
    line([[xr + 26, yT - 12], [xr + 26, yT - 28]], '#b8913f', 3);
    // la carica sale sul tratto di destra
    if (d.I && d.v > 0.05) {
      const sp = 26, off = ((d.phase * 60) % sp + sp) % sp;
      for (let y = yB - 4 - off; y > yT + 4; y -= sp) sign(xr, y, d.sgn, 6.5);
    }
    sc.strokeStyle = mute; sc.lineWidth = 2;
    const ay = (yT + yB) / 2; line([[xl - 18, ay - 14], [xl - 18, ay + 14]], mute, 2); sc.fillStyle = mute; sc.beginPath(); sc.moveTo(xl - 18, ay + 20); sc.lineTo(xl - 23, ay + 11); sc.lineTo(xl - 13, ay + 11); sc.fill();
    text(`corrente ${uA(d.I)} µA`, x0 + 14, 246);
    text(`cinghia ${num(d.v, 1)} m/s`, x0 + 14, 272);
    text(`rullo di ${d.roller}`, x0 + 14, 298, { col: mute });
  }
  /** La cupola: le cariche sulla superficie, il campo rispetto al limite dell'aria. */
  function domePanel(x0, w, d) {
    text('La cupola', x0 + 14, 20, { size: 19, col: mute });
    const cx = x0 + w / 2, cy = 104, R = 62;
    sc.fillStyle = 'rgba(42,47,54,0.08)'; sc.fillRect(cx - 16, cy + R - 6, 32, 24);
    sc.fillStyle = '#e3e6ea'; sc.beginPath(); sc.arc(cx, cy, R, 0, Math.PI * 2); sc.fill();
    sc.strokeStyle = METAL; sc.lineWidth = 2; sc.stroke();
    const n = Math.min(24, Math.round(Math.abs(d.Q) / d.unit));
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2; sign(cx + (R - 10) * Math.cos(a), cy + (R - 10) * Math.sin(a), Math.sign(d.Q)); }
    if (d.corona > 0.02) { sc.strokeStyle = `rgba(123,92,196,${Math.min(0.8, d.corona)})`; sc.lineWidth = 5; sc.setLineDash([3, 6]); sc.beginPath(); sc.arc(cx, cy, R + 7, 0, Math.PI * 2); sc.stroke(); sc.setLineDash([]); }
    // il campo sulla superficie e la soglia dell'aria
    const gx = x0 + 14, gw = w - 28, gy = 196, f = Math.min(1, d.E / d.Ec);
    sc.fillStyle = 'rgba(42,47,54,0.1)'; sc.fillRect(gx, gy, gw, 10);
    sc.fillStyle = f > 0.98 ? VIOLET : ink; sc.fillRect(gx, gy, gw * f, 10);
    text(`campo ${num(d.E / 1e5, 1)} kV/cm`, x0 + 14, 224, { size: 19, col: mute });
    text(`${kV(d.V)} kV`, x0 + 14, 258, { size: 21, weight: 700 });
    text(`carica ${uC(d.Q)} µC`, x0 + 14, 290);
  }
  /** Dove va la carica: la corrente che entra e quelle che escono. */
  function flowPanel(x0, w, d) {
    text('Entra ed esce', x0 + 14, 20, { size: 19, col: mute });
    const rows = [['cinghia', d.belt, BELTC], ['aria', d.leak, '#6e8fae'], ['corona', d.corona, VIOLET], ['punta', d.point, '#b86bd0'], ['scintille', d.spark, '#e0a020']];
    const top = Math.max(0.2e-6, ...rows.map((r) => Math.abs(r[1]))), bx = x0 + 128, bw = w - 128 - 16;
    rows.forEach(([t, v, col], i) => {
      const y = 56 + i * 36;
      text(t, x0 + 14, y, { size: 19, col: i ? mute : ink });
      sc.fillStyle = 'rgba(42,47,54,0.08)'; sc.fillRect(bx, y - 8, bw, 16);
      sc.fillStyle = col; sc.fillRect(bx, y - 8, bw * Math.min(1, Math.abs(v) / top), 16);
    });
    text(`fuori ${uA(d.out)} µA`, x0 + 14, 246);
    text(d.state, x0 + 14, 272, { weight: 700 });
    text(d.note, x0 + 14, 298, { col: mute });
  }

  return {
    refresh,
    sync() {
      document.querySelectorAll('[data-only]').forEach((el) => { el.hidden = !el.dataset.only.split(' ').includes(state.acc); });
      document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind));
      refresh('gap');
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

    /** Lo schema: la cinghia, la cupola, il bilancio delle correnti. */
    drawSchema(d) {
      const W = sch.width, Hh = sch.height, w = W / 3;
      sc.fillStyle = BG; sc.fillRect(0, 0, W, Hh);
      sc.strokeStyle = 'rgba(18,21,26,0.1)'; sc.lineWidth = 1;
      for (const x of [w, 2 * w]) { sc.beginPath(); sc.moveTo(x + 0.5, 10); sc.lineTo(x + 0.5, Hh - 10); sc.stroke(); }
      beltPanel(0, w, d.belt); domePanel(w, w, d.dome); flowPanel(2 * w, w, d.flow);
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
