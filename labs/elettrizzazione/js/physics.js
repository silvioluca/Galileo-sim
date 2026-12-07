// physics.js — l'elettrizzazione. La bacchetta strofinata e il panno, i due elettroscopi (conduttori in due parti: la
// sfera in alto, le foglie o l'ago in basso), il pendolino e i pezzetti di carta che si polarizzano. Nessuna grafica qui.
// Unità SI: metri, coulomb, volt. Il pavimento e il banco sono a terra: ogni carica ha la sua immagine, di segno opposto,
// specchiata sotto il piano y = 0.

export const K = 8.988e9, EPS0 = 8.854e-12, G = 9.81, NC = 1e-9;

/** La serie triboelettrica, dal materiale che resta più facilmente positivo a quello che resta negativo. */
export const SERIES = [['vetro', 'vetro'], ['capelli', 'capelli'], ['nylon', 'nylon'], ['lana', 'lana'], ['seta', 'seta'], ['carta', 'carta'], ['cotone', 'cotone'], ['ambra', 'ambra'], ['ebanite', 'ebanite'], ['pvc', 'PVC']];
const RANK = Object.fromEntries(SERIES.map(([k], i) => [k, i]));
export const RODS = {
  glass: { name: 'vetro', key: 'vetro', r: 0.0065, L: 0.3 },
  pvc: { name: 'plastica', key: 'pvc', r: 0.0075, L: 0.3 },
};
export const CLOTHS = { silk: { name: 'seta', key: 'seta' }, wool: { name: 'lana', key: 'lana' } };
/** La metà della bacchetta verso la punta è quella strofinata, in NSEG tratti che tengono ognuno la sua carica. */
export const NSEG = 10, RUBBED = 0.5;
const STROKE = 0.22;                     // a ogni passata la carica fa il 22 % della strada verso il massimo

/** Il segno della bacchetta e la carica massima che quel panno le può dare. */
export function tribo(rod, cloth) {
  const a = RANK[RODS[rod].key], b = RANK[CLOTHS[cloth].key], gap = Math.abs(a - b);
  return { sign: a < b ? 1 : -1, Qmax: 64 * NC * (1 - Math.exp(-gap / 2.6)), gap };
}

// ───────────────────────── il campo ─────────────────────────
// Le sorgenti sono tratti carichi uniformemente {ax, ay, az, bx, by, bz, q, s}; un punto ha a = b. s ammorbidisce il
// campo dentro il corpo (il raggio della bacchetta): fuori dal cilindro il campo è quello esatto del filo carico.
function segment(P, ax, ay, az, bx, by, bz, q, soft, E, wantV) {
  const ux = bx - ax, uy = by - ay, uz = bz - az, L = Math.hypot(ux, uy, uz);
  const wx = P[0] - ax, wy = P[1] - ay, wz = P[2] - az;
  if (L < 1e-9) {
    const r2 = wx * wx + wy * wy + wz * wz + soft * soft, r = Math.sqrt(r2), k = (K * q) / (r2 * r);
    E[0] += k * wx; E[1] += k * wy; E[2] += k * wz;
    return wantV ? (K * q) / r : 0;
  }
  const ix = ux / L, iy = uy / L, iz = uz / L, a = wx * ix + wy * iy + wz * iz;
  const px = wx - a * ix, py = wy - a * iy, pz = wz - a * iz, d2 = px * px + py * py + pz * pz + soft * soft;
  const b = a - L, r1 = Math.sqrt(a * a + d2), r2 = Math.sqrt(b * b + d2), lam = (K * q) / L;
  const par = lam * (1 / r2 - 1 / r1), perp = (lam / d2) * (a / r1 - b / r2);
  E[0] += par * ix + perp * px; E[1] += par * iy + perp * py; E[2] += par * iz + perp * pz;
  if (!wantV) return 0;
  const d = Math.sqrt(d2);
  return lam * (Math.asinh(a / d) - Math.asinh(b / d));
}
/** Potenziale (V) e campo (V/m, scritto in E) nel punto P, con le immagini sotto il pavimento. */
export function field(P, src, E, wantV = true) {
  E[0] = 0; E[1] = 0; E[2] = 0;
  let V = 0;
  for (const s of src) {
    if (s.q === 0) continue;
    V += segment(P, s.ax, s.ay, s.az, s.bx, s.by, s.bz, s.q, s.s, E, wantV);
    V += segment(P, s.ax, -s.ay, s.az, s.bx, -s.by, s.bz, -s.q, s.s, E, wantV);
  }
  return V;
}
const T3 = [0, 0, 0], Q3 = [0, 0, 0];
/** Il gradiente di E²/2 (la forza su un dipolo indotto è α ∇(E²)/2), per differenze finite. */
function gradE2(P, src, out) {
  const h = 4e-4;
  for (let i = 0; i < 3; i++) {
    Q3[0] = P[0]; Q3[1] = P[1]; Q3[2] = P[2];
    Q3[i] = P[i] + h; field(Q3, src, T3, false); const a = T3[0] * T3[0] + T3[1] * T3[1] + T3[2] * T3[2];
    Q3[i] = P[i] - h; field(Q3, src, T3, false); const b = T3[0] * T3[0] + T3[1] * T3[1] + T3[2] * T3[2];
    out[i] = (a - b) / (4 * h);
  }
  return out;
}

