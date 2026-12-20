import { heroScroll } from './hero-scroll.js?v=1';
import { showSavings, monthlyBars } from './cinema.js?v=11';
import { calculateSolar, PANEL } from './solar.js?v=4';
import { loadClimate } from './providers.js';
import { PRICES } from './prices.js?v=2';
// Landing page v2: contacts, home/business mode, hero media, quiz, lead form, slow reveals.

// Company contacts. Only use confirmed destinations. Each chat can be enabled independently.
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

// A missing chat opens a local notice. Only real outgoing links track contact goals.
const notice = document.getElementById('chat-notice');
const channelNames = { whatsapp: 'WhatsApp', max: 'MAX', telegram: 'Telegram' };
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
  } else if (channelNames[link.dataset.contact]) {
    const button = document.createElement('button');
    const channel = link.dataset.contact;
    button.type = 'button';
    button.className = link.className;
    button.dataset.contact = channel;
    button.setAttribute('aria-label', link.getAttribute('aria-label') || link.textContent);
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', notice.id);
    button.append(...link.childNodes);
    button.addEventListener('click', () => {
      notice.querySelector('h2').textContent = channelNames[channel];
      notice.querySelector('a').href = document.getElementById('end-estimate').href;
      notice.showModal();
    });
    link.replaceWith(button);
  } else {
    link.hidden = true;
  }
  const text = link.querySelector('[data-contact-text]');
  if (text && CONTACTS.phoneText) text.textContent = CONTACTS.phoneText;
});

// Header: transparent over the hero, solid as soon as the title moves under it.
const header = document.getElementById('header');
const setHeader = () => header.classList.toggle('solid', window.scrollY > 6);

// Mobile menu.
const menu = document.getElementById('menu');
const burger = document.querySelector('.burger');
function closeMenu() {
  menu.close();
  menu.hidden = true;
  burger.setAttribute('aria-expanded', 'false');
}
burger.addEventListener('click', () => {
  menu.hidden = false;
  burger.setAttribute('aria-expanded', 'true');
  menu.showModal();
  menu.querySelector('nav a').focus();
});
menu.addEventListener('cancel', event => {
  event.preventDefault();
  closeMenu();
});
matchMedia('(min-width:1100px)').addEventListener('change', event => {
  if (event.matches && menu.open) closeMenu();
});
menu.querySelector('.menu-close').addEventListener('click', closeMenu);
menu.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));

// Mode: "for home" or "for business". It changes the hero, the blocks below and the quiz.
// The choice survives a reload (?mode=business works as a direct link for ads).
const store = {
  get: () => { try { return localStorage.getItem('zt-mode'); } catch { return null; } },
  set: value => { try { localStorage.setItem('zt-mode', value); } catch { /* storage is optional */ } }
};
const poster = document.querySelector('.hero-poster');
const lightButtons = document.querySelectorAll('[data-light]');
const tallQuery = window.matchMedia('(max-width: 767px)');
let mode = 'home';
let light = 'day';

