// Karls Notenatelier: verbindet Partitur, Werkzeuge, Handschrift, Wiedergabe und Speicher.
import * as M from './model.js';
import * as store from './store.js';
import { layout, tickToX } from './layout.js';
import { cmds, defs, systemSvg } from './svg.js';
import { $, accIcon, confirmBox, dialog, dotIcon, esc, instIcon, menu, noteIcon, restIcon, toast, ui } from './ui.js';
import { Player, loadFor, loadInstrument, songWav } from './audio.js';
import { hasNet, loadNet } from './ink.js';
import { learn, loadOwn, recognize } from './recognize.js';
import { Keys } from './keys.js';
import { demoSong } from './demo.js';
import { songPdf } from './pdf.js';
import { songMidi } from './midi.js';

const small = () => innerWidth < 620;
const clone = (o) => JSON.parse(JSON.stringify(o));
const REC_D = [1, 2, 4, 8, 16, 32];

let song = null, L = null, sel = null, cur = null, clip = null, marked = null;
let undo = [], redo = [], lastKey = null, scale = 10;
const tool = { mode: 'select', d: 4, dot: 0, acc: null, rest: false };
const player = new Player();
const el = { scroll: $('#scroll'), paper: $('#paper'), ink: $('#ink'), card: $('#card'), hint: $('#hint'), mixer: $('#mixer') };
document.body.insertAdjacentHTML('beforeend', defs());

// ================= Bearbeiten, Rückgängig, Speichern =================
function edit(fn, { key = null, silent = false } = {}) {
  const before = JSON.stringify(song);
  let r;
  try { r = fn(song); } catch (e) {
    song = JSON.parse(before);
    if (!e.full) throw e;
    toast(e.message, true);
    return undefined;
  }
  if (JSON.stringify(song) === before) return r;
  if (!key || key !== lastKey) { undo.push(before); if (undo.length > 120) undo.shift(); }
  lastKey = key;
  redo = [];
  changed(silent);
  return r ?? true;
}
function changed(silent) {
  song.modified = Date.now();
  if (sel && !M.find(song, sel.id)) sel = null;
  player.setSong(song);
  save();
  if (!silent) render();
  buttons();
}
function step(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(song));
  song = JSON.parse(from.pop());
  lastKey = null;
  fixCursor();
  changed();
  drawMixer();
  if (!$('#keys').hidden) keys.draw();
}

let saveTimer = 0, dirty = false;
function save() {
  dirty = true;
  const ok = store.saveDraft(song);
  $('#saved').textContent = 'Speichert …';
  $('#saved').className = 'saved';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => flush(ok), 350);
}
async function flush(draftOk = true) {
  if (!dirty) return;
  dirty = false;
  try { await store.put(clone(song)); if (!dirty) $('#saved').textContent = 'Gespeichert'; } catch (e) {
    console.warn(e);
    $('#saved').textContent = draftOk ? 'Notspeicher' : 'Nicht gespeichert';
    $('#saved').className = 'saved bad';
    toast('Der Browser lässt kein dauerhaftes Speichern zu (vielleicht ein privates Fenster). Sichere dein Lied unter „Export“ als Projektdatei.', true, 8000);
  }
}

// ================= Partitur zeichnen =================
let sysEls = [], evEls = new Map();
function render() {
  const draw = tool.mode === 'draw', avail = el.scroll.clientWidth - (small() ? 12 : 64);
  const base = draw ? (small() ? 13 : innerWidth < 900 ? 15 : 17) : small() ? 8 : 10;
  scale = base * (store.pref('zoom') || 1);
  const width = Math.max(26, avail / scale - 1.5);
  L = layout(song, { width, min: draw ? Math.min(30, width * 0.6) : small() ? 13 : 11, maxBars: draw ? (width > 85 ? 3 : 2) : 0, gap: draw ? 3 : 0, top: 2.4, bottom: draw ? 3 : 0.5, barNumbers: false });
  el.scroll.classList.toggle('drawing', draw);
  const secs = M.sections(song);
  // Gerüst nur neu aufbauen, wenn sich Aufteilung oder Köpfe ändern
  const frame = JSON.stringify([L.systems.map((s) => [s.si, s.measures.map((m) => m.mi)]), secs, song.title, song.composer, song.tempo, player.loop, song.measures.length]);
  if (render.frame !== frame) {
    render.frame = frame;
    let html = `<div class="sheethead"><h1>${esc(song.title)}</h1>${song.composer ? `<p>${esc(song.composer)}</p>` : ''}</div>`;
    L.systems.forEach((S, k) => {
      const sec = secs[S.si];
      if (S.first) html += `<div class="sechead"><h2><button class="secname" type="button" data-sec="${S.si}">${esc(sec.name)}${ui('edit')}</button></h2>
        <button class="secbtn" type="button" data-loop="${S.si}" aria-pressed="${player.loop?.id === song.measures[sec.start].id}">${ui('loop')}Abschnitt wiederholen</button>${sec.tempo ? `<span class="secbtn">♩ = ${Math.round(sec.tempo)}</span>` : ''}</div>`;
      html += `<div class="system" data-k="${k}"><div class="art"></div>${S.measures.map((m) => `<button class="barnum" type="button" data-bar="${m.mi}" aria-label="Takt ${m.mi + 1} bearbeiten">${m.mi + 1}</button>`).join('')}</div>`;
      if (L.systems[k + 1]?.si !== S.si) html += `<div class="addrow"><button class="add" type="button" data-add="1" data-at="${sec.end}">${ui('plus')}Takt</button><button class="add" type="button" data-add="4" data-at="${sec.end}">${ui('plus')}Notenzeile (4 Takte)</button>${S.si === secs.length - 1 ? `<button class="add big" type="button" data-newsec="1">${ui('plus')}Abschnitt</button>` : ''}</div>`;
    });
    el.paper.innerHTML = html;
    sysEls = [...el.paper.querySelectorAll('.system')].map((div) => ({ div, art: $('.art', div), nums: [...div.querySelectorAll('.barnum')], html: '' }));
  }
  L.systems.forEach((S, k) => {
    const E = sysEls[k], html = systemSvg(S, scale);
    if (E.html !== html) {
      E.html = html;
      E.art.innerHTML = html;
      E.div.style.height = `${S.h * scale}px`;
      E.div.style.containIntrinsicSize = `auto ${S.h * scale}px`;
      S.measures.forEach((m, i) => { E.nums[i].style.left = `${(m.x + 0.1) * scale}px`; E.nums[i].style.top = `${Math.max(0, S.top - 5.2) * scale - 4}px`; });
    }
  });
  evEls = new Map();
  for (const g of el.paper.querySelectorAll('.ev')) for (const id of g.dataset.id.split(' ')) { const a = evEls.get(id); if (a) a.push(g); else evEls.set(id, [g]); }
  marks();
  showHead();
  drawInk();
}

function marks() {
  el.paper.querySelectorAll('.sel').forEach((e) => e.classList.remove('sel'));
  if (sel) evEls.get(sel.id)?.forEach((g) => { if (g.children.length && g.dataset.id === sel.id) g.classList.add('sel'); });
  $('.caret')?.remove();
  el.paper.querySelectorAll('.barnum.act').forEach((b) => b.classList.remove('act'));
  if (marked != null) el.paper.querySelector(`[data-bar="${marked}"]`)?.classList.add('act');
  const w = cur && !sel && where(cur.mi, cur.sid);
  if (w && (tool.mode !== 'draw')) {
    const ev = w.S.events.filter((e) => e.mi === cur.mi && e.sid === cur.sid && !e.ghost), next = ev[cur.idx], last = ev[ev.length - 1];
    const x = next ? next.x - 0.7 : last ? Math.min(w.Ms.x + w.Ms.w - 0.4, last.x + last.w + 0.7) : w.Ms.cx + 0.6;
    const c = document.createElement('div');
    c.className = 'caret';
    Object.assign(c.style, { left: `${x * scale}px`, top: `${(w.st.y - 0.8) * scale}px`, height: `${5.6 * scale}px` });
    sysEls[w.k].div.append(c);
  }
  drawCard();
}
function where(mi, sid) {
  const k = L.systems.findIndex((S) => S.measures.some((m) => m.mi === mi));
  if (k < 0) return null;
  const S = L.systems[k], st = S.staves.find((s) => s.sid === sid);
  return st && { k, S, st, Ms: S.measures.find((m) => m.mi === mi) };
}
const fresh = (ids) => ids.forEach((id) => evEls.get(id)?.forEach((g) => { g.classList.remove('fresh'); void g.getBoundingClientRect(); g.classList.add('fresh'); }));

// Bildschirm → Partitur
function locate(cx, cy) {
  let best = null, bd = Infinity;
  sysEls.forEach((E, k) => { const r = E.div.getBoundingClientRect(), d = cy < r.top ? r.top - cy : cy > r.bottom ? cy - r.bottom : 0; if (d < bd) { bd = d; best = { k, r }; } });
  if (!best) return null;
  const S = L.systems[best.k], x = (cx - best.r.left) / scale, y = (cy - best.r.top) / scale;
  const st = S.staves.reduce((a, b) => (Math.abs(b.y + 2 - y) < Math.abs(a.y + 2 - y) ? b : a));
  const Ms = S.measures.find((m) => x < m.x + m.w) || S.measures[S.measures.length - 1];
  return { k: best.k, S, x, y, st, Ms, off: bd, inside: x > S.left && x < S.width + 2 };
}
const stepAt = (st, y) => M.CLEFS[st.clef].bottom + 8 - Math.round((y - st.y) * 2);
const lane = (p) => p.S.events.filter((e) => e.mi === p.Ms.mi && e.sid === p.st.sid && !e.ghost);
const midX = (e) => e.x + e.w / 2;
function hitNote(p, r = 0.95) {
  let best = null, bd = r * r;
  for (const e of p.S.events) {
    if (e.ghost) continue;
    const pts = e.rest ? [{ x: e.x, y: e.y, ni: null }] : e.heads;
    for (const h of pts) { const dx = Math.max(0, Math.abs(h.x + e.w / 2 - p.x) - 0.35), dy = Math.max(0, Math.abs(h.y - p.y) - (e.rest ? 0.8 : 0)), d = dx * dx + dy * dy; if (d < bd) { bd = d; best = { e, ni: h.ni, h }; } }
  }
  return best;
}
const partOf = (sid) => song.parts.find((p) => p.staves.some((s) => s.id === sid));
const clefOf = (sid) => M.staffById(song, sid)?.clef;

function select(id, ni = null) {
  sel = id ? { id, ni } : null;
  const f = id && M.find(song, id);
  if (f) { cur = { mi: f.mi, sid: f.sid, idx: f.ei + 1 }; activePart(f.sid); }
  marks();
  buttons();
}
let actPart = null;
function activePart(sid) { if (actPart === sid) return; actPart = sid; drawMixer(); if (!$('#keys').hidden) keys.draw(); }
function fixCursor() {
  const st = M.allStaves(song);
  if (!cur || !st.some((s) => s.id === cur.sid)) cur = { mi: 0, sid: st[0].id, idx: 0 };
  cur.mi = Math.min(cur.mi, song.measures.length - 1);
  if (!st.some((s) => s.id === actPart)) actPart = cur.sid;
}
function hear(ev, sid, only) {
  if (player.playing || !ev || M.isRest(ev)) return;
  const p = partOf(sid), clef = clefOf(sid);
  for (const n of only ? [only] : ev.n) player.note(p, M.noteMidi(n, clef), Math.min(1.2, (M.evTicks(ev) / 480) * (60 / song.tempo))).catch(soundFail);
}
let failed = false;
const soundFail = (e) => { console.warn(e); if (!failed) toast('Die Instrumentenklänge konnten nicht geladen werden. Prüfe deine Internetverbindung.', true); failed = true; };