/**
 * Il dipolo indotto non cresce senza limite: quando il corpo è vicino alla bacchetta quanto è grande, la formula del
 * dipolo non vale più. La forza di polarizzazione (α ∇E²/2) si ferma a qualche volta il peso.
 */
function capPol(gE, alpha, max) {
  const f = alpha * Math.hypot(gE[0], gE[1], gE[2]);
  if (f > max) { const k = max / f; gE[0] *= k; gE[1] *= k; gE[2] *= k; }
}

/** L'angolo delle foglie (o dell'ago): tanθ·sin²θ = (q/q0)², che viene dall'equilibrio fra peso e repulsione. */
export function angleOf(x, max) {
  const y = x * x;
  if (y < 1e-12) return 0;
  const f = (t) => Math.tan(t) * Math.sin(t) ** 2;
  if (f(max) <= y) return max;
  let lo = 0, hi = max;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m) < y) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

// ───────────────────────── l'elettroscopio ─────────────────────────
/**
 * Un conduttore in due parti, la sfera con l'asta (capacità Ck verso terra) e le foglie o l'ago (Cl). La carica totale Q
 * si divide in modo che tutto il conduttore abbia lo stesso potenziale: qk = Ck (V − Vk), ql = Cl (V − Vl), dove Vk e Vl
 * sono i potenziali che le cariche esterne danno lì. shield: quanto del campo esterno arriva alle foglie (la custodia
 * di metallo dell'elettroscopio di Kolbe lo ferma tutto).
 */
export class Scope {
  constructor(o) {
    Object.assign(this, o);
    this.Q = 0; this.qk = 0; this.ql = 0; this.V = 0; this.Vk = 0; this.th = 0; this.w = 0; this.ground = false;
  }
  update(src, dt) {
    const Vk = field(this.top, src, T3), Vl = field(this.bot, src, T3) * this.shield;
    this.Vk = Vk;
    if (this.ground) { this.qk = -this.Ck * Vk; this.ql = -this.Cl * Vl; this.Q = this.qk + this.ql; this.V = 0; }
    else {
      this.Q *= Math.exp(-dt / this.tau);
      this.V = (this.Q + this.Ck * Vk + this.Cl * Vl) / (this.Ck + this.Cl);
      this.qk = this.Ck * (this.V - Vk); this.ql = this.Cl * (this.V - Vl);
    }
    // le foglie (o l'ago) inseguono l'angolo di equilibrio come un pendolo smorzato
    this.goal = angleOf(this.ql / this.q0, this.max);
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.w += (this.wn * this.wn * (this.goal - this.th) - 2 * this.zeta * this.wn * this.w) * h;
      this.th += this.w * h;
      if (this.th < 0) { this.th = 0; if (this.w < 0) this.w = 0; }
    }
  }
  discharge() { this.Q = 0; }
}

