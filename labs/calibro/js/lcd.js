// lcd.js — il display a cristalli liquidi del calibro digitale: cifre a sette segmenti, con i segmenti spenti appena
// visibili come nei display veri. Lo usano il display in 3D e il riquadro della lettura.

const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' };

/** Una cifra larga w e alta h, con il segmento spesso t, in (x, y) = angolo in alto a sinistra. */
function digit(g, ch, x, y, w, h, t, on, off) {
  const lit = SEG[ch] || '';
  const bars = { a: [0, 0, 1], g: [0, h / 2, 1], d: [0, h, 1], f: [0, 0, 0], b: [w, 0, 0], e: [0, h / 2, 0], c: [w, h / 2, 0] };
  for (const [s, [sx, sy, hz]] of Object.entries(bars)) {
    const isOn = lit.includes(s);
    if (!isOn && !off) continue;
    g.fillStyle = isOn ? on : off;
    g.beginPath();
    if (hz) {
      const x0 = x + sx + t * 0.55, x1 = x + sx + w - t * 0.55, yc = y + sy;
      g.moveTo(x0, yc); g.lineTo(x0 + t / 2, yc - t / 2); g.lineTo(x1 - t / 2, yc - t / 2); g.lineTo(x1, yc); g.lineTo(x1 - t / 2, yc + t / 2); g.lineTo(x0 + t / 2, yc + t / 2);
    } else {
      const xc = x + sx, y0 = y + sy + t * 0.55, y1 = y + sy + h / 2 - t * 0.55;
      g.moveTo(xc, y0); g.lineTo(xc + t / 2, y0 + t / 2); g.lineTo(xc + t / 2, y1 - t / 2); g.lineTo(xc, y1); g.lineTo(xc - t / 2, y1 - t / 2); g.lineTo(xc - t / 2, y0 + t / 2);
    }
    g.closePath(); g.fill();
  }
}

/**
 * Il display: str è il numero già formattato con il punto decimale ("-18.36"), unit 'mm' o 'in'.
 * (x, y, W, H) il rettangolo del vetro; cells le cifre disponibili (con il segno).
 */
export function drawLCD(g, str, unit, { x = 0, y = 0, W, H, cells = 6, on = true } = {}) {
  const bg = g.createLinearGradient(0, y, 0, y + H);
  bg.addColorStop(0, '#b9c1ad'); bg.addColorStop(1, '#a6ae99');
  g.fillStyle = bg; g.fillRect(x, y, W, H);
  if (!on) return;
  const ink = '#1d2219', ghost = 'rgba(29,34,25,0.07)';
  // le cifre: dalla destra, il punto decimale appartiene alla cifra che lo precede
  const list = [];
  for (const c of String(str)) { if (c === '.') { if (list.length) list[list.length - 1].dp = true; } else list.push({ c, dp: false }); }
  const unitW = W * 0.16, h = H * 0.66, w = h * 0.5, t = h * 0.12, pitch = (W - unitW - W * 0.05) / cells;
  const top = y + (H - h) / 2, right = x + W - unitW;
  g.save();
  // una leggera inclinazione, come le cifre dei display
  g.transform(1, 0, -0.09, 1, 0.09 * (top + h), 0);
  for (let i = 0; i < cells; i++) {
    const item = list[list.length - cells + i];
    const cx = right - (cells - i) * pitch + (pitch - w) / 2;
    digit(g, item ? item.c : ' ', cx, top, w, h, t, ink, ghost);
    if (item && item.dp) { g.fillStyle = ink; g.beginPath(); g.arc(cx + w + (pitch - w) / 2, top + h - t / 4, t * 0.55, 0, Math.PI * 2); g.fill(); }
  }
  g.restore();
  g.fillStyle = ink; g.font = `600 ${Math.round(H * 0.24)}px "Geist Variable", Arial, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillText(unit, right + W * 0.03, top + h);
  g.fillStyle = 'rgba(29,34,25,0.12)'; g.fillText(unit === 'mm' ? 'in' : 'mm', right + W * 0.03, top + h * 0.38);
}
