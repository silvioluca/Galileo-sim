// physics.js — la macchina di Wimshurst, settore per settore.
// Due dischi isolanti girano in versi opposti; su ciascuno N settori di alluminio. Le spazzole di ogni barra
// neutralizzatrice collegano due settori opposti dello stesso disco proprio mentre passano davanti a settori carichi
// dell'altro disco: per induzione prendono carica di segno opposto a quella che hanno di fronte. I pettini, a destra e
// a sinistra, raccolgono la carica dei settori che passano e la portano ai terminali, alle bottiglie di Leida e alle
// sfere dello spinterometro. Nessuna grafica qui. Unità SI.

export const K = 8.988e9, EPS0 = 8.854e-12;

// ───────────────────────── dove stanno le cose (metri) ─────────────────────────
export const DISK = { R: 0.165, y: 0.32, gap: 0.012, t: 0.004, n: 24, r0: 0.085, r1: 0.15 };
/** La barra neutralizzatrice davanti (disco A) e quella dietro (disco B): angolo della retta delle spazzole. */
export const BARS = { A: Math.PI / 4, B: -Math.PI / 4 };
/** I pettini: a destra (angolo 0) e a sinistra (π). */
export const COMBS = { R: 0, L: Math.PI };
/** Le sfere dello spinterometro: raggio, altezza, quanto stanno davanti ai dischi. */
export const BALLS = { a: 0.0125, y: 0.56, z: 0.07 };
export const RATIO = 2.5;                  // giri dei dischi per ogni giro della manovella

// ───────────────────────── i parametri ─────────────────────────
export const QMAX = 30e-9;                 // carica di un settore oltre cui l'aria intorno ai bordi cede
export const KAPPA = 1.42;                 // guadagno dell'induzione alle spazzole (aria secca)
export const ETA = 0.85;                   // frazione dell'eccesso di carica che il pettine porta via
export const CR = 0.45e-12;                // capacità di un settore verso il pettine
export const CT = 12e-12;                  // capacità di un terminale (pettine, asta, sfera) verso terra
export const CJAR = 160e-12;               // una bottiglia di Leida
export const CO = 6e-12;                   // armature esterne delle bottiglie, verso terra
export const KCOR = 3e-15;                 // corrente di corona dalle sfere sopra la soglia (A/V²)
export const RESIDUAL = 0.03;              // la frazione di tensione che resta dopo la scintilla
export const EPROP = 1.0e6;                // campo medio che serve alla scarica per attraversare tutto il tratto d'aria (V/m)

/** Campo a cui l'aria cede sulla superficie di una sfera di raggio r (Peek). */
export const peek = (r, m = 1) => 3.0e6 * m * (1 + 0.3 / Math.sqrt(r * 100));
/** Resistenza di dispersione di un terminale e tempo di vita della carica sui settori, secondo l'umidità. */
export const leakR = (h) => 2e13 * Math.exp(-(h - 20) / 11);
export const sectorTau = (h) => 400 * Math.exp(-(h - 20) / 11);
/** Con l'aria umida i settori si scaricano sulle superfici e il guadagno cala. */
export const gain = (h) => KAPPA * (1 - 0.32 * Math.min(1, Math.max(0, (h - 45) / 45)));