// ───────────────────────── il mondo ─────────────────────────
const dist2Seg = (P, A, d, L) => {   // distanza² dal segmento A + d·s, s ∈ [0, L]; restituisce anche s
  const wx = P[0] - A[0], wy = P[1] - A[1], wz = P[2] - A[2];
  const s = Math.min(L, Math.max(0, wx * d[0] + wy * d[1] + wz * d[2]));
  const x = wx - s * d[0], y = wy - s * d[1], z = wz - s * d[2];
  return [x * x + y * y + z * z, s];
};

export class World {
  /**
   * @param {object} L la disposizione: { leaf: {top, bot, R}, kolbe: {top, bot, R}, pivot, thread, ball, board: {y, x0, x1, z0, z1}, bits: [[x, z, size, rot]] }
   */
  constructor(L) {
    this.L = L;
    this.t = 0;
    this.rods = { glass: new Array(NSEG).fill(0), pvc: new Array(NSEG).fill(0) };
    this.strokes = { glass: 0, pvc: 0 };
    this.cloths = { silk: 0, wool: 0 };
    // l'elettroscopio a foglie: sensibile, le foglie sentono un poco anche il campo esterno (dentro il vaso di vetro)
    this.leaf = new Scope({ top: L.leaf.top, bot: L.leaf.bot, R: L.leaf.R, Ck: 2.2e-12, Cl: 1.0e-12, shield: 0.15, q0: 3.6 * NC, max: 1.35, wn: 2 * Math.PI * 1.6, zeta: 0.28, tau: 900 });
    // Kolbe: l'ago dentro la custodia di metallo a terra; capacità maggiore, meno sensibile
    this.kolbe = new Scope({ top: L.kolbe.top, bot: L.kolbe.bot, R: L.kolbe.R, Ck: 2.0e-12, Cl: 6.0e-12, shield: 0, q0: 10 * NC, max: 1.45, wn: 2 * Math.PI * 0.75, zeta: 0.22, tau: 900 });
    this.scopes = { leaf: this.leaf, kolbe: this.kolbe };
    // il pendolino: una pallina di midollo di sambuco ricoperta di grafite (conduttrice), appesa a un filo di seta
    const b = L.ball;
    this.ball = { p: [b.x, b.y, b.z], v: [0, 0, 0], q: 0, a: b.a, m: b.m, touching: false, E: 0, F: 0 };
    // i pezzetti di carta: isolanti, ma umidi quanto basta per caricarsi piano a contatto con la bacchetta
    this.bits = L.bits.map(([x, z, size, rot], i) => ({ p: [x, L.board.y + 0.00015, z], v: [0, 0, 0], q: 0, size, rot, tilt: 0, mode: 'rest', stick: 0, need: 0, s: 0, ang: 0, seed: i * 1.7 + 0.3, m: 1.4e-6 * (size / 0.006) ** 2, alpha: 1.5e-17 * (size / 0.006) ** 3 }));
    this.touch = { leaf: false, kolbe: false };
    this.events = [];
    this.src = [];
  }

