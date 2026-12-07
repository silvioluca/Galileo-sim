// rig.js — gli apparati in 3D, appoggiati sul pavimento.
// Il calorimetro: un vaso di vetro dentro un guscio isolante aperto davanti (lo spaccato), con il coperchio in due metà,
// l'agitatore a motore e la sonda. Un carrello su una rotaia porta il bicchiere con l'acqua calda o il ghiaccio, oppure
// il campione di metallo tolto dall'acqua bollente. Per il riscaldatore: la resistenza fra due morsetti e l'alimentatore.
// Il mulinello di Joule: il recipiente di rame in spaccato con le pale, il tamburo con la manovella, le due carrucole,
// i pesi e i righelli, a grandezza naturale.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { CUP, METALS, LIQUIDS, SAMPLE_R, JOULE } from './physics.js';

const MONO = '"Geist Mono Variable", Consolas, monospace';
const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 24, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const GAP = (54 * Math.PI) / 180;                          // metà dell'apertura dello spaccato
// il banco: il calorimetro, la piastra, la rotaia
export const CX = 0.1, CB = 0.046, RIM = CB + CUP.H, LID = RIM + 0.003;
export const HOT = { x: -0.25, top: 0.074 };
export const RAIL = { y: 0.5, z: -0.13, x0: -0.36, x1: 0.23 };
export const JUG = { r: 0.031, H: 0.1, rest: HOT.top + 0.0526 };          // il bicchiere che versa; quota del centro a riposo
export const BATH = { R: 0.045, H: 0.12, level: 0.088 };
export const DROP = { x: CX - 0.015, lip: 0.225 };                       // dove cadono acqua, ghiaccio e campione
const ROD_Z = -0.05;
// il mulinello
export const JV = { x: 0, y: 1.345, R: 0.105, H: 0.21, drum: 1.64, wx: 0.62, wr: 0.15, weight: 0.13, wy0: 0.025 };
const HANG = JV.wx + JOULE.axle;

