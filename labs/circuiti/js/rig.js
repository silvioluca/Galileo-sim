// rig.js — il banco in 3D: l'alimentatore da laboratorio, l'amperometro e il voltmetro sul loro cavalletto, davanti
// la basetta (breadboard) fissata su una piastra d'alluminio con due morsetti; i resistori a fasce colorate e i
// ponticelli infilati nei fori, i fili dai morsetti alle linee di alimentazione, i cavi con le spine a banana nei
// morsetti fissi e le pinze a coccodrillo del voltmetro sui reofori, i puntini della corrente, il fumo dei resistori
// troppo caldi, i segni del foro sotto il puntatore.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { PITCH, NCOL, ROWS, ROWZ, RAILS, BOARD_L, BOARD_D, GROOVE, colX, railHas, hole, bands, T0 } from './network.js';

const MONO = '"Geist Mono Variable", Consolas, monospace';
const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 32) => new THREE.CylinderGeometry(r0, r1, h, seg);
const std = (o) => new THREE.MeshStandardMaterial(o);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const BAND = { black: '#1a1a1a', brown: '#6b3a1e', red: '#c4251c', orange: '#e2741d', yellow: '#e8c21c', green: '#2f8a3a', blue: '#2756b8', violet: '#7a3fb5', grey: '#8a8a8a', white: '#f2f2f2', gold: '#c9a24a' };
// la piastra con la basetta, davanti agli strumenti
export const KIT = { x: 0.0, z: 0.075 };
const PLATE = { x0: -0.1, x1: 0.1, z0: -0.058, z1: 0.034, y0: 0.004, y1: 0.007 };
export const BB_H = 0.0085;
export const BB_Y = PLATE.y1 + BB_H;                 // il piano della basetta (dal pavimento)
/** I due morsetti della piastra e il foro della linea dove va il loro filo. */
export const POSTS = { plus: { x: -0.075, z: -0.043, hole: 'T+3', color: 'red' }, minus: { x: -0.056, z: -0.043, hole: 'T-7', color: 'black' } };
const LAYOUT = { supply: [-0.34, -0.09, 0.3], amm: [-0.07, -0.12, 0.1], volt: [0.18, -0.12, -0.1] };
const METER_TILT = -1.05, METER_Y = 0.068;
// il resistore da 1/4 W: mezza lunghezza del corpo, altezza dell'asse sopra la basetta, raggio dei reofori
const RH = 0.00315, RY = 0.0024, LEAD = 0.0003;
// i ponticelli: colore secondo la lunghezza, come nelle scatole di ponticelli già piegati
const JCOL = ['#c8332b', '#e07a1f', '#e8c21c', '#2f9a46', '#2f6fd0', '#7a3fb5', '#8a8d92', '#f2f2ee', '#7a4a25'];
const NAMED = { red: '#c8332b', black: '#26272a', yellow: '#e8c21c', blue: '#2f6fd0', green: '#2f9a46', white: '#f2f2ee', orange: '#e07a1f' };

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

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'circuiti';
    this.M = {
      black: std({ color: '#17181b', metalness: 0.2, roughness: 0.5 }),
      panel: std({ color: '#d9dbdf', metalness: 0.15, roughness: 0.5 }),
      chrome: std({ color: '#e2e4e7', metalness: 1, roughness: 0.15 }),
      brass: std({ color: '#c9a24f', metalness: 1, roughness: 0.3 }),
      red: std({ color: '#c62a1e', metalness: 0.1, roughness: 0.45 }),
      redCable: std({ color: '#c0281d', metalness: 0, roughness: 0.55 }),
      blackCable: std({ color: '#1b1c1e', metalness: 0, roughness: 0.55 }),
      holster: std({ color: '#f0b429', metalness: 0, roughness: 0.7 }),
      meterBody: std({ color: '#2b2e33', metalness: 0.1, roughness: 0.5 }),
      white: std({ color: '#f2f2ef', metalness: 0, roughness: 0.5 }),
      tin: std({ color: '#c9ccd0', metalness: 1, roughness: 0.3 }),
      alu: std({ color: '#c3c7cc', metalness: 0.85, roughness: 0.36 }),
      rubber: std({ color: '#222326', metalness: 0, roughness: 0.85 }),
      abs: std({ color: '#f1efe8', metalness: 0, roughness: 0.55 }),
    };
    this._bandTex = new Map(); this._jMat = new Map();
    this._buildSupply();
    this.amm = this._buildMeter('A');
    this.volt = this._buildMeter('V');
    this._buildKit();
    this.cables = new THREE.Group(); this.group.add(this.cables);
    this._buildMarks();
    this._buildDots();
    this._buildSmoke();
    this.layout();
  }
  _mesh(geo, mat, parent, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast && !mat.transparent; m.receiveShadow = true;
    (parent || this.group).add(m); return m;
  }
  _bar(a, b, r, mat, parent) {
    const d = b.clone().sub(a), m = this._mesh(cyl(r, r, d.length(), 10), mat, parent);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, d.normalize());
    return m;
  }

  // ───────────────────────────── alimentatore ─────────────────────────────
  _buildSupply() {
    const g = this.supply = new THREE.Group(); this.group.add(g);
    const W = 0.24, H = 0.11, D = 0.2;
    this._mesh(new RoundedBoxGeometry(W, H, D, 3, 0.008).translate(0, H / 2 + 0.008, 0), this.M.panel, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this._mesh(cyl(0.008, 0.009, 0.008, 16).translate(sx * (W / 2 - 0.02), 0.004, sz * (D / 2 - 0.02)), this.M.black, g);
    const vent = std({ color: '#9ca1a8', metalness: 0.1, roughness: 0.6 });
    for (let i = 0; i < 6; i++) this._mesh(new THREE.BoxGeometry(0.1, 0.0008, 0.0035).translate(-0.04, H + 0.0082, -0.05 + i * 0.012), vent, g, false);
    this.supCanvas = document.createElement('canvas'); this.supCanvas.width = 1024; this.supCanvas.height = 470;
    this.supTex = new THREE.CanvasTexture(this.supCanvas); this.supTex.colorSpace = THREE.SRGBColorSpace; this.supTex.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.008, H - 0.004), new THREE.MeshStandardMaterial({ map: this.supTex, emissive: '#ffffff', emissiveMap: this.supTex, emissiveIntensity: 0.3, roughness: 0.5 }));
    face.position.set(0, H / 2 + 0.008, D / 2 + 0.0006); face.receiveShadow = true; g.add(face);
    this.knobV = this._mesh(cyl(0.011, 0.012, 0.014, 32).rotateX(Math.PI / 2), this.M.black, g); this.knobV.position.set(0.03, 0.045, D / 2 + 0.007);
    this.knobI = this._mesh(cyl(0.009, 0.01, 0.012, 32).rotateX(Math.PI / 2), this.M.black, g); this.knobI.position.set(0.064, 0.045, D / 2 + 0.006);
    for (const k of [this.knobV, this.knobI]) this._mesh(new THREE.BoxGeometry(0.0016, 0.007, 0.002).translate(0, 0.005, 0.0075), this.M.white, k, false);
    this.supTerm = {};
    for (const [id, x, mat] of [['plus', 0.088, this.M.red], ['minus', 0.108, this.M.black]]) {
      this._mesh(cyl(0.0055, 0.0055, 0.012, 20).rotateX(Math.PI / 2).translate(x, 0.03, D / 2 + 0.006), mat, g);
      this.supTerm[id] = { p: V3(x, 0.03, D / 2 + 0.012), d: V3(0, 0, 1) };
    }
  }
  drawSupply({ V, I, on, cc, Vset, Ilim }) {
    const key = `${V.toFixed(2)}|${I.toFixed(3)}|${on}|${cc}|${Vset.toFixed(2)}|${Ilim.toFixed(3)}`;
    if (key === this._supKey) return;
    this._supKey = key;
    const c = this.supCanvas.getContext('2d'), W = 1024;
    c.fillStyle = '#cfd2d6'; c.fillRect(0, 0, W, 470);
    const disp = (x, y, w, h, txt, unit, col) => {
      c.fillStyle = '#120f0e'; c.beginPath(); c.roundRect(x, y, w, h, 12); c.fill();
      c.font = `600 ${h * 0.62}px ${MONO}`; c.textAlign = 'right'; c.textBaseline = 'middle';
      c.fillStyle = on ? col : 'rgba(110,40,30,0.5)'; c.shadowColor = on ? col : 'transparent'; c.shadowBlur = on ? 16 : 0;
      c.fillText(on ? txt : '- - - -', x + w - 70, y + h / 2 + 4); c.shadowBlur = 0;
      c.font = `600 ${h * 0.3}px ${MONO}`; c.textAlign = 'left'; c.fillText(unit, x + w - 58, y + h / 2 + 6);
    };
    disp(40, 46, 420, 150, Math.abs(V).toFixed(2), 'V', '#ff4632');
    disp(500, 46, 440, 150, Math.abs(I).toFixed(3), 'A', '#46ff82');
    c.textBaseline = 'alphabetic';
    for (const [label, x, lit, col] of [['CV', 60, on && !cc, '#3bff7a'], ['CC', 190, on && cc, '#ff3b2b']]) {
      c.fillStyle = lit ? col : '#80858c'; c.beginPath(); c.arc(x, 252, 13, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3a3f46'; c.font = `600 28px ${MONO}`; c.textAlign = 'left'; c.fillText(label, x + 24, 262);
    }
    c.fillStyle = '#3a3f46'; c.font = `700 30px ${FONT}`; c.textAlign = 'left';
    c.fillText('ALIMENTATORE  0–12 V  1 A', 40, 350);
    c.font = `500 25px ${MONO}`; c.fillStyle = '#5b626c';
    c.fillText(`impostati ${Vset.toFixed(2)} V  ${Ilim.toFixed(3)} A`, 40, 405);
    c.textAlign = 'center'; c.font = `600 22px ${MONO}`; c.fillStyle = '#3a3f46';
    c.fillText('TENSIONE', 644, 400); c.fillText('CORRENTE', 795, 400);
    c.font = `700 40px ${MONO}`; c.fillStyle = '#c62a1e'; c.fillText('+', 900, 335); c.fillStyle = '#17181b'; c.fillText('−', 988, 335);
    c.fillStyle = on ? '#ff4b2e' : '#7a4a42'; c.beginPath(); c.arc(960, 252, 12, 0, Math.PI * 2); c.fill();
    this.supTex.needsUpdate = true;
    this.knobV.rotation.z = 2.3 - (Vset / 12) * 4.6; this.knobI.rotation.z = 2.3 - Ilim * 4.6;
  }

  // ───────────────────────────── multimetri ─────────────────────────────
  _buildMeter(kind) {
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
    knob.rotation.z = kind === 'A' ? -1.2 : 1.2;
    const jacks = {};
    for (const [id, x, mat] of [['in', -0.022, this.M.red], ['com', 0.022, this.M.black]]) {
      this._mesh(cyl(0.0052, 0.0052, 0.008, 20).rotateX(Math.PI / 2).translate(x, -0.068, D / 2 + 0.007), mat, inner);
      jacks[id] = { p: V3(x, -0.068, D / 2 + 0.012), d: V3(0, 0, 1) };
    }
    const m = { g, inner, cv, tex, jacks, kind, last: '' };
    this.drawMeter(m, { txt: '0.0', unit: kind === 'A' ? 'mA' : 'V', range: '' });
    return m;
  }
  drawMeter(m, { txt, unit, range }) {
    const key = `${txt}|${unit}|${range}`;
    if (key === m.last) return;
    m.last = key;
    const c = m.cv.getContext('2d'), W = 512;
    c.fillStyle = '#2b2e33'; c.fillRect(0, 0, W, 1024);
    c.fillStyle = '#a3ab93'; c.beginPath(); c.roundRect(36, 46, W - 72, 300, 20); c.fill();
    c.fillStyle = '#1b1f18'; c.font = `600 140px ${MONO}`; c.textAlign = 'right'; c.textBaseline = 'middle';
    const tw = c.measureText(txt).width, sx = Math.min(1, 300 / tw);
    c.save(); c.translate(W - 128, 214); c.scale(sx, 1); c.fillText(txt, 0, 0); c.restore();
    c.font = `600 52px ${MONO}`; c.textAlign = 'left'; c.fillText(unit, W - 120, 232);
    c.font = `500 32px ${MONO}`; c.fillText('DC  AUTO', 66, 92);
    c.textAlign = 'right'; c.fillText(range, W - 66, 92);
    c.textBaseline = 'alphabetic';
    c.font = `700 44px ${FONT}`; c.textAlign = 'center'; c.fillStyle = m.kind === 'A' ? '#ffb347' : '#7fc8ff';
    c.fillText(m.kind === 'A' ? 'AMPEROMETRO' : 'VOLTMETRO', W / 2, 410);
    c.fillStyle = '#d6d8dc'; c.font = `600 38px ${FONT}`;
    for (const [t, a] of [['OFF', -2.2], ['V⎓', -1.25], ['V~', -0.5], ['Ω', 0.4], ['A⎓', 1.25], ['A~', 1.95]]) c.fillText(t, W / 2 + Math.sin(a) * 152, 604 - Math.cos(a) * 152);
    c.font = `600 32px ${MONO}`; c.fillStyle = '#c9ccd1';
    c.fillText(m.kind === 'A' ? 'mA A' : 'VΩ', 122, 990); c.fillText('COM', 390, 990);
    m.tex.needsUpdate = true;
  }

  // ───────────────────────────── la piastra e la basetta ─────────────────────────────
  _buildKit() {
    const k = this.kit = new THREE.Group(); k.position.set(KIT.x, 0, KIT.z); this.group.add(k);
    const { x0, x1, z0, z1, y0, y1 } = PLATE;
    this._mesh(new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 2, 0.0012).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), this.M.alu, k);
    for (const sx of [x0 + 0.012, x1 - 0.012]) for (const sz of [z0 + 0.012, z1 - 0.012]) this._mesh(cyl(0.006, 0.0065, y0, 20).translate(sx, y0 / 2, sz), this.M.rubber, k);
    // le scritte sulla piastra, dietro i morsetti: + e − sotto ciascuno, il nome a destra
    const LW = PLATE.x1 - PLATE.x0 - 0.008, LD = 0.0062, lw = 2048, lh = Math.round((lw * LD) / LW);
    const lab = canvasTexture(lw, lh, (c) => {
      const X = (x) => ((x - PLATE.x0 - 0.004) / LW) * lw;
      c.textBaseline = 'middle'; c.textAlign = 'center'; c.font = `700 ${lh * 0.9}px ${MONO}`;
      c.fillStyle = '#b3261c'; c.fillText('+', X(POSTS.plus.x), lh / 2 + 2); c.fillStyle = '#26282c'; c.fillText('−', X(POSTS.minus.x), lh / 2 + 2);
      c.font = `600 ${lh * 0.62}px ${MONO}`; c.fillStyle = '#3c4148'; c.textAlign = 'right'; c.fillText('BREADBOARD  830', X(PLATE.x1 - 0.012), lh / 2 + 2);
    }, { aniso: 8 });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(LW, LD).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: lab, transparent: true, depthWrite: false, roughness: 0.5, opacity: 0.88 }));
    plate.position.set((PLATE.x0 + PLATE.x1) / 2, y1 + 0.00004, PLATE.z0 + 0.0042); plate.userData.noOutline = true; plate.userData.noAO = true; k.add(plate);
    this._buildBoard();
    this.posts = {};
    for (const [id, P] of Object.entries(POSTS)) this.posts[id] = this._post(P);
    this.comps = new THREE.Group(); this.bb.add(this.comps);
    // le pinze del voltmetro, quando misura su un resistore
    // mini coccodrilli: lunghi poco più di tre centimetri, per i reofori dei resistori piccoli
    this.vclips = ['red', 'black'].map((c) => this._makeClip(this.bb, c));
    for (const v of this.vclips) { v.g.visible = false; v.g.scale.setScalar(0.5); }
  }
  _buildBoard() {
    const g = this.bb = new THREE.Group(); g.position.set(0, BB_Y, 0); this.kit.add(g);
    const L = BOARD_L, D = BOARD_D, gz = GROOVE, tex = this._boardTex();
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
    for (const [z0, z1] of [[-D / 2, -gz], [gz, D / 2]]) {
      this._mesh(new RoundedBoxGeometry(L, BB_H, z1 - z0, 2, 0.0006).translate(0, -BB_H / 2, (z0 + z1) / 2), this.M.abs, g);
      const pg = new THREE.PlaneGeometry(L - 0.0012, z1 - z0 - 0.0012).rotateX(-Math.PI / 2).translate(0, 0.00002, (z0 + z1) / 2);
      const uv = pg.attributes.uv, pos = pg.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + L / 2) / L, 1 - (pos.getZ(i) + D / 2) / D);
      const m = new THREE.Mesh(pg, top); m.receiveShadow = true; m.userData.noOutline = true; g.add(m);
    }
    // il fondo del solco centrale
    this._mesh(new THREE.BoxGeometry(L - 0.001, BB_H - 0.0022, 2 * gz + 0.0004).translate(0, -BB_H / 2 - 0.0011, 0), this.M.abs, g);
  }
  _boardTex() {
    const W = 3072, Hh = Math.round((W * BOARD_D) / BOARD_L), s = W / BOARD_L;
    return canvasTexture(W, Hh, (c) => {
      const X = (x) => (x + BOARD_L / 2) * s, Z = (z) => (z + BOARD_D / 2) * s;
      c.fillStyle = '#f4f2ec'; c.fillRect(0, 0, W, Hh);
      // le righe rossa e blu delle linee di alimentazione
      const line = (z, col) => { c.fillStyle = col; c.fillRect(X(colX(1.5)), Z(z * PITCH) - 0.17e-3 * s, X(colX(62.5)) - X(colX(1.5)), 0.34e-3 * s); };
      line(-10.25, '#d2232a'); line(-7.75, '#1f5fbf'); line(7.75, '#d2232a'); line(10.25, '#1f5fbf');
      const hs = 0.00098 * s;
      const sq = (x, z) => {
        const px = X(x), pz = Z(z);
        c.fillStyle = '#8f9196'; c.fillRect(px - hs / 2 - 1.5, pz - hs / 2 - 1.5, hs + 3, hs + 3);
        c.fillStyle = '#2b2c2f'; c.fillRect(px - hs / 2, pz - hs / 2, hs, hs);
        c.fillStyle = '#45464a'; c.fillRect(px - hs * 0.18, pz - hs * 0.42, hs * 0.36, hs * 0.84);   // la fessura della lamina
      };
      for (let col = 1; col <= NCOL; col++) {
        for (const r of ROWS) sq(colX(col), ROWZ[r] * PITCH);
        if (railHas(col)) for (const k in RAILS) sq(colX(col), RAILS[k] * PITCH);
      }
      c.fillStyle = '#85878c'; c.font = `600 ${1.2e-3 * s}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const col of [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]) { c.fillText(String(col), X(colX(col)), Z(-6.75 * PITCH)); c.fillText(String(col), X(colX(col)), Z(6.75 * PITCH)); }
      for (const r of ROWS) for (const x of [colX(-0.35), colX(64.35)]) c.fillText(r, X(x), Z(ROWZ[r] * PITCH));
      c.font = `700 ${1.7e-3 * s}px ${FONT}`;
      for (const x of [colX(0.2), colX(63.8)]) {
        for (const [k, sign, col] of [['T+', '+', '#d2232a'], ['T-', '−', '#1f5fbf'], ['B+', '+', '#d2232a'], ['B-', '−', '#1f5fbf']]) { c.fillStyle = col; c.fillText(sign, X(x), Z(RAILS[k] * PITCH)); }
      }
    }, { aniso: 16 });
  }
  /** Un morsetto della piastra: la base esagonale, la vite d'ottone con il foro per il filo, il cappuccio con la boccola. */
  _post(P) {
    const g = new THREE.Group(); g.position.set(P.x, PLATE.y1, P.z); this.kit.add(g);
    const mat = P.color === 'red' ? this.M.red : this.M.black;
    this._mesh(cyl(0.0064, 0.0068, 0.0035, 6).translate(0, 0.00175, 0), mat, g);
    this._mesh(cyl(0.0021, 0.0021, 0.0062, 18).translate(0, 0.0055, 0), this.M.brass, g);
    this._mesh(cyl(0.0034, 0.0034, 0.0012, 6).translate(0, 0.0041, 0), this.M.brass, g);
    // il cappuccio zigrinato
    const prof = [[0, 0], [0.0052, 0], [0.0058, 0.0008], [0.0058, 0.0094], [0.0052, 0.0112], [0.0026, 0.0114], [0.0021, 0.0106], [0, 0.0106]].map(([r, y]) => new THREE.Vector2(r, y));
    this._mesh(new THREE.LatheGeometry(prof, 28).translate(0, 0.0084, 0), mat, g);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; this._mesh(new THREE.BoxGeometry(0.0007, 0.0074, 0.0007).translate(Math.cos(a) * 0.0058, 0.0084 + 0.0049, Math.sin(a) * 0.0058).rotateY(0), mat, g, false); }
    const topY = PLATE.y1 + 0.0084 + 0.0106;
    // il filo dal foro della vite alla linea della basetta
    const h = hole(P.hole), w0 = V3(P.x, PLATE.y1 + 0.0055, P.z), hx = h.x, hz = h.z;
    const pts = [w0, V3(P.x + (hx - P.x) * 0.15, w0.y + 0.0004, P.z + 0.006), V3((P.x + hx) / 2, BB_Y + 0.0045, (P.z + hz) / 2 + 0.002), V3(hx, BB_Y + 0.0032, hz - 0.0016), V3(hx, BB_Y + 0.0006, hz), V3(hx, BB_Y - 0.003, hz)];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const ins = std({ color: P.color === 'red' ? '#c8332b' : '#26272a', roughness: 0.5 });
    this._mesh(new THREE.TubeGeometry(curve, 64, 0.00062, 8, false), ins, this.kit);
    this._mesh(cyl(0.00034, 0.00034, 0.004, 8).rotateZ(Math.PI / 2).rotateY(-Math.atan2(pts[1].z - w0.z, pts[1].x - w0.x)).translate(w0.x, w0.y, w0.z), this.M.tin, this.kit, false);
    // il percorso della corrente sul filo, nelle coordinate della basetta
    const path = curve.getSpacedPoints(40).slice(2, -3).map((p) => p.sub(V3(0, BB_Y, 0)));
    return { g, top: V3(P.x, topY, P.z), path, hole: P.hole };
  }
  /** Una pinza a coccodrillo: le ganasce mordono nell'origine lungo x locale, il corpo va lungo −y, in coda la boccola. */
  _makeClip(parent, color = 'black') {
    const g = new THREE.Group(); parent.add(g);
    for (const s of [-1, 1]) {
      const j = new THREE.Group(); j.rotation.x = s * 0.05; g.add(j);
      this._mesh(new THREE.BoxGeometry(0.0042, 0.026, 0.0011).translate(0, -0.012, s * 0.0014), this.M.chrome, j);
      for (let k = 0; k < 6; k++) this._mesh(new THREE.BoxGeometry(0.0042, 0.0007, 0.0007).rotateX(Math.PI / 4).translate(0, -0.0008 - k * 0.0014, s * 0.0008), this.M.chrome, j, false);
    }
    this._mesh(cyl(0.0016, 0.0016, 0.0075, 12).rotateZ(Math.PI / 2).translate(0, -0.021, 0), this.M.chrome, g);
    this._mesh(cyl(0.0042, 0.0058, 0.032, 20).scale(1, 1, 0.8).translate(0, -0.036, 0), color === 'red' ? this.M.red : this.M.black, g);
    return { g, tail: { p: V3(0, -0.053, 0), d: V3(0, -1, 0) } };
  }

  // ───────────────────────────── i componenti ─────────────────────────────
  _resGeo() {
    if (!this._rg) {
      const N = 72, pts = [];
      for (let i = 0; i <= N; i++) {
        const y = -RH + (2 * RH * i) / N, u = Math.abs(y) / RH;
        const r = (0.00098 + 0.00022 * Math.exp(-(((u - 0.74) / 0.13) ** 2))) * (u > 0.86 ? Math.sqrt(Math.max(0, 1 - ((u - 0.86) / 0.14) ** 2)) : 1);
        pts.push(new THREE.Vector2(Math.max(0.0003, r), y));
      }
      this._rg = new THREE.LatheGeometry(pts, 28);
    }
    return this._rg;
  }
  _bands(R) {
    if (!this._bandTex.has(R)) {
      const b = bands(R);
      this._bandTex.set(R, canvasTexture(8, 256, (c) => {
        c.fillStyle = '#d9c39a'; c.fillRect(0, 0, 8, 256);
        b.forEach((col, i) => { const t = 0.5 + [-0.663, -0.402, -0.141, 0.663][i] / 2, w = 0.06 * 256; c.fillStyle = BAND[col]; c.fillRect(0, (1 - t) * 256 - w / 2, 8, w); });
      }, { aniso: 4 }));
    }
    return this._bandTex.get(R);
  }
  /** Mette sulla basetta il componente c (resistore o ponticello) e ne prepara il percorso della corrente. */
  addComp(c) {
    const A = hole(c.a), B = hole(c.b), a = V3(A.x, 0, A.z), b = V3(B.x, 0, B.z), d = b.clone().sub(a), L = d.length();
    d.normalize();
    const g = new THREE.Group(); g.userData.comp = c; this.comps.add(g); c.mesh = g;
    const mid = a.clone().lerp(b, 0.5);
    if (c.type === 'R') {
      const mat = new THREE.MeshPhysicalMaterial({ map: this._bands(c.R), roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.35, emissive: '#000000' });
      const body = this._mesh(this._resGeo(), mat, g); body.position.copy(mid).setY(RY); body.quaternion.setFromUnitVectors(UP, d);
      const rb = 0.0005, e1 = mid.clone().addScaledVector(d, -RH + 0.0003).setY(RY), e2 = mid.clone().addScaledVector(d, RH - 0.0003).setY(RY);
      const leg = (h, dir, e) => [h.clone().setY(-0.004), h.clone().setY(RY - rb), h.clone().addScaledVector(dir, rb).setY(RY), e];
      this._mesh(mergeGeometries([polyTube(leg(a, d, e1), LEAD), polyTube(leg(b, d.clone().negate(), e2), LEAD)]), this.M.tin, g, false);
      c.mat = mat;
      c.path = [a.clone().setY(0.0004), a.clone().setY(RY - rb), a.clone().addScaledVector(d, rb).setY(RY), e1, e2, b.clone().addScaledVector(d, -rb).setY(RY), b.clone().setY(RY - rb), b.clone().setY(0.0004)];
      // dove mordono le pinze del voltmetro: sul tratto orizzontale del reoforo, vicino alla piega
      const off = Math.min(rb + 0.0006, Math.max(rb, L / 2 - RH - 0.0002));
      c.bite = [{ p: a.clone().addScaledVector(d, off).setY(RY), axis: d.clone(), out: d.clone().negate() }, { p: b.clone().addScaledVector(d, -off).setY(RY), axis: d.clone(), out: d.clone() }];
      c.top = mid.clone().setY(RY + 0.002);
    } else {
      // il ponticello già piegato: isolante colorato, le punte stagnate nei fori
      const n = Math.max(1, Math.round(L / PITCH)), col = c.color ? NAMED[c.color] : JCOL[(n - 1) % JCOL.length];
      const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.42, emissive: '#000000' });
      const yj = 0.00064, rb = 0.0005;
      const pts = [a.clone().setY(0.00025), a.clone().setY(yj - rb * 0.6), a.clone().addScaledVector(d, rb).setY(yj), b.clone().addScaledVector(d, -rb).setY(yj), b.clone().setY(yj - rb * 0.6), b.clone().setY(0.00025)];
      this._mesh(polyTube(pts, 0.0006, 10), mat, g);
      this._mesh(mergeGeometries([polyTube([a.clone().setY(-0.004), a.clone().setY(0.0004)], 0.00032, 8), polyTube([b.clone().setY(-0.004), b.clone().setY(0.0004)], 0.00032, 8)]), this.M.tin, g, false);
      c.mat = mat;
      c.path = [a.clone().setY(0.0003), a.clone().setY(yj), b.clone().setY(yj), b.clone().setY(0.0003)];
      c.top = mid.clone().setY(yj + 0.001);
    }
    return g;
  }
  removeComp(c) {
    if (!c.mesh) return;
    this.comps.remove(c.mesh);
    c.mesh.traverse((o) => { if (o.geometry && o.geometry !== this._rg) o.geometry.dispose(); });
    c.mat?.dispose();
    c.mesh = null;
  }
  /** Come appare un resistore: la vernice scurisce scaldandosi; bruciato è carbonizzato. hover: il componente sotto il puntatore. */
  showComp(c, hover, del) {
    if (!c.mat) return;
    if (c.type === 'R') {
      const k = Math.min(1, Math.max(0, (c.T - T0 - 120) / 220));
      c.mat.color.set('#ffffff').lerp(new THREE.Color('#6e5038'), k);
      if (c.burnt) c.mat.color.set('#33281f');
    }
    c.mat.emissive.set(hover ? (del ? '#7a1208' : '#0b3a5c') : '#000000');
  }

  // ───────────────────────────── i segni del puntatore ─────────────────────────────
  _buildMarks() {
    const tex = canvasTexture(64, 64, (c) => { c.strokeStyle = '#fff'; c.lineWidth = 7; c.strokeRect(6, 6, 52, 52); }, { srgb: false });
    const mk = (col) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.0024, 0.0024).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, color: col, transparent: true, depthWrite: false, toneMapped: false }));
      m.position.y = 0.00008; m.renderOrder = 12; m.visible = false; m.userData.noAO = true; m.userData.noOutline = true; this.bb.add(m);
      return m;
    };
    this.markHover = mk('#14a36b'); this.markPend = mk('#e8452c');
    const lg = new THREE.BufferGeometry().setFromPoints([V3(0, 0, 0), V3(0, 0, 0.01)]);
    this.preview = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: '#e8452c', transparent: true, opacity: 0.9, depthTest: false }));
    this.preview.renderOrder = 13; this.preview.visible = false; this.preview.frustumCulled = false; this.bb.add(this.preview);
  }
  /** hover: foro sotto il puntatore (o null), ok: se ci si può mettere; pend: primo foro scelto. */
  setMarks(hover, ok, pend) {
    const H = hover && hole(hover), Pp = pend && hole(pend);
    this.markHover.visible = !!H; if (H) { this.markHover.position.set(H.x, 0.00008, H.z); this.markHover.material.color.set(ok ? '#14a36b' : '#c62a1e'); }
    this.markPend.visible = !!Pp; if (Pp) this.markPend.position.set(Pp.x, 0.0001, Pp.z);
    this.preview.visible = !!(H && Pp && H !== Pp);
    if (this.preview.visible) {
      const p = this.preview.geometry.attributes.position;
      p.setXYZ(0, Pp.x, 0.0035, Pp.z); p.setXYZ(1, H.x, 0.0035, H.z); p.needsUpdate = true;
      this.preview.material.color.set(ok ? '#14a36b' : '#c62a1e');
    }
  }

  // ───────────────────────────── cavi e pinze ─────────────────────────────
  layout() {
    const put = (obj, [x, z, r]) => { obj.position.set(x, 0, z); obj.rotation.y = r; };
    put(this.supply, LAYOUT.supply); put(this.amm.g, LAYOUT.amm); put(this.volt.g, LAYOUT.volt);
    this.group.updateMatrixWorld(true);
    const w = (t, obj) => ({ p: t.p.clone().applyMatrix4(obj.matrixWorld), d: t.d.clone().transformDirection(obj.matrixWorld) });
    const K = (p) => p.clone().add(V3(KIT.x, 0, KIT.z));
    this.T = {
      plus: w(this.supTerm.plus, this.supply), minus: w(this.supTerm.minus, this.supply),
      aIn: w(this.amm.jacks.in, this.amm.inner), aCom: w(this.amm.jacks.com, this.amm.inner),
      vIn: w(this.volt.jacks.in, this.volt.inner), vCom: w(this.volt.jacks.com, this.volt.inner),
      postP: { p: K(this.posts.plus.top), d: V3(0, 1, 0) }, postN: { p: K(this.posts.minus.top), d: V3(0, 1, 0) },
    };
    this.feet = [
      { x0: KIT.x + PLATE.x0, x1: KIT.x + PLATE.x1, z0: KIT.z + PLATE.z0, z1: KIT.z + PLATE.z1, y: PLATE.y1 },
      { x0: KIT.x - BOARD_L / 2, x1: KIT.x + BOARD_L / 2, z0: KIT.z - BOARD_D / 2, z1: KIT.z + BOARD_D / 2, y: BB_Y },
    ];
  }
  _floorAt(x, z) {
    let y = 0;
    for (const f of this.feet || []) if (x > f.x0 - 0.004 && x < f.x1 + 0.004 && z > f.z0 - 0.004 && z < f.z1 + 0.004) y = Math.max(y, f.y);
    return y;
  }
  /** Un cavo a banana fra i morsetti a e b ({p, d}), appoggiato per terra. stack: spine già infilate lì. */
  cable(a, b, color, side = 1, stackA = 0, stackB = 0, plugB = true, R = 0.0024) {
    const pa = a.p.clone().addScaledVector(a.d, 0.019 * stackA), pb = b.p.clone().addScaledVector(b.d, plugB ? 0.019 * stackB : -0.004);
    const a1 = pa.clone().addScaledVector(a.d, 0.024), b1 = pb.clone().addScaledVector(b.d, 0.024);
    const span = V3(b1.x - a1.x, 0, b1.z - a1.z), len = span.length(), nrm = V3(-span.z, 0, span.x).normalize();
    const mid = a1.clone().lerp(b1, 0.5).addScaledVector(nrm, side * Math.min(0.06, 0.12 * len)); mid.y = 0;
    const bend = (p1, toward) => {
      const h = V3(toward.x - p1.x, 0, toward.z - p1.z), L = h.length();
      return p1.clone().addScaledVector(h, Math.min(0.03, 0.4 * L) / Math.max(1e-6, L)).setY(p1.y * 0.72);
    };
    const ba = bend(a1, mid), bb = bend(b1, mid);
    const qa = ba.clone().lerp(mid, 0.5); qa.y = 0; const qb = bb.clone().lerp(mid, 0.5); qb.y = 0;
    const guide = new THREE.CatmullRomCurve3([pa, a1, ba, qa, mid, qb, bb, b1, pb], false, 'centripetal');
    const pts = guide.getSpacedPoints(140), n = pts.length;
    const lo = pts.map((p, i) => (Math.min(i, n - 1 - i) > 6 ? this._floorAt(p.x, p.z) + R : -1));
    for (let i = 0; i < n; i++) pts[i].y = Math.max(pts[i].y, lo[i]);
    for (let pass = 0; pass < 8; pass++) {
      const y = pts.map((p) => p.y);
      for (let i = 7; i < n - 7; i++) pts[i].y = Math.max(lo[i], (y[i - 1] + 2 * y[i] + y[i + 1]) / 4);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const cm = color === 'red' ? this.M.redCable : this.M.blackCable, pm = color === 'red' ? this.M.red : this.M.black;
    this._mesh(new THREE.TubeGeometry(curve, 200, R, 8, false), cm, this.cables);
    const PLUG = [[0, 0], [0.0021, 0], [0.0021, 0.0013], [0.0033, 0.0016], [0.004, 0.0032], [0.0041, 0.006], [0.0038, 0.0064], [0.0041, 0.0068], [0.0041, 0.0115], [0.0038, 0.0119], [0.0041, 0.0123], [0.0041, 0.0135], [0.0033, 0.016], [0.0027, 0.0195], [0.0026, 0.021]].map(([r, y]) => new THREE.Vector2(r, y));
    for (const [p, d, on] of [[pa, a.d, true], [pb, b.d, plugB]]) {
      if (!on) continue;
      const plug = this._mesh(new THREE.LatheGeometry(PLUG, 18), pm, this.cables);
      plug.position.copy(p); plug.quaternion.setFromUnitVectors(UP, d);
    }
    return { curve, a: pa, b: pb };
  }
  /** Orienta la pinza k perché morda nel punto p (basetta) il reoforo lungo axis, con il corpo in su, verso out e indietro. */
  _aimClip(k, p, axis, out, side) {
    // il corpo sale all'indietro e di lato, verso l'esterno: così non copre il resistore né quelli vicini
    const sx = Math.abs(out.x) > 0.3 ? Math.sign(out.x) : side;
    const u = V3(0.6 * sx, 0.78, -0.5).normalize();
    const y = u.clone().negate(), x = axis.clone().addScaledVector(y, -axis.dot(y)).normalize(), z = x.clone().cross(y);
    k.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    k.g.position.copy(p);
  }
  /**
   * I cavi: alimentatore → amperometro → morsetto +, morsetto − → alimentatore; il voltmetro ai morsetti della piastra
   * (target null) o con le pinze sui reofori del resistore target ({c, redAt: 0|1}). Restituisce i percorsi della corrente.
   */
  wireUp(target) {
    for (const m of [...this.cables.children]) { this.cables.remove(m); m.geometry.dispose(); }
    const T = this.T;
    const c1 = this.cable(T.plus, T.aIn, 'red', 1);
    const c2 = this.cable(T.aCom, T.postP, 'red', -1);
    const c3 = this.cable(T.postN, T.minus, 'black', -1);
    for (const v of this.vclips) v.g.visible = !!target;
    if (!target) {
      this.cable(T.vIn, T.postP, 'red', 1, 0, 1);
      this.cable(T.vCom, T.postN, 'black', 1, 0, 1);
    } else {
      const [ba, bb] = target.redAt ? [target.c.bite[1], target.c.bite[0]] : target.c.bite;
      this._aimClip(this.vclips[0], ba.p, ba.axis, ba.out, -1); this._aimClip(this.vclips[1], bb.p, bb.axis, bb.out, 1);
      this.bb.updateMatrixWorld(true);
      const tail = (k) => ({ p: k.tail.p.clone().applyMatrix4(k.g.matrixWorld), d: k.tail.d.clone().transformDirection(k.g.matrixWorld) });
      this.cable(T.vIn, tail(this.vclips[0]), 'red', 1, 0, 0, false, 0.0016);
      this.cable(T.vCom, tail(this.vclips[1]), 'black', -1, 0, 0, false, 0.0016);
    }
    const pts = (c) => { const o = []; for (let i = 0; i <= 80; i++) o.push(c.curve.getPoint(i / 80)); return o; };
    return { toAmm: pts(c1), toPost: pts(c2), fromPost: pts(c3) };
  }

  // ───────────────────────────── la corrente e il fumo ─────────────────────────────
  _buildDots() {
    const mk = (r, n, parent) => {
      const d = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffc21a', toneMapped: false }), n);
      d.count = 0; d.frustumCulled = false; d.userData.noAO = true; d.userData.noOutline = true; parent.add(d);
      return d;
    };
    this.dotsBig = mk(0.0015, 500, this.group);
    this.dotsSmall = mk(0.0003, 3000, this.bb);
    this.flows = [];
  }
  /** I percorsi della corrente: [{key, pts, big}] (big: nel mondo, sui cavi; altrimenti sulla basetta). */
  setFlows(list) {
    this.flows = list.map((f) => {
      const cum = [0];
      for (let i = 1; i < f.pts.length; i++) cum.push(cum[i - 1] + f.pts[i].distanceTo(f.pts[i - 1]));
      return { ...f, cum, len: cum[cum.length - 1] };
    });
  }
  /** phases[i]: lo spostamento (m) dei puntini sul percorso i, o null se lì non passa corrente. */
  drawDots(show, phases) {
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    let nb = 0, ns = 0;
    if (show) {
      this.flows.forEach((f, i) => {
        const ph = phases[i];
        if (ph == null || f.len <= 0) return;
        const step = f.big ? 0.016 : 0.0019, mesh = f.big ? this.dotsBig : this.dotsSmall, cap = f.big ? 500 : 3000;
        const off = ((ph % step) + step) % step;
        let j = 0;
        for (let s = off; s < f.len; s += step) {
          if ((f.big ? nb : ns) >= cap) break;
          while (j < f.cum.length - 2 && f.cum[j + 1] < s) j++;
          const a = f.pts[j], b = f.pts[j + 1], t = Math.min(1, (s - f.cum[j]) / Math.max(1e-9, f.cum[j + 1] - f.cum[j]));
          p.copy(a).lerp(b, t);
          if (f.big) { m.makeTranslation(p.x, p.y + 0.0012, p.z); mesh.setMatrixAt(nb++, m); } else { m.makeTranslation(p.x, p.y + 0.0002, p.z); mesh.setMatrixAt(ns++, m); }
        }
      });
    }
    this.dotsBig.count = nb; this.dotsSmall.count = ns;
    this.dotsBig.instanceMatrix.needsUpdate = true; this.dotsSmall.instanceMatrix.needsUpdate = true;
  }
  _buildSmoke() {
    const N = 260, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 4), 4));
    const tex = canvasTexture(64, 64, (c) => { const r = c.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); }, { srgb: false });
    this.smoke = new THREE.Points(geo, new THREE.PointsMaterial({ map: tex, size: 0.016, transparent: true, depthWrite: false, vertexColors: true }));
    this.smoke.frustumCulled = false; this.smoke.userData.noOutline = true; this.group.add(this.smoke);
    this.smokeN = N; this.smokeP = [];
  }
  /** Fumo dai resistori troppo caldi: sources [{p (mondo), k (0…1)}]. */
  stepSmoke(dt, sources) {
    for (const { p, k } of sources) {
      if (k < 0.02) continue;
      const rate = dt * 45 * k, n = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);
      for (let i = 0; i < n; i++) this.smokeP.push({ x: p.x + (Math.random() - 0.5) * 0.005, y: p.y, z: p.z + (Math.random() - 0.5) * 0.004, v: 0.03 + Math.random() * 0.03, life: 0, dark: k });
    }
    for (const s of this.smokeP) { s.y += s.v * dt; s.x += (Math.random() - 0.5) * 0.002 + 0.003 * dt; s.z += (Math.random() - 0.5) * 0.0015; s.life += dt; }
    this.smokeP = this.smokeP.filter((s) => s.life < 3).slice(-this.smokeN);
    const pos = this.smoke.geometry.attributes.position, col = this.smoke.geometry.attributes.color;
    for (let i = 0; i < this.smokeN; i++) {
      const s = this.smokeP[i];
      if (!s) { pos.setXYZ(i, 0, -5, 0); col.setXYZW(i, 0, 0, 0, 0); continue; }
      pos.setXYZ(i, s.x, s.y, s.z);
      const g = 0.62 - 0.25 * s.dark; col.setXYZW(i, g, g, g + 0.02, Math.max(0, 0.55 * (1 - s.life / 3)) * Math.min(1, s.life * 6));
    }
    pos.needsUpdate = true; col.needsUpdate = true;
  }
  /** Da coordinate della basetta a coordinate di mondo. */
  toWorld(p) { return V3(p.x + KIT.x, p.y + BB_Y, p.z + KIT.z); }
  anchors() {
    const w = (obj, x, y, z) => V3(x, y, z).applyMatrix4(obj.matrixWorld);
    return {
      supply: w(this.supply, 0, 0.13, 0), amm: w(this.amm.inner, 0, 0.1, 0), volt: w(this.volt.inner, 0, 0.1, 0),
      board: V3(KIT.x + 0.05, BB_Y + 0.004, KIT.z + BOARD_D / 2 + 0.004), posts: V3(KIT.x + (POSTS.plus.x + POSTS.minus.x) / 2, 0.032, KIT.z + POSTS.plus.z),
    };
  }
}
