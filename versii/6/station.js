// The finished drawing is plain SVG. The animation layers only exist during assembly.
const plan = document.querySelector('.system-plan');
const replay = document.querySelector('.replay');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let sequence = [];

function finish() {
  sequence.forEach(animation => animation.cancel());
  sequence = [];
  replay.classList.remove('playing');
  plan.classList.remove('awaiting');
}

function assemble() {
  if (system.dataset.flow !== 'day') showFlow('day');
  finish();
  if (reduced.matches) return;
  replay.classList.add('playing');
  const easeOut = 'cubic-bezier(.18,.72,.24,1)';
  function cue(selector, keyframes, delay, duration, stagger = 0, easing = easeOut) {
    plan.querySelectorAll(selector).forEach((el, i) => {
      sequence.push(el.animate(keyframes, { delay: delay + i * stagger, duration, easing, fill: 'backwards' }));
    });
  }
  const drop = [
    { opacity: 0, transform: 'translateY(-110px)' },
    { opacity: 1, offset: .36 },
    { opacity: 1, transform: 'translateY(0)' }
  ];
  const enter = [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }];
  const fade = [{ opacity: 0 }, { opacity: 1 }];
  const draw = [
    { strokeDasharray: '1 1', strokeDashoffset: '1' },
    { strokeDasharray: '1 1', strokeDashoffset: '0' }
  ];
  cue('.plan-sun', [{ transform: 'translate(-45px,84px)', opacity: .08 }, { transform: 'none', opacity: 1 }], 0, 1700);
  cue('use[href="#rail"]', drop, 0, 570, 60);
  cue('.module-piece', drop, 390, 750, 92);
  cue('.panel-glass, .part-one > :not(.panel-array, g)', fade, 1580, 300);
  cue('.glint', [
    { transform: 'translateX(-130px)', opacity: 0 },
    { opacity: 1, offset: .35 },
    { transform: 'translateX(470px)', opacity: 0 }
  ], 1800, 1000, 0, 'ease-in-out');
  cue('.part-two', enter, 1620, 460);
  cue('.wire', draw, 1790, 480, 560, 'ease-in-out');
  cue('.inverter-signal', draw, 2200, 390);
  cue('.part-three', enter, 2180, 460);
  cue('.charge', draw, 2730, 490);
  cue('.power-dot', fade, 3280, 180);
  cue('.window', [
    { fill: '#2a3230' }, { fill: '#ffd555', offset: .55 }, { fill: '#fff2b1' }
  ], 3320, 430, 80);
  sequence.at(-1).onfinish = finish;
}

// Scroll is never intercepted. A quick skip lands on the completed diagram.
if (plan.animate && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < .27) return;
    observer.disconnect();
    if (plan.classList.contains('awaiting')) assemble();
  }, { threshold: .27 });
  replay.hidden = reduced.matches;
  if (!reduced.matches) {
    plan.classList.add('awaiting');
    observer.observe(plan);
  }
  replay.addEventListener('click', () => { observer.disconnect(); assemble(); });
  document.querySelector('.system-parts').addEventListener('click', () => { observer.disconnect(); finish(); });
  reduced.addEventListener('change', () => {
    replay.hidden = reduced.matches;
    if (reduced.matches) { observer.disconnect(); finish(); }
  });
}

// Light pulses follow the actual wires in the diagram and stop after two passes.
const system = document.getElementById('system');
const flowButtons = [...system.querySelectorAll('[data-flow-set]')];
const captions = {
  day: document.getElementById('flow-description').textContent,
  night: 'Вечером приборы работают от батареи. Если заряда не хватает, помогает сеть.',
  outage: 'Без сети батарея через гибридный инвертор питает только выбранные приборы. Обычная сетевая станция отключится.'
};
const traces = [...plan.querySelectorAll('.wire')].map(wire => {
  const pulse = wire.cloneNode(false);
  pulse.setAttribute('class', 'current');
  wire.after(pulse);
  return pulse;
});
function showFlow(mode) {
  finish();
  system.dataset.flow = mode;
  for (const button of flowButtons) {
    button.setAttribute('aria-pressed', String(mode === button.dataset.flowSet));
  }
  document.getElementById('flow-description').textContent = captions[mode];
  if (!plan.animate || reduced.matches) return;
  for (const index of mode === 'day' ? [0,1,2] : [1,2]) {
    const reverse = index === 1 && mode !== 'day';
    const offset = mode === 'day' ? (index ? 450 : 0) : (index === 2 ? 520 : 0);
    sequence.push(traces[index].animate([
      { strokeDashoffset: reverse ? '-1' : '0.13', opacity: .8 },
      { strokeDashoffset: reverse ? '0.13' : '-1', opacity: 1 }
    ], { duration: index === 2 ? 1200 : 650, iterations: 2, delay: offset }));
  }
}
for (const button of flowButtons) {
  button.addEventListener('click', () => showFlow(button.dataset.flowSet));
}
document.querySelector('.roof-point').addEventListener('click', () => {
  showFlow(document.body.classList.contains('night-view') ? 'night' : 'day');
});

// Keep the same power scenario when switching between diagram and installation.
const views = system.querySelectorAll('button[data-view]');
const room = system.querySelector('.plant-room');
const parts = [...system.querySelectorAll('.system-parts details')];
const pins = room.querySelectorAll('[data-part]');
function selectView(view) {
  finish();
  system.dataset.view = view;
  room.hidden = view !== 'room';
  plan.style.display = room.hidden ? '' : 'none';
  for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === view));
}
function selectPart() {
  for (const pin of pins) pin.setAttribute('aria-pressed', String(parts[pin.dataset.part].open));
}
for (const button of views) {
  button.addEventListener('click', () => {
    selectView(button.dataset.view);
    if (!room.hidden && !parts.slice(1).some(part => part.open)) parts[1].open = true;
  });
}
for (const pin of pins) {
  pin.addEventListener('click', () => {
    parts[pin.dataset.part].open = true;
    selectPart();
  });
}
for (const part of parts) {
  part.addEventListener('toggle', () => {
    if (part === parts[0] && part.open && !room.hidden) selectView('plan');
    selectPart();
  });
}
