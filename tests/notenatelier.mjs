// Prüft das Notenatelier ohne Browser: Liedmodell, Handschrifterkennung, MIDI, PDF und Offline-Dateiliste.
//   node tests/notenatelier.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const APP = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../src/notenatelier');
const load = (f) => import(path.join(APP, 'js', f));
const M = await load('model.js');
const { demoSong } = await load('demo.js');
const { layout } = await load('layout.js');
const { songMidi } = await load('midi.js');
const { songPdf } = await load('pdf.js');
const { loadNet } = await load('ink.js');
const { recognize } = await load('recognize.js');
loadNet((await load('net.js')).default);

let failed = 0, n = 0;
async function test(name, fn) {
  n++;
  try { await fn(); } catch (e) { failed++; console.error(`✗ Notenatelier, ${name}: ${e.message.split('\n').slice(0, 6).join(' ')}`); }
}

// ---------- Liedmodell ----------
await test('Beispiellied hat volle Takte', () => {
  const s = demoSong();
  for (const m of s.measures) for (const l of Object.values(m.ev)) if (l.length) assert.equal(M.used(l), M.capacity(m));
});
await test('Speichern und Laden ändert nichts', () => {
  const s = demoSong();
  assert.deepEqual(M.validate(JSON.parse(JSON.stringify(s))), JSON.parse(JSON.stringify(s)));
});
await test('kaputte Projektdatei wird abgelehnt', () => {
  for (const x of [null, {}, { app: 'x' }, [], { measures: 3 }]) assert.throws(() => M.validate(x));
});
await test('Noten eingeben, Taktgrenze, Ton und Dauer', () => {
  const s = M.newSong('x', { insts: ['piano'], bars: 2, tempo: 120 }), sid = s.parts[0].staves[0].id;
  let cur = { mi: 0, sid, idx: 0 };
  for (let i = 0; i < 5; i++) cur = M.stepEnter(s, cur, 4, 0, [{ s: 28 + i, a: 0 }]).cur;
  assert.equal(s.measures[0].ev[sid].length, 4);
  assert.equal(s.measures[1].ev[sid].length, 1);
  const C = M.compile(s);
  assert.deepEqual(C.notes.map((x) => x.midi), [60, 62, 64, 65, 67]);
  assert.deepEqual(C.notes.map((x) => x.t), [0, 480, 960, 1440, 1920]);
  assert.equal(C.toSec(1920), 2);
});
await test('Pausen und Akkorde', () => {
  const s = M.newSong('x', { insts: ['violin'], bars: 1 }), sid = s.parts[0].staves[0].id;
  let cur = { mi: 0, sid, idx: 0 };
  cur = M.stepEnter(s, cur, 4, 0, []).cur;
  M.stepEnter(s, cur, 2, 0, [{ s: 28, a: 0 }, { s: 30, a: 0 }, { s: 32, a: 1 }]);
  const C = M.compile(s);
  assert.deepEqual(C.notes.map((x) => [x.t, x.midi]), [[480, 60], [480, 64], [480, 68]]);
});
await test('Taktartwechsel behält alle Noten', () => {
  const s = demoSong();
  s.measures.slice(1).forEach((m) => { delete m.sec; }); // Abschnitte beginnen sonst immer mit einem neuen Takt
  const before = M.compile(s).notes.map((x) => `${x.t}/${x.midi}/${x.dur}`).sort();
  M.setTime(s, [3, 4], 0);
  assert.deepEqual(M.compile(s).notes.map((x) => `${x.t}/${x.midi}/${x.dur}`).sort(), before);
});
await test('Tonartwechsel lässt die Töne gleich', () => {
  const s = demoSong(), before = M.compile(s).notes.map((x) => x.midi);
  M.setKey(s, -4, 0);
  assert.deepEqual(M.compile(s).notes.map((x) => x.midi), before);
});
await test('Takte und Abschnitte', () => {
  const s = M.newSong('x', { bars: 4 });
  M.insertMeasures(s, 4, 4);
  assert.equal(s.measures.length, 8);
  for (const k of ['Strophe 1', 'Refrain', 'Outro']) M.addSection(s, k, 4);
  assert.equal(s.measures.length, 20);
  M.duplicateSection(s, 1);
  M.deleteSection(s, 0);
  assert.equal(M.sections(s).length, 4);
  M.moveSection(s, 1, 1);
  assert.equal(M.sections(s).reduce((a, x) => a + x.end - x.start, 0), s.measures.length);
});
await test('zehn Instrumente, Klavier mit zwei Händen', () => {
  assert.equal(Object.keys(M.INSTRUMENTS).length, 10);
  const s = M.newSong('x', { insts: Object.keys(M.INSTRUMENTS), bars: 2 });
  assert.deepEqual(s.parts[0].staves.map((x) => x.clef), ['treble', 'bass']);
  const L = layout(s, { width: 90 });
  assert.equal(L.systems[0].staves.length, M.allStaves(s).length);
});

