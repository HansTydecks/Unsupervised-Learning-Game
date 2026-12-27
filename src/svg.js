// SVG-Grafiken (selbst gezeichnet): Affengesicht, Nest-Marker, Bananenbaum, Kartengitter.

export const NS = 'http://www.w3.org/2000/svg';

export const FAMILIES = [
  { name: 'Kiki', color: '#e8590c', soft: '#ffe8cc' },
  { name: 'Bobo', color: '#1971c2', soft: '#d0ebff' },
  { name: 'Lulu', color: '#9c36b5', soft: '#f3d9fa' },
  { name: 'Rocco', color: '#d6336c', soft: '#ffdeeb' },
];

// Geometrie der Karte im SVG (viewBox-Einheiten)
export const MAP = {
  left: 54,
  top: 16,
  inner: 600,
  right: 16,
  bottom: 40,
};
MAP.width = MAP.left + MAP.inner + MAP.right;
MAP.height = MAP.top + MAP.inner + MAP.bottom;
const SCALE = MAP.inner / 100;

export const toPx = (p) => ({ x: MAP.left + p.x * SCALE, y: MAP.top + (100 - p.y) * SCALE });
export const fromPx = (x, y) => ({ x: (x - MAP.left) / SCALE, y: 100 - (y - MAP.top) / SCALE });

export function el(name, attrs = {}, parent = null) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

const FUR = '#8b5a33';
const FUR_DARK = '#6b4226';
const SKIN = '#f6d2ab';

/** Affengesicht, zentriert um (0,0), Radius ca. 16. */
export function monkeyFace(scale = 1) {
  return `
  <g transform="scale(${scale})">
    <circle cx="-14.5" cy="-1" r="6" fill="${FUR}"/>
    <circle cx="-14.5" cy="-1" r="3.4" fill="${SKIN}"/>
    <circle cx="14.5" cy="-1" r="6" fill="${FUR}"/>
    <circle cx="14.5" cy="-1" r="3.4" fill="${SKIN}"/>
    <circle cx="0" cy="0" r="13.5" fill="${FUR}"/>
    <path d="M-3 -13 Q0 -18 2 -13.5 Q4 -17 6 -12.5" fill="none" stroke="${FUR_DARK}" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="-4.8" cy="-2.6" r="5.4" fill="${SKIN}"/>
    <circle cx="4.8" cy="-2.6" r="5.4" fill="${SKIN}"/>
    <ellipse cx="0" cy="4.2" rx="9.2" ry="6.6" fill="${SKIN}"/>
    <circle cx="-4.4" cy="-2.6" r="2" fill="#2b1a10"/>
    <circle cx="4.4" cy="-2.6" r="2" fill="#2b1a10"/>
    <circle cx="-3.8" cy="-3.3" r="0.7" fill="#fff"/>
    <circle cx="5" cy="-3.3" r="0.7" fill="#fff"/>
    <circle cx="-1.4" cy="2.2" r="0.8" fill="${FUR_DARK}"/>
    <circle cx="1.4" cy="2.2" r="0.8" fill="${FUR_DARK}"/>
    <path d="M-4 5.2 Q0 9 4 5.2" fill="none" stroke="${FUR_DARK}" stroke-width="1.5" stroke-linecap="round"/>
  </g>`;
}

/** Nest-Marker einer Familie: farbiger Kreis mit Affengesicht, darunter ein Nest. */
export function nestMarkup(fam, { label = true, scale = 1.2 } = {}) {
  return `
    <g class="nest-body" transform="scale(${scale})">
    <circle class="hit" r="30" fill="transparent"/>
    <ellipse cx="0" cy="23" rx="19" ry="4.5" fill="rgba(31,51,20,.22)"/>
    <circle class="ring" r="19" fill="${fam.color}" stroke="#fff" stroke-width="3.5"/>
    ${monkeyFace(0.92)}
    <path d="M-17 11 Q0 26 17 11 Q14 21 0 22.5 Q-14 21 -17 11 Z" fill="#a8743f" stroke="#6b4226" stroke-width="1.5"/>
    <path d="M-13 14.5 L-5 19 M-3 15.5 L5 21 M7 14 L13 18 M-10 19 L2 15.5" stroke="#6b4226" stroke-width="1.2" stroke-linecap="round"/>
    ${label ? `<text class="nest-label" y="38" text-anchor="middle">${fam.name}</text>` : ''}
    </g>
  `;
}