// ================= Noten setzen, verschieben, löschen =================
function newNote(m, sid, idx, s, acc = tool.acc) {
  const clef = clefOf(sid);
  if (clef === 'perc') return { s: M.drumAt(s).step, a: 0 };
  return acc == null ? { s, a: M.impliedAlter(m, sid, idx, s) } : { s, a: acc, ...(acc === 0 ? { f: true } : {}) };
}
function placeAt(p) {
  const evs = lane(p), sid = p.st.sid, s = Math.max(1, Math.min(68, stepAt(p.st, p.y))), near = evs.find((e) => Math.abs(midX(e) - p.x) < 1);
  const id = edit((song) => {
    const m = song.measures[p.Ms.mi];
    if (near && !near.rest && !tool.rest) { // Akkord
      const e = m.ev[sid][near.ei];
      M.addToChord(e, newNote(m, sid, near.ei, s));
      return e.id;
    }
    const idx = near ? near.ei : evs.filter((e) => midX(e) < p.x).length;
    const e = M.newEvent(tool.d, tool.dot, []);
    if (!tool.rest) e.n = [newNote(m, sid, idx, s)];
    return M.place(m, sid, idx, e, !!near?.rest).id;
  });
  if (typeof id !== 'string') return;
  const f = M.find(song, id);
  select(id, f.e.n.findIndex((n) => n.s === s));
  fresh([id]);
  hear(f.e, sid, f.e.n.find((n) => n.s === s));
}
function eraseAt(p) {
  const h = hitNote(p, 1.1);
  if (!h || (h.e.rest && !h.e.id)) return false;
  edit((s) => { const f = M.find(s, h.e.id); M.removeNote(f.m, f.sid, f.ei, h.ni); }, { key: eraseAt.key });
  return true;
}
const withSel = (fn, o) => { const f = sel && M.find(song, sel.id); if (!f) return; edit((s) => { const g = M.find(s, sel.id); return fn(g, sel.ni != null ? g.e.n[sel.ni] : null); }, o); const g = sel && M.find(song, sel.id); if (g) { if (sel.ni != null && sel.ni >= g.e.n.length) sel.ni = g.e.n.length - 1; hear(g.e, g.sid, g.e.n[sel.ni]); } };
const setSelDur = (d, dot) => withSel((f) => M.setDuration(f.m, f.sid, f.ei, d ?? f.e.d, dot ?? f.e.dot));
function setSelAcc(a) {
  withSel((f, n) => {
    const l = n ? [n] : f.e.n;
    if (clefOf(f.sid) === 'perc') return;
    const all = l.every((x) => x.a === a && (a || x.f));
    for (const x of l) { if (all) { delete x.f; x.a = M.keyAlter(f.m.ks, x.s); } else { x.a = a; if (a === 0) x.f = true; else delete x.f; } }
  });
}
function moveSel(d) {
  let to = null;
  withSel((f, n) => {
    const perc = clefOf(f.sid) === 'perc';
    for (const x of n ? [n] : f.e.n) {
      if (perc) { const all = M.DRUMS.map((q) => q.step).sort((a, b) => a - b), i = all.indexOf(M.drumAt(x.s).step) + Math.sign(d); x.s = all[Math.max(0, Math.min(all.length - 1, i))]; } else { x.s = Math.max(1, Math.min(68, x.s + d)); x.a = M.impliedAlter(f.m, f.sid, f.ei, x.s); delete x.f; }
      to = x;
    }
    f.e.n = f.e.n.filter((x, i, a) => a.findIndex((z) => z.s === x.s) === i);
    M.sortNotes(f.e);
    if (sel.ni != null) sel.ni = f.e.n.indexOf(to);
  }, { key: 'move' + sel?.id });
}
function deleteSel() {
  if (!sel) return;
  const f = M.find(song, sel.id), ni = sel.ni;
  if (!f) return;
  edit((s) => { const g = M.find(s, sel.id); M.removeNote(g.m, g.sid, g.ei, ni); });
  const l = song.measures[f.mi].ev[f.sid] || [], keep = l[f.ei];
  sel = null;
  cur = { mi: f.mi, sid: f.sid, idx: Math.min(f.ei + (keep && M.isRest(keep) ? 1 : 0), l.length) };
  marks();
  buttons();
}
function tieSel() {
  withSel((f, n) => {
    const l = n ? [n] : f.e.n, on = !l.every((x) => x.t), next = f.l[f.ei + 1] || song.measures[f.mi + 1]?.ev[f.sid]?.[0];
    if (on && !l.some((x) => next?.n.some((z) => z.s === x.s && z.a === x.a))) { toast('Ein Haltebogen verbindet zwei gleiche Töne. Setze zuerst den gleichen Ton direkt dahinter.', true); return; }
    for (const x of l) if (on) x.t = true; else delete x.t;
  });
}

// ================= Zeiger: Tippen, Ziehen =================
let drag = null, penSeen = 0;
el.scroll.addEventListener('touchstart', (e) => {
  if (e.target.closest('button')) return;
  if (tool.mode === 'draw') { if (e.cancelable) e.preventDefault(); return; }
  if (e.touches.length === 1 && e.cancelable) { const p = locate(e.touches[0].clientX, e.touches[0].clientY); if (p && p.off < 4 && hitNote(p)) e.preventDefault(); }
}, { passive: false });

el.scroll.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button') || e.button > 0) return;
  if (e.pointerType === 'pen') penSeen = Date.now();
  if (tool.mode === 'draw') return inkDown(e);
  const p = locate(e.clientX, e.clientY);
  if (!p) return;
  if (tool.mode === 'erase') { eraseAt.key = 'erase' + Date.now(); drag = { id: e.pointerId, erase: eraseAt(p) || e.pointerType !== 'touch', x: e.clientX, y: e.clientY }; return; }
  const h = p.off < 4 && hitNote(p, tool.mode === 'write' ? 0.62 : 0.95);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, p, h, snap: JSON.stringify(song) };
  if (h?.e.id) { select(h.e.id, h.ni); try { el.scroll.setPointerCapture(e.pointerId); } catch { /* egal */ } }
});
el.scroll.addEventListener('pointermove', (e) => {
  if (tool.mode === 'draw') return inkMove(e);
  if (!drag) return hover(e);
  if (e.pointerId !== drag.id) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 7) drag.moved = true;
  if (drag.erase) { const p = locate(e.clientX, e.clientY); if (p) eraseAt(p); return; }
  if (!drag.h || !drag.moved) return;
  dragNote(e, false);
});
const drop = (e) => {
  if (tool.mode === 'draw') return inkUp(e);
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag;
  if (d.h) { if (d.moved) dragNote(e, true); else { const f = M.find(song, d.h.e.id); if (f) hear(f.e, f.sid, f.e.n[d.h.ni]); } drag = null; return; }
  drag = null;
  if (d.moved || tool.mode === 'erase' || e.type === 'pointercancel') return;
  const p = d.p;
  if (p.off > 4 || !p.inside) return;
  marked = null;
  if (tool.mode === 'write') return placeAt(p);
  sel = null;
  cur = { mi: p.Ms.mi, sid: p.st.sid, idx: lane(p).filter((x) => midX(x) < p.x).length };
  activePart(cur.sid);
  const x = p.S.events.filter((v) => v.mi === cur.mi && v.sid === cur.sid && !v.bar)[cur.idx];
  if (!player.playing) player.seek(player.C.starts[cur.mi] + Math.min(p.Ms.cap - 1, x ? x.t : 0));
  marks();
  showHead();
  buttons();
};
el.scroll.addEventListener('pointerup', drop);
el.scroll.addEventListener('pointercancel', drop);
el.scroll.addEventListener('pointerleave', () => $('.hover')?.remove());

function dragNote(e, done) {
  const d = drag, id = d.h.e.id, p = locate(e.clientX, e.clientY);
  if (e.type === 'pointercancel') { song = JSON.parse(d.snap); changed(); return; }
  if (!p) return;
  const before = JSON.parse(d.snap), src = M.find(before, id);
  if (!src) return;
  const dy = Math.round(((e.clientY - d.y) / scale) * 2), ni = d.h.ni, sideways = Math.abs(e.clientX - d.x) / scale > 1.6 || p.st.sid !== src.sid;
  const apply = (s) => {
    const f = M.find(s, id), only = ni != null && f.e.n.length > 1 && !sideways;
    let shiftBy = -dy;
    if (sideways && p.st.sid !== src.sid && !M.isRest(f.e)) shiftBy = stepAt(p.st, p.y) - f.e.n[ni ?? 0].s;
    for (const x of only ? [f.e.n[ni]] : f.e.n) {
      if (clefOf(p.st.sid) === 'perc') x.s = M.drumAt(x.s + shiftBy).step;
      else if (shiftBy) { x.s = Math.max(1, Math.min(68, x.s + shiftBy)); x.a = M.impliedAlter(f.m, f.sid, f.ei, x.s); delete x.f; }
    }
    const moved = f.e.n[ni];
    M.sortNotes(f.e);
    if (sel) sel.ni = ni == null ? null : f.e.n.indexOf(moved);
    if (!sideways) return;
    // Neuer Platz: Reihenfolge der übrigen Zeichen im Zieltakt
    const others = d.lane?.key === `${p.Ms.mi}/${p.st.sid}` ? d.lane.l : lane(p).filter((v) => v.id !== id).map((v) => ({ id: v.id, x: midX(v), rest: v.rest }));
    d.lane = { key: `${p.Ms.mi}/${p.st.sid}`, l: others };
    const same = src.mi === p.Ms.mi && src.sid === p.st.sid, ev = f.e;
    // Folgen im alten Takt noch Noten, bleibt dort eine Pause stehen, damit der Rhythmus stimmt
    if (!same && !M.isRest(ev) && f.l.slice(f.ei + 1).some((x) => !M.isRest(x))) f.l[f.ei] = M.newEvent(ev.d, ev.dot);
    else f.l.splice(f.ei, 1);
    const m2 = s.measures[p.Ms.mi], l2 = M.voice(m2, p.st.sid), on = others.find((o) => Math.abs(o.x - p.x) < 0.9);
    if (on && !on.rest && !M.isRest(ev)) { const t = l2.find((q) => q.id === on.id); ev.n.forEach((n) => M.addToChord(t, n)); if (sel) sel = { id: t.id, ni: null }; return; }
    const nx = others.find((o) => o.x > p.x), at = on ? l2.findIndex((q) => q.id === on.id) : nx ? l2.findIndex((q) => q.id === nx.id) : l2.length;
    M.place(m2, p.st.sid, at < 0 ? l2.length : at, ev, !!on?.rest);
  };
  if (!done) { // Vorschau: nur Tonhöhe sofort zeigen, seitlich folgt eine Marke
    const sig = `${dy}/${sideways ? p.Ms.mi + p.st.sid + lane(p).filter((v) => midX(v) < p.x).length : ''}`;
    if (sig === d.sig) return;
    d.sig = sig;
    song = JSON.parse(d.snap);
    if (!sideways && ni != null) { apply(song); render(); hear(M.find(song, id).e, src.sid, M.find(song, id).e.n[sel.ni]); } else { render(); if (sideways) { cur = { mi: p.Ms.mi, sid: p.st.sid, idx: lane(p).filter((v) => midX(v) < p.x).length }; const s = sel; sel = null; marks(); sel = s; } }
    return;
  }
  song = JSON.parse(d.snap);
  if (d.h.ni != null) sel = { id, ni: d.h.ni };
  edit((s) => { apply(s); });
  render();
  const f = sel && M.find(song, sel.id);
  if (f) { hear(f.e, f.sid); select(f.e.id, sel.ni); }
}

function hover(e) {
  $('.hover')?.remove();
  if (tool.mode !== 'write' || e.pointerType === 'touch' || e.target.closest('button')) return;
  const p = locate(e.clientX, e.clientY);
  if (!p || p.off > 0 || !p.inside || Math.abs(p.y - p.st.y - 2) > 6) return;
  const y = tool.rest ? 2 : Math.round((p.y - p.st.y) * 2) / 2, c = [];
  if (tool.rest) c.push(['g', { 1: 'restWhole', 2: 'restHalf', 4: 'restQuarter', 8: 'rest8th', 16: 'rest16th', 32: 'rest32nd' }[tool.d], p.x - 0.5, p.st.y + (tool.d === 1 ? 1 : 2), 1]);
  else {
    c.push(['g', tool.d === 1 ? 'noteheadWhole' : tool.d === 2 ? 'noteheadHalf' : 'noteheadBlack', p.x - 0.6, p.st.y + y, 1]);
    for (let l = -1; l >= y; l--) c.push(['l', p.x - 1, p.st.y + l, p.x + 1, p.st.y + l, 0.15]);
    for (let l = 5; l <= y; l++) c.push(['l', p.x - 1, p.st.y + l, p.x + 1, p.st.y + l, 0.15]);
  }
  const E = sysEls[p.k].div;
  E.insertAdjacentHTML('beforeend', `<svg class="hover" width="${p.S.width * scale}" height="${p.S.h * scale}" viewBox="0 0 ${p.S.width} ${p.S.h}">${cmds(c)}</svg>`);
  const h = E.lastElementChild;
  h.style.left = h.style.top = 0;
}

