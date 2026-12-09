// main.js — La corrente di spostamento: un condensatore a piatti in un circuito in alternata, la bobina esploratrice
// che misura il campo magnetico fra le armature e attorno al filo, l'oscilloscopio; la legge di Ampère-Maxwell.
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { solveField, enclosed, idealB, waveform, sample, MU0, PLATE_T, COIL, GAIN, K_INT, NOISE, F_MIN, F_MAX, WIRE_X, R_WIRE_MIN, R_PROBE_MAX, TDIVS, VDIVS } from './physics.js';
import { Rig, Y0, RING_X } from './rig.js';
import { createUI, fmt, COLORS } from './ui.js';

const state = {
  R: 0.15, d: 0.02, Rs: 100, shape: 'sine', on: true, A: 10, f: 1e6, where: 'gap', r: 0.1, integ: true, scan: false,
  autoset: true, v1I: 6, v2I: 4, tI: 4, showE: true, showB: true, showJ: true, dots: true, surf: 'off', xray: true, Tv: 3,
  outline: false, labels: true, ambient: 1, quality: 'low', plotKind: 'tempo',
};
const BASE_STATE = { R: 0.15, d: 0.02, Rs: 100, shape: 'sine', on: true, A: 10, f: 1e6, where: 'gap', r: 0.1, integ: true, scan: false, autoset: true, surf: 'off', Tv: 3, plotKind: 'tempo' };
// esperimenti classici: [id, titolo, descrizione, impostazioni, passi, inquadratura]
// passi: {wait: s di tempo vero} · {set} · {scan: true} · {waitScan: true}
const PRESETS = [
  ['same', 'Lo stesso campo, senza filo', 'La bobina attorno al filo, a 20 cm dall\'asse, legge un campo magnetico. Poi si sposta fra le armature, alla stessa distanza: lì non passa nessuna corrente, eppure il campo è quasi lo stesso', { where: 'wire', r: 0.2, plotKind: 'profilo' }, [{ wait: 6 }, { set: { where: 'gap' } }, { wait: 6 }], 'cap'],
  ['profile', 'Il profilo del campo', 'La bobina passa per una dozzina di distanze fra le armature: dall\'asse al bordo B cresce come r, poi cala come 1/r. Come dentro e fuori un filo grosso percorso da una corrente uniforme', { where: 'gap', plotKind: 'profilo', clear: true }, [{ scan: true }], 'cap'],
  ['compare', 'Filo e condensatore a confronto', 'Due scansioni, attorno al filo e fra le armature. Fuori dalle armature le due curve quasi coincidono; dentro, la circonferenza abbraccia solo una parte della corrente di spostamento e il campo è più debole', { where: 'wire', plotKind: 'conc', clear: true }, [{ scan: true }, { waitScan: true }, { set: { where: 'gap' } }, { scan: true }], 'cap'],
  ['freq', 'Conta la rapidità', 'A 10 kHz il campo è sepolto nel rumore della bobina, a 100 kHz si vede appena, a 1 MHz è netto. La corrente di spostamento è proporzionale a dE/dt: per questo nessuno l\'aveva vista prima di Maxwell', { where: 'gap', r: 0.15, f: 1e4, plotKind: 'tempo' }, [{ wait: 6 }, { set: { f: 1e5 } }, { wait: 6 }, { set: { f: 1e6 } }], 'instr'],
  ['phase', 'B segue la corrente, non la carica', 'Al rallentatore, un periodo ogni 10 s: fra le armature B è più forte quando E passa per lo zero, cioè quando cambia più in fretta. Quando il condensatore è carico al massimo, B è nullo', { where: 'gap', r: 0.12, Tv: 10, plotKind: 'tempo' }, [], 'gapv'],
  ['square', 'Un campo E fermo non basta', 'Onda quadra con 10 kΩ in serie: dopo ogni salto il condensatore si carica in qualche decimo di microsecondo. B c\'è solo durante la carica; poi E resta costante e B sparisce', { shape: 'square', Rs: 10000, f: 2e5, where: 'gap', r: 0.12, plotKind: 'tempo' }, [], 'instr'],
  ['tri', 'E che cresce a ritmo costante', 'Con il triangolo la tensione sale e scende a velocità costante: la corrente di spostamento è costante a tratti, e B diventa un\'onda quadra', { shape: 'tri', f: 5e5, where: 'gap', r: 0.12, plotKind: 'tempo' }, [], 'instr'],
  ['surface', 'Due superfici, una sola risposta', 'La circonferenza attorno al filo: il disco piatto è attraversato dalla corrente del filo, il sacco che passa fra le armature solo dalla corrente di spostamento. Poi lo stesso fra le armature. Il bilancio è sempre uguale', { where: 'wire', r: 0.2, surf: 'flat', plotKind: 'conc' }, [{ wait: 6 }, { set: { surf: 'bag' } }, { wait: 6 }, { set: { where: 'gap', surf: 'flat' } }, { wait: 7 }, { set: { surf: 'bag' } }], 'cap'],
  ['area', 'Conta la densità, non l\'area', 'A 6 cm dall\'asse, fra le armature, con dischi da 20, 30 e 40 cm: la corrente nel filo cresce con l\'area, ma il campo resta lo stesso. Dipende solo da ε₀ dE/dt, la densità della corrente di spostamento', { where: 'gap', r: 0.06, R: 0.1, plotKind: 'profilo' }, [{ wait: 5 }, { set: { R: 0.15 } }, { wait: 5 }, { set: { R: 0.2 } }], 'cap'],
];
const VIEWS = () => [['overview', 'Panoramica'], ['cap', 'Il condensatore'], ['gapv', 'Fra le armature'], ['instr', 'Gli strumenti']];
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 2;

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-1.3, 2.8, 1.9], keyTarget: [0, 0.1, 0], shadowBox: [-1.1, 1.1, 0.9, -0.9], shadowFar: 7, fog: [6, 40] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  stage.controls.maxDistance = 5;
  stage.controls.minDistance = 0.03;
  const rig = new Rig();
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));

  // ───────────────────────── il campo e il circuito ─────────────────────────
  const fields = {};
  let F = null, w = null, wKey = '', flows = [], ui = null;
  const getField = () => { const k = `${state.R}|${state.d}`; return fields[k] || (fields[k] = solveField(state.R, state.d)); };
  const probe = { x: 0, r: 0.1 };
  const probeTarget = () => ({ x: state.where === 'gap' ? 0 : -WIRE_X, r: Math.min(R_PROBE_MAX, state.where === 'wire' ? Math.max(R_WIRE_MIN, state.r) : state.r) });
  let builtCap = '';
  function build() {
    F = getField();
    const k = `${state.R}|${state.d}`;
    if (k !== builtCap) {
      builtCap = k;
      rig.setCap(state.R, state.d); rig.setXray(state.xray); rig.setELines(F.lines);
      const p = rig.wireUp(), d = state.d;
      flows = [p.c1, [new THREE.Vector3(-0.407, Y0, 0), new THREE.Vector3(-(d / 2 + PLATE_T + 0.012), Y0, 0)], [new THREE.Vector3(d / 2 + PLATE_T + 0.012, Y0, 0), new THREE.Vector3(0.407, Y0, 0)], p.c2, p.c3];
      rig.setFlows(flows);
      rig.wireCoax();
      A = rig.anchors();
    }
    rig.setShunt(state.Rs);
    rewave();
  }
  function rewave() {
    const s = { shape: state.shape, A: state.A, f: state.f, Rs: state.Rs, C: F.C, on: state.on };
    const k = JSON.stringify(s);
    if (k === wKey) return;
    wKey = k; w = waveform(s);
    // la fase di di/dt rispetto a i (prima armonica), per lo sfasamento letto dall'oscilloscopio senza integratore
    let a1 = 0, b1 = 0, a2 = 0, b2 = 0;
    for (let j = 0; j < w.n; j++) { const h = (j + 1 < w.n ? w.u[j + 1] : 1) - w.u[j], ph = 2 * Math.PI * w.u[j]; a1 += w.i[j] * Math.sin(ph) * h; b1 += w.i[j] * Math.cos(ph) * h; a2 += w.di[j] * Math.sin(ph) * h; b2 += w.di[j] * Math.cos(ph) * h; }
    let dp = ((Math.atan2(b2, a2) - Math.atan2(b1, a1)) * 180) / Math.PI; dp = ((dp + 540) % 360) - 180;
    w.dphiDi = dp;
    let dmax = 0; for (let j = 0; j < w.n; j++) dmax = Math.max(dmax, Math.abs(w.di[j])); w.dipk = dmax;
  }
  /** La frazione di corrente concatenata dove sta adesso la bobina, e il campo che ne viene (efficace, teorico). */
  const Gp = () => enclosed(F, probe.r, probe.x);
  const Bof = (I) => (probe.r > 1e-4 ? (MU0 * Gp() * I) / (2 * Math.PI * probe.r) : 0);
  /** Le correnti efficaci che attraversano la superficie scelta. */
  function surfCurrents() {
    const G = Gp(), I = w.Irms, condAt = (x) => (Math.abs(x) > F.d / 2 + F.t / 2 ? 1 : 0);
    const xBag = state.where === 'gap' ? -0.3 : 0;
    const cond = state.surf === 'bag' ? condAt(xBag) : condAt(probe.x);
    return { Ic: cond * I, Is: (G - cond) * I, conc: G * I, xBag };
  }

  // ───────────────────────── la sonda che si sposta ─────────────────────────
  let moving = false;
  function stepProbe(dt) {
    const t = probeTarget(), v = 0.3 * dt, safe = state.R + 0.035;
    const before = `${probe.x}|${probe.r}`;
    const to = (key, goal) => { const dd = goal - probe[key]; probe[key] += Math.sign(dd) * Math.min(Math.abs(dd), v); };
    if (Math.abs(probe.x - t.x) > 1e-6) {
      // prima la bobina esce dalle armature, poi il carrello scorre, poi la bobina rientra
      if (probe.r < safe - 1e-6) to('r', safe); else to('x', t.x);
    } else to('r', t.r);
    moving = `${probe.x}|${probe.r}` !== before;
    if (moving) { rig.setProbe(probe.x, probe.r); rig.wireCoax(); }
  }

  // ───────────────────────── il lettore di campo e l'oscilloscopio ─────────────────────────
  let Bread = 0, readTimer = 0;
  function stepReader(dt) {
    const Bth = Bof(w.Irms), sg = NOISE.meter;
    const target = Math.sqrt((Bth + gauss() * sg * 0.5) ** 2 + (gauss() * sg) ** 2);
    Bread += (target - Bread) * Math.min(1, dt / 0.25);
    readTimer += dt;
  }
  let scopeShot = null;
  const ch2Of = (j) => (state.integ ? K_INT * (MU0 * Gp() * w.i[j]) / (2 * Math.PI * Math.max(1e-4, probe.r)) : (GAIN * COIL.N * COIL.A * MU0 * Gp() * w.di[j]) / (2 * Math.PI * Math.max(1e-4, probe.r)));
  const ch2At = (u) => (state.integ ? K_INT * (MU0 * Gp() * sample(w, 'i', u)) / (2 * Math.PI * Math.max(1e-4, probe.r)) : (GAIN * COIL.N * COIL.A * MU0 * Gp() * sample(w, 'di', u)) / (2 * Math.PI * Math.max(1e-4, probe.r)));
  const sig2 = () => (state.integ ? NOISE.int : NOISE.dir);
  function ch2Peak() { let p = 0; for (let j = 0; j < w.n; j++) p = Math.max(p, Math.abs(ch2Of(j))); return p; }
  function autoset() {
    const pick = (pk) => VDIVS.indexOf(VDIVS.find((x) => x >= pk / 3.6) ?? VDIVS[VDIVS.length - 1]);
    const v1 = pick(Math.max(2e-3, state.Rs * w.ipk)), v2 = pick(Math.max(ch2Peak(), 2.5 * sig2()));
    const ti = TDIVS.indexOf(TDIVS.find((x) => x >= 2 / (10 * state.f) - 1e-15) ?? TDIVS[TDIVS.length - 1]);
    if (v1 !== state.v1I || v2 !== state.v2I || ti !== state.tI) { state.v1I = v1; state.v2I = v2; state.tI = ti; ui.refresh('v1I'); ui.refresh('v2I'); ui.refresh('tI'); }
  }
  function capture() {
    const tdiv = TDIVS[state.tI], Wd = 10 * tdiv, T = w.T;
    // il trigger: CH1 che sale passando per lo zero
    let ut = 0;
    if (state.on) for (let j = 0; j < w.n; j++) { const a = w.i[j], b = w.i[(j + 1) % w.n]; if (a < 0 && b >= 0) { const ub = j + 1 < w.n ? w.u[j + 1] : 1; ut = w.u[j] + ((0 - a) / (b - a || 1)) * (ub - w.u[j]); break; } }
    const tA = ut * T - 0.1 * Wd, tB = tA + Wd, sn = sig2();
    const x = [], y1 = [], y2 = [];
    const k0 = Math.floor(tA / T), k1 = Math.ceil(tB / T), per = (k1 - k0) * w.n;
    if (per <= 4000) {
      for (let k = k0; k <= k1; k++) for (let j = 0; j < w.n; j++) {
        const t = (k + w.u[j]) * T;
        if (t < tA || t > tB) continue;
        x.push((t - tA) / Wd); y1.push(state.Rs * w.i[j]); y2.push(ch2Of(j) + gauss() * sn);
      }
    } else {
      for (let q = 0; q <= 2000; q++) { const t = tA + (q / 2000) * Wd, u = t / T; x.push(q / 2000); y1.push(state.Rs * sample(w, 'i', u)); y2.push(ch2At(u) + gauss() * sn); }
    }
    // le misure: valori efficaci e sfasamento, dal periodo intero
    let s2 = 0; for (let j = 0; j < w.n; j++) { const h = (j + 1 < w.n ? w.u[j + 1] : 1) - w.u[j]; s2 += ch2Of(j) ** 2 * h; }
    const meas = state.on ? { v1rms: state.Rs * w.Irms, v2rms: Math.sqrt(s2 + sn * sn), f: state.f, dphi: state.shape === 'sine' ? (state.integ ? 0 : w.dphiDi) + gauss() * 0.4 : null } : null;
    return { c1: { x, y: y1 }, c2: { x, y: y2 }, vdiv1: VDIVS[state.v1I], vdiv2: VDIVS[state.v2I], tdiv, trig: state.on, meas };
  }

  // ───────────────────────── la scansione radiale e i punti annotati ─────────────────────────
  let scan = null, pts = [];
  const cfgKey = () => `${state.R}|${state.d}|${state.Rs}|${state.shape}|${state.A}|${state.f}|${state.on}`;
  function mark() { if (probe.r < 0.004) return; pts.push({ r: probe.r, B: Bread, where: Math.abs(probe.x) < 0.01 ? 'gap' : 'wire', key: cfgKey() }); }
  function scanList() {
    const r0 = state.where === 'wire' ? 0.02 : 0.015, r1 = Math.min(R_PROBE_MAX, 2.4 * state.R), out = [];
    for (let k = 0; k < 12; k++) out.push(Number((r0 + ((r1 - r0) * k) / 11).toFixed(4)));
    out.push(state.R); out.sort((a, b) => a - b);
    return out;
  }
  function startScan() { scan = { list: scanList(), k: -1 }; state.scan = true; ui.refresh('scan'); nextScan(); }
  function nextScan() {
    scan.k++;
    if (scan.k >= scan.list.length) { stopScan(); return; }
    state.r = scan.list[scan.k]; ui.refresh('r'); scan.t = 0;
  }
  function stopScan() { scan = null; if (state.scan) { state.scan = false; ui.refresh('scan'); } }
  function stepScan(dt) {
    if (!scan) return;
    if (moving) { scan.t = 0; return; }
    scan.t += dt;
    if (scan.t < 1.1) return;
    mark(); nextScan();
  }

  // ───────────────────────── esperimenti classici ─────────────────────────
  let paused = false, seq = null, pendingView = null, held = false;
  function applySet(o) { Object.assign(state, o); build(); ui.refresh(); ui.sync(); }
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!st) { seq = null; return; }
    if (!seq.started) { seq.started = true; seq.t = 0; seq.need = st.wait || 0; if (st.set) applySet(st.set); if (st.scan) startScan(); }
    seq.t += dt;
    if (st.waitScan ? !scan : seq.t >= seq.need - 1e-9) { seq.i++; seq.started = false; }
    if (seq.i >= seq.list.length) seq = null;
  }

  // ───────────────────────── interfaccia ─────────────────────────
  ui = createUI(state, {
    presets: PRESETS, views: VIEWS, VDIVS, TDIVS,
    text: {
      A: () => `${fmt.num(state.A, 2)} V di picco`,
      f: () => `${fmt.hz(state.f)} · T = ${fmt.secs(1 / state.f)}`,
      r: () => `${fmt.cm(probeTarget().r)}${probeTarget().r < state.R && state.where === 'gap' ? ' · dentro' : ''}`,
      v1: () => `${fmt.volt(VDIVS[state.v1I])}/div`,
      v2: () => `${fmt.volt(VDIVS[state.v2I])}/div`,
      t: () => `${fmt.secs(TDIVS[state.tI])}/div`,
    },
  }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        seq = null; paused = false; held = false; stopScan();
        const { clear, ...rest } = p[3];
        if (clear) pts = [];
        Object.assign(state, BASE_STATE, rest);
        build(); ui.refresh(); ui.sync();
        seq = { list: p[4], i: 0, started: false };
        pendingView = p[5];
        break;
      }
      case 'view': setView(arg); break;
      case 'R': case 'd': case 'Rs': case 'shape': case 'A': case 'fl': case 'on': seq = null; build(); ui.refresh(); break;
      case 'where': case 'r': seq = null; if (k === 'where' || !scan) stopScan(); ui.refresh('r'); break;
      case 'toEdge': seq = null; stopScan(); state.r = state.R; ui.refresh('r'); break;
      case 'scan': seq = null; if (state.scan) startScan(); else stopScan(); break;
      case 'mark': mark(); break;
      case 'clear': pts = []; break;
      case 'xray': rig.setXray(state.xray); break;
      case 'integ': case 'autoset': ui.refresh('v1I'); ui.refresh('v2I'); ui.refresh('tI'); break;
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
  let A = {};
  tags.add('Generatore di funzioni', '', (o) => o.copy(A.gen));
  tags.add('Oscilloscopio · CH1 corrente · CH2 campo', '', (o) => o.copy(A.scope));
  tags.add('Amplificatore della bobina', '', (o) => o.copy(A.amp));
  const tagShunt = tags.add('', '', (o) => o.copy(A.shunt));
  const tagPlates = tags.add('', '', (o) => o.copy(A.plates));
  const tagCoil = tags.add('Bobina esploratrice', 'nocase', (o) => o.copy(A.coil));
  const far = () => camera.position.distanceTo(stage.controls.target) > 0.9;
  tags.add('Il filo', 'nocase', (o) => o.copy(A.wireL), far);

  // ───────────────────────── inquadrature ─────────────────────────
  const DEG = Math.PI / 180;
  const Vv = (x, y, z) => new THREE.Vector3(x, y, z);
  function freeRect() {
    const Wd = window.innerWidth, Hh = window.innerHeight, m = 22;
    const live = document.getElementById('live').getBoundingClientRect(), lay = ui.layout();
    if (Wd <= 860) return { x0: m, x1: Wd - m, y0: 96, y1: (live.height ? live.top : Hh) - m };
    return { x0: lay.left + m + 20, x1: (live.height ? live.left : Wd) - m - 20, y0: 84, y1: lay.metricsTop - m };
  }
  function fitPose(dirv, pts3) {
    const cam = camera.clone(), rect = freeRect(), Wd = window.innerWidth, Hh = window.innerHeight;
    const target = new THREE.Box3().setFromPoints(pts3).getCenter(new THREE.Vector3());
    const pv = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
    const bounds = () => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, behind = false;
      for (const p of pts3) { pv.copy(p).project(cam); if (pv.z > 1 || pv.z < -1) behind = true; const x = (pv.x * 0.5 + 0.5) * Wd, y = (-pv.y * 0.5 + 0.5) * Hh; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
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
    const R = state.R;
    if (id === 'cap') return fitPose(Vv(0.45, 0.32, 1).normalize(), box(-0.44, 0, -R, 0.44, Y0 + R + 0.02, RAIL_FRONT));
    if (id === 'gapv') { const r = Math.max(0.08, probe.r); return fitPose(Vv(0.6, 0.32, 1).normalize(), box(-0.05, Y0 - 0.75 * R, -0.03, 0.05, Y0 + R * 0.75, r + 0.04)); }
    if (id === 'instr') return fitPose(Vv(0.38, 0.5, 1).normalize(), box(0.16, 0, -0.66, 0.78, 0.2, 0.08));
    const P = [[-0.76, 0, -0.42], [-0.5, 0.1, -0.12], [0.18, 0.19, -0.64], [0.56, 0.19, -0.46], [0.8, 0.08, -0.22], [0.66, 0.05, 0.12], [-0.37, 0, 0.47], [0.17, 0, 0.47], [0, Y0 + R, 0], [0, 0, 0]];
    return fitPose(Vv(0.3, 0.55, 1).normalize(), P.map(([x, y, z]) => Vv(x, y, z)));
  }
  const RAIL_FRONT = 0.48;
  function setView(id, instant = false) {
    const v = viewPose(id);
    if (instant) { camera.position.set(...v.pos); stage.controls.target.set(...v.target); stage.controls.update(); } else stage.flyTo(v.pos, v.target);
  }
  function onResize() {
    const ww = window.innerWidth, hh = window.innerHeight, r = freeRect();
    stage.resize(ww, hh, Math.round((r.x0 + r.x1) / 2 - ww / 2), Math.round(hh / 2 - (r.y0 + r.y1) / 2));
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
    return hit ? KEYS.find((k) => rig.genKeys[k] === hit.object) || null : null;
  }
  canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
    down = null;
    if (moved >= 6 || dt >= 600) return;
    const p = pickAt(e);
    if (!p) return;
    seq = null; state.shape = p; ui.refresh('shape'); build();
  });
  canvas.addEventListener('pointermove', (e) => { moveEv = e.buttons === 0 ? e : null; });
  canvas.addEventListener('pointerleave', () => { moveEv = null; canvas.classList.remove('pick'); });
  function stepHover() { if (!moveEv) return; canvas.classList.toggle('pick', !!pickAt(moveEv)); moveEv = null; }

  const SURF = ['off', 'flat', 'bag'];
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { if (!(e.target instanceof HTMLButtonElement)) { e.preventDefault(); seq = null; state.on = !state.on; ui.refresh('on'); build(); } }
    else if (k === 'p') paused = !paused;
    else if (k === 'g') { seq = null; stopScan(); state.where = state.where === 'gap' ? 'wire' : 'gap'; ui.refresh('where'); ui.refresh('r'); }
    else if (k === 's') { seq = null; if (scan) stopScan(); else startScan(); }
    else if (k === 'm') mark();
    else if (k === 'i') { state.integ = !state.integ; ui.refresh('integ'); }
    else if (k === 'e') { state.showE = !state.showE; ui.refresh('showE'); }
    else if (k === 'b') { state.showB = !state.showB; ui.refresh('showB'); }
    else if (k === 'x') { state.xray = !state.xray; ui.refresh('xray'); rig.setXray(state.xray); }
    else if (k === 'a') { state.surf = SURF[(SURF.indexOf(state.surf) + 1) % 3]; ui.refresh('surf'); }
    else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault(); seq = null;
      const s = k === 'arrowright' ? 1 : -1;
      state.f = Math.max(F_MIN, Math.min(F_MAX, Number((state.f * (e.shiftKey ? 1.25 : 1.02) ** s).toPrecision(3)))); ui.refresh('fl'); build();
    } else if (k === 'arrowup' || k === 'arrowdown') {
      e.preventDefault(); seq = null; stopScan();
      state.r = Math.max(0, Math.min(R_PROBE_MAX, Math.round((state.r + (k === 'arrowup' ? 1 : -1) * (e.shiftKey ? 0.02 : 0.005)) * 1000) / 1000)); ui.refresh('r');
    } else if (k >= '1' && k <= '4') setView(VIEWS()[Number(k) - 1][0]);
  });

  // ───────────────────────── grafici ─────────────────────────
  let theta = 0;
  function drawPlot() {
    const kind = state.plotKind;
    if (kind === 'tempo') {
      if (!state.on) { ui.drawPlot({ empty: 'uscita spenta' }); return; }
      const xs = [], yE = [], yI = [], yB = [], n = 480;
      for (let q = 0; q <= n; q++) { const u = (2 * q) / n; xs.push(u); yE.push(sample(w, 'vC', u) / Math.max(1e-12, w.vpk)); yI.push(sample(w, 'i', u) / Math.max(1e-15, w.ipk)); yB.push(yI[q]); }
      const g = [theta, theta + 1].map((u) => ({ x0: u, y0: -1.3, x1: u, y1: 1.3, color: 'rgba(18,21,26,0.4)', dash: [4, 5] }));
      ui.drawPlot({
        series: [{ x: xs, y: yE, color: COLORS.E, width: 3 }, { x: xs, y: yI, color: COLORS.I, width: 3 }, { x: xs, y: yB, color: COLORS.B, width: 2.5, dash: [9, 7] }],
        guides: g, X0: 0, X1: 2, Y0: -1.3, Y1: 1.3, xLabel: 't / T', yLabel: 'rispetto al massimo', legend: [['E', COLORS.E], ['I = I_s', COLORS.I], ['B', COLORS.B]],
      });
      return;
    }
    const I = w.Irms, X1 = R_PROBE_MAX * 100, xs = [], gap = [], wire = [], ideal = [];
    const conc = kind === 'conc', toY = (r, B) => (conc ? ((2 * Math.PI * r * B) / MU0) * 1000 : B * 1e9);
    for (let q = 1; q <= 200; q++) {
      const r = (q / 200) * R_PROBE_MAX;
      xs.push(r * 100);
      gap.push(toY(r, (MU0 * enclosed(F, r, 0) * I) / (2 * Math.PI * r)));
      wire.push(r < R_WIRE_MIN ? NaN : toY(r, (MU0 * enclosed(F, r, -WIRE_X) * I) / (2 * Math.PI * r)));
      ideal.push(toY(r, idealB(state.R, r, true, I)));
    }
    const key = cfgKey(), points = [];
    let top = conc ? I * 1000 * 1.1 : 0;
    for (const v of [...gap, ...ideal]) if (isFinite(v)) top = Math.max(top, v);
    if (!conc) top = Math.min(top, Math.max(...gap) * 2.6);
    for (const p of pts) {
      const y = toY(p.r, p.B), mine = p.key === key;
      points.push({ x: p.r * 100, y, color: mine ? (p.where === 'gap' ? COLORS.gap : COLORS.wire) : 'rgba(120,126,135,0.45)', r: mine ? 6.5 : 4.5 });
      if (mine) top = Math.max(top, y);
    }
    if (probe.r > 0.003) points.push({ x: probe.r * 100, y: toY(probe.r, Bread), color: '#ffffff', r: 7, ring: Math.abs(probe.x) < 0.01 ? COLORS.gap : COLORS.wire });
    top = Math.max(1e-6, top * (conc ? 1.3 : 1.15));
    const wireS = { x: [], y: [] }; xs.forEach((x, i) => { if (isFinite(wire[i])) { wireS.x.push(x); wireS.y.push(Math.min(wire[i], top * 3)); } });
    const guides = [{ x0: state.R * 100, y0: 0, x1: state.R * 100, y1: top, color: 'rgba(18,21,26,0.35)', dash: [3, 5] }];
    const notes = [{ x: state.R * 100, y: top * 0.07, text: 'bordo R', align: 'left', dx: 8, color: '#2a2f36' }];
    if (conc) { guides.push({ x0: 0, y0: I * 1000, x1: X1, y1: I * 1000, color: 'rgba(198,42,30,0.5)', dash: [8, 6] }); notes.push({ x: X1, y: I * 1000, text: 'I nel filo', align: 'right', dx: -8, dy: -16, color: COLORS.I }); }
    ui.drawPlot({
      series: [{ x: xs, y: ideal, color: COLORS.th, width: 1.8, dash: [3, 5] }, wireS.x.length ? { x: wireS.x, y: wireS.y, color: COLORS.wire, width: 2.5 } : { x: [], y: [] }, { x: xs, y: gap, color: COLORS.gap, width: 3 }],
      points, guides, notes, X0: 0, X1, Y0: 0, Y1: top, xLabel: 'r (cm)', yLabel: conc ? '2πrB/μ₀ (mA eff.)' : 'B (nT eff.)',
      legend: [['armature', COLORS.gap], ['filo', COLORS.wire], ['ideale', COLORS.th]],
    });
  }

  // ───────────────────────── misure ─────────────────────────
  const sm = (s) => s.replace(/ (mV|V|mA|µA|nA|A|Hz|kHz|MHz|ms|s|µs|ns|Ω|kΩ|pF|nT|pT|cm)$/, ' <small>$1</small>');
  const where = () => (Math.abs(probe.x) < 0.005 ? 'fra le armature' : Math.abs(probe.x + WIRE_X) < 0.005 ? 'attorno al filo' : 'in viaggio');
  function hud() {
    ui.setPause(paused ? 'Riprendi' : 'Pausa');
    ui.setHold(held);
    const Bth = Bof(w.Irms), sc = surfCurrents(), G = Gp();
    const status = !state.on ? 'uscita spenta' : scan ? `scansione · ${scan.k + 1} di ${scan.list.length}` : moving ? 'la bobina si sposta' : where();
    ui.setStatus(paused ? 'in pausa' : status, !paused && state.on, !state.on);
    ui.setClock(`${fmt.num(Bread * 1e9, Bread * 1e9 < 10 ? 2 : 1)} <small>nT</small>`);
    ui.setSide(`r = ${fmt.cm(probe.r)} · ${where()}`, `I<sub>eff</sub> ${fmt.amp(w.Irms)}`);
    const u = theta, I = sample(w, 'i', u), e = sample(w, 'vC', u) / Math.max(1e-12, w.vpk), j = I / Math.max(1e-15, w.ipk);
    ui.drawSchema({
      R: state.R, d: state.d, lines: F.lines, x: probe.x, r: probe.r, surf: state.surf, xBag: sc.xBag,
      I: state.on ? j : 0, e: state.on ? e : 0, Bp: state.on ? Math.sign(j) * Math.min(1, (0.85 * G * state.R) / Math.max(0.01, probe.r)) * Math.abs(j) : 0,
      rTxt: fmt.cm(probe.r), Btxt: fmt.nT(Bread), conc: fmt.amp(sc.conc), Ic: fmt.amp(sc.Ic), Is: fmt.amp(sc.Is), Itxt: fmt.amp(w.Irms),
    });
    const Bideal = idealB(state.R, probe.r, where() !== 'attorno al filo', w.Irms);
    ui.setSolution({ R: state.R, d: state.d, C: F.C, Cideal: F.Cideal, f: state.f, A: state.A, Rs: state.Rs, Rt: w.Rt, shape: state.shape, on: state.on, Irms: w.Irms, r: probe.r, where: state.where, Gnow: G, Bth, Bideal, Jd: w.Irms / (Math.PI * state.R * state.R) });
    ui.setBuild(`Armature di ${fmt.num(state.R * 200, 0)} cm a ${fmt.num(state.d * 100, 0)} cm: C = ${fmt.pf(F.C)}. Il generatore carica e scarica il condensatore attraverso ${fmt.ohm(state.Rs)}; la bobina sta a ${fmt.cm(probe.r)} dall'asse, ${where()}.`);
    const Imeas = w.Irms * (1 + gauss() * 0.002);
    const surfName = state.surf === 'bag' ? 'superficie a sacco' : 'superficie piatta';
    ui.setMetrics([
      { k: 'Frequenza', p: 3, v: sm(fmt.hz(state.f)), s: `T = ${fmt.secs(1 / state.f)}` },
      { k: 'Corrente nel filo', v: sm(fmt.amp(Imeas)), s: 'CH1 / R<sub>s</sub>, efficace' },
      { k: 'Capacità', p: 3, v: sm(fmt.pf(F.C)), s: `senza i bordi ${fmt.pf(F.Cideal)}` },
      { k: 'Campo alla bobina', v: sm(fmt.nT(Bread)), s: `teoria ${fmt.nT(Bth)}` },
      { k: 'Conduzione', p: 2, v: sm(fmt.amp(sc.Ic)), s: `I<sub>c</sub> attraverso la ${surfName}` },
      { k: 'Spostamento', p: 2, v: sm(fmt.amp(sc.Is)), s: `ε₀ dΦ<sub>E</sub>/dt · somma ${fmt.amp(sc.conc)}` },
    ]);
    tags.setText(tagShunt, `Resistore di misura · ${fmt.ohm(state.Rs)}`);
    tags.setText(tagPlates, `Armature · Ø ${fmt.num(state.R * 200, 0)} cm · d = ${fmt.num(state.d * 100, 0)} cm`);
    tags.setText(tagCoil, `Bobina esploratrice · r = ${fmt.cm(probe.r)}`);
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0, scopeTimer = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    if (!paused) { stepSeq(dt); stepScan(dt); theta = (theta + dt / state.Tv) % 1; }
    stepProbe(dt);
    stepReader(dt);
    if (pendingView) { setView(pendingView); pendingView = null; }
    // i campi, al rallentatore
    const on = state.on, I = on ? sample(w, 'i', theta) : 0, j = I / Math.max(1e-15, w.ipk), vrel = on ? sample(w, 'vC', theta) / Math.max(1e-12, w.vpk) : 0;
    const b = [];
    for (const x of RING_X) for (const rk of [0.3, 0.6, 0.9, 1.25, 1.7]) { const rr = rk * state.R; b.push(Math.min(1, (0.85 * enclosed(F, rr, x) * state.R) / rr) * Math.abs(j)); }
    rig.setFields({ showE: state.showE, showB: state.showB, showJ: state.showJ, e: vrel, j, b, bSign: Math.sign(j) });
    rig.setCharges(vrel);
    const sc = surfCurrents();
    rig.setAmpere(state.surf, probe.x, probe.r, sc.xBag);
    rig.drawDots(state.dots && on, 0.03 * vrel);
    readTimer > 0.3 && (readTimer = 0, rig.drawAmp({ B: fmt.num(Bread * 1e9, Bread * 1e9 < 10 ? 2 : 1), integ: state.integ, on: true }));
    rig.drawGen({ shape: state.shape, f: state.f, A: state.A, on: state.on });
    if (state.autoset) autoset();
    scopeTimer += dt;
    if (scopeTimer > 0.05 || !scopeShot) {
      scopeTimer = 0;
      if (!held || !scopeShot) scopeShot = capture();
      rig.drawScope({ ...scopeShot, run: !held });
    }
    stepHover();
    stage.outlined = state.outline ? [rig.capG, rig.arm] : [];
    stage.update(dt);
    tags.update(camera, window.innerWidth, window.innerHeight, state.labels);
    if (moving) A = rig.anchors();
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.08) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  stage.setAmbient(0.04 + 0.96 * state.ambient);
  Object.assign(probe, probeTarget());
  rig.setProbe(probe.x, probe.r);
  build();
  rig.drawAmp({ B: '0,00', integ: state.integ, on: true });
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  A = rig.anchors();
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = {
    state, ui, stage, rig, THREE, plotView, setView, setPaused: (v) => { paused = v; }, F: () => F, w: () => w, probe, pts: () => pts,
    Bread: () => Bread, seq: () => seq, stopSeq: () => { seq = null; }, scan: () => scan, shot: () => scopeShot, theta: (v) => { if (v != null) theta = v; return theta; },
    preset: (id) => { const bt = [...document.querySelectorAll('#presets .btn')].find((x) => x.dataset.id === id); bt?.click(); },
  };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
