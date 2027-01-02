import {scenes, projection, line, renderPanels} from './pv-array.js?v=1';

// Every guide and every hotspot on the array follows the same projection
// as its corresponding module. Only the house and the cable exit are fixed.
function study(name, photo) {
  const {corners,cols,rows} = scenes[name];
  const at = projection(corners);
  const guides = [-.1,1.1].map(v => line(at(-.03,v),at(1.03,v))+
    [0,1].map(u => line(at(u-.012,v-.05),at(u+.012,v+.05))).join('')).join('');
  const rails = [], mounts = [], route = [];
  for (let j=0; j<rows; j++) {
    for (const fraction of [.24,.76]) {
      const v = (j+fraction)/rows;
      rails.push(line(at(.01,v),at(.99,v)));
      for (let i=0; i<cols; i++) mounts.push(at((i+.5)/cols,v));
    }
    const v = (j+.5)/rows;
    route.push(...(j%2 ? [.06,.94] : [.94,.06]).map(u=>at(u,v)));
  }
  return {
    ...photo, array:line(...corners)+'Z', guides, rails:rails.join(''), mounts,
    wire:line(...route, ...photo.exit),
    points:[at(2/cols,1/rows),mounts.at(-2),photo.inverter]
  };
}
const views = {
  wide: study('wide', {
    width:1920, height:1086, lens:[307,297], radius:188,
    outline:'M649 409L1069 219L1456 170L1698 313Z',
    exit:[[1432,342],[1569,330],[1598,352],[1601,563],[1532,572]], inverter:[1598,442]
  }),
  tall: study('tall', {
    width:1080, height:1910, lens:[283,302], radius:191,
    outline:'M54 815L436 654L638 664L1039 850Z',
    exit:[[877,842],[980,847],[988,874],[991,1097],[929,1096]], inverter:[990,948]
  })
};

for (const surface of document.querySelectorAll('[data-pv]')) {
  surface.innerHTML = renderPanels(surface.dataset.pv);
}

const section = document.getElementById('roof-study');
const find = selector => section.querySelector(selector);
const figure = find('.before-after');
const slider = find('.ba-range');
const inspection = find('.roof-inspect');
const lens = find('.roof-lens');
const shots = [...lens.querySelectorAll('img')];
const captions = [...section.querySelectorAll('.roof-copy > div')];
const layerButtons = [...section.querySelectorAll('.roof-layers button')];
const viewButtons = [...section.querySelectorAll('[data-roof-view]')];
const zoom = find('.roof-zoom');
const portrait = matchMedia('(max-width:659px)');
const descriptions = [
  'Стык четырёх модулей с ровными зазорами',
  'Металлический зажим на шве кровли под рамой панели',
  'Кабели закреплены на направляющей под панелью'
];
let layer = 0;

function drawing() {
  const view = portrait.matches ? views.tall : views.wide;
  const [x,y] = view.points[layer];
  const [cx,cy] = view.lens;
  const r = view.radius;
  const line = portrait.matches ? 'H'+x+'V'+y : 'H'+(x-94)+'L'+x+' '+y;
  const detail = [
    '<path class="selected-array" d="'+view.array+'"/><path class="ticks" d="'+view.guides+'"/>',
    '<path class="rails" d="'+view.rails+'"/>'+view.mounts.map(([x,y]) =>
      '<rect x="'+(x-6)+'" y="'+(y-6)+'" width="12" height="12" rx="2" fill="#ffce45"/>').join(''),
    '<path class="wire-bed" d="'+view.wire+'"/><path class="conduit" d="'+view.wire+'"/>'
  ][layer];
  // The elbow on the portrait version must stay outside the loupe.
  const link = portrait.matches && x < cx+r+58
    ? 'H'+(cx+r+58)+'V'+(y-100)+'L'+x+' '+y : line;
  find('.roof-drawing').innerHTML = `<svg viewBox="0 0 ${view.width} ${view.height}" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <g class="roof-outline"><path d="${view.outline}"/><path d="${view.array}"/></g>
    <g class="roof-highlight">${detail}</g>
    <g class="roof-connector"><path pathLength="1" d="M${cx+r} ${cy}${link}"/>
      <circle cx="${x}" cy="${y}" r="22" fill="#121b2c88"/><circle cx="${x}" cy="${y}" r="8" fill="#ffce45" stroke="none"/>
    </g>
    <g class="roof-reticle" transform="translate(${cx} ${cy})">
      <circle r="${r+16}" stroke-dasharray="1 9" opacity=".8"/>
      <path d="M-${r+36} 0H-${r-6}M0 -${r+36}V-${r-6}M0 ${r-6}V${r+36}"/>
    </g>
    </svg>`;
  // The reticle is also a hit target for the same accessible zoom button.
  lens.style.setProperty('--pin-x', (x-cx+r)*50/r+'%');
  lens.style.setProperty('--pin-y', (y-cy+r)*50/r+'%');
  lens.style.left = 100*cx/view.width+'%';
  lens.style.top = 100*cy/view.height+'%';
  lens.style.width = 200*r/view.width+'%';
}

