// main.js — I satelliti
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { BODIES, EARTH, KNOWN, vCirc, vEsc, period, radiusFor, KIND, Orbit, predict, apex, launchState, radialState, subPoint } from './physics.js';
import { Rig, RS, CENTER } from './rig.js';
import { createUI, fmt } from './ui.js';

const DEG = Math.PI / 180;
const KCOL = { falls: '#a2643a', circular: '#2c67dc', elliptic: '#1f9e74', parabolic: '#c98408', hyperbolic: '#e0472c' };   // nei grafici, su fondo chiaro
const KCOL3 = { falls: '#d08a55', circular: '#5b97ff', elliptic: '#34c995', parabolic: '#f2ad2c', hyperbolic: '#ff5f42' }; // nella scena, sul fondo scuro
const SPACE = { horizon: '#0b0d12', zenith: '#020306', floor: '#0c0d11', grid: '#9aa6bb' };
const LON0 = 37.35 * DEG;                  // la montagna e la stazione: sull'equatore, alla longitudine del Kilimangiaro
const TH0 = -137.35 * DEG;                 // rotazione iniziale della superficie: l'Africa verso la telecamera
const PHI0 = TH0 + LON0;                   // longitudine celeste del punto di lancio
const PHI_UP = -12 * DEG;                  // direzione del lancio verso l'alto
const W_E = (2 * Math.PI) / EARTH.day;
const GEO_R = radiusFor(EARTH.GM, EARTH.day);
const RMAX = { cannon: 10, orbit: 14, geo: Infinity, escape: 6 };   // oltre, in raggi del pianeta, il corpo «sfugge»
const BASE = { exp: 'cannon', hc: 400, vc: 6.5, ho: 420, ko: 1, hg: 35786, inc: 0, body: 'earth', ke: 0.9, speed: 300, preview: false, vectors: true, areas: false, follow: false, plotKind: 'vr' };
const EXP = {
  cannon: { speed: 300, preview: false, vectors: true, follow: false, areas: false },
  orbit: { speed: 300, preview: true, vectors: true, follow: false },
  geo: { speed: 3600, preview: true, vectors: false, follow: true },
  escape: { speed: 1200, preview: false, vectors: true, follow: false },
};
const state = { ...BASE, outline: false, labels: true, quality: 'low' };

