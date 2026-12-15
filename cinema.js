import { reserveEstimate } from './scenarios.js?v=1';
import { PRICES } from './prices.js?v=2';
import { calculateSolar, PANEL } from './solar.js?v=4';

const byId = id => document.getElementById(id);
const dialog = byId('film');
const video = dialog.querySelector('video');
const close = dialog.querySelector('button');
const number = n => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
const rubles = n => number(Math.round(n)) + ' ₽';

for (const trigger of document.querySelectorAll('.watch')) {
  trigger.addEventListener('click', () => {
    const home = document.body.dataset.mode === 'home';
    byId('film-title').textContent = home ? 'Станция для дома' : 'Станция для бизнеса';
    byId('film-summary').textContent = 'Визуализация · Станцию подбирают по форме крыши, затенению и дневному расходу энергии. ' +
      (home ? 'При отключении сети резерв обеспечивают гибридный инвертор и аккумулятор.' :
        'Днём цех использует энергию с крыши и покупает меньше электричества из сети.');
    video.src = home ? './media/films/home.mp4' : './media/films/biz.mp4';
    dialog.showModal();
    video.play().catch(() => { /* Keep native controls available if playback requires a second tap. */ });
  });
}
close.addEventListener('click', () => dialog.close());
dialog.addEventListener('click', e => {
  if (e.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
});
dialog.addEventListener('close', () => {
  video.pause();
  video.removeAttribute('src');
  video.load();
});

function setMeter(input, value) {
  input.style.setProperty('--position', (input.value - input.min) / (input.max - input.min) * 100 + '%');
  input.setAttribute('aria-valuetext', value);
}

const consumption = byId('usage-example');
const examples = {
  home: { min: 100, max: 1500, step: 50, value: 500 },
  business: { min: 1000, max: 30000, step: 500, value: 9500 }
};
let current;
export function showSavings(mode, kw, site, irradiation) {
  const profile = examples[mode];
  const p = PRICES[mode];
  const sizes = mode === 'home' ? [3, 5, 10] : [30, 50, 100];
  const options = [...document.querySelectorAll('.size-options button')];
  profile.selected ??= kw;
  const home = mode === 'home';
  if (current !== mode) {
    const { min, max, step, value } = profile;
    Object.assign(consumption, { min, max, step, value });
    const scale = consumption.nextElementSibling;
    scale.firstElementChild.textContent = number(profile.min) + ' кВт·ч';
    scale.lastElementChild.textContent = number(profile.max) + ' кВт·ч';
    current = mode;
  }
  byId('example-intro').textContent = 'Сравните три станции при одном и том же расходе. Для примера берём тариф ' + number(p.tariff) + ' ₽ за кВт·ч.';
  byId('example-method').textContent = (irradiation ?
    'Используем данные NASA POWER для южного ската с наклоном ' + site.tilt + '° и потерями 14%. ' :
    'Упрощённая оценка по выработке ' + number(PRICES.specificYield) + ' кВт·ч в год на 1 кВт мощности. ') +
    'Для собственных нужд учитываем до ' + p.selfUse + '% выработки, максимум ' + PRICES.maxCoverage +
    '% расхода ' + (irradiation ? 'за каждый месяц.' : 'за год.');
  function update() {
    const kw = profile.selected;
    const count = kw / PANEL.kilowatts;
    const array = byId('array-plan');
    if (array.childElementCount !== count) {
      const rows = home ? 2 : count / 20;
      const cols = count / rows;
      array.style.setProperty('--cols', cols);
      array.style.setProperty('--rows', rows);
      array.replaceChildren(...Array.from({ length: count }, (_, i) => {
        const panel = document.createElement('i');
        panel.style.setProperty('--delay', (i % cols + Math.floor(i / cols)) * 18 + 'ms');
        return panel;
      }));
      byId('array-count').textContent = count + ' × ' + PANEL.watts + ' Вт = ' + kw + ' кВт';
    }
    const cost = kw * p.price;
    byId('example-size').textContent = kw + ' кВт';
    options.forEach((button, i) => button.setAttribute('aria-pressed', String(kw === sizes[i])));
    const monthly = consumption.valueAsNumber;
    profile.value = monthly;
    const before = monthly * p.tariff;
    const selfUse = p.selfUse / 100;
    const maxShare = PRICES.maxCoverage / 100;
    const saving = irradiation ? calculateSolar(irradiation, {
      ...site, panels: kw / PANEL.kilowatts, consumption: monthly, tariff: p.tariff, cost, selfUse, maxShare
    }).saving : Math.min(PRICES.specificYield * kw * selfUse, monthly * 12 * maxShare) * p.tariff;
    const label = number(monthly) + ' кВт·ч';
    byId('usage-value').textContent = label;
    setMeter(consumption, label);
    byId('saved-year').textContent = '≈ ' + rubles(saving);
    byId('bill-before').textContent = rubles(before);
    byId('bill-after').textContent = rubles(before - saving / 12);
    document.querySelector('.bill-track i').style.width = 100 * (1 - saving / (12 * before)) + '%';
    byId('array-cost').textContent = rubles(cost);
    const years = Math.round(cost / saving * 10) / 10;
    const unit = { one: 'год', few: 'года', many: 'лет', other: 'года' }[new Intl.PluralRules('ru').select(years)];
    byId('break-even').textContent = '≈ ' + number(years) + ' ' + unit;
    byId('example-link').hash = 'mode=' + mode + (home ? '&kwh=' : '&kwhb=') + monthly;
  }
  options.forEach((button, i) => {
    button.textContent = sizes[i] + ' кВт';
    button.onclick = () => {
      profile.selected = sizes[i];
      update();
    };
  });
  consumption.oninput = update;
  update();
}

const load = byId('load-example');
function backup() {
  const battery = document.querySelector('[name="storage"]:checked');
  const img = document.querySelector('.reserve-preview img');
  const src = './media/bat-' + battery.dataset.image + '.webp';
  if (img.getAttribute('src') !== src) img.src = src;
  const label = number(load.valueAsNumber) + ' Вт';
  byId('load-value').textContent = label;
  setMeter(load, label);
  const manual = document.querySelector('[name="load-mode"]:checked').value === 'manual';
  byId('manual-load').hidden = !manual;
  byId('devices').hidden = manual;
  const watts = manual ? load.valueAsNumber : Array.from(byId('devices').querySelectorAll(':checked'))
    .reduce((sum, item) => sum + Number(item.value), 0);
  const target = Number(byId('duration').value);
  const estimate = reserveEstimate(Number(battery.value), watts, target);
  byId('device-total').textContent = number(watts) + ' Вт';
  byId('hours').textContent = estimate ? '≈ ' + number(Math.round(estimate.hours * 10) / 10) + ' ч' : '—';
  byId('reserve-note').textContent = estimate
    ? 'На ' + target + ' ч при нагрузке ' + number(watts) + ' Вт нужно около ' + number(estimate.required) + ' кВт·ч. ' +
      (estimate.enough ? 'По расчёту заряда хватит.' : 'Выберите батарею большей ёмкости или уменьшите нагрузку.')
    : 'Выберите хотя бы один прибор или укажите мощность вручную.';
}
document.querySelector('.battery').addEventListener('input', backup);
backup();
