// main.js — Resistenze in serie e in parallelo, sulla basetta
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { PITCH, hole, holeNear, stripPoint, makeR, makeJ, heat, trueR, branchesOf, unitSolve, theory, T0, RES } from './network.js';
import { Rig, KIT, BB_Y, POSTS } from './rig.js';
import { createUI, fmt, colorOf } from './ui.js';

const state = {
  on: true, Vset: 5, Ilim: 0.2, tool: 'res', val: 220, ideal: false, dots: true, outline: false, labels: true,
  ambient: 1, quality: 'low', plotKind: 'bars',
};
const BASE = { on: true, Vset: 5, Ilim: 0.2, ideal: false, plotKind: 'bars' };
// i circuiti degli esperimenti: ['R', valore, foro, foro] · ['J', foro, foro, colore]
// i circuiti sono scritti a partire dalla colonna 9 e montati dodici colonne più in là, verso il centro della basetta
const S = (h) => h.replace(/\d+$/, (n) => String(Number(n) + 12));
const R = (v, a, b) => ['R', v, S(a), S(b)];
const J = (a, b, col) => ['J', S(a), S(b), col];
const IN = J('T+9', 'a9', 'red');
const OUT = (c) => J(`a${c}`, `T-${c}`, 'black');
const W = (s) => ({ wait: s });
const VM = (k) => ({ vm: k });
const volts = (list) => list.flatMap((v) => [{ sweep: { key: 'Vset', to: v, dur: 0.6 } }, W(1.1), { note: true }]);
// esperimenti classici: [id, titolo, descrizione, impostazioni, circuito, passi, inquadratura]
// passi: {set} · {wait} · {note} · {sweep: {key, to, dur}} · {add: pezzo} · {del: foro} · {vm: k (0 = basetta)} · {value: [k, R]}
const PRESETS = [
  ['one', 'Un resistore', 'Un resistore da 220 Ω fra le due linee: la corrente è proporzionale alla tensione, I = V/R. Ogni volt in più, 4,5 mA in più', { Vset: 1, plotKind: 'iv' }, [IN, R(220, 'b9', 'b13'), OUT(13)], volts([1, 2, 3, 4, 5, 6]), 'close'],
  ['series', 'Due in serie', '100 Ω e 220 Ω uno dopo l\'altro: li attraversa la stessa corrente, e le due tensioni si sommano fino a dare quella dell\'alimentatore. R = R₁ + R₂ = 320 Ω', { Vset: 6 }, [IN, R(100, 'b9', 'b13'), R(220, 'c13', 'c17'), OUT(17)], [VM(1), W(3), VM(2), W(3), VM(0)], 'close'],
  ['parallel', 'Due in parallelo', '220 Ω e 330 Ω fra le stesse due colonne: hanno la stessa tensione, e le due correnti si sommano. 1/R = 1/R₁ + 1/R₂: 132 Ω, meno del più piccolo dei due', { Vset: 5 }, [IN, R(220, 'b9', 'b13'), R(330, 'c9', 'c13'), OUT(13)], [VM(1), W(3), VM(2), W(3), VM(0)], 'close'],
  ['addSeries', 'Sempre più in serie', 'Quattro resistori da 100 Ω, aggiunti uno alla volta in serie: la resistenza sale a 200, 300, 400 Ω e la corrente scende a metà, a un terzo, a un quarto', { Vset: 6 }, [IN, R(100, 'b9', 'b13'), OUT(13)],
    [W(2.5), { del: S('a13') }, { add: R(100, 'c13', 'c17') }, { add: OUT(17) }, W(2.5), { del: S('a17') }, { add: R(100, 'b17', 'b21') }, { add: OUT(21) }, W(2.5), { del: S('a21') }, { add: R(100, 'c21', 'c25') }, { add: OUT(25) }], 'close'],
  ['addParallel', 'Sempre più in parallelo', 'Quattro resistori da 1 kΩ, aggiunti uno alla volta in parallelo: la resistenza scende a 500, 333, 250 Ω; ogni resistore porta la sua corrente, 5 mA, e quella totale cresce', { Vset: 5 }, [IN, R(1000, 'b9', 'b13'), OUT(13)],
    [W(2.5), { add: R(1000, 'c9', 'c13') }, W(2.5), { add: R(1000, 'd9', 'd13') }, W(2.5), { add: R(1000, 'e9', 'e13') }], 'close'],
  ['mixed', 'Serie e parallelo', 'R₁ in serie con il parallelo di R₂ e R₃: prima si riduce il parallelo, 220 ∥ 330 = 132 Ω, poi la serie, 100 + 132 = 232 Ω. Nel parallelo la corrente si divide', { Vset: 6 }, [IN, R(100, 'b9', 'b13'), R(220, 'c13', 'c17'), R(330, 'd13', 'd17'), OUT(17)], [VM(1), W(3), VM(2), W(3), VM(3), W(3)], 'close'],
  ['mixed2', 'Due rami in parallelo', 'Un ramo con 100 Ω e 220 Ω in serie, in parallelo a un ramo con 330 Ω: (100 + 220) ∥ 330 = 162 Ω. I due rami hanno la stessa tensione', { Vset: 6 }, [IN, R(100, 'b9', 'b13'), R(220, 'c13', 'c17'), R(330, 'e9', 'e17'), OUT(17)], [VM(1), W(3), VM(2), W(3), VM(3), W(3)], 'close'],
  ['divider', 'Il partitore di tensione', '1 kΩ e 2,2 kΩ in serie a 9 V: su R₂ c\'è la frazione 2,2/3,2 della tensione, 6,19 V. Poi un carico da 2,2 kΩ in parallelo a R₂: la tensione d\'uscita scende a 4,71 V', { Vset: 9 }, [IN, R(1000, 'b9', 'b13'), R(2200, 'c13', 'c17'), OUT(17)], [VM(2), W(4), { add: R(2200, 'd13', 'd17') }, W(1), VM(2), W(3)], 'close'],
  ['bridge', 'Il ponte di Wheatstone', 'Due partitori affiancati e un resistore R₅ fra i loro punti di mezzo: non si riduce a serie e parallelo. Con R₄ = 2,2 kΩ il ponte va in equilibrio (100/220 = 1000/2200): la tensione su R₅ si annulla, a meno dei pochi millivolt della tolleranza dei resistori', { Vset: 6 }, [IN, J('e9', 'f9', 'yellow'), OUT(21), J('e21', 'f21', 'yellow'), R(100, 'b9', 'b15'), R(220, 'c15', 'c21'), R(1000, 'i9', 'i15'), R(1000, 'h15', 'h21'), R(470, 'd15', 'g15')], [VM(5), W(4), { value: [4, 2200] }, W(1), VM(5), W(3)], 'close'],
  ['short', 'Il cortocircuito', 'Due resistori da 220 Ω in serie. Un ponticello ai capi di R₂ lo mette in corto: la corrente passa tutta dal filo e raddoppia. Poi un ponticello fra le due linee: l\'alimentatore arriva al limite di corrente e la tensione crolla', { Vset: 5, Ilim: 0.2 }, [IN, R(220, 'b9', 'b13'), R(220, 'c13', 'c17'), OUT(17)], [VM(2), W(3), { add: J('d13', 'd17', 'yellow') }, W(3.5), VM(0), { add: J('T+23', 'T-23', 'green') }, W(3)], 'close'],
  ['hot', 'Troppa potenza', '47 Ω e 470 Ω in parallelo a 12 V. Il resistore da 1/4 W ne deve dissipare tre: si scalda, fuma e brucia, e il circuito resta aperto da quella parte. L\'altro, in parallelo, non se ne accorge', { Vset: 12, Ilim: 1 }, [IN, R(47, 'b9', 'b13'), R(470, 'c9', 'c13'), OUT(13)], [VM(1)], 'close'],
];
const VIEWS = () => [['overview', 'Panoramica'], ['board', 'La basetta'], ['close', 'Da vicino'], ['meters', 'Gli strumenti']];
const FIXED = new Set([POSTS.plus.hole, POSTS.minus.hole]);

