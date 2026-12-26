// Notensatz: rechnet ein Lied in Zeichenbefehle um. Einheit ist ein Zwischenraum.
// Dieselben Befehle zeichnen den Bildschirm (SVG) und das PDF.
//   ['g', Zeichen, x, y, Größe]  ['l', x1, y1, x2, y2, Stärke]  ['p', [x, y, …]] gefüllte Fläche
//   ['c', x1, y1, cx1, cy1, cx2, cy2, x2, y2, Dicke] Bogen     ['t', Text, x, y, Größe, Anker, Schrift]
import G from './glyphs.js';
import { CLEFS, INSTRUMENTS, allStaves, capacity, drumAt, evTicks, isRest, keyAlter, newEvent, restsFor, sections, used } from './model.js';

const HEAD = 1.18, STEM = 0.12, LINE = 0.11;
const FLAGS = { 8: 1, 16: 2, 32: 3 };
const spread = (dt) => 1.75 + 1.0 * Math.log2(Math.max(60, dt) / 60);
// Reihenfolge der Vorzeichen einer Tonart auf den Linien (Abstand zur untersten Linie, Violinschlüssel)
const KEY_POS = { sharp: [8, 5, 9, 6, 3, 7, 4], flat: [4, 7, 3, 6, 2, 5, 1] };

const headGlyph = (d, x) => (x ? { 1: 'noteheadXWhole', 2: 'noteheadXHalf' }[d] || 'noteheadXBlack' : { 1: 'noteheadWhole', 2: 'noteheadHalf' }[d] || 'noteheadBlack');
const ACC = { '-2': 'dflat', '-1': 'flat', 0: 'natural', 1: 'sharp', 2: 'dsharp' };
const REST = { 1: ['restWhole', 1], 2: ['restHalf', 2], 4: ['restQuarter', 2], 8: ['rest8th', 2], 16: ['rest16th', 2], 32: ['rest32nd', 2] };

// ---------- Ein Takt in einem System: Ereignisse mit Zeiten, Vorzeichen, Balkengruppen ----------
function prepare(song, m, st) {
  const list = m.ev[st.id] || [], bottom = CLEFS[st.clef].bottom, perc = st.clef === 'perc', out = [], state = {};
  let t = 0;
  for (let ei = 0; ei < list.length; ei++) {
    const e = list[ei], heads = e.n.map((n, ni) => {
      const y = (bottom + 8 - n.s) / 2, implied = state[n.s] ?? keyAlter(m.ks, n.s);
      let acc = null;
      if (!perc && (n.a !== implied || n.f)) acc = ACC[n.a];
      state[n.s] = n.a;
      return { y, s: n.s, ni, acc, t: n.t, a: n.a, x: perc && drumAt(n.s).x };
    }).sort((a, b) => b.y - a.y);
    out.push({ e, ei, t, len: evTicks(e), heads, rest: isRest(e) });
    t += evTicks(e);
  }
  const cap = capacity(m), empty = !list.length;
  if (empty) out.push({ e: newEvent(1, 0), t: 0, len: cap, heads: [], rest: true, ghost: true, bar: true });
  else if (t < cap) for (const r of restsFor(cap - t, t)) { out.push({ e: r, t, len: evTicks(r), heads: [], rest: true, ghost: true }); t += evTicks(r); }
  if (list.length === 1 && isRest(list[0]) && evTicks(list[0]) === cap) out[0].bar = true;
  beams(out, m, perc);
  return out;
}

function beams(evs, m, perc) {
  const [n, d] = m.ts, beat = d === 8 ? (n % 3 === 0 ? 720 : 480) : d === 2 ? 960 : 480;
  const groups = [];
  let cur = null;
  for (const v of evs) {
    const f = !v.rest && FLAGS[v.e.d], k = Math.floor(v.t / beat);
    if (f && cur && cur.k === k) cur.l.push(v); else if (f) groups.push(cur = { k, l: [v] }); else cur = null;
  }
  // Im 4/4- und 2/4-Takt reine Achtel paarweise zu Vierergruppen verbinden
  if (d === 4 && n % 2 === 0) for (let i = 0; i + 1 < groups.length; i++) {
    const a = groups[i], b = groups[i + 1], pure = (g) => g.l.length === 2 && g.l.every((v) => v.e.d === 8 && !v.e.dot);
    if (a.k % 2 === 0 && b.k === a.k + 1 && pure(a) && pure(b)) { a.l.push(...b.l); groups.splice(i + 1, 1); }
  }
  for (const v of evs) if (!v.rest) v.up = perc || stemUp(v.heads);
  for (const g of groups) if (g.l.length > 1) {
    const up = perc || stemUp(g.l.flatMap((v) => v.heads));
    for (const v of g.l) { v.beam = g; v.up = up; }
  }
}
function stemUp(heads) {
  let hi = Infinity, lo = -Infinity;
  for (const h of heads) { hi = Math.min(hi, h.y); lo = Math.max(lo, h.y); }
  return lo - 2 > 2 - hi;
}

