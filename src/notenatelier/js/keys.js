// Virtuelles Klavier (und Schlagzeugflächen, wenn das Schlagzeug gewählt ist).
import { DRUMS } from './model.js';
import { $, esc, ui, restIcon } from './ui.js';

const WHITE = [0, 2, 4, 5, 7, 9, 11], NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'H'];

export class Keys {
  // api: { down(midi) → Handle, up(Handle, alleLos), rest(), back(), state() }
  constructor(el, api) {
    this.el = el; this.api = api; this.oct = 4; this.rec = true; this.chord = false; this.held = new Map();
    addEventListener('resize', () => { if (!el.hidden) this.draw(); });
  }
  draw() {
    const { el } = this, st = this.api.state(), w = el.clientWidth || innerWidth, n = this.drum = st.drum;
    const octs = this.octs = w > 1150 ? 4 : w > 700 ? 3 : w > 480 ? 2 : 1.45;
    const whites = Math.round(octs * 7) + 1;
    this.oct = Math.max(1, Math.min(7 - Math.floor(octs) + 1, this.oct));
    let bed = '';
    if (n) bed = `<div class="pads" id="bed">${DRUMS.map((d) => `<button type="button" class="pad" data-m="${d.midi}">${esc(d.name)}</button>`).join('')}</div>`;
    else {
      const W = [], B = [];
      for (let i = 0; i < whites; i++) {
        const o = this.oct + Math.floor(i / 7), k = i % 7, m = 12 * (o + 1) + WHITE[k];
        W.push(`<div class="wk${k ? '' : ' c'}" data-m="${m}">${NAMES[k]}${k ? '' : o}</div>`);
        if (k !== 2 && k !== 6 && i < whites - 1) B.push(`<div class="bk" data-m="${m + 1}" data-i="${i}"></div>`);
      }
      bed = `<div class="keybed" id="bed">${W.join('')}${B.join('')}</div>`;
    }
    el.innerHTML = `<div class="kbar">
      <button class="tb" type="button" id="k-rec" aria-pressed="${this.rec}">${ui('note')}<span class="lg">In Noten übernehmen</span><span class="sm">Notieren</span></button>
      <button class="tb" type="button" id="k-chord" aria-label="Akkord" title="Akkord: mehrere Tasten nacheinander" aria-pressed="${this.chord}">${ui('chord')}<span class="lg">Akkord</span></button>
      <button class="tb" type="button" id="k-rest" aria-label="Pause einfügen" title="Pause einfügen">${restIcon(st.d)}</button>
      <button class="tb" type="button" id="k-back" aria-label="Letzte Note löschen" title="Letzte Note löschen">${ui('undo')}</button>
      <span class="lab tgt">${esc(st.target)}</span><span class="fill"></span>
      ${n ? '' : `<button class="tb" type="button" id="k-dn" aria-label="Oktave tiefer">${ui('left')}</button><span class="lab"><span class="lg">Oktave </span>${this.oct}</span><button class="tb" type="button" id="k-up" aria-label="Oktave höher">${ui('right')}</button>`}</div>${bed}`;
    if (!n) for (const b of el.querySelectorAll('.bk')) { const u = 100 / whites; b.style.left = `${(+b.dataset.i + 1) * u - u * 0.3}%`; b.style.width = `${u * 0.6}%`; }
    $('#k-rec', el).onclick = () => { this.rec = !this.rec; this.draw(); };
    $('#k-chord', el).onclick = () => { this.chord = !this.chord; this.api.chord(this.chord); this.draw(); };
    $('#k-rest', el).onclick = () => this.api.rest();
    $('#k-back', el).onclick = () => this.api.back();
    if (!n) { $('#k-dn', el).onclick = () => { this.oct--; this.draw(); }; $('#k-up', el).onclick = () => { this.oct++; this.draw(); }; }
    const bed2 = $('#bed', el), at = (e) => { const x = document.elementFromPoint(e.clientX, e.clientY); return x && bed2.contains(x) ? x.closest('[data-m]') : null; };
    const press = (id, k) => { const o = this.held.get(id); if (o?.k === k) return; if (o) { o.k.classList.remove('dn'); this.api.up(o.h, false); } if (!k) { this.held.delete(id); return; } k.classList.add('dn'); this.held.set(id, { k, h: this.api.down(+k.dataset.m, this.rec) }); };
    const off = (e) => { const o = this.held.get(e.pointerId); if (!o) return; o.k.classList.remove('dn'); this.held.delete(e.pointerId); this.api.up(o.h, !this.held.size); };
    bed2.onpointerdown = (e) => { e.preventDefault(); const k = at(e); if (!k) return; try { bed2.setPointerCapture(e.pointerId); } catch { /* egal */ } press(e.pointerId, k); };
    bed2.onpointermove = (e) => { if (!n && !this.rec && this.held.has(e.pointerId)) { const k = at(e); if (k) press(e.pointerId, k); } };
    bed2.onpointerup = bed2.onpointercancel = off;
    bed2.oncontextmenu = (e) => e.preventDefault();
  }
  show(on) { this.el.hidden = !on; if (on) this.draw(); }
}
