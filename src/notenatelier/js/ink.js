// Handschrift: gezeichnete Striche in ein kleines Bild umrechnen und von einem
// neuronalen Netz einordnen lassen. Läuft vollständig auf dem Gerät, ohne Server.
// Ein Strich ist ein Array von Punkten [x, y].

export const SIZE = 40;
const PAD = 4;

export const CLASSES = [
  'whole', 'half', 'quarter', 'eighth', 'sixteenth', 'thirtysecond',
  'restWH', 'restQ', 'rest8', 'rest16', 'rest32',
  'sharp', 'flat', 'natural', 'dsharp', 'barline', 'dot',
  'clefG', 'clefF', 'clefC',
  't2/4', 't3/4', 't4/4', 't3/8', 't6/8', 't9/8', 't12/8', 't2/2', 'tC', 'tCut',
  'head', 'garbage',
];

export function bbox(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const p of s) {
    if (p[0] < x0) x0 = p[0];
    if (p[0] > x1) x1 = p[0];
    if (p[1] < y0) y0 = p[1];
    if (p[1] > y1) y1 = p[1];
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

// Striche mittig in ein 40×40-Bild zeichnen, Seitenverhältnis bleibt erhalten.
export function raster(strokes) {
  const out = new Float32Array(SIZE * SIZE);
  const b = bbox(strokes);
  const k = (SIZE - 2 * PAD) / Math.max(b.w, b.h, 1e-6);
  const ox = SIZE / 2 - b.cx * k, oy = SIZE / 2 - b.cy * k, r = 0.8;
  for (const s of strokes) {
    for (let i = 0; i < s.length; i++) {
      const q = s[i], p = s[Math.max(0, i - 1)];
      const ax = p[0] * k + ox, ay = p[1] * k + oy, bx = q[0] * k + ox, by = q[1] * k + oy;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const xa = Math.max(0, Math.floor(Math.min(ax, bx) - 2)), xb = Math.min(SIZE - 1, Math.ceil(Math.max(ax, bx) + 2));
      const ya = Math.max(0, Math.floor(Math.min(ay, by) - 2)), yb = Math.min(SIZE - 1, Math.ceil(Math.max(ay, by) + 2));
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
        const px = x + 0.5 - ax, py = y + 0.5 - ay;
        const t = l2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0;
        const ex = px - t * dx, ey = py - t * dy;
        const v = Math.min(1, r + 0.5 - Math.sqrt(ex * ex + ey * ey));
        if (v > out[y * SIZE + x]) out[y * SIZE + x] = v;
      }
    }
  }
  return out;
}

// ---------- Netz: 3 × (Faltung 3×3, ReLU, Max-Pooling), dann zwei dichte Schichten ----------
let NET = null;
export const hasNet = () => !!NET;

export function loadNet(def) {
  const bin = atob(def.data), bytes = new Int8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = (bin.charCodeAt(i) << 24) >> 24;
  let off = 0;
  const take = (n, scale) => {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = bytes[off + i] * scale;
    off += n;
    return a;
  };
  NET = def.layers.map((l) => ({ ...l, w: take(l.nw, l.sw), b: Float32Array.from(l.b) }));
}

function conv(inp, n, cin, l) {
  // Kanäle zuletzt: inp[y][x][c]; Gewichte [cout][cin][3][3]
  const { cout, w, b } = l, m = n >> 1, full = new Float32Array(n * n * cout);
  for (let y = 0; y < n; y++) for (let ky = 0; ky < 3; ky++) {
    const yy = y + ky - 1;
    if (yy < 0 || yy >= n) continue;
    for (let x = 0; x < n; x++) for (let kx = 0; kx < 3; kx++) {
      const xx = x + kx - 1;
      if (xx < 0 || xx >= n) continue;
      const ii = (yy * n + xx) * cin, oi = (y * n + x) * cout, kk = ky * 3 + kx;
      for (let c = 0; c < cin; c++) {
        const v = inp[ii + c];
        if (v === 0) continue;
        for (let o = 0, wi = c * 9 + kk; o < cout; o++, wi += cin * 9) full[oi + o] += v * w[wi];
      }
    }
  }
  const out = new Float32Array(m * m * cout);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let o = 0; o < cout; o++) {
    const a = (2 * y * n + 2 * x) * cout + o, c = a + n * cout;
    out[(y * m + x) * cout + o] = Math.max(0, b[o] + Math.max(full[a], full[a + cout], full[c], full[c + cout]));
  }
  return out;
}

function dense(inp, l) {
  const out = Float32Array.from(l.b), { nin, nout, w } = l;
  for (let o = 0; o < nout; o++) {
    let s = 0;
    for (let i = 0; i < nin; i++) s += inp[i] * w[o * nin + i];
    out[o] += s;
  }
  return out;
}

export function classify(strokes) {
  let x = raster(strokes), n = SIZE, c = 1;
  for (const l of NET) {
    if (l.t === 'c') { x = conv(x, n, c, l); n >>= 1; c = l.cout; } else {
      x = dense(x, l);
      if (l.relu) for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0;
    }
  }
  let mx = -Infinity, sum = 0;
  for (const v of x) if (v > mx) mx = v;
  for (let i = 0; i < x.length; i++) sum += (x[i] = Math.exp(x[i] - mx));
  const p = {};
  CLASSES.forEach((k, i) => { p[k] = x[i] / sum; });
  return p;
}
