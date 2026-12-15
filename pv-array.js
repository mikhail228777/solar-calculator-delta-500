// Corners in the coordinate space of each photograph, clockwise from
// top left. The two study photos show the same 5 × 2 installation.
export const scenes = {
  wide: {corners:[[1056,251],[1452,205],[1385,317],[951,360]], cols:5, rows:2, depth:5},
  tall: {corners:[[343,714],[735,731],[793,818],[356,801]], cols:5, rows:2, depth:5},
  model: {corners:[[312,190],[509,217],[454,288],[253,256]], cols:5, rows:2, depth:2.4},
  blackout: {corners:[[721,216],[1191,216],[1243,336],[677,336]], cols:8, rows:3, depth:6},
  cover: {corners:[[290,246],[879,134],[710,262],[111,324]], cols:10, rows:2, depth:2.1}
};

// Project a unit square onto a roof plane. This keeps both families of
// straight grid lines concurrent even when the camera is off axis.
export function projection([[ax,ay],[bx,by],[cx,cy],[dx,dy]]) {
  const x = ax-bx+cx-dx, y = ay-by+cy-dy;
  const det = (bx-cx)*(dy-cy)-(dx-cx)*(by-cy);
  const g = (x*(dy-cy)-y*(dx-cx))/det;
  const h = ((bx-cx)*y-(by-cy)*x)/det;
  return (u,v) => {
    const w = 1+g*u+h*v;
    return [
      (ax + (bx*(1+g)-ax)*u + (dx*(1+h)-ax)*v)/w,
      (ay + (by*(1+g)-ay)*u + (dy*(1+h)-ay)*v)/w
    ];
  };
}

const point = p => p.map(n => +n.toFixed(2)).join(' ');
export const line = (...points) => 'M'+points.map(point).join('L');
const box = (at,x,y,w,h) => line(at(x,y),at(x+w,y),at(x+w,y+h),at(x,y+h))+'Z';

export function renderPanels(name) {
  const {corners,cols,rows,depth} = scenes[name];
  const roof = projection(corners);
  // On the cover the photo spans the whole roof, including its metal margins.
  const cover = name === 'cover';
  const at = cover ? (u,v) => roof(.085+.83*u,.082+.816*v) : roof;
  const id = 'glass-'+name;
  const outline = box(at,0,0,1,1);
  const rim = depth*.29;
  const modules = [];
  for (let j=0; j<rows; j++) {
    for (let i=0; i<cols; i++) {
      // One local coordinate system per module. Gaps and cells are measured
      // before projection, never fitted to the remaining space in a row.
      const panel = (u,v) => at((i+.012+.976*u)/cols,(j+.007+.986*v)/rows);
      let cells = '';
      for (let c=1; c<6; c++) cells += line(panel(c/6,.017),panel(c/6,.983));
      for (let r=1; r<12; r++) cells += line(panel(.025,r/12),panel(.975,r/12));
      const face = box(panel,0,0,1,1);
      modules.push(`<g class="pv-module">
        <path d="${face}" fill="url(#${id})" stroke="#57595d" stroke-width="${rim}"/>
        <path d="${cells}" stroke="#cdd1d6" stroke-opacity=".12" stroke-width="${rim*.48}"/>
        <path d="${line(panel(0,1),panel(1,1),panel(1,0))}" stroke="#08090b" stroke-width="${rim*1.05}"/>
      </g>`);
    }
  }
  const [x,y] = at(0,0), [right,bottom] = at(1,1);
  const metal = cover ? `<path d="${box(roof,0,0,1,1)}" fill="#303034"/>
    <path d="${Array.from({length:27},(_,i)=>line(roof((i+1)/28,0),roof((i+1)/28,1))).join('')}" stroke="#161618" stroke-width=".92"/>` : '';
  return `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x}" y1="${y}" x2="${right}" y2="${bottom+depth*18}">
      <stop stop-color="#131518"/><stop offset=".23" stop-color="#323438"/>
      <stop offset=".42" stop-color="#191b1e"/><stop offset=".85" stop-color="#0b0c0e"/>
      <stop offset="1" stop-color="#151619"/>
    </linearGradient></defs>
    <g fill="none" stroke-linejoin="round">${metal}
      <path d="${outline}" fill="#030508" opacity=".48" transform="translate(0 ${depth*1.6})"/>
      <path d="${outline}" fill="#08090b" stroke="#08090b" stroke-width="${rim}" transform="translate(0 ${depth})"/>
      <path d="${outline}" fill="#050607"/>
      ${modules.join('')}
    </g>`;
}
