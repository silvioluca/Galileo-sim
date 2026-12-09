// rig.js — gli strumenti in 3D, i pezzi da misurare e ciò che li regge.
// Il calibro a corsoio è d'acciaio inossidabile satinato, come un calibro da officina da 150 mm: asta con la scala dei
// millimetri incisa, becchi fissi per esterni e per interni, cursore con la vite di bloccaggio e la rotella, asta di
// profondità che esce dalla coda. Sul cursore, a scelta, il nonio, il display del digitale o il quadrante del calibro
// a orologio (con la cremagliera sull'asta). Il palmer è un micrometro 0–25 mm con l'arco smaltato, la bussola, il
// tamburo e la frizione; la forcella è un calibro passa/non passa per alberi Ø 20 h7, con l'albero su due prismi.
// Tacche e numeri sono incisi come geometria, così restano nitidi anche guardati con la lente.
// Riferimento locale del calibro: x lungo l'asta (0 = faccia di misura del becco fisso), y in su verso i becchi
// per interni, z verso chi guarda la scala. Il palmer: x lungo la vite (0 = faccia dell'incudine), y in su.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture, extrudeY, knurledShape } from '../../../shared/js/geo.js';
import { NONI, SCALE_MM, GAUGE, P_PITCH, P_DIV, passes } from './physics.js';
import { drawLCD } from './lcd.js';

const FONT = '"Geist Variable", "Segoe UI", Arial, sans-serif';
const std = (o) => new THREE.MeshStandardMaterial(o);
const mm = 0.001;
/** Il piano d'appoggio (il pavimento), ascissa del pezzo, lunghezza dell'asta, zero della scala rispetto alla faccia del becco. */
export const PY = 0, XP = -0.02, LB = 0.224, C0 = 0.006;
/** Spessore dell'asta e del cursore (z). */
const TB = 0.0017, TS = 0.0029, TP = 0.0024;
/** L'asta di profondità: alta da y0 a y1, nella scanalatura dietro l'asta. */
const ROD = { y0: 0.0063, y1: 0.0097, z0: -0.0015, z1: -0.0003 };
export const ROD_Z = (ROD.z0 + ROD.z1) / 2, ROD_Y = (ROD.y0 + ROD.y1) / 2;
/** Palmer: dove sta lo zero della bussola, rispetto alla faccia dell'incudine. */
export const XS0 = 0.0425;
/** Forcella: l'asse dell'albero (x, altezza) e il piano della forcella (z); i due lati, a sinistra P e a destra NP. */
export const XG = 0, YG = 0.04, ZG = 0.018;
const GX = { P: -0.036, NP: 0.036 }, GW = 0.058;

