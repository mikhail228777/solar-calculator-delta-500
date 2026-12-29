import { mountForecast } from './forecast-view.js?v=1';
import { SHIFTS, solarWeights, balance, applyBalance } from './energy-balance.js?v=1';
import { quote } from './scenarios.js?v=1';
import { calculateSolar, PANEL, panelSpec } from './solar.js?v=4';
import { loadClimate, localCity, searchAddresses } from './providers.js';
import {
  layoutPanels, manualShape, planArea, resizeShape, shapeCenter, shapeCorners, shapeDepth, shapeFromPoints,
  shapeHandles, toLocal, winterNoonElevation, designSunElevation, FLAT_TILT, SHAPE_POINTS, EDGE
} from './geometry.js?v=6';
import { PRICES } from './prices.js?v=2';

// Prices, tariffs and limits live in prices.js so the company can change them without touching the code.
const MODES = { home: PRICES.home, business: PRICES.business };
const SYSTEM_LOSS = 0.14;
const MAX_COVERAGE = PRICES.maxCoverage / 100; // model assumption for monthly self-consumption
const BASE_KWH = 150;
const KWH_PER_M2 = 2;
const BATTERY_KWH = 5;
const BATTERY_USABLE = 0.9;
const DISCHARGE_EFFICIENCY = 0.9;
const BACKUP_LOAD_KW = 1;
const NIGHT_SHARE = 0.5;
const forecast = mountForecast(writeHash);
const HOME_GRID_KW = 50; // estimate threshold, not a connection entitlement
const BUSINESS_GRID_KW = 150; // and for businesses
const DRAW_MIN_ZOOM = 18;
const MAX_DRAWN_PANELS = 3000;
const START = { lat: 47.2357, lng: 39.7015 };
const MONTH_SHORT = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
const MONTH_LETTER = ['Я', 'Ф', 'М', 'А', 'М', 'И', 'И', 'А', 'С', 'О', 'Н', 'Д'];
const MONTH_FULL = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const DIRECTIONS = ['север', 'северо-восток', 'восток', 'юго-восток', 'юг', 'юго-запад', 'запад', 'северо-запад'];

