// rig.js — la scena: il Sole sospeso sopra il pavimento, che illumina i pianeti; i pianeti con l'asse inclinato
// e la superficie che ruota; gli anelli di Saturno; la cometa con le code; le orbite, i settori delle aree,
// i fili dai fuochi, i vettori; le stelle sullo sfondo. Le posizioni le decide main.js.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { SegBuffer } from '../../../shared/js/lines.js';
import { Arrow } from '../../../shared/js/arrow.js';
import { SUN, BODIES } from './solar.js';
import * as TX from './textures.js';

export const Y0 = 3;                              // quota del piano dell'eclittica sopra il pavimento (m)
export const U = 0.15;                            // vista lineare: metri della scena per unità astronomica
const LOG = { D0: 0.35, A: 0.867, rref: 0.25 };   // vista logaritmica: d = D0 + A · ln(r / rref)

/** Distanza dal Sole nella scena (m) per una distanza vera r (UA); k = 0 lineare, 1 logaritmica. */
export function radial(r, k) {
  const lin = U * r;
  if (k <= 0) return lin;
  const lg = LOG.D0 + LOG.A * Math.log(Math.max(r, LOG.rref * 1.02) / LOG.rref);
  return lin + (lg - lin) * k;
}
/** Dall'eclittica (UA) alla scena: x → x, y → −z, z → alto. */
export function toScene(p, k, out = new THREE.Vector3()) {
  const r = Math.hypot(p[0], p[1], p[2]);
  if (r < 1e-12) return out.set(0, Y0, 0);
  const s = radial(r, k) / r;
  return out.set(p[0] * s, Y0 + p[2] * s, -p[1] * s);
}
const eclToScene = (v) => new THREE.Vector3(v[0], v[2], -v[1]);

const TEX = './tex/';
const MAKERS = { mercury: TX.mercuryTexture, venus: TX.venusTexture, mars: TX.marsTexture, jupiter: TX.jupiterTexture, saturn: TX.saturnTexture, uranus: TX.uranusTexture, neptune: TX.neptuneTexture, pluto: TX.plutoTexture, halley: TX.cometTexture };

