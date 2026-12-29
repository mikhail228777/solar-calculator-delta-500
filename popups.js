import { suggestStation } from './cinema.js?v=16';

// Pop-ups: one at a time, never over an open dialog, a form or the held day scene.
// A closed one does not return for a week. ?pop=bill, ?pop=last or ?pop=leave shows one at once.
const WEEK = 7 * 864e5;
const forced = new URLSearchParams(location.search).get('pop');
const phone = matchMedia('(max-width: 767px)');
const memory = {
  get: key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set: (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is optional */ } }
};
const goal = name => window.ztGoal?.(name);
const rubles = value => Math.round(value).toLocaleString('ru-RU') + ' ₽';
const mode = () => document.body.dataset.mode;
const rested = name => forced === name || !(Date.now() - (memory.get('zt-pop-' + name) ?? 0) < WEEK);
const rest = name => { if (!forced) memory.set('zt-pop-' + name, Date.now()); };

const card = document.getElementById('pop-card');
const body = card.querySelector('.pop-body');
const leave = document.getElementById('pop-leave');
let open = null;
let shown = 0;

function busy() {
  const active = document.activeElement;
  return Boolean(open || document.querySelector('dialog[open]')
    || (active?.matches('input:not([type=range],[type=checkbox],[type=radio]), select, textarea') && active.value));
}
function show(name, html) {
  open = name;
  shown++;
  body.innerHTML = html;
  card.dataset.pop = name;
  card.hidden = false;
  requestAnimationFrame(() => card.classList.add('in'));
  goal(`pop_${name}_show`);
}
function hide() {
  if (!open) return;
  rest(open);
  open = null;
  const inside = card.contains(document.activeElement);
  card.classList.remove('in');
  setTimeout(() => { if (!open) card.hidden = true; }, 260);
  if (inside) document.activeElement.blur();
}
card.querySelector('.pop-close').addEventListener('click', hide);
document.addEventListener('keydown', event => { if (event.key === 'Escape' && open && !document.querySelector('dialog[open]')) hide(); });

// 1. The monthly bill in one tap: an answer first, the calculator after it.
const BILLS = { home: [2000, 4000, 8000], business: [90000, 150000, 300000] };
function bill() {
  show('bill', `<h2 id="pop-title">Сколько платите за свет в месяц?</h2>
    <div class="pop-choices">${BILLS[mode()].map(sum => `<button type="button" data-bill="${sum}">${rubles(sum)}</button>`).join('')}</div>
    <p class="pop-note" role="status">Нажмите сумму, и покажем подходящую станцию.</p>`);
}
body.addEventListener('click', event => {
  const choice = event.target.closest('[data-bill]');
  if (!choice) return;
  const sum = Number(choice.dataset.bill);
  const best = suggestStation(mode(), sum);
  body.querySelectorAll('[data-bill]').forEach(button => button.setAttribute('aria-pressed', String(button === choice)));
  body.querySelector('.pop-note').innerHTML = `<b>≈ ${rubles(best.saving)}</b> экономии в год<span>Станция ${best.kw} кВт под ключ: ${rubles(best.cost)}${mode() === 'home' ? ' без батареи' : ''}</span>`;
  let go = body.querySelector('.btn');
  if (!go) {
    go = document.createElement('a');
    go.className = 'btn btn-gold';
    go.textContent = mode() === 'home' ? 'Показать на моей крыше' : 'Показать на крыше здания';
    go.addEventListener('click', () => { rest('bill'); goal('pop_bill_go'); });
    body.append(go);
  }
  go.href = './raschet.html#' + new URLSearchParams({ mode: mode(), [mode() === 'home' ? 'bill' : 'billb']: sum, kw: best.kw });
  goal('pop_bill_pick');
});

// 2. A visitor who has already calculated goes on from the same place.
const last = memory.get('zt-last');
const recent = last && typeof last.hash === 'string' && Number.isFinite(last.kw) && Date.now() - last.at < 30 * 864e5;
function again() {
  const kw = recent ? last.kw : 5;
  show('last', `<h2 id="pop-title">Ваш расчёт сохранился</h2>
    <p class="pop-note"><span>В прошлый раз выбрали станцию ${kw.toLocaleString('ru-RU')} кВт. Продолжим?</span></p>`);
  const go = document.createElement('a');
  go.className = 'btn btn-gold';
  go.textContent = 'Открыть расчёт';
  go.href = './raschet.html#' + (recent ? last.hash : 'mode=home&kw=5');
  go.addEventListener('click', () => { rest('last'); goal('pop_last_go'); });
  body.append(go);
}

// 3. The pointer goes for the tab bar: offer to look at the roof first. Computers only.
function leaving() {
  rest('leave');
  hide();
  shown++;
  leave.showModal();
  goal('pop_leave_show');
}
leave.addEventListener('click', event => { if (event.target === leave || event.target.closest('[data-close]')) leave.close(); });

// Next to the quiz and the last form a corner card would only be in the way.
const forms = new IntersectionObserver(entries => {
  if (!forced && entries.some(entry => entry.isIntersecting)) hide();
}, { threshold: .4 });
forms.observe(document.getElementById('quiz-card'));
forms.observe(document.querySelector('.estimate-exit'));

if (forced === 'bill') setTimeout(bill, 700);
else if (forced === 'last') setTimeout(again, 700);
else if (forced === 'leave') setTimeout(leaving, 700);
else {
  if (recent && rested('last')) setTimeout(() => { if (!busy()) again(); }, 1800);
  let timer = 0;
  new IntersectionObserver(([entry]) => {
    clearTimeout(timer);
    if (entry.isIntersecting && shown < 2 && rested('bill')) timer = setTimeout(() => { if (!busy()) bill(); }, 5000);
  }, { threshold: phone.matches ? .2 : .55 }).observe(document.getElementById('prices'));
  const from = performance.now();
  if (matchMedia('(hover: hover) and (min-width: 1100px)').matches) {
    document.documentElement.addEventListener('mouseleave', event => {
      if (event.clientY > 0 || performance.now() - from < 12000 || shown > 1 || !rested('leave')) return;
      if (open || !busy()) leaving();
    });
  }
}
