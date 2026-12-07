// physics.js — la pressione nei liquidi fermi: strati, manometro a U, vasi comunicanti, tubo a U con due liquidi,
// paradosso idrostatico, barometro. Unità SI. Nessuna grafica qui: gira anche in Node.
//
// La legge di Stevino: a profondità h sotto la superficie la pressione è p = p0 + ρ g h. Non dipende dalla forma del
// recipiente, né da quanto liquido contiene, né dalla direzione.
export const G = 9.80665, P0 = 101325;

/** Densità a 20 °C (kg/m³); il mercurio a 0 °C, come nella definizione del millimetro di mercurio. */
export const LIQUIDS = {
  alcohol: { name: 'Alcol', rho: 789, color: '#c9b8e8', ink: '#8a63c9', alpha: 0.4 },
  kero: { name: 'Petrolio', rho: 810, color: '#e58fb0', ink: '#d2487f', alpha: 0.6 },
  oil: { name: 'Olio', rho: 915, color: '#e2b321', ink: '#c98a00', alpha: 0.68 },
  water: { name: 'Acqua', rho: 998, color: '#5fb0e0', ink: '#2c7fd0', alpha: 0.42 },
  salt: { name: 'Acqua salata', rho: 1197, color: '#48b7a6', ink: '#13917d', alpha: 0.46 },
  glycerol: { name: 'Glicerina', rho: 1261, color: '#d9a679', ink: '#b5652b', alpha: 0.44 },
  mercury: { name: 'Mercurio', rho: 13595.1, color: '#c9cdd2', ink: '#5d6570', alpha: 1, metal: true },
};

// ─────────────────────────── la sonda ───────────────────────────
export const TANK = { wide: 0.105, narrow: 0.042, level: 0.5, hMin: 0.02, hMax: 0.45 };
/** Gli strati nella vasca, dall'alto in basso. L'olio resta sopra solo se il liquido sotto è più denso. */
export const canFloat = (key) => LIQUIDS[key].rho > LIQUIDS.oil.rho;
export function layers(key, oil) {
  const t = canFloat(key) ? oil : 0;
  return (t > 0 ? [{ key: 'oil', rho: LIQUIDS.oil.rho, t }] : []).concat([{ key, rho: LIQUIDS[key].rho, t: TANK.level - t }]);
}
/** Pressione (oltre a quella dell'aria) alla profondità h: si somma ρ g Δh strato per strato. */
export function gauge(ls, h) {
  let p = 0, left = h;
  for (const l of ls) { const d = Math.min(left, l.t); p += l.rho * G * d; left -= d; if (left <= 0) break; }
  return p;
}
/** Il manometro: acqua colorata in un tubo a U lungo L. z è lo spostamento di ciascun ramo: il dislivello è 2z. */
export const MANO = { rho: 998, L: 0.82, zeta: 0.3 };
export class Manometer {
  constructor() { this.z = 0; this.v = 0; }
  get dh() { return 2 * this.z; }
  settle(p) { this.z = p / (2 * MANO.rho * G); this.v = 0; }
  step(dt, p) {
    const w2 = (2 * G) / MANO.L;
    this.v += (p / (MANO.rho * MANO.L) - w2 * this.z - 2 * MANO.zeta * Math.sqrt(w2) * this.v) * dt;
    this.z += this.v * dt;
  }
}

