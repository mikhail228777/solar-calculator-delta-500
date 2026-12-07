// Landing page v2: contacts, home/business mode, hero media, quiz, lead form, slow reveals.

// Company contacts. Fill these in when the client sends them; while empty, the page shows a placeholder number.
const CONTACTS = {
  phone: '',      // e.g. '+79289881964'
  phoneText: '',  // e.g. '+7 (928) 988-19-64'
  whatsapp: '',   // e.g. '79289881964'
  telegram: '',   // e.g. 'zeleniy_tarif'
  max: ''         // full link to the company chat in MAX
};

// Yandex Metrika goals, once a counter is installed: window.ym(COUNTER_ID, 'reachGoal', name).
const COUNTER_ID = null;
const reachGoal = name => {
  if (COUNTER_ID && typeof window.ym === 'function') window.ym(COUNTER_ID, 'reachGoal', name);
};
document.querySelectorAll('[data-goal]').forEach(element => {
  element.addEventListener(element.tagName === 'FORM' ? 'submit' : 'click', () => reachGoal(element.dataset.goal));
});

const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (motion) document.documentElement.classList.add('motion');

// Contacts: real links when filled in, otherwise inert placeholders that scroll to the contact form.
const contactHref = {
  phone: CONTACTS.phone && `tel:${CONTACTS.phone}`,
  whatsapp: CONTACTS.whatsapp && `https://wa.me/${CONTACTS.whatsapp}`,
  telegram: CONTACTS.telegram && `https://t.me/${CONTACTS.telegram}`,
  max: CONTACTS.max
};
document.querySelectorAll('[data-contact]').forEach(link => {
  const href = contactHref[link.dataset.contact];
  if (href) {
    link.href = href;
    if (link.dataset.contact !== 'phone') { link.target = '_blank'; link.rel = 'noopener'; }
  } else {
    link.href = '#contact';
  }
  const text = link.querySelector('[data-contact-text]');
  if (text && CONTACTS.phoneText) text.textContent = CONTACTS.phoneText;
});

// Header: transparent over the hero, solid after the first 80 px.
const header = document.getElementById('header');
const setHeader = () => header.classList.toggle('solid', window.scrollY > 80);

// Mobile menu.
const menu = document.getElementById('menu');
const burger = document.querySelector('.burger');
const closeMenu = () => { menu.hidden = true; burger.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; };
burger.addEventListener('click', () => { menu.hidden = false; burger.setAttribute('aria-expanded', 'true'); document.body.style.overflow = 'hidden'; menu.querySelector('a').focus(); });
menu.querySelector('.menu-close').addEventListener('click', closeMenu);
menu.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));

// Mode: "for home" or "for business". It changes the hero, the blocks below and the quiz.
// The choice survives a reload (?mode=business works as a direct link for ads).
const store = {
  get: () => { try { return localStorage.getItem('zt-mode'); } catch { return null; } },
  set: value => { try { localStorage.setItem('zt-mode', value); } catch { /* storage is optional */ } }
};
const poster = document.querySelector('.hero-poster');
const video = document.querySelector('.hero-video');
const tallQuery = window.matchMedia('(max-width: 767px)');
let mode = 'home';

function heroSource(element) {
  return element.dataset[`${mode}${tallQuery.matches ? 'Tall' : 'Wide'}`];
}
function loadHeroMedia() {
  const nextPoster = heroSource(poster);
  if (nextPoster && !poster.src.endsWith(nextPoster.replace('./', '/'))) poster.src = nextPoster;
  if (!video || !motion) return;
  const nextVideo = heroSource(video);
  if (!nextVideo || video.dataset.current === nextVideo) return;
  video.dataset.current = nextVideo;
  video.classList.remove('playing');
  video.src = nextVideo;
  video.play().catch(() => {});
}
if (video) {
  video.addEventListener('playing', () => video.classList.add('playing'));
  video.addEventListener('error', () => video.classList.remove('playing'));
}

