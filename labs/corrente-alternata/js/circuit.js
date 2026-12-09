// circuit.js — la fisica del circuito: il generatore di funzioni, il carico sulla basetta, gli strumenti.
//
// Il generatore dà una tensione continua o alternata (sinusoide, onda quadra, triangolo, con un'eventuale componente
// continua: l'offset), con una piccola resistenza d'uscita. In serie c'è l'amperometro a zero centrale; sulla basetta
// il carico: una lampadina da 12 V 1,2 W, due LED (rosso e verde) montati uno al contrario dell'altro con il loro
// resistore, oppure un resistore a filo da 100 Ω. Il multimetro e la sonda dell'oscilloscopio sono ai capi del carico.
//
// Il filamento della lampadina ha una sua inerzia termica: si scalda con la potenza elettrica e si raffredda irraggiando;
// la sua resistenza cresce con la temperatura. Con l'alternata la potenza pulsa al doppio della frequenza e, se la
// frequenza è bassa, la lampadina sfarfalla.

export const SHAPES = ['dc', 'sine', 'square', 'tri'];
export const SHAPE_NAME = { dc: 'continua', sine: 'sinusoide', square: 'onda quadra', tri: 'triangolo' };
/** Il valore efficace della parte alternata, in unità dell'ampiezza (di picco). */
export const RMS_K = { dc: 0, sine: Math.SQRT1_2, square: 1, tri: 1 / Math.sqrt(3) };
/** La forma d'onda normalizzata, in [−1, 1], alla fase x (in giri). */
export function shapeAt(shape, x) {
  const u = x - Math.floor(x);
  if (shape === 'sine') return Math.sin(2 * Math.PI * u);
  if (shape === 'square') return u < 0.5 ? 1 : -1;
  if (shape === 'tri') return u < 0.25 ? 4 * u : u < 0.75 ? 2 - 4 * u : 4 * u - 4;
  return 0;
}
/** La tensione a vuoto del generatore, al tempo t. s: { shape, Vdc, A, f, off } */
export function emf(s, t) {
  if (s.shape === 'dc') return s.Vdc;
  return s.off + s.A * shapeAt(s.shape, s.f * t);
}
/** Picco, minimo, media ed efficace della tensione a vuoto (i valori del quaderno). */
export function waveStats(s) {
  if (s.shape === 'dc') return { max: s.Vdc, min: s.Vdc, mean: s.Vdc, rms: Math.abs(s.Vdc), acRms: 0, pp: 0 };
  const ac = s.A * RMS_K[s.shape];
  return { max: s.off + s.A, min: s.off - s.A, mean: s.off, rms: Math.sqrt(s.off * s.off + ac * ac), acRms: ac, pp: 2 * s.A };
}

export const R_OUT = 1.5;        // l'uscita di potenza del generatore
export const R_AMM = 1.0;        // la bobina dell'amperometro
export const R_WIRE = 0.15;      // cavi e contatti
export const R_SER = R_OUT + R_AMM + R_WIRE;

// ───────────────────────── i carichi ─────────────────────────
export const LAMP = { Vn: 12, Pn: 1.2, Tn: 2600, T0: 293, alpha: 1.2, Cth: 7.2e-5 };
LAMP.Rn = (LAMP.Vn * LAMP.Vn) / LAMP.Pn;                       // 120 Ω da accesa
LAMP.R0 = LAMP.Rn * (LAMP.T0 / LAMP.Tn) ** LAMP.alpha;         // ~ 8,7 Ω da fredda
export const LED = { R: 470, rd: 12, red: 1.85, green: 2.05, s: 0.045 };
export const RES = { R: 100 };
export const LOADS = {
  lamp: { name: 'Lampadina', long: 'lampadina da 12 V · 1,2 W', Iref: 0.1, Imax: 0.15, fs: 0.15 },
  led: { name: 'LED rosso e verde', long: 'due LED, uno al contrario dell\'altro, con un resistore da 470 Ω', Iref: 0.013, Imax: 0.03, fs: 0.015 },
  res: { name: 'Resistore', long: 'resistore a filo da 100 Ω · 5 W', Iref: 0.1, Imax: 0.15, fs: 0.15 },
};

export const lampR = (T) => LAMP.Rn * (Math.max(LAMP.T0, T) / LAMP.Tn) ** LAMP.alpha;
/** Potenza irraggiata dal filamento a temperatura T (vale Pn alla temperatura di lavoro). */
const lampLoss = (T) => (LAMP.Pn * (T ** 4 - LAMP.T0 ** 4)) / (LAMP.Tn ** 4 - LAMP.T0 ** 4);
/** La luce (0…1, 1 alla tensione nominale) dalla temperatura del filamento. */
export const lampGlow = (T) => Math.max(0, Math.min(1.6, (T - 900) / (LAMP.Tn - 900))) ** 3;

