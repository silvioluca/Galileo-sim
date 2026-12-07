// rig.js — la macchina di Wimshurst in 3D, appoggiata sul banco.
// Una basetta di legno; due montanti reggono l'asse dei dischi e l'albero della manovella. I due dischi di plexiglas
// portano i settori di alluminio sulle facce esterne; le due cinghie (una diritta, una incrociata) li fanno girare in
// versi opposti. Davanti e dietro, le barre neutralizzatrici con le spazzole; ai lati, i pettini a forcella sulle
// colonne isolanti, le aste di scarica che scorrono con le sfere dello spinterometro, e le due bottiglie di Leida.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Spark } from '../../../shared/js/spark.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { DISK, BARS, BALLS } from './physics.js';

const cyl = (r0, r1, h, seg = 24, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const Y = V3(0, 1, 0);

// ───────────────────────── dove stanno le cose ─────────────────────────
export const BASEB = { w: 0.58, h: 0.03, d: 0.3 };
export const POST_X = 0.205;                          // le colonne dei pettini
export const JAR = { x: 0.14, z: 0.105, r: 0.028, h: 0.11 };
export const CRANK = { y: 0.09, r: 0.05, z: 0.085 };
const zA = DISK.gap / 2 + DISK.t / 2, zB = -zA;       // i centri dei due dischi
const faceA = zA + DISK.t / 2 + 0.0002, faceB = zB - DISK.t / 2 - 0.0002;
export const FACE = { A: faceA, B: faceB };
/** Il centro di un settore (k) del disco, dato l'angolo del disco. */
export const sectorAt = (disk, ph, k, r = (DISK.r0 + DISK.r1) / 2) => { const a = ph + (k * 2 * Math.PI) / DISK.n; return [r * Math.cos(a), DISK.y + r * Math.sin(a), disk === 'A' ? faceA + 0.002 : faceB - 0.002]; };
/** Il centro della sfera dello spinterometro di un lato (−1 sinistra, +1 destra) per la distanza d fra le superfici. */
export const ballAt = (side, d) => [side * (d / 2 + BALLS.a), BALLS.y, 0];

function signTexture(s) {
  return canvasTexture(64, 64, (g) => {
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(32, 32, 31, 0, Math.PI * 2); g.fill();
    g.fillStyle = s > 0 ? '#d8342a' : '#2c67dc'; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(17, 29, 30, 7); if (s > 0) g.fillRect(29, 17, 7, 30);
  }, { aniso: 1 });
}
function glowTexture(rgb) {
  return canvasTexture(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, `rgba(${rgb},1)`); grd.addColorStop(0.25, `rgba(${rgb},0.55)`); grd.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  }, { aniso: 1 });
}
/** Il legno della basetta, con le venature. */
function woodTexture() {
  return canvasTexture(512, 256, (g, W, H) => {
    g.fillStyle = '#8a5a32'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      const y = Math.random() * H, a = 2 + Math.random() * 6;
      g.strokeStyle = `rgba(${Math.random() < 0.5 ? '60,34,16' : '170,118,70'},${0.12 + Math.random() * 0.18})`; g.lineWidth = 1 + Math.random() * 2.5;
      g.beginPath(); for (let x = 0; x <= W; x += 16) g.lineTo(x, y + a * Math.sin(x / (40 + i) + i)); g.stroke();
    }
  }, { aniso: 8 });
}

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'wimshurst';
    const std = (o) => new THREE.MeshStandardMaterial(o), two = THREE.DoubleSide;
    const clear = (o = {}) => new THREE.MeshPhysicalMaterial({ color: '#eef7f8', roughness: 0.04, transparent: true, opacity: 0.2, depthWrite: false, clearcoat: 1, envMapIntensity: 1.6, side: two, ...o });
    this.M = {
      brass: std({ color: '#d4ad5c', metalness: 1, roughness: 0.22 }), nickel: std({ color: '#c9ccd0', metalness: 1, roughness: 0.26 }),
      foil: std({ color: '#d9dde2', metalness: 1, roughness: 0.34, side: two }), chrome: std({ color: '#e4e5e6', metalness: 1, roughness: 0.14 }),
      wood: std({ map: woodTexture(), roughness: 0.55 }), woodDark: std({ color: '#5e3d24', roughness: 0.55 }),
      ebonite: new THREE.MeshPhysicalMaterial({ color: '#141416', roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
      belt: std({ color: '#6b3f22', roughness: 0.7 }), iron: std({ color: '#2a2e35', metalness: 0.55, roughness: 0.45 }),
      tinsel: std({ color: '#e9c766', metalness: 1, roughness: 0.3 }), wire: std({ color: '#d39a6a', metalness: 1, roughness: 0.32 }),
      disk: clear({ opacity: 0.24, color: '#e6f3f6' }), acrylic: clear({ opacity: 0.36, color: '#dff1f8', depthWrite: true }),
      glass: clear({ opacity: 0.2, color: '#e4f2ee' }),
    };
    this.wires = {};
    this._base(); this._disks(); this._drive(); this._bars(); this._terminals(); this._jars(); this._signs(); this._spark(); this._corona();
  }
  _mesh(geo, mat, parent = this.group, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  /** Un'asta da a a b (cilindro). */
  _rod(a, b, r, mat, parent = this.group, shadow = true) {
    const A = V3(...a), B = V3(...b), d = B.clone().sub(A), L = d.length();
    const m = this._mesh(cyl(r, r, L, 16), mat, parent, shadow);
    m.position.copy(A).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(Y, d.normalize());
    return m;
  }

  // ───────────────────────── la basetta e i montanti ─────────────────────────
  _base() {
    const B = BASEB;
    this._mesh(new RoundedBoxGeometry(B.w, B.h, B.d, 4, 0.006).translate(0, B.h / 2, 0), this.M.wood);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this._mesh(cyl(0.012, 0.014, 0.006, 20).translate(x * (B.w / 2 - 0.03), -0.003 + 0.003, z * (B.d / 2 - 0.03)), this.M.iron, this.group, false);
    // due montanti di legno, davanti e dietro i dischi: reggono l'asse dei dischi e l'albero della manovella
    for (const s of [-1, 1]) {
      const z = s * 0.045, sh = new THREE.Shape();
      sh.moveTo(-0.024, 0); sh.lineTo(0.024, 0); sh.lineTo(0.013, DISK.y - 0.01); sh.absarc(0, DISK.y, 0.013, 0, Math.PI, false); sh.lineTo(-0.024, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 24 }).translate(0, BASEB.h, z - 0.009);
      this._mesh(g, this.M.woodDark);
    }
  }

  // ───────────────────────── i dischi ─────────────────────────
  _disks() {
    const n = DISK.n, pitch = (2 * Math.PI) / n, w = pitch * 0.55, r0 = DISK.r0, r1 = DISK.r1;
    // un settore: un trapezio arrotondato di foglio d'alluminio
    const sh = new THREE.Shape();
    const at = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
    sh.moveTo(...at(r0, -w * 0.32)); sh.lineTo(...at(r1 - 0.006, -w / 2)); sh.absarc(0, 0, r1, -w / 2 + 0.006 / r1, w / 2 - 0.006 / r1, false); sh.lineTo(...at(r1 - 0.006, w / 2)); sh.lineTo(...at(r0, w * 0.32)); sh.absarc(0, 0, r0, w * 0.32, -w * 0.32, true);
    const sg = new THREE.ShapeGeometry(sh, 8);
    this.disk = {};
    for (const d of ['A', 'B']) {
      const g = new THREE.Group(); g.position.set(0, DISK.y, d === 'A' ? zA : zB); this.group.add(g); this.disk[d] = g;
      const pl = this._mesh(new THREE.CylinderGeometry(DISK.R, DISK.R, DISK.t, 128).rotateX(Math.PI / 2), this.M.disk, g, false);
      pl.userData.noAO = true; pl.renderOrder = 6; pl.userData.noOutline = true;
      const zf = (d === 'A' ? 1 : -1) * (DISK.t / 2 + 0.0002);
      for (let k = 0; k < n; k++) {
        const m = this._mesh(sg, this.M.foil, g, false);
        m.rotation.z = k * pitch; m.position.z = zf;
        m.userData.noAO = true;
      }
      // il mozzo d'ottone
      this._mesh(cyl(0.022, 0.022, 0.012, 40).rotateX(Math.PI / 2).translate(0, 0, (d === 'A' ? 1 : -1) * 0.008), this.M.brass, g);
    }
    // l'asse
    this._rod([0, DISK.y, -0.075], [0, DISK.y, 0.075], 0.005, this.M.nickel);
  }
  /** Le fasi dei due dischi (radianti). */
  setDisks(phA, phB) { this.disk.A.rotation.z = phA; this.disk.B.rotation.z = phB; }

  // ───────────────────────── manovella, pulegge, cinghie ─────────────────────────
  _drive() {
    const yb = CRANK.y, yt = DISK.y, Rb = 0.055, Rs = 0.022;
    const pul = (R, w) => new THREE.LatheGeometry([[0.004, -w / 2], [R, -w / 2], [R, -w / 2 + 0.002], [R - 0.004, 0], [R, w / 2 - 0.002], [R, w / 2], [0.004, w / 2]].map(([r, y]) => new THREE.Vector2(r, y)), 48).rotateX(Math.PI / 2);
    this.pulleys = [];
    for (const s of [-1, 1]) {
      const z = s * 0.068;
      const big = new THREE.Group(); big.position.set(0, yb, z); this.group.add(big); this._mesh(pul(Rb, 0.012), this.M.woodDark, big);
      for (let i = 0; i < 4; i++) this._mesh(new THREE.BoxGeometry(0.008, Rb * 1.6, 0.013).rotateZ((i * Math.PI) / 4), this.M.woodDark, big, false);
      const small = new THREE.Group(); small.position.set(0, yt, z); this.group.add(small); this._mesh(pul(Rs, 0.012), this.M.brass, small);
      this.pulleys.push({ big, small, s });
      // le cinghie: davanti diritta, dietro incrociata
      const pts = [];
      if (s > 0) {
        const t = Math.asin((Rb - Rs) / (yt - yb));
        for (let i = 0; i <= 40; i++) { const a = Math.PI - t + (i / 40) * (Math.PI + 2 * t); pts.push(V3(Rb * Math.cos(a), yb + Rb * Math.sin(a), z)); }
        for (let i = 0; i <= 24; i++) { const a = -t + (i / 24) * (Math.PI + 2 * t) - 0; pts.push(V3(Rs * Math.cos(a), yt + Rs * Math.sin(a), z)); }
      } else {
        const t = Math.asin((Rb + Rs) / (yt - yb));
        for (let i = 0; i <= 40; i++) { const a = Math.PI - t + (i / 40) * (Math.PI + 2 * t); pts.push(V3(Rb * Math.cos(a), yb + Rb * Math.sin(a), z + (i / 40 - 0.5) * 0.004)); }
        for (let i = 0; i <= 24; i++) { const a = Math.PI + t - (i / 24) * (Math.PI + 2 * t); pts.push(V3(Rs * Math.cos(a), yt - Rs * Math.sin(a) + 0, z + 0.002 - (i / 24) * 0.004)); }
      }
      this._mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), 200, 0.0022, 8, true), this.M.belt);
    }
    this._rod([0, yb, -0.08], [0, yb, CRANK.z], 0.005, this.M.nickel);
    // la manovella: il braccio e l'impugnatura di legno
    this.crank = new THREE.Group(); this.crank.position.set(0, yb, CRANK.z); this.group.add(this.crank);
    this._mesh(new RoundedBoxGeometry(0.012, CRANK.r + 0.014, 0.006, 2, 0.002).translate(0, (CRANK.r - 0.004) / 2, 0), this.M.iron, this.crank);
    this._mesh(new THREE.LatheGeometry([[0, 0], [0.008, 0.002], [0.011, 0.012], [0.009, 0.03], [0.01, 0.038], [0, 0.04]].map(([r, y]) => new THREE.Vector2(r, y)), 24).rotateX(Math.PI / 2).translate(0, CRANK.r, 0.004), this.M.woodDark, this.crank);
  }
  setCrank(a, phA, phB) {
    this.crank.rotation.z = a;
    for (const p of this.pulleys) { p.big.rotation.z = a; p.small.rotation.z = p.s > 0 ? phA : phB; }
  }

  // ───────────────────────── le barre neutralizzatrici ─────────────────────────
  _bars() {
    this.bars = {};
    for (const d of ['A', 'B']) {
      const g = new THREE.Group(); g.position.set(0, DISK.y, 0); this.group.add(g); this.bars[d] = g;
      const sz = d === 'A' ? 1 : -1, zb = sz * 0.026, a = BARS[d], rb = DISK.r1 - 0.012;
      const u = [Math.cos(a), Math.sin(a)];
      this._rod([-u[0] * rb, -u[1] * rb, zb], [u[0] * rb, u[1] * rb, zb], 0.0028, this.M.brass, g);
      this._mesh(cyl(0.007, 0.007, 0.014, 20).rotateX(Math.PI / 2).translate(0, 0, zb), this.M.brass, g);
      for (const s of [-1, 1]) {
        const e = [s * u[0] * rb, s * u[1] * rb];
        this._brush(g, e, sz, d, Math.atan2(e[1], e[0]));
        // il braccio dalla barra al portaspazzola
        this._rod([e[0], e[1], zb], [e[0], e[1], sz * 0.0222], 0.0024, this.M.brass, g);
        const kn = this._mesh(new THREE.SphereGeometry(0.0037, 20, 14), this.M.brass, g); kn.position.set(e[0], e[1], zb);
      }
    }
  }
  /**
   * Una spazzola: un portaspazzola d'ottone con la vite e un ciuffo di fili sottili di rame che scendono sul disco e,
   * trascinati dal disco che gira, si piegano nel verso del moto.
   */
  _brush(g, e, sz, disk, phi) {
    const zf0 = sz * 0.0222, zf1 = sz * 0.0168, zs = sz * (DISK.gap / 2 + DISK.t + 0.0006);
    const holder = new THREE.Group(); holder.position.set(e[0], e[1], 0); g.add(holder);
    this._mesh(cyl(0.0034, 0.0034, Math.abs(zf0 - zf1), 20).rotateX(Math.PI / 2).translate(0, 0, (zf0 + zf1) / 2), this.M.brass, holder);
    this._mesh(cyl(0.0036, 0.0036, 0.0012, 20).rotateX(Math.PI / 2).translate(0, 0, zf1 + sz * 0.0006), this.M.brass, holder);
    // la vite che stringe i fili
    const rd = [Math.cos(phi), Math.sin(phi)];
    this._mesh(cyl(0.0011, 0.0011, 0.0032, 10).rotateZ(-Math.PI / 2 + phi).translate(rd[0] * 0.0044, rd[1] * 0.0044, (zf0 + zf1) / 2), this.M.nickel, holder, false);
    // i fili: il disco davanti gira in senso antiorario (visto da davanti), quello dietro in senso orario
    const vs = disk === 'A' ? 1 : -1, v = [-Math.sin(phi) * vs, Math.cos(phi) * vs];
    const geos = [];
    for (let i = 0; i < 90; i++) {
      const r = 0.0026 * Math.sqrt(Math.random()), t = Math.random() * Math.PI * 2;
      const b = [r * Math.cos(t), r * Math.sin(t)];
      // il ciuffo si apre soprattutto lungo il raggio, così copre la fascia dei settori
      const fr = (b[0] * rd[0] + b[1] * rd[1]) / 0.0026, ft = (b[0] * v[0] + b[1] * v[1]) / 0.0026;
      const spread = [rd[0] * fr * 0.0035 + v[0] * ft * 0.0012 + (Math.random() - 0.5) * 0.0008, rd[1] * fr * 0.0035 + v[1] * ft * 0.0012 + (Math.random() - 0.5) * 0.0008];
      const bend = 0.0045 + Math.random() * 0.004, lift = (Math.random() < 0.18 ? 0.0012 : 0.00025) * sz;   // qualche filo non tocca
      const P = (k, dz, kb) => new THREE.Vector3(b[0] + spread[0] * k + v[0] * bend * kb, b[1] + spread[1] * k + v[1] * bend * kb, dz);
      const curve = new THREE.CatmullRomCurve3([
        P(0, zf1, 0), P(0.35, zf1 + (zs - zf1) * 0.45, 0.04), P(0.75, zs + lift + sz * 0.0009, 0.28), P(1, zs + lift, 0.62), P(1.12, zs + lift + sz * 0.0002, 1),
      ]);
      geos.push(new THREE.TubeGeometry(curve, 10, 0.0001 + Math.random() * 0.00005, 3, false));
    }
    const m = this._mesh(mergeGeometries(geos), this.M.wire, holder, false);
    geos.forEach((x) => x.dispose());
    return m;
  }
  setBrushes(on) { this.bars.A.visible = on; this.bars.B.visible = on; }

  // ───────────────────────── pettini, colonne, aste di scarica ─────────────────────────
  _terminals() {
    this.term = {};
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); this.group.add(g);
      const x = s * POST_X, y = DISK.y;
      // la colonna di plexiglas e il pomello d'ottone
      const col = this._mesh(cyl(0.011, 0.013, y - 0.012 - BASEB.h, 32).translate(x, BASEB.h + (y - 0.012 - BASEB.h) / 2, 0), this.M.acrylic, g);
      col.userData.noAO = true; col.renderOrder = 5;
      this._mesh(cyl(0.022, 0.024, 0.01, 32).translate(x, BASEB.h + 0.005, 0), this.M.ebonite, g);
      this._mesh(new THREE.SphereGeometry(0.014, 32, 20).translate(x, y, 0), this.M.brass, g);
      // il pettine a forcella: due bracci, uno per faccia, con le punte rivolte ai settori
      const xi = s * (DISK.R - 0.045), zf = DISK.gap / 2 + DISK.t + 0.012;
      this._rod([x, y, -zf], [x, y, zf], 0.003, this.M.brass, g);
      for (const sz of [-1, 1]) {
        this._rod([x, y, sz * zf], [xi, y, sz * zf], 0.0028, this.M.brass, g);
        this._mesh(new THREE.SphereGeometry(0.0034, 12, 8).translate(xi, y, sz * zf), this.M.brass, g);
        for (let i = 0; i < 6; i++) { const px = x + ((xi - x) * (i + 0.7)) / 6.4; this._mesh(cyl(0.0001, 0.0009, 0.007, 6).rotateX((sz * Math.PI) / 2).translate(px, y, sz * (zf - 0.0045)), this.M.brass, g, false); }
      }
      // l'asta verticale fino allo snodo, l'asta di scarica che ci scorre dentro
      this._rod([x, y, 0], [x, BALLS.y, 0], 0.0042, this.M.brass, g);
      this._mesh(new THREE.SphereGeometry(0.013, 32, 20).translate(x, BALLS.y, 0), this.M.brass, g);
      const slide = new THREE.Group(); g.add(slide);
      // in coordinate locali: la sfera nell'origine, l'asta verso l'esterno (+x per s = 1)
      this._mesh(new THREE.SphereGeometry(BALLS.a, 40, 28), this.M.brass, slide);
      this._mesh(cyl(0.0035, 0.0035, 0.2, 16).rotateZ(Math.PI / 2).translate(s * (0.1 + BALLS.a - 0.004), 0, 0), this.M.brass, slide);
      this._mesh(new THREE.LatheGeometry([[0, 0], [0.009, 0.004], [0.011, 0.02], [0.01, 0.05], [0.012, 0.056], [0, 0.06]].map(([r, yy]) => new THREE.Vector2(r, yy)), 24).rotateZ(-s * Math.PI / 2).translate(s * (0.2 + BALLS.a - 0.006), 0, 0), this.M.ebonite, slide);
      this.term[s] = { slide, x };
    }
  }
  /** La distanza d fra le due sfere. */
  setGap(d) { for (const s of [-1, 1]) this.term[s].slide.position.set(...ballAt(s, d)); }

  // ───────────────────────── le bottiglie di Leida ─────────────────────────
  _jars() {
    const J = JAR;
    this.jarKnob = {};
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * J.x, BASEB.h, J.z); this.group.add(g);
      const glass = this._mesh(cyl(J.r, J.r, J.h, 48, true).translate(0, J.h / 2, 0), this.M.glass, g, false);
      glass.userData.noAO = true; glass.renderOrder = 6; glass.userData.noOutline = true;
      this._mesh(new THREE.CircleGeometry(J.r, 48).rotateX(-Math.PI / 2).translate(0, 0.001, 0), this.M.glass, g, false).userData.noAO = true;
      // le armature di stagnola, fuori e dentro, fino a due terzi
      this._mesh(cyl(J.r + 0.0006, J.r + 0.0006, J.h * 0.62, 48, true).translate(0, J.h * 0.31, 0), this.M.foil, g);
      this._mesh(cyl(J.r - 0.002, J.r - 0.002, J.h * 0.62, 48, true).translate(0, J.h * 0.31, 0), this.M.foil, g, false);
      // il tappo, l'asta con la catenella e il pomello
      this._mesh(cyl(J.r + 0.002, J.r + 0.002, 0.008, 40).translate(0, J.h + 0.004, 0), this.M.ebonite, g);
      this._mesh(cyl(0.0025, 0.0025, 0.07, 12).translate(0, J.h + 0.03, 0), this.M.brass, g);
      this._mesh(new THREE.SphereGeometry(0.009, 24, 16).translate(0, J.h + 0.067, 0), this.M.brass, g);
      const knob = V3(s * J.x, BASEB.h + J.h + 0.067, J.z); this.jarKnob[s] = knob;
      // il collegamento al terminale: un'asta d'ottone dal pomello alla colonna
      this._rod(knob.toArray(), [s * POST_X, DISK.y - 0.06, 0], 0.0022, this.M.brass);
      this._mesh(new THREE.SphereGeometry(0.0045, 16, 10).translate(s * POST_X, DISK.y - 0.06, 0), this.M.brass);
      // la linguetta d'ottone sotto la bottiglia
      this._mesh(new THREE.BoxGeometry(0.05, 0.002, 0.014).translate(-s * 0.03, 0.001, 0), this.M.brass, g);
    }
    // l'interruttore che unisce le armature esterne: una lamina incernierata
    const x0 = JAR.x - 0.055;
    this._mesh(new THREE.BoxGeometry(0.01, 0.008, 0.016).translate(-x0, BASEB.h + 0.004, JAR.z), this.M.brass);
    this._mesh(new THREE.BoxGeometry(0.01, 0.008, 0.016).translate(x0, BASEB.h + 0.004, JAR.z), this.M.brass);
    this.link = new THREE.Group(); this.link.position.set(-x0, BASEB.h + 0.008, JAR.z); this.group.add(this.link);
    this._mesh(new THREE.BoxGeometry(2 * x0, 0.002, 0.012).translate(x0, 0, 0), this.M.brass, this.link);
    this._mesh(new THREE.SphereGeometry(0.004, 16, 10).translate(2 * x0 - 0.006, 0.004, 0), this.M.ebonite, this.link);
  }
  setJars(on) { this.link.rotation.z = on ? 0 : 0.75; }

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

  // ───────────────────────── l'effetto corona sulle sfere ─────────────────────────
  _corona() {
    const mat = new THREE.SpriteMaterial({ map: glowTexture('150,120,255'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.glow = [-1, 1].map(() => { const s = new THREE.Sprite(mat.clone()); s.visible = false; s.renderOrder = 25; s.userData.noAO = true; s.userData.noOutline = true; this.group.add(s); return s; });
  }
  setCorona(k, d, t, dark) {
    this.glow.forEach((s, i) => {
      const side = i ? 1 : -1;
      s.visible = k > 0.02;
      if (!s.visible) return;
      const p = ballAt(side, d), f = 0.75 + 0.25 * Math.sin(t * (29 + i * 7));
      s.position.set(p[0] - side * BALLS.a * 0.7, p[1], p[2] + 0.004);
      s.material.opacity = Math.min(1, k) * f * (0.25 + 0.75 * dark);
      s.scale.setScalar(0.02 + 0.016 * Math.min(1, k));
    });
  }

  // ───────────────────────── la scintilla ─────────────────────────
  _spark() { this.spark = new Spark(this.group, { light: 3 }); }
}
