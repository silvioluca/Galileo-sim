// main.js — Il circuito RLC: la bobina, il condensatore e il resistore in serie con il generatore di funzioni,
// l'oscilloscopio a due canali, il multimetro; la risonanza, lo sfasamento, le oscillazioni smorzate.
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { Circuit, emf, nominal, newCap, newCoil, lampGlow, lampR, CORE, COILS, LAMP, R_OUT, R_WIRE, F_MIN, F_MAX, TDIVS, VDIVS } from './circuit.js';
import { Rig } from './rig.js';
import { createUI, fmt, COLORS } from './ui.js';

const state = {
  n: 1200, core: false, C: 1, R: 22, shape: 'sine', on: true, A: 5, f: 500, sweep: false, dmmAt: 'C', xy: false,
  autoset: true, v1I: 7, v2I: 6, tI: 4, speed: 1, dots: true, outline: false, labels: true, ambient: 1, quality: 'low', plotKind: 'tempo',
};
const BASE_STATE = { n: 1200, core: false, C: 1, R: 22, shape: 'sine', on: true, A: 5, f: 500, sweep: false, dmmAt: 'C', xy: false, autoset: true, speed: 1, plotKind: 'tempo' };
// esperimenti classici: [id, titolo, descrizione, impostazioni, passi, inquadratura]
// passi: {wait: s di tempo vero} · {set} · {fK: f = k · f₀} · {sweep: true} · {waitSweep: true}
const PRESETS = [
  ['reson', 'La risonanza', 'Bobina da 1200 spire, 1 µF, 22 Ω. A 300 Hz passa poca corrente, a 600 Hz di più; alla frequenza di risonanza la corrente è la massima e CH2 è in fase con CH1. Sopra, cala di nuovo', { n: 1200, C: 1, R: 22, f: 300, plotKind: 'tempo' }, [{ wait: 5 }, { set: { f: 600 } }, { wait: 5 }, { fK: 1 }, { wait: 6 }, { set: { f: 1500 } }], 'scope'],
  ['sweep', 'La curva di risonanza', 'Il generatore passa da sé per una trentina di frequenze, aspetta che il circuito si assesti e annota la corrente efficace: i punti disegnano la curva a campana, alta e stretta attorno a f₀', { n: 1200, C: 1, R: 22, plotKind: 'res' }, [{ sweep: true }], 'board'],
  ['phase', 'In anticipo, in ritardo', 'Sotto la risonanza vince il condensatore: la corrente (CH2) passa per lo zero prima della tensione (CH1). Alla risonanza sono in fase; sopra vince la bobina e la corrente arriva dopo', { n: 1200, C: 1, R: 47, plotKind: 'tempo' }, [{ fK: 0.6 }, { wait: 6 }, { fK: 1 }, { wait: 6 }, { fK: 1.6 }], 'scope'],
  ['overvolt', 'Più tensione della tensione', 'Alla risonanza, con il generatore a 3,5 V efficaci, il multimetro trova circa 20 V sul condensatore e altrettanti sulla bobina: Q volte di più. Le due tensioni sono opposte e si annullano', { n: 1200, C: 1, R: 22, A: 5, dmmAt: 'g', plotKind: 'vlc' }, [{ fK: 1 }, { wait: 5 }, { set: { dmmAt: 'R' } }, { wait: 4 }, { set: { dmmAt: 'L' } }, { wait: 4 }, { set: { dmmAt: 'C' } }], 'meters'],
  ['Q', 'Il fattore di merito', 'Tre scansioni con 10 Ω, 47 Ω e 220 Ω. Con poca resistenza la curva è alta e stretta (Q grande); con tanta è bassa e larga. La frequenza di risonanza non cambia: dipende solo da L e C', { n: 1200, C: 1, R: 10, plotKind: 'res', clear: true }, [{ sweep: true }, { waitSweep: true }, { set: { R: 47 } }, { sweep: true }, { waitSweep: true }, { set: { R: 220 } }, { sweep: true }], 'board'],
  ['core', 'Il nucleo di ferro', 'Alla risonanza, si infila il nucleo nella bobina: l\'induttanza cresce di 3,6 volte, la risonanza scende di quasi la metà e la corrente crolla. Il generatore si riaccorda sulla nuova f₀', { n: 600, C: 2.2, R: 22, core: false, plotKind: 'tempo' }, [{ fK: 1 }, { wait: 5 }, { set: { core: true } }, { wait: 5 }, { fK: 1 }, { wait: 5 }, { set: { core: false } }], 'board'],
  ['ring', 'Le oscillazioni smorzate', 'Un\'onda quadra lenta: a ogni salto il circuito oscilla da solo alla sua frequenza e si smorza, come un pendolo spinto. Con più resistenza si smorza prima; sopra 2√(L/C) non oscilla più', { n: 1200, C: 1, R: 10, shape: 'square', f: 60, plotKind: 'vlc' }, [{ wait: 6 }, { set: { R: 47 } }, { wait: 5 }, { set: { R: 220 } }, { wait: 5 }, { set: { R: 470 } }], 'scope'],
  ['lamp', 'La lampadina alla risonanza', 'Al posto del resistore una lampadina da 6 V: a 200 Hz resta spenta, alla risonanza si accende piena, a 3 kHz si spegne di nuovo. La stessa tensione, ma l\'impedenza cambia', { n: 1200, C: 1, R: 'lamp', A: 10, f: 200, plotKind: 'tempo' }, [{ wait: 5 }, { fK: 1 }, { wait: 6 }, { set: { f: 3000 } }], 'board'],
  ['xy', 'L\'ellisse', 'L\'oscilloscopio in XY: la tensione in orizzontale, la corrente in verticale. Fuori risonanza un\'ellisse; alla risonanza un segmento, perché sono in fase. L\'ellisse si inclina dall\'altra parte passando f₀', { n: 1200, C: 1, R: 47, xy: true, plotKind: 'tempo' }, [{ fK: 0.6 }, { wait: 5 }, { fK: 1 }, { wait: 5 }, { fK: 1.6 }], 'scope'],
  ['phasors', 'I fasori al rallentatore', 'Il tempo rallenta mille volte: i fasori girano piano, e la proiezione di ciascuno sull\'asse verticale è la tensione di quell\'istante. la tensione sulla bobina e quella sul condensatore sono sempre opposte', { n: 1200, C: 1, R: 47, speed: 0.001, plotKind: 'vlc' }, [{ fK: 0.8 }], 'board'],
];
const VIEWS = () => [['overview', 'Panoramica'], ['board', 'Il circuito'], ['scope', 'L\'oscilloscopio'], ['meters', 'Gli strumenti']];