const softplus = (x) => (x > 30 ? x : Math.log1p(Math.exp(x)));
/** La corrente dei due LED con il loro resistore, data la tensione ai capi del modulo e la resistenza in serie in più. */
function ledI(E, Rx) {
  const Rt = LED.R + LED.rd + Rx, a = Math.abs(E), vth = E >= 0 ? LED.red : LED.green;
  const i = (LED.s / Rt) * softplus((a - vth) / LED.s);
  return E >= 0 ? i : -i;
}

/**
 * Lo stato del circuito: la temperatura del filamento, gli strumenti con la loro inerzia, l'ago dell'amperometro.
 * step(h, E) avanza di h secondi con la tensione a vuoto E del generatore; restituisce {v, i} ai capi del carico.
 */
export class Circuit {
  constructor() {
    this.load = 'lamp';
    this.T = LAMP.T0;
    this.v = 0; this.i = 0;
    // il multimetro: media (per la portata in continua) e scarto quadratico (per l'alternata), con il loro tempo d'integrazione
    this.dmmM1 = 0; this.dmmMean = 0; this.dmmMs = 0;
    // l'ago dell'amperometro a zero centrale (equipaggio mobile: un oscillatore smorzato), in ampere di fondo scala
    this.th = 0; this.om = 0;
    // la luce dei due LED, istante per istante (0…1)
    this.red = 0; this.green = 0;
  }
  setLoad(k) { this.load = k; this.T = LAMP.T0; this.red = 0; this.green = 0; this.fs = LOADS[k].fs; }
  /** La corrente nel circuito e la tensione sul carico, adesso, con la tensione a vuoto E. */
  solve(E) {
    if (this.load === 'lamp') { const R = lampR(this.T), i = E / (R_SER + R); return { v: i * R, i }; }
    if (this.load === 'res') { const i = E / (R_SER + RES.R); return { v: i * RES.R, i }; }
    const i = ledI(E, R_SER);
    return { v: E - i * R_SER, i };
  }
  step(h, E) {
    const { v, i } = this.solve(E);
    this.v = v; this.i = i;
    if (this.load === 'lamp') {
      // il filamento: si scalda con i² R, si raffredda irraggiando
      const P = i * i * lampR(this.T);
      this.T = Math.max(LAMP.T0, this.T + ((P - lampLoss(this.T)) / LAMP.Cth) * h);
      if (this.T > 3600) this.T = 3600;
    } else if (this.load === 'led') {
      this.red = i > 0 ? Math.min(1.5, i / LOADS.led.Iref) : 0;
      this.green = i < 0 ? Math.min(1.5, -i / LOADS.led.Iref) : 0;
    }
    // il multimetro: due filtri in cascata per la media, uno per lo scarto (vero valore efficace della parte alternata)
    const km = Math.min(1, h / METERS.tauDC), ks = Math.min(1, h / METERS.tauAC);
    this.dmmM1 += (v - this.dmmM1) * km;
    this.dmmMean += (this.dmmM1 - this.dmmMean) * km;
    const d = v - this.dmmMean;
    this.dmmMs += (d * d - this.dmmMs) * ks;
    // l'ago: θ'' = ω₀² (i − θ) − 2 ζ ω₀ θ' (θ in ampere: a regime segna la corrente media)
    const w0 = METERS.needleW, z = METERS.needleZ;
    const sub = Math.max(1, Math.ceil(h / 0.002)), hh = h / sub;
    for (let k = 0; k < sub; k++) {
      this.om += (w0 * w0 * (i - this.th) - 2 * z * w0 * this.om) * hh;
      this.th += this.om * hh;
    }
    const lim = 1.12 * this.fs;
    if (this.th > lim) { this.th = lim; this.om = Math.min(0, this.om); }
    if (this.th < -lim) { this.th = -lim; this.om = Math.max(0, this.om); }
    return { v, i };
  }
  dmmDC() { return this.dmmMean; }
  dmmAC() { return Math.sqrt(Math.max(0, this.dmmMs)); }
}

export const METERS = {
  tauDC: 0.15, tauAC: 0.3,                    // il multimetro integra su qualche decimo di secondo
  needleW: 2 * Math.PI * 1.3, needleZ: 0.62,   // l'equipaggio mobile: 1,3 Hz, smorzato
};

/** I valori nominali del carico, per i conti: la resistenza (della lampadina accesa) e quel che serve. */
export function nominal(load) {
  if (load === 'lamp') return { R: LAMP.Rn };
  if (load === 'res') return { R: RES.R };
  return { R: LED.R };
}

/** Il passo 1-2-5 successivo (o uguale) a v. */
export function nice125(v) {
  const p = 10 ** Math.floor(Math.log10(v) + 1e-9), f = v / p;
  return (f <= 1.0001 ? 1 : f <= 2.0001 ? 2 : f <= 5.0001 ? 5 : 10) * p;
}
export const TDIVS = [1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2];
export const VDIVS = [0.2, 0.5, 1, 2, 5, 10];
