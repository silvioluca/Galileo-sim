// ui.js — pannello dei controlli, i conti passo per passo, il riquadro (lo spaccato del condensatore con la
// circonferenza di Ampère e il bilancio delle correnti; i grafici: nel tempo, il profilo di B, la corrente concatenata),
// la fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';
import { RADII, GAPS, RS, F_MIN, F_MAX, A_MAX, R_PROBE_MAX } from './physics.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v);
const sig = (v, n = 3) => { if (!isFinite(v) || v === 0) return num(0, 0); const d = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(v)) + 1e-9)); return num(v, d); };
const neg = (s) => s.replace('-', '−');
const volt = (v) => neg(Math.abs(v) < 0.995 && Math.abs(v) >= 0.0005 ? `${sig(v * 1000)} mV` : `${num(v, 2)} V`);
const amp = (i) => { const a = Math.abs(i); return neg(a < 5e-10 ? `${num(0, 1)} mA` : a < 1e-6 ? `${sig(i * 1e9)} nA` : a < 1e-3 ? `${sig(i * 1e6)} µA` : a < 0.9995 ? `${sig(i * 1000)} mA` : `${num(i, 3)} A`); };
const hz = (f) => (f >= 1e6 ? `${sig(f / 1e6)} MHz` : f >= 1000 ? `${sig(f / 1000)} kHz` : `${sig(f, 3)} Hz`);
const secs = (t) => (t < 1e-6 ? `${sig(t * 1e9)} ns` : t < 1e-3 ? `${sig(t * 1e6)} µs` : t < 1 ? `${sig(t * 1000)} ms` : `${sig(t)} s`);
const ohm = (r) => (r >= 1000 ? `${sig(r / 1000)} kΩ` : `${sig(r)} Ω`);
const pf = (C) => `${sig(C * 1e12)} pF`;
const nT = (B) => { const a = Math.abs(B); return a < 1e-12 ? `${sig(B * 1e12)} pT` : `${sig(B * 1e9)} nT`; };
const cm = (x, d = 1) => `${num(x * 100, d)} cm`;
const deg = (r) => { const v = Math.round((r * 180) / Math.PI); return `${neg(num(v === 0 ? 0 : v, 0))}°`; };
export const fmt = { num, sig, volt, amp, hz, secs, ohm, pf, nT, cm, deg };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
export const COLORS = { E: '#d2541f', I: '#c62a1e', B: '#2a56b8', J: '#8a3fc0', loop: '#14935a', th: 'rgba(18,21,26,0.5)', gap: '#2a56b8', wire: '#c62a1e' };

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);
  const T = ctx.text;

  seg('R', 'Le armature', RADII.map((r) => [r, `Ø ${num(r * 200, 0)} cm`, `dischi di alluminio di ${num(r * 200, 0)} cm di diametro, 3 mm di spessore`]), 3);
  seg('d', 'La distanza fra le armature', GAPS.map((d) => [d, `${num(d * 100, 0)} cm`, `le facce interne a ${num(d * 100, 0)} cm l'una dall'altra`]), 3);
  seg('Rs', 'Il resistore di misura', RS.map((r) => [r, ohm(r), `in serie, verso massa: CH1 legge la sua tensione, R · i, cioè la corrente`]), 3);
  seg('shape', 'La forma della tensione', [['sine', 'Sinusoide', 'la tensione alternata sinusoidale'], ['square', 'Quadra', 'salta fra + V₀ e − V₀: il condensatore si carica e si scarica a ogni salto'], ['tri', 'Triangolo', 'sale e scende a velocità costante: il campo E cresce a ritmo costante']], 3);
  toggle('on', 'Uscita accesa', 'il generatore di funzioni (Spazio)');
  slider('A', { range: () => [0, A_MAX, 0.01], read: () => state.A, write: (v) => { state.A = v; }, label: () => 'Ampiezza', text: T.A });
  slider('fl', { range: () => [Math.log10(F_MIN), Math.log10(F_MAX), 0.002], read: () => Math.log10(state.f), write: (v) => { state.f = Number((10 ** v).toPrecision(3)); }, label: () => 'Frequenza', text: T.f });
  seg('where', 'Dove sta la bobina', [['gap', 'Fra le armature', 'sul piano di mezzo, dove non passa nessuna corrente di conduzione (G)'], ['wire', 'Attorno al filo', 'a 20 cm dall\'armatura di sinistra, attorno al tondino di rame (G)']], 2);
  slider('r', { range: () => [0, R_PROBE_MAX, 0.0025], read: () => state.r, write: (v) => { state.r = v; }, label: () => 'Distanza dall\'asse', text: T.r, button: { text: 'R', title: 'Porta la bobina al bordo delle armature', click: () => on('toEdge') } });
  toggle('integ', 'Integratore', 'l\'amplificatore integra la f.e.m. della bobina: CH2 mostra B (10 mV per nT). Spento: CH2 mostra la f.e.m., che è proporzionale a dB/dt (I)');
  toggle('scan', 'Scansione radiale', 'la bobina passa da sé per una dozzina di distanze dall\'asse, aspetta che il lettore si assesti e annota B (S)');
  toggle('autoset', 'Regolazione automatica', 'l\'oscilloscopio sceglie da solo volt e tempo per divisione');
  slider('v1I', { range: () => [0, ctx.VDIVS.length - 1, 1], read: () => state.v1I, write: (v) => { state.v1I = v; }, label: () => 'CH1 · volt per divisione', text: T.v1, disabled: () => state.autoset });
  slider('v2I', { range: () => [0, ctx.VDIVS.length - 1, 1], read: () => state.v2I, write: (v) => { state.v2I = v; }, label: () => 'CH2 · volt per divisione', text: T.v2, disabled: () => state.autoset });
  slider('tI', { range: () => [0, ctx.TDIVS.length - 1, 1], read: () => state.tI, write: (v) => { state.tI = v; }, label: () => 'Tempo per divisione', text: T.t, disabled: () => state.autoset });
  toggle('showE', 'Campo elettrico E', 'le linee di E fra le armature e attorno ai bordi: più intense quando il condensatore è più carico (E)');
  toggle('showB', 'Campo magnetico B', 'le circonferenze di B fra le armature e attorno ai fili: più intense dove il campo è più forte (B)');
  toggle('showJ', 'Corrente di spostamento', 'le frecce viola fra le armature: ε₀ dE/dt, lunghe quanto la corrente nel filo');
  toggle('dots', 'Corrente nei fili', 'i puntini vanno avanti e indietro con la carica che arriva sulle armature');
  seg('surf', 'La superficie di Ampère', [['off', 'Nessuna', 'niente circonferenza'], ['flat', 'Piatta', 'un disco appoggiato alla circonferenza che passa per la bobina (A)'], ['bag', 'A sacco', 'una superficie a sacco con lo stesso bordo, che gira attorno all\'armatura (A)']], 3);
  toggle('xray', 'Armature trasparenti', 'per vedere i campi fra le armature (X)');
  seg('Tv', 'Al rallentatore: un periodo ogni', [[1, '1 s', 'i campi nel 3D e nello schema'], [3, '3 s', 'i campi nel 3D e nello schema'], [10, '10 s', 'i campi nel 3D e nello schema']], 3);
  toggle('outline', 'Contorno', 'evidenzia le armature e la bobina esploratrice');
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
  for (const id of ['pause', 'hold', 'mark', 'clear', 'fullscreen']) $(`#${id}`).addEventListener('click', () => on(id));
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
  const KINDS = [['tempo', 'Nel tempo'], ['profilo', 'B(r)'], ['conc', 'Corrente concatenata']];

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

    /** I conti. d: { R, d, C, Cideal, f, A, Rs, Rt, shape, on, Irms, r, where, Gnow, Bth, Bideal, Jd, dEdt } */
    setSolution(d) {
      const out = [], w = 2 * Math.PI * d.f, Xc = 1 / (w * d.C);
      out.push(`<h3>La capacità</h3><p class="eq">C<sub>ideale</sub> = ε₀ π R² / d = ${pf(d.Cideal)}<br>con i bordi: C = <b>${pf(d.C)}</b> (+${num((d.C / d.Cideal - 1) * 100, 0)} %)</p><p>Il calcolo del campo, bordi compresi, trova più carica di quella del modello ideale: una parte sta sul bordo e sulle facce esterne delle armature, e le sue linee di campo girano fuori.</p>`);
      if (d.shape === 'sine') {
        const Z = Math.hypot(d.Rt, Xc), I = d.on ? d.A / Math.SQRT2 / Z : 0;
        out.push(`<h3>La corrente nel filo</h3><p class="eq">X<sub>C</sub> = 1/(ωC) = ${ohm(Xc)}<br>Z = √((50 Ω + R<sub>s</sub>)² + X<sub>C</sub>²) = ${ohm(Z)}<br>I<sub>eff</sub> = V<sub>eff</sub> / Z = <b>${amp(I)}</b></p><p>Il condensatore fa quasi tutto: la corrente è in anticipo di ${deg(Math.atan2(Xc, d.Rt))} sulla tensione. Raddoppiando la frequenza raddoppia.</p>`);
      } else out.push(`<h3>La corrente nel filo</h3><p>${d.shape === 'square' ? `A ogni salto il condensatore si carica attraverso 50 Ω + R<sub>s</sub>: τ = R C = <b>${secs(d.Rt * d.C)}</b>. La corrente c'è solo mentre la tensione cambia.` : 'Con il triangolo la tensione sul condensatore sale e scende a velocità costante: la corrente è quasi un\'onda quadra, i = C dV/dt.'} Adesso I<sub>eff</sub> = <b>${amp(d.Irms)}</b>.</p>`);
      out.push(`<h3>Fra le armature</h3><p>Nessuna carica attraversa lo spazio vuoto, ma il campo elettrico cambia: E = V<sub>C</sub>/d. La corrente di spostamento è</p><p class="eq">I<sub>s</sub> = ε₀ dΦ<sub>E</sub>/dt = C dV<sub>C</sub>/dt = I</p><p>tanta quanta quella nel filo. La sua densità è uniforme: J<sub>s</sub> = ε₀ dE/dt ≈ I / πR² = ${num(d.Jd * 1000, d.Jd * 1000 < 10 ? 2 : 1)} mA/m² efficaci.</p>`);
      const inside = d.r < d.R;
      out.push(`<h3>La legge di Ampère-Maxwell</h3><p class="eq">∮ B · dl = μ₀ (I<sub>c</sub> + ε₀ dΦ<sub>E</sub>/dt)</p><p>Sulla circonferenza di raggio r coassiale con le armature B è lo stesso in ogni punto: B · 2πr = μ₀ I<sub>concatenata</sub>.</p>`);
      out.push(`<p class="eq">${d.where === 'gap' ? (inside ? `fra le armature, r &lt; R:<br>B = μ₀ I r / (2π R²)` : 'fra le armature, r &gt; R:<br>B = μ₀ I / (2π r)') : 'attorno al filo:<br>B = μ₀ I / (2π r)'}<br>a r = ${cm(d.r)}: B<sub>eff</sub> = <b>${nT(d.Bideal)}</b></p>`);
      out.push(`<p>Con i bordi la bobina trova ${nT(d.Bth)}: la circonferenza concatena il ${num(d.Gnow * 100, 0)} % della corrente${d.where === 'gap' ? ', perché una parte del flusso di E passa oltre il bordo' : ''}.</p>`);
      out.push('<p class="small">Fuori dalle armature, a parità di r, il campo fra le armature e quello attorno al filo sono uguali: la corrente di spostamento fa le veci della corrente che lì non passa.</p>');
      const h = out.join('');
      if (h !== solHtml) { solHtml = h; $('#solution').innerHTML = h; }
    },

    /**
     * Lo spaccato del condensatore, con la circonferenza di Ampère e la superficie, e il bilancio delle correnti.
     * d: { R, d, lines, where, x, r, surf, I (relativa, −1…1), e (relativo), Bp (relativo), Ic, Is, Btxt, Itxt, conc }
     */
    drawSchema(d) {
      const W = sch.width, H = sch.height, bgc = '#f7f7f5';
      sc.fillStyle = bgc; sc.fillRect(0, 0, W, H);
      const ink = '#2a2f36', mute = '#6b7380';
      sc.lineCap = 'round'; sc.lineJoin = 'round';
      const line = (pts, col = ink, w = 3) => { sc.strokeStyle = col; sc.lineWidth = w; sc.beginPath(); pts.forEach(([x, y], i) => (i ? sc.lineTo(x, y) : sc.moveTo(x, y))); sc.stroke(); };
      const label = (txt, x, y, { align = 'center', size = 19, col = ink, weight = 600, bg = null } = {}) => {
        sc.font = `${weight} ${size}px ${MONO}`; sc.textAlign = align; sc.textBaseline = 'middle';
        if (bg) { const w = sc.measureText(txt).width, x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x; sc.fillStyle = bg; sc.fillRect(x0 - 4, y - size * 0.62, w + 8, size * 1.24); }
        sc.fillStyle = col; sc.fillText(txt, x, y + 1);
      };
      const arrowHead = (x, y, dx, dy, col, s = 11) => { sc.fillStyle = col; sc.beginPath(); sc.moveTo(x + dx * s, y + dy * s); sc.lineTo(x - dx * s * 0.6 - dy * s * 0.55, y - dy * s * 0.6 + dx * s * 0.55); sc.lineTo(x - dx * s * 0.6 + dy * s * 0.55, y - dy * s * 0.6 - dx * s * 0.55); sc.closePath(); sc.fill(); };
      // la scala: ρ vero, x vero fuori dalle armature ma con lo spazio fra le armature allargato
      const cx = 236, cy = 196, s = 165 / Math.max(1.45 * d.R, d.r + 0.02), sx = Math.min(0.62 * s, 196 / 0.3), gp = 34, half = d.d / 2 + 0.003;
      const X = (x) => { const a = Math.abs(x); return cx + Math.sign(x) * (a <= half ? (a / half) * gp / 2 : gp / 2 + (a - half) * sx); };
      const Y = (r) => cy - r * s;
      const R = d.R, xr = X(0.33), xl = X(-0.33);
      // la superficie di Ampère (sotto tutto il resto)
      const loopX = X(d.x), rr = d.r * s, ew = Math.max(6, rr * 0.2);
      if (d.surf !== 'off' && d.r > 0.003) {
        sc.fillStyle = 'rgba(20,147,90,0.16)'; sc.strokeStyle = 'rgba(20,147,90,0.55)'; sc.lineWidth = 2;
        if (d.surf === 'flat') { sc.beginPath(); sc.ellipse(loopX, cy, ew, rr, 0, 0, Math.PI * 2); sc.fill(); }
        else {
          const rc = Math.max(d.r, R + 0.025) * s, xo = X(d.xBag);
          sc.beginPath(); sc.moveTo(loopX, cy - rr); sc.lineTo(loopX, cy - rc); sc.lineTo(xo, cy - rc); sc.lineTo(xo, cy + rc); sc.lineTo(loopX, cy + rc); sc.lineTo(loopX, cy + rr); sc.closePath(); sc.fill();
          sc.setLineDash([6, 5]); sc.stroke(); sc.setLineDash([]);
          sc.beginPath(); sc.ellipse(xo, cy, Math.max(6, rc * 0.2), rc, 0, 0, Math.PI * 2); sc.stroke();
        }
      }
      // le linee di E, con i bordi
      const ea = Math.min(1, Math.abs(d.e));
      if (ea > 0.02) {
        sc.globalAlpha = 0.25 + 0.75 * ea; sc.strokeStyle = COLORS.E; sc.lineWidth = 2;
        for (const ln of d.lines) for (const sg of [1, -1]) {
          sc.beginPath();
          const full = [...ln.pts.slice(1).reverse().map(([r, x]) => [r, -x]), ...ln.pts];
          full.forEach(([r, x], i) => { const px = X(x), py = cy - sg * r * s; if (i) sc.lineTo(px, py); else sc.moveTo(px, py); });
          sc.stroke();
          const r0 = ln.pts[0][0];
          if (ln.frac < 0.8) arrowHead(cx, cy - sg * r0 * s, Math.sign(d.e), 0, COLORS.E, 7);
        }
        sc.globalAlpha = 1;
      }
      // la corrente di spostamento: frecce viola
      const ja = Math.min(1, Math.abs(d.I));
      if (ja > 0.03) {
        sc.globalAlpha = 0.3 + 0.7 * ja;
        for (const u of [-0.75, -0.4, 0, 0.4, 0.75]) { const y = cy - u * R * s, L = gp * 0.38 * ja; line([[cx - L * Math.sign(d.I), y], [cx + L * Math.sign(d.I) * 0.4, y]], COLORS.J, 3); arrowHead(cx + L * Math.sign(d.I) * 0.55, y, Math.sign(d.I), 0, COLORS.J, 8); }
        sc.globalAlpha = 1;
      }
      // le armature e il filo
      for (const sg of [-1, 1]) { sc.fillStyle = '#8d949c'; sc.fillRect(X(sg * (d.d / 2 + 0.0015)) - 3.5, Y(R), 7, 2 * R * s); }
      line([[xl, cy], [X(-half), cy]], '#b46a3c', 4); line([[X(half), cy], [xr, cy]], '#b46a3c', 4);
      // la corrente nei fili: frecce rosse
      if (ja > 0.03) {
        sc.globalAlpha = 0.3 + 0.7 * ja;
        for (const x of [(xl + X(-half)) / 2 - 30, (xr + X(half)) / 2 + 30]) arrowHead(x, cy, Math.sign(d.I), 0, COLORS.I, 12);
        sc.globalAlpha = 1;
      }
      label(d.I >= 0 ? 'I →' : '← I', xl + 34, cy + 22, { size: 18, col: COLORS.I, weight: 700 });
      // la circonferenza di Ampère, con B nei due punti dello spaccato
      if (d.r > 0.003) {
        if (d.surf !== 'off') { sc.strokeStyle = COLORS.loop; sc.lineWidth = 3; sc.beginPath(); sc.ellipse(loopX, cy, ew, rr, 0, 0, Math.PI * 2); sc.stroke(); }
        const ba = Math.min(1, Math.abs(d.Bp));
        for (const sg of [1, -1]) {
          const y = cy - sg * rr, out = (sg > 0) === (d.Bp >= 0), k = 6 + 6 * ba;
          sc.globalAlpha = 0.25 + 0.75 * ba; sc.strokeStyle = COLORS.B; sc.fillStyle = COLORS.B; sc.lineWidth = 2.5;
          sc.beginPath(); sc.arc(loopX, y, k + 3, 0, Math.PI * 2); sc.stroke();
          if (out) { sc.beginPath(); sc.arc(loopX, y, 3.5, 0, Math.PI * 2); sc.fill(); }
          else { line([[loopX - k * 0.7, y - k * 0.7], [loopX + k * 0.7, y + k * 0.7]], COLORS.B, 2.5); line([[loopX + k * 0.7, y - k * 0.7], [loopX - k * 0.7, y + k * 0.7]], COLORS.B, 2.5); }
          sc.globalAlpha = 1;
        }
        label('B', loopX + 24, cy - rr - 2, { size: 19, col: COLORS.B, weight: 700, bg: 'rgba(247,247,245,0.85)', align: 'left' });
        // la quota r
        line([[loopX - 20, cy], [loopX - 20, cy - rr]], 'rgba(18,21,26,0.4)', 1.5);
        if (rr > 34) label('r', loopX - 32, cy - rr / 2, { size: 18, col: mute });
      }
      label('R', X(-half) - 16, Y(R) + 4, { size: 18, col: mute, align: 'right' });
      label('spaccato · E, I e I_s nel tempo', 14, 22, { align: 'left', size: 18, col: mute, weight: 500 });
      // il bilancio, a destra
      const x0 = 492;
      line([[476, 40], [476, H - 40]], 'rgba(18,21,26,0.1)', 1.5);
      label('∮B·dl = μ₀ (I_c + I_s)', x0, 34, { align: 'left', size: 20, col: ink, weight: 700 });
      const rows = [
        ['r', d.rTxt, ink], ['B', d.Btxt, COLORS.B], ['2πrB/μ₀', d.conc, COLORS.loop],
        ['I_c', d.Ic, COLORS.I], ['I_s', d.Is, COLORS.J], ['nel filo', d.Itxt, mute],
      ];
      rows.forEach(([k, v, col], i) => { const y = 84 + i * 40; label(k, x0, y, { align: 'left', size: 19, col, weight: 600 }); label(v, W - 16, y, { align: 'right', size: 19, col, weight: 700 }); });
      label(d.surf === 'off' ? 'superficie: disco piatto' : d.surf === 'flat' ? 'superficie piatta' : 'superficie a sacco', x0, H - 54, { align: 'left', size: 17, col: mute, weight: 500 });
      label('valori efficaci', x0, H - 26, { align: 'left', size: 17, col: mute, weight: 500 });
      sc.lineCap = 'butt'; sc.lineJoin = 'miter'; sc.textBaseline = 'alphabetic';
    },

    /**
     * Il grafico. series: [{x, y, color, width, dash, alpha}]; points: [{x, y, color, r, ring}];
     * guides: [{x0, y0, x1, y1, color, dash}]; notes: [{x, y, text, color, align, dx, dy}].
     */
    drawPlot({ series = [], points = [], guides = [], notes = [], X0, X1, Y0, Y1, xLabel, yLabel, legend, empty }) {
      const W = plot.width, Hh = plot.height, padL = 70, padB = 40, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      if (empty) { pc.font = `500 21px ${MONO}`; pc.fillStyle = '#9aa1ab'; pc.textAlign = 'center'; pc.textBaseline = 'middle'; pc.fillText(empty, W / 2, Hh / 2); pc.textBaseline = 'alphabetic'; return; }
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 19px ${MONO}`; pc.fillStyle = '#6b7380';
      const ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
      const dec = (st) => (st < 0.01 ? 3 : st < 0.1 ? 2 : st < 1 ? 1 : 0);
      pc.textAlign = 'center';
      const xlw = pc.measureText(xLabel).width + 34;
      const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 125)));
      for (let x = Math.ceil(X0 / xs) * xs; x <= X1 + 1e-9 * xs; x += xs) {
        const px = xOf(x); pc.strokeStyle = 'rgba(18,21,26,0.1)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(px, padT); pc.lineTo(px, Hh - padB); pc.stroke();
        if (px < W - padR - xlw) { pc.fillStyle = '#6b7380'; pc.fillText(num(Math.abs(x) < xs / 2 ? 0 : x, dec(xs)), px, Hh - 12); }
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
