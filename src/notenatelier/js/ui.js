// Kleine Bausteine der Oberfläche: Symbole, Dialoge, Meldungen.
import { esc, icon } from './svg.js';

const I = {
  songs: '<path d="M4 5h16M4 10h16M4 15h8"/><circle class="f" cx="15.5" cy="18.5" r="2.5"/><path d="M18 18.5V11"/>',
  undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a6 6 0 0 1 0 12h-4"/>', redo: '<path d="m16 5 4 4-4 4"/><path d="M20 9H10a6 6 0 0 0 0 12h4"/>',
  share: '<path d="M12 15V3M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8"/><circle class="f" cx="12" cy="17" r="1.1"/>',
  hand: '<path d="M6 3l12 9-5.5 1.2L15.5 19l-2.6 1.2-2.9-5.9L6 18z"/>', note: '<ellipse class="f" cx="8" cy="18" rx="4" ry="3" transform="rotate(-18 8 18)"/><path d="M11.6 17V3.5"/><path d="M16 8h6M19 5v6"/>',
  pen: '<path d="m4 20 1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19z"/><path d="m14.5 6 3.5 3.5"/>', erase: '<path d="m8.5 20-5-5a2 2 0 0 1 0-2.8L12.2 3.5a2 2 0 0 1 2.8 0l5.5 5.5a2 2 0 0 1 0 2.8L12.3 20z"/><path d="m8 8 8 8M8.5 20H21"/>',
  play: '<path class="f" d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/>', pause: '<path class="f" d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"/>', stop: '<rect class="f" x="5" y="5" width="14" height="14" rx="2"/>',
  loop: '<path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/>', metro: '<path d="M9 3h6l4 18H5z"/><path d="M12 16 18 6M7 15h10"/>',
  mixer: '<path d="M6 4v16M12 4v16M18 4v16"/><rect class="f" x="3.5" y="13" width="5" height="4" rx="1"/><rect class="f" x="9.5" y="6" width="5" height="4" rx="1"/><rect class="f" x="15.5" y="10" width="5" height="4" rx="1"/>',
  keys: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M9 13v6M15 13v6"/><path class="f" d="M7.5 5h3v8h-3zM13.5 5h3v8h-3z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  edit: '<path d="m4 20 1-4L16 5l3 3L8 19z"/>', more: '<circle class="f" cx="5" cy="12" r="2"/><circle class="f" cx="12" cy="12" r="2"/><circle class="f" cx="19" cy="12" r="2"/>', safe: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>', solo: '<path d="M4 13a8 8 0 0 1 16 0"/><rect class="f" x="3" y="13" width="4.5" height="7" rx="1.5"/><rect class="f" x="16.5" y="13" width="4.5" height="7" rx="1.5"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>', wave: '<path d="M3 12h2l2-6 3 13 3-16 3 14 2-5h3"/>', import: '<path d="M12 3v12M8 11l4 4 4-4"/><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  tie: '<ellipse class="f" cx="4.5" cy="8" rx="3" ry="2.2"/><ellipse class="f" cx="19.5" cy="8" rx="3" ry="2.2"/><path d="M4.5 13.5c4 5 11 5 15 0"/>', install: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M12 7v7M9 11.5l3 3 3-3"/>',
  chord: '<ellipse class="f" cx="8" cy="19" rx="3.6" ry="2.5"/><ellipse class="f" cx="8" cy="13.5" rx="3.6" ry="2.5"/><ellipse class="f" cx="8" cy="8" rx="3.6" ry="2.5"/><path d="M11.5 19V2"/>', section: '<path d="M4 6h16v5H4zM4 15h10v5H4z"/><path d="M19 15v5M16.5 17.5h5"/>',
};
export const ui = (n) => `<svg class="ui" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;

const INST = {
  piano: '<path d="M4 20V9c0-3 3-5 7-5s5 2 5 4 1 3 4 3v9z"/><path d="M4 16h16M8 16v4M12 16v4M16 16v4"/>',
  bass: '<circle cx="8" cy="16" r="5"/><path d="M11.5 12.5 20 4M18 3l3 3M6 16h4"/><circle cx="8" cy="16" r="1"/>',
  guitar: '<path d="M10 9.5c-1.5-1-3.5-.5-4.5 1-.6 1-.3 2-1.3 3-1.8 1.7-1.7 4 0 5.7s4 1.8 5.7 0c1-1 2-.7 3-1.3 1.5-1 2-3 1-4.5"/><circle cx="9.5" cy="14.5" r="1.8"/><path d="M11 13 19 5M17.5 3.5l3 3"/>',
  violin: '<path d="M11 8.5c-1.8-.4-3.5.7-3.8 2.5-.2 1-1 1.2-1.8 1.7C3 14 3 17 5 19s5 2 6.3-.4c.5-.8.7-1.6 1.7-1.8 1.8-.3 2.9-2 2.5-3.8"/><path d="M12 12 20 4M18.5 3l2.5 2.5M14 21 21 12"/>',
  cello: '<path d="M10 7c-2 0-3 1.5-2.7 3 .3 1.2-.3 1.8-1 2.6C4.5 15 6 19 12 19s7.5-4 5.7-6.4c-.7-.8-1.3-1.4-1-2.6C17 8.5 16 7 14 7"/><path d="M12 14V2M10.5 3.5h3M12 19v3M9.5 13v2.5M14.5 13v2.5"/>',
  flute: '<path d="M3 18.5 18.5 3l2.5 2.5L5.5 21z"/><path d="M9.5 14.5h.01M12 12h.01M14.5 9.5h.01"/><path d="M16 5.5l2.5 2.5"/>',
  organ: '<path d="M4 21V8l2-2 2 2v13M8 21V5l2-2 2 2v16M12 21V5l2-2 2 2v16M16 21V8l2-2 2 2v13M3 21h18"/>',
  trumpet: '<path d="M2 11h12c3 0 5-1.5 7-4v10c-2-2.5-4-4-7-4H9"/><path d="M8 7v9M11 7v9M14 7v6"/><rect x="6" y="11" width="10" height="5" rx="2.5"/>',
  drums: '<ellipse cx="12" cy="10" rx="7" ry="2.5"/><path d="M5 10v7c0 1.4 3 2.5 7 2.5s7-1.1 7-2.5v-7M3 3l7 6M21 3l-7 6M7 12v6.5M17 12v6.5"/>',
  synth: '<rect x="2.5" y="6" width="19" height="13" rx="1.5"/><path d="M2.5 12h19M7 12v7M12 12v7M17 12v7"/><circle class="f" cx="6" cy="9" r="1"/><circle class="f" cx="9.5" cy="9" r="1"/><path d="M13 9h6"/>',
};
export const instIcon = (n) => `<svg class="inst" viewBox="0 0 24 24" aria-hidden="true">${INST[n]}</svg>`;

// Notenwerte als Symbol, aus denselben Zeichen wie die Partitur
const M = { 1: 'metWhole', 2: 'metHalf', 4: 'metQuarter', 8: 'metEighth', 16: 'metSixteenth', 32: 'metThirtysecond' };
const R = { 1: ['restWhole', -0.2], 2: ['restHalf', 0.2], 4: ['restQuarter', 0], 8: ['rest8th', 0], 16: ['rest16th', -0.6], 32: ['rest32nd', -0.2] };
export const noteIcon = (d) => icon([['g', M[d], d === 1 ? 0.15 : d >= 8 ? 0.1 : 0.5, d === 1 ? -1 : 0, 1]], [-0.3, -3.1, 2.5, 0.9]);
export const restIcon = (d) => icon([...(d <= 2 ? [['l', -0.1, d === 1 ? -0.2 : 0.2, 2.1, d === 1 ? -0.2 : 0.2, 0.1]] : []), ['g', R[d][0], d <= 2 ? 0.45 : 0.45, R[d][1], 1]], [-0.3, -2, 2.5, 2]);
export const accIcon = (a) => icon([['g', { 1: 'sharp', '-1': 'flat', 0: 'natural' }[a], a ? 0.5 : 0.65, a < 0 ? 0.5 : 0, 1]], [-0.3, -1.9, 2.2, 1.9]);
export const dotIcon = () => icon([['g', 'noteheadBlack', 0.1, 0, 1], ['g', 'dot', 1.65, 0, 1.2]], [-0.2, -1.3, 2.5, 1.3]);

export { esc };
export const $ = (s, r = document) => r.querySelector(s);

export function toast(text, bad = false, ms = 3600) {
  const box = $('#toasts'), t = document.createElement('div');
  if ([...box.children].some((c) => c.textContent === text)) return;
  t.className = 'toast' + (bad ? ' bad' : '');
  t.textContent = text;
  box.append(t);
  while (box.children.length > 2) box.firstChild.remove();
  setTimeout(() => t.remove(), ms);
}

// Dialog öffnen. html ist eigener, bereits maskierter Inhalt.
export function dialog(title, html, { cls = '', onclose } = {}) {
  const d = document.createElement('dialog');
  d.className = cls;
  d.setAttribute('aria-label', title);
  d.innerHTML = `<div class="dhead"><h2>${esc(title)}</h2><button class="x" type="button" aria-label="Schließen">${ui('x')}</button></div><div class="dbody">${html}</div>`;
  document.body.append(d);
  const close = () => { if (d.open) d.close(); };
  $('.x', d).onclick = close;
  d.addEventListener('pointerdown', (e) => { d.outside = e.target === d; });
  d.addEventListener('click', (e) => { if (e.target === d && d.outside) close(); });
  d.addEventListener('close', () => { d.remove(); onclose?.(); });
  d.showModal();
  const f = $('[autofocus]', d);
  if (f && matchMedia('(pointer: fine)').matches) { f.focus(); f.select?.(); } else $('.x', d).focus({ preventScroll: true });
  return { el: d, body: $('.dbody', d), close, $: (s) => $(s, d) };
}
export function confirmBox(title, text, yes) {
  return new Promise((ok) => {
    let r = false;
    const d = dialog(title, `<p>${esc(text)}</p><div class="btns"><button class="btn warn" type="button" id="yes">${esc(yes)}</button><button class="btn" type="button" id="no">Abbrechen</button></div>`, { cls: 'small', onclose: () => ok(r) });
    d.$('#yes').onclick = () => { r = true; d.close(); };
    d.$('#no').onclick = d.close;
  });
}
export function menu(title, items) {
  const d = dialog(title, `<div class="menu">${items.map((i, k) => `<button type="button" data-k="${k}" class="${i.warn ? 'warn' : ''}" ${i.off ? 'disabled' : ''}>${ui(i.icon)}<span>${esc(i.text)}</span></button>`).join('')}</div>`, { cls: 'small' });
  d.body.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) { d.close(); items[b.dataset.k].run(); } });
  return d;
}
