import { reserveEstimate, durationLabel, remainingReserve } from './scenarios.js?v=2';

// An evening without the grid: every appliance in the photograph is a switch,
// and the room stays lit only while the battery has charge.
const room = document.getElementById('reserve');
const $ = id => document.getElementById(id);
const devices = [...room.querySelectorAll('input[data-lit]')];
const lights = [...room.querySelectorAll('img[data-lit]')];
const outage = $('outage');
const play = room.querySelector('.room-play');
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const watts = list => list.reduce((sum, device) => sum + Number(device.value), 0);
const name = device => device.closest('label').querySelector('b').textContent;

function show(changed) {
  const kwh = Number(room.querySelector('[name=storage]:checked').value);
  const on = devices.filter(device => device.checked);
  const load = watts(on);
  const hours = reserveEstimate(kwh, load, 1)?.hours;
  const time = outage.valueAsNumber;
  const left = hours ? remainingReserve(hours, time) : 1;
  const dead = left === 0;
  room.classList.toggle('dead', dead);
  lights.forEach(light => light.classList.toggle('on', !dead && on.some(device => device.dataset.lit === light.dataset.lit)));
  room.classList.toggle('lamp-off', dead || !on.some(device => device.dataset.lit === 'lamp'));
  $('hours').textContent = hours ? '≈ ' + durationLabel(hours) : '—';

  const passed = time ? durationLabel(time) : '0 ч';
  const percent = Math.ceil(left * 100) + '%';
  $('outage-value').textContent = passed;
  $('charge-left').textContent = percent;
  outage.style.setProperty('--position', time / outage.max * 100 + '%');
  outage.setAttribute('aria-valuetext', passed + ', заряд ' + percent);
  room.style.setProperty('--left', left);
  room.classList.toggle('low', left < .2);

  let note = 'Сейчас включено ' + load.toLocaleString('ru-RU') + ' Вт.';
  if (!hours) note = 'Включите хотя бы один прибор.';
  else if (dead) note = 'Заряд кончился. Выключите лишнее или возьмите батарею больше.';
  else if (changed) {
    // What this one switch costs, in hours of light.
    const without = reserveEstimate(kwh, load + (changed.checked ? -1 : 1) * changed.value, 1)?.hours;
    if (without) note = name(changed) + (changed.checked ? ': минус ' : ' выключен: плюс ') + durationLabel(Math.abs(hours - without)) + ' работы.';
  }
  if ($('reserve-note').textContent !== note) $('reserve-note').textContent = note;
  return { hours, dead };
}

let frame = 0;
function stop() {
  cancelAnimationFrame(frame);
  frame = 0;
  play.setAttribute('aria-pressed', 'false');
  play.querySelector('span').textContent = 'Пустить время';
}
play.addEventListener('click', () => {
  if (frame) return stop();
  const { hours, dead } = show();
  if (dead || outage.value === outage.max) outage.value = 0;
  // Stop just after the lights go out, or at the end of the day.
  const end = Math.min(Number(outage.max), Math.ceil((hours || 24) * 4 + 1) / 4);
  if (quiet.matches) {
    outage.value = end;
    show();
    return;
  }
  play.setAttribute('aria-pressed', 'true');
  play.querySelector('span').textContent = 'Остановить';
  const from = outage.valueAsNumber;
  const start = performance.now();
  const tick = now => {
    // Three hours pass every second.
    outage.value = Math.min(end, from + Math.max(0, now - start) / 1000 * 3);
    show();
    if (outage.valueAsNumber >= end) stop();
    else frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
});
room.addEventListener('input', event => {
  if (frame) stop();
  // After a blackout the next choice starts a new evening with a full battery.
  if (event.target !== outage && room.classList.contains('dead')) outage.value = 0;
  show(devices.includes(event.target) ? event.target : null);
});
show();