function setMode(next, { user = false } = {}) {
  if (next !== 'home' && next !== 'business') return;
  const changed = next !== mode;
  mode = next;
  document.body.dataset.mode = next;
  document.querySelectorAll('[data-mode-set]').forEach(button => button.setAttribute('aria-checked', String(button.dataset.modeSet === next)));
  const input = document.querySelector('#hero-form input');
  input.placeholder = next === 'business' ? 'Адрес предприятия' : 'Адрес дома';
  loadHeroMedia();
  if (user) {
    store.set(next);
    reachGoal(`mode_${next}`);
    if (changed && motion) {
      document.querySelectorAll(`.hero [data-show="${next}"], main > section[data-show="${next}"]`).forEach(element => {
        element.classList.remove('mode-fade');
        void element.offsetWidth;
        element.classList.add('mode-fade');
      });
    }
    syncQuizSegment();
    requestAnimationFrame(onScroll);
  }
}
document.querySelectorAll('[data-mode-set]').forEach(button => button.addEventListener('click', () => setMode(button.dataset.modeSet, { user: true })));
tallQuery.addEventListener('change', loadHeroMedia);

// Hand-off to the calculator: the address in ?q=, the mode and usage in the hash it understands.
const answers = { segment: 'home', kwh: null, billb: null, extra: null };
function openCalculator(address) {
  const params = new URLSearchParams();
  params.set('mode', answers.segment);
  if (answers.segment === 'home' && answers.kwh) params.set('kwh', String(answers.kwh));
  if (answers.segment === 'business' && answers.billb) params.set('billb', String(answers.billb));
  try { sessionStorage.setItem('zt-quiz', JSON.stringify(answers)); } catch { /* storage is optional */ }
  const query = address.trim() ? `?q=${encodeURIComponent(address.trim())}` : '';
  window.location.href = `./raschet.html${query}#${params}`;
}
document.getElementById('hero-form').addEventListener('submit', event => {
  event.preventDefault();
  answers.segment = mode;
  openCalculator(event.currentTarget.elements.q.value);
});

// Quiz: one question per screen, four steps, then the calculator with the map.
// Home: usage in kWh, as on the meter, with the rubles shown as a hint. Business: the monthly bill in rubles.
const HOME_TARIFF = 7; // ₽ per kWh, only for the hint under the options
const format = value => Math.round(value).toLocaleString('ru-RU').replace(/ |\s/g, ' ');
const QUIZ = {
  home: {
    usage: 'Сколько электричества тратите в месяц?',
    hint: `Смотрите в квитанции или на счётчике. Рубли — примерно, по тарифу ${HOME_TARIFF} ₽ за кВт·ч.`,
    options: [[150, 'До 200 кВт·ч', 200], [300, '200–400 кВт·ч', 400], [550, '400–700 кВт·ч', 700], [900, 'Больше 700 кВт·ч', null]],
    extra: 'Бывают отключения света?',
    extras: [['often', 'Да, часто'], ['sometimes', 'Иногда'], ['rare', 'Почти нет'], ['unknown', 'Дом ещё строится']]
  },
  business: {
    usage: 'Сколько платите за электричество в месяц?',
    hint: 'Сумма из счёта. Точное потребление уточним по договору с поставщиком.',
    options: [[15000, 'До 20 000 ₽'], [40000, '20–60 тыс. ₽'], [100000, '60–150 тыс. ₽'], [200000, 'Больше 150 тыс. ₽']],
    extra: 'Когда работает предприятие?',
    extras: [['day', 'Днём, в будни'], ['week', 'Днём, без выходных'], ['round', 'Круглосуточно'], ['season', 'Сезонно']]
  }
};
const steps = [...document.querySelectorAll('.quiz-step')];
const progress = [...document.querySelectorAll('.quiz-progress span')];
const label = document.getElementById('quiz-label');
const back = document.getElementById('quiz-back');
let current = 1;

