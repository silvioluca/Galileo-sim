// main.js — Gli strumenti per le lunghezze: calibro a corsoio (a nonio, digitale, a orologio), palmer, calibro a forcella
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import {
  NONI, S_MAX, P_MAX, ZERO_ERR, ZERO_ERR_P, PIECES, GAUGE, pieceOf, trueSize, limits, reading, readingDial, readingPalmer, readingDigital,
  randomMystery, stats, passes, verdict, makeBatch,
} from './physics.js';
import { Rig, PY, XP, LB, C0, XS0, XG, YG, ZG } from './rig.js';
import { createUI, fmt } from './ui.js';

const state = {
  tool: 'corsoio', kind: 'nonio', mode: 'esterni', pE: 'cilindro', pI: 'anello', pD: 'foro', pP: 'cilindro', nonio: 20, unit: 'mm', s: 24,
  lock: false, zeroErr: false, cut: true, quiz: false, help: true, outline: false, labels: true, ambient: 1, quality: 'low', plotKind: 'serie',
};
const BASE = { tool: 'corsoio', kind: 'nonio', mode: 'esterni', pE: 'cilindro', pI: 'anello', pD: 'foro', pP: 'cilindro', nonio: 20, unit: 'mm', lock: false, zeroErr: false, cut: true, quiz: false, help: true };
const close = [{ wait: 0.5 }, { close: true }, { wait: 0.9 }];
const N_SHAFTS = 12;
// esperimenti classici: [id, testo, descrizione, impostazioni, passi, inquadratura]
const PRESETS = [
  ['zero', 'Lo zero', 'A becchi chiusi lo zero del nonio è sotto lo zero della scala. Coincide anche l\'ultima tacca del nonio, quella dei 39 mm: venti tacche del nonio sono lunghe 39 mm, ognuna 1,95 mm, cioè 0,05 mm meno di due millimetri', { pE: 'nessuno' }, [{ to: 6, v: 40 }, { wait: 0.6 }, { close: true }, { wait: 1 }], 'lente'],
  ['principle', 'Il principio del nonio', 'Con il nonio decimale le tacche sono lunghe 0,9 mm: un decimo meno di quelle della scala. Aprendo di un decimo alla volta coincide la prima tacca, poi la seconda, poi la terza… Il numero della tacca che coincide sono i decimi', { pE: 'nessuno', nonio: 10 }, [{ to: 0, v: 40 }, { wait: 1 }, ...Array.from({ length: 10 }, (_, i) => [{ to: (i + 1) / 10, v: 0.25 }, { wait: 1.3 }]).flat()], 'lente'],
  ['cyl', 'Il diametro di un cilindro', 'Il becco fisso appoggiato al pezzo, il cursore spinto con la rotella finché tocca senza forzare. Si leggono i millimetri interi prima dello zero del nonio, poi si cerca la tacca del nonio che coincide: 18 mm + 7 × 0,05 mm = 18,35 mm', { pE: 'cilindro' }, [...close, { note: true }], 'lente'],
  ['sphere', 'Una sfera d\'acciaio', 'Una sfera da cuscinetto di mezzo pollice: 12,70 mm. Con il nonio cinquantesimale si legge al cinquantesimo di millimetro: 12 mm + 35 × 0,02 mm', { pE: 'sfera', nonio: 50 }, [...close, { note: true }], 'becchi'],
  ['coin', 'Una moneta', 'Il diametro di una moneta da un euro: 23,25 mm, come dice la sua scheda tecnica', { pE: 'moneta' }, [...close, { note: true }], 'becchi'],
  ['tube', 'Un tubo: fuori e dentro', 'Il diametro esterno con i becchi grandi, quello interno con i becchi piccoli. Lo spessore della parete è la metà della differenza: (25,05 − 21,10) / 2 ≈ 1,98 mm', { pE: 'tubo', pI: 'tubo' }, [...close, { note: true }, { wait: 1.2 }, { set: { mode: 'interni' } }, { wait: 0.8 }, ...close, { note: true }], 'overview'],
  ['ring', 'Il foro di un anello', 'I becchi per interni entrano nel foro e si allargano finché toccano la parete: la lettura è il diametro del foro, senza aggiungere niente', { mode: 'interni', pI: 'anello' }, [...close, { note: true }], 'becchi'],
  ['depth', 'La profondità di un foro', 'La coda dell\'asta appoggiata sul pezzo, l\'asta di profondità spinta fino al fondo del foro. Il calibro si legge come sempre', { mode: 'profondita', pD: 'foro', cut: true }, [...close, { note: true }], 'becchi'],
  ['step', 'L\'altezza di un gradino', 'Con l\'asta di profondità si misura anche un gradino: la coda sulla faccia alta, l\'asta fino a quella bassa', { mode: 'profondita', pD: 'gradino' }, [...close, { note: true }], 'becchi'],
  ['zeroerr', 'L\'errore di zero', 'Un calibro con i becchi consumati: chiuso, segna già 0,10 mm. Ogni lettura è più grande di 0,10 mm, e va corretta togliendoli: 18,45 − 0,10 = 18,35 mm', { pE: 'nessuno', zeroErr: true }, [{ to: 5, v: 40 }, { wait: 0.4 }, { close: true }, { wait: 2.2 }, { set: { pE: 'cilindro' } }, { wait: 0.6 }, ...close, { note: true }], 'lente'],
  ['repeat', 'Misure ripetute', 'Il cilindro non è perfettamente rotondo: girandolo e misurando di nuovo, con il nonio cinquantesimale la lettura cambia di qualche centesimo. Si dà la media, con la semidispersione come incertezza', { pE: 'cilindro', nonio: 50 }, Array.from({ length: 8 }, () => [{ spin: true }, { wait: 0.4 }, { note: true }]).flat(), 'lente'],
  ['three', 'Tre noni', 'Lo stesso cilindro di 18,36 mm letto con i tre noni: 18,4 mm al decimo, 18,35 mm al ventesimo, 18,36 mm al cinquantesimo. La sensibilità decide le cifre che si possono scrivere', { pE: 'cilindro', nonio: 10 }, [...close, { note: true }, { wait: 1 }, { set: { nonio: 20 } }, { wait: 1.6 }, { note: true }, { wait: 0.6 }, { set: { nonio: 50 } }, { wait: 1.6 }, { note: true }], 'lente'],
  ['quiz', 'Prova a leggere', 'Un pezzo misterioso e la lettura nascosta: guarda il nonio con la lente, scrivi la misura e controlla', { quiz: true, help: false }, [{ mystery: true }], 'lente'],
  ['digital', 'Il calibro digitale', 'Lo stesso cilindro con il calibro digitale: il display dà 18,36 mm, al centesimo. Il tasto mm/in passa ai pollici: 0,7230 in, al mezzo millesimo di pollice', { kind: 'digitale', pE: 'cilindro' }, [...close, { note: true }, { wait: 1.4 }, { btn: 'unit' }, { wait: 2.4 }, { btn: 'unit' }], 'lente'],
  ['digzero', 'Azzerare il digitale', 'Il calibro digitale con i becchi consumati: chiuso segna 0,10 mm. La correzione non si fa a mano: a becchi chiusi si preme ZERO, e il cilindro torna a misurare 18,36 mm', { kind: 'digitale', pE: 'nessuno', zeroErr: true }, [{ to: 5, v: 40 }, { wait: 0.4 }, { close: true }, { wait: 1.6 }, { btn: 'zero' }, { wait: 1.4 }, { set: { pE: 'cilindro' } }, { wait: 0.6 }, ...close, { note: true }], 'lente'],
  ['relzero', 'Misurare per differenza', 'Lo ZERO si può premere dove si vuole. A becchi chiusi sul cilindro si azzera; poi, sulla moneta, il display dà la differenza fra i due diametri: 23,25 − 18,36 = 4,89 mm', { kind: 'digitale', pE: 'cilindro' }, [...close, { wait: 0.6 }, { btn: 'zero' }, { wait: 1.4 }, { set: { pE: 'moneta' } }, { wait: 0.6 }, ...close, { note: true }], 'lente'],
  ['dial', 'Il calibro a orologio', 'I millimetri interi si leggono sull\'asta, all\'indice del cursore; i centesimi sul quadrante, dove punta la lancetta. Un giro della lancetta è un millimetro: 18 mm + 36 centesimi = 18,36 mm', { kind: 'orologio', pE: 'cilindro' }, [...close, { note: true }], 'lente'],
  ['palmer', 'Il palmer', 'Il micrometro: una vite con il passo di mezzo millimetro e un tamburo con 50 tacche, ognuna un centesimo. Si stringe con la frizione, che slitta quando la forza basta: 18 mm + 36 × 0,01 mm = 18,36 mm', { tool: 'palmer', pP: 'cilindro' }, [...close, { note: true }], 'lente'],
  ['half', 'Il mezzo millimetro', 'Sulla bussola del palmer le tacche sotto la linea sono i mezzi millimetri. La sfera da 12,70 mm: si vede la tacca dei 12, poi quella del mezzo, e il tamburo segna 20: 12 + 0,5 + 0,20 = 12,70 mm', { tool: 'palmer', pP: 'sfera' }, [...close, { note: true }], 'lente'],
  ['pquiz', 'Leggi il palmer', 'Un pezzo misterioso nel palmer e la lettura nascosta: millimetri, mezzo millimetro e tamburo. Scrivi la misura e controlla', { tool: 'palmer', quiz: true, help: false }, [{ mystery: true }], 'lente'],
  ['compare', 'Quattro strumenti', 'Lo stesso cilindro di 18,36 mm: il nonio ventesimale legge 18,35 mm; il digitale, il calibro a orologio e il palmer 18,36 mm. Più fine la sensibilità, più cifre si possono scrivere', { pE: 'cilindro', pP: 'cilindro' }, [...close, { note: true }, { wait: 0.8 }, { set: { kind: 'digitale' } }, { wait: 0.4 }, ...close, { note: true }, { wait: 0.8 }, { set: { kind: 'orologio' } }, { wait: 0.4 }, ...close, { note: true }, { wait: 0.8 }, { set: { tool: 'palmer' } }, { wait: 0.4 }, ...close, { note: true }], 'overview'],
  ['gauge', 'Passa e non passa', 'La forcella per alberi Ø 20 h7. Il lato P (passa) è aperto 20,000 mm e deve scendere sull\'albero; il lato NP, rosso, è aperto 19,979 mm e non deve entrare. Se succedono tutte e due le cose, l\'albero è buono', { tool: 'forcella' }, [{ gshaft: 'buono' }, { wait: 0.6 }, { gtest: 'P' }, { wait: 0.4 }, { gtest: 'NP' }], 'overview'],
  ['batch', 'Un lotto di alberi', 'Dodici alberi appena torniti, controllati uno per uno. Quelli che non entrano nel P sono troppo grandi e si riprendono al tornio; quelli che entrano anche nel NP sono troppo piccoli: scarti. La forcella non misura, ma è velocissima', { tool: 'forcella' }, [{ gnew: true }, ...Array.from({ length: N_SHAFTS }, (_, i) => [{ gtest: 'P', f: 2.6 }, { gtest: 'NP', f: 2.6 }, { wait: 0.3 }, ...(i < N_SHAFTS - 1 ? [{ gnext: true }] : [])]).flat()], 'overview'],
];
const VIEWS = () => {
  if (state.tool === 'forcella') return [['overview', 'Panoramica'], ['lente', 'La forcella sull\'albero'], ['becchi', 'Di lato']];
  if (state.tool === 'palmer') return [['overview', 'Panoramica'], ['lente', 'Bussola e tamburo'], ['becchi', 'La vite sul pezzo']];
  return [['overview', 'Panoramica'], ['lente', { nonio: 'La lente sul nonio', digitale: 'Il display', orologio: 'Il quadrante' }[state.kind]], ['becchi', state.mode === 'profondita' ? 'L\'asta nel foro' : state.mode === 'interni' ? 'I becchi nel foro' : 'I becchi sul pezzo']];
};
const GROUPS = { n10: ['1/10', '#2c67dc'], n20: ['1/20', '#e8452c'], n50: ['1/50', '#1f9e6e'], dig: ['digitale', '#7b3fc4'], oro: ['orologio', '#d98a00'], pal: ['palmer', '#0f8b8d'] };

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-0.55, 1.3, 0.95], keyTarget: [0.05, 0.05, 0], shadowBox: [-0.42, 0.42, 0.42, -0.42], shadowFar: 4, fog: [3, 30] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  camera.near = 0.003; camera.updateProjectionMatrix();
  stage.controls.minDistance = 0.015; stage.controls.maxDistance = 3;
  const rig = new Rig();
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));
  let paused = false, seq = null, pendingView = null, records = [], plotDirty = true, motion = null, spin = null, drag = null, snapPose = true;
  let phi = 0, lens = null, revealed = false, score = { ok: 0, n: 0 }, lockA = 0, curView = 'overview', follow = null;
  let zref = 0, lcdOn = true;
  let batch = makeBatch(N_SHAFTS), shaftI = 0, tests = batch.map(() => ({ P: null, NP: null }));
  const gauge = { x: 0, y: 0, side: 'P' };
  let gMove = null;
  /** Lo strumento: nonio, digitale e orologio sono i tre calibri a corsoio. */
  const tk = () => (state.tool === 'corsoio' ? state.kind : state.tool);
  const mode = () => (state.tool === 'corsoio' ? state.mode : 'esterni');
  const pieceId = () => (state.tool === 'palmer' ? state.pP : { esterni: state.pE, interni: state.pI, profondita: state.pD }[state.mode]);
  const piece = () => pieceOf(mode(), pieceId());
  const size = () => trueSize(piece(), phi);
  const sMax = () => (state.tool === 'palmer' ? P_MAX : S_MAX);
  const lim = () => { const [lo, hi] = limits(mode(), piece(), phi); return [lo, Math.min(hi, sMax())]; };
  const e0 = () => (!state.zeroErr || state.tool === 'forcella' ? 0 : state.tool === 'palmer' ? ZERO_ERR_P : ZERO_ERR);
  const canQuiz = () => ['nonio', 'orologio', 'palmer'].includes(tk());
  /** La lettura dello strumento, con quello che serve per spiegarla. */
  function read() {
    const v = state.s + e0(), t = tk();
    if (t === 'nonio') { const r = reading(v, state.nonio), N = NONI[state.nonio]; return { ...r, sRead: v, coinM: Math.round(v + (r.k * N.len) / N.n), dec: state.nonio === 10 ? 1 : 2, Rmm: r.R, resMm: N.res, grp: `n${state.nonio}`, unit: 'mm' }; }
    if (t === 'orologio') { const r = readingDial(v); return { ...r, sRead: v, dec: 2, Rmm: r.R, resMm: 0.01, grp: 'oro', unit: 'mm' }; }
    if (t === 'palmer') { const r = readingPalmer(v); return { ...r, sRead: v, dec: 2, Rmm: r.R, resMm: 0.01, grp: 'pal', unit: 'mm' }; }
    const r = readingDigital(v - zref, state.unit), dec = r.unit === 'in' ? 4 : 2;
    const str = (Math.abs(r.R) < 1e-9 ? 0 : r.R).toFixed(dec);
    return { ...r, sRead: v, dec, str, resMm: r.unit === 'in' ? 0.0127 : 0.01, grp: 'dig' };
  }
  const fmtR = (r) => (r.grp === 'dig' ? r.str.replace('-', '−').replace('.', ',') : fmt.num(r.R, r.dec));
  const key = () => `${mode()}:${pieceId()}${state.zeroErr ? ':e0' : ''}${tk() === 'digitale' && zref ? `:z${zref.toFixed(2)}` : ''}`;
  const sig = () => `${state.tool}/${state.kind}/${key()}`;
  const atContact = () => { const [lo, hi] = lim(), p = piece(); if (mode() === 'esterni') return p.D > 0 ? Math.abs(state.s - lo) < 1e-6 : state.s < 1e-6; return Math.abs(state.s - hi) < 1e-6; };
  const hidden = () => state.quiz && canQuiz() && !revealed;
  const clampS = (v) => { const [lo, hi] = lim(); return Math.max(lo, Math.min(hi, Math.max(0, Math.min(sMax(), v)))); };
  const speed = (v) => (state.tool === 'palmer' ? Math.min(v, 7) : v);

  /** Un nuovo strumento, pezzo o modalità: il pezzo diritto, i becchi aperti quanto basta per non toccarlo. */
  let lastTool = '';
  function setup(keepS = false) {
    rig.setTool(state.tool, state.kind);
    if (`${state.tool}/${state.kind}` !== lastTool) { snapPose = true; lastTool = `${state.tool}/${state.kind}`; }
    motion = null; spin = null; revealed = false; lens = null;
    if (state.tool === 'forcella') { rig.setShaft(batch[shaftI]); gMove = null; const t = rig.gaugePose(gauge.side, 'up', batch[shaftI]); gauge.x = t.x; gauge.y = t.y; ui.sync(); plotDirty = true; return; }
    const p = piece();
    phi = (p.phi0 || 0.7) + Math.PI / 4;
    const [lo, hi] = lim();
    if (!keepS) state.s = mode() === 'esterni' ? (p.D > 0 ? lo + 6 : 8) : Math.max(0, hi - 5);
    state.s = clampS(state.s);
    rig.showPiece(mode(), p, phi, state.cut);
    ui.refresh('s'); ui.sync(); plotDirty = true;
  }
  function moveTo(to, v = 30) { if (state.lock) { state.lock = false; ui.refresh('lock'); } motion = { to: clampS(to), v: speed(v), cur: 0 }; }
  const contactTarget = () => { const [lo, hi] = lim(); return mode() === 'esterni' ? (piece().D > 0 ? lo : 0) : hi; };
  function closeOn() { moveTo(contactTarget(), 25); }
  function openUp(dist = 6) { moveTo(mode() === 'esterni' ? state.s + dist : state.s - dist, 30); }
  function rotatePiece() { if (state.tool !== 'forcella') seq = { list: [{ spin: true }], i: 0, started: false }; }
  function note() {
    if (state.tool === 'forcella') return;
    const r = read();
    records.push({ key: key(), R: r.Rmm, grp: r.grp, res: r.resMm });
    plotDirty = true;
  }
  function pressBtn(id) {
    if (tk() !== 'digitale') return;
    rig.pressButton(id);
    if (id === 'power') lcdOn = !lcdOn;
    else if (!lcdOn) return;
    else if (id === 'zero') { zref = state.s + e0(); plotDirty = true; }
    else if (id === 'unit') { state.unit = state.unit === 'mm' ? 'in' : 'mm'; ui.refresh('unit'); }
  }
  function newMystery() {
    const pal = state.tool === 'palmer', m = randomMystery(pal ? 24 : 48), p = PIECES.esterni.find((x) => x.id === 'mistero');
    Object.assign(p, m);
    if (pal) state.pP = 'mistero'; else { state.mode = 'esterni'; state.pE = 'mistero'; }
    ui.refresh();
    records = records.filter((r) => r.key !== 'esterni:mistero');
    setup();
    ui.clearGuess(); ui.setFeedback(`Il pezzo è fra ${pal ? 'l\'incudine e la vite' : 'i becchi'}: leggi la misura e scrivila qui sopra.`);
    seq = { list: [{ wait: 0.4 }, { close: true }, { wait: 0.6 }], i: 0, started: false };
  }
  function check() {
    const raw = ui.guess().trim().replace(/\s/g, '').replace(',', '.');
    const g = Number(raw);
    if (!raw || !isFinite(g)) { ui.setFeedback('Scrivi un numero in millimetri, per esempio 23,45.', 'warn'); return; }
    const r = read(), ok = Math.abs(g - r.R) < r.res / 2 - 1e-9;
    score.n++; if (ok) score.ok++;
    revealed = true;
    const tally = `${score.ok} ${score.ok === 1 ? 'giusta' : 'giuste'} su ${score.n}`, R = fmtR(r);
    if (ok) { ui.setFeedback(`<b>Giusto:</b> ${R} mm. <span>${tally}</span>`, 'ok'); return; }
    let sum, tip;
    if (tk() === 'nonio') {
      sum = `${r.main} mm + ${r.k} × ${fmt.num(NONI[state.nonio].res, r.dec)} mm`;
      tip = Math.floor(g) !== r.main ? 'Controlla i millimetri interi: sono quelli prima dello zero del nonio.' : 'I millimetri sono giusti: cerca meglio la tacca del nonio che coincide.';
    } else if (tk() === 'orologio') {
      sum = `${r.main} mm + ${r.k} × 0,01 mm`;
      tip = Math.floor(g) !== r.main ? 'Controlla i millimetri interi: sono quelli che l\'indice del cursore ha passato sull\'asta.' : 'I millimetri sono giusti: guarda meglio dove punta la lancetta.';
    } else {
      sum = `${r.main} mm${r.half ? ' + 0,5 mm' : ''} + ${r.k} × 0,01 mm`;
      tip = Math.floor(g) !== r.main ? 'Controlla i millimetri interi: l\'ultima tacca sopra la linea che il tamburo lascia scoperta.' : (g - r.main >= 0.5) !== r.half ? 'Guarda le tacche sotto la linea: se dopo l\'ultimo millimetro si vede quella del mezzo, si aggiunge 0,5 mm.' : 'Millimetri e mezzo millimetro giusti: leggi meglio la tacca del tamburo sulla linea.';
    }
    ui.setFeedback(`<b>Non proprio:</b> la lettura è ${R} mm = ${sum}. ${tip} <span>${tally}</span>`, 'no');
  }

  // ───────────────────────── la forcella ─────────────────────────
  const shaftD = () => batch[shaftI];
  const gPose = (side, phase) => rig.gaugePose(side, phase, shaftD());
  function newBatch() { batch = makeBatch(N_SHAFTS); tests = batch.map(() => ({ P: null, NP: null })); shaftI = 0; rig.setShaft(shaftD()); plotDirty = true; }
  function nextShaft() { shaftI = (shaftI + 1) % batch.length; rig.setShaft(shaftD()); plotDirty = true; }
  const gTest = (list) => { seq = { list, i: 0, started: false }; };

  // ───────────────────────── esperimenti classici ─────────────────────────
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!st) { seq = null; return; }
    if (!seq.started) {
      seq.started = true; seq.t = 0;
      if (st.set) {
        const was = sig(), wasN = state.nonio; Object.assign(state, st.set); ui.refresh();
        if (sig() !== was) { setup(); if (pendingView === null) pendingView = curView; } else if (wasN !== state.nonio) { rig.setNonio(state.nonio, e0()); plotDirty = true; }
        ui.sync();
      }
      if (st.note) note();
      if (st.to !== undefined) moveTo(st.to, st.v);
      if (st.close) closeOn();
      if (st.btn) pressBtn(st.btn);
      if (st.spin) { seq.spinStage = 0; openUp(1.2); seq.spinD = 0.6 + Math.random() * 2; }
      if (st.mystery) newMystery();
      if (st.gnew) newBatch();
      if (st.gnext) nextShaft();
      if (st.gshaft) { const i = batch.findIndex((D) => verdict(passes(D, GAUGE.P), passes(D, GAUGE.NP)) === st.gshaft); if (i >= 0) { shaftI = i; rig.setShaft(shaftD()); } }
      if (st.gtest) {
        gauge.side = st.gtest; seq.gs = 0;
        gMove = { x: gauge.x, y: gPose(st.gtest, 'up').y, v: 0.1 * (st.f || 1) };
        if (curView === 'lente') pendingView = 'lente';
      }
    }
    seq.t += dt;
    if (st.spin) {
      // aprire un poco, girare il pezzo, richiudere
      if (seq.spinStage === 0 && !motion) { seq.spinStage = 1; spin = { from: phi, to: phi + seq.spinD, t: 0 }; }
      else if (seq.spinStage === 1 && !spin) { seq.spinStage = 2; closeOn(); }
      else if (seq.spinStage === 2 && !motion) { seq.i++; seq.started = false; }
    } else if (st.gtest) {
      // sopra il lato, giù finché entra o si ferma sull'albero, un momento fermi, su
      const f = st.f || 1, side = st.gtest;
      if (gMove) { /* in movimento */ } else if (seq.gs === 0) { seq.gs = 1; gMove = { ...gPose(side, 'up'), v: 0.15 * f }; }
      else if (seq.gs === 1) { seq.gs = 2; gMove = { x: gauge.x, y: gPose(side, 'down').y, v: 0.04 * f }; }
      else if (seq.gs === 2) { seq.gs = 3; seq.t = 0; tests[shaftI][side] = passes(shaftD(), GAUGE[side]); plotDirty = true; }
      else if (seq.gs === 3 && seq.t > 0.6 / f) { seq.gs = 4; gMove = { x: gauge.x, y: gPose(side, 'up').y, v: 0.08 * f }; }
      else if (seq.gs === 4) { seq.i++; seq.started = false; }
    } else if (st.to !== undefined || st.close) { if (!motion) { seq.i++; seq.started = false; } } else if (seq.t >= (st.wait || 0.02)) { seq.i++; seq.started = false; }
    if (seq && seq.i >= seq.list.length) seq = null;
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const ui = createUI(state, {
    presets: PRESETS, views: VIEWS, sMax,
    text: {
      s: () => {
        if (state.tool === 'forcella') return '';
        if (hidden()) return 'la lettura è nascosta';
        const r = read();
        if (r.grp === 'dig' && !lcdOn) return 'display spento';
        return `${fmtR(r)} ${r.unit}${atContact() && piece().D > 0 ? ' <small>· a contatto</small>' : ''}`;
      },
    },
  }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        Object.assign(state, BASE, p[3]);
        paused = false; zref = 0; lcdOn = true; ui.refresh();
        rig.setNonio(state.nonio, e0());
        if (state.tool === 'forcella') { newBatch(); gauge.side = 'P'; }
        setup();
        records = [];
        if (!state.quiz) ui.setFeedback('');
        seq = { list: p[4], i: 0, started: false };
        pendingView = p[5];
        break;
      }
      case 'tool': case 'kind':
        seq = null;
        if (!canQuiz() && state.quiz) { state.quiz = false; ui.refresh('quiz'); ui.setFeedback(''); }
        setup(); setView(k === 'tool' ? 'overview' : curView);
        break;
      case 'mode': case 'pE': case 'pI': case 'pD': case 'pP': seq = null; setup(); if (k === 'mode') setView('overview'); else setView(curView); break;
      case 'nonio': rig.setNonio(state.nonio, e0()); revealed = false; plotDirty = true; ui.refresh('s'); break;
      case 'unit': plotDirty = true; break;
      case 'zeroErr': rig.setNonio(state.nonio, e0()); revealed = false; ui.refresh('s'); break;
      case 's': seq = null; motion = null; if (state.lock) { state.lock = false; ui.refresh('lock'); } state.s = clampS(state.s); revealed = false; break;
      case 'lock': ui.refresh('s'); break;
      case 'cut': if (rig.piece && rig.piece.cut) { rig.piece.cut.visible = state.cut; rig.piece.full.visible = !state.cut; } break;
      case 'quiz': revealed = false; ui.sync(); ui.refresh('s'); ui.setFeedback(state.quiz ? 'Leggi la misura e scrivila qui sopra.' : ''); break;
      case 'help': plotDirty = true; break;
      case 'view': setView(arg); break;
      case 'pause': paused = !paused; break;
      case 'note': note(); break;
      case 'clear': records = records.filter((r) => r.key !== key()); plotDirty = true; break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'ambient': stage.setAmbient(0.04 + 0.96 * state.ambient); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      case 'open': seq = null; openUp(); break;
      case 'close': seq = null; closeOn(); break;
      case 'rotate': rotatePiece(); break;
      case 'check': check(); break;
      case 'mystery': newMystery(); break;
      case 'lens': lens = arg; break;
      case 'zero': pressBtn('zero'); break;
      case 'gP': gTest([{ gtest: 'P' }]); break;
      case 'gNP': gTest([{ gtest: 'NP' }]); break;
      case 'gBoth': gTest([{ gtest: 'P' }, { wait: 0.3 }, { gtest: 'NP' }]); break;
      case 'gNext': seq = null; nextShaft(); gMove = { ...gPose(gauge.side, 'up'), v: 0.2 }; break;
      case 'gBatch': gTest(Array.from({ length: batch.length }, (_, j) => { const i = (shaftI + j) % batch.length; return [...(j ? [{ gnext: true }] : []), ...(tests[i].P === null || tests[i].NP === null ? [{ gtest: 'P', f: 2.6 }, { gtest: 'NP', f: 2.6 }, { wait: 0.3 }] : [])]; }).flat()); break;
      case 'gNew': seq = null; newBatch(); gMove = { ...gPose(gauge.side, 'up'), v: 0.2 }; break;
      default: break;
    }
  });
  ui.initPlotKinds([['serie', 'le misure'], ['isto', 'istogramma']]);

  // ───────────────────────── etichette ─────────────────────────
  let AC = null;
  const A = () => AC || (AC = rig.anchors(mode(), state.tool));
  const cor = () => state.tool === 'corsoio', pal = () => state.tool === 'palmer', frk = () => state.tool === 'forcella';
  tags.add('Asta con la scala', '', (o) => o.copy(A().beam), cor);
  tags.add('Becchi per esterni', 'floor', (o) => o.copy(A().ext), () => cor() && state.mode !== 'profondita');
  tags.add('Becchi per interni', '', (o) => o.copy(A().int), () => cor() && state.mode !== 'interni');
  tags.add('Nonio sul cursore', 'floor alt', (o) => o.copy(A().slider), () => cor() && state.kind === 'nonio');
  tags.add('Rotella', 'floor', (o) => o.copy(A().roller), () => cor() && state.mode !== 'profondita');
  tags.add('Vite di bloccaggio', '', (o) => o.copy(A().lock), () => cor() && state.mode !== 'profondita' && state.kind === 'nonio');
  tags.add('Asta di profondità', '', (o) => o.copy(A().rod), () => cor() && (state.mode === 'profondita' || state.s > 30));
  tags.add('Display e tasti', '', (o) => o.copy(A().display), () => cor() && state.kind === 'digitale');
  tags.add('Quadrante', '', (o) => o.copy(A().dial), () => cor() && state.kind === 'orologio');
  tags.add('Cremagliera', '', (o) => o.copy(A().rack), () => cor() && state.kind === 'orologio' && state.mode !== 'profondita');
  tags.add('Sostegno con il morsetto', '', (o) => o.copy(A().stand), () => cor() && state.mode === 'interni');
  tags.add('Arco', '', (o) => o.copy(A().frame), pal);
  tags.add('Incudine', 'floor', (o) => o.copy(A().anvil), pal);
  tags.add('Vite micrometrica', 'floor alt', (o) => o.copy(A().spindle), () => pal() && state.s > 4);
  tags.add('Bussola', '', (o) => o.copy(A().sleeve), () => pal() && state.s > 3);
  tags.add('Tamburo', 'floor', (o) => o.copy(A().thimble), pal);
  tags.add('Frizione', '', (o) => o.copy(A().ratchet), pal);
  tags.add('Bloccaggio', '', (o) => o.copy(A().lock), pal);
  const pieceTag = tags.add('Pezzo', 'floor', (o) => o.copy(A().piece), () => !frk() && piece().D > 0);
  tags.add('Lato P · passa', '', (o) => o.copy(A().P), frk);
  tags.add('Lato NP · non passa', '', (o) => o.copy(A().NP), frk);
  tags.add('Albero', 'floor', (o) => o.copy(A().shaft), frk);
  tags.add('Prisma a V', 'floor', (o) => o.copy(A().vblock), frk);

  // ───────────────────────── inquadrature ─────────────────────────
  const DEG = Math.PI / 180;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function freeRect() {
    const Wd = window.innerWidth, Hh = window.innerHeight, m = 22;
    const live = document.getElementById('live').getBoundingClientRect(), lay = ui.layout();
    if (Wd <= 860) return { x0: m, x1: Wd - m, y0: 96, y1: (live.height ? live.top : Hh) - m };
    return { x0: lay.left + m + 20, x1: (live.height ? live.left : Wd) - m - 20, y0: 84, y1: lay.metricsTop - m };
  }
  function fitPose(dirv, pts) {
    const cam = camera.clone(), rect = freeRect(), Wd = window.innerWidth, Hh = window.innerHeight;
    const target = new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
    const pv = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
    const bounds = () => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, behind = false;
      for (const p of pts) { pv.copy(p).project(cam); if (pv.z > 1 || pv.z < -1) behind = true; const x = (pv.x * 0.5 + 0.5) * Wd, y = (-pv.y * 0.5 + 0.5) * Hh; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return behind ? { x0: 0, x1: Infinity, y0: 0, y1: Infinity } : { x0, x1, y0, y1 };
    };
    const put = (d) => { cam.position.copy(target).addScaledVector(dirv, d); cam.lookAt(target); cam.updateMatrixWorld(); };
    let dist = 1;
    for (let it = 0; it < 3; it++) {
      let lo = 0.01, hi = 20;
      for (let k = 0; k < 32; k++) { const d = Math.sqrt(lo * hi); put(d); const b = bounds(); if (b.x1 - b.x0 <= rect.x1 - rect.x0 && b.y1 - b.y0 <= rect.y1 - rect.y0) hi = d; else lo = d; }
      dist = hi; put(dist);
      const b = bounds(), wpp = (2 * dist * Math.tan((camera.fov * DEG) / 2)) / Hh;
      right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1);
      target.addScaledVector(right, -(((rect.x0 + rect.x1) / 2) - (b.x0 + b.x1) / 2) * wpp).addScaledVector(up, (((rect.y0 + rect.y1) / 2) - (b.y0 + b.y1) / 2) * wpp);
    }
    put(dist);
    return { pos: cam.position.toArray(), target: target.toArray() };
  }
  /** Punti dello strumento nella posa d'arrivo (non in quella del momento, che può essere a metà strada). */
  const poseObj = new THREE.Object3D();
  const toolPose = () => (state.tool === 'palmer' ? rig.palmerPose(piece(), size()) : rig.poseFor(mode(), piece(), size()));
  function calPoints(list) {
    const ps = toolPose();
    poseObj.position.set(...ps.pos); poseObj.rotation.set(0, 0, ps.rot); poseObj.updateMatrixWorld(true);
    return list.map(([x, y, z = 0]) => V(x, y, z).applyMatrix4(poseObj.matrixWorld));
  }
  const lensPts = () => {
    const s = state.s * 0.001;
    if (state.kind === 'digitale') return calPoints([[s - 0.012, -0.012, 0.007], [s + 0.075, -0.012, 0.007], [s - 0.012, 0.024, 0.007], [s + 0.075, 0.024, 0.007]]);
    if (state.kind === 'orologio') return calPoints([[s + C0 - 0.014, -0.012], [s + 0.064, -0.012], [s + C0 - 0.014, 0.03], [s + 0.064, 0.03]]);
    const L = Math.max(0.026, NONI[state.nonio].len * 0.001);
    return calPoints([[s + C0 - 0.004, -0.0035], [s + C0 + L + 0.004, -0.0035], [s + C0 - 0.004, 0.0135], [s + C0 + L + 0.004, 0.0135]]);
  };
  function viewPose(id) {
    const s = state.s * 0.001, p = piece(), D = size() * 0.001;
    if (state.tool === 'forcella') {
      const up = gPose('P', 'up').y;
      if (id === 'lente') return fitPose(V(0.12, 0.16, 1).normalize(), [V(XG - 0.03, YG - 0.022, ZG), V(XG + 0.03, YG + 0.05, ZG)]);
      if (id === 'becchi') return fitPose(V(1, 0.3, 0.35).normalize(), [V(XG, 0, -0.075), V(XG, 0, 0.027), V(XG, up + 0.044, ZG), V(XG, YG + 0.012, 0.027)]);
      // tutte e due le posizioni della forcella, sopra il lato P e sopra il lato NP
      return fitPose(V(0.3, 0.72, 1).normalize(), [V(XG - 0.094, up, ZG), V(XG + 0.094, up + 0.044, ZG), V(XG - 0.02, 0, -0.067), V(XG + 0.02, 0, -0.067), V(XG, 0, 0.027)]);
    }
    if (state.tool === 'palmer') {
      if (id === 'lente') return fitPose(V(0, 0.32, 1).normalize(), calPoints([[XS0 + s - 0.016, -0.012, 0.008], [XS0 + s + 0.02, 0.012, 0.008]]));
      if (id === 'becchi') return fitPose(V(0.08, 1, 0.55).normalize(), calPoints([[-0.02, -0.012, 0.012], [s + 0.02, 0.012, -0.012]]));
      return fitPose(V(0.18, 0.32, 1).normalize(), [...calPoints([[-0.018, -0.0125], [XS0 + s + 0.035, -0.008], [0.04, 0.0345]]), V(XP, 0, 0.015), V(XP, 0, -0.015)]);
    }
    if (id === 'lente') return fitPose(V(0.05, 0.18, 1).normalize(), lensPts());
    if (state.mode === 'profondita') {
      if (id === 'becchi') return fitPose(V(0.12, 0.22, 1).normalize(), [V(XP - 0.022, PY, 0.015), V(XP + 0.022, PY + 0.034, -0.015)]);
      return fitPose(V(0.35, 0.22, 1).normalize(), [V(XP - 0.05, PY, 0.02), V(XP + 0.03, PY, -0.02), ...calPoints([[-0.016, -0.04], [LB, 0.032]])]);
    }
    if (state.mode === 'interni') {
      if (id === 'becchi') return fitPose(V(0.18, 0.9, 1).normalize(), [V(XP - D / 2 - 0.008, PY + 0.06, -0.01), V(XP + D / 2 + 0.008, PY + 0.068 + p.h * 0.001 + 0.004, 0.01)]);
      return fitPose(V(0.18, 0.3, 1).normalize(), [...calPoints([[-0.016, -0.0405], [LB + s, 0.032], [s + 0.062, 0]]), V(XP, PY + 0.16, -0.08), V(XP, PY, -0.12)]);
    }
    if (id === 'becchi') {
      return fitPose(V(0.2, 0.32, 1).normalize(), [...calPoints([[-0.017, -0.0405], [s + 0.019, -0.0405], [-0.017, 0.002], [s + 0.019, 0.002]]), V(XP, PY, 0.012)]);
    }
    return fitPose(V(0.12, 0.3, 1).normalize(), [...calPoints([[-0.016, -0.0405], [LB + s, 0.032], [s + 0.062, 0]]), V(XP, PY, 0.02)]);
  }
  /** Il punto che la vista ravvicinata segue: lo zero del nonio, o il bordo del tamburo. */
  const followPoint = () => (state.tool === 'palmer' ? calPoints([[XS0 + state.s * 0.001, 0]])[0] : calPoints([[state.s * 0.001 + C0, 0.005]])[0]);
  function setView(id, instant = false) {
    curView = id;
    const v = viewPose(id);
    follow = id === 'lente' && state.tool !== 'forcella' ? followPoint() : null;
    if (instant) { camera.position.set(...v.pos); stage.controls.target.set(...v.target); stage.controls.update(); } else stage.flyTo(v.pos, v.target);
  }
  function onResize() {
    const w = window.innerWidth, hh = window.innerHeight, r = freeRect();
    stage.resize(w, hh, Math.round((r.x0 + r.x1) / 2 - w / 2), Math.round(hh / 2 - (r.y0 + r.y1) / 2));
  }
  window.addEventListener('resize', onResize);

  // ───────────────────────── il cursore e la vite col puntatore ─────────────────────────
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hitP = new THREE.Vector3();
  let hoverTick = 0;
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const ray = (e) => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); raycaster.setFromCamera(ndc, camera); };
  const moving = () => (state.tool === 'palmer' ? rig.palmer : rig.cal);
  const pick = (e) => {
    if (state.tool === 'forcella') return null;
    ray(e);
    const list = (state.tool === 'palmer' ? rig.pgrab : [...rig.grab, ...rig.buttonList]).filter(shown);
    return raycaster.intersectObjects(list, false)[0];
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const hit = pick(e);
    if (!hit) return;
    stage.cancelTween();
    e.stopImmediatePropagation();
    if (hit.object.userData.button) { pressBtn(hit.object.userData.button); return; }
    seq = null; motion = null; spin = null;
    const obj = moving(); obj.updateMatrixWorld(true);
    const n = V(0, 0, 1).transformDirection(obj.matrixWorld);
    plane.setFromNormalAndCoplanarPoint(n, hit.point);
    const lx = obj.worldToLocal(hit.point.clone()).x;
    drag = { off: lx - state.s * 0.001 };
    canvas.setPointerCapture(e.pointerId); canvas.classList.add('dragging');
  }, { capture: true });
  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      ray(e);
      if (!state.lock && raycaster.ray.intersectPlane(plane, hitP)) {
        const lx = moving().worldToLocal(hitP.clone()).x;
        state.s = clampS((lx - drag.off) * 1000); revealed = false; ui.refresh('s');
      }
      e.stopImmediatePropagation();
    } else if (e.buttons === 0 && (hoverTick++ & 1) === 0) {
      const h = pick(e);
      canvas.classList.toggle('sliding', !!h && !h.object.userData.button);
      canvas.classList.toggle('pressing', !!h && !!h.object.userData.button);
    }
  }, { capture: true });
  const endDrag = (e) => {
    if (!drag) return;
    drag = null; canvas.classList.remove('dragging');
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    e.stopImmediatePropagation();
  };
  canvas.addEventListener('pointerup', endDrag, { capture: true });
  canvas.addEventListener('pointercancel', endDrag, { capture: true });

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase(), f = state.tool === 'forcella';
    if (k === 'p') paused = !paused;
    else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k >= '1' && k <= String(VIEWS().length)) setView(VIEWS()[Number(k) - 1][0]);
    else if (f) {
      if (k === ' ') { e.preventDefault(); if (!seq) document.getElementById('gBoth').click(); }
      else if (k === 'n') document.getElementById('gNext').click();
    } else if (k === 'a') note();
    else if (k === 'r') rotatePiece();
    else if (k === 'z') pressBtn('zero');
    else if (k === 'u') pressBtn('unit');
    else if (k === 'l') { state.lock = !state.lock; ui.refresh('lock'); ui.refresh('s'); }
    else if (k === ' ') { e.preventDefault(); seq = null; if (atContact()) openUp(); else closeOn(); }
    else if (k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault(); seq = null; motion = null;
      if (state.lock) return;
      const dir = k === 'arrowright' ? 1 : -1, fine = tk() === 'nonio' ? 0.02 : 0.01;
      state.s = clampS(state.s + dir * (e.shiftKey ? 1 : fine)); revealed = false; ui.refresh('s');
    }
  });

  // ───────────────────────── il moto ─────────────────────────
  function stepMotion(dt) {
    if (motion && !drag) {
      const dist = motion.to - state.s, a = motion.v / 0.12;
      motion.cur = Math.min(motion.v, motion.cur + a * dt, Math.sqrt(2 * a * Math.abs(dist)) + a * dt * 0.5);
      state.s += Math.sign(dist) * Math.min(Math.abs(dist), motion.cur * dt);
      state.s = clampS(state.s);
      if (Math.abs(motion.to - state.s) < 1e-7 || (Math.abs(dist) > 0 && Math.abs(clampS(motion.to) - state.s) < 1e-7)) { state.s = clampS(motion.to); motion = null; }
      revealed = false; ui.refresh('s');
    }
    if (spin) {
      spin.t = Math.min(1, spin.t + dt / 0.7);
      const e = spin.t < 0.5 ? 2 * spin.t * spin.t : 1 - (-2 * spin.t + 2) ** 2 / 2;
      phi = spin.from + (spin.to - spin.from) * e;
      if (spin.t >= 1) spin = null;
      state.s = clampS(state.s);
    }
    if (gMove) {
      const dx = gMove.x - gauge.x, dy = gMove.y - gauge.y, d = Math.hypot(dx, dy), st = gMove.v * dt;
      if (d <= st) { gauge.x = gMove.x; gauge.y = gMove.y; gMove = null; } else { gauge.x += (dx / d) * st; gauge.y += (dy / d) * st; }
    }
  }
  const tgtPos = new THREE.Vector3();
  function stepPose(dt) {
    const snap = snapPose; snapPose = false;
    if (state.tool === 'forcella') { rig.setGauge(gauge.x, gauge.y); return; }
    const obj = moving(), ps = toolPose();
    tgtPos.set(...ps.pos);
    const k = snap ? 1 : 1 - Math.exp(-dt / 0.09);
    obj.position.lerp(tgtPos, k);
    obj.rotation.z += (ps.rot - obj.rotation.z) * k;
    if (obj.position.distanceTo(tgtPos) < 1e-7) obj.position.copy(tgtPos);
    if (state.tool === 'palmer') rig.setPalmer(state.s, e0());
    else { rig.setSlider(state.s); if (state.kind === 'orologio') rig.setDial(state.s, e0()); }
    if (rig.piece && rig.piece.spin && mode() !== 'profondita') rig.piece.spin.rotation.y = phi;
    lockA += ((state.lock ? 1.2 : 0) - lockA) * (1 - Math.exp(-dt / 0.12));
    rig.setLock(lockA);
  }

  // ───────────────────────── grafico ─────────────────────────
  function drawPlot() {
    plotDirty = false;
    if (state.tool === 'forcella') {
      const cnt = { buono: 0, grande: 0, piccolo: 0 };
      tests.forEach((t) => { const v = verdict(t.P, t.NP); if (v) cnt[v]++; });
      const todo = batch.length - cnt.buono - cnt.grande - cnt.piccolo, top = Math.max(4, cnt.buono, cnt.grande, cnt.piccolo, todo) + 1;
      ui.drawPlot({
        X0: 0, X1: 4, Y0: 0, Y1: top, xLabel: '', yLabel: 'alberi', yDec: 0,
        xTicks: [[0.5, 'buoni'], [1.5, 'troppo grandi'], [2.5, 'troppo piccoli'], [3.5, 'da provare']],
        bars: [{ x0: 0.12, x1: 0.88, y: cnt.buono, color: 'rgba(29,122,82,0.8)' }, { x0: 1.12, x1: 1.88, y: cnt.grande, color: 'rgba(217,138,0,0.85)' }, { x0: 2.12, x1: 2.88, y: cnt.piccolo, color: 'rgba(232,69,44,0.8)' }, { x0: 3.12, x1: 3.88, y: todo, color: 'rgba(107,115,128,0.35)' }],
      });
      return;
    }
    const recs = records.filter((r) => r.key === key()), r = read(), dec = recs.length && recs.every((x) => x.grp === 'n10') ? 1 : 2;
    if (!recs.length || hidden()) {
      // nel «Leggi tu» l'asse vuoto non deve suggerire la lettura
      ui.drawPlot({ X0: 0, X1: 8, Y0: r.Rmm - 0.2, Y1: r.Rmm + 0.2, xLabel: 'misura n.', yLabel: 'lettura (mm)', yDec: r.dec > 2 ? 2 : r.dec, xDec: 0, note: hidden() ? 'la lettura è nascosta: prima controlla' : 'annota le misure con A o con «Annota»', noY: hidden() });
      return;
    }
    const xs = recs.map((x) => x.R), st = stats(xs), unc = Math.max(st.half, Math.max(...recs.map((x) => x.res)));
    const legend = Object.keys(GROUPS).filter((g) => recs.some((x) => x.grp === g)).map((g) => GROUPS[g]);
    if (state.plotKind === 'serie') {
      const pad = Math.max(3 * Math.min(...recs.map((x) => x.res)), unc * 1.6);
      ui.drawPlot({
        X0: 0, X1: Math.max(8, recs.length + 1), Y0: st.mean - pad, Y1: st.mean + pad, xLabel: 'misura n.', yLabel: 'lettura (mm)', xDec: 0, yDec: dec,
        bands: [{ y0: st.mean - unc, y1: st.mean + unc, color: 'rgba(44,103,220,0.10)' }],
        series: [{ x: [0, Math.max(8, recs.length + 1)], y: [st.mean, st.mean], color: '#2c67dc', width: 2, dash: [7, 5] }],
        points: recs.map((x, i) => ({ x: i + 1, y: x.R, color: GROUPS[x.grp][1], r: 6 })),
        legend: [...legend, ['media', '#2c67dc']],
      });
      return;
    }
    const res = Math.min(...recs.map((x) => x.res)), bins = new Map();
    for (const x of recs) { const b = Math.round(x.R / res); bins.set(b, (bins.get(b) || 0) + 1); }
    const bs = [...bins.keys()], lo = Math.min(...bs) - 3, hi = Math.max(...bs) + 3, top = Math.max(...bins.values());
    ui.drawPlot({
      X0: (lo - 0.5) * res, X1: (hi + 0.5) * res, Y0: 0, Y1: Math.max(4, top + 1), xLabel: 'lettura (mm)', yLabel: 'quante volte', yDec: 0, xDec: res < 0.1 ? 2 : 1,
      bars: [...bins.entries()].map(([b, c]) => ({ x0: (b - 0.5) * res, x1: (b + 0.5) * res, y: c, color: 'rgba(232,69,44,0.75)' })),
      series: [{ x: [st.mean, st.mean], y: [0, Math.max(4, top + 1)], color: '#2c67dc', width: 2, dash: [7, 5] }],
      legend: [['media', '#2c67dc']],
    });
  }

  // ───────────────────────── misure ─────────────────────────
  const yes = (v) => (v === null ? '—' : v ? 'entra' : 'non entra');
  function hudGauge() {
    const t = tests[shaftI], v = verdict(t.P, t.NP), n = batch.length;
    const cnt = { buono: 0, grande: 0, piccolo: 0 }; let done = 0;
    tests.forEach((x) => { const w = verdict(x.P, x.NP); if (w) { cnt[w]++; done++; } });
    const vt = { buono: 'buono', grande: 'troppo grande', piccolo: 'troppo piccolo' }[v] || '—';
    ui.setStatus(paused ? 'in pausa' : gMove || seq ? 'controllo' : 'fermo', !!(gMove || seq) && !paused);
    ui.setClock(vt);
    ui.setSide(`P ${yes(t.P)} · NP ${yes(t.NP)}`, `albero ${shaftI + 1} di ${n}`);
    ui.setMetrics([
      { k: 'Albero', v: `${shaftI + 1} <small>di ${n}</small>`, s: GAUGE.name },
      { k: 'Lato P', v: yes(t.P), s: '20,000 mm: deve entrare' },
      { k: 'Lato NP', v: yes(t.NP), s: '19,979: non deve entrare', title: 'Il lato rosso, aperto 19,979 mm: non deve entrare' },
      { k: 'Esito', v: vt, s: v === 'grande' ? 'si riprende al tornio' : v === 'piccolo' ? 'scarto' : v === 'buono' ? 'dentro la tolleranza' : 'prova i due lati' },
      { k: 'Tolleranza', v: '21 <small>µm</small>', s: 'h7: da 0 a −0,021 mm' },
      { k: 'Lotto', v: `${cnt.buono} <small>buoni</small>`, s: `${cnt.grande} grandi · ${cnt.piccolo} piccoli · ${n - done} da fare`, title: `${done} alberi controllati su ${n}` },
    ]);
    ui.drawGauge({ D: shaftD(), i: shaftI, n, P: t.P, NP: t.NP, verdict: v, help: state.help, shafts: batch.map((D, i) => ({ D, verdict: verdict(tests[i].P, tests[i].NP) })) });
    rig.setHighlight(-1, -1);
  }
  function hud() {
    ui.setPause(paused ? 'Riprendi' : 'Pausa');
    if (state.tool === 'forcella') { hudGauge(); return; }
    const r = read(), p = piece(), hid = hidden(), t = tk(), R = fmtR(r), u = r.unit;
    const contact = atContact() && (p.D > 0 || mode() !== 'esterni');
    const dig = t === 'digitale', off = dig && !lcdOn;
    ui.setStatus(paused ? 'in pausa' : state.lock ? 'bloccato' : drag ? 'a mano' : motion || spin ? 'si muove' : contact ? 'a contatto' : 'aperto', !!(motion || spin) && !paused);
    ui.setClock(hid ? '? <small>mm</small>' : off ? 'spento' : `${R} <small>${u}</small>`);
    const how = t === 'nonio' ? `${r.main} mm + ${r.k} × ${fmt.num(r.resMm, r.dec)} mm` : t === 'orologio' ? `${r.main} mm + ${r.k} × 0,01 mm` : t === 'palmer' ? `${r.main} mm${r.half ? ' + 0,5 mm' : ''} + ${r.k} × 0,01 mm` : zref ? `relativa: ZERO a ${fmt.num(zref, 2)} mm` : 'da becchi chiusi';
    ui.setSide(hid ? 'leggi tu la misura' : how, p.D > 0 ? p.name.toLowerCase() : state.tool === 'palmer' ? 'incudine e vite libere' : 'becchi liberi');
    tags.setText(pieceTag, p.name);
    const recs = records.filter((x) => x.key === key()), st = stats(recs.map((x) => x.R));
    const unc = st ? Math.max(st.half, Math.max(...recs.map((x) => x.res))) : 0;
    const zeroCell = dig
      ? { k: 'Errore di zero', v: state.zeroErr ? `${fmt.sgn(ZERO_ERR, 2)} <small>mm</small>` : '0', s: state.zeroErr ? (zref ? 'tolto con ZERO' : 'premi ZERO da chiuso') : 'chiuso segna zero' }
      : { k: 'Errore di zero', v: state.zeroErr ? `${fmt.sgn(e0(), 2)} <small>mm</small>` : '0', s: state.zeroErr ? (hid ? 'va tolto dalla lettura' : `corretta ${fmt.num(r.R - e0(), r.dec)}`) : 'chiuso segna zero' };
    const mean = { k: 'Media', v: st && hid ? '?' : st ? `${fmt.num(st.mean, recs.every((x) => x.grp === 'n10') ? 1 : 2)} <small>mm</small>` : '—', s: st ? `± ${fmt.num(unc, 2)} · ${st.n} ${st.n === 1 ? 'misura' : 'misure'}` : 'A per annotare', title: st ? `${st.n} misure, semidispersione o sensibilità: ± ${fmt.num(unc, 2)} mm` : '' };
    const first = { k: dig ? 'Display' : 'Lettura', v: hid ? '?' : off ? 'spento' : `${R} <small>${u}</small>`, s: hid ? 'nascosta' : contact ? 'a contatto' : 'aperto' };
    let cells;
    if (t === 'nonio') {
      const N = NONI[state.nonio], res = fmt.num(N.res, r.dec);
      cells = [first,
        { k: 'Scala fissa', v: hid ? '?' : `${r.main} <small>mm</small>`, s: 'mm interi', title: 'I millimetri interi prima dello zero del nonio' },
        { k: 'Nonio', v: hid ? '?' : `tacca ${r.k}`, s: hid ? 'quale coincide?' : `${r.k} × ${res} mm` },
        { k: 'Sensibilità', v: `${res} <small>mm</small>`, s: `${N.n} tacche in ${N.len}`, title: `Nonio ${N.name}: ${N.n} tacche in ${N.len} mm` }, zeroCell, mean];
    } else if (t === 'orologio') {
      cells = [first,
        { k: 'Asta', v: hid ? '?' : `${r.main} <small>mm</small>`, s: 'all\'indice', title: 'I millimetri interi che l\'indice del cursore ha passato' },
        { k: 'Quadrante', v: hid ? '?' : `${r.k} <small>centesimi</small>`, s: hid ? 'dove punta?' : `${r.k} × 0,01 mm` },
        { k: 'Sensibilità', v: '0,01 <small>mm</small>', s: '1 giro = 1 mm', title: 'Il quadrante ha 100 tacche: un giro della lancetta è un millimetro' }, zeroCell, mean];
    } else if (t === 'palmer') {
      cells = [first,
        { k: 'Bussola', v: hid ? '?' : `${fmt.num(r.sleeve, 1)} <small>mm</small>`, s: 'mm e mezzi mm', title: 'Sopra la linea i millimetri, sotto i mezzi millimetri' },
        { k: 'Tamburo', v: hid ? '?' : `tacca ${r.k}`, s: hid ? 'quale è sulla linea?' : `${r.k} × 0,01 mm` },
        { k: 'Sensibilità', v: '0,01 <small>mm</small>', s: 'passo 0,5 · 50 tacche', title: 'Un giro del tamburo fa avanzare la vite di 0,5 mm; il tamburo ha 50 tacche' }, zeroCell, mean];
    } else {
      cells = [first,
        { k: 'Zero', v: zref ? `${fmt.num(zref, 2)} <small>mm</small>` : 'assoluto', s: zref ? 'misura relativa' : 'becchi chiusi = 0', title: 'Dove è stato premuto ZERO' },
        { k: 'Unità', v: u === 'in' ? 'pollici' : 'mm', s: '1 in = 25,4 mm' },
        { k: 'Risoluzione', v: u === 'in' ? '0,0005 <small>in</small>' : '0,01 <small>mm</small>', s: u === 'in' ? '= 0,0127 mm' : 'l\'ultima cifra' }, zeroCell, mean];
    }
    ui.setMetrics(cells);
    const help = state.help && !hid;
    if (t === 'nonio') {
      const N = NONI[state.nonio];
      const lensMid = lens ?? (help ? r.sRead + (r.k * N.len) / N.n : r.sRead + N.len / 2);
      ui.drawScale({ sRead: r.sRead, nonio: state.nonio, main: r.main, k: r.k, coinM: r.coinM, R: r.R, help: state.help, quiz: hid, lens: lensMid });
      rig.setHighlight(help ? r.k : -1, help ? r.coinM : -1);
    } else {
      rig.setHighlight(-1, -1);
      if (t === 'orologio') ui.drawDial({ sRead: r.sRead, main: r.main, k: r.k, R: r.R, help: state.help, quiz: hid });
      else if (t === 'palmer') ui.drawPalmer({ sRead: r.sRead, main: r.main, half: r.half, k: r.k, R: r.R, help: state.help, quiz: hid });
      else ui.drawDigital({ str: off ? '' : r.str, unit: u, zref, sTrue: state.s, help: state.help });
    }
    rig.setPalmerHighlight(t === 'palmer' && help ? r.k : -1);
    if (dig) rig.setLCD(r.str, u, lcdOn);
    ui.refresh('s');
    // senza misure annotate il grafico vuoto segue la lettura
    if ((!recs.length || hid) && `${r.R}${hid}` !== lastEmptyR) { lastEmptyR = `${r.R}${hid}`; plotDirty = true; }
  }
  let lastEmptyR = null;

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    if (!paused && dt > 0) { stepSeq(dt); stepMotion(dt); }
    stepPose(dt);
    rig.tick(dt);
    if (pendingView) { setView(pendingView); pendingView = null; }
    if (follow) {
      const p = followPoint(), d = p.clone().sub(follow);
      if (d.lengthSq() > 0) { follow.copy(p); camera.position.add(d); stage.controls.target.add(d); const tw = stage._tween; if (tw) for (const v of [tw.p0, tw.p1, tw.q0, tw.q1]) v.add(d); }
    }
    stage.outlined = state.outline ? [state.tool === 'palmer' ? rig.thimble : state.tool === 'forcella' ? rig.gauge : rig.slider] : [];
    stage.update(dt);
    AC = null;
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.08) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); if (plotDirty) drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  stage.setAmbient(0.04 + 0.96 * state.ambient);
  ui.refresh();
  rig.setNonio(state.nonio, e0());
  setup();
  stepPose(0);
  // sul telefono il calibro è una striscia sottile: le etichette lo coprirebbero, partono spente
  if (window.matchMedia('(max-width: 720px)').matches) { ui.togglePanel(); state.labels = false; ui.refresh('labels'); }
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Le misure annotate', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = {
    state, ui, stage, rig, THREE, plotView, setView, records: () => records, seq: () => seq, read, piece, size, lim, phi: () => phi, score: () => score,
    zref: () => zref, tests: () => tests, batch: () => batch, shaft: () => shaftI, gauge, tk,
  };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
