// rig.js — il banco in 3D. Al centro il condensatore a piatti: due dischi di alluminio coassiali su colonnine di
// teflon, con i fili d'adduzione (due tondini di rame) lungo l'asse fino ai morsetti sulle colonnine alle estremità.
// Davanti, su una rotaia, il carrello con l'asta graduata che porta la bobina esploratrice: si infila fra le armature o
// si mette attorno al filo. Dietro il generatore di funzioni, l'oscilloscopio, l'amplificatore della bobina; a destra il
// resistore di misura. In più i campi: le linee di E, le circonferenze di B, le frecce della corrente di spostamento, la
// circonferenza di Ampère con la sua superficie, le cariche sulle armature e i puntini della corrente nei fili.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { Arrow } from '../../../shared/js/arrow.js';
import { TDIVS, VDIVS, PLATE_T, WIRE_X } from './physics.js';

const MONO = '"Geist Mono Variable", Consolas, monospace';
const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 32) => new THREE.CylinderGeometry(r0, r1, h, seg);
const std = (o) => new THREE.MeshStandardMaterial(o);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
/** L'asse del condensatore: orizzontale, lungo x, a questa altezza. */
export const Y0 = 0.25;
export const END_X = 0.42, RAIL_Z = 0.46, RULER_L = 0.52;
// dove sta ogni cosa: [x, z, rotazione attorno alla verticale]
const LAYOUT = { gen: [-0.62, -0.28, 0.5], scope: [0.36, -0.52, -0.22], amp: [0.68, -0.2, -0.85], shunt: [0.6, 0.07, -Math.PI / 2] };
export const COL = { E: '#e0632a', B: '#2a56b8', J: '#8a3fc0', loop: '#14935a' };
const RB = [0.3, 0.6, 0.9, 1.25, 1.7];          // i raggi delle circonferenze di B, in unità di R
const PALE = new THREE.Color('#d3d9e2'), C_E = new THREE.Color(COL.E), C_B = new THREE.Color(COL.B);
export const RING_X = [-WIRE_X, 0, WIRE_X];

