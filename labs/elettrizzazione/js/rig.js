// rig.js — gli apparati in 3D, appoggiati sul pavimento.
// Da sinistra: il pendolino elettrico (una pallina di midollo grafitato appesa a un filo di seta), l'elettroscopio a
// foglie d'oro nel suo vaso di vetro, l'elettroscopio di Kolbe con la custodia di metallo e l'ago di alluminio, la
// lavagnetta con i pezzetti di carta. Davanti: la rastrelliera con le due bacchette, i due panni, la presa di terra con
// il filo giallo-verde e la pinza a coccodrillo. Le cariche sono segni + e − che guardano sempre la telecamera.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { RODS } from './physics.js';

const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 24, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const X = V3(1, 0, 0);

// ───────────────────────── la disposizione ─────────────────────────
export const LEAF = { x: -0.13, jar0: 0.012, jarR: 0.056, jarTop: 0.168, knob: 0.248, R: 0.014, hinge: 0.093, len: 0.046, w: 0.011 };
export const KOLBE = { x: 0.12, cy: 0.178, R: 0.072, D: 0.046, knob: 0.296, R2: 0.013, needle: 0.112 };
export const BALL = { x: -0.37, pivot: 0.31, thread: 0.17, a: 0.0035, m: 5e-6 };
export const BOARD = { x0: 0.27, x1: 0.47, z0: -0.07, z1: 0.09, y: 0.042 };
export const RACK = { x: -0.06, z: 0.2, y: 0.024 };
export const EARTH = { x: 0.0, z: -0.09 };
export const CLOTH = { silk: [-0.33, 0.004, 0.19], wool: [-0.47, 0.004, 0.17] };
export const layout = () => {
  // i pezzetti di carta: sparsi sulla lavagnetta, senza sovrapporsi troppo
  const bits = [], rnd = mulberry(7);
  for (let tries = 0; bits.length < 30 && tries < 4000; tries++) {
    const x = BOARD.x0 + 0.022 + rnd() * (BOARD.x1 - BOARD.x0 - 0.044), z = BOARD.z0 + 0.02 + rnd() * (BOARD.z1 - BOARD.z0 - 0.04), s = 0.0045 + rnd() * 0.004;
    if (bits.every(([a, b, c]) => Math.hypot(a - x, b - z) > (c + s) * 0.9)) bits.push([x, z, s, rnd() * Math.PI * 2]);
  }
  return {
    leaf: { top: [LEAF.x, LEAF.knob, 0], bot: [LEAF.x, LEAF.hinge - LEAF.len * 0.6, 0], R: LEAF.R },
    kolbe: { top: [KOLBE.x, KOLBE.knob, 0], bot: [KOLBE.x, KOLBE.cy, 0], R: KOLBE.R2 },
    pivot: [BALL.x, BALL.pivot, 0], thread: BALL.thread, ball: { x: BALL.x, y: BALL.pivot - BALL.thread, z: 0, a: BALL.a, m: BALL.m },
    board: { y: BOARD.y, x0: BOARD.x0, x1: BOARD.x1, z0: BOARD.z0, z1: BOARD.z1 }, bits,
  };
};
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function woodTexture(base, dark) {
  return canvasTexture(1024, 512, (g, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 110; i++) {
      const y = Math.random() * H;
      g.strokeStyle = `${dark} ${0.05 + Math.random() * 0.15})`; g.lineWidth = 0.6 + Math.random() * 2.4;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= W; x += 32) g.lineTo(x, y + 4 * Math.sin(x / 140 + i) + 2 * Math.sin(x / 31 + i * 3));
      g.stroke();
    }
  }, { repeat: true, aniso: 16 });
}
/** La trama di un tessuto: fili fitti per la seta, peli arruffati per la lana. */
function clothTexture(kind) {
  return canvasTexture(512, 512, (g, W, H) => {
    if (kind === 'silk') {
      g.fillStyle = '#efe7d8'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < W; i += 2) { g.fillStyle = `rgba(150,130,100,${0.05 + 0.05 * Math.random()})`; g.fillRect(i, 0, 1, H); g.fillRect(0, i, W, 1); }
    } else {
      g.fillStyle = '#8f2c25'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 9000; i++) {
        const x = Math.random() * W, y = Math.random() * H, a = Math.random() * Math.PI * 2, l = 3 + Math.random() * 7;
        g.strokeStyle = Math.random() < 0.5 ? 'rgba(60,12,10,0.35)' : 'rgba(200,90,80,0.22)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
    }
  }, { repeat: true, aniso: 8 });
}
/** La scala del Kolbe: un quadrante smaltato con le tacche da 0 a 90 gradi ai due lati dell'asse. */
function scaleTexture() {
  return canvasTexture(1024, 1024, (g, W) => {
    const c = W / 2;
    g.fillStyle = '#f1ede2'; g.fillRect(0, 0, W, W);
    g.strokeStyle = '#2a2f36'; g.fillStyle = '#2a2f36'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 3; g.beginPath(); g.arc(c, c, 400, Math.PI * 0.5 - Math.PI / 2, Math.PI * 0.5 + Math.PI / 2, false); g.stroke();
    for (let d = -90; d <= 90; d += 5) {
      const a = Math.PI / 2 + (d * Math.PI) / 180, big = d % 10 === 0, r1 = 400, r0 = big ? 368 : 382;
      // l'ago parte verso il basso: l'angolo si misura dalla verticale, in basso
      g.lineWidth = big ? 4 : 2;
      g.beginPath(); g.moveTo(c + r0 * Math.cos(a), c + r0 * Math.sin(a)); g.lineTo(c + r1 * Math.cos(a), c + r1 * Math.sin(a)); g.stroke();
      if (big && d % 30 === 0) { g.font = `600 40px ${FONT}`; g.fillText(String(Math.abs(d)), c + 330 * Math.cos(a), c + 330 * Math.sin(a)); }
    }
    for (let d = -90; d <= 90; d += 5) {
      const a = -Math.PI / 2 + (d * Math.PI) / 180, big = d % 10 === 0, r1 = 400, r0 = big ? 368 : 382;
      g.lineWidth = big ? 4 : 2;
      g.beginPath(); g.moveTo(c + r0 * Math.cos(a), c + r0 * Math.sin(a)); g.lineTo(c + r1 * Math.cos(a), c + r1 * Math.sin(a)); g.stroke();
    }
    g.beginPath(); g.arc(c, c, 400, -Math.PI, 0); g.stroke();
    g.font = `500 30px ${FONT}`; g.fillStyle = '#6a7079'; g.fillText('KOLBE', c, c + 200);
  }, { aniso: 8 });
}
/** Il segno di una carica: un dischetto rosso con il + o blu con il −, bordato di bianco. */
function signTexture(s) {
  return canvasTexture(64, 64, (g) => {
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(32, 32, 31, 0, Math.PI * 2); g.fill();
    g.fillStyle = s > 0 ? '#d8342a' : '#2c67dc'; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(17, 29, 30, 7); if (s > 0) g.fillRect(29, 17, 7, 30);
  }, { aniso: 1 });
}

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'elettrizzazione';
    const std = (o) => new THREE.MeshStandardMaterial(o), two = THREE.DoubleSide;
    const glass = (o = {}) => new THREE.MeshPhysicalMaterial({ color: '#eef7f8', roughness: 0.03, transparent: true, opacity: 0.16, depthWrite: false, clearcoat: 1, envMapIntensity: 1.7, side: two, ...o });
    this.M = {
      brass: std({ color: '#d4ad5c', metalness: 1, roughness: 0.22 }), chrome: std({ color: '#e4e5e6', metalness: 1, roughness: 0.14 }),
      nickel: std({ color: '#c9ccd0', metalness: 1, roughness: 0.26 }), iron: std({ color: '#2a2e35', metalness: 0.55, roughness: 0.45 }),
      lacquer: std({ color: '#23262b', metalness: 0.5, roughness: 0.32, side: two }), ebonite: new THREE.MeshPhysicalMaterial({ color: '#141416', roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
      amber: new THREE.MeshPhysicalMaterial({ color: '#c46a12', roughness: 0.2, clearcoat: 1, transparent: true, opacity: 0.88 }),
      gold: std({ color: '#f0c255', metalness: 1, roughness: 0.32, side: two }), alu: std({ color: '#d8dbe0', metalness: 1, roughness: 0.3, side: two }),
      graphite: std({ color: '#55585e', metalness: 0.45, roughness: 0.42 }), thread: std({ color: '#f3efe6', roughness: 0.7 }),
      paper: std({ color: '#f4f2ec', roughness: 0.85, side: two }), slate: std({ color: '#2b3036', roughness: 0.78 }),
      wood: std({ map: woodTexture('#8a5c34', 'rgba(52, 30, 12,'), roughness: 0.62 }), oak: std({ map: woodTexture('#c49a66', 'rgba(110, 66, 26,'), roughness: 0.6 }),
      plastic: std({ color: '#e9e7e2', roughness: 0.45 }), black: std({ color: '#17181b', metalness: 0.2, roughness: 0.5 }),
      red: std({ color: '#c9301c', roughness: 0.4 }), earth: std({ color: '#3f8f3a', roughness: 0.45 }), yellow: std({ color: '#e2c22a', roughness: 0.45 }),
      pvc: new THREE.MeshPhysicalMaterial({ color: '#2d2f34', roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
      rodGlass: glass({ color: '#d9efe6', opacity: 0.34, roughness: 0.02, envMapIntensity: 2.2 }),
      glass: glass(),
      silk: new THREE.MeshPhysicalMaterial({ map: clothTexture('silk'), roughness: 0.55, sheen: 1, sheenColor: '#fff6e6', sheenRoughness: 0.35, side: two }),
      wool: new THREE.MeshPhysicalMaterial({ map: clothTexture('wool'), roughness: 1, sheen: 0.8, sheenColor: '#d07068', sheenRoughness: 0.9, side: two }),
    };
    this._pendolino(); this._leaf(); this._kolbe(); this._paper(); this._rods(); this._cloths(); this._earth(); this._signs();
  }
  _mesh(geo, mat, parent = this.group, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  /** Una sbarretta (cilindro) da a a b. */
  _bar(a, b, r, mat, parent = this.group) {
    const d = b.clone().sub(a), m = this._mesh(cyl(r, r, d.length(), 14), mat, parent);
    m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
    return m;
  }

  // ───────────────────────── il pendolino ─────────────────────────
  _pendolino() {
    const g = new THREE.Group(); this.group.add(g);
    const px = BALL.x - 0.085;
    this._mesh(new RoundedBoxGeometry(0.12, 0.014, 0.075, 3, 0.004).translate(BALL.x - 0.055, 0.007, 0), this.M.wood, g);
    this._mesh(cyl(0.0045, 0.0045, BALL.pivot + 0.012 - 0.014, 20).translate(px, (BALL.pivot + 0.012 + 0.014) / 2, 0), this.M.brass, g);
    this._mesh(cyl(0.0035, 0.0035, 0.095, 16).rotateZ(Math.PI / 2).translate(px + 0.0475, BALL.pivot + 0.008, 0), this.M.brass, g);
    this._mesh(new THREE.SphereGeometry(0.006, 20, 14).translate(px, BALL.pivot + 0.012, 0), this.M.brass, g);
    this._mesh(new THREE.TorusGeometry(0.0028, 0.0007, 8, 20).translate(BALL.x, BALL.pivot + 0.0035, 0), this.M.brass, g, false);
    this.ball = this._mesh(new THREE.SphereGeometry(BALL.a, 28, 20), this.M.graphite, g);
    this.thread = this._mesh(cyl(0.00028, 0.00028, 1, 6), this.M.thread, g, false);
    this.pendolino = g;
  }
  setBall(p) {
    this.ball.position.set(p[0], p[1], p[2]);
    const a = V3(BALL.x, BALL.pivot + 0.002, 0), b = V3(p[0], p[1] + BALL.a * 0.9, p[2]), d = b.clone().sub(a);
    this.thread.position.copy(a).addScaledVector(d, 0.5); this.thread.scale.set(1, d.length(), 1);
    this.thread.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
  }

  // ───────────────────────── l'elettroscopio a foglie ─────────────────────────
  _leaf() {
    const g = new THREE.Group(); g.position.x = LEAF.x; this.group.add(g);
    const L = LEAF;
    // la base di legno tornito, il vaso di vetro con la spalla, la ghiera d'ottone, il tappo di ebanite
    this._mesh(new THREE.LatheGeometry([[0, 0], [0.068, 0], [0.07, 0.003], [0.07, 0.009], [0.066, 0.012], [0, 0.012]].map(([r, y]) => new THREE.Vector2(r, y)), 64), this.M.wood, g);
    const jar = this._mesh(new THREE.LatheGeometry([[L.jarR, L.jar0], [L.jarR, 0.138], [L.jarR - 0.006, 0.152], [0.034, 0.162], [0.024, 0.165], [0.023, L.jarTop]].map(([r, y]) => new THREE.Vector2(r, y)), 72), this.M.glass, g, false);
    jar.userData.noAO = true; jar.renderOrder = 6; jar.userData.noOutline = true;
    this._mesh(new THREE.TorusGeometry(L.jarR + 0.0008, 0.0018, 10, 64).rotateX(Math.PI / 2).translate(0, L.jar0 + 0.0015, 0), this.M.brass, g, false);
    this._mesh(cyl(0.0255, 0.0255, 0.008, 40).translate(0, L.jarTop - 0.002, 0), this.M.brass, g);
    this._mesh(cyl(0.019, 0.021, 0.02, 40).translate(0, L.jarTop + 0.009, 0), this.M.ebonite, g);
    // l'asta d'ottone, la sfera in cima, la piastrina che regge le foglie
    this._mesh(cyl(0.0028, 0.0028, L.knob - L.hinge, 16).translate(0, (L.knob + L.hinge) / 2, 0), this.M.brass, g);
    this._mesh(new THREE.SphereGeometry(L.R, 40, 28).translate(0, L.knob, 0), this.M.brass, g);
    this._mesh(new THREE.BoxGeometry(0.009, 0.012, 0.0022).translate(0, L.hinge + 0.002, 0), this.M.brass, g, false);
    // due foglie d'oro, appena increspate
    const leafGeo = () => {
      const geo = new THREE.PlaneGeometry(L.w, L.len, 6, 24).translate(0, -L.len / 2, 0), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.0007 * Math.sin(y * 260 + x * 300) + 0.0004 * Math.sin(y * 610)); }
      geo.computeVertexNormals();
      return geo;
    };
    this.leaves = [-1, 1].map((s) => {
      const piv = new THREE.Group(); piv.position.set(s * 0.0012, L.hinge, 0.0015 * s); g.add(piv);
      this._mesh(leafGeo(), this.M.gold, piv, false);
      piv.userData.s = s;
      return piv;
    });
    this.leafScope = g;
  }
  setLeaves(th) { for (const p of this.leaves) p.rotation.z = p.userData.s * th; }

  // ───────────────────────── l'elettroscopio di Kolbe ─────────────────────────
  _kolbe() {
    const K = KOLBE, g = new THREE.Group(); g.position.x = K.x; this.group.add(g);
    this._mesh(new THREE.LatheGeometry([[0, 0], [0.058, 0], [0.06, 0.003], [0.058, 0.008], [0.03, 0.012], [0.01, 0.016], [0, 0.016]].map(([r, y]) => new THREE.Vector2(r, y)), 64), this.M.iron, g);
    this._mesh(cyl(0.0065, 0.0075, K.cy - K.R - 0.012, 20).translate(0, (K.cy - K.R + 0.012) / 2 + 0.002, 0), this.M.nickel, g);
    // la custodia: un tamburo di lamiera verniciata, il vetro davanti, il quadrante dietro
    this._mesh(cyl(K.R, K.R, K.D, 72, true).rotateX(Math.PI / 2).translate(0, K.cy, 0), this.M.lacquer, g);
    for (const s of [-1, 1]) this._mesh(new THREE.TorusGeometry(K.R, 0.0028, 10, 72).translate(0, K.cy, (s * K.D) / 2), this.M.nickel, g, false);
    this._mesh(new THREE.CircleGeometry(K.R, 72).translate(0, K.cy, -K.D / 2 + 0.001), new THREE.MeshStandardMaterial({ map: scaleTexture(), roughness: 0.55 }), g, false);
    const front = this._mesh(new THREE.CircleGeometry(K.R, 72).translate(0, K.cy, K.D / 2), this.M.glass, g, false);
    front.userData.noAO = true; front.renderOrder = 6; front.userData.noOutline = true;
    // il tappo d'ambra che isola l'asta dalla custodia; l'asta, la sfera
    const top = K.cy + K.R;
    this._mesh(cyl(0.014, 0.014, 0.006, 32).translate(0, top + 0.001, 0), this.M.nickel, g);
    this._mesh(cyl(0.0105, 0.012, 0.024, 32).translate(0, top + 0.016, 0), this.M.amber, g);
    this._mesh(cyl(0.0028, 0.0028, K.knob - top, 16).translate(0, (K.knob + top) / 2, 0), this.M.brass, g);
    this._mesh(new THREE.SphereGeometry(K.R2, 40, 28).translate(0, K.knob, 0), this.M.brass, g);
    // dentro: la lamina fissa e l'ago di alluminio, imperniato poco sopra il suo baricentro
    this._mesh(new THREE.BoxGeometry(0.006, top - (K.cy - 0.06), 0.0016).translate(0, (top + K.cy - 0.06) / 2, -0.002), this.M.brass, g, false);
    this._mesh(cyl(0.0012, 0.0012, 0.012, 10).rotateX(Math.PI / 2).translate(0, K.cy, 0.004), this.M.chrome, g, false);
    const sh = new THREE.Shape(), n = K.needle / 2;
    sh.moveTo(0, n); sh.lineTo(0.0022, n - 0.008); sh.lineTo(0.0022, -n + 0.008); sh.lineTo(0, -n); sh.lineTo(-0.0022, -n + 0.008); sh.lineTo(-0.0022, n - 0.008); sh.closePath();
    this.needle = new THREE.Group(); this.needle.position.set(0, K.cy, 0.006); g.add(this.needle);
    this._mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.0006, bevelEnabled: false }).translate(0, -0.006, 0), this.M.alu, this.needle, false);
    this.kolbeScope = g;
  }
  setNeedle(th) { this.needle.rotation.z = th; }

  // ───────────────────────── la carta ─────────────────────────
  _paper() {
    const B = BOARD, rnd = mulberry(11);
    // un blocchetto di legno (isolante) con sopra un cartoncino nero: la carta sta lontana dal piano del banco
    this._mesh(new RoundedBoxGeometry(B.x1 - B.x0, B.y - 0.0015, B.z1 - B.z0, 3, 0.003).translate((B.x0 + B.x1) / 2, (B.y - 0.0015) / 2, (B.z0 + B.z1) / 2), this.M.oak, this.group);
    this._mesh(new THREE.BoxGeometry(B.x1 - B.x0 - 0.008, 0.0015, B.z1 - B.z0 - 0.008).translate((B.x0 + B.x1) / 2, B.y - 0.00075, (B.z0 + B.z1) / 2), this.M.slate, this.group);
    this.bits = layout().bits.map(([, , s]) => {
      // un pezzetto strappato: un poligono irregolare
      const sh = new THREE.Shape(), n = 7;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, r = s * (0.45 + 0.35 * rnd()); if (i) sh.lineTo(r * Math.cos(a), r * Math.sin(a)); else sh.moveTo(r * Math.cos(a), r * Math.sin(a)); }
      const m = this._mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), this.M.paper, this.group);
      m.castShadow = true;
      return m;
    });
  }
  setBits(list) {
    list.forEach((b, i) => {
      const m = this.bits[i]; m.position.set(b.p[0], b.p[1] + (b.mode === 'rest' ? Math.sin(Math.abs(b.tilt)) * b.size * 0.4 : 0), b.p[2]);
      m.rotation.set(b.tilt * Math.cos(b.seed * 3), b.rot + b.ang, b.tilt * Math.sin(b.seed * 3), 'YXZ');
    });
  }

  // ───────────────────────── le bacchette ─────────────────────────
  _rods() {
    // la rastrelliera: due cavalletti di legno con la sella a V
    for (const x of [RACK.x - 0.09, RACK.x + 0.09]) {
      this._mesh(new RoundedBoxGeometry(0.018, 0.016, 0.07, 2, 0.003).translate(x, 0.008, RACK.z), this.M.oak, this.group);
    }
    this.rods = {};
    for (const k of ['glass', 'pvc']) {
      const R = RODS[k], g = new THREE.Group(); this.group.add(g);
      const m = this._mesh(new THREE.CapsuleGeometry(R.r, R.L - 2 * R.r, 8, 32).rotateZ(-Math.PI / 2).translate(R.L / 2 - R.r, 0, 0), k === 'glass' ? this.M.rodGlass : this.M.pvc, g);
      if (k === 'glass') { m.userData.noAO = true; m.renderOrder = 7; m.castShadow = true; }
      // la metà strofinata appena più opaca: si vede dove passa il panno
      this.rods[k] = { g, mesh: m, R };
    }
  }
  /** pose: { tip: [x,y,z], dir: [x,y,z] } con dir dalla punta verso l'impugnatura */
  setRod(k, pose) {
    const r = this.rods[k];
    r.g.position.set(...pose.tip);
    r.g.quaternion.setFromUnitVectors(X, V3(...pose.dir).normalize());
  }
  /** Dove sta ogni bacchetta sulla rastrelliera. */
  static restPose(k) { return { tip: [RACK.x - 0.15, RACK.y - (k === 'glass' ? 0.0065 : 0.0055), RACK.z + (k === 'glass' ? -0.016 : 0.016)], dir: [1, 0, 0] }; }

  // ───────────────────────── i panni ─────────────────────────
  _cloths() {
    this.cloths = {};
    for (const k of ['silk', 'wool']) {
      const mat = this.M[k], w = k === 'silk' ? 0.14 : 0.12, d = k === 'silk' ? 0.1 : 0.095, th = k === 'silk' ? 0.004 : 0.007;
      // steso sul pavimento, con qualche piega morbida
      const flat = new THREE.PlaneGeometry(w, d, 48, 40).rotateX(-Math.PI / 2), p = flat.attributes.position, a = k === 'silk' ? 1 : 1.7;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), e = Math.min(1, (Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z)) / 0.012));
        p.setY(i, th + e * a * (0.0035 * Math.sin(x * 55 + z * 18) ** 2 + 0.0022 * Math.sin(z * 90 - x * 30)) - (1 - e) * th * 0.8);
      }
      flat.computeVertexNormals();
      const gf = this._mesh(flat, mat, this.group);
      gf.position.set(...CLOTH[k]); gf.rotation.y = k === 'silk' ? 0.25 : -0.35;
      // avvolto sulla bacchetta, mentre strofina
      const sl = new THREE.CylinderGeometry(1, 1, 0.07, 48, 16, true).rotateZ(-Math.PI / 2), q = sl.attributes.position;
      for (let i = 0; i < q.count; i++) {
        const x = q.getX(i), y = q.getY(i), z = q.getZ(i), ang = Math.atan2(z, y), r = 0.0165 + 0.0035 * Math.sin(ang * 5 + x * 120) ** 2 + 0.0015 * Math.sin(ang * 13) - 0.004 * (Math.abs(x) / 0.035) ** 4;
        q.setXYZ(i, x, Math.cos(ang) * r, Math.sin(ang) * r);
      }
      sl.computeVertexNormals();
      const wrap = new THREE.Group(); this.group.add(wrap); wrap.visible = false;
      this._mesh(sl, mat, wrap);
      // la parte che pende sotto la mano
      const tail = new THREE.PlaneGeometry(0.06, 0.07, 12, 14).translate(0, -0.035, 0), t = tail.attributes.position;
      for (let i = 0; i < t.count; i++) { const x = t.getX(i), y = t.getY(i); t.setZ(i, 0.006 * Math.sin(x * 120) * (-y / 0.07) + 0.004 * Math.sin(y * 70)); }
      tail.computeVertexNormals();
      this._mesh(tail.translate(0, -0.014, 0.004), mat, wrap);
      this.cloths[k] = { flat: gf, wrap };
    }
  }
  /** Il panno a riposo sul pavimento, oppure avvolto intorno alla bacchetta nel punto at con direzione dir. */
  setCloth(k, at, dir) {
    const c = this.cloths[k];
    c.flat.visible = !at; c.wrap.visible = !!at;
    if (at) { c.wrap.position.set(...at); c.wrap.quaternion.setFromUnitVectors(X, V3(...dir).normalize()); }
  }
  clothPos(k) { const c = this.cloths[k]; return c.wrap.visible ? c.wrap.position.toArray() : CLOTH[k].slice(); }

  // ───────────────────────── la presa di terra ─────────────────────────
  _earth() {
    const E = EARTH, g = new THREE.Group(); g.position.set(E.x, 0, E.z); this.group.add(g);
    this._mesh(new RoundedBoxGeometry(0.05, 0.03, 0.04, 3, 0.005).translate(0, 0.015, 0), this.M.plastic, g);
    // il simbolo della terra sulla faccia davanti
    const tex = canvasTexture(128, 96, (c) => {
      c.fillStyle = '#e9e7e2'; c.fillRect(0, 0, 128, 96); c.strokeStyle = '#2a2f36'; c.lineWidth = 6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(64, 14); c.lineTo(64, 44); c.moveTo(36, 44); c.lineTo(92, 44); c.moveTo(46, 60); c.lineTo(82, 60); c.moveTo(56, 76); c.lineTo(72, 76); c.stroke();
    });
    this._mesh(new THREE.PlaneGeometry(0.03, 0.0225).translate(0, 0.015, 0.0201), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }), g, false);
    // la boccola in alto, con la spina a banana giallo-verde
    this._mesh(cyl(0.0042, 0.0042, 0.004, 20).translate(0, 0.032, 0), this.M.earth, g);
    this._mesh(cyl(0.0034, 0.0034, 0.022, 20).translate(0, 0.045, 0), this.M.earth, g);
    this._mesh(cyl(0.0042, 0.0034, 0.01, 20).translate(0, 0.06, 0), this.M.yellow, g);
    this.plug = V3(E.x, 0.065, E.z);
    // la pinza a coccodrillo, giallo-verde
    this.clip = this._makeClip();
    this.wire = this._mesh(new THREE.BufferGeometry(), this.M.earth, this.group);
    this._wireKey = '';
  }
  /** Le ganasce mordono nell'origine (il filo preso va lungo x locale), il corpo va lungo −y locale. */
  _makeClip() {
    const g = new THREE.Group(); this.group.add(g);
    g.userData.jaws = [];
    for (const s of [-1, 1]) {
      const j = new THREE.Group(); j.rotation.x = s * 0.05; j.userData.s = s; g.add(j); g.userData.jaws.push(j);
      this._mesh(new THREE.BoxGeometry(0.0042, 0.026, 0.0011).translate(0, -0.012, s * 0.0014), this.M.chrome, j);
      for (let k = 0; k < 6; k++) this._mesh(new THREE.BoxGeometry(0.0042, 0.0007, 0.0007).rotateX(Math.PI / 4).translate(0, -0.0008 - k * 0.0014, s * 0.0008), this.M.chrome, j, false);
    }
    this._mesh(cyl(0.0016, 0.0016, 0.0075, 12).rotateZ(Math.PI / 2).translate(0, -0.021, 0), this.M.chrome, g);
    this._mesh(cyl(0.0042, 0.0058, 0.032, 20).scale(1, 1, 0.8).translate(0, -0.036, 0), this.M.earth, g);
    this._mesh(new THREE.CylinderGeometry(0.0043, 0.0043, 0.006, 20).scale(1, 1, 0.8).translate(0, -0.026, 0), this.M.yellow, g, false);
    return g;
  }
  /** La pinza: sull'asta dell'elettroscopio key (morde l'asta in verticale), oppure appoggiata accanto alla presa. */
  setEarth(key) {
    if (this._wireKey === key) return;
    this._wireKey = key;
    const c = this.clip;
    c.rotation.set(0, 0, 0); c.quaternion.identity();
    if (key === 'leaf' || key === 'kolbe') {
      const x = key === 'leaf' ? LEAF.x : KOLBE.x, y = key === 'leaf' ? LEAF.jarTop + 0.045 : KOLBE.cy + KOLBE.R + 0.04;
      c.position.set(x, y, 0);
      // il filo preso è l'asta verticale: x locale in verticale, il corpo verso destra e un po' indietro
      c.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 1, 0), V3(-0.94, 0, 0.34), V3(0, 1, 0).cross(V3(-0.94, 0, 0.34))));
    } else {
      // appoggiata sul pavimento, accanto alla presa, con le ganasce verso sinistra
      c.position.set(EARTH.x + 0.03, 0.0048, EARTH.z + 0.045);
      c.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, 1), V3(-1, 0, 0), V3(0, 0, 1).cross(V3(-1, 0, 0))));
      c.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), 0.5));
    }
    // sull'asta le ganasce si aprono quanto basta per stringerla
    const on = key === 'leaf' || key === 'kolbe';
    for (const j of c.userData.jaws) { j.rotation.x = j.userData.s * (on ? 0.2 : 0.05); j.position.z = j.userData.s * (on ? 0.0016 : 0); }
    c.updateMatrixWorld();
    const tail = V3(0, -0.053, 0).applyMatrix4(c.matrixWorld), out = V3(0, -1, 0).transformDirection(c.matrixWorld);
    const a = this.plug, mid = a.clone().lerp(tail, 0.5);
    mid.y = Math.max(0.006, Math.min(a.y, tail.y) - 0.05 - 0.15 * a.distanceTo(tail));
    // il cavo esce dalla spina verso l'alto e piega subito verso la pinza
    const toward = tail.clone().sub(a).setY(0).normalize();
    const pts = [a.clone(), a.clone().add(V3(0, 0.009, 0)), a.clone().add(V3(0, 0.014, 0)).addScaledVector(toward, 0.022), mid, tail.clone().addScaledVector(out, 0.03), tail.clone().addScaledVector(out, 0.004)];
    if (!key || key === 'none') { pts[3].y = 0.004; pts.splice(4, 0, tail.clone().addScaledVector(out, 0.02).setY(0.004)); }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.wire.geometry.dispose();
    this.wire.geometry = new THREE.TubeGeometry(curve, 80, 0.0018, 8, false);
  }

  // ───────────────────────── i segni delle cariche ─────────────────────────
  _signs() {
    this.signMat = [1, -1].map((s) => new THREE.SpriteMaterial({ map: signTexture(s), depthWrite: false, transparent: true }));
    this.signPool = [];
    this.signGroup = new THREE.Group(); this.group.add(this.signGroup);
  }
  /** list: [{x, y, z, s}]; px: diametro sullo schermo; cam: la telecamera; H: l'altezza della vista in pixel. */
  setSigns(list, camera, H, px = 13) {
    const tanH = Math.tan((camera.fov * Math.PI) / 360), cp = camera.position;
    while (this.signPool.length < list.length) {
      const sp = new THREE.Sprite(this.signMat[0]); sp.renderOrder = 20; sp.userData.noOutline = true;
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
}
