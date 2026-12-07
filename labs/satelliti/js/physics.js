// physics.js — il moto di un corpo attorno a un pianeta: la sola gravità del pianeta, integrata con Runge-Kutta
// del quarto ordine a passo variabile (un millesimo e mezzo del periodo locale). Unità SI; vettori [x, y, z],
// con y lungo l'asse del pianeta e il piano xz equatoriale. Nessuna grafica qui.

export const BODIES = {
  earth: { name: 'Terra', GM: 3.986004418e14, R: 6378.137e3, day: 86164.0905 },
  moon: { name: 'Luna', GM: 4.9048695e12, R: 1737.4e3, day: 2360591.5 },
  mars: { name: 'Marte', GM: 4.282837e13, R: 3396.2e3, day: 88642.66 },
  jupiter: { name: 'Giove', GM: 1.26686534e17, R: 71492e3, day: 35730 },
};
export const EARTH = BODIES.earth;
/** Orbite note attorno alla Terra: semiasse maggiore in metri. */
export const KNOWN = [
  { key: 'iss', name: 'ISS', a: EARTH.R + 420e3 },
  { key: 'gps', name: 'GPS', a: 26560e3 },
  { key: 'geo', name: 'geostazionari', a: 42164.17e3 },
];
export const MOON_A = 384400e3;

export const vCirc = (GM, r) => Math.sqrt(GM / r);
export const vEsc = (GM, r) => Math.sqrt((2 * GM) / r);
export const period = (GM, a) => 2 * Math.PI * Math.sqrt(a ** 3 / GM);
/** Raggio dell'orbita circolare con il periodo T. */
export const radiusFor = (GM, T) => Math.cbrt((GM * T * T) / (4 * Math.PI * Math.PI));

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

/** Gli elementi dell'orbita dallo stato: energia, semiasse, eccentricità, pericentro, apocentro, periodo, tipo. */
export function elements(GM, R, r, v) {
  const rr = len(r), vv = len(v), E = (vv * vv) / 2 - GM / rr, h = cross(r, v), hh = len(h);
  const vxh = cross(v, h), ev = [vxh[0] / GM - r[0] / rr, vxh[1] / GM - r[1] / rr, vxh[2] / GM - r[2] / rr];
  const e = len(ev), p = (hh * hh) / GM;
  const rp = hh < 1e-9 ? 0 : p / (1 + e), ra = e < 1 ? p / (1 - e) : Infinity;
  const a = Math.abs(E) < 1e-12 ? Infinity : -GM / (2 * E);
  const tol = 0.004 * (GM / rr);                  // margine per «circolare» e «parabolica»
  const radial = hh < 1e-6 * rr * vv;
  let kind;
  if (Math.abs(E) < tol * 0.5) kind = 'parabolic';
  else if (E > 0) kind = 'hyperbolic';
  else if (radial || rp < R) kind = 'falls';
  else if (e < 0.004) kind = 'circular';
  else kind = 'elliptic';
  return { E, a, e, rp, ra: radial && E < 0 ? -GM / E : ra, h: hh, T: E < 0 ? period(GM, a) : Infinity, kind, ev };
}

export const KIND = {
  falls: 'ricade', circular: 'circolare', elliptic: 'ellittica', parabolic: 'parabolica', hyperbolic: 'iperbolica',
};

export class Orbit {
  /** body: { GM, R }; r0, v0: posizione e velocità iniziali (m, m/s). rMax: oltre questa distanza, se l'energia non è negativa, «sfugge». */
  constructor(body, r0, v0, rMax = Infinity) {
    this.GM = body.GM; this.R = body.R; this.rMax = rMax;
    this.r = r0.slice(); this.v = v0.slice(); this.t = 0;
    this.r0 = r0.slice(); this.v0 = v0.slice();
    this.el = elements(this.GM, this.R, r0, v0);
    this.crashed = false; this.escaped = false;
    this.sweep = 0; this.laps = 0; this.tLap = null;     // angolo descritto attorno al pianeta e giri completi
    const rr = len(r0), vv = len(v0);
    this.rMin = rr; this.rMaxSeen = rr; this.vMin = vv; this.vMax = vv;
    this.n = cross(r0, v0); const nn = len(this.n); this.n = nn > 0 ? this.n.map((q) => q / nn) : [0, 1, 0];
  }
  get dist() { return len(this.r); }
  get speed() { return len(this.v); }
  get alt() { return len(this.r) - this.R; }
  get done() { return this.crashed || this.escaped; }
  energy() { return (this.speed ** 2) / 2 - this.GM / this.dist; }

  _acc(r, out) { const d = len(r), k = -this.GM / (d * d * d); out[0] = k * r[0]; out[1] = k * r[1]; out[2] = k * r[2]; }
  /** Un passo di Runge-Kutta 4 di durata h da (r, v): scrive in r, v. */
  _rk4(r, v, h) {
    const a1 = [0, 0, 0], a2 = [0, 0, 0], a3 = [0, 0, 0], a4 = [0, 0, 0], p = [0, 0, 0];
    this._acc(r, a1);
    for (let i = 0; i < 3; i++) p[i] = r[i] + 0.5 * h * v[i];
    this._acc(p, a2);
    for (let i = 0; i < 3; i++) p[i] = r[i] + 0.5 * h * v[i] + 0.25 * h * h * a1[i];
    this._acc(p, a3);
    for (let i = 0; i < 3; i++) p[i] = r[i] + h * v[i] + 0.5 * h * h * a2[i];
    this._acc(p, a4);
    for (let i = 0; i < 3; i++) {
      r[i] += h * v[i] + (h * h / 6) * (a1[i] + a2[i] + a3[i]);
      v[i] += (h / 6) * (a1[i] + 2 * a2[i] + 2 * a3[i] + a4[i]);
    }
  }
  /** Passo massimo: un millesimo e mezzo del periodo di un'orbita circolare alla distanza attuale. */
  _hMax() { const d = this.dist; return 0.0015 * 2 * Math.PI * Math.sqrt((d * d * d) / this.GM); }

