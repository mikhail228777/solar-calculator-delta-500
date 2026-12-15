import {snapshot} from './house-profile.js?v=1';

// The technical drawing shares the exact crop of the architectural photograph.
const hero = document.querySelector('.hero');
const plate = hero.querySelector('.hero-poster');
const overlay = hero.querySelector('.solar-art');
const motionOff = matchMedia('(prefers-reduced-motion: reduce)');
const compact = matchMedia('(max-width:767px)');
const limit = n => Math.min(1, Math.max(0, n));
function frameArtwork() {
  const width = Math.max(plate.clientWidth, plate.clientHeight * 2);
  const height = width / 2;
  const left = (plate.clientWidth - width) * (compact.matches ? .52 : .5);
  const top = plate.offsetTop + (plate.clientHeight - height) * (compact.matches ? .5 : .2);
  Object.assign(overlay.style, {width: width+'px', height: height+'px', left: left+'px', top: top+'px'});
  // Mask just the part of the title hidden behind the roof ridge.
  const title = document.getElementById('h-hero');
  const corner = (x,y) => (left+x*width)+'px calc('+(top+y*height-title.offsetTop)+'px - var(--head-y,0px))';
  title.style.setProperty('--ridge', 'polygon(0 0,100% 0,100% 100%,' +
    (left+.888*width)+'px 100%,' + corner(.888,.262) + ',' + corner(.289,.49) + ',0 100%)');
}
new ResizeObserver(frameArtwork).observe(plate);
frameArtwork();
let pointerX = .42, pointerY = .5, pending = false;
function updateHero() {
  pending = false;
  const offset = motionOff.matches ? 0 : limit(scrollY / hero.offsetHeight);
  hero.querySelector('.roof-point').style.pointerEvents = offset > .12 ? 'none' : '';
  const px = motionOff.matches ? .5 : pointerX;
  const py = motionOff.matches ? .5 : pointerY;
  const travel = offset * 68;
  hero.style.setProperty('--head-y', (travel + (py-.5)*5) + 'px');
  hero.style.setProperty('--head-x', ((px-.5)*10) + 'px');
  hero.style.setProperty('--leaf-x', ((px-.5)*-34) + 'px');
  hero.style.setProperty('--leaf-y', (-travel + (py-.5)*-22) + 'px');
  hero.style.setProperty('--glint', (120 + px*745 + offset*420) + 'px');
  hero.style.setProperty('--trace', limit(offset*3.5));
  hero.style.setProperty('--fade-point', 1-limit(offset*8));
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
      stats.grid ? 'Заряд бережём на ночь. Часть энергии даёт сеть.' :
      stats.pv ? 'Батарея дополняет выработку панелей.' : 'Панели отдыхают. Дом питается от батареи.';
  // A discharge graph must not show the midday charging peak, or vice versa.
  const values = samples.map(s => sensor === 'bat' && s.charging !== stats.charging ? 0 : s[sensor]);
  const peak = Math.max(1, ...values);
  const coords = values.map((value,i) => [4 + i * 10, 76 - 66*value/peak]);
  const path = 'M' + coords.join(' L');
  byId('curve-line').setAttribute('d', path);
  byId('curve-area').setAttribute('d', path+' V76 H4 Z');
  byId('curve-mark').setAttribute('transform','translate('+coords[h][0]+' 0)');
  byId('curve-mark').lastElementChild.setAttribute('cy',coords[h][1]);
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
