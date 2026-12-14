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
    assemble();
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
