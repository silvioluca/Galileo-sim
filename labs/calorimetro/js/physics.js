// physics.js — la calorimetria: mescolanze, metalli, ghiaccio, riscaldatore elettrico, mulinello di Joule. Unità SI,
// temperature in °C. Nessuna grafica qui: gira anche in Node.
//
// Acqua, contenitore e campione hanno ognuno la sua temperatura e si scambiano calore in proporzione alla differenza
// (legge di Newton); il contenitore ne scambia con l'aria. La sonda segue l'acqua con qualche secondo di ritardo.
export const G = 9.80665, CW = 4186, CI = 2090, LF = 334000, RGAS = 8.314;
export const CAL = 4.186;                                  // joule in una caloria (la definizione usata qui)

/** Metalli puri: calore specifico (J/kg K), densità (kg/m³), massa molare (g/mol). L'ignoto è argento. */
export const METALS = {
  al: { name: 'Alluminio', c: 897, rho: 2700, M: 26.98, color: '#d3d7db', ink: '#6f7d8c', rough: 0.32 },
  fe: { name: 'Ferro', c: 449, rho: 7870, M: 55.85, color: '#8f9399', ink: '#3d4654', rough: 0.42 },
  cu: { name: 'Rame', c: 385, rho: 8960, M: 63.55, color: '#d58a5c', ink: '#c25a22', rough: 0.25 },
  sn: { name: 'Stagno', c: 227, rho: 7290, M: 118.7, color: '#c9cbc8', ink: '#13917d', rough: 0.3 },
  pb: { name: 'Piombo', c: 129, rho: 11340, M: 207.2, color: '#6d7178', ink: '#7a3fd0', rough: 0.55 },
  x: { name: 'Ignoto', c: 235, rho: 10490, M: 107.87, color: '#eceef0', ink: '#e0301e', rough: 0.16, secret: true },
};
export const LIQUIDS = {
  water: { name: 'Acqua', c: CW, rho: 998, color: '#69b4e2', ink: '#2c7fd0' },
  alcohol: { name: 'Alcol', c: 2440, rho: 789, color: '#cbbcea', ink: '#8a63c9' },
  glycerol: { name: 'Glicerina', c: 2430, rho: 1261, color: '#e0b48a', ink: '#b5652b' },
  oil: { name: 'Olio', c: 1970, rho: 915, color: '#e6bc35', ink: '#c98a00' },
};
/** Il vaso di vetro, con sonda e agitatore: da solo (bicchiere) o dentro l'isolante, con il coperchio (calorimetro). */
export const CUP = { R: 0.036, H: 0.125, C: 75 };
export const CONT = {
  dewar: { name: 'Calorimetro', UA: 0.11, open: false },
  beaker: { name: 'Bicchiere', UA: 0.42, open: true },
};
export const ME = CUP.C / CW;                              // massa d'acqua equivalente (kg)
const AREA = Math.PI * CUP.R ** 2, RH = 0.5;
const psat = (T) => 611.2 * Math.exp((17.62 * T) / (243.12 + T));
/** Potenza persa dalla superficie dell'acqua scoperta: convezione e, soprattutto, evaporazione. */
export function surfaceLoss(T, Ta) { const h = 8; return h * AREA * (T - Ta + (psat(T) - RH * psat(Ta)) / 66); }
const HC = { on: 12, off: 4 };                             // acqua–vaso, con e senza agitatore (W/K)
const TAU = 4;                                             // ritardo della sonda (s)
const SLOW = 0.0012;                                       // K/s: sotto questa differenza le temperature vanno insieme
export const read = (T, d = 2) => Math.round(T * 10 ** d) / 10 ** d;

/** Il campione di metallo: un cilindro di raggio fisso. */
export const SAMPLE_R = 0.018;
export function sample(key, m) { const M = METALS[key], V = m / M.rho, h = V / (Math.PI * SAMPLE_R ** 2); return { V, h, A: 2 * Math.PI * SAMPLE_R * (SAMPLE_R + h), C: m * M.c }; }
/** I cubetti di ghiaccio, di circa 5 g l'uno. */
export const cubes = (m) => Math.max(1, Math.round(m / 0.005));
export const cubeSide = (m, n) => Math.cbrt(Math.max(0, m) / n / 917);

