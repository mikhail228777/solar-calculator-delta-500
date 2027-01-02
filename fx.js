// Effects for the A/B test, rewritten without React from Magic UI (MIT, vendor/magicui/LICENSE):
// b: Border Beam, Shimmer Button, Number Ticker. c: Lens, Magic Card, Text Animate, Animated Beam.
const version = document.documentElement.dataset.ab;
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const all = selector => [...document.querySelectorAll(selector)];
const add = (parent, className) => {
  const layer = document.createElement('span');
  layer.className = className;
  layer.setAttribute('aria-hidden', 'true');
  parent.append(layer);
  return layer;
};

if (version === 'b') {
  all('.fly-form, .cover-form').forEach(form => add(form, 'fx-beam').append(document.createElement('i')));
  all('#example-link, .price-cards .popular .btn, .bottom-bar .btn').forEach(button => {
    button.classList.add('fx-shimmer');
    add(button, 'fx-spark');
  });

  // Sums roll to the new value instead of jumping. Other code keeps writing the final text as before.
  const sums = ['fact-saving', 'fact-cost', 'bill-after', 'saved-month', 'array-cost', 'saved-year']
    .map(id => ({ node: document.getElementById(id), shown: 0 }));
  const value = text => Number(text.replace(/\D/g, ''));
  let frame = 0;
  const tick = now => {
    let busy = false;
    for (const sum of sums) {
      if (!sum.start) continue;
      const t = Math.min(1, (now - sum.start) / sum.time);
      sum.shown = Math.round(sum.from + (sum.to - sum.from) * (1 - (1 - t) ** 4));
      sum.node.textContent = t < 1 ? sum.text.replace(/\d[\d\s]*\d|\d/, sum.shown.toLocaleString('ru-RU')) : sum.text;
      if (t < 1) busy = true;
      else {
        sum.start = 0;
        sum.shown = sum.to;
        sum.node.removeAttribute('aria-busy');
      }
    }
    changes.takeRecords();
    frame = busy ? requestAnimationFrame(tick) : 0;
  };
  const roll = (sum, time) => {
    const text = sum.node.textContent;
    const to = value(text);
    if (!to || quiet.matches) return;
    Object.assign(sum, { text, to, from: sum.shown, start: performance.now(), time });
    sum.node.setAttribute('aria-busy', 'true');
    frame ||= requestAnimationFrame(tick);
  };
  const changes = new MutationObserver(records => {
    const nodes = new Set(records.map(record => record.target.nodeType === 3 ? record.target.parentNode : record.target));
    for (const sum of sums) if (nodes.has(sum.node)) roll(sum, sum.shown ? 420 : 1100);
  });
  for (const sum of sums) {
    changes.observe(sum.node, { childList: true, characterData: true, subtree: true });
    roll(sum, 1100);
  }
}

if (version === 'c') {
  // Lens: real photographs of finished work can be examined up close.
  const zoom = 2.3;
  let looked = false;
  for (const figure of all('.work')) {
    const photo = figure.querySelector('img');
    if (!photo) continue;
    figure.classList.add('fx-look');
    const hint = add(figure, 'fx-hint');
    hint.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 8v5M8 10.5h5"/></svg>';
    const lens = add(figure, 'fx-lens');
    let timer;
    const move = event => {
      const box = photo.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      const scale = Math.max(box.width / photo.naturalWidth, box.height / photo.naturalHeight);
      const width = photo.naturalWidth * scale;
      const height = photo.naturalHeight * scale;
      const [px, py] = getComputedStyle(photo).objectPosition.split(' ').map(part => parseFloat(part) / 100);
      const radius = lens.offsetWidth / 2;
      const touch = event.pointerType === 'touch';
      lens.style.backgroundImage = `url("${photo.currentSrc || photo.src}")`;
      lens.style.backgroundSize = `${width * zoom}px ${height * zoom}px`;
      lens.style.backgroundPosition = `${radius - (x - (box.width - width) * px) * zoom}px ${radius - (y - (box.height - height) * py) * zoom}px`;
      // Above the finger, so the hand does not cover it.
      lens.style.translate = `${x - radius}px ${Math.max(-radius * .2, y - radius - (touch ? 76 : 0))}px`;
      figure.classList.add('looking');
      if (!looked) window.ztGoal?.('lens');
      looked = true;
      clearTimeout(timer);
      if (touch) timer = setTimeout(hide, 2600);
    };
    const hide = () => figure.classList.remove('looking');
    figure.addEventListener('pointerdown', move);
    figure.addEventListener('pointermove', move);
    figure.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') hide(); });
    figure.addEventListener('pointercancel', hide);
  }

  // Magic Card: light follows the pointer. On a phone it rests on the card in the middle of the screen.
  const cards = all('.price-cards li');
  cards.forEach(card => {
    card.classList.add('fx-card');
    add(card, 'fx-glow');
    card.addEventListener('pointermove', event => {
      const box = card.getBoundingClientRect();
      // The section is zoomed on large screens, custom properties are not.
      const k = box.width / card.offsetWidth;
      card.style.setProperty('--mx', (event.clientX - box.left) / k + 'px');
      card.style.setProperty('--my', (event.clientY - box.top) / k + 'px');
    });
  });
  if (!matchMedia('(hover: hover)').matches) {
    const middle = new IntersectionObserver(entries => entries.forEach(entry => entry.target.classList.toggle('lit-up', entry.isIntersecting)),
      { rootMargin: '-45% 0px -45% 0px' });
    cards.forEach(card => middle.observe(card));
  }

  // Text Animate: headings arrive word by word, once.
  if (!quiet.matches) {
    const arrive = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('fx-said');
      arrive.unobserve(entry.target);
    }), { rootMargin: '0px 0px -12% 0px' });
    for (const heading of all('main > section:not(.hero) h2')) {
      if (heading.getBoundingClientRect().top < innerHeight) continue;
      const texts = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (texts.nextNode()) nodes.push(texts.currentNode);
      for (const node of nodes) {
        let word = 0;
        const parts = node.textContent.split(/([ \n\t]+)/).map(part => {
          if (!part.trim()) return part;
          const span = document.createElement('span');
          span.className = 'fx-word';
          span.style.setProperty('--n', word++);
          span.textContent = part;
          return span;
        });
        node.replaceWith(...parts);
      }
      heading.classList.add('fx-say');
      arrive.observe(heading);
    }
  }

  // Animated Beam: energy runs along the wires from the panels and the grid to the equipment.
  const wires = document.querySelector('.plant-flow svg');
  wires.querySelectorAll('path').forEach((path, i) => {
    const run = path.cloneNode();
    run.setAttribute('class', i ? 'fx-run fx-run-grid' : 'fx-run fx-run-solar');
    run.setAttribute('pathLength', '100');
    run.removeAttribute('stroke');
    wires.append(run);
  });
}
