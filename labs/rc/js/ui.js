// ui.js — pannello dei controlli, i conti passo per passo, il riquadro (lo schema con il deviatore, i grafici nel
// tempo), la fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';
import { R_VALUES, C_VALUES } from './circuit.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v);
const sig = (v, n = 3) => { if (!isFinite(v) || v === 0) return num(0, 0); const d = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(v)) + 1e-9)); return num(v, d); };
/** Valori nominali: 10 kΩ, 2,2 kΩ, 470 µF. */
const nomR = (R) => (R >= 1000 ? `${num(R / 1000, R % 1000 ? 1 : 0)} kΩ` : `${num(R, 0)} Ω`);
const nomC = (C) => `${num(C, 0)} µF`;
const volt = (v) => (Math.abs(v) < 0.0995 && v !== 0 ? `${sig(v * 1000)} mV` : `${num(v, 2)} V`);
const amp = (i) => { const a = Math.abs(i); return a < 5e-8 ? `${num(0, 2)} mA` : a < 1e-4 ? `${sig(i * 1e6)} µA` : a < 1 ? `${sig(i * 1000)} mA` : `${num(i, 3)} A`; };
const secs = (t) => (t < 9.995 ? `${num(t, 2)} s` : t < 99.95 ? `${num(t, 1)} s` : t < 600 ? `${num(t, 0)} s` : `${num(t / 60, 1)} min`);
const joule = (e) => (e < 0.9995 ? `${sig(e * 1000)} mJ` : `${num(e, 2)} J`);
const coul = (q) => (q < 0.9995e-3 ? `${sig(q * 1e6)} µC` : `${sig(q * 1000)} mC`);
export const fmt = { num, sig, nomR, nomC, volt, amp, secs, joule, coul };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
export const COLORS = { vc: '#2c67dc', vr: '#d98a1c', i: '#c62a1e', fit: '#1f9e6e' };

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);
  const T = ctx.text;

  seg('sw', 'Il deviatore', [['charge', 'Carica', 'il comune va alla linea +: l\'alimentatore carica il condensatore attraverso il resistore (Spazio)'], ['open', 'Aperto', 'la levetta al centro: il ramo è aperto'], ['discharge', 'Scarica', 'il comune va alla linea −: il condensatore si scarica sul resistore (Spazio)']]);
  seg('R', 'Il resistore', R_VALUES.map((v) => [v, nomR(v), `resistore a strato di carbone da 1/4 W, ${nomR(v)} ± 5 %`]), 4);
  seg('C', 'Il condensatore', C_VALUES.map((v) => [v, nomC(v), `elettrolitico da ${nomC(v)}, 16 V, ± 20 %: al cambio ne monti uno nuovo, scarico`]), 3);
  toggle('on', 'Acceso', 'l\'uscita dell\'alimentatore');
  slider('Vset', { range: () => [0, 12, 0.01], read: () => state.Vset, write: (v) => { state.Vset = v; }, label: () => 'Tensione impostata', text: T.Vset });
  seg('speed', 'Lo scorrere del tempo', [[1, '× 1', 'tempo vero'], [5, '× 5', 'cinque volte più veloce'], [20, '× 20', 'venti volte più veloce'], [50, '× 50', 'cinquanta volte più veloce']]);
  toggle('auto', 'Commuta da solo', 'il deviatore scatta da carica a scarica e ritorno, a tempo: un\'onda quadra');
  slider('half', { range: () => [0.5, 8, 0.5], read: () => state.half, write: (v) => { state.half = v; }, label: () => 'Ogni', text: T.half, disabled: () => !state.auto });
  toggle('ideal', 'Componenti e strumenti ideali', 'valori nominali esatti, condensatore senza perdite, amperometro e voltmetro perfetti');
  toggle('dots', 'La corrente', 'i puntini vanno nel verso convenzionale, più veloci dove la corrente è più forte');
  toggle('outline', 'Contorno', 'evidenzia il condensatore');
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
  for (const id of ['pause', 'note', 'clear', 'fullscreen']) $(`#${id}`).addEventListener('click', () => on(id));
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
  let clockTxt = '', kinds = '', solHtml = '';
  const KINDS = [['v', 'Tensioni'], ['i', 'Corrente'], ['ln', 'ln I']];

  return {
    refresh,
    sync() {
      chips($('#views'), ctx.views(), 'view');
      const key = KINDS.map((x) => x[0]).join();
      if (key !== kinds) {
        kinds = key; const host = $('#plot-kind'); host.innerHTML = '';
        for (const [k, t] of KINDS) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; b.addEventListener('click', () => { state.plotKind = k; on('plotKind'); }); host.appendChild(b); }
      }
      document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind));
    },
    togglePanel() { setPanel($('#panel').classList.contains('collapsed')); },
    setStatus(text, busy, warn = false) { const s = $('#status'); if (s.textContent !== text) s.textContent = text; s.classList.toggle('busy', !!busy); s.classList.toggle('warn', !!warn); },
    setBuild(text, warn = false) { const s = $('#build'); if (s.innerHTML !== text) s.innerHTML = text; s.classList.toggle('warn', !!warn); },
    setFps(v) { $('#fps').textContent = v; },
    setClock(txt) { if (txt !== clockTxt) { clockTxt = txt; $('#clock').innerHTML = txt; } },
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
     * I conti, con i valori nominali (quelli del quaderno). d: { kind ('charge' | 'discharge' | 'open'), E (la tensione
     * dell'alimentatore), Vi (la tensione del condensatore allo scatto), t (dallo scatto), R, C (µF), fit (τ misurato
     * dal grafico, o null), ideal, Rp (quel che c'è in parallelo al condensatore, se non ideale) }
     */
    setSolution(d) {
      const tau = d.R * d.C * 1e-6, C = d.C * 1e-6, x = d.t / tau, ex = Math.exp(-x), out = [];
      const ups = (s) => `e<sup>${s}</sup>`;
      out.push(`<h3>La costante di tempo</h3><p>τ = R · C = ${nomR(d.R)} · ${nomC(d.C)} = <b>${secs(tau)}</b></p>`);
      out.push(`<p class="small">In un tempo τ la distanza dal valore finale si riduce a 1/e, il 36,8 %; ogni τ · ln 2 = ${secs(tau * Math.LN2)} si dimezza.</p>`);
      const row = (k, V, I) => `<tr><td>${k}</td><td>${volt(V)}</td><td>${amp(I)}</td></tr>`;
      if (d.kind === 'charge') {
        const E = d.E, Vi = d.Vi, I0 = (E - Vi) / d.R, Vc = E - (E - Vi) * ex, I = I0 * ex;
        out.push(`<h3>La carica</h3><p>Il deviatore collega il resistore alla linea +: l'alimentatore spinge corrente e il condensatore si carica, da V<sub>i</sub> = ${volt(Vi)} verso V<sub>0</sub> = ${volt(E)}.</p>`);
        out.push(`<p class="eq">V<sub>C</sub>(t) = V<sub>0</sub> − (V<sub>0</sub> − V<sub>i</sub>) · ${ups('−t/τ')}</p><p class="eq">I(t) = (V<sub>0</sub> − V<sub>i</sub>) / R · ${ups('−t/τ')} = ${amp(I0)} · ${ups('−t/τ')}</p>`);
        out.push(`<h3>Adesso</h3><p>t = ${secs(d.t)} = ${num(x, 2)} τ; ${ups(`−${num(x, 2)}`)} = ${num(ex, 3)}: V<sub>C</sub> = <b>${volt(Vc)}</b>, I = <b>${amp(I)}</b>. Sul resistore V<sub>R</sub> = R · I = ${volt(I * d.R)}, e V<sub>R</sub> + V<sub>C</sub> = V<sub>0</sub>: la legge delle maglie.</p>`);
        out.push(`<table class="sol"><thead><tr><th>t</th><th>V<sub>C</sub></th><th>I</th></tr></thead><tbody>${[0, 1, 2, 3, 5].map((k) => row(k ? `${k} τ` : '0', E - (E - Vi) * Math.exp(-k), I0 * Math.exp(-k))).join('')}</tbody></table>`);
        const Ws = C * E * (E - Vi), dU = 0.5 * C * (E * E - Vi * Vi), Q = 0.5 * C * (E - Vi) ** 2;
        out.push(`<h3>L'energia</h3><p>Alla fine l'alimentatore ha spinto la carica C·(V<sub>0</sub> − V<sub>i</sub>) = ${coul(C * (E - Vi))} e ha dato ${joule(Ws)}; il condensatore ne tiene ${joule(dU)} in più (½ C V²). L'altra metà, ${joule(Q)}, è diventata calore nel resistore, qualunque sia R.</p>`);
      } else if (d.kind === 'discharge') {
        const Vi = d.Vi, I0 = -Vi / d.R, Vc = Vi * ex, I = I0 * ex;
        out.push(`<h3>La scarica</h3><p>Il deviatore collega il resistore alla linea −: il condensatore, carico a V<sub>i</sub> = ${volt(Vi)}, fa passare corrente nel resistore, in verso opposto a quella di carica.</p>`);
        out.push(`<p class="eq">V<sub>C</sub>(t) = V<sub>i</sub> · ${ups('−t/τ')}</p><p class="eq">I(t) = −V<sub>i</sub> / R · ${ups('−t/τ')} = ${amp(I0)} · ${ups('−t/τ')}</p>`);
        out.push(`<h3>Adesso</h3><p>t = ${secs(d.t)} = ${num(x, 2)} τ; ${ups(`−${num(x, 2)}`)} = ${num(ex, 3)}: V<sub>C</sub> = <b>${volt(Vc)}</b>, I = <b>${amp(I)}</b>. Qui V<sub>R</sub> + V<sub>C</sub> = 0: il resistore ha la stessa tensione del condensatore, di segno opposto.</p>`);
        out.push(`<table class="sol"><thead><tr><th>t</th><th>V<sub>C</sub></th><th>I</th></tr></thead><tbody>${[0, 1, 2, 3, 5].map((k) => row(k ? `${k} τ` : '0', Vi * Math.exp(-k), I0 * Math.exp(-k))).join('')}</tbody></table>`);
        out.push(`<h3>L'energia</h3><p>Nel condensatore c'erano ½ C V<sub>i</sub>² = ${joule(0.5 * C * Vi * Vi)}: diventano tutti calore nel resistore.</p>`);
      } else {
        out.push(`<h3>Il ramo è aperto</h3><p>La levetta è al centro: nel resistore non passa corrente e il condensatore tiene la sua carica, ${coul(C * Math.abs(d.Vi))} a ${volt(d.Vi)}.</p>`);
        out.push(d.ideal ? '<p>Con componenti e strumenti ideali la tiene per sempre.</p>'
          : `<p>Ai suoi capi però ci sono il voltmetro, 10 MΩ, e la piccola corrente di perdita dell'elettrolitico: si scarica lì, lentissimamente, con τ' = C · R<sub>p</sub> ≈ ${secs(C * d.Rp)}.</p>`);
      }
      if (d.fit && d.kind !== 'open') {
        const dev = (d.fit / tau - 1) * 100;
        out.push(`<h3>Dal grafico</h3><p>Il logaritmo della corrente scende in linea retta: ln |I| = ln |I<sub>0</sub>| − t/τ. Dalla pendenza τ = <b>${secs(d.fit)}</b>, ${dev >= 0 ? '+' : '−'}${num(Math.abs(dev), 1)} % sul nominale${Math.abs(dev) > 1.5 ? ': il condensatore elettrolitico ha una tolleranza del 20 %' : ''}${d.big ? '. Con un resistore così grande conta anche la corrente che va nel voltmetro e nella perdita del condensatore: la corrente non va a zero e la retta piega in fondo' : ''}.</p>`);
      }
      out.push('<p class="small">Valori nominali e strumenti ideali: quelli del quaderno. Gli strumenti misurano i pezzi veri.</p>');
      const h = out.join('');
      if (h !== solHtml) { solHtml = h; $('#solution').innerHTML = h; }
    },

    /**
     * Lo schema: l'alimentatore, il deviatore con la lama nella sua posizione, l'amperometro, il resistore, il
     * condensatore con le sue cariche, il voltmetro ai suoi capi. d: { sw, on, E, Vc, I, I0, R, C, tau, t, live, Vtxt, Itxt }
     */
    drawSchema(d) {
      const W = sch.width, H = sch.height;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, H);
      const ink = '#2a2f36', mute = '#6b7380', red = '#c62a1e';
      sc.lineCap = 'round'; sc.lineJoin = 'round';
      const line = (pts, col = ink, w = 3.5) => { sc.strokeStyle = col; sc.lineWidth = w; sc.beginPath(); pts.forEach(([x, y], i) => (i ? sc.lineTo(x, y) : sc.moveTo(x, y))); sc.stroke(); };
      const dot = (x, y, r = 6) => { sc.fillStyle = ink; sc.beginPath(); sc.arc(x, y, r, 0, Math.PI * 2); sc.fill(); };
      const ring = (x, y) => { sc.fillStyle = '#ffffff'; sc.strokeStyle = ink; sc.lineWidth = 3; sc.beginPath(); sc.arc(x, y, 6, 0, Math.PI * 2); sc.fill(); sc.stroke(); };
      const label = (txt, x, y, { align = 'center', size = 21, col = ink, weight = 600, bg = null } = {}) => {
        sc.font = `${weight} ${size}px ${MONO}`; sc.textAlign = align; sc.textBaseline = 'middle';
        if (bg) { const w = sc.measureText(txt).width, x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x; sc.fillStyle = bg; sc.fillRect(x0 - 5, y - size * 0.62, w + 10, size * 1.24); }
        sc.fillStyle = col; sc.fillText(txt, x, y + 1);
      };
      const meter = (x, y, ch, col) => { sc.fillStyle = '#ffffff'; sc.strokeStyle = ink; sc.lineWidth = 3.5; sc.beginPath(); sc.arc(x, y, 25, 0, Math.PI * 2); sc.fill(); sc.stroke(); label(ch, x, y + 1, { size: 27, col, weight: 700 }); };
      const yT = 88, yB = H - 34, yW = yT + 50, xS = 62, xA = 196, xP = 258, xM = 322, xR = 436, xX = 548, xV = 650, yC = (yW + yB) / 2 + 6;
      // l'alimentatore
      const yM = (yT + yB) / 2;
      line([[xS, yT], [xA, yT]]); line([[xS, yT], [xS, yM - 12]]); line([[xS, yM + 12], [xS, yB], [xX, yB]]);
      sc.strokeStyle = d.on ? ink : '#9aa1ab'; sc.lineWidth = 5;
      for (const [y, half] of [[yM - 12, 30], [yM + 12, 16]]) { sc.beginPath(); sc.moveTo(xS - half, y); sc.lineTo(xS + half, y); sc.stroke(); }
      label('+', xS - 44, yM - 22, { size: 26, col: red, weight: 700 }); label('−', xS - 44, yM + 22, { size: 26, weight: 700 });
      label(d.on ? volt(d.E) : 'spento', xS + 38, yM, { align: 'left', size: 21, bg: '#f7f7f5' });
      // il deviatore: due contatti a sinistra, il comune a destra
      const yBt = yW + 44;
      line([[xA, yBt], [xA, yB]]); dot(xA, yB);
      ring(xA, yT); ring(xA, yBt);
      const tip = d.sw === 'charge' ? [xA + 4, yT + 2] : d.sw === 'discharge' ? [xA + 4, yBt - 2] : [xA + 16, yW - 10];
      line([[xP, yW], tip], ink, 4); dot(xP, yW, 6.5);
      label('carica', xA - 12, yT - 24, { size: 19, col: d.sw === 'charge' ? ink : mute, weight: d.sw === 'charge' ? 700 : 500 });
      label('scarica', xA - 14, yBt, { align: 'right', size: 19, col: d.sw === 'discharge' ? ink : mute, weight: d.sw === 'discharge' ? 700 : 500, bg: '#f7f7f5' });
      // l'amperometro, il resistore, il nodo del condensatore
      line([[xP, yW], [xM - 25, yW]]); meter(xM, yW, 'A', '#c77b12'); line([[xM + 25, yW], [xR - 44, yW]]);
      sc.fillStyle = '#ffffff'; sc.strokeStyle = ink; sc.lineWidth = 3.5; sc.fillRect(xR - 44, yW - 12, 88, 24); sc.strokeRect(xR - 44, yW - 12, 88, 24);
      line([[xR + 44, yW], [xX, yW], [xV, yW], [xV, yC - 25]]); line([[xV, yC + 25], [xV, yB], [xX, yB]]);
      dot(xX, yW); dot(xX, yB);
      label(`R  ${nomR(d.R)}`, xR, yW - 32, { size: 21 });
      // il condensatore, con le cariche sulle armature
      const pw = 34;
      line([[xX, yW], [xX, yC - 9]]); line([[xX, yC + 9], [xX, yB]]);
      sc.strokeStyle = ink; sc.lineWidth = 5; sc.beginPath(); sc.moveTo(xX - pw, yC - 9); sc.lineTo(xX + pw, yC - 9); sc.stroke();
      sc.beginPath(); sc.moveTo(xX - pw, yC + 15); sc.quadraticCurveTo(xX, yC + 3, xX + pw, yC + 15); sc.stroke();
      label('+', xX + pw + 16, yC - 20, { size: 21, col: red, weight: 700 });
      label(`C  ${nomC(d.C)}`, xX - pw - 30, yC + 2, { align: 'right', size: 21 });
      const n = Math.round(Math.min(1, Math.abs(d.Vc) / 12) * 6), sgn = d.Vc >= 0 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const x = xX - pw + 5 + (i * (2 * pw - 10)) / 5;
        if (Math.abs(x - xX) < 7) continue;
        label(sgn > 0 ? '+' : '−', x, yC - 24, { size: 19, col: red, weight: 700 });
        label(sgn > 0 ? '−' : '+', x, yC + 30, { size: 19, col: '#1f5fbf', weight: 700 });
      }
      meter(xV, yC, 'V', '#1f6fb8');
      label(d.Vtxt, xV + 34, yC, { align: 'left', size: 19, col: '#1f6fb8' });
      label(d.Itxt, xM, yW + 42, { size: 19, col: '#c77b12' });
      // il verso della corrente
      if (d.live) {
        const dir = d.I >= 0 ? 1 : -1, ax = (xM + 25 + xR - 44) / 2, a = Math.max(0.3, Math.min(1, Math.abs(d.I) / Math.max(1e-12, Math.abs(d.I0)) * 2.5));
        sc.globalAlpha = a; sc.fillStyle = red; sc.beginPath(); sc.moveTo(ax + dir * 11, yW); sc.lineTo(ax - dir * 9, yW - 9); sc.lineTo(ax - dir * 9, yW + 9); sc.closePath(); sc.fill();
        label('I', ax, yW + 24, { size: 21, col: red, weight: 700 }); sc.globalAlpha = 1;
      }
      // in alto: lo stato e la costante di tempo
      const what = !d.on && d.sw === 'charge' ? 'alimentatore spento' : { charge: 'in carica', discharge: 'in scarica', open: 'deviatore aperto' }[d.sw];
      label(`${what} · τ = RC = ${secs(d.tau)}`, 18, 22, { align: 'left', size: 19, col: mute, weight: 500 });
      if (d.sw !== 'open') label(`t = ${num(d.t / d.tau, 2)} τ`, W - 18, 22, { align: 'right', size: 21, col: '#1f6fb8' });
      sc.lineCap = 'butt'; sc.lineJoin = 'miter'; sc.textBaseline = 'alphabetic';
    },

    /**
     * Il grafico. series: [{x, y, color, width, dash, alpha}]; points: [{x, y, color, r, ring}];
     * guides: [{x0, y0, x1, y1, color, dash}] e notes: [{x, y, text, color, align, dx, dy}] in coordinate del grafico.
     */
    drawPlot({ series = [], points = [], guides = [], notes = [], X0, X1, Y0, Y1, xLabel, yLabel, legend, empty }) {
      const W = plot.width, Hh = plot.height, padL = 70, padB = 40, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      if (empty) { pc.font = `500 21px ${MONO}`; pc.fillStyle = '#9aa1ab'; pc.textAlign = 'center'; pc.textBaseline = 'middle'; pc.fillText(empty, W / 2, Hh / 2); pc.textBaseline = 'alphabetic'; return; }
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 19px ${MONO}`; pc.fillStyle = '#6b7380';
      const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 145))), ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
      const dec = (s) => (s < 0.01 ? 3 : s < 0.1 ? 2 : s < 1 ? 1 : 0);
      pc.textAlign = 'center';
      const xlw = pc.measureText(xLabel).width + 34;
      for (let x = Math.ceil(X0 / xs) * xs; x <= X1 + 1e-9; x += xs) {
        const px = xOf(x); pc.strokeStyle = Math.abs(x) < xs / 2 ? 'rgba(18,21,26,0.3)' : 'rgba(18,21,26,0.08)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(px, padT); pc.lineTo(px, Hh - padB); pc.stroke();
        if (px < W - padR - xlw) pc.fillText(num(Math.abs(x) < xs / 2 ? 0 : x, dec(xs)), px, Hh - 12);
      }
      pc.textAlign = 'right';
      for (let y = Math.ceil(Y0 / ys) * ys; y <= Y1 + 1e-9; y += ys) {
        const py = yOf(y); pc.strokeStyle = Math.abs(y) < ys / 2 ? 'rgba(18,21,26,0.3)' : 'rgba(18,21,26,0.08)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(padL, py); pc.lineTo(W - padR, py); pc.stroke();
        pc.fillText(num(Math.abs(y) < ys / 2 ? 0 : y, dec(ys)), padL - 8, py + 6);
      }
      pc.textAlign = 'left'; pc.fillStyle = '#9aa1ab'; pc.fillText(yLabel, padL + 6, padT + 14);
      pc.textAlign = 'right'; pc.fillText(xLabel, W - padR, Hh - 12);
      pc.save(); pc.beginPath(); pc.rect(padL, padT - 4, W - padL - padR, Hh - padT - padB + 4); pc.clip();
      for (const g of guides) {
        pc.strokeStyle = g.color || 'rgba(18,21,26,0.45)'; pc.lineWidth = g.width || 1.5; pc.setLineDash(g.dash || [6, 6]);
        pc.beginPath(); pc.moveTo(xOf(g.x0), yOf(g.y0)); pc.lineTo(xOf(g.x1), yOf(g.y1)); pc.stroke(); pc.setLineDash([]);
      }
      for (const s of series) {
        if (s.x.length < 2) continue;
        pc.strokeStyle = s.color; pc.lineWidth = s.width || 3; pc.globalAlpha = s.alpha ?? 1; pc.setLineDash(s.dash || []);
        pc.beginPath(); s.x.forEach((x, i) => (i ? pc.lineTo(xOf(x), yOf(s.y[i])) : pc.moveTo(xOf(x), yOf(s.y[i])))); pc.stroke(); pc.setLineDash([]); pc.globalAlpha = 1;
      }
      for (const p of points) { pc.beginPath(); pc.arc(xOf(p.x), yOf(p.y), p.r || 6, 0, Math.PI * 2); pc.fillStyle = p.color; pc.fill(); if (p.ring) { pc.strokeStyle = p.ring; pc.lineWidth = 2.5; pc.stroke(); } }
      for (const n of notes) {
        pc.font = `600 19px ${MONO}`; pc.textAlign = n.align || 'left'; pc.textBaseline = 'middle';
        const px = xOf(n.x) + (n.dx || 0), py = yOf(n.y) + (n.dy || 0), w = pc.measureText(n.text).width, x0 = pc.textAlign === 'center' ? px - w / 2 : pc.textAlign === 'right' ? px - w : px;
        pc.fillStyle = 'rgba(247,247,245,0.9)'; pc.fillRect(x0 - 4, py - 12, w + 8, 24);
        pc.fillStyle = n.color || '#2a2f36'; pc.fillText(n.text, px, py + 1); pc.textBaseline = 'alphabetic';
      }
      pc.restore();
      if (legend) { pc.font = `500 19px ${MONO}`; pc.textAlign = 'right'; let lx = W - padR - 8; for (const [text, col] of legend.slice().reverse()) { const tw = pc.measureText(text).width; pc.fillStyle = col; pc.fillText(text, lx, padT + 14); lx -= tw + 22; } }
      pc.strokeStyle = 'rgba(18,21,26,0.35)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(padL - 0.5, padT); pc.lineTo(padL - 0.5, Hh - padB); pc.stroke();
    },
  };
}
