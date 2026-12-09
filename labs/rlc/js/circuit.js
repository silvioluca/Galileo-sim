// circuit.js — la fisica del circuito RLC in serie, istante per istante.
//
// Il generatore di funzioni (uscita di potenza, 1,5 Ω) alimenta la serie: la bobina (con la sua resistenza di filo e,
// se c'è il nucleo di ferro, le perdite del ferro), il condensatore a film, il resistore (o una lampadina). Il circuito
// segue l'equazione L di/dt + R i + q/C = e(t), integrata con Runge–Kutta a passi piccoli: così compaiono da soli il
// transitorio all'accensione, la risonanza, le oscillazioni smorzate dopo ogni salto dell'onda quadra.
// L'oscilloscopio guarda la tensione del generatore (CH1) e quella sul resistore (CH2, proporzionale alla corrente),
// con la massa in comune; il multimetro si sposta sui morsetti del pezzo da misurare.

export const SHAPES = ['dc', 'sine', 'square', 'tri'];
export const RMS_K = { dc: 0, sine: Math.SQRT1_2, square: 1, tri: 1 / Math.sqrt(3) };
export function shapeAt(shape, x) {
  const u = x - Math.floor(x);
  if (shape === 'sine') return Math.sin(2 * Math.PI * u);
  if (shape === 'square') return u < 0.5 ? 1 : -1;
  if (shape === 'tri') return u < 0.25 ? 4 * u : u < 0.75 ? 2 - 4 * u : 4 * u - 4;
  return 0;
}
/** La tensione a vuoto del generatore. s: { shape, Vdc, A, f } */
export const emf = (s, t) => (s.shape === 'dc' ? s.Vdc : s.A * shapeAt(s.shape, s.f * t));

export const R_OUT = 1.5, R_WIRE = 0.2;
export const F_MIN = 10, F_MAX = 10000;
/** Le bobine da scuola: spire, induttanza in aria, resistenza del filo. Con il nucleo diritto di ferro lamellare L cresce. */
export const COILS = {
  300: { N: 300, L: 2.2e-3, R: 0.6, r: 0.0125 },
  600: { N: 600, L: 9.0e-3, R: 2.5, r: 0.0148 },
  1200: { N: 1200, L: 36e-3, R: 9.5, r: 0.0172 },
};
export const CORE = { k: 3.6, tanD: 0.025 };
export const C_VALUES = [0.47, 1, 2.2, 4.7, 10];
export const R_VALUES = [10, 22, 47, 100, 220, 470];
export const LAMP = { Vn: 6, Pn: 0.6, Tn: 2600, T0: 293, alpha: 1.2, Cth: 3.6e-5 };
LAMP.Rn = (LAMP.Vn * LAMP.Vn) / LAMP.Pn;                       // 60 Ω da accesa
export const lampR = (T) => LAMP.Rn * (Math.max(LAMP.T0, T) / LAMP.Tn) ** LAMP.alpha;
const lampLoss = (T) => (LAMP.Pn * (T ** 4 - LAMP.T0 ** 4)) / (LAMP.Tn ** 4 - LAMP.T0 ** 4);
export const lampGlow = (T) => Math.max(0, Math.min(1.6, (T - 900) / (LAMP.Tn - 900))) ** 3;

/** I pezzi veri: il condensatore a film ha una tolleranza del 5 %, la bobina del 3 %. */
let serial = 0;
const rand = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export function newCap(C) { const id = ++serial; return { C: C * 1e-6 * (1 + (rand(id * 1.3) - 0.5) * 0.08), nom: C }; }
export function newCoil(n) { const id = ++serial; const c = COILS[n]; return { ...c, Lt: c.L * (1 + (rand(id * 2.1) - 0.5) * 0.05) }; }

/**
 * I valori nominali (quelli del quaderno), per un circuito { n, core, C (µF), R (Ω o 'lamp') } alla frequenza f.
 * Restituisce L, C, la resistenza totale, f₀, Q, e le impedenze.
 */
