// physics.js — conduttori in equilibrio elettrostatico, calcolati con le cariche di superficie.
// Ogni conduttore è diviso in piccole tessere; la carica di ogni tessera si trova imponendo che tutte le tessere di uno
// stesso conduttore abbiano lo stesso potenziale. Il banco è un piano conduttore a terra: ogni carica ha la sua immagine
// di segno opposto sotto il piano. Nessuna grafica qui. Unità SI.

export const K = 8.988e9, EPS0 = 8.854e-12, NC = 1e-9, G = 9.81;

// ───────────────────────── le tessere ─────────────────────────
// {x, y, z, nx, ny, nz, A, self, m, shell, lumped}: posizione, normale verso l'esterno (per le lamiere sottili),
// area, termine di auto-potenziale, conduttore di appartenenza.
const disk = (A) => (2 * K) / Math.sqrt(A / Math.PI);          // potenziale al centro di un disco carico uniformemente, per unità di carica

/** Una sfera: n tessere distribuite con la spirale di Fibonacci. */
export function sphere(out, c, R, n, m) {
  const A = (4 * Math.PI * R * R) / n;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996323;
    const nx = r * Math.cos(a), nz = r * Math.sin(a);
    out.push({ x: c[0] + R * nx, y: c[1] + R * y, z: c[2] + R * nz, nx, ny: y, nz, A, self: disk(A), m, shell: false });
  }
}
/** La parete di un cilindro verticale (lamiera sottile: carica dentro e fuori). */
export function wall(out, cx, cz, r, y0, y1, nt, ny, m) {
  const A = ((2 * Math.PI * r) / nt) * ((y1 - y0) / ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nt; i++) {
    const a = ((i + 0.5 + (j % 2) * 0.5) / nt) * 2 * Math.PI, y = y0 + ((j + 0.5) * (y1 - y0)) / ny;
    out.push({ x: cx + r * Math.cos(a), y, z: cz + r * Math.sin(a), nx: Math.cos(a), ny: 0, nz: Math.sin(a), A, self: disk(A), m, shell: true });
  }
}
/** Un disco orizzontale (fondo, coperchio, base) diviso in anelli; up: la faccia «esterna» guarda in alto. */
export function disc(out, cx, y, cz, r, rings, up, m) {
  const dr = r / (rings + 0.5);
  out.push({ x: cx, y, z: cz, nx: 0, ny: up ? 1 : -1, nz: 0, A: Math.PI * (dr / 2) ** 2, self: disk(Math.PI * (dr / 2) ** 2), m, shell: true });
  for (let k = 1; k <= rings; k++) {
    const n = 6 * k, rr = k * dr, A = (Math.PI * ((rr + dr / 2) ** 2 - (rr - dr / 2) ** 2)) / n;
    for (let i = 0; i < n; i++) { const a = ((i + 0.5 * (k % 2)) / n) * 2 * Math.PI; out.push({ x: cx + rr * Math.cos(a), y, z: cz + rr * Math.sin(a), nx: 0, ny: up ? 1 : -1, nz: 0, A, self: disk(A), m, shell: true }); }
  }
}
/** Un'asta sottile da a a b, in n tratti. */
export function rod(out, a, b, rad, n, m) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / n, self = (2 * K * Math.asinh(L / (2 * rad))) / L;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; out.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t, nx: 0, ny: 0, nz: 0, A: 2 * Math.PI * rad * L * n, self, m, shell: false }); }
}
/** Una laminetta verticale (una foglia d'oro): n pezzi uno sotto l'altro. */
export function leaf(out, x, yTop, z, w, h, n, m, tag) {
  const A = (w * h) / n;
  for (let i = 0; i < n; i++) out.push({ x, y: yTop - ((i + 0.5) * h) / n, z, nx: 0, ny: 0, nz: 0, A, self: disk(A), m, shell: false, tag });
}

