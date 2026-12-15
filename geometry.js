// Roof slope shapes and panel layout in a local east/north metric frame.
//
// A slope is marked from above: the first two points are its lower edge (the eave), the rest are
// its upper points. On the map a sloped surface looks shorter up the slope by cos(tilt), so panels
// are laid out in the slope's own plane, where heights are divided by cos(tilt), and drawn back
// on the map multiplied by it.
export const PANEL_LONG = 1.961;
export const PANEL_SHORT = 1.134;
export const PANEL_KW = 0.5;
export const GAP = 0.02;
export const EDGE = 0.4;
export const FLAT_TILT = 45;

const RAD = Math.PI / 180;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const dot = (p, q) => p.x * q.x + p.y * q.y;
const sub = (p, q) => ({ x: p.x - q.x, y: p.y - q.y });

export function metersPerDegree(lat) {
  const phi = lat * RAD;
  return {
    lat: 111132.92 - 559.82 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi),
    lon: 111412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi)
  };
}

export function toLocal(origin, point) {
  const scale = metersPerDegree(origin.lat);
  return { x: (point.lng - origin.lng) * scale.lon, y: (point.lat - origin.lat) * scale.lat };
}

export function toLatLng(origin, local) {
  const scale = metersPerDegree(origin.lat);
  return { lat: origin.lat + local.y / scale.lat, lng: origin.lng + local.x / scale.lon };
}

// Compass bearing of a local vector, degrees clockwise from north.
export function bearing(vector) {
  return (Math.atan2(vector.x, vector.y) / RAD + 360) % 360;
}

// Jacobson & Jadhav (2018) fit of the annual optimum tilt for fixed panels.
export function optimalTilt(lat) {
  const phi = Math.abs(lat);
  return Math.round(clamp(1.3793 + phi * (1.2011 + phi * (-0.014404 + phi * 0.000080509)), 10, 45));
}

// Noon sun height on the winter solstice: rows spaced for it do not shade each other at midday all year.
export function winterNoonElevation(lat) {
  return Math.max(12, 90 - Math.abs(lat) - 23.44);
}

// ---------- Polygon helpers (x along the eave, y up the slope) ----------
export function polygonArea(points) {
  let sum = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    sum += p.x * q.y - q.x * p.y;
  });
  return sum / 2;
}