// ─────────────────────────── le mescolanze ───────────────────────────
/** o: { add: 'water'|'metal'|'ice', cont, m1, T1, m2, T2, metal, mm, mi, Ti, Ta } (masse in kg) */
export class Mix {
  constructor(o) {
    Object.assign(this, { o, mw: o.m1, Tw: o.T1, Tc: o.T1, Tp: o.T1, poured: 0, Ts: 100, inWater: false, inAir: false, mi: 0, Tice: o.Ti, added: false, loss: 0, t: 0, rw: 0, rc: 0, rs: 0, rp: 0 });
    this.S = sample(o.metal, o.mm); this.nc = cubes(o.mi); this.base = null; this.ice0 = 0;
  }
  /** Da qui si contano gli scambi: le temperature al momento dell'aggiunta. */
  mark() { this.base = { Tw: this.Tw, Tc: this.Tc, Ts: this.Ts }; this.loss = 0; this.added = true; }
  pour(dm) { const d = Math.min(dm, this.o.m2 - this.poured); if (d <= 0) return; this.Tw = (this.mw * this.Tw + d * this.o.T2) / (this.mw + d); this.mw += d; this.poured += d; }
  /** Ogni cubetto entra con la sua temperatura, anche se gli altri si sono già scaldati. */
  dropIce(m) { this.Tice = (this.mi * this.Tice + m * this.o.Ti) / (this.mi + m); this.mi += m; this.ice0 += m; }
  /** Temperatura dell'acqua, del vaso, del campione, del ghiaccio dopo un passo dt. */
  step(dt, stir) {
    const { o } = this, K = CONT[o.cont], hc = stir ? HC.on : HC.off, w0 = this.Tw, c0 = this.Tc, s0 = this.Ts, p0 = this.Tp;
    this.t += dt;
    const qc = hc * (this.Tw - this.Tc) * dt, qa = K.UA * (this.Tc - o.Ta) * dt, qs = K.open ? surfaceLoss(this.Tw, o.Ta) * dt : 0;
    let Q = -qc - qs;
    this.loss += qa + qs;
    if (this.inAir) this.Ts -= ((14 * this.S.A * (this.Ts - o.Ta)) / this.S.C) * dt;
    if (this.inWater) { const q = (stir ? 1200 : 400) * this.S.A * (this.Ts - this.Tw) * dt; this.Ts -= q / this.S.C; Q += q; }
    if (this.mi > 0) {
      const a = cubeSide(this.mi, this.nc), hA = (stir ? 1500 : 500) * this.nc * 6 * a * a;
      if (this.Tw < 0.002 && this.Tice < 0) {
        // l'acqua è già a 0 °C: il ghiaccio più freddo ne congela un po'
        const q = -hA * this.Tice * dt, d = Math.min(q / LF, this.mw * 0.5);
        this.Tice = ((this.Tice + q / (this.mi * CI)) * this.mi) / (this.mi + d); this.mi += d; this.mw -= d;          // il ghiaccio nuovo si forma a 0 °C
      } else {
        let q = hA * Math.max(0, this.Tw - this.Tice) * dt;
        Q -= q;
        if (this.Tice < 0) { const need = -this.Tice * this.mi * CI, u = Math.min(q, need); this.Tice += u / (this.mi * CI); q -= u; }
        if (q > 0) {
          let d = q / LF;
          if (d >= this.mi) { Q += (d - this.mi) * LF; d = this.mi; }
          this.mi -= d; if (this.mi < 1e-7) { d += this.mi; this.mi = 0; }
          this.Tw = (this.mw * this.Tw) / (this.mw + d); this.mw += d;          // l'acqua di fusione è a 0 °C
        }
      }
    }
    this.Tw += Q / (this.mw * CW);
    this.Tc += (qc - qa) / CUP.C;
    this.Tp += ((this.Tw - this.Tp) * dt) / TAU;
    this.rw = (this.Tw - w0) / dt; this.rc = (this.Tc - c0) / dt; this.rs = (this.Ts - s0) / dt; this.rp = (this.Tp - p0) / dt;
  }
  /** Il volume occupato nel vaso (m³), campione e ghiaccio compresi: dà il livello. */
  get volume() { return this.mw / 998 + (this.inWater ? this.S.V : 0) + this.mi / 998; }
  /** Gli scambi interni sono finiti: tutte le temperature cambiano insieme, per le sole dispersioni. */
  get settled() {
    if (!this.added) return false;
    const near = (r) => Math.abs(r - this.rw) < SLOW;
    if (!near(this.rc) || !near(this.rp)) return false;
    if (this.o.add === 'metal') return this.inWater && near(this.rs);
    if (this.o.add === 'ice') return this.ice0 >= this.o.mi - 1e-9 && (this.mi === 0 || this.iceLeft);
    return this.poured >= this.o.m2 - 1e-9;
  }
  /** L'acqua è arrivata a zero gradi e c'è ancora ghiaccio. */
  get iceLeft() { return this.mi > 0 && this.Tw < 1.5 && this.Tice > -0.1 && Math.abs(this.rw) < 0.0006; }
  /** Gli scambi dal momento dell'aggiunta (J): calore ceduto e assorbito da ciascuno. */
  energy() {
    const b = this.base || { Tw: this.Tw, Tc: this.Tc, Ts: this.Ts }, { o } = this, out = [], inn = [];
    const put = (name, v, key) => (v >= 0 ? out : inn).push({ name, v: Math.abs(v), key });
    const cup = CUP.C * (this.Tc - b.Tc);
    if (o.add === 'water') { inn.push({ name: 'acqua calda', v: this.poured * CW * (o.T2 - this.Tw), key: 'hot' }); put('acqua fredda', o.m1 * CW * (this.Tw - b.Tw), 'water'); }
    else if (o.add === 'metal') { inn.push({ name: METALS[o.metal].name.toLowerCase(), v: this.S.C * (b.Ts - this.Ts), key: 'hot' }); put('acqua', o.m1 * CW * (this.Tw - b.Tw), 'water'); }
    else {
      const melt = this.ice0 - this.mi;
      put('acqua', o.m1 * CW * (this.Tw - b.Tw), 'water');
      if (o.Ti < 0) out.push({ name: 'scaldare il ghiaccio', v: this.ice0 * CI * (this.Tice - o.Ti) - melt * CI * this.Tice, key: 'ice' });
      put(melt >= 0 ? 'fonderlo' : 'acqua che gela', melt * LF, 'melt');
      out.push({ name: 'scaldare l\'acqua fusa', v: Math.max(0, melt) * CW * this.Tw, key: 'hot' });
    }
    put(CONT[o.cont].name.toLowerCase(), cup, 'cup');
    put(this.loss >= 0 ? 'disperso' : 'dall\'aria', this.loss, 'loss');
    return { inn, out };
  }
}

