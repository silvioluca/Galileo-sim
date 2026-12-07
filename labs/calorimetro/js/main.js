// main.js — Il calorimetro
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { G, CW, LF, CAL, ME, CUP, METALS, LIQUIDS, HEATER, JOULE, Mix, Electric, Paddle, Tilting, analyse, derive, dulong, read, cubes, cubeSide, surfaceLoss } from './physics.js';
import { Rig, heatColor, liquidColor, CX, CB, RIM, LID, HOT, RAIL, JUG, BATH, DROP, JV } from './rig.js';
import { createUI, fmt } from './ui.js';

const DEG = Math.PI / 180;
const DT = 0.02;                                          // passo di calcolo (s)
const PRE = 60, POST = 90;                                // secondi registrati prima dell'aggiunta e dopo l'equilibrio
const BASE = {
  exp: 'mix', add: 'water', cont: 'dewar', m1: 150, T1: 20, m2: 150, T2: 60, metal: 'cu', mm: 150, mi: 40, Ti: 0, Ta: 20,
  liq: 'water', ml: 200, Tl: 20, V: 10, dur: 5, M: JOULE.m, n: 20, mw: JOULE.mw, off: 0,
  stir: true, corr: true, useMe: true, speed: 10, plotKind: 'Tt',
};
const state = { ...BASE, cutaway: true, colors: true, outline: false, labels: true, quality: 'low' };

