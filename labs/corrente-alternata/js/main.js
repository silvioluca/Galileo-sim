// main.js — Corrente continua e alternata: il generatore di funzioni, la lampadina, i LED, l'oscilloscopio
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { Circuit, emf, waveStats, lampGlow, lampR, nominal, LOADS, R_SER, TDIVS, VDIVS } from './circuit.js';
import { Rig } from './rig.js';
import { createUI, fmt, COLORS } from './ui.js';

const state = {
  load: 'lamp', shape: 'sine', on: true, Vdc: 6, A: 12, f: 50, off: 0, mode: 'ac', speed: 1, autoset: true, vdivI: 4, tdivI: 5,
  dots: true, outline: false, labels: true, ambient: 1, quality: 'low', plotKind: 'v',
};
const BASE_STATE = { on: true, Vdc: 6, A: 12, f: 50, off: 0, mode: 'ac', speed: 1, autoset: true, plotKind: 'v' };
// esperimenti classici: [id, titolo, descrizione, impostazioni, passi ({wait: s di tempo vero} · {set}), inquadratura]
const PRESETS = [
  ['dc', 'La corrente continua', 'La lampadina a 12 V costanti: la corrente va sempre da A a B, sempre uguale. L\'ago dell\'amperometro sta fermo a destra, l\'oscilloscopio disegna una riga piatta, il multimetro in V⎓ legge 12 V', { load: 'lamp', shape: 'dc', Vdc: 12, mode: 'dc' }, [], 'board'],
  ['polarity', 'Si scambiano + e −', 'I due LED con la continua: a +6 V si accende il rosso, a −6 V il verde. Ogni LED lascia passare la corrente in un verso solo; l\'ago va dall\'altra parte dello zero', { load: 'led', shape: 'dc', Vdc: 6, mode: 'dc' }, [{ wait: 4 }, { set: { Vdc: -6 } }, { wait: 4 }, { set: { Vdc: 6 } }, { wait: 4 }, { set: { Vdc: -6 } }], 'board'],
  ['slow', 'L\'alternata, lentissima', 'Una sinusoide da mezzo hertz: un giro ogni due secondi. I LED si accendono a turno, l\'ago va avanti e indietro, il multimetro in V⎓ insegue la tensione senza farcela', { load: 'led', shape: 'sine', A: 8, f: 0.5, mode: 'dc' }, [], 'board'],
  ['faster', 'Sempre più veloce', 'La stessa sinusoide da 1 Hz a 50 Hz. Sopra una decina di hertz l\'ago non ce la fa più a seguire e resta sullo zero; verso i 50 Hz l\'occhio non distingue più i due LED che si alternano e li vede accesi insieme', { load: 'led', shape: 'sine', A: 8, f: 1 }, [{ wait: 5 }, { set: { f: 3 } }, { wait: 4 }, { set: { f: 10 } }, { wait: 4 }, { set: { f: 25 } }, { wait: 4 }, { set: { f: 50 } }], 'board'],
  ['slowmo', 'Al rallentatore', 'A 50 Hz i due LED sembrano accesi insieme. Rallentando il tempo cento volte si vede che si alternano: la corrente va e viene, i puntini avanti e indietro di pochi millimetri', { load: 'led', shape: 'sine', A: 8, f: 50 }, [{ wait: 4 }, { set: { speed: 0.01 } }], 'board'],
  ['rms', 'Il valore efficace', 'La lampadina con 8,49 V continui, poi con un\'alternata da 12 V di picco: brilla uguale. 12 / √2 = 8,49 V è il valore efficace, quello che conta per scaldare. Poi 12 V continui: più luce', { load: 'lamp', shape: 'dc', Vdc: 8.49, mode: 'ac' }, [{ wait: 6 }, { set: { shape: 'sine', A: 12, f: 50 } }, { wait: 6 }, { set: { shape: 'dc', Vdc: 12 } }, { wait: 5 }, { set: { shape: 'sine' } }], 'board'],
  ['meter', 'Il multimetro: V⎓ e V~', 'Sul resistore 10 V di picco a 50 Hz. In V⎓ il multimetro legge zero: la media di una sinusoide. In V~ legge 7,07 V, il valore efficace. Con un offset di 3 V la V⎓ legge 3 e la V~ non cambia', { load: 'res', shape: 'sine', A: 10, f: 50, mode: 'dc' }, [{ wait: 5 }, { set: { mode: 'ac' } }, { wait: 5 }, { set: { off: 3 } }, { wait: 4 }, { set: { mode: 'dc' } }], 'meters'],
  ['flicker', 'La lampadina sfarfalla', 'Con 2 Hz la lampadina si accende e si spegne due volte per periodo: la potenza va a zero a ogni passaggio per lo zero. Salendo a 50 Hz il filamento non fa più in tempo a raffreddarsi', { load: 'lamp', shape: 'sine', A: 12, f: 2, plotKind: 'luce' }, [{ wait: 6 }, { set: { f: 5 } }, { wait: 5 }, { set: { f: 10 } }, { wait: 5 }, { set: { f: 25 } }, { wait: 5 }, { set: { f: 50 } }], 'board'],
  ['shapes', 'Tre forme, lo stesso picco', 'Sinusoide, onda quadra e triangolo, tutte da 10 V di picco. Il valore efficace no: 7,07 V, 10 V, 5,77 V. L\'onda quadra scalda di più, il triangolo di meno', { load: 'res', shape: 'sine', A: 10, f: 50, mode: 'ac' }, [{ wait: 5 }, { set: { shape: 'square' } }, { wait: 5 }, { set: { shape: 'tri' } }, { wait: 5 }, { set: { shape: 'sine' } }], 'scope'],
  ['scope', 'Leggere l\'oscilloscopio', 'Il periodo si conta in divisioni orizzontali, l\'ampiezza in divisioni verticali. 50 Hz: 4 divisioni da 5 ms, T = 20 ms. Poi 200 Hz e 1 kHz: la regolazione automatica cambia il tempo per divisione', { load: 'res', shape: 'sine', A: 12, f: 50, mode: 'ac' }, [{ wait: 6 }, { set: { f: 200 } }, { wait: 6 }, { set: { f: 1000 } }], 'scope'],
];
const VIEWS = () => [['overview', 'Panoramica'], ['board', 'La basetta'], ['scope', 'L\'oscilloscopio'], ['meters', 'Gli strumenti']];
const KINDS = () => (state.load === 'lamp' ? [['v', 'Tensione'], ['i', 'Corrente'], ['p', 'Potenza'], ['luce', 'Luce']] : state.load === 'led' ? [['v', 'Tensione'], ['i', 'Corrente'], ['luce', 'Luce']] : [['v', 'Tensione'], ['i', 'Corrente'], ['p', 'Potenza']]);

