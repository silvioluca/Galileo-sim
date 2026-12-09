// physics.js — la fisica della corrente di spostamento, senza grafica.
//
// Il condensatore: due dischi di alluminio coassiali, di raggio R e spessore 3 mm, a distanza d, con i fili d'adduzione
// lungo l'asse. Il campo elettrico (bordi compresi) viene dall'equazione di Laplace in coordinate cilindriche, risolta
// una volta per ogni coppia (R, d) su una griglia che si infittisce vicino al bordo delle armature. Da lì vengono la
// capacità vera e il flusso del campo elettrico Φ(ρ, x) attraverso un disco di raggio ρ perpendicolare all'asse.
//
// La legge di Ampère-Maxwell, su una circonferenza di raggio ρ coassiale con le armature:
//     ∮ B · dl = μ₀ (I_conduzione + ε₀ dΦ_E/dt)      ⇒      B(ρ, x) = μ₀ G(ρ, x) I / (2π ρ)
// dove G = (corrente concatenata) / I: tra le armature G = Φ(ρ, x)/Φ_tot (solo corrente di spostamento), oltre le
// armature G = 1 + Φ(ρ, x)/Φ_tot (il filo, più quel poco di flusso che gira attorno al bordo). Tutto il campo è
// quasi statico: a 2 MHz la lunghezza d'onda è 150 m, mille volte il banco.
//
// Il circuito: generatore (50 Ω) → armatura sinistra … armatura destra → resistore di misura R_s → massa. È un RC in
// serie: se ne calcola il regime periodico su un periodo, in forma esatta passo per passo.

export const EPS0 = 8.8541878128e-12, MU0 = 1.25663706212e-6;
export const PLATE_T = 0.003;                      // spessore delle armature
export const R_OUT = 50;                           // uscita del generatore
export const RADII = [0.1, 0.15, 0.2];             // raggio delle armature (m)
export const GAPS = [0.01, 0.02, 0.04];            // distanza fra le armature (m)
export const RS = [100, 1000, 10000];              // resistore di misura (Ω)
export const F_MIN = 1e3, F_MAX = 2e6, A_MAX = 10;
export const WIRE_X = 0.2;                         // dove si mette la sonda attorno al filo (a sinistra)
export const R_PROBE_MAX = 0.4, R_WIRE_MIN = 0.012;
/** La bobina esploratrice e il suo amplificatore: diretto (× 100) o integratore tarato (10 mV per nT). */
export const COIL = { N: 200, r: 0.004 };
COIL.A = Math.PI * COIL.r * COIL.r;
export const GAIN = 100, K_INT = 1e7;
export const NOISE = { int: 4e-4, dir: 3e-4, meter: 1.2e-11 };   // V efficaci su CH2; T efficaci nel lettore
export const TDIVS = [5e-8, 1e-7, 2e-7, 5e-7, 1e-6, 2e-6, 5e-6, 1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4];
export const VDIVS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5];

/** Nodi da a verso b: primo passo h0, poi crescono di q ogni volta; l'ultimo cade esattamente su b. */
function graded(a, b, h0, q) {
  const s = Math.sign(b - a), L = Math.abs(b - a), out = [a];
  let p = 0, h = h0;
  while (p + h < L - 0.5 * h) { p += h; out.push(a + s * p); h *= q; }
  out.push(b);
  return out;
}
const lin = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n);
/** L'indice della cella [k, k+1] di un vettore crescente che contiene v (bloccato agli estremi). */
function cell(arr, v) {
  let lo = 0, hi = arr.length - 2;
  if (v <= arr[0]) return 0;
  if (v >= arr[hi + 1]) return hi;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (arr[m] <= v) lo = m; else hi = m - 1; }
  return lo;
}

/**
 * Il campo del condensatore di raggio R e distanza d, con l'armatura di destra a −1/2 e quella di sinistra a +1/2
 * (1 V fra le due). Si risolve solo la metà x ≥ 0: il piano di mezzo è a potenziale zero.
 */
