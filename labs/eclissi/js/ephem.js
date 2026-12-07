// ephem.js — dove sono il Sole e la Luna a ogni istante, e quando cadono le eclissi.
// La Luna: la teoria di Meeus (Astronomical Algorithms, cap. 47) con i termini principali; il Sole: cap. 25.
// Tutto nel riferimento dell'eclittica e dell'equinozio medi della data, in km, con la Terra al centro.
// Nessuna dipendenza: si può provare anche con Node.

export const DEG = Math.PI / 180;
export const R_E = 6378.137;          // raggio equatoriale della Terra (km)
export const R_M = 1737.4;            // raggio della Luna (km)
export const R_S = 695700;            // raggio del Sole (km)
export const AU_KM = 149597870.7;
export const J2000 = 2451545.0;
export const SYNODIC = 29.530588861;  // mese sinodico (giorni)

export const jdOf = (date) => date.getTime() / 86400000 + 2440587.5;
export const dateOf = (jd) => new Date((jd - 2440587.5) * 86400000);
const wrap360 = (x) => ((x % 360) + 360) % 360;
const wrap180 = (x) => { x = wrap360(x); return x > 180 ? x - 360 : x; };

/** ΔT = TT − UT (s): misurato fino a oggi, poi una crescita lenta. */
export function deltaT(jd) {
  const y = 2000 + (jd - J2000) / 365.25;
  const P = [[1950, 29.1], [1960, 33.2], [1970, 40.2], [1980, 50.5], [1990, 56.9], [2000, 63.8], [2010, 66.1], [2020, 69.4], [2026, 69.2]];
  if (y <= P[0][0]) return P[0][1] - (P[0][0] - y) * 0.6;
  for (let i = 1; i < P.length; i++) if (y <= P[i][0]) { const [a, va] = P[i - 1], [b, vb] = P[i]; return va + ((vb - va) * (y - a)) / (b - a); }
  return 69.2 + 0.35 * (y - 2026);
}
/** Obliquità media dell'eclittica (radianti). */
export const obliquity = (jd) => (23.4392911 - 0.0130042 * ((jd - J2000) / 36525)) * DEG;
/** Tempo siderale medio di Greenwich (radianti), con il tempo universale. */
export const gmst = (jdUT) => wrap360(280.46061837 + 360.98564736629 * (jdUT - J2000)) * DEG;

