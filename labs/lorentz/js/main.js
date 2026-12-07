// main.js — La forza di Lorentz
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { EM, KB, COIL, TUBE, speed, trajectory, coilField, idealD, currentFor } from './physics.js';
import { Rig, YC } from './rig.js';
import { createUI, fmt } from './ui.js';

const state = {
  tube: true, U: 250, alpha: 0, on: true, I: 1.6, rev: false, electrons: false, vectors: true, screen: true,
  outline: false, labels: true, ambient: 0.6, quality: 'low', plotKind: 'DI',
};
const BASE = { tube: true, U: 250, alpha: 0, on: true, I: 1.6, rev: false, electrons: false, vectors: true, plotKind: 'DI' };
const steps = (key, list, w = 2) => list.flatMap((v) => [{ sweep: { key, to: v, dur: 0.8 } }, { wait: w }, { note: true }]);
// la misura di e/m: per due tensioni si regola la corrente finché il fascio passa sui segni di 10, 8 e 6 cm
const emSteps = () => [250, 200].flatMap((U) => [{ sweep: { key: 'U', to: U, dur: 0.8 } }, ...[0.1, 0.08, 0.06].flatMap((D) => [{ sweep: { key: 'I', to: Math.round(currentFor(U, D) * 1000) / 1000, dur: 1.2 } }, { wait: 1.6 }, { note: true }])]);
// esperimenti classici: [id, testo, descrizione, impostazioni, passi, inquadratura]
const PRESETS = [
  ['bend', 'Il fascio si curva', 'Con le bobine spente il fascio va dritto fino al vetro, che s\'illumina di verde. Facendo passare corrente nelle bobine, la forza di Lorentz lo piega in un cerchio', { I: 0 }, [{ wait: 2 }, { sweep: { key: 'I', to: 1.6, dur: 3 } }, { wait: 3 }], 'front'],
  ['force', 'La forza e la velocità', 'Gli elettroni al rallentatore: la forza F = q v × B è sempre perpendicolare alla velocità. Ne cambia la direzione ma non il modulo: il moto è circolare uniforme', { I: 1.6, electrons: true }, [{ wait: 8 }], 'front'],
  ['rev', 'Il campo invertito', 'Invertendo la corrente nelle bobine il campo cambia verso, e con lui la forza: il fascio si curva verso il basso e finisce sul vetro', { I: 1.6 }, [{ wait: 3 }, { set: { rev: true } }, { wait: 4 }], 'front'],
  ['em', 'La misura di e/m', 'Thomson, 1897: si regola la corrente finché il fascio passa sui segni di 10, 8 e 6 cm, con due tensioni. Da e/m = 8U / (B² D²) si ricava il rapporto fra la carica e la massa dell\'elettrone', { U: 250, I: 1.2, plotKind: 'em' }, null, 'front'],
  ['DI', 'Il diametro e la corrente', 'Con la stessa tensione si aumenta la corrente nelle bobine: il campo cresce e il cerchio si stringe. Il diametro è inversamente proporzionale al campo', { U: 250, I: 1.2, plotKind: 'DI' }, steps('I', [1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.4, 2.6]), 'front'],
  ['r2U', 'Il diametro e la tensione', 'Con lo stesso campo si alza la tensione: elettroni più veloci fanno cerchi più grandi, con il quadrato del raggio proporzionale alla tensione', { U: 150, I: 1.8, plotKind: 'r2U' }, steps('U', [150, 175, 200, 225, 250, 275, 300]), 'front'],
  ['helix', 'L\'elica', 'Girando il tubo, la velocità ha anche una parte lungo il campo, su cui la forza non agisce: il fascio avanza lungo il campo mentre gira, e disegna un\'elica', { U: 200, I: 2 }, [{ wait: 2 }, { sweep: { key: 'alpha', to: 8, dur: 2 } }, { wait: 3 }, { sweep: { key: 'alpha', to: 16, dur: 2 } }, { wait: 3 }], 'side'],
  ['parallel', 'Lungo il campo', 'Con il tubo girato di 90° il fascio corre lungo il campo: v × B = 0, nessuna forza, e il fascio va dritto come senza campo', { I: 1.6 }, [{ wait: 1.5 }, { sweep: { key: 'alpha', to: 90, dur: 4 } }, { wait: 3 }], 'side'],
];
const VIEWS = [['overview', 'Panoramica'], ['front', 'Il fascio di fronte'], ['side', 'Di lato'], ['close', 'Il cannone e i segni']];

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
  let paused = false, seq = null, pendingView = null, records = [], plotDirty = true, tr = null, trKey = '', wired = null, simT = 0, beamKey = '';
  const A = rig.anchors();
  const Ieff = () => (state.on ? state.I * (state.rev ? -1 : 1) : 0);
  const B0 = () => KB * Ieff();
  const alphaR = () => (state.alpha * Math.PI) / 180;
  const shownD = () => (tr && tr.D !== null ? Math.round(tr.D * 1000) / 10 : null);  // la scaletta al millimetro (cm)
  const emOf = (U, B, Dcm) => (8 * U) / (B * B * (Dcm / 100) ** 2);

  function update() {
    const key = [state.U, Ieff(), state.alpha].join();
    if (key !== trKey) { trKey = key; tr = trajectory(state.U, Ieff(), alphaR()); plotDirty = true; }
    if (wired !== state.rev) { wired = state.rev; rig.wire(state.rev); }
  }

  // ───────────────────────── esperimenti classici ─────────────────────────
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!st) { seq = null; return; }
    if (!seq.started) {
      seq.started = true; seq.t = 0;
      if (st.set) { Object.assign(state, st.set); ui.refresh(); }
      if (st.note) note();
      if (st.sweep) seq.from = state[st.sweep.key];
    }
    seq.t += dt;
    if (st.sweep) {
      const k = Math.min(1, seq.t / st.sweep.dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      state[st.sweep.key] = seq.from + (st.sweep.to - seq.from) * e; ui.refresh(st.sweep.key);
      if (k >= 1) { seq.i++; seq.started = false; }
    } else if (seq.t >= (st.wait || 0.02)) { seq.i++; seq.started = false; }
    if (seq && seq.i >= seq.list.length) seq = null;
  }
  function note() {
    update();
    const D = shownD();
    if (D === null || !state.tube || state.alpha > 0.5) return;
    records.push({ U: state.U, I: Math.abs(Ieff()), D, em: emOf(state.U, B0(), D) });
    plotDirty = true;
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const ui = createUI(state, {
    presets: PRESETS, views: VIEWS,
    text: {
      U: () => `${fmt.num(state.U, 0)} V`,
      alpha: () => `${fmt.num(state.alpha, 0)}° <small>· ${state.alpha < 0.5 ? 'fascio perpendicolare al campo' : state.alpha > 89.5 ? 'fascio lungo il campo' : 'di sbieco'}</small>`,
      I: () => `${fmt.num(state.I, 2)} A <small>· B = ${fmt.num(KB * state.I * 1000, 2)} mT</small>`,
    },
  }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        Object.assign(state, BASE, p[3]);
        records = []; paused = false;
        ui.refresh(); ui.sync(); update();
        seq = { list: p[4] || emSteps(), i: 0, started: false };
        pendingView = p[5];
        break;
      }
      case 'view': setView(arg); break;
      case 'pause': paused = !paused; break;
      case 'note': note(); break;
      case 'clear': records = []; plotDirty = true; break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'ambient': stage.setAmbient(0.04 + 0.96 * state.ambient); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      case 'U': case 'I': case 'alpha': case 'on': case 'rev': case 'tube': seq = null; ui.refresh(); plotDirty = true; break;
      default: break;
    }
  });

  // ───────────────────────── etichette ─────────────────────────
  tags.add('Tubo a fascio filiforme', '', (o) => o.copy(A.tube));
  tags.add('Bobine di Helmholtz', '', (o) => o.copy(A.coil));
  tags.add('Alimentatore per tubi', '', (o) => o.copy(A.tubeSup));
  tags.add('Alimentatore delle bobine', '', (o) => o.copy(A.coilSup));
  tags.add('Scala dei gradi', 'floor alt', (o) => o.copy(A.scale));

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
  function viewPose(id) {
    if (id === 'front') return fitPose(V(0.0001, 0.06, 1).normalize(), box(-0.085, YC - 0.085, -0.01, 0.085, YC + 0.085, 0.01));
    if (id === 'side') return fitPose(V(1, 0.28, 0.12).normalize(), box(-0.09, YC - 0.1, -0.09, 0.09, YC + 0.09, 0.09));
    if (id === 'close') return fitPose(V(0.25, 0.12, 1).normalize(), box(-0.04, YC + TUBE.gunY - 0.01, -0.01, 0.035, YC + TUBE.gunY + 0.105, 0.01));
    return fitPose(V(0.3, 0.32, 1).normalize(), box(-0.6, 0, -0.18, 0.6, 0.4, 0.18));
  }
  function setView(id, instant = false) {
    const v = viewPose(id);
    if (instant) { camera.position.set(...v.pos); stage.controls.target.set(...v.target); stage.controls.update(); } else stage.flyTo(v.pos, v.target);
  }
  function onResize() {
    const w = window.innerWidth, hh = window.innerHeight, r = freeRect();
    stage.resize(w, hh, Math.round((r.x0 + r.x1) / 2 - w / 2), Math.round(hh / 2 - (r.y0 + r.y1) / 2));
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'p') paused = !paused;
    else if (k === 'a') note();
    else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault(); seq = null; const d = k === 'arrowright' ? 1 : -1;
      state.I = Math.max(0, Math.min(3, Math.round((state.I + d * (e.shiftKey ? 0.01 : 0.05)) * 100) / 100)); ui.refresh('I'); plotDirty = true;
    } else if (k === 'arrowup' || k === 'arrowdown') {
      e.preventDefault(); seq = null; const d = k === 'arrowup' ? 1 : -1;
      state.U = Math.max(100, Math.min(300, state.U + d * (e.shiftKey ? 1 : 5))); ui.refresh('U'); plotDirty = true;
    } else if (k >= '1' && k <= '4') setView(VIEWS[Number(k) - 1][0]);
  });

  // ───────────────────────── grafici ─────────────────────────
  function drawPlot() {
    plotDirty = false;
    const ring = (x, y) => ({ x, y, color: 'rgba(0,0,0,0)', r: 9, ring: '#15181c' });
    const D = state.tube && state.alpha < 0.5 ? shownD() : null, I = Math.abs(Ieff());
    if (state.plotKind === 'DI') {
      const xs = [], ys = [];
      for (let i = 0; i <= 80; i++) { const x = 0.4 + (i / 80) * 2.8; xs.push(x); const d = idealD(state.U, x) * 100; ys.push(d < 16 ? d : NaN); }
      const pts = records.map((r) => ({ x: r.I, y: r.D, color: r.U === state.U ? '#e8452c' : '#2c67dc', r: 6 }));
      ui.drawPlot({
        series: [{ x: xs, y: ys, color: '#9aa1ab', width: 2, dash: [7, 6] }],
        points: pts.concat(D !== null ? [ring(I, D)] : []), X0: 0, X1: 3.2, Y0: 0, Y1: 14, xLabel: 'corrente nelle bobine I (A)', yLabel: 'diametro D (cm)',
        legend: [[`U = ${fmt.num(state.U, 0)} V`, '#e8452c'], ['altre', '#2c67dc'], ['campo uniforme', '#9aa1ab']],
      });
    } else if (state.plotKind === 'r2U') {
      const B = Math.abs(B0()), r2 = (U) => (B > 0 ? ((2 * U) / (EM * B * B)) * 1e4 : NaN);
      const pts = records.map((r) => ({ x: r.U, y: (r.D / 2) ** 2, color: Math.abs(r.I - I) < 0.005 ? '#e8452c' : '#2c67dc', r: 6 }));
      const Y1 = Math.max(10, Math.min(40, r2(320) || 0), ...pts.map((p) => p.y)) * 1.08;
      ui.drawPlot({
        series: [{ x: [0, 320], y: [0, r2(320)], color: '#9aa1ab', width: 2, dash: [7, 6] }],
        points: pts.concat(D !== null ? [ring(state.U, (D / 2) ** 2)] : []), X0: 0, X1: 320, Y0: 0, Y1, xLabel: 'tensione U (V)', yLabel: 'raggio al quadrato r² (cm²)',
        legend: [[`I = ${fmt.num(I, 2)} A`, '#e8452c'], ['altre', '#2c67dc'], ['2U / (B² e/m)', '#9aa1ab']],
      });
    } else {
      const n = records.length, mean = n ? records.reduce((s, r) => s + r.em, 0) / n / 1e11 : NaN;
      const pts = records.map((r, i) => ({ x: i + 1, y: r.em / 1e11, color: '#e8452c', r: 6 }));
      const X1 = Math.max(7, n + 1);
      ui.drawPlot({
        series: [{ x: [0, X1], y: [EM / 1e11, EM / 1e11], color: '#9aa1ab', width: 2, dash: [7, 6] }].concat(n ? [{ x: [0.5, n + 0.5], y: [mean, mean], color: '#2c67dc', width: 2 }] : []),
        points: pts, X0: 0, X1, Y0: 1.5, Y1: 2.0, xLabel: 'misura n.', yLabel: 'e/m (10¹¹ C/kg)',
        legend: [['misure', '#e8452c'], [n ? `media ${fmt.num(mean, 3)}` : 'media', '#2c67dc'], ['valore vero 1,759', '#9aa1ab']],
      });
    }
  }

  // ───────────────────────── misure ─────────────────────────
  let eInfo = null;
  function hud() {
    ui.setPause(paused ? 'Riprendi' : 'Pausa');
    const U = state.U, v = speed(U), B = B0(), D = state.tube ? shownD() : null, al = alphaR();
    const em = D !== null && state.alpha < 0.5 && Math.abs(B) > 0 ? emOf(U, B, D) : NaN;
    const mark = D !== null ? TUBE.marks.find((m) => Math.abs(tr.D - m) < 0.0016) : undefined;
    const pitch = Math.abs(B) > 0 && al > 0.005 && al < Math.PI / 2 - 0.005 ? (2 * Math.PI * v * Math.sin(al)) / (EM * Math.abs(B)) : 0;
    const status = !state.tube ? 'tubo spento' : paused ? 'in pausa' : Math.abs(B) < 1e-7 ? 'fascio dritto' : state.alpha > 89.5 ? 'lungo il campo' : state.alpha > 0.5 ? 'elica' : tr.end === 'glass' ? 'sul vetro' : 'cerchio';
    ui.setStatus(status, state.tube && !paused && state.electrons);
    ui.setClock(D !== null ? `${fmt.num(D, 1)} <small>cm</small>` : `— <small>${!state.tube ? '' : tr.end === 'glass' ? 'al vetro' : 'fuori dai segni'}</small>`);
    ui.setSide(`B = ${fmt.num(Math.abs(B) * 1000, 3)} mT`, `v = ${fmt.num(v / 1000, 0)} km/s`);
    ui.drawLorentz({ pts: tr.pts, gunY: TUBE.gunY, R: TUBE.R, marks: TUBE.marks, D: D !== null ? D / 100 : null, Bz: B, U, v, B0: Math.abs(B), em, alpha: al, end: tr.end, e: state.tube && (state.electrons || state.vectors) ? eInfo : null, tube: state.tube, pitch });
    ui.setMetrics([
      { k: 'Tensione', v: `${fmt.num(U, 0)} <small>V</small>`, s: state.tube ? 'sull\'anodo del cannone' : 'tubo spento' },
      { k: 'Bobine', v: `${fmt.num(Math.abs(Ieff()), 2)} <small>A</small>`, s: !state.on ? 'spente' : state.rev ? 'invertite' : 'in serie' },
      { k: 'Campo al centro', v: `${fmt.num(Math.abs(B) * 1000, 3)} <small>mT</small>`, s: Math.abs(B) < 1e-7 ? 'nessun campo' : B > 0 ? 'verso di noi' : 'via da noi' },
      { k: 'Velocità', v: `${fmt.num(v / 1000, 0)} <small>km/s</small>`, s: '√(2eU/m)' },
      { k: 'Diametro', v: D !== null ? `${fmt.num(D, 1)} <small>cm</small>` : '—', s: mark ? `sul segno dei ${fmt.num(mark * 100, 0)} cm` : 'sulla scaletta' },
      { k: 'e/m', p: 2, v: isFinite(em) ? `${fmt.num(em / 1e11, 3)} <small>·10¹¹</small>` : '—', s: 'C/kg, da 8U / (B² D²)' },
    ]);
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0, supTimer = 1;
  const V3 = THREE.Vector3, Bv = [0, 0, 0];
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    if (!paused) { stepSeq(dt); simT += dt; }
    if (pendingView) { setView(pendingView); pendingView = null; }
    update();
    rig.setTube(alphaR(), state.tube);
    const bk = trKey + state.tube;
    if (bk !== beamKey) { beamKey = bk; rig.setBeam(state.tube ? tr : null, 1); }
    rig.screen.visible = state.screen;
    // gli elettroni al rallentatore: 8 cm al secondo lungo il cammino
    const L = tr.s[tr.s.length - 1], us = [];
    if (state.tube && state.electrons) for (let k = 0; k < 7; k++) { const s = (simT * 0.08 + (k * L) / 7) % L; us.push(s / L); }
    rig.setElectrons(state.tube && state.electrons ? tr : null, us);
    // le frecce sul primo elettrone (o a un quarto del cammino)
    eInfo = null;
    if (state.tube && L > 0.005) {
      const u = state.electrons ? us[0] : Math.min(0.25, 0.04 / L * 3), q = rig.pointAt(tr, u);
      const t = new V3(q[3], q[4], q[5]).normalize();
      coilField(q[0], q[1], q[2], Ieff(), Bv);
      const Bw = new V3(...Bv), F = t.clone().cross(Bw).multiplyScalar(-1);   // q = −e
      const fl = F.length(), fdir = fl > 1e-9 ? F.divideScalar(fl) : null;
      eInfo = [q[0], q[1], t.x, t.y, fdir ? fdir.x : 0, fdir ? fdir.y : 0];
      const p = new V3(q[0], q[1] + YC, q[2]);
      rig.setArrow(rig.arrows.v, state.vectors, p, t.clone().multiplyScalar(0.03));
      rig.setArrow(rig.arrows.F, state.vectors && !!fdir, p, fdir ? fdir.clone().multiplyScalar(0.024 * Math.min(1, Math.abs(B0()) / 1e-3 + 0.3)) : null);
    } else { rig.arrows.v.visible = rig.arrows.F.visible = false; }
    const B = B0(), bl = Math.min(0.17, 0.06 + Math.abs(B) * 60);
    rig.setArrow(rig.arrows.B, state.vectors && Math.abs(B) > 1e-7, new V3(0, YC + 0.035, -Math.sign(B) * bl / 2), new V3(0, 0, Math.sign(B) * bl));
    supTimer += dt;
    if (supTimer > 0.3) {
      supTimer = 0;
      const Ia = state.tube ? 0.18 * (state.U / 250) ** 1.5 : 0, Ic = Math.abs(Ieff());
      rig.drawSupply(rig.supplies.tube, { a: state.U, b: Ia, on: state.tube, title: 'ALIMENTATORE PER TUBI  0–300 V', sub: `riscaldatore 6,3 V ${state.tube ? 'acceso' : 'spento'}`, units: ['V', 'mA'], digits: [0, 2], set: state.U / 300 });
      rig.drawSupply(rig.supplies.coil, { a: Ic * 2 * COIL.Rw * 1.04, b: Ic, on: state.on, title: 'ALIMENTATORE  0–20 V  5 A', sub: `bobine in serie${state.rev ? ', cavi scambiati' : ''}`, units: ['V', 'A'], digits: [2, 2], set: state.I / 5 });
    }
    stage.outlined = state.outline ? [rig.tube] : [];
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
  update();
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = { state, ui, stage, rig, THREE, plotView, setView, records: () => records, seq: () => seq, tr: () => tr, idealD, currentFor };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
