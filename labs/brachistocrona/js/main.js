// main.js — La brachistocrona e la tautocrona
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { G, BALL, MODES, NP, GAMMA, Track, Ball, Search, Pendulum, raceCurve, bowlCurve, cycloidFit, knotX, cheek, smallT, simpleT } from './physics.js';
import { Rig, laneZ, LW, Y_RACE, Y_BOWL, POST, PZ, BOB_R, CLEAR } from './rig.js';
import { createUI, fmt } from './ui.js';

const DT = 1e-4;                                          // passo di calcolo (s)
const DEG = Math.PI / 180;
const CURVES = {
  line: { name: 'Retta', color: '#3d4654', note: 'La strada più corta' },
  arc: { name: 'Arco', color: '#1f5fd6', note: 'L\'arco di cerchio di Galileo, orizzontale all\'arrivo' },
  par: { name: 'Parabola', color: '#13914b', note: 'Parabola con l\'asse orizzontale, verticale alla partenza' },
  cyc: { name: 'Cicloide', color: '#e0301e', note: 'La brachistocrona: verticale alla partenza' },
  elbow: { name: 'Gomito', color: '#7a3fd0', note: 'Cade a piombo, poi corre in piano: la velocità massima subito, ma la strada più lunga' },
  free: { name: 'La tua', color: '#e08a00', note: 'Una curva da modellare trascinando cinque punti' },
};
const ORDER = ['free', 'cyc', 'elbow', 'par', 'arc', 'line'];      // dalla corsia davanti
const BALLS = ['#e0301e', '#1f5fd6', '#13914b', '#e08a00'];
const BOWLS = { cyc: 'Cicloide', arc: 'Cerchio', par: 'Parabola' };
const BOWL_COL = { cyc: '#e0301e', arc: '#1f5fd6', par: '#13914b' };
const PTS0 = [0.12, 0.28, 0.45, 0.62, 0.8];

const BASE = {
  exp: 'race', curves: ['line', 'arc', 'par', 'cyc'], L: 1.6, H: 0.6, pts: PTS0, bowl: 'cyc', R: 0.18, starts: [80, 60, 40, 20],
  ell: 0.8, amp: 60, mode: 'ideal', slow: 0.25, gen: false, strobe: true, paths: true, plotKind: 'x',
};
const fresh = (o) => ({ ...o, curves: o.curves.slice(), pts: o.pts.slice(), starts: o.starts.slice() });
const state = { ...fresh(BASE), outline: false, labels: true, quality: 'low' };

const RUN = [{ wait: 1 }, { go: true }, { finish: true }];
// esperimenti classici: [id, testo, descrizione, impostazioni, passi, inquadratura]
const PRESETS = [
  ['race', 'La sfida di Bernoulli', 'Basilea, 1696: quale curva porta prima da A a B? Partono insieme retta, arco, parabola e cicloide. La più corta arriva ultima, la cicloide prima', {}, RUN, 'overview'],
  ['galileo', 'L\'arco di Galileo', '1638: Galileo mostra che sull\'arco si scende prima che sulla corda, e lo crede la curva più veloce. La cicloide lo batte', { curves: ['line', 'arc', 'cyc'], H: 0.75 }, RUN, 'front'],
  ['below', 'Più in basso dell\'arrivo', 'Con l\'arrivo lontano e poco più in basso, la cicloide scende 35 cm sotto B e poi risale: la strada in più costa meno della velocità guadagnata', { curves: ['line', 'arc', 'cyc'], L: 2, H: 0.35 }, RUN, 'front'],
  ['elbow', 'Troppo ripida', 'Il gomito cade a piombo e raggiunge subito la velocità dell\'arrivo, ma la strada è più lunga e la cicloide arriva prima', { curves: ['line', 'cyc', 'elbow'], plotKind: 'v' }, RUN, 'front'],
  ['circle', 'Il cerchio che rotola', 'La cicloide è disegnata da un punto del cerchio che rotola sotto la linea di partenza. Senza attriti, mentre la pallina scende il cerchio gira a velocità costante', { curves: ['cyc'], L: 2, H: 0.5, gen: true, slow: 0.1 }, RUN, 'front'],
  ['snell', 'La luce di Bernoulli', 'Johann Bernoulli tratta la pallina come un raggio di luce che accelera scendendo: sulla curva più rapida sen α / v resta costante. Nel grafico succede solo alla cicloide', { plotKind: 'snell' }, RUN, 'front'],
  ['search', 'La curva che si trova da sola', 'Il computer sposta cinque punti a tentativi e tiene le modifiche che accorciano il tempo, senza conoscere la cicloide: ci arriva da solo. Poi la gara', { curves: ['cyc', 'free'], plotKind: 'search' }, [{ wait: 1.2 }, { search: true }, { wait: 1 }, { set: { plotKind: 'x' } }, { go: true }, { finish: true }], 'front'],
  ['tauto', 'Arrivano insieme', 'Quattro palline partono da altezze diverse sulla conca a forma di cicloide: arrivano sul fondo nello stesso istante, e poi oscillano a tempo', { exp: 'bowl', plotKind: 'st' }, [...RUN, { wait: 5 }, { set: { slow: 1 } }], 'overview'],
  ['circleBowl', 'Sul cerchio no', 'La stessa prova su una conca circolare: chi parte più in alto arriva dopo. Poi sulla parabola, dove il ritardo è maggiore', { exp: 'bowl', bowl: 'arc', plotKind: 'tb' }, [...RUN, { wait: 4 }, { set: { bowl: 'par' } }, ...RUN], 'front'],
  ['real', 'Con la pallina vera', 'La pallina rotola, e dove la pista è ripida striscia. I tempi si allungano di circa un quarto; sulla conca a cicloide gli arrivi quasi coincidono, ma non del tutto', { exp: 'bowl', mode: 'real', plotKind: 'tb' }, RUN, 'bottom'],
  ['huygens', 'Il pendolo di Huygens', 'Il filo si appoggia alle ganasce e la sfera percorre una cicloide. Accanto, un pendolo semplice della stessa lunghezza: partono insieme da 70° e il semplice resta indietro', { exp: 'huygens', amp: 70, slow: 1, plotKind: 'xt' }, RUN, 'overview'],
  ['iso', 'Periodo e ampiezza', 'I due pendoli misurati a 10°, 30°, 50° e 75°: il periodo del semplice cresce, quello del cicloidale no', { exp: 'huygens', amp: 10, slow: 1, plotKind: 'TA' }, [10, 30, 50, 75].flatMap((amp) => [{ set: { amp } }, ...RUN]), 'front'],
];
const VIEWS = () => (state.exp === 'race' ? [['overview', 'Panoramica'], ['front', 'Di fronte'], ['start', 'Partenza'], ['end', 'Arrivo']]
  : state.exp === 'bowl' ? [['overview', 'Panoramica'], ['front', 'Di fronte'], ['bottom', 'Il fondo']]
    : [['overview', 'Panoramica'], ['front', 'Di fronte'], ['cheeks', 'Le ganasce']]);
