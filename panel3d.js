import { heroScroll } from './hero-scroll.js?v=1';
// A single WebGL context travels between the product tour and the price list.
// SVG follows the same flight path when WebGL is unavailable.
const tour = document.querySelector('.delta');
const block = tour.querySelector('.delta-sticky');
const stage = tour.querySelector('.delta-canvas');
const messengerBar = document.getElementById('chat-fab');
const price = document.querySelector('.panel-art');
const still = tour.querySelector('.delta-still');
const buttons = [...tour.querySelectorAll('.delta-controls button')];
const copy = [...tour.querySelectorAll('.delta-copy')];
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
let active = 0, sticky = false, focus = 0, draw = () => {};
let cursorX = 0, cursorY = 0, spin = 0;

function select(index) {
  if (index === active) return;
  active = index;
  tour.dataset.view = String(index);
  buttons.forEach((b, i) => {
    b.setAttribute('aria-pressed', String(i === index));
    copy[i].hidden = i !== index;
  });
  if (!stage.classList.contains('has-3d')) still.src = './media/3d/delta-' + index + '.webp';
}
// Read the current scroll position and draw in the same frame. A second
// requestAnimationFrame here leaves a fixed canvas behind after a fast scroll.
let frame = 0;
function read(time) {
  frame = 0;
  const box = tour.getBoundingClientRect();
  if (sticky && box.top < innerHeight && box.bottom > 0) {
    const limit = box.height - block.offsetHeight;
    const top = parseFloat(getComputedStyle(block).top);
    if (limit > 0) {
      // Short holds at each stop give people room to read.
      const t = clamp((top - box.top) / limit);
      focus = fade(t, .08, .42) + fade(t, .58, .92);
      select(Math.round(focus));
    }
  }
  const p = price.getBoundingClientRect();
  spin = clamp((p.top + p.height / 2) / innerHeight - .5, -.8, .8);
  draw(time);
}
function measure() {
  const style = getComputedStyle(tour);
  const space = innerHeight - parseFloat(style.getPropertyValue('--head')) - messengerBar.offsetHeight;
  sticky = !reduce.matches && space >= block.offsetHeight - 1 && CSS.supports('height: 1svh');
  tour.classList.toggle('scroll-show', sticky);
  if (!sticky) focus = active;
  schedule();
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(read);
}
window.addEventListener('scroll', schedule, { passive: true });
window.addEventListener('resize', measure);
reduce.addEventListener('change', measure);
buttons.forEach((button, index) => {
  button.addEventListener('click', () => {
    if (sticky) {
      const top = tour.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(block).top);
      scrollTo({ top: top + (tour.offsetHeight - block.offsetHeight) * [0, .5, 1][index], behavior: 'smooth' });
    } else {
      focus = index;
      select(index);
      schedule();
    }
  });
});
for (const el of [stage.parentElement, price]) {
  el.addEventListener('pointermove', e => {
    if (reduce.matches || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    cursorX = (e.clientX - r.left) / r.width - .5;
    cursorY = (e.clientY - r.top) / r.height - .5;
    schedule();
  });
  el.addEventListener('pointerleave', () => { cursorX = cursorY = 0; schedule(); });
}
measure();

// The same model lifts off the roof, opens on the bench and returns to a
// module slot in the estimator. Positions depend on actual layout, not wheel speed.
const hero = document.querySelector('.hero');
const cover = hero.querySelector('[data-pv=cover]');
const intro = hero.querySelector('.station-intro');
const topRail = block.querySelector('.delta-top');
const info = block.querySelector('.delta-info');
const array = document.getElementById('array-plan');
const arrayNote = document.querySelector('.array-note');
const lerp = (a,b,t) => a+(b-a)*t;
const smooth = t => t*t*(3-2*t);
const fade = (t,from,to) => smooth(clamp((t-from)/(to-from)));
const moduleHeight = 1.961; // Long side of the demonstration mesh in metres.

// The fixed canvas crosses two independent sections. Keep it behind the
// sheets of text on small screens, including when scrolling in reverse.
function behindSheet(height, center, scale, top, bottom) {
  const local = y => height/2+(y-center)/scale;
  const a = local(top), b = local(bottom);
  const feather = Math.min(42,16/scale);
  if (a-feather >= height || b+feather <= 0) return 'none';
  return `linear-gradient(#000 ${a-feather}px, transparent ${a}px, transparent ${b}px, #000 ${b+feather}px)`;
}

let sourcePanel;
function clearGuides() {
  sourcePanel?.style.removeProperty('--lift-glow');
  array.style.removeProperty('--seat-glow');
  array.style.removeProperty('--slot-opacity');
}

function flight(canvas, fit, height) {
  const box = tour.getBoundingClientRect();
  const slot = stage.getBoundingClientRect();
  const centerX = slot.left+slot.width/2;
  const centerY = slot.top+slot.height/2;
  const rect = block.getBoundingClientRect();
  const edge = sticky ? parseFloat(getComputedStyle(block).top) : 0;
  const dock = edge+centerY-rect.top;
  const narrow = innerWidth<768;
  let mask = 'none', slotOpacity = 1;
  let cx=centerX, cy=centerY, scale=1, opacity=1, launch=0, land=0, liftGlow=0;
  const roof = document.body.dataset.mode === 'home' && !hero.classList.contains('bare');
  if (sticky && box.top>edge && roof) {
    // The lower centre module is the source. Its projected width, including
    // the current crop, fixes the starting size of the rotated 3D model.
    if (!sourcePanel) {
      const panels = cover.querySelectorAll('.pv-module');
      sourcePanel = panels[Math.floor(panels.length * .75)];
      sourcePanel?.classList.add('lift-source');
    }
    if (sourcePanel) {
      const start = sourcePanel.getBoundingClientRect();
      const {travel} = heroScroll(scrollY, innerHeight);
      const t = clamp(travel/Math.max(1,travel+box.top-edge));
      const lift = fade(t,.025,1);
      const arc = Math.sin(Math.PI*lift);
      const fromX = start.left+start.width/2;
      const fromY = start.top+start.height/2;
      const initial = start.width * fit / (height * moduleHeight);
      launch = 1-lift;
      opacity = fade(t,.015,.083);
      liftGlow = opacity*(1-fade(t,.12,.34));
      cx = lerp(fromX,centerX,lift) - arc*innerWidth*(narrow ? .06 : .008);
      cy = lerp(fromY+travel*fade(t,.025,.18),dock,lift) + arc*innerHeight*(narrow ? .105 : .05);
      scale = lerp(initial,1,fade(t,.055,1));
      if (narrow) {
        mask = behindSheet(slot.height,cy,scale,intro.getBoundingClientRect().top,topRail.getBoundingClientRect().bottom);
      }
    }
  } else if (sticky && box.bottom<edge+rect.height && array.lastElementChild) {
    const end = array.lastElementChild.getBoundingClientRect();
    const tx = end.left+end.width/2, ty = end.top+end.height/2;
    const delta = edge+rect.height-box.bottom;
    const duration = Math.max(1,ty+delta-innerHeight*.33);
    const t = clamp(delta/duration);
    // Finish rotating and centre the glass before handing it to the grid.
    // The slot then travels with the page even if the user instantly reverses.
    land = fade(t,0,.91);
    const arc = Math.sin(Math.PI*land);
    cx = lerp(centerX,tx,land) + arc*innerWidth*(narrow ? .31 : -.075);
    cy = lerp(dock,ty,land);
    scale = lerp(1, end.height*fit/(height*moduleHeight), land);
    slotOpacity = fade(t,.91,.97);
    opacity = 1-fade(t,.94,1);
    if (narrow) {
      const seam = innerWidth<=650 ? arrayNote.getBoundingClientRect().bottom : box.bottom;
      mask = behindSheet(slot.height,cy,scale,info.getBoundingClientRect().top,seam);
    }
  }
  sourcePanel?.style.setProperty('--lift-glow',liftGlow);
  array.style.setProperty('--slot-opacity',slotOpacity);
  array.style.setProperty('--seat-glow', Math.sin(land*Math.PI)**2);
  canvas.style.maskImage = mask;
  canvas.style.transform = 'translate3d('+(cx-slot.width/2)+'px,'+(cy-slot.height/2)+'px,0) scale('+scale+') skewX('+(-13*land)+'deg)';
  canvas.style.opacity = opacity;
  return {launch,land,opacity};
}

async function webGLPanel() {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha:true, antialias:true, powerPreference:'low-power' });
  if (!gl) return;
  const [T, {GLTFLoader}] = await Promise.all([
    import('./vendor/three/three.module.min.js'), import('./vendor/three/GLTFLoader.js')
  ]);
  const {scene:model} = await new GLTFLoader().loadAsync('./media/3d/delta500.glb');
  const renderer = new T.WebGLRenderer({canvas, context:gl, alpha:true, antialias:true});
  renderer.setClearColor(0,0);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(26,1,1.8,36);
  const panel = new T.Group();
  scene.add(panel);
  panel.add(model);
  const layers = ['Frame','Front','Cells','Rear','Harness'].map(name => model.getObjectByName(name));
  const separation = [.77,.385,0,-.385,-.67];
  const lamp = (color,intensity,x,y,z) => {
    const source = new T.DirectionalLight(color,intensity);
    source.position.set(x,y,z);
    scene.add(source);
  };
  scene.add(new T.HemisphereLight(0xfff8ec,0xacc5db,1.3));
  lamp(0xffecd4,2.1,3,3,3);
  lamp(0xb9dbff,1.9,-4,2,2);
  lamp(0xffdf98,3.8,1,1,-2);
  // Procedural studio softboxes, anchored to the reflected view vector.
  // Local coordinates keep the contacts on the silicon as it rotates.
  const vertexShader = `
    varying vec3 vNormal, vPoint, vLocal;
    void main() {
      vLocal = position;
      vNormal = normalize(normalMatrix * normal);
      vec4 mv = modelViewMatrix * vec4(position,1.);
      vPoint = mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`;
  const fragmentShader = `
    varying vec3 vNormal, vPoint, vLocal;
    uniform int surface;
    uniform float lift;
    uniform mat3 normalMatrix;
    float soft(float d,float w){return exp(-d*d/(w*w));}
    void main(){
      vec3 n=normalize(vNormal)*(gl_FrontFacing?1.:-1.);
      vec3 view=normalize(-vPoint);
      vec3 r=reflect(-view,n);
      float rim=pow(1.-abs(dot(n,view)),3.);
      float stripe=dot(r,vec3(.39,.91,-.06));
      vec3 warm=vec3(1.,.72,.38);
      vec3 cool=vec3(.76,.87,1.);
      float strip=soft(stripe-.08,.09)+.38*soft(stripe-.08,.28);
      float sun=soft(r.x+.77,.17)*soft(r.y-.3,.36);
      vec3 light=cool*strip + warm*sun;
      vec3 col; float alpha=1.;
      vec3 face=normalize(normalMatrix[2]);
      float g=vLocal.y*.78+vLocal.x*.75*sign(face.z+.01)+(face.x*.98-face.y*.7)*sign(face.z+.01);
      float shine=soft(g+.21,.13)+.32*soft(g+.16,.39);
      float sliver=soft(g+.062,.018);
      if(surface==0) {
        float bus=vLocal.x*60.;
        float line=1.-smoothstep(.018,.018+fwidth(bus),abs(fract(bus)-.5));
        float fade=1.-smoothstep(.2,.8,fwidth(bus));
        float row=floor(abs(vLocal.y)*9.35);
        float offset=fract(sin(row*9.54+floor(vLocal.x*5.44)*4.7)*432.);
        vec2 st=(abs(vLocal.xy)-vec2(0.,.0022))/vec2(.184,.107);
        vec2 edge=min(fract(st),1.-fract(st))/fwidth(st);
        float gap=smoothstep(.04,1.06,min(edge.x,edge.y));
        col=vec3(.009,.010,.011)*(.68+.28*offset)+.009*cool*line*fade;
        col+=light*.007+rim*.045+.021*shine*cool;
        col*=mix(.07,1.,gap);
      } else if(surface==1) {
        float edge=1.-abs(dot(n,face));
        float glare=shine*.84+sliver*.15+.31*soft(g+.49,.025);
        col=vec3(.028,.03,.033)+.48*cool*glare+rim*.12+edge*.51*cool;
        col+=warm*.48*soft(g-.08,.24)*smoothstep(.14,.55,vLocal.x);
        // A narrow reflection crosses the front glass as it clears the roof.
        float sweep=soft(vLocal.y+.22*vLocal.x-mix(-1.5,1.5,lift),.095);
        vec3 highlight=mix(cool,warm,.64);
        col+=highlight*sweep*.9;
        alpha=clamp(.085+.21*glare+.42*rim+edge*.6+.34*sweep,.06,.91);
      } else {
        col=vec3(.011,.012,.013)+.022*abs(n.y)+.07*light+.10*rim+.24*shine;
        col+=warm*.46*soft(r.x-.9,.078)+cool*.32*soft(r.y-.89,.12);
      }
      gl_FragColor=vec4(col,alpha);
      #include <colorspace_fragment>
    }`;
  const liftUniform = {value:0};
  const surfaces = [0,1,2].map(surface => new T.ShaderMaterial({
    vertexShader, fragmentShader, uniforms:{surface:{value:surface},lift:liftUniform},
    transparent:surface===1, depthWrite:surface!==1, side:T.FrontSide
  }));
  model.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.name === 'Silicon') o.material = surfaces[0];
    else if (m.name === 'SolarGlass') o.material = surfaces[1];
    else if (m.name === 'Black anodized alloy') o.material = surfaces[2];
    else m.metalness = Math.min(m.metalness,.35);
  });

  if (gl.isContextLost()) return;
  return {
    canvas,
    resize(w, h) {
      renderer.setPixelRatio(Math.min(1.7,devicePixelRatio,1150/Math.max(w,h)));
      renderer.setSize(w,h,false);
      camera.aspect = w/h;
      camera.updateProjectionMatrix();
    },
    render(rx, ry, rz, spread, fit, launch) {
      layers.forEach((layer,i) => { layer.position.z=separation[i]*spread; });
      panel.rotation.set(rx,ry,rz,'ZXY');
      camera.position.z=fit/(2*Math.tan(13*Math.PI/180));
      liftUniform.value = launch;
      renderer.render(scene,camera);
    }
  };
}