function convexHull(points) {
  const sorted = [...points].sort((p, q) => p.x - q.x || p.y - q.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (const p of [...sorted].reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// Moves every edge of a counter-clockwise convex polygon inwards by `distance`.
export function insetPolygon(points, distance) {
  const n = points.length;
  const lines = points.map((p, i) => {
    const q = points[(i + 1) % n];
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    const dir = { x: (q.x - p.x) / length, y: (q.y - p.y) / length };
    const normal = { x: -dir.y, y: dir.x };
    return { p: { x: p.x + normal.x * distance, y: p.y + normal.y * distance }, dir };
  });
  const result = [];
  for (let i = 0; i < n; i += 1) {
    const a = lines[(i - 1 + n) % n];
    const b = lines[i];
    const det = a.dir.x * b.dir.y - a.dir.y * b.dir.x;
    if (Math.abs(det) < 1e-9) return null;
    const diff = sub(b.p, a.p);
    const k = (diff.x * b.dir.y - diff.y * b.dir.x) / det;
    result.push({ x: a.p.x + a.dir.x * k, y: a.p.y + a.dir.y * k });
  }
  return polygonArea(result) > 0.05 && polygonArea(result) < polygonArea(points) ? result : null;
}

// Left and right ends of the polygon's cross-section at height y.
function span(points, y) {
  let left = Infinity;
  let right = -Infinity;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    if ((y < Math.min(p.y, q.y) - 1e-9) || (y > Math.max(p.y, q.y) + 1e-9)) return;
    if (Math.abs(q.y - p.y) < 1e-9) {
      left = Math.min(left, p.x, q.x);
      right = Math.max(right, p.x, q.x);
    } else {
      const x = p.x + (y - p.y) * (q.x - p.x) / (q.y - p.y);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  });
  return [left, right];
}

function fit(length, size) {
  return length < size ? 0 : Math.floor((length + GAP) / (size + GAP));
}

// Rows of panels parallel to the eave, from the eave upwards. In a convex shape the narrowest
// part of each row is at its bottom or top edge, so the row may use the overlap of those two spans.
function packRows(points, along, up, drawLimit) {
  let capacity = 0;
  const ys = points.map(p => p.y);
  const top = Math.max(...ys);
  const panels = [];
  for (let y0 = Math.min(...ys); y0 + up <= top + 1e-9; y0 += up + GAP) {
    const [l0, r0] = span(points, y0);
    const [l1, r1] = span(points, y0 + up);
    const left = Math.max(l0, l1);
    const right = Math.min(r0, r1);
    const count = fit(right - left, along);
    const start = left + (right - left - (count * (along + GAP) - GAP)) / 2;
    capacity += count;
    for (let i = 0; i < count && panels.length < drawLimit; i += 1) {
      const x0 = start + i * (along + GAP);
      panels.push([{ x: x0, y: y0 }, { x: x0 + along, y: y0 }, { x: x0 + along, y: y0 + up }, { x: x0, y: y0 + up }]);
    }
  }
  return { count: capacity, panels };
}

// ---------- Slope shapes ----------
// kind: 'rect' (one slope of a gable roof), 'tri' and 'trap' (slopes of a hip roof).
export const SHAPE_POINTS = { rect: 3, tri: 3, trap: 4 };

function frame(first, second, towards) {
  const end = toLocal(first, second);
  const a = Math.hypot(end.x, end.y);
  if (a < 0.3) return null;
  const u = { x: end.x / a, y: end.y / a };
  let v = { x: -u.y, y: u.x };
  if (dot(toLocal(first, towards), v) < 0) v = { x: -v.x, y: -v.y };
  return { origin: first, u, v, a };
}

const planPoint = (shape, local) => ({ s: dot(local, shape.u), t: dot(local, shape.v) });

export function shapeFromPoints(kind, points) {
  if (points.length < SHAPE_POINTS[kind]) return null;
  const base = frame(points[0], points[1], points[2]);
  if (!base) return null;
  const tops = points.slice(2, SHAPE_POINTS[kind]).map(p => planPoint(base, toLocal(base.origin, p)));
  if (tops.some(p => p.t < 0.3)) return null;
  let pts;
  if (kind === 'rect') {
    pts = [{ s: 0, t: 0 }, { s: base.a, t: 0 }, { s: base.a, t: tops[0].t }, { s: 0, t: tops[0].t }];
  } else {
    const hull = convexHull([{ x: 0, y: 0 }, { x: base.a, y: 0 }, ...tops.map(p => ({ x: p.s, y: p.t }))]);
    pts = hull.map(p => ({ s: p.x, t: p.y }));
    if (pts.length < 3) return null;
  }
  return { kind, ...base, pts };
}

// A typed-in slope centred on a point, its eave along the south side so that it faces south.
// A hip-roof trapezoid gets 45° hips in plan: top edge = eave − 2 × depth, as on a regular hip roof.
export function manualShape(kind, center, a, b) {
  const u = { x: 1, y: 0 };
  const v = { x: 0, y: 1 };
  const origin = toLatLng(center, { x: -a / 2, y: -b / 2 });
  let pts;
  if (kind === 'rect') pts = [{ s: 0, t: 0 }, { s: a, t: 0 }, { s: a, t: b }, { s: 0, t: b }];
  else if (kind === 'tri') pts = [{ s: 0, t: 0 }, { s: a, t: 0 }, { s: a / 2, t: b }];
  else {
    const top = Math.max(0.6, a - 2 * b);
    pts = [{ s: 0, t: 0 }, { s: a, t: 0 }, { s: (a + top) / 2, t: b }, { s: (a - top) / 2, t: b }];
  }
  return { kind, origin, u, v, a, pts };
}

export function shapeDepth(shape) {
  return Math.max(...shape.pts.map(p => p.t));
}

export function resizeShape(shape, a, b) {
  const ka = a / shape.a;
  const kb = b / shapeDepth(shape);
  return { ...shape, a, pts: shape.pts.map(p => ({ s: p.s * ka, t: p.t * kb })) };
}

const toMap = (shape, s, t) => toLatLng(shape.origin, {
  x: shape.u.x * s + shape.v.x * t,
  y: shape.u.y * s + shape.v.y * t
});

export function shapeCorners(shape) {
  return shape.pts.map(p => toMap(shape, p.s, p.t));
}

export function shapeCenter(shape) {
  const n = shape.pts.length;
  return toMap(shape, shape.pts.reduce((sum, p) => sum + p.s, 0) / n, shape.pts.reduce((sum, p) => sum + p.t, 0) / n);
}

// Points the visitor can drag: the two eave corners and the upper point(s).
export function shapeHandles(shape) {
  const corners = shapeCorners(shape);
  if (shape.kind === 'rect') return [corners[0], corners[1], corners[2]];
  return corners;
}

export function planArea(shape) {
  return Math.abs(polygonArea(shape.pts.map(p => ({ x: p.s, y: p.t }))));
}

// The slope faces away from its upper points, across the eave.
export function shapeAzimuth(shape) {
  return Math.round(bearing({ x: -shape.v.x, y: -shape.v.y }));
}

function slopeLayout(shape, tilt, panel, drawLimit) {
  const cos = Math.cos(tilt * RAD);
  let poly = shape.pts.map(p => ({ x: p.s, y: p.t / cos }));
  if (polygonArea(poly) < 0) poly = poly.reverse();
  const trueArea = polygonArea(poly);
  const inner = insetPolygon(poly, EDGE);
  const options = [
    { orientation: 'portrait', along: panel.short, up: panel.long },
    { orientation: 'landscape', along: panel.long, up: panel.short }
  ].map(option => ({ ...option, ...(inner ? packRows(inner, option.along, option.up, drawLimit) : { count: 0, panels: [] }) }));
  const best = options[1].count > options[0].count ? options[1] : options[0];
  return {
    roof: 'pitched', kind: shape.kind, tilt, azimuth: shapeAzimuth(shape),
    count: best.count, orientation: best.orientation,
    planArea: planArea(shape), trueArea,
    panels: best.panels.map(panel => panel.map(p => toMap(shape, p.x, p.y * cos)))
  };
}

// Flat roof: rows face south at FLAT_TILT, spaced for a design sun height (the company uses 30°):
// rows do not shade each other at noon from mid-February to late October; in the shortest days
// the lower edge of a row gets some shade, when output is small anyway.
export function designSunElevation(lat, designSun = 30) {
  return Math.max(winterNoonElevation(lat), designSun);
}

function flatLayout(shape, lat, designSun, panel, drawLimit) {
  const a = shape.a;
  const b = shapeDepth(shape);
  const rowIsU = Math.abs(shape.u.x) >= Math.abs(shape.v.x);
  const depthAxis = rowIsU ? shape.v : shape.u;
  const rowLength = rowIsU ? a : b;
  const depthLength = rowIsU ? b : a;
  const towardSouth = depthAxis.y <= 0 ? 1 : -1;
  const azimuth = Math.round(bearing({ x: depthAxis.x * towardSouth, y: depthAxis.y * towardSouth }));
  const tilt = FLAT_TILT;
  const sun = designSunElevation(lat, designSun);
  const offSouth = Math.cos((azimuth - 180) * RAD);
  const rowUse = rowLength - 2 * EDGE;
  const depthUse = depthLength - 2 * EDGE;

  const options = [
    { orientation: 'portrait', up: panel.long, along: panel.short },
    { orientation: 'landscape', up: panel.short, along: panel.long }
  ].map(option => {
    const depth = option.up * Math.cos(tilt * RAD);
    const shadow = option.up * Math.sin(tilt * RAD) * offSouth / Math.tan(sun * RAD);
    const pitch = depth + shadow;
    const perRow = fit(rowUse, option.along);
    const rows = depthUse < depth ? 0 : Math.floor((depthUse - depth) / pitch) + 1;
    return { ...option, depth, shadow, pitch, perRow, rows, count: perRow * rows };
  });
  const best = options[1].count > options[0].count ? options[1] : options[0];

  const panels = [];
  if (best.count) {
    const rowStart = EDGE + (rowUse - (best.perRow * (best.along + GAP) - GAP)) / 2;
    const used = best.depth + (best.rows - 1) * best.pitch;
    const frontStart = EDGE + (depthUse - used) / 2;
    const depthCoord = d => (towardSouth > 0 ? depthLength - d : d);
    for (let row = 0; row < best.rows && panels.length < drawLimit; row += 1) {
      const d0 = depthCoord(frontStart + row * best.pitch);
      const d1 = depthCoord(frontStart + row * best.pitch + best.depth);
      for (let col = 0; col < best.perRow && panels.length < drawLimit; col += 1) {
        const r0 = rowStart + col * (best.along + GAP);
        const r1 = r0 + best.along;
        const corner = (r, d) => (rowIsU ? toMap(shape, r, d) : toMap(shape, d, r));
        panels.push([corner(r0, d0), corner(r1, d0), corner(r1, d1), corner(r0, d1)]);
      }
    }
  }
  return {
    roof: 'flat', kind: 'rect', azimuth, tilt, sun, count: best.count, orientation: best.orientation,
    rows: best.rows, perRow: best.perRow, rowGap: best.shadow, pitch: best.pitch,
    planArea: planArea(shape), trueArea: planArea(shape), panels
  };
}

export function layoutPanels(shape, { roof, tilt, lat, designSun, drawLimit = Infinity, panel = { long: PANEL_LONG, short: PANEL_SHORT } }) {
  if (!shape) return null;
  if (![panel.long, panel.short].every(v => Number.isFinite(v) && v > 0)) throw new RangeError('Invalid module size');
  return roof === 'flat' ? flatLayout(shape, lat, designSun, panel, drawLimit) : slopeLayout(shape, tilt, panel, drawLimit);
}