/** Lettura di un multimetro a 3½ cifre con portata automatica: un po' di sfarfallio sull'ultima cifra. */
function readV(v, noise = true) {
  const a = Math.abs(v), [k, d, unit, range] = a < 0.19995 ? [1000, 1, 'mV', '200 mV'] : a < 1.9995 ? [1, 3, 'V', '2 V'] : a < 19.995 ? [1, 2, 'V', '20 V'] : [1, 1, 'V', '200 V'];
  const res = 10 ** -d, x = v * k + (noise && a * k > res ? (Math.random() + Math.random() - 1) * 0.5 * res : 0), q = Math.round(x / res) * res;
  return { txt: q.toFixed(d), unit, range, val: q / k };
}
function readI(i, noise = true) {
  const a = Math.abs(i), [k, d, unit, range] = a < 0.019995 ? [1000, 2, 'mA', '20 mA'] : a < 0.19995 ? [1000, 1, 'mA', '200 mA'] : [1, 3, 'A', '10 A'];
  const res = 10 ** -d, x = i * k + (noise && a * k > res ? (Math.random() + Math.random() - 1) * 0.5 * res : 0), q = Math.round(x / res) * res;
  return { txt: q.toFixed(d), unit, range, val: q / k };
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

  // ───────────────────────── i componenti sulla basetta ─────────────────────────
  let comps = [], occ = new Map(), topoDirty = true, vmId = null, redAt = 0, wiredKey = '';
  let th = null, sol = null, paths = null, flowsDef = [], phases = new Map();
  const resistors = () => comps.filter((c) => c.type === 'R').map((c, i) => ({ c, k: i + 1 }));
  const kOf = (id) => { const r = resistors().find((x) => x.c.id === id); return r ? r.k : 0; };
  const vmComp = () => comps.find((c) => c.id === vmId) || null;
  function addComp(item) {
    const c = item[0] === 'R' ? makeR(item[1], item[2], item[3]) : makeJ(item[1], item[2], item[3]);
    comps.push(c); occ.set(c.a, c); occ.set(c.b, c);
    rig.addComp(c); topoDirty = true;
    return c;
  }
  function removeComp(c) {
    comps = comps.filter((x) => x !== c); occ.delete(c.a); occ.delete(c.b);
    rig.removeComp(c);
    if (vmId === c.id) vmId = null;
    topoDirty = true;
  }
  function clearBoard() { for (const c of [...comps]) removeComp(c); }
  function build(list) { clearBoard(); for (const it of list) addComp(it); }
  /** Al posto dei resistori bruciati, resistori nuovi dello stesso valore. */
  function freshResistors() {
    const list = comps.map((c) => (c.type === 'R' ? ['R', c.R, c.a, c.b] : ['J', c.a, c.b, c.color]));
    const vmK = kOf(vmId);
    build(list);
    if (vmK) vmId = resistors()[vmK - 1]?.c.id ?? null;
  }
  function setValue(k, v) {
    const r = resistors()[k - 1];
    if (!r) return;
    const wasVm = vmId === r.c.id, i = comps.indexOf(r.c);
    rig.removeComp(r.c);
    const c = makeR(v, r.c.a, r.c.b);
    comps[i] = c; occ.set(c.a, c); occ.set(c.b, c); rig.addComp(c);
    if (wasVm) vmId = c.id;
    topoDirty = true;
  }
  /** Perché non si può montare il componente fra a e b (null se si può). */
  function placeError(a, b, type) {
    if (a === b) return 'serve un altro foro';
    if (occ.has(b) || FIXED.has(b)) return 'il foro è già occupato';
    const A = hole(a), B = hole(b), d = Math.hypot(A.x - B.x, A.z - B.z) / PITCH;
    if (type === 'R') {
      if (d < 2.95) return 'troppo vicini: il resistore vuole almeno tre passi fra i reofori';
      if (d > 14.05) return 'troppo lontani: i reofori arrivano a 14 passi';
      if (comps.filter((c) => c.type === 'R').length >= 12) return 'al massimo dodici resistori';
    } else {
      if (d > 30.05) return 'troppo lontani per un ponticello';
      if (comps.filter((c) => c.type === 'J').length >= 30) return 'al massimo trenta ponticelli';
    }
    return null;
  }

  // ───────────────────────── il circuito ─────────────────────────
  let res = null, simT = 0, lastIm = 0;
  /** I valori veri: la rete della basetta, il voltmetro, l'amperometro in serie, l'alimentatore CV/CC. */
  function solveCircuit() {
    const br = branchesOf(comps, state.ideal), vc = vmComp();
    const vu = vc ? hole(redAt ? vc.b : vc.a).strip : 'T+', vv = vc ? hole(redAt ? vc.a : vc.b).strip : 'T-';
    if (!state.ideal) br.push({ u: vu, v: vv, g: 1e-7 });
    const u = unitSolve(br, 'T+', 'T-');
    const Vs = state.on ? Math.max(0, state.Vset) : 0, Rc = state.ideal ? 0 : 0.04;
    let I = 0, cc = false, RA = 0, Rloop = 0;
    for (let pass = 0; pass < 2; pass++) {
      RA = state.ideal ? 0 : Math.abs(lastIm) < 0.2 ? 1 : 0.05;
      Rloop = u.Rin + RA + Rc; I = Vs / Rloop; cc = I > state.Ilim;
      if (cc) I = state.Ilim;
      lastIm = I;
    }
    const V = (s) => I * u.V(s), Ie = new Map();
    for (const b of br) if (b.c) Ie.set(b.c.id, (V(b.u) - V(b.v)) * b.g);
    return { I, cc: cc && Vs > 0, Vout: I * Rloop, Vab: V('T+'), Vm: V(vu) - V(vv), V, Ie, Rin: u.Rin };
  }
  function topology() {
    topoDirty = false;
    const rs = resistors();
    th = theory(comps, rs);
    // i percorsi della corrente: i cavi, i fili dei morsetti, i componenti, i tratti delle strisce fra un foro e l'altro
    const vc = vmComp();
    if (vc && vc.type !== 'R') vmId = null;
    const wk = `${vmId}|${redAt}`;
    if (wk !== wiredKey || !paths) { wiredKey = wk; paths = rig.wireUp(vmComp() ? { c: vmComp(), redAt } : null); }
    const defs = [];
    defs.push({ key: 'toAmm', pts: paths.toAmm, big: true, I: (r) => r.I });
    defs.push({ key: 'toPost', pts: paths.toPost, big: true, I: (r) => r.I });
    defs.push({ key: 'wP', pts: rig.posts.plus.path, big: false, I: (r) => r.I });
    defs.push({ key: 'wN', pts: rig.posts.minus.path.slice().reverse(), big: false, I: (r) => r.I });
    defs.push({ key: 'fromPost', pts: paths.fromPost, big: true, I: (r) => r.I });
    const strips = new Map(), att = (h, f) => { const H = hole(h); if (!strips.has(H.strip)) strips.set(H.strip, []); strips.get(H.strip).push({ s: H.s, h, f }); };
    att(POSTS.plus.hole, (r) => r.I); att(POSTS.minus.hole, (r) => -r.I);
    for (const c of comps) {
      defs.push({ key: `c${c.id}`, pts: c.path, big: false, I: (r) => r.Ie.get(c.id) || 0 });
      att(c.a, (r) => -(r.Ie.get(c.id) || 0)); att(c.b, (r) => r.Ie.get(c.id) || 0);
    }
    for (const [strip, list] of strips) {
      list.sort((p, q) => p.s - q.s);
      for (let k = 0; k < list.length - 1; k++) {
        const upto = list.slice(0, k + 1).map((x) => x.f);
        const [xa, za] = stripPoint(strip, list[k].s), [xb, zb] = stripPoint(strip, list[k + 1].s);
        if (Math.hypot(xb - xa, zb - za) < 1e-6) continue;
        defs.push({ key: `${strip}:${list[k].h}-${list[k + 1].h}`, pts: [new THREE.Vector3(xa, 0.0002, za), new THREE.Vector3(xb, 0.0002, zb)], big: false, I: (r) => upto.reduce((s, f) => s + f(r), 0) });
      }
    }
    flowsDef = defs;
    rig.setFlows(defs);
    const keep = new Map(); for (const d of defs) keep.set(d.key, phases.get(d.key) || Math.random() * 0.02); phases = keep;
    // i pulsanti del voltmetro
    ui.setVm([[0, 'Basetta', 'ai morsetti della piastra: la tensione di tutto il circuito'], ...rs.map(({ c, k }) => [c.id, `R<sub>${k}</sub>`, `ai capi di R${k} (${fmt.nomR(c.R)})`])], vmId || 0);
    readTimer = 1; plotDirty = true;
  }
  function stepHeat(dt) {
    let burnt = false;
    for (const c of comps) {
      if (c.type !== 'R') continue;
      const I = res.Ie.get(c.id) || 0, was = c.burnt;
      heat(c, I * I * trueR(c, state.ideal), dt);
      if (c.burnt && !was) burnt = true;
    }
    if (burnt) topoDirty = true;
  }

  // ───────────────────────── esperimenti classici ─────────────────────────
  let paused = false, seq = null, pendingView = null, records = [], plotDirty = true, pend = null, hover = null, msg = null;
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!st) { seq = null; return; }
    if (!seq.started) {
      seq.started = true; seq.t = 0;
      if (st.set) { Object.assign(state, st.set); ui.refresh(); }
      if (st.note) note();
      if (st.sweep) seq.from = state[st.sweep.key];
      if (st.add) addComp(st.add);
      if (st.del) { const c = occ.get(st.del); if (c) removeComp(c); }
      if (st.value) setValue(...st.value);
      if (st.vm != null) setVm(st.vm ? resistors()[st.vm - 1]?.c.id ?? null : null);
    }
    seq.t += dt;
    if (st.sweep) {
      const k = Math.min(1, seq.t / st.sweep.dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      state[st.sweep.key] = seq.from + (st.sweep.to - seq.from) * e; ui.refresh(st.sweep.key);
      if (k >= 1) { seq.i++; seq.started = false; }
    } else if (seq.t >= (st.wait || 0.02)) { seq.i++; seq.started = false; }
    if (seq && seq.i >= seq.list.length) seq = null;
  }
  function setVm(id) {
    vmId = id;
    const c = vmComp();
    if (c && res) redAt = res.V(hole(c.a).strip) >= res.V(hole(c.b).strip) ? 0 : 1;
    topoDirty = true;
  }
  const sigKey = () => `${th.kind}|${isFinite(th.Req) ? th.Req.toFixed(3) : 'inf'}`;
  function note() {
    if (!state.on || !res || !th) return;
    const Vr = vmId ? readV(res.Vab) : shown.V;
    records.push({ key: sigKey(), Req: th.Req, V: Vr.val, I: shown.I.val });
    plotDirty = true;
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const ui = createUI(state, {
    presets: PRESETS, views: VIEWS,
    text: {
      Vset: () => `${fmt.num(state.Vset, 2)} V`,
      Ilim: () => (state.Ilim < 0.9995 ? `${fmt.num(state.Ilim * 1000, 0)} mA` : '1,000 A'),
    },
  }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        Object.assign(state, BASE, p[3]);
        records = []; paused = false; plotDirty = true; pend = null; vmId = null; redAt = 0;
        ui.refresh(); ui.sync();
        build(p[4]);
        seq = { list: p[5], i: 0, started: false };
        pendingView = p[6];
        break;
      }
      case 'view': setView(arg); break;
      case 'vm': seq = null; setVm(arg ? Number(arg) : null); break;
      case 'pause': paused = !paused; break;
      case 'note': note(); break;
      case 'clear': records = []; plotDirty = true; break;
      case 'fresh': seq = null; freshResistors(); break;
      case 'empty': seq = null; pend = null; clearBoard(); break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'ambient': stage.setAmbient(0.04 + 0.96 * state.ambient); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      case 'tool': pend = null; msg = null; ui.sync(); break;
      case 'ideal': seq = null; topoDirty = true; break;
      case 'on': case 'Vset': case 'Ilim': seq = null; break;
      default: break;
    }
  });

  // ───────────────────────── etichette ─────────────────────────
  let A = rig.anchors();
  tags.add('Alimentatore', '', (o) => o.copy(A.supply));
  tags.add('Amperometro · in serie', '', (o) => o.copy(A.amm));
  tags.add('Voltmetro · in parallelo', '', (o) => o.copy(A.volt));
  tags.add('Basetta · breadboard', 'floor', (o) => o.copy(A.board), () => camera.position.distanceTo(stage.controls.target) > 0.5);
  const near = () => camera.position.distanceTo(stage.controls.target) < 0.3;
  const rTags = Array.from({ length: 12 }, (_, i) => tags.add(`R${i + 1}`, '', (o) => { const r = resistors()[i]; o.copy(rig.toWorld(r.c.top)); }, () => near() && i < resistors().length));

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
    const kx = KIT.x, kz = KIT.z;
    if (id === 'close') {
      // i componenti montati, con un po' di margine (almeno quattro centimetri)
      const hs = comps.flatMap((c) => [hole(c.a), hole(c.b)]);
      if (!hs.length) return viewPose('board');
      let x0 = Math.min(...hs.map((h) => h.x)), x1 = Math.max(...hs.map((h) => h.x)), z0 = Math.min(...hs.map((h) => h.z)), z1 = Math.max(...hs.map((h) => h.z));
      const cx = (x0 + x1) / 2, hw = Math.max(0.032, (x1 - x0) / 2 + 0.012), cz = (z0 + z1) / 2, hd = Math.max(0.018, (z1 - z0) / 2 + 0.008);
      return fitPose(V(0, 1.35, 1).normalize(), box(kx + cx - hw, BB_Y, kz + cz - hd, kx + cx + hw, BB_Y + 0.004, kz + cz + hd));
    }
    if (id === 'board') return fitPose(V(0, 1.75, 1).normalize(), box(kx - 0.084, BB_Y, kz - 0.03, kx + 0.084, BB_Y + 0.006, kz + 0.03));
    if (id === 'meters') return fitPose(V(0, 0.95, 0.62).normalize(), box(-0.14, 0, -0.24, 0.24, 0.11, -0.05));
    return fitPose(V(0.18, 0.52, 1).normalize(), box(-0.46, 0, -0.2, 0.26, 0.13, kz + 0.035));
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

  // ───────────────────────── montare con il puntatore ─────────────────────────
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BB_Y);
  const compOf = (o) => { for (let x = o; x; x = x.parent) if (x.userData.comp) return x.userData.comp; return null; };
  /** Che cosa c'è sotto il puntatore: un componente o un foro della basetta. */
  function pickAt(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const ch = raycaster.intersectObjects(rig.comps.children, true)[0];
    const onPlane = raycaster.ray.intersectPlane(plane, hit);
    const dPlane = onPlane ? raycaster.ray.origin.distanceTo(hit) : Infinity;
    if (ch && ch.distance < dPlane + 0.0004) return { comp: compOf(ch.object) };
    if (!onPlane) return null;
    const h = holeNear(hit.x - KIT.x, hit.z - KIT.z);
    return h ? { hole: h } : null;
  }
  const holeFree = (h) => !occ.has(h) && !FIXED.has(h);
  function click(e) {
    const p = pickAt(e);
    msg = null;
    if (!p) { pend = null; return; }
    if (p.comp) {
      if (state.tool === 'del') { seq = null; removeComp(p.comp); pend = null; }
      else if (p.comp.type === 'R') { seq = null; setVm(p.comp.id); }
      return;
    }
    const h = p.hole;
    if (state.tool === 'del') { const c = occ.get(h); if (c) { seq = null; removeComp(c); } return; }
    if (!pend) { if (holeFree(h)) pend = h; else msg = ['il foro è già occupato', true]; return; }
    if (h === pend) { pend = null; return; }
    const type = state.tool === 'res' ? 'R' : 'J', err = placeError(pend, h, type);
    if (err) { msg = [err, true]; return; }
    seq = null;
    addComp(type === 'R' ? ['R', state.val, pend, h] : ['J', pend, h, null]);
    pend = null;
  }
  let down = null, moveEv = null;
  canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
    down = null;
    if (moved < 6 && dt < 600) click(e);
  });
  // il puntatore si guarda una volta per fotogramma, con l'ultima posizione
  canvas.addEventListener('pointermove', (e) => { moveEv = e.buttons === 0 ? e : null; if (e.buttons !== 0) hover = null; });
  canvas.addEventListener('pointerleave', () => { moveEv = null; hover = null; canvas.classList.remove('pick'); });
  function stepHover() {
    if (!moveEv) return;
    hover = pickAt(moveEv); moveEv = null;
    canvas.classList.toggle('pick', !!hover);
  }

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'p') paused = !paused;
    else if (k === 'a') note();
    else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k === 'escape') { pend = null; msg = null; }
    else if ((k === 'delete' || k === 'backspace') && hover?.comp) { seq = null; removeComp(hover.comp); hover = null; }
    else if (k === 'r' || k === 'j' || k === 'x') { state.tool = k === 'r' ? 'res' : k === 'j' ? 'jump' : 'del'; pend = null; ui.refresh('tool'); ui.sync(); }
    else if (k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault(); seq = null;
      state.Vset = Math.max(0, Math.min(12, Math.round((state.Vset + (k === 'arrowright' ? 1 : -1) * (e.shiftKey ? 1 : 0.1)) * 100) / 100));
      ui.refresh('Vset');
    } else if (k >= '1' && k <= '4') setView(VIEWS()[Number(k) - 1][0]);
  });

  // ───────────────────────── grafici ─────────────────────────
  function drawPlot() {
    plotDirty = false;
    const rs = resistors();
    if (state.plotKind === 'bars') {
      if (!rs.length || !res) { ui.drawBars([], 'monta un resistore sulla basetta'); return; }
      const items = rs.map(({ c, k }) => ({ c, k, I: Math.abs(res.Ie.get(c.id) || 0), V: Math.abs((res.Ie.get(c.id) || 0) * trueR(c, state.ideal)) }));
      ui.drawBars([
        { title: 'tensioni (V)', floor: 0.2, items: items.map((x) => ({ label: `R${x.k}`, v: x.V, color: colorOf(x.k), txt: fmt.num(x.V, 2) })), total: { label: 'tutto', v: Math.abs(res.Vab), txt: fmt.num(Math.abs(res.Vab), 2) } },
        { title: 'correnti (mA)', floor: 0.2, items: items.map((x) => ({ label: `R${x.k}`, v: x.I * 1000, color: colorOf(x.k), txt: fmt.sig(x.I * 1000, 3) })), total: { label: 'tutta', v: res.I * 1000, txt: fmt.sig(res.I * 1000, 3) } },
      ]);
      return;
    }
    const cV = vmId ? Math.abs(res.Vab) : Math.abs(shown.V.val), cI = Math.abs(shown.I.val) * 1000;
    const Vs = records.map((r) => r.V).concat([cV]), Is = records.map((r) => r.I * 1000).concat([cI]);
    const X1 = Math.max(1, ...Vs) * 1.12, Y1 = Math.max(5, ...Is) * 1.15;
    const keys = [...new Set(records.map((r) => r.key).concat([sigKey()]))];
    const col = (key) => ['#2c67dc', '#e8452c', '#1f9e6e', '#d98a1c', '#7a3fb5', '#0f8b8d'][keys.indexOf(key) % 6];
    const series = keys.map((key) => { const Req = key === sigKey() ? th.Req : records.find((r) => r.key === key).Req; return isFinite(Req) && Req > 0 ? { x: [0, X1], y: [0, (X1 / Req) * 1000], color: col(key), width: 2, dash: [7, 6], alpha: 0.6 } : null; }).filter(Boolean);
    ui.drawPlot({
      series, X0: 0, X1, Y0: 0, Y1,
      points: records.map((r) => ({ x: r.V, y: r.I * 1000, color: col(r.key), r: 6 })).concat([{ x: cV, y: cI, color: 'rgba(0,0,0,0)', r: 9, ring: '#15181c' }]),
      xLabel: 'tensione V (V)', yLabel: 'corrente I (mA)',
      legend: keys.slice(-4).map((key) => { const Req = key === sigKey() ? th.Req : records.find((r) => r.key === key).Req; return [`Req ${fmt.ohm(Req)}`, col(key)]; }),
    });
  }

  // ───────────────────────── misure ─────────────────────────
  let shown = { V: readV(0), I: readI(0) }, readTimer = 1;
  function hud() {
    ui.setPause(paused ? 'Riprendi' : 'Pausa');
    if (!res || !th) return;
    const rs = resistors(), vc = vmComp(), vk = kOf(vmId), on = state.on;
    const anyBurnt = rs.some((r) => r.c.burnt), hot = rs.reduce((m, r) => (r.c.T > (m?.c.T ?? -1) ? r : m), null);
    const live = on && res.I > 2e-6;
    ui.setStatus(paused ? 'in pausa' : !on ? 'spento' : res.cc ? 'limite di corrente' : anyBurnt ? 'un resistore è bruciato' : rs.length ? 'misura' : 'basetta vuota', !paused && live, anyBurnt || res.cc);
    ui.setFresh(anyBurnt);
    ui.setClock(isFinite(th.Req) && rs.length ? `${fmt.ohm(th.Req).replace(/ (k?Ω)$/, ' <small>$1 · R<sub>eq</sub></small>')}` : `— <small>Ω</small>`);
    ui.setSide(`${vText(shown.V)} · ${vText(shown.I)}`, !on ? 'alimentatore spento' : res.cc ? 'corrente al limite' : `alimentatore ${fmt.num(res.Vout, 2)} V`);
    ui.drawCircuit({ th, rs, vmK: vk, on, cc: res.cc, V: res.Vab, live });
    ui.setSolution({ th, rs, V: Math.max(0, res.Vab) });
    // la costruzione: che cosa fare adesso
    if (msg) ui.setBuild(msg[0], msg[1]);
    else if (state.tool === 'del') ui.setBuild('Fai clic su un componente per toglierlo.');
    else if (pend) ui.setBuild(`Primo foro: <b>${pend}</b>. Ora il secondo (Esc per annullare).`);
    else ui.setBuild(state.tool === 'res' ? `Fai clic su due fori: un resistore da <b>${fmt.nomR(state.val)}</b> fra i due. Su un resistore montato: il voltmetro va lì.` : 'Fai clic su due fori: un ponticello fra i due.');
    const P = res.Vab * res.I;
    const cells = [
      { k: 'Tensione', v: vText(shown.V).replace(/ (m?V)$/, ' <small>$1</small>'), s: vc ? `il voltmetro, ai capi di R${vk}` : 'il voltmetro, ai morsetti della basetta' },
      { k: 'Corrente', v: vText(shown.I).replace(/ (m?A)$/, ' <small>$1</small>'), s: 'l\'amperometro, in serie a tutto' },
      { k: 'Resistenza', v: rs.length && isFinite(th.Req) ? fmt.ohm(th.Req).replace(/ (k?Ω)$/, ' <small>$1</small>') : '—', s: th.kind === 'sp' ? 'equivalente, da serie e parallelo' : th.kind === 'short' ? 'cortocircuito' : th.kind === 'open' ? 'circuito aperto' : 'equivalente, con i nodi' },
      { k: 'Potenza', p: 2, v: `${fmt.watt(Math.max(0, P)).replace(/ (m?W)$/, ' <small>$1</small>')}`, s: 'dall\'alimentatore alla basetta' },
      { k: 'Il più caldo', p: 2, v: hot ? `${fmt.num(hot.c.T - 273.15, 0)} <small>°C</small>` : '—', s: hot ? (hot.c.burnt ? `R${hot.k} è bruciato` : hot.c.T > RES.smokeT ? `R${hot.k} fuma: regge 1/4 W` : `R${hot.k}, da 1/4 W`) : 'nessun resistore' },
      { k: 'Sulla basetta', p: 3, v: `${rs.length} <small>R</small> · ${comps.length - rs.length} <small>ponticelli</small>`, s: 'al massimo 12 resistori' },
    ];
    ui.setMetrics(cells);
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    if (!paused) stepSeq(dt);
    if (topoDirty) { res = solveCircuit(); topology(); }
    res = solveCircuit();
    if (!paused) { stepHeat(dt); simT += dt; }
    if (topoDirty) { res = solveCircuit(); topology(); }
    // il voltmetro: la pinza rossa sul capo a potenziale più alto
    const vc = vmComp();
    if (vc) { const dv = res.V(hole(vc.a).strip) - res.V(hole(vc.b).strip), want = dv >= 0 ? 0 : 1; if (want !== redAt && Math.abs(dv) > 0.02) { redAt = want; topology(); res = solveCircuit(); } }
    if (pendingView) { setView(pendingView); pendingView = null; }
    readTimer += dt;
    if (readTimer > 0.33) {
      readTimer = 0;
      shown = { V: readV(res.Vm), I: readI(res.I) };
      rig.drawMeter(rig.volt, shown.V); rig.drawMeter(rig.amm, shown.I);
      rig.drawSupply({ V: state.on ? res.Vout : 0, I: state.on ? res.I : 0, on: state.on, cc: res.cc, Vset: state.Vset, Ilim: state.Ilim });
      plotDirty = true;
    }
    // i componenti, il fumo, i segni del puntatore
    stepHover();
    const hc = hover?.comp || null;
    for (const c of comps) rig.showComp(c, c === hc, state.tool === 'del');
    if (!paused) rig.stepSmoke(dt, comps.filter((c) => c.type === 'R' && c.smoke > 0.02).map((c) => ({ p: rig.toWorld(c.top), k: c.smoke })));
    const hh2 = hover?.hole || null, ok = hh2 && (state.tool === 'del' ? occ.has(hh2) : holeFree(hh2) && (!pend || !placeError(pend, hh2, state.tool === 'res' ? 'R' : 'J')));
    rig.setMarks(hh2, !!ok, state.tool === 'del' ? null : pend);
    // la corrente: i puntini corrono nel verso convenzionale, più veloci dove la corrente è più forte
    const Is = flowsDef.map((f) => f.I(res)), Imax = Math.max(1e-12, ...Is.map(Math.abs));
    const g = 0.35 + 0.65 * Math.min(1, Math.sqrt(res.I / 0.03)), show = state.dots && state.on && res.I > 2e-6;
    const ph = flowsDef.map((f, i) => {
      const I = Is[i];
      if (Math.abs(I) < Imax * 0.004) return null;
      let p = phases.get(f.key) || 0;
      if (!paused) p += Math.sign(I) * (f.big ? 0.05 : 0.009) * (Math.abs(I) / Imax) * g * dt;
      phases.set(f.key, p);
      return p;
    });
    rig.drawDots(show, ph);
    stage.outlined = state.outline && vc?.mesh ? [vc.mesh] : [];
    stage.update(dt);
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.1) {
      hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud();
      rs2tags();
      if (plotDirty || state.plotKind === 'bars') drawPlot();
    }
  }
  function rs2tags() { resistors().forEach(({ c, k }) => tags.setText(rTags[k - 1], `R${k} · ${fmt.nomR(c.R)}${c.burnt ? ' · bruciato' : ''}`)); }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  stage.setAmbient(0.04 + 0.96 * state.ambient);
  const first = PRESETS.find((p) => p[0] === 'mixed');
  Object.assign(state, BASE, first[3]);
  build(first[4]);
  res = solveCircuit(); topology(); res = solveCircuit();
  shown = { V: readV(res.Vm, false), I: readI(res.I, false) };
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  A = rig.anchors();
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = {
    state, ui, stage, rig, THREE, plotView, setView, setPaused: (v) => { paused = v; }, comps: () => comps, res: () => res, th: () => th, shown: () => shown,
    records: () => records, seq: () => seq, simT: () => simT, add: addComp, remove: removeComp, clear: clearBoard, setVm, T0,
  };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
