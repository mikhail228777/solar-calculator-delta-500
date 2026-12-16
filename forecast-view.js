import { assumptions, readForecast, horizons, project } from './forecast.js?v=1';

const rub = value => value === null ? '—' : Math.round(value).toLocaleString('ru-RU') + ' ₽';
const number = n => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
const byId = id => document.getElementById(id);
const entries = Object.entries(assumptions);

export function mountForecast(onChange) {
  const params = new URLSearchParams(location.hash.slice(1));
  let values = readForecast(params);
  let rows, current, inputs;
  const form = byId('forecast-fields');
  const slider = byId('forecast-year');
  const chart = byId('forecast-plot');
  const table = byId('forecast-rows');
  const status = byId('forecast-status');
  const note = byId('forecast-note');
  const year = Number(params.get('year'));
  if (Number.isInteger(year) && year >= 1 && year <= 25) slider.value = year;

  form.innerHTML = entries.map(([key, spec]) => `<label>${spec.label}
    <input name="${key}" type="number" step="any" min="${spec.min}" max="${spec.max}"
      value="${values[key] ?? ''}" ${key === 'reserve' ? 'placeholder="Из сметы"' : 'required'}></label>`).join('');

  function renderYear() {
    const row = rows[slider.valueAsNumber - 1];
    byId('forecast-index').textContent = row.year;
    slider.setAttribute('aria-valuetext', `Год ${row.year} из 25`);
    byId('forecast-totals').innerHTML = `
      <div>Снижение счетов<b>${rub(row.gross)}</b></div>
      <div>Итог без резерва<b>${rub(row.net)}</b></div>
      <div>С резервом<b>${row.backup === null ? 'Нужна смета' : rub(row.backup)}</b></div>`;
    chart.querySelectorAll('g').forEach((group, i) => group.classList.toggle('chosen', i === row.year - 1));
  }

  function render() {
    rows = project(current, inputs, values);
    const { growth, wear, service, reserve } = values;
    byId('forecast-method').textContent = `Первый год — ${number(inputs.tariff)} ₽/кВт·ч. Изменение тарифа ${number(growth)}% в год, снижение мощности ${number(wear)}% в год. Обслуживание — ${rub(service)} в год. `
      + (reserve === null ? 'Для сравнения с резервом введите доплату из сметы.' : `Доплата за резерв — ${rub(reserve)}.`);
    const first = rows.find(row => row.net >= 0);
    byId('forecast-break').textContent = first
      ? `Впервые без убытка к концу ${first.year}-го года без резерва.`
      : 'За 25 лет станция без резерва при этих условиях не окупается.';
    const low = Math.min(0, ...rows.map(r => r.backup ?? r.net));
    const high = Math.max(0, ...rows.map(r => r.net));
    const y = n => 10 + 140 * (high - n) / (high - low || 1);
    const zero = y(0);
    chart.innerHTML = `<svg viewBox="0 0 500 180" role="img" aria-label="Итог по годам после расходов. Значения доступны под графиком.">
      <line x1="0" x2="500" y1="${zero}" y2="${zero}" stroke="#67766c"/>
      ${rows.map(({ year, net, backup }, i) => `<g transform="translate(${i * 20},0)">
        <rect x="3" width="14" y="${Math.min(zero, y(net))}" height="${Math.abs(zero - y(net))}" rx="2" fill="${net < 0 ? '#826249' : '#186748'}"/>
        ${backup === null ? '' : `<path d="M1 ${y(backup)}h18" stroke="#151e17" stroke-width="3"/>`}
        ${year === 1 || year % 5 === 0 ? `<text x="10" y="174" text-anchor="middle" fill="#455348" font-size="16">${year}</text>` : ''}
      </g>`).join('')}</svg>`;
    note.textContent = 'Столбцы показывают итог без резерва. Ниже линии нуля расходы ещё не окупились.'
      + (reserve === null ? '' : ' Чёрные отметки показывают итог с резервом.');
    table.innerHTML = horizons.map(n => {
      const row = rows[n - 1];
      return `<tr><th scope="row">${n}</th><td>${rub(row.net)}</td><td>${rub(row.backup)}</td></tr>`;
    }).join('');
    renderYear();
  }

  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('input', () => {
    const invalid = form.querySelector(':invalid');
    status.hidden = !invalid;
    if (invalid) {
      status.textContent = `Проверьте значение. Допустимо от ${invalid.min} до ${number(+invalid.max)}. Пока показан последний верный расчёт.`;
      return;
    }
    values = readForecast(new FormData(form));
    render();
    onChange();
  });
  slider.addEventListener('input', () => { renderYear(); onChange(); });
  chart.addEventListener('click', event => {
    const box = chart.getBoundingClientRect();
    slider.value = Math.floor((event.clientX - box.left) * 25 / box.width) + 1;
    renderYear();
    onChange();
  });

  return {
    update(quote, site) {
      current = quote;
      inputs = site;
      render();
    },
    save(params) {
      for (const [key, spec] of entries) {
        if (values[key] !== spec.initial) params.set(key, values[key]);
      }
      if (slider.value !== '10') params.set('year', slider.value);
    }
  };
}
