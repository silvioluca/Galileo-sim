// rig.js — il banco in 3D: il generatore di funzioni a sinistra, l'oscilloscopio dietro, l'amperometro a zero centrale
// (un galvanometro da scuola con la scala inclinata), il multimetro sul suo cavalletto, davanti la basetta di legno con
// i due morsetti e il carico: la lampadina nel portalampada, i due LED rosso e verde montati uno al contrario
// dell'altro, il resistore a filo. La sonda dell'oscilloscopio aggancia il morsetto rosso, la sua pinzetta di massa il
// nero; i cavi con le spine a banana nei morsetti; i puntini della corrente che va e viene.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { TDIVS, VDIVS } from './circuit.js';

const MONO = '"Geist Mono Variable", Consolas, monospace';
const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 32) => new THREE.CylinderGeometry(r0, r1, h, seg);
const std = (o) => new THREE.MeshStandardMaterial(o);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const BAND = { black: '#1a1a1a', brown: '#6b3a1e', red: '#c4251c', orange: '#e2741d', yellow: '#e8c21c', violet: '#7a3fb5', gold: '#c9a24a' };
// dove sta ogni cosa: [x, z, rotazione attorno alla verticale]
const LAYOUT = { gen: [-0.42, -0.17, 0.42], scope: [0.0, -0.33, 0.0], amm: [-0.21, -0.02, 0.3], dmm: [0.29, -0.06, -0.42], board: [0.03, 0.1, 0] };
export const BASE = { W: 0.22, H: 0.022, D: 0.11 };
const POST = { x: 0.08, z: -0.028 };
const MOD_Z = 0.014;
const METER_TILT = -1.05, METER_Y = 0.068;
// il galvanometro: lo spigolo della scala inclinata, l'angolo dell'ago a fondo scala
const AMM = { W: 0.15, slope: Math.atan2(0.032, 0.094), FS: 0.84 };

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
  if (shape === 'dc') { c.moveTo(x, y + h * 0.3); c.lineTo(x + w, y + h * 0.3); c.moveTo(x, y + h * 0.75); for (let k = 0; k < 4; k++) { c.moveTo(x + (k * w) / 4, y + h * 0.72); c.lineTo(x + ((k + 0.6) * w) / 4, y + h * 0.72); } }
  else if (shape === 'sine') { for (let i = 0; i <= 40; i++) { const u = i / 40; c[i ? 'lineTo' : 'moveTo'](x + u * w, y + h / 2 - Math.sin(u * Math.PI * 2) * h * 0.42); } }
  else if (shape === 'square') { const p = [[0, 0.5], [0, 0.08], [0.5, 0.08], [0.5, 0.92], [1, 0.92], [1, 0.5]]; p.forEach(([u, v], i) => c[i ? 'lineTo' : 'moveTo'](x + u * w, y + v * h)); }
  else { const p = [[0, 0.5], [0.25, 0.08], [0.75, 0.92], [1, 0.5]]; p.forEach(([u, v], i) => c[i ? 'lineTo' : 'moveTo'](x + u * w, y + v * h)); }
  c.stroke();
}

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'corrente alternata';
    this.M = {
      black: std({ color: '#17181b', metalness: 0.2, roughness: 0.5 }),
      panel: std({ color: '#d9dbdf', metalness: 0.15, roughness: 0.5 }),
      dark: std({ color: '#3a3e45', metalness: 0.2, roughness: 0.5 }),
      chrome: std({ color: '#e2e4e7', metalness: 1, roughness: 0.15 }),
      brass: std({ color: '#c9a24f', metalness: 1, roughness: 0.3 }),
      red: std({ color: '#c62a1e', metalness: 0.1, roughness: 0.45 }),
      redCable: std({ color: '#c0281d', metalness: 0, roughness: 0.55 }),
      blackCable: std({ color: '#1b1c1e', metalness: 0, roughness: 0.55 }),
      probeCable: std({ color: '#5d6168', metalness: 0, roughness: 0.5 }),
      wood: std({ color: '#c49565', metalness: 0, roughness: 0.62 }),
      holster: std({ color: '#f0b429', metalness: 0, roughness: 0.7 }),
      meterBody: std({ color: '#2b2e33', metalness: 0.1, roughness: 0.5 }),
      white: std({ color: '#f2f2ef', metalness: 0, roughness: 0.5 }),
      bakelite: std({ color: '#1d1b1a', metalness: 0, roughness: 0.32 }),
      nickel: std({ color: '#cfd2d6', metalness: 1, roughness: 0.26 }),
      lead: std({ color: '#8e9298', metalness: 1, roughness: 0.35 }),
      tin: std({ color: '#c9ccd0', metalness: 1, roughness: 0.3 }),
      yellow: std({ color: '#e7b62a', metalness: 0.1, roughness: 0.45 }),
      cyan: std({ color: '#2aa7c9', metalness: 0.1, roughness: 0.45 }),
      ceramic: new THREE.MeshPhysicalMaterial({ color: '#f1eee6', metalness: 0, roughness: 0.75 }),
    };
    this._buildHalos();
    this._buildGen();
    this._buildScope();
    this._buildAmm();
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
      if (s.shape !== 'dc') { c.textAlign = 'right'; c.fillText(`OFS ${s.off < 0 ? '−' : '+'}${Math.abs(s.off).toFixed(2)} V`, 532, 184); }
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
    c.font = `500 19px ${MONO}`; c.fillStyle = '#5b626c'; c.fillText('0,1 Hz – 1 kHz · 12 Vp · 1,5 Ω', 120, 364);
    f.tex.needsUpdate = true;
    for (const [k, m] of Object.entries(this.genKeys)) m.position.z = s.on && s.shape === k ? -0.0018 : 0;
    // le manopole
    const lf = (Math.log10(Math.max(0.1, s.f)) + 1) / 4;
    this.kFreq.rotation.z = 2.4 - lf * 4.8;
    this.kAmpl.rotation.z = 2.4 - (s.A / 12) * 4.8;
    this.kOff.rotation.z = -(s.shape === 'dc' ? s.Vdc / 12 : s.off / 6) * 2.4;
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
    c.fillText('VOLT/DIV', 712, 66); c.fillText('POSIZIONE', 712, 296); c.fillText('TEMPO/DIV', 872, 66); c.fillText('TRIGGER', 872, 296);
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
   * Lo schermo dell'oscilloscopio. d: { x: [0…1], y: [V], vdiv, tdiv, roll, trig (V), run, meas: {vpp, vrms, vmean, f} }
   * Dieci divisioni in orizzontale, otto in verticale, lo zero al centro.
   */
  drawScope(d) {
    const { cv, tex } = this.screen, c = cv.getContext('2d'), W = cv.width, H = cv.height;
    c.fillStyle = '#04070a'; c.fillRect(0, 0, W, H);
    const x0 = 10, x1 = W - 10, y0 = 52, y1 = H - 52, dx = (x1 - x0) / 10, dy = (y1 - y0) / 8, ym = (y0 + y1) / 2;
    // il reticolo a puntini, con gli assi centrali segnati
    c.fillStyle = 'rgba(150,160,170,0.45)';
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 40; j++) c.fillRect(x0 + i * dx - 1, y0 + (j * (y1 - y0)) / 40 - 1, 2, 2);
    for (let j = 0; j <= 8; j++) for (let i = 0; i <= 50; i++) c.fillRect(x0 + (i * (x1 - x0)) / 50 - 1, y0 + j * dy - 1, 2, 2);
    c.fillStyle = 'rgba(170,180,190,0.6)';
    for (let i = 0; i <= 50; i++) { c.fillRect(x0 + (i * (x1 - x0)) / 50 - 0.75, ym - 5, 1.5, 10); }
    for (let j = 0; j <= 40; j++) { c.fillRect(W / 2 - 5, y0 + (j * (y1 - y0)) / 40 - 0.75, 10, 1.5); }
    c.strokeStyle = 'rgba(150,160,170,0.55)'; c.lineWidth = 1.5; c.strokeRect(x0, y0, x1 - x0, y1 - y0);
    // il marcatore dello zero di CH1 e quello del trigger
    c.fillStyle = '#ffd21a'; c.beginPath(); c.moveTo(0, ym - 9); c.lineTo(10, ym); c.lineTo(0, ym + 9); c.fill();
    if (!d.roll && d.trig != null) { const yt = ym - (d.trig / d.vdiv) * dy; c.fillStyle = '#ff8a1a'; c.beginPath(); c.moveTo(W, yt - 9); c.lineTo(W - 10, yt); c.lineTo(W, yt + 9); c.fill(); c.beginPath(); c.moveTo(x0 + dx - 9, y0); c.lineTo(x0 + dx, y0 + 10); c.lineTo(x0 + dx + 9, y0); c.fill(); }
    // la traccia
    if (d.x.length > 1) {
      c.save(); c.beginPath(); c.rect(x0, y0 - 2, x1 - x0, y1 - y0 + 4); c.clip();
      c.strokeStyle = '#ffd21a'; c.lineWidth = 3.2; c.lineJoin = 'round'; c.shadowColor = '#ffd21a'; c.shadowBlur = 8;
      c.beginPath();
      for (let i = 0; i < d.x.length; i++) {
        const px = x0 + d.x[i] * (x1 - x0), py = Math.max(y0 - 40, Math.min(y1 + 40, ym - (d.y[i] / d.vdiv) * dy));
        if (i) c.lineTo(px, py); else c.moveTo(px, py);
      }
      c.stroke(); c.restore();
    }
    // la barra in alto e quella in basso
    c.font = `600 26px ${MONO}`; c.textBaseline = 'middle';
    c.fillStyle = d.run ? '#3bd16f' : '#ff5a4a'; c.beginPath(); c.roundRect(10, 10, 88, 32, 6); c.fill();
    c.fillStyle = '#04070a'; c.textAlign = 'center'; c.fillText(d.run ? (d.roll ? 'ROLL' : 'RUN') : 'STOP', 54, 27);
    c.textAlign = 'left'; c.fillStyle = '#e6e9ee'; c.fillText(`${fmtT(d.tdiv)}/div`, 116, 27);
    c.textAlign = 'right'; c.fillStyle = '#ff8a1a'; c.fillText(d.roll ? 'trigger —' : `T ↑ ${fmtV(d.trig ?? 0)}`, W - 14, 27);
    c.fillStyle = '#ffd21a'; c.textAlign = 'left'; c.beginPath(); c.roundRect(10, H - 42, 64, 32, 6); c.fill();
    c.fillStyle = '#04070a'; c.textAlign = 'center'; c.fillText('1', 42, H - 25);
    c.fillStyle = '#ffd21a'; c.textAlign = 'left'; c.fillText(`${fmtV(d.vdiv)}/div  DC`, 88, H - 25);
    const m = d.meas;
    if (m) {
      c.textAlign = 'right'; c.fillStyle = '#ffd21a';
      c.fillText(`Vpp ${fmtV(m.vpp)}  Vrms ${fmtV(m.vrms)}  ${m.f ? `f ${fmtF(m.f)}` : `media ${fmtV(m.vmean)}`}`, W - 14, H - 25);
    }
    c.textBaseline = 'alphabetic';
    tex.needsUpdate = true;
    this.kVdiv.rotation.z = 2 - (VDIVS.indexOf(d.vdiv) / (VDIVS.length - 1)) * 4;
    this.kTdiv.rotation.z = 2.4 - (Math.max(0, TDIVS.indexOf(d.tdiv)) / (TDIVS.length - 1)) * 4.8;
  }

  // ───────────────────────────── amperometro a zero centrale ─────────────────────────────
  _buildAmm() {
    const g = this.amm = new THREE.Group(); this.group.add(g);
    const W = AMM.W, sh = new THREE.Shape();
    // il profilo di fianco (z, y): la base, la fascia verticale davanti con le boccole, la scala inclinata, il dorso
    sh.moveTo(-0.055, 0); sh.lineTo(0.06, 0); sh.lineTo(0.06, 0.032); sh.lineTo(0.06 - 0.032, 0.032 + 0.094); sh.lineTo(-0.055, 0.126); sh.lineTo(-0.055, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 3, curveSegments: 4 });
    geo.rotateY(-Math.PI / 2).translate(W / 2, 0, 0);
    this._mesh(geo, this.M.bakelite, g);
    // la scala: sulla faccia inclinata
    const a = AMM.slope, fc = V3(0, (0.032 + 0.126) / 2, (0.06 + 0.028) / 2);
    const face = this.ammFace = this._face(W - 0.02, 0.08, 1024);
    face.m.position.copy(fc).add(V3(0, Math.sin(a), Math.cos(a)).multiplyScalar(0.0034));
    face.m.rotation.x = -a; g.add(face.m);
    // la cornice e il vetro
    const frame = new THREE.Group(); frame.position.copy(face.m.position); frame.rotation.x = -a; g.add(frame);
    for (const [w, h, x, y] of [[W - 0.008, 0.005, 0, 0.0425], [W - 0.008, 0.005, 0, -0.0425], [0.005, 0.09, (W - 0.012) / 2, 0], [0.005, 0.09, -(W - 0.012) / 2, 0]]) this._mesh(new THREE.BoxGeometry(w, h, 0.004).translate(x, y, 0.0016), this.M.black, frame);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.02, 0.08), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.08, roughness: 0.05, metalness: 0, clearcoat: 1, depthWrite: false }));
    glass.position.z = 0.0034; glass.userData.noOutline = true; glass.userData.noAO = true; glass.renderOrder = 3; frame.add(glass);
    // l'ago, sul suo perno in basso al centro della scala
    const piv = new THREE.Group(); piv.position.set(0, -0.0345, 0.0014); frame.add(piv);
    this.needle = new THREE.Group(); piv.add(this.needle);
    this._mesh(new THREE.BoxGeometry(0.0007, 0.064, 0.0004).translate(0, 0.032, 0), this.M.black, this.needle, false);
    this._mesh(new THREE.BoxGeometry(0.0022, 0.012, 0.0005).translate(0, 0.004, 0), this.M.black, this.needle, false);
    this._mesh(cyl(0.0036, 0.0036, 0.002, 24).rotateX(Math.PI / 2), this.M.black, piv, false);
    // la vite dell'azzeramento e le boccole sulla fascia davanti
    this._mesh(cyl(0.004, 0.004, 0.003, 20).rotateX(Math.PI / 2).translate(0, 0.016, 0.0645), this.M.bakelite, g);
    this._mesh(new THREE.BoxGeometry(0.005, 0.0008, 0.001).translate(0, 0.016, 0.0662), this.M.chrome, g, false);
    // tre boccole: le due portate (± 150 mA e ± 15 mA) e il comune
    this.ammJ = { p150: this._socket(g, -0.05, 0.015, 0.0628, this.M.red), p15: this._socket(g, -0.022, 0.015, 0.0628, this.M.red), minus: this._socket(g, 0.05, 0.015, 0.0628, this.M.black) };
    const lab = canvasTexture(1024, 48, (c) => {
      c.fillStyle = '#e8e4da'; c.font = `600 34px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const X = (x) => ((x + 0.075) / 0.15) * 1024;
      c.fillText('150 mA', X(-0.05), 26); c.fillText('15 mA', X(-0.022), 26); c.fillText('COM', X(0.05), 26);
    }, { aniso: 8 });
    const lp = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.007), new THREE.MeshStandardMaterial({ map: lab, transparent: true, depthWrite: false, roughness: 0.4 }));
    lp.position.set(0, 0.0275, 0.0632); lp.userData.noOutline = true; lp.userData.noAO = true; g.add(lp);
    this._drawAmmScale();
  }
  _drawAmmScale() {
    const f = this.ammFace, c = f.cv.getContext('2d'), W = f.cv.width, H = f.cv.height;
    c.fillStyle = '#f4f1e8'; c.fillRect(0, 0, W, H);
    const px = W / 2, py = H * (0.5 + 0.0345 / f.H), R = (0.0585 / f.W) * W, A = AMM.FS;
    c.lineCap = 'round';
    // lo specchio contro l'errore di parallasse
    c.strokeStyle = '#b9c3cc'; c.lineWidth = 12; c.beginPath(); c.arc(px, py, R * 0.8, -Math.PI / 2 - A, -Math.PI / 2 + A); c.stroke();
    c.strokeStyle = '#1b1c1e';
    c.lineWidth = 3; c.beginPath(); c.arc(px, py, R, -Math.PI / 2 - A, -Math.PI / 2 + A); c.stroke();
    for (let k = -30; k <= 30; k++) {
      const v = k * 5, ang = (v / 150) * A, major = k % 10 === 0, mid = k % 2 === 0;
      const r0 = R, r1 = R + (major ? 34 : mid ? 22 : 13);
      c.lineWidth = major ? 4 : 2.2;
      c.strokeStyle = k === 0 ? '#c62a1e' : '#1b1c1e';
      c.beginPath(); c.moveTo(px + Math.sin(ang) * r0, py - Math.cos(ang) * r0); c.lineTo(px + Math.sin(ang) * r1, py - Math.cos(ang) * r1); c.stroke();
      if (major) {
        // due file di numeri: fuori la portata da 150 mA, dentro (in rosso) quella da 15 mA
        c.fillStyle = '#1b1c1e'; c.font = `600 34px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(String(Math.abs(v)), px + Math.sin(ang) * (R + 62), py - Math.cos(ang) * (R + 62));
        c.fillStyle = '#b3261c'; c.font = `600 27px ${MONO}`;
        c.fillText(String(Math.abs(v) / 10), px + Math.sin(ang) * (R - 34), py - Math.cos(ang) * (R - 34));
      }
    }
    c.textBaseline = 'alphabetic';
    c.fillStyle = '#1b1c1e'; c.font = `700 44px ${FONT}`; c.textAlign = 'center'; c.fillText('mA', px, py - R * 0.5);
    c.font = `600 30px ${MONO}`; c.fillStyle = '#c62a1e'; c.fillText('−', px - R * 0.78, py - R * 0.2); c.fillText('+', px + R * 0.78, py - R * 0.2);
    c.font = `500 22px ${MONO}`; c.fillStyle = '#5b626c'; c.fillText('ZERO CENTRALE · BOBINA MOBILE · 1 Ω', px, py - R * 0.2);
    f.tex.needsUpdate = true;
  }
  /** L'ago: la corrente in ampere che segnerebbe, con il fondo scala fs della portata in uso. */
  setNeedle(I, fs) { this.needle.rotation.z = -(Math.max(-1.12, Math.min(1.12, I / fs))) * AMM.FS; }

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

  // ───────────────────────────── la basetta e i carichi ─────────────────────────────
  _buildBoard() {
    const g = this.board = new THREE.Group(); this.group.add(g);
    const { W, H, D } = BASE;
    this._mesh(new RoundedBoxGeometry(W, H, D, 2, 0.004).translate(0, H / 2, 0), this.M.wood, g);
    this.posts = {};
    for (const [id, sx, mat] of [['A', -1, this.M.red], ['B', 1, this.M.black]]) {
      const x = sx * POST.x, z = POST.z;
      this._mesh(cyl(0.0085, 0.0095, 0.004, 6).translate(x, H + 0.002, z), this.M.brass, g);
      this._mesh(cyl(0.0042, 0.0042, 0.044, 20).translate(x, H + 0.022, z), this.M.brass, g);
      for (let i = 0; i < 14; i++) this._mesh(new THREE.TorusGeometry(0.0042, 0.00035, 6, 24).rotateX(Math.PI / 2).translate(x, H + 0.012 + i * 0.0016, z), this.M.brass, g, false);
      this._mesh(cyl(0.0085, 0.0085, 0.012, 24).translate(x, H + 0.05, z), mat, g);
      this._mesh(new THREE.TorusGeometry(0.0085, 0.0012, 8, 24).rotateX(Math.PI / 2).translate(x, H + 0.056, z), mat, g, false);
      this.posts[id] = { x, z, top: V3(x, H + 0.056, z), base: V3(x, H + 0.001, z) };
    }
    // la targhetta stampata sul legno
    const lab = canvasTexture(1024, 96, (c) => {
      c.fillStyle = 'rgba(40,26,14,0.78)'; c.font = `700 60px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const X = (x) => ((x + (W - 0.01) / 2) / (W - 0.01)) * 1024;
      c.fillText('A', X(-0.0975), 50); c.fillText('B', X(0.0975), 50);
    }, { aniso: 8 });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.01, 0.0094).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: lab, transparent: true, depthWrite: false, roughness: 0.6 }));
    pl.position.set(0, H + 0.0002, POST.z); pl.userData.noOutline = true; pl.userData.noAO = true; g.add(pl);
    this.modG = new THREE.Group(); g.add(this.modG);
    // la sonda dell'oscilloscopio, con la sua pinzetta di massa
    this._buildProbe();
    this.light = new THREE.PointLight('#ffd7a0', 0, 0.9, 2); g.add(this.light);
    g.add(this.haloLamp, this.haloR, this.haloG);
  }
  /** Una lamina d'ottone sottile, piatta sul legno, lungo una spezzata nel piano. */
  _strip(pts, y, parent, w = 0.005) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      const m = this._mesh(new THREE.BoxGeometry(L + w, 0.0008, w), this.M.brass, parent, false);
      m.position.set((a[0] + b[0]) / 2, y + 0.0004, (a[1] + b[1]) / 2); m.rotation.y = -Math.atan2(dz, dx);
    }
  }
  /** Il resistore assiale, coricato lungo x, con le fasce del codice dei colori. */
  _axialRes(g, cx, y, z, cols, half = 0.0032, r0 = 0.00105) {
    const N = 72, pts = [];
    for (let i = 0; i <= N; i++) {
      const x = -half + (2 * half * i) / N, u = Math.abs(x) / half;
      const r = (r0 + r0 * 0.24 * Math.exp(-(((u - 0.74) / 0.13) ** 2))) * (u > 0.86 ? Math.sqrt(Math.max(0, 1 - ((u - 0.86) / 0.14) ** 2)) : 1);
      pts.push(new THREE.Vector2(Math.max(0.0003, r), x));
    }
    const tex = canvasTexture(8, 256, (c) => {
      c.fillStyle = '#d9c39a'; c.fillRect(0, 0, 8, 256);
      cols.forEach((col, i) => { const t = 0.5 + [-0.663, -0.402, -0.141, 0.663][i] / 2, w = 0.06 * 256; c.fillStyle = BAND[col]; c.fillRect(0, (1 - t) * 256 - w / 2, 8, w); });
    }, { aniso: 4 });
    this._mesh(new THREE.LatheGeometry(pts, 28).rotateZ(-Math.PI / 2).translate(cx, y, z), new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.35 }), g);
  }
  /** Un LED da 5 mm diritto, con la sua cupola colorata e diffusa; restituisce il materiale per farlo accendere. */
  _led(g, x, y, z, color) {
    const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, transparent: true, opacity: 0.9, emissive: color, emissiveIntensity: 0, clearcoat: 1 });
    const prof = [[0, 0], [0.0029, 0], [0.0029, 0.001], [0.0025, 0.0011], [0.0025, 0.0062], ...Array.from({ length: 10 }, (_, i) => { const t = ((i + 1) / 10) * (Math.PI / 2); return [0.0025 * Math.cos(t), 0.0062 + 0.0025 * Math.sin(t)]; })].map(([r, yy]) => new THREE.Vector2(r, yy));
    const m = this._mesh(new THREE.LatheGeometry(prof, 32).translate(x, y + 0.0035, z), mat, g, false); m.renderOrder = 4;
    // le due gambe e il portaLED nero
    this._mesh(cyl(0.0034, 0.0036, 0.0035, 24).translate(x, y + 0.00175, z), this.M.bakelite, g);
    for (const s of [-1, 1]) this._bar(V3(x + s * 0.00127, y + 0.0036, z), V3(x + s * 0.00127, y + 0.0046, z), 0.00025, this.M.nickel, g, false);
    return { mat, top: V3(x, y + 0.0105, z), pos: V3(x, y + 0.0075, z) };
  }
  /** Mette sulla basetta il carico k; restituisce i percorsi della corrente nella basetta (locali). */
  setLoad(k) {
    const g = this.modG; for (const c of [...g.children]) { g.remove(c); c.traverse((o) => { o.geometry?.dispose(); }); }
    this.filMat = null; this.lampGlass = null; this.leds = null; this.resBody = null;
    const B = BASE.H, xA = -POST.x, xB = POST.x, pz = POST.z, mz = MOD_Z, y = B + 0.0012;
    const flows = [];
    // i tratti fissi: dal cappello del morsetto giù per il gambo
    const down = (x) => [V3(x, B + 0.05, pz), V3(x, B + 0.002, pz)];
    if (k === 'lamp') {
      // il portalampada E10 di bachelite; le due lamine d'ottone dai morsetti al contatto centrale e alla ghiera
      this._strip([[xA, pz], [xA, mz], [-0.0165, mz]], B, g); this._strip([[xB, pz], [xB, mz], [0.0165, mz]], B, g);
      const L2 = (pts) => pts.map(([r, yy]) => new THREE.Vector2(r, yy));
      const H0 = B + 0.0008;
      this._mesh(new THREE.LatheGeometry(L2([[0, 0], [0.0125, 0], [0.0125, 0.0035], [0.0098, 0.0045], [0.0098, 0.0185], [0.009, 0.0205], [0.0064, 0.0205], [0.006, 0.012], [0, 0.012]]), 48).translate(0, H0, mz), this.M.bakelite, g);
      for (const s of [-1, 1]) this._mesh(cyl(0.0022, 0.0022, 0.0016, 16).translate(s * 0.0165, H0 + 0.0008, mz), this.M.brass, g, false);
      const yb = H0 + 0.012, y0 = yb + 0.011, yf = y0 + 0.0135;
      const thr = [[0.0042, 0]]; for (let i = 0; i <= 60; i++) { const yy = (0.0105 * i) / 60; thr.push([0.005 + 0.00035 * Math.sin((2 * Math.PI * yy) / 0.0018), yy]); }
      thr.push([0.0046, 0.0112]);
      this._mesh(new THREE.LatheGeometry(L2(thr), 40).translate(0, yb, mz), this.M.nickel, g);
      this.lampGlass = new THREE.MeshPhysicalMaterial({ color: '#f8faf9', metalness: 0, roughness: 0.04, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1, envMapIntensity: 2, emissive: '#ffb060', emissiveIntensity: 0 });
      const bulb = this._mesh(new THREE.LatheGeometry(L2([[0.0046, 0], [0.0049, 0.0025], [0.0062, 0.0055], [0.0078, 0.0095], [0.0084, 0.0135], [0.0081, 0.018], [0.0068, 0.0222], [0.0045, 0.0249], [0.0018, 0.0262], [0, 0.0265]]), 48).translate(0, y0, mz), this.lampGlass, g, false);
      bulb.renderOrder = 5; bulb.userData.noOutline = true;
      const stem = new THREE.MeshStandardMaterial({ color: '#eef3f2', roughness: 0.15, transparent: true, opacity: 0.55, depthWrite: false });
      this._mesh(cyl(0.0014, 0.0026, 0.0055, 16).translate(0, y0 + 0.0022, mz), stem, g, false).renderOrder = 4;
      for (const s of [-1, 1]) {
        this._bar(V3(s * 0.0007, y0, mz), V3(s * 0.0007, y0 + 0.0062, mz), 0.0002, this.M.lead, g, false);
        this._bar(V3(s * 0.0007, y0 + 0.0062, mz), V3(s * 0.0027, yf, mz), 0.0002, this.M.lead, g, false);
      }
      this.filMat = std({ color: '#3a3a3a', emissive: '#000000', roughness: 0.4, metalness: 0.6 });
      const pts = []; for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * Math.PI * 2 * 12; pts.push(V3(-0.0027 + 0.0054 * t, yf + 0.00034 * Math.sin(a), mz + 0.00034 * Math.cos(a))); }
      this._mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.0001, 5, false), this.filMat, g, false);
      flows.push({ key: 'in', sel: 'all', pts: [...down(xA), V3(xA, y, pz), V3(xA, y, mz), V3(-0.0165, y, mz), V3(-0.004, H0 + 0.006, mz), V3(-0.0027, yf, mz), V3(0.0027, yf, mz), V3(0.004, H0 + 0.006, mz), V3(0.0165, y, mz), V3(xB, y, mz), V3(xB, y, pz), ...down(xB).reverse()] });
      this.hotSpot = V3(0, yf, mz);
      this.top = V3(0, y0 + 0.03, mz);
    } else if (k === 'led') {
      // un modulo nero con il circuito stampato sopra: il resistore da 470 Ω, poi i due LED su due rami, uno al contrario dell'altro
      const MW = 0.1, MD = 0.05, MT = 0.004, yp = B + MT;
      this._strip([[xA, pz], [xA, mz], [-MW / 2 + 0.004, mz]], B, g); this._strip([[xB, pz], [xB, mz], [MW / 2 - 0.004, mz]], B, g);
      const tex = canvasTexture(1024, 512, (c) => {
        c.fillStyle = '#23262b'; c.fillRect(0, 0, 1024, 512);
        const X = (x) => ((x + MW / 2) / MW) * 1024, Z = (z) => ((z - mz + MD / 2) / MD) * 512;
        c.strokeStyle = '#d8a54a'; c.lineWidth = 16; c.lineCap = 'round'; c.lineJoin = 'round';
        const tr = (pts) => { c.beginPath(); pts.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); c.stroke(); };
        tr([[-0.046, mz], [-0.034, mz]]); tr([[-0.008, mz], [-0.004, mz]]);
        tr([[-0.004, mz - 0.012], [-0.004, mz + 0.012]]); tr([[0.028, mz - 0.012], [0.028, mz + 0.012]]);
        tr([[-0.004, mz - 0.012], [0.006, mz - 0.012]]); tr([[0.018, mz - 0.012], [0.028, mz - 0.012]]);
        tr([[-0.004, mz + 0.012], [0.006, mz + 0.012]]); tr([[0.018, mz + 0.012], [0.028, mz + 0.012]]);
        tr([[0.028, mz], [0.046, mz]]);
        // i simboli stampati dei due diodi: rosso verso destra (dietro), verde verso sinistra (davanti)
        const diode = (xc, zc, dir, col) => {
          const s = 46, x = X(xc), z = Z(zc);
          c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 6;
          c.beginPath(); c.moveTo(x - dir * s * 0.5, z - s * 0.5); c.lineTo(x - dir * s * 0.5, z + s * 0.5); c.lineTo(x + dir * s * 0.5, z); c.closePath(); c.fill();
          c.beginPath(); c.moveTo(x + dir * s * 0.5, z - s * 0.5); c.lineTo(x + dir * s * 0.5, z + s * 0.5); c.stroke();
        };
        diode(0.03, mz - 0.019, 1, '#ff6a5a'); diode(0.03, mz + 0.019, -1, '#5fd17a');
        c.fillStyle = '#e8e9ea'; c.font = `600 34px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('470 Ω', X(-0.021), Z(mz - 0.013));
        c.fillText('LED BICOLORE', X(-0.021), Z(mz + 0.019));
      }, { aniso: 8 });
      this._mesh(new RoundedBoxGeometry(MW, MT, MD, 2, 0.0012).translate(0, B + MT / 2, mz), std({ color: '#23262b', roughness: 0.6 }), g);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(MW - 0.002, MD - 0.002).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }));
      top.position.set(0, yp + 0.00003, mz); top.receiveShadow = true; top.userData.noOutline = true; g.add(top);
      for (const s of [-1, 1]) { this._mesh(cyl(0.0032, 0.0032, 0.0014, 6).translate(s * (MW / 2 - 0.004), yp + 0.0007, mz), this.M.chrome, g, false); }
      this._axialRes(g, -0.021, yp + 0.0016, mz, ['yellow', 'violet', 'brown', 'gold']);
      for (const x of [-0.034, -0.008]) this._bar(V3(x, yp, mz), V3(x, yp + 0.0016, mz), 0.0003, this.M.tin, g, false);
      this._bar(V3(-0.034, yp + 0.0016, mz), V3(-0.008, yp + 0.0016, mz), 0.0003, this.M.tin, g, false);
      this.leds = { red: this._led(g, 0.012, yp, mz - 0.012, '#e0301e'), green: this._led(g, 0.012, yp, mz + 0.012, '#2fbf4a') };
      const yt = yp + 0.0002;
      flows.push({ key: 'in', sel: 'all', pts: [...down(xA), V3(xA, y, pz), V3(xA, y, mz), V3(-0.046, yt, mz), V3(-0.034, yt, mz), V3(-0.034, yp + 0.0019, mz), V3(-0.008, yp + 0.0019, mz), V3(-0.008, yt, mz), V3(-0.004, yt, mz)] });
      flows.push({ key: 'red', sel: 'pos', pts: [V3(-0.004, yt, mz), V3(-0.004, yt, mz - 0.012), V3(0.009, yt, mz - 0.012), V3(0.012, yp + 0.006, mz - 0.012), V3(0.015, yt, mz - 0.012), V3(0.028, yt, mz - 0.012), V3(0.028, yt, mz)] });
      flows.push({ key: 'green', sel: 'neg', pts: [V3(-0.004, yt, mz), V3(-0.004, yt, mz + 0.012), V3(0.009, yt, mz + 0.012), V3(0.012, yp + 0.006, mz + 0.012), V3(0.015, yt, mz + 0.012), V3(0.028, yt, mz + 0.012), V3(0.028, yt, mz)] });
      flows.push({ key: 'out', sel: 'all', pts: [V3(0.028, yt, mz), V3(0.046, yt, mz), V3(xB, y, mz), V3(xB, y, pz), ...down(xB).reverse()] });
      this.hotSpot = V3(0.012, yp + 0.008, mz);
      this.top = V3(0.012, yp + 0.016, mz);
    } else {
      // il resistore a filo, nel suo blocchetto di ceramica bianca, sollevato sulle sue gambe piegate
      const L = 0.048, S = 0.0095, yr = B + 0.0105;
      this._strip([[xA, pz], [xA, mz], [-0.032, mz]], B, g); this._strip([[xB, pz], [xB, mz], [0.032, mz]], B, g);
      for (const s of [-1, 1]) this._mesh(cyl(0.0028, 0.0028, 0.002, 6).translate(s * 0.032, B + 0.001, mz), this.M.brass, g, false);
      this.resBody = new THREE.MeshPhysicalMaterial({ color: '#f1eee6', roughness: 0.78 });
      this._mesh(new RoundedBoxGeometry(L, S, S, 2, 0.0008).translate(0, yr, mz), this.resBody, g);
      const tex = canvasTexture(1024, 200, (c) => {
        c.fillStyle = '#f1eee6'; c.fillRect(0, 0, 1024, 200);
        c.fillStyle = '#2a2f36'; c.font = `700 92px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('5W 100ΩJ', 512, 104);
      }, { aniso: 8 });
      const lbl = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.006, S - 0.002), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78 }));
      lbl.position.set(0, yr, mz + S / 2 + 0.00005); lbl.userData.noOutline = true; lbl.userData.noAO = true; g.add(lbl);
      for (const s of [-1, 1]) this._mesh(polyTube([V3(s * (L / 2 - 0.001), yr, mz), V3(s * (L / 2 + 0.004), yr, mz), V3(s * 0.032, yr - 0.004, mz), V3(s * 0.032, B + 0.0015, mz)], 0.00042, 8), this.M.tin, g, false);
      flows.push({ key: 'in', sel: 'all', pts: [...down(xA), V3(xA, y, pz), V3(xA, y, mz), V3(-0.032, y, mz), V3(-0.032, yr - 0.004, mz), V3(-L / 2 - 0.004, yr, mz), V3(L / 2 + 0.004, yr, mz), V3(0.032, yr - 0.004, mz), V3(0.032, y, mz), V3(xB, y, mz), V3(xB, y, pz), ...down(xB).reverse()] });
      this.hotSpot = V3(0, yr, mz);
      this.top = V3(0, yr + 0.012, mz);
    }
    this.light.position.copy(this.hotSpot); this.haloLamp.position.copy(this.hotSpot);
    if (this.leds) { this.haloR.position.copy(this.leds.red.pos); this.haloG.position.copy(this.leds.green.pos); }
    this.light.intensity = 0; this.haloLamp.visible = false; this.haloR.visible = false; this.haloG.visible = false;
    this.loadKind = k;
    return flows;
  }
  /** Come appare il carico: T (K) e luce (0…1) della lampadina, luce dei due LED, temperatura del resistore. */
  showLoad({ T = 293, glow = 0, red = 0, green = 0, heat = 0 }) {
    if (this.filMat) {
      const bb = blackbody(Math.max(1000, T)), b = glow;
      this.filMat.emissive.setRGB(bb[0], bb[1], bb[2]); this.filMat.emissiveIntensity = b * 30;
      this.light.color.setRGB(bb[0], bb[1], bb[2]); this.light.intensity = b * 0.006;
      const h = this.haloLamp.material;
      this.haloLamp.visible = b > 0.003; h.color.setRGB(bb[0], bb[1], bb[2]); h.opacity = Math.min(1, b * 1.3); this.haloLamp.scale.setScalar(0.018 + 0.045 * Math.sqrt(b));
      this.lampGlass.emissive.setRGB(bb[0], bb[1], bb[2]); this.lampGlass.emissiveIntensity = b * 0.35;
    } else if (this.leds) {
      const set = (L, halo, b, col) => {
        L.mat.emissiveIntensity = Math.min(1, b) ** 0.6 * 4.5;
        halo.visible = b > 0.01; halo.material.opacity = Math.min(0.85, b * 0.8); halo.scale.setScalar(0.012 + 0.026 * Math.sqrt(Math.min(1.4, b)));
        halo.material.color.set(col);
      };
      set(this.leds.red, this.haloR, red, '#ff3a22'); set(this.leds.green, this.haloG, green, '#3dff6a');
      const tot = red + green;
      this.light.position.lerpVectors(this.leds.red.pos, this.leds.green.pos, tot > 1e-4 ? green / tot : 0.5);
      this.light.color.setRGB(red / Math.max(1e-4, tot), green / Math.max(1e-4, tot) * 0.9, 0.08);
      this.light.intensity = Math.min(1.4, tot) * 0.0008;
    } else if (this.resBody) {
      const k = Math.max(0, Math.min(1, heat));
      this.resBody.color.set('#f1eee6').lerp(new THREE.Color('#d9cfb8'), k);
      this.light.intensity = 0;
    }
  }
  _buildHalos() {
    const tex = canvasTexture(128, 128, (c) => { const r = c.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,0.55)'); r.addColorStop(0.5, 'rgba(255,255,255,0.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 128, 128); }, { srgb: false });
    const mk = (blend) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: blend, toneMapped: false })); s.visible = false; s.renderOrder = 8; s.userData.noAO = true; s.userData.noOutline = true; return s; };
    this.haloLamp = mk(THREE.AdditiveBlending); this.haloR = mk(THREE.NormalBlending); this.haloG = mk(THREE.NormalBlending);
  }

  // ───────────────────────────── la sonda ─────────────────────────────
  /** Una pinza a coccodrillo piccola: le ganasce mordono nell'origine lungo x locale, il corpo va lungo −y. */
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
  _buildProbe() {
    // la punta a uncino attorno al gambo del morsetto A; il corpo della sonda sale all'indietro, verso l'oscilloscopio
    const P = this.posts.A, B = BASE.H, hy = B + 0.03;
    const g = this.probe = new THREE.Group(); g.position.set(P.x, hy, P.z); this.board.add(g);
    const dir = V3(0.1, 0.42, -0.9).normalize();
    g.quaternion.setFromUnitVectors(UP, dir);
    // l'uncino: un filo d'acciaio piegato attorno al gambo (nel riferimento del mondo: un anello orizzontale)
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.0049, 0.00045, 8, 28, Math.PI * 1.7).rotateX(Math.PI / 2).rotateY(Math.PI * 0.65), this.M.chrome);
    hook.position.copy(V3(P.x, hy, P.z)); hook.castShadow = true; this.board.add(hook);
    const L2 = (pts) => pts.map(([r, yy]) => new THREE.Vector2(r, yy));
    this._mesh(cyl(0.0005, 0.0005, 0.012, 8).translate(0, 0.006, 0), this.M.chrome, g, false);
    this._mesh(new THREE.LatheGeometry(L2([[0, 0.009], [0.0018, 0.01], [0.0024, 0.024], [0.0042, 0.026], [0.0042, 0.029], [0.003, 0.03], [0.0036, 0.034], [0.0046, 0.06], [0.0046, 0.1], [0.0036, 0.104], [0.0022, 0.112], [0.0018, 0.13], [0, 0.13]]), 32), std({ color: '#2b2e33', roughness: 0.45 }), g);
    this._mesh(new THREE.TorusGeometry(0.0047, 0.0011, 10, 28).rotateX(Math.PI / 2).translate(0, 0.07, 0), this.M.yellow, g, false);
    this.probeTail = { p: V3(0, 0.13, 0), d: V3(0, 1, 0) };
    // la pinzetta di massa sul gambo del morsetto B, con il suo filo nero
    // morde il bordo della lamina d'ottone che va dal morsetto B al carico
    const k = this.gndClip = this._makeClip(this.board, 'black', 0.5);
    const u = V3(0.55, 0.62, -0.55).normalize(), axis = V3(0, 0, 1), yv = u.clone().negate(), xv = axis.clone().addScaledVector(yv, -axis.dot(yv)).normalize(), zv = xv.clone().cross(yv);
    k.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xv, yv, zv));
    k.g.position.set(POST.x + 0.0026, B + 0.0005, (POST.z + MOD_Z) / 2);
  }

  // ───────────────────────────── i cavi ─────────────────────────────
  layout() {
    const put = (obj, [x, z, r]) => { obj.position.set(x, 0, z); obj.rotation.y = r; };
    put(this.gen, LAYOUT.gen); put(this.scope, LAYOUT.scope); put(this.amm, LAYOUT.amm); put(this.dmm.g, LAYOUT.dmm); put(this.board, LAYOUT.board);
    this.group.updateMatrixWorld(true);
    const w = (t, obj) => ({ p: t.p.clone().applyMatrix4(obj.matrixWorld), d: t.d.clone().transformDirection(obj.matrixWorld) });
    this.T = {
      gP: w(this.genOut.plus, this.gen), gN: w(this.genOut.minus, this.gen),
      a150: w(this.ammJ.p150, this.amm), a15: w(this.ammJ.p15, this.amm), aN: w(this.ammJ.minus, this.amm),
      vIn: w(this.dmm.jacks.in, this.dmm.inner), vCom: w(this.dmm.jacks.com, this.dmm.inner),
      postA: w({ p: this.posts.A.top, d: V3(0, 1, 0) }, this.board), postB: w({ p: this.posts.B.top, d: V3(0, 1, 0) }, this.board),
      ch1: w(this.bnc.ch1, this.scope),
      probe: w(this.probeTail, this.probe), clip: w(this.gndClip.tail, this.gndClip.g),
    };
    const [bx, bz] = LAYOUT.board;
    this.feet = [{ x0: bx - BASE.W / 2, x1: bx + BASE.W / 2, z0: bz - BASE.D / 2, z1: bz + BASE.D / 2, y: BASE.H }];
  }
  _floorAt(x, z) {
    let y = 0;
    for (const f of this.feet || []) if (x > f.x0 - 0.004 && x < f.x1 + 0.004 && z > f.z0 - 0.004 && z < f.z1 + 0.004) y = Math.max(y, f.y);
    return y;
  }
  /** Un cavo fra i morsetti a e b ({p, d}), appoggiato per terra; spine a banana alle due estremità (o solo in a). */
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
  /** Tutti i cavi; il rosso dal generatore entra nella boccola della portata giusta (fs: 0,15 o 0,015 A). */
  wireUp(fs = 0.15) {
    for (const m of [...this.cables.children]) { this.cables.remove(m); m.traverse((o) => o.geometry?.dispose()); }
    const T = this.T, M = this.M, out = {};
    out.genToAmm = this.cable(T.gP, fs < 0.1 ? T.a15 : T.a150, M.redCable, M.red, { side: -1 });
    out.ammToA = this.cable(T.aN, T.postA, M.redCable, M.red, { side: 1 });
    out.bToGen = this.cable(T.postB, T.gN, M.blackCable, M.black, { side: 1 });
    this.cable(T.vIn, T.postA, M.redCable, M.red, { side: -1, stackB: 1 });
    this.cable(T.vCom, T.postB, M.blackCable, M.black, { side: 1, stackB: 1 });
    // il cavo coassiale della sonda fino al BNC di CH1, con la sua spina
    this.cable(T.probe, T.ch1, M.probeCable, M.black, { plugA: false, plugB: false, R: 0.0019, reachA: 0.03, reachB: 0.03, side: 1 });
    const bnc = new THREE.Group(); bnc.position.copy(T.ch1.p); bnc.quaternion.setFromUnitVectors(UP, T.ch1.d); this.cables.add(bnc);
    this._mesh(cyl(0.0062, 0.0062, 0.011, 24).translate(0, 0.0045, 0), M.chrome, bnc);
    this._mesh(cyl(0.0045, 0.0025, 0.022, 20).translate(0, 0.02, 0), std({ color: '#2b2e33', roughness: 0.5 }), bnc);
    // il filo di massa: dalla sonda alla pinzetta
    const gp = V3(0, 0.03, 0).applyMatrix4(this.probe.matrixWorld), cp = T.clip.p;
    const mid = gp.clone().lerp(cp, 0.5); mid.y = Math.max(gp.y, cp.y) - 0.01;
    const c2 = new THREE.CatmullRomCurve3([gp, gp.clone().add(V3(0, -0.012, -0.012)), mid, cp.clone().addScaledVector(T.clip.d, 0.02), cp]);
    this._mesh(new THREE.TubeGeometry(c2, 80, 0.0009, 8, false), M.blackCable, this.cables);
    return out;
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
      gen: w(this.gen, 0, 0.13, 0), scope: w(this.scope, 0, 0.22, 0), amm: w(this.amm, 0, 0.15, 0), dmm: w(this.dmm.inner, 0, 0.1, 0),
      board: w(this.board, 0, BASE.H, BASE.D / 2 + 0.004), probe: w(this.probe, 0, 0.1, 0),
    };
  }
}

const NF = (d) => new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
const nf = [NF(0), NF(1), NF(2), NF(3)];
function fmtV(v) { const a = Math.abs(v); return a < 0.9995 && a > 0 ? `${nf[0].format(v * 1000)} mV` : `${nf[a < 9.995 ? 2 : 1].format(v)} V`; }
function fmtT(t) { return t < 1e-3 ? `${nf[0].format(t * 1e6)} µs` : t < 1 ? `${nf[0].format(t * 1000)} ms` : `${nf[0].format(t)} s`; }
function fmtF(f) { return f >= 1000 ? `${nf[2].format(f / 1000)} kHz` : `${nf[f < 10 ? 2 : 1].format(f)} Hz`; }
