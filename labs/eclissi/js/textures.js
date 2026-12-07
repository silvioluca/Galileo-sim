// textures.js — le immagini disegnate dal programma: la superficie del Sole e il suo alone.
// La Terra e la Luna sono fotografie (tex/).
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
export function sunTexture() {
  const w = 1024, h = 512, n = fbm(w, h, 6, 3, 24), m = fbm(w, h, 3, 9, 5);
  return paint(w, h, (x, y) => {
    const k = n[y * w + x] / 1.97, s = m[y * w + x] / 1.75;
    const c = mixc([255, 168, 60], [255, 236, 170], k * 1.15 - 0.05);
    return mixc(c, [255, 250, 225], Math.max(0, s - 0.62) * 2.2);
  });
}
export function glowTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,236,190,1)'); gr.addColorStop(0.18, 'rgba(255,214,140,0.55)'); gr.addColorStop(0.45, 'rgba(255,170,80,0.14)'); gr.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}
