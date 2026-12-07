// main.js — Il generatore di Van de Graaff
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { World, BASE, COL, BELT, BALL, PLATE, domeY, peek, M_DOME, fieldAt, breakdownCurve } from './physics.js';
import { Rig, CUT, ballX, pointSpots } from './rig.js';
import { createUI, fmt } from './ui.js';

const DEG = Math.PI / 180;
const BASIC = { motor: false, speed: 6, roller: 'teflon', R: 12, hum: 40, ball: true, gap: 5, acc: 'none', cut: false, ambient: 1, plotKind: 'V' };
const state = { ...BASIC, charges: true, field: false, outline: false, labels: true, quality: 'low' };
const INK = '#2a2f36', GREY = '#5d6570', VIOLET = '#7b5cc4', AMBER = '#e0a020', BELTC = '#b07a3a', BLUE = '#6e8fae';
const UNIT = 40e-9;

// esperimenti classici: [id, testo, descrizione, impostazioni, passi, inquadratura]
const ON = { set: { motor: true } }, OFF = { set: { motor: false } };
const PRESETS = [
  ['charge', 'La cupola si carica', 'Acceso il motore, la cinghia porta su carica a ritmo costante e la tensione sale in fretta, finché l\'aria intorno alla cupola comincia a condurre: l\'effetto corona si porta via tanta carica quanta ne arriva. Spento il motore, la carica resta', { ball: false }, [{ wait: 0.5 }, ON, { wait: 7 }, OFF, { wait: 3 }], 'overview'],
  ['sparks', 'Le scintille', 'Con la sfera a terra a 4 cm, la tensione sale fino a quella di scarica: scocca la scintilla, la cupola si svuota e ricomincia. Un dente di sega, sempre alla stessa tensione', { ball: true, gap: 4 }, [ON, { wait: 9 }], 'gap'],
  ['distance', 'Più lontano, più tensione', 'La sfera si allontana a poco a poco: ogni scintilla segna sul grafico la tensione a cui l\'aria ha ceduto. Raddoppiando la distanza, la tensione non raddoppia', { ball: true, gap: 2, plotKind: 'gap' }, [ON, { wait: 3 }, { set: { gap: 4 } }, { wait: 3.5 }, { set: { gap: 7 } }, { wait: 4 }, { set: { gap: 10 } }, { wait: 4.5 }, { set: { gap: 14 } }, { wait: 5 }, { set: { gap: 19 } }, { wait: 6 }], 'overview'],
  ['radius', 'Una cupola più grande', 'Una cupola di 8 cm di raggio arriva a circa 165 kV. Allargata a 15 cm con la stessa carica, la tensione cala subito (la capacità è cresciuta) e poi risale fino a circa 300 kV: su una sfera più grande il campo è più debole a parità di tensione', { ball: false, R: 8, plotKind: 'V' }, [ON, { wait: 5 }, { set: { R: 15 } }, { wait: 6 }], 'overview'],
  ['hair', 'I capelli di carta', 'Le strisce di carta velina prendono la carica della cupola e si respingono, fra loro e con la cupola: si rizzano come capelli. Scaricata la cupola, ricadono', { ball: false, acc: 'hair', speed: 4 }, [{ wait: 0.5 }, ON, { wait: 5 }, OFF, { wait: 1 }, { discharge: true }, { wait: 2 }], 'dome'],
  ['plates', 'I piattini volanti', 'Il piattino in cima ha la stessa carica della cupola e ne viene respinto: quando la spinta supera il peso vola via, portandosi dietro un po\' di carica. Poi tocca al successivo', { ball: false, acc: 'plates', speed: 3 }, [ON, { wait: 7 }, OFF, { wait: 2 }], 'overview'],
  ['point', 'Il potere delle punte', 'Sulla punta di un ago il campo è enorme già a pochi kilovolt: l\'aria si ionizza e la carica se ne va. La cupola non supera una trentina di kilovolt, la sfera a 6 cm non riceve scintille, e il vento di ioni piega la fiamma della candela', { ball: true, gap: 6, acc: 'point' }, [ON, { wait: 8 }, OFF, { wait: 2 }], 'dome'],
  ['polarity', 'Il segno opposto', 'Con il rullo di nylon la gomma della cinghia prende elettroni invece di cederli: la cupola si carica negativa. Le strisce si rizzano lo stesso e le scintille scoccano alla stessa tensione', { ball: true, gap: 5, roller: 'nylon', acc: 'hair' }, [ON, { wait: 8 }], 'overview'],
  ['humid', 'L\'aria umida', 'All\'85% di umidità un velo d\'acqua rende un po\' conduttrici la colonna e l\'aria: la carica se ne va quasi quanto arriva. La tensione si ferma intorno ai 50 kV, la sfera a 8 cm non riceve scintille, e spento il motore la cupola si scarica in pochi secondi', { ball: true, gap: 8, hum: 85, plotKind: 'V' }, [ON, { wait: 9 }, OFF, { wait: 6 }], 'overview'],
  ['dark', 'Al buio', 'A luci spente si vedono le scintille e, tolta la sfera, il bagliore viola dell\'effetto corona sulla cupola', { ball: true, gap: 9, ambient: 0.06 }, [ON, { wait: 7 }, { set: { ball: false } }, { wait: 7 }], 'overview'],
];
const VIEWS = [['overview', 'Panoramica'], ['dome', 'Cupola'], ['belt', 'Cinghia'], ['gap', 'Scintilla']];
const KINDS = [['V', 'tensione', 'La tensione della cupola nel tempo, con la soglia dell\'effetto corona e quella della scintilla'], ['I', 'correnti', 'La corrente portata dalla cinghia e quella che se ne va'], ['gap', 'scarica', 'La tensione di scarica secondo la distanza della sfera: la curva calcolata e le scintille osservate']];
const smooth = (k) => k * k * (3 - 2 * k);

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-1.4, 3.4, 2.6], keyTarget: [0, 0.3, 0], shadowBox: [-1.3, 1.3, 1.3, -1.3], shadowFar: 8, fog: [8, 55] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  const rig = new Rig();
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));
  const look = { signPx: 12 };
  let world, paused = false, view = 'overview', pendingView = null, seq = null;
  let simT = 0, nextS = 0, plotDirty = true, rec = [], spark = null, sparkId = 0, fieldT = 0, beltPos = 0, signT = 0;
  let gapCur = state.gap / 100, disch = null;      // la distanza vera della sfera e la scarica in corso

  // ───────────────────────── montaggio ─────────────────────────
  const R = () => state.R / 100, sgn = () => (state.roller === 'teflon' ? 1 : -1);
  const ballOn = () => state.ball || !!disch;
  const dEff = () => (ballOn() ? gapCur : null);
  function build() {
    world = new World({ R: R(), d: dEff(), acc: state.acc });
    rig.setDome(R()); rig.setCut(state.cut); rig.setRoller(state.roller); rig.setAccessory(state.acc, R());
    plotDirty = true; geoKey = '';
  }
  function reconfigure() {
    world.configure({ R: R(), d: dEff(), acc: state.acc });
    rig.setDome(R()); rig.setAccessory(state.acc, R());
    geoKey = '';
  }

  // ───────────────────────── la scarica: la sfera a terra va a toccare la cupola ─────────────────────────
  function discharge() {
    if (disch) return;
    const start = state.ball ? gapCur : 0.3;
    if (!state.ball) gapCur = 0.3;
    disch = { list: [{ g: 0, v: 0.22, hold: 0.5 }, { g: state.ball ? state.gap / 100 : 0.3, v: 0.3, hold: 0 }], hide: !state.ball, start };
  }
  function stepGap(dt) {
    let goal, v = 0.25;
    if (disch) { const it = disch.list[0]; goal = it.g; v = it.v; }
    else goal = state.gap / 100;
    if (Math.abs(gapCur - goal) > 1e-6) {
      gapCur += Math.sign(goal - gapCur) * Math.min(Math.abs(goal - gapCur), v * dt * (0.35 + 0.65 * smooth(Math.min(1, Math.abs(goal - gapCur) / 0.03))));
      world.configure({ d: dEff() }); geoKey = '';
    } else if (disch) {
      const it = disch.list[0]; it.hold -= dt;
      if (it.hold <= 0) { disch.list.shift(); if (!disch.list.length) { disch = null; if (!state.ball) gapCur = state.gap / 100; world.configure({ d: dEff() }); geoKey = ''; } }
    }
  }

  // ───────────────────────── esperimenti classici ─────────────────────────
  function apply(set) {
    const prev = { ...state };
    Object.assign(state, set);
    if (set.R !== undefined && set.R !== prev.R) reconfigure();
    if (set.acc !== undefined && set.acc !== prev.acc) { world.resetPlates(); reconfigure(); }
    if (set.ball !== undefined && set.ball !== prev.ball) { if (state.ball) gapCur = Math.max(state.gap / 100, 0.2); world.configure({ d: dEff() }); geoKey = ''; }
    if (set.roller !== undefined) rig.setRoller(state.roller);
    if (set.ambient !== undefined) stage.setAmbient(0.04 + 0.96 * state.ambient);
    if (set.cut !== undefined) rig.setCut(state.cut);
    ui.refresh(); ui.sync();
    plotDirty = true;
  }
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!st) { seq = null; return; }
    if (!seq.started) { seq.started = true; seq.t = 0; if (st.set) apply(st.set); if (st.discharge) discharge(); }
    seq.t += dt;
    const done = st.wait ? seq.t >= st.wait : st.discharge ? !disch : true;
    if (done) { seq.i++; seq.started = false; if (seq.i >= seq.list.length) seq = null; }
  }
  function restart(set) {
    seq = null; paused = false; disch = null;
    Object.assign(state, BASIC, set, { motor: false });
    gapCur = state.gap / 100;
    build();
    stage.setAmbient(0.04 + 0.96 * state.ambient);
    ui.refresh(); ui.sync();
    rec = []; simT = 0; nextS = 0; plotDirty = true; spark = null; rig.spark.clear();
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const ui = createUI(state, { presets: PRESETS, views: VIEWS, kinds: KINDS }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        const keep = { charges: state.charges };
        restart(p[3]); Object.assign(state, keep);
        seq = { list: p[4], i: 0, started: false };
        pendingView = p[5];
        break;
      }
      case 'R': seq = null; reconfigure(); break;
      case 'acc': seq = null; world.resetPlates(); reconfigure(); ui.sync(); break;
      case 'ball': seq = null; if (state.ball) { gapCur = Math.max(state.gap / 100, 0.2); } world.configure({ d: dEff() }); geoKey = ''; ui.sync(); break;
      case 'gap': seq = null; break;
      case 'roller': seq = null; rig.setRoller(state.roller); break;
      case 'cut': rig.setCut(state.cut); break;
      case 'ambient': stage.setAmbient(0.04 + 0.96 * state.ambient); break;
      case 'motor': case 'speed': case 'hum': seq = null; break;
      case 'view': setView(arg); break;
      case 'go': seq = null; state.motor = !state.motor; ui.refresh('motor'); break;
      case 'act': case 'discharge': seq = null; state.motor = false; ui.refresh('motor'); discharge(); break;
      case 'replates': world.resetPlates(); break;
      case 'pause': paused = !paused; break;
      case 'reset': restart({ charges: state.charges }); break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      default: break;
    }
  });

  // ───────────────────────── etichette ─────────────────────────
  const tag = (text, cls, pos, vis) => tags.add(text, cls, pos, vis);
  const yc = () => domeY(R());
  tag('Generatore di Van de Graaff', 'floor', (o) => o.set(-0.04, 0, BASE.d / 2 + 0.07), () => view === 'overview');
  tag('Cupola di alluminio', '', (o) => o.set(-R() * 0.6, yc() + R() * 0.95, 0.03), () => view === 'dome' || view === 'belt');
  tag('Cinghia di lattice', '', (o) => o.set(-0.03, 0.3, 0.05), () => view === 'belt' || view === 'overview');
  tag('Pettine a terra', '', (o) => o.set(0.03, BELT.y0, BELT.r + 0.012), () => view === 'belt');
  tag('Pettine della cupola', '', (o) => o.set(0.03, BELT.y1, BELT.r + 0.012), () => view === 'belt' && state.cut);
  const rollTag = tag('Rullo di teflon', '', (o) => o.set(-0.028, BELT.y0, 0), () => view === 'belt');
  tag('Sfera di scarica', '', (o) => o.set(ballX(R(), gapCur) + 0.02, yc() + BALL.a + 0.01, 0), () => ballOn() && view !== 'belt');
  tag('Candela', '', (o) => { const f = pointSpots(R()).flame; o.set(f[0] - 0.02, f[1] - 0.06, 0.02); }, () => state.acc === 'point' && view !== 'belt');
  tag('Punta d\'acciaio', '', (o) => { const t = pointSpots(R()).tip; o.set(t[0], t[1] + 0.02, 0); }, () => state.acc === 'point' && view === 'dome');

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
    const r = R(), y = yc(), left = state.acc === 'point' ? pointSpots(r).flame[0] - 0.05 : -BASE.w / 2 - 0.02;
    if (id === 'dome') return fitPose(V(0.12, 0.25, 1).normalize(), box(Math.min(-r - (state.acc === 'hair' ? 0.1 : 0.03), left), state.acc === 'point' ? pointSpots(r).flame[1] - 0.1 : y - r * 0.6, -r, r + (state.acc === 'hair' ? 0.1 : 0.05), y + r + (state.acc === 'hair' ? 0.14 : 0.06), r));
    if (id === 'belt') return fitPose(V(0.25, 0.12, 1).normalize(), box(-0.13, 0, -0.04, 0.13, COL.top + 0.07, 0.1));
    if (id === 'gap' && ballOn()) { const xb = ballX(r, gapCur); return fitPose(V(0.08, 0.12, 1).normalize(), box(-r * 0.4, y - r - 0.02, -0.04, xb + BALL.a + 0.03, y + r + 0.02, 0.04)); }
    if (id === 'gap') return viewPose('dome');
    const right = ballOn() ? ballX(r, state.gap / 100) + 0.08 : BASE.w / 2 + 0.06;
    return fitPose(V(0.12, 0.28, 1).normalize(), box(Math.min(left, -0.2), 0, -0.12, Math.max(right, 0.2), y + r + (state.acc === 'hair' ? 0.1 : state.acc === 'plates' ? 0.14 : 0.03), 0.16));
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
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); if (e.target instanceof HTMLButtonElement) e.target.blur(); document.getElementById('go').click(); }
    else if (k === 'p') paused = !paused;
    else if (k === 's') document.getElementById('act').click();
    else if (k === 'r') restart({ charges: state.charges }); else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k >= '1' && k <= '4') setView(VIEWS[Number(k) - 1][0]);
  });

  // ───────────────────────── le cariche sulla scena ─────────────────────────
  const signs = [], push = (x, y, z, s, min) => signs.push({ x, y, z, s, min });
  // i punti della cupola: una spirale di Fibonacci messa in un ordine in cui ogni prefisso è ben distribuito (il punto
  // più lontano dai già scelti, uno dopo l'altro); poi le latitudini attorno all'asse cupola-sfera si stirano secondo
  // la densità di carica, che cresce dalla parte della sfera
  const FIB = 600, fib = (() => {
    const p = Array.from({ length: FIB }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / FIB, r = Math.sqrt(1 - y * y), a = i * 2.39996323; return [r * Math.cos(a), y, r * Math.sin(a)]; });
    const out = [], dmin = new Float64Array(FIB).fill(Infinity), used = new Uint8Array(FIB);
    let k = 0;
    for (let n = 0; n < FIB; n++) {
      used[k] = 1; out.push(p[k]);
      let best = -1, bd = -1;
      for (let i = 0; i < FIB; i++) { if (used[i]) continue; const d = (p[i][0] - p[k][0]) ** 2 + (p[i][1] - p[k][1]) ** 2 + (p[i][2] - p[k][2]) ** 2; if (d < dmin[i]) dmin[i] = d; if (dmin[i] > bd) { bd = dmin[i]; best = i; } }
      k = best;
    }
    return out;
  })();
  let geoKey = '', warp = null;
  const E3 = [0, 0, 0];
  /** I punti della cupola (versori) per la geometria corrente. */
  function domePoints() {
    const g = world.g, key = `${g.R}|${g.d == null ? '-' : g.d.toFixed(3)}`;
    if (key === geoKey) return warp;
    geoKey = key;
    // la densità lungo il meridiano, in funzione dell'angolo dall'asse +x, e la sua cumulata sulla sfera
    const NT = 90, cdf = new Float64Array(NT + 1);
    let acc = 0;
    for (let i = 0; i < NT; i++) {
      const th = ((i + 0.5) / NT) * Math.PI, u = [Math.cos(th), Math.sin(th), 0];
      fieldAt(g, 1, [u[0] * g.R * 1.001, g.yc + u[1] * g.R * 1.001, 0], E3, 0);
      const s = Math.max(0, E3[0] * u[0] + E3[1] * u[1]);
      // il campo dell'immagine sotto il banco rompe un poco la simmetria: si usa quello dal lato di sopra, che è più vicino al vero
      acc += s * Math.sin(th); cdf[i + 1] = acc;
    }
    for (let i = 0; i <= NT; i++) cdf[i] /= acc;
    const inv = (f) => { let i = 0; while (i < NT && cdf[i + 1] < f) i++; const a = cdf[i], b = cdf[i + 1]; return ((i + (b > a ? (f - a) / (b - a) : 0)) / NT) * Math.PI; };
    warp = fib.map(([x, y, z]) => {
      const th = inv((1 - x) / 2), r = Math.hypot(y, z) || 1, sn = Math.sin(th);
      return [Math.cos(th), (y / r) * sn, (z / r) * sn];
    });
    return warp;
  }
  function capDir(c, r, n, s, dir, spread = 0.8) {
    const tn = V(...dir).normalize(), ta = V(0, 1, 0).cross(tn); if (ta.lengthSq() < 1e-6) ta.set(1, 0, 0); ta.normalize(); const tb = tn.clone().cross(ta), tv = V();
    for (let i = 0; i < n; i++) {
      const rho = spread * Math.sqrt((i + 0.5) / n), phi = i * 2.39996;
      tv.copy(tn).multiplyScalar(Math.sqrt(1 - rho * rho)).addScaledVector(ta, rho * Math.cos(phi)).addScaledVector(tb, rho * Math.sin(phi)).multiplyScalar(r * 1.08).add(c);
      push(tv.x, tv.y, tv.z, s, 0.003);
    }
  }
  function collectSigns() {
    signs.length = 0;
    if (!state.charges) return;
    const g = world.g, Q = world.Q, s = Math.sign(Q);
    // la cupola: una carica ogni UNIT, distribuita secondo la densità
    const n = Math.min(170, Math.round(Math.abs(Q) / UNIT));
    if (n) {
      const pts = domePoints(), cosOpen = -Math.sqrt(1 - (COL.open / g.R) ** 2) + 0.03;
      let k = 0;
      for (const u of pts) {
        if (k >= n) break;
        if (u[1] < cosOpen) continue;
        k++;
        if (state.cut && u[2] > 0 && Math.abs(Math.atan2(u[0], u[2])) < CUT) continue;
        push(u[0] * g.R * 1.03, g.yc + u[1] * g.R * 1.03, u[2] * g.R * 1.03, s);
      }
    }
    // la sfera a terra: la carica indotta, di segno opposto, dalla parte della cupola
    if (g.d != null) { const qb = (world.Q / g.C) * g.qBall, nb = Math.min(24, Math.round(Math.abs(qb) / UNIT)); capDir(V(ballX(g.R, g.d), g.yc, 0), BALL.a, nb, Math.sign(qb), [-1, 0, 0]); }
    // la cinghia: la carica sale sul tratto davanti
    if (world.v > 0.05) {
      const sp = 0.034, z = BELT.r + 0.003, y0 = BELT.y0 + 0.012, y1 = BELT.y1 - 0.012, off = beltPos % sp, ss = sgn();
      let k = 0;
      for (let y = y0 + off; y < y1; y += sp, k++) push((k % 2 ? 1 : -1) * 0.008, y, z, ss, 0.003);
    }
    // i piattini in volo e le strisce di carta
    for (const p of world.plates) if (p.state === 'fly' && p.q) { const m = Math.max(1, Math.min(4, Math.round(Math.abs(p.q) / UNIT))); for (let i = 0; i < m; i++) { const a = i * 2.4; push(p.p[0] + 0.03 * Math.cos(a) * (m > 1), p.p[1] + 0.012, p.p[2] + 0.03 * Math.sin(a) * (m > 1), Math.sign(p.q), 0.003); } }
    if (state.acc === 'hair' && rig.tips) world.strips.forEach((st, i) => { const t = rig.tips[i]; if (t && st.a > 0.35 && i % 2 === 0) push(t[0], t[1], t[2], s, 0.003); });
  }

  // ───────────────────────── le frecce del campo ─────────────────────────
  const arrows = [];
  function computeField() {
    arrows.length = 0;
    if (!state.field) return;
    const g = world.g, Vd = world.Q / g.C, st = 0.034, E0 = 2000, E1 = 6e5, lg = Math.log(E1 / E0), ext = world.flying();
    const xb = g.d != null ? ballX(g.R, g.d) : null;
    for (let x = -0.46; x <= 0.5; x += st) for (let y = 0.02; y <= 1.0; y += st) {
      const p = [x, y, 0];
      if (Math.hypot(x, y - g.yc) < g.R + 0.01) continue;
      if (Math.abs(x) < BASE.w / 2 + 0.005 && y < BASE.h + 0.01) continue;
      if (Math.abs(x) < COL.r + 0.01 && y < COL.top + 0.01) continue;
      if (xb != null && (Math.hypot(x - xb, y - g.yc) < BALL.a + 0.008 || (Math.abs(x - xb) < 0.012 && y < g.yc))) continue;
      fieldAt(g, Vd, p, E3, 0.006, ext);
      const E = Math.hypot(E3[0], E3[1], E3[2]);
      if (E < E0) continue;
      const k = Math.min(1, Math.log(E / E0) / lg);
      arrows.push({ p, d: [E3[0] / E, E3[1] / E, E3[2] / E], L: 0.01 + 0.02 * k, k });
    }
  }

  // ───────────────────────── grafici ─────────────────────────
  function sample() {
    const I = world.I;
    rec.push({ t: simT, V: world.V / 1000, Ib: Math.abs(I.belt) * 1e6, Io: Math.abs(I.leak + I.corona + I.point) * 1e6, Is: I.spark * 1e6 });
    if (rec.length > 1200) rec.shift();
    plotDirty = true;
  }
  let curveKey = '', curve = [];
  function drawPlot() {
    plotDirty = false;
    const k = state.plotKind, g = world.g;
    if (k === 'gap') {
      const key = String(g.R);
      if (key !== curveKey) { curveKey = key; curve = breakdownCurve(g.R, 0.005, 0.3, 60); }
      const Vc = (peek(g.R, M_DOME) * g.R) / 1000;
      const pts = world.sparks.map((s) => ({ x: s.d * 100, y: s.V / 1000, color: Math.abs(s.R - g.R) < 1e-4 ? AMBER : 'rgba(224,160,32,0.35)', r: 6.5, ring: Math.abs(s.R - g.R) < 1e-4 ? '#ffffff' : null }));
      ui.drawPlot({ series: [{ x: curve.map((p) => p[0] * 100), y: curve.map((p) => p[1] / 1000), color: INK, width: 2.8 }], points: pts, hlines: [{ y: Vc, color: VIOLET }], X0: 0, X1: 30, Y0: 0, Y1: Math.max(320, Vc * 1.1), xLabel: 'distanza (cm)', yLabel: 'tensione di scarica (kV)', legend: [['calcolata', INK], ['scintille', AMBER], ['corona', VIOLET]] });
      return;
    }
    const t1 = Math.max(30, simT), t0 = t1 - 30, r = rec.filter((x) => x.t >= t0), xs = r.map((x) => x.t);
    if (k === 'V') {
      const Vc = (peek(g.R, M_DOME) * g.R) / 1000, s = sgn(), hl = [{ y: s * Vc, color: VIOLET }];
      if (g.d != null) hl.push({ y: s * g.Vb / 1000, color: AMBER });
      const hi = Math.max(20, ...r.map((x) => Math.abs(x.V)), Math.min(Vc, g.d != null ? g.Vb / 1000 : Vc) * 1.05) * 1.12;
      const Y0 = s > 0 ? Math.min(0, ...r.map((x) => x.V)) : -hi, Y1 = s > 0 ? hi : Math.max(0, ...r.map((x) => x.V));
      ui.drawPlot({ series: [{ x: xs, y: r.map((x) => x.V), color: INK, width: 3.2 }], hlines: hl, X0: t0, X1: t1, Y0, Y1, xLabel: 'tempo (s)', yLabel: 'tensione (kV)', legend: g.d != null ? [['cupola', INK], ['scintilla', AMBER], ['corona', VIOLET]] : [['cupola', INK], ['corona', VIOLET]] });
    } else {
      const hi = Math.max(0.5, ...r.map((x) => Math.max(x.Ib, x.Io, x.Is))) * 1.15;
      ui.drawPlot({ series: [{ x: xs, y: r.map((x) => x.Ib), color: BELTC, width: 3.2 }, { x: xs, y: r.map((x) => x.Io), color: BLUE, width: 2.8 }, { x: xs, y: r.map((x) => x.Is), color: AMBER, width: 2.6, dash: [7, 5] }], X0: t0, X1: t1, Y0: 0, Y1: hi, xLabel: 'tempo (s)', yLabel: 'corrente (µA)', legend: [['cinghia', BELTC], ['nell\'aria', BLUE], ['scintille', AMBER]] });
    }
  }

  // ───────────────────────── misure ─────────────────────────
  const clock = (t) => { const s = Math.floor(t + 1e-6); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function hud() {
    const g = world.g, Vd = world.Q / g.C, I = world.I, Vc = peek(g.R, M_DOME) * g.R, Ec = peek(g.R, M_DOME), E = Math.abs(Vd) * g.top;
    ui.setButtons({ go: state.motor ? 'Spegni' : 'Accendi', lit: state.motor && !paused, pause: paused ? 'Riprendi' : 'Pausa', act: 'Scarica', actOn: !!disch, canAct: !disch, busy: !!disch });
    const coronaOn = Math.abs(I.corona) > 2e-8, pointOn = Math.abs(I.point) > 2e-8;
    ui.setStatus(paused ? 'in pausa' : spark ? 'scintilla' : disch ? 'scarico la cupola' : coronaOn ? 'effetto corona' : state.motor ? 'la cupola si carica' : seq ? 'esperimento' : 'pronto', (!!seq || !!disch || state.motor) && !paused);
    ui.setClock(`${fmt.kV(Vd)} <small>kV</small>`);
    ui.setSide(`tempo ${clock(simT)}`, `carica ${fmt.uC(world.Q)} µC`);
    const ls = world.lastSpark;
    const out = I.leak + I.corona + I.point;
    ui.setMetrics([
      { k: 'Tensione', v: `${fmt.kV(Vd)} <small>kV</small>`, s: `al massimo ${fmt.num(Vc / 1000, 0)} kV, poi effetto corona` },
      { k: 'Carica', v: `${fmt.uC(world.Q)} <small>µC</small>`, s: `capacità ${fmt.num(g.C * 1e12, 1)} pF` },
      { k: 'Corrente', v: `${fmt.uA(I.belt)} <small>µA</small>`, s: `cinghia a ${fmt.num(world.v, 1)} m/s · umidità ${state.hum}%` },
      { k: 'Campo', v: `${fmt.num(E / 1e5, 1)} <small>kV/cm</small>`, s: `in cima · l'aria cede a ${fmt.num(Ec / 1e5, 1)}` },
      { k: 'Scintille', v: `${world.nSpark}`, s: ls ? `l'ultima a ${fmt.num(Math.abs(ls.V) / 1000, 0)} kV, ${fmt.num(ls.E * 1000, 0)} mJ` : g.d != null ? `scoccano a ${fmt.num(g.Vb / 1000, 0)} kV` : 'nessuna sfera vicina' },
    ]);
    const bal = Math.abs(I.belt) > 1e-8 && Math.abs(out) > 0.85 * Math.abs(I.belt);
    ui.drawSchema({
      belt: { I: I.belt, v: world.v, roller: state.roller, sgn: sgn(), phase: beltPos },
      dome: { V: Vd, Q: world.Q, unit: 120e-9, E, Ec, corona: Math.abs(I.corona) / 0.6e-6 },
      flow: {
        belt: I.belt, leak: I.leak, corona: I.corona, point: I.point, spark: I.spark * sgn(), out,
        state: bal ? 'in equilibrio' : state.motor && world.v > 0.5 ? 'si carica' : Math.abs(out) > 1e-9 ? 'si scarica' : 'ferma',
        note: pointOn ? 'la punta disperde' : coronaOn ? 'corona sulla cupola' : g.d != null ? `scintilla a ${fmt.num(g.Vb / 1000, 0)} kV` : `corona a ${fmt.num(Vc / 1000, 0)} kV`,
      },
    });
    { const t = state.roller === 'nylon' ? 'Rullo di nylon' : 'Rullo di teflon'; if (rollTag.span.textContent !== t) rollTag.span.textContent = t; }
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    if (!paused) {
      stepSeq(dt);
      stepGap(dt);
      world.step(dt, { motor: state.motor, speed: state.speed, hum: state.hum, sign: sgn() });
      beltPos += world.v * dt * 0.06;
      if (world.spark) { const g = world.g, y = g.yc; spark = { a: [g.R, y, 0], b: [g.R + g.d, y, 0], t: 0.3, id: ++sparkId }; rig.spark.strike(spark.a, spark.b, { fat: world.spark.E > 0.12 }); }
      if (spark) { spark.t -= dt; if (spark.t <= 0) spark = null; }
      simT += dt;
      if (simT >= nextS) { nextS = simT + 0.1; sample(); }
    }
    if (pendingView) { setView(pendingView); pendingView = null; }
    const g = world.g, t = paused ? simT : simT;
    rig.setMotor(state.motor, state.speed, paused ? 0 : dt, paused ? 0 : world.v);
    rig.setBall(ballX(g.R, gapCur), g.yc, ballOn());
    rig.setHair(world.strips, t);
    rig.setPlates(world.plates, world.top);
    rig.setFlame(world.flame, t, state.ambient);
    rig.setCorona(g.R, Math.abs(world.I.corona) / 0.4e-6, Math.abs(world.I.point) / 0.4e-6, t, 1 - state.ambient);
    rig.spark.update(paused ? 0 : dt, 1 - state.ambient);
    stage.update(dt);
    signT -= dt;
    if (signT <= 0 || world.v > 0.05 || world.plates.some((p) => p.state === 'fly')) { signT = 0.1; collectSigns(); }
    rig.setSigns(signs, camera, hh, look.signPx);
    fieldT -= dt;
    if (fieldT <= 0) { fieldT = 0.1; computeField(); rig.setArrows(arrows); }
    stage.outlined = state.outline ? [rig.stand, ...(rig.plates || [])].filter((o) => o.visible) : [];
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.1) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); if (plotDirty) drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  build();
  stage.setAmbient(0.04 + 0.96 * state.ambient);
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = { state, ui, stage, rig, THREE, look, plotView, setView, world: () => world, seq: () => seq, paused: () => paused, view: () => view, gap: () => gapCur, setPaused: (p) => { paused = p; } };
  requestAnimationFrame((tt) => { last = tt / 1000; frame(tt); ui.boot(); });
}
boot();