export function solveField(R, d, t = PLATE_T) {
  const XM = 1.6, PM = 1.6, h0 = d / 20, hf = d / 12;
  const xs = [...lin(0, d / 2, 10), ...lin(d / 2, d / 2 + t, Math.max(2, Math.ceil(t / h0))).slice(1), ...graded(d / 2 + t, XM, h0, 1.12).slice(1)];
  const rs = [...graded(R, 0, hf, 1.15).reverse(), ...graded(R, PM, hf, 1.12).slice(1)];
  const nR = rs.length, nX = xs.length, N = nR * nX;
  const V = new Float64Array(N), fixed = new Uint8Array(N);
  const metal = (i, j) => rs[i] <= R + 1e-12 && xs[j] >= d / 2 - 1e-12 && xs[j] <= d / 2 + t + 1e-12;
  for (let j = 0; j < nX; j++) for (let i = 0; i < nR; i++) {
    const k = j * nR + i;
    if (metal(i, j)) { V[k] = -0.5; fixed[k] = 1; } else if (j === 0 || j === nX - 1 || i === nR - 1) { V[k] = 0; fixed[k] = 1; }
    else if (rs[i] <= R && xs[j] < d / 2) V[k] = -xs[j] / d;
  }
  // i coefficienti dello schema a cinque punti su griglia non uniforme, con il termine (1/ρ) ∂V/∂ρ
  const aE = new Float64Array(N), aW = new Float64Array(N), aN = new Float64Array(N), aS = new Float64Array(N);
  for (let j = 1; j < nX - 1; j++) {
    const hS = xs[j] - xs[j - 1], hN = xs[j + 1] - xs[j];
    for (let i = 0; i < nR - 1; i++) {
      const k = j * nR + i;
      if (fixed[k]) continue;
      let e, w, p;
      if (i === 0) { const h = rs[1]; e = 4 / (h * h); w = 0; p = e; }   // sull'asse: 2 ∂²V/∂ρ²
      else {
        const hW = rs[i] - rs[i - 1], hE = rs[i + 1] - rs[i], r = rs[i];
        e = 2 / (hE * (hE + hW)) + hW / (hE * (hE + hW) * r);
        w = 2 / (hW * (hE + hW)) - hE / (hW * (hE + hW) * r);
        p = 2 / (hE * hW) - (hE - hW) / (hE * hW * r);
      }
      const n = 2 / (hN * (hN + hS)), s = 2 / (hS * (hN + hS));
      p += 2 / (hN * hS);
      aE[k] = e / p; aW[k] = w / p; aN[k] = n / p; aS[k] = s / p;
    }
  }
  // sovrarilassamento successivo, fino a quando il potenziale non si muove più
  const om = 1.9;
  let it = 0;
  for (; it < 20000; it++) {
    let dmax = 0;
    for (let j = 1; j < nX - 1; j++) {
      const row = j * nR;
      for (let i = 0; i < nR - 1; i++) {
        const k = row + i;
        if (fixed[k]) continue;
        const nv = aE[k] * V[k + 1] + (i ? aW[k] * V[k - 1] : 0) + aN[k] * V[k + nR] + aS[k] * V[k - nR];
        const dv = om * (nv - V[k]);
        V[k] += dv;
        if (dv > dmax) dmax = dv; else if (-dv > dmax) dmax = -dv;
      }
    }
    if (dmax < 2e-9) break;
  }
  // il campo nei nodi: Ex = −∂V/∂x, Eρ = −∂V/∂ρ (sulle facce delle armature dal lato dell'aria)
  const Ex = new Float64Array(N), Er = new Float64Array(N);
  const d2 = (vm, v0, vp, hm, hp) => (hm * hm * vp - hp * hp * vm + (hp * hp - hm * hm) * v0) / (hp * hm * (hp + hm));
  for (let j = 0; j < nX; j++) for (let i = 0; i < nR; i++) {
    const k = j * nR + i;
    if (j === 0) { const x1 = xs[1], x2 = xs[2], v1 = V[nR + i], v2 = V[2 * nR + i]; Ex[k] = -(v1 * x2 ** 3 - v2 * x1 ** 3) / (x1 * x2 ** 3 - x2 * x1 ** 3); }
    else if (j === nX - 1) Ex[k] = -(V[k] - V[k - nR]) / (xs[j] - xs[j - 1]);
    else if (metal(i, j)) {
      const inner = !metal(i, j - 1), outer = !metal(i, j + 1);
      Ex[k] = inner ? -(V[k] - V[k - nR]) / (xs[j] - xs[j - 1]) : outer ? -(V[k + nR] - V[k]) / (xs[j + 1] - xs[j]) : 0;
    } else Ex[k] = -d2(V[k - nR], V[k], V[k + nR], xs[j] - xs[j - 1], xs[j + 1] - xs[j]);
    if (i === 0) Er[k] = 0;
    else if (i === nR - 1) Er[k] = -(V[k] - V[k - 1]) / (rs[i] - rs[i - 1]);
    else if (metal(i, j)) Er[k] = metal(i + 1, j) ? 0 : -(V[k + 1] - V[k]) / (rs[i + 1] - rs[i]);
    else Er[k] = -d2(V[k - 1], V[k], V[k + 1], rs[i] - rs[i - 1], rs[i + 1] - rs[i]);
  }
  // il flusso di E (verso +x) attraverso il disco di raggio ρ, alla quota x
  const Phi = new Float64Array(N);
  for (let j = 0; j < nX; j++) {
    let s = 0;
    for (let i = 1; i < nR; i++) {
      const k = j * nR + i;
      s += 0.5 * (Ex[k - 1] * rs[i - 1] + Ex[k] * rs[i]) * 2 * Math.PI * (rs[i] - rs[i - 1]);
      Phi[k] = s;
    }
  }
  const PhiTot = Phi[nR - 1];
  // Φ/ρ² va liscio fino all'asse (dove vale π Ex): si interpola quello, non Φ che lì cresce come ρ²
  const PhiN = new Float64Array(N);
  for (let j = 0; j < nX; j++) for (let i = 0; i < nR; i++) { const k = j * nR + i; PhiN[k] = i === 0 ? Math.PI * Ex[k] : Phi[k] / (rs[i] * rs[i]); }
  const field = { R, d, t, rs, xs, nR, nX, V, Ex, Er, Phi, PhiN, PhiTot, it, C: EPS0 * PhiTot, Cideal: (EPS0 * Math.PI * R * R) / d };
  field.lines = traceLines(field);
  return field;
}

