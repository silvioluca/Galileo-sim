// rig.js — i quattro apparati in 3D, appoggiati sul pavimento.
// La sonda: una vasca cilindrica, una capsula con la membrana di gomma che gira attorno al centro della membrana, il
// tubicino d'aria e il manometro a U. I vasi comunicanti: cinque vasi di vetro sullo stesso tubo, ognuno con il suo
// rubinetto; il tubo a U con due liquidi. Il paradosso: quattro vasi con il fondo uguale, un pistone su una cella di
// carico. Il barometro: tre tubi rovesciati nella stessa vaschetta di mercurio, uno con il bulbo e uno che si inclina.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { LIQUIDS, TANK, FORMS, VASES, PAR, UT, BARO } from './physics.js';

const MONO = '"Geist Mono Variable", Consolas, monospace';
const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 24, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);
const unit = (seg = 40) => cyl(1, 1, 1, seg, true).translate(0, 0.5, 0);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const DEG = Math.PI / 180;
const WALL = 0.0018;
// la sonda
export const PB = { x: -0.17, bottom: 0.022, rule: 0.03 };
export const SURF = PB.bottom + TANK.level;                    // quota della superficie
export const MN = { x: 0.24, half: 0.035, zero: 0.46, bend: 0.11, top: 0.82, r: 0.0042 };
const ROD = { len: 0.6, z: -0.024 }, HOSE = 0.62;
// i vasi comunicanti e il tubo a U
export const FV = { y: 0.135, pipe: 0.07, dx: 0.145, tap: 0.555 };
export const formX = (i) => (i - 2) * FV.dx;
export const UB = { y: 0.14, r: 0.0075, tap: 0.7 };
// il paradosso
export const PA = { y: 0.16, dx: 0.215, tap: 0.575 };
export const vaseX = (i) => (i - 1.5) * PA.dx;
// il barometro
export const BR = { y: 0.075, xa: -0.09, xb: -0.012, xc: 0.066, r: 0.0052, dish: 0.125, rule: -0.165, frame: -0.26 };
const bulb = (y) => BR.r + 0.023 * Math.exp(-(((y - 0.76) / 0.062) ** 2));

