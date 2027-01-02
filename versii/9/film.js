// First screen for a home: one drone shot of a village that loses power. The page scroll moves the film.
// Forward the video simply plays and catches up with the scroll, back it seeks. Photographs replace it
// when the visitor asks for less motion, saves traffic or the video does not start.
const film = document.getElementById('flight');
const stage = film.querySelector('.fly-stage');
const view = film.querySelector('.fly-view');
const video = film.querySelector('video');
const beats = [...film.querySelectorAll('.fly-beat')];
const grid = film.querySelector('.fly-grid');
const phone = matchMedia('(max-width:767px)');
const quiet = matchMedia('(prefers-reduced-motion:reduce)');

// Seconds of the film where each text stands: dark village, house at night, morning, roof, village by day.
const TIMES = [5, 10, 15, 20, 24.96];
// Screens scrolled → seconds. Equal neighbours are the pauses for reading.
const TRACK = [[0, 5], [.2, 5], [1, 10], [1.45, 10], [2.1, 15], [2.5, 15], [3.2, 20], [3.75, 20], [4.5, 24.96], [4.8, 24.96]];
// Seconds → shift to the right, % of the screen, and the vertical position of the frame. The text keeps the left side free.
const FRAME = [[5.6, 0, 42], [9.2, 13, 84], [15.6, 13, 84], [19.2, 12, 34], [20.6, 12, 34], [24.2, 0, 46]];

// The whole village is lit up to this second, then the lights go out.
const LIT = 1.8;

let power = true;       // the mains in the village
let touched = false;    // the visitor has used the switch
let ready = false;      // the video file works
let live = false;       // the video is shown, otherwise photographs
let hungry = 0;         // since when the video waits for the network
let near = false;       // the section is on the screen
let frame = 0;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function along(rows, x, column = 1) {
  if (x <= rows[0][0]) return rows[0][column];
  for (let i = 1; i < rows.length; i++) {
    const [a, b] = [rows[i - 1], rows[i]];
    if (x <= b[0]) return a[column] + (b[column] - a[column]) * (x - a[0]) / (b[0] - a[0]);
  }
  return rows.at(-1)[column];
}
const scrolled = () => -film.getBoundingClientRect().top / stage.offsetHeight;

function setPower(on) {
  power = on;
  grid.setAttribute('aria-checked', String(on));
  grid.querySelector('b').textContent = on ? 'есть' : 'нет';
}

const stills = [view.querySelector('.fly-still')];
function still(index) {
  if (!stills[index]) {
    const image = new Image();
    image.className = 'fly-still';
    image.alt = '';
    image.src = `./media/village/still-${index}${phone.matches ? '-m' : ''}.webp`;
    video.before(image);
    stills[index] = image;
    image.decode?.().catch(() => {}).then(wake);
    return;
  }
  if (!stills[index].complete) return;
  stills.forEach((image, i) => image?.classList.toggle('on', i === index));
}

function show(on) {
  live = on;
  hungry = 0;
  view.classList.toggle('live', on);
}
const goal = () => {
  const at = scrolled();
  return at < .2 && power ? LIT : along(TRACK, at);
};
// A slow network: a photograph stands in until the video has the right place.
function starving(now) {
  if (video.readyState > 2) { hungry = 0; return; }
  hungry ||= now;
  if (now - hungry < 900) return;
  show(false);
  video.pause();
  video.currentTime = goal();
}
video.addEventListener('canplay', () => {
  if (!ready || live) return;
  if (Math.abs(video.currentTime - goal()) < 1) { show(true); wake(); } else video.currentTime = goal();
});