/** Interpolazione bilineare di un campo dei nodi nel punto (ρ, x ≥ 0). */
function bilin(F, arr, r, x) {
  const i = cell(F.rs, r), j = cell(F.xs, x);
  const u = Math.max(0, Math.min(1, (r - F.rs[i]) / (F.rs[i + 1] - F.rs[i]))), v = Math.max(0, Math.min(1, (x - F.xs[j]) / (F.xs[j + 1] - F.xs[j])));
  const k = j * F.nR + i;
  return (1 - v) * ((1 - u) * arr[k] + u * arr[k + 1]) + v * ((1 - u) * arr[k + F.nR] + u * arr[k + F.nR + 1]);
}
/** Quale frazione della corrente del filo è concatenata con la circonferenza di raggio ρ alla quota x. */
export function enclosed(F, r, x) {
  const ax = Math.abs(x), cond = ax > F.d / 2 + F.t / 2 ? 1 : 0;
  if (r <= 0) return cond;
  if (r >= F.rs[F.nR - 1] || ax >= F.xs[F.nX - 1]) return cond;
  return cond + (r * r * bilin(F, F.PhiN, r, ax)) / F.PhiTot;
}
/** B (tesla) a distanza ρ dall'asse, alla quota x, quando nel filo passa la corrente I. */
export const fieldB = (F, r, x, I) => (r <= 1e-6 ? 0 : (MU0 * enclosed(F, r, x) * I) / (2 * Math.PI * r));
/** Lo stesso, nel modello ideale senza bordi (dentro le armature B ∝ ρ, fuori B ∝ 1/ρ). */
export function idealB(R, r, inGap, I) {
  if (r <= 1e-6) return 0;
  return inGap && r < R ? (MU0 * I * r) / (2 * Math.PI * R * R) : (MU0 * I) / (2 * Math.PI * r);
}

