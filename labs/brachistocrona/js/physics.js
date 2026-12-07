// physics.js — curve, palline sui binari, ricerca della curva più veloce, pendolo cicloidale. Nessuna grafica qui.
//
// Le curve sono quelle del centro della pallina: i binari stanno sotto, a distanza costante. x va a destra, d è la
// profondità sotto la partenza. L'inclinazione φ è positiva in discesa; la curvatura κ = −dφ/ds è positiva dove la curva
// è concava verso l'alto, cioè dove il moto preme la pallina sui binari: N/m = g cos φ + κ v².
export const G = 9.81;

// ─────────────────────────── la pallina e i binari ───────────────────────────
// Pallina d'acciaio da 25 mm su due tondini: appoggia di lato, quindi rotola su un raggio ρ più piccolo di r.
const r = 0.0125, rail = 0.003, gap = 0.008;             // raggio della pallina, dei tondini, mezza distanza fra gli assi
const hc = Math.sqrt((r + rail) ** 2 - gap ** 2);         // dal centro della pallina al piano degli assi dei tondini
const rho = (r * hc) / (r + rail);
export const BALL = {
  r, rail, gap, h: hc, rho, m: 7800 * (4 / 3) * Math.PI * r ** 3,
  k: 0.4 * (r / rho) ** 2,                                // I = k m ρ²
  mus: (0.30 * r) / rho, muk: (0.24 * r) / rho,           // attrito acciaio-alluminio; le due spinte sono oblique: conta μ r/ρ
  crr: 0.0012,                                            // attrito volvente
  e: 0.3,                                                 // rimbalzo se si stacca e ricade
};
BALL.cd = (0.5 * 1.2 * 0.47 * Math.PI * r * r) / BALL.m;  // resistenza dell'aria, per unità di massa e di v²
/** Parametri del moto: ideale (un punto che scivola senza attriti) o reale (la pallina che rotola). */
export const MODES = {
  real: { k: BALL.k, mus: BALL.mus, muk: BALL.muk, crr: BALL.crr, cd: BALL.cd },
  ideal: { k: 0, mus: 0, muk: 0, crr: 0, cd: 0 },
};

// ─────────────────────────── le curve ───────────────────────────
/** Cicloide dal punto di partenza a (L, H): raggio del cerchio generatore R e angolo d'arrivo θ1. */
export function cycloidFit(L, H) {
  let a = 1e-3, b = 2 * Math.PI - 1e-3;
  for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if ((m - Math.sin(m)) / (1 - Math.cos(m)) < L / H) a = m; else b = m; }
  const th = (a + b) / 2;
  return { R: H / (1 - Math.cos(th)), th };
}
/** Spline cubica (naturale) per la curva libera, nella variabile u = (x/L)^(2/3): così la partenza può essere verticale,
 *  come nella cicloide, dove d cresce come x^(2/3). */
