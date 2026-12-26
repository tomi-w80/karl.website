// Notenblatt als PDF: echte Vektorgrafik, ohne fremde Bibliothek.
import G from './glyphs.js';
import { layout } from './layout.js';
import { allStaves } from './model.js';

const W = 595.28, H = 841.89, MX = 40, TOP = 44, BOT = 46;
const n = (v) => (Math.round(v * 100) / 100).toString();

// Text in die PDF-Standardkodierung (WinAnsi) bringen
const EXTRA = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, 'Š': 138, 'š': 154, 'Ž': 142, 'ž': 158, 'Œ': 140, 'œ': 156, 'Ÿ': 159 };
function enc(s) {
  let out = '';
  for (let ch of String(s)) {
    let c = EXTRA[ch] || ch.codePointAt(0);
    if (c > 255) { ch = ch.normalize('NFD')[0]; c = ch.codePointAt(0); if (c > 255) { out += '?'; continue; } }
    if (c < 32) continue;
    out += c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : String.fromCharCode(c);
  }
  return out;
}
const TIMES = [250, 333, 408, 500, 500, 833, 778, 180, 333, 333, 500, 564, 250, 333, 250, 278, 500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 278, 278, 564, 564, 564, 444, 921, 722, 667, 667, 722, 611, 556, 722, 722, 333, 389, 722, 611, 889, 722, 722, 556, 722, 667, 556, 611, 722, 722, 944, 722, 722, 611, 333, 278, 333, 469, 500, 333, 444, 500, 444, 500, 444, 333, 500, 500, 278, 278, 500, 278, 778, 500, 500, 500, 500, 333, 389, 278, 500, 500, 722, 500, 500, 444];
const width = (s, size) => [...String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')].reduce((a, c) => a + (TIMES[c.charCodeAt(0) - 32] || 500), 0) * size / 1000;

function glyphPath(name, x, y, sx, sy) {
  let out = '';
  for (const m of G[name].d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const v = m[2].trim() ? m[2].trim().split(/[\s,]+/).map(Number) : [];
    const p = v.map((q, i) => n(i % 2 ? y - q * sy : x + q * sx)).join(' ');
    out += m[1] === 'Z' ? 'h ' : p + { M: ' m ', L: ' l ', C: ' c ' }[m[1]];
  }
  return out + 'f\n';
}

export function songPdf(song) {
  const staves = allStaves(song).length;
  let sp = staves > 12 ? 3.2 : staves > 8 ? 3.7 : staves > 4 ? 4.3 : 4.9;
  const L = (s) => layout(song, { width: (W - 2 * MX) / s, min: 9, fill: false });
  let lay = L(sp);
  const tallest = () => Math.max(...lay.systems.map((s) => (s.h + (s.name ? 3.4 : 0)) * sp));
  for (let i = 0; i < 12 && tallest() > H - TOP - BOT - 80; i++) { sp *= 0.9; lay = L(sp); }

  const pages = [];
  let c = '', y = TOP;
  const text = (s, x, yy, size, font = 'F1', anchor = 'start') => {
    const w = width(s, size) * (font === 'F2' ? 1.06 : 1);
    const xx = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
    c += `BT /${font} ${n(size)} Tf ${n(xx)} ${n(H - yy)} Td (${enc(s)}) Tj ET\n`;
  };
  const flush = () => { pages.push(c); c = ''; y = TOP; };
  // Kopf
  y += 20;
  let ts = 25;
  while (width(song.title, ts) * 1.06 > W - 2 * MX && ts > 9) ts--;
  text(song.title, W / 2, y, ts, 'F2', 'middle');
  y += 22;
  if (song.composer) text(song.composer, W - MX, y, 11, 'F1', 'end');
  y += 16;
  for (const S of lay.systems) {
    const pre = S.name || S.tempo ? 15 : 0, h = S.h * sp;
    if (y + pre + h > H - BOT && y > TOP + 5) flush();
    if (pre) {
      let x = MX + S.left * sp;
      if (S.name) { text(S.name, x, y + 10, 11.5, 'F2'); x += width(S.name, 11.5) * 1.1 + 12; }
      if (S.tempo) { c += glyphPath('metQuarter', x, H - (y + 10), 3.4, 3.4); text(`= ${Math.round(S.tempo)}`, x + 7, y + 10, 10.5); }
      y += pre;
    }
    const X = (v) => MX + v * sp, Y = (v) => H - (y + v * sp);
    const draw = (d) => {
      switch (d[0]) {
        case 'g': c += glyphPath(d[1], X(d[2]), Y(d[3]), sp * d[4] * (d[5] || 1), sp * d[4]); break;
        case 'l': c += `${n(d[5] * sp)} w ${n(X(d[1]))} ${n(Y(d[2]))} m ${n(X(d[3]))} ${n(Y(d[4]))} l S\n`; break;
        case 'p': c += d[1].reduce((s, v, i, a) => (i % 2 ? s : s + `${n(X(v))} ${n(Y(a[i + 1]))} ${i ? 'l' : 'm'} `), '') + 'h f\n'; break;
        case 'c': {
          const [, x1, y1, a, b, e, f, x2, y2, t] = d, s = b < y1 ? -1 : 1;
          c += `${n(X(x1))} ${n(Y(y1))} m ${n(X(a))} ${n(Y(b))} ${n(X(e))} ${n(Y(f))} ${n(X(x2))} ${n(Y(y2))} c ${n(X(e))} ${n(Y(f - s * t))} ${n(X(a))} ${n(Y(b - s * t))} ${n(X(x1))} ${n(Y(y1))} c f\n`;
          break;
        }
        case 't': text(d[1], X(d[2]), y + d[3] * sp, d[4] * sp * 1.25, 'F1', d[5]); break;
      }
    };
    S.still.forEach(draw);
    S.groups.forEach((g) => g.c.forEach(draw));
    y += h + 5;
  }
  flush();
  pages.forEach((p, i) => { c = ''; text(`${i + 1} / ${pages.length}`, W / 2, H - 22, 9, 'F1', 'middle'); pages[i] = p + c; });

  // Datei zusammensetzen
  const obj = [];
  const font = (f) => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`;
  obj[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  obj[2] = `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`;
  obj[3] = font('Times-Roman');
  obj[4] = font('Times-Bold');
  obj[5] = `<< /Title (${enc(song.title)}) /Author (${enc(song.composer || '')}) /Creator (Karls Notenatelier) >>`;
  pages.forEach((p, i) => {
    obj[6 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`;
    obj[7 + i * 2] = `<< /Length ${p.length} >>\nstream\n${p}endstream`;
  });
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const off = [];
  for (let i = 1; i < obj.length; i++) { off[i] = out.length; out += `${i} 0 obj\n${obj[i]}\nendobj\n`; }
  const xref = out.length;
  out += `xref\n0 ${obj.length}\n0000000000 65535 f \n${off.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${obj.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
  return new Blob([bytes], { type: 'application/pdf' });
}
