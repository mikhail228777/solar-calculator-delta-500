// Calculator motion: steps reveal as they scroll in, the result counts up and its bars grow when it first appears, buttons ripple.
const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (motion) document.documentElement.classList.add('motion');

// Reveal: a step shows once its top is on screen; anything already passed shows at once.
const pending = new Set();
if (motion) {
  document.querySelectorAll('.step').forEach(step => { step.classList.add('rv'); pending.add(step); });
}
function revealCheck() {
  const limit = innerHeight * 0.95;
  for (const element of pending) {
    if (element.getBoundingClientRect().top < limit) { element.classList.add('in'); pending.delete(element); }
  }
}
let ticking = false;
window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; revealCheck(); }); } }, { passive: true });
window.addEventListener('load', revealCheck);
revealCheck();

// Result: count the monthly saving up and grow the bars when the result appears or changes a lot.
const result = document.getElementById('result');
const hero = document.getElementById('result-hero');
let lastSaving = 0;
let wasHidden = result ? result.hidden : true;
const digits = text => Number((text || '').replace(/[^\d]/g, '')) || 0;
const format = value => Math.round(value).toLocaleString('ru-RU').replace(/ |\s/g, ' ');
function countUp(node, from, to) {
  const start = performance.now();
  const tick = now => {
    const t = Math.min(1, (now - start) / 1100);
    const eased = 1 - Math.pow(1 - t, 3);
    node.nodeValue = `≈ ${format(from + (to - from) * eased)} ₽`;
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
if (result && hero && motion) {
  new MutationObserver(() => {
    const saving = hero.querySelector('.saving');
    if (!saving || !saving.firstChild) return;
    const value = digits(saving.firstChild.nodeValue);
    const big = wasHidden || !lastSaving || Math.abs(value - lastSaving) / Math.max(lastSaving, 1) > 0.15;
    if (big && value) {
      countUp(saving.firstChild, wasHidden ? 0 : lastSaving, value);
      hero.classList.remove('animate'); result.classList.remove('animate');
      void hero.offsetWidth;
      hero.classList.add('animate'); result.classList.add('animate');
      setTimeout(() => { hero.classList.remove('animate'); result.classList.remove('animate'); }, 1600);
      result.querySelectorAll('.card').forEach(card => card.classList.add('rv', 'in'));
    }
    lastSaving = value;
    wasHidden = result.hidden;
  }).observe(hero, { childList: true, subtree: true });
  new MutationObserver(() => { if (result.hidden) { wasHidden = true; lastSaving = 0; } }).observe(result, { attributes: true, attributeFilter: ['hidden'] });
}

// Ripple from the point of the tap.
if (motion) {
  document.addEventListener('pointerdown', event => {
    const target = event.target.closest('.btn');
    if (!target) return;
    const box = target.getBoundingClientRect();
    const size = Math.max(box.width, box.height) * 2.2;
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.cssText = `width:${size}px;height:${size}px;left:${event.clientX - box.left - size / 2}px;top:${event.clientY - box.top - size / 2}px`;
    target.append(ripple);
    ripple.addEventListener('animationend', () => ripple.remove());
  });
}
