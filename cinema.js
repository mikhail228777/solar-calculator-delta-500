import { reserveEstimate, durationLabel, remainingReserve, billOptions, smallerOption } from './scenarios.js?v=2';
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
    if (trigger.dataset.film === 'install') {
      byId('film-title').textContent = 'Монтаж панели';
      byId('film-summary').textContent = 'Визуализация · Монтажники выравнивают панель на направляющих перед фиксацией.';
      video.poster = './media/details/install.webp';
      video.src = './media/films/install.mp4';
    } else {
      video.removeAttribute('poster');
      video.src = home ? './media/films/home.mp4' : './media/films/biz.mp4';
    }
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

export function monthlyBars(values) {
  const max = Math.max(1,...values);
  const plot = byId('output-plot');
  plot.hidden = false;
  plot.replaceChildren(...values.map((value,month) => {
    const bar = document.createElement('i');
    bar.style.setProperty('--month', month);
    bar.style.height = (100 * value / max) + '%';
    return bar;
  }));
}

const consumption = byId('usage-example');
const examples = {
  home: { units: 'bill', value: 3500, ranges: {bill:[500,21000,100], kwh:[70,3000,10]} },
  business: { units: 'bill', value: 50000, ranges: {bill:[10000,375000,500], kwh:[800,30000,100]} }
};
export function showSavings(mode, kw, site, irradiation) {
  const profile = examples[mode];
  const p = PRICES[mode];
  const sizes = mode === 'home' ? [3, 5, 10] : [30, 50, 100];
  const options = [...document.querySelectorAll('.size-options button')];
  profile.selected ??= kw;
  const home = mode === 'home';
  const display = n => profile.units === 'bill' ? rubles(n) : number(n) + ' кВт·ч';
  const units = [...document.querySelectorAll('[data-units]')];
  function setup() {
    const [min,max,step] = profile.ranges[profile.units];
    Object.assign(consumption, { min, max, step, value:profile.value });
    const scale = consumption.nextElementSibling;
    scale.firstElementChild.textContent = display(min);
    scale.lastElementChild.textContent = display(max);
    byId('usage-title').textContent = profile.units === 'bill' ? 'Платёж в месяц' : 'Расход в месяц';
    units.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.units===profile.units)));
  }
  units.forEach(b => b.onclick = () => {
    const next = b.dataset.units;
    if (profile.units === next) return;
    profile.source ??= {units:profile.units, value:profile.value};
    profile.value = next === profile.source.units ? profile.source.value : next === 'bill' ? profile.value * p.tariff : profile.value / p.tariff;
    profile.units = next;
    setup();
    update();
  });
  setup();
  byId('example-intro').textContent = 'Выберите мощность и передвиньте ползунок, чтобы сравнить счета. ' + (home
    ? 'Батареи считаем отдельно.'
    : 'Пример для предприятия с дневной нагрузкой.') +
    ' Тариф в примере — ' + number(p.tariff) + ' ₽ за кВт·ч.';
  byId('example-method').textContent = (irradiation ?
    'Пример для Ростова-на-Дону. Используем данные NASA POWER для южного ската с наклоном ' + site.tilt + '° и потерями 14%. ' :
    'Упрощённая оценка по выработке ' + number(PRICES.specificYield) + ' кВт·ч в год на 1 кВт мощности. ') +
    'Для собственных нужд учитываем до ' + p.selfUse + '% выработки, максимум ' + PRICES.maxCoverage +
    '% расхода ' + (irradiation ? 'за каждый месяц.' : 'за год.');
  const perKw = irradiation
    ? calculateSolar(irradiation, {...site, panels:1 / PANEL.kilowatts}).monthly
    : Array(12).fill(PRICES.specificYield / 12);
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

    byId('example-size').textContent = kw + ' кВт';
    options.forEach((button, i) => button.setAttribute('aria-pressed', String(kw === sizes[i])));
    const monthly = profile.units === 'bill' ? profile.value / p.tariff : profile.value;
    const before = monthly * p.tariff;
    const selfUse = p.selfUse / 100;
    const maxShare = PRICES.maxCoverage / 100;
    const offers = billOptions(sizes, perKw, {...p, consumption:monthly, selfUse, maxShare});
    const selected = offers.find(item => item.kw === kw);
    const {cost, saving} = selected;
    const smaller = smallerOption(offers, selected);
    const tip = byId('economy-tip');
    tip.parentElement.hidden = !smaller;
    byId('smaller').onclick = null;
    if (smaller) {
      tip.textContent = 'При таком расходе ' + smaller.kw + ' кВт дадут около ' +
        rubles(smaller.saving) + ' экономии за год. Станция дешевле на ' + rubles(cost - smaller.cost) + '.';
      byId('smaller').textContent = 'Сравнить с ' + smaller.kw + ' кВт';
      byId('smaller').onclick = () => {
        profile.selected = smaller.kw;
        update();
        options[sizes.indexOf(smaller.kw)].focus({preventScroll:true});
      };
    }
    const label = display(profile.value);
    byId('usage-value').textContent = label;
    setMeter(consumption, label);
    byId('saved-year').textContent = '≈ ' + rubles(saving);
    if (!home) {
      monthlyBars(selected.monthly);
      byId('output-kwh').textContent = '≈ ' + number(Math.round(saving));
      byId('output-size').textContent = 'Пример · ' + kw + ' кВт · ' + rubles(before) + '/мес.';
    }
    byId('bill-before').textContent = rubles(before);
    byId('bill-after').textContent = rubles(before - saving / 12);
    const share = saving / (12 * before);
    byId('saved-month').textContent = '≈ ' + rubles(saving / 12);
    byId('bill-percent').textContent = '−' + number(Math.round(share * 100)) + '%';
    document.querySelector('.bill-track i').style.width = 100 * (1 - share) + '%';
    byId('array-cost').textContent = rubles(cost);
    const years = Math.round(cost / saving * 10) / 10;
    const unit = { one: 'год', few: 'года', many: 'лет', other: 'года' }[new Intl.PluralRules('ru').select(years)];
    byId('break-even').textContent = '≈ ' + number(years) + ' ' + unit;
    const params = new URLSearchParams({mode});
    const origin = profile.source || profile;
    params.set(origin.units + (home ? '' : 'b'), String(origin.value));
    byId('example-link').hash = params.toString();
    byId('end-estimate').hash = params.toString();
    params.set('input','dims');
    byId('example-dims').hash = params.toString();
  }
  options.forEach((button, i) => {
    button.textContent = sizes[i] + ' кВт';
    button.onclick = () => {
      profile.selected = sizes[i];
      update();
    };
  });
  consumption.oninput = () => { profile.value = consumption.valueAsNumber; profile.source = null; update(); };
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
  byId('hours').textContent = estimate ? '≈ ' + durationLabel(estimate.hours) : '—';
  drawCharge(estimate?.hours, target);
  byId('reserve-note').textContent = estimate
    ? 'На ' + target + ' ч при нагрузке ' + number(watts) + ' Вт нужно около ' + number(estimate.required) + ' кВт·ч. ' +
      (estimate.enough ? 'По расчёту заряда хватит.' : 'Выберите батарею большей ёмкости или уменьшите нагрузку.')
    : 'Выберите хотя бы один прибор или укажите мощность вручную.';
}
document.querySelector('.battery').addEventListener('input', backup);
backup();

function drawCharge(hours, target) {
  const left = remainingReserve(hours, target);
  const svg = document.querySelector('#charge-profile svg');
  svg.style.visibility = left === null ? 'hidden' : 'visible';
  byId('charge-status').textContent = left === null ? 'Задайте нагрузку' :
    'Через ' + target + ' ч останется ' + Math.floor(left * 100) + '% запаса';
  if (left === null) return;
  const horizon = Math.ceil(Math.max(hours, target));
  const x = t => 37 + 267 * t / horizon;
  const end = x(hours);
  byId('charge-fill').setAttribute('d', 'M37 18L' + end + ' 126H37Z');
  byId('charge-line').setAttribute('d', 'M37 18L' + end + ' 126H304');
  byId('charge-guide').setAttribute('d', 'M' + x(target) + ' 18V126');
  byId('charge-dot').setAttribute('cx', x(target));
  byId('charge-dot').setAttribute('cy', 126 - 108 * left);
  byId('charge-end').textContent = horizon + ' ч';
}