const $ = id => document.getElementById(id);
const fmt = (value, digits = 0) => value.toLocaleString('ru-RU', { maximumFractionDigits: digits });
const money = value => fmt(Math.round(value));
const energy = value => fmt(Math.round(value));
const icon = (name, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const escapeHtml = text => text.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const direction = azimuth => DIRECTIONS[Math.round(((azimuth % 360) + 360) % 360 / 45) % 8];
const facesNorth = azimuth => azimuth > 292.5 || azimuth < 67.5;

function plural(value, [one, few, many]) {
  const n = Math.abs(Math.round(value));
  if (n % 100 >= 11 && n % 100 <= 14) return many;
  if (n % 10 === 1) return one;
  return n % 10 >= 2 && n % 10 <= 4 ? few : many;
}

function years(value) {
  if (value >= 10) {
    const rounded = Math.round(value);
    return `${rounded} ${plural(rounded, ['год', 'года', 'лет'])}`;
  }
  const rounded = Math.round(value * 2) / 2;
  return Number.isInteger(rounded) ? `${rounded} ${plural(rounded, ['год', 'года', 'лет'])}` : `${fmt(rounded, 1)} года`;
}

function parseNumber(text) {
  const value = Number(String(text).replace(/[\s ]/g, '').replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? value : null;
}

const state = {
  panel: PANEL,
  points: [],
  shape: null,
  layout: null,
  roof: 'gable',
  hipShape: 'tri',
  tilt: 30,
  mode: 'home',
  shift: '',
  bill: null,
  kwh: null,
  kwhBusiness: null,
  billBusiness: null,
  houseArea: null,
  tariff: null,
  price: null,
  selfUse: null,
  panels: null,
  chosen: null,
  alternative: null,
  here: null,
  shown: false
};

const shapeKind = () => (state.roof === 'hip' ? state.hipShape : 'rect');
const neededPoints = () => SHAPE_POINTS[shapeKind()];
const blocked = () => Boolean(state.layout && state.layout.roof === 'pitched' && facesNorth(state.layout.azimuth));

// ---------- Map ----------
// The map view is created once the Yandex (or fallback) API has loaded; until then it is null.
let view = null;

function setHint(text) {
  if ($('draw-hint').textContent !== text) $('draw-hint').textContent = text;
}

function updateHint() {
  const kind = shapeKind();
  const n = state.points.length;
  const target = state.mode === 'home' ? 'дом' : 'здание';
  const flat = state.roof === 'flat';
  if (!view) return setHint(document.documentElement.dataset.map === 'none'
    ? 'Можно ввести размеры крыши без карты.' : 'Загружаем карту. Можно указать размеры вручную.');
  if (view.getZoom() < DRAW_MIN_ZOOM) {
    return setHint(matchMedia('(pointer:coarse)').matches
      ? `Чтобы приблизить крышу, разведите два пальца или нажмите на ${target}.`
      : `Нажмите на ${target} или на «+», чтобы приблизить крышу.`);
  }
  if (state.shape && state.layout) {
    const { count, trueArea } = state.layout;
    const area = (flat ? 'Участок' : 'Скат') + ' ' + fmt(trueArea) + ' м²';
    if (blocked()) return setHint(`${area} · северная сторона. Выберите другой скат.`);
    if (!count) return setHint(`${area} · панель не помещается. Уточните границы.`);
    return setHint(`${area} · до ${fmt(count * state.panel.kilowatts, 3)} кВт. Точки можно двигать.`);
  }
  const next = [
    flat ? 'Нажмите на первый угол участка крыши.' : 'Нажмите на нижний угол ската у края крыши.',
    flat ? 'Отметьте второй угол на той же стороне.' : 'Отметьте второй нижний угол ската.',
    flat ? 'Отметьте противоположную сторону.' : kind === 'tri' ? 'Отметьте вершину треугольника.'
      : kind === 'trap' ? 'Отметьте один конец конька.' : 'Отметьте верхний край ската у конька.',
    'Отметьте второй конец конька.'
  ];
  setHint(`${n+1} из ${neededPoints()} · ${next[n]}`);
}

function syncIntro() {
  const home = state.mode === 'home';
  const manual = $('step-roof').classList.contains('manual');
  $('h-place').textContent = manual ? 'Укажите размеры крыши'
    : home ? 'Найдите свой дом на карте' : 'Найдите здание на карте';
  const scope = manual ? 'По размерам крыши' : 'Отметьте участок крыши. По его площади';
  $('calc-purpose').textContent = `${scope} оценим выработку панелей за год, а по расходу ${home ? 'дома' : 'предприятия'} — экономию в рублях.`;
  $('roof-edit').textContent = manual ? 'Изменить размеры' : 'Изменить скат на карте';
  $('h-type').textContent = home ? 'Крыша дома' : 'Крыша здания';
  $('address').placeholder = manual ? 'Адрес для PDF (необязательно)' : home ? 'Город, улица, дом' : 'Адрес предприятия';
  $('search-help').textContent = manual ? 'Адрес попадёт в PDF. Для расчёта без карты используем солнечные данные юга России или ранее выбранную точку.'
    : 'Для поиска передадим адрес Яндексу или сервису Photon.';
  $('find').disabled = manual;
  $('address').enterKeyHint = manual ? 'done' : 'search';
  updateHint();
}

function updateLead() {
  const kind = shapeKind();
  $('tilt-label').textContent = state.tilt + '°';
  $('manual-lead').textContent = state.roof === 'flat'
    ? 'Укажите длину и ширину свободного участка в метрах.'
    : 'Укажите размеры одного ската в метрах на виде сверху. Уклон учтём отдельно.';
  const ready = state.roof === 'flat' ? 'Проверьте границы свободного участка.' : 'Проверьте тип крыши и уклон ската.';
  $('roof-lead').textContent = state.shape ? ready : state.roof === 'flat'
    ? 'Отметьте участок крыши: два угла по одной стороне, потом противоположную сторону.'
    : kind === 'rect'
      ? 'Сначала два нижних угла ската у свеса крыши, потом конёк.'
      : kind === 'tri'
        ? 'Сначала два нижних угла ската у свеса, потом верхнюю точку треугольника.'
        : 'Сначала два нижних угла ската у свеса, потом два конца конька.';
  $('l-len-a').textContent = state.roof === 'flat' ? 'Длина участка' : 'Линия А — низ ската';
  $('l-len-b').textContent = state.roof === 'flat' ? 'Ширина участка' : 'Линия Б — до верха';
  drawMarkExample();
}


// ---------- Marking example ----------
// A small drawing of the current roof shape with numbered points, shown above the map until the first tap.
const MARK_SHAPES = {
  rect: { roof: '30,120 210,120 210,30 30,30', points: [[30, 120], [210, 120], [210, 30]], top: [[210, 120], [210, 30]],
    text: 'Точки 1 и 2 — нижние углы ската у свеса крыши. Точка 3 — любая точка на коньке, например угол над точкой 2.' },
  tri: { roof: '30,120 210,120 120,30', points: [[30, 120], [210, 120], [120, 30]], top: [[120, 120], [120, 30]],
    text: 'Точки 1 и 2 — нижние углы треугольного ската у свеса. Точка 3 — верх, где сходятся рёбра крыши.' },
  trap: { roof: '30,120 210,120 165,30 75,30', points: [[30, 120], [210, 120], [165, 30], [75, 30]], top: [[165, 30], [75, 30]],
    text: 'Точки 1 и 2 — нижние углы ската у свеса. Точки 3 и 4 — концы конька.' },
  flat: { roof: '30,120 210,120 210,30 30,30', points: [[30, 120], [210, 120], [210, 30]], top: [[210, 120], [210, 30]],
    text: 'Точки 1 и 2 — углы участка по одной стороне. Точка 3 — противоположная сторона.' }
};

function drawMarkExample() {
  const key = state.roof === 'flat' ? 'flat' : shapeKind();
  const shape = MARK_SHAPES[key];
  const dots = shape.points.map(([x, y], i) => `<g class="mk-dot"><circle cx="${x}" cy="${y}" r="11"/><text x="${x}" y="${y + 4}" text-anchor="middle">${i + 1}</text></g>`).join('');
  const top = shape.top.map(([x, y]) => `${x},${y}`).join(' ');
  $('mark-svg').innerHTML = `<polygon class="mk-roof" points="${shape.roof}"/>`
    + `<line class="mk-a" x1="30" y1="120" x2="210" y2="120"/><polyline class="mk-b" points="${top}"/>`
    + `<text class="mk-label" x="120" y="142" text-anchor="middle">низ ската (свес)</text>${dots}`;
  $('mark-text').textContent = shape.text;
}
// ---------- Roof preview in the result ----------
// The visitor's own slope, drawn from the same outline and layout as the map: eave at the bottom.
// Panels of the chosen station are solid; moving the count slider lights them up or dims them at once.
function drawRoofPreview(count, capacity) {
  const svg = $('roof-svg');
  if (!state.shape || !state.layout) { $('roof-preview').hidden = true; return; }
  $('roof-preview').hidden = false;
  const { origin, u, v } = state.shape;
  const project = point => { const p = toLocal(origin, point); return { s: p.x * u.x + p.y * u.y, t: p.x * v.x + p.y * v.y }; };
  const outline = shapeCorners(state.shape).map(project);
  const panels = state.layout.panels.slice(0, MAX_DRAWN_PANELS).map(panel => panel.map(project));
  const all = outline.concat(...panels);
  const minS = Math.min(...all.map(p => p.s)), maxS = Math.max(...all.map(p => p.s));
  const minT = Math.min(...all.map(p => p.t)), maxT = Math.max(...all.map(p => p.t));
  const pad = Math.max(maxS - minS, maxT - minT) * 0.06;
  const w = maxS - minS + pad * 2, h = maxT - minT + pad * 2;
  const xy = p => `${(p.s - minS + pad).toFixed(2)},${(maxT - p.t + pad).toFixed(2)}`;
  svg.setAttribute('viewBox', `0 0 ${w.toFixed(2)} ${h.toFixed(2)}`);
  svg.innerHTML = `<polygon class="rp-roof" points="${outline.map(xy).join(' ')}"/>`
    + `<line class="rp-eave" x1="${xy(outline[0]).split(',')[0]}" y1="${xy(outline[0]).split(',')[1]}" x2="${xy(outline[1]).split(',')[0]}" y2="${xy(outline[1]).split(',')[1]}"/>`
    + panels.map((panel, i) => `<polygon class="rp-panel" data-i="${i}" points="${panel.map(xy).join(' ')}"/>`).join('');
  svg.style.setProperty('--stroke', `${(Math.max(w, h) / 300).toFixed(3)}px`);
  updateRoofPreview(count, capacity);
}
function updateRoofPreview(count, capacity) {
  $('roof-svg').querySelectorAll('.rp-panel').forEach(panel => panel.classList.toggle('on', Number(panel.dataset.i) < count));
  $('roof-caption').textContent = `${fmt(count)} ${plural(count, ['панель', 'панели', 'панелей'])} · ${fmt(count * state.panel.kilowatts, 3)} кВт · на скат помещается до ${fmt(capacity)}`
    + (capacity > MAX_DRAWN_PANELS ? ` · показаны первые ${fmt(MAX_DRAWN_PANELS)} мест` : '');
}
// Two ways to describe the slope: tap it on the satellite image, or type its two sizes.
document.querySelectorAll('input[name="roof-input"]').forEach(input => input.addEventListener('change', () => {
  const manual = input.value === 'dims' && input.checked;
  if (!input.checked) return;
  $('step-roof').classList.toggle('manual', manual);
  $('manual-lead').hidden = !manual;
  activeSearch?.abort();
  $('roof-error').hidden = true;
  $('found').hidden = true;
  status('');
  syncIntro();
  if (!manual) {
    if (view) {
      view.resize();
      if (state.shape) view.fitPoints(shapeCorners(state.shape));
    } else ensureMap();
  }
  if (state.shown) writeHash();
}));

$('roof-edit').addEventListener('click', () => {
  if ($('step-roof').classList.contains('manual')) {
    $('len-a').focus();
    return;
  }
  $('draw-hint').scrollIntoView({ block: 'start' });
  view?.fitPoints(shapeCorners(state.shape));
});

function updateTools() {
  if (state.points.length) $('mark-example').open = false;
  const empty = !state.shape && state.points.length === 0;
  $('undo').disabled = empty;
  $('restart').disabled = empty;
}

function handlePositions() {
  return state.shape ? shapeHandles(state.shape) : state.points;
}

function syncHandles() {
  view?.handles(handlePositions(), {
    drag: onHandleDrag,
    dragEnd: () => {
      syncHandles();
      roofChanged();
    }
  });
}

let dragFrame = 0;
function onHandleDrag(index, position) {
  if (state.shape) {
    const positions = handlePositions().slice();
    positions[index] = position;
    const shape = shapeFromPoints(shapeKind(), positions);
    if (shape) state.shape = shape;
  } else {
    state.points[index] = position;
  }
  if (dragFrame) return;
  dragFrame = requestAnimationFrame(() => {
    dragFrame = 0;
    redraw();
    updateDims();
    updateLayout();
  });
}

const midpoint = (p, q) => ({ lat: (p.lat + q.lat) / 2, lng: (p.lng + q.lng) / 2 });
const distance = (p, q) => {
  const d = toLocal(p, q);
  return Math.hypot(d.x, d.y);
};

// Edge labels sit outside the outline, pushed away from the slope, so they never cover the panels.
const outside = (text, point, out) => ({ point, text, dx: Math.round(out.x * 64), dy: Math.round(-out.y * 26) });

function redraw() {
  if (!view) return;
  if (state.shape) {
    const corners = shapeCorners(state.shape);
    const depth = shapeDepth(state.shape);
    const { u, v } = state.shape;
    const lines = [{ points: [corners[0], corners[1]], kind: 'lineA' }];
    const labels = [outside(`А · ${fmt(state.shape.a, 1)} м`, midpoint(corners[0], corners[1]), { x: -v.x, y: -v.y })];
    if (state.shape.kind === 'rect') {
      lines.push({ points: [corners[1], corners[2]], kind: 'lineB' });
      labels.push(outside(`Б · ${fmt(depth, 1)} м`, midpoint(corners[1], corners[2]), u));
    } else {
      const top = corners.reduce((best, point, index) => (state.shape.pts[index].t > state.shape.pts[best].t ? index : best), 0);
      labels.push(outside(`Б · ${fmt(depth, 1)} м`, corners[top], v));
    }
    view.draw({ polygons: [{ points: corners, kind: 'roof' }], lines, labels });
  } else if (state.points.length >= 2) {
    const [first, second] = state.points;
    view.draw({
      lines: [{ points: [first, second], kind: 'lineA' }, ...(state.points.length > 2 ? [{ points: state.points.slice(1), kind: 'lineB' }] : [])],
      labels: [outside(`А · ${fmt(distance(first, second), 1)} м`, midpoint(first, second), { x: 0, y: -1 })]
    });
  } else {
    view.draw({});
  }
}

function clearPreview() {
  view?.preview(null);
}

function onMapMove(position) {
  if (state.shape || !state.points.length) return clearPreview();
  view.preview([state.points[state.points.length - 1], position]);
}

function onMapClick(position) {
  if (!$('map-loading').hidden) return;
  if (view.getZoom() < DRAW_MIN_ZOOM) {
    view.setView(position, Math.min(closeZoom(), view.getZoom() + 4));
    return;
  }
  if (state.shape) return;
  state.points.push(position);
  if (state.points.length === neededPoints()) {
    const shape = shapeFromPoints(shapeKind(), state.points);
    if (!shape) {
      state.points.pop();
      setHint('Точка слишком близко к линии А. Нажмите выше по скату.');
      return;
    }
    state.shape = shape;
    clearPreview();
  }
  syncHandles();
  redraw();
  updateTools();
  if (state.shape) roofChanged();
  else updateHint();
}

$('undo').addEventListener('click', () => {
  if (state.shape) {
    $('len-a').value = $('len-b').value = '';
    state.points = handlePositions().slice(0, neededPoints() - 1);
    state.shape = null;
  } else {
    state.points.pop();
  }
  clearPreview();
  syncHandles();
  redraw();
  updateTools();
  roofChanged();
});

$('restart').addEventListener('click', () => resetRoof());

function resetRoof(keepInputs = false) {
  if (!keepInputs) $('len-a').value = $('len-b').value = '';
  state.points = [];
  state.shape = null;
  clearPreview();
  syncHandles();
  redraw();
  updateTools();
  roofChanged();
}

// ---------- Typed dimensions ----------
function updateDims() {
  const a = $('len-a');
  const b = $('len-b');
  if (state.shape) {
    if (document.activeElement !== a) a.value = fmt(state.shape.a, 1);
    if (document.activeElement !== b) b.value = fmt(shapeDepth(state.shape), 1);
    $('area-out').textContent = `${fmt(planArea(state.shape))} м²`;
  } else {
    $('area-out').textContent = '—';
    $('true-area-out').textContent = '—';
  }
  $('roof-summary').hidden = !state.shape;
  $('true-area-box').hidden = state.roof === 'flat';
}

function typedDims() {
  const a = parseNumber($('len-a').value);
  const b = parseNumber($('len-b').value);
  if (!a || !b || a > 500 || b > 500) {
    if (state.shape || state.points.length) resetRoof(true);
    return;
  }
  if (state.shape) {
    state.shape = resizeShape(state.shape, a, b);
  } else {
    state.shape = manualShape(shapeKind(), view?.getCenter() ?? state.here ?? START, a, b);
    view?.fitPoints(shapeCorners(state.shape));
  }
  state.points = handlePositions();
  syncHandles();
  redraw();
  updateTools();
  roofChanged();
}

$('len-a').addEventListener('change', typedDims);
$('len-b').addEventListener('change', typedDims);

// ---------- Panel layout ----------
// Dates between which the noon sun is at least `sun` degrees high (declination ≈ −23.44° · cos(2π(N + 10) / 365)).
function sunSeason(lat, sun) {
  const declination = sun - (90 - Math.abs(lat));
  if (declination <= -23.44) return null;
  const theta = Math.acos(Math.min(1, -declination / 23.44));
  const day = n => new Date(2027, 0, 1 + Math.round(n)).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  const spring = theta * 365 / (2 * Math.PI) - 10;
  return [day(spring), day(365 - spring - 20)];
}

const moduleFields = ['module-watts', 'module-length', 'module-width'].map($);
function readModule(values) {
  if (values.length !== 3 || !values.every((v, i) => Number.isInteger(v) &&
      v >= Number(moduleFields[i].min) && v <= Number(moduleFields[i].max))) return null;
  const panel = panelSpec(...values);
  return panel.watts / panel.squareMeters <= 350 ? panel : null;
}

function moduleLabel() {
  const { watts, lengthMm, widthMm } = state.panel;
  return watts + ' Вт · ' + lengthMm + ' × ' + widthMm + ' мм';
}
function syncModule() {
  const { watts, lengthMm, widthMm } = state.panel;
  moduleFields.forEach((field, i) => { field.value = [watts, lengthMm, widthMm][i]; });
  $('module-description').textContent = moduleLabel();
}
function applyModule(panel) {
  if (!panel) {
    $('module-status').textContent = 'Проверьте мощность и размеры. Для такой площади указана слишком высокая мощность. В расчёте остались прежние данные.';
    return;
  }
  state.panel = panel;
  syncModule();
  $('module-status').textContent = 'Применено · ' + moduleLabel();
  const refresh = state.shown || $('calculate').disabled;
  clearResult();
  $('calc-error').hidden = true;
  roofChanged();
  writeHash();
  if (refresh && state.layout?.count && !blocked()) calculate({scroll: false});
}
$('module-form').addEventListener('submit', event => {
  event.preventDefault();
  applyModule(readModule(moduleFields.map(input => input.valueAsNumber)));
});
$('module-form').addEventListener('input', () => {
  $('module-status').textContent = 'Нажмите «Применить», чтобы обновить расчёт.';
});
$('module-reset').addEventListener('click', () => applyModule(PANEL));

function flatNote(lat) {
  const winter = winterNoonElevation(lat);
  const sun = designSunElevation(lat, PRICES.flatDesignSun);
  const gap = state.layout?.roof === 'flat' ? state.layout.rowGap : state.panel.long * Math.sin(FLAT_TILT * Math.PI / 180) / Math.tan(sun * Math.PI / 180);
  const season = sunSeason(lat, sun);
  let text = `Для примера ставим панели с наклоном ${FLAT_TILT}°. `
    + `Расстояние между рядами — около ${fmt(gap, 1)} м: считаем его по солнцу на высоте ${fmt(sun, 0)}°.`;
  if (season && sun > winter + 0.5) {
    text += ` Так ряды не затеняют друг друга в полдень примерно с ${season[0]} по ${season[1]}. В самые короткие дни солнце поднимается `
      + `всего на ${fmt(winter, 0)}° и низ ряда немного уходит в тень, но зимняя выработка и так небольшая — зато на крышу помещается больше панелей.`;
  }
  return text;
}

function updateLayout() {
  const lat = state.shape ? shapeCenter(state.shape).lat : (view ? view.getCenter().lat : START.lat);
  const fit = $('fit-out');
  const facing = $('facing-out');
  if (!state.shape) {
    state.layout = null;
    $('flat-note').textContent = flatNote(lat);
    fit.hidden = true;
    facing.hidden = true;
    drawPanels();
    return;
  }
  state.layout = layoutPanels(state.shape, { roof: state.roof === 'flat' ? 'flat' : 'pitched', tilt: state.tilt, lat, designSun: PRICES.flatDesignSun, panel: state.panel, drawLimit: MAX_DRAWN_PANELS });
  $('flat-note').textContent = flatNote(lat);
  const { count, azimuth, trueArea } = state.layout;
  $('true-area-out').textContent = `${fmt(trueArea)} м²`;
  facing.hidden = state.roof === 'flat';
  facing.innerHTML = `${icon('compass')}Скат смотрит на <b>${direction(azimuth)}</b> (${azimuth}°)`;
  fit.hidden = false;
  fit.classList.toggle('bad', blocked() || !count);
  if (blocked()) {
    fit.textContent = 'Это северный скат — на него панели не ставят. Отметьте южный, восточный или западный скат: первые две точки — его нижний край.';
  } else if (!count) {
    fit.textContent = `Панель ${moduleLabel()} не помещается с отступом ${fmt(EDGE, 1)} м от краёв. Отметьте скат побольше.`;
  } else {
    fit.innerHTML = `Поместится до <b>${fmt(count)} ${plural(count, ['панели', 'панелей', 'панелей'])}</b> — до ${fmt(count * state.panel.kilowatts, 3)} кВт.`;
  }
  drawPanels();
}

// Panels of the chosen station are solid; the rest of the slope's capacity is outlined.
function drawPanels() {
  if (!state.layout || blocked()) {
    view?.panels([], []);
    return;
  }
  const solid = state.chosen ?? state.layout.count;
  const panels = state.layout.panels.slice(0, MAX_DRAWN_PANELS);
  view?.panels(panels.slice(0, solid), panels.slice(solid));
}

let recalcTimer = 0;
function clearResult() {
  clearTimeout(recalcTimer);
  ++calcToken;
  $('calculate').disabled = false;
  $('calculate').firstChild.textContent = 'Рассчитать экономию';
  state.shown = false;
  $('result').hidden = true;
}

function scheduleCalc(delay = 250) {
  if (!state.shown && !$('calculate').disabled) return;
  if (!state.shape || !hasUsage() || !state.layout?.count || blocked()) {
    clearResult();
    writeHash();
    return;
  }
  ++calcToken;
  clearTimeout(recalcTimer);
  recalcTimer = setTimeout(() => calculate({ scroll: false }), delay);
}

function roofChanged() {
  $('roof-error').hidden = true;
  state.alternative = null;
  state.panels = null;
  state.chosen = null;
  updateDims();
  updateLayout();
  updateLead();
  updateHint();
  scheduleCalc();
}

// ---------- Address search and location ----------
let activeSearch;

function status(text, bad = false) {
  const element = $('search-status');
  element.textContent = text;
  element.hidden = !text;
  element.classList.toggle('bad', bad);
}

// Phones get one extra zoom step so that a finger can hit the corners of a small roof.
const closeZoom = () => (window.innerWidth < 600 ? 20 : 19);

function goTo(point, zoom) {
  if (state.shape || state.points.length) resetRoof();
  state.here = point;
  hereZoom = zoom;
  view?.setView(point, zoom);
  view?.here(point);
  updateHint();
  updateLayout();
  $('draw-hint').scrollIntoView({block: 'start'});
}

function selectPlace(place) {
  $('found').hidden = true;
  $('address').value = place.label;
  const zoom = place.kind === 'building' ? closeZoom() : place.kind === 'city' ? 13 : 17;
  status(place.kind === 'building' ? `Показываем: ${place.label}` : `Показываем: ${place.label}. Найдите свой дом на снимке.`);
  goTo({ lat: place.lat, lng: place.lon }, zoom);
}

$('search-form').addEventListener('submit', async event => {
  event.preventDefault();
  if ($('step-roof').classList.contains('manual')) return;
  const query = $('address').value.trim();
  if (query.length < 3) {
    status('Введите город, улицу и номер дома.', true);
    return;
  }
  activeSearch?.abort();
  activeSearch = new AbortController();
  const { signal } = activeSearch;
  $('find').disabled = true;
  status('Ищем адрес…');
  const list = $('found');
  list.hidden = true;
  try {
    const city = localCity(query);
    const places = city ? [city] : await view?.geocode?.(query) ?? await searchAddresses(query, signal);
    if (signal.aborted) return;
    if (!places.length) {
      status('Адрес не найден. Попробуйте написать иначе или найдите дом на карте.', true);
      return;
    }
    if (places.length === 1) {
      selectPlace(places[0]);
      return;
    }
    status('Выберите подходящий адрес:');
    list.replaceChildren(...places.map(place => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = `${icon('pin')}<span>${escapeHtml(place.label)}<small>${escapeHtml(place.description)}</small></span>`;
      button.addEventListener('click', () => selectPlace(place));
      item.append(button);
      return item;
    }));
    list.hidden = false;
  } catch (error) {
    if (!signal.aborted) status('Поиск не ответил. Попробуйте ещё раз или найдите дом на карте вручную.', true);
  } finally {
    if (activeSearch?.signal === signal) $('find').disabled = $('step-roof').classList.contains('manual');
  }
});

$('locate').addEventListener('click', () => {
  if (!navigator.geolocation) {
    status('Браузер не умеет определять местоположение. Найдите дом по адресу.', true);
    return;
  }
  status('Определяем местоположение…');
  navigator.geolocation.getCurrentPosition(position => {
    if ($('step-roof').classList.contains('manual')) return;
    $('address').value = '';
    status('Синяя точка — вы. Найдите рядом свою крышу.');
    goTo({ lat: position.coords.latitude, lng: position.coords.longitude }, closeZoom());
  }, error => {
    status(error.code === 1
      ? 'Доступ к местоположению запрещён. Найдите дом по адресу.'
      : 'Не удалось определить местоположение. Найдите дом по адресу.', true);
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
});

// ---------- Roof type ----------
function syncRoofControls() {
  $('pitched-opts').hidden = state.roof === 'flat';
  $('hip-opts').hidden = state.roof !== 'hip';
  $('flat-settings').hidden = state.roof !== 'flat';
}

// A new shape keeps the marked eave and asks for the upper point(s) again.
function shapeKindChanged(previousKind) {
  if (shapeKind() === previousKind) return roofChanged();
  // The same manual dimensions are valid for another shape even if the
  // visitor never edits the inputs again. Keep the eave and orientation.
  if (state.shape && document.querySelector('[name="roof-input"][value="dims"]').checked) {
    const { a, origin, u, v } = state.shape;
    state.shape = { ...manualShape(shapeKind(), origin, a, shapeDepth(state.shape)), origin, u, v };
    state.points = handlePositions();
    clearPreview();
    syncHandles();
    redraw();
    updateTools();
    return roofChanged();
  }
  const eave = handlePositions().slice(0, 2);
  if (state.shape) {
    $('len-a').value = $('len-b').value = '';
    $('draw-hint').scrollIntoView({ block: 'start' });
  }
  state.shape = null;
  state.points = eave;
  clearPreview();
  syncHandles();
  redraw();
  updateTools();
  roofChanged();
}

document.querySelectorAll('input[name="roof"]').forEach(input => input.addEventListener('change', () => {
  const previous = shapeKind();
  state.roof = input.value;
  syncRoofControls();
  shapeKindChanged(previous);
}));
document.querySelectorAll('input[name="hip-shape"]').forEach(input => input.addEventListener('change', () => {
  const previous = shapeKind();
  state.hipShape = input.value;
  shapeKindChanged(previous);
}));
document.querySelectorAll('input[name="tilt"]').forEach(input => input.addEventListener('change', () => {
  state.tilt = Number(input.value);
  roofChanged();
}));

// ---------- Consumption ----------
const settings = () => {
  const base = MODES[state.mode];
  return {
    tariff: state.tariff ?? base.tariff,
    price: state.price ?? base.price,
    selfUse: (state.selfUse ?? base.selfUse) / 100
  };
};

function renderChips() {
  const home = state.mode === 'home';
  $(home ? 'home-chips' : 'business-chips').replaceChildren(...MODES[state.mode].chips.map(value => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${fmt(value)} ${home ? 'кВт·ч' : '₽'}`;
    button.addEventListener('click', () => {
      if (home) {
        state.kwh = value;
        $('kwh-home').value = fmt(value);
      } else {
        state.billBusiness = value;
        $('bill-b').value = fmt(value);
      }
      consumptionChanged();
    });
    return button;
  }));
}

// Under the kWh field for a home: the same amount in rubles, as a hint.
function updateKwhHint() {
  const hint = $('kwh-hint');
  const tariff = settings().tariff;
  hint.textContent = state.kwh
    ? `≈ ${money(state.kwh * tariff)} ₽ в месяц по тарифу ${fmt(tariff, 2)} ₽ за кВт·ч`
    : 'Если знаете сумму счёта, выберите «Рубли».';
}

function updateAreaEstimate() {
  const area = state.houseArea;
  const note = $('area-estimate');
  if (!area) {
    note.textContent = `Посчитаем по среднему: ${BASE_KWH} кВт·ч в месяц на базовые приборы и ещё ${KWH_PER_M2} кВт·ч на каждый квадратный метр.`;
    return;
  }
  const kwh = BASE_KWH + KWH_PER_M2 * area;
  note.textContent = `Дом ${fmt(area)} м² тратит в среднем ≈ ${energy(kwh)} кВт·ч в месяц — это ${fmt(kwh / 730, 2)} кВт·ч каждый час, `
    + `или ≈ ${money(kwh * settings().tariff)} ₽ в месяц.`;
}

function syncModeControls() {
  const home = state.mode === 'home';
  $('home-usage').hidden = !home;
  $('business-usage').hidden = home;
  $('a-self-label').textContent = home ? 'Сколько выработки дом тратит сам, %' : 'Сколько выработки предприятие тратит само, %';
  syncIntro();
  syncUsage();
  renderChips();
  $('a-tariff').value = fmt(settings().tariff, 2);
  $('a-price').value = fmt(settings().price);
  $('a-self').value = fmt(settings().selfUse * 100);
  updateKwhHint();
}

const usageKeys = {
  'kwh-home': 'kwh', bill: 'bill', 'house-area': 'houseArea', 'bill-b': 'billBusiness', kwh: 'kwhBusiness'
};
const selectedUnit = () => document.querySelector(`[name="unit-${state.mode}"]:checked`).value;
const hasUsage = () => Boolean(state[usageKeys[selectedUnit()]]);
function syncUsage() {
  const field = selectedUnit();
  for (const id of Object.keys(usageKeys)) $('entry-' + id).hidden = id !== field;
  $('h-use').textContent = field === 'house-area' ? 'Площадь дома' : field.startsWith('bill') ? 'Счёт за месяц' : 'Расход за месяц';
  $('usage-help').textContent = field === 'house-area' ? 'Оценим расход по площади всех этажей.'
    : 'Выберите удобный способ ввода.';
}
document.querySelectorAll('.units input').forEach(input => input.addEventListener('change', () => {
  syncUsage();
  consumptionChanged();
}));

function consumptionChanged() {
  $('calc-error').hidden = true;
  state.panels = null;
  updateAreaEstimate();
  updateKwhHint();
  scheduleCalc();
}

document.querySelectorAll('input[name="mode"]').forEach(input => input.addEventListener('change', () => {
  state.mode = input.value;
  state.shift = '';
  state.tariff = null;
  state.price = null;
  state.selfUse = null;
  syncModeControls();
  consumptionChanged();
}));

for (const [id, key] of Object.entries(usageKeys)) {
  $(id).addEventListener('input', () => {
    state[key] = parseNumber($(id).value);
    consumptionChanged();
  });
}

function readShare(value) {
  const clean = value?.trim().replace(',', '.');
  if (!clean || !Number.isFinite(Number(clean))) return null;
  return Math.min(100, Math.max(0, Number(clean)));
}

function assumptionChanged(key, id) {
  $(id).addEventListener('change', () => {
    state[key] = key === 'selfUse' ? readShare($(id).value) : parseNumber($(id).value);
    syncModeControls();
    consumptionChanged();
  });
}
assumptionChanged('tariff', 'a-tariff');
assumptionChanged('price', 'a-price');
assumptionChanged('selfUse', 'a-self');

// ---------- Calculation ----------
function fail(message, stepId) {
  clearResult();
  const error = $(stepId === 'step-roof' ? 'roof-error' : 'calc-error');
  error.textContent = message;
  error.hidden = false;
  if (stepId) $(stepId).scrollIntoView({ block: 'start' });
}

function consumptionFrom(tariff) {
  if (!hasUsage()) return null;
  const unit = selectedUnit();
  if (state.mode === 'home') {
    if (unit === 'kwh-home') return { value: state.kwh, text: `по квитанции — ${energy(state.kwh)} кВт·ч в месяц` };
    if (unit === 'bill') return { value: state.bill / tariff, text: `по платежу ${money(state.bill)} ₽ и тарифу ${fmt(tariff, 2)} ₽ — ${energy(state.bill / tariff)} кВт·ч в месяц` };
    if (state.houseArea) {
      const value = BASE_KWH + KWH_PER_M2 * state.houseArea;
      return { value, text: `по площади дома: ${BASE_KWH} + ${KWH_PER_M2} × ${fmt(state.houseArea)} м² = ${energy(value)} кВт·ч в месяц` };
    }
    return null;
  }
  if (unit === 'kwh') return { value: state.kwhBusiness, text: `из счёта — ${energy(state.kwhBusiness)} кВт·ч в месяц` };
  if (state.billBusiness) return { value: state.billBusiness / tariff, text: `по сумме счёта ${money(state.billBusiness)} ₽ и тарифу ${fmt(tariff, 2)} ₽ — ${energy(state.billBusiness / tariff)} кВт·ч в месяц` };
  return null;
}

let calcToken = 0;
async function calculate({ scroll = true } = {}) {
  clearTimeout(recalcTimer);
  $('calc-error').hidden = $('roof-error').hidden = true;
  if (!state.shape) return fail($('step-roof').classList.contains('manual')
    ? 'Укажите оба размера в метрах. Каждая сторона должна быть больше нуля и не длиннее 500 м.'
    : 'Отметьте крышу на карте или укажите её размеры.', 'step-roof');
  if (blocked()) return fail('Отмечен северный скат — на него панели не ставят. Отметьте южный, восточный или западный скат.', 'step-roof');
  if (!state.layout?.count) return fail('На отмеченном скате не помещается ни одной панели. Отметьте скат побольше.', 'step-roof');

  const { tariff, price, selfUse } = settings();
  const usage = consumptionFrom(tariff);
  if (!usage) {
    return fail(selectedUnit() === 'house-area' ? 'Укажите площадь дома.' : 'Введите расход или сумму счёта за месяц.', 'step-use');
  }
  const consumption = usage.value;

  const token = ++calcToken;
  const button = $('calculate');
  button.disabled = true;
  button.firstChild.textContent = 'Считаем…';
  const center = shapeCenter(state.shape);
  let climate;
  try {
    climate = await loadClimate({ lat: center.lat, lon: center.lng });
  } catch {
    if (token === calcToken) fail('Не удалось загрузить данные о солнце для этой точки. Проверьте интернет и попробуйте ещё раз.');
    return;
  } finally {
    if (token === calcToken) {
      button.disabled = false;
      button.firstChild.textContent = 'Пересчитать';
    }
  }
  if (token !== calcToken) return;

  const layout = state.layout;
  const options = {
    lat: center.lat, tilt: layout.tilt, azimuth: layout.azimuth, tariff, selfUse, consumption,
    panel: state.panel, loss: SYSTEM_LOSS, maxShare: MAX_COVERAGE,
    shift: state.shift, weights: state.mode === 'business' ? solarWeights(center.lat) : null
  };
  // Size the station so that a year's output roughly equals a year's consumption, within the slope.
  const perPanel = calculateSolar(climate.irradiation, { ...options, panels: 1 }).annual;
  const southPanel = calculateSolar(climate.irradiation, { ...options, azimuth: 180, panels: 1 }).annual;
  const capacity = layout.count;
  const needed = Math.max(1, Math.ceil(consumption * 12 / perPanel));
  const homeLimit = Math.floor(HOME_GRID_KW / state.panel.kilowatts);
  const limit = state.mode === 'home' ? Math.min(capacity, homeLimit) : capacity;
  const recommended = Math.min(needed, limit);
  // The power chosen on the landing page stays selected until the visitor moves the slider.
  const asked = state.power ? Math.ceil(state.power * 1000 / state.panel.watts) : recommended;
  const count = Math.min(state.panels || asked, capacity);
  const estimate = n => applyBalance(quote(climate.irradiation, options, price, n), options);
  const result = estimate(count);
  const cost = result.cost;
  comparison = { main: result, capacity, estimate, options };
  renderShifts(result, options);
  forecast.update(result, options);
  // A family looks at independence from outages, the payback forecast is for a business.
  $('forecast').hidden = state.mode !== 'business';
  state.chosen = count;
  drawPanels();
  const firstShow = $('result').hidden;
  $('result').hidden = false; // the chart measures its container, so it must be visible first
  if (firstShow) {
    $('result').classList.add('reveal');
    window.ztGoal?.('calc_done');
  }
  renderResult({
    result, layout, count, capacity, needed, recommended, homeLimit, consumption,
    consumptionText: usage.text, tariff, price, cost, lat: center.lat, sideLoss: 1 - perPanel / southPanel
  });
  state.shown = true;
  renderComparison();
  writeHash();
  if (scroll) $('result').scrollIntoView({ block: 'start' });
}

$('calculate').addEventListener('click', () => calculate());
const quizContext = new URLSearchParams(location.hash.slice(1)).get('context');
const survey = {
  home: new Map([['often','Свет отключают часто.'],['sometimes','Свет иногда отключают.'],['rare','Перебоев со светом почти нет.'],['unknown','Дом ещё строится.']]),
  business: new Map([['day','Работаем днём по будням.'],['week','Работаем днём без выходных.'],['round','Работаем круглосуточно.'],['season','Работаем сезонно.']])
};
$('lead-button').addEventListener('click', () => {
  const home = state.mode === 'home';
  const lines = [
    'Здравствуйте! Прошу проверить предварительный расчёт станции для ' + (home ? 'дома.' : 'предприятия.'),
    $('roof-caption').textContent,
    ...(home && state.houseArea ? ['Площадь дома — ' + fmt(state.houseArea) + ' м².'] : []),
    ...(comparison ? ['Мощность станции — ' + fmt(comparison.main.power, 3) + ' кВт. Выработка — ' + fmt(Math.round(comparison.main.annual)) + ' кВт·ч в год. Экономия — ' + fmt(Math.round(comparison.main.saving)) + ' ₽ в год.',
      'Потребление — ' + fmt(Math.round(comparison.options.consumption)) + ' кВт·ч в месяц.'] : []),
    ...(comparison ? ['Цена без батарей в расчёте — ' + fmt(comparison.main.cost) + ' ₽.'] : []),
    ...(state.shift ? ['Пример в расчёте — ' + SHIFTS.get(state.shift) + '.'] : []),
    ...(survey[state.mode].has(quizContext) ? [survey[state.mode].get(quizContext)] : []),
    'Прошу уточнить выработку с учётом затенения и дневного расхода, прислать смету с моделями оборудования, монтажом, сроками и гарантиями.',
    home ? 'Если понадобится резерв, прошу указать его стоимость отдельно.' : 'Прошу учесть график смен и условия подключения.'
  ];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], {type:'text/plain;charset=utf-8'}));
  const file = document.createElement('a');
  file.href = url;
  file.download = 'Запрос инженеру.txt';
  file.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  $('lead-note').textContent = 'Запрос подготовлен. Сайт ничего не отправляет. Проверьте текст перед отправкой инженеру.';
});

for (const [key, name] of SHIFTS) $('shift').add(new Option(name, key));
$('shift').addEventListener('change', () => {
  state.shift = $('shift').value;
  clearTimeout(recalcTimer);
  calculate({ scroll: false });
});

function renderShifts(result, options) {
  $('shift-card').hidden = state.mode !== 'business';
  if (state.mode !== 'business') return;
  $('shift').value = options.shift;
  $('shift-bars').innerHTML = [...SHIFTS].map(([shift, name]) => {
    const { grid } = balance(result.monthly, { ...options, shift });
    const width = 100 * grid / (12 * options.consumption);
    return `<div class="shift-row${shift === options.shift ? ' selected' : ''}">
      <span>${name}</span><b>${energy(grid)}</b><i style="width:${width}%"></i></div>`;
  }).join('');
  $('shift-total').textContent = `За год из сети — ${energy(result.grid)} кВт·ч. Экономия — ${money(result.saving)} ₽.`;
}

function renderResult({ result, layout, count, capacity, needed, recommended, homeLimit, consumption, consumptionText, tariff, price, cost, lat, sideLoss }) {
  const home = state.mode === 'home';
  const power = result.power;
  const panelsWord = plural(count, ['панель', 'панели', 'панелей']);
  const range = $('count-range');
  range.max = String(capacity);
  range.value = String(count);
  $('count-out').textContent = fmt(count);
  drawRoofPreview(count, capacity);
  let note;
  if (count === recommended) {
    if (recommended < needed && home && recommended === homeLimit) {
      note = `В модели для дома ограничиваем подбор мощностью ${HOME_GRID_KW} кВт. Это до ${homeLimit} панелей. Условия подключения нужно уточнить у сетевой компании.`;
    } else if (recommended < needed) {
      note = 'Больше на этот скат не помещается. Можно отметить ещё один скат — например, восточный или западный.';
    } else {
      note = 'Столько панелей за год выработают примерно столько же энергии, сколько вы тратите.';
    }
  } else {
    note = `Под ваше потребление рекомендуем ${fmt(recommended)}. На скате помещается до ${fmt(capacity)}.`;
  }
  if (!home && power > BUSINESS_GRID_KW) note += ` Для такой мощности отдельно уточните условия подключения в сетевой компании.`;
  $('count-note').textContent = note;

  const yearUse = consumption * 12;
  const coverage = Math.min(100, Math.round(result.used / yearUse * 100));
  const surplus = Math.max(0, result.annual - result.used);
  const summer = result.daily[6];
  const winter = result.daily[11];
  const dailyUse = consumption * 12 / 365;
  const batteries = Math.max(1, Math.ceil(dailyUse * NIGHT_SHARE / (BATTERY_KWH * BATTERY_USABLE * DISCHARGE_EFFICIENCY)));
  const backupHours = Math.floor(BATTERY_KWH * BATTERY_USABLE * DISCHARGE_EFFICIENCY / BACKUP_LOAD_KW);
  const monthSaving = result.saving / 12;
  const selfShare = result.annual ? Math.round(result.used / result.annual * 100) : 0;
  const sidePercent = Math.round(sideLoss * 100);
  const placement = layout.roof === 'flat'
    ? `ряды на юг под углом ${layout.tilt}°, между рядами ${fmt(layout.rowGap, 1)} м`
    : `панели лежат по скату: уклон ${layout.tilt}°, скат смотрит на ${direction(layout.azimuth)} (${layout.azimuth}°); площадь ската ${fmt(layout.trueArea)} м² вместо ${fmt(layout.planArea)} м² на снимке`;

  $('result-hero').innerHTML = `
    <p class="saving-label">Расчётная экономия</p>
    <p class="saving">≈ ${money(monthSaving)} ₽<small> в месяц</small></p>
    <p class="saving-sub">≈ ${money(result.saving)} ₽ в год</p>
    <div class="coverage" role="img" aria-label="Панели закроют ${coverage}% счёта за свет"><i style="width:${coverage}%"></i><b style="left:${MAX_COVERAGE * 100}%"></b></div>
    <div class="coverage-label"><span>Панели закроют ${coverage}% счёта</span><span>в модели до ${MAX_COVERAGE * 100}%</span></div>
    <span class="station">${icon('panel')}${fmt(count)} ${panelsWord} · ${fmt(power, 3)} кВт</span>`;

  const sideNote = layout.roof === 'pitched' && sidePercent >= 3
    ? `<div class="card side"><h3>${icon('compass')}Скат на ${direction(layout.azimuth)}</h3>
        <p>Выработка на ${sidePercent}% ниже, чем у южного ската. Сравните этот вариант с графиком расхода ${layout.azimuth < 180 ? 'утром' : 'вечером'}.</p></div>`
    : '';

  $('result-body').innerHTML = `
    <div class="kpis">
      <div class="kpi"><i class="kpi-icon">${icon('zap')}</i><span>Выработка за год</span><b>${energy(result.annual)} кВт·ч</b>
        <small>летом ≈ ${fmt(summer, summer < 10 ? 1 : 0)} кВт·ч в день, зимой ≈ ${fmt(winter, 1)}</small></div>
      ${home ? `<div class="kpi"><i class="kpi-icon">${icon('battery')}</i><span>Резерв с батареей</span><b>≈ ${backupHours} ч</b>
        <small>пример · ${BATTERY_KWH} кВт·ч при ${BACKUP_LOAD_KW} кВт, за доплату</small></div>` : `<div class="kpi"><i class="kpi-icon">${icon('clock')}</i><span>Простая окупаемость</span><b>${result.payback ? `≈ ${years(result.payback)}` : '—'}</b>
        <small>по первому году без обслуживания</small></div>`}
      <div class="kpi"><i class="kpi-icon">${icon('wallet')}</i><span>Цена без батарей</span><b>${money(cost)} ₽</b>
        <small>${money(price)} ₽ за 1 кВт под ключ</small></div>
      <div class="kpi"><i class="kpi-icon">${icon('home')}</i><span>Ваш расход</span><b>${energy(consumption)} кВт·ч</b>
        <small>в месяц · ≈ ${fmt(consumption / 730, 2)} кВт·ч каждый час</small></div>
    </div>
    ${sideNote}
    <div class="card">
      <h3>${icon('sun')}Выработка по месяцам</h3>
      <div class="legend"><span><i class="sw-bar"></i>Выработка панелей</span><span><i class="sw-ref"></i>Ваше потребление</span></div>
      <div class="chart" id="chart"></div>
      <details class="table-view"><summary>Показать таблицей</summary>
        <table><thead><tr><th>Месяц</th><th>Выработка, кВт·ч</th><th>Потребление, кВт·ч</th></tr></thead>
        <tbody>${result.monthly.map((value, index) => `<tr><td>${MONTH_FULL[index]}</td><td>${energy(value)}</td><td>${energy(consumption)}</td></tr>`).join('')}</tbody></table>
      </details>
    </div>
    <div class="card">
      <h3>${icon('zap')}Куда уходит энергия</h3>
      <div class="split" role="img" aria-label="Тратите сами ${selfShare}%, излишки ${100 - selfShare}%"><i class="self" style="width:${selfShare}%"></i><i class="extra" style="flex:1"></i></div>
      <div class="legend"><span><i class="sw-self"></i>Тратите сами — ${energy(result.used)} кВт·ч</span><span><i class="sw-extra"></i>Излишки — ${energy(surplus)} кВт·ч</span></div>
      <p>Покупка из сети за год — <b>${energy(result.grid)} кВт·ч</b>.</p>
      <p>${surplus > 1 ? `Продажа излишков требует согласования и договора. Доход от неё не учтён.` : 'Излишков почти нет — вся энергия уходит на свои нужды.'}
      В модели солнечная энергия покрывает до ${MAX_COVERAGE * 100}% месячного расхода. Реальная доля зависит от того, когда вы пользуетесь электричеством.</p>
    </div>
    ${home ? `<div class="card">
      <h3>${icon('battery')}Резервное питание за доплату</h3>
      <div class="batteries" aria-hidden="true">${icon('battery').repeat(Math.min(6, batteries))}</div>
      <p>Для запаса на половину суточного расхода при глубине разряда и КПД по 90% нужно примерно <b>${batteries} ${plural(batteries, ['аккумулятор', 'аккумулятора', 'аккумуляторов'])} по ${BATTERY_KWH} кВт·ч</b>.
      Батареи и резервный выход гибридного инвертора считаются отдельно. При постоянной нагрузке ${fmt(BACKUP_LOAD_KW, 1)} кВт одной заряженной батареи хватит примерно на <b>${backupHours} ${plural(backupHours, ['час', 'часа', 'часов'])}</b>.</p>
    </div>` : ''}
    <div class="actions">
      <button type="button" class="btn ghost" id="show-map">${icon('map')}Панели на карте</button>
      <button type="button" class="btn ghost" id="pdf">${icon('file')}Сохранить мой расчёт в PDF</button>
      <button type="button" class="btn ghost" id="share">${icon('share')}Поделиться</button>
    </div>`;

  $('assume-list').innerHTML = `
    <li>Солнце: многолетние данные NASA POWER (2001–2020) для точки ${fmt(lat, 2)}° с. ш.</li>
    <li>Параметры для расчёта — ${moduleLabel()}. Раскладка — ${placement}. Отступ от краёв ${fmt(EDGE, 1)} м.</li>
    <li>Потери в инверторе, проводах, от нагрева и пыли — ${Math.round(SYSTEM_LOSS * 100)}%.</li>
    <li>Потребление ${consumptionText}.</li>
    <li>На свои нужды идёт до ${fmt(settings().selfUse * 100)}% выработки и до ${MAX_COVERAGE * 100}% расхода.${state.shift ? ' Пример смены — ' + SHIFTS.get(state.shift) + '. Учитываем совпадение нагрузки с выработкой по солнечным часам.' : ''}</li>
    <li>Тариф ${fmt(tariff, 2)} ₽ за кВт·ч взят для расчёта. Сверьте его со своим счётом. Цена ${money(price)} ₽ за кВт под ключ.</li>`;

  lastChart = { monthly: result.monthly, consumption };
  drawChart();
  $('show-map').addEventListener('click', () => {
    document.querySelector('[name="roof-input"][value="map"]').click();
    $('draw-hint').scrollIntoView({ block: 'start' });
    view?.fitPoints(shapeCorners(state.shape));
  });
  $('pdf').addEventListener('click', downloadPdf);
  $('share').addEventListener('click', share);
}

// The main slider drives the roof. The second slider uses the same climate snapshot.
let comparison;
function renderComparison() {
  const container = $('variants');
  const { main, capacity, estimate } = comparison;
  container.hidden = capacity < 2;
  if (container.hidden) container.open = false;
  if (!container.open) {
    state.alternative = null;
    return;
  }
  const input = $('compare-range');
  const suggestion = main.panels === 1 ? 2 : Math.max(1, Math.round(main.panels * .7));
  state.alternative = Math.min(capacity, state.alternative || suggestion);
  input.max = capacity;
  input.value = state.alternative;
  $('compare-count').textContent = fmt(state.alternative);
  const other = estimate(state.alternative);
  const rub = value => fmt(Math.round(value)) + ' ₽';
  const lines = [
    ['Панели, шт.', q => fmt(q.panels)],
    ['Мощность', q => fmt(q.power, 3) + ' кВт'],
    ['Цена станции', q => rub(q.cost)],
    ['Выработка за год', q => fmt(Math.round(q.annual)) + ' кВт·ч'],
    ['Экономия за год', q => rub(q.saving)],
    ...(state.mode === 'business' ? [['Окупаемость', q => q.payback ? years(q.payback) : '—']] : [])
  ];
  $('compare-rows').innerHTML = lines.map(([title, show]) =>
    `<tr><th scope="row">${title}</th><td>${show(main)}</td><td>${show(other)}</td></tr>`).join('');
  const [smaller, larger] = main.panels < other.panels ? [main, other] : [other, main];
  const extra = Math.round(larger.saving) - Math.round(smaller.saving);
  const gap = Math.round(larger.cost) - Math.round(smaller.cost);
  const same = main.panels === other.panels;
  $('compare-swap').disabled = same;
  container.querySelector('.quote-delta').textContent = same
    ? 'Число панелей одинаковое. Сдвиньте ползунок, чтобы сравнить варианты.'
    : `Станция на ${fmt(larger.power, 3)} кВт стоит на ${rub(gap)} дороже. ` +
      (extra > 0 ? `За первый год она сэкономит ещё около ${rub(extra)}.`
                 : 'При таком расходе дополнительная выработка почти не уменьшит счёт.');
}
$('variants').addEventListener('toggle', () => {
  if (!state.shown || !comparison) return;
  renderComparison();
  writeHash();
});
$('compare-range').addEventListener('input', event => {
  state.alternative = event.target.valueAsNumber;
  renderComparison();
  writeHash();
});
$('compare-swap').addEventListener('click', async () => {
  if (!state.alternative || !state.shown) return;
  [state.panels, state.alternative] = [state.alternative, state.chosen];
  clearTimeout(recalcTimer);
  await calculate({scroll: true});
  $('h-result').setAttribute('tabindex', '-1');
  $('h-result').focus({preventScroll: true});
});

// ---------- Chart ----------
let lastChart = null;

function niceStep(max) {
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map(k => k * power).find(step => step >= raw);
}

function drawChart(box = $('chart'), exportWidth = null) {
  if (!box || !lastChart) return;
  const { monthly, consumption } = lastChart;
  const width = exportWidth ?? Math.max(280, box.clientWidth || 600);
  const height = 210;
  const left = 46;
  const right = 6;
  const top = 10;
  const bottom = 24;
  const step = niceStep(Math.max(...monthly, consumption) * 1.05);
  const max = step * Math.ceil(Math.max(...monthly, consumption) * 1.05 / step);
  const y = value => top + (height - top - bottom) * (1 - value / max);
  const band = (width - left - right) / 12;
  const barWidth = Math.max(6, Math.min(36, band - 6));
  const labels = band < 34 ? MONTH_LETTER : MONTH_SHORT;

  let svg = `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Выработка панелей по месяцам и среднее потребление">`;
  for (let value = 0; value <= max + 1e-9; value += step) {
    svg += `<line class="grid" x1="${left}" x2="${width - right}" y1="${y(value)}" y2="${y(value)}"/>`;
    svg += `<text class="axis" x="${left - 6}" y="${y(value) + 4}" text-anchor="end">${fmt(value)}</text>`;
  }
  monthly.forEach((value, index) => {
    const x = left + band * index + (band - barWidth) / 2;
    const y0 = y(0);
    const y1 = y(value);
    const r = Math.min(4, barWidth / 2, Math.max(0, y0 - y1));
    const path = `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + barWidth - r} Q${x + barWidth},${y1} ${x + barWidth},${y1 + r} V${y0} Z`;
    svg += `<rect class="hit" data-i="${index}" x="${left + band * index}" y="${top}" width="${band}" height="${height - top - bottom}"/>`;
    svg += `<path class="bar" d="${path}"/>`;
    svg += `<text class="axis" x="${left + band * index + band / 2}" y="${height - 6}" text-anchor="middle">${labels[index]}</text>`;
  });
  svg += `<line class="ref" x1="${left}" x2="${width - right}" y1="${y(consumption)}" y2="${y(consumption)}"/>`;
  svg += '</svg><div class="tip" hidden></div>';
  box.innerHTML = svg;

  if (exportWidth) return;
  const tip = box.querySelector('.tip');
  const bars = box.querySelectorAll('.bar');
  const show = index => {
    bars.forEach((bar, i) => bar.classList.toggle('on', i === index));
    tip.innerHTML = `<b>${MONTH_FULL[index]}</b><br>Выработка: ${energy(monthly[index])} кВт·ч<br>Потребление: ${energy(consumption)} кВт·ч`;
    tip.hidden = false;
    const half = tip.offsetWidth / 2 + 4;
    const x = Math.min(Math.max(left + band * index + band / 2, half), width - half);
    tip.style.left = `${x}px`;
    tip.style.top = `${Math.min(y(monthly[index]), y(consumption))}px`;
  };
  const hide = () => {
    tip.hidden = true;
    bars.forEach(bar => bar.classList.remove('on'));
  };
  box.querySelectorAll('.hit').forEach(hit => {
    const index = Number(hit.dataset.i);
    hit.addEventListener('pointerenter', () => show(index));
    hit.addEventListener('click', () => show(index));
  });
  box.querySelector('svg').addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') hide();
  });
}

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(drawChart, 150);
});

// ---------- PDF ----------
// A real file download, not the print dialog: the result is laid out on a white A4 sheet and saved
// with html2pdf, kept in the site's vendor folder and loaded only when someone asks for the PDF. If the library cannot load, fall back to printing.
const PDF_LIBRARY = './vendor/html2pdf.bundle.min.js';
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}