/** Colore di una temperatura: dal blu (0 °C) al rosso (100 °C). */
const STOPS = [[0, '#2f74d0'], [20, '#5fb0e4'], [42, '#a98bd8'], [62, '#e5788a'], [100, '#dd3a22']].map(([t, c]) => [t, new THREE.Color(c)]);
export function heatColor(T, out = new THREE.Color()) {
  let i = 0; while (i < STOPS.length - 2 && T > STOPS[i + 1][0]) i++;
  const [a, ca] = STOPS[i], [b, cb] = STOPS[i + 1];
  return out.copy(ca).lerp(cb, Math.min(1, Math.max(0, (T - a) / (b - a))));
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

/** Le venature seguono il lato più lungo del pezzo, invece di finire di traverso sui montanti. */
function grain(geo) {
  const q = geo.parameters;
  if (q?.depth === undefined || q.width >= Math.max(q.height, q.depth)) return;
  const L = q.height >= q.depth ? 1 : 2, p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, P = [0, 0, 0], N = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    P[0] = p.getX(i); P[1] = p.getY(i); P[2] = p.getZ(i); N[0] = Math.abs(n.getX(i)); N[1] = Math.abs(n.getY(i)); N[2] = Math.abs(n.getZ(i));
    const f = N.indexOf(Math.max(...N)), rest = [0, 1, 2].filter((k) => k !== f), u = rest.includes(L) ? L : rest[0], v = rest.find((k) => k !== u);
    uv.setXY(i, P[u] / 0.8, P[v] / 0.2);
  }
}

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'calorimetro';
    const std = (o) => new THREE.MeshStandardMaterial(o), two = THREE.DoubleSide;
    this.M = {
      alu: std({ color: '#d0d3d8', metalness: 1, roughness: 0.3 }), chrome: std({ color: '#e4e5e6', metalness: 1, roughness: 0.14 }),
      brass: std({ color: '#d0a955', metalness: 1, roughness: 0.26 }), copper: std({ color: '#cf8257', metalness: 1, roughness: 0.3, side: two }),
      lead: std({ color: '#7a7e85', metalness: 0.85, roughness: 0.5 }), black: std({ color: '#17181b', metalness: 0.2, roughness: 0.5 }),
      iron: std({ color: '#2c3440', metalness: 0.55, roughness: 0.48 }), plastic: std({ color: '#eceae5', roughness: 0.5 }),
      foam: std({ color: '#f4f2ea', roughness: 0.95, side: two }), skin: std({ color: '#2f5f8f', roughness: 0.45, side: two }),
      cork: std({ color: '#b98a5a', roughness: 0.95 }), ceramic: std({ color: '#2a2c30', roughness: 0.25 }),
      red: std({ color: '#c9301c', roughness: 0.4 }), cord: std({ color: '#d9c7a0', roughness: 0.9 }),
      wood: std({ map: woodTexture('#8a5c34', 'rgba(52, 30, 12,'), roughness: 0.62 }), oak: std({ map: woodTexture('#c49a66', 'rgba(110, 66, 26,'), roughness: 0.6 }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#eef7f8', roughness: 0.03, transparent: true, opacity: 0.18, depthWrite: false, clearcoat: 1, envMapIntensity: 1.7, side: two }),
      acrylic: new THREE.MeshPhysicalMaterial({ color: '#b9c6d0', roughness: 0.08, transparent: true, opacity: 0.36, depthWrite: false, clearcoat: 1, side: two }),
    };
    this.cut = [];
    this.bench = new THREE.Group(); this.mill = new THREE.Group();
    this.group.add(this.bench, this.mill);
    this._buildCalorimeter(); this._buildGantry(); this._buildHot(); this._buildElectric(); this._buildMill(); this._buildSteam();
    this.meter = this._buildMeter(this.bench, 0.37, 0.1, -0.22, 0.018);
    this.meterJ = this._buildMeter(this.mill, 0.3, 0.36, -0.12);
    this._probeCables();
  }
  _mesh(geo, mat, parent, cast = true) {
    if (mat === this.M.oak) grain(geo);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast && !mat.transparent; m.receiveShadow = true;
    parent.add(m); return m;
  }
  _glass(geo, parent, mat = this.M.glass) { const m = this._mesh(geo, mat, parent, false); m.renderOrder = 6; m.userData.noOutline = m.userData.noAO = true; return m; }
  _stretch(m, a, b) {
    const d = b.clone().sub(a), len = Math.max(1e-5, d.length());
    m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(1, len, 1); m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.divideScalar(len));
  }
  _bar(parent, a, b, r, mat, seg = 14) { const m = this._mesh(cyl(r, r, 1, seg), mat, parent); this._stretch(m, a, b); return m; }
  /** Un guscio di rivoluzione con il profilo chiuso [r, y], aperto davanti: dietro, le due facce del taglio, il pezzo davanti. */
  _shell(profile, mat, parent) {
    const pts = profile.concat([profile[0]]).map(([r, y]) => new THREE.Vector2(Math.max(1e-5, r), y));
    this._mesh(new THREE.LatheGeometry(pts, 72, GAP, 2 * Math.PI - 2 * GAP), mat, parent);
    const front = this._mesh(new THREE.LatheGeometry(pts, 24, -GAP, 2 * GAP), mat, parent);
    const shape = new THREE.Shape(profile.map(([r, y]) => new THREE.Vector2(r, y)));
    const caps = [GAP, -GAP].map((f) => { const c = this._mesh(new THREE.ShapeGeometry(shape), mat, parent); c.rotation.y = f - Math.PI / 2; return c; });
    this.cut.push({ front, caps });
  }
  setCutaway(on) { for (const c of this.cut) { c.front.visible = !on; for (const k of c.caps) k.visible = on; } }
  _liquidMat() { return new THREE.MeshPhysicalMaterial({ color: '#69b4e2', roughness: 0.1, transparent: true, opacity: 0.46, clearcoat: 0.5, depthWrite: false }); }
  /** Una colonna di liquido: parete e superficie dello stesso colore. */
  _column(parent, R) {
    const side = this._liquidMat(), top = this._liquidMat(); top.opacity = 0.6; top.side = THREE.DoubleSide;
    const c = { side: new THREE.Mesh(cyl(1, 1, 1, 64, true).translate(0, 0.5, 0), side), top: new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), top), R };
    c.side.renderOrder = 2; c.top.renderOrder = 3;
    for (const m of [c.side, c.top]) { m.userData.noOutline = m.userData.noAO = true; m.receiveShadow = true; parent.add(m); }
    return c;
  }
  _setColumn(c, y0, h, color) {
    c.side.visible = c.top.visible = h > 1e-4;
    c.side.position.y = y0; c.side.scale.set(c.R, Math.max(1e-5, h), c.R); c.top.position.y = y0 + h; c.top.scale.set(c.R, 1, c.R);
    c.side.material.color.copy(color); c.top.material.color.copy(color);
  }
  _display(parent, w, h, cw, ch) {
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); parent.add(m);
    return { m, cv, tex, key: '' };
  }
  /** rows: [[etichetta, valore, unità]] */
  drawDisplay(D, rows, col = '#7dffb8') {
    const key = rows.flat().join('|') + col;
    if (key === D.key) return;
    D.key = key;
    const { width: W, height: H } = D.cv, g = D.cv.getContext('2d'), rh = H / rows.length;
    g.fillStyle = '#0d1114'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
    rows.forEach(([l, v, u], i) => {
      const y = rh * (i + 0.5);
      g.textAlign = 'left'; g.fillStyle = '#9fb0bb'; g.font = `600 ${Math.min(rh * 0.26, W * 0.055)}px ${FONT}`; g.fillText(l, W * 0.04, y);
      g.textAlign = 'right'; g.fillStyle = col; g.font = `700 ${rh * 0.56}px ${MONO}`; g.fillText(v, W * 0.82, y + rh * 0.03);
      g.font = `700 ${rh * 0.3}px ${MONO}`; g.fillText(u, W * 0.97, y + rh * 0.1);
    });
    D.tex.needsUpdate = true;
  }
  _buildMeter(parent, x, z, ry, y = 0) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
    this._mesh(new RoundedBoxGeometry(0.2, 0.13, 0.05, 3, 0.008).rotateX(-0.24).translate(0, 0.07, 0), this.M.iron, g);
    const D = this._display(g, 0.178, 0.107, 712, 428); D.m.rotation.x = -0.24; D.m.position.set(0, 0.0764, 0.0254);
    return D;
  }
  /** Un cavo sottile che segue i punti indicati. */
  _wire(parent, pts, r, mat) { return this._mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 120, r, 8), mat, parent); }
  _probeCables() {
    this._wire(this.bench, [V3(CX + 0.028, 0.268, 0.012), V3(CX + 0.03, 0.3, 0.015), V3(CX + 0.06, 0.285, 0.035), V3(CX + 0.1, 0.16, 0.055), V3(CX + 0.12, 0.05, 0.05), V3(CX + 0.15, 0.021, 0.03), V3(0.32, 0.021, 0.015), V3(0.37, 0.026, 0.035), V3(0.37, 0.06, 0.076)], 0.0017, this.M.black);
    this._wire(this.mill, [V3(0.062, 1.67, 0.045), V3(0.07, 1.71, 0.05), V3(0.15, 1.66, 0.1), V3(0.2, 1.4, 0.13), V3(0.215, 0.8, 0.16), V3(0.23, 0.1, 0.22), V3(0.27, 0.005, 0.28), V3(0.3, 0.03, 0.335)], 0.0022, this.M.black);
  }

  // ───────────────────────────── il calorimetro ─────────────────────────────
  _buildCalorimeter() {
    const M = this.M, b = this.bench;
    this._mesh(new RoundedBoxGeometry(0.93, 0.018, 0.36, 3, 0.005).translate(0.035, 0.009, -0.015), M.wood, b);
    const g = this.cal = new THREE.Group(); g.position.x = CX; b.add(g);
    // il vaso di vetro
    const r = CUP.R + 0.0016, pts = [[0, CB - 0.0025], [r - 0.004, CB - 0.0025], [r, CB + 0.002], [r, RIM], [r + 0.0012, RIM + 0.0008]];
    this._glass(new THREE.LatheGeometry(pts.map(([a, y]) => new THREE.Vector2(a + 1e-5, y)), 72), g);
    this.water = this._column(g, CUP.R - 0.0002);
    // il guscio isolante: schiuma bianca e rivestimento, aperti davanti
    this.jacket = new THREE.Group(); g.add(this.jacket);
    this._shell([[0, 0.019], [0.0595, 0.019], [0.0595, RIM], [0.0405, RIM], [0.0405, CB - 0.004], [0, CB - 0.004]], M.foam, this.jacket);
    this._shell([[0.0597, 0.0185], [0.0625, 0.0185], [0.0625, RIM + 0.001], [0.0597, RIM + 0.001]], M.skin, this.jacket);
    // il coperchio in due metà: quella di sinistra si apre ruotando all'indietro
    const R = 0.0625, xs = 0.007, a = Math.acos(xs / R);
    const half = (from, to) => { const s = new THREE.Shape(); s.absarc(0, 0, R, from, to, false); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.009, bevelEnabled: false, curveSegments: 40 }).rotateX(-Math.PI / 2); };
    this.lidR = this._glass(half(-a, a).translate(0, LID - 0.001, 0), this.jacket, M.acrylic);
    this.flap = new THREE.Group(); this.flap.position.set(0, LID - 0.001, -R); this.jacket.add(this.flap);
    this._glass(half(a, 2 * Math.PI - a).translate(0, 0, R), this.flap, M.acrylic);
    this.knob = this._mesh(cyl(0.005, 0.004, 0.012, 20).translate(-0.04, 0.015, R + 0.015), M.black, this.flap);
    this._mesh(cyl(0.0022, 0.0022, 0.05, 12).rotateZ(Math.PI / 2).translate(-0.025, LID + 0.003, -R), M.chrome, this.jacket);
    // senza isolante il vaso sta su un disco di sughero
    this.corkDisc = this._mesh(cyl(0.05, 0.05, CB - 0.0212, 48).translate(0, 0.018 + (CB - 0.0212) / 2, 0), M.cork, g);
    // l'agitatore a motore e la sonda, retti dal montante di destra
    const sx = 0.014, sz = -0.016, px = 0.028, pz = 0.012;
    this._bar(b, V3(RAIL.x1, 0.018, RAIL.z), V3(RAIL.x1, RAIL.y + 0.03, RAIL.z), 0.0075, M.chrome, 24);
    this._mesh(new RoundedBoxGeometry(0.026, 0.026, 0.026, 2, 0.004).translate(RAIL.x1, 0.335, RAIL.z), M.black, b);
    this._bar(b, V3(RAIL.x1, 0.335, RAIL.z), V3(CX + sx, 0.335, sz), 0.0045, M.chrome, 18);
    this._mesh(new RoundedBoxGeometry(0.03, 0.044, 0.03, 3, 0.005).translate(sx, 0.325, sz), M.iron, g);
    this._mesh(new THREE.CircleGeometry(0.0022, 16).translate(sx, 0.335, sz + 0.0152), new THREE.MeshBasicMaterial({ color: '#3bff7a' }), g, false);
    this.stirrer = new THREE.Group(); this.stirrer.position.set(sx, 0, sz); g.add(this.stirrer);
    this._mesh(cyl(0.0015, 0.0015, 0.304 - CB - 0.012, 12).translate(0, (0.304 + CB + 0.012) / 2, 0), M.chrome, this.stirrer);
    for (const k of [0, 1]) this._mesh(new THREE.BoxGeometry(0.0115, 0.005, 0.0012).translate(0.0062, 0, 0).rotateX(0.6).rotateY(k * Math.PI).translate(0, CB + 0.014, 0), M.chrome, this.stirrer);
    this._mesh(cyl(0.0019, 0.0019, 0.232 - CB - 0.012, 16).translate(px, (0.232 + CB + 0.012) / 2, pz), M.chrome, g);
    this._mesh(cyl(0.0052, 0.0046, 0.04, 20).translate(px, 0.25, pz), M.black, g);
    // il campione di metallo con l'occhiello e il filo
    this.sample = new THREE.Group(); b.add(this.sample);
    this.sMat = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.3 });
    this.sBody = this._mesh(cyl(SAMPLE_R, SAMPLE_R, 1, 48), this.sMat, this.sample);
    this._mesh(new THREE.TorusGeometry(0.004, 0.0009, 8, 24).translate(0, 0.0035, 0), M.chrome, this.sample);
    this.sThread = this._mesh(cyl(0.0006, 0.0006, 1, 6), M.black, b, false);
    // i cubetti di ghiaccio
    this.ice = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 3, 0.16), new THREE.MeshPhysicalMaterial({ color: '#eaf6fb', roughness: 0.12, transparent: true, opacity: 0.72, clearcoat: 1 }), 12);
    this.ice.count = 0; this.ice.frustumCulled = false; this.ice.castShadow = true; this.ice.renderOrder = 1; b.add(this.ice);
    this.dummy = new THREE.Object3D();
  }
  setContainer(kind) { this.jacket.visible = kind === 'dewar'; this.corkDisc.visible = kind !== 'dewar'; }
  /** Il coperchio: k da 0 (chiuso) a 1 (aperto). */
  setLid(k) { this.flap.rotation.x = -k * 1.75; }
  /** Il contenuto del vaso: volume (m³), colore; level restituisce la quota della superficie. */
  setWater(vol, color) { const h = vol / (Math.PI * CUP.R ** 2); this._setColumn(this.water, CB, h, color); return CB + h; }
  setSample(show, { key, h, x, y, top, heat }) {
    this.sample.visible = this.sThread.visible = show;
    if (!show) return;
    const L = METALS[key];
    this.sMat.color.set(L.color); this.sMat.roughness = L.rough;
    this.sMat.emissive.set('#dd3a22'); this.sMat.emissiveIntensity = heat;
    this.sBody.scale.y = h; this.sBody.position.y = -h / 2;
    this.sample.position.set(x, y + h, 0);
    this._stretch(this.sThread, V3(x, y + h + 0.007, 0), V3(x, top, 0));
  }
  /** list: [{ x, y, z, rx, ry, rz, a }] */
  setIce(list) {
    const d = this.dummy;
    list.forEach((c, i) => { d.position.set(c.x, c.y, c.z); d.rotation.set(c.rx, c.ry, c.rz); d.scale.setScalar(Math.max(1e-5, c.a)); d.updateMatrix(); this.ice.setMatrixAt(i, d.matrix); });
    this.ice.count = list.length; this.ice.instanceMatrix.needsUpdate = true;
  }

  // ───────────────────────────── la rotaia con il carrello ─────────────────────────────
  _buildGantry() {
    const M = this.M, g = this.gantry = new THREE.Group(); this.bench.add(g);
    this._bar(g, V3(RAIL.x0, 0.018, RAIL.z), V3(RAIL.x0, RAIL.y + 0.03, RAIL.z), 0.0075, M.chrome, 24);
    this._mesh(new RoundedBoxGeometry(RAIL.x1 - RAIL.x0 + 0.03, 0.018, 0.018, 2, 0.003).translate((RAIL.x0 + RAIL.x1) / 2, RAIL.y, RAIL.z), M.alu, g);
    const c = this.carriage = new THREE.Group(); g.add(c);
    this._mesh(new RoundedBoxGeometry(0.05, 0.034, 0.034, 3, 0.005).translate(0, RAIL.y, RAIL.z + 0.002), M.iron, c);
    this._mesh(new RoundedBoxGeometry(0.018, 0.012, -RAIL.z + 0.012, 2, 0.003).translate(0, RAIL.y - 0.012, RAIL.z / 2), M.iron, c);
    this.rod = this._mesh(cyl(0.0035, 0.0035, 1, 16), M.chrome, c);
    // il bicchiere, stretto da un anello che può girare
    this.grip = new THREE.Group(); g.add(this.grip);
    this._mesh(cyl(0.006, 0.006, 0.016, 20).rotateX(Math.PI / 2).translate(0, 0, ROD_Z + 0.004), M.black, this.grip);
    const j = this.jug = new THREE.Group(); this.grip.add(j);
    this._mesh(new THREE.TorusGeometry(JUG.r + 0.0032, 0.0022, 10, 56).rotateX(Math.PI / 2), M.black, j);
    const r = JUG.r + 0.0014, H = JUG.H / 2;
    this._glass(new THREE.LatheGeometry([[0, -H - 0.002], [r - 0.003, -H - 0.002], [r, -H + 0.002], [r, H], [r + 0.001, H + 0.0006]].map(([a, y]) => new THREE.Vector2(a + 1e-5, y)), 56), j);
    // l'acqua del bicchiere inclinato: la parete è tagliata dal piano della superficie, e la superficie dalle basi
    this.jPlane = new THREE.Plane(V3(0, -1, 0), 0); this.jLow = new THREE.Plane(V3(0, 1, 0), 0); this.jHigh = new THREE.Plane(V3(0, -1, 0), 0);
    const side = this._liquidMat(); side.side = THREE.DoubleSide; side.opacity = 0.42; side.clippingPlanes = [this.jPlane];
    const top = this._liquidMat(); top.side = THREE.DoubleSide; top.opacity = 0.55; top.clippingPlanes = [this.jLow, this.jHigh];
    this.jSide = new THREE.Mesh(cyl(JUG.r - 0.0003, JUG.r - 0.0003, JUG.H, 56), side); this.jSide.renderOrder = 2; j.add(this.jSide);
    this.jTop = new THREE.Mesh(new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2), top); this.jTop.renderOrder = 3; g.add(this.jTop);
    for (const m of [this.jSide, this.jTop]) m.userData.noOutline = m.userData.noAO = true;          // l'occlusione ignora i piani di taglio
    this.streamMat = this._liquidMat(); this.streamMat.opacity = 0.75;
    this.stream = new THREE.Mesh(cyl(1, 0.8, 1, 14, true).translate(0, 0.5, 0), this.streamMat); this.stream.renderOrder = 4; this.stream.userData.noOutline = this.stream.userData.noAO = true; this.bench.add(this.stream);
  }
  /** Il carrello in x; y: quota dell'estremo dell'asta (o null, senza asta). */
  setCarriage(x, y) {
    this.carriage.position.x = x;
    this.rod.visible = y !== null;
    if (y !== null) { const top = RAIL.y - 0.018; this.rod.position.set(0, (top + y) / 2, ROD_Z); this.rod.scale.y = Math.max(0.001, top - y); }
  }
  /** Il bicchiere: centro (x, y), inclinazione th; level: quota della superficie rispetto al centro, o null se non c'è acqua. */
  setJug(show, { x = 0, y = 0, th = 0, level = null, color = null } = {}) {
    this.grip.visible = show; this.jTop.visible = this.jSide.visible = show && level !== null;
    if (!show) return;
    this.grip.position.set(x, y, 0); this.jug.rotation.z = -th;
    if (level === null) return;
    const s = Math.sin(th), c = Math.max(0.02, Math.cos(th)), n = V3(s, Math.cos(th), 0), o = V3(x, y, 0), H = JUG.H / 2;
    this.jPlane.constant = y + level;
    // le due basi del bicchiere: tengono la superficie dentro il cilindro
    this.jLow.normal.copy(n); this.jLow.constant = -n.dot(o) + H;
    this.jHigh.normal.copy(n).negate(); this.jHigh.constant = n.dot(o) + H;
    this.jTop.position.set(x + (level * s) / c, y + level, 0); this.jTop.scale.set(Math.min(1, (JUG.r - 0.0003) / c), 1, JUG.r - 0.0003);
    this.jSide.material.color.copy(color); this.jTop.material.color.copy(color);
  }
  setStream(on, x = 0, y0 = 0, y1 = 0, color = null) {
    this.stream.visible = on && y1 - y0 > 0.002;
    if (!this.stream.visible) return;
    this.stream.position.set(x, y0, 0); this.stream.scale.set(0.0034, y1 - y0, 0.0034); this.streamMat.color.copy(color);
  }

  // ───────────────────────────── la piastra, l'acqua bollente, la scatola del ghiaccio ─────────────────────────────
  _buildHot() {
    const M = this.M, g = this.hot = new THREE.Group(); g.position.x = HOT.x; this.bench.add(g);
    const p = this.plate = new THREE.Group(); g.add(p);
    this._mesh(new RoundedBoxGeometry(0.16, 0.05, 0.17, 3, 0.008).translate(0, 0.044, 0.004), M.plastic, p);
    this._mesh(cyl(0.062, 0.064, 0.006, 64).translate(0, 0.071, 0), M.ceramic, p);
    this.hotD = this._display(p, 0.084, 0.03, 420, 150); this.hotD.m.position.set(-0.022, 0.044, 0.0895);
    this._mesh(cyl(0.011, 0.012, 0.012, 28).rotateX(Math.PI / 2).translate(0.05, 0.044, 0.094), M.black, p);
    this._mesh(new THREE.BoxGeometry(0.0016, 0.008, 0.002).translate(0.05, 0.049, 0.1005), M.plastic, p, false);
    // il bagno d'acqua bollente per i metalli
    const t = this.bath = new THREE.Group(); t.position.y = HOT.top; g.add(t);
    const r = BATH.R + 0.0016;
    this._glass(new THREE.LatheGeometry([[0, 0.0005], [r - 0.004, 0.0005], [r, 0.005], [r, BATH.H], [r + 0.002, BATH.H + 0.001]].map(([a, y]) => new THREE.Vector2(a + 1e-5, y)), 64), t);
    this.bathW = this._column(t, BATH.R - 0.0002);
    this.bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false }), 46);
    this.bub.frustumCulled = false; this.bub.renderOrder = 4; this.bub.userData.noAO = this.bub.userData.noOutline = true; t.add(this.bub);
    this.bubbles = Array.from({ length: 46 }, (_, i) => ({ a: i * 2.4, r: BATH.R * 0.9 * Math.sqrt(((i * 0.618) % 1) * 0.9 + 0.05), s: 0.0012 + 0.0018 * ((i * 0.37) % 1), t: (i * 0.271) % 1, v: 0.9 + 0.7 * ((i * 0.53) % 1) }));
    // la scatola isolante del ghiaccio
    const b = this.box = new THREE.Group(); g.add(b);
    this._mesh(new RoundedBoxGeometry(0.17, HOT.top - 0.018, 0.17, 3, 0.008).translate(0, 0.018 + (HOT.top - 0.018) / 2, 0), M.foam, b);
    this.boxD = this._display(b, 0.084, 0.03, 420, 150); this.boxD.m.position.set(0, 0.046, 0.0856);
  }
  /** Che cosa c'è a sinistra: 'water' | 'metal' | 'ice'. */
  setSource(add, T, color) {
    this.plate.visible = add !== 'ice'; this.bath.visible = add === 'metal'; this.box.visible = add === 'ice';
    if (add === 'metal') this._setColumn(this.bathW, 0.003, BATH.level, color);
    this.drawDisplay(add === 'ice' ? this.boxD : this.hotD, [['', T.toFixed(1).replace('.', ',').replace('-', '−'), '°C']], add === 'ice' ? '#8fd8ff' : '#ff8a5c');
  }
  stepBubbles(dt) {
    if (!this.bath.visible) return;
    const d = this.dummy;
    this.bubbles.forEach((b, i) => {
      b.t += dt * b.v; if (b.t > 1) { b.t -= 1; b.a += 1.7; }
      d.position.set(b.r * Math.cos(b.a) + 0.002 * Math.sin(b.t * 14 + i), 0.006 + b.t * (BATH.level - 0.006), b.r * Math.sin(b.a)); d.rotation.set(0, 0, 0); d.scale.setScalar(b.s * (0.5 + b.t)); d.updateMatrix(); this.bub.setMatrixAt(i, d.matrix);
    });
    this.bub.instanceMatrix.needsUpdate = true;
  }

  // ───────────────────────────── il vapore ─────────────────────────────
  _buildSteam() {
    const tex = canvasTexture(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.5, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    this.puffs = Array.from({ length: 22 }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, color: '#ffffff' }));
      s.renderOrder = 9; s.userData.noAO = s.userData.noOutline = true; this.bench.add(s);
      return { s, t: (i * 0.37) % 1, a: i * 2.4, e: i % 2 };
    });
  }
  /** emitters: due sorgenti al massimo, [{ x, y, r, k }] con k da 0 a 1. */
  stepSteam(dt, emitters) {
    for (const p of this.puffs) {
      const e = emitters[p.e];
      p.t += dt * 0.42; if (p.t > 1) { p.t -= 1; p.a += 2.1; }
      p.s.visible = !!e && e.k > 0.02;
      if (!p.s.visible) continue;
      const q = e.r * 0.6 * Math.sqrt(((p.a * 0.31) % 1));
      p.s.position.set(e.x + q * Math.cos(p.a) + 0.008 * Math.sin(p.t * 5 + p.a), e.y + p.t * 0.13, q * Math.sin(p.a) + 0.006 * Math.cos(p.t * 4 + p.a));
      p.s.scale.setScalar(0.022 + p.t * 0.05); p.s.material.opacity = 0.42 * e.k * Math.sin(Math.PI * p.t);
    }
  }

  // ───────────────────────────── il riscaldatore ─────────────────────────────
  _buildElectric() {
    const M = this.M, g = this.elec = new THREE.Group(); this.bench.add(g);
    // due morsetti sul coperchio, le aste d'ottone e la spirale immersa
    const hx = CX - 0.02, top = LID + 0.008, yc = CB + 0.018;
    for (const [s, mat] of [[1, M.red], [-1, M.black]]) {
      const z = s * 0.013;
      this._mesh(cyl(0.0042, 0.0048, 0.006, 20).translate(hx, top + 0.003, z), M.brass, g);
      this._mesh(cyl(0.005, 0.005, 0.012, 20).translate(hx, top + 0.012, z), mat, g);
      this._mesh(cyl(0.0014, 0.0014, top - yc, 12).translate(hx, (top + yc) / 2, z), M.brass, g);
    }
    const pts = [V3(hx, yc, -0.013)];
    for (let i = 0; i <= 120; i++) { const k = i / 120, a = k * Math.PI * 16; pts.push(V3(hx + 0.0072 * Math.sin(a), yc + 0.0072 * (1 - Math.cos(a)), -0.011 + 0.022 * k)); }
    pts.push(V3(hx, yc, 0.013));
    this.coilMat = new THREE.MeshStandardMaterial({ color: '#d8a25a', metalness: 0.7, roughness: 0.4, emissive: '#ff4a1c', emissiveIntensity: 0 });
    this._mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 420, 0.0012, 8), this.coilMat, g);
    // l'alimentatore
    const p = this.supply = new THREE.Group(); p.position.set(-0.26, 0.018, -0.02); g.add(p);
    const W = 0.2, H = 0.11, D = 0.2;
    this._mesh(new RoundedBoxGeometry(W, H, D, 3, 0.008).translate(0, H / 2 + 0.006, 0), M.plastic, p);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this._mesh(cyl(0.008, 0.009, 0.007, 16).translate(sx * (W / 2 - 0.02), 0.0035, sz * (D / 2 - 0.02)), M.black, p);
    this.supD = this._display(p, 0.168, 0.05, 840, 250); this.supD.m.position.set(0, 0.083, D / 2 + 0.0008);
    this.knobV = this._mesh(cyl(0.011, 0.012, 0.014, 32).rotateX(Math.PI / 2), M.black, p); this.knobV.position.set(-0.06, 0.033, D / 2 + 0.007);
    this._mesh(new THREE.BoxGeometry(0.0016, 0.007, 0.002).translate(0, 0.005, 0.0075), M.plastic, this.knobV, false);
    const T = {};
    for (const [id, x, mat] of [['plus', 0.03, M.red], ['minus', 0.066, M.black]]) {
      this._mesh(cyl(0.0055, 0.0055, 0.012, 20).rotateX(Math.PI / 2).translate(x, 0.033, D / 2 + 0.006), mat, p);
      T[id] = V3(p.position.x + x, p.position.y + 0.033, p.position.z + D / 2 + 0.012);
    }
    // i cavi con le spine a banana nei morsetti fissi
    const PLUG = [[0, 0], [0.0021, 0], [0.0021, 0.0013], [0.0033, 0.0016], [0.004, 0.0032], [0.0041, 0.0115], [0.0038, 0.0119], [0.0041, 0.0123], [0.0041, 0.0135], [0.0033, 0.016], [0.0027, 0.0195], [0.0026, 0.021]].map(([r, y]) => new THREE.Vector2(r, y));
    for (const [id, s, mat] of [['plus', 1, M.red], ['minus', -1, M.black]]) {
      const a = V3(hx, top + 0.018, s * 0.013), b = T[id], f = 0.135 + 0.018 * (id === 'plus' ? 0 : 1);
      const up = this._mesh(new THREE.LatheGeometry(PLUG, 18), mat, g); up.position.copy(a);
      const fw = this._mesh(new THREE.LatheGeometry(PLUG, 18), mat, g); fw.position.copy(b); fw.quaternion.setFromUnitVectors(V3(0, 1, 0), V3(0, 0, 1));
      this._wire(g, [a, V3(a.x, a.y + 0.026, a.z), V3(a.x - 0.018, a.y + 0.05, a.z + 0.012), V3(CX - 0.075, 0.215, a.z + 0.035), V3(CX - 0.1, 0.12, a.z + 0.06), V3(CX - 0.115, 0.035, a.z * 0.4 + 0.095), V3(CX - 0.15, 0.0205, f), V3((CX + b.x) / 2 - 0.08, 0.0205, f + 0.004), V3(b.x + 0.03, 0.0215, b.z + 0.05), V3(b.x + 0.004, 0.033, b.z + 0.045), V3(b.x, b.y, b.z + 0.026), b], 0.0022, mat);
    }
  }
  setElectric({ V, I, on }) {
    const n = (v, d) => v.toFixed(d).replace('.', ',');
    this.drawDisplay(this.supD, [['TENSIONE', on ? n(V, 2) : '-,--', 'V'], ['CORRENTE', on ? n(I, 2) : '-,--', 'A']], '#ff6a4a');
    this.knobV.rotation.z = -(V / 12) * 4.4 + 2.2;
    this.coilMat.emissiveIntensity = on ? 0.12 + 0.005 * V * I : 0;
  }

  // ───────────────────────────── il mulinello di Joule ─────────────────────────────
  _buildMill() {
    const M = this.M, g = this.mill, { y: Y, R, H } = JV;
    // il trespolo
    this._mesh(new RoundedBoxGeometry(0.34, 0.03, 0.34, 2, 0.004).translate(0, 1.3, 0), M.oak, g);
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const a = V3(x * 0.135, 1.286, z * 0.135), b = V3(x * 0.185, 0, z * 0.185), leg = this._mesh(new THREE.BoxGeometry(0.032, 1, 0.032), M.oak, g);
      this._stretch(leg, a, b);
    }
    for (const y of [0.35, 0.85]) {
      const k = 0.185 - (0.05 * y) / 1.286;
      for (const s of [-1, 1]) { this._mesh(new THREE.BoxGeometry(2 * k, 0.026, 0.018).translate(0, y, s * k), M.oak, g); this._mesh(new THREE.BoxGeometry(0.018, 0.026, 2 * k).translate(s * k, y + 0.05, 0), M.oak, g); }
    }
    for (const x of [-0.06, 0.06]) this._mesh(new THREE.BoxGeometry(0.022, 0.027, 0.2).translate(x, 1.3285, 0), M.oak, g);      // due listelli: il recipiente tocca poco legno
    // il recipiente di rame in spaccato
    const v = this.vessel = new THREE.Group(); v.position.y = Y; g.add(v);
    this._shell([[0, -0.003], [R + 0.003, -0.003], [R + 0.003, H], [R, H], [R, 0], [0, 0]], M.copper, v);
    this._shell([[0.013, H + 0.0005], [R + 0.005, H + 0.0005], [R + 0.005, H + 0.005], [0.013, H + 0.005]], M.copper, v);
    this._mesh(cyl(0.0135, 0.0135, 0.02, 28, true).translate(0, H + 0.013, 0), M.copper, v);
    this.mWater = this._column(v, R - 0.0006);
    // le pale fisse, attaccate alla parete, e quelle che girano con l'asse
    const tiers = [0.028, 0.068, 0.108, 0.148];
    for (let k = 0; k < 4; k++) {
      const f = new THREE.Group(); f.rotation.y = Math.PI / 4 + (k * Math.PI) / 2; v.add(f);
      this._mesh(new THREE.BoxGeometry(0.004, 0.175, 0.0022).translate(R - 0.005, 0.09, 0), M.brass, f);
      for (const y of [0.048, 0.088, 0.128]) this._mesh(new THREE.BoxGeometry(0.074, 0.015, 0.0016).translate(R - 0.042, y, 0), M.brass, f);
    }
    const p = this.paddle = new THREE.Group(); v.add(p);
    this._mesh(cyl(0.005, 0.005, JV.drum - Y - 0.045, 20).translate(0, (JV.drum - Y - 0.045) / 2 + 0.006, 0), M.brass, p);
    for (let k = 0; k < 8; k++) { const a = new THREE.Group(); a.rotation.y = (k * Math.PI) / 4; p.add(a); for (const y of tiers) this._mesh(new THREE.BoxGeometry(0.076, 0.02, 0.0016).translate(0.047, y, 0), M.alu, a); }
    this._mesh(cyl(0.0022, 0.0022, 0.2, 14).translate(0.062, 0.215, 0.045), M.chrome, v);
    this._mesh(cyl(0.006, 0.005, 0.03, 18).translate(0.062, 0.315, 0.045), M.black, v);
    // il tamburo con la manovella e il perno che lo lega all'asse
    const d = this.drum = new THREE.Group(); d.position.y = JV.drum; g.add(d);
    this._mesh(cyl(JOULE.drum, JOULE.drum, 0.07, 48), M.wood, d);
    for (const s of [-1, 1]) this._mesh(cyl(JOULE.drum + 0.008, JOULE.drum + 0.008, 0.006, 48).translate(0, s * 0.038, 0), M.wood, d);
    this._mesh(cyl(0.005, 0.005, 0.07, 16).translate(0, 0.07, 0), M.brass, d);
    this._mesh(new RoundedBoxGeometry(0.075, 0.007, 0.012, 2, 0.002).translate(0.031, 0.104, 0), M.brass, d);
    this._mesh(cyl(0.006, 0.0075, 0.036, 18).translate(0.062, 0.125, 0), M.wood, d);
    this.pin = this._mesh(cyl(0.0024, 0.0024, 0.032, 12).rotateZ(Math.PI / 2), M.chrome, g);
    // le due torri con le carrucole, i pesi e i righelli
    this.wheels = [-1, 1].map((s) => {
      const t = new THREE.Group(); g.add(t);
      const x = s * JV.wx, yw = JV.drum + JV.wr, zc = -s * JOULE.drum, zp = -0.19;
      this._mesh(new RoundedBoxGeometry(0.07, 0.04, 0.5, 2, 0.004).translate(x, 0.02, -0.06), M.wood, t);
      this._mesh(new RoundedBoxGeometry(0.34, 0.035, 0.06, 2, 0.004).translate(x, 0.0175, zp), M.wood, t);
      this._mesh(new THREE.BoxGeometry(0.05, 1.98, 0.05).translate(x, 0.04 + 0.99, zp), M.oak, t);
      for (const z of [-0.055, 0.075]) this._mesh(new THREE.BoxGeometry(0.016, 0.06, 0.012).translate(x, yw, zc + z - 0.01), M.brass, t);
      this._mesh(new THREE.BoxGeometry(0.03, 0.026, zc + 0.08 - zp).translate(x, yw + 0.042, (zc + 0.08 + zp) / 2), M.oak, t);
      const w = new THREE.Group(); w.position.set(x, yw, zc); t.add(w);
      this._mesh(new THREE.TorusGeometry(JV.wr - 0.006, 0.0075, 12, 80), M.oak, w);
      this._mesh(cyl(0.022, 0.022, 0.018, 28).rotateX(Math.PI / 2), M.brass, w);
      for (let k = 0; k < 6; k++) this._mesh(new THREE.BoxGeometry(JV.wr - 0.03, 0.011, 0.008).translate((JV.wr - 0.008) / 2 + 0.008, 0, 0).rotateZ((k * Math.PI) / 3), M.oak, w);
      this._mesh(cyl(JOULE.axle, JOULE.axle, 0.036, 32).rotateX(Math.PI / 2).translate(0, 0, 0.03), M.wood, w);
      this._mesh(cyl(0.005, 0.005, 0.15, 16).rotateX(Math.PI / 2).translate(0, 0, 0.005), M.chrome, w);
      // il peso di piombo, appeso al rullo
      const b = new THREE.Group(); b.position.set(s * HANG, 0, zc + 0.03); t.add(b);
      const body = this._mesh(new THREE.BufferGeometry(), M.lead, b);
      this._mesh(new THREE.TorusGeometry(0.009, 0.0022, 8, 28).translate(0, JV.weight + 0.008, 0), M.brass, b);
      const cord = this._mesh(cyl(0.0014, 0.0014, 1, 8), M.cord, t);
      // la corda dal bordo della carrucola al tamburo, orizzontale
      this._bar(t, V3(x, JV.drum, zc), V3(0, JV.drum, zc), 0.0012, M.cord, 8);
      const rl = this._rule(t, 160, 0.04); rl.position.set(s * (HANG + 0.1), JV.wy0, zc + 0.02);
      this._mesh(new THREE.BoxGeometry(0.046, 1.66, 0.01).translate(s * (HANG + 0.1), 0.03 + 0.83, zc + 0.0145), M.oak, t);
      this._mesh(new RoundedBoxGeometry(0.11, 0.03, 0.12, 2, 0.004).translate(s * (HANG + 0.1), 0.015, zc + 0.014), M.wood, t);
      return { w, b, body, cord, s, yw, zc };
    });
    this._mesh(new THREE.BoxGeometry(2 * JV.wx + 0.05, 0.045, 0.045).translate(0, 1.995, -0.19), M.oak, g);
    this.mass = 0;
  }
  /** Un righello verticale in centimetri, da 0 (in basso) a n. */
  _rule(parent, n, w) {
    const px = 25, W = 100, H = n * px;
    const tex = canvasTexture(W, H, (g) => {
      g.fillStyle = '#f7f3e6'; g.fillRect(0, 0, W, H); g.fillStyle = '#15181c'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `700 25px ${FONT}`;
      for (let i = 0; i <= n; i++) { const y = H - i * px, big = i % 10 === 0; g.fillRect(0, y - 1, big ? 38 : i % 5 === 0 ? 28 : 18, 2); if (big && i > 0 && i < n) g.fillText(String(i), 69, y); }
    }, { aniso: 16 });
    return this._mesh(new THREE.PlaneGeometry(w, n / 100).translate(0, n / 200, 0), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), parent, false);
  }
  /** s: quanto sono scesi i pesi; spin e drum: angoli dell'asse e del tamburo; M: massa di un peso; linked: il perno è inserito. */
  setMill({ s, spin, drum, M, mw, color, linked }) {
    if (M !== this.mass) {
      this.mass = M;
      const r = Math.sqrt(M / (11340 * Math.PI * JV.weight));
      for (const w of this.wheels) { w.body.geometry.dispose(); w.body.geometry = cyl(r, r, JV.weight, 56).translate(0, JV.weight / 2, 0); }
    }
    this._setColumn(this.mWater, 0.0005, mw / (998 * Math.PI * (JV.R - 0.0006) ** 2), color);
    this.paddle.rotation.y = spin; this.drum.rotation.y = drum;
    const out = linked ? 0 : 0.05;
    this.pin.position.set(out * Math.cos(drum), JV.drum - 0.058, -out * Math.sin(drum)); this.pin.rotation.y = drum;
    for (const w of this.wheels) {
      w.w.rotation.z = -w.s * (s / JOULE.axle);
      w.b.position.y = JV.wy0 + JOULE.h - s;
      this._stretch(w.cord, V3(w.s * HANG, w.b.position.y + JV.weight + 0.016, w.zc + 0.03), V3(w.s * HANG, w.yw, w.zc + 0.03));
    }
  }

  // ───────────────────────────── quale apparato ─────────────────────────────
  setExp(exp) {
    this.bench.visible = exp !== 'joule'; this.mill.visible = exp === 'joule';
    this.gantry.visible = this.hot.visible = exp === 'mix';
    this.elec.visible = exp === 'elec';
    this.knob.visible = exp === 'mix';
    if (exp !== 'mix') { this.setJug(false); this.setStream(false); this.setIce([]); this.setSample(false, {}); }
  }
}
export const liquidColor = (key, out) => out.set(LIQUIDS[key].color);
