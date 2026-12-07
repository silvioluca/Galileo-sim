// circuit.js — la basetta, i pezzi del circuito RC e la loro fisica.
//
// La basetta (breadboard) da 830 punti: 63 colonne; in ogni colonna i cinque fori a–e sono collegati da una lamina
// sotto la plastica, e così i cinque f–j. Lungo i bordi corrono le linee di alimentazione: i fili dei due morsetti
// della piastra vanno nella linea + (rossa) e nella linea − (blu) in alto.
//
// Il circuito: un deviatore a levetta (ON-OFF-ON) con il comune verso il resistore; una posizione lo collega alla
// linea +, l'altra alla linea −. Dal comune la corrente passa nell'amperometro (le pinze su due anelli di prova), poi nel
// resistore, poi nel condensatore elettrolitico, che ha il − nella linea −. Il voltmetro è ai capi del condensatore.
// Con il deviatore su «carica» l'alimentatore carica il condensatore attraverso il resistore; su «scarica» il
// condensatore si scarica sullo stesso resistore; al centro il ramo è aperto.

export const PITCH = 0.00254;
export const NCOL = 63;
export const ROWS = 'abcdefghij';
export const ROWZ = { a: -5.5, b: -4.5, c: -3.5, d: -2.5, e: -1.5, f: 1.5, g: 2.5, h: 3.5, i: 4.5, j: 5.5 };
export const RAILS = { 'T+': -9.5, 'T-': -8.5, 'B+': 8.5, 'B-': 9.5 };
export const BOARD_L = 0.1651, BOARD_D = 0.0546, GROOVE = 0.0011;
export const colX = (c) => (c - 32) * PITCH;
export const railHas = (c) => c >= 3 && c <= 61 && (c - 3) % 6 !== 5;

const HOLES = new Map();
/** Un foro dal suo nome: 'b13' (riga b, colonna 13) o 'T+9' (linea + in alto, sopra la colonna 9). */
export function hole(id) {
  let h = HOLES.get(id);
  if (h) return h;
  const r = /^([TB][+-])(\d+)$/.exec(id);
  if (r) {
    const c = Number(r[2]);
    if (!railHas(c)) return null;
    h = { id, col: c, x: colX(c), z: RAILS[r[1]] * PITCH, strip: r[1], s: colX(c) };
  } else {
    const t = /^([a-j])(\d+)$/.exec(id);
    if (!t) return null;
    const c = Number(t[2]);
    h = { id, col: c, x: colX(c), z: ROWZ[t[1]] * PITCH, strip: `C${c}${t[1] <= 'e' ? 't' : 'b'}`, s: ROWZ[t[1]] * PITCH };
  }
  HOLES.set(id, h);
  return h;
}
/** Dove sta un punto di una striscia: le linee corrono lungo x, le colonne lungo z. */
export function stripPoint(strip, s) {
  if (strip in RAILS) return [s, RAILS[strip] * PITCH];
  return [colX(Number(strip.slice(1, -1))), s];
}

/**
 * Dove va ogni pezzo. Il deviatore: d22 verso la linea +, d23 il comune, d24 verso la linea −.
 * Gli anelli di prova (ritagli di reoforo piegati a U) servono alle pinze degli strumenti.
 */
export const PARTS = {
  posts: { plus: 'T+3', minus: 'T-7' },
  jPlus: ['T+22', 'a22', 'red'],
  jMinus: ['a24', 'T-24', 'black'],
  sw: ['d22', 'd23', 'd24'],
  R: ['c27', 'c33'],
  C: ['a33', 'T-33'],                     // + e −
  loops: { aP: ['b23', 'a23'], aN: ['a27', 'b27'], vP: ['e33', 'd33'], vN: ['T-36', 'T-37'] },
};

// ───────────────────────── i resistori ─────────────────────────
export const R_VALUES = [1000, 2200, 4700, 10000, 22000, 47000, 100000];
const COL = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];
/** Le quattro fasce del codice dei colori: due cifre, il moltiplicatore, la tolleranza (oro, 5 %). */
export function bands(R) {
  const e = Math.floor(Math.log10(R) + 1e-9) - 1, two = Math.round(R / 10 ** e);
  return [COL[Math.floor(two / 10)], COL[two % 10], e < 0 ? 'gold' : COL[e], 'gold'];
}