// ───────────────────────── algebra ─────────────────────────
function luFactor(A, n, piv) {
  for (let i = 0; i < n; i++) piv[i] = i;
  for (let k = 0; k < n; k++) {
    let p = k, mx = Math.abs(A[k * n + k]);
    for (let i = k + 1; i < n; i++) { const v = Math.abs(A[i * n + k]); if (v > mx) { mx = v; p = i; } }
    if (p !== k) { for (let j = 0; j < n; j++) { const t = A[k * n + j]; A[k * n + j] = A[p * n + j]; A[p * n + j] = t; } const t = piv[k]; piv[k] = piv[p]; piv[p] = t; }
    const d = A[k * n + k];
    for (let i = k + 1; i < n; i++) {
      const f = (A[i * n + k] /= d);
      if (f === 0) continue;
      const ri = i * n, rk = k * n;
      for (let j = k + 1; j < n; j++) A[ri + j] -= f * A[rk + j];
    }
  }
}
function luSolve(A, n, piv, b, x) {
  for (let i = 0; i < n; i++) { let s = b[piv[i]]; const r = i * n; for (let j = 0; j < i; j++) s -= A[r + j] * x[j]; x[i] = s; }
  for (let i = n - 1; i >= 0; i--) { let s = x[i]; const r = i * n; for (let j = i + 1; j < n; j++) s -= A[r + j] * x[j]; x[i] = s / A[r + i]; }
  return x;
}
/** Sistema piccolo e denso (Gauss con pivot). */
function smallSolve(M, b) {
  const n = b.length, a = M.map((r, i) => [...r, b[i]]);
  for (let k = 0; k < n; k++) {
    let p = k; for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[p][k])) p = i;
    [a[k], a[p]] = [a[p], a[k]];
    for (let i = k + 1; i < n; i++) { const f = a[i][k] / a[k][k]; for (let j = k; j <= n; j++) a[i][j] -= f * a[k][j]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = a[i][n]; for (let j = i + 1; j < n; j++) s -= a[i][j] * x[j]; x[i] = s / a[i][i]; }
  return x;
}

/**
 * Il potenziale nel punto (x, y, z) per unità di carica della tessera b, con la sua immagine. Una tessera piana non è
 * un punto: la media di 1/r sul suo dischetto aggiunge A/8π · (1 − 3 cos²γ)/r³ (γ: l'angolo fra la normale e la
 * congiungente). Senza questa correzione l'interno di un conduttore chiuso risulta di quasi l'1 % sopra la parete.
 */
function kernel(x, y, z, b) {
  const dx = x - b.x, dy = y - b.y, dz = z - b.z, ey = y + b.y;
  const r2 = dx * dx + dy * dy + dz * dz, r = Math.sqrt(r2);
  let v = 1 / r - 1 / Math.sqrt(dx * dx + ey * ey + dz * dz);
  if (b.nx || b.ny || b.nz) { const c = (dx * b.nx + dy * b.ny + dz * b.nz) / r; v += (b.A / (8 * Math.PI)) * (1 - 3 * c * c) / (r2 * r); }
  return K * v;
}

// ───────────────────────── il sistema dei conduttori ─────────────────────────
/**
 * panels: le tessere (più quelle «concentrate», senza posizione: una capacità verso terra, come l'interno schermato di
 * un elettrometro). members: quanti conduttori. Una sonda (una pallina che si muove) è trattata a parte, come una sola
 * incognita, così che la grossa matrice si fattorizzi solo quando cambia la geometria fissa.
 */
