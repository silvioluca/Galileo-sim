// ui.js — pannello dei controlli, la soluzione passo per passo, il riquadro (lo schema disegnato dal circuito montato,
// i grafici), la fascia delle misure. Nessuna fisica qui.
import { createControls } from '../../../shared/js/controls.js';
import { VALUES, leaves, reqOf, reductionSteps } from './network.js';

const NF = [];
const num = (v, d = 1) => (NF[d] || (NF[d] = new Intl.NumberFormat('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(v);
const sig = (v, n = 3) => { if (!isFinite(v) || v === 0) return num(0, 0); const d = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(v)) + 1e-9)); return num(v, d); };
/** Un valore nominale: 220 Ω, 1 kΩ, 2,2 kΩ. */
const nomR = (R) => (R >= 1000 ? `${num(R / 1000, R % 1000 ? 1 : 0)} kΩ` : `${num(R, 0)} Ω`);
/** Una resistenza calcolata, con tre cifre significative. */
const ohm = (R) => (!isFinite(R) ? '∞' : R >= 1000 ? `${sig(R / 1000)} kΩ` : `${sig(R)} Ω`);
const volt = (v) => (Math.abs(v) < 0.0995 && v !== 0 ? `${sig(v * 1000)} mV` : `${num(v, 2)} V`);
const amp = (i) => { const a = Math.abs(i); return a < 1e-6 ? `${num(0, 1)} mA` : a < 1e-3 ? `${sig(i * 1e6)} µA` : a < 1 ? `${sig(i * 1000)} mA` : `${num(i, 3)} A`; };
const watt = (p) => (p < 1 ? `${sig(p * 1000)} mW` : `${num(p, 2)} W`);
const plain = (R) => num(R, R < 10 ? 2 : R < 100 && R % 1 ? 1 : 0);
export const fmt = { num, sig, nomR, ohm, volt, amp, watt };
export const PALETTE = ['#2c67dc', '#e8452c', '#1f9e6e', '#d98a1c', '#7a3fb5', '#0f8b8d', '#b0507a', '#5b6470', '#2c4fa0', '#a33a2a', '#6a8a1c', '#c46a00'];
export const colorOf = (k) => PALETTE[(k - 1) % PALETTE.length];
const niceStep = (v) => { const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p; };
const MONO = '"Geist Mono Variable", Consolas, monospace';
const WHY = { corto: 'i suoi due capi sono collegati da un ponticello: è in cortocircuito', libero: 'ha un capo libero: non ci passa corrente', staccato: 'non è collegato al circuito', aperto: 'il circuito è aperto', bruciato: 'è bruciato: circuito aperto' };
const WHY_SHORT = { corto: 'in corto', libero: 'un capo libero', staccato: 'staccato', aperto: 'circuito aperto', bruciato: 'bruciato' };

/** Il nome di un blocco: R₂ per un resistore, R₂₃ per un gruppo, Req per tutto il circuito. */
function nameOf(t, root) {
  if (t === root) return { b: 'R', s: 'eq' };
  if (t.t === 'R') return { b: 'R', s: String(t.k) };
  const ks = leaves(t).map((l) => l.k);
  return { b: 'R', s: ks.join(ks.some((k) => k > 9) ? ',' : '') };
}
const html = (n, b = n.b) => `${b}<sub>${n.s}</sub>`;

