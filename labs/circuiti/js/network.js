// network.js — la basetta e il circuito che ci si monta sopra.
//
// La basetta (breadboard) da 830 punti: 63 colonne; in ogni colonna i cinque fori a–e sono collegati fra loro da una
// lamina di bronzo fosforoso sotto la plastica, e così i cinque f–j; il solco centrale separa le due metà. Lungo i
// bordi corrono le linee di alimentazione, due per parte, con i fori a gruppi di cinque: tutti i fori di una linea
// sono collegati. I fili dei due morsetti della piastra vanno nella linea + (rossa) e nella linea − (blu) in alto.
//
// I componenti: resistori a strato di carbone da 1/4 W (tolleranza 5 %, coefficiente di temperatura −300 ppm/K) e
// ponticelli. I valori veri si calcolano con il metodo dei nodi (le leggi di Kirchhoff); la riduzione a serie e
// parallelo serve per i passaggi da mostrare, quando il circuito la permette.

export const PITCH = 0.00254;
export const NCOL = 63;
export const ROWS = 'abcdefghij';
export const ROWZ = { a: -5.5, b: -4.5, c: -3.5, d: -2.5, e: -1.5, f: 1.5, g: 2.5, h: 3.5, i: 4.5, j: 5.5 };
/** Le quattro linee di alimentazione: in alto la + fuori e la − dentro; in basso il contrario. */
export const RAILS = { 'T+': -9.5, 'T-': -8.5, 'B+': 8.5, 'B-': 9.5 };
export const BOARD_L = 0.1651, BOARD_D = 0.0546, GROOVE = 0.0011;
export const colX = (c) => (c - 32) * PITCH;
/** Le linee hanno i fori a gruppi di cinque, con un posto vuoto fra un gruppo e l'altro. */
export const railHas = (c) => c >= 3 && c <= 61 && (c - 3) % 6 !== 5;
export const T0 = 293.15;

const HOLES = new Map();
/** Un foro dal suo nome: 'b13' (riga b, colonna 13) o 'T+9' (linea + in alto, sopra la colonna 9). */
export function hole(id) {
  let h = HOLES.get(id);
  if (h) return h;
  const r = /^([TB][+-])(\d+)$/.exec(id);
  if (r) {
    const c = Number(r[2]);
    if (!railHas(c)) return null;
    h = { id, col: c, x: colX(c), z: RAILS[r[1]] * PITCH, strip: r[1], s: colX(c), rail: true };
  } else {
    const t = /^([a-j])(\d+)$/.exec(id);
    if (!t) return null;
    const c = Number(t[2]);
    if (c < 1 || c > NCOL) return null;
    const top = t[1] <= 'e';
    h = { id, col: c, x: colX(c), z: ROWZ[t[1]] * PITCH, strip: `C${c}${top ? 't' : 'b'}`, s: ROWZ[t[1]] * PITCH, rail: false, row: t[1] };
  }
  HOLES.set(id, h);
  return h;
}
/** Il foro più vicino al punto (x, z) della basetta, entro mezzo passo; null se non ce n'è. */
export function holeNear(x, z) {
  const c = Math.round(x / PITCH + 32);
  if (c < 1 || c > NCOL || Math.abs(x - colX(c)) > 0.5 * PITCH) return null;
  let best = null, bd = 0.5 * PITCH;
  for (const r of ROWS) { const d = Math.abs(z - ROWZ[r] * PITCH); if (d < bd) { bd = d; best = `${r}${c}`; } }
  if (railHas(c)) for (const k in RAILS) { const d = Math.abs(z - RAILS[k] * PITCH); if (d < bd) { bd = d; best = `${k}${c}`; } }
  return best;
}
/** Dove sta un punto di una striscia: le linee corrono lungo x, le colonne lungo z. */
export function stripPoint(strip, s) {
  if (strip in RAILS) return [s, RAILS[strip] * PITCH];
  return [colX(Number(strip.slice(1, -1))), s];
}

