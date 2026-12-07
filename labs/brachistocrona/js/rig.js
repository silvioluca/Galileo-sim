// rig.js — gli apparati in 3D, appoggiati sul pavimento.
// Le piste: due tondini d'alluminio che seguono la curva, tenuti da staffe su un tubo colorato, con le aste fino alla
// tavola di base; in partenza un elettromagnete tiene la pallina d'acciaio, dietro c'è il pannello quadrettato. La gara
// ha in fondo il portale con le fotocellule e i paracolpi; la conca ha il portale sul fondo.
// Il pendolo: una traversa di legno con le due ganasce a forma di cicloide, il filo che ci si appoggia, e davanti un
// pendolo semplice lungo uguale; sotto, due fotocellule a forcella.
// Le curve sono quelle del centro delle palline: in coordinate locali x verso destra, y = Y0 − profondità.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { SegBuffer } from '../../../shared/js/lines.js';
import { BALL, NP, cheek } from './physics.js';

const MONO = '"Geist Mono Variable", Consolas, monospace';
const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const cyl = (r0, r1, h, seg = 24, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const NL = 6, LW = 0.085;                          // corsie e loro distanza
export const BASE_H = 0.03;                               // spessore della tavola
export const Y_RACE = 1.16, Y_BOWL = 0.72;                // quota della partenza (gara) e dei bordi (conca)
export const POST = 0.07;                                 // dall'arrivo al paracolpi (centri)
const PRE = 0.075;                                        // i binari proseguono dietro la partenza
const SPINE = 0.017;                                      // dal piano dei tondini all'asse del tubo
const NS = 240, MAXP = 30, STROBE = 70;
export const PZ = { cyc: -0.1, arc: 0.12 }, BOB_R = 0.022, CLEAR = 0.2;   // i due piani dei pendoli; quota del punto più basso
export const laneZ = (i, n) => ((n - 1) / 2 - i) * LW;

/** Un tubo che segue una curva piana, in un buffer di dimensioni fisse: si aggiorna senza ricrearlo. */
class Sweep {
  constructor(n, m, mat, parent) {
    this.n = n; this.m = m;
    const rings = n + 2, nv = rings * (m + 1), idx = [];
    this.pos = new Float32Array(nv * 3); this.nor = new Float32Array(nv * 3);
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  /** P: [{x, y, nx, ny}] con n la normale verso i binari; off: distanza lungo n; z; r: raggio del tubo. */
  update(P, off, z, r) {
    const { n, m, pos, nor } = this;
    let k = 0;
    for (let i = 0; i < n + 2; i++) {
      const cap = i === 0 || i === n + 1, p = P[Math.min(n - 1, Math.max(0, i - 1))], rr = cap ? 0 : r, sg = i === 0 ? -1 : 1;
      for (let j = 0; j <= m; j++, k += 3) {
        const a = (j / m) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        pos[k] = p.x + p.nx * (off + rr * c); pos[k + 1] = p.y + p.ny * (off + rr * c); pos[k + 2] = z + rr * s;
        // la tangente è (−ny, nx): la normale sui tappi
        if (cap) { nor[k] = -p.ny * sg; nor[k + 1] = p.nx * sg; nor[k + 2] = 0; } else { nor[k] = p.nx * c; nor[k + 1] = p.ny * c; nor[k + 2] = s; }
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.normal.needsUpdate = true;
  }
}

function woodTexture(base, dark, n = 110) {
  return canvasTexture(1024, 512, (g, W, H) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let i = 0; i < n; i++) {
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
    this.group = new THREE.Group(); this.group.name = 'brachistocrona';
    const std = (o) => new THREE.MeshStandardMaterial(o);
    this.M = {
      alu: std({ color: '#d0d3d8', metalness: 1, roughness: 0.28 }),
      chrome: std({ color: '#e4e5e6', metalness: 1, roughness: 0.14 }),
      steel: std({ color: '#b9bec5', metalness: 1, roughness: 0.3 }),
      black: std({ color: '#17181b', metalness: 0.2, roughness: 0.5 }),
      iron: std({ color: '#2c3440', metalness: 0.55, roughness: 0.48 }),
      rubber: std({ color: '#1b1c1e', metalness: 0, roughness: 0.92 }),
      brass: std({ color: '#d0a955', metalness: 1, roughness: 0.25 }),
      plastic: std({ color: '#eceae5', metalness: 0, roughness: 0.5 }),
      wood: std({ map: woodTexture('#8a5c34', 'rgba(52, 30, 12,'), roughness: 0.62 }),
      pear: std({ map: woodTexture('#c99a63', 'rgba(110, 66, 26,'), roughness: 0.55 }),
    };
    this.tracks = new THREE.Group(); this.pend = new THREE.Group();
    this.group.add(this.tracks, this.pend);
    this._buildFrame();
    this.lanes = Array.from({ length: NL }, () => this._buildLane());
    this._buildGenerator();
    this._buildHandles();
    this._buildPendulums();
    this._buildTimer();
  }
  _mesh(geo, mat, parent, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast && !mat.transparent; m.receiveShadow = true;
    parent.add(m); return m;
  }
  /** Cilindro unitario steso fra due punti. */
  _stretch(m, a, b) {
    const d = b.clone().sub(a), len = Math.max(1e-5, d.length());
    m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(1, len, 1); m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.divideScalar(len));
  }

  // ───────────────────────────── tavola, pannello, portale ─────────────────────────────
  _buildFrame() {
    const M = this.M, T = this.tracks;
    this.base = this._mesh(new THREE.BoxGeometry(1, 1, 1), M.wood, T);
    // pannello quadrettato: quadretti da 10 cm divisi in 2 cm, con un nodo sulla partenza
    this.gridTex = canvasTexture(512, 512, (g, W, H) => {
      g.fillStyle = '#f3f3ee'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(60, 84, 110, 0.2)'; g.lineWidth = 2;
      for (let i = 1; i < 5; i++) { const p = (i * W) / 5; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, H); g.moveTo(0, p); g.lineTo(W, p); g.stroke(); }
      g.strokeStyle = 'rgba(44, 70, 100, 0.55)'; g.lineWidth = 5; g.strokeRect(0, 0, W, H);
    }, { repeat: true, aniso: 16 });
    this.panel = new THREE.Group(); T.add(this.panel);
    this.board = this._mesh(new THREE.BoxGeometry(1, 1, 0.008), M.plastic, this.panel);
    this.sheet = this._mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: this.gridTex, roughness: 0.7 }), this.panel, false);
    this.edges = Array.from({ length: 4 }, () => this._mesh(new THREE.BoxGeometry(1, 1, 1), M.alu, this.panel));
    this.legs = [0, 1].map(() => this._mesh(new THREE.BoxGeometry(0.02, 1, 0.02), M.alu, this.panel));
    this.zeroLine = this._mesh(new THREE.BoxGeometry(1, 0.0025, 0.0008), new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.7 }), this.panel, false);
    const letter = (t) => this._mesh(new THREE.PlaneGeometry(0.06, 0.06), new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.7, map: canvasTexture(128, 128, (g) => { g.clearRect(0, 0, 128, 128); g.fillStyle = '#15181c'; g.font = `700 92px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 64, 70); }) }), this.panel, false);
    this.lA = letter('A'); this.lB = letter('B');
    // portale con le fotocellule: i montanti ai lati, la traversa, le piastrine fra una corsia e l'altra
    this.gate = new THREE.Group(); T.add(this.gate);
    this.gPosts = [0, 1].map(() => this._mesh(new THREE.BoxGeometry(0.01, 1, 0.01), M.black, this.gate));
    this.gBar = this._mesh(new THREE.BoxGeometry(0.012, 0.012, 1), M.black, this.gate);
    this.gPlates = Array.from({ length: NL * 2 }, () => this._mesh(new THREE.BoxGeometry(0.01, 0.075, 0.003).translate(0, 0.028, 0), M.black, this.gate));
    this.gBeams = Array.from({ length: NL }, () => {
      const m = new THREE.Mesh(cyl(0.0008, 0.0008, LW * 0.62, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.8, toneMapped: false }));
      m.userData.noAO = m.userData.noOutline = true; this.gate.add(m); return m;
    });
  }
  /** Le misure dell'apparato: w larghezza (x), Y0 quota della partenza, depth profondità massima, n corsie, gate {x, d}. */
  setFrame({ x0, x1, Y0, depth, n, gate, B }) {
    const zw = n * LW, zb = -zw / 2 - 0.075, bw = x1 - x0 + 0.34, cx = (x0 + x1) / 2;
    this.tracks.position.x = -cx;
    this.base.scale.set(bw, BASE_H, zw + 0.2); this.base.position.set(cx, BASE_H / 2, -0.02);
    // il pannello parte sempre da un quadretto intero, così la partenza cade su un nodo della griglia
    const px0 = Math.floor((x0 - 0.05) * 10 + 1e-6) / 10, px1 = Math.ceil((x1 + 0.05) * 10 - 1e-6) / 10, up = 0.1, dn = Math.min(Math.ceil((depth + 0.04) * 10) / 10, Math.floor((Y0 - 0.07) * 10) / 10);
    const pw = px1 - px0, ph = up + dn, py = Y0 + (up - dn) / 2, pcx = (px0 + px1) / 2;
    this.board.scale.set(pw, ph, 1); this.board.position.set(pcx, py, zb);
    this.sheet.scale.set(pw, ph, 1); this.sheet.position.set(pcx, py, zb + 0.0045);
    this.gridTex.repeat.set(Math.round(pw * 10), Math.round(ph * 10));
    this.gridTex.offset.set(0, 0);
    const E = this.edges;
    for (const [i, s] of [[0, 1], [1, -1]]) { E[i].scale.set(pw + 0.02, 0.01, 0.018); E[i].position.set(pcx, py + (s * (ph + 0.01)) / 2, zb); }
    for (const [i, s] of [[2, 1], [3, -1]]) { E[i].scale.set(0.01, ph + 0.02, 0.018); E[i].position.set(pcx + (s * (pw + 0.01)) / 2, py, zb); }
    const lh = py - ph / 2 - BASE_H;
    this.legs.forEach((l, i) => { l.scale.set(1, Math.max(0.001, lh), 1); l.position.set(pcx + (i ? 1 : -1) * (pw / 2 - 0.08), BASE_H + lh / 2, zb); });
    this.zeroLine.scale.x = pw; this.zeroLine.position.set(pcx, Y0, zb + 0.0055);
    this.lA.visible = this.lB.visible = !!B;
    if (B) { this.lA.position.set(0.045, Y0 + 0.045, zb + 0.006); this.lB.position.set(B.x + 0.01, Y0 - B.d + 0.15, zb + 0.006); }
    // il portale
    const gy = Y0 - gate.d, top = gy + 0.062;
    this.gate.position.x = gate.x;
    this.gPosts.forEach((p, i) => { p.scale.y = top - BASE_H; p.position.set(0, (top + BASE_H) / 2, (i ? -1 : 1) * (zw / 2 + 0.008)); });
    this.gBar.scale.z = zw + 0.026; this.gBar.position.set(0, top, 0);
    for (let i = 0; i < NL; i++) {
      const z = laneZ(i, n), on = i < n;
      this.gBeams[i].visible = on; this.gBeams[i].position.set(0, gy, z);
      for (const k of [0, 1]) { const p = this.gPlates[2 * i + k]; p.visible = on; p.position.set(0, gy - 0.01, z + (k ? -1 : 1) * LW * 0.33); }
    }
    this.timer.position.set(-cx + x1 - 0.08, 0, zw / 2 + 0.26);
  }

  // ───────────────────────────── una pista ─────────────────────────────
  _buildLane() {
    const M = this.M, g = new THREE.Group(); g.visible = false; this.tracks.add(g);
    const paint = new THREE.MeshStandardMaterial({ color: '#888888', roughness: 0.38, metalness: 0.1 });
    const L = { g, paint, rails: [new Sweep(NS, 8, M.alu, g), new Sweep(NS, 8, M.alu, g)], spine: new Sweep(NS, 10, paint, g), key: '' };
    const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; g.add(m); return m; };
    L.ties = inst(new THREE.BoxGeometry(0.003, SPINE + 0.002, 2 * BALL.gap + 0.004), M.steel, MAXP);
    L.posts = inst(cyl(0.003, 0.003, 1, 10), M.chrome, 12);
    L.feet = inst(cyl(0.011, 0.012, 0.006, 20), M.black, 12);
    // elettromagnete: il polo tocca la pallina da monte (asse locale x nel verso della discesa)
    L.magnet = new THREE.Group(); g.add(L.magnet);
    this._mesh(cyl(0.0055, 0.0055, 0.008).rotateZ(Math.PI / 2).translate(-0.004, 0, 0), M.steel, L.magnet);
    this._mesh(cyl(0.0095, 0.0095, 0.03, 32).rotateZ(Math.PI / 2).translate(-0.023, 0, 0), M.black, L.magnet);
    this._mesh(cyl(0.0097, 0.0097, 0.012, 32).rotateZ(Math.PI / 2).translate(-0.023, 0, 0), new THREE.MeshStandardMaterial({ color: '#b4552d', metalness: 0.8, roughness: 0.4 }), L.magnet);
    this._mesh(new THREE.BoxGeometry(0.01, BALL.h + SPINE, 0.005).translate(-0.041, -(BALL.h + SPINE) / 2, 0), M.steel, L.magnet);
    L.led = this._mesh(new THREE.SphereGeometry(0.0022, 12, 8).translate(-0.023, 0.0105, 0), new THREE.MeshBasicMaterial({ color: '#ff3a22', toneMapped: false }), L.magnet, false);
    // paracolpi
    L.stop = new THREE.Group(); g.add(L.stop);
    this._mesh(cyl(0.012, 0.012, 0.008, 28).rotateZ(Math.PI / 2).translate(0.004, 0, 0), M.rubber, L.stop);
    this._mesh(new THREE.BoxGeometry(0.004, 0.026 + BALL.h + SPINE - 0.013, 0.024).translate(0.01, (0.013 - BALL.h - SPINE) / 2, 0), M.steel, L.stop);
    // la pallina, con una striscia che ne mostra la rotazione
    L.cv = document.createElement('canvas'); L.cv.width = 256; L.cv.height = 128;
    L.tex = new THREE.CanvasTexture(L.cv); L.tex.colorSpace = THREE.SRGBColorSpace;
    L.ball = this._mesh(new THREE.SphereGeometry(BALL.r, 40, 28), new THREE.MeshPhysicalMaterial({ map: L.tex, roughness: 0.25, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1 }), g);
    // le posizioni a intervalli di tempo uguali
    L.strobe = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0055, 14, 10), new THREE.MeshBasicMaterial({ color: '#888888' }), STROBE);
    L.strobe.count = 0; L.strobe.frustumCulled = false; L.strobe.userData.noAO = L.strobe.userData.noOutline = true; g.add(L.strobe);
    return L;
  }
  /** Spegne le corsie dalla n in poi. */
  setLaneCount(n) { this.lanes.forEach((L, i) => { L.g.visible = i < n; }); }
  /** Costruisce la pista i: track, colore, z; race: con il tratto prima della partenza e il paracolpi. */
  setLane(i, { track, color, z, Y0, race, s0 }) {
    const L = this.lanes[i];
    L.g.visible = true; L.g.position.set(0, Y0, z); L.Y0 = Y0; L.track = track;
    if (L.color !== color) {
      L.color = color; L.paint.color.set(color); L.strobe.material.color.set(color);
      const c = L.cv.getContext('2d'); c.fillStyle = color; c.fillRect(0, 0, 256, 128); c.fillStyle = '#ffffff'; c.fillRect(0, 56, 256, 16); c.fillRect(0, 0, 14, 128); c.fillRect(128, 0, 14, 128);
      L.tex.needsUpdate = true;
    }
    const P = [], q = {}, push = (x, d, f) => P.push({ x, y: -d, nx: -Math.sin(f), ny: -Math.cos(f), f });
    const n0 = race ? 2 : 0, nm = NS - n0 * 2;
    if (race) { const f = track.f[0]; for (const u of [PRE, PRE / 2]) push(track.x[0] - u * Math.cos(f), track.d[0] - u * Math.sin(f), f); }
    for (let k = 0; k < nm; k++) { const j = Math.round((k / (nm - 1)) * track.nc); push(track.x[j], track.d[j], track.f[j]); }
    if (race) { const f = track.f[track.nc]; for (const u of [POST / 2, POST + BALL.r + 0.014]) push(track.x[track.nc] + u * Math.cos(f), track.d[track.nc] + u * Math.sin(f), f); }
    L.rails[0].update(P, BALL.h, BALL.gap, BALL.rail); L.rails[1].update(P, BALL.h, -BALL.gap, BALL.rail);
    L.spine.update(P, BALL.h + SPINE, 0, 0.0045);
    // staffe, una ogni dieci centimetri, e aste fino alla tavola
    const m = new THREE.Matrix4(), e = new THREE.Quaternion(), zAxis = V3(0, 0, 1), one = V3(1, 1, 1);
    const nt = Math.min(MAXP, Math.max(4, Math.round(track.len / 0.1)));
    for (let k = 0; k < nt; k++) {
      track.at(((k + 0.5) / nt) * track.len, q);
      const off = BALL.h + SPINE / 2;
      m.compose(V3(q.x - Math.sin(q.f) * off, -q.d - Math.cos(q.f) * off, 0), e.setFromAxisAngle(zAxis, -q.f), one); L.ties.setMatrixAt(k, m);
    }
    L.ties.count = nt; L.ties.instanceMatrix.needsUpdate = true;
    const xa = track.x[0], xb = track.x[track.nc], list = [0.004 * track.len];
    for (const u of race ? [0.16, 0.34, 0.52, 0.7, 0.88] : [0.12, 0.28, 0.42, 0.58, 0.72, 0.88]) list.push(track.sAtX(xa + (xb - xa) * u));
    list.push(race ? track.len + POST * 0.8 : 0.996 * track.len);
    let np = 0;
    for (const s of list) {
      track.at(s, q);
      const off = BALL.h + SPINE, x = q.x - Math.sin(q.f) * off, y = -q.d - Math.cos(q.f) * off, yb = BASE_H - Y0, h = y - yb;
      if (h < 0.004) continue;
      m.compose(V3(x, yb + h / 2, 0), e.identity(), V3(1, h, 1)); L.posts.setMatrixAt(np, m);
      m.compose(V3(x, yb + 0.003, 0), e, one); L.feet.setMatrixAt(np, m); np++;
    }
    L.posts.count = L.feet.count = np; L.posts.instanceMatrix.needsUpdate = L.feet.instanceMatrix.needsUpdate = true;
    L.stop.visible = race;
    if (race) { track.at(track.total, q); L.stop.position.set(q.x + Math.cos(q.f) * BALL.r, -q.d - Math.sin(q.f) * BALL.r, 0); L.stop.rotation.z = -q.f; }
    this.setMagnet(i, s0, true);
    this.setStrobe(i, []);
  }
  /** L'elettromagnete alla distanza s0 (acceso tiene la pallina). Sul lato destro della conca la discesa è verso sinistra. */
  setMagnet(i, s0, on) {
    const L = this.lanes[i], q = L.track.at(s0), back = q.f < 0;
    const c = Math.cos(q.f), s = Math.sin(q.f), k = back ? 1 : -1;
    L.magnet.position.set(q.x + k * c * BALL.r, -q.d - k * s * BALL.r, 0);
    L.magnet.rotation.set(0, back ? Math.PI : 0, back ? q.f : -q.f);
    L.led.visible = on;
  }
  setMagnetOn(on) { for (const L of this.lanes) L.led.visible = on; }
  setBall(i, b) { const m = this.lanes[i].ball; m.position.set(b.x, -b.d, 0); m.rotation.z = -b.spin; }
  setStrobe(i, pts) {
    const S = this.lanes[i].strobe, m = new THREE.Matrix4(), n = Math.min(STROBE, pts.length);
    for (let k = 0; k < n; k++) S.setMatrixAt(k, m.makeTranslation(pts[k][0], -pts[k][1], 0));
    S.count = n; S.instanceMatrix.needsUpdate = true;
  }
  setBeam(i, cut) { this.gBeams[i].material.opacity = cut ? 0.1 : 0.8; }

  // ───────────────────────────── il cerchio generatore e i punti della curva libera ─────────────────────────────
  _buildGenerator() {
    const mat = new THREE.MeshBasicMaterial({ color: '#2c67dc', transparent: true, opacity: 0.85 }), g = this.gen = new THREE.Group();
    g.visible = false; this.tracks.add(g);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.0018, 8, 120), mat);
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.MeshBasicMaterial({ color: '#2c67dc', transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }));
    this.spoke = new THREE.Mesh(cyl(0.0014, 0.0014, 1, 8), mat); this.hub = new THREE.Mesh(new THREE.SphereGeometry(0.006, 16, 12), mat);
    this.roof = new THREE.Mesh(cyl(0.0016, 0.0016, 1, 8), new THREE.MeshBasicMaterial({ color: '#15181c' }));
    for (const o of [this.ring, this.disc, this.spoke, this.hub, this.roof]) { o.userData.noAO = o.userData.noOutline = true; g.add(o); }
    this.genR = 0;
  }
  /** Il cerchio di raggio R che rotola sotto la retta orizzontale della partenza, girato di th. */
  setGenerator(show, { R = 0, th = 0, z = 0, Y0 = 0, x1 = 1 } = {}) {
    this.gen.visible = show;
    if (!show) return;
    if (Math.abs(R - this.genR) > 1e-5) { this.genR = R; this.ring.geometry.dispose(); this.ring.geometry = new THREE.TorusGeometry(R, 0.0018, 8, 120); this.disc.scale.setScalar(R); }
    this.gen.position.set(0, Y0, z);
    const c = V3(R * th, -R, 0);
    for (const o of [this.ring, this.disc, this.hub]) o.position.copy(c);
    this._stretch(this.spoke, c, V3(R * (th - Math.sin(th)), -R * (1 - Math.cos(th)), 0));
    this._stretch(this.roof, V3(-0.03, 0.001, 0), V3(x1, 0.001, 0));
  }
  _buildHandles() {
    this.handles = Array.from({ length: NP }, () => {
      const g = new THREE.Group(); this.tracks.add(g);
      const a = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 24, 18), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 }));
      const b = new THREE.Mesh(new THREE.TorusGeometry(0.0135, 0.0024, 10, 40), new THREE.MeshBasicMaterial({ color: '#e8452c' }));
      a.castShadow = true; for (const o of [a, b]) { o.userData.noOutline = true; g.add(o); }
      return g;
    });
  }
  /** pts: [[x, d]] dei punti da trascinare, oppure null. */
  setHandles(pts, z, Y0, active) {
    this.handles.forEach((h, i) => {
      h.visible = !!pts;
      if (!pts) return;
      h.position.set(pts[i][0], Y0 - pts[i][1], z + 0.03); h.scale.setScalar(active === i ? 1.35 : 1);
    });
  }

  // ───────────────────────────── i pendoli ─────────────────────────────
  _buildPendulums() {
    const M = this.M, g = this.pend;
    this.beam = this._mesh(new RoundedBoxGeometry(1, 0.045, 0.055, 2, 0.003), M.wood, g);
    this.cols = [0, 1].map(() => this._mesh(new THREE.BoxGeometry(0.04, 1, 0.04), M.wood, g));
    this.pfeet = [0, 1].map(() => this._mesh(new RoundedBoxGeometry(0.06, 0.03, 0.46, 2, 0.004), M.wood, g));
    this.tie = this._mesh(cyl(0.007, 0.007, 1, 16).rotateZ(Math.PI / 2), M.brass, g);
    this.cheeks = [0, 1].map(() => this._mesh(new THREE.BufferGeometry(), M.pear, g));
    // il punto di sospensione fra le ganasce e il braccio del pendolo semplice
    this.clamp = this._mesh(new THREE.BoxGeometry(0.008, 0.016, 0.046), M.brass, g);
    this.arm = this._mesh(cyl(0.006, 0.006, PZ.arc - PZ.cyc + 0.02, 20).rotateX(Math.PI / 2), M.brass, g);
    this.armTip = this._mesh(cyl(0.0085, 0.0085, 0.012, 24).rotateX(Math.PI / 2), M.brass, g);
    this.bobs = {}; this.gates = {}; this.pBeams = {};
    for (const [k, col] of [['cyc', '#e0301e'], ['arc', '#1f5fd6']]) {
      this.bobs[k] = this._mesh(new THREE.SphereGeometry(BOB_R, 40, 28), new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.25, metalness: 0.15, clearcoat: 1 }), g);
      const f = this.gates[k] = new THREE.Group(); f.position.z = PZ[k]; g.add(f);
      this._mesh(new RoundedBoxGeometry(0.07, 0.012, 0.11, 2, 0.003).translate(0, 0.006, 0), M.iron, f);
      this._mesh(cyl(0.005, 0.005, CLEAR - 0.056, 16).translate(0, 0.012 + (CLEAR - 0.056) / 2, 0), M.chrome, f);
      this._mesh(new THREE.BoxGeometry(0.016, 0.012, 0.092).translate(0, CLEAR - 0.04, 0), M.black, f);
      for (const s of [-1, 1]) this._mesh(new THREE.BoxGeometry(0.016, 0.054, 0.01).translate(0, CLEAR - 0.014, s * 0.041), M.black, f);
      const b = this.pBeams[k] = new THREE.Mesh(cyl(0.0008, 0.0008, 0.072, 6).rotateX(Math.PI / 2).translate(0, CLEAR, 0), new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.8, toneMapped: false }));
      b.userData.noAO = b.userData.noOutline = true; f.add(b);
    }
    const line = (max, w, op = 1) => {
      const buf = new SegBuffer(max), l = new LineSegments2(buf.geometry(), new LineMaterial({ vertexColors: true, linewidth: w, worldUnits: true, transparent: op < 1, opacity: op }));
      l.frustumCulled = false; l.userData.noOutline = true; g.add(l); return { buf, l };
    };
    this.strings = line(80, 0.0022);
    this.paths = line(400, 0.0026, 0.75);
    this.ell = 0;
  }
  /** Il telaio per pendoli lunghi ell: ganasce, traversa, montanti, traiettorie. */
  setPendulums(ell) {
    if (ell === this.ell) return;
    this.ell = ell;
    const R = ell / 4, Y = ell + CLEAR, aMax = 1.4, xe = cheek(R, aMax)[0], half = Math.PI * R + 0.1;
    this.beam.scale.x = 2 * half + 0.04; this.beam.position.set(0, Y + 0.0225, PZ.cyc);
    this.cols.forEach((c, i) => { c.scale.y = Y - 0.03; c.position.set((i ? 1 : -1) * half, 0.03 + (Y - 0.03) / 2, PZ.cyc); });
    this.pfeet.forEach((f, i) => f.position.set((i ? 1 : -1) * half, 0.015, 0));
    this.tie.scale.x = 2 * half; this.tie.position.set(0, 0.06, PZ.cyc - 0.01);
    this.cheeks.forEach((m, i) => {
      const sg = i ? -1 : 1, sh = new THREE.Shape();
      sh.moveTo(0, 0);
      for (let k = 1; k <= 60; k++) { const [x, d] = cheek(R, (aMax * k) / 60); sh.lineTo(sg * x, -d); }
      sh.lineTo(sg * (xe + 0.012), -cheek(R, aMax)[1]); sh.lineTo(sg * (xe + 0.012), 0); sh.closePath();
      m.geometry.dispose();
      m.geometry = new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: false }).translate(0, 0, -0.004);
      const uv = m.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 2.2, uv.getY(k) * 4);
      m.position.set(0, Y, PZ.cyc);
    });
    this.clamp.position.set(0, Y + 0.004, PZ.cyc);
    this.arm.position.set(0, Y + 0.012, (PZ.arc + PZ.cyc) / 2 + 0.01); this.armTip.position.set(0, Y + 0.004, PZ.arc);
    const b = this.paths.buf, c1 = new THREE.Color('#e0301e'), c2 = new THREE.Color('#1f5fd6'), n = 120, A = 1.42;
    b.reset();
    for (let k = 0; k < n; k++) {
      const a = -A + (2 * A * k) / n, e = -A + (2 * A * (k + 1)) / n, C = (t) => [R * (2 * t + Math.sin(2 * t)), Y - R * (3 + Math.cos(2 * t))];
      const [xa, ya] = C(a), [xb, yb] = C(e);
      b.push(xa, ya, PZ.cyc, xb, yb, PZ.cyc, c1, 0, 0);
      if (k % 2 === 0) b.push(ell * Math.sin(a), Y - ell * Math.cos(a), PZ.arc, ell * Math.sin(e), Y - ell * Math.cos(e), PZ.arc, c2, 0, 0);
    }
    b.commit();
    this.timer.position.set(half - 0.2, 0, 0.42);
  }
  showPaths(v) { this.paths.l.visible = v; }
  /** Fili e sfere. ps: { cyc, arc } i due pendoli. */
  drawPendulums(ps) {
    const Y = this.ell + CLEAR, R = this.ell / 4, b = this.strings.buf, col = new THREE.Color('#2a2620');
    b.reset();
    for (const k of ['cyc', 'arc']) {
      const a = ps[k].ang, [x, d] = ps[k].pos(a), z = PZ[k];
      let px = 0, pd = 0;
      if (k === 'cyc') {
        // la parte del filo appoggiata alla ganascia
        const n = Math.ceil(Math.abs(a) / 0.05), sg = Math.sign(a);
        // (il filo ha il suo spessore: passa appena sotto il bordo, lungo la normale)
        for (let j = 1; j <= n; j++) { const e = (Math.abs(a) * j) / n, [cx, cd] = cheek(R, e), qx = sg * (cx - 0.0014 * Math.cos(e)), qd = cd + 0.0014 * Math.sin(e); b.push(px, Y - pd, z, qx, Y - qd, z, col, 0, 0); px = qx; pd = qd; }
      }
      b.push(px, Y - pd, z, x, Y - d, z, col, 0, 0);
      this.bobs[k].position.set(x, Y - d, z);
      this.pBeams[k].material.opacity = Math.hypot(x, d - this.ell) < BOB_R ? 0.1 : 0.8;
    }
    b.commit();
  }

  // ───────────────────────────── cronometro ─────────────────────────────
  _buildTimer() {
    const M = this.M, g = this.timer = new THREE.Group(); g.rotation.y = 0.32; this.group.add(g);
    this._mesh(new RoundedBoxGeometry(0.2, 0.012, 0.12, 2, 0.004).translate(0, 0.006, 0), M.iron, g);
    const t = new THREE.Group(); t.position.set(0, 0.012, 0.02); t.rotation.x = -0.32; g.add(t);
    this._mesh(new RoundedBoxGeometry(0.25, 0.19, 0.03, 3, 0.008).translate(0, 0.1, -0.015), M.plastic, t);
    const c = document.createElement('canvas'); c.width = 640; c.height = 480;
    this.tCtx = c.getContext('2d'); this.tTex = new THREE.CanvasTexture(c); this.tTex.colorSpace = THREE.SRGBColorSpace; this.tTex.anisotropy = 8;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.224, 0.168), new THREE.MeshBasicMaterial({ map: this.tTex, toneMapped: false }));
    f.position.set(0, 0.1, 0.0006); t.add(f);
    this.tKey = '';
  }
  /** rows: [[colore, testo]] */
  setTimer(rows) {
    const key = rows.map((r) => r.join()).join('|');
    if (key === this.tKey) return;
    this.tKey = key;
    const g = this.tCtx, n = Math.max(2, rows.length), h = 480 / n, fs = Math.min(74, h * 0.74);
    g.fillStyle = '#140b08'; g.fillRect(0, 0, 640, 480);
    g.textBaseline = 'middle'; g.textAlign = 'right';
    rows.forEach(([col, txt], i) => {
      const y = h * (i + 0.5);
      g.fillStyle = col; g.beginPath(); g.arc(60, y, h * 0.24, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3; g.stroke();
      g.font = `700 ${fs}px ${MONO}`; g.fillStyle = '#ff5a3a'; g.fillText(txt, 520, y + 2);
      g.font = `700 ${fs * 0.55}px ${MONO}`; g.fillText('s', 590, y + fs * 0.13);
    });
    this.tTex.needsUpdate = true;
  }

  setExp(exp) { this.tracks.visible = exp !== 'huygens'; this.pend.visible = exp === 'huygens'; }
}