const RUN = [{ wait: 1.2 }, { go: true }, { finish: true }, { wait: 1.5 }];
const METAL = { add: 'metal', m1: 200 };
// esperimenti classici: [id, testo, descrizione, impostazioni, passi, inquadratura]
const PRESETS = [
  ['me', 'La massa equivalente', 'Acqua a 20 °C e altrettanta a 60 °C: ci si aspetta 40 °C, ma la temperatura finale è più bassa di circa un grado, perché si scalda anche il vaso. Il calorimetro vale quanto una ventina di grammi d\'acqua', {}, RUN, 'overview'],
  ['cu', 'Il calore specifico del rame', 'Centocinquanta grammi di rame passano dall\'acqua bollente a quella del calorimetro: dal salto di temperatura si ricava il calore specifico', { ...METAL }, RUN, 'overview'],
  ['insul', 'Perché serve l\'isolante', 'La stessa misura con l\'alluminio e l\'acqua a 35 °C: prima nel calorimetro, poi in un bicchiere scoperto, dove il valore letto è troppo basso. Alla fine la correzione delle dispersioni recupera quasi tutto l\'errore', { ...METAL, metal: 'al', T1: 35, corr: false }, [...RUN, { set: { cont: 'beaker' } }, ...RUN, { wait: 2 }, { set: { corr: true } }, { wait: 1 }], 'inside'],
  ['dp', 'La legge di Dulong e Petit', '1819: cinque metalli, uno dopo l\'altro. Il calore specifico cala quando la massa molare cresce, c ≈ 3R/M: una mole di metallo ha quasi sempre la stessa capacità termica', { ...METAL, metal: 'al', speed: 30, plotKind: 'val' }, ['al', 'fe', 'cu', 'sn', 'pb'].flatMap((metal) => [{ set: { metal } }, ...RUN]), 'overview'],
  ['x', 'Il campione ignoto', 'Un metallo lucido senza etichetta. Si misura il suo calore specifico e, con la legge di Dulong e Petit, se ne stima la massa molare: quale metallo può essere?', { ...METAL, metal: 'x', plotKind: 'val' }, RUN, 'inside'],
  ['ice', 'Il calore latente del ghiaccio', 'Quaranta grammi di ghiaccio a 0 °C in 200 g d\'acqua a 40 °C: fondere il ghiaccio assorbe molto più calore che scaldare poi l\'acqua fusa', { add: 'ice', m1: 200, T1: 40 }, RUN, 'inside'],
  ['freezer', 'Ghiaccio dal congelatore', 'Lo stesso ghiaccio a −18 °C: prima di fondere deve scaldarsi fino a 0 °C, e l\'acqua si raffredda un poco di più', { add: 'ice', m1: 200, T1: 40, Ti: -18 }, RUN, 'inside'],
  ['left', 'Ghiaccio che avanza', 'Troppo ghiaccio e acqua già fresca: arrivata a 0 °C l\'acqua non può più fondere il resto, e i due restano insieme in equilibrio', { add: 'ice', m1: 150, T1: 12, mi: 60 }, RUN, 'inside'],
  ['elec', 'Il riscaldatore elettrico', 'Dieci volt per cinque minuti: dall\'energia V·I·t e dall\'aumento di temperatura si ricava il calore specifico dell\'acqua. Viene un po\' troppo grande, perché una parte del calore si disperde', { exp: 'elec' }, RUN, 'inside'],
  ['liquids', 'Acqua, glicerina e olio', 'La stessa energia a 200 g di acqua, glicerina e olio: l\'olio si scalda quasi il doppio dell\'acqua', { exp: 'elec', speed: 30, plotKind: 'TQ' }, ['water', 'glycerol', 'oil'].flatMap((liq) => [{ set: { liq } }, ...RUN]), 'overview'],
  ['rumford', 'Il trucco di Rumford', 'Con l\'aria a 20 °C si parte da 12,5 °C e si finisce vicino a 27,5 °C: il calore che entra nella prima metà compensa quello che esce nella seconda, e il calore specifico torna giusto', { exp: 'elec', Tl: 12.5, V: 12, dur: 4 }, RUN, 'overview'],
  ['joule', 'Il mulinello di Joule', '1850: due pesi da 13 kg scendono venti volte per 1,60 m e fanno girare le pale nell\'acqua, che si scalda di soli tre decimi di grado. Da lavoro e calore si ricava quanti joule vale una caloria', { exp: 'joule', speed: 30 }, RUN, 'overview'],
  ['joule2', 'Joule, compensando le dispersioni', 'La stessa prova partendo con l\'acqua 0,16 °C più fredda dell\'aria: gli scambi con l\'aria si compensano e il risultato si avvicina a 4,186 J per caloria', { exp: 'joule', off: -0.16, speed: 60, plotKind: 'TW' }, RUN, 'vessel'],
];
const VIEWS = { mix: [['overview', 'Panoramica'], ['inside', 'Dentro il calorimetro'], ['source', 'A sinistra']], elec: [['overview', 'Panoramica'], ['inside', 'Dentro il calorimetro'], ['source', 'L\'alimentatore']], joule: [['overview', 'Panoramica'], ['vessel', 'Le pale'], ['weight', 'La carrucola']] };
const VAL = { water: ['val', 'massa equivalente', 'La massa equivalente ricavata in ogni prova'], metal: ['val', 'Dulong e Petit', 'Il calore specifico in funzione della massa molare'], ice: ['val', 'calore latente', 'Il calore latente ricavato in ogni prova'] };
const REBUILD = new Set(['exp', 'add', 'cont', 'm1', 'T1', 'm2', 'T2', 'metal', 'mm', 'mi', 'Ti', 'Ta', 'liq', 'ml', 'Tl', 'V', 'dur', 'M', 'n', 'mw', 'off']);
const ease = (t, a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a + (b - a) * k;

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-1.6, 4.0, 2.9], keyTarget: [0, 0.6, 0], shadowBox: [-1.5, 1.5, 1.6, -1.5], shadowFar: 9, fog: [8, 55] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  const rig = new Rig();
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));
  const tilt = new Tilting(JUG.r - 0.0003, JUG.H);

  // ───────────────────────── stato della prova ─────────────────────────
  const isM = () => state.exp === 'mix', isE = () => state.exp === 'elec', isJ = () => state.exp === 'joule';
  let sim = null, phase = 'ready', act = null, acc = 0, nextS = 0, tr = { t: [], T: [], Q: [] }, tAdd = 0, tEq = null, T1r = 0, result = null;
  let records = [], ghost = null, paused = false, seq = null, pendingView = null, view = 'overview', plotDirty = true, spin = 0, lidK = 0, ice = [], tripped = false;
  const digits = () => (isJ() ? 3 : 2);
  const reading = () => read(sim.Tp, digits());
  const me = () => (state.useMe ? ME : 0);
  const elapsed = () => (phase === 'ready' || (isM() && !sim.added) ? 0 : Math.max(0, sim.t - tAdd));

  /** Prepara la prova: si registra già un minuto di temperatura, poi il tempo aspetta il via. */
  function reset(keepGhost = true) {
    if (keepGhost && phase === 'done') ghost = { exp: state.exp, Ta: sim.o.Ta, t: tr.t.map((t) => t - tAdd), T: tr.T.slice() };
    const s = state;
    sim = isM() ? new Mix({ add: s.add, cont: s.cont, m1: s.m1 / 1000, T1: s.T1, m2: s.m2 / 1000, T2: s.T2, metal: s.metal, mm: s.mm / 1000, mi: s.mi / 1000, Ti: s.Ti, Ta: s.Ta })
      : isE() ? new Electric({ liq: s.liq, m: s.ml / 1000, T1: s.Tl, V: s.V, Ta: s.Ta })
        : new Paddle({ M: s.M, n: s.n, mw: s.mw, off: s.off, Ta: s.Ta });
    phase = 'ready'; act = null; acc = 0; nextS = 0; tr = { t: [], T: [], Q: [] }; tAdd = PRE; tEq = null; result = null; tripped = false;
    ice = isM() && s.add === 'ice' ? Array.from({ length: cubes(sim.o.mi) }, () => ({ state: '', rz: 0 })) : [];
    for (let i = 0; i < PRE / DT; i++) { one(); }
    sample(true);
    T1r = reading();
    plotDirty = true;
  }
  function one() { if (isJ()) sim.step(DT); else sim.step(DT, state.stir); if (sim.t >= nextS) sample(); }
  function sample(force = false) {
    if (!force) nextS = sim.t + (isJ() ? 2 : 1);
    tr.t.push(sim.t); tr.T.push(reading()); tr.Q.push(isE() ? sim.Q : isJ() ? sim.W : 0);
    plotDirty = true;
  }
  function go() {
    if (act) return;
    if (phase !== 'ready') reset();
    paused = false; phase = 'run'; tAdd = sim.t; T1r = reading();
    if (isM()) act = { t: 0, f0: (state.m2 / 1000 / 998) / (Math.PI * tilt.r ** 2 * JUG.H), poured: 0, end: false };
    else sim.start();
  }
  const busy = () => phase === 'run' || !!seq;
  function togglePause() { if (paused) paused = false; else if (busy()) paused = true; }

  function advance(dt) {
    if (phase !== 'run') return;
    if (act) moveAct(dt);
    acc += dt * (act ? 1 : state.speed);
    let n = Math.floor(acc / DT);
    acc -= n * DT;
    for (; n > 0 && phase === 'run'; n--) {
      one();
      if (isE() && sim.on && sim.tOn >= state.dur * 60 - 1e-6) sim.on = false;
      if (isE() && !sim.on && sim.tOn < state.dur * 60 - 0.1) tripped = true;
      if (act) continue;
      if (tEq === null && sim.settled) tEq = sim.t;
      if (tEq !== null && sim.t >= tEq + (isM() && !sim.iceLeft ? POST : isM() ? 20 : 0)) finish();
    }
  }
  function finish() {
    phase = 'done';
    sample(true);
    if (isM()) {
      const A = sim.iceLeft ? null : analyse(tr.t, tr.T, tAdd, tEq, sim.t);
      result = { m: state.add, o: { ...sim.o }, A, left: sim.mi };
    } else if (isE()) result = { m: 'elec', o: { ...sim.o }, Q: sim.Q, dT: reading() - T1r, xs: tr.Q.slice(), ys: tr.T.slice() };
    else result = { m: 'joule', o: { ...sim.o }, J: sim.derive(reading() - T1r), dT: reading() - T1r, W: sim.W };
    if (value(result) !== null) records.push(result);
    if (records.length > 60) records.shift();
    plotDirty = true;
  }
  /** Il valore ricavato da una prova, con le scelte attuali (correzione, calorimetro nel conto). */
  function value(r) {
    if (!r) return null;
    if (r.m === 'elec') return r.dT > 0.2 ? Electric.derive(r.o, r.Q, r.dT, me()) : null;
    if (r.m === 'joule') return r.dT > 0.004 ? r.J : null;
    if (!r.A) return null;
    const [a, b] = temps(r), v = derive(r.o, a, b, me());
    return Math.abs(b - a) > 0.2 && isFinite(v) ? v : null;
  }
  const temps = (r) => (state.corr ? [r.A.T1c, r.A.Tfc] : [r.A.T1, r.A.Tf]);
  const truth = (r) => (r.m === 'water' ? ME : r.m === 'metal' ? METALS[r.o.metal].c : r.m === 'ice' ? LF : r.m === 'elec' ? LIQUIDS[r.o.liq].c : CAL);
  const showVal = (m, v, small = true) => { const u = (x) => (small ? ` <small>${x}</small>` : ` ${x}`); return m === 'water' ? `${fmt.num(v * 1000, 1)}${u('g')}` : m === 'ice' ? `${fmt.num(v / 1000, 1)}${u('kJ/kg')}` : m === 'joule' ? `${fmt.num(v, 3)}${u('J/cal')}` : `${fmt.num(v, 0)}${u('J/(kg·K)')}`; };

  // ───────────────────────── il travaso ─────────────────────────
  const surface = { y: CB };
  /** Dove sta il bicchiere quando il bordo versa nel punto giusto, inclinato di th. */
  const pourPose = (th) => { const [lx, ly] = tilt.lip(th), up = DROP.lip + 0.05 * (1 - Math.min(1, th / 1.4)); return { x: DROP.x - lx, y: up - ly }; };
  function moveAct(dt) {
    act.t += dt;
    const t = act.t;
    if (state.add === 'water') {
      if (t > 2.6 && act.poured < 1) {
        if (!sim.added) { sim.mark(); tAdd = sim.t; }
        const k = Math.min(1 - act.poured, dt / 2.6);
        act.poured += k; sim.pour(sim.o.m2 * k + (act.poured >= 1 - 1e-9 ? 1 : 0));
        if (act.poured >= 1 - 1e-9) act.tEnd = t;
      }
      if (act.tEnd && t > act.tEnd + 2.6) act = null;
    } else if (state.add === 'metal') {
      const y = sampleY(t);
      sim.inAir = t > 0.55 && !sim.inWater;
      if (!sim.inWater && t > 2.2 && y < surface.y) { sim.inAir = false; sim.mark(); sim.inWater = true; tAdd = sim.t; }
      if (t > 3.9) act = null;
    } else {
      const n = cubes(sim.o.mi);
      for (let i = 0; i < n; i++) {
        const c = ice[i];
        if (!c.state && t > 2.9 + 0.17 * i) { c.state = 'fall'; c.v = 0; c.x = DROP.x + 0.006 * Math.sin(i * 2.1); c.y = DROP.lip; c.z = 0.008 * Math.cos(i * 1.7); }
        if (c.state === 'fall') { c.v += 9.8 * dt; c.y -= c.v * dt; c.rz += 6 * dt; if (c.y < surface.y) { c.state = 'float'; if (!sim.added) { sim.mark(); tAdd = sim.t; } sim.dropIce(sim.o.mi / n); } }
      }
      if (t > 2.9 + 0.17 * n + 2.4 && ice.every((c) => c.state === 'float')) act = null;
    }
  }
  const bathY = HOT.top + 0.012;
  /** Quota del fondo del campione durante lo spostamento. */
  const sampleY = (t) => (t < 2.2 ? mix(bathY, 0.29, ease(t, 0.2, 1.1)) : mix(0.29, CB + 0.002, ease(t, 2.2, 3.4)));
  const iceSlot = (i) => { const k = i % 6, a = (75 + (k - 1) * 53) * DEG, r = k ? 0.0215 : 0; return { x: CX - 0.003 + r * Math.cos(a), z: r * Math.sin(a), layer: Math.floor(i / 6), rx: 0.22 * Math.sin(i * 2.3), ry: i * 1.1, rz: 0.2 * Math.cos(i * 1.9) }; };

  // ───────────────────────── esperimenti classici ─────────────────────────
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!seq.started) {
      seq.started = true; seq.t = 0;
      if (st.set) { Object.assign(state, st.set); if (Object.keys(st.set).some((k) => REBUILD.has(k))) reset(); ui.refresh(); ui.sync(); plotDirty = true; }
      if (st.go) go();
    }
    seq.t += dt;
    const done = st.wait ? seq.t >= st.wait : st.finish ? phase === 'done' || seq.t > 400 : true;
    if (done) { seq.i++; seq.started = false; if (seq.i >= seq.list.length) seq = null; }
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const ui = createUI(state, {
    presets: PRESETS, views: () => VIEWS[state.exp], metals: METALS, liquids: LIQUIDS,
    kinds: () => (isM() ? [['Tt', 'T(t)', 'La temperatura nel tempo, con le due rette prolungate'], VAL[state.add]] : isE() ? [['Tt', 'T(t)', 'La temperatura nel tempo'], ['TQ', 'T ed energia', 'La temperatura in funzione dell\'energia fornita']] : [['Tt', 'T(t)', 'La temperatura nel tempo'], ['TW', 'T e lavoro', 'La temperatura in funzione del lavoro dei pesi']]),
    text: { V: () => `${fmt.num(state.V, 1)} V <small>· ${fmt.num(state.V ** 2 / HEATER.R, 1)} W</small>` },
  }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        Object.assign(state, BASE, p[3]);
        records = []; ghost = null; paused = false;
        rig.setExp(state.exp); reset(false); ui.refresh(); ui.sync();
        seq = { list: p[4], i: 0, started: false };
        pendingView = p[5];
        break;
      }
      case 'exp':
        seq = null; ghost = null; paused = false;
        state.speed = isJ() ? 30 : 10;
        rig.setExp(state.exp); reset(false); ui.refresh(); ui.sync(); setView('overview');
        break;
      case 'add':
        seq = null; ghost = null; paused = false;
        state.m1 = state.add === 'water' ? 150 : 200; state.T1 = state.add === 'ice' ? 40 : 20;
        reset(false); ui.refresh(); ui.sync();
        break;
      case 'view': setView(arg); break;
      case 'go': seq = null; go(); break;
      case 'reset': seq = null; paused = false; reset(); break;
      case 'pause': togglePause(); break;
      case 'clear': records = []; ghost = null; plotDirty = true; break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'cutaway': rig.setCutaway(state.cutaway); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      case 'corr': case 'useMe': plotDirty = true; break;
      case 'speed': case 'stir': case 'colors': case 'outline': case 'labels': break;
      default: if (REBUILD.has(k)) { seq = null; paused = false; reset(); }
    }
  });

  // ───────────────────────── etichette ─────────────────────────
  const tag = (text, cls, pos, vis) => tags.add(text, cls, pos, vis);
  const bench = () => !isJ();
  tag('Coperchio', '', (o) => o.set(CX - 0.045, LID + 0.012, 0.01), () => bench() && rig.jacket.visible && lidK < 0.1 && view !== 'inside');
  tag('Isolante', 'floor alt', (o) => o.set(CX - 0.05, 0.1, 0.035), () => bench() && rig.jacket.visible && state.cutaway);
  tag('Agitatore', '', (o) => o.set(CX + 0.014, 0.35, -0.016), bench);
  tag('Sonda di temperatura', '', (o) => o.set(CX + 0.029, 0.2, 0.014), () => bench() && view === 'inside');
  tag('Acqua bollente', '', (o) => o.set(HOT.x - 0.03, HOT.top + BATH.H, 0.02), () => isM() && state.add === 'metal');
  tag('Acqua calda', '', (o) => o.set(HOT.x, JUG.rest + JUG.H / 2, 0.02), () => isM() && state.add === 'water' && phase === 'ready');
  tag('Ghiaccio', '', (o) => o.set(HOT.x, JUG.rest + JUG.H / 2, 0.02), () => isM() && state.add === 'ice' && phase === 'ready');
  tag('Termometro', 'floor', (o) => o.set(0.37, 0.157, 0.1), () => bench() && view !== 'inside');
  tag('Resistenza', 'floor alt', (o) => o.set(CX - 0.02, CB + 0.026, 0.012), () => isE() && view === 'inside');
  tag('Alimentatore', '', (o) => o.set(-0.26, 0.135, 0), isE);
  tag('Tamburo e manovella', '', (o) => o.set(0.02, JV.drum + 0.14, 0), () => isJ() && view !== 'vessel');
  tag('Recipiente', 'floor alt', (o) => o.set(-0.1, JV.y + JV.H + 0.005, 0), () => isJ() && view === 'overview');
  tag('Pale mobili', 'floor alt', (o) => o.set(0.055, JV.y + 0.12, 0.05), () => isJ() && view === 'vessel' && state.cutaway);
  tag('Perno', '', (o) => o.set(-0.016, JV.drum - 0.058, 0), () => isJ() && view === 'vessel');
  tag('Carrucola', '', (o) => o.set((view === 'weight' ? 1 : -1) * JV.wx, JV.drum + 2 * JV.wr, 0), isJ);
  tag('Peso di piombo', 'floor', (o) => o.set(JV.wx + 0.025, JV.wy0 + JOULE.h - (sim.s ?? 0) + JV.weight * 0.4, 0.03), isJ);

  // ───────────────────────── inquadrature ─────────────────────────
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
      let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity, behind = false;
      for (const p of pts) { pv.copy(p).project(cam); if (pv.z > 1 || pv.z < -1) behind = true; const x = (pv.x * 0.5 + 0.5) * Wd, y = (-pv.y * 0.5 + 0.5) * Hh; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
      return behind ? { x0: 0, x1: Infinity, y0: 0, y1: Infinity } : { x0: a, x1: b, y0: c, y1: d };
    };
    const put = (d) => { cam.position.copy(target).addScaledVector(dirv, d); cam.lookAt(target); cam.updateMatrixWorld(); };
    let dist = 1;
    for (let it = 0; it < 3; it++) {
      let lo = 0.02, hi = 20;
      for (let k = 0; k < 32; k++) { const d = Math.sqrt(lo * hi); put(d); const b = bounds(); if (b.x1 - b.x0 <= rect.x1 - rect.x0 && b.y1 - b.y0 <= rect.y1 - rect.y0) hi = d; else lo = d; }
      dist = hi; put(dist);
      const b = bounds(), wpp = (2 * dist * Math.tan((camera.fov * DEG) / 2)) / Hh;
      right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1);
      target.addScaledVector(right, -(((rect.x0 + rect.x1) / 2) - (b.x0 + b.x1) / 2) * wpp).addScaledVector(up, (((rect.y0 + rect.y1) / 2) - (b.y0 + b.y1) / 2) * wpp);
    }
    put(dist);
    return { pos: cam.position.toArray(), target: target.toArray() };
  }
  const box = (a, b, c, d, e, f) => { const o = []; for (const x of [a, d]) for (const y of [b, e]) for (const z of [c, f]) o.push(V(x, y, z)); return o; };
  function viewPose(id) {
    if (isJ()) {
      if (id === 'vessel') return fitPose(V(0.12, 0.22, 1).normalize(), box(-0.16, JV.y - 0.03, -0.05, 0.16, JV.drum + 0.12, 0.11));
      if (id === 'weight') return fitPose(V(0.25, 0.1, 1).normalize(), box(JV.wx - 0.2, 1.5, -0.05, JV.wx + 0.2, JV.drum + 2 * JV.wr + 0.04, 0.06));
      return fitPose(V(0.26, 0.12, 1).normalize(), box(-0.82, 0, -0.22, 0.82, 2.04, 0.2));
    }
    if (id === 'inside') return fitPose(V(-0.06, 0.2, 1).normalize(), box(CX - 0.075, 0.02, 0, CX + 0.075, LID + 0.05, 0.03));
    if (id === 'source') return isE() ? fitPose(V(-0.05, 0.25, 1).normalize(), box(-0.37, 0.018, 0.08, -0.15, 0.14, 0.16)) : fitPose(V(0.1, 0.22, 1).normalize(), box(HOT.x - 0.1, 0.018, -0.05, HOT.x + 0.1, 0.24, 0.09));
    return fitPose(V(0.16, 0.26, 1).normalize(), box(-0.43, 0, -0.17, 0.5, isE() ? 0.42 : RAIL.y + 0.03, 0.16));
  }
  function setView(id, instant = false) {
    view = id;
    const v = viewPose(id);
    if (instant) { stage.cancelTween(); camera.position.set(...v.pos); stage.controls.target.set(...v.target); stage.controls.update(); } else stage.flyTo(v.pos, v.target);
  }
  function onResize() {
    const w = window.innerWidth, hh = window.innerHeight, r = freeRect();
    stage.resize(w, hh, Math.round((r.x0 + r.x1) / 2 - w / 2), Math.round(hh / 2 - (r.y0 + r.y1) / 2));
  }
  window.addEventListener('resize', onResize);
  canvas.addEventListener('pointerdown', () => stage.cancelTween(), { capture: true });
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase(), vs = VIEWS[state.exp];
    if (k === ' ') { e.preventDefault(); if (e.target instanceof HTMLButtonElement) e.target.blur(); seq = null; go(); } else if (k === 'p') togglePause();
    else if (k === 'r') { seq = null; paused = false; reset(); } else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k >= '1' && k <= String(vs.length)) setView(vs[Number(k) - 1][0]);
  });

  // ───────────────────────── la scena a ogni fotogramma ─────────────────────────
  const col = new THREE.Color(), col2 = new THREE.Color(), plain = new THREE.Color(LIQUIDS.water.color);
  const tint = (T, out) => (state.colors ? heatColor(T, out) : out.copy(plain));
  function drawBench(dt) {
    const t = act ? act.t : 0, moving = !!act, before = phase === 'ready', add = state.add;
    if (state.stir && !paused) spin += dt * 22;
    rig.stirrer.rotation.y = spin;
    rig.setContainer(isM() ? state.cont : 'dewar');
    const open = isM() && moving && !(act.tEnd && t > act.tEnd + 0.9) && !(add === 'metal' && t > 3.5) && !(add === 'ice' && ice.length && ice.every((c) => c.state === 'float'));
    lidK += Math.max(-dt * 2.2, Math.min(dt * 2.2, (open ? 1 : 0) - lidK));
    rig.setLid(lidK);
    if (isE()) {
      if (state.colors) heatColor(sim.T, col).lerp(liquidColor(state.liq, col2), 0.45); else liquidColor(state.liq, col);
      rig.setWater(sim.volume, col);
      rig.setElectric({ V: state.V, I: state.V / HEATER.R, on: sim.on });
      rig.stepSteam(dt, [{ x: CX, y: LID + 0.01, r: 0.03, k: 0 }]);
      return;
    }
    // il campione: nell'acqua bollente, in viaggio, nel vaso
    const S = sim.S, area = Math.PI * CUP.R ** 2, Vw = sim.mw / 998 + sim.mi / 998;
    let vol = Vw;
    if (add === 'metal') {
      const y = before ? bathY : moving ? sampleY(t) : CB + 0.002, x = before ? HOT.x : moving ? mix(HOT.x, DROP.x, ease(t, 1.1, 2.1)) : DROP.x;
      const a = S.V / S.h, inCup = Math.abs(x - DROP.x) < 0.01;
      if (inCup) vol += a * Math.min(S.h, Math.max(0, (Vw / area - (y - CB)) / (1 - a / area)));
      rig.setCarriage(x, null);
      rig.setSample(true, { key: state.metal, h: S.h, x, y, top: RAIL.y - 0.018, heat: state.colors ? 0.22 * Math.max(0, (sim.Ts - 20) / 80) : 0 });
      rig.setJug(false); rig.setStream(false); rig.setIce([]);
    } else {
      rig.setSample(false, {});
      const iceMode = add === 'ice', n = iceMode ? cubes(state.mi / 1000) : 0;
      // il bicchiere: a riposo, sollevato, sopra il vaso, inclinato, e ritorno
      let f = 0, th = 0, p = { x: HOT.x, y: JUG.rest };
      if (!iceMode) f = before ? (state.m2 / 998e3) / (Math.PI * tilt.r ** 2 * JUG.H) : moving ? act.f0 * (1 - act.poured) : 0;
      if (moving) {
        const last = iceMode ? 2.9 + 0.17 * n + 0.2 : act.tEnd ?? 1e6, full = iceMode ? 1.75 : tilt.angle(f);
        th = full * ease(t, 2.0, 2.6) * (1 - ease(t, last + 0.1, last + 0.7));
        const over = pourPose(th), hi = 0.36, go1 = ease(t, 0.9, 1.9) * (1 - ease(t, last + 0.7, last + 1.6)), up = ease(t, 0.1, 0.9) * (1 - ease(t, last + 1.6, last + 2.4));
        p = { x: mix(HOT.x, over.x, go1), y: mix(mix(JUG.rest, hi, up), over.y, go1) };
      }
      if (iceMode) {
        rig.setJug(true, { ...p, th });
      } else {
        const level = f > 1e-3 ? tilt.level(f, th) : null;
        rig.setJug(true, { ...p, th, level, color: tint(state.T2, col) });
      }
      rig.setCarriage(p.x, p.y);
      surface.f = f;
    }
    const y = rig.setWater(vol, tint(sim.Tw, col));
    surface.y = y;
    if (add === 'water') rig.setStream(moving && act.t > 2.6 && act.poured < 1, DROP.x, y, pourLip(), tint(state.T2, col));
    else rig.setStream(false);
    if (add === 'ice') {
      const n = ice.length, left = sim.mi > 0 || !sim.added, side = !sim.added || moving ? cubeSide(state.mi / 1000, n) : cubeSide(sim.mi, n), c = Math.cos(jugTh()), s = Math.sin(jugTh()), g = rig.grip.position, now = performance.now() / 1000;
      rig.setIce(!left && !moving ? [] : ice.map((q, i) => {
        if (q.state === 'fall') return { x: q.x, y: q.y, z: q.z, rx: 0.4, ry: i, rz: q.rz, a: side };
        if (q.state === 'float') { const k = iceSlot(i); return { x: k.x, y: Math.max(CB + side / 2, y - side * (0.4 + k.layer * 1.02) + 0.0007 * Math.sin(now * 2.3 + i)), z: k.z, rx: k.rx, ry: k.ry + (state.stir && !paused ? 0.05 * Math.sin(now + i) : 0), rz: k.rz, a: side }; }
        // ancora nel bicchiere: tre per strato
        const a = (i % 3) * 2.094 + Math.floor(i / 3) * 0.6, lx = 0.0165 * Math.cos(a), ly = -JUG.H / 2 + side * (0.52 + Math.floor(i / 3)), lz = 0.0165 * Math.sin(a);
        return { x: g.x + lx * c + ly * s, y: g.y - lx * s + ly * c, z: lz, rx: 0, ry: a, rz: -jugTh(), a: side };
      }));
    } else rig.setIce([]);
    rig.setSource(add, add === 'ice' ? state.Ti : add === 'metal' ? 100 : state.T2, tint(100, col2));
    if (!paused) rig.stepBubbles(dt);
    // il vapore, sopra l'acqua più calda di una quarantina di gradi
    const st = (T) => Math.min(1, Math.max(0, (surfaceLoss(T, state.Ta) - 4) / 22)), em = [];
    em.push(add === 'metal' ? { x: HOT.x, y: HOT.top + BATH.level, r: BATH.R, k: 1 } : add === 'water' && surface.f > 0 ? { x: rig.grip.position.x, y: rig.grip.position.y + 0.02, r: JUG.r, k: st(state.T2) } : null);
    em.push(state.cont === 'beaker' || lidK > 0.4 ? { x: CX, y: RIM, r: CUP.R, k: st(sim.Tw) } : null);
    if (!paused) rig.stepSteam(dt, em);
  }
  const jugTh = () => -rig.jug.rotation.z;
  const pourLip = () => { const th = jugTh(); return rig.grip.position.y + tilt.lip(th)[1]; };
  function drawMill() {
    if (state.colors) heatColor(sim.T + (sim.base ? (sim.T - sim.base.T) * 60 : 0), col); else col.copy(plain);
    rig.setMill({ s: sim.s, spin: sim.spin, drum: sim.drum, M: state.M, mw: state.mw, color: col, linked: sim.phase !== 'rewind' });
  }

  // ───────────────────────── grafici ─────────────────────────
  function drawPlot() {
    plotDirty = false;
    const dot = (x, y, color, extra = {}) => ({ x, y, color, r: 7, ring: '#ffffff', ...extra }), k = state.plotKind;
    if (k === 'Tt') {
      const xs = tr.t.map((t) => (t - tAdd) / 60), G0 = ghost && ghost.exp === state.exp && ghost.Ta === state.Ta ? ghost : null, gx = G0 ? G0.t.map((t) => t / 60) : [];
      const all = G0 ? tr.T.concat(G0.T) : tr.T, span = Math.max(isJ() ? 0.1 : 1.5, Math.max(...all) - Math.min(...all)), lo = Math.min(...all) - span * 0.12, hi = Math.max(...all) + span * 0.34;
      const X1 = Math.max(isJ() ? 4 : 2.5, xs.at(-1) * 1.04, ...(gx.length ? [gx.at(-1)] : [])), series = [], vlines = [{ x: 0, color: 'rgba(42,47,54,0.35)' }];
      if (G0) series.push({ x: gx, y: G0.T, color: '#b4bac2', width: 2.4 });
      series.push({ x: xs, y: tr.T, color: '#e0472c', width: 3.2 });
      if (result && result.A && state.corr) {
        const A = result.A, ts = (A.ts - tAdd) / 60, line = (f, a, b) => ({ x: [a, b], y: [f.at(a * 60 + tAdd), f.at(b * 60 + tAdd)], color: '#2c67dc', width: 2, dash: [7, 6] });
        series.push(line(A.pre, -PRE / 60, ts), line(A.post, ts, xs.at(-1)), { x: [ts, ts], y: [A.T1c, A.Tfc], color: '#2c67dc', width: 2.6 });
      }
      ui.drawPlot({ series, vlines, points: [dot(xs.at(-1), tr.T.at(-1), '#e0472c')], X0: -PRE / 60, X1, Y0: lo, Y1: hi, xLabel: 'tempo (min)', yLabel: 'T (°C)', legend: [...(G0 ? [['prova prima', '#7d858f']] : []), ...(result?.A && state.corr ? [['rette prolungate', '#2c67dc']] : [])] });
    } else if (k === 'val' && state.add === 'metal') {
      const recs = records.filter((r) => r.m === 'metal' && value(r) !== null), Ms = Array.from({ length: 100 }, (_, i) => 22 + i * 2);
      const pts = recs.filter((r) => !METALS[r.o.metal].secret).map((r) => dot(METALS[r.o.metal].M, value(r), METALS[r.o.metal].ink, { label: METALS[r.o.metal].name.toLowerCase(), ink: METALS[r.o.metal].ink, below: r.o.metal === 'cu' }));
      // dell'ignoto si conosce solo il calore specifico: una riga orizzontale, che incontra la curva alla massa molare stimata
      const x = recs.filter((r) => METALS[r.o.metal].secret).at(-1), series = [{ x: Ms, y: Ms.map(dulong), color: '#9aa1ab', width: 2.4, dash: [7, 6] }];
      if (x) { const c = value(x), M = (3 * 8314) / c; series.push({ x: [15, M], y: [c, c], color: METALS.x.ink, width: 2 }, { x: [M, M], y: [0, c], color: METALS.x.ink, width: 2, dash: [5, 5] }); pts.push(dot(M, c, METALS.x.ink, { label: 'ignoto', ink: METALS.x.ink })); }
      ui.drawPlot({ series, points: pts, X0: 15, X1: 225, Y0: 0, Y1: 1250, xLabel: 'massa molare (g/mol)', yLabel: 'c, J/(kg·K)', legend: [['3R / M', '#5d6570']] });
    } else if (k === 'val') {
      const recs = records.filter((r) => r.m === state.add && value(r) !== null), u = state.add === 'water' ? 1000 : 1e-3, v0 = (state.add === 'water' ? ME : LF) * u, ys = recs.map((r) => value(r) * u), d = Math.max(v0 * 0.08, ...ys.map((y) => Math.abs(y - v0) * 1.2)), X1 = Math.max(5, recs.length) + 0.6;
      ui.drawPlot({ series: [{ x: [0, X1], y: [v0, v0], color: '#9aa1ab', width: 2, dash: [7, 6] }], points: ys.map((y, i) => dot(i + 1, y, '#e0472c')), X0: 0.4, X1, Y0: v0 - d, Y1: v0 + d * 1.5, xLabel: 'prova', yLabel: state.add === 'water' ? 'mₑ (g)' : 'L (kJ/kg)', legend: [['valore vero', '#5d6570']] });
    } else if (k === 'TQ') {
      const recs = records.filter((r) => r.m === 'elec' && r !== result), cut = (xs, ys) => { const i = Math.max(0, xs.findIndex((q) => q > 0) - 1); return { x: xs.slice(i).map((q) => q / 1000), y: ys.slice(i) }; };
      const series = recs.map((r) => ({ ...cut(r.xs, r.ys), color: LIQUIDS[r.o.liq].ink, width: 2, dash: [3, 4] })), now = cut(tr.Q, tr.T);
      series.push({ ...now, color: LIQUIDS[state.liq].ink, width: 3.2 });
      const C = (state.ml / 1000) * LIQUIDS[state.liq].c + CUP.C, Qm = Math.max(1, (state.V ** 2 / HEATER.R) * state.dur * 0.06, ...recs.map((r) => r.Q / 1000)), all = series.flatMap((s) => s.y).concat(T1r + (Qm * 1000) / C), lo = Math.min(...all), hi = Math.max(...all);
      series.push({ x: [0, Qm], y: [T1r, T1r + (Qm * 1000) / C], color: '#9aa1ab', width: 2, dash: [7, 6] });
      ui.drawPlot({ series, points: [dot(now.x.at(-1) ?? 0, now.y.at(-1) ?? T1r, LIQUIDS[state.liq].ink)], X0: 0, X1: Qm * 1.06, Y0: lo - 1, Y1: hi + (hi - lo) * 0.3, xLabel: 'energia (kJ)', yLabel: 'T (°C)', legend: [...new Set([...recs.map((r) => r.o.liq), state.liq])].map((q) => [LIQUIDS[q].name.toLowerCase(), LIQUIDS[q].ink]).concat([['senza perdite', '#5d6570']]) });
    } else {
      const i = Math.max(0, tr.Q.findIndex((q) => q > 0) - 1), x = tr.Q.slice(i).map((q) => q / 1000), y = tr.T.slice(i), Wm = (2 * state.M * G * JOULE.h * state.n) / 1000, dT = (Wm * 1000 * (1 - JOULE.fric)) / (state.mw * CW + JOULE.Cv);
      ui.drawPlot({ series: [{ x: [0, Wm], y: [T1r, T1r + dT], color: '#9aa1ab', width: 2, dash: [7, 6] }, { x: phase === 'ready' ? [] : x, y, color: '#e0472c', width: 3.2 }], points: [dot(phase === 'ready' || (isM() && !sim.added) ? 0 : x.at(-1), tr.T.at(-1), '#e0472c')], X0: 0, X1: Wm * 1.06, Y0: T1r - dT * 0.12, Y1: T1r + dT * 1.4, xLabel: 'lavoro dei pesi (kJ)', yLabel: 'T (°C)', legend: [['senza perdite', '#5d6570']] });
    }
  }

  // ───────────────────────── misure ─────────────────────────
  const clock = (t) => { const s = Math.floor(t + 1e-6); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const deg = (T, d = digits()) => `${fmt.num(T, d)} <small>°C</small>`;
  const GO = { water: 'Versa', metal: 'Immergi', ice: 'Aggiungi' };
  const FORM = {
    water: 'm_2 (T_2 − T_f) = (m_1 + m_e) (T_f − T_1)', metal: 'm c (T_2 − T_f) = (m_1 + m_e) c_0 (T_f − T_1)', ice: 'm L = (m_1 + m_e) c_0 (T_1 − T_f) − m c_0 T_f', iceCold: 'm L = (m_1 + m_e) c_0 (T_1 − T_f) − m c_0 T_f + m c_g T_g',
    elec: 'V I t = (m c + m_e c_0) ΔT', joule: 'J = 2 n M g h / calorie ricevute',
  };
  const WHAT = { water: 'm_e = ', metal: 'c = ', ice: 'L = ', elec: 'c = ', joule: 'J = ' };
  function hud() {
    const m = isM() ? state.add : state.exp, running = phase === 'run', v = value(result), ok = result && v !== null, left = isM() && sim.iceLeft && phase === 'done';
    ui.setButtons({ go: phase === 'ready' ? (isM() ? GO[state.add] : isE() ? 'Accendi' : 'Avvia') : 'Rifai', lit: running && !paused, canGo: !act, pause: paused ? 'Riprendi' : 'Pausa', canPause: paused || busy() });
    ui.setStatus(paused ? 'in pausa' : phase === 'ready' ? 'pronto' : phase === 'done' ? (left ? 'resta del ghiaccio' : tripped ? 'spento dalla protezione' : 'misura fatta')
      : act ? 'travaso' : isJ() ? (sim.phase === 'rest' ? 'si assesta' : sim.phase === 'rewind' ? 'si riavvolge' : `discesa ${sim.done + 1} di ${state.n}`) : isE() && sim.on ? 'riscalda' : tEq === null ? 'scambio di calore' : 'registro le perdite', running && !paused);
    ui.setClock(deg(reading()));
    ui.setSide(`tempo ${clock(elapsed())}`, isE() ? `energia ${fmt.num(sim.Q / 1000, 2)} kJ` : isJ() ? `lavoro ${fmt.num(sim.W / 1000, 2)} kJ` : `aria ${fmt.num(state.Ta, 0)} °C`);
    const e = sim.energy(), secret = isM() && state.add === 'metal' && METALS[state.metal].secret;
    const note = !ok ? (left ? `resta ${fmt.num(sim.mi * 1000, 0)} g di ghiaccio` : '') : secret ? `M ≈ ${fmt.num((3 * 8314) / v, 0)} g/mol` : `vero ${showVal(m, truth(result), false).replace(' J/(kg·K)', '')}`;
    const form = m === 'ice' && state.Ti < 0 ? FORM.iceCold : FORM[m];
    ui.drawEnergy({ any: phase !== 'ready' && (!isM() || sim.added), formula: state.useMe || m === 'water' ? form : form.replace('(m_1 + m_e)', 'm_1').replace('(m c + m_e c_0)', 'm c'), result: ok ? WHAT[m] + showVal(m, v, false) : left ? (reading() < 0.3 ? 'equilibrio a 0 °C' : 'quasi a 0 °C') : `${WHAT[m]}—`, note, ...e, inLabel: isJ() ? 'energia fornita' : isE() ? 'energia fornita' : 'calore ceduto', outLabel: isJ() ? 'dove è finita' : 'calore assorbito' });
    const err = ok && !secret ? `${v >= truth(result) ? '+' : ''}${fmt.num((v / truth(result) - 1) * 100, 1)} <small>%</small>` : '—';
    const NAME = { water: 'Massa equivalente', metal: 'Calore specifico', ice: 'Calore latente', elec: 'Calore specifico', joule: 'Una caloria' };
    const res = { k: NAME[m], v: ok ? showVal(m, v) : '—', s: ok ? (secret ? 'di quale metallo?' : `vero: ${showVal(m, truth(result), false).replace(' J/(kg·K)', '').replace(' J/cal', '')}`) : left ? 'resta del ghiaccio' : 'a misura finita' };
    if (isM()) {
      const A = result?.A, [a, b] = A ? temps(result) : [T1r, null];
      ui.setMetrics([
        { k: 'Acqua', v: deg(reading()), s: 'letta dalla sonda' },
        { k: 'Iniziale', v: deg(a), s: A && state.corr ? `letta ${fmt.num(A.T1, 2)} °C` : 'prima dell\'aggiunta' },
        { k: 'Finale', v: b === null ? '—' : deg(b), s: A ? (state.corr ? `letta ${fmt.num(A.Tf, 2)} °C` : 'letta dalla sonda') : left ? 'acqua e ghiaccio' : 'a misura finita' },
        res,
        { k: 'Errore', p: 2, v: err, s: secret ? 'valore vero nascosto' : state.add === 'water' || state.useMe ? (state.corr ? 'corretto' : 'non corretto') : 'senza calorimetro' },
      ]);
    } else if (isE()) {
      const P = state.V ** 2 / HEATER.R;
      ui.setMetrics([
        { k: LIQUIDS[state.liq].name, v: deg(reading()), s: `partenza ${fmt.num(T1r, 2)} °C` },
        { k: 'Potenza', v: `${fmt.num(sim.on ? P : 0, 1)} <small>W</small>`, s: sim.on ? `${fmt.num(state.V, 1)} V · ${fmt.num(state.V / HEATER.R, 2)} A` : 'spento' },
        { k: 'Energia', v: `${fmt.num(sim.Q / 1000, 2)} <small>kJ</small>`, s: `V I t, in ${clock(sim.tOn)}` },
        res,
        { k: 'Errore', p: 2, v: err, s: tripped ? 'spento a 70 °C' : state.useMe ? 'calorimetro contato' : 'solo il liquido' },
      ]);
    } else {
      ui.setMetrics([
        { k: 'Acqua', v: deg(reading()), s: `partenza ${fmt.num(T1r, 3)} °C` },
        { k: 'Riscaldamento', v: `${fmt.num(phase === 'ready' || (isM() && !sim.added) ? 0 : reading() - T1r, 3)} <small>°C</small>`, s: `dopo ${sim.done} ${sim.done === 1 ? 'discesa' : 'discese'}` },
        { k: 'Lavoro', v: `${fmt.num(sim.W / 1000, 2)} <small>kJ</small>`, s: '2 n M g h' },
        res,
        { k: 'Errore', p: 2, v: err, s: 'Joule: circa 4,16' },
      ]);
    }
    const T = reading().toFixed(digits()).replace('.', ',').replace('-', '−');
    rig.drawDisplay(isJ() ? rig.meterJ : rig.meter, isJ() ? [['ACQUA', T, '°C'], ['DISCESE', `${sim.done}/${state.n}`, ''], ['TEMPO', clock(elapsed()), '']] : [['SONDA', T, '°C'], ['TEMPO', clock(elapsed()), '']]);
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    if (!paused) { stepSeq(dt); advance(dt); }
    if (pendingView) { setView(pendingView); pendingView = null; }
    if (isJ()) drawMill(); else drawBench(dt);
    stage.outlined = !state.outline ? [] : isJ() ? [rig.paddle, rig.drum, ...rig.wheels.map((q) => q.b)] : isE() ? [rig.stirrer] : [rig.stirrer, rig.sample, rig.grip];
    stage.update(dt);
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.1) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); if (plotDirty) drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  rig.setExp(state.exp); rig.setCutaway(state.cutaway);
  reset(false);
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = { state, ui, stage, rig, THREE, plotView, setView, go, sim: () => sim, phase: () => phase, act: () => act, seq: () => seq, records: () => records.map((r) => ({ m: r.m, v: value(r), key: r.o.metal ?? r.o.liq })), result: () => result };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
