// main.js — Le eclissi
import * as THREE from 'three';
import { Stage } from '../../../shared/js/stage.js';
import { Tags } from '../../../shared/js/tags.js';
import { expandablePlot } from '../../../shared/js/plotview.js';
import { DEG, R_E, R_M, R_S, SYNODIC, jdOf, dateOf, at, skyAt, solarGeom, lunarGeom, findEclipses, localCurve, syzygy, toLatLon, covered, V } from './ephem.js';
import { Rig, RS, CENTER, K, RMS, toScene, dirScene, SC, ORB_E, ORB_M, SIZE, latLonLocal } from './rig.js';
import { createUI, fmt } from './ui.js';

const SPACE = { horizon: '#0b0d12', zenith: '#020306', floor: '#0c0d11', grid: '#9aa6bb' };
const SITES = [
  { key: 'roma', name: 'Roma', lat: 41.9028, lon: 12.4964, tz: 'Europe/Rome' },
  { key: 'milano', name: 'Milano', lat: 45.4642, lon: 9.19, tz: 'Europe/Rome' },
  { key: 'palermo', name: 'Palermo', lat: 38.1157, lon: 13.3615, tz: 'Europe/Rome' },
  { key: 'lampedusa', name: 'Lampedusa', lat: 35.507, lon: 12.59, tz: 'Europe/Rome' },
  { key: 'palma', name: 'Palma', lat: 39.5696, lon: 2.6502, tz: 'Europe/Madrid', title: 'Palma di Maiorca' },
  { key: 'malaga', name: 'Málaga', lat: 36.7213, lon: -4.4214, tz: 'Europe/Madrid' },
  { key: 'luxor', name: 'Luxor', lat: 25.6872, lon: 32.6396, tz: 'Africa/Cairo', title: 'Luxor, in Egitto' },
  { key: 'accra', name: 'Accra', lat: 5.6037, lon: -0.187, tz: 'Africa/Accra', title: 'Accra, nel Ghana' },
  { key: 'sydney', name: 'Sydney', lat: -33.8688, lon: 151.2093, tz: 'Australia/Sydney' },
];
const custom = { key: 'custom', name: 'Punto scelto', lat: 0, lon: 0, tz: null };
const BASE = { exp: 'solar', site: 'roma', speed: 300, speedS: 15, cones: true, path: true, orbit: false, clouds: true, tilt: true, plotKind: 'obsc' };
const state = { ...BASE, outline: false, labels: true, quality: 'low' };
const SPEED_TXT = { 60: '1 minuto', 300: '5 minuti', 900: '15 minuti', 3600: '1 ora' };
const SPEEDS_TXT = { 1: '1 giorno', 5: '5 giorni', 15: '15 giorni', 30: '1 mese' };
// esperimenti classici: [id, testo, descrizione, impostazioni, inquadratura, eclissi (data UT), da dove partire]
const PRESETS = [
  ['luxor', 'Sei minuti di buio a Luxor', 'Il 2 agosto 2027 la Luna è vicina al perigeo e la Terra all\'afelio: la Luna appare il 7 % più grande del Sole. A Luxor, quasi sotto il punto di massimo, la totalità dura 6 minuti e 23 secondi', { exp: 'solar', site: 'luxor', speed: 60, plotKind: 'obsc' }, 'earth', '2027-08-02', 'c2'],
  ['lampedusa', 'Lampedusa al 99,8 %', 'La fascia della totalità del 2 agosto 2027 passa una ventina di km a sud dell\'isola: da lì la Luna copre il 99,8 % del Sole. Quel filo di luce basta: il cielo si scurisce, ma non si fa notte', { exp: 'solar', site: 'lampedusa', speed: 60, plotKind: 'obsc' }, 'earth', '2027-08-02', 'max'],
  ['roma', 'Da Roma, tre quarti di Sole', 'A Roma il 2 agosto 2027 la Luna coprirà il 75 % del Sole, poco dopo mezzogiorno. L\'ombra vera passa più a sud, sull\'Africa: la Luna è vicina, e da luoghi diversi si vede in punti diversi del cielo', { exp: 'solar', site: 'roma', speed: 300, plotKind: 'obsc' }, 'side', '2027-08-02', 'start'],
  ['spagna', 'Il tramonto nero delle Baleari', 'Il 12 agosto 2026 l\'ombra della Luna scende dalla Groenlandia e dall\'Islanda fino alla Spagna, dove il Sole sta tramontando: a Palma di Maiorca la totalità dura un minuto e mezzo, a pochi gradi dall\'orizzonte', { exp: 'solar', site: 'palma', speed: 300, plotKind: 'obsc' }, 'earth', '2026-08-12', 'start'],
  ['anello', 'L\'anello di fuoco', 'Il 6 febbraio 2027 la Luna è lontana e appare più piccola del Sole: al centro resta un anello di luce. L\'ombra corre dal Cile all\'Africa; ad Accra, col Sole basso, l\'anello dura più di 5 minuti', { exp: 'solar', site: 'accra', speed: 60, plotKind: 'obsc' }, 'moon', '2027-02-06', 'c2'],
  ['rossa', 'La Luna rossa', 'Il 26 giugno 2029 la Luna passa quasi al centro dell\'ombra della Terra: un\'ora e 42 minuti di totalità. Non diventa nera: la illumina la luce rossa piegata dall\'atmosfera, quella di tutte le albe e i tramonti', { exp: 'lunar', site: 'roma', speed: 300, plotKind: 'shadow' }, 'moon', '2029-06-26', 'u1'],
  ['mese', 'Perché non ogni mese', 'L\'orbita della Luna è inclinata di 5°: di solito la Luna nuova passa sopra o sotto il Sole, e la piena sopra o sotto l\'ombra della Terra. Le eclissi arrivano solo quando la linea dei nodi punta verso il Sole, due volte l\'anno', { exp: 'seasons', speedS: 15, tilt: true, plotKind: 'beta' }, 'overview', null, 'today'],
];
const VIEWS = {
  solar: [['earth', 'La Terra'], ['moon', 'Dietro la Luna'], ['side', 'Di lato']],
  lunar: [['moon', 'La Luna'], ['side', 'Di lato'], ['shadow', 'Dall\'ombra']],
  seasons: [['overview', 'Panoramica'], ['edge', 'Di taglio'], ['near', 'Vicino alla Terra']],
};
const KINDS = {
  solar: [['obsc', 'Oscuramento', 'La parte del Sole coperta dalla Luna, vista dal luogo scelto'], ['diam', 'Diametri', 'Il diametro apparente del Sole e della Luna durante un anno']],
  lunar: [['shadow', 'Nell\'ombra', 'La distanza del centro della Luna dall\'asse dell\'ombra della Terra'], ['diam', 'Diametri', 'Il diametro apparente del Sole e della Luna durante un anno']],
  seasons: [['beta', 'Latitudine', 'La latitudine della Luna sopra e sotto l\'eclittica, con le lune nuove e piene'], ['diam', 'Diametri', 'Il diametro apparente del Sole e della Luna durante un anno']],
};
const TYPE = { total: 'Totale', annular: 'Anulare', hybrid: 'Ibrida', partial: 'Parziale', penumbral: 'Di penombra' };
const TYPE_ADJ = { total: 'totale', annular: 'anulare', hybrid: 'ibrida', partial: 'parziale', penumbral: 'di penombra' };
const MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const AMBER = '#ffc861', RED = '#ff6a4d';

