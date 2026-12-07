// ui.js — pannello dei controlli, riquadro (lo schema con la classifica, il grafico), fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v).replace('-', '−');
export const fmt = { num };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
const ink = '#2a2f36', mute = '#6b7380', faint = '#9aa1ab', blue = '#2c67dc';
const KINDS = {
  race: [['x', 'x(t)', 'Distanza orizzontale dalla partenza in funzione del tempo'], ['v', 'v(t)', 'Velocità in funzione del tempo'], ['snell', 'Snell', 'La legge di Snell di Bernoulli: sen α / v lungo la curva, costante solo sulla cicloide'], ['search', 'ricerca', 'Il tempo migliore trovato, tentativo dopo tentativo']],
  bowl: [['tb', 'tempo e partenza', 'Tempo per arrivare sul fondo in funzione della distanza di partenza'], ['st', 's(t)', 'Distanza dal fondo lungo la curva in funzione del tempo']],
  huygens: [['TA', 'periodo e ampiezza', 'Periodo in funzione dell\'ampiezza'], ['xt', 'x(t)', 'Spostamento orizzontale in funzione del tempo']],
};

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh: refreshCtl } = createControls(state, on);

  seg('exp', '', [['race', 'Brachistocrona', 'la discesa più veloce fra due punti'], ['bowl', 'Tautocrona', 'lo stesso tempo da qualunque altezza'], ['huygens', 'Pendolo', 'il pendolo cicloidale di Huygens']]);
  slider('L', { range: () => [1, 2, 0.05], read: () => state.L, write: (v) => { state.L = v; }, label: () => 'Distanza orizzontale', text: () => `${num(state.L * 100, 0)} cm` });
  slider('H', { range: () => [0.3, 0.9, 0.05], read: () => state.H, write: (v) => { state.H = v; }, label: () => 'Dislivello', text: ctx.text.H });
  seg('bowl', 'La conca', [['cyc', 'Cicloide'], ['arc', 'Cerchio', 'arco di cerchio con la stessa curvatura sul fondo'], ['par', 'Parabola', 'parabola con la stessa curvatura sul fondo']]);
  slider('R', { range: () => [0.12, 0.24, 0.01], read: () => state.R, write: (v) => { state.R = v; }, label: () => 'Raggio del cerchio generatore', text: () => `${num(state.R * 100, 0)} cm` });
  for (let i = 0; i < 4; i++) slider(`s${i}`, { range: () => [5, 80, 1], read: () => state.starts[i], write: (v) => { state.starts[i] = v; }, label: () => `Pallina ${i + 1}`, text: () => ctx.text.start(i) });
  slider('ell', { range: () => [0.4, 1, 0.02], read: () => state.ell, write: (v) => { state.ell = v; }, label: () => 'Lunghezza dei fili', text: ctx.text.ell });
  slider('amp', { range: () => [5, 80, 1], read: () => state.amp, write: (v) => { state.amp = v; }, label: () => 'Ampiezza alla partenza', text: () => `${num(state.amp, 0)}°` });
  seg('mode', 'Attriti', [['ideal', 'Senza attriti', 'un punto che scivola, senza rotolare: il caso dei teoremi'], ['real', 'Reale', 'la pallina rotola e può strisciare, con attrito volvente e aria; per i pendoli, lo smorzamento dell\'aria']]);
  seg('slow', 'Tempo', [[1, '1×', 'Tempo reale'], [0.5, '½×'], [0.25, '¼×'], [0.1, '⅒×']]);
  toggle('gen', 'Cerchio generatore', 'rotola sotto la linea di partenza e disegna la cicloide');
  toggle('strobe', 'Posizioni a tempi uguali', 'un segno ogni 5 centesimi di secondo');
  toggle('paths', 'Traiettorie', 'la cicloide (continua) e il cerchio (tratteggiato)');
  toggle('outline', 'Contorno', 'evidenzia gli oggetti in moto');
  toggle('labels', 'Etichette');
  seg('quality', 'Qualità di calcolo', [['low', 'Fluida'], ['medium', 'Bilanciata'], ['high', 'Massima']]);
  const refresh = refreshCtl;
  for (let i = 0; i < 4; i++) { const el = $(`[data-ctl="s${i}"]`); el.classList.add('dotted'); el.style.setProperty('--dot', ctx.ballColors[i]); }

  // le curve in gara
  const cHost = $('#curves');
  for (const [k, o] of Object.entries(ctx.curves)) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn'; b.dataset.k = k; b.title = o.note; b.innerHTML = `<i style="background:${o.color}"></i>${o.name}`;
    b.addEventListener('click', () => on('curve', k));
    cHost.appendChild(b);
  }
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
  for (const id of ['go', 'pause', 'reset', 'clear', 'search', 'ptsreset', 'fullscreen']) $(`#${id}`).addEventListener('click', () => on(id));
  const setPanel = (show) => { $('#panel').classList.toggle('collapsed', !show); document.body.classList.toggle('panel-off', !show); on('layout'); };
  $('#hide-panel').addEventListener('click', () => setPanel($('#panel').classList.contains('collapsed')));
  $('#panel-toggle').addEventListener('click', () => setPanel(true));
  $('#scrim').addEventListener('click', () => setPanel(false));

  const plot = $('#plot'), pc = plot.getContext('2d');
  const sch = $('#schema'), sc = sch.getContext('2d');
  let clockTxt = '', kinds = '';
  const text = (t, x, y, { size = 22, col = ink, align = 'left', weight = 600 } = {}) => { sc.font = `${weight} ${size}px ${MONO}`; sc.fillStyle = col; sc.textAlign = align; sc.textBaseline = 'middle'; sc.fillText(t, x, y); };
  const line = (pts, col, w = 3, dash = []) => { sc.strokeStyle = col; sc.lineWidth = w; sc.lineJoin = 'round'; sc.setLineDash(dash); sc.beginPath(); pts.forEach(([x, y], i) => (i ? sc.lineTo(x, y) : sc.moveTo(x, y))); sc.stroke(); sc.setLineDash([]); };
  const disc = (x, y, r, col) => { sc.fillStyle = col; sc.beginPath(); sc.arc(x, y, r, 0, Math.PI * 2); sc.fill(); };

  return {
    refresh,
    sync() {
      const e = state.exp;
      document.querySelectorAll('[data-only]').forEach((el) => { el.hidden = !el.dataset.only.split(' ').includes(e); });
      cHost.querySelectorAll('button').forEach((b) => { const v = state.curves.includes(b.dataset.k); b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); });
      $('#free-tools').hidden = e !== 'race' || !state.curves.includes('free');
      chips($('#views'), ctx.views(), 'view');
      $('#live-title').textContent = { race: 'La gara', bowl: 'La conca', huygens: 'I due pendoli' }[e];
      const list = KINDS[e];
      if (kinds !== e) {
        kinds = e; const host = $('#plot-kind'); host.innerHTML = '';
        for (const [k, t, title] of list) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; b.title = title; b.addEventListener('click', () => { state.plotKind = k; on('plotKind'); }); host.appendChild(b); }
      }
      if (!list.some((x) => x[0] === state.plotKind)) state.plotKind = list[0][0];
      document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind));
    },
    togglePanel() { setPanel($('#panel').classList.contains('collapsed')); },
    setStatus(t, busy) { const s = $('#status'); if (s.textContent !== t) s.textContent = t; s.classList.toggle('busy', !!busy); },
    setFps(v) { $('#fps').textContent = v; },
    setClock(t) { if (t !== clockTxt) { clockTxt = t; $('#clock').innerHTML = t; } },
    setSide(a, b) { const x = $('#side1'), y = $('#side2'); if (x.textContent !== a) x.textContent = a; if (y.textContent !== b) y.textContent = b; },
    setButtons({ go, lit, pause, canPause, search }) {
      const g = $('#go'), gs = g.querySelector('span'), p = $('#pause'), s = $('#search');
      if (gs.textContent !== go) gs.textContent = go;
      g.classList.toggle('lit', lit);
      if (p.textContent !== pause) p.textContent = pause;
      p.classList.toggle('on', pause !== 'Pausa'); p.disabled = !canPause;
      const t = search ? 'Ferma la ricerca' : 'Cerca la più veloce';
      if (s.textContent !== t) s.textContent = t;
      s.classList.toggle('on', search);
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
     * Le piste di profilo, con le palline e il cerchio generatore, e la classifica. d: { w, depth, curves: [{pts, color, main}],
     * balls: [{x, d, color}], gen: {R, th}|null, rows: [{name, color, t, gap}], title, marks: [[testo, x, d]] }
     */
    drawTracks(d) {
      const W = sch.width, Hh = sch.height, x0 = 34, y0 = 62, rw = 300;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, Hh);
      const k = Math.min((W - rw - x0 - 20) / d.w, (Hh - y0 - 30) / d.depth), X = (x) => x0 + x * k, Y = (v) => y0 + v * k;
      line([[X(0) - 14, Y(0)], [X(d.w) + 14, Y(0)]], 'rgba(42,47,54,0.45)', 1.5);
      if (d.gen) {
        const { R, th } = d.gen, cx = X(R * th), cy = Y(R);
        sc.fillStyle = 'rgba(44,103,220,0.07)'; sc.strokeStyle = blue; sc.lineWidth = 2; sc.beginPath(); sc.arc(cx, cy, R * k, 0, Math.PI * 2); sc.fill(); sc.stroke();
        line([[cx, cy], [X(R * (th - Math.sin(th))), Y(R * (1 - Math.cos(th)))]], blue, 2); disc(cx, cy, 4, blue);
      }
      for (const c of d.curves) line(c.pts.map(([x, v]) => [X(x), Y(v)]), c.color, 3.5);
      for (const [t, x, v] of d.marks || []) { disc(X(x), Y(v), 5, ink); text(t, X(x) + 8, Y(v) - 24, { size: 22, weight: 700 }); }
      for (const b of d.balls) { disc(X(b.x), Y(b.d), 9, '#ffffff'); disc(X(b.x), Y(b.d), 7, b.color); }
      // la classifica
      const rx = W - rw + 14, rh = Math.min(50, (Hh - 70) / Math.max(1, d.rows.length));
      text(d.title, rx, 28, { size: 19, col: mute, weight: 500 });
      d.rows.forEach((r, i) => {
        const y = 72 + i * rh, gap = d.rows.length <= 4 && r.gap;      // con tante righe i distacchi non ci stanno
        disc(rx + 8, y, 8, r.color);
        text(r.name, rx + 26, y, { size: 21 });
        text(r.t, W - 18, y - (gap ? 9 : 0), { size: 21, align: 'right', weight: 700, col: i === 0 && r.first ? '#c23a24' : ink });
        if (gap) text(r.gap, W - 18, y + 12, { size: 20, align: 'right', col: mute, weight: 500 });
      });
      sc.textBaseline = 'alphabetic';
    },

    /** I due pendoli: ganasce, fili, traiettorie. d: { ell, cheek(a), cyc: {a, pos}, arc: {a, pos}, posCyc(a), T1, T2, T0 } */
    drawPendulums(d) {
      const W = sch.width, Hh = sch.height, R = d.ell / 4;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, Hh);
      const k = Math.min(500 / (2 * d.ell), (Hh - 66) / d.ell), cx = 262, cy = 34, P = ([x, v]) => [cx + x * k, cy + v * k];
      for (const s of [-1, 1]) {
        sc.fillStyle = 'rgba(201,154,99,0.85)'; sc.beginPath(); sc.moveTo(cx, cy);
        let e = [0, 0];
        for (let i = 1; i <= 40; i++) { e = d.cheek((1.4 * i) / 40); sc.lineTo(cx + s * e[0] * k, cy + e[1] * k); }
        sc.lineTo(cx + s * e[0] * k, cy); sc.closePath(); sc.fill();
      }
      const A = 1.4, ts = Array.from({ length: 81 }, (_, i) => -A + (2 * A * i) / 80);
      line(ts.map((a) => P(d.posCyc(a))), 'rgba(224,48,30,0.6)', 2.5);
      line(ts.map((a) => P([d.ell * Math.sin(a), d.ell * Math.cos(a)])), 'rgba(31,95,214,0.6)', 2.5, [8, 7]);
      line([P([0, 0]), P(d.arc.pos)], '#7d8794', 2);
      const a = d.cyc.a, n = Math.max(1, Math.ceil(Math.abs(a) / 0.06)), str = [P([0, 0])];
      for (let j = 1; j <= n; j++) { const c = d.cheek((Math.abs(a) * j) / n); str.push(P([Math.sign(a) * c[0], c[1]])); }
      str.push(P(d.cyc.pos)); line(str, ink, 2.5);
      for (const [p, c] of [[d.arc.pos, '#1f5fd6'], [d.cyc.pos, '#e0301e']]) { const [x, y] = P(p); disc(x, y, 13, '#ffffff'); disc(x, y, 11, c); }
      const x0 = 548;
      text('cicloidale', x0, 30, { size: 20, col: '#c23a24' }); text(d.T1, x0, 60, { size: 27, weight: 700, col: '#c23a24' });
      text('semplice', x0, 106, { size: 20, col: '#1f5fd6' }); text(d.T2, x0, 136, { size: 27, weight: 700, col: '#1f5fd6' });
      text('2π√(ℓ/g)', x0, 184, { size: 20, col: mute }); text(d.T0, x0, 212, { size: 24, col: mute });
      text('ℓ = 4R', x0, 258, { size: 20, col: mute }); text(`R = ${num(R * 100, 1)} cm`, x0, 286, { size: 20, col: mute });
      sc.textBaseline = 'alphabetic';
    },

    /** Grafico. series: [{x, y, color, width, dash}]; points: [{x, y, color, r, ring}] */
    drawPlot({ series = [], points = [], X0, X1, Y0, Y1, xLabel, yLabel, legend }) {
      const W = plot.width, Hh = plot.height, padL = 74, padB = 40, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 18px ${MONO}`; pc.fillStyle = mute;
      const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 145))), ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
      const dec = (s) => (s < 0.0099 ? 3 : s < 0.099 ? 2 : s < 0.99 ? 1 : 0);
      pc.textAlign = 'center';
      const xlw = pc.measureText(xLabel).width + 34;
      for (let x = Math.ceil(X0 / xs - 1e-9) * xs; x <= X1 + 1e-9; x += xs) {
        const p = xOf(x); pc.strokeStyle = Math.abs(x) < xs / 2 ? 'rgba(18,21,26,0.3)' : 'rgba(18,21,26,0.08)'; pc.beginPath(); pc.moveTo(p, padT); pc.lineTo(p, Hh - padB); pc.stroke();
        if (p < W - padR - xlw) pc.fillText(num(Math.abs(x) < xs / 2 ? 0 : x, dec(xs)), p, Hh - 12);
      }
      pc.textAlign = 'right';
      for (let y = Math.ceil(Y0 / ys - 1e-9) * ys; y <= Y1 + 1e-9; y += ys) {
        const p = yOf(y); pc.strokeStyle = Math.abs(y) < ys / 2 ? 'rgba(18,21,26,0.3)' : 'rgba(18,21,26,0.08)'; pc.beginPath(); pc.moveTo(padL, p); pc.lineTo(W - padR, p); pc.stroke();
        pc.fillText(num(Math.abs(y) < ys / 2 ? 0 : y, dec(ys)), padL - 8, p + 6);
      }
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
      // le scritte sopra le curve, su un velo chiaro
      const label = (t, x, col) => { const w = pc.measureText(t).width; pc.fillStyle = 'rgba(247,247,245,0.82)'; pc.fillRect((pc.textAlign === 'right' ? x - w : x) - 4, padT, w + 8, 22); pc.fillStyle = col; pc.fillText(t, x, padT + 16); return w; };
      pc.font = `500 17px ${MONO}`; pc.textAlign = 'left'; label(yLabel, padL + 6, mute);
      pc.textAlign = 'right';
      if (legend) { let lx = W - padR - 6; for (const [t, col] of legend.slice().reverse()) lx -= label(t, lx, col) + 20; }
      pc.font = `500 18px ${MONO}`; pc.fillStyle = faint; pc.fillText(xLabel, W - padR, Hh - 12);
      pc.strokeStyle = 'rgba(18,21,26,0.35)'; pc.beginPath(); pc.moveTo(padL - 0.5, padT); pc.lineTo(padL - 0.5, Hh - padB); pc.stroke();
    },
  };
}
