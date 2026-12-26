// Das Beispiellied beim ersten Start: „Morgenlicht“, eigene kleine Komposition.
import { newEvent, newSong, voice } from './model.js';

const STEP = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
// "G4.8" = Achtel g', "[G3+B3].2" = Akkord, "r.4" = Pause, "*" am Ende = punktiert, "~" = Haltebogen
function parse(m, sid, text) {
  for (const t of text.split(/\s+/).filter(Boolean)) {
    const [, body, d, dot, tie] = t.match(/^(.+)\.(\d+)(\*?)(~?)$/);
    const n = body === 'r' ? [] : body.replace(/[[\]]/g, '').split('+').map((x) => { const [, l, acc, o] = x.match(/^([A-G])([#b]?)(\d)$/); return { s: +o * 7 + STEP[l], a: acc === '#' ? 1 : acc === 'b' ? -1 : 0, ...(tie ? { t: true } : {}) }; });
    voice(m, sid).push(newEvent(+d, !!dot, n));
  }
}

const SONG = [
  { name: 'Intro', bars: [
    { r: 'B4.8 D5.8 G5.4 F#5.8 D5.8 B4.4', l: '[G2+D3].2 [B2+G3].2' },
    { r: 'B4.8 E5.8 G5.4 F#5.8 E5.8 B4.4', l: '[E2+B2].2 [G2+E3].2' },
    { r: 'C5.8 E5.8 G5.4 E5.8 D5.8 C5.4', l: '[C3+G3].2 [E3+C4].2' },
    { r: '[A4+D5+F#5].2 r.8 D5.8 E5.8 F#5.8', l: '[D3+A3].2 [D3+C4].2', c: 'r.2 A3.4 C4.4' },
  ] },
  { name: 'Strophe 1', bars: [
    { f: 'G5.4* A5.8 B5.4 G5.4', r: '[B3+D4+G4].4 [B3+D4].4 [B3+D4+G4].4 [B3+D4].4', l: 'G2.2 D3.2', c: 'B3.2 D4.2' },
    { f: 'E5.4* F#5.8 G5.2', r: '[B3+E4+G4].4 [B3+E4].4 [B3+E4+G4].4 [B3+E4].4', l: 'E2.2 B2.2', c: 'G3.2 B3.2' },
    { f: 'E5.8 G5.8 C6.4 B5.8 A5.8 G5.4', r: '[C4+E4+G4].4 [C4+E4].4 [C4+E4+G4].4 [C4+E4].4', l: 'C3.2 G2.2', c: 'E3.2 G3.2' },
    { f: 'A5.2* r.4', r: '[A3+D4+F#4].4 [A3+D4].4 [A3+C4+F#4].4 [A3+D4].4', l: 'D3.2 A2.2', c: 'F#3.2 A3.4 C4.4' },
  ] },
  { name: 'Refrain', drums: true, bars: [
    { f: 'B5.4* B5.16 C6.16 D6.4 B5.4', r: 'G4.8 B4.8 D5.8 B4.8 G4.8 B4.8 D5.8 B4.8', l: '[G2+D3].2 [G2+D3].2', c: 'G3.4* D4.8 B3.2' },
    { f: 'A5.4* A5.16 B5.16 C6.4 A5.4', r: 'F#4.8 A4.8 D5.8 A4.8 F#4.8 A4.8 D5.8 A4.8', l: '[D2+A2].2 [D2+A2].2', c: 'F#3.4* A3.8 D4.2' },
    { f: 'G5.8 A5.8 B5.4 E6.4 D6.8 C6.8', r: 'G4.8 B4.8 E5.8 B4.8 G4.8 C5.8 E5.8 C5.8', l: '[E2+B2].2 [C3+G3].2', c: 'B3.2 C4.2' },
    { f: 'A5.4 F#5.4 G5.2~', r: 'F#4.8 A4.8 C5.8 A4.8 [G4+B4+D5].2~', l: '[D2+A2].2 [G2+D3].2~', c: 'A3.4 C4.4 B3.2~' },
    { f: 'G5.1', r: '[G4+B4+D5].1', l: '[G2+D3].1', c: 'B3.1', end: true },
  ] },
];

export function demoSong() {
  const s = newSong('Morgenlicht', { insts: ['flute', 'piano', 'cello', 'drums'], bars: 13, ks: 1, tempo: 104 });
  s.composer = 'Beispiellied';
  const [f, p, c, d] = s.parts, id = { f: f.staves[0].id, r: p.staves[0].id, l: p.staves[1].id, c: c.staves[0].id };
  f.vol = 0.8; p.vol = 0.82; c.vol = 0.75; d.vol = 0.62;
  let i = 0;
  for (const sec of SONG) for (const [k, b] of sec.bars.entries()) {
    const m = s.measures[i++];
    if (k === 0) m.sec = { name: sec.name }; else delete m.sec;
    for (const key of ['f', 'r', 'l', 'c']) if (b[key]) parse(m, id[key], b[key]);
    if (sec.drums) parse(m, d.staves[0].id, b.end ? '[F4+A5].1' : '[F4+G5].8 G5.8 [C5+G5].8 G5.8 [F4+G5].8 [F4+G5].8 [C5+G5].8 G5.8');
  }
  return s;
}