  /** Avanza di dt secondi (o fino all'urto o alla fuga). onPoint(t, r, v) a ogni passo interno. */
  advance(dt, onPoint) {
    let left = dt, guard = 0;
    while (left > 1e-9 && !this.done && guard++ < 20000) {
      const h = Math.min(left, this._hMax());
      const r1 = this.r.slice(), v1 = this.v.slice();
      this._rk4(r1, v1, h);
      if (len(r1) < this.R) { this._impact(h); left = 0; break; }
      // angolo descritto nel piano dell'orbita
      const c = cross(this.r, r1), s = dot(c, this.n) >= 0 ? 1 : -1, da = s * Math.atan2(len(c), dot(this.r, r1));
      const before = this.sweep;
      this.sweep += da;
      if (this.tLap === null && Math.abs(this.sweep) >= 2 * Math.PI) {
        const k = (2 * Math.PI - Math.abs(before)) / Math.max(1e-12, Math.abs(da));
        this.tLap = this.t + k * h;
      }
      this.laps = Math.floor(Math.abs(this.sweep) / (2 * Math.PI));
      this.r = r1; this.v = v1; this.t += h; left -= h;
      const d = len(r1), vv = len(v1);
      if (d < this.rMin) this.rMin = d; if (d > this.rMaxSeen) this.rMaxSeen = d;
      if (vv < this.vMin) this.vMin = vv; if (vv > this.vMax) this.vMax = vv;
      if (onPoint) onPoint(this.t, this.r, this.v);
      if (d > this.rMax && (this.el.kind === 'parabolic' || this.el.kind === 'hyperbolic')) this.escaped = true;     // «parabolica» comprende un margine di qualche metro al secondo
      if (this.stopAtLap && this.tLap !== null) break;
    }
    return this;
  }
  /** Trova per bisezione l'istante in cui la traiettoria tocca la superficie. */
  _impact(h) {
    let lo = 0, hi = h;
    for (let k = 0; k < 40; k++) {
      const m = (lo + hi) / 2, r1 = this.r.slice(), v1 = this.v.slice();
      this._rk4(r1, v1, m);
      if (len(r1) < this.R) hi = m; else lo = m;
    }
    this._rk4(this.r, this.v, lo);
    this.t += lo;
    const d = len(this.r); for (let i = 0; i < 3; i++) this.r[i] *= this.R / d;
    this.crashed = true;
  }
  /** Distanza percorsa sulla superficie dal punto sotto il lancio a quello sotto il corpo (m). */
  groundRange() { const a = this.r0, b = this.r; return this.R * Math.atan2(len(cross(a, b)), dot(a, b)); }
}

/**
 * La traiettoria prevista: punti fino all'urto, alla fuga o a un giro completo (al massimo tMax secondi).
 * Restituisce { pts: [[x,y,z]...], end: 'crash' | 'escape' | 'lap' | 'time' }.
 */
export function predict(body, r0, v0, rMax, tMax = 40 * 86400, maxPts = 1400) {
  const o = new Orbit(body, r0, v0, rMax), pts = [r0.slice()];
  const step = (2 * Math.PI) / 720;                           // un punto ogni mezzo grado, o ogni cinquantesimo di raggio
  let last = 0, lr = r0.slice();
  while (!o.done && o.tLap === null && o.t < tMax && pts.length < maxPts) {
    o.advance(o._hMax() * 0.999, (t, r) => {
      if (Math.abs(o.sweep - last) >= step || Math.hypot(r[0] - lr[0], r[1] - lr[1], r[2] - lr[2]) > 0.02 * body.R || len(r) > rMax) { pts.push(r.slice()); last = o.sweep; lr = r.slice(); }
    });
    if (len(o.r) > rMax * 1.02) break;
  }
  pts.push(o.r.slice());
  return { pts, end: o.crashed ? 'crash' : o.escaped || len(o.r) > rMax ? 'escape' : o.tLap !== null ? 'lap' : 'time', orbit: o };
}

/** Altezza massima di un lancio verticale con velocità v dalla superficie (m; Infinity se sfugge). */
export function apex(body, v) {
  const E = (v * v) / 2 - body.GM / body.R;
  return E >= 0 ? Infinity : -body.GM / E - body.R;
}

/** Stato iniziale di un lancio orizzontale (verso est) dal punto dell'equatore alla longitudine celeste phi, con inclinazione inc. */
export function launchState(r, v, phi, inc = 0) {
  const p = [r * Math.cos(phi), 0, -r * Math.sin(phi)];
  const east = [-Math.sin(phi), 0, -Math.cos(phi)];
  return { r: p, v: [v * Math.cos(inc) * east[0], v * Math.sin(inc), v * Math.cos(inc) * east[2]] };
}
/** Stato iniziale di un lancio verticale. */
export function radialState(R, v, phi) {
  const u = [Math.cos(phi), 0, -Math.sin(phi)];
  return { r: u.map((q) => q * R), v: u.map((q) => q * v) };
}

/** Latitudine e longitudine (gradi) del punto sotto il satellite, con il pianeta ruotato dell'angolo theta. */
export function subPoint(r, theta) {
  const d = len(r), lat = Math.asin(r[1] / d), lonI = Math.atan2(-r[2], r[0]);
  let lon = ((lonI - theta) * 180) / Math.PI;
  lon = ((((lon + 180) % 360) + 360) % 360) - 180;
  return { lat: (lat * 180) / Math.PI, lon };
}