export const NP = 5;
export function spline(vals) {
  const n = vals.length - 1, h = 1 / n, c = new Float64Array(n + 1), z = new Float64Array(n + 1), M = new Float64Array(n + 1);
  for (let i = 1; i < n; i++) {
    const p = 4 - c[i - 1];
    c[i] = 1 / p; z[i] = ((6 * (vals[i + 1] - 2 * vals[i] + vals[i - 1])) / (h * h) - z[i - 1]) / p;
  }
  for (let i = n - 1; i > 0; i--) M[i] = z[i] - c[i] * M[i + 1];
  // le pendenze della spline, limitate (filtro di Hyman): fra due punti la curva non può scavalcarli, così non risale mai
  // sopra la partenza; dove i punti sono regolari restano quelle della spline
  const m = new Float64Array(n + 1), de = (i) => (vals[i + 1] - vals[i]) / h;
  for (let i = 0; i <= n; i++) {
    m[i] = i < n ? de(i) - ((2 * M[i] + M[i + 1]) * h) / 6 : de(n - 1) + ((M[n - 1] + 2 * M[n]) * h) / 6;
    if (i === 0) m[i] = Math.min(3 * de(0), Math.max(0.5 * de(0), m[i]));      // mai piatta alla partenza, o la pallina non si muove
    else if (i === n) { const d = de(n - 1); m[i] = Math.sign(d) * Math.min(3 * Math.abs(d), Math.max(0, m[i] * Math.sign(d))); }
    else {
      const l = de(i - 1), r = de(i), lim = 3 * Math.min(Math.abs(l), Math.abs(r));
      if (l * r > 0) m[i] = Math.sign(l) * Math.min(lim, Math.max(0, m[i] * Math.sign(l)));
      else m[i] = l < 0 ? 0 : Math.max(-lim, Math.min(lim, m[i]));       // in cima a una gobba la curva è orizzontale
    }
  }
  return (u) => {
    const i = Math.min(n - 1, Math.max(0, Math.floor(u / h))), t = u / h - i, q = 1 - t;
    const v = q * q * ((1 + 2 * t) * vals[i] + t * h * m[i]) + t * t * ((1 + 2 * q) * vals[i + 1] - q * h * m[i + 1]);
    const dv = (6 * t * q * (vals[i + 1] - vals[i])) / h + q * (1 - 3 * t) * m[i] + t * (3 * t - 2) * m[i + 1];
    return [v, dv];
  };
}
export const knotX = (i) => ((i + 1) / (NP + 1)) ** 1.5;           // ascissa (frazione di L) del punto i
/** Le curve della gara: funzioni p ∈ [0, 1] → [x, d, φ]. pts: profondità dei punti della curva libera, in unità di H. */
export function raceCurve(key, L, H, pts) {
  if (key === 'line') { const f = Math.atan2(H, L); return (p) => [L * p, H * p, f]; }
  if (key === 'arc') {
    // l'arco di Galileo: tangente orizzontale all'arrivo
    const rr = (L * L + H * H) / (2 * H), a0 = Math.asin(Math.min(1, L / rr));
    return (p) => { const a = a0 * (1 - p); return [L - rr * Math.sin(a), H - rr * (1 - Math.cos(a)), a]; };
  }
  if (key === 'cyc') { const { R, th } = cycloidFit(L, H); return (p) => { const t = th * p; return [R * (t - Math.sin(t)), R * (1 - Math.cos(t)), Math.PI / 2 - t / 2]; }; }
  if (key === 'par') return (p) => [L * p * p, H * p, Math.atan2(H, 2 * L * p)];
  if (key === 'elbow') {
    const q = Math.min(0.14, H * 0.4), a = H - q, b = (Math.PI / 2) * q, c = L - q, T = a + b + c;
    return (p) => {
      const s = p * T;
      if (s < a) return [0, s, Math.PI / 2];
      if (s < a + b) { const f = (s - a) / q; return [q * (1 - Math.cos(f)), a + q * Math.sin(f), Math.PI / 2 - f]; }
      return [q + (s - a - b), H, 0];
    };
  }
  const f = spline([0, ...pts, 1]);
  return (p) => { const [v, dv] = f(p); return [L * p ** 1.5, H * v, Math.atan2(H * dv, 1.5 * L * Math.sqrt(p))]; };
}
/** Le conche della tautocrona, da un bordo all'altro, col fondo a x = πR, d = 2R e la stessa curvatura sul fondo, 1/(4R). */
export function bowlCurve(key, R) {
  const w = Math.PI * R;
  if (key === 'cyc') return (p) => { const t = 2 * Math.PI * p; return [R * (t - Math.sin(t)), R * (1 - Math.cos(t)), Math.PI / 2 - t / 2]; };
  if (key === 'arc') { const a0 = Math.asin(Math.PI / 4); return (p) => { const a = a0 * (1 - 2 * p); return [w - 4 * R * Math.sin(a), 2 * R - 4 * R * (1 - Math.cos(a)), a]; }; }
  return (p) => { const x = w * (2 * p - 1); return [w + x, 2 * R - (x * x) / (8 * R), -Math.atan2(x, 4 * R)]; };
}

