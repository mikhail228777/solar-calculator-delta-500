// A schematic module, independent of capacity and of the reserve calculation.
import * as T from '../../vendor/three/three.module.min.js';
import { RoomEnvironment } from '../../vendor/three/RoomEnvironment.js';

export function createModule(stage, fallback, stop) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  const canvas = renderer.domElement;
  stage.replaceChildren(canvas);
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 70);
  camera.position.set(13, 7, 15);
  camera.lookAt(0, 0, 0);
  const generator = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = generator.fromScene(room, .04);
  scene.environment = environment.texture;
  room.dispose();
  generator.dispose();
  const key = new T.DirectionalLight(0xfff2db, 2.2);
  key.position.set(-5, 6, 4);
  scene.add(key);

  function material(color, metalness = .45, roughness = .32) {
    return new T.MeshStandardMaterial({ color, metalness, roughness });
  }
  const enamel = material(0xfaf8ef, .23);
  const silver = material(0xc5c7c4, .8);
  const graphite = material(0x272d32);
  const rubber = material(0x101419, .08, .68);
  const glass = material(0x10141b, .52, .12);
  const ceramic = material(0x14648b, .42, .25);
  const copper = material(0xf0964a, .72);
  const pcb = material(0x13654e, .18);
  const led = new T.MeshBasicMaterial({ color: 0xb9ff97 });
  const cache = new Map();
  function box(parent, mat, x, y, z, w, h, depth, r = 0) {
    const id = [w,h,depth,r].join('/');
    if (!cache.has(id)) {
      if (!r) cache.set(id, new T.BoxGeometry(w,h,depth));
      else {
        const bevel = Math.min(.025, depth / 4, r / 2);
        const a = w / 2 - bevel, b = h / 2 - bevel;
        const s = new T.Shape();
        s.moveTo(-a+r, -b);
        s.lineTo(a-r,-b); s.quadraticCurveTo(a,-b,a,-b+r);
        s.lineTo(a,b-r); s.quadraticCurveTo(a,b,a-r,b);
        s.lineTo(-a+r,b); s.quadraticCurveTo(-a,b,-a,b-r);
        s.lineTo(-a,-b+r); s.quadraticCurveTo(-a,-b,-a+r,-b);
        const geo = new T.ExtrudeGeometry(s, {
          depth: depth - 2*bevel, bevelSegments: 3, bevelSize: bevel, bevelThickness: bevel, curveSegments: 5
        });
        cache.set(id, geo.center());
      }
    }
    const mesh = new T.Mesh(cache.get(id), mat);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  const body = new T.Group();
  scene.add(body);
  const layers = Array.from({length:4}, () => new T.Group());
  body.add(...layers);
  const [lid, cells, board, base] = layers;
  box(lid, enamel, 0,0,0, 3.6,2.65,.18,.18);
  box(lid, graphite, 0,0,-.099, 3.55,2.59,.04,.16);
  box(lid, glass, 0,.72,.098, 1.47,.26,.036,.105);
  for (let i=-3;i<=3;i++) box(lid, led, i*.134,.72,.119, .073,.083,.012,.014);
  for (let i=-2;i<=2;i++) box(lid, silver, i*.1,-.28,.096, .053,.24-Math.abs(i)*.055,.015,.022);
  for (let i=-10;i<=10;i++) box(lid, silver, i*.132,-1.11,.092, .072,.012,.009);
  // Two rows of eight prismatic cells with terminals, links and retaining bands.
  box(cells, graphite, 0,0,-.54, 3.35,2.41,.1,.11);
  for (let row of [-1,1]) {
    const y = row * .575;
    for (let i=0;i<8;i++) {
      const x = (i-3.5)*.406;
      box(cells,ceramic,x,y,-.04, .39,1.08,.87,.045);
      box(cells,silver,x,y+.51,-.04, .395,.064,.884,.018);
      box(cells,rubber,x,y+.10,.398, .22,.25,.016);
      box(cells,silver,x,y+.16,.409, .14,.016,.009);
      for (let side of [-1,1]) {
        box(cells,graphite,x+side*.102,y+.39,.41,.154,.148,.06,.025);
        box(cells,silver,x+side*.102,y+.39,.48,.082,.08,.063,.029);
      }
      if (i<7) box(cells,copper,x+.203,y+.39,.458,.318,.099,.034,.033);
    }
    box(cells,silver,0,y-.25,.408,3.31,.10,.043);
  }
  for (const x of [-1.66,1.66]) box(cells,graphite,x,0,-.02,.067,2.36,1.06);
  box(board,pcb,0,0,0, 3.25,2.26,.08,.09);
  for (let x of [-1.44,1.44]) for (let y of [-.97,.97]) {
    box(board,copper,x,y,.048,.14,.14,.02,.055);
    box(board,silver,x,y,.061,.084,.085,.023,.032);
  }
  for (let i=0;i<14;i++) {
    const x = (i-6.5)*.185;
    box(board, copper,x,-.08,.044,.014,1.6,.01);
    box(board, graphite,x,-.75,.119,.155,.31,.149,.023);
    box(board, enamel,x,.92,.11,.14,.15,.13);
    for(let n=0;n<3;n++) box(board,silver,x,-.24-n*.085,.056,.073,.043,.018);
  }
  for (let x of [-.84,0,.84]) {
    box(board,graphite,x,.34,.115,.61,.62,.144,.04);
    box(board,glass,x,.34,.19,.41,.41,.024);
    for(let i=-4;i<=4;i++) box(board,silver,x+i*.055,.34,.089,.025,.75,.054);
  }
  box(base,enamel,0,0,0,3.6,2.65,.23,.18);
  box(base,graphite,0,0,.13,3.42,2.5,.075,.16);
  for(let i=-10;i<=10;i++) box(base,silver,i*.146,0,.205,.05,2.2,.09);
  for(let sign of [-1,1]) {
    box(base,enamel,sign*1.748,0,1.011,.105,2.47,1.82,.04);
    box(base,enamel,0,sign*1.267,1.011,3.46,.11,1.82,.04);
    for(let i=-6;i<=6;i++) box(base,rubber,sign*1.802,i*.124,.7,.01,.042,.85);
  }

  // Share each repeated part in a single draw call per layer.
  for (const layer of layers) {
    const groups = new Map();
    for (const mesh of layer.children) {
      const id = mesh.geometry.id + '/' + mesh.material.id;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(mesh);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const {geometry, material} = group[0];
      const batch = new T.InstancedMesh(geometry,material,group.length);
      group.forEach((mesh,i) => {
        mesh.updateMatrix();
        batch.setMatrixAt(i,mesh.matrix);
        layer.remove(mesh);
      });
      layer.add(batch);
    }
  }

  // Soft studio contact shadows under each moving assembly.
  const pad = document.createElement('canvas');
  pad.width = pad.height = 128;
  const ctx = pad.getContext('2d');
  const shade = ctx.createRadialGradient(64,64,0,64,64,64);
  shade.addColorStop(0,'#0009'); shade.addColorStop(.52,'#0004'); shade.addColorStop(1,'#0000');
  ctx.fillStyle = shade; ctx.fillRect(0,0,128,128);
  const shadow = new T.MeshBasicMaterial({map:new T.CanvasTexture(pad),transparent:true,depthWrite:false,opacity:.66});
  for (const layer of layers) {
    const plane = new T.Mesh(new T.PlaneGeometry(5,2.55),shadow);
    plane.rotation.x = -Math.PI/2;
    plane.position.y = -1.35;
    layer.add(plane);
  }
  let fraction = 0, angle = 0, width = 0;
  function render(value = fraction) {
    fraction = value;
    if (!stage.clientWidth) return;
    if (width !== stage.clientWidth) {
      width = stage.clientWidth;
      renderer.setSize(width,Math.round(width/1.48),false);
    }
    const open = fraction;
    lid.position.z = .99 + 3.34*open;
    cells.position.z = .36 + .95*open;
    board.position.z = -.45 - .98*open;
    base.position.z = -.93 - 3.41*open;
    body.rotation.y = angle - .18*open;
    const span = 2.39 + open*1.19;
    Object.assign(camera,{left:-span*1.48,right:span*1.48,top:span,bottom:-span});
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  }
  const resize = new ResizeObserver(() => render());
  resize.observe(stage);
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label','Повернуть батарею стрелками влево и вправо');
  canvas.addEventListener('keydown', e => {
    if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
    stop();
    e.preventDefault();
    angle += e.key === 'ArrowLeft' ? -.25 : .25;
    render();
  });
  let start;
  canvas.addEventListener('pointerdown', e => {
    stop();
    start = {x:e.clientX,angle};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    angle = start.angle + (e.clientX-start.x)*4/width;
    render();
  });
  canvas.addEventListener('webglcontextlost', () => {
    resize.disconnect();
    environment.dispose();
    renderer.dispose();
    fallback();
  }, {once:true});
  return {render};
}