function buildReport() {
  const today = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  const sheet = document.createElement('div');
  sheet.className = 'pdf-sheet';
  const page = (style, title) => {
    const box = document.createElement('section');
    box.className = 'pdf-page ' + style;
    box.innerHTML = `<header class="pdf-head"><b>${title}</b><span>Зелёный тариф · ${today}</span></header>`;
    sheet.append(box);
    return box;
  };
  const copy = (selector, style) => {
    const node = document.querySelector(selector).cloneNode(true);
    node.querySelectorAll('button, .ic, .kpi-icon, .batteries, .table-view, .tip').forEach(el => el.remove());
    node.removeAttribute('id');
    node.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    if (style) node.classList.add(style);
    return node;
  };
  const first = page('pdf-overview', state.mode === 'home' ? 'Станция для дома' : 'Станция для предприятия');
  const address = $('address').value.trim();
  if (address) {
    const line = document.createElement('p');
    line.className = 'pdf-address';
    // html2canvas treats unbroken words as one run, even across a CSS wrap.
    for (const part of address.match(/.{1,36}/gu)) {
      line.append(document.createTextNode(part), document.createElement('wbr'));
    }
    first.append(line);
  }
  first.append(copy('.result-top'), copy('.kpis'));
  const spec = document.createElement('p');
  spec.className = 'pdf-spec';
  spec.textContent = 'Пример раскладки · ' + moduleLabel() + ' на панель. Модель и комплектацию согласуем после осмотра.';
  first.append(spec);

  const second = page('pdf-breakdown', 'Энергия и допущения');
  for (const card of $('result-body').querySelectorAll('.card')) {
    const section = card.cloneNode(true);
    section.querySelectorAll('.ic, .batteries, .table-view').forEach(el => el.remove());
    const chart = section.querySelector('.chart');
    if (chart) {
      chart.removeAttribute('id');
      drawChart(chart, 680);
    }
    second.append(section);
  }
  const params = document.createElement('div');
  params.className = 'card assume';
  params.innerHTML = '<h3>Как считали</h3>';
  params.append(copy('#assume-list'));
  second.append(params);

  if ($('variants').open && state.alternative) {
    const third = page('pdf-comparison', 'Сравнение станций');
    const preview = copy('.roof-preview');
    preview.querySelectorAll('.rp-panel').forEach((panel, i) => panel.classList.toggle('on', i < state.alternative));
    preview.querySelector('figcaption').textContent = 'Вариант 2 · ' + fmt(state.alternative) + ' '
      + plural(state.alternative, ['панель', 'панели', 'панелей']);
    const note = document.createElement('p');
    note.className = 'pdf-spec';
    note.textContent = 'В колонке «На схеме» указана станция с первой страницы. В обоих вариантах одинаковые панели, скат, расход и тариф.'
      + (state.mode === 'business' ? ' Окупаемость простая, без резерва и обслуживания.' : '');
    third.append(preview, copy('.quote-data'), note);
  }
  if (!$('forecast').hidden) {
  const last = page('pdf-forecast', 'Прогноз на 25 лет');
  const selected = copy('.forecast-label', 'pdf-selected');
  selected.removeAttribute('for');
  last.append(copy('#forecast-method'), copy('#forecast-break'), copy('#forecast-plot', 'pdf-plot'),
    copy('#forecast-note'), selected, copy('#forecast-totals', 'pdf-totals'),
    copy('#forecast .quote-table'), copy('#forecast-limit', 'pdf-spec'));
  }
  Array.from(sheet.children).forEach((box, i) => {
    const foot = document.createElement('footer');
    foot.className = 'pdf-foot';
    foot.innerHTML = `<span>Предварительная оценка · цены на ${PRICES.updated} · требуется проверка инженера</span>
      <b>${i + 1} / ${sheet.children.length}</b>`;
    box.append(foot);
  });
  return sheet;
}