// ───────────────────────── i condensatori ─────────────────────────
/** Elettrolitici radiali da 16 V: diametro e altezza in mm, passo dei reofori in mm. */
export const C_VALUES = [100, 220, 470, 1000, 2200];
export const CAP = { 100: { d: 5, h: 11, p: 2 }, 220: { d: 6.3, h: 11, p: 2.5 }, 470: { d: 8, h: 11.5, p: 3.5 }, 1000: { d: 10, h: 16, p: 5 }, 2200: { d: 10, h: 20, p: 5 } };
export const VRATED = 16;

let serial = 0;
const rand = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Un resistore nuovo: il valore vero è dentro la tolleranza del 5 %, diverso per ogni pezzo. */
export function newResistor(R) { const id = ++serial; return { id, R, dev: (rand(id) - 0.5) * 0.05 }; }
/**
 * Un condensatore nuovo, scarico. Tolleranza −20 / +20 %, ma i pezzi veri stanno quasi sempre un po' sopra il
 * nominale; la corrente di perdita è di qualche microampere: una resistenza di qualche megaohm in parallelo.
 */
export function newCap(C) {
  const id = ++serial;
  return { id, C, dev: (rand(id * 1.7) - 0.3) * 0.3, leak: (5e9 / C) * (0.6 + 0.8 * rand(id * 2.9)) };
}

export const METER = { Rv: 10e6 };
/**
 * I valori veri adesso. ideal: valori nominali, niente perdita, strumenti perfetti.
 * Iabs: la corrente, per la portata dell'amperometro (10 Ω sulle portate fino a 20 mA, 1 Ω sopra).
 */
export function params(r, c, ideal, Iabs = 0) {
  const R = ideal ? r.R : r.R * (1 + r.dev);
  const C = (ideal ? c.C : c.C * (1 + c.dev)) * 1e-6;
  const RA = ideal ? 0 : Iabs < 0.0195 ? 10 : 1;
  const Rw = ideal ? 0 : 0.12;                                   // fili, ponticelli, contatti del deviatore
  const Gp = ideal ? 0 : 1 / METER.Rv + 1 / c.leak;              // il voltmetro e la perdita, in parallelo a C
  return { R, C, RA, Rser: R + RA + Rw, Gp };
}
/**
 * Un passo esatto (la soluzione esponenziale, stabile con qualsiasi dt): la tensione del condensatore dopo dt.
 * E: la tensione applicata al ramo (null: ramo aperto, resta solo la scarica lenta nel voltmetro e nella perdita).
 */
export function stepV(V, E, p, dt) {
  const G = E == null ? 0 : 1 / p.Rser, Gt = G + p.Gp;
  if (Gt <= 0) return V;
  const Vinf = E == null ? 0 : (E * G) / Gt;
  return Vinf + (V - Vinf) * Math.exp((-dt * Gt) / p.C);
}
/** La corrente nel resistore (positiva verso il condensatore). */
export const currentOf = (V, E, p) => (E == null ? 0 : (E - V) / p.Rser);

/** τ ricavato da una serie di punti (t, |I|): la retta di ln|I| contro t ha pendenza −1/τ. */
export function fitTau(ts, Is, Imin) {
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, t0 = Infinity, t1 = -Infinity;
  for (let i = 0; i < ts.length; i++) {
    const a = Math.abs(Is[i]);
    if (!(a > Imin)) continue;
    const y = Math.log(a), x = ts[i];
    n++; sx += x; sy += y; sxx += x * x; sxy += x * y; t0 = Math.min(t0, x); t1 = Math.max(t1, x);
  }
  if (n < 8) return null;
  const den = n * sxx - sx * sx;
  if (den <= 0) return null;
  const m = (n * sxy - sx * sy) / den, q = (sy - m * sx) / n;
  if (!(m < 0)) return null;
  return { tau: -1 / m, m, q, t0, t1 };
}
