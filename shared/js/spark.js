// spark.js — una scintilla elettrica: un canale frastagliato (spostamento casuale del punto medio, quindi a zig-zag
// a tutte le scale), qualche ramo che si perde nell'aria, i punti incandescenti sugli elettrodi e il lampo di luce.
// Il canale è un nastro rivolto alla camera: nucleo bianco sottilissimo, alone lilla che sfuma (larghezza in metri,
// ma mai sotto qualche pixel). Lampeggia come una scarica vera: un colpo, uno o due ritorni sullo stesso canale, poi
// un bagliore che si spegne in un decimo di secondo.
import * as THREE from 'three';

const V3 = () => new THREE.Vector3();
const gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += Math.random(); return (s - 2) * 0.87; };

/** Un vettore a caso perpendicolare a u (unitario). */
function perp(u) {
  const r = V3().set(gauss(), gauss(), gauss());
  r.addScaledVector(u, -r.dot(u));
  return r.lengthSq() < 1e-12 ? V3().set(1, 0, 0) : r.normalize();
}

/** Spostamento del punto medio: un cammino da a a b, frastagliato in modo simile a tutte le scale. */
function fractal(a, b, rough, minLen, out, first = true) {
  if (first) out.push(a.clone());
  const d = b.clone().sub(a), L = d.length();
  if (L < minLen) { out.push(b.clone()); return out; }
  const m = a.clone().add(b).multiplyScalar(0.5).addScaledVector(perp(d.normalize()), gauss() * rough * L);
  fractal(a, m, rough, minLen, out, false);
  fractal(m, b, rough, minLen, out, false);
  return out;
}

const VERT = /* glsl */`
  attribute vec3 prev; attribute vec3 next; attribute float side; attribute float wscale; attribute float bright;
  uniform vec2 uRes; uniform float uWorld; uniform float uMinPx; uniform float uPx; uniform float uCoreW; uniform float uCorePx;
  varying float vSide; varying float vBright; varying float vHalfPx; varying float vCorePx;
  vec2 toScreen(vec4 c) { return c.xy / c.w * uRes * 0.5; }
  void main() {
    mat4 pmv = projectionMatrix * modelViewMatrix;
    vec4 c = pmv * vec4(position, 1.0);
    vec2 s = toScreen(c), sp = toScreen(pmv * vec4(prev, 1.0)), sn = toScreen(pmv * vec4(next, 1.0));
    // la direzione del nastro: media dei due tratti vicini (niente giunti a punta: agli spigoli il nastro si stringe un po')
    vec2 d1 = s - sp, d2 = sn - s;
    bool ok1 = length(d1) > 0.5, ok2 = length(d2) > 0.5;
    d1 = ok1 ? normalize(d1) : (ok2 ? normalize(d2) : vec2(1.0, 0.0)); d2 = ok2 ? normalize(d2) : d1;
    vec2 t = d1 + d2; t = length(t) > 0.2 ? normalize(t) : d1;
    vec2 n = vec2(-t.y, t.x);
    // larghezza in metri, portata in pixel alla profondità del punto, mai sotto uMinPx
    float ppm = uRes.y * 0.5 * projectionMatrix[1][1] / c.w;
    float halfPx = max(uMinPx * uPx, uWorld * ppm) * 0.5 * wscale;
    c.xy += n * side * halfPx / (uRes * 0.5) * c.w;
    vSide = side; vBright = bright; vHalfPx = halfPx; vCorePx = max(uCorePx * uPx, uCoreW * ppm) * (0.5 + 0.5 * wscale);
    gl_Position = c;
  }`;
const FRAG = /* glsl */`
  uniform float uI; uniform float uHalo; uniform vec3 uInner; uniform vec3 uOuter;
  varying float vSide; varying float vBright; varying float vHalfPx; varying float vCorePx;
  void main() {
    float px = abs(vSide) * vHalfPx;                    // distanza dall'asse, in pixel
    float sc = vCorePx * (0.6 + 0.4 * vBright);
    float core = exp(-px * px / (2.0 * sc * sc));
    float s = abs(vSide);
    float halo = exp(-s * s / (2.0 * 0.34 * 0.34)) * (1.0 - smoothstep(0.82, 1.0, s));
    float inner = exp(-s * s / (2.0 * 0.16 * 0.16));
    vec3 col = mix(uOuter, uInner, inner);
    col = mix(col, vec3(1.0), core);
    float a = clamp(core + uHalo * halo, 0.0, 1.0) * vBright * uI;
    if (a < 0.004) discard;
    gl_FragColor = vec4(col, a);
  }`;