// A five-layer vector panel uses the same camera stops and roof coordinates
// on machines without WebGL 2. A viewBox unit is one centimetre.
function vectorPanel() {
  const canvas = document.createElement('div');
  canvas.setAttribute('aria-hidden','true');
  canvas.dataset.vector = '';
  const materials = [
    '<rect x="1" y="1" width="111" height="194" fill="none" stroke="#89928f" stroke-width="2.5"/><rect x="3" y="3" width="107" height="190" fill="none" stroke="#242b33" stroke-width="2"/>',
    '<rect width="113" height="196" fill="url(#pv-gloss)" stroke="#d3f0ee" stroke-opacity=".62"/>',
    '<defs><pattern id="pv-silicon" width="18" height="15.75" patternUnits="userSpaceOnUse"><rect width="18" height="15.75" fill="#627081"/><rect x=".22" y=".22" width="17.56" height="15.31" rx="1" fill="#131d29"/><path d="M4 0v16M9 0v16M14 0v16" stroke="#aab9cf" stroke-width=".08"/></pattern></defs><rect width="113" height="196" fill="#12171d"/><rect width="108" height="189" transform="translate(2.5 3.5)" fill="url(#pv-silicon)"/>',
    '<rect width="113" height="196" fill="#2c343b" stroke="#909796" stroke-width="2"/><rect x="2" y="2" width="109" height="192" fill="url(#pv-gloss)"/>',
    '<path d="M40 95C-20 142 44 175 51 142M73 95C132 142 70 175 62 142" stroke="#0a1016" stroke-width="2.7" fill="none"/><path d="M51 144v-9M62 144v-9" stroke="#8c948d" stroke-width="3"/><rect x="34" y="86" width="45" height="14" rx="2" fill="#0c141b" stroke="#676c6b"/><rect x="47" y="88" width="19" height="9" fill="#c6c7b9"/>'
  ];
  const gloss = '<defs><linearGradient id="pv-gloss" x2=".45" y2="1"><stop stop-color="#98cae4" stop-opacity=".12"/><stop offset=".38" stop-color="#eefaff" stop-opacity=".36"/><stop offset=".49" stop-color="#d8efff" stop-opacity=".03"/><stop offset="1" stop-color="#6f90a6" stop-opacity=".18"/></linearGradient></defs>';
  canvas.innerHTML = '<div class="pv-stack">'+materials.map((part,i) =>
    `<svg viewBox="0 0 113 196">${i===1 ? gloss : ''}${part}</svg>`).join('')+'</div>';
  const stack = canvas.firstElementChild;
  let height;
  const depth = [.77,.385,0,-.385,-.67];
  return {
    canvas,
    resize(w,h) { height = h; },
    render(rx, ry, rz, spread, fit) {
      const px = height/fit;
      stack.style.height = (moduleHeight*px)+'px';
      stack.style.transform = `perspective(${height*2.16}px) rotateZ(${-rz}rad) rotateX(${-rx}rad) rotateY(${ry}rad)`;
      depth.forEach((offset,i) => {
        stack.children[i].style.transform = `translateZ(${(offset*spread + (2-i)*.008)*px}px)`;
      });
    }
  };
}