export class Conductors {
  constructor(panels, members) {
    this.P = panels; this.M = members;
    this.N = panels.length;
    this.q = new Float64Array(this.N);
    this.factor();
  }
  /** Ricostruisce e fattorizza la matrice dei coefficienti di potenziale. */
  factor() {
    const P = this.P, n = this.N, A = this.A && this.A.length === n * n ? this.A : new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      const a = P[i];
      for (let j = 0; j < n; j++) {
        const b = P[j];
        let v;
        if (a.lumped || b.lumped) v = i === j ? a.self : 0;
        else if (i === j) v = a.self - K / (2 * a.y);
        else v = kernel(a.x, a.y, a.z, b);
        A[i * n + j] = v;
      }
    }
    this.A = A; this.piv = new Int32Array(n);
    luFactor(A, n, this.piv);
    // la risposta a potenziale unitario di ogni conduttore, senza sonda
    this.u = [];
    const r = new Float64Array(n);
    for (let m = 0; m < this.M; m++) {
      for (let i = 0; i < n; i++) r[i] = P[i].m === m ? 1 : 0;
      this.u.push(luSolve(A, n, this.piv, r, new Float64Array(n)));
    }
    this.w = new Float64Array(n); this.b = new Float64Array(n);
  }
  /**
   * groups: [{ members: [m…], probe: bool, ground: bool, Q }]; probe: { p: [x,y,z], R } oppure null.
   * Scrive le cariche delle tessere in this.q e restituisce { V: [per gruppo], qp: carica della sonda, Qm: [per conduttore] }.
   */
  solve(groups, probe) {
    const n = this.N, P = this.P, G = groups.length;
    let d = 0, bw = 0;
    if (probe) {
      const [px, py, pz] = probe.p;
      for (let i = 0; i < n; i++) {
        const a = P[i];
        if (a.lumped) { this.b[i] = 0; continue; }
        const dx = a.x - px, dy = a.y - py, dz = a.z - pz, ey = a.y + py;
        this.b[i] = K * (1 / Math.sqrt(dx * dx + dy * dy + dz * dz) - 1 / Math.sqrt(dx * dx + ey * ey + dz * dz));
      }
      luSolve(this.A, n, this.piv, this.b, this.w);
      d = K / probe.R - K / (2 * py);
      for (let i = 0; i < n; i++) bw += this.b[i] * this.w[i];
    }
    // per ogni gruppo: le cariche a potenziale unitario (x sulle tessere, y sulla sonda)
    const X = [], Y = [];
    for (const g of groups) {
      const x = new Float64Array(n);
      for (const m of g.members) { const u = this.u[m]; for (let i = 0; i < n; i++) x[i] += u[i]; }
      let y = 0;
      if (probe) {
        let bu = 0; for (let i = 0; i < n; i++) bu += this.b[i] * x[i];
        y = ((g.probe ? 1 : 0) - bu) / (d - bw);
        for (let i = 0; i < n; i++) x[i] -= this.w[i] * y;
      }
      X.push(x); Y.push(y);
    }
    // la matrice delle capacità fra i gruppi
    const C = groups.map((h) => groups.map((g, k) => { let s = 0; for (let i = 0; i < n; i++) if (h.members.includes(P[i].m)) s += X[k][i]; return s + (h.probe ? Y[k] : 0); }));
    const free = groups.map((g, i) => (g.ground ? -1 : i)).filter((i) => i >= 0), V = new Array(G).fill(0);
    if (free.length) { const sol = smallSolve(free.map((h) => free.map((g) => C[h][g])), free.map((h) => groups[h].Q)); free.forEach((h, k) => { V[h] = sol[k]; }); }
    this.q.fill(0);
    let qp = 0;
    for (let g = 0; g < G; g++) { if (!V[g]) continue; const x = X[g]; for (let i = 0; i < n; i++) this.q[i] += V[g] * x[i]; qp += V[g] * Y[g]; }
    const Qm = new Array(this.M).fill(0);
    for (let i = 0; i < n; i++) Qm[P[i].m] += this.q[i];
    this.qp = qp; this.probe = probe;
    return { V, qp, Qm };
  }
  /** Il campo (V/m) nel punto p, scritto in E; restituisce il potenziale. soft: ammorbidisce vicino alle tessere. */
  field(p, E, soft = 0.004) {
    const P = this.P, q = this.q, [px, py, pz] = p;
    let ex = 0, ey = 0, ez = 0, V = 0;
    const add = (x, y, z, c) => {
      const dx = px - x, dy = py - y, dz = pz - z, r2 = dx * dx + dy * dy + dz * dz + soft * soft, r = Math.sqrt(r2), k = (K * c) / (r2 * r);
      ex += k * dx; ey += k * dy; ez += k * dz; V += (K * c) / r;
    };
    for (let i = 0; i < this.N; i++) { const a = P[i]; if (a.lumped || !q[i]) continue; add(a.x, a.y, a.z, q[i]); add(a.x, -a.y, a.z, -q[i]); }
    if (this.probe && this.qp) { const [x, y, z] = this.probe.p; add(x, y, z, this.qp); add(x, -y, z, -this.qp); }
    E[0] = ex; E[1] = ey; E[2] = ez;
    return V;
  }
  /**
   * La carica di una lamiera sottile sta in parte sulla faccia esterna e in parte su quella interna. Il campo appena
   * fuori è E·n + σ/2ε₀, appena dentro E·n − σ/2ε₀ (E: il campo di tutte le altre cariche): da qui le due cariche.
   * Scrive qo e qi (per le tessere «shell»; per le altre qo = q, qi = 0).
   */
  split(qo, qi) {
    const P = this.P, q = this.q, n = this.N;
    for (let i = 0; i < n; i++) {
      const a = P[i];
      if (!a.shell) { qo[i] = q[i]; qi[i] = 0; continue; }
      let En = 0;
      const acc = (x, y, z, c) => { const dx = a.x - x, dy = a.y - y, dz = a.z - z, r2 = dx * dx + dy * dy + dz * dz, r = Math.sqrt(r2); En += ((K * c) / (r2 * r)) * (dx * a.nx + dy * a.ny + dz * a.nz); };
      for (let j = 0; j < n; j++) { if (j === i || P[j].lumped || !q[j]) continue; const b = P[j]; acc(b.x, b.y, b.z, q[j]); acc(b.x, -b.y, b.z, -q[j]); }
      acc(a.x, -a.y, a.z, -q[i]);
      if (this.probe && this.qp) { const [x, y, z] = this.probe.p; acc(x, y, z, this.qp); acc(x, -y, z, -this.qp); }
      const half = q[i] / 2, fn = EPS0 * En * a.A;
      qo[i] = half + fn; qi[i] = half - fn;
    }
  }
}

