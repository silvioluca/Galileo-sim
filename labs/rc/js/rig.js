// rig.js — il banco in 3D: l'alimentatore, l'amperometro e il voltmetro sul loro cavalletto, il cronometro, davanti
// la basetta sulla piastra d'alluminio con i due morsetti. Sulla basetta il deviatore a levetta, il resistore a fasce
// colorate, il condensatore elettrolitico, i ponticelli e gli anelli di prova dove mordono le mini pinze a coccodrillo
// degli strumenti; i cavi con le spine a banana nei morsetti fissi; i puntini della corrente.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { PITCH, NCOL, ROWS, ROWZ, RAILS, BOARD_L, BOARD_D, GROOVE, colX, railHas, hole, bands, PARTS, CAP, VRATED } from './circuit.js';

const MONO = '"Geist Mono Variable", Consolas, monospace';
const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 32) => new THREE.CylinderGeometry(r0, r1, h, seg);
const std = (o) => new THREE.MeshStandardMaterial(o);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const BAND = { black: '#1a1a1a', brown: '#6b3a1e', red: '#c4251c', orange: '#e2741d', yellow: '#e8c21c', green: '#2f8a3a', blue: '#2756b8', violet: '#7a3fb5', grey: '#8a8a8a', white: '#f2f2f2', gold: '#c9a24a' };
export const KIT = { x: 0.0, z: 0.075 };
const PLATE = { x0: -0.1, x1: 0.1, z0: -0.058, z1: 0.034, y0: 0.004, y1: 0.007 };
export const BB_H = 0.0085;
export const BB_Y = PLATE.y1 + BB_H;
export const POSTS = { plus: { x: -0.075, z: -0.043, hole: PARTS.posts.plus, color: 'red' }, minus: { x: -0.056, z: -0.043, hole: PARTS.posts.minus, color: 'black' } };
const LAYOUT = { supply: [-0.34, -0.09, 0.3], amm: [-0.07, -0.12, 0.1], volt: [0.18, -0.12, -0.1], watch: [0.165, 0.085, -0.38] };
const METER_TILT = -1.05, METER_Y = 0.068;
const RH = 0.00315, RY = 0.0024, LEAD = 0.0003;
const NAMED = { red: '#c8332b', black: '#26272a', yellow: '#e8c21c', blue: '#2f6fd0', green: '#2f9a46' };
/** Gli angoli della levetta: verso +x collega il comune alla linea + (la levetta sta dalla parte opposta del contatto chiuso). */
const LEVER = { charge: -0.33, open: 0, discharge: 0.33 };
// le mini pinze: verso dove sale il corpo, da ciascun anello (sempre all'indietro, verso gli strumenti)
const CLIP_DIR = { aP: V3(-0.3, 0.42, -0.86), aN: V3(0.22, 0.42, -0.88), vP: V3(0.74, 0.4, -0.54), vN: V3(0.4, 0.4, -0.82) };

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
    this.group = new THREE.Group(); this.group.name = 'rc';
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
      swBase: std({ color: '#1f2125', metalness: 0.05, roughness: 0.6 }),
    };
    this._buildSupply();
    this.amm = this._buildMeter('A');
    this.volt = this._buildMeter('V');
    this._buildWatch();
    this._buildKit();
    this.cables = new THREE.Group(); this.group.add(this.cables);
    this._buildDots();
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
    this.knobI.rotation.z = 2.3 - 0.5 * 4.6;
    this.supTerm = {};
    for (const [id, x, mat] of [['plus', 0.088, this.M.red], ['minus', 0.108, this.M.black]]) {
      this._mesh(cyl(0.0055, 0.0055, 0.012, 20).rotateX(Math.PI / 2).translate(x, 0.03, D / 2 + 0.006), mat, g);
      this.supTerm[id] = { p: V3(x, 0.03, D / 2 + 0.012), d: V3(0, 0, 1) };
    }
  }
  drawSupply({ V, I, on, Vset }) {
    const key = `${V.toFixed(2)}|${I.toFixed(3)}|${on}|${Vset.toFixed(2)}`;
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
    for (const [label, x, lit, col] of [['CV', 60, on, '#3bff7a'], ['CC', 190, false, '#ff3b2b']]) {
      c.fillStyle = lit ? col : '#80858c'; c.beginPath(); c.arc(x, 252, 13, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3a3f46'; c.font = `600 28px ${MONO}`; c.textAlign = 'left'; c.fillText(label, x + 24, 262);
    }
    c.fillStyle = '#3a3f46'; c.font = `700 30px ${FONT}`; c.textAlign = 'left';
    c.fillText('ALIMENTATORE  0–12 V  1 A', 40, 350);
    c.font = `500 25px ${MONO}`; c.fillStyle = '#5b626c';
    c.fillText(`impostati ${Vset.toFixed(2)} V  0.500 A`, 40, 405);
    c.textAlign = 'center'; c.font = `600 22px ${MONO}`; c.fillStyle = '#3a3f46';
    c.fillText('TENSIONE', 644, 400); c.fillText('CORRENTE', 795, 400);
    c.font = `700 40px ${MONO}`; c.fillStyle = '#c62a1e'; c.fillText('+', 900, 335); c.fillStyle = '#17181b'; c.fillText('−', 988, 335);
    c.fillStyle = on ? '#ff4b2e' : '#7a4a42'; c.beginPath(); c.arc(960, 252, 12, 0, Math.PI * 2); c.fill();
    this.supTex.needsUpdate = true;
    this.knobV.rotation.z = 2.3 - (Vset / 12) * 4.6;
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
    this.drawMeter(m, { txt: '0.00', unit: kind === 'A' ? 'mA' : 'V', range: '' });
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
    const tw = c.measureText(txt).width, sx = Math.min(1, 330 / tw);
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

  // ───────────────────────────── il cronometro ─────────────────────────────
  _buildWatch() {
    const g = this.watch = new THREE.Group(); this.group.add(g);
    const W = 0.058, H = 0.013, D = 0.074;
    const body = std({ color: '#2a2d33', metalness: 0.1, roughness: 0.55 });
    this._mesh(new RoundedBoxGeometry(W, H, D, 4, 0.006).translate(0, H / 2, 0), body, g);
    // il vetro del display, i tre pulsanti in alto, l'occhiello per il cordino
    this.watchCv = document.createElement('canvas'); this.watchCv.width = 512; this.watchCv.height = 320;
    this.watchTex = new THREE.CanvasTexture(this.watchCv); this.watchTex.colorSpace = THREE.SRGBColorSpace; this.watchTex.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.008, 0.044).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.watchTex, roughness: 0.32 }));
    face.position.set(0, H + 0.0002, 0.006); face.receiveShadow = true; face.userData.noOutline = true; g.add(face);
    for (const [x, col] of [[-0.016, '#c9302a'], [0, '#3d4249'], [0.016, '#3d4249']]) this._mesh(cyl(0.0042, 0.0045, 0.006, 20).rotateX(Math.PI / 2).translate(x, H / 2, -D / 2 - 0.001), std({ color: col, roughness: 0.5 }), g);
    this._mesh(new THREE.TorusGeometry(0.004, 0.0013, 8, 20).rotateX(Math.PI / 2).translate(0, H / 2, D / 2 + 0.002), body, g);
    this.drawWatch(0, false);
  }
  /** Il display: minuti, secondi e centesimi; «RUN» mentre corre. */
  drawWatch(t, run) {
    const cs = Math.floor(t * 100), key = `${cs}|${run}`;
    if (key === this._wKey) return;
    this._wKey = key;
    const c = this.watchCv.getContext('2d'), W = 512, H = 320;
    c.fillStyle = '#3a3e45'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#d6d8dc'; c.font = `600 28px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillText('START / STOP', 118, 34); c.fillText('LAP', 256, 34); c.fillText('RESET', 394, 34);
    c.fillStyle = '#b7bfa8'; c.beginPath(); c.roundRect(26, 56, W - 52, 220, 22); c.fill();
    const m = Math.min(99, Math.floor(t / 60)), s = Math.floor(t % 60), h = cs % 100;
    c.fillStyle = '#1a1e16'; c.textBaseline = 'middle';
    c.font = `600 124px ${MONO}`; c.textAlign = 'right';
    c.fillText(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`, 380, 186);
    c.font = `600 72px ${MONO}`; c.textAlign = 'left'; c.fillText(String(h).padStart(2, '0'), 392, 210);
    c.font = `600 34px ${MONO}`; c.fillStyle = run ? '#1a1e16' : 'rgba(26,30,22,0.18)'; c.fillText('RUN', 58, 98);
    c.fillStyle = '#9aa0a8'; c.font = `600 26px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('CRONOMETRO', W / 2, 308);
    this.watchTex.needsUpdate = true;
  }

  // ───────────────────────────── la piastra e la basetta ─────────────────────────────
  _buildKit() {
    const k = this.kit = new THREE.Group(); k.position.set(KIT.x, 0, KIT.z); this.group.add(k);
    const { x0, x1, z0, z1, y0, y1 } = PLATE;
    this._mesh(new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 2, 0.0012).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), this.M.alu, k);
    for (const sx of [x0 + 0.012, x1 - 0.012]) for (const sz of [z0 + 0.012, z1 - 0.012]) this._mesh(cyl(0.006, 0.0065, y0, 20).translate(sx, y0 / 2, sz), this.M.rubber, k);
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
    this.parts = new THREE.Group(); this.bb.add(this.parts);
    // i pezzi fissi: ponticelli, deviatore, anelli di prova
    this.paths = {};
    this.paths.jPlus = this._jumper(...PARTS.jPlus);
    this.paths.jMinus = this._jumper(...PARTS.jMinus);
    this._buildSwitch();
    this.loops = {};
    for (const [k2, [a, b]] of Object.entries(PARTS.loops)) this.loops[k2] = this._loop(a, b);
    // le mini pinze degli strumenti (lunghe poco più di tre centimetri)
    this.clips = {};
    for (const [k2, col] of [['aP', 'red'], ['aN', 'black'], ['vP', 'red'], ['vN', 'black']]) {
      const c = this._makeClip(this.bb, col); c.g.scale.setScalar(0.5);
      const L = this.loops[k2]; this._aimClip(c, L.top, L.axis, CLIP_DIR[k2].clone().normalize());
      this.clips[k2] = c;
    }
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
    this._mesh(new THREE.BoxGeometry(L - 0.001, BB_H - 0.0022, 2 * gz + 0.0004).translate(0, -BB_H / 2 - 0.0011, 0), this.M.abs, g);
  }
  _boardTex() {
    const W = 3072, Hh = Math.round((W * BOARD_D) / BOARD_L), s = W / BOARD_L;
    return canvasTexture(W, Hh, (c) => {
      const X = (x) => (x + BOARD_L / 2) * s, Z = (z) => (z + BOARD_D / 2) * s;
      c.fillStyle = '#f4f2ec'; c.fillRect(0, 0, W, Hh);
      const line = (z, col) => { c.fillStyle = col; c.fillRect(X(colX(1.5)), Z(z * PITCH) - 0.17e-3 * s, X(colX(62.5)) - X(colX(1.5)), 0.34e-3 * s); };
      line(-10.25, '#d2232a'); line(-7.75, '#1f5fbf'); line(7.75, '#d2232a'); line(10.25, '#1f5fbf');
      const hs = 0.00098 * s;
      const sq = (x, z) => {
        const px = X(x), pz = Z(z);
        c.fillStyle = '#8f9196'; c.fillRect(px - hs / 2 - 1.5, pz - hs / 2 - 1.5, hs + 3, hs + 3);
        c.fillStyle = '#2b2c2f'; c.fillRect(px - hs / 2, pz - hs / 2, hs, hs);
        c.fillStyle = '#45464a'; c.fillRect(px - hs * 0.18, pz - hs * 0.42, hs * 0.36, hs * 0.84);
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
  /** Un morsetto della piastra, con il filo dal foro della vite alla linea della basetta. */
  _post(P) {
    const g = new THREE.Group(); g.position.set(P.x, PLATE.y1, P.z); this.kit.add(g);
    const mat = P.color === 'red' ? this.M.red : this.M.black;
    this._mesh(cyl(0.0064, 0.0068, 0.0035, 6).translate(0, 0.00175, 0), mat, g);
    this._mesh(cyl(0.0021, 0.0021, 0.0062, 18).translate(0, 0.0055, 0), this.M.brass, g);
    this._mesh(cyl(0.0034, 0.0034, 0.0012, 6).translate(0, 0.0041, 0), this.M.brass, g);
    const prof = [[0, 0], [0.0052, 0], [0.0058, 0.0008], [0.0058, 0.0094], [0.0052, 0.0112], [0.0026, 0.0114], [0.0021, 0.0106], [0, 0.0106]].map(([r, y]) => new THREE.Vector2(r, y));
    this._mesh(new THREE.LatheGeometry(prof, 28).translate(0, 0.0084, 0), mat, g);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; this._mesh(new THREE.BoxGeometry(0.0007, 0.0074, 0.0007).translate(Math.cos(a) * 0.0058, 0.0084 + 0.0049, Math.sin(a) * 0.0058), mat, g, false); }
    const topY = PLATE.y1 + 0.0084 + 0.0106;
    const h = hole(P.hole), w0 = V3(P.x, PLATE.y1 + 0.0055, P.z), hx = h.x, hz = h.z;
    const pts = [w0, V3(P.x + (hx - P.x) * 0.15, w0.y + 0.0004, P.z + 0.006), V3((P.x + hx) / 2, BB_Y + 0.0045, (P.z + hz) / 2 + 0.002), V3(hx, BB_Y + 0.0032, hz - 0.0016), V3(hx, BB_Y + 0.0006, hz), V3(hx, BB_Y - 0.003, hz)];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const ins = std({ color: P.color === 'red' ? '#c8332b' : '#26272a', roughness: 0.5 });
    this._mesh(new THREE.TubeGeometry(curve, 64, 0.00062, 8, false), ins, this.kit);
    this._mesh(cyl(0.00034, 0.00034, 0.004, 8).rotateZ(Math.PI / 2).rotateY(-Math.atan2(pts[1].z - w0.z, pts[1].x - w0.x)).translate(w0.x, w0.y, w0.z), this.M.tin, this.kit, false);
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
  /** Orienta la pinza k perché morda nel punto p il filo lungo axis, con il corpo verso u. */
  _aimClip(k, p, axis, u) {
    const y = u.clone().negate(), x = axis.clone().addScaledVector(y, -axis.dot(y)).normalize(), z = x.clone().cross(y);
    k.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    k.g.position.copy(p);
  }

  // ───────────────────────────── i pezzi ─────────────────────────────
  /** Un ponticello già piegato: isolante colorato, le punte stagnate nei fori. Restituisce il percorso della corrente. */
  _jumper(ha, hb, color) {
    const A = hole(ha), B = hole(hb), a = V3(A.x, 0, A.z), b = V3(B.x, 0, B.z), d = b.clone().sub(a).normalize();
    const mat = new THREE.MeshStandardMaterial({ color: NAMED[color], roughness: 0.42 });
    const yj = 0.00064, rb = 0.0005;
    const pts = [a.clone().setY(0.00025), a.clone().setY(yj - rb * 0.6), a.clone().addScaledVector(d, rb).setY(yj), b.clone().addScaledVector(d, -rb).setY(yj), b.clone().setY(yj - rb * 0.6), b.clone().setY(0.00025)];
    this._mesh(polyTube(pts, 0.0006, 10), mat, this.parts);
    this._mesh(mergeGeometries([polyTube([a.clone().setY(-0.004), a.clone().setY(0.0004)], 0.00032, 8), polyTube([b.clone().setY(-0.004), b.clone().setY(0.0004)], 0.00032, 8)]), this.M.tin, this.parts, false);
    return { a: ha, b: hb, pts: [a.clone().setY(0.0003), a.clone().setY(yj), b.clone().setY(yj), b.clone().setY(0.0003)] };
  }
  /** Un anello di prova: un ritaglio di reoforo piegato a U fra due fori della stessa striscia. */
  _loop(ha, hb) {
    const A = hole(ha), B = hole(hb), a = V3(A.x, 0, A.z), b = V3(B.x, 0, B.z), mid = a.clone().lerp(b, 0.5), half = a.distanceTo(b) / 2;
    const ax = b.clone().sub(a).normalize(), yl = 0.0042, pts = [a.clone().setY(-0.004), a.clone().setY(yl)];
    for (let i = 1; i < 12; i++) { const t = Math.PI * (1 - i / 12); pts.push(mid.clone().addScaledVector(ax, Math.cos(t) * half).setY(yl + Math.sin(t) * half)); }
    pts.push(b.clone().setY(yl), b.clone().setY(-0.004));
    this._mesh(polyTube(pts, 0.00029, 8), this.M.tin, this.parts);
    const top = mid.clone().setY(yl + half - 0.00005);
    // il percorso della corrente: dal foro su per la gamba fino in cima, dove morde la pinza
    const up = [a.clone().setY(0.0003), a.clone().setY(yl), ...pts.slice(2, 8)];
    return { a: ha, b: hb, top, axis: ax, up };
  }
  _buildSwitch() {
    const [p1, pc, p2] = PARTS.sw.map(hole);
    const g = this.sw = new THREE.Group(); g.position.set(pc.x, 0, pc.z); g.userData.sw = true; this.parts.add(g);
    const swPlastic = this.M.swBase;
    this._mesh(new RoundedBoxGeometry(0.0079, 0.0052, 0.0051, 2, 0.0004).translate(0, 0.003, 0), swPlastic, g);
    // il telaio di metallo, la boccola filettata, il dado esagonale
    this._mesh(new THREE.BoxGeometry(0.0083, 0.0004, 0.0055).translate(0, 0.0058, 0), this.M.chrome, g);
    for (const sx of [-1, 1]) this._mesh(new THREE.BoxGeometry(0.0004, 0.0036, 0.0042).translate(sx * 0.0041, 0.0041, 0), this.M.chrome, g);
    this._mesh(cyl(0.0021, 0.0021, 0.0036, 24).translate(0, 0.0078, 0), this.M.chrome, g);
    for (let i = 0; i < 5; i++) this._mesh(new THREE.TorusGeometry(0.0021, 0.00016, 6, 24).rotateX(Math.PI / 2).translate(0, 0.0072 + i * 0.0005, 0), this.M.chrome, g, false);
    this._mesh(cyl(0.0033, 0.0033, 0.0011, 6).translate(0, 0.00665, 0), this.M.chrome, g);
    const lever = this.lever = new THREE.Group(); lever.position.y = 0.0093; g.add(lever);
    this._mesh(cyl(0.00108, 0.00078, 0.0088, 18).translate(0, 0.0044, 0), this.M.chrome, lever);
    this._mesh(new THREE.SphereGeometry(0.00118, 18, 12).translate(0, 0.0088, 0), this.M.chrome, lever);
    this._mesh(new THREE.SphereGeometry(0.0013, 16, 10), this.M.chrome, lever, false);
    // i tre piedini nei fori
    for (const h of [p1, pc, p2]) this._mesh(new THREE.BoxGeometry(0.0008, 0.0046, 0.0003).translate(h.x - pc.x, -0.0017, 0), this.M.tin, g, false);
    this.leverTarget = 0;
    // un volume invisibile, più grande della levetta sottile, per prenderla con il puntatore
    const pick = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.009).translate(0, 0.011, 0), new THREE.MeshBasicMaterial());
    pick.visible = false; g.add(pick);
    // i percorsi della corrente nel deviatore: dal piedino al comune, dentro il corpo
    const P = (h, y) => V3(h.x, y, h.z);
    this.paths.swCharge = { a: PARTS.sw[0], b: PARTS.sw[1], pts: [P(p1, 0.0003), P(p1, 0.0022), P(pc, 0.0022), P(pc, 0.0003)] };
    this.paths.swDis = { a: PARTS.sw[1], b: PARTS.sw[2], pts: [P(pc, 0.0003), P(pc, 0.0022), P(p2, 0.0022), P(p2, 0.0003)] };
  }
  setSwitch(pos) { this.leverTarget = LEVER[pos] ?? 0; }
  stepSwitch(dt) { this.lever.rotation.z += (this.leverTarget - this.lever.rotation.z) * Math.min(1, dt * 28); }

  // ───────────────────────────── resistore e condensatore ─────────────────────────────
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
  /** Mette (o rimette) il resistore del valore R. */
  setResistor(R) {
    if (this.res) { this.parts.remove(this.res.g); this.res.g.traverse((o) => { if (o.geometry && o.geometry !== this._rg) o.geometry.dispose(); }); this.res.mat.dispose(); this.res.mat.map?.dispose(); }
    const [ha, hb] = PARTS.R, A = hole(ha), B = hole(hb), a = V3(A.x, 0, A.z), b = V3(B.x, 0, B.z), d = b.clone().sub(a).normalize(), mid = a.clone().lerp(b, 0.5);
    const g = new THREE.Group(); this.parts.add(g);
    const bnd = bands(R);
    const tex = canvasTexture(8, 256, (c) => {
      c.fillStyle = '#d9c39a'; c.fillRect(0, 0, 8, 256);
      bnd.forEach((col, i) => { const t = 0.5 + [-0.663, -0.402, -0.141, 0.663][i] / 2, w = 0.06 * 256; c.fillStyle = BAND[col]; c.fillRect(0, (1 - t) * 256 - w / 2, 8, w); });
    }, { aniso: 4 });
    const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.35 });
    const body = this._mesh(this._resGeo(), mat, g); body.position.copy(mid).setY(RY); body.quaternion.setFromUnitVectors(UP, d);
    const rb = 0.0005, e1 = mid.clone().addScaledVector(d, -RH + 0.0003).setY(RY), e2 = mid.clone().addScaledVector(d, RH - 0.0003).setY(RY);
    const leg = (h, dir, e) => [h.clone().setY(-0.004), h.clone().setY(RY - rb), h.clone().addScaledVector(dir, rb).setY(RY), e];
    this._mesh(mergeGeometries([polyTube(leg(a, d, e1), LEAD), polyTube(leg(b, d.clone().negate(), e2), LEAD)]), this.M.tin, g, false);
    const pts = [a.clone().setY(0.0004), a.clone().setY(RY - rb), a.clone().addScaledVector(d, rb).setY(RY), e1, e2, b.clone().addScaledVector(d, -rb).setY(RY), b.clone().setY(RY - rb), b.clone().setY(0.0004)];
    this.res = { g, mat, top: mid.clone().setY(RY + 0.002) };
    this.paths.R = { a: ha, b: hb, pts };
  }
  /** Mette (o rimette) il condensatore elettrolitico da C µF: il − nella linea −, la fascia chiara da quella parte. */
  setCap(C) {
    if (this.cap) { this.parts.remove(this.cap.g); this.cap.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); for (const m of this.cap.mats) { m.map?.dispose(); m.dispose(); } }
    const s = CAP[C], r = s.d / 2000, h = s.h / 1000, [ha, hb] = PARTS.C, A = hole(ha), B = hole(hb);
    const a = V3(A.x, 0, A.z), b = V3(B.x, 0, B.z), mid = a.clone().lerp(b, 0.5), dz = b.clone().sub(a).normalize();
    const y0 = 0.0017, g = new THREE.Group(); g.position.copy(mid); this.parts.add(g);
    // la guaina: un profilo con la strozzatura vicino al fondo e i bordi ripiegati
    const N = 90, prof = [];
    for (let i = 0; i <= N; i++) {
      const y = (h * i) / N;
      let rr = r;
      rr -= 0.00034 * Math.exp(-(((y - 0.0019) / 0.00028) ** 2));          // la strozzatura
      if (y < 0.0007) rr = r - 0.0007 + Math.sqrt(Math.max(0, 0.0007 ** 2 - (0.0007 - y) ** 2));
      if (y > h - 0.0008) rr = r - 0.0008 + Math.sqrt(Math.max(0, 0.0008 ** 2 - (y - (h - 0.0008)) ** 2));
      prof.push(new THREE.Vector2(Math.max(0.0004, rr), y));
    }
    const sleeveTex = this._sleeveTex(C, s);
    const sleeve = new THREE.MeshPhysicalMaterial({ map: sleeveTex, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.25 });
    const body = this._mesh(new THREE.LatheGeometry(prof, 64), sleeve, g); body.position.y = y0;
    // la stessa guaina da dentro le gambe non si vede: il fondo di gomma e il coperchio d'alluminio con l'intaglio
    const ventTex = canvasTexture(256, 256, (c) => {
      const R2 = 128; const gr = c.createRadialGradient(R2, R2, 10, R2, R2, R2); gr.addColorStop(0, '#d4d8dc'); gr.addColorStop(1, '#a9aeb4');
      c.fillStyle = gr; c.fillRect(0, 0, 256, 256);
      c.strokeStyle = 'rgba(70,74,80,0.85)'; c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath();
      if (s.d >= 8) { c.moveTo(88, 50); c.lineTo(88, 206); c.moveTo(88, 128); c.lineTo(176, 56); c.moveTo(88, 128); c.lineTo(176, 200); }
      else { c.moveTo(70, 128); c.lineTo(186, 128); c.moveTo(128, 70); c.lineTo(128, 186); }
      c.stroke();
    }, { aniso: 8 });
    const topM = new THREE.MeshStandardMaterial({ map: ventTex, metalness: 0.75, roughness: 0.32 });
    const top = this._mesh(new THREE.CircleGeometry(r - 0.0006, 48).rotateX(-Math.PI / 2), topM, g); top.position.y = y0 + h - 0.00025;
    const botM = std({ color: '#55585e', roughness: 0.8 });
    const bot = this._mesh(new THREE.CircleGeometry(r - 0.0005, 40).rotateX(Math.PI / 2), botM, g, false); bot.position.y = y0 + 0.0001;
    // i reofori: dal fondo, a passo s.p, piegati fino ai fori
    const legs = [];
    for (const [hp, sign] of [[a, -1], [b, 1]]) {
      const lx = V3(0, 0, 0).addScaledVector(dz, (sign * s.p) / 2000), hl = hp.clone().sub(mid);
      legs.push(polyTube([lx.clone().setY(y0 + 0.0003), lx.clone().setY(0.0011), hl.clone().setY(0.0004), hl.clone().setY(-0.004)], 0.00028, 8));
    }
    this._mesh(mergeGeometries(legs), this.M.tin, g, false);
    const pts = [a.clone().setY(0.0003), a.clone().setY(0.0005), mid.clone().addScaledVector(dz, -s.p / 2000).setY(y0 + 0.001), mid.clone().setY(y0 + 0.002), mid.clone().addScaledVector(dz, s.p / 2000).setY(y0 + 0.001), b.clone().setY(0.0005), b.clone().setY(0.0003)];
    this.cap = { g, mats: [sleeve, topM, botM], top: mid.clone().setY(y0 + h + 0.003), h: y0 + h };
    this.paths.C = { a: ha, b: hb, pts };
  }
  /** La guaina stampata: blu scuro con le scritte, la fascia chiara con i segni − dalla parte del reoforo negativo. */
  _sleeveTex(C, s) {
    const W = 1024, H = Math.round((W * s.h) / (Math.PI * s.d));
    return canvasTexture(W, Math.max(256, Math.min(1024, H)), (c) => {
      const Hc = c.canvas.height;
      c.fillStyle = '#1d2a5a'; c.fillRect(0, 0, W, Hc);
      // la fascia (u = 0,5 guarda verso il reoforo −)
      const sw = W * 0.17, sx = W / 2 - sw / 2;
      c.fillStyle = '#b9c1d6'; c.fillRect(sx, 0, sw, Hc);
      c.fillStyle = '#1d2a5a'; c.font = `700 ${sw * 0.5}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const step = sw * 0.62;
      for (let y = Hc * 0.12; y < Hc * 0.92; y += step) c.fillRect(W / 2 - sw * 0.17, y - sw * 0.04, sw * 0.34, sw * 0.08);
      // le scritte lungo l'altezza, dalla parte che guarda avanti (u = 0 e u = 1)
      const txt = (x) => {
        c.save(); c.translate(x, Hc * 0.52); c.rotate(-Math.PI / 2);
        c.fillStyle = '#eef1f8'; c.textAlign = 'center'; c.textBaseline = 'middle';
        const fs = Math.min(W * 0.075, Hc * 0.1);
        c.font = `700 ${fs}px ${FONT}`; c.fillText(`${C}µF`, 0, -fs * 0.62);
        c.font = `600 ${fs * 0.78}px ${FONT}`; c.fillText(`${VRATED}V   105°C`, 0, fs * 0.5);
        c.restore();
      };
      txt(0); txt(W);
      // il bordo superiore e quello inferiore ripiegati: un filo più chiaro
      c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(0, 0, W, Hc * 0.035); c.fillRect(0, Hc * 0.965, W, Hc * 0.035);
    }, { aniso: 8 });
  }

  // ───────────────────────────── cavi ─────────────────────────────
  layout() {
    const put = (obj, [x, z, r]) => { obj.position.set(x, 0, z); obj.rotation.y = r; };
    put(this.supply, LAYOUT.supply); put(this.amm.g, LAYOUT.amm); put(this.volt.g, LAYOUT.volt); put(this.watch, LAYOUT.watch);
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
  /** Un cavo fra i morsetti a e b ({p, d}), appoggiato per terra. plugB: spina a banana anche in b. */
  cable(a, b, color, side = 1, stackA = 0, stackB = 0, plugB = true, R = 0.0024, reach = 0.024, droop = 0.72) {
    const pa = a.p.clone().addScaledVector(a.d, 0.019 * stackA), pb = b.p.clone().addScaledVector(b.d, plugB ? 0.019 * stackB : -0.004);
    const a1 = pa.clone().addScaledVector(a.d, 0.024), b1 = pb.clone().addScaledVector(b.d, reach);
    const span = V3(b1.x - a1.x, 0, b1.z - a1.z), len = span.length(), nrm = V3(-span.z, 0, span.x).normalize();
    const mid = a1.clone().lerp(b1, 0.5).addScaledVector(nrm, side * Math.min(0.06, 0.12 * len)); mid.y = 0;
    const bend = (p1, toward, k) => {
      const h = V3(toward.x - p1.x, 0, toward.z - p1.z), L = h.length();
      return p1.clone().addScaledVector(h, Math.min(0.03, 0.4 * L) / Math.max(1e-6, L)).setY(p1.y * k);
    };
    const ba = bend(a1, mid, 0.72), bb = bend(b1, mid, droop);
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
    const out = []; for (let i = 0; i <= 80; i++) out.push(curve.getPoint(i / 80));
    return out;
  }
  /** Tutti i cavi: l'alimentatore ai morsetti della piastra, gli strumenti con le mini pinze sugli anelli. */
  wireUp() {
    for (const m of [...this.cables.children]) { this.cables.remove(m); m.geometry.dispose(); }
    const T = this.T;
    this.bb.updateMatrixWorld(true);
    const tail = (k) => ({ p: k.tail.p.clone().applyMatrix4(k.g.matrixWorld), d: k.tail.d.clone().transformDirection(k.g.matrixWorld).normalize() });
    const out = {};
    out.toPost = this.cable(T.plus, T.postP, 'red', -1);
    out.fromPost = this.cable(T.postN, T.minus, 'black', -1);
    out.toAmm = this.cable(T.aIn, tail(this.clips.aP), 'red', 1, 0, 0, false, 0.0012, 0.008, 0.3).reverse();
    out.fromAmm = this.cable(T.aCom, tail(this.clips.aN), 'black', -1, 0, 0, false, 0.0012, 0.008, 0.3);
    this.cable(T.vIn, tail(this.clips.vP), 'red', 1, 0, 0, false, 0.0012, 0.008, 0.3);
    this.cable(T.vCom, tail(this.clips.vN), 'black', -1, 0, 0, false, 0.0012, 0.008, 0.3);
    return out;
  }

  // ───────────────────────────── la corrente ─────────────────────────────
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
  toWorld(p) { return V3(p.x + KIT.x, p.y + BB_Y, p.z + KIT.z); }
  anchors() {
    const w = (obj, x, y, z) => V3(x, y, z).applyMatrix4(obj.matrixWorld);
    return {
      supply: w(this.supply, 0, 0.13, 0), amm: w(this.amm.inner, 0, 0.1, 0), volt: w(this.volt.inner, 0, 0.1, 0), watch: w(this.watch, 0, 0.02, 0),
      board: V3(KIT.x + 0.05, BB_Y + 0.004, KIT.z + BOARD_D / 2 + 0.004),
    };
  }
}
