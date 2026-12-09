// rig.js — il banco in 3D: il generatore di funzioni a sinistra, l'oscilloscopio a due canali dietro, il multimetro sul
// suo cavalletto a destra; davanti il pannello con i quattro morsetti e i tre pezzi in serie: la bobina da scuola con
// il nucleo di ferro che entra e esce, il condensatore a film sul suo zoccolo, il resistore di ceramica (o una
// lampadina). I cavetti con le spine a banana impilabili fra morsetti e pezzi; le due sonde, la seconda con la
// pinzetta di massa sulla linguetta del morsetto 4; i puntini della corrente che va e viene.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { TDIVS, VDIVS, COILS } from './circuit.js';

const MONO = '"Geist Mono Variable", Consolas, monospace';
const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 32) => new THREE.CylinderGeometry(r0, r1, h, seg);
const std = (o) => new THREE.MeshStandardMaterial(o);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
// dove sta ogni cosa: [x, z, rotazione attorno alla verticale]
const LAYOUT = { gen: [-0.44, -0.16, 0.42], scope: [-0.02, -0.34, 0.0], dmm: [0.36, -0.05, -0.42], board: [0.02, 0.1, 0] };
export const BASE = { W: 0.36, H: 0.02, D: 0.13 };
export const POSTS = [-0.135, -0.045, 0.045, 0.135];
const PZ = -0.04, MZ = 0.022;
export const MODX = { L: -0.09, C: 0, R: 0.09 };
const METER_TILT = -1.05, METER_Y = 0.068;
const CAPBOX = { 0.47: [0.018, 0.012, 0.008], 1: [0.02, 0.014, 0.009], 2.2: [0.025, 0.016, 0.011], 4.7: [0.03, 0.019, 0.013], 10: [0.035, 0.022, 0.016] };

