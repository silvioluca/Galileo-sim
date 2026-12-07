// physics.js — il generatore di Van de Graaff: la carica portata dalla cinghia, quella che se ne va (dispersione nell'aria
// umida, effetto corona dalla cupola e dalla punta, scintille verso la sfera a terra), i piattini che volano via e le
// strisce di carta che si sollevano. La cupola e la sfera di scarica sono due sfere conduttrici: le cariche si trovano
// con il metodo delle immagini. Il banco è un piano a terra. Nessuna grafica qui. Unità SI.

export const K = 8.988e9, EPS0 = 8.854e-12, G = 9.81;

// ───────────────────────── dove stanno le cose (metri) ─────────────────────────
export const BASE = { w: 0.26, h: 0.085, d: 0.2 };
/** La colonna di plexiglas e l'apertura della cupola, in cui la colonna entra. */
export const COL = { r: 0.042, top: 0.5, open: 0.05 };
/** La cinghia: i due rulli (in basso quello del motore) e la larghezza. */
export const BELT = { r: 0.014, y0: BASE.h + 0.034, y1: COL.top + 0.032, w: 0.034 };
/** La sfera di scarica, a terra. */
export const BALL = { a: 0.025 };
/** I piattini di alluminio, impilati sulla cupola. */
export const PLATE = { n: 5, r: 0.062, rb: 0.046, h: 0.014, m: 0.0035, dz: 0.0042, cd: 0.02 };
/** Le strisce di carta velina, incollate in cima alla cupola. */
export const STRIPS = { n: 18, len: 0.15, w: 0.012, th0: 0.2, sig: 1.9e-6 };
/** La punta: un ago d'acciaio avvitato sulla cupola, verso sinistra e in basso. */
export const POINT = { len: 0.07, dir: [-Math.cos(0.5), -Math.sin(0.5), 0], Vp: 10e3, Kp: 3.0e-15 };
export const LAMBDA0 = 2.0e-7;            // carica per metro di cinghia (C/m), in aria secca
export const KC = 4.5e-16;                // corrente di corona della cupola sopra la soglia (A/V²)
export const M_DOME = 0.62;               // fattore di superficie della cupola (giunture, graffi)
export const RESIDUAL = 0.02;             // la frazione di carica che resta dopo una scintilla

/** Altezza del centro della cupola: la sfera poggia sul collare della colonna. */
export const domeY = (R) => COL.top + Math.sqrt(R * R - COL.open * COL.open);
/** Campo a cui l'aria cede sulla superficie di una sfera di raggio r (formula di Peek), con il fattore di superficie m. */
export const peek = (r, m = 1) => 3.0e6 * m * (1 + 0.3 / Math.sqrt(r * 100));
/** La resistenza di dispersione (colonna e aria) secondo l'umidità relativa in %. */
export const leakR = (h) => 3e13 * Math.exp(-(h - 20) / 11);
/** Quanto della carica strofinata resta sulla cinghia: con l'aria umida, meno. */
export const beltFactor = (h) => 1 - 0.5 * Math.min(1, Math.max(0, (h - 50) / 40));

/**
 * Cupola (raggio R, centro nell'origine, potenziale 1 V) e sfera a terra (raggio a, centro in x = D):
 * le cariche immagine sull'asse. Restituisce le cariche (coulomb per volt) con la sfera a cui appartengono.
 */
export function twoSpheres(R, a, D) {
  const c = [{ x: 0, q: 4 * Math.PI * EPS0 * R, s: 1 }];
  if (!(D > 0)) return c;
  let cur = c[0];
  for (let i = 0; i < 600; i++) {
    let nx;
    if (cur.s === 1) { const s = D - cur.x; nx = { x: D - (a * a) / s, q: (-cur.q * a) / s, s: 2 }; }
    else { const s = cur.x; nx = { x: (R * R) / s, q: (-cur.q * R) / s, s: 1 }; }
    c.push(nx); cur = nx;
    if (Math.abs(nx.q) < 1e-7 * c[0].q) break;
  }
  return c;
}
/** Il campo sull'asse in x, per unità di potenziale della cupola. */
const axisField = (ch, x) => { let E = 0; for (const c of ch) { const d = x - c.x; E += (K * c.q * Math.sign(d)) / (d * d); } return E; };

/** Le grandezze della coppia cupola-sfera per un dato raggio e una data distanza fra le superfici (d = null: niente sfera). */
export function geometry(R, d) {
  const yc = domeY(R), a = BALL.a, D = d == null ? 0 : R + d + a;
  const ch = twoSpheres(R, a, D);
  let c1 = 0, c2 = 0; for (const c of ch) if (c.s === 1) c1 += c.q; else c2 += c.q;
  const floor = 1 / (1 - R / (2 * yc));                     // l'immagine nel banco aumenta un po' la capacità
  const g = { R, d, yc, D, ch, C: c1 * floor, qBall: c2 * floor, top: 1 / R };
  if (D) { g.eBall = Math.abs(axisField(ch, D - a)); g.eDome = Math.abs(axisField(ch, R)); g.Vb = peek(a) / g.eBall; }
  // il campo in cima alla cupola (per le strisce e i piattini), per volt
  const E = [0, 0, 0]; fieldAt(g, 1, [0, yc + R + 1e-4, 0], E, 0); g.top = Math.hypot(...E);
  return g;
}
/**
 * Il campo nel punto p (mondo) con la cupola a potenziale V: le cariche sull'asse e le loro immagini sotto il banco,
 * più cariche puntiformi aggiuntive [{p, q}] (i piattini in volo). soft: ammorbidisce vicino alle cariche.
 */
