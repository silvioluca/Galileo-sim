// rig.js — la scena: un globo di un metro sospeso sopra il pavimento dello studio, con le nuvole e l'alone
// dell'atmosfera; la montagna di Newton con il cannone; un satellite, un proiettile, la stazione a terra;
// le scie, la traiettoria prevista, la traccia a terra, i settori delle aree uguali, i vettori.
// Le distanze sono in scala: il raggio del pianeta vale sempre RS metri della scena.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { canvasTexture } from '../../../shared/js/geo.js';
import { SegBuffer } from '../../../shared/js/lines.js';
import { Arrow } from '../../../shared/js/arrow.js';

export const RS = 0.5;                                 // raggio del pianeta nella scena (m)
export const CENTER = new THREE.Vector3(0, 4.2, 0);    // centro del pianeta, sopra il pavimento
const TEX = './tex/';
const cyl = (r0, r1, h, seg = 24) => new THREE.CylinderGeometry(r0, r1, h, seg);
const std = (o) => new THREE.MeshStandardMaterial(o);

// ───────────────────────────── superfici dei pianeti ─────────────────────────────
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
/** Rumore a valori su una griglia periodica in x (la longitudine), sommato su più ottave. */
function fbm(w, h, oct, seed, base = 4) {
  const r = rng(seed), out = new Float32Array(w * h);
  for (let o = 0; o < oct; o++) {
    const gx = base << o, gy = Math.max(2, (base << o) >> 1), g = Array.from({ length: (gx + 1) * (gy + 1) }, r), amp = 0.5 ** o;
    for (let y = 0; y < h; y++) {
      const fy = (y / h) * gy, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < w; x++) {
        const fx = (x / w) * gx, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % gx;
        const a = g[y0 * (gx + 1) + x0], b = g[y0 * (gx + 1) + x1], c = g[(y0 + 1) * (gx + 1) + x0], d = g[(y0 + 1) * (gx + 1) + x1];
        out[y * w + x] += amp * ((a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy);
      }
    }
  }
  return out;
}
const mixc = (a, b, k) => a.map((q, i) => q + (b[i] - q) * k);
function paint(w, h, f) {
  return canvasTexture(w, h, (g) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f(x, y), i = (y * w + x) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
  });
}
function marsTexture() {
  const w = 1024, h = 512, n = fbm(w, h, 6, 7, 5), m = fbm(w, h, 4, 99, 3);
  return paint(w, h, (x, y) => {
    const lat = 90 - (y / h) * 180, k = n[y * w + x], d = m[y * w + x];
    let c = mixc([196, 108, 64], [150, 82, 52], Math.min(1, Math.max(0, (k - 0.85) * 2.4)));
    c = mixc(c, [92, 58, 44], Math.max(0, Math.min(1, (d - 0.98) * 4)) * 0.8);
    const cap = Math.max(0, Math.min(1, (Math.abs(lat) - (lat > 0 ? 76 : 80) + (k - 0.9) * 12) / 4));
    return mixc(c, [240, 236, 230], cap);
  });
}
function jupiterTexture() {
  const w = 1024, h = 512, n = fbm(w, h, 5, 23, 6);
  const bands = [[-90, [170, 150, 128]], [-60, [184, 160, 134]], [-40, [214, 196, 170]], [-28, [176, 120, 86]], [-18, [226, 214, 196]], [-6, [230, 222, 206]], [6, [196, 150, 110]], [18, [160, 104, 72]], [24, [230, 216, 192]], [34, [186, 140, 104]], [46, [220, 204, 180]], [62, [178, 158, 134]], [90, [160, 146, 128]]];
  return paint(w, h, (x, y) => {
    const k = n[y * w + x], lat = 90 - (y / h) * 180 + (k - 0.95) * 7 * Math.sin((x / w) * Math.PI * 14 + lat0(y));
    let i = 0; while (i < bands.length - 2 && bands[i + 1][0] < lat) i++;
    const [a, ca] = bands[i], [b, cb] = bands[i + 1];
    let c = mixc(ca, cb, Math.min(1, Math.max(0, (lat - a) / (b - a))));
    const dx = ((x / w) * 360 - 250) / 13, dy = (90 - (y / h) * 180 + 22) / 6, s = dx * dx + dy * dy;     // la Grande Macchia Rossa
    if (s < 1.6) c = mixc(c, [196, 96, 64], Math.max(0, 1 - s / 1.6) ** 0.6);
    return mixc(c, [255, 255, 255], (k - 0.95) * 0.18);
  });
  function lat0(y) { return y * 0.05; }
}

