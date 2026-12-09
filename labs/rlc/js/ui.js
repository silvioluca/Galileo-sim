// ui.js — pannello dei controlli, i conti passo per passo, il riquadro (lo schema in serie con il diagramma dei fasori,
// i grafici: nel tempo, la curva di risonanza, la fase), la fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';
import { R_VALUES, C_VALUES, COILS } from './circuit.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v);
const sig = (v, n = 3) => { if (!isFinite(v) || v === 0) return num(0, 0); const d = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(v)) + 1e-9)); return num(v, d); };
const neg = (s) => s.replace('-', '−');
const volt = (v) => neg(Math.abs(v) < 0.995 && Math.abs(v) >= 0.0005 ? `${sig(v * 1000)} mV` : `${num(v, 2)} V`);
const amp = (i) => { const a = Math.abs(i); return neg(a < 5e-7 ? `${num(0, 1)} mA` : a < 1e-3 ? `${sig(i * 1e6)} µA` : a < 0.9995 ? `${sig(i * 1000)} mA` : `${num(i, 3)} A`); };
const watt = (p) => (p < 0.9995 ? `${sig(p * 1000)} mW` : `${num(p, 2)} W`);
const hz = (f) => (f >= 1000 ? `${sig(f / 1000)} kHz` : `${sig(f, 3)} Hz`);
const secs = (t) => (t < 1e-3 ? `${sig(t * 1e6)} µs` : t < 1 ? `${sig(t * 1000)} ms` : `${sig(t)} s`);
const ohm = (r) => (r >= 1000 ? `${sig(r / 1000)} kΩ` : `${sig(r)} Ω`);
const henry = (L) => (L < 1 ? `${sig(L * 1000)} mH` : `${sig(L)} H`);
const farad = (C) => `${sig(C * 1e6)} µF`;
const deg = (r) => { const v = Math.round((r * 180) / Math.PI); return `${neg(num(v === 0 ? 0 : v, 0))}°`; };
export const fmt = { num, sig, volt, amp, watt, hz, secs, ohm, henry, farad, deg };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
export const COLORS = { g: '#b8860b', R: '#0e8fb3', L: '#1f9e4a', C: '#7a3fb5', i: '#c62a1e', th: 'rgba(18,21,26,0.5)', pt: '#c62a1e' };

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);
  const T = ctx.text;

  seg('n', 'La bobina', Object.keys(COILS).map((n) => [Number(n), `${n} spire`, `bobina da scuola da ${n} spire: ${sig(COILS[n].L * 1000)} mH in aria, ${num(COILS[n].R, 1)} Ω di filo`]), 3);
  toggle('core', 'Nucleo di ferro', 'un nucleo diritto di lamierini nel rocchetto: l\'induttanza cresce di circa 3,6 volte (N)');
  seg('C', 'Il condensatore', C_VALUES.map((v) => [v, `${num(v, v < 1 ? 2 : v % 1 ? 1 : 0)} µF`, `condensatore a film da ${num(v, v < 1 ? 2 : 1)} µF, 250 V, ± 5 %`]), 5);
  seg('R', 'Il resistore', [...R_VALUES.map((v) => [v, `${v} Ω`, `resistore di ceramica da ${v} Ω, 5 W`]), ['lamp', 'Lampadina', 'una lampadina da 6 V · 0,6 W al posto del resistore: si accende solo vicino alla risonanza']], 4);
  seg('shape', 'La forma della tensione', [['sine', 'Sinusoide', 'la tensione alternata sinusoidale'], ['square', 'Quadra', 'salta fra + V₀ e − V₀: a ogni salto il circuito oscilla da solo, smorzandosi'], ['tri', 'Triangolo', 'sale e scende a velocità costante']], 3);
  toggle('on', 'Uscita accesa', 'il generatore di funzioni (Spazio)');
  slider('A', { range: () => [0, 10, 0.01], read: () => state.A, write: (v) => { state.A = v; }, label: () => 'Ampiezza', text: T.A });
  slider('fl', { range: () => [1, 4, 0.002], read: () => Math.log10(state.f), write: (v) => { state.f = Number((10 ** v).toPrecision(3)); }, label: () => 'Frequenza', text: T.f, button: { text: 'f₀', title: 'Porta il generatore alla frequenza di risonanza (R)', click: () => on('toRes') } });
  toggle('sweep', 'Scansione della frequenza', 'il generatore passa da sé per una trentina di frequenze attorno a f₀ e si annota la corrente e la fase');
  seg('dmmAt', 'Il multimetro (V~) ai capi di', [['g', 'Generatore', 'fra i morsetti 1 e 4: la tensione del generatore'], ['L', 'L', 'fra i morsetti 1 e 2: la bobina'], ['C', 'C', 'fra i morsetti 2 e 3: il condensatore'], ['R', 'R', 'fra i morsetti 3 e 4: il resistore']], 4);
  toggle('xy', 'Oscilloscopio in XY', 'CH1 in orizzontale, CH2 in verticale: un\'ellisse, che alla risonanza diventa un segmento');
  toggle('autoset', 'Regolazione automatica', 'l\'oscilloscopio sceglie da solo volt e tempo per divisione');
  slider('v1I', { range: () => [0, ctx.VDIVS.length - 1, 1], read: () => state.v1I, write: (v) => { state.v1I = v; }, label: () => 'CH1 · volt per divisione', text: T.v1, disabled: () => state.autoset });
  slider('v2I', { range: () => [0, ctx.VDIVS.length - 1, 1], read: () => state.v2I, write: (v) => { state.v2I = v; }, label: () => 'CH2 · volt per divisione', text: T.v2, disabled: () => state.autoset });
  slider('tI', { range: () => [0, ctx.TDIVS.length - 1, 1], read: () => state.tI, write: (v) => { state.tI = v; }, label: () => 'Tempo per divisione', text: T.t, disabled: () => state.autoset });
  seg('speed', 'Lo scorrere del tempo', [[1, 'tempo vero', 'il tempo scorre come quello vero'], [0.01, '÷ 100', 'al rallentatore: cento volte più lento'], [0.001, '÷ 1000', 'mille volte più lento: i fasori girano piano'], [0.0001, '÷ 10 000', 'diecimila volte più lento']], 4);
  toggle('dots', 'La corrente', 'i puntini vanno nel verso convenzionale, più veloci dove la corrente è più forte');
  toggle('outline', 'Contorno', 'evidenzia la bobina, il condensatore e il resistore');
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
  for (const id of ['pause', 'hold', 'clear', 'fullscreen']) $(`#${id}`).addEventListener('click', () => on(id));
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
  const KINDS = [['tempo', 'Generatore e R'], ['vlc', 'R, L, C'], ['res', 'Risonanza'], ['fase', 'Fase']];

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

    /** I conti con i valori nominali. d: { N (da nominal()), f, A, shape, on, lamp, dmmAt, Rgen } */
    setSolution(d) {
      const N = d.N, out = [], V0 = d.A, Veff = V0 / Math.SQRT2, I = Veff / N.Z;
      out.push(`<h3>I pezzi</h3><p>L = ${henry(N.L)}${d.core ? ' (con il nucleo)' : ''}, C = ${farad(N.C)}, R = ${d.lamp ? `lampadina, ora ${ohm(N.Rload)}` : ohm(N.Rload)}. In serie ci sono anche il filo della bobina, ${ohm(N.RL)}${N.Rfe > 0.05 ? `, le perdite del ferro, ≈ ${ohm(N.Rfe)}` : ''}, e l'uscita del generatore, ${ohm(d.Rgen)}: in tutto R<sub>tot</sub> = ${ohm(N.Rt)}.</p>`);
      out.push(`<h3>La risonanza</h3><p class="eq">f<sub>0</sub> = 1 / (2π √(LC)) = <b>${hz(N.f0)}</b></p>${d.f0true && Math.abs(d.f0true / N.f0 - 1) > 0.002 ? `<p class="small">Con i pezzi veri, che hanno la loro tolleranza, la risonanza cade a ${hz(d.f0true)}: il tasto f₀ porta il generatore lì.</p>` : ''}<p>A questa frequenza la reattanza della bobina e quella del condensatore sono uguali e si annullano: resta solo la resistenza, la corrente è la più grande possibile ed è in fase con la tensione.</p>`);
      if (d.shape === 'sine') {
        out.push(`<h3>Adesso, a ${hz(d.f)}</h3><p class="eq">X<sub>L</sub> = ωL = ${ohm(N.XL)}<br>X<sub>C</sub> = 1/(ωC) = ${ohm(N.XC)}<br>Z = √(R<sub>tot</sub>² + (X<sub>L</sub> − X<sub>C</sub>)²) = <b>${ohm(N.Z)}</b></p>`);
        out.push(`<p class="eq">I<sub>eff</sub> = V<sub>eff</sub> / Z = ${volt(Veff)} / ${ohm(N.Z)} = <b>${amp(I)}</b><br>tg φ = (X<sub>L</sub> − X<sub>C</sub>) / R<sub>tot</sub>: φ = <b>${deg(N.phi)}</b></p>`);
        const where = Math.abs(N.phi) < 0.05 ? 'Siamo alla risonanza: corrente e tensione sono in fase.' : N.phi > 0 ? 'Sopra la risonanza prevale la bobina: la corrente è in <b>ritardo</b> sulla tensione.' : 'Sotto la risonanza prevale il condensatore: la corrente è in <b>anticipo</b> sulla tensione.';
        out.push(`<p>${where}</p>`);
        out.push(`<table class="sol"><thead><tr><th>ai capi di</th><th>V<sub>eff</sub></th></tr></thead><tbody><tr><td>R<sub>tot</sub> (V<sub>R</sub> ∝ I)</td><td>${volt(I * N.Rt)}</td></tr><tr><td>L (solo reattanza)</td><td>${volt(I * N.XL)}</td></tr><tr><td>C</td><td>${volt(I * N.XC)}</td></tr><tr><td>generatore</td><td>${volt(Veff)}</td></tr></tbody></table>`);
        out.push(`<p class="small">Le tensioni efficaci non si sommano: sono sfasate. Si sommano i fasori, come nel disegno a destra dello schema.</p>`);
      } else {
        const a = N.Rt / (2 * N.L), w0 = 2 * Math.PI * N.f0, wd2 = w0 * w0 - a * a;
        out.push(`<h3>Le oscillazioni smorzate</h3><p>A ogni salto dell'onda quadra il circuito è come un pendolo spinto: oscilla da solo con la sua frequenza, e si smorza.</p>`);
        if (wd2 > 0) out.push(`<p class="eq">f<sub>d</sub> = √(ω<sub>0</sub>² − (R/2L)²) / 2π = <b>${hz(Math.sqrt(wd2) / (2 * Math.PI))}</b><br>τ = 2L / R<sub>tot</sub> = ${secs(1 / a)}</p><p>In un τ l'ampiezza si riduce a 1/e. Con R<sub>tot</sub> sopra 2√(L/C) = ${ohm(N.Rcrit)} non oscilla più: torna a zero senza passare dall'altra parte (smorzamento critico e sovrasmorzato).</p>`);
        else out.push(`<p>R<sub>tot</sub> = ${ohm(N.Rt)} supera 2√(L/C) = ${ohm(N.Rcrit)}: il circuito è <b>sovrasmorzato</b>, la corrente torna a zero senza oscillare.</p>`);
      }
      out.push(`<h3>Il fattore di merito</h3><p class="eq">Q = (1/R<sub>tot</sub>) √(L/C) = <b>${num(N.Q, N.Q < 10 ? 2 : 1)}</b><br>banda Δf ≈ f<sub>0</sub> / Q = ${hz(N.f0 / N.Q)}</p><p>Alla risonanza le tensioni sulla bobina e sul condensatore sono Q volte quella del generatore${N.Q > 1.2 ? ': più grandi della tensione che le alimenta' : ''}.</p>`);
      out.push('<p class="small">Valori nominali; nel circuito vero i pezzi hanno la loro tolleranza e la lampadina cambia resistenza scaldandosi.</p>');
      const h = out.join('');
      if (h !== solHtml) { solHtml = h; $('#solution').innerHTML = h; }
    },

    /**
     * Lo schema in serie, con i morsetti 1–4, le sonde, il multimetro; a destra i fasori a regime (I lungo l'asse,
     * o girevoli al rallentatore). d: { n, core, C, R, lamp, dmmAt, dmmTxt, i, Iref, ph: {VR, VL, VC, Vg, phi}, rot, glow }
     */
    drawSchema(d) {
      const W = sch.width, H = sch.height;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, H);
      const ink = '#2a2f36', mute = '#6b7380', red = '#c62a1e', vb = '#1f6fb8', bgc = '#f7f7f5';
      sc.lineCap = 'round'; sc.lineJoin = 'round';
      const line = (pts, col = ink, w = 3.5) => { sc.strokeStyle = col; sc.lineWidth = w; sc.beginPath(); pts.forEach(([x, y], i) => (i ? sc.lineTo(x, y) : sc.moveTo(x, y))); sc.stroke(); };
      const dot = (x, y, r = 6) => { sc.fillStyle = ink; sc.beginPath(); sc.arc(x, y, r, 0, Math.PI * 2); sc.fill(); };
      const label = (txt, x, y, { align = 'center', size = 20, col = ink, weight = 600, bg = null } = {}) => {
        sc.font = `${weight} ${size}px ${MONO}`; sc.textAlign = align; sc.textBaseline = 'middle';
        if (bg) { const w = sc.measureText(txt).width, x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x; sc.fillStyle = bg; sc.fillRect(x0 - 4, y - size * 0.62, w + 8, size * 1.24); }
        sc.fillStyle = col; sc.fillText(txt, x, y + 1);
      };
      // il circuito: il generatore a sinistra, la bobina e il condensatore in alto, il resistore a destra, la massa in basso
      const yT = 108, yB = 330, xG = 56, x1 = 108, xL = 178, x2 = 252, xC = 300, x3 = 392, yR = (yT + yB) / 2 + 6;
      line([[xG, yT], [xL - 38, yT]]); line([[xL + 38, yT], [xC - 11, yT]]); line([[xC + 11, yT], [x3, yT], [x3, yR - 36]]); line([[x3, yR + 36], [x3, yB], [xG, yB]]);
      line([[xG, yT], [xG, yR - 32]]); line([[xG, yR + 32], [xG, yB]]);
      sc.fillStyle = '#ffffff'; sc.strokeStyle = ink; sc.lineWidth = 3.5; sc.beginPath(); sc.arc(xG, yR, 32, 0, Math.PI * 2); sc.fill(); sc.stroke();
      sc.beginPath(); for (let i = 0; i <= 30; i++) { const u = i / 30; sc[i ? 'lineTo' : 'moveTo'](xG - 19 + 38 * u, yR - Math.sin(u * Math.PI * 2) * 11); } sc.stroke();
      // la bobina, con le righe del nucleo se c'è
      sc.beginPath(); for (let k = 0; k < 4; k++) sc.arc(xL - 28.5 + 19 * k, yT, 9.5, Math.PI, 0); sc.stroke();
      if (d.core) { line([[xL - 36, yT - 17], [xL + 36, yT - 17]], ink, 2.5); line([[xL - 36, yT - 22], [xL + 36, yT - 22]], ink, 2.5); }
      line([[xC - 11, yT - 24], [xC - 11, yT + 24]], ink, 5); line([[xC + 11, yT - 24], [xC + 11, yT + 24]], ink, 5);
      if (d.lamp) {
        const g = Math.min(1, d.glow);
        if (g > 0.02) { const gr = sc.createRadialGradient(x3, yR, 4, x3, yR, 52); gr.addColorStop(0, `rgba(255,190,80,${0.75 * g})`); gr.addColorStop(1, 'rgba(255,190,80,0)'); sc.fillStyle = gr; sc.beginPath(); sc.arc(x3, yR, 52, 0, Math.PI * 2); sc.fill(); }
        line([[x3, yR - 36], [x3, yR - 22]]); line([[x3, yR + 22], [x3, yR + 36]]);
        sc.fillStyle = '#ffffff'; sc.beginPath(); sc.arc(x3, yR, 22, 0, Math.PI * 2); sc.fill(); sc.stroke();
        const k = 15.5; line([[x3 - k, yR - k], [x3 + k, yR + k]]); line([[x3 + k, yR - k], [x3 - k, yR + k]]);
      } else { sc.fillStyle = '#ffffff'; sc.fillRect(x3 - 12, yR - 36, 24, 72); sc.strokeRect(x3 - 12, yR - 36, 24, 72); }
      // i nomi dei pezzi, dentro la maglia
      label(`L ${d.Ltxt}`, xL, yT + 34); label(`C ${d.Ctxt}`, xC + 6, yT + 34);
      label(d.lamp ? 'lampadina' : `R ${d.Rtxt}`, x3 - 30, yR + 30, { align: 'right' });
      // i morsetti 1–4 e la massa
      for (const [k, x, y, dx, dy] of [[1, x1, yT, 0, -22], [2, x2, yT, 0, -22], [3, x3, yT, 16, -20], [4, x3, yB, 18, 20]]) { dot(x, y, 6); label(String(k), x + dx, y + dy, { size: 18, col: mute, weight: 700 }); }
      const gx = x3 + 36;
      line([[x3, yB], [gx, yB], [gx, yB + 10]], ink, 3); line([[gx - 15, yB + 10], [gx + 15, yB + 10]], ink, 3); line([[gx - 9, yB + 16], [gx + 9, yB + 16]], ink, 3); line([[gx - 3, yB + 22], [gx + 3, yB + 22]], ink, 3);
      // le sonde
      const probe = (x, txt, col) => { line([[x, yT], [x, yT - 40]], col, 3); sc.fillStyle = col; sc.beginPath(); sc.roundRect(x - 28, yT - 70, 56, 28, 6); sc.fill(); label(txt, x, yT - 56, { size: 17, col: '#ffffff', weight: 700 }); };
      probe(x1, 'CH1', '#b8860b'); probe(x3 - 40, 'CH2', '#0e8fb3'); dot(x3 - 40, yT, 4.5);
      // il multimetro: una parentesi blu accanto al pezzo misurato, con la lettura
      const vt = `V~ ${d.dmmTxt}`;
      if (d.dmmAt === 'L' || d.dmmAt === 'C') {
        const [a, b] = d.dmmAt === 'L' ? [x1 + 4, x2 - 4] : [x2 + 4, x3 - 50]; const y = yT + 62;
        line([[a, y - 6], [a, y], [b, y], [b, y - 6]], vb, 2.5); label(vt, (a + b) / 2, y + 22, { size: 19, col: vb, bg: bgc });
      } else if (d.dmmAt === 'R') {
        const x = x3 - 22; line([[x + 5, yR - 36], [x, yR - 36], [x, yR + 36], [x + 5, yR + 36]], vb, 2.5); label(vt, x3 - 30, yR - 12, { align: 'right', size: 19, col: vb, bg: bgc });
      } else {
        const x = xG + 42; line([[x - 5, yR - 36], [x, yR - 36], [x, yR + 36], [x - 5, yR + 36]], vb, 2.5); label(vt, x + 10, yR, { align: 'left', size: 19, col: vb, bg: bgc });
      }
      // la corrente adesso, sul filo di ritorno
      const a = Math.min(1, Math.abs(d.i) / Math.max(1e-9, d.Iref)), ax = (xG + x3) / 2;
      if (a > 0.02) {
        const dir = d.i >= 0 ? -1 : 1;
        sc.globalAlpha = Math.max(0.3, a); sc.fillStyle = red; sc.beginPath(); sc.moveTo(ax + dir * 12, yB); sc.lineTo(ax - dir * 10, yB - 10); sc.lineTo(ax - dir * 10, yB + 10); sc.closePath(); sc.fill(); sc.globalAlpha = 1;
      }
      label(`i = ${amp(d.i)}`, ax, yB + 28, { size: 19, col: red });
      label('serie RLC', 14, 22, { align: 'left', size: 18, col: mute, weight: 500 });
      // i fasori
      const cx = 600, cy = 196, R0 = 140, ph = d.ph;
      sc.strokeStyle = 'rgba(18,21,26,0.12)'; sc.lineWidth = 1; sc.beginPath(); sc.moveTo(cx - R0 - 10, cy); sc.lineTo(cx + R0 + 10, cy); sc.moveTo(cx, cy - R0 - 10); sc.lineTo(cx, cy + R0 + 10); sc.stroke();
      line([[468, 40], [468, H - 40]], 'rgba(18,21,26,0.1)', 1.5);
      label(d.rot ? 'fasori, girano' : 'fasori a regime', W - 12, 22, { align: 'right', size: 18, col: mute, weight: 500 });
      if (ph && ph.Vg > 1e-6) {
        const s = R0 / Math.max(ph.Vg, Math.hypot(ph.VR, Math.max(ph.VL, ph.VC))), th0 = d.rot || 0;
        const arrow = (x0, y0, len, ang, col, txt, off = 0) => {
          const a2 = ang + th0, xe = x0 + Math.cos(a2) * len, ye = y0 - Math.sin(a2) * len;
          if (len < 3) return [xe, ye];
          const hl = Math.min(14, len * 0.45), ha = 0.42;
          line([[x0, y0], [xe - Math.cos(a2) * hl * 0.6, ye + Math.sin(a2) * hl * 0.6]], col, 3.5);
          sc.fillStyle = col; sc.beginPath(); sc.moveTo(xe, ye); sc.lineTo(xe - hl * Math.cos(a2 - ha), ye + hl * Math.sin(a2 - ha)); sc.lineTo(xe - hl * Math.cos(a2 + ha), ye + hl * Math.sin(a2 + ha)); sc.closePath(); sc.fill();
          if (txt) {
            const px = -Math.sin(a2), py = -Math.cos(a2);  // la perpendicolare, per scostare la scritta
            label(txt, xe + Math.cos(a2) * 16 + px * off, ye - Math.sin(a2) * 16 + py * off, { size: 18, col, weight: 700, bg: 'rgba(247,247,245,0.85)' });
          }
          return [xe, ye];
        };
        const [rx, ry] = arrow(cx, cy, ph.VR * s, 0, '#0e8fb3', null);
        arrow(rx, ry, ph.VL * s, Math.PI / 2, '#1f9e4a', 'VL');
        arrow(rx, ry, ph.VC * s, -Math.PI / 2, '#7a3fb5', 'VC');
        if (ph.VR * s > 44) label('VR', (cx + rx) / 2, (cy + ry) / 2 + 16, { size: 18, col: '#0e8fb3', weight: 700, bg: 'rgba(247,247,245,0.85)' });
        arrow(cx, cy, ph.Vg * s, ph.phi, '#b8860b', 'Vgen', ph.phi > 0 ? -34 : 34);
        if (Math.abs(ph.phi) > 0.04) { sc.strokeStyle = 'rgba(18,21,26,0.55)'; sc.lineWidth = 2; sc.beginPath(); sc.arc(cx, cy, 38, -th0, -th0 - ph.phi, ph.phi > 0); sc.stroke(); }
        arrow(cx, cy, 52, 0, red, null);
        label('I', cx + Math.cos(th0) * 60 + Math.sin(th0) * 14, cy - Math.sin(th0) * 60 + Math.cos(th0) * 14, { size: 18, col: red, weight: 700 });
        label(`φ = ${deg(ph.phi)}`, 484, H - 22, { align: 'left', size: 19, col: ink });
      } else label(d.on ? 'solo con la sinusoide' : 'uscita spenta', cx, cy + 70, { size: 18, col: mute, weight: 500, bg: bgc });
      sc.lineCap = 'butt'; sc.lineJoin = 'miter'; sc.textBaseline = 'alphabetic';
    },

    /**
     * Il grafico. series: [{x, y, color, width, dash, alpha, fill}]; points: [{x, y, color, r, ring}];
     * guides: [{x0, y0, x1, y1, color, dash}]; notes: [{x, y, text, color, align, dx, dy}]; xLog: asse x logaritmico.
     */
    drawPlot({ series = [], points = [], guides = [], notes = [], X0, X1, Y0, Y1, xLabel, yLabel, legend, empty, xLog = false }) {
      const W = plot.width, Hh = plot.height, padL = 70, padB = 40, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      if (empty) { pc.font = `500 21px ${MONO}`; pc.fillStyle = '#9aa1ab'; pc.textAlign = 'center'; pc.textBaseline = 'middle'; pc.fillText(empty, W / 2, Hh / 2); pc.textBaseline = 'alphabetic'; return; }
      const fx = (x) => (xLog ? Math.log10(x) : x), A0 = fx(X0), A1 = fx(X1);
      const xOf = (x) => padL + ((fx(x) - A0) / (A1 - A0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 19px ${MONO}`; pc.fillStyle = '#6b7380';
      const ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
      const dec = (s) => (s < 0.01 ? 3 : s < 0.1 ? 2 : s < 1 ? 1 : 0);
      pc.textAlign = 'center';
      const xlw = pc.measureText(xLabel).width + 34;
      const ticks = [];
      if (xLog) {
        for (let e = Math.floor(A0); e <= Math.ceil(A1); e++) for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (v >= X0 * 0.999 && v <= X1 * 1.001) ticks.push([v, v >= 1000 ? `${sig(v / 1000, 1)}k` : String(v)]); }
        for (let e = Math.floor(A0); e <= Math.ceil(A1); e++) for (let m = 1; m < 10; m++) { const v = m * 10 ** e; if (v >= X0 && v <= X1) { const px = xOf(v); pc.strokeStyle = 'rgba(18,21,26,0.05)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(px, padT); pc.lineTo(px, Hh - padB); pc.stroke(); } }
      } else {
        const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 145)));
        for (let x = Math.ceil(X0 / xs) * xs; x <= X1 + 1e-9 * xs; x += xs) ticks.push([x, num(Math.abs(x) < xs / 2 ? 0 : x, dec(xs))]);
      }
      for (const [x, t] of ticks) {
        const px = xOf(x); pc.strokeStyle = 'rgba(18,21,26,0.1)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(px, padT); pc.lineTo(px, Hh - padB); pc.stroke();
        if (px < W - padR - xlw) { pc.fillStyle = '#6b7380'; pc.fillText(t, px, Hh - 12); }
      }
      pc.textAlign = 'right';
      for (let y = Math.ceil(Y0 / ys) * ys; y <= Y1 + 1e-9; y += ys) {
        const py = yOf(y); pc.strokeStyle = Math.abs(y) < ys / 2 ? 'rgba(18,21,26,0.3)' : 'rgba(18,21,26,0.08)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(padL, py); pc.lineTo(W - padR, py); pc.stroke();
        pc.fillStyle = '#6b7380'; pc.fillText(neg(num(Math.abs(y) < ys / 2 ? 0 : y, dec(ys))), padL - 8, py + 6);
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
        if (s.fill) { pc.fillStyle = s.fill; pc.beginPath(); pc.moveTo(xOf(s.x[0]), yOf(0)); s.x.forEach((x, i) => pc.lineTo(xOf(x), yOf(s.y[i]))); pc.lineTo(xOf(s.x[s.x.length - 1]), yOf(0)); pc.closePath(); pc.fill(); }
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