// One illustrative system per segment. Monthly bars use the same local climatology
// and panel model as the full calculator. No network request to the map provider.
let irradiation;
function showDayExample() {
  const kw = mode === 'home' ? 5 : 50;
  const plot = document.querySelector('#output-plot');
  const site = { lat: 47.2357, tilt: mode === 'home' ? 30 : 45, azimuth: 180, loss: .14 };
  showSavings(mode, kw, site, irradiation);
  document.querySelector('#output-label').textContent = mode === 'home' ? 'Выработка за год' : 'Экономия за год';
  document.querySelector('#output-unit').textContent = mode === 'home' ? 'кВт·ч' : '₽';
  if (mode === 'business') return;
  const annual = irradiation && calculateSolar(irradiation, { ...site, panels: kw / PANEL.kilowatts });
  const yieldKwh = annual ? annual.annual : kw * PRICES.specificYield;
  document.querySelector('#output-kwh').textContent = '≈ ' + format(Math.round(yieldKwh / 10) * 10);
  document.querySelector('#output-size').textContent = 'Пример · Станция ' + kw + ' кВт';
  plot.hidden = !annual;
  if (annual) monthlyBars(annual.monthly);
}
function showLight() {
  const night = mode === 'home' && light === 'night';
  document.body.classList.toggle('night-view', night);
  document.querySelector('.energy-night').setAttribute('aria-hidden', String(!night));
  document.querySelector('.energy-day').setAttribute('aria-hidden', String(night));
  lightButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.light === light)));
  const enterprise = mode === 'business';
  document.querySelector('.roof-point').href = enterprise ? '#savings' : night ? '#reserve' : '#equipment';
  document.querySelector('.point-label span').textContent = enterprise ? 'Проверить выгоду' : night ? 'Время резерва' : 'Панель в 3D';
}
// The first scroll previews the battery at night. Either button takes manual control.
const stage = document.querySelector('.hero');
const sky = stage.querySelector('.stars');
for (let i=1;i<=116;i++) {
  const star = document.createElementNS(sky.namespaceURI,'circle');
  star.setAttribute('cx', (i*191.93)%1774);
  star.setAttribute('cy', (i*i*197.9)%650-240);
  star.setAttribute('r', .55 + (i*1.14)%1.25);
  star.setAttribute('opacity', .4 + (i*2.37)%.55);
  sky.append(star);
}
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const nightPlate = stage.querySelector('.evening');
let manualLight = false;
let dusk = -1;
function followDaylight() {
  if (mode !== 'home' || manualLight || quiet.matches || !nightPlate.naturalWidth) return;
  // A short reversible transition while the switch and roof are both visible.
  const { dusk: t } = heroScroll(scrollY, innerHeight);
  if (t === dusk) return;
  dusk = t;
  stage.classList.add('scroll-light');
  stage.style.setProperty('--dusk', dusk);
  const next = t >= .5 ? 'night' : 'day';
  if (next !== light) {
    light = next;
    showLight();
  }
}
function resetDaylight() {
  stage.classList.remove('scroll-light','changing');
  stage.style.removeProperty('--dusk');
  dusk = -1;
  if (!manualLight) light = 'day';
}
quiet.addEventListener('change', () => {
  resetDaylight();
  showLight();
  followDaylight();
});
nightPlate.addEventListener('load', followDaylight);
lightButtons.forEach(b => b.addEventListener('click', () => {
  manualLight = true;
  resetDaylight();
  if (light !== b.dataset.light) {
    void stage.offsetWidth;
    stage.classList.add('changing');
  }
  light = b.dataset.light;
  showLight();
  reachGoal('scene_' + light);
}));
const preview = stage.querySelector('.compare-roof');
function setPanels(visible) {
  stage.classList.toggle('bare', !visible);
  preview.querySelector('span').textContent = visible ? 'Убрать панели' : 'Вернуть панели';
}
preview.addEventListener('click', () => {
  setPanels(stage.classList.contains('bare'));
  reachGoal('roof_preview');
});
document.querySelector('.roof-point').addEventListener('click', () => {
  const part = mode === 'home' && light === 'night' ? 'last' : 'first';
  document.querySelector('.system-parts details:' + part + '-child').open = true;
});
function loadHeroMedia() {
  const src = mode === 'home' ? 'villa-day' : 'pavilion';
  document.querySelector('#hero-form input').placeholder = tallQuery.matches && mode === 'business'
    ? 'Адрес' : mode === 'business' ? 'Адрес объекта' : 'Адрес дома';
  const url = './media/' + src + '.webp';
  if (poster.getAttribute('src') !== url) {
    poster.onload = () => {
      if (motion && poster.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        poster.animate([{ opacity: .48 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
      }
    };
    poster.setAttribute('src', url);
  }
  showLight();
  showDayExample();
}

function setMode(next, { user = false } = {}) {
  if (next !== 'home' && next !== 'business') return;
  const changed = next !== mode;
  mode = next;
  document.body.dataset.mode = next;
  // Keep the keyboard sequence aligned with the visual order in both journeys.
  const savings = document.getElementById('savings');
  const previous = document.querySelector(next === 'home' ? '#equipment' : '.hero');
  if (previous.nextElementSibling !== savings) previous.after(savings);
  document.querySelectorAll('a[data-guide]').forEach(a => a.href = next === 'home' ? '#monitor' : '#enterprise');
  if (changed) {
    setPanels(true);
    resetDaylight();
  }
  followDaylight();
  document.getElementById('end-estimate').hash = 'mode=' + next;
  document.querySelectorAll('.footer a[href^="./raschet.html"]').forEach(a => a.hash = 'mode=' + next);
  document.querySelectorAll('[data-mode-set]').forEach(button => {
    const active = button.dataset.modeSet === next;
    button.setAttribute('aria-checked', String(active));
    button.tabIndex = active ? 0 : -1;
  });
  loadHeroMedia();
  if (user) {
    store.set(next);
    reachGoal(`mode_${next}`);
    if (changed && motion) {
      // Hidden sections restart their CSS animation when shown again.
      document.querySelectorAll(`.hero [data-show="${next}"], main > section[data-show="${next}"]`)
        .forEach(element => element.classList.add('mode-fade'));
    }
    if (changed) {
      cancelStep();
      syncQuizSegment();
      if (current > 1) showStep(1, false);
    }
    requestAnimationFrame(onScroll);
  }
}
document.querySelector('.other-mode').addEventListener('click', () =>
  setMode(mode === 'home' ? 'business' : 'home', { user:true }));
document.querySelectorAll('[data-mode-set]').forEach(button => button.addEventListener('click', () => setMode(button.dataset.modeSet, { user: true })));
document.querySelector('.mode-switch').addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  const other = event.currentTarget.querySelector('[aria-checked="false"]');
  other.click();
  other.focus();
});
tallQuery.addEventListener('change', loadHeroMedia);

// Keep a street address out of request URLs. The calculator consumes it once in the same tab.
const answers = { segment: 'home', kwh: null, billb: null, extra: null };
function openCalculator(address, emptyInput = 'dims') {
  const params = new URLSearchParams();
  params.set('mode', answers.segment);
  if (answers.segment === 'home' && answers.kwh) params.set('kwh', String(answers.kwh));
  if (answers.segment === 'business' && answers.billb) params.set('billb', String(answers.billb));
  if (answers.extra) params.set('context', answers.extra);
  try { sessionStorage.setItem('zt-quiz', JSON.stringify(answers)); } catch { /* storage is optional */ }
  if (address.trim()) {
    params.set('pickup', '1');
    try { sessionStorage.setItem('zt-address', address.trim()); } catch { /* Ask again on the map. */ }
  } else if (emptyInput === 'dims') params.set('input', 'dims');
  window.location.href = `./raschet.html#${params}`;
}
document.getElementById('hero-form').addEventListener('submit', event => {
  event.preventDefault();
  answers.segment = mode;
  openCalculator(event.currentTarget.elements.q.value, 'map');
});

// Quiz: one question per screen, four steps, then the calculator with the map.
// Home: usage in kWh, as on the meter, with the rubles shown as a hint. Business: the monthly bill in rubles.
const HOME_TARIFF = PRICES.home.tariff; // ₽ per kWh, only for the hint under the options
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
  document.getElementById('quiz-card').style.setProperty('--direction', number < current ? '-16px' : '16px');
  current = number;
  steps.forEach(step => {
    const active = Number(step.dataset.step) === number;
    step.hidden = !active;
    step.classList.remove('enter');
    if (active && motion) { void step.offsetWidth; step.classList.add('enter'); }
  });
  progress.forEach((bar, index) => bar.classList.toggle('done', index < number));
  label.textContent = `Шаг ${number} из ${steps.length}`;
  // The roof drawing under the card fills one row of modules per answered question.
  document.getElementById('quiz-plan')?.setAttribute('data-rows', String(number - 1));
  back.hidden = number === 1;
  const target = steps[number - 1].querySelector('input, .option');
  if (target && focus) target.focus({ preventScroll: true });
}

