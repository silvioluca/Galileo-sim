// physics.js — gli strumenti per le lunghezze: calibro a corsoio (a nonio, digitale, a orologio), palmer e calibro
// a forcella. Le scale, le letture, i pezzi da misurare e i loro contatti con i becchi.
//
// La scala fissa ha le tacche a ogni millimetro. Il nonio ha n tacche che occupano len millimetri, con
// len = n · m − 1 (m = 1 o 2, il «modulo»): la distanza fra due tacche del nonio è m − 1/n mm, e la tacca k
// coincide con una tacca della scala fissa quando la parte decimale dell'apertura è k/n mm.
// Lettura = millimetri interi prima dello zero del nonio + k · (1/n) mm.

/** I tre noni: tacche, lunghezza occupata (mm), ogni quante tacche c'è un numero. */
export const NONI = {
  10: { n: 10, len: 9, every: 5, name: 'decimale', res: 0.1 },
  20: { n: 20, len: 39, every: 2, name: 'ventesimale', res: 0.05 },
  50: { n: 50, len: 49, every: 5, name: 'cinquantesimale', res: 0.02 },
};
/** Corsa del cursore (mm) e lunghezza della scala fissa incisa. */
export const S_MAX = 155, SCALE_MM = 160;
/** L'errore di zero quando è attivo: a becchi chiusi il calibro segna +0,10 mm (becchi consumati o storti), il palmer +0,02 mm. */
export const ZERO_ERR = 0.1, ZERO_ERR_P = 0.02;
/** Il palmer: corsa 0–25 mm, passo della vite 0,5 mm, 50 tacche sul tamburo. */
export const P_MAX = 25, P_PITCH = 0.5, P_DIV = 50;

/**
 * La lettura dello strumento per un'apertura dei becchi `s` (mm, già comprensiva dell'errore di zero).
 * q = numero intero di sensibilità; main = millimetri interi; k = tacca del nonio che coincide.
 */
export function reading(s, n) {
  const q = Math.round(s * n + 1e-9), main = Math.floor(q / n), k = q - main * n;
  return { R: q / n, main, k, res: 1 / n };
}
/** Calibro a orologio: un giro della lancetta è 1 mm, il quadrante ha 100 tacche da un centesimo. */
export function readingDial(s) {
  const q = Math.round(s * 100 + 1e-9), main = Math.floor(q / 100);
  return { R: q / 100, main, k: q - main * 100, res: 0.01 };
}
/**
 * Palmer: sulla bussola i millimetri sopra la linea e i mezzi millimetri sotto; il tamburo ha 50 tacche da un centesimo.
 * half: si vede la tacca del mezzo millimetro dopo l'ultimo millimetro intero.
 */
export function readingPalmer(s) {
  const q = Math.round(s * 100 + 1e-9), h = Math.floor(q / 50), main = Math.floor(q / 100);
  return { R: q / 100, main, half: h % 2 === 1, sleeve: h / 2, k: q - h * 50, res: 0.01 };
}
/** Calibro digitale: il display arrotonda al centesimo di millimetro o al mezzo millesimo di pollice. */
export function readingDigital(v, unit) {
  if (unit === 'in') { const q = Math.round((v / 25.4) * 2000 + 1e-9); return { R: q / 2000, Rmm: (q / 2000) * 25.4, res: 0.0005, unit: 'in' }; }
  const q = Math.round(v * 100 + 1e-9);
  return { R: q / 100, Rmm: q / 100, res: 0.01, unit: 'mm' };
}
/** Le posizioni (mm, dallo zero della scala fissa) delle tacche del nonio, con lo zero del nonio in `s`. */
export function vernierLines(s, nonio) {
  const N = NONI[nonio], out = [];
  for (let k = 0; k <= N.n; k++) out.push(s + (k * N.len) / N.n);
  return out;
}
/** Quanto la tacca k del nonio dista dalla tacca più vicina della scala fissa (mm, con il segno). */
export function mismatch(s, nonio, k) {
  const N = NONI[nonio], x = s + (k * N.len) / N.n;
  return x - Math.round(x);
}