export function nominal(p, f, Rlamp = LAMP.Rn) {
  const co = COILS[p.n], L = co.L * (p.core ? CORE.k : 1), C = p.C * 1e-6;
  const w = 2 * Math.PI * f, XL = w * L, XC = 1 / (w * C);
  const Rfe = p.core ? XL * CORE.tanD : 0;
  const Rload = p.R === 'lamp' ? Rlamp : p.R;
  const Rt = Rload + co.R + Rfe + R_OUT + R_WIRE;
  const f0 = 1 / (2 * Math.PI * Math.sqrt(L * C));
  const Rt0 = Rload + co.R + (p.core ? 2 * Math.PI * f0 * L * CORE.tanD : 0) + R_OUT + R_WIRE;
  const Q = Math.sqrt(L / C) / Rt0;
  const Z = Math.hypot(Rt, XL - XC), phi = Math.atan2(XL - XC, Rt);  // φ > 0: la corrente è in ritardo sulla tensione
  return { L, C, XL, XC, Rfe, Rload, RL: co.R, Rt, f0, Q, Z, phi, w, Rcrit: 2 * Math.sqrt(L / C) };
}

/** Il circuito istante per istante: carica del condensatore e corrente, più la temperatura della lampadina. */
export class Circuit {
  constructor() {
    this.q = 0; this.i = 0; this.T = LAMP.T0;
    this.v = { g: 0, R: 0, L: 0, C: 0 };
    // i filtri del multimetro (media e scarto quadratico) per ciascun pezzo, così si sposta senza aspettare troppo
    this.m1 = { g: 0, R: 0, L: 0, C: 0 }; this.mean = { g: 0, R: 0, L: 0, C: 0 }; this.ms = { g: 0, R: 0, L: 0, C: 0 };
  }
  /** I parametri veri: p = { n, core, C (µF), R }, coil e cap sono i pezzi montati, f la frequenza del generatore. */
  setParts(p, coil, cap, f) {
    this.L = coil.Lt * (p.core ? CORE.k : 1);
    this.C = cap.C;
    this.RL = coil.R + (p.core ? 2 * Math.PI * Math.max(f, 20) * this.L * CORE.tanD : 0);
    this.lamp = p.R === 'lamp';
    this.Rfix = this.lamp ? null : p.R;
  }
  Rload() { return this.lamp ? lampR(this.T) : this.Rfix; }
  /** Avanza di h con la tensione a vuoto del generatore e(t) (una funzione del tempo). */
  step(h, e, t) {
    const L = this.L, C = this.C, Rr = this.Rload(), Rt = Rr + this.RL + R_OUT + R_WIRE;
    // Runge–Kutta del quarto ordine su (q, i)
    const f = (tt, q, i) => (e(tt) - Rt * i - q / C) / L;
    const q0 = this.q, i0 = this.i;
    const k1q = i0, k1i = f(t, q0, i0);
    const k2q = i0 + 0.5 * h * k1i, k2i = f(t + 0.5 * h, q0 + 0.5 * h * k1q, i0 + 0.5 * h * k1i);
    const k3q = i0 + 0.5 * h * k2i, k3i = f(t + 0.5 * h, q0 + 0.5 * h * k2q, i0 + 0.5 * h * k2i);
    const k4q = i0 + h * k3i, k4i = f(t + h, q0 + h * k3q, i0 + h * k3i);
    this.q = q0 + (h / 6) * (k1q + 2 * k2q + 2 * k3q + k4q);
    this.i = i0 + (h / 6) * (k1i + 2 * k2i + 2 * k3i + k4i);
    const i = this.i, E = e(t + h), di = f(t + h, this.q, i);
    // le tensioni: il generatore ai suoi morsetti, la bobina (con il suo filo), il condensatore, il resistore
    const v = this.v;
    v.R = i * Rr; v.C = this.q / C; v.L = L * di + this.RL * i; v.g = E - R_OUT * i;
    if (this.lamp) {
      const P = i * i * Rr;
      this.T = Math.min(3600, Math.max(LAMP.T0, this.T + ((P - lampLoss(this.T)) / LAMP.Cth) * h));
    }
    const km = Math.min(1, h / 0.15), ks = Math.min(1, h / 0.3);
    for (const k of ['g', 'R', 'L', 'C']) {
      this.m1[k] += (v[k] - this.m1[k]) * km; this.mean[k] += (this.m1[k] - this.mean[k]) * km;
      const d = v[k] - this.mean[k]; this.ms[k] += (d * d - this.ms[k]) * ks;
    }
  }
  /** La lettura del multimetro ai capi del pezzo k, in V~ (vero valore efficace) o V⎓ (media). */
  dmm(k, mode) { return mode === 'dc' ? this.mean[k] : Math.sqrt(Math.max(0, this.ms[k])); }
  reset() { this.q = 0; this.i = 0; }
}

export const TDIVS = [1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5];
export const VDIVS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];
