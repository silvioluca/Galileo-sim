// main.js — La legge di Faraday-Neumann-Lenz
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { G, COILS, GALVO, GEN, DROP, NEO, D_MIN, D_MAX, Linkage, Needle, Braking, Faller, genArea } from './physics.js';
import { Rig, YA, XC0, XM0, YG, YT } from './rig.js';
import { createUI, fmt } from './ui.js';

const state = {
  exp: 'magnete', d: -0.25, v: 0.3, osc: false, mover: 'magnet', flip: false, N: 600,
  f: 0.5, theta: 0, N2: 100, ring: 'slip', obj: 'magnet', cut: false,
  induced: true, vectors: true, range: 1, outline: false, labels: true, ambient: 1, quality: 'low', plotKind: 'trace',
};
const BASE = { d: -0.25, v: 0.3, osc: false, mover: 'magnet', flip: false, N: 600, f: 0.5, theta: 0, N2: 100, ring: 'slip', obj: 'magnet', cut: false, induced: true, vectors: true, range: 1 };
const OUT = -0.25;
const push = (v) => [{ move: { to: 0, v } }, { wait: 0.8 }, { note: true }, { move: { to: OUT, v: 0.4 } }, { wait: 0.6 }];
// esperimenti classici: [id, testo, descrizione, impostazioni, passi, inquadratura]
const PRESETS = [
  ['push', 'Avvicinare e allontanare', 'Faraday, 1831: spingendo il magnete nella bobina l\'ago scatta da una parte; fermo dentro la bobina, l\'ago torna a zero; tirandolo fuori scatta dall\'altra. Conta il cambiamento del flusso, non il flusso', { exp: 'magnete' }, [{ wait: 1 }, { move: { to: 0, v: 0.3 } }, { wait: 2.5 }, { move: { to: OUT, v: 0.3 } }, { wait: 2 }], 'overview'],
  ['speed', 'Più veloce, più tensione', 'Lo stesso tragitto a velocità crescenti: il picco della f.e.m. cresce in proporzione alla velocità, perché il flusso cambia più in fretta', { exp: 'magnete', plotKind: 'peak' }, [0.2, 0.4, 0.6, 0.8, 1].flatMap(push), 'overview'],
  ['turns', 'Più spire', 'Alla stessa velocità, bobine di 300, 600 e 1200 spire: ogni spira dà la sua f.e.m., e le f.e.m. si sommano', { exp: 'magnete', plotKind: 'peak', range: 3, v: 0.5 }, [300, 600, 1200].flatMap((N) => [{ set: { N } }, { wait: 0.4 }, ...push(0.5)]), 'overview'],
  ['flip', 'Il polo sud', 'Girato il magnete, entra per primo il polo sud: il flusso ha il verso opposto, e l\'ago scatta dall\'altra parte', { exp: 'magnete' }, [{ move: { to: 0, v: 0.35 } }, { wait: 1.5 }, { move: { to: OUT, v: 0.35 } }, { wait: 1 }, { set: { flip: true } }, { wait: 1 }, { move: { to: 0, v: 0.35 } }, { wait: 1.5 }, { move: { to: OUT, v: 0.35 } }, { wait: 1 }], 'overview'],
  ['coil', 'Si muove la bobina', 'Il magnete fermo e la bobina che gli va incontro: l\'ago si sposta come prima. Conta solo il moto dell\'uno rispetto all\'altra', { exp: 'magnete', mover: 'coil' }, [{ wait: 1 }, { move: { to: 0, v: 0.3 } }, { wait: 1.5 }, { move: { to: OUT, v: 0.3 } }, { wait: 1.5 }], 'overview'],
  ['through', 'Attraverso la bobina', 'Il magnete attraversa tutta la bobina: la f.e.m. cambia segno quando il magnete è a metà. Le due aree sotto la curva sono uguali e opposte: alla fine il flusso è di nuovo zero', { exp: 'magnete', plotKind: 'trace' }, [{ wait: 0.8 }, { move: { to: D_MAX, v: 0.3 } }, { wait: 2.5 }], 'overview'],
  ['lenz', 'La legge di Lenz', 'Lentamente, con le correnti indotte: quando il magnete si avvicina la faccia della bobina diventa un polo uguale e lo respinge; quando si allontana diventa un polo opposto e lo trattiene. La corrente si oppone sempre alla variazione che l\'ha prodotta', { exp: 'magnete', induced: true, range: 0.3 }, [{ move: { to: -0.02, v: 0.12 } }, { wait: 1.5 }, { move: { to: OUT, v: 0.12 } }, { wait: 1 }], 'close'],
  ['gen', 'L\'alternatore', 'La bobina gira fra i poli: il flusso varia come cos θ e la f.e.m. come sin θ, una tensione alternata. È massima quando il flusso è zero, cioè quando i lati della bobina tagliano le linee di campo', { exp: 'alternatore', f: 0.4, plotKind: 'trace' }, [{ wait: 7 }], 'axis'],
  ['freq', 'Frequenza e tensione', 'Si fa girare la bobina sempre più in fretta: il picco N B S ω cresce con la frequenza. Sopra un giro al secondo l\'ago non riesce più a seguire, e la tensione si legge sul grafico', { exp: 'alternatore', f: 0.5, plotKind: 'peak' }, [0.5, 1, 1.5, 2, 3, 4].flatMap((f) => [{ sweep: { key: 'f', to: f, dur: 0.8 } }, { wait: 2.2 }, { note: true }]), 'overview'],
  ['dynamo', 'Il commutatore', 'Con l\'anello diviso in due le spazzole si scambiano a ogni mezzo giro, proprio quando la f.e.m. passa per zero: la tensione resta sempre dello stesso segno, come in una dinamo', { exp: 'alternatore', f: 0.4, ring: 'comm', plotKind: 'trace' }, [{ wait: 7 }], 'rings'],
  ['race', 'La gara dei tubi', 'Tre magneti uguali lasciati nello stesso istante: dal plexiglas escono dopo un terzo di secondo, dall\'alluminio dopo 9 secondi, dal rame dopo 14. Le correnti indotte nel metallo frenano il magnete', { exp: 'tubo', plotKind: 'z' }, [{ wait: 1 }, { drop: true }, { wait: 15 }], 'overview'],
  ['steel', 'Un cilindro non magnetico', 'Tre cilindri d\'acciaio, uguali ai magneti ma non magnetizzati: cadono tutti come nel plexiglas. Il rame non è magnetico: frena solo un magnete, perché solo un magnete in moto vi fa cambiare il flusso', { exp: 'tubo', obj: 'steel', plotKind: 'z' }, [{ wait: 1 }, { drop: true }, { wait: 2 }], 'overview'],
  ['inside', 'Dentro il tubo', 'I tubi in sezione: sopra e sotto il magnete girano due correnti di verso opposto. Quella sotto lo respinge, quella sopra lo trattiene: a regime la loro forza uguaglia il peso', { exp: 'tubo', cut: true, induced: true, plotKind: 'v' }, [{ wait: 1.2 }, { drop: true }, { wait: 9 }], 'follow'],
];
const VIEWS = () => ({
  magnete: [['overview', 'Panoramica'], ['close', 'Il magnete e la bobina'], ['galvo', 'Il galvanometro']],
  alternatore: [['overview', 'Panoramica'], ['axis', 'Fra i poli'], ['rings', 'Le spazzole'], ['galvo', 'Il galvanometro']],
  tubo: [['overview', 'Panoramica'], ['top', 'Nelle bocche dei tubi'], ['follow', 'Segui il magnete nel rame'], ['bottom', 'Le fotocellule']],
}[state.exp]);

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-1.1, 2.6, 1.7], keyTarget: [0, 0.2, 0], shadowBox: [-1.0, 1.0, 1.0, -1.0], shadowFar: 7, fog: [6, 45] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  stage.controls.maxDistance = 6;
  const rig = new Rig();
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));
  const needle = new Needle(), links = {}, brake = new Braking();
  const link = () => links[state.N] || (links[state.N] = new Linkage(state.N));
  let paused = false, seq = null, pendingView = null, records = [], plotDirty = true, simT = 0;
  let hist = [];                                            // [t, ε, NΦ] degli ultimi secondi
  // 1
  let motion = null, oscT = 0, dLast = state.d, eps = 0, lam = 0, vel = 0, drag = null, peak = { e: 0, v: 0 }, near = false;
  // 2
  let theta = 0, lamPrev = null;
  // 3
  let phase = 'ready', fallers = null, t3 = 0, gate = 0, hist3 = [[], [], []], follow = null;
  // la quota del magnete nel rame, che l'inquadratura «segui» tiene al centro
  const cuY = () => YT + (fallers ? Math.max(fallers[0].z, -DROP.L) : NEO.L / 2 + 0.004);
  const sigN = () => (state.flip ? -1 : 1);
  const Rtot = () => GALVO.Rg + (state.exp === 'magnete' ? COILS[state.N].R : GEN.R[state.N2]);
  const curr = () => eps / Rtot();                                     // A
  const pos = () => (state.mover === 'coil' ? { xm: XM0, xc: XM0 - state.d } : { xc: XC0, xm: XC0 + state.d });
  const unitI = (i) => (Math.abs(i) < 1e-3 ? `${fmt.sgn(i * 1e6, 0)} µA` : `${fmt.sgn(i * 1000, 2)} mA`);
  const unitE = (e) => (Math.abs(e) < 1 ? `${fmt.sgn(e * 1000, 0)} <small>mV</small>` : `${fmt.sgn(e, 2)} <small>V</small>`);
  const genPeak = () => state.N2 * GEN.B * genArea() * 2 * Math.PI * state.f;
  const tubeOut = () => fallers ? fallers.map((f) => f.out) : [null, null, null];

  function setup() {
    rig.setExp(state.exp);
    ui.sync();
    hist = []; motion = null; drag = null; peak = { e: 0, v: 0 }; eps = 0; lamPrev = null; dLast = state.d; needle.x = needle.w = 0;
    if (state.exp === 'tubo') reset3();
    plotDirty = true;
  }
  // ───────────────────────── 3: la caduta ─────────────────────────
  function drop() {
    if (state.exp !== 'tubo') return;
    fallers = DROP.tubes.map((t) => new Faller(brake, t.sigma, state.obj === 'magnet'));
    phase = 'falling'; t3 = 0; gate = 0; hist3 = [[], [], []]; plotDirty = true;
  }
  function reset3() { fallers = null; phase = 'ready'; t3 = 0; gate = 0; hist3 = [[], [], []]; plotDirty = true; }

  // ───────────────────────── esperimenti classici ─────────────────────────
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!st) { seq = null; return; }
    if (!seq.started) {
      seq.started = true; seq.t = 0;
      if (st.set) { const was = state.exp; Object.assign(state, st.set); ui.refresh(); ui.sync(); if (was !== state.exp) setup(); }
      if (st.note) note();
      if (st.sweep) seq.from = state[st.sweep.key];
      if (st.move) startMove(st.move.to, st.move.v);
      if (st.drop) drop();
    }
    seq.t += dt;
    if (st.sweep) {
      const k = Math.min(1, seq.t / st.sweep.dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      state[st.sweep.key] = seq.from + (st.sweep.to - seq.from) * e; ui.refresh(st.sweep.key);
      if (k >= 1) { seq.i++; seq.started = false; }
    } else if (st.move) { if (!motion) { seq.i++; seq.started = false; } } else if (seq.t >= (st.wait || 0.02)) { seq.i++; seq.started = false; }
    if (seq && seq.i >= seq.list.length) seq = null;
  }
  function startMove(to, v) {
    state.osc = false; ui.refresh('osc');
    motion = { to: Math.max(D_MIN, Math.min(D_MAX, to)), v: v ?? state.v, cur: 0 };
    peak = { e: 0, v: 0 };
  }
  function note() {
    if (state.exp === 'magnete') { if (peak.e > 1e-4) records.push({ exp: 'magnete', x: peak.v, y: peak.e, N: state.N }); peak = { e: 0, v: 0 }; }
    else if (state.exp === 'alternatore') {
      const T = state.f > 0 ? Math.min(3, 1.05 / state.f) : 0.5, t0 = simT - T; let m = 0;
      for (const h of hist) if (h[0] >= t0) m = Math.max(m, Math.abs(h[1]));
      if (m > 1e-4) records.push({ exp: 'alternatore', x: state.f, y: m, N: state.N2 });
    }
    plotDirty = true;
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const ui = createUI(state, {
    presets: PRESETS, views: VIEWS,
    text: {
      v: () => `${fmt.num(state.v, 2)} m/s`,
      d: () => `${fmt.sgn(state.d * 100, 1)} cm <small>· ${state.d < -0.11 ? 'fuori dalla bobina' : state.d < -0.03 ? 'all\'imbocco' : state.d < 0.03 ? 'al centro' : state.d < 0.11 ? 'verso l\'uscita' : 'uscito dall\'altra parte'}</small>`,
      f: () => (state.f > 0 ? `${fmt.num(state.f, 2)} giri/s <small>· ω = ${fmt.num(2 * Math.PI * state.f, 1)} rad/s</small>` : 'ferma <small>· gira a mano</small>'),
      theta: () => `${fmt.num(state.theta, 0)}°`,
    },
  }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        const was = state.exp;
        Object.assign(state, BASE, { plotKind: state.plotKind }, p[3]);
        records = records.filter((r) => r.exp !== state.exp); paused = false;
        ui.refresh(); setup(); if (was === state.exp) ui.sync();
        theta = 0; state.theta = 0;
        seq = { list: p[4], i: 0, started: false };
        pendingView = p[5];
        break;
      }
      case 'exp': seq = null; setup(); setView('overview'); break;
      case 'view': setView(arg); break;
      case 'pause': paused = !paused; break;
      case 'note': note(); break;
      case 'clear': records = records.filter((r) => r.exp !== state.exp); plotDirty = true; break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'ambient': stage.setAmbient(0.04 + 0.96 * state.ambient); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      case 'push': seq = null; startMove(0); break;
      case 'pull': seq = null; startMove(OUT); break;
      case 'through': seq = null; startMove(state.d < 0.1 ? D_MAX : OUT); break;
      case 'osc': seq = null; motion = null; oscT = Math.asin(Math.max(-1, Math.min(1, (state.d + 0.06) / 0.07))) / (2 * Math.PI * (state.v / (2 * Math.PI * 0.07))); peak = { e: 0, v: 0 }; break;
      case 'd': seq = null; motion = null; state.osc = false; ui.refresh('osc'); break;
      case 'drop': seq = null; drop(); break;
      case 'reset3': seq = null; reset3(); break;
      case 'obj': reset3(); break;
      case 'mover': case 'N': case 'flip': case 'N2': case 'ring': case 'range': seq = null; plotDirty = true; break;
      case 'f': case 'theta': seq = null; plotDirty = true; ui.refresh('theta'); break;
      default: break;
    }
  });

  // ───────────────────────── etichette ─────────────────────────
  const on = (ex) => () => state.exp === ex;
  tags.add('Bobina', '', (o) => o.copy(rig.anchors('magnete', pos()).coil), on('magnete'));
  tags.add('Magnete', '', (o) => o.copy(rig.anchors('magnete', pos()).magnet), on('magnete'));
  tags.add('Galvanometro', '', (o) => o.copy(rig.anchors(state.exp).galvo), () => state.exp !== 'tubo');
  tags.add('Guida con righello', 'floor alt', (o) => o.copy(rig.anchors('magnete').rail), on('magnete'));
  tags.add('Bobina rotante', '', (o) => o.copy(rig.anchors('alternatore').coil), on('alternatore'));
  tags.add('Poli del magnete', '', (o) => o.copy(rig.anchors('alternatore').poles), on('alternatore'));
  const ringTag = tags.add('Anelli e spazzole', 'floor', (o) => o.copy(rig.anchors('alternatore').rings), on('alternatore'));
  tags.add('Manovella', '', (o) => o.copy(rig.anchors('alternatore').crank), on('alternatore'));
  tags.add('Rame', '', (o) => o.copy(rig.anchors('tubo').cu), on('tubo'));
  tags.add('Alluminio', '', (o) => o.copy(rig.anchors('tubo').al), on('tubo'));
  tags.add('Plexiglas', '', (o) => o.copy(rig.anchors('tubo').pmma), on('tubo'));
  tags.add('Piastrina di sgancio', '', (o) => o.copy(rig.anchors('tubo').gate), on('tubo'));
  tags.add('Fotocellule', 'floor', (o) => o.copy(rig.anchors('tubo').photo), on('tubo'));
  tags.add('Cronometro', 'floor alt', (o) => o.copy(rig.anchors('tubo').timer), on('tubo'));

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
  const box = (x0, y0, z0, x1, y1, z1) => { const o = []; for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) o.push(V(x, y, z)); return o; };
  function galvoPose() {
    rig.galvo.updateMatrixWorld(true);
    const m = rig.galvo.matrixWorld, n = V(0, 0, 1).transformDirection(m), pts = box(-0.085, 0.03, 0.03, 0.085, 0.135, 0.045).map((p) => p.applyMatrix4(m));
    return fitPose(n.add(V(0, 0.35, 0)).normalize(), pts);
  }
  function viewPose(id) {
    if (state.exp === 'magnete') {
      if (id === 'close') { const xc = pos().xc; return fitPose(V(0.22, 0.3, 1).normalize(), box(xc - 0.17, YA - 0.05, -0.03, xc + 0.1, YA + 0.07, 0.03)); }
      if (id === 'galvo') return galvoPose();
      return fitPose(V(0.1, 0.36, 1).normalize(), box(-0.42, 0, -0.03, 0.5, 0.13, 0.13));
    }
    if (state.exp === 'alternatore') {
      if (id === 'axis') return fitPose(V(0.28, 0.85, 1).normalize(), box(-0.075, YG - 0.05, -0.07, 0.075, YG + 0.05, 0.13));
      if (id === 'rings') return fitPose(V(0.85, 0.45, -0.55).normalize(), box(-0.03, 0.05, -0.115, 0.05, YG + 0.016, -0.07));
      if (id === 'galvo') return galvoPose();
      return fitPose(V(0.35, 0.5, 1).normalize(), box(-0.15, 0, -0.13, 0.4, 0.17, 0.13));
    }
    if (id === 'top') return fitPose(V(0.0001, 1, 0.42).normalize(), box(-0.1, YT - 0.01, -0.02, 0.1, YT + 0.015, 0.02));
    if (id === 'follow') { const y = cuY(); return fitPose(V(-0.45, 0.2, 1).normalize(), box(-0.105, y - 0.045, -0.01, -0.055, y + 0.045, 0.01)); }
    if (id === 'bottom') return fitPose(V(0.2, 0.42, 1).normalize(), box(-0.12, 0.02, -0.05, 0.12, 0.1, 0.095));
    return fitPose(V(0.25, 0.28, 1).normalize(), box(-0.19, 0, -0.1, 0.19, 0.66, 0.1));
  }
  function setView(id, instant = false) {
    follow = id === 'follow' ? cuY() : null;
    const v = viewPose(id);
    if (instant) { camera.position.set(...v.pos); stage.controls.target.set(...v.target); stage.controls.update(); } else stage.flyTo(v.pos, v.target);
  }
  function onResize() {
    const w = window.innerWidth, hh = window.innerHeight, r = freeRect();
    stage.resize(w, hh, Math.round((r.x0 + r.x1) / 2 - w / 2), Math.round(hh / 2 - (r.y0 + r.y1) / 2));
  }
  window.addEventListener('resize', onResize);

  // ───────────────────────── trascinamento del magnete (o della bobina) ─────────────────────────
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hitP = new THREE.Vector3();
  let hoverTick = 0;
  const ray = (e) => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); raycaster.setFromCamera(ndc, camera); };
  const pick = (e) => { if (state.exp !== 'magnete') return null; ray(e); return raycaster.intersectObjects(state.mover === 'coil' ? rig.grabCoil : rig.grabMagnet, true)[0]; };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const hit = pick(e);
    if (!hit) return;
    stage.cancelTween();
    seq = null; motion = null; state.osc = false; ui.refresh('osc'); peak = { e: 0, v: 0 };
    // il piano verticale che contiene l'asse e guarda verso la telecamera
    const n = V(0, camera.position.y - YA, camera.position.z).normalize();
    plane.setFromNormalAndCoplanarPoint(n, V(0, YA, 0));
    const p = pos();
    drag = { off: hit.point.x - (state.mover === 'coil' ? p.xc : p.xm) };
    canvas.setPointerCapture(e.pointerId); canvas.classList.add('dragging');
    e.stopImmediatePropagation();
  }, { capture: true });
  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      ray(e);
      if (raycaster.ray.intersectPlane(plane, hitP)) {
        const x = hitP.x - drag.off, d = state.mover === 'coil' ? XM0 - x : x - XC0;
        state.d = Math.max(D_MIN, Math.min(D_MAX, d)); ui.refresh('d');
      }
      e.stopImmediatePropagation();
    } else if (e.buttons === 0 && (hoverTick++ & 1) === 0) canvas.classList.toggle('sliding', !!pick(e));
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
    const k = e.key.toLowerCase();
    if (k === 'p') paused = !paused;
    else if (k === 'a') note();
    else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k === ' ') {
      e.preventDefault(); seq = null;
      if (state.exp === 'magnete') startMove(state.d < -0.1 ? 0 : OUT);
      else if (state.exp === 'alternatore') { state.f = state.f > 0 ? 0 : 0.5; ui.refresh('f'); ui.refresh('theta'); }
      else if (phase === 'ready') drop(); else reset3();
    } else if (k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault(); seq = null; const s = k === 'arrowright' ? 1 : -1;
      if (state.exp === 'magnete') startMove(state.d + s * (e.shiftKey ? 0.01 : 0.05));
      else if (state.exp === 'alternatore') { state.f = Math.max(0, Math.min(4, Math.round((state.f + s * 0.05) * 100) / 100)); ui.refresh('f'); ui.refresh('theta'); }
    } else if (k >= '1' && k <= String(VIEWS().length)) setView(VIEWS()[Number(k) - 1][0]);
  });

  // ───────────────────────── i passi delle tre esperienze ─────────────────────────
  function stepMagnet(dt) {
    if (!drag) {
      if (state.osc) {
        oscT += dt; const Am = 0.07, f = state.v / (2 * Math.PI * Am);
        state.d = -0.06 + Am * Math.sin(2 * Math.PI * f * oscT); ui.refresh('d');
      } else if (motion) {
        const dist = motion.to - state.d, a = motion.v / 0.07;
        motion.cur = Math.min(motion.v, motion.cur + a * dt, Math.sqrt(2 * a * Math.abs(dist)) + a * dt * 0.5);
        const step = Math.min(Math.abs(dist), motion.cur * dt);
        state.d += Math.sign(dist) * step; ui.refresh('d');
        if (Math.abs(motion.to - state.d) < 1e-6) { state.d = motion.to; motion = null; }
      }
    }
    const L = link(), d1 = state.d, d0 = dLast, s = sigN();
    dLast = d1;
    const l1 = s * L.at(d1)[0], l0 = s * L.at(d0)[0];
    const raw = -(l1 - l0) / dt, rv = (d1 - d0) / dt;
    // trascinando, gli eventi del puntatore non cadono a ogni fotogramma: si smussa un poco
    const k = drag ? 1 - Math.exp(-dt / 0.05) : 1;
    eps += (raw - eps) * k; vel += ((state.mover === 'coil' ? -rv : rv) - vel) * k;
    lam = l1;
    if (Math.abs(rv) > 1e-4) near = d1 * rv < 0;
    if (Math.abs(eps) > peak.e) peak = { e: Math.abs(eps), v: Math.abs(rv) };
  }
  function stepGen(dt) {
    const th0 = theta;
    if (state.f > 0) { theta += 2 * Math.PI * state.f * dt; state.theta = ((((theta * 180) / Math.PI) % 360) + 360) % 360; }
    else { const tgt = (state.theta * Math.PI) / 180; let dth = tgt - (((theta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)); if (dth > Math.PI) dth -= 2 * Math.PI; if (dth < -Math.PI) dth += 2 * Math.PI; theta += dth; }
    const NBS = state.N2 * GEN.B * genArea(), l1 = NBS * Math.cos(theta);
    if (lamPrev === null) lamPrev = l1;
    let raw = -(l1 - lamPrev) / dt;
    if (state.ring === 'comm') raw *= Math.sin((theta + th0) / 2) >= 0 ? 1 : -1;
    const k = state.f > 0 ? 1 : 1 - Math.exp(-dt / 0.05);
    eps += (raw - eps) * k; lam = l1; lamPrev = l1;
  }
  function stepTube(dt) {
    if (phase !== 'falling') return;
    gate = Math.min(1, gate + dt / 0.12);
    t3 += dt;
    fallers.forEach((f, k) => { f.step(dt, 0.036 - YT); hist3[k].push([t3, -Math.min(0, f.z - NEO.L / 2 - 0.004) * 100, f.v * 100]); });
    if (fallers.every((f) => f.done)) phase = 'done';
    plotDirty = true;
  }

  // ───────────────────────── grafici ─────────────────────────
  const niceUp = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
  const NCOL = { 300: '#2c67dc', 600: '#e8452c', 1200: '#1f9e6e', 50: '#2c67dc', 100: '#e8452c', 200: '#1f9e6e' };
  function drawPlot() {
    plotDirty = false;
    if (state.exp === 'tubo') {
      const cols = ['#c0652e', '#7c838d', '#3f8fd8'], vKind = state.plotKind === 'v';
      const tEnd = Math.max(...hist3.map((h) => (h.length ? h[h.length - 1][0] : 0)));
      const X1 = Math.max(phase === 'ready' ? 16 : 1, tEnd * 1.04);
      const series = hist3.map((h, k) => ({ x: h.map((p) => p[0]), y: h.map((p) => (vKind ? p[2] : p[1])), color: cols[k], width: 3 }));
      const vt = DROP.tubes.map((t) => (t.sigma > 0 && state.obj === 'magnet' ? ((NEO.m * G) / (t.sigma * brake.k1)) * 100 : NaN));
      if (vKind) vt.forEach((v, k) => { if (isFinite(v)) series.push({ x: [0, X1], y: [v, v], color: cols[k], width: 1.5, dash: [6, 6] }); });
      ui.drawPlot({
        series, X0: 0, X1, Y0: 0, Y1: vKind ? 10 : 60, xLabel: 'tempo t (s)', yLabel: vKind ? 'velocità v (cm/s)' : 'discesa (cm)',
        legend: [['rame', cols[0]], ['alluminio', cols[1]], [vKind ? 'plexiglas (fuori scala)' : 'plexiglas', cols[2]]],
      });
      return;
    }
    if (state.plotKind === 'trace') {
      const t1 = simT, t0 = t1 - 6, xs = [], es = [], ls = [];
      let mE = 0, mL = 0;
      for (const h of hist) { if (h[0] < t0) continue; xs.push(h[0] - t1); es.push(h[1]); ls.push(h[2] * 1000); mE = Math.max(mE, Math.abs(h[1])); mL = Math.max(mL, Math.abs(h[2] * 1000)); }
      const Y1 = niceUp(Math.max(0.02, mE * 1.1)), L1 = niceUp(Math.max(1, mL * 1.1));
      ui.drawPlot({
        series: [{ x: xs, y: ls, color: '#2c67dc', width: 2, dash: [7, 5], axis: 2 }, { x: xs, y: es, color: '#e8452c', width: 3 }],
        X0: -6, X1: 0, Y0: -Y1, Y1, xLabel: 'tempo (s)', yLabel: 'ε (V)', y2: { Y0: -L1, Y1: L1, color: '#2c67dc' },
        legend: [['ε', '#e8452c'], ['NΦ (mWb, a destra)', '#2c67dc']],
      });
      return;
    }
    const isM = state.exp === 'magnete', Ns = isM ? [300, 600, 1200] : [50, 100, 200], X1 = isM ? 1.1 : 4.2;
    const recs = records.filter((r) => r.exp === state.exp);
    const series = Ns.map((N) => {
      const slope = isM ? (() => { const L = links[N] || (links[N] = new Linkage(N)); let m = 0; for (let d = D_MIN; d < D_MAX; d += 0.002) m = Math.max(m, Math.abs(L.at(d)[1])); return m; })() : N * GEN.B * genArea() * 2 * Math.PI;
      return { x: [0, X1], y: [0, slope * X1], color: NCOL[N], width: 1.5, dash: [6, 6] };
    });
    const Y1 = niceUp(Math.max(0.1, ...recs.map((r) => r.y * 1.15), isM ? series[Ns.indexOf(state.N)].y[1] * 0.6 : series[Ns.indexOf(state.N2)].y[1] * 0.6));
    ui.drawPlot({
      series, points: recs.map((r) => ({ x: r.x, y: r.y, color: NCOL[r.N], r: 6 })), X0: 0, X1, Y0: 0, Y1,
      xLabel: isM ? 'velocità v (m/s)' : 'frequenza f (giri/s)', yLabel: 'picco di ε (V)',
      legend: Ns.map((N) => [`${N} spire`, NCOL[N]]),
    });
  }

  // ───────────────────────── misure ─────────────────────────
  function hud() {
    ui.setPause(paused ? 'Riprendi' : 'Pausa');
    if (state.exp === 'tubo') {
      const out = tubeOut(), vs = fallers ? fallers.map((f) => f.v) : [0, 0, 0], zs = fallers ? fallers.map((f) => f.z) : [0, 0, 0];
      const vt = DROP.tubes.map((t) => (t.sigma > 0 && state.obj === 'magnet' ? (NEO.m * G) / (t.sigma * brake.k1) : null));
      ui.setStatus(paused ? 'in pausa' : phase === 'ready' ? 'pronti' : phase === 'falling' ? 'cadono' : 'arrivati', phase === 'falling' && !paused);
      ui.setClock(`${fmt.num(t3, 2)} <small>s</small>`);
      ui.setSide(`rame ${out[0] !== null ? `${fmt.num(out[0], 2)} s` : `${fmt.num(vs[0] * 100, 1)} cm/s`}`, `alluminio ${out[1] !== null ? `${fmt.num(out[1], 2)} s` : `${fmt.num(vs[1] * 100, 1)} cm/s`}`);
      const rings = ringData(vs);
      ui.drawTubes({ zs, obj: state.obj, v: vs, t: out, rings, L: DROP.L, running: phase === 'falling' });
      const cell = (k, name) => ({ k: name, v: out[k] !== null ? `${fmt.num(out[k], 2)} <small>s</small>` : phase === 'falling' ? `${fmt.num(vs[k] * 100, 1)} <small>cm/s</small>` : '—', s: out[k] !== null ? 'tempo di caduta' : phase === 'falling' ? 'velocità ora' : 'tempo di caduta' });
      const Fcu = fallers ? fallers[0].F : 0;
      ui.setMetrics([
        cell(0, 'Rame'), cell(1, 'Alluminio'), cell(2, 'Plexiglas'),
        { k: 'Velocità limite', v: vt[0] ? `${fmt.num(vt[0] * 100, 1)} <small>cm/s</small>` : '—', s: 'nel rame, m g / k' },
        { k: 'Velocità limite', v: vt[1] ? `${fmt.num(vt[1] * 100, 1)} <small>cm/s</small>` : '—', s: 'nell\'alluminio' },
        { k: 'Freno nel rame', v: `${fmt.num(Fcu * 1000, 0)} <small>mN</small>`, s: `peso ${fmt.num((state.obj === 'magnet' ? NEO.m : 0.0104) * G * 1000, 0)} mN` },
      ]);
      return;
    }
    const i = curr();
    ui.setClock(unitE(eps));
    ui.setSide(`i = ${unitI(i)}`, `NΦ = ${fmt.sgn(lam * 1000, 1)} mWb`);
    if (state.exp === 'magnete') {
      const moving = Math.abs(vel) > 0.003;
      ui.setStatus(paused ? 'in pausa' : drag ? 'a mano' : state.osc ? 'avanti e indietro' : moving ? (near ? 'si avvicina' : 'si allontana') : 'fermo', moving && !paused);
      ui.drawMagnet({ d: state.d, flip: state.flip, a1: COILS[state.N].a1, iN: (i * 1000) / state.range, vel, mover: state.mover, eps, lam, unitI: unitI(i), near });
      ui.setMetrics([
        { k: 'Bobina', v: `${state.N} <small>spire</small>`, s: `R = ${fmt.num(COILS[state.N].R, 1)} Ω` },
        { k: 'Posizione', v: `${fmt.sgn(state.d * 100, 1)} <small>cm</small>`, s: 'del magnete dal centro' },
        { k: 'Velocità', v: `${fmt.num(Math.abs(vel), 2)} <small>m/s</small>`, s: state.mover === 'coil' ? 'della bobina' : 'del magnete' },
        { k: 'Flusso', v: `${fmt.sgn(lam * 1000, 1)} <small>mWb</small>`, s: 'concatenato, NΦ' },
        { k: 'F.e.m.', v: unitE(eps), s: 'ε = −dΦ/dt' },
        { k: 'Corrente', v: unitI(i).replace(/ (µA|mA)/, ' <small>$1</small>'), s: `ε / ${fmt.num(Rtot(), 0)} Ω` },
      ]);
    } else {
      ui.setStatus(paused ? 'in pausa' : state.f > 0 ? 'gira' : 'ferma', state.f > 0 && !paused);
      const pk = genPeak();
      ui.drawGen({ theta, eps, eN: (i * 1000) / state.range, lam, peak: pk, f: state.f, ring: state.ring });
      ui.setMetrics([
        { k: 'Frequenza', v: `${fmt.num(state.f, 2)} <small>giri/s</small>`, s: `ω = ${fmt.num(2 * Math.PI * state.f, 1)} rad/s` },
        { k: 'Angolo', v: `${fmt.num(state.theta, 0)}<small>°</small>`, s: 'fra la normale e B' },
        { k: 'Flusso', v: `${fmt.sgn(lam * 1000, 2)} <small>mWb</small>`, s: 'N B S cos θ' },
        { k: 'F.e.m.', v: unitE(eps), s: state.ring === 'comm' ? 'dopo il commutatore' : 'ε = −dΦ/dt' },
        { k: 'Picco', v: `${fmt.num(pk * 1000, 0)} <small>mV</small>`, s: 'N B S ω' },
        { k: 'Corrente', v: unitI(i).replace(/ (µA|mA)/, ' <small>$1</small>'), s: `ε / ${fmt.num(Rtot(), 0)} Ω` },
      ]);
      if (state.f > 0) ui.refresh('theta');
    }
  }
  /** Le correnti indotte nel rame e nell'alluminio, sopra e sotto il magnete (intensità rispetto al rame a regime). */
  function ringData(vs) {
    if (!fallers || state.obj !== 'magnet') return null;
    const vtCu = (NEO.m * G) / (DROP.tubes[0].sigma * brake.k1);
    return [0, 1].map((k) => {
      const f = fallers[k], z = f.z;
      if (z > 0.004 || z < -DROP.L - 0.01) return null;
      const m = Math.min(1, ((DROP.tubes[k].sigma / DROP.tubes[0].sigma) * vs[k]) / vtCu);
      return [{ u: -0.011, I: -m }, { u: 0.011, I: m }];
    });
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0, timerTick = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    if (!paused && dt > 0) {
      stepSeq(dt); simT += dt;
      if (state.exp === 'magnete') stepMagnet(dt); else if (state.exp === 'alternatore') stepGen(dt); else stepTube(dt);
      if (state.exp !== 'tubo') {
        hist.push([simT, eps, lam]);
        while (hist.length && hist[0][0] < simT - 7) hist.shift();
        needle.step(dt, (curr() * 1000) / state.range);
        if (state.plotKind === 'trace') plotDirty = true;
      }
    } else if (paused) dLast = state.d;
    if (pendingView) { setView(pendingView); pendingView = null; }
    if (follow !== null) {
      if (state.exp !== 'tubo') follow = null;
      else { const y = cuY(), dy = y - follow; follow = y; if (dy !== 0) { camera.position.y += dy; stage.controls.target.y += dy; const tw = stage._tween; if (tw) for (const v of [tw.p0, tw.p1, tw.q0, tw.q1]) v.y += dy; } }
    }
    const i = curr();
    if (state.exp === 'magnete') {
      const p = pos();
      rig.setE1({ xc: p.xc, xm: p.xm, flip: state.flip, N: state.N, iN: (i * 1000) / state.range, induced: state.induced, vectors: state.vectors, vel, mover: state.mover });
      rig.wire(`m${p.xc.toFixed(3)}`);
    } else if (state.exp === 'alternatore') {
      rig.setE2({ theta, ring: state.ring, N: state.N2, eN: (i * 1000) / state.range, induced: state.induced, vectors: state.vectors });
      rig.wire('g');
      ringTag && tags.setText(ringTag, state.ring === 'comm' ? 'Commutatore e spazzole' : 'Anelli e spazzole');
    } else {
      const zs = fallers ? fallers.map((f) => f.z) : [NEO.L / 2 + 0.004, NEO.L / 2 + 0.004, NEO.L / 2 + 0.004];
      const vs = fallers ? fallers.map((f) => f.v) : [0, 0, 0];
      rig.setE3({ zs, obj: state.obj, cut: state.cut, gate, induced: state.induced ? ringData(vs) : null });
      rig.wire('t');
      timerTick += dt;
      if (timerTick > 0.04) { timerTick = 0; const out = tubeOut(); rig.drawTimer(out.map((t) => (t !== null ? t : phase === 'falling' ? t3 : null)), phase === 'falling'); }
    }
    if (state.exp !== 'tubo') { rig.setNeedle(needle.x); rig.drawDial(state.range); }
    stage.outlined = state.outline ? (state.exp === 'magnete' ? [state.mover === 'coil' ? rig.coilG : rig.magG] : state.exp === 'alternatore' ? [rig.rotor] : rig.drops.map((d) => d.g)) : [];
    stage.update(dt);
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.1) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); if (plotDirty) drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  stage.setAmbient(0.04 + 0.96 * state.ambient);
  ui.refresh();
  setup();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = { state, ui, stage, rig, THREE, plotView, setView, records: () => records, seq: () => seq, eps: () => eps, lam: () => lam, needle, fallers: () => fallers, phase: () => phase, links, brake };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