  /** Tutte le cariche libere: le due bacchette (a tratti), i due panni (come punti). poses: { glass: {tip, dir}, pvc: …, silk: [x,y,z], wool: … } */
  sources(poses) {
    const src = this.src; src.length = 0;
    for (const k of ['glass', 'pvc']) {
      const R = RODS[k], q = this.rods[k], p = poses[k], ds = (R.L * RUBBED) / NSEG;
      for (let j = 0; j < NSEG; j++) {
        if (q[j] === 0) continue;
        const a = j * ds, b = (j + 1) * ds;
        src.push({ ax: p.tip[0] + p.dir[0] * a, ay: p.tip[1] + p.dir[1] * a, az: p.tip[2] + p.dir[2] * a, bx: p.tip[0] + p.dir[0] * b, by: p.tip[1] + p.dir[1] * b, bz: p.tip[2] + p.dir[2] * b, q: q[j], s: R.r * 0.8 });
      }
    }
    for (const k of ['silk', 'wool']) { const c = poses[k]; if (this.cloths[k]) src.push({ ax: c[0], ay: c[1], az: c[2], bx: c[0], by: c[1], bz: c[2], q: this.cloths[k], s: 0.02 }); }
    return src;
  }

  /** Una passata del panno sulla bacchetta: la carica che prende l'una la perde l'altro. */
  rub(rod, cloth) {
    const { sign, Qmax } = tribo(rod, cloth), q = this.rods[rod], target = (sign * Qmax) / NSEG;
    let moved = 0;
    for (let j = 0; j < NSEG; j++) { const dq = (target - q[j]) * STROKE; q[j] += dq; moved += dq; }
    this.cloths[cloth] -= moved;
    this.strokes[rod]++;
  }
  rodQ(rod) { return this.rods[rod].reduce((s, x) => s + x, 0); }
  dischargeRod(rod) { this.rods[rod].fill(0); this.strokes[rod] = 0; }
  dischargeAll() {
    this.leaf.discharge(); this.kolbe.discharge(); this.ball.q = 0;
    for (const b of this.bits) b.q = 0;
  }

  /**
   * Un passo. active: la bacchetta in mano; poses: le posizioni di bacchette e panni.
   * Restituisce gli eventi (contatti) avvenuti.
   */
  step(dt, active, poses) {
    this.t += dt;
    this.events.length = 0;
    const src = this.sources(poses), R = RODS[active], pose = poses[active], q = this.rods[active];
    // perdite lente: l'aria non è un isolante perfetto
    for (const k of ['glass', 'pvc']) { const f = Math.exp(-dt / 900); this.rods[k].forEach((x, j, a) => { a[j] = x * f; }); }
    for (const k of ['silk', 'wool']) this.cloths[k] *= Math.exp(-dt / 600);
    // il contatto fra la punta e le sfere degli elettroscopi: passa una parte della carica dei tratti vicini
    for (const k of ['leaf', 'kolbe']) {
      const S = this.scopes[k], [d2] = dist2Seg(S.top, pose.tip, pose.dir, R.L), on = Math.sqrt(d2) < S.R + R.r + 0.0008;
      if (on && !this.touch[k]) {
        let moved = 0;
        const ds = (R.L * RUBBED) / NSEG;
        for (let j = 0; j < NSEG; j++) {
          const c = [pose.tip[0] + pose.dir[0] * (j + 0.5) * ds, pose.tip[1] + pose.dir[1] * (j + 0.5) * ds, pose.tip[2] + pose.dir[2] * (j + 0.5) * ds];
          if (Math.hypot(c[0] - S.top[0], c[1] - S.top[1], c[2] - S.top[2]) < S.R + R.r + 0.022) { const dq = 0.4 * q[j]; q[j] -= dq; moved += dq; }
        }
        if (!S.ground) S.Q += moved;
        this.events.push({ kind: 'touch', scope: k, q: moved });
      }
      this.touch[k] = on;
    }
    this.leaf.update(src, dt); this.kolbe.update(src, dt);
    // pendolino e pezzetti di carta, a passi piccoli
    const n = Math.min(24, Math.max(1, Math.ceil(dt / 0.0016))), h = dt / n;
    for (let i = 0; i < n; i++) { this.stepBall(h, src, R, pose, q); this.stepBits(h, src, R, pose, q); }
    return this.events;
  }