// Versetzte Köpfe bei Sekunden, Vorzeichenspalten, Breite links und rechts
function shape(v) {
  if (v.shaped) return;
  v.shaped = true;
  if (v.rest) { v.L = 0; v.R = G[REST[v.e.d][0]].a + (v.e.dot ? 0.8 : 0); return; }
  const w = v.e.d === 1 ? 1.688 : HEAD, order = v.up ? v.heads : [...v.heads].reverse(); // vom Halsanfang aus
  let prev = null;
  v.w = w;
  for (const h of order) { h.dx = prev && !prev.dx && Math.abs(prev.y - h.y) <= 0.5 ? (v.up ? w - 0.1 : -w + 0.1) : 0; prev = h; }
  const right = Math.max(...v.heads.map((h) => h.dx)), left = Math.min(...v.heads.map((h) => h.dx));
  const cols = [];
  for (const h of [...v.heads].sort((a, b) => a.y - b.y)) if (h.acc) {
    let c = 0;
    while (cols[c] !== undefined && h.y - cols[c] < 2.6) c++;
    cols[c] = h.y;
    h.accX = left - 0.28 - G[h.acc].a - c * 1.25;
  }
  v.L = Math.max(-left, ...v.heads.map((h) => (h.acc ? -h.accX : 0)));
  v.R = w + right + (v.e.dot ? 0.95 : 0);
  if (FLAGS[v.e.d] && !v.beam && v.up) v.R = Math.max(v.R, w + 1.05);
  v.dotX = w + right + 0.42;
}

function measureSpacing(song, m, staves, min) {
  const evs = staves.map((st) => prepare(song, m, st)), cols = new Map(), cap = capacity(m);
  evs.forEach((l) => l.forEach((v) => {
    shape(v);
    if (v.bar) return;
    const c = cols.get(v.t) || { t: v.t, L: 0, R: 0 };
    c.L = Math.max(c.L, v.L);
    c.R = Math.max(c.R, v.R);
    cols.set(v.t, c);
  }));
  const col = [...cols.values()].sort((a, b) => a.t - b.t);
  if (!col.length) col.push({ t: 0, L: 0, R: 1.2 });
  let x = 0;
  col.forEach((c, i) => { c.x = x; const n = col[i + 1]; x += Math.max(spread((n ? n.t : cap) - c.t), c.R + (n ? n.L : 0) + 0.45); });
  const lead = 1.1 + col[0].L;
  return { m, evs, col, lead, body: x, w: Math.max(lead + x, min) };
}

const keyWidth = (ks) => (ks ? Math.abs(ks) * (ks > 0 ? 1.0 : 0.88) + 0.7 : 0);
const cancelWidth = (from, to) => { const n = from && (Math.sign(from) !== Math.sign(to) || Math.abs(to) < Math.abs(from)) ? (Math.sign(from) !== Math.sign(to) ? Math.abs(from) : Math.abs(from) - Math.abs(to)) : 0; return n ? n * 0.75 + 0.4 : 0; };
const timeWidth = ([a, b]) => Math.max(...[a, b].map((n) => [...String(n)].reduce((s, c) => s + G['t' + c].a, 0))) + 0.8;

function drawKey(cmds, ks, clef, x, y, cancelFrom = 0) {
  if (clef === 'perc') return;
  const shift = CLEFS[clef].glyph.startsWith('f') ? 1 : 0;
  const pos = (type, i) => y + (8 - KEY_POS[type][i]) / 2 + shift;
  if (cancelFrom) {
    const type = cancelFrom > 0 ? 'sharp' : 'flat', all = Math.sign(cancelFrom) !== Math.sign(ks);
    for (let i = all ? 0 : Math.abs(ks); i < Math.abs(cancelFrom); i++) { cmds.push(['g', 'natural', x, pos(type, i), 1]); x += 0.75; }
    x += 0.4;
  }
  const type = ks > 0 ? 'sharp' : 'flat';
  for (let i = 0; i < Math.abs(ks); i++) { cmds.push(['g', type, x, pos(type, i), 1]); x += ks > 0 ? 1.0 : 0.88; }
}
function drawTime(cmds, ts, x, y) {
  const w = (n) => [...String(n)].reduce((s, c) => s + G['t' + c].a, 0), W = Math.max(w(ts[0]), w(ts[1]));
  ts.forEach((n, i) => { let xx = x + (W - w(n)) / 2; for (const c of String(n)) { cmds.push(['g', 't' + c, xx, y + 1 + i * 2, 1]); xx += G['t' + c].a; } });
}

