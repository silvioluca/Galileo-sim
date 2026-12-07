// ui.js — pannello dei controlli, riquadro (lo schema dell'esperienza, il grafico), fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v);
/** Con il segno meno tipografico e il più esplicito. */
const sgn = (v, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), d);
export const fmt = { num, sgn };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
const RED = '#c62a1e', BLUE = '#2456b8', ORANGE = '#e67a12', INK = '#2a2f36', MUTE = '#6b7380', GOLD = '#d29a00';

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);
  const T = ctx.text;

  seg('exp', 'Esperienza', [['magnete', 'Bobina', 'un magnete entra ed esce da una bobina'], ['alternatore', 'Alternatore', 'una bobina gira fra i poli di un magnete'], ['tubo', 'Tubo', 'un magnete cade in un tubo di metallo']]);
  // 1
  toggle('osc', 'Avanti e indietro', 'il magnete va e viene all\'imbocco della bobina');
  slider('v', { range: () => [0.05, 1, 0.01], read: () => state.v, write: (v) => { state.v = v; }, label: () => 'Velocità', text: T.v });
  slider('d', { range: () => [-30, 17, 0.1], read: () => state.d * 100, write: (v) => { state.d = v / 100; }, label: () => 'Posizione del magnete', text: T.d });
  seg('mover', 'Si muove', [['magnet', 'il magnete'], ['coil', 'la bobina']]);
  toggle('flip', 'Magnete girato', 'il polo sud verso la bobina');
  seg('N', 'Spire della bobina', [[300, '300'], [600, '600'], [1200, '1200']]);
  // 2
  slider('f', { range: () => [0, 4, 0.05], read: () => state.f, write: (v) => { state.f = v; }, label: () => 'Giri al secondo', text: T.f });
  slider('theta', { range: () => [0, 360, 1], read: () => state.theta, write: (v) => { state.theta = v; }, label: () => 'Angolo fra la normale e il campo', text: T.theta, disabled: () => state.f > 0 });
  seg('N2', 'Spire della bobina', [[50, '50'], [100, '100'], [200, '200']]);
  seg('ring', 'Contatti', [['slip', 'Due anelli', 'tensione alternata'], ['comm', 'Commutatore', 'le spazzole si scambiano a ogni mezzo giro']]);
  // 3
  seg('obj', 'Che cosa cade', [['magnet', 'Magneti'], ['steel', 'Cilindri d\'acciaio']]);
  toggle('cut', 'Tubi in sezione', 'tolta la metà davanti del rame e dell\'alluminio');
  // osservare e vista
  toggle('induced', 'Correnti indotte (Lenz)', 'il loro verso e i poli che fanno nascere');
  toggle('vectors', 'Frecce', 'la velocità (giallo), il campo (blu), la normale');
  seg('range', 'Portata del galvanometro', [[0.3, '300 µA'], [1, '1 mA'], [3, '3 mA']]);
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
  for (const id of ['pause', 'note', 'clear', 'fullscreen', 'push', 'pull', 'through', 'drop', 'reset3']) $(`#${id}`).addEventListener('click', () => on(id));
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
  let clockTxt = '', kinds = '';

  const arrow = (x0, y0, x1, y1, col, w = 4) => {
    const L = Math.hypot(x1 - x0, y1 - y0); if (L < 3) return;
    const ux = (x1 - x0) / L, uy = (y1 - y0) / L, h = Math.min(14, L * 0.5);
    sc.strokeStyle = sc.fillStyle = col; sc.lineWidth = w; sc.beginPath(); sc.moveTo(x0, y0); sc.lineTo(x1 - ux * h * 0.8, y1 - uy * h * 0.8); sc.stroke();
    sc.beginPath(); sc.moveTo(x1, y1); sc.lineTo(x1 - ux * h - uy * h * 0.45, y1 - uy * h + ux * h * 0.45); sc.lineTo(x1 - ux * h + uy * h * 0.45, y1 - uy * h - ux * h * 0.45); sc.closePath(); sc.fill();
  };
  const text = (t, x, y, { size = 21, col = INK, align = 'left', weight = 600 } = {}) => { sc.font = `${weight} ${size}px ${MONO}`; sc.fillStyle = col; sc.textAlign = align; sc.textBaseline = 'middle'; sc.fillText(t, x, y); };
  /** Un conduttore visto in sezione: ⊙ corrente verso di noi, ⊗ via da noi, cerchio vuoto senza corrente. */
  const wire = (x, y, r, dir, col) => {
    sc.fillStyle = '#ffffff'; sc.strokeStyle = col; sc.lineWidth = 2; sc.beginPath(); sc.arc(x, y, r, 0, Math.PI * 2); sc.fill(); sc.stroke();
    sc.fillStyle = sc.strokeStyle = col;
    if (dir > 0) { sc.beginPath(); sc.arc(x, y, r * 0.32, 0, Math.PI * 2); sc.fill(); } else if (dir < 0) { const k = r * 0.55; sc.lineWidth = 2; sc.beginPath(); sc.moveTo(x - k, y - k); sc.lineTo(x + k, y + k); sc.moveTo(x - k, y + k); sc.lineTo(x + k, y - k); sc.stroke(); }
  };
  const clear = () => { sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, sch.width, sch.height); };
  const pole = (x, y, t, col, size = 30) => { sc.font = `800 ${size}px ${MONO}`; sc.lineWidth = 6; sc.strokeStyle = '#f7f7f5'; sc.textAlign = 'center'; sc.textBaseline = 'middle'; sc.strokeText(t, x, y); sc.fillStyle = col; sc.fillText(t, x, y); };

  return {
    refresh,
    sync() {
      const ex = state.exp;
      document.querySelectorAll('[data-exp]').forEach((e) => { e.hidden = !e.dataset.exp.split(' ').includes(ex); });
      chips($('#views'), ctx.views(), 'view');
      $('#live-title').textContent = { magnete: 'Il magnete e la bobina', alternatore: 'L\'alternatore', tubo: 'Il magnete nel tubo' }[ex];
      const list = { magnete: [['trace', 'ε e flusso nel tempo'], ['peak', 'picco e velocità']], alternatore: [['trace', 'ε e flusso nel tempo'], ['peak', 'picco e frequenza']], tubo: [['z', 'discesa nel tempo'], ['v', 'velocità nel tempo']] }[ex];
      const key = list.map((x) => x[0]).join();
      if (key !== kinds) {
        kinds = key; const host = $('#plot-kind'); host.innerHTML = '';
        for (const [k, t] of list) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; b.addEventListener('click', () => { state.plotKind = k; on('plotKind'); }); host.appendChild(b); }
      }
      if (!list.some((x) => x[0] === state.plotKind)) state.plotKind = list[0][0];
      document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind));
    },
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
     * 1. Il magnete e la bobina visti di fianco, lungo l'asse. d: { d, flip, a1, iN, vel, mover, eps, lam, i, unitI, v, near }
     */
    drawMagnet(d) {
      clear();
      const k = 1100, cx = 285, cy = 196, X = (x) => cx + x * k;
      sc.setLineDash([6, 6]); sc.strokeStyle = 'rgba(42,47,54,0.3)'; sc.lineWidth = 1.5; sc.beginPath(); sc.moveTo(16, cy); sc.lineTo(470, cy); sc.stroke(); sc.setLineDash([]);
      // la bobina: le spire in sezione sopra e sotto l'asse, con il verso della corrente indotta
      const a0 = 0.0185 * k, a1 = d.a1 * k, hl = 0.03 * k, on = Math.abs(d.iN) > 0.02, col = on ? ORANGE : '#9aa1ab';
      sc.fillStyle = 'rgba(42,47,54,0.12)'; sc.fillRect(cx - hl - 5, cy - a1 - 26, 5, 2 * a1 + 52); sc.fillRect(cx + hl, cy - a1 - 26, 5, 2 * a1 + 52);
      sc.fillStyle = 'rgba(199,123,79,0.16)'; sc.fillRect(cx - hl, cy - a1, 2 * hl, a1 - a0); sc.fillRect(cx - hl, cy + a0, 2 * hl, a1 - a0);
      const nl = Math.max(1, Math.floor((a1 - a0) / 13)), nw = 4, rw = Math.min(6.5, (a1 - a0) / (2 * nl) + 1);
      for (let r = 0; r < nl; r++) for (let j = 0; j < nw; j++) {
        const x = cx - hl + ((j + 0.5) / nw) * 2 * hl, y = a0 + ((r + 0.5) / nl) * (a1 - a0);
        wire(x, cy - y, rw, on ? Math.sign(d.iN) : 0, col); wire(x, cy + y, rw, on ? -Math.sign(d.iN) : 0, col);
      }
      // il magnete
      const xm = X(d.d), hm = 0.05 * k, b = 0.009 * k, nRight = !d.flip;
      sc.fillStyle = nRight ? BLUE : RED; sc.fillRect(xm - hm, cy - b, hm, 2 * b);
      sc.fillStyle = nRight ? RED : BLUE; sc.fillRect(xm, cy - b, hm, 2 * b);
      text(nRight ? 'S' : 'N', xm - hm / 2, cy + 1, { size: 17, col: '#ffffff', align: 'center', weight: 800 });
      text(nRight ? 'N' : 'S', xm + hm / 2, cy + 1, { size: 17, col: '#ffffff', align: 'center', weight: 800 });
      sc.strokeStyle = 'rgba(158,163,170,0.9)'; sc.lineWidth = 4; sc.beginPath(); sc.moveTo(xm - hm, cy); sc.lineTo(Math.max(12, xm - hm - 0.2 * k), cy); sc.stroke();
      // i poli indotti della bobina e il loro campo
      if (on) {
        const s = Math.sign(d.iN);
        pole(cx + s * (hl + 22), cy - a1 - 36, 'N', RED); pole(cx - s * (hl + 22), cy - a1 - 36, 'S', BLUE);
        arrow(cx - s * 22, cy - a1 - 36, cx + s * 22, cy - a1 - 36, '#8a3fd1', 3);
      }
      // la velocità
      if (Math.abs(d.vel) > 0.01) {
        const L = Math.sign(d.vel) * Math.min(90, 20 + Math.abs(d.vel) * 90), x0 = d.mover === 'coil' ? cx : xm, y0 = d.mover === 'coil' ? cy + a1 + 30 : cy + b + 26;
        arrow(x0 - L / 2, y0, x0 + L / 2, y0, GOLD, 4);
      }
      text(`d = ${sgn(d.d * 100, 1)} cm`, 18, 28, { size: 19, col: MUTE, weight: 500 });
      text(d.mover === 'coil' ? 'si muove la bobina' : 'si muove il magnete', 18, 56, { size: 19, col: MUTE, weight: 500 });
      // le formule
      const x0 = 492;
      text('ε = − dΦ/dt', x0, 34, { size: 28, weight: 700 });
      text(`NΦ = ${sgn(d.lam * 1000, 1)} mWb`, x0, 80, { col: BLUE });
      text(`v  = ${sgn(d.vel, 2)} m/s`, x0, 110, { col: GOLD });
      text(`ε  = ${Math.abs(d.eps) < 1 ? `${sgn(d.eps * 1000, 0)} mV` : `${sgn(d.eps, 2)} V`}`, x0, 140, { col: RED });
      text(`i  = ${d.unitI}`, x0, 170, { col: ORANGE });
      const lenz = !on ? ['flusso costante:', 'nessuna corrente'] : d.near ? ['si avvicina: la bobina', 'lo respinge (Lenz)'] : ['si allontana: la bobina', 'lo trattiene (Lenz)'];
      text(lenz[0], x0, 226, { size: 19, col: MUTE, weight: 500 }); text(lenz[1], x0, 252, { size: 19, col: MUTE, weight: 500 });
      if (on) text('⊙ ⊗ corrente nelle spire', 18, sch.height - 18, { size: 19, col: ORANGE, weight: 500 });
      sc.textBaseline = 'alphabetic';
    },

    /** 2. L'alternatore visto lungo l'asse. d: { theta, eps, eN, lam, N, peak, f, ring, w } */
    drawGen(d) {
      clear();
      const cx = 200, cy = 190, k = 2400;
      // i poli
      sc.fillStyle = RED; sc.fillRect(cx - 0.055 * k, cy - 0.04 * k, 0.02 * k, 0.08 * k);
      sc.fillStyle = BLUE; sc.fillRect(cx + 0.035 * k, cy - 0.04 * k, 0.02 * k, 0.08 * k);
      text('N', cx - 0.045 * k, cy, { size: 26, col: '#ffffff', align: 'center', weight: 800 });
      text('S', cx + 0.045 * k, cy, { size: 26, col: '#ffffff', align: 'center', weight: 800 });
      for (const y of [-60, -20, 20, 60]) arrow(cx - 0.033 * k, cy + y, cx + 0.033 * k, cy + y, 'rgba(42,86,184,0.4)', 2);
      // la bobina: un segmento, con i due lati in sezione
      const th = d.theta, ux = -Math.sin(th), uy = Math.cos(th), h = (0.025 * k);
      sc.strokeStyle = '#b26a3c'; sc.lineWidth = 6; sc.beginPath(); sc.moveTo(cx - ux * h, cy - uy * h); sc.lineTo(cx + ux * h, cy + uy * h); sc.stroke();
      const on = Math.abs(d.eN) > 0.03, s = Math.sign(d.eps);
      // il lato in (sin θ, −cos θ): corrente via da noi (⊗) quando ε > 0
      const px = Math.sin(th), py = -Math.cos(th);
      wire(cx + px * h, cy - py * h, 11, on ? -s : 0, on ? ORANGE : '#9aa1ab');
      wire(cx - px * h, cy + py * h, 11, on ? s : 0, on ? ORANGE : '#9aa1ab');
      sc.fillStyle = INK; sc.beginPath(); sc.arc(cx, cy, 4, 0, Math.PI * 2); sc.fill();
      arrow(cx, cy, cx + Math.cos(th) * 70, cy - Math.sin(th) * 70, GOLD, 4);
      text('n', cx + Math.cos(th) * 88, cy - Math.sin(th) * 88, { size: 21, col: GOLD, align: 'center', weight: 700 });
      sc.strokeStyle = GOLD; sc.lineWidth = 2; sc.beginPath(); sc.arc(cx, cy, 30, -th, 0, th < 0); sc.stroke();
      text('B', cx + 0.033 * k - 4, cy - 82, { size: 21, col: BLUE, align: 'right', weight: 700 });
      // le formule
      const x0 = 420;
      text('Φ = N B S cos θ', x0, 34, { size: 24, weight: 700 });
      text('ε = N B S ω sin θ', x0, 66, { size: 24, weight: 700 });
      text(`θ  = ${num(((th * 180) / Math.PI) % 360, 0)}°`, x0, 112, { col: GOLD });
      text(`NΦ = ${sgn(d.lam * 1000, 2)} mWb`, x0, 142, { col: BLUE });
      text(`ε  = ${sgn(d.eps * 1000, 0)} mV`, x0, 172, { col: RED });
      text(`picco N B S ω = ${num(d.peak * 1000, 0)} mV`, x0, 210, { size: 19, col: MUTE, weight: 500 });
      text(d.ring === 'comm' ? 'commutatore: |ε|, sempre positiva' : 'anelli: ε alternata', x0, 240, { size: 19, col: MUTE, weight: 500 });
      text(`f = ${num(d.f, 2)} giri/s`, x0, 270, { size: 19, col: MUTE, weight: 500 });
      text('visto lungo l\'asse', 18, sch.height - 18, { size: 19, col: MUTE, weight: 500 });
      sc.textBaseline = 'alphabetic';
    },

    /** 3. I tre tubi di fianco. d: { zs: [], obj, v: [], t: [], rings: [[{u, I}]], L, cut } */
    drawTubes(d) {
      clear();
      const y0 = 50, k = 260 / d.L, xs = [62, 182, 302], names = ['rame', 'alluminio', 'plexiglas'], cols = ['#c77b4f', '#a9aeb5', 'rgba(150,190,230,0.55)'];
      xs.forEach((x, i) => {
        sc.fillStyle = cols[i]; sc.fillRect(x - 15, y0, 6, d.L * k); sc.fillRect(x + 9, y0, 6, d.L * k);
        text(names[i], x, sch.height - 14, { size: 19, col: MUTE, align: 'center', weight: 500 });
        const z = d.zs[i], ym = y0 - z * k, hm = 9;
        if (ym < y0 + d.L * k + 40) {
          if (d.obj === 'magnet') { sc.fillStyle = '#b8bcc2'; sc.fillRect(x - 8, ym - hm, 16, hm); sc.fillStyle = RED; sc.fillRect(x - 8, ym, 16, hm); } else { sc.fillStyle = '#62666d'; sc.fillRect(x - 8, ym - hm, 16, 2 * hm); }
        }
        // le correnti indotte: ⊙ ⊗ sui due lati del tubo, sopra e sotto il magnete
        if (i < 2 && d.rings && d.rings[i]) for (const q of d.rings[i]) {
          if (!q || Math.abs(q.I) < 0.02) continue;
          const yr = ym - q.u * k * 1.6; if (yr < y0 || yr > y0 + d.L * k) continue;
          // I > 0: la corrente gira in senso orario vista dall'alto; sul fianco sinistro va via da noi
          wire(x - 12, yr, 7, -Math.sign(q.I), ORANGE); wire(x + 12, yr, 7, Math.sign(q.I), ORANGE);
        }
      });
      const x0 = 420;
      text('F = k v', x0, 34, { size: 26, weight: 700 });
      text('v limite = m g / k', x0, 66, { size: 22, weight: 600 });
      ['rame', 'alluminio', 'plexiglas'].forEach((n, i) => {
        text(`${n.padEnd(9)} ${d.t[i] !== null ? `${num(d.t[i], 2)} s` : d.zs[i] < 0 && d.running ? `${num(d.v[i] * 100, 1)} cm/s` : '—'}`, x0, 112 + i * 30, { col: i === 0 ? '#a0562c' : i === 1 ? '#5b626c' : '#3f7bb8' });
      });
      const note = d.obj === 'magnet' ? ['la corrente sotto il', 'magnete lo respinge,', 'quella sopra lo trattiene'] : ['l\'acciaio non è', 'magnetizzato: niente', 'correnti, cade libero'];
      note.forEach((t, i) => text(t, x0, 218 + i * 26, { size: 19, col: MUTE, weight: 500 }));
      if (d.obj === 'magnet') text('⊙ ⊗ correnti nel tubo', x0, 310, { size: 19, col: ORANGE, weight: 500 });
      sc.textBaseline = 'alphabetic';
    },

    /** Grafico. series: [{x, y, color, width, dash, axis}]; points: [{x, y, color, r, ring}]; y2: { Y0, Y1, label, color } */
    drawPlot({ series = [], points = [], X0, X1, Y0, Y1, xLabel, yLabel, legend, y2 }) {
      const W = plot.width, Hh = plot.height, padL = 70, padB = 40, padT = 18, padR = y2 ? 70 : 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      const y2Of = y2 ? (y) => Hh - padB - ((y - y2.Y0) / (y2.Y1 - y2.Y0)) * (Hh - padT - padB) : null;
      pc.font = `500 18px ${MONO}`; pc.fillStyle = MUTE;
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
      if (y2) {
        const s2 = niceStep((y2.Y1 - y2.Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
        pc.textAlign = 'left'; pc.fillStyle = y2.color;
        for (let y = Math.ceil(y2.Y0 / s2) * s2; y <= y2.Y1 + 1e-9; y += s2) pc.fillText(num(Math.abs(y) < s2 / 2 ? 0 : y, dec(s2)), W - padR + 8, y2Of(y) + 6);
      }
      pc.textAlign = 'left'; pc.fillStyle = '#9aa1ab'; pc.fillText(yLabel, padL + 6, padT + 14);
      pc.textAlign = 'right'; pc.fillText(xLabel, W - padR, Hh - 12);
      if (legend) { let lx = W - padR - 8; pc.font = `500 17px ${MONO}`; for (const [t, col] of legend.slice().reverse()) { const tw = pc.measureText(t).width; pc.fillStyle = col; pc.fillText(t, lx, padT + 14); lx -= tw + 22; } }
      pc.save(); pc.beginPath(); pc.rect(padL, padT - 4, W - padL - padR, Hh - padT - padB + 4); pc.clip();
      for (const s of series) {
        if (s.x.length < 2) continue;
        const yf = s.axis === 2 && y2Of ? y2Of : yOf;
        pc.strokeStyle = s.color; pc.lineWidth = s.width || 3; pc.setLineDash(s.dash || []); pc.lineJoin = 'round';
        pc.beginPath(); let pen = false;
        for (let i = 0; i < s.x.length; i++) { if (!isFinite(s.y[i])) { pen = false; continue; } const x = xOf(s.x[i]), y = yf(s.y[i]); if (pen) pc.lineTo(x, y); else pc.moveTo(x, y); pen = true; }
        pc.stroke(); pc.setLineDash([]);
      }
      for (const p of points) { pc.beginPath(); pc.arc(xOf(p.x), yOf(p.y), p.r || 6, 0, Math.PI * 2); pc.fillStyle = p.color; pc.fill(); if (p.ring) { pc.strokeStyle = p.ring; pc.lineWidth = 2.5; pc.stroke(); } }
      pc.restore();
      pc.strokeStyle = 'rgba(18,21,26,0.35)'; pc.beginPath(); pc.moveTo(padL - 0.5, padT); pc.lineTo(padL - 0.5, Hh - padB); pc.stroke();
      if (y2) { pc.beginPath(); pc.moveTo(W - padR + 0.5, padT); pc.lineTo(W - padR + 0.5, Hh - padB); pc.stroke(); }
    },
  };
}