/** Una curva tabulata: x, d, φ, curvatura e lunghezza percorsa s; post: tratto diritto dopo la fine. */
export class Track {
  constructor(fn, { n = 1600, post = 0 } = {}) {
    const N = n + (post ? 1 : 0);
    this.x = new Float64Array(N + 1); this.d = new Float64Array(N + 1); this.f = new Float64Array(N + 1);
    this.s = new Float64Array(N + 1); this.c = new Float64Array(N + 1);
    for (let i = 0; i <= n; i++) { const [x, d, f] = fn(i / n); this.x[i] = x; this.d[i] = d; this.f[i] = f; if (i) this.s[i] = this.s[i - 1] + Math.hypot(x - this.x[i - 1], d - this.d[i - 1]); }
    this.len = this.s[n]; this.nc = n;
    if (post) { const f = this.f[n]; this.x[N] = this.x[n] + post * Math.cos(f); this.d[N] = this.d[n] + post * Math.sin(f); this.f[N] = f; this.s[N] = this.s[n] + post; }
    // la curvatura è costante su ogni tratto della tabella
    for (let i = 0; i < N; i++) this.c[i] = -(this.f[i + 1] - this.f[i]) / Math.max(1e-9, this.s[i + 1] - this.s[i]);
    this.c[N] = this.c[N - 1];
    this.total = this.s[N]; this.N = N;
  }
  _seek(arr, v) { let a = 0, b = this.N; while (b - a > 1) { const m = (a + b) >> 1; if (arr[m] <= v) a = m; else b = m; } return a; }
  /** Posizione, inclinazione e curvatura alla distanza s. */
  at(s, o = {}) {
    let i = o.i ?? 0;
    if (!(i < this.N && this.s[i] <= s && s <= this.s[i + 1])) i = this._seek(this.s, s);
    const h = this.s[i + 1] - this.s[i], t = h > 0 ? Math.min(1, Math.max(0, (s - this.s[i]) / h)) : 0;
    o.i = i; o.x = this.x[i] + (this.x[i + 1] - this.x[i]) * t; o.d = this.d[i] + (this.d[i + 1] - this.d[i]) * t;
    o.f = this.f[i] + (this.f[i + 1] - this.f[i]) * t; o.c = this.c[i];
    return o;
  }
  /** La distanza s a cui la curva ha ascissa x (le curve vanno sempre verso destra). */
  sAtX(x) { const i = this._seek(this.x, x), h = this.x[i + 1] - this.x[i]; return this.s[i] + (h > 0 ? ((x - this.x[i]) / h) * (this.s[i + 1] - this.s[i]) : 0); }
  /** Tempo di discesa senza attriti da ferma, da s0 a s1 (la pallina che rotola ci mette √(1+k) volte tanto). */
  time(s0 = 0, s1 = this.len) {
    const a = this.at(s0), d0 = a.d;
    let t = 0, v = 0, s = s0;
    for (let i = a.i + 1; i <= this.N && s < s1 - 1e-12; i++) {
      const e = Math.min(this.s[i], s1), de = e === this.s[i] ? this.d[i] : this.at(e).d, w2 = 2 * G * (de - d0);
      if (w2 <= 0) return Infinity;
      const w = Math.sqrt(w2);
      t += (2 * (e - s)) / (v + w); v = w; s = e;           // sul tratto corto l'accelerazione è costante
    }
    return t;
  }
}