// ---------- Export ----------
await test('MIDI enthält alle Noten', async () => {
  const s = demoSong(), b = new Uint8Array(await songMidi(s).arrayBuffer());
  assert.equal(String.fromCharCode(...b.slice(0, 4)), 'MThd');
  let i = 14, on = 0;
  while (i < b.length) {
    assert.equal(String.fromCharCode(...b.slice(i, i + 4)), 'MTrk');
    const end = i + 8 + ((b[i + 4] << 24) | (b[i + 5] << 16) | (b[i + 6] << 8) | b[i + 7]);
    let j = i + 8, run = 0;
    const vlq = () => { let v = 0, c; do { c = b[j++]; v = v * 128 + (c & 127); } while (c & 128); return v; };
    while (j < end) {
      vlq();
      if (b[j] & 128) run = b[j++];
      if (run === 255) { j++; const l = vlq(); j += l; continue; }
      const h = run >> 4;
      j++;
      if (h !== 12 && h !== 13) { const v = b[j++]; if (h === 9 && v) on++; }
    }
    assert.equal(j, end);
    i = end;
  }
  assert.equal(on, M.compile(s).notes.length);
});
await test('PDF ist vollständig', async () => {
  const t = Buffer.from(await songPdf(demoSong()).arrayBuffer()).toString('latin1');
  assert.ok(t.startsWith('%PDF-1.') && t.trimEnd().endsWith('%%EOF'));
  const x = +t.match(/startxref\s+(\d+)/)[1];
  assert.equal(t.slice(x, x + 4), 'xref');
});

// ---------- Handschrift: Zeichnungen in Notenlinien-Abständen, y = 0 ist die oberste Linie ----------
const line = (x0, y0, x1, y1, k = 14) => Array.from({ length: k + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / k + Math.sin(i * 2) * 0.03, y0 + ((y1 - y0) * i) / k]);
const blob = (x, y) => Array.from({ length: 34 }, (_, i) => { const a = (i / 34) * Math.PI * 8, r = 1 - (i / 34) * 0.75; return [x + Math.cos(a) * 0.6 * r, y + Math.sin(a) * 0.42 * r]; });
const ring = (x, y) => Array.from({ length: 22 }, (_, i) => [x + Math.cos((i / 21) * 6.3) * 0.65, y + Math.sin((i / 21) * 6.3) * 0.45]);
const flag = (x, y) => Array.from({ length: 10 }, (_, i) => [x + Math.sin((i / 9) * 2.2) * 1.1, y + (i / 9) * 1.7]);
const show = (r) => r.map((x) => (x.type === 'note' ? `${x.d}${x.dot ? '.' : ''}@${x.heads.map((h) => Math.round(h.y * 2) / 2).sort((a, b) => a - b).join('+')}` : x.type === 'rest' ? `r${x.d}` : x.type)).join(' ');
const DRAW = [
  ['Ganze', [ring(0, 1)], '1@1'],
  ['Halbe', [ring(0, 3), line(0.65, 3, 0.65, -0.5)], '2@3'],
  ['Viertel', [blob(0, 2), line(0.6, 2, 0.6, -1.4)], '4@2'],
  ['Viertel, Hals nach unten', [blob(0, 1), line(-0.6, 1, -0.6, 4.5)], '4@1'],
  ['punktierte Viertel', [blob(0, 2.5), line(0.6, 2.5, 0.6, -0.9), [[1.5, 2.5], [1.55, 2.55]]], '4.@2.5'],
  ['Achtel', [blob(0, 3), line(0.6, 3, 0.6, -0.4), flag(0.6, -0.4)], '8@3'],
  ['Sechzehntel', [blob(0, 3), line(0.6, 3, 0.6, -0.9), flag(0.6, -0.9), flag(0.6, 0)], '16@3'],
  ['Achtel mit Balken', [blob(0, 3), line(0.6, 3, 0.6, -0.4), blob(3, 2), line(3.6, 2, 3.6, -0.6), line(0.6, -0.4, 3.6, -0.6)], '8@3 8@2'],
  ['Sechzehntel mit Balken', [blob(0, 3), line(0.6, 3, 0.6, -0.6), blob(3, 2), line(3.6, 2, 3.6, -0.6), line(0.6, -0.6, 3.6, -0.6), line(0.6, 0.1, 3.6, 0.1)], '16@3 16@2'],
  ['Akkord', [blob(0, 3), blob(0, 2), blob(0, 1), line(0.6, 3, 0.6, -2.4)], '4@1+2+3'],
  ['Taktstrich', [line(0, -0.1, 0, 4.1)], 'bar'],
];
for (const [name, strokes, want] of DRAW) await test(`Handschrift ${name}`, () => assert.equal(show(recognize(strokes)), want));
await test('Durchstreichen', () => {
  const zig = [Array.from({ length: 26 }, (_, i) => [i % 2 ? 1.2 : -1.2, -1.5 + i * 0.2])];
  assert.equal(recognize(zig, () => true)[0].type, 'erase');
});

// ---------- Offline: Der Service Worker kennt alle Dateien ----------
await test('Service Worker listet alle Dateien', () => {
  const src = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8'), get = (k) => src.match(new RegExp(`const ${k} = ([\\[{][\\s\\S]*?[\\]}]);`))[1];
  const core = Function(`return ${get('CORE')}`)(), sounds = Object.entries(Function(`return ${get('SOUNDS')}`)()).flatMap(([i, l]) => l.split(' ').map((x) => `klang/${i}_${x}.mp3`));
  for (const f of [...core, ...sounds]) assert.ok(fs.existsSync(path.join(APP, f)), `${f} fehlt`);
  for (const f of fs.readdirSync(path.join(APP, 'js'))) assert.ok(core.includes(`js/${f}`), `js/${f} steht nicht in sw.js`);
  for (const f of fs.readdirSync(path.join(APP, 'klang'))) if (f.endsWith('.mp3')) assert.ok(sounds.includes(`klang/${f}`), `klang/${f} steht nicht in sw.js`);
});
await test('Seite ohne Inline-Skripte und fremde Server', () => {
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  assert.ok(!/\sstyle="|<style|<script(?![^>]*\ssrc=)|https?:\/\//.test(html));
});

if (failed) process.exit(1);
console.log(`✓ Notenatelier: ${n} Prüfungen`);