// Use the same summary for the print command and the export fallback.
let printSheet;
window.addEventListener('beforeprint', () => {
  if ($('result').hidden || printSheet) return;
  printSheet = buildReport();
  printSheet.classList.add('print-report');
  document.body.append(printSheet);
});
window.addEventListener('afterprint', () => {
  printSheet?.remove();
  printSheet = null;
});

async function downloadPdf() {
  window.ztGoal?.('calc_pdf');
  const button = $('pdf');
  const label = button.lastChild;
  const text = label.textContent;
  label.textContent = 'Готовим PDF…';
  button.disabled = true;
  const stage = document.createElement('div');
  stage.className = 'pdf-stage';
  try {
    const sheet = buildReport();
    if (!window.html2pdf) await loadScript(PDF_LIBRARY);
    stage.append(sheet);
    document.body.append(stage);
    await document.fonts.ready;
    // Serialize the SVG with its own styles. html2canvas otherwise clips the roof
    // to the phone viewport and loses the strokes of the suggested modules.
    for (const svg of sheet.querySelectorAll('svg')) {
      const roof = svg.closest('.roof-preview');
      const width = 680, height = roof ? 220 : svg.closest('.pdf-plot') ? 245 : 210;
      for (const item of svg.querySelectorAll('polygon,line,rect,path,text')) {
        const styles = getComputedStyle(item);
        for (const prop of ['fill','stroke','stroke-width','stroke-dasharray','font-size','font-family']) {
          item.style.setProperty(prop, styles.getPropertyValue(prop));
        }
      }
      svg.setAttribute('width', width * 2);
      svg.setAttribute('height', height * 2);
      svg.style.width = svg.style.height = '';
      const image = new Image(width, height);
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await image.decode();
      svg.replaceWith(image);
    }
    await window.html2pdf().set({
      margin: [10, 10, 12, 10],
      filename: 'raschet-solnechnoy-stancii.pdf',
      image: { type: 'jpeg', quality: 0.94 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0, windowWidth: 716 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: [] }
    }).from(sheet).save();
  } catch (error) {
    console.warn('PDF не собрался, открываем печать.', error);
    window.print();
  } finally {
    stage.remove();
    label.textContent = text;
    button.disabled = false;
  }
}

