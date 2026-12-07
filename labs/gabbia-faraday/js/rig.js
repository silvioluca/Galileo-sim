// rig.js — gli apparati in 3D, appoggiati sul banco.
// A sinistra il generatore di Van de Graaff: la base con l'interruttore, la colonna trasparente con la cinghia, la cupola
// di alluminio; accanto, nel suo sostegno, l'asta di scarica (una sfera d'ottone su un manico isolante, con il filo di
// terra). A destra, a seconda dell'esperienza: l'elettroscopio a foglie su un piatto di metallo e la gabbia di rete con
// le striscioline di carta velina; oppure il pozzo (un barattolo di alluminio su una colonna isolante), l'elettrometro
// collegato con un cavo e la sferetta di prova sul manico. Le cariche sono segni + e − che guardano la telecamera.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { Spark } from '../../../shared/js/spark.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { SHAFT_PX } from '../../../shared/js/arrow.js';
import { GEN, SCOPE, CAGE, PAIL, METER, POST, WAND, STRIPS } from './physics.js';

const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 24, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const Y = V3(0, 1, 0);
const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };

// ───────────────────────── dove stanno le cose ─────────────────────────
export const BASEBOX = { w: 0.22, h: 0.075, d: 0.17 };
export const DOME_SOCKET = nrm([0.62, -0.42, 0.66]);                                  // la boccola sulla cupola
export const WAND_LEN = 0.3;                                                         // dalla sfera alla fine del manico
export const WAND_REST = { tip: [GEN.x + 0.2, 0.36, 0.17], dir: [0, -1, 0] };
export const PROBE_DIR = nrm([0.16, 1, 0.1]);
/** Mezza apertura dello spicchio tolto dal pozzo nello spaccato, attorno a +z. */
export const CUT = Math.PI / 4;
export const GROUND_SOCKET = [GEN.x + BASEBOX.w / 2 - 0.03, BASEBOX.h + 0.012, BASEBOX.d / 2 - 0.035];
/** I punti che dipendono dalla distanza fra il generatore e l'apparato. */
export function spots(exp, dist) {
  const xs = GEN.x + dist;
  if (exp === 'cage') {
    const a = 2.3, e = CAGE.disc - 0.004;
    return { xs, park: xs + CAGE.park, earth: [xs - 0.2, 0, 0.19], clip: { p: [xs + e * Math.cos(a), CAGE.y0 - 0.002, e * Math.sin(a)], a } };
  }
  return { xs, meter: xs + METER.dx, post: [xs + POST.dx, POST.y, 0], clip: { p: [xs + PAIL.r, PAIL.rim + 0.001, 0] } };
}

