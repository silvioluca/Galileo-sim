// textures.js — le superfici disegnate dal programma: il Sole, Mercurio, Venere, Marte, Giove, Saturno con gli
// anelli, Urano, Nettuno, Plutone, il nucleo della cometa. Solo la Terra è una fotografia (tex/).
import { canvasTexture } from '../../../shared/js/geo.js';

function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
/** Rumore a valori su una griglia periodica in x (la longitudine), sommato su più ottave (somma circa da 0 a 2). */
function fbm(w, h, oct, seed, base = 4, stretch = 1) {
  const r = rng(seed), out = new Float32Array(w * h);
  for (let o = 0; o < oct; o++) {
    const gx = base << o, gy = Math.max(2, Math.round(((base << o) >> 1) * stretch)), g = Array.from({ length: (gx + 1) * (gy + 1) }, r), amp = 0.5 ** o;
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
const mixc = (a, b, k) => { k = Math.max(0, Math.min(1, k)); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
function paint(w, h, f, post) {
  return canvasTexture(w, h, (g) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f(x, y), i = (y * w + x) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
    if (post) post(g, w, h);
  });
}
/** Fasce in latitudine: stops = [[lat, [r,g,b]]...], con il bordo delle fasce mosso dal rumore. */
function banded(w, h, stops, n, wob, x2y = 0) {
  return (x, y) => {
    const k = n[y * w + x], lat = 90 - (y / h) * 180 + (k - 0.95) * wob + x2y * Math.sin((x / w) * Math.PI * 2 * 7 + y * 0.05);
    let i = 0; while (i < stops.length - 2 && stops[i + 1][0] < lat) i++;
    const [a, ca] = stops[i], [b, cb] = stops[i + 1];
    return mixc(ca, cb, (lat - a) / (b - a));
  };
}
/** Crateri: dischi più scuri con il bordo chiaro. */
function craters(g, w, h, count, seed, dark = 'rgba(40,36,32,', rim = 'rgba(235,228,215,') {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = r() * w, y = h * (0.08 + 0.84 * r()), s = (2 + r() ** 3 * 22) * (w / 1024), sx = s / Math.max(0.25, Math.cos(((y / h) - 0.5) * Math.PI));
    g.fillStyle = `${dark}${0.18 + r() * 0.2})`; g.beginPath(); g.ellipse(x, y, sx, s, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `${rim}${0.12 + r() * 0.15})`; g.lineWidth = Math.max(1, s * 0.18); g.beginPath(); g.ellipse(x - s * 0.1, y - s * 0.1, sx, s, 0, Math.PI * 0.9, Math.PI * 1.9); g.stroke();
  }
}

export function sunTexture() {
  const w = 1024, h = 512, n = fbm(w, h, 6, 3, 24), m = fbm(w, h, 3, 9, 5);
  return paint(w, h, (x, y) => {
    const k = n[y * w + x] / 1.97, s = m[y * w + x] / 1.75;
    const c = mixc([255, 168, 60], [255, 236, 170], k * 1.15 - 0.05);
    return mixc(c, [255, 250, 225], Math.max(0, s - 0.62) * 2.2);
  });
}
export function mercuryTexture() {
  const w = 1024, h = 512, n = fbm(w, h, 6, 5, 6);
  return paint(w, h, (x, y) => { const k = n[y * w + x]; return mixc([92, 86, 80], [176, 168, 156], (k - 0.6) * 1.1); }, (g, W, H) => craters(g, W, H, 700, 4));
}
export function venusTexture() {
  const w = 1024, h = 512, n = fbm(w, h, 5, 12, 4, 0.35), m = fbm(w, h, 4, 31, 6);
  return paint(w, h, (x, y) => {
    const k = n[y * w + x], s = m[y * w + x], lat = 90 - (y / h) * 180;
    const swirl = Math.sin((x / w) * Math.PI * 2 * 3 + lat * 0.09 + k * 4);
    let c = mixc([196, 160, 96], [238, 214, 160], 0.5 + 0.28 * swirl + (s - 0.95) * 0.5);
    return mixc(c, [246, 232, 196], Math.max(0, (Math.abs(lat) - 55) / 35));
  });
}
export function marsTexture() {
  const w = 1024, h = 512, n = fbm(w, h, 6, 7, 5), m = fbm(w, h, 4, 99, 3);
  return paint(w, h, (x, y) => {
    const lat = 90 - (y / h) * 180, k = n[y * w + x], d = m[y * w + x];
    let c = mixc([196, 108, 64], [150, 82, 52], (k - 0.85) * 2.4);
    c = mixc(c, [92, 58, 44], Math.max(0, (d - 0.98) * 4) * 0.8);
    return mixc(c, [240, 236, 230], (Math.abs(lat) - (lat > 0 ? 76 : 80) + (k - 0.9) * 12) / 4);
  }, (g, W, H) => craters(g, W, H, 160, 8, 'rgba(70,40,28,', 'rgba(230,170,130,'));
}
export function jupiterTexture() {
  const w = 1024, h = 512, n = fbm(w, h, 5, 23, 6);
  const f = banded(w, h, [[-90, [170, 150, 128]], [-60, [184, 160, 134]], [-40, [214, 196, 170]], [-28, [176, 120, 86]], [-18, [226, 214, 196]], [-6, [230, 222, 206]], [6, [196, 150, 110]], [18, [160, 104, 72]], [24, [230, 216, 192]], [34, [186, 140, 104]], [46, [220, 204, 180]], [62, [178, 158, 134]], [90, [160, 146, 128]]], n, 7, 1.2);
  return paint(w, h, (x, y) => {
    let c = f(x, y);
    const dx = ((x / w) * 360 - 250) / 13, dy = (90 - (y / h) * 180 + 22) / 6, s = dx * dx + dy * dy;     // la Grande Macchia Rossa
    if (s < 1.6) c = mixc(c, [196, 96, 64], Math.max(0, 1 - s / 1.6) ** 0.6);
    return mixc(c, [255, 255, 255], (n[y * w + x] - 0.95) * 0.18);
  });
}
export function saturnTexture() {
  const w = 1024, h = 512, n = fbm(w, h, 5, 41, 6);
  const f = banded(w, h, [[-90, [150, 140, 120]], [-70, [186, 170, 136]], [-45, [214, 196, 150]], [-25, [226, 206, 156]], [-10, [236, 220, 176]], [0, [240, 226, 184]], [10, [230, 210, 160]], [22, [214, 190, 138]], [35, [226, 208, 162]], [55, [200, 184, 146]], [75, [168, 170, 160]], [90, [150, 158, 160]]], n, 4, 0.5);
  return paint(w, h, (x, y) => mixc(f(x, y), [255, 255, 255], (n[y * w + x] - 0.95) * 0.1));
}
export function uranusTexture() {
  const w = 512, h = 256, n = fbm(w, h, 4, 51, 4, 0.4);
  const f = banded(w, h, [[-90, [150, 214, 222]], [-30, [168, 222, 228]], [0, [174, 226, 232]], [30, [166, 220, 228]], [70, [190, 232, 236]], [90, [200, 236, 240]]], n, 3);
  return paint(w, h, f);
}
export function neptuneTexture() {
  const w = 512, h = 256, n = fbm(w, h, 5, 61, 5, 0.4);
  const f = banded(w, h, [[-90, [44, 70, 160]], [-50, [56, 90, 196]], [-25, [70, 110, 220]], [-12, [52, 84, 190]], [0, [66, 104, 214]], [20, [60, 96, 206]], [50, [54, 86, 190]], [90, [44, 70, 160]]], n, 8, 1.5);
  return paint(w, h, (x, y) => {
    let c = f(x, y);
    const dx = ((x / w) * 360 - 120) / 11, dy = (90 - (y / h) * 180 + 20) / 6, s = dx * dx + dy * dy;      // la Grande Macchia Scura
    if (s < 1.3) c = mixc(c, [26, 40, 110], Math.max(0, 1 - s / 1.3) ** 0.7);
    const sx = ((x / w) * 360 - 150) / 8, sy = (90 - (y / h) * 180 + 34) / 1.5, q = sx * sx + sy * sy;     // una nube chiara
    if (q < 1) c = mixc(c, [220, 232, 250], (1 - q) * 0.8);
    return c;
  });
}
export function plutoTexture() {
  const w = 512, h = 256, n = fbm(w, h, 5, 71, 5);
  return paint(w, h, (x, y) => {
    const k = n[y * w + x], lon = (x / w) * 360, lat = 90 - (y / h) * 180;
    let c = mixc([120, 86, 62], [206, 176, 146], (k - 0.7) * 1.1);
    // la regione chiara a forma di cuore (Tombaugh Regio)
    const hx = (lon - 180) / 34, hy = (lat - 10) / 26, heart = hx * hx + (hy - Math.sqrt(Math.abs(hx)) * 0.5) ** 2;
    if (heart < 1) c = mixc(c, [244, 236, 226], (1 - heart) * 1.6);
    if (lat < -40) c = mixc(c, [70, 48, 40], (-40 - lat) / 30);
    return c;
  });
}
export function cometTexture() {
  const w = 256, h = 128, n = fbm(w, h, 5, 81, 6);
  return paint(w, h, (x, y) => mixc([28, 26, 24], [80, 74, 66], (n[y * w + x] - 0.7) * 1.2));
}
/** Gli anelli di Saturno: una striscia radiale (dal bordo interno a quello esterno) con colore e trasparenza. */
export function ringTexture() {
  return canvasTexture(1024, 8, (g, w, h) => {
    const r = rng(17), img = g.createImageData(w, h);
    for (let x = 0; x < w; x++) {
      const t = x / w;                                                // 0: anello C interno, 1: bordo esterno dell'anello A
      let a = t < 0.13 ? 0.22 : t < 0.5 ? 0.82 : t < 0.56 ? 0.06 : t < 0.94 ? 0.62 : t < 0.955 ? 0.12 : 0.55;   // C, B, divisione di Cassini, A (con la divisione di Encke)
      a *= 0.8 + 0.4 * r();
      const c = t < 0.13 ? [150, 138, 120] : t < 0.5 ? [228, 212, 180] : [200, 186, 160];
      for (let y = 0; y < h; y++) { const i = (y * w + x) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = Math.round(255 * Math.min(1, a)); }
    }
    g.putImageData(img, 0, 0);
  });
}
/** Un alone radiale per il bagliore del Sole. */
export function glowTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,236,190,1)'); gr.addColorStop(0.18, 'rgba(255,214,140,0.55)'); gr.addColorStop(0.45, 'rgba(255,170,80,0.14)'); gr.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}