// ================= Handschrift =================
let strokes = [], live = new Map(), inkTimer = 0, pending = null, fading = [];
const g2 = el.ink.getContext('2d');
function inkDown(e) {
  const finger = e.pointerType === 'touch';
  live.set(e.pointerId, { x: e.clientX, y: e.clientY, finger });
  const fingers = [...live.values()].filter((v) => v.finger).length;
  if (finger && (penSeen > Date.now() - 6e5 || fingers > 1)) { // mit Stift: Finger verschieben das Blatt
    for (const v of live.values()) { v.pan = true; if (v.pts) { strokes = strokes.filter((s) => s !== v.pts); v.pts = null; } }
    drawInk();
    return;
  }
  try { el.scroll.setPointerCapture(e.pointerId); } catch { /* egal */ }
  clearTimeout(inkTimer);
  const pts = [[e.clientX, e.clientY + el.scroll.scrollTop]];
  pts.t = Date.now();
  live.get(e.pointerId).pts = pts;
  strokes.push(pts);
  drawInk();
}
function inkMove(e) {
  const v = live.get(e.pointerId);
  if (!v) return;
  if (v.pan) {
    const n = [...live.values()].filter((q) => q.pan).length;
    el.scroll.scrollTop -= (e.clientY - v.y) / n;
    el.scroll.scrollLeft -= (e.clientX - v.x) / n;
    v.x = e.clientX; v.y = e.clientY;
    return;
  }
  if (!v.pts) return;
  const ev = e.getCoalescedEvents?.() || [];
  for (const q of ev.length ? ev : [e]) { const p = [q.clientX, q.clientY + el.scroll.scrollTop], l = v.pts[v.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.8) v.pts.push(p); }
  drawInk();
}
function inkUp(e) {
  const v = live.get(e.pointerId);
  live.delete(e.pointerId);
  if (!v?.pts) return;
  if (e.type === 'pointercancel') { strokes = strokes.filter((s) => s !== v.pts); drawInk(); return; }
  clearTimeout(inkTimer);
  // Kurzer Tipp genau auf einen Notenkopf: auswählen statt zeichnen
  const s = v.pts, w = Math.max(...s.map((p) => p[0])) - Math.min(...s.map((p) => p[0])), h = Math.max(...s.map((p) => p[1])) - Math.min(...s.map((p) => p[1]));
  if (strokes.length === 1 && Math.max(w, h) < scale * 0.4 && Date.now() - s.t < 350) {
    const p = locate(s[0][0], s[0][1] - el.scroll.scrollTop), hit = p && hitNote(p, 0.4);
    if (hit?.e.id) { strokes = []; drawInk(); select(hit.e.id, hit.ni); const f = M.find(song, hit.e.id); hear(f.e, f.sid, f.e.n[hit.ni]); return; }
  }
  inkTimer = setTimeout(readInk, store.pref('delay') || 700);
}
function drawInk() {
  const c = el.ink, dpr = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = W * dpr; c.height = H * dpr; }
  g2.setTransform(dpr, 0, 0, dpr, 0, 0);
  g2.clearRect(0, 0, W, H);
  if (tool.mode !== 'draw') return;
  const r = c.getBoundingClientRect(), T = el.scroll.scrollTop;
  g2.lineCap = g2.lineJoin = 'round';
  g2.lineWidth = Math.max(2.4, scale * 0.17);
  const path = (s) => {
    g2.beginPath();
    g2.moveTo(s[0][0] - r.left, s[0][1] - r.top - T);
    if (s.length === 1) g2.lineTo(s[0][0] - r.left + 0.1, s[0][1] - r.top - T);
    for (let i = 1; i < s.length - 1; i++) g2.quadraticCurveTo(s[i][0] - r.left, s[i][1] - r.top - T, (s[i][0] + s[i + 1][0]) / 2 - r.left, (s[i][1] + s[i + 1][1]) / 2 - r.top - T);
    if (s.length > 1) g2.lineTo(s[s.length - 1][0] - r.left, s[s.length - 1][1] - r.top - T);
    g2.stroke();
  };
  const now = performance.now();
  fading = fading.filter((f) => f.until > now);
  for (const f of fading) { g2.globalAlpha = Math.min(1, (f.until - now) / f.ms); g2.strokeStyle = f.color; f.s.forEach(path); }
  g2.globalAlpha = 1;
  g2.strokeStyle = '#007a8a';
  pending?.ink.forEach(path);
  g2.strokeStyle = '#14314f';
  strokes.forEach(path);
  if (fading.length) requestAnimationFrame(drawInk);
}
el.scroll.addEventListener('scroll', () => { if (tool.mode === 'draw') drawInk(); }, { passive: true });

// Die Erkennung (160 KB) kommt nach. Wer schneller zeichnet, dessen Striche bleiben stehen, bis sie da ist.
let netLoad = null;
const needNet = () => (netLoad ??= import('./net.js').then((n) => loadNet(n.default)).catch((e) => { netLoad = null; throw e; }));
function readInk() {
  if (!strokes.length || live.size && [...live.values()].some((v) => v.pts)) return;
  if (!hasNet()) {
    needNet().then(() => { clearTimeout(inkTimer); inkTimer = setTimeout(readInk, 50); }).catch(() => {
      toast('Die Handschrifterkennung konnte nicht geladen werden. Prüfe deine Internetverbindung, dann geht es weiter.', true);
      clearTimeout(inkTimer);
      inkTimer = setTimeout(readInk, 4000);
    });
    return;
  }
  const raw = strokes;
  strokes = [];
  const T = el.scroll.scrollTop, box = raw.flat(), cx = (Math.min(...box.map((p) => p[0])) + Math.max(...box.map((p) => p[0]))) / 2, cy = (Math.min(...box.map((p) => p[1])) + Math.max(...box.map((p) => p[1]))) / 2 - T;
  const P = locate(cx, cy), r = P && sysEls[P.k].div.getBoundingClientRect();
  const fail = (text) => { fading.push({ s: raw, until: performance.now() + 900, ms: 900, color: '#b3203a' }); drawInk(); toast(text, true); };
  if (!P || P.off > 60) return fail('Zeichne bitte direkt auf die Notenlinien.');
  const S = P.S, base = P.st.y, sp = raw.map((s) => s.map(([x, y]) => [(x - r.left) / scale, (y - T - r.top) / scale - base]));
  const inBox = (b) => S.events.filter((e) => !e.ghost && midX(e) > b.x0 - 0.2 && midX(e) < b.x1 + 0.2 && (e.rest ? e.y > base + b.y0 - 1 && e.y < base + b.y1 + 1 : e.heads.some((h) => h.y > base + b.y0 - 0.5 && h.y < base + b.y1 + 0.5)));
  const res = recognize(sp, (b) => inBox(b).length > 0);
  const out = applyInk(res, S, base, inBox, raw);
  if (out.fail) fail(out.fail); else { fading.push({ s: raw, until: performance.now() + 260, ms: 260, color: '#14314f' }); drawInk(); }
  if (out.note) toast(out.note);
}

// Erkannte Zeichen in die Partitur übernehmen
function applyInk(res, S, base, inBox, raw) {
  let last = null, failText = null, info = null;
  const added = [], cyOf = (r) => { const y = r.strokes.flat().map((p) => p[1]); return (Math.min(...y) + Math.max(...y)) / 2; };
  edit((song) => {
    for (const r of res) {
      const st = r.strokes ? S.staves.reduce((a, b) => (Math.abs(b.y + 2 - base - cyOf(r)) < Math.abs(a.y + 2 - base - cyOf(r)) ? b : a)) : S.staves.find((s) => s.y === base);
      const Ms = S.measures.find((m) => r.x < m.x + m.w) || S.measures[S.measures.length - 1], m = song.measures[Ms.mi], sid = st.sid;
      const evs = S.events.filter((e) => e.mi === Ms.mi && e.sid === sid && !e.ghost && M.find(song, e.id)), stepOf = (y) => stepAt(st, y + base);
      const clef = clefOf(sid);
      try {
        if (r.type === 'erase') { for (const e of inBox(r.box)) { const f = M.find(song, e.id); if (f) M.removeEvent(f.m, f.sid, f.ei); } last = null; continue; }
        if (r.type === 'note' || r.type === 'rest') {
          let d = r.d, near = evs.find((e) => Math.abs(midX(e) - r.x) < (r.stemless ? 1.3 : 1.05));
          if (r.cls === 'restWH') d = cyOf(r) + base - st.y < 1.5 ? 1 : 2;
          if (r.type === 'note') {
            const heads = r.heads.map((h) => {
              const s = Math.max(1, Math.min(68, stepOf(h.y)));
              const hit = pending && pending.sid === sid && r.x - pending.x > -0.3 && r.x - pending.x < 6 && Math.abs(s - pending.s) <= 2;
              const n = newNote(m, sid, near ? near.ei : evs.filter((e) => midX(e) < r.x).length, s, hit ? pending.a : null);
              if (hit) pending = null;
              return n;
            });
            if (near && !near.rest) {
              const f = M.find(song, near.id), same = f.e.n.length === 1 && f.e.n[0].s === heads[0].s && heads.length === 1;
              if (same && !r.solid) M.setDuration(f.m, sid, f.ei, d, r.dot); else heads.forEach((n) => M.addToChord(f.e, n));
              last = { id: f.e.id, ni: f.e.n.findIndex((n) => n.s === heads[0].s), r };
              added.push(f.e.id);
              continue;
            }
            const e = M.newEvent(d, d === 32 ? 0 : r.dot, heads);
            M.sortNotes(e);
            put(song, m, sid, evs, r, e, near);
            last = { id: e.id, ni: heads.length > 1 ? null : 0, r };
            added.push(e.id);
          } else {
            if (near && !near.rest) near = null;
            const e = put(song, m, sid, evs, r, M.newEvent(d, d === 32 ? 0 : r.dot), near);
            last = { id: e.id, ni: null, r };
            added.push(e.id);
          }
        } else if (r.type === 'acc') {
          const s = stepOf(r.y), c = evs.filter((e) => !e.rest && e.x - r.x > -0.4 && e.x - r.x < 4.5).flatMap((e) => e.heads.map((h) => ({ e, h, d: Math.abs(h.y - base - r.y) * 1.5 + Math.abs(e.x - r.x) * 0.4 }))).filter((q) => Math.abs(q.h.y - base - r.y) < 1.3).sort((a, b) => a.d - b.d)[0];
          if (clef === 'perc') { failText = 'Beim Schlagzeug gibt es keine Vorzeichen.'; continue; }
          if (c) { const f = M.find(song, c.e.id), n = f.e.n[c.h.ni]; n.a = r.a; if (r.a === 0) n.f = true; else delete n.f; last = { id: c.e.id, ni: c.h.ni, r: null }; added.push(c.e.id); } else {
            const last2 = res[res.indexOf(r) + 1];
            pending = { sid, x: r.x, s, a: r.a, ink: last2 ? [] : raw };
            if (!last2) info = 'Vorzeichen erkannt. Zeichne jetzt die Note rechts daneben.';
          }
        } else if (r.type === 'dot') {
          const c = evs.filter((e) => midX(e) < r.x && r.x - midX(e) < 3.4).pop();
          if (c && Math.min(...(c.rest ? [Math.abs(c.y - base - r.y)] : c.heads.map((h) => Math.abs(h.y - base - r.y)))) < 1.3) { const f = M.find(song, c.id); M.setDuration(f.m, sid, f.ei, f.e.d, 1); last = { id: c.id, ni: null, r: null }; added.push(c.id); }
        } else if (r.type === 'bar') { M.insertMeasures(song, Ms.mi + 1, 1); info = `Takt ${Ms.mi + 2} eingefügt.`; } else if (r.type === 'clef' && r.p > 0.6 && clef !== 'perc') { setClef(song, sid, r.clef); info = `${M.CLEFS[r.clef].name} gesetzt.`; } else if (r.type === 'time' && r.p > 0.6 && M.TIMES.includes(r.ts.join('/'))) { M.setTime(song, r.ts, Ms.mi); info = `${r.ts.join('/')}-Takt ab Takt ${Ms.mi + 1}.`; } else failText = 'Das Zeichen war nicht eindeutig. Zeichne es bitte noch einmal, etwas größer.';
      } catch (e) { if (!e.full) throw e; failText = e.message; }
    }
  });
  if (pending && res.some((r) => r.type === 'note') && !pending.ink.length) pending = null;
  if (last && M.find(song, last.id)) {
    lastInk = last.r && added.length === 1 ? { id: last.id, strokes: last.r.strokes, y: last.r.heads?.[0]?.y } : null;
    select(last.id, last.ni);
    const f = M.find(song, last.id);
    hear(f.e, f.sid);
    fresh(added);
  } else { sel = null; marks(); }
  return { fail: failText, note: info };
}
let lastInk = null;
function put(song, m, sid, evs, r, e, near) {
  const l = M.voice(m, sid);
  if (near?.rest) { const i = l.findIndex((q) => q.id === near.id); if (i >= 0) return M.place(m, sid, i, e, true); }
  const nx = evs.find((q) => midX(q) > r.x), i = nx ? l.findIndex((q) => q.id === nx.id) : l.length;
  return M.place(m, sid, i < 0 ? l.length : i, e);
}
function setClef(song, sid, clef) {
  const p = song.parts.find((q) => q.staves.some((s) => s.id === sid)), st = p.staves.find((s) => s.id === sid), d = ((M.CLEFS[st.clef].shift - M.CLEFS[clef].shift) / 12) * 7;
  if (d) for (const m of song.measures) for (const e of m.ev[sid] || []) for (const n of e.n) n.s += d;
  st.clef = clef;
}

