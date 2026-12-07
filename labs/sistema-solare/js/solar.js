// solar.js — il Sole, i pianeti, Plutone e la cometa di Halley: dati fisici, elementi delle orbite e posizioni
// a una data qualunque (equazione di Keplero). Unità: UA, giorni; coordinate eclittiche J2000 [x, y, z]
// con z verso il polo nord dell'eclittica. Nessuna grafica qui.

export const AU = 149597870.7;                 // km
export const DAY = 86400;                      // s
export const YEAR = 365.25;                    // giorni
export const C_KM = 299792.458;                // km/s
export const GM_SUN = 1.32712440018e11;        // km³/s²
export const MU = 2.959122082855911e-4;        // GM del Sole in UA³/giorno² (costante di Gauss al quadrato)
export const J2000 = 2451545.0;
const DEG = Math.PI / 180;
const EPS = 23.4392911 * DEG;                  // obliquità dell'eclittica

/** Giorno giuliano di una data JavaScript, e viceversa. */
export const jdOf = (date) => date.getTime() / 86400000 + 2440587.5;
export const dateOf = (jd) => new Date((jd - 2440587.5) * 86400000);

/** Il polo nord di rotazione (ascensione retta e declinazione, IAU) portato in coordinate eclittiche. */
function pole(ra, dec) {
  const a = ra * DEG, d = dec * DEG, x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d);
  return [x, y * Math.cos(EPS) + z * Math.sin(EPS), -y * Math.sin(EPS) + z * Math.cos(EPS)];
}

