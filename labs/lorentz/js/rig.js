// rig.js — l'apparato in 3D: due bobine di Helmholtz sui loro piedi, il tubo a fascio filiforme sul supporto girevole con
// la scala dei gradi, dentro il cannone elettronico e la scaletta dei segni di misura, il fascio luminoso, gli elettroni
// e le frecce di v, F e B; l'alimentatore per tubi e quello delle bobine, i cavi con le spine a banana, un telo nero.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { Arrow } from '../../../shared/js/arrow.js';
import { COIL, TUBE } from './physics.js';

const MONO = '"Geist Mono Variable", Consolas, monospace';
const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 32) => new THREE.CylinderGeometry(r0, r1, h, seg);
const std = (o) => new THREE.MeshStandardMaterial(o);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/** Il centro delle bobine e della sfera. */
export const YC = 0.215;
const TUBE_SUP = [-0.5, 0.14, 0.38], COIL_SUP = [0.5, 0.14, -0.38];

function glowTexture() {
  return canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,0.75)'); r.addColorStop(0.45, 'rgba(255,255,255,0.18)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  }, { srgb: false });
}

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'Forza di Lorentz';
    this.M = {
      black: std({ color: '#17181b', metalness: 0.2, roughness: 0.5 }),
      former: std({ color: '#202226', metalness: 0.05, roughness: 0.55 }),
      dark: std({ color: '#2b2e33', metalness: 0.2, roughness: 0.5 }),
      panel: std({ color: '#d9dbdf', metalness: 0.15, roughness: 0.5 }),
      chrome: std({ color: '#e2e4e7', metalness: 1, roughness: 0.15 }),
      nickel: std({ color: '#b9bdc2', metalness: 1, roughness: 0.3 }),
      steel: std({ color: '#9ea3aa', metalness: 1, roughness: 0.32 }),
      red: std({ color: '#c62a1e', metalness: 0.1, roughness: 0.45 }),
      white: std({ color: '#f2f2ef', metalness: 0, roughness: 0.5 }),
      mica: std({ color: '#d8d2c0', metalness: 0, roughness: 0.6 }),
      felt: std({ color: '#0d0e10', metalness: 0, roughness: 0.95 }),
      redCable: std({ color: '#c0281d', metalness: 0, roughness: 0.55 }),
      blackCable: std({ color: '#1b1c1e', metalness: 0, roughness: 0.55 }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#f4f8ff', transparent: true, opacity: 0.12, roughness: 0.04, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }),
    };
    this.glowTex = glowTexture();
    this._buildBase();
    this.coils = [this._coil(COIL.R / 2), this._coil(-COIL.R / 2)];
    this._buildTube();
    this._buildBeam();
    this.supplies = { tube: this._supply(TUBE_SUP, 'tube'), coil: this._supply(COIL_SUP, 'coil') };
    this._buildArrows();
    this.cables = new THREE.Group(); this.group.add(this.cables);
  }
  _mesh(geo, mat, parent, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast && !mat.transparent; m.receiveShadow = true;
    (parent || this.group).add(m); return m;
  }
  _socket(parent, p, d, mat) {
    const m = this._mesh(cyl(0.0058, 0.0058, 0.012, 20), mat, parent);
    m.position.copy(p).addScaledVector(d, 0.006); m.quaternion.setFromUnitVectors(V3(0, 1, 0), d);
    this._mesh(cyl(0.0022, 0.0022, 0.0125, 12), this.M.black, m, false);
    return { p: p.clone().addScaledVector(d, 0.012), d: d.clone(), parent };
  }
  _glow(color, size, parent) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    s.scale.setScalar(size); s.renderOrder = 9; s.userData.noOutline = true; s.userData.noAO = true; (parent || this.group).add(s); return s;
  }

  // ───────────────────────────── base e telo ─────────────────────────────
  _buildBase() {
    this._mesh(new RoundedBoxGeometry(0.46, 0.012, 0.3, 2, 0.004).translate(0, 0.006, 0), this.M.dark);
    // il telo nero dietro, per vedere il fascio anche con la luce accesa
    const sc = this.screen = new THREE.Group(); this.group.add(sc);
    this._mesh(new RoundedBoxGeometry(0.74, 0.5, 0.008, 2, 0.003).translate(0, 0.27, -0.27), this.M.felt, sc);
    for (const s of [-1, 1]) {
      this._mesh(new RoundedBoxGeometry(0.03, 0.03, 0.12, 2, 0.004).translate(s * 0.33, 0.015, -0.27), this.M.black, sc);
      this._mesh(cyl(0.005, 0.005, 0.05, 12).translate(s * 0.33, 0.045, -0.262), this.M.steel, sc);
    }
  }

  // ───────────────────────────── bobine di Helmholtz ─────────────────────────────
  _coil(z) {
    const g = new THREE.Group(); g.position.set(0, YC, z); this.group.add(g);
    // la carcassa di plastica nera: l'anello interno e la flangia dalla parte del tubo; il rame resta in vista fuori
    const s = Math.sign(z);
    const prof = [[0.135, -0.0125], [0.1405, -0.0125], [0.1405, 0.0125], [0.135, 0.0125], [0.135, -0.0125]].map(([r, y]) => new THREE.Vector2(r, y));
    this._mesh(new THREE.LatheGeometry(prof, 128).rotateX(Math.PI / 2), this.M.former, g);
    this._mesh(new THREE.RingGeometry(0.135, 0.1665, 128).translate(0, 0, 0.0012).rotateY(s > 0 ? Math.PI : 0).translate(0, 0, -s * 0.0118), std({ color: '#202226', metalness: 0.05, roughness: 0.55, side: THREE.DoubleSide }), g);
    for (let k = 0; k < 4; k++) {
      const a = (k + 0.5) * (Math.PI / 2), c = this._mesh(new RoundedBoxGeometry(0.014, 0.008, 0.027, 2, 0.002), this.M.former, g);
      c.position.set(Math.cos(a) * 0.1665, Math.sin(a) * 0.1665, 0); c.rotation.z = a - Math.PI / 2;
    }
    // l'avvolgimento di rame: strati e spire si vedono come righe sottili
    if (!this._windTex) {
      this._windTex = canvasTexture(8, 64, (c) => {
        const gr = c.createLinearGradient(0, 0, 0, 64);
        gr.addColorStop(0, '#5a2c14'); gr.addColorStop(0.18, '#d08a56'); gr.addColorStop(0.5, '#f0b183'); gr.addColorStop(0.82, '#c27a46'); gr.addColorStop(1, '#5a2c14');
        c.fillStyle = gr; c.fillRect(0, 0, 8, 64);
      }, { repeat: true });
      this._windTex.wrapS = this._windTex.wrapT = THREE.RepeatWrapping; this._windTex.repeat.set(1, 76);
    }
    const wp = [[0.1405, -0.0105], [0.1635, -0.0105], [0.1635, 0.0105], [0.1405, 0.0105], [0.1405, -0.0105]].map(([r, y]) => new THREE.Vector2(r, y));
    this._mesh(new THREE.LatheGeometry(wp, 160).rotateX(Math.PI / 2), std({ map: this._windTex, color: '#ffffff', metalness: 0.85, roughness: 0.34 }), g);
    // la targhetta
    const lab = canvasTexture(512, 128, (c) => {
      c.fillStyle = '#e9e7e1'; c.fillRect(0, 0, 512, 128); c.fillStyle = '#23272d'; c.font = `600 40px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(`n = ${COIL.n}   R = ${COIL.R * 1000} mm`, 256, 66);
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.015), std({ map: lab, roughness: 0.5 }));
    plate.position.set(0, 0.152, z > 0 ? 0.0107 : -0.0107); if (z < 0) plate.rotation.y = Math.PI; plate.userData.noOutline = true; g.add(plate);
    // il piede, con le due boccole in cima
    const foot = new THREE.Group(); foot.position.set(0, 0, z); this.group.add(foot);
    this._mesh(new RoundedBoxGeometry(0.2, 0.038, 0.034, 2, 0.004).translate(0, 0.012 + 0.019, 0), this.M.black, foot);
    this._mesh(new RoundedBoxGeometry(0.05, 0.03, 0.03, 2, 0.003).translate(0, 0.05 + 0.006, 0), this.M.black, foot);
    const T = [this._socket(foot, V3(-0.085, 0.05, 0), V3(0, 1, 0), this.M.black), this._socket(foot, V3(0.085, 0.05, 0), V3(0, 1, 0), this.M.red)];
    return { g, foot, T };
  }

  // ───────────────────────────── il tubo ─────────────────────────────
  _buildTube() {
    // il supporto: una colonnina con la scala dei gradi fissa e la parte girevole che porta il tubo
    this._mesh(cyl(0.03, 0.034, 0.008, 40).translate(0, 0.016, 0), this.M.black);
    this._mesh(cyl(0.011, 0.011, 0.06, 24).translate(0, 0.05, 0), this.M.steel);
    const scale = canvasTexture(512, 512, (c) => {
      c.fillStyle = '#ecebe6'; c.beginPath(); c.arc(256, 256, 256, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#23272d'; c.fillStyle = '#23272d'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let d = -90; d <= 90; d += 5) {
        // 0° verso +x (il fascio perpendicolare al campo), angoli positivi verso −z
        const a = (-d * Math.PI) / 180, r0 = d % 30 === 0 ? 196 : 222;
        c.lineWidth = d % 30 === 0 ? 4 : 2; c.beginPath(); c.moveTo(256 + Math.cos(a) * r0, 256 + Math.sin(a) * r0); c.lineTo(256 + Math.cos(a) * 250, 256 + Math.sin(a) * 250); c.stroke();
        if (d % 30 === 0) { c.save(); c.translate(256 + Math.cos(a) * 160, 256 + Math.sin(a) * 160); c.rotate(a + Math.PI / 2); c.font = `600 36px ${MONO}`; c.fillText(String(Math.abs(d)), 0, 0); c.restore(); }
      }
    }, { aniso: 8 });
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.042, 64).rotateX(-Math.PI / 2), std({ map: scale, roughness: 0.55 }));
    dial.position.y = 0.0805; dial.userData.noOutline = true; dial.receiveShadow = true; this.group.add(dial);
    this._mesh(cyl(0.043, 0.043, 0.004, 64).translate(0, 0.078, 0), this.M.black);
    // le boccole del tubo: anodo (+) e catodo (−), sulla scatoletta accanto al supporto
    this._mesh(new RoundedBoxGeometry(0.03, 0.024, 0.05, 2, 0.003).translate(-0.058, 0.024, 0), this.M.black);
    this.tubeT = [this._socket(this.group, V3(-0.058, 0.036, 0.012), V3(0, 1, 0), this.M.red), this._socket(this.group, V3(-0.058, 0.036, -0.012), V3(0, 1, 0), this.M.black)];
    // la parte girevole
    const t = this.tube = new THREE.Group(); this.group.add(t);
    this._mesh(cyl(0.028, 0.03, 0.03, 40).translate(0, 0.0965, 0), this.M.black, t);
    this._mesh(new THREE.BoxGeometry(0.012, 0.002, 0.003).translate(0.036, 0.0815, 0), this.M.red, t);
    this._mesh(new THREE.BoxGeometry(0.008, 0.012, 0.003).translate(0.031, 0.087, 0), this.M.black, t);
    const neckTop = YC - Math.sqrt(TUBE.R ** 2 - 0.017 ** 2);
    this.glassParts = [];
    const neck = this._mesh(cyl(0.017, 0.017, neckTop - 0.111 + 0.004, 32, 1).translate(0, (neckTop + 0.111) / 2, 0), this.M.glass, t, false);
    const bulb = this._mesh(new THREE.SphereGeometry(TUBE.R, 96, 64).translate(0, YC, 0), this.M.glass, t, false);
    for (const m of [neck, bulb]) { m.renderOrder = 6; m.userData.noAO = true; m.userData.noOutline = true; this.glassParts.push(m); }
    // il cannone: catodo dentro il cilindro di Wehnelt, l'anodo forato; i sostegni dal piede di vetro
    const gy = YC + TUBE.gunY, gun = this.gun = new THREE.Group(); t.add(gun);
    this._mesh(cyl(0.0068, 0.0068, 0.014, 24).rotateZ(Math.PI / 2).translate(-0.028, gy, 0), this.M.nickel, gun);
    this._mesh(cyl(0.0055, 0.0055, 0.016, 24).rotateZ(Math.PI / 2).translate(-0.01, gy, 0), this.M.nickel, gun);
    this._mesh(new THREE.TorusGeometry(0.0055, 0.0009, 8, 24).rotateY(Math.PI / 2).translate(-0.002, gy, 0), this.M.nickel, gun);
    this._mesh(cyl(0.0062, 0.0062, 0.0012, 24).rotateZ(Math.PI / 2).translate(-0.0185, gy, 0), this.M.mica, gun);
    const stemTop = YC - 0.066;
    this._mesh(cyl(0.006, 0.012, stemTop - neckTop + 0.012, 20).translate(0, (stemTop + neckTop - 0.012) / 2, 0), this.M.glass, t, false).userData.noAO = true;
    for (const [x, z] of [[-0.028, 0.004], [-0.028, -0.004], [-0.01, 0.003], [-0.01, -0.003]]) {
      const a = V3(x * 0.3, stemTop, z * 0.8), b = V3(x, gy - 0.005, z), d = b.clone().sub(a);
      const w = this._mesh(cyl(0.0005, 0.0005, d.length(), 6), this.M.nickel, gun, false);
      w.position.copy(a).add(b).multiplyScalar(0.5); w.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
    }
    this.cathode = this._glow('#ff8a3c', 0.012, gun); this.cathode.position.set(-0.033, gy, 0);
    // la scaletta dei segni: un'asta di vetro dietro il piano del fascio, con le traversine fluorescenti
    this._mesh(cyl(0.0009, 0.0009, gy + 0.106 - stemTop, 8).translate(0.002, (gy + 0.106 + stemTop) / 2, -0.007), this.M.nickel, t, false);
    this.marks = TUBE.marks.map((D) => {
      this._mesh(cyl(0.0008, 0.0008, 0.0062, 8).rotateX(Math.PI / 2).translate(0, gy + D, -0.0039), this.M.nickel, t, false);
      const tip = this._mesh(new THREE.SphereGeometry(0.0011, 12, 8).translate(0, gy + D, -0.0007), std({ color: '#cfe6d8', emissive: '#7dffb0', emissiveIntensity: 0, roughness: 0.5 }), t, false);
      const glow = this._glow('#8dffc0', 0.012, t); glow.position.set(0, gy + D, -0.0007); glow.visible = false;
      return { D, tip, glow };
    });
  }
  /** Il tubo girato di alpha attorno alla verticale; on: filamento acceso. */
  setTube(alpha, on) {
    this.tube.rotation.y = alpha;
    this.cathode.visible = on;
  }

  // ───────────────────────────── il fascio ─────────────────────────────
  _buildBeam() {
    // il fascio: il gas che si illumina attorno al cammino degli elettroni. Tre strati sommati, ciascuno con la luce che
    // cala come una gaussiana allontanandosi dall'asse (invece del bordo netto delle linee): un nucleo morbido, un
    // alone azzurro-viola e una foschia larga e tenue. Gli strati larghi usano un punto ogni 4 o 8, che basta.
    const mk = (w, op, K, step, rgb) => {
      const mat = new LineMaterial({ vertexColors: true, linewidth: w, worldUnits: true, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace(/if \( norm > 0\.5 \) \{\s*discard;\s*\}/, `if ( norm > 0.5 ) discard;\n alpha *= exp( -${K.toFixed(1)} * norm * norm );`); };
      mat.customProgramCacheKey = () => `beam-${K}`;
      const l = new LineSegments2(new LineSegmentsGeometry(), mat);
      l.frustumCulled = false; l.renderOrder = 8; l.userData.noOutline = true; l.userData.noAO = true; l.position.y = YC; this.group.add(l);
      return { l, step, rgb };
    };
    this.beamLayers = [mk(0.0045, 0.2, 12, 1, [0.46, 0.76, 1]), mk(0.016, 0.075, 9, 4, [0.2, 0.38, 1]), mk(0.04, 0.032, 6, 8, [0.22, 0.3, 0.95])];
    this.spot = this._glow('#7dff9a', 0.026); this.spot.visible = false; this.spot.material.opacity = 0.75;
    this.exitGlow = this._glow('#7ec8ff', 0.012); this.exitGlow.visible = false;
    // gli elettroni: palline gialle con un alone, ben distinte dal fascio azzurro
    const eGeo = new THREE.SphereGeometry(0.0021, 16, 12), eMat = new THREE.MeshBasicMaterial({ color: '#ffd84a', toneMapped: false });
    this.electrons = Array.from({ length: 7 }, () => {
      const e = new THREE.Mesh(eGeo, eMat); e.renderOrder = 10; e.userData.noAO = true; e.userData.noOutline = true; e.visible = false; this.group.add(e);
      const h = this._glow('#ffc23a', 0.011, e); h.material.opacity = 0.7; return e;
    });
  }
  /** Il fascio lungo la traiettoria tr (coordinate dal centro della sfera); I0: luminosità (0…1). */
  setBeam(tr, I0) {
    // visible deve essere proprio false: three.js nasconde un oggetto solo con === false
    const show = !!(tr && I0 > 0);
    for (const L of this.beamLayers) L.l.visible = show;
    this.spot.visible = show && tr.end === 'glass';
    this.exitGlow.visible = show;
    if (!show) { for (const m of this.marks) { m.glow.visible = false; m.tip.material.emissiveIntensity = 0; } return; }
    const p = tr.pts, n = p.length / 3;
    const bright = (s) => I0 * Math.exp(-s / 0.9) * Math.min(1, 0.25 + s / 0.004);
    for (const { l, step, rgb } of this.beamLayers) {
      const idx = []; for (let i = 0; i < n - 1; i += step) idx.push(i); idx.push(n - 1);
      const pos = [], col = [];
      for (let q = 0; q + 1 < idx.length; q++) {
        const a = idx[q], b = idx[q + 1];
        pos.push(p[3 * a], p[3 * a + 1], p[3 * a + 2], p[3 * b], p[3 * b + 1], p[3 * b + 2]);
        for (const j of [a, b]) { const k = bright(tr.s[j]); col.push(rgb[0] * k, rgb[1] * k, rgb[2] * k); }
      }
      l.geometry.dispose(); l.geometry = new LineSegmentsGeometry().setPositions(pos).setColors(col);
    }
    if (tr.end === 'glass') this.spot.position.set(p[3 * n - 3], p[3 * n - 2] + YC, p[3 * n - 1]);
    this.exitGlow.position.set(p[0], p[1] + YC, p[2]); this.exitGlow.material.opacity = 0.6 * I0;
    // le traversine si accendono dove il fascio le colpisce
    for (const m of this.marks) {
      const hit = tr.D !== null && Math.abs(tr.D - m.D) < 0.0016;
      m.glow.visible = hit; m.tip.material.emissiveIntensity = hit ? 2.2 : 0;
    }
  }
  /** Gli elettroni al rallentatore: frazioni u (0…1) del cammino. */
  setElectrons(tr, us) {
    this.electrons.forEach((e, k) => {
      const u = us[k]; e.visible = !!tr && u !== undefined;
      if (!e.visible) return;
      const q = this.pointAt(tr, u); e.position.set(q[0], q[1] + YC, q[2]);
    });
  }
  /** Punto e tangente alla frazione u del cammino. */
  pointAt(tr, u) {
    const s = tr.s, L = s[s.length - 1] * u;
    let lo = 0, hi = s.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] < L) lo = m; else hi = m; }
    const k = s[hi] > s[lo] ? (L - s[lo]) / (s[hi] - s[lo]) : 0, p = tr.pts;
    const a = 3 * lo, b = 3 * hi;
    return [p[a] + (p[b] - p[a]) * k, p[a + 1] + (p[b + 1] - p[a + 1]) * k, p[a + 2] + (p[b + 2] - p[a + 2]) * k, p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
  }

  // ───────────────────────────── frecce ─────────────────────────────
  _arrow(color) {
    const a = new Arrow(V3(0, 1, 0), V3(0, 0, 0), 0.05, color, 0.012);
    a.traverse((o) => { o.userData.noOutline = true; o.userData.noAO = true; });
    a.visible = false; a.renderOrder = 10; this.group.add(a);
    return a;
  }
  _buildArrows() { this.arrows = { v: this._arrow('#e2a400'), F: this._arrow('#d2402a'), B: this._arrow('#2a56b8') }; }
  setArrow(a, show, p, d) {
    const L = d ? d.length() : 0;
    a.visible = show && L > 0.004;
    if (!a.visible) return;
    a.position.copy(p); a.setDirection(d.clone().normalize());
    a.setLength(L, Math.min(0.009, L * 0.4));
  }

  // ───────────────────────────── alimentatori e cavi ─────────────────────────────
  _supply(at, kind) {
    const g = new THREE.Group(); this.group.add(g);
    const W = 0.24, H = 0.11, D = 0.2;
    this._mesh(new RoundedBoxGeometry(W, H, D, 3, 0.008).translate(0, H / 2 + 0.008, 0), this.M.panel, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this._mesh(cyl(0.008, 0.009, 0.008, 16).translate(sx * (W / 2 - 0.02), 0.004, sz * (D / 2 - 0.02)), this.M.black, g);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 470;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.008, H - 0.004), new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.3, roughness: 0.5 }));
    face.position.set(0, H / 2 + 0.008, D / 2 + 0.0006); g.add(face);
    const knob = this._mesh(cyl(0.011, 0.012, 0.014, 32).rotateX(Math.PI / 2), this.M.black, g); knob.position.set(0.064, 0.045, D / 2 + 0.007);
    this._mesh(cyl(0.011, 0.012, 0.014, 32).rotateX(Math.PI / 2), this.M.black, g).position.set(0.03, 0.045, D / 2 + 0.007);
    this._mesh(new THREE.BoxGeometry(0.0016, 0.007, 0.002).translate(0, 0.005, 0.0075), this.M.white, knob, false);
    const term = {};
    for (const [id, x, mat] of [['plus', 0.088, this.M.red], ['minus', 0.108, this.M.black]]) {
      this._mesh(cyl(0.0055, 0.0055, 0.012, 20).rotateX(Math.PI / 2).translate(x, 0.03, D / 2 + 0.006), mat, g);
      term[id] = { p: V3(x, 0.03, D / 2 + 0.012), d: V3(0, 0, 1), parent: g };
    }
    g.position.set(at[0], 0, at[1]); g.rotation.y = at[2];
    return { g, cv, tex, knob, term, kind, key: '' };
  }
  /** a, b: le due letture; set: il valore impostato (0…1 della manopola). */
  drawSupply(sup, { a, b, on, title, sub, units, digits, set }) {
    const key = `${a}|${b}|${on}|${sub}|${set.toFixed(3)}`;
    if (key === sup.key) return;
    sup.key = key;
    const c = sup.cv.getContext('2d'), W = 1024;
    c.fillStyle = '#cfd2d6'; c.fillRect(0, 0, W, 470);
    const disp = (x, y, w, h, v, d, unit, col) => {
      c.fillStyle = '#120f0e'; c.beginPath(); c.roundRect(x, y, w, h, 12); c.fill();
      c.font = `600 ${h * 0.62}px ${MONO}`; c.textAlign = 'right'; c.textBaseline = 'middle';
      c.fillStyle = on ? col : 'rgba(110,40,30,0.5)'; c.shadowColor = on ? col : 'transparent'; c.shadowBlur = on ? 16 : 0;
      c.fillText(on ? Math.abs(v).toFixed(d) : '- - - -', x + w - 90, y + h / 2 + 4); c.shadowBlur = 0;
      c.font = `600 ${h * 0.3}px ${MONO}`; c.textAlign = 'left'; c.fillText(unit, x + w - 78, y + h / 2 + 6);
    };
    disp(40, 46, 420, 150, a, digits[0], units[0], '#ff4632');
    disp(500, 46, 440, 150, b, digits[1], units[1], '#46ff82');
    c.textBaseline = 'alphabetic';
    c.fillStyle = '#3a3f46'; c.font = `700 30px ${FONT}`; c.textAlign = 'left'; c.fillText(title, 40, 350);
    c.font = `500 25px ${MONO}`; c.fillStyle = '#5b626c'; c.fillText(sub, 40, 405);
    c.textAlign = 'center'; c.font = `700 40px ${MONO}`; c.fillStyle = '#c62a1e'; c.fillText('+', 900, 335); c.fillStyle = '#17181b'; c.fillText('−', 988, 335);
    c.fillStyle = on ? '#ff4b2e' : '#7a4a42'; c.beginPath(); c.arc(960, 252, 12, 0, Math.PI * 2); c.fill();
    sup.tex.needsUpdate = true;
    sup.knob.rotation.z = 2.3 - set * 4.6;
  }
  /** Un cavo con le spine a banana fra a e b ({p, d} di mondo); sag: steso sul tavolo, altrimenti un ponticello. */
  cable(a, b, color, side = 1, sag = true) {
    const R = 0.0026, pa = a.p.clone(), pb = b.p.clone();
    const a1 = pa.clone().addScaledVector(a.d, 0.026), b1 = pb.clone().addScaledVector(b.d, 0.026);
    const span = V3(b1.x - a1.x, 0, b1.z - a1.z), len = span.length(), nrm = V3(-span.z, 0, span.x).normalize();
    let pts;
    if (sag) {
      const mid = a1.clone().lerp(b1, 0.5).addScaledVector(nrm, side * Math.min(0.08, 0.15 * len)); mid.y = R;
      const bend = (p1, toward) => { const h = V3(toward.x - p1.x, 0, toward.z - p1.z), L = h.length(); return p1.clone().addScaledVector(h, Math.min(0.04, 0.3 * L) / Math.max(1e-6, L)).setY(Math.max(R, p1.y * 0.7)); };
      const ba = bend(a1, mid), bb = bend(b1, mid), qa = ba.clone().lerp(mid, 0.5).setY(R), qb = bb.clone().lerp(mid, 0.5).setY(R);
      pts = [pa, a1, ba, qa, mid, qb, bb, b1, pb];
    } else {
      const mid = a1.clone().lerp(b1, 0.5); mid.y = Math.max(0.018, mid.y - 0.02 - 0.25 * len); mid.addScaledVector(nrm, 0.012 * side);
      pts = [pa, a1, mid, b1, pb];
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this._mesh(new THREE.TubeGeometry(curve, 160, R, 8, false), color === 'red' ? this.M.redCable : this.M.blackCable, this.cables);
    const PLUG = [[0, 0], [0.0021, 0], [0.0021, 0.0013], [0.0033, 0.0016], [0.004, 0.0032], [0.0041, 0.006], [0.0038, 0.0064], [0.0041, 0.0068], [0.0041, 0.0115], [0.0038, 0.0119], [0.0041, 0.0123], [0.0041, 0.0135], [0.0033, 0.016], [0.0027, 0.0195], [0.0026, 0.021]].map(([r, y]) => new THREE.Vector2(r, y));
    for (const [p, d] of [[pa, a.d], [pb, b.d]]) {
      const plug = this._mesh(new THREE.LatheGeometry(PLUG, 18), color === 'red' ? this.M.red : this.M.black, this.cables);
      plug.position.copy(p); plug.quaternion.setFromUnitVectors(V3(0, 1, 0), d);
    }
  }
  /** I cavi: rev scambia i due cavi delle bobine ai morsetti dell'alimentatore. */
  wire(rev) {
    for (const m of [...this.cables.children]) { this.cables.remove(m); m.geometry.dispose(); }
    this.group.updateMatrixWorld(true);
    const w = (t) => ({ p: t.p.clone().applyMatrix4(t.parent.matrixWorld), d: t.d.clone().transformDirection(t.parent.matrixWorld) });
    const ts = this.supplies.tube.term, cs = this.supplies.coil.term;
    this.cable(w(ts.plus), w(this.tubeT[0]), 'red', -1);
    this.cable(w(ts.minus), w(this.tubeT[1]), 'black', -1);
    // le bobine in serie: dall'alimentatore alla bobina davanti, poi a quella dietro, e di nuovo all'alimentatore
    const [front, back] = this.coils;
    this.cable(w(cs[rev ? 'minus' : 'plus']), w(front.T[1]), rev ? 'black' : 'red', 1);
    this.cable(w(front.T[0]), w(back.T[0]), 'black', 1, false);
    this.cable(w(back.T[1]), w(cs[rev ? 'plus' : 'minus']), rev ? 'red' : 'black', -1);
  }
  anchors() {
    return {
      tube: V3(0, YC + TUBE.R + 0.012, 0), coil: V3(0.17, YC + 0.06, COIL.R / 2 + 0.012), gun: V3(-0.03, YC + TUBE.gunY, 0),
      tubeSup: V3(TUBE_SUP[0], 0.14, TUBE_SUP[1]), coilSup: V3(COIL_SUP[0], 0.14, COIL_SUP[1]), scale: V3(0.03, 0.082, 0.03),
    };
  }
}