// ─────────────────────────── i vasi ───────────────────────────
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Un vaso di rivoluzione: r(y) è il raggio interno, da y = 0 a H. Il volume si legge in una tabella. */
export class Vessel {
  constructor(name, H, r, n = 680) {
    Object.assign(this, { name, H, r, n }); this.V = new Float64Array(n + 1);
    const d = H / n;
    for (let i = 0; i < n; i++) { const a = r(i * d), b = r((i + 0.5) * d), c = r((i + 1) * d); this.V[i + 1] = this.V[i] + ((Math.PI * d) / 6) * (a * a + 4 * b * b + c * c); }
    this.full = this.V[n];
  }
  volume(h) { const x = Math.min(1, Math.max(0, h / this.H)) * this.n, i = Math.min(this.n - 1, Math.floor(x)); return this.V[i] + (this.V[i + 1] - this.V[i]) * (x - i); }
  level(v) {
    if (v <= 0) return 0;
    if (v >= this.full) return this.H;
    let a = 0, b = this.n;
    while (b - a > 1) { const m = (a + b) >> 1; if (this.V[m] <= v) a = m; else b = m; }
    return ((a + (v - this.V[a]) / (this.V[b] - this.V[a])) * this.H) / this.n;
  }
}
/** I vasi comunicanti: tutti partono da un collo stretto, sopra il rubinetto. */
const NECK = 0.007, HV = 0.34;
const neck = (f) => (y) => NECK + (f(y) - NECK) * smooth(0, 0.028, y);
export const FORMS = [
  new Vessel('Imbuto', HV, neck((y) => 0.014 + 0.12 * y)),
  new Vessel('Cilindro', HV, neck(() => 0.025)),
  new Vessel('Ampolla', HV, neck((y) => 0.013 + 0.031 * Math.exp(-(((y - 0.14) / 0.052) ** 2)))),
  new Vessel('Tubicino', HV, (y) => NECK - 0.0015 * smooth(0, 0.02, y)),
  new Vessel('Bottiglia', HV, neck((y) => 0.043 - 0.029 * smooth(0.09, 0.2, y))),
];
/** Litri che portano tutti i vasi allo stesso livello h, e viceversa. */
export const totalAt = (h) => FORMS.reduce((s, f) => s + f.volume(h), 0);
export function levelOf(v) { let a = 0, b = HV; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (totalAt(m) < v) a = m; else b = m; } return (a + b) / 2; }
/**
 * La rete: ogni vaso scambia acqua con il tubo di collegamento, con una portata proporzionale alla differenza fra il
 * suo livello e il carico nel tubo. Il carico è quello che rende nulla la somma delle portate (meno lo scarico).
 */
export const NET = { k: 2e-3, pour: 1.6e-4, margin: 0.012 };
export class Network {
  constructor() { this.v = FORMS.map(() => 0); this.open = FORMS.map(() => 1); this.pouring = false; this.draining = false; this.blocked = ''; }
  get total() { return this.v.reduce((a, b) => a + b, 0); }
  get levels() { return this.v.map((v, i) => FORMS[i].level(v)); }
  /** Mette subito l'acqua al suo posto, con tutti i vasi allo stesso livello. */
  settle(total) { const h = levelOf(total); this.v = FORMS.map((f) => f.volume(h)); }
  step(dt, target, valves) {
    this.open = this.open.map((o, i) => o + Math.max(-dt / 0.35, Math.min(dt / 0.35, (valves[i] ? 1 : 0) - o)));
    const need = target - this.total, v0max = FORMS[0].volume(HV - NET.margin);
    // non si può versare se l'imbuto è pieno, né scaricare se i vasi aperti sono vuoti
    const wet = this.v.some((v, i) => this.open[i] > 1e-3 && v > 1e-8);
    this.blocked = need > 1e-7 && this.v[0] >= v0max - 1e-9 ? 'full' : need < -1e-7 && !wet ? 'closed' : '';
    this.pouring = need > 1e-7 && !this.blocked; this.draining = need < -1e-7 && !this.blocked;
    if (this.pouring) this.v[0] = Math.min(v0max, this.v[0] + Math.min(need, NET.pour * dt));
    let out = this.draining ? Math.min(-need / dt, NET.pour) : 0;
    const h = this.levels, k = this.open.map((o) => NET.k * o);
    // un vaso vuoto non può dare acqua: si toglie dal conto finché il carico resta sotto il suo fondo
    const on = k.map((c, i) => c > 1e-9 && (this.v[i] > 1e-10 || h[i] > 0));
    let K = 0, S = 0;
    const sum = () => { K = S = 0; k.forEach((c, i) => { if (on[i]) { K += c; S += c * h[i]; } }); return K > 0 ? (S - out) / K : 0; };
    let head = sum();
    for (let pass = 0; pass < FORMS.length; pass++) {
      let ch = false;
      k.forEach((c, i) => { if (!on[i] && c > 1e-9 && head > 1e-6) { on[i] = true; ch = true; } });
      if (!ch) break;
      head = sum();
    }
    if (K === 0) return;
    let dv = k.map((c, i) => (on[i] ? c * (head - h[i]) * dt : 0));
    dv = dv.map((d, i) => Math.max(d, -this.v[i]));
    // quello che entra è quello che esce dagli altri: il volume si conserva esattamente
    const neg = dv.reduce((s, d) => s + Math.min(0, d), 0), pos = dv.reduce((s, d) => s + Math.max(0, d), 0), avail = -neg - out * dt;
    const f = pos > 0 ? Math.max(0, avail) / pos : 0;
    this.v = this.v.map((v, i) => v + (dv[i] > 0 ? dv[i] * f : pos > 0 || out > 0 ? dv[i] : 0));
  }
}