/** Il rilievo della montagna: un profilo di rivoluzione irregolare, alto 1 e largo 1, con roccia e neve. */
function mountainGeometry() {
  const prof = [];
  for (let i = 0; i <= 32; i++) { const t = i / 32; prof.push(new THREE.Vector2(Math.max(0.004, (1 - t) ** 1.7), -0.25 + 1.25 * t)); }
  const g = new THREE.LatheGeometry(prof, 72), p = g.attributes.position, col = [], n = rng(5);
  const ridges = Array.from({ length: 5 }, (_, i) => [n() * Math.PI * 2, 0.02 + n() * 0.025, 2 + i * 2]);
  const rock = [0.11, 0.085, 0.06], grey = [0.2, 0.185, 0.17], snow = [0.82, 0.84, 0.88];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = Math.max(0, y);
    let k = 1; for (const [ph, amp, f] of ridges) k += amp * Math.sin(f * a + ph + t * 3) * (0.5 + 0.5 * (1 - t));
    p.setXYZ(i, x * k, y, z * k);
    const line = 0.68 + 0.08 * Math.sin(a * 5 + 1.3);
    col.push(...(t > line ? snow : t > 0.3 ? grey : rock));
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// ───────────────────────────── il satellite ─────────────────────────────
/** Celle solari: file di celle blu scuro, ognuna di un tono appena diverso, con i contatti d'argento. */
function cellTexture() {
  return canvasTexture(512, 384, (g, w, h) => {
    const r = rng(11), cols = 12, rows = 9, cw = w / cols, ch = h / rows;
    g.fillStyle = '#c9ccd2'; g.fillRect(0, 0, w, h);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = r() * 10, x = i * cw + 1.5, y = j * ch + 1.5, cwi = cw - 3, chi = ch - 3;
      const gr = g.createLinearGradient(x, y, x + cwi, y + chi);
      gr.addColorStop(0, `rgb(${22 + k},${34 + k},${72 + k * 1.5})`); gr.addColorStop(1, `rgb(${14 + k},${22 + k},${52 + k})`);
      g.fillStyle = gr; g.fillRect(x, y, cwi, chi);
      g.strokeStyle = 'rgba(200,210,225,0.35)'; g.lineWidth = 0.8;
      for (let q = 1; q < 4; q++) { g.beginPath(); g.moveTo(x + (cwi * q) / 4, y); g.lineTo(x + (cwi * q) / 4, y + chi); g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(x + 2, y + chi * 0.5 - 0.6, cwi - 4, 1.2);
    }
    g.strokeStyle = '#8d9199'; g.lineWidth = 6; g.strokeRect(0, 0, w, h);
  });
}
/** Il retro dei pannelli e la cornice: fogli chiari con le nervature. */
function backTexture() {
  return canvasTexture(256, 192, (g, w, h) => {
    g.fillStyle = '#d9d6cd'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,115,100,0.5)'; g.lineWidth = 2;
    for (let x = 0; x <= w; x += w / 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += h / 3) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
}
/** I radiatori: piastrelle di specchio sottile (OSR). */
function radiatorTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#9aa0a8'; g.fillRect(0, 0, w, h);
    const r = rng(3);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const k = 205 + r() * 30; g.fillStyle = `rgb(${k},${k + 2},${k + 6})`; g.fillRect(i * 32 + 1.5, j * 32 + 1.5, 29, 29); }
  });
}
/** La lamina dorata dell'isolante, stropicciata: una mappa delle normali a creste. */
function crinkleNormal(size = 256) {
  const n = fbm(size, size, 5, 77, 6), m = fbm(size, size, 4, 13, 10), hgt = new Float32Array(size * size);
  for (let i = 0; i < hgt.length; i++) hgt[i] = 1 - Math.abs(2 * (n[i] / 1.9) - 1) + 0.5 * (1 - Math.abs(2 * (m[i] / 1.9) - 1));
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const H = (xx, yy) => hgt[((yy + size) % size) * size + ((xx + size) % size)];
    const nx = (H(x - 1, y) - H(x + 1, y)) * 3.2, ny = (H(x, y - 1) - H(x, y + 1)) * 3.2, l = Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
    d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** Una parabola di raggio r e profondità d, con la concavità verso +y. */
function dishGeometry(r, d, seg = 40) {
  const pts = []; for (let i = 0; i <= 12; i++) { const x = (r * i) / 12; pts.push(new THREE.Vector2(x, d * (x / r) ** 2)); }
  return new THREE.LatheGeometry(pts, seg);
}

/**
 * Un satellite per telecomunicazioni, in scala ingrandita. Riferimento locale: x lungo la velocità, y verso l'alto
 * (lontano dal pianeta), z perpendicolare all'orbita, lungo le ali. Restituisce il gruppo e le due ali, che girano attorno a z.
 */
function buildSatellite() {
  const g = new THREE.Group();
  const crinkle = crinkleNormal();
  const foil = new THREE.MeshPhysicalMaterial({ color: '#d6a443', metalness: 1, roughness: 0.22, normalMap: crinkle, normalScale: new THREE.Vector2(0.7, 0.7), envMapIntensity: 1.5 });
  crinkle.repeat.set(2.5, 2.5);
  const silverFoil = new THREE.MeshPhysicalMaterial({ color: '#cfd3d9', metalness: 1, roughness: 0.28, normalMap: crinkle, normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 1.4 });
  const rad = std({ map: radiatorTexture(), metalness: 0.75, roughness: 0.14, envMapIntensity: 1.6 });
  const cells = new THREE.MeshPhysicalMaterial({ map: cellTexture(), metalness: 0.35, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12, envMapIntensity: 1.3 });
  const back = std({ map: backTexture(), roughness: 0.75 }), frame = std({ color: '#8f949b', metalness: 0.7, roughness: 0.4 });
  const white = std({ color: '#eeeeea', roughness: 0.5 }), dark = std({ color: '#26282c', metalness: 0.6, roughness: 0.45 }), metal = std({ color: '#b9bec5', metalness: 0.9, roughness: 0.3 });
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const B = { x: 0.024, y: 0.022, z: 0.02 };
  // il corpo: lamina dorata davanti, dietro, sopra e sotto; i radiatori sulle facce delle ali
  add(new THREE.BoxGeometry(B.x, B.y, B.z), [foil, foil, silverFoil, foil, rad, rad]);
  // il piano rivolto alla Terra e quello opposto
  add(new THREE.BoxGeometry(B.x + 0.001, 0.0012, B.z + 0.001), white, 0, -B.y / 2 - 0.0006, 0);
  add(new THREE.BoxGeometry(B.x + 0.001, 0.0012, B.z + 0.001), white, 0, B.y / 2 + 0.0006, 0);
  // l'ugello del motore d'apogeo e l'anello dell'adattatore, verso lo spazio
  const bell = []; for (let i = 0; i <= 10; i++) { const t = i / 10; bell.push(new THREE.Vector2(0.0018 + 0.0032 * t ** 1.6, -0.006 * t)); }
  add(new THREE.LatheGeometry(bell, 28).rotateX(Math.PI), dark, 0, B.y / 2 + 0.0012, 0);
  add(new THREE.TorusGeometry(0.0072, 0.0006, 8, 40).rotateX(Math.PI / 2), metal, 0, B.y / 2 + 0.0016, 0);
  // i propulsori agli angoli
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.ConeGeometry(0.0011, 0.0024, 12, 1, true).rotateZ(sx * 0.6), dark, sx * (B.x / 2 - 0.0012), B.y / 2 + 0.0018, sz * (B.z / 2 - 0.0012));
  // il sensore stellare: due scatolette con il paraluce
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.0035, 0.003, 0.0035), dark, -B.x / 2 + 0.004, B.y / 2 + 0.0027, s * 0.0045);
    add(new THREE.CylinderGeometry(0.0016, 0.0013, 0.0035, 16, 1, true), dark, -B.x / 2 + 0.004, B.y / 2 + 0.0058, s * 0.0045).material = dark;
  }
  // l'antenna omnidirezionale
  add(new THREE.CylinderGeometry(0.00035, 0.00035, 0.012, 8), metal, B.x / 2 - 0.004, B.y / 2 + 0.007, 0);
  add(new THREE.ConeGeometry(0.0011, 0.0026, 12), white, B.x / 2 - 0.004, B.y / 2 + 0.0136, 0);
  // le due grandi parabole ai lati, rivolte verso la Terra, con l'illuminatore sul piano di sotto
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * (B.x / 2 + 0.0005), B.y / 2 - 0.003, 0); g.add(arm);
    const dish = new THREE.Mesh(dishGeometry(s > 0 ? 0.012 : 0.0095, s > 0 ? 0.0032 : 0.0026), white);
    dish.material = new THREE.MeshStandardMaterial({ color: '#f1f0ea', roughness: 0.55, side: THREE.DoubleSide });
    dish.rotation.z = s * 2.45; dish.position.set(s * 0.0105, -0.012, 0); arm.add(dish);
    add(new THREE.TorusGeometry(s > 0 ? 0.012 : 0.0095, 0.00045, 6, 48).rotateX(Math.PI / 2), frame, 0, s > 0 ? 0.0032 : 0.0026, 0, dish);
    add(new THREE.CylinderGeometry(0.0004, 0.0004, 0.016, 6).rotateZ(s * 0.75), metal, s * 0.005, -0.004, 0, arm);
    const horn = add(new THREE.ConeGeometry(0.0022, 0.005, 16, 1, true), metal, s * (B.x / 2 - 0.004), -B.y / 2 - 0.004, 0);
    horn.rotation.z = -s * 0.9; horn.material = new THREE.MeshStandardMaterial({ color: '#c4c8ce', metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide });
  }
  // una piccola parabola orientabile e le antenne a tromba, sotto
  const small = add(dishGeometry(0.0045, 0.0014), new THREE.MeshStandardMaterial({ color: '#e9e6dc', roughness: 0.5, side: THREE.DoubleSide }), 0.002, -B.y / 2 - 0.0035, 0.005);
  small.rotation.x = Math.PI;
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.0022, 0.003, 0.0022), metal, -0.005, -B.y / 2 - 0.0021, s * 0.0055);
  // le ali: giunto rotante, forcella e tre pannelli incernierati
  const wings = [-1, 1].map((s) => {
    const w = new THREE.Group(); w.position.set(0, 0, s * (B.z / 2)); g.add(w);
    add(new THREE.CylinderGeometry(0.0019, 0.0019, 0.0032, 20).rotateX(Math.PI / 2), metal, 0, 0, s * 0.0016, w);
    const P = { x: 0.019, z: 0.0155, t: 0.0005, gap: 0.0008 }, z0 = 0.0032 + 0.008;
    for (const sx of [-1, 1]) {
      const a = new THREE.Vector3(0, 0, s * 0.0032), b = new THREE.Vector3(sx * P.x * 0.42, 0, s * z0), l = a.distanceTo(b);
      const rod = add(new THREE.CylinderGeometry(0.00035, 0.00035, l, 6), frame, (a.x + b.x) / 2, 0, (a.z + b.z) / 2, w);
      rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    }
    for (let i = 0; i < 3; i++) {
      const zc = s * (z0 + P.z / 2 + i * (P.z + P.gap));
      add(new THREE.BoxGeometry(P.x, P.t, P.z), [frame, frame, cells, back, frame, frame], 0, 0, zc, w);
      if (i) for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.0004, 0.0004, 0.0025, 8).rotateZ(Math.PI / 2), metal, sx * P.x * 0.3, 0, zc - s * (P.z / 2 + P.gap / 2), w);
    }
    return w;
  });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, wings };
}