// ---------- Ein Ereignis zeichnen (y relativ zur obersten Linie des Systems) ----------
function drawEvent(v, x, barX, barW) {
  const c = [], box = { y0: 0, y1: 4 };
  v.x = x;
  if (v.rest) {
    const [g, y] = REST[v.e.d];
    if (v.bar) { v.x = x = barX + barW / 2 - 0.55; c.push(['g', 'restWhole', x, 1, 1]); } else c.push(['g', g, x, y, 1]);
    if (v.e.dot) c.push(['g', 'dot', x + G[g].a + 0.35, 1.5, 1]);
    v.cy = v.bar ? 1.3 : y;
    return { c, ...box };
  }
  const ys = v.heads.map((h) => h.y), hi = Math.min(...ys), lo = Math.max(...ys), w = v.w;
  for (const h of v.heads) c.push(['g', headGlyph(v.e.d, h.x), x + h.dx, h.y, 1]);
  for (const h of v.heads) if (h.acc) c.push(['g', h.acc, x + h.accX, h.y, 1]);
  const dx0 = Math.min(...v.heads.map((h) => h.dx)), dx1 = Math.max(...v.heads.map((h) => h.dx));
  for (let y = -1; y >= Math.ceil(hi - 0.01); y--) c.push(['l', x + (v.heads.some((h) => h.dx < 0 && h.y <= y) ? dx0 : 0) - 0.36, y, x + (v.heads.some((h) => h.dx > 0 && h.y <= y) ? dx1 : 0) + w + 0.36, y, 0.15]);
  for (let y = 5; y <= Math.floor(lo + 0.01); y++) c.push(['l', x + (v.heads.some((h) => h.dx < 0 && h.y >= y) ? dx0 : 0) - 0.36, y, x + (v.heads.some((h) => h.dx > 0 && h.y >= y) ? dx1 : 0) + w + 0.36, y, 0.15]);
  if (v.e.dot) {
    const seen = new Set();
    for (const h of v.heads) { let y = Number.isInteger(h.y) ? h.y - 0.5 : h.y; while (seen.has(y)) y += 1; seen.add(y); c.push(['g', 'dot', x + v.dotX, y, 1]); }
  }
  box.y0 = Math.min(0, hi - 0.6);
  box.y1 = Math.max(4, lo + 0.6);
  if (v.e.d === 1) return { c, ...box };
  v.sx = v.up ? x + w - STEM / 2 : x + STEM / 2;
  v.from = v.up ? lo - 0.16 : hi + 0.16;
  const f = FLAGS[v.e.d] || 0;
  if (!v.beam) {
    let end = v.up ? Math.min(hi - 3.5 - (f > 2 ? 0.5 : 0), 2) : Math.max(lo + 3.5 + (f > 2 ? 0.5 : 0), 2);
    if (f) end = v.up ? Math.min(end, hi - 3.3) : Math.max(end, lo + 3.3);
    c.push(['l', v.sx, v.from, v.sx, end, STEM]);
    if (f) c.push(['g', `flag${v.e.d === 8 ? '8th' : v.e.d === 16 ? '16th' : '32nd'}${v.up ? 'Up' : 'Down'}`, v.sx - STEM / 2, end, 1]);
    v.end = end;
    box.y0 = Math.min(box.y0, end - 0.3);
    box.y1 = Math.max(box.y1, end + 0.3);
  }
  return { c, ...box };
}

