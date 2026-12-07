// rig.js — il generatore in 3D, appoggiato sul banco.
// La base con l'interruttore, la manopola della velocità e la spia; la colonna di plexiglas con dentro la cinghia di
// lattice tesa fra due rulli e i due pettini; la cupola di alluminio (con lo spaccato per vedere dentro). Accanto, la sfera
// di scarica su un'asta, collegata a terra. Sulla cupola, a scelta: le strisce di carta velina, la pila di piattini, la
// punta con la candela. Le cariche sono segni + e − che guardano la telecamera; le scintille, linee spezzate luminose.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { Spark } from '../../../shared/js/spark.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { SHAFT_PX } from '../../../shared/js/arrow.js';
import { BASE, COL, BELT, BALL, PLATE, STRIPS, POINT, domeY } from './physics.js';

const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 24, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const Y = V3(0, 1, 0);

/** Mezza apertura dello spicchio tolto alla cupola nello spaccato, attorno a +z. */
export const CUT = Math.PI / 3.2;
export const GROUND_SOCKET = [BASE.w / 2 - 0.032, BASE.h + 0.002, BASE.d / 2 - 0.035];
/** Dove sta la sfera di scarica: d è la distanza fra le superfici. */
export const ballX = (R, d) => R + d + BALL.a;
/** La punta e la fiamma della candela, per un dato raggio della cupola. */
export function pointSpots(R) {
  const yc = domeY(R), u = POINT.dir, tip = [u[0] * (R + POINT.len), yc + u[1] * (R + POINT.len), 0];
  const flame = [tip[0] + u[0] * 0.042, tip[1] + u[1] * 0.042 - 0.004, 0];
  return { tip, flame, base: [u[0] * R, yc + u[1] * R, 0] };
}

