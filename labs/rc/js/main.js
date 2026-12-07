// main.js — Il circuito RC: la carica e la scarica del condensatore, sulla basetta
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { PARTS, hole, stripPoint, colX, newResistor, newCap, params, stepV, currentOf, fitTau, METER } from './circuit.js';
import { Rig, KIT, BB_Y } from './rig.js';
import { createUI, fmt, COLORS } from './ui.js';

const state = {
  sw: 'open', R: 10000, C: 1000, on: true, Vset: 10, speed: 5, auto: false, half: 5, ideal: false, dots: true, outline: false, labels: true,
  ambient: 1, quality: 'low', plotKind: 'v',
};
const BASE = { on: true, Vset: 10, speed: 5, auto: false, half: 5, ideal: false, plotKind: 'v' };
// passi: {sw} · {vc: tensione del condensatore, per partire carichi o scarichi} · {wait: s} · {tau: k (k volte τ)} · {note} · {set}
const notes = (n, every) => Array.from({ length: n }, () => [{ tau: every }, { note: true }]).flat();
// esperimenti classici: [id, titolo, descrizione, impostazioni, passi, inquadratura]
const PRESETS = [
  ['charge', 'La carica', '10 kΩ e 1000 µF a 10 V: τ = RC = 10 s. Dopo un τ il condensatore è al 63 % della tensione dell\'alimentatore, dopo cinque al 99 %. La corrente parte da V/R = 1 mA e cala con lo stesso ritmo', { R: 10000, C: 1000, Vset: 10, speed: 5 }, [{ vc: 0 }, { sw: 'charge' }, { note: true }, ...notes(10, 0.5)], 'close'],
  ['discharge', 'La scarica', 'Il condensatore carico a 10 V si scarica sul resistore da 10 kΩ: dopo un τ resta il 37 %, dopo due il 13,5 %. La corrente cambia verso: l\'amperometro la segna negativa', { R: 10000, C: 1000, Vset: 10, speed: 5 }, [{ vc: 10 }, { sw: 'discharge' }, { note: true }, ...notes(10, 0.5)], 'close'],
  ['half', 'Il tempo di dimezzamento', 'Ogni τ · ln 2 = 6,9 s la tensione si dimezza: 10, 5, 2,5, 1,25 V… In teoria non arriva mai a zero; in pratica dopo cinque τ è scarico', { R: 10000, C: 1000, Vset: 10, speed: 5 }, [{ vc: 10 }, { sw: 'discharge' }, { note: true }, ...notes(6, Math.LN2)], 'close'],
  ['moreR', 'Più resistenza, più lenta', 'Lo stesso condensatore da 1000 µF caricato attraverso 4,7 kΩ, 10 kΩ e 22 kΩ: τ = 4,7, 10 e 22 s. Più resistenza, meno corrente: la carica arriva uguale, ma ci mette di più', { R: 4700, C: 1000, Vset: 10, speed: 20 }, [{ vc: 0 }, { sw: 'charge' }, { tau: 5 }, { sw: 'discharge' }, { tau: 5 }, { set: { R: 10000 } }, { sw: 'charge' }, { tau: 5 }, { sw: 'discharge' }, { tau: 5 }, { set: { R: 22000 } }, { sw: 'charge' }, { tau: 5 }], 'close'],
  ['moreC', 'Più capacità, più carica', 'Con 10 kΩ, condensatori da 470, 1000 e 2200 µF: τ = 4,7, 10 e 22 s. Alla stessa tensione la carica Q = CV è più grande, e ci vuole più tempo per portarla', { R: 10000, C: 470, Vset: 10, speed: 20 }, [{ vc: 0 }, { sw: 'charge' }, { tau: 5 }, { set: { C: 1000 } }, { sw: 'charge' }, { tau: 5 }, { set: { C: 2200 } }, { sw: 'charge' }, { tau: 5 }], 'close'],
  ['square', 'Un\'onda quadra', 'Il deviatore scatta da solo: carica, scarica, carica… Ogni 5 τ il condensatore fa in tempo a caricarsi e scaricarsi tutto; poi ogni τ, e la tensione oscilla attorno a metà', { R: 1000, C: 1000, Vset: 10, speed: 1, auto: true, half: 5 }, [{ vc: 0 }, { sw: 'charge' }, { wait: 30 }, { set: { half: 1 } }], 'close'],
  ['meter', 'Il voltmetro non è infinito', '100 kΩ e 100 µF: τ = 10 s. Ai capi del condensatore il voltmetro da 10 MΩ e la piccola perdita dell\'elettrolitico rubano un po\' di corrente: la tensione si ferma sotto i 10 V. Poi gli strumenti ideali: arriva a 10', { R: 100000, C: 100, Vset: 10, speed: 5 }, [{ vc: 0 }, { sw: 'charge' }, { tau: 7 }, { note: true }, { set: { ideal: true } }, { tau: 4 }, { note: true }], 'close'],
];
const VIEWS = () => [['overview', 'Panoramica'], ['board', 'La basetta'], ['close', 'Da vicino'], ['meters', 'Gli strumenti']];