// ================= Karte: auswählen und korrigieren =================
const CLS = { 1: 'whole', 2: 'half', 4: 'quarter', 8: 'eighth', 16: 'sixteenth', 32: 'thirtysecond' }, CLSR = { 1: 'restWH', 2: 'restWH', 4: 'restQ', 8: 'rest8', 16: 'rest16', 32: 'rest32' };
function drawCard() {
  const f = sel && M.find(song, sel.id), c = el.card;
  if (f) el.hint.hidden = true;
  if (!f) { c.hidden = true; c.innerHTML = ''; return; }
  const n = sel.ni != null ? f.e.n[sel.ni] : null, clef = clefOf(f.sid), rest = M.isRest(f.e), one = n && f.e.n.length > 1 ? { ...f.e, n: [n] } : f.e;
  const [a, b] = M.evName(one, clef).match(/^(.*?)(?: (\S+\d(?: \+ .*)?|[^ ]*))?$/).slice(1), perc = clef === 'perc';
  const val = (d, r) => `<button class="val" type="button" data-v="${d}" data-r="${r ? 1 : ''}" aria-pressed="${f.e.d === d && rest === !!r}" aria-label="${M.evName(r ? { d, dot: 0, n: [] } : { d, dot: 0, n: [{ s: 28, a: 0 }] }, 'treble').replace(/ C4$/, '')}">${r ? restIcon(d) : noteIcon(d)}</button>`;
  const scroll = c.scrollLeft, was = c.dataset.id;
  c.innerHTML = `<div class="what">${rest ? esc(M.evName(f.e, clef)) : perc ? esc(M.noteName(n || f.e.n[0], clef)) : esc(b || a)}<small>${rest ? 'antippen zum Ändern' : perc ? esc(M.DUR_NAME[f.e.d]) : esc(a)}</small></div>
    ${rest ? '' : `<button class="tb" type="button" data-c="up" aria-label="Höher">${ui('up')}</button><button class="tb" type="button" data-c="down" aria-label="Tiefer">${ui('down')}</button>`}<button class="tb del" type="button" data-c="del" aria-label="Löschen">${ui('trash')}</button><i class="sep"></i>
    ${[1, 2, 4, 8, 16].map((d) => val(d)).join('')}<i class="sep"></i>${[1, 2, 4, 8, 16].map((d) => val(d, 1)).join('')}<i class="sep"></i>
    <button class="val" type="button" data-c="dot" aria-pressed="${!!f.e.dot}" aria-label="Punktiert">${dotIcon()}</button>
    ${rest ? '' : `${perc ? '' : [1, -1, 0].map((x) => `<button class="val" type="button" data-a="${x}" aria-pressed="${n ? n.a === x && (x !== 0 || !!n.f) : false}" aria-label="${{ 1: 'Kreuz', '-1': 'B', 0: 'Auflösungszeichen' }[x]}">${accIcon(x)}</button>`).join('')}<button class="tb" type="button" data-c="tie" aria-pressed="${!!(n || f.e.n[0]).t}" aria-label="Haltebogen">${ui('tie')}</button>`}`;
  c.hidden = false;
  c.dataset.id = sel.id;
  if (was === sel.id) c.scrollLeft = scroll; else c.scrollLeft = 0;
}
el.card.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !sel) return;
  if (b.dataset.v) {
    const d = +b.dataset.v, r = !!b.dataset.r, id = sel.id;
    if (lastInk?.id === id) { // aus der Korrektur lernen
      store.pref('own', learn(lastInk.strokes, r ? CLSR[d] : CLS[d]));
      toast('Korrigiert. Die Erkennung merkt sich deine Handschrift.');
    }
    withSel((f) => {
      M.setDuration(f.m, f.sid, f.ei, d, f.e.dot && d !== 32);
      if (r) { f.e.n = []; sel.ni = null; } else if (M.isRest(f.e)) { const y = lastInk?.id === id ? lastInk.y ?? 2 : 2, s = M.CLEFS[clefOf(f.sid)].bottom + 8 - Math.round(y * 2); f.e.n = [newNote(f.m, f.sid, f.ei, s, null)]; sel.ni = 0; }
    });
    marks();
  } else if (b.dataset.a) setSelAcc(+b.dataset.a);
  else ({ up: () => moveSel(1), down: () => moveSel(-1), del: deleteSel, dot: () => setSelDur(null, M.find(song, sel.id).e.dot ? 0 : 1), tie: tieSel })[b.dataset.c]?.();
});