function signTexture(s) {
  return canvasTexture(64, 64, (g) => {
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(32, 32, 31, 0, Math.PI * 2); g.fill();
    g.fillStyle = s > 0 ? '#d8342a' : '#2c67dc'; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(17, 29, 30, 7); if (s > 0) g.fillRect(29, 17, 7, 30);
  }, { aniso: 1 });
}
/** Un alone tondo (per l'effetto corona). */
function glowTexture(rgb) {
  return canvasTexture(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, `rgba(${rgb},1)`); grd.addColorStop(0.25, `rgba(${rgb},0.55)`); grd.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  }, { aniso: 1 });
}
/** La cinghia di lattice: color miele, con la giunta incollata, per vederla scorrere. */
function beltTexture() {
  return canvasTexture(64, 512, (g, W, H) => {
    g.fillStyle = '#c99a5e'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '90,56,24' : '245,220,170'},0.16)`; g.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5); }
    g.fillStyle = 'rgba(120,76,36,0.55)'; g.fillRect(0, 120, W, 10);
    g.fillStyle = 'rgba(255,240,210,0.35)'; g.fillRect(0, 131, W, 3);
    for (const y of [300, 420]) { g.fillStyle = 'rgba(110,70,30,0.22)'; g.fillRect(0, y, W, 4); }
  }, { repeat: true, aniso: 8 });
}
/** Il triangolo giallo dell'alta tensione e la scritta sul pannello. */
function panelTexture() {
  return canvasTexture(512, 160, (g, W, H) => {
    g.fillStyle = '#2b3442'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#f2c230'; g.beginPath(); g.moveTo(440, 30); g.lineTo(486, 112); g.lineTo(394, 112); g.closePath(); g.fill();
    g.strokeStyle = '#17181b'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#17181b'; g.beginPath(); g.moveTo(446, 52); g.lineTo(430, 80); g.lineTo(442, 80); g.lineTo(434, 104); g.lineTo(454, 72); g.lineTo(442, 72); g.closePath(); g.fill();
    g.fillStyle = '#c8cdd4'; g.font = `600 26px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('0', 262, 134); g.fillText('I', 312, 134);
    g.font = `500 20px ${FONT}`; g.fillStyle = '#9aa3ae'; g.fillText('VELOCITÀ', 115, 26); g.fillText('MOTORE', 287, 26);
    for (let i = 0; i <= 6; i++) { const a = -2.2 + (i / 6) * 4.4; g.fillRect(115 + 46 * Math.sin(a) - 2, 80 - 46 * Math.cos(a) - 2, 4, 4); }
  }, { aniso: 8 });
}
function earthTexture() {
  return canvasTexture(128, 96, (c) => {
    c.fillStyle = '#e9e7e2'; c.fillRect(0, 0, 128, 96); c.strokeStyle = '#2a2f36'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(64, 14); c.lineTo(64, 44); c.moveTo(36, 44); c.lineTo(92, 44); c.moveTo(46, 60); c.lineTo(82, 60); c.moveTo(56, 76); c.lineTo(72, 76); c.stroke();
  });
}

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'van-de-graaff';
    const std = (o) => new THREE.MeshStandardMaterial(o), two = THREE.DoubleSide;
    const clear = (o = {}) => new THREE.MeshPhysicalMaterial({ color: '#eef7f8', roughness: 0.03, transparent: true, opacity: 0.2, depthWrite: false, clearcoat: 1, envMapIntensity: 1.7, side: two, ...o });
    this.M = {
      alu: std({ color: '#dfe2e6', metalness: 1, roughness: 0.12 }), aluIn: std({ color: '#b9bec5', metalness: 1, roughness: 0.32, side: THREE.BackSide }),
      edge: std({ color: '#f4f6f8', metalness: 0.6, roughness: 0.25, emissive: '#7d838a', emissiveIntensity: 0.35 }),
      brass: std({ color: '#d4ad5c', metalness: 1, roughness: 0.22 }), chrome: std({ color: '#e4e5e6', metalness: 1, roughness: 0.14 }),
      nickel: std({ color: '#c9ccd0', metalness: 1, roughness: 0.26 }), iron: std({ color: '#2a2e35', metalness: 0.55, roughness: 0.45 }),
      steel: std({ color: '#b8bcc2', metalness: 1, roughness: 0.2 }),
      lacquer: std({ color: '#33475f', metalness: 0.35, roughness: 0.38 }), panel: std({ map: panelTexture(), roughness: 0.5 }),
      black: std({ color: '#17181b', metalness: 0.2, roughness: 0.5 }), plastic: std({ color: '#e9e7e2', roughness: 0.45 }),
      red: std({ color: '#c9301c', roughness: 0.4 }), earth: std({ color: '#3f8f3a', roughness: 0.45 }),
      wood: std({ color: '#8a5c34', roughness: 0.62 }), woodDark: std({ color: '#5e3d24', roughness: 0.6 }), rubber: std({ color: '#1d1e21', roughness: 0.8 }),
      teflon: std({ color: '#f1f0ea', roughness: 0.35 }), nylon: std({ color: '#e3d3ae', roughness: 0.4 }),
      acrylic: clear({ opacity: 0.2, color: '#eaf6fb' }),
      belt: std({ map: beltTexture(), roughness: 0.7, side: two }),
      lamp: std({ color: '#5a1410', emissive: '#ff3018', emissiveIntensity: 0, roughness: 0.3 }),
      pie: std({ color: '#d9dce0', metalness: 1, roughness: 0.3, side: two }),
      tissue: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.85, side: two, sheen: 0.4, sheenColor: '#ffffff', transparent: true, opacity: 0.94 }),
      wax: new THREE.MeshPhysicalMaterial({ color: '#f4efe4', roughness: 0.55, transmission: 0.15, thickness: 0.01 }),
      flame: new THREE.MeshBasicMaterial({ color: '#ffb547', transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }),
      flameCore: new THREE.MeshBasicMaterial({ color: '#fff4cf', transparent: true, opacity: 0.95, depthWrite: false }),
      flameBlue: new THREE.MeshBasicMaterial({ color: '#4a6dff', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }),
    };
    this.wires = {};
    this._base(); this._column(); this._ballStand(); this._signs(); this._arrows(); this._spark(); this._corona();
    this.acc = new THREE.Group(); this.group.add(this.acc);
  }
  _mesh(geo, mat, parent = this.group, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  _wire(key, pts, mat, r = 0.0018) {
    let w = this.wires[key];
    if (!w) { w = this.wires[key] = this._mesh(new THREE.BufferGeometry(), mat, this.group); w.userData.noOutline = true; }
    w.visible = !!pts;
    if (!pts) return;
    w.geometry.dispose();
    w.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 90, r, 8, false);
  }
  _makePlug(mat) {
    const g = new THREE.Group(); this.group.add(g);
    this._mesh(cyl(0.0019, 0.0019, 0.012, 14).translate(0, -0.006, 0), this.M.nickel, g);
    this._mesh(cyl(0.0046, 0.0036, 0.022, 20).translate(0, 0.011, 0), mat, g);
    this._mesh(cyl(0.0024, 0.0024, 0.006, 14).translate(0, 0.025, 0), mat, g);
    return g;
  }
  _placePlug(g, a, d) { g.position.set(...a); g.quaternion.setFromUnitVectors(Y, V3(...d).normalize()); g.visible = true; return V3(...a).addScaledVector(V3(...d).normalize(), 0.028); }

  // ───────────────────────── la base ─────────────────────────
  _base() {
    const B = BASE, g = new THREE.Group(); this.group.add(g); this.base = g;
    this._mesh(new RoundedBoxGeometry(B.w, B.h, B.d, 4, 0.012).translate(0, B.h / 2, 0), this.M.lacquer, g);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this._mesh(cyl(0.012, 0.014, 0.006, 20).translate(x * (B.w / 2 - 0.022), 0.003, z * (B.d / 2 - 0.022)), this.M.rubber, g);
    // il pannello davanti: la targhetta, la manopola della velocità, l'interruttore a bilanciere, la spia
    const zf = B.d / 2;
    this._mesh(new THREE.PlaneGeometry(0.2, 0.0625).translate(0, B.h * 0.5, zf + 0.0006), this.M.panel, g, false);
    this._mesh(cyl(0.012, 0.013, 0.012, 32).rotateX(Math.PI / 2).translate(-0.055, B.h * 0.5, zf + 0.006), this.M.black, g);
    this.knob = new THREE.Group(); this.knob.position.set(-0.055, B.h * 0.5, zf + 0.0125); g.add(this.knob);
    this._mesh(new THREE.BoxGeometry(0.0022, 0.009, 0.0012).translate(0, 0.006, 0), this.M.plastic, this.knob, false);
    this._mesh(new RoundedBoxGeometry(0.03, 0.02, 0.008, 2, 0.002).translate(0.012, B.h * 0.48, zf + 0.002), this.M.black, g);
    this.rocker = this._mesh(new RoundedBoxGeometry(0.024, 0.014, 0.006, 2, 0.002).translate(0, 0, 0.004), this.M.red, g);
    this.rocker.position.set(0.012, B.h * 0.48, zf + 0.003);
    this.lamp = this._mesh(new THREE.SphereGeometry(0.0048, 16, 12).translate(0.045, B.h * 0.48, zf + 0.001), this.M.lamp, g, false);
    this._mesh(cyl(0.0068, 0.0068, 0.003, 20).rotateX(Math.PI / 2).translate(0.045, B.h * 0.48, zf + 0.0008), this.M.chrome, g, false);
    // la boccola di terra sul piano
    this._mesh(cyl(0.0052, 0.0052, 0.004, 20).translate(GROUND_SOCKET[0], B.h + 0.002, GROUND_SOCKET[2]), this.M.earth, g);
    const lab = this._mesh(new THREE.PlaneGeometry(0.022, 0.0165).rotateX(-Math.PI / 2).translate(GROUND_SOCKET[0] - 0.022, B.h + 0.0006, GROUND_SOCKET[2]), new THREE.MeshStandardMaterial({ map: earthTexture(), roughness: 0.5 }), g, false);
    lab.userData.noAO = true;
  }
  setMotor(on, speed, dt, v) {
    this.rocker.rotation.x = on ? -0.22 : 0.22;
    this.M.lamp.emissiveIntensity = on ? 2.2 : 0;
    this.knob.rotation.z = 2.2 - ((speed - 2) / 8) * 4.4;
    if (v) this.beltTex.offset.y = (this.beltTex.offset.y - (dt * v * this.beltRep) / this.beltL + 10) % 1;
  }

  // ───────────────────────── la colonna, i rulli, la cinghia, i pettini ─────────────────────────
  _column() {
    const g = new THREE.Group(); this.group.add(g); this.colGroup = g;
    const c0 = BASE.h, c1 = COL.top, rB = BELT.r, w = BELT.w;
    // la flangia di ghisa e la colonna di plexiglas
    this._mesh(cyl(COL.r + 0.012, COL.r + 0.016, 0.012, 48).translate(0, c0 + 0.006, 0), this.M.iron, g);
    const col = this._mesh(cyl(COL.r, COL.r, c1 - c0 - 0.012, 56, true).translate(0, (c0 + 0.012 + c1) / 2, 0), this.M.acrylic, g, false);
    col.userData.noAO = true; col.renderOrder = 6; col.userData.noOutline = true; this.column = col;
    // il collare in cima, su cui poggia la cupola
    this._mesh(cyl(COL.r + 0.004, COL.r + 0.004, 0.01, 48, true).translate(0, c1 - 0.004, 0), this.M.nickel, g);
    this._mesh(new THREE.TorusGeometry(COL.open - 0.003, 0.004, 12, 64).rotateX(Math.PI / 2).translate(0, c1, 0), this.M.nickel, g);
    // la cinghia: un anello piatto attorno ai due rulli
    const y0 = BELT.y0, y1 = BELT.y1, L1 = y1 - y0, L = 2 * L1 + 2 * Math.PI * rB, N = 180;
    const pos = [], uv = [], idx = [];
    const at = (s) => {
      if (s < L1) return [y0 + s, rB, 0];
      s -= L1; if (s < Math.PI * rB) { const a = s / rB; return [y1 + rB * Math.sin(a), rB * Math.cos(a), a]; }
      s -= Math.PI * rB; if (s < L1) return [y1 - s, -rB, Math.PI];
      s -= L1; const a = Math.PI + s / rB; return [y0 + rB * Math.sin(a), rB * Math.cos(a), a];
    };
    this.beltRep = 2; this.beltL = L;
    for (let i = 0; i <= N; i++) {
      const s = (i / N) * L, [y, z] = at(s);
      for (const x of [-w / 2, w / 2]) { pos.push(x, y, z); uv.push(x > 0 ? 1 : 0, (s / L) * this.beltRep); }
      if (i < N) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bg.setIndex(idx); bg.computeVertexNormals();
    this.beltTex = this.M.belt.map;
    const belt = this._mesh(bg, this.M.belt, g, false); belt.userData.noAO = true;
    // i rulli: in basso quello del motore (teflon o nylon), in alto uno di metallo
    this.rollLow = this._mesh(cyl(rB - 0.0012, rB - 0.0012, w + 0.012, 32).rotateZ(Math.PI / 2).translate(0, y0, 0), this.M.teflon, g, false);
    this._mesh(cyl(rB - 0.0012, rB - 0.0012, w + 0.012, 32).rotateZ(Math.PI / 2).translate(0, y1, 0), this.M.nickel, g, false);
    for (const s of [-1, 1]) {
      this._mesh(cyl(0.0025, 0.0025, 0.02, 12).rotateZ(Math.PI / 2).translate(s * (w / 2 + 0.012), y0, 0), this.M.steel, g, false);
      this._mesh(new THREE.BoxGeometry(0.004, 0.03, 0.022).translate(s * (w / 2 + 0.019), y0 - 0.01, 0), this.M.nickel, g, false);
      this._mesh(cyl(0.0025, 0.0025, 0.02, 12).rotateZ(Math.PI / 2).translate(s * (w / 2 + 0.012), y1, 0), this.M.steel, g, false);
      this._mesh(new THREE.BoxGeometry(0.004, 0.05, 0.016).translate(s * (w / 2 + 0.019), y1 - 0.015, 0), this.M.nickel, g, false);
    }
    // i pettini: una barretta con le punte rivolte alla cinghia, davanti (dove la cinghia sale)
    const comb = (y) => {
      const c = new THREE.Group(); c.position.set(0, y, rB + 0.011); g.add(c);
      this._mesh(new THREE.BoxGeometry(w + 0.004, 0.006, 0.003), this.M.brass, c, false);
      for (let i = 0; i < 9; i++) this._mesh(cyl(0.0001, 0.0007, 0.007, 6).rotateX(-Math.PI / 2).translate(-w / 2 + 0.003 + (i * (w - 0.006)) / 8, 0, -0.005), this.M.brass, c, false);
      return c;
    };
    comb(y0); comb(y1);
    // dal pettino in basso un filo scende nella base (a terra); quello in alto è unito alla cupola con una lamina
    this._mesh(cyl(0.0008, 0.0008, y0 - c0, 8).translate(w / 2 + 0.002, (y0 + c0) / 2, rB + 0.011), this.M.earth, g, false);
    this.upperStrap = this._mesh(new THREE.BufferGeometry(), this.M.brass, g, false);
    this.topRollY = y1;
  }
  setRoller(kind) { this.rollLow.material = kind === 'nylon' ? this.M.nylon : this.M.teflon; }

  // ───────────────────────── la cupola ─────────────────────────
  /** Costruisce la cupola per il raggio R, intera e con lo spaccato. */
  setDome(R) {
    if (this._R === R) return;
    this._R = R;
    if (this.domeG) { this.group.remove(this.domeG); this.domeG.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    const yc = domeY(R), g = new THREE.Group(); g.position.y = yc; this.group.add(g); this.domeG = g;
    const open = Math.asin(COL.open / R), thL = Math.PI - open;
    // la sfera: SphereGeometry ha +z per phi = π/2; nello spaccato manca lo spicchio davanti
    const whole = new THREE.Group(), half = new THREE.Group(); g.add(whole, half);
    this.dome = this._mesh(new THREE.SphereGeometry(R, 112, 72, 0, Math.PI * 2, 0, thL), this.M.alu, whole);
    const ps = Math.PI / 2 + CUT, pl = 2 * Math.PI - 2 * CUT;
    this._mesh(new THREE.SphereGeometry(R, 96, 64, ps, pl, 0, thL), this.M.alu, half);
    this._mesh(new THREE.SphereGeometry(R - 0.0012, 96, 64, ps, pl, 0, thL), this.M.aluIn, half, false);
    // i bordi del taglio, appena più chiari
    for (const s of [-1, 1]) {
      const ph = Math.PI / 2 + s * CUT, pts = [];
      for (let i = 0; i <= 48; i++) { const th = (i / 48) * thL, r = R - 0.0006; pts.push(V3(-r * Math.cos(ph) * Math.sin(th), r * Math.cos(th), r * Math.sin(ph) * Math.sin(th))); }
      this._mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.001, 6, false), this.M.edge, half, false);
    }
    this.domeWhole = whole; this.domeHalf = half; half.visible = !!this._cut; whole.visible = !this._cut;
    // l'orlo arrotolato dell'apertura in basso
    this._mesh(new THREE.TorusGeometry(COL.open, 0.0035, 12, 64).rotateX(Math.PI / 2).translate(0, -R * Math.cos(open), 0), this.M.alu, g);
    // la lamina che porta la carica dal pettino in alto alla cupola: sale fino alla parete interna
    const w = BELT.w, z = BELT.r + 0.011, x = w / 2 + 0.004, yTop = yc + Math.sqrt(Math.max(0, R * R - x * x - z * z)) - 0.002;
    this.upperStrap.geometry.dispose();
    this.upperStrap.geometry = new THREE.BoxGeometry(0.004, yTop - this.topRollY, 0.0012).translate(x, (yTop + this.topRollY) / 2, z);
  }
  setCut(on) { this._cut = on; if (this.domeWhole) { this.domeWhole.visible = !on; this.domeHalf.visible = on; } }

  // ───────────────────────── la sfera di scarica ─────────────────────────
  _ballStand() {
    const g = new THREE.Group(); this.group.add(g); this.stand = g;
    this._mesh(new THREE.LatheGeometry([[0, 0], [0.055, 0], [0.057, 0.003], [0.055, 0.01], [0.03, 0.016], [0.012, 0.02], [0, 0.02]].map(([r, y]) => new THREE.Vector2(r, y)), 64), this.M.iron, g);
    this.standRod = this._mesh(new THREE.BufferGeometry(), this.M.brass, g);
    this.ball = this._mesh(new THREE.SphereGeometry(BALL.a, 48, 32), this.M.brass, g);
    // la boccola di terra sul piede
    this._mesh(cyl(0.0048, 0.0048, 0.006, 20).translate(-0.03, 0.017, 0.022), this.M.earth, g);
    this.standPlug = this._makePlug(this.M.earth); this.basePlug = this._makePlug(this.M.earth);
  }
  /** La sfera a terra in x (centro), all'altezza y; vis: se c'è. */
  setBall(x, y, vis) {
    this.stand.visible = vis; this.standPlug.visible = vis; this.basePlug.visible = vis;
    if (!vis) { this._wire('earth', null); this._ballKey = ''; return; }
    this.stand.position.set(x, 0, 0); this.ball.position.set(0, y, 0);
    const key = `${x.toFixed(4)}|${y.toFixed(4)}`;
    if (key === this._ballKey) return;
    this._ballKey = key;
    this.standRod.geometry.dispose();
    this.standRod.geometry = cyl(0.0042, 0.0042, y - 0.02, 20).translate(0, 0.02 + (y - 0.02) / 2, 0);
    const a = [x - 0.03, 0.02, 0.022], pa = this._placePlug(this.standPlug, a, [0, 1, 0]);
    const pb = this._placePlug(this.basePlug, GROUND_SOCKET, [0, 1, 0]);
    const m1 = pa.clone().add(V3(0, 0.012, 0.03)).setY(0.006), m2 = pb.clone().lerp(m1, 0.5).setY(0.006), m3 = V3(BASE.w / 2 + 0.03, 0.03, GROUND_SOCKET[2] + 0.04);
    this._wire('earth', [V3(...a), pa, pa.clone().add(V3(0, 0.012, 0.012)), m1, m2, m3, pb.clone().add(V3(0.01, 0.025, 0.01)), pb, V3(...GROUND_SOCKET)].filter((p, i, l) => !i || p.distanceTo(l[i - 1]) > 1e-4), this.M.earth, 0.0017);
  }

  // ───────────────────────── gli accessori sulla cupola ─────────────────────────
  /** kind: 'none' | 'hair' | 'plates' | 'point' */
  setAccessory(kind, R) {
    const key = `${kind}|${R}`;
    if (key === this._accKey) return;
    this._accKey = key;
    this.group.remove(this.acc); this.acc.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    this.acc = new THREE.Group(); this.group.add(this.acc);
    this.hair = null; this.plates = null; this.flameG = null;
    const yc = domeY(R), top = yc + R;
    if (kind === 'hair') {
      // il nastro adesivo in cima e le strisce: una sola geometria, aggiornata a ogni fotogramma
      this._mesh(new THREE.SphereGeometry(R + 0.0008, 48, 8, 0, Math.PI * 2, 0, 0.27).translate(0, yc, 0), new THREE.MeshPhysicalMaterial({ color: '#f3efe2', roughness: 0.3, transparent: true, opacity: 0.75, clearcoat: 1 }), this.acc, false).userData.noAO = true;
      const n = STRIPS.n, seg = 14, geo = new THREE.BufferGeometry(), cols = [], idx = [];
      const pal = ['#f0846c', '#f5c64e', '#6fb6e8', '#f0846c', '#9ad07a', '#f5c64e'].map((c) => new THREE.Color(c));
      for (let i = 0; i < n; i++) {
        const c = pal[i % pal.length];
        for (let j = 0; j <= seg; j++) { cols.push(c.r, c.g, c.b, c.r, c.g, c.b); if (j < seg) { const a = (i * (seg + 1) + j) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * (seg + 1) * 6), 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.setIndex(idx);
      const m = this._mesh(geo, this.M.tissue, this.acc, true); m.userData.noAO = true; m.frustumCulled = false;
      this.hair = { mesh: m, seg, R, yc, phase: Array.from({ length: n }, (_, i) => i * 1.7) };
      this.tips = [];
    } else if (kind === 'plates') {
      const r = PLATE.r, rb = PLATE.rb, h = PLATE.h;
      const prof = [[0.0001, 0], [rb, 0], [rb + 0.002, 0.0015], [r - 0.002, h - 0.0015], [r, h], [r + 0.003, h + 0.0008], [r + 0.0034, h + 0.0002]].map(([x, y]) => new THREE.Vector2(x, y));
      const geo = new THREE.LatheGeometry(prof, 72);
      this.plates = Array.from({ length: PLATE.n }, () => this._mesh(geo, this.M.pie, this.acc));
    } else if (kind === 'point') {
      const P = pointSpots(R), u = V3(...POINT.dir), q = new THREE.Quaternion().setFromUnitVectors(Y, u);
      // l'ago: una boccola avvitata sulla cupola e il filo d'acciaio appuntito
      const at = (k) => V3(...P.base).addScaledVector(u, k);
      this._mesh(cyl(0.0045, 0.0055, 0.012, 20).applyQuaternion(q).translate(...at(0.003).toArray()), this.M.nickel, this.acc);
      this._mesh(cyl(0.0012, 0.0012, POINT.len - 0.02, 12).applyQuaternion(q).translate(...at(0.009 + (POINT.len - 0.02) / 2).toArray()), this.M.steel, this.acc);
      this._mesh(cyl(0.00005, 0.0012, 0.012, 12).applyQuaternion(q).translate(...at(POINT.len - 0.006).toArray()), this.M.steel, this.acc);
      // la candela su un supporto di legno
      const f = P.flame, cTop = f[1] - 0.011, cH = 0.075, sTop = cTop - cH - 0.006;
      this._mesh(new RoundedBoxGeometry(0.056, sTop, 0.056, 3, 0.005).translate(f[0], sTop / 2, 0), this.M.woodDark, this.acc);
      this._mesh(new THREE.LatheGeometry([[0, 0], [0.026, 0], [0.027, 0.004], [0.016, 0.006], [0.015, 0.016], [0, 0.016]].map(([x, y]) => new THREE.Vector2(x, y)), 48).translate(f[0], sTop, 0), this.M.brass, this.acc);
      this._mesh(cyl(0.0105, 0.011, cH, 32).translate(f[0], cTop - cH / 2, 0), this.M.wax, this.acc);
      this._mesh(cyl(0.0006, 0.0007, 0.008, 6).translate(f[0], cTop + 0.003, 0), this.M.black, this.acc, false);
      const fg = new THREE.Group(); fg.position.set(f[0], cTop + 0.002, 0); this.acc.add(fg); this.flameG = fg;
      const tear = (s) => new THREE.LatheGeometry(Array.from({ length: 17 }, (_, i) => { const t = i / 16; return new THREE.Vector2(s * 0.0062 * Math.sin(Math.PI * Math.pow(t, 0.75)) * (1 - 0.35 * t), s * 0.034 * t); }), 24);
      const outer = this._mesh(tear(1), this.M.flame, fg, false), core = this._mesh(tear(0.55).translate(0, 0.002, 0), this.M.flameCore, fg, false), blue = this._mesh(new THREE.SphereGeometry(0.0042, 16, 10).scale(1, 0.7, 1).translate(0, 0.0025, 0), this.M.flameBlue, fg, false);
      for (const m of [outer, core, blue]) { m.userData.noAO = true; m.userData.noOutline = true; m.renderOrder = 9; }
      this.flameLight = new THREE.PointLight('#ffb35a', 0.25, 0.7, 2); this.flameLight.position.set(0, 0.02, 0); fg.add(this.flameLight);
      this.pointTip = P.tip;
    }
  }
  /** Le strisce: a = 0 posate sulla cupola, 1 dritte in fuori. t: tempo, per farle fremere. */
  setHair(strips, t) {
    const H = this.hair;
    if (!H) return;
    const pos = H.mesh.geometry.attributes.position, n = STRIPS.n, seg = H.seg, L = STRIPS.len, ds = L / seg, R = H.R + 0.0015, w = STRIPS.w / 2;
    this.tips.length = 0;
    for (let i = 0; i < n; i++) {
      const phi = (i / n) * Math.PI * 2 + 0.13, cp = Math.cos(phi), sp = Math.sin(phi), a = strips[i].a;
      // due giri di radici; dritte, le strisce si aprono a ventaglio, respinte l'una dall'altra
      const th0 = i % 2 ? STRIPS.th0 : STRIPS.th0 * 0.55, thr = (i % 2 ? 0.95 : 0.5) * a, ru = [Math.sin(th0) * cp, Math.cos(th0), Math.sin(th0) * sp];
      const n0 = [Math.sin(th0 + thr) * cp, Math.cos(th0 + thr), Math.sin(th0 + thr) * sp];
      const wob = a > 0.05 ? 0.06 * a * Math.sin(t * 7.3 + H.phase[i]) : 0;
      let p = [R * ru[0], H.yc + R * ru[1], R * ru[2]], th = th0;
      for (let j = 0; j <= seg; j++) {
        // la larghezza della striscia va lungo il parallelo
        const k = (i * (seg + 1) + j) * 2;
        pos.setXYZ(k, p[0] - sp * w, p[1], p[2] + cp * w); pos.setXYZ(k + 1, p[0] + sp * w, p[1], p[2] - cp * w);
        if (j === Math.round(seg * 0.7)) this.tips.push(p.slice());
        // direzione: lungo la sfera (o giù dritta, oltre l'equatore) mescolata con quella radiale
        const td = th < Math.PI / 2 ? [Math.cos(th) * cp, -Math.sin(th), Math.cos(th) * sp] : [0, -1, 0];
        const b = Math.min(1, a * (1 + 0.15 * j / seg)), d = [td[0] + (n0[0] - td[0]) * b, td[1] + (n0[1] - td[1]) * b + wob * (1 - b), td[2] + (n0[2] - td[2]) * b], l = Math.hypot(...d);
        for (let m = 0; m < 3; m++) p[m] += (d[m] / l) * ds;
        th += ds / R;
      }
    }
    pos.needsUpdate = true; H.mesh.geometry.computeVertexNormals(); H.mesh.geometry.computeBoundingSphere();
  }
  /** I piattini: plates dal motore fisico; top: la cima della cupola. */
  setPlates(plates, top) {
    if (!this.plates) return;
    plates.forEach((p, i) => {
      const m = this.plates[i];
      if (p.state === 'stack') { m.position.set(0, top + i * PLATE.dz, 0); m.rotation.set(0, i * 0.7, 0); }
      else if (p.state === 'fly') { m.position.set(...p.p); m.rotation.set(p.rot[0], p.rot[1], p.rot[2]); }
      else { m.position.set(p.p[0], p.p[1] - 0.003, p.p[2]); m.rotation.set(0, p.rest[1], 0); }
    });
  }
  /** La fiamma: k da 0 (dritta) a 1 (piegata dal vento elettrico). */
  setFlame(k, t, ambient) {
    if (!this.flameG) return;
    const f = 1 + 0.06 * Math.sin(t * 23) + 0.04 * Math.sin(t * 37 + 1);
    this.flameG.rotation.z = 1.15 * k + 0.03 * Math.sin(t * 11);
    this.flameG.scale.set(1 - 0.15 * k, f * (1 - 0.25 * k), 1 - 0.15 * k);
    this.flameLight.intensity = (0.12 + 0.5 * (1 - ambient)) * f;
  }

  // ───────────────────────── l'effetto corona ─────────────────────────
  _corona() {
    this.glowMat = new THREE.SpriteMaterial({ map: glowTexture('150,120,255'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.glows = Array.from({ length: 28 }, () => { const s = new THREE.Sprite(this.glowMat.clone()); s.visible = false; s.renderOrder = 25; s.userData.noOutline = true; s.userData.noAO = true; this.group.add(s); return s; });
    this.tipGlow = new THREE.Sprite(this.glowMat.clone()); this.tipGlow.visible = false; this.tipGlow.renderOrder = 25; this.tipGlow.userData.noAO = true; this.group.add(this.tipGlow);
  }
  /** kDome, kTip: da 0 a 1; dark: quanto è buio (le luci si vedono di più). */
  setCorona(R, kDome, kTip, t, dark) {
    const yc = domeY(R), boost = 0.25 + 0.75 * dark;
    this.glows.forEach((s, i) => {
      const fl = 0.5 + 0.5 * Math.sin(t * (17 + i * 3.1) + i * 2.3);
      s.visible = kDome > 0.02 && fl > 0.25;
      if (!s.visible) return;
      const y = 1 - ((2 * (i + 0.5)) / 28) * 0.8, r = Math.sqrt(1 - y * y), a = i * 2.39996;
      s.position.set(R * 1.01 * r * Math.cos(a), yc + R * 1.01 * y, R * 1.01 * r * Math.sin(a));
      s.material.opacity = Math.min(1, kDome) * fl * boost;
      s.scale.setScalar(0.022 + 0.022 * fl);
    });
    const s = this.tipGlow;
    s.visible = kTip > 0.02 && !!this.pointTip;
    if (s.visible) { s.position.set(...this.pointTip); s.material.opacity = Math.min(1, kTip) * (0.7 + 0.3 * Math.sin(t * 31)) * boost; s.scale.setScalar(0.014 + 0.016 * Math.min(1, kTip)); }
  }

  // ───────────────────────── i segni delle cariche ─────────────────────────
  _signs() {
    this.signMat = [1, -1].map((s) => new THREE.SpriteMaterial({ map: signTexture(s), depthWrite: false, transparent: true }));
    this.signPool = [];
    this.signGroup = new THREE.Group(); this.group.add(this.signGroup);
  }
  setSigns(list, camera, H, px = 13) {
    const tanH = Math.tan((camera.fov * Math.PI) / 360), cp = camera.position;
    while (this.signPool.length < list.length) {
      const sp = new THREE.Sprite(this.signMat[0]); sp.renderOrder = 20; sp.userData.noOutline = true; sp.userData.noAO = true;
      this.signGroup.add(sp); this.signPool.push(sp);
    }
    this.signPool.forEach((sp, i) => {
      const c = list[i];
      if (!c) { sp.visible = false; return; }
      sp.visible = true; sp.material = this.signMat[c.s > 0 ? 0 : 1];
      sp.position.set(c.x, c.y, c.z);
      const d = Math.hypot(c.x - cp.x, c.y - cp.y, c.z - cp.z), size = Math.max(c.min || 0.0045, ((2 * d * tanH) / H) * px);
      sp.scale.set(size, size, 1);
    });
  }

  // ───────────────────────── le frecce del campo ─────────────────────────
  _arrows() {
    this.arrowMax = 900;
    const mat = new LineMaterial({ linewidth: SHAFT_PX, vertexColors: true, transparent: true, opacity: 0.9 });
    this.shafts = new LineSegments2(new LineSegmentsGeometry(), mat); this.shafts.frustumCulled = false; this.shafts.userData.noOutline = true;
    const head = new THREE.ConeGeometry(0.5, 1, 14, 1).translate(0, -0.5, 0);
    this.heads = new THREE.InstancedMesh(head, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95 }), this.arrowMax);
    this.heads.count = 0; this.heads.frustumCulled = false; this.heads.userData.noOutline = true;
    this.group.add(this.shafts, this.heads);
    this._m4 = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._c = new THREE.Color();
  }
  setArrows(list) {
    const n = Math.min(list.length, this.arrowMax), pos = new Float32Array(n * 6), col = new Float32Array(n * 6);
    const lo = new THREE.Color('#8fa0b8'), hi = new THREE.Color('#1c2a40'), c = this._c, s = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = list[i], h = a.L * 0.32, w = h * 0.36 * 0.8;
      c.copy(lo).lerp(hi, a.k);
      const x0 = a.p[0] - (a.d[0] * a.L) / 2, y0 = a.p[1] - (a.d[1] * a.L) / 2, z0 = a.p[2] - (a.d[2] * a.L) / 2;
      pos.set([x0, y0, z0, x0 + a.d[0] * (a.L - h * 0.6), y0 + a.d[1] * (a.L - h * 0.6), z0 + a.d[2] * (a.L - h * 0.6)], i * 6);
      col.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
      d.set(...a.d); this._q.setFromUnitVectors(Y, d);
      this._m4.compose(s.set(x0 + a.d[0] * a.L, y0 + a.d[1] * a.L, z0 + a.d[2] * a.L), this._q, d.set(w, h * 0.8, w));
      this.heads.setMatrixAt(i, this._m4); this.heads.setColorAt(i, c);
    }
    this.heads.count = n;
    this.heads.instanceMatrix.needsUpdate = true; if (this.heads.instanceColor) this.heads.instanceColor.needsUpdate = true;
    const geo = this.shafts.geometry;
    if (n) { geo.setPositions(pos); geo.setColors(col); }
    this.shafts.visible = n > 0; this.heads.visible = n > 0;
  }

  // ───────────────────────── la scintilla ─────────────────────────
  _spark() { this.spark = new Spark(this.group, { light: 3 }); }
}