const v1At = (h) => vCirc(EARTH.GM, EARTH.R + h * 1e3) / 1e3, vfAt = (h) => vEsc(EARTH.GM, EARTH.R + h * 1e3) / 1e3;
const r2 = (x) => Math.round(x * 100) / 100;
const RUN = [{ wait: 0.8 }, { go: true }, { finish: true }, { wait: 1.2 }];
// esperimenti classici: [id, testo, descrizione, impostazioni, passi, inquadratura]
const PRESETS = [
  ['newton', 'Il cannone di Newton', 'Dalla cima di una montagna alta 400 km, sopra l\'aria, colpi sempre più veloci: i primi ricadono sempre più lontano, poi il proiettile non riesce più a toccare terra e gira attorno al pianeta', { exp: 'cannon', speed: 1200, plotKind: 'vr' }, [3, 5, 6.5, r2(v1At(400)), 9.2].flatMap((vc) => [{ set: { vc } }, ...RUN]), 'overview'],
  ['v1', 'La velocità orbitale', 'L\'orbita circolare a 100, 1000 e 2000 km di quota: più in alto la gravità è più debole e basta meno velocità: 7,85, 7,35 e 6,90 km/s', { exp: 'cannon', speed: 1200, plotKind: 'vr' }, [100, 1000, 2000].flatMap((hc) => [{ set: { hc, vc: r2(v1At(hc)) } }, ...RUN]), 'above'],
  ['esc', 'La velocità di fuga', 'Dalla montagna di 400 km: al 90 % della velocità di fuga un\'ellisse molto allungata, poi √2 volte la velocità orbitale, 10,8 km/s, e la traiettoria si apre: il proiettile non torna più', { exp: 'cannon', speed: 1200, plotKind: 'vr' }, [r2(vfAt(400) * 0.9), r2(vfAt(400)), r2(vfAt(400) * 1.12)].flatMap((vc) => [{ set: { vc } }, ...RUN]), 'overview'],
  ['iss', 'La Stazione spaziale', 'A 420 km di quota, 7,66 km/s: un giro in 93 minuti, quasi sedici al giorno. La gravità lassù è ancora il 90 % di quella al suolo: gli astronauti non fluttuano perché manca il peso, ma perché cadono insieme alla stazione', { exp: 'orbit', ho: 420, ko: 1, speed: 300, plotKind: 'vt' }, RUN, 'sat'],
  ['ellipse', 'L\'ellisse e le aree uguali', 'Un quarto più veloce dell\'orbita circolare: il satellite sale, rallenta all\'apogeo e riaccelera al perigeo. In tempi uguali il raggio spazza aree uguali: è la seconda legge di Keplero', { exp: 'orbit', ho: 500, ko: 1.25, areas: true, speed: 1200, plotKind: 'vt' }, RUN, 'above'],
  ['kepler', 'Più in alto, più lento', 'La Stazione spaziale, un\'orbita a 2000 km, i satelliti GPS e quelli geostazionari: il quadrato del periodo è proporzionale al cubo del raggio, la terza legge di Keplero', { exp: 'orbit', ko: 1, speed: 3600, plotKind: 'kepler' }, [420, 2000, 20182, 35786].flatMap((ho) => [{ set: { ho } }, ...RUN]), 'overview'],
  ['geo', 'Il satellite geostazionario', 'A 35 786 km sopra l\'equatore il satellite fa un giro in 23 h 56 min, quanto la Terra: visto dalla stazione sta fermo nel cielo. La telecamera gira con la superficie', { exp: 'geo', hg: 35786, inc: 0, follow: true, speed: 3600, plotKind: 'drift' }, RUN, 'overview'],
  ['drift', 'Troppo basso, troppo alto', 'A 34 000 km il satellite gira più in fretta della Terra e scivola verso est, a 38 000 km resta indietro e scivola verso ovest: di circa 25° al giorno', { exp: 'geo', inc: 0, follow: true, speed: 3600, plotKind: 'drift' }, [34000, 38000].flatMap((hg) => [{ set: { hg } }, ...RUN]), 'overview'],
  ['incl', 'Geosincrono, ma inclinato', 'Stesso periodo, ma l\'orbita è inclinata di 30°: in un giorno il satellite sale e scende di 30° in latitudine e disegna un otto sopra la stazione', { exp: 'geo', hg: 35786, inc: 30, follow: true, speed: 3600, plotKind: 'track' }, RUN, 'overview'],
  ['polar', 'L\'orbita polare', 'A 800 km, passando quasi sopra i poli: a ogni giro la Terra è ruotata di 25° e in un giorno la traccia copre tutto il globo. Così lavorano i satelliti che fotografano la Terra', { exp: 'geo', hg: 800, inc: 98, follow: false, speed: 1200, plotKind: 'track' }, RUN, 'overview'],
  ['up', 'Fuga dalla Terra', 'Verso l\'alto a 8, 10 e 11,2 km/s, senza aria: il primo sale a quasi 7000 km, il secondo a più di 25 000, il terzo non torna più', { exp: 'escape', body: 'earth', speed: 1200, plotKind: 'vr' }, [0.716, 0.894, 1].flatMap((ke) => [{ set: { ke } }, ...RUN]), 'overview'],
  ['worlds', 'Fuga da altri mondi', 'Lo stesso lancio, appena sopra la velocità di fuga, dalla Luna, da Marte e da Giove: 2,4, 5,0 e 59,5 km/s', { exp: 'escape', ke: 1.05, speed: 1200, plotKind: 'vr' }, ['moon', 'mars', 'jupiter'].flatMap((body) => [{ set: { body } }, ...RUN]), 'overview'],
];
const VIEWS = {
  cannon: [['overview', 'Panoramica'], ['mountain', 'La montagna'], ['above', 'Dall\'alto']],
  orbit: [['overview', 'Panoramica'], ['sat', 'Segui il satellite'], ['above', 'Dall\'alto']],
  geo: [['overview', 'Panoramica'], ['sat', 'Segui il satellite'], ['above', 'Dall\'alto']],
  escape: [['overview', 'Panoramica'], ['surface', 'Il lancio'], ['above', 'Dall\'alto']],
};
const KINDS = {
  cannon: [['vr', 'v e distanza', 'La velocità in funzione della distanza dal centro, con la velocità orbitale e quella di fuga'], ['ht', 'Quota', 'La quota nel tempo']],
  orbit: [['vt', 'v(t)', 'La velocità e la quota nel tempo'], ['kepler', 'Keplero', 'Il quadrato del periodo in funzione del cubo del semiasse']],
  geo: [['drift', 'Deriva', 'La longitudine del satellite rispetto alla stazione, nel tempo'], ['track', 'Traccia', 'La traccia a terra: latitudine e longitudine del punto sotto il satellite']],
  escape: [['vr', 'v e distanza', 'La velocità in funzione della distanza dal centro, con la velocità di fuga'], ['ht', 'Quota', 'La quota nel tempo']],
};
const REBUILD = new Set(['hc', 'vc', 'ho', 'ko', 'hg', 'inc', 'body', 'ke']);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-5.6, 13.6, 5.8], keyTarget: [0.5, 0, 0], shadowBox: [-5.5, 5.5, 5.5, -5.5], shadowFar: 30, fog: [30, 110] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  // lo spazio: cielo e pavimento quasi neri, la griglia chiara; il Sole è la sola luce forte
  stage.setPalette(SPACE.horizon, SPACE.zenith, SPACE.floor);
  stage.setGrid(SPACE.grid, 1.4);
  Object.assign(stage._base, { env: 0.2, key: 2.6, fill: 0.1 });
  stage.setAmbient(1);
  stage.controls.maxDistance = 40; stage.controls.minDistance = 0.05;
  stage.controls.maxPolarAngle = Math.PI / 2 + 0.12;
  const rig = new Rig(stage.renderer);
  rig.sun = stage.key.position.clone().sub(stage.key.target.position).normalize();
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));

  // ───────────────────────── stato della prova ─────────────────────────
  const body = () => (state.exp === 'escape' ? BODIES[state.body] : EARTH);
  const S = () => RS / body().R;                                   // metri della scena per metro vero
  const spinning = () => state.exp === 'orbit' || state.exp === 'geo';
  const theta = () => TH0 + (spinning() && sim ? W_E * sim.t : 0);
  const toScene = (p, out = new THREE.Vector3()) => { const s = S(); return out.set(CENTER.x + p[0] * s, CENTER.y + p[1] * s, CENTER.z + p[2] * s); };
  let sim = null, phase = 'ready', result = null, pred = null, paused = false, seq = null, pendingView = null, view = 'overview';
  let shots = [], records = [], cur = null, plotDirty = true, lastTheta = TH0, trailN0 = 0;

  function launch() {
    const B = body(), e = state.exp;
    if (e === 'cannon') return launchState(B.R + state.hc * 1e3, state.vc * 1e3, PHI0);
    if (e === 'orbit') { const r = B.R + state.ho * 1e3; return launchState(r, state.ko * vCirc(B.GM, r), PHI0); }
    if (e === 'geo') { const r = B.R + state.hg * 1e3; return launchState(r, vCirc(B.GM, r), PHI0, state.inc * DEG); }
    return radialState(B.R, state.ke * vEsc(B.GM, B.R), PHI_UP);
  }

  /** Prepara un nuovo lancio. keep: la scia del lancio finito resta, più chiara. */
  function reset(keep = true) {
    if (keep && cur && phase !== 'ready' && cur.pts.length > 1 && state.exp !== 'geo') shots.push({ pts: cur.pts, color: cur.color3 });
    if (shots.length > 8) shots.shift();
    if (!keep) shots = [];
    const B = body(), s = launch();
    sim = new Orbit(B, s.r, s.v, RMAX[state.exp] * B.R);
    sim.stopAtLap = state.exp === 'cannon';
    phase = 'ready'; result = null; paused = false;
    const kind = sim.el.kind;
    cur = { pts: [toScene(s.r).toArray()], color: KCOL[kind], color3: KCOL3[kind], samples: { t: [], r: [], v: [], lat: [], lon: [], dl: [] }, lastS: -Infinity, fan: [[]], fanK: 0, last: null, track: [], dl0: null, dlAcc: 0, dlPrev: null };
    const est = 2 * Math.PI * Math.sqrt(Math.max(B.R, Math.hypot(...s.r)) ** 3 / B.GM);
    cur.dtS = Math.min(900, Math.max(1, est / 500));
    sample(0, s.r, s.v);
    pred = predict(B, s.r, s.v, RMAX[state.exp] * B.R, 40 * 86400, 1500);
    rebuildTrails(); rebuildPred(); rebuildTrack(); rig.setFan([]);
    lastTheta = theta();
    plotDirty = true;
  }
  function sample(t, r, v) {
    const c = cur.samples, sp = subPoint(r, theta());
    c.t.push(t); c.r.push(Math.hypot(...r)); c.v.push(Math.hypot(...v)); c.lat.push(sp.lat); c.lon.push(sp.lon);
    // longitudine rispetto alla stazione, senza salti di 360°
    let d = sp.lon - LON0 / DEG; d = ((((d + 180) % 360) + 360) % 360) - 180;
    if (cur.dlPrev !== null) { let j = d - cur.dlPrev; if (j > 180) j -= 360; if (j < -180) j += 360; cur.dlAcc += j; } else cur.dlAcc = d;
    cur.dlPrev = d; c.dl.push(cur.dlAcc);
    if (c.t.length > 6000) for (const k of Object.keys(c)) c[k] = c[k].filter((_, i) => i % 2 === 0);
    cur.lastS = t;
  }
  function go() {
    if (phase !== 'ready') reset();
    paused = false; phase = 'run';
  }
  const busy = () => phase === 'run' || !!seq;
  function togglePause() { if (paused) paused = false; else if (busy()) paused = true; }

  // ───────────────────────── le linee ─────────────────────────
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), col = new THREE.Color(), BG = new THREE.Color('#e6e9ee'), DARK = new THREE.Color(SPACE.horizon);
  function pushPath(buf, pts, color) {
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; buf.push(a[0], a[1], a[2], b[0], b[1], b[2], color, 0, 0); }
  }
  function rebuildTrails() {
    const b = rig.trail.buf; b.reset();
    for (const s of shots) pushPath(b, s.pts, col.set(s.color).lerp(DARK, 0.45));
    trailN0 = b.n;
    pushPath(b, cur.pts, col.set(cur.color3));
    b.commit();
  }
  function rebuildPred() {
    const b = rig.pred.buf; b.reset();
    if (pred) {
      let d = 0; col.set(cur.color3).lerp(DARK, 0.2);
      for (let i = 1; i < pred.pts.length; i++) {
        const a = toScene(pred.pts[i - 1], tmp), c = toScene(pred.pts[i], tmp2), l = a.distanceTo(c);
        b.push(a.x, a.y, a.z, c.x, c.y, c.z, col, d, d + l); d += l;
      }
    }
    b.commit();
  }
  function rebuildTrack() {
    const b = rig.track.buf; b.reset();
    col.set('#ff5f42');
    for (let i = 1; i < cur.track.length; i++) { const a = cur.track[i - 1], c = cur.track[i]; b.push(a[0], a[1], a[2], c[0], c[1], c[2], col, 0, 0); }
    b.commit();
  }
  function geoRing() {
    const b = rig.ring.buf; b.reset();
    const r = GEO_R * (RS / EARTH.R), n = 240; let d = 0; col.set('#8e99ab');
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, l = r * (a1 - a0);
      b.push(CENTER.x + r * Math.cos(a0), CENTER.y, CENTER.z - r * Math.sin(a0), CENTER.x + r * Math.cos(a1), CENTER.y, CENTER.z - r * Math.sin(a1), col, d, d + l); d += l;
    }
    b.commit();
  }
  geoRing();

  /** Ogni passo interno della simulazione: scia, campioni per i grafici, traccia a terra, settori delle aree. */
  function onPoint(t, r, v) {
    const p = toScene(r, tmp);
    const last = cur.pts[cur.pts.length - 1];
    const firstLap = sim.tLap === null || t <= sim.tLap + 1e-6;
    if (firstLap && Math.hypot(p.x - last[0], p.y - last[1], p.z - last[2]) > 0.004) { cur.pts.push(p.toArray()); const b = rig.trail.buf; col.set(cur.color3); b.push(last[0], last[1], last[2], p.x, p.y, p.z, col, 0, 0); }
    if (t - cur.lastS >= cur.dtS) sample(t, r, v);
    if (state.exp === 'geo') {
      const th = TH0 + W_E * t, c = Math.cos(th), s = Math.sin(th), d = Math.hypot(...r), k = (RS * 1.004) / d;
      const q = [(r[0] * c - r[2] * s) * k, r[1] * k, (r[0] * s + r[2] * c) * k], lt = cur.track[cur.track.length - 1];
      if (!lt || Math.hypot(q[0] - lt[0], q[1] - lt[1], q[2] - lt[2]) > RS * 0.008) {
        cur.track.push(q);
        if (lt) { col.set('#ff5f42'); rig.track.buf.push(lt[0], lt[1], lt[2], q[0], q[1], q[2], col, 0, 0); }
      }
    }
    if (state.exp === 'orbit' && sim.el.E < 0 && sim.el.kind !== 'falls' && cur.fanK < 12) {
      const D = sim.el.T / 12, f = cur.fan;
      if (cur.last && t >= (cur.fanK + 1) * D) {
        const [t0, p0] = cur.last, k = ((cur.fanK + 1) * D - t0) / (t - t0), b = p0.clone().lerp(p, k);
        f[cur.fanK].push(b); cur.fanK++;
        if (cur.fanK < 12) f.push([b]);
      }
      if (cur.fanK < 12) { const sec = f[cur.fanK], lp = sec[sec.length - 1]; if (!lp || lp.distanceTo(p) > 0.006) sec.push(p.clone()); }
      cur.last = [t, p.clone()];
      cur.fanDirty = true;
    }
  }
  const FAN = [new THREE.Color('#ff6a4d'), new THREE.Color('#4f8dff')];
  function drawFan() {
    if (!(state.areas && state.exp === 'orbit')) { rig.setFan([]); return; }
    if (!cur.fanDirty) return;
    cur.fanDirty = false;
    const tris = [];
    cur.fan.forEach((sec, i) => { for (let j = 1; j < sec.length; j++) tris.push([CENTER, sec[j - 1], sec[j], FAN[i % 2]]); });
    rig.setFan(tris);
  }

  function advance(dt) {
    if (phase !== 'run') return;
    const n0 = rig.trail.buf.n, k0 = rig.track.buf.n;
    sim.advance(dt * state.speed, onPoint);
    if (rig.trail.buf.n !== n0) rig.trail.buf.commitFrom(n0);
    if (rig.track.buf.n !== k0) rig.track.buf.commitFrom(k0);
    const e = state.exp;
    if (sim.crashed) finish('crash');
    else if (sim.escaped) finish('escape');
    else if (e === 'cannon' && sim.tLap !== null) finish('lap');
    else if (e === 'orbit' && sim.tLap !== null && !result) record('lap');
    else if (e === 'geo' && sim.t >= EARTH.day && !result) record('day');
    plotDirty = true;
  }
  function record(how) {
    const B = body(), el = sim.el;
    result = { how, exp: state.exp, kind: el.kind, color: cur.color, T: sim.tLap, a: el.a, t: sim.t, rMax: sim.rMaxSeen, range: sim.groundRange(), v0: Math.hypot(...sim.v0), body: state.body, samples: JSON.parse(JSON.stringify(cur.samples)), drift: how === 'day' ? cur.dlAcc - cur.samples.dl[0] : null, R: B.R };
    records.push(result);
    if (records.length > 40) records.shift();
  }
  function finish(how) {
    phase = 'done';
    sample(sim.t, sim.r, sim.v);
    record(how);
    rebuildTrails();
  }

  // ───────────────────────── esperimenti classici ─────────────────────────
  function stepSeq(dt) {
    if (!seq) return;
    const st = seq.list[seq.i];
    if (!seq.started) {
      seq.started = true; seq.t = 0;
      if (st.set) { Object.assign(state, st.set); if (Object.keys(st.set).some((k) => REBUILD.has(k))) { rig.setBody(body() === EARTH ? 'earth' : state.body); reset(); if (view !== 'sat' && !pendingView) setView(view); } ui.refresh(); ui.sync(); plotDirty = true; }
      if (st.go) go();
    }
    seq.t += dt;
    const done = st.wait ? seq.t >= st.wait : st.finish ? phase === 'done' || !!result || seq.t > 400 : true;
    if (done) { seq.i++; seq.started = false; if (seq.i >= seq.list.length) seq = null; }
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const kmS = (v) => `${fmt.num(v / 1e3, 2)} km/s`;
  const ui = createUI(state, {
    presets: PRESETS, views: () => VIEWS[state.exp], kinds: () => KINDS[state.exp], bodies: BODIES,
    snapsV: () => [v1At(state.hc), vfAt(state.hc)],
    text: {
      vc: () => `${fmt.num(state.vc, 2)} km/s${Math.abs(state.vc - v1At(state.hc)) < 0.005 ? ' <small>· orbitale</small>' : Math.abs(state.vc - vfAt(state.hc)) < 0.005 ? ' <small>· di fuga</small>' : ''}`,
      ho: () => `${fmt.num(state.ho, 0)} km${{ 420: ' <small>· ISS</small>', 20182: ' <small>· GPS</small>', 35786: ' <small>· geo</small>' }[state.ho] || ''}`,
      ko: () => { const r = EARTH.R + state.ho * 1e3; return `${fmt.num((state.ko * vCirc(EARTH.GM, r)) / 1e3, 2)} km/s <small>· ${state.ko === 1 ? 'circolare' : state.ko === Math.SQRT2 ? 'di fuga' : `${fmt.num(state.ko, 2)} × v₁`}</small>`; },
      hg: () => `${fmt.num(state.hg, 0)} km${{ 800: ' <small>· bassa</small>', 20182: ' <small>· GPS</small>', 35786: ' <small>· geo</small>' }[state.hg] || ''}`,
      ke: () => { const B = BODIES[state.body]; return `${fmt.num((state.ke * vEsc(B.GM, B.R)) / 1e3, 2)} km/s <small>· ${state.ke === 1 ? 'di fuga' : `${fmt.num(state.ke * 100, 0)} %`}</small>`; },
    },
  }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        Object.assign(state, BASE, EXP[p[3].exp], p[3]);
        records = []; paused = false;
        rig.setBody(state.exp === 'escape' ? state.body : 'earth'); reset(false); ui.refresh(); ui.sync();
        seq = { list: p[4], i: 0, started: false };
        pendingView = p[5];
        break;
      }
      case 'exp':
        seq = null; records = []; paused = false;
        Object.assign(state, EXP[state.exp]);
        rig.setBody(state.exp === 'escape' ? state.body : 'earth'); reset(false); ui.refresh(); ui.sync(); setView('overview');
        break;
      case 'body': seq = null; rig.setBody(state.body); reset(false); records = []; ui.refresh(); setView(view); break;
      case 'view': setView(arg); break;
      case 'go': seq = null; go(); break;
      case 'reset': seq = null; paused = false; reset(); break;
      case 'pause': togglePause(); break;
      case 'clear': shots = []; records = []; reset(false); break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      case 'ko': case 'ho': ui.refresh('ko'); seq = null; paused = false; reset(); break;
      case 'hc': ui.refresh('vc'); seq = null; paused = false; reset(); break;
      case 'areas': cur.fanDirty = true; break;
      case 'speed': case 'preview': case 'vectors': case 'follow': case 'outline': case 'labels': break;
      default: if (REBUILD.has(k)) { seq = null; paused = false; reset(); }
    }
  });

  // ───────────────────────── etichette ─────────────────────────
  const tag = (text, cls, pos, vis) => tags.add(text, cls, pos, vis);
  const E = () => state.exp;
  const objPos = () => (E() === 'cannon' || E() === 'escape' ? rig.ball.position : rig.sat.position);
  tag('Montagna di Newton', 'floor', (o) => { const th = theta() + LON0; o.set(CENTER.x + Math.cos(th) * RS * 1.01, CENTER.y, CENTER.z - Math.sin(th) * RS * 1.01); }, () => E() === 'cannon' && view !== 'mountain');
  tag('Satellite', '', (o) => o.copy(rig.sat.position), () => (E() === 'orbit' || E() === 'geo') && view !== 'sat');
  tag('Stazione a terra', 'floor', (o) => rig.station.getWorldPosition(o), () => E() === 'geo' && view !== 'sat');
  tag('Orbita geostazionaria', 'floor alt', (o) => { const r = GEO_R * (RS / EARTH.R); o.set(CENTER.x + r * 0.71, CENTER.y, CENTER.z + r * 0.71); }, () => E() === 'geo' && view !== 'sat');
  const perigee = tag('Perigeo', 'floor alt', (o) => toScene(apsis(1), o), () => E() === 'orbit' && sim.el.kind === 'elliptic' && view !== 'sat');
  tag('Apogeo', 'floor alt', (o) => toScene(apsis(-1), o), () => E() === 'orbit' && sim.el.kind === 'elliptic' && sim.el.ra < 14 * EARTH.R && view !== 'sat');
  tag('velocità', '', (o) => { const a = rig.arrows.v; o.copy(a.position).addScaledVector(V(0, 1, 0).applyQuaternion(a.quaternion), a.length); }, () => state.vectors && !narrow() && rig.arrows.v.visible && view !== 'above' && (E() === 'cannon' || E() === 'escape' || view === 'sat'));
  tag('gravità', '', (o) => { const a = rig.arrows.g; o.copy(a.position).addScaledVector(V(0, 1, 0).applyQuaternion(a.quaternion), a.length); }, () => state.vectors && !narrow() && rig.arrows.g.visible && rig.arrows.g.length > 0.05 && sim.alt > 0.15 * body().R && view !== 'above' && (E() === 'cannon' || E() === 'escape' || view === 'sat'));
  void perigee;
  const narrow = () => window.innerWidth <= 860;
  /** Pericentro (s = 1) o apocentro (s = −1) dell'orbita attuale, in metri. */
  function apsis(s) { const el = sim.el, n = Math.hypot(...el.ev) || 1, r = s > 0 ? el.rp : el.ra; return el.ev.map((q) => (s * q * r) / n); }

  // ───────────────────────── inquadrature ─────────────────────────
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
      let lo = 0.02, hi = 60;
      for (let k = 0; k < 36; k++) { const d = Math.sqrt(lo * hi); put(d); const b = bounds(); if (b.x1 - b.x0 <= rect.x1 - rect.x0 && b.y1 - b.y0 <= rect.y1 - rect.y0) hi = d; else lo = d; }
      dist = hi; put(dist);
      const b = bounds(), wpp = (2 * dist * Math.tan((camera.fov * DEG) / 2)) / Hh;
      right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1);
      target.addScaledVector(right, -(((rect.x0 + rect.x1) / 2) - (b.x0 + b.x1) / 2) * wpp).addScaledVector(up, (((rect.y0 + rect.y1) / 2) - (b.y0 + b.y1) / 2) * wpp);
    }
    put(dist);
    return { pos: cam.position.toArray(), target: target.toArray() };
  }
  /** Punti di un disco nel piano equatoriale (raggio r della scena) e del globo. */
  const disc = (r, n = 16) => { const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o.push(V(CENTER.x + r * Math.cos(a), CENTER.y, CENTER.z + r * Math.sin(a))); } o.push(V(CENTER.x, CENTER.y + RS, CENTER.z), V(CENTER.x, CENTER.y - RS, CENTER.z)); return o; };
  const ball = (p, r) => [V(r, 0, 0), V(-r, 0, 0), V(0, r, 0), V(0, -r, 0), V(0, 0, r), V(0, 0, -r)].map((d) => d.add(p));
  /** I punti da inquadrare: il globo e la traiettoria prevista, fino a una distanza massima. */
  function pathPts(cap) {
    const o = disc(RS * 1.15, 12), s = S();
    if (pred) for (let i = 0; i < pred.pts.length; i += Math.max(1, Math.floor(pred.pts.length / 80))) { const p = toScene(pred.pts[i]); if (p.distanceTo(CENTER) < cap) o.push(p); }
    if (E() === 'geo') o.push(...disc(Math.min(cap, (Math.hypot(...sim.r0) * s) * Math.max(1, Math.cos(state.inc * DEG))), 16));
    return o;
  }
  function viewPose(id) {
    const e = E(), launchDir = (phi) => V(Math.cos(phi), 0, -Math.sin(phi));
    if (id === 'above') return fitPose(V(0.02, 1, 0.16).normalize(), e === 'cannon' ? disc(RS * 2.1) : e === 'escape' ? disc(RS * 3.2) : pathPts(9));
    if (id === 'mountain') { const d = launchDir(PHI0), m = CENTER.clone().addScaledVector(d, RS); const east = V(-Math.sin(PHI0), 0, -Math.cos(PHI0)); m.addScaledVector(d, state.hc * 1e3 * S() * 0.45); return fitPose(d.clone().multiplyScalar(0.75).addScaledVector(east, -0.2).add(V(0, 0.62, 0)).normalize(), ball(m, Math.max(0.11, state.hc * 1e3 * S() * 3))); }
    if (id === 'surface') { const d = launchDir(PHI_UP), m = CENTER.clone().addScaledVector(d, RS * 1.25); return fitPose(V(0.2, 0.35, 1).normalize(), ball(m, RS * 0.55)); }
    if (id === 'sat') {
      const p = rig.sat.position.clone(), out = p.clone().sub(CENTER).normalize(), vv = V(...sim.v).normalize();
      return fitPose(out.multiplyScalar(0.55).addScaledVector(vv, -0.75).add(V(0, 0.45, 0)).normalize(), ball(p, 0.12));
    }
    if (e === 'cannon') return fitPose(V(0.12, 0.62, 1).normalize(), disc(RS * 1.75));
    if (e === 'escape') { const pts = [...disc(RS * 1.05, 12), CENTER.clone().addScaledVector(launchDir(PHI_UP), RS * RMAX.escape)]; return fitPose(V(0.05, 0.42, 1).normalize(), pts); }
    return fitPose(V(0.1, 0.55, 1).normalize(), pathPts(e === 'geo' ? 9 : 6.5));
  }
  let satPrev = null;
  function setView(id, instant = false) {
    view = id;
    placeObjects();
    const v = viewPose(id);
    satPrev = id === 'sat' ? rig.sat.position.clone() : null;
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
    const k = e.key.toLowerCase(), vs = VIEWS[state.exp];
    if (k === ' ') { e.preventDefault(); if (e.target instanceof HTMLButtonElement) e.target.blur(); seq = null; go(); } else if (k === 'p') togglePause();
    else if (k === 'r') { seq = null; paused = false; reset(); } else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k >= '1' && k <= String(vs.length)) setView(vs[Number(k) - 1][0]);
  });

  // ───────────────────────── la scena a ogni fotogramma ─────────────────────────
  const vdir = new THREE.Vector3(), ndir = new THREE.Vector3(), gdir = new THREE.Vector3();
  function placeObjects() {
    const e = E(), B = body(), th = theta(), p = toScene(sim.r, tmp);
    rig.setSpin(th);
    rig.setMountain(e === 'cannon', LON0, state.hc * 1e3 * S());
    rig.setStation(e === 'geo', LON0);
    const ballMode = e === 'cannon' || e === 'escape';
    vdir.set(...sim.v); ndir.set(...sim.n);
    if (vdir.lengthSq() < 1e-12) vdir.set(...sim.v0);
    rig.setBall(ballMode && !(e === 'cannon' && (phase === 'ready' || (phase === 'done' && result?.how === 'lap'))), p);
    rig.setSat(!ballMode, p, vdir, ndir);
    // i vettori
    const show = state.vectors && !(phase === 'done' && result?.how === 'crash'), sz = ballMode ? 0.012 : 0.045;
    rig.setArrow('v', show, tmp2.copy(p).addScaledVector(vdir.clone().normalize(), sz), vdir, (0.4 * Math.hypot(...sim.v)) / vEsc(B.GM, B.R));
    gdir.copy(CENTER).sub(p);
    const gl = 0.25 * (B.R / sim.dist) ** 2;
    rig.setArrow('g', show, tmp2.copy(p).addScaledVector(gdir.clone().normalize(), sz), gdir, gl);
    // il collegamento radio fra la stazione e il satellite, se il satellite è sopra l'orizzonte
    const bb = rig.beam.buf; bb.reset();
    if (e === 'geo') {
      const st = rig.station.getWorldPosition(tmp2), up = st.clone().sub(CENTER).normalize();
      if (p.clone().sub(st).dot(up) > 0) { col.set('#3ddba6'); bb.push(st.x + up.x * 0.03, st.y + up.y * 0.03, st.z + up.z * 0.03, p.x, p.y, p.z, col, 0, 0); }
    }
    bb.commit();
    rig.ring.line.visible = e === 'geo';
    rig.pred.line.visible = state.preview;
    rig.track.line.visible = e === 'geo';
  }

  // ───────────────────────── grafici ─────────────────────────
  function drawPlot() {
    plotDirty = false;
    const k = state.plotKind, e = E(), B = body(), c = cur.samples, dot = (x, y, color, extra = {}) => ({ x, y, color, r: 7, ring: '#ffffff', ...extra });
    const prev = records.filter((r) => r.exp === e && r.samples !== c && (e !== 'escape' || r.body === state.body) && r !== result).slice(-6);
    const faint = (hex) => `#${col.set(hex).lerp(BG, 0.4).getHexString()}`;
    if (k === 'vr') {
      const xr = (r) => r / B.R, Xmax = Math.min(RMAX[e], Math.max(e === 'cannon' ? 2.2 : 2, ...c.r.map(xr), ...prev.flatMap((r) => r.samples.r.map(xr))) * 1.04);
      const rs = Array.from({ length: 120 }, (_, i) => 1 + ((Xmax - 1) * i) / 119), vf = rs.map((x) => vEsc(B.GM, x * B.R) / 1e3);
      const series = [{ x: rs, y: vf, color: '#9aa1ab', width: 2.2, dash: [7, 6] }];
      if (e === 'cannon') series.push({ x: rs, y: rs.map((x) => vCirc(B.GM, x * B.R) / 1e3), color: '#7f9fd8', width: 2.2, dash: [3, 5] });
      for (const r of prev) series.push({ x: r.samples.r.map(xr), y: r.samples.v.map((v) => v / 1e3), color: faint(r.color), width: 2.2 });
      series.push({ x: c.r.map(xr), y: c.v.map((v) => v / 1e3), color: cur.color, width: 3.2 });
      const all = [...c.v, ...prev.flatMap((r) => r.samples.v)].map((v) => v / 1e3), Y1 = Math.max(vEsc(B.GM, B.R) / 1e3 * 1.08, ...all.map((v) => v * 1.08));
      ui.drawPlot({ series, points: [dot(sim.dist / B.R, sim.speed / 1e3, cur.color)], X0: 1, X1: Xmax, Y0: 0, Y1, xLabel: 'distanza dal centro (raggi)', yLabel: 'v (km/s)', legend: e === 'cannon' ? [['v di fuga', '#5d6570'], ['v orbitale', '#2c67dc']] : [['v di fuga', '#5d6570']] });
    } else if (k === 'ht') {
      const u = e === 'cannon' ? 60 : 3600, xs = c.t.map((t) => t / u), ys = c.r.map((r) => (r - B.R) / 1e3), series = [];
      for (const r of prev) series.push({ x: r.samples.t.map((t) => t / u), y: r.samples.r.map((q) => (q - B.R) / 1e3), color: faint(r.color), width: 2.2 });
      series.push({ x: xs, y: ys, color: cur.color, width: 3.2 });
      const allY = series.flatMap((s) => s.y), allX = series.flatMap((s) => s.x);
      ui.drawPlot({ series, points: [dot(sim.t / u, sim.alt / 1e3, cur.color)], X0: 0, X1: Math.max(e === 'cannon' ? 30 : 1, ...allX) * 1.04, Y0: 0, Y1: Math.max(500, ...allY) * 1.12, xLabel: e === 'cannon' ? 'tempo (min)' : 'tempo (h)', yLabel: 'quota (km)' });
    } else if (k === 'vt') {
      const xs = c.t.map((t) => t / 60), T = sim.el.T, X1 = Math.max(isFinite(T) ? T / 60 : 0, xs.at(-1) || 0, 30) * 1.04, ys = c.v.map((v) => v / 1e3);
      const lo = Math.min(...ys), hi = Math.max(...ys), span = Math.max(0.6, hi - lo);
      ui.drawPlot({ series: [{ x: xs, y: ys, color: cur.color, width: 3.2 }], points: [dot(sim.t / 60, sim.speed / 1e3, cur.color)], vlines: isFinite(T) && T / 60 < X1 ? [{ x: T / 60, color: 'rgba(42,47,54,0.35)' }] : [], X0: 0, X1, Y0: Math.max(0, lo - span * 0.3), Y1: hi + span * 0.45, xLabel: 'tempo (min)', yLabel: 'v (km/s)', legend: isFinite(T) ? [['un giro: linea tratteggiata', '#5d6570']] : [] });
    } else if (k === 'kepler') {
      const X = (a) => (a / 1e7) ** 3, Y = (T) => (T / 3600) ** 2, recs = records.filter((r) => (r.exp === 'orbit' || r.exp === 'geo') && r.T), xMax = Math.max(80, ...recs.map((r) => X(r.a) * 1.08));
      const line = { x: [0, xMax], y: [0, Y(period(EARTH.GM, Math.cbrt(xMax) * 1e7))], color: '#9aa1ab', width: 2.2, dash: [7, 6] };
      const pts = KNOWN.map((q) => dot(X(q.a), Y(period(EARTH.GM, q.a)), '#5d6570', { r: 6, label: q.name, ink: '#5d6570', below: q.key === 'geo' }));
      for (const r of recs) pts.push(dot(X(r.a), Y(r.T), r.color));
      ui.drawPlot({ series: [line], points: pts, X0: 0, X1: xMax, Y0: 0, Y1: line.y[1] * 1.08, xLabel: 'a³ (10¹² km³)', yLabel: 'T² (h²)', legend: [['T² = 4π² a³ / GM', '#5d6570']] });
    } else if (k === 'drift') {
      const xs = c.t.map((t) => t / 3600), ys = c.dl, m = Math.max(10, ...ys.map(Math.abs)) * 1.2;
      ui.drawPlot({ series: [{ x: xs, y: ys, color: '#e0472c', width: 3.2 }], points: [dot(xs.at(-1) || 0, ys.at(-1) || 0, '#e0472c')], vlines: [{ x: EARTH.day / 3600, color: 'rgba(42,47,54,0.35)' }], X0: 0, X1: Math.max(30, xs.at(-1) || 0) * 1.03, Y0: -m, Y1: m, xLabel: 'tempo (h)', yLabel: 'longitudine rispetto alla stazione (°)', legend: [] });
    } else {
      // la traccia a terra: si spezza dove la longitudine salta da +180° a −180°
      const xs = c.dl.map((d) => ((((d + 180) % 360) + 360) % 360) - 180), breaks = new Set();
      for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - xs[i - 1]) > 180) breaks.add(i);
      const wide = Math.max(...xs.map(Math.abs)) > 30 || state.inc > 45, X = wide ? 180 : Math.max(10, ...xs.map(Math.abs)) * 1.4, Yl = wide ? 90 : Math.max(10, ...c.lat.map(Math.abs)) * 1.3;
      ui.drawPlot({ series: [{ x: xs, y: c.lat, color: '#e0472c', width: 3, breaks }], points: [dot(0, 0, '#1f9e74', { label: 'stazione', ink: '#1f9e74', below: true }), dot(xs.at(-1) || 0, c.lat.at(-1) || 0, '#e0472c')], X0: -X, X1: X, Y0: -Yl, Y1: Yl, xLabel: 'longitudine (°)', yLabel: 'latitudine (°)' });
    }
  }

  // ───────────────────────── misure ─────────────────────────
  const KM = (m) => `${fmt.num(m / 1e3, 0)} <small>km</small>`, KMS = (v) => `${fmt.num(v / 1e3, 2)} <small>km/s</small>`;
  const MJ = (e) => `${fmt.num(e / 1e6, 1)} <small>MJ/kg</small>`;
  const GOTXT = { cannon: 'Spara', orbit: 'Lancia', geo: 'Lancia', escape: 'Lancia' };
  const FORM = { cannon: 'v_1 = √(GM / r)    v_f = √2 · v_1', orbit: 'T = 2π √(a³ / GM)', geo: 'r = ∛(GM T² / 4π²)', escape: 'v_f = √(2 GM / R)' };
  function verdict() {
    const el = sim.el, e = E(), r = result;
    if (phase === 'done' && r) {
      if (r.how === 'crash') return e === 'escape' ? 'ricade' : `ricade a ${fmt.num(r.range / 1e3, 0)} km`;
      if (r.how === 'escape') return 'sfugge';
      if (r.how === 'lap') return `${el.kind === 'circular' ? 'orbita circolare' : 'orbita ellittica'}`;
    }
    if (e === 'geo') { const T = el.T, d = 360 * (EARTH.day / T - 1); if (T < EARTH.day * 0.6) return `${fmt.num(EARTH.day / T, 1)} giri al giorno`; return Math.abs(d) < 0.5 && state.inc === 0 ? 'fermo sopra la stazione' : Math.abs(d) < 0.5 ? 'un otto sopra la stazione' : d > 0 ? 'scivola verso est' : 'scivola verso ovest'; }
    if (e === 'escape') return el.kind === 'parabolic' ? 'fuga al limite' : el.kind === 'hyperbolic' ? 'sfugge' : 'ricade';
    return el.kind === 'falls' ? 'ricade' : `traiettoria ${KIND[el.kind]}`;
  }
  function hud() {
    const e = E(), B = body(), el = sim.el, running = phase === 'run';
    ui.setButtons({ go: phase === 'ready' ? GOTXT[e] : 'Rilancia', lit: running && !paused, canGo: true, pause: paused ? 'Riprendi' : 'Pausa', canPause: paused || busy() });
    const radial = sim.r[0] * sim.v[0] + sim.r[1] * sim.v[1] + sim.r[2] * sim.v[2];
    ui.setStatus(paused ? 'in pausa' : phase === 'ready' ? 'pronto' : phase === 'done' ? (result.how === 'crash' ? 'a terra' : result.how === 'escape' ? 'sfuggito' : 'giro completo')
      : e === 'escape' || el.kind === 'falls' ? (radial >= 0 ? 'sale' : 'scende') : e === 'cannon' ? 'in volo' : 'in orbita', running && !paused);
    ui.setClock(KMS(sim.speed));
    ui.setSide(`tempo ${fmt.dur(sim.t)}`, `quota ${fmt.num(sim.alt / 1e3, 0)} km`);
    const r0 = Math.hypot(...sim.r0), U = -B.GM / sim.dist, K = sim.speed ** 2 / 2, E0 = el.E;
    const scale = Math.max(B.GM / r0, (Math.hypot(...sim.v0) ** 2) / 2, Math.abs(E0)) * 1.1;
    let note = '';
    if (e === 'cannon') note = `v_1 ${fmt.num(v1At(state.hc), 2)} · v_f ${fmt.num(vfAt(state.hc), 2)} km/s`;
    else if (e === 'orbit') note = state.areas && isFinite(el.T) && el.kind !== 'falls' ? `un settore: ${fmt.dur(el.T / 12)}` : `a = ${isFinite(el.a) && el.a > 0 ? fmt.num(el.a / 1e3, 0) : '∞'} km`;
    else if (e === 'geo') note = `giorno: ${fmt.dur(EARTH.day)}`;
    else note = B.name;
    const res = e === 'cannon' ? verdict()
      : e === 'orbit' ? (isFinite(el.T) && el.kind !== 'falls' ? `T = ${fmt.dur(el.T)}` : verdict())
        : e === 'geo' ? `T = ${fmt.dur(el.T)}` : `v_f = ${fmt.num(vEsc(B.GM, B.R) / 1e3, 2)} km/s`;
    ui.drawEnergy({ formula: FORM[e], result: res, note, K, U, E: K + U, scale, any: true, eColor: KCOL[el.kind] });
    const kind = verdict();
    if (e === 'cannon') {
      ui.setMetrics([
        { k: 'Velocità', v: KMS(sim.speed), s: `al lancio ${fmt.num(state.vc, 2)} km/s` },
        { k: 'Quota', v: KM(sim.alt), s: `massima ${fmt.num((sim.rMaxSeen - B.R) / 1e3, 0)} km` },
        { k: 'Velocità orbitale', v: `${fmt.num(v1At(state.hc), 2)} <small>km/s</small>`, s: 'v<sub>1</sub> = √(GM/r)' },
        { k: 'Velocità di fuga', v: `${fmt.num(vfAt(state.hc), 2)} <small>km/s</small>`, s: 'v<sub>f</sub> = √2 · v<sub>1</sub>' },
        { k: 'Traiettoria', p: 2, v: KIND[el.kind], s: phase === 'done' ? kind : el.kind === 'falls' ? 'tocca terra' : isFinite(el.T) ? `un giro in ${fmt.dur(el.T)}` : 'non torna più' },
      ]);
    } else if (e === 'orbit') {
      const vp = el.h / Math.max(el.rp, 1), va = isFinite(el.ra) ? el.h / el.ra : null;
      ui.setMetrics([
        { k: 'Velocità', v: KMS(sim.speed), s: va ? `da ${fmt.num(va / 1e3, 2)} a ${fmt.num(vp / 1e3, 2)}` : `al lancio ${fmt.num(Math.hypot(...sim.v0) / 1e3, 2)}` },
        { k: 'Quota', v: KM(sim.alt), s: isFinite(el.ra) && el.kind !== 'falls' ? `da ${fmt.num((el.rp - B.R) / 1e3, 0)} a ${fmt.num((el.ra - B.R) / 1e3, 0)} km` : KIND[el.kind] },
        { k: 'Periodo', v: isFinite(el.T) && el.kind !== 'falls' ? fmt.dur(el.T) : '—', s: sim.tLap ? `misurato ${fmt.dur(sim.tLap)}` : isFinite(el.T) ? 'dopo un giro' : 'non torna' },
        { k: 'Eccentricità', v: fmt.num(el.e, 3), s: el.kind === 'circular' ? 'orbita circolare' : `orbita ${KIND[el.kind]}` },
        { k: 'Energia', p: 2, v: MJ(el.E), s: el.E < 0 ? 'negativa: legato' : 'positiva: sfugge' },
      ]);
    } else if (e === 'geo') {
      const d = 360 * (EARTH.day / el.T - 1), sp = subPoint(sim.r, theta());
      const drift = result?.drift ?? null;
      ui.setMetrics([
        { k: 'Quota', v: KM(state.hg * 1e3), s: `raggio ${fmt.num((B.R + state.hg * 1e3) / 1e3, 0)} km` },
        { k: 'Velocità', v: KMS(sim.speed), s: 'orbita circolare' },
        { k: 'Periodo', v: fmt.dur(el.T), s: `la Terra: ${fmt.dur(EARTH.day)}` },
        el.T < EARTH.day * 0.6
          ? { k: 'Giri al giorno', v: fmt.num(EARTH.day / el.T, 2), s: `traccia: ${fmt.num((360 * el.T) / EARTH.day, 1)}° a giro` }
          : { k: 'Deriva', v: `${fmt.num(drift ?? d, 1)}<small>° al giorno</small>`, s: drift !== null ? 'misurata in un giorno' : Math.abs(d) < 0.5 ? 'ferma' : d > 0 ? 'verso est' : 'verso ovest' },
        { k: 'Latitudine', p: 2, v: `${fmt.num(sp.lat, 1)}<small>°</small>`, s: `inclinazione ${fmt.num(state.inc, 0)}°` },
      ]);
    } else {
      const par = el.kind === 'parabolic', ap = par ? Infinity : apex(B, Math.hypot(...sim.v0));
      ui.setMetrics([
        { k: 'Velocità', v: KMS(sim.speed), s: `al lancio ${fmt.num(Math.hypot(...sim.v0) / 1e3, 2)} km/s` },
        { k: 'Quota', v: KM(sim.alt), s: `raggio ${fmt.num(B.R / 1e3, 0)} km` },
        { k: 'Velocità di fuga', v: KMS(vEsc(B.GM, B.R)), s: `da ${{ earth: 'Terra', moon: 'Luna', mars: 'Marte', jupiter: 'Giove' }[state.body]}` },
        { k: 'Quota massima', v: isFinite(ap) ? KM(ap) : '∞', s: isFinite(ap) ? 'prevista dall\'energia' : 'non si ferma più' },
        { k: 'Energia', p: 2, v: par ? `0,0 <small>MJ/kg</small>` : MJ(el.E), s: par ? 'zero: sfugge appena' : el.E < 0 ? 'negativa: ricade' : 'positiva: sfugge' },
      ]);
    }
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0;
  const axis = new THREE.Vector3(0, 1, 0);
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    if (!paused) { stepSeq(dt); advance(dt); }
    if (pendingView) { setView(pendingView); pendingView = null; }
    placeObjects();
    drawFan();
    stage.outlined = !state.outline ? [] : [E() === 'cannon' || E() === 'escape' ? rig.ball : rig.sat];
    stage.update(dt);
    // la telecamera segue il satellite, oppure gira con la Terra
    const th = theta();
    if (view === 'sat' && satPrev) {
      const d = rig.sat.position.clone().sub(satPrev); camera.position.add(d); stage.controls.target.add(d); satPrev.copy(rig.sat.position);
      if (stage._tween) for (const p of [stage._tween.p0, stage._tween.p1, stage._tween.q0, stage._tween.q1]) p.add(d);
    }
    else if (state.follow && E() === 'geo' && th !== lastTheta) {
      const q = new THREE.Quaternion().setFromAxisAngle(axis, th - lastTheta);
      for (const p of [camera.position, stage.controls.target]) p.sub(CENTER).applyQuaternion(q).add(CENTER);
      if (stage._tween) for (const p of [stage._tween.p1, stage._tween.q1]) p.sub(CENTER).applyQuaternion(q).add(CENTER);
    }
    lastTheta = th;
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.1) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); if (plotDirty) drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  rig.setBody('earth');
  reset(false);
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  await rig.ready;
  window.lab = { state, ui, stage, rig, THREE, plotView, setView, go, sim: () => sim, phase: () => phase, seq: () => seq, result: () => result, records: () => records.map((r) => ({ exp: r.exp, how: r.how, kind: r.kind, T: r.T, a: r.a, drift: r.drift, rMax: r.rMax, range: r.range })), view: () => view };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
