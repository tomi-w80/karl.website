// Klang: aufgenommene Instrumente abspielen, Wiedergabe steuern, WAV berechnen.
import { INSTRUMENTS, compile } from './model.js';

const NOTES = {
  piano: 'A0 C1 Ds1 Fs1 A1 C2 Ds2 Fs2 A2 C3 Ds3 Fs3 A3 C4 Ds4 Fs4 A4 C5 Ds5 Fs5 A5 C6 Ds6 Fs6 A6 C7 Ds7 Fs7 A7 C8',
  guitar: 'E2 G2 Bb2 Db3 E3 G3 Bb3 Db4 E4 G4 Bb4 Db5 E5 G5 Bb5 Db6',
  bass: 'B0 E1 A1 D2 G2 C3 F3 Bb3 Eb4 Ab4',
  violin: 'G3 Bb3 Db4 E4 G4 Bb4 Db5 E5 G5 Bb5 Db6 E6 G6 Bb6 E7',
  cello: 'C2 Eb2 Gb2 A2 C3 Eb3 Gb3 A3 C4 Eb4 Gb4 A4 C5 Eb5 A5',
  flute: 'B3 D4 F4 Ab4 B4 D5 F5 Ab5 B5 D6 F6 Ab6 C7',
  organ: 'C2 F2 Bb2 Eb3 Ab3 Db4 Gb4 B4 E5 A5 D6 G6 C7',
  trumpet: 'E3 G3 Bb3 Db4 E4 G4 Bb4 Db5 E5 G5 Bb5 D6',
  drums: 'C2 D2 Gb2 Ab2 Bb2 F2 A2 B2 C3 Db3 Eb3 Db2 Eb2',
};
const SOUND = { // gain: Grundlautstärke, rel: Ausklang in s, loop: gehaltener Ton
  piano: { gain: 1, rel: 0.28, wet: 0.16 }, guitar: { gain: 1, rel: 0.2, wet: 0.14 }, bass: { gain: 1.15, rel: 0.12, wet: 0.04 },
  violin: { gain: 0.72, rel: 0.2, loop: true, wet: 0.24, soft: 0.03 }, cello: { gain: 0.85, rel: 0.24, loop: true, wet: 0.22, soft: 0.03 },
  flute: { gain: 0.62, rel: 0.14, loop: true, wet: 0.24 }, organ: { gain: 0.5, rel: 0.12, loop: true, wet: 0.3 },
  trumpet: { gain: 0.66, rel: 0.12, loop: true, wet: 0.18 }, drums: { gain: 1, rel: 0.3, wet: 0.08 }, synth: { gain: 0.3, rel: 0.22, wet: 0.15 },
};
const PC = { C: 0, Db: 1, D: 2, Ds: 3, Eb: 3, E: 4, F: 5, Fs: 6, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const toMidi = (n) => PC[n.slice(0, -1)] + 12 * (+n.slice(-1) + 1);

// ---------- Klänge laden ----------
const banks = {};
let decoder = null;
export function loadInstrument(inst) {
  if (inst === 'synth') return Promise.resolve([]);
  return (banks[inst] ??= (async () => {
    decoder ??= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
    const list = await Promise.all(NOTES[inst].split(' ').map(async (n) => {
      const r = await fetch(`klang/${inst}_${n}.mp3`);
      if (!r.ok) throw new Error(`Klang ${inst} ${n} konnte nicht geladen werden.`);
      const data = await r.arrayBuffer();
      const buf = await new Promise((ok, no) => { const p = decoder.decodeAudioData(data, ok, no); p?.then?.(ok, no); });
      return prepare(inst, toMidi(n), buf);
    }));
    list.sort((a, b) => a.midi - b.midi);
    banks[inst].ready = list;
    return list;
  })().catch((e) => { delete banks[inst]; throw e; }));
}
export const loadFor = (song) => Promise.all([...new Set(song.parts.map((p) => p.inst))].map(loadInstrument));

function prepare(inst, midi, buf) {
  const d = buf.getChannelData(0), sr = buf.sampleRate, s = SOUND[inst];
  let peak = 0;
  for (let i = 0; i < d.length; i += 3) peak = Math.max(peak, Math.abs(d[i]));
  let on = 0;
  while (on < d.length && Math.abs(d[on]) < peak * 0.02) on++;
  on = Math.max(0, on / sr - 0.004);
  // Alle Aufnahmen auf gleiche Lautheit bringen
  let sum = 0, n = 0;
  for (let i = Math.floor((on + 0.03) * sr); i < Math.min(d.length, (on + 0.6) * sr); i += 2) { sum += d[i] * d[i]; n++; }
  const rms = Math.sqrt(sum / Math.max(1, n)) || 1;
  const gain = inst === 'drums' ? Math.min(12, 0.55 / (peak || 1)) : Math.min(14, 0.085 / rms, 0.8 / (peak || 1));
  const out = { midi, buf, on, gain };
  if (s.loop) {
    // Gehaltener Ton: Ende weich in den Anfang der Schleife überblenden
    const a = Math.floor(1.1 * sr), b = Math.floor(Math.min(buf.duration - 0.12, 2.9) * sr), x = Math.floor(0.35 * sr);
    if (b - a > x * 2) {
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const q = buf.getChannelData(c);
        for (let i = 0; i < x; i++) { const t = i / x; q[b - x + i] = q[b - x + i] * Math.cos((t * Math.PI) / 2) + q[a - x + i] * Math.sin((t * Math.PI) / 2); }
      }
      out.loop = [a / sr, b / sr];
    }
  }
  return out;
}

