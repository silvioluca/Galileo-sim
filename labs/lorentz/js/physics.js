// physics.js — la forza di Lorentz su un fascio di elettroni.
//
// Il tubo a fascio filiforme: una sfera di vetro di 16 cm con un po' d'idrogeno a bassa pressione. Il cannone in basso
// accelera gli elettroni con la tensione U: escono orizzontali con v = √(2 e U / m). Lungo il cammino urtano le molecole
// del gas, che si illuminano: il fascio si vede. Le bobine di Helmholtz (due spire di raggio R, a distanza R, con n spire
// ciascuna) fanno al centro il campo B = (4/5)^{3/2} μ0 n I / R, lungo il loro asse. La forza di Lorentz F = q v × B è
// perpendicolare alla velocità: il fascio si curva in un cerchio di raggio r = m v / (e B), e da qui e/m = 2U / (B² r²).
// Il campo vero delle bobine (integrali ellittici, non uniforme lontano dal centro) e il passo di Boris, che conserva
// esattamente il modulo della velocità, danno la traiettoria.

export const MU0 = 4e-7 * Math.PI;
export const EM = 1.75882e11;                       // e/m dell'elettrone (C/kg)
export const COIL = { R: 0.15, n: 130, Rw: 1.5 };  // raggio, spire, resistenza di una bobina (Ω)
export const TUBE = { R: 0.08, Rin: 0.0775, gunY: -0.055, marks: [0.02, 0.04, 0.06, 0.08, 0.1] };
/** Il campo al centro, per ampere (T/A). */
export const KB = Math.pow(4 / 5, 1.5) * MU0 * COIL.n / COIL.R;
export const speed = (U) => Math.sqrt(2 * EM * U);

/** K(m) ed E(m), integrali ellittici completi (m = k²), con la media aritmetico-geometrica. */
function ellipKE(m) {
  let a = 1, b = Math.sqrt(1 - m), c = Math.sqrt(m), sum = 0.5 * c * c, p = 0.5;
  for (let i = 0; i < 20 && Math.abs(c) > 1e-12; i++) { const an = (a + b) / 2, bn = Math.sqrt(a * b); c = (a - b) / 2; a = an; b = bn; p *= 2; sum += p * c * c; }
  const K = Math.PI / (2 * a);
  return [K, K * (1 - sum)];
}
/** Campo di una spira di raggio a, corrente I, nel punto a distanza rho dall'asse e z lungo l'asse: [Brho, Bz]. */
function loop(a, I, rho, z) {
  const q = (a + rho) ** 2 + z * z, d = (a - rho) ** 2 + z * z, m = (4 * a * rho) / q, [K, E] = ellipKE(Math.min(m, 0.999999));
  const k = (MU0 * I) / (2 * Math.PI * Math.sqrt(q));
  const Bz = k * (K + ((a * a - rho * rho - z * z) / d) * E);
  const Br = rho < 1e-9 ? 0 : ((k * z) / rho) * (-K + ((a * a + rho * rho + z * z) / d) * E);
  return [Br, Bz];
}
/** Il campo delle bobine (asse z, centro nell'origine) nel punto (x, y, z), con la corrente I (positiva: B verso +z). */
export function coilField(x, y, z, I, out = [0, 0, 0]) {
  const rho = Math.hypot(x, y), NI = COIL.n * I, h = COIL.R / 2;
  const [r1, z1] = loop(COIL.R, NI, rho, z - h), [r2, z2] = loop(COIL.R, NI, rho, z + h);
  const Br = r1 + r2;
  out[0] = rho > 1e-9 ? (Br * x) / rho : 0; out[1] = rho > 1e-9 ? (Br * y) / rho : 0; out[2] = z1 + z2;
  return out;
}

/**
 * La traiettoria degli elettroni, dal cannone fino al vetro o al cannone stesso. alpha: rotazione del tubo attorno
 * alla verticale (0: fascio perpendicolare al campo). Coordinate dal centro della sfera, nel mondo.
 * Ritorna { pts: [x,y,z,...], s: lunghezze, end: 'glass'|'gun'|'long', D: diametro letto sui segni (m) o null }.
 */
export function trajectory(U, I, alpha) {
  const v = speed(U), ca = Math.cos(alpha), sa = Math.sin(alpha);
  const toW = (x, y, z) => [x * ca + z * sa, y, -x * sa + z * ca];
  const toL = (x, y, z) => [x * ca - z * sa, y, x * sa + z * ca];
  let [px, py, pz] = toW(0, TUBE.gunY, 0), [vx, vy, vz] = toW(v, 0, 0);
  const ds = 0.0006, dt = ds / v, qm = -EM, B = [0, 0, 0];
  const pts = [px, py, pz], s = [0];
  let end = 'long', D = null, lastLx = 0, lastLy = TUBE.gunY, lastLz = 0;
  for (let i = 1; i < 4000; i++) {
    coilField(px, py, pz, I, B);
    // Boris: rotazione della velocità attorno a B, di un angolo esatto
    const tx = (qm * B[0] * dt) / 2, ty = (qm * B[1] * dt) / 2, tz = (qm * B[2] * dt) / 2, t2 = tx * tx + ty * ty + tz * tz;
    const ux = vx + (vy * tz - vz * ty), uy = vy + (vz * tx - vx * tz), uz = vz + (vx * ty - vy * tx), f = 2 / (1 + t2);
    vx += f * (uy * tz - uz * ty); vy += f * (uz * tx - ux * tz); vz += f * (ux * ty - uy * tx);
    px += vx * dt; py += vy * dt; pz += vz * dt;
    const r = Math.hypot(px, py, pz);
    if (r > TUBE.Rin) { const k = TUBE.Rin / r; pts.push(px * k, py * k, pz * k); s.push(i * ds); end = 'glass'; break; }
    pts.push(px, py, pz); s.push(i * ds);
    const [lx, ly, lz] = toL(px, py, pz);
    // il cannone: un cilindro lungo x dietro l'uscita
    if (i > 30 && lx > -0.036 && lx < -0.001 && Math.hypot(ly - TUBE.gunY, lz) < 0.0075) { end = 'gun'; break; }
    // il diametro: dove il fascio ripassa sopra l'uscita (x locale da + a −), vicino al piano dei segni
    if (D === null && i > 30 && lastLx > 0 && lx <= 0 && ly > TUBE.gunY + 0.005) {
      const k = lastLx / (lastLx - lx), yc = lastLy + (ly - lastLy) * k, zc = lastLz + (lz - lastLz) * k;
      if (Math.abs(zc) < 0.004) D = yc - TUBE.gunY;
    }
    lastLx = lx; lastLy = ly; lastLz = lz;
    if (i * ds > 1.2) break;
  }
  return { pts, s, end, D };
}
/** Il diametro per un campo uniforme uguale a quello al centro. */
export const idealD = (U, I) => (I > 0 ? (2 * speed(U)) / (EM * KB * I) : Infinity);
/** La corrente che porta il fascio esattamente sul segno D (bisezione con il campo vero). */
export function currentFor(U, D) {
  let lo = 0.2, hi = 6;
  for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2, t = trajectory(U, mid, 0); if (t.D !== null && t.D < D) hi = mid; else lo = mid; }
  return (lo + hi) / 2;
}