// ─────────────────────────── dalla curva alla misura ───────────────────────────
/** Retta dei minimi quadrati per i punti con t0 ≤ t ≤ t1; con pochi punti, la media. */
export function fit(t, T, t0, t1) {
  let n = 0, st = 0, sT = 0, stt = 0, stT = 0;
  for (let i = 0; i < t.length; i++) if (t[i] >= t0 - 1e-6 && t[i] <= t1 + 1e-6) { n++; st += t[i]; sT += T[i]; stt += t[i] * t[i]; stT += t[i] * T[i]; }
  if (!n) return null;
  const d = n * stt - st * st, b = n > 5 && d > 1e-9 ? (n * stT - st * sT) / d : 0, a = (sT - b * st) / n;
  return { a, b, at: (x) => a + b * x };
}
/**
 * Le temperature iniziale e finale: quelle lette (prima dell'aggiunta, e la più lontana da quella dopo) e quelle
 * corrette per le dispersioni. Si prolungano le due rette, prima e dopo, fino all'istante che rende uguali le due aree
 * fra le rette e la curva: lì il salto è quello che si avrebbe se lo scambio fosse istantaneo.
 */
export function analyse(t, T, tAdd, tEq, tEnd) {
  const pre = fit(t, T, tAdd - 90, tAdd), post = fit(t, T, tEq, tEnd);
  if (!pre || !post) return null;
  const i0 = t.findIndex((x) => x >= tAdd - 1e-6), T1 = T[Math.max(0, i0 - 1)] ?? T[0];
  let Tf = T1;
  for (let i = Math.max(0, i0); i < t.length; i++) if (Math.abs(T[i] - T1) > Math.abs(Tf - T1)) Tf = T[i];
  // F(x) = ∫(T − pre) da tAdd a x − ∫(post − T) da x a tEq: cresce con x dove le due rette sono staccate
  const area = (x) => { let s = 0; for (let i = Math.max(1, i0); i < t.length && t[i] <= tEq + 1e-6; i++) { const m = (t[i] + t[i - 1]) / 2, v = (T[i] + T[i - 1]) / 2; s += (t[i] - t[i - 1]) * (m < x ? v - pre.at(m) : v - post.at(m)); } return s; };
  let a = tAdd, b = tEq;
  const up = post.at(tEq) > pre.at(tEq) ? 1 : -1;
  for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (up * area(m) < 0) a = m; else b = m; }
  const ts = (a + b) / 2;
  return { pre, post, ts, T1, Tf, T1c: pre.at(ts), Tfc: post.at(ts) };
}
/** La grandezza ricavata dalle due temperature. me: massa equivalente che si mette nel conto (kg). */
export function derive(o, T1, Tf, me) {
  if (o.add === 'water') return (o.m2 * (o.T2 - Tf)) / (Tf - T1) - o.m1;                                           // massa equivalente
  if (o.add === 'metal') return ((o.m1 + me) * CW * (Tf - T1)) / (o.mm * (100 - Tf));                              // calore specifico
  return ((o.m1 + me) * CW * (T1 - Tf) - o.mi * CW * Tf + o.mi * CI * o.Ti) / o.mi;                                // calore latente
}
/** Legge di Dulong e Petit: c = 3R / M. */
export const dulong = (M) => (3 * RGAS * 1000) / M;

