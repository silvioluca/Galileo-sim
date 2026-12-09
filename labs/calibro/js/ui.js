// ui.js — pannello dei controlli, riquadro (la lettura ingrandita di ogni strumento, il grafico delle misure), fascia
// delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';
import { NONI, PIECES, GAUGE, P_DIV } from './physics.js';
import { drawLCD } from './lcd.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v);
const sgn = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), d);
/** Una lunghezza in mm con i decimali della sensibilità. */
const mmTxt = (v, nonio) => num(v, nonio === 10 ? 1 : 2);
export const fmt = { num, sgn, mm: mmTxt };
const roundRect = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
const RED = '#d0281c', INK = '#2a2f36', MUTE = '#6b7380', GOLD = '#c48a00', BLUE = '#2456b8', GREEN = '#1d7a52';
const HINTS = {
  nonio: '<b>Trascina il cursore</b> per aprire e chiudere · <b>← →</b> di due centesimi · <b>Spazio</b> chiude sul pezzo · <b>R</b> gira il pezzo · <b>A</b> annota · <b>P</b> pausa',
  digitale: '<b>Trascina il cursore</b> · <b>Z</b> o il tasto ZERO azzera il display · <b>U</b> mm o pollici · <b>Spazio</b> chiude sul pezzo · <b>A</b> annota',
  orologio: '<b>Trascina il cursore</b> · <b>← →</b> di un centesimo · <b>Spazio</b> chiude sul pezzo · <b>R</b> gira il pezzo · <b>A</b> annota · <b>P</b> pausa',
  palmer: '<b>Trascina il tamburo</b> · <b>← →</b> di un centesimo · <b>Spazio</b> chiude con la frizione · <b>R</b> gira il pezzo · <b>A</b> annota',
  forcella: '<b>Spazio</b> prova i due lati sull\'albero · <b>N</b> albero successivo · <b>P</b> pausa',
};

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);
  const T = ctx.text;

  seg('tool', 'Lo strumento', [['corsoio', 'Corsoio', 'Calibro a corsoio: esterni, interni, profondità'], ['palmer', 'Palmer', 'Micrometro 0–25 mm, al centesimo'], ['forcella', 'Forcella', 'Calibro passa / non passa per alberi Ø 20 h7']]);
  seg('kind', 'Il calibro a corsoio', [['nonio', 'A nonio', 'scala e nonio incisi'], ['digitale', 'Digitale', 'display al centesimo, tasto ZERO'], ['orologio', 'A orologio', 'quadrante: un giro = 1 mm']]);
  seg('mode', 'Che cosa si misura', [['esterni', 'Esterni', 'diametri e spessori, con i becchi grandi'], ['interni', 'Interni', 'fori, con i becchi piccoli'], ['profondita', 'Profondità', 'con l\'asta che esce dalla coda']]);
  seg('pE', 'Il pezzo', PIECES.esterni.map((p) => [p.id, p.name]), 2);
  seg('pI', 'Il pezzo', PIECES.interni.map((p) => [p.id, p.name]), 2);
  seg('pD', 'Il pezzo', PIECES.profondita.map((p) => [p.id, p.name]), 2);
  seg('pP', 'Il pezzo', PIECES.palmer.map((p) => [p.id, p.name]), 2);
  seg('unit', 'Unità del display', [['mm', 'millimetri'], ['in', 'pollici']]);
  seg('nonio', 'Il nonio', [[10, '1/10 mm', 'decimale: 10 tacche in 9 mm'], [20, '1/20 mm', 'ventesimale: 20 tacche in 39 mm'], [50, '1/50 mm', 'cinquantesimale: 50 tacche in 49 mm']]);
  slider('s', { range: () => [0, ctx.sMax(), 0.01], read: () => state.s, write: (v) => { state.s = v; }, label: () => (state.tool === 'palmer' ? 'La vite' : 'Il cursore'), text: T.s, disabled: () => state.lock });
  toggle('lock', 'Bloccaggio', 'stretto, il cursore o la vite non si muovono');
  toggle('zeroErr', 'Errore di zero', 'chiuso, lo strumento non segna zero');
  toggle('cut', 'Pezzo in sezione', 'tolta la metà davanti del blocchetto');
  toggle('quiz', 'Leggi tu', 'la lettura resta nascosta finché non controlli');
  toggle('help', 'Aiuto alla lettura', 'in rosso le tacche che contano, e la somma');
  toggle('outline', 'Contorno', 'evidenzia la parte che si muove');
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
  for (const id of ['pause', 'note', 'clear', 'fullscreen', 'open', 'close', 'rotate', 'check', 'mystery', 'zero', 'gP', 'gNP', 'gBoth', 'gNext', 'gBatch', 'gNew']) $(`#${id}`).addEventListener('click', () => on(id));
  $('#guess').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); on('check'); } });
  const setPanel = (show) => {
    $('#panel').classList.toggle('collapsed', !show);
    document.body.classList.toggle('panel-off', !show);
    on('layout');
  };
  $('#hide-panel').addEventListener('click', () => setPanel($('#panel').classList.contains('collapsed')));
  $('#panel-toggle').addEventListener('click', () => setPanel(true));
  $('#scrim').addEventListener('click', () => setPanel(false));
  const plot = $('#plot'), pc = plot.getContext('2d');
  const sch = $('#schema'), sc = sch.getContext('2d');
  let clockTxt = '', lastScale = null;
  // la lente: passando sulla striscia in alto la si sposta; fuori torna da sola dove serve
  const lensFrom = (e) => {
    if (!lastScale || !lastScale.lens) return;
    const r = sch.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * sch.width, y = ((e.clientY - r.top) / r.height) * sch.height;
    if (y > 168) return;
    on('lens', lastScale.xL + (x - lastScale.x0) / lastScale.k);
  };
  sch.addEventListener('pointermove', lensFrom);
  sch.addEventListener('pointerdown', lensFrom);
  sch.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') on('lens', null); });

  const text = (t, x, y, { size = 21, col = INK, align = 'left', weight = 600, base = 'middle' } = {}) => { sc.font = `${weight} ${size}px ${MONO}`; sc.fillStyle = col; sc.textAlign = align; sc.textBaseline = base; sc.fillText(t, x, y); };

  /**
   * Una striscia della scala: la scala fissa sopra la linea y0, il nonio sotto, fra xL e xR mm.
   * k: px per mm; zoom: spessore delle tacche in proporzione.
   */
  function strip(d, { x0, xL, xR, k, y0, top, bot, big }) {
    const X = (x) => x0 + (x - xL) * k, N = NONI[d.nonio], w = Math.max(1.5, 0.11 * k);
    sc.save(); sc.beginPath(); sc.rect(x0 - 2, top, (xR - xL) * k + 4, bot - top); sc.clip();
    // l'asta e la piastrina del cursore (dal suo bordo sinistro in poi)
    sc.fillStyle = '#e6e8eb'; sc.fillRect(x0 - 2, top, (xR - xL) * k + 4, y0 - top);
    const plateL = X(d.sRead - 0.5);
    sc.fillStyle = '#d5d9de'; sc.fillRect(Math.max(x0 - 2, plateL), y0, (xR - xL) * k + 4, bot - y0);
    sc.strokeStyle = 'rgba(42,47,54,0.35)'; sc.lineWidth = 1; sc.beginPath(); sc.moveTo(Math.max(x0 - 2, plateL), y0 + 0.5); sc.lineTo(x0 + (xR - xL) * k + 2, y0 + 0.5); sc.stroke();
    const hi = d.help && !d.quiz;
    // la scala fissa
    // nella lente le tacche, lunghe qualche millimetro, attraversano tutto il campo: accanto, i loro numeri
    const Lm = (m) => (big ? (m % 10 === 0 ? 1 : m % 5 === 0 ? 0.86 : 0.72) : m % 10 === 0 ? 0.46 : m % 5 === 0 ? 0.34 : 0.24) * (y0 - top);
    for (let m = Math.max(0, Math.floor(xL)); m <= Math.min(160, Math.ceil(xR)); m++) {
      const x = X(m), red = hi && m === d.coinM;
      sc.fillStyle = red ? RED : INK; sc.fillRect(x - w / 2, y0 - Lm(m), w, Lm(m));
      if (big) text(`${m}`, x + w / 2 + 5, top + 14, { size: 19, align: 'left', weight: 500, col: red ? RED : MUTE });
      else if (m % 10 === 0) text(String(m / 10), x, y0 - Lm(m) - 14, { size: 19, align: 'center', weight: 600, col: INK });
    }
    // il nonio
    for (let kk = 0; kk <= N.n; kk++) {
      const xv = d.sRead + (kk * N.len) / N.n; if (xv < xL - 1 || xv > xR + 1) continue;
      const x = X(xv), long = kk % N.every === 0, L = (big ? (long ? 0.8 : 0.66) : long ? 0.5 : 0.34) * (bot - y0), red = hi && kk === d.k;
      sc.fillStyle = red ? RED : INK; sc.fillRect(x - w / 2, y0, w, L);
      if (big) text(`tacca ${kk}`, x + w / 2 + 5, bot - 14, { size: 19, align: 'left', weight: 500, col: red ? RED : MUTE });
      else if (long) text(String((kk / N.n) * 10), x, y0 + L + 13, { size: 17, align: 'center', weight: 600, col: red ? RED : INK });
    }
    sc.restore();
  }

  return {
    refresh,
    sync() {
      const mo = state.mode, tk = state.tool === 'corsoio' ? state.kind : state.tool;
      // data-tools: per quali strumenti (corsoio, palmer, forcella) o tipi di corsoio (nonio, digitale, orologio) si vede
      const toolOk = (e) => !e.dataset.tools || e.dataset.tools.split(' ').some((t) => t === tk || t === state.tool);
      document.querySelectorAll('[data-mode], [data-tools], [data-quiz]').forEach((e) => {
        const modeOk = !e.dataset.mode || (state.tool === 'corsoio' && e.dataset.mode.split(' ').includes(mo));
        e.hidden = !(modeOk && toolOk(e) && (e.dataset.quiz === undefined || state.quiz));
      });
      chips($('#views'), ctx.views(), 'view');
      $('#live-title').textContent = state.tool === 'forcella' ? `Il controllo · ${GAUGE.name}` : state.tool === 'palmer' ? 'La lettura · palmer' : tk === 'digitale' ? 'Il display' : `La lettura · ${{ esterni: 'esterni', interni: 'interni', profondita: 'profondità' }[mo]}`;
      $('#hint').innerHTML = HINTS[tk];
      $('#schema').style.cursor = tk === 'nonio' ? 'crosshair' : 'default';
      document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind));
    },
    initPlotKinds(list) {
      const host = $('#plot-kind'); host.innerHTML = '';
      for (const [k, t] of list) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; b.addEventListener('click', () => { state.plotKind = k; on('plotKind'); }); host.appendChild(b); }
    },
    togglePanel() { setPanel($('#panel').classList.contains('collapsed')); },
    setStatus(t, busy) { const s = $('#status'); if (s.textContent !== t) s.textContent = t; s.classList.toggle('busy', !!busy); },
    setFps(v) { $('#fps').textContent = v; },
    setClock(t) { if (t !== clockTxt) { clockTxt = t; $('#clock').innerHTML = t; } },
    setSide(a, b) { const x = $('#side1'), y = $('#side2'); if (x.innerHTML !== a) x.innerHTML = a; if (y.innerHTML !== b) y.innerHTML = b; },
    setPause(label) { const b = $('#pause'); if (b.textContent !== label) b.textContent = label; b.classList.toggle('on', label !== 'Pausa'); },
    setFeedback(html, kind = '') { const f = $('#feedback'); f.innerHTML = html; f.className = `feedback ${kind}`; },
    guess() { return $('#guess').value; },
    clearGuess() { $('#guess').value = ''; },
    focusGuess() { $('#guess').focus(); },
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
     * La scala vista di fronte: in alto tutto il nonio, sotto la lente che ingrandisce dieci volte.
     * d: { sRead, nonio, main, k, coinM, R, help, quiz, lens, open }
     */
    drawScale(d) {
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, sch.width, sch.height);
      const N = NONI[d.nonio], W = sch.width, x0 = 16, wAll = W - 32;
      const xL = Math.floor(d.sRead) - 3, span = N.len + 8, k = wAll / span, xR = xL + span;
      lastScale = { x0, xL, k, lens: true };
      strip(d, { x0, xL, xR, k, y0: 92, top: 30, bot: 156, big: false });
      // dove guarda la lente
      const lw = d.nonio === 20 ? 8 : 5, mid = Math.max(xL + lw / 2, Math.min(xR - lw / 2, d.lens));
      const lx = x0 + (mid - lw / 2 - xL) * k;
      sc.strokeStyle = BLUE; sc.lineWidth = 2.5; sc.strokeRect(lx, 26, lw * k, 134);
      // la lente
      const k2 = wAll / lw;
      strip(d, { x0, xL: mid - lw / 2, xR: mid + lw / 2, k: k2, y0: 262, top: 176, bot: 346, big: true });
      sc.strokeStyle = BLUE; sc.lineWidth = 2.5; sc.strokeRect(x0 - 1, 175, wAll + 2, 172);
      sc.beginPath(); sc.moveTo(lx, 160); sc.lineTo(x0 - 1, 175); sc.moveTo(lx + lw * k, 160); sc.lineTo(x0 + wAll + 1, 175); sc.stroke();
      // lo zero del nonio, il riferimento per i millimetri interi
      if (d.help && !d.quiz) {
        const xz = x0 + (d.sRead - xL) * k;
        sc.fillStyle = GOLD; sc.beginPath(); sc.moveTo(xz, 160); sc.lineTo(xz - 7, 170); sc.lineTo(xz + 7, 170); sc.closePath(); sc.fill();
      }
      // la riga in cima: la lettura o l'invito
      if (d.quiz) text('passa sulla striscia per spostare la lente', 16, 14, { size: 19, col: MUTE, weight: 500 });
      else if (d.help) {
        const res = num(N.res, d.nonio === 10 ? 1 : 2);
        text(`${d.main} mm + ${d.k} × ${res} mm = ${mmTxt(d.R, d.nonio)} mm`, 16, 14, { size: 21, col: INK, weight: 600 });
      } else text(`nonio ${N.name}: ${N.n} tacche in ${N.len} mm`, 16, 14, { size: 19, col: MUTE, weight: 500 });
      if (d.help && !d.quiz) text('▲ zero del nonio', W - 16, 14, { size: 19, col: GOLD, align: 'right', weight: 600 });
      sc.textBaseline = 'alphabetic';
    },

    /** Il calibro digitale: il display grande, i tasti, che cosa vuol dire il numero. d: { str, unit, zref, sTrue, help, res } */
    drawDigital(d) {
      lastScale = null;
      const W = sch.width;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, sch.height);
      // la scatola, il vetro, i tasti
      sc.fillStyle = '#2c2f34'; roundRect(sc, 40, 34, W - 80, 228, 26); sc.fill();
      sc.fillStyle = '#8d939b'; roundRect(sc, 86, 56, W - 172, 150, 10); sc.fill();
      drawLCD(sc, d.str, d.unit, { x: 92, y: 62, W: W - 184, H: 138, cells: 6 });
      [['ON/OFF', '#5a6069'], ['ZERO', '#2f5fb8'], ['mm/in', '#5a6069']].forEach(([t, col], i) => {
        const x = W / 2 + (i - 1) * 190;
        sc.fillStyle = col; sc.beginPath(); sc.arc(x - 52, 234, 13, 0, Math.PI * 2); sc.fill();
        text(t, x - 30, 235, { size: 19, col: '#eef0f2', weight: 600 });
      });
      const inch = d.unit === 'in';
      text(inch ? 'risoluzione 0,0005 in = 0,0127 mm' : 'risoluzione 0,01 mm', 40, 296, { size: 19, col: MUTE, weight: 500 });
      text(Math.abs(d.zref) > 1e-9 ? `ZERO premuto a ${num(d.zref, 2)} mm: il display conta da lì` : 'zero assoluto: a becchi chiusi segna 0,00', 40, 326, { size: 19, col: Math.abs(d.zref) > 1e-9 ? BLUE : MUTE, weight: 500 });
      if (d.help) text(`apertura vera ${num(d.sTrue, 4)} mm → il display arrotonda`, 40, 356, { size: 19, col: INK, weight: 600 });
      sc.textBaseline = 'alphabetic';
    },

    /** Il calibro a orologio: a sinistra l'asta con l'indice, a destra il quadrante. d: { sRead, main, k, R, help, quiz } */
    drawDial(d) {
      lastScale = null;
      const W = sch.width, Hh = sch.height, hi = d.help && !d.quiz;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, Hh);
      // l'asta: dodici millimetri attorno all'indice
      const x0 = 16, x1 = 372, kx = (x1 - x0) / 12, xL = d.sRead - 6, X = (v) => x0 + (v - xL) * kx;
      sc.save(); sc.beginPath(); sc.rect(x0, 40, x1 - x0, 230); sc.clip();
      sc.fillStyle = '#e6e8eb'; sc.fillRect(x0, 52, x1 - x0, 120);
      for (let m = Math.floor(xL); m <= Math.ceil(xL + 12); m++) {
        if (m < 0) continue;
        const L = m % 10 === 0 ? 74 : m % 5 === 0 ? 58 : 42, red = hi && m === d.main;
        sc.fillStyle = red ? RED : INK; sc.fillRect(X(m) - 1.5, 172 - L, 3, L);
        text(String(m), X(m), 78, { size: 19, align: 'center', weight: m % 10 === 0 ? 700 : 500, col: red ? RED : m % 10 === 0 ? INK : MUTE });
      }
      // la piastrina del cursore con l'indice
      sc.fillStyle = '#d5d9de'; sc.fillRect(X(d.sRead - 0.8), 172, x1 - X(d.sRead - 0.8), 70);
      sc.fillStyle = hi ? GOLD : INK; sc.fillRect(X(d.sRead) - 1.5, 172, 3, 40);
      sc.beginPath(); sc.moveTo(X(d.sRead), 172); sc.lineTo(X(d.sRead) - 8, 186); sc.lineTo(X(d.sRead) + 8, 186); sc.closePath(); sc.fill();
      sc.restore();
      text(hi ? `l'indice ha passato ${d.main} mm` : 'i millimetri: sull\'asta, all\'indice', x0, 296, { size: 19, col: hi ? GOLD : MUTE, weight: 600 });
      // il quadrante
      const cx = 578, cy = 206, R = 150, frac = d.sRead - Math.floor(d.sRead);
      sc.fillStyle = '#c9cdd2'; sc.beginPath(); sc.arc(cx, cy, R + 12, 0, Math.PI * 2); sc.fill();
      sc.fillStyle = '#f3f2ee'; sc.beginPath(); sc.arc(cx, cy, R, 0, Math.PI * 2); sc.fill();
      for (let i = 0; i < 100; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 100, L = i % 10 === 0 ? 24 : i % 5 === 0 ? 17 : 11, red = hi && i === d.k;
        sc.strokeStyle = red ? RED : INK; sc.lineWidth = red ? 3.5 : i % 10 === 0 ? 2.6 : 1.6;
        sc.beginPath(); sc.moveTo(cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4)); sc.lineTo(cx + Math.cos(a) * (R - 4 - L), cy + Math.sin(a) * (R - 4 - L)); sc.stroke();
        if (i % 10 === 0) text(String(i), cx + Math.cos(a) * (R - 46), cy + Math.sin(a) * (R - 46), { size: 19, align: 'center', weight: 600 });
      }
      text('0,01 mm', cx, cy + 52, { size: 17, align: 'center', col: MUTE, weight: 500 });
      const an = -Math.PI / 2 + frac * 2 * Math.PI;
      sc.strokeStyle = RED; sc.lineWidth = 3; sc.lineCap = 'round';
      sc.beginPath(); sc.moveTo(cx - Math.cos(an) * 22, cy - Math.sin(an) * 22); sc.lineTo(cx + Math.cos(an) * (R - 14), cy + Math.sin(an) * (R - 14)); sc.stroke();
      sc.lineCap = 'butt'; sc.fillStyle = '#9aa1ab'; sc.beginPath(); sc.arc(cx, cy, 7, 0, Math.PI * 2); sc.fill();
      if (d.quiz) text('millimetri sull\'asta, centesimi sul quadrante', 16, 14, { size: 19, col: MUTE, weight: 500 });
      else if (d.help) text(`${d.main} mm + ${d.k} × 0,01 mm = ${num(d.R, 2)} mm`, 16, 14, { size: 21, col: INK, weight: 600 });
      else text('un giro della lancetta = 1 mm', 16, 14, { size: 19, col: MUTE, weight: 500 });
      sc.textBaseline = 'alphabetic';
    },

    /** Il palmer: la bussola vista di fronte e il tamburo srotolato sul suo bordo. d: { sRead, main, half, k, R, help, quiz } */
    drawPalmer(d) {
      lastScale = null;
      const W = sch.width, Hh = sch.height, hi = d.help && !d.quiz;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, Hh);
      const xe = 440, kx = 62, yl = 200, X = (v) => xe + (v - d.sRead) * kx;
      // la bussola
      const gr = sc.createLinearGradient(0, yl - 70, 0, yl + 70);
      gr.addColorStop(0, '#c9cdd2'); gr.addColorStop(0.5, '#eef0f2'); gr.addColorStop(1, '#c2c6cc');
      sc.fillStyle = gr; sc.fillRect(16, yl - 84, xe - 16, 168);
      sc.fillStyle = INK; sc.fillRect(16, yl - 1, xe - 16, 2.5);
      sc.save(); sc.beginPath(); sc.rect(16, 40, xe - 16, 300); sc.clip();
      for (let m = 0; m <= 25; m++) {
        const x = X(m); if (x < 10 || x > xe + 2) continue;
        const red = hi && m === d.main;
        sc.fillStyle = red ? RED : INK; sc.fillRect(x - 1.5, yl - (m % 5 === 0 ? 54 : 38), 3, m % 5 === 0 ? 54 : 38);
        if (m % 5 === 0 || red) text(String(m), x, yl - 68, { size: 21, align: 'center', weight: 600, col: red ? RED : INK });
        const xh = X(m + 0.5);
        if (m < 25 && xh < xe + 2) { const rh = hi && d.half && m === d.main; sc.fillStyle = rh ? RED : INK; sc.fillRect(xh - 1.5, yl + 1, 3, 34); }
      }
      sc.restore();
      text('mm', 24, yl - 70, { size: 19, col: MUTE, weight: 500 });
      text('mezzi mm', 24, yl + 62, { size: 19, col: MUTE, weight: 500 });
      // il tamburo, con le tacche che girano: quelle lontane dalla linea si vedono di scorcio
      const tw = W - 16 - xe, tg = sc.createLinearGradient(0, yl - 160, 0, yl + 160);
      tg.addColorStop(0, '#9da3ab'); tg.addColorStop(0.5, '#eef0f2'); tg.addColorStop(1, '#9da3ab');
      sc.fillStyle = tg; sc.fillRect(xe, yl - 160, tw, 320);
      sc.fillStyle = 'rgba(42,47,54,0.25)'; sc.fillRect(xe, yl - 160, 2, 320);
      const f = (((d.sRead / 0.5) % 1) + 1) % 1 * P_DIV, Rp = 156;
      for (let j = Math.floor(f) - 14; j <= Math.floor(f) + 14; j++) {
        const a = ((j - f) * 2 * Math.PI) / P_DIV; if (Math.abs(a) > 1.45) continue;
        const kk = ((j % P_DIV) + P_DIV) % P_DIV, y = yl - Rp * Math.sin(a), red = hi && kk === d.k;
        const L = kk % 5 === 0 ? 64 : 40;
        sc.fillStyle = red ? RED : INK; sc.fillRect(xe, y - 1.5 * Math.cos(a) - 0.5, L, Math.max(1.2, 3 * Math.cos(a)));
        if (kk % 5 === 0 && Math.abs(a) < 1.2) text(String(kk), xe + 76, y, { size: Math.round(21 * Math.max(0.6, Math.cos(a))), weight: 600, col: red ? RED : INK });
      }
      if (hi) { sc.fillStyle = GOLD; sc.beginPath(); sc.moveTo(xe, yl - 86); sc.lineTo(xe - 8, yl - 100); sc.lineTo(xe + 8, yl - 100); sc.closePath(); sc.fill(); }
      if (d.quiz) text('millimetri, mezzo millimetro, tamburo', 16, 14, { size: 19, col: MUTE, weight: 500 });
      else if (d.help) text(`${d.main} mm${d.half ? ' + 0,5 mm' : ''} + ${d.k} × 0,01 mm = ${num(d.R, 2)} mm`, 16, 14, { size: 21, col: INK, weight: 600 });
      else text('un giro del tamburo = 0,5 mm, 50 tacche', 16, 14, { size: 19, col: MUTE, weight: 500 });
      sc.textBaseline = 'alphabetic';
    },

    /** La forcella: il campo di tolleranza, i due lati, l'esito. d: { D, i, n, P, NP, verdict, help, shafts } */
    drawGauge(d) {
      lastScale = null;
      const W = sch.width, Hh = sch.height;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, Hh);
      const a = 19.955, b = 20.025, x0 = 40, x1 = W - 40, X = (v) => x0 + ((v - a) / (b - a)) * (x1 - x0), y0 = 120, y1 = 236;
      sc.fillStyle = 'rgba(208,40,28,0.07)'; sc.fillRect(x0, y0, X(GAUGE.NP) - x0, y1 - y0); sc.fillRect(X(GAUGE.P), y0, x1 - X(GAUGE.P), y1 - y0);
      sc.fillStyle = 'rgba(29,122,82,0.14)'; sc.fillRect(X(GAUGE.NP), y0, X(GAUGE.P) - X(GAUGE.NP), y1 - y0);
      text('scarto', (x0 + X(GAUGE.NP)) / 2, y1 - 18, { size: 19, align: 'center', col: RED, weight: 600 });
      text('buono', (X(GAUGE.NP) + X(GAUGE.P)) / 2, y1 - 18, { size: 19, align: 'center', col: GREEN, weight: 600 });
      text('da riprendere', (X(GAUGE.P) + x1) / 2, y1 - 18, { size: 19, align: 'center', col: RED, weight: 600 });
      for (const [v, t, col] of [[GAUGE.NP, 'NP 19,979', RED], [GAUGE.P, 'P 20,000', INK]]) {
        sc.fillStyle = col; sc.fillRect(X(v) - 1.5, y0 - 14, 3, y1 - y0 + 14);
        text(t, X(v), y0 - 28, { size: 19, align: 'center', weight: 700, col });
      }
      // l'asse dei diametri
      sc.fillStyle = INK; sc.fillRect(x0, y1, x1 - x0, 2);
      for (let v = 19.96; v <= 20.0201; v += 0.01) { sc.fillRect(X(v) - 1, y1, 2, 8); text(num(v, 2), X(v), y1 + 24, { size: 17, align: 'center', col: MUTE, weight: 500 }); }
      text('diametro (mm)', x1, y1 + 50, { size: 17, align: 'right', col: MUTE, weight: 500 });
      // i diametri veri: la forcella non li dice, l'aiuto li mostra
      if (d.help) {
        d.shafts.forEach((s, i) => {
          if (s.verdict === null && i !== d.i) return;
          const x = Math.max(x0 + 4, Math.min(x1 - 4, X(s.D))), cur = i === d.i;
          sc.fillStyle = cur ? BLUE : 'rgba(42,47,54,0.45)'; sc.beginPath(); sc.arc(x, y0 + 30 + (i % 3) * 18, cur ? 8 : 5.5, 0, Math.PI * 2); sc.fill();
        });
        text(`albero ${d.i + 1}: ${num(d.D, 3)} mm (la forcella non lo misura)`, 16, 52, { size: 19, col: BLUE, weight: 600 });
      } else text('la forcella non misura: dice soltanto dentro o fuori', 16, 52, { size: 19, col: MUTE, weight: 500 });
      const yes = (v) => (v === null ? '—' : v ? 'entra' : 'non entra');
      const vt = { buono: 'buono', grande: 'troppo grande', piccolo: 'troppo piccolo' }[d.verdict] || 'da controllare';
      text(`albero ${d.i + 1} di ${d.n} · P ${yes(d.P)} · NP ${yes(d.NP)} → ${vt}`, 16, 14, { size: 21, col: d.verdict === 'buono' ? GREEN : d.verdict ? RED : INK, weight: 600 });
      text(`${GAUGE.name}: scostamenti 0 e −0,021 mm`, 16, Hh - 18, { size: 17, col: MUTE, weight: 500 });
      sc.textBaseline = 'alphabetic';
    },

    /** Grafico. series: [{x, y, color, width, dash}]; points: [{x, y, color, r}]; bars: [{x0, x1, y, color}]; bands: [{y0, y1, color}] */
    drawPlot({ series = [], points = [], bars = [], bands = [], X0, X1, Y0, Y1, xLabel, yLabel, legend, xDec, yDec, note, noY = false, xTicks = null }) {
      const W = plot.width, Hh = plot.height, padL = 92, padB = 40, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 18px ${MONO}`; pc.fillStyle = MUTE;
      const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 120))), ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 50)));
      const dec = (s) => (s < 0.01 ? 3 : s < 0.1 ? 2 : s < 1 ? 1 : 0);
      pc.save(); pc.beginPath(); pc.rect(padL, padT - 4, W - padL - padR, Hh - padT - padB + 4); pc.clip();
      for (const b of bands) { pc.fillStyle = b.color; pc.fillRect(padL, yOf(b.y1), W - padL - padR, yOf(b.y0) - yOf(b.y1)); }
      pc.restore();
      pc.textAlign = 'center';
      const xlw = pc.measureText(xLabel).width + 30;
      if (xTicks) for (const [x, t] of xTicks) pc.fillText(t, xOf(x), Hh - 12);
      else for (let x = Math.ceil(X0 / xs - 1e-9) * xs + 0; x <= X1 + 1e-9; x += xs) {
        const p = xOf(x); pc.strokeStyle = 'rgba(18,21,26,0.08)'; pc.beginPath(); pc.moveTo(p, padT); pc.lineTo(p, Hh - padB); pc.stroke();
        if (p < W - padR - xlw) pc.fillText(num(Math.abs(x) < 1e-9 ? 0 : x, xDec ?? dec(xs)), p, Hh - 12);
      }
      pc.textAlign = 'right';
      for (let y = Math.ceil(Y0 / ys - 1e-9) * ys; y <= Y1 + 1e-9; y += ys) {
        const p = yOf(y); pc.strokeStyle = 'rgba(18,21,26,0.08)'; pc.beginPath(); pc.moveTo(padL, p); pc.lineTo(W - padR, p); pc.stroke();
        if (!noY) pc.fillText(num(Math.abs(y) < 1e-9 ? 0 : y, yDec ?? dec(ys)), padL - 8, p + 6);
      }
      pc.textAlign = 'left'; pc.fillStyle = '#9aa1ab'; pc.fillText(yLabel, padL + 6, padT + 14);
      if (!xTicks) { pc.textAlign = 'right'; pc.fillText(xLabel, W - padR, Hh - 12); }
      if (legend) { let lx = W - padR - 8; pc.font = `500 17px ${MONO}`; for (const [t, col] of legend.slice().reverse()) { const tw = pc.measureText(t).width; pc.fillStyle = col; pc.fillText(t, lx, padT + 14); lx -= tw + 22; } }
      if (note) { pc.textAlign = 'center'; pc.font = `500 18px ${MONO}`; pc.fillStyle = MUTE; pc.fillText(note, (padL + W - padR) / 2, (padT + Hh - padB) / 2 + 6); }
      pc.save(); pc.beginPath(); pc.rect(padL, padT - 4, W - padL - padR, Hh - padT - padB + 4); pc.clip();
      for (const b of bars) { pc.fillStyle = b.color; const xa = xOf(b.x0), xb = xOf(b.x1); pc.fillRect(xa + 1, yOf(b.y), xb - xa - 2, yOf(0) - yOf(b.y)); }
      for (const s of series) {
        if (s.x.length < 2) continue;
        pc.strokeStyle = s.color; pc.lineWidth = s.width || 3; pc.setLineDash(s.dash || []); pc.lineJoin = 'round';
        pc.beginPath(); s.x.forEach((x, i) => (i ? pc.lineTo(xOf(x), yOf(s.y[i])) : pc.moveTo(xOf(x), yOf(s.y[i])))); pc.stroke(); pc.setLineDash([]);
      }
      for (const p of points) { pc.beginPath(); pc.arc(xOf(p.x), yOf(p.y), p.r || 6, 0, Math.PI * 2); pc.fillStyle = p.color; pc.fill(); }
      pc.restore();
      pc.strokeStyle = 'rgba(18,21,26,0.35)'; pc.beginPath(); pc.moveTo(padL - 0.5, padT); pc.lineTo(padL - 0.5, Hh - padB); pc.lineTo(W - padR, Hh - padB + 0.5); pc.stroke();
    },
  };
}