// ───────────────────────── i resistori ─────────────────────────
export const VALUES = [10, 22, 47, 100, 150, 220, 330, 470, 1000, 2200, 4700, 10000];
const COL = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];
/** Le quattro fasce del codice dei colori: due cifre, il moltiplicatore, la tolleranza (oro, 5 %). */
export function bands(R) {
  const e = Math.floor(Math.log10(R) + 1e-9) - 1, two = Math.round(R / 10 ** e);
  return [COL[Math.floor(two / 10)], COL[two % 10], e < 0 ? 'gold' : COL[e], 'gold'];
}
export const RES = { Pmax: 0.25, Rth: 180, tau: 7, tcr: -3e-4, smokeT: T0 + 230, burnT: T0 + 330 };

let serial = 0;
const rand = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Un resistore nuovo fra i fori a e b; il valore vero è dentro la tolleranza, diverso per ogni pezzo. */
export function makeR(R, a, b) {
  const id = ++serial;
  return { type: 'R', id, R, a, b, dev: (rand(id) - 0.5) * 0.05, T: T0, burnt: false, smoke: 0 };
}
export function makeJ(a, b, color = null) { return { type: 'J', id: ++serial, a, b, color }; }
/** La resistenza vera adesso (scaldandosi lo strato di carbone cala un poco). */
export const trueR = (c, ideal) => (ideal ? c.R : c.R * (1 + c.dev) * (1 + RES.tcr * (c.T - T0)));
export function heat(c, P, dt) {
  if (c.burnt) { c.T += (T0 - c.T) * Math.min(1, dt / 10); c.smoke = Math.max(0, c.smoke - dt * 0.2); return; }
  const Tss = T0 + P * RES.Rth;
  c.T += (Tss - c.T) * (1 - Math.exp(-dt / RES.tau));
  c.smoke = c.T > RES.smokeT ? Math.min(1, (c.T - RES.smokeT) / 90) : Math.max(0, c.smoke - dt * 0.3);
  if (c.T > RES.burnT) { c.burnt = true; c.smoke = 1; }
}