// ---------- Mischpult ----------
function reverbIR(ctx) {
  const len = Math.floor(ctx.sampleRate * 1.9), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0, seed = 1234 + c * 999;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const t = i / len, k = 0.55 - 0.45 * t;
      lp += k * ((seed / 2147483648 - 1) - lp);
      d[i] = lp * (1 - t) ** 3.2 * (i < 400 ? i / 400 : 1);
    }
  }
  return ir;
}
export function mixer(ctx) {
  const out = ctx.createGain(), comp = ctx.createDynamicsCompressor(), rev = ctx.createConvolver(), chans = {};
  comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18; comp.knee.value = 12;
  rev.buffer = reverbIR(ctx);
  out.gain.value = 0.95;
  rev.connect(out); out.connect(comp); comp.connect(ctx.destination);
  return {
    ctx, out,
    set(song, now = false) {
      const solo = song.parts.some((p) => p.solo);
      for (const p of song.parts) {
        let c = chans[p.id];
        if (!c || c.inst !== p.inst) {
          c = chans[p.id] = { inst: p.inst, g: ctx.createGain(), send: ctx.createGain() };
          let end = c.g;
          if (ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = INSTRUMENTS[p.inst].pan; c.g.connect(end); }
          c.send.gain.value = SOUND[p.inst].wet;
          end.connect(out); end.connect(c.send); c.send.connect(rev);
          now = true;
        }
        const v = p.mute || (solo && !p.solo) ? 0 : p.vol * p.vol * 1.5;
        if (now) c.g.gain.value = v; else c.g.gain.setTargetAtTime(v, ctx.currentTime, 0.02);
      }
    },
    chan: (id) => chans[id]?.g || out,
  };
}

