// Scenery: the sun-path drawing behind sections and the scroll entrances.
// Decorative only: everything here is aria-hidden, and with reduced motion the drawing is static and nothing moves.

const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const NS = 'http://www.w3.org/2000/svg';

// Sun paths over Rostov (≈47° N): the sun's arc on 22 June, 22 March and 22 December.
// Heights are proportional to the noon sun: 66°, 43°, 19°.
const ARCS = [
  { h: 470, label: '22 июня' },
  { h: 330, label: '22 марта' },
  { h: 160, label: '22 декабря' }
];
const BASE = 500, LEFT = 40, RIGHT = 960, RX = (RIGHT - LEFT) / 2, CX = LEFT + RX;

function sunPath() {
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

// Where the drawing sits in each section. Light grounds get the line drawing, dark grounds a warm glow too.
const PLACES = {
  compare: 'top-right', prices: 'top-right', faq: 'bottom-left', invest: 'top-right'
};
const GLOW = ['quiz-section', 'invest', 'battery', 'final'];

const hosts = [];
const glowHosts = [];
for (const [name, place] of Object.entries(PLACES)) {
  const section = document.querySelector(`section.${name}`);
  if (!section) continue;
  section.classList.add('deco-host');
  const svg = sunPath();
  svg.dataset.place = place;
  section.prepend(svg);
  hosts.push({ section, svg, sun: svg.querySelector('.sp-sun'), trail: svg.querySelector('.sp-trail'), last: -1 });
}
GLOW.forEach(name => {
  const section = document.querySelector(`section.${name}`);
  if (!section) return;
  section.classList.add('deco-host');
  const glow = document.createElement('div');
  glow.className = 'night-glow';
  glow.setAttribute('aria-hidden', 'true');
  section.prepend(glow);
  glowHosts.push(section);
});

// Quiz: a top view of a hip roof, drawn in thin lines. Each answer lays one more row of modules on the south slope.
function quizPlan(box) {
  const W = 600, H = 250, L = 30, R = 570, T = 24, B = 226, RL = 190, RR = 410, RY = 118;
  const parts = [
    `<rect class="qp-line" x="${L}" y="${T}" width="${R - L}" height="${B - T}" rx="2"/>`,
    `<path class="qp-line" d="M${L} ${T}L${RL} ${RY}L${L} ${B}M${R} ${T}L${RR} ${RY}L${R} ${B}M${RL} ${RY}H${RR}"/>`,
    `<path class="qp-dim" d="M${L} ${B + 14}H${R}M${L} ${B + 9}v10M${R} ${B + 9}v10"/>`,
    `<circle class="qp-dot" cx="${L}" cy="${B}" r="5"/>`
  ];
  const rows = [];
  const mw = 26, mh = 22, gap = 3;
  for (let r = 0; r < 4; r++) {
    const y = RY + 8 + r * (mh + gap);
    // The slope widens towards the eaves: the row may start where the hip line allows.
    const inset = (B - y) * (RL - L) / (B - RY) + 8;
    const left = L + inset, right = R - inset;
    const count = Math.floor((right - left + gap) / (mw + gap));
    const start = (L + R) / 2 - (count * (mw + gap) - gap) / 2;
    let cells = '';
    for (let i = 0; i < count; i++) cells += `<rect x="${(start + i * (mw + gap)).toFixed(1)}" y="${y}" width="${mw}" height="${mh}" rx="1.5"/>`;
    rows.push(`<g class="qp-row" style="--i:${r}">${cells}</g>`);
  }
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H + 20}" focusable="false">${parts.join('')}${rows.join('')}</svg>
    <p class="qp-caption">Ваша станция собирается по мере ответов</p>`;
}
const plan = document.getElementById('quiz-plan');
if (plan) quizPlan(plan);

// Prices: a corner of a Delta module — aluminium frame, glass, half-cut cells — tilted and running off the right edge.
function panelArt(box) {
  const cw = 74, ch = 74, gap = 5, frame = 18, ox = 24, oy = 24;
  let cells = '';
  for (let r = 0; r < 9; r++) for (let c = 0; c < 12; c++) {
    const x = ox + frame + 6 + c * (cw + gap), y = oy + frame + 6 + r * (ch + gap);
    cells += `<rect class="pa-cell" x="${x}" y="${y}" width="${cw}" height="${ch}" rx="3"/>`;
    for (let k = 1; k < 5; k++) cells += `<line class="pa-bus" x1="${(x + k * cw / 5).toFixed(1)}" y1="${y}" x2="${(x + k * cw / 5).toFixed(1)}" y2="${y + ch}"/>`;
  }
  box.innerHTML = `<svg viewBox="0 0 900 640" preserveAspectRatio="xMinYMin slice" focusable="false">
    <defs>
      <linearGradient id="pa-al" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F1F3F4"/><stop offset=".45" stop-color="#B9C0C6"/><stop offset="1" stop-color="#868F97"/></linearGradient>
      <linearGradient id="pa-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1B2633"/><stop offset="1" stop-color="#0C121A"/></linearGradient>
      <linearGradient id="pa-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset=".25" stop-color="#fff" stop-opacity="0"/><stop offset=".38" stop-color="#fff" stop-opacity=".10"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
    </defs>
    <rect x="${ox}" y="${oy}" width="1100" height="900" rx="10" fill="url(#pa-al)"/>
    <rect x="${ox + frame}" y="${oy + frame}" width="1100" height="900" rx="3" fill="#D5DBE0"/>
    ${cells}
    <rect x="${ox + frame}" y="${oy + frame}" width="1100" height="900" fill="url(#pa-sheen)"/>
  </svg>`;
}
const art = document.querySelector('.panel-art');
if (art) panelArt(art);

// The sun walks its summer arc while the section passes through the screen: sunrise as it enters, sunset as it leaves.
function placeSun(host, progress) {
  const p = Math.min(1, Math.max(0, progress));
  if (Math.abs(p - host.last) < 0.002) return;
  host.last = p;
  const t = Math.PI * (0.06 + p * 0.88);
  const x = CX - RX * Math.cos(t), y = BASE - ARCS[0].h * Math.sin(t);
  host.sun.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
  host.trail.style.strokeDasharray = `${(0.06 + p * 0.88).toFixed(3)} 1`;
}
hosts.forEach(host => placeSun(host, motion ? 0 : 0.5));

// Entrances: headings, text, cards and list items rise in, a little after one another.
const CANDIDATES = [
  'h2', '.section-head > p', '.lead', '.rate-note', '.rate-source',
  'li', 'figure', 'article', 'details', 'tbody tr', 'thead', 'form', '.chart-card', '.quiz',
  '.offer', '.panel-text', '.panel-art', '.quiz-plan', '.btn', '.faq-head > *'
].join(',');
const SKIP = '.hero, .header, .footer, .chat-fab, .bottom-bar, .before-after, .sun-path, .night-glow';

const entering = [];
if (motion) {
  const taken = new Set();
  document.querySelectorAll('main section').forEach(section => {
    if (section.matches(SKIP)) return;
    section.querySelectorAll(CANDIDATES).forEach(element => {
      if (element.closest(SKIP)) return;
      for (let parent = element.parentElement; parent && parent !== section; parent = parent.parentElement) {
        if (taken.has(parent)) return; // the whole block already rises as one
      }
      taken.add(element);
      element.classList.add(element.matches('figure') || element.querySelector(':scope > img, :scope > picture') ? 'rv-media' : 'rv');
      entering.push(element);
    });
  });
}

let pending = new Set(entering);
function check() {
  const limit = innerHeight * 0.92;
  let batch = 0;
  if (pending.size) {
    const ready = [];
    for (const element of pending) {
      const box = element.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) continue; // hidden by the other mode
      if (box.top < limit) ready.push([box.top, box.left, element]);
    }
    ready.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [top, , element] of ready) {
      // Already above the screen (a jump by link): show it without a show.
      const delay = top < -40 ? 0 : Math.min(batch++ * 70, 490);
      element.style.setProperty('--rv-d', `${delay}ms`);
      element.classList.add('shown');
      pending.delete(element);
    }
  }
  for (const section of glowHosts) if (section.getBoundingClientRect().top < limit) section.classList.add('deco-in');
  for (const host of hosts) {
    const box = host.section.getBoundingClientRect();
    if (box.top < limit && !host.section.classList.contains('deco-in')) host.section.classList.add('deco-in');
    if (motion && box.bottom > 0 && box.top < innerHeight) placeSun(host, (innerHeight - box.top) / (innerHeight + box.height));
  }
}

let ticking = false;
const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; check(); }); } };
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll);
window.addEventListener('load', check);
// The mode switch shows other sections: let their blocks enter too.
new MutationObserver(onScroll).observe(document.body, { attributes: true, attributeFilter: ['data-mode'] });
check();
// Safety net: nothing may stay invisible if a scroll event never arrives.
setTimeout(() => { pending.forEach(element => { if (element.getBoundingClientRect().top < innerHeight) element.classList.add('shown'); }); }, 2500);