export function fieldAt(g, V, p, out, soft = 0.004, extra) {
  out[0] = out[1] = out[2] = 0;
  const add = (x, y, z, q) => {
    const dx = p[0] - x, dy = p[1] - y, dz = p[2] - z, r2 = dx * dx + dy * dy + dz * dz + soft * soft, k = (K * q) / (r2 * Math.sqrt(r2));
    out[0] += k * dx; out[1] += k * dy; out[2] += k * dz;
  };
  for (const c of g.ch) { add(c.x, g.yc, 0, c.q * V); add(c.x, -g.yc, 0, -c.q * V); }
  if (extra) for (const e of extra) { add(e.p[0], e.p[1], e.p[2], e.q); add(e.p[0], -e.p[1], e.p[2], -e.q); }
  return out;
}
/** La tensione a cui scocca la scintilla verso la sfera, per ogni distanza (curva teorica). */
export function breakdownCurve(R, d0 = 0.005, d1 = 0.3, n = 60) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const d = d0 + ((d1 - d0) * i) / n; pts.push([d, geometry(R, d).Vb]); }
  return pts;
}

// ───────────────────────── i piattini ─────────────────────────
class Plate {
  constructor(i) { this.i = i; this.reset(); }
  reset() { this.state = 'stack'; this.q = 0; this.p = [0, 0, 0]; this.v = [0, 0, 0]; this.rot = [0, 0, 0]; this.w = [0, 0, 0]; this.tilt = 0; }
}

// ───────────────────────── il generatore ─────────────────────────
export class World {
  /** opts: { R, d (null = niente sfera), acc: 'none'|'hair'|'plates'|'point', roller: 'teflon'|'nylon' } */
  constructor(opts) {
    this.Q = 0; this.v = 0; this.t = 0;
    this.sparks = []; this.nSpark = 0; this.spark = null; this.lastSpark = null;
    this.I = { belt: 0, leak: 0, corona: 0, point: 0, spark: 0 };
    this.plates = Array.from({ length: PLATE.n }, (_, i) => new Plate(i));
    this.strips = Array.from({ length: STRIPS.n }, () => ({ a: 0 }));
    this.flame = 0;
    this.configure(opts);
  }
  configure(o) {
    this.o = { ...this.o, ...o };
    const g = geometry(this.o.R, this.o.d);
    // la carica resta, la tensione cambia con la capacità
    this.g = g;
  }
  get V() { return this.Q / this.g.C; }
  get top() { return this.g.yc + this.g.R; }
  /** I piattini ancora sulla pila. */
  get stack() { return this.plates.filter((p) => p.state === 'stack'); }
  resetPlates() { for (const p of this.plates) p.reset(); }
  /** Le cariche puntiformi dei piattini in volo (per il campo). */
  flying() { return this.plates.filter((p) => p.state === 'fly' && p.q).map((p) => ({ p: p.p, q: p.q })); }
  discharge() { this.Q = 0; }

