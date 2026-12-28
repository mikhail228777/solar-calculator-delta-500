// The same switch controls the phone and the street. Neither waits for video.
const street = document.querySelector('.blackout');
const toggle = street.querySelector('.grid-toggle');
const state = street.querySelector('.power-state');
const cut = document.querySelector('#cut-power');

// Window bounds in the photograph's 960 × 540 reference frame. The SVG uses
// the same centre crop as the two exposures, including on narrow displays.
const panes = [
  [82,332,22,10],[136,319,20,23],[188,332,20,10],[107,364,31,20],[191,363,18,18],
  [740,302,9,20],[755,306,9,19],[802,326,23,20],[859,319,11,21],[905,324,20,17],[800,369,23,18],
  [267,206,11,11],[289,207,12,10],[320,208,13,9],[264,229,13,10],[319,230,9,10],
  [473,210,12,9],[536,209,9,10],[475,231,9,7],[535,232,9,7],
  [660,202,9,10],[688,204,10,9],[717,202,8,11],[661,224,8,10],[717,223,10,11],
  [851,201,7,9],[872,202,10,9],[889,202,12,9],[910,202,10,9],[874,221,10,8],
  [189,169,6,6],[207,168,7,9],[224,169,5,7],[191,186,6,7],[226,186,6,7],
  [329,165,5,8],[346,165,6,8],[366,165,6,8],[459,162,5,7],[476,162,6,7],[499,162,6,7],
  [596,173,9,5],[623,159,9,7],[649,173,7,5],[743,162,10,6],[774,161,9,6],
  [532,132,5,6],[549,132,5,6],[570,132,5,6],[392,129,5,5],[403,129,5,5],[432,129,5,5]
];
street.querySelector('.street-lights').innerHTML = `
  <defs><radialGradient id="warm-glow"><stop stop-color="#ffac46" stop-opacity=".85"/>
  <stop offset="1" stop-color="#ffaf46" stop-opacity="0"/></radialGradient></defs>
  ${panes.map(([x,y,w,h],i) => `<g transform="translate(${x} ${y})" opacity="${.7+(i%4)*.09}">
    <ellipse cx="${w/2}" cy="${h/2}" rx="${w*1.6}" ry="${h*1.6}" fill="url(#warm-glow)"/>
    <rect width="${w}" height="${h}" fill="${i%3 ? '#ffbd61' : '#ffe5ae'}"/>
    <path d="M${w/2} 0v${h}M0 ${h*.32}h${w}" stroke="#623f26" stroke-width=".8"/>
  </g>`).join('')}`;

function updateStreet() {
  const off = cut.checked;
  street.classList.toggle('disconnected',off);
  state.textContent = off ? 'Дом на резерве' : 'Сеть работает';
  toggle.querySelector('span').textContent = off ? 'Вернуть сеть' : 'Отключить сеть';
}
cut.addEventListener('change', updateStreet);
toggle.addEventListener('click', () => {
  cut.checked = !cut.checked;
  cut.dispatchEvent(new Event('change', {bubbles:true}));
});
updateStreet();

const choices = document.querySelectorAll('[data-battery]');
const preview = document.querySelector('.reserve-preview');
for (const button of choices) {
  button.addEventListener('click', () => {
    const chart = button.dataset.battery === 'chart';
    preview.querySelector('#charge-profile').hidden = !chart;
    preview.querySelector('img').hidden = chart;
    preview.querySelector('figcaption').hidden = chart;
    choices.forEach(item => item.setAttribute('aria-pressed',String(item === button)));
  });
}
