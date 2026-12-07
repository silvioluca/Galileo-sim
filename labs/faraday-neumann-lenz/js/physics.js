// physics.js — la legge di Faraday-Neumann-Lenz: ε = −dΦ/dt.
//
// Tre esperienze.
// 1. Un magnete cilindrico entra ed esce da una bobina collegata a un galvanometro a zero centrale. Il magnete è un
//    cilindro magnetizzato in modo uniforme, cioè una corrente superficiale M attorno al suo fianco: il flusso in ogni
//    spira della bobina è la somma delle mutue induttanze fra spire coassiali (integrali ellittici). Il flusso
//    concatenato Λ(d) dipende dalla posizione relativa d del magnete; ε = −dΛ/dt = −Λ'(d) · ḋ.
// 2. Una bobina rettangolare gira in un campo uniforme fra due poli: Φ = N B S cos θ, ε = N B S ω sin θ; con il
//    commutatore la tensione raccolta dalle spazzole è |ε|.
// 3. Un magnete al neodimio cade in un tubo di rame, d'alluminio o di plexiglas. Ogni anello del tubo vede cambiare il
//    flusso e vi circola una corrente che dissipa energia: la forza frenante è k v, con k = σ w / (2π a) ∫ (dΦ/dz)² dz
//    lungo il tubo (parete sottile, w ≪ a). Il magnete raggiunge presto la velocità limite v = m g / k.

export const MU0 = 4e-7 * Math.PI;
export const G = 9.81;

/** K(m) ed E(m), integrali ellittici completi (m = k²), con la media aritmetico-geometrica. */
function ellipKE(m) {
  let a = 1, b = Math.sqrt(1 - m), c = Math.sqrt(m), sum = 0.5 * c * c, p = 0.5;
  for (let i = 0; i < 20 && Math.abs(c) > 1e-12; i++) { const an = (a + b) / 2, bn = Math.sqrt(a * b); c = (a - b) / 2; a = an; b = bn; p *= 2; sum += p * c * c; }
  const K = Math.PI / (2 * a);
  return [K, K * (1 - sum)];
}
/** Mutua induttanza fra due spire coassiali di raggi a e b, a distanza d lungo l'asse (H). */
export function mutual(a, b, d) {
  const k2 = Math.min((4 * a * b) / ((a + b) ** 2 + d * d), 0.999999), k = Math.sqrt(k2), [K, E] = ellipKE(k2);
  return MU0 * Math.sqrt(a * b) * ((2 / k - k) * K - (2 / k) * E);
}
/** Flusso nella spira coassiale di raggio a, a distanza z dal centro di un magnete cilindrico { b, L, M } (Wb). */
export function magnetFlux(a, z, mag, n = 48) {
  const h = mag.L / n;
  let s = 0;
  for (let i = 0; i <= n; i++) { const w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2; s += w * mutual(a, mag.b, z - (-mag.L / 2 + i * h)); }
  return (mag.M * s * h) / 3;
}

// ───────────────────────── 1. il magnete e la bobina ─────────────────────────
/** Magnete cilindrico d'alnico: lungo 10 cm, diametro 18 mm, metà rossa (nord) e metà blu (sud). */
export const BAR = { L: 0.1, b: 0.009, M: 5.2e5 };
/** Il rocchetto: foro di 37 mm, avvolgimento lungo 6 cm; per ogni numero di spire il raggio esterno e la resistenza. */
export const BOBBIN = { a0: 0.0185, Lw: 0.06 };
export const COILS = { 300: { a1: 0.0225, R: 1.2 }, 600: { a1: 0.0265, R: 2.8 }, 1200: { a1: 0.0335, R: 7.6 } };
/** Galvanometro a zero centrale: resistenza interna, periodo proprio e smorzamento dell'ago. */
export const GALVO = { Rg: 1000, T0: 0.6, zeta: 0.85 };
export const D_MIN = -0.3, D_MAX = 0.17;   // la posizione del magnete rispetto al centro della bobina (m)