/** L'angolo di equilibrio (foglie, ago, strisce di carta): tanθ·sin²θ = x². */
export function angleOf(x, max) {
  const y = x * x;
  if (y < 1e-12) return 0;
  const f = (t) => Math.tan(t) * Math.sin(t) ** 2;
  if (f(max) <= y) return max;
  let lo = 0, hi = max;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m) < y) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/** Un indice che insegue il suo angolo di equilibrio come un pendolo smorzato. */
export class Needle {
  constructor(wn, zeta) { this.th = 0; this.w = 0; this.goal = 0; this.wn = wn; this.zeta = zeta; }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.w += (this.wn * this.wn * (this.goal - this.th) - 2 * this.zeta * this.wn * this.w) * h;
      this.th += this.w * h;
      if (this.th < 0) { this.th = 0; if (this.w < 0) this.w = 0; }
    }
  }
}

// ───────────────────────── la disposizione ─────────────────────────
// Tutto sul piano x–y (z = 0 al centro). Il generatore a sinistra; a destra, a distanza «dist», o la gabbia con
// l'elettroscopio o il pozzo con l'elettrometro.
export const GEN = { x: -0.45, y: 0.56, R: 0.1, col: 0.47, Vbreak: 3e6 };
export const SCOPE = { jarR: 0.056, jarTop: 0.168, knob: 0.248, R: 0.014, hinge: 0.093, len: 0.046, w: 0.011, stem: 0.0028 };
export const CAGE = { r: 0.11, h: 0.3, y0: 0.05, disc: 0.118, lift: 0.3, park: 0.31 };
export const PAIL = { r: 0.065, h: 0.16, rim: 0.32, Rp: 0.015 };
export const METER = { dx: 0.26, C: 8e-12, full: 6000 };
export const POST = { dx: -0.2, y: 0.24, r: 0.012 };
export const WAND = { rb: 0.015 };
export const LEAF_Q0 = 1.2e-9;          // la carica sulle foglie che le apre di circa 40°
export const LEAF_MIN = 0.04e-9;        // sotto qualche centesimo di nC la rigidità delle foglie vince: restano chiuse
export const SIGMA_S = 1.9e-6;          // la densità di carica che solleva una striscia di carta velina di 45°
export const STRIPS = {                 // le striscioline incollate in alto sulla gabbia: fuori e dentro
  out: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ a: Math.PI * (0.125 + i / 4), y: 0.26 })),
  in: [0, 1, 2, 3].map((i) => ({ a: Math.PI * (0.25 + i / 2), y: 0.26 })),
  len: 0.07,
};
const CAGE_N = { nt: 16, ny: 7, lid: 2 };

