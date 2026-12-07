// ui.js — pannello dei controlli, riquadro (lo schema delle cariche, il grafico), fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v).replace('-', '−');
/** Una carica in nC, sempre con il segno. */
const nC = (q, d = 1) => { const v = q * 1e9, r = Math.abs(v) < 0.5 * 10 ** -d ? 0 : v; return `${r > 0 ? '+' : ''}${num(r, d)}`; };
export const fmt = { num, nC };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
const ink = '#2a2f36', mute = '#5d6570', POS = '#d8342a', NEG = '#2c67dc', BG = '#f7f7f5';
const TITLES = { rub: 'Lo strofinio', contact: 'Il contatto', induct: 'L\'induzione', polar: 'La polarizzazione' };

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);

  seg('exp', '', [['rub', 'Strofinio', 'la bacchetta e il panno si caricano con segni opposti'], ['contact', 'Contatto', 'la bacchetta cede una parte della sua carica'], ['induct', 'Induzione', 'le cariche dell\'elettroscopio si separano, poi la terra se ne porta via una parte'], ['polar', 'Polarizzazione', 'gli isolanti scarichi sono attratti']], 2);
  seg('rod', 'Bacchetta', [['glass', 'Vetro', 'una bacchetta di vetro'], ['pvc', 'Plastica', 'una bacchetta di PVC, come l\'ebanite']]);
  seg('cloth', 'Panno', [['silk', 'Seta'], ['wool', 'Lana']]);
  slider('strokes', { range: () => [1, 12, 1], read: () => state.strokes, write: (v) => { state.strokes = v; }, label: () => 'Passate a ogni strofinio', text: () => `${state.strokes}` });
  seg('target', 'Avvicina a', [['leaf', 'Foglie', 'l\'elettroscopio a foglie d\'oro'], ['kolbe', 'Kolbe', 'l\'elettroscopio di Kolbe'], ['ball', 'Pendolino', 'la pallina appesa al filo di seta'], ['paper', 'Carta', 'i pezzetti di carta']], 2);
  slider('dist', { range: () => [0, 30, 0.5], read: () => state.dist, write: (v) => { state.dist = v; }, label: () => (state.target === 'paper' ? 'Altezza sulla carta' : 'Distanza'), text: () => (state.dist === 0 ? 'a contatto' : `${num(state.dist, state.dist % 1 ? 1 : 0)} cm`) });
  toggle('ground', 'Collega a terra', 'la pinza del filo di terra sull\'asta dell\'elettroscopio');
  toggle('charges', 'Mostra le cariche', 'un segno per ogni porzione di carica in eccesso');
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
  chips($('#views'), ctx.views, 'view');
  for (const id of ['go', 'pause', 'touch', 'earth', 'reset', 'fullscreen', 'clearScopes', 'clearRods', 'hold']) $(`#${id}`).addEventListener('click', () => on(id));
  const setPanel = (show) => { $('#panel').classList.toggle('collapsed', !show); document.body.classList.toggle('panel-off', !show); on('layout'); };
  $('#hide-panel').addEventListener('click', () => setPanel($('#panel').classList.contains('collapsed')));
  $('#panel-toggle').addEventListener('click', () => setPanel(true));
  $('#scrim').addEventListener('click', () => setPanel(false));

  const plot = $('#plot'), pc = plot.getContext('2d');
  const sch = $('#schema'), sc = sch.getContext('2d');
  let clockTxt = '', kinds = '';
  const text = (t, x, y, { size = 21, col = ink, align = 'left', weight = 600 } = {}) => { sc.font = `${weight} ${size}px ${MONO}`; sc.fillStyle = col; sc.textAlign = align; sc.textBaseline = 'middle'; sc.fillText(t, x, y); };
  const sign = (x, y, s, r = 8) => {
    sc.fillStyle = '#ffffff'; sc.beginPath(); sc.arc(x, y, r + 1.5, 0, Math.PI * 2); sc.fill();
    sc.fillStyle = s > 0 ? POS : NEG; sc.beginPath(); sc.arc(x, y, r, 0, Math.PI * 2); sc.fill();
    sc.fillStyle = '#fff'; const a = r * 0.58, b = Math.max(1.6, r * 0.24);
    sc.fillRect(x - a, y - b / 2, 2 * a, b); if (s > 0) sc.fillRect(x - b / 2, y - a, b, 2 * a);
  };
  /** n segni dentro un cerchio (cx, cy, R), sparsi senza sovrapporsi. */
  const signsInDisc = (cx, cy, R, n, s, r = 7) => {
    for (let i = 0; i < n; i++) { const a = i * 2.39996 + 0.4, d = R * Math.sqrt((i + 0.5) / Math.max(n, 1)); sign(cx + d * Math.cos(a), cy + d * Math.sin(a), s, r); }
  };
  const count = (q, unit, max) => Math.min(max, Math.round(Math.abs(q) / unit));

  /** Un elettroscopio in sezione, con le cariche in eccesso sulla sfera e sulle foglie (o sull'ago). */
  function scopePanel(x0, w, s, kind) {
    const cx = x0 + w / 2, ky = 64, R = 22, hy = 150;
    text(kind === 'leaf' ? 'A foglie' : 'Kolbe', cx, 20, { size: 19, col: mute, align: 'center', weight: 500 });
    // la custodia: il vaso (contorno leggero) o il tamburo di metallo
    sc.strokeStyle = 'rgba(42,47,54,0.28)'; sc.lineWidth = 2;
    if (kind === 'leaf') { sc.beginPath(); sc.moveTo(cx - 60, 222); sc.lineTo(cx - 60, 122); sc.quadraticCurveTo(cx - 60, 104, cx - 22, 102); sc.lineTo(cx + 22, 102); sc.quadraticCurveTo(cx + 60, 104, cx + 60, 122); sc.lineTo(cx + 60, 222); sc.stroke(); }
    else { sc.beginPath(); sc.arc(cx, hy, 66, 0, Math.PI * 2); sc.stroke(); }
    if (s.ground) { // il filo di terra
      sc.strokeStyle = '#3f8f3a'; sc.lineWidth = 3; sc.beginPath(); sc.moveTo(cx + 3, ky + 36); sc.lineTo(cx + w / 2 - 16, ky + 36); sc.lineTo(cx + w / 2 - 16, ky + 56); sc.stroke();
      sc.beginPath(); for (const [d, y] of [[12, 56], [8, 62], [4, 68]]) { sc.moveTo(cx + w / 2 - 16 - d, ky + y); sc.lineTo(cx + w / 2 - 16 + d, ky + y); } sc.stroke();
    }
    sc.strokeStyle = '#b8913f'; sc.lineWidth = 5; sc.beginPath(); sc.moveTo(cx, ky + R); sc.lineTo(cx, hy + 2); sc.stroke();
    sc.fillStyle = '#d4ad5c'; sc.beginPath(); sc.arc(cx, ky, R, 0, Math.PI * 2); sc.fill();
    const th = s.th, L = 66;
    const ends = [];
    if (kind === 'leaf') {
      sc.strokeStyle = '#e2b443'; sc.lineWidth = 7; sc.lineCap = 'round';
      for (const k of [-1, 1]) { const ex = cx + k * L * Math.sin(th), ey = hy + L * Math.cos(th); sc.beginPath(); sc.moveTo(cx, hy); sc.lineTo(ex, ey); sc.stroke(); ends.push([cx + k * L * 0.6 * Math.sin(th), hy + L * 0.6 * Math.cos(th), k]); }
      sc.lineCap = 'butt';
    } else {
      sc.strokeStyle = '#9aa1ab'; sc.lineWidth = 5; sc.lineCap = 'round';
      const dx = 56 * Math.sin(th), dy = 56 * Math.cos(th);
      sc.beginPath(); sc.moveTo(cx - dx, hy - dy); sc.lineTo(cx + dx, hy + dy); sc.stroke(); sc.lineCap = 'butt';
      ends.push([cx + dx * 0.7, hy + dy * 0.7, 1], [cx - dx * 0.7, hy - dy * 0.7, -1]);
      sc.fillStyle = '#5d6570'; sc.beginPath(); sc.arc(cx, hy, 4, 0, Math.PI * 2); sc.fill();
    }
    signsInDisc(cx, ky, R - 7, count(s.qk, 0.6e-9, 9), Math.sign(s.qk), 6);
    const nl = count(s.ql, kind === 'leaf' ? 0.4e-9 : 1e-9, 8);
    for (let i = 0; i < nl; i++) { const [ex, ey] = ends[i % 2], j = Math.floor(i / 2); sign(ex + (i % 2 ? -1 : 1) * 0 + (j - 1.5) * 4 * Math.sin(th), ey + (j - 1.5) * 13, Math.sign(s.ql), 6); }
    text(`sfera  ${nC(s.qk)}`, x0 + 14, 246, { size: 21, weight: 500 });
    text(`sotto  ${nC(s.ql)}`, x0 + 14, 272, { size: 21, weight: 500 });
    text(`totale ${nC(s.Q)} nC`, x0 + 14, 298, { size: 21, weight: 700, col: Math.abs(s.Q) < 5e-11 ? mute : s.Q > 0 ? POS : NEG });
  }
  /** La bacchetta (orizzontale, con la metà strofinata) e il panno. */
  function rodPanel(x0, w, d) {
    text('Bacchetta', x0 + 14, 20, { size: 19, col: mute, weight: 500 });
    const y = 82, xa = x0 + 16, xb = x0 + w - 16, seg = (xb - xa) / 2 / d.q.length;
    sc.fillStyle = d.rod === 'glass' ? 'rgba(160,210,190,0.55)' : '#3a3d43'; sc.strokeStyle = d.rod === 'glass' ? 'rgba(80,130,110,0.7)' : '#222';
    sc.lineWidth = 1.5; sc.beginPath(); sc.roundRect(xa, y - 11, xb - xa, 22, 11); sc.fill(); sc.stroke();
    d.q.forEach((q, j) => { const n = count(q, 1.8e-9, 3); for (let k = 0; k < n; k++) sign(xa + seg * (j + (k + 0.5) / n), y + (k % 2 ? 5 : -5), Math.sign(q), 6.5); });
    // il panno, una macchia stropicciata
    const cx = x0 + w / 2, cy = 168;
    sc.fillStyle = d.cloth === 'silk' ? '#efe7d8' : '#8f2c25'; sc.beginPath();
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2, r = 42 + 6 * Math.sin(a * 5 + 1) + 3 * Math.sin(a * 9); if (i) sc.lineTo(cx + r * 1.5 * Math.cos(a), cy + r * 0.62 * Math.sin(a)); else sc.moveTo(cx + r * 1.5 * Math.cos(a), cy + r * 0.62 * Math.sin(a)); }
    sc.closePath(); sc.fill();
    text(d.cloth === 'silk' ? 'seta' : 'lana', cx, cy - 36, { size: 19, col: mute, align: 'center', weight: 500 });
    const n = count(d.Qc, 5e-9, 10);
    for (let i = 0; i < n; i++) sign(cx - 50 + (i % 5) * 25, cy - 8 + Math.floor(i / 5) * 18, Math.sign(d.Qc), 6.5);
    text(`bacchetta ${nC(d.Qr)}`, x0 + 14, 246, { size: 21, weight: 500 });
    text(`panno     ${nC(d.Qc)}`, x0 + 14, 272, { size: 21, weight: 500 });
    text(`${d.strokes} ${d.strokes === 1 ? 'passata' : 'passate'}`, x0 + 14, 298, { size: 21, col: mute, weight: 500 });
  }
  /** La pallina conduttrice: le cariche libere si separano, quelle vicine alla bacchetta di segno opposto. */
  function ballPanel(x0, w, d) {
    text('Pendolino (conduttore)', x0 + w / 2, 20, { size: 19, col: mute, align: 'center', weight: 500 });
    const cx = x0 + w / 2, cy = 128, R = 70, ux = Math.cos(d.ang), uy = -Math.sin(d.ang);
    sc.fillStyle = '#dcdee2'; sc.beginPath(); sc.arc(cx, cy, R, 0, Math.PI * 2); sc.fill();
    sc.strokeStyle = '#9aa1ab'; sc.lineWidth = 2; sc.stroke();
    // la carica indotta: + dalla parte verso cui punta il campo, − dall'altra
    const n = count(d.qi, 0.05e-9, 7);
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * 0.28;
      for (const k of [1, -1]) { const c = Math.cos(a), s = Math.sin(a), vx = ux * c - uy * s, vy = ux * s + uy * c; sign(cx + k * vx * (R - 13), cy + k * vy * (R - 13), k, 7); }
    }
    signsInDisc(cx, cy, R * 0.45, count(d.q, 0.2e-9, 8), Math.sign(d.q), 7);
    text(`carica ${nC(d.q, 2)} nC`, x0 + 14, 246, { size: 21, weight: 500 });
    text(`campo  ${num(d.E / 1000, 0)} kV/m`, x0 + 14, 272, { size: 21, weight: 500 });
    text(`spostata di ${num(d.dx * 100, 1)} cm`, x0 + 14, 298, { size: 21, col: mute, weight: 500 });
  }
  /** La carta da vicino: le molecole non hanno cariche libere, si deformano e si orientano come piccoli dipoli. */
  function paperPanel(x0, w, d, t) {
    text('Carta (isolante)', x0 + w / 2, 20, { size: 19, col: mute, align: 'center', weight: 500 });
    const k = Math.tanh(d.E / 1.5e5), ux = Math.cos(d.ang), uy = -Math.sin(d.ang), cols = 5, rows = 5, gx = (w - 40) / cols, gy = 200 / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const n = i * rows + j, a0 = n * 2.4 + 0.3 * Math.sin(t * 2 + n), cx = x0 + 20 + gx * (i + 0.5), cy = 42 + gy * (j + 0.5);
      // l'orientazione: a caso senza campo, lungo il campo quando è forte (il + verso dove punta il campo)
      let vx = Math.cos(a0) * (1 - k) + ux * k * 2, vy = Math.sin(a0) * (1 - k) + uy * k * 2;
      const l = Math.hypot(vx, vy) || 1; vx /= l; vy /= l;
      const half = 9 + 5 * k;
      sc.save(); sc.translate(cx, cy); sc.rotate(Math.atan2(vy, vx));
      sc.fillStyle = 'rgba(42,47,54,0.1)'; sc.beginPath(); sc.ellipse(0, 0, half + 6, 8, 0, 0, Math.PI * 2); sc.fill();
      sc.restore();
      sign(cx + vx * half, cy + vy * half, 1, 5.5); sign(cx - vx * half, cy - vy * half, -1, 5.5);
    }
    text(`campo ${num(d.E / 1000, 0)} kV/m`, x0 + 14, 272, { size: 21, weight: 500 });
    text(`${d.stuck} pezzetti attaccati`, x0 + 14, 298, { size: 21, col: mute, weight: 500 });
  }

  return {
    refresh,
    sync() {
      const e = state.exp;
      document.querySelectorAll('[data-only]').forEach((el) => { el.hidden = !el.dataset.only.split(' ').includes(e); });
      $('#live-title').textContent = TITLES[e];
      const list = ctx.kinds(), key = list.map((x) => x.join()).join('|');
      if (key !== kinds) {
        kinds = key; const host = $('#plot-kind'); host.innerHTML = '';
        for (const [k, t, title] of list) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; b.title = title; b.addEventListener('click', () => { state.plotKind = k; on('plotKind'); }); host.appendChild(b); }
      }
      if (!list.some((x) => x[0] === state.plotKind)) state.plotKind = list[0][0];
      document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind));
      const scope = state.target === 'leaf' || state.target === 'kolbe';
      $('[data-ctl="ground"]').classList.toggle('disabled', !scope);
    },
    togglePanel() { setPanel($('#panel').classList.contains('collapsed')); },
    setButtons({ go, lit, canGo, pause, canPause, touch, canTouch, earth, canEarth }) {
      const b = $('#go'), s = b.querySelector('span'), p = $('#pause'), t = $('#touch'), e = $('#earth');
      if (s.textContent !== go) s.textContent = go;
      b.classList.toggle('lit', lit); b.disabled = !canGo;
      if (p.textContent !== pause) p.textContent = pause;
      p.classList.toggle('on', pause !== 'Pausa'); p.disabled = !canPause;
      if (t.textContent !== touch) t.textContent = touch;
      t.disabled = !canTouch;
      e.classList.toggle('on', earth); e.disabled = !canEarth;
    },
    setHold(held) { const b = $('#hold'), t = held ? 'Posa la bacchetta' : 'Riprendi la bacchetta'; if (b.textContent !== t) b.textContent = t; },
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

    /** Lo schema delle cariche: tre riquadri affiancati. */
    drawSchema(d) {
      const W = sch.width, Hh = sch.height, w = W / 3;
      sc.fillStyle = BG; sc.fillRect(0, 0, W, Hh);
      sc.strokeStyle = 'rgba(18,21,26,0.1)'; sc.lineWidth = 1;
      for (const x of [w, 2 * w]) { sc.beginPath(); sc.moveTo(x + 0.5, 10); sc.lineTo(x + 0.5, Hh - 10); sc.stroke(); }
      rodPanel(0, w, d.rod);
      if (d.exp === 'polar') { ballPanel(w, w, d.ball); paperPanel(2 * w, w, d.paper, d.t); }
      else { scopePanel(w, w, d.leaf, 'leaf'); scopePanel(2 * w, w, d.kolbe, 'kolbe'); }
      sc.textBaseline = 'alphabetic';
    },

    /** Grafico. series: [{x, y, color, width, dash}]; points: [{x, y, color, r, ring}] */
    drawPlot({ series = [], points = [], vlines = [], X0, X1, Y0, Y1, xLabel, yLabel, legend }) {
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
      for (const v of vlines) { pc.strokeStyle = v.color; pc.lineWidth = 2; pc.setLineDash([4, 5]); pc.beginPath(); pc.moveTo(xOf(v.x), padT); pc.lineTo(xOf(v.x), Hh - padB); pc.stroke(); pc.setLineDash([]); }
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