function optionButton(name, value, text, small) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'option';
  button.dataset.name = name;
  button.dataset.value = String(value);
  const body = document.createElement('span');
  body.textContent = text;
  if (small) {
    const note = document.createElement('small');
    note.textContent = small;
    body.append(note);
  }
  button.append(body);
  return button;
}
function renderQuiz() {
  const set = QUIZ[answers.segment];
  document.getElementById('usage-legend').textContent = set.usage;
  document.getElementById('usage-hint').textContent = set.hint;
  document.getElementById('usage-options').replaceChildren(...set.options.map(([value, text, upper]) => {
    if (answers.segment !== 'home') return optionButton('usage', value, text);
    const low = value === 150 ? 0 : Number(text.replace(/\D.*$/, '')) * HOME_TARIFF;
    const rub = upper ? `≈ ${low ? `${format(low)}–` : 'до '}${format(upper * HOME_TARIFF)} ₽` : `≈ больше ${format(700 * HOME_TARIFF)} ₽`;
    return optionButton('usage', value, text, rub);
  }));
  document.getElementById('step3-legend').textContent = set.extra;
  document.getElementById('step3-options').replaceChildren(...set.extras.map(([value, text]) => optionButton('extra', value, text)));
}
function syncQuizSegment() {
  if (answers.segment === mode) return;
  answers.segment = mode;
  answers.kwh = answers.billb = answers.extra = null;
  document.querySelectorAll('[data-name="segment"]').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.value === mode)));
  renderQuiz();
}

function showStep(number, focus = true) {
  current = number;
  steps.forEach(step => {
    const active = Number(step.dataset.step) === number;
    step.hidden = !active;
    step.classList.remove('enter');
    if (active && motion) { void step.offsetWidth; step.classList.add('enter'); }
  });
  progress.forEach((bar, index) => bar.classList.toggle('done', index < number));
  label.textContent = `Шаг ${number} из ${steps.length}`;
  back.hidden = number === 1;
  const target = steps[number - 1].querySelector('input, .option');
  if (target && focus && number > 1) target.focus({ preventScroll: true });
}

document.getElementById('quiz-card').addEventListener('click', event => {
  const option = event.target.closest('.option');
  if (!option) return;
  option.closest('.options').querySelectorAll('.option').forEach(item => item.setAttribute('aria-pressed', String(item === option)));
  const { name, value } = option.dataset;
  if (name === 'segment') {
    answers.segment = value;
    renderQuiz();
    if (value !== mode) setMode(value, { user: true });
    reachGoal('quiz_start');
  }
  if (name === 'usage') {
    answers.kwh = answers.segment === 'home' ? Number(value) : null;
    answers.billb = answers.segment === 'business' ? Number(value) : null;
  }
  if (name === 'extra') answers.extra = value;
  setTimeout(() => showStep(Math.min(current + 1, steps.length)), 220);
});
back.addEventListener('click', () => showStep(Math.max(1, current - 1)));
document.getElementById('quiz-form').addEventListener('submit', event => {
  event.preventDefault();
  openCalculator(event.currentTarget.elements.q.value);
});

// Lead form: validated here; sending is connected once the client names where leads go.
const lead = document.getElementById('lead');
const status = document.getElementById('lead-status');
lead.addEventListener('submit', event => {
  event.preventDefault();
  const phone = lead.elements.phone.value.replace(/\D/g, '');
  status.classList.remove('bad');
  if (phone.length < 10) {
    status.textContent = 'Проверьте номер: нужно 10 цифр после +7.';
    status.classList.add('bad');
    lead.elements.phone.focus();
    return;
  }
  if (!lead.elements.consent.checked) {
    status.textContent = 'Отметьте согласие на обработку персональных данных.';
    status.classList.add('bad');
    return;
  }
  reachGoal('lead_sent');
  status.textContent = 'Демо-версия: заявка пока не отправляется. Подключим, когда заказчик скажет, куда её присылать.';
});