function brushed() {
  return canvasTexture(1024, 64, (g) => {
    g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, 1024, 64);
    for (let i = 0; i < 900; i++) {
      const y = Math.random() * 64, x = Math.random() * 1024, l = 40 + Math.random() * 400, v = 100 + Math.random() * 70;
      g.fillStyle = `rgba(${v},${v},${v},0.35)`; g.fillRect(x, y, l, 0.6 + Math.random() * 0.8);
    }
  }, { srgb: false, repeat: true });
}
/** Un'etichetta incisa: testo bianco su fondo trasparente, colorato dal materiale. */
function labelPlane(text, h, { weight = 600, mat = null, align = 'center', padX = 0.08 } = {}) {
  const H = 64, c = document.createElement('canvas').getContext('2d');
  c.font = `${weight} ${Math.round(H * 0.8)}px ${FONT}`;
  const W = Math.ceil(c.measureText(text).width + H * padX * 2);
  const tex = canvasTexture(W, H, (g) => { g.font = `${weight} ${Math.round(H * 0.8)}px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H * 0.54); });
  const m = mat ? mat.clone() : std({ color: '#17191c', roughness: 0.7, metalness: 0.2 });
  m.map = tex; m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2;
  const w = (h * W) / H, geo = new THREE.PlaneGeometry(w, h);
  if (align === 'left') geo.translate(w / 2, 0, 0); else if (align === 'right') geo.translate(-w / 2, 0, 0);
  const mesh = new THREE.Mesh(geo, m);
  mesh.userData.noAO = true;
  return mesh;
}
const shapeOf = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
/** Estrude una forma del piano xy fra z0 e z1, con un piccolo raccordo sugli spigoli. */
function plate(pts, z0, z1, bevel = 0.00015) {
  const g = new THREE.ExtrudeGeometry(shapeOf(pts), { depth: z1 - z0 - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, z0 + bevel);
  g.computeVertexNormals();
  return g;
}
const rbox = (x0, x1, y0, y1, z0, z1, r = 0.0002) => {
  const g = new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 2, Math.min(r, (x1 - x0) / 2.1, (y1 - y0) / 2.1, (z1 - z0) / 2.1));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
};
/** Solido di rivoluzione attorno a y da un profilo [r, y]. */
const lathe = (pts, seg = 96) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
/** Anello (tubo) con gli spigoli smussati: raggi interno ed esterno, altezza. */
function ringGeo(ri, ro, h, ch = 0.0004) {
  const c = Math.min(ch, (ro - ri) / 4, h / 4);
  return lathe([[ri + c, 0], [ro - c, 0], [ro, c], [ro, h - c], [ro - c, h], [ri + c, h], [ri, h - c], [ri, c], [ri + c, 0]]);
}

export class Rig {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'Calibro';
    const rough = brushed(); rough.repeat.set(1, 1);
    this.M = {
      inox: std({ color: '#e2e5e9', metalness: 1, roughness: 0.24, roughnessMap: rough }),
      inoxDark: std({ color: '#b9bdc3', metalness: 1, roughness: 0.36 }),
      ink: std({ color: '#ffffff', roughness: 0.65, metalness: 0.1 }),
      engr: std({ color: '#17191c', roughness: 0.7, metalness: 0.2 }),
      knurl: std({ color: '#b5b9bf', metalness: 1, roughness: 0.42 }),
      brass: std({ color: '#d2bd8c', metalness: 1, roughness: 0.3 }),
      chrome: std({ color: '#e4e7ea', metalness: 1, roughness: 0.08 }),
      alu: std({ color: '#cdd1d6', metalness: 1, roughness: 0.34, side: THREE.DoubleSide }),
      steel: std({ color: '#9fa5ad', metalness: 1, roughness: 0.3, side: THREE.DoubleSide }),
      blued: std({ color: '#3a3f47', metalness: 0.9, roughness: 0.38 }),
      zinc: std({ color: '#c6ccd2', metalness: 1, roughness: 0.4, side: THREE.DoubleSide }),
      coinGold: std({ color: '#d2b15f', metalness: 1, roughness: 0.3 }),
      coinSilver: std({ color: '#cfd2d4', metalness: 1, roughness: 0.3 }),
      cast: std({ color: '#2f3d4f', metalness: 0.3, roughness: 0.55 }),
      rubber: std({ color: '#1e1f21', metalness: 0, roughness: 0.85 }),
      rodSteel: std({ color: '#b8bdc4', metalness: 1, roughness: 0.25 }),
      enamel: std({ color: '#56616f', metalness: 0.35, roughness: 0.42 }),
      insul: std({ color: '#25272b', metalness: 0, roughness: 0.62 }),
      plastic: std({ color: '#2c2f34', metalness: 0.1, roughness: 0.4 }),
      btn: std({ color: '#5a6069', metalness: 0.1, roughness: 0.5 }),
      btnBlue: std({ color: '#2f5fb8', metalness: 0.1, roughness: 0.45 }),
      carbide: std({ color: '#70747a', metalness: 0.85, roughness: 0.32 }),
      redPaint: std({ color: '#c8302a', metalness: 0.1, roughness: 0.45 }),
      gauge: std({ color: '#cdd2d8', metalness: 1, roughness: 0.2 }),
      shaft: std({ color: '#c4c9cf', metalness: 1, roughness: 0.17 }),
      needle: std({ color: '#d0281c', metalness: 0.2, roughness: 0.4 }),
      label: std({ color: '#eef0f2', roughness: 0.6, metalness: 0 }),
    };
    // i metalli lucidi riflettono di più lo studio: così l'acciaio non sembra plastica grigia
    for (const k of ['inox', 'inoxDark', 'knurl', 'brass', 'chrome', 'alu', 'steel', 'zinc', 'coinGold', 'coinSilver', 'rodSteel', 'carbide', 'gauge', 'shaft']) this.M[k].envMapIntensity = 1.7;
    this._buildCaliper();
    this._buildDigital();
    this._buildDial();
    this._buildPalmer();
    this._buildGauge();
    this.pieces = {};
    this.stand = this._buildStand();
    this.group.add(this.stand);
  }

  // ───────────────────────── il calibro ─────────────────────────
  _buildCaliper() {
    const M = this.M, cal = new THREE.Group(); cal.name = 'calibro';
    this.cal = cal; this.group.add(cal);
    const add = (geo, mat, parent = cal) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
    // l'asta, con la testa e il becco fisso per esterni
    add(rbox(-0.016, LB, 0, 0.016, -TB, TB, 0.0004), M.inox);
    add(plate([[0, 0.0004], [0, -0.0385], [-0.0006, -0.0405], [-0.0062, -0.0338], [-0.0118, -0.0125], [-0.016, -0.0045], [-0.016, 0.0004]], -TB, TB), M.inox);
    // il becco fisso per interni (davanti), che si incrocia con quello del cursore (dietro)
    add(plate([[-0.011, 0.0155], [-0.003, 0.0155], [0.0035, 0.0278], [0.0013, 0.0315], [0, 0.0312], [0, 0.0242]], 0.0002, 0.0016), M.inox);
    // la coda dell'asta: un piccolo smusso e il foro dell'asta di profondità
    // la scala fissa: tacche ogni millimetro, più lunghe ogni 5 e ogni 10, con i centimetri
    const tickUp = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0.5), tickDn = new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0.5);
    const nMain = SCALE_MM + 1;
    this.mainTicks = new THREE.InstancedMesh(tickUp, M.ink, nMain);
    const o = new THREE.Object3D(), ink = new THREE.Color('#17191c');
    for (let m = 0; m < nMain; m++) {
      const L = m % 10 === 0 ? 0.0043 : m % 5 === 0 ? 0.0033 : 0.0023;
      o.position.set(C0 + m * mm, 0.0055, TB); o.scale.set(0.00011, L, 0.000015); o.updateMatrix();
      this.mainTicks.setMatrixAt(m, o.matrix); this.mainTicks.setColorAt(m, ink);
    }
    this.mainTicks.userData.noAO = true;
    cal.add(this.mainTicks);
    for (let c = 0; c <= SCALE_MM / 10; c++) {
      const t = labelPlane(String(c), 0.0027, { weight: 600 });
      t.position.set(C0 + c * 0.01, 0.01195, TB + 0.00002); cal.add(t);
    }
    const brand = labelPlane('INOX TEMPRATO · 0–150 mm', 0.0021, { weight: 500, align: 'left' });
    brand.position.set(0.172, 0.0118, TB + 0.00002); cal.add(brand);
    const brand2 = labelPlane('DIN 862', 0.0017, { weight: 500, align: 'left' });
    brand2.position.set(0.172, 0.0072, TB + 0.00002); cal.add(brand2);
    // la cremagliera del calibro a orologio, lungo il bordo alto dell'asta: il pignone sotto il quadrante ci ingrana
    const rs = new THREE.Shape(), rx0 = C0 + 0.004, rx1 = LB - 0.014, pitch = 0.0008;
    rs.moveTo(rx0, 0.0137);
    for (let x = rx0; x < rx1 - pitch; x += pitch) { rs.lineTo(x, 0.0147); rs.lineTo(x + pitch * 0.3, 0.0153); rs.lineTo(x + pitch * 0.5, 0.0153); rs.lineTo(x + pitch * 0.8, 0.0147); }
    rs.lineTo(rx1, 0.0147); rs.lineTo(rx1, 0.0137); rs.closePath();
    const rack = new THREE.ExtrudeGeometry(rs, { depth: 0.0004, bevelEnabled: false, curveSegments: 1 }); rack.translate(0, 0, TB - 0.0001);
    this.rack = add(rack, M.inoxDark); this.rack.visible = false;

    // il cursore: corpo che abbraccia l'asta, piastrina del nonio, finestra, becchi mobili, vite e rotella
    const sl = new THREE.Group(); sl.name = 'cursore'; this.slider = sl; cal.add(sl);
    const grab = [];
    const sAdd = (geo, mat) => { const m = add(geo, mat, sl); grab.push(m); return m; };
    sAdd(plate([[0, 0.0001], [0, -0.0385], [0.0006, -0.0405], [0.0062, -0.0338], [0.0118, -0.0125], [0.0175, -0.0045], [0.0175, 0.0001]], -TB, TB), M.inox);
    sAdd(rbox(0.0005, 0.062, -0.0045, 0, -TS, TS, 0.0004), M.inox);                 // fondo
    sAdd(rbox(0.0005, 0.062, 0.016, 0.0179, -TS, TS, 0.0004), M.inox);              // dorso
    sAdd(rbox(0.0005, 0.062, -0.0045, 0.0179, -TS, -TB - 0.00005, 0.0003), M.inox);  // fianco dietro
    sAdd(rbox(0.0005, 0.062, -0.0045, 0.0055, TB + 0.00005, TP, 0.00025), M.inox);   // piastrina del nonio
    sAdd(rbox(0.0005, 0.062, 0.0143, 0.0179, TB + 0.00005, TP, 0.00025), M.inox);    // listello in alto
    sAdd(rbox(0.0005, 0.0045, 0.0054, 0.0144, TB + 0.00005, TP, 0.0002), M.inox);    // montanti della finestra
    sAdd(rbox(0.0576, 0.062, 0.0054, 0.0144, TB + 0.00005, TP, 0.0002), M.inox);
    // il becco mobile per interni (dietro)
    sAdd(plate([[0.011, 0.0175], [0.003, 0.0175], [-0.0035, 0.0278], [-0.0013, 0.0315], [0, 0.0312], [0, 0.0242]], -0.0016, -0.0002), M.inox);
    // la rotella zigrinata sotto il cursore, su una staffa
    sAdd(rbox(0.044, 0.056, -0.0068, -0.0044, -0.0021, 0.0021, 0.0003), M.inox);
    const knurl = new THREE.ExtrudeGeometry(knurledShape(0.0044, 0.0009, 40, 0.00035), { depth: 0.0034, bevelEnabled: false, curveSegments: 6 });
    knurl.translate(0, 0, -0.0017);
    const roller = new THREE.Group(); roller.position.set(0.05, -0.0082, 0); sl.add(roller);
    const rm = new THREE.Mesh(knurl, M.knurl); rm.castShadow = true; roller.add(rm); grab.push(rm);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, 0.0042, 20).rotateX(Math.PI / 2), M.inoxDark); roller.add(hub);
    this.roller = roller;
    // la vite di bloccaggio, sul dorso
    const lock = new THREE.Group(); lock.position.set(0.031, 0.0179, 0); sl.add(lock);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.002, 20).translate(0, 0.001, 0), M.inoxDark); lock.add(stem);
    const capG = new THREE.ExtrudeGeometry(knurledShape(0.0032, 0, 30, 0.00025), { depth: 0.0028, bevelEnabled: true, bevelThickness: 0.0003, bevelSize: 0.0002, bevelSegments: 2, curveSegments: 6 });
    capG.rotateX(-Math.PI / 2); capG.translate(0, 0.0021, 0);
    const cap = new THREE.Mesh(capG, M.knurl); cap.castShadow = true; lock.add(cap); grab.push(cap);
    this.lockCap = lock;
    // il nonio: tacche e numeri, ricostruiti quando cambia il nonio o l'errore di zero
    this.vTicks = new THREE.InstancedMesh(tickDn, M.ink, 51);
    this.vTicks.userData.noAO = true;
    sl.add(this.vTicks);
    this.vLabels = new THREE.Group(); sl.add(this.vLabels);
    this.resLabel = null;
    // l'asta di profondità: scorre dietro l'asta e ne esce dalla coda
    const rodLen = LB - 0.04;
    const rod = new THREE.Mesh(rbox(0, rodLen, ROD.y0, ROD.y1, ROD.z0, ROD.z1, 0.0002), M.rodSteel);
    rod.position.x = 0.04; rod.castShadow = true; sl.add(rod); grab.push(rod);
    this.rod = rod;
    this.grab = grab;
    this.highlight = { k: -1, m: -1 };
  }

  /** Il nonio: n tacche in len mm, lo zero spostato dell'errore di zero e0 (mm). */
  setNonio(nonio, e0) {
    const N = NONI[nonio], o = new THREE.Object3D(), ink = new THREE.Color('#17191c');
    // la tacca della scala rimasta rossa va spenta prima di cambiare il nonio
    if (this.highlight.m >= 0 && this.highlight.m <= SCALE_MM) { this.mainTicks.setColorAt(this.highlight.m, ink); this.mainTicks.instanceColor.needsUpdate = true; }
    this.vTicks.count = N.n + 1;
    for (let k = 0; k <= N.n; k++) {
      const big = k % N.every === 0;
      o.position.set(C0 + (e0 + (k * N.len) / N.n) * mm, 0.0055, TP); o.scale.set(0.00011, big ? 0.0031 : 0.0022, 0.000015); o.updateMatrix();
      this.vTicks.setMatrixAt(k, o.matrix); this.vTicks.setColorAt(k, ink);
    }
    this.vTicks.instanceMatrix.needsUpdate = true; this.vTicks.instanceColor.needsUpdate = true;
    for (const c of [...this.vLabels.children]) { c.geometry.dispose(); c.material.map.dispose(); c.material.dispose(); this.vLabels.remove(c); }
    for (let k = 0; k <= N.n; k += N.every) {
      const t = labelPlane(String((k / N.n) * 10), 0.0018, { weight: 600 });
      t.position.set(C0 + (e0 + (k * N.len) / N.n) * mm, 0.00125, TP + 0.00002); this.vLabels.add(t);
    }
    const r = labelPlane(`${String(N.res).replace('.', ',')} mm`, 0.0015, { weight: 500, align: 'right' });
    r.position.set(0.0565, -0.0026, TP + 0.00002); this.vLabels.add(r);
    this.highlight = { k: -1, m: -1 };
    this.nonio = nonio;
  }
  /** Colora di rosso la tacca k del nonio e la tacca m della scala fissa che coincidono (−1: nessuna). */
  setHighlight(k, m) {
    if (k === this.highlight.k && m === this.highlight.m) return;
    const ink = new THREE.Color('#17191c'), red = new THREE.Color('#e0281a');
    const { k: k0, m: m0 } = this.highlight;
    if (k0 >= 0 && k0 < this.vTicks.count) this.vTicks.setColorAt(k0, ink);
    if (m0 >= 0 && m0 <= SCALE_MM) this.mainTicks.setColorAt(m0, ink);
    if (k >= 0 && k < this.vTicks.count) this.vTicks.setColorAt(k, red);
    if (m >= 0 && m <= SCALE_MM) this.mainTicks.setColorAt(m, red);
    this.vTicks.instanceColor.needsUpdate = true; this.mainTicks.instanceColor.needsUpdate = true;
    this.highlight = { k, m };
  }
  /** L'apertura vera dei becchi (mm): sposta il cursore, l'asta di profondità e gira la rotella. */
  setSlider(s) {
    this.slider.position.x = s * mm;
    this.roller.rotation.z = -(s * mm) / 0.0044;
  }
  setLock(a) { this.lockCap.rotation.y = a; if (this.pLock) this.pLock.rotation.z = a; }

  // ───────────────────────── il display del calibro digitale ─────────────────────────
  _buildDigital() {
    const M = this.M, dg = new THREE.Group(); dg.name = 'display'; this.slider.add(dg); this.digital = dg; dg.visible = false;
    const add = (geo, mat, grab = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; dg.add(m); if (grab) this.grab.push(m); return m; };
    const z1 = TP + 0.0042;
    // la scatola dell'elettronica copre la piastrina del cursore
    add(rbox(0.003, 0.0615, -0.0064, 0.0192, TP, z1, 0.0014), M.plastic);
    add(rbox(0.0105, 0.0535, 0.0058, 0.0168, z1 - 0.0004, z1 + 0.00008, 0.0006), M.inoxDark);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const lcd = new THREE.Mesh(new THREE.PlaneGeometry(0.041, 0.0102), std({ map: tex, roughness: 0.16, metalness: 0 }));
    lcd.position.set(0.032, 0.0113, z1 + 0.0001); dg.add(lcd);
    this.lcd = { cv, tex, key: '' };
    // i tre tasti, con la scritta sopra
    this.buttons = {}; this.buttonList = [];
    [['power', 0.016, 'ON/OFF', M.btn], ['zero', 0.032, 'ZERO', M.btnBlue], ['unit', 0.048, 'mm/in', M.btn]].forEach(([id, x, t, mat]) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0024, 0.0026, 0.0012, 28).rotateX(Math.PI / 2), mat);
      b.position.set(x, -0.0029, z1 + 0.0005); b.castShadow = true; b.userData.button = id; b.userData.z = z1 + 0.0005; dg.add(b);
      this.buttons[id] = b; this.buttonList.push(b);
      const l = labelPlane(t, 0.0015, { weight: 600, mat: M.label }); l.position.set(x, 0.0024, z1 + 0.00002); dg.add(l);
    });
    const br = labelPlane('DIGITAL · 0–150 mm · 0,01', 0.0013, { weight: 500, mat: M.label }); br.position.set(0.032, 0.0182, z1 + 0.00002); dg.add(br);
    this.press = null;
    this.setLCD('0.00', 'mm', true);
  }
  /** Il numero sul display (già arrotondato e con il punto), l'unità e l'accensione. */
  setLCD(str, unit, on = true) {
    const key = `${str}|${unit}|${on}`;
    if (key === this.lcd.key) return;
    this.lcd.key = key;
    drawLCD(this.lcd.cv.getContext('2d'), str, unit, { W: 512, H: 128, cells: 6, on });
    this.lcd.tex.needsUpdate = true;
  }
  /** Un tasto premuto: rientra e torna fuori. */
  pressButton(id) { this.press = { b: this.buttons[id], t: 0 }; }

  // ───────────────────────── il quadrante del calibro a orologio ─────────────────────────
  _buildDial() {
    const M = this.M, dl = new THREE.Group(); dl.name = 'quadrante'; this.slider.add(dl); this.dialG = dl; dl.visible = false;
    const add = (geo, mat, p = dl) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; p.add(m); this.grab.push(m); return m; };
    const cx = 0.037, cy = 0.0092, R = 0.0165, zb = 0.0035;
    // il distanziale, la cassa con la ghiera e il quadrante
    add(new THREE.CylinderGeometry(0.008, 0.008, zb - TP + 0.0002, 32).rotateX(Math.PI / 2).translate(cx, cy, (TP + zb) / 2), M.inoxDark);
    add(lathe([[0, 0], [R - 0.0008, 0], [R, 0.0008], [R, 0.0036], [R - 0.0004, 0.0043], [R - 0.0014, 0.0043], [R - 0.0019, 0.0035], [0, 0.0035]], 96).rotateX(Math.PI / 2).translate(cx, cy, zb), M.chrome);
    const Rf = R - 0.0019;
    const face = canvasTexture(1024, 1024, (g) => {
      const c = 512, r = 504;
      g.fillStyle = '#f3f2ee'; g.fillRect(0, 0, 1024, 1024);
      g.strokeStyle = '#17191c'; g.lineCap = 'butt';
      for (let i = 0; i < 100; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 100, L = i % 10 === 0 ? 76 : i % 5 === 0 ? 56 : 38;
        g.lineWidth = i % 10 === 0 ? 7 : 4.5;
        g.beginPath(); g.moveTo(c + Math.cos(a) * (r - 10), c + Math.sin(a) * (r - 10)); g.lineTo(c + Math.cos(a) * (r - 10 - L), c + Math.sin(a) * (r - 10 - L)); g.stroke();
      }
      g.fillStyle = '#17191c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 70px ${FONT}`;
      for (let i = 0; i < 100; i += 10) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 100; g.fillText(String(i), c + Math.cos(a) * (r - 140), c + Math.sin(a) * (r - 140)); }
      g.font = `600 46px ${FONT}`; g.fillText('0,01 mm', c, c + 150);
      g.font = `500 34px ${FONT}`; g.fillStyle = '#5b616a'; g.fillText('1 giro = 1 mm', c, c - 150);
    });
    const fm = new THREE.Mesh(new THREE.CircleGeometry(Rf, 96), std({ map: face, roughness: 0.38, metalness: 0 }));
    fm.position.set(cx, cy, zb + 0.00352); dl.add(fm);
    // la lancetta, con il perno al centro
    const needle = new THREE.Group(); needle.position.set(cx, cy, zb + 0.0037); dl.add(needle);
    const ng = new THREE.ExtrudeGeometry(shapeOf([[-0.00042, -0.0032], [0.00042, -0.0032], [0.00014, 0.0128], [-0.00014, 0.0128]]), { depth: 0.00018, bevelEnabled: false });
    const nm = new THREE.Mesh(ng, M.needle); nm.castShadow = true; needle.add(nm);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.0011, 0.0011, 0.0007, 24).rotateX(Math.PI / 2).translate(0, 0, 0.00035), M.chrome); needle.add(hub);
    this.needle = needle;
    // il segno di riferimento sulla piastrina: indica i millimetri sulla scala dell'asta
    this.dialIndex = new THREE.Mesh(new THREE.BoxGeometry(0.00016, 0.0026, 0.00003), M.engr);
    this.dialIndex.position.set(C0, 0.0042, TP + 0.00002); this.dialIndex.userData.noAO = true; dl.add(this.dialIndex);
  }
  /** Il quadrante: un giro di lancetta per millimetro. */
  setDial(s, e0) {
    this.needle.rotation.z = -2 * Math.PI * (s + e0);
    this.dialIndex.position.x = C0 + e0 * mm;
  }

  // ───────────────────────── il palmer ─────────────────────────
  _buildPalmer() {
    const M = this.M, P = new THREE.Group(); P.name = 'palmer'; this.palmer = P; this.group.add(P); P.visible = false;
    const pgrab = []; this.pgrab = pgrab;
    const add = (geo, mat, p = P, grab = false) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; p.add(m); if (grab) pgrab.push(m); return m; };
    const alongX = (geo) => geo.rotateZ(-Math.PI / 2);
    // l'arco smaltato, aperto in basso: scende sul pezzo come il calibro
    const s = new THREE.Shape();
    s.moveTo(-0.004, -0.004);
    s.lineTo(-0.004, 0.017); s.absarc(0.001, 0.017, 0.005, Math.PI, Math.PI / 2, true);
    s.lineTo(0.022, 0.022); s.absarc(0.022, 0.017, 0.005, Math.PI / 2, 0, true);
    s.lineTo(0.027, -0.006); s.absarc(0.0335, -0.006, 0.0065, Math.PI, 2 * Math.PI, false);
    s.lineTo(0.040, 0.022); s.absarc(0.028, 0.022, 0.012, 0, Math.PI / 2, false);
    s.lineTo(-0.005, 0.034); s.absarc(-0.005, 0.022, 0.012, Math.PI / 2, Math.PI, false);
    s.lineTo(-0.017, -0.004); s.absarc(-0.0105, -0.004, 0.0065, Math.PI, 2 * Math.PI, false);
    const b = 0.0007, fg = new THREE.ExtrudeGeometry(s, { depth: 0.008 - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3, curveSegments: 24 });
    fg.translate(0, 0, -0.004 + b); fg.computeVertexNormals();
    add(fg, M.enamel);
    // le piastrine isolanti: la mano non scalda l'arco
    add(rbox(-0.011, 0.034, 0.0245, 0.0315, 0.0036, 0.0046, 0.0004), M.insul);
    add(rbox(-0.011, 0.034, 0.0245, 0.0315, -0.0046, -0.0036, 0.0004), M.insul);
    const pl = labelPlane('0–25 mm · 0,01 mm', 0.0022, { weight: 500, mat: M.label }); pl.position.set(0.0115, 0.028, 0.00462); P.add(pl);
    // l'incudine e la vite micrometrica, con le facce di metallo duro
    add(alongX(new THREE.CylinderGeometry(0.003, 0.003, 0.0045, 40)).translate(-0.00225, 0, 0), M.chrome);
    add(alongX(new THREE.CylinderGeometry(0.00302, 0.00302, 0.0007, 40)).translate(-0.00035, 0, 0), M.carbide);
    this.spindle = add(alongX(new THREE.CylinderGeometry(0.003, 0.003, 1, 40)).translate(0.5, 0, 0), M.chrome);
    this.spindleTip = add(alongX(new THREE.CylinderGeometry(0.00302, 0.00302, 0.0007, 40)).translate(0.00035, 0, 0), M.carbide);
    // la bussola, con la linea di fede, i millimetri sopra e i mezzi millimetri sotto
    const rS = 0.0047;
    add(alongX(new THREE.CylinderGeometry(rS, rS, 0.031, 56)).translate(0.0555, 0, 0), M.inox);
    const marks = new THREE.Group(); this.sleeveMarks = marks; P.add(marks);
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.0305, 0.00013, 0.00004), M.engr); line.position.set(0.05525, 0, rS + 0.00001); line.userData.noAO = true; P.add(line);
    const strip = (t0, tl) => alongX(new THREE.CylinderGeometry(rS + 0.00002, rS + 0.00002, 0.00013, 5, 1, true, t0, tl));
    const inst = (geo, xs) => { const m = new THREE.InstancedMesh(geo, M.engr, xs.length), o = new THREE.Object3D(); xs.forEach((x, i) => { o.position.set(x, 0, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.userData.noAO = true; marks.add(m); return m; };
    const mmX = (v) => XS0 + v * mm;
    inst(strip(-0.62, 0.62), [0, 5, 10, 15, 20, 25].map(mmX));
    inst(strip(-0.42, 0.42), Array.from({ length: 26 }, (_, m) => m).filter((m) => m % 5).map(mmX));
    inst(strip(0, 0.4), Array.from({ length: 25 }, (_, m) => mmX(m + 0.5)));
    for (let m = 0; m <= 25; m += 5) {
      const t = labelPlane(String(m), 0.0018, { weight: 600 }); const a = 0.98, r = rS + 0.00004;
      t.position.set(mmX(m), r * Math.sin(a), r * Math.cos(a)); t.rotation.x = -a; marks.add(t);
    }
    // il tamburo: si avvita sulla bussola; 50 tacche sul bordo smussato, il numero ogni cinque
    const th = new THREE.Group(); this.thimble = th; P.add(th);
    const rot = new THREE.Group(); this.thimbleRot = rot; th.add(rot);
    add(alongX(lathe([[0.0049, 0], [0.0073, 0.0062], [0.0078, 0.0068], [0.0078, 0.0225], [0.0073, 0.023], [0.0049, 0.023], [0.0049, 0]], 72)), M.inox, rot, true);
    const kn = new THREE.ExtrudeGeometry(knurledShape(0.00795, 0.006, 64, 0.0003), { depth: 0.0085, bevelEnabled: false, curveSegments: 4 });
    add(kn.rotateY(Math.PI / 2).translate(0.0135, 0, 0), M.knurl, rot, true);
    const beta = Math.atan2(0.0024, 0.0062);
    this.tTicks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.ink, P_DIV);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -beta), local = new THREE.Matrix4(), rx = new THREE.Matrix4(), out = new THREE.Matrix4(), ink = new THREE.Color('#17191c');
    for (let k = 0; k < P_DIV; k++) {
      const L = k % 5 === 0 ? 0.0052 : 0.0033;
      local.compose(new THREE.Vector3((L / 2) * Math.cos(beta), 0, 0.0049 + (L / 2) * Math.sin(beta) + 0.00003), q, new THREE.Vector3(L, 0.00013, 0.00003));
      out.multiplyMatrices(rx.makeRotationX(-(k * 2 * Math.PI) / P_DIV), local);
      this.tTicks.setMatrixAt(k, out); this.tTicks.setColorAt(k, ink);
    }
    this.tTicks.userData.noAO = true; rot.add(this.tTicks);
    for (let k = 0; k < P_DIV; k += 5) {
      const t = labelPlane(String(k), 0.0019, { weight: 600 }), a = (k * 2 * Math.PI) / P_DIV, r = 0.00783;
      t.position.set(0.0094, r * Math.sin(a), r * Math.cos(a)); t.rotation.x = -a; rot.add(t);
    }
    // la frizione in fondo: gira a vuoto quando la vite tocca, così la forza è sempre la stessa
    add(alongX(lathe([[0, 0.023], [0.0036, 0.023], [0.0036, 0.0255], [0.0046, 0.0258], [0.0048, 0.0262], [0.0048, 0.033], [0.0044, 0.0337], [0.002, 0.0342], [0, 0.0343]], 48)), M.inox, rot, true);
    const kr = new THREE.ExtrudeGeometry(knurledShape(0.00498, 0.003, 36, 0.0003), { depth: 0.0064, bevelEnabled: false, curveSegments: 4 });
    add(kr.rotateY(Math.PI / 2).translate(0.0264, 0, 0), M.knurl, rot, true);
    // la levetta di bloccaggio, sul davanti dell'arco
    const lk = new THREE.Group(); lk.position.set(0.0335, 0.0085, 0.004); P.add(lk); this.pLock = lk;
    const lkG = new THREE.ExtrudeGeometry(knurledShape(0.0026, 0, 18, 0.0002), { depth: 0.0028, bevelEnabled: true, bevelThickness: 0.0002, bevelSize: 0.0002, bevelSegments: 2, curveSegments: 4 });
    add(lkG, M.knurl, lk);
    add(rbox(-0.0006, 0.0006, 0, 0.0052, 0.0026, 0.0034, 0.0003), M.knurl, lk);
    this.ps = 0;
  }
  /** Il palmer aperto di s mm: la vite esce, il tamburo scorre e gira di un giro ogni mezzo millimetro. */
  setPalmer(s, e0) {
    this.ps = s;
    this.thimble.position.x = XS0 + s * mm;
    this.thimbleRot.rotation.x = (2 * Math.PI * (s + e0)) / P_PITCH;
    this.spindle.position.x = s * mm; this.spindle.scale.x = Math.max(0.001, 0.028 - s * mm);
    this.spindleTip.position.x = s * mm;
    this.sleeveMarks.position.x = -e0 * mm;
  }
  /** In rosso la tacca del tamburo sulla linea (−1: nessuna). */
  setPalmerHighlight(k) {
    if (k === this.pHi) return;
    const ink = new THREE.Color('#17191c'), red = new THREE.Color('#e0281a');
    if (this.pHi >= 0) this.tTicks.setColorAt(this.pHi, ink);
    if (k >= 0) this.tTicks.setColorAt(k, red);
    this.tTicks.instanceColor.needsUpdate = true; this.pHi = k;
  }
  /** Dove sta il palmer: l'incudine contro il pezzo, la vite all'altezza dove la misura conta. */
  palmerPose(p, size) {
    return { pos: [p.D > 0 ? XP - (size * mm) / 2 : XP - 0.0125, Math.max(this.contactH(p), 0.0135), 0], rot: 0 };
  }

  // ───────────────────────── il calibro a forcella ─────────────────────────
  _buildGauge() {
    const M = this.M, G = new THREE.Group(); G.name = 'forcella'; this.gaugeSet = G; this.group.add(G); G.visible = false;
    const add = (geo, mat, p = G) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; p.add(m); return m; };
    const gauge = new THREE.Group(); this.gauge = gauge; G.add(gauge);
    const g2 = 0.01, ch = 0.0008, depth = 0.016;
    const s = new THREE.Shape(); s.moveTo(-GW, 0);
    for (const cx of [GX.P, GX.NP]) { s.lineTo(cx - g2 - ch, 0); s.lineTo(cx - g2, ch); s.lineTo(cx - g2, depth); s.absarc(cx, depth, g2, Math.PI, 0, true); s.lineTo(cx + g2, ch); s.lineTo(cx + g2 + ch, 0); }
    s.lineTo(GW, 0); s.lineTo(GW, 0.044); s.lineTo(-GW, 0.044); s.closePath();
    const hole = new THREE.Path(); hole.moveTo(-0.012, 0.017); hole.lineTo(0.012, 0.017); hole.absarc(0.012, 0.0235, 0.0065, -Math.PI / 2, Math.PI / 2, false); hole.lineTo(-0.012, 0.030); hole.absarc(-0.012, 0.0235, 0.0065, Math.PI / 2, (3 * Math.PI) / 2, false);
    s.holes.push(hole);
    const b = 0.0005, gg = new THREE.ExtrudeGeometry(s, { depth: 0.008 - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 40 });
    gg.translate(0, 0, -0.004 + b); gg.computeVertexNormals();
    add(gg, M.gauge, gauge);
    // il lato «non passa» è verniciato di rosso
    add(rbox(0.0205, GW + 0.0007, 0.031, 0.0447, -0.0046, 0.0046, 0.0005), M.redPaint, gauge);
    const lab = (t, x, y, z, h, mat) => { const l = labelPlane(t, h, { weight: 650, mat }); l.position.set(x, y, z); gauge.add(l); };
    lab('P 20,000', GX.P, 0.036, 0.00402, 0.0042);
    lab('NP 19,979', GX.NP + 0.0035, 0.0378, 0.00462, 0.0042, M.label);
    lab('Ø 20 h7', 0, 0.0372, 0.00402, 0.0038);
    // l'albero tornito, sui due prismi
    const sh = lathe([[0, -0.075], [0.0092, -0.075], [0.01, -0.0742], [0.01, 0.0257], [0.0092, 0.0265], [0, 0.0265]], 96).rotateX(Math.PI / 2);
    this.shaft = add(sh, M.shaft); this.shaft.position.set(XG, YG, 0);
    const vb = [[-0.02, 0], [0.02, 0], [0.02, 0.036], [0.0101, 0.036], [0.0008, 0.0267], [0.0008, 0.0245], [-0.0008, 0.0245], [-0.0008, 0.0267], [-0.0101, 0.036], [-0.02, 0.036]];
    for (const zc of [-0.06, -0.022]) { const m = add(plate(vb, zc - 0.007, zc + 0.007, 0.0004), M.inoxDark); m.position.x = XG; }
  }
  /** Dove sta la forcella: sopra il lato scelto (up) o calata sull'albero, fin dove entra. */
  gaugePose(side, phase, D) {
    const gap = GAUGE[side], R = (D * mm) / 2, g2 = (gap * mm) / 2;
    const y = phase === 'up' ? YG + R + 0.012 : passes(D, gap) ? YG - 0.016 : YG + Math.sqrt(Math.max(0, R * R - g2 * g2));
    return { x: XG - GX[side], y };
  }
  setGauge(x, y) { this.gauge.position.set(x, y, ZG); }
  setShaft(D) { this.shaft.scale.set(D / 20, D / 20, 1); }

  /** Quale strumento si vede. */
  setTool(tool, kind) {
    const cal = tool === 'corsoio';
    this.cal.visible = cal; this.palmer.visible = tool === 'palmer'; this.gaugeSet.visible = tool === 'forcella';
    this.vTicks.visible = this.vLabels.visible = kind === 'nonio';
    this.digital.visible = kind === 'digitale';
    this.dialG.visible = this.rack.visible = kind === 'orologio';
    if (tool === 'forcella') { for (const r of Object.values(this.pieces)) r.g.visible = false; this.stand.visible = false; }
  }
  /** Le animazioni dei tasti. */
  tick(dt) {
    if (!this.press) return;
    const p = this.press; p.t += dt;
    const k = p.t < 0.08 ? p.t / 0.08 : Math.max(0, 1 - (p.t - 0.08) / 0.12);
    p.b.position.z = p.b.userData.z - 0.0006 * k;
    if (p.t > 0.2) { p.b.position.z = p.b.userData.z; this.press = null; }
  }


  /** Dove sta il calibro per una modalità e un pezzo (mm la misura vera): posizione e rotazione attorno a z. */
  poseFor(mode, p, size) {
    if (mode === 'profondita') {
      const top = PY + (p.id === 'foro' ? 0.028 : 0.03);
      return { pos: [XP - ROD_Y, top + LB, 0], rot: -Math.PI / 2 };
    }
    if (mode === 'interni') {
      const yb = PY + 0.068, hc = Math.min(p.h * mm / 2, 0.004);
      return { pos: [XP - (size * mm) / 2, yb + hc - 0.0277, 0], rot: 0 };
    }
    const hc = this.contactH(p);
    return { pos: [p.D > 0 ? XP - (size * mm) / 2 : XP - 0.01, PY + Math.max(0.0412, hc + 0.024), 0], rot: 0 };
  }
  /** L'altezza dal piano dove i becchi per esterni toccano il pezzo. */
  contactH(p) {
    switch (p.id) {
      case 'sfera': return 0.012 + Math.sqrt(0.00635 ** 2 - 0.00425 ** 2);
      case 'moneta': return 0.014 + 0.00117;
      case 'nessuno': return 0.03;
      default: return (p.h * mm) / 2;
    }
  }

  // ───────────────────────── i pezzi ─────────────────────────
  /** Mostra il pezzo della modalità, girato di phi; per il pezzo misterioso ricostruisce la forma se cambia. */
  showPiece(mode, p, phi, cut) {
    const key = `${mode}:${p.id}`;
    let rec = this.pieces[key];
    if (rec && p.id === 'mistero' && rec.sig !== `${p.D}/${p.h}`) { this.group.remove(rec.g); rec = null; }
    if (!rec) { rec = this._buildPiece(mode, p); rec.sig = `${p.D}/${p.h}`; this.pieces[key] = rec; this.group.add(rec.g); }
    for (const [k, r] of Object.entries(this.pieces)) r.g.visible = k === key;
    if (rec.spin && mode !== 'profondita') rec.spin.rotation.y = phi;
    if (rec.cut) { rec.cut.visible = !!cut; rec.full.visible = !cut; }
    this.stand.visible = mode === 'interni';
    if (mode === 'interni') this._placeStand(p);
    this.piece = rec;
    return rec;
  }
  _buildPiece(mode, p) {
    const M = this.M, g = new THREE.Group(), spin = new THREE.Group();
    g.position.set(XP, PY, 0); g.add(spin);
    const mesh = (geo, mat, parent = spin) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
    const R = (p.D * mm) / 2;
    const rec = { g, spin };
    if (mode === 'esterni') {
      if (p.id === 'cilindro' || p.id === 'mistero') {
        const h = p.h * mm, c = 0.0005;
        mesh(lathe([[0, 0], [R - c, 0], [R, c], [R, h - c], [R - c, h], [0, h]]), p.id === 'cilindro' ? M.brass : M.blued);
        // l'ovalizzazione: invisibile a occhio, ma c'è
        spin.scale.set(1 + p.ov * mm / R / 2, 1, 1 - p.ov * mm / R / 2);
      } else if (p.id === 'tubo') {
        mesh(ringGeo((p.Din * mm) / 2, R, p.h * mm), M.alu);
      } else if (p.id === 'sfera') {
        mesh(ringGeo(0.0035, 0.005, 0.012, 0.0003), M.inoxDark, g);
        const sph = mesh(new THREE.SphereGeometry(R, 64, 48), M.chrome); sph.position.y = this.contactH(p);
      } else if (p.id === 'moneta') {
        mesh(lathe([[0, 0], [0.0072, 0], [0.0072, 0.014], [0, 0.014]], 48), M.inoxDark, g);
        this._coin(spin, R, 0.014);
      }
    } else if (mode === 'interni') {
      const mat = p.id === 'tubo' ? M.alu : p.id === 'rondella' ? M.zinc : M.steel;
      const ring = mesh(ringGeo(R, (p.Dout * mm) / 2, p.h * mm, p.id === 'rondella' ? 0.0003 : 0.0005), mat);
      ring.position.y = 0.068;
    } else if (p.id === 'foro') {
      // un blocchetto d'alluminio 40 × 28 × 30 mm con un foro cieco di 12 mm; in sezione si vede l'asta dentro
      const H = 0.028, d = p.D * mm, r = (p.hole * mm) / 2;
      const full = new THREE.Group(), cut = new THREE.Group(); spin.add(full, cut);
      const blk = (u0, u1, v0, v1) => { const s = new THREE.Shape(); s.moveTo(u0, v0); s.lineTo(u1, v0); s.lineTo(u1, v1); s.lineTo(u0, v1); s.closePath(); return s; };
      const withHole = blk(-0.02, 0.02, -0.015, 0.015); const hp = new THREE.Path(); hp.absarc(0, 0, r, 0, Math.PI * 2, true); withHole.holes.push(hp);
      mesh(extrudeY(blk(-0.02, 0.02, -0.015, 0.015), 0, H - d), M.alu, full);
      mesh(extrudeY(withHole, H - d, H, 0, { curveSegments: 48 }), M.alu, full);
      // in sezione: la metà dietro (z ≤ 0, cioè v ≥ 0)
      mesh(extrudeY(blk(-0.02, 0.02, 0, 0.015), 0, H - d), M.alu, cut);
      const half = new THREE.Shape(); half.moveTo(-0.02, 0); half.lineTo(-r, 0); half.absarc(0, 0, r, Math.PI, 0, true); half.lineTo(0.02, 0); half.lineTo(0.02, 0.015); half.lineTo(-0.02, 0.015); half.closePath();
      mesh(extrudeY(half, H - d, H, 0, { curveSegments: 48 }), M.alu, cut);
      rec.full = full; rec.cut = cut;
      g.position.z = ROD_Z;
    } else {
      // il gradino: la faccia alta sotto la coda dell'asta, quella bassa sotto l'asta di profondità
      const H = 0.03, d = p.D * mm, xe = -0.0022;
      const s = shapeOf([[-0.035, 0], [0.02, 0], [0.02, H - d], [xe, H - d], [xe, H], [-0.035, H]]);
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }); geo.translate(0, 0, -0.015); geo.computeVertexNormals();
      mesh(geo, M.alu);
      g.position.z = ROD_Z;
    }
    return rec;
  }
  /** La moneta: anello giallo e centro bianco, con il numero e le stelle in rilievo appena accennato. */
  _coin(parent, R, y0) {
    const M = this.M, t = 0.00233, ri = 0.0081;
    const face = canvasTexture(512, 512, (g) => {
      g.fillStyle = '#9c9c9c'; g.fillRect(0, 0, 512, 512);
      g.fillStyle = '#c8c8c8'; g.font = `700 230px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1', 230, 270);
      g.font = `700 52px ${FONT}`; g.fillText('EURO', 330, 380);
      for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + ((i - 2) * Math.PI) / 9; const x = 256 + Math.cos(a) * 214, y = 256 + Math.sin(a) * 214; g.save(); g.translate(x, y); g.beginPath(); for (let j = 0; j < 10; j++) { const rr = j % 2 ? 6 : 15, b = (j * Math.PI) / 5 - Math.PI / 2; g.lineTo(Math.cos(b) * rr, Math.sin(b) * rr); } g.closePath(); g.fill(); g.restore(); }
    }, { srgb: false });
    const ring = new THREE.Mesh(ringGeo(ri, R, t, 0.0002), M.coinGold); ring.position.y = y0; ring.castShadow = true; parent.add(ring);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(ri, ri, t * 0.96, 64), M.coinSilver); disc.position.y = y0 + t / 2; disc.castShadow = true; parent.add(disc);
    const tex = canvasTexture(512, 512, (g) => {
      const gr = g.createRadialGradient(256, 256, 0, 256, 256, 256);
      gr.addColorStop(0, '#d4d6d8'); gr.addColorStop(ri / R - 0.005, '#cfd2d4'); gr.addColorStop(ri / R + 0.005, '#d6b866'); gr.addColorStop(1, '#c9a752');
      g.fillStyle = gr; g.beginPath(); g.arc(256, 256, 256, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 0.5; g.drawImage(face.image, 0, 0);
    });
    // la faccia con il rilievo, appena sopra l'anello e il centro
    const top = new THREE.Mesh(new THREE.CircleGeometry(R - 0.0002, 96).rotateX(-Math.PI / 2), std({ map: tex, metalness: 1, roughness: 0.32, bumpMap: face, bumpScale: 1.2 }));
    top.position.y = y0 + t + 0.00001; top.userData.noAO = true; parent.add(top);
  }

  // ───────────────────────── il sostegno per gli interni ─────────────────────────
  _buildStand() {
    const M = this.M, g = new THREE.Group(); g.name = 'sostegno';
    const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    mesh(rbox(-0.06, 0.06, 0, 0.012, -0.12, -0.04, 0.003), M.cast);
    mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.15, 32).translate(0, 0.085, -0.08), M.rodSteel);
    this.boss = new THREE.Group(); g.add(this.boss);
    const bm = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; this.boss.add(m); return m; };
    bm(rbox(-0.011, 0.011, -0.011, 0.011, -0.091, -0.069, 0.002), M.cast);
    bm(new THREE.CylinderGeometry(0.0035, 0.0035, 0.024, 24).rotateZ(Math.PI / 2).translate(-0.022, 0, -0.08), M.rodSteel);
    this.arm = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 24).rotateX(Math.PI / 2), M.rodSteel); this.arm.castShadow = true; this.boss.add(this.arm);
    this.fork = new THREE.Group(); this.boss.add(this.fork);
    const fm = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; this.fork.add(m); return m; };
    this.forkBar = fm(rbox(-0.019, 0.019, -0.0025, 0.0025, -0.002, 0.002, 0.001), M.cast);
    this.pads = [fm(rbox(-0.0025, 0.0025, -0.003, 0.003, -0.004, 0, 0.001), M.rubber), fm(rbox(-0.0025, 0.0025, -0.003, 0.003, -0.004, 0, 0.001), M.rubber)];
    this.fingers = [fm(new THREE.BoxGeometry(1, 0.004, 0.003), M.cast), fm(new THREE.BoxGeometry(1, 0.004, 0.003), M.cast)];
    g.position.set(XP, PY, 0);
    return g;
  }
  /** Il morsetto stringe il pezzo da dietro, a metà altezza, con due cuscinetti di gomma. */
  _placeStand(p) {
    const yc = 0.068 + (p.h * mm) / 2, Ro = (p.Dout * mm) / 2;
    this.boss.position.set(0, yc, 0);
    const zBar = -Ro - 0.01;
    this.arm.scale.set(1, 1, 0.08 + zBar); this.arm.position.set(0, 0, (-0.08 + zBar) / 2);
    this.forkBar.position.set(0, 0, zBar);
    const a = 0.75;
    [-1, 1].forEach((sx, i) => {
      const px = sx * Math.sin(a) * Ro, pz = -Math.cos(a) * Ro;
      const pad = this.pads[i]; pad.position.set(px, 0, pz); pad.rotation.y = -sx * a;
      const fx0 = sx * 0.017, fz0 = zBar, fx1 = px + sx * Math.sin(a) * 0.004, fz1 = pz - Math.cos(a) * 0.004;
      const f = this.fingers[i], L = Math.hypot(fx1 - fx0, fz1 - fz0);
      f.scale.set(L, 1, 1); f.position.set((fx0 + fx1) / 2, 0, (fz0 + fz1) / 2); f.rotation.y = -Math.atan2(fz1 - fz0, fx1 - fx0);
    });
  }

  /** Punti per le etichette, nel mondo. */
  anchors(mode, tool) {
    const w = (x, y, z = 0, o = this.cal) => o.localToWorld(new THREE.Vector3(x, y, z));
    const pieceA = mode === 'profondita' ? new THREE.Vector3(XP + 0.02, PY + 0.02, 0) : mode === 'interni' ? new THREE.Vector3(XP + 0.02, PY + 0.075, 0) : new THREE.Vector3(XP + 0.004, PY + 0.003, 0.016);
    if (tool === 'palmer') {
      const P = this.palmer; P.updateMatrixWorld(true);
      return {
        frame: w(0.0115, 0.034, 0, P), anvil: w(-0.0035, -0.004, 0, P), spindle: w((this.ps * mm + 0.027) / 2, -0.003, 0, P), sleeve: w(0.04 + (XS0 - 0.04 + this.ps * mm) / 2, 0.0052, 0, P),
        thimble: w(0.016, -0.0078, 0, this.thimble), ratchet: w(0.031, 0.005, 0, this.thimble), lock: w(0.0335, 0.0115, 0.0055, P), piece: pieceA,
      };
    }
    if (tool === 'forcella') {
      this.gaugeSet.updateMatrixWorld(true);
      return { P: w(GX.P, 0.044, 0, this.gauge), NP: w(GX.NP, 0.0447, 0, this.gauge), shaft: new THREE.Vector3(XG + 0.006, YG - 0.006, 0.0), vblock: new THREE.Vector3(XG + 0.02, 0.022, -0.015) };
    }
    this.cal.updateMatrixWorld(true);
    return {
      display: w(0.032, 0.0192, 0, this.slider), dial: w(0.037, 0.0257, 0.004, this.slider), rack: w(0.13, 0.0153, TB),
      beam: w(0.14, 0.016), ext: w(-0.011, -0.016), int: w(0.0, 0.031), slider: w(0.03, -0.004, 0, this.slider),
      roller: w(0.05, -0.0125, 0, this.slider), lock: w(0.031, 0.0215, 0, this.slider), rod: w(LB - 0.002, ROD_Y),
      piece: pieceA,
      stand: new THREE.Vector3(XP, PY + 0.155, -0.08),
    };
  }
}