async function boot() {
  try {
    await Promise.all([document.fonts.load('600 20px "Geist Variable"'), document.fonts.load('italic 400 20px "Fraunces Variable"'), document.fonts.load('700 12px "Geist Mono Variable"')]);
  } catch { /* i font di sistema vanno bene lo stesso */ }
  const canvas = document.getElementById('stage');
  let stage;
  try { stage = new Stage(canvas, { fog: [90, 420] }); } catch (err) {
    document.querySelector('#boot p').innerHTML = 'Questo laboratorio richiede WebGL 2.<small>Aggiorna il browser o attiva l\'accelerazione grafica</small>';
    console.error(err);
    return;
  }
  const { scene, camera } = stage;
  stage.setPalette(SPACE.horizon, SPACE.zenith, SPACE.floor);
  stage.setGrid(SPACE.grid, 1.4);
  stage.key.castShadow = false;
  stage.sky.scale.setScalar(5);
  stage.floor.scale.set(4, 4, 1);
  camera.near = 0.01; camera.far = 1300; camera.updateProjectionMatrix();
  stage.controls.maxDistance = 140; stage.controls.minDistance = 0.05;
  stage.controls.maxPolarAngle = Math.PI / 2 + 0.25;
  const rig = new Rig(stage.renderer);
  scene.add(rig.group);
  const tags = new Tags(document.getElementById('labels'));

  // ───────────────────────── le eclissi ─────────────────────────
  const today = jdOf(new Date());
  const ALL = findEclipses(today - 2.2 * 365.25, today + 8 * 365.25);
  // le eclissi del 2026 e del 2029 citate dagli esperimenti stanno nell'intervallo; la durata al punto di massimo
  for (const e of ALL) if (e.kind === 'solar' && e.greatest) { const c = localCurve(e, e.greatest.lat, e.greatest.lon, 0.12, 120 / 86400); e.maxDur = c.c2 ? (c.c3 - c.c2) * 86400 : 0; }
  const ofKind = (k) => ALL.filter((e) => e.kind === k);
  const firstAfter = (k, test) => ofKind(k).find((e) => e.jd > today && test(e)) || ofKind(k).find((e) => e.jd > today);
  const cur = { solar: firstAfter('solar', (e) => e.type === 'total'), lunar: firstAfter('lunar', (e) => e.type === 'total') };
  const eclMode = () => state.exp !== 'seasons';
  const ecl = () => cur[state.exp];
  const site = () => (state.site === 'custom' ? custom : SITES.find((s) => s.key === state.site));
  const startOf = (e) => (e.p1 ?? e.jd - 0.1) - 8 / 1440;

  let jd = startOf(cur.solar), paused = false, ended = false, view = 'earth', followPrev = null, pendingView = null, plotDirty = true, st = at(jd);

  // ───────────────────────── le curve per il grafico e le misure, calcolate una volta ─────────────────────────
  const curves = {};
  function localOf(e) {
    const s = site(), key = `${e.jd}|${s.lat}|${s.lon}`;
    if (!curves[key]) curves[key] = localCurve(e, s.lat, s.lon, 0.12, 40 / 86400);
    return curves[key];
  }
  function lunarCurve(e) {
    const key = `L${e.jd}`;
    if (curves[key]) return curves[key];
    const t = [], d = [], t0 = e.p1 - 0.03, t1 = e.p4 + 0.03;
    for (let x = t0; x <= t1; x += 2 / 1440) { t.push(x); d.push(lunarGeom(at(x)).d); }
    return (curves[key] = { t, d, g: lunarGeom(at(e.jd)) });
  }

  // ───────────────────────── il luogo e la scelta con un clic sul globo ─────────────────────────
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; stage.cancelTween(); }, { capture: true });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || !eclMode()) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(rig.globe, false)[0];
    if (!hit) return;
    const p = rig.spin.worldToLocal(hit.point.clone()), rr = p.length();
    custom.lat = Math.asin(p.y / rr) / DEG; custom.lon = Math.atan2(-p.z, p.x) / DEG;
    custom.name = 'Punto scelto';
    state.site = 'custom'; ui.refresh('site'); plotDirty = true;
  });

  // ───────────────────────── l'assetto delle eclissi ─────────────────────────
  const sunDir = new THREE.Vector3(), moonPos = new THREE.Vector3(), tA = new THREE.Vector3(), tB = new THREE.Vector3(), col = new THREE.Color();
  let sunR = 0.00465;
  function placeEcl() {
    dirScene(st.sun, sunDir); sunR = Math.asin(R_S / V.len(st.sun));
    toScene(st.moon, moonPos);
    rig.place(sunDir, sunR, moonPos, st.eps, st.gst);
    stage.key.position.copy(CENTER).addScaledVector(sunDir, 40); stage.key.target.position.copy(CENTER); stage.key.target.updateMatrixWorld();
    const s = site();
    rig.setPin(true, s.lat, s.lon);
    rig.setClouds(state.clouds);
    drawCones();
    drawOrbit();
    if (pathKey !== pathWant()) drawPath();
  }
  // i coni: le generatrici nel piano che contiene l'asse e guarda la telecamera
  const coneTags = { u: V3(), p: V3(), sun: V3(), ok: false };
  const C_AX = V3();
  function drawCones() {
    const cb = rig.cones.buf, rb = rig.rays.buf; cb.reset(); rb.reset(); coneTags.ok = false;
    if (state.cones) {
      const solar = state.exp === 'solar';
      // l'origine (centro del corpo che fa ombra), l'asse (dal Sole verso l'ombra), la distanza dal Sole
      const O = solar ? moonPos : CENTER, Rb = solar ? R_M : R_E * 1.01;
      const ax = solar ? dirScene(V.sub(st.moon, st.sun), tA).clone() : sunDir.clone().negate();
      const D = solar ? V.len(V.sub(st.moon, st.sun)) : V.len(st.sun);
      const Rbody = solar ? R_M : R_E;
      const zEnd = solar ? V.len(st.moon) + 2.2 * R_E : V.len(st.moon) + 5 * R_M;
      const side = new THREE.Vector3().crossVectors(ax, tB.copy(camera.position).sub(O)).normalize();
      if (side.lengthSq() < 0.5) side.set(0, 1, 0);
      const ru = (z) => Rb - (z * (R_S - Rbody)) / D, rp = (z) => Rb + (z * (R_S + Rbody)) / D;
      const P = (z, r, s) => O.clone().addScaledVector(ax, z * K).addScaledVector(side, s * r * K);
      const um = col.set(solar ? '#e9edf3' : '#ff8a66').clone(), pe = col.set('#8f9bb0').clone(), ye = col.set('#ffd27a').clone();
      const back = 16 / K;   // i raggi verso il Sole: 16 m
      // guardando quasi lungo l'asse le generatrici cadrebbero proprio sulla macchia dell'ombra: restano solo le sezioni
      const along = Math.abs(tB.copy(camera.position).sub(C_AX.copy(O).addScaledVector(ax, V.len(st.moon) * K)).normalize().dot(ax)) > 0.8 && camera.position.distanceTo(solar ? CENTER : moonPos) < 10;
      if (!along) for (const s of [-1, 1]) {
        let a = P(0, ru(0), s), b = P(zEnd, ru(zEnd), s);
        cb.push(a.x, a.y, a.z, b.x, b.y, b.z, um, 0, 0);
        a = P(0, rp(0), s); b = P(zEnd, rp(zEnd), s);
        cb.push(a.x, a.y, a.z, b.x, b.y, b.z, pe, 0, 0);
        // i raggi che vengono dai bordi del Sole e sfiorano il corpo
        for (const [f, c] of [[ru, ye], [rp, ye]]) { a = P(0, f(0), s); b = P(-back, f(-back), s); rb.push(a.x, a.y, a.z, b.x, b.y, b.z, c, 0, 16 * 3); }
      }
      // le sezioni alla distanza della Terra (eclissi di Sole) o della Luna (eclissi di Luna)
      const zc = solar ? -V.dot(st.moon, V.scale(V.sub(st.moon, st.sun), 1 / D)) : V.dot(st.moon, V.scale(st.sun, -1 / D));
      const C0 = O.clone().addScaledVector(ax, zc * K), e1 = side.clone(), e2 = new THREE.Vector3().crossVectors(ax, e1).normalize();
      if (solar) {
        // sulla Terra la sezione cadrebbe dentro il globo: si disegna dove i coni toccano la superficie
        const u = V3(), A = V3(), B = V3(), AC = V3(), p = V3(), prev = V3();
        const NS = 128;
        for (const [sl, c] of [[-(R_S - R_M) / D, um], [(R_S + R_M) / D, pe]]) {
          let has = false;
          for (let i = 0; i <= NS; i++) {
            const t = (i / NS) * Math.PI * 2;
            u.copy(e1).multiplyScalar(Math.cos(t)).addScaledVector(e2, Math.sin(t));
            // la generatrice: A + B z (z in km dalla Luna)
            A.copy(O).addScaledVector(u, R_M * K); B.copy(ax).addScaledVector(u, sl).multiplyScalar(K);
            AC.copy(A).sub(CENTER);
            const a = B.dot(B), b = 2 * B.dot(AC), cc = AC.dot(AC) - RS * RS, disc = b * b - 4 * a * cc;
            if (disc < 0) { has = false; continue; }
            const z = (-b - Math.sqrt(disc)) / (2 * a);
            p.copy(A).addScaledVector(B, z).sub(CENTER).setLength(RS * 1.004).add(CENTER);
            if (has) cb.push(prev.x, prev.y, prev.z, p.x, p.y, p.z, c, 0, 0);
            prev.copy(p); has = true;
          }
        }
      } else for (const [r, c] of [[Math.abs(ru(zc)), um], [rp(zc), pe]]) {
        let prev = null;
        for (let i = 0; i <= 96; i++) {
          const t = (i / 96) * Math.PI * 2, p = C0.clone().addScaledVector(e1, Math.cos(t) * r * K).addScaledVector(e2, Math.sin(t) * r * K);
          if (prev) cb.push(prev.x, prev.y, prev.z, p.x, p.y, p.z, c, 0, 0);
          prev = p;
        }
      }
      // le etichette a metà strada sulle generatrici, lontano dalla macchia
      coneTags.u.copy(P(zc * 0.38, Math.abs(ru(zc * 0.38)), -1));
      coneTags.p.copy(P(zc * 0.62, rp(zc * 0.62), 1));
      coneTags.ok = !along;
      coneTags.sun.copy(P(-back * 0.92, rp(-back * 0.92), 1));
    }
    cb.commit(); rb.commit();
  }
  // l'orbita della Luna per un mese attorno a oggi, e il piano dell'eclittica tratteggiato
  let orbitJd = -1;
  const nodes = [V3(), V3()];
  function drawOrbit() {
    const ob = rig.orbit.buf, eb = rig.eclip.buf;
    if (!state.orbit) { if (orbitJd !== 0) { ob.reset(); eb.reset(); ob.commit(); eb.commit(); orbitJd = 0; } return; }
    if (Math.abs(jd - orbitJd) < 0.2) return;
    orbitJd = jd; ob.reset(); eb.reset();
    let prev = null, prevZ = 0, ni = 0;
    const up = col.set('#a9bde0').clone(), dn = col.set('#6b7a93').clone();
    for (let t = jd - 14.8; t <= jd + 14.8; t += 0.1) {
      const m = at(t).moon, p = toScene(m);
      if (prev) { ob.push(prev.x, prev.y, prev.z, p.x, p.y, p.z, m[2] >= 0 ? up : dn, 0, 0); if ((m[2] >= 0) !== (prevZ >= 0) && ni < 2) nodes[ni++].copy(p); }
      prev = p; prevZ = m[2];
    }
    const R = V.len(st.moon) * K; prev = null;
    for (let i = 0; i <= 160; i++) { const a = (i / 160) * Math.PI * 2, p = V3(CENTER.x + Math.cos(a) * R, CENTER.y, CENTER.z + Math.sin(a) * R); if (prev) eb.push(prev.x, prev.y, prev.z, p.x, p.y, p.z, col.set('#8f9bb0'), (i - 1) * 2, i * 2); prev = p; }
    ob.commit(); eb.commit();
    nodesN = ni;
  }
  let nodesN = 0;
  // la linea centrale dell'ombra (o dell'anello) sul globo
  let pathKey = '';
  const pathWant = () => (state.exp === 'solar' && state.path && cur.solar.u1 ? `${cur.solar.jd}` : 'off');
  function drawPath() {
    pathKey = pathWant();
    const b = rig.path.buf; b.reset();
    if (pathKey !== 'off') {
      const e = cur.solar; let prev = null;
      const c = col.set(e.type === 'annular' ? '#ffb347' : '#ffd86b').clone();
      for (let t = e.u1; t <= e.u4 + 1e-9; t += 20 / 86400) {
        const s = at(t), g = solarGeom(s);
        if (g.d >= R_E) { prev = null; continue; }
        const lam = g.z - Math.sqrt(Math.max(0, R_E * R_E - g.d * g.d)), p = V.sub(s.moon, V.scale(g.a, -lam)), ll = toLatLon(p, s);
        const q = latLonLocal(ll.lat, ll.lon, RS * 1.0035);
        if (prev) b.push(prev.x, prev.y, prev.z, q.x, q.y, q.z, c, 0, 0);
        prev = q;
      }
    }
    b.commit();
  }

  // ───────────────────────── lo schema delle stagioni delle eclissi ─────────────────────────
  const earthS = new THREE.Vector3(), moonS = new THREE.Vector3();
  let spinS = 0, schKey = '';
  const markList = [];
  const eclToSceneDir = (x, y, z) => V3(x, z, -y);
  function placeSch(dt, dJd) {
    const L = (st.s.lon + 180) * DEG, eps = st.eps;
    earthS.copy(SC).add(V3(Math.cos(L) * ORB_E, 0, -Math.sin(L) * ORB_E));
    rig.sEarth.position.copy(earthS); rig.sEarth.rotation.set(-eps, 0, 0);
    spinS += Math.sign(dJd) * Math.min(Math.abs(dJd) * 2 * Math.PI * 1.0027, dt * 2.1); rig.sSpin.rotation.y = spinS;
    const k = state.tilt ? 4 : 1, lam = st.m.lon * DEG, bet = st.m.lat * k * DEG;
    moonS.copy(earthS).add(eclToSceneDir(Math.cos(bet) * Math.cos(lam), Math.cos(bet) * Math.sin(lam), Math.sin(bet)).multiplyScalar(ORB_M));
    rig.sMoon.position.copy(moonS);
    rig.sLight.position.copy(SC);
    // il piano dell'orbita della Luna e la sua traccia: sopra l'eclittica chiara, sotto tratteggiata
    const Om = st.m.node * DEG, inc = 5.145 * k * DEG;
    const n = eclToSceneDir(Math.sin(inc) * Math.sin(Om), -Math.sin(inc) * Math.cos(Om), Math.cos(inc)).normalize();
    rig.moonPlane.position.copy(earthS); rig.moonPlane.quaternion.setFromUnitVectors(UP, n);
    const lb = rig.sLines.buf, db = rig.sDash.buf, ab = rig.sArcs.buf; lb.reset(); db.reset(); ab.reset();
    const ptM = (u) => earthS.clone().add(eclToSceneDir(Math.cos(Om) * Math.cos(u) - Math.sin(Om) * Math.sin(u) * Math.cos(inc), Math.sin(Om) * Math.cos(u) + Math.cos(Om) * Math.sin(u) * Math.cos(inc), Math.sin(u) * Math.sin(inc)).multiplyScalar(ORB_M));
    const hi = col.set('#c9d6ea').clone(), lo = col.set('#6f7d93').clone();
    let prev = ptM(0), d = 0;
    for (let i = 1; i <= 128; i++) {
      const u = (i / 128) * Math.PI * 2, p = ptM(u), l = p.distanceTo(prev);
      if (u <= Math.PI + 1e-6) lb.push(prev.x, prev.y, prev.z, p.x, p.y, p.z, hi, 0, 0); else db.push(prev.x, prev.y, prev.z, p.x, p.y, p.z, lo, d * 40, (d + l) * 40);
      d += l; prev = p;
    }
    // la linea dei nodi
    const nd = eclToSceneDir(Math.cos(Om), Math.sin(Om), 0), yel = col.set('#ffd27a').clone();
    const n1 = earthS.clone().addScaledVector(nd, 0.74), n2 = earthS.clone().addScaledVector(nd, -0.74);
    lb.push(n1.x, n1.y, n1.z, n2.x, n2.y, n2.z, yel, 0, 0);
    nodeS[0].copy(earthS).addScaledVector(nd, ORB_M); nodeS[1].copy(earthS).addScaledVector(nd, -ORB_M);
    // l'orbita della Terra
    const orb = col.set('#7d8aa0').clone();
    prev = null;
    for (let i = 0; i <= 256; i++) { const a = (i / 256) * Math.PI * 2, p = V3(SC.x + Math.cos(a) * ORB_E, SC.y, SC.z - Math.sin(a) * ORB_E); if (prev) lb.push(prev.x, prev.y, prev.z, p.x, p.y, p.z, orb, 0, 0); prev = p; }
    // dal Sole alla Terra, e l'ombra dietro la Terra
    const toE = earthS.clone().sub(SC).normalize(), a0 = SC.clone().addScaledVector(toE, SIZE.sun * 1.05), a1 = earthS.clone().addScaledVector(toE, -SIZE.earth * 1.1), a2 = earthS.clone().addScaledVector(toE, SIZE.earth * 1.1), a3 = earthS.clone().addScaledVector(toE, 0.85);
    db.push(a0.x, a0.y, a0.z, a1.x, a1.y, a1.z, yel, 0, a0.distanceTo(a1) * 40);
    lb.push(a2.x, a2.y, a2.z, a3.x, a3.y, a3.z, col.set('#5d6878'), 0, 0);
    // le stagioni delle eclissi: dove il Sole, visto dalla Terra, è a meno di 17° da un nodo
    const amb = col.set(AMBER).clone();
    for (const c of [Om, Om + Math.PI]) {
      let q = null;
      for (let i = 0; i <= 24; i++) { const a = c + ((i / 24 - 0.5) * 34) * DEG, p = V3(SC.x + Math.cos(a) * ORB_E, SC.y, SC.z - Math.sin(a) * ORB_E); if (q) ab.push(q.x, q.y, q.z, p.x, p.y, p.z, amb, 0, 0); q = p; }
    }
    seasonS[0].set(SC.x + Math.cos(Om) * (ORB_E + 0.62), SC.y, SC.z - Math.sin(Om) * (ORB_E + 0.62));
    seasonS[1].set(SC.x - Math.cos(Om) * (ORB_E + 0.62), SC.y, SC.z + Math.sin(Om) * (ORB_E + 0.62));
    lb.commit(); db.commit(); ab.commit();
    // i segni delle eclissi vicine sull'orbita della Terra
    const key = `${Math.floor(jd / 10)}`;
    if (key !== schKey) {
      schKey = key; markList.length = 0;
      for (const e of ALL) {
        if (e.jd < jd - 60 || e.jd > jd + 420) continue;
        const Le = (at(e.jd).s.lon + 180) * DEG, r = ORB_E + (e.kind === 'solar' ? -0.06 : 0.06);
        markList.push({ p: V3(SC.x + Math.cos(Le) * r, SC.y, SC.z - Math.sin(Le) * r), r: e.type === 'penumbral' ? 0.022 : 0.034, color: e.kind === 'solar' ? AMBER : RED, e });
      }
      rig.setMarks(markList);
    }
  }
  const nodeS = [V3(), V3()], seasonS = [V3(), V3()];

  // ───────────────────────── interfaccia ─────────────────────────
  const ui = createUI(state, { presets: PRESETS, sites: SITES, views: () => VIEWS[state.exp], kinds: () => KINDS[state.exp] }, (k, arg) => {
    switch (k) {
      case 'preset': runPreset(arg); break;
      case 'exp': setExp(); break;
      case 'pick': {
        const e = ALL.find((x) => String(x.jd) === arg);
        if (!e) break;
        if (state.exp === 'seasons') { jd = e.jd; plotDirty = true; break; }
        cur[e.kind] = e; jd = startOf(e); paused = false; ended = false; plotDirty = true; listDirty = true; orbitJd = -1;
        break;
      }
      case 'site': plotDirty = true; break;
      case 'view': setView(arg); break;
      case 'go': togglePause(); break;
      case 'reset': restart(); break;
      case 'peak':
        if (state.exp === 'seasons') { const n = ALL.find((e) => e.jd > jd + 0.5); if (n) jd = n.jd; } else {
          // nelle eclissi di Sole il massimo visto dal luogo scelto, se da lì se ne vede almeno un po'
          const e = ecl(), c = state.exp === 'solar' ? localOf(e) : null;
          jd = c && c.best > 0 && c.tBest ? c.tBest : e.jd; ended = false;
        }
        plotDirty = true; orbitJd = -1; break;
      case 'fullscreen': if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); break;
      case 'layout': onResize(); setTimeout(onResize, 470); break;
      case 'quality': stage.setQuality(state.quality); break;
      case 'plotKind': ui.sync(); plotDirty = true; break;
      case 'path': pathKey = ''; break;
      case 'orbit': orbitJd = -1; break;
      default: break;
    }
  });
  let listDirty = true;
  function togglePause() { if (ended && eclMode()) { ended = false; } paused = !paused; }
  function restart() { if (eclMode()) { jd = startOf(ecl()); ended = false; paused = false; } else jd = today; orbitJd = -1; plotDirty = true; }
  function setMode() {
    const e = eclMode();
    rig.setMode(e ? 'ecl' : 'sch');
    Object.assign(stage._base, { env: e ? 0.05 : 0.08, key: e ? 2.6 : 0, fill: 0 });
    stage.setAmbient(1);
    canvas.classList.toggle('pick', e);
  }
  function setExp(keepTime = false) {
    setMode();
    if (!keepTime) { if (eclMode()) { jd = startOf(ecl()); ended = false; } else jd = today; }
    paused = false; listDirty = true; plotDirty = true; orbitJd = -1; pathKey = ''; schKey = '';
    ui.refresh(); ui.sync();
    st = at(jd);
    if (eclMode()) placeEcl(); else placeSch(0, 0);
    setView(VIEWS[state.exp][0][0]);
  }
  function runPreset(id) {
    const p = PRESETS.find((x) => x[0] === id);
    Object.assign(state, BASE, p[3]);
    setMode();
    if (p[5]) {
      const e = ALL.find((x) => x.kind === state.exp && dateOf(x.jd).toISOString().slice(0, 10) === p[5]);
      if (e) cur[e.kind] = e;
    }
    const e = eclMode() ? ecl() : null;
    if (!e) jd = today;
    else if (p[6] === 'c2') { const c = localOf(e); jd = c.c2 ? c.c2 - 2.5 / 1440 : c.tBest - 4 / 1440; } else if (p[6] === 'max') jd = localOf(e).tBest - 3 / 1440;
    else if (p[6] === 'u1') jd = (e.u1 ?? e.jd) - 6 / 1440;
    else jd = startOf(e);
    paused = false; ended = false; listDirty = true; plotDirty = true; orbitJd = -1; pathKey = ''; schKey = '';
    ui.refresh(); ui.sync();
    st = at(jd);
    if (eclMode()) placeEcl(); else placeSch(0, 0);
    pendingView = p[4];
  }

  // ───────────────────────── etichette ─────────────────────────
  const narrow = () => window.innerWidth <= 860;
  const camDir = new THREE.Vector3();
  const facing = (p, c, r) => { camDir.copy(camera.position).sub(c); return camDir.dot(tB.copy(p).sub(c)) > r * r * 0.15; };
  tags.add('Terra', '', (o) => o.copy(CENTER).add(V3(0, RS * 1.08, 0)), () => eclMode());
  tags.add('Luna', '', (o) => o.copy(moonPos).add(V3(0, RMS * 1.3, 0)), () => eclMode());
  const siteTag = tags.add('Roma', 'floor', (o) => rig.pinHead.getWorldPosition(o), () => eclMode() && view !== 'side' && facing(rig.pinHead.getWorldPosition(tA), CENTER, RS));
  tags.add('ombra', 'floor alt', (o) => o.copy(coneTags.u), () => eclMode() && state.cones && coneTags.ok && !narrow());
  tags.add('penombra', 'floor alt', (o) => o.copy(coneTags.p), () => eclMode() && state.cones && coneTags.ok && !narrow());
  tags.add('dal Sole', '', (o) => o.copy(coneTags.sun), () => eclMode() && state.cones && coneTags.ok && !narrow());
  tags.add('nodo', 'floor alt', (o) => o.copy(nodes[0]), () => eclMode() && state.orbit && nodesN > 0);
  tags.add('nodo', 'floor alt', (o) => o.copy(nodes[1]), () => eclMode() && state.orbit && nodesN > 1);
  tags.add('Sole', '', (o) => o.copy(SC).add(V3(0, SIZE.sun * 1.15, 0)), () => !eclMode());
  tags.add('Terra', '', (o) => o.copy(earthS).add(V3(0, SIZE.earth * 1.3, 0)), () => !eclMode());
  tags.add('Luna', '', (o) => o.copy(moonS).add(V3(0, SIZE.moon * 1.4, 0)), () => !eclMode());
  tags.add('nodo ascendente', 'floor alt', (o) => o.copy(nodeS[0]), () => !eclMode() && view !== 'overview' && !narrow());
  tags.add('nodo discendente', 'floor alt', (o) => o.copy(nodeS[1]), () => !eclMode() && view !== 'overview' && !narrow());
  tags.add('stagione delle eclissi', 'floor alt', (o) => o.copy(seasonS[0]), () => !eclMode() && !narrow());
  tags.add('stagione delle eclissi', 'floor alt', (o) => o.copy(seasonS[1]), () => !eclMode() && !narrow());
  const dateShort = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const markTags = Array.from({ length: 6 }, (_, i) => tags.add('', '', (o) => o.copy(markList[i]?.p || CENTER).add(V3(0, 0.07, 0)), () => !eclMode() && markShown(i)));
  // le eclissi in arrivo, non quella dove sta la Terra; due della stessa stagione in un'etichetta sola
  const markPair = (i) => i > 0 && !!markList[i - 1] && markList[i].e.jd - markList[i - 1].e.jd < 20;
  const markShown = (i) => !!markList[i] && markList[i].e.jd > jd + 20 && markList[i].e.jd < jd + 320 && !(markPair(i) && markList[i - 1].e.jd > jd + 20);
  function markLabels() {
    markTags.forEach((t, i) => { const m = markList[i]; const one = (q) => `${q.e.kind === 'solar' ? 'Sole' : 'Luna'} · ${dateShort.format(dateOf(q.e.jd))}`, nx = markList[i + 1];
      const txt = m ? (nx && markPair(i + 1) ? `${one(m)} e ${one(nx).toLowerCase()}` : one(m)) : ''; if (t.span.textContent !== txt) t.span.textContent = txt; });
    const sn = site().name; if (siteTag.span.textContent !== sn) siteTag.span.textContent = sn;
  }

  // ───────────────────────── inquadrature ─────────────────────────
  function freeRect() {
    const Wd = window.innerWidth, Hh = window.innerHeight, m = 22;
    const live = document.getElementById('live').getBoundingClientRect(), lay = ui.layout();
    if (Wd <= 860) return { x0: m, x1: Wd - m, y0: 96, y1: (live.height ? live.top : Hh) - m };
    return { x0: lay.left + m + 20, x1: (live.height ? live.left : Wd) - m - 20, y0: 84, y1: lay.metricsTop - m };
  }
  function fitPose(dirv, pts, pad = 0) {
    const cam = camera.clone(), rect = freeRect();
    cam.fov = FOV0; cam.updateProjectionMatrix();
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
      let lo = 0.05, hi = 200;
      for (let k = 0; k < 40; k++) { const d = Math.sqrt(lo * hi); put(d); const b = bounds(); if (b.x1 - b.x0 <= rect.x1 - rect.x0 && b.y1 - b.y0 <= rect.y1 - rect.y0) hi = d; else lo = d; }
      dist = hi; put(dist);
      const b = bounds(), wpp = (2 * dist * Math.tan((FOV0 * DEG) / 2)) / Hh;
      right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1);
      target.addScaledVector(right, -(((rect.x0 + rect.x1) / 2) - (b.x0 + b.x1) / 2) * wpp).addScaledVector(up, (((rect.y0 + rect.y1) / 2) - (b.y0 + b.y1) / 2) * wpp);
    }
    put(dist);
    return { pos: cam.position.toArray(), target: target.toArray() };
  }
  const ball = (p, r) => [V3(r, 0, 0), V3(-r, 0, 0), V3(0, r, 0), V3(0, -r, 0), V3(0, 0, r), V3(0, 0, -r)].map((d) => d.add(p));
  const follows = (id) => (eclMode() ? id === 'moon' : id === 'near');
  const followObj = () => (eclMode() ? moonPos : earthS);
  const FOV0 = camera.fov;
  let fovWant = FOV0;
  function viewPose(id) {
    if (eclMode()) {
      const m = moonPos.clone(), mh = m.clone().sub(CENTER).normalize(), side = new THREE.Vector3().crossVectors(mh, UP).normalize();
      if (id === 'earth') {
        // dal lato del Sole, un po' dall'alto: l'emisfero illuminato, con la macchia dell'ombra
        return fitPose(sunDir.clone().multiplyScalar(1).addScaledVector(UP, 0.32).addScaledVector(side, 0.12).normalize(), ball(CENTER, RS * 1.12));
      }
      if (id === 'moon' && state.exp === 'solar') {
        // come con un teleobiettivo, da una dozzina di metri dietro la Luna: la Luna davanti e la Terra con l'ombra, grandi uguali
        const up2 = new THREE.Vector3().crossVectors(side, mh).normalize();
        const pos = m.clone().addScaledVector(mh, 12).addScaledVector(side, 0.75).addScaledVector(up2, 0.35);
        const target = m.clone().lerp(CENTER, 0.5), dv = target.clone().sub(pos).normalize();
        let half = 0;
        for (const [c, r] of [[m, RMS], [CENTER, RS]]) { const q = c.clone().sub(pos), dd = q.length(); half = Math.max(half, Math.acos(Math.min(1, q.dot(dv) / dd)) + Math.asin(r / dd)); }
        return { pos: pos.toArray(), target: target.toArray(), fov: Math.min(FOV0, Math.max(3, (2 * half * 1.5) / DEG)) };
      }
      if (id === 'moon') {
        // la Luna vista dalla parte della Terra, con le sezioni dell'ombra e della penombra
        const g = lunarGeom(st), r = (g.rp + R_M) * K;
        return fitPose(mh.clone().negate().addScaledVector(side, 0.35).addScaledVector(UP, 0.3).normalize(), ball(m, Math.max(r, RMS * 3)), 10);
      }
      if (id === 'shadow') return fitPose(sunDir.clone().negate().addScaledVector(UP, 0.08).addScaledVector(side, 0.05).normalize(), ball(CENTER, RS * 1.5));
      // di lato: la Terra, la Luna e i raggi che arrivano dal Sole
      const sd = new THREE.Vector3().crossVectors(sunDir, UP).normalize();
      if (sd.dot(tA.copy(camera.position).sub(CENTER)) < 0) sd.negate();
      const pts = [...ball(CENTER, RS * 1.3), ...ball(m, RMS * 2), m.clone().addScaledVector(sunDir, 6), CENTER.clone().addScaledVector(sunDir, -2)];
      return fitPose(sd.addScaledVector(UP, 0.4).normalize(), pts, 20);
    }
    if (id === 'near') return fitPose(V3(0.35, 0.45, 0.8).normalize(), ball(earthS, ORB_M * 1.25), 10);
    const ring = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; ring.push(V3(SC.x + Math.cos(a) * (ORB_E + 0.5), SC.y, SC.z + Math.sin(a) * (ORB_E + 0.5))); }
    if (id === 'edge') return fitPose(V3(0.05, 0.12, 1).normalize(), ring);
    return fitPose(V3(0.1, 0.85, 0.75).normalize(), ring);
  }
  function setView(id, instant = false) {
    if (!VIEWS[state.exp].some((v) => v[0] === id)) id = VIEWS[state.exp][0][0];
    view = id;
    const v = viewPose(id);
    fovWant = v.fov || FOV0;
    if (instant) { camera.fov = fovWant; camera.updateProjectionMatrix(); }
    followPrev = follows(id) ? followObj().clone() : null;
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
    if (k === ' ' || k === 'p') { e.preventDefault(); if (e.target instanceof HTMLButtonElement) e.target.blur(); togglePause(); }
    else if (k === 'r') restart(); else if (k === 'h') ui.togglePanel();
    else if (k === 'f') document.getElementById('fullscreen').click();
    else if (k >= '1' && k <= String(vs.length)) setView(vs[Number(k) - 1][0]);
  });

  // ───────────────────────── il cielo nel riquadro ─────────────────────────
  const SK = ui.sky, g = SK.ctx;
  let moonDisk = null;
  /** La faccia visibile della Luna, dalla fotografia: un disco 128 × 128 in proiezione ortografica. */
  function makeMoonDisk() {
    const img = rig.moonMat.map?.image; if (!img) return;
    const src = document.createElement('canvas'); src.width = 512; src.height = 256;
    const sg = src.getContext('2d'); sg.drawImage(img, 0, 0, 512, 256);
    const sd = sg.getImageData(0, 0, 512, 256).data, N = 128;
    const c = document.createElement('canvas'); c.width = c.height = N;
    const cg = c.getContext('2d'), out = cg.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / (N / 2) - 1, v = 1 - (y + 0.5) / (N / 2), r2 = u * u + v * v, i = (y * N + x) * 4;
      if (r2 > 1) continue;
      const z = Math.sqrt(1 - r2), lat = Math.asin(v), lon = Math.atan2(u, z);
      const sx = Math.min(511, Math.floor((0.5 + lon / (2 * Math.PI)) * 512)), sy = Math.min(255, Math.floor((0.5 - lat / Math.PI) * 256)), j = (sy * 512 + sx) * 4;
      const k = 0.78 + 0.22 * z;
      out.data[i] = sd[j] * k; out.data[i + 1] = sd[j + 1] * k; out.data[i + 2] = sd[j + 2] * k; out.data[i + 3] = 255;
    }
    cg.putImageData(out, 0, 0);
    moonDisk = c;
  }
  const lerpC = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const timeFmt = {};
  function localTime(jdv) {
    const s = site(), d = dateOf(jdv);
    if (s.tz) { const f = timeFmt[s.tz] || (timeFmt[s.tz] = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: s.tz })); return f.format(d); }
    const m = ((((d.getUTCHours() * 60 + d.getUTCMinutes() + Math.round(s.lon * 4)) % 1440) + 1440) % 1440);
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }
  // tre protuberanze: angolo sul bordo, altezza e larghezza in raggi del Sole
  const PROMS = [[3.3, 0.09, 0.05], [0.55, 0.06, 0.04], [4.6, 0.07, 0.035]];
  /**
   * La corona, calcolata una volta pixel per pixel: luminosissima a ridosso del bordo (decresce come r⁻⁹), poi un alone esteso (r⁻³)
   * più lungo verso l'equatore del Sole, con filamenti radiali appena accennati. Nessun raggio disegnato: tutto sfuma.
   */
  const coronaCache = {};
  function coronaImage(R) {
    if (coronaCache[R]) return coronaCache[R];
    const ext = 4.4, N = Math.ceil(2 * ext * R), c = document.createElement('canvas'); c.width = c.height = N;
    const cg = c.getContext('2d'), img = cg.createImageData(N, N), D = img.data;
    // i filamenti: una somma di onde in angolo, ampiezze e fasi fisse
    const waves = []; for (let k = 5; k <= 46; k++) waves.push([k, ((k * 7919) % 1000) / 1000 * 6.283, 0.55 / Math.sqrt(k) * (0.4 + (((k * 104729) % 97) / 97))]);
    const NA = 2048, FIB = new Float32Array(NA);
    for (let n = 0; n < NA; n++) { const th = (n / NA) * 6.2832 - Math.PI; for (const [k, ph, am] of waves) FIB[n] += am * Math.sin(k * th + ph); }
    const eq = 0.35;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = (x + 0.5 - N / 2) / R, dy = (y + 0.5 - N / 2) / R, d = Math.hypot(dx, dy);
      if (d < 0.985 || d > ext) continue;
      const th = Math.atan2(dy, dx);
      const fib = FIB[Math.min(NA - 1, Math.floor(((th + Math.PI) / 6.2832) * NA))];
      const streamer = 0.72 + 0.42 * Math.cos(th - eq) ** 2 + 0.06 * Math.sin(3 * th + 1.1);
      const reach = Math.min(1, (d - 1) / 0.6);
      const inner = Math.pow(d, -9), outer = 0.6 * Math.pow(d, -3) * streamer * (1 + 0.16 * fib * reach);
      const I = (inner + outer) * (1 - smooth(ext * 0.7, ext, d));
      const a = 1 - Math.exp(-I * 1.7), t = Math.min(1, (d - 1) / 1.6), i = (y * N + x) * 4;
      D[i] = 255 - 22 * t; D[i + 1] = 246 - 10 * t; D[i + 2] = 230 + 22 * t; D[i + 3] = Math.round(255 * Math.min(1, a));
    }
    cg.putImageData(img, 0, 0);
    return (coronaCache[R] = c);
  }
  /** La parte del Sole (cx, cy, R) non coperta dalla Luna (mx, my, rm), come tracciato da riempire con 'evenodd'. */
  function crescentPath(cx, cy, R, mx, my, rm) {
    const dd = Math.hypot(mx - cx, my - cy);
    g.beginPath();
    if (dd + rm <= R) { g.arc(cx, cy, R, 0, Math.PI * 2); g.moveTo(mx + rm, my); g.arc(mx, my, rm, 0, Math.PI * 2); return; }   // l'anello
    const phi = Math.atan2(my - cy, mx - cx), al = Math.acos(Math.max(-1, Math.min(1, (dd * dd + R * R - rm * rm) / (2 * dd * R))));
    const s0 = phi + al, s1 = phi + 2 * Math.PI - al;
    g.arc(cx, cy, R, s0, s1);
    const a1 = Math.atan2(cy + R * Math.sin(s1) - my, cx + R * Math.cos(s1) - mx), a2 = Math.atan2(cy + R * Math.sin(s0) - my, cx + R * Math.cos(s0) - mx);
    const psi = Math.atan2(cy - my, cx - mx), span = (((a1 - a2) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const ccw = Math.cos(a1 - span / 2 - psi) > 0;
    g.arc(mx, my, rm, a1, a2, ccw);
    g.closePath();
  }
  function drawSolarSky() {
    const W = SK.W(), H = SK.H(), s = site(), q = skyAt(st, s.lat, s.lon);
    const alt = q.altS, day = smooth(-0.11, 0.06, alt), cov = q.cover, total = cov >= 0.99999 && q.rm >= q.rs;
    // l'occhio si adatta: il cielo cala poco finché resta una falce di Sole, poi in fretta negli ultimi istanti;
    // nella totalità è un crepuscolo blu scuro, non la notte
    const lit = Math.min(1, Math.max(0.16, 1 + Math.log10(Math.max(1e-5, 1 - cov)) / 4));
    const light = day * (total ? 0 : lit);
    const R = 66, sc = R / q.rs, cx = W / 2, cy = H / 2 + 6, mx = cx + q.mx * sc, my = cy - q.my * sc, rm = q.rm * sc;
    const hy = cy + Math.tan(alt) * sc;
    const skyTop = total ? lerpC('#070a14', '#16223a', day) : lerpC('#070a14', '#4f8fd6', light), skyLow = total ? lerpC('#070a14', '#2a3a58', day) : lerpC('#0b0f1b', '#8fbdee', light);
    const sky = g.createLinearGradient(0, 0, 0, Math.min(H, Math.max(40, hy)));
    sky.addColorStop(0, skyTop); sky.addColorStop(1, skyLow);
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    if (total && day > 0 && hy < H + 60) {
      // tutt'intorno all'orizzonte la luce dei luoghi fuori dall'ombra: un tramonto a 360°
      const tw = g.createLinearGradient(0, hy - 110, 0, hy);
      tw.addColorStop(0, 'rgba(255,170,90,0)'); tw.addColorStop(0.7, `rgba(255,160,85,${0.28 * day})`); tw.addColorStop(1, `rgba(255,196,120,${0.55 * day})`);
      g.fillStyle = tw; g.fillRect(0, hy - 110, W, 110);
    }
    // la corona, centrata sul Sole: si intravede negli ultimi istanti e domina nella totalità
    const kc = total ? 1 : smooth(0.99, 0.99995, cov) * 0.6;
    if (kc > 0 && day > 0) { const cimg = coronaImage(R); g.save(); g.globalAlpha = kc * Math.max(0.35, day); g.drawImage(cimg, cx - cimg.width / 2, cy - cimg.height / 2); g.restore(); }
    if (!total && day > 0) {
      const glow = g.createRadialGradient(cx, cy, R, cx, cy, R * 3.4);
      glow.addColorStop(0, `rgba(255,250,230,${0.55 * day * (1 - cov) ** 0.6})`); glow.addColorStop(1, 'rgba(255,250,230,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(cx, cy, R * 3.4, 0, Math.PI * 2); g.fill();
    }
    const sunG = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    sunG.addColorStop(0, '#fffdf2'); sunG.addColorStop(0.7, '#fff2c6'); sunG.addColorStop(1, '#ffc96b');
    g.fillStyle = sunG; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    // la Luna nuova non si vede nel cielo: solo la parte davanti al Sole, nera; nella totalità tutto il disco, contro la corona
    if (q.d < q.rs + q.rm) {
      if (!total && cov > 0.85) {
        // l'ultima falce, sottilissima, abbaglia ancora: il bagliore nasce dalla falce scoperta e cresce mentre si assottiglia
        const glare = smooth(0.85, 0.999, cov);
        const ux = cx - mx, uy = cy - my, ul = Math.hypot(ux, uy) || 1, fx = cx + (ux / ul) * R * 0.92, fy = cy + (uy / ul) * R * 0.92, fr = R * (0.9 + 1.6 * glare);
        const fg = g.createRadialGradient(fx, fy, 0, fx, fy, fr);
        fg.addColorStop(0, `rgba(255,250,236,${0.7 * glare})`); fg.addColorStop(0.35, `rgba(255,248,230,${0.3 * glare})`); fg.addColorStop(1, 'rgba(255,248,230,0)');
        g.fillStyle = fg; g.beginPath(); g.arc(fx, fy, fr, 0, Math.PI * 2); g.fill();
        g.save(); g.fillStyle = '#fffaf0';
        for (const [b, al] of [[36, 0.6], [16, 0.85], [6, 1]]) {
          g.shadowColor = `rgba(255,246,225,${al * (0.4 + 0.6 * glare)})`; g.shadowBlur = b * (0.5 + glare);
          crescentPath(cx, cy, R, mx, my, rm); g.fill('evenodd');
        }
        g.restore();
      }
      g.save();
      if (!total) { g.beginPath(); g.arc(cx, cy, R + 0.5, 0, Math.PI * 2); g.clip(); }
      g.fillStyle = '#06070a'; g.beginPath(); g.arc(mx, my, rm, 0, Math.PI * 2); g.fill();
      g.restore();
      if (total) {
        // le protuberanze: fiamme rosa appena oltre il bordo del Sole, visibili dove la Luna lo copre di meno
        g.save(); g.beginPath(); g.rect(0, 0, W, H); g.arc(mx, my, rm, 0, Math.PI * 2); g.clip('evenodd');
        for (const [a, h, w] of PROMS) {
          const px = cx + Math.cos(a) * R * (1 + h * 0.5), py = cy - Math.sin(a) * R * (1 + h * 0.5), rr = R * Math.max(h, w);
          const pg = g.createRadialGradient(px, py, 0, px, py, rr);
          pg.addColorStop(0, 'rgba(255,120,150,0.85)'); pg.addColorStop(0.5, 'rgba(240,80,120,0.35)'); pg.addColorStop(1, 'rgba(230,60,110,0)');
          g.fillStyle = pg; g.beginPath(); g.arc(px, py, rr, 0, Math.PI * 2); g.fill();
        }
        g.restore();
      }
    }
    // l'orizzonte, se è nel riquadro
    if (hy < H) {
      const top = Math.max(0, hy);
      const gg = g.createLinearGradient(0, top, 0, H); gg.addColorStop(0, '#273024'); gg.addColorStop(1, '#141a13');
      g.fillStyle = gg; g.fillRect(0, top, W, H - top);
      if (hy > 30) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, hy); g.lineTo(W, hy); g.stroke(); }
    }
    ui.pill(`Da ${s.name}`, 16, 34);
    ui.pill(alt > -0.0145 ? `Sole alto ${fmt.num(alt / DEG, 0)}°` : 'Sole sotto l\'orizzonte', W - 16, 34, 'right');
    ui.pill(total ? 'totalità' : cov > 0 ? `coperto ${fmt.num(cov * 100, cov > 0.99 ? 1 : 0)} %` : 'nessuna eclissi qui, ora', 16, H - 16);
    ui.pill(`ora locale ${localTime(jd)}`, W - 16, H - 16, 'right');
  }
  function drawLunarSky() {
    const W = SK.W(), H = SK.H(), lg = lunarGeom(st), e = ecl(), lc = lunarCurve(e);
    g.fillStyle = '#0b0d12'; g.fillRect(0, 0, W, H);
    // il piano perpendicolare all'asse dell'ombra: a destra l'ovest, in su il nord dell'eclittica
    const a = lg.a, n0 = [0, 0, 1], nn = V.sub(n0, V.scale(a, V.dot(n0, a))), n = V.scale(nn, 1 / V.len(nn));
    const r = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]];
    const sc = (H / 2 - 40) / lg.rp, cx = W / 2, cy = H / 2 + 6;
    const P = (perp) => [cx + V.dot(perp, r) * sc, cy - V.dot(perp, n) * sc];
    g.fillStyle = 'rgba(150,160,182,0.13)'; g.strokeStyle = 'rgba(190,200,220,0.55)'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(cx, cy, lg.rp * sc, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = 'rgba(150,46,24,0.42)'; g.strokeStyle = '#e06a48';
    g.beginPath(); g.arc(cx, cy, lg.ru * sc, 0, Math.PI * 2); g.fill(); g.stroke();
    // il cammino della Luna, dall'ingresso all'uscita dalla penombra
    g.save(); g.setLineDash([6, 7]); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1.6; g.beginPath();
    lc.t.forEach((t, i) => { if (i % 4) return; const p = P(lunarGeom(at(t)).perp); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
    g.stroke(); g.restore();
    // la Luna, con la luce che le arriva punto per punto
    const [mx, my] = P(lg.perp), rm = R_M * sc;
    if (moonDisk) g.drawImage(moonDisk, mx - rm, my - rm, rm * 2, rm * 2); else { g.fillStyle = '#d8d4cc'; g.beginPath(); g.arc(mx, my, rm, 0, Math.PI * 2); g.fill(); }
    g.save(); g.beginPath(); g.arc(mx, my, rm, 0, Math.PI * 2); g.clip(); g.globalCompositeOperation = 'multiply';
    const Ds = V.len(st.sun), rsA = R_S / Ds, reA = (R_E * 1.01) / lg.z, N = 26, cell = (2 * rm) / N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const px = mx - rm + (i + 0.5) * cell, py = my - rm + (j + 0.5) * cell, dx = (px - cx) / sc, dy = (cy - py) / sc;
      const v = 1 - covered(rsA, reA, Math.hypot(dx, dy) / lg.z), red = smooth(0.35, 1, 1 - v) * 0.42;
      g.fillStyle = `rgb(${Math.min(255, 255 * (v + red))},${Math.min(255, 255 * (v + red * 0.34))},${Math.min(255, 255 * (v + red * 0.13))})`;
      g.fillRect(px - cell / 2, py - cell / 2, cell + 0.6, cell + 0.6);
    }
    g.restore();
    g.font = `500 19px ${ui.MONO}`; g.textAlign = 'center';
    g.fillStyle = 'rgba(205,212,228,0.85)'; g.fillText('penombra', cx, cy - lg.rp * sc + 22);
    g.fillStyle = '#f0a08a'; g.fillText('ombra', cx, cy - lg.ru * sc + 22);
    const s = site(), q = skyAt(st, s.lat, s.lon);
    ui.pill('L\'ombra della Terra dove passa la Luna', 16, 34);
    ui.pill(q.altM > -0.005 ? `Da ${s.name}: Luna alta ${fmt.num(q.altM / DEG, 0)}°` : `Da ${s.name} la Luna è sotto l'orizzonte`, 16, H - 16);
    ui.pill('nord in alto', W - 16, H - 16, 'right');
  }
  function drawSeasonSky() {
    const W = SK.W(), H = SK.H();
    g.fillStyle = '#0b0d12'; g.fillRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2 + 10, kx = (W - 60) / 360, ky = (H / 2 - 50) / 6;
    const X = (e) => cx + e * kx, Y = (b) => cy - b * ky;
    // l'eclittica e le tacche di latitudine
    g.strokeStyle = 'rgba(255,210,122,0.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(20, cy); g.lineTo(W - 20, cy); g.stroke();
    g.font = `500 19px ${ui.MONO}`; g.fillStyle = 'rgba(205,212,228,0.7)'; g.textAlign = 'left';
    for (const b of [5, -5]) { g.strokeStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.moveTo(20, Y(b)); g.lineTo(W - 20, Y(b)); g.stroke(); g.fillText(`${b > 0 ? '+' : '−'}5°`, 24, Y(b) - 6); }
    // il Sole al centro e l'ombra della Terra ai due bordi (dalla parte opposta del cielo)
    // i raggi dell'ombra e della penombra alla distanza della Luna
    const zm = V.len(st.moon), Dsun = V.len(st.sun), ru = R_E * 1.01 - (zm * (R_S - R_E)) / Dsun, rpn = R_E * 1.01 + (zm * (R_S + R_E)) / Dsun;
    for (const x of [X(-180), X(180)]) {
      g.fillStyle = 'rgba(150,160,182,0.16)'; g.beginPath(); g.arc(x, cy, (rpn / zm / DEG) * ky, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(150,46,24,0.55)'; g.beginPath(); g.arc(x, cy, (ru / zm / DEG) * ky, 0, Math.PI * 2); g.fill();
    }
    const rs = (Math.asin(R_S / V.len(st.sun)) / DEG) * ky;
    const sg = g.createRadialGradient(cx, cy, 0, cx, cy, rs * 4); sg.addColorStop(0, 'rgba(255,240,200,0.9)'); sg.addColorStop(0.25, 'rgba(255,220,150,0.35)'); sg.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = sg; g.beginPath(); g.arc(cx, cy, rs * 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff4d6'; g.beginPath(); g.arc(cx, cy, rs, 0, Math.PI * 2); g.fill();
    // la traccia della Luna: le ultime tre settimane, e la prossima
    const wrap = (x) => ((((x + 180) % 360) + 360) % 360) - 180;
    g.lineWidth = 2;
    for (const [t0, t1, c, dash] of [[jd - 22, jd, 'rgba(201,214,234,0.85)', []], [jd, jd + 6, 'rgba(201,214,234,0.35)', [5, 6]]]) {
      g.strokeStyle = c; g.setLineDash(dash); g.beginPath();
      let prev = null;
      for (let t = t0; t <= t1 + 1e-9; t += 0.25) { const s = at(t), e = wrap(s.m.lon - s.s.lon), x = X(e), y = Y(s.m.lat); if (prev !== null && Math.abs(e - prev) < 90) g.lineTo(x, y); else g.moveTo(x, y); prev = e; }
      g.stroke();
    }
    g.setLineDash([]);
    const e = wrap(st.m.lon - st.s.lon), rmA = (Math.asin(R_M / V.len(st.moon)) / DEG) * ky;
    g.fillStyle = '#e8e4dc'; g.beginPath(); g.arc(X(e), Y(st.m.lat), Math.max(rmA, 4), 0, Math.PI * 2); g.fill();
    g.font = `600 19px ${ui.MONO}`; g.textAlign = 'center'; g.fillStyle = '#e8e4dc'; g.fillText('Luna', X(e), Y(st.m.lat) - 14);
    g.fillStyle = '#ffd27a'; g.fillText('Sole', cx, cy + 34);
    g.fillStyle = '#f0a08a'; g.textAlign = 'left'; g.fillText('ombra', 24, cy + 34); g.textAlign = 'right'; g.fillText('ombra', W - 24, cy + 34);
    ui.pill('La Luna vista dalla Terra, rispetto al Sole', 16, 34);
    ui.pill('altezze ×20', W - 16, H - 16, 'right');
  }

  // ───────────────────────── grafici ─────────────────────────
  const dot = (x, y, color, extra = {}) => ({ x, y, color, r: 7, ring: '#ffffff', ...extra });
  const diamCache = { key: '' };
  function monthTicks(t0, t1, ref, unit = 1) {
    const out = [], d = dateOf(t0);
    let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
    // su più di un anno un mese ogni tre (gennaio con l'anno), altrimenti le scritte si accavallano
    const n = (t1 - t0) / 30.44, step = n > 16 ? 3 : n > 9 ? 2 : 1;
    for (;;) { if (m > 11) { m = 0; y++; } const j = jdOf(new Date(Date.UTC(y, m, 1))); if (j > t1) break; if (m % step === 0) out.push([(j - ref) / unit, m === 0 && step > 1 ? `${MONTHS[0]} ${String(y).slice(2)}` : MONTHS[m]]); m++; }
    return out;
  }
  function drawPlot() {
    plotDirty = false;
    const k = state.plotKind;
    if (k === 'obsc') {
      const e = cur.solar, c = localOf(e), xs = c.t.map((t) => (t - e.jd) * 24);
      const vis = c.cover.map((v, i) => (c.alt[i] > -0.0145 ? v * 100 : null)), low = c.cover.map((v, i) => (c.alt[i] <= -0.0145 ? v * 100 : null));
      const q = skyAt(st, site().lat, site().lon), now = (jd - e.jd) * 24;
      const bands = c.c2 ? [{ x0: (c.c2 - e.jd) * 24, x1: (c.c3 - e.jd) * 24, color: 'rgba(255,200,97,0.35)' }] : [];
      const leg = c.c2 ? `${c.ring ? 'anello' : 'totalità'} per ${fmt.dur((c.c3 - c.c2) * 86400)}` : `massimo ${fmt.num(c.best * 100, c.best > 0.99 ? 1 : 0)} %`;
      ui.drawPlot({ series: [{ x: xs, y: low, color: '#9aa1ab', width: 2.4, dash: [6, 6] }, { x: xs, y: vis, color: '#b07a12', width: 3.2 }], bands,
        points: now >= xs[0] && now <= xs[xs.length - 1] ? [dot(now, q.cover * 100, '#b07a12')] : [], vlines: [{ x: now, color: 'rgba(42,47,54,0.35)' }],
        X0: xs[0], X1: xs[xs.length - 1], Y0: 0, Y1: 112, xLabel: 'ore dal massimo', yLabel: `Sole coperto da ${site().name} (%)`, legend: [[leg, '#5d6570']] });
    } else if (k === 'shadow') {
      const e = cur.lunar, c = lunarCurve(e), xs = c.t.map((t) => (t - e.jd) * 24), ys = c.d.map((d) => d / 1000), gq = c.g, now = (jd - e.jd) * 24;
      ui.drawPlot({ series: [{ x: xs, y: ys, color: '#c2482a', width: 3.2 }], points: now >= xs[0] && now <= xs[xs.length - 1] ? [dot(now, lunarGeom(st).d / 1000, '#c2482a')] : [],
        hlines: [{ y: (gq.rp + R_M) / 1000, color: 'rgba(42,47,54,0.4)', label: 'tocca la penombra' }, { y: (gq.ru + R_M) / 1000, color: 'rgba(194,72,42,0.55)', label: 'tocca l\'ombra', ink: '#a33d22' }, ...(gq.ru > R_M ? [{ y: (gq.ru - R_M) / 1000, color: 'rgba(194,72,42,0.8)', label: 'tutta nell\'ombra', ink: '#a33d22' }] : [])],
        X0: xs[0], X1: xs[xs.length - 1], Y0: 0, Y1: Math.max(...ys) * 1.12, xLabel: 'ore dal massimo', yLabel: 'dall\'asse dell\'ombra (migliaia di km)' });
    } else if (k === 'diam') {
      const key = `${Math.round(jd / 15)}`;
      if (diamCache.key !== key) {
        const t0 = jd - 182, t1 = jd + 182, t = [], dm = [], ds = [], news = [];
        for (let x = t0; x <= t1; x += 0.5) { const s = at(x); t.push(x); dm.push(((2 * Math.asin(R_M / V.len(s.moon))) / DEG) * 60); ds.push(((2 * Math.asin(R_S / V.len(s.sun))) / DEG) * 60); }
        for (let n = syzygy(t0 + 15, 0); n < t1; n = syzygy(n + SYNODIC, 0)) if (n > t0) { const s = at(n); news.push([n, ((2 * Math.asin(R_M / V.len(s.moon))) / DEG) * 60, ALL.find((e) => e.kind === 'solar' && Math.abs(e.jd - n) < 1)]); }
        Object.assign(diamCache, { key, ref: jd, t, dm, ds, news, t0, t1 });
      }
      const c = diamCache, xs = c.t.map((x) => x - c.ref), s = st;
      const pts = c.news.map(([n, d, e]) => (e ? dot(n - c.ref, d, e.type === 'annular' ? '#b07a12' : '#2a2f36', { r: 7, label: TYPE[e.type].toLowerCase(), ink: '#2a2f36' }) : { x: n - c.ref, y: d, color: null, ring: '#4f8dff', r: 5, ringW: 2 }));
      pts.push(dot(jd - c.ref, ((2 * Math.asin(R_M / V.len(s.moon))) / DEG) * 60, '#4f8dff'));
      ui.drawPlot({ series: [{ x: xs, y: c.ds, color: '#e0a020', width: 3.2 }, { x: xs, y: c.dm, color: '#4f8dff', width: 2.6 }], points: pts, vlines: [{ x: jd - c.ref, color: 'rgba(42,47,54,0.3)' }],
        X0: xs[0], X1: xs[xs.length - 1], Y0: 28.8, Y1: 35.2, xt: monthTicks(c.t0, c.t1, c.ref), xLabel: '', yLabel: 'diametro apparente (′)', legend: [['Luna', '#4f8dff'], ['Sole', '#c08410'], ['○ luna nuova', '#5d6570']] });
    } else {
      // la latitudine della Luna per due anni, con le lune nuove e piene
      const key = `${Math.round(jd / 10)}`;
      if (diamCache.bkey !== key) {
        const t0 = jd - 300, t1 = jd + 430, t = [], b = [], marks = [];
        for (let x = t0; x <= t1; x += 0.5) { t.push(x); b.push(at(x).m.lat); }
        for (const [ph, kind] of [[0, 'solar'], [180, 'lunar']]) for (let n = syzygy(t0 + 15, ph); n < t1; n = syzygy(n + SYNODIC, ph)) if (n > t0) marks.push([n, at(n).m.lat, kind, ALL.find((e) => e.kind === kind && Math.abs(e.jd - n) < 1)]);
        Object.assign(diamCache, { bkey: key, bref: jd, bt: t, bb: b, bm: marks, bt0: t0, bt1: t1 });
      }
      const c = diamCache, xs = c.bt.map((x) => x - c.bref);
      const pts = c.bm.map(([n, b, kind, e]) => (e ? dot(n - c.bref, b, kind === 'solar' ? '#d39a1a' : '#c2482a', { r: e.type === 'penumbral' ? 6 : 8 }) : { x: n - c.bref, y: b, color: kind === 'solar' ? '#2a2f36' : null, ring: kind === 'solar' ? null : '#2a2f36', r: 4.5, ringW: 2 }));
      ui.drawPlot({ series: [{ x: xs, y: c.bb, color: '#7d8aa0', width: 2.2 }], points: pts, vlines: [{ x: jd - c.bref, color: 'rgba(42,47,54,0.35)' }], hlines: [{ y: 0, color: 'rgba(176,122,18,0.6)' }],
        X0: xs[0], X1: xs[xs.length - 1], Y0: -6.2, Y1: 7.4, xt: monthTicks(c.bt0, c.bt1, c.bref), xLabel: '', yLabel: 'latitudine della Luna (°)',
        legend: [['● nuova', '#2a2f36'], ['○ piena', '#2a2f36'], ['eclissi di Sole', '#b07a12'], ['di Luna', '#c2482a']] });
    }
  }

  // ───────────────────────── l'elenco, il titolo, le misure ─────────────────────────
  const dateFmt = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const clockFmt = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC' });
  function noteOf(e) {
    if (e.kind === 'solar') {
      if (e.maxDur) return `${e.type === 'annular' ? 'anello' : 'totalità'} fino a ${fmt.dur(e.maxDur)}`;
      return `vista solo verso il polo ${e.gamma > 0 ? 'nord' : 'sud'}`;
    }
    if (e.type === 'total') return `totalità ${fmt.dur((e.u3 - e.u2) * 86400)}`;
    if (e.type === 'partial') return `${fmt.num(e.umag * 100, 0)} % della Luna nell'ombra`;
    return 'la Luna sfiora solo la penombra';
  }
  function updateList() {
    listDirty = false;
    if (state.exp === 'seasons') {
      const rows = ALL.filter((e) => e.jd > jd - 200 && e.jd < jd + 800).slice(0, 14).map((e) => [String(e.jd), dateFmt.format(dateOf(e.jd)), `${e.kind === 'solar' ? 'Di Sole' : 'Di Luna'} · ${TYPE[e.type].toLowerCase()}`, noteOf(e), e.jd < today, false]);
      ui.setList(rows, 'Le eclissi vicine');
      return;
    }
    const rows = ofKind(state.exp).map((e) => [String(e.jd), dateFmt.format(dateOf(e.jd)), TYPE[e.type], noteOf(e), e.jd < today, e === ecl()]);
    ui.setList(rows, state.exp === 'solar' ? 'Le eclissi di Sole' : 'Le eclissi di Luna');
  }
  const kmTxt = (km) => `${fmt.num(Math.round(km / 100) * 100, 0)} <small>km</small>`;
  function hud() {
    const e = state.exp;
    ui.setButtons({ go: paused ? (ended ? 'Ancora' : 'Riprendi') : 'Pausa', lit: !paused });
    ui.setStatus(ended ? 'finita' : paused ? 'in pausa' : 'in moto', !paused);
    const d = dateOf(jd);
    if (e === 'seasons') {
      ui.setTitle('Le stagioni delle eclissi');
      ui.setClock(dateFmt.format(d));
      const age = ((((st.m.lon - st.s.lon) % 360) + 360) % 360) / 360 * SYNODIC;
      ui.setSide(`1 s = ${SPEEDS_TXT[state.speedS]}`, age < 1.5 || age > SYNODIC - 1.5 ? 'luna nuova' : Math.abs(age - SYNODIC / 2) < 1.5 ? 'luna piena' : age < SYNODIC / 2 ? 'luna crescente' : 'luna calante');
      const sunNode = Math.min(...[0, 180, 360].map((x) => Math.abs((((st.s.lon - st.m.node) % 360) + 360) % 360 - x)));
      const next = ALL.find((q) => q.jd > jd);
      ui.setMetrics([
        { k: 'Età della Luna', v: `${fmt.num(age, 1)} <small>giorni</small>`, s: `dalla luna nuova; un mese dura ${fmt.num(SYNODIC, 2)}` },
        { k: 'Latitudine della Luna', v: `${st.m.lat >= 0 ? '+' : ''}${fmt.num(st.m.lat, 2)}°`, s: st.m.lat >= 0 ? 'sopra l\'eclittica' : 'sotto l\'eclittica' },
        { k: 'Il Sole dal nodo', v: `${fmt.num(sunNode, 0)}°`, s: sunNode < 17 ? '<b>stagione delle eclissi</b>' : 'fuori stagione: niente eclissi' },
        { k: 'Prossima eclissi', v: next ? dateFmt.format(dateOf(next.jd)) : '—', s: next ? `${next.kind === 'solar' ? 'di Sole' : 'di Luna'}, ${TYPE_ADJ[next.type]}, fra ${fmt.num(next.jd - jd, 0)} giorni` : '' },
        { k: 'I nodi arretrano', p: 2, v: '19,3° <small>l\'anno</small>', s: 'un giro in 18,6 anni' },
      ]);
      return;
    }
    const ec = ecl(), s = site();
    ui.setTitle(`Eclissi ${e === 'solar' ? 'di Sole' : 'di Luna'} ${TYPE_ADJ[ec.type]}`);
    ui.setClock(`${clockFmt.format(d)}<small>UT</small>`);
    const rel = (jd - ec.jd) * 1440, relTxt = Math.abs(rel) < 0.5 ? 'al massimo' : rel < 0 ? `massimo fra ${fmt.dur(-rel * 60)}` : `massimo ${fmt.dur(rel * 60)} fa`;
    ui.setSide(`${dateFmt.format(d)} · 1 s = ${SPEED_TXT[state.speed]}`, relTxt);
    const dm = V.len(st.moon);
    if (e === 'solar') {
      const q = skyAt(st, s.lat, s.lon), c = localOf(ec), ratio = q.rm / q.rs;
      const here = c.c2 ? { k: c.ring ? 'Anello qui' : 'Totalità qui', v: fmt.dur((c.c3 - c.c2) * 86400), s: `dalle ${localTime(c.c2)} alle ${localTime(c.c3 + 1 / 1440)}, ora locale` } : { k: 'Il massimo qui', v: `${fmt.num(c.best * 100, c.best > 0.99 ? 1 : 0)} %`, s: c.altBest > 0 ? `alle ${localTime(c.tBest)}, ora locale` : 'ma il Sole è sotto l\'orizzonte' };
      ui.setMetrics([
        { k: `Coperto, da ${s.name}`, v: `${fmt.num(q.cover * 100, q.cover > 0.99 && q.cover < 1 ? 1 : 0)} %`, s: q.cover >= 0.99999 && ratio >= 1 ? '<b>totalità</b>' : q.cover > 0 && q.d < q.rs - q.rm ? '<b>l\'anello</b>' : q.cover > 0 ? 'del disco del Sole' : 'la Luna non tocca il Sole' },
        { k: 'Luna / Sole', v: fmt.num(ratio, 3), s: ratio >= 1 ? 'la Luna appare più grande: può coprirlo' : 'la Luna appare più piccola: resta un anello' },
        { k: 'Distanza della Luna', v: kmTxt(dm), s: 'fra 356 500 e 406 700 km' },
        { k: `Sole, da ${s.name}`, v: `${fmt.num(q.altS / DEG, 0)}°`, s: q.altS > 0 ? 'sopra l\'orizzonte' : 'sotto l\'orizzonte' },
        { ...here, p: 2 },
      ]);
    } else {
      const lg = lunarGeom(st), q = skyAt(st, s.lat, s.lon), inU = covered(R_M, lg.ru, lg.d);
      const Ds = V.len(st.sun), seen = 1 - covered(R_S / Ds, (R_E * 1.01) / lg.z, lg.d / lg.z);
      ui.setMetrics([
        { k: 'Luna nell\'ombra', v: `${fmt.num(inU * 100, 0)} %`, s: inU >= 0.9999 ? '<b>totalità</b>' : inU > 0 ? 'eclissi parziale' : lg.d < lg.rp + R_M ? 'solo nella penombra' : 'fuori dall\'ombra' },
        { k: 'Sole visto dalla Luna', v: `${fmt.num(seen * 100, 0)} %`, s: seen < 0.001 ? 'il resto è luce rossa dell\'atmosfera' : 'il resto è coperto dalla Terra' },
        { k: 'Magnitudine', v: fmt.num(ec.umag, 3), s: ec.type === 'total' ? `totalità ${fmt.dur((ec.u3 - ec.u2) * 86400)}` : ec.type === 'partial' ? 'la frazione del diametro nell\'ombra' : 'negativa: l\'ombra non la tocca' },
        { k: 'Distanza della Luna', v: kmTxt(dm), s: `ombra larga ${fmt.num((2 * lg.ru) / 1000, 1)} mila km` },
        { k: `Luna, da ${s.name}`, p: 2, v: `${fmt.num(q.altM / DEG, 0)}°`, s: q.altM > 0 ? `sopra l'orizzonte · ${localTime(jd)}` : `sotto l'orizzonte · ${localTime(jd)}` },
      ]);
    }
  }

  // ───────────────────────── ciclo principale ─────────────────────────
  let last = performance.now() / 1000, fpsEma = 60, hudTimer = 0, skyTimer = 0;
  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000, rawDt = now - last, dt = Math.min(Math.max(rawDt, 0), 0.05);
    last = now;
    const w = window.innerWidth, hh = window.innerHeight;
    const rate = eclMode() ? state.speed / 86400 : state.speedS, dJd = paused ? 0 : dt * rate;
    // a fine eclissi il tempo si ferma da solo
    if (eclMode() && !paused) { const end = (ecl().p4 ?? ecl().jd) + 12 / 1440; if (jd < end && jd + dJd >= end) { paused = true; ended = true; } }
    if (!paused) jd += dJd;
    st = at(jd);
    if (eclMode()) placeEcl(); else placeSch(dt, dJd);
    if (pendingView) { setView(pendingView); pendingView = null; }
    stage.outlined = state.outline ? [eclMode() ? rig.moon : rig.sMoon] : [];
    if (Math.abs(camera.fov - fovWant) > 1e-3) { camera.fov += (fovWant - camera.fov) * Math.min(1, dt * 3.5); camera.updateProjectionMatrix(); }
    stage.update(dt);
    if (followPrev) {
      const p = followObj(), d = p.clone().sub(followPrev);
      camera.position.add(d); stage.controls.target.add(d); followPrev.copy(p);
      if (stage._tween) for (const q of [stage._tween.p0, stage._tween.p1, stage._tween.q0, stage._tween.q1]) q.add(d);
    }
    // il cielo, le stelle e il Sole lontano seguono la telecamera
    stage.sky.position.copy(camera.position); rig.stars.position.copy(camera.position);
    if (eclMode()) rig.placeSun(camera.position, sunDir, sunR);
    markLabels();
    tags.update(camera, w, hh, state.labels);
    stage.render();
    fpsEma += (1 / Math.max(rawDt, 1e-3) - fpsEma) * 0.06;
    hudTimer += dt; skyTimer += dt;
    if (skyTimer > 0.05) { skyTimer = 0; if (state.exp === 'solar') drawSolarSky(); else if (state.exp === 'lunar') drawLunarSky(); else drawSeasonSky(); }
    if (hudTimer > 0.1) {
      hudTimer = 0; ui.setFps(Math.round(fpsEma)); hud();
      if (listDirty) updateList();
      if (plotDirty || !paused) drawPlot();
    }
  }

  // ───────────────────────── avvio ─────────────────────────
  stage.setQuality(state.quality);
  setMode();
  ui.refresh(); ui.sync();
  if (window.matchMedia('(max-width: 720px)').matches) ui.togglePanel();
  placeEcl();
  hud(); updateList();
  onResize();
  if (window.ResizeObserver) { const ro = new ResizeObserver(() => onResize()); ro.observe(document.getElementById('metrics')); ro.observe(document.getElementById('live')); }
  setView('earth', true);
  const plotView = expandablePlot(document.getElementById('plot'), { title: 'Grafico', tools: [document.getElementById('plot-kind')], redraw: () => drawPlot() });
  await rig.ready;
  makeMoonDisk();
  window.lab = { state, ui, stage, rig, THREE, plotView, setView, ALL, cur, jd: () => jd, setJd: (v) => { jd = v; ended = false; }, paused: () => paused, togglePause, view: () => view, st: () => st, runPreset, moonPos, sunDir };
  requestAnimationFrame((t) => { last = t / 1000; frame(t); ui.boot(); });
}

boot();
