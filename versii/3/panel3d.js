// «Что ставим на крышу»: the full-black Delta module in 3D. It stands slightly turned and sways slowly.
// Loads only when the block comes near the screen, pauses off screen, and keeps the drawing if WebGL is missing.
// With reduced motion it stands still. Decorative: the text beside it says everything.

const box = document.querySelector('.panel-art');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function webgl() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

async function start() {
  const THREE = await import('./vendor/three/three.module.min.js');
  const { GLTFLoader } = await import('./vendor/three/GLTFLoader.js');
  const { RoomEnvironment } = await import('./vendor/three/RoomEnvironment.js');

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  canvas.className = 'panel-3d';
  canvas.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  // Soft studio reflections so black glass reads as glass, plus a warm low sun from the right.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight(0xffe2a8, 2.2);
  sun.position.set(3, 2.5, 2.5);
  const fill = new THREE.DirectionalLight(0xeef0ea, 1.1);
  fill.position.set(-3, 1.5, 3);
  scene.add(sun, fill, new THREE.HemisphereLight(0xeef0ea, 0x0b1a12, 0.6));

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0.15, 5.2);
  camera.lookAt(0, 0, 0);

  const gltf = await new GLTFLoader().loadAsync('./media/3d/panel.glb');
  const panel = new THREE.Group();
  panel.add(gltf.scene);
  panel.rotation.x = -0.12;           // leaning back a little, as if propped
  scene.add(panel);

  // A soft contact shadow under the module.
  const shadowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    r.addColorStop(0, 'rgba(11,26,18,.45)'); r.addColorStop(1, 'rgba(11,26,18,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.5), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.08;
  scene.add(shadow);

  function size() {
    const w = box.clientWidth, h = box.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the whole module in view whatever the box shape.
    const fitH = 2.5, fitW = 1.7;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const distH = fitH / 2 / Math.tan(vFov / 2);
    const distW = fitW / 2 / Math.tan(vFov / 2) / camera.aspect;
    camera.position.z = Math.max(distH, distW);
    camera.updateProjectionMatrix();
  }

  let pointerX = 0, pointerY = 0, targetX = 0, targetY = 0;
  if (!reduce && window.matchMedia('(hover: hover)').matches) {
    box.closest('.panel-show').addEventListener('pointermove', event => {
      const r = box.getBoundingClientRect();
      targetX = Math.max(-1, Math.min(1, (event.clientX - r.left) / r.width * 2 - 1));
      targetY = Math.max(-1, Math.min(1, (event.clientY - r.top) / r.height * 2 - 1));
    });
  }

  const clock = new THREE.Clock();
  let visible = false, running = false;
  function frame() {
    if (!visible) { running = false; return; }
    const t = clock.getElapsedTime();
    pointerX += (targetX - pointerX) * 0.05;
    pointerY += (targetY - pointerY) * 0.05;
    panel.rotation.y = -0.45 + Math.sin(t * 0.32) * 0.42 + pointerX * 0.2;
    panel.rotation.x = -0.12 + pointerY * 0.08;
    panel.position.y = Math.sin(t * 0.7) * 0.025;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  size();
  if (reduce) { panel.rotation.y = -0.5; renderer.render(scene, camera); }
  box.appendChild(canvas);
  box.classList.add('has-3d');

  new ResizeObserver(() => { size(); if (reduce || !running) renderer.render(scene, camera); }).observe(box);
  if (!reduce) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !running) { running = true; clock.getDelta(); requestAnimationFrame(frame); }
    }).observe(box);
  }
}

if (box && webgl()) {
  const near = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    near.disconnect();
    start().catch(() => { /* the drawing stays */ });
  }, { rootMargin: '400px 0px' });
  near.observe(box);
}