// ================= Werkzeugleiste =================
const MODES = [['select', 'hand', 'Auswählen'], ['write', 'note', 'Setzen'], ['draw', 'pen', 'Handschrift'], ['erase', 'erase', 'Radieren']];
const HINTS = { draw: 'Zeichne Noten mit Stift oder Finger auf die Linien. Zwei Finger verschieben das Blatt.', write: 'Tippe auf die Linien, um eine Note zu setzen. Über oder unter einer Note entsteht ein Akkord.', erase: 'Tippe auf Noten oder ziehe darüber, um sie zu löschen.' };
// Auf schmalen Bildschirmen liegt die Instrumentenliste über dem Blatt und geht beim Schreiben zu
const overlay = matchMedia('(max-width: 860px)');
const shutOverlay = () => { if (overlay.matches) el.mixer.classList.add('shut'); };
overlay.addEventListener('change', () => { shutOverlay(); if (!overlay.matches && store.pref('mixer') !== false) el.mixer.classList.remove('shut'); });
el.scroll.addEventListener('pointerdown', (e) => { if (overlay.matches && !el.mixer.classList.contains('shut')) { e.stopImmediatePropagation(); e.preventDefault(); shutOverlay(); } }, { capture: true });
function setMode(m) {
  shutOverlay();
  if (tool.mode === m) return;
  if (strokes.length) readInk();
  strokes = [];
  const top = centerBar();
  tool.mode = m;
  pending = null;
  if (m === 'draw' && !hasNet()) needNet().catch(() => {});
  sel = null;
  render();
  if (top != null) toBar(top);
  buttons();
  clearTimeout(setMode.t);
  el.hint.textContent = HINTS[m] || '';
  el.hint.hidden = !HINTS[m];
  setMode.t = setTimeout(() => { el.hint.hidden = true; }, 6000);
}
// Beim Vergrößern denselben Takt im Blick behalten
function centerBar() {
  const r = el.scroll.getBoundingClientRect();
  const k = sysEls.findIndex((E) => E.div.getBoundingClientRect().bottom > r.top + 60);
  return k >= 0 ? L.systems[k].measures[0].mi : null;
}
function toBar(mi, block = 'start') {
  const k = L.systems.findIndex((S) => S.measures.some((m) => m.mi === mi));
  if (k < 0) return;
  if (k === 0 && block === 'start') { el.scroll.scrollTop = 0; return; }
  const r = sysEls[k].div.getBoundingClientRect(), s = el.scroll.getBoundingClientRect();
  if (block === 'near' && r.top >= s.top && r.bottom <= s.bottom - 20) return;
  el.scroll.scrollBy({ top: r.top - s.top - 50, behavior: block === 'near' && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
}
function buildTools() {
  $('#modes').innerHTML = MODES.map(([k, i, t]) => `<button type="button" data-mode="${k}" title="${t}" aria-label="${t}">${ui(i)}<span>${t}</span></button>`).join('');
  $('#values').innerHTML = REC_D.map((d, i) => `<button class="val" type="button" data-d="${d}" title="${M.DUR_NAME[d]} (${i + 1})" aria-label="${M.DUR_NAME[d]}">${noteIcon(d)}</button>`).join('');
  $('#mods').innerHTML = `<button class="val" type="button" id="m-dot" title="Punktiert (.)" aria-label="Punktiert">${dotIcon()}</button><button class="val" type="button" id="m-rest" title="Pause (R)" aria-label="Pause">${restIcon(4)}</button>${[1, -1, 0].map((a) => `<button class="val" type="button" data-acc="${a}" title="${{ 1: 'Kreuz', '-1': 'B', 0: 'Auflösungszeichen' }[a]}" aria-label="${{ 1: 'Kreuz', '-1': 'B', 0: 'Auflösungszeichen' }[a]}">${accIcon(a)}</button>`).join('')}<button class="tb" type="button" id="m-tie" title="Haltebogen" aria-label="Haltebogen">${ui('tie')}</button>`;
  $('#zoom').innerHTML = `<button class="tb" type="button" id="z-out" aria-label="Kleiner">${ui('minus')}</button><span class="zoomv" id="z-val"></span><button class="tb" type="button" id="z-in" aria-label="Größer">${ui('plus')}</button>`;
  $('.tools').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const onSel = sel && (tool.mode === 'select' || tool.mode === 'draw');
    if (b.dataset.mode) return setMode(b.dataset.mode);
    if (b.dataset.d) setValue(+b.dataset.d);
    else if (b.id === 'm-dot') { if (onSel) setSelDur(null, M.find(song, sel.id).e.dot ? 0 : 1); else tool.dot = tool.dot ? 0 : 1; if (!onSel) toWrite(); } else if (b.id === 'm-rest') { tool.rest = !tool.rest; toWrite(); } else if (b.dataset.acc) { const a = +b.dataset.acc; if (onSel && !M.isRest(M.find(song, sel.id).e)) setSelAcc(a); else { tool.acc = tool.acc === a ? null : a; toWrite(); } } else if (b.id === 'm-tie') { if (sel) tieSel(); else toast('Wähle zuerst eine Note aus. Der Haltebogen verbindet sie mit dem nächsten gleichen Ton.'); } else if (b.id === 'z-in' || b.id === 'z-out') { store.pref('zoom', Math.max(0.6, Math.min(2.2, Math.round(((store.pref('zoom') || 1) + (b.id === 'z-in' ? 0.1 : -0.1)) * 10) / 10))); const k = centerBar(); render(); if (k != null) toBar(k); }
    buttons();
    if (!$('#keys').hidden && b.dataset.d) keys.draw();
  });
}
const toWrite = () => { if (tool.mode === 'select' || tool.mode === 'erase') setMode('write'); };
function setValue(d) {
  tool.d = d;
  if (d === 32) tool.dot = 0;
  if (sel && (tool.mode === 'select' || tool.mode === 'draw')) setSelDur(d); else toWrite();
}
function buttons() {
  const f = sel && M.find(song, sel.id), s = f && (tool.mode === 'select' || tool.mode === 'draw') ? f.e : null, n = s && sel.ni != null ? s.n[sel.ni] : null;
  const press = (b, on) => b.setAttribute('aria-pressed', String(!!on));
  document.querySelectorAll('[data-mode]').forEach((b) => press(b, b.dataset.mode === tool.mode));
  document.querySelectorAll('[data-d]').forEach((b) => press(b, +b.dataset.d === (s ? s.d : tool.d) && (s || tool.mode === 'write')));
  press($('#m-dot'), s ? s.dot : tool.dot);
  press($('#m-rest'), s ? M.isRest(s) : tool.rest);
  document.querySelectorAll('.tools [data-acc]').forEach((b) => press(b, s ? n && +b.dataset.acc === n.a && (n.a || n.f) : tool.acc === +b.dataset.acc));
  $('#z-val').textContent = `${Math.round((store.pref('zoom') || 1) * 100)} %`;
  $('#b-undo').disabled = !undo.length;
  $('#b-redo').disabled = !redo.length;
  $('#t-title').textContent = song.title;
  $('#t-info').textContent = `${song.measures.length} Takte, ${time(player.C?.seconds || 0)}`;
  $('#b-tempo').innerHTML = `${noteIcon(4)}${Math.round(song.tempo)}`;
  press($('#b-loop'), player.loop);
  press($('#b-metro'), player.metro);
  press($('#b-keys'), !$('#keys').hidden);
}
const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ================= Instrumente =================
function drawMixer() {
  el.mixer.innerHTML = song.parts.map((p) => `<div class="part${p.staves.some((s) => s.id === actPart) ? ' act' : ''}" data-p="${p.id}">
    <div class="row"><button class="pname" type="button" data-x="pick">${instIcon(p.inst)}<span>${esc(p.name)}</span></button><button class="tb" type="button" data-x="menu" aria-label="${esc(p.name)} bearbeiten">${ui('more')}</button></div>
    ${p.staves.length > 1 ? `<div class="staves">${p.staves.map((s, i) => `<button type="button" data-s="${s.id}" aria-pressed="${s.id === actPart}">${i ? 'Linke' : 'Rechte'} Hand</button>`).join('')}</div>` : ''}
    <div class="row"><input type="range" min="0" max="100" value="${Math.round(p.vol * 100)}" aria-label="Lautstärke ${esc(p.name)}"><button class="ms mute" type="button" data-x="mute" aria-pressed="${p.mute}" aria-label="${esc(p.name)} stummschalten" title="Stumm">${ui('mute')}</button><button class="ms solo" type="button" data-x="solo" aria-pressed="${p.solo}" aria-label="${esc(p.name)} solo" title="Solo">${ui('solo')}</button></div>
  </div>`).join('') + `<button class="add" type="button" data-x="add">${ui('plus')}Instrument</button>`;
  el.mixer.querySelectorAll('input').forEach((r) => r.style.setProperty('--p', r.value + '%'));
}
el.mixer.addEventListener('input', (e) => {
  const id = e.target.closest('[data-p]')?.dataset.p;
  if (!id) return;
  e.target.style.setProperty('--p', e.target.value + '%');
  edit((s) => { s.parts.find((p) => p.id === id).vol = e.target.value / 100; }, { key: 'vol' + id, silent: true });
});
el.mixer.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const p = song.parts.find((q) => q.id === b.closest('[data-p]')?.dataset.p), pick = (sid) => { cur = { mi: cur.mi, sid, idx: (song.measures[cur.mi].ev[sid] || []).length }; sel = null; actPart = sid; drawMixer(); marks(); if (!$('#keys').hidden) keys.draw(); };
  if (b.dataset.s) pick(b.dataset.s);
  else if (b.dataset.x === 'pick') { pick(p.staves[0].id); player.note(p, p.inst === 'drums' ? 38 : 12 * (M.INSTRUMENTS[p.inst].oct + 1) + 7, 0.6).catch(soundFail); } else if (b.dataset.x === 'mute' || b.dataset.x === 'solo') { edit((s) => { const q = s.parts.find((x) => x.id === p.id); q[b.dataset.x] = !q[b.dataset.x]; }, { silent: true }); drawMixer(); } else if (b.dataset.x === 'add') addInstrument();
  else if (b.dataset.x === 'menu') partMenu(p);
});
function structure(fn) { const r = edit(fn); fixCursor(); render(); drawMixer(); if (!$('#keys').hidden) keys.draw(); loadFor(song).catch(soundFail); return r; }
function addInstrument() {
  const d = dialog('Instrument hinzufügen', `<div class="insts">${Object.entries(M.INSTRUMENTS).map(([k, v]) => `<button type="button" data-i="${k}">${instIcon(k)}${v.name}</button>`).join('')}</div><div id="hands" hidden><h3>Welche Hände?</h3><div class="chips"><button type="button" data-h="2">Beide Hände</button><button type="button" data-h="r">Nur rechte Hand</button><button type="button" data-h="l">Nur linke Hand</button></div></div>`);
  let inst = null;
  const add = (clefs) => { d.close(); let np; structure((s) => { np = M.newPart(inst, clefs); s.parts.push(np); }); actPart = np.staves[0].id; cur = { mi: cur.mi, sid: actPart, idx: 0 }; drawMixer(); marks(); toast(`${np.name} hinzugefügt.`); };
  d.body.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.i) { inst = b.dataset.i; loadInstrument(inst).catch(soundFail); if (!M.INSTRUMENTS[inst].hands) return add(); d.body.querySelectorAll('[data-i]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); d.$('#hands').hidden = false; d.$('#hands').scrollIntoView({ block: 'end' }); }
    if (b.dataset.h) add({ 2: ['treble', 'bass'], r: ['treble'], l: ['bass'] }[b.dataset.h]);
  });
}
function partMenu(p) {
  const i = song.parts.indexOf(p), get = (s) => s.parts.find((q) => q.id === p.id), items = [
    { icon: 'edit', text: 'Umbenennen', run: () => ask('Stimme umbenennen', 'Name', p.name, (v) => structure((s) => { get(s).name = v; })) },
  ];
  if (p.inst !== 'drums') items.push({ icon: 'gear', text: 'Schlüssel wählen', run: () => clefDialog(p) });
  if (M.INSTRUMENTS[p.inst].hands) {
    if (p.staves.length < 2) items.push({ icon: 'plus', text: p.staves[0].clef.startsWith('bass') ? 'Rechte Hand ergänzen' : 'Linke Hand ergänzen', run: () => structure((s) => { const q = get(s), low = q.staves[0].clef.startsWith('bass'), st = { id: M.uid(), clef: low ? 'treble' : 'bass' }; if (low) q.staves.unshift(st); else q.staves.push(st); }) });
    else for (const k of [1, 0]) items.push({ icon: 'minus', text: `${k ? 'Linke' : 'Rechte'} Hand entfernen`, run: async () => { const sid = p.staves[k].id, has = song.measures.some((m) => m.ev[sid]?.length); if (!has || await confirmBox('Hand entfernen?', 'Die Noten dieser Hand werden mit entfernt. Du kannst das rückgängig machen.', 'Entfernen')) structure((s) => { get(s).staves.splice(k, 1); s.measures.forEach((m) => { delete m.ev[sid]; }); }); } });
  }
  items.push({ icon: 'up', text: 'Nach oben', off: !i, run: () => structure((s) => { s.parts.splice(i - 1, 0, s.parts.splice(i, 1)[0]); }) }, { icon: 'down', text: 'Nach unten', off: i === song.parts.length - 1, run: () => structure((s) => { s.parts.splice(i + 1, 0, s.parts.splice(i, 1)[0]); }) }, {
    icon: 'trash', text: 'Instrument entfernen', warn: true, off: song.parts.length < 2, run: async () => { if (await confirmBox(`${p.name} entfernen?`, 'Alle Noten dieser Stimme werden mit entfernt. Du kannst das rückgängig machen.', 'Entfernen')) structure((s) => { const q = get(s); s.parts = s.parts.filter((x) => x !== q); s.measures.forEach((m) => q.staves.forEach((st) => { delete m.ev[st.id]; })); }); },
  });
  menu(p.name, items);
}
function clefDialog(p) {
  const d = dialog('Schlüssel', p.staves.map((s, i) => `<label class="field">${p.staves.length > 1 ? (i ? 'Linke Hand' : 'Rechte Hand') : 'Notenzeile'}<select data-s="${s.id}">${Object.entries(M.CLEFS).filter(([k]) => k !== 'perc').map(([k, c]) => `<option value="${k}" ${k === s.clef ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>`).join('') + '<p>Die Töne bleiben gleich, nur die Schreibweise ändert sich.</p>', { cls: 'small' });
  d.body.addEventListener('change', (e) => structure((s) => setClef(s, e.target.dataset.s, e.target.value)));
}
function ask(title, label, value, ok) {
  const d = dialog(title, `<form><label class="field">${esc(label)}<input id="ask" autofocus maxlength="80" autocomplete="off"></label><div class="btns"><button class="btn go">Übernehmen</button></div></form>`, { cls: 'small' });
  d.$('#ask').value = value;
  if (matchMedia('(pointer: fine)').matches) d.$('#ask').select();
  d.$('form').onsubmit = (e) => { e.preventDefault(); const v = d.$('#ask').value.trim(); if (v) { d.close(); ok(v); } };
}

// ================= Takte und Abschnitte =================
el.paper.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.bar) barMenu(+b.dataset.bar);
  else if (b.dataset.add) { const at = +b.dataset.at, n = +b.dataset.add; edit((s) => { M.insertMeasures(s, at, n); }); cur = { mi: at, sid: cur.sid, idx: 0 }; sel = null; marks(); toBar(at, 'near'); } else if (b.dataset.newsec) newSection();
  else if (b.dataset.sec) sectionDialog(+b.dataset.sec);
  else if (b.dataset.loop) {
    const s = M.sections(song)[+b.dataset.loop], id = song.measures[s.start].id;
    player.loop = player.loop?.id === id ? null : { id };
    syncLoop();
    render();
    buttons();
  }
});
// Wiederholung hängt am Abschnitt, nicht an festen Zeiten
function syncLoop() {
  const l = player.loop;
  if (!l || !player.C) return;
  if (l.all) { player.loop = { all: true, a: 0, b: player.C.total }; return; }
  const s = M.sections(song).find((x) => song.measures[x.start].id === l.id);
  player.loop = s ? { id: l.id, a: player.C.starts[s.start], b: player.C.starts[s.end] ?? player.C.total } : null;
}
const setSong0 = player.setSong.bind(player);
player.setSong = (s) => { setSong0(s); syncLoop(); };

function barMenu(mi) {
  marked = mi;
  marks();
  const m = song.measures[mi], one = (fn) => () => { edit(fn); render(); };
  menu(`Takt ${mi + 1}`, [
    { icon: 'play', text: 'Ab hier abspielen', run: () => play(player.C.starts[mi]) },
    { icon: 'gear', text: `Taktart ändern (${m.ts.join('/')})`, run: () => timeDialog(mi) },
    { icon: 'tie', text: `Tonart ändern (${M.KEYS.find((k) => k[0] === m.ks)[1]})`, run: () => keyDialog(mi) },
    { icon: 'plus', text: 'Takt davor einfügen', run: one((s) => { M.insertMeasures(s, mi, 1); }) },
    { icon: 'plus', text: 'Takt danach einfügen', run: one((s) => { M.insertMeasures(s, mi + 1, 1); }) },
    { icon: 'copy', text: 'Kopieren', run: () => { clip = clone(m); toast(`Takt ${mi + 1} kopiert.`); } },
    { icon: 'import', text: 'Einfügen (ersetzt den Inhalt)', off: !clip || clip.ts.join() !== m.ts.join(), run: one((s) => { const c = M.cloneMeasure(clip), ok = new Set(M.allStaves(s).map((x) => x.id)); s.measures[mi].ev = Object.fromEntries(Object.entries(c.ev).filter(([k]) => ok.has(k))); }) },
    { icon: 'section', text: m.sec ? 'Abschnitt bearbeiten' : 'Neuen Abschnitt hier beginnen', run: () => (m.sec ? sectionDialog(M.sectionAt(song, mi)) : pickName('Abschnitt beginnen', (n) => { edit((s) => { s.measures[mi].sec = { name: n }; }); })) },
    { icon: 'erase', text: 'Takt leeren', run: one((s) => { s.measures[mi].ev = {}; }) },
    { icon: 'trash', text: 'Takt löschen', warn: true, off: song.measures.length < 2, run: () => { edit((s) => { M.deleteMeasure(s, mi); }); fixCursor(); render(); } },
  ]).el.addEventListener('close', () => { marked = null; marks(); });
}
const SECTIONS = ['Intro', 'Strophe 1', 'Refrain', 'Strophe 2', 'Bridge', 'Solo', 'Outro'];
function pickName(title, ok, extra = '') {
  const names = M.sections(song).map((s) => s.name), d = dialog(title, `<div class="chips">${SECTIONS.map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}</div>${extra}<form><label class="field">Eigener Name<input id="sn" maxlength="40" autocomplete="off"></label><div class="btns"><button class="btn go">Anlegen</button></div></form>`, { cls: 'small' });
  const free = (n) => { if (!names.includes(n)) return n; const base = n.replace(/ \d+$/, ''); let i = 2; while (names.includes(`${base} ${i}`)) i++; return `${base} ${i}`; };
  const go = (n) => { const bars = +(d.$('#sb')?.value || 4); d.close(); ok(n, bars); };
  d.body.addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (b) go(free(b.dataset.n)); });
  d.$('form').onsubmit = (e) => { e.preventDefault(); const v = d.$('#sn').value.trim(); if (v) go(v); };
}
function newSection() {
  pickName('Neuer Abschnitt', (name, bars) => { let at; edit((s) => { at = M.addSection(s, name, bars); }); cur = { mi: at, sid: cur.sid, idx: 0 }; sel = null; marks(); toBar(at, 'near'); toast(`„${name}“ mit ${bars} Takten angelegt.`); }, '<label class="field">Anzahl Takte<select id="sb"><option>2</option><option selected>4</option><option>8</option><option>12</option><option>16</option></select></label>');
}
function sectionDialog(i) {
  const s = M.sections(song)[i], n = M.sections(song).length;
  const d = dialog(s.name, `<label class="field">Name<input id="n" maxlength="40" autocomplete="off"></label><div class="chips">${SECTIONS.map((x) => `<button type="button" data-n="${x}">${x}</button>`).join('')}</div>
    <label class="field">Tempo in diesem Abschnitt<input id="t" type="number" inputmode="numeric" min="20" max="300" placeholder="wie im Lied (${Math.round(song.tempo)})"><small>Leer lassen, um das Liedtempo zu verwenden.</small></label>
    <div class="menu"><button type="button" data-a="play">${ui('play')}<span>Ab hier abspielen</span></button><button type="button" data-a="dup">${ui('copy')}<span>Abschnitt duplizieren</span></button><button type="button" data-a="up" ${i ? '' : 'disabled'}>${ui('up')}<span>Nach vorn schieben</span></button><button type="button" data-a="down" ${i < n - 1 ? '' : 'disabled'}>${ui('down')}<span>Nach hinten schieben</span></button><button type="button" class="warn" data-a="del" ${n > 1 ? '' : 'disabled'}>${ui('trash')}<span>Abschnitt löschen</span></button></div>`, { cls: 'small' });
  d.$('#n').value = s.name;
  d.$('#t').value = s.tempo ? Math.round(s.tempo) : '';
  const put2 = () => edit((q) => { const sec = q.measures[s.start].sec ??= {}; sec.name = d.$('#n').value.trim() || s.name; const t = +d.$('#t').value; if (t) sec.tempo = Math.max(20, Math.min(300, t)); else delete sec.tempo; }, { key: 'sec' + s.start });
  d.$('#n').onchange = d.$('#t').onchange = put2;
  d.body.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.n) { d.$('#n').value = b.dataset.n; put2(); d.close(); }
    if (!b?.dataset.a) return;
    d.close();
    if (b.dataset.a === 'play') play(player.C.starts[s.start]);
    if (b.dataset.a === 'dup') { let at; edit((q) => { at = M.duplicateSection(q, i); }); toBar(at, 'near'); }
    if (b.dataset.a === 'up') edit((q) => { M.moveSection(q, i, -1); });
    if (b.dataset.a === 'down') edit((q) => { M.moveSection(q, i, 1); });
    if (b.dataset.a === 'del' && await confirmBox(`„${s.name}“ löschen?`, `${s.end - s.start} Takte mit allen Noten werden gelöscht. Du kannst das rückgängig machen.`, 'Löschen')) { edit((q) => { M.deleteSection(q, i); }); fixCursor(); marks(); }
  });
}
const scopeHtml = (mi) => (mi ? `<div class="chips" id="scope"><button type="button" data-all="" aria-pressed="true">Ab Takt ${mi + 1}</button><button type="button" data-all="1" aria-pressed="false">Ganzes Lied</button></div>` : '');
const scope = (d) => { let all = false; d.$('#scope')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; all = !!b.dataset.all; d.$('#scope').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }); return () => all; };
function timeDialog(mi) {
  const now = song.measures[mi].ts.join('/'), d = dialog('Taktart', `${scopeHtml(mi)}<div class="chips" id="ts">${M.TIMES.map((t) => `<button type="button" data-t="${t}" aria-pressed="${t === now}">${t}</button>`).join('')}</div><p>Vorhandene Noten werden neu auf die Takte verteilt.</p>`, { cls: 'small' }), all = scope(d);
  d.$('#ts').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; d.close(); const ts = b.dataset.t.split('/').map(Number); edit((s) => { M.setTime(s, ts, all() ? 0 : mi); }); fixCursor(); marks(); };
}
function keyDialog(mi) {
  const now = song.measures[mi].ks, d = dialog('Tonart', `${scopeHtml(mi)}<label class="field">Tonart<select id="ks">${M.KEYS.map(([k, n]) => `<option value="${k}" ${k === now ? 'selected' : ''}>${n}${k ? ` (${Math.abs(k)} ${k > 0 ? '♯' : '♭'})` : ''}</option>`).join('')}</select><small>Vorhandene Noten klingen weiter gleich.</small></label><div class="btns"><button class="btn go" type="button" id="ok">Übernehmen</button></div>`, { cls: 'small' }), all = scope(d);
  d.$('#ok').onclick = () => { const k = +d.$('#ks').value; d.close(); edit((s) => { M.setKey(s, k, all() ? 0 : mi); }); };
}

// ================= Wiedergabe =================
let raf = 0, onIds = [], follow = 0;
async function play(from) {
  try {
    await player.wake();
    if (!hasSounds()) toast('Instrumente werden geladen …');
    await loadFor(song);
    $('#toasts').querySelectorAll('.toast:not(.bad)').forEach((t) => t.remove());
  } catch (e) { return soundFail(e); }
  failed = false;
  await player.play(from ?? player.tick);
  loopFrame();
}
let loaded = '';
const hasSounds = () => { const k = song.parts.map((p) => p.inst).sort().join(); const r = loaded === k; loaded = k; return r; };
function loopFrame() { cancelAnimationFrame(raf); showHead(); if (player.playing) raf = requestAnimationFrame(loopFrame); else { follow = -1; clearOn(); showHead(); } }
const clearOn = () => { onIds.forEach((id) => evEls.get(id)?.forEach((g) => g.classList.remove('on'))); onIds = []; };
let headEl = null, playIcon = null;
function showHead() {
  if (!player.C || !L) return;
  const t = player.position(), C = player.C;
  let mi = C.starts.length - 1;
  while (mi > 0 && C.starts[mi] > t) mi--;
  const k = L.systems.findIndex((S) => S.measures.some((m) => m.mi === mi)), S = L.systems[k];
  if (S) {
    const Ms = S.measures.find((m) => m.mi === mi), x = tickToX(Ms, t - C.starts[mi]);
    if (!headEl) { headEl = document.createElement('div'); headEl.className = 'head'; }
    if (headEl.parentNode !== sysEls[k].div) sysEls[k].div.append(headEl);
    headEl.hidden = !player.playing && t === 0;
    Object.assign(headEl.style, { transform: `translateX(${x * scale}px)`, left: 0, top: `${(S.top - 1.2) * scale}px`, height: `${(S.bottom - S.top + 2.4) * scale}px` });
    if (player.playing && follow !== k) { follow = k; toBar(mi, 'near'); }
  }
  if (player.playing) {
    const now = C.spans.filter((s) => s.t <= t && s.end > t).map((s) => s.id);
    if (now.join() !== onIds.join()) { clearOn(); onIds = now; } // nach jedem Neuzeichnen wieder setzen
    now.forEach((id) => evEls.get(id)?.forEach((g) => { if (g.dataset.id === id) g.classList.add('on'); }));
  }
  const r = $('#r-pos');
  if (+r.max !== C.total) r.max = C.total;
  if (!r.matches(':active')) r.value = t;
  r.style.setProperty('--p', `${(t / C.total) * 100}%`);
  const text = `<b>Takt ${mi + 1}</b>${time(C.toSec(t))} / ${time(C.seconds)}`;
  if (showHead.t !== text) $('#t-pos').innerHTML = showHead.t = text;
  if (playIcon !== player.playing) { playIcon = player.playing; $('#b-play').innerHTML = ui(playIcon ? 'pause' : 'play'); $('#b-play').setAttribute('aria-label', playIcon ? 'Pause' : 'Wiedergabe'); }
}
player.onend = () => { clearOn(); showHead(); };
function setTempo(v) { edit((s) => { s.tempo = Math.max(20, Math.min(300, Math.round(v))); }, { key: 'tempo' }); }

// ================= Klaviatur =================
let group = null;
const keys = new Keys($('#keys'), {
  state: () => { const p = partOf(actPart) || song.parts[0], i = p.staves.findIndex((s) => s.id === actPart); return { drum: p.inst === 'drums', d: tool.d, target: `${p.name}${p.staves.length > 1 ? (i ? ', linke Hand' : ', rechte Hand') : ''}` }; },
  down(midi, rec) {
    const sid = actPart, p = partOf(sid), clef = clefOf(sid), h = { v: null, up: false };
    player.note(p, midi, Infinity).then((v) => { h.v = v; if (h.up) v?.stop(player.ctx.currentTime); }).catch(soundFail);
    if (!rec) return h;
    const note = clef === 'perc' ? { s: M.DRUMS.find((d) => d.midi === midi).step, a: 0 } : M.midiToNote(midi, clef, song.measures[Math.min(cur.mi, song.measures.length - 1)].ks);
    if (group && group.sid === sid && group.ids.every((id) => M.find(song, id))) edit((s) => { group.ids.forEach((id) => { const e = M.find(s, id).e, n = { ...note }; if (e.n.some((x) => x.t)) n.t = true; M.addToChord(e, n); }); }, { key: group.key });
    else {
      if (cur.sid !== sid) cur = { mi: cur.mi, sid, idx: (song.measures[cur.mi].ev[sid] || []).length };
      const key = 'key' + Date.now(), r = edit((s) => M.stepEnter(s, cur, tool.d, tool.dot, [note]), { key });
      if (r?.ids) { group = { ids: r.ids, sid, key }; cur = r.cur; }
    }
    sel = null;
    marks();
    toBar(Math.min(cur.mi, song.measures.length - 1), 'near');
    if (group) fresh(group.ids);
    return h;
  },
  up(h, all) { h.up = true; h.v?.stop(player.ctx.currentTime); if (all && !keys.chord) group = null; },
  chord() { group = null; },
  rest() { group = null; const r = edit((s) => M.stepEnter(s, cur, tool.d, tool.dot, [])); if (r?.cur) cur = r.cur; sel = null; marks(); },
  back() {
    group = null;
    let { mi, idx } = cur;
    while (idx === 0 && mi > 0) { mi--; idx = (song.measures[mi].ev[cur.sid] || []).length; }
    if (!idx) return;
    edit((s) => { M.voice(s.measures[mi], cur.sid).splice(idx - 1, 1); });
    cur = { mi, sid: cur.sid, idx: idx - 1 };
    sel = null;
    marks();
  },
});

// ================= Lieder =================
async function openSong(s, { fresh: isNew = false } = {}) {
  player.pause();
  await flush();
  song = M.validate(s);
  undo = []; redo = []; sel = null; cur = null; actPart = null; lastKey = null; lastInk = null; pending = null;
  player.loop = null;
  player.tick = 0;
  fixCursor();
  actPart = cur.sid;
  player.setSong(song);
  store.pref('last', song.id);
  store.saveDraft(song);
  $('#saved').textContent = 'Gespeichert';
  render.frame = null;
  render();
  drawMixer();
  buttons();
  el.scroll.scrollTop = 0;
  if (!$('#keys').hidden) keys.draw();
  if (isNew) { dirty = true; await flush(); } else {
    try { const b = (await store.backups(song.id))[0]; if ((!b || Date.now() - b.time > 12 * 36e5) && song.measures.some((m) => Object.values(m.ev).some((l) => l.length))) await store.backup(song, true); } catch { /* Sicherung ist nur ein Zusatz */ }
  }
  loadFor(song).catch(() => {});
}
const when = (t) => new Date(t).toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
async function songsDialog() {
  await flush();
  const d = dialog('Meine Lieder', '', { cls: 'wide' });
  const draw = async () => {
    let list = [];
    try { list = await store.list(); } catch { list = [song]; }
    d.body.innerHTML = `<div class="btns"><button class="btn go" type="button" data-a="new">${ui('plus')}Neues Lied</button><button class="btn" type="button" data-a="import">${ui('import')}Datei öffnen</button><button class="btn" type="button" data-a="all">${ui('safe')}Alle Lieder sichern</button></div><p></p>
    <div class="songs">${list.map((s) => `<div class="song${s.id === song.id ? ' now' : ''}" data-id="${esc(s.id)}"><button class="open" type="button" data-a="open"><b>${esc(s.title)}</b><small>${s.measures.length} Takte, ${time(M.compile(M.validate(s)).seconds)} Minuten, ${esc(s.parts.map((p) => p.name).join(', '))}<br>zuletzt geändert am ${when(s.modified)}</small></button>
      <div class="acts"><button type="button" data-a="rename" aria-label="Umbenennen" title="Umbenennen">${ui('edit')}</button><button type="button" data-a="dup" aria-label="Duplizieren" title="Duplizieren">${ui('copy')}</button><button type="button" data-a="safe" aria-label="Sicherungskopien" title="Sicherungskopien">${ui('safe')}</button><button class="warn" type="button" data-a="del" aria-label="Löschen" title="Löschen">${ui('trash')}</button></div></div>`).join('')}</div>`;
  };
  d.body.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const id = b.closest('[data-id]')?.dataset.id, s = id && (id === song.id ? song : M.validate(await store.get(id)));
    if (b.dataset.a === 'new') { d.close(); newDialog(); }
    if (b.dataset.a === 'import') pickFile(() => d.close());
    if (b.dataset.a === 'all') { const list = await store.list(); deliver(new Blob([JSON.stringify({ app: 'karls-notenatelier-sammlung', v: 1, songs: list })], { type: 'application/json' }), `Notenatelier-Sicherung-${new Date().toLocaleDateString('sv')}.json`, `${list.length} Lieder in einer Datei. Zum Zurückholen: „Datei öffnen“.`); }
    if (b.dataset.a === 'open') { d.close(); if (id !== song.id) openSong(s); }
    if (b.dataset.a === 'rename') ask('Lied umbenennen', 'Titel', s.title, async (v) => { if (id === song.id) { edit((q) => { q.title = v; }); await flush(); } else { s.title = v; s.modified = Date.now(); await store.put(s); } draw(); });
    if (b.dataset.a === 'dup') { const c = clone(s); c.id = M.uid(); c.title = `${s.title} (Kopie)`; c.created = c.modified = Date.now(); await store.put(c); toast('Lied dupliziert.'); draw(); }
    if (b.dataset.a === 'safe') backupDialog(s);
    if (b.dataset.a === 'del' && await confirmBox(`„${s.title}“ löschen?`, 'Das Lied und seine Sicherungskopien werden von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.', 'Endgültig löschen')) {
      if (id === song.id) { clearTimeout(saveTimer); dirty = false; player.pause(); }
      await store.remove(id);
      if (id === song.id) { const rest = await store.list(); await openSong(rest[0] || M.newSong('Mein erstes Lied'), { fresh: !rest.length }); }
      draw();
    }
  });
  await draw();
}
function newDialog() {
  const sel2 = new Set(['piano']);
  const d = dialog('Neues Lied', `<form><label class="field">Titel<input id="nt" maxlength="80" autocomplete="off" placeholder="Mein neues Lied" autofocus></label><h3>Instrumente</h3><div class="insts">${Object.entries(M.INSTRUMENTS).map(([k, v]) => `<button type="button" data-i="${k}" aria-pressed="${sel2.has(k)}">${instIcon(k)}${v.name}</button>`).join('')}</div>
    <div class="cols"><label class="field">Taktart<select id="nts">${M.TIMES.map((t) => `<option ${t === '4/4' ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label class="field">Tonart<select id="nks">${M.KEYS.map(([k, n]) => `<option value="${k}" ${k ? '' : 'selected'}>${n}</option>`).join('')}</select></label><label class="field">Tempo<input id="ntp" type="number" inputmode="numeric" min="20" max="300" value="100"></label><label class="field">Takte<select id="nb"><option>4</option><option selected>8</option><option>16</option><option>32</option></select></label></div>
    <div class="btns"><button class="btn go">Lied anlegen</button></div></form>`);
  d.body.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; const k = b.dataset.i; if (sel2.has(k)) sel2.delete(k); else sel2.add(k); b.setAttribute('aria-pressed', String(sel2.has(k))); });
  d.$('form').onsubmit = (e) => {
    e.preventDefault();
    const s = M.newSong(d.$('#nt').value.trim() || 'Mein neues Lied', { insts: sel2.size ? [...sel2] : ['piano'], bars: +d.$('#nb').value, ts: d.$('#nts').value.split('/').map(Number), ks: +d.$('#nks').value, tempo: Math.max(20, Math.min(300, +d.$('#ntp').value || 100)) });
    d.close();
    openSong(s, { fresh: true }).then(() => setMode('write'));
  };
}
async function backupDialog(s) {
  const d = dialog('Sicherungskopien', '', { cls: 'small' });
  const draw = async () => {
    const l = await store.backups(s.id);
    d.body.innerHTML = `<p>Von „${esc(s.title)}“. Beim Öffnen legt die App automatisch eine Kopie an, höchstens alle zwölf Stunden. Die Kopien liegen in diesem Browser. Für ein anderes Gerät exportiere eine Projektdatei.</p><div class="btns"><button class="btn go" type="button" data-b="now">${ui('safe')}Jetzt sichern</button></div><p></p><div class="menu">${l.map((b, i) => `<button type="button" data-b="${i}">${ui('undo')}<span>${when(b.time)}${b.auto ? ' (automatisch)' : ''}, ${b.data.measures.length} Takte</span></button>`).join('') || '<p>Noch keine Kopie vorhanden.</p>'}</div>`;
    d.body.onclick = async (e) => {
      const b = e.target.closest('[data-b]');
      if (!b) return;
      if (b.dataset.b === 'now') { await store.backup(s); toast('Sicherungskopie angelegt.'); return draw(); }
      const x = l[+b.dataset.b];
      if (!await confirmBox('Diese Kopie wiederherstellen?', `Stand vom ${when(x.time)}. Der jetzige Stand wird vorher selbst gesichert.`, 'Wiederherstellen')) return;
      await store.backup(s);
      const r = { ...M.validate(x.data), id: s.id, modified: Date.now() };
      document.querySelectorAll('dialog').forEach((q) => q.close());
      dirty = false;
      await openSong(r, { fresh: true });
      toast('Kopie wiederhergestellt.');
    };
  };
  await draw();
}
function songDialog() {
  const d = dialog('Lied-Einstellungen', `<label class="field">Titel<input id="st" maxlength="80" autocomplete="off"></label><label class="field">Komponiert von<input id="sc" maxlength="80" autocomplete="off" placeholder="Dein Name"></label><label class="field">Tempo (Viertel pro Minute)<input id="sb" type="number" inputmode="numeric" min="20" max="300"></label>
    <div class="menu"><button type="button" data-a="time">${ui('gear')}<span>Taktart: ${song.measures[0].ts.join('/')}</span></button><button type="button" data-a="key">${ui('tie')}<span>Tonart: ${M.KEYS.find((k) => k[0] === song.measures[0].ks)[1]}</span></button><button type="button" data-a="safe">${ui('safe')}<span>Sicherungskopien</span></button></div>`, { cls: 'small' });
  d.$('#st').value = song.title; d.$('#sc').value = song.composer; d.$('#sb').value = Math.round(song.tempo);
  d.$('#st').onchange = () => edit((s) => { s.title = d.$('#st').value.trim() || s.title; });
  d.$('#sc').onchange = () => edit((s) => { s.composer = d.$('#sc').value.trim(); });
  d.$('#sb').onchange = () => { if (+d.$('#sb').value) setTempo(+d.$('#sb').value); };
  d.body.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; d.close(); ({ time: () => timeDialog(0), key: () => keyDialog(0), safe: () => backupDialog(song) })[a](); });
}

