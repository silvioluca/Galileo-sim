// rig.js — gli apparati in 3D delle tre esperienze.
// 1. Una guida d'alluminio con il righello; su un carrello la bobina (rocchetto con le flange quadrate e l'avvolgimento
//    di rame), su un altro il magnete cilindrico rosso e blu, tenuto da un'asta che lo lascia entrare nel foro.
// 2. Un giogo di ferro con due magneti affacciati; fra i poli una bobina rettangolare su un asse con la manovella,
//    gli anelli (o il commutatore) e le spazzole.
// 3. Un telaio con tre tubi verticali (rame, alluminio, plexiglas), la piastrina che trattiene i magneti, le
//    fotocellule all'uscita e il cronometro.
// Il galvanometro a zero centrale serve alle prime due; i cavi hanno le spine a banana.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { Arrow } from '../../../shared/js/arrow.js';
import { BAR, BOBBIN, COILS, GEN, DROP, NEO } from './physics.js';

const MONO = '"Geist Mono Variable", Consolas, monospace';
const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 32, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);
const std = (o) => new THREE.MeshStandardMaterial(o);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/** 1: altezza dell'asse della bobina; posizione della bobina quando si muove il magnete; asta del magnete. */
export const YA = 0.074, XC0 = 0.16, XM0 = -0.06, ROD = 0.2;
/** 2: altezza dell'asse dell'alternatore. */
export const YG = 0.11;
/** 3: bocca dei tubi, loro ascisse. */
export const YT = 0.59, TX = [-0.08, 0, 0.08];