/** Il flusso concatenato con la bobina, tabulato in funzione della posizione relativa d (magnete − bobina). */
export class Linkage {
  constructor(N) {
    const c = COILS[N], nr = 4, nz = 24, step = 0.0005, U = 0.7;
    // il flusso di una spira di raggio a, in funzione della distanza dal magnete
    const nu = Math.round((2 * U) / step) + 1, phi = [];
    for (let r = 0; r < nr; r++) {
      const a = BOBBIN.a0 + ((r + 0.5) / nr) * (c.a1 - BOBBIN.a0), row = new Float64Array(nu);
      for (let i = 0; i < nu; i++) row[i] = magnetFlux(a, -U + i * step, BAR);
      phi.push(row);
    }
    const at = (row, u) => { const x = (u + U) / step, i = Math.max(0, Math.min(nu - 2, Math.floor(x))), f = x - i; return row[i] + (row[i + 1] - row[i]) * f; };
    this.step = 0.001; this.d0 = -0.5; this.n = 1001; this.N = N; this.R = c.R;
    this.lam = new Float64Array(this.n);
    for (let i = 0; i < this.n; i++) {
      const d = this.d0 + i * this.step;
      let s = 0;
      for (let r = 0; r < nr; r++) for (let j = 0; j < nz; j++) s += at(phi[r], -BOBBIN.Lw / 2 + ((j + 0.5) / nz) * BOBBIN.Lw - d);
      this.lam[i] = (N * s) / (nr * nz);
    }
  }
  /** [Λ, dΛ/dd] con il magnete col nord verso la bobina (verso +x). */
  at(d) {
    const x = (d - this.d0) / this.step, i = Math.max(0, Math.min(this.n - 2, Math.floor(x))), f = Math.max(0, Math.min(1, x - i));
    const L = this.lam, i0 = Math.max(0, i - 1), i3 = Math.min(this.n - 1, i + 2);
    const g1 = (L[i + 1] - L[i0]) / ((i + 1 - i0) * this.step), g2 = (L[i3] - L[i]) / ((i3 - i) * this.step);
    return [L[i] + (L[i + 1] - L[i]) * f, g1 + (g2 - g1) * f];
  }
}

/** L'ago del galvanometro: frazione del fondo scala, oscillatore smorzato con i fermi a ±1,1. */
export class Needle {
  constructor() { this.x = 0; this.w = 0; }
  step(dt, target) {
    const w0 = (2 * Math.PI) / GALVO.T0, n = Math.max(1, Math.ceil(dt / 0.002)), h = dt / n;
    for (let k = 0; k < n; k++) {
      this.w += (w0 * w0 * (target - this.x) - 2 * GALVO.zeta * w0 * this.w) * h; this.x += this.w * h;
      if (this.x > 1.1) { this.x = 1.1; this.w = Math.min(0, this.w); } else if (this.x < -1.1) { this.x = -1.1; this.w = Math.max(0, this.w); }
    }
  }
}

// ───────────────────────── 2. la spira che gira ─────────────────────────
/** Campo fra le espansioni polari (supposto uniforme), lati della bobina, resistenza per numero di spire. */
export const GEN = { B: 0.08, w: 0.05, l: 0.07, R: { 50: 0.7, 100: 1.4, 200: 3.1 } };
export const genArea = () => GEN.w * GEN.l;

// ───────────────────────── 3. il magnete nel tubo ─────────────────────────
/** Tubi lunghi 50 cm, foro di 13 mm, parete di 1,5 mm (a: raggio medio della parete). */
export const DROP = {
  L: 0.5, a: 0.00725, rin: 0.0065, w: 0.0015,
  tubes: [{ id: 'cu', name: 'Rame', sigma: 5.8e7 }, { id: 'al', name: 'Alluminio', sigma: 3.5e7 }, { id: 'pmma', name: 'Plexiglas', sigma: 0 }],
};
/** Magnete al neodimio N40, diametro e altezza 12 mm, 10,2 g; il cilindro d'acciaio è uguale ma non magnetizzato. */
export const NEO = { b: 0.006, L: 0.012, M: 1.25 / MU0, m: 0.0102 };
export const STEEL_M = 0.0104;

