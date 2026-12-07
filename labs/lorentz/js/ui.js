// ui.js — pannello dei controlli, riquadro (lo schema del fascio, il grafico), fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v);
export const fmt = { num };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);
  const T = ctx.text;

  toggle('tube', 'Tubo acceso', 'il catodo scaldato, la tensione sull\'anodo');
  slider('U', { range: () => [100, 300, 1], read: () => state.U, write: (v) => { state.U = v; }, label: () => 'Tensione di accelerazione', text: T.U });
  slider('alpha', { range: () => [0, 90, 1], read: () => state.alpha, write: (v) => { state.alpha = v; }, label: () => 'Rotazione del tubo', text: T.alpha });
  toggle('on', 'Bobine accese', 'le due bobine in serie');
  slider('I', { range: () => [0, 3, 0.01], read: () => state.I, write: (v) => { state.I = v; }, label: () => 'Corrente nelle bobine', text: T.I });
  toggle('rev', 'Corrente invertita', 'i cavi scambiati all\'alimentatore: il campo cambia verso');
  toggle('electrons', 'Gli elettroni al rallentatore', 'alcuni elettroni lungo il fascio');
  toggle('vectors', 'Frecce di v, F e B', 'la velocità (giallo), la forza (rosso), il campo (blu)');
  toggle('screen', 'Telo nero', 'dietro le bobine, per vedere meglio il fascio');
  toggle('outline', 'Contorno', 'evidenzia ciò che si muove');
  toggle('labels', 'Etichette');
  slider('ambient', { range: () => [0, 1, 0.01], read: () => state.ambient, write: (v) => { state.ambient = v; }, label: () => 'Luce ambiente', text: () => (state.ambient < 0.03 ? 'buio' : `${Math.round(state.ambient * 100)} %`) });
  seg('quality', 'Qualità di calcolo', [['low', 'Fluida'], ['medium', 'Bilanciata'], ['high', 'Massima']]);

  const chips = (host, list, key) => {
    host.innerHTML = '';
    for (const [id, text, title] of list) {
      const b = document.createElement('button');
      b.className = 'btn'; b.innerHTML = text; if (title) b.title = title; b.dataset.id = id;
      b.addEventListener('click', () => on(key, id));
      host.appendChild(b);
    }
  };
  chips($('#presets'), ctx.presets, 'preset');
  chips($('#views'), ctx.views, 'view');
  for (const id of ['pause', 'note', 'clear', 'fullscreen']) $(`#${id}`).addEventListener('click', () => on(id));
  const setPanel = (show) => {
    $('#panel').classList.toggle('collapsed', !show);
    document.body.classList.toggle('panel-off', !show);
    on('layout');
  };
  $('#hide-panel').addEventListener('click', () => setPanel($('#panel').classList.contains('collapsed')));
  $('#panel-toggle').addEventListener('click', () => setPanel(true));
  $('#scrim').addEventListener('click', () => setPanel(false));
  {
    const host = $('#plot-kind');
    for (const [k, t] of [['DI', 'D e corrente'], ['r2U', 'r² e tensione'], ['em', 'e/m']]) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; b.addEventListener('click', () => { state.plotKind = k; on('plotKind'); }); host.appendChild(b); }
  }
  const plot = $('#plot'), pc = plot.getContext('2d');
  const sch = $('#schema'), sc = sch.getContext('2d');
  let clockTxt = '';
  const ink = '#2a2f36';
  const arrow = (x0, y0, x1, y1, col, w = 4) => {
    const L = Math.hypot(x1 - x0, y1 - y0); if (L < 3) return;
    const ux = (x1 - x0) / L, uy = (y1 - y0) / L, h = Math.min(16, L * 0.5);
    sc.strokeStyle = sc.fillStyle = col; sc.lineWidth = w; sc.beginPath(); sc.moveTo(x0, y0); sc.lineTo(x1 - ux * h * 0.8, y1 - uy * h * 0.8); sc.stroke();
    sc.beginPath(); sc.moveTo(x1, y1); sc.lineTo(x1 - ux * h - uy * h * 0.45, y1 - uy * h + ux * h * 0.45); sc.lineTo(x1 - ux * h + uy * h * 0.45, y1 - uy * h - ux * h * 0.45); sc.closePath(); sc.fill();
  };
  const text = (t, x, y, { size = 21, col = ink, align = 'left', weight = 600 } = {}) => { sc.font = `${weight} ${size}px ${MONO}`; sc.fillStyle = col; sc.textAlign = align; sc.textBaseline = 'middle'; sc.fillText(t, x, y); };
  const dotCross = (x, y, r, out, col) => {
    sc.strokeStyle = sc.fillStyle = col; sc.lineWidth = 1.6; sc.beginPath(); sc.arc(x, y, r, 0, Math.PI * 2); sc.stroke();
    if (out) { sc.beginPath(); sc.arc(x, y, r * 0.28, 0, Math.PI * 2); sc.fill(); } else { const k = r * 0.55; sc.beginPath(); sc.moveTo(x - k, y - k); sc.lineTo(x + k, y + k); sc.moveTo(x - k, y + k); sc.lineTo(x + k, y - k); sc.stroke(); }
  };

  return {
    refresh,
    sync() { document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind)); },
    togglePanel() { setPanel($('#panel').classList.contains('collapsed')); },
    setStatus(t, busy) { const s = $('#status'); if (s.textContent !== t) s.textContent = t; s.classList.toggle('busy', !!busy); },
    setFps(v) { $('#fps').textContent = v; },
    setClock(t) { if (t !== clockTxt) { clockTxt = t; $('#clock').innerHTML = t; } },
    setSide(a, b) { const x = $('#side1'), y = $('#side2'); if (x.innerHTML !== a) x.innerHTML = a; if (y.innerHTML !== b) y.innerHTML = b; },
    setPause(label) { const b = $('#pause'); if (b.textContent !== label) b.textContent = label; b.classList.toggle('on', label !== 'Pausa'); },
    setMetrics(cells) {
      const m = $('#metrics');
      if (m.children.length !== cells.length) m.innerHTML = cells.map(() => '<div class="cell"><div class="k"></div><div class="v"></div><div class="s"></div></div>').join('');
      cells.forEach((c, i) => { const el = m.children[i]; el.children[0].textContent = c.k; el.children[1].innerHTML = c.v; el.children[2].innerHTML = c.s || '&nbsp;'; el.title = c.title || ''; el.dataset.p = c.p || 1; });
    },
    boot() { $('#boot').classList.add('done'); setTimeout(() => $('#boot').remove(), 900); },
    layout() {
      const panel = $('#panel');
      const left = panel.classList.contains('collapsed') ? 0 : panel.getBoundingClientRect().right;
      const metrics = $('#metrics').getBoundingClientRect();
      return { left, metricsTop: metrics.height ? metrics.top : innerHeight };
    },

    /**
     * Il fascio visto lungo il campo (dal davanti): la sfera, il campo (⊙ verso di noi, ⊗ via da noi), il cannone, i
     * segni, il fascio, un elettrone con la velocità e la forza. d: { pts, gunY, R, marks, D, Bz, U, v, B0, em, alpha,
     * end, e: [x, y, vx, vy, fx, fy] | null, tube, pitch }
     */
    drawLorentz(d) {
      const W = sch.width, H = sch.height, cx = 190, cy = H / 2, k = 160 / d.R;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, H);
      const X = (x) => cx + x * k, Y = (y) => cy - y * k;
      sc.fillStyle = '#ffffff'; sc.strokeStyle = 'rgba(42,47,54,0.55)'; sc.lineWidth = 2; sc.beginPath(); sc.arc(cx, cy, d.R * k, 0, Math.PI * 2); sc.fill(); sc.stroke();
      // il campo
      if (Math.abs(d.Bz) > 1e-6) {
        sc.save(); sc.beginPath(); sc.arc(cx, cy, d.R * k - 4, 0, Math.PI * 2); sc.clip();
        for (let gx = -4; gx <= 4; gx++) for (let gy = -4; gy <= 4; gy++) dotCross(cx + gx * 40, cy + gy * 40, 7, d.Bz > 0, 'rgba(42,86,184,0.45)');
        sc.restore();
      }
      // il cannone (accorciato dalla rotazione del tubo) e i segni
      const ca = Math.cos(d.alpha);
      sc.fillStyle = '#9aa1ab'; sc.fillRect(X(-0.036 * ca), Y(d.gunY) - 7, (0.034 * ca) * k, 14);
      for (const m of d.marks) {
        const hit = d.D !== null && Math.abs(d.D - m) < 0.0016;
        sc.fillStyle = hit ? '#1f9e6e' : '#6b7380'; sc.beginPath(); sc.arc(X(0), Y(d.gunY + m), hit ? 5 : 3.5, 0, Math.PI * 2); sc.fill();
        text(String(Math.round(m * 100)), X(0) + 10, Y(d.gunY + m), { size: 19, col: hit ? '#1f9e6e' : '#6b7380', weight: 500 });
      }
      // il fascio
      if (d.tube && d.pts) {
        const p = d.pts; sc.strokeStyle = 'rgba(30,130,210,0.9)'; sc.lineWidth = 3; sc.lineJoin = 'round'; sc.beginPath();
        for (let i = 0; i < p.length; i += 3) { if (i) sc.lineTo(X(p[i]), Y(p[i + 1])); else sc.moveTo(X(p[i]), Y(p[i + 1])); }
        sc.stroke();
        if (d.end === 'glass') { sc.fillStyle = '#2fb35f'; sc.beginPath(); sc.arc(X(p[p.length - 3]), Y(p[p.length - 2]), 6, 0, Math.PI * 2); sc.fill(); }
        if (d.e) {
          const [ex, ey, vx, vy, fx, fy] = d.e;
          arrow(X(ex), Y(ey), X(ex) + vx * 60, Y(ey) - vy * 60, '#e2a400', 4);
          if (fx || fy) arrow(X(ex), Y(ey), X(ex) + fx * 48, Y(ey) - fy * 48, '#d2402a', 4);
          sc.fillStyle = '#1c5fa8'; sc.beginPath(); sc.arc(X(ex), Y(ey), 6, 0, Math.PI * 2); sc.fill();
          text('−', X(ex), Y(ey) - 1, { size: 15, col: '#ffffff', align: 'center', weight: 700 });
        }
      }
      // le formule
      const x0 = 400;
      text('visto lungo il campo', x0, 28, { size: 19, col: '#6b7380', weight: 500 });
      text('r = m v / (e B)', x0, 70, { size: 28, weight: 700 });
      text(`U = ${num(d.U, 0)} V`, x0, 112);
      text(`v = ${num(d.v / 1000, 0)} km/s`, x0, 142);
      text(`B = ${num(d.B0 * 1000, 3)} mT`, x0, 172, { col: '#2a56b8' });
      text(d.D !== null ? `D = ${num(d.D * 100, 1)} cm` : 'D = —', x0, 202, { col: '#1c5fa8' });
      if (d.alpha > 0.005) {
        text('v lungo B: il fascio avanza', x0, 246, { col: '#6b7380' });
        text(d.pitch ? `passo dell'elica ${num(d.pitch * 100, 1)} cm` : 'e non gira', x0, 276, { col: '#6b7380' });
      } else {
        text('e/m = 8U / (B² D²)', x0, 246, { col: '#6b7380' });
        text(isFinite(d.em) ? `= ${num(d.em / 1e11, 3)} · 10¹¹ C/kg` : '= —', x0, 276, { col: '#6b7380' });
      }
      text(Math.abs(d.Bz) < 1e-6 ? 'bobine spente: nessun campo' : d.Bz > 0 ? '⊙ il campo viene verso di noi' : '⊗ il campo si allontana da noi', 18, H - 16, { size: 19, col: '#6b7380', weight: 500 });
      if (d.e) text('F = q v × B, con q = −e', x0, 322, { size: 21, col: '#d2402a' });
      sc.textBaseline = 'alphabetic';
    },

    /** Grafico. series: [{x, y, color, width, dash}]; points: [{x, y, color, r, ring}] */
    drawPlot({ series = [], points = [], X0, X1, Y0, Y1, xLabel, yLabel, legend }) {
      const W = plot.width, Hh = plot.height, padL = 70, padB = 40, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 18px ${MONO}`; pc.fillStyle = '#6b7380';
      const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 145))), ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
      const dec = (s) => (s < 0.01 ? 3 : s < 0.1 ? 2 : s < 1 ? 1 : 0);
      pc.textAlign = 'center';
      const xlw = pc.measureText(xLabel).width + 34;
      for (let x = Math.ceil(X0 / xs) * xs; x <= X1 + 1e-9; x += xs) {
        const p = xOf(x); pc.strokeStyle = Math.abs(x) < xs / 2 ? 'rgba(18,21,26,0.3)' : 'rgba(18,21,26,0.08)'; pc.beginPath(); pc.moveTo(p, padT); pc.lineTo(p, Hh - padB); pc.stroke();
        if (p < W - padR - xlw) pc.fillText(num(Math.abs(x) < xs / 2 ? 0 : x, dec(xs)), p, Hh - 12);
      }
      pc.textAlign = 'right';
      for (let y = Math.ceil(Y0 / ys) * ys; y <= Y1 + 1e-9; y += ys) {
        const p = yOf(y); pc.strokeStyle = Math.abs(y) < ys / 2 ? 'rgba(18,21,26,0.3)' : 'rgba(18,21,26,0.08)'; pc.beginPath(); pc.moveTo(padL, p); pc.lineTo(W - padR, p); pc.stroke();
        pc.fillText(num(Math.abs(y) < ys / 2 ? 0 : y, dec(ys)), padL - 8, p + 6);
      }
      pc.textAlign = 'left'; pc.fillStyle = '#9aa1ab'; pc.fillText(yLabel, padL + 6, padT + 14);
      pc.textAlign = 'right'; pc.fillText(xLabel, W - padR, Hh - 12);
      if (legend) { let lx = W - padR - 8; pc.font = `500 17px ${MONO}`; for (const [t, col] of legend.slice().reverse()) { const tw = pc.measureText(t).width; pc.fillStyle = col; pc.fillText(t, lx, padT + 14); lx -= tw + 22; } }
      pc.save(); pc.beginPath(); pc.rect(padL, padT - 4, W - padL - padR, Hh - padT - padB + 4); pc.clip();
      for (const s of series) {
        if (s.x.length < 2) continue;
        pc.strokeStyle = s.color; pc.lineWidth = s.width || 3; pc.setLineDash(s.dash || []); pc.lineJoin = 'round';
        pc.beginPath(); let pen = false;
        for (let i = 0; i < s.x.length; i++) { if (!isFinite(s.y[i])) { pen = false; continue; } const x = xOf(s.x[i]), y = yOf(s.y[i]); if (pen) pc.lineTo(x, y); else pc.moveTo(x, y); pen = true; }
        pc.stroke(); pc.setLineDash([]);
      }
      for (const p of points) { pc.beginPath(); pc.arc(xOf(p.x), yOf(p.y), p.r || 6, 0, Math.PI * 2); pc.fillStyle = p.color; pc.fill(); if (p.ring) { pc.strokeStyle = p.ring; pc.lineWidth = 2.5; pc.stroke(); } }
      pc.restore();
      pc.strokeStyle = 'rgba(18,21,26,0.35)'; pc.beginPath(); pc.moveTo(padL - 0.5, padT); pc.lineTo(padL - 0.5, Hh - padB); pc.stroke();
    },
  };
}
