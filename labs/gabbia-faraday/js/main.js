// main.js — La gabbia e il pozzo di Faraday
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { World, GEN, CAGE, PAIL, METER, POST, WAND, SCOPE } from './physics.js';
import { Rig, WAND_REST, WAND_LEN, PROBE_DIR, BASEBOX, CUT, spots } from './rig.js';
import { createUI, fmt } from './ui.js';

const DEG = Math.PI / 180;
const BASE = { exp: 'cage', motor: false, vmax: 40, dist: 60, cageOn: false, link: 'none', depth: 12, cut: true, plotKind: 'th' };
const state = { ...BASE, charges: true, field: false, outline: false, labels: true, quality: 'low' };
const EXPD = { cage: { dist: 60, plotKind: 'th' }, pail: { dist: 55, plotKind: 'meter' } };
const POS = '#d8342a', NEG = '#2c67dc', GOLD = '#c9962a', GREY = '#5d6570', INK = '#2a2f36', VIOLET = '#7b5cc4', TEAL = '#2b8a83';
const UNIT = { cage: 12e-9, pail: 1.5e-9 }, UNIT_SCOPE = 0.12e-9;

// esperimenti classici: [id, testo, descrizione, esperienza, impostazioni, passi, inquadratura]
const GEN_ON = [{ set: { motor: true } }, { wait: 3.5 }];
const PRESETS = [
  ['gen', 'Il generatore acceso', 'Acceso il motore, la cinghia porta carica sulla cupola e la tensione sale verso il massimo, sempre più piano. L\'asta di scarica, collegata a terra, fa scoccare la scintilla prima ancora di toccare', 'cage', {}, [{ wait: 0.5 }, { set: { motor: true } }, { wait: 5.5 }, { set: { motor: false } }, { wait: 0.5 }, { wand: 'dome' }, { wait: 1.5 }], 'gen'],
  ['shield', 'La gabbia ferma il campo', 'Con il generatore acceso le foglie si aprono: il campo della cupola separa le cariche dell\'elettroscopio. Posata la gabbia, sulla rete compaiono le cariche indotte e le foglie si richiudono. Tolta la gabbia, si riaprono', 'cage', {}, [...GEN_ON, { wait: 2 }, { set: { cageOn: true } }, { wait: 5.5 }, { set: { cageOn: false } }, { wait: 4.5 }], 'overview'],
  ['charged', 'Gabbia carica, dentro niente', 'La gabbia, posata sull\'elettroscopio, è collegata alla cupola con un cavo e si carica a decine di kilovolt. Le striscioline fuori si sollevano, quelle dentro restano giù, e le foglie restano chiuse: dentro la carica non c\'è', 'cage', { cageOn: true, link: 'dome' }, [{ set: { motor: true } }, { wait: 8 }, { set: { motor: false } }, { wait: 1 }, { wand: 'dome' }, { wait: 2 }], 'cage'],
  ['earth', 'La gabbia a terra', 'Collegata a terra, la gabbia prende dalla terra la carica negativa che la cupola attira: le striscioline dalla parte del generatore si sollevano appena. Dentro non cambia niente. Tolta la gabbia, con il piatto a terra, le foglie si spalancano', 'cage', { cageOn: true, link: 'ground', dist: 45 }, [...GEN_ON, { wait: 3 }, { set: { cageOn: false } }, { wait: 4.5 }, { set: { cageOn: true } }, { wait: 4.5 }], 'overview'],
  ['pail', 'Il pozzo di Faraday', 'La sferetta, caricata sulla cupola, scende nel pozzo azzerato: sulla faccia interna compare una carica opposta alla sua, su quella esterna una uguale. Ben dentro, la lettura non cambia più con la profondità. Toccato il fondo resta la stessa: tutta la carica è passata al pozzo, e la sferetta esce scarica', 'pail', {}, [...GEN_ON, { probe: 'dome' }, { set: { motor: false } }, { wand: 'dome' }, { wand: 'pail' }, { set: { depth: 6 } }, { wait: 2 }, { set: { depth: -3 } }, { wait: 2 }, { set: { depth: -10 } }, { wait: 2.5 }, { probe: 'bottom' }, { wait: 1 }, { set: { depth: 20 } }, { wait: 2.5 }], 'pail'],
  ['sum', 'La carica si somma', 'Con il generatore acceso e il pozzo azzerato, la sferetta porta tre volte la carica della cupola sul fondo: a ogni viaggio la lettura sale dello stesso tanto, e la sferetta torna sempre scarica', 'pail', {}, [...GEN_ON, { wand: 'pail' }, { probe: 'dome' }, { probe: 'bottom' }, { probe: 'dome' }, { probe: 'bottom' }, { probe: 'dome' }, { probe: 'bottom' }, { set: { depth: 20 } }, { wait: 1.5 }], 'pail'],
  ['outside', 'Fuori sì, dentro no', 'Il pozzo viene caricato, poi la sferetta scaricata a terra. Toccato il fondo, dentro, la sferetta esce scarica. Toccata la parete di fuori, esce carica: la carica di un conduttore sta tutta sulla faccia esterna', 'pail', {}, [...GEN_ON, { probe: 'dome' }, { probe: 'bottom' }, { probe: 'dome' }, { probe: 'bottom' }, { set: { motor: false } }, { wand: 'dome' }, { probe: 'ground' }, { probe: 'bottom' }, { set: { depth: 20 } }, { wait: 2 }, { probe: 'outside' }, { set: { depth: 20 } }, { wait: 2.5 }], 'pail'],
  ['induce', 'Senza toccare', 'La sferetta carica entra nel pozzo ed esce senza toccarlo: la lettura sale e, quando la sferetta si allontana, ridiscende. Il pozzo non ha preso carica: le sue cariche si sono solo separate fra la faccia interna e quella esterna', 'pail', {}, [...GEN_ON, { probe: 'dome' }, { set: { motor: false } }, { wand: 'dome' }, { wand: 'pail' }, { set: { depth: -10 } }, { wait: 3 }, { set: { depth: 20 } }, { wait: 3 }, { set: { depth: -10 } }, { wait: 3 }, { set: { depth: 20 } }, { wait: 2 }], 'pail'],
];
const VIEWS = { cage: [['overview', 'Panoramica'], ['cage', 'Gabbia'], ['scope', 'Elettroscopio'], ['gen', 'Generatore']], pail: [['overview', 'Panoramica'], ['pail', 'Pozzo'], ['meter', 'Elettrometro'], ['gen', 'Generatore']] };
const KINDS = {
  cage: [['th', 'foglie e strisce', 'L\'apertura delle foglie e delle striscioline di carta, fuori e dentro la gabbia'], ['V', 'potenziali', 'Il potenziale della cupola, della gabbia e dell\'elettroscopio']],
  pail: [['meter', 'elettrometro', 'La lettura dell\'elettrometro e la profondità della sferetta'], ['q', 'cariche', 'La carica della sferetta e quelle sulla faccia interna ed esterna del pozzo']],
};
const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const smooth = (k) => k * k * (3 - 2 * k);

