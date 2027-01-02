// The sun's arcs over Rostov: shared by the landing page and the calculator.
const NS = 'http://www.w3.org/2000/svg';

// Sun paths over Rostov (≈47° N): the sun's arc on 22 June, 22 March and 22 December.
// Heights are proportional to the noon sun: 66°, 43°, 19°.
export const ARCS = [
  { h: 470, label: '22 июня' },
  { h: 330, label: '22 марта' },
  { h: 160, label: '22 декабря' }
];
export const BASE = 500, LEFT = 40, RIGHT = 960, RX = (RIGHT - LEFT) / 2, CX = LEFT + RX;

export function sunPath() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 1000 540');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('sun-path');
  const el = (name, attrs, parent = svg) => {
    const node = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    parent.appendChild(node);
    return node;
  };
  el('line', { x1: 0, y1: BASE, x2: 1000, y2: BASE, class: 'sp-horizon' });
  ARCS.forEach((arc, i) => {
    el('path', { d: `M${LEFT} ${BASE} A${RX} ${arc.h} 0 0 1 ${RIGHT} ${BASE}`, pathLength: 1, class: `sp-arc sp-arc-${i}` });
    const label = el('text', { x: CX, y: BASE - arc.h - 12, class: 'sp-label' });
    label.textContent = arc.label;
  });
  // Hour marks along the summer arc.
  for (let k = 1; k < 16; k++) {
    const t = Math.PI * k / 16;
    el('circle', { cx: (CX - RX * Math.cos(t)).toFixed(1), cy: (BASE - ARCS[0].h * Math.sin(t)).toFixed(1), r: 3, class: 'sp-tick' });
  }
  // The travelled part of today's arc, and the sun itself.
  el('path', { d: `M${LEFT} ${BASE} A${RX} ${ARCS[0].h} 0 0 1 ${RIGHT} ${BASE}`, pathLength: 1, class: 'sp-trail' });
  const sun = el('g', { class: 'sp-sun' });
  el('circle', { r: 30, class: 'sp-halo' }, sun);
  el('circle', { r: 11, class: 'sp-core' }, sun);
  return svg;
}