/** Lettura di un multimetro a 3½ cifre con portata automatica: un po' di sfarfallio sull'ultima cifra. */
function readV(v, noise = true) {
  const a = Math.abs(v), [k, d, unit, range] = a < 0.19995 ? [1000, 1, 'mV', '200 mV'] : a < 1.9995 ? [1, 3, 'V', '2 V'] : a < 19.995 ? [1, 2, 'V', '20 V'] : [1, 1, 'V', '200 V'];
  const res = 10 ** -d, x = v * k + (noise && a * k > res ? (Math.random() + Math.random() - 1) * 0.5 * res : 0), q = Math.round(x / res) * res;
  return { txt: (Math.abs(q) < res / 2 ? 0 : q).toFixed(d), unit, range, val: q / k };
}
const vText = (r) => `${r.txt.replace('.', ',').replace('-', '−')} ${r.unit}`;

// ───────────────────────── i campioni per l'oscilloscopio e i grafici ─────────────────────────
class Ring {
  constructor(n) { this.n = n; this.t = new Float64Array(n); this.v = new Float32Array(n); this.i = new Float32Array(n); this.a = new Float32Array(n); this.b = new Float32Array(n); this.k = 0; this.len = 0; }
  push(t, v, i, a, b) { const k = this.k; this.t[k] = t; this.v[k] = v; this.i[k] = i; this.a[k] = a; this.b[k] = b; this.k = (k + 1) % this.n; if (this.len < this.n) this.len++; }
  idx(j) { return (this.k - this.len + j + this.n) % this.n; }   // j = 0 il più vecchio
  span() { return this.len < 2 ? 0 : this.t[this.idx(this.len - 1)] - this.t[this.idx(0)]; }
  clear() { this.k = 0; this.len = 0; }
}

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-1.1, 2.6, 1.7], keyTarget: [0, 0, 0], shadowBox: [-0.8, 0.8, 0.6, -0.6], shadowFar: 6, fog: [5, 40] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  stage.controls.maxDistance = 4;
  stage.controls.minDistance = 0.03;
  const rig = new Rig();
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));

  // ───────────────────────── il circuito ─────────────────────────
  const cir = new Circuit();
  const fine = new Ring(24000), coarse = new Ring(24000);
  let simT = 0, lastCoarse = -Infinity, paths = null, flowsDef = [], phases = [], held = false, wiredFs = null;
  let eye = { glow: 0, red: 0, green: 0 }, heat = 0;
  const src = () => ({ shape: state.shape, Vdc: state.Vdc, A: state.A, f: state.f, off: state.off });
  const E = (t) => (state.on ? emf(src(), t) : 0);
  function setLoad(k) {
    state.load = k; cir.setLoad(k); heat = 0;
    if (wiredFs !== cir.fs) { wiredFs = cir.fs; paths = rig.wireUp(cir.fs); }
    const inner = rig.setLoad(k);
    const W = (pts) => pts.map((p) => rig.boardToWorld(p));
    const pick = { all: (i) => i, pos: (i) => Math.max(0, i), neg: (i) => Math.min(0, i) };
    flowsDef = [
      { key: 'g1', pts: paths.genToAmm, big: true, f: pick.all },
      { key: 'g2', pts: paths.ammToA, big: true, f: pick.all },
      ...inner.map((x) => ({ key: x.key, pts: W(x.pts), big: false, f: pick[x.sel], sel: x.sel })),
      { key: 'g3', pts: paths.bToGen, big: true, f: pick.all },
    ];
    rig.setFlows(flowsDef);
    phases = flowsDef.map(() => Math.random() * 0.01);
    if (!KINDS().some((x) => x[0] === state.plotKind)) state.plotKind = 'v';
    ui?.refresh('load'); ui?.sync();
  }
  /** Avanza il circuito di sdt secondi; restituisce gli integrali della corrente e della luce, per i puntini e per l'occhio. */
  function stepPhysics(sdt) {
    const acc = { all: 0, pos: 0, neg: 0, glow: 0, red: 0, green: 0, h: 0 };
    if (sdt <= 0) return acc;
    const hmax = Math.min(2.5e-4, state.shape === 'dc' ? 2.5e-4 : 1 / (state.f * 80));
    const n = Math.min(6000, Math.ceil(sdt / hmax)), h = sdt / n;
    for (let k = 0; k < n; k++) {
      simT += h;
      const { v, i } = cir.step(h, E(simT));
      acc.all += i * h; acc.pos += Math.max(0, i) * h; acc.neg += Math.min(0, i) * h;
      const g = state.load === 'lamp' ? lampGlow(cir.T) : 0;
      acc.glow += g * h; acc.red += cir.red * h; acc.green += cir.green * h;
      const la = state.load === 'lamp' ? g : cir.red, lb = state.load === 'lamp' ? cir.T : cir.green;
      fine.push(simT, v, i, la, lb);
      if (simT - lastCoarse >= 0.002) { lastCoarse = simT; coarse.push(simT, v, i, la, lb); }
    }
    acc.h = sdt;
    return acc;
  }

  // ───────────────────────── l'oscilloscopio ─────────────────────────
  let scopeShot = null;
  function autoset() {
    const s = waveStats(src()), pk = Math.max(Math.abs(s.max), Math.abs(s.min), 0.1);
    const vd = VDIVS.find((x) => x >= pk / 3.6) ?? VDIVS[VDIVS.length - 1];
    const td = state.shape === 'dc' ? 0.005 : TDIVS.find((x) => x >= 2 / (10 * state.f) - 1e-12) ?? TDIVS[TDIVS.length - 1];
    const vi = VDIVS.indexOf(vd), ti = TDIVS.indexOf(td);
    if (vi !== state.vdivI || ti !== state.tdivI) { state.vdivI = vi; state.tdivI = ti; ui.refresh('vdivI'); ui.refresh('tdivI'); }
  }
  /** Il tratto da mostrare: con il trigger sul fronte che sale (alla media della forma d'onda) o, se lento, a scorrimento. */
  function capture() {
    const tdiv = TDIVS[state.tdivI], vdiv = VDIVS[state.vdivI], Wd = 10 * tdiv, roll = tdiv >= 0.2;
    const buf = fine.span() > 2.2 * Wd ? fine : coarse;
    const now = simT, level = state.on && state.shape !== 'dc' ? waveStats(src()).mean * 0.98 : null;
    let tA = now - Wd, tc = null, tc2 = null;
    if (!roll && level != null) {
      // cerca all'indietro l'ultimo fronte che sale con abbastanza traccia dopo
      for (let j = buf.len - 1; j > 0; j--) {
        const a = buf.idx(j - 1), b = buf.idx(j), tb = buf.t[b];
        if (now - tb > 4 * Wd + 2 / Math.max(0.05, state.f)) break;
        if (buf.v[a] < level && buf.v[b] >= level) {
          const t = buf.t[a] + ((level - buf.v[a]) / (buf.v[b] - buf.v[a] || 1)) * (tb - buf.t[a]);
          if (tc == null) { if (t + 0.9 * Wd <= now) tc = t; } else { tc2 = t; break; }
        }
      }
      if (tc != null) tA = tc - 0.1 * Wd;
    }
    const tB = tA + Wd, xs = [], ys = [], is = [], la = [], lb = [], ts = [];
    const at = (t) => { let lo = 0, hi = buf.len - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (buf.t[buf.idx(m)] < t) lo = m + 1; else hi = m - 1; } return Math.max(0, lo - 1); };
    const j0 = at(tA);
    let cnt = 0; for (let j = j0; j < buf.len && buf.t[buf.idx(j)] <= tB; j++) cnt++;
    const stride = Math.max(1, Math.floor(cnt / 1400));
    for (let j = j0; j < buf.len; j += stride) {
      const q = buf.idx(j), t = buf.t[q];
      if (t > tB) break;
      xs.push((t - tA) / Wd); ts.push(t - tA); ys.push(buf.v[q]); is.push(buf.i[q]); la.push(buf.a[q]); lb.push(buf.b[q]);
    }
    // le misure dell'oscilloscopio, su un periodo intero se c'è
    let vmin = Infinity, vmax = -Infinity, s1 = 0, s2 = 0, sI2 = 0, sP = 0, n = 0;
    const t0 = tc2 != null ? tc2 : tA, t1 = tc2 != null ? tc : tB;
    for (let j = at(t0); j < buf.len; j++) {
      const q = buf.idx(j), t = buf.t[q];
      if (t < t0) continue; if (t > t1) break;
      const v = buf.v[q], i = buf.i[q];
      vmin = Math.min(vmin, v); vmax = Math.max(vmax, v); s1 += v; s2 += v * v; sI2 += i * i; sP += v * i; n++;
    }
    if (!n) { vmin = vmax = 0; n = 1; }
    const meas = { vpp: vmax - vmin, vmax, vmin, vmean: s1 / n, vrms: Math.sqrt(s2 / n), irms: Math.sqrt(sI2 / n), P: sP / n, f: tc2 != null ? 1 / (tc - tc2) : null };
    return { x: xs, y: ys, i: is, a: la, b: lb, t: ts, vdiv, tdiv, roll, Wd, trig: level, meas, run: !held && !paused };
  }

  // ───────────────────────── esperimenti classici ─────────────────────────
  let paused = false, seq = null, pendingView = null;
  function applySet(o) {
    for (const [k, v] of Object.entries(o)) { if (k === 'load') { if (v !== state.load) setLoad(v); } else state[k] = v; }
    ui.refresh(); ui.sync();
  }
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!st) { seq = null; return; }
    if (!seq.started) { seq.started = true; seq.t = 0; seq.need = st.wait || 0; if (st.set) applySet(st.set); }
    seq.t += dt;
    if (seq.t >= seq.need - 1e-9) { seq.i++; seq.started = false; }
    if (seq.i >= seq.list.length) seq = null;
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const shown = { dmm: readV(0) };
  let ui = null;
  ui = createUI(state, {
    presets: PRESETS, views: VIEWS, kinds: KINDS, VDIVS, TDIVS,
    text: {
      Vdc: () => `${fmt.num(state.Vdc, 2).replace('-', '−')} V`,
      A: () => `${fmt.num(state.A, 2)} V`,
      f: () => `${fmt.hz(state.f)} · T = ${fmt.secs(1 / state.f)}`,
      off: () => `${state.off > 0 ? '+' : ''}${fmt.num(state.off, 2).replace('-', '−')} V`,
      vdiv: () => `${fmt.volt(VDIVS[state.vdivI])}/div`,
      tdiv: () => `${fmt.secs(TDIVS[state.tdivI])}/div`,
    },
  }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        seq = null; paused = false; held = false;
        Object.assign(state, BASE_STATE);
        const { load, ...rest } = p[3];
        Object.assign(state, rest);
        if (load !== state.load) setLoad(load); else { cir.setLoad(load); }
        ui.refresh(); ui.sync();
        seq = { list: p[4], i: 0, started: false };
        pendingView = p[5];
        break;
      }
      case 'view': setView(arg); break;
      case 'load': seq = null; setLoad(state.load); break;
      case 'shape': seq = null; ui.sync(); break;
      case 'on': case 'Vdc': case 'A': case 'fl': case 'off': case 'mode': case 'speed': seq = null; break;
      case 'autoset': ui.refresh('vdivI'); ui.refresh('tdivI'); break;
      case 'vdivI': case 'tdivI': break;
      case 'pause': paused = !paused; break;
      case 'hold': held = !held; break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'ambient': stage.setAmbient(0.04 + 0.96 * state.ambient); break;
      case 'plotKind': ui.sync(); break;
      default: break;
    }
  });

  // ───────────────────────── etichette ─────────────────────────
  let A = rig.anchors();
  tags.add('Generatore di funzioni', '', (o) => o.copy(A.gen));
  tags.add('Oscilloscopio', '', (o) => o.copy(A.scope));
  tags.add('Amperometro a zero centrale', '', (o) => o.copy(A.amm));
  tags.add('Multimetro · ai capi di A e B', '', (o) => o.copy(A.dmm));
  tags.add('Basetta · morsetti A e B', 'floor', (o) => o.copy(A.board), () => camera.position.distanceTo(stage.controls.target) > 0.45);
  const near = () => camera.position.distanceTo(stage.controls.target) < 0.42;
  tags.add('Sonda · CH1', 'nocase', (o) => o.copy(A.probe), near);
  const tagLoad = tags.add('', 'nocase', (o) => o.copy(rig.boardToWorld(rig.top)), near);

  // ───────────────────────── inquadrature ─────────────────────────
  const DEG = Math.PI / 180;
  const Vv = (x, y, z) => new THREE.Vector3(x, y, z);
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
  const box = (x0, y0, z0, x1, y1, z1) => { const o = []; for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) o.push(Vv(x, y, z)); return o; };
  function viewPose(id) {
    if (id === 'board') return fitPose(Vv(0.05, 0.8, 1).normalize(), box(-0.085, 0, 0.045, 0.145, 0.1, 0.16));
    if (id === 'scope') return fitPose(Vv(0.03, 0.42, 1).normalize(), box(-0.165, 0.02, -0.236, 0.165, 0.19, -0.236));
    if (id === 'meters') return fitPose(Vv(0.02, 0.75, 1).normalize(), box(-0.3, 0, -0.12, 0.38, 0.14, 0.15));
    return fitPose(Vv(0.14, 0.5, 1).normalize(), box(-0.56, 0, -0.44, 0.38, 0.19, 0.16));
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

  // ───────────────────────── i tasti del generatore e la ghiera del multimetro, con il puntatore ─────────────────────────
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let moveEv = null, down = null;
  function pickAt(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const objs = [...Object.values(rig.genKeys), rig.dmm.knob];
    const hit = raycaster.intersectObjects(objs, true)[0];
    if (!hit) return null;
    for (const [k, m] of Object.entries(rig.genKeys)) if (hit.object === m) return { kind: 'shape', v: k };
    return { kind: 'mode' };
  }
  canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
    down = null;
    if (moved >= 6 || dt >= 600) return;
    const p = pickAt(e);
    if (!p) return;
    seq = null;
    if (p.kind === 'shape') { state.shape = p.v; ui.refresh('shape'); ui.sync(); } else { state.mode = state.mode === 'dc' ? 'ac' : 'dc'; ui.refresh('mode'); }
  });
  canvas.addEventListener('pointermove', (e) => { moveEv = e.buttons === 0 ? e : null; });
  canvas.addEventListener('pointerleave', () => { moveEv = null; canvas.classList.remove('pick'); });
  function stepHover() { if (!moveEv) return; canvas.classList.toggle('pick', !!pickAt(moveEv)); moveEv = null; }

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { if (!(e.target instanceof HTMLButtonElement)) { e.preventDefault(); seq = null; state.on = !state.on; ui.refresh('on'); } }
    else if (k === 'p') paused = !paused;
    else if (k === 'm') { seq = null; state.mode = state.mode === 'dc' ? 'ac' : 'dc'; ui.refresh('mode'); }
    else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault(); seq = null;
      const s = k === 'arrowright' ? 1 : -1;
      if (state.shape === 'dc') { state.Vdc = Math.max(-12, Math.min(12, Math.round((state.Vdc + s * (e.shiftKey ? 1 : 0.1)) * 100) / 100)); ui.refresh('Vdc'); }
      else { state.f = Math.max(0.1, Math.min(1000, Number((state.f * (e.shiftKey ? 2 : 1.1) ** s).toPrecision(state.f < 1 ? 2 : 3)))); ui.refresh('fl'); }
    } else if (k === 'arrowup' || k === 'arrowdown') {
      if (state.shape === 'dc') return;
      e.preventDefault(); seq = null;
      state.A = Math.max(0, Math.min(12, Math.round((state.A + (k === 'arrowup' ? 1 : -1) * (e.shiftKey ? 1 : 0.1)) * 100) / 100)); ui.refresh('A');
    } else if (k >= '1' && k <= '4') setView(VIEWS()[Number(k) - 1][0]);
  });

  // ───────────────────────── grafici ─────────────────────────
  function drawPlot() {
    const sh = scopeShot;
    if (!sh || sh.x.length < 2) { ui.drawPlot({ empty: 'aspetta un istante…' }); return; }
    const kind = state.plotKind, Wd = sh.Wd, inMs = Wd < 2, xk = inMs ? 1000 : 1;
    const xs = sh.t.map((t) => t * xk), xLabel = `tempo (${inMs ? 'ms' : 's'})`, m = sh.meas, st = waveStats(src());
    const notes = [], guides = [], X1 = Wd * xk;
    const hline = (y, color, dash, text, dy = -14) => { guides.push({ x0: 0, y0: y, x1: X1, y1: y, color, dash, width: 2 }); if (text) notes.push({ x: X1, y, text, color, align: 'right', dx: -6, dy }); };
    if (kind === 'v' || kind === 'i') {
      const isV = kind === 'v', k = isV ? 1 : 1000, ys = isV ? sh.y : sh.i.map((v) => v * 1000);
      const peak = isV ? Math.max(Math.abs(m.vmax), Math.abs(m.vmin)) : Math.max(...ys.map(Math.abs)) / 1000;
      const lim = Math.max(isV ? 1 : 5, peak * k * 1.22);
      if (state.on && state.shape !== 'dc') {
        const rms = isV ? m.vrms : m.irms;
        hline(Math.max(...ys), COLORS.peak, [3, 5], `picco ${isV ? fmt.volt(Math.max(...ys)) : `${fmt.sig(Math.max(...ys))} mA`}`, -14);
        hline(rms * k, COLORS.rms, [9, 6], `efficace ${isV ? fmt.volt(rms) : fmt.amp(rms)}`, 16);
        if (Math.abs(st.mean) < 0.05) hline(-rms * k, COLORS.rms, [9, 6], null);
      }
      ui.drawPlot({
        series: [{ x: xs, y: ys, color: isV ? COLORS.v : COLORS.i, width: 3 }], guides, notes,
        X0: 0, X1, Y0: -lim, Y1: lim, xLabel, yLabel: isV ? 'tensione su A e B (V)' : 'corrente (mA)',
        legend: [[isV ? 'v' : 'i', isV ? COLORS.v : COLORS.i]],
      });
    } else if (kind === 'p') {
      const ys = sh.y.map((v, j) => v * sh.i[j]), top = Math.max(0.05, ...ys) * 1.25;
      hline(m.P, COLORS.rms, [9, 6], `media ${fmt.watt(m.P)}`, -14);
      ui.drawPlot({ series: [{ x: xs, y: ys, color: COLORS.p, width: 3, fill: 'rgba(217,138,28,0.14)' }], guides, notes, X0: 0, X1, Y0: Math.min(0, ...ys) * 1.2, Y1: top, xLabel, yLabel: 'potenza p = v · i (W)', legend: [['p', COLORS.p]] });
    } else {
      if (state.load === 'lamp') {
        const ys = sh.a.map((g) => g * 100), Ts = sh.b, Tm = Ts.reduce((s, x) => s + x, 0) / Math.max(1, Ts.length);
        const lo = Math.min(...ys), hi = Math.max(...ys);
        notes.push({ x: X1, y: 112, text: `filamento ${Math.round(Math.min(...Ts))}–${Math.round(Math.max(...Ts))} K`, color: COLORS.T, align: 'right', dx: -6 });
        if (hi > 1) hline((lo + hi) / 2, 'rgba(18,21,26,0.3)', [4, 5], hi - lo > 3 ? `sfarfalla: ${Math.round(lo)}–${Math.round(hi)} %` : 'luce ferma', 16);
        ui.drawPlot({ series: [{ x: xs, y: ys, color: COLORS.T, width: 3, fill: 'rgba(217,96,28,0.12)' }], guides, notes, X0: 0, X1, Y0: 0, Y1: 125, xLabel, yLabel: `luce della lampadina (%) · in media ${Math.round(Tm)} K` });
      } else {
        ui.drawPlot({ series: [{ x: xs, y: sh.a.map((g) => g * 100), color: COLORS.red, width: 3, fill: 'rgba(212,42,28,0.12)' }, { x: xs, y: sh.b.map((g) => g * 100), color: COLORS.green, width: 3, fill: 'rgba(31,158,74,0.12)' }], guides, notes, X0: 0, X1, Y0: 0, Y1: 140, xLabel, yLabel: 'luce dei LED (%)', legend: [['rosso', COLORS.red], ['verde', COLORS.green]] });
      }
    }
  }

  // ───────────────────────── misure ─────────────────────────
  let readTimer = 1, dmmVal = 0;
  function hud() {
    ui.setPause(paused ? 'Riprendi' : 'Pausa');
    ui.setHold(held);
    const st = waveStats(src()), sh = scopeShot, m = sh?.meas, Iref = LOADS[state.load].Iref;
    const ac = state.shape !== 'dc';
    const what = !state.on ? 'uscita spenta' : !ac ? 'corrente continua' : `alternata · ${fmt.hz(state.f)}`;
    ui.setStatus(paused ? 'in pausa' : what, !paused && state.on, !state.on);
    const slow = state.speed < 1 ? ` · tempo ÷ ${Math.round(1 / state.speed)}` : '';
    if (!ac) ui.setClock(`${fmt.num(state.on ? state.Vdc : 0, 2).replace('-', '−')} <small>V continui</small>`);
    else ui.setClock(fmt.hz(state.f).replace(/ (k?Hz)$/, ' <small>$1</small>'));
    ui.setSide(`${ac ? `T = ${fmt.secs(1 / state.f)} · ` : ''}picco ${fmt.volt(m ? Math.max(Math.abs(m.vmax), Math.abs(m.vmin)) : 0)}`, `efficace ${fmt.volt(m ? m.vrms : 0)}${slow}`);
    const eNow = state.on ? emf(src(), simT) : 0;
    ui.drawSchema({ shape: state.shape, on: state.on, load: state.load, e: eNow, v: cir.v, i: cir.i, Iref, red: eye.red, green: eye.green, glow: eye.glow, mode: state.mode, dmmTxt: vText(shown.dmm) });
    const R = nominal(state.load).R, Rhot = state.load === 'lamp' ? lampR(cir.T) : R;
    ui.setSolution({ shape: state.shape, on: state.on, Vdc: state.Vdc, A: state.A, f: state.f, off: state.off, stats: st, load: state.load, R: state.load === 'lamp' ? Rhot : R, Rhot, r: R_SER, vLoad: cir.v, P: m ? m.P : 0 });
    if (state.load === 'led') ui.setBuild(`Il rosso conduce quando A è positivo rispetto a B, il verde quando è negativo. Clic sui tasti del generatore per cambiare forma, sulla ghiera del multimetro per V⎓ e V~.`);
    else ui.setBuild(`Sulla basetta: ${LOADS[state.load].long}. Clic sui tasti del generatore per cambiare forma, sulla ghiera del multimetro per V⎓ e V~ (o M).`);
    const pk = m ? Math.max(Math.abs(m.vmax), Math.abs(m.vmin)) : 0;
    const k = { sine: '/√2', square: '', tri: '/√3' }[state.shape];
    const light = state.load === 'lamp' ? `luce ${Math.round(Math.min(1.6, eye.glow) * 100)} % · ${Math.round(cir.T)} K` : state.load === 'led' ? `rosso ${Math.round(Math.min(1, eye.red) * 100)} % · verde ${Math.round(Math.min(1, eye.green) * 100)} %` : 'scalda il resistore';
    const sm = (s) => s.replace(/ (mV|V|mA|A|mW|W|Hz|kHz|ms|s|µs)$/, ' <small>$1</small>');
    ui.setMetrics([
      { k: 'Frequenza', v: ac ? sm(fmt.hz(state.f)) : '0 <small>Hz</small>', s: ac ? `periodo T = 1/f = ${fmt.secs(1 / state.f)}` : 'continua: non cambia mai' },
      { k: 'Tensione di picco', v: sm(fmt.volt(pk)), s: m ? `da picco a picco ${fmt.volt(m.vpp)}` : '' },
      { k: 'Valore efficace', v: sm(fmt.volt(m ? m.vrms : 0)), s: ac && state.on ? `V₀${k} = ${fmt.volt(st.acRms)} a vuoto` : 'in continua: la tensione stessa' },
      { k: 'Multimetro', p: 2, v: sm(vText(shown.dmm)), s: state.mode === 'dc' ? 'in V⎓: la media della tensione' : 'in V~: l\'efficace della parte alternata' },
      { k: 'Corrente efficace', p: 3, v: sm(fmt.amp(m ? m.irms : 0)), s: `l'ago segna la media: ${fmt.amp(cir.th)}` },
      { k: 'Potenza media', p: 2, v: sm(fmt.watt(Math.abs(m ? m.P : 0))), s: light },
    ]);
    tags.setText(tagLoad, { lamp: 'Lampadina · 12 V 1,2 W', led: 'LED rosso e verde · 470 Ω', res: 'Resistore · 100 Ω 5 W' }[state.load]);
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0, scopeTimer = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    if (!paused) stepSeq(dt);
    const sdt = paused ? 0 : dt * state.speed;
    const acc = stepPhysics(sdt);
    if (pendingView) { setView(pendingView); pendingView = null; }
    // l'occhio: vede la media della luce in questo fotogramma, con la sua persistenza (qualche centesimo di secondo)
    if (acc.h > 0) {
      const ke = Math.min(1, dt / 0.03);
      eye.glow += (acc.glow / acc.h - eye.glow) * ke; eye.red += (acc.red / acc.h - eye.red) * ke; eye.green += (acc.green / acc.h - eye.green) * ke;
      const Pnow = Math.abs(cir.v * cir.i);
      heat += (Pnow / 5 - heat) * Math.min(1, sdt / 8);
      // i puntini: spostamento proporzionale alla carica passata, visto al ritmo del tempo vero
      flowsDef.forEach((f, j) => {
        const q = f.sel === 'pos' ? acc.pos : f.sel === 'neg' ? acc.neg : acc.all;
        phases[j] += ((f.big ? 0.05 : 0.014) / LOADS[state.load].Iref) * (q / state.speed);
      });
    }
    rig.showLoad({ T: cir.T, glow: eye.glow, red: eye.red, green: eye.green, heat });
    rig.setNeedle(cir.th, cir.fs);
    // il multimetro: tre letture al secondo
    readTimer += dt;
    if (readTimer > 0.33) {
      readTimer = 0;
      dmmVal = state.mode === 'dc' ? cir.dmmDC() : cir.dmmAC();
      shown.dmm = readV(dmmVal);
      rig.drawMeter(rig.dmm, { ...shown.dmm, mode: state.mode });
    }
    rig.drawGen({ shape: state.shape, f: state.f, A: state.A, off: state.off, Vdc: state.Vdc, on: state.on });
    // l'oscilloscopio: una trentina di volte al secondo
    if (state.autoset) autoset();
    scopeTimer += dt;
    if (scopeTimer > 0.033 || !scopeShot) {
      scopeTimer = 0;
      if (!held || !scopeShot) scopeShot = capture();
      rig.drawScope({ ...scopeShot, run: !held && !paused });
    }
    stepHover();
    const Iref = LOADS[state.load].Iref;
    rig.drawDots(state.dots, flowsDef.map((f, j) => (Math.abs(cir.i) > Iref * 0.004 || state.speed < 1 || (state.shape !== 'dc' && state.on) ? phases[j] : null)));
    stage.outlined = state.outline ? [rig.modG] : [];
    stage.update(dt);
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.08) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  stage.setAmbient(0.04 + 0.96 * state.ambient);
  setLoad(state.load);
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  A = rig.anchors();
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = {
    state, ui, stage, rig, cir, THREE, plotView, setView, setPaused: (v) => { paused = v; }, simT: () => simT, shot: () => scopeShot, eye: () => eye, seq: () => seq, shown: () => shown,
    preset: (id) => { const b = [...document.querySelectorAll('#presets .btn')].find((x) => x.dataset.id === id); b?.click(); },
  };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