function drawBeam(group) {
  const l = group.l, up = l[0].up, c = [], T = 0.5, STEP = 0.75;
  const tip = (v) => (up ? Math.min(...v.heads.map((h) => h.y)) : Math.max(...v.heads.map((h) => h.y)));
  const a = l[0], z = l[l.length - 1], W = z.sx - a.sx || 1, dir = up ? -1 : 1;
  let slope = (tip(z) - tip(a)) / W;
  slope = Math.max(-0.2, Math.min(0.2, slope * 0.6));
  if (Math.abs(slope * W) > 1.2) slope = (Math.sign(slope) * 1.2) / W;
  const maxF = Math.max(...l.map((v) => FLAGS[v.e.d])), min = 2.7 + (maxF - 1) * 0.7;
  let y0 = tip(a) + dir * 3.4;
  for (const v of l) { // jeder Hals mindestens so lang, und der Balken erreicht die Mittellinie
    const need = tip(v) + dir * min - slope * (v.sx - a.sx), mid = 2 - slope * (v.sx - a.sx);
    y0 = up ? Math.min(y0, need, mid) : Math.max(y0, need, mid);
  }
  const at = (x) => y0 + slope * (x - a.sx);
  let lo = Infinity, hi = -Infinity;
  for (const v of l) { v.end = at(v.sx); c.push(['l', v.sx, v.from, v.sx, v.end, STEM]); lo = Math.min(lo, v.end); hi = Math.max(hi, v.end); }
  const bar = (x1, x2, level) => {
    const o = -dir * level * STEP, t = -dir * T;
    c.push(['p', [x1, at(x1) + o, x2, at(x2) + o, x2, at(x2) + o + t, x1, at(x1) + o + t]]);
  };
  bar(a.sx - STEM / 2, z.sx + STEM / 2, 0);
  for (let level = 1; level < maxF; level++) for (let i = 0; i < l.length;) {
    if (FLAGS[l[i].e.d] <= level) { i++; continue; }
    let j = i;
    while (j + 1 < l.length && FLAGS[l[j + 1].e.d] > level) j++;
    if (j > i) bar(l[i].sx - STEM / 2, l[j].sx + STEM / 2, level);
    else if (i) bar(l[i].sx - 1.1, l[i].sx + STEM / 2, level);
    else bar(l[i].sx - STEM / 2, l[i].sx + 1.1, level);
    i = j + 1;
  }
  return { c, y0: lo - 0.3, y1: hi + 0.3 };
}

// ---------- Ganzes Lied ----------
// o.width: Breite in Zwischenräumen · o.min: Mindestbreite eines Takts · o.gap: Zusatzabstand
export function layout(song, o) {
  const staves = allStaves(song), secs = sections(song), systems = [];
  const names = o.names !== false, longName = Math.max(...song.parts.map((p) => p.name.length)) * 0.95 + 2.2;
  const nameW = (first) => (names ? (first ? Math.min(longName, 13, o.width * 0.22) : Math.min(5.8, o.width * 0.13)) : 1.4);
  let prev = null;
  secs.forEach((sec, si) => {
    let mi = sec.start;
    while (mi < sec.end) {
      const first = mi === sec.start, left = nameW(first), m0 = song.measures[mi], items = [];
      const showTime = !prev || prev.ts.join() !== m0.ts.join();
      const head = 0.6 + 2.9 + 0.5 + keyWidth(m0.ks) + (showTime ? timeWidth(m0.ts) : 0);
      let x = left + head, p = null;
      while (mi < sec.end) {
        const m = song.measures[mi], s = measureSpacing(song, m, staves, o.min || 0);
        s.mi = mi;
        s.pre = 0;
        if (p) {
          if (p.ks !== m.ks) { s.keyFrom = p.ks; s.pre += cancelWidth(p.ks, m.ks) + keyWidth(m.ks) + 0.6; }
          if (p.ts.join() !== m.ts.join()) { s.time = true; s.pre += timeWidth(m.ts) + 0.4; }
        }
        if (items.length && (x + s.w + s.pre > o.width || (o.maxBars && items.length >= o.maxBars))) break;
        items.push(s);
        x += s.w + s.pre;
        p = m;
        mi++;
      }
      prev = p;
      systems.push(build(song, staves, items, { si, sec, first, left, head, showTime, last: mi >= sec.end, end: mi >= song.measures.length, o, natural: x }));
    }
  });
  ties(song, systems, staves);
  return { systems, staves };
}