function select(index) {
  layer = (index+shots.length)%shots.length;
  layerButtons.forEach((b,i) => {
    b.setAttribute('aria-pressed',String(i===layer));
    shots[i].classList.toggle('selected',i===layer);
    captions[i].hidden = i!==layer;
  });
  const title = captions[layer].querySelector('h3').textContent;
  lens.setAttribute('aria-label','Увеличить · '+descriptions[layer]);
  find('#zoom-title').textContent = title;
  const image = find('.roof-zoom img');
  if (zoom.open) image.src = shots[layer].src;
  image.alt = descriptions[layer];
  drawing();
}
const hint = find('#roof-hint');
const compareHint = hint.textContent;
function setMode(mode) {
  const plan = mode==='plan';
  figure.dataset.mode = mode;
  inspection.hidden = !plan;
  slider.disabled = plan;
  figure.classList.remove('hint');
  viewButtons.forEach(b => b.setAttribute('aria-pressed', String(mode===b.dataset.roofView)));
  hint.textContent = plan ? 'Выберите деталь и нажмите на круг, чтобы рассмотреть её ближе.' : compareHint;
  if (plan) drawing();
}
viewButtons.forEach(b => b.addEventListener('click', () => setMode(b.dataset.roofView)));
layerButtons.forEach((b,i) => b.addEventListener('click', () => select(i)));
function fitArray() {
  const name = portrait.matches ? 'tall' : 'wide';
  const {width,height} = views[name];
  const array = find('.house-array');
  array.setAttribute('viewBox', '0 0 '+width+' '+height);
  array.innerHTML = renderPanels(name);
}
fitArray();
portrait.addEventListener('change', () => {
  fitArray();
  drawing();
});
lens.addEventListener('click', () => {
  find('.roof-zoom img').src = shots[layer].src;
  zoom.showModal();
});
find('.roof-close').addEventListener('click', () => zoom.close());
find('.zoom-controls button:first-child').addEventListener('click', () => select(layer-1));
find('.zoom-controls button:last-child').addEventListener('click', () => select(layer+1));
zoom.addEventListener('keydown', e => {
  if (e.key==='ArrowRight') select(layer+1);
  if (e.key==='ArrowLeft') select(layer-1);
});
zoom.addEventListener('click', e => {
  if(e.target!==zoom) return;
  const bounds = zoom.getBoundingClientRect();
  if (e.clientX<bounds.left || e.clientX>bounds.right || e.clientY<bounds.top || e.clientY>bounds.bottom) zoom.close();
});
slider.addEventListener('input', () => {
  slider.setAttribute('aria-valuetext', 'Без станции '+slider.value+'%, со станцией '+(100-slider.value)+'%');
});
select(0);
setMode('plan');
find('.roof-view').hidden = false;
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < .16) return;
    // Warm up the hidden comparison only when this section is actually seen.
    find('.ba-before').loading = 'eager';
    figure.classList.add('in-frame');
    observer.disconnect();
  }, {threshold:.16});
  observer.observe(figure);
}