// ─────────────────────────── il riscaldatore ───────────────────────────
export const HEATER = { R: 2.5, Vmax: 12, Tmax: 70 };       // oltre Tmax la protezione termica lo spegne
export class Electric {
  /** o: { liq, m, T1, V, Ta } */
  constructor(o) { Object.assign(this, { o, T: o.T1, Tc: o.T1, Tp: o.T1, on: false, Q: 0, tOn: 0, loss: 0, base: null, t: 0, tOff: 0, rw: 0, rc: 0, rp: 0 }); }
  get power() { return this.on ? this.o.V ** 2 / HEATER.R : 0; }
  start() { this.on = true; this.base = { T: this.T, Tc: this.Tc }; this.Q = this.loss = this.tOn = this.tOff = 0; }
  step(dt, stir) {
    const C = this.o.m * LIQUIDS[this.o.liq].c, qc = (stir ? HC.on : HC.off) * (this.T - this.Tc) * dt, qa = CONT.dewar.UA * (this.Tc - this.o.Ta) * dt, q = this.power * dt;
    const w0 = this.T, c0 = this.Tc, p0 = this.Tp;
    this.t += dt;
    if (this.on) { this.tOn += dt; if (this.T > HEATER.Tmax) this.on = false; } else this.tOff += dt;
    this.Q += q; this.loss += qa;
    this.T += (q - qc) / C; this.Tc += (qc - qa) / CUP.C; this.Tp += ((this.T - this.Tp) * dt) / TAU;
    this.rw = (this.T - w0) / dt; this.rc = (this.Tc - c0) / dt; this.rp = (this.Tp - p0) / dt;
  }
  get volume() { return this.o.m / LIQUIDS[this.o.liq].rho; }
  get settled() { return !!this.base && !this.on && this.tOff > 25 && Math.abs(this.rc - this.rw) < SLOW && Math.abs(this.rp - this.rw) < SLOW; }
  energy() {
    const b = this.base || { T: this.T, Tc: this.Tc }, out = [], inn = [{ name: 'riscaldatore', v: this.Q, key: 'hot' }];
    const put = (name, v, key) => (v >= 0 ? out : inn).push({ name, v: Math.abs(v), key });
    put(LIQUIDS[this.o.liq].name.toLowerCase(), this.o.m * LIQUIDS[this.o.liq].c * (this.T - b.T), 'water');
    put('calorimetro', CUP.C * (this.Tc - b.Tc), 'cup');
    put(this.loss >= 0 ? 'disperso' : 'dall\'aria', this.loss, 'loss');
    return { inn, out };
  }
  /** Calore specifico ricavato dall'energia e dal salto di temperatura. */
  static derive(o, Q, dT, me) { return (Q / dT - me * CW) / o.m; }
}

