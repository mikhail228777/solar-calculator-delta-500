import { createMapView } from './map-view.js?v=6';
import { localCity, searchAddresses } from './providers.js';

// The last question of the quiz: the visitor finds the house on a satellite map right there.
// The chosen point goes to the calculator, which opens on the same roof.
const $ = id => document.getElementById(id);
const form = $('quiz-form');
const box = $('quiz-map');
const note = $('quiz-map-note');
const list = $('quiz-found');
const START = { lat: 47.2357, lng: 39.7015 };
let view = null;
let opening = null;
let search = null;
export let picked = null;

const say = (text, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); };
const idle = 'Найдите адрес или нажмите на крышу на карте.';

function pick(point, label = '') {
  picked = { ...point, label };
  view?.here(point);
  $('quiz-go').textContent = 'Обвести эту крышу';
}
function reset() {
  picked = null;
  $('quiz-go').textContent = 'Перейти к разметке';
}
function show(place) {
  list.hidden = true;
  const exact = place.kind === 'building';
  const point = { lat: place.lat, lng: place.lon };
  form.elements.q.value = place.label;
  view?.setView(point, exact ? 19 : place.kind === 'city' ? 13 : 17);
  if (exact) {
    pick(point, place.label);
    say('Дом найден. Если метка стоит не там, нажмите на свою крышу.');
  } else {
    reset();
    say('Приблизьте карту и нажмите на свою крышу.');
  }
}

export function openPlaceMap() {
  opening ??= createMapView(box, {
    center: START, zoom: 12, plain: true,
    onTiles(available) {
      box.classList.toggle('blank', !available);
      if (!available) say('Снимки не загрузились. Укажите адрес или размеры крыши.', true);
    }
  }).then(map => {
    view = map;
    box.classList.add('ready');
    if (!box.classList.contains('blank')) say(idle);
    view.onClick(point => {
      if (view.getZoom() < 16) {
        view.setView(point, 18);
        say('Теперь нажмите на свою крышу.');
        return;
      }
      pick(point);
      say('Отметили. Осталось обвести крышу.');
    });
  }).catch(() => {
    box.classList.add('blank');
    say('Карта сейчас не открылась. Укажите адрес или размеры крыши.', true);
  });
  view?.resize();
  return opening;
}

$('quiz-find').addEventListener('click', find);
form.elements.q.addEventListener('keydown', event => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  find();
});
form.elements.q.addEventListener('input', () => { if (picked?.label) reset(); });

async function find() {
  const query = form.elements.q.value.trim();
  list.hidden = true;
  if (query.length < 3) {
    say('Введите город, улицу и номер дома.', true);
    form.elements.q.focus();
    return;
  }
  search?.abort();
  search = new AbortController();
  const { signal } = search;
  say('Ищем адрес…');
  try {
    const city = localCity(query);
    const places = city ? [city] : await view?.geocode?.(query) ?? await searchAddresses(query, signal);
    if (signal.aborted) return;
    if (!places.length) say('Не нашли такой адрес. Найдите дом на карте и нажмите на него.', true);
    else if (places.length === 1 || places[0].kind === 'building') show(places[0]);
    else {
      say('Выберите подходящий адрес:');
      list.replaceChildren(...places.slice(0, 4).map(place => {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = place.label;
        button.addEventListener('click', () => show(place));
        item.append(button);
        return item;
      }));
      list.hidden = false;
    }
  } catch {
    if (!signal.aborted) say('Поиск не ответил. Найдите дом на карте и нажмите на него.', true);
  }
}
