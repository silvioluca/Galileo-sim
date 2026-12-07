// ui.js — pannello dei controlli, riquadro (lo schema delle cariche, il grafico), fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v).replace('-', '−');
/** Una carica in nC, sempre con il segno. */
const nC = (q, d = 1) => { const v = q * 1e9, r = Math.abs(v) < 0.5 * 10 ** -d ? 0 : v; return `${r > 0 ? '+' : ''}${num(r, d)}`; };
const kV = (v, d = 1) => num(Math.abs(v) < 0.5 * 10 ** -d * 1000 ? 0 : v / 1000, d);
export const fmt = { num, nC, kV };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
const ink = '#2a2f36', mute = '#5d6570', POS = '#d8342a', NEG = '#2c67dc', BG = '#f7f7f5', METAL = '#9aa1ab';
const TITLES = { cage: 'La gabbia di Faraday', pail: 'Il pozzo di Faraday' };

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);

  seg('exp', '', [['cage', 'Gabbia', 'un elettroscopio dentro una gabbia di rete metallica'], ['pail', 'Pozzo', 'una sferetta carica calata in un barattolo di metallo collegato a un elettrometro']]);
  toggle('motor', 'Motore acceso', 'la cinghia porta carica positiva sulla cupola');
  slider('vmax', { range: () => [10, 60, 5], read: () => state.vmax, write: (v) => { state.vmax = v; }, label: () => 'Tensione massima', text: () => `${state.vmax} kV` });
  toggle('cageOn', 'Gabbia sull\'elettroscopio', 'la gabbia si solleva e si posa sul piatto di metallo, intorno all\'elettroscopio');
  seg('link', 'La gabbia è', [['none', 'Isolata', 'su un blocco di plexiglas, senza fili'], ['ground', 'A terra', 'un filo dal piatto alla presa di terra'], ['dome', 'Alla cupola', 'un filo dalla cupola al piatto: la gabbia si carica con il generatore']]);
  slider('dist', { range: () => (state.exp === 'cage' ? [40, 80, 5] : [45, 80, 5]), read: () => state.dist, write: (v) => { state.dist = v; }, label: () => 'Distanza dal generatore', text: () => `${state.dist} cm` });
  slider('depth', { range: () => [-14, 20, 1], read: () => state.depth, write: (v) => { state.depth = v; }, label: () => 'Altezza della sferetta', text: () => (state.depth > 0 ? `${state.depth} cm sopra l'orlo` : state.depth === 0 ? 'all\'orlo' : `${-state.depth} cm dentro`) });
  toggle('cut', 'Spaccato', 'toglie la metà davanti del pozzo, per vedere dentro');
  toggle('charges', 'Mostra le cariche', 'un segno per ogni porzione di carica in eccesso');
  toggle('field', 'Mostra il campo', 'frecce nel piano verticale che passa per gli apparati: più scure dove il campo è più forte');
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
  for (const id of ['go', 'pause', 'act', 'reset', 'fullscreen', 'discharge', 'clearAll', 'pDome', 'pBottom', 'pOut', 'pGround', 'zero']) $(`#${id}`).addEventListener('click', () => on(id));
  const setPanel = (show) => { $('#panel').classList.toggle('collapsed', !show); document.body.classList.toggle('panel-off', !show); on('layout'); };
  $('#hide-panel').addEventListener('click', () => setPanel($('#panel').classList.contains('collapsed')));
  $('#panel-toggle').addEventListener('click', () => setPanel(true));
  $('#scrim').addEventListener('click', () => setPanel(false));

  const plot = $('#plot'), pc = plot.getContext('2d');
  const sch = $('#schema'), sc = sch.getContext('2d');
  let clockTxt = '', kinds = '', viewsKey = '';
  const text = (t, x, y, { size = 21, col = ink, align = 'left', weight = 600 } = {}) => { sc.font = `${weight} ${size}px ${MONO}`; sc.fillStyle = col; sc.textAlign = align; sc.textBaseline = 'middle'; sc.fillText(t, x, y); };
  const sign = (x, y, s, r = 7) => {
    sc.fillStyle = '#ffffff'; sc.beginPath(); sc.arc(x, y, r + 1.5, 0, Math.PI * 2); sc.fill();
    sc.fillStyle = s > 0 ? POS : NEG; sc.beginPath(); sc.arc(x, y, r, 0, Math.PI * 2); sc.fill();
    sc.fillStyle = '#fff'; const a = r * 0.58, b = Math.max(1.6, r * 0.24);
    sc.fillRect(x - a, y - b / 2, 2 * a, b); if (s > 0) sc.fillRect(x - b / 2, y - a, b, 2 * a);
  };
  const count = (q, unit, max) => Math.min(max, Math.round(Math.abs(q) / unit));
  const signsInDisc = (cx, cy, R, n, s, r = 7) => { for (let i = 0; i < n; i++) { const a = i * 2.39996 + 0.4, d = R * Math.sqrt((i + 0.5) / Math.max(n, 1)); sign(cx + d * Math.cos(a), cy + d * Math.sin(a), s, r); } };
  /** n segni distribuiti lungo una spezzata, spostati di off pixel a sinistra del verso di percorrenza. */
  const signsAlong = (pts, n, s, off, r = 6.5) => {
    if (!n) return;
    const L = []; let tot = 0;
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(l); tot += l; }
    for (let k = 0; k < n; k++) {
      let d = ((k + 0.5) / n) * tot, i = 0;
      while (i < L.length - 1 && d > L[i]) { d -= L[i]; i++; }
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], f = d / L[i], ux = (bx - ax) / L[i], uy = (by - ay) / L[i];
      sign(ax + (bx - ax) * f + uy * off, ay + (by - ay) * f - ux * off, s, r);
    }
  };
  const poly = (pts, col, w = 3, dash) => { sc.strokeStyle = col; sc.lineWidth = w; sc.setLineDash(dash || []); sc.beginPath(); pts.forEach(([x, y], i) => (i ? sc.lineTo(x, y) : sc.moveTo(x, y))); sc.stroke(); sc.setLineDash([]); };

  /** La cupola, con le cariche sulla superficie. */
  function genPanel(x0, w, d) {
    text('Generatore', x0 + 14, 20, { size: 19, col: mute, weight: 500 });
    const cx = x0 + w / 2, cy = 104, R = 58;
    sc.fillStyle = 'rgba(42,47,54,0.08)'; sc.fillRect(cx - 14, cy + R - 6, 28, 70);
    sc.fillStyle = '#e3e6ea'; sc.beginPath(); sc.arc(cx, cy, R, 0, Math.PI * 2); sc.fill();
    sc.strokeStyle = METAL; sc.lineWidth = 2; sc.stroke();
    const n = count(d.Q, d.unit, 22);
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI * 2; sign(cx + (R - 10) * Math.cos(a), cy + (R - 10) * Math.sin(a), Math.sign(d.Q)); }
    if (d.motor) { sc.fillStyle = '#d8342a'; sc.beginPath(); sc.arc(cx + 30, cy + R + 52, 6, 0, Math.PI * 2); sc.fill(); }
    text(`cupola ${kV(d.V)} kV`, x0 + 14, 246, { size: 21, weight: 500 });
    text(`carica ${nC(d.Q, 0)} nC`, x0 + 14, 272, { size: 21, weight: 500 });
    text(d.motor ? 'motore acceso' : 'motore spento', x0 + 14, 298, { size: 21, col: mute, weight: 500 });
  }
  /** La gabbia in sezione: le cariche fuori e dentro, l'elettroscopio al centro. */
  function cagePanel(x0, w, d) {
    text('Gabbia, in sezione', x0 + 14, 20, { size: 19, col: mute, weight: 500 });
    const a = x0 + 42, b = x0 + w - 42, top = 52, bot = 214;
    poly([[a - 10, bot + 4], [b + 10, bot + 4]], METAL, 5);
    // l'elettroscopio
    const cx = (a + b) / 2, ky = 120, hy = 168, th = d.th, L = 36;
    poly([[cx, ky + 10], [cx, hy]], '#b8913f', 4);
    sc.fillStyle = '#d4ad5c'; sc.beginPath(); sc.arc(cx, ky, 11, 0, Math.PI * 2); sc.fill();
    sc.strokeStyle = '#e2b443'; sc.lineWidth = 5; sc.lineCap = 'round';
    for (const k of [-1, 1]) { sc.beginPath(); sc.moveTo(cx, hy); sc.lineTo(cx + k * L * Math.sin(th), hy + L * Math.cos(th)); sc.stroke(); }
    sc.lineCap = 'butt';
    if (d.down) {
      const pts = [[a, bot], [a, top], [b, top], [b, bot]];
      poly(pts, METAL, 3, [6, 4]);
      signsAlong(pts, count(d.out, d.unit, 26), Math.sign(d.out), 11);
      signsAlong(pts, count(d.in, d.unit, 26), Math.sign(d.in), -11);
    } else text('posata accanto', cx, top, { size: 19, col: mute, align: 'center', weight: 500 });
    text(d.down ? `fuori  ${nC(d.out, 0)} nC` : `gabbia ${nC(d.out + d.in, 0)} nC`, x0 + 14, 246, { size: 21, weight: 500 });
    text(d.down ? `dentro ${nC(d.in, 1)} nC` : 'dentro —', x0 + 14, 272, { size: 21, weight: 500 });
    text(`campo ${num(d.E, 0)} V/m`, x0 + 14, 298, { size: 21, col: mute, weight: 500 });
  }
  /** L'elettroscopio: sfera, asta e foglie, con le cariche indotte. */
  function scopePanel(x0, w, d) {
    text('Elettroscopio', x0 + 14, 20, { size: 19, col: mute, weight: 500 });
    const cx = x0 + w / 2, ky = 66, R = 22, hy = 150, th = d.th, L = 66;
    sc.strokeStyle = 'rgba(42,47,54,0.28)'; sc.lineWidth = 2;
    sc.beginPath(); sc.moveTo(cx - 60, 222); sc.lineTo(cx - 60, 122); sc.quadraticCurveTo(cx - 60, 104, cx - 22, 102); sc.lineTo(cx + 22, 102); sc.quadraticCurveTo(cx + 60, 104, cx + 60, 122); sc.lineTo(cx + 60, 222); sc.stroke();
    poly([[cx - 80, 224], [cx + 80, 224]], METAL, 5);
    poly([[cx, ky + R], [cx, hy + 2]], '#b8913f', 5);
    sc.fillStyle = '#d4ad5c'; sc.beginPath(); sc.arc(cx, ky, R, 0, Math.PI * 2); sc.fill();
    sc.strokeStyle = '#e2b443'; sc.lineWidth = 7; sc.lineCap = 'round';
    const ends = [];
    for (const k of [-1, 1]) { const ex = cx + k * L * Math.sin(th), ey = hy + L * Math.cos(th); sc.beginPath(); sc.moveTo(cx, hy); sc.lineTo(ex, ey); sc.stroke(); ends.push([cx + k * L * 0.6 * Math.sin(th), hy + L * 0.6 * Math.cos(th)]); }
    sc.lineCap = 'butt';
    signsInDisc(cx, ky, R - 7, count(d.qk, 0.12e-9, 9), Math.sign(d.qk), 6);
    const nl = count(d.ql, 0.12e-9, 8);
    for (let i = 0; i < nl; i++) { const [ex, ey] = ends[i % 2], j = Math.floor(i / 2); sign(ex + (j - 1.5) * 4 * Math.sin(th), ey + (j - 1.5) * 13, Math.sign(d.ql), 6); }
    text(`sfera  ${nC(d.qk, 2)} nC`, x0 + 14, 246, { size: 21, weight: 500 });
    text(`foglie ${nC(d.ql, 2)} nC`, x0 + 14, 272, { size: 21, weight: 500 });
    text(`aperte di ${num(th * 180 / Math.PI, 0)}°`, x0 + 14, 298, { size: 21, col: mute, weight: 500 });
  }
  /** La sferetta di prova. */
  function probePanel(x0, w, d) {
    text('Sferetta di prova', x0 + 14, 20, { size: 19, col: mute, weight: 500 });
    const cx = x0 + w / 2, cy = 118, R = 62;
    sc.fillStyle = 'rgba(42,47,54,0.08)'; sc.save(); sc.translate(cx, cy); sc.rotate(0.16); sc.fillRect(-7, -R - 70, 14, 72); sc.restore();
    sc.fillStyle = '#e3e6ea'; sc.beginPath(); sc.arc(cx, cy, R, 0, Math.PI * 2); sc.fill(); sc.strokeStyle = METAL; sc.lineWidth = 2; sc.stroke();
    signsInDisc(cx, cy, R - 12, count(d.q, d.unit, 24), Math.sign(d.q), 7);
    text(`carica ${nC(d.q, 1)} nC`, x0 + 14, 246, { size: 21, weight: 500 });
    text(d.where, x0 + 14, 272, { size: 21, weight: 500 });
    text(d.touch || 'non tocca niente', x0 + 14, 298, { size: 21, col: mute, weight: 500 });
  }
  /** Il pozzo in sezione: le cariche sulla faccia interna e su quella esterna. */
  function pailPanel(x0, w, d) {
    text('Pozzo, in sezione', x0 + 14, 20, { size: 19, col: mute, weight: 500 });
    const a = x0 + 52, b = x0 + w - 52, top = 70, bot = 214, H = bot - top;
    const pts = [[a, top], [a, bot], [b, bot], [b, top]];
    poly(pts, METAL, 5);
    signsAlong(pts, count(d.in, d.unit, 22), Math.sign(d.in), 11);
    signsAlong(pts, count(d.out, d.unit, 22), Math.sign(d.out), -11);
    // la sferetta, all'altezza giusta (14 cm di pozzo in 144 px)
    const py = top - (d.depth / 0.16) * H;
    if (py > 30 && py < bot) {
      const cx = (a + b) / 2, r = 13;
      sc.fillStyle = '#e3e6ea'; sc.beginPath(); sc.arc(cx, py, r, 0, Math.PI * 2); sc.fill(); sc.strokeStyle = METAL; sc.lineWidth = 2; sc.stroke();
      if (Math.abs(d.qp) > d.unit * 0.5) sign(cx, py, Math.sign(d.qp), 7);
    }
    text(`dentro ${nC(d.in, 1)} nC`, x0 + 14, 246, { size: 21, weight: 500 });
    text(`fuori  ${nC(d.out, 1)} nC`, x0 + 14, 272, { size: 21, weight: 500 });
    text(`totale ${nC(d.in + d.out, 1)} nC`, x0 + 14, 298, { size: 21, weight: 700, col: Math.abs(d.in + d.out) < 5e-11 ? mute : d.in + d.out > 0 ? POS : NEG });
  }
  /** L'elettrometro: il quadrante, l'ago, la lettura. */
  function meterPanel(x0, w, d) {
    text('Elettrometro', x0 + 14, 20, { size: 19, col: mute, weight: 500 });
    const cx = x0 + 46, cy = 212, R = 118, A = (80 * Math.PI) / 180;
    sc.strokeStyle = 'rgba(42,47,54,0.5)'; sc.lineWidth = 2; sc.beginPath(); sc.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + A); sc.stroke();
    for (let v = 0; v <= d.full; v += 500) {
      const a = (v / d.full) * A, big = v % 1000 === 0, r0 = big ? R - 14 : R - 8;
      poly([[cx + r0 * Math.sin(a), cy - r0 * Math.cos(a)], [cx + R * Math.sin(a), cy - R * Math.cos(a)]], 'rgba(42,47,54,0.6)', big ? 2.5 : 1.5);
      if (v % 3000 === 0) text(String(v), cx + (R + 24) * Math.sin(a) + (v ? 8 : 0), cy - (R + 24) * Math.cos(a) + (v === d.full ? 6 : 0), { size: 19, col: mute, align: 'center', weight: 500 });
    }
    const t = d.th;
    poly([[cx, cy], [cx + (R - 6) * Math.sin(t), cy - (R - 6) * Math.cos(t)]], '#3b4250', 3.5);
    sc.fillStyle = '#5d6570'; sc.beginPath(); sc.arc(cx, cy, 5, 0, Math.PI * 2); sc.fill();
    text(`${num(Math.abs(d.V), 0)} V`, x0 + w - 14, 246, { size: 21, weight: 700, align: 'right' });
    text('pozzo + strumento:', x0 + 14, 272, { size: 19, col: mute, weight: 500 });
    text('un solo conduttore', x0 + 14, 298, { size: 19, col: mute, weight: 500 });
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
      const views = ctx.views(), vk = views.map((v) => v[0]).join();
      if (vk !== viewsKey) { viewsKey = vk; chips($('#views'), views, 'view'); }
    },
    togglePanel() { setPanel($('#panel').classList.contains('collapsed')); },
    setButtons({ go, lit, pause, act, actOn, canAct }) {
      const b = $('#go'), s = b.querySelector('span'), p = $('#pause'), a = $('#act');
      if (s.textContent !== go) s.textContent = go;
      b.classList.toggle('lit', lit);
      if (p.textContent !== pause) p.textContent = pause;
      p.classList.toggle('on', pause !== 'Pausa');
      if (a.textContent !== act) a.textContent = act;
      a.classList.toggle('on', !!actOn); a.disabled = !canAct;
    },
    setBusy(ids, busy) { for (const id of ids) $(`#${id}`).disabled = busy; },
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
      if (d.exp === 'cage') { genPanel(0, w, d.gen); cagePanel(w, w, d.cage); scopePanel(2 * w, w, d.scope); }
      else { probePanel(0, w, d.probe); pailPanel(w, w, d.pail); meterPanel(2 * w, w, d.meter); }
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