// ─────────────────────────── il moto ───────────────────────────
/** Una pallina su una curva: rotola, striscia, o si stacca dai binari dove la curva è troppo convessa. */
export class Ball {
  /** gate: distanza s della fotocellula. stop: distanza s del paracolpi (null: la conca non ne ha). */
  constructor(track, mode, { s0 = 0, gate, stop = null }) { Object.assign(this, { track, mode, s0, gate, stop }); this.reset(); }
  reset() {
    this.s = this.s0; this.v = 0; this.w = 0; this.spin = 0; this.t = 0; this.state = 'held'; this.tGate = null; this.vGate = 0;
    this.flew = false; this.slipped = false; this.slip = false; this.passes = [];
    this.q = this.track.at(this.s0, {}); this.x = this.q.x; this.d = this.q.d; this.vx = this.vd = 0;
  }
  release() { if (this.state === 'held') this.state = 'run'; }
  get speed() { return this.state === 'air' ? Math.hypot(this.vx, this.vd) : Math.abs(this.v); }
  /** Accelerazione lungo la curva e della velocità periferica w = ωρ, nello stato (s, v, w). */
  _acc(s, v, w) {
    const M = this.mode, q = this.track.at(s, this.q), gs = G * Math.sin(q.f), N = Math.max(0, G * Math.cos(q.f) + q.c * v * v);
    const res = M.crr * N, drag = M.cd * v * Math.abs(v);
    if (Math.abs(v) < 2e-4 && Math.abs(gs) <= res) return [0, 0, 0];
    const net = gs - drag - res * Math.sign(v || gs);
    if (M.k === 0) return [net, 0, 0];
    const roll = net / (1 + M.k);
    if (!this.slip) return [roll, roll, M.k * Math.abs(roll) - M.mus * N];
    const u = v - w, dir = Math.sign(Math.abs(u) > 1e-7 ? u : roll), F = M.muk * N * dir;
    return [net - F, F / M.k, 0];
  }
  step(h) {
    if (this.state === 'held' || this.state === 'end') return;
    this.t += h;
    if (this.state === 'air') this._fly(h); else this._run(h);
  }
  _run(h) {
    const M = this.mode, s = this.s, v = this.v, w = this.w;
    let [a, b, over] = this._acc(s, v, w);
    if (over > 0) { this.slip = this.slipped = true; [a, b] = this._acc(s, v, w); }
    const u0 = v - w;
    const [a2, b2] = this._acc(s + (v * h) / 2, v + (a * h) / 2, w + (b * h) / 2);
    this.s = s + v * h + (a2 * h * h) / 2; this.v = v + a2 * h; this.w = M.k ? w + b2 * h : this.v;
    if (this.slip) {
      // la velocità di strisciamento si annulla: riprende a rotolare
      const u1 = this.v - this.w;
      if (Math.abs(u0) > 1e-7 && u0 * u1 <= 0) { this.slip = false; this.v = this.w = (this.v + M.k * this.w) / (1 + M.k); }
    } else if (M.k) this.w = this.v;
    if (M.k) this.spin += (this.w * h) / BALL.rho;          // senza attriti scivola e non gira
    // fotocellula
    if ((s - this.gate) * (this.s - this.gate) < 0 || (this.s === this.gate && s !== this.gate)) this._pass(this.t - h + (h * (this.gate - s)) / (this.s - s), Math.sign(this.s - s));
    if (this.stop !== null && this.s >= this.stop) { this.s = this.stop; this._place(); this.state = 'end'; this.v = this.w = 0; return; }
    if (this.s < 0) { this.s = 0; this.v = this.w = 0; }
    if (this.s > this.track.total) { this.s = this.track.total; this.v = this.w = 0; }
    this._place();
    // senza più appoggio si stacca
    const N = G * Math.cos(this.q.f) + this.q.c * this.v * this.v;
    if (N < -0.02 * G) { this.state = 'air'; this.flew = true; this.vx = this.v * Math.cos(this.q.f); this.vd = this.v * Math.sin(this.q.f); }
  }
  _pass(t, dir) { this.passes.push({ t, dir }); if (this.passes.length > 60) this.passes.shift(); if (this.tGate === null) { this.tGate = t; this.vGate = this.speed; } }
  _place() { const q = this.track.at(this.s, this.q); this.x = q.x; this.d = q.d; }
  _fly(h) {
    const T = this.track, x0 = this.x, gx = T.at(this.gate).x;
    this.x += this.vx * h; this.d += this.vd * h + (G * h * h) / 2; this.vd += G * h;
    if (this.mode.k) this.spin += (this.w * h) / BALL.rho;
    if (x0 < gx && this.x >= gx) this._pass(this.t, 1);
    const xe = this.stop !== null ? T.at(this.stop).x : T.x[T.N];
    if (this.x >= xe) { this.s = this.stop ?? T.total; this._place(); this.state = 'end'; this.v = this.w = 0; return; }
    const s = T.sAtX(this.x), q = T.at(s, this.q);
    if (this.d < q.d) return;
    // ricade: rimbalza, oppure resta appoggiata; l'urto, con l'attrito, cambia anche la rotazione
    const c = Math.cos(q.f), sn = Math.sin(q.f), vt = this.vx * c + this.vd * sn, vn = -this.vx * sn + this.vd * c, M = this.mode;
    if (vn <= 0) return;
    const e = vn * BALL.e > 0.06 ? BALL.e : 0;
    let v = vt, w = this.w;
    if (M.k) { const u = v - w, J = Math.min(M.muk * (1 + e) * vn, (Math.abs(u) * M.k) / (1 + M.k)) * Math.sign(u); v -= J; w += J / M.k; } else w = v;
    this.s = s; this.v = v; this.w = w; this.slip = M.k > 0 && Math.abs(v - w) > 1e-6; this.x = q.x; this.d = q.d;
    if (e) { const out = -e * vn; this.vx = v * c - out * sn; this.vd = v * sn + out * c; } else this.state = 'run';
  }
}

