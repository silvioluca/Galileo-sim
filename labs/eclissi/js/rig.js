// rig.js — la scena. Due assetti:
//  · le eclissi: la Terra (raggio 0,5 m) sospesa sopra il pavimento e la Luna alla sua distanza vera, 30 m più in là,
//    nel riferimento dell'eclittica (orizzontale). L'ombra non è una mappa d'ombra: per ogni punto della Terra
//    (e della Luna) lo shader calcola quanta parte del disco del Sole resta scoperta. Più i coni d'ombra e di
//    penombra, il percorso dell'ombra sul globo, l'orbita della Luna, il luogo dell'osservatore.
//  · lo schema delle stagioni delle eclissi: il Sole al centro, la Terra sulla sua orbita, la Luna con l'orbita
//    inclinata e la linea dei nodi. Qui le distanze e le grandezze non sono in scala.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { SegBuffer } from '../../../shared/js/lines.js';
import { R_E, R_M } from './ephem.js';
import { sunTexture, glowTexture } from './textures.js';

export const RS = 0.5;                                  // raggio della Terra nella scena (m)
export const CENTER = new THREE.Vector3(0, 4.2, 0);     // centro della Terra
export const K = RS / R_E;                              // metri della scena per km
export const RMS = R_M * K;                             // raggio della Luna nella scena
/** Dall'eclittica (km, Terra al centro) alla scena: x → x, y → −z, z → alto. */
export const toScene = (v, out = new THREE.Vector3()) => out.set(CENTER.x + v[0] * K, CENTER.y + v[2] * K, CENTER.z - v[1] * K);
export const dirScene = (v, out = new THREE.Vector3()) => out.set(v[0], v[2], -v[1]).normalize();

// lo schema
export const SC = new THREE.Vector3(0, 3.0, 0);         // il Sole
export const ORB_E = 2.6;                               // raggio dell'orbita della Terra (m)
export const ORB_M = 0.5;                               // raggio medio dell'orbita della Luna (m)
export const SIZE = { sun: 0.3, earth: 0.09, moon: 0.032 };

const TEX = './tex/';