// ── la Luna: termini periodici in longitudine e distanza [D, M, M', F, Σl (1e-6 °), Σr (1e-3 km)]
const LR = [
  [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968], [0, 0, 2, 0, 213618, -569925],
  [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149], [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138],
  [2, 0, 1, 0, 53322, -170733], [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0], [0, 0, 1, -2, 10980, 79661],
  [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210], [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208],
  [2, 1, 0, 0, -6766, 30824], [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650], [2, 0, -3, 0, 3665, 14403], [0, 1, -2, 0, -2689, -7003],
  [2, 0, -1, 2, -2602, 0], [2, -1, -2, 0, 2390, 10056], [1, 0, 1, 0, -2348, 6322], [2, -2, 0, 0, 2236, -9884],
  [0, 1, 2, 0, -2120, 5751], [0, 2, 0, 0, -2069, 0], [2, -2, -1, 0, 2048, -4950], [2, 0, 1, -2, -1773, 4130],
  [2, 0, 0, 2, -1595, 0], [4, -1, -1, 0, 1215, -3958], [0, 0, 2, 2, -1110, 0], [3, 0, -1, 0, -892, 3258],
  [2, 1, 1, 0, -810, 2616], [4, -1, -2, 0, 759, -1897], [0, 2, -1, 0, -713, -2117], [2, 2, -1, 0, -700, 2354],
  [2, 1, -2, 0, 691, 0], [2, -1, 0, -2, 596, 0], [4, 0, 1, 0, 549, -1423], [0, 0, 4, 0, 537, -1117],
  [4, -1, 0, 0, 520, -1571], [1, 0, -2, 0, -487, -1739], [2, 1, 0, -2, -399, 0], [0, 0, 2, -2, -381, -4421],
  [1, 1, 1, 0, 351, 0], [3, 0, -2, 0, -340, 0], [4, 0, -3, 0, 330, 0], [2, -1, 2, 0, 327, 0],
  [0, 2, 1, 0, -323, 1165], [1, 1, -1, 0, 299, 0], [2, 0, 3, 0, 294, 0], [2, 0, -1, -2, 0, 8752],
];
// in latitudine [D, M, M', F, Σb (1e-6 °)]
const LB = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413],
  [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822],
  [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324], [2, 0, 1, 1, 4200], [2, 1, 0, -1, -3359], [2, -1, -1, 1, 2463],
  [2, -1, 0, 1, 2211], [2, -1, -1, -1, 2065], [0, 1, -1, -1, -1870], [4, 0, -1, -1, 1828], [0, 1, 0, 1, -1794],
  [0, 0, 0, 3, -1749], [0, 1, -1, 1, -1565], [1, 0, 0, 1, -1491], [0, 1, 1, 1, -1475], [0, 1, 1, -1, -1410],
  [0, 1, 0, -1, -1344], [1, 0, 0, -1, -1335], [0, 0, 3, 1, 1107], [4, 0, 0, -1, 1021], [4, 0, -1, 1, 833],
  [0, 0, 1, -3, 777], [4, 0, -2, 1, 671], [2, 0, 0, -3, 607], [2, 0, 2, -1, 596], [2, -1, 1, -1, 491],
  [2, 0, -2, 1, -451], [0, 0, 3, -1, 439], [2, 0, 2, 1, 422], [2, 0, -3, -1, 421], [2, 1, -1, 1, -366],
  [2, 1, 0, 1, -351], [4, 0, 0, 1, 331], [2, -1, 1, 1, 315], [2, -2, 0, -1, 302], [0, 0, 1, 3, -283],
  [2, 1, 1, -1, -229], [1, 1, 0, -1, 223], [1, 1, 0, 1, 223], [0, 1, -2, -1, -220], [2, 1, -1, -1, -220],
  [1, 0, 1, 1, -185], [2, -1, -2, -1, 181], [0, 1, 2, 1, -177], [4, 0, -2, -1, 176], [4, -1, -1, -1, 166],
  [1, 0, 1, -1, -164], [4, 0, 1, -1, 132], [1, 0, -1, -1, -119], [4, -1, 0, -1, 115], [2, -2, 0, 1, 107],
];