/** Lettura di un multimetro a 3½ cifre con portata automatica: un po' di sfarfallio sull'ultima cifra. */
function readV(v, noise = true) {
  const a = Math.abs(v), [k, d, unit, range] = a < 0.19995 ? [1000, 1, 'mV', '200 mV'] : a < 1.9995 ? [1, 3, 'V', '2 V'] : a < 19.995 ? [1, 2, 'V', '20 V'] : [1, 1, 'V', '200 V'];
  const res = 10 ** -d, x = v * k + (noise && a * k > res ? (Math.random() + Math.random() - 1) * 0.5 * res : 0), q = Math.round(x / res) * res;
  return { txt: (Math.abs(q) < res / 2 ? 0 : q).toFixed(d), unit, range, val: q / k };
}
function readI(i, noise = true) {
  const a = Math.abs(i), [k, d, unit, range] = a < 0.0019995 ? [1000, 3, 'mA', '2 mA'] : a < 0.019995 ? [1000, 2, 'mA', '20 mA'] : a < 0.19995 ? [1000, 1, 'mA', '200 mA'] : [1, 3, 'A', '10 A'];
  const res = 10 ** -d, x = i * k + (noise && a * k > res ? (Math.random() + Math.random() - 1) * 0.5 * res : 0), q = Math.round(x / res) * res;
  return { txt: (Math.abs(q) < res / 2 ? 0 : q).toFixed(d), unit, range, val: q / k };
}
const vText = (r) => `${r.txt.replace('.', ',').replace('-', '−')} ${r.unit}`;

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

  // ───────────────────────── i pezzi e il circuito ─────────────────────────
  let rObj = newResistor(state.R), cObj = newCap(state.C);
  rig.setResistor(state.R); rig.setCap(state.C);
  let V = 0, I = 0, simT = 0, P = params(rObj, cObj, state.ideal);
  let segs = [], seg = null, segId = 0, records = [], logT = [], logV = [], logI = [], logDt = 0.02, logLast = -Infinity, autoT0 = 0;
  let paths = rig.wireUp(), flowsDef = [], phases = new Map(), msg = null, restartIn = 0;
  const tauNom = () => state.R * state.C * 1e-6;
  const emf = () => (state.sw === 'charge' ? (state.on ? state.Vset : 0) : state.sw === 'discharge' ? 0 : null);
  /** Un nuovo tratto della misura: a ogni scatto del deviatore, a ogni cambio di pezzo; il cronometro riparte. */
  function startSeg() {
    const tau = tauNom();
    P = params(rObj, cObj, state.ideal, Math.abs(I)); I = currentOf(V, emf(), P);
    seg = { id: ++segId, kind: state.sw, t0: simT, Vi: V, E: state.on ? state.Vset : 0, R: state.R, C: state.C, tau, t: [], v: [], r: [], i: [], dt: tau / 160, last: -Infinity, fit: null, I0: null };
    segs.push(seg);
    if (segs.length > 10) segs.shift();
    sample(true);
    plotDirty = true;
  }
  function sample(force = false) {
    const t = simT - seg.t0;
    if (!force && t - seg.last < seg.dt) return;
    seg.last = t;
    seg.t.push(t); seg.v.push(V); seg.r.push(I * P.R); seg.i.push(I);
    if (seg.I0 == null && I !== 0) seg.I0 = I;
    if (seg.t.length > 1600) { for (const k of ['t', 'v', 'r', 'i']) seg[k] = seg[k].filter((_, j) => j % 2 === 0); seg.dt *= 2; }
    if (simT - logLast >= logDt) {
      logLast = simT; logT.push(simT); logV.push(V); logI.push(I);
      if (logT.length > 2400) { logT.splice(0, 400); logV.splice(0, 400); logI.splice(0, 400); }
    }
  }
  function setSwitch(pos) {
    if (pos === state.sw && seg) return;
    state.sw = pos; ui.refresh('sw');
    rig.setSwitch(pos);
    startSeg();
  }
  function setR(v) { state.R = v; rObj = newResistor(v); rig.setResistor(v); ui.refresh('R'); topology(); startSeg(); }
  function setC(v) {
    state.C = v; cObj = newCap(v); rig.setCap(v); V = 0; ui.refresh('C'); topology(); startSeg();
    msg = [`Un condensatore nuovo da ${fmt.nomC(v)}: è scarico.`, 3.5];
  }
  function applySet(o) {
    for (const [k, v] of Object.entries(o)) {
      if (k === 'R') { if (v !== state.R) setR(v); } else if (k === 'C') { if (v !== state.C) setC(v); } else if (k === 'sw') setSwitch(v); else state[k] = v;
    }
    ui.refresh();
  }
  /** Un passo esatto della fisica, a piccoli passi perché il grafico e il deviatore automatico abbiano i loro istanti. */
  function stepPhysics(sdt) {
    if (sdt <= 0) return;
    const sub = Math.max(seg.dt, sdt / 240);
    let rem = sdt;
    while (rem > 1e-12) {
      let h = Math.min(rem, sub);
      if (state.auto && state.sw !== 'open') { const left = state.half * tauNom() - (simT - seg.t0); if (left > 1e-9) h = Math.min(h, left); }
      P = params(rObj, cObj, state.ideal, Math.abs(I));
      const E = emf();
      V = stepV(V, E, P, h); simT += h; rem -= h;
      I = currentOf(V, E, P);
      if (state.auto && state.sw !== 'open' && simT - seg.t0 >= state.half * tauNom() - 1e-9) setSwitch(state.sw === 'charge' ? 'discharge' : 'charge');
      sample();
    }
  }

  // ───────────────────────── i percorsi della corrente ─────────────────────────
  // I: nel resistore (verso il condensatore); Is: dall'alimentatore; Id: dal comune verso la linea − (in scarica)
  const Is = () => (state.sw === 'charge' ? I : 0), Id = () => (state.sw === 'discharge' ? -I : 0);
  function topology() {
    const p = rig.paths, L = rig.loops, defs = [];
    defs.push({ key: 'toPost', pts: paths.toPost, big: true, I: Is });
    defs.push({ key: 'wP', pts: rig.posts.plus.path, I: Is });
    defs.push({ key: 'jPlus', pts: p.jPlus.pts, I: Is });
    defs.push({ key: 'swC', pts: p.swCharge.pts, I: Is });
    defs.push({ key: 'swD', pts: p.swDis.pts, I: Id });
    defs.push({ key: 'jMinus', pts: p.jMinus.pts, I: Id });
    defs.push({ key: 'loopA', pts: L.aP.up, I: () => I });
    defs.push({ key: 'toAmm', pts: paths.toAmm, big: true, I: () => I });
    defs.push({ key: 'fromAmm', pts: paths.fromAmm, big: true, I: () => I });
    defs.push({ key: 'loopB', pts: L.aN.up.slice().reverse(), I: () => I });
    defs.push({ key: 'R', pts: p.R.pts, I: () => I });
    defs.push({ key: 'C', pts: p.C.pts, I: () => I });
    defs.push({ key: 'wN', pts: rig.posts.minus.path.slice().reverse(), I: Is });
    defs.push({ key: 'fromPost', pts: paths.fromPost, big: true, I: Is });
    // le lamine: ogni tratto fra due fori porta la somma di quel che è entrato prima
    const strips = new Map(), att = (h, f) => { const H = hole(h); if (!strips.has(H.strip)) strips.set(H.strip, []); strips.get(H.strip).push({ s: H.s, h, f }); };
    att(PARTS.posts.plus, Is); att(PARTS.posts.minus, () => -Is());
    for (const [e, f] of [[p.jPlus, Is], [p.swCharge, Is], [p.swDis, Id], [p.jMinus, Id], [p.R, () => I], [p.C, () => I]]) { att(e.a, () => -f()); att(e.b, f); }
    att(L.aP.a, () => -I); att(L.aN.a, () => I);
    for (const [strip, list] of strips) {
      list.sort((a, b) => a.s - b.s);
      for (let k = 0; k < list.length - 1; k++) {
        const upto = list.slice(0, k + 1).map((x) => x.f);
        const [xa, za] = stripPoint(strip, list[k].s), [xb, zb] = stripPoint(strip, list[k + 1].s);
        if (Math.hypot(xb - xa, zb - za) < 1e-6) continue;
        defs.push({ key: `${strip}:${list[k].h}-${list[k + 1].h}`, pts: [new THREE.Vector3(xa, 0.0002, za), new THREE.Vector3(xb, 0.0002, zb)], I: () => upto.reduce((s, f) => s + f(), 0) });
      }
    }
    flowsDef = defs;
    rig.setFlows(defs);
    const keep = new Map(); for (const d of defs) keep.set(d.key, phases.get(d.key) || Math.random() * 0.02); phases = keep;
  }

  // ───────────────────────── esperimenti classici ─────────────────────────
  let paused = false, seq = null, pendingView = null, plotDirty = true;
  function stepSeq(dt, sdt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!st) { seq = null; return; }
    if (!seq.started) {
      seq.started = true; seq.t = 0; seq.need = st.tau ? st.tau * tauNom() : st.wait || 0;
      if (st.set) applySet(st.set);
      if (st.vc != null) { V = st.vc; I = currentOf(V, emf(), P); seg.Vi = V; }
      if (st.sw) { if (st.sw === state.sw) startSeg(); else setSwitch(st.sw); }
      if (st.note) note();
    }
    seq.t += sdt;
    if (seq.t >= seq.need - 1e-9) { seq.i++; seq.started = false; }
    if (seq.i >= seq.list.length) seq = null;
  }
  function note() {
    if (!seq && !state.on && state.sw === 'charge') return;
    records.push({ seg: seg.id, t: simT - seg.t0, V: readV(V, false).val, I: readI(I, false).val });
    if (records.length > 400) records.shift();
    plotDirty = true;
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const ui = createUI(state, {
    presets: PRESETS, views: VIEWS,
    text: {
      Vset: () => `${fmt.num(state.Vset, 2)} V`,
      half: () => `${fmt.num(state.half, 1)} τ = ${fmt.secs(state.half * tauNom())}`,
    },
  }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        seq = null; paused = false;
        Object.assign(state, BASE);
        const { R, C, ...rest } = p[3];
        Object.assign(state, rest);
        if (R !== state.R) setR(R);
        if (C !== state.C) setC(C);
        msg = null; records = []; segs = []; logT = []; logV = []; logI = []; logLast = -Infinity; autoT0 = simT;
        ui.refresh(); ui.sync();
        seq = { list: p[4], i: 0, started: false };
        pendingView = p[5];
        startSeg();
        break;
      }
      case 'view': setView(arg); break;
      case 'sw': seq = null; { const pos = state.sw; state.sw = null; setSwitch(pos); } break;
      case 'R': seq = null; setR(state.R); break;
      case 'C': seq = null; setC(state.C); break;
      case 'auto':
        seq = null; ui.refresh('half');
        if (state.auto) { autoT0 = simT; if (state.sw === 'open') setSwitch('charge'); }
        plotDirty = true;
        break;
      case 'half': seq = null; plotDirty = true; break;
      case 'on': case 'Vset': seq = null; if (state.sw === 'charge') restartIn = 0.3; break;
      case 'speed': case 'ideal': seq = null; break;
      case 'pause': paused = !paused; break;
      case 'note': note(); break;
      case 'clear': records = []; segs = [seg]; plotDirty = true; break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'ambient': stage.setAmbient(0.04 + 0.96 * state.ambient); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      default: break;
    }
  });

  // ───────────────────────── etichette ─────────────────────────
  let A = rig.anchors();
  tags.add('Alimentatore', '', (o) => o.copy(A.supply));
  tags.add('Amperometro · in serie', '', (o) => o.copy(A.amm));
  tags.add('Voltmetro · ai capi di C', '', (o) => o.copy(A.volt));
  tags.add('Cronometro', '', (o) => o.copy(A.watch));
  tags.add('Basetta · breadboard', 'floor', (o) => o.copy(A.board), () => camera.position.distanceTo(stage.controls.target) > 0.5);
  const near = () => camera.position.distanceTo(stage.controls.target) < 0.3;
  const tagR = tags.add('R', 'nocase', (o) => o.copy(rig.toWorld(rig.res.top)), near);
  const tagC = tags.add('C', 'nocase', (o) => o.copy(rig.toWorld(rig.cap.top)), near);
  const tagS = tags.add('Deviatore', 'nocase', (o) => o.copy(rig.toWorld(rig.sw.position.clone().setY(0.0215))), near);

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
    const kx = KIT.x, kz = KIT.z;
    if (id === 'close') return fitPose(Vv(0, 1.5, 1).normalize(), box(kx + colX(15), BB_Y, kz - 0.036, kx + colX(43), BB_Y + 0.016, kz + 0.004));
    if (id === 'board') return fitPose(Vv(0, 1.75, 1).normalize(), box(kx - 0.084, BB_Y, kz - 0.03, kx + 0.084, BB_Y + 0.006, kz + 0.03));
    if (id === 'meters') return fitPose(Vv(0, 0.95, 0.62).normalize(), box(-0.14, 0, -0.24, 0.24, 0.11, -0.05));
    return fitPose(Vv(0.18, 0.52, 1).normalize(), box(-0.46, 0, -0.2, 0.26, 0.13, 0.125));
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

  // ───────────────────────── il deviatore con il puntatore ─────────────────────────
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let hoverSw = false, moveEv = null, down = null;
  function onSwitch(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObject(rig.sw, true).length > 0;
  }
  const flip = () => { seq = null; setSwitch(state.sw === 'charge' ? 'discharge' : 'charge'); };
  canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
    down = null;
    if (moved < 6 && dt < 600 && onSwitch(e)) flip();
  });
  canvas.addEventListener('pointermove', (e) => { moveEv = e.buttons === 0 ? e : null; if (e.buttons !== 0) hoverSw = false; });
  canvas.addEventListener('pointerleave', () => { moveEv = null; hoverSw = false; canvas.classList.remove('pick'); });
  function stepHover() {
    if (!moveEv) return;
    hoverSw = onSwitch(moveEv); moveEv = null;
    canvas.classList.toggle('pick', hoverSw);
  }

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); if (!(e.target instanceof HTMLButtonElement)) flip(); }
    else if (k === 'p') paused = !paused;
    else if (k === 'a') note();
    else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault(); seq = null;
      state.Vset = Math.max(0, Math.min(12, Math.round((state.Vset + (k === 'arrowright' ? 1 : -1) * (e.shiftKey ? 1 : 0.1)) * 100) / 100));
      ui.refresh('Vset'); if (state.sw === 'charge') restartIn = 0.3;
    } else if (k >= '1' && k <= '4') setView(VIEWS()[Number(k) - 1][0]);
  });

  // ───────────────────────── grafici ─────────────────────────
  const GHOST = ['#7a3fb5', '#0f8b8d', '#b0507a'];
  /** La curva del quaderno per un tratto: V_C e I nel tempo, con i valori nominali. */
  const theoryOf = (s, t) => {
    const e = Math.exp(-t / s.tau);
    if (s.kind === 'charge') return { v: s.E - (s.E - s.Vi) * e, i: ((s.E - s.Vi) / s.R) * e };
    if (s.kind === 'discharge') return { v: s.Vi * e, i: (-s.Vi / s.R) * e };
    return { v: s.Vi, i: 0 };
  };
  function drawPlot() {
    plotDirty = false;
    const kind = state.plotKind, s = seg, tNow = simT - s.t0;
    if (state.auto && kind !== 'ln') {
      // il deviatore automatico: la traccia continua, come su un oscilloscopio
      const W = Math.max(6 * state.half * tauNom(), 1e-3), t1 = Math.max(simT, autoT0 + W), t0 = t1 - W;
      const xs = [], ys = [], y2 = [];
      for (let j = 0; j < logT.length; j++) if (logT[j] >= t0 - 1e-9) { xs.push(logT[j] - autoT0); ys.push(kind === 'v' ? logV[j] : logI[j] * 1000); y2.push(kind === 'v' ? logI[j] * P.R : 0); }
      const Vmax = Math.max(1, state.Vset) * 1.1;
      const Imax = (Math.max(1, state.Vset) / state.R) * 1000 * 1.15;
      ui.drawPlot({
        series: kind === 'v' ? [{ x: xs, y: y2, color: COLORS.vr, width: 2.5 }, { x: xs, y: ys, color: COLORS.vc, width: 3 }] : [{ x: xs, y: ys, color: COLORS.i, width: 3 }],
        X0: t0 - autoT0, X1: t1 - autoT0, Y0: kind === 'v' ? -Vmax * (y2.some((v) => v < -0.01) ? 1 : 0) : -Imax, Y1: kind === 'v' ? Vmax : Imax,
        xLabel: 'tempo t (s)', yLabel: kind === 'v' ? 'tensione (V)' : 'corrente I (mA)',
        legend: kind === 'v' ? [['VC', COLORS.vc], ['VR', COLORS.vr]] : [['I', COLORS.i]],
      });
      return;
    }
    if (kind === 'ln') {
      const floor = Math.max(1e-7, Math.abs(s.I0 || 0) * 0.01), xs = [], ys = [];
      for (let j = 0; j < s.t.length; j++) if (Math.abs(s.i[j]) > floor) { xs.push(s.t[j]); ys.push(Math.log(Math.abs(s.i[j]) * 1000)); }
      if (s.kind === 'open' || xs.length < 3) { ui.drawPlot({ empty: s.kind === 'open' ? 'deviatore aperto: non passa corrente' : 'aspetta: la corrente parte allo scatto' }); return; }
      const X1 = Math.max(5 * s.tau, tNow * 1.02), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = Math.max(0.3, (y1 - y0) * 0.12);
      const guides = [], notesP = [];
      if (s.fit) {
        const f = s.fit;
        guides.push({ x0: 0, y0: f.q + Math.log(1000), x1: X1, y1: f.q + Math.log(1000) + f.m * X1, color: COLORS.fit, dash: [8, 6], width: 2.5 });
        notesP.push({ x: X1, y: y1 + pad * 0.2, text: `pendenza −1/τ: τ = ${fmt.secs(f.tau)}`, color: COLORS.fit, align: 'right', dx: -6, dy: 0 });
      }
      ui.drawPlot({
        series: [{ x: xs, y: ys, color: COLORS.i, width: 3 }], guides, notes: notesP,
        points: records.filter((r) => r.seg === s.id && Math.abs(r.I) > floor).map((r) => ({ x: r.t, y: Math.log(Math.abs(r.I) * 1000), color: COLORS.i, r: 6, ring: '#ffffff' })),
        X0: 0, X1, Y0: y0 - pad, Y1: y1 + pad * 1.6, xLabel: 'tempo t (s)', yLabel: 'ln (|I| / mA)',
      });
      return;
    }
    // il tratto adesso, i tratti di prima dello stesso tipo un po' più chiari, la curva del quaderno
    const prev = segs.filter((x) => x !== s && x.kind === s.kind && x.t.length > 5 && x.t[x.t.length - 1] > 0.5 * x.tau).slice(-3);
    const X1 = Math.max(5 * s.tau, tNow * 1.02), series = [], guides = [], notesP = [], legend = [];
    const th = { x: [], y: [] };
    for (let j = 0; j <= 80; j++) { const t = (X1 * j) / 80, q = theoryOf(s, t); th.x.push(t); th.y.push(kind === 'v' ? q.v : q.i * 1000); }
    prev.forEach((x, n) => {
      const col = GHOST[n % GHOST.length];
      series.push({ x: x.t, y: kind === 'v' ? x.v : x.i.map((v) => v * 1000), color: col, width: 2.5, alpha: 0.55 });
      legend.push([`τ ${fmt.secs(x.tau)}`, col]);
    });
    if (s.kind !== 'open') series.push({ ...th, color: 'rgba(18,21,26,0.55)', width: 2, dash: [7, 6] });
    if (kind === 'v') {
      series.push({ x: s.t, y: s.r, color: COLORS.vr, width: 2.5 });
      series.push({ x: s.t, y: s.v, color: COLORS.vc, width: 3.2 });
      legend.push(['VC', COLORS.vc], ['VR', COLORS.vr]);
    } else {
      series.push({ x: s.t, y: s.i.map((v) => v * 1000), color: COLORS.i, width: 3.2 });
      legend.push(['I', COLORS.i]);
    }
    const all = series.flatMap((x) => x.y);
    let Y0 = Math.min(0, ...all), Y1 = Math.max(0, ...all);
    if (kind === 'v') Y1 = Math.max(Y1, state.Vset, 1);
    if (Y1 - Y0 < 1e-6) Y1 = Y0 + 1;
    const span = Y1 - Y0; Y1 += span * 0.14; if (Y0 < 0) Y0 -= span * 0.08;
    // la costante di tempo: la tangente all'inizio arriva al valore finale dopo un τ; dopo un τ si è al 63 %
    if (s.kind !== 'open') {
      const a = theoryOf(s, 0), b = theoryOf(s, 1e9), lv = theoryOf(s, s.tau);
      const y = (q) => (kind === 'v' ? q.v : q.i * 1000);
      guides.push({ x0: 0, y0: y(a), x1: s.tau, y1: y(b), color: 'rgba(31,111,184,0.75)', dash: [4, 5], width: 2 });
      guides.push({ x0: s.tau, y0: Y0, x1: s.tau, y1: y(lv), color: 'rgba(18,21,26,0.45)' });
      guides.push({ x0: 0, y0: y(lv), x1: s.tau, y1: y(lv), color: 'rgba(18,21,26,0.45)' });
      const pct = kind === 'v' && s.kind === 'charge' && s.Vi < 0.02 * s.E ? '63 %' : '37 %';
      notesP.push({ x: s.tau, y: y(lv), text: `τ · ${pct}`, align: 'left', dx: 8, dy: y(lv) > (Y0 + Y1) / 2 ? 16 : -16, color: '#1f6fb8' });
    }
    const pts = records.filter((r) => r.seg === s.id).map((r) => ({ x: r.t, y: kind === 'v' ? r.V : r.I * 1000, color: kind === 'v' ? COLORS.vc : COLORS.i, r: 6.5, ring: '#ffffff' }));
    ui.drawPlot({ series, guides, notes: notesP, points: pts, X0: 0, X1, Y0, Y1, xLabel: 'tempo dallo scatto t (s)', yLabel: kind === 'v' ? 'tensione (V)' : 'corrente I (mA)', legend: legend.slice(-5) });
  }

  // ───────────────────────── misure ─────────────────────────
  let shown = { V: readV(0), I: readI(0) }, readTimer = 1, fitTimer = 0;
  function hud() {
    ui.setPause(paused ? 'Riprendi' : 'Pausa');
    const t = simT - seg.t0, tau = tauNom(), Iref = Math.max(1, state.Vset) / state.R, live = Math.abs(I) > 0.002 * Iref;
    const what = state.sw === 'charge' ? (state.on ? 'in carica' : 'alimentatore spento') : state.sw === 'discharge' ? 'in scarica' : 'deviatore aperto';
    ui.setStatus(paused ? 'in pausa' : what, !paused && live, state.sw === 'charge' && !state.on);
    ui.setClock(`${fmt.secs(t).replace(/ (s|min)$/, ' <small>$1</small>')}${state.sw !== 'open' ? `<small> · ${fmt.num(t / tau, 2)} τ</small>` : ''}`);
    ui.setSide(`${vText(shown.V)} · ${vText(shown.I)}`, state.auto ? `onda quadra, ogni ${fmt.num(state.half, 1)} τ` : `cronometro dallo scatto · × ${state.speed}`);
    ui.drawSchema({ sw: state.sw, on: state.on, E: state.Vset, Vc: V, I, I0: Iref, R: state.R, C: state.C, tau, t, live, Vtxt: vText(shown.V), Itxt: vText(shown.I) });
    const Rp = 1 / (1 / METER.Rv + 1 / cObj.leak);
    ui.setSolution({ kind: state.sw, E: state.on ? state.Vset : 0, Vi: state.sw === 'open' ? V : seg.Vi, t, R: state.R, C: state.C, fit: seg.fit?.tau ?? null, ideal: state.ideal, Rp, big: !state.ideal && state.R * Rp / (state.R + Rp) < 0.985 * state.R });
    if (msg) ui.setBuild(msg[0]);
    else ui.setBuild(`τ = R · C = ${fmt.nomR(state.R)} · ${fmt.nomC(state.C)} = <b>${fmt.secs(tau)}</b>. Fai clic sulla levetta del deviatore (o Spazio) per caricare e scaricare.`);
    const Cn = state.C * 1e-6, Vm = shown.V.val;
    ui.setMetrics([
      { k: 'Sul condensatore', v: vText(shown.V).replace(/ (m?V)$/, ' <small>$1</small>'), s: 'il voltmetro, ai capi di C' },
      { k: 'Corrente', v: vText(shown.I).replace(/ (m?A)$/, ' <small>$1</small>'), s: 'l\'amperometro, in serie' },
      { k: 'Costante di tempo', v: fmt.secs(tau).replace(/ (s|min)$/, ' <small>$1</small>'), s: seg.fit && state.sw !== 'open' ? `τ = RC; dal grafico ${fmt.secs(seg.fit.tau)}` : 'τ = R · C, valori nominali' },
      { k: 'Cronometro', p: 2, v: fmt.secs(t).replace(/ (s|min)$/, ' <small>$1</small>'), s: state.sw === 'open' ? 'dallo scatto del deviatore' : `${fmt.num(t / tau, 2)} τ dallo scatto` },
      { k: 'Carica', p: 3, v: fmt.coul(Math.abs(Cn * Vm)).replace(/ (µC|mC)$/, ' <small>$1</small>'), s: 'Q = C · V' },
      { k: 'Energia', p: 3, v: fmt.joule(0.5 * Cn * Vm * Vm).replace(/ (mJ|J)$/, ' <small>$1</small>'), s: 'nel condensatore, ½ C V²' },
    ]);
    tags.setText(tagR, `R · ${fmt.nomR(state.R)}`);
    tags.setText(tagC, `C · ${fmt.nomC(state.C)} · 16 V`);
    tags.setText(tagS, `Deviatore · ${{ charge: 'carica', discharge: 'scarica', open: 'aperto' }[state.sw]}`);
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    const sdt = paused ? 0 : dt * state.speed;
    if (!paused) stepSeq(dt, sdt);
    if (restartIn > 0) { restartIn -= dt; if (restartIn <= 0) startSeg(); }
    stepPhysics(sdt);
    if (msg && (msg[1] -= dt) <= 0) msg = null;
    if (pendingView) { setView(pendingView); pendingView = null; }
    // il τ dal grafico, ogni tanto
    fitTimer += dt;
    if (fitTimer > 0.4) { fitTimer = 0; seg.fit = seg.kind !== 'open' && seg.I0 ? fitTau(seg.t, seg.i, Math.abs(seg.I0) * 0.05) : null; if (seg.fit && seg.t[seg.t.length - 1] < 0.3 * seg.tau) seg.fit = null; }
    readTimer += dt;
    if (readTimer > 0.33) {
      readTimer = 0;
      shown = { V: readV(V), I: readI(I) };
      rig.drawMeter(rig.volt, shown.V); rig.drawMeter(rig.amm, shown.I);
      rig.drawSupply({ V: state.on ? state.Vset : 0, I: Math.abs(Is()), on: state.on, Vset: state.Vset });
    }
    rig.drawWatch(simT - seg.t0, !paused && state.sw !== 'open');
    rig.stepSwitch(dt);
    stepHover();
    // la corrente: i puntini corrono nel verso convenzionale, più veloci dove la corrente è più forte
    const Iref = Math.max(1, state.Vset) / state.R, show = state.dots;
    const ph = flowsDef.map((f) => {
      const Ie = f.I();
      if (Math.abs(Ie) < Iref * 0.004) return null;
      let p = phases.get(f.key) || 0;
      if (!paused) p += Math.sign(Ie) * (f.big ? 0.05 : 0.009) * Math.min(1.5, Math.abs(Ie) / Iref) * dt;
      phases.set(f.key, p);
      return p;
    });
    rig.drawDots(show, ph);
    stage.outlined = state.outline ? [rig.cap.g] : [];
    stage.update(dt);
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.1) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  stage.setAmbient(0.04 + 0.96 * state.ambient);
  topology();
  startSeg();
  rig.setSwitch(state.sw); rig.lever.rotation.z = rig.leverTarget;
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  hud();
  setView('overview', true);
  A = rig.anchors();
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  // si parte con la carica
  {
    const p = PRESETS[0], { R, C, ...rest } = p[3];
    Object.assign(state, BASE, rest); ui.refresh();
    seq = { list: p[4], i: 0, started: false };
  }
  window.lab = {
    state, ui, stage, rig, THREE, plotView, setView, setPaused: (v) => { paused = v; }, flip, setSwitch,
    V: () => V, I: () => I, simT: () => simT, seg: () => seg, segs: () => segs, records: () => records, seq: () => seq, shown: () => shown, P: () => P, cap: () => cObj, res: () => rObj,
    setV: (v) => { V = v; },
  };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