// ── l'eclissi nello shader: la frazione del disco del Sole lasciata scoperta da un corpo che fa ombra
const ECL_GLSL = `
uniform vec3 eclSun; uniform float eclSunR; uniform vec3 eclOcc; uniform float eclOccR; uniform float eclOn; uniform vec3 eclRed;
varying vec3 vEclW;
// Tutto in unità del raggio apparente del Sole: gli angoli veri sono di pochi millesimi di radiante e i loro
// quadrati, su alcune schede grafiche, finirebbero sotto la precisione dei calcoli.
vec3 eclLight(vec3 c) {
  if (eclOn < 0.5) return c;
  vec3 o = eclOcc - vEclW; float dl = length(o); vec3 od = o / dl;
  float cs = dot(od, eclSun);
  float R = asin(min(1.0, eclOccR / dl)) / eclSunR;                 // raggio del disco che copre
  float X = atan(length(cross(od, eclSun)), cs) / eclSunR;           // distanza fra i centri
  // la parte del disco del Sole coperta: due cerchi che si sovrappongono
  float x = clamp(X, abs(1.0 - R) + 1e-4, 1.0 + R);
  float a = acos(clamp((x * x + 1.0 - R * R) / (2.0 * x), -1.0, 1.0));
  float b = acos(clamp((x * x + R * R - 1.0) / (2.0 * x * R), -1.0, 1.0));
  float k = sqrt(max(0.0, (-x + 1.0 + R) * (x + 1.0 - R) * (x - 1.0 + R) * (x + 1.0 + R)));
  float lens = (a + R * R * b - 0.5 * k) / 3.14159265;
  float cover = X <= abs(1.0 - R) ? min(1.0, R * R) : (X >= 1.0 + R ? 0.0 : lens);   // tutto dentro: totale o anulare
  float v = cs > 0.0 ? clamp(1.0 - cover, 0.0, 1.0) : 1.0;
  // nell'ombra della Terra arriva solo la luce rossa piegata dall'atmosfera (tramonti e albe di tutto il pianeta)
  // la penombra più scura del vero, perché a occhio si veda dove arriva
  float w = pow(v, 3.5);
  return c * w + c * eclRed * smoothstep(0.35, 1.0, 1.0 - v);
}
`;
function patchEclipse(mat, U, tag) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEclW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvEclW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${ECL_GLSL}`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color = eclLight( directLight.color );'));
  };
  mat.customProgramCacheKey = () => `eclipse-${tag}`;
}
const eclUniforms = (red) => ({
  eclSun: { value: new THREE.Vector3(1, 0, 0) }, eclSunR: { value: 0.00465 }, eclOcc: { value: new THREE.Vector3() },
  eclOccR: { value: 0.1 }, eclOn: { value: 1 }, eclRed: { value: new THREE.Color(red) },
});

const sunShader = (gain) => new THREE.ShaderMaterial({
  uniforms: { map: { value: sunTexture() }, gain: { value: gain } }, fog: false,
  vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform sampler2D map; uniform float gain; varying vec2 vUv; varying vec3 vN, vV; void main(){ float mu = max(dot(normalize(vN), normalize(vV)), 0.0); vec3 c = texture2D(map, vUv).rgb * (0.42 + 0.58 * pow(mu, 0.5)) * gain; gl_FragColor = vec4(c, 1.0); }',
});
function rnd(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

export class Rig {
  constructor(renderer) {
    this.group = new THREE.Group();
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const loader = new THREE.TextureLoader();
    const load = (f, srgb = true) => new Promise((res) => loader.load(TEX + f, (t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; res(t); }, undefined, () => res(null)));
    const noAO = (o) => { o.traverse((q) => { q.userData.noAO = true; }); return o; };

    // ═════════════════ le eclissi ═════════════════
    this.ecl = new THREE.Group(); this.group.add(this.ecl);

    // la Terra: inclinata (asse del mondo) e che ruota (tempo siderale)
    this.earth = new THREE.Group(); this.earth.position.copy(CENTER); this.ecl.add(this.earth);
    this.spin = new THREE.Group(); this.earth.add(this.spin);
    this.uEarth = eclUniforms('#000000'); this.uMoon = eclUniforms('#c2482a');
    this.globeMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, metalness: 0 });
    patchEclipse(this.globeMat, this.uEarth, 'earth');
    this.globe = new THREE.Mesh(new THREE.SphereGeometry(RS, 192, 96), this.globeMat);
    this.spin.add(this.globe);
    this.cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, roughness: 1, depthWrite: false });
    patchEclipse(this.cloudMat, this.uEarth, 'clouds');
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(RS * 1.006, 128, 64), this.cloudMat);
    this.clouds.visible = false; this.clouds.userData.noOutline = true;
    this.spin.add(this.clouds);
    this.halo = new THREE.Mesh(new THREE.SphereGeometry(RS * 1.018, 96, 48), new THREE.ShaderMaterial({
      // l'atmosfera: azzurra dal lato del giorno, arancione lungo il confine fra giorno e notte; controluce, dall'ombra, un anello rosso
      transparent: true, depthWrite: false,
      uniforms: { tint: { value: new THREE.Color('#6fa6ff') }, dusk: { value: new THREE.Color('#ff6a2e') }, power: { value: 0.7 }, sun: { value: new THREE.Vector3(1, 0, 0) } },
      vertexShader: 'varying vec3 vN, vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec3 tint, dusk, sun; uniform float power; varying vec3 vN, vW;
        void main(){
          vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
          float f = 1.0 - max(dot(n, v), 0.0), rim = pow(f, 3.2);
          float nl = dot(n, sun), day = smoothstep(-0.12, 0.35, nl);
          float band = exp(-pow(nl / 0.2, 2.0)), back = smoothstep(0.55, 0.995, dot(-v, sun));
          vec3 c = tint * day + dusk * band * (0.3 + 2.4 * back);
          float a = power * rim * max(day, band * (0.35 + 1.65 * back));
          gl_FragColor = vec4(c / max(1.0, max(c.r, max(c.g, c.b))), min(1.0, a));
        }`,
    }));
    this.halo.renderOrder = 2; this.halo.userData.noOutline = true;
    this.earth.add(this.halo);

    // il luogo dell'osservatore: uno spillo sulla superficie
    this.pin = new THREE.Group(); this.spin.add(this.pin);
    const pinMat = new THREE.MeshBasicMaterial({ color: '#ffd24a' });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 20, 12), pinMat); head.position.y = 0.016;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0011, 0.0011, 0.016, 8).translate(0, 0.008, 0), pinMat);
    this.pin.add(head, stem);
    this.pinHead = head;

    // la Luna, con la faccia visibile rivolta verso la Terra
    this.moonMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.97, metalness: 0 });
    patchEclipse(this.moonMat, this.uMoon, 'moon');
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(RMS, 96, 48), this.moonMat);
    this.ecl.add(this.moon);

    this.ready = Promise.all([load('earth_atmos_2048.jpg'), load('earth_normal_2048.jpg', false), load('earth_specular_2048.jpg', false), load('earth_clouds_1024.png'), load('moon_1024.jpg')]).then(([map, normal, spec, clouds, moon]) => {
      const m = this.globeMat;
      m.map = map; m.normalMap = normal; m.normalScale.setScalar(0.9);
      if (spec) {
        // il mare liscio e lucido, la terra opaca
        const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
        const g = c.getContext('2d'); g.drawImage(spec.image, 0, 0, 1024, 512);
        const img = g.getImageData(0, 0, 1024, 512), d = img.data;
        for (let i = 0; i < d.length; i += 4) { const v = Math.round(255 * (0.93 - 0.5 * (d[i] / 255))); d[i] = d[i + 1] = d[i + 2] = v; }
        g.putImageData(img, 0, 0);
        m.roughnessMap = new THREE.CanvasTexture(c); m.roughness = 1;
      }
      m.needsUpdate = true;
      if (clouds) { this.cloudMat.map = clouds; this.cloudMat.needsUpdate = true; this.clouds.visible = this.cloudsOn !== false; this.hasClouds = true; }
      if (moon) { this.moonMat.map = moon; this.moonMat.needsUpdate = true; this.sMoonMat.map = moon; this.sMoonMat.needsUpdate = true; }
      this.sEarthMat.map = map; this.sEarthMat.needsUpdate = true;
    });

    // il Sole visto da lontano: grande quanto appare davvero (mezzo grado), lo mette main.js lontano dalla telecamera
    this.sun = new THREE.Group(); this.group.add(this.sun);
    this.sunBall = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), sunShader(1.8));
    this.sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    this.sunGlow.scale.setScalar(9); this.sunGlow.renderOrder = 6;
    this.sun.add(this.sunBall, this.sunGlow);

    // le stelle: una sfera attorno alla telecamera, solo sopra l'orizzonte
    const n = 2200, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), r = rnd(17);
    for (let i = 0; i < n; i++) {
      const u = r(), th = r() * Math.PI * 2, y = 0.03 + 0.97 * u ** 0.8, s = Math.sqrt(1 - y * y), R = 420;
      pos[i * 3] = Math.cos(th) * s * R; pos[i * 3 + 1] = y * R; pos[i * 3 + 2] = Math.sin(th) * s * R;
      const k = 0.22 + r() ** 3 * 0.78, t = r();
      col[i * 3] = k * (t > 0.8 ? 1 : 0.86); col[i * 3 + 1] = k * 0.9; col[i * 3 + 2] = k * (t < 0.3 ? 1 : 0.86);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false }));
    this.stars.renderOrder = -9; this.stars.frustumCulled = false;
    this.group.add(this.stars);

    // le linee
    const mk = (cap, opts, parent = this.ecl) => {
      const buf = new SegBuffer(cap), l = new LineSegments2(buf.geometry(), new LineMaterial({ vertexColors: true, transparent: true, depthWrite: false, worldUnits: false, ...opts }));
      l.frustumCulled = false; l.renderOrder = 4; parent.add(l);
      return { buf, line: l };
    };
    this.cones = mk(400, { linewidth: 1.6, opacity: 0.85 });
    this.rays = mk(64, { linewidth: 1.4, opacity: 0.55, dashed: true, dashSize: 1, gapSize: 0.8 });
    this.orbit = mk(800, { linewidth: 1.5, opacity: 0.7 });
    this.eclip = mk(400, { linewidth: 1.2, opacity: 0.4, dashed: true, dashSize: 1, gapSize: 1 });
    this.path = mk(4000, { linewidth: 2.4, opacity: 0.95 }, this.spin);
    this.path.line.renderOrder = 5;

    // ═════════════════ lo schema delle stagioni delle eclissi ═════════════════
    this.sch = new THREE.Group(); this.sch.visible = false; this.group.add(this.sch);
    const sSun = new THREE.Mesh(new THREE.SphereGeometry(SIZE.sun, 64, 32), sunShader(1.7)); sSun.position.copy(SC);
    const sGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    sGlow.scale.setScalar(SIZE.sun * 7); sGlow.position.copy(SC); sGlow.renderOrder = 6;
    this.sLight = new THREE.PointLight('#fff4e6', 3.2, 0, 0); this.sLight.position.copy(SC);
    this.sch.add(sSun, sGlow, this.sLight);
    this.sEarth = new THREE.Group(); this.sch.add(this.sEarth);
    this.sSpin = new THREE.Group(); this.sEarth.add(this.sSpin);
    this.sEarthMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
    this.sSpin.add(new THREE.Mesh(new THREE.SphereGeometry(SIZE.earth, 64, 32), this.sEarthMat));
    this.sMoonMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.97 });
    this.sMoon = new THREE.Mesh(new THREE.SphereGeometry(SIZE.moon, 48, 24), this.sMoonMat);
    this.sch.add(this.sMoon);
    // il piano dell'eclittica e quello dell'orbita della Luna: due veli trasparenti
    const veil = (rad, color, op) => { const m = new THREE.Mesh(new THREE.CircleGeometry(rad, 128).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false })); m.renderOrder = 1; return m; };
    this.eclPlane = veil(ORB_E + 0.55, '#8fb3ff', 0.05); this.eclPlane.position.copy(SC); this.sch.add(this.eclPlane);
    this.moonPlane = veil(ORB_M, '#c7d3e6', 0.1); this.sch.add(this.moonPlane);
    this.sLines = mk(3000, { linewidth: 1.6, opacity: 0.85 }, this.sch);
    this.sDash = mk(1200, { linewidth: 1.3, opacity: 0.6, dashed: true, dashSize: 1, gapSize: 0.8 }, this.sch);
    this.sArcs = mk(600, { linewidth: 5, opacity: 0.55 }, this.sch);
    // i segni delle eclissi sull'orbita della Terra
    this.marks = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 32);
    this.marks.count = 0; this.marks.frustumCulled = false;
    this.sch.add(this.marks);

    noAO(this.group);
    this.pin.traverse((o) => { o.userData.noOutline = true; });
  }

  /** Quale assetto: 'ecl' (le eclissi) o 'sch' (lo schema). */
  setMode(m) { this.ecl.visible = m === 'ecl'; this.sun.visible = m === 'ecl'; this.sch.visible = m === 'sch'; }
  setClouds(on) { this.cloudsOn = on; this.clouds.visible = on && !!this.hasClouds; }

  /**
   * L'assetto delle eclissi a un istante: sunDir (versore della scena verso il Sole), sunR (raggio apparente, rad),
   * moonPos (scena), eps (obliquità) e gst (tempo siderale), in radianti.
   */
  place(sunDir, sunR, moonPos, eps, gst) {
    this.earth.rotation.set(-eps, 0, 0);
    this.spin.rotation.y = gst;
    this.clouds.rotation.y = 0.0;
    this.moon.position.copy(moonPos);
    // la Luna mostra sempre la stessa faccia: +x locale verso la Terra, +y verso il nord dell'eclittica
    const x = CENTER.clone().sub(moonPos).normalize(), y = new THREE.Vector3(0, 1, 0).addScaledVector(x, -x.y).normalize(), z = new THREE.Vector3().crossVectors(x, y);
    this.moon.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    // le ombre: sulla Terra fa ombra la Luna, sulla Luna la Terra (più grande dell'1 % per l'atmosfera)
    for (const u of [this.uEarth, this.uMoon]) { u.eclSun.value.copy(sunDir); u.eclSunR.value = sunR; }
    this.halo.material.uniforms.sun.value.copy(sunDir);
    this.uEarth.eclOcc.value.copy(moonPos); this.uEarth.eclOccR.value = RMS;
    this.uMoon.eclOcc.value.copy(CENTER); this.uMoon.eclOccR.value = RS * 1.01;
  }
  /** Lo spillo dell'osservatore (gradi). */
  setPin(on, lat, lon) {
    this.pin.visible = on;
    if (!on) return;
    const p = latLonLocal(lat, lon, RS);
    this.pin.position.copy(p);
    this.pin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize());
  }
  /** Il Sole lontano: a una distanza D dalla telecamera, con il raggio apparente vero. */
  placeSun(camPos, sunDir, sunR, D = 360) {
    this.sun.position.copy(camPos).addScaledVector(sunDir, D);
    const r = D * Math.tan(sunR);
    this.sunBall.scale.setScalar(r);
    this.sunGlow.scale.setScalar(r * 16);
  }
  setMarks(list) {
    const m = new THREE.Matrix4(), c = new THREE.Color();
    list.slice(0, 32).forEach((q, i) => { m.makeScale(q.r, q.r, q.r).setPosition(q.p); this.marks.setMatrixAt(i, m); this.marks.setColorAt(i, c.set(q.color)); });
    this.marks.count = Math.min(32, list.length);
    this.marks.instanceMatrix.needsUpdate = true;
    if (this.marks.instanceColor) this.marks.instanceColor.needsUpdate = true;
  }
}

/** Un punto della superficie nel riferimento del globo che ruota: longitudine λ verso (cos λ, 0, −sin λ). */
export function latLonLocal(lat, lon, r, out = new THREE.Vector3()) {
  const a = (lat * Math.PI) / 180, b = (lon * Math.PI) / 180;
  return out.set(r * Math.cos(a) * Math.cos(b), r * Math.sin(a), -r * Math.cos(a) * Math.sin(b));
}