// ---------- Share link ----------
function writeHash() {
  const params = new URLSearchParams();
  if (state.shape) {
    params.set('r', handlePositions().map(point => `${point.lat.toFixed(7)},${point.lng.toFixed(7)}`).join(';'));
  }
  if (state.panel !== PANEL) {
    const { watts, lengthMm, widthMm } = state.panel;
    params.set('module', [watts, lengthMm, widthMm].join(','));
  }
  if ($('variants').open && state.alternative && state.shown) {
    params.set('alt', state.alternative);
  }
  if ($('step-roof').classList.contains('manual')) params.set('input', 'dims');
  params.set('roof', state.roof);
  if (state.roof === 'hip') params.set('shape', state.hipShape);
  if (state.roof !== 'flat') params.set('tilt', state.tilt);
  params.set('mode', state.mode);
  if (state.mode === 'business' && SHIFTS.has(state.shift)) params.set('shift', state.shift);
  if (survey[state.mode].has(quizContext)) params.set('context', quizContext);
  // Exclude the other segment's consumption even if it is still filled in on screen.
  const usage = usageKeys[selectedUnit()];
  const param = { kwh: 'kwh', bill: 'bill', houseArea: 'area', kwhBusiness: 'kwhb', billBusiness: 'billb' }[usage];
  for (const [key, name] of [[usage, param], ['tariff', 'tariff'], ['price', 'price'], ['selfUse', 'self'], ['panels', 'n']]) {
    if (state[key] !== null) params.set(name, state[key]);
  }
  forecast.save(params);
  history.replaceState(null, '', location.pathname + '#' + params);
  if (state.shown && state.chosen) {
    // The landing offers to open the same estimate again. It stays in this browser.
    try { localStorage.setItem('zt-last', JSON.stringify({ hash: String(params), kw: Math.round(state.chosen * state.panel.kilowatts * 10) / 10, at: Date.now() })); } catch { /* storage is optional */ }
  }
  return params;
}

