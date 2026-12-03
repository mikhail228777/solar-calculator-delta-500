// Landing page behaviour. Forms work without scripts: the address form opens raschet.html?q=…

// Yandex Metrika goals, once a counter is installed: window.ym(COUNTER_ID, 'reachGoal', name).
const COUNTER_ID = null;
const reachGoal = name => {
  if (COUNTER_ID && typeof window.ym === 'function') window.ym(COUNTER_ID, 'reachGoal', name);
};
document.querySelectorAll('[data-goal]').forEach(element => {
  element.addEventListener(element.tagName === 'FORM' ? 'submit' : 'click', () => reachGoal(element.dataset.goal));
});

// The phone-width call to action appears once the hero has scrolled away.
const sticky = document.getElementById('sticky');
const hero = document.querySelector('.hero');
const finalBlock = document.getElementById('contact');
if (sticky && hero && 'IntersectionObserver' in window) {
  let heroVisible = true;
  let finalVisible = false;
  const update = () => { sticky.hidden = heroVisible || finalVisible; };
  new IntersectionObserver(([entry]) => { heroVisible = entry.isIntersecting; update(); }).observe(hero);
  if (finalBlock) new IntersectionObserver(([entry]) => { finalVisible = entry.isIntersecting; update(); }).observe(finalBlock);
}

// Call-back form: validated here; sending is connected once the company names where leads go.
const form = document.getElementById('callback');
const status = document.getElementById('callback-status');
form?.addEventListener('submit', event => {
  event.preventDefault();
  const phone = form.elements.phone.value.replace(/\D/g, '');
  status.classList.remove('bad');
  if (phone.length < 10) {
    status.textContent = 'Проверьте номер: нужно 10 цифр после +7.';
    status.classList.add('bad');
    form.elements.phone.focus();
    return;
  }
  if (!form.elements.consent.checked) {
    status.textContent = 'Отметьте согласие на обработку персональных данных.';
    status.classList.add('bad');
    return;
  }
  reachGoal('callback');
  status.textContent = 'Демо-версия: заявка пока не отправляется. Подключим, когда будет понятно, куда её присылать.';
});
