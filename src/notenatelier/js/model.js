// Das musikalische Modell: Lied → Takte → Stimmen → Noten, dazu alle Bearbeitungen.
// Keine Oberfläche, damit alles auch ohne Browser getestet werden kann.

export const DUR = { 1: 1920, 2: 960, 4: 480, 8: 240, 16: 120, 32: 60 };
export const DUR_NAME = { 1: 'Ganze', 2: 'Halbe', 4: 'Viertel', 8: 'Achtel', 16: 'Sechzehntel', 32: 'Zweiunddreißigstel' };

// step: Tonstufe ohne Vorzeichen, C4 = 28. bottom: unterste Notenlinie.
export const CLEFS = {
  treble: { name: 'Violinschlüssel', bottom: 30, glyph: 'gClef', at: 3, shift: 0 },
  bass: { name: 'Bassschlüssel', bottom: 18, glyph: 'fClef', at: 1, shift: 0 },
  treble8: { name: 'Violinschlüssel, 8 tiefer', bottom: 30, glyph: 'gClef8vb', at: 3, shift: -12 },
  bass8: { name: 'Bassschlüssel, 8 tiefer', bottom: 18, glyph: 'fClef8vb', at: 1, shift: -12 },
  perc: { name: 'Schlagzeugschlüssel', bottom: 30, glyph: 'percClef', at: 2, shift: 0 },
};

export const INSTRUMENTS = {
  piano: { name: 'Klavier', short: 'Klav.', clefs: ['treble', 'bass'], gm: 0, hands: true, pan: 0, oct: 4 },
  bass: { name: 'Bass', short: 'Bass', clefs: ['bass8'], gm: 33, pan: 0.05, oct: 2 },
  guitar: { name: 'Gitarre', short: 'Git.', clefs: ['treble8'], gm: 24, pan: 0.3, oct: 3 },
  violin: { name: 'Violine', short: 'Vl.', clefs: ['treble'], gm: 40, pan: -0.35, oct: 4 },
  cello: { name: 'Cello', short: 'Vc.', clefs: ['bass'], gm: 42, pan: 0.25, oct: 3 },
  flute: { name: 'Flöte', short: 'Fl.', clefs: ['treble'], gm: 73, pan: -0.2, oct: 5 },
  organ: { name: 'Orgel', short: 'Org.', clefs: ['treble', 'bass'], gm: 19, hands: true, pan: 0, oct: 4 },
  trumpet: { name: 'Trompete', short: 'Trp.', clefs: ['treble'], gm: 56, pan: 0.2, oct: 4 },
  drums: { name: 'Schlagzeug', short: 'Schl.', clefs: ['perc'], gm: 0, pan: 0, oct: 4 },
  synth: { name: 'Synthesizer', short: 'Synth.', clefs: ['treble', 'bass'], gm: 81, hands: true, one: true, pan: -0.1, oct: 4 },
};

// Schlagzeug: Tonstufe im System → General-MIDI-Taste, Notenkopf
export const DRUMS = [
  { step: 31, midi: 36, name: 'Bassdrum' },
  { step: 35, midi: 38, name: 'Snare' },
  { step: 39, midi: 42, name: 'Hi-Hat', x: true },
  { step: 41, midi: 46, name: 'Hi-Hat offen', x: true },
  { step: 29, midi: 44, name: 'Hi-Hat Pedal', x: true },
  { step: 33, midi: 41, name: 'Standtom' },
  { step: 36, midi: 45, name: 'Tom tief' },
  { step: 37, midi: 48, name: 'Tom hoch' },
  { step: 38, midi: 51, name: 'Ride', x: true },
  { step: 40, midi: 49, name: 'Crash', x: true },
  { step: 34, midi: 37, name: 'Rimshot', x: true },
  { step: 32, midi: 39, name: 'Klatschen', x: true },
  { step: 42, midi: 56, name: 'Cowbell', x: true },
];
export const drumAt = (step) => DRUMS.reduce((a, b) => (Math.abs(b.step - step) < Math.abs(a.step - step) ? b : a));