function signTexture(s) {
  return canvasTexture(64, 64, (g) => {
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(32, 32, 31, 0, Math.PI * 2); g.fill();
    g.fillStyle = s > 0 ? '#d8342a' : '#2c67dc'; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillRect(17, 29, 30, 7); if (s > 0) g.fillRect(29, 17, 7, 30);
  }, { aniso: 1 });
}
/** La rete della gabbia: fili intrecciati su fondo trasparente. */
function meshTexture() {
  const t = canvasTexture(256, 256, (g, W) => {
    g.clearRect(0, 0, W, W);
    const n = 4, c = W / n;
    for (let i = 0; i < n; i++) {
      for (const [x0, y0, x1, y1] of [[0, i * c + c / 2, W, i * c + c / 2], [i * c + c / 2, 0, i * c + c / 2, W]]) {
        const grd = x0 === x1 ? g.createLinearGradient(x0 - 4, 0, x0 + 4, 0) : g.createLinearGradient(0, y0 - 4, 0, y0 + 4);
        grd.addColorStop(0, 'rgba(120,126,134,1)'); grd.addColorStop(0.45, 'rgba(236,239,242,1)'); grd.addColorStop(1, 'rgba(110,116,124,1)');
        g.strokeStyle = grd; g.lineWidth = 7; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      }
    }
  }, { repeat: true, aniso: 8 });
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** La cinghia di gomma: una fascia scura con le giunture, per vederla scorrere. */
function beltTexture() {
  return canvasTexture(64, 512, (g, W, H) => {
    g.fillStyle = '#5b3a2e'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '20,10,8' : '140,100,84'},0.18)`; g.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5); }
    for (const y of [60, 300]) { g.fillStyle = 'rgba(230,220,200,0.55)'; g.fillRect(0, y, W, 5); }
  }, { repeat: true, aniso: 8 });
}
/** Il quadrante dell'elettrometro: da 0 a 2000 V verso destra, l'ago parte verticale. */
function meterTexture() {
  return canvasTexture(1024, 1024, (g, W) => {
    const c = W / 2, R = 420;
    g.fillStyle = '#f1ede2'; g.fillRect(0, 0, W, W);
    g.strokeStyle = '#2a2f36'; g.fillStyle = '#2a2f36'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const at = (a, r) => [c + r * Math.sin(a), c - r * Math.cos(a)];
    g.lineWidth = 3; g.beginPath(); g.arc(c, c, R, -Math.PI / 2, -Math.PI / 2 + (80 * Math.PI) / 180); g.stroke();
    for (let v = 0; v <= METER.full + 1; v += 200) {
      const a = (v / METER.full) * (80 * Math.PI) / 180, big = v % 1000 === 0, [x0, y0] = at(a, big ? R - 40 : R - 22), [x1, y1] = at(a, R);
      g.lineWidth = big ? 5 : 2.5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      if (big && v % 2000 === 0) { g.font = `600 58px ${FONT}`; const [x, y] = at(a, R - 100); g.fillText(String(v), x, y); }
    }
    g.font = `600 48px ${FONT}`; g.fillStyle = '#6a7079'; g.fillText('VOLT', c + 170, c + 90);
    g.font = `500 28px ${FONT}`; g.fillText('ELETTROMETRO', c, c + 250);
  }, { aniso: 8 });
}
function earthTexture() {
  return canvasTexture(128, 96, (c) => {
    c.fillStyle = '#e9e7e2'; c.fillRect(0, 0, 128, 96); c.strokeStyle = '#2a2f36'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(64, 14); c.lineTo(64, 44); c.moveTo(36, 44); c.lineTo(92, 44); c.moveTo(46, 60); c.lineTo(82, 60); c.moveTo(56, 76); c.lineTo(72, 76); c.stroke();
  });
}

/** Il materiale dei bordi tagliati: alluminio vivo, più chiaro della superficie. */
const std2 = (M) => M.cutEdge || (M.cutEdge = new THREE.MeshStandardMaterial({ color: '#f4f6f8', metalness: 0.6, roughness: 0.25, emissive: '#7d838a', emissiveIntensity: 0.35 }));

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'gabbia-faraday';
    const std = (o) => new THREE.MeshStandardMaterial(o), two = THREE.DoubleSide;
    const clear = (o = {}) => new THREE.MeshPhysicalMaterial({ color: '#eef7f8', roughness: 0.03, transparent: true, opacity: 0.2, depthWrite: false, clearcoat: 1, envMapIntensity: 1.7, side: two, ...o });
    this.M = {
      alu: std({ color: '#dcdfe3', metalness: 1, roughness: 0.16 }), brushed: std({ color: '#cfd3d8', metalness: 1, roughness: 0.3, side: two }),
      brass: std({ color: '#d4ad5c', metalness: 1, roughness: 0.22 }), chrome: std({ color: '#e4e5e6', metalness: 1, roughness: 0.14 }),
      nickel: std({ color: '#c9ccd0', metalness: 1, roughness: 0.26 }), iron: std({ color: '#2a2e35', metalness: 0.55, roughness: 0.45 }),
      lacquer: std({ color: '#2f4a6a', metalness: 0.35, roughness: 0.36 }), lacquerDark: std({ color: '#23262b', metalness: 0.5, roughness: 0.32, side: two }),
      ebonite: new THREE.MeshPhysicalMaterial({ color: '#141416', roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
      amber: new THREE.MeshPhysicalMaterial({ color: '#c46a12', roughness: 0.2, clearcoat: 1, transparent: true, opacity: 0.88 }),
      gold: std({ color: '#f0c255', metalness: 1, roughness: 0.32, side: two }), needle: std({ color: '#d8dbe0', metalness: 1, roughness: 0.3, side: two }),
      plastic: std({ color: '#e9e7e2', roughness: 0.45 }), black: std({ color: '#17181b', metalness: 0.2, roughness: 0.5 }),
      red: std({ color: '#c9301c', roughness: 0.4 }), earth: std({ color: '#3f8f3a', roughness: 0.45 }), yellow: std({ color: '#e2c22a', roughness: 0.45 }),
      wood: std({ color: '#8a5c34', roughness: 0.6 }), rubber: std({ color: '#1d1e21', roughness: 0.8 }),
      tissue: new THREE.MeshPhysicalMaterial({ color: '#f08a6c', roughness: 0.8, transparent: true, opacity: 0.92, side: two, sheen: 0.4, sheenColor: '#ffd2c2' }),
      acrylic: clear({ opacity: 0.22, color: '#eaf6fb' }), acrylicSolid: clear({ opacity: 0.38, color: '#dff1f8', depthWrite: true }),
      glass: clear({ opacity: 0.16 }),
      belt: std({ map: beltTexture(), roughness: 0.85 }),
      lamp: std({ color: '#5a1410', emissive: '#ff3018', emissiveIntensity: 0, roughness: 0.3 }),
      cage: new THREE.MeshStandardMaterial({ map: meshTexture(), metalness: 0.75, roughness: 0.38, transparent: true, side: two, depthWrite: false, alphaTest: 0.02 }),
    };
    this._generator(); this._wand(); this._signs(); this._arrows(); this._spark();
    this.wires = {};
  }
  _mesh(geo, mat, parent = this.group, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  /** Un cavo morbido che passa per i punti dati. */
  _wire(key, pts, mat, r = 0.0018) {
    let w = this.wires[key];
    if (!w) { w = this.wires[key] = this._mesh(new THREE.BufferGeometry(), mat, this.group); w.userData.noOutline = true; }
    w.visible = !!pts;
    if (!pts) return;
    w.geometry.dispose();
    w.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 90, r, 8, false);
  }
  /** Una pinza a coccodrillo: le ganasce mordono nell'origine (lungo x locale), il corpo va lungo −y locale. */
  _makeClip(mat, parent = this.group) {
    const g = new THREE.Group(); parent.add(g);
    g.userData.jaws = [];
    for (const s of [-1, 1]) {
      const j = new THREE.Group(); j.rotation.x = s * 0.05; j.userData.s = s; g.add(j); g.userData.jaws.push(j);
      this._mesh(new THREE.BoxGeometry(0.0042, 0.026, 0.0011).translate(0, -0.012, s * 0.0014), this.M.chrome, j);
      for (let k = 0; k < 6; k++) this._mesh(new THREE.BoxGeometry(0.0042, 0.0007, 0.0007).rotateX(Math.PI / 4).translate(0, -0.0008 - k * 0.0014, s * 0.0008), this.M.chrome, j, false);
    }
    this._mesh(cyl(0.0016, 0.0016, 0.0075, 12).rotateZ(Math.PI / 2).translate(0, -0.021, 0), this.M.chrome, g);
    this._mesh(cyl(0.0042, 0.0058, 0.032, 20).scale(1, 1, 0.8).translate(0, -0.036, 0), mat, g);
    return g;
  }
  /** Mette la pinza in p, con il filo morso lungo t e il corpo che va verso b (versori); open: quanto stringe. */
  _placeClip(c, p, t, b, open = 0.2) {
    const x = V3(...t).normalize(), y = V3(...b).normalize().negate(), z = x.clone().cross(y).normalize();
    y.copy(z).cross(x).normalize();
    c.position.set(...p); c.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    for (const j of c.userData.jaws) { j.rotation.x = j.userData.s * open; j.position.z = j.userData.s * (open > 0.1 ? 0.0016 : 0); }
    c.updateMatrixWorld();
    return { tail: V3(0, -0.053, 0).applyMatrix4(c.matrixWorld), out: V3(0, -1, 0).transformDirection(c.matrixWorld) };
  }
  /** Una spina a banana infilata in a, con il cavo che esce lungo d. */
  _makePlug(mat) {
    const g = new THREE.Group(); this.group.add(g);
    this._mesh(cyl(0.0019, 0.0019, 0.012, 14).translate(0, -0.006, 0), this.M.nickel, g);
    this._mesh(cyl(0.0046, 0.0036, 0.022, 20).translate(0, 0.011, 0), mat, g);
    this._mesh(cyl(0.0024, 0.0024, 0.006, 14).translate(0, 0.025, 0), mat, g);
    return g;
  }
  _placePlug(g, a, d) { g.position.set(...a); g.quaternion.setFromUnitVectors(Y, V3(...d).normalize()); g.visible = true; return V3(...a).addScaledVector(V3(...d).normalize(), 0.028); }
  /** La presa di terra: la scatoletta con il simbolo e la boccola giallo-verde. */
  _earthBox(parent, x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
    this._mesh(new RoundedBoxGeometry(0.05, 0.03, 0.04, 3, 0.005).translate(0, 0.015, 0), this.M.plastic, g);
    this._mesh(new THREE.PlaneGeometry(0.03, 0.0225).translate(0, 0.015, 0.0201), new THREE.MeshStandardMaterial({ map: earthTexture(), roughness: 0.5 }), g, false);
    this._mesh(cyl(0.0042, 0.0042, 0.004, 20).translate(0, 0.032, 0), this.M.earth, g);
    return g;
  }

  // ───────────────────────── il generatore ─────────────────────────
  _generator() {
    const g = new THREE.Group(); g.position.x = GEN.x; this.group.add(g);
    const B = BASEBOX;
    this._mesh(new RoundedBoxGeometry(B.w, B.h, B.d, 4, 0.012).translate(0, B.h / 2, 0), this.M.lacquer, g);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this._mesh(cyl(0.012, 0.014, 0.006, 20).translate(x * (B.w / 2 - 0.02), 0.003, z * (B.d / 2 - 0.02)), this.M.rubber, g);
    // il pannello davanti: interruttore a bilanciere, la spia, la boccola di terra sul piano
    this._mesh(new RoundedBoxGeometry(0.03, 0.018, 0.008, 2, 0.002).translate(-0.05, B.h * 0.5, B.d / 2 + 0.002), this.M.black, g);
    this.rocker = this._mesh(new RoundedBoxGeometry(0.024, 0.012, 0.006, 2, 0.002).translate(0, 0, 0.004), this.M.red, g);
    this.rocker.position.set(-0.05, B.h * 0.5, B.d / 2 + 0.003);
    this.lamp = this._mesh(new THREE.SphereGeometry(0.0045, 16, 12).translate(-0.015, B.h * 0.5, B.d / 2 + 0.001), this.M.lamp, g, false);
    this._mesh(cyl(0.0048, 0.0048, 0.004, 20).translate(GROUND_SOCKET[0] - GEN.x, B.h + 0.002, GROUND_SOCKET[2]), this.M.earth, g);
    // la colonna di plexiglas, la cinghia che sale da una parte e scende dall'altra
    const c0 = B.h, c1 = GEN.col;
    this._mesh(cyl(0.042, 0.046, 0.012, 40).translate(0, c0 + 0.006, 0), this.M.iron, g);
    const col = this._mesh(cyl(0.032, 0.032, c1 - c0, 48, true).translate(0, (c0 + c1) / 2, 0), this.M.acrylic, g, false);
    col.userData.noAO = true; col.renderOrder = 6; col.userData.noOutline = true;
    this.beltTex = this.M.belt.map; this.beltTex.repeat.set(1, 1.2);
    for (const s of [-1, 1]) {
      const b = this._mesh(new THREE.PlaneGeometry(0.034, c1 - c0 - 0.01).translate(0, (c0 + c1) / 2, s * 0.011), this.M.belt, g, false);
      b.material = this.M.belt; if (s < 0) b.rotation.y = 0;
      b.userData.noAO = true;
    }
    // i due rulli, che si intravedono dentro
    this._mesh(cyl(0.012, 0.012, 0.04, 24).rotateZ(Math.PI / 2).translate(0, c0 + 0.02, 0), this.M.nickel, g, false);
    // la cupola: una sfera aperta in basso, con il collare
    const open = Math.asin(0.04 / GEN.R);
    const dome = this._mesh(new THREE.SphereGeometry(GEN.R, 96, 64, 0, Math.PI * 2, 0, Math.PI - open), this.M.alu, g);
    dome.position.y = GEN.y; this.dome = dome;
    this._mesh(new THREE.TorusGeometry(0.04, 0.005, 12, 48).rotateX(Math.PI / 2).translate(0, GEN.y - GEN.R * Math.cos(open), 0), this.M.alu, g);
    // la boccola sulla cupola
    const s = V3(...DOME_SOCKET);
    this._mesh(cyl(0.0052, 0.0052, 0.012, 20).translate(0, 0.002, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, s)).translate(s.x * GEN.R, GEN.y + s.y * GEN.R, s.z * GEN.R), this.M.red, g);
    this.domeSocket = V3(GEN.x, GEN.y, 0).addScaledVector(s, GEN.R + 0.008);
  }
  setMotor(on, dt, Vfrac) {
    this.rocker.rotation.x = on ? -0.22 : 0.22;
    this.M.lamp.emissiveIntensity = on ? 2.2 : 0;
    if (on) this.beltTex.offset.y = (this.beltTex.offset.y + dt * 2.2) % 1;
  }

  // ───────────────────────── l'asta di scarica ─────────────────────────
  _wand() {
    // il sostegno: un blocchetto di legno con il foro
    this._mesh(new RoundedBoxGeometry(0.05, 0.04, 0.05, 3, 0.006).translate(WAND_REST.tip[0], 0.02, WAND_REST.tip[2]), this.M.wood, this.group);
    const g = new THREE.Group(); this.group.add(g); this.wand = g;
    // la sfera nell'origine, il manico lungo +y
    this._mesh(new THREE.SphereGeometry(WAND.rb, 32, 22), this.M.brass, g);
    this._mesh(cyl(0.0035, 0.0035, 0.03, 16).translate(0, WAND.rb + 0.012, 0), this.M.brass, g);
    this._mesh(cyl(0.008, 0.008, 0.012, 20).translate(0, WAND.rb + 0.028, 0), this.M.nickel, g);
    const h = this._mesh(cyl(0.0075, 0.0075, 0.2, 24).translate(0, WAND.rb + 0.134, 0), this.M.acrylicSolid, g);
    h.userData.noAO = true; h.renderOrder = 7;
    this._mesh(cyl(0.0105, 0.0095, 0.07, 24).translate(0, WAND_LEN - 0.035, 0), this.M.rubber, g);
    this.wandPlug = this._makePlug(this.M.earth);
  }
  /** pose: { tip: centro della sfera, dir: dalla sfera verso il manico } */
  setWand(pose) {
    const w = this.wand;
    w.position.set(...pose.tip); w.quaternion.setFromUnitVectors(Y, V3(...pose.dir).normalize()); w.updateMatrixWorld();
    // il filo di terra parte dal collare d'ottone e va alla boccola sulla base del generatore
    const a = V3(0, WAND.rb + 0.028, 0.008).applyMatrix4(w.matrixWorld), side = V3(0, 0, 1).transformDirection(w.matrixWorld);
    const end = this._placePlug(this.wandPlug, GROUND_SOCKET, [0, 1, 0]);
    const key = pose.tip.map((v) => v.toFixed(4)).join() + pose.dir.map((v) => v.toFixed(3)).join();
    if (key === this._wandKey) return;
    this._wandKey = key;
    const mid = a.clone().lerp(end, 0.5); mid.y = Math.max(0.006, Math.min(a.y, end.y) - 0.04 - 0.1 * a.distanceTo(end));
    this._wire('wand', [a, a.clone().addScaledVector(side, 0.02), mid, end.clone().add(V3(0, 0.03, 0.01)), end], this.M.earth, 0.0016);
  }

  // ───────────────────────── l'esperienza ─────────────────────────
  /** Costruisce gli apparati di un'esperienza (e smonta quelli dell'altra). */
  build(exp, dist) {
    if (this.set) { this.group.remove(this.set); this.set.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    for (const k of Object.keys(this.wires)) if (k !== 'wand') { this.group.remove(this.wires[k]); this.wires[k].geometry.dispose(); delete this.wires[k]; }
    this.set = new THREE.Group(); this.group.add(this.set);
    this.exp = exp; this.S = spots(exp, dist); this._linkKey = ''; this._probeKey = '';
    if (exp === 'cage') { this._scopeSet(); this._cage(); } else { this._pail(); this._meter(); this._post(); this._probe(); }
  }
  _scopeSet() {
    const S = this.S, y0 = CAGE.y0, P = this.set;
    // il blocco di plexiglas, il piatto di alluminio, lo stesso blocco più in là per posare la gabbia
    for (const x of [S.xs, S.park]) {
      const b = this._mesh(new RoundedBoxGeometry(0.27, y0 - 0.004, 0.27, 3, 0.006).translate(x, (y0 - 0.004) / 2, 0), this.M.acrylicSolid, P);
      b.userData.noAO = true; b.renderOrder = 5;
    }
    this._mesh(cyl(CAGE.disc, CAGE.disc, 0.004, 96).translate(S.xs, y0 - 0.002, 0), this.M.brushed, P);
    // l'elettroscopio a foglie
    const g = new THREE.Group(); g.position.set(S.xs, y0, 0); P.add(g);
    const L = SCOPE;
    this._mesh(new THREE.LatheGeometry([[0, 0], [0.068, 0], [0.07, 0.003], [0.07, 0.009], [0.066, 0.012], [0, 0.012]].map(([r, y]) => new THREE.Vector2(r, y)), 64), this.M.wood, g);
    const jar = this._mesh(new THREE.LatheGeometry([[L.jarR, 0.012], [L.jarR, 0.138], [L.jarR - 0.006, 0.152], [0.034, 0.162], [0.024, 0.165], [0.023, L.jarTop]].map(([r, y]) => new THREE.Vector2(r, y)), 72), this.M.glass, g, false);
    jar.userData.noAO = true; jar.renderOrder = 6; jar.userData.noOutline = true;
    this._mesh(cyl(0.0255, 0.0255, 0.008, 40).translate(0, L.jarTop - 0.002, 0), this.M.brass, g);
    this._mesh(cyl(0.019, 0.021, 0.02, 40).translate(0, L.jarTop + 0.009, 0), this.M.ebonite, g);
    this._mesh(cyl(L.stem, L.stem, L.knob - L.hinge, 16).translate(0, (L.knob + L.hinge) / 2, 0), this.M.brass, g);
    this._mesh(new THREE.SphereGeometry(L.R, 40, 28).translate(0, L.knob, 0), this.M.brass, g);
    this._mesh(new THREE.BoxGeometry(0.009, 0.012, 0.0022).translate(0, L.hinge + 0.002, 0), this.M.brass, g, false);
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
    // la presa di terra, e le pinze dei due cavi (giallo-verde verso terra, rosso verso la cupola)
    this._earthBox(P, S.earth[0], S.earth[2]);
    this.earthPlug = this._makePlug(this.M.earth); this.set.add(this.earthPlug);
    this.clipG = this._makeClip(this.M.earth, P); this.clipR = this._makeClip(this.M.red, P);
    this.domePlug = this._makePlug(this.M.red); this.set.add(this.domePlug);
  }
  setLeaves(th) { for (const p of this.leaves) p.rotation.z = p.userData.s * th; }
  /** I cavi della gabbia: link = 'none' | 'ground' | 'dome'. */
  setLink(link) {
    if (this.exp !== 'cage' || link === this._linkKey) return;
    this._linkKey = link;
    const S = this.S, c = S.clip, a = c.a, t = [-Math.sin(a), 0, Math.cos(a)], out = [Math.cos(a), -0.35, Math.sin(a)];
    const earthTop = [S.earth[0], 0.034, S.earth[2]];
    const plugE = this._placePlug(this.earthPlug, earthTop, [0, 1, 0]);
    // la pinza giallo-verde: sul bordo del piatto, oppure posata sul banco accanto alla presa
    const g = link === 'ground'
      ? this._placeClip(this.clipG, c.p, t, out, 0.2)
      : this._placeClip(this.clipG, [S.earth[0] + 0.05, 0.0048, S.earth[2] + 0.03], [0, 0, 1], [1, 0, 0.4], 0.05);
    const midE = plugE.clone().lerp(g.tail, 0.5); midE.y = 0.006;
    this._wire('earth', [V3(...earthTop), plugE, plugE.clone().add(V3(0.012, 0.012, 0)), midE, g.tail.clone().addScaledVector(g.out, 0.03).setY(Math.max(0.006, g.tail.y - 0.01)), g.tail], this.M.earth);
    // il cavo rosso: dalla boccola della cupola alla pinza sul piatto, solo quando serve
    const on = link === 'dome';
    this.clipR.visible = on; this.domePlug.visible = on;
    if (on) {
      const r = this._placeClip(this.clipR, [c.p[0] + 0.014 * t[0], c.p[1], c.p[2] + 0.014 * t[2]], t, out, 0.2);
      const pd = this._placePlug(this.domePlug, this.domeSocket.toArray(), DOME_SOCKET);
      const floor = V3(GEN.x + 0.14, 0.006, 0.12), floor2 = r.tail.clone().lerp(floor, 0.4).setY(0.006);
      this._wire('dome', [this.domeSocket.clone(), pd, pd.clone().addScaledVector(V3(...DOME_SOCKET), 0.03), floor, floor2, r.tail.clone().addScaledVector(r.out, 0.03), r.tail], this.M.red);
    } else this._wire('dome', null);
  }
  _cage() {
    const g = new THREE.Group(); this.set.add(g); this.cage = g;
    const R = CAGE.r, H = CAGE.h, y0 = CAGE.y0, circ = 2 * Math.PI * R, pitch = 0.0125;
    const side = this._mesh(new THREE.CylinderGeometry(R, R, H, 96, 1, true).translate(0, y0 + H / 2, 0), this.M.cage, g, false);
    const tex = this.M.cage.map; tex.repeat.set(circ / pitch / 4, H / pitch / 4);
    const lidMat = this.M.cage.clone(); lidMat.map = tex.clone(); lidMat.map.repeat.set((2 * R) / pitch / 4, (2 * R) / pitch / 4); lidMat.map.needsUpdate = true;
    const lid = this._mesh(new THREE.CircleGeometry(R, 96).rotateX(-Math.PI / 2).translate(0, y0 + H, 0), lidMat, g, false);
    for (const m of [side, lid]) { m.userData.noAO = true; m.renderOrder = 8; m.userData.noOutline = true; }
    // i cerchi di filo grosso in alto e in basso, quattro montanti, la maniglia
    for (const y of [y0 + 0.002, y0 + H]) this._mesh(new THREE.TorusGeometry(R, 0.0025, 10, 96).rotateX(Math.PI / 2).translate(0, y, 0), this.M.nickel, g);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; this._mesh(cyl(0.0018, 0.0018, H, 10).translate(R * Math.cos(a), y0 + H / 2, R * Math.sin(a)), this.M.nickel, g); }
    this._mesh(new THREE.TorusGeometry(0.03, 0.003, 10, 40, Math.PI).translate(0, y0 + H, 0), this.M.nickel, g);
    this.cageOutline = side;
    // le striscioline di carta velina: incollate in alto, fuori e dentro
    const sg = new THREE.PlaneGeometry(0.011, STRIPS.len, 1, 8).translate(0, -STRIPS.len / 2, 0);
    this.strips = { out: [], in: [] };
    for (const k of ['out', 'in']) for (const s of STRIPS[k]) {
      const piv = new THREE.Group(), r = R + (k === 'out' ? 0.0025 : -0.0025);
      piv.position.set(r * Math.cos(s.a), y0 + s.y, r * Math.sin(s.a)); piv.rotation.order = 'YXZ'; piv.rotation.y = Math.PI / 2 - s.a;
      g.add(piv);
      const m = this._mesh(sg, this.M.tissue, piv, false); m.userData.noAO = true;
      this._mesh(new THREE.PlaneGeometry(0.013, 0.008).translate(0, -0.002, k === 'out' ? -0.0006 : 0.0006), this.M.plastic, piv, false);
      this.strips[k].push(piv);
    }
  }
  setCage(x, dy) { this.cage.position.set(x, dy, 0); }
  setStrips(world) {
    for (const k of ['out', 'in']) world.strips[k].forEach((s, i) => { this.strips[k][i].rotation.x = (k === 'out' ? -1 : 1) * s.th; });
  }

  // ───────────────────────── il pozzo ─────────────────────────
  _pail() {
    const S = this.S, P = this.set, b = PAIL.rim - PAIL.h, r = PAIL.r;
    // la colonna isolante: un piede e un cilindro di plexiglas
    const foot = this._mesh(cyl(0.06, 0.064, 0.01, 48).translate(S.xs, 0.005, 0), this.M.acrylicSolid, P);
    const col = this._mesh(cyl(0.02, 0.02, b - 0.014, 32).translate(S.xs, 0.01 + (b - 0.014) / 2, 0), this.M.acrylicSolid, P);
    const top = this._mesh(cyl(0.045, 0.045, 0.004, 40).translate(S.xs, b - 0.002, 0), this.M.acrylicSolid, P);
    for (const m of [foot, col, top]) { m.userData.noAO = true; m.renderOrder = 5; }
    // il barattolo: parete sottile, fondo, l'orlo arrotolato. Due versioni: intera e tagliata a metà
    const prof = [[0.0001, -0.001], [r - 0.005, -0.001], [r, 0.004], [r, PAIL.h], [r - 0.0012, PAIL.h], [r - 0.0012, 0.0045], [r - 0.006, 0.0002], [0.0001, 0.0002]].map(([x, y]) => new THREE.Vector2(x, y));
    const whole = new THREE.Group(), half = new THREE.Group(); P.add(whole, half);
    whole.position.set(S.xs, b, 0); half.position.set(S.xs, b, 0);
    this._mesh(new THREE.LatheGeometry(prof, 96), this.M.brushed, whole);
    this._mesh(new THREE.TorusGeometry(r - 0.0004, 0.0022, 10, 96).rotateX(Math.PI / 2).translate(0, PAIL.h, 0), this.M.brushed, whole);
    // lo spaccato: manca lo spicchio davanti, di 90° (la lathe parte da +z e gira verso +x)
    const W = CUT, ring = Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * Math.PI * 2; return new THREE.Vector2(r - 0.0004 + 0.0022 * Math.cos(t), PAIL.h + 0.0022 * Math.sin(t)); });
    this._mesh(new THREE.LatheGeometry(prof, 72, W, 2 * Math.PI - 2 * W), this.M.brushed, half);
    this._mesh(new THREE.LatheGeometry(ring, 72, W, 2 * Math.PI - 2 * W), this.M.brushed, half);
    // i bordi del taglio, appena più chiari: lungo la parete e sul fondo
    const edge = std2(this.M);
    for (const s of [-1, 1]) {
      const ph = s * W, ux = Math.sin(ph), uz = Math.cos(ph);
      this._mesh(new THREE.BoxGeometry(0.0016, PAIL.h, 0.0016).translate((r - 0.0006) * ux, PAIL.h / 2, (r - 0.0006) * uz), edge, half, false);
      this._mesh(new THREE.BoxGeometry(0.0016, 0.0016, r).translate(0, 0, r / 2).applyMatrix4(new THREE.Matrix4().makeRotationY(ph)), edge, half, false);
    }
    this.pailWhole = whole; this.pailHalf = half; half.visible = false;
  }
  setCut(on) { if (this.pailWhole) { this.pailWhole.visible = !on; this.pailHalf.visible = on; } }
  _meter() {
    const S = this.S, g = new THREE.Group(); g.position.x = S.meter; this.set.add(g);
    const cy = 0.19, R = 0.075, D = 0.05;
    this._mesh(new THREE.LatheGeometry([[0, 0], [0.06, 0], [0.062, 0.003], [0.06, 0.008], [0.03, 0.012], [0.01, 0.016], [0, 0.016]].map(([r, y]) => new THREE.Vector2(r, y)), 64), this.M.iron, g);
    this._mesh(cyl(0.0065, 0.0075, cy - R - 0.012, 20).translate(0, (cy - R + 0.012) / 2 + 0.002, 0), this.M.nickel, g);
    this._mesh(cyl(R, R, D, 72, true).rotateX(Math.PI / 2).translate(0, cy, 0), this.M.lacquerDark, g);
    for (const s of [-1, 1]) this._mesh(new THREE.TorusGeometry(R, 0.0028, 10, 72).translate(0, cy, (s * D) / 2), this.M.nickel, g, false);
    this._mesh(new THREE.CircleGeometry(R, 72).translate(0, cy, -D / 2 + 0.001), new THREE.MeshStandardMaterial({ map: meterTexture(), roughness: 0.55 }), g, false);
    const front = this._mesh(new THREE.CircleGeometry(R, 72).translate(0, cy, D / 2), this.M.glass, g, false);
    front.userData.noAO = true; front.renderOrder = 6; front.userData.noOutline = true;
    const top = cy + R;
    this._mesh(cyl(0.014, 0.014, 0.006, 32).translate(0, top + 0.001, 0), this.M.nickel, g);
    this._mesh(cyl(0.0105, 0.012, 0.024, 32).translate(0, top + 0.016, 0), this.M.amber, g);
    this._mesh(cyl(0.0028, 0.0028, 0.03, 16).translate(0, top + 0.035, 0), this.M.brass, g);
    // il morsetto in cima, con il foro per la banana
    this._mesh(cyl(0.0065, 0.0065, 0.014, 24).translate(0, top + 0.054, 0), this.M.brass, g);
    this.meterTop = V3(S.meter, top + 0.061, 0);
    // la lamina fissa e l'ago
    this._mesh(new THREE.BoxGeometry(0.006, top - (cy - 0.06), 0.0016).translate(0, (top + cy - 0.06) / 2, -0.002), this.M.brass, g, false);
    this._mesh(cyl(0.0012, 0.0012, 0.012, 10).rotateX(Math.PI / 2).translate(0, cy, 0.004), this.M.chrome, g, false);
    const sh = new THREE.Shape(), n = 0.062;
    sh.moveTo(0, n); sh.lineTo(0.0022, n - 0.008); sh.lineTo(0.0022, -n + 0.008); sh.lineTo(0, -n); sh.lineTo(-0.0022, -n + 0.008); sh.lineTo(-0.0022, n - 0.008); sh.closePath();
    this.needle = new THREE.Group(); this.needle.position.set(0, cy, 0.006); g.add(this.needle);
    this._mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.0006, bevelEnabled: false }).translate(0, -0.006, 0), this.M.needle, this.needle, false);
    // il cavo: banana nel morsetto dell'elettrometro, coccodrillo sull'orlo del pozzo
    this.meterPlug = this._makePlug(this.M.red); this.set.add(this.meterPlug);
    const pe = this._placePlug(this.meterPlug, this.meterTop.toArray(), [0, 1, 0]);
    this.pailClip = this._makeClip(this.M.red, this.set);
    const c = this._placeClip(this.pailClip, this.S.clip.p, [0, 0, 1], [0.75, 0.66, 0], 0.22);
    const mid = pe.clone().lerp(c.tail, 0.5); mid.y = Math.max(pe.y, c.tail.y) + 0.03;
    this._wire('meter', [this.meterTop.clone(), pe, pe.clone().add(V3(-0.01, 0.03, 0)), mid, c.tail.clone().addScaledVector(c.out, 0.03), c.tail], this.M.red);
  }
  setMeter(th) { if (this.needle) this.needle.rotation.z = -th; }
  /** Il paletto di terra: una sfera d'ottone su un'asta, piantata nella presa. */
  _post() {
    const p = this.S.post;
    this._earthBox(this.set, p[0], p[2]);
    this._mesh(cyl(0.0034, 0.0034, p[1] - 0.034, 16).translate(p[0], 0.034 + (p[1] - 0.034) / 2, p[2]), this.M.brass, this.set);
    this._mesh(new THREE.SphereGeometry(POST.r, 32, 22).translate(...p), this.M.brass, this.set);
  }
  _probe() {
    const g = new THREE.Group(); this.set.add(g); this.probe = g;
    this.probeBall = this._mesh(new THREE.SphereGeometry(PAIL.Rp, 40, 28), this.M.alu, g);
    this._mesh(cyl(0.004, 0.0045, 0.012, 16).translate(0, PAIL.Rp + 0.004, 0), this.M.nickel, g);
    const h = this._mesh(cyl(0.005, 0.005, 0.24, 20).translate(0, PAIL.Rp + 0.13, 0), this.M.acrylicSolid, g);
    h.userData.noAO = true; h.renderOrder = 7;
    this._mesh(cyl(0.0085, 0.0075, 0.06, 20).translate(0, PAIL.Rp + 0.27, 0), this.M.rubber, g);
  }
  setProbe(p) { if (this.probe) { this.probe.position.set(...p); this.probe.quaternion.setFromUnitVectors(Y, V3(...PROBE_DIR)); } }

  // ───────────────────────── i segni delle cariche ─────────────────────────
  _signs() {
    this.signMat = [1, -1].map((s) => new THREE.SpriteMaterial({ map: signTexture(s), depthWrite: false, transparent: true }));
    this.signPool = [];
    this.signGroup = new THREE.Group(); this.group.add(this.signGroup);
  }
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
  /** list: [{p: [x,y,z], d: [ux,uy,uz], L, k (0…1)}] */
  setArrows(list, res) {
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
    if (res) this.shafts.material.resolution.copy(res);
  }

  // ───────────────────────── la scintilla ─────────────────────────
  _spark() { this.spark = new Spark(this.group, { light: 1.6 }); }
}
