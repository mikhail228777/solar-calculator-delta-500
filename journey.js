import { heroScroll } from './hero-scroll.js?v=1';
import {snapshot} from './house-profile.js?v=1';

// The technical drawing shares the exact crop of the architectural photograph.
const hero = document.querySelector('.hero');
const motionOff = matchMedia('(prefers-reduced-motion: reduce)');
const limit = n => Math.min(1, Math.max(0, n));
const frame = hero.querySelector('.estate-frame');
const titleMask = hero.querySelector('.sky-title');
// The mask stays pinned to the roof while the H1 moves independently.
const roofEdge = [[1774,510],[1720,455],[1642,312],[1271,193],[934,209],[454,353],[445,361],[0,361]];
function frameArtwork() {
  // Pin the start of the 3D flight to the centre of the same ten SVG modules.
  frame.style.setProperty('--frame-left',(hero.offsetWidth*.5 - frame.offsetWidth*.588)+'px');
  const ridge = roofEdge.map(([x,y]) =>
    (frame.offsetLeft + frame.offsetWidth*x/1774) + 'px ' +
    (frame.offsetTop + frame.offsetHeight*y/887) + 'px');
  titleMask.style.setProperty('--ridge', 'polygon(0 0,100% 0,' + ridge.join(',') + ')');
  const skyX = (hero.offsetWidth * .135 - frame.offsetLeft) * 1774 / Math.max(frame.offsetWidth,1);
  frame.querySelector('.sky-track').setAttribute('transform', 'translate(' + skyX + ' 0)');
  hero.style.setProperty('--pin-x', (frame.offsetLeft + frame.offsetWidth * 1094 / 1774) + 'px');
  hero.style.setProperty('--pin-y', (frame.offsetTop + frame.offsetHeight * 267 / 887) + 'px');
}
new ResizeObserver(frameArtwork).observe(frame);
window.addEventListener('resize', frameArtwork);
frameArtwork();
let pointerX = .42, pointerY = .5, pending = false;
function updateHero() {
  pending = false;
  const offset = motionOff.matches ? 0 : limit(scrollY / hero.offsetHeight);
  const { travel: lift } = heroScroll(scrollY, innerHeight);
  const label = motionOff.matches ? 1 : 1 - limit(lift / 44);
  hero.querySelector('.roof-point').style.pointerEvents = label === 0 ? 'none' : '';
  const px = motionOff.matches ? .5 : pointerX;
  const py = motionOff.matches ? .5 : pointerY;
  const travel = offset * Math.min(115,hero.offsetHeight*.145);
  hero.style.setProperty('--head-y', (travel + (py-.5)*5) + 'px');
  hero.style.setProperty('--head-x', ((px-.5)*10) + 'px');
  hero.style.setProperty('--glint', (120 + px*745 + offset*420) + 'px');
  hero.style.setProperty('--trace', limit(offset*3.5));
  hero.style.setProperty('--fade-point', label);
}
function scheduleHero() {
  if (!pending) { pending = true; requestAnimationFrame(updateHero); }
}
hero.addEventListener('pointermove', e => {
  if (motionOff.matches || e.pointerType !== 'mouse') return;
  pointerX = e.clientX / hero.clientWidth;
  pointerY = (e.clientY + scrollY) / hero.offsetHeight;
  scheduleHero();
});
hero.addEventListener('pointerleave', () => {pointerX = .42; pointerY = .5; scheduleHero();});
window.addEventListener('scroll', () => {
  if (scrollY < hero.offsetHeight + innerHeight) scheduleHero();
}, {passive:true});
motionOff.addEventListener('change', scheduleHero);
window.addEventListener('resize', scheduleHero);
updateHero();