const REBUILD = new Set(['exp', 'curves', 'L', 'H', 'pts', 'bowl', 'R', 'starts', 's0', 's1', 's2', 's3', 'ell', 'amp', 'mode']);

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-1.4, 3.6, 2.9], keyTarget: [0, 0.4, 0], shadowBox: [-1.9, 1.9, 1.5, -1.3], shadowFar: 8, fog: [10, 60] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  const rig = new Rig();
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));

  // ───────────────────────── stato della prova ─────────────────────────
  const isRace = () => state.exp === 'race', isBowl = () => state.exp === 'bowl', isH = () => state.exp === 'huygens';
  let lanes = [], pends = null, pRec = null, phase = 'ready', tRun = 0, acc = 0, nStep = 0, noted = false, paused = false;
  let seq = null, pendingView = null, records = [], plotDirty = true, depth = 1;
  let search = null, searchHist = null, searchAt = 0, drag = null;
  const Y0 = () => (isRace() ? Y_RACE : Y_BOWL);
  const K = () => Math.sqrt(1 + MODES[state.mode].k);       // di quanto la rotazione allunga i tempi
  const x0 = () => rig.tracks.position.x;
  const maxOf = (a) => { let m = 0; for (const v of a) if (v > m) m = v; return m; };
  const profile = (track) => { const p = []; for (let i = 0; i <= 80; i++) { const j = Math.round((i / 80) * track.nc); p.push([track.x[j], track.d[j]]); } return p; };
  const raceTrack = (key) => new Track(raceCurve(key, state.L, state.H, state.pts), { post: POST });

  function setFrame() {
    depth = Math.max(...lanes.map((l) => maxOf(l.track.d)));
    if (isRace()) rig.setFrame({ x0: 0, x1: state.L, Y0: Y_RACE, depth, n: lanes.length, gate: { x: state.L, d: state.H }, B: { x: state.L, d: state.H } });
    else rig.setFrame({ x0: 0, x1: 2 * Math.PI * state.R, Y0: Y_BOWL, depth: 2 * state.R, n: lanes.length, gate: { x: Math.PI * state.R, d: 2 * state.R } });
  }
  function placeLane(i) {
    const l = lanes[i];
    l.z = laneZ(i, lanes.length);
    l.ball = new Ball(l.track, MODES[state.mode], isRace() ? { gate: l.track.len, stop: l.track.total } : { s0: l.s0, gate: l.mid });
    rig.setLane(i, { track: l.track, color: l.color, z: l.z, Y0: Y0(), race: isRace(), s0: l.ball.s0 });
    l.pts = profile(l.track); l.calc = isRace() ? l.track.time() : l.track.time(l.s0, l.mid);
    l.rec = { t: [], x: [], v: [], s: [] }; l.strobe = [[l.ball.x, l.ball.d]];
  }
  /** Costruisce l'apparato con le impostazioni attuali, pronto a partire. */
  function build() {
    rig.setExp(state.exp);
    if (isH()) {
      lanes = [];
      rig.setPendulums(state.ell);
    } else if (isRace()) {
      lanes = ORDER.filter((k) => state.curves.includes(k)).map((key) => ({ key, color: CURVES[key].color, name: CURVES[key].name, track: raceTrack(key) }));
    } else {
      const track = new Track(bowlCurve(state.bowl, state.R)), mid = track.sAtX(Math.PI * state.R);
      lanes = state.starts.map((p, i) => ({ key: state.bowl, color: BALLS[i], name: `da ${fmt.num(p * 4 * state.R, 0)} cm`, track, mid, pct: p, s0: mid - (p / 100) * 4 * state.R }));
    }
    if (!isH()) { setFrame(); lanes.forEach((_, i) => placeLane(i)); rig.setLaneCount(lanes.length); }
    reset();
  }
  /** Solo la curva libera è cambiata. */
  function rebuildFree() {
    const i = lanes.findIndex((l) => l.key === 'free');
    if (i < 0) return;
    lanes[i].track = raceTrack('free');
    setFrame(); placeLane(i);
    plotDirty = true;
  }
  function reset() {
    phase = 'ready'; tRun = acc = nStep = 0; noted = false; paused = false; plotDirty = true;
    if (isH()) {
      const damp = state.mode === 'real' ? GAMMA : 0;
      pends = { cyc: new Pendulum('cyc', state.ell, state.amp, damp), arc: new Pendulum('arc', state.ell, state.amp, damp) };
      pRec = { t: [], cyc: [], arc: [] };
      return;
    }
    lanes.forEach((l, i) => { l.ball.reset(); l.rec = { t: [], x: [], v: [], s: [] }; l.strobe = [[l.ball.x, l.ball.d]]; rig.setStrobe(i, []); });
    rig.setMagnetOn(true);
  }
  function go() {
    search = null;
    if (phase !== 'ready') reset();
    phase = 'run'; paused = false;
    if (isH()) { pends.cyc.on = pends.arc.on = true; return; }
    for (const l of lanes) l.ball.release();
    rig.setMagnetOn(false);
    sample();
  }
  function startSearch() {
    if (!isRace()) return;
    if (!state.curves.includes('free')) { state.curves.push('free'); build(); } else reset();
    state.plotKind = 'search';
    search = new Search(state.L, state.H, state.pts); searchHist = search.hist; searchAt = 0;
    ui.sync(); plotDirty = true;
  }
  const busy = () => phase === 'run' || !!search || !!seq;
  function togglePause() { if (paused) paused = false; else if (busy()) paused = true; }

  // ───────────────────────── il tempo che passa ─────────────────────────
  function sample() {
    for (const l of lanes) {
      const b = l.ball, r = l.rec;
      if (r.t.length > 2600 || b.state === 'end') continue;
      r.t.push(tRun); r.x.push(b.x); r.v.push(b.speed); r.s.push(isBowl() ? b.s - l.mid : b.s);
    }
  }
  function advance(dt) {
    if (phase !== 'run') return;
    acc += dt * state.slow;
    let n = Math.floor(acc / DT);
    acc -= n * DT;
    for (; n > 0; n--) {
      nStep++; tRun = nStep * DT;
      if (isH()) {
        pends.cyc.step(DT); pends.arc.step(DT);
        if (nStep % 200 === 0) {
          pRec.t.push(tRun); pRec.cyc.push(pends.cyc.pos()[0]); pRec.arc.push(pends.arc.pos()[0]);
          if (pRec.t.length > 1200) for (const k of ['t', 'cyc', 'arc']) pRec[k].splice(0, 200);
        }
        continue;
      }
      for (const l of lanes) l.ball.step(DT);
      if (nStep % 20 === 0) sample();
      if (nStep % 500 === 0 && isRace()) lanes.forEach((l, i) => { if (l.ball.state !== 'end') { l.strobe.push([l.ball.x, l.ball.d]); if (state.strobe) rig.setStrobe(i, l.strobe); } });
    }
    plotDirty = true;
    if (isRace() && (tRun > 6 || lanes.every((l) => l.ball.state === 'end'))) phase = 'done';
    if (!noted && measured()) {
      noted = true;
      if (isBowl()) for (const l of lanes) add({ exp: 'bowl', curve: state.bowl, R: state.R, mode: state.mode, x: l.pct, t: l.ball.tGate });
      if (isH()) for (const k of ['cyc', 'arc']) add({ exp: 'huygens', curve: k, ell: state.ell, mode: state.mode, x: state.amp, t: pends[k].T1 });
    }
  }
  /** La misura della prova è completa. */
  const measured = () => (isH() ? pends.cyc.T1 !== null && pends.arc.T1 !== null : isBowl() ? lanes.every((l) => l.ball.tGate !== null) : phase === 'done');
  function add(r) {
    const same = (a) => ['exp', 'curve', 'R', 'ell', 'mode', 'x'].every((k) => a[k] === r[k]);
    records = records.filter((a) => !same(a)).concat([r]).slice(-120);
  }

  // ───────────────────────── esperimenti classici ─────────────────────────
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!seq.started) {
      seq.started = true; seq.t = 0;
      if (st.set) { Object.assign(state, st.set); if (Object.keys(st.set).some((k) => REBUILD.has(k))) build(); ui.refresh(); ui.sync(); plotDirty = true; }
      if (st.go) go();
      if (st.search) startSearch();
    }
    seq.t += dt;
    const done = st.wait ? seq.t >= st.wait : st.finish ? measured() || seq.t > 90 : st.search ? !search : true;
    if (done) { seq.i++; seq.started = false; if (seq.i >= seq.list.length) seq = null; }
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const ui = createUI(state, {
    presets: PRESETS, views: VIEWS, curves: CURVES, ballColors: BALLS,
    text: {
      H: () => `${fmt.num(state.H * 100, 0)} cm`,
      start: (i) => `${fmt.num(state.starts[i] * 4 * state.R, 0)} cm <small>· ${state.starts[i]} % di 4R</small>`,
      ell: () => `${fmt.num(state.ell * 100, 0)} cm <small>· R = ${fmt.num(state.ell * 25, 1)} cm</small>`,
    },
  }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        search = null; searchHist = null; records = [];
        Object.assign(state, fresh({ ...BASE, ...p[3] }));
        build(); ui.refresh(); ui.sync();
        seq = { list: p[4], i: 0, started: false };
        pendingView = p[5];
        break;
      }
      case 'curve': {
        const has = state.curves.includes(arg);
        if (has && state.curves.length === 1) return;
        seq = null; search = null;
        state.curves = has ? state.curves.filter((c) => c !== arg) : state.curves.concat([arg]);
        build(); ui.sync();
        break;
      }
      case 'exp': seq = null; search = null; state.slow = isH() ? 1 : 0.25; build(); ui.refresh(); ui.sync(); setView('overview'); break;
      case 'view': setView(arg); break;
      case 'go': seq = null; go(); break;
      case 'reset': seq = null; search = null; reset(); break;
      case 'pause': togglePause(); break;
      case 'clear': records = []; plotDirty = true; break;
      case 'search': seq = null; paused = false; if (search) search = null; else startSearch(); break;
      case 'ptsreset': seq = null; search = null; searchHist = null; state.pts = PTS0.slice(); reset(); rebuildFree(); break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      case 'strobe': lanes.forEach((l, i) => rig.setStrobe(i, state.strobe && isRace() && phase !== 'ready' ? l.strobe : [])); break;
      default:
        if (!REBUILD.has(k)) break;
        seq = null; search = null;
        if (k === 'L' || k === 'H') searchHist = null;
        build();
        if (k === 'R') for (let i = 0; i < 4; i++) ui.refresh(`s${i}`);
    }
  });

  // ───────────────────────── etichette ─────────────────────────
  const tmp = new THREE.Vector3();
  const at = (o, x, d, z) => o.set(x0() + x, Y0() - d, z);
  tags.add('Elettromagneti', '', (o) => { rig.lanes[isRace() ? lanes.length - 1 : 0].magnet.getWorldPosition(o); o.y += 0.035; }, () => !isH());
  tags.add('Fotocellule', '', (o) => at(o, rig.gate.position.x, (isRace() ? state.H : 2 * state.R) - 0.07, -(lanes.length * LW) / 2), () => !isH());
  tags.add('Paracolpi', 'floor alt', (o) => { const l = lanes[0], q = l.track.at(l.track.total); at(o, q.x + 0.025, q.d + 0.012, l.z); }, isRace);
  tags.add('Cronometro', 'floor', (o) => o.copy(rig.timer.position).setY(0.21));
  tags.add('Ganasce a cicloide', '', (o) => o.set(-cheek(state.ell / 4, 1.1)[0], state.ell + CLEAR + 0.05, PZ.cyc), isH);
  tags.add('Pendolo semplice', 'floor', (o) => o.set(0, state.ell + CLEAR + 0.012, PZ.arc), isH);
  tags.add('Pendolo cicloidale', '', (o) => o.copy(rig.bobs.cyc.position).add(tmp.set(0, BOB_R, 0)), isH);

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
    if (isH()) {
      const l = state.ell, Y = l + CLEAR, w = Math.max((Math.PI * l) / 4 + 0.14, l);
      if (id === 'cheeks') return fitPose(V(0.18, -0.06, 1).normalize(), box(-l * 0.62, Y - l * 0.55, PZ.cyc, l * 0.62, Y + 0.05, PZ.cyc));
      if (id === 'front') return fitPose(V(0.0001, 0.08, 1).normalize(), box(-w, 0, 0, w, Y + 0.05, 0).concat(V(w * 0.8, 0, 0.5)));
      return fitPose(V(0.5, 0.26, 1).normalize(), box(-w, 0, -0.2, w, Y + 0.05, 0.45));
    }
    const zw = (lanes.length * LW) / 2, a = x0(), y = Y0(), L = isRace() ? state.L : 2 * Math.PI * state.R, d = depth;
    if (id === 'start') return fitPose(V(0.5, 0.3, 1).normalize(), box(a - 0.09, y - 0.2, -zw, a + 0.2, y + 0.08, zw));
    if (id === 'end') return fitPose(V(-0.35, 0.35, 1).normalize(), box(a + L - 0.2, y - state.H - 0.12, -zw, a + L + 0.14, y - state.H + 0.14, zw));
    if (id === 'bottom') return fitPose(V(0.35, 0.5, 1).normalize(), box(a + L / 2 - 0.22, y - d - 0.06, -zw, a + L / 2 + 0.22, y - d + 0.1, zw));
    if (id === 'front') return fitPose(V(0.0001, 0.06, 1).normalize(), box(a - 0.1, Math.max(0, y - d - 0.12), 0, a + L + 0.14, y + 0.12, 0).concat(V(a + L, 0, zw + 0.36)));
    return fitPose(V(0.42, 0.3, 1).normalize(), box(a - 0.14, 0, -zw - 0.08, a + L + 0.16, y + 0.11, zw + 0.06));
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

  // ───────────────────────── mouse e tastiera ─────────────────────────
  const raycaster = new THREE.Raycaster(), ptr = new THREE.Vector2(), plane = new THREE.Plane(V(0, 0, 1), 0), hit = new THREE.Vector3(), pv = new THREE.Vector3();
  const near = (e, p, r) => { pv.copy(p).project(camera); return pv.z < 1 && Math.hypot((pv.x * 0.5 + 0.5) * innerWidth - e.clientX, (-pv.y * 0.5 + 0.5) * innerHeight - e.clientY) < r; };
  const onPlane = (e, z) => { ptr.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); raycaster.setFromCamera(ptr, camera); plane.constant = -z; return raycaster.ray.intersectPlane(plane, hit); };
  const freeOn = () => isRace() && state.curves.includes('free') && phase !== 'run';
  function pick(e) {
    const r = e.pointerType === 'touch' ? 34 : 20;
    if (freeOn()) for (let i = 0; i < NP; i++) if (near(e, rig.handles[i].getWorldPosition(hit), r)) return { kind: 'pt', i, z: rig.handles[i].position.z };
    if (isH()) for (const k of ['arc', 'cyc']) if (near(e, rig.bobs[k].position, r + 8)) return { kind: 'bob', k, z: PZ[k] };
    return null;
  }
  canvas.addEventListener('pointerdown', (e) => {
    stage.cancelTween();
    if (e.button !== 0) return;
    drag = pick(e);
    if (!drag) return;
    seq = null; search = null;
    if (drag.kind === 'pt') searchHist = null;
    if (phase !== 'ready') reset();
    canvas.setPointerCapture(e.pointerId);
    e.stopImmediatePropagation();
  }, { capture: true });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) {
      if (e.buttons === 0) { const p = pick(e); canvas.classList.toggle('grab', p?.kind === 'pt'); canvas.classList.toggle('swing', p?.kind === 'bob'); }
      return;
    }
    e.stopImmediatePropagation();
    if (!onPlane(e, drag.z)) return;
    if (drag.kind === 'pt') {
      state.pts[drag.i] = Math.min((Y_RACE - 0.19) / state.H, Math.max(0.03, (Y_RACE - hit.y) / state.H));
      rebuildFree();
      return;
    }
    // la sfera segue il mouse lungo la sua traiettoria
    const x = Math.abs(hit.x), R = state.ell / 4;
    let a = Math.atan2(x, Math.max(1e-3, state.ell + CLEAR - hit.y));
    if (drag.k === 'cyc') { let lo = 0, hi = 1.45; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (R * (2 * m + Math.sin(2 * m)) < x) lo = m; else hi = m; } a = lo; }
    state.amp = Math.min(80, Math.max(5, Math.round(a / DEG)));
    ui.refresh('amp'); reset();
  }, { capture: true });
  const endDrag = (e) => { if (!drag) return; drag = null; if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); e.stopImmediatePropagation(); };
  canvas.addEventListener('pointerup', endDrag, { capture: true });
  canvas.addEventListener('pointercancel', endDrag, { capture: true });
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase(), vs = VIEWS();
    if (k === ' ') { e.preventDefault(); if (e.target instanceof HTMLButtonElement) e.target.blur(); seq = null; go(); } else if (k === 'p') togglePause();
    else if (k === 'r') { seq = null; search = null; reset(); } else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k >= '1' && k <= String(vs.length)) setView(vs[Number(k) - 1][0]);
  });

  // ───────────────────────── grafici ─────────────────────────
  function drawPlot() {
    plotDirty = false;
    const kind = state.plotKind, ring = (x, y, color) => ({ x, y, color, r: 7, ring: '#ffffff' });
    const live = (key) => { const on = lanes.filter((l) => l.rec.t.length > 1).reverse(); return [on.map((l) => ({ x: l.rec.t, y: l.rec[key], color: l.color, width: 3 })), on.map((l) => ring(l.rec.t.at(-1), l.rec[key].at(-1), l.color))]; };
    const names = () => lanes.slice().reverse().map((l) => [l.name.toLowerCase(), l.color]);
    if (kind === 'x' || kind === 'v') {
      const [series, points] = live(kind), X1 = Math.max(...lanes.map((l) => (isFinite(l.calc) ? l.calc : 1))) * K() * 1.12;
      ui.drawPlot({ series, points, X0: 0, X1, Y0: 0, Y1: kind === 'x' ? (state.L + POST) * 1.2 : Math.sqrt(2 * G * depth) * 1.22, xLabel: 'tempo (s)', yLabel: kind === 'x' ? 'x (m)' : 'v (m/s)', legend: names() });
    } else if (kind === 'snell') {
      // sen α / v con v = √(2 g d), diviso per il valore della cicloide, 1/√(4 g R)
      const { R } = cycloidFit(state.L, state.H), series = lanes.map((l) => {
        const T = l.track, xs = [], ys = [];
        for (let i = 4; i <= T.nc; i += 8) { xs.push(T.x[i]); ys.push(T.d[i] > 1e-6 ? Math.cos(T.f[i]) * Math.sqrt((2 * R) / T.d[i]) : NaN); }
        return { x: xs, y: ys, color: l.color, width: l.key === 'cyc' ? 4 : 2.4 };
      });
      ui.drawPlot({ series, X0: 0, X1: state.L, Y0: 0, Y1: 2.6, xLabel: 'x (m)', yLabel: 'sen α / v', legend: names() });
    } else if (kind === 'search') {
      const c = cycloidFit(state.L, state.H), Tc = c.th * Math.sqrt(c.R / G) * 1000, ys = (searchHist || []).map((t) => t * 1000), X1 = Math.max(60, ys.length * 1.05), top = ys.length ? ys[0] : Tc * 1.2;
      ui.drawPlot({
        series: [{ x: [0, X1], y: [Tc, Tc], color: CURVES.cyc.color, width: 2, dash: [7, 6] }, { x: ys.map((_, i) => i), y: ys, color: CURVES.free.color, width: 3 }],
        points: ys.length ? [ring(ys.length - 1, ys.at(-1), CURVES.free.color)] : [], X0: 0, X1, Y0: Tc - (top - Tc) * 0.12, Y1: top + (top - Tc) * 0.25 + 1, xLabel: 'tentativi', yLabel: 'tempo (ms)',
        legend: [['la tua', CURVES.free.color], ['cicloide', CURVES.cyc.color]],
      });
    } else if (kind === 'st') {
      const [series, points] = live('s'), X1 = Math.PI * Math.sqrt(state.R / G) * K() * 5, m = (Math.max(...state.starts) / 100) * 4 * state.R * 1.1;
      ui.drawPlot({ series, points, X0: 0, X1, Y0: -m, Y1: m * 1.25, xLabel: 'tempo (s)', yLabel: 'distanza dal fondo (m)' });
    } else if (kind === 'tb') {
      const xs = Array.from({ length: 26 }, (_, i) => 5 + i * 3), theory = Object.keys(BOWLS).map((c) => {
        const T = new Track(bowlCurve(c, state.R), { n: 800 }), mid = T.sAtX(Math.PI * state.R);
        return { x: xs.map((p) => p * 4 * state.R), y: xs.map((p) => T.time(mid - (p / 100) * 4 * state.R, mid) * K() * 1000), color: BOWL_COL[c], width: 2, dash: [7, 6] };
      });
      const pts = records.filter((r) => r.exp === 'bowl' && r.R === state.R && r.mode === state.mode).map((r) => ({ x: r.x * 4 * state.R, y: r.t * 1000, color: BOWL_COL[r.curve], r: 7 }));
      const all = theory.flatMap((t) => t.y).concat(pts.map((p) => p.y)), lo = Math.min(...all), hi = Math.max(...all);
      ui.drawPlot({ series: theory, points: pts, X0: 0, X1: 4 * state.R * 85, Y0: lo - (hi - lo) * 0.15, Y1: hi + (hi - lo) * 0.3, xLabel: 'distanza dal fondo (cm)', yLabel: 'tempo (ms)', legend: Object.keys(BOWLS).map((c) => [BOWLS[c].toLowerCase(), BOWL_COL[c]]) });
    } else if (kind === 'TA') {
      const xs = Array.from({ length: 43 }, (_, i) => i * 2), T0 = smallT(state.ell);
      const pts = records.filter((r) => r.exp === 'huygens' && r.ell === state.ell && r.mode === state.mode).map((r) => ({ x: r.x, y: r.t, color: BOWL_COL[r.curve], r: 7 }));
      ui.drawPlot({
        series: [{ x: xs, y: xs.map((a) => simpleT(state.ell, a * DEG)), color: BOWL_COL.arc, width: 2, dash: [7, 6] }, { x: [0, 85], y: [T0, T0], color: BOWL_COL.cyc, width: 2, dash: [7, 6] }],
        points: pts, X0: 0, X1: 85, Y0: T0 * 0.97, Y1: T0 * 1.22, xLabel: 'ampiezza (°)', yLabel: 'periodo (s)', legend: [['cicloidale', BOWL_COL.cyc], ['semplice', BOWL_COL.arc]],
      });
    } else {
      const t1 = Math.max(12, tRun), m = state.ell * 1.15;
      ui.drawPlot({ series: [{ x: pRec.t, y: pRec.arc, color: BOWL_COL.arc, width: 2.6 }, { x: pRec.t, y: pRec.cyc, color: BOWL_COL.cyc, width: 2.6 }], X0: t1 - 12, X1: t1, Y0: -m, Y1: m * 1.35, xLabel: 'tempo (s)', yLabel: 'x (m)', legend: [['cicloidale', BOWL_COL.cyc], ['semplice', BOWL_COL.arc]] });
    }
  }

  // ───────────────────────── misure ─────────────────────────
  const sec = (t, d = 3) => `${fmt.num(t, d)} <small>s</small>`;
  const ms = (t) => fmt.num(t * 1000, Math.abs(t) < 0.00995 ? 1 : 0);
  /** La classifica: prima chi è arrivato. */
  const ranking = () => lanes.slice().sort((a, b) => (a.ball.tGate ?? 99) - (b.ball.tGate ?? 99));
  function rowsOf(rank) {
    const t0 = rank[0].ball.tGate;
    return rank.map((l, i) => {
      const t = l.ball.tGate;
      return { name: l.name.toLowerCase(), color: l.color, t: t !== null ? `${fmt.num(t, 4)} s` : phase === 'done' ? 'non arriva' : '—', gap: t !== null && i > 0 ? `+${fmt.num((t - t0) * 1000, 1)} ms` : '', first: t !== null && isRace() };
    });
  }
  function hud() {
    const running = phase === 'run' && !paused;
    ui.setButtons({ go: phase === 'ready' ? 'Via' : 'Rifai', lit: running, pause: paused ? 'Riprendi' : 'Pausa', canPause: paused || busy(), search: !!search });
    ui.setStatus(paused ? 'in pausa' : search ? 'cerco la curva' : phase === 'ready' ? 'pronti' : phase === 'done' ? 'arrivate' : 'in moto', running || (!!search && !paused));
    ui.setClock(search ? `${fmt.num(search.best * 1000, 1)} <small>ms</small>` : sec(tRun));
    if (isH()) {
      const { cyc, arc } = pends, T0 = smallT(state.ell), tx = (p) => (p.T ? `${fmt.num(p.T, 3)} s` : '—');
      ui.setSide('ampiezza alla partenza', `${fmt.num(state.amp, 0)}°`);
      ui.drawPendulums({ ell: state.ell, cheek: (a) => cheek(state.ell / 4, a), cyc: { a: cyc.ang, pos: cyc.pos() }, arc: { a: arc.ang, pos: arc.pos() }, posCyc: (a) => cyc.pos(a), T1: tx(cyc), T2: tx(arc), T0: `${fmt.num(T0, 3)} s` });
      ui.setMetrics([
        { k: 'Cicloidale', v: cyc.T ? sec(cyc.T) : '—', s: 'periodo misurato' },
        { k: 'Semplice', v: arc.T ? sec(arc.T) : '—', s: 'periodo misurato' },
        { k: 'Differenza', v: cyc.T && arc.T ? `${fmt.num((arc.T / cyc.T - 1) * 100, 1)} <small>%</small>` : '—', s: `in teoria ${fmt.num((simpleT(state.ell, state.amp * DEG) / T0 - 1) * 100, 1)} %` },
        { k: 'Piccole ampiezze', v: sec(T0), s: 'T = 2π√(ℓ/g)' },
        { k: 'Ganasce', p: 2, v: `R = ${fmt.num(state.ell * 25, 1)} <small>cm</small>`, s: 'con R = ℓ / 4' },
      ]);
      rig.setTimer([[BOWL_COL.cyc, cyc.T ? fmt.num(cyc.T, 3) : '-,---'], [BOWL_COL.arc, arc.T ? fmt.num(arc.T, 3) : '-,---']]);
      return;
    }
    const rank = ranking(), rows = rowsOf(rank), gen = genInfo(), balls = lanes.map((l) => ({ x: l.ball.x, d: l.ball.d, color: l.color })).reverse();
    rig.setTimer(lanes.map((l) => [l.color, fmt.num(l.ball.tGate ?? tRun, 3)]));
    if (isRace()) {
      const c = cycloidFit(state.L, state.H), Tc = c.th * Math.sqrt(c.R / G), won = rank[0].ball.tGate !== null, f = lanes.find((l) => l.key === 'free');
      const over = c.th > Math.PI ? 2 * c.R - state.H : 0, second = rank[1]?.ball.tGate ?? null;
      ui.setSide(search ? `tentativo ${search.n}` : `da A a B: ${fmt.num(state.L * 100, 0)} × ${fmt.num(state.H * 100, 0)} cm`, search ? `cicloide ${fmt.num(Tc * 1000, 1)} ms` : state.mode === 'real' ? 'pallina reale' : 'senza attriti');
      ui.drawTracks({ w: gen ? Math.max(state.L, gen.R * (c.th + 1)) : state.L + POST, depth: Math.max(depth, gen ? 2 * gen.R : 0), curves: lanes.slice().reverse().map((l) => ({ pts: l.pts, color: l.color })), balls, gen, rows, title: 'tempo da A a B', marks: [['A', 0, 0], ['B', state.L, state.H]] });
      ui.setMetrics([
        { k: 'La più veloce', v: won ? rank[0].name : '—', s: second !== null ? `${ms(second - rank[0].ball.tGate)} ms prima della seconda` : won ? 'per ora è l\'unica arrivata' : phase === 'ready' ? 'premi Via' : 'gara in corso' },
        { k: 'Cicloide', v: sec(Tc * K()), s: state.mode === 'real' ? 'calcolato, se rotola' : 'calcolato: θ√(R/g)' },
        f ? { k: 'La tua curva', v: isFinite(f.calc) ? sec(f.calc * K()) : '—', s: !isFinite(f.calc) ? 'risale sopra la partenza' : f.ball.flew ? 'si stacca dai binari' : f.calc - Tc < 5e-5 ? 'come la cicloide' : `cicloide + ${ms((f.calc - Tc) * K())} ms` }
          : { k: 'Retta', v: sec(Math.sqrt((2 * (state.L ** 2 + state.H ** 2)) / (G * state.H)) * K()), s: `la più corta: ${fmt.num(Math.hypot(state.L, state.H) * 100, 0)} cm` },
        { k: 'Cerchio generatore', v: `${fmt.num(c.R * 100, 1)} <small>cm</small>`, s: `gira di ${fmt.num(c.th / DEG, 0)}°` },
        { k: 'Cicloide: fondo', p: 2, v: `${fmt.num((over > 0 ? 2 * c.R : state.H) * 100, 1)} <small>cm</small>`, s: over > 0.0005 ? `${fmt.num(over * 100, 1)} cm sotto B` : 'è l\'arrivo' },
      ]);
      return;
    }
    const Tt = Math.PI * Math.sqrt(state.R / G) * K(), ts = lanes.map((l) => l.ball.tGate), all = ts.every((t) => t !== null), p = lanes[0].ball.passes;
    ui.setSide(`conca: ${BOWLS[state.bowl].toLowerCase()}`, state.mode === 'real' ? 'palline reali' : 'senza attriti');
    ui.drawTracks({ w: 2 * Math.PI * state.R, depth: 2 * state.R, curves: [{ pts: lanes[0].pts, color: '#7d8794' }], balls, gen, rows, title: 'tempo fino al fondo' });
    ui.setMetrics([
      { k: 'Scarto', v: all ? `${fmt.num((Math.max(...ts) - Math.min(...ts)) * 1000, 1)} <small>ms</small>` : '—', s: 'fra primo e ultimo arrivo' },
      { k: 'Tempo teorico', v: sec(Tt, 4), s: state.mode === 'real' ? 'cicloide, se rotola' : 'cicloide: π√(R/g)' },
      { k: 'Periodo', v: p.length >= 3 ? sec(p.at(-1).t - p.at(-3).t) : '—', s: 'misurato, pallina 1' },
      { k: 'Periodo teorico', v: sec(4 * Tt), s: state.mode === 'real' ? 'cicloide, se rotola' : 'cicloide: 4π√(R/g)' },
      { k: 'Conca', p: 2, v: BOWLS[state.bowl], s: `4R = ${fmt.num(state.R * 400, 0)} cm` },
    ]);
  }
  /** Il cerchio generatore che corrisponde alla posizione della pallina sulla cicloide. */
  function genInfo() {
    if (!state.gen || isH()) return null;
    const l = isRace() ? lanes.find((a) => a.key === 'cyc') : state.bowl === 'cyc' ? lanes[0] : null;
    return l ? { R: isRace() ? cycloidFit(state.L, state.H).R : state.R, th: Math.PI - 2 * l.track.at(l.ball.s).f, z: l.z } : null;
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
      advance(dt);
      if (search) {
        // un tentativo ogni 25 millesimi, così si vede la curva cambiare
        let better = false;
        for (searchAt += dt; searchAt > 0.025; searchAt -= 0.025) better = search.step() || better;
        if (better) { state.pts = search.pts.slice(); rebuildFree(); }
        plotDirty = true;
        if (search.done) search = null;
      }
    }
    if (pendingView) { setView(pendingView); pendingView = null; }
    if (isH()) {
      rig.drawPendulums(pends); rig.showPaths(state.paths);
    } else {
      lanes.forEach((l, i) => { rig.setBall(i, l.ball); rig.setBeam(i, Math.abs(l.ball.s - l.ball.gate) < BALL.r); });
      const gi = genInfo();
      rig.setGenerator(!!gi, gi ? { ...gi, Y0: Y0(), x1: gi.R * (isRace() ? cycloidFit(state.L, state.H).th + 1 : 2 * Math.PI) } : undefined);
      const f = freeOn() ? lanes.find((l) => l.key === 'free') : null;
      rig.setHandles(f ? state.pts.map((p, i) => [state.L * knotX(i), p * state.H]) : null, f ? f.z : 0, Y_RACE, drag?.kind === 'pt' ? drag.i : -1);
    }
    stage.outlined = !state.outline ? [] : isH() ? [rig.bobs.cyc, rig.bobs.arc] : lanes.map((_, i) => rig.lanes[i].ball);
    stage.update(dt);
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.1) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); if (plotDirty) drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  build();
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = { state, ui, stage, rig, THREE, plotView, setView, build, go, lanes: () => lanes, pends: () => pends, phase: () => phase, seq: () => seq, search: () => search, records: () => records };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
