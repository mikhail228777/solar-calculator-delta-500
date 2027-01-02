// The scale model shows where the current goes by day, in the evening and without the grid.
const system = document.getElementById('system');
const flowButtons = [...system.querySelectorAll('[data-flow-set]')];
const caption = document.getElementById('flow-description');
const captions = {
  day: caption.textContent,
  night: 'Вечером приборы работают от батареи. Если заряда не хватает, помогает сеть.',
  outage: 'Без сети батарея через гибридный инвертор питает только выбранные приборы. Обычная сетевая станция отключится.'
};
function showFlow(mode) {
  system.dataset.flow = mode;
  flowButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.flowSet === mode)));
  caption.textContent = captions[mode];
}
flowButtons.forEach(b => b.addEventListener('click', () => showFlow(b.dataset.flowSet)));

// The current runs only while the model is on screen.
new IntersectionObserver(([entry]) => system.classList.toggle('live', entry.isIntersecting), { threshold: .2 }).observe(system.querySelector('.energy-model'));