const monitor = document.getElementById('monitor');
const byId = id => document.getElementById(id);
const hour = byId('solar-hour');
const cut = byId('cut-power');
const sensors = [...monitor.querySelectorAll('[data-sensor]')];
const channels = [...monitor.querySelectorAll('[data-channel]')];
const times = [...monitor.querySelectorAll('[data-hour]')];
const units = n => (n/10).toFixed(1).replace('.', ',') + ' кВт';
let sensor = 'pv';
function display() {
  const h = hour.valueAsNumber;
  const time = String(h).padStart(2,'0') + ':00';
  const samples = Array.from({length:24}, (_, i) => snapshot(i, cut.checked));
  const stats = samples[h];
  monitor.dataset.phase = h<6 || h>19 ? 'night' : h<9 || h>16 ? 'dusk' : 'day';
  monitor.style.setProperty('--sun-x', (limit((h-5)/15)*72+9)+'%');
  monitor.classList.toggle('drawing', !stats.charging);
  monitor.classList.toggle('importing', stats.grid>0);
  monitor.classList.toggle('isolated', cut.checked);
  for (const circuit of monitor.querySelectorAll('.circuit')) {
    for (const pulse of circuit.getAnimations()) pulse.currentTime = 0;
  }
  for (const channel of channels) {
    channel.setAttribute('aria-pressed', String(channel.dataset.channel === sensor));
  }
  for (const point of sensors) {
    const key = point.dataset.sensor;
    const label = {pv:'Крыша',load:'Дом',bat:'Батарея'}[key];
    point.setAttribute('aria-pressed', String(key === sensor));
    point.firstElementChild.textContent = key === sensor ? label+' · '+units(stats[key]) : label;
  }
  for (const option of times) option.setAttribute('aria-pressed', String(Number(option.dataset.hour) === h));
  byId('hour-text').textContent = byId('phone-time').textContent = time;
  hour.setAttribute('aria-valuetext',time);
  const chart = byId('chart-hour');
  chart.value = h;
  chart.setAttribute('aria-valuetext',time);
  const fraction = limit((h-6)/14);
  const night = monitor.dataset.phase === 'night';
  const altitude = night ? 100 : 161 - 65*Math.sin(Math.PI*fraction);
  const horizontal = night ? 284 : 230 + 87*fraction;
  byId('app-sun').setAttribute('transform', 'translate('+horizontal+' '+altitude+')');
  byId('system-state').textContent = cut.checked ? 'Резервная линия' : 'Сеть подключена';
  const mode = stats.charging ? 'Заряд' : 'Разряд';
  byId('battery-label').textContent = mode;
  byId('screen-label').textContent = {pv:'Солнечные панели',load:'Потребление дома',bat:mode+' батареи',grid:'Потребление из сети'}[sensor];
  byId('screen-value').textContent = units(stats[sensor]);
  byId('gen-kw').textContent = units(stats.pv);
  byId('home-kw').textContent = units(stats.load);
  byId('bat-kw').textContent = units(stats.bat);
  byId('grid-kw').textContent = cut.checked ? 'Нет сети' : units(stats.grid);
  byId('energy-tip').textContent = cut.checked
    ? 'Работает резервная линия. ' + (stats.charging ? 'Избыток уходит в батарею.' : 'Батарея питает нужные приборы.')
    : stats.charging ? 'Солнце питает дом и заряжает батарею.' :
      stats.grid ? 'Батарея отдаёт энергию. Остальное поступает из сети.' :
      stats.pv ? 'Батарея дополняет выработку панелей.' : 'Панели отдыхают. Дом питается от батареи.';
  // A discharge graph must not show the midday charging peak, or vice versa.
  const values = samples.map(s => sensor === 'bat' && s.charging !== stats.charging ? 0 : s[sensor]);
  const peak = Math.max(1, ...values);
  const coords = values.map((value,i) => [4 + i * 10, 76 - 66*value/peak]);
  drawChart(coords, h);
  monitor.style.setProperty('--hour-glint', (h/23*90-45) + '%');
}

// Interpolate the actual 24 samples on channel changes. Scrubbing stays under
// the finger and the marker always sits on the currently displayed curve.
let rendered, animation;
function drawChart(target, hourIndex) {
  cancelAnimationFrame(animation);
  const from = rendered || target;
  function paint(points) {
    rendered = points;
    const path = 'M' + points.join(' L');
    byId('curve-line').setAttribute('d', path);
    byId('curve-area').setAttribute('d', path+' V76 H4 Z');
    const [x,y] = points[hourIndex];
    byId('curve-mark').setAttribute('transform','translate('+x+' 0)');
    byId('curve-mark').querySelectorAll('circle').forEach(circle => circle.setAttribute('cy',y));
  }
  if (motionOff.matches || from.every((point,i) => point[1] === target[i][1])) return paint(target);
  const start = performance.now();
  function step(now) {
    const t = limit((now-start)/340);
    if (t >= 1 || motionOff.matches) return paint(target);
    paint(target.map(([x,y],i) => [x,y + (from[i][1]-y)*(1-t)**3]));
    animation = requestAnimationFrame(step);
  }
  step(start);
}
times.forEach(b => b.addEventListener('click', () => {hour.value = b.dataset.hour; display();}));
[...sensors, ...channels].forEach(b => b.addEventListener('click', () => {
  sensor = b.dataset.sensor || b.dataset.channel;
  display();
}));
hour.addEventListener('input', display);
cut.addEventListener('change', display);
byId('chart-hour').addEventListener('input', event => {
  hour.value = event.target.value;
  display();
});
display();
new IntersectionObserver(([entry]) => monitor.classList.toggle('awake', entry.isIntersecting)).observe(monitor);

// A deliberate tap plays 24 illustrative samples. Any manual input takes over.
const run = monitor.querySelector('.day-run');
let clock, paused = false;
function running(active) {
  clearInterval(clock);
  run.classList.toggle('running', active);
  const title = active ? 'Приостановить показ суток' : paused ? 'Продолжить показ суток' : 'Показать сутки';
  run.title = title;
  run.setAttribute('aria-label', title);
  run.querySelector('span').textContent = active ? 'Пауза' : 'Сутки';
  for (const id of ['screen-value','energy-tip']) byId(id).setAttribute('aria-live', active ? 'off' : 'polite');
}
run.addEventListener('click', () => {
  if (run.classList.contains('running')) {
    paused = true;
    return running(false);
  }
  if (!paused) hour.value = 0;
  paused = false;
  running(true);
  display();
  clock = setInterval(() => {
    hour.stepUp();
    display();
    if (hour.valueAsNumber === 23) running(false);
  }, 490);
});
function interruptDay() {
  if (!paused && !run.classList.contains('running')) return;
  paused = false;
  running(false);
}
for (const item of [...times,...channels,...sensors]) item.addEventListener('click',interruptDay);
for (const input of [hour,cut,byId('chart-hour')]) input.addEventListener('input',interruptDay);
cut.addEventListener('change', interruptDay);
document.addEventListener('visibilitychange', () => { if (document.hidden) interruptDay(); });
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) interruptDay();
}).observe(monitor.querySelector(".smartphone"));