/**
 * Le linee del campo elettrico nel semipiano (ρ, x): partono dal piano di mezzo, distanziate in modo che fra due vicine
 * passi lo stesso flusso, e vanno lungo E fino all'armatura di destra; l'altra metà è lo specchio.
 */
function traceLines(F, n = 12) {
  const { R, d, t } = F, out = [];
  const inMetal = (r, x) => r <= R + 2e-4 && x >= d / 2 - 2e-4 && x <= d / 2 + t + 2e-4;
  const dir = (r, x) => { const ex = bilin(F, F.Ex, r, x), er = bilin(F, F.Er, r, x), m = Math.hypot(ex, er) || 1; return [er / m, ex / m]; };
  for (let k = 0; k < n; k++) {
    const frac = Math.min(0.955, (k + 0.5) / n);
    // il raggio dal quale parte la linea, sul piano di mezzo
    let i = 1; while (i < F.nR - 1 && F.Phi[i] / F.PhiTot < frac) i++;
    const f0 = F.Phi[i - 1] / F.PhiTot, f1 = F.Phi[i] / F.PhiTot;
    const r0 = F.rs[i - 1] + ((frac - f0) / Math.max(1e-12, f1 - f0)) * (F.rs[i] - F.rs[i - 1]);
    const pts = [[r0, 0]];
    let r = r0, x = 0;
    for (let s = 0; s < 4000; s++) {
      let hs = Math.min(0.006, 0.06 * Math.hypot(r - R, x - d / 2) + d / 40, t);
      if (r < R + 0.004 && x < d / 2) hs = Math.min(hs, Math.max(1e-4, 0.7 * (d / 2 - x)));   // non scavalcare l'armatura
      const [a1, b1] = dir(r, x), [a2, b2] = dir(Math.max(0, r + 0.5 * hs * a1), Math.max(0, x + 0.5 * hs * b1));
      r = Math.max(0, r + hs * a2); x = x + hs * b2;
      if (x < 0) break;
      if (inMetal(r, x)) { pts.push([Math.min(r, R + PLATE_T / 2), Math.min(Math.max(x, d / 2), d / 2 + t)]); break; }
      pts.push([r, x]);
      if (r > 0.6 || x > 0.6) break;
    }
    out.push({ frac, pts });
  }
  return out;
}

// ───────────────────────── il circuito ─────────────────────────
export function shapeAt(shape, u) {
  u -= Math.floor(u);
  if (shape === 'sine') return Math.sin(2 * Math.PI * u);
  if (shape === 'square') return u < 0.5 ? 1 : -1;
  return u < 0.25 ? 4 * u : u < 0.75 ? 2 - 4 * u : 4 * u - 4;
}
function slopeAt(shape, u) {
  u -= Math.floor(u);
  if (shape === 'sine') return 2 * Math.PI * Math.cos(2 * Math.PI * u);
  if (shape === 'square') return 0;
  return u < 0.25 || u >= 0.75 ? 4 : -4;
}
/**
 * Il regime periodico del circuito RC in serie, su un periodo. s: { shape, A, f, Rs, C, on }.
 * Restituisce i campioni (u = t/T da 0 a 1, non equidistanti: fitti dopo i salti dell'onda quadra) di e, v_C, i, di/dt.
 */