/** Gli insiemi di conduttori: nella gabbia la cupola, la base, l'elettroscopio, la gabbia; nel pozzo la cupola e il pozzo. */
export const MEMBERS = { cage: ['dome', 'base', 'scope', 'cage'], pail: ['dome', 'pail'] };

export class World {
  constructor(exp, dist) {
    this.exp = exp; this.dist = dist; this.xs = GEN.x + dist;
    this.names = MEMBERS[exp]; this.M = this.names.length;
    this.idx = Object.fromEntries(this.names.map((n, i) => [n, i]));
    this.cage = { c: 0, x: this.xs + CAGE.park, dy: 0 };
    const P = [];
    sphere(P, [GEN.x, GEN.y, 0], GEN.R, 72, 0);
    if (exp === 'cage') {
      const S = SCOPE, x = this.xs, y0 = CAGE.y0;
      disc(P, x, y0, 0, CAGE.disc, 3, false, 1);           // la faccia «esterna» del piatto è quella di sotto
      sphere(P, [x, y0 + S.knob, 0], S.R, 12, 2);
      rod(P, [x, y0 + S.hinge + 0.004, 0], [x, y0 + S.knob - S.R, 0], S.stem, 5, 2);
      leaf(P, x - 0.0025, y0 + S.hinge, 0.0015, S.w, S.len, 3, 2, 'leaf');
      leaf(P, x + 0.0025, y0 + S.hinge, -0.0015, S.w, S.len, 3, 2, 'leaf');
      this.c0 = P.length;
      wall(P, 0, 0, CAGE.r, y0, y0 + CAGE.h, CAGE_N.nt, CAGE_N.ny, 3);
      disc(P, 0, y0 + CAGE.h, 0, CAGE.r, CAGE_N.lid, true, 3);
      this.c1 = P.length;
      this.cageRel = P.slice(this.c0, this.c1).map((p) => ({ x: p.x, y: p.y, z: p.z }));
      for (let i = this.c0; i < this.c1; i++) P[i].x += this.cage.x;
      // le striscioline: le tre tessere di parete più vicine, per la densità di carica
      const near = (a, y) => {
        const px = CAGE.r * Math.cos(a), pz = CAGE.r * Math.sin(a), py = y0 + y;
        return this.cageRel.map((p, k) => ({ k: k + this.c0, d: Math.hypot(p.x - px, p.y - py, p.z - pz), wall: P[k + this.c0].ny === 0 })).filter((o) => o.wall).sort((a, b) => a.d - b.d).slice(0, 3);
      };
      this.strips = { out: STRIPS.out.map((s) => ({ ...s, nb: near(s.a, s.y), th: 0 })), in: STRIPS.in.map((s) => ({ ...s, nb: near(s.a, s.y), th: 0 })) };
    } else {
      const x = this.xs, b = PAIL.rim - PAIL.h;
      wall(P, x, 0, PAIL.r, b, PAIL.rim, 16, 8, 1);
      disc(P, x, b, 0, PAIL.r, 3, false, 1);
      P.push({ lumped: true, self: 1 / METER.C, m: 1, shell: false });
      this.post = [x + POST.dx, POST.y, 0];
    }
    this.sys = new Conductors(P, this.M);
    this.P = P; this.N = P.length;
    this.Q = new Float64Array(this.M); this.qp = 0;
    this.Vm = new Float64Array(this.M); this.Vp = 0;
    this.qo = new Float64Array(this.N); this.qi = new Float64Array(this.N);
    this.leaves = new Needle(7, 0.28); this.meter = new Needle(4.5, 0.42);
    this.contacts = { wand: null, probe: null }; this.spark = null; this.t = 0;
  }
  /** La gabbia: c = 0 parcheggiata accanto, 1 sopra l'elettroscopio. Il percorso: su, di lato, giù. */
  setCage(c) {
    if (this.exp !== 'cage') return;
    c = Math.min(1, Math.max(0, c));
    const sm = (a, b) => { const k = Math.min(1, Math.max(0, (c - a) / (b - a))); return k * k * (3 - 2 * k); };
    const x = this.xs + CAGE.park * (1 - sm(0.3, 0.7)), dy = CAGE.lift * (sm(0, 0.3) - sm(0.7, 1));
    if (Math.abs(x - this.cage.x) < 1e-7 && Math.abs(dy - this.cage.dy) < 1e-7) { this.cage.c = c; return; }
    this.cage = { c, x, dy };
    for (let i = this.c0; i < this.c1; i++) { const r = this.cageRel[i - this.c0]; this.P[i].x = r.x + x; this.P[i].y = r.y + dy; }
    this._dirty = true;
  }
  get cageDown() { return this.exp === 'cage' && this.cage.c > 0.999; }
  /** Il contatto (o la scintilla) di una sfera di raggio r nel punto p con un conduttore: il nome, oppure null. */
  touch(p, r, dV = null) {
    const d = Math.hypot(p[0] - GEN.x, p[1] - GEN.y, p[2]) - GEN.R - r;
    if (d < 0.0015) return { m: 'dome', at: d };
    if (dV && d < 0.05 && Math.abs(dV()) / Math.max(d, 1e-4) > GEN.Vbreak) return { m: 'dome', at: d, spark: true };
    if (this.exp === 'pail') {
      const x = this.xs, rho = Math.hypot(p[0] - x, p[2]), b = PAIL.rim - PAIL.h;
      if (p[1] > b - r && p[1] < PAIL.rim + r) {
        if (Math.abs(rho - PAIL.r) < r + 0.0015 && p[1] < PAIL.rim) return { m: 'pail', at: 0 };
        if (Math.hypot(rho - PAIL.r, p[1] - PAIL.rim) < r + 0.0015) return { m: 'pail', at: 0 };
        if (rho < PAIL.r && p[1] - b < r + 0.0015) return { m: 'pail', at: 0, bottom: true };
      }
      if (Math.hypot(p[0] - this.post[0], p[1] - this.post[1], p[2] - this.post[2]) < r + POST.r + 0.0015) return { m: 'ground', at: 0 };
    }
    return null;
  }
  /**
   * inp: { motor, vmax (V), link ('none' | 'ground' | 'dome'), wand: [x,y,z] | null, probe: [x,y,z] | null }
   */
  step(dt, inp) {
    this.t += dt;
    // mentre la gabbia si sposta la matrice si rifà al massimo ogni 70 ms; a gabbia ferma subito
    if (this._dirty && (this.t - (this._ft ?? -1) > 0.07 || this.cage.c === 0 || this.cage.c === 1)) { this.sys.factor(); this._dirty = false; this._ft = this.t; }
    const M = this.M, I = this.idx, PR = M, GR = M + 1, par = Array.from({ length: M + 2 }, (_, i) => i);
    const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    const join = (a, b) => { par[find(a)] = find(b); };
    // i collegamenti
    if (this.exp === 'cage') {
      if (inp.link === 'ground') join(I.base, GR);
      if (inp.link === 'dome') join(I.base, I.dome);
      if (this.cageDown) join(I.cage, I.base);
    }
    this.spark = null;
    const w = inp.wand ? this.touch(inp.wand, WAND.rb, () => this.Vm[0]) : null;
    if (w) { join(I[w.m] ?? GR, GR); if (w.spark) this.spark = { from: inp.wand, r: WAND.rb }; }
    this.contacts.wand = w;
    const probe = inp.probe && this.exp === 'pail';
    const pc = probe ? this.touch(inp.probe, PAIL.Rp, () => this.Vm[0] - this.Vp) : null;
    if (pc) { join(PR, pc.m === 'ground' ? GR : I[pc.m]); if (pc.spark) this.spark = { from: inp.probe, r: PAIL.Rp }; }
    this.contacts.probe = pc;
    // il generatore: la cinghia porta carica finché la cupola non arriva alla tensione massima
    if (inp.motor) { const I0 = (4 * Math.PI * EPS0 * GEN.R * inp.vmax) / 1.8; this.Q[0] += I0 * (1 - this.Vm[0] / inp.vmax) * dt; }
    // i gruppi di conduttori collegati fra loro
    const roots = new Map(), groups = [], gOf = new Array(M + 1);
    const nodes = probe ? M + 1 : M;
    for (let n = 0; n < nodes; n++) {
      const r = find(n);
      if (!roots.has(r)) { roots.set(r, groups.length); groups.push({ members: [], probe: false, ground: find(GR) === r, Q: 0 }); }
      const g = groups[roots.get(r)]; gOf[n] = roots.get(r);
      if (n === PR) { g.probe = true; g.Q += this.qp; } else { g.members.push(n); g.Q += this.Q[n]; }
    }
    const res = this.sys.solve(groups, probe ? { p: inp.probe, R: PAIL.Rp } : null);
    const leak = Math.exp(-dt / 900);
    for (let m = 0; m < M; m++) { this.Q[m] = res.Qm[m] * leak; this.Vm[m] = res.V[gOf[m]]; }
    this.qp = probe ? res.qp * leak : this.qp * leak; this.Vp = probe ? res.V[gOf[PR]] : 0;
    this.groups = groups; this.gOf = gOf;
    // gli strumenti
    this.sys.split(this.qo, this.qi);
    if (this.exp === 'cage') {
      // Gabbia chiusa e niente di carico dentro: per il teorema di Gauss la faccia interna è scarica, l'elettroscopio
      // non ha cariche indotte e il campo dentro è nullo. Le tessere, un po' grossolane, ne lascerebbero qualche
      // centesimo: si mette il valore esatto.
      if (this.cageDown && Math.abs(this.Q[I.scope]) < 1e-14) {
        for (let i = 0; i < this.N; i++) {
          const m = this.P[i].m;
          if (m === I.scope) this.sys.q[i] = 0;
          else if (m === I.cage || m === I.base) { this.qo[i] = this.sys.q[i]; this.qi[i] = 0; }
        }
        this.shielded = true;
      } else this.shielded = false;
      let ql = 0; for (let i = 0; i < this.N; i++) if (this.P[i].tag === 'leaf') ql += this.sys.q[i];
      this.ql = ql;
      this.leaves.goal = angleOf(Math.max(0, Math.abs(ql) - LEAF_MIN) / LEAF_Q0, 80 * Math.PI / 180); this.leaves.step(dt);
      const f = 1 - Math.exp(-dt * 5);
      for (const side of ['out', 'in']) for (const s of this.strips[side]) {
        let sw = 0, sq = 0; for (const n of s.nb) { const k = 1 / (n.d + 0.01); sw += k; sq += (k * (side === 'out' ? this.qo : this.qi)[n.k]) / this.P[n.k].A; }
        s.sigma = sq / sw;
        const goal = Math.min(1.35, Math.atan((s.sigma / SIGMA_S) ** 2));
        s.th += (goal - s.th) * f;
      }
    } else {
      this.meter.goal = Math.min(1, Math.abs(this.Vm[1]) / METER.full) * (80 * Math.PI / 180); this.meter.step(dt);
    }
  }
  /** Carica in eccesso su un conduttore, divisa fra faccia esterna e interna (dalle tessere «shell»). */
  faces(m) {
    let o = 0, i = 0;
    for (let k = 0; k < this.N; k++) if (this.P[k].m === m) { o += this.qo[k]; i += this.qi[k]; }
    return { out: o, in: i };
  }
  /** Scarica tutto (una mano umida su ogni cosa). */
  dischargeAll() { this.Q.fill(0); this.qp = 0; }
}