/** Un oggetto portato a mano lungo una serie di punti: {tip, dir?, v, hold}. */
class Mover {
  constructor(tip, dir) { this.tip = tip.slice(); this.dir = dir ? dir.slice() : null; this.list = []; this.seg = null; }
  go(list) { this.list = list.slice(); this.seg = null; }
  get busy() { return this.list.length > 0 || !!this.seg; }
  step(dt) {
    if (!this.seg) {
      const it = this.list.shift();
      if (!it) return;
      const L = Math.hypot(it.tip[0] - this.tip[0], it.tip[1] - this.tip[1], it.tip[2] - this.tip[2]);
      this.seg = { it, a: this.tip.slice(), da: this.dir && this.dir.slice(), L, s: 0, hold: it.hold || 0 };
    }
    const S = this.seg, it = S.it;
    S.s += (it.v || 0.3) * dt;
    const f = S.L < 1e-6 ? 1 : Math.min(1, S.s / S.L), k = it.lin ? f : smooth(f);
    for (let i = 0; i < 3; i++) this.tip[i] = S.a[i] + (it.tip[i] - S.a[i]) * k;
    if (this.dir && it.dir) { const d = S.da.map((x, i) => x + (it.dir[i] - x) * k); const n = nrm(d); this.dir = n; }
    if (f >= 1) { S.hold -= dt; if (S.hold <= 0) this.seg = null; }
  }
}

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-1.4, 3.4, 2.6], keyTarget: [0, 0.2, 0], shadowBox: [-1.3, 1.3, 1.3, -1.3], shadowFar: 8, fog: [8, 55] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  const rig = new Rig();
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));
  let world, S, cageC = 0;
  let paused = false, view = 'overview', pendingView = null, seq = null, drag = null, probeMode = 'aim';
  let simT = 0, nextS = 0, plotDirty = true, rec = [], spark = null, fieldT = 0;
  const look = { signPx: 12 };
  const wand = new Mover(WAND_REST.tip, WAND_REST.dir);
  const probe = new Mover([0, 0, 0]);
  let wandAct = null, probeAct = null;

  // ───────────────────────── montaggio ─────────────────────────
  const aimPos = () => [S.xs, PAIL.rim + state.depth / 100, 0];
  function build(keep) {
    const old = world;
    world = new World(state.exp, state.dist / 100);
    if (keep && old && old.exp === world.exp) { world.Q.set(old.Q); world.qp = old.qp; }
    rig.build(state.exp, state.dist / 100);
    S = spots(state.exp, state.dist / 100);
    cageC = state.cageOn ? 1 : 0; world.setCage(cageC);
    if (state.exp === 'pail') { probe.tip = aimPos(); probe.list = []; probe.seg = null; probeAct = null; probeMode = 'aim'; }
    rig.setCut(state.cut);
    plotDirty = true;
  }

  // ───────────────────────── l'asta di scarica ─────────────────────────
  function wandTo(where) {
    if (wandAct) return;
    let tip, dir;
    if (where === 'pail') {
      const a = 2.62;
      tip = [S.xs + PAIL.r * Math.cos(a), PAIL.rim + WAND.rb + 0.0004, PAIL.r * Math.sin(a)]; dir = nrm([Math.cos(a) * 0.55, 0.8, Math.sin(a) * 0.55]);
    } else {
      const u = nrm([0.95, 0.12, 0.3]);
      tip = add([GEN.x, GEN.y, 0], u, GEN.R + WAND.rb); dir = nrm([u[0], -0.7, u[2] + 0.25]);
    }
    const pre = where === 'pail' ? add(tip, [0, 1, 0], 0.07) : add(tip, nrm([0.95, 0.12, 0.3]), 0.08);
    wand.go([{ tip: pre, dir, v: 0.45 }, { tip, dir, v: 0.07, lin: true, hold: 0.6 }, { tip: pre, dir, v: 0.2 }, { tip: WAND_REST.tip, dir: WAND_REST.dir, v: 0.45 }]);
    wandAct = where;
  }

  // ───────────────────────── la sferetta ─────────────────────────
  const b0 = () => PAIL.rim - PAIL.h;
  const insidePail = (p) => Math.hypot(p[0] - S.xs, p[2]) < PAIL.r && p[1] < PAIL.rim + 0.002;
  /** Un percorso da a a b che non attraversa il pozzo: si esce e si entra dall'alto. */
  function route(a, b) {
    const up = PAIL.rim + PAIL.Rp + 0.035, pts = [];
    const inA = insidePail(a), inB = insidePail(b), lowA = a[1] < up, lowB = b[1] < up;
    if (inA && inB) return [{ tip: b }];
    if (lowA) { if (inA) pts.push({ tip: [S.xs, a[1], 0] }, { tip: [S.xs, up, 0] }); else pts.push({ tip: [a[0], up, a[2]] }); }
    if (lowB) { if (inB) pts.push({ tip: [S.xs, up, 0] }); else pts.push({ tip: [b[0], up, b[2]] }); }
    pts.push({ tip: b });
    return pts;
  }
  function probeTo(where) {
    if (state.exp !== 'pail' || probeAct) return;
    if (drag) endDrag();
    const Rp = PAIL.Rp, a = probe.tip.slice();
    let list;
    if (where === 'dome') {
      const u = nrm([0.83, -0.56, 0]), c = add([GEN.x, GEN.y, 0], u, GEN.R + Rp), pre = add(c, [1, 0, 0], 0.06);
      list = [...route(a, pre), { tip: c, v: 0.08, lin: true, hold: 0.5 }, { tip: pre, v: 0.2 }, ...route(pre, aimPos())];
    } else if (where === 'bottom') {
      const c = [S.xs, b0() + Rp, 0], pre = [S.xs, b0() + Rp + 0.03, 0];
      list = [...route(a, pre), { tip: c, v: 0.06, lin: true, hold: 0.5 }, ...route(c, state.depth < -2 ? aimPos() : [S.xs, PAIL.rim - 0.06, 0])];
    } else if (where === 'outside') {
      const y = PAIL.rim - 0.014, ph = 1.05, at = (d) => [S.xs + d * Math.sin(ph), y, d * Math.cos(ph)], c = at(PAIL.r + Rp), pre = at(PAIL.r + Rp + 0.014);
      list = [...route(a, pre), { tip: c, v: 0.05, lin: true, hold: 0.5 }, { tip: pre, v: 0.1 }, ...route(pre, aimPos())];
    } else {
      const c = add(S.post, [0, 1, 0], POST.r + Rp), pre = add(c, [0, 1, 0], 0.04);
      list = [...route(a, pre), { tip: c, v: 0.07, lin: true, hold: 0.5 }, ...route(c, aimPos())];
    }
    probe.go(list.map((x) => ({ v: 0.32, ...x })));
    probeAct = where; probeMode = 'aim';
  }
  /** La sferetta trascinata non entra nella cupola, nel pozzo (se non dall'alto), nel paletto, nel pavimento. */
  function constrain(prev, p) {
    const Rp = PAIL.Rp, r = PAIL.r, xs = S.xs, b = b0();
    p[0] = Math.min(S.xs + METER.dx - 0.1, Math.max(GEN.x - 0.15, p[0])); p[1] = Math.min(0.85, Math.max(Rp + 0.003, p[1])); p[2] = Math.min(0.25, Math.max(-0.15, p[2]));
    // la cupola e la sfera del paletto
    for (const [c, R] of [[[GEN.x, GEN.y, 0], GEN.R], [S.post, POST.r]]) {
      const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = Math.hypot(...d);
      if (l < R + Rp) { const k = (R + Rp) / Math.max(l, 1e-6); for (let i = 0; i < 3; i++) p[i] = c[i] + d[i] * k; }
    }
    { const dx = p[0] - S.post[0], dz = p[2] - S.post[2], h = Math.hypot(dx, dz), m = 0.004 + Rp; if (p[1] < S.post[1] && h < m) { const k = m / Math.max(h, 1e-6); p[0] = S.post[0] + dx * k; p[2] = S.post[2] + dz * k; } }
    // la colonna del generatore
    { const dx = p[0] - GEN.x, dz = p[2], h = Math.hypot(dx, dz), m = 0.036 + Rp; if (p[1] < GEN.col && h < m) { const k = m / Math.max(h, 1e-6); p[0] = GEN.x + dx * k; p[2] = dz * k; } }
    if (Math.abs(p[0] - GEN.x) < BASEBOX.w / 2 + Rp && Math.abs(p[2]) < BASEBOX.d / 2 + Rp) p[1] = Math.max(p[1], BASEBOX.h + Rp);
    // il pozzo
    const wasIn = insidePail(prev), dx = p[0] - xs, dz = p[2];
    let rho = Math.hypot(dx, dz);
    const setRho = (q) => { const k = q / Math.max(rho, 1e-6); p[0] = xs + dx * k; p[2] = dz * k; rho = q; };
    if (p[1] < PAIL.rim) {
      if (wasIn) { if (rho > r - Rp) setRho(r - Rp); p[1] = Math.max(p[1], b + Rp); }
      else if (p[1] > b - Rp && rho < r + Rp) setRho(r + Rp);
      else if (p[1] <= b - Rp && rho < 0.045 + Rp) setRho(0.045 + Rp);
    }
    const er = rho - r, ey = p[1] - PAIL.rim, de = Math.hypot(er, ey);
    if (de < Rp) { const k = Rp / Math.max(de, 1e-6); setRho(r + er * k); p[1] = PAIL.rim + ey * k; }
    return p;
  }

  // ───────────────────────── esperimenti classici ─────────────────────────
  function apply(set) {
    const rebuild = ('exp' in set && set.exp !== state.exp) || ('dist' in set && set.dist !== state.dist);
    Object.assign(state, set);
    if (rebuild) build(true);
    ui.refresh(); ui.sync();
    plotDirty = true;
  }
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!st) { seq = null; return; }
    if (!seq.started) {
      seq.started = true; seq.t = 0;
      if (st.set) apply(st.set);
      if (st.wand) wandTo(st.wand);
      if (st.probe) probeTo(st.probe);
    }
    seq.t += dt;
    const done = st.wait ? seq.t >= st.wait : st.wand ? !wandAct : st.probe ? !probeAct : 'cageOn' in (st.set || {}) ? Math.abs(cageC - (state.cageOn ? 1 : 0)) < 1e-6 : true;
    if (done) { seq.i++; seq.started = false; if (seq.i >= seq.list.length) seq = null; }
  }
  function resetAll() {
    seq = null; paused = false; wandAct = null; probeAct = null; if (drag) endDrag();
    wand.list = []; wand.seg = null; wand.tip = WAND_REST.tip.slice(); wand.dir = WAND_REST.dir.slice();
    Object.assign(state, { motor: false, cageOn: false, link: 'none', depth: 12 });
    build(false);
    ui.refresh(); ui.sync();
    rec = []; simT = 0; nextS = 0; plotDirty = true; spark = null; rig.spark.clear();
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const ui = createUI(state, { presets: PRESETS, views: () => VIEWS[state.exp], kinds: () => KINDS[state.exp] }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        const exp = p[3];
        Object.assign(state, BASE, EXPD[exp], { exp }, p[4], { motor: false });
        resetAllKeep();
        seq = { list: p[5], i: 0, started: false };
        pendingView = p[6];
        break;
      }
      case 'exp':
        seq = null; paused = false; wandAct = null; probeAct = null;
        Object.assign(state, EXPD[state.exp], { cageOn: false, link: 'none', depth: 12 });
        wand.list = []; wand.seg = null; wand.tip = WAND_REST.tip.slice(); wand.dir = WAND_REST.dir.slice();
        build(false); rec = []; simT = 0; nextS = 0;
        ui.refresh(); ui.sync(); setView('overview');
        break;
      case 'dist': seq = null; build(true); setView(view); break;
      case 'depth': seq = null; if (state.exp === 'pail') { if (probeMode === 'free' || Math.hypot(probe.tip[0] - S.xs, probe.tip[2]) > 0.003) { probeAct = null; probe.go(route(probe.tip, aimPos()).map((x) => ({ v: 0.35, ...x }))); probeAct = 'move'; } probeMode = 'aim'; } break;
      case 'cut': rig.setCut(state.cut); break;
      case 'motor': case 'cageOn': case 'link': case 'vmax': seq = null; break;
      case 'view': setView(arg); break;
      case 'go': seq = null; state.motor = !state.motor; ui.refresh('motor'); break;
      case 'act': seq = null; if (state.exp === 'cage') { state.cageOn = !state.cageOn; ui.refresh('cageOn'); } else probeTo('bottom'); break;
      case 'discharge': seq = null; state.motor = false; ui.refresh('motor'); wandTo('dome'); break;
      case 'zero': seq = null; wandTo('pail'); break;
      case 'pDome': seq = null; probeTo('dome'); break;
      case 'pBottom': seq = null; probeTo('bottom'); break;
      case 'pOut': seq = null; probeTo('outside'); break;
      case 'pGround': seq = null; probeTo('ground'); break;
      case 'clearAll': world.dischargeAll(); plotDirty = true; break;
      case 'pause': togglePause(); break;
      case 'reset': resetAll(); break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      default: break;
    }
  });
  function resetAllKeep() {
    paused = false; wandAct = null; probeAct = null; if (drag) endDrag();
    wand.list = []; wand.seg = null; wand.tip = WAND_REST.tip.slice(); wand.dir = WAND_REST.dir.slice();
    build(false);
    ui.refresh(); ui.sync();
    rec = []; simT = 0; nextS = 0; plotDirty = true; spark = null; rig.spark.clear();
  }
  function togglePause() { paused = !paused; }

  // ───────────────────────── etichette ─────────────────────────
  const tag = (text, cls, pos, vis) => tags.add(text, cls, pos, vis);
  const isCage = () => state.exp === 'cage', isPail = () => state.exp === 'pail';
  tag('Generatore di Van de Graaff', 'floor', (o) => o.set(GEN.x, 0, BASEBOX.d / 2 + 0.02), () => view === 'overview' || view === 'gen');
  tag('Cupola', '', (o) => o.set(GEN.x - 0.07, GEN.y + 0.085, 0.02), () => view === 'gen');
  tag('Cinghia di gomma', '', (o) => o.set(GEN.x - 0.035, 0.3, 0.03), () => view === 'gen');
  const wandTag = tag('Asta di scarica', '', (o) => { o.set(...add(wand.tip, wand.dir, WAND_LEN * 0.6)); }, () => view === 'gen' || view === 'overview');
  tag('Gabbia di Faraday', '', (o) => o.set(world.cage.x - 0.05, world.cage.dy + CAGE.y0 + CAGE.h + 0.02, 0.06), () => isCage() && view !== 'gen');
  tag('Elettroscopio', 'floor', (o) => o.set(S.xs, CAGE.y0, 0.14), () => isCage() && (view === 'overview' || view === 'scope') && cageC < 0.5);
  tag('Foglie d\'oro', '', (o) => o.set(S.xs - 0.03, CAGE.y0 + SCOPE.hinge - 0.035, 0.02), () => isCage() && view === 'scope');
  tag('Carta velina', '', (o) => o.set(world.cage.x + CAGE.r + 0.03, world.cage.dy + CAGE.y0 + 0.24, 0.06), () => isCage() && view === 'cage');
  tag('Presa di terra', 'floor alt', (o) => o.set(S.earth[0], 0, S.earth[2] + 0.03), () => isCage() && (view === 'overview' || state.link === 'ground'));
  tag('Pozzo di Faraday', 'floor', (o) => o.set(S.xs, 0, 0.085), () => isPail() && view !== 'gen' && view !== 'meter');
  tag('Elettrometro', 'floor alt', (o) => o.set(S.meter, 0, 0.07), () => isPail() && view !== 'gen');
  tag('Paletto di terra', 'floor alt', (o) => o.set(S.post[0], 0, 0.03), () => isPail() && (view === 'overview' || view === 'pail'));
  const probeTag = tag('Sferetta di prova', '', (o) => o.set(...add(probe.tip, PROBE_DIR, 0.17)), () => isPail() && !drag && view !== 'meter');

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
    const right = state.exp === 'cage' ? S.park + 0.14 : S.meter + 0.08;
    if (id === 'gen') return fitPose(V(0.32, 0.2, 1).normalize(), box(GEN.x - 0.12, 0, -0.09, GEN.x + 0.24, GEN.y + GEN.R + 0.01, 0.2));
    if (id === 'cage') return fitPose(V(0.1, 0.3, 1).normalize(), box(S.xs - 0.14, 0, -0.14, S.park + 0.14, CAGE.y0 + CAGE.h + 0.03, 0.14));
    if (id === 'scope') return fitPose(V(0.16, 0.2, 1).normalize(), box(S.xs - 0.1, CAGE.y0 + 0.02, -0.05, S.xs + 0.1, CAGE.y0 + 0.29, 0.05));
    if (id === 'pail') return fitPose(V(0.12, 0.32, 1).normalize(), box(S.post[0] - 0.04, 0, -0.08, S.meter + 0.08, PAIL.rim + 0.24, 0.1));
    if (id === 'meter') return fitPose(V(0.12, 0.16, 1).normalize(), box(S.meter - 0.09, 0.08, -0.03, S.meter + 0.09, 0.34, 0.05));
    return fitPose(V(0.1, 0.3, 1).normalize(), box(GEN.x - 0.12, 0, -0.12, right, GEN.y + GEN.R, 0.22));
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

  // ───────────────────────── trascinare la sferetta ─────────────────────────
  const proxy = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.26, 4, 8).translate(0, 0.14, 0), new THREE.MeshBasicMaterial());
  proxy.visible = false; scene.add(proxy);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitP = new THREE.Vector3(), camDir = new THREE.Vector3();
  function pick(e) {
    if (state.exp !== 'pail') return null;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    proxy.position.set(...probe.tip); proxy.quaternion.setFromUnitVectors(V(0, 1, 0), V(...PROBE_DIR)); proxy.updateMatrixWorld();
    const h = ray.intersectObject(proxy, false);
    return h[0] ? h[0].point : null;
  }
  function endDrag() {
    if (!drag) return;
    try { canvas.releasePointerCapture(drag.id); } catch { /* già rilasciato */ }
    drag = null; stage.controls.enabled = true; canvas.classList.remove('grabbing');
    // vicino all'asse del pozzo, la sferetta torna a seguire il cursore dell'altezza
    if (Math.hypot(probe.tip[0] - S.xs, probe.tip[2]) < 0.012) { state.depth = Math.max(-14, Math.min(20, Math.round((probe.tip[1] - PAIL.rim) * 100))); probeMode = 'aim'; ui.refresh('depth'); }
  }
  canvas.addEventListener('pointerdown', (e) => {
    stage.cancelTween();
    if (e.button !== 0) return;
    const h = pick(e);
    if (!h || probeAct) return;
    e.stopImmediatePropagation(); e.preventDefault();
    seq = null;
    camera.getWorldDirection(camDir);
    drag = { id: e.pointerId, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, h), off: V(...probe.tip).sub(h) };
    probeMode = 'free';
    canvas.setPointerCapture(e.pointerId); stage.controls.enabled = false; canvas.classList.add('grabbing');
  }, { capture: true });
  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(drag.plane, hitP)) {
        // a piccoli passi, così non si salta attraverso le pareti
        const goal = hitP.add(drag.off).toArray(), a = probe.tip.slice(), n = Math.max(1, Math.ceil(Math.hypot(goal[0] - a[0], goal[1] - a[1], goal[2] - a[2]) / 0.004));
        let p = a;
        for (let i = 1; i <= n; i++) p = constrain(p, a.map((x, j) => x + ((goal[j] - x) * i) / n));
        probe.tip = p;
      }
      return;
    }
    if (e.buttons) return;
    canvas.classList.toggle('grab', !!pick(e));
  });
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); if (e.target instanceof HTMLButtonElement) e.target.blur(); document.getElementById('go').click(); }
    else if (k === 'p') togglePause();
    else if (k === 'c' && state.exp === 'cage') document.getElementById('act').click();
    else if (k === 't' && state.exp === 'pail') document.getElementById('act').click();
    else if (k === 's') document.getElementById('discharge').click();
    else if (k === 'r') resetAll(); else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k >= '1' && k <= '4') setView(VIEWS[state.exp][Number(k) - 1][0]);
  });

  // ───────────────────────── le cariche sulla scena ─────────────────────────
  const signs = [], tv = new THREE.Vector3(), ta = new THREE.Vector3(), tb = new THREE.Vector3(), tn = new THREE.Vector3();
  const push = (x, y, z, s, min) => signs.push({ x, y, z, s, min });
  function cap(c, R, n, s, spread = 0.75, min) {
    tn.copy(camera.position).sub(c).normalize();
    ta.set(0, 1, 0).cross(tn); if (ta.lengthSq() < 1e-6) ta.set(1, 0, 0); ta.normalize(); tb.copy(tn).cross(ta);
    for (let i = 0; i < n; i++) {
      const rho = spread * Math.sqrt((i + 0.5) / n), phi = i * 2.39996;
      tv.copy(tn).multiplyScalar(Math.sqrt(1 - rho * rho)).addScaledVector(ta, rho * Math.cos(phi)).addScaledVector(tb, rho * Math.sin(phi));
      tv.multiplyScalar(R * 1.08).add(c); push(tv.x, tv.y, tv.z, s, min);
    }
  }
  /** I segni di un conduttore: si scorrono le tessere accumulando la carica, un segno ogni unità. */
  function panelSigns(m, face, unit, off, max) {
    const P = world.P, q = face === 'in' ? world.qi : world.qo;
    let tot = 0; for (let i = 0; i < world.N; i++) if (P[i].m === m && !P[i].lumped) tot += Math.abs(q[i]);
    const u = Math.max(unit, tot / max);
    let acc = 0, k = 0;
    for (let i = 0; i < world.N; i++) {
      const a = P[i];
      if (a.m !== m || a.lumped) continue;
      if (state.exp === 'pail' && state.cut && m === world.idx.pail && Math.hypot(a.x - S.xs, a.z) > 0.004 && Math.abs(Math.atan2(a.x - S.xs, a.z)) < CUT) continue;
      acc += q[i] / u;
      const n = a.nx || a.ny || a.nz ? 1 : 0, sgn = face === 'in' ? -1 : 1;
      while (Math.abs(acc) >= 0.5) {
        const s = Math.sign(acc); acc -= s; k++;
        const j = (k * 0.618) % 1, jx = (j - 0.5) * 0.012, jz = (((k * 0.382) % 1) - 0.5) * 0.012;
        push(a.x + sgn * a.nx * off + (n ? jx * (1 - Math.abs(a.nx)) : 0), a.y + sgn * a.ny * off + (n ? jz * (1 - Math.abs(a.ny)) : 0), a.z + sgn * a.nz * off + (n ? jx * (1 - Math.abs(a.nz)) * 0.7 : 0), s);
      }
    }
  }
  const cnt = (q, unit, max) => Math.min(max, Math.round(Math.abs(q) / unit));
  function collectSigns() {
    signs.length = 0;
    if (!state.charges) return;
    const unit = UNIT[state.exp], I = world.idx;
    panelSigns(I.dome, 'out', unit, 0.006, 90);
    if (state.exp === 'cage') {
      for (const m of [I.cage, I.base]) { panelSigns(m, 'out', unit, 0.006, 90); panelSigns(m, 'in', unit, 0.006, 40); }
      // l'elettroscopio: sfera e foglie
      let qk = 0; for (let i = 0; i < world.N; i++) if (world.P[i].m === I.scope && !world.P[i].tag) qk += world.sys.q[i];
      cap(V(S.xs, CAGE.y0 + SCOPE.knob, 0), SCOPE.R, cnt(qk, UNIT_SCOPE, 10), Math.sign(qk), 0.8, 0.003);
      const n = cnt(world.ql, UNIT_SCOPE, 8), zf = camera.position.z > 0 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1, f = 0.35 + 0.55 * ((Math.floor(i / 2) + 0.5) / Math.ceil(n / 2)), th = side * world.leaves.th;
        push(S.xs + side * 0.0012 + Math.sin(th) * SCOPE.len * f, CAGE.y0 + SCOPE.hinge - Math.cos(th) * SCOPE.len * f, zf * 0.003, Math.sign(world.ql), 0.003);
      }
    } else {
      panelSigns(I.pail, 'out', unit, 0.005, 60); panelSigns(I.pail, 'in', unit, 0.005, 60);
      cap(V(...probe.tip), PAIL.Rp, cnt(world.qp, unit, 14), Math.sign(world.qp), 0.8, 0.003);
    }
  }

  // ───────────────────────── le frecce del campo ─────────────────────────
  const arrows = [], E3 = [0, 0, 0];
  function computeField() {
    arrows.length = 0;
    if (!state.field) return;
    const right = state.exp === 'cage' ? S.park + 0.16 : S.meter - 0.08, st = 0.034, E0 = 900, E1 = 3e5, lg = Math.log(E1 / E0);
    const cg = world.cage, inCageX = (x) => Math.abs(x - cg.x);
    for (let x = GEN.x - 0.16; x <= right; x += st) for (let y = 0.02; y <= 0.74; y += st) {
      const p = [x, y, 0];
      if (Math.hypot(x - GEN.x, y - GEN.y) < GEN.R + 0.008) continue;
      if (Math.abs(x - GEN.x) < BASEBOX.w / 2 + 0.005 && y < BASEBOX.h + 0.01) continue;
      if (Math.abs(x - GEN.x) < 0.04 && y < GEN.col) continue;
      if (state.exp === 'cage') {
        const yc = y - cg.dy, h = inCageX(x);
        if (world.shielded && h < CAGE.r && yc > CAGE.y0 && yc < CAGE.y0 + CAGE.h) continue;          // dentro la gabbia chiusa il campo è nullo
        if (Math.abs(h - CAGE.r) < 0.008 && yc > CAGE.y0 - 0.005 && yc < CAGE.y0 + CAGE.h + 0.005) continue;
        if (Math.abs(yc - CAGE.y0 - CAGE.h) < 0.008 && h < CAGE.r) continue;
        if (y < CAGE.y0 + 0.006 && (Math.abs(x - S.xs) < 0.14 || Math.abs(x - S.park) < 0.14)) continue;
        if (Math.abs(x - S.xs) < 0.016 && y > CAGE.y0 + SCOPE.hinge - 0.05 && y < CAGE.y0 + SCOPE.knob + 0.02) continue;
      } else {
        const h = Math.abs(x - S.xs), b = b0();
        if (Math.abs(h - PAIL.r) < 0.007 && y > b - 0.006 && y < PAIL.rim + 0.006) continue;
        if (Math.abs(y - b) < 0.007 && h < PAIL.r) continue;
        if (y < b && h < 0.065) continue;
        if (Math.hypot(x - probe.tip[0], y - probe.tip[1]) < PAIL.Rp + 0.006) continue;
        if (Math.hypot(x - S.post[0], y - S.post[1]) < POST.r + 0.006 || (Math.abs(x - S.post[0]) < 0.006 && y < S.post[1])) continue;
      }
      world.sys.field(p, E3, 0.008);
      const E = Math.hypot(E3[0], E3[1], E3[2]);
      if (E < E0) continue;
      const k = Math.min(1, Math.log(E / E0) / lg);
      arrows.push({ p, d: [E3[0] / E, E3[1] / E, E3[2] / E], L: 0.01 + 0.02 * k, k });
    }
  }

  // ───────────────────────── grafici ─────────────────────────
  const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
  function sample() {
    if (state.exp === 'cage') {
      const I = world.idx;
      rec.push({ t: simT, th: world.leaves.th / DEG, so: avg(world.strips.out.map((s) => s.th)) / DEG, si: avg(world.strips.in.map((s) => s.th)) / DEG, Vd: world.Vm[I.dome] / 1000, Vc: world.Vm[I.cage] / 1000, Vs: world.Vm[I.scope] / 1000 });
    } else {
      const f = world.faces(world.idx.pail);
      rec.push({ t: simT, V: world.Vm[1], d: (probe.tip[1] - PAIL.rim) * 100, qp: world.qp * 1e9, qi: f.in * 1e9, qo: f.out * 1e9 });
    }
    if (rec.length > 1200) rec.shift();
    plotDirty = true;
  }
  function drawPlot() {
    plotDirty = false;
    const k = state.plotKind, t1 = Math.max(40, simT), t0 = t1 - 40, r = rec.filter((x) => x.t >= t0 && (state.exp === 'cage' ? 'th' in x : 'V' in x)), xs = r.map((x) => x.t);
    if (k === 'th') {
      ui.drawPlot({ series: [{ x: xs, y: r.map((x) => x.so), color: '#e06a4a', width: 2.6 }, { x: xs, y: r.map((x) => x.si), color: TEAL, width: 2.6, dash: [7, 5] }, { x: xs, y: r.map((x) => x.th), color: GOLD, width: 3.2 }], X0: t0, X1: t1, Y0: 0, Y1: 90, xLabel: 'tempo (s)', yLabel: 'angolo (°)', legend: [['foglie', GOLD], ['strisce fuori', '#e06a4a'], ['dentro', TEAL]] });
    } else if (k === 'V') {
      const hi = Math.max(10, ...r.map((x) => Math.max(x.Vd, x.Vc, x.Vs))) * 1.15, lo = Math.min(0, ...r.map((x) => Math.min(x.Vd, x.Vc, x.Vs))) * 1.15;
      ui.drawPlot({ series: [{ x: xs, y: r.map((x) => x.Vd), color: INK, width: 3 }, { x: xs, y: r.map((x) => x.Vc), color: GREY, width: 2.6, dash: [8, 5] }, { x: xs, y: r.map((x) => x.Vs), color: GOLD, width: 2.6 }], X0: t0, X1: t1, Y0: lo, Y1: hi, xLabel: 'tempo (s)', yLabel: 'potenziale (kV)', legend: [['cupola', INK], ['gabbia', GREY], ['elettroscopio', GOLD]] });
    } else if (k === 'meter') {
      const hi = Math.max(400, ...r.map((x) => Math.abs(x.V))) * 1.15;
      ui.drawPlot({ series: [{ x: xs, y: r.map((x) => Math.abs(x.V)), color: INK, width: 3.2 }], X0: t0, X1: t1, Y0: 0, Y1: hi, xLabel: 'tempo (s)', yLabel: 'elettrometro (V)', legend: [['lettura', INK]] });
    } else {
      const m = Math.max(5, ...r.map((x) => Math.max(Math.abs(x.qp), Math.abs(x.qi), Math.abs(x.qo)))) * 1.2;
      ui.drawPlot({ series: [{ x: xs, y: r.map((x) => x.qp), color: GREY, width: 2.6, dash: [7, 5] }, { x: xs, y: r.map((x) => x.qi), color: VIOLET, width: 2.8 }, { x: xs, y: r.map((x) => x.qo), color: INK, width: 3.2 }], X0: t0, X1: t1, Y0: -m, Y1: m, xLabel: 'tempo (s)', yLabel: 'carica (nC)', legend: [['sferetta', GREY], ['dentro', VIOLET], ['fuori', INK]] });
    }
  }

  // ───────────────────────── misure ─────────────────────────
  const clock = (t) => { const s = Math.floor(t + 1e-6); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const nc = (q, d = 1) => `${fmt.nC(q, d)} <small>nC</small>`;
  const deg = (th) => `${fmt.num(th / DEG, 0)}<small>°</small>`;
  const kv = (v) => `${fmt.kV(v)} <small>kV</small>`;
  const TOUCH = { dome: 'tocca la cupola', pail: 'tocca il pozzo', ground: 'tocca terra' };
  function hud() {
    const I = world.idx, Vd = world.Vm[I.dome], genCell = { k: 'Generatore', v: kv(Vd), s: `${state.motor ? 'motore acceso' : 'motore spento'} · fino a ${state.vmax} kV` };
    const wa = wandAct, pa = probeAct;
    ui.setButtons({ go: state.motor ? 'Spegni' : 'Accendi', lit: state.motor && !paused, pause: paused ? 'Riprendi' : 'Pausa', act: state.exp === 'cage' ? (state.cageOn ? 'Togli gabbia' : 'Metti gabbia') : 'Al fondo', actOn: state.exp === 'cage' && state.cageOn, canAct: state.exp === 'cage' || !pa });
    ui.setBusy(['pDome', 'pBottom', 'pOut', 'pGround'], !!pa); ui.setBusy(['discharge', 'zero'], !!wa);
    const moving = Math.abs(cageC - (state.cageOn ? 1 : 0)) > 1e-6;
    ui.setStatus(paused ? 'in pausa' : spark ? 'scintilla' : wa ? (wa === 'dome' ? 'scarico il generatore' : 'azzero il pozzo') : moving ? 'sposto la gabbia' : pa && pa !== 'move' ? 'la sferetta si muove' : drag ? 'la sposti' : state.motor ? 'il generatore si carica' : seq ? 'esperimento' : 'pronto', (!!seq || !!wa || !!pa || moving || state.motor) && !paused);
    if (state.exp === 'cage') {
      const fc = world.faces(I.cage), fb = world.faces(I.base), down = world.cageDown, th = world.leaves.th;
      const Ein = world.shielded ? 0 : (world.sys.field([S.xs + 0.045, CAGE.y0 + 0.2, 0.03], E3, 0.004), Math.hypot(...E3));
      ui.setClock(deg(th));
      ui.setSide(`tempo ${clock(simT)}`, `cupola ${fmt.kV(Vd)} kV`);
      const so = avg(world.strips.out.map((s) => s.th)), si = avg(world.strips.in.map((s) => s.th));
      ui.setMetrics([genCell,
        { k: 'Gabbia', v: nc(world.Q[I.cage] + (down ? world.Q[I.base] : 0), 0), s: down ? `fuori ${fmt.nC(fc.out + fb.out, 0)} · dentro ${fmt.nC(fc.in + fb.in, 1)} nC` : 'posata accanto' },
        { k: 'Elettroscopio', v: deg(th), s: `foglie ${fmt.nC(world.ql, 2)} nC` },
        { k: 'Campo', v: `${fmt.num(Ein, 0)} <small>V/m</small>`, s: down ? 'dentro la gabbia' : 'vicino alle foglie' },
        { k: 'Striscioline', v: deg(so), s: `fuori, in media · dentro ${fmt.num(si / DEG, 0)}°` }]);
      let qk = 0; for (let i = 0; i < world.N; i++) if (world.P[i].m === I.scope && !world.P[i].tag) qk += world.sys.q[i];
      ui.drawSchema({
        exp: 'cage',
        gen: { V: Vd, Q: world.Q[I.dome], motor: state.motor, unit: 25e-9 },
        cage: { down, out: down ? fc.out + fb.out : fc.out + fc.in, in: down ? fc.in + fb.in : 0, th, E: Ein, unit: 30e-9 },
        scope: { qk, ql: world.ql, th },
      });
    } else {
      const f = world.faces(I.pail), Vp = world.Vm[I.pail], c = world.contacts.probe, depth = probe.tip[1] - PAIL.rim, onAxis = Math.hypot(probe.tip[0] - S.xs, probe.tip[2]) < PAIL.r;
      const where = onAxis ? (depth >= 0 ? `${fmt.num(depth * 100, 0)} cm sopra l'orlo` : `${fmt.num(-depth * 100, 0)} cm dentro`) : 'fuori dal pozzo';
      ui.setClock(`${fmt.num(Math.abs(Vp), 0)} <small>V</small>`);
      ui.setSide(`tempo ${clock(simT)}`, `sferetta ${fmt.nC(world.qp)} nC`);
      ui.setMetrics([
        { k: 'Sferetta', v: nc(world.qp), s: c ? TOUCH[c.m] : where },
        { k: 'Pozzo, dentro', v: nc(f.in), s: 'faccia interna' },
        { k: 'Pozzo, fuori', v: nc(f.out), s: `faccia esterna · totale ${fmt.nC(f.in + f.out)} nC` },
        { k: 'Elettrometro', v: `${fmt.num(Math.abs(Vp), 0)} <small>V</small>`, s: 'pozzo ed elettrometro' },
        genCell]);
      ui.drawSchema({
        exp: 'pail',
        probe: { q: world.qp, unit: 1.5e-9, where, touch: c ? TOUCH[c.m] : '' },
        pail: { in: f.in, out: f.out, depth: onAxis ? depth : 1, qp: world.qp, unit: 1.5e-9 },
        meter: { V: Vp, th: world.meter.th, full: METER.full },
      });
    }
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
      // la gabbia
      const goal = state.cageOn ? 1 : 0;
      if (cageC !== goal) { cageC = goal > cageC ? Math.min(goal, cageC + dt / 2.6) : Math.max(goal, cageC - dt / 2.6); world.setCage(cageC); }
      // l'asta e la sferetta
      wand.step(dt); if (wandAct && !wand.busy) wandAct = null;
      if (state.exp === 'pail') {
        if (probeAct) { probe.step(dt); if (!probe.busy) probeAct = null; }
        else if (!drag && probeMode === 'aim') { const g = aimPos(), f = 1 - Math.exp(-dt * 5); for (let i = 0; i < 3; i++) probe.tip[i] += (g[i] - probe.tip[i]) * f; }
      }
      world.step(dt, { motor: state.motor, vmax: state.vmax * 1000, link: state.link, wand: wand.tip, probe: state.exp === 'pail' ? probe.tip : null });
      if (world.spark) {
        const f = world.spark.from, c = [GEN.x, GEN.y, 0], d = nrm([c[0] - f[0], c[1] - f[1], c[2] - f[2]]);
        spark = { a: add(f, d, world.spark.r), b: add(c, d, -GEN.R), t: 0.3 };
        rig.spark.strike(spark.a, spark.b);
      }
      if (spark) { spark.t -= dt; if (spark.t <= 0) spark = null; }
      simT += dt;
      if (simT >= nextS) { nextS = simT + 0.1; sample(); }
    }
    if (pendingView) { setView(pendingView); pendingView = null; }
    rig.setMotor(state.motor && !paused, paused ? 0 : dt);
    rig.setWand({ tip: wand.tip, dir: wand.dir });
    if (state.exp === 'cage') { rig.setCage(world.cage.x, world.cage.dy); rig.setLeaves(world.leaves.th); rig.setStrips(world); rig.setLink(state.link); }
    else { rig.setProbe(probe.tip); rig.setMeter(world.meter.th); }
    rig.spark.update(paused ? 0 : dt);
    stage.update(dt);
    collectSigns();
    rig.setSigns(signs, camera, hh, look.signPx);
    fieldT -= dt;
    if (fieldT <= 0) { fieldT = 0.1; computeField(); rig.setArrows(arrows); }
    stage.outlined = state.outline ? (state.exp === 'cage' ? [rig.cage, ...rig.leaves, rig.wand] : [rig.probe, rig.needle, rig.wand]) : [];
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.1) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); if (plotDirty) drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  build(false);
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = { state, ui, stage, rig, THREE, look, plotView, setView, world: () => world, probe, wand, seq: () => seq, paused: () => paused, view: () => view, cageC: () => cageC, acts: () => ({ wandAct, probeAct }) };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}
boot();