// ─────────────────────────── la ricerca della curva più veloce ───────────────────────────
/** Prova e riprova: sposta un punto alla volta e tiene lo spostamento se il tempo (senza attriti) diminuisce. */
export class Search {
  constructor(L, H, pts) { this.L = L; this.H = H; this.pts = pts.slice(); this.h = 0.12; this.n = 0; this.best = this.time(this.pts); this.hist = [this.best]; this.i = 0; this.gain = false; this.dir = new Array(NP).fill(1); this.done = false; }
  time(pts) { return new Track(raceCurve('free', this.L, this.H, pts), { n: 500 }).time(); }
  /** Un tentativo. Restituisce true se la curva è migliorata. */
  step() {
    if (this.done) return false;
    const i = this.i;
    let ok = false;
    for (const sg of [this.dir[i], -this.dir[i]]) {
      const p = this.pts.slice(); p[i] = Math.max(0.03, p[i] + sg * this.h);
      const t = this.time(p); this.n++;
      if (t < this.best) { this.best = t; this.pts = p; this.dir[i] = sg; ok = this.gain = true; }
      this.hist.push(this.best);
      if (ok) break;
    }
    if (++this.i >= NP) { this.i = 0; if (!this.gain) { this.h /= 2; if (this.h < 4e-4) this.done = true; } this.gain = false; }
    return ok;
  }
}

// ─────────────────────────── i pendoli ───────────────────────────
// Huygens: il filo, lungo ℓ = 4R, si appoggia a due ganasce a forma di cicloide e la sfera percorre una cicloide uguale.
// ψ è l'angolo del tratto libero del filo; la distanza percorsa dal punto più basso è s = 4R sin ψ, e s'' = −(g/ℓ) s.
export const GAMMA = 0.006;                               // smorzamento dell'aria (1/s)
export class Pendulum {
  constructor(kind, ell, deg, damp) { Object.assign(this, { kind, ell, damp }); this.set(deg); }
  set(deg) { this.a0 = (deg * Math.PI) / 180; this.q = this.kind === 'cyc' ? this.ell * Math.sin(this.a0) : this.a0; this.p = 0; this.t = 0; this.T = null; this.T1 = null; this.last = null; this.on = false; }
  _f(q, p) { return (this.kind === 'cyc' ? (-G / this.ell) * q : (-G / this.ell) * Math.sin(q)) - 2 * this.damp * p; }
  step(h) {
    if (!this.on) return;
    const { q, p } = this, k1 = this._f(q, p), q2 = q + (p * h) / 2, p2 = p + (k1 * h) / 2, k2 = this._f(q2, p2);
    const q3 = q + (p2 * h) / 2, p3 = p + (k2 * h) / 2, k3 = this._f(q3, p3), q4 = q + p3 * h, p4 = p + k3 * h, k4 = this._f(q4, p4);
    this.q = q + ((p + 2 * p2 + 2 * p3 + p4) * h) / 6; this.p = p + ((k1 + 2 * k2 + 2 * k3 + k4) * h) / 6; this.t += h;
    // la fotocellula sotto il punto di sospensione misura il tempo fra due passaggi nello stesso verso
    if (q > 0 && this.q <= 0) { const t = this.t - h + (h * q) / (q - this.q); if (this.last !== null) { this.T = t - this.last; if (this.T1 === null) this.T1 = this.T; } this.last = t; }
  }
  /** Angolo del tratto libero del filo. */
  get ang() { return this.kind === 'cyc' ? Math.asin(Math.max(-1, Math.min(1, this.q / this.ell))) : this.q; }
  /** Posizione della sfera rispetto al punto di sospensione: x, profondità d. */
  pos(a = this.ang) {
    if (this.kind !== 'cyc') return [this.ell * Math.sin(a), this.ell * Math.cos(a)];
    const R = this.ell / 4; return [R * (2 * a + Math.sin(2 * a)), R * (3 + Math.cos(2 * a))];
  }
}
/** Il profilo delle ganasce: il punto dove il filo si stacca quando il tratto libero è inclinato di a (a ≥ 0: a destra). */
export const cheek = (R, a) => [R * (2 * a - Math.sin(2 * a)), R * (1 - Math.cos(2 * a))];
/** Periodo del pendolo semplice con ampiezza a (media aritmetico-geometrica) e periodo delle piccole oscillazioni. */
export const smallT = (ell) => 2 * Math.PI * Math.sqrt(ell / G);
export function simpleT(ell, a) { let x = 1, y = Math.cos(a / 2); for (let i = 0; i < 8; i++) [x, y] = [(x + y) / 2, Math.sqrt(x * y)]; return smallT(ell) / x; }