function animatePanel(surface) {
  const {canvas} = surface;
  const vector = canvas.hasAttribute('data-vector');
  let host = null, width = 0, height = 0, last = 0;
  let x = 0, y = 0, position = 0, turn = 0;
  const orbit = tour.querySelector('.orbit');
  function paint(time) {
    if (!host || document.hidden) return;
    if (vector && reduce.matches) {
      canvas.hidden = true;
      host.classList.remove('has-3d');
      still.src = './media/3d/delta-' + active + '.webp';
      clearGuides();
      return;
    }
    canvas.hidden = false;
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    if (w !== width || h !== height) {
      width = w; height = h;
      surface.resize(w,h);
    }
    const card = host === price;
    if (!card) {
      canvas.style.width = w+'px';
      canvas.style.height = h+'px';
    }
    const ease = !last || reduce.matches ? 1 : 1 - Math.exp(-Math.max(1,time-last)/82);
    last = time;
    const px = reduce.matches ? 0 : cursorX;
    const py = reduce.matches ? 0 : cursorY;
    const target = card ? 0 : focus;
    const swivel = card && !reduce.matches ? spin : 0;
    x += (px-x)*ease; y += (py-y)*ease;
    position = sticky && !card ? target : lerp(position,target,ease);
    turn += (swivel-turn)*ease;
    const a=clamp(position), b=clamp(position-1);
    const mix=(first,middle,end) => first+(middle-first)*a+(end-middle)*b;
    const spread=clamp((a-.08)/.92)*(1-clamp(b*1.95));
    const roll=card ? -.08 : mix(-.24,.17,-.15);
    const yaw=card ? -.50 + turn*.89 : mix(-.54,-1.02,-3.53);
    const pitch=card ? -.11 : mix(.14,-.24,.10);
    const heightFit=card ? 2.44 : mix(2.53,2.85,2.52);
    const widthFit=card ? 1.65 : mix(1.67,2.39,1.75);
    const fit = Math.max(heightFit,widthFit*h/w);
    const {launch,land,opacity} = card ? {launch:0,land:0,opacity:1} : flight(canvas,fit,h);
    // While the model is on the roof or in its slot, the viewer must be empty.
    // Otherwise its still peeks into view and vanishes on the first flight frame.
    host.classList.add('has-3d');
    if (!opacity) {last = 0;return;}
    // End both trips flush with the projected glass, independent of the pointer.
    const aligned = lerp(yaw, -Math.PI*2, land);
    const free = 1-launch-land;
    if (!card) orbit.style.setProperty('--spin',(position*115+x*10)+'deg');
    surface.render(lerp(pitch,-.13,launch)*(1-land)+y*.25*free,
      lerp(aligned,-.08,launch)+x*.38*free,lerp(roll*(1-land),-Math.PI/2+.04,launch),
      spread,fit,launch);
    if (Math.abs(px-x)+Math.abs(py-y)+Math.abs(target-position)+Math.abs(swivel-turn)>.001) schedule();
  }
  draw = paint;
  const onscreen = new Set();
  const switchHost = new IntersectionObserver(entries=>{
    for(const entry of entries) {
      if(entry.isIntersecting) onscreen.add(entry.target);
      else onscreen.delete(entry.target);
    }
    const next = onscreen.has(stage) ? stage : onscreen.has(price) ? price : null;
    if (next === host) return;
    if (host === stage) {
      still.src = './media/3d/delta-' + active + '.webp';
      clearGuides();
    }
    if (host) host.classList.remove('has-3d');
    host = next;
    if (!host) {canvas.remove();return;}
    last = 0;
    canvas.className = host === price ? 'panel-3d' : 'delta-model';
    canvas.removeAttribute('style');
    if (host === stage) {
      // A fixed layer escapes clipping by the sticky stage during both journeys.
      document.body.append(canvas);
    } else host.append(canvas);
    width = height = 0;
    schedule();
  },{rootMargin:'1000px 0px 1050px 0px'});
  const resize = new ResizeObserver(schedule);
  for (const el of [stage,price]) { switchHost.observe(el); resize.observe(el); }
  document.addEventListener('visibilitychange',schedule);
  const flightChanges = new MutationObserver(schedule);
  flightChanges.observe(array, {childList:true});
  flightChanges.observe(hero, {attributes:true,attributeFilter:['class']});
  flightChanges.observe(document.body, {attributes:true,attributeFilter:['data-mode']});
  document.fonts.ready.then(measure);
  canvas.addEventListener('webglcontextlost', () => {
    switchHost.disconnect();
    flightChanges.disconnect();
    resize.disconnect();
    document.removeEventListener('visibilitychange',schedule);
    clearGuides();
    host?.classList.remove('has-3d');
    still.src = './media/3d/delta-' + active + '.webp';
    host=null;
    canvas.remove();
    animatePanel(vectorPanel());
  }, {once:true});
}
if ('IntersectionObserver' in window) {
  const loader = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    loader.disconnect();
    webGLPanel()
      .catch(error => console.warn('Using the vector panel', error))
      .then(surface => animatePanel(surface || vectorPanel()));
  }, {rootMargin:'850px 0px'});
  if (!reduce.matches) loader.observe(hero);
  loader.observe(tour);
  loader.observe(price);
}