// ─────────────────────────── il mulinello di Joule ───────────────────────────
// Le misure dell'esperienza pubblicata nel 1850: due pesi da 13,16 kg, venti discese di 1,60 m, 6,04 kg d'acqua in un
// recipiente di rame. I pesi scendono quasi subito a velocità costante, perché le pale frenano come il quadrato della
// velocità; le carrucole si prendono lo 0,7 % del lavoro.
export const JOULE = { h: 1.6, m: 13.16, mw: 6.04, Cv: 1150, UA: 0.9, v: 0.061, fric: 0.007, rewind: 14, ratio: 6, drum: 0.04, axle: 0.025 };
export class Paddle {
  /** o: { M (massa di ciascun peso), n (discese), mw, off (differenza di partenza dall'aria), Ta } */
  constructor(o) { Object.assign(this, { o, T: o.Ta + o.off, Tp: o.Ta + o.off, s: 0, v: 0, done: 0, phase: 'ready', spin: 0, drum: 0, Q: 0, W: 0, loss: 0, tr: 0, base: null, t: 0 }); }
  get C() { return this.o.mw * CW + JOULE.Cv; }
  start() { this.phase = 'fall'; this.base = { T: this.T }; this.W = this.Q = this.loss = 0; this.done = 0; this.s = 0; this.tr = 0; }
  step(dt) {
    this.t += dt;
    const F = 2 * this.o.M * G, vt = JOULE.v * Math.sqrt(this.o.M / JOULE.m);
    let q = 0;
    if (this.phase === 'fall') {
      this.v += (vt - this.v) * Math.min(1, dt / 0.25);
      const ds = Math.min(this.v * dt, JOULE.h - this.s);
      this.s += ds; this.W += F * ds; q = F * (1 - JOULE.fric) * ds;
      const a = (ds * JOULE.ratio) / JOULE.drum; this.spin += a; this.drum += a;
      if (this.s >= JOULE.h - 1e-9) { this.done++; this.v = 0; this.tr = 0; this.phase = this.done < this.o.n ? 'rewind' : 'rest'; }
    } else if (this.phase === 'rewind') {
      // tolto il perno, la manovella riavvolge le corde senza muovere le pale
      this.tr += dt;
      const k = Math.min(1, this.tr / JOULE.rewind), s = JOULE.h * (1 - k * k * (3 - 2 * k));
      this.drum += ((s - this.s) * JOULE.ratio) / JOULE.drum; this.s = s;
      if (k >= 1) { this.s = 0; this.phase = 'fall'; }
    } else if (this.phase === 'rest') this.tr += dt;
    const qa = JOULE.UA * (this.T - this.o.Ta) * dt;
    this.Q += q; this.loss += qa;
    this.T += (q - qa) / this.C;
    this.Tp += ((this.T - this.Tp) * dt) / 8;
  }
  get settled() { return this.phase === 'rest' && this.tr > 50; }
  energy() {
    const b = this.base || { T: this.T }, d = this.T - b.T, out = [], inn = [{ name: 'lavoro dei pesi', v: this.W, key: 'hot' }];
    out.push({ name: 'acqua', v: Math.max(0, this.o.mw * CW * d), key: 'water' }, { name: 'recipiente', v: Math.max(0, JOULE.Cv * d), key: 'cup' }, { name: 'carrucole', v: this.W - this.Q, key: 'melt' });
    (this.loss >= 0 ? out : inn).push({ name: this.loss >= 0 ? 'disperso' : 'dall\'aria', v: Math.abs(this.loss), key: 'loss' });
    return { inn, out };
  }
  /** Joule per caloria: lavoro, tolto l'attrito delle carrucole, diviso le calorie ricevute da acqua e recipiente. */
  derive(dT) { return (this.W * (1 - JOULE.fric)) / ((this.C / CAL) * dT); }
}

// ─────────────────────────── il bicchiere che versa ───────────────────────────
/** Un bicchiere cilindrico inclinato di th: a che quota sta la superficie di una frazione f di volume. I punti interni
 *  si ordinano per quota: la superficie sta sopra la frazione f di essi. Quote rispetto al centro del bicchiere. */
export class Tilting {
  constructor(r, H, n = 900) {
    Object.assign(this, { r, H, n }); this.p = [];
    for (let i = 1; i <= n; i++) { const a = 2 * Math.PI * ((i * 0.8191725) % 1), q = r * Math.sqrt((i * 0.6710436) % 1); this.p.push([q * Math.cos(a), H * (((i * 0.5497005) % 1) - 0.5)]); }
    this.buf = new Float64Array(n);
    // per ogni frazione, l'inclinazione a cui la superficie arriva al bordo
    this.table = Array.from({ length: 41 }, (_, k) => { const f = k / 40; let a = 0, b = Math.PI * 0.62; for (let j = 0; j < 22; j++) { const m = (a + b) / 2; if (this.level(f, m) < this.lip(m)[1]) a = m; else b = m; } return (a + b) / 2; });
  }
  /** Il punto più basso del bordo, dalla parte verso cui si inclina (x verso destra). */
  lip(th) { const c = Math.cos(th), s = Math.sin(th); return [this.r * c + (this.H / 2) * s, -this.r * s + (this.H / 2) * c]; }
  level(f, th) {
    const c = Math.cos(th), s = Math.sin(th), { p, buf, n } = this;
    for (let i = 0; i < n; i++) buf[i] = -p[i][0] * s + p[i][1] * c;
    buf.sort();
    return buf[Math.min(n - 1, Math.max(0, Math.floor(f * n)))];
  }
  angle(f) { const x = Math.min(1, Math.max(0, f)) * 40, i = Math.min(39, Math.floor(x)); return this.table[i] + (this.table[i + 1] - this.table[i]) * (x - i); }
}