/** Bananenstaude, zentriert um (0,0), Höhe ca. 34. */
export function treeMarkup(scale = 1) {
  const leaf = (angle, len, col) =>
    `<g transform="rotate(${angle})"><path d="M0 0 C ${len * 0.35} -6, ${len * 0.8} -6, ${len} 0 C ${len * 0.8} 4.5, ${len * 0.35} 4.5, 0 0 Z" fill="${col}" stroke="#1f6b31" stroke-width="1"/><path d="M1 0 L${len - 2} 0" stroke="#1f6b31" stroke-width="0.8" opacity=".6"/></g>`;
  return `
  <g transform="scale(${scale})">
    <ellipse cx="0" cy="17" rx="9" ry="2.6" fill="rgba(31,51,20,.25)"/>
    <path d="M-2.2 17 C -2 9, -1.5 2, -0.8 -5 L 1.6 -5 C 1.8 2, 2.4 9, 2.6 17 Z" fill="#8b5a33"/>
    <path d="M-1.8 12 L2.2 10.5 M-1.5 6 L2 4.8 M-1.2 0.5 L1.8 -0.5" stroke="#6b4226" stroke-width="0.9"/>
    <g transform="translate(0.4 -6)">
      ${leaf(-168, 17, '#40a94f')}
      ${leaf(-128, 18, '#37a046')}
      ${leaf(-90, 15, '#4cb85a')}
      ${leaf(-52, 18, '#37a046')}
      ${leaf(-12, 17, '#40a94f')}
    </g>
    <g transform="translate(3.6 -2)">
      <path d="M-1 0 C 0 6, 4 8, 7 6.5 C 4 5.8, 1.5 3.5, 1.2 -0.3 Z" fill="#f5c518" stroke="#a37b00" stroke-width="0.8"/>
      <path d="M-2.2 1 C -2 7.5, 1 10.5, 4.5 10 C 1.8 8.6, 0 5.5, 0 0.8 Z" fill="#f7d23e" stroke="#a37b00" stroke-width="0.8"/>
      <path d="M-3.2 1.4 C -4 7.5, -2.5 11, 0.5 12 C -1.3 9.5, -1.6 6, -1.2 1.2 Z" fill="#f5c518" stroke="#a37b00" stroke-width="0.8"/>
      <circle cx="-1" cy="-0.4" r="1.4" fill="#6b4226"/>
    </g>
  </g>`;
}

/** Gitter mit Achsen und Beschriftung als SVG-Markup. */
export function gridMarkup(id = "m") {
  const { left, top, inner } = MAP;
  let s = `<defs>
    <radialGradient id="${id}-bg" cx="50%" cy="45%" r="75%">
      <stop offset="0%" stop-color="#f1f8e6"/>
      <stop offset="100%" stop-color="#dcedc8"/>
    </radialGradient>
  </defs>`;
  s += `<rect x="${left}" y="${top}" width="${inner}" height="${inner}" rx="14" fill="url(#${id}-bg)" stroke="#9cc58a" stroke-width="2"/>`;
  for (let v = 10; v < 100; v += 10) {
    const x = left + v * SCALE;
    const y = top + (100 - v) * SCALE;
    const strong = v === 50 ? ' strong' : '';
    s += `<line class="grid${strong}" x1="${x}" y1="${top}" x2="${x}" y2="${top + inner}"/>`;
    s += `<line class="grid${strong}" x1="${left}" y1="${y}" x2="${left + inner}" y2="${y}"/>`;
  }
  for (let v = 0; v <= 100; v += 10) {
    const x = left + v * SCALE;
    const y = top + (100 - v) * SCALE;
    s += `<text class="axis-num" x="${x}" y="${top + inner + 18}" text-anchor="middle">${v}</text>`;
    s += `<text class="axis-num" x="${left - 8}" y="${y + 4}" text-anchor="end">${v}</text>`;
  }
  s += `<text class="axis-title" x="${left + inner - 4}" y="${top + inner + 35}" text-anchor="end">x →</text>`;
  const midY = top + inner / 2 - 30;
  s += `<text class="axis-title" x="14" y="${midY - 4}" text-anchor="middle">↑</text>`;
  s += `<text class="axis-title" x="14" y="${midY + 14}" text-anchor="middle">y</text>`;
  return s;
}

export function starSvg(filled) {
  return `<svg class="star ${filled ? 'on' : 'off'}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5 6.1 20.6l1.2-6.5L2.5 9.5l6.6-.9z" stroke-linejoin="round"/></svg>`;
}

/** Kleines eigenständiges SVG mit einem Affengesicht (für Buttons, Legende). */
export function monkeyBadge(fam, size = 36) {
  return `<svg class="badge" width="${size}" height="${size}" viewBox="-21 -21 42 42" aria-hidden="true"><circle r="19" fill="${fam.color}" stroke="#fff" stroke-width="3"/>${monkeyFace(0.92)}</svg>`;
}

export function treeBadge(size = 40) {
  return `<svg class="tree-badge" width="${size}" height="${size}" viewBox="-20 -22 40 42" aria-hidden="true">${treeMarkup(1)}</svg>`;
}