/** Due sfere uguali (raggio a, centri a distanza D): il campo sull'asse, per la sfera 1 a 1 V e la 2 a terra. */
function images(a, D) {
  const c = [{ x: 0, q: 4 * Math.PI * EPS0 * a, s: 1 }];
  let cur = c[0];
  for (let i = 0; i < 800; i++) {
    let nx;
    if (cur.s === 1) { const s = D - cur.x; nx = { x: D - (a * a) / s, q: (-cur.q * a) / s, s: 2 }; }
    else { const s = cur.x; nx = { x: (a * a) / s, q: (-cur.q * a) / s, s: 1 }; }
    c.push(nx); cur = nx;
    if (Math.abs(nx.q) < 1e-7 * c[0].q) break;
  }
  const E = (x) => { let e = 0; for (const q of c) { const d = x - q.x; e += (K * q.q * Math.sign(d)) / (d * d); } return e; };
  return { eSelf: E(a), eFar: E(D - a) };
}
/** Lo spinterometro: d distanza fra le superfici. Restituisce il campo sulla sfera sinistra per (V_L, V_R). */
export function gapGeometry(d) {
  const a = BALLS.a, g = images(a, 2 * a + Math.max(d, 1e-4));
  // la sfera sinistra a V_L, la destra a V_R: campo nel punto di sinistra affacciato all'altra
  const Vs = (peek(a) / (g.eSelf + g.eFar)) * 2;
  return { d, field: (VL, VR) => Math.abs(VL * g.eSelf - VR * g.eFar), Vs, Vb: Math.max(Vs, EPROP * d) };
}
/** La tensione di scarica fra le due sfere, per ogni distanza (curva teorica, sfere a ±V/2). */
export function breakdownCurve(d0 = 0.002, d1 = 0.1, n = 60) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const d = d0 + ((d1 - d0) * i) / n; pts.push([d, gapGeometry(d).Vb]); }
  return pts;
}

// ───────────────────────── la macchina ─────────────────────────
const TAU = 2 * Math.PI, wrap = (x) => ((x % TAU) + TAU) % TAU;

export class Machine {
  constructor(seed = 1) {
    const n = DISK.n;
    this.n = n; this.pitch = TAU / n;
    this.phA = 0; this.phB = this.pitch / 2;           // fase dei due dischi
    this.qA = new Float64Array(n); this.qB = new Float64Array(n);
    this.QL = 0; this.QR = 0; this.Qo = 0;              // cariche dei terminali e delle armature esterne
    this.w = 0; this.t = 0; this.turns = 0;
    this.sparks = []; this.nSpark = 0; this.spark = null; this.lastSpark = null;
    this.I = { comb: 0, leak: 0, corona: 0, spark: 0 };
    this._seed = seed;
    this.residue();
    this.setGap(0.03, true);
  }
  _rnd() { this._seed = (this._seed * 16807) % 2147483647; return (this._seed - 1) / 2147483646; }
  /**
   * Le cariche lasciate sui settori dall'ultima volta: pochi picocoulomb, disposti a quadranti come quando la macchina
   * girava (un segno fra spazzola e spazzola), più un po' di disordine. Il segno è a caso. Senza questa traccia
   * la macchina può partire con più zone di carica che girano, e i pettini raccolgono poco.
   */
  residue() {
    const b = this._rnd() < 0.5 ? -1 : 1, noise = 0.5;
    for (let i = 0; i < this.n; i++) {
      const aA = this.phA + i * this.pitch, aB = this.phB + i * this.pitch;
      this.qA[i] = (-b * Math.cos(aA - (3 * Math.PI) / 4) + noise * (this._rnd() - 0.5)) * 2e-12;
      this.qB[i] = (b * Math.cos(aB - Math.PI / 4) + noise * (this._rnd() - 0.5)) * 2e-12;
    }
  }
  setGap(d) { this.gap = gapGeometry(d); }
  /** I potenziali dei terminali (e delle armature esterne) dalle cariche; jars: bottiglie collegate. */
  potentials(jars) {
    if (!jars) return { VL: this.QL / CT, VR: this.QR / CT, Vo: 0 };
    // Q_L = CT V_L + CJ (V_L − V_o);  Q_R = CT V_R + CJ (V_R − V_o);  Q_o = CO V_o + CJ (2V_o − V_L − V_R)
    const a = CT + CJAR, J = CJAR;
    const det = (CO + 2 * J) - (2 * J * J) / a;
    const Vo = (this.Qo + (J * (this.QL + this.QR)) / a) / det;
    return { VL: (this.QL + J * Vo) / a, VR: (this.QR + J * Vo) / a, Vo };
  }
  /** Mette le cariche dei terminali in modo che abbiano i potenziali dati (armature esterne con carica Qo fissa). */
  _setV(VL, VR, jars) {
    if (!jars) { this.QL = CT * VL; this.QR = CT * VR; return; }
    const J = CJAR, Vo = (this.Qo + J * (VL + VR)) / (CO + 2 * J);
    this.QL = CT * VL + J * (VL - Vo); this.QR = CT * VR + J * (VR - Vo);
  }