const PC = [0, 2, 4, 5, 7, 9, 11];
export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'H'];
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6];

let counter = 0;
export const uid = () => Date.now().toString(36) + (counter++).toString(36) + Math.random().toString(36).slice(2, 6);
const mod7 = (n) => ((n % 7) + 7) % 7;

export const evTicks = (e) => DUR[e.d] * (e.dot ? 1.5 : 1);
export const capacity = (m) => (1920 * m.ts[0]) / m.ts[1];
export const used = (list) => list.reduce((s, e) => s + evTicks(e), 0);
export const isRest = (e) => !e.n.length;
export const stepToMidi = (s, a = 0) => 12 * (Math.floor(s / 7) + 1) + PC[mod7(s)] + a;

export function keyAlter(ks, step) {
  const i = SHARP_ORDER.indexOf(mod7(step));
  if (ks > 0) return i < ks ? 1 : 0;
  if (ks < 0) return i >= 7 + ks ? -1 : 0;
  return 0;
}
export function noteMidi(note, clef) {
  if (clef === 'perc') return drumAt(note.s).midi;
  return stepToMidi(note.s, note.a) + CLEFS[clef].shift;
}
// Klingender Ton → Notation (Schreibweise passend zur Tonart)
export function midiToNote(midi, clef, ks = 0) {
  const w = midi - CLEFS[clef].shift, pc = ((w % 12) + 12) % 12, oct = Math.floor(w / 12) - 1;
  for (let i = 0; i < 7; i++) if (((PC[i] + keyAlter(ks, i)) % 12 + 12) % 12 === pc) {
    const a = keyAlter(ks, i);
    return { s: (oct + (PC[i] + a > 11 ? -1 : PC[i] + a < 0 ? 1 : 0)) * 7 + i, a };
  }
  let i = PC.indexOf(pc);
  if (i >= 0) return { s: oct * 7 + i, a: 0 };
  if (ks < 0 || (ks === 0 && (pc === 10 || pc === 3))) { i = PC.indexOf(pc + 1); return { s: oct * 7 + i, a: -1 }; }
  i = PC.indexOf(pc - 1);
  return { s: oct * 7 + i, a: 1 };
}
export function noteName(note, clef) {
  if (clef === 'perc') return drumAt(note.s).name;
  const i = mod7(note.s), l = LETTERS[i], oct = Math.floor(note.s / 7) + CLEFS[clef].shift / 12;
  let n = l;
  if (note.a === 1) n = l + 'is';
  if (note.a === -1) n = l === 'H' ? 'B' : l === 'E' || l === 'A' ? l + 's' : l + 'es';
  if (note.a === 2) n = l + 'isis';
  if (note.a === -2) n = l === 'H' ? 'Heses' : l === 'E' || l === 'A' ? l + 'ses' : l + 'eses';
  return n + oct;
}
export function evName(e, clef) {
  const what = isRest(e) ? { 1: 'Ganze Pause', 2: 'Halbe Pause', 4: 'Viertelpause', 8: 'Achtelpause', 16: 'Sechzehntelpause', 32: 'Zweiunddreißigstelpause' }[e.d]
    : { 1: 'Ganze Note', 2: 'Halbe Note', 4: 'Viertelnote', 8: 'Achtelnote', 16: 'Sechzehntelnote', 32: 'Zweiunddreißigstelnote' }[e.d];
  const t = (e.dot ? 'Punktierte ' + what.replace(/^(Ganze|Halbe) /, (x) => x.toLowerCase()) : what);
  return isRest(e) ? t : `${t} ${e.n.map((n) => noteName(n, clef)).join(' + ')}`;
}

