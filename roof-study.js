// Each photograph has a different roof projection. Coordinates use the
// native pixel space of each source, including the point under the loupe.
const views = {
  wide: {
    width:1920, height:1086, lens:[307,297], radius:188,
    outline:'M649 409L1069 219L1456 170L1698 313L649 409Z',
    array:'M768 379L807 338L878 330L913 291L978 284L1009 249L1469 191L1449 232L1524 224L1479 313Z',
    guides:'M738 385L1495 317M760 370l17 19M1472 303l15 19M994 232L1484 171M1001 223l11 15M1465 165l11 14',
    rails:'M798 354L1492 287M871 320L1512 249M1008 269L1452 215',
    mounts:[[840,350],[979,337],[1133,322],[1299,305],[1443,292],[964,310],[1133,292],[1320,269],[1462,254],[1065,262],[1219,243],[1380,224]],
    wire:'M1075 248L1422 205L1394 251L964 299L932 345L1445 298L1485 337L1569 330L1598 352L1601 563L1532 572',
    points:[[1092,308],[1299,305],[1598,442]]
  },
  tall: {
    width:1080, height:1910, lens:[283,302], radius:191,
    outline:'M54 815L436 654L638 664L1039 850L54 815Z',
    array:'M295 806L297 730L353 731L353 697L740 717L764 730L880 828Z',
    guides:'M267 815L906 839M287 803l18 22M865 827l19 22M329 677L769 699M342 667l17 21M730 687l19 22',
    rails:'M303 786L842 810M301 748L793 773M365 714L742 733',
    mounts:[[339,788],[446,793],[559,798],[674,803],[791,807],[354,751],[468,756],[580,761],[697,769],[401,716],[514,721],[644,728]],
    wire:'M368 710L703 726L730 762L319 746L318 786L811 807L877 842L980 847L988 874L991 1097L929 1096',
    points:[[469,771],[674,803],[990,948]]
  }
};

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
portrait.addEventListener('change',drawing);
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