  stepBall(h, src, R, pose, q) {
    const B = this.ball, L = this.L, E = [0, 0, 0], gE = [0, 0, 0], alpha = 4 * Math.PI * EPS0 * B.a ** 3;
    field(B.p, src, E, false); gradE2(B.p, src, gE);
    B.E = Math.hypot(E[0], E[1], E[2]);
    capPol(gE, alpha, 8 * B.m * G);
    const F = [B.q * E[0] + alpha * gE[0], B.q * E[1] + alpha * gE[1] - B.m * G, B.q * E[2] + alpha * gE[2]];
    B.F = Math.hypot(alpha * gE[0], alpha * gE[1], alpha * gE[2]);
    const drag = 0.9 * B.m;            // l'aria smorza: si ferma in qualche oscillazione
    for (let k = 0; k < 3; k++) { B.v[k] += (F[k] / B.m - drag / B.m * B.v[k]) * h; B.p[k] += B.v[k] * h; }
    // il filo: la pallina non si allontana dal punto di sospensione più della sua lunghezza
    const P = L.pivot, dx = B.p[0] - P[0], dy = B.p[1] - P[1], dz = B.p[2] - P[2], r = Math.hypot(dx, dy, dz);
    if (r > L.thread) {
      const ux = dx / r, uy = dy / r, uz = dz / r, vr = B.v[0] * ux + B.v[1] * uy + B.v[2] * uz;
      B.p[0] = P[0] + ux * L.thread; B.p[1] = P[1] + uy * L.thread; B.p[2] = P[2] + uz * L.thread;
      if (vr > 0) { B.v[0] -= vr * ux; B.v[1] -= vr * uy; B.v[2] -= vr * uz; }
    }
    // la bacchetta: la pallina non ci entra; al primo contatto prende parte della carica del tratto toccato
    const [d2, s] = dist2Seg(B.p, pose.tip, pose.dir, R.L), d = Math.sqrt(d2), min = R.r + B.a;
    if (d < min) {
      const c = [pose.tip[0] + pose.dir[0] * s, pose.tip[1] + pose.dir[1] * s, pose.tip[2] + pose.dir[2] * s];
      const nx = (B.p[0] - c[0]) / (d || 1), ny = (B.p[1] - c[1]) / (d || 1), nz = (B.p[2] - c[2]) / (d || 1);
      B.p[0] = c[0] + nx * min; B.p[1] = c[1] + ny * min; B.p[2] = c[2] + nz * min;
      const vn = B.v[0] * nx + B.v[1] * ny + B.v[2] * nz;
      if (vn < 0) { B.v[0] -= 1.3 * vn * nx; B.v[1] -= 1.3 * vn * ny; B.v[2] -= 1.3 * vn * nz; }
      if (!B.touching) {
        const j = Math.min(NSEG - 1, Math.floor(s / ((R.L * RUBBED) / NSEG)));
        if (s < R.L * RUBBED) { const dq = (0.2 * q[j] - B.q) * 0.85; B.q += dq; q[j] -= dq; this.events.push({ kind: 'ball', q: dq }); }
      }
      B.touching = true;
    } else if (d > min + 0.002) B.touching = false;
    B.q *= Math.exp(-h / 120);
  }