// ───────────────────────── il metodo dei nodi ─────────────────────────
function gauss(A, b, n) {
  for (let k = 0; k < n; k++) {
    let p = k, m = Math.abs(A[k * n + k]);
    for (let i = k + 1; i < n; i++) { const v = Math.abs(A[i * n + k]); if (v > m) { m = v; p = i; } }
    if (m < 1e-300) continue;
    if (p !== k) { for (let j = 0; j < n; j++) { const t = A[k * n + j]; A[k * n + j] = A[p * n + j]; A[p * n + j] = t; } const t = b[k]; b[k] = b[p]; b[p] = t; }
    const piv = A[k * n + k];
    for (let i = k + 1; i < n; i++) {
      const f = A[i * n + k] / piv;
      if (!f) continue;
      for (let j = k; j < n; j++) A[i * n + j] -= f * A[k * n + j];
      b[i] -= f * b[k];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s -= A[i * n + j] * x[j]; x[i] = A[i * n + i] ? s / A[i * n + i] : 0; }
  return x;
}
/**
 * Le tensioni dei nodi quando dal morsetto + entra 1 A e dal − (il riferimento) esce. branches: [{u, v, g}] fra nodi
 * qualsiasi (stringhe). Ogni nodo ha anche una piccolissima conduttanza verso il riferimento, così i pezzi staccati
 * non rendono il sistema impossibile. Restituisce la funzione V(nodo) e la resistenza vista dai morsetti.
 */
export function unitSolve(branches, P, N) {
  const idx = new Map([[N, -1]]);
  const at = (k) => { if (!idx.has(k)) idx.set(k, idx.size - 1); return idx.get(k); };
  at(P);
  for (const e of branches) { at(e.u); at(e.v); }
  const n = idx.size - 1, A = new Float64Array(n * n), b = new Float64Array(n);
  for (let i = 0; i < n; i++) A[i * n + i] = 1e-9;
  for (const e of branches) {
    const i = idx.get(e.u), j = idx.get(e.v), g = e.g;
    if (!g || i === j) continue;
    if (i >= 0) A[i * n + i] += g;
    if (j >= 0) A[j * n + j] += g;
    if (i >= 0 && j >= 0) { A[i * n + j] -= g; A[j * n + i] -= g; }
  }
  b[idx.get(P)] = 1;
  const x = gauss(A, b, n);
  const V = (k) => { const i = idx.get(k); return i === undefined || i < 0 ? 0 : x[i]; };
  return { V, Rin: V(P) };
}

/** Le maglie della basetta: i componenti come rami fra le strisce. ideal: valori nominali e ponticelli perfetti. */
export function branchesOf(comps, ideal = false) {
  return comps.map((c) => ({
    c, u: hole(c.a).strip, v: hole(c.b).strip,
    g: c.type === 'J' ? (ideal ? 1e4 : 1 / 0.012) : c.burnt ? 0 : 1 / trueR(c, ideal),
  }));
}

// ───────────────────────── serie e parallelo ─────────────────────────
const flipT = (t) => (t.t === 'R' ? t : t.t === 'S' ? { t: 'S', ch: t.ch.slice().reverse().map(flipT) } : { t: 'P', ch: t.ch.map(flipT) });
const flipE = (e) => ({ u: e.v, v: e.u, tree: flipT(e.tree) });
const ser = (a, b) => ({ t: 'S', ch: [...(a.t === 'S' ? a.ch : [a]), ...(b.t === 'S' ? b.ch : [b])] });
const par = (a, b) => ({ t: 'P', ch: [...(a.t === 'P' ? a.ch : [a]), ...(b.t === 'P' ? b.ch : [b])] });
export const leaves = (t) => (t.t === 'R' ? [t] : t.ch.flatMap(leaves));
export const reqOf = (t) => (t.t === 'R' ? t.R : t.t === 'S' ? t.ch.reduce((s, c) => s + reqOf(c), 0) : 1 / t.ch.reduce((s, c) => s + 1 / reqOf(c), 0));

/**
 * La soluzione «da libro»: valori nominali, fili e strumenti ideali. resistors: i resistori numerati (k = 1, 2, …).
 * kind: 'sp' (si riduce a serie e parallelo: tree), 'bridge' (un ponte: i cinque rami), 'net' (altro), 'short'
 * (i morsetti sono collegati da ponticelli), 'open' (non passa corrente).
 * Per ogni resistore: la corrente e la tensione per 1 V ai morsetti (unit), e perché non conduce (why).
 */
export function theory(comps, resistors) {
  // i ponticelli uniscono le strisce in nodi
  const parent = new Map();
  const find = (k) => { let r = k; while (parent.has(r) && parent.get(r) !== r) r = parent.get(r); return r; };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  for (const c of comps) if (c.type === 'J') union(hole(c.a).strip, hole(c.b).strip);
  const P = find('T+'), N = find('T-');
  const live = resistors.filter((r) => !r.c.burnt);
  const why = new Map();
  for (const r of resistors) if (r.c.burnt) why.set(r.k, 'bruciato');
  if (P === N) {
    for (const r of live) why.set(r.k, 'corto');
    return { kind: 'short', Req: 0, why, unit: new Map() };
  }
  let E = live.map((r) => ({ u: find(hole(r.c.a).strip), v: find(hole(r.c.b).strip), tree: { t: 'R', k: r.k, R: r.c.R, id: r.c.id } }));
  for (const e of E) if (e.u === e.v) why.set(e.tree.k, 'corto');
  // i pezzi non collegati ai morsetti
  const adj = new Map(), seen = new Set([P]), q = [P];
  for (const e of E) { for (const [a, b] of [[e.u, e.v], [e.v, e.u]]) { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b); } }
  while (q.length) { const a = q.pop(); for (const b of adj.get(a) || []) if (!seen.has(b)) { seen.add(b); q.push(b); } }
  for (const e of E) if (!seen.has(e.u) && !why.has(e.tree.k)) why.set(e.tree.k, 'staccato');
  E = E.filter((e) => seen.has(e.u) && e.u !== e.v);
  // il metodo dei nodi, sui nodi uniti
  const sol = unitSolve(E.map((e) => ({ u: e.u, v: e.v, g: 1 / e.tree.R })), P, N);
  const open = !seen.has(N) || !isFinite(sol.Rin) || sol.Rin > 1e8;
  const Req = open ? Infinity : sol.Rin;
  const unit = new Map();
  if (!open) for (const e of E) { const dv = (sol.V(e.u) - sol.V(e.v)) / Req; unit.set(e.tree.k, { V: dv, I: dv / e.tree.R }); }
  if (open) { for (const e of E) if (!why.has(e.tree.k)) why.set(e.tree.k, 'aperto'); return { kind: 'open', Req, why, unit }; }
  // la riduzione
  let changed = true;
  const dead = (e) => { for (const l of leaves(e.tree)) if (!why.has(l.k)) why.set(l.k, 'libero'); };
  while (changed) {
    changed = false;
    for (let i = 0; i < E.length; i++) if (E[i].u === E[i].v) { dead(E[i]); E.splice(i, 1); i--; changed = true; }
    outer: for (let i = 0; i < E.length; i++) {
      for (let j = i + 1; j < E.length; j++) {
        const a = E[i], b = E[j];
        if ((a.u === b.u && a.v === b.v) || (a.u === b.v && a.v === b.u)) {
          const bo = a.u === b.u ? b : flipE(b);
          E[i] = { u: a.u, v: a.v, tree: par(a.tree, bo.tree) }; E.splice(j, 1); changed = true;
          break outer;
        }
      }
    }
    if (changed) continue;
    const deg = new Map();
    for (const e of E) { deg.set(e.u, (deg.get(e.u) || 0) + 1); deg.set(e.v, (deg.get(e.v) || 0) + 1); }
    for (const [w, k] of deg) {
      if (w === P || w === N) continue;
      if (k === 1) { const i = E.findIndex((e) => e.u === w || e.v === w); dead(E[i]); E.splice(i, 1); changed = true; break; }
      if (k === 2) {
        const i = E.findIndex((e) => e.u === w || e.v === w), j = E.findIndex((e, jj) => jj !== i && (e.u === w || e.v === w));
        let a = E[i], b = E[j];
        if (a.u === w) a = flipE(a);
        if (b.v === w) b = flipE(b);
        const ne = { u: a.u, v: b.v, tree: ser(a.tree, b.tree) };
        E = E.filter((_, kk) => kk !== i && kk !== j); E.push(ne); changed = true;
        break;
      }
    }
  }
  if (E.length === 1) {
    const e = E[0].u === P ? E[0] : flipE(E[0]);
    return { kind: 'sp', Req, tree: e.tree, why, unit };
  }
  // il ponte: quattro nodi, cinque rami, nessun ramo diretto fra i morsetti
  const nodes = [...new Set(E.flatMap((e) => [e.u, e.v]))];
  if (E.length === 5 && nodes.length === 4) {
    const [C, D] = nodes.filter((x) => x !== P && x !== N);
    const find2 = (a, b) => { const e = E.find((x) => (x.u === a && x.v === b) || (x.u === b && x.v === a)); return e ? (e.u === a ? e : flipE(e)) : null; };
    const br = { PC: find2(P, C), PD: find2(P, D), CN: find2(C, N), DN: find2(D, N), CD: find2(C, D) };
    if (Object.values(br).every(Boolean)) return { kind: 'bridge', Req, bridge: br, why, unit };
  }
  return { kind: 'net', Req, why, unit, edges: E };
}

/** I passaggi della riduzione, dal basso verso l'alto: per ogni blocco i figli, il tipo, il risultato. */
export function reductionSteps(tree) {
  const out = [];
  const walk = (t) => {
    if (t.t === 'R') return;
    t.ch.forEach(walk);
    out.push(t);
  };
  walk(tree);
  return out;
}