/** Colore (lineare) di un corpo nero alla temperatura T, normalizzato al canale più forte. */
export function blackbody(T) {
  const t = T / 100;
  const r = t <= 66 ? 255 : 329.7 * Math.pow(t - 60, -0.1332);
  const g = t <= 66 ? 99.47 * Math.log(t) - 161.1 : 288.1 * Math.pow(t - 60, -0.0755);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5 * Math.log(t - 10) - 305.0;
  return [r, g, b].map((v) => (Math.max(0, Math.min(255, v)) / 255) ** 2.2);
}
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

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'circuito RLC';
    this.M = {
      black: std({ color: '#17181b', metalness: 0.2, roughness: 0.5 }),
      panel: std({ color: '#d9dbdf', metalness: 0.15, roughness: 0.5 }),
      dark: std({ color: '#3a3e45', metalness: 0.2, roughness: 0.5 }),
      chrome: std({ color: '#e2e4e7', metalness: 1, roughness: 0.15 }),
      brass: std({ color: '#c9a24f', metalness: 1, roughness: 0.3 }),
      red: std({ color: '#c62a1e', metalness: 0.1, roughness: 0.45 }),
      blue: std({ color: '#2f63c4', metalness: 0.1, roughness: 0.45 }),
      redCable: std({ color: '#c0281d', metalness: 0, roughness: 0.55 }),
      blackCable: std({ color: '#1b1c1e', metalness: 0, roughness: 0.55 }),
      blueCable: std({ color: '#2c5fbd', metalness: 0, roughness: 0.55 }),
      probeCable: std({ color: '#5d6168', metalness: 0, roughness: 0.5 }),
      holster: std({ color: '#f0b429', metalness: 0, roughness: 0.7 }),
      meterBody: std({ color: '#2b2e33', metalness: 0.1, roughness: 0.5 }),
      white: std({ color: '#f2f2ef', metalness: 0, roughness: 0.5 }),
      bakelite: std({ color: '#1d1b1a', metalness: 0, roughness: 0.32 }),
      nickel: std({ color: '#cfd2d6', metalness: 1, roughness: 0.26 }),
      lead: std({ color: '#8e9298', metalness: 1, roughness: 0.35 }),
      tin: std({ color: '#c9ccd0', metalness: 1, roughness: 0.3 }),
      yellow: std({ color: '#e7b62a', metalness: 0.1, roughness: 0.45 }),
      cyan: std({ color: '#2aa7c9', metalness: 0.1, roughness: 0.45 }),
      modBase: std({ color: '#d8d5cd', metalness: 0, roughness: 0.6 }),
      bobbin: std({ color: '#2a2c30', metalness: 0.05, roughness: 0.55 }),
    };
    this._buildHalos();
    this._buildGen();
    this._buildScope();
    this.dmm = this._buildMeter();
    this._buildBoard();
    this.cables = new THREE.Group(); this.group.add(this.cables);
    this._buildDots();
    this.layout();
  }
  _mesh(geo, mat, parent, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast && !mat.transparent; m.receiveShadow = true;
    (parent || this.group).add(m); return m;
  }
  _bar(a, b, r, mat, parent, cast = true) {
    const d = b.clone().sub(a), m = this._mesh(cyl(r, r, d.length(), 10), mat, parent, cast);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, d.normalize());
    return m;
  }
  /** Una faccia stampata: un piano con la sua tela, che può anche illuminarsi un poco. */
  _face(W, H, cw, glow = 0) {
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = Math.round((cw * H) / W);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, ...(glow ? { emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: glow } : {}) });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat); m.receiveShadow = true;
    return { m, cv, tex, W, H };
  }
  /** Una boccola da pannello per le spine a banana, che guarda verso +z locale. */
  _socket(parent, x, y, z, mat) {
    this._mesh(cyl(0.0058, 0.0062, 0.004, 20).rotateX(Math.PI / 2).translate(x, y, z + 0.002), mat, parent);
    this._mesh(cyl(0.0046, 0.0046, 0.006, 6).rotateX(Math.PI / 2).translate(x, y, z + 0.005), mat, parent);
    this._mesh(cyl(0.0021, 0.0021, 0.0012, 16).rotateX(Math.PI / 2).translate(x, y, z + 0.0082), this.M.brass, parent, false);
    return { p: V3(x, y, z + 0.008), d: V3(0, 0, 1) };
  }
  _knob(parent, x, y, z, r, mat = this.M.black) {
    const k = new THREE.Group(); k.position.set(x, y, z); parent.add(k);
    this._mesh(cyl(r * 1.08, r * 1.12, r * 0.25, 40).rotateX(Math.PI / 2).translate(0, 0, r * 0.12), this.M.dark, k);
    this._mesh(cyl(r * 0.92, r, r * 0.95, 40).rotateX(Math.PI / 2).translate(0, 0, r * 0.7), mat, k);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; this._mesh(new THREE.BoxGeometry(r * 0.08, r * 0.08, r * 0.8).translate(Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97, r * 0.68), mat, k, false); }
    this._mesh(new THREE.BoxGeometry(r * 0.12, r * 0.55, 0.0008).translate(0, r * 0.5, r * 1.18 + 0.0002), this.M.white, k, false);
    return k;
  }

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
    this.genP = (px, py) => P(px, py);
    // i tasti delle forme d'onda, le manopole, le boccole d'uscita, l'interruttore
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
  /** Il pannello del generatore. s: { shape, f, A, off, Vdc, on } */
  drawGen(s) {
    const key = JSON.stringify(s);
    if (key === this._genKey) return;
    this._genKey = key;
    const f = this.genFace, c = f.cv.getContext('2d'), W = f.cv.width, H = f.cv.height;
    c.fillStyle = '#cfd2d6'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#b9bdc3'; c.fillRect(600, 0, 2, H);
    // il display fluorescente
    c.fillStyle = '#0d1210'; c.beginPath(); c.roundRect(34, 30, 520, 186, 14); c.fill();
    const lit = '#7ff2d2', dim = 'rgba(127,242,210,0.12)';
    c.shadowColor = lit; c.shadowBlur = s.on ? 14 : 0;
    c.fillStyle = s.on ? lit : dim; c.textBaseline = 'alphabetic';
    if (s.on) {
      const big = s.shape === 'dc' ? `${s.Vdc < 0 ? '−' : '+'}${Math.abs(s.Vdc).toFixed(2)}` : s.f >= 1000 ? (s.f / 1000).toFixed(3) : s.f >= 100 ? s.f.toFixed(1) : s.f >= 10 ? s.f.toFixed(2) : s.f.toFixed(3);
      const unit = s.shape === 'dc' ? 'V' : s.f >= 1000 ? 'kHz' : 'Hz';
      c.font = `600 96px ${MONO}`; c.textAlign = 'right'; c.fillText(big, 410, 128);
      c.font = `600 44px ${MONO}`; c.textAlign = 'left'; c.fillText(unit, 424, 128);
      c.font = `500 30px ${MONO}`;
      c.fillText(s.shape === 'dc' ? 'USCITA CONTINUA' : `AMPL ${s.A.toFixed(2)} Vp`, 58, 184);
      if (s.shape !== 'dc') { c.textAlign = 'right'; const T = 1 / s.f; c.fillText(`T ${T < 1e-3 ? (T * 1e6).toFixed(0) + ' µs' : (T * 1000).toFixed(T < 0.01 ? 2 : 1) + ' ms'}`, 532, 184); }
    }
    c.shadowBlur = 0;
    // le icone dei tasti, con il LED acceso su quello scelto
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
    c.font = `500 19px ${MONO}`; c.fillStyle = '#5b626c'; c.fillText('10 Hz – 10 kHz · 10 Vp · 1,5 Ω', 120, 364);
    f.tex.needsUpdate = true;
    for (const [k, m] of Object.entries(this.genKeys)) m.position.z = s.on && s.shape === k ? -0.0018 : 0;
    // le manopole
    const lf = (Math.log10(Math.max(10, s.f)) - 1) / 3;
    this.kFreq.rotation.z = 2.4 - lf * 4.8;
    this.kAmpl.rotation.z = 2.4 - (s.A / 10) * 4.8;
    this.kOff.rotation.z = 0;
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
    // il manico sopra
    this._mesh(new RoundedBoxGeometry(0.2, 0.012, 0.026, 2, 0.005).translate(0, H + y0 + 0.004, 0.02), this.M.black, g);
    const f = this.scopeFace = this._face(W - 0.016, H - 0.016, 1024, 0.18);
    const zf = D / 2 - 0.01 + 0.0006;
    f.m.position.set(0, H / 2 + y0, zf); g.add(f.m);
    const P = (px, py) => V3(-f.W / 2 + (px / f.cv.width) * f.W, H / 2 + y0 + f.H / 2 - (py / f.cv.height) * f.H, zf);
    // lo schermo: un vetro scuro un po' incassato nella cornice
    const sw = 0.19, sh = 0.114, sc = P(318, 214);
    this._mesh(new RoundedBoxGeometry(sw + 0.012, sh + 0.012, 0.004, 2, 0.002).translate(sc.x, sc.y, zf + 0.0005), this.M.black, g);
    const cv = document.createElement('canvas'); cv.width = 1000; cv.height = 600;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshStandardMaterial({ color: '#000000', map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 1.05, roughness: 0.22, metalness: 0 }));
    scr.position.set(sc.x, sc.y, zf + 0.0028); scr.receiveShadow = false; scr.userData.noOutline = true; g.add(scr);
    this.screen = { cv, tex, mesh: scr };
    // le manopole, i tasti, i connettori BNC
    const pk = (px, py, r) => { const p = P(px, py); return this._knob(g, p.x, p.y, p.z, r); };
    this.kVdiv = pk(712, 120, 0.0115); this.kPos = pk(712, 246, 0.007);
    this.kTdiv = pk(872, 120, 0.0115); this.kTrig = pk(872, 246, 0.007);
    for (const [px, py] of [[680, 330], [760, 330], [850, 330], [930, 330]]) { const p = P(px, py); this._mesh(new RoundedBoxGeometry(0.014, 0.007, 0.005, 2, 0.0014).translate(p.x, p.y, p.z + 0.0025), this.M.panel, g); }
    this.bnc = {};
    for (const [id, px, mat] of [['ch1', 700, this.M.yellow], ['ch2', 820, this.M.cyan], ['ext', 940, this.M.black]]) {
      const p = P(px, 452);
      this._mesh(cyl(0.0085, 0.0085, 0.0012, 28).rotateX(Math.PI / 2).translate(p.x, p.y, p.z + 0.0006), mat, g, false);
      this._mesh(cyl(0.0052, 0.0052, 0.009, 24).rotateX(Math.PI / 2).translate(p.x, p.y, p.z + 0.0045), this.M.chrome, g);
      for (const s of [-1, 1]) this._mesh(cyl(0.0008, 0.0008, 0.0018, 8).rotateZ(Math.PI / 2).translate(p.x + s * 0.0058, p.y, p.z + 0.0062), this.M.chrome, g, false);
      this.bnc[id] = { p: V3(p.x, p.y, p.z + 0.009), d: V3(0, 0, 1) };
    }
    const pw = P(80, 452); this._mesh(new RoundedBoxGeometry(0.016, 0.009, 0.006, 2, 0.002).translate(pw.x, pw.y, pw.z + 0.003), this.M.black, g);
    this._drawScopePanel();
  }
  _drawScopePanel() {
    const f = this.scopeFace, c = f.cv.getContext('2d'), W = f.cv.width, H = f.cv.height;
    c.fillStyle = '#d4d7db'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#3a3f46'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = `600 22px ${MONO}`;
    c.fillText('V/DIV CH1', 712, 66); c.fillText('V/DIV CH2', 712, 296); c.fillText('TEMPO/DIV', 872, 66); c.fillText('TRIGGER', 872, 296);
    c.font = `600 19px ${MONO}`;
    [['AUTO', 680], ['RUN/STOP', 760], ['MISURE', 850], ['MENU', 930]].forEach(([t, x]) => c.fillText(t, x, 368));
    c.fillStyle = '#9a7a12'; c.fillText('CH1', 700, 406); c.fillStyle = '#1a7f9c'; c.fillText('CH2', 820, 406); c.fillStyle = '#3a3f46'; c.fillText('EXT', 940, 406);
    c.fillStyle = '#5b626c'; c.font = `500 17px ${MONO}`; c.fillText('1 MΩ · 15 pF   300 V CAT II', 820, 500);
    c.fillStyle = '#3a3f46'; c.font = `700 24px ${FONT}`; c.textAlign = 'left'; c.fillText('OSCILLOSCOPIO DIGITALE', 150, 462);
    c.font = `500 18px ${MONO}`; c.fillStyle = '#5b626c'; c.fillText('2 canali · 50 MHz · 1 GS/s', 150, 490);
    c.strokeStyle = '#b5b9bf'; c.lineWidth = 2; c.beginPath(); c.moveTo(652, 30); c.lineTo(652, H - 30); c.stroke();
    f.tex.needsUpdate = true;
  }
  /**
   * Lo schermo dell'oscilloscopio, due canali. d: { c1: {x, y}, c2: {x, y}, vdiv1, vdiv2, tdiv, roll, trig, run, xy,
   * meas: {v1pp, v1rms, v2pp, v2rms, f, dphi} }. Dieci divisioni in orizzontale, otto in verticale, gli zeri al centro.
   */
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
    if (d.xy) {
      // XY: CH1 in orizzontale, CH2 in verticale
      const n = Math.min(d.c1.y.length, d.c2.y.length);
      c.strokeStyle = Y1; c.lineWidth = 3; c.shadowColor = Y1; c.shadowBlur = 8; c.beginPath();
      for (let i = 0; i < n; i++) { const px = xm + (d.c1.y[i] / d.vdiv1) * dx, py = ym - (d.c2.y[i] / d.vdiv2) * dy; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
      c.stroke(); c.shadowBlur = 0;
    } else {
      trace(d.c2.x, d.c2.y, d.vdiv2, Y2);
      trace(d.c1.x, d.c1.y, d.vdiv1, Y1);
    }
    c.restore();
    if (!d.xy) {
      c.fillStyle = Y1; c.beginPath(); c.moveTo(0, ym - 9); c.lineTo(10, ym); c.lineTo(0, ym + 9); c.fill();
      if (!d.roll && d.trig != null) { c.fillStyle = '#ff8a1a'; c.beginPath(); c.moveTo(x0 + dx - 9, y0); c.lineTo(x0 + dx, y0 + 10); c.lineTo(x0 + dx + 9, y0); c.fill(); }
    }
    c.font = `600 26px ${MONO}`; c.textBaseline = 'middle';
    c.fillStyle = d.run ? '#3bd16f' : '#ff5a4a'; c.beginPath(); c.roundRect(10, 10, 88, 32, 6); c.fill();
    c.fillStyle = '#04070a'; c.textAlign = 'center'; c.fillText(d.run ? (d.roll ? 'ROLL' : 'RUN') : 'STOP', 54, 27);
    c.textAlign = 'left'; c.fillStyle = '#e6e9ee'; c.fillText(d.xy ? 'XY' : `${fmtT(d.tdiv)}/div`, 116, 27);
    const m = d.meas;
    if (m && !d.xy) { c.textAlign = 'right'; c.fillStyle = '#e6e9ee'; c.fillText(`${m.f ? `f ${fmtF(m.f)}` : ''}${m.dphi != null ? `   Δφ ${m.dphi > 0 ? '+' : '−'}${nf[0].format(Math.abs(m.dphi))}°` : ''}`, W - 14, 27); }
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

  // ───────────────────────────── multimetro ─────────────────────────────
  _buildMeter() {
    const g = new THREE.Group(); this.group.add(g);
    const inner = new THREE.Group(); inner.rotation.x = METER_TILT; inner.position.y = METER_Y; g.add(inner);
    const W = 0.09, H = 0.18, D = 0.036;
    this._mesh(new RoundedBoxGeometry(W + 0.012, H + 0.012, D + 0.008, 4, 0.012), this.M.holster, inner);
    this._mesh(new RoundedBoxGeometry(W, H, D + 0.01, 3, 0.006), this.M.meterBody, inner);
    for (const sx of [-1, 1]) this._bar(V3(sx * 0.03, 0.074, -0.054), V3(sx * 0.03, 0.002, -0.098), 0.0016, this.M.chrome, g);
    this._bar(V3(-0.03, 0.002, -0.098), V3(0.03, 0.002, -0.098), 0.0016, this.M.chrome, g);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 1024;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.006, H - 0.006), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
    face.position.z = D / 2 + 0.0055; face.receiveShadow = true; inner.add(face);
    const knob = this._mesh(cyl(0.017, 0.018, 0.01, 32).rotateX(Math.PI / 2), this.M.black, inner); knob.position.set(0, -0.012, D / 2 + 0.01);
    this._mesh(new THREE.BoxGeometry(0.004, 0.026, 0.004).translate(0, 0.006, 0.006), this.M.panel, knob, false);
    const jacks = {};
    for (const [id, x, mat] of [['in', -0.022, this.M.red], ['com', 0.022, this.M.black]]) {
      this._mesh(cyl(0.0052, 0.0052, 0.008, 20).rotateX(Math.PI / 2).translate(x, -0.068, D / 2 + 0.007), mat, inner);
      jacks[id] = { p: V3(x, -0.068, D / 2 + 0.012), d: V3(0, 0, 1) };
    }
    const m = { g, inner, cv, tex, jacks, knob, last: '' };
    this.drawMeter(m, { txt: '0.00', unit: 'V', range: '', mode: 'ac' });
    return m;
  }
  /** Il display e la ghiera: mode 'dc' (V⎓, la media) o 'ac' (V~, il valore efficace). */
  drawMeter(m, { txt, unit, range, mode }) {
    const key = `${txt}|${unit}|${range}|${mode}`;
    if (key === m.last) return;
    m.last = key;
    const c = m.cv.getContext('2d'), W = 512;
    c.fillStyle = '#2b2e33'; c.fillRect(0, 0, W, 1024);
    c.fillStyle = '#a3ab93'; c.beginPath(); c.roundRect(36, 46, W - 72, 300, 20); c.fill();
    c.fillStyle = '#1b1f18'; c.font = `600 140px ${MONO}`; c.textAlign = 'right'; c.textBaseline = 'middle';
    const tw = c.measureText(txt).width, sx = Math.min(1, 330 / tw);
    c.save(); c.translate(W - 128, 214); c.scale(sx, 1); c.fillText(txt, 0, 0); c.restore();
    c.font = `600 52px ${MONO}`; c.textAlign = 'left'; c.fillText(unit, W - 120, 232);
    c.font = `600 34px ${MONO}`; c.fillText(mode === 'dc' ? 'DC  AUTO' : 'AC  TRMS  AUTO', 66, 92);
    c.textAlign = 'right'; c.font = `500 32px ${MONO}`; c.fillText(range, W - 66, 92);
    if (mode === 'ac') { c.font = `600 46px ${MONO}`; c.textAlign = 'left'; c.fillText('~', 66, 296); }
    c.textBaseline = 'alphabetic';
    c.font = `700 44px ${FONT}`; c.textAlign = 'center'; c.fillStyle = '#7fc8ff'; c.fillText('MULTIMETRO', W / 2, 410);
    c.font = `600 38px ${FONT}`;
    for (const [t, a] of [['OFF', -2.2], ['V⎓', -1.25], ['V~', -0.5], ['Ω', 0.4], ['A⎓', 1.25], ['A~', 1.95]]) {
      const on = (t === 'V⎓' && mode === 'dc') || (t === 'V~' && mode === 'ac');
      c.fillStyle = on ? '#ffd24a' : '#d6d8dc'; c.fillText(t, W / 2 + Math.sin(a) * 152, 604 - Math.cos(a) * 152);
    }
    c.font = `600 32px ${MONO}`; c.fillStyle = '#c9ccd1';
    c.fillText('VΩ', 122, 990); c.fillText('COM', 390, 990);
    m.tex.needsUpdate = true;
    m.knob.rotation.z = mode === 'dc' ? 1.25 : 0.5;
  }

  // ───────────────────────────── il pannello e i tre pezzi ─────────────────────────────
  _buildBoard() {
    const g = this.board = new THREE.Group(); this.group.add(g);
    const { W, H, D } = BASE;
    const cw = 2048, ch = Math.round((cw * D) / W);
    const X = (x) => ((x + W / 2) / W) * cw, Z = (z) => ((z + D / 2) / D) * ch;
    const tex = canvasTexture(cw, ch, (c) => {
      c.fillStyle = '#3a434e'; c.fillRect(0, 0, cw, ch);
      c.strokeStyle = 'rgba(235,238,242,0.85)'; c.fillStyle = 'rgba(235,238,242,0.9)'; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round';
      // i numeri dei morsetti
      c.font = `700 64px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      POSTS.forEach((x, k) => c.fillText(String(k + 1), X(x + 0.019), Z(PZ)));
      // lo schema in serie stampato lungo il bordo davanti: 1 —L— 2 —C— 3 —R— 4 ⏚
      const zs = Z(D / 2 - 0.009), hh = 22;
      c.beginPath(); c.moveTo(X(POSTS[0]), zs); c.lineTo(X(POSTS[3]), zs); c.stroke();
      c.fillStyle = '#3a434e';
      c.fillRect(X(MODX.L) - 70, zs - hh, 140, 2 * hh); c.fillRect(X(MODX.C) - 14, zs - hh - 4, 28, 2 * hh + 8); c.fillRect(X(MODX.R) - 60, zs - hh, 120, 2 * hh);
      c.beginPath();
      for (let k = 0; k < 4; k++) c.arc(X(MODX.L) - 52 + 35 * k, zs, 17, Math.PI, 0);
      c.moveTo(X(MODX.L) - 70, zs); c.lineTo(X(MODX.L) - 69, zs); c.moveTo(X(MODX.L) + 70, zs); c.lineTo(X(MODX.L) + 68, zs);
      c.moveTo(X(MODX.C) - 10, zs - hh); c.lineTo(X(MODX.C) - 10, zs + hh); c.moveTo(X(MODX.C) + 10, zs - hh); c.lineTo(X(MODX.C) + 10, zs + hh);
      c.stroke();
      c.strokeRect(X(MODX.R) - 50, zs - 15, 100, 30);
      c.fillStyle = 'rgba(235,238,242,0.9)';
      for (const k of [0, 1, 2, 3]) { c.beginPath(); c.arc(X(POSTS[k]), zs, 9, 0, Math.PI * 2); c.fill(); }
      c.font = `600 40px ${MONO}`;
      c.fillText('L', X(MODX.L), zs - 52); c.fillText('C', X(MODX.C), zs - 52); c.fillText('R', X(MODX.R), zs - 52);
      // la massa al morsetto 4
      const gx = X(POSTS[3]) + 60;
      c.beginPath(); c.moveTo(X(POSTS[3]), zs); c.lineTo(gx, zs); c.lineTo(gx, zs + 14);
      c.moveTo(gx - 22, zs + 14); c.lineTo(gx + 22, zs + 14); c.moveTo(gx - 14, zs + 24); c.lineTo(gx + 14, zs + 24); c.moveTo(gx - 6, zs + 34); c.lineTo(gx + 6, zs + 34); c.stroke();
    }, { aniso: 16 });
    this._mesh(new RoundedBoxGeometry(W, H, D, 2, 0.003).translate(0, H / 2, 0), std({ color: '#353d47', roughness: 0.55 }), g);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.004, D - 0.004).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }));
    top.position.y = H + 0.00004; top.receiveShadow = true; top.userData.noOutline = true; g.add(top);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this._mesh(cyl(0.007, 0.0075, 0.004, 20).translate(sx * (W / 2 - 0.016), -0.0, sz * (D / 2 - 0.016)), std({ color: '#222326', roughness: 0.85 }), g, false);
    // i quattro morsetti, ciascuno con la sua linguetta d'ottone davanti
    this.posts = POSTS.map((x, k) => {
      const z = PZ, mat = k === 0 ? this.M.red : k === 3 ? this.M.black : this.M.blue;
      this._mesh(cyl(0.0085, 0.0095, 0.004, 6).translate(x, H + 0.002, z), this.M.brass, g);
      this._mesh(cyl(0.0042, 0.0042, 0.044, 20).translate(x, H + 0.022, z), this.M.brass, g);
      for (let i = 0; i < 14; i++) this._mesh(new THREE.TorusGeometry(0.0042, 0.00035, 6, 24).rotateX(Math.PI / 2).translate(x, H + 0.012 + i * 0.0016, z), this.M.brass, g, false);
      this._mesh(cyl(0.0085, 0.0085, 0.012, 24).translate(x, H + 0.05, z), mat, g);
      this._mesh(new THREE.TorusGeometry(0.0085, 0.0012, 8, 24).rotateX(Math.PI / 2).translate(x, H + 0.056, z), mat, g, false);
      this._mesh(new THREE.BoxGeometry(0.007, 0.0008, 0.012).translate(x, H + 0.0004, z + 0.013), this.M.brass, g, false);
      return { x, z, top: V3(x, H + 0.056, z) };
    });
    this.coilG = new THREE.Group(); this.coilG.position.set(MODX.L, 0, MZ); g.add(this.coilG);
    this.capG = new THREE.Group(); this.capG.position.set(MODX.C, 0, MZ); g.add(this.capG);
    this.resG = new THREE.Group(); this.resG.position.set(MODX.R, 0, MZ); g.add(this.resG);
    this._buildCore();
    this._buildProbes();
    this.light = new THREE.PointLight('#ffd7a0', 0, 0.9, 2); g.add(this.light);
    g.add(this.haloLamp);
  }
  _clear(g) { for (const c of [...g.children]) { g.remove(c); c.traverse((o) => { o.geometry?.dispose(); if (o.material?.map && o.material.userData.own) o.material.map.dispose(); }); } }
  /** Una boccola sopra un pezzo, che guarda in alto. */
  _upSocket(parent, x, y, z, mat) {
    this._mesh(cyl(0.0058, 0.0062, 0.004, 20).translate(x, y + 0.002, z), mat, parent);
    this._mesh(cyl(0.0046, 0.0046, 0.004, 6).translate(x, y + 0.005, z), mat, parent);
    this._mesh(cyl(0.0021, 0.0021, 0.0012, 16).translate(x, y + 0.0072, z), this.M.brass, parent, false);
    return { p: V3(x, y + 0.007, z), d: V3(0, 1, 0) };
  }
  /** Lo zoccolo grigio dei pezzi piccoli, con le due boccole; restituisce l'altezza del piano sopra. */
  _modBase(g) {
    const H = BASE.H, h = 0.012;
    this._mesh(new RoundedBoxGeometry(0.066, h, 0.034, 2, 0.002).translate(0, H + h / 2, 0), this.M.modBase, g);
    return H + h;
  }
  _label(W, H, draw, cw = 512) {
    const tex = canvasTexture(cw, Math.round((cw * H) / W), draw, { aniso: 8 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
    m.material.userData.own = true; m.userData.noOutline = true; m.userData.noAO = true; m.receiveShadow = true;
    return m;
  }
  /** La bobina da scuola: rocchetto con le guance quadrate, l'avvolgimento di rame, le boccole sopra le guance. */
  setCoil(n) {
    const g = this.coilG; this._clear(g);
    const co = COILS[n], H = BASE.H, cy = H + 0.023, r = co.r;
    for (const s of [-1, 1]) this._mesh(new RoundedBoxGeometry(0.01, 0.046, 0.046, 2, 0.002).translate(s * 0.025, cy, 0), this.M.bobbin, g);
    this._mesh(new THREE.BoxGeometry(0.041, 0.017, 0.017).translate(0, cy, 0), this.M.bobbin, g);
    const turns = Math.round(n / 8);
    const wt = canvasTexture(64, 1024, (c) => {
      c.fillStyle = '#a85a22'; c.fillRect(0, 0, 64, 1024);
      for (let k = 0; k < turns; k++) { const y = (k / turns) * 1024; const gr = c.createLinearGradient(0, y, 0, y + 1024 / turns); gr.addColorStop(0, '#7a3c14'); gr.addColorStop(0.45, '#e3995a'); gr.addColorStop(1, '#7a3c14'); c.fillStyle = gr; c.fillRect(0, y, 64, 1024 / turns); }
    }, { aniso: 8 });
    const wm = new THREE.MeshStandardMaterial({ map: wt, metalness: 0.75, roughness: 0.32 }); wm.userData.own = true;
    this._mesh(new THREE.CylinderGeometry(r, r, 0.04, 72, 1, true).rotateZ(Math.PI / 2).translate(0, cy, 0), wm, g);
    const lab = this._label(0.034, 0.03, (c) => {
      const w = c.canvas.width, h = c.canvas.height; c.fillStyle = '#ebe7dc'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1d1f23'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `700 ${h * 0.34}px ${FONT}`; c.fillText(String(n), w / 2, h * 0.36);
      c.font = `600 ${h * 0.16}px ${FONT}`; c.fillText('SPIRE', w / 2, h * 0.66);
      c.font = `500 ${h * 0.11}px ${MONO}`; c.fillText(`${(co.L * 1000).toFixed(co.L < 0.01 ? 1 : 0)} mH · ${String(co.R).replace('.', ',')} Ω`, w / 2, h * 0.86);
    }, 256);
    lab.position.set(0.025, cy, 0.0232); g.add(lab);
    this.coilJ = { a: this._upSocket(g, -0.025, cy + 0.023, 0, this.M.bakelite), b: this._upSocket(g, 0.025, cy + 0.023, 0, this.M.bakelite) };
    // il percorso della corrente: giù dalla boccola, poi lungo l'avvolgimento, a spirale
    const path = [V3(-0.025, cy + 0.029, 0), V3(-0.025, cy + 0.02, 0), V3(-0.02, cy + r + 0.0006, 0)];
    const nt = 9;
    for (let i = 1; i <= 160; i++) { const t = i / 160, a = t * nt * Math.PI * 2; path.push(V3(-0.02 + 0.04 * t, cy + (r + 0.0006) * Math.cos(a), (r + 0.0006) * Math.sin(a))); }
    path.push(V3(0.025, cy + 0.02, 0), V3(0.025, cy + 0.029, 0));
    this.coilPath = path;
    this.coilTop = V3(0, cy + 0.032, 0);
    this.coilCy = cy;
  }
  /** Il nucleo di ferro lamellare: dentro il rocchetto, o appoggiato sul pannello davanti alla bobina. */
  _buildCore() {
    const lam = canvasTexture(64, 512, (c) => { c.fillStyle = '#7d8288'; c.fillRect(0, 0, 64, 512); for (let k = 0; k < 24; k++) { c.fillStyle = k % 2 ? '#5c6167' : '#8a8f95'; c.fillRect(0, (k / 24) * 512, 64, 512 / 48); } }, { aniso: 8 });
    const m = new THREE.MeshStandardMaterial({ map: lam, metalness: 0.7, roughness: 0.42 });
    this.core = this._mesh(new RoundedBoxGeometry(0.084, 0.0125, 0.0125, 2, 0.0008), m, this.board);
    this.coreK = 0; this.coreTarget = 0;
    this._placeCore();
  }
  _placeCore() {
    const k = this.coreK, H = BASE.H, inP = V3(MODX.L, H + 0.023, MZ), outP = V3(MODX.L, H + 0.00625, MZ + 0.033);
    // esce di lato, poi scende sul pannello
    const s = Math.min(1, k * 1.6), d = Math.max(0, (k - 0.6) / 0.4);
    const p = inP.clone(); p.x -= 0.075 * s * (1 - d);
    p.lerp(outP, d);
    this.core.position.copy(p);
  }
  setCore(on, instant = false) { this.coreTarget = on ? 0 : 1; if (instant) { this.coreK = this.coreTarget; this._placeCore(); } }
  stepCore(dt) { if (Math.abs(this.coreK - this.coreTarget) < 1e-4) return; this.coreK += Math.sign(this.coreTarget - this.coreK) * Math.min(Math.abs(this.coreTarget - this.coreK), dt * 1.4); this._placeCore(); }
  /** Il condensatore a film sul suo zoccolo, grande quanto la sua capacità. */
  setCap(C) {
    const g = this.capG; this._clear(g);
    const y = this._modBase(g), [l, h, w] = CAPBOX[C];
    const mat = new THREE.MeshPhysicalMaterial({ color: '#c33a2b', roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.4 });
    this._mesh(new RoundedBoxGeometry(l, h, w, 2, 0.0012).translate(0, y + h / 2 + 0.0004, 0), mat, g);
    const lab = this._label(l - 0.002, h - 0.003, (c) => {
      const W = c.canvas.width, Hc = c.canvas.height; c.fillStyle = '#c33a2b'; c.fillRect(0, 0, W, Hc);
      c.fillStyle = '#f6efe2'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `700 ${Hc * 0.36}px ${FONT}`; c.fillText(`${String(C).replace('.', ',')} µF`, W / 2, Hc * 0.36);
      c.font = `600 ${Hc * 0.2}px ${MONO}`; c.fillText('MKT 250 V~', W / 2, Hc * 0.74);
    });
    lab.position.set(0, y + h / 2 + 0.0004, w / 2 + 0.00006); g.add(lab);
    this.capJ = { a: this._upSocket(g, -0.026, y, 0, this.M.modBase), b: this._upSocket(g, 0.026, y, 0, this.M.modBase) };
    this.capPath = [V3(-0.026, y + 0.007, 0), V3(-0.026, y + 0.001, 0), V3(-l / 2, y + 0.002, 0), V3(-0.0015, y + h / 2, 0), V3(0.0015, y + h / 2, 0), V3(l / 2, y + 0.002, 0), V3(0.026, y + 0.001, 0), V3(0.026, y + 0.007, 0)];
    this.capTop = V3(0, y + h + 0.006, 0);
  }
  /** Il resistore di ceramica sul suo zoccolo, oppure il portalampada con la lampadina. */
  setRes(R) {
    const g = this.resG; this._clear(g);
    this.filMat = null; this.lampGlass = null;
    const y = this._modBase(g);
    if (R === 'lamp') {
      const L2 = (pts) => pts.map(([r, yy]) => new THREE.Vector2(r, yy));
      this._mesh(new THREE.LatheGeometry(L2([[0, 0], [0.0125, 0], [0.0125, 0.0035], [0.0098, 0.0045], [0.0098, 0.0185], [0.009, 0.0205], [0.0064, 0.0205], [0.006, 0.012], [0, 0.012]]), 48).translate(0, y, 0), this.M.bakelite, g);
      const yb = y + 0.012, y0 = yb + 0.011, yf = y0 + 0.0135;
      const thr = [[0.0042, 0]]; for (let i = 0; i <= 60; i++) { const yy = (0.0105 * i) / 60; thr.push([0.005 + 0.00035 * Math.sin((2 * Math.PI * yy) / 0.0018), yy]); }
      thr.push([0.0046, 0.0112]);
      this._mesh(new THREE.LatheGeometry(L2(thr), 40).translate(0, yb, 0), this.M.nickel, g);
      this.lampGlass = new THREE.MeshPhysicalMaterial({ color: '#f8faf9', metalness: 0, roughness: 0.04, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1, envMapIntensity: 2, emissive: '#ffb060', emissiveIntensity: 0 });
      const bulb = this._mesh(new THREE.LatheGeometry(L2([[0.0046, 0], [0.0049, 0.0025], [0.0062, 0.0055], [0.0078, 0.0095], [0.0084, 0.0135], [0.0081, 0.018], [0.0068, 0.0222], [0.0045, 0.0249], [0.0018, 0.0262], [0, 0.0265]]), 48).translate(0, y0, 0), this.lampGlass, g, false);
      bulb.renderOrder = 5; bulb.userData.noOutline = true;
      const stem = new THREE.MeshStandardMaterial({ color: '#eef3f2', roughness: 0.15, transparent: true, opacity: 0.55, depthWrite: false });
      this._mesh(cyl(0.0014, 0.0026, 0.0055, 16).translate(0, y0 + 0.0022, 0), stem, g, false).renderOrder = 4;
      for (const s of [-1, 1]) {
        this._bar(V3(s * 0.0007, y0, 0), V3(s * 0.0007, y0 + 0.0062, 0), 0.0002, this.M.lead, g, false);
        this._bar(V3(s * 0.0007, y0 + 0.0062, 0), V3(s * 0.0027, yf, 0), 0.0002, this.M.lead, g, false);
      }
      this.filMat = std({ color: '#3a3a3a', emissive: '#000000', roughness: 0.4, metalness: 0.6 });
      const pts = []; for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * Math.PI * 2 * 12; pts.push(V3(-0.0027 + 0.0054 * t, yf + 0.00034 * Math.sin(a), 0.00034 * Math.cos(a))); }
      this._mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.0001, 5, false), this.filMat, g, false);
      this.resPath = [V3(-0.026, y + 0.007, 0), V3(-0.026, y + 0.001, 0), V3(-0.004, y + 0.006, 0), V3(-0.0027, yf, 0), V3(0.0027, yf, 0), V3(0.004, y + 0.006, 0), V3(0.026, y + 0.001, 0), V3(0.026, y + 0.007, 0)];
      this.hotSpot = V3(MODX.R, yf, MZ);
      this.resTop = V3(0, y0 + 0.03, 0);
    } else {
      const L = 0.034, S = 0.008, yr = y + 0.0085;
      this._mesh(new RoundedBoxGeometry(L, S, S, 2, 0.0007).translate(0, yr, 0), new THREE.MeshPhysicalMaterial({ color: '#f1eee6', roughness: 0.78 }), g);
      const lab = this._label(L - 0.004, S - 0.0016, (c) => {
        const W = c.canvas.width, Hc = c.canvas.height; c.fillStyle = '#f1eee6'; c.fillRect(0, 0, W, Hc);
        c.fillStyle = '#2a2f36'; c.font = `700 ${Hc * 0.62}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`5W ${R}ΩJ`, W / 2, Hc * 0.54);
      });
      lab.position.set(0, yr, S / 2 + 0.00005); g.add(lab);
      for (const s of [-1, 1]) this._mesh(polyTube([V3(s * (L / 2 - 0.001), yr, 0), V3(s * (L / 2 + 0.003), yr, 0), V3(s * 0.0205, yr - 0.004, 0), V3(s * 0.0205, y, 0)], 0.00042, 8), this.M.tin, g, false);
      this.resPath = [V3(-0.026, y + 0.007, 0), V3(-0.026, y + 0.001, 0), V3(-0.0205, y + 0.001, 0), V3(-0.0205, yr - 0.004, 0), V3(-L / 2 - 0.003, yr, 0), V3(L / 2 + 0.003, yr, 0), V3(0.0205, yr - 0.004, 0), V3(0.0205, y + 0.001, 0), V3(0.026, y + 0.001, 0), V3(0.026, y + 0.007, 0)];
      this.hotSpot = V3(MODX.R, yr, MZ);
      this.resTop = V3(0, yr + 0.012, 0);
    }
    this.resJ = { a: this._upSocket(g, -0.026, y, 0, this.M.modBase), b: this._upSocket(g, 0.026, y, 0, this.M.modBase) };
    this.light.position.copy(this.hotSpot); this.haloLamp.position.copy(this.hotSpot);
    this.light.intensity = 0; this.haloLamp.visible = false;
  }
  /** La lampadina accesa: temperatura del filamento e luce (0…1). */
  showLoad({ T = 293, glow = 0 }) {
    if (!this.filMat) return;
    const bb = blackbody(Math.max(1000, T)), b = glow;
    this.filMat.emissive.setRGB(bb[0], bb[1], bb[2]); this.filMat.emissiveIntensity = b * 30;
    this.light.color.setRGB(bb[0], bb[1], bb[2]); this.light.intensity = b * 0.006;
    const h = this.haloLamp.material;
    this.haloLamp.visible = b > 0.003; h.color.setRGB(bb[0], bb[1], bb[2]); h.opacity = Math.min(1, b * 1.3); this.haloLamp.scale.setScalar(0.018 + 0.045 * Math.sqrt(b));
    this.lampGlass.emissive.setRGB(bb[0], bb[1], bb[2]); this.lampGlass.emissiveIntensity = b * 0.35;
  }
  _buildHalos() {
    const tex = canvasTexture(128, 128, (c) => { const r = c.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,0.55)'); r.addColorStop(0.5, 'rgba(255,255,255,0.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 128, 128); }, { srgb: false });
    this.haloLamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.haloLamp.visible = false; this.haloLamp.renderOrder = 8; this.haloLamp.userData.noAO = true; this.haloLamp.userData.noOutline = true;
  }

  // ───────────────────────────── le sonde ─────────────────────────────
  _makeClip(parent, color = 'black', s = 0.55) {
    const g = new THREE.Group(); parent.add(g); g.scale.setScalar(s);
    for (const sg of [-1, 1]) {
      const j = new THREE.Group(); j.rotation.x = sg * 0.05; g.add(j);
      this._mesh(new THREE.BoxGeometry(0.0042, 0.026, 0.0011).translate(0, -0.012, sg * 0.0014), this.M.chrome, j);
      for (let k = 0; k < 6; k++) this._mesh(new THREE.BoxGeometry(0.0042, 0.0007, 0.0007).rotateX(Math.PI / 4).translate(0, -0.0008 - k * 0.0014, sg * 0.0008), this.M.chrome, j, false);
    }
    this._mesh(cyl(0.0016, 0.0016, 0.0075, 12).rotateZ(Math.PI / 2).translate(0, -0.021, 0), this.M.chrome, g);
    this._mesh(cyl(0.0042, 0.0058, 0.032, 20).scale(1, 1, 0.8).translate(0, -0.036, 0), color === 'red' ? this.M.red : this.M.black, g);
    return { g, tail: { p: V3(0, -0.053, 0), d: V3(0, -1, 0) } };
  }
  /** Una sonda: l'uncino attorno al gambo del morsetto k, il corpo che sale all'indietro verso l'oscilloscopio. */
  _probe(k, ringMat, dir) {
    const P = this.posts[k], H = BASE.H, hy = H + 0.028;
    const g = new THREE.Group(); g.position.set(P.x, hy, P.z); this.board.add(g);
    g.quaternion.setFromUnitVectors(UP, dir.clone().normalize());
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.0049, 0.00045, 8, 28, Math.PI * 1.7).rotateX(Math.PI / 2).rotateY(Math.PI * 0.65), this.M.chrome);
    hook.position.set(P.x, hy, P.z); hook.castShadow = true; this.board.add(hook);
    const L2 = (pts) => pts.map(([r, yy]) => new THREE.Vector2(r, yy));
    this._mesh(cyl(0.0005, 0.0005, 0.012, 8).translate(0, 0.006, 0), this.M.chrome, g, false);
    this._mesh(new THREE.LatheGeometry(L2([[0, 0.009], [0.0018, 0.01], [0.0024, 0.024], [0.0042, 0.026], [0.0042, 0.029], [0.003, 0.03], [0.0036, 0.034], [0.0046, 0.06], [0.0046, 0.1], [0.0036, 0.104], [0.0022, 0.112], [0.0018, 0.13], [0, 0.13]]), 32), std({ color: '#2b2e33', roughness: 0.45 }), g);
    this._mesh(new THREE.TorusGeometry(0.0047, 0.0011, 10, 28).rotateX(Math.PI / 2).translate(0, 0.07, 0), ringMat, g, false);
    return { g, tail: { p: V3(0, 0.13, 0), d: V3(0, 1, 0) } };
  }
  _buildProbes() {
    const H = BASE.H;
    this.probe1 = this._probe(0, this.M.yellow, V3(0.16, 0.42, -0.9));
    this.probe2 = this._probe(2, this.M.cyan, V3(0.0, 0.42, -0.9));
    // le masse dei due canali sono unite dentro l'oscilloscopio: la pinzetta di CH2 morde la linguetta del morsetto 4,
    // quella di CH1 resta appoggiata sul pannello
    const aim = (k, axis, u) => { const yv = u.clone().normalize().negate(), xv = axis.clone().addScaledVector(yv, -axis.dot(yv)).normalize(), zv = xv.clone().cross(yv); k.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xv, yv, zv)); };
    this.gnd2 = this._makeClip(this.board, 'black', 0.5);
    aim(this.gnd2, V3(0, 0, 1), V3(-0.45, 0.62, -0.6));
    this.gnd2.g.position.set(POSTS[3] - 0.0034, H + 0.0006, PZ + 0.015);
    this.gnd1 = this._makeClip(this.board, 'black', 0.5);
    aim(this.gnd1, V3(0, 1, 0), V3(0.2, 0.02, -1));
    this.gnd1.g.position.set(POSTS[0] + 0.03, H + 0.0024, PZ - 0.002);
  }

  // ───────────────────────────── i cavi ─────────────────────────────
  layout() {
    const put = (obj, [x, z, r]) => { obj.position.set(x, 0, z); obj.rotation.y = r; };
    put(this.gen, LAYOUT.gen); put(this.scope, LAYOUT.scope); put(this.dmm.g, LAYOUT.dmm); put(this.board, LAYOUT.board);
    this.group.updateMatrixWorld(true);
    const [bx, bz] = LAYOUT.board, H = BASE.H;
    this.feet = [{ x0: bx - BASE.W / 2, x1: bx + BASE.W / 2, z0: bz - BASE.D / 2, z1: bz + BASE.D / 2, y: H }];
    for (const x of [MODX.C, MODX.R]) this.feet.push({ x0: bx + x - 0.033, x1: bx + x + 0.033, z0: bz + MZ - 0.017, z1: bz + MZ + 0.017, y: H + 0.012 });
    this.feet.push({ x0: bx + MODX.L - 0.03, x1: bx + MODX.L + 0.03, z0: bz + MZ - 0.023, z1: bz + MZ + 0.023, y: H + 0.046 });
  }
  _floorAt(x, z) {
    let y = 0;
    for (const f of this.feet || []) if (x > f.x0 - 0.004 && x < f.x1 + 0.004 && z > f.z0 - 0.004 && z < f.z1 + 0.004) y = Math.max(y, f.y);
    return y;
  }
  cable(a, b, mat, plugMat, { side = 1, stackA = 0, stackB = 0, plugA = true, plugB = true, R = 0.0024, reachA = 0.024, reachB = 0.024, droop = 0.72, lift = 0 } = {}) {
    const pa = a.p.clone().addScaledVector(a.d, plugA ? 0.019 * stackA : -0.002), pb = b.p.clone().addScaledVector(b.d, plugB ? 0.019 * stackB : -0.002);
    const a1 = pa.clone().addScaledVector(a.d, reachA), b1 = pb.clone().addScaledVector(b.d, reachB);
    const span = V3(b1.x - a1.x, 0, b1.z - a1.z), len = span.length(), nrm = V3(-span.z, 0, span.x).normalize();
    const mid = a1.clone().lerp(b1, 0.5).addScaledVector(nrm, side * Math.min(0.06, 0.12 * len)); mid.y = lift;
    const bend = (p1, toward, k) => {
      const h = V3(toward.x - p1.x, 0, toward.z - p1.z), L = h.length();
      return p1.clone().addScaledVector(h, Math.min(0.03, 0.4 * L) / Math.max(1e-6, L)).setY(p1.y * k);
    };
    const ba = bend(a1, mid, 0.72), bb = bend(b1, mid, droop);
    const qa = ba.clone().lerp(mid, 0.5); qa.y = lift * 0.6; const qb = bb.clone().lerp(mid, 0.5); qb.y = lift * 0.6;
    const guide = new THREE.CatmullRomCurve3([pa, a1, ba, qa, mid, qb, bb, b1, pb], false, 'centripetal');
    const pts = guide.getSpacedPoints(140), n = pts.length;
    const lo = pts.map((p, i) => (Math.min(i, n - 1 - i) > 6 ? this._floorAt(p.x, p.z) + R : -1));
    for (let i = 0; i < n; i++) pts[i].y = Math.max(pts[i].y, lo[i]);
    for (let pass = 0; pass < 8; pass++) {
      const y = pts.map((p) => p.y);
      for (let i = 7; i < n - 7; i++) pts[i].y = Math.max(lo[i], (y[i - 1] + 2 * y[i] + y[i + 1]) / 4);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    this._mesh(new THREE.TubeGeometry(curve, 200, R, 8, false), mat, this.cables);
    const PLUG = [[0, 0], [0.0021, 0], [0.0021, 0.0013], [0.0033, 0.0016], [0.004, 0.0032], [0.0041, 0.006], [0.0038, 0.0064], [0.0041, 0.0068], [0.0041, 0.0115], [0.0038, 0.0119], [0.0041, 0.0123], [0.0041, 0.0135], [0.0033, 0.016], [0.0027, 0.0195], [0.0026, 0.021]].map(([r, y]) => new THREE.Vector2(r, y));
    for (const [p, d, on] of [[pa, a.d, plugA], [pb, b.d, plugB]]) {
      if (!on) continue;
      const plug = this._mesh(new THREE.LatheGeometry(PLUG, 18), plugMat, this.cables);
      plug.position.copy(p); plug.quaternion.setFromUnitVectors(UP, d);
    }
    const out = []; for (let i = 0; i <= 80; i++) out.push(curve.getPoint(i / 80));
    return out;
  }
  /** Tutti i cavi. dmmAt: dove sono i puntali del multimetro ('g' generatore, 'L', 'C', 'R'). */
  wireUp(dmmAt = 'C') {
    for (const m of [...this.cables.children]) { this.cables.remove(m); m.traverse((o) => o.geometry?.dispose()); }
    this.board.updateMatrixWorld(true);
    const M = this.M, w = (t, obj) => ({ p: t.p.clone().applyMatrix4(obj.matrixWorld), d: t.d.clone().transformDirection(obj.matrixWorld) });
    const T = {
      gP: w(this.genOut.plus, this.gen), gN: w(this.genOut.minus, this.gen),
      vIn: w(this.dmm.jacks.in, this.dmm.inner), vCom: w(this.dmm.jacks.com, this.dmm.inner),
      ch1: w(this.bnc.ch1, this.scope), ch2: w(this.bnc.ch2, this.scope),
      post: this.posts.map((P) => w({ p: P.top, d: V3(0, 1, 0) }, this.board)),
      cA: w(this.coilJ.a, this.coilG), cB: w(this.coilJ.b, this.coilG),
      kA: w(this.capJ.a, this.capG), kB: w(this.capJ.b, this.capG),
      rA: w(this.resJ.a, this.resG), rB: w(this.resJ.b, this.resG),
    };
    this.T = T;
    const patch = (a, b, mat, plug, sa, sb, side = 1) => this.cable(a, b, mat, plug, { stackA: sa, stackB: sb, side, R: 0.0017, reachA: 0.014, reachB: 0.014, droop: 0.9 });
    const out = {};
    out.pL1 = patch(T.post[0], T.cA, M.redCable, M.red, 0, 0, 1);
    out.pL2 = patch(T.cB, T.post[1], M.blueCable, M.blue, 0, 0, 1);
    out.pC1 = patch(T.post[1], T.kA, M.blueCable, M.blue, 1, 0, -1);
    out.pC2 = patch(T.kB, T.post[2], M.blueCable, M.blue, 0, 0, 1);
    out.pR1 = patch(T.post[2], T.rA, M.blueCable, M.blue, 1, 0, -1);
    out.pR2 = patch(T.rB, T.post[3], M.blackCable, M.black, 0, 0, 1);
    out.gen1 = this.cable(T.gP, T.post[0], M.redCable, M.red, { side: -1, stackB: 1 });
    out.gen2 = this.cable(T.post[3], T.gN, M.blackCable, M.black, { side: -1, stackA: 1, lift: 0 });
    const pair = { g: [0, 3], L: [0, 1], C: [1, 2], R: [2, 3] }[dmmAt];
    this.cable(T.vIn, T.post[pair[0]], M.redCable, M.red, { side: -1, stackB: 2 });
    this.cable(T.vCom, T.post[pair[1]], M.blackCable, M.black, { side: 1, stackB: 2 });
    // i cavi coassiali delle sonde, con le spine BNC
    for (const [pr, bn] of [[this.probe1, T.ch1], [this.probe2, T.ch2]]) {
      this.cable(w(pr.tail, pr.g), bn, M.probeCable, M.black, { plugA: false, plugB: false, R: 0.0019, reachA: 0.03, reachB: 0.03, side: 1 });
      const bnc = new THREE.Group(); bnc.position.copy(bn.p); bnc.quaternion.setFromUnitVectors(UP, bn.d); this.cables.add(bnc);
      this._mesh(cyl(0.0062, 0.0062, 0.011, 24).translate(0, 0.0045, 0), M.chrome, bnc);
      this._mesh(cyl(0.0045, 0.0025, 0.022, 20).translate(0, 0.02, 0), std({ color: '#2b2e33', roughness: 0.5 }), bnc);
    }
    // i fili di massa, dalle sonde alle pinzette
    for (const [pr, k] of [[this.probe1, this.gnd1], [this.probe2, this.gnd2]]) {
      const gp = V3(0, 0.03, 0).applyMatrix4(pr.g.matrixWorld), t = w(k.tail, k.g), cp = t.p;
      const mid = gp.clone().lerp(cp, 0.5); mid.y = Math.max(BASE.H + 0.006, Math.min(gp.y, cp.y) - 0.004);
      const c2 = new THREE.CatmullRomCurve3([gp, gp.clone().add(V3(0, -0.012, -0.006)), mid, cp.clone().addScaledVector(t.d, 0.014), cp]);
      this._mesh(new THREE.TubeGeometry(c2, 80, 0.0009, 8, false), M.blackCable, this.cables);
    }
    return out;
  }
  /** I percorsi dentro i pezzi, nel riferimento del mondo. */
  innerPaths() {
    this.board.updateMatrixWorld(true);
    const W = (pts, g) => pts.map((p) => p.clone().applyMatrix4(g.matrixWorld));
    return { L: W(this.coilPath, this.coilG), C: W(this.capPath, this.capG), R: W(this.resPath, this.resG) };
  }
  // ───────────────────────────── la corrente ─────────────────────────────
  _buildDots() {
    const mk = (r, n) => {
      const d = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffc21a', toneMapped: false }), n);
      d.count = 0; d.frustumCulled = false; d.userData.noAO = true; d.userData.noOutline = true; this.group.add(d);
      return d;
    };
    this.dotsBig = mk(0.0015, 600);
    this.dotsSmall = mk(0.0006, 1200);
    this.flows = [];
  }
  setFlows(list) {
    this.flows = list.map((f) => {
      const cum = [0];
      for (let i = 1; i < f.pts.length; i++) cum.push(cum[i - 1] + f.pts[i].distanceTo(f.pts[i - 1]));
      return { ...f, cum, len: cum[cum.length - 1] };
    });
  }
  drawDots(show, phases) {
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    let nb = 0, ns = 0;
    if (show) {
      this.flows.forEach((f, i) => {
        const ph = phases[i];
        if (ph == null || f.len <= 0) return;
        const step = f.big ? 0.016 : 0.0045, cap = f.big ? 600 : 1200;
        const off = ((ph % step) + step) % step;
        let j = 0;
        for (let s = off; s < f.len; s += step) {
          if ((f.big ? nb : ns) >= cap) break;
          while (j < f.cum.length - 2 && f.cum[j + 1] < s) j++;
          const a = f.pts[j], b = f.pts[j + 1], t = Math.min(1, (s - f.cum[j]) / Math.max(1e-9, f.cum[j + 1] - f.cum[j]));
          p.copy(a).lerp(b, t);
          if (f.big) { m.makeTranslation(p.x, p.y + 0.0012, p.z); this.dotsBig.setMatrixAt(nb++, m); } else { m.makeTranslation(p.x, p.y + 0.0004, p.z); this.dotsSmall.setMatrixAt(ns++, m); }
        }
      });
    }
    this.dotsBig.count = nb; this.dotsSmall.count = ns;
    this.dotsBig.instanceMatrix.needsUpdate = true; this.dotsSmall.instanceMatrix.needsUpdate = true;
  }
  boardToWorld(p) { return p.clone().applyMatrix4(this.board.matrixWorld); }
  anchors() {
    const w = (obj, x, y, z) => V3(x, y, z).applyMatrix4(obj.matrixWorld);
    return {
      gen: w(this.gen, 0, 0.13, 0), scope: w(this.scope, 0, 0.22, 0), dmm: w(this.dmm.inner, 0, 0.1, 0),
      board: w(this.board, 0, BASE.H, BASE.D / 2 + 0.004),
      L: this.coilTop.clone().applyMatrix4(this.coilG.matrixWorld), C: this.capTop.clone().applyMatrix4(this.capG.matrixWorld), R: this.resTop.clone().applyMatrix4(this.resG.matrixWorld),
      p1: w(this.probe1.g, 0, 0.1, 0), p2: w(this.probe2.g, 0, 0.1, 0),
    };
  }
}

const NF = (d) => new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
const nf = [NF(0), NF(1), NF(2), NF(3)];
function fmtV(v) { const a = Math.abs(v); return a < 0.9995 && a > 0 ? `${nf[0].format(v * 1000)} mV` : `${nf[a < 9.995 ? 2 : 1].format(v)} V`; }
function fmtT(t) { return t < 1e-3 ? `${nf[0].format(t * 1e6)} µs` : t < 1 ? `${nf[0].format(t * 1000)} ms` : `${nf[0].format(t)} s`; }
function fmtF(f) { return f >= 1000 ? `${nf[2].format(f / 1000)} kHz` : `${nf[f < 10 ? 2 : 1].format(f)} Hz`; }
