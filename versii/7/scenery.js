// Scenery: a warm glow behind dark sections and the scroll entrances.
// Decorative only: everything here is aria-hidden, and with reduced motion the drawing is static and nothing moves.

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const motion = !reduced.matches;

const GLOW = ['quiz-section', 'invest', 'battery', 'final'];

const glowHosts = [];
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

// Entrances: headings, text, cards and list items rise in, a little after one another.
const CANDIDATES = [
  'h2', '.section-head > p', '.lead', '.rate-note', '.rate-source',
  'li', 'figure', 'article', 'details', 'tbody tr', 'thead', 'form', '.chart-card', '.quiz',
  '.offer', '.panel-text', '.panel-art', '.btn', '.faq-head > *'
].join(',');
const SKIP = '.delta, .hero, .header, .footer, .chat-fab, .bottom-bar, .before-after, .night-glow';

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
      const delay = top < 0 ? 0 : Math.min(batch++ * 65, 325);
      element.style.setProperty('--rv-d', `${delay}ms`);
      element.classList.add('shown');
      pending.delete(element);
    }
  }
  for (const section of glowHosts) if (section.getBoundingClientRect().top < limit) section.classList.add('deco-in');
}

let ticking = false;
const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; check(); }); } };
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll);
window.addEventListener('load', check);
// The mode switch shows other sections: let their blocks enter too.
new MutationObserver(onScroll).observe(document.body, { attributes: true, attributeFilter: ['data-mode'] });
check();
// An accordion or a delayed font can move content into view without scrolling.
if ('ResizeObserver' in window) new ResizeObserver(onScroll).observe(document.querySelector('main'));
document.addEventListener('focusin', event => {
  const block = event.target.closest('.rv, .rv-media');
  if (block && pending.delete(block)) block.classList.add('shown');
});