const shareDialog = $('share-dialog');
const manualLink = $('share-manual').querySelector('input');
function share() {
  $('share-manual').hidden = true;
  manualLink.value = '';
  shareDialog.showModal();
}
$('share-cancel').addEventListener('click', () => shareDialog.close());
$('share-private').addEventListener('click', () => sendLink(false));
$('share-full').addEventListener('click', () => sendLink(true));

async function sendLink(includeRoof) {
  // Start with the validated state, never forward the incoming query or arbitrary hash fields.
  const params = writeHash();
  if (!includeRoof) {
    for (const key of ['r', 'n', 'alt', 'input']) params.delete(key);
  }
  const link = new URL(location.pathname, location.origin);
  link.hash = params.toString();
  const url = link.href;
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Расчёт солнечной станции', url });
    } else {
      await navigator.clipboard.writeText(url);
      $('share').lastChild.textContent = 'Ссылка скопирована';
    }
    shareDialog.close();
  } catch (error) {
    if (error?.name === 'AbortError') return;
    $('share-manual').hidden = false;
    manualLink.value = url;
    manualLink.focus();
    manualLink.select();
  }
}

function setRadio(name, value) {
  const input = [...document.getElementsByName(name)].find(item => item.value === value);
  if (input) input.checked = true;
  return Boolean(input);
}