function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(250,248,255,0.95)'); r.addColorStop(0.42, 'rgba(176,164,255,0.45)'); r.addColorStop(1, 'rgba(120,100,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Spark {
  /**
   * parent: dove appendere la scintilla; light: intensità del lampo (0 = nessuna luce);
   * width: larghezza dell'alone in metri; minPx: larghezza minima in pixel.
   */
  constructor(parent, { light = 2, width = 0.0035, minPx = 13, range = 1.6 } = {}) {
    this.base = { width, minPx, light };
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 }, uWorld: { value: width }, uMinPx: { value: minPx }, uI: { value: 0 }, uHalo: { value: 0.5 }, uCorePx: { value: 1.35 }, uCoreW: { value: 0.00025 }, uInner: { value: new THREE.Color('#b4abff') }, uOuter: { value: new THREE.Color('#5a42ff') } },
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 31; this.mesh.visible = false;
    this.mesh.userData.noAO = true; this.mesh.userData.noOutline = true;
    const size = new THREE.Vector2();
    this.mesh.onBeforeRender = (renderer) => { renderer.getDrawingBufferSize(size); this.mat.uniforms.uRes.value.copy(size); this.mat.uniforms.uPx.value = renderer.getPixelRatio(); };
    parent.add(this.mesh);
    // i punti incandescenti dove la scintilla tocca gli elettrodi
    this.dots = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3)),
      new THREE.PointsMaterial({ map: dotTexture(), size: 16, sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false }));
    this.dots.frustumCulled = false; this.dots.renderOrder = 32; this.dots.visible = false; this.dots.userData.noAO = true; this.dots.userData.noOutline = true;
    parent.add(this.dots);
    this.light = new THREE.PointLight('#cdd2ff', 0, range, 2); parent.add(this.light);
    this.age = Infinity; this.strokes = []; this.fat = false; this.tau = 0.065; this.hold = 0.03;
  }

  /** Una nuova scintilla da a a b ([x,y,z] o Vector3). fat: carica grande (più spessa, più rami, più ritorni). */
  strike(a, b, { fat = false } = {}) {
    const A = a.isVector3 ? a.clone() : V3().fromArray(a), B = b.isVector3 ? b.clone() : V3().fromArray(b);
    const L = A.distanceTo(B), u = B.clone().sub(A).normalize();
    this.fat = fat;
    const paths = [];
    // il canale principale: frastagliato, un po' incurvato nel complesso
    const bow = A.clone().lerp(B, 0.35 + 0.3 * Math.random()).addScaledVector(perp(u), gauss() * 0.12 * L);
    const seg = Math.max(L / 30, 0.0011);
    const main = []; fractal(A, bow, 0.22, seg, main); const tail = []; fractal(bow, B, 0.22, seg, tail); main.push(...tail.slice(1));
    paths.push({ pts: main, w0: 1, w1: 1, b0: 1, b1: 1 });
    // i rami: partono dal canale e si perdono nell'aria, più sottili e più deboli
    const nb = L < 0.008 ? 0 : Math.round((fat ? 2.5 : 1.2) + Math.random() * (fat ? 3 : 2) * Math.min(1, L / 0.04));
    for (let i = 0; i < nb; i++) {
      const k = Math.floor(main.length * (0.12 + 0.76 * Math.random())), p = main[k], q = main[Math.min(main.length - 1, k + 2)];
      const dir = q.clone().sub(p).normalize().multiplyScalar(0.8).addScaledVector(perp(u), 0.6 + 0.5 * Math.random()).normalize();
      const len = L * (0.1 + 0.22 * Math.random()), end = p.clone().addScaledVector(dir, len);
      const br = []; fractal(p, end, 0.26, Math.max(len / 9, 0.0009), br);
      paths.push({ pts: br, w0: 0.5, w1: 0.12, b0: 0.7, b1: 0 });
      // un rametto
      if (len > 0.006 && Math.random() < 0.6) {
        const j = Math.floor(br.length * (0.3 + 0.4 * Math.random())), p2 = br[j];
        const e2 = p2.clone().addScaledVector(dir.clone().addScaledVector(perp(dir), 0.9).normalize(), len * 0.4);
        paths.push({ pts: fractal(p2, e2, 0.26, Math.max(len / 8, 0.0009), []), w0: 0.3, w1: 0.08, b0: 0.45, b1: 0 });
      }
    }
    this._build(paths);
    const dp = this.dots.geometry.attributes.position; dp.setXYZ(0, A.x, A.y, A.z); dp.setXYZ(1, B.x, B.y, B.z); dp.needsUpdate = true;
    this.light.position.copy(A).lerp(B, 0.5);
    this.mat.uniforms.uWorld.value = this.base.width * (fat ? 1.5 : 1);
    this.mat.uniforms.uMinPx.value = this.base.minPx * (fat ? 1.3 : 1);
    this.mat.uniforms.uCoreW.value = fat ? 0.00045 : 0.00025;
    this.mat.uniforms.uCorePx.value = fat ? 1.8 : 1.35;
    this.dots.material.size = fat ? 26 : 16;
    // il colpo, poi uno o due ritorni sullo stesso canale
    this.strokes = [0];
    const nr = fat ? 1 + Math.floor(Math.random() * 2) : Math.random() < 0.45 ? 1 : 0;
    for (let i = 0; i < nr; i++) this.strokes.push(this.strokes.at(-1) + 0.07 + 0.05 * Math.random());
    this.tau = fat ? 0.1 : 0.065; this.hold = fat ? 0.045 : 0.03;   // il lampo dura qualche fotogramma: l'occhio lo trattiene
    this.age = 0;
  }

  _build(paths) {
    const pos = [], prev = [], next = [], side = [], ws = [], br = [], idx = [];
    let base = 0;
    for (const { pts, w0, w1, b0, b1 } of paths) {
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? i / (n - 1) : 0, p = pts[i];
        const pv = i > 0 ? pts[i - 1] : p.clone().multiplyScalar(2).sub(pts[1]);
        const nx = i < n - 1 ? pts[i + 1] : p.clone().multiplyScalar(2).sub(pts[n - 2]);
        // il canale principale è un po' più luminoso vicino agli elettrodi
        const ends = w0 === 1 ? 1 + 0.25 * Math.exp(-Math.min(t, 1 - t) * 14) : 1;
        for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); prev.push(pv.x, pv.y, pv.z); next.push(nx.x, nx.y, nx.z); side.push(s); ws.push((w0 + (w1 - w0) * t) * ends); br.push(Math.min(1, b0 + (b1 - b0) * t)); }
        if (i < n - 1) { const v = base + 2 * i; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
      }
      base += 2 * n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('prev', new THREE.Float32BufferAttribute(prev, 3)); g.setAttribute('next', new THREE.Float32BufferAttribute(next, 3));
    g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1)); g.setAttribute('wscale', new THREE.Float32BufferAttribute(ws, 1)); g.setAttribute('bright', new THREE.Float32BufferAttribute(br, 1));
    g.setIndex(idx);
    this.mesh.geometry.dispose(); this.mesh.geometry = g;
  }

  /** La luminosità all'età t: ogni colpo si accende di colpo e si spegne in pochi centesimi; dopo, il bagliore. */
  _level(t) {
    let I = 0;
    for (const s of this.strokes) if (t >= s) { const u = t - s - this.hold; I = Math.max(I, (u <= 0 ? 1 : Math.exp(-u / this.tau)) * (s === 0 ? 1 : 0.85)); }
    return I;
  }

  /** Da chiamare a ogni fotogramma (dt = 0 in pausa). dark: 0 con la luce, 1 al buio (alone più largo e acceso). */
  update(dt, dark = 0) {
    this.age += dt;
    const I = this.age === Infinity ? 0 : this._level(this.age);
    const on = I > 0.015;
    this.mesh.visible = this.dots.visible = on;
    this.light.intensity = on ? this.base.light * (this.fat ? 2 : 1) * I : 0;
    if (!on) return;
    const u = this.mat.uniforms;
    u.uI.value = Math.min(1, I * 1.15);
    u.uHalo.value = 0.72 + 0.2 * dark;
    this.dots.material.opacity = Math.min(1, I * 1.2);
  }
  get active() { return this.age !== Infinity && this._level(this.age) > 0.015; }
  clear() { this.age = Infinity; this.update(0); }
}
