// ui.js — pannello dei controlli, elenco delle eclissi, riquadro (l'ora, il cielo visto dal luogo scelto,
// il grafico), fascia delle misure. Nessuna astronomia qui: i numeri arrivano già calcolati da main.js.
import { createControls } from '../../../shared/js/controls.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v).replace('-', '−');
/** Una durata in secondi: 6 min 23 s, 1 h 13 min. */
const dur = (s) => { s = Math.round(Math.abs(s)); if (s < 60) return `${s} s`; if (s < 3600) return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return m === 60 ? `${h + 1} h` : `${h} h ${m} min`; };
export const fmt = { num, dur };
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
const SANS = '"Geist Variable", system-ui, sans-serif';
const mute = '#5d6570';

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { toggle, seg, refresh } = createControls(state, on);

  seg('exp', '', [['solar', 'Di Sole', 'la Luna passa davanti al Sole e la sua ombra corre sulla Terra'], ['lunar', 'Di Luna', 'la Luna piena entra nell\'ombra della Terra'], ['seasons', 'Ogni mese?', 'perché le eclissi non capitano a ogni luna nuova e a ogni luna piena']]);
  seg('site', 'Il luogo', ctx.sites.map((s) => [s.key, s.name, s.title]), 3);
  seg('speed', 'Un secondo vale', [[60, '1 minuto'], [300, '5 minuti'], [900, '15 minuti'], [3600, '1 ora']], 4);
  seg('speedS', 'Un secondo vale', [[1, '1 giorno'], [5, '5 giorni'], [15, '15 giorni'], [30, '1 mese']], 4);
  toggle('cones', 'Coni d\'ombra e di penombra', 'e i raggi che vengono dai bordi del Sole');
  toggle('path', 'Percorso dell\'ombra', 'la linea della totalità, o dell\'anello, sul globo');
  toggle('orbit', 'Orbita della Luna', 'e il piano dell\'eclittica, tratteggiato');
  toggle('clouds', 'Nuvole');
  toggle('tilt', 'Inclinazione ingrandita', 'i 5° dell\'orbita della Luna diventano 20°');
  toggle('outline', 'Contorno', 'evidenzia la Luna');
  toggle('labels', 'Etichette');
  seg('quality', 'Qualità di calcolo', [['low', 'Fluida'], ['medium', 'Bilanciata'], ['high', 'Massima']]);

  const chips = (host, list, key) => {
    host.innerHTML = '';
    for (const [id, text, title] of list) {
      const b = document.createElement('button');
      b.className = 'btn'; b.textContent = text; if (title) b.title = title; b.dataset.id = id;
      b.addEventListener('click', () => on(key, id));
      host.appendChild(b);
    }
  };
  chips($('#presets'), ctx.presets, 'preset');
  for (const id of ['go', 'reset', 'peak', 'fullscreen']) $(`#${id}`).addEventListener('click', () => on(id));
  const setPanel = (show) => { $('#panel').classList.toggle('collapsed', !show); document.body.classList.toggle('panel-off', !show); on('layout'); };
  $('#hide-panel').addEventListener('click', () => setPanel($('#panel').classList.contains('collapsed')));
  $('#panel-toggle').addEventListener('click', () => setPanel(true));
  $('#scrim').addEventListener('click', () => setPanel(false));

  const plot = $('#plot'), pc = plot.getContext('2d');
  const sky = $('#sky'), sc = sky.getContext('2d');
  let clockTxt = '', kinds = '', listKey = '';

  return {
    refresh,
    sync() {
      const e = state.exp;
      document.querySelectorAll('[data-only]').forEach((el) => { el.hidden = !el.dataset.only.split(' ').includes(e); });
      chips($('#views'), ctx.views(), 'view');
      const list = ctx.kinds(), key = list.map((x) => x.join()).join('|');
      if (key !== kinds) {
        kinds = key; const host = $('#plot-kind'); host.innerHTML = '';
        for (const [k, t, title] of list) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; b.title = title; b.addEventListener('click', () => { state.plotKind = k; on('plotKind'); }); host.appendChild(b); }
      }
      if (!list.some((x) => x[0] === state.plotKind)) state.plotKind = list[0][0];
      document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind));
      $('#peak').textContent = e === 'seasons' ? 'Alla prossima' : 'Al massimo';
      $('#peak').title = e === 'seasons' ? 'Salta alla prossima eclissi, di Sole o di Luna' : 'Salta al momento del massimo dell\'eclissi';
      $('#reset').textContent = e === 'seasons' ? 'Oggi' : 'Da capo';
      $('#reset').title = e === 'seasons' ? 'Torna alla data di oggi (R)' : 'Ricomincia l\'eclissi dal primo contatto (R)';
    },
    /** L'elenco delle eclissi: righe [id, data, tipo, nota, passata, scelta]. */
    setList(rows, title) {
      const k = rows.map((r) => r.join('|')).join('/') + title;
      if (k === listKey) return;
      listKey = k;
      $('#list-title').textContent = title;
      const host = $('#ecl-list'); host.innerHTML = '';
      for (const [id, date, type, note, past, on_] of rows) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = `erow${past ? ' past' : ''}${on_ ? ' on' : ''}`; b.dataset.id = id;
        b.innerHTML = `<span class="d">${date}</span><span class="t">${type}</span><span class="n">${note}</span>`;
        b.addEventListener('click', () => on('pick', id));
        host.appendChild(b);
      }
      const sel = host.querySelector('.on');
      if (sel) host.scrollTop = Math.max(0, sel.offsetTop - host.offsetTop - 40);
    },
    togglePanel() { setPanel($('#panel').classList.contains('collapsed')); },
    setButtons({ go, lit }) {
      const b = $('#go'), s = b.querySelector('span');
      if (s.textContent !== go) s.textContent = go;
      b.classList.toggle('lit', lit);
    },
    setTitle(t) { const el = $('#live-title'); if (el.textContent !== t) el.textContent = t; },
    setStatus(t, busy) { const s = $('#status'); if (s.textContent !== t) s.textContent = t; s.classList.toggle('busy', !!busy); },
    setFps(v) { $('#fps').textContent = v; },
    setClock(t) { if (t !== clockTxt) { clockTxt = t; $('#clock').innerHTML = t; } },
    setSide(a, b) { const x = $('#side1'), y = $('#side2'); if (x.textContent !== a) x.textContent = a; if (y.textContent !== b) y.textContent = b; },
    setMetrics(cells) {
      const m = $('#metrics');
      if (m.children.length !== cells.length) m.innerHTML = cells.map(() => '<div class="cell"><div class="k"></div><div class="v"></div><div class="s"></div></div>').join('');
      cells.forEach((c, i) => {
        const el = m.children[i], k = `${c.k}|${c.v}|${c.s}`;
        if (el._k === k) return;
        el._k = k; el.children[0].textContent = c.k; el.children[1].innerHTML = c.v; el.children[2].innerHTML = c.s || '&nbsp;'; el.title = (c.s || '').replace(/<[^>]+>/g, ''); el.dataset.p = c.p || 1;
      });
    },
    boot() { $('#boot').classList.add('done'); setTimeout(() => $('#boot').remove(), 900); },
    layout() {
      const panel = $('#panel'), metrics = $('#metrics').getBoundingClientRect();
      return { left: panel.classList.contains('collapsed') ? 0 : panel.getBoundingClientRect().right, metricsTop: metrics.height ? metrics.top : innerHeight };
    },

    // ───────────────────────── il cielo nel riquadro ─────────────────────────
    sky: { canvas: sky, ctx: sc, W: () => sky.width, H: () => sky.height },
    /** Una scritta su una pastiglia semitrasparente, per leggerla sopra il cielo. */
    pill(t, x, y, align = 'left', dark = true, size = 21) {
      sc.font = `500 ${size}px ${MONO}`; sc.textAlign = align; sc.textBaseline = 'alphabetic';
      const w = sc.measureText(t).width, x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
      sc.fillStyle = dark ? 'rgba(8,10,16,0.62)' : 'rgba(247,247,245,0.86)';
      sc.beginPath(); sc.roundRect(x0 - 9, y - size + 1, w + 18, size + 11, 7); sc.fill();
      sc.fillStyle = dark ? '#eef1f6' : '#12151a'; sc.fillText(t, x, y + 1);
    },

    /**
     * Grafico. series: [{x, y, color, width, dash}]; points: [{x, y, color, r, ring, label}];
     * bands: [{x0, x1, color}] (fasce verticali); vlines/hlines: [{x|y, color, label}]; xt/yt: tacche date [[valore, testo]].
     */
    drawPlot({ series = [], points = [], bands = [], vlines = [], hlines = [], X0, X1, Y0, Y1, xLabel, yLabel, legend, xt, yt }) {
      const W = plot.width, Hh = plot.height, padL = 78, padB = 44, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 21px ${MONO}`; pc.fillStyle = mute;
      const dec = (s) => (s < 0.0099 ? 3 : s < 0.099 ? 2 : s < 0.99 ? 1 : 0);
      if (!xt) {
        const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 150)));
        xt = []; for (let x = Math.ceil(X0 / xs - 1e-9) * xs; x <= X1 + 1e-9; x += xs) xt.push([x, num(Math.abs(x) < xs / 2 ? 0 : x, dec(xs))]);
      }
      if (!yt) {
        let ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
        while ((ys / (Y1 - Y0)) * (Hh - padT - padB) < 32) { const p = 10 ** Math.floor(Math.log10(ys) + 1e-9), f = Math.round(ys / p); ys = f === 1 ? 2 * p : f === 2 ? 5 * p : 10 * p; }
        yt = []; for (let y = Math.ceil(Y0 / ys - 1e-9) * ys; y <= Y1 + 1e-9; y += ys) yt.push([y, num(Math.abs(y) < ys / 2 ? 0 : y, dec(ys))]);
      }
      for (const b of bands) { pc.fillStyle = b.color; pc.fillRect(xOf(b.x0), padT, xOf(b.x1) - xOf(b.x0), Hh - padT - padB); }
      pc.textAlign = 'center';
      const xlw = pc.measureText(xLabel).width + 40;
      for (const [x, t] of xt) {
        const p = xOf(x); pc.strokeStyle = 'rgba(18,21,26,0.08)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(p, padT); pc.lineTo(p, Hh - padB); pc.stroke();
        if (t && p < W - padR - xlw) { pc.fillStyle = mute; pc.fillText(t, p, Hh - 14); }
      }
      pc.textAlign = 'right';
      for (const [y, t] of yt) {
        const p = yOf(y); pc.strokeStyle = 'rgba(18,21,26,0.08)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(padL, p); pc.lineTo(W - padR, p); pc.stroke();
        pc.fillStyle = mute; pc.fillText(t, padL - 8, p + 7);
      }
      pc.save(); pc.beginPath(); pc.rect(padL, padT - 4, W - padL - padR, Hh - padT - padB + 4); pc.clip();
      for (const v of vlines) { pc.strokeStyle = v.color; pc.lineWidth = 2; pc.setLineDash([4, 5]); pc.beginPath(); pc.moveTo(xOf(v.x), padT); pc.lineTo(xOf(v.x), Hh - padB); pc.stroke(); pc.setLineDash([]); }
      for (const h of hlines) {
        pc.strokeStyle = h.color; pc.lineWidth = 2; pc.setLineDash([4, 5]); pc.beginPath(); pc.moveTo(padL, yOf(h.y)); pc.lineTo(W - padR, yOf(h.y)); pc.stroke(); pc.setLineDash([]);
        if (h.label) { pc.font = `500 19px ${MONO}`; pc.textAlign = 'left'; pc.fillStyle = h.ink || mute; pc.fillText(h.label, padL + 8, yOf(h.y) - 7); }
      }
      for (const s of series) {
        if (s.x.length < 2) continue;
        pc.strokeStyle = s.color; pc.lineWidth = s.width || 3; pc.setLineDash(s.dash || []); pc.lineJoin = 'round';
        pc.beginPath();
        let pen = false;
        s.x.forEach((x, i) => { const y = s.y[i]; if (y == null || !Number.isFinite(y)) { pen = false; return; } if (pen) pc.lineTo(xOf(x), yOf(y)); else { pc.moveTo(xOf(x), yOf(y)); pen = true; } });
        pc.stroke(); pc.setLineDash([]);
      }
      for (const p of points) {
        pc.beginPath(); pc.arc(xOf(p.x), yOf(p.y), p.r || 6, 0, Math.PI * 2); if (p.color) { pc.fillStyle = p.color; pc.fill(); }
        if (p.ring) { pc.strokeStyle = p.ring; pc.lineWidth = p.ringW || 2.5; pc.stroke(); }
        if (p.label) { pc.font = `600 20px ${MONO}`; const end = xOf(p.x) + 14 + pc.measureText(p.label).width > W - padR; pc.textAlign = end ? 'right' : 'left'; pc.fillStyle = p.ink || p.color || mute; pc.fillText(p.label, xOf(p.x) + (end ? -13 : 13), yOf(p.y) + (p.below ? 26 : -11)); }
      }
      pc.restore();
      const label = (t, x, col) => { const w = pc.measureText(t).width; pc.fillStyle = 'rgba(247,247,245,0.84)'; pc.fillRect((pc.textAlign === 'right' ? x - w : x) - 4, padT - 2, w + 8, 26); pc.fillStyle = col; pc.fillText(t, x, padT + 18); return w; };
      pc.font = `500 21px ${MONO}`; pc.textAlign = 'left'; const yw = label(yLabel, padL + 6, mute);
      pc.textAlign = 'right';
      if (legend) { let lx = W - padR - 6; for (const [t, col] of legend.slice().reverse()) { if (lx - pc.measureText(t).width < padL + yw + 24) break; lx -= label(t, lx, col) + 18; } }
      pc.fillStyle = mute; pc.fillText(xLabel, W - padR, Hh - 14);
      pc.strokeStyle = 'rgba(18,21,26,0.35)'; pc.lineWidth = 1; pc.beginPath(); pc.moveTo(padL - 0.5, padT); pc.lineTo(padL - 0.5, Hh - padB); pc.stroke();
    },
    SANS, MONO,
  };
}