export class Rig {
  constructor(renderer) {
    this.group = new THREE.Group();
    const loader = new THREE.TextureLoader(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const load = (f, srgb = true) => new Promise((res) => loader.load(TEX + f, (t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; res(t); }, undefined, () => res(null)));

    // il pianeta: un gruppo nel centro, e dentro un gruppo che ruota con la superficie
    this.planet = new THREE.Group(); this.planet.position.copy(CENTER); this.group.add(this.planet);
    this.spin = new THREE.Group(); this.planet.add(this.spin);
    this.globeMat = std({ color: '#ffffff', roughness: 0.85, metalness: 0 });
    this.globe = new THREE.Mesh(new THREE.SphereGeometry(RS, 160, 80), this.globeMat);
    this.globe.castShadow = true; this.globe.receiveShadow = true; this.globe.userData.noOutline = true;
    this.spin.add(this.globe);
    this.cloudMat = std({ color: '#ffffff', transparent: true, opacity: 0.8, roughness: 1, depthWrite: false });
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(RS * 1.006, 128, 64), this.cloudMat);
    this.clouds.userData.noAO = true; this.clouds.userData.noOutline = true; this.clouds.visible = false;
    this.spin.add(this.clouds);
    // l'alone: più denso sul bordo, dove lo sguardo attraversa più atmosfera
    this.haloMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { tint: { value: new THREE.Color('#6fa6ff') }, power: { value: 0.75 } },
      vertexShader: 'varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 tint; uniform float power; varying vec3 vN, vV; void main(){ float f = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0); gl_FragColor = vec4(tint, power * pow(f, 3.2)); }',
    });
    this.halo = new THREE.Mesh(new THREE.SphereGeometry(RS * 1.018, 96, 48), this.haloMat);
    this.halo.userData.noAO = true; this.halo.userData.noOutline = true; this.halo.renderOrder = 2;
    this.planet.add(this.halo);
    this.surfaces = {};
    this.ready = Promise.all([load('earth_atmos_2048.jpg'), load('earth_normal_2048.jpg', false), load('earth_specular_2048.jpg', false), load('earth_clouds_1024.png', false), load('moon_1024.jpg')]).then(([map, normal, spec, clouds, moon]) => {
      let rough = null;
      if (spec) {
        // il mare liscio e lucido, la terra opaca: la mappa speculare diventa una mappa di ruvidezza
        const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
        const g = c.getContext('2d'); g.drawImage(spec.image, 0, 0, 1024, 512);
        const img = g.getImageData(0, 0, 1024, 512), d = img.data;
        for (let i = 0; i < d.length; i += 4) { const v = Math.round(255 * (0.93 - 0.5 * (d[i] / 255))); d[i] = d[i + 1] = d[i + 2] = v; }
        g.putImageData(img, 0, 0);
        rough = new THREE.CanvasTexture(c); rough.anisotropy = aniso;
      }
      this.surfaces.earth = { map, normalMap: normal, roughnessMap: rough, roughness: 1, normalScale: 0.9, clouds, halo: '#6fa6ff', haloK: 0.75 };
      this.surfaces.moon = { map: moon, roughness: 0.97, normalScale: 0, halo: null };
      // la densità delle nuvole sta nel canale alfa dell'immagine
      if (clouds) { clouds.colorSpace = THREE.SRGBColorSpace; this.cloudMat.map = clouds; this.cloudMat.needsUpdate = true; }
      this.setBody(this.body || 'earth', true);
    });

    // la montagna di Newton con il cannone, sull'equatore
    this.mountain = new THREE.Group(); this.spin.add(this.mountain);
    this.peak = new THREE.Mesh(mountainGeometry(), std({ vertexColors: true, roughness: 0.9 }));
    this.peak.castShadow = true; this.peak.receiveShadow = true; this.peak.userData.noOutline = true;
    this.mountain.add(this.peak);
    this.cannon = new THREE.Group(); this.mountain.add(this.cannon);
    const iron = std({ color: '#2b2d31', metalness: 0.85, roughness: 0.38 }), wood = std({ color: '#7a5634', roughness: 0.7 });
    const barrel = new THREE.Mesh(cyl(0.0024, 0.0034, 0.024, 20).rotateZ(-Math.PI / 2).translate(0.006, 0.0042, 0), iron);
    const cart = new THREE.Mesh(new RoundedBoxGeometry(0.016, 0.004, 0.008, 2, 0.001).translate(0, 0.002, 0), wood);
    for (const m of [barrel, cart]) { m.castShadow = true; this.cannon.add(m); }
    for (const s of [-1, 1]) { const wheel = new THREE.Mesh(cyl(0.0032, 0.0032, 0.0012, 18).rotateX(Math.PI / 2).translate(-0.002, 0.0032, s * 0.0048), wood); this.cannon.add(wheel); }

    // il satellite
    const sat = buildSatellite();
    this.sat = sat.group; this.panels = sat.wings; this.group.add(this.sat);

    // il proiettile
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 32, 16), std({ color: '#2a2c30', metalness: 0.8, roughness: 0.35 }));
    this.ball.castShadow = true; this.group.add(this.ball);

    // la stazione a terra: una parabola che guarda in alto, sull'equatore
    this.station = new THREE.Group(); this.spin.add(this.station);
    const white = std({ color: '#eceef1', roughness: 0.45 });
    const base = new THREE.Mesh(cyl(0.006, 0.009, 0.01, 20).translate(0, 0.004, 0), white);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.016, 32, 10, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38).translate(0, 0.026, 0), std({ color: '#f3f4f6', roughness: 0.4, side: THREE.DoubleSide }));
    const feed = new THREE.Mesh(cyl(0.0007, 0.0007, 0.014, 8).translate(0, 0.02, 0), white);
    this.station.add(base, bowl, feed);
    this.station.traverse((o) => { if (o.isMesh) o.castShadow = true; });

    // i vettori: un'asta sottile e una punta snella, come negli altri laboratori
    const arrow = (color) => {
      const a = new Arrow(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 0.1, color, 0.03);
      a.traverse((o) => { o.userData.noOutline = true; o.userData.noAO = true; });
      a.visible = false; this.group.add(a); return a;
    };
    this.arrows = { v: arrow('#2c67dc'), g: arrow('#e0472c') };

    // linee: le scie, la traiettoria prevista, la traccia a terra, l'orbita geostazionaria, il collegamento radio
    const mk = (cap, opts, parent = this.group) => {
      const buf = new SegBuffer(cap), l = new LineSegments2(buf.geometry(), new LineMaterial({ vertexColors: true, transparent: true, depthWrite: false, worldUnits: false, ...opts }));
      l.frustumCulled = false; l.userData.noAO = true; l.renderOrder = 4; parent.add(l);
      return { buf, line: l };
    };
    this.trail = mk(60000, { linewidth: 2.6, opacity: 0.95 });
    this.pred = mk(4000, { linewidth: 1.7, opacity: 0.75, dashed: true, dashSize: 0.05, gapSize: 0.035 });
    this.track = mk(30000, { linewidth: 2.4, opacity: 0.95 }, this.spin);
    this.ring = mk(400, { linewidth: 1.5, opacity: 0.6, dashed: true, dashSize: 0.08, gapSize: 0.06 });
    this.beam = mk(2, { linewidth: 1.6, opacity: 0.8 });

    // i settori delle aree uguali: un ventaglio di triangoli dal centro del pianeta
    this.fanMax = 24000;
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.fanMax * 9), 3).setUsage(THREE.DynamicDrawUsage));
    fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.fanMax * 9), 3).setUsage(THREE.DynamicDrawUsage));
    fg.setDrawRange(0, 0);
    this.fan = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
    this.fan.frustumCulled = false; this.fan.userData.noAO = true; this.fan.userData.noOutline = true; this.fan.renderOrder = 3;
    this.group.add(this.fan);
    this.fanN = 0;
  }

  /** Cambia la superficie del pianeta. */
  setBody(key, force = false) {
    if (this.body === key && !force) return;
    this.body = key;
    let s = this.surfaces[key];
    if (!s && key === 'mars') s = this.surfaces.mars = { map: marsTexture(), roughness: 0.95, normalScale: 0, halo: '#f0b493', haloK: 0.35 };
    if (!s && key === 'jupiter') s = this.surfaces.jupiter = { map: jupiterTexture(), roughness: 0.8, normalScale: 0, halo: '#f2dcc0', haloK: 0.45 };
    const m = this.globeMat;
    if (!s) { m.map = null; m.needsUpdate = true; return; }
    m.map = s.map || null; m.normalMap = s.normalMap || null; m.roughnessMap = s.roughnessMap || null; m.roughness = s.roughness;
    m.normalScale.setScalar(s.normalScale || 1);
    m.needsUpdate = true;
    this.clouds.visible = key === 'earth' && !!s.clouds;
    this.halo.visible = !!s.halo;
    if (s.halo) { this.haloMat.uniforms.tint.value.set(s.halo); this.haloMat.uniforms.power.value = s.haloK; }
  }

  /** Rotazione della superficie (radianti, verso est). */
  setSpin(theta) { this.spin.rotation.y = theta; this.clouds.rotation.y = theta * 0.04; }

  /** La montagna alta hs (m della scena) alla longitudine lon (radianti, nel riferimento della superficie). */
  setMountain(on, lon = 0, hs = 0.03) {
    this.mountain.visible = on;
    if (!on) return;
    const b = Math.max(0.035, Math.min(0.1, hs * 1.5));
    this.peak.scale.set(b, hs, b);
    this.mountain.position.set(Math.cos(lon) * RS, 0, -Math.sin(lon) * RS);
    this.mountain.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.mountain.position.clone().normalize());
    // il cannone in cima, puntato verso est
    this.cannon.position.set(0, hs - 0.004, 0);
    const east = new THREE.Vector3(-Math.sin(lon), 0, -Math.cos(lon)), inv = this.mountain.quaternion.clone().invert();
    const local = east.applyQuaternion(inv);
    this.cannon.rotation.set(0, Math.atan2(-local.z, local.x), 0);
  }

  /** La stazione a terra alla longitudine lon (radianti). */
  setStation(on, lon = 0) {
    this.station.visible = on;
    if (!on) return;
    this.station.position.set(Math.cos(lon) * RS * 0.998, 0, -Math.sin(lon) * RS * 0.998);
    this.station.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.station.position.clone().normalize());
  }

  /** Il satellite in p (scena), con il muso lungo la velocità e le ali perpendicolari al piano dell'orbita. */
  setSat(on, p, vdir, ndir) {
    this.sat.visible = on;
    if (!on) return;
    this.sat.position.copy(p);
    const up = p.clone().sub(CENTER).normalize(), x = vdir.clone().normalize(), z = ndir.clone().normalize(), y = z.clone().cross(x).normalize();
    if (up.dot(y) < 0) y.negate();
    this.sat.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
    // le ali girano attorno al loro asse per guardare il Sole (la luce principale)
    if (this.sun) { const l = this.sun.clone().applyQuaternion(this.sat.quaternion.clone().invert()), a = Math.atan2(-l.x, l.y); for (const q of this.panels) q.rotation.z = a; }
  }
  setBall(on, p) { this.ball.visible = on; if (on) this.ball.position.copy(p); }

  /** Un vettore da p, verso dir, lungo len (m della scena). */
  setArrow(name, on, p, dir, len) {
    const a = this.arrows[name];
    a.visible = on && len > 0.004;
    if (!a.visible) return;
    a.position.copy(p); a.setDirection(dir);
    a.setLength(len, Math.min(0.035, len * 0.4));
  }

  /** Riempie un ventaglio di triangoli: tris = [[x,y,z] centro, a, b, color]... */
  setFan(tris) {
    const g = this.fan.geometry, P = g.attributes.position.array, C = g.attributes.color.array;
    let n = 0;
    for (const [a, b, c, col] of tris) {
      if (n >= this.fanMax) break;
      const i = n * 9;
      P[i] = a.x; P[i + 1] = a.y; P[i + 2] = a.z; P[i + 3] = b.x; P[i + 4] = b.y; P[i + 5] = b.z; P[i + 6] = c.x; P[i + 7] = c.y; P[i + 8] = c.z;
      for (let k = 0; k < 3; k++) { C[i + k * 3] = col.r; C[i + k * 3 + 1] = col.g; C[i + k * 3 + 2] = col.b; }
      n++;
    }
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    g.setDrawRange(0, n * 3);
    this.fan.visible = n > 0;
  }
}
