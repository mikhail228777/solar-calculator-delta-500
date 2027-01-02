const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const monitor = document.querySelector('#monitor');
const phone = monitor.querySelector('.smartphone');
monitor.addEventListener('pointermove', event => {
  if (reduced.matches || event.pointerType !== 'mouse') return;
  const rect = monitor.getBoundingClientRect();
  phone.style.setProperty('--glint-x', ((event.clientX - rect.left) / rect.width * 72 - 36) + '%');
});
monitor.addEventListener('pointerleave', () => phone.style.removeProperty('--glint-x'));

const paper = document.querySelector('.bill-paper');
const reveal = new IntersectionObserver(([entry]) => {
  if (entry.intersectionRatio < .4) return;
  reveal.disconnect();
  paper.classList.add('printed');
}, {threshold:.4});
reveal.observe(paper);
const month = document.querySelector('#saved-month');
let flash;
new MutationObserver(() => {
  if (!paper.classList.contains('printed') || reduced.matches || !month.animate) return;
  flash?.cancel();
  flash = month.animate([{backgroundColor:'#ffca3b'}, {backgroundColor:'transparent'}], {duration:420});
}).observe(month, {childList:true});

// The same image files are used for the close-ups and the gallery.
const gallery = document.querySelector('#macro');
const details = [...document.querySelectorAll('.macro-study button')];
let index = 0;
function select(item) {
  index = (item + details.length) % details.length;
  const button = details[index];
  gallery.querySelector('img').src = button.querySelector('img').src;
  gallery.querySelector('h2').textContent = button.querySelector('span').textContent;
  gallery.querySelector('p').textContent = button.dataset.detail;
}
details.forEach((button,i) => button.addEventListener('click', () => {
  select(i);
  gallery.showModal();
}));
gallery.querySelector('.macro-close').addEventListener('click', () => gallery.close());
for (const arrow of gallery.querySelectorAll('[data-step]')) {
  arrow.addEventListener('click', () => select(index + Number(arrow.dataset.step)));
}
gallery.addEventListener('keydown', event => {
  if (event.key === 'ArrowRight') select(index+1);
  if (event.key === 'ArrowLeft') select(index-1);
});
gallery.addEventListener('click', event => {
  if (event.target !== gallery) return;
  const r = gallery.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) gallery.close();
});
let touch;
gallery.addEventListener('touchstart', event => { touch = event.touches[0]; }, {passive:true});
gallery.addEventListener('touchend', event => {
  if (!touch || event.touches.length) return;
  const dx = event.changedTouches[0].clientX - touch.clientX;
  const dy = event.changedTouches[0].clientY - touch.clientY;
  if (Math.abs(dx) > Math.max(50, Math.abs(dy)*1.6)) select(index - Math.sign(dx));
  touch = null;
});

// Just one automatic pass. An explicit pause or an ended film stays put.
const scene = document.querySelector('.villa-orbit');
const film = scene.querySelector('video');
const control = scene.querySelector('button');
let inView = false, auto = true;
function update() {
  const running = !film.paused && !film.ended;
  control.classList.toggle('running', running);
  control.setAttribute('aria-label', running ? 'Приостановить облёт' : film.ended ? 'Повторить облёт' : 'Смотреть облёт дома');
}
async function play() {
  try {
    await film.play();
  } catch {
    // A mobile autoplay policy can require an explicit tap.
    update();
  }
}
control.addEventListener('click', () => {
  auto = false;
  if (film.paused) play();
  else film.pause();
});
film.addEventListener('playing', () => {
  scene.classList.add('started');
  update();
});
film.addEventListener('pause', update);
film.addEventListener('ended', () => { auto = false; update(); });
film.addEventListener('error', () => {
  scene.classList.remove('started');
  control.hidden = true;
});
function playback() {
  if (!inView || document.hidden) film.pause();
  else if (auto && !reduced.matches && !navigator.connection?.saveData) play();
}
document.addEventListener('visibilitychange', playback);
reduced.addEventListener('change', () => { if (reduced.matches) film.pause(); });
new IntersectionObserver(([entry]) => {
  inView = entry.intersectionRatio >= .4;
  playback();
}, {threshold:[0,.4]}).observe(scene);
