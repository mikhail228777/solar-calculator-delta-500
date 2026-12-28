import { drawArray } from './hero-array.js?v=2';
import { snapshot } from './house-profile.js?v=1';

const life = document.getElementById('day');
const $ = id => document.getElementById(id);
const q = s => life.querySelector(s);
const { gsap, ScrollTrigger } = window;
drawArray(q('.life-array'));

const kw = n => (n / 10).toFixed(1).replace('.', ',') + ' кВт';
const beats = [...life.querySelectorAll('.beat')];
const steps = [...life.querySelectorAll('.life-steps button')];
const modules = [...life.querySelectorAll('.pv-module')];
// The moment each button shows, in hundredths of the scene.
const stops = [17, 33, 54, 76, 100];
const state = { hour: 7, seated: 0, cut: 0 };
const put = (id, text) => { const e = $(id); if (e.textContent !== text) e.textContent = text; };
const plural = n => n % 10 === 1 && n !== 11 ? 'панель' : n % 10 > 1 && n % 10 < 5 && (n < 10 || n > 20) ? 'панели' : 'панелей';

function board() {
  const hour = Math.round(state.hour) % 24;
  const cut = state.cut > .5;
  const seated = Math.round(state.seated);
  const real = snapshot(hour, cut);
  // Until the last panel is on the roof the house lives on the grid alone.
  const now = seated < 10 ? { ...real, pv: 0, bat: 0, charging: false, grid: real.load } : real;
  put('life-time', String(hour).padStart(2, '0') + ':00');
  put('life-pv', kw(now.pv));
  put('life-load', kw(now.load));
  put('life-bat-name', now.charging ? 'В батарею' : 'Из батареи');
  put('life-bat', kw(now.bat));
  put('life-grid', cut ? 'отключена' : kw(now.grid));
  $('life-grid').parentElement.classList.toggle('off', cut);
  put('life-count', String(seated));
  put('life-count-word', plural(seated));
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

  // Panels come down along the normal of the slope; the gaps shorten towards the end.
  modules.forEach((m, i) => tl.fromTo(m, { xPercent: -26, yPercent: -230, opacity: 0 },
    { xPercent: 0, yPercent: 0, opacity: 1, duration: 4, ease: 'power3.out' }, 1 + 10 * (1 - (1 - i / 10) ** 1.5)));
  tl.to(state, { seated: 10, duration: 11 }, 3);

  swap(0, 18, 20);
  tl.to('.sky-noon', { opacity: 1, duration: 9 }, 18)
    .to(state, { hour: 13, duration: 10 }, 18)
    .to('.run-sun', { opacity: 1, duration: 2 }, 21)
    .to('.run-home', { opacity: 1, duration: 2 }, 23)
    .to('.run-store', { opacity: 1, duration: 2 }, 25)
    .fromTo('.life-house', { scale: 1 }, { scale: 1.05, duration: 22 }, 18);

  tl.to(['.run-sun', '.run-store'], { opacity: 0, duration: 3 }, 40)
    .to('.sky-dusk', { opacity: 1, duration: 9 }, 39)
    .to('.life-lit', { opacity: 1, duration: 9 }, 40)
    .to(life, { '--night': 1, duration: 9 }, 40)
    .to(state, { hour: 20, duration: 10 }, 39)
    .to('.run-back', { opacity: 1, duration: 2 }, 48);
  swap(1, 40, 43);

  // The model hands over to the street, then the street goes dark.
  tl.to('.life-house', { scale: 1.3, opacity: 0, duration: 5, ease: 'power1.in' }, 57)
    .fromTo('.life-town', { opacity: 0 }, { opacity: 1, duration: 6 }, 60)
    .fromTo('.life-town img', { scale: 1.14 }, { scale: 1, duration: 22, ease: 'power1.out' }, 60)
    .to(state, { hour: 22, duration: 8 }, 60)
    .to('.town-dark', { opacity: 1, duration: 1.4 }, 70)
    .to('.town-dim', { opacity: 1, duration: 1.4 }, 70)
    .to(state, { cut: 1, duration: .2 }, 70);
  swap(2, 58, 68);

  tl.set(state, { cut: 0 }, 86)
    .to(state, { hour: 31, duration: 9 }, 84)
    .set(['.sky-dusk', '.life-lit', '.run-back', '.run-home'], { opacity: 0 }, 84)
    .set(life, { '--night': 0 }, 84)
    .to('.life-town', { opacity: 0, duration: 4 }, 84)
    .fromTo('.life-house', { scale: 1.1, opacity: 0 }, { scale: 1, opacity: 1, duration: 8, ease: 'power2.out', immediateRender: false }, 87)
    .to('.run-sun', { opacity: 1, duration: 2 }, 92);
  swap(3, 83, 89);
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
  state.seated = 10;
  q('.life-steps').hidden = true;
}
board();
mark(0);
new IntersectionObserver(([e]) => life.classList.toggle('running', e.isIntersecting)).observe(life);
