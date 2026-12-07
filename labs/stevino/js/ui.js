// ui.js — pannello dei controlli, riquadro (lo schema dell'esperienza, il grafico), fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v).replace('-', '−');
export const fmt = { num };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
const ink = '#2a2f36', mute = '#5d6570', blue = '#2c67dc', red = '#c9301c';
const KINDS = {
  probe: [['ph', 'p e profondità', 'La pressione letta in funzione della profondità'], ['pt', 'p(t)', 'La pressione sulla capsula in funzione del tempo']],
  forms: [['lt', 'i livelli nel tempo', 'Il livello in ogni vaso']],
  utube: [['hh', 'le due altezze', 'Le altezze dei due liquidi sopra la superficie di separazione']],
  paradox: [['fw', 'forze e altezza', 'La forza sul fondo, uguale per tutti, e il peso del liquido di ogni vaso']],
  baro: [['za', 'colonna e quota', 'L\'altezza della colonna di mercurio in funzione della quota']],
};
const TITLES = { probe: 'La sonda', forms: 'I vasi comunicanti', utube: 'Il tubo a U', paradox: 'Il paradosso', baro: 'Il barometro' };

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);
  const T = ctx.text, L = ctx.liquids, opt = (keys) => keys.map((k) => [k, L[k].name, `${L[k].rho >= 10000 ? num(L[k].rho, 0) : L[k].rho} kg/m³`]);
  const deg = (v) => `${num(v, 0)}°`;

  seg('exp', '', [['probe', 'Sonda', 'la pressione a varie profondità'], ['vessels', 'Vasi', 'i vasi comunicanti e il tubo a U'], ['paradox', 'Paradosso', 'vasi diversi con il fondo uguale'], ['baro', 'Barometro', 'il peso dell\'aria']], 2);
  seg('liquid', 'Liquido', opt(['alcohol', 'oil', 'water', 'salt', 'glycerol']), 2);
  slider('depth', { range: () => [2, 45, 0.5], read: () => state.depth, write: (v) => { state.depth = v; }, label: () => 'Profondità', text: () => `${num(state.depth, 1)} cm` });
  slider('dir', { range: () => [0, 360, 5], read: () => state.dir, write: (v) => { state.dir = v; }, label: () => 'Verso della membrana', text: T.dir });
  seg('tank', 'Vasca', [['wide', 'Larga', 'diametro 21 cm: 17 litri'], ['narrow', 'Stretta', 'diametro 8 cm: meno di 3 litri']]);
  slider('oil', { range: () => [0, 30, 1], read: () => state.oil, write: (v) => { state.oil = v; }, label: () => 'Strato d\'olio in superficie', text: T.oil, disabled: () => !ctx.canFloat() });
  seg('vkind', 'Apparato', [['forms', 'Cinque vasi', 'vasi di forme diverse sullo stesso tubo'], ['utube', 'Tubo a U', 'due liquidi che non si mescolano']]);
  slider('vol', { range: () => [0.2, 2.6, 0.05], read: () => state.vol, write: (v) => { state.vol = v; }, label: () => 'Acqua in tutto', text: () => `${num(state.vol, 2)} L` });
  seg('base', 'Liquido sul fondo', opt(['water', 'mercury']));
  seg('top', 'Versato a destra', opt(['oil', 'kero', 'water', 'glycerol']), 2);
  slider('h2', { range: () => [0, 30, 0.5], read: () => state.h2, write: (v) => { state.h2 = v; }, label: () => 'Altezza versata', text: () => `${num(state.h2, 1)} cm` });
  seg('pliq', 'Liquido', opt(['alcohol', 'oil', 'water', 'salt', 'glycerol']), 2);
  slider('level', { range: () => [0, 30, 0.5], read: () => state.level, write: (v) => { state.level = v; }, label: () => 'Altezza del liquido', text: () => `${num(state.level, 1)} cm` });
  seg('sel', 'Vaso da osservare', ctx.vases.map((v, i) => [i, v.name]), 2);
  slider('alt', { range: () => [0, 9000, 5], read: () => state.alt, write: (v) => { state.alt = v; }, label: () => 'Quota', text: T.alt });
  slider('tilt', { range: () => [0, 60, 1], read: () => state.tilt, write: (v) => { state.tilt = v; }, label: () => 'Inclinazione del terzo tubo', text: () => deg(state.tilt) });
  toggle('arrows', 'Frecce della pressione', 'lunghe quanto la pressione, perpendicolari alle pareti');
  toggle('plane', 'Piano orizzontale', 'taglia tutti i vasi al livello dell\'imbuto');
  toggle('outline', 'Contorno', 'evidenzia ciò che si muove');
  toggle('labels', 'Etichette');
  seg('quality', 'Qualità di calcolo', [['low', 'Fluida'], ['medium', 'Bilanciata'], ['high', 'Massima']]);

  const vHost = $('#valves');
  ctx.forms.forEach((f, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn'; b.textContent = f.name; b.title = `Apri o chiudi il rubinetto: ${f.name.toLowerCase()}`;
    b.addEventListener('click', () => on('valve', i)); vHost.appendChild(b);
  });
  $('#vopen').addEventListener('click', () => on('valves', 1));
  $('#vclose').addEventListener('click', () => on('valves', 0));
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
  for (const id of ['pause', 'note', 'clear', 'fullscreen']) $(`#${id}`).addEventListener('click', () => on(id));
  const setPanel = (show) => { $('#panel').classList.toggle('collapsed', !show); document.body.classList.toggle('panel-off', !show); on('layout'); };
  $('#hide-panel').addEventListener('click', () => setPanel($('#panel').classList.contains('collapsed')));
  $('#panel-toggle').addEventListener('click', () => setPanel(true));
  $('#scrim').addEventListener('click', () => setPanel(false));

  const plot = $('#plot'), pc = plot.getContext('2d');
  const sch = $('#schema'), sc = sch.getContext('2d');
  let clockTxt = '', kinds = '';
  const clear = () => { sc.setTransform(1, 0, 0, 1, 0, 0); sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, sch.width, sch.height); };
  const text = (t, x, y, { size = 22, col = ink, align = 'left', weight = 600 } = {}) => { sc.font = `${weight} ${size}px ${MONO}`; sc.fillStyle = col; sc.textAlign = align; sc.textBaseline = 'middle'; sc.fillText(t, x, y); };
  const line = (pts, col, w = 3, dash = []) => { sc.strokeStyle = col; sc.lineWidth = w; sc.lineJoin = 'round'; sc.setLineDash(dash); sc.beginPath(); pts.forEach(([x, y], i) => (i ? sc.lineTo(x, y) : sc.moveTo(x, y))); sc.stroke(); sc.setLineDash([]); };
  const arrow = (x0, y0, x1, y1, col, w = 4) => {
    const l = Math.hypot(x1 - x0, y1 - y0); if (l < 2) return;
    const ux = (x1 - x0) / l, uy = (y1 - y0) / l, h = Math.min(14, l * 0.6);
    line([[x0, y0], [x1 - ux * h * 0.8, y1 - uy * h * 0.8]], col, w);
    sc.fillStyle = col; sc.beginPath(); sc.moveTo(x1, y1); sc.lineTo(x1 - ux * h - uy * h * 0.45, y1 - uy * h + ux * h * 0.45); sc.lineTo(x1 - ux * h + uy * h * 0.45, y1 - uy * h - ux * h * 0.45); sc.closePath(); sc.fill();
  };
  /** Quota verticale fra y0 e y1, con la scritta accanto. */
  const dim = (x, y0, y1, label, col, side = 1) => {
    if (Math.abs(y1 - y0) < 3) return;
    line([[x, y0], [x, y1]], col, 2); for (const y of [y0, y1]) line([[x - 7, y], [x + 7, y]], col, 2);
    text(label, x + side * 12, (y0 + y1) / 2, { col, align: side > 0 ? 'left' : 'right', size: 22, weight: 700 });
  };
  const fillOf = (k) => { const c = L[k].color, v = parseInt(c.slice(1), 16); return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${Math.max(0.55, L[k].alpha)})`; };
  /** Il profilo di un vaso con centro cx e fondo a yb, k pixel per metro: il liquido fino a h e le pareti. */
  const vessel = (v, cx, yb, k, h, key) => {
    const side = (s, top) => { const p = [], n = 50; for (let i = 0; i <= n; i++) { const y = (top * i) / n; p.push([cx + s * v.r(y) * k, yb - y * k]); } return p; };
    if (h > 1e-4) { const a = side(-1, h), b = side(1, h).reverse(); sc.fillStyle = fillOf(key); sc.beginPath(); a.concat(b).forEach(([x, y], i) => (i ? sc.lineTo(x, y) : sc.moveTo(x, y))); sc.closePath(); sc.fill(); line([a.at(-1), b[0]], L[key].ink, 2.5); }
    for (const s of [-1, 1]) line(side(s, v.H), ink, 2.5);
  };

  return {
    refresh,
    sync() {
      const m = ctx.mode();
      document.querySelectorAll('[data-only]').forEach((el) => { el.hidden = !el.dataset.only.split(' ').includes(m); });
      vHost.querySelectorAll('button').forEach((b, i) => { b.classList.toggle('on', !!state.valves[i]); b.setAttribute('aria-pressed', !!state.valves[i]); });
      const keys = ['oil', 'kero', 'water', 'glycerol'];
      document.querySelectorAll('[data-ctl="top"] .seg button').forEach((b, i) => { b.hidden = !ctx.tops().includes(keys[i]); });
      chips($('#views'), ctx.views(), 'view');
      $('#live-title').textContent = TITLES[m];
      $('#note').hidden = m === 'forms';
      $('#clear').hidden = m === 'forms';
      const list = KINDS[m];
      if (kinds !== m) {
        kinds = m; const host = $('#plot-kind'); host.innerHTML = '';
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
    setPause(label) { const b = $('#pause'); if (b.textContent !== label) b.textContent = label; b.classList.toggle('on', label !== 'Pausa'); },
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

    /** d: { layers: [{key, t}], D (profondità della vasca), R, h, dir, p, gauge(h), dh } */
    drawProbe(d) {
      clear();
      const x0 = 70, y0 = 40, k = 240 / d.D, w = Math.max(90, d.R * 2 * 900), x1 = x0 + w, yc = y0 + d.h * k;
      let y = y0;
      for (const l of d.layers) { sc.fillStyle = fillOf(l.key); sc.fillRect(x0, y, w, l.t * k); line([[x0, y], [x1, y]], L[l.key].ink, 2.5); y += l.t * k; }
      line([[x0, y0 - 16], [x0, y], [x1, y], [x1, y0 - 16]], ink, 3);
      // la pressione sulla parete, che cresce con la profondità
      for (let i = 1; i <= 9; i++) { const h = i * 0.05; arrow(x1 + 2, y0 + h * k, x1 + 4 + d.gauge(h) * 0.0115, y0 + h * k, 'rgba(44,103,220,0.75)', 2.5); }
      const cx = (x0 + x1) / 2, a = (d.dir * Math.PI) / 180, nx = Math.sin(a), ny = -Math.cos(a);
      line([[cx - ny * 17, yc + nx * 17], [cx + ny * 17, yc - nx * 17]], red, 5);
      line([[cx - ny * 17, yc + nx * 17], [cx - ny * 10 - nx * 18, yc + nx * 10 - ny * 18], [cx + ny * 10 - nx * 18, yc - nx * 10 - ny * 18], [cx + ny * 17, yc - nx * 17]], '#9a7a2c', 3);
      dim(x0 - 22, y0, yc, '', red);
      text('h', x0 - 36, (y0 + yc) / 2, { col: red, align: 'right', size: 26, weight: 700 });
      // il manometro
      const mx = 408, mk = 240 / 0.66, mz = 160, l = mz + (d.dh / 2) * mk, r = mz - (d.dh / 2) * mk;
      sc.strokeStyle = 'rgba(42,47,54,0.35)'; sc.lineWidth = 17; sc.beginPath(); sc.moveTo(mx, 26); sc.lineTo(mx, 268); sc.arc(mx + 26, 268, 26, Math.PI, 0, true); sc.lineTo(mx + 52, 26); sc.stroke();
      sc.strokeStyle = '#cf3a26'; sc.lineWidth = 11; sc.beginPath(); sc.moveTo(mx, l); sc.lineTo(mx, 268); sc.arc(mx + 26, 268, 26, Math.PI, 0, true); sc.lineTo(mx + 52, r); sc.stroke();
      line([[mx + 2, l], [mx + 82, l]], red, 1.5, [5, 4]);
      dim(mx + 76, r, l, 'Δh', red);
      const tx = 546;
      text(d.layers.length > 1 ? 'p = Σ ρ g Δh' : 'p = ρ g h', tx, 44, { size: d.layers.length > 1 ? 27 : 30, weight: 700 });
      text(`h  = ${num(d.h * 100, 1)} cm`, tx, 100, { col: red });
      text(`Δh = ${num(d.dh * 100, 1)} cm`, tx, 138, { col: red });
      text('letta al', tx, 190, { col: mute }); text('manometro', tx, 218, { col: mute });
      text(`${num(d.p / 1000, 2)} kPa`, tx, 262, { size: 30, weight: 700, col: blue });
      sc.textBaseline = 'alphabetic';
    },

    /** d: { levels, open } */
    drawForms(d) {
      clear();
      const k = 590, dx = 100, x0 = 70, yb = 248, hs = d.levels;
      line([[x0 - 30, yb - hs[0] * k], [x0 + 4 * dx + 40, yb - hs[0] * k]], red, 2, [7, 6]);
      line([[x0 - 14, yb + 32], [x0 + 4 * dx + 14, yb + 32]], fillOf('water').replace(/[\d.]+\)$/, '0.9)'), 14);
      ctx.forms.forEach((f, i) => {
        const x = x0 + i * dx, open = d.open[i] > 0.5;
        line([[x, yb], [x, yb + 26]], open ? '#5fb0e0' : '#9aa1ab', 8);
        line(open ? [[x, yb + 4], [x, yb + 22]] : [[x - 11, yb + 13], [x + 11, yb + 13]], red, 5);
        vessel(f, x, yb, k, hs[i], 'water');
      });
      const tx = 556;
      text('livelli (cm)', tx, 34, { col: mute });
      ctx.forms.forEach((f, i) => { text(f.name.toLowerCase(), tx, 82 + i * 44, {}); text(num(hs[i] * 100, 1), 752, 82 + i * 44, { align: 'right', weight: 700 }); });
      sc.textBaseline = 'alphabetic';
    },

    /** d: { base, top, x, h1, h2, hb, arm, R, rho (densità ricavata) } */
    drawUTube(d) {
      clear();
      const k = 400, cx = 170, yb = 262, dx = 62, yi = yb - (d.hb - d.x) * k, yl = yb - (d.hb + d.x) * k, yt = yi - d.h2 * k, w = 20;
      const U = (a, b, col, lw) => { sc.strokeStyle = col; sc.lineWidth = lw; sc.lineCap = 'butt'; sc.beginPath(); sc.moveTo(cx - dx, a); sc.lineTo(cx - dx, yb); sc.ellipse(cx, yb, dx, 32, 0, Math.PI, 0, true); sc.lineTo(cx + dx, b); sc.stroke(); };
      U(28, 28, ink, w + 6); U(26, 26, '#f7f7f5', w); U(yl, yi, L[d.base].color, w);
      line([[cx + dx, yi], [cx + dx, yt]], L[d.top].color, w);
      line([[cx - dx - 64, yi], [cx + dx + 64, yi]], ink, 2, [7, 6]);
      if (d.h2 > 0.004) {
        dim(cx - dx - 34, yl, yi, '', L[d.base].ink); text('h₁', cx - dx - 48, Math.min((yl + yi) / 2, yi - 12), { col: L[d.base].ink, align: 'right', size: 26, weight: 700 });
        dim(cx + dx + 34, yt, yi, '', L[d.top].ink); text('h₂', cx + dx + 48, (yt + yi) / 2, { col: L[d.top].ink, size: 26, weight: 700 });
      }
      const tx = 400, r1 = L[d.base].rho;
      text('ρ₁ h₁ = ρ₂ h₂', tx, 44, { size: 30, weight: 700 });
      text(`h₁ = ${num(d.h1 * 100, 1)} cm`, tx, 98, { col: L[d.base].ink }); text(`ρ₁ = ${num(r1, 0)} kg/m³`, tx, 130, { col: L[d.base].ink });
      text(`h₂ = ${num(d.h2 * 100, 1)} cm`, tx, 176, { col: L[d.top].ink });
      text('ρ₂ = ρ₁ h₁ / h₂ =', tx, 226, { col: mute });
      text(isFinite(d.rho) ? `${num(d.rho, 0)} kg/m³` : '—', tx, 266, { size: 30, weight: 700, col: L[d.top].ink });
      sc.textBaseline = 'alphabetic';
    },

    /** Il vaso scelto con le forze, e i quattro vasi a confronto. d: { sel, h, key, list: [{F, W, wall}] } */
    drawParadox(d) {
      clear();
      const v = ctx.vases[d.sel], f = d.list[d.sel], cx = 130, yb = 236, k = 650;
      vessel(v, cx, yb, k, d.h, d.key);
      line([[cx - v.r(0) * k, yb], [cx + v.r(0) * k, yb]], red, 6);
      const len = (x) => Math.min(58, 8 + Math.abs(x) * 2.2);
      if (d.h > 0.005) {
        arrow(cx, yb + 6, cx, yb + 6 + Math.min(44, len(f.F)), red, 5); text('F', cx + 16, yb + 30, { col: red, size: 26, weight: 700 });
        // la spinta verticale delle pareti sul liquido: in su nel vaso svasato, in giù in quelli che si stringono
        if (Math.abs(f.wall) > 0.05) for (const s of [-1, 1]) {
          const y = v.r(0.2) > v.r(0) ? 0.5 * d.h : Math.min(0.09, d.h * 0.8), xw = cx + s * (v.r(y) * k + 22), yy = yb - y * k, l = len(f.wall);
          arrow(xw, f.wall < 0 ? yy + l / 2 : yy - l / 2, xw, f.wall < 0 ? yy - l / 2 : yy + l / 2, blue, 4);
        }
      }
      const tx = 284, top = Math.max(1, ...d.list.map((q) => Math.max(q.W, q.F))), bw = 226, bx = tx + 150;
      text('peso del liquido', tx, 28, { col: mute }); text('F sul fondo', 752, 28, { col: red, align: 'right' });
      d.list.forEach((q, i) => {
        const y = 72 + i * 44, sel = i === d.sel;
        text(ctx.vases[i].name.toLowerCase(), tx, y, { size: 20, weight: sel ? 800 : 500 });
        sc.fillStyle = 'rgba(42,47,54,0.07)'; sc.fillRect(bx, y - 14, bw, 28);
        sc.fillStyle = fillOf(d.key); sc.fillRect(bx, y - 14, (bw * q.W) / top, 28);
        text(num(q.W, 2), 752, y, { align: 'right', weight: sel ? 800 : 500, size: 21 });
      });
      const xf = bx + (bw * d.list[0].F) / top;
      line([[xf, 50], [xf, 226]], red, 3);
      text(`F = ρ g h S = ${num(f.F, 2)} N`, tx, 252, { col: red, weight: 700 });
      text(Math.abs(f.wall) < 0.005 ? 'le pareti dritte non spingono in verticale' : `pareti: ${num(Math.abs(f.wall), 2)} N verso ${f.wall < 0 ? 'l\'alto' : 'il basso'}`, tx, 286, { col: blue, size: Math.abs(f.wall) < 0.005 ? 19 : 22 });
      sc.textBaseline = 'alphabetic';
    },

    /** d: { H, p, deg, len, full, water (altezza della colonna d'acqua) } */
    drawBaro(d) {
      clear();
      const k = 230, yb = 262, x = 100, hg = '#8d949e', a = (d.deg * Math.PI) / 180;
      sc.fillStyle = hg; sc.fillRect(30, yb, 250, 28);
      line([[30, yb - 16], [30, yb + 28], [280, yb + 28], [280, yb - 16]], ink, 3);
      const tube = (bx, an) => {
        const P = (s, o = 0) => [bx + Math.sin(an) * s * k + Math.cos(an) * o, yb - Math.cos(an) * s * k + Math.sin(an) * o], len = an ? d.len : Math.min(1, d.H);
        line([P(-0.05), P(len)], hg, 10);
        line([P(-0.06, -8), P(1, -8), P(1, 8), P(-0.06, 8)], ink, 2.5);
      };
      tube(x, 0); tube(x + 70, a || 1e-9);
      line([[50, yb - d.H * k], [x + 84 + Math.sin(a) * k, yb - d.H * k]], red, 2, [7, 6]);
      dim(62, yb - d.H * k, yb, '', red); text('H', 48, yb - (d.H * k) / 2, { col: red, size: 26, weight: 700, align: 'right' });
      for (const q of [222, 246, 268]) arrow(q, yb - 14 - d.p * 4.2e-4, q, yb - 3, blue, 3);
      const tx = 440;
      text('p = ρ g H', tx, 44, { size: 30, weight: 700 });
      text(`H = ${num(d.H * 1000, 0)} mm`, tx, 100, { col: red });
      text(`p = ${num(d.p / 100, 0)} hPa`, tx, 138, { col: blue });
      text(d.full ? 'il tubo inclinato è pieno' : `nel tubo inclinato ${num(d.len * 100, 1)} cm`, tx, 188, { col: mute, size: 20 });
      text('con l\'acqua:', tx, 252, { col: mute });
      text(`${num(d.water, 2)} m`, 750, 252, { size: 28, weight: 700, align: 'right' });
      sc.textBaseline = 'alphabetic';
    },

    /** Grafico. series: [{x, y, color, width, dash}]; points: [{x, y, color, r, ring}] */
    drawPlot({ series = [], points = [], X0, X1, Y0, Y1, xLabel, yLabel, legend }) {
      const W = plot.width, Hh = plot.height, padL = 78, padB = 44, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 21px ${MONO}`; pc.fillStyle = mute;
      const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 150))), ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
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
      for (const s of series) {
        if (s.x.length < 2) continue;
        pc.strokeStyle = s.color; pc.lineWidth = s.width || 3; pc.setLineDash(s.dash || []); pc.lineJoin = 'round';
        pc.beginPath(); s.x.forEach((x, i) => (i ? pc.lineTo(xOf(x), yOf(s.y[i])) : pc.moveTo(xOf(x), yOf(s.y[i])))); pc.stroke(); pc.setLineDash([]);
      }
      for (const p of points) { pc.beginPath(); pc.arc(xOf(p.x), yOf(p.y), p.r || 6, 0, Math.PI * 2); pc.fillStyle = p.color; pc.fill(); if (p.ring) { pc.strokeStyle = p.ring; pc.lineWidth = 2.5; pc.stroke(); } }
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