export const KEYS = [
  [-7, 'Ces-Dur / as-Moll'], [-6, 'Ges-Dur / es-Moll'], [-5, 'Des-Dur / b-Moll'], [-4, 'As-Dur / f-Moll'], [-3, 'Es-Dur / c-Moll'],
  [-2, 'B-Dur / g-Moll'], [-1, 'F-Dur / d-Moll'], [0, 'C-Dur / a-Moll'], [1, 'G-Dur / e-Moll'], [2, 'D-Dur / h-Moll'],
  [3, 'A-Dur / fis-Moll'], [4, 'E-Dur / cis-Moll'], [5, 'H-Dur / gis-Moll'], [6, 'Fis-Dur / dis-Moll'], [7, 'Cis-Dur / ais-Moll'],
];
export const TIMES = ['2/4', '3/4', '4/4', '5/4', '6/4', '7/4', '2/2', '3/2', '3/8', '5/8', '6/8', '7/8', '9/8', '12/8'];

// ---------- Anlegen ----------
export function newPart(inst, clefs) {
  const def = INSTRUMENTS[inst];
  return {
    id: uid(), inst, name: def.name, vol: 0.8, mute: false, solo: false,
    staves: (clefs || (def.one ? def.clefs.slice(0, 1) : def.clefs)).map((clef) => ({ id: uid(), clef })),
  };
}
export const newMeasure = (ts = [4, 4], ks = 0) => ({ id: uid(), ts: [...ts], ks, ev: {} });
export const newEvent = (d, dot, notes = []) => ({ id: uid(), d, dot: dot ? 1 : 0, n: notes });

export function newSong(title = 'Neues Lied', { insts = ['piano'], bars = 8, ts = [4, 4], ks = 0, tempo = 100 } = {}) {
  const now = Date.now();
  const s = {
    app: 'karls-notenatelier', v: 1, id: uid(), title, composer: '', tempo, created: now, modified: now,
    parts: insts.map((i) => newPart(i)),
    measures: Array.from({ length: bars }, () => newMeasure(ts, ks)),
  };
  s.measures[0].sec = { name: 'Intro' };
  return s;
}

export const allStaves = (song) => song.parts.flatMap((p) => p.staves.map((st, i) => ({ ...st, part: p, index: i })));
export const staffById = (song, sid) => allStaves(song).find((s) => s.id === sid);
export const voice = (m, sid) => (m.ev[sid] ??= []);

// ---------- Rhythmus ----------
const SPLIT = [[2880, 1, 1], [1920, 1, 0], [1440, 2, 1], [960, 2, 0], [720, 4, 1], [480, 4, 0], [360, 8, 1], [240, 8, 0], [180, 16, 1], [120, 16, 0], [60, 32, 0]];
// Beliebige Länge in darstellbare Notenwerte zerlegen
export function decompose(ticks, start = 0, dotted = true) {
  const out = [];
  while (ticks >= 60) {
    const c = SPLIT.find(([t, , dot]) => t <= ticks && (dotted || !dot) && (dot ? start % (t / 3) === 0 : start % Math.min(t, 480) === 0)) || [60, 32, 0];
    out.push([c[1], c[2]]);
    ticks -= c[0];
    start += c[0];
  }
  return out;
}
export const restsFor = (ticks, start) => decompose(ticks, start, false).map(([d, dot]) => newEvent(d, dot));

// Vorzeichen, das an dieser Stelle ohne neues Zeichen gilt
export function impliedAlter(m, sid, idx, step) {
  let a = keyAlter(m.ks, step);
  const l = m.ev[sid] || [];
  for (let i = 0; i < Math.min(idx, l.length); i++) for (const n of l[i].n) if (n.s === step) a = n.a;
  return a;
}
export const sortNotes = (e) => (e.n.sort((x, y) => x.s - y.s || x.a - y.a), e);

export class TaktVoll extends Error {
  constructor(free) {
    super(free > 0 ? `Dafür ist im Takt zu wenig Platz. Frei: ${freeText(free)}.` : 'Dieser Takt ist voll. Nimm den nächsten Takt oder lösche erst eine Note.');
    this.full = true;
  }
}
function freeText(t) {
  return decompose(t, 0).map(([d, dot]) => `${dot ? 'punktierte ' : ''}${DUR_NAME[d]}`).join(' + ');
}

