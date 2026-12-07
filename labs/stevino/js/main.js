// main.js — La legge di Stevino
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { G, P0, LIQUIDS, TANK, MANO, FORMS, UT, TOPS, PAR, VASES, AREA, BARO, canFloat, layers, gauge, Manometer, Network, levelOf, UTube, forces, air, column, Barometer, tilted } from './physics.js';
import { Rig, PB, SURF, MN, FV, formX, UB, PA, vaseX, BR } from './rig.js';
import { createUI, fmt } from './ui.js';

const DT = 1e-3;                                          // passo di calcolo (s)
const DEG = Math.PI / 180;
const ALL = [1, 1, 1, 1, 1], NONE = [0, 0, 0, 0, 0];
const FORM_COL = ['#2c67dc', '#e0301e', '#13914b', '#7a3fd0', '#c98a00'];
const VASE_COL = ['#2c67dc', '#3d4654', '#13914b', '#7a3fd0'];

const BASE = {
  exp: 'probe', liquid: 'water', depth: 20, dir: 0, tank: 'wide', oil: 0,
  vkind: 'forms', vol: 1.5, valves: ALL, base: 'water', top: 'oil', h2: 15,
  pliq: 'water', level: 20, sel: 0, alt: 0, tilt: 25, arrows: true, plane: true, plotKind: 'ph',
};
const fresh = (o) => ({ ...o, valves: o.valves.slice() });
const state = { ...fresh(BASE), outline: false, labels: true, quality: 'low' };

