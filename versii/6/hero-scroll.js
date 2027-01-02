// The roof must stay still during the sunset, including before the night
// photograph has loaded. Manual light selection never moves the panel.
export function heroScroll(y, viewportHeight) {
  const end = Math.min(120, viewportHeight * .16);
  const t = Math.max(0, Math.min(1, (y - 8) / Math.max(1, end - 8)));
  return { dusk: t*t*(3-2*t), travel: Math.max(0, y - end) };
}