// ================= Export und Import =================
const fileName = (ext) => `${song.title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'Lied'}${ext}`;
function deliver(blob, name, text = '') {
  const url = URL.createObjectURL(blob), kb = blob.size / 1024, file = new File([blob], name, { type: blob.type }), share = matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] });
  const d = dialog('Datei ist fertig', `<p><b>${esc(name)}</b><br>${kb > 900 ? (kb / 1024).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(kb)) + ' KB'}</p>${text ? `<p>${esc(text)}</p>` : ''}<div class="btns"><a class="btn go" id="dl">${ui('import')}Herunterladen</a>${share ? `<button class="btn" type="button" id="sh">${ui('share')}Teilen</button>` : ''}</div>`, { cls: 'small', onclose: () => setTimeout(() => URL.revokeObjectURL(url), 60000) });
  const a = d.$('#dl');
  a.href = url;
  a.download = name;
  if (share) d.$('#sh').onclick = () => navigator.share({ files: [file], title: song.title }).catch(() => {});
}
function exportDialog() {
  const d = dialog('Exportieren', `<div class="exp"><button type="button" data-e="wav">${ui('wave')}<b>Audiodatei (WAV)</b><small>Zum Anhören und Weitergeben. Stumme Instrumente fehlen darin.</small></button><button type="button" data-e="pdf">${ui('file')}<b>Notenblatt (PDF)</b><small>Zum Ausdrucken und Nachspielen, im Format A4.</small></button><button type="button" data-e="midi">${ui('keys')}<b>MIDI-Datei</b><small>Für andere Musikprogramme und Keyboards.</small></button><button type="button" data-e="json">${ui('edit')}<b>Projektdatei</b><small>Zum Weiterbearbeiten hier im Notenatelier, auch auf einem anderen Gerät.</small></button></div><div class="btns"><button class="btn" type="button" data-e="import">${ui('import')}Projektdatei öffnen</button></div>`);
  d.body.addEventListener('click', async (e) => {
    const k = e.target.closest('[data-e]')?.dataset.e;
    if (!k) return;
    d.close();
    if (k === 'import') return pickFile();
    if (k === 'json') return deliver(new Blob([JSON.stringify(song)], { type: 'application/json' }), fileName('.notenatelier.json'));
    if (k === 'midi') return deliver(songMidi(song), fileName('.mid'));
    if (k === 'pdf') return deliver(songPdf(song), fileName('.pdf'));
    const w = dialog('Audiodatei wird berechnet', '<div class="bar"><i id="pb"></i></div><p>Das dauert je nach Länge des Liedes ein paar Sekunden.</p>', { cls: 'small' });
    try { const b = await songWav(clone(song), (p) => { const i = w.$('#pb'); if (i) i.style.width = `${p * 100}%`; }); w.close(); deliver(b, fileName('.wav')); } catch (err) { console.warn(err); w.close(); toast('Die Audiodatei konnte nicht berechnet werden. Schließe andere Apps und versuche es noch einmal.', true, 6000); }
  });
}
function pickFile(after) {
  const i = document.createElement('input');
  i.type = 'file';
  i.accept = '.json,application/json';
  i.onchange = async () => { const f = i.files[0]; if (f && await importText(await f.text())) after?.(); };
  i.click();
}
async function importText(text) {
  try {
    const o = JSON.parse(text);
    if (o?.app === 'karls-notenatelier-sammlung') {
      const have = new Set((await store.list()).map((s) => s.id));
      let n = 0;
      for (const x of o.songs) { const s = M.validate(x); if (have.has(s.id)) { s.id = M.uid(); s.title += ' (aus Sicherung)'; } await store.put(s); n++; }
      toast(`${n} Lieder zurückgeholt. Du findest sie unter „Meine Lieder“.`);
      return true;
    }
    const s = M.validate(o);
    if (await store.get(s.id)) { s.id = M.uid(); s.title += ' (importiert)'; }
    await openSong(s, { fresh: true });
    toast(`„${s.title}“ geöffnet.`);
    return true;
  } catch (e) { toast(e instanceof SyntaxError ? 'Diese Datei lässt sich nicht lesen. Wähle eine Projektdatei aus Karls Notenatelier.' : e.message, true); return false; }
}
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', async (e) => { e.preventDefault(); const f = e.dataTransfer?.files?.[0]; if (f) importText(await f.text()); });