/** Il liquido in un vaso di rivoluzione, fino al livello h: la parete in un buffer fisso e il disco della superficie. */
class LiquidLathe {
  constructor(r, parent, rows = 64, seg = 44) {
    Object.assign(this, { r, rows, seg, h: -1 });
    const n = (rows + 1) * (seg + 1), idx = [];
    this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3);
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3)); g.setIndex(idx);
    this.side = new THREE.Mesh(g); this.top = new THREE.Mesh(new THREE.CircleGeometry(1, seg).rotateX(-Math.PI / 2));
    for (const m of [this.side, this.top]) { m.frustumCulled = false; m.receiveShadow = true; m.userData.noOutline = true; parent.add(m); }
  }
  update(h) {
    if (Math.abs(h - this.h) < 2e-5) return;
    this.h = h;
    this.side.visible = this.top.visible = h > 2e-4;
    if (!this.side.visible) return;
    const { rows, seg, pos, nor, r } = this;
    let k = 0;
    for (let j = 0; j <= rows; j++) {
      const y = (h * j) / rows, rr = r(y) - 0.0002, dr = (r(y + 1e-4) - r(Math.max(0, y - 1e-4))) / 2e-4, l = Math.hypot(1, dr);
      for (let i = 0; i <= seg; i++, k += 3) {
        const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        pos[k] = rr * c; pos[k + 1] = y; pos[k + 2] = -rr * s; nor[k] = c / l; nor[k + 1] = -dr / l; nor[k + 2] = -s / l;
      }
    }
    this.side.geometry.attributes.position.needsUpdate = this.side.geometry.attributes.normal.needsUpdate = true;
    const R = r(h) - 0.0002;
    this.top.position.y = h; this.top.scale.set(R, 1, R);
  }
}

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

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'stevino';
    const std = (o) => new THREE.MeshStandardMaterial(o);
    this.M = {
      alu: std({ color: '#d0d3d8', metalness: 1, roughness: 0.3 }),
      chrome: std({ color: '#e4e5e6', metalness: 1, roughness: 0.14 }),
      brass: std({ color: '#d0a955', metalness: 1, roughness: 0.26 }),
      black: std({ color: '#17181b', metalness: 0.2, roughness: 0.5 }),
      iron: std({ color: '#2c3440', metalness: 0.55, roughness: 0.48 }),
      rubber: std({ color: '#b8402c', metalness: 0, roughness: 0.75, side: THREE.DoubleSide }),
      hose: std({ color: '#e9d9b4', metalness: 0, roughness: 0.6 }),
      grey: std({ color: '#33383f', metalness: 0, roughness: 0.6 }),
      plastic: std({ color: '#eceae5', metalness: 0, roughness: 0.5 }),
      panel: std({ color: '#f3f3ee', metalness: 0, roughness: 0.65 }),
      wood: std({ map: woodTexture('#8a5c34', 'rgba(52, 30, 12,'), roughness: 0.62 }),
      red: new THREE.MeshBasicMaterial({ color: '#d8301c' }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#eef7f8', metalness: 0, roughness: 0.03, transparent: true, opacity: 0.2, depthWrite: false, clearcoat: 1, envMapIntensity: 1.7, side: THREE.DoubleSide }),
      thin: new THREE.MeshPhysicalMaterial({ color: '#eef7f8', metalness: 0, roughness: 0.03, transparent: true, opacity: 0.12, depthWrite: false, clearcoat: 1, envMapIntensity: 1.7 }),
      dye: new THREE.MeshPhysicalMaterial({ color: '#c8230f', roughness: 0.2, clearcoat: 1 }),
    };
    this.liq = {};
    for (const [k, L] of Object.entries(LIQUIDS)) {
      if (L.metal) { const m = std({ color: '#f1f3f5', metalness: 1, roughness: 0.06, envMapIntensity: 2.3 }); this.liq[k] = { side: m, top: m, full: { side: m, top: m } }; continue; }
      const mk = (op, side) => new THREE.MeshPhysicalMaterial({ color: L.color, roughness: 0.1, metalness: 0, transparent: true, opacity: op, clearcoat: 0.5, depthWrite: false, side });
      this.liq[k] = { side: mk(L.alpha, THREE.FrontSide), top: mk(Math.min(0.92, L.alpha + 0.14), THREE.DoubleSide), full: { side: mk(Math.min(0.93, L.alpha + 0.3), THREE.FrontSide), top: mk(Math.min(0.96, L.alpha + 0.4), THREE.DoubleSide) } };
    }
    this.G = {};
    for (const k of ['probe', 'forms', 'utube', 'paradox', 'baro']) { this.G[k] = new THREE.Group(); this.group.add(this.G[k]); }
    this._buildProbe(); this._buildForms(); this._buildUTube(); this._buildParadox(); this._buildBaro();
    this._buildArrows();
  }
  _mesh(geo, mat, parent, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast && !mat.transparent; m.receiveShadow = true;
    parent.add(m); return m;
  }
  _glass(geo, parent, thin = false) { const m = this._mesh(geo, thin ? this.M.thin : this.M.glass, parent, false); m.renderOrder = 6; m.userData.noOutline = m.userData.noAO = true; return m; }
  /** Un vaso di vetro di raggio interno r(y): la parete e il bordo arrotondato. */
  _vessel(r, H, parent, { closed = false } = {}) {
    const pts = [];
    for (let i = 0; i <= 110; i++) { const y = (H * i) / 110; pts.push(new THREE.Vector2(r(y) + WALL, y)); }
    if (closed) { const R = r(H) + WALL; for (let i = 1; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-5, R * Math.cos(a)), H + R * Math.sin(a))); } }
    this._glass(new THREE.LatheGeometry(pts, 56), parent);
    if (!closed) this._glass(new THREE.TorusGeometry(r(H) + WALL, WALL * 0.75, 10, 56).rotateX(Math.PI / 2).translate(0, H, 0), parent);
  }
  /** Una colonna di liquido cilindrica, da mettere in scala: la parete e la superficie. */
  _column(parent, r) {
    const g = new THREE.Group(); parent.add(g);
    const side = new THREE.Mesh(unit()), top = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2));
    for (const m of [side, top]) { m.userData.noOutline = true; m.receiveShadow = true; g.add(m); }
    return { g, side, top, r };
  }
  _setColumn(c, y0, y1, r = c.r) {
    c.g.visible = y1 - y0 > 2e-4;
    c.side.position.y = y0; c.side.scale.set(r, Math.max(1e-5, y1 - y0), r); c.top.position.y = y1; c.top.scale.set(r, 1, r);
  }
  /** Dà il liquido key alle mesh: order decide chi si disegna prima fra i liquidi trasparenti. */
  _fill(list, key, order = 2, full = true) {
    const L = full ? this.liq[key].full : this.liq[key];
    for (const c of list) {
      if (c.side) { c.side.material = L.side; c.top.material = L.top; c.side.renderOrder = order; c.top.renderOrder = order + 1; } else { c.material = L.side; c.renderOrder = order; }
    }
  }
  /** Scala graduata in centimetri: from in basso, to in alto (può decrescere), w larga in metri. */
  _rule(parent, from, to, w, { abs = false, every = 5 } = {}) {
    const n = Math.round(Math.abs(to - from)), px = Math.min(60, Math.floor(4000 / n)), W = 168, H = n * px, dir = Math.sign(to - from);
    const tex = canvasTexture(W, H, (g) => {
      g.fillStyle = '#f7f6f0'; g.fillRect(0, 0, W, H); g.fillStyle = '#15181c'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `700 ${Math.min(46, px * 1.15)}px ${FONT}`;
      for (let i = 0; i <= n * (px >= 30 ? 10 : 2); i++) {
        const sub = px >= 30 ? 10 : 2, cm = i / sub, y = H - cm * px, v = Math.round(from + dir * cm), whole = i % sub === 0, big = whole && v % every === 0, len = big ? 46 : whole ? 34 : (i * 2) % sub === 0 ? 24 : 15;
        g.fillRect(0, y - (whole ? 1.5 : 0.8), len, whole ? 3 : 1.6);
        if (big && i > 0 && i < n * sub) g.fillText(String(abs ? Math.abs(v) : v).replace('-', '−'), 108, y);
      }
    }, { aniso: 16 });
    const m = this._mesh(new THREE.PlaneGeometry(w, n / 100).translate(0, n / 200, 0), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), parent, false);
    return m;
  }
  /** Un rubinetto con il becco in (x, y, 0): il filo d'acqua va dal becco alla superficie. */
  _tap(parent, x, y, { z = -0.13, stand = true } = {}) {
    const g = new THREE.Group(); g.position.x = x; parent.add(g);
    if (stand) {
      this._mesh(cyl(0.007, 0.007, y + 0.05, 20).translate(0, (y + 0.05) / 2, z), this.M.chrome, g);
      this._mesh(new RoundedBoxGeometry(0.09, 0.014, 0.07, 2, 0.004).translate(0, 0.007, z), this.M.iron, g);
      this._mesh(cyl(0.006, 0.006, -z, 20).rotateX(Math.PI / 2).translate(0, y + 0.035, z / 2), this.M.chrome, g);
    }
    this._mesh(new THREE.SphereGeometry(0.0062, 18, 12).translate(0, y + 0.035, 0), this.M.chrome, g);
    this._mesh(cyl(0.006, 0.0042, 0.035, 20).translate(0, y + 0.0175, 0), this.M.chrome, g);
    const s = new THREE.Mesh(unit(12)); s.userData.noOutline = true; s.renderOrder = 4; s.visible = false; g.add(s);
    return { g, y, s };
  }
  setStream(t, on, y, key, r = 0.0022) {
    t.s.visible = on && t.y - y > 0.001;
    if (!t.s.visible) return;
    t.s.material = this.liq[key].full.side; t.s.position.y = y; t.s.scale.set(r, t.y - y, r);
  }
  _bar(parent, w, mat, t = 0.0012) { const m = this._mesh(new THREE.BoxGeometry(w, t, t), mat, parent, false); m.userData.noAO = m.userData.noOutline = true; return m; }
  _display(parent, w, h, cw, ch) {
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); parent.add(m);
    return { m, cv, tex, key: '' };
  }
  /** rows: [[etichetta, valore, unità]] */
  drawDisplay(D, rows) {
    const key = rows.flat().join('|');
    if (key === D.key) return;
    D.key = key;
    const { width: W, height: H } = D.cv, g = D.cv.getContext('2d'), rh = H / rows.length;
    g.fillStyle = '#0d1511'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
    rows.forEach(([l, v, u], i) => {
      const y = rh * (i + 0.5);
      g.textAlign = 'left'; g.fillStyle = '#8fb8a4'; g.font = `600 ${rh * 0.3}px ${FONT}`; g.fillText(l, W * 0.04, y);
      g.textAlign = 'right'; g.fillStyle = '#7dffb8'; g.font = `700 ${rh * 0.56}px ${MONO}`; g.fillText(v, W * 0.83, y + rh * 0.03);
      g.font = `700 ${rh * 0.3}px ${MONO}`; g.fillText(u, W * 0.97, y + rh * 0.1);
    });
    D.tex.needsUpdate = true;
  }

  // ───────────────────────────── la sonda ─────────────────────────────
  _buildProbe() {
    const M = this.M, g = this.G.probe, B = PB.bottom;
    this.tank = new THREE.Group(); this.tank.position.x = PB.x; g.add(this.tank);
    this._mesh(cyl(0.125, 0.13, 0.012, 72).translate(0, 0.006, 0), M.grey, this.tank);
    this.tankG = {};
    for (const k of ['wide', 'narrow']) {
      const t = this.tankG[k] = new THREE.Group(), R = TANK[k]; this.tank.add(t);
      this._mesh(cyl(R + 0.008, R + 0.01, 0.01, 72).translate(0, 0.017, 0), M.plastic, t);
      this._glass(cyl(R + 0.003, R + 0.003, TANK.level + 0.05, 80, true).translate(0, B + (TANK.level + 0.05) / 2, 0), t);
      this._glass(new THREE.TorusGeometry(R + 0.003, 0.0024, 12, 80).rotateX(Math.PI / 2).translate(0, B + TANK.level + 0.05, 0), t);
    }
    this.tLow = this._column(this.tank, 0.1); this.tUp = this._column(this.tank, 0.1);
    // il righello con lo zero sulla superficie
    const rl = new THREE.Group(); rl.position.set(PB.rule, 0, 0); g.add(rl);
    this._mesh(new RoundedBoxGeometry(0.06, 0.012, 0.06, 2, 0.003).translate(0, 0.006, 0), M.iron, rl);
    this._mesh(new THREE.BoxGeometry(0.032, 0.56, 0.003).translate(0, 0.012 + 0.28, -0.002), M.alu, rl);
    this.rule = this._rule(rl, 50, 0, 0.03); this.rule.position.set(0, SURF - 0.5, 0);
    this.rMark = this._bar(rl, 0.044, M.red, 0.0022); this.rMark.position.z = 0.002;
    // il sostegno e l'asta che scorre
    const sx = PB.x - 0.19;
    this._mesh(new RoundedBoxGeometry(0.1, 0.02, 0.16, 3, 0.006).translate(sx, 0.01, -0.06), M.iron, g);
    this._mesh(cyl(0.0075, 0.0075, 0.72, 24).translate(sx, 0.38, -0.06), M.chrome, g);
    this._mesh(cyl(0.006, 0.006, 0.19, 20).rotateZ(Math.PI / 2).translate(sx + 0.095, 0.665, -0.06), M.chrome, g);
    this._mesh(new RoundedBoxGeometry(0.03, 0.03, 0.03, 2, 0.004).translate(sx, 0.665, -0.06), M.black, g);
    this._mesh(new RoundedBoxGeometry(0.024, 0.028, 0.06, 2, 0.004).translate(PB.x, 0.665, -0.042), M.black, g);
    this.probe = new THREE.Group(); this.probe.position.x = PB.x; g.add(this.probe);
    this._mesh(cyl(0.0024, 0.0024, ROD.len, 14).translate(0, ROD.len / 2 - 0.004, ROD.z), M.chrome, this.probe);
    this._mesh(cyl(0.002, 0.002, 0.012, 12).rotateX(Math.PI / 2).translate(0, 0, ROD.z + 0.005), M.brass, this.probe);
    // la capsula: la normale della membrana è l'asse locale y, l'origine è il centro della membrana
    const c = this.capsule = new THREE.Group(); this.probe.add(c);
    this._mesh(cyl(0.0155, 0.0155, 0.014, 40, true).translate(0, -0.007, 0), new THREE.MeshStandardMaterial({ color: '#d0a955', metalness: 1, roughness: 0.26, side: THREE.DoubleSide }), c);
    this._mesh(cyl(0.0155, 0.011, 0.004, 40).translate(0, -0.016, 0), M.brass, c);
    this._mesh(cyl(0.0035, 0.0035, 0.01, 16).translate(0, -0.022, 0), M.brass, c);
    this._mesh(new THREE.TorusGeometry(0.0152, 0.0013, 10, 44).rotateX(Math.PI / 2), M.brass, c);
    const pts = []; for (let i = 0; i <= 14; i++) { const q = i / 14; pts.push(new THREE.Vector2(0.0148 * q + 1e-5, -(1 - q * q))); }
    this.membrane = this._mesh(new THREE.LatheGeometry(pts, 40), M.rubber, c, false);
    this.hose = this._mesh(new THREE.BufferGeometry(), M.hose, g); this.hoseKey = '';
    // il manometro
    const m = new THREE.Group(); m.position.x = MN.x; g.add(m);
    this._mesh(new RoundedBoxGeometry(0.22, 0.018, 0.14, 3, 0.005).translate(0, 0.009, -0.01), M.iron, m);
    this._mesh(new RoundedBoxGeometry(0.17, 0.86, 0.012, 2, 0.004).translate(0, 0.018 + 0.43, -0.018), M.panel, m);
    const r = this._rule(m, -33, 33, 0.036, { abs: true }); r.position.set(0, MN.zero - 0.33, -0.0114);
    for (const s of [-1, 1]) {
      this._glass(cyl(MN.r + 0.0014, MN.r + 0.0014, MN.top - MN.bend, 24, true).translate(s * MN.half, (MN.top + MN.bend) / 2, 0), m, true);
      for (const y of [0.2, 0.7]) this._mesh(new THREE.BoxGeometry(0.016, 0.006, 0.012).translate(s * MN.half, y, -0.01), M.brass, m);
    }
    this._glass(new THREE.TorusGeometry(MN.half, MN.r + 0.0014, 14, 48, Math.PI).rotateZ(Math.PI).translate(0, MN.bend, 0), m, true);
    const bend = this._mesh(new THREE.TorusGeometry(MN.half, MN.r, 14, 48, Math.PI).rotateZ(Math.PI).translate(0, MN.bend, 0), M.dye, m, false); bend.renderOrder = 2;
    this.arms = [-1, 1].map((s) => { const a = this._mesh(cyl(1, 1, 1, 24).translate(0, 0.5, 0), M.dye, m, false); a.position.set(s * MN.half, MN.bend, 0); a.renderOrder = 2; return a; });
    this.mMarks = [-1, 1].map((s) => { const b = this._bar(m, 0.03, M.red, 0.0018); b.position.set(s * 0.027, 0, 0.0085); return b; });
    this._mesh(cyl(0.0062, 0.0062, 0.016, 20).translate(-MN.half, MN.top + 0.004, 0), M.brass, m);
  }
  setTank(kind, key, oil) {
    for (const k of ['wide', 'narrow']) this.tankG[k].visible = k === kind;
    const R = TANK[kind] + 0.0012, yi = SURF - oil;
    this._setColumn(this.tLow, PB.bottom, yi, R); this._setColumn(this.tUp, yi, SURF, R - 0.0002);
    this.tUp.g.visible = oil > 0;
    this._fill([this.tLow], key, 2, false); this._fill([this.tUp], 'oil', 4, false);
  }
  /** La capsula alla profondità h (m), girata di dir gradi (0 in su, 90 a destra, 180 in giù); p pressione; z manometro. */
  setProbe(h, dir, p, z) {
    const y = SURF - h, a = dir * DEG, n = V3(Math.sin(a), Math.cos(a), 0);
    this.probe.position.y = y; this.capsule.rotation.z = -a;
    this.membrane.scale.y = 0.0008 + 0.0042 * (1 - Math.exp(-p / 2500));
    this.rMark.position.y = y;
    for (const [i, s] of [[0, -1], [1, 1]]) { const l = MN.zero + s * z; this.arms[i].scale.set(MN.r, l - MN.bend, MN.r); this.mMarks[i].position.y = l; }
    const key = `${y.toFixed(4)}|${dir.toFixed(1)}`;
    if (key === this.hoseKey) return;
    this.hoseKey = key;
    const c = V3(PB.x, y, 0), at = (k) => c.clone().addScaledVector(n, -k), zr = ROD.z - 0.006;
    const T = V3(PB.x, y + ROD.len - 0.05, zr), E = V3(MN.x - MN.half, MN.top + 0.012, 0), P = [at(0.023), at(0.032)];
    P.push(V3(PB.x - n.x * 0.012, y + 0.028, zr * 0.7), V3(PB.x + 0.002, y + 0.06, zr));
    for (const k of [0.16, 0.32, 0.45]) P.push(V3(PB.x + 0.002, y + k, zr));
    // dal fermo in cima all'asta il tubicino va al manometro, e si abbassa quanto è lungo in più
    const d = T.distanceTo(E), sag = Math.sqrt(Math.max(0.0006, 0.375 * d * Math.max(0, HOSE - d)));
    for (let k = 0; k <= 8; k++) { const t = k / 8, q = T.clone().lerp(E, t); q.y -= 4 * sag * t * (1 - t) - 0.05 * Math.sin(Math.PI * t) * (1 - t); q.z += Math.sin(Math.PI * t) * (0.05 * t * t - 0.08 * (1 - t)); P.push(q); }
    this.hoseMid = P[P.length - 5];
    this.hose.geometry.dispose();
    this.hose.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, false, 'centripetal'), 130, 0.003, 8);
  }

  // ───────────────────────────── i vasi comunicanti ─────────────────────────────
  _buildForms() {
    const M = this.M, g = this.G.forms, half = 2 * FV.dx;
    this._mesh(new RoundedBoxGeometry(0.86, 0.022, 0.26, 3, 0.005).translate(0, 0.011, -0.015), M.wood, g);
    // il pannello con le righe ogni centimetro, dallo zero sul fondo dei vasi
    const lines = canvasTexture(1024, 1024, (c) => {
      c.fillStyle = '#f3f3ee'; c.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i <= 40; i++) { const y = 1024 - (i * 1024) / 40, b = i % 5 === 0; c.fillStyle = b ? 'rgba(44, 70, 100, 0.5)' : 'rgba(60, 84, 110, 0.18)'; c.fillRect(0, y - (b ? 2 : 1), 1024, b ? 4 : 2); if (b && i > 0 && i < 40) { c.fillStyle = '#15181c'; c.font = `700 25px ${FONT}`; c.textBaseline = 'bottom'; for (const x of [14, 978]) c.fillText(String(i), x, y - 3); } }
    }, { aniso: 16 });
    this._mesh(new THREE.BoxGeometry(0.8, 0.4, 0.008).translate(0, FV.y + 0.2, -0.085), M.panel, g);
    this._mesh(new THREE.PlaneGeometry(0.8, 0.4).translate(0, FV.y + 0.2, -0.0806), new THREE.MeshStandardMaterial({ map: lines, roughness: 0.7 }), g, false);
    for (const s of [-1, 1]) this._mesh(new THREE.BoxGeometry(0.018, FV.y - 0.02, 0.012).translate(s * 0.34, 0.022 + (FV.y - 0.02) / 2, -0.087), M.alu, g);
    // il tubo di collegamento, con i tappi e i due sostegni
    this._glass(cyl(0.0105, 0.0105, 2 * half + 0.07, 32, true).rotateZ(Math.PI / 2).translate(0, FV.pipe, 0), g);
    this.pipeLiq = this._mesh(cyl(0.009, 0.009, 2 * half + 0.06, 28).rotateZ(Math.PI / 2).translate(0, FV.pipe, 0), M.dye, g, false);
    for (const s of [-1, 1]) {
      this._mesh(cyl(0.0125, 0.0125, 0.014, 28).rotateZ(Math.PI / 2).translate(s * (half + 0.035), FV.pipe, 0), M.brass, g);
      this._mesh(new RoundedBoxGeometry(0.016, FV.pipe - 0.028, 0.03, 2, 0.003).translate(s * (half - FV.dx / 2), 0.022 + (FV.pipe - 0.028) / 2, 0), M.black, g);
    }
    this.forms = FORMS.map((f, i) => {
      const v = new THREE.Group(); v.position.set(formX(i), FV.y, 0); g.add(v);
      this._vessel(f.r, f.H, v);
      const L = new LiquidLathe(f.r, v);
      // il rubinetto d'ottone fra il tubo e il vaso, con la leva davanti
      const by = (FV.pipe + FV.y) / 2 - FV.y + 0.002;
      this._mesh(cyl(0.0095, 0.0095, FV.y - FV.pipe - 0.008, 24).translate(0, by, 0), M.brass, v);
      this._mesh(cyl(0.0125, 0.0125, 0.026, 28).rotateX(Math.PI / 2).translate(0, by, 0.004), M.brass, v);
      this._mesh(cyl(0.0115, 0.0105, 0.006, 24).translate(0, 0.001, 0), M.brass, v);
      const lever = new THREE.Group(); lever.position.set(0, by, 0.02); v.add(lever);
      this._mesh(cyl(0.005, 0.005, 0.01, 16).rotateX(Math.PI / 2), M.chrome, lever);
      this._mesh(new RoundedBoxGeometry(0.009, 0.044, 0.005, 2, 0.002).translate(0, 0, 0.007), new THREE.MeshStandardMaterial({ color: '#c9301c', roughness: 0.4 }), lever);
      return { v, L, lever };
    });
    this.formTap = this._tap(g, formX(0), FV.tap);
    // il piano orizzontale al livello del primo vaso
    this.level = new THREE.Group(); g.add(this.level);
    const pl = this._mesh(new THREE.PlaneGeometry(0.78, 0.155).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e0301e', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }), this.level, false);
    pl.renderOrder = 8; pl.userData.noAO = pl.userData.noOutline = true;
    for (const s of [-1, 1]) this._bar(this.level, 0.78, M.red, 0.0011).position.z = s * 0.0775;
  }
  /** levels: livelli (m sopra il fondo dei vasi); open: quanto è aperto ogni rubinetto (0…1). */
  setForms(levels, open, key, pouring, plane) {
    this._fill([this.pipeLiq], key, 1);
    this.forms.forEach((f, i) => { this._fill([f.L], key, 2); f.L.update(levels[i]); f.lever.rotation.z = (1 - open[i]) * (Math.PI / 2); });
    this.setStream(this.formTap, pouring, FV.y + levels[0], key, 0.003);
    this.level.visible = plane && levels[0] > 1e-3;
    this.level.position.set(0, FV.y + levels[0], -0.0005);
  }

  // ───────────────────────────── il tubo a U ─────────────────────────────
  _buildUTube() {
    const M = this.M, g = this.G.utube, top = UB.y + UT.arm;
    this._mesh(new RoundedBoxGeometry(0.4, 0.02, 0.2, 3, 0.005).translate(0, 0.01, -0.01), M.wood, g);
    this._mesh(new RoundedBoxGeometry(0.3, top - 0.02, 0.012, 2, 0.004).translate(0, 0.02 + (top - 0.02) / 2, -0.026), M.panel, g);
    const r = this._rule(g, 0, 50, 0.05); r.position.set(0, UB.y, -0.0192);
    for (const s of [-1, 1]) {
      this._glass(cyl(UB.r + WALL, UB.r + WALL, UT.arm, 32, true).translate(s * UT.R, UB.y + UT.arm / 2, 0), g, true);
      this._glass(new THREE.TorusGeometry(UB.r + WALL, 0.0012, 10, 32).rotateX(Math.PI / 2).translate(s * UT.R, top, 0), g);
      for (const y of [0.22, 0.56]) this._mesh(new THREE.BoxGeometry(0.026, 0.008, 0.018).translate(s * UT.R, y, -0.015), M.brass, g);
    }
    this._glass(new THREE.TorusGeometry(UT.R, UB.r + WALL, 16, 64, Math.PI).rotateZ(Math.PI).translate(0, UB.y, 0), g, true);
    this.uBend = this._mesh(new THREE.TorusGeometry(UT.R, UB.r, 16, 64, Math.PI).rotateZ(Math.PI).translate(0, UB.y, 0), M.dye, g, false);
    this.uL = this._column(g, UB.r); this.uR = this._column(g, UB.r); this.uT = this._column(g, UB.r - 0.0002);
    this.uL.g.position.x = -UT.R; this.uR.g.position.x = this.uT.g.position.x = UT.R;
    this.uMarks = [['#15181c', 0.25], ['#2c67dc', 0.1], ['#c98a00', 0.1]].map(([c, w]) => this._bar(g, w, new THREE.MeshBasicMaterial({ color: c })));
    this.uMarks[0].position.set(0, 0, 0.0105); this.uMarks[1].position.set(-0.052, 0, 0.0105); this.uMarks[2].position.set(0.052, 0, 0.0105);
    this.uTap = this._tap(g, UT.R, UB.tap);
  }
  setUTube(x, h2, base, top, pouring) {
    const yi = UB.y + UT.hb - x, yl = UB.y + UT.hb + x;
    this._fill([this.uBend, this.uL, this.uR], base, 2); this._fill([this.uT], top, 4);
    this._setColumn(this.uL, UB.y, yl); this._setColumn(this.uR, UB.y, yi); this._setColumn(this.uT, yi, yi + h2);
    this.uR.top.visible = h2 < 1e-3;
    this.uMarks[0].position.y = yi; this.uMarks[1].position.y = yl; this.uMarks[2].position.y = yi + h2;
    this.uMarks[1].material.color.set(LIQUIDS[base].ink); this.uMarks[2].material.color.set(LIQUIDS[top].ink);
    this.uMarks[2].visible = h2 > 1e-3;
    this.setStream(this.uTap, pouring, yi + h2, top, 0.0024);
  }

  // ───────────────────────────── il paradosso ─────────────────────────────
  _buildParadox() {
    const M = this.M, g = this.G.paradox, half = 1.5 * PA.dx, w = 2 * half + 0.3;
    this._mesh(new RoundedBoxGeometry(w, 0.022, 0.26, 3, 0.005).translate(0, 0.011, 0), M.wood, g);
    this.vases = VASES.map((v, i) => {
      const s = new THREE.Group(); s.position.x = vaseX(i); g.add(s);
      // la base con la cella di carico sotto il pistone e la bilancia sotto tutto
      this._mesh(new RoundedBoxGeometry(0.165, 0.012, 0.165, 2, 0.004).translate(0, 0.03, 0), M.black, s);
      this._mesh(new RoundedBoxGeometry(0.155, 0.068, 0.155, 3, 0.007).translate(0, 0.072, 0), M.plastic, s);
      const D = this._display(s, 0.136, 0.052, 544, 208); D.m.position.set(0, 0.072, 0.0782);
      // tre colonnine reggono la ghiera; il pistone poggia solo sul suo stelo
      for (let k = 0; k < 3; k++) { const a = k * ((2 * Math.PI) / 3) + Math.PI / 6; this._mesh(cyl(0.0028, 0.0028, 0.048, 12).translate(0.034 * Math.cos(a), 0.129, -0.034 * Math.sin(a)), M.chrome, s); }
      this._mesh(new THREE.LatheGeometry([[PAR.rb + 0.0005, -0.008], [0.039, -0.008], [0.039, 0.004], [PAR.rb + WALL + 0.0004, 0.004], [PAR.rb + WALL + 0.0004, -0.001], [PAR.rb + 0.0005, -0.001], [PAR.rb + 0.0005, -0.008]].map(([a, b]) => new THREE.Vector2(a, b)), 56).translate(0, PA.y, 0), new THREE.MeshStandardMaterial({ color: '#d0a955', metalness: 1, roughness: 0.26, side: THREE.DoubleSide }), s);
      this._mesh(cyl(PAR.rb, PAR.rb, 0.005, 48).translate(0, PA.y - 0.0027, 0), M.grey, s);
      this._mesh(cyl(0.005, 0.005, 0.05, 16).translate(0, PA.y - 0.03, 0), M.chrome, s);
      const vg = new THREE.Group(); vg.position.y = PA.y; s.add(vg);
      this._vessel(v.r, v.H, vg);
      const ring = this._mesh(new THREE.TorusGeometry(0.0405, 0.0017, 10, 56).rotateX(Math.PI / 2).translate(0, PA.y - 0.002, 0), M.red, s, false); ring.userData.noOutline = true;
      return { s, D, ring, L: new LiquidLathe(v.r, vg), tap: this._tap(g, vaseX(i), PA.tap, { stand: false }) };
    });
    // il tubo in alto, con i quattro becchi
    this._mesh(cyl(0.008, 0.008, w - 0.02, 24).rotateZ(Math.PI / 2).translate(0, PA.tap + 0.035, 0), M.chrome, g);
    for (const s of [-1, 1]) this._mesh(cyl(0.008, 0.008, PA.tap + 0.02, 24).translate(s * (w / 2 - 0.018), 0.022 + (PA.tap + 0.02) / 2 - 0.003, 0), M.chrome, g);
    for (const s of [-1, 1]) this._mesh(new THREE.SphereGeometry(0.0095, 20, 14).translate(s * (w / 2 - 0.018), PA.tap + 0.035, 0), M.chrome, g);
  }
  setVases(h, key, pouring, sel) {
    this.vases.forEach((v, i) => { this._fill([v.L], key, 2); v.L.update(h); v.ring.visible = i === sel; this.setStream(v.tap, pouring, PA.y + h, key, 0.0022); });
  }

  // ───────────────────────────── il barometro ─────────────────────────────
  _buildBaro() {
    const M = this.M, g = this.G.baro, hg = this.liq.mercury.side, Y = BR.y;
    this._mesh(new RoundedBoxGeometry(0.62, 0.022, 0.34, 3, 0.005).translate(-0.03, 0.011, -0.02), M.wood, g);
    // la vaschetta
    const D = BR.dish, prof = [[0, 0], [D - 0.012, 0], [D - 0.003, 0.004], [D, 0.014], [D, 0.066]];
    this._glass(new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a + 1e-5, b)), 80).translate(0, 0.024, 0), g);
    this._glass(new THREE.TorusGeometry(D, 0.002, 10, 80).rotateX(Math.PI / 2).translate(0, 0.09, 0), g);
    this._mesh(cyl(D - 0.0025, D - 0.008, Y - 0.029, 80).translate(0, (Y + 0.029) / 2, 0), hg, g);
    // il telaio, con le due traverse e i morsetti dei primi due tubi
    const fx = BR.frame, fz = -0.15;
    this._mesh(cyl(0.008, 0.008, 1.2, 24).translate(fx, 0.62, fz), M.chrome, g);
    for (const y of [0.5, 0.98]) {
      this._mesh(new RoundedBoxGeometry(0.032, 0.032, 0.032, 2, 0.004).translate(fx, y, fz), M.black, g);
      this._mesh(cyl(0.006, 0.006, BR.xb - fx + 0.02, 20).rotateZ(Math.PI / 2).translate((fx + BR.xb) / 2 + 0.01, y, fz), M.chrome, g);
      for (const x of [BR.xa, BR.xb]) {
        this._mesh(cyl(0.004, 0.004, -fz - 0.006, 16).rotateX(Math.PI / 2).translate(x, y, fz / 2 - 0.004), M.chrome, g);
        this._mesh(new THREE.TorusGeometry(BR.r + WALL + 0.0016, 0.0018, 10, 28).rotateX(Math.PI / 2).translate(x, y, 0), M.black, g);
      }
    }
    // il righello: lo zero è sulla superficie del mercurio
    const rg = new THREE.Group(); rg.position.set(BR.rule, Y, 0); g.add(rg);
    this._mesh(new THREE.BoxGeometry(0.036, 1.02, 0.003).translate(0, 0.5, -0.0022), M.alu, rg);
    this._rule(rg, 0, 100, 0.034, { every: 5 });
    this._mesh(cyl(0.003, 0.003, -fz, 12).rotateX(Math.PI / 2).translate(0, 0.905, fz / 2), M.chrome, rg);
    this._mesh(cyl(0.003, 0.003, -fz, 12).rotateX(Math.PI / 2).translate(0, 0.425, fz / 2), M.chrome, rg);
    // i tre tubi, chiusi in cima
    const flat = () => BR.r, mk = (x, r) => { const t = new THREE.Group(); t.position.set(x, Y, 0); g.add(t); this._vessel(r, BARO.L, t, { closed: true }); this._glass(cyl(BR.r + WALL, BR.r + WALL, 0.022, 24, true).translate(0, -0.011, 0), t); return t; };
    const a = mk(BR.xa, flat), b = mk(BR.xb, bulb);
    this.tubeC = mk(BR.xc, flat);
    const col = (p) => { const m = this._mesh(cyl(BR.r - 0.0002, BR.r - 0.0002, 1, 24).translate(0, 0.5, 0), hg, p); m.userData.noOutline = true; return m; };
    this.hgA = col(a); this.hgC = col(this.tubeC);
    this.hgB = new LiquidLathe(bulb, b); this._fill([this.hgB], 'mercury', 2);
    // il sostegno che segue il tubo inclinato
    this.prop = new THREE.Group(); g.add(this.prop);
    this._mesh(new RoundedBoxGeometry(0.09, 0.016, 0.1, 2, 0.004).translate(0, 0.03, -0.2), M.iron, this.prop);
    this.propRod = this._mesh(cyl(0.006, 0.006, 1, 20).translate(0, 0.5, -0.2), M.chrome, this.prop); this.propRod.position.y = 0.036;
    this.propArm = new THREE.Group(); this.prop.add(this.propArm);
    this._mesh(new RoundedBoxGeometry(0.026, 0.026, 0.026, 2, 0.004).translate(0, 0, -0.2), M.black, this.propArm);
    this._mesh(cyl(0.004, 0.004, 0.194, 16).rotateX(Math.PI / 2).translate(0, 0, -0.103), M.chrome, this.propArm);
    this.propRing = this._mesh(new THREE.TorusGeometry(BR.r + WALL + 0.0016, 0.0018, 10, 28).rotateX(Math.PI / 2), M.black, this.propArm);
    this.hgLine = this._bar(g, 1, M.red, 0.0013);
    // il barometro digitale con la quota
    const d = new THREE.Group(); d.position.set(-0.36, 0, 0.2); d.rotation.y = 0.25; g.add(d);
    this._mesh(new RoundedBoxGeometry(0.17, 0.1, 0.04, 3, 0.008).rotateX(-0.28).translate(0, 0.054, 0), M.iron, d);
    this.air = this._display(d, 0.146, 0.072, 584, 288); this.air.m.rotation.x = -0.28; this.air.m.position.set(0, 0.0597, 0.0203);
  }
  /** H: altezza della colonna in verticale; deg: inclinazione; t: { len, top } della colonna nel tubo inclinato. */
  setBaro(H, deg, t) {
    const a = deg * DEG, Y = BR.y, k = 0.82;
    this.hgA.scale.y = Math.min(BARO.L, H); this.hgB.update(Math.min(BARO.L, H)); this.hgC.scale.y = t.len;
    this.tubeC.rotation.z = -a;
    const px = BR.xc + k * Math.sin(a), py = Y + k * Math.cos(a);
    this.prop.position.x = px; this.propRod.scale.y = py + 0.06 - 0.036; this.propArm.position.y = py; this.propRing.rotation.z = -a;
    const x0 = BR.rule - 0.02, x1 = BR.xc + BARO.L * Math.sin(a) + 0.03;
    this.hgLine.scale.x = x1 - x0; this.hgLine.position.set((x0 + x1) / 2, Y + H, 0.03);
  }

  // ───────────────────────────── frecce della pressione ─────────────────────────────
  _buildArrows() {
    const mat = new THREE.MeshStandardMaterial({ color: '#2c67dc', roughness: 0.45, emissive: '#2c67dc', emissiveIntensity: 0.25 });
    this.aShaft = new THREE.InstancedMesh(cyl(0.0007, 0.0007, 1, 8).translate(0, 0.5, 0), mat, 220);
    this.aHead = new THREE.InstancedMesh(new THREE.ConeGeometry(0.0022, 0.0075, 16).translate(0, -0.00375, 0), mat, 220);
    for (const m of [this.aShaft, this.aHead]) { m.count = 0; m.frustumCulled = false; m.userData.noAO = m.userData.noOutline = true; this.group.add(m); }
  }
  /** list: [[punto, vettore]]: la coda sta nel punto, la punta dopo il vettore. */
  setArrows(list) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V3(0, 1, 0), d = V3(0, 0, 0), tip = V3(0, 0, 0), one = V3(1, 1, 1);
    let n = 0;
    for (const [p, v] of list) {
      const L = v.length();
      if (L < 0.003 || n >= 220) continue;
      q.setFromUnitVectors(up, d.copy(v).divideScalar(L)); tip.copy(p).add(v);
      const s = Math.min(1, L / 0.012);
      this.aShaft.setMatrixAt(n, m.compose(p, q, V3(s, Math.max(1e-4, L - 0.0065 * s), s)));
      this.aHead.setMatrixAt(n, m.compose(tip, q, one.setScalar(s)));
      n++;
    }
    this.aShaft.count = this.aHead.count = n;
    this.aShaft.instanceMatrix.needsUpdate = this.aHead.instanceMatrix.needsUpdate = true;
  }
  show(k) { for (const [n, g] of Object.entries(this.G)) g.visible = n === k; }
}
