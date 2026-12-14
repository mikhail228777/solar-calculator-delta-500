// A single WebGL context travels between the product tour and the price list.
// The gallery stays usable with three stills when 3D is unavailable.
const tour = document.querySelector('.delta');
const block = tour.querySelector('.delta-sticky');
const stage = tour.querySelector('.delta-canvas');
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
function read() {
  const box = tour.getBoundingClientRect();
  if (sticky && box.top < innerHeight && box.bottom > 0) {
    const limit = box.height - block.offsetHeight;
    const top = parseFloat(getComputedStyle(block).top);
    if (limit > 0) {
      // Short holds at each stop give people room to read.
      const t = clamp((top - box.top) / limit);
      focus = clamp((t - .08) / .34) + clamp((t - .58) / .34);
      select(Math.round(focus));
    }
  }
  const p = price.getBoundingClientRect();
  spin = clamp((p.top + p.height / 2) / innerHeight - .5, -.8, .8);
  draw();
}
function measure() {
  const style = getComputedStyle(tour);
  const space = innerHeight - parseFloat(style.getPropertyValue('--head')) - (parseFloat(style.getPropertyValue('--dock')) || 0);
  sticky = !reduce.matches && space >= block.offsetHeight - 1 && CSS.supports('height: 1svh');
  tour.classList.toggle('scroll-show', sticky);
  if (!sticky) focus = active;
  read();
}
let queued = false;
function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; read(); });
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
      draw();
    }
  });
});
for (const el of [stage.parentElement, price]) {
  el.addEventListener('pointermove', e => {
    if (reduce.matches || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    cursorX = (e.clientX - r.left) / r.width - .5;
    cursorY = (e.clientY - r.top) / r.height - .5;
    draw();
  });
  el.addEventListener('pointerleave', () => { cursorX = cursorY = 0; draw(); });
}
measure();

async function init() {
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
        col=vec3(.010,.015,.022)*(.68+.28*offset)+.009*cool*line*fade;
        col+=light*.007+rim*.045+.021*shine*cool;
        col*=mix(.07,1.,gap);
      } else if(surface==1) {
        float edge=1.-abs(dot(n,face));
        float glare=shine*.84+sliver*.15+.31*soft(g+.49,.025);
        col=vec3(.04,.068,.084)+.48*cool*glare+rim*.12+edge*.51*cool;
        col+=warm*.48*soft(g-.08,.24)*smoothstep(.14,.55,vLocal.x);
        alpha=clamp(.085+.21*glare+.42*rim+edge*.6,.06,.91);
      } else {
        col=vec3(.012,.016,.018)+.022*abs(n.y)+.07*light+.10*rim+.24*shine;
        col+=warm*.46*soft(r.x-.9,.078)+cool*.32*soft(r.y-.89,.12);
      }
      gl_FragColor=vec4(col,alpha);
      #include <colorspace_fragment>
    }`;
  const surfaces = [0,1,2].map(surface => new T.ShaderMaterial({
    vertexShader, fragmentShader, uniforms:{surface:{value:surface}},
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

  let host = null, frame = 0, width = 0, height = 0, last = 0;
  let x = 0, y = 0, position = 0, turn = 0;
  const orbit = tour.querySelector('.orbit');
  function paint(time) {
    frame = 0;
    if (!host || document.hidden) return;
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    if (w !== width || h !== height) {
      width = w; height = h;
      renderer.setPixelRatio(Math.min(1.7,devicePixelRatio,1150/Math.max(w,h)));
      renderer.setSize(w,h,false);
      camera.aspect = w/h;
      camera.updateProjectionMatrix();
    }
    const card = host === price;
    const ease = !last || reduce.matches ? 1 : 1 - Math.exp(-Math.max(1,time-last)/82);
    last = time;
    const px = reduce.matches ? 0 : cursorX;
    const py = reduce.matches ? 0 : cursorY;
    const target = card ? 0 : focus;
    const swivel = card && !reduce.matches ? spin : 0;
    x += (px-x)*ease; y += (py-y)*ease;
    position += (target-position)*ease; turn += (swivel-turn)*ease;
    const a=clamp(position), b=clamp(position-1);
    const mix=(first,middle,end) => first+(middle-first)*a+(end-middle)*b;
    const spread=clamp((a-.08)/.92)*(1-clamp(b*1.95));
    layers.forEach((layer,i) => { layer.position.z=separation[i]*spread; });
    const roll=card ? -.08 : mix(-.24,.17,-.15);
    const yaw=card ? -.50 + turn*.89 : mix(-.54,-1.02,-3.53);
    const pitch=card ? -.11 : mix(.14,-.24,.10);
    panel.rotation.set(pitch+y*.25,yaw+x*.38,roll,'ZXY');
    const heightFit=card ? 2.44 : mix(2.53,2.85,2.52);
    const widthFit=card ? 1.65 : mix(1.67,2.39,1.75);
    camera.position.z=Math.max(heightFit,widthFit/camera.aspect)/(2*Math.tan(13*Math.PI/180));
    if (!card) orbit.style.setProperty('--spin',(position*115+x*10)+'deg');
    renderer.render(scene,camera);
    host.classList.add('has-3d');
    if (Math.abs(px-x)+Math.abs(py-y)+Math.abs(target-position)+Math.abs(swivel-turn)>.001) draw();
  }
  draw=()=>{ if(host && !frame) frame=requestAnimationFrame(paint); };
  const onscreen = new Set();
  const switchHost = new IntersectionObserver(entries=>{
    for(const entry of entries) {
      if(entry.isIntersecting) onscreen.add(entry.target);
      else onscreen.delete(entry.target);
    }
    const next = onscreen.has(stage) ? stage : onscreen.has(price) ? price : null;
    if (next === host) return;
    if (host === stage) still.src = './media/3d/delta-' + active + '.webp';
    if (host) host.classList.remove('has-3d');
    host = next;
    if (!host) return;
    last = 0;
    canvas.className = host === price ? 'panel-3d' : 'delta-model';
    host.append(canvas);
    draw();
  },{rootMargin:'180px 0px'});
  const resize = new ResizeObserver(draw);
  for (const el of [stage,price]) { switchHost.observe(el); resize.observe(el); }
  document.addEventListener('visibilitychange',draw);
  canvas.addEventListener('webglcontextlost', () => {
    switchHost.disconnect();
    host?.classList.remove('has-3d');
    still.src = './media/3d/delta-' + active + '.webp';
    host=null;
    canvas.remove();
  });
}
if ('IntersectionObserver' in window) {
  const loader = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    loader.disconnect();
    init().catch(error => console.warn('3D preview unavailable', error));
  }, {rootMargin:'850px 0px'});
  loader.observe(tour);
  loader.observe(price);
}