  /** La carica del disco che sta davanti all'angolo a (dalla parte dell'altro disco). */
  _facing(q, ph, a) {
    let f = 0;
    for (let k = 0; k < this.n; k++) {
      let d = wrap(a - (ph + k * this.pitch)); if (d > Math.PI) d -= TAU;
      const w = 1 - Math.abs(d) / this.pitch;
      if (w > 0) f += q[k] * w;
    }
    return f;
  }
  /** Spazzole della barra (angolo a) sul disco q, di fronte al disco p. */
  _neutralize(q, ph, p, php, i, a, kap) {
    const j = (i + this.n / 2) % this.n;
    const fi = this._facing(p, php, a), fj = this._facing(p, php, a + Math.PI), S = q[i] + q[j];
    const lim = (x) => QMAX * Math.tanh(x / QMAX);
    q[i] = lim((S + kap * (fj - fi)) / 2); q[j] = lim((S - kap * (fj - fi)) / 2);
  }

  /**
   * in: { crank (giri/s della manovella, segno = verso), brushes, jars, hum (%) }
   */
  step(dt, inp) {
    this.spark = null;
    this._jars = inp.jars;
    if (inp.jars !== this._jarsPrev) {
      // collegando o scollegando le armature esterne, la carica dei terminali resta dov'è
      this._jarsPrev = inp.jars; this.Qo = 0;
    }
    const wGoal = inp.crank * RATIO * TAU;
    this.w += (wGoal - this.w) * (1 - Math.exp(-dt / 0.35));
    const kap = gain(inp.hum), tauS = sectorTau(inp.hum), Rl = leakR(inp.hum), Vc = peek(BALLS.a) * BALLS.a;
    const n = Math.max(1, Math.ceil((Math.abs(this.w) * dt) / (this.pitch / 3)));
    const h = dt / n, dec = Math.exp(-h / tauS);
    let Icomb = 0, Ileak = 0, Icor = 0;
    for (let s = 0; s < n; s++) {
      const dA = this.w * h, dB = -this.w * h;          // visto da davanti: il disco davanti gira in senso antiorario, quello dietro orario
      const stations = [];
      for (let k = 0; k < this.n; k++) {
        for (const [disk, ph, d] of [['A', this.phA, dA], ['B', this.phB, dB]]) {
          const a0 = ph + k * this.pitch;
          const hit = (st) => { const x = d > 0 ? wrap(st - a0) : wrap(a0 - st); return x > 0 && x <= Math.abs(d); };
          if (inp.brushes && hit(BARS[disk]) ) stations.push({ disk, k, type: 'bar' });
          if (hit(COMBS.R)) stations.push({ disk, k, type: 'R' });
          if (hit(COMBS.L)) stations.push({ disk, k, type: 'L' });
        }
      }
      this.phA = wrap(this.phA + dA); this.phB = wrap(this.phB + dB);
      const { VL, VR } = this.potentials(inp.jars);
      for (const st of stations) {
        const q = st.disk === 'A' ? this.qA : this.qB;
        if (st.type === 'bar') {
          if (st.disk === 'A') this._neutralize(this.qA, this.phA, this.qB, this.phB, st.k, BARS.A, kap);
          else this._neutralize(this.qB, this.phB, this.qA, this.phA, st.k, BARS.B, kap);
        } else {
          const V = st.type === 'R' ? VR : VL, dq = ETA * (q[st.k] - CR * V);
          q[st.k] -= dq;
          if (st.type === 'R') this.QR += dq; else this.QL += dq;
          Icomb += Math.abs(dq) / dt / 2;
        }
      }
      for (let k = 0; k < this.n; k++) { this.qA[k] *= dec; this.qB[k] *= dec; }
      // dispersione e corona dei terminali
      const P = this.potentials(inp.jars);
      for (const side of ['L', 'R']) {
        const V = side === 'L' ? P.VL : P.VR, aV = Math.abs(V);
        const il = V / Rl, ic = aV > Vc ? Math.sign(V) * KCOR * aV * (aV - Vc) : 0;
        if (side === 'L') this.QL -= (il + ic) * h; else this.QR -= (il + ic) * h;
        Ileak += Math.abs(il) / n / 2; Icor += Math.abs(ic) / n / 2;
      }
    }
    this.turns += (Math.abs(this.w) * dt) / TAU;
    // i settori passano uno alla volta: la corrente dei pettini è mediata su un quarto di secondo
    const ka = 1 - Math.exp(-dt / 0.25);
    this.I.comb += (Icomb - this.I.comb) * ka; this.I.leak = Ileak; this.I.corona += (Icor - this.I.corona) * ka;
    // la scintilla
    const P = this.potentials(inp.jars), dV = P.VR - P.VL, d = this.gap.d;
    if (d < 0.0008) { if (Math.abs(dV) > 1000) this._fire(P, inp.jars, d); }
    else if ((this.gap.field(P.VL, P.VR) >= peek(BALLS.a) || this.gap.field(P.VR, P.VL) >= peek(BALLS.a)) && Math.abs(dV) >= EPROP * d) this._fire(P, inp.jars, d);
    this.I.spark += ((this.spark ? Math.abs(this.spark.q) / dt : 0) - this.I.spark) * (1 - Math.exp(-dt / 2));
    this.t += dt;
  }
  _fire(P, jars, d) {
    const dV = P.VR - P.VL, E0 = this.energy(jars);
    // la scintilla unisce i due terminali finché la tensione fra loro scende quasi a zero
    const Qtot = this.QL + this.QR, QR0 = this.QR;
    const keep = d < 0.0008 ? 0 : RESIDUAL * dV;
    // con le armature fisse (Qo), cerchiamo V_L, V_R con V_R − V_L = keep e Q_L + Q_R = Qtot
    let lo = -1e6, hi = 1e6;
    for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; this._setV(m, m + keep, jars); if (this.QL + this.QR > Qtot) hi = m; else lo = m; }
    const q = QR0 - this.QR;
    this.spark = { V: dV, d, q, E: Math.max(0, E0 - this.energy(jars)), jars };
    this.lastSpark = { ...this.spark, t: this.t };
    this.nSpark++;
    if (d >= 0.003) { this.sparks.push({ d, V: Math.abs(dV) }); if (this.sparks.length > 400) this.sparks.shift(); }
  }
  /** L'energia immagazzinata nei terminali e nelle bottiglie. */
  energy(jars) {
    const P = this.potentials(jars);
    let U = 0.5 * CT * (P.VL * P.VL + P.VR * P.VR);
    if (jars) U += 0.5 * CJAR * ((P.VL - P.Vo) ** 2 + (P.VR - P.Vo) ** 2) + 0.5 * CO * P.Vo * P.Vo;
    return U;
  }
  /** Capacità vista fra i due terminali. */
  cBetween(jars) { return jars ? CT / 2 + CJAR / 2 : CT / 2; }
  /** Ampiezza della carica sui settori (media dei valori assoluti). */
  sectorLevel() { let s = 0; for (let k = 0; k < this.n; k++) s += Math.abs(this.qA[k]) + Math.abs(this.qB[k]); return s / (2 * this.n); }
  /** Tutto scarico (con la pinza di scarica): terminali, bottiglie e, se all, anche i settori. */
  discharge(all) { this.QL = this.QR = this.Qo = 0; if (all) { this.qA.fill(0); this.qB.fill(0); } }
}
