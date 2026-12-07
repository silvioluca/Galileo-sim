// main.js — L'elettrizzazione
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { World, RODS, CLOTHS, NSEG, RUBBED, EPS0, tribo, field } from './physics.js';
import { Rig, LEAF, KOLBE, BALL, BOARD, EARTH, CLOTH, layout } from './rig.js';
import { createUI, fmt } from './ui.js';

const DEG = Math.PI / 180;
const BASE = { exp: 'rub', rod: 'glass', cloth: 'silk', strokes: 6, target: 'leaf', dist: 12, held: true, ground: false, plotKind: 'rub' };
const state = { ...BASE, charges: true, outline: false, labels: true, quality: 'low' };
const EXP = { rub: { target: 'leaf', dist: 12, plotKind: 'rub' }, contact: { target: 'leaf', dist: 8, plotKind: 'th' }, induct: { target: 'leaf', dist: 8, plotKind: 'th' }, polar: { target: 'ball', dist: 4, plotKind: 'ball' } };
const POS = '#d8342a', NEG = '#2c67dc', GOLD = '#c9962a', GREY = '#5d6570', INK = '#2a2f36';

const RUB = { wait: 0.4 }, AWAY = { set: { held: false } };
// esperimenti classici: [id, testo, descrizione, impostazioni, passi, inquadratura]
const PRESETS = [
  ['glass', 'Vetro e seta', 'Strofinato con la seta, il vetro diventa positivo e la seta negativa. Avvicinata alla sfera senza toccarla, la bacchetta fa aprire le foglie; allontanata, le foglie si richiudono: non è passata carica', { exp: 'rub', rod: 'glass', cloth: 'silk', target: 'leaf', dist: 12 }, [RUB, { rub: true }, { wait: 0.6 }, { set: { dist: 3 } }, { wait: 3 }, AWAY, { wait: 2.5 }], 'leaf'],
  ['signs', 'Due cariche diverse', 'Tre tocchi con il vetro caricano l\'elettroscopio di carica positiva. La plastica strofinata con la lana, negativa, avvicinata piano fa richiudere le foglie; il vetro, di nuovo vicino, le apre di più. Così si riconosce il segno di una carica', { exp: 'contact', rod: 'glass', cloth: 'silk', target: 'leaf', dist: 10 }, [RUB, { rub: true }, { touch: true }, { touch: true }, { touch: true }, AWAY, { wait: 1.5 }, { set: { rod: 'pvc', cloth: 'wool', dist: 20, held: false } }, { rub: true }, { wait: 1 }, { set: { dist: 16 } }, { wait: 2 }, { set: { dist: 13 } }, { wait: 3 }, AWAY, { wait: 2 }, { set: { rod: 'glass', cloth: 'silk', dist: 20, held: false } }, { wait: 0.5 }, { set: { dist: 6 } }, { wait: 3 }, AWAY, { wait: 1.5 }], 'leaf'],
  ['contact', 'Per contatto', 'La plastica carica tocca tre volte la sfera: ogni volta passa un po\' della carica negativa, e le foglie restano aperte anche quando la bacchetta si allontana', { exp: 'contact', rod: 'pvc', cloth: 'wool', target: 'leaf', dist: 10 }, [RUB, { rub: true }, { touch: true }, { wait: 0.8 }, { touch: true }, { wait: 0.8 }, { touch: true }, AWAY, { wait: 2.5 }], 'leaf'],
  ['kolbe', 'Il Kolbe per contatto', 'Lo stesso con l\'elettroscopio di Kolbe: l\'ago di alluminio, imperniato sulla lamina, è respinto e gira lungo la scala graduata. È meno sensibile delle foglie, ma si legge un angolo', { exp: 'contact', rod: 'glass', cloth: 'silk', target: 'kolbe', dist: 10 }, [RUB, { rub: true }, { touch: true }, { wait: 0.8 }, { touch: true }, { wait: 0.8 }, { touch: true }, AWAY, { wait: 2.5 }], 'kolbe'],
  ['induct', 'Per induzione', 'Plastica vicina, senza toccare: le foglie si aprono. Collegato a terra, gli elettroni respinti se ne vanno e le foglie si chiudono. Si stacca la terra e solo dopo si allontana la bacchetta: le foglie si riaprono, con carica positiva. Riavvicinata, la plastica le fa richiudere', { exp: 'induct', rod: 'pvc', cloth: 'wool', target: 'leaf', dist: 12 }, [RUB, { rub: true }, { set: { dist: 3 } }, { wait: 2.5 }, { earth: true }, { wait: 2.5 }, { earth: false }, { wait: 1.2 }, AWAY, { wait: 3 }, { set: { dist: 5 } }, { wait: 3 }, AWAY, { wait: 1.5 }], 'leaf'],
  ['induct2', 'Kolbe per induzione', 'Il vetro positivo vicino alla sfera del Kolbe, la terra, poi via la terra e via la bacchetta: l\'ago resta deviato e l\'elettroscopio ha una carica negativa', { exp: 'induct', rod: 'glass', cloth: 'silk', target: 'kolbe', dist: 12 }, [RUB, { rub: true }, { set: { dist: 2.5 } }, { wait: 2.5 }, { earth: true }, { wait: 2.5 }, { earth: false }, { wait: 1.2 }, AWAY, { wait: 3 }], 'kolbe'],
  ['ball', 'Il pendolino elettrico', 'La bacchetta di vetro carica attira la pallina scarica: le sue cariche libere si separano. La pallina tocca, prende carica positiva e viene respinta', { exp: 'polar', rod: 'glass', cloth: 'silk', target: 'ball', dist: 10 }, [RUB, { rub: true }, { set: { dist: 1.2 } }, { wait: 6 }, { set: { dist: 10 } }, { wait: 1.5 }], 'ball'],
  ['paper', 'I pezzetti di carta', 'La plastica strofinata passa sopra la carta: i pezzetti si drizzano, saltano sulla bacchetta, restano attaccati qualche istante e poi ricadono. Senza strofinio non succede niente', { exp: 'polar', rod: 'pvc', cloth: 'wool', target: 'paper', dist: 5 }, [RUB, { set: { dist: 1 } }, { wait: 2 }, { set: { dist: 5 } }, { rub: true }, { set: { dist: 2.5 } }, { wait: 1.5 }, { set: { dist: 1.2 } }, { wait: 5 }, { set: { dist: 6 } }, { wait: 2 }], 'paper'],
];
const VIEWS = [['overview', 'Panoramica'], ['leaf', 'Foglie'], ['kolbe', 'Kolbe'], ['ball', 'Pendolino'], ['paper', 'Carta']];
const KINDS = {
  rub: [['rub', 'carica e passate', 'La carica della bacchetta dopo ogni passata, con la curva prevista'], ['th', 'angoli', 'L\'apertura delle foglie e dell\'ago nel tempo']],
  contact: [['th', 'angoli', 'L\'apertura delle foglie e dell\'ago nel tempo'], ['q', 'cariche', 'Le cariche sulla sfera e in basso dell\'elettroscopio scelto']],
  induct: [['th', 'angoli', 'L\'apertura delle foglie e dell\'ago nel tempo'], ['q', 'cariche', 'Le cariche sulla sfera e in basso dell\'elettroscopio scelto']],
  polar: [['ball', 'pendolino', 'Lo spostamento della pallina e la sua distanza dalla bacchetta'], ['th', 'angoli', 'L\'apertura delle foglie e dell\'ago nel tempo']],
};
const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
const AIM = {
  leaf: { c: [LEAF.x, LEAF.knob, 0], R: LEAF.R, u: nrm([0.6, 0.62, 0.5]), dir: nrm([0.52, 0.66, 0.54]) },
  kolbe: { c: [KOLBE.x, KOLBE.knob, 0], R: KOLBE.R2, u: nrm([0.6, 0.62, 0.5]), dir: nrm([0.52, 0.66, 0.54]) },
  ball: { c: [BALL.x, BALL.pivot - BALL.thread, 0], R: BALL.a, u: nrm([1, 0, 0.1]), dir: nrm([0.72, 0.4, 0.56]) },
};
const PAPER_DIR = nrm([1, 0.02, 0.1]);
const STATION = { tip: [-0.52, 0.15, 0.13], dir: nrm([1, 0.22, 0.28]) };
const ease = (t, a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const NAME = { glass: 'vetro', pvc: 'plastica', silk: 'seta', wool: 'lana' };

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-1.3, 3.3, 2.5], keyTarget: [0, 0.1, 0], shadowBox: [-1.1, 1.1, 1.1, -1.1], shadowFar: 8, fog: [8, 55] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  const rig = new Rig();
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));
  const L = layout();
  let world = new World(L);

  // ───────────────────────── la bacchetta in mano ─────────────────────────
  const pose = { glass: Rig.restPose('glass'), pvc: Rig.restPose('pvc') };
  let mode = 'aim', freeTip = null, act = null, seq = null, paused = false, view = 'overview', pendingView = null, drag = null;
  let simT = 0, nextS = 0, plotDirty = true, rec = [], rubPts = [], flash = 0;
  const other = () => (state.rod === 'glass' ? 'pvc' : 'glass');
  const touching = () => act && act.kind === 'touch' && act.down;

  function aimPose(k, d) {
    const r = RODS[state.rod].r;
    if (k === 'paper') return { tip: [BOARD.x0 + 0.018, BOARD.y + r + d + 0.0004, 0.004], dir: PAPER_DIR };
    const A = AIM[k], s = A.R + r + d;
    return { tip: [A.c[0] + A.u[0] * s, A.c[1] + A.u[1] * s, A.c[2] + A.u[2] * s], dir: A.dir };
  }
  /** La direzione della bacchetta trascinata: quella dello strumento più vicino. */
  const freeDir = (p) => (p[0] > BOARD.x0 - 0.05 && p[1] < 0.12 ? PAPER_DIR : p[0] < (BALL.x + LEAF.x) / 2 ? AIM.ball.dir : AIM.leaf.dir);
  function rubPose() { return { tip: STATION.tip, dir: STATION.dir }; }
  function want(k) {
    if (k !== state.rod || (!state.held && !(act && act.kind === 'rub'))) return Rig.restPose(k);
    if (act && act.kind === 'rub' && !act.back) return rubPose();
    if (mode === 'free' && freeTip) return { tip: freeTip, dir: freeDir(freeTip) };
    return aimPose(state.target, touching() ? 0 : state.dist / 100);
  }
  function movePoses(dt) {
    for (const k of ['glass', 'pvc']) {
      const w = want(k), p = pose[k], f = 1 - Math.exp(-dt * (drag && k === state.rod ? 22 : 5.5));
      for (let i = 0; i < 3; i++) { p.tip[i] += (w.tip[i] - p.tip[i]) * f; p.dir[i] += (w.dir[i] - p.dir[i]) * f; }
      const d = nrm(p.dir); p.dir[0] = d[0]; p.dir[1] = d[1]; p.dir[2] = d[2];
    }
  }
  /** La bacchetta trascinata non entra negli strumenti né nel pavimento: si controllano punti lungo tutta la bacchetta. */
  const OBST = [
    { x: LEAF.x, z: 0, y0: 0, y1: LEAF.jarTop + 0.02, r: LEAF.jarR },          // il vaso con il tappo
    { x: LEAF.x, z: 0, y0: 0, y1: LEAF.knob, r: 0.004 },                       // l'asta
    { x: KOLBE.x, z: 0, y0: 0, y1: KOLBE.knob, r: 0.012 },                     // colonna, tappo d'ambra, asta
    { x: BALL.x - 0.085, z: 0, y0: 0, y1: BALL.pivot + 0.02, r: 0.006 },       // la colonna del pendolino
  ];
  const KBOX = { x0: KOLBE.x - KOLBE.R, x1: KOLBE.x + KOLBE.R, y0: KOLBE.cy - KOLBE.R, y1: KOLBE.cy + KOLBE.R, z: KOLBE.D / 2 };
  function constrain(p) {
    const R = RODS[state.rod], r = R.r, dir = freeDir(p);
    p[0] = Math.min(0.6, Math.max(-0.6, p[0])); p[1] = Math.min(0.55, p[1]); p[2] = Math.min(0.32, Math.max(-0.2, p[2]));
    for (let it = 0; it < 6; it++) {
      let best = null, depth = 0;
      for (let i = 0; i <= 24; i++) {
        const s = (R.L * i) / 24, q = [p[0] + dir[0] * s, p[1] + dir[1] * s, p[2] + dir[2] * s];
        // il pavimento e il blocchetto della carta
        const onBoard = q[0] > BOARD.x0 && q[0] < BOARD.x1 && q[2] > BOARD.z0 && q[2] < BOARD.z1, fl = (onBoard ? BOARD.y : 0) + r + 0.0004;
        if (fl - q[1] > depth) { depth = fl - q[1]; best = [0, depth, 0]; }
        for (const o of OBST) {
          const dx = q[0] - o.x, dz = q[2] - o.z, h = Math.hypot(dx, dz), m = o.r + r + 0.0015;
          if (q[1] > o.y0 && q[1] < o.y1 + r && h < m && m - h > depth) { depth = m - h; best = h > 1e-6 ? [(dx / h) * depth, 0, (dz / h) * depth] : [0, 0, depth]; }
        }
        // le sfere in cima agli elettroscopi
        for (const A of [AIM.leaf, AIM.kolbe]) {
          const d = [q[0] - A.c[0], q[1] - A.c[1], q[2] - A.c[2]], l = Math.hypot(...d), m = A.R + r;
          if (l < m && m - l > depth) { depth = m - l; best = l > 1e-6 ? d.map((x) => (x / l) * depth) : [0, depth, 0]; }
        }
        // la custodia del Kolbe: se ne esce davanti o dietro
        if (q[0] > KBOX.x0 - r && q[0] < KBOX.x1 + r && q[1] > KBOX.y0 - r && q[1] < KBOX.y1 + r && Math.abs(q[2]) < KBOX.z + r + 0.002) {
          const m = KBOX.z + r + 0.002 - Math.abs(q[2]);
          if (m > depth) { depth = m; best = [0, 0, Math.sign(q[2] || 1) * m]; }
        }
      }
      if (!best) break;
      p[0] += best[0]; p[1] += best[1]; p[2] += best[2];
    }
    return p;
  }
  /** Distanza fra la bacchetta e lo strumento k (dalla superficie), in metri. */
  function gap(k, p = pose[state.rod]) {
    const R = RODS[state.rod];
    if (k === 'paper') return Math.max(0, p.tip[1] - R.r - BOARD.y);
    const c = k === 'ball' ? world.ball.p : AIM[k].c, rad = k === 'ball' ? BALL.a : AIM[k].R;
    return Math.max(0, Math.sqrt(segD2(c, p.tip, p.dir, R.L)) - R.r - rad);
  }
  function segD2(P, A, d, Lr) {
    const wx = P[0] - A[0], wy = P[1] - A[1], wz = P[2] - A[2], s = Math.min(Lr, Math.max(0, wx * d[0] + wy * d[1] + wz * d[2]));
    const x = wx - s * d[0], y = wy - s * d[1], z = wz - s * d[2];
    return x * x + y * y + z * z;
  }
  /** Dopo un trascinamento: lo strumento più vicino diventa quello scelto, con la sua distanza. */
  function adoptFree() {
    const p = pose[state.rod];
    let best = null, bd = Infinity;
    for (const k of ['leaf', 'kolbe', 'ball', 'paper']) {
      const near = k === 'paper' ? (p.tip[0] > BOARD.x0 - 0.05 ? gap(k) : Infinity) : gap(k);
      if (near < bd) { bd = near; best = k; }
    }
    if (best !== state.target) { state.target = best; state.ground = false; }
    state.dist = Math.min(25, Math.round(bd * 200) / 2);
    ui.refresh(); ui.sync();
  }

  // ───────────────────────── strofinio e contatto ─────────────────────────
  function startRub() {
    if (act) return;
    if (drag) endDrag();
    paused = false; mode = 'aim'; state.held = true;
    act = { kind: 'rub', t: 0, n: state.strokes, done: 0, rod: state.rod, cloth: state.cloth };
  }
  function startTouch() {
    if (act) return;
    if (drag) endDrag();
    paused = false;
    if (mode === 'free') { adoptFree(); mode = 'aim'; }
    state.held = true;
    act = { kind: 'touch', t: 0, down: true, hit: -1 };
  }
  function stopAct() {
    if (act && act.kind === 'rub') rig.setCloth(act.cloth, null);
    act = null;
  }
  const T0 = 1.25, STROKE = 0.62;
  /** Il punto della bacchetta (a distanza s dalla punta). */
  const along = (p, s) => [p.tip[0] + p.dir[0] * s, p.tip[1] + p.dir[1] * s, p.tip[2] + p.dir[2] * s];
  function stepAct(dt) {
    if (!act) return;
    act.t += dt;
    const t = act.t;
    if (act.kind === 'touch') {
      if (act.down && act.hit < 0 && gap(state.target) < 0.0012) act.hit = t;
      if (act.down && ((act.hit >= 0 && t > act.hit + 0.35) || t > 2.2)) { act.down = false; act.up = t; if (state.dist < 1) { state.dist = 6; ui.refresh('dist'); } }
      if (!act.down && t > act.up + 1.1) act = null;
      return;
    }
    // lo strofinio: la bacchetta va davanti, il panno la avvolge e scorre avanti e indietro, poi torna a terra
    const p = pose[act.rod], k = act.cloth, end = T0 + act.n * STROKE;
    const rest = CLOTH[k], up = (a, b, f) => { const q = a.map((x, i) => x + (b[i] - x) * f); q[1] += Math.sin(Math.PI * f) * 0.08; return q; };
    if (t < 0.6) rig.setCloth(k, null);
    else if (t < T0) rig.setCloth(k, up(rest, along(p, 0.03), ease(t, 0.6, T0)), p.dir);
    else if (t < end) {
      const u = (t - T0) / STROKE, i = Math.floor(u), f = u - i;
      rig.setCloth(k, along(p, 0.03 + 0.1 * (0.5 - 0.5 * Math.cos(2 * Math.PI * f))), p.dir);
      if (f >= 0.5 && act.done <= i) { act.done = i + 1; world.rub(act.rod, k); rubPts.push({ n: world.strokes[act.rod], Q: world.rodQ(act.rod), rod: act.rod, cloth: k }); plotDirty = true; }
    } else if (t < end + 0.7) { act.back = true; rig.setCloth(k, up(along(p, 0.03), rest, ease(t, end, end + 0.7)), p.dir); }
    else { rig.setCloth(k, null); act = null; }
  }

  // ───────────────────────── esperimenti classici ─────────────────────────
  function apply(set) {
    const rodWas = state.rod, clothWas = state.cloth;
    Object.assign(state, set);
    if (state.rod !== rodWas || state.cloth !== clothWas) stopAct();
    if ('target' in set || 'dist' in set) { mode = 'aim'; if (!('held' in set)) state.held = true; }
    ui.refresh(); ui.sync();
    plotDirty = true;
  }
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!seq.started) {
      seq.started = true; seq.t = 0;
      if (st.set) apply(st.set);
      if (st.rub) startRub();
      if (st.touch) startTouch();
      if ('earth' in st) { state.ground = st.earth; ui.refresh('ground'); }
      if (st.view) setView(st.view);
    }
    seq.t += dt;
    const done = st.wait ? seq.t >= st.wait : st.rub ? !act || act.back : st.touch ? !act : true;
    if (done) {
      if (st.rub && seq.view) { setView(seq.view); seq.view = null; }
      seq.i++; seq.started = false; if (seq.i >= seq.list.length) seq = null;
    }
  }
  function resetAll() {
    stopAct(); seq = null; paused = false;
    world = new World(L);
    state.ground = false; ui.refresh('ground');
    rec = []; rubPts = []; simT = 0; nextS = 0; plotDirty = true;
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const ui = createUI(state, { presets: PRESETS, views: VIEWS, kinds: () => KINDS[state.exp] }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        resetAll();
        Object.assign(state, BASE, p[3]);
        mode = 'aim';
        ui.refresh(); ui.sync();
        // si strofina in panoramica, poi si va dallo strumento
        const early = p[4].findIndex((x) => x.rub), first = p[4].findIndex((x) => !x.wait);
        seq = { list: p[4], i: 0, started: false, view: early === first ? p[5] : null };
        pendingView = early === first ? 'overview' : p[5];
        break;
      }
      case 'exp':
        seq = null; stopAct(); paused = false;
        Object.assign(state, EXP[state.exp], { ground: false });
        world.dischargeAll(); mode = 'aim';
        ui.refresh(); ui.sync(); setView(state.target);
        plotDirty = true;
        break;
      case 'rod': case 'cloth': seq = null; stopAct(); mode = mode === 'free' ? 'free' : 'aim'; break;
      case 'target': seq = null; mode = 'aim'; state.held = true; state.ground = false; ui.refresh('ground'); ui.sync(); setView(state.target); break;
      case 'dist': seq = null; mode = 'aim'; state.held = true; break;
      case 'ground': seq = null; if (!['leaf', 'kolbe'].includes(state.target)) { state.ground = false; ui.refresh('ground'); } break;
      case 'view': setView(arg); break;
      case 'go': seq = null; startRub(); break;
      case 'touch': seq = null; startTouch(); break;
      case 'earth': seq = null; if (['leaf', 'kolbe'].includes(state.target)) { state.ground = !state.ground; ui.refresh('ground'); } break;
      case 'pause': togglePause(); break;
      case 'hold': seq = null; if (act && act.kind === 'touch') act = null; state.held = !state.held; if (state.held && mode === 'free') mode = 'aim'; break;
      case 'reset': resetAll(); break;
      case 'clearScopes': world.dischargeAll(); plotDirty = true; break;
      case 'clearRods': for (const r of ['glass', 'pvc']) world.dischargeRod(r); world.cloths.silk = 0; world.cloths.wool = 0; rubPts = []; plotDirty = true; break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      default: break;
    }
  });
  const busy = () => !!act || !!seq;
  function togglePause() { paused = !paused; }

  // ───────────────────────── etichette ─────────────────────────
  const tag = (text, cls, pos, vis) => tags.add(text, cls, pos, vis);
  tag('Elettroscopio a foglie', 'floor', (o) => o.set(LEAF.x, 0, 0.075), () => view === 'overview' || view === 'leaf');
  tag('Elettroscopio di Kolbe', 'floor alt', (o) => o.set(KOLBE.x, 0, 0.07), () => view === 'overview' || view === 'kolbe');
  tag('Foglie d\'oro', '', (o) => o.set(LEAF.x - 0.028, LEAF.hinge - 0.035, 0.02), () => view === 'leaf');
  tag('Tappo isolante', '', (o) => o.set(LEAF.x - 0.02, LEAF.jarTop + 0.014, 0.01), () => view === 'leaf');
  tag('Ago di alluminio', '', (o) => o.set(KOLBE.x - 0.03, KOLBE.cy - 0.045, KOLBE.D / 2), () => view === 'kolbe');
  tag('Isolante d\'ambra', '', (o) => o.set(KOLBE.x - 0.012, KOLBE.cy + KOLBE.R + 0.016, 0.01), () => view === 'kolbe');
  tag('Pendolino', 'floor', (o) => o.set(BALL.x - 0.05, 0, 0.045), () => view === 'overview' || view === 'ball');
  tag('Filo di seta', '', (o) => o.set(BALL.x, BALL.pivot - 0.06, 0), () => view === 'ball');
  tag('Pezzetti di carta', 'floor', (o) => o.set((BOARD.x0 + BOARD.x1) / 2, BOARD.y, BOARD.z1), () => view === 'overview' || view === 'paper');
  tag('Seta', 'floor alt', (o) => o.set(...CLOTH.silk), () => view === 'overview' && !(act && act.kind === 'rub' && act.cloth === 'silk'));
  tag('Lana', 'floor alt', (o) => o.set(...CLOTH.wool), () => view === 'overview' && !(act && act.kind === 'rub' && act.cloth === 'wool'));
  tag('Presa di terra', 'floor alt', (o) => o.set(EARTH.x, 0, EARTH.z + 0.02), () => view === 'overview' || state.ground);
  const rodTag = tag('Bacchetta', '', (o) => { const p = pose[state.rod]; o.set(...along(p, RODS[state.rod].L * 0.9)); }, () => !drag);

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
    if (id === 'leaf') return fitPose(V(0.2, 0.22, 1).normalize(), box(LEAF.x - 0.08, 0, -0.06, LEAF.x + 0.2, 0.41, 0.08));
    if (id === 'kolbe') return fitPose(V(0.2, 0.22, 1).normalize(), box(KOLBE.x - 0.09, 0, -0.03, KOLBE.x + 0.2, 0.43, 0.06));
    if (id === 'ball') return fitPose(V(0.22, 0.14, 1).normalize(), box(BALL.x - 0.1, 0.03, -0.04, BALL.x + 0.13, 0.33, 0.06));
    if (id === 'paper') return fitPose(V(0.1, 0.38, 1).normalize(), box(BOARD.x0 - 0.01, 0, BOARD.z0, BOARD.x1 + 0.01, BOARD.y + 0.04, BOARD.z1));
    return fitPose(V(0.12, 0.36, 1).normalize(), box(-0.5, 0, -0.1, 0.5, 0.32, 0.24));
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

  // ───────────────────────── trascinare la bacchetta ─────────────────────────
  // un cilindro invisibile più grosso della bacchetta, per prenderla anche da lontano
  const proxy = {};
  for (const k of ['glass', 'pvc']) {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, RODS[k].L, 4, 8).rotateZ(-Math.PI / 2).translate(RODS[k].L / 2, 0, 0), new THREE.MeshBasicMaterial());
    m.visible = false; m.userData.rod = k; rig.rods[k].g.add(m); proxy[k] = m;
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitP = new THREE.Vector3(), camDir = new THREE.Vector3();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects([proxy.glass, proxy.pvc], false);
    return hits[0] ? { rod: hits[0].object.userData.rod, point: hits[0].point } : null;
  }
  function endDrag() {
    if (!drag) return;
    try { canvas.releasePointerCapture(drag.id); } catch { /* già rilasciato */ }
    drag = null; stage.controls.enabled = true; canvas.classList.remove('grabbing');
    adoptFree();
  }
  canvas.addEventListener('pointerdown', (e) => {
    stage.cancelTween();
    if (e.button !== 0) return;
    const h = pick(e);
    if (!h) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (h.rod !== state.rod) { state.rod = h.rod; stopAct(); ui.refresh('rod'); seq = null; return; }
    if (act && act.kind === 'rub') return;
    seq = null; if (act) act = null;
    camera.getWorldDirection(camDir);
    const p = pose[state.rod];
    drag = { id: e.pointerId, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, h.point), off: V(...p.tip).sub(h.point) };
    freeTip = p.tip.slice(); mode = 'free'; state.held = true;
    canvas.setPointerCapture(e.pointerId); stage.controls.enabled = false; canvas.classList.add('grabbing');
  }, { capture: true });
  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(drag.plane, hitP)) freeTip = constrain(hitP.add(drag.off).toArray());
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
    if (k === ' ') { e.preventDefault(); if (e.target instanceof HTMLButtonElement) e.target.blur(); seq = null; startRub(); } else if (k === 'p') togglePause();
    else if (k === 't') { seq = null; startTouch(); } else if (k === 'e') document.getElementById('earth').click();
    else if (k === 'r') resetAll(); else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k >= '1' && k <= String(VIEWS.length)) setView(VIEWS[Number(k) - 1][0]);
  });

  // ───────────────────────── le cariche sulla scena ─────────────────────────
  const signs = [], tv = new THREE.Vector3(), ta = new THREE.Vector3(), tb = new THREE.Vector3(), tn = new THREE.Vector3(), E3 = [0, 0, 0];
  const push = (v, s, min) => signs.push({ x: v.x, y: v.y, z: v.z, s, min });
  /** n segni sulla calotta di una sfera (centro c, raggio R) rivolta verso la telecamera. */
  function cap(c, R, n, s, spread = 0.75, min, bias) {
    tn.copy(camera.position).sub(c).normalize();
    if (bias) tn.addScaledVector(bias, 1.2).normalize();
    ta.set(0, 1, 0).cross(tn); if (ta.lengthSq() < 1e-6) ta.set(1, 0, 0); ta.normalize(); tb.copy(tn).cross(ta);
    for (let i = 0; i < n; i++) {
      const rho = spread * Math.sqrt((i + 0.5) / n), phi = i * 2.39996;
      tv.copy(tn).multiplyScalar(Math.sqrt(1 - rho * rho)).addScaledVector(ta, rho * Math.cos(phi)).addScaledVector(tb, rho * Math.sin(phi));
      push(tv.multiplyScalar(R * 1.08).add(c), s, min);
    }
  }
  const cnt = (q, unit, max) => Math.min(max, Math.round(Math.abs(q) / unit));
  function collectSigns() {
    signs.length = 0;
    if (!state.charges) return;
    const C = camera.position;
    // le bacchette: segni sulla metà strofinata, dal lato della telecamera
    for (const k of ['glass', 'pvc']) {
      const q = world.rods[k], p = pose[k], R = RODS[k], ds = (R.L * RUBBED) / NSEG, d = V(...p.dir);
      for (let j = 0; j < NSEG; j++) {
        const n = cnt(q[j], 1.6e-9, 3);
        for (let i = 0; i < n; i++) {
          const P = V(...along(p, ds * (j + (i + 0.5) / n)));
          tn.copy(C).sub(P); tn.addScaledVector(d, -tn.dot(d)).normalize(); ta.copy(d).cross(tn).normalize();
          const a = (i - (n - 1) / 2) * 0.75;
          push(P.addScaledVector(tn, Math.cos(a) * R.r * 1.25).addScaledVector(ta, Math.sin(a) * R.r * 1.25), Math.sign(q[j]));
        }
      }
    }
    // i panni
    for (const k of ['silk', 'wool']) {
      const Q = world.cloths[k], n = cnt(Q, 4.4e-9, 10);
      if (!n) continue;
      const c = rig.cloths[k], wrapped = c.wrap.visible;
      for (let i = 0; i < n; i++) {
        if (wrapped) { const P = V(-0.022 + (0.044 * (i + 0.5)) / n, 0, 0).applyQuaternion(c.wrap.quaternion).add(c.wrap.position); cap(P, 0.019, 1, Math.sign(Q), 0, undefined); }
        else { const [x, y, z] = CLOTH[k], gx = (i % 5) - 2, gz = Math.floor(i / 5) - 0.5; push(tv.set(x + gx * 0.02, y + 0.012, z + gz * 0.026), Math.sign(Q)); }
      }
    }
    // gli elettroscopi: la sfera e, in basso, le foglie o l'ago
    for (const key of ['leaf', 'kolbe']) {
      const S = world.scopes[key], A = AIM[key];
      cap(V(...A.c), A.R, cnt(S.qk, 0.6e-9, 10), Math.sign(S.qk), 0.8);
      const n = cnt(S.ql, key === 'leaf' ? 0.4e-9 : 1e-9, 8), zf = (C.z > 0 ? 1 : -1);
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1, f = 0.35 + 0.55 * ((Math.floor(i / 2) + 0.5) / Math.ceil(n / 2));
        if (key === 'leaf') { const th = side * world.leaf.th; push(tv.set(LEAF.x + side * 0.0012 + Math.sin(th) * LEAF.len * f, LEAF.hinge - Math.cos(th) * LEAF.len * f, zf * 0.003), Math.sign(S.ql), 0.003); }
        else { const th = world.kolbe.th, l = (KOLBE.needle / 2) * f * side; push(tv.set(KOLBE.x - Math.sin(th) * l, KOLBE.cy + Math.cos(th) * l, 0.0085), Math.sign(S.ql), 0.003); }
      }
    }
    // il pendolino: la carica netta e quella indotta (+ dalla parte del campo, − dall'altra)
    const B = world.ball, bp = V(...B.p);
    cap(bp, BALL.a, cnt(B.q, 0.25e-9, 5), Math.sign(B.q), 0.55, 0.0022);
    field(B.p, world.src, E3, false);
    const Em = Math.hypot(...E3), qi = 2 * Math.PI * EPS0 * BALL.a ** 2 * Em, ni = cnt(qi, 0.06e-9, 3);
    if (ni) { const e = V(...E3).normalize(); cap(bp, BALL.a, ni, 1, 0.35, 0.0022, e); cap(bp, BALL.a, ni, -1, 0.35, 0.0022, e.negate()); }
  }

  // ───────────────────────── grafici ─────────────────────────
  function sample() {
    const p = pose[state.rod], scope = state.target === 'kolbe' ? world.kolbe : world.leaf;
    rec.push({ t: simT, th1: world.leaf.th / DEG, th2: world.kolbe.th / DEG, qk: scope.qk * 1e9, ql: scope.ql * 1e9, Q: scope.Q * 1e9, dx: (world.ball.p[0] - BALL.x) * 100, d: gap('ball', p) * 100 });
    if (rec.length > 1200) rec.shift();
    plotDirty = true;
  }
  function drawPlot() {
    plotDirty = false;
    const k = state.plotKind, dot = (x, y, color) => ({ x, y, color, r: 7, ring: '#ffffff' });
    if (k === 'rub') {
      const { sign, Qmax } = tribo(state.rod, state.cloth), N = Math.max(12, ...rubPts.map((r) => r.n + 1)), xs = Array.from({ length: 61 }, (_, i) => (i / 60) * N);
      const series = [{ x: xs, y: xs.map((n) => sign * Qmax * 1e9 * (1 - 0.78 ** n)), color: '#9aa1ab', width: 2, dash: [7, 6] }];
      const pts = rubPts.map((r) => dot(r.n, r.Q * 1e9, r.Q > 0 ? POS : NEG));
      ui.drawPlot({ series, points: pts, X0: 0, X1: N, Y0: -68, Y1: 68, xLabel: 'passate', yLabel: 'Q (nC)', legend: [[`previsto, ${NAME[state.rod]} e ${NAME[state.cloth]}`, GREY]] });
      return;
    }
    const t1 = Math.max(40, simT), t0 = t1 - 40, r = rec.filter((x) => x.t >= t0), xs = r.map((x) => x.t);
    if (k === 'th') {
      const hi = Math.max(30, ...r.map((x) => Math.max(x.th1, x.th2)));
      ui.drawPlot({ series: [{ x: xs, y: r.map((x) => x.th1), color: GOLD, width: 3 }, { x: xs, y: r.map((x) => x.th2), color: GREY, width: 3 }], X0: t0, X1: t1, Y0: 0, Y1: Math.min(90, hi * 1.2), xLabel: 'tempo (s)', yLabel: 'angolo (°)', legend: [['foglie', GOLD], ['ago del Kolbe', GREY]] });
    } else if (k === 'q') {
      const m = Math.max(0.5, ...r.map((x) => Math.max(Math.abs(x.qk), Math.abs(x.ql), Math.abs(x.Q)))) * 1.25;
      ui.drawPlot({ series: [{ x: xs, y: r.map((x) => x.qk), color: GOLD, width: 2.6 }, { x: xs, y: r.map((x) => x.ql), color: '#7b5cc4', width: 2.6 }, { x: xs, y: r.map((x) => x.Q), color: INK, width: 3.2 }], X0: t0, X1: t1, Y0: -m, Y1: m, xLabel: 'tempo (s)', yLabel: 'carica (nC)', legend: [['sfera', GOLD], [state.target === 'kolbe' ? 'ago' : 'foglie', '#7b5cc4'], ['totale', INK]] });
    } else {
      const lo = Math.min(-1, ...r.map((x) => x.dx)), hi = Math.max(4, ...r.map((x) => Math.max(x.dx, Math.min(x.d, 20))));
      ui.drawPlot({ series: [{ x: xs, y: r.map((x) => Math.min(x.d, 25)), color: '#9aa1ab', width: 2.4, dash: [7, 6] }, { x: xs, y: r.map((x) => x.dx), color: INK, width: 3 }], X0: t0, X1: t1, Y0: lo * 1.15, Y1: hi * 1.15, xLabel: 'tempo (s)', yLabel: 'cm', legend: [['spostamento', INK], ['distanza dalla bacchetta', GREY]] });
    }
  }

  // ───────────────────────── misure ─────────────────────────
  const clock = (t) => { const s = Math.floor(t + 1e-6); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const nc = (q, d = 1) => `${fmt.nC(q, d)} <small>nC</small>`;
  const deg = (th) => `${fmt.num(th / DEG, 0)}<small>°</small>`;
  const WHERE = { leaf: 'dalla sfera', kolbe: 'dalla sfera', ball: 'dalla pallina', paper: 'sopra la carta' };
  function hud() {
    const rod = state.rod, Qr = world.rodQ(rod), Qc = world.cloths[state.cloth], p = pose[rod], g = gap(state.target), scopeT = state.target === 'leaf' || state.target === 'kolbe';
    const contact = g < 0.0012 && state.target !== 'paper';
    ui.setHold(state.held);
    ui.setButtons({ go: 'Strofina', lit: !!(act && act.kind === 'rub') && !paused, canGo: !act, pause: paused ? 'Riprendi' : 'Pausa', canPause: true, touch: 'Tocca', canTouch: !act, earth: state.ground, canEarth: scopeT });
    ui.setStatus(paused ? 'in pausa' : act && act.kind === 'rub' ? `strofino, passata ${Math.min(act.n, act.done + 1)} di ${act.n}` : drag ? 'la sposti' : contact ? 'a contatto' : state.ground && scopeT ? 'a terra' : seq ? 'esperimento' : 'pronto', busy() && !paused);
    const S = state.target === 'kolbe' ? world.kolbe : world.leaf;
    // il campo nel punto osservato
    const at = state.target === 'paper' ? [p.tip[0] + 0.05, BOARD.y + 0.002, p.tip[2] + 0.005] : state.target === 'ball' ? world.ball.p : AIM[state.target].c;
    const Ef = Math.hypot(...(field(at, world.src, E3, false), E3));
    if (state.exp === 'rub') ui.setClock(nc(Qr));
    else if (state.exp === 'polar') ui.setClock(`${fmt.num(Ef / 1000, 0)} <small>kV/m</small>`);
    else ui.setClock(deg(S.th));
    ui.setSide(`tempo ${clock(simT)}`, contact ? 'a contatto' : `distanza ${fmt.num(g * 100, 1)} cm`);
    const scopeCell = (k, name) => { const s = world.scopes[k]; return { k: name, v: deg(s.th), s: `${s.ground ? 'a terra · ' : ''}carica ${fmt.nC(s.Q)} nC` }; };
    const rodCell = { k: 'Bacchetta', v: nc(Qr), s: `${NAME[rod]}, ${world.strokes[rod]} ${world.strokes[rod] === 1 ? 'passata' : 'passate'}` };
    const distCell = { k: 'Distanza', p: 2, v: contact ? 'contatto' : `${fmt.num(g * 100, 1)} <small>cm</small>`, s: WHERE[state.target] };
    if (state.exp === 'polar') {
      const B = world.ball, stuck = world.bits.filter((b) => b.mode === 'stuck').length, up = world.bits.filter((b) => b.mode !== 'rest').length;
      ui.setMetrics([rodCell,
        { k: 'Pendolino', v: `${fmt.num((B.p[0] - BALL.x) * 100, 1)} <small>cm</small>`, s: `spostato · carica ${fmt.nC(B.q, 2)} nC` },
        { k: 'Carta', v: `${stuck}`, s: up > stuck ? `attaccati, ${up - stuck} in volo` : 'pezzetti attaccati' },
        { k: 'Campo', v: `${fmt.num(Ef / 1000, 0)} <small>kV/m</small>`, s: state.target === 'paper' ? 'sulla carta' : 'sulla pallina' },
        distCell]);
    } else {
      ui.setMetrics([rodCell, { k: 'Panno', v: nc(Qc), s: `${NAME[state.cloth]}, segno opposto` }, scopeCell('leaf', 'Foglie'), scopeCell('kolbe', 'Kolbe'), distCell]);
    }
    // lo schema
    const B = world.ball;
    field(B.p, world.src, E3, false);
    const Eb = Math.hypot(...E3), angB = Math.atan2(E3[1], E3[0]);
    let best = null; for (const b of world.bits) if (b.mode === 'rest' && (!best || (b.E || 0) > (best.E || 0))) best = b;
    let Ep = 0, angP = 0;
    if (best && best.E) { field(best.p, world.src, E3, false); Ep = Math.hypot(...E3); angP = Math.atan2(E3[1], E3[0]); }
    ui.drawSchema({
      exp: state.exp, t: simT,
      rod: { rod, cloth: state.cloth, q: world.rods[rod], Qr, Qc, strokes: world.strokes[rod] },
      leaf: { qk: world.leaf.qk, ql: world.leaf.ql, Q: world.leaf.Q, th: world.leaf.th, ground: world.leaf.ground },
      kolbe: { qk: world.kolbe.qk, ql: world.kolbe.ql, Q: world.kolbe.Q, th: world.kolbe.th, ground: world.kolbe.ground },
      ball: { q: B.q, qi: 2 * Math.PI * EPS0 * BALL.a ** 2 * Eb, E: Eb, ang: angB, dx: B.p[0] - BALL.x },
      paper: { E: Ep, ang: angP, stuck: world.bits.filter((b) => b.mode === 'stuck').length },
    });
    tags.setText(rodTag, `Bacchetta di ${NAME[rod]}`);
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    if (!paused) {
      stepSeq(dt); stepAct(dt); movePoses(dt);
      world.leaf.ground = state.ground && state.target === 'leaf';
      world.kolbe.ground = state.ground && state.target === 'kolbe';
      world.step(dt, state.rod, { glass: pose.glass, pvc: pose.pvc, silk: rig.clothPos('silk'), wool: rig.clothPos('wool') });
      simT += dt;
      if (simT >= nextS) { nextS = simT + 0.1; sample(); }
    }
    if (pendingView) { setView(pendingView); pendingView = null; }
    for (const k of ['glass', 'pvc']) rig.setRod(k, pose[k]);
    rig.setLeaves(world.leaf.th); rig.setNeedle(world.kolbe.th);
    rig.setBall(world.ball.p); rig.setBits(world.bits);
    rig.setEarth(state.ground && (state.target === 'leaf' || state.target === 'kolbe') ? state.target : 'none');
    stage.update(dt);
    collectSigns();
    rig.setSigns(signs, camera, hh, 13);
    stage.outlined = state.outline ? [rig.rods[state.rod].mesh, ...rig.leaves, rig.needle, rig.ball] : [];
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.1) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); if (plotDirty) drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  pose[state.rod] = aimPose(state.target, state.dist / 100);
  pose[state.rod] = { tip: pose[state.rod].tip.slice(), dir: pose[state.rod].dir.slice() };
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  window.lab = { state, ui, stage, rig, THREE, plotView, setView, world: () => world, pose, act: () => act, seq: () => seq, startRub, startTouch, paused: () => paused, view: () => view };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}
boot();
