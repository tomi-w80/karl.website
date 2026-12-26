// Zeichenbefehle aus layout.js als SVG ausgeben.
import G from './glyphs.js';

const r = (n) => Math.round(n * 1000) / 1000;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const defs = () => `<svg width="0" height="0" class="defs" aria-hidden="true"><defs>${Object.entries(G).map(([k, g]) => `<path id="n-${k}" d="${g.d}"/>`).join('')}</defs></svg>`;

export function arcPath([, x1, y1, a, b, c, d, x2, y2, t]) {
  const s = b < y1 ? -1 : 1;
  return `M${r(x1)} ${r(y1)}C${r(a)} ${r(b)} ${r(c)} ${r(d)} ${r(x2)} ${r(y2)}C${r(c)} ${r(d - s * t)} ${r(a)} ${r(b - s * t)} ${r(x1)} ${r(y1)}Z`;
}
function one(d) {
  switch (d[0]) {
    case 'g': {
      const t = d[4] === 1 && !d[5] ? `x="${r(d[2])}" y="${r(d[3])}"` : `transform="translate(${r(d[2])} ${r(d[3])}) scale(${r(d[4] * (d[5] || 1))} ${r(d[4])})"`;
      return `<use href="#n-${d[1]}" ${t}/>`;
    }
    case 'l': return `<path class="l" d="M${r(d[1])} ${r(d[2])}L${r(d[3])} ${r(d[4])}" stroke-width="${d[5]}"/>`;
    case 'p': return `<path d="M${d[1].map(r).join(' ')}Z"/>`;
    case 'c': return `<path d="${arcPath(d)}"/>`;
    case 't': return `<text x="${r(d[2])}" y="${r(d[3])}" font-size="${d[4]}" text-anchor="${d[5]}" class="${d[6]}">${esc(d[1])}</text>`;
  }
  return '';
}
export const cmds = (list) => list.map(one).join('');

// Kleines Notenzeichen für Schaltflächen
export function icon(list, [x0, y0, x1, y1], cls = 'nico') {
  return `<svg class="${cls}" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" aria-hidden="true">${cmds(list)}</svg>`;
}

export function systemSvg(S, scale) {
  const w = Math.max(S.width + 1, 1), h = S.h;
  const groups = S.groups.map((g) => `<g class="ev${g.ghost ? ' ghost' : ''}" data-id="${g.ids.join(' ')}">${cmds(g.c)}</g>`).join('');
  return `<svg class="sys" width="${r(w * scale)}" height="${r(h * scale)}" viewBox="0 0 ${r(w)} ${r(h)}"><g class="still">${cmds(S.still)}</g>${groups}</svg>`;
}