function chase(target, calm) {
  const gap = target - video.currentTime;
  if (Math.abs(gap) > 8) { video.pause(); video.currentTime = target; return; }
  if (gap > .05) {
    // The blackout goes at its own pace, the flight speeds up to catch the scroll and slows down at the end.
    const rate = calm ? 1 : clamp(gap * 1.2, .6, 3);
    if (Math.abs(video.playbackRate - rate) > .08) video.playbackRate = rate;
    if (video.paused) video.play().catch(() => { ready = false; show(false); });
  } else {
    if (!video.paused) video.pause();
    if (gap < -.05 && !video.seeking) video.currentTime = Math.max(target, video.currentTime - clamp(-gap * .16, .1, .6));
  }
}

function tick(time) {
  frame = 0;
  if (!near) { video.pause(); return; }
  const at = scrolled();
  const start = at < .2;
  if (!start && power) setPower(false);
  // Everybody sees the village lit first, then the mains goes off by itself.
  if (live && start && power && !touched && video.currentTime > LIT - .15) setPower(false);
  const target = goal();
  if (live) { chase(target, start); starving(time); }
  if (!live) still(target <= LIT ? 0 : target < 7.5 ? 1 : target < 12.5 ? 2 : target < 17.5 ? 3 : target < 22.5 ? 4 : 5);
  const now = live ? video.currentTime : target;
  if (!phone.matches) {
    view.style.setProperty('--x', along(FRAME, now).toFixed(2) + '%');
    view.style.setProperty('--y', along(FRAME, now, 2).toFixed(1) + '%');
  }
  beats.forEach((beat, i) => beat.classList.toggle('on',
    i ? Math.abs(target - TIMES[i]) < 1.1 && Math.abs(now - TIMES[i]) < 1.4 : target < 6 && now < 6));
  stage.classList.toggle('start', target < 6 && now < 6);
  stage.classList.toggle('moved', at > .05);
  if (live && (Math.abs(target - now) > .05 || !video.paused || video.seeking)) wake();
}
function wake() { if (!frame) frame = requestAnimationFrame(tick); }

async function load() {
  if (live || quiet.matches || navigator.connection?.saveData) return;
  const [size, level] = phone.matches ? ['-m', '05'] : ['', '08'];
  const type = `video/mp4; codecs="av01.0.${level}M.08"`;
  let modern = video.canPlayType(type) !== '';
  if (modern && navigator.mediaCapabilities) {
    const info = await navigator.mediaCapabilities.decodingInfo({ type: 'file', video: {
      contentType: type, width: phone.matches ? 720 : 1920, height: phone.matches ? 900 : 1080, bitrate: 4e6, framerate: 48
    } }).catch(() => null);
    if (info) modern = info.smooth && (info.powerEfficient || !phone.matches);
  }
  video.src = `./media/films/village${size}-${modern ? 'av1' : 'h264'}.mp4`;
  video.muted = true;
  try {
    // Phones load a video only after play(), so it starts for a moment and waits for the scroll.
    await video.play();
    video.pause();
  } catch { return; }
  ready = true;
  if (power && scrolled() < .2) show(true);
  else video.currentTime = goal(); // the canplay handler shows it
  wake();
}

grid.addEventListener('click', () => {
  touched = true;
  setPower(!power);
  window.ztGoal?.('film_power');
  wake();
});

// The figures come from the savings block, so they have one source.
const copies = [...film.querySelectorAll('[data-copy]')];
function copy() {
  if (document.body.dataset.mode !== 'home') return;
  copies.forEach(node => { node.textContent = document.getElementById(node.dataset.copy).textContent; });
}
copy();
new MutationObserver(copy).observe(document.querySelector('.cover-facts'), { childList: true, characterData: true, subtree: true });

// The video loads when the section is on the screen for the first time: never in the business mode.
let asked = false;
new IntersectionObserver(([entry]) => {
  near = entry.isIntersecting;
  if (near && !asked) {
    asked = true;
    load();
    // Without the video the photograph changes by itself.
    setTimeout(() => { if (!live && !touched) { setPower(false); wake(); } }, 5000);
  }
  wake();
}).observe(film);
addEventListener('scroll', wake, { passive: true });
addEventListener('resize', wake);