function restore() {
  const params = new URLSearchParams(location.hash.slice(1));
  state.panel = readModule((params.get('module') || '').split(',').map(Number)) ?? PANEL;
  syncModule();
  const roof = params.get('roof') === 'pitched' ? 'gable' : params.get('roof');
  if (setRadio('roof', roof)) state.roof = roof;
  if (setRadio('hip-shape', params.get('shape'))) state.hipShape = params.get('shape');
  if (setRadio('tilt', params.get('tilt'))) state.tilt = Number(params.get('tilt'));
  if (setRadio('mode', params.get('mode'))) state.mode = params.get('mode');
  if (state.mode === 'business' && SHIFTS.has(params.get('shift'))) state.shift = params.get('shift');
  for (const [key, name, input] of [['bill', 'bill', 'bill'], ['kwh', 'kwh', 'kwh-home'], ['kwhBusiness', 'kwhb', 'kwh'], ['billBusiness', 'billb', 'bill-b'], ['houseArea', 'area', 'house-area']]) {
    state[key] = parseNumber(params.get(name) ?? '');
    if (state[key]) $(input).value = fmt(state[key]);
  }
  setRadio('unit-home', state.kwh ? 'kwh-home' : state.bill ? 'bill' : state.houseArea ? 'house-area' : 'kwh-home');
  setRadio('unit-business', state.kwhBusiness ? 'kwh' : 'bill-b');
  state.tariff = parseNumber(params.get('tariff') ?? '');
  state.price = parseNumber(params.get('price') ?? '');
  state.selfUse = readShare(params.get('self'));
  state.power = parseNumber(params.get('kw') ?? '');
  const panels = Number(params.get('n'));
  const points = (params.get('r') ?? '').split(';').map(pair => pair.split(',').map(Number))
    .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180)
    .map(([lat, lng]) => ({ lat, lng }));
  if (points.length >= neededPoints()) {
    state.shape = shapeFromPoints(shapeKind(), points.slice(0, neededPoints()));
    if (state.shape) state.points = handlePositions();
  }
  const alt = Number(params.get('alt'));
  return { ready: Boolean(state.shape && hasUsage()), panels: Number.isSafeInteger(panels) && panels > 0 ? panels : null, alt: Number.isSafeInteger(alt) && alt > 0 ? alt : null };
}

