const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const street = document.querySelector('.blackout');
const film = street.querySelector('video');
const toggle = street.querySelector('.grid-toggle');
const state = street.querySelector('.power-state');
const cut = document.querySelector('#cut-power');
// One simulated grid for the phone and the street. Only the street starts a film.
function syncPhone(off) {
  if (cut.checked === off) return;
  cut.checked = off;
  cut.dispatchEvent(new Event('change'));
}
cut.addEventListener('change', () => {
  if (cut.checked !== street.classList.contains('disconnected') || (!cut.checked && street.classList.contains('playing'))) showStreet(cut.checked);
});
let attempt = 0;
let watchdog;

function showStreet(off) {
  attempt++;
  clearTimeout(watchdog);
  film.pause();
  street.classList.toggle('disconnected', off);
  street.classList.remove('playing');
  syncPhone(off);
  state.textContent = off ? 'Дом на резерве' : 'Сеть работает';
  toggle.querySelector('span').textContent = off ? 'Вернуть сеть' : 'Отключить сеть';
}
function finishFilm() {
  if (street.classList.contains('playing')) showStreet(true);
}
toggle.addEventListener('click', () => {
  if (street.matches('.playing,.disconnected')) return showStreet(false);
  if (reduced.matches || navigator.connection?.saveData) return showStreet(true);
  const id = ++attempt;
  street.classList.add('playing');
  state.textContent = 'Отключение сети';
  toggle.querySelector('span').textContent = 'Вернуть сеть';
  film.currentTime = 0;
  watchdog = setTimeout(finishFilm, 2200);
  film.play().then(() => {
    if (id === attempt) {
      clearTimeout(watchdog);
      watchdog = setTimeout(finishFilm, 7000);
    }
  }).catch(() => { if (id === attempt) finishFilm(); });
});
film.addEventListener('timeupdate', () => {
  if (film.currentTime > 3.2 && street.classList.contains('playing')) {
    street.classList.add('disconnected');
    syncPhone(true);
    if (state.textContent !== 'Дом на резерве') state.textContent = 'Дом на резерве';
  }
});
film.addEventListener('ended', finishFilm);
film.addEventListener('error', finishFilm);
reduced.addEventListener('change', finishFilm);
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) finishFilm();
}).observe(street);

const preview = document.querySelector('.reserve-preview');
const panel = preview.querySelector('.cutaway');
const stage = panel.querySelector('.cell-stage');
const slider = panel.querySelector('input');
const caption = panel.querySelector('.part-caption');
const choices = document.querySelectorAll('[data-battery]');
let loadModel, model, frame;
function position(percent) {
  slider.value = Math.round(percent);
  slider.setAttribute('aria-valuetext', 'Модуль разобран на ' + slider.value + '%');
  const message = percent < 32 ? 'Корпус защищает ячейки и электронику.'
    : percent < 68 ? 'Ячейки хранят энергию, полученную днём.'
    : 'Плата управления следит за зарядом и температурой ячеек.';
  if (caption.textContent !== message) caption.textContent = message;
  model?.render(percent / 100);
}
function stop() { cancelAnimationFrame(frame); }
function fallback() {
  stop();
  model = null;
  const image = new Image();
  image.src = './media/reserve/module.webp';
  image.alt = '';
  stage.replaceChildren(image);
  slider.parentElement.hidden = true;
  caption.textContent = 'Внутри модуля — ячейки и плата управления зарядом.';
}
async function inspect() {
  if (loadModel) return;
  position(0);
  loadModel = import('./module.js').then(({ createModule }) => {
    model = createModule(stage, fallback, stop);
    slider.disabled = false;
    if (reduced.matches || panel.hidden) return position(100);
    const start = performance.now();
    function unfold(t) {
      const elapsed = Math.min(1, Math.max(0, (t - start) / 1900));
      position(100 * elapsed * elapsed * (3 - 2 * elapsed));
      if (elapsed < 1) frame = requestAnimationFrame(unfold);
    }
    unfold(start);
  }).catch(fallback);
}
slider.disabled = true;
slider.addEventListener('pointerdown', stop);
slider.addEventListener('input', event => {
  event.stopPropagation();
  stop();
  position(slider.valueAsNumber);
});
reduced.addEventListener('change', () => { if (reduced.matches) stop(); });
for (const button of choices) {
  button.addEventListener('click', () => {
    panel.hidden = button.dataset.battery !== 'cutaway';
    preview.querySelector(':scope > img').hidden = !panel.hidden;
    for (const choice of choices) choice.setAttribute('aria-pressed', String(choice === button));
    if (panel.hidden) stop();
    else inspect();
  });
}