// ================= Hilfe =================
let installEvent = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
function moreMenu() {
  const own = (store.pref('own') || []).length, standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  menu('Notenatelier', [
    { icon: 'help', text: 'So geht’s', run: help },
    ...(standalone ? [] : [{ icon: 'install', text: 'Auf den Startbildschirm legen', run: async () => { if (installEvent) { installEvent.prompt(); installEvent = null; } else dialog('Auf den Startbildschirm', '<h3>iPad und iPhone</h3><p>In Safari auf Teilen tippen, dann auf „Zum Home-Bildschirm“.</p><h3>Android</h3><p>In Chrome oben rechts auf ⋮ tippen, dann auf „App installieren“.</p><h3>Computer</h3><p>In Chrome oder Edge auf das Installieren-Symbol in der Adresszeile klicken.</p>', { cls: 'small' }); } }]),
    { icon: 'pen', text: 'Handschrift einstellen', run: () => {
      const d = dialog('Handschrift', `<label class="field">Erkennung startet nach dem letzten Strich<select id="dl"><option value="450">schnell (0,5 Sekunden)</option><option value="700">normal (0,7 Sekunden)</option><option value="1100">langsam (1,1 Sekunden)</option><option value="1700">sehr langsam (1,7 Sekunden)</option></select></label><p>${own ? `Aus deinen Korrekturen gelernt: ${own} Zeichen.` : 'Wenn du eine falsch erkannte Note korrigierst, merkt sich die App deine Schreibweise.'}</p>${own ? '<div class="btns"><button class="btn" type="button" id="fo">Gelerntes vergessen</button></div>' : ''}`, { cls: 'small' });
      d.$('#dl').value = String(store.pref('delay') || 700);
      d.$('#dl').onchange = () => store.pref('delay', +d.$('#dl').value);
      if (own) d.$('#fo').onclick = () => { store.pref('own', []); loadOwn([]); d.close(); toast('Die Erkennung startet wieder von vorn.'); };
    } },
    { icon: 'songs', text: 'Beispiellied öffnen', run: () => openSong(demoSong(), { fresh: true }) },
    { icon: 'file', text: 'Quellen und Lizenzen', run: () => dialog('Quellen und Lizenzen', `<div class="credits"><p>Karls Notenatelier von Karl Warnecke. Alle Lieder bleiben auf deinem Gerät, nichts davon wird übertragen.</p><ul><li>Notenzeichen: Bravura von Steinberg, SIL Open Font License 1.1</li><li>Klavierklang: Salamander Grand Piano von Alexander Holm, CC BY 3.0, gekürzt</li><li>Weitere Instrumente: FluidR3 GM von Frank Wen, CC BY 3.0, gekürzt</li><li>Handschrifterkennung: eigenes neuronales Netz, trainiert mit dem HOMUS-Datensatz von J. Calvo-Zaragoza und J. Oncina (2014)</li><li>Schriften: Hanken Grotesk und Old Standard, SIL Open Font License 1.1</li></ul><p><a href="/impressum">Impressum</a> und <a href="/datenschutz">Datenschutz</a></p></div>`) },
  ]);
}
function help() {
  dialog('So geht’s', `<h3>Mit der Hand schreiben</h3><p>Tippe auf „Handschrift“ und zeichne auf die Linien. Kurz nach dem letzten Strich wird daraus eine echte Note. Die Höhe des Notenkopfs bestimmt den Ton.</p><ul><li>Kopf ausgemalt und Hals: Viertelnote. Kopf offen und Hals: halbe Note. Nur offener Kopf: ganze Note.</li><li>Ein Fähnchen: Achtel, zwei Fähnchen: Sechzehntel. Auch Noten mit Balken gehen.</li><li>Punkt rechts neben die Note: punktiert. Kreuz, B und Auflösungszeichen links davor.</li><li>Kopf über oder unter eine Note: Akkord.</li><li>Ganze Pause unter die zweite Linie von oben, halbe Pause auf die mittlere Linie.</li><li>Senkrechter Strich durch alle fünf Linien: neuer Takt.</li><li>Kräftig durchstreichen: löschen.</li></ul><p>Falsch erkannt? Tippe unten in der Karte auf das richtige Zeichen. Die App lernt dabei deine Schrift.</p>
  <h3>Noten bearbeiten</h3><p>Note antippen und nach oben, unten oder zur Seite ziehen. Die Karte unten ändert Wert, Vorzeichen und Tonhöhe. Eine gelöschte Note wird zur Pause; löschst du auch die Pause, rücken die Noten nach.</p><h3>Takte und Abschnitte</h3><p>Die Zahl über jedem Takt öffnet das Taktmenü. Mit den Plus-Schaltflächen kommen Takte, Notenzeilen und Abschnitte dazu.</p>
  <h3>Tasten am Computer</h3><p>Leertaste: abspielen. 1 bis 6: Notenwert. C D E F G A H: Note eingeben. R: Pause. Pfeile: Note bewegen oder nächste wählen. Entf: löschen. Strg+Z: rückgängig.</p>`);
}