// Elementi a J2000 e variazioni per secolo (JPL, «Approximate Positions of the Planets», 1800–2050):
// a (UA), e, I (°), L longitudine media (°), ϖ longitudine del perielio (°), Ω nodo ascendente (°).
// Dati fisici: massa (kg), raggio equatoriale (km), densità (kg/m³), rotazione siderale (ore; negativa se
// retrograda), inclinazione dell'asse (°), lune, temperatura media (°C), polo (RA, Dec).
export const SUN = {
  key: 'sun', name: 'Sole', kind: 'stella', mass: 1.9885e30, R: 695700, rho: 1408, rot: 609.12, tilt: 7.25, temp: 5500, pole: pole(286.13, 63.87),
  color: '#ffd27a', ink: '#b07a12',
};
export const BODIES = [
  { key: 'mercury', name: 'Mercurio', kind: 'pianeta', el: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
    mass: 3.3011e23, R: 2440.5, rho: 5429, rot: 1407.6, tilt: 0.034, moons: '0', temp: 167, pole: pole(281.01, 61.41), color: '#c3b6a6', ink: '#7d7368' },
  { key: 'venus', name: 'Venere', kind: 'pianeta', el: [0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890, 181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
    mass: 4.8675e24, R: 6051.8, rho: 5243, rot: -5832.5, tilt: 177.36, moons: '0', temp: 464, pole: pole(272.76, 67.16), color: '#ecc77e', ink: '#a8801f' },
  { key: 'earth', name: 'Terra', kind: 'pianeta', el: [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0],
    mass: 5.9722e24, R: 6378.1, rho: 5514, rot: 23.9345, tilt: 23.44, moons: '1, la Luna', temp: 15, pole: pole(0, 90), color: '#5b97ff', ink: '#2c67dc' },
  { key: 'mars', name: 'Marte', kind: 'pianeta', el: [1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
    mass: 6.4171e23, R: 3396.2, rho: 3934, rot: 24.6229, tilt: 25.19, moons: '2', temp: -65, pole: pole(317.68, 52.89), color: '#ff7a55', ink: '#c9301c' },
  { key: 'jupiter', name: 'Giove', kind: 'pianeta', el: [5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
    mass: 1.8982e27, R: 71492, rho: 1326, rot: 9.9250, tilt: 3.13, moons: 'almeno 95', temp: -110, pole: pole(268.06, 64.50), color: '#e8b285', ink: '#a8642c' },
  { key: 'saturn', name: 'Saturno', kind: 'pianeta', el: [9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794],
    mass: 5.6834e26, R: 60268, rho: 687, rot: 10.656, tilt: 26.73, moons: 'almeno 274', temp: -140, pole: pole(40.59, 83.54), color: '#ecd593', ink: '#9a7d1e' },
  { key: 'uranus', name: 'Urano', kind: 'pianeta', el: [19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939, 313.23810451, 428.48202785, 170.95427630, 0.40805281, 74.01692503, 0.04240589],
    mass: 8.6810e25, R: 25559, rho: 1270, rot: -17.24, tilt: 97.77, moons: 'almeno 28', temp: -195, pole: pole(257.31, -15.18), color: '#8fe0ea', ink: '#1d8f9c' },
  { key: 'neptune', name: 'Nettuno', kind: 'pianeta', el: [30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372, -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664],
    mass: 1.02413e26, R: 24764, rho: 1638, rot: 16.11, tilt: 28.32, moons: 'almeno 16', temp: -200, pole: pole(299.36, 43.46), color: '#6f8fff', ink: '#3a4fc9' },
  { key: 'pluto', name: 'Plutone', kind: 'pianeta nano', el: [39.48211675, -0.00031596, 0.24882730, 0.00005170, 17.14001206, 0.00004818, 238.92903833, 145.20780515, 224.06891629, -0.04062942, 110.30393684, -0.01183482],
    mass: 1.303e22, R: 1188.3, rho: 1854, rot: -153.29, tilt: 122.53, moons: '5', temp: -225, pole: pole(132.99, -6.16), color: '#d6b393', ink: '#8a6a4d', extra: true },
  // la cometa: elementi osculanti del passaggio del 1986 (perielio il 9 febbraio 1986)
  { key: 'halley', name: 'Halley', kind: 'cometa', fixed: { a: 17.834, e: 0.96714, I: 162.26, w: 111.33, O: 58.42, tp: 2446470.96 },
    mass: 2.2e14, R: 5.5, size: '15 × 8 km', rho: 600, rot: 52.8, tilt: null, moons: '0', temp: null, pole: pole(0, 90), color: '#a6f0d6', ink: '#1f9e74', extra: true },
];
export const BY = Object.fromEntries([SUN, ...BODIES].map((b) => [b.key, b]));
for (const b of [SUN, ...BODIES]) { b.GM = 6.674e-20 * b.mass; b.g = (b.GM / (b.R * b.R)) * 1e3; b.vEsc = Math.sqrt((2 * b.GM) / b.R); }

/** Gli elementi dell'orbita alla data jd: a, e, I, ω (argomento del perielio), Ω, M (anomalia media), n (rad/giorno). */
export function elementsAt(b, jd) {
  if (b.fixed) {
    const f = b.fixed, n = Math.sqrt(MU / f.a ** 3);
    return { a: f.a, e: f.e, I: f.I * DEG, w: f.w * DEG, O: f.O * DEG, M: n * (jd - f.tp), n };
  }
  const T = (jd - J2000) / 36525, E = b.el;
  const a = E[0] + E[1] * T, e = E[2] + E[3] * T, I = (E[4] + E[5] * T) * DEG, L = (E[6] + E[7] * T) * DEG, varpi = (E[8] + E[9] * T) * DEG, O = (E[10] + E[11] * T) * DEG;
  return { a, e, I, w: varpi - O, O, M: L - varpi, n: (E[7] * DEG) / 36525 };
}

/** Equazione di Keplero M = E − e sin E, risolta con il metodo di Newton (anche per e vicino a 1). */
export function keplerE(M, e) {
  M = ((M % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
  let E = e < 0.8 ? M : Math.PI * Math.sign(M || 1);
  for (let k = 0; k < 40; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-13) break; }
  return E;
}

/** Dal piano dell'orbita (x verso il perielio) all'eclittica. */
function rotate(el, x, y) {
  const cO = Math.cos(el.O), sO = Math.sin(el.O), cw = Math.cos(el.w), sw = Math.sin(el.w), cI = Math.cos(el.I), sI = Math.sin(el.I);
  return [
    (cO * cw - sO * sw * cI) * x + (-cO * sw - sO * cw * cI) * y,
    (sO * cw + cO * sw * cI) * x + (-sO * sw + cO * cw * cI) * y,
    sw * sI * x + cw * sI * y,
  ];
}

/** Lo stato alla data jd: posizione (UA) e velocità (UA/giorno), con le anomalie. */
export function stateAt(b, jd) {
  const el = elementsAt(b, jd), E = keplerE(el.M, el.e), c = Math.cos(E), s = Math.sin(E), q = Math.sqrt(1 - el.e * el.e);
  const x = el.a * (c - el.e), y = el.a * q * s, r = el.a * (1 - el.e * c);
  const k = Math.sqrt(MU * el.a) / r;
  return { el, E, nu: Math.atan2(y, x), r, p: rotate(el, x, y), v: rotate(el, -k * s, k * q * c), M: el.M };
}
/** Un punto dell'orbita all'anomalia eccentrica E (UA), con gli elementi el. */
export function orbitPoint(el, E) { return rotate(el, el.a * (Math.cos(E) - el.e), el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E)); }
/** Punto all'anomalia media M. */
export const pointAtM = (el, M) => orbitPoint(el, keplerE(M, el.e));
/** Il secondo fuoco (UA) e il centro dell'ellisse. */
export const emptyFocus = (el) => rotate(el, -2 * el.a * el.e, 0);
export const centerOf = (el) => rotate(el, -el.a * el.e, 0);
/** La normale al piano dell'orbita (verso del moto antiorario attorno ad essa). */
export const normalOf = (el) => [Math.sin(el.O) * Math.sin(el.I), -Math.cos(el.O) * Math.sin(el.I), Math.cos(el.I)];

/** Grandezze derivate dell'orbita (km, km/s, giorni). */
export function orbitFacts(b, jd) {
  const el = elementsAt(b, jd), a = el.a, e = el.e, q = a * (1 - e), Q = a * (1 + e);
  const T = (2 * Math.PI) / el.n;                                                // giorni (dal moto medio osservato)
  const vis = (r) => Math.sqrt(GM_SUN * (2 / (r * AU) - 1 / (a * AU)));         // km/s
  return { a, e, I: el.I / DEG, q, Q, T, vq: vis(q), vQ: vis(Q), vMean: (2 * Math.PI * a * AU) / (T * DAY), b: a * Math.sqrt(1 - e * e), areal: Math.sqrt(GM_SUN * a * AU * (1 - e * e)) / 2, el };
}
/** Prossimo passaggio al perielio dopo jd. */
export function nextPerihelion(b, jd) {
  const el = elementsAt(b, jd), M = ((el.M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return jd + (2 * Math.PI - M) / el.n;
}
export const len = (v) => Math.hypot(v[0], v[1], v[2]);