// ───────────────────────── i pezzi ─────────────────────────
// D: la misura nominale (mm); ov: la semi-ampiezza dell'ovalizzazione (mm), che fa cambiare la misura girando il pezzo.
// Le misure non sono tonde di proposito: il pezzo vero non sa niente della scala.
export const PIECES = {
  esterni: [
    { id: 'nessuno', name: 'Nessun pezzo', D: 0, ov: 0 },
    { id: 'cilindro', name: 'Cilindro d\'ottone', D: 18.36, ov: 0.03, h: 30 },
    { id: 'sfera', name: 'Sfera d\'acciaio', D: 12.7, ov: 0.004 },
    { id: 'moneta', name: 'Moneta da 1 euro', D: 23.25, ov: 0.012, h: 2.33 },
    { id: 'tubo', name: 'Tubo d\'alluminio', D: 25.04, ov: 0.04, h: 40, Din: 21.12 },
    { id: 'mistero', name: 'Pezzo misterioso', D: 31.47, ov: 0.025, h: 26 },
  ],
  interni: [
    { id: 'anello', name: 'Anello d\'acciaio', D: 22.4, ov: 0.02, Dout: 32, h: 12 },
    { id: 'tubo', name: 'Tubo d\'alluminio', D: 21.12, ov: 0.04, Dout: 25.04, h: 40 },
    { id: 'rondella', name: 'Rondella', D: 10.55, ov: 0.03, Dout: 21, h: 2 },
  ],
  profondita: [
    { id: 'foro', name: 'Foro cieco', D: 17.45, ov: 0.015, hole: 12 },
    { id: 'gradino', name: 'Gradino', D: 8.3, ov: 0.02 },
  ],
};
/** Il palmer arriva a 25 mm: niente tubo. */
PIECES.palmer = PIECES.esterni.filter((p) => p.id !== 'tubo');
export const pieceOf = (mode, id) => PIECES[mode].find((p) => p.id === id) || PIECES[mode][0];

/** La misura vera del pezzo, girato dell'angolo phi (rad) attorno al suo asse. */
export const trueSize = (p, phi) => p.D + p.ov * Math.cos(2 * (phi - (p.phi0 || 0.7)));

/**
 * I limiti del cursore imposti dal pezzo (mm di apertura vera, senza l'errore di zero):
 * esterni, i becchi non entrano nel pezzo (s ≥ D); interni e profondità, i becchi e l'asta non escono (s ≤ D).
 */
export function limits(mode, p, phi) {
  if (mode === 'esterni') return p.D > 0 ? [trueSize(p, phi), S_MAX] : [0, S_MAX];
  return [0, trueSize(p, phi)];
}

/** Un pezzo misterioso nuovo: diametro fra 8 e dMax mm, con due decimali. */
export function randomMystery(dMax = 48, rnd = Math.random) {
  return { D: Math.round((8 + rnd() * (dMax - 8)) * 100) / 100, h: Math.round(18 + rnd() * 14), phi0: rnd() * Math.PI };
}

// ───────────────────────── il calibro a forcella ─────────────────────────
// Un albero Ø 20 h7: scostamento superiore 0, inferiore −21 µm. Il lato «passa» (P) è aperto 20,000 mm, il lato
// «non passa» (NP) 19,979 mm. L'albero è buono se entra nel P e non entra nel NP. La forcella non dice la misura:
// dice soltanto se il pezzo è dentro la tolleranza.
export const GAUGE = { nom: 20, P: 20.0, NP: 19.979, name: 'Ø 20 h7' };
/** La forcella scende sull'albero se l'apertura è almeno il diametro. */
export const passes = (D, gap) => D <= gap + 1e-9;
/** L'esito dei due lati: buono, troppo grande (da riprendere al tornio), troppo piccolo (scarto). */
export function verdict(P, NP) {
  if (P === null || NP === null) return null;
  if (!P) return 'grande';
  return NP ? 'piccolo' : 'buono';
}
/** Un lotto di alberi torniti: diametri sparsi attorno a 19,989 mm, con almeno uno troppo grande e uno troppo piccolo. */
export function makeBatch(n = 12, rnd = Math.random) {
  const g = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const out = Array.from({ length: n }, () => Math.round((19.989 + 0.007 * g()) * 1000) / 1000);
  const i = 1 + Math.floor(rnd() * (n / 2 - 1)), j = n / 2 + Math.floor(rnd() * (n / 2));
  out[i] = Math.round((20.003 + rnd() * 0.008) * 1000) / 1000;
  out[j] = Math.round((19.967 + rnd() * 0.009) * 1000) / 1000;
  return out;
}

/** Media, semidispersione e scarto tipo di una serie di letture. */
export function stats(xs) {
  const n = xs.length;
  if (!n) return null;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const min = Math.min(...xs), max = Math.max(...xs);
  const sd = n > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  return { n, mean, min, max, half: (max - min) / 2, sd };
}