  stepBits(h, src, R, pose, q) {
    const L = this.L, E = [0, 0, 0], gE = [0, 0, 0], ds = (R.L * RUBBED) / NSEG, top = L.board.y + 0.00015;
    for (const b of this.bits) {
      if (b.mode === 'stuck') {
        // incollato alla bacchetta: la segue; dopo un po' si carica e viene respinto
        const c = rodPoint(pose, b.s), off = b.off;
        b.p[0] = c[0] + off[0]; b.p[1] = c[1] + off[1]; b.p[2] = c[2] + off[2];
        b.stick += h;
        if (b.stick > b.need) {
          const j = Math.min(NSEG - 1, Math.floor(b.s / ds)), on = b.s < R.L * RUBBED ? q[j] : 0;
          const dq = 0.06 * on; b.q += dq; if (b.s < R.L * RUBBED) q[j] -= dq;
          const k = Math.hypot(off[0], off[1], off[2]) || 1;
          const sa = b.seed * 12.9898 + b.stick * 7; b.mode = 'fly'; b.v = [off[0] / k * 0.06 + 0.14 * Math.cos(sa), off[1] / k * 0.06, off[2] / k * 0.06 + 0.14 * Math.sin(sa)]; b.cool = 0.12;
        }
        continue;
      }
      // appoggiato e lontano dalla bacchetta: non c'è niente da calcolare
      if (b.mode === 'rest' && b.q === 0 && dist2Seg(b.p, pose.tip, pose.dir, R.L)[0] > 0.0049) { b.E = 0; b.tilt = 0; continue; }
      field(b.p, src, E, false);
      const near = E[0] * E[0] + E[1] * E[1] + E[2] * E[2] > 1e6;     // sotto 1 kV/m la carta non sente nulla
      if (near) { gradE2(b.p, src, gE); capPol(gE, b.alpha, 4 * b.m * G); } else gE[0] = gE[1] = gE[2] = 0;
      b.E = Math.sqrt(E[0] * E[0] + E[1] * E[1] + E[2] * E[2]);
      const F = [b.q * E[0] + b.alpha * gE[0], b.q * E[1] + b.alpha * gE[1] - b.m * G, b.q * E[2] + b.alpha * gE[2]];
      b.Fup = b.alpha * gE[1] + b.q * E[1];
      if (b.mode === 'rest') {
        // appoggiato: si alza solo se la forza verso l'alto vince il peso
        if (F[1] > 0) { b.mode = 'fly'; b.v = [0, 0, 0]; } else { b.q *= Math.exp(-h / 1.5); if (Math.abs(b.q) < 1e-14) b.q = 0; b.tilt = Math.min(0.5, b.Fup > 0 ? (b.Fup / (b.m * G)) * 0.5 : 0); continue; }
      }
      const drag = (b.m * G) / 0.5;      // velocità limite di caduta: mezzo metro al secondo
      for (let k = 0; k < 3; k++) { b.v[k] += (F[k] - drag * b.v[k]) / b.m * h; b.p[k] += b.v[k] * h; }
      b.cool = Math.max(0, (b.cool || 0) - h);
      // si mette di taglio lungo il campo mentre vola
      b.tilt += (Math.min(1.2, b.E / 2e5) - b.tilt) * Math.min(1, h * 20);
      b.ang += h * (b.seed % 1 - 0.5) * 6;
      // il banco (o il pavimento fuori dal banco)
      const onBoard = b.p[0] > L.board.x0 && b.p[0] < L.board.x1 && b.p[2] > L.board.z0 && b.p[2] < L.board.z1, floor = onBoard ? top : 0.00015;
      if (b.p[1] <= floor) { b.p[1] = floor; b.v = [0, 0, 0]; b.mode = 'rest'; continue; }
      // la bacchetta
      const [d2, s] = dist2Seg(b.p, pose.tip, pose.dir, R.L), d = Math.sqrt(d2), min = R.r + 0.0012;
      if (d < min && !b.cool) {
        const c = rodPoint(pose, s), k = d || 1;
        b.mode = 'stuck'; b.s = s; b.stick = 0; b.need = 0.4 + ((b.seed * 7.31) % 1) * 2.2;
        b.off = [(b.p[0] - c[0]) / k * min, (b.p[1] - c[1]) / k * min, (b.p[2] - c[2]) / k * min];
      }
    }
  }
}
function rodPoint(pose, s) { return [pose.tip[0] + pose.dir[0] * s, pose.tip[1] + pose.dir[1] * s, pose.tip[2] + pose.dir[2] * s]; }