/** Un tubo lungo una spezzata: cilindri fra i punti e sfere nei gomiti, in un'unica geometria. */
function polyTube(pts, r, seg = 10) {
  const parts = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V3(1, 1, 1);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], d = b.clone().sub(a), L = d.length();
    if (L < 1e-7) continue;
    q.setFromUnitVectors(UP, d.normalize());
    parts.push(new THREE.CylinderGeometry(r, r, L, seg, 1, true).applyMatrix4(m.compose(a.clone().add(b).multiplyScalar(0.5), q, s)));
    if (i > 0) parts.push(new THREE.SphereGeometry(r, seg, 6).translate(a.x, a.y, a.z));
  }
  return mergeGeometries(parts);
}
/** Le icone delle forme d'onda, disegnate in un riquadro (x, y, w, h). */
export function waveIcon(c, shape, x, y, w, h) {
  c.beginPath();
  if (shape === 'dc') { c.moveTo(x, y + h * 0.3); c.lineTo(x + w, y + h * 0.3); for (let k = 0; k < 4; k++) { c.moveTo(x + (k * w) / 4, y + h * 0.72); c.lineTo(x + ((k + 0.6) * w) / 4, y + h * 0.72); } }
  else if (shape === 'sine') { for (let i = 0; i <= 40; i++) { const u = i / 40; c[i ? 'lineTo' : 'moveTo'](x + u * w, y + h / 2 - Math.sin(u * Math.PI * 2) * h * 0.42); } }
  else if (shape === 'square') { const p = [[0, 0.5], [0, 0.08], [0.5, 0.08], [0.5, 0.92], [1, 0.92], [1, 0.5]]; p.forEach(([u, v], i) => c[i ? 'lineTo' : 'moveTo'](x + u * w, y + v * h)); }
  else { const p = [[0, 0.5], [0.25, 0.08], [0.75, 0.92], [1, 0.5]]; p.forEach(([u, v], i) => c[i ? 'lineTo' : 'moveTo'](x + u * w, y + v * h)); }
  c.stroke();
}
const circlePts = (n = 96) => { const a = []; for (let k = 0; k < n; k++) { const t0 = (k / n) * Math.PI * 2, t1 = ((k + 1) / n) * Math.PI * 2; a.push(0, Math.cos(t0), Math.sin(t0), 0, Math.cos(t1), Math.sin(t1)); } return a; };

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'corrente di spostamento';
    this.M = {
      black: std({ color: '#17181b', metalness: 0.2, roughness: 0.5 }),
      panel: std({ color: '#d9dbdf', metalness: 0.15, roughness: 0.5 }),
      dark: std({ color: '#3a3e45', metalness: 0.2, roughness: 0.5 }),
      chrome: std({ color: '#e2e4e7', metalness: 1, roughness: 0.15 }),
      brass: std({ color: '#c9a24f', metalness: 1, roughness: 0.3 }),
      copper: std({ color: '#c97a45', metalness: 1, roughness: 0.28 }),
      red: std({ color: '#c62a1e', metalness: 0.1, roughness: 0.45 }),
      redCable: std({ color: '#c0281d', metalness: 0, roughness: 0.55 }),
      blackCable: std({ color: '#1b1c1e', metalness: 0, roughness: 0.55 }),
      probeCable: std({ color: '#5d6168', metalness: 0, roughness: 0.5 }),
      white: std({ color: '#f2f2ef', metalness: 0, roughness: 0.5 }),
      ptfe: std({ color: '#efeee9', metalness: 0, roughness: 0.42 }),
      yellow: std({ color: '#e7b62a', metalness: 0.1, roughness: 0.45 }),
      cyan: std({ color: '#2aa7c9', metalness: 0.1, roughness: 0.45 }),
      alu: std({ color: '#d5d9de', metalness: 1, roughness: 0.3 }),
      anod: std({ color: '#2d3036', metalness: 0.6, roughness: 0.38 }),
      base: std({ color: '#26282c', metalness: 0.3, roughness: 0.55 }),
      plate: new THREE.MeshPhysicalMaterial({ color: '#d9dde2', metalness: 1, roughness: 0.22, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
      plateX: new THREE.MeshPhysicalMaterial({ color: '#c3ccd6', metalness: 0.5, roughness: 0.15, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
    };
    this.plates = [];
    this._buildGen();
    this._buildScope();
    this._buildAmp();
    this._buildShunt();
    this._buildStands();
    this.capG = new THREE.Group(); this.group.add(this.capG);
    this._buildProbe();
    this.cables = new THREE.Group(); this.group.add(this.cables);
    this.coax = null;
    this._buildFields();
    this._buildDots();
    this.layout();
  }
  _mesh(geo, mat, parent, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast && !mat.transparent; m.receiveShadow = true;
    (parent || this.group).add(m); return m;
  }
  _bar(a, b, r, mat, parent, cast = true) {
    const d = b.clone().sub(a), m = this._mesh(cyl(r, r, d.length(), 14), mat, parent, cast);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, d.normalize());
    return m;
  }
  _face(W, H, cw, glow = 0) {
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = Math.round((cw * H) / W);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, ...(glow ? { emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: glow } : {}) });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat); m.receiveShadow = true;
    return { m, cv, tex, W, H };
  }
  _socket(parent, x, y, z, mat) {
    this._mesh(cyl(0.0058, 0.0062, 0.004, 20).rotateX(Math.PI / 2).translate(x, y, z + 0.002), mat, parent);
    this._mesh(cyl(0.0046, 0.0046, 0.006, 6).rotateX(Math.PI / 2).translate(x, y, z + 0.005), mat, parent);
    this._mesh(cyl(0.0021, 0.0021, 0.0012, 16).rotateX(Math.PI / 2).translate(x, y, z + 0.0082), this.M.brass, parent, false);
    return { p: V3(x, y, z + 0.008), d: V3(0, 0, 1) };
  }
  _upSocket(parent, x, y, z, mat) {
    this._mesh(cyl(0.0058, 0.0062, 0.004, 20).translate(x, y + 0.002, z), mat, parent);
    this._mesh(cyl(0.0046, 0.0046, 0.004, 6).translate(x, y + 0.005, z), mat, parent);
    this._mesh(cyl(0.0021, 0.0021, 0.0012, 16).translate(x, y + 0.0072, z), this.M.brass, parent, false);
    return { p: V3(x, y + 0.007, z), d: V3(0, 1, 0) };
  }
  /** Un connettore BNC da pannello, che guarda verso +z locale. */
  _bnc(parent, x, y, z, mat) {
    this._mesh(cyl(0.0085, 0.0085, 0.0012, 28).rotateX(Math.PI / 2).translate(x, y, z + 0.0006), mat, parent, false);
    this._mesh(cyl(0.0052, 0.0052, 0.009, 24).rotateX(Math.PI / 2).translate(x, y, z + 0.0045), this.M.chrome, parent);
    for (const s of [-1, 1]) this._mesh(cyl(0.0008, 0.0008, 0.0018, 8).rotateZ(Math.PI / 2).translate(x + s * 0.0058, y, z + 0.0062), this.M.chrome, parent, false);
    return { p: V3(x, y, z + 0.009), d: V3(0, 0, 1) };
  }
  _knob(parent, x, y, z, r, mat = this.M.black) {
    const k = new THREE.Group(); k.position.set(x, y, z); parent.add(k);
    this._mesh(cyl(r * 1.08, r * 1.12, r * 0.25, 40).rotateX(Math.PI / 2).translate(0, 0, r * 0.12), this.M.dark, k);
    this._mesh(cyl(r * 0.92, r, r * 0.95, 40).rotateX(Math.PI / 2).translate(0, 0, r * 0.7), mat, k);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; this._mesh(new THREE.BoxGeometry(r * 0.08, r * 0.08, r * 0.8).translate(Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97, r * 0.68), mat, k, false); }
    this._mesh(new THREE.BoxGeometry(r * 0.12, r * 0.55, 0.0008).translate(0, r * 0.5, r * 1.18 + 0.0002), this.M.white, k, false);
    return k;
  }
  _label(W, H, draw, cw = 512) {
    const tex = canvasTexture(cw, Math.round((cw * H) / W), draw, { aniso: 8 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
    m.material.userData.own = true; m.userData.noOutline = true; m.userData.noAO = true; m.receiveShadow = true;
    return m;
  }
  _clear(g) { for (const c of [...g.children]) { g.remove(c); c.traverse((o) => { o.geometry?.dispose(); if (o.material?.userData?.own) { o.material.map?.dispose(); o.material.dispose(); } }); } }

  // ───────────────────────────── generatore di funzioni ─────────────────────────────
  _buildGen() {
    const g = this.gen = new THREE.Group(); this.group.add(g);
    const W = 0.25, H = 0.095, D = 0.22, y0 = 0.008;
    this._mesh(new RoundedBoxGeometry(W, H, D, 3, 0.008).translate(0, H / 2 + y0, 0), this.M.dark, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this._mesh(cyl(0.008, 0.009, 0.008, 16).translate(sx * (W / 2 - 0.02), 0.004, sz * (D / 2 - 0.02)), this.M.black, g);
    const vent = std({ color: '#2a2d33', roughness: 0.7 });
    for (let i = 0; i < 7; i++) this._mesh(new THREE.BoxGeometry(0.12, 0.0008, 0.0035).translate(0.02, H + y0 + 0.0002, -0.06 + i * 0.012), vent, g, false);
    const f = this.genFace = this._face(W - 0.01, H - 0.008, 1024, 0.25);
    f.m.position.set(0, H / 2 + y0, D / 2 + 0.0006); g.add(f.m);
    const P = (px, py, z = D / 2) => V3(-f.W / 2 + (px / f.cv.width) * f.W, H / 2 + y0 + f.H / 2 - (py / f.cv.height) * f.H, z);
    this.genKeys = {};
    ['dc', 'sine', 'square', 'tri'].forEach((s, i) => {
      const p = P(92 + i * 118, 292);
      this.genKeys[s] = this._mesh(new RoundedBoxGeometry(0.019, 0.009, 0.006, 2, 0.0015).translate(p.x, p.y, p.z + 0.003), this.M.panel, g);
    });
    const pk = (px, py, r) => { const p = P(px, py); return this._knob(g, p.x, p.y, p.z, r); };
    this.kFreq = pk(668, 168, 0.0135); this.kAmpl = pk(822, 120, 0.0095); this.kOff = pk(822, 268, 0.0095);
    const so = P(948, 122), sb = P(948, 268);
    this.genOut = { plus: this._socket(g, so.x, so.y, so.z, this.M.red), minus: this._socket(g, sb.x, sb.y, sb.z, this.M.black) };
    const pw = P(70, 352); this._mesh(new RoundedBoxGeometry(0.016, 0.008, 0.008, 2, 0.0015).translate(pw.x, pw.y, pw.z + 0.003), this.M.black, g);
  }
  /** Il pannello del generatore. s: { shape, f, A, on } */
  drawGen(s) {
    const key = JSON.stringify(s);
    if (key === this._genKey) return;
    this._genKey = key;
    const f = this.genFace, c = f.cv.getContext('2d'), W = f.cv.width, H = f.cv.height;
    c.fillStyle = '#cfd2d6'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#b9bdc3'; c.fillRect(600, 0, 2, H);
    c.fillStyle = '#0d1210'; c.beginPath(); c.roundRect(34, 30, 520, 186, 14); c.fill();
    const lit = '#7ff2d2', dim = 'rgba(127,242,210,0.12)';
    c.shadowColor = lit; c.shadowBlur = s.on ? 14 : 0;
    c.fillStyle = s.on ? lit : dim; c.textBaseline = 'alphabetic';
    if (s.on) {
      const mhz = s.f >= 1e6, v = mhz ? s.f / 1e6 : s.f / 1000;
      const big = v >= 100 ? v.toFixed(1) : v >= 10 ? v.toFixed(2) : v.toFixed(3);
      c.font = `600 96px ${MONO}`; c.textAlign = 'right'; c.fillText(big, 410, 128);
      c.font = `600 44px ${MONO}`; c.textAlign = 'left'; c.fillText(mhz ? 'MHz' : 'kHz', 424, 128);
      c.font = `500 30px ${MONO}`;
      c.fillText(`AMPL ${s.A.toFixed(2)} Vp`, 58, 184);
      c.textAlign = 'right'; const T = 1 / s.f; c.fillText(`T ${T < 1e-6 ? (T * 1e9).toFixed(0) + ' ns' : T < 1e-3 ? (T * 1e6).toFixed(T < 1e-5 ? 2 : 1) + ' µs' : (T * 1000).toFixed(2) + ' ms'}`, 532, 184);
    }
    c.shadowBlur = 0;
    c.strokeStyle = '#2a2f36'; c.lineWidth = 4; c.lineJoin = 'round';
    ['dc', 'sine', 'square', 'tri'].forEach((sh, i) => {
      const x = 92 + i * 118;
      waveIcon(c, sh, x - 30, 236, 60, 28);
      c.fillStyle = s.on && s.shape === sh ? '#3bff7a' : '#80858c'; c.beginPath(); c.arc(x + 40, 292, 8, 0, Math.PI * 2); c.fill();
    });
    c.fillStyle = '#3a3f46'; c.textAlign = 'center'; c.font = `600 24px ${MONO}`;
    c.fillText('FREQUENZA', 668, 262); c.fillText('AMPIEZZA', 822, 196); c.fillText('OFFSET', 822, 340);
    c.fillText('USCITA', 948, 46); c.font = `700 30px ${MONO}`; c.fillStyle = '#c62a1e'; c.fillText('+', 948, 196); c.fillStyle = '#17181b'; c.fillText('−', 948, 340);
    c.fillStyle = '#3a3f46'; c.font = `700 25px ${FONT}`; c.textAlign = 'left';
    c.fillText('GENERATORE DI FUNZIONI', 120, 340);
    c.font = `500 19px ${MONO}`; c.fillStyle = '#5b626c'; c.fillText('1 kHz – 2 MHz · 10 Vp · 50 Ω', 120, 364);
    f.tex.needsUpdate = true;
    for (const [k, m] of Object.entries(this.genKeys)) m.position.z = s.on && s.shape === k ? -0.0018 : 0;
    const lf = (Math.log10(Math.max(1e3, s.f)) - 3) / 3.3;
    this.kFreq.rotation.z = 2.4 - lf * 4.8;
    this.kAmpl.rotation.z = 2.4 - (s.A / 10) * 4.8;
  }

  // ───────────────────────────── oscilloscopio ─────────────────────────────
  _buildScope() {
    const g = this.scope = new THREE.Group(); this.group.add(g);
    const W = 0.34, H = 0.18, D = 0.21, y0 = 0.01;
    this._mesh(new RoundedBoxGeometry(W, H, D, 4, 0.012).translate(0, H / 2 + y0, -0.01), this.M.dark, g);
    this._mesh(new RoundedBoxGeometry(W - 0.03, H - 0.03, 0.08, 3, 0.01).translate(0, H / 2 + y0, -D / 2 - 0.04), this.M.dark, g);
    for (const sx of [-1, 1]) {
      this._mesh(new RoundedBoxGeometry(0.03, 0.016, 0.03, 2, 0.006).translate(sx * (W / 2 - 0.03), 0.008, D / 2 - 0.03), this.M.black, g);
      this._mesh(new RoundedBoxGeometry(0.03, 0.012, 0.03, 2, 0.005).translate(sx * (W / 2 - 0.03), 0.006, -D / 2 + 0.02), this.M.black, g);
    }
    this._mesh(new RoundedBoxGeometry(0.2, 0.012, 0.026, 2, 0.005).translate(0, H + y0 + 0.004, 0.02), this.M.black, g);
    const f = this.scopeFace = this._face(W - 0.016, H - 0.016, 1024, 0.18);
    const zf = D / 2 - 0.01 + 0.0006;
    f.m.position.set(0, H / 2 + y0, zf); g.add(f.m);
    const P = (px, py) => V3(-f.W / 2 + (px / f.cv.width) * f.W, H / 2 + y0 + f.H / 2 - (py / f.cv.height) * f.H, zf);
    const sw = 0.19, sh = 0.114, sc = P(318, 214);
    this._mesh(new RoundedBoxGeometry(sw + 0.012, sh + 0.012, 0.004, 2, 0.002).translate(sc.x, sc.y, zf + 0.0005), this.M.black, g);
    const cv = document.createElement('canvas'); cv.width = 1000; cv.height = 600;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshStandardMaterial({ color: '#000000', map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 1.05, roughness: 0.22, metalness: 0 }));
    scr.position.set(sc.x, sc.y, zf + 0.0028); scr.receiveShadow = false; scr.userData.noOutline = true; g.add(scr);
    this.screen = { cv, tex, mesh: scr };
    const pk = (px, py, r) => { const p = P(px, py); return this._knob(g, p.x, p.y, p.z, r); };
    this.kVdiv = pk(712, 120, 0.0115); this.kPos = pk(712, 246, 0.007);
    this.kTdiv = pk(872, 120, 0.0115); this.kTrig = pk(872, 246, 0.007);
    for (const [px, py] of [[680, 330], [760, 330], [850, 330], [930, 330]]) { const p = P(px, py); this._mesh(new RoundedBoxGeometry(0.014, 0.007, 0.005, 2, 0.0014).translate(p.x, p.y, p.z + 0.0025), this.M.panel, g); }
    this.bnc = {};
    for (const [id, px, mat] of [['ch1', 700, this.M.yellow], ['ch2', 820, this.M.cyan], ['ext', 940, this.M.black]]) { const p = P(px, 452); this.bnc[id] = this._bnc(g, p.x, p.y, p.z, mat); }
    const pw = P(80, 452); this._mesh(new RoundedBoxGeometry(0.016, 0.009, 0.006, 2, 0.002).translate(pw.x, pw.y, pw.z + 0.003), this.M.black, g);
    const c = f.cv.getContext('2d'), Wc = f.cv.width, Hc = f.cv.height;
    c.fillStyle = '#d4d7db'; c.fillRect(0, 0, Wc, Hc);
    c.fillStyle = '#3a3f46'; c.textAlign = 'center'; c.font = `600 22px ${MONO}`;
    c.fillText('V/DIV CH1', 712, 66); c.fillText('V/DIV CH2', 712, 296); c.fillText('TEMPO/DIV', 872, 66); c.fillText('TRIGGER', 872, 296);
    c.font = `600 19px ${MONO}`;
    [['AUTO', 680], ['RUN/STOP', 760], ['MISURE', 850], ['MENU', 930]].forEach(([t, x]) => c.fillText(t, x, 368));
    c.fillStyle = '#9a7a12'; c.fillText('CH1', 700, 406); c.fillStyle = '#1a7f9c'; c.fillText('CH2', 820, 406); c.fillStyle = '#3a3f46'; c.fillText('EXT', 940, 406);
    c.fillStyle = '#5b626c'; c.font = `500 17px ${MONO}`; c.fillText('1 MΩ · 15 pF   300 V CAT II', 820, 500);
    c.fillStyle = '#3a3f46'; c.font = `700 24px ${FONT}`; c.textAlign = 'left'; c.fillText('OSCILLOSCOPIO DIGITALE', 150, 462);
    c.font = `500 18px ${MONO}`; c.fillStyle = '#5b626c'; c.fillText('2 canali · 100 MHz · 2 GS/s', 150, 490);
    c.strokeStyle = '#b5b9bf'; c.lineWidth = 2; c.beginPath(); c.moveTo(652, 30); c.lineTo(652, Hc - 30); c.stroke();
    f.tex.needsUpdate = true;
  }
  /** Lo schermo: d = { c1: {x, y}, c2: {x, y}, vdiv1, vdiv2, tdiv, trig, run, meas: {v1rms, v2rms, f, dphi} }. */
  drawScope(d) {
    const { cv, tex } = this.screen, c = cv.getContext('2d'), W = cv.width, H = cv.height;
    c.fillStyle = '#04070a'; c.fillRect(0, 0, W, H);
    const x0 = 10, x1 = W - 10, y0 = 52, y1 = H - 52, dx = (x1 - x0) / 10, dy = (y1 - y0) / 8, ym = (y0 + y1) / 2, xm = (x0 + x1) / 2;
    c.fillStyle = 'rgba(150,160,170,0.45)';
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 40; j++) c.fillRect(x0 + i * dx - 1, y0 + (j * (y1 - y0)) / 40 - 1, 2, 2);
    for (let j = 0; j <= 8; j++) for (let i = 0; i <= 50; i++) c.fillRect(x0 + (i * (x1 - x0)) / 50 - 1, y0 + j * dy - 1, 2, 2);
    c.fillStyle = 'rgba(170,180,190,0.6)';
    for (let i = 0; i <= 50; i++) c.fillRect(x0 + (i * (x1 - x0)) / 50 - 0.75, ym - 5, 1.5, 10);
    for (let j = 0; j <= 40; j++) c.fillRect(xm - 5, y0 + (j * (y1 - y0)) / 40 - 0.75, 10, 1.5);
    c.strokeStyle = 'rgba(150,160,170,0.55)'; c.lineWidth = 1.5; c.strokeRect(x0, y0, x1 - x0, y1 - y0);
    const Y1 = '#ffd21a', Y2 = '#2fd0ff';
    const trace = (xs, ys, vdiv, col) => {
      if (xs.length < 2) return;
      c.strokeStyle = col; c.lineWidth = 3; c.lineJoin = 'round'; c.shadowColor = col; c.shadowBlur = 8;
      c.beginPath();
      for (let i = 0; i < xs.length; i++) { const px = x0 + xs[i] * (x1 - x0), py = Math.max(y0 - 40, Math.min(y1 + 40, ym - (ys[i] / vdiv) * dy)); if (i) c.lineTo(px, py); else c.moveTo(px, py); }
      c.stroke(); c.shadowBlur = 0;
    };
    c.save(); c.beginPath(); c.rect(x0, y0 - 2, x1 - x0, y1 - y0 + 4); c.clip();
    trace(d.c2.x, d.c2.y, d.vdiv2, Y2);
    trace(d.c1.x, d.c1.y, d.vdiv1, Y1);
    c.restore();
    c.fillStyle = Y1; c.beginPath(); c.moveTo(0, ym - 9); c.lineTo(10, ym); c.lineTo(0, ym + 9); c.fill();
    if (d.trig) { c.fillStyle = '#ff8a1a'; c.beginPath(); c.moveTo(x0 + dx - 9, y0); c.lineTo(x0 + dx, y0 + 10); c.lineTo(x0 + dx + 9, y0); c.fill(); }
    c.font = `600 26px ${MONO}`; c.textBaseline = 'middle';
    c.fillStyle = d.run ? '#3bd16f' : '#ff5a4a'; c.beginPath(); c.roundRect(10, 10, 88, 32, 6); c.fill();
    c.fillStyle = '#04070a'; c.textAlign = 'center'; c.fillText(d.run ? 'RUN' : 'STOP', 54, 27);
    c.textAlign = 'left'; c.fillStyle = '#e6e9ee'; c.fillText(`${fmtT(d.tdiv)}/div`, 116, 27);
    const m = d.meas;
    if (m) { c.textAlign = 'right'; c.fillStyle = '#e6e9ee'; c.fillText(`${m.f ? `f ${fmtF(m.f)}` : ''}${m.dphi != null ? `   Δφ ${m.dphi > 0 ? '+' : '−'}${nf[0].format(Math.abs(m.dphi))}°` : ''}`, W - 14, 27); }
    for (const [k, x, col, vd, rms] of [[1, 10, Y1, d.vdiv1, m?.v1rms], [2, W / 2 + 4, Y2, d.vdiv2, m?.v2rms]]) {
      c.fillStyle = col; c.beginPath(); c.roundRect(x, H - 42, 40, 32, 6); c.fill();
      c.fillStyle = '#04070a'; c.textAlign = 'center'; c.fillText(String(k), x + 20, H - 25);
      c.fillStyle = col; c.textAlign = 'left'; c.fillText(`${fmtV(vd)}/div${rms != null ? `  rms ${fmtV(rms)}` : ''}`, x + 52, H - 25);
    }
    c.textBaseline = 'alphabetic';
    tex.needsUpdate = true;
    this.kVdiv.rotation.z = 2 - (Math.max(0, VDIVS.indexOf(d.vdiv1)) / (VDIVS.length - 1)) * 4;
    this.kPos.rotation.z = 2 - (Math.max(0, VDIVS.indexOf(d.vdiv2)) / (VDIVS.length - 1)) * 4;
    this.kTdiv.rotation.z = 2.4 - (Math.max(0, TDIVS.indexOf(d.tdiv)) / (TDIVS.length - 1)) * 4.8;
  }

  // ───────────────────────────── amplificatore della bobina ─────────────────────────────
  _buildAmp() {
    const g = this.amp = new THREE.Group(); this.group.add(g);
    const W = 0.18, H = 0.075, D = 0.15, y0 = 0.006;
    this._mesh(new RoundedBoxGeometry(W, H, D, 3, 0.006).translate(0, H / 2 + y0, 0), std({ color: '#5d6f86', metalness: 0.35, roughness: 0.45 }), g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this._mesh(cyl(0.007, 0.008, 0.006, 16).translate(sx * (W / 2 - 0.018), 0.003, sz * (D / 2 - 0.018)), this.M.black, g);
    const f = this.ampFace = this._face(W - 0.008, H - 0.008, 1024, 0.2);
    const zf = D / 2 + 0.0006;
    f.m.position.set(0, H / 2 + y0, zf); g.add(f.m);
    const P = (px, py) => V3(-f.W / 2 + (px / f.cv.width) * f.W, H / 2 + y0 + f.H / 2 - (py / f.cv.height) * f.H, zf);
    const pi = P(110, 250), po = P(914, 250);
    this.ampIn = this._bnc(g, pi.x, pi.y, pi.z, this.M.black);
    this.ampOut = this._bnc(g, po.x, po.y, po.z, this.M.cyan);
    const ps = P(760, 250);
    this._mesh(cyl(0.004, 0.004, 0.002, 20).rotateX(Math.PI / 2).translate(ps.x, ps.y, ps.z + 0.001), this.M.chrome, g);
    this.ampLever = this._mesh(cyl(0.0012, 0.0018, 0.012, 12).translate(0, 0.006, 0), this.M.chrome, g);
    this.ampLever.position.set(ps.x, ps.y, ps.z + 0.002);
    const pp = P(260, 250); this._mesh(new RoundedBoxGeometry(0.012, 0.008, 0.006, 2, 0.0015).translate(pp.x, pp.y, pp.z + 0.003), this.M.black, g);
  }
  /** Il pannello dell'amplificatore: s = { B (testo), integ, on }. */
  drawAmp(s) {
    const key = JSON.stringify(s);
    if (key === this._ampKey) return;
    this._ampKey = key;
    const f = this.ampFace, c = f.cv.getContext('2d'), W = f.cv.width, H = f.cv.height;
    c.fillStyle = '#c9ced5'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#2b3138'; c.font = `700 30px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillText('AMPLIFICATORE PER BOBINA ESPLORATRICE', 36, 54);
    // il display a cristalli liquidi
    c.fillStyle = '#a3ab93'; c.beginPath(); c.roundRect(340, 80, 340, 110, 10); c.fill();
    c.fillStyle = '#1b1f18'; c.font = `600 60px ${MONO}`; c.textAlign = 'right'; c.fillText(s.B, 600, 156);
    c.font = `600 30px ${MONO}`; c.textAlign = 'left'; c.fillText('nT', 610, 156);
    c.font = `600 22px ${MONO}`; c.fillText('B eff', 356, 110);
    c.fillStyle = '#3a3f46'; c.textAlign = 'center'; c.font = `600 24px ${MONO}`;
    c.fillText('BOBINA', 110, 330); c.fillText('USCITA', 914, 330);
    c.fillText('INT', 760, 196); c.fillText('DIR', 760, 330);
    c.font = `500 19px ${MONO}`; c.fillStyle = '#4c535c';
    c.fillText(s.integ ? '10 mV / nT' : '× 100', 914, 120);
    c.fillText('200 spire · Ø 8 mm', 110, 120);
    c.fillStyle = s.on ? '#3bff7a' : '#80858c'; c.beginPath(); c.arc(260, 196, 8, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#3a3f46'; c.font = `600 20px ${MONO}`; c.fillText('ACCESO', 260, 330);
    f.tex.needsUpdate = true;
    this.ampLever.rotation.x = s.integ ? -0.5 : 0.5;
  }

  // ───────────────────────────── il resistore di misura ─────────────────────────────
  _buildShunt() {
    const g = this.shunt = new THREE.Group(); this.group.add(g);
    const W = 0.1, H = 0.045, D = 0.07;
    this._mesh(new RoundedBoxGeometry(W, H, D, 2, 0.004).translate(0, H / 2, 0), this.M.alu, g);
    this.shuntIn = this._upSocket(g, -0.03, H, 0.012, this.M.red);
    this.shuntOut = this._upSocket(g, 0.03, H, 0.012, this.M.black);
    const bg = new THREE.Group(); bg.position.set(0, H / 2, -D / 2); bg.rotation.y = Math.PI; g.add(bg);
    this.shuntBnc = { g: bg, t: this._bnc(bg, 0, 0, 0, this.M.yellow) };
    this.shuntLab = new THREE.Group(); g.add(this.shuntLab);
  }
  setShunt(Rs) {
    this._clear(this.shuntLab);
    const lab = this._label(0.06, 0.026, (c) => {
      const w = c.canvas.width, h = c.canvas.height; c.fillStyle = '#eef0f2'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1d1f23'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `700 ${h * 0.36}px ${MONO}`; c.fillText(Rs >= 1000 ? `${Rs / 1000} kΩ` : `${Rs} Ω`, w / 2, h * 0.38);
      c.font = `600 ${h * 0.17}px ${FONT}`; c.fillText('RESISTORE DI MISURA', w / 2, h * 0.76);
    }, 512);
    lab.rotation.x = -Math.PI / 2; lab.position.set(0, 0.0452, -0.014); this.shuntLab.add(lab);
  }

  // ───────────────────────────── il condensatore ─────────────────────────────
  _buildStands() {
    // le due colonnine alle estremità, con il morsetto d'ottone dove finisce il tondino
    this.terms = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * END_X, 0, 0); this.group.add(g);
      this._mesh(cyl(0.04, 0.043, 0.014, 40).translate(0, 0.007, 0), this.M.base, g);
      this._mesh(cyl(0.007, 0.007, Y0 - 0.026, 24).translate(0, 0.014 + (Y0 - 0.026) / 2, 0), this.M.ptfe, g);
      this._mesh(new RoundedBoxGeometry(0.026, 0.024, 0.024, 2, 0.003).translate(0, Y0, 0), this.M.brass, g);
      this._mesh(cyl(0.004, 0.004, 0.01, 16).rotateZ(Math.PI / 2).translate(s * 0.016, Y0, 0), this.M.brass, g);
      const sk = this._upSocket(g, 0, Y0 + 0.012, 0, s < 0 ? this.M.red : this.M.black);
      this.terms.push({ p: sk.p.clone().add(g.position), d: sk.d.clone() });
    }
  }
  /** Le armature di raggio R a distanza d, con le colonnine e i tondini. */
  setCap(R, d) {
    const g = this.capG; this._clear(g);
    this.R = R; this.d = d;
    const t = PLATE_T, rr = t / 2;
    const prof = [[0, -t / 2]]; for (let k = 0; k <= 12; k++) { const a = -Math.PI / 2 + (k / 12) * Math.PI; prof.push([R - rr + rr * Math.cos(a), rr * Math.sin(a)]); }
    prof.push([0, t / 2]);
    const pg = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 128).rotateZ(-Math.PI / 2);
    this.plates = [];
    for (const s of [-1, 1]) {
      const xc = s * (d / 2 + t / 2);
      const m = this._mesh(pg.clone().translate(xc, Y0, 0), this.xray ? this.M.plateX : this.M.plate, g);
      this.plates.push(m);
      // il mozzo sul retro, dove entra il tondino
      this._mesh(cyl(0.011, 0.012, 0.012, 28).rotateZ(Math.PI / 2).translate(s * (d / 2 + t + 0.006), Y0, 0), this.M.brass, g);
      // la colonnina di teflon sotto, con la pinza che regge il bordo
      const yb = Y0 - R - 0.006;
      this._mesh(cyl(0.045, 0.048, 0.014, 40).translate(xc, 0.007, 0), this.M.base, g);
      this._mesh(cyl(0.008, 0.008, yb - 0.014, 24).translate(xc, 0.014 + (yb - 0.014) / 2, 0), this.M.ptfe, g);
      this._mesh(new RoundedBoxGeometry(0.012, 0.016, 0.026, 2, 0.002).translate(xc, yb + 0.004, 0), this.M.anod, g);
      // il tondino di rame fino al morsetto
      this._bar(V3(s * (d / 2 + t + 0.012), Y0, 0), V3(s * (END_X - 0.013), Y0, 0), 0.002, this.M.copper, g);
    }
    // le cariche sulle facce interne
    const signTex = (plus) => canvasTexture(512, 512, (c) => {
      c.clearRect(0, 0, 512, 512);
      const n = Math.max(10, Math.round((R / 0.15) * 15)), st = 512 / n;
      c.strokeStyle = plus ? '#d23a2a' : '#2f5fc4'; c.lineWidth = 5; c.lineCap = 'round';
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        const x = (a + 0.5) * st, y = (b + 0.5) * st;
        if (Math.hypot(x - 256, y - 256) > 256 - st * 0.45) continue;
        const k = st * 0.2; c.beginPath(); c.moveTo(x - k, y); c.lineTo(x + k, y); if (plus) { c.moveTo(x, y - k); c.lineTo(x, y + k); } c.stroke();
      }
    }, { srgb: true });
    this.chargeTex = [signTex(true), signTex(false)];
    this.charges = [-1, 1].map((s) => {
      const mat = new THREE.MeshBasicMaterial({ map: this.chargeTex[0], transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      mat.userData.own = true;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R).rotateY(Math.PI / 2), mat);
      m.position.set(s * (d / 2 - 0.0006), Y0, 0); m.userData.noAO = true; m.userData.noOutline = true; m.renderOrder = 3; g.add(m);
      return m;
    });
    this.feetCap = [-1, 1].map((s) => ({ x0: s * (d / 2 + t / 2) - 0.048, x1: s * (d / 2 + t / 2) + 0.048, z0: -0.048, z1: 0.048, y: 0.014 }));
    this._buildEField();
    this._buildBRings();
    this._buildJArrows();
  }
  setXray(on) {
    this.xray = on;
    for (const m of this.plates) { m.material = on ? this.M.plateX : this.M.plate; m.castShadow = !on; m.userData.noAO = on; }
  }
  /** Le cariche: q relativa (−1…1), con il segno dell'armatura di sinistra. */
  setCharges(q) {
    if (!this.charges) return;
    const a = Math.min(1, Math.abs(q));
    this.charges.forEach((m, k) => { const plus = (k === 0) === q >= 0; m.material.map = this.chargeTex[plus ? 0 : 1]; m.material.opacity = 0.75 * a; m.visible = a > 0.02; });
  }

  // ───────────────────────────── la sonda ─────────────────────────────
  _buildProbe() {
    const g = this.rail = new THREE.Group(); this.group.add(g);
    const x0 = -0.36, x1 = 0.16, L = x1 - x0;
    const prof = canvasTexture(64, 512, (c) => { c.fillStyle = '#c3c7cc'; c.fillRect(0, 0, 64, 512); for (let k = 0; k < 512; k += 3) { c.fillStyle = `rgba(255,255,255,${0.05 + 0.05 * Math.random()})`; c.fillRect(0, k, 64, 1); } }, { aniso: 8 });
    this._mesh(new RoundedBoxGeometry(L, 0.016, 0.03, 2, 0.002).translate((x0 + x1) / 2, 0.008, RAIL_Z), new THREE.MeshStandardMaterial({ map: prof, metalness: 0.9, roughness: 0.35, color: '#e6e8eb' }), g);
    this._mesh(new THREE.BoxGeometry(L - 0.01, 0.0025, 0.006).translate((x0 + x1) / 2, 0.0162, RAIL_Z), this.M.anod, g, false);
    for (const x of [x0, x1]) this._mesh(new RoundedBoxGeometry(0.008, 0.02, 0.034, 2, 0.002).translate(x, 0.01, RAIL_Z), this.M.black, g);
    // la scala lungo la rotaia: 0 sotto il piano di mezzo
    const sc = this._label(L - 0.01, 0.012, (c) => {
      const w = c.canvas.width, h = c.canvas.height; c.fillStyle = '#eceae3'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1d2026'; c.textAlign = 'center'; c.font = `600 ${h * 0.42}px ${MONO}`;
      const cm = (L - 0.01) * 100;
      for (let k = 0; k <= Math.round(cm); k++) {
        const xcm = x0 + 0.005 + k / 100, px = (k / cm) * w, big = Math.round(xcm * 100) % 5 === 0;
        c.fillRect(px - 1, 0, 2, big ? h * 0.45 : h * 0.25);
        if (Math.round(xcm * 100) % 10 === 0) c.fillText(String(Math.round(xcm * 100)), px, h * 0.9);
      }
    }, 2048);
    sc.rotation.x = -Math.PI / 2; sc.position.set((x0 + x1) / 2, 0.0162, RAIL_Z + 0.0105); g.add(sc);
    this.feetRail = { x0, x1, z0: RAIL_Z - 0.015, z1: RAIL_Z + 0.015, y: 0.016 };
    // il carrello: si muove lungo x; l'asta graduata si muove dentro la morsa lungo z
    const c = this.carriage = new THREE.Group(); this.group.add(c);
    this._mesh(new RoundedBoxGeometry(0.05, 0.016, 0.042, 2, 0.003).translate(0, 0.024, RAIL_Z), this.M.anod, c);
    this._mesh(cyl(0.006, 0.006, 0.012, 20).rotateX(Math.PI / 2).translate(0, 0.024, RAIL_Z + 0.026), this.M.black, c);
    this._mesh(cyl(0.006, 0.006, Y0 + 0.03 - 0.032, 24).translate(0, 0.032 + (Y0 + 0.03 - 0.032) / 2, RAIL_Z), this.M.chrome, c);
    this._mesh(new RoundedBoxGeometry(0.03, 0.022, 0.03, 2, 0.003).translate(0, Y0 + 0.004, RAIL_Z), this.M.anod, c);
    this._mesh(cyl(0.0035, 0.0035, 0.014, 16).rotateZ(Math.PI / 2).translate(0.021, Y0 + 0.004, RAIL_Z), this.M.chrome, c);
    this._mesh(cyl(0.006, 0.006, 0.006, 20).rotateZ(Math.PI / 2).translate(0.03, Y0 + 0.004, RAIL_Z), this.M.black, c);
    const arm = this.arm = new THREE.Group(); c.add(arm);
    const ticks = canvasTexture(64, 2048, (cx) => {
      cx.fillStyle = '#f3f1ea'; cx.fillRect(0, 0, 64, 2048);
      cx.fillStyle = '#1d2026'; cx.font = `700 22px ${MONO}`; cx.textAlign = 'center';
      for (let k = 0; k <= 52; k++) { const y = 2048 - ((k + 0.4) / RULER_L) * 20.48; cx.fillRect(0, y - 1.5, k % 5 === 0 ? 34 : 20, 3); if (k % 5 === 0 && k) { cx.save(); cx.translate(48, y); cx.rotate(-Math.PI / 2); cx.fillText(String(k), 0, 8); cx.restore(); } }
    }, { aniso: 16 });
    const rm = this.M.ptfe, top = new THREE.MeshStandardMaterial({ map: ticks, roughness: 0.5 });
    this._mesh(new THREE.BoxGeometry(0.008, 0.003, RULER_L).translate(0, Y0, 0.004 + RULER_L / 2), [rm, rm, top, rm, rm, rm], arm);
    // la bobina esploratrice: piatta, con l'asse verticale, cioè lungo B
    const wind = canvasTexture(256, 32, (cx) => { for (let k = 0; k < 40; k++) { const gr = cx.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, '#7a3c14'); gr.addColorStop(0.5, '#e3995a'); gr.addColorStop(1, '#7a3c14'); cx.fillStyle = gr; cx.fillRect((k / 40) * 256, 0, 256 / 40 + 0.5, 32); } }, { aniso: 8 });
    this._mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.0038, 40, 1, true).translate(0, Y0, 0), new THREE.MeshStandardMaterial({ map: wind, metalness: 0.7, roughness: 0.35 }), arm);
    for (const s of [-1, 1]) this._mesh(cyl(0.0046, 0.0046, 0.0006, 40).translate(0, Y0 + s * 0.0022, 0), this.M.dark, arm);
    this.coil = arm;
  }
  /** Sonda in (x, r): il carrello sta a x, la bobina a distanza r dall'asse, davanti. */
  setProbe(x, r) {
    this.carriage.position.x = x; this.arm.position.z = r;
    this.probeAt = { x, r };
  }

  // ───────────────────────────── i campi ─────────────────────────────
  _buildFields() {
    const f = this.fields = new THREE.Group(); this.group.add(f);
    const mk = (geo, color) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }), 400); m.count = 0; m.frustumCulled = false; m.userData.noAO = true; m.userData.noOutline = true; m.renderOrder = 6; f.add(m); return m; };
    this.eCones = mk(new THREE.ConeGeometry(0.0021, 0.0075, 14).translate(0, 0.00375, 0), COL.E);
    this.bCones = mk(new THREE.ConeGeometry(0.0034, 0.011, 14).translate(0, 0.0055, 0), COL.B);
    // la circonferenza di Ampère e la sua superficie
    this.loopMat = new LineMaterial({ color: COL.loop, linewidth: 3.2, transparent: true, opacity: 0.95, depthWrite: false });
    this.loop = new LineSegments2(new LineSegmentsGeometry().setPositions(circlePts(128)), this.loopMat);
    this.loop.frustumCulled = false; this.loop.userData.noOutline = true; this.loop.renderOrder = 7; this.loop.visible = false; f.add(this.loop);
    this.surfMat = new THREE.MeshStandardMaterial({ color: COL.loop, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6 });
    this.surf = new THREE.Mesh(new THREE.BufferGeometry(), this.surfMat);
    this.surf.userData.noAO = true; this.surf.userData.noOutline = true; this.surf.renderOrder = 4; this.surf.visible = false; f.add(this.surf);
    this.eLines = null; this.bRings = []; this.jArrows = [];
  }
  _buildEField() {
    if (this.eLines) { this.fields.remove(this.eLines); this.eLines.geometry.dispose(); }
    this.eLines = null; this.eTips = [];
  }
  /** Le linee di E: lines = [{frac, pts: [[ρ, x ≥ 0], …]}] (dal calcolo), ripetute in 12 piani attorno all'asse. */
  setELines(lines) {
    this._buildEField();
    const pos = [], M = 8;
    this.eTips = [];
    for (let m = 0; m < M; m++) {
      const ph = ((m + 0.5) / M) * Math.PI * 2, cy = Math.cos(ph), sz = Math.sin(ph);
      for (const ln of lines) {
        if (ln.frac > 0.9) continue;
        const full = [...ln.pts.slice(1).reverse().map(([r, x]) => [r, -x]), ...ln.pts];
        for (let k = 0; k < full.length - 1; k++) {
          const [ra, xa] = full[k], [rb, xb] = full[k + 1];
          pos.push(xa, Y0 + ra * cy, ra * sz, xb, Y0 + rb * cy, rb * sz);
        }
        if (ln.frac < 0.8) this.eTips.push(V3(0, Y0 + ln.pts[0][0] * cy, ln.pts[0][0] * sz));
      }
    }
    const geo = new LineSegmentsGeometry().setPositions(pos);
    this.eMat = this.eMat || new LineMaterial({ color: COL.E, linewidth: 1.6 });
    this.eLines = new LineSegments2(geo, this.eMat);
    this.eLines.frustumCulled = false; this.eLines.userData.noOutline = true; this.eLines.renderOrder = 5;
    this.fields.add(this.eLines);
  }
  _buildBRings() {
    for (const r of this.bRings) { this.fields.remove(r.obj); r.obj.geometry.dispose(); r.obj.material.dispose(); }
    this.bRings = [];
    const base = circlePts(120);
    for (const x of RING_X) for (const k of RB) {
      const rad = k * this.R, pos = base.map((v, i) => (i % 3 === 0 ? x : i % 3 === 1 ? Y0 + v * rad : v * rad));
      const mat = new LineMaterial({ color: COL.B, linewidth: 2.2 });
      const obj = new LineSegments2(new LineSegmentsGeometry().setPositions(pos), mat);
      obj.frustumCulled = false; obj.userData.noOutline = true; obj.renderOrder = 5; this.fields.add(obj);
      this.bRings.push({ x, r: rad, obj });
    }
  }
  _buildJArrows() {
    for (const a of this.jArrows) { this.fields.remove(a.obj); a.obj.traverse((o) => { o.geometry !== undefined && o.isLineSegments2 && o.geometry.dispose(); }); }
    this.jArrows = [];
    const spots = [[0, 0]];
    for (let k = 0; k < 6; k++) spots.push([0.5, (k / 6) * Math.PI * 2 + 0.3]);
    for (let k = 0; k < 11; k++) spots.push([0.86, (k / 11) * Math.PI * 2]);
    for (const [u, ph] of spots) {
      const obj = new Arrow(V3(1, 0, 0), V3(0, 0, 0), 0.01, COL.J, 0.004);
      obj.traverse((o) => { o.userData.noOutline = true; o.userData.noAO = true; o.renderOrder = 6; });
      obj.visible = false; this.fields.add(obj);
      this.jArrows.push({ obj, y: Y0 + u * this.R * Math.cos(ph), z: u * this.R * Math.sin(ph) });
    }
  }
  /**
   * I campi in un istante. s = { showE, showB, showJ, e (−1…1: E relativo), j (−1…1: corrente relativa),
   * b: [intensità 0…1 di ciascuna circonferenza], bSign }
   */
  setFields(s) {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V3(1, 1, 1), pv = V3(0, 0, 0);
    // E
    const ea = Math.min(1, Math.abs(s.e));
    if (this.eLines) { this.eLines.visible = !!(s.showE && ea > 0.03); this.eMat.color.copy(PALE).lerp(C_E, 0.15 + 0.85 * ea); }
    let n = 0;
    if (s.showE && ea > 0.02) {
      q.setFromUnitVectors(UP, V3(Math.sign(s.e), 0, 0)); sc.setScalar(0.4 + 0.6 * ea);
      for (const p of this.eTips) { if (n >= 400) break; pv.copy(p).x -= Math.sign(s.e) * 0.0035 * sc.x; this.eCones.setMatrixAt(n++, m4.compose(pv, q, sc)); }
    }
    this.eCones.count = n; this.eCones.instanceMatrix.needsUpdate = true;
    // B
    n = 0;
    this.bRings.forEach((r, k) => {
      const a = s.showB ? Math.min(1, s.b[k] || 0) : 0;
      r.obj.visible = a > 0.03; r.obj.material.color.copy(PALE).lerp(C_B, Math.min(1, 0.1 + 1.1 * a));
      if (a > 0.04) for (let c = 0; c < 4; c++) {
        const ph = (c / 4) * Math.PI * 2 + 0.4 + (r.x === 0 ? 0.4 : 0), cy = Math.cos(ph), sz = Math.sin(ph);
        const tang = V3(0, -sz, cy).multiplyScalar(s.bSign >= 0 ? 1 : -1);
        q.setFromUnitVectors(UP, tang); sc.setScalar(0.45 + 0.75 * a);
        pv.set(r.x, Y0 + r.r * cy, r.r * sz).addScaledVector(tang, -0.0055 * sc.x);
        this.bCones.setMatrixAt(n++, m4.compose(pv, q, sc));
      }
    });
    this.bCones.count = n; this.bCones.instanceMatrix.needsUpdate = true;
    // la corrente di spostamento
    const ja = Math.min(1, Math.abs(s.j)), L = 0.82 * this.d * ja, dir = V3(Math.sign(s.j) || 1, 0, 0);
    for (const a of this.jArrows) {
      a.obj.visible = !!(s.showJ && L > 0.0015);
      if (!a.obj.visible) continue;
      a.obj.position.set(-dir.x * L / 2, a.y, a.z); a.obj.setDirection(dir); a.obj.setLength(L, Math.min(0.0065, L * 0.5), 0.004);
    }
  }
  /**
   * La circonferenza di Ampère in (x, r) e la superficie: kind 'off' | 'flat' | 'bag'. Il sacco gira attorno
   * all'armatura: dalla sonda attorno al filo arriva al piano di mezzo; dalla sonda fra le armature esce e attraversa il filo.
   */
  setAmpere(kind, x, r, xBag) {
    const on = kind !== 'off' && r > 0.003;
    this.loop.visible = on; this.surf.visible = on && kind !== 'off';
    if (!on) return;
    this.loop.position.set(x, Y0, 0); this.loop.scale.set(1, r, r);
    const key = `${kind}|${x.toFixed(4)}|${r.toFixed(4)}|${this.R}|${this.d}|${xBag}`;
    if (key === this._surfKey) return;
    this._surfKey = key;
    let prof;
    if (kind === 'flat') prof = [[0, x], [r, x]];
    else {
      // l'anello fino a rc, il cilindro fino a xo, il fondo
      const rc = Math.max(r, this.R + 0.025);
      prof = [[r, x], [rc, x], [rc, xBag], [0, xBag]];
    }
    const geo = new THREE.LatheGeometry(prof.map(([rr, xx]) => new THREE.Vector2(Math.max(1e-5, rr), xx)), 96).rotateZ(-Math.PI / 2).translate(0, Y0, 0);
    this.surf.geometry.dispose(); this.surf.geometry = geo;
  }

  // ───────────────────────────── i cavi ─────────────────────────────
  layout() {
    const put = (obj, [x, z, r]) => { obj.position.set(x, 0, z); obj.rotation.y = r; };
    put(this.gen, LAYOUT.gen); put(this.scope, LAYOUT.scope); put(this.amp, LAYOUT.amp); put(this.shunt, LAYOUT.shunt);
    this.group.updateMatrixWorld(true);
  }
  _feet() {
    const f = [this.feetRail, ...(this.feetCap || [])];
    for (const s of [-1, 1]) f.push({ x0: s * END_X - 0.043, x1: s * END_X + 0.043, z0: -0.043, z1: 0.043, y: 0.014 });
    const [sx, sz] = LAYOUT.shunt; f.push({ x0: sx - 0.036, x1: sx + 0.036, z0: sz - 0.05, z1: sz + 0.05, y: 0.045 });
    return f;
  }
  _floorAt(x, z) {
    let y = 0;
    for (const f of this._feetList || []) if (x > f.x0 - 0.004 && x < f.x1 + 0.004 && z > f.z0 - 0.004 && z < f.z1 + 0.004) y = Math.max(y, f.y);
    return y;
  }
  cable(a, b, mat, plugMat, { side = 1, plugA = true, plugB = true, R = 0.0024, reachA = 0.024, reachB = 0.024, droop = 0.72, lift = 0, parent = this.cables } = {}) {
    const pa = a.p.clone().addScaledVector(a.d, plugA ? 0 : -0.002), pb = b.p.clone().addScaledVector(b.d, plugB ? 0 : -0.002);
    const a1 = pa.clone().addScaledVector(a.d, reachA), b1 = pb.clone().addScaledVector(b.d, reachB);
    const span = V3(b1.x - a1.x, 0, b1.z - a1.z), len = span.length(), nrm = V3(-span.z, 0, span.x).normalize();
    const mid = a1.clone().lerp(b1, 0.5).addScaledVector(nrm, side * Math.min(0.08, 0.14 * len)); mid.y = lift;
    const bend = (p1, toward, k) => {
      const h = V3(toward.x - p1.x, 0, toward.z - p1.z), L = h.length();
      return p1.clone().addScaledVector(h, Math.min(0.04, 0.4 * L) / Math.max(1e-6, L)).setY(p1.y * k);
    };
    const ba = bend(a1, mid, 0.72), bb = bend(b1, mid, droop);
    const qa = ba.clone().lerp(mid, 0.5); qa.y = lift * 0.6; const qb = bb.clone().lerp(mid, 0.5); qb.y = lift * 0.6;
    const guide = new THREE.CatmullRomCurve3([pa, a1, ba, qa, mid, qb, bb, b1, pb], false, 'centripetal');
    const pts = guide.getSpacedPoints(160), n = pts.length;
    const lo = pts.map((p, i) => (Math.min(i, n - 1 - i) > 6 ? this._floorAt(p.x, p.z) + R : -1));
    for (let i = 0; i < n; i++) pts[i].y = Math.max(pts[i].y, lo[i]);
    for (let pass = 0; pass < 8; pass++) {
      const y = pts.map((p) => p.y);
      for (let i = 7; i < n - 7; i++) pts[i].y = Math.max(lo[i], (y[i - 1] + 2 * y[i] + y[i + 1]) / 4);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    this._mesh(new THREE.TubeGeometry(curve, 220, R, 8, false), mat, parent);
    const PLUG = [[0, 0], [0.0021, 0], [0.0021, 0.0013], [0.0033, 0.0016], [0.004, 0.0032], [0.0041, 0.006], [0.0038, 0.0064], [0.0041, 0.0068], [0.0041, 0.0115], [0.0038, 0.0119], [0.0041, 0.0123], [0.0041, 0.0135], [0.0033, 0.016], [0.0027, 0.0195], [0.0026, 0.021]].map(([r, y]) => new THREE.Vector2(r, y));
    for (const [p, d, on] of [[pa, a.d, plugA], [pb, b.d, plugB]]) {
      if (!on) continue;
      const plug = this._mesh(new THREE.LatheGeometry(PLUG, 18), plugMat, parent);
      plug.position.copy(p); plug.quaternion.setFromUnitVectors(UP, d);
    }
    const out = []; for (let i = 0; i <= 90; i++) out.push(curve.getPoint(i / 90));
    return out;
  }
  _bncPlug(at, parent = this.cables) {
    const g = new THREE.Group(); g.position.copy(at.p); g.quaternion.setFromUnitVectors(UP, at.d); parent.add(g);
    this._mesh(cyl(0.0062, 0.0062, 0.011, 24).translate(0, 0.0045, 0), this.M.chrome, g);
    this._mesh(cyl(0.0045, 0.0025, 0.022, 20).translate(0, 0.02, 0), std({ color: '#2b2e33', roughness: 0.5 }), g);
  }
  /** I cavi fissi; restituisce i percorsi della corrente (dal + del generatore al −). */
  wireUp() {
    for (const m of [...this.cables.children]) { this.cables.remove(m); m.traverse((o) => o.geometry?.dispose()); }
    this.group.updateMatrixWorld(true);
    this._feetList = this._feet();
    const w = (t, obj) => ({ p: t.p.clone().applyMatrix4(obj.matrixWorld), d: t.d.clone().transformDirection(obj.matrixWorld) });
    const T = {
      gP: w(this.genOut.plus, this.gen), gN: w(this.genOut.minus, this.gen),
      sIn: w(this.shuntIn, this.shunt), sOut: w(this.shuntOut, this.shunt), sBnc: w(this.shuntBnc.t, this.shuntBnc.g),
      ch1: w(this.bnc.ch1, this.scope), ch2: w(this.bnc.ch2, this.scope), aOut: w(this.ampOut, this.amp), aIn: w(this.ampIn, this.amp),
      tL: this.terms[0], tR: this.terms[1],
    };
    this.T = T;
    const M = this.M, out = {};
    out.c1 = this.cable(T.gP, T.tL, M.redCable, M.red, { side: 1, reachB: 0.05, droop: 0.4 });
    out.c2 = this.cable(T.tR, T.sIn, M.blackCable, M.black, { side: -1, reachA: 0.05, reachB: 0.03 });
    out.c3 = this.cable(T.sOut, T.gN, M.blackCable, M.black, { side: -1, reachA: 0.03, lift: 0 });
    for (const [a, b] of [[T.sBnc, T.ch1], [T.aOut, T.ch2]]) {
      this.cable(a, b, M.probeCable, M.black, { plugA: false, plugB: false, R: 0.0022, reachA: 0.03, reachB: 0.03, side: 1 });
      this._bncPlug(a); this._bncPlug(b);
    }
    this._bncPlug(T.aIn);
    return out;
  }
  /** Il cavetto della bobina: lungo l'asta, giù per la colonnina del carrello, per terra fino all'amplificatore. */
  wireCoax() {
    if (this.coax) { this.group.remove(this.coax); this.coax.traverse((o) => o.geometry?.dispose()); }
    const g = this.coax = new THREE.Group(); this.group.add(g);
    const { x, r } = this.probeAt, aIn = this.T.aIn;
    const pts = [V3(x, Y0 + 0.0028, r + 0.005), V3(x, Y0 + 0.0028, r + 0.03), V3(x + 0.001, Y0 + 0.003, RAIL_Z - 0.03), V3(x + 0.004, Y0 + 0.017, RAIL_Z - 0.012), V3(x + 0.01, Y0 + 0.012, RAIL_Z + 0.004), V3(x + 0.01, Y0 - 0.02, RAIL_Z + 0.004), V3(x + 0.009, 0.06, RAIL_Z + 0.004), V3(x + 0.02, 0.022, RAIL_Z - 0.02)];
    const head = new THREE.CatmullRomCurve3(pts, false, 'centripetal').getSpacedPoints(80);
    const a = { p: head[head.length - 1], d: V3(0.3, 0, -1).normalize() };
    this._feetList = this._feet();
    const tail = this.cable({ p: a.p, d: V3(0, -1, 0) }, aIn, this.M.probeCable, this.M.black, { plugA: false, plugB: false, R: 0.0013, reachA: 0.004, reachB: 0.03, side: -1, parent: g });
    void tail;
    this._mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(head), 160, 0.0013, 8, false), this.M.probeCable, g);
  }
  // ───────────────────────────── la corrente nei fili ─────────────────────────────
  _buildDots() {
    const d = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0016, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffc21a', toneMapped: false }), 900);
    d.count = 0; d.frustumCulled = false; d.userData.noAO = true; d.userData.noOutline = true; this.group.add(d);
    this.dots = d; this.flows = [];
  }
  setFlows(list) {
    this.flows = list.map((pts) => {
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
      return { pts, cum, len: cum[cum.length - 1] };
    });
  }
  /** I puntini, spostati di s (m) lungo il verso della corrente. */
  drawDots(show, s) {
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), step = 0.018;
    let nb = 0;
    if (show) {
      for (const f of this.flows) {
        const off = ((s % step) + step) % step;
        let j = 0;
        for (let q = off; q < f.len; q += step) {
          if (nb >= 900) break;
          while (j < f.cum.length - 2 && f.cum[j + 1] < q) j++;
          const a = f.pts[j], b = f.pts[j + 1], t = Math.min(1, (q - f.cum[j]) / Math.max(1e-9, f.cum[j + 1] - f.cum[j]));
          p.copy(a).lerp(b, t);
          m.makeTranslation(p.x, p.y + 0.0012, p.z); this.dots.setMatrixAt(nb++, m);
        }
      }
    }
    this.dots.count = nb; this.dots.instanceMatrix.needsUpdate = true;
  }
  anchors() {
    const w = (obj, x, y, z) => V3(x, y, z).applyMatrix4(obj.matrixWorld);
    const { x, r } = this.probeAt || { x: 0, r: 0.1 };
    return {
      gen: w(this.gen, 0, 0.13, 0), scope: w(this.scope, 0, 0.22, 0), amp: w(this.amp, 0, 0.1, 0), shunt: w(this.shunt, 0, 0.075, 0),
      plates: V3(0, Y0 + (this.R || 0.15) + 0.03, 0), coil: V3(x, Y0 + 0.02, r), rail: V3(-0.32, 0.03, RAIL_Z),
      wireL: V3(-0.32, Y0 + 0.02, 0),
    };
  }
}

const NF = (d) => new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
const nf = [NF(0), NF(1), NF(2), NF(3)];
function fmtV(v) { const a = Math.abs(v); return a < 0.9995 && a > 0 ? `${nf[a < 0.01 ? 1 : 0].format(v * 1000)} mV` : `${nf[a < 9.995 ? 2 : 1].format(v)} V`; }
function fmtT(t) { return t < 1e-6 ? `${nf[0].format(t * 1e9)} ns` : t < 1e-3 ? `${nf[0].format(t * 1e6)} µs` : `${nf[0].format(t * 1000)} ms`; }
function fmtF(f) { return f >= 1e6 ? `${nf[3].format(f / 1e6)} MHz` : f >= 1000 ? `${nf[f >= 1e5 ? 1 : 2].format(f / 1000)} kHz` : `${nf[1].format(f)} Hz`; }
