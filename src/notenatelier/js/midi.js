// Standard-MIDI-Datei (Format 1): eine Spur für Tempo und Taktart, eine je Instrument.
import { INSTRUMENTS, compile } from './model.js';

const vlq = (v) => { const o = [v & 127]; while ((v >>= 7)) o.unshift((v & 127) | 128); return o; };
const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const txt = (type, s) => { const b = [...new TextEncoder().encode(s)]; return [255, type, ...vlq(b.length), ...b]; };

function track(events) {
  events.sort((a, b) => a.t - b.t || a.o - b.o);
  const out = [];
  let t = 0;
  for (const e of events) { out.push(...vlq(Math.round(e.t - t)), ...e.b); t = Math.round(e.t); }
  out.push(0, 255, 47, 0);
  return [77, 84, 114, 107, ...u32(out.length), ...out];
}

export function songMidi(song) {
  const C = compile(song), tracks = [];
  const head = [{ t: 0, o: 0, b: txt(3, song.title) }];
  for (const x of C.tempos) { const us = Math.round(60e6 / x.bpm); head.push({ t: x.tick, o: 1, b: [255, 81, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255] }); }
  let ts = '', ks = null;
  song.measures.forEach((m, i) => {
    if (m.ts.join() !== ts) { ts = m.ts.join(); head.push({ t: C.starts[i], o: 2, b: [255, 88, 4, m.ts[0], Math.log2(m.ts[1]), 24, 8] }); }
    if (m.ks !== ks) { ks = m.ks; head.push({ t: C.starts[i], o: 3, b: [255, 89, 2, ks & 255, 0] }); }
    if (m.sec) head.push({ t: C.starts[i], o: 4, b: txt(6, m.sec.name) });
  });
  tracks.push(track(head));
  let ch = 0;
  for (const p of song.parts) {
    const drum = p.inst === 'drums';
    let c = 9;
    if (!drum) { if (ch === 9) ch++; c = ch % 16; ch++; }
    const ev = [{ t: 0, o: 0, b: txt(3, p.name) }, { t: 0, o: 2, b: [176 | c, 7, Math.round(p.vol * 127)] }];
    if (!drum) ev.push({ t: 0, o: 1, b: [192 | c, INSTRUMENTS[p.inst].gm] });
    for (const x of C.notes) if (x.part === p.id) {
      ev.push({ t: x.t, o: 9, b: [144 | c, x.midi, Math.round(x.vel * 110)] });
      ev.push({ t: x.t + Math.max(20, x.dur - 8), o: 8, b: [128 | c, x.midi, 0] });
    }
    tracks.push(track(ev));
  }
  const bytes = [77, 84, 104, 100, 0, 0, 0, 6, 0, 1, 0, tracks.length, 1, 224, ...tracks.flat()];
  return new Blob([new Uint8Array(bytes)], { type: 'audio/midi' });
}
