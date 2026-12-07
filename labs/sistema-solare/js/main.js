// main.js — Il sistema solare
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { SUN, BODIES, BY, AU, DAY, YEAR, C_KM, GM_SUN, jdOf, dateOf, elementsAt, stateAt, orbitPoint, pointAtM, keplerE, emptyFocus, centerOf, normalOf, orbitFacts, nextPerihelion, len } from './solar.js';
import { Rig, Y0, U, radial, toScene } from './rig.js';
import { createUI, fmt } from './ui.js';

const DEG = Math.PI / 180;
const SPACE = { horizon: '#0b0d12', zenith: '#020306', floor: '#0c0d11', grid: '#9aa6bb' };
const BASE = { exp: 'system', scale: 'lin', trueSize: false, extras: true, sel: 'earth', strings: true, sectors: true, speed: 30, vectors: false, orbits: true, plotKind: 'r' };
const EXP = { system: { vectors: false }, k1: { vectors: false, strings: true }, k2: { vectors: true, sectors: true }, k3: { vectors: false, speed: 365.25 } };
const state = { ...BASE, outline: false, labels: true, quality: 'low' };
const SPEEDS = [1, 7, 30, 100, 365.25, 3652.5];
const SPEED_TXT = { 1: '1 giorno', 7: '1 settimana', 30: '1 mese', 100: '100 giorni', 365.25: '1 anno', 3652.5: '10 anni' };
// esperimenti classici: [id, testo, descrizione, impostazioni, inquadratura, data]
const PRESETS = [
  ['oggi', 'Il sistema solare oggi', 'I pianeti dove sono oggi, con le distanze in proporzione: l\'unità astronomica, la distanza della Terra dal Sole, vale 15 cm. I pianeti interni si stringono attorno al Sole, Nettuno è a 30 unità', { exp: 'system', scale: 'lin', sel: 'earth', speed: 30, plotKind: 'r' }, 'overview', 'now'],
  ['log', 'Tutto in un colpo d\'occhio', 'Le distanze in scala logaritmica: ogni passo uguale moltiplica la distanza per lo stesso numero. Mercurio a 0,4 unità astronomiche e Nettuno a 30 stanno nella stessa inquadratura', { exp: 'system', scale: 'log', sel: 'jupiter', speed: 100, plotKind: 'r' }, 'overview', 'now'],
  ['vuoto', 'Quanto è vuoto', 'Il Sole e i pianeti con le grandezze vere, nella stessa scala delle distanze: il Sole è una pallina di un millimetro e mezzo, la Terra, a 15 cm, un granello di polvere di 13 millesimi di millimetro', { exp: 'system', scale: 'lin', trueSize: true, sel: 'earth', speed: 30, plotKind: 'r' }, 'inner', 'now'],
  ['mercurio', 'L\'ellisse di Mercurio', 'L\'orbita più eccentrica fra i pianeti, e = 0,21: il Sole non sta al centro ma in un fuoco. Il filo teso fra i due fuochi e il pianeta ha sempre la stessa lunghezza, 2a: è la prima legge di Keplero', { exp: 'k1', sel: 'mercury', strings: true, plotKind: 'strings' }, 'above', 'now'],
  ['halley', 'La cometa di Halley', 'Un\'ellisse lunghissima, e = 0,967: 75 anni per un giro. Oltre Nettuno va a meno di 1 km/s, al perielio, più vicino al Sole di Venere, a 55 km/s. I dodici settori, percorsi in tempi uguali, hanno la stessa area', { exp: 'k2', sel: 'halley', sectors: true, vectors: true, plotKind: 'v' }, 'above', 'now'],
  ['terra', 'La Terra a gennaio e a luglio', 'Ai primi di gennaio la Terra passa al perielio, a 147 milioni di km dal Sole, e corre a 30,3 km/s; ai primi di luglio è all\'afelio, a 152 milioni di km, e va a 29,3 km/s. Le stagioni non dipendono da questo: dipendono dall\'asse inclinato', { exp: 'k2', sel: 'earth', sectors: true, vectors: true, plotKind: 'v' }, 'above', '2027-01-03T12:00:00Z'],
  ['terza', 'La terza legge', 'Il quadrato del periodo diviso il cubo del semiasse: in anni e unità astronomiche fa 1 per tutti, da Mercurio alla cometa. In scala logaritmica i punti stanno su una retta di pendenza 3/2', { exp: 'k3', scale: 'log', sel: 'jupiter', speed: 365.25, plotKind: 'k3' }, 'overview', 'now'],
  ['plutone', 'Plutone più vicino di Nettuno', 'Dal 1979 al 1999 Plutone è stato più vicino al Sole di Nettuno. Le orbite però non si toccano: quella di Plutone è inclinata di 17° e i due corpi restano sempre lontani più di 17 unità astronomiche', { exp: 'system', scale: 'lin', extras: true, sel: 'pluto', speed: 365.25, plotKind: 'r' }, 'outer', '1989-09-05T12:00:00Z'],
];
const VIEWS = {
  system: [['overview', 'Panoramica'], ['inner', 'Pianeti interni'], ['outer', 'Di lato'], ['follow', 'Segui il corpo scelto']],
  k1: [['orbit', 'L\'orbita'], ['above', 'Di fronte all\'orbita'], ['follow', 'Segui il corpo']],
  k2: [['orbit', 'L\'orbita'], ['above', 'Di fronte all\'orbita'], ['follow', 'Segui il corpo']],
  k3: [['overview', 'Panoramica'], ['inner', 'Pianeti interni'], ['outer', 'Di lato'], ['follow', 'Segui il corpo scelto']],
};
const KINDS = {
  system: [['r', 'Distanza', 'La distanza dal Sole durante un giro, dall\'ultimo perielio'], ['v', 'Velocità', 'La velocità durante un giro'], ['k3', 'T e a', 'Il periodo in funzione del semiasse, in scala logaritmica']],
  k1: [['strings', 'r₁ + r₂', 'Le distanze dai due fuochi durante un giro, e la loro somma'], ['r', 'Distanza', 'La distanza dal Sole durante un giro']],
  k2: [['v', 'Velocità', 'La velocità durante un giro, con i dodici settori'], ['areas', 'Aree', 'L\'area dei dodici settori percorsi in tempi uguali']],
  k3: [['k3', 'T e a', 'Il periodo in funzione del semiasse, in scala logaritmica'], ['ratio', 'T² / a³', 'Il quadrato del periodo diviso il cubo del semiasse, per ogni corpo']],
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const RE = 6378.1, ME = 5.9722e24;
const FAN = [new THREE.Color('#ff6a4d'), new THREE.Color('#4f8dff')];

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { keyPosition: [-5.6, 13.6, 5.8], keyTarget: [0.5, 0, 0], fog: [45, 140] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  // lo spazio: cielo e pavimento quasi neri, la griglia chiara; la luce viene dal Sole
  stage.setPalette(SPACE.horizon, SPACE.zenith, SPACE.floor);
  stage.setGrid(SPACE.grid, 1.4);
  Object.assign(stage._base, { env: 0.07, key: 0, fill: 0 });
  stage.setAmbient(1);
  stage.key.castShadow = false;
  camera.near = 0.002; camera.far = 160;
  stage.controls.maxDistance = 45; stage.controls.minDistance = 0.003;
  stage.controls.maxPolarAngle = Math.PI / 2 + 0.25;
  const rig = new Rig(stage.renderer);
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));

  // ───────────────────────── tempo e scala ─────────────────────────
  let jd = jdOf(new Date()), paused = false, kBlend = 0, view = 'overview', followPrev = null, pendingView = null, plotDirty = true;
  const focus = () => state.exp === 'k1' || state.exp === 'k2';
  const kTarget = () => (focus() ? 0 : state.scale === 'log' ? 1 : 0);
  const kNow = () => { const t = kBlend; return t * t * (3 - 2 * t); };
  const trueSz = () => state.trueSize && !focus() && state.scale === 'lin';
  const selBody = () => BY[state.sel];
  const shown = (b) => (b === SUN ? true : focus() ? b.key === state.sel : state.extras || !b.extra);
  /** Velocità che fa fare un giro in una decina di secondi al corpo scelto. */
  function fitSpeed() {
    const b = selBody(); if (b === SUN) return;
    const T = orbitFacts(b, jd).T, want = T / 12;
    state.speed = SPEEDS.reduce((a, s) => (Math.abs(Math.log(s / want)) < Math.abs(Math.log(a / want)) ? s : a), SPEEDS[0]);
  }

  // ───────────────────────── le orbite ─────────────────────────
  const cache = {};
  /** I punti dell'orbita (UA), ricalcolati ogni dieci anni di tempo simulato. */
  function orbitAU(b) {
    let c = cache[b.key];
    if (c && Math.abs(c.jd - jd) < 3650) return c;
    const el = elementsAt(b, jd), pts = [], n = el.e > 0.3 ? 1100 : 360;
    for (let i = 0; i <= n; i++) {
      let E;
      if (el.e > 0.3) { const nu = -Math.PI + (2 * Math.PI * i) / n; E = 2 * Math.atan(Math.sqrt((1 - el.e) / (1 + el.e)) * Math.tan(nu / 2)); if (i === n) E = Math.PI; } else E = (2 * Math.PI * i) / n;
      pts.push(orbitPoint(el, E));
    }
    c = cache[b.key] = { jd, el, pts };
    orbitsDirty = true; fanKey = '';
    return c;
  }
  let orbitsDirty = true, lastK = -1;
  const col = new THREE.Color(), DARK = new THREE.Color(SPACE.horizon), tA = new THREE.Vector3(), tB = new THREE.Vector3();
  /** dashed: unità del tratteggio per metro della scena (0: linea continua). */
  function pushOrbit(buf, pts, k, color, dashed = 0) {
    let d = 0;
    toScene(pts[0], k, tA);
    for (let i = 1; i < pts.length; i++) { toScene(pts[i], k, tB); const l = tA.distanceTo(tB); buf.push(tA.x, tA.y, tA.z, tB.x, tB.y, tB.z, color, d * dashed, (d + l) * dashed); d += l; tA.copy(tB); }
  }
  function rebuildOrbits() {
    const k = kNow(), o = rig.orbits.buf, h = rig.hi.buf; o.reset(); h.reset();
    if (state.orbits || focus()) {
      for (const b of BODIES) {
        if (!shown(b)) continue;
        const c = orbitAU(b);
        if (b.key === state.sel) pushOrbit(h, c.pts, k, col.set(b.color));
        else pushOrbit(o, c.pts, k, col.set(b.color).lerp(DARK, 0.4));
      }
    }
    o.commit(); h.commit();
    orbitsDirty = false; lastK = k;
  }

  // ───────────────────────── posizioni, grandezze, rotazioni ─────────────────────────
  const pos = {}, rad = {}, st = {};
  for (const b of [SUN, ...BODIES]) { pos[b.key] = new THREE.Vector3(0, Y0, 0); rad[b.key] = 0.01; }
  const rel = (b) => (b.key === 'halley' ? 0.3 : Math.min(3.4, Math.max(0.42, Math.sqrt(b.R / RE))));
  /** Il raggio di base (m della scena), prima del minimo in pixel. */
  function baseRadius(b, k) {
    if (trueSz()) return (b.R / AU) * U;
    if (focus()) {
      const f = orbitFacts(selBody(), jd), as = f.a * U, qs = f.q * U;
      const sun = Math.max(0.0015, Math.min(0.02, 0.12 * qs));
      return b === SUN ? sun : Math.min(0.035 * as, 0.3 * qs, (b.key === 'halley' ? 0.45 : 0.8) * sun);
    }
    const lin = b === SUN ? 0.014 : 0.0032 * rel(b), lg = b === SUN ? 0.2 : 0.034 * rel(b);
    return lin + (lg - lin) * k;
  }
  const pxWorld = (p) => (camera.position.distanceTo(p) * 2 * Math.tan((camera.fov * DEG) / 2)) / Math.max(1, window.innerHeight);
  const spins = {};
  function placeAll(dJd, dt) {
    const k = kNow();
    for (const b of BODIES) {
      const o = rig.bodies[b.key], on = shown(b);
      o.g.visible = on;
      st[b.key] = stateAt(b, jd);
      toScene(st[b.key].p, k, pos[b.key]);
      if (!on) { if (b.key === 'halley') rig.setTails(false); continue; }
      const floor = trueSz() ? 0.9 : b.key === state.sel ? 4.2 : 3.2;
      rad[b.key] = Math.max(baseRadius(b, k), pxWorld(pos[b.key]) * floor);
      // la rotazione: vera, ma non più di un terzo di giro al secondo (altrimenti sembrerebbe ferma o all'indietro)
      const rate = (2 * Math.PI * 24) / b.rot, d = rate * dJd, cap = dt * 2.1;
      spins[b.key] = (spins[b.key] || 0) + Math.max(-cap, Math.min(cap, d));
      rig.placeBody(b.key, pos[b.key], rad[b.key], spins[b.key]);
    }
    // il Sole
    rad.sun = Math.max(baseRadius(SUN, k), pxWorld(pos.sun) * (trueSz() ? 1.2 : 4));
    spins.sun = (spins.sun || 0) + Math.max(-dt * 2.1, Math.min(dt * 2.1, ((2 * Math.PI * 24) / SUN.rot) * dJd));
    rig.placeSun(rad.sun, spins.sun, focus() ? 3.2 : 7.5);
    // le code della cometa: compaiono entro 5 UA dal Sole
    if (shown(BY.halley)) {
      const s = st.halley, r = s.r, p = pos.halley, anti = p.clone().sub(pos.sun).normalize();
      const back = toScene([s.p[0] + s.v[0], s.p[1] + s.v[1], s.p[2] + s.v[2]], k, tA).sub(p).normalize().negate();
      const d = radial(r, k), L = d * 0.6 * Math.min(1, (1.3 / r) ** 2) * Math.max(0, Math.min(1, (5 - r) / 2));
      rig.setTails(L > 1e-4, p, anti, back, L, Math.max(L * 0.09, rad.halley * 0.8));
    }
  }

  // ───────────────────────── prima e seconda legge: fuochi, fili, settori ─────────────────────────
  let fanKey = '', curSector = 0;
  /** Area dei dodici settori (UA²), dal poligono fitto nel piano dell'orbita. */
  function sectorAreas(el) {
    const out = [];
    for (let i = 0; i < 12; i++) {
      let A = 0, prev = null;
      for (let j = 0; j <= 80; j++) {
        const E = keplerE(((i + j / 80) * 2 * Math.PI) / 12, el.e), x = el.a * (Math.cos(E) - el.e), y = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E);
        if (prev) A += 0.5 * (prev[0] * y - prev[1] * x);
        prev = [x, y];
      }
      out.push(A);
    }
    return out;
  }
  const mAt = (el) => ((el.M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  function placeKepler() {
    const b = selBody(), e = state.exp, ok = b !== SUN;
    const k1 = e === 'k1' && ok, k2 = e === 'k2' && ok;
    const ab = rig.axes.buf, sb = rig.strings.buf; ab.reset(); sb.reset();
    rig.focus2.visible = rig.center.visible = k1;
    if (k1 || k2) {
      const el = orbitAU(b).el, k = kNow(), dash = 50 / (2 * el.a * U);
      // l'asse maggiore (dal perielio all'afelio) e, nella prima legge, l'asse minore
      pushOrbit(ab, [orbitPoint(el, 0), orbitPoint(el, Math.PI)], k, col.set('#9aa6bb'), dash);
      if (k1) {
        pushOrbit(ab, [orbitPoint(el, Math.PI / 2), orbitPoint(el, -Math.PI / 2)], k, col.set('#6f7a8c'), dash);
        const f2 = toScene(emptyFocus(el), k), c = toScene(centerOf(el), k);
        rig.focus2.position.copy(f2); rig.focus2.scale.setScalar(Math.max(rad[b.key] * 0.45, pxWorld(f2) * 3.2));
        rig.center.position.copy(c); rig.center.scale.setScalar(pxWorld(c) * 2.2);
        if (state.strings) {
          const p = pos[b.key];
          sb.push(pos.sun.x, pos.sun.y, pos.sun.z, p.x, p.y, p.z, col.set('#ffd27a'), 0, 0);
          sb.push(f2.x, f2.y, f2.z, p.x, p.y, p.z, col.set('#8fe0ea'), 0, 0);
        }
      }
    }
    ab.commit(); sb.commit();
    // i settori della seconda legge
    if (k2 && state.sectors) {
      const el = orbitAU(b).el, M = mAt(st[b.key].el);
      curSector = Math.min(11, Math.floor(M / ((2 * Math.PI) / 12)));
      const key = `${b.key}|${curSector}|${cache[b.key].jd}`;
      if (key !== fanKey) {
        fanKey = key;
        const tris = [], k = kNow(), sun = pos.sun.clone();
        for (let i = 0; i < 12; i++) {
          const c = FAN[i % 2].clone(); if (i === curSector) c.lerp(new THREE.Color('#ffffff'), 0.35); else c.multiplyScalar(0.8);
          let prev = null;
          for (let j = 0; j <= 30; j++) {
            const p = toScene(pointAtM(el, ((i + j / 30) * 2 * Math.PI) / 12), k);
            if (prev) tris.push([sun, prev, p, c]);
            prev = p;
          }
        }
        rig.setFan(tris);
      }
    } else if (fanKey !== 'off') { fanKey = 'off'; rig.setFan([]); }
  }

  // ───────────────────────── i vettori ─────────────────────────
  function placeArrows() {
    const b = selBody(), on = state.vectors && b !== SUN && shown(b);
    if (!on) { rig.setArrow('v', false); rig.setArrow('F', false); return; }
    const s = st[b.key], f = orbitFacts(b, jd), k = kNow(), p = pos[b.key], d = radial(s.r, k), h = f.T / 4000;
    const vdir = toScene([s.p[0] + s.v[0] * h, s.p[1] + s.v[1] * h, s.p[2] + s.v[2] * h], k, tA).sub(p).normalize();
    const speed = (len(s.v) * AU) / DAY, Lv = 0.32 * d * (speed / f.vMean);
    const gdir = pos.sun.clone().sub(p).normalize(), LF = Math.min(0.85 * d, 0.25 * d * (f.a / s.r) ** 2);
    const head = pxWorld(p) * 11, off = rad[b.key] * 1.15;
    rig.setArrow('v', true, p.clone().addScaledVector(vdir, off), vdir, Lv, head);
    rig.setArrow('F', true, p.clone().addScaledVector(gdir, off), gdir, LF, head);
  }

  // ───────────────────────── interfaccia ─────────────────────────
  const ui = createUI(state, { presets: PRESETS, views: () => VIEWS[state.exp], kinds: () => KINDS[state.exp], bodies: BODIES }, (k, arg) => {
    switch (k) {
      case 'preset': {
        const p = PRESETS.find((x) => x[0] === arg);
        Object.assign(state, BASE, EXP[p[3].exp], p[3]);
        if (p[5] === 'now') jd = jdOf(new Date()); else if (p[5]) jd = jdOf(new Date(p[5]));
        if (focus()) fitSpeed();
        paused = false; kBlend = kTarget(); orbitsDirty = true; fanKey = '';
        ui.refresh(); ui.sync(); plotDirty = true;
        pendingView = p[4];
        break;
      }
      case 'exp':
        if (focus() && state.sel === 'sun') state.sel = 'earth';
        Object.assign(state, EXP[state.exp]);
        if (focus()) fitSpeed();
        orbitsDirty = true; fanKey = ''; ui.refresh(); ui.sync(); plotDirty = true;
        setView(VIEWS[state.exp][0][0]);
        break;
      case 'sel': select(state.sel, true); break;
      case 'scale': ui.sync(); setView(view === 'follow' ? 'follow' : view); break;
      case 'trueSize': case 'extras': case 'orbits': orbitsDirty = true; ui.sync(); break;
      case 'view': setView(arg); break;
      case 'go': paused = !paused; break;
      case 'reset': jd = jdOf(new Date()); orbitsDirty = true; plotDirty = true; break;
      case 'peri': if (selBody() !== SUN) { jd = nextPerihelion(selBody(), jd) + 1e-6; plotDirty = true; } break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      case 'strings': case 'sectors': fanKey = ''; break;
      default: break;
    }
  });
  function select(key, fromPanel = false) {
    if (focus() && key === 'sun') return;
    state.sel = key; ui.refresh('sel');
    orbitsDirty = true; fanKey = ''; plotDirty = true;
    if (focus()) { fitSpeed(); ui.refresh('speed'); setView(view); } else if (view === 'follow') setView('follow');
    void fromPanel;
  }

  // ───────────────────────── etichette ─────────────────────────
  const narrow = () => window.innerWidth <= 860;
  const tagOf = {}, showTag = new Set();
  for (const b of [SUN, ...BODIES]) {
    const t = tags.add(b.name, 'pick', (o) => o.copy(pos[b.key]).add(V(0, rad[b.key] * (b.key === 'saturn' ? 0.9 : 1), 0)), () => showTag.has(b.key));
    t.span.addEventListener('click', () => select(b.key));
    tagOf[b.key] = t;
  }
  const kTag = (text, f, vis) => tags.add(text, 'floor alt', f, vis);
  const apsis = (s) => { const el = orbitAU(selBody()).el; return toScene(orbitPoint(el, s > 0 ? 0 : Math.PI), kNow()); };
  kTag('Perielio', (o) => o.copy(apsis(1)), () => focus() && selBody() !== SUN);
  kTag('Afelio', (o) => o.copy(apsis(-1)), () => focus() && selBody() !== SUN);
  kTag('Secondo fuoco', (o) => o.copy(rig.focus2.position), () => state.exp === 'k1' && rig.focus2.visible);
  tags.add('velocità', '', (o) => { const a = rig.arrows.v; o.copy(a.position).addScaledVector(V(0, 1, 0).applyQuaternion(a.quaternion), a.length); }, () => rig.arrows.v.visible && !narrow());
  tags.add('gravità', '', (o) => { const a = rig.arrows.F; o.copy(a.position).addScaledVector(V(0, 1, 0).applyQuaternion(a.quaternion), a.length * 0.6); }, () => rig.arrows.F.visible && !narrow() && rig.arrows.F.length > 0.03);
  /** Etichette senza sovrapposizioni: prima il corpo scelto, poi il Sole, poi i corpi più grandi. */
  const ORDER = [SUN, ...BODIES.slice().sort((a, b) => b.R - a.R)];
  const sp = new THREE.Vector3();
  function declutter() {
    showTag.clear();
    const W = window.innerWidth, H = window.innerHeight, taken = [];
    const list = [BY[state.sel], ...ORDER.filter((b) => b.key !== state.sel)];
    for (const b of list) {
      if (!shown(b)) continue;
      sp.copy(pos[b.key]).project(camera);
      if (sp.z > 1) continue;
      const x = (sp.x * 0.5 + 0.5) * W, y = (-sp.y * 0.5 + 0.5) * H;
      if (taken.some(([a, c]) => Math.abs(a - x) < 64 && Math.abs(c - y) < 26)) continue;
      taken.push([x, y]); showTag.add(b.key);
    }
    for (const [k, t] of Object.entries(tagOf)) t.el.classList.toggle('floor', k === state.sel);
  }

  // ───────────────────────── scelta con un clic sulla scena ─────────────────────────
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; stage.cancelTween(); }, { capture: true });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const W = window.innerWidth, H = window.innerHeight;
    let best = null, bd = Infinity;
    for (const b of [SUN, ...BODIES]) {
      if (!shown(b)) continue;
      sp.copy(pos[b.key]).project(camera); if (sp.z > 1) continue;
      const x = (sp.x * 0.5 + 0.5) * W, y = (-sp.y * 0.5 + 0.5) * H, rpx = rad[b.key] / pxWorld(pos[b.key]);
      const d = Math.hypot(x - e.clientX, y - e.clientY);
      if (d < Math.max(16, rpx * (b.key === 'saturn' ? 2.3 : 1) + 6) && d - rpx < bd) { bd = d - rpx; best = b; }
    }
    if (best) select(best.key);
  });

  // ───────────────────────── inquadrature ─────────────────────────
  function freeRect() {
    const Wd = window.innerWidth, Hh = window.innerHeight, m = 22;
    const live = document.getElementById('live').getBoundingClientRect(), lay = ui.layout();
    if (Wd <= 860) return { x0: m, x1: Wd - m, y0: 96, y1: (live.height ? live.top : Hh) - m };
    return { x0: lay.left + m + 20, x1: (live.height ? live.left : Wd) - m - 20, y0: 84, y1: lay.metricsTop - m };
  }
  function fitPose(dirv, pts, pad = 0) {
    const cam = camera.clone(), rect = freeRect();
    rect.x0 += pad; rect.x1 -= pad; rect.y0 += pad * 1.4; rect.y1 -= pad * 0.6;
    const Wd = window.innerWidth, Hh = window.innerHeight;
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
      let lo = 0.004, hi = 80;
      for (let k = 0; k < 40; k++) { const d = Math.sqrt(lo * hi); put(d); const b = bounds(); if (b.x1 - b.x0 <= rect.x1 - rect.x0 && b.y1 - b.y0 <= rect.y1 - rect.y0) hi = d; else lo = d; }
      dist = hi; put(dist);
      const b = bounds(), wpp = (2 * dist * Math.tan((camera.fov * DEG) / 2)) / Hh;
      right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1);
      target.addScaledVector(right, -(((rect.x0 + rect.x1) / 2) - (b.x0 + b.x1) / 2) * wpp).addScaledVector(up, (((rect.y0 + rect.y1) / 2) - (b.y0 + b.y1) / 2) * wpp);
    }
    put(dist);
    return { pos: cam.position.toArray(), target: target.toArray() };
  }
  const ball = (p, r) => [V(r, 0, 0), V(-r, 0, 0), V(0, r, 0), V(0, -r, 0), V(0, 0, r), V(0, 0, -r)].map((d) => d.add(p));
  /** I punti delle orbite indicate, nella scala k. */
  function orbitPts(list, k, step = 12) {
    const o = [];
    for (const b of list) { const c = orbitAU(b); for (let i = 0; i < c.pts.length; i += step) o.push(toScene(c.pts[i], k)); }
    return o;
  }
  /** La normale al piano dell'orbita del corpo scelto, nella scena, rivolta verso l'alto. */
  function sceneNormal(b) { const n = normalOf(orbitAU(b).el), v = V(n[0], n[2], -n[1]).normalize(); return v.y < 0 ? v.negate() : v; }
  function viewPose(id) {
    const k = kTarget(), b = selBody(), planets = BODIES.filter((q) => !q.extra);
    if (id === 'follow') {
      const p = toScene(stateAt(b === SUN ? BY.earth : b, jd).p, k), q = b === SUN ? pos.sun.clone() : p;
      const r = b === SUN ? baseRadius(SUN, k) : baseRadius(b, k), out = q.clone().sub(pos.sun); out.y = 0;
      const dir = (out.lengthSq() > 1e-9 ? out.normalize() : V(1, 0, 0)).multiplyScalar(0.55).add(V(0.35, 0.5, 0.75)).normalize();
      return fitPose(dir, ball(q, Math.max(r * (b.key === 'saturn' ? 7 : 4.5), trueSz() ? 2e-4 : 0.004)));
    }
    if (focus()) {
      const pts = orbitPts([b], 0, 6), n = sceneNormal(b);
      pts.push(pos.sun.clone());
      if (id === 'above') return fitPose(n.clone().add(V(0.002, 0, 0.012)).normalize(), pts, 30);
      return fitPose(n.clone().multiplyScalar(0.8).add(V(0.12, 0.05, 0.55)).normalize(), pts, 30);
    }
    if (id === 'inner') return fitPose(V(0.12, 0.95, 0.75).normalize(), orbitPts(planets.slice(0, 4), k, 6));
    if (id === 'outer') return fitPose(V(0.18, 0.32, 1).normalize(), orbitPts(state.extras ? [...planets, BY.pluto] : planets, k, 8));
    return fitPose(V(0.06, 0.85, 0.8).normalize(), orbitPts(planets, k, 8));
  }
  function setView(id, instant = false) {
    if (!VIEWS[state.exp].some((v) => v[0] === id)) id = VIEWS[state.exp][0][0];
    view = id;
    const v = viewPose(id);
    followPrev = id === 'follow' ? (selBody() === SUN ? pos.sun.clone() : toScene(stateAt(selBody(), jd).p, kNow())) : null;
    if (instant) { stage.cancelTween(); camera.position.set(...v.pos); stage.controls.target.set(...v.target); stage.controls.update(); } else stage.flyTo(v.pos, v.target, 1.2);
  }
  function onResize() {
    const w = window.innerWidth, hh = window.innerHeight, r = freeRect();
    stage.resize(w, hh, Math.round((r.x0 + r.x1) / 2 - w / 2), Math.round(hh / 2 - (r.y0 + r.y1) / 2));
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase(), vs = VIEWS[state.exp];
    if (k === ' ' || k === 'p') { e.preventDefault(); if (e.target instanceof HTMLButtonElement) e.target.blur(); paused = !paused; }
    else if (k === 'r') { jd = jdOf(new Date()); orbitsDirty = true; } else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k >= '1' && k <= String(vs.length)) setView(vs[Number(k) - 1][0]);
  });

  // ───────────────────────── grafici ─────────────────────────
  const dot = (x, y, color, extra = {}) => ({ x, y, color, r: 7, ring: '#ffffff', ...extra });
  /** Un giro dall'ultimo perielio: tempi (giorni), distanze (UA), velocità (km/s), distanze dal secondo fuoco. */
  function lapSeries(b) {
    const f = orbitFacts(b, jd), el = f.el, tp = nextPerihelion(b, jd) - f.T, n = 240, t = [], r = [], v = [], r2 = [];
    const F2 = emptyFocus(el);
    for (let i = 0; i <= n; i++) {
      const M = (2 * Math.PI * i) / n, E = keplerE(M, el.e), rr = el.a * (1 - el.e * Math.cos(E)), p = orbitPoint(el, E);
      t.push((M / (2 * Math.PI)) * f.T); r.push(rr); v.push(Math.sqrt(GM_SUN * (2 / (rr * AU) - 1 / (el.a * AU))));
      r2.push(Math.hypot(p[0] - F2[0], p[1] - F2[1], p[2] - F2[2]));
    }
    return { f, tp, t, r, v, r2, now: jd - tp };
  }
  const ABBR = { mercury: 'Mer', venus: 'Ven', earth: 'Ter', mars: 'Mar', jupiter: 'Gio', saturn: 'Sat', uranus: 'Ura', neptune: 'Net', pluto: 'Plu', halley: 'Hal' };
  function drawPlot() {
    plotDirty = false;
    const k = state.plotKind, b = selBody();
    const list = BODIES.filter((q) => state.extras || !q.extra || q.key === state.sel);
    if (k === 'k3' || k === 'ratio' || b === SUN) {
      if (k === 'ratio') {
        const bars = list.map((q, i) => { const f = orbitFacts(q, jd), v = (f.T / YEAR) ** 2 / f.a ** 3; return { x: i, w: 0.62, y: v, color: q.key === state.sel ? q.ink : `${q.ink}88`, label: q.key === state.sel ? fmt.num(v, 3) : '' }; });
        ui.drawPlot({ bars, X0: -0.6, X1: list.length - 0.4, Y0: 0, Y1: 1.25, xt: list.map((q, i) => [i, ABBR[q.key]]), xLabel: '', yLabel: 'T² / a³  (anni² / UA³)', hlines: [{ y: 1, color: 'rgba(42,47,54,0.45)' }] });
        return;
      }
      const L = Math.log10, LEFT = new Set(['halley', 'pluto']), pts = list.map((q) => { const f = orbitFacts(q, jd), me = q.key === state.sel; return dot(L(f.a), L(f.T / YEAR), q.ink, { r: me ? 9 : 6, label: me ? q.name : ABBR[q.key], ink: q.ink, below: !LEFT.has(q.key) && q.key !== 'mercury', left: LEFT.has(q.key) }); });
      pts.sort((a, b) => (a.r > b.r ? 1 : -1));
      const X0 = -0.55, X1 = 1.85;
      ui.drawPlot({ series: [{ x: [X0, X1], y: [1.5 * X0, 1.5 * X1], color: '#9aa1ab', width: 2.2, dash: [7, 6] }], points: pts, X0, X1, Y0: -0.95, Y1: 2.7,
        xt: [0.3, 1, 3, 10, 30].map((v) => [L(v), fmt.num(v, v < 1 ? 1 : 0)]), yt: [0.1, 1, 10, 100].map((v) => [L(v), fmt.num(v, v < 1 ? 1 : 0)]),
        xLabel: 'semiasse a (UA)', yLabel: 'periodo T (anni)', legend: [['T² = a³', '#5d6570']] });
      return;
    }
    const s = lapSeries(b), years = s.f.T > 3 * YEAR, u = years ? YEAR : 1, xs = s.t.map((t) => t / u), X1 = s.f.T / u, xl = years ? 'anni dall\'ultimo perielio' : 'giorni dall\'ultimo perielio';
    const now = s.now / u, ink = b.ink;
    if (k === 'r') {
      const lo = Math.min(...s.r), hi = Math.max(...s.r), span = Math.max(hi - lo, hi * 0.04);
      ui.drawPlot({ series: [{ x: xs, y: s.r, color: ink, width: 3.2 }], points: [dot(now, st[b.key].r, ink)], hlines: [{ y: s.f.q, color: 'rgba(42,47,54,0.3)' }, { y: s.f.Q, color: 'rgba(42,47,54,0.3)' }],
        X0: 0, X1, Y0: Math.max(0, lo - span * 0.35), Y1: hi + span * 0.5, xLabel: xl, yLabel: 'distanza dal Sole (UA)', legend: [[`perielio ${fmt.num(s.f.q, 3)} · afelio ${fmt.num(s.f.Q, 3)}`, '#5d6570']] });
    } else if (k === 'v') {
      const lo = Math.min(...s.v), hi = Math.max(...s.v), span = Math.max(hi - lo, hi * 0.04);
      const vl = state.exp === 'k2' && state.sectors ? Array.from({ length: 11 }, (_, i) => ({ x: ((i + 1) * X1) / 12, color: 'rgba(42,47,54,0.22)' })) : [];
      ui.drawPlot({ series: [{ x: xs, y: s.v, color: ink, width: 3.2 }], points: [dot(now, (len(st[b.key].v) * AU) / DAY, ink)], vlines: vl,
        X0: 0, X1, Y0: Math.max(0, lo - span * 0.35), Y1: hi + span * 0.5, xLabel: xl, yLabel: 'velocità (km/s)', legend: state.exp === 'k2' ? [['un settore fra due tratteggi', '#5d6570']] : [] });
    } else if (k === 'strings') {
      const sum = s.r.map((r, i) => r + s.r2[i]), a2 = 2 * s.f.a, cur = st[b.key], F2 = emptyFocus(cur.el), r2n = Math.hypot(cur.p[0] - F2[0], cur.p[1] - F2[1], cur.p[2] - F2[2]);
      ui.drawPlot({ series: [{ x: xs, y: s.r, color: '#b07a12', width: 3 }, { x: xs, y: s.r2, color: '#1d8f9c', width: 3 }, { x: xs, y: sum, color: '#2a2f36', width: 3.4 }],
        points: [dot(now, cur.r, '#b07a12'), dot(now, r2n, '#1d8f9c'), dot(now, cur.r + r2n, '#2a2f36')], X0: 0, X1, Y0: 0, Y1: a2 * 1.22, xLabel: xl, yLabel: 'distanza (UA)',
        legend: [['r₁ dal Sole', '#b07a12'], ['r₂', '#1d8f9c'], ['r₁ + r₂ = 2a', '#2a2f36']] });
    } else {
      const areas = sectorAreas(orbitAU(b).el), A = (Math.PI * s.f.a * s.f.b) / 12, top = Math.max(...areas);
      const bars = areas.map((v, i) => ({ x: i + 1, w: 0.66, y: v, color: i === curSector ? ink : `${FAN[i % 2].getStyle()}`, label: i === curSector ? fmt.num(v, v < 1 ? 4 : 2) : '' }));
      ui.drawPlot({ bars, X0: 0.4, X1: 12.6, Y0: 0, Y1: top * 1.3, xt: Array.from({ length: 12 }, (_, i) => [i + 1, String(i + 1)]), hlines: [{ y: A, color: 'rgba(42,47,54,0.45)' }], xLabel: 'settore', yLabel: 'area (UA²)', legend: [['π a b / 12', '#5d6570']] });
    }
  }

  // ───────────────────────── la scheda e le misure ─────────────────────────
  const dateFmt = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
  const small = (t) => ` <small>${t}</small>`;
  const kmTxt = (km) => (km >= 1e4 ? `${fmt.num(km, 0)} km` : km >= 10 ? `${fmt.num(km, 1)} km` : `${fmt.num(km, 2)} km`);
  const rotTxt = (h) => { const d = Math.abs(h) / 24; return (d < 2 ? fmt.days(d) : `${fmt.num(d, d < 10 ? 2 : 1)} giorni`) + (h < 0 ? small('retrograda') : ''); };
  const durS = (s) => { s = Math.round(s); if (s < 3600) return `${Math.floor(s / 60)} min ${s % 60} s`; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return `${h} h ${m} min`; };
  function card(b) {
    if (b === SUN) {
      return [['Fisici', [
        ['Massa', `${fmt.sci(b.mass)} kg`], ['', small('333 000 volte la Terra')], ['Raggio', kmTxt(b.R)], ['', small('109 volte la Terra')],
        ['Densità', `${fmt.num(b.rho / 1000, 2)} g/cm³`], ['Gravità', `${fmt.num(b.g, 0)} m/s²`], ['Velocità di fuga', `${fmt.num(b.vEsc, 1)} km/s`],
        ['Rotazione', `${fmt.num(b.rot / 24, 1)} giorni${small('all\'equatore')}`], ['Superficie', '5500 °C'],
      ]], ['La stella', [
        ['Massa del sistema', '99,86 %'], ['Potenza', `${fmt.sci(3.828e26)} W`], ['Al centro', '15 milioni di °C'], ['Età', '4,6 miliardi di anni'],
        ['Luce fino alla Terra', '8 min 19 s'], ['Luce fino a Nettuno', '4 h 10 min'], ['Asse inclinato', `${fmt.num(b.tilt, 2)}°${small('sull\'eclittica')}`],
      ]]];
    }
    const f = orbitFacts(b, jd), comet = b.key === 'halley';
    const phys = comet ? [
      ['Nucleo', b.size], ['Massa', `${fmt.sci(b.mass, 1)} kg`], ['Densità', `${fmt.num(b.rho / 1000, 1)} g/cm³`], ['Gravità', `${fmt.num(b.g * 1000, 2)} mm/s²`],
      ['Velocità di fuga', `${fmt.num(b.vEsc * 1000, 1)} m/s`], ['Rotazione', `${fmt.num(b.rot / 24, 1)} giorni`], ['Fatta di', 'ghiaccio e polvere'], ['La coda', 'entro 5 UA dal Sole'],
    ] : [
      ['Massa', `${fmt.sci(b.mass)} kg${small(`${fmt.num(b.mass / ME, b.mass / ME < 1 ? 3 : 1)} Terre`)}`],
      ['Raggio', `${kmTxt(b.R)}${small(`${fmt.num(b.R / RE, 2)} Terre`)}`],
      ['Densità', `${fmt.num(b.rho / 1000, 2)} g/cm³`], ['Gravità', `${fmt.num(b.g, 2)} m/s²`], ['Velocità di fuga', `${fmt.num(b.vEsc, 1)} km/s`],
      ['Rotazione', rotTxt(b.rot)], ['Asse inclinato', `${fmt.num(b.tilt, b.tilt < 1 ? 2 : 1)}°`], ['Lune', b.moons], ['Temperatura media', `${fmt.num(b.temp, 0)} °C`],
    ];
    const orb = [
      ['Semiasse a', `${fmt.num(f.a, 3)} UA${small(`${fmt.num((f.a * AU) / 1e6, 1)} mln km`)}`], ['Eccentricità', fmt.num(f.e, 4)], ['Inclinazione', `${fmt.num(Math.abs(f.I) < 0.005 ? 0 : f.I, 2)}°${f.I > 90 ? small('retrograda') : ''}`],
      ['Perielio', `${fmt.num(f.q, 3)} UA`], ['Afelio', `${fmt.num(f.Q, 3)} UA`], ['Periodo', fmt.days(f.T)],
      ['Velocità media', `${fmt.num(f.vMean, 2)} km/s`], ['Al perielio', `${fmt.num(f.vq, 2)} km/s`], ['All\'afelio', `${fmt.num(f.vQ, 2)} km/s`],
    ];
    return [['Fisici', phys], ['Orbita', orb]];
  }
  function sinceToday() {
    const d = jd - jdOf(new Date()), a = Math.abs(d), s = d < 0 ? '−' : '+';
    if (a < 1) return 'oggi';
    if (a < 60) return `${s}${Math.round(a)} giorni da oggi`;
    if (a < 730) return `${s}${Math.round(a / 30.44)} mesi da oggi`;
    return `${s}${fmt.num(a / YEAR, 1)} anni da oggi`;
  }
  function hud() {
    const b = selBody(), e = state.exp;
    ui.setButtons({ go: paused ? 'Riprendi' : 'Pausa', lit: !paused });
    ui.setTitle(b === SUN ? 'Il Sole' : `${b.name} · ${b.kind}`);
    ui.setStatus(paused ? 'in pausa' : 'in moto', !paused);
    const date = dateOf(jd);
    ui.setClock(Number.isFinite(date.getTime()) ? dateFmt.format(date) : '—');
    ui.setSide(`1 s = ${SPEED_TXT[state.speed]}`, sinceToday());
    ui.setCard(b.key, card(b));
    document.getElementById('peri').disabled = b === SUN;
    if (b === SUN) {
      ui.setMetrics([
        { k: 'Massa', v: `${fmt.sci(b.mass)} <small>kg</small>`, s: 'il 99,86 % del sistema' },
        { k: 'Raggio', v: `${fmt.num(b.R, 0)} <small>km</small>`, s: '109 raggi terrestri' },
        { k: 'Gravità', v: `${fmt.num(b.g, 0)} <small>m/s²</small>`, s: '28 volte quella della Terra' },
        { k: 'Rotazione', v: `${fmt.num(b.rot / 24, 1)} <small>giorni</small>`, s: 'all\'equatore; più lenta ai poli' },
        { k: 'Luce', p: 2, v: '8 min 19 s', s: 'il tempo per arrivare sulla Terra' },
      ]);
      return;
    }
    const s = st[b.key], f = orbitFacts(b, jd), speed = (len(s.v) * AU) / DAY, rkm = s.r * AU;
    if (e === 'system') {
      ui.setMetrics([
        { k: 'Distanza dal Sole', v: `${fmt.num(s.r, 3)} <small>UA</small>`, s: `${fmt.num(rkm / 1e6, 1)} milioni di km` },
        { k: 'Velocità', v: `${fmt.num(speed, 2)} <small>km/s</small>`, s: `fra ${fmt.num(f.vQ, 1)} e ${fmt.num(f.vq, 1)} km/s` },
        { k: 'Periodo', v: fmt.days(f.T), s: 'un giro attorno al Sole' },
        { k: 'La luce del Sole', v: durS(rkm / C_KM), s: 'per arrivare fin qui' },
        { k: 'Eccentricità', p: 2, v: fmt.num(f.e, 4), s: f.e < 0.02 ? 'quasi un cerchio' : f.e < 0.3 ? 'un\'ellisse' : 'un\'ellisse allungata' },
      ]);
    } else if (e === 'k1') {
      const F2 = emptyFocus(s.el), r2 = Math.hypot(s.p[0] - F2[0], s.p[1] - F2[1], s.p[2] - F2[2]);
      ui.setMetrics([
        { k: 'Dal Sole r₁', v: `${fmt.num(s.r, 4)} <small>UA</small>`, s: 'il Sole sta in un fuoco' },
        { k: 'Dall\'altro fuoco r₂', v: `${fmt.num(r2, 4)} <small>UA</small>`, s: 'il fuoco vuoto' },
        { k: 'r₁ + r₂', v: `${fmt.num(s.r + r2, 4)} <small>UA</small>`, s: `sempre 2a = ${fmt.num(2 * f.a, 4)} UA` },
        { k: 'Eccentricità', v: fmt.num(f.e, 4), s: `il Sole dista ${fmt.num(f.a * f.e, 3)} UA dal centro` },
        { k: 'Semiassi a e b', p: 2, v: `${fmt.num(f.a, 3)} · ${fmt.num(f.b, 3)} <small>UA</small>`, s: `b / a = ${fmt.num(f.b / f.a, 4)}` },
      ]);
    } else if (e === 'k2') {
      const h = len([s.p[1] * s.v[2] - s.p[2] * s.v[1], s.p[2] * s.v[0] - s.p[0] * s.v[2], s.p[0] * s.v[1] - s.p[1] * s.v[0]]) * (AU * AU) / DAY / 2;
      ui.setMetrics([
        { k: 'Velocità', v: `${fmt.num(speed, 2)} <small>km/s</small>`, s: `perielio ${fmt.num(f.vq, 2)} · afelio ${fmt.num(f.vQ, 2)}` },
        { k: 'Distanza dal Sole', v: `${fmt.num(s.r, 3)} <small>UA</small>`, s: `${fmt.num(rkm / 1e6, 1)} milioni di km` },
        { k: 'Velocità areolare', v: `${fmt.sci(h, 4)} <small>km²/s</small>`, s: 'l\'area spazzata in un secondo: costante' },
        { k: 'Un settore', v: fmt.days(f.T / 12), s: `area ${fmt.num((Math.PI * f.a * f.b) / 12, f.a < 3 ? 4 : 2)} UA²` },
        { k: 'Settore', p: 2, v: `${curSector + 1} <small>di 12</small>`, s: curSector === 0 || curSector === 11 ? 'vicino al perielio: veloce' : curSector === 5 || curSector === 6 ? 'vicino all\'afelio: lento' : '&nbsp;' },
      ]);
    } else {
      const ratio = (f.T / YEAR) ** 2 / f.a ** 3;
      ui.setMetrics([
        { k: 'Semiasse a', v: `${fmt.num(f.a, 3)} <small>UA</small>`, s: `a³ = ${fmt.num(f.a ** 3, f.a < 3 ? 3 : 0)}` },
        { k: 'Periodo T', v: fmt.days(f.T), s: `T² = ${fmt.num((f.T / YEAR) ** 2, f.T < 3 * YEAR ? 3 : 0)} anni²` },
        { k: 'T² / a³', v: fmt.num(ratio, 3), s: 'anni² / UA³: lo stesso per tutti' },
        { k: 'Velocità media', v: `${fmt.num(f.vMean, 2)} <small>km/s</small>`, s: 'più lontano, più lento' },
        { k: 'Distanza ora', p: 2, v: `${fmt.num(s.r, 3)} <small>UA</small>`, s: `${fmt.num(rkm / 1e6, 1)} milioni di km` },
      ]);
    }
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    const dJd = paused ? 0 : dt * state.speed;
    jd += dJd;
    // il passaggio fra la vista lineare e quella logaritmica
    const kt = kTarget();
    if (kBlend !== kt) { kBlend = kt > kBlend ? Math.min(kt, kBlend + dt / 1.1) : Math.max(kt, kBlend - dt / 1.1); orbitsDirty = true; fanKey = ''; }
    placeAll(dJd, dt);
    if (orbitsDirty || lastK !== kNow()) rebuildOrbits();
    placeKepler();
    placeArrows();
    if (pendingView) { setView(pendingView); pendingView = null; }
    stage.outlined = state.outline ? [selBody() === SUN ? rig.sun : rig.bodies[state.sel].g] : [];
    stage.update(dt);
    // la telecamera segue il corpo scelto
    if (view === 'follow' && followPrev) {
      const p = selBody() === SUN ? pos.sun : pos[state.sel], d = p.clone().sub(followPrev);
      camera.position.add(d); stage.controls.target.add(d); followPrev.copy(p);
      if (stage._tween) for (const q of [stage._tween.p0, stage._tween.p1, stage._tween.q0, stage._tween.q1]) q.add(d);
    }
    declutter();
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt;
    if (hudTimer > 0.1) { hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud(); if (plotDirty || !paused) drawPlot(); }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  placeAll(0, 0); rebuildOrbits();
  hud();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('overview', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  await rig.ready;
  window.lab = { state, ui, stage, rig, THREE, plotView, setView, select, jd: () => jd, setJd: (v) => { jd = v; }, paused: () => paused, togglePause: () => { paused = !paused; }, view: () => view, k: () => kBlend, pos, rad, st };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