// ================= Tastatur =================
addEventListener('keydown', (e) => {
  if (e.target.closest('input:not([type=range]), select, textarea') || document.querySelector('dialog[open]')) return;
  const k = e.key, ctrl = e.ctrlKey || e.metaKey;
  const go = (f) => { e.preventDefault(); f(); };
  if (ctrl) { if (k === 'z' && !e.shiftKey) go(() => step(undo, redo)); else if (k === 'y' || (k.toLowerCase() === 'z' && e.shiftKey)) go(() => step(redo, undo)); else if (k === 's') go(() => { flush(); toast('Lieder werden automatisch gespeichert.'); }); return; }
  if (k === ' ') return go(() => $('#b-play').click());
  if (k === 'Escape') return go(() => { sel = null; marks(); buttons(); });
  if (k >= '1' && k <= '6') return go(() => { setValue(REC_D[+k - 1]); buttons(); if (!$('#keys').hidden) keys.draw(); });
  if (k === '.') return go(() => $('#m-dot').click());
  if (k === 'Delete' || k === 'Backspace') return go(() => (sel ? deleteSel() : keys.api.back()));
  if (k === 'ArrowUp' || k === 'ArrowDown') { if (sel) go(() => moveSel((k === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 7 : 1))); return; }
  if (k === 'ArrowLeft' || k === 'ArrowRight') return go(() => {
    const sid = cur.sid, all = song.measures.flatMap((m) => m.ev[sid] || []), i = sel ? all.findIndex((x) => x.id === sel.id) : -1, n = all[i < 0 ? 0 : i + (k === 'ArrowRight' ? 1 : -1)];
    if (n) { select(n.id, n.n.length ? 0 : null); toBar(cur.mi, 'near'); hear(n, sid); }
  });
  if (k.toLowerCase() === 'r') return go(() => keys.api.rest());
  const i = 'cdefgah'.indexOf(k.toLowerCase() === 'b' ? 'h' : k.toLowerCase());
  if (i >= 0 && k.length === 1) go(() => {
    const clef = clefOf(cur.sid), l = song.measures[cur.mi]?.ev[cur.sid] || [], ref = l.slice(0, cur.idx).reverse().find((x) => x.n.length)?.n[0]?.s ?? M.CLEFS[clef].bottom + 4;
    let s = Math.round((ref - i) / 7) * 7 + i;
    if (clef === 'perc') s = M.drumAt(s).step;
    const r = edit((q) => { const m = q.measures[cur.mi]; return M.stepEnter(q, cur, tool.d, tool.dot, [{ s, a: tool.acc ?? (m && clef !== 'perc' ? M.impliedAlter(m, cur.sid, cur.idx, s) : 0) }]); });
    if (r?.cur) { cur = r.cur; sel = null; marks(); fresh(r.ids); const f = M.find(song, r.ids[0]); hear(f.e, f.sid); toBar(Math.min(cur.mi, song.measures.length - 1), 'near'); }
  });
});

// ================= Start =================
function wire() {
  const set = (id, html, fn) => { const b = $(id); if (html) b.innerHTML = html; b.addEventListener('click', fn); };
  set('#b-songs', `${ui('songs')}<span>Meine Lieder</span>`, songsDialog);
  $('#b-songs').setAttribute('aria-label', 'Meine Lieder');
  set('#b-title', '', songDialog);
  set('#b-undo', ui('undo'), () => step(undo, redo));
  set('#b-redo', ui('redo'), () => step(redo, undo));
  set('#b-export', `${ui('share')}<span>Export</span>`, exportDialog);
  $('#b-export').setAttribute('aria-label', 'Exportieren');
  set('#b-more', ui('help'), moreMenu);
  set('#b-mixer', ui('mixer'), () => { el.mixer.classList.toggle('shut'); if (!overlay.matches) store.pref('mixer', !el.mixer.classList.contains('shut')); render(); });
  set('#b-stop', ui('stop'), () => { player.stop(); clearOn(); showHead(); toBar(0); });
  set('#b-play', '', () => (player.playing ? (player.pause(), clearOn(), showHead()) : play()));
  set('#b-loop', ui('loop'), () => { player.loop = player.loop ? null : { all: true }; syncLoop(); render(); buttons(); toast(player.loop ? 'Das ganze Lied wird wiederholt. Einzelne Abschnitte wiederholst du über ihrer Überschrift.' : 'Wiederholung aus.'); });
  set('#b-metro', ui('metro'), () => { player.metro = !player.metro; store.pref('metro', player.metro); buttons(); });
  set('#b-slow', ui('minus'), () => setTempo(song.tempo - 4));
  set('#b-fast', ui('plus'), () => setTempo(song.tempo + 4));
  set('#b-tempo', '', () => ask('Tempo', 'Viertel pro Minute (20 bis 300)', String(Math.round(song.tempo)), (v) => { if (+v) setTempo(+v); }));
  set('#b-keys', `${ui('keys')}<span>Klaviatur</span>`, () => { const on = $('#keys').hidden; keys.show(on); if (on && !small()) keys.oct = Math.max(2, M.INSTRUMENTS[partOf(actPart).inst].oct - 1), keys.draw(); store.pref('keys', on); buttons(); if (on) toBar(cur.mi, 'near'); });
  $('#b-keys').setAttribute('aria-label', 'Klaviatur');
  $('#r-pos').addEventListener('input', (e) => { const to = +e.target.value; if (player.playing) { clearTimeout(wire.t); wire.t = setTimeout(() => player.seek(to), 60); } else { player.tick = to; showHead(); toBar(player.C.starts.findLastIndex((s) => s <= to), 'near'); } });
  const ro = new ResizeObserver(() => { if (song && ro.w !== el.scroll.clientWidth) { ro.w = el.scroll.clientWidth; render(); } else drawInk(); });
  ro.observe(el.scroll);
  const bye = () => { store.saveDraft(song); flush(); };
  addEventListener('pagehide', bye);
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return bye();
    // In einem anderen Tab weitergeschrieben? Dann den neueren Stand holen.
    try { const s = await store.get(song.id); if (s && s.modified > song.modified && !dirty) { await openSong(s); toast('Neueren Stand aus einem anderen Fenster geladen.'); } } catch { /* egal */ }
  });
}
async function start() {
  buildTools();
  wire();
  player.metro = !!store.pref('metro');
  loadOwn(store.pref('own'));
  if (store.pref('mixer') === false || overlay.matches) el.mixer.classList.add('shut');
  let s = null, isNew = false;
  const d = store.draft();
  try {
    const list = await store.list();
    s = list.find((x) => x.id === store.pref('last')) || list[0];
    if (d && (!s || (d.id === s.id && d.modified > s.modified) || !list.some((x) => x.id === d.id))) { s = d; isNew = true; }
  } catch { s = d; toast('Dieser Browser erlaubt kein dauerhaftes Speichern. Sichere deine Lieder als Projektdatei.', true, 8000); }
  if (!s) { s = demoSong(); isNew = true; }
  await openSong(s, { fresh: isNew });
  if (store.pref('keys') && !small()) { keys.show(true); buttons(); }
  setTimeout(() => needNet().catch(() => {}), 1200);
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('sw.js').then(() => navigator.serviceWorker.ready).then((r) => r.active?.postMessage('klang')).catch((e) => console.warn(e));
}
start().catch((e) => { console.error(e); toast('Beim Start ist etwas schiefgegangen. Lade die Seite neu.', true, 10000); });
Object.assign(window, { atelier: { get song() { return song; }, get layout() { return L; }, get scale() { return scale; }, player, store, tool, songWav, songPdf, songMidi } });