export function createUI(state, ctx, on) {
  const $ = (s, r = document) => r.querySelector(s);
  const { slider, toggle, seg, refresh } = createControls(state, on);
  const T = ctx.text;

  seg('tool', 'Che cosa monti', [['res', 'Resistore', 'clic su due fori: il resistore va fra i due (da 3 a 14 passi)'], ['jump', 'Ponticello', 'clic su due fori: un filo già piegato fra i due'], ['del', 'Togli', 'clic su un componente per toglierlo dalla basetta']]);
  seg('val', 'Il valore', VALUES.map((v) => [v, nomR(v).replace(' ', ' '), `resistore a strato di carbone da 1/4 W, ${nomR(v)} ± 5 %`]), 4);
  toggle('on', 'Acceso', 'l\'uscita dell\'alimentatore');
  slider('Vset', { range: () => [0, 12, 0.01], read: () => state.Vset, write: (v) => { state.Vset = v; }, label: () => 'Tensione impostata', text: T.Vset });
  slider('Ilim', { range: () => [0.01, 1, 0.005], read: () => state.Ilim, write: (v) => { state.Ilim = v; }, label: () => 'Limite di corrente', text: T.Ilim });
  toggle('ideal', 'Componenti e strumenti ideali', 'resistori del valore esatto, ponticelli senza resistenza, amperometro e voltmetro perfetti');
  toggle('dots', 'La corrente', 'i puntini vanno nel verso convenzionale, dal + al −, più veloci dove la corrente è più forte');
  toggle('outline', 'Contorno', 'evidenzia il resistore misurato dal voltmetro');
  toggle('labels', 'Etichette');
  slider('ambient', { range: () => [0, 1, 0.01], read: () => state.ambient, write: (v) => { state.ambient = v; }, label: () => 'Luce ambiente', text: () => (state.ambient < 0.03 ? 'buio' : `${Math.round(state.ambient * 100)} %`) });
  seg('quality', 'Qualità di calcolo', [['low', 'Fluida'], ['medium', 'Bilanciata'], ['high', 'Massima']]);

  const chips = (host, list, key, onId = null) => {
    host.innerHTML = '';
    for (const [id, text, title] of list) {
      const b = document.createElement('button');
      b.className = 'btn'; b.innerHTML = text; if (title) b.title = title; b.dataset.id = id;
      if (onId != null && String(onId) === String(id)) b.classList.add('on');
      b.addEventListener('click', () => on(key, id));
      host.appendChild(b);
    }
  };
  chips($('#presets'), ctx.presets, 'preset');
  for (const id of ['pause', 'note', 'clear', 'fullscreen', 'fresh', 'empty']) $(`#${id}`).addEventListener('click', () => on(id));
  const setPanel = (show) => {
    $('#panel').classList.toggle('collapsed', !show);
    document.body.classList.toggle('panel-off', !show);
    on('layout');
  };
  $('#hide-panel').addEventListener('click', () => setPanel($('#panel').classList.contains('collapsed')));
  $('#panel-toggle').addEventListener('click', () => setPanel(true));
  $('#scrim').addEventListener('click', () => setPanel(false));
  const plot = $('#plot'), pc = plot.getContext('2d');
  const sch = $('#schema'), sc = sch.getContext('2d');
  let clockTxt = '', kinds = '', solHtml = '', vmKey = '';
  const KINDS = [['bars', 'V e I di ciascuno'], ['iv', 'I e V del circuito']];

  return {
    refresh,
    sync() {
      document.querySelectorAll('.only-res').forEach((e) => { e.hidden = state.tool !== 'res'; });
      chips($('#views'), ctx.views(), 'view');
      const key = KINDS.map((x) => x[0]).join();
      if (key !== kinds) {
        kinds = key; const host = $('#plot-kind'); host.innerHTML = '';
        for (const [k, t] of KINDS) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = t; b.addEventListener('click', () => { state.plotKind = k; on('plotKind'); }); host.appendChild(b); }
      }
      document.querySelectorAll('#plot-kind button').forEach((b) => b.classList.toggle('on', b.dataset.k === state.plotKind));
    },
    /** I pulsanti del voltmetro: la basetta intera o uno dei resistori. */
    setVm(list, cur) {
      const k = `${list.map((x) => x[0]).join()}|${cur}`;
      if (k === vmKey) return;
      vmKey = k;
      chips($('#vm'), list, 'vm', cur);
    },
    togglePanel() { setPanel($('#panel').classList.contains('collapsed')); },
    setStatus(text, busy, warn = false) { const s = $('#status'); if (s.textContent !== text) s.textContent = text; s.classList.toggle('busy', !!busy); s.classList.toggle('warn', !!warn); },
    setBuild(text, warn = false) { const s = $('#build'); if (s.innerHTML !== text) s.innerHTML = text; s.classList.toggle('warn', !!warn); },
    setFresh(show) { $('#fresh').classList.toggle('on', !!show); },
    setFps(v) { $('#fps').textContent = v; },
    setClock(txt) { if (txt !== clockTxt) { clockTxt = txt; $('#clock').innerHTML = txt; } },
    setSide(a, b) { const x = $('#side1'), y = $('#side2'); if (x.innerHTML !== a) x.innerHTML = a; if (y.innerHTML !== b) y.innerHTML = b; },
    setPause(label) { const b = $('#pause'); if (b.textContent !== label) b.textContent = label; b.classList.toggle('on', label !== 'Pausa'); },
    setMetrics(cells) {
      const m = $('#metrics');
      if (m.children.length !== cells.length) m.innerHTML = cells.map(() => '<div class="cell"><div class="k"></div><div class="v"></div><div class="s"></div></div>').join('');
      cells.forEach((c, i) => { const el = m.children[i]; el.children[0].textContent = c.k; el.children[1].innerHTML = c.v; el.children[2].innerHTML = c.s || '&nbsp;'; el.title = c.title || ''; el.dataset.p = c.p || 1; });
    },
    boot() { $('#boot').classList.add('done'); setTimeout(() => $('#boot').remove(), 900); },
    layout() {
      const panel = $('#panel');
      const left = panel.classList.contains('collapsed') ? 0 : panel.getBoundingClientRect().right;
      const metrics = $('#metrics').getBoundingClientRect();
      return { left, metricsTop: metrics.height ? metrics.top : innerHeight };
    },

    /**
     * La soluzione passo per passo. d: { th (da theory), rs [{c, k}], V (tensione ai morsetti della basetta) }.
     * I valori sono quelli nominali, con fili e strumenti ideali: quelli che si calcolano sul quaderno.
     */
    setSolution({ th, rs, V }) {
      const out = [];
      const I = isFinite(th.Req) && th.Req > 0 ? V / th.Req : 0;
      if (!rs.length) out.push('<p>La basetta è vuota. Scegli <b>Resistore</b> e fai clic su due fori; i fili dei morsetti arrivano nelle due linee in alto, la <b class="plus">+</b> e la <b class="minus">−</b>.</p>');
      else if (th.kind === 'short') out.push('<p class="warn">I morsetti + e − sono collegati da ponticelli: è un <b>cortocircuito</b>. La resistenza equivalente è quasi zero e l\'alimentatore arriva al limite di corrente.</p>');
      else if (th.kind === 'open') out.push('<p>Fra la linea + e la linea − non c\'è un percorso chiuso: il circuito è <b>aperto</b> e non passa corrente.</p>');
      else if (th.kind === 'sp') {
        const root = th.tree, steps = reductionSteps(root), nm = (t) => html(nameOf(t, root));
        const val = (t) => (t.t === 'R' ? plain(t.R) : sig(reqOf(t)));
        if (root.t === 'R') out.push(`<p>Un resistore solo: R<sub>eq</sub> = ${html(nameOf(root, null))} = <b>${ohm(root.R)}</b>.</p>`);
        else {
          out.push('<h3>La resistenza equivalente</h3><ol class="steps">');
          for (const t of steps) {
            const R = reqOf(t), names = t.ch.map(nm), vals = t.ch.map(val);
            if (t.t === 'S') out.push(`<li><span class="tag s">serie</span>${nm(t)} = ${names.join(' + ')} = ${vals.join(' + ')} = <b>${ohm(R)}</b></li>`);
            else {
              const same = t.ch.every((c) => Math.abs(reqOf(c) - reqOf(t.ch[0])) < 1e-9);
              const how = same ? `${vals[0]} / ${t.ch.length}` : t.ch.length === 2 ? `(${vals[0]} · ${vals[1]}) / (${vals[0]} + ${vals[1]})` : `1 / (${vals.map((v) => `1/${v}`).join(' + ')})`;
              out.push(`<li><span class="tag p">parallelo</span>${nm(t)} = ${names.join(' ∥ ')} = ${how} = <b>${ohm(R)}</b></li>`);
            }
          }
          out.push('</ol>');
        }
        out.push(`<h3>La corrente</h3><p>I = V / R<sub>eq</sub> = ${volt(V)} / ${ohm(th.Req)} = <b>${amp(I)}</b></p>`);
        if (root.t !== 'R') {
          out.push('<h3>Si torna indietro</h3><ul class="steps back">');
          const down = (t, It, Vt) => {
            if (t.t === 'R') return;
            const n = nameOf(t, root), sub = n.s === 'eq' ? '' : `<sub>${n.s}</sub>`;
            if (t.t === 'S') out.push(`<li>In serie la stessa corrente, ${amp(It)}: ${t.ch.map((c) => { const m = nameOf(c, root); return `V<sub>${m.s}</sub> = I${sub}·${html(m)} = <b>${volt(It * reqOf(c))}</b>`; }).join(' · ')}</li>`);
            else out.push(`<li>In parallelo la stessa tensione, ${volt(Vt)}: ${t.ch.map((c) => { const m = nameOf(c, root); return `I<sub>${m.s}</sub> = V${sub} / ${html(m)} = <b>${amp(Vt / reqOf(c))}</b>`; }).join(' · ')}</li>`);
            for (const c of t.ch) { const Rc = reqOf(c); if (t.t === 'S') down(c, It, It * Rc); else down(c, Vt / Rc, Vt); }
          };
          down(root, I, V);
          out.push('</ul>');
        }
      } else {
        out.push(`<p>Il circuito <b>non si riduce</b> a serie e parallelo${th.kind === 'bridge' ? ': c\'è un ponte, un ramo che collega i due lati' : ''}. Si risolve con le leggi di Kirchhoff, scrivendo la legge dei nodi per ogni nodo (il metodo dei nodi).</p>`);
        if (th.kind === 'bridge') {
          const b = th.bridge, R = (e) => reqOf(e.tree), Rn = (e) => html(nameOf(e.tree, null));
          const bal = Math.abs(R(b.PC) * R(b.DN) - R(b.PD) * R(b.CN)) < 1e-6 * R(b.PC) * R(b.DN);
          out.push(bal
            ? `<p class="ok">Il ponte è <b>in equilibrio</b>: ${Rn(b.PC)}/${Rn(b.CN)} = ${Rn(b.PD)}/${Rn(b.DN)}. I due nodi di mezzo hanno lo stesso potenziale e in ${Rn(b.CD)} non passa corrente: lo si può togliere, e allora il circuito si riduce.</p>`
            : `<p>Il ponte non è in equilibrio: ${Rn(b.PC)}/${Rn(b.CN)} ≠ ${Rn(b.PD)}/${Rn(b.DN)}, e in ${Rn(b.CD)} passa corrente.</p>`);
        }
        out.push(`<p>R<sub>eq</sub> = V / I = ${volt(V)} / ${amp(I)} = <b>${ohm(th.Req)}</b></p>`);
      }
      if (rs.length) {
        out.push('<table class="sol"><thead><tr><th></th><th>R</th><th>V</th><th>I</th><th>P</th></tr></thead><tbody>');
        for (const { c, k } of rs) {
          const u = th.unit.get(k), why = th.why.get(k), live = u && !why;
          // sotto il nanoampere è zero (il ponte in equilibrio): niente cifre che vengono solo dagli arrotondamenti
          const zero = live && Math.abs(u.I * V) < 1e-9, Vk = zero ? 0 : live ? Math.abs(u.V * V) : 0, Ik = zero ? 0 : live ? Math.abs(u.I * V) : 0, P = Vk * Ik;
          out.push(`<tr${why ? ` class="dead" title="R${k} ${WHY[why]}"` : ''}><td><i style="background:${colorOf(k)}"></i>R<sub>${k}</sub></td><td>${nomR(c.R)}</td><td>${live ? volt(Vk) : '—'}</td><td>${live ? amp(Ik) : why ? WHY_SHORT[why] : '—'}</td><td${P > 0.25 ? ' class="hot"' : ''}>${live ? watt(P) : '—'}</td></tr>`);
        }
        out.push('</tbody></table>');
        out.push('<p class="small">Valori nominali, fili e strumenti ideali: quelli del quaderno. Gli strumenti misurano i resistori veri (± 5 %).</p>');
      }
      const h = out.join('');
      if (h !== solHtml) { solHtml = h; $('#solution').innerHTML = h; }
    },

    /**
     * Lo schema, disegnato dal circuito montato. d: { th, rs, vmK (0 = basetta), on, cc, V, I, Vtxt, Itxt, live }
     * L'alimentatore a sinistra, l'amperometro in serie sul filo in alto, poi la rete: serie in fila, parallelo in colonna.
     */
    drawCircuit(d) {
      const W = sch.width, H = sch.height;
      sc.fillStyle = '#f7f7f5'; sc.fillRect(0, 0, W, H);
      const ink = '#2a2f36', mute = '#6b7380';
      sc.lineCap = 'round'; sc.lineJoin = 'round';
      const line = (pts, col = ink, w = 3.5) => { sc.strokeStyle = col; sc.lineWidth = w; sc.beginPath(); pts.forEach(([x, y], i) => (i ? sc.lineTo(x, y) : sc.moveTo(x, y))); sc.stroke(); };
      const dot = (x, y) => { sc.fillStyle = ink; sc.beginPath(); sc.arc(x, y, 6, 0, Math.PI * 2); sc.fill(); };
      const label = (txt, x, y, { align = 'center', size = 21, col = ink, bg = null, weight = 600 } = {}) => {
        sc.font = `${weight} ${size}px ${MONO}`; sc.textAlign = align; sc.textBaseline = 'middle';
        if (bg) { const w = sc.measureText(txt).width, x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x; sc.fillStyle = bg; sc.fillRect(x0 - 5, y - size * 0.62, w + 10, size * 1.24); }
        sc.fillStyle = col; sc.fillText(txt, x, y + 1);
      };
      /** «R» con il pedice, centrato in x. */
      const subName = (n, x, y, size, col) => {
        sc.font = `700 ${size}px ${MONO}`; const wb = sc.measureText(n.b).width;
        sc.font = `600 ${Math.round(size * 0.72)}px ${MONO}`; const ws = sc.measureText(n.s).width;
        const x0 = x - (wb + ws) / 2;
        sc.textAlign = 'left'; sc.textBaseline = 'middle'; sc.fillStyle = col;
        sc.font = `700 ${size}px ${MONO}`; sc.fillText(n.b, x0, y);
        sc.font = `600 ${Math.round(size * 0.72)}px ${MONO}`; sc.fillText(n.s, x0 + wb, y + size * 0.28);
      };
      const th = d.th, rs = d.rs, byK = new Map(rs.map((r) => [r.k, r]));
      const xS = 56, xA = 128, x0 = 176, x1 = W - 30;
      let yN = 150, yR = 330;
      // la rete
      const box = (cx, cy, k, ang = 0, U = 120, name = null) => {
        const bw = Math.min(64, U * 0.56), bh = 22, meas = k && k === d.vmK, r = k ? byK.get(k) : null;
        sc.save(); sc.translate(cx, cy); sc.rotate(ang);
        sc.fillStyle = meas ? '#dcebfa' : '#ffffff'; sc.strokeStyle = meas ? '#1f6fb8' : ink; sc.lineWidth = 3.5;
        sc.fillRect(-bw / 2, -bh / 2, bw, bh); sc.strokeRect(-bw / 2, -bh / 2, bw, bh);
        sc.restore();
        return { bw, bh, r };
      };
      if (!rs.length || th.kind === 'open' || th.kind === 'short' || th.kind === 'net') {
        yN = 120; yR = 300;
        if (th.kind === 'short') { line([[xA + 30, yN], [x1, yN], [x1, yR]]); label('cortocircuito', (x0 + x1) / 2, yN - 26, { col: '#c62a1e' }); label('i morsetti sono uniti da ponticelli', (x0 + x1) / 2, yN + 28, { size: 19, col: mute, weight: 500 }); }
        else if (th.kind === 'net') {
          line([[xA + 30, yN], [x0 + 20, yN]]); line([[x1 - 20, yN], [x1, yN], [x1, yR]]);
          sc.setLineDash([10, 8]); sc.strokeStyle = ink; sc.lineWidth = 2.5; sc.beginPath(); sc.roundRect(x0 + 20, yN - 62, x1 - x0 - 40, 124, 14); sc.stroke(); sc.setLineDash([]);
          label(`una rete di ${rs.filter((r) => !th.why.has(r.k)).length} resistori`, (x0 + x1) / 2, yN - 16, {});
          label('non si riduce a serie e parallelo', (x0 + x1) / 2, yN + 18, { size: 19, col: mute, weight: 500 });
        } else {
          line([[xA + 30, yN], [x0 + 70, yN]]); line([[x1 - 70, yN], [x1, yN], [x1, yR]]);
          label(rs.length ? 'circuito aperto' : 'la basetta è vuota', (x0 + x1) / 2, yN, { col: rs.length ? '#c62a1e' : mute });
        }
      } else if (th.kind === 'sp') {
        const m = new Map();
        const meas = (t) => { let r; if (t.t === 'R') r = { w: 1, h: 1 }; else { const cs = t.ch.map(meas); r = t.t === 'S' ? { w: cs.reduce((s, c) => s + c.w, 0), h: Math.max(...cs.map((c) => c.h)) } : { w: Math.max(...cs.map((c) => c.w)) + 0.5, h: cs.reduce((s, c) => s + c.h, 0) }; } m.set(t, r); return r; };
        const M0 = meas(th.tree);
        const U = Math.min(150, (x1 - x0) / M0.w), Uh = Math.min(100, (H - 116) / M0.h);
        // la rete e il filo di ritorno, centrati in altezza; l'alimentatore vuole almeno 150 px
        const top = (M0.h * Uh) / 2 + 30, bot = Math.max((M0.h * Uh) / 2 + 26, 150);
        yN = Math.max(36 + top - 30, Math.min(H - 22 - bot, (H + 14) / 2 + (top - bot) / 2)); yR = yN + bot;
        const small = U < 92 || Uh < 66;
        const draw = (t, x, y) => {
          const s = m.get(t);
          if (t.t === 'R') {
            line([[x, y], [x + U, y]]);
            const { bh, r } = box(x + U / 2, y, t.k, 0, U);
            if (r?.c.burnt) { line([[x + U / 2 - 14, y - 14], [x + U / 2 + 14, y + 14]], '#c62a1e', 4); line([[x + U / 2 - 14, y + 14], [x + U / 2 + 14, y - 14]], '#c62a1e', 4); }
            subName({ b: 'R', s: String(t.k) }, x + U / 2, y - bh / 2 - (small ? 13 : 15), small ? 19 : 21, colorOf(t.k));
            if (!small || Uh >= 60) label(nomR(t.R), x + U / 2, y + bh / 2 + 15, { size: 19, col: mute, weight: 500 });
            return;
          }
          if (t.t === 'S') { let cx = x; for (const c of t.ch) { draw(c, cx, y); cx += m.get(c).w * U; } return; }
          const Wd = s.w * U, bl = x + 0.25 * U, br = x + Wd - 0.25 * U, inner = br - bl;
          line([[x, y], [bl, y]]); line([[br, y], [x + Wd, y]]);
          let yy = y - (s.h * Uh) / 2; const ys = [];
          for (const c of t.ch) {
            const cm = m.get(c), cy = yy + (cm.h * Uh) / 2, cw = cm.w * U, cx = bl + (inner - cw) / 2;
            ys.push(cy); line([[bl, cy], [cx, cy]]); line([[cx + cw, cy], [br, cy]]); draw(c, cx, cy); yy += cm.h * Uh;
          }
          line([[bl, ys[0]], [bl, ys[ys.length - 1]]]); line([[br, ys[0]], [br, ys[ys.length - 1]]]);
          for (const xx of [bl, br]) { dot(xx, y); ys.forEach((cy) => { if (cy > ys[0] + 1 && cy < ys[ys.length - 1] - 1 && Math.abs(cy - y) > 1) dot(xx, cy); }); }
        };
        const xe = x0 + M0.w * U;
        line([[xA + 30, yN], [x0, yN]]);
        draw(th.tree, x0, yN);
        line([[xe, yN], [x1, yN], [x1, yR]]);
      } else {
        // il ponte: i due morsetti a sinistra e a destra, i nodi di mezzo in alto e in basso
        yN = 178; yR = H - 22;
        const b = th.bridge, P = [x0 + 30, yN], N = [x1 - 40, yN], cx = (P[0] + N[0]) / 2, C = [cx, yN - 112], D = [cx, yN + 112];
        line([[xA + 30, yN], P]); line([N, [x1, yN], [x1, yR]]);
        const edge = (e, A, B, side) => {
          line([A, B]);
          const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
          const k = e.tree.t === 'R' ? e.tree.k : 0;
          box(mx, my, k, ang, 120);
          // il nome e il valore accanto al resistore, dalla parte esterna del rombo, sopra il fondo
          const nx = -Math.sin(ang) * side, ny = Math.cos(ang) * side, lx = mx + nx * 50, ly = my + ny * 40;
          const n = nameOf(e.tree, null), vt = e.tree.t === 'R' ? nomR(e.tree.R) : ohm(reqOf(e.tree));
          sc.font = `500 19px ${MONO}`; const tw = sc.measureText(vt).width + 12;
          sc.fillStyle = '#f7f7f5'; sc.fillRect(lx - tw / 2, ly - 24, tw, 46);
          subName(n, lx, ly - 10, 21, k ? colorOf(k) : ink);
          label(vt, lx, ly + 12, { size: 19, col: mute, weight: 500 });
        };
        edge(b.PC, P, C, -1); edge(b.CN, C, N, -1); edge(b.PD, P, D, 1); edge(b.DN, D, N, 1);
        edge(b.CD, C, D, 1);
        for (const p of [P, N, C, D]) dot(...p);
      }
      // l'alimentatore, l'amperometro, il filo di ritorno
      const yM = (yN + yR) / 2;
      line([[xS, yN], [xA - 30, yN]]); line([[xS, yN], [xS, yM - 12]]); line([[xS, yM + 12], [xS, yR], [x1, yR]]);
      sc.strokeStyle = d.on ? ink : '#9aa1ab'; sc.lineWidth = 5;
      for (const [y, half] of [[yM - 12, 30], [yM + 12, 16]]) { sc.beginPath(); sc.moveTo(xS - half, y); sc.lineTo(xS + half, y); sc.stroke(); }
      label('+', xS - 42, yM - 22, { size: 26, col: '#c62a1e', weight: 700 }); label('−', xS - 42, yM + 22, { size: 26, weight: 700 });
      label(d.on ? volt(d.V) : 'spento', xS + 36, yM, { align: 'left', size: 21, bg: '#f7f7f5' });
      if (d.on && d.cc) label('CC', xS + 36, yM + 28, { align: 'left', size: 19, col: '#c62a1e' });
      sc.fillStyle = '#ffffff'; sc.strokeStyle = ink; sc.lineWidth = 3.5; sc.beginPath(); sc.arc(xA, yN, 26, 0, Math.PI * 2); sc.fill(); sc.stroke();
      label('A', xA, yN + 1, { size: 28, col: '#c77b12', weight: 700 });
      if (d.live) {
        const u = 1, ax = (xA + 30 + x0) / 2 + 4;
        sc.fillStyle = '#c62a1e'; sc.beginPath(); sc.moveTo(ax + u * 11, yN); sc.lineTo(ax - u * 9, yN - 9); sc.lineTo(ax - u * 9, yN + 9); sc.closePath(); sc.fill();
        label('I', ax, yN - 22, { size: 21, col: '#c62a1e', weight: 700 });
      }
      // in alto: il tipo di circuito e la resistenza equivalente; in basso: chi non conduce
      const kindTxt = { sp: 'serie e parallelo', bridge: 'un ponte: si risolve con i nodi', net: 'si risolve con i nodi', short: 'cortocircuito', open: 'aperto' }[th.kind] || '';
      if (rs.length) label(kindTxt, 18, 20, { align: 'left', size: 19, col: mute, weight: 500 });
      if (rs.length && th.kind !== 'open') label(`Req = ${ohm(th.Req)}`, W - 18, 20, { align: 'right', size: 21, col: '#1f6fb8' });
      const dead = rs.filter((r) => th.why.has(r.k)).map((r) => `R${r.k} ${WHY_SHORT[th.why.get(r.k)]}`);
      if (dead.length && th.kind !== 'short' && th.kind !== 'open') label(dead.join(' · '), 18, H - 14, { align: 'left', size: 19, col: '#c62a1e', weight: 500, bg: '#f7f7f5' });
      sc.lineCap = 'butt'; sc.lineJoin = 'miter'; sc.textBaseline = 'alphabetic';
    },

    /** Grafico a punti e rette. series: [{x, y, color, width, dash, alpha}]; points: [{x, y, color, r, ring}] */
    drawPlot({ series = [], points = [], X0, X1, Y0, Y1, xLabel, yLabel, legend }) {
      const W = plot.width, Hh = plot.height, padL = 70, padB = 40, padT = 18, padR = 16;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      const xOf = (x) => padL + ((x - X0) / (X1 - X0)) * (W - padL - padR), yOf = (y) => Hh - padB - ((y - Y0) / (Y1 - Y0)) * (Hh - padT - padB);
      pc.font = `500 19px ${MONO}`; pc.fillStyle = '#6b7380';
      const xs = niceStep((X1 - X0) / Math.max(3, Math.round((W - padL - padR) / 145))), ys = niceStep((Y1 - Y0) / Math.max(3, Math.round((Hh - padT - padB) / 55)));
      const dec = (s) => (s < 0.01 ? 3 : s < 0.1 ? 2 : s < 1 ? 1 : 0);
      pc.textAlign = 'center';
      const xlw = pc.measureText(xLabel).width + 34;
      for (let x = Math.ceil(X0 / xs) * xs; x <= X1 + 1e-9; x += xs) {
        const px = xOf(x); pc.strokeStyle = Math.abs(x) < xs / 2 ? 'rgba(18,21,26,0.3)' : 'rgba(18,21,26,0.08)'; pc.beginPath(); pc.moveTo(px, padT); pc.lineTo(px, Hh - padB); pc.stroke();
        if (px < W - padR - xlw) pc.fillText(num(Math.abs(x) < xs / 2 ? 0 : x, dec(xs)), px, Hh - 12);
      }
      pc.textAlign = 'right';
      for (let y = Math.ceil(Y0 / ys) * ys; y <= Y1 + 1e-9; y += ys) {
        const py = yOf(y); pc.strokeStyle = Math.abs(y) < ys / 2 ? 'rgba(18,21,26,0.3)' : 'rgba(18,21,26,0.08)'; pc.beginPath(); pc.moveTo(padL, py); pc.lineTo(W - padR, py); pc.stroke();
        pc.fillText(num(Math.abs(y) < ys / 2 ? 0 : y, dec(ys)), padL - 8, py + 6);
      }
      pc.textAlign = 'left'; pc.fillStyle = '#9aa1ab'; pc.fillText(yLabel, padL + 6, padT + 14);
      pc.textAlign = 'right'; pc.fillText(xLabel, W - padR, Hh - 12);
      if (legend) { let lx = W - padR - 8; for (const [text, col] of legend.slice().reverse()) { const tw = pc.measureText(text).width; pc.fillStyle = col; pc.fillText(text, lx, padT + 14); lx -= tw + 22; } }
      pc.save(); pc.beginPath(); pc.rect(padL, padT - 4, W - padL - padR, Hh - padT - padB + 4); pc.clip();
      for (const s of series) {
        if (s.x.length < 2) continue;
        pc.strokeStyle = s.color; pc.lineWidth = s.width || 3; pc.globalAlpha = s.alpha ?? 1; pc.setLineDash(s.dash || []);
        pc.beginPath(); s.x.forEach((x, i) => (i ? pc.lineTo(xOf(x), yOf(s.y[i])) : pc.moveTo(xOf(x), yOf(s.y[i])))); pc.stroke(); pc.setLineDash([]); pc.globalAlpha = 1;
      }
      for (const p of points) { pc.beginPath(); pc.arc(xOf(p.x), yOf(p.y), p.r || 6, 0, Math.PI * 2); pc.fillStyle = p.color; pc.fill(); if (p.ring) { pc.strokeStyle = p.ring; pc.lineWidth = 2.5; pc.stroke(); } }
      pc.restore();
      pc.strokeStyle = 'rgba(18,21,26,0.35)'; pc.beginPath(); pc.moveTo(padL - 0.5, padT); pc.lineTo(padL - 0.5, Hh - padB); pc.stroke();
    },

    /**
     * Due istogrammi affiancati: le tensioni e le correnti di ciascun resistore, con il totale in grigio.
     * groups: [{title, items: [{label, v, color, txt}], total: {label, v, txt}}]
     */
    drawBars(groups, empty) {
      const W = plot.width, Hh = plot.height;
      pc.clearRect(0, 0, W, Hh); pc.fillStyle = '#f7f7f5'; pc.fillRect(0, 0, W, Hh);
      if (empty) { pc.font = `500 21px ${MONO}`; pc.fillStyle = '#9aa1ab'; pc.textAlign = 'center'; pc.textBaseline = 'middle'; pc.fillText(empty, W / 2, Hh / 2); pc.textBaseline = 'alphabetic'; return; }
      const gw = W / groups.length;
      groups.forEach((g, gi) => {
        const x0 = gi * gw + 18, x1 = (gi + 1) * gw - 14, yT = 48, yB = Hh - 40;
        const all = [...g.items, ...(g.total ? [g.total] : [])], vmax = Math.max(g.floor || 1e-12, ...all.map((it) => it.v)) * 1.08;
        pc.font = `600 19px ${MONO}`; pc.fillStyle = '#2a2f36'; pc.textAlign = 'left'; pc.fillText(g.title, x0, 26);
        pc.strokeStyle = 'rgba(18,21,26,0.3)'; pc.lineWidth = 1.5; pc.beginPath(); pc.moveTo(x0, yB + 0.5); pc.lineTo(x1, yB + 0.5); pc.stroke();
        const n = all.length, slot = (x1 - x0) / n, bw = Math.min(46, slot * 0.66), showV = n <= 6;
        all.forEach((it, i) => {
          const cx = x0 + slot * (i + 0.5), h = (it.v / vmax) * (yB - yT), tot = it === g.total;
          pc.fillStyle = tot ? '#c3c7cd' : it.color; pc.fillRect(cx - bw / 2, yB - h, bw, h);
          pc.font = `600 19px ${MONO}`; pc.textAlign = 'center'; pc.fillStyle = tot ? '#6b7380' : it.color;
          pc.fillText(it.label, cx, Hh - 14);
          if (showV) { pc.font = `500 19px ${MONO}`; pc.fillStyle = '#4a515b'; pc.fillText(it.v < vmax * 0.004 ? '0' : it.txt, cx, Math.max(yT - 2, yB - h - 8)); }
        });
        if (gi > 0) { pc.strokeStyle = 'rgba(18,21,26,0.12)'; pc.beginPath(); pc.moveTo(gi * gw, 12); pc.lineTo(gi * gw, Hh - 12); pc.stroke(); }
      });
    },
  };
}