function build(song, staves, items, q) {
  const { o, left, head } = q, fixed = left + head + items.reduce((s, i) => s + i.pre + i.lead, 0), bodies = items.reduce((s, i) => s + (i.w - i.lead), 0);
  let k = (o.width - fixed) / bodies;
  const full = !q.last || q.natural > o.width * 0.62 || o.fill;
  if (!full) k = Math.min(k, Math.max(1, Math.min(1.35, (o.width * 0.62 - fixed) / bodies)));
  if (k < 0.55) k = 0.55; // sehr dichter Takt auf schmalem Schirm: lieber breiter als unlesbar
  const S = { si: q.si, first: q.first, name: q.first ? q.sec.name : null, tempo: q.first && (q.si === 0 || q.sec.tempo) ? q.sec.tempo || song.tempo : null, still: [], groups: [], measures: [], staves: [], events: [], ties: [], left };
  // Waagerecht
  let x = left + head;
  for (const it of items) {
    const M = { mi: it.mi, x, pre: it.pre, cols: [] };
    const x0 = x + it.pre + it.lead, body = (it.w - it.lead) * k, natural = it.body || 1, f = body / natural;
    it.col.forEach((c) => { M.cols.push([c.t, x0 + c.x * f]); c.X = x0 + c.x * f; });
    M.w = it.pre + it.lead + body;
    M.cap = capacity(it.m);
    M.cx = x + it.pre;
    x += M.w;
    M.cols.push([M.cap, x]);
    S.measures.push(M);
    it.M = M;
  }
  S.width = x;
  // Senkrecht: erst jede Zeile für sich zeichnen, dann die Abstände bestimmen
  const rows = staves.map((st, i) => {
    let y0 = 0, y1 = 4;
    const parts = [];
    for (const it of items) {
      const X = new Map(it.col.map((c) => [c.t, c.X]));
      const evs = it.evs[i], groups = new Set();
      for (const v of evs) {
        const r = drawEvent(v, X.get(v.t) ?? it.M.cx + 1, it.M.cx, it.M.w - it.pre);
        v.cmds = r.c;
        v.mi = it.mi;
        y0 = Math.min(y0, r.y0);
        y1 = Math.max(y1, r.y1);
        if (v.beam) groups.add(v.beam);
        parts.push(v);
      }
      for (const g of groups) { const r = drawBeam(g); y0 = Math.min(y0, r.y0); y1 = Math.max(y1, r.y1); parts.push({ beamOf: g.l, cmds: r.c }); }
    }
    return { st, y0, y1, parts };
  });
  const gapIn = 3 + (o.gap || 0), gapOut = 4 + (o.gap || 0);
  let y = 0;
  rows.forEach((r, i) => {
    const p = rows[i - 1];
    y = i ? p.y + Math.max(4 + (r.st.part === p.st.part ? gapIn : gapOut), p.y1 + 0.9 - r.y0) : -Math.min(0, r.y0) + 1 + (o.top || 0);
    r.y = y;
  });
  const last = rows[rows.length - 1];
  S.top = rows[0].y;
  S.bottom = last.y + 4;
  S.h = last.y + last.y1 + 1 + (o.bottom || 0);
  // Linien, Schlüssel, Tonart, Taktart
  const line = (...a) => S.still.push(['l', ...a]);
  rows.forEach((r) => {
    const C = CLEFS[r.st.clef];
    S.staves.push({ sid: r.st.id, pid: r.st.part.id, clef: r.st.clef, y: r.y });
    for (let i = 0; i < 5; i++) line(left, r.y + i, x, r.y + i, LINE);
    S.still.push(['g', C.glyph, left + 0.7, r.y + C.at, 1]);
    let kx = left + 0.6 + 2.9 + 0.3;
    drawKey(S.still, items[0].m.ks, r.st.clef, kx, r.y);
    kx += keyWidth(items[0].m.ks);
    if (q.showTime) drawTime(S.still, items[0].m.ts, kx, r.y);
    for (const it of items) {
      let px = it.M.x + 0.5;
      if (it.keyFrom !== undefined) { drawKey(S.still, it.m.ks, r.st.clef, px, r.y, it.keyFrom !== it.m.ks && cancelWidth(it.keyFrom, it.m.ks) ? it.keyFrom : 0); px += cancelWidth(it.keyFrom, it.m.ks) + keyWidth(it.m.ks) + 0.3; }
      if (it.time) drawTime(S.still, it.m.ts, px, r.y);
    }
  });
  // Klammern und Taktstriche
  line(left, rows[0].y - LINE / 2, left, last.y + 4 + LINE / 2, 0.14);
  if (rows.length > 1) { S.still.push(['l', left - 0.55, rows[0].y - 0.3, left - 0.55, last.y + 4.3, 0.42]); }
  for (const p of song.parts) {
    const rr = rows.filter((r) => r.st.part === p), a = rr[0].y, b = rr[rr.length - 1].y + 4;
    if (rr.length > 1) S.still.push(['g', 'brace', left - (rows.length > rr.length ? 1.9 : 1.75), b, (b - a) / 4, 3.2 / ((b - a) / 4)]);
    if (o.names !== false) S.still.push(['t', q.first && (p.name.length * 0.72 < left - 2.1 || p.name.length < 6) ? p.name : shortName(p, song), left - 2.1, (a + b) / 2 + 0.42, 1.35, 'end', 'serif']);
    for (const M of S.measures) line(M.x + M.w, a, M.x + M.w, b, 0.16);
    if (q.end) { const e = x; S.still.push(['p', [e - 0.1, a - 0.05, e + 0.42, a - 0.05, e + 0.42, b + 0.05, e - 0.1, b + 0.05]]); line(e - 0.55, a, e - 0.55, b, 0.16); }
  }
  if (o.barNumbers !== false && !q.first) S.still.push(['t', String(items[0].mi + 1), left, rows[0].y - 1.1, 1.15, 'start', 'sans']);
  // Ereignisse an ihre endgültige Stelle schieben
  for (const r of rows) for (const v of r.parts) {
    const c = v.cmds.map((d) => shift(d, r.y));
    if (v.beamOf) { S.groups.push({ ids: v.beamOf.map((z) => z.e.id), c, beam: true }); continue; }
    S.groups.push({ ids: [v.e.id], c, ghost: v.ghost, rest: v.rest });
    S.events.push({
      id: v.ghost ? null : v.e.id, mi: v.mi, sid: r.st.id, ei: v.ei, t: v.t, len: v.len, rest: v.rest, ghost: v.ghost, up: v.up, bar: v.bar,
      x: v.x, w: v.rest ? G[REST[v.e.d][0]].a : v.w, y: v.rest ? r.y + v.cy : r.y + v.heads[0].y,
      heads: v.heads.map((h) => ({ x: v.x + h.dx, y: r.y + h.y, ni: h.ni, s: h.s, a: h.a, t: h.t })),
    });
  }
  return S;
}