export function waveform(s) {
  const T = 1 / s.f, Rt = R_OUT + s.Rs, tau = Rt * s.C, A = s.on ? s.A : 0, k = tau / T;
  const set = new Set(lin(0, 1, 720).slice(0, -1));
  if (s.shape === 'square') {
    const eps = Math.min(1e-6, 1e-3 * k);
    for (const ue of [0, 0.5]) {
      set.add(ue); set.add(ue + 0.5 - eps);
      for (let g = 0.01; g < 14; g *= 1.35) { const u = ue + g * k; if (u < ue + 0.5 - eps) set.add(u); }
    }
  } else if (s.shape === 'tri') { for (const u of [0.25, 0.75]) set.add(u); }
  const u = Float64Array.from([...set].filter((x) => x >= 0 && x < 1).sort((a, b) => a - b));
  const n = u.length, e = new Float64Array(n), vC = new Float64Array(n), i = new Float64Array(n), di = new Float64Array(n);
  for (let j = 0; j < n; j++) e[j] = A * shapeAt(s.shape, u[j]);
  // da v0 un periodo intero, con la tenuta del primo ordine (esatta per una tensione che varia linearmente nel passo)
  const run = (v0, store) => {
    let v = v0;
    for (let j = 0; j < n; j++) {
      if (store) vC[j] = v;
      const ua = u[j], ub = j + 1 < n ? u[j + 1] : 1, h = (ub - ua) * T;
      const ea = e[j], eb = j + 1 < n ? e[j + 1] : A * shapeAt(s.shape, 1 - 1e-12);
      const sl = (eb - ea) / h, x = Math.exp(-h / tau);
      v = eb - sl * tau + (v - ea + sl * tau) * x;
    }
    return v;
  };
  const b = run(0, false), a = Math.exp(-1 / k);
  const v0 = a < 1 ? b / (1 - a) : 0;
  run(v0, true);
  let i2 = 0, v2 = 0, ipk = 0, vpk = 0;
  for (let j = 0; j < n; j++) {
    i[j] = (e[j] - vC[j]) / Rt;
    di[j] = ((A * slopeAt(s.shape, u[j])) / T - i[j] / s.C) / Rt;
    ipk = Math.max(ipk, Math.abs(i[j])); vpk = Math.max(vpk, Math.abs(vC[j]));
  }
  for (let j = 0; j < n; j++) {
    const h = (j + 1 < n ? u[j + 1] : 1) - u[j], jn = (j + 1) % n;
    i2 += 0.5 * (i[j] * i[j] + i[jn] * i[jn]) * h; v2 += 0.5 * (vC[j] * vC[j] + vC[jn] * vC[jn]) * h;
  }
  // la fase della corrente e di v_C rispetto alla f.e.m. (prima armonica)
  let ie = 0, ic = 0, ee = 0, ec = 0;
  for (let j = 0; j < n; j++) {
    const h = (j + 1 < n ? u[j + 1] : 1) - u[j], w = 2 * Math.PI * u[j];
    ie += i[j] * Math.sin(w) * h; ic += i[j] * Math.cos(w) * h; ee += e[j] * Math.sin(w) * h; ec += e[j] * Math.cos(w) * h;
  }
  return { u, e, vC, i, di, n, T, Rt, tau, Irms: Math.sqrt(i2), Vrms: Math.sqrt(v2), ipk, vpk, phiI: Math.atan2(ic, ie) - Math.atan2(ec, ee) };
}
/** Il valore della forma d'onda w (un campo: 'i', 'vC', 'e', 'di') alla fase u (periodica), interpolando. */
export function sample(w, key, u) {
  u -= Math.floor(u);
  const arr = w[key], k = cell(w.u, u);
  if (u >= w.u[w.n - 1]) { const ua = w.u[w.n - 1], f = (u - ua) / (1 - ua); return arr[w.n - 1] + f * (arr[0] - arr[w.n - 1]); }
  const f = (u - w.u[k]) / (w.u[k + 1] - w.u[k]);
  return arr[k] + f * (arr[k + 1] - arr[k]);
}