/** Il coefficiente di frenatura k (N·s/m) per σ = 1, in funzione della posizione del magnete lungo il tubo. */
export class Braking {
  constructor() {
    const U = 0.25, step = 0.0002, n = Math.round((2 * U) / step) + 1, phi = new Float64Array(n);
    for (let i = 0; i < n; i++) phi[i] = magnetFlux(DROP.a, -U + i * step, NEO, 32);
    // C(u) = ∫ (dΦ/dz)² dz da −U a u
    const C = new Float64Array(n); let peak = 0, uPeak = 0;
    for (let i = 1; i < n - 1; i++) {
      const g = (phi[i + 1] - phi[i - 1]) / (2 * step);
      C[i] = C[i - 1] + g * g * step;
      if (g > peak) { peak = g; uPeak = -U + i * step; }
    }
    C[n - 1] = C[n - 2];
    this.U = U; this.step = step; this.n = n; this.C = C; this.phi = phi;
    this.uPeak = Math.abs(uPeak);                         // dove cambia più in fretta il flusso: lì gira la corrente
    this.k1 = (DROP.w / (2 * Math.PI * DROP.a)) * C[n - 1];  // tubo infinito, per σ = 1
  }
  _C(u) { const x = (u + this.U) / this.step; if (x <= 0) return 0; if (x >= this.n - 1) return this.C[this.n - 1]; const i = Math.floor(x); return this.C[i] + (this.C[i + 1] - this.C[i]) * (x - i); }
  /** k / σ con il centro del magnete a quota z (0: bocca superiore, −L: uscita in basso). */
  k(z) { return (DROP.w / (2 * Math.PI * DROP.a)) * (this._C(0 - z) - this._C(-DROP.L - z)); }
  /** dΦ/dz in un anello a distanza u dal magnete (per disegnare le correnti indotte). */
  dphi(u) { const x = (u + this.U) / this.step; if (x <= 1 || x >= this.n - 2) return 0; const i = Math.floor(x); return (this.phi[i + 1] - this.phi[i - 1]) / (2 * this.step); }
}

/** La caduta in un tubo: z del centro del magnete (0 alla bocca), v verso il basso. */
export class Faller {
  constructor(brake, sigma, magnetic) { this.brake = brake; this.sigma = magnetic ? sigma : 0; this.m = magnetic ? NEO.m : STEEL_M; this.reset(); }
  reset() { this.z = NEO.L / 2 + 0.004; this.v = 0; this.t = 0; this.out = null; this.done = false; this.F = 0; }
  step(dt, floorZ) {
    if (this.done) return;
    const n = Math.max(1, Math.ceil(dt / 0.002)), h = dt / n;
    for (let s = 0; s < n && !this.done; s++) {
      const k = this.sigma * this.brake.k(this.z);
      // velocità limite e tempo caratteristico: per k costante la soluzione esatta del passo
      if (k > 1e-9) { const vt = (this.m * G) / k, e = Math.exp((-k * h) / this.m); this.z -= vt * h + (this.v - vt) * (this.m / k) * (1 - e); this.v = vt + (this.v - vt) * e; } else { this.z -= this.v * h + 0.5 * G * h * h; this.v += G * h; }
      this.F = k * this.v; this.t += h;
      if (this.out === null && this.z < -DROP.L - NEO.L / 2) this.out = this.t;
      if (this.z <= floorZ) { this.z = floorZ; this.v = 0; this.F = 0; this.done = true; }
    }
  }
}