// Bottom bar on phones: after the hero, hidden again at the final form.
const bar = document.getElementById('bottom-bar');
const hero = document.querySelector('.hero');
const final = document.getElementById('contact');
const quizCard = document.getElementById('quiz-card');
function updateBar() {
  const heroGone = hero.getBoundingClientRect().bottom < 80;
  const finalHere = final.getBoundingClientRect().top < innerHeight;
  const quizBox = quizCard.getBoundingClientRect();
  const quizHere = quizBox.top < innerHeight && quizBox.bottom > 0;
  bar.hidden = !heroGone || finalHere || quizHere;
}

// Numbers that count up once, when they come into view.
function countUp(node, target, suffix = '', duration = 1400) {
  const start = performance.now();
  const tick = now => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    node.textContent = `${format(target * eased)}${suffix}`;
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// Reveal: elements appear once as they reach the screen; anything already scrolled past shows at once.
// A position check on scroll (not only an observer), so nothing can stay blank.
const pending = new Set();
const watch = (element, delay = 0) => {
  if (!motion) return;
  element.style.setProperty('--d', `${delay}ms`);
  pending.add(element);
};
if (motion) {
  document.querySelectorAll('main > section:not(.hero) .section-head, .quiz-intro, .quiz, .beauty-grid > div:first-child, .blackout-copy, .biz h2, .object-feature, .included, .how h2, .about-grid > *, .faq-grid > div:first-child, .final-grid > *')
    .forEach(element => { element.classList.add('rv'); watch(element); });
  document.querySelectorAll('.rv-group').forEach(group => {
    [...group.children].forEach((child, index) => { child.classList.add('rv'); watch(child, Math.min(index, 5) * 110); });
  });
  document.querySelectorAll('.reveal-media, .chart-card, .bat, [data-count]').forEach(element => watch(element));
  document.querySelectorAll('[data-count]').forEach(element => { element.textContent = `0${element.dataset.suffix || ''}`; });
}
function revealCheck() {
  if (!pending.size) return;
  const limit = innerHeight * 0.9;
  for (const element of pending) {
    const box = element.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) continue; // hidden by the other mode
    if (box.top < limit) {
      element.classList.add('in');
      pending.delete(element);
      if (element.dataset.count) countUp(element, Number(element.dataset.count), element.dataset.suffix || '');
    }
  }
}

// Scroll: header, bottom bar, reveals and a slow parallax on the hero media.
const heroMedia = document.querySelector('.hero-media');
let ticking = false;
function onScroll() {
  ticking = false;
  setHeader();
  updateBar();
  if (motion && scrollY < innerHeight * 1.2) heroMedia.style.setProperty('--shift', `${(scrollY * 0.22).toFixed(1)}px`);
  revealCheck();
}
window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
window.addEventListener('resize', () => requestAnimationFrame(onScroll));
window.addEventListener('load', onScroll);

// Floating chat: opens the three messengers, closes on a second tap, Escape or a click outside.
const fab = document.getElementById('chat-fab');
const fabToggle = fab.querySelector('.chat-toggle');
const setFab = open => { fab.classList.toggle('open', open); fabToggle.setAttribute('aria-expanded', String(open)); };
fabToggle.addEventListener('click', () => { setFab(!fab.classList.contains('open')); reachGoal('chat_open'); });
document.addEventListener('click', event => { if (!fab.contains(event.target)) setFab(false); });
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  setFab(false);
  if (!menu.hidden) closeMenu();
});

// Start: mode from the link, then the visitor's last choice, then "home".
const linkMode = new URLSearchParams(location.search).get('mode');
setMode(linkMode || store.get() || 'home');
answers.segment = mode;
renderQuiz();
showStep(1, false);
onScroll();