function readV(v, noise = true) {
  const a = Math.abs(v), [k, d, unit, range] = a < 0.19995 ? [1000, 1, 'mV', '200 mV'] : a < 1.9995 ? [1, 3, 'V', '2 V'] : a < 19.995 ? [1, 2, 'V', '20 V'] : [1, 1, 'V', '200 V'];
  const res = 10 ** -d, x = v * k + (noise && a * k > res ? (Math.random() + Math.random() - 1) * 0.5 * res : 0), q = Math.round(x / res) * res;
  return { txt: (Math.abs(q) < res / 2 ? 0 : q).toFixed(d), unit, range, val: q / k };
}
const vText = (r) => `${r.txt.replace('.', ',').replace('-', '−')} ${r.unit}`;

// ───────────────────────── i campioni ─────────────────────────
const CH = ['g', 'R', 'L', 'C', 'i', 'e'];
class Ring {
  constructor(n) { this.n = n; this.t = new Float64Array(n); this.c = {}; for (const k of CH) this.c[k] = new Float32Array(n); this.k = 0; this.len = 0; }
  push(t, v, i, e) { const k = this.k, c = this.c; this.t[k] = t; c.g[k] = v.g; c.R[k] = v.R; c.L[k] = v.L; c.C[k] = v.C; c.i[k] = i; c.e[k] = e; this.k = (k + 1) % this.n; if (this.len < this.n) this.len++; }
  idx(j) { return (this.k - this.len + j + this.n) % this.n; }
  span() { return this.len < 2 ? 0 : this.t[this.idx(this.len - 1)] - this.t[this.idx(0)]; }
  at(t) { let lo = 0, hi = this.len - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (this.t[this.idx(m)] < t) lo = m + 1; else hi = m - 1; } return Math.max(0, lo - 1); }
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
  const coils = {}, caps = {};
  let coil = null, cap = null, simT = 0, lastCoarse = -Infinity, flowsDef = [], phases = [], held = false, ui = null, slowed = false;
  let eye = { glow: 0 };
  const src = () => ({ shape: state.shape, A: state.A, f: state.f });
  const E = (t) => (state.on ? emf(src(), t) : 0);
  const parts = () => ({ n: state.n, core: state.core, C: state.C, R: state.R });
  const lamp = () => state.R === 'lamp';
  /** Quanto del nucleo sta dentro la bobina, mentre si muove. */
  const coreIn = () => 1 - Math.min(1, rig.coreK * 1.6);
  /** I conti con i pezzi veri montati, alla frequenza f (per le curve teoriche, i fasori, il tasto f₀). */
  function actual(f, Rl = null) {
    const L = cir.L, C = cir.C, w = 2 * Math.PI * f, XL = w * L, XC = 1 / (w * C);
    const Rfe = coreIn() * XL * CORE.tanD, Rload = Rl ?? (lamp() ? lampR(cir.T) : state.R);
    const Rt = Rload + coil.R + Rfe + R_OUT + R_WIRE, Z = Math.hypot(Rt, XL - XC);
    return { L, C, XL, XC, Rt, Z, phi: Math.atan2(XL - XC, Rt), f0: 1 / (2 * Math.PI * Math.sqrt(L * C)), Rload };
  }
  function applyCore() {
    const k = coreIn();
    cir.L = coil.Lt * (1 + (CORE.k - 1) * k);
    cir.RL = coil.R + k * 2 * Math.PI * Math.max(state.f, 20) * cir.L * CORE.tanD;
  }
  let builtKey = '', wiredAt = null;
  function build() {
    const key = `${state.n}|${state.C}|${state.R}`;
    coil = coils[state.n] || (coils[state.n] = newCoil(state.n));
    cap = caps[state.C] || (caps[state.C] = newCap(state.C));
    cir.setParts(parts(), coil, cap, state.f);
    applyCore();
    if (key !== builtKey) { builtKey = key; rig.setCoil(state.n); rig.setCap(state.C); rig.setRes(state.R); wiredAt = null; }
    if (wiredAt !== state.dmmAt) rewire();
  }
  /** I cavi (il multimetro può spostarsi) e i percorsi dei puntini, nel verso convenzionale da + a −. */
  function rewire() {
    rig.board.updateMatrixWorld(true);
    wiredAt = state.dmmAt;
    const p = rig.wireUp(state.dmmAt), inn = rig.innerPaths();
    flowsDef = [
      { pts: p.gen1, big: true }, { pts: p.pL1, big: true }, { pts: inn.L, big: false }, { pts: p.pL2, big: true },
      { pts: p.pC1, big: true }, { pts: inn.C, big: false }, { pts: p.pC2, big: true },
      { pts: p.pR1, big: true }, { pts: inn.R, big: false }, { pts: p.pR2, big: true }, { pts: p.gen2, big: true },
    ];
    rig.setFlows(flowsDef);
    phases = flowsDef.map(() => Math.random() * 0.01);
    A = rig.anchors();
  }
  /** Il passo di calcolo: piccolo rispetto al periodo della sorgente, a quello proprio del circuito e a L/R. */
  function hmax() {
    const T0 = 2 * Math.PI * Math.sqrt(cir.L * cir.C), Rt = cir.Rload() + cir.RL + R_OUT + R_WIRE;
    return Math.min(2.5e-4, 1 / (state.f * 120), T0 / 120, (0.5 * cir.L) / Rt);
  }
  const MAX_STEPS = 30000;
  function stepPhysics(sdt) {
    const acc = { q: 0, glow: 0, h: 0 };
    slowed = false;
    if (sdt <= 0) return acc;
    const hm = hmax();
    let n = Math.ceil(sdt / hm);
    if (n > MAX_STEPS) { n = MAX_STEPS; sdt = n * hm; slowed = true; }
    const h = sdt / n, coarseDt = 2e-4;
    for (let k = 0; k < n; k++) {
      cir.step(h, E, simT);
      simT += h;
      const i = cir.i;
      acc.q += i * h;
      if (cir.lamp) acc.glow += lampGlow(cir.T) * h;
      const e = E(simT);
      fine.push(simT, cir.v, i, e);
      if (simT - lastCoarse >= coarseDt) { lastCoarse = simT; coarse.push(simT, cir.v, i, e); }
    }
    acc.h = sdt;
    return acc;
  }
  /** Le misure su un numero intero di periodi appena passati: corrente efficace, fase della corrente rispetto alla f.e.m. */
  function measure(periods = 3) {
    const f = state.f, T = 1 / f, span = periods * T;
    const buf = fine.span() >= span ? fine : coarse.span() >= span ? coarse : null;
    if (!buf || !state.on) return null;
    const t1 = simT, t0 = t1 - span, w = 2 * Math.PI * f;
    let si = 0, sc = 0, s2 = 0, sg = 0, tp = null;
    for (let j = buf.at(t0); j < buf.len; j++) {
      const q = buf.idx(j), t = buf.t[q];
      if (t < t0) { tp = t; continue; }
      const dt = tp == null ? 0 : t - tp; tp = t;
      const i = buf.c.i[q], g = buf.c.g[q];
      si += i * Math.sin(w * t) * dt; sc += i * Math.cos(w * t) * dt; s2 += i * i * dt; sg += g * g * dt;
    }
    return { I: Math.sqrt(s2 / span), Vg: Math.sqrt(sg / span), phi: -Math.atan2(sc, si) };
  }

  // ───────────────────────── l'oscilloscopio ─────────────────────────
  let scopeShot = null;
  function autoset() {
    const pk1 = Math.max(0.05, state.A);
    let pk2 = 0.02;
    if (scopeShot && scopeShot.c2.y.length) for (const v of scopeShot.c2.y) pk2 = Math.max(pk2, Math.abs(v));
    if (state.shape === 'sine') { const a = actual(state.f); pk2 = Math.max(pk2 * 0.98, (state.A / a.Z) * a.Rload); }
    const pick = (pk) => VDIVS.indexOf(VDIVS.find((x) => x >= pk / 3.6) ?? VDIVS[VDIVS.length - 1]);
    const v1 = pick(pk1), v2 = state.xy ? pick(Math.max(pk2, 0.02)) : pick(pk2);
    const per = state.xy ? 1 : 2;
    const ti = TDIVS.indexOf(TDIVS.find((x) => x >= per / (10 * state.f) - 1e-12) ?? TDIVS[TDIVS.length - 1]);
    if (v1 !== state.v1I || v2 !== state.v2I || ti !== state.tI) { state.v1I = v1; state.v2I = v2; state.tI = ti; ui.refresh('v1I'); ui.refresh('v2I'); ui.refresh('tI'); }
  }
  function capture() {
    const tdiv = TDIVS[state.tI], Wd = 10 * tdiv, roll = tdiv >= 0.2;
    const buf = fine.span() > 2.2 * Wd + 2 / state.f ? fine : coarse;
    const now = simT, level = state.on ? 0 : null, ch1 = buf.c.g;
    let tA = now - Wd, tc = null, tc2 = null;
    if (!roll && level != null) {
      for (let j = buf.len - 1; j > 0; j--) {
        const a = buf.idx(j - 1), b = buf.idx(j), tb = buf.t[b];
        if (now - tb > 4 * Wd + 2 / state.f) break;
        if (ch1[a] < level && ch1[b] >= level) {
          const t = buf.t[a] + ((level - ch1[a]) / (ch1[b] - ch1[a] || 1)) * (tb - buf.t[a]);
          if (tc == null) { if (t + 0.9 * Wd <= now) tc = t; } else { tc2 = t; break; }
        }
      }
      if (tc != null) tA = tc - (state.xy ? 0 : 0.1 * Wd);
    }
    const tB = tA + Wd, x = [], t = [], ch = { g: [], R: [], L: [], C: [], i: [] };
    const j0 = buf.at(tA);
    let cnt = 0; for (let j = j0; j < buf.len && buf.t[buf.idx(j)] <= tB; j++) cnt++;
    const stride = Math.max(1, Math.floor(cnt / 1400));
    for (let j = j0; j < buf.len; j += stride) {
      const q = buf.idx(j), tt = buf.t[q];
      if (tt > tB) break;
      x.push((tt - tA) / Wd); t.push(tt - tA);
      for (const k of ['g', 'R', 'L', 'C', 'i']) ch[k].push(buf.c[k][q]);
    }
    // le misure, su un periodo intero fra due fronti
    let s1 = 0, s2 = 0, a1 = 0, b1 = 0, a2 = 0, b2 = 0, n = 0;
    const meas = { v1rms: null, v2rms: null, f: null, dphi: null };
    if (tc2 != null) {
      const fm = 1 / (tc - tc2), w = 2 * Math.PI * fm;
      for (let j = buf.at(tc2); j < buf.len; j++) {
        const q = buf.idx(j), tt = buf.t[q];
        if (tt < tc2) continue; if (tt > tc) break;
        const u = buf.c.g[q], v = buf.c.R[q], ph = w * (tt - tc2);
        s1 += u * u; s2 += v * v; a1 += u * Math.sin(ph); b1 += u * Math.cos(ph); a2 += v * Math.sin(ph); b2 += v * Math.cos(ph); n++;
      }
      if (n > 4) {
        meas.v1rms = Math.sqrt(s1 / n); meas.v2rms = Math.sqrt(s2 / n); meas.f = fm;
        if (state.shape === 'sine' && meas.v2rms > 1e-4) { let d = (Math.atan2(b2, a2) - Math.atan2(b1, a1)) * 180 / Math.PI; d = ((d + 540) % 360) - 180; meas.dphi = d; }
      }
    }
    return { x, t, ch, c1: { x, y: ch.g }, c2: { x, y: ch.R }, vdiv1: VDIVS[state.v1I], vdiv2: VDIVS[state.v2I], tdiv, roll, Wd, trig: level, meas, xy: state.xy };
  }

  // ───────────────────────── la scansione della frequenza ─────────────────────────
  let sweep = null, sweeps = [], cur = null;  // cur: la scansione in corso o l'ultima; sweeps: le precedenti
  const cfgKey = () => `${state.n}|${state.core}|${state.C}|${state.R}|${state.A}|${state.shape}`;
  const cfgName = () => (lamp() ? 'lampadina' : `R = ${state.R} Ω`) + (state.core ? ' · nucleo' : '');
  /** Il circuito montato adesso, fermato in un oggetto: per disegnare la curva teorica anche dopo aver cambiato i pezzi. */
  function model() { return { L: cir.L, C: cir.C, Rb: (lamp() ? LAMP.Rn : state.R) + coil.R + R_OUT + R_WIRE, fe: coreIn() * CORE.tanD, V: state.on ? state.A / Math.SQRT2 : 0 }; }
  function theory(m, f) { const w = 2 * Math.PI * f, XL = w * m.L, XC = 1 / (w * m.C), Rt = m.Rb + m.fe * XL; return { I: m.V / Math.hypot(Rt, XL - XC), phi: Math.atan2(XL - XC, Rt) }; }
  function sweepList() {
    const a = actual(state.f), f0 = a.f0, Q = Math.sqrt(a.L / a.C) / actual(f0).Rt;
    const lo = Math.max(F_MIN, f0 / 4), hi = Math.min(F_MAX, f0 * 4), out = [];
    for (let k = 0; k <= 18; k++) out.push(lo * (hi / lo) ** (k / 18));
    for (let k = -4; k <= 4; k++) { const f = f0 * (1 + k / (2.5 * Q)); if (f > lo && f < hi) out.push(f); }
    out.sort((x, y) => x - y);
    const res = [];
    for (const f of out) { const r = Number(f.toPrecision(3)); if (!res.length || r / res[res.length - 1] > 1.012) res.push(r); }
    return res;
  }
  function startSweep() {
    if (state.shape !== 'sine') { state.shape = 'sine'; ui.refresh('shape'); }
    state.on = true; state.speed = 1; ui.refresh('on'); ui.refresh('speed');
    if (cur && cur.pts.length) { sweeps.push(cur); if (sweeps.length > 3) sweeps.shift(); }
    cur = { key: cfgKey(), name: cfgName(), pts: [], model: model() };
    sweep = { list: sweepList(), k: -1 };
    state.sweep = true; ui.refresh('sweep');
    nextPoint();
  }
  function nextPoint() {
    sweep.k++;
    if (sweep.k >= sweep.list.length) { stopSweep(); return; }
    state.f = sweep.list[sweep.k]; ui.refresh('fl');
    const a = actual(state.f), tau = (2 * cir.L) / a.Rt;
    sweep.t0 = simT; sweep.real = 0; sweep.need = Math.max(7 * tau, 8 / state.f) + (lamp() ? 0.35 : 0);
  }
  function stopSweep() { sweep = null; if (state.sweep) { state.sweep = false; ui.refresh('sweep'); } }
  function stepSweep(dt) {
    if (!sweep) return;
    sweep.real += dt;
    if (simT - sweep.t0 < sweep.need || sweep.real < 0.3) return;
    const m = measure(Math.max(2, Math.min(20, Math.round(state.f * 0.02))));
    if (m) cur.pts.push({ f: state.f, I: m.I, phi: m.phi });
    nextPoint();
  }
  function clearSweeps() { stopSweep(); sweeps = []; cur = null; }

  // ───────────────────────── esperimenti classici ─────────────────────────
  let paused = false, seq = null, pendingView = null;
  const toRes = () => { state.f = Math.max(F_MIN, Math.min(F_MAX, Number(actual(state.f).f0.toPrecision(3)))); ui.refresh('fl'); };
  function applySet(o) {
    const before = cfgKey();
    Object.assign(state, o);
    if ('core' in o) rig.setCore(state.core);
    build();
    if (before !== cfgKey() && !sweep && cur && cur.key !== cfgKey() && cur.pts.length) { sweeps.push(cur); if (sweeps.length > 3) sweeps.shift(); cur = null; }
    ui.refresh(); ui.sync();
  }
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!st) { seq = null; return; }
    if (!seq.started) {
      seq.started = true; seq.t = 0; seq.need = st.wait || 0;
      if (st.set) applySet(st.set);
      if (st.fK) { if (st.fK === 1) toRes(); else { state.f = Number((actual(state.f).f0 * st.fK).toPrecision(3)); ui.refresh('fl'); } }
      if (st.sweep) startSweep();
    }
    seq.t += dt;
    if (st.waitSweep ? !sweep : seq.t >= seq.need - 1e-9) { seq.i++; seq.started = false; }
    if (seq.i >= seq.list.length) seq = null;
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const shown = { dmm: readV(0) };
  let meas = null;
  ui = createUI(state, {
    presets: PRESETS, views: VIEWS, VDIVS, TDIVS,
    text: {
      A: () => `${fmt.num(state.A, 2)} V di picco`,
      f: () => `${fmt.hz(state.f)} · f/f₀ = ${fmt.num(state.f / actual(state.f).f0, 2)}`,
      v1: () => `${fmt.volt(VDIVS[state.v1I])}/div`,
      v2: () => `${fmt.volt(VDIVS[state.v2I])}/div`,
      t: () => `${fmt.secs(TDIVS[state.tI])}/div`,
    },
  }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        seq = null; paused = false; held = false; stopSweep();
        const { clear, ...rest } = p[3];
        if (clear) clearSweeps();
        Object.assign(state, BASE_STATE, rest);
        rig.setCore(state.core);
        build();
        ui.refresh(); ui.sync();
        seq = { list: p[4], i: 0, started: false };
        pendingView = p[5];
        break;
      }
      case 'view': setView(arg); break;
      case 'n': case 'C': case 'R': seq = null; stopSweep(); applySet({}); break;
      case 'core': seq = null; stopSweep(); rig.setCore(state.core); applySet({}); break;
      case 'dmmAt': seq = null; build(); break;
      case 'shape': case 'A': seq = null; stopSweep(); ui.sync(); break;
      case 'fl': case 'on': case 'speed': seq = null; if (k !== 'speed') stopSweep(); break;
      case 'toRes': seq = null; stopSweep(); toRes(); break;
      case 'sweep': seq = null; if (state.sweep) startSweep(); else stopSweep(); break;
      case 'clear': clearSweeps(); break;
      case 'xy': case 'autoset': ui.refresh('v1I'); ui.refresh('v2I'); ui.refresh('tI'); break;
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
  let A = {};  // si riempie in build(), quando i pezzi sono montati
  tags.add('Generatore di funzioni', '', (o) => o.copy(A.gen));
  tags.add('Oscilloscopio · CH1 e CH2', '', (o) => o.copy(A.scope));
  const tagDmm = tags.add('', '', (o) => o.copy(A.dmm));
  const far = () => camera.position.distanceTo(stage.controls.target) > 0.5;
  const near = () => camera.position.distanceTo(stage.controls.target) < 0.5;
  tags.add('Pannello · morsetti 1–4', 'floor', (o) => o.copy(A.board), far);
  const tagL = tags.add('', 'nocase', (o) => o.copy(A.L), near);
  const tagC = tags.add('', 'nocase', (o) => o.copy(A.C), near);
  const tagR = tags.add('', 'nocase', (o) => o.copy(A.R), near);
  tags.add('Sonda CH1 · morsetto 1', 'nocase', (o) => o.copy(A.p1), near);
  tags.add('Sonda CH2 · morsetto 3', 'nocase', (o) => o.copy(A.p2), near);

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
    if (id === 'board') return fitPose(Vv(0.0, 0.85, 1).normalize(), box(-0.16, 0, 0.04, 0.2, 0.085, 0.165));
    if (id === 'scope') return fitPose(Vv(0.03, 0.42, 1).normalize(), box(-0.185, 0.02, -0.245, 0.145, 0.19, -0.245));
    if (id === 'meters') return fitPose(Vv(0.05, 0.75, 1).normalize(), box(-0.17, 0, -0.12, 0.44, 0.15, 0.17));
    return fitPose(Vv(0.14, 0.5, 1).normalize(), box(-0.58, 0, -0.45, 0.46, 0.19, 0.17));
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

  // ───────────────────────── i tasti del generatore, con il puntatore ─────────────────────────
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const KEYS = ['sine', 'square', 'tri'];
  let moveEv = null, down = null;
  function pickAt(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(KEYS.map((k) => rig.genKeys[k]), false)[0];
    if (!hit) return null;
    return KEYS.find((k) => rig.genKeys[k] === hit.object) || null;
  }
  canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
    down = null;
    if (moved >= 6 || dt >= 600) return;
    const p = pickAt(e);
    if (!p) return;
    seq = null; stopSweep(); state.shape = p; ui.refresh('shape'); ui.sync();
  });
  canvas.addEventListener('pointermove', (e) => { moveEv = e.buttons === 0 ? e : null; });
  canvas.addEventListener('pointerleave', () => { moveEv = null; canvas.classList.remove('pick'); });
  function stepHover() { if (!moveEv) return; canvas.classList.toggle('pick', !!pickAt(moveEv)); moveEv = null; }

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { if (!(e.target instanceof HTMLButtonElement)) { e.preventDefault(); seq = null; stopSweep(); state.on = !state.on; ui.refresh('on'); } }
    else if (k === 'p') paused = !paused;
    else if (k === 'r') { seq = null; stopSweep(); toRes(); }
    else if (k === 's') { seq = null; state.sweep = !state.sweep; if (state.sweep) startSweep(); else stopSweep(); }
    else if (k === 'x') { state.xy = !state.xy; ui.refresh('xy'); }
    else if (k === 'n') { seq = null; stopSweep(); state.core = !state.core; rig.setCore(state.core); applySet({}); }
    else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault(); seq = null; stopSweep();
      const s = k === 'arrowright' ? 1 : -1;
      state.f = Math.max(F_MIN, Math.min(F_MAX, Number((state.f * (e.shiftKey ? 1.25 : 1.02) ** s).toPrecision(3)))); ui.refresh('fl');
    } else if (k === 'arrowup' || k === 'arrowdown') {
      e.preventDefault(); seq = null; stopSweep();
      state.A = Math.max(0, Math.min(10, Math.round((state.A + (k === 'arrowup' ? 1 : -1) * (e.shiftKey ? 1 : 0.1)) * 100) / 100)); ui.refresh('A');
    } else if (k >= '1' && k <= '4') setView(VIEWS()[Number(k) - 1][0]);
  });

  // ───────────────────────── grafici ─────────────────────────
  const SWEEP_COL = ['rgba(198,42,30,0.35)', 'rgba(14,143,179,0.55)', 'rgba(122,63,181,0.55)'];
  function freqPlot(kind) {
    const f0 = actual(state.f).f0, list = [...sweeps, ...(cur ? [cur] : [])];
    let lo = Math.max(F_MIN, f0 / 4), hi = Math.min(F_MAX, f0 * 4);
    for (const s of list) for (const p of s.pts) { lo = Math.min(lo, p.f); hi = Math.max(hi, p.f); }
    lo = Math.max(F_MIN, lo / 1.05); hi = Math.min(F_MAX, hi * 1.05);
    const isRes = kind === 'res', val = (t) => (isRes ? t.I * 1000 : (t.phi * 180) / Math.PI);
    const curve = (m) => { const xs = [], ys = []; for (let k = 0; k <= 240; k++) { const f = lo * (hi / lo) ** (k / 240); xs.push(f); ys.push(val(theory(m, f))); } return { xs, ys }; };
    const series = [], points = [], guides = [], notes = [];
    // la curva del circuito montato adesso, se non c'è già quella di una scansione uguale
    const now = model(), mine = cur && cur.key === cfgKey();
    const th = curve(now);
    if (!mine) series.push({ x: th.xs, y: th.ys, color: COLORS.th, width: 2.5, dash: [8, 6] });
    let top = Math.max(...th.ys);
    list.forEach((s, j) => {
      const old = s !== cur, col = old ? SWEEP_COL[(list.length - 1 - j) % 3] : COLORS.pt, c = curve(s.model);
      series.push({ x: c.xs, y: c.ys, color: old ? col : COLORS.th, width: old ? 2 : 2.5, dash: [8, 6] });
      top = Math.max(top, ...c.ys);
      for (const p of s.pts) { points.push({ x: p.f, y: val(p), color: col, r: old ? 5 : 6.5 }); top = Math.max(top, val(p)); }
      if (isRes && list.length > 1) {
        const k = c.ys.indexOf(Math.max(...c.ys));
        notes.push({ x: c.xs[k], y: c.ys[k], text: s.name, color: old ? '#5b626c' : COLORS.pt, align: 'left', dx: 12, dy: -4 });
      }
    });
    const m = meas;
    if (m && !sweep && state.shape === 'sine') { points.push({ x: state.f, y: val(m), color: '#ffffff', r: 7, ring: COLORS.pt }); top = Math.max(top, val(m)); }
    const legend = [['teoria', COLORS.th], ['misure', COLORS.pt]];
    if (isRes) {
      top = Math.max(1, top * 1.18);
      guides.push({ x0: f0, y0: 0, x1: f0, y1: top, color: 'rgba(18,21,26,0.35)', dash: [3, 5] });
      notes.push({ x: f0, y: top * 0.07, text: `f₀ ${fmt.hz(f0)}`, align: 'left', dx: 8, color: '#2a2f36' });
      ui.drawPlot({ series, points, guides, notes, X0: lo, X1: hi, Y0: 0, Y1: top, xLog: true, xLabel: 'frequenza (Hz)', yLabel: 'corrente efficace (mA)', legend });
    } else {
      guides.push({ x0: f0, y0: -100, x1: f0, y1: 100, color: 'rgba(18,21,26,0.35)', dash: [3, 5] }, { x0: lo, y0: 0, x1: hi, y1: 0, color: 'rgba(18,21,26,0.3)', dash: [] });
      notes.push({ x: lo, y: -72, text: 'corrente in anticipo', align: 'left', dx: 8, color: COLORS.C }, { x: hi, y: 72, text: 'corrente in ritardo', align: 'right', dx: -8, color: COLORS.L });
      ui.drawPlot({ series, points, guides, notes, X0: lo, X1: hi, Y0: -100, Y1: 100, xLog: true, xLabel: 'frequenza (Hz)', yLabel: 'sfasamento φ (°)', legend });
    }
  }
  function drawPlot() {
    const kind = state.plotKind;
    if (kind === 'res' || kind === 'fase') { freqPlot(kind); return; }
    const sh = scopeShot;
    if (!sh || sh.x.length < 2) { ui.drawPlot({ empty: 'aspetta un istante…' }); return; }
    const Wd = sh.Wd, inMs = Wd < 2, xk = inMs ? 1000 : 1, xs = sh.t.map((t) => t * xk), X1 = Wd * xk;
    const xLabel = `tempo (${inMs ? 'ms' : 's'})`;
    const keys = kind === 'tempo' ? [['g', 'v gen (CH1)', COLORS.g], ['R', 'v R (CH2)', COLORS.R]] : [['R', 'v R', COLORS.R], ['L', 'v L', COLORS.L], ['C', 'v C', COLORS.C]];
    let pk = 0.05;
    for (const [k] of keys) for (const v of sh.ch[k]) pk = Math.max(pk, Math.abs(v));
    const series = keys.map(([k, , col]) => ({ x: xs, y: sh.ch[k], color: col, width: 3 }));
    if (kind === 'vlc') series.unshift({ x: xs, y: sh.ch.g, color: COLORS.g, width: 2, dash: [6, 5], alpha: 0.7 });
    ui.drawPlot({ series, X0: 0, X1, Y0: -pk * 1.2, Y1: pk * 1.2, xLabel, yLabel: 'tensione (V)', legend: kind === 'vlc' ? [['gen', COLORS.g], ...keys.map(([, t, c]) => [t, c])] : keys.map(([, t, c]) => [t, c]) });
  }

  // ───────────────────────── misure ─────────────────────────
  let dmmVal = 0;
  const sm = (s) => s.replace(/ (mV|V|mA|µA|A|mW|W|Hz|kHz|ms|s|µs|Ω|kΩ|mH|H|µF)$/, ' <small>$1</small>');
  function hud() {
    ui.setPause(paused ? 'Riprendi' : 'Pausa');
    ui.setHold(held);
    const N = nominal(parts(), state.f, lamp() ? lampR(cir.T) : undefined), a = actual(state.f), sine = state.shape === 'sine';
    const f0 = a.f0, Q = Math.sqrt(a.L / a.C) / actual(f0).Rt, r = state.f / f0;
    meas = measure(Math.max(2, Math.min(40, Math.round(state.f * 0.04))));
    const I = meas ? meas.I : 0, where = Math.abs(r - 1) < 0.25 / Q ? 'alla risonanza' : r < 1 ? 'sotto la risonanza' : 'sopra la risonanza';
    const status = !state.on ? 'uscita spenta' : sweep ? `scansione · ${sweep.k + 1} di ${sweep.list.length}` : sine ? where : state.shape === 'square' ? 'onda quadra' : 'onda triangolare';
    ui.setStatus(paused ? 'in pausa' : slowed ? `${status} · il calcolo rallenta` : status, !paused && state.on, !state.on);
    ui.setClock(fmt.hz(state.f).replace(/ (k?Hz)$/, ' <small>$1</small>'));
    const slow = state.speed < 1 ? ` · tempo ÷ ${fmt.num(Math.round(1 / state.speed), 0)}` : '';
    ui.setSide(`f₀ = ${fmt.hz(f0)}`, `I<sub>eff</sub> ${fmt.amp(I)}${slow}`);
    const Veff = state.A / Math.SQRT2, Ith = state.on ? Veff / a.Z : 0;
    const rot = sine && state.speed * state.f < 3 ? (2 * Math.PI * state.f * simT) % (2 * Math.PI) : 0;
    const ph = sine && state.on ? { VR: Ith * a.Rt, VL: Ith * a.XL, VC: Ith * a.XC, Vg: Veff, phi: a.phi } : null;
    const Ltxt = fmt.henry(a.L), Ctxt = fmt.farad(state.C * 1e-6), Rtxt = lamp() ? '' : fmt.ohm(state.R);
    ui.drawSchema({ n: state.n, core: state.core, C: state.C, R: state.R, lamp: lamp(), dmmAt: state.dmmAt, dmmTxt: vText(shown.dmm), i: cir.i, Iref: Math.max(1e-4, state.A / actual(f0).Rt), ph, rot, glow: eye.glow, on: state.on, Ltxt, Ctxt, Rtxt });
    ui.setSolution({ N, f: state.f, A: state.A, shape: state.shape, on: state.on, core: state.core, lamp: lamp(), Rgen: R_OUT + R_WIRE, f0true: f0 });
    ui.setBuild(`Il generatore spinge la corrente da 1 a 4 attraverso ${COILS[state.n].N} spire${state.core ? ' con il nucleo' : ''}, ${fmt.num(state.C, state.C < 1 ? 2 : 1)} µF e ${lamp() ? 'la lampadina' : `${state.R} Ω`}. CH1 guarda il generatore, CH2 ${lamp() ? 'la lampadina: la sua tensione segue la corrente' : 'il resistore: la sua tensione è R · i, una copia della corrente'}.`);
    const m = scopeShot?.meas, dphi = m?.dphi;
    const cells = [
      { k: 'Frequenza', v: sm(fmt.hz(state.f)), s: `f / f₀ = ${fmt.num(r, 2)}` },
      { k: 'Corrente efficace', p: 3, v: sm(fmt.amp(I)), s: sine ? `teoria ${fmt.amp(Ith)}` : 'su qualche periodo' },
    ];
    if (sine) {
      cells.push({ k: 'Impedenza', v: sm(fmt.ohm(a.Z)), s: `X<sub>L</sub> − X<sub>C</sub> = ${fmt.ohm(a.XL - a.XC).replace('-', '−')}` });
      cells.push({ k: 'Sfasamento', v: dphi != null ? fmt.deg((-dphi * Math.PI) / 180) : '–', s: dphi == null ? 'φ fra tensione e corrente' : Math.abs(dphi) < 3 ? 'in fase: risonanza' : dphi > 0 ? 'corrente in anticipo' : 'corrente in ritardo' });
    } else {
      const al = a.Rt / (2 * a.L), w0 = 2 * Math.PI * f0, wd2 = w0 * w0 - al * al;
      cells.push({ k: 'Oscillazione', v: wd2 > 0 ? sm(fmt.hz(Math.sqrt(wd2) / (2 * Math.PI))) : '–', s: wd2 > 0 ? 'dopo ogni salto' : 'sovrasmorzato' });
      cells.push({ k: 'Smorzamento', v: sm(fmt.secs(1 / al)), s: 'τ = 2L / R<sub>tot</sub>' });
    }
    cells.push({ k: 'Multimetro', p: 2, v: sm(vText(shown.dmm)), s: `V~ ${{ g: 'sul generatore', L: 'sulla bobina', C: 'sul condensatore', R: lamp() ? 'sulla lampadina' : 'sul resistore' }[state.dmmAt]}` });
    cells.push({ k: 'Fattore di merito', p: 2, v: fmt.num(Q, Q < 10 ? 2 : 1), s: `banda f₀/Q = ${fmt.hz(f0 / Q)}` });
    ui.setMetrics(cells);
    tags.setText(tagDmm, `Multimetro · ${{ g: 'sul generatore', L: 'sulla bobina', C: 'sul condensatore', R: lamp() ? 'sulla lampadina' : 'sul resistore' }[state.dmmAt]}`);
    tags.setText(tagL, `Bobina · ${state.n} spire · ${Ltxt}`);
    tags.setText(tagC, `Condensatore · ${fmt.num(state.C, state.C < 1 ? 2 : state.C % 1 ? 1 : 0)} µF`);
    tags.setText(tagR, lamp() ? 'Lampadina · 6 V 0,6 W' : `Resistore · ${state.R} Ω 5 W`);
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0, scopeTimer = 0, readTimer = 1;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    if (!paused) { stepSeq(dt); stepSweep(dt); }
    rig.stepCore(dt);
    applyCore();
    const sdt = paused ? 0 : dt * state.speed;
    const acc = stepPhysics(sdt);
    if (pendingView) { setView(pendingView); pendingView = null; }
    if (acc.h > 0) {
      if (cir.lamp) eye.glow += (acc.glow / acc.h - eye.glow) * Math.min(1, dt / 0.03);
      const Iref = Math.max(1e-4, state.A / actual(actual(state.f).f0).Rt);
      const ph = (0.05 / Iref) * (acc.q / state.speed);
      for (let j = 0; j < phases.length; j++) phases[j] += flowsDef[j].big ? ph : ph * 0.3;
    }
    if (!cir.lamp) eye.glow = 0;
    rig.showLoad({ T: cir.T, glow: eye.glow });
    readTimer += dt;
    if (readTimer > 0.33) {
      readTimer = 0;
      dmmVal = cir.dmm(state.dmmAt, 'ac');
      shown.dmm = readV(dmmVal);
      rig.drawMeter(rig.dmm, { ...shown.dmm, mode: 'ac' });
    }
    rig.drawGen({ shape: state.shape, f: state.f, A: state.A, off: 0, Vdc: 0, on: state.on });
    if (state.autoset) autoset();
    scopeTimer += dt;
    if (scopeTimer > 0.033 || !scopeShot) {
      scopeTimer = 0;
      if (!held || !scopeShot) scopeShot = capture();
      rig.drawScope({ ...scopeShot, xy: state.xy, run: !held && !paused });
    }
    stepHover();
    rig.drawDots(state.dots, flowsDef.map((_, j) => (state.on ? phases[j] : null)));
    stage.outlined = state.outline ? [rig.coilG, rig.capG, rig.resG] : [];
    stage.update(dt);
    tags.update(camera, window.innerWidth, window.innerHeight, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.08) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  stage.setAmbient(0.04 + 0.96 * state.ambient);
  rig.setCore(state.core, true);
  build();
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  A = rig.anchors();
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = {
    state, ui, stage, rig, cir, THREE, plotView, setView, setPaused: (v) => { paused = v; }, simT: () => simT, shot: () => scopeShot, eye: () => eye, seq: () => seq,
    stopSeq: () => { seq = null; }, shown: () => shown, meas: () => meas, sweep: () => sweep, cur: () => cur, sweeps: () => sweeps, actual,
    preset: (id) => { const b = [...document.querySelectorAll('#presets .btn')].find((x) => x.dataset.id === id); b?.click(); },
  };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