// Note oder Pause an Stelle idx setzen. replaceRest: vorhandene Pause dort überschreiben.
export function place(m, sid, idx, ev, replaceRest = false) {
  const l = voice(m, sid), cap = capacity(m), need = evTicks(ev);
  if (isRest(ev) && ev.d === 1 && !ev.dot && !l.length && cap < need) {
    const r = restsFor(cap, 0);
    l.push(...r);
    return r[0];
  }
  const start = used(l.slice(0, idx));
  if (replaceRest && l[idx] && isRest(l[idx])) {
    let have = 0, k = idx;
    while (k < l.length && isRest(l[k]) && have < need) have += evTicks(l[k++]);
    const free = cap - used(l);
    if (have >= need) {
      const rest = have - need;
      l.splice(idx, k - idx, ev, ...(rest ? restsFor(rest, start + need) : []));
      return ev;
    }
    if (have + free >= need) { l.splice(idx, k - idx, ev); return ev; }
    throw new TaktVoll(have + free);
  }
  let free = cap - used(l);
  if (free < need) { // Pausen dahinter aufbrauchen
    let k = idx, have = free;
    while (k < l.length && isRest(l[k]) && have < need) have += evTicks(l[k++]);
    if (have < need) throw new TaktVoll(have);
    const rest = have - need;
    l.splice(idx, k - idx, ev, ...(rest ? restsFor(rest, start + need) : []));
    return ev;
  }
  l.splice(idx, 0, ev);
  return ev;
}

export function find(song, evId) {
  for (let mi = 0; mi < song.measures.length; mi++) for (const [sid, l] of Object.entries(song.measures[mi].ev)) {
    const ei = l.findIndex((e) => e.id === evId);
    if (ei >= 0) return { mi, sid, ei, m: song.measures[mi], l, e: l[ei] };
  }
  return null;
}

export function removeEvent(m, sid, ei) {
  const l = voice(m, sid), e = l[ei];
  if (!e) return;
  if (!isRest(e) && l.slice(ei + 1).some((x) => !isRest(x))) { e.n = []; return; }
  l.splice(ei, 1);
  while (l.length && !isRest(e) && isRest(l[l.length - 1])) l.pop();
}
export function removeNote(m, sid, ei, ni) {
  const e = voice(m, sid)[ei];
  if (e && e.n.length > 1 && ni != null) e.n.splice(ni, 1);
  else removeEvent(m, sid, ei);
}

export function setDuration(m, sid, ei, d, dot) {
  if (d === 32) dot = 0;
  const l = voice(m, sid), e = l[ei], old = evTicks(e), need = DUR[d] * (dot ? 1.5 : 1);
  let miss = need - old - (capacity(m) - used(l));
  if (miss > 0) {
    let k = ei + 1, have = 0;
    while (k < l.length && isRest(l[k]) && have < miss) have += evTicks(l[k++]);
    if (have < miss) throw new TaktVoll(capacity(m) - used(l) + old + have);
    const start = used(l.slice(0, ei)) + need;
    l.splice(ei + 1, k - ei - 1, ...(have > miss ? restsFor(have - miss, start) : []));
  }
  e.d = d;
  e.dot = dot ? 1 : 0;
}

export function addToChord(e, note) {
  if (e.n.some((n) => n.s === note.s && n.a === note.a)) return false;
  e.n = e.n.filter((n) => n.s !== note.s);
  e.n.push(note);
  sortNotes(e);
  return true;
}