const READ = [{ settle: true }, { wait: 0.4 }, { note: true }];
const go = (key, list) => list.flatMap((v) => [{ set: { [key]: v } }, ...READ]);
// esperimenti classici: [id, testo, descrizione, impostazioni, passi, inquadratura]
const PRESETS = [
  ['depth', 'Più giù, più pressione', 'La capsula scende di 5 cm alla volta e a ogni passo si legge il manometro: la pressione cresce in proporzione alla profondità, p = ρ g h', { depth: 5 }, [...READ, ...go('depth', [10, 15, 20, 25, 30, 35, 40, 45])], 'overview'],
  ['dirs', 'Uguale in tutte le direzioni', 'La capsula fa un giro completo attorno al centro della membrana, che resta alla stessa profondità: il manometro non si muove', { depth: 25, plotKind: 'pt' }, [{ settle: true }, { wait: 1 }, { sweep: { dir: 360, dur: 9 } }, { wait: 1 }], 'capsule'],
  ['liquids', 'Conta la densità', 'Alcol, acqua, acqua salata e glicerina: ogni liquido dà una retta, tanto più ripida quanto più è denso', { liquid: 'alcohol', depth: 20 }, ['alcohol', 'water', 'salt', 'glycerol'].flatMap((liquid) => [{ set: { liquid, depth: 20 } }, ...READ, { set: { depth: 45 } }, ...READ]), 'overview'],
  ['narrow', 'Non conta quanta acqua c\'è', 'Alla stessa profondità, nella vasca larga con 17 litri e in quella stretta con meno di 3, il manometro segna lo stesso', { depth: 40 }, [...READ, { wait: 1.5 }, { set: { tank: 'narrow' } }, { wait: 1.5 }, ...READ], 'overview'],
  ['oil', 'L\'olio sopra l\'acqua salata', 'Venti centimetri d\'olio galleggiano sull\'acqua salata: dentro l\'olio la pressione cresce più piano, sotto riprende con la pendenza dell\'acqua salata. La linea punteggiata è senza olio', { liquid: 'salt', oil: 20, depth: 5 }, [...READ, ...go('depth', [10, 15, 20, 25, 30, 35, 40, 45])], 'overview'],
  ['forms', 'I vasi comunicanti', 'Con i rubinetti chiusi si riempie solo l\'imbuto. Aperti i rubinetti l\'acqua passa da un vaso all\'altro finché il livello è uguale in tutti, qualunque sia la forma', { exp: 'vessels', valves: NONE, vol: 1.2 }, [{ settle: true }, { wait: 1.2 }, { set: { valves: [1, 1, 0, 0, 0] } }, { wait: 4 }, { set: { valves: ALL } }, { wait: 1 }, { settle: true }], 'overview'],
  ['uoil', 'Olio e acqua nel tubo a U', 'L\'olio versato a destra spinge giù l\'acqua. Sopra la superficie di separazione le due colonne fanno la stessa pressione, ρ₁h₁ = ρ₂h₂: così si misura la densità dell\'olio', { exp: 'vessels', vkind: 'utube', h2: 0 }, go('h2', [5, 10, 15, 20, 25, 30]), 'overview'],
  ['uhg', 'Acqua e mercurio', 'Trenta centimetri d\'acqua sono in equilibrio con 2,2 cm di mercurio, che è quasi quattordici volte più denso', { exp: 'vessels', vkind: 'utube', base: 'mercury', top: 'water', h2: 0 }, go('h2', [10, 20, 30]), 'close'],
  ['paradox', 'Il paradosso idrostatico', 'Stevino, 1586: quattro vasi con il fondo uguale e l\'acqua alla stessa altezza. I pesi dell\'acqua sono molto diversi, ma la forza sul fondo è la stessa', { exp: 'paradox', level: 0, sel: 0 }, go('level', [10, 20, 30]), 'overview'],
  ['thin', 'Poca acqua, tanta forza', 'Nel vaso a tubicino bastano 57 cm³ d\'acqua, che pesano 0,56 N, per spingere sul fondo con 5,77 N: il resto lo fa la spalla del vaso, che spinge l\'acqua in giù', { exp: 'paradox', level: 5, sel: 3 }, [{ settle: true }, { wait: 1 }, { set: { level: 30 } }, ...READ], 'vase'],
  ['torr', 'L\'esperienza di Torricelli', 'Firenze, 1644: nel tubo dritto, in quello con il bulbo e in quello inclinato il mercurio arriva alla stessa altezza, circa 76 cm. Inclinando oltre i 40° il terzo tubo si riempie e il vuoto in cima sparisce', { exp: 'baro', tilt: 0 }, [{ wait: 1.5 }, { sweep: { tilt: 30, dur: 4 } }, { wait: 1.5 }, { sweep: { tilt: 50, dur: 4 } }, { wait: 2 }, { sweep: { tilt: 20, dur: 3 } }], 'overview'],
  ['puy', 'Sul Puy de Dôme', 'Il 19 settembre 1648 Périer, il cognato di Pascal, porta un barometro da Clermont, a circa 400 m, alla cima, a 1465 m: il mercurio scende di oltre 8 cm, perché sopra c\'è meno aria', { exp: 'baro', alt: 400, tilt: 0 }, [...READ, ...go('alt', [700, 1100, 1465])], 'top'],
];
const VIEWS = { probe: [['overview', 'Panoramica'], ['capsule', 'La capsula'], ['mano', 'Il manometro']], forms: [['overview', 'Panoramica'], ['front', 'Di fronte'], ['taps', 'I rubinetti']], utube: [['overview', 'Panoramica'], ['close', 'Le superfici']], paradox: [['overview', 'Panoramica'], ['front', 'Di fronte'], ['vase', 'Il vaso scelto']], baro: [['overview', 'Panoramica'], ['top', 'La cima della colonna'], ['dish', 'La vaschetta']] };

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-1.2, 3.0, 2.1], keyTarget: [0, 0.3, 0], shadowBox: [-1.1, 1.1, 1.2, -0.9], shadowFar: 7, fog: [6, 45] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  const rig = new Rig();
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));

  // ───────────────────────── stato della prova ─────────────────────────
  const mode = () => (state.exp === 'vessels' ? state.vkind : state.exp);
  const is = (m) => mode() === m;
  const mano = new Manometer(), bar = new Barometer();
  let net = new Network(), ut = new UTube(), S = {}, tNow = 0, acc = 0, paused = false, seq = null, pendingView = null, view = 'overview', records = [], plotDirty = true, drag = null;
  let trP = { t: [], p: [] }, trL = { t: [], l: FORMS.map(() => []) }, nextSample = 0, tankKey = '';
  const oilNow = () => (canFloat(state.liquid) ? S.oil : 0);
  const strata = () => layers(state.liquid, oilNow());
  const pNow = () => gauge(strata(), S.h);
  const dhRead = () => Math.round(mano.dh * 1000) / 1000;        // il manometro si legge al millimetro
  const pRead = () => MANO.rho * G * dhRead();
  const mm = (v) => Math.round(v * 1000) / 1000;

  /** Porta tutto subito nelle condizioni indicate dai comandi; quello che si deve vedere riempire parte vuoto. */
  function reset(show = false) {
    S = { h: state.depth / 100, dir: state.dir, oil: state.oil / 100, level: show ? 0 : state.level / 100, alt: state.alt, tilt: state.tilt };
    mano.settle(pNow());
    net = new Network(); net.open = state.valves.slice();
    if (!show) net.settle(state.vol / 1000);
    ut = new UTube();
    if (!show) { ut.h2 = state.h2 / 100; ut.x = (LIQUIDS[state.top].rho * ut.h2) / (2 * LIQUIDS[state.base].rho); }
    bar.H = column(air(S.alt)); bar.v = 0;
    clearTraces();
    paused = false;
  }
  function clearTraces() { trP = { t: [], p: [] }; trL = { t: [], l: FORMS.map(() => []) }; nextSample = tNow; plotDirty = true; }
  function setup() {
    rig.show(mode()); tankKey = ''; plotDirty = true;
    if (!TOPS[state.base].includes(state.top)) { state.top = TOPS[state.base][0]; ut = new UTube(); }
  }
  const toward = (v, t, step) => v + Math.max(-step, Math.min(step, t - v));

  // ───────────────────────── il tempo che passa ─────────────────────────
  function advance(dt) {
    acc += dt;
    let n = Math.floor(acc / DT);
    acc -= n * DT;
    for (; n > 0; n--) {
      tNow += DT;
      if (is('probe')) {
        S.h = toward(S.h, state.depth / 100, 0.11 * DT); S.dir = toward(S.dir, state.dir, 140 * DT); S.oil = toward(S.oil, state.oil / 100, 0.12 * DT);
        mano.step(DT, pNow());
      } else if (is('forms')) net.step(DT, state.vol / 1000, state.valves);
      else if (is('utube')) ut.step(DT, state.base, state.top, state.h2 / 100);
      else if (is('paradox')) S.level = toward(S.level, state.level / 100, PAR.rate * DT);
      else { S.alt = toward(S.alt, state.alt, 900 * DT); S.tilt = toward(S.tilt, state.tilt, 45 * DT); bar.step(DT, air(S.alt)); }
      if (tNow >= nextSample) sample();
    }
  }
  function sample() {
    nextSample = tNow + 0.04;
    const trim = (o, arrs) => { if (o.t.length > 900) { o.t.splice(0, 150); arrs.forEach((a) => a.splice(0, 150)); } };
    if (is('probe')) { trP.t.push(tNow); trP.p.push(MANO.rho * G * mano.dh); trim(trP, [trP.p]); plotDirty = true; }
    if (is('forms')) { const h = net.levels; trL.t.push(tNow); trL.l.forEach((a, i) => a.push(h[i])); trim(trL, trL.l); plotDirty = true; }
  }
  /** Tutto è arrivato dove deve e si è fermato. */
  function steady() {
    if (is('probe')) return Math.abs(S.h - state.depth / 100) < 1e-5 && Math.abs(S.dir - state.dir) < 0.01 && Math.abs(S.oil - state.oil / 100) < 1e-5 && Math.abs(mano.dh - pNow() / (MANO.rho * G)) + Math.abs(mano.v) / 2.5 < 6e-4;      // ampiezza che resta
    if (is('forms')) { const h = net.levels.filter((_, i) => net.open[i] > 0.5); return !net.pouring && !net.draining && state.valves.every((v, i) => Math.abs(v - net.open[i]) < 0.01) && (h.length < 2 || Math.max(...h) - Math.min(...h) < 4e-4); }
    if (is('utube')) return Math.abs(ut.h2 - state.h2 / 100) < 1e-5 && Math.abs(2 * ut.x - (ut.h2 * LIQUIDS[state.top].rho) / LIQUIDS[state.base].rho) + Math.abs(ut.v) / 2.8 < 4e-4;
    if (is('paradox')) return Math.abs(S.level - state.level / 100) < 1e-6;
    return Math.abs(S.alt - state.alt) < 0.1 && Math.abs(S.tilt - state.tilt) < 0.01 && Math.abs(bar.H - column(air(S.alt))) + Math.abs(bar.v) / 3.6 < 5e-4;
  }
  function note() {
    if (is('probe')) records.push({ m: 'probe', key: state.liquid, oil: oilNow(), tank: state.tank, x: S.h * 100, y: pRead() / 1000 });
    else if (is('utube') && ut.h2 > 0.004) records.push({ m: 'utube', base: state.base, top: state.top, x: mm(ut.h2) * 100, y: mm(ut.h1) * 100 });
    else if (is('paradox') && S.level > 0.004) VASES.forEach((v, i) => { const f = forces(v, LIQUIDS[state.pliq].rho, S.level); records.push({ m: 'paradox', key: state.pliq, vase: i, x: S.level * 100, F: f.F, W: f.W }); });
    else if (is('baro')) records.push({ m: 'baro', x: S.alt, y: mm(bar.H) * 1000 });
    if (records.length > 200) records.splice(0, records.length - 200);
    plotDirty = true;
  }

  // ───────────────────────── esperimenti classici ─────────────────────────
  function apply(set) {
    const was = mode();
    Object.assign(state, set);
    if (set.valves) state.valves = set.valves.slice();
    if (mode() !== was) { setup(); reset(); }
    ui.refresh(); ui.sync(); plotDirty = true;
  }
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!seq.started) {
      seq.started = true; seq.t = 0;
      if (st.set) apply(st.set);
      if (st.note) note();
      if (st.sweep) { seq.from = {}; for (const k of Object.keys(st.sweep)) if (k !== 'dur') seq.from[k] = state[k]; }
    }
    seq.t += dt;
    let done = true;
    if (st.sweep) {
      const k = Math.min(1, seq.t / st.sweep.dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      for (const key of Object.keys(seq.from)) { state[key] = seq.from[key] + (st.sweep[key] - seq.from[key]) * e; ui.refresh(key); }
      done = k >= 1;
    } else if (st.wait) done = seq.t >= st.wait;
    else if (st.settle) done = (seq.t > 0.1 && steady()) || seq.t > 40;
    if (done) { seq.i++; seq.started = false; if (seq.i >= seq.list.length) seq = null; }
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const dirName = () => { const d = ((state.dir % 360) + 360) % 360; return d < 23 || d > 337 ? 'in su' : d < 68 ? '' : d < 113 ? 'a destra' : d < 158 ? '' : d < 203 ? 'in giù' : d < 248 ? '' : d < 293 ? 'a sinistra' : ''; };
  const place = () => [[0, 'al mare'], [400, 'Clermont'], [1465, 'Puy de Dôme'], [4808, 'Monte Bianco'], [8849, 'Everest']].find(([z]) => Math.abs(z - state.alt) <= 12)?.[1];
  const ui = createUI(state, {
    presets: PRESETS, views: () => VIEWS[mode()], mode, liquids: LIQUIDS, forms: FORMS, vases: VASES,
    canFloat: () => canFloat(state.liquid), tops: () => TOPS[state.base],
    text: {
      dir: () => `${fmt.num(state.dir, 0)}°${dirName() ? ` <small>· ${dirName()}</small>` : ''}`,
      oil: () => (canFloat(state.liquid) ? `${fmt.num(state.oil, 0)} cm` : '<small>qui non galleggia</small>'),
      alt: () => `${fmt.num(state.alt, 0)} m${place() ? ` <small>· ${place()}</small>` : ''}`,
    },
  }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        Object.assign(state, fresh({ ...BASE, ...p[3] }), { arrows: state.arrows, plane: state.plane });
        records = [];
        setup(); reset(p[0] === 'forms' || p[0] === 'paradox'); ui.refresh(); ui.sync();
        seq = { list: p[4], i: 0, started: false };
        pendingView = p[5];
        break;
      }
      case 'exp': case 'vkind': seq = null; setup(); reset(); ui.refresh(); ui.sync(); setView('overview'); break;
      case 'valve': toggleValve(arg); break;
      case 'valves': seq = null; state.valves = arg ? ALL.slice() : NONE.slice(); ui.sync(); break;
      case 'view': setView(arg); break;
      case 'pause': paused = !paused; break;
      case 'note': note(); break;
      case 'clear': records = []; plotDirty = true; break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      case 'arrows': case 'plane': case 'outline': case 'labels': break;
      case 'base': case 'top': seq = null; setup(); ut = new UTube(); ui.refresh(); ui.sync(); break;
      case 'sel': plotDirty = true; break;
      default: seq = null; ui.refresh(); plotDirty = true;
    }
  });
  function toggleValve(i) { seq = null; state.valves[i] = state.valves[i] ? 0 : 1; ui.sync(); }

  // ───────────────────────── etichette ─────────────────────────
  const tag = (text, cls, pos, m, extra) => tags.add(text, cls, pos, () => is(m) && (!extra || extra()));
  tag('Capsula con la membrana', '', (o) => o.set(PB.x, SURF - S.h + 0.016, 0.01), 'probe', () => view !== 'capsule');
  tag('Manometro a U', '', (o) => o.set(MN.x + 0.03, 0.885, 0), 'probe');
  tag('Tubicino con l\'aria', '', (o) => o.copy(rig.hoseMid), 'probe');
  tag('Olio', 'floor alt', (o) => o.set(PB.x - TANK[state.tank], SURF - oilNow() / 2, 0), 'probe', () => oilNow() > 0.02);
  FORMS.forEach((f, i) => tag(f.name, '', (o) => o.set(formX(i), FV.y + f.H + 0.004, 0), 'forms', () => i > 0 || !net.pouring));
  tag('Rubinetti: clic per aprirli o chiuderli', 'floor', (o) => o.set(formX(2), 0.095, 0.03), 'forms');
  tag('Piano orizzontale', 'floor alt', (o) => o.set(0.39, FV.y + net.levels[0], 0.06), 'forms', () => state.plane && net.levels[0] > 0.01);
  tag('Superficie di separazione', '', (o) => o.set(UT.R + 0.05, UB.y + UT.hb - ut.x, 0.01), 'utube', () => ut.h2 > 0.004);
  VASES.forEach((v, i) => tag(v.name, '', (o) => o.set(vaseX(i), PA.y + PAR.H + 0.004, 0), 'paradox'));
  tag('Vuoto', '', (o) => o.set(BR.xa, BR.y + Math.min(0.985, bar.H + 0.1), 0), 'baro');
  tag('Mercurio', 'floor', (o) => o.set(BR.dish * 0.9, BR.y, 0.05), 'baro');
  tag('Barometro digitale', 'floor alt', (o) => o.set(-0.36, 0.11, 0.2), 'baro');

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
    const front = V(0.0001, 0.06, 1).normalize(), m = mode();
    if (m === 'probe') {
      if (id === 'capsule') { const y = SURF - state.depth / 100; return fitPose(V(0.12, 0.1, 1).normalize(), box(PB.x - 0.1, y - 0.07, 0, PB.x + 0.21, y + 0.09, 0)); }
      if (id === 'mano') return fitPose(V(-0.1, 0.05, 1).normalize(), box(MN.x - 0.09, 0.1, 0, MN.x + 0.09, 0.86, 0));
      return fitPose(V(0.22, 0.2, 1).normalize(), box(PB.x - 0.23, 0, -0.1, MN.x + 0.11, 1.08, 0.1));
    }
    if (m === 'forms') {
      if (id === 'taps') return fitPose(V(0.15, 0.22, 1).normalize(), box(formX(0) - 0.05, 0.04, 0, formX(4) + 0.05, 0.2, 0.03));
      if (id === 'front') return fitPose(front, box(-0.43, 0, 0, 0.43, FV.tap, 0));
      return fitPose(V(0.28, 0.24, 1).normalize(), box(-0.43, 0, -0.14, 0.43, FV.tap + 0.05, 0.12));
    }
    if (m === 'utube') {
      if (id === 'close') { const y = UB.y + UT.hb; return fitPose(V(0.06, 0.08, 1).normalize(), box(-0.12, y - 0.05, 0, 0.12, y + 0.07, 0)); }
      return fitPose(V(0.25, 0.16, 1).normalize(), box(-0.2, 0, -0.1, 0.2, UB.tap + 0.05, 0.08));
    }
    if (m === 'paradox') {
      if (id === 'vase') { const x = vaseX(state.sel); return fitPose(V(0.1, 0.1, 1).normalize(), box(x - 0.11, 0.03, 0, x + 0.11, PA.y + 0.33, 0)); }
      if (id === 'front') return fitPose(front, box(-0.48, 0, 0, 0.48, PA.tap + 0.04, 0));
      return fitPose(V(0.26, 0.22, 1).normalize(), box(-0.48, 0, -0.13, 0.48, PA.tap + 0.05, 0.13));
    }
    if (id === 'top') { const y = BR.y + column(air(state.alt)); return fitPose(V(0.08, 0.05, 1).normalize(), box(BR.rule - 0.03, y - 0.11, 0, BR.xc + 0.05, y + 0.09, 0)); }
    if (id === 'dish') return fitPose(V(0.1, 0.45, 1).normalize(), box(-0.15, 0.02, -0.13, 0.15, 0.2, 0.13));
    return fitPose(V(0.2, 0.14, 1).normalize(), box(-0.45, 0, -0.1, 0.06 + Math.max(0.28, Math.sin(state.tilt * DEG)), 1.18, 0.22));
  }
  function setView(id, instant = false) {
    view = id;
    const v = viewPose(id);
    if (instant) { camera.position.set(...v.pos); stage.controls.target.set(...v.target); stage.controls.update(); } else stage.flyTo(v.pos, v.target);
  }
  function onResize() {
    const w = window.innerWidth, hh = window.innerHeight, r = freeRect();
    stage.resize(w, hh, Math.round((r.x0 + r.x1) / 2 - w / 2), Math.round(hh / 2 - (r.y0 + r.y1) / 2));
  }
  window.addEventListener('resize', onResize);

  // ───────────────────────── mouse e tastiera ─────────────────────────
  const raycaster = new THREE.Raycaster(), ptr = new THREE.Vector2(), plane = new THREE.Plane(V(0, 0, 1), 0), hit = V(0, 0, 0), pv = V(0, 0, 0);
  const near = (e, p, r) => { pv.copy(p).project(camera); return pv.z < 1 && Math.hypot((pv.x * 0.5 + 0.5) * innerWidth - e.clientX, (-pv.y * 0.5 + 0.5) * innerHeight - e.clientY) < r; };
  const onPlane = (e) => { ptr.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); raycaster.setFromCamera(ptr, camera); return raycaster.ray.intersectPlane(plane, hit); };
  function pick(e) {
    const r = e.pointerType === 'touch' ? 34 : 22;
    if (is('probe') && near(e, V(PB.x, SURF - S.h, 0), r + 6)) return { kind: 'probe' };
    if (is('forms')) for (let i = 0; i < FORMS.length; i++) if (near(e, rig.forms[i].lever.getWorldPosition(hit), r)) return { kind: 'valve', i };
    if (is('baro')) for (const k of [0.6, 0.8, 0.97]) if (near(e, V(BR.xc + k * Math.sin(S.tilt * DEG), BR.y + k * Math.cos(S.tilt * DEG), 0), r)) return { kind: 'tilt' };
    if (is('paradox') && onPlane(e)) for (let i = 0; i < VASES.length; i++) { const y = hit.y - PA.y; if (y > -0.12 && y < PAR.H && Math.abs(hit.x - vaseX(i)) < Math.max(0.035, y > 0 ? VASES[i].r(y) : 0.07)) return { kind: 'vase', i }; }
    return null;
  }
  canvas.addEventListener('pointerdown', (e) => {
    stage.cancelTween();
    if (e.button !== 0) return;
    const p = pick(e);
    if (!p) return;
    if (p.kind === 'valve') { toggleValve(p.i); e.stopImmediatePropagation(); return; }
    if (p.kind === 'vase') { state.sel = p.i; ui.refresh('sel'); plotDirty = true; return; }       // la scena si può comunque ruotare
    seq = null; drag = p;
    canvas.setPointerCapture(e.pointerId);
    e.stopImmediatePropagation();
  }, { capture: true });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) {
      if (e.buttons === 0) { const p = pick(e); canvas.classList.toggle('grab', !!p && (p.kind === 'probe' || p.kind === 'tilt')); canvas.classList.toggle('picking', !!p && (p.kind === 'valve' || p.kind === 'vase')); }
      return;
    }
    e.stopImmediatePropagation();
    if (!onPlane(e)) return;
    if (drag.kind === 'probe') { state.depth = Math.min(45, Math.max(2, Math.round((SURF - hit.y) * 200) / 2)); ui.refresh('depth'); } else { state.tilt = Math.min(60, Math.max(0, Math.round(Math.atan2(hit.x - BR.xc, Math.max(0.01, hit.y - BR.y)) / DEG))); ui.refresh('tilt'); }
    plotDirty = true;
  }, { capture: true });
  const endDrag = (e) => { if (!drag) return; drag = null; if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); e.stopImmediatePropagation(); };
  canvas.addEventListener('pointerup', endDrag, { capture: true });
  canvas.addEventListener('pointercancel', endDrag, { capture: true });
  const KEYS = { probe: ['depth', 2, 45, 1, 0.5], forms: ['vol', 0.2, 2.6, 0.1, 0.05], utube: ['h2', 0, 30, 1, 0.5], paradox: ['level', 0, 30, 1, 0.5], baro: ['alt', 0, 9000, 100, 5] };
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase(), vs = VIEWS[mode()];
    if (k === 'p') paused = !paused;
    else if (k === 'a') note();
    else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault(); seq = null;
      const [key, lo, hi, big, small] = KEYS[mode()], d = (k === 'arrowright' ? 1 : -1) * (e.shiftKey ? small : big);
      state[key] = Math.min(hi, Math.max(lo, Math.round((state[key] + d) * 100) / 100)); ui.refresh(key); plotDirty = true;
    } else if (k >= '1' && k <= String(vs.length)) setView(vs[Number(k) - 1][0]);
  });

  // ───────────────────────── frecce ─────────────────────────
  function arrows() {
    const out = [];
    if (!state.arrows) return out;
    if (is('probe')) {
      const ls = strata(), R = TANK[state.tank] + 0.005, k = 1e-5;
      for (let h = 0.05; h < TANK.level; h += 0.05) for (const s of [-1, 1]) out.push([V(PB.x + s * R, SURF - h, 0), V(s * gauge(ls, h) * k, 0, 0)]);
      // attorno alla capsula la stessa pressione da tutte le parti; nella vasca stretta c'è posto solo per quella sulla membrana
      const c = V(PB.x, SURF - S.h, 0.002), l = pNow() * k, a0 = S.dir * DEG;
      for (let i = 0; i < (state.tank === 'wide' ? 8 : 1); i++) { const a = a0 + (i * Math.PI) / 4, n = V(Math.sin(a), Math.cos(a), 0), gap = i ? 0.032 : 0.003; out.push([c.clone().addScaledVector(n, gap + l), n.clone().multiplyScalar(-l)]); }
    } else if (is('paradox') && S.level > 0.004) {
      const k = 1.4e-5, rho = LIQUIDS[state.pliq].rho, h = S.level;
      VASES.forEach((v, i) => {
        for (let y = 0.016; y < h - 0.004; y += 0.027) {
          const r = v.r(y), dr = (v.r(y + 5e-4) - v.r(y - 5e-4)) / 1e-3, n = Math.hypot(1, dr), p = rho * G * (h - y) * k;
          for (const s of [-1, 1]) out.push([V(vaseX(i) + s * (r + 0.0025), PA.y + y, 0), V((s * p) / n, (-dr * p) / n, 0)]);
        }
        for (const s of [-1, 1]) out.push([V(vaseX(i) + s * 0.015, PA.y - 0.006, 0.012), V(0, -rho * G * h * k, 0)]);
      });
    } else if (is('baro')) {
      const l = air(S.alt) * 6e-7;
      for (const [x, z] of [[-0.06, 0.08], [0.02, 0.095], [0.1, 0.03], [-0.105, 0.03]]) out.push([V(x, BR.y + 0.002 + l, z), V(0, -l, 0)]);
    }
    return out;
  }

  // ───────────────────────── grafici ─────────────────────────
  function drawPlot() {
    plotDirty = false;
    const ring = (x, y) => ({ x, y, color: 'rgba(0,0,0,0)', r: 9, ring: '#15181c' }), name = (k) => LIQUIDS[k].name.toLowerCase();
    if (is('probe') && state.plotKind === 'pt') {
      const t1 = Math.max(16, tNow - (trP.t[0] ?? tNow)), t0 = trP.t[0] ?? 0, xs = trP.t.map((t) => t - t0), Y1 = Math.max(1, ...trP.p.map((p) => p / 1000), pNow() / 1000) * 1.35;
      ui.drawPlot({ series: [{ x: xs, y: trP.p.map((p) => p / 1000), color: LIQUIDS[state.liquid].ink, width: 3 }], X0: t1 - 16, X1: t1, Y0: 0, Y1, xLabel: 'tempo (s)', yLabel: 'p (kPa)' });
    } else if (is('probe')) {
      const recs = records.filter((r) => r.m === 'probe'), seen = new Map();
      for (const r of [...recs, { key: state.liquid, oil: oilNow() }]) seen.set(`${r.key}|${r.oil.toFixed(3)}`, r);
      const hs = Array.from({ length: 49 }, (_, i) => i * 0.01);
      const series = [...seen.values()].map((r) => ({ x: hs.map((h) => h * 100), y: hs.map((h) => gauge(layers(r.key, r.oil), h) / 1000), color: LIQUIDS[r.key].ink, width: 2, dash: [7, 6] }));
      if (oilNow() > 0) series.unshift({ x: hs.map((h) => h * 100), y: hs.map((h) => gauge(layers(state.liquid, 0), h) / 1000), color: '#9aa1ab', width: 2, dash: [2, 5] });
      ui.drawPlot({
        series, points: recs.map((r) => ({ x: r.x, y: r.y, color: LIQUIDS[r.key].ink, r: 7, ring: r.tank === 'narrow' ? '#15181c' : undefined })).concat([ring(S.h * 100, pRead() / 1000)]),
        X0: 0, X1: 50, Y0: 0, Y1: Math.max(5.6, ...series.map((s) => s.y.at(-1))) * 1.12, xLabel: 'profondità (cm)', yLabel: 'p (kPa)',
        legend: [...new Set([...seen.values()].map((r) => r.key))].map((k) => [name(k), LIQUIDS[k].ink]),
      });
    } else if (is('forms')) {
      const t0 = trL.t[0] ?? 0, t1 = Math.max(20, (trL.t.at(-1) ?? 0) - t0);
      ui.drawPlot({ series: trL.l.map((l, i) => ({ x: trL.t.map((t) => t - t0), y: l.map((v) => v * 100), color: FORM_COL[i], width: 2.8 })), X0: t1 - 20, X1: t1, Y0: 0, Y1: 40, xLabel: 'tempo (s)', yLabel: 'cm', legend: FORMS.map((f, i) => [f.name.toLowerCase(), FORM_COL[i]]) });
    } else if (is('utube')) {
      const recs = records.filter((r) => r.m === 'utube' && r.base === state.base), ks = [...new Set([...recs.map((r) => r.top), state.top])], r1 = LIQUIDS[state.base].rho;
      ui.drawPlot({
        series: ks.map((k) => ({ x: [0, 31], y: [0, (31 * LIQUIDS[k].rho) / r1], color: LIQUIDS[k].ink, width: 2, dash: [7, 6] })),
        points: recs.map((r) => ({ x: r.x, y: r.y, color: LIQUIDS[r.top].ink, r: 7 })).concat([ring(ut.h2 * 100, mm(ut.h1) * 100)]),
        X0: 0, X1: 32, Y0: 0, Y1: state.base === 'water' ? 36 : 3.6, xLabel: 'h₂ (cm)', yLabel: `h₁: ${name(state.base)} (cm)`, legend: ks.map((k) => [name(k), LIQUIDS[k].ink]),
      });
    } else if (is('paradox')) {
      const rho = LIQUIDS[state.pliq].rho, recs = records.filter((r) => r.m === 'paradox' && r.key === state.pliq), hs = Array.from({ length: 31 }, (_, i) => i);
      const Y1 = (rho * G * VASES[0].volume(0.3)) * 0.55;
      ui.drawPlot({
        series: VASES.map((v, i) => ({ x: hs, y: hs.map((h) => rho * G * v.volume(h / 100)), color: VASE_COL[i], width: i === state.sel ? 3 : 1.8, dash: [7, 6] })).concat([{ x: [0, 30], y: [0, rho * G * 0.3 * AREA], color: '#e0301e', width: 4 }]),
        points: recs.map((r) => ({ x: r.x, y: r.W, color: VASE_COL[r.vase], r: 6 })).concat(recs.filter((r) => r.vase === 0).map((r) => ({ x: r.x, y: r.F, color: '#e0301e', r: 8, ring: '#ffffff' })), [ring(S.level * 100, rho * G * S.level * AREA)]),
        X0: 0, X1: 32, Y0: 0, Y1, xLabel: 'altezza (cm)', yLabel: 'N', legend: [['F sul fondo', '#e0301e'], ['pesi (tratteggiati)', '#5d6570']],
      });
    } else {
      const zs = Array.from({ length: 46 }, (_, i) => i * 200), recs = records.filter((r) => r.m === 'baro');
      ui.drawPlot({ series: [{ x: zs.map((z) => z / 1000), y: zs.map((z) => column(air(z)) * 1000), color: '#8d949e', width: 2, dash: [7, 6] }], points: recs.map((r) => ({ x: r.x / 1000, y: r.y, color: '#e0301e', r: 7 })).concat([ring(S.alt / 1000, bar.H * 1000)]), X0: 0, X1: 9.2, Y0: 0, Y1: 900, xLabel: 'quota (km)', yLabel: 'H (mm)', legend: [['annotati', '#e0301e'], ['atmosfera standard', '#5d6570']] });
    }
  }

  // ───────────────────────── misure ─────────────────────────
  function hud() {
    ui.setPause(paused ? 'Riprendi' : 'Pausa');
    const still = steady(), busy = !paused && !still, st = (moving, rest) => ui.setStatus(paused ? 'in pausa' : still ? rest : moving, busy);
    if (is('probe')) {
      const p = pNow(), pr = pRead(), L = LIQUIDS[state.liquid], oil = oilNow();
      st(Math.abs(S.h - state.depth / 100) > 1e-4 ? 'la capsula si muove' : 'si assesta', 'in equilibrio');
      ui.setClock(`${fmt.num(pr / 1000, 2)} <small>kPa</small>`);
      ui.setSide(`Δh = ${fmt.num(dhRead() * 100, 1)} cm`, `a ${fmt.num(S.h * 100, 1)} cm di profondità`);
      ui.drawProbe({ layers: strata(), D: TANK.level, R: TANK[state.tank], h: S.h, dir: S.dir, p: pr, gauge: (h) => gauge(strata(), h), dh: mano.dh });
      ui.setMetrics([
        { k: 'Pressione letta', v: `${fmt.num(pr / 1000, 2)} <small>kPa</small>`, s: 'oltre a quella dell\'aria' },
        { k: 'Pressione calcolata', v: `${fmt.num(p / 1000, 2)} <small>kPa</small>`, s: oil > 0 ? 'Σ ρ g Δh, per strati' : 'ρ g h' },
        { k: 'Pressione totale', v: `${fmt.num((P0 + pr) / 1000, 1)} <small>kPa</small>`, s: 'con quella dell\'aria' },
        { k: 'Liquido', v: L.name, s: `ρ = ${fmt.num(L.rho, 0)} kg/m³` },
        { k: 'Nella vasca', p: 2, v: `${fmt.num(Math.PI * TANK[state.tank] ** 2 * TANK.level * 1000, 1)} <small>L</small>`, s: 'non conta' },
      ]);
    } else if (is('forms')) {
      const h = net.levels, on = h.filter((_, i) => net.open[i] > 0.5), dif = on.length > 1 ? Math.max(...on) - Math.min(...on) : NaN;
      ui.setStatus(paused ? 'in pausa' : net.blocked === 'full' ? 'imbuto pieno' : net.blocked ? 'apri un rubinetto' : net.pouring ? 'l\'acqua scende' : net.draining ? 'si svuota' : still ? 'in equilibrio' : 'l\'acqua passa', busy && !net.blocked);
      ui.setClock(isFinite(dif) ? `${fmt.num(dif * 1000, 0)} <small>mm di dislivello</small>` : '— <small>rubinetti chiusi</small>');
      ui.setSide(`aperti ${on.length} su 5`, `${fmt.num(net.total * 1000, 2)} L in tutto`);
      ui.drawForms({ levels: h, open: net.open });
      ui.setMetrics([
        { k: 'Dislivello', v: isFinite(dif) ? `${fmt.num(dif * 1000, 0)} <small>mm</small>` : '—', s: 'fra i vasi aperti' },
        { k: 'Livello comune', v: `${fmt.num(levelOf(net.total) * 100, 1)} <small>cm</small>`, s: 'con tutti aperti' },
        { k: 'Nell\'imbuto', v: `${fmt.num(net.v[0] * 1e6, 0)} <small>cm³</small>`, s: `fino a ${fmt.num(h[0] * 100, 1)} cm` },
        { k: 'Nel tubicino', v: `${fmt.num(net.v[3] * 1e6, 0)} <small>cm³</small>`, s: `fino a ${fmt.num(h[3] * 100, 1)} cm` },
        { k: 'Pressione in fondo', p: 2, v: `${fmt.num((LIQUIDS.water.rho * G * h[0]) / 1000, 2)} <small>kPa</small>`, s: 'all\'imbuto: ρ g h' },
      ]);
    } else if (is('utube')) {
      const h1 = mm(ut.h1), h2 = mm(ut.h2), r1 = LIQUIDS[state.base].rho, r2 = still && h2 > 0.004 ? (r1 * h1) / h2 : NaN, T = LIQUIDS[state.top];
      st(ut.pouring ? 'si versa' : 'oscilla', 'in equilibrio');
      ui.setClock(isFinite(r2) ? `${fmt.num(r2, 0)} <small>kg/m³</small>` : '—');
      ui.setSide(`h₁ = ${fmt.num(h1 * 100, 1)} cm`, `h₂ = ${fmt.num(h2 * 100, 1)} cm`);
      ui.drawUTube({ base: state.base, top: state.top, x: ut.x, h1, h2, hb: UT.hb, rho: r2 });
      ui.setMetrics([
        { k: 'Densità ricavata', v: isFinite(r2) ? `${fmt.num(r2, 0)} <small>kg/m³</small>` : '—', s: 'ρ₂ = ρ₁ h₁ / h₂' },
        { k: T.name, v: `${fmt.num(T.rho, 0)} <small>kg/m³</small>`, s: 'valore vero, a 20 °C' },
        { k: 'A sinistra', v: `${fmt.num(h1 * 100, 1)} <small>cm</small>`, s: `h₁, ${LIQUIDS[state.base].name.toLowerCase()}` },
        { k: 'A destra', v: `${fmt.num(h2 * 100, 1)} <small>cm</small>`, s: `h₂, ${T.name.toLowerCase()}` },
        { k: 'Alla separazione', p: 2, v: `${fmt.num((T.rho * G * ut.h2) / 1000, 2)} <small>kPa</small>`, s: 'ρ₂ g h₂' },
      ]);
    } else if (is('paradox')) {
      const list = VASES.map((v) => forces(v, LIQUIDS[state.pliq].rho, S.level)), f = list[state.sel];
      st(S.level < state.level / 100 ? 'si riempiono' : 'si svuotano', 'in equilibrio');
      ui.setClock(`${fmt.num(f.F, 2)} <small>N sul fondo</small>`);
      ui.setSide(VASES[state.sel].name.toLowerCase(), `peso ${fmt.num(f.W, 2)} N`);
      ui.drawParadox({ sel: state.sel, h: S.level, key: state.pliq, list });
      ui.setMetrics([
        { k: 'Forza sul fondo', v: `${fmt.num(f.F, 2)} <small>N</small>`, s: 'ρ g h S: uguale per tutti' },
        { k: 'Peso del liquido', v: `${fmt.num(f.W, 2)} <small>N</small>`, s: `${fmt.num(f.vol * 1e6, 0)} cm³` },
        { k: 'Spinta delle pareti', v: `${fmt.num(Math.abs(f.wall), 2)} <small>N</small>`, s: Math.abs(f.wall) < 0.005 ? 'nulla in verticale' : f.wall < 0 ? 'sul liquido, in su' : 'sul liquido, in giù' },
        { k: 'Sul fondo', v: `${fmt.num((LIQUIDS[state.pliq].rho * G * S.level) / 1000, 2)} <small>kPa</small>`, s: `altezza ${fmt.num(S.level * 100, 1)} cm` },
        { k: 'Superficie S', p: 2, v: `${fmt.num(AREA * 1e4, 1)} <small>cm²</small>`, s: 'la stessa per tutti' },
      ]);
      VASES.forEach((v, i) => rig.drawDisplay(rig.vases[i].D, [['FONDO', fmt.num(list[i].F, 2), 'N'], ['LIQUIDO', fmt.num(list[i].W, 2), 'N']]));
    } else {
      const p = air(S.alt), t = tilted(bar.H, S.tilt), H = mm(bar.H);
      st('si assesta', 'in equilibrio');
      ui.setClock(`${fmt.num(H * 1000, 0)} <small>mm</small>`);
      ui.setSide(`${fmt.num(p / 100, 0)} hPa`, `a ${fmt.num(S.alt, 0)} m di quota`);
      ui.drawBaro({ H: bar.H, p, deg: S.tilt, len: t.len, full: t.full, water: column(p, LIQUIDS.water.rho) });
      ui.setMetrics([
        { k: 'Colonna', v: `${fmt.num(H * 1000, 0)} <small>mm</small>`, s: 'in verticale' },
        { k: 'Pressione ricavata', v: `${fmt.num((LIQUIDS.mercury.rho * G * H) / 100, 0)} <small>hPa</small>`, s: 'ρ g H' },
        { k: 'Tubo inclinato', v: `${fmt.num(t.len * 100, 1)} <small>cm</small>`, s: t.full ? 'pieno, senza vuoto' : 'H / cos θ' },
        { k: 'Con l\'acqua', v: `${fmt.num(column(p, LIQUIDS.water.rho), 2)} <small>m</small>`, s: 'al posto del mercurio' },
        { k: 'Rispetto al mare', p: 2, v: `${fmt.num((p / P0) * 100, 0)} <small>%</small>`, s: 'della pressione' },
      ]);
      rig.drawDisplay(rig.air, [['PRESSIONE', fmt.num(p / 100, 0), 'hPa'], ['QUOTA', fmt.num(S.alt, 0), 'm']]);
    }
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    if (!paused) { stepSeq(dt); advance(dt); if (!is('probe') && !is('forms') && !steady()) plotDirty = true; }
    if (pendingView) { setView(pendingView); pendingView = null; }
    if (is('probe')) {
      const key = `${state.tank}|${state.liquid}|${oilNow().toFixed(4)}`;
      if (key !== tankKey) { tankKey = key; rig.setTank(state.tank, state.liquid, oilNow()); plotDirty = true; }
      rig.setProbe(S.h, S.dir, pNow(), mano.z);
    } else if (is('forms')) rig.setForms(net.levels, net.open, 'water', net.pouring && !paused, state.plane);
    else if (is('utube')) rig.setUTube(ut.x, ut.h2, state.base, state.top, ut.pouring && !paused);
    else if (is('paradox')) rig.setVases(S.level, state.pliq, !paused && state.level / 100 - S.level > 1e-5, state.sel);
    else rig.setBaro(bar.H, S.tilt, tilted(bar.H, S.tilt));
    rig.setArrows(arrows());
    stage.outlined = !state.outline ? [] : is('probe') ? [rig.capsule] : is('forms') ? rig.forms.map((f) => f.lever) : is('baro') ? [rig.hgA, rig.hgC] : is('utube') ? [rig.uMarks[0]] : [];
    stage.update(dt);
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.1) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); if (plotDirty) drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  setup(); reset();
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = { state, ui, stage, rig, THREE, plotView, setView, steady, mode, S: () => S, mano, net: () => net, ut: () => ut, bar, records: () => records, seq: () => seq };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
