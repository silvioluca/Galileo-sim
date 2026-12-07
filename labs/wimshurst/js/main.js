// main.js — La macchina di Wimshurst
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { Machine, DISK, BARS, BALLS, QMAX, RATIO, breakdownCurve, peek } from './physics.js';
import { Rig, BASEB, POST_X, JAR, CRANK, FACE, sectorAt, ballAt } from './rig.js';
import { createUI, fmt } from './ui.js';

const DEG = Math.PI / 180;
const BASIC = { motor: false, crank: 1.2, dir: 'fwd', brushes: true, jars: true, gap: 3, hum: 40, ambient: 1, plotKind: 'V' };
const state = { ...BASIC, charges: true, outline: false, labels: true, quality: 'low' };
const INK = '#2a2f36', VIOLET = '#7b5cc4', AMBER = '#e0a020', BRASS = '#b8913f', BLUE = '#6e8fae', POSC = '#d8342a', NEGC = '#2c67dc';

// esperimenti classici: [id, testo, descrizione, impostazioni, passi, inquadratura]
const ON = { set: { motor: true } }, OFF = { set: { motor: false } };
const PRESETS = [
  ['start', 'L\'avvio', 'I settori partono quasi scarichi: restano pochi picocoulomb dall\'ultima volta. A ogni passaggio davanti alle spazzole la carica si moltiplica per induzione, e in un paio di secondi i dischi sono carichi: sopra da una parte, sotto dall\'altra. Il segno dipende da quei residui, cioè dal caso', { plotKind: 'q', gap: 4 }, [{ wait: 0.5 }, ON, { wait: 7 }], 'disks'],
  ['sparks', 'Le scintille', 'Con le sfere a 3 cm e le bottiglie collegate, la tensione sale finché l\'aria fra le sfere cede: una scintilla grossa e rumorosa, che scarica le bottiglie, poi si ricomincia', { gap: 3 }, [ON, { wait: 10 }], 'gap'],
  ['jars', 'Le bottiglie di Leida', 'Senza bottiglie la capacità dei terminali è di pochi picofarad: scintille piccole e fitte. Collegate le armature esterne, la capacità diventa una decina di volte più grande: scintille rare, ma ognuna con un\'energia molte volte maggiore', { gap: 2.5, jars: false }, [ON, { wait: 5 }, { set: { jars: true } }, { wait: 8 }], 'overview'],
  ['distance', 'Più lontano, più tensione', 'Le sfere si allontanano a poco a poco: ogni scintilla segna sul grafico la tensione a cui l\'aria ha ceduto. Oltre una decina di centimetri la scintilla non scocca più: dalle sfere esce solo l\'effetto corona', { gap: 1, jars: false, plotKind: 'gap' }, [ON, { wait: 3 }, { set: { gap: 2 } }, { wait: 3 }, { set: { gap: 4 } }, { wait: 3.5 }, { set: { gap: 6 } }, { wait: 4 }, { set: { gap: 8 } }, { wait: 4.5 }, { set: { gap: 10 } }, { wait: 6 }], 'overview'],
  ['brushes', 'Senza spazzole', 'Tolte le barre neutralizzatrici, i dischi girano ma non succede niente: nessun settore può prendere carica per induzione. Rimesse le barre, la macchina si avvia da sola', { brushes: false, plotKind: 'q' }, [ON, { wait: 5 }, { set: { brushes: true } }, { wait: 7 }], 'disks'],
  ['reverse', 'Al contrario', 'Girata all\'indietro, ogni settore arriva ai pettini prima di passare dalle spazzole: la carica indotta viene portata via prima di poter indurre altra carica, e la macchina non si avvia. Nel verso giusto parte subito', { dir: 'rev', plotKind: 'q' }, [ON, { wait: 6 }, { set: { dir: 'fwd' } }, { wait: 7 }], 'disks'],
  ['polarity', 'Chi decide il segno?', 'Tre avvii, ripartendo ogni volta con i dischi scarichi: la sfera di destra può diventare positiva o negativa. Decide il piccolo residuo di carica che c\'era sui settori', { gap: 4 }, [ON, { wait: 4.5 }, OFF, { wait: 0.8 }, { fresh: true }, { wait: 0.4 }, ON, { wait: 4.5 }, OFF, { wait: 0.8 }, { fresh: true }, { wait: 0.4 }, ON, { wait: 4.5 }], 'disks'],
  ['humid', 'L\'aria umida', 'Con l\'80% di umidità le superfici dei dischi conducono un poco e la carica dei settori si disperde prima di moltiplicarsi: la macchina non parte. Al 60% si avvia, ma lentamente', { hum: 80, plotKind: 'q' }, [ON, { wait: 6 }, { set: { hum: 60 } }, { wait: 9 }], 'overview'],
  ['dark', 'Al buio', 'A luci spente si vedono le scintille e, con le sfere lontane, il bagliore viola dell\'effetto corona', { gap: 4, ambient: 0.06 }, [ON, { wait: 9 }, { set: { gap: 10 } }, { wait: 7 }], 'overview'],
];
const VIEWS = [['overview', 'Panoramica'], ['disks', 'Dischi'], ['gap', 'Spinterometro'], ['jars', 'Bottiglie']];
const KINDS = [['V', 'tensione', 'La tensione fra le due sfere nel tempo, con quella a cui scocca la scintilla'], ['q', 'settori', 'La carica media sui settori e la corrente dei pettini: all\'avvio cresce in modo esponenziale'], ['gap', 'scarica', 'La tensione di scarica secondo la distanza fra le sfere: la curva calcolata e le scintille osservate']];
const smooth = (k) => k * k * (3 - 2 * k);

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-1.4, 3.4, 2.6], keyTarget: [0, 0.25, 0], shadowBox: [-1.2, 1.2, 1.2, -1.2], shadowFar: 8, fog: [8, 55] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  const rig = new Rig();
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));
  const look = { signPx: 12 };
  let m, paused = false, view = 'overview', pendingView = null, seq = null;
  let simT = 0, nextS = 0, plotDirty = true, rec = [], spark = null, sparkId = 0, crankA = 0;
  let gapCur = state.gap / 100, disch = null;

  // ───────────────────────── montaggio ─────────────────────────
  const fresh = () => { m = new Machine(1 + Math.floor(Math.random() * 2e9)); m.setGap(gapCur); };
  const crankRate = () => (state.motor ? state.crank * (state.dir === 'fwd' ? 1 : -1) : 0);

  // ───────────────────────── la scarica: le sfere si toccano ─────────────────────────
  function discharge() { if (!disch) disch = { list: [{ g: 0, v: 0.12, hold: 0.4 }, { g: null, v: 0.12, hold: 0 }] }; }
  function stepGap(dt) {
    let goal = state.gap / 100, v = 0.06;
    if (disch) { const it = disch.list[0]; goal = it.g == null ? state.gap / 100 : it.g; v = it.v; }
    if (Math.abs(gapCur - goal) > 1e-6) {
      gapCur += Math.sign(goal - gapCur) * Math.min(Math.abs(goal - gapCur), v * dt * (0.35 + 0.65 * smooth(Math.min(1, Math.abs(goal - gapCur) / 0.01))));
      m.setGap(gapCur);
    } else if (disch) {
      const it = disch.list[0]; it.hold -= dt;
      if (it.hold <= 0) { disch.list.shift(); if (!disch.list.length) disch = null; }
    }
  }

  // ───────────────────────── esperimenti classici ─────────────────────────
  function apply(set) {
    Object.assign(state, set);
    if (set.ambient !== undefined) stage.setAmbient(0.04 + 0.96 * state.ambient);
    ui.refresh(); ui.sync();
    plotDirty = true;
  }
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!st) { seq = null; return; }
    if (!seq.started) { seq.started = true; seq.t = 0; if (st.set) apply(st.set); if (st.fresh) { fresh(); } }
    seq.t += dt;
    if (st.wait ? seq.t >= st.wait : true) { seq.i++; seq.started = false; if (seq.i >= seq.list.length) seq = null; }
  }
  function restart(set) {
    seq = null; paused = false; disch = null;
    Object.assign(state, BASIC, set, { motor: false });
    gapCur = state.gap / 100;
    fresh();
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
      case 'motor': case 'crank': case 'dir': case 'brushes': case 'jars': case 'gap': case 'hum': seq = null; break;
      case 'ambient': stage.setAmbient(0.04 + 0.96 * state.ambient); break;
      case 'view': setView(arg); break;
      case 'go': seq = null; state.motor = !state.motor; ui.refresh('motor'); break;
      case 'act': case 'discharge': seq = null; discharge(); break;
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
  tag('Macchina di Wimshurst', 'floor', (o) => o.set(0.17, 0, BASEB.d / 2 + 0.03), () => view === 'overview');
  tag('Settori di alluminio', '', (o) => o.set(-0.12, DISK.y + 0.1, FACE.A + 0.01), () => view === 'disks' || view === 'overview');
  tag('Spazzola', '', (o) => { const a = BARS.A, r = DISK.r1 - 0.012; o.set(r * Math.cos(a), DISK.y + r * Math.sin(a), FACE.A + 0.016); }, () => view === 'disks' && state.brushes);
  tag('Pettine', '', (o) => o.set(POST_X - 0.03, DISK.y + 0.012, 0.03), () => view === 'disks' || view === 'overview');
  tag('Spinterometro', '', (o) => o.set(0, BALLS.y + 0.035, 0), () => view !== 'jars');
  tag('Bottiglia di Leida', 'floor', (o) => o.set(-JAR.x, 0, JAR.z + 0.04), () => view === 'jars' || view === 'overview');
  tag('Manovella', '', (o) => o.set(0.03, CRANK.y - 0.04, CRANK.z + 0.03), () => view === 'disks' || view === 'jars');

  // ───────────────────────── inquadrature ─────────────────────────
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function freeRect() {
    const Wd = window.innerWidth, Hh = window.innerHeight, mg = 22;
    const live = document.getElementById('live').getBoundingClientRect(), lay = ui.layout();
    if (Wd <= 860) return { x0: mg, x1: Wd - mg, y0: 96, y1: (live.height ? live.top : Hh) - mg };
    return { x0: lay.left + mg + 20, x1: (live.height ? live.left : Wd) - mg - 20, y0: 84, y1: lay.metricsTop - mg };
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
    if (id === 'disks') return fitPose(V(0.04, 0.08, 1).normalize(), box(-DISK.R - 0.05, DISK.y - DISK.R - 0.02, 0, DISK.R + 0.05, DISK.y + DISK.R + 0.02, 0.02));
    if (id === 'gap') return fitPose(V(0.25, 0.2, 1).normalize(), box(-0.14, BALLS.y - 0.1, -0.02, 0.14, BALLS.y + 0.03, 0.02));
    if (id === 'jars') return fitPose(V(0.15, 0.75, 1).normalize(), box(-JAR.x - 0.045, 0, JAR.z - 0.05, JAR.x + 0.045, BASEB.h + JAR.h + 0.05, JAR.z + 0.05));
    return fitPose(V(0.32, 0.26, 1).normalize(), box(-BASEB.w / 2 - 0.02, 0, -BASEB.d / 2, BASEB.w / 2 + 0.02, BALLS.y + 0.03, BASEB.d / 2));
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
  function capDir(c, r, n, s, dir, spread = 0.8) {
    const tn = V(...dir).normalize(), ta = V(0, 1, 0).cross(tn); if (ta.lengthSq() < 1e-6) ta.set(1, 0, 0); ta.normalize(); const tb = tn.clone().cross(ta), tv = V();
    for (let i = 0; i < n; i++) {
      const rho = spread * Math.sqrt((i + 0.5) / n), phi = i * 2.39996;
      tv.copy(tn).multiplyScalar(Math.sqrt(1 - rho * rho)).addScaledVector(ta, rho * Math.cos(phi)).addScaledVector(tb, rho * Math.sin(phi)).multiplyScalar(r * 1.1).add(c);
      push(tv.x, tv.y, tv.z, s, 0.003);
    }
  }
  function collectSigns() {
    signs.length = 0;
    if (!state.charges) return;
    // i settori: un segno se carichi, due se molto carichi
    for (const [d, q, ph] of [['A', m.qA, m.phA], ['B', m.qB, m.phB]]) {
      for (let k = 0; k < DISK.n; k++) {
        const f = Math.abs(q[k]) / QMAX, s = Math.sign(q[k]);
        if (f < 0.15) continue;
        if (f < 0.6) { push(...sectorAt(d, ph, k), s, 0.003); continue; }
        push(...sectorAt(d, ph, k, 0.102), s, 0.003); push(...sectorAt(d, ph, k, 0.134), s, 0.003);
      }
    }
    // le sfere e le bottiglie
    const P = m.potentials(state.jars);
    for (const [side, Vt] of [[-1, P.VL], [1, P.VR]]) {
      const c = ballAt(side, gapCur), n = Math.min(7, Math.round(Math.abs(Vt) / 7e3));
      capDir(V(...c), BALLS.a, n, Math.sign(Vt), [-side, 0, 0.6]);
      if (state.jars) {
        const qj = (Vt - P.Vo) * 160e-12, nj = Math.min(5, Math.round(Math.abs(qj) / 0.6e-6)), x = side * JAR.x;
        for (let i = 0; i < nj; i++) {
          push(x, BASEB.h + JAR.h + 0.067 + 0.012 * (i === 0) - 0.02 * (i > 0) * (i % 2), JAR.z + 0.012 * (i > 0), Math.sign(qj), 0.003);   // dentro: il pomello e l'asta
          const a = -0.9 + (1.8 * i) / Math.max(1, nj - 1);
          push(x + (JAR.r + 0.002) * Math.sin(a), BASEB.h + JAR.h * 0.3, JAR.z + (JAR.r + 0.002) * Math.cos(a), -Math.sign(qj), 0.003);   // fuori: l'armatura esterna
        }
      }
    }
  }

  // ───────────────────────── grafici ─────────────────────────
  function sample() {
    const P = m.potentials(state.jars);
    rec.push({ t: simT, V: (P.VR - P.VL) / 1000, q: m.sectorLevel() * 1e9, I: m.I.comb * 1e6 });
    if (rec.length > 1200) rec.shift();
    plotDirty = true;
  }
  const curve = breakdownCurve(0.003, 0.1, 60);
  function drawPlot() {
    plotDirty = false;
    const k = state.plotKind;
    if (k === 'gap') {
      const pts = m.sparks.map((s) => ({ x: s.d * 100, y: s.V / 1000, color: AMBER, r: 6.5, ring: '#ffffff' }));
      ui.drawPlot({ series: [{ x: curve.map((p) => p[0] * 100), y: curve.map((p) => p[1] / 1000), color: INK, width: 2.8 }], points: pts, X0: 0, X1: 10, Y0: 0, Y1: 110, xLabel: 'distanza (cm)', yLabel: 'tensione di scarica (kV)', legend: [['calcolata', INK], ['scintille', AMBER]] });
      return;
    }
    const t1 = Math.max(20, simT), t0 = t1 - 20, r = rec.filter((x) => x.t >= t0), xs = r.map((x) => x.t);
    if (k === 'V') {
      const Vb = m.gap.Vb / 1000, hi = Math.max(10, Vb * 1.1, ...r.map((x) => Math.abs(x.V))) * 1.08;
      ui.drawPlot({ series: [{ x: xs, y: r.map((x) => x.V), color: INK, width: 3.2 }], hlines: [{ y: Vb, color: AMBER }, { y: -Vb, color: AMBER }], X0: t0, X1: t1, Y0: -hi, Y1: hi, xLabel: 'tempo (s)', yLabel: 'tensione destra − sinistra (kV)', legend: [['sfere', INK], ['scintilla', AMBER]] });
    } else {
      const hi = Math.max(5, ...r.map((x) => Math.max(x.q, x.I * 10))) * 1.12;
      ui.drawPlot({ series: [{ x: xs, y: r.map((x) => x.q), color: INK, width: 3.2 }, { x: xs, y: r.map((x) => x.I * 10), color: BRASS, width: 2.6, dash: [7, 5] }], X0: t0, X1: t1, Y0: 0, Y1: hi, xLabel: 'tempo (s)', yLabel: 'settori (nC) · pettini (×0,1 µA)', legend: [['settori', INK], ['pettini', BRASS]] });
    }
  }

  // ───────────────────────── misure ─────────────────────────
  const clock = (t) => { const s = Math.floor(t + 1e-6); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function hud() {
    const P = m.potentials(state.jars), dV = P.VR - P.VL, I = m.I, level = m.sectorLevel(), ls = m.lastSpark;
    ui.setButtons({ go: state.motor ? 'Ferma' : 'Gira', lit: state.motor && !paused, pause: paused ? 'Riprendi' : 'Pausa', act: 'Scarica', actOn: !!disch, canAct: !disch, busy: !!disch });
    const growing = state.motor && level > 2e-11 && level < 0.3 * QMAX && Math.abs(dV) < 2000;
    ui.setStatus(paused ? 'in pausa' : spark ? 'scintilla' : disch ? 'scarico le sfere' : I.corona > 3e-8 ? 'effetto corona' : growing ? 'la carica si moltiplica' : state.motor ? (level < 2e-11 ? 'non si avvia' : 'si carica') : seq ? 'esperimento' : 'pronto', (!!seq || !!disch || state.motor) && !paused);
    ui.setClock(`${fmt.num(Math.abs(dV) / 1000, 1)} <small>kV</small>`);
    ui.setSide(`tempo ${clock(simT)}`, `dischi ${fmt.num(Math.abs(m.w) / (2 * Math.PI), 1)} giri/s`);
    ui.setMetrics([
      { k: 'Tensione', v: `${fmt.num(Math.abs(dV) / 1000, 1)} <small>kV</small>`, s: `fra le sfere · scocca a ${fmt.num(m.gap.Vb / 1000, 0)} kV` },
      { k: 'Sfera destra', v: `${fmt.kV(P.VR)} <small>kV</small>`, s: `sinistra ${fmt.kV(P.VL)} kV` },
      { k: 'Settori', v: `${fmt.num(level * 1e9, level < 1e-9 ? 2 : 1)} <small>nC</small>`, s: 'carica media di un settore' },
      { k: 'Corrente', v: `${fmt.uA(I.comb)} <small>µA</small>`, s: `dai pettini · manovella ${fmt.num(state.crank, 1)} giri/s` },
      { k: 'Scintille', v: `${m.nSpark}`, s: ls ? `l'ultima a ${fmt.num(Math.abs(ls.V) / 1000, 0)} kV, ${fmt.num(ls.E * 1000, ls.E < 0.01 ? 1 : 0)} mJ` : state.jars ? 'con le bottiglie collegate' : 'senza bottiglie' },
    ]);
    const out = I.leak + I.corona;
    ui.drawSchema({
      disk: { qA: m.qA, qB: m.qB, phA: m.phA, phB: m.phB, qmax: QMAX, barA: BARS.A, barB: BARS.B, brushes: state.brushes, w: m.w, level },
      term: { VL: P.VL, VR: P.VR, dV, Vb: m.gap.Vb, gap: gapCur, jars: state.jars, spark: !!spark },
      flow: {
        comb: I.comb, leak: I.leak, corona: I.corona, spark: I.spark,
        state: growing ? 'si moltiplica' : state.motor && level < 2e-11 ? 'non parte' : state.motor ? 'si carica' : out > 1e-9 ? 'si scarica' : 'ferma',
        note: I.corona > 3e-8 ? 'corona sulle sfere' : state.jars ? 'bottiglie collegate' : 'senza bottiglie',
      },
    });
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
      m.step(dt, { crank: crankRate(), brushes: state.brushes, jars: state.jars, hum: state.hum });
      crankA += (m.w / RATIO) * dt;
      if (m.spark) { const a = ballAt(-1, gapCur), b = ballAt(1, gapCur); spark = { a: [a[0] + BALLS.a, a[1], a[2]], b: [b[0] - BALLS.a, b[1], b[2]], t: m.spark.jars ? 0.45 : 0.3, fat: m.spark.jars && m.spark.E > 0.03, id: ++sparkId }; rig.spark.strike(spark.a, spark.b, { fat: spark.fat }); }
      if (spark) { spark.t -= dt; if (spark.t <= 0) spark = null; }
      simT += dt;
      if (simT >= nextS) { nextS = simT + 0.1; sample(); }
    }
    if (pendingView) { setView(pendingView); pendingView = null; }
    rig.setDisks(m.phA, m.phB);
    rig.setCrank(crankA, m.phA, m.phB);
    rig.setBrushes(state.brushes);
    rig.setJars(state.jars);
    rig.setGap(gapCur);
    rig.setCorona(m.I.corona / 0.3e-6, gapCur, simT, 1 - state.ambient);
    rig.spark.update(paused ? 0 : dt, 1 - state.ambient);
    stage.update(dt);
    collectSigns();
    rig.setSigns(signs, camera, hh, look.signPx);
    stage.outlined = state.outline ? [rig.disk.A, rig.disk.B, rig.crank, rig.term[-1].slide, rig.term[1].slide] : [];
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.1) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); if (plotDirty) drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  fresh();
  stage.setAmbient(0.04 + 0.96 * state.ambient);
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = { state, ui, stage, rig, THREE, look, plotView, setView, machine: () => m, seq: () => seq, paused: () => paused, view: () => view, gap: () => gapCur, setPaused: (p) => { paused = p; } };
  requestAnimationFrame((tt) => { last = tt / 1000; frame(tt); ui.boot(); });
}
boot();