// ---------- Takte ----------
export function insertMeasures(song, at, n = 1) {
  const ref = song.measures[Math.max(0, at - 1)] || song.measures[0];
  const add = Array.from({ length: n }, () => newMeasure(ref?.ts, ref?.ks));
  song.measures.splice(at, 0, ...add);
  if (at === 0 && song.measures[n]?.sec) { add[0].sec = song.measures[n].sec; delete song.measures[n].sec; }
  return add;
}
export function deleteMeasure(song, mi) {
  if (song.measures.length <= 1) { song.measures[0].ev = {}; return; }
  const [m] = song.measures.splice(mi, 1);
  const next = song.measures[mi];
  if (m.sec && next && !next.sec) next.sec = m.sec;
}
export function cloneMeasure(m) {
  const c = JSON.parse(JSON.stringify(m));
  c.id = uid();
  for (const l of Object.values(c.ev)) for (const e of l) e.id = uid();
  return c;
}

// ---------- Abschnitte ----------
export function sections(song) {
  const out = [];
  song.measures.forEach((m, i) => { if (m.sec || !i) out.push({ start: i, end: i + 1, name: m.sec?.name || 'Teil 1', tempo: m.sec?.tempo }); else out[out.length - 1].end = i + 1; });
  return out;
}
export const sectionAt = (song, mi) => sections(song).findIndex((s) => mi >= s.start && mi < s.end);
export function addSection(song, name, bars = 4, after = sections(song).length - 1) {
  const at = sections(song)[after].end;
  insertMeasures(song, at, bars)[0].sec = { name };
  return at;
}
export function duplicateSection(song, i) {
  const s = sections(song)[i], copy = song.measures.slice(s.start, s.end).map(cloneMeasure);
  copy[0].sec = { ...copy[0].sec, name: nextName(s.name) };
  song.measures.splice(s.end, 0, ...copy);
  return s.end;
}
const nextName = (n) => { const m = n.match(/^(.*?)(\d+)$/); return m ? m[1] + (+m[2] + 1) : n + ' 2'; };
export function deleteSection(song, i) {
  const all = sections(song);
  if (all.length < 2) return false;
  song.measures.splice(all[i].start, all[i].end - all[i].start);
  return true;
}
export function moveSection(song, i, dir) {
  const all = sections(song), j = i + dir;
  if (j < 0 || j >= all.length) return false;
  const blocks = all.map((s) => song.measures.slice(s.start, s.end));
  [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  song.measures = blocks.flat();
  return true;
}

// ---------- Taktart und Tonart ----------
export function setKey(song, ks, from = 0) {
  const old = song.measures[from].ks;
  for (let i = from; i < song.measures.length; i++) {
    if (from && song.measures[i].ks !== old) break;
    song.measures[i].ks = ks;
  }
}
// Taktart ab Takt „from“ ändern; vorhandene Noten werden neu auf die Takte verteilt.
export function setTime(song, ts, from = 0) {
  const old = song.measures[from].ts.join('/');
  let end = song.measures.length;
  if (from) { end = from; while (end < song.measures.length && song.measures[end].ts.join('/') === old) end++; }
  const cuts = [from];
  for (let i = from + 1; i < end; i++) if (song.measures[i].sec) cuts.push(i);
  cuts.push(end);
  const out = [];
  for (let c = 0; c < cuts.length - 1; c++) out.push(...rebar(song, song.measures.slice(cuts[c], cuts[c + 1]), ts));
  song.measures.splice(from, end - from, ...out);
}
function rebar(song, ms, ts) {
  const cap = (1920 * ts[0]) / ts[1], sids = allStaves(song).map((s) => s.id);
  if (ms.every((m) => !sids.some((s) => m.ev[s]?.length))) { ms.forEach((m) => { m.ts = [...ts]; }); return ms; }
  const flat = {};
  let need = 1;
  for (const sid of sids) {
    const l = [];
    for (const m of ms) { const v = m.ev[sid] || [], g = capacity(m) - used(v); l.push(...v, ...(g > 0 ? restsFor(g, used(v)) : [])); }
    while (l.length && isRest(l[l.length - 1])) l.pop();
    flat[sid] = l;
    need = Math.max(need, Math.ceil(used(l) / cap));
  }
  const out = Array.from({ length: Math.max(need, 1) }, (_, i) => ({ ...(ms[Math.min(i, ms.length - 1)]), id: i < ms.length ? ms[i].id : uid(), ts: [...ts], ev: {}, sec: undefined }));
  out.forEach((m) => { if (!m.sec) delete m.sec; });
  if (ms[0].sec) out[0].sec = ms[0].sec;
  for (const sid of sids) {
    let t = 0;
    for (const e of flat[sid]) {
      let left = evTicks(e), first = true;
      while (left > 0) {
        const mi = Math.floor(t / cap), pos = t % cap, now = Math.min(left, cap - pos), whole = now === evTicks(e);
        const parts = whole ? [[e.d, e.dot]] : decompose(now, pos);
        parts.forEach(([d, dot], k) => {
          const last = left - now <= 0 && k === parts.length - 1;
          voice(out[mi], sid).push({ id: first ? e.id : uid(), d, dot, n: e.n.map((n) => ({ ...n, t: last ? n.t : true })) });
          first = false;
        });
        t += now;
        left -= now;
      }
    }
  }
  return out;
}

// ---------- Eingabe Ton für Ton (Klaviatur) ----------
// cur = { mi, sid, idx }. Läuft von selbst in den nächsten Takt und bindet über den Taktstrich.
export function stepEnter(song, cur, d, dot, notes) {
  let left = DUR[d] * (dot ? 1.5 : 1);
  const ids = [];
  let { mi, idx } = cur;
  const { sid } = cur;
  let parts = [[d, dot]], prev = null;
  while (left > 0) {
    if (mi >= song.measures.length) insertMeasures(song, mi, 1);
    const m = song.measures[mi], l = voice(m, sid);
    idx = Math.min(idx, l.length);
    let room = capacity(m) - used(l);
    for (let k = idx; k < l.length && isRest(l[k]); k++) room += evTicks(l[k]);
    if (room <= 0) { mi++; idx = 0; continue; }
    const now = Math.min(left, room);
    if (now < left || prev) parts = decompose(now, used(l.slice(0, idx)));
    for (const [dd, dt] of parts) {
      const e = newEvent(dd, dt, notes.map((n) => ({ ...n })));
      place(m, sid, idx, e, true);
      if (prev) prev.n.forEach((n) => { n.t = true; });
      prev = e;
      ids.push(e.id);
      idx++;
    }
    left -= now;
  }
  return { ids, cur: { mi, sid, idx } };
}

// ---------- Prüfen (Import) ----------
export function validate(o) {
  if (!o || o.app !== 'karls-notenatelier' || !Array.isArray(o.measures) || !Array.isArray(o.parts)) throw new Error('Das ist keine Projektdatei aus Karls Notenatelier.');
  const num = (v, lo, hi, def) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : def);
  const str = (v, def, n = 200) => (typeof v === 'string' ? v.slice(0, n) : def);
  const id = (v) => (/^[\w-]{1,40}$/.test(v) ? v : uid());
  const parts = o.parts.filter((p) => INSTRUMENTS[p?.inst]).map((p) => ({
    id: id(p.id), inst: p.inst, name: str(p.name, INSTRUMENTS[p.inst].name, 60), vol: num(p.vol, 0, 1, 0.8), mute: !!p.mute, solo: !!p.solo,
    staves: (Array.isArray(p.staves) ? p.staves : []).filter((s) => CLEFS[s?.clef]).slice(0, 2).map((s) => ({ id: id(s.id), clef: s.clef })),
  })).filter((p) => p.staves.length);
  if (!parts.length) parts.push(newPart('piano'));
  const sids = new Set(parts.flatMap((p) => p.staves.map((s) => s.id)));
  const measures = o.measures.filter((m) => m && typeof m === 'object').map((m) => {
    const ts = Array.isArray(m.ts) && [2, 4, 8, 16].includes(m.ts[1]) ? [Math.round(num(m.ts[0], 1, 16, 4)), m.ts[1]] : [4, 4];
    const out = { id: id(m.id), ts, ks: Math.round(num(m.ks, -7, 7, 0)), ev: {} };
    if (m.sec) { out.sec = { name: str(m.sec.name, 'Teil', 60) }; if (m.sec.tempo) out.sec.tempo = num(m.sec.tempo, 20, 300, 100); }
    for (const [sid, l] of Object.entries(m.ev || {})) {
      if (!sids.has(sid) || !Array.isArray(l)) continue;
      let t = 0;
      out.ev[sid] = l.filter((e) => e && DUR[e.d]).map((e) => ({
        id: id(e.id), d: e.d, dot: e.dot && e.d !== 32 ? 1 : 0,
        n: (Array.isArray(e.n) ? e.n : []).map((n) => {
          const r = { s: Math.round(num(n.s, 0, 69, 28)), a: Math.round(num(n.a, -2, 2, 0)) };
          if (n.t) r.t = true;
          if (n.f) r.f = true;
          return r;
        }),
      })).filter((e) => (t += evTicks(e)) <= capacity(out));
    }
    return out;
  });
  if (!measures.length) measures.push(newMeasure());
  if (!measures[0].sec) measures[0].sec = { name: 'Teil 1' };
  return {
    app: 'karls-notenatelier', v: 1, id: id(o.id), title: str(o.title, 'Ohne Titel'), composer: str(o.composer, ''),
    tempo: num(o.tempo, 20, 300, 100), created: num(o.created, 0, 1e14, Date.now()), modified: num(o.modified, 0, 1e14, Date.now()), parts, measures,
  };
}