let stepping;
function cancelStep() {
  clearTimeout(stepping);
  stepping = undefined;
}
document.getElementById('quiz-card').addEventListener('click', event => {
  const option = event.target.closest('.option');
  if (!option || stepping) return;
  if (Number(option.closest('.quiz-step')?.dataset.step) !== current) return;
  option.closest('.options').querySelectorAll('.option').forEach(item => item.setAttribute('aria-pressed', String(item === option)));
  const { name, value } = option.dataset;
  if (name === 'segment') {
    if (answers.segment !== value) answers.extra = answers.kwh = answers.billb = null;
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
  stepping = setTimeout(() => { stepping = undefined; showStep(Math.min(current + 1, steps.length)); }, motion ? 220 : 0);
});
back.addEventListener('click', () => {
  cancelStep();
  showStep(Math.max(1, current - 1));
});
document.getElementById('quiz-form').addEventListener('submit', event => {
  document.getElementById('quiz-plan')?.setAttribute('data-rows', '4');
  event.preventDefault();
  openCalculator(event.currentTarget.elements.q.value);
});

// Lead form: each field is checked when the visitor leaves it, the error sits under the field and clears as soon as it is fixed.
// Sending is connected once the client names where leads go (LEAD_ENDPOINT); until then the page says plainly that this is a demo.
const LEAD_ENDPOINT = '';
const lead = document.getElementById('lead');
const leadDone = document.getElementById('lead-done');
if (!LEAD_ENDPOINT) {
  lead.hidden = true;
  document.querySelector('.estimate-exit').hidden = false;
}
const phoneError = document.getElementById('phone-error');
const consentError = document.getElementById('consent-error');
const phoneOk = () => lead.elements.phone.value.replace(/\D/g, '').length >= 10;
function showError(node, input, text) {
  node.textContent = text;
  node.hidden = !text;
  input.setAttribute('aria-invalid', String(Boolean(text)));
}
lead.elements.phone.addEventListener('blur', () => {
  if (lead.elements.phone.value.trim()) showError(phoneError, lead.elements.phone, phoneOk() ? '' : 'Нужно 10 цифр после +7, например +7 928 000-00-00.');
});
lead.elements.phone.addEventListener('input', () => { if (!phoneError.hidden && phoneOk()) showError(phoneError, lead.elements.phone, ''); });
lead.elements.consent.addEventListener('change', () => { if (lead.elements.consent.checked) showError(consentError, lead.elements.consent, ''); });
lead.addEventListener('submit', async event => {
  event.preventDefault();
  const phoneBad = !phoneOk();
  const consentBad = !lead.elements.consent.checked;
  showError(phoneError, lead.elements.phone, phoneBad ? 'Нужно 10 цифр после +7, например +7 928 000-00-00.' : '');
  showError(consentError, lead.elements.consent, consentBad ? 'Отметьте согласие, без него мы не можем перезвонить.' : '');
  if (phoneBad) { lead.elements.phone.focus(); return; }
  if (consentBad) { lead.elements.consent.focus(); return; }
  const button = lead.querySelector('button[type="submit"]');
  button.disabled = true;
  let sent = false;
  if (LEAD_ENDPOINT) {
    try {
      const fields = new FormData(lead);
      fields.set('mode', mode);
      const reply = await fetch(LEAD_ENDPOINT, { method: 'POST', body: fields });
      sent = reply.ok;
    } catch { sent = false; }
    if (!sent) {
      document.getElementById('lead-status').textContent = 'Заявка не ушла: нет связи с сервером. Попробуйте ещё раз или напишите нам в мессенджер.';
      button.disabled = false;
      return;
    }
  }
  if (sent) reachGoal('lead_sent');
  if (!LEAD_ENDPOINT) {
    leadDone.querySelector('h3').textContent = 'Форма работает в демо-режиме';
    document.getElementById('lead-done-text').textContent = 'Заявка не отправлена. Вы можете сохранить предварительный расчёт в PDF.';
  }
  lead.hidden = true;
  leadDone.hidden = false;
  leadDone.focus();
  button.disabled = false;
});
document.getElementById('lead-again').addEventListener('click', () => {
  leadDone.hidden = true;
  lead.hidden = false;
  lead.elements.phone.focus();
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

// The examples and both price tables share the calculator's rates.
document.getElementById('price-date').textContent = PRICES.updated;
for (const card of document.querySelectorAll('[data-mode-offer]')) {
  const { price } = PRICES[card.dataset.modeOffer];
  card.querySelector('.offer-price span').textContent = format(price);
  for (const row of card.querySelectorAll('tbody tr')) {
    row.cells[1].textContent = format(price * parseInt(row.cells[0].textContent, 10)) + ' ₽';
  }
}

// Business chart: grid price grows at the company's fixed rate (prices.js, tariffGrowth); own energy stays flat.
// Numbers come from prices.js, so the chart follows the company's prices.
const GRID_NOW = PRICES.business.tariff;
// Own energy: station price over everything it makes in lifeYears, with panel wear.
const OWN = Math.round(PRICES.business.price / (PRICES.specificYield * PRICES.lifeYears * (1 - PRICES.degradation / 100 * (PRICES.lifeYears - 1) / 2)) * 10) / 10;
const chart = document.querySelector('.chart-card');
const price = value => (value >= 20 ? String(Math.round(value)) : value.toFixed(1).replace('.0', '').replace('.', ','));
function drawTariff() {
  if (!chart) return;
  const rate = PRICES.tariffGrowth / 100;
  const at = year => GRID_NOW * Math.pow(1 + rate, year);
  const scale = Math.max(40, at(10));
  chart.querySelectorAll('.bar.grid').forEach(bar => {
    const value = at(Number(bar.dataset.year));
    bar.style.setProperty('--k', (value / scale).toFixed(4));
    bar.querySelector('i').textContent = price(value);
  });
  chart.querySelectorAll('.bar.own').forEach(bar => { bar.style.setProperty('--k', Math.max(OWN / scale, 0.03).toFixed(4)); bar.querySelector('i').textContent = price(OWN); });
  const percent = `${PRICES.tariffGrowth}%`;
  document.querySelectorAll('[data-rate-text]').forEach(node => { node.textContent = percent; });
  const later = at(10);
  document.getElementById('rate-note').textContent = `При таком росте через 10 лет киловатт-час из сети будет стоить около ${price(later)} ₽. Средняя стоимость выработки станции за ${PRICES.lifeYears} лет — ${price(OWN)} ₽ за кВт·ч.`;
}
drawTariff();

// Before/after: the range input drives one CSS variable; the divider follows the finger with no easing.
document.querySelectorAll('.before-after').forEach(figure => {
  const range = figure.querySelector('.ba-range');
  const set = value => figure.style.setProperty('--pos', `${value}%`);
  range.addEventListener('input', () => set(range.value));
  if (!motion || !('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < .3) return;
    observer.disconnect();
    figure.classList.add('hint');
  }, { threshold: .3 });
  observer.observe(figure);
  const stopHint = () => {
    observer.disconnect();
    figure.classList.remove('hint');
  };
  for (const event of ['pointerdown', 'keydown', 'focus', 'input']) range.addEventListener(event, stopHint);
});

// Data reveal: charts and numbers start once they reach the screen; anything already scrolled past shows at once.
// A position check on scroll (not only an observer), so nothing can stay blank.
const pending = new Set();
const watch = (element, delay = 0) => {
  if (!motion) return;
  element.style.setProperty('--d', `${delay}ms`);
  pending.add(element);
};
// Only data moves on scroll: the tariff bars, the reserve scale and the numbers. Text and photos are simply there.
if (motion) {
  document.querySelectorAll('.chart-card, .bat, [data-count], .footer').forEach(element => watch(element));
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

// Scroll: header, bottom bar and reveals.
let ticking = false;
function onScroll() {
  ticking = false;
  followDaylight();
  setHeader();
  updateBar();
  revealCheck();
}
window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
window.addEventListener('resize', () => requestAnimationFrame(onScroll));
window.addEventListener('load', onScroll);

// The messenger row is always visible. Closing the notice keeps the menu open.
notice.addEventListener('click', event => {
  if (event.target !== notice) return;
  const r = notice.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) notice.close();
});

// Start: mode from the link, then the visitor's last choice, then "home".
const linkMode = new URLSearchParams(location.search).get('mode');
setMode([linkMode, store.get()].find(v => ['home', 'business'].includes(v)) || 'home');
loadClimate({lat: 47.2357, lon: 39.7015}).then(data => { irradiation = data.irradiation; showDayExample(); }).catch(() => { /* Keep the regional estimate. */ });
answers.segment = mode;
renderQuiz();
showStep(1, false);
onScroll();