/** La Luna al giorno giuliano jdTT: longitudine e latitudine eclittiche (gradi), distanza (km), e i nodi. */
export function moonEcl(jdTT) {
  const T = (jdTT - J2000) / 36525, T2 = T * T, T3 = T2 * T;
  const Lp = wrap360(218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841);
  const D = wrap360(297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868);
  const M = wrap360(357.5291092 + 35999.0502909 * T - 0.0001536 * T2);
  const Mp = wrap360(134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699);
  const F = wrap360(93.272095 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000);
  const A1 = (119.75 + 131.849 * T) * DEG, A2 = (53.09 + 479264.29 * T) * DEG, A3 = (313.45 + 481266.484 * T) * DEG;
  const E = 1 - 0.002516 * T - 0.0000074 * T2, E2 = E * E;
  let sl = 0, sr = 0, sb = 0;
  for (const [d, m, mp, f, l, r] of LR) {
    const arg = (d * D + m * M + mp * Mp + f * F) * DEG, e = m === 0 ? 1 : Math.abs(m) === 1 ? E : E2;
    sl += l * e * Math.sin(arg); sr += r * e * Math.cos(arg);
  }
  for (const [d, m, mp, f, b] of LB) {
    const arg = (d * D + m * M + mp * Mp + f * F) * DEG, e = m === 0 ? 1 : Math.abs(m) === 1 ? E : E2;
    sb += b * e * Math.sin(arg);
  }
  sl += 3958 * Math.sin(A1) + 1962 * Math.sin((Lp - F) * DEG) + 318 * Math.sin(A2);
  sb += -2235 * Math.sin(Lp * DEG) + 382 * Math.sin(A3) + 175 * Math.sin(A1 - F * DEG) + 175 * Math.sin(A1 + F * DEG) + 127 * Math.sin((Lp - Mp) * DEG) - 115 * Math.sin((Lp + Mp) * DEG);
  const node = wrap360(125.0445479 - 1934.1362891 * T + 0.0020754 * T2);
  return { lon: wrap360(Lp + sl / 1e6), lat: sb / 1e6, dist: 385000.56 + sr / 1000, node, D, F };
}
/** Il Sole al giorno giuliano jdTT: longitudine apparente (con l'aberrazione, gradi) e distanza (km). */
export function sunEcl(jdTT) {
  const T = (jdTT - J2000) / 36525;
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T, M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * DEG;
  const e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M) + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
  const nu = M + C * DEG, R = (1.000001018 * (1 - e * e)) / (1 + e * Math.cos(nu));
  return { lon: wrap360(L0 + C - 0.00569), lat: 0, dist: R * AU_KM };
}
const vec = (lon, lat, r) => { const cl = Math.cos(lat * DEG); return [r * cl * Math.cos(lon * DEG), r * cl * Math.sin(lon * DEG), r * Math.sin(lat * DEG)]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const V = { sub, dot, len, scale };

/** Tutto quello che serve a un istante (tempo universale): Sole e Luna (km, eclittica), rotazione della Terra. */
export function at(jdUT) {
  const tt = jdUT + deltaT(jdUT) / 86400, m = moonEcl(tt), s = sunEcl(tt);
  return { jd: jdUT, moon: vec(m.lon, m.lat, m.dist), sun: vec(s.lon, 0, s.dist), m, s, gst: gmst(jdUT), eps: obliquity(tt) };
}

const B_A = 0.99664719;                 // rapporto fra i semiassi polare ed equatoriale della Terra
const eqToEcl = (x, y, z, st) => { const ce = Math.cos(st.eps), se = Math.sin(st.eps); return [x, y * ce + z * se, -y * se + z * ce]; };
/** Un luogo sulla Terra schiacciata ai poli (latitudine geografica e longitudine in gradi) nel riferimento dell'eclittica, in km. */
export function siteVec(lat, lon, st) {
  const th = st.gst + lon * DEG, u = Math.atan(B_A * Math.tan(lat * DEG)), rc = Math.cos(u), rz = B_A * Math.sin(u);
  return eqToEcl(R_E * rc * Math.cos(th), R_E * rc * Math.sin(th), R_E * rz, st);
}
/** La verticale del luogo (versore). */
export function zenithVec(lat, lon, st) {
  const th = st.gst + lon * DEG, cl = Math.cos(lat * DEG);
  return eqToEcl(cl * Math.cos(th), cl * Math.sin(th), Math.sin(lat * DEG), st);
}
/** Dall'eclittica alla Terra che ruota: latitudine e longitudine (gradi) di un punto p (km). */
export function toLatLon(p, st) {
  const ce = Math.cos(st.eps), se = Math.sin(st.eps);
  const x = p[0], y = p[1] * ce - p[2] * se, z = p[1] * se + p[2] * ce, r = Math.hypot(x, y, z);
  return { lat: Math.asin(z / r) / DEG, lon: wrap180((Math.atan2(y, x) - st.gst) / DEG) };
}

/** La frazione del disco del Sole coperta da un disco di raggio angolare ro, a distanza angolare d (tutti in radianti). */
export function covered(rs, ro, d) {
  if (d >= rs + ro) return 0;
  if (d <= ro - rs) return 1;
  if (d <= rs - ro) return (ro * ro) / (rs * rs);
  const a = Math.acos(Math.max(-1, Math.min(1, (d * d + rs * rs - ro * ro) / (2 * d * rs))));
  const b = Math.acos(Math.max(-1, Math.min(1, (d * d + ro * ro - rs * rs) / (2 * d * ro))));
  const k = Math.sqrt(Math.max(0, (-d + rs + ro) * (d + rs - ro) * (d - rs + ro) * (d + rs + ro)));
  return (rs * rs * a + ro * ro * b - 0.5 * k) / (Math.PI * rs * rs);
}
const angle = (a, b) => { const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; return Math.atan2(len(c), dot(a, b)); };

/**
 * Il cielo visto da un luogo: altezza del Sole e della Luna, raggi apparenti, distanza fra i centri,
 * frazione del Sole coperta e la posizione della Luna rispetto al Sole (radianti, x verso destra, y verso lo zenit).
 */
export function skyAt(st, lat, lon) {
  const o = siteVec(lat, lon, st), up = zenithVec(lat, lon, st);
  const s = sub(st.sun, o), m = sub(st.moon, o), ls = len(s), lm = len(m);
  const rs = Math.asin(R_S / ls), rm = Math.asin(R_M / lm), d = angle(s, m);
  const sh = scale(s, 1 / ls), mh = scale(m, 1 / lm);
  const altS = Math.asin(dot(sh, up)), altM = Math.asin(dot(mh, up));
  // il piano tangente al cielo attorno al Sole: in su verso lo zenit, a destra guardando il Sole
  let u = sub(up, scale(sh, dot(up, sh))); const lu = len(u); u = lu > 1e-9 ? scale(u, 1 / lu) : [0, 0, 1];
  const r = [sh[1] * u[2] - sh[2] * u[1], sh[2] * u[0] - sh[0] * u[2], sh[0] * u[1] - sh[1] * u[0]];
  const k = 1 / dot(mh, sh);
  return { altS, altM, rs, rm, d, cover: covered(rs, rm, d), mx: dot(mh, r) * k, my: dot(mh, u) * k, ratio: rm / rs, distM: lm };
}

/** L'asse dell'ombra della Luna: distanza dal centro della Terra (km), raggi dell'ombra e della penombra lì. */
export function solarGeom(st) {
  const ms = sub(st.moon, st.sun), D = len(ms), a = scale(ms, 1 / D);
  const z = -dot(st.moon, a), perp = sub(scale(st.moon, -1), scale(a, z)), d = len(perp);
  const ru = R_M - (z * (R_S - R_M)) / D, rp = R_M + (z * (R_S + R_M)) / D;
  return { a, z, d, ru, rp, D, perp };
}
/** L'ombra della Terra alla distanza della Luna: distanza del centro della Luna dall'asse, raggi (km; la Terra ingrandita dall'atmosfera, come nel metodo di Danjon). */
const DANJON = 1.01;
export function lunarGeom(st) {
  const Ds = len(st.sun), a = scale(st.sun, -1 / Ds), z = dot(st.moon, a), perp = sub(st.moon, scale(a, z)), d = len(perp);
  const Ra = R_E * DANJON, ru = Ra - (z * (R_S - R_E)) / Ds, rp = Ra + (z * (R_S + R_E)) / Ds;
  return { a, z, d, ru, rp, perp };
}

/** Golden section: il minimo di f in [a, b]. */
function minimize(f, a, b, it = 48) {
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a), d = a + g * (b - a), fc = f(c), fd = f(d);
  for (let i = 0; i < it; i++) { if (fc < fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = f(c); } else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = f(d); } }
  return (a + b) / 2;
}
/** Bisezione: il passaggio di f da negativo a positivo (o viceversa) fra a e b. */
function cross(f, a, b, it = 40) {
  let fa = f(a);
  for (let i = 0; i < it; i++) { const m = (a + b) / 2, fm = f(m); if ((fm > 0) === (fa > 0)) { a = m; fa = fm; } else b = m; }
  return (a + b) / 2;
}