// Einen Ton erzeugen. dur = Infinity: klingt, bis stop() gerufen wird.
export function voice(ctx, dest, inst, midi, when, dur, vel = 0.8) {
  const S = SOUND[inst], g = ctx.createGain(), level = S.gain * (0.25 + 0.75 * vel * vel) * (inst === 'drums' ? 0.9 : 1), src = [];
  let len = Infinity;
  if (inst === 'synth') {
    const f = 440 * 2 ** ((midi - 69) / 12), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 3;
    lp.frequency.setValueAtTime(Math.min(12000, f * 9 + 600), when);
    lp.frequency.exponentialRampToValueAtTime(Math.min(8000, f * 3 + 300), when + 0.45);
    for (const [type, mul, det, amp] of [['sawtooth', 1, -7, 0.4], ['sawtooth', 1, 7, 0.4], ['square', 0.5, 0, 0.22]]) {
      const o = ctx.createOscillator(), a = ctx.createGain();
      o.type = type; o.frequency.value = f * mul; o.detune.value = det; a.gain.value = amp;
      o.connect(a); a.connect(lp); o.start(when);
      src.push(o);
    }
    lp.connect(g);
  } else {
    const bank = banks[inst]?.ready;
    if (!bank?.length) return null;
    const s = bank.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    if (inst === 'drums' && s.midi !== midi) return null;
    const b = ctx.createBufferSource(), trim = ctx.createGain();
    b.buffer = s.buf;
    b.playbackRate.value = 2 ** ((midi - s.midi) / 12);
    trim.gain.value = s.gain;
    if (s.loop) { b.loop = true; [b.loopStart, b.loopEnd] = s.loop; } else len = (s.buf.duration - s.on) / b.playbackRate.value;
    b.connect(trim); trim.connect(g); b.start(when, s.on);
    src.push(b);
  }
  const at = inst === 'synth' ? 0.012 : S.soft || 0.002;
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(level, when + at);
  g.connect(dest);
  const v = {
    end: when + len,
    stop(t, rel = S.rel) {
      t = Math.max(t, when + at);
      try {
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(level, t);
        g.gain.setTargetAtTime(0, t, rel / 3.5);
        src.forEach((o) => o.stop(t + rel * 2));
        v.end = t + rel * 2;
      } catch { /* schon beendet */ }
    },
    kill() { try { g.gain.cancelScheduledValues(0); g.gain.value = 0; src.forEach((o) => o.stop()); } catch { /* schon beendet */ } },
  };
  src[0].onended = () => { g.disconnect(); };
  if (inst === 'drums') { if (len < Infinity) src[0].stop(when + len + 0.05); } else if (dur < Infinity) v.stop(when + Math.max(0.05, dur));
  return v;
}
function click(ctx, dest, when, strong) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = strong ? 1760 : 1175;
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(strong ? 0.5 : 0.3, when + 0.002); g.gain.exponentialRampToValueAtTime(0.001, when + 0.06);
  o.connect(g); g.connect(dest); o.start(when); o.stop(when + 0.08);
  return { end: when + 0.08, kill() { try { o.stop(); } catch { /* egal */ } } };
}

// ---------- Wiedergabe ----------
export class Player {
  constructor() { this.playing = false; this.tick = 0; this.metro = false; this.loop = null; this.onend = () => {}; this.live = new Set(); }