export class Rig {
  constructor(renderer) {
    this.group = new THREE.Group();
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // ── il Sole: una sfera che brilla da sé, più scura sul bordo, con un alone; al centro la luce dei pianeti
    this.sun = new THREE.Group(); this.sun.position.set(0, Y0, 0); this.group.add(this.sun);
    const sunAxis = new THREE.Group(); sunAxis.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), eclToScene(SUN.pole).normalize()); this.sun.add(sunAxis);
    this.sunMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: TX.sunTexture() }, gain: { value: 1.7 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; uniform float gain; varying vec2 vUv; varying vec3 vN, vV; void main(){ float mu = max(dot(normalize(vN), normalize(vV)), 0.0); vec3 c = texture2D(map, vUv).rgb * (0.42 + 0.58 * pow(mu, 0.5)) * gain; gl_FragColor = vec4(c, 1.0); }',
    });
    this.sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), this.sunMat);
    this.sunMesh.userData.noAO = true;
    sunAxis.add(this.sunMesh);
    this.sunSpin = this.sunMesh;
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glowTexture(), color: '#ffffff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    this.glow.userData.noAO = true; this.glow.renderOrder = 6;
    this.sun.add(this.glow);
    this.light = new THREE.PointLight('#fff4e6', 2.4, 0, 0);
    this.sun.add(this.light);

    // ── i pianeti
    this.bodies = {};
    const loader = new THREE.TextureLoader();
    const earthMap = new Promise((res) => loader.load(TEX + 'earth_atmos_2048.jpg', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; res(t); }, undefined, () => res(null)));
    for (const b of BODIES) {
      const g = new THREE.Group(); this.group.add(g);
      const axis = new THREE.Group(); axis.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), eclToScene(b.pole).normalize()); g.add(axis);
      const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: b.key === 'earth' ? 0.75 : 0.92, metalness: 0 });
      const geo = b.key === 'halley' ? cometGeometry() : new THREE.SphereGeometry(1, 64, 32);
      const mesh = new THREE.Mesh(geo, mat); mesh.userData.noAO = true;
      axis.add(mesh);
      const o = { b, g, axis, mesh, mat, spin: 0 };
      if (b.key === 'saturn') {
        const rg = new THREE.RingGeometry(1.24, 2.27, 160, 1), uv = rg.attributes.uv, p = rg.attributes.position;
        for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 1.24) / (2.27 - 1.24), 0.5);
        rg.rotateX(-Math.PI / 2);
        const ring = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ map: TX.ringTexture(), transparent: true, side: THREE.DoubleSide, roughness: 0.9, depthWrite: false }));
        ring.userData.noAO = true; ring.renderOrder = 3;
        axis.add(ring); o.ring = ring;
      }
      if (b.key === 'halley') {
        o.tails = [this._tail('#9fd0ff', 0.6), this._tail('#ffe6b0', 0.42)];
        for (const t of o.tails) this.group.add(t);
      }
      this.bodies[b.key] = o;
    }
    // le superfici: la Terra dalla fotografia, gli altri disegnati (Giove e Saturno, i più grandi, per primi)
    this.ready = earthMap.then((t) => { const e = this.bodies.earth; e.mat.map = t; e.mat.needsUpdate = true; });
    for (const k of ['jupiter', 'saturn', 'mars', 'venus', 'mercury', 'uranus', 'neptune', 'pluto', 'halley']) {
      const o = this.bodies[k]; o.mat.map = MAKERS[k](); o.mat.map.anisotropy = aniso; o.mat.needsUpdate = true;
      if (k === 'halley') o.mat.roughness = 1;
    }

    // ── le stelle lontane, solo sopra l'orizzonte
    const n = 1600, pos = new Float32Array(n * 3), colr = new Float32Array(n * 3), r = rnd(5);
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1, th = r() * Math.PI * 2, y = 0.04 + 0.96 * Math.abs(u), s = Math.sqrt(1 - y * y), R = 82;
      pos[i * 3] = Math.cos(th) * s * R; pos[i * 3 + 1] = y * R; pos[i * 3 + 2] = Math.sin(th) * s * R;
      const m = 0.25 + r() ** 3 * 0.75, t = r();
      colr[i * 3] = m * (t > 0.8 ? 1 : 0.86); colr[i * 3 + 1] = m * 0.9; colr[i * 3 + 2] = m * (t < 0.3 ? 1 : 0.86);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(colr, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false }));
    this.stars.renderOrder = -9; this.stars.frustumCulled = false;
    this.group.add(this.stars);

    // ── le linee
    const mk = (cap, opts) => {
      const buf = new SegBuffer(cap), l = new LineSegments2(buf.geometry(), new LineMaterial({ vertexColors: true, transparent: true, depthWrite: false, worldUnits: false, ...opts }));
      l.frustumCulled = false; l.userData.noAO = true; l.renderOrder = 4; this.group.add(l);
      return { buf, line: l };
    };
    this.orbits = mk(16000, { linewidth: 1.3, opacity: 0.62 });
    this.hi = mk(4000, { linewidth: 2.6, opacity: 0.95 });
    this.axes = mk(800, { linewidth: 1.5, opacity: 0.8, dashed: true, dashSize: 1, gapSize: 0.7 });
    this.strings = mk(8, { linewidth: 2.2, opacity: 0.95 });

    // ── i settori delle aree uguali: un ventaglio di triangoli dal Sole
    this.fanMax = 6000;
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.fanMax * 9), 3).setUsage(THREE.DynamicDrawUsage));
    fg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.fanMax * 9), 3).setUsage(THREE.DynamicDrawUsage));
    fg.setDrawRange(0, 0);
    this.fan = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    this.fan.frustumCulled = false; this.fan.userData.noAO = true; this.fan.userData.noOutline = true; this.fan.renderOrder = 3; this.fan.visible = false;
    this.group.add(this.fan);

    // ── i segni: il secondo fuoco e il centro dell'ellisse
    const dot = (c) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), new THREE.MeshBasicMaterial({ color: c })); m.userData.noAO = true; m.visible = false; this.group.add(m); return m; };
    this.focus2 = dot('#8fe0ea'); this.center = dot('#c9cfd8');

    // ── i vettori: velocità e forza di gravità
    const arrow = (c) => { const a = new Arrow(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 0.1, c, 0.02); a.traverse((o) => { o.userData.noAO = true; o.userData.noOutline = true; }); a.visible = false; this.group.add(a); return a; };
    this.arrows = { v: arrow('#5b97ff'), F: arrow('#ff6a4d') };
  }

  /** Una coda della cometa: un cono aperto, più chiaro vicino al nucleo, che si spegne verso la fine. */
  _tail(color, k) {
    const geo = new THREE.ConeGeometry(1, 1, 32, 8, true).rotateX(Math.PI).translate(0, 0.5, 0);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { color: { value: new THREE.Color(color) }, k: { value: k }, fade: { value: 1 } },
      vertexShader: 'varying float vY; varying vec3 vN, vV; void main(){ vY = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 color; uniform float k, fade; varying float vY; varying vec3 vN, vV; void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.2); float a = pow(1.0 - clamp(vY, 0.0, 1.0), 1.7) * edge * k * fade; gl_FragColor = vec4(color * a, a); }',
    }));
    m.userData.noAO = true; m.userData.noOutline = true; m.renderOrder = 5; m.visible = false; m.frustumCulled = false;
    return m;
  }

  /** Dimensione (raggio, m) e posizione di un corpo; angolo di rotazione della superficie. */
  placeBody(key, p, radius, spin) {
    const o = this.bodies[key];
    o.g.position.copy(p); o.g.scale.setScalar(radius); o.mesh.rotation.y = spin;
  }
  placeSun(radius, spin, glow = 7.5) {
    this.sunMesh.scale.setScalar(radius); this.sunMesh.rotation.y = spin;
    this.glow.scale.setScalar(radius * glow);
  }
  /** Le code della cometa: lontano dal Sole (dir) per quella di gas, un po' all'indietro per quella di polvere. */
  setTails(on, p, anti, back, len, width) {
    const t = this.bodies.halley.tails;
    t.forEach((m, i) => {
      m.visible = on && len > 1e-4;
      if (!m.visible) return;
      const d = i === 0 ? anti.clone() : anti.clone().multiplyScalar(0.8).addScaledVector(back, 0.45).normalize();
      m.position.copy(p); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      m.scale.set(width * (i ? 1.5 : 1), len * (i ? 0.75 : 1), width * (i ? 1.5 : 1));
    });
  }
  setArrow(name, on, p, dir, len, head) {
    const a = this.arrows[name];
    a.visible = on && len > 1e-4;
    if (!a.visible) return;
    a.position.copy(p); a.setDirection(dir.clone().normalize());
    a.setLength(len, Math.min(head, len * 0.4));
  }
  /** Riempie un ventaglio di triangoli: tris = [[a, b, c, color]...]. */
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

function rnd(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
/** Il nucleo della cometa: una patata irregolare, lunga il doppio che larga. */
function cometGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, r = rnd(9);
  const bumps = Array.from({ length: 7 }, () => [new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), 0.12 + r() * 0.18]);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let k = 1; for (const [d, a] of bumps) k += a * Math.max(0, v.dot(d)) ** 3 - a * 0.25;
    p.setXYZ(i, v.x * k, v.y * k * 0.55, v.z * k * 0.62);
  }
  g.computeVertexNormals();
  return g;
}