/** La luna nuova (phase 0) o piena (phase 180) più vicina a jd (tempo universale). */
export function syzygy(jd, phase) {
  let t = jd;
  for (let i = 0; i < 6; i++) {
    const s = at(t), el = wrap180(s.m.lon - s.s.lon - phase);
    t -= el / 12.190749;
  }
  return t;
}

/** Un'eclissi di Sole attorno alla luna nuova jdNew, se c'è. */
function solarEclipse(jdNew) {
  const st0 = at(jdNew);
  if (Math.abs(st0.m.lat) > 1.65) return null;
  const tg = minimize((t) => solarGeom(at(t)).d, jdNew - 0.3, jdNew + 0.3);
  const st = at(tg), g = solarGeom(st);
  if (g.d > R_E + g.rp) return null;
  // la direzione del polo nord celeste, per il segno di gamma
  const np = [0, Math.sin(st.eps), Math.cos(st.eps)], gamma = (g.d / R_E) * Math.sign(-dot(g.perp, np) || 1);
  let type = 'partial', spot = null;
  if (g.d < R_E) {
    const zs = g.z - Math.sqrt(R_E * R_E - g.d * g.d), ruS = R_M - (zs * (R_S - R_M)) / g.D;
    const pt = [st.moon[0] + g.a[0] * zs, st.moon[1] + g.a[1] * zs, st.moon[2] + g.a[2] * zs];
    spot = toLatLon(pt, st);
    type = ruS > 0 ? (g.ru > 0 ? 'total' : 'hybrid') : 'annular';
  } else if (g.d < R_E + Math.abs(g.ru)) type = g.ru > 0 ? 'total' : 'annular';     // non centrale: l'ombra sfiora un polo
  // primo e ultimo contatto della penombra con la Terra
  const f = (t) => { const q = solarGeom(at(t)); return q.d - (q.rp + R_E); };
  const p1 = cross(f, tg - 0.25, tg), p4 = cross(f, tg, tg + 0.25);
  let u1 = null, u4 = null;
  if (g.d < R_E + Math.abs(g.ru)) {
    const fu = (t) => { const q = solarGeom(at(t)); return q.d - (R_E + Math.abs(q.ru)); };
    u1 = cross(fu, p1, tg); u4 = cross(fu, tg, p4);
  }
  return { kind: 'solar', type, jd: tg, gamma, p1, p4, u1, u4, greatest: spot };
}

