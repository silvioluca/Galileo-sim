// ui.js — pannello dei controlli, i conti passo per passo, il riquadro (lo schema del circuito con la corrente di questo
// istante, il grafico nel tempo), la fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';
import { waveIcon } from './rig.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v);
const sig = (v, n = 3) => { if (!isFinite(v) || v === 0) return num(0, 0); const d = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(v)) + 1e-9)); return num(v, d); };
const volt = (v) => (Math.abs(v) < 0.995 && Math.abs(v) >= 0.0005 ? `${sig(v * 1000)} mV` : `${num(v, 2)} V`).replace('-', '−');
const amp = (i) => { const a = Math.abs(i); return (a < 5e-6 ? `${num(0, 1)} mA` : a < 0.9995 ? `${sig(i * 1000)} mA` : `${num(i, 3)} A`).replace('-', '−'); };
const watt = (p) => (p < 0.9995 ? `${sig(p * 1000)} mW` : `${num(p, 2)} W`);
const hz = (f) => (f >= 1000 ? `${num(f / 1000, 2)} kHz` : `${sig(f, 3)} Hz`);
const secs = (t) => (t < 1e-3 ? `${sig(t * 1e6)} µs` : t < 1 ? `${sig(t * 1000)} ms` : `${sig(t)} s`);
const ohm = (r) => (r >= 1000 ? `${sig(r / 1000)} kΩ` : `${sig(r)} Ω`);
export const fmt = { num, sig, volt, amp, watt, hz, secs, ohm };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
export const COLORS = { v: '#2c67dc', i: '#c62a1e', p: '#d98a1c', peak: '#7a3fb5', rms: '#1f9e6e', T: '#d9601c', red: '#d42a1c', green: '#1f9e4a' };

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);
  const T = ctx.text;

  seg('load', 'Il carico sulla basetta', [['lamp', 'Lampadina', 'lampadina da 12 V · 1,2 W nel portalampada E10'], ['led', 'LED rosso e verde', 'due LED montati uno al contrario dell\'altro, con un resistore da 470 Ω: il rosso si accende con la corrente da A a B, il verde con quella da B ad A'], ['res', 'Resistore', 'resistore a filo da 100 Ω · 5 W']], 3);
  seg('shape', 'La forma della tensione', [['dc', 'Continua', 'una tensione fissa, sempre dello stesso segno'], ['sine', 'Sinusoide', 'la tensione alternata della rete, in piccolo'], ['square', 'Quadra', 'salta fra + V₀ e − V₀'], ['tri', 'Triangolo', 'sale e scende a velocità costante']], 4);
  toggle('on', 'Uscita accesa', 'il generatore di funzioni');
  slider('Vdc', { range: () => [-12, 12, 0.01], read: () => state.Vdc, write: (v) => { state.Vdc = Math.round(v * 100) / 100; }, label: () => 'Tensione continua', text: T.Vdc });
  slider('A', { range: () => [0, 12, 0.01], read: () => state.A, write: (v) => { state.A = v; }, label: () => 'Ampiezza (di picco)', text: T.A });
  slider('fl', { range: () => [-1, 3, 0.005], read: () => Math.log10(state.f), write: (v) => { state.f = Number((10 ** v).toPrecision(v < 0 ? 2 : 3)); }, label: () => 'Frequenza', text: T.f });
  slider('off', { range: () => [-6, 6, 0.01], read: () => state.off, write: (v) => { state.off = Math.round(v * 100) / 100; }, label: () => 'Offset (parte continua)', text: T.off });
  seg('mode', 'Il multimetro', [['dc', 'V ⎓  continua', 'misura la media della tensione: per l\'alternata simmetrica, zero'], ['ac', 'V ~  alternata', 'misura il valore efficace della parte alternata (vero valore efficace, TRMS)']]);
  seg('speed', 'Lo scorrere del tempo', [[1, 'tempo vero', 'il tempo scorre come quello vero'], [0.1, '÷ 10', 'al rallentatore: dieci volte più lento'], [0.01, '÷ 100', 'al rallentatore: cento volte più lento'], [0.001, '÷ 1000', 'mille volte più lento']], 4);
  toggle('autoset', 'Regolazione automatica', 'l\'oscilloscopio sceglie da solo volt e tempo per divisione');
  slider('vdivI', { range: () => [0, ctx.VDIVS.length - 1, 1], read: () => state.vdivI, write: (v) => { state.vdivI = v; }, label: () => 'Volt per divisione', text: T.vdiv, disabled: () => state.autoset });
  slider('tdivI', { range: () => [0, ctx.TDIVS.length - 1, 1], read: () => state.tdivI, write: (v) => { state.tdivI = v; }, label: () => 'Tempo per divisione', text: T.tdiv, disabled: () => state.autoset });
  toggle('dots', 'La corrente', 'i puntini vanno nel verso convenzionale, più veloci dove la corrente è più forte');
  toggle('outline', 'Contorno', 'evidenzia il carico');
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
  for (const id of ['pause', 'hold', 'fullscreen']) $(`#${id}`).addEventListener('click', () => on(id));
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

  return {
    refresh,
    sync() {
      chips($('#views'), ctx.views(), 'view');
      const KINDS = ctx.kinds();
      const key = KINDS.map((x) => x[0]).join();
      if (key !== kinds) {
        kinds = key; const host = $('#plot-kind'); host.innerHTML = '';
        for (const [k, t] of KINDS) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; b.addEventListener('click', () => { state.plotKind = k; on('plotKind'); }); host.appendChild(b); }
      }
      document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind));
      document.querySelectorAll('[data-shape]').forEach((el) => { el.hidden = !el.dataset.shape.split(' ').includes(state.shape === 'dc' ? 'dc' : 'ac'); });
    },
    togglePanel() { setPanel($('#panel').classList.contains('collapsed')); },
    setStatus(text, busy, warn = false) { const s = $('#status'); if (s.textContent !== text) s.textContent = text; s.classList.toggle('busy', !!busy); s.classList.toggle('warn', !!warn); },
    setBuild(text, warn = false) { const s = $('#build'); if (s.innerHTML !== text) s.innerHTML = text; s.classList.toggle('warn', !!warn); },
    setFps(v) { $('#fps').textContent = v; },
    setClock(txt) { if (txt !== clockTxt) { clockTxt = txt; $('#clock').innerHTML = txt; } },
    setSide(a, b) { const x = $('#side1'), y = $('#side2'); if (x.innerHTML !== a) x.innerHTML = a; if (y.innerHTML !== b) y.innerHTML = b; },
    setPause(label) { const b = $('#pause'); if (b.textContent !== label) b.textContent = label; b.classList.toggle('on', label !== 'Pausa'); },
    setHold(held) { const b = $('#hold'); const t = held ? 'Riparti' : 'Ferma traccia'; if (b.textContent !== t) b.textContent = t; b.classList.toggle('on', !!held); },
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
     * I conti, con i valori nominali. d: { shape, on, Vdc, A, f, off, stats: {max, min, mean, rms, acRms, pp}, load, R (del
     * carico, nominale), Rhot (della lampadina adesso), dmm: {mode, val}, Ieff, P }
     */
    setSolution(d) {
      const out = [], s = d.stats;
      if (!d.on) {
        out.push('<h3>Il generatore è spento</h3><p>Nessuna tensione ai suoi morsetti: nel circuito non passa corrente.</p>');
      } else if (d.shape === 'dc') {
        out.push(`<h3>La corrente continua</h3><p>Il generatore tiene il morsetto + a una tensione fissa rispetto al −: V = <b>${volt(d.Vdc)}</b>. La corrente gira sempre nello stesso verso, ${d.Vdc >= 0 ? 'da A a B attraverso il carico' : 'da B ad A: la tensione è negativa'}, e ha sempre lo stesso valore.</p>`);
        out.push(`<p class="eq">I = V / (R + r) = ${volt(d.Vdc)} / ${ohm(d.R + d.r)} = ${amp(d.Vdc / (d.R + d.r))}</p>`);
        if (d.load === 'lamp') out.push(`<p class="small">R è la resistenza della lampadina accesa adesso, ${ohm(d.Rhot)}: da fredda è circa 9 Ω e cresce scaldandosi. r = ${ohm(d.r)} è quella del generatore, dell'amperometro e dei cavi.</p>`);
        if (d.load === 'led') out.push(`<p class="small">Con i LED la legge di Ohm non vale: ognuno conduce solo in un verso e solo sopra la sua soglia (circa 1,9 V il rosso, 2,1 V il verde). Il resistore da 470 Ω limita la corrente.</p>`);
        out.push(`<h3>La potenza</h3><p class="eq">P = V · I = ${watt(Math.abs(d.P))}</p><p>Con la continua il multimetro in V⎓ legge la tensione, ${volt(d.vLoad)}; in V~ legge zero: non c'è niente che cambi.</p>`);
      } else {
        const per = 1 / d.f, w = 2 * Math.PI * d.f;
        const name = { sine: 'sinusoidale', square: 'a onda quadra', tri: 'a triangolo' }[d.shape];
        out.push(`<h3>L'alternata ${name}</h3><p>La tensione cambia segno: per mezzo periodo il + è in A, per l'altro mezzo in B. La corrente va avanti e indietro, ${hz(d.f)} volte al secondo.</p>`);
        if (d.shape === 'sine') out.push(`<p class="eq">v(t) = V<sub>0</sub> · sin(2π f t)${d.off ? ` ${d.off > 0 ? '+' : '−'} ${volt(Math.abs(d.off))}` : ''}</p>`);
        out.push(`<p class="eq">T = 1 / f = 1 / ${hz(d.f)} = ${secs(per)}${d.shape === 'sine' ? `<br>ω = 2π f = ${sig(w)} rad/s` : ''}</p>`);
        out.push(`<h3>Picco ed efficace</h3><p>Ampiezza (di picco) V<sub>0</sub> = ${volt(d.A)}, da picco a picco ${volt(s.pp)}. Il <b>valore efficace</b> è la tensione continua che scalderebbe lo stesso resistore allo stesso modo: la radice della media del quadrato.</p>`);
        const k = { sine: 'V<sub>0</sub> / √2', square: 'V<sub>0</sub>', tri: 'V<sub>0</sub> / √3' }[d.shape];
        out.push(`<p class="eq">V<sub>eff</sub> = ${k} = <b>${volt(s.acRms)}</b>${d.off ? `<br>con l'offset: √(${volt(d.off)}² + ${volt(s.acRms)}²) = ${volt(s.rms)}` : ''}</p>`);
        out.push(`<p>La media invece è ${d.off ? `l'offset, ${volt(d.off)}` : 'zero: il semiperiodo positivo e quello negativo si annullano'}.</p>`);
        out.push(`<h3>Il multimetro</h3><p>In <b>V⎓</b> mostra la media, ${volt(s.mean)}; in <b>V~</b> il valore efficace della parte alternata, ${volt(s.acRms)} (ai capi del carico un po' meno: c'è la resistenza del generatore).${d.f < 5 ? ' A frequenze così basse però integra su meno di un periodo: la lettura balla.' : ''}</p>`);
        if (d.load !== 'led') out.push(`<h3>La potenza media</h3><p class="eq">P = V<sub>eff</sub> · I<sub>eff</sub> = V<sub>eff</sub>² / R ≈ <b>${watt(d.P)}</b></p><p>La potenza istantanea p = v · i è sempre positiva anche quando la corrente cambia verso: il resistore scalda in tutti e due i versi. Pulsa al doppio della frequenza, ${hz(2 * d.f)}.</p>`);
        if (d.load === 'lamp') out.push(`<p class="small">Il filamento ha una piccola inerzia termica, qualche centesimo di secondo: a 50 Hz la sua temperatura quasi non segue le pulsazioni; sotto i 10 Hz sì, e la lampadina sfarfalla.</p>`);
        if (d.load === 'led') out.push(`<h3>I due LED</h3><p>Nel semiperiodo positivo conduce il rosso, nel negativo il verde. Si accendono a turno ${hz(d.f)} volte al secondo ciascuno: sopra una cinquantina di hertz l'occhio non vede più lo scambio e li vede accesi tutti e due.</p>`);
      }
      out.push('<p class="small">Valori nominali; gli strumenti misurano i pezzi veri, con le loro resistenze e la loro inerzia.</p>');
      const h = out.join('');
      if (h !== solHtml) { solHtml = h; $('#solution').innerHTML = h; }
    },

    /**
     * Lo schema: il generatore (pila o sorgente alternata), l'amperometro, il carico fra A e B, il voltmetro e la sonda ai
     * suoi capi; la corrente di questo istante. d: { shape, on, load, e, v, i, Iref, red, green, glow, mode, dmmTxt }
     */
    drawSchema(d) {
      const W = sch.width, H = sch.height;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, H);
      const ink = '#2a2f36', mute = '#6b7380', red = '#c62a1e';
      sc.lineCap = 'round'; sc.lineJoin = 'round';
      const line = (pts, col = ink, w = 3.5) => { sc.strokeStyle = col; sc.lineWidth = w; sc.beginPath(); pts.forEach(([x, y], i) => (i ? sc.lineTo(x, y) : sc.moveTo(x, y))); sc.stroke(); };
      const dot = (x, y, r = 6) => { sc.fillStyle = ink; sc.beginPath(); sc.arc(x, y, r, 0, Math.PI * 2); sc.fill(); };
      const label = (txt, x, y, { align = 'center', size = 21, col = ink, weight = 600, bg = null } = {}) => {
        sc.font = `${weight} ${size}px ${MONO}`; sc.textAlign = align; sc.textBaseline = 'middle';
        if (bg) { const w = sc.measureText(txt).width, x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x; sc.fillStyle = bg; sc.fillRect(x0 - 5, y - size * 0.62, w + 10, size * 1.24); }
        sc.fillStyle = col; sc.fillText(txt, x, y + 1);
      };
      const meter = (x, y, ch, col) => { sc.fillStyle = '#ffffff'; sc.strokeStyle = ink; sc.lineWidth = 3.5; sc.beginPath(); sc.arc(x, y, 25, 0, Math.PI * 2); sc.fill(); sc.stroke(); label(ch, x, y + 1, { size: 27, col, weight: 700 }); };
      const yT = 84, yB = H - 40, xG = 90, xA = 250, xL = 420, xV = 576, xS = 702, yM = (yT + yB) / 2;
      // il generatore
      line([[xG, yT], [xA - 25, yT]]); line([[xA + 25, yT], [xL, yT], [xV, yT], [xS, yT]]);
      line([[xG, yB], [xS, yB]]);
      if (d.shape === 'dc') {
        line([[xG, yT], [xG, yM - 12]]); line([[xG, yM + 12], [xG, yB]]);
        sc.strokeStyle = d.on ? ink : '#9aa1ab'; sc.lineWidth = 5;
        for (const [y, half] of [[yM - 12, 30], [yM + 12, 16]]) { sc.beginPath(); sc.moveTo(xG - half, y); sc.lineTo(xG + half, y); sc.stroke(); }
      } else {
        line([[xG, yT], [xG, yM - 32]]); line([[xG, yM + 32], [xG, yB]]);
        sc.fillStyle = '#ffffff'; sc.strokeStyle = d.on ? ink : '#9aa1ab'; sc.lineWidth = 3.5; sc.beginPath(); sc.arc(xG, yM, 32, 0, Math.PI * 2); sc.fill(); sc.stroke();
        sc.lineWidth = 3.5; waveIcon(sc, d.shape, xG - 20, yM - 12, 40, 24);
      }
      const ePos = d.e >= 0;
      label(d.on ? (Math.abs(d.e) < 0.005 ? '0' : ePos ? '+' : '−') : '', xG - 48, yM - 32, { size: 26, col: ePos ? red : '#1f5fbf', weight: 700 });
      label(d.on ? `e = ${volt(d.e)}` : 'spento', xG + 42, yM + (d.shape === 'dc' ? 0 : 52), { align: 'left', size: 19, bg: '#f7f7f5', col: mute });
      meter(xA, yT, 'A', '#c77b12');
      // il carico fra A e B
      const yl0 = yT + 40, yl1 = yB - 40, yc = (yl0 + yl1) / 2;
      line([[xL, yT], [xL, yl0]]); line([[xL, yl1], [xL, yB]]);
      if (d.load === 'res') {
        line([[xL, yl0], [xL, yc - 36]]); line([[xL, yc + 36], [xL, yl1]]);
        sc.fillStyle = '#ffffff'; sc.strokeStyle = ink; sc.lineWidth = 3.5; sc.fillRect(xL - 13, yc - 36, 26, 72); sc.strokeRect(xL - 13, yc - 36, 26, 72);
        label('100 Ω', xL - 26, yc, { align: 'right', size: 19 });
      } else if (d.load === 'lamp') {
        line([[xL, yl0], [xL, yc - 26]]); line([[xL, yc + 26], [xL, yl1]]);
        const g = Math.min(1, d.glow);
        if (g > 0.02) { const gr = sc.createRadialGradient(xL, yc, 4, xL, yc, 52); gr.addColorStop(0, `rgba(255,190,80,${0.75 * g})`); gr.addColorStop(1, 'rgba(255,190,80,0)'); sc.fillStyle = gr; sc.beginPath(); sc.arc(xL, yc, 52, 0, Math.PI * 2); sc.fill(); }
        sc.fillStyle = '#ffffff'; sc.strokeStyle = ink; sc.lineWidth = 3.5; sc.beginPath(); sc.arc(xL, yc, 26, 0, Math.PI * 2); sc.fill(); sc.stroke();
        const k = 26 * 0.7; line([[xL - k, yc - k], [xL + k, yc + k]]); line([[xL + k, yc - k], [xL - k, yc + k]]);
        label('12 V', xL - 36, yc - 12, { align: 'right', size: 19 }); label('1,2 W', xL - 36, yc + 12, { align: 'right', size: 19 });
      } else {
        // il resistore, poi i due diodi su due rami: il rosso conduce verso il basso (da A a B), il verde verso l'alto
        const yr = yl0 + 30;
        line([[xL, yl0], [xL, yr - 22]]);
        sc.fillStyle = '#ffffff'; sc.strokeStyle = ink; sc.lineWidth = 3.5; sc.fillRect(xL - 11, yr - 22, 22, 44); sc.strokeRect(xL - 11, yr - 22, 22, 44);
        label('470 Ω', xL - 22, yr, { align: 'right', size: 19 });
        const yd0 = yr + 22 + 14, yd1 = yl1, ydc = (yd0 + yd1) / 2 + 4, xl = xL - 34, xr = xL + 34;
        line([[xL, yr + 22], [xL, yd0]]); line([[xl, yd0], [xr, yd0]]); line([[xl, yd1], [xr, yd1]]);
        line([[xl, yd0], [xl, yd1]]); line([[xr, yd0], [xr, yd1]]); dot(xL, yd0, 5); dot(xL, yd1, 5);
        const diode = (x, dir, col, b) => {
          const s = 22;
          if (b > 0.03) { const gr = sc.createRadialGradient(x, ydc, 3, x, ydc, 38); gr.addColorStop(0, col.replace('1)', `${0.7 * Math.min(1, b)})`)); gr.addColorStop(1, col.replace('1)', '0)')); sc.fillStyle = gr; sc.beginPath(); sc.arc(x, ydc, 38, 0, Math.PI * 2); sc.fill(); }
          sc.fillStyle = b > 0.03 ? col : '#ffffff'; sc.strokeStyle = ink; sc.lineWidth = 3;
          sc.beginPath(); sc.moveTo(x - s * 0.6, ydc - dir * s * 0.5); sc.lineTo(x + s * 0.6, ydc - dir * s * 0.5); sc.lineTo(x, ydc + dir * s * 0.5); sc.closePath(); sc.fill(); sc.stroke();
          line([[x - s * 0.6, ydc + dir * s * 0.5], [x + s * 0.6, ydc + dir * s * 0.5]], ink, 3.5);
        };
        diode(xl, 1, 'rgba(226,48,30,1)', d.red); diode(xr, -1, 'rgba(47,191,74,1)', d.green);
      }
      dot(xL, yT); dot(xL, yB);
      label('A', xL - 22, yT + 22, { size: 19, col: red, weight: 700 }); label('B', xL - 22, yB - 22, { size: 19, weight: 700 });
      // il voltmetro e la sonda dell'oscilloscopio ai capi del carico
      line([[xV, yT], [xV, yM - 25]]); line([[xV, yM + 25], [xV, yB]]); dot(xV, yT); dot(xV, yB);
      meter(xV, yM, 'V', '#1f6fb8');
      label(d.mode === 'dc' ? 'V ⎓' : 'V ~', xV + 32, yM - 10, { align: 'left', size: 19, col: '#1f6fb8', weight: 700 });
      label(d.dmmTxt, xV, yM + 46, { size: 19, col: '#1f6fb8', bg: '#f7f7f5' });
      line([[xS, yT], [xS, yM - 22]]); line([[xS, yM + 22], [xS, yB]]); dot(xS, yT); dot(xS, yB);
      sc.fillStyle = '#ffffff'; sc.strokeStyle = '#b08a10'; sc.lineWidth = 3.5; sc.fillRect(xS - 22, yM - 22, 44, 44); sc.strokeRect(xS - 22, yM - 22, 44, 44);
      line([[xS - 15, yM + 4], [xS - 7, yM - 9], [xS, yM + 4], [xS + 7, yM + 12], [xS + 15, yM - 2]], '#b08a10', 3);
      label('CH1', xS, yM + 38, { size: 17, col: '#8a6a0a', weight: 700 });
      // la corrente adesso: la freccia nel suo verso, più o meno piena
      const a = Math.min(1, Math.abs(d.i) / Math.max(1e-9, d.Iref));
      if (a > 0.02) {
        const dir = d.i >= 0 ? 1 : -1, ax = (xG + xA - 25) / 2;
        sc.globalAlpha = Math.max(0.3, a); sc.fillStyle = red; sc.beginPath(); sc.moveTo(ax + dir * 12, yT); sc.lineTo(ax - dir * 10, yT - 10); sc.lineTo(ax - dir * 10, yT + 10); sc.closePath(); sc.fill();
        sc.globalAlpha = 1;
      }
      label(`i = ${amp(d.i)}`, (xG + xA) / 2 - 6, yT - 30, { size: 19, col: red, weight: 600 });
      label(`v = ${volt(d.v)}`, xL + 2, 22, { size: 19, col: '#2c67dc', weight: 600 });
      label('questo istante', 18, 22, { align: 'left', size: 17, col: mute, weight: 500 });
      sc.lineCap = 'butt'; sc.lineJoin = 'miter'; sc.textBaseline = 'alphabetic';
    },

    /**
     * Il grafico. series: [{x, y, color, width, dash, alpha}]; guides: [{x0, y0, x1, y1, color, dash}];
     * notes: [{x, y, text, color, align, dx, dy}] in coordinate del grafico; bands: [{y0, y1, color}].
     */
    drawPlot({ series = [], guides = [], notes = [], X0, X1, Y0, Y1, xLabel, yLabel, legend, empty, xFmt }) {
      const W = plot.width, Hh = plot.height, padL = 70, padB = 40, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      if (empty) { pc.font = `500 21px ${MONO}`; pc.fillStyle = '#9aa1ab'; pc.textAlign = 'center'; pc.textBaseline = 'middle'; pc.fillText(empty, W / 2, Hh / 2); pc.textBaseline = 'alphabetic'; return; }
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 19px ${MONO}`; pc.fillStyle = '#6b7380';
      const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 145))), ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
      const dec = (s) => (s < 0.01 ? 3 : s < 0.1 ? 2 : s < 1 ? 1 : 0);
      pc.textAlign = 'center';
      const xlw = pc.measureText(xLabel).width + 34;
      for (let x = Math.ceil(X0 / xs) * xs; x <= X1 + 1e-9 * xs; x += xs) {
        const px = xOf(x); pc.strokeStyle = 'rgba(18,21,26,0.08)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(px, padT); pc.lineTo(px, Hh - padB); pc.stroke();
        if (px < W - padR - xlw) pc.fillText(xFmt ? xFmt(x, xs) : num(Math.abs(x) < xs / 2 ? 0 : x, dec(xs)), px, Hh - 12);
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
        if (s.fill != null) {
          pc.fillStyle = s.fill; pc.beginPath(); pc.moveTo(xOf(s.x[0]), yOf(0));
          s.x.forEach((x, i) => pc.lineTo(xOf(x), yOf(s.y[i]))); pc.lineTo(xOf(s.x[s.x.length - 1]), yOf(0)); pc.closePath(); pc.fill();
        }
        pc.strokeStyle = s.color; pc.lineWidth = s.width || 3; pc.globalAlpha = s.alpha ?? 1; pc.setLineDash(s.dash || []);
        pc.beginPath(); s.x.forEach((x, i) => (i ? pc.lineTo(xOf(x), yOf(s.y[i])) : pc.moveTo(xOf(x), yOf(s.y[i])))); pc.stroke(); pc.setLineDash([]); pc.globalAlpha = 1;
      }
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
