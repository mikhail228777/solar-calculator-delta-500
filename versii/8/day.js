import { snapshot } from './house-profile.js?v=1';

const life = document.getElementById('day');
const $ = id => document.getElementById(id);
const q = s => life.querySelector(s);
const { gsap, ScrollTrigger } = window;

const kw = n => (n / 10).toFixed(1).replace('.', ',') + ' кВт';
const beats = [...life.querySelectorAll('.beat')];
const steps = [...life.querySelectorAll('.life-steps button')];
const modules = [...life.querySelectorAll('.life-array i')];
// Column edges of the array in plot-day.webp: x at the top edge and x at the bottom edge, 2720 px wide.
const cols = [[1384, 1222], [1453, 1293], [1521, 1361], [1596, 1432], [1673, 1509], [1755, 1592], [1843, 1682], [1948, 1790]];
const point = (x, y) => `${((x - 1200) / 7.6).toFixed(2)}% ${((y - 530) / 2.7).toFixed(2)}%`;
modules.forEach((m, i) => {
  const [a, b] = [cols[i], cols[i + 1]];
  const y = (x, down) => down ? 700 + (x - 1228) * .152 : 549 + (x - 1390) * .076;
  m.style.clipPath = `polygon(${point(a[0], y(a[0]))},${point(b[0], y(b[0]))},${point(b[1], y(b[1], 1))},${point(a[1], y(a[1], 1))})`;
});
// The moment each button shows, in hundredths of the scene.
const stops = [17, 33, 54, 76, 100];
const state = { hour: 7, seated: 0, cut: 0 };
const put = (id, text) => { const e = $(id); if (e.textContent !== text) e.textContent = text; };

function board() {
  const hour = Math.round(state.hour) % 24;
  const cut = state.cut > .5;
  const seated = state.seated;
  const real = snapshot(hour, cut);
  // Until the last panel is on the roof the house lives on the grid alone.
  const now = seated < 1 ? { ...real, pv: 0, bat: 0, charging: false, grid: real.load } : real;
  put('life-time', String(hour).padStart(2, '0') + ':00');
  put('life-pv', kw(now.pv));
  put('life-load', kw(now.load));
  put('life-bat-name', now.charging ? 'В батарею' : 'Из батареи');
  put('life-bat', kw(now.bat));
  put('life-grid', cut ? 'отключена' : kw(now.grid));
  $('life-grid').parentElement.classList.toggle('off', cut);
}
function mark(time) {
  const at = time < 20 ? 0 : time < 40 ? 1 : time < 68 ? 2 : time < 87 ? 3 : 4;
  steps.forEach((b, i) => b.setAttribute('aria-pressed', String(i === at)));
}
// The result comes from the savings block, so the sum has one source.
function sum() {
  put('life-sum', $('fact-saving')?.textContent.trim() || $('saved-year').textContent.trim());
  put('life-bill', ($('bill-before').textContent.trim() || '3 500 ₽'));
}
sum();
new MutationObserver(sum).observe($('saved-year'), { childList: true, characterData: true, subtree: true });

if (gsap && ScrollTrigger) {
  gsap.registerPlugin(ScrollTrigger);
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' }, onUpdate() { board(); mark(tl.time()); } });
  const swap = (i, out, into) => tl
    .to(beats[i], { autoAlpha: 0, y: -26, duration: 2, ease: 'power2.in' }, out)
    .fromTo(beats[i + 1], { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 3, ease: 'power3.out' }, into);

  // Columns of modules settle on the slope from left to right; then the full photograph takes over with its shadows.
  modules.forEach((m, i) => tl.fromTo(m, { yPercent: -34, xPercent: 5, opacity: 0 },
    { yPercent: 0, xPercent: 0, opacity: 1, duration: 4, ease: 'power3.out' }, 1 + 10 * (1 - (1 - i / 7) ** 1.4)));
  tl.to('.plot-day', { opacity: 1, duration: 1.5 }, 14)
    .set(state, { seated: 1 }, 15);

  swap(0, 18, 20);
  tl.to(state, { hour: 13, duration: 10 }, 18)
    .fromTo('.life-plot', { scale: 1 }, { scale: 1.06, duration: 42 }, 18);

  tl.to('.plot-night', { opacity: 1, duration: 10 }, 39)
    .to(state, { hour: 20, duration: 10 }, 39);
  swap(1, 40, 43);

  // From the plot to the street, then the street goes dark.
  tl.to('.life-town', { opacity: 1, duration: 6 }, 59)
    .fromTo('.life-town img', { scale: 1.12 }, { scale: 1, duration: 22, ease: 'power1.out' }, 59)
    .to(state, { hour: 22, duration: 8 }, 60)
    .to(['.town-dark', '.town-dim'], { opacity: 1, duration: 1.4 }, 70)
    .to(state, { cut: 1, duration: .2 }, 70);
  swap(2, 58, 67);

  tl.set(state, { cut: 0 }, 86)
    .to(state, { hour: 31, duration: 9 }, 84)
    .set('.plot-night', { opacity: 0 }, 84)
    .to('.life-town', { opacity: 0, duration: 7 }, 84)
    .fromTo('.life-plot', { scale: 1.06 }, { scale: 1, duration: 12, ease: 'power2.out', immediateRender: false }, 84);
  swap(3, 83, 88);
  tl.to({}, { duration: 5 }, 95);

  const media = gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)', () => {
    life.classList.add('held');
    const bar = () => parseFloat(getComputedStyle(life).getPropertyValue('--bar'));
    const scene = ScrollTrigger.create({
      trigger: life, animation: tl, scrub: .5, invalidateOnRefresh: false,
      start: () => 'top ' + bar(), end: () => '+=' + (life.offsetHeight - q('.life-stage').offsetHeight)
    });
    const go = steps.map((b, i) => () => scrollTo({ top: scene.start + (scene.end - scene.start) * stops[i] / tl.duration(), behavior: 'smooth' }));
    steps.forEach((b, i) => b.addEventListener('click', go[i]));
    // The page order changes with the audience, so the scene has to find itself again.
    const again = new MutationObserver(() => requestAnimationFrame(() => ScrollTrigger.refresh()));
    again.observe(document.body, { attributes: true, attributeFilter: ['data-mode'] });
    return () => {
      life.classList.remove('held');
      again.disconnect();
      steps.forEach((b, i) => b.removeEventListener('click', go[i]));
    };
  });
  media.add('(prefers-reduced-motion: reduce)', () => {
    const show = steps.map((b, i) => () => tl.time(stops[i]));
    steps.forEach((b, i) => b.addEventListener('click', show[i]));
    tl.time(stops[0]);
    return () => steps.forEach((b, i) => b.removeEventListener('click', show[i]));
  });
} else {
  state.seated = 1;
  q('.plot-day').style.opacity = 1;
  q('.life-steps').hidden = true;
}
board();
mark(0);