// ─────────────────────────── il tubo a U con due liquidi ───────────────────────────
// Il liquido sotto riempie il fondo e i due rami fino a hb; quello sopra si versa nel ramo destro. x è quanto scende
// la superficie di separazione, e quanto sale l'altro ramo.
export const UT = { R: 0.07, hb: 0.17, arm: 0.5, zeta: 0.16, pour: 0.07 };
/** I liquidi che stanno sopra senza mescolarsi. */
export const TOPS = { water: ['oil', 'kero'], mercury: ['water', 'oil', 'glycerol', 'kero'] };
export class UTube {
  constructor() { this.x = 0; this.v = 0; this.h2 = 0; }
  get h1() { return 2 * this.x; }
  step(dt, base, top, target) {
    const d = target - this.h2, r1 = LIQUIDS[base].rho, r2 = LIQUIDS[top].rho;
    this.pouring = d > 1e-6;
    this.h2 += Math.max(-UT.pour * 1.6 * dt, Math.min(UT.pour * dt, d));
    const m = r1 * (2 * UT.hb + Math.PI * UT.R) + r2 * this.h2, w2 = (2 * r1 * G) / m;
    this.v += ((r2 * G * this.h2) / m - w2 * this.x - 2 * UT.zeta * Math.sqrt(w2) * this.v) * dt;
    this.x += this.v * dt;
  }
}

// ─────────────────────────── il paradosso idrostatico ───────────────────────────
/** Quattro vasi con lo stesso fondo, di raggio rb: un pistone appoggiato su una cella di carico. */
export const PAR = { rb: 0.025, H: 0.32, hMax: 0.3, rate: 0.06 };
export const AREA = Math.PI * PAR.rb ** 2;
export const VASES = [
  new Vessel('Svasato', PAR.H, (y) => PAR.rb + 0.19 * y),
  new Vessel('Cilindro', PAR.H, () => PAR.rb),
  new Vessel('A bottiglia', PAR.H, (y) => PAR.rb - 0.0145 * smooth(0.05, 0.13, y)),
  new Vessel('A tubicino', PAR.H, (y) => PAR.rb - 0.0205 * smooth(0.012, 0.032, y)),
];
/** Le forze con il liquido alto h: sul fondo, il peso, e quella verticale delle pareti sul liquido (verso il basso se > 0). */
export function forces(vase, rho, h) { const F = rho * G * h * AREA, W = rho * G * vase.volume(h); return { F, W, wall: F - W, vol: vase.volume(h) }; }

// ─────────────────────────── il barometro ───────────────────────────
export const BARO = { L: 1, zeta: 0.22 };
/** Pressione dell'aria alla quota z (m), nell'atmosfera standard. */
export const air = (z) => P0 * (1 - 2.25577e-5 * z) ** 5.25588;
/** Altezza della colonna, in verticale, che pareggia la pressione p. */
export const column = (p, rho = LIQUIDS.mercury.rho) => p / (rho * G);
export class Barometer {
  constructor() { this.H = column(P0); this.v = 0; }
  step(dt, p) {
    const w2 = G / Math.max(0.2, this.H);
    this.v += (w2 * (column(p) - this.H) - 2 * BARO.zeta * Math.sqrt(w2) * this.v) * dt;
    this.H += this.v * dt;
  }
}
/** Nel tubo inclinato la colonna è più lunga, H / cos θ, finché non arriva in cima. */
export function tilted(H, deg) { const c = Math.cos((deg * Math.PI) / 180), full = H / c >= BARO.L; return { len: full ? BARO.L : H / c, full, top: full ? BARO.L * c : H }; }
