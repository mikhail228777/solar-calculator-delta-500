// Animate display layers only. The values in the result and in its PDF never
// count through intermediate numbers, even when the slider is dragged quickly.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
document.documentElement.classList.toggle('motion', !reduced.matches);
reduced.addEventListener('change', () => {
  document.documentElement.classList.toggle('motion', !reduced.matches);
});

if ('IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      reveal.unobserve(target);
      if (!reduced.matches) target.classList.add('arrived');
    }
  }, { threshold: .04 });
  document.querySelectorAll('.step, .result-top, .count-box, .cta').forEach(el => reveal.observe(el));

  const result = document.getElementById('result-body');
  const roof = document.getElementById('roof-svg');
  // The result gets rebuilt while the count changes. Don't replay entrances
  // under the pointer. Replace pending observations of the old nodes.
  const seen = new Set();
  const cards = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected) continue;
      cards.unobserve(target);
      seen.add(target.dataset.scene);
      if (!reduced.matches) target.classList.add('arrived');
    }
  }, { threshold: .12 });
  let first = true;
  new MutationObserver(() => {
    cards.disconnect();
    result.querySelectorAll('.kpis,.card,.actions').forEach(el => {
      const key = el.querySelector('h3')?.textContent || el.className;
      if (seen.has(key)) return;
      el.dataset.scene = key;
      cards.observe(el);
    });
    if (first && !reduced.matches) {
      const panels = roof.querySelectorAll('.rp-panel.on');
      const step = Math.min(75, 620 / Math.max(1, panels.length));
      // Large commercial roofs can have hundreds of modules. Animate their
      // outline as a group rather than running hundreds of transitions.
      if (panels.length <= 48) {
        panels.forEach((el, i) => {
          el.classList.add('lay-panel');
          el.style.setProperty('--delay', i * step + 'ms');
        });
      }
    }
    first = false;
  }).observe(result, { childList: true });
}