  /** in: { motor, speed (m/s), hum (%), sign (+1/−1) } */
  step(dt, inp) {
    const g = this.g, o = this.o;
    this.spark = null;
    // il motore porta la cinghia alla velocità scelta in mezzo secondo circa
    const vGoal = inp.motor ? inp.speed : 0;
    this.v += (vGoal - this.v) * (1 - Math.exp(-dt / 0.45));
    if (Math.abs(this.v) < 1e-3 && !inp.motor) this.v = 0;
    const lam = LAMBDA0 * beltFactor(inp.hum), Rl = leakR(inp.hum), Vc = peek(g.R, M_DOME) * g.R;
    const n = 6, h = dt / n;
    let Ib = 0, Il = 0, Ic = 0, Ip = 0;
    for (let k = 0; k < n; k++) {
      const V = this.Q / g.C, aV = Math.abs(V), s = Math.sign(V) || 1;
      const ib = inp.sign * lam * this.v;
      const il = V / Rl;
      const ic = aV > Vc ? s * KC * aV * (aV - Vc) : 0;
      const ip = o.acc === 'point' && aV > POINT.Vp ? s * POINT.Kp * aV * (aV - POINT.Vp) : 0;
      this.Q += (ib - il - ic - ip) * h;
      Ib += ib / n; Il += il / n; Ic += ic / n; Ip += ip / n;
    }
    this.I.belt = Ib; this.I.leak = Il; this.I.corona = Ic; this.I.point = Ip;
    // la scintilla verso la sfera a terra
    const V = this.Q / g.C;
    if (o.d != null) {
      if (o.d < 0.0008) { if (Math.abs(V) > 1000) this._fire(V, o.d); this.Q = 0; }
      else if (Math.abs(V) * g.eBall >= peek(BALL.a)) { this._fire(V, o.d); this.Q *= RESIDUAL; }
    }
    this.I.spark += ((this.spark ? Math.abs(this.spark.q) / dt : 0) - this.I.spark) * (1 - Math.exp(-dt / 2));
    // la fiamma della candela: il vento elettrico che esce dalla punta
    this.flame += (Math.min(1, Math.abs(Ip) / 0.9e-6) - this.flame) * (1 - Math.exp(-dt / 0.35));
    // le strisce di carta: si alzano quando la pressione elettrostatica vince il peso
    const Vn = this.Q / g.C, sig = EPS0 * Math.abs(Vn) * g.top;
    const goal = Math.tanh((sig / STRIPS.sig) ** 2);
    for (const s of this.strips) s.a += (goal - s.a) * (1 - Math.exp(-dt / 0.25));
    if (o.acc === 'plates') this._plates(dt);
    this.t += dt;
  }
  _fire(V, d) {
    const q = this.Q * (1 - RESIDUAL);
    this.spark = { V, d, q, E: 0.5 * this.g.C * V * V * (1 - RESIDUAL * RESIDUAL) };
    this.lastSpark = { ...this.spark, t: this.t };
    this.nSpark++;
    if (d >= 0.004) { this.sparks.push({ d, V: Math.abs(V), R: this.g.R }); if (this.sparks.length > 400) this.sparks.shift(); }
  }
  _plates(dt) {
    const g = this.g, st = this.stack;
    // il piattino in cima: vola via quando la forza elettrica vince il peso
    const top = st[st.length - 1], A = Math.PI * PLATE.r * PLATE.r, V = this.Q / g.C, E = Math.abs(V) * g.top;
    if (top && EPS0 * E * E * A >= PLATE.m * G) {
      const q = Math.sign(V) * 2 * EPS0 * E * A;
      this.Q -= q;
      top.state = 'fly'; top.q = q;
      const k = st.length - 1;
      top.p = [0, this.top + 0.002 + k * PLATE.dz, 0];
      // un po' di traverso, mai verso la sfera di scarica
      const az = Math.PI * (0.8 + 0.75 * this._rnd()), tilt = 0.2 + 0.22 * this._rnd();
      top.dir = [Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az)];
      top.v = top.dir.map((x) => x * 0.15);
      top.w = [(this._rnd() - 0.5) * 9, (this._rnd() - 0.5) * 4, (this._rnd() - 0.5) * 9];
    }
    const E3 = [0, 0, 0], ext = this.flying();
    for (const p of this.plates) {
      if (p.state !== 'fly') continue;
      const n = 4, h = dt / n;
      for (let k = 0; k < n; k++) {
        fieldAt(g, this.Q / g.C, p.p, E3, 0.01, ext.filter((e) => e.p !== p.p));
        const sp = Math.hypot(...p.v), F = [p.q * E3[0], p.q * E3[1] - PLATE.m * G, p.q * E3[2]];
        // la spinta elettrica è massima appena staccato e cala con la distanza; l'aria frena
        for (let i = 0; i < 3; i++) { p.v[i] += ((F[i] - PLATE.cd * sp * p.v[i]) / PLATE.m) * h; p.p[i] += p.v[i] * h; }
        for (let i = 0; i < 3; i++) p.rot[i] += p.w[i] * h;
        // non attraversa la cupola
        const dx = p.p[0], dy = p.p[1] - g.yc, dz = p.p[2], r = Math.hypot(dx, dy, dz), rm = g.R + 0.012;
        if (r < rm) { const u = [dx / r, dy / r, dz / r], vn = p.v[0] * u[0] + p.v[1] * u[1] + p.v[2] * u[2]; for (let i = 0; i < 3; i++) { p.p[i] = (i === 1 ? g.yc : 0) + u[i] * rm; if (vn < 0) p.v[i] -= 1.4 * vn * u[i]; } }
        // il pavimento, o il piano della base del generatore
        const onBase = Math.abs(p.p[0]) < BASE.w / 2 + 0.03 && Math.abs(p.p[2]) < BASE.d / 2 + 0.03;
        const floorY = (onBase ? BASE.h : 0) + 0.003;
        if (p.p[1] <= floorY && p.v[1] < 0) { p.p[1] = floorY; p.state = 'down'; p.q = 0; p.onBase = onBase; p.rest = [0, p.rot[1], 0]; break; }
      }
    }
  }
  _rnd() { this._seed = (this._seed || 7) * 16807 % 2147483647; return (this._seed - 1) / 2147483646; }
}