/** Un'eclissi di Luna attorno alla luna piena jdFull, se c'è. */
function lunarEclipse(jdFull) {
  const st0 = at(jdFull);
  if (Math.abs(st0.m.lat) > 1.7) return null;
  const tg = minimize((t) => lunarGeom(at(t)).d, jdFull - 0.3, jdFull + 0.3);
  const g = lunarGeom(at(tg));
  const umag = (g.ru + R_M - g.d) / (2 * R_M), pmag = (g.rp + R_M - g.d) / (2 * R_M);
  if (pmag <= 0) return null;
  const type = umag >= 1 ? 'total' : umag > 0 ? 'partial' : 'penumbral';
  const at_ = (r) => { const f = (t) => { const q = lunarGeom(at(t)); return q.d - r(q); }; return [cross(f, tg - 0.3, tg), cross(f, tg, tg + 0.3)]; };
  const [p1, p4] = at_((q) => q.rp + R_M);
  const [u1, u4] = umag > 0 ? at_((q) => q.ru + R_M) : [null, null];
  const [u2, u3] = umag >= 1 ? at_((q) => q.ru - R_M) : [null, null];
  return { kind: 'lunar', type, jd: tg, umag, pmag, gamma: g.d / R_E, p1, p4, u1, u4, u2, u3 };
}

/** Tutte le eclissi fra jd0 e jd1 (tempo universale), in ordine. */
export function findEclipses(jd0, jd1) {
  const out = [];
  let k = Math.floor((jd0 - 2451550.09766) / SYNODIC) - 1;
  for (;; k++) {
    const mean = 2451550.09766 + SYNODIC * k;
    if (mean > jd1 + 20) break;
    const n = syzygy(mean, 0), f = syzygy(mean + SYNODIC / 2, 180);
    for (const e of [solarEclipse(n), lunarEclipse(f)]) if (e && e.jd >= jd0 && e.jd <= jd1) out.push(e);
  }
  return out.sort((a, b) => a.jd - b.jd);
}

/** L'oscuramento visto da un luogo attorno al massimo: punti ogni step giorni, contatti e totalità/anularità locali. */
export function localCurve(ecl, lat, lon, span = 0.15, step = 30 / 86400) {
  const t0 = ecl.p1 ? Math.min(ecl.p1, ecl.jd - span) : ecl.jd - span, t1 = ecl.p4 ? Math.max(ecl.p4, ecl.jd + span) : ecl.jd + span;
  const t = [], cover = [], alt = [];
  let best = 0, tBest = ecl.jd;
  for (let x = t0; x <= t1; x += step) {
    const s = skyAt(at(x), lat, lon);
    t.push(x); cover.push(s.cover); alt.push(s.altS);
    if (s.cover > best) { best = s.cover; tBest = x; }
  }
  // la fase centrale qui: totale (la Luna copre tutto) o anulare (la Luna sta tutta dentro il Sole)
  const central = (x) => { const s = skyAt(at(x), lat, lon); return s.d - Math.abs(s.rm - s.rs); };
  let c2 = null, c3 = null, ring = false;
  const tb = minimize((x) => skyAt(at(x), lat, lon).d, tBest - step * 2, tBest + step * 2, 30), sb = skyAt(at(tb), lat, lon);
  if (sb.d < Math.abs(sb.rm - sb.rs)) {
    c2 = cross(central, tb - 0.01, tb); c3 = cross(central, tb, tb + 0.01); ring = sb.rm < sb.rs;
  }
  const maxCover = Math.max(best, sb.cover);
  return { t, cover, alt, best: maxCover, tBest: tb, altBest: sb.altS, c2, c3, ring, magnitude: (sb.rs + sb.rm - sb.d) / (2 * sb.rs) };
}
