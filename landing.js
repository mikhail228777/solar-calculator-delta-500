// Landing page behaviour: contacts, header state, hero video, quiz, lead form.

// Company contacts. Fill these in when the client sends them; while empty, the page shows a placeholder number.
const CONTACTS = {
  phone: '',      // e.g. '+79001234567'
  phoneText: '',  // e.g. '+7 (900) 123-45-67'
  whatsapp: '',   // e.g. '79001234567'
  telegram: ''    // e.g. 'zeleniy_tarif'
};

// Yandex Metrika goals, once a counter is installed: window.ym(COUNTER_ID, 'reachGoal', name).
const COUNTER_ID = null;
const reachGoal = name => {
  if (COUNTER_ID && typeof window.ym === 'function') window.ym(COUNTER_ID, 'reachGoal', name);
};
document.querySelectorAll('[data-goal]').forEach(element => {
  element.addEventListener(element.tagName === 'FORM' ? 'submit' : 'click', () => reachGoal(element.dataset.goal));
});

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Contacts: real links when filled in, otherwise inert placeholders that scroll to the contact form.
const contactHref = {
  phone: CONTACTS.phone && `tel:${CONTACTS.phone}`,
  whatsapp: CONTACTS.whatsapp && `https://wa.me/${CONTACTS.whatsapp}`,
  telegram: CONTACTS.telegram && `https://t.me/${CONTACTS.telegram}`
};
document.querySelectorAll('[data-contact]').forEach(link => {
  const href = contactHref[link.dataset.contact];
  if (href) {
    link.href = href;
    if (link.dataset.contact !== 'phone') { link.target = '_blank'; link.rel = 'noopener'; }
  } else {
    link.href = '#contact';
    link.title = 'Контакт появится, когда его пришлёт заказчик';
  }
  const text = link.querySelector('[data-contact-text]');
  if (text && CONTACTS.phoneText) text.textContent = CONTACTS.phoneText;
});

// Header: transparent over the video, solid after the first 80 px.
const header = document.getElementById('header');
const setHeader = () => header.classList.toggle('solid', window.scrollY > 80);
setHeader();
window.addEventListener('scroll', setHeader, { passive: true });

// Mobile menu.
const menu = document.getElementById('menu');
const burger = document.querySelector('.burger');
const closeMenu = () => { menu.hidden = true; burger.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; };
burger.addEventListener('click', () => { menu.hidden = false; burger.setAttribute('aria-expanded', 'true'); document.body.style.overflow = 'hidden'; menu.querySelector('a').focus(); });
menu.querySelector('.menu-close').addEventListener('click', closeMenu);
menu.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !menu.hidden) closeMenu(); });

// Hero video: the vertical file on narrow screens, the horizontal one elsewhere; only the poster with reduced motion.
const video = document.querySelector('.hero-video');
if (video && !reducedMotion) {
  const tall = window.matchMedia('(max-width: 767px)').matches;
  video.src = tall ? video.dataset.srcTall : video.dataset.srcWide;
  video.addEventListener('playing', () => video.classList.add('playing'), { once: true });
  video.play().catch(() => {});
}

// Segment: "for home / for business" in the hero, shared with the quiz.
let segment = 'home';
const segmentButtons = document.querySelectorAll('[data-segment]');
const setSegment = value => {
  segment = value;
  segmentButtons.forEach(button => button.setAttribute('aria-checked', String(button.dataset.segment === value)));
  const input = document.querySelector('#hero-form input');
  input.placeholder = value === 'business' ? 'Адрес предприятия' : 'Адрес дома';
};
segmentButtons.forEach(button => button.addEventListener('click', () => setSegment(button.dataset.segment)));

// Hand-off to the calculator: address in ?q=, segment and usage in the hash it already understands.
const answers = { segment: 'home', usage: null, outage: null };
function openCalculator(address) {
  const params = new URLSearchParams();
  params.set('mode', answers.segment);
  if (answers.usage) params.set(answers.segment === 'business' ? 'kwh' : 'bill', String(answers.usage));
  try { sessionStorage.setItem('zt-quiz', JSON.stringify(answers)); } catch { /* storage is optional */ }
  const query = address.trim() ? `?q=${encodeURIComponent(address.trim())}` : '';
  window.location.href = `./raschet.html${query}#${params}`;
}

document.getElementById('hero-form').addEventListener('submit', event => {
  event.preventDefault();
  answers.segment = segment;
  openCalculator(event.currentTarget.elements.q.value);
});

// Quiz: one question per screen, four steps, then the calculator with the map.
const BILLS = {
  home: { legend: 'Сколько платите за свет в месяц?', options: [[1500, 'До 2 000 ₽'], [3000, '2 000–4 000 ₽'], [5000, '4 000–7 000 ₽'], [10000, 'Больше 7 000 ₽']] },
  business: { legend: 'Сколько электричества тратите в месяц?', options: [[5000, 'До 5 000 кВт·ч'], [10000, '5 000–15 000 кВт·ч'], [30000, '15 000–40 000 кВт·ч'], [60000, 'Больше 40 000 кВт·ч']] }
};
const steps = [...document.querySelectorAll('.quiz-step')];
const progress = [...document.querySelectorAll('.quiz-progress span')];
const label = document.getElementById('quiz-label');
const back = document.getElementById('quiz-back');
let current = 1;

function renderBills() {
  const set = BILLS[answers.segment];
  document.getElementById('bill-legend').textContent = set.legend;
  document.getElementById('bill-options').replaceChildren(...set.options.map(([value, text]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'option';
    button.dataset.name = 'usage';
    button.dataset.value = String(value);
    button.innerHTML = '<svg aria-hidden="true"><use href="#i-wallet"/></svg>';
    button.append(text);
    return button;
  }));
}

function showStep(number) {
  current = number;
  steps.forEach(step => { step.hidden = Number(step.dataset.step) !== number; });
  progress.forEach((bar, index) => bar.classList.toggle('done', index < number));
  label.textContent = `Шаг ${number} из ${steps.length}`;
  back.hidden = number === 1;
  const target = steps[number - 1].querySelector('input, .option');
  if (target && number > 1) target.focus({ preventScroll: true });
}

document.getElementById('quiz-card').addEventListener('click', event => {
  const option = event.target.closest('.option');
  if (!option) return;
  option.closest('.options').querySelectorAll('.option').forEach(item => item.setAttribute('aria-pressed', String(item === option)));
  const { name, value } = option.dataset;
  if (name === 'segment') { answers.segment = value; setSegment(value); renderBills(); reachGoal('quiz_start'); }
  if (name === 'usage') answers.usage = Number(value);
  if (name === 'outage') answers.outage = value;
  setTimeout(() => showStep(Math.min(current + 1, steps.length)), 180);
});
back.addEventListener('click', () => showStep(Math.max(1, current - 1)));
document.getElementById('quiz-form').addEventListener('submit', event => {
  event.preventDefault();
  openCalculator(event.currentTarget.elements.q.value);
});
renderBills();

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
if ('IntersectionObserver' in window) {
  let heroVisible = true;
  let finalVisible = false;
  const update = () => { bar.hidden = heroVisible || finalVisible; };
  new IntersectionObserver(([entry]) => { heroVisible = entry.isIntersecting; update(); }).observe(hero);
  new IntersectionObserver(([entry]) => { finalVisible = entry.isIntersecting; update(); }).observe(final);

}