$('count-range').addEventListener('input', () => {
  state.panels = Number($('count-range').value);
  $('count-out').textContent = fmt(state.panels);
  updateRoofPreview(state.panels, Number($('count-range').max));
  scheduleCalc(120);
});

// ---------- Map events ----------
let hereZoom = 12;
let loadingMap = false;

// Keep manual entry and shared estimates independent of map script latency.
async function ensureMap() {
  if (loadingMap || view) return;
  loadingMap = true;
  try {
    const { createMapView } = await import('./map-view.js?v=6');
    view = await createMapView($('map'), {
      center: state.here ?? START, zoom: hereZoom,
      onTiles(available) {
        $('map-loading').hidden = available;
        if (!available) $('map-loading').textContent = 'Снимки не загрузились. Проверьте соединение или выберите «По размерам».';
      }
    });
    if (view.provider !== 'esri') $('map-loading').hidden = true;
    attachView();
    if (state.shape) view.fitPoints(shapeCorners(state.shape));
    else if (state.here) view.setView(state.here, hereZoom);
  } catch {
    document.documentElement.dataset.map = 'none';
    updateHint();
    $('map-loading').textContent = 'Карта недоступна. Выберите «По размерам» и укажите длину и ширину.';
  } finally {
    loadingMap = false;
  }
}

function attachView() {
  document.documentElement.dataset.map = view?.provider ?? 'none';
  $('map-note').hidden = view?.provider !== 'esri';
  if (!view) return;
  view.onClick(onMapClick);
  view.onMove(onMapMove);
  view.onZoom(updateHint);
  if (state.here) view.here(state.here);
  syncHandles();
  redraw();
  drawPanels();
  updateHint();
}

// ---------- Start ----------
function start() {
  const params = new URLSearchParams(location.hash.slice(1));
  let query = new URLSearchParams(location.search).get('q')?.trim().slice(0, 160);
  const pickup = params.has('pickup');
  if (pickup) {
    params.delete('pickup');
    try {
      query = sessionStorage.getItem('zt-address')?.slice(0, 160);
      sessionStorage.removeItem('zt-address');
      const point = JSON.parse(sessionStorage.getItem('zt-point'));
      sessionStorage.removeItem('zt-point');
      if (Number.isFinite(point?.lat) && Number.isFinite(point?.lng)) {
        // The roof was already found on the landing map.
        state.here = { lat: point.lat, lng: point.lng };
        hereZoom = closeZoom();
        $('address').value = String(point.label || query || '').slice(0, 160);
        query = null;
      }
    } catch { /* Manual search still works without storage. */ }
    if (!query && !state.here) status('Введите адрес ещё раз или найдите здание на карте.');
  }
  if (location.search || pickup) history.replaceState(null, '', location.pathname + '#' + params);
  const manualEntry = params.get('input') === 'dims';
  const restored = restore();
  if (manualEntry) {
    document.querySelector('[name="roof-input"][value="dims"]').click();
  }
  syncRoofControls();
  syncModeControls();
  updateAreaEstimate();
  updateTools();
  if (!manualEntry) ensureMap();
  roofChanged();
  if (restored.ready) {
    state.panels = restored.panels && Math.round(restored.panels);
    state.alternative = restored.alt && Math.min(restored.alt, state.layout?.count || 0);
    $('variants').open = Boolean(restored.alt);
    calculate({ scroll: false });
  }
  if (query && !restored.ready) {
    $('address').value = query;
    // Only the bundled city list can be used without a deliberate search action.
    if (localCity(query)) $('search-form').requestSubmit();
    else status('Проверьте адрес и нажмите «Найти» или укажите размеры без поиска.');
  }
}

start();