function glowTexture() {
  return canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,255,255,0.7)'); r.addColorStop(0.5, 'rgba(255,255,255,0.15)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  }, { srgb: false });
}
function letterTexture(t, col) {
  return canvasTexture(128, 128, (g) => {
    g.font = `800 92px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 12; g.strokeStyle = 'rgba(255,255,255,0.95)'; g.strokeText(t, 64, 70); g.fillStyle = col; g.fillText(t, 64, 70);
  });
}

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'Faraday-Neumann-Lenz';
    this.M = {
      black: std({ color: '#17181b', metalness: 0.2, roughness: 0.5 }),
      plastic: std({ color: '#2a2d32', metalness: 0.05, roughness: 0.55 }),
      grey: std({ color: '#4a4f57', metalness: 0.1, roughness: 0.5 }),
      panel: std({ color: '#d9dbdf', metalness: 0.15, roughness: 0.5 }),
      alu: std({ color: '#c3c7cc', metalness: 1, roughness: 0.34 }),
      steel: std({ color: '#9ea3aa', metalness: 1, roughness: 0.3 }),
      iron: std({ color: '#3d4148', metalness: 0.85, roughness: 0.45 }),
      nickel: std({ color: '#cdd0d4', metalness: 1, roughness: 0.2 }),
      brass: std({ color: '#c9a24e', metalness: 1, roughness: 0.28 }),
      copper: std({ color: '#c77b4f', metalness: 1, roughness: 0.3, side: THREE.DoubleSide }),
      aluTube: std({ color: '#cfd2d6', metalness: 1, roughness: 0.32, side: THREE.DoubleSide }),
      carbon: std({ color: '#26272a', metalness: 0.1, roughness: 0.85 }),
      red: std({ color: '#c62a1e', metalness: 0.1, roughness: 0.45 }),
      blue: std({ color: '#2456b8', metalness: 0.1, roughness: 0.45 }),
      white: std({ color: '#f2f2ef', metalness: 0, roughness: 0.5 }),
      wood: std({ color: '#b88a5a', metalness: 0, roughness: 0.62 }),
      foam: std({ color: '#1d1e20', metalness: 0, roughness: 0.95 }),
      redCable: std({ color: '#c0281d', metalness: 0, roughness: 0.55 }),
      blackCable: std({ color: '#1b1c1e', metalness: 0, roughness: 0.55 }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#f4f8ff', transparent: true, opacity: 0.14, roughness: 0.05, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }),
      acrylic: new THREE.MeshPhysicalMaterial({ color: '#eef6ff', transparent: true, opacity: 0.22, roughness: 0.06, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }),
    };
    this.glowTex = glowTexture();
    this.windTex = canvasTexture(8, 64, (c) => {
      const gr = c.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, '#5a2c14'); gr.addColorStop(0.18, '#d08a56'); gr.addColorStop(0.5, '#f0b183'); gr.addColorStop(0.82, '#c27a46'); gr.addColorStop(1, '#5a2c14');
      c.fillStyle = gr; c.fillRect(0, 0, 8, 64);
    }, { repeat: true });
    this.windTex.wrapS = this.windTex.wrapT = THREE.RepeatWrapping;
    this.cables = new THREE.Group(); this.group.add(this.cables);
    this._buildGalvo();
    this._buildE1();
    this._buildE2();
    this._buildE3();
    this.exp = '';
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
  _arrow(color, parent) {
    const a = new Arrow(V3(0, 1, 0), V3(0, 0, 0), 0.05, color, 0.012);
    a.traverse((o) => { o.userData.noOutline = true; o.userData.noAO = true; });
    a.visible = false; a.renderOrder = 10; (parent || this.group).add(a);
    return a;
  }
  setArrow(a, show, p, d) {
    const L = d ? d.length() : 0;
    a.visible = !!show && L > 0.003;
    if (!a.visible) return;
    if (p) a.position.copy(p);
    a.setDirection(d.clone().normalize());
    a.setLength(L, Math.min(0.009, L * 0.4));
  }
  _letter(t, col, size, parent) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: letterTexture(t, col), transparent: true, depthWrite: false, depthTest: false }));
    s.scale.setScalar(size); s.renderOrder = 11; s.userData.noOutline = true; s.userData.noAO = true; s.visible = false; (parent || this.group).add(s); return s;
  }

  // ───────────────────────────── il galvanometro ─────────────────────────────
  _buildGalvo() {
    const g = this.galvo = new THREE.Group(); this.group.add(g);
    const W = 0.17, H = 0.135, D = 0.075, f = D / 2;
    this._mesh(new RoundedBoxGeometry(W, H, D, 3, 0.008).translate(0, 0.006 + H / 2, 0), this.M.panel, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this._mesh(cyl(0.007, 0.008, 0.006, 16).translate(sx * (W / 2 - 0.016), 0.003, sz * (D / 2 - 0.014)), this.M.black, g);
    // il quadrante: arco di ±45°, perno 3,5 cm sopra il bordo inferiore
    this.dialCv = document.createElement('canvas'); this.dialCv.width = 1024; this.dialCv.height = 580;
    this.dialTex = new THREE.CanvasTexture(this.dialCv); this.dialTex.colorSpace = THREE.SRGBColorSpace; this.dialTex.anisotropy = 8;
    const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.085), std({ map: this.dialTex, roughness: 0.6 }));
    dial.position.set(0, 0.08, f + 0.0008); dial.userData.noOutline = true; g.add(dial);
    for (const [w, h, x, y] of [[0.158, 0.004, 0, 0.1245], [0.158, 0.004, 0, 0.0355], [0.004, 0.093, -0.077, 0.08], [0.004, 0.093, 0.077, 0.08]]) this._mesh(new THREE.BoxGeometry(w, h, 0.007).translate(x, y, f + 0.003), this.M.black, g);
    const piv = this.pivot = new THREE.Group(); piv.position.set(0, 0.045, f + 0.003); g.add(piv);
    this._mesh(new THREE.BoxGeometry(0.0011, 0.072, 0.0006).translate(0, 0.036, 0), this.M.black, piv, false);
    this._mesh(new THREE.BoxGeometry(0.0013, 0.012, 0.0007).translate(0, 0.068, 0), this.M.red, piv, false);
    this._mesh(new THREE.BoxGeometry(0.0035, 0.016, 0.0008).translate(0, -0.006, 0), this.M.black, piv, false);
    this._mesh(cyl(0.0032, 0.0032, 0.003, 20).rotateX(Math.PI / 2), this.M.black, piv, false);
    const glass = this._mesh(new THREE.PlaneGeometry(0.15, 0.085), this.M.glass, g, false);
    glass.position.set(0, 0.08, f + 0.0066); glass.renderOrder = 6; glass.userData.noAO = true; glass.userData.noOutline = true;
    // le boccole e il commutatore della portata
    this.galvoT = { minus: this._socket(g, V3(-0.045, 0.02, f), V3(0, 0, 1), this.M.black), plus: this._socket(g, V3(0.045, 0.02, f), V3(0, 0, 1), this.M.red) };
    this.rangeKnob = this._mesh(cyl(0.008, 0.009, 0.01, 28).rotateX(Math.PI / 2), this.M.black, g); this.rangeKnob.position.set(0, 0.02, f + 0.005);
    this._mesh(new THREE.BoxGeometry(0.0014, 0.006, 0.0015).translate(0, 0.004, 0.0052), this.M.white, this.rangeKnob, false);
    this.dialKey = '';
  }
  /** Il quadrante per la portata data (mA). */
  drawDial(range) {
    if (this.dialKey === String(range)) return;
    this.dialKey = String(range);
    const c = this.dialCv.getContext('2d'), W = 1024, Hh = 580, px = W / 0.15, cx = 512, cy = (0.1225 - 0.045) * px, R = 0.068 * px;
    c.fillStyle = '#f4f2ec'; c.fillRect(0, 0, W, Hh);
    const ua = range < 1 ? 1000 : 1, unit = range < 1 ? 'µA' : 'mA', full = range * ua;
    c.strokeStyle = '#1d2026'; c.fillStyle = '#1d2026'; c.lineCap = 'round';
    c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2 - Math.PI / 4, -Math.PI / 2 + Math.PI / 4); c.stroke();
    c.beginPath(); c.arc(cx, cy, R - 34, -Math.PI / 2 - Math.PI / 4, -Math.PI / 2 + Math.PI / 4); c.lineWidth = 1.5; c.stroke();
    for (let k = -50; k <= 50; k++) {
      const a = (k / 50) * (Math.PI / 4), major = k % 10 === 0, mid = k % 5 === 0, r0 = major ? R - 44 : mid ? R - 34 : R - 22;
      c.lineWidth = major ? 4 : 2; c.beginPath(); c.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0); c.lineTo(cx + Math.sin(a) * R, cy - Math.cos(a) * R); c.stroke();
      if (k % 25 === 0) {
        const v = (k / 50) * full, t = Math.abs(v) < 1e-9 ? '0' : (v > 0 ? '+' : '−') + String(Math.round(Math.abs(v) * 100) / 100).replace('.', ',');
        c.font = `600 40px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, cx + Math.sin(a) * (R - 82), cy - Math.cos(a) * (R - 82));
      }
    }
    c.fillStyle = '#c62a1e'; c.fillRect(cx - 2, cy - R - 6, 4, 50);
    c.fillStyle = '#1d2026'; c.font = `700 44px ${FONT}`; c.textAlign = 'center'; c.fillText(unit, cx, cy - R * 0.42);
    c.font = `500 24px ${MONO}`; c.fillStyle = '#5b626c'; c.textAlign = 'left'; c.fillText('ZERO CENTRALE', 30, Hh - 30);
    c.textAlign = 'right'; c.fillText('Ri 1 kΩ', W - 30, Hh - 30);
    this.dialTex.needsUpdate = true;
    this.rangeKnob.rotation.z = { 0.3: 0.9, 1: 0, 3: -0.9 }[range] ?? 0;
  }
  /** x: frazione del fondo scala (±1,1 ai fermi). */
  setNeedle(x) { this.pivot.rotation.z = -x * (Math.PI / 4); }

  // ───────────────────────────── 1. magnete e bobina ─────────────────────────────
  _buildE1() {
    const e = this.e1 = new THREE.Group(); this.group.add(e);
    // la guida, con il righello sul fianco
    const x0 = -0.42, x1 = 0.32;
    this._mesh(new RoundedBoxGeometry(x1 - x0, 0.02, 0.045, 2, 0.003).translate((x0 + x1) / 2, 0.01, 0), this.M.alu, e);
    this._mesh(new THREE.BoxGeometry(x1 - x0 - 0.004, 0.003, 0.006).translate((x0 + x1) / 2, 0.0195, 0), this.M.grey, e, false);
    for (const x of [x0 + 0.04, x1 - 0.04]) this._mesh(new RoundedBoxGeometry(0.03, 0.006, 0.07, 2, 0.002).translate(x, 0.003, 0), this.M.black, e);
    const rul = canvasTexture(2048, 64, (c) => {
      c.fillStyle = '#f1efe8'; c.fillRect(0, 0, 2048, 64); c.fillStyle = '#23272d'; c.strokeStyle = '#23272d';
      const n = Math.round((x1 - x0) * 1000), k = 2048 / n;
      for (let mm = 0; mm <= n; mm++) {
        const L = mm % 10 === 0 ? 26 : mm % 5 === 0 ? 18 : 10; c.lineWidth = mm % 10 === 0 ? 2.2 : 1.2;
        c.beginPath(); c.moveTo(mm * k, 0); c.lineTo(mm * k, L); c.stroke();
        if (mm % 50 === 0 && mm > 0 && mm < n) { c.font = `600 26px ${MONO}`; c.textAlign = 'center'; c.fillText(String(mm / 10), mm * k, 50); }
      }
    }, { aniso: 8 });
    const ruler = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 0.0125), std({ map: rul, roughness: 0.6 }));
    ruler.position.set((x0 + x1) / 2, 0.0105, 0.0226); ruler.userData.noOutline = true; ruler.receiveShadow = true; e.add(ruler);

    // il carrello della bobina, con il rocchetto
    const cg = this.coilG = new THREE.Group(); e.add(cg);
    this._mesh(new RoundedBoxGeometry(0.075, 0.012, 0.06, 2, 0.003).translate(0, 0.026, 0), this.M.black, cg);
    const half = BOBBIN.Lw / 2, ft = 0.005, fs = 0.084;
    const sh = new THREE.Shape(); sh.moveTo(-fs / 2, -fs / 2); sh.lineTo(fs / 2, -fs / 2); sh.lineTo(fs / 2, fs / 2); sh.lineTo(-fs / 2, fs / 2); sh.closePath();
    const hole = new THREE.Path(); hole.absarc(0, 0, BOBBIN.a0, 0, Math.PI * 2, true); sh.holes.push(hole);
    const flGeo = new THREE.ExtrudeGeometry(sh, { depth: ft, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2, curveSegments: 48 }).translate(0, 0, -ft / 2).rotateY(Math.PI / 2);
    for (const s of [-1, 1]) this._mesh(flGeo, this.M.plastic, cg).position.set(s * (half + ft / 2), YA, 0);
    this._mesh(cyl(BOBBIN.a0 + 0.0012, BOBBIN.a0 + 0.0012, BOBBIN.Lw + 0.002, 48, true).rotateZ(Math.PI / 2).translate(0, YA, 0), std({ color: '#2a2d32', metalness: 0.05, roughness: 0.55, side: THREE.DoubleSide }), cg);
    this.windings = {};
    for (const N of Object.keys(COILS)) {
      const a1 = COILS[N].a1, prof = [[BOBBIN.a0 + 0.0012, -half], [a1, -half], [a1, half], [BOBBIN.a0 + 0.0012, half]].map(([r, y]) => new THREE.Vector2(r, y));
      const tex = this.windTex.clone(); tex.repeat.set(1, Math.round(N / 6)); tex.needsUpdate = true;
      const m = this._mesh(new THREE.LatheGeometry(prof, 96).rotateZ(-Math.PI / 2).translate(0, YA, 0), std({ map: tex, color: '#ffffff', metalness: 0.85, roughness: 0.34 }), cg);
      m.visible = false; this.windings[N] = m;
    }
    // la morsettiera sopra la flangia di destra, con la targhetta
    this._mesh(new RoundedBoxGeometry(0.014, 0.012, 0.064, 2, 0.002).translate(half + ft / 2, YA + fs / 2 + 0.006, 0), this.M.plastic, cg);
    this.coilT = [this._socket(cg, V3(half + ft / 2, YA + fs / 2 + 0.012, 0.019), V3(0, 1, 0), this.M.red), this._socket(cg, V3(half + ft / 2, YA + fs / 2 + 0.012, -0.019), V3(0, 1, 0), this.M.black)];
    this.plateCv = document.createElement('canvas'); this.plateCv.width = 256; this.plateCv.height = 128;
    this.plateTex = new THREE.CanvasTexture(this.plateCv); this.plateTex.colorSpace = THREE.SRGBColorSpace;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.015), std({ map: this.plateTex, roughness: 0.5 }));
    plate.position.set(-half - ft - 0.0009, YA + 0.026, 0); plate.rotation.y = -Math.PI / 2; plate.userData.noOutline = true; cg.add(plate);
    this.plateN = 0;

    // il carrello del magnete: un'asta d'alluminio tiene il magnete per la coda
    const mg = this.magG = new THREE.Group(); e.add(mg);
    this._mesh(new RoundedBoxGeometry(0.05, 0.012, 0.06, 2, 0.003).translate(0, 0.026, 0), this.M.black, mg);
    this._mesh(cyl(0.0045, 0.0045, YA - 0.032, 20).translate(0, (YA + 0.032) / 2, 0), this.M.steel, mg);
    this._mesh(new RoundedBoxGeometry(0.018, 0.016, 0.016, 2, 0.003).translate(0, YA, 0), this.M.black, mg);
    this._mesh(cyl(0.004, 0.004, 0.012, 16).rotateX(Math.PI / 2).translate(0, YA, 0.012), this.M.black, mg);
    this._mesh(cyl(0.003, 0.003, ROD - 0.002, 16).rotateZ(Math.PI / 2).translate(ROD / 2, YA, 0), this.M.alu, mg);
    const mt = canvasTexture(512, 512, (c) => {
      // v lungo l'asse: in alto (v = 1) l'estremo +x, il nord; u attorno al cilindro
      c.fillStyle = '#c62a1e'; c.fillRect(0, 0, 512, 256); c.fillStyle = '#2456b8'; c.fillRect(0, 256, 512, 256);
      // le lettere: una davanti (u = 0), una sopra, una dietro e una sotto; la texture è allungata 1,8 volte lungo l'asse
      c.font = `800 64px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(255,255,255,0.92)';
      for (let k = 0; k <= 4; k++) for (const [t, y] of [['N', 128], ['S', 384]]) { c.save(); c.translate(k * 128, y); c.rotate(-Math.PI / 2); c.scale(1, 1.8); c.fillText(t, 0, 3); c.restore(); }
    });
    this.magnet = this._mesh(cyl(BAR.b, BAR.b, BAR.L, 48).rotateZ(-Math.PI / 2), std({ map: mt, metalness: 0.15, roughness: 0.4 }), mg);
    this.magnet.position.set(ROD + BAR.L / 2, YA, 0);
    for (const s of [-1, 1]) this._mesh(cyl(BAR.b * 0.995, BAR.b * 0.995, 0.0012, 48).rotateZ(Math.PI / 2).translate(s * (BAR.L / 2 + 0.0004), 0, 0), this.M.steel, this.magnet, false);
    this.grabMagnet = [mg]; this.grabCoil = [cg];
    // frecce e poli indotti
    this.e1Arrows = { v: this._arrow('#e2a400', e), Bi: this._arrow('#8a3fd1', e) };
    this.e1I = [0, 1, 2].map(() => this._arrow('#ff8a1e', e));
    this.e1Poles = [this._letter('N', '#c62a1e', 0.026, e), this._letter('S', '#2456b8', 0.026, e)];
  }
  /** xc, xm: centro della bobina e del magnete; flip: sud verso la bobina; iN: corrente / fondo scala (con segno). */
  setE1({ xc, xm, flip, N, iN, induced, vectors, vel, mover }) {
    this.coilG.position.x = xc;
    this.magG.position.x = xm - ROD - BAR.L / 2;
    this.magnet.rotation.y = flip ? Math.PI : 0;
    for (const k in this.windings) this.windings[k].visible = Number(k) === N;
    if (this.plateN !== N) {
      this.plateN = N; const c = this.plateCv.getContext('2d');
      c.fillStyle = '#e9e7e1'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#23272d'; c.font = `700 52px ${MONO}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(N), 128, 50);
      c.font = `500 30px ${MONO}`; c.fillText('spire', 128, 98); this.plateTex.needsUpdate = true;
    }
    // le correnti indotte sul davanti dell'avvolgimento: con i > 0 (attorno a +x) davanti scendono
    const a1 = COILS[N].a1, s = Math.sign(iN), mag = Math.min(1, Math.abs(iN));
    this.e1I.forEach((a, k) => this.setArrow(a, induced && mag > 0.02, V3(xc - 0.02 + k * 0.02, YA + s * 0.011, a1 + 0.002), V3(0, -s * 0.022 * (0.4 + 0.6 * mag), 0)));
    // i poli della bobina: con i > 0 il nord è a destra
    const [Pn, Ps] = this.e1Poles, show = induced && mag > 0.02;
    Pn.visible = Ps.visible = show;
    if (show) {
      Pn.position.set(xc + s * 0.05, YA + 0.058, 0); Ps.position.set(xc - s * 0.05, YA + 0.058, 0);
      Pn.material.opacity = Ps.material.opacity = 0.35 + 0.65 * mag;
    }
    // la velocità di ciò che si muove; il campo della corrente indotta, fra i due poli della bobina
    const L = Math.sign(vel) * Math.min(0.1, Math.max(0.02, Math.abs(vel) * 0.1));
    const at = mover === 'coil' ? V3(xc - L / 2, YA + 0.09, 0) : V3(xm - L / 2, YA + 0.026, 0);
    this.setArrow(this.e1Arrows.v, vectors && Math.abs(vel) > 0.01, at, V3(L, 0, 0));
    const bl = s * 0.05 * (0.4 + 0.6 * mag);
    this.setArrow(this.e1Arrows.Bi, vectors && mag > 0.02, V3(xc - bl / 2, YA + 0.058, 0), V3(bl, 0, 0));
  }

  // ───────────────────────────── 2. la spira che gira ─────────────────────────────
  _buildE2() {
    const e = this.e2 = new THREE.Group(); this.group.add(e);
    this._mesh(new RoundedBoxGeometry(0.3, 0.014, 0.25, 2, 0.004).translate(0, 0.007, 0), this.M.wood, e);
    // il giogo di ferro e i due magneti (nord a sinistra: il campo va verso +x)
    this._mesh(new RoundedBoxGeometry(0.15, 0.02, 0.06, 2, 0.003).translate(0, 0.024, 0), this.M.iron, e);
    for (const s of [-1, 1]) {
      this._mesh(new RoundedBoxGeometry(0.02, 0.122, 0.06, 2, 0.003).translate(s * 0.065, 0.034 + 0.061, 0), this.M.iron, e);
      const pole = this._mesh(new RoundedBoxGeometry(0.02, 0.08, 0.08, 2, 0.003).translate(s * 0.045, YG, 0), s < 0 ? this.M.red : this.M.blue, e);
      const t = canvasTexture(128, 128, (c) => { c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, 128, 128); c.font = `800 96px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillText(s < 0 ? 'N' : 'S', 64, 70); });
      for (const front of [true]) {
        const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.018), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
        if (front) lab.position.set(s * 0.045, YG + 0.022, 0.0402); else { lab.position.set(s * 0.045, YG + 0.0402, 0); lab.rotation.x = -Math.PI / 2; }
        lab.userData.noAO = true; lab.userData.noOutline = true; lab.renderOrder = 7; e.add(lab);
      }
      pole.userData.pole = s;
    }
    // i sostegni dell'asse
    for (const z of [-0.06, 0.06]) {
      this._mesh(new RoundedBoxGeometry(0.03, YG - 0.014 + 0.012, 0.008, 2, 0.002).translate(0, 0.014 + (YG - 0.014 + 0.012) / 2, z), this.M.alu, e);
      this._mesh(cyl(0.0075, 0.0075, 0.012, 24).rotateX(Math.PI / 2).translate(0, YG, z), this.M.black, e);
    }
    // il rotore: asse, bobina, manovella, anelli o commutatore
    const r = this.rotor = new THREE.Group(); r.position.set(0, YG, 0); e.add(r);
    this._mesh(cyl(0.003, 0.003, 0.225, 16).rotateX(Math.PI / 2).translate(0, 0, -0.005), this.M.steel, r);
    this.genCoils = {};
    for (const N of Object.keys(GEN.R)) {
      const rad = { 50: 0.0028, 100: 0.0036, 200: 0.0047 }[N], hw = GEN.w / 2, hl = GEN.l / 2, cr = 0.006;
      const path = new THREE.CurvePath();
      const P = [[hw, -hl + cr], [hw, hl - cr], [hw - cr, hl], [-hw + cr, hl], [-hw, hl - cr], [-hw, -hl + cr], [-hw + cr, -hl], [hw - cr, -hl]];
      for (let k = 0; k < 8; k++) {
        const [ax, az] = P[k], [bx, bz] = P[(k + 1) % 8];
        if (k % 2 === 0) path.add(new THREE.LineCurve3(V3(ax, 0, az), V3(bx, 0, bz)));
        else { const cx = Math.sign(ax + bx) * (hw - cr), cz = Math.sign(az + bz) * (hl - cr); path.add(new THREE.QuadraticBezierCurve3(V3(ax, 0, az), V3(Math.sign(cx) * hw, 0, Math.sign(cz) * hl), V3(bx, 0, bz))); }
      }
      const tex = this.windTex.clone(); tex.repeat.set(1, 6); tex.needsUpdate = true;
      const g = new THREE.Group(); r.add(g);
      this._mesh(new THREE.TubeGeometry(path, 200, rad, 12, true), std({ map: tex, color: '#ffffff', metalness: 0.85, roughness: 0.34 }), g);
      g.visible = false; this.genCoils[N] = g;
    }
    // il telaio della bobina, lungo l'asse
    this._mesh(new RoundedBoxGeometry(0.008, 0.008, GEN.l - 0.004, 2, 0.002), this.M.plastic, r);
    // la manovella davanti
    this._mesh(new RoundedBoxGeometry(0.008, 0.05, 0.006, 2, 0.002).translate(0, 0.02, 0.1), this.M.black, r);
    this._mesh(cyl(0.0055, 0.0055, 0.008, 20).rotateX(Math.PI / 2).translate(0, 0, 0.1), this.M.black, r);
    this._mesh(cyl(0.0055, 0.006, 0.032, 20).rotateX(Math.PI / 2).translate(0, 0.04, 0.118), this.M.wood, r);
    // gli anelli: due cerchi d'ottone separati da isolante
    this.slip = new THREE.Group(); r.add(this.slip);
    for (const z of [-0.085, -0.099]) this._mesh(cyl(0.009, 0.009, 0.008, 40).rotateX(Math.PI / 2).translate(0, 0, z), this.M.brass, this.slip);
    for (const z of [-0.078, -0.092, -0.106]) this._mesh(cyl(0.0075, 0.0075, 0.006, 32).rotateX(Math.PI / 2).translate(0, 0, z), this.M.black, this.slip);
    // il commutatore: un anello diviso in due, con le fessure nella direzione della normale alla bobina
    this.comm = new THREE.Group(); r.add(this.comm);
    for (const a0 of [0, Math.PI]) {
      const geo = new THREE.CylinderGeometry(0.009, 0.009, 0.016, 24, 1, false, a0 + 0.13, Math.PI - 0.26).rotateX(Math.PI / 2).translate(0, 0, -0.092);
      this._mesh(geo, this.M.brass, this.comm);
    }
    this._mesh(cyl(0.0078, 0.0078, 0.0165, 32).rotateX(Math.PI / 2).translate(0, 0, -0.092), this.M.black, this.comm);
    // le spazzole su un blocchetto isolante, con le boccole sul fianco
    this._mesh(new RoundedBoxGeometry(0.05, 0.05, 0.034, 2, 0.003).translate(0, 0.014 + 0.025, -0.092), this.M.plastic, e);
    this.genT = [this._socket(e, V3(0.025, 0.036, -0.082), V3(1, 0, 0), this.M.red), this._socket(e, V3(0.025, 0.036, -0.102), V3(1, 0, 0), this.M.black)];
    this.brushSlip = new THREE.Group(); e.add(this.brushSlip);
    for (const z of [-0.085, -0.099]) {
      this._mesh(new THREE.BoxGeometry(0.004, YG - 0.009 - 0.006 - 0.064, 0.0009).translate(0, 0.064 + (YG - 0.015 - 0.064) / 2, z + 0.0035), this.M.copper, this.brushSlip);
      this._mesh(new RoundedBoxGeometry(0.006, 0.007, 0.006, 1, 0.001).translate(0, YG - 0.009 - 0.0035, z), this.M.carbon, this.brushSlip);
    }
    this.brushComm = new THREE.Group(); e.add(this.brushComm);
    for (const s of [-1, 1]) {
      this._mesh(new THREE.BoxGeometry(0.0009, YG - 0.064 + 0.004, 0.005).translate(s * 0.0175, 0.064 + (YG - 0.064 + 0.004) / 2, -0.092), this.M.copper, this.brushComm);
      this._mesh(new RoundedBoxGeometry(0.008, 0.006, 0.006, 1, 0.001).translate(s * 0.013, YG, -0.092), this.M.carbon, this.brushComm);
    }
    // frecce: il campo fra i poli, la normale alla bobina; le correnti indotte nei lati lunghi
    this.e2B = [[-0.012, 0.03], [0.012, 0.03], [-0.012, -0.03], [0.012, -0.03]].map(() => this._arrow('#2a56b8', e));
    this.e2n = this._arrow('#e2a400', e);
    this.e2I = [this._arrow('#ff8a1e', r), this._arrow('#ff8a1e', r)];
  }
  /** theta: angolo fra la normale alla bobina e il campo; ring: 'slip' | 'comm'; eN: corrente / fondo scala. */
  setE2({ theta, ring, N, eN, induced, vectors }) {
    this.rotor.rotation.z = theta - Math.PI / 2;
    for (const k in this.genCoils) this.genCoils[k].visible = Number(k) === N;
    this.slip.visible = this.brushSlip.visible = ring === 'slip';
    this.comm.visible = this.brushComm.visible = ring === 'comm';
    [[0.033, 0.028], [0.033, -0.028], [-0.033, 0.028], [-0.033, -0.028]].forEach(([dy, z], k) => this.setArrow(this.e2B[k], vectors, V3(-0.033, YG + dy, z), V3(0.066, 0, 0)));
    this.setArrow(this.e2n, vectors, V3(0, YG, 0), V3(Math.cos(theta), Math.sin(theta), 0).multiplyScalar(0.034));
    // nei lati lunghi (x locale ±w/2) la corrente corre lungo z, in versi opposti: con ε > 0 gira attorno alla normale
    // (y locale) nel verso della mano destra, cioè verso −z nel lato a x locale positivo
    const s = Math.sign(eN), mag = Math.min(1, Math.abs(eN));
    this.e2I.forEach((a, k) => { const sx = k ? -1 : 1; this.setArrow(a, induced && mag > 0.03, V3(sx * (GEN.w / 2 + 0.0075), 0, sx * s * 0.014), V3(0, 0, -sx * s * 0.028 * (0.4 + 0.6 * mag))); });
  }

  // ───────────────────────────── 3. il magnete nel tubo ─────────────────────────────
  _buildE3() {
    const e = this.e3 = new THREE.Group(); this.group.add(e);
    this._mesh(new RoundedBoxGeometry(0.38, 0.02, 0.19, 2, 0.004).translate(0, 0.01, 0), this.M.wood, e);
    for (const s of [-1, 1]) this._mesh(new RoundedBoxGeometry(0.02, 0.62, 0.02, 2, 0.002).translate(s * 0.165, 0.02 + 0.31, 0), this.M.alu, e);
    for (const y of [0.13, 0.555]) this._mesh(new RoundedBoxGeometry(0.35, 0.018, 0.036, 2, 0.003).translate(0, y, 0), this.M.plastic, e);
    this._mesh(new RoundedBoxGeometry(0.35, 0.016, 0.03, 2, 0.003).translate(0, 0.632, 0), this.M.plastic, e);
    // i tubi: per il rame e l'alluminio anche la metà posteriore, per vederli in sezione
    const rin = DROP.rin, rout = DROP.rin + DROP.w, yb = YT - DROP.L;
    const prof = [[rin, 0], [rout, 0], [rout, DROP.L], [rin, DROP.L], [rin, 0]].map(([r, y]) => new THREE.Vector2(r, y));
    this.tubes = DROP.tubes.map((t, k) => {
      const g = new THREE.Group(); g.position.set(TX[k], yb, 0); e.add(g);
      if (t.id === 'pmma') {
        const m = this._mesh(new THREE.LatheGeometry(prof, 64), this.M.acrylic, g, false); m.renderOrder = 6; m.userData.noAO = true; m.userData.noOutline = true;
        return { g, full: m, half: null };
      }
      const mat = t.id === 'cu' ? this.M.copper : this.M.aluTube;
      const full = this._mesh(new THREE.LatheGeometry(prof, 64), mat, g);
      const half = new THREE.Group(); g.add(half); half.visible = false;
      this._mesh(new THREE.LatheGeometry(prof, 32, Math.PI / 2, Math.PI), mat, half);
      for (const s of [-1, 1]) this._mesh(new THREE.PlaneGeometry(DROP.w, DROP.L).translate(s * (rin + DROP.w / 2), DROP.L / 2, 0), mat, half, false);
      return { g, full, half };
    });
    // la piastrina che trattiene i magneti sulle bocche; scorre in avanti per lasciarli
    const pl = this.gate = new THREE.Group(); e.add(pl);
    const plm = this._mesh(new RoundedBoxGeometry(0.24, 0.003, 0.026, 2, 0.001).translate(0, YT + 0.0025, 0), this.M.acrylic, pl, false); plm.userData.noAO = true; plm.renderOrder = 6;
    this._mesh(cyl(0.005, 0.005, 0.012, 16).translate(0.13, YT + 0.008, 0), this.M.black, pl);
    for (const s of [-1, 1]) this._mesh(new RoundedBoxGeometry(0.012, 0.028, 0.06, 2, 0.002).translate(s * 0.135, 0.578, 0.015), this.M.plastic, e);
    // i cuscinetti di gommapiuma sotto i tubi e le fotocellule all'uscita
    this.leds = [];
    for (const x of TX) {
      this._mesh(cyl(0.016, 0.016, 0.01, 28).translate(x, 0.025, 0), this.M.foam, e);
      this._mesh(new RoundedBoxGeometry(0.036, 0.022, 0.014, 2, 0.002).translate(x, 0.062, -0.038), this.M.black, e);
      for (const s of [-1, 1]) this._mesh(new RoundedBoxGeometry(0.007, 0.014, 0.042, 2, 0.0015).translate(x + s * 0.0135, 0.062, -0.012), this.M.black, e);
      const led = this._glow('#ff3a2a', 0.012, e); led.position.set(x - 0.0135, 0.067, 0.0095); led.material.opacity = 0.35; this.leds.push(led);
      this._mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(x, 0.054, -0.045), V3(x, 0.03, -0.06), V3(x * 0.6, 0.0225, -0.075), V3(x * 0.3 - 0.02, 0.0225, -0.08)]), 40, 0.0015, 6), this.M.blackCable, e);
    }
    // il cronometro a tre canali
    this._mesh(new RoundedBoxGeometry(0.21, 0.038, 0.04, 2, 0.004).translate(0, 0.02 + 0.019, 0.07), this.M.panel, e);
    this.timerCv = document.createElement('canvas'); this.timerCv.width = 1024; this.timerCv.height = 160;
    this.timerTex = new THREE.CanvasTexture(this.timerCv); this.timerTex.colorSpace = THREE.SRGBColorSpace; this.timerTex.anisotropy = 8;
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.03125), new THREE.MeshStandardMaterial({ map: this.timerTex, emissive: '#ffffff', emissiveMap: this.timerTex, emissiveIntensity: 0.35, roughness: 0.5 }));
    disp.position.set(0, 0.039, 0.0902); disp.userData.noOutline = true; e.add(disp);
    this._mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(-0.04, 0.0225, -0.08), V3(-0.12, 0.0225, -0.05), V3(-0.13, 0.0225, 0.04), V3(-0.105, 0.03, 0.07)]), 50, 0.002, 6), this.M.blackCable, e);
    this.timerKey = '';
    // i magneti (o i cilindri d'acciaio)
    const neo = std({ color: '#cfd2d6', metalness: 1, roughness: 0.2 }), steel = std({ color: '#62666d', metalness: 0.9, roughness: 0.5 });
    this.drops = TX.map((x) => {
      const g = new THREE.Group(); g.position.set(x, YT + 0.01, 0); e.add(g);
      const mag = new THREE.Group(); g.add(mag);
      this._mesh(cyl(NEO.b, NEO.b, NEO.L, 40), neo, mag);
      this._mesh(cyl(NEO.b * 1.002, NEO.b * 1.002, 0.0025, 40).translate(0, -NEO.L / 2 + 0.00125, 0), this.M.red, mag);
      const st = this._mesh(cyl(NEO.b, NEO.b, NEO.L, 40), steel, g); st.visible = false;
      return { g, mag, st };
    });
    // le correnti indotte: un anello sopra e uno sotto il magnete, sulla faccia interna del tubo
    const ringGeo = new THREE.TorusGeometry(DROP.rin - 0.0004, 0.0007, 6, 40, Math.PI).rotateX(-Math.PI / 2);
    this.rings = [0, 1].map((k) => [0, 1].map(() => {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ff9a2e', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      m.renderOrder = 9; m.userData.noAO = true; m.userData.noOutline = true; m.visible = false; this.tubes[k].g.add(m);
      const a = this._arrow('#ff8a1e', this.tubes[k].g);
      return { m, a };
    }));
  }
  /** zs: quota del centro di ogni magnete rispetto alla bocca; gate: 0 chiusa, 1 aperta. */
  setE3({ zs, obj, cut, gate, induced }) {
    this.drops.forEach((d, k) => { d.g.position.y = YT + zs[k]; d.mag.visible = obj === 'magnet'; d.st.visible = obj !== 'magnet'; });
    this.tubes.forEach((t) => { if (t.half) { t.full.visible = !cut; t.half.visible = cut; } });
    this.gate.position.z = gate * 0.032;
    // le fotocellule: il led si accende quando il raggio è interrotto
    this.drops.forEach((d, k) => { const y = YT + zs[k]; this.leds[k].material.opacity = Math.abs(y - 0.062) < 0.008 + NEO.L / 2 ? 1 : 0.3; this.leds[k].scale.setScalar(Math.abs(y - 0.062) < 0.008 + NEO.L / 2 ? 0.02 : 0.012); });
    // induced: [[{u, I}, {u, I}] per rame e alluminio] (u: distanza dal centro del magnete, I: intensità 0…1 con segno)
    this.rings.forEach((pair, k) => pair.forEach((r, j) => {
      const q = induced && cut && induced[k] ? induced[k][j] : null, yl = q ? zs[k] + q.u + DROP.L : -1, on = !!q && Math.abs(q.I) > 0.02 && yl > 0.002 && yl < DROP.L - 0.002;
      r.m.visible = on; r.a.visible = false;
      if (!on) return;
      const y = yl;
      r.m.position.y = y; r.m.material.opacity = Math.min(1, 0.25 + Math.abs(q.I));
      this.setArrow(r.a, true, V3(-Math.sign(q.I) * 0.0055, y, -DROP.rin + 0.0016), V3(Math.sign(q.I) * 0.011, 0, 0));
    }));
  }
  /** Il display del cronometro: per ogni tubo il tempo (s) o null; running: in corsa. */
  drawTimer(times, running) {
    const key = times.map((t) => (t === null ? '-' : t.toFixed(2))).join() + running;
    if (key === this.timerKey) return;
    this.timerKey = key;
    const c = this.timerCv.getContext('2d');
    c.fillStyle = '#cfd2d6'; c.fillRect(0, 0, 1024, 160);
    const names = ['RAME', 'ALLUMINIO', 'PLEXIGLAS'];
    times.forEach((t, k) => {
      const x = 14 + k * 338;
      c.fillStyle = '#120f0e'; c.beginPath(); c.roundRect(x, 14, 320, 96, 10); c.fill();
      c.font = `600 60px ${MONO}`; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = '#ff4632'; c.shadowColor = '#ff4632'; c.shadowBlur = 12;
      c.fillText(t === null ? (running ? '· · ·' : '0.00') : t.toFixed(2), x + 270, 64); c.shadowBlur = 0;
      c.font = `600 26px ${MONO}`; c.textAlign = 'left'; c.fillText('s', x + 280, 72);
      c.fillStyle = '#3a3f46'; c.font = `700 26px ${FONT}`; c.textAlign = 'center'; c.fillText(names[k], x + 160, 136);
    });
    this.timerTex.needsUpdate = true;
  }

  // ───────────────────────────── esperienza e cavi ─────────────────────────────
  setExp(exp) {
    if (this.exp === exp) return;
    this.exp = exp;
    this.e1.visible = exp === 'magnete'; this.e2.visible = exp === 'alternatore'; this.e3.visible = exp === 'tubo';
    this.galvo.visible = exp !== 'tubo';
    if (exp === 'magnete') { this.galvo.position.set(0.43, 0, 0.1); this.galvo.rotation.y = -0.45; }
    if (exp === 'alternatore') { this.galvo.position.set(0.3, 0, 0.01); this.galvo.rotation.y = -0.45; }
    this.cableKey = '';
  }
  /** Un cavo con le spine a banana fra a e b ({p, d} di mondo). */
  cable(a, b, color, side = 1) {
    const R = 0.0026, pa = a.p.clone(), pb = b.p.clone();
    const a1 = pa.clone().addScaledVector(a.d, 0.026), b1 = pb.clone().addScaledVector(b.d, 0.026);
    const span = V3(b1.x - a1.x, 0, b1.z - a1.z), len = span.length(), nrm = V3(-span.z, 0, span.x).normalize();
    const mid = a1.clone().lerp(b1, 0.5).addScaledVector(nrm, side * Math.min(0.06, 0.15 * len)); mid.y = R;
    const bend = (p1, toward) => { const h = V3(toward.x - p1.x, 0, toward.z - p1.z), L = h.length(); return p1.clone().addScaledVector(h, Math.min(0.04, 0.3 * L) / Math.max(1e-6, L)).setY(Math.max(R, p1.y * 0.6)); };
    const ba = bend(a1, mid), bb = bend(b1, mid), qa = ba.clone().lerp(mid, 0.5).setY(R), qb = bb.clone().lerp(mid, 0.5).setY(R);
    const curve = new THREE.CatmullRomCurve3([pa, a1, ba, qa, mid, qb, bb, b1, pb], false, 'centripetal');
    this._mesh(new THREE.TubeGeometry(curve, 110, R, 8, false), color === 'red' ? this.M.redCable : this.M.blackCable, this.cables);
    const PLUG = [[0, 0], [0.0021, 0], [0.0021, 0.0013], [0.0033, 0.0016], [0.004, 0.0032], [0.0041, 0.006], [0.0038, 0.0064], [0.0041, 0.0068], [0.0041, 0.0115], [0.0038, 0.0119], [0.0041, 0.0123], [0.0041, 0.0135], [0.0033, 0.016], [0.0027, 0.0195], [0.0026, 0.021]].map(([r, y]) => new THREE.Vector2(r, y));
    for (const [p, d] of [[pa, a.d], [pb, b.d]]) {
      const plug = this._mesh(new THREE.LatheGeometry(PLUG, 18), color === 'red' ? this.M.red : this.M.black, this.cables);
      plug.position.copy(p); plug.quaternion.setFromUnitVectors(V3(0, 1, 0), d);
    }
  }
  /** I cavi fra la bobina (o le spazzole) e il galvanometro; si rifanno solo se qualcosa si è spostato. */
  wire(key) {
    if (key === this.cableKey) return;
    this.cableKey = key;
    for (const m of [...this.cables.children]) { this.cables.remove(m); m.geometry.dispose(); }
    if (this.exp === 'tubo') return;
    this.group.updateMatrixWorld(true);
    const w = (t) => ({ p: t.p.clone().applyMatrix4(t.parent.matrixWorld), d: t.d.clone().transformDirection(t.parent.matrixWorld) });
    const T = this.exp === 'magnete' ? this.coilT : this.genT;
    this.cable(w(T[0]), w(this.galvoT.plus), 'red', this.exp === 'magnete' ? 1 : -1);
    this.cable(w(T[1]), w(this.galvoT.minus), 'black', this.exp === 'magnete' ? 1 : -1);
  }
  anchors(exp, s = {}) {
    if (exp === 'magnete') return { coil: V3(s.xc ?? XC0, YA + 0.075, 0), magnet: V3(s.xm ?? XM0, YA + 0.02, 0), galvo: V3(0.43, 0.15, 0.1), rail: V3(-0.36, 0.02, 0.03) };
    if (exp === 'alternatore') return { coil: V3(0, YG + 0.05, 0.03), poles: V3(-0.055, YG + 0.045, 0), rings: V3(0.02, YG + 0.012, -0.095), crank: V3(0, YG + 0.06, 0.12), galvo: V3(0.3, 0.15, 0.01) };
    return { cu: V3(TX[0], 0.4, 0.01), al: V3(TX[1], 0.47, 0.01), pmma: V3(TX[2], 0.4, 0.01), gate: V3(0.13, YT + 0.02, 0), timer: V3(0, 0.06, 0.09), photo: V3(TX[2] + 0.02, 0.075, -0.02) };
  }
}