// ---------- Für die Wiedergabe übersetzen ----------
export function compile(song) {
  const starts = [], tempos = [];
  let t = 0, bpm = null;
  for (const m of song.measures) {
    starts.push(t);
    const b = m.sec ? m.sec.tempo || song.tempo : bpm ?? song.tempo;
    if (b !== bpm) tempos.push({ tick: t, bpm: (bpm = b) });
    t += capacity(m);
  }
  const total = t;
  let sec = 0;
  tempos.forEach((x, i) => { if (i) sec += ((x.tick - tempos[i - 1].tick) / 480) * (60 / tempos[i - 1].bpm); x.sec = sec; });
  const toSec = (tick) => { let x = tempos[0]; for (const y of tempos) if (y.tick <= tick) x = y; return x.sec + ((tick - x.tick) / 480) * (60 / x.bpm); };
  const toTick = (s) => { let x = tempos[0]; for (const y of tempos) if (y.sec <= s) x = y; return x.tick + (s - x.sec) * (x.bpm / 60) * 480; };

  const notes = [], spans = [];
  for (const st of allStaves(song)) {
    let open = [];
    song.measures.forEach((m, mi) => {
      let p = starts[mi];
      for (const e of m.ev[st.id] || []) {
        const len = evTicks(e), next = [];
        if (e.n.length) spans.push({ t: p, end: p + len, id: e.id });
        const down = p === starts[mi];
        for (const n of e.n) {
          const midi = noteMidi(n, st.clef), prev = open.find((o) => o.midi === midi && o.t + o.dur === p);
          let o = prev;
          if (o) o.dur += len;
          else notes.push(o = { t: p, dur: len, midi, part: st.part.id, vel: down ? 0.92 : (p - starts[mi]) % 480 === 0 ? 0.84 : 0.76 });
          if (n.t) next.push(o);
        }
        open = next;
        p += len;
      }
    });
  }
  notes.sort((a, b) => a.t - b.t);
  spans.sort((a, b) => a.t - b.t);
  const beats = [];
  song.measures.forEach((m, mi) => {
    const step = 1920 / m.ts[1];
    for (let i = 0; i < m.ts[0]; i++) beats.push({ t: starts[mi] + i * step, strong: i === 0 });
  });
  return { notes, spans, beats, starts, tempos, total, toSec, toTick, seconds: toSec(total) };
}