  // Muss aus einer Berührung heraus gerufen werden, sonst sperren Browser den Ton.
  async wake() {
    if (!this.ctx) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* nur iOS */ }
      this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      this.mix = mixer(this.ctx);
    }
    if (this.ctx.state !== 'running') await Promise.race([this.ctx.resume(), new Promise((r) => { setTimeout(r, 800); })]);
    return this.ctx;
  }
  setSong(song) {
    const pos = this.playing ? this.position() : this.tick;
    this.song = song;
    this.C = compile(song);
    this.tick = Math.min(pos, this.C.total);
    this.mix?.set(song);
    if (this.playing) this.anchor(this.tick, true);
  }
  mixNow(song) { this.mix?.set(song); }
  range() { const l = this.loop; return l && l.b <= this.C.total && l.a < l.b ? l : l ? { a: 0, b: this.C.total } : null; }

  // base: Zeitpunkt der Audiouhr, an dem Sekunde 0 des Liedes läge
  anchor(tick, keep) {
    const now = this.ctx.currentTime + (keep ? 0 : 0.08), done = keep ? Math.max(this.until ?? 0, now) : now;
    this.segs = [{ from: -Infinity, base: now - this.C.toSec(tick) }];
    this.until = done;
    this.cursor = keep ? this.C.toSec(tick) + (done - now) : this.C.toSec(tick);
  }
  async play(tick = this.tick) {
    await this.wake();
    const r = this.range();
    if (r && (tick < r.a || tick >= r.b)) tick = r.a;
    if (tick >= this.C.total - 1) tick = r ? r.a : 0;
    this.stopVoices();
    this.mix.set(this.song, true);
    this.playing = true;
    this.finish = null;
    this.anchor(tick);
    this.pump();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.pump(), 40);
  }
  position() {
    if (!this.playing) return this.tick;
    const t = this.ctx.currentTime;
    let s = this.segs[0];
    for (const x of this.segs) if (x.from <= t) s = x;
    return Math.max(0, Math.min(this.C.total, this.C.toTick(Math.max(0, t - s.base))));
  }
  pump() {
    const { ctx, C } = this, now = ctx.currentTime, ahead = document.hidden ? 1.6 : 0.22, r = this.range(), endSec = C.toSec(r ? r.b : C.total);
    if (this.finish) { if (now >= this.finish) { this.pause(); this.tick = 0; this.onend(); } return; }
    let base = this.segs[this.segs.length - 1].base;
    for (let guard = 0; guard < 50 && base + this.cursor < now + ahead; guard++) {
      const to = Math.min(endSec, now + ahead - base);
      this.schedule(this.cursor, to, base);
      this.cursor = to;
      this.until = base + to;
      if (to < endSec) break;
      if (!r) { this.finish = base + endSec + 0.25; break; }
      const a = C.toSec(r.a); // Schleife: nahtlos an den Anfang
      base = base + endSec - a;
      this.segs.push({ from: base + a, base });
      if (this.segs.length > 6) this.segs.splice(1, 1);
      this.cursor = a;
    }
    for (const v of this.live) if (v.end < now) this.live.delete(v);
  }
  schedule(a, b, base) {
    const { C, ctx, mix, song } = this, inst = {};
    for (const p of song.parts) inst[p.id] = p.inst;
    for (const n of C.notes) {
      const s = C.toSec(n.t);
      if (s < a - 1e-6) continue;
      if (s >= b - 1e-6) break;
      const v = voice(ctx, mix.chan(n.part), inst[n.part], n.midi, Math.max(ctx.currentTime, base + s), (C.toSec(n.t + n.dur) - s) * 0.97, n.vel);
      if (v) this.live.add(v);
    }
    if (this.metro) for (const x of C.beats) { const s = C.toSec(x.t); if (s >= a - 1e-6 && s < b - 1e-6) this.live.add(click(ctx, mix.out, base + s, x.strong)); }
  }
  stopVoices() { for (const v of this.live) v.kill(); this.live.clear(); }
  pause() {
    if (!this.playing) return;
    this.tick = this.position();
    this.playing = false;
    clearInterval(this.timer);
    this.stopVoices();
  }
  stop() { this.pause(); this.tick = 0; }
  seek(tick) { this.tick = Math.max(0, Math.min(this.C.total, tick)); if (this.playing) this.play(this.tick); }

  // Einzelnen Ton anspielen (Klaviatur, Noteneingabe)
  async note(part, midi, dur = 0.5) {
    await this.wake();
    this.mix.set(this.song);
    await loadInstrument(part.inst);
    return voice(this.ctx, this.mix.chan(part.id), part.inst, midi, this.ctx.currentTime, dur, 0.85);
  }
}

// ---------- WAV ----------
export async function songWav(song, progress = () => {}) {
  await loadFor(song);
  const C = compile(song), rate = 44100, length = Math.ceil((C.seconds + 2.2) * rate);
  const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, length, rate), mix = mixer(ctx);
  mix.set(song, true);
  const inst = Object.fromEntries(song.parts.map((p) => [p.id, p.inst]));
  for (const n of C.notes) { const s = C.toSec(n.t); voice(ctx, mix.chan(n.part), inst[n.part], n.midi, s + 0.05, (C.toSec(n.t + n.dur) - s) * 0.97, n.vel); }
  const tick = setInterval(() => progress(Math.min(0.99, ctx.currentTime / (length / rate))), 200);
  const buf = await new Promise((ok, no) => { ctx.oncomplete = (e) => ok(e.renderedBuffer); ctx.startRendering()?.catch?.(no); });
  clearInterval(tick);
  return encodeWav(buf);
}
function encodeWav(buf) {
  const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length, out = new ArrayBuffer(44 + n * 4), v = new DataView(out);
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const k = peak > 0.97 ? 0.97 / peak : 1, str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
  const s = new Int16Array(out, 44);
  for (let i = 0; i < n; i++) { s[i * 2] = L[i] * k * 32767; s[i * 2 + 1] = R[i] * k * 32767; }
  return new Blob([out], { type: 'audio/wav' });
}