function shortName(p, song) {
  const d = INSTRUMENTS[p.inst].short;
  if (p.name === INSTRUMENTS[p.inst].name) return d;
  return p.name.length > 6 ? p.name.slice(0, 5) + '.' : p.name;
}
function shift(d, y) {
  switch (d[0]) {
    case 'g': return [d[0], d[1], d[2], d[3] + y, d[4], d[5]];
    case 'l': return ['l', d[1], d[2] + y, d[3], d[4] + y, d[5]];
    case 'p': return ['p', d[1].map((v, i) => (i % 2 ? v + y : v))];
    default: return d;
  }
}

// Haltebögen, auch über Zeilenwechsel
function ties(song, systems, staves) {
  for (const st of staves) {
    const seq = systems.flatMap((S, k) => S.events.filter((e) => e.sid === st.id && !e.ghost).map((e) => ({ e, S, k })));
    seq.forEach(({ e, S, k }, i) => {
      const nx = seq[i + 1];
      for (const h of e.heads) {
        if (!h.t || !nx) continue;
        const to = nx.e.heads.find((z) => z.s === h.s && z.a === h.a);
        if (!to) continue;
        const dir = e.up ? 1 : -1, y = h.y + dir * 0.62, x1 = h.x + e.w * 0.75;
        const arc = (T, a, b, yy) => { const r = Math.min(1.3, 0.35 + (b - a) * 0.09) * dir; T.groups.push({ ids: [e.id], c: [['c', a, yy, a + (b - a) * 0.25, yy + r, a + (b - a) * 0.75, yy + r, b, yy, 0.2]] }); };
        if (nx.k === k) arc(S, x1, to.x + nx.e.w * 0.25, y);
        else { arc(S, x1, S.width - 0.3, y); arc(nx.S, nx.S.measures[0].x + 0.1, to.x + nx.e.w * 0.1, to.y + dir * 0.62); }
      }
    });
  }
}

// ---------- Zeit → Ort ----------
export function tickToX(M, t) {
  const c = M.cols;
  for (let i = 0; i < c.length - 1; i++) if (t < c[i + 1][0] || i === c.length - 2) return c[i][1] + ((t - c[i][0]) / (c[i + 1][0] - c[i][0] || 1)) * (c[i + 1][1] - c[i][1]);
  return c[0][1];
}
