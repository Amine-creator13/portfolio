/*
 * Cadenas 3D rendu en caractères ASCII (section Contact).
 * La scène est dessinée dans une petite texture, puis chaque case est remplacée par un
 * caractère selon sa luminosité. Le cadenas suit le pointeur et s'ouvre quand on survole
 * le dessin ou qu'on remplit le formulaire.
 * Three.js r188 (licence MIT, voir vendor/three.LICENSE.txt).
 */
import {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Group, Mesh, ShaderMaterial,
  WebGLRenderTarget, CanvasTexture, PlaneGeometry, TorusGeometry, CylinderGeometry,
  ExtrudeGeometry, Shape, Path, LinearFilter, Vector2, Vector3
} from '../vendor/three.module.min.js';

const RAMP = '.:-=+*#%@'; // du plus clair au plus dense
const EXTRA = '01';       // bruit binaire
const INK = [0.024, 0.035, 0.059];

const LIT_VERT = /* glsl */`
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const LIT_FRAG = /* glsl */`
  uniform float uBase;
  uniform float uSpec;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(vV);
    vec3 L = normalize(vec3(-0.45, 0.75, 0.6));
    float diff = max(dot(n, L), 0.0);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 2.5);
    float spec = pow(max(dot(reflect(-L, n), v), 0.0), 20.0);
    float l = uBase + diff * 0.62 + rim * 0.25 + spec * uSpec;
    gl_FragColor = vec4(vec3(clamp(l, 0.0, 1.0)), 1.0);
  }
`;

const ASCII_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const ASCII_FRAG = /* glsl */`
  uniform sampler2D uScene;
  uniform sampler2D uAtlas;
  uniform vec2 uCells;
  uniform float uRamp;
  uniform float uGlyphs;
  uniform float uTime;
  uniform vec3 uInk;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec2 cell = floor(vUv * uCells);
    vec4 s = texture2D(uScene, (cell + 0.5) / uCells);
    if (s.a < 0.5) discard;
    float g = floor(clamp(1.0 - s.r, 0.0, 0.999) * uRamp);
    float tick = floor(uTime * 7.0);
    float scan = 1.0 - smoothstep(0.0, 0.035, abs(1.0 - (cell.y + 0.5) / uCells.y - fract(uTime * 0.22)));
    if (hash(cell + tick) < 0.025 + scan * 0.6) g = uRamp + step(0.5, hash(cell * 1.7 + tick));
    vec2 inCell = fract(vUv * uCells);
    float m = texture2D(uAtlas, vec2((g + inCell.x) / uGlyphs, inCell.y)).a;
    gl_FragColor = vec4(uInk, m);
  }
`;

function litMaterial(base, spec) {
  return new ShaderMaterial({
    uniforms: { uBase: { value: base }, uSpec: { value: spec } },
    vertexShader: LIT_VERT,
    fragmentShader: LIT_FRAG
  });
}

function roundedRect(x, y, w, h, r) {
  const s = new Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function buildLock() {
  const lock = new Group();

  // Corps avec un vrai trou de serrure
  const shape = roundedRect(-0.85, -1.15, 1.7, 1.4, 0.2);
  const hole = new Path();
  const cy = -0.38, r = 0.15, jx = 0.075, jy = Math.sqrt(r * r - jx * jx);
  hole.moveTo(jx, cy - jy);
  hole.absarc(0, cy, r, Math.atan2(-jy, jx), Math.atan2(-jy, -jx) + Math.PI * 2, false);
  hole.lineTo(-0.12, -0.82);
  hole.lineTo(0.12, -0.82);
  hole.lineTo(jx, cy - jy);
  shape.holes.push(hole);
  const bodyGeo = new ExtrudeGeometry(shape, {
    depth: 0.56, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, curveSegments: 18
  });
  bodyGeo.translate(0, 0, -0.28);
  lock.add(new Mesh(bodyGeo, litMaterial(0.1, 0.35)));

  // Anse : pivote autour de la branche gauche
  const metal = litMaterial(0.16, 0.75);
  const shackle = new Group();
  shackle.position.set(-0.5, 0, 0);
  const arch = new Mesh(new TorusGeometry(0.5, 0.12, 12, 32, Math.PI), metal);
  arch.position.set(0.5, 0.55, 0);
  const legGeo = new CylinderGeometry(0.12, 0.12, 0.62, 14);
  const legL = new Mesh(legGeo, metal);
  legL.position.set(0, 0.24, 0);
  const legR = new Mesh(legGeo, metal);
  legR.position.set(1, 0.24, 0);
  shackle.add(arch, legL, legR);
  lock.add(shackle);

  return { lock, shackle };
}

function drawAtlas(cellPx) {
  const chars = RAMP + EXTRA;
  const c = document.createElement('canvas');
  c.width = cellPx * chars.length;
  c.height = cellPx;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `500 ${Math.round(cellPx * 1.02)}px "IBM Plex Mono", ui-monospace, Consolas, monospace`;
  for (let i = 0; i < chars.length; i++) ctx.fillText(chars[i], (i + 0.5) * cellPx, cellPx * 0.54);
  const tex = new CanvasTexture(c);
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

function smooth(x) { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); }

export async function start({ container, canvas, form, reducedMotion }) {
  const small = window.matchMedia('(max-width: 900px)').matches;
  const CELL = small ? 7 : 8;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  if (document.fonts && document.fonts.load) {
    await Promise.race([
      document.fonts.load('500 12px "IBM Plex Mono"'),
      new Promise((res) => setTimeout(res, 1500))
    ]).catch(() => {});
  }

  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, 6.9);
  const { lock, shackle } = buildLock();
  const pivot = new Group();
  pivot.add(lock);
  scene.add(pivot);

  const rt = new WebGLRenderTarget(2, 2, { minFilter: LinearFilter, magFilter: LinearFilter });
  const atlas = drawAtlas(Math.round(CELL * dpr));
  const asciiUniforms = {
    uScene: { value: rt.texture },
    uAtlas: { value: atlas },
    uCells: { value: new Vector2(1, 1) },
    uRamp: { value: RAMP.length },
    uGlyphs: { value: RAMP.length + EXTRA.length },
    uTime: { value: 0 },
    uInk: { value: new Vector3(...INK) }
  };
  const quadScene = new Scene();
  const quadCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: asciiUniforms, vertexShader: ASCII_VERT, fragmentShader: ASCII_FRAG, transparent: true, depthTest: false
  }));
  quad.frustumCulled = false;
  quadScene.add(quad);

  let width = 0, height = 0;
  function resize() {
    width = container.clientWidth;
    height = container.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    const cols = Math.max(8, Math.round(width / CELL));
    const rows = Math.max(8, Math.round(height / CELL));
    asciiUniforms.uCells.value.set(cols, rows);
    rt.setSize(cols * 2, rows * 2);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  // État : orientation, ouverture de l'anse
  const state = { yaw: -0.45, pitch: 0.08, open: 0 };
  const goal = { yaw: -0.45, pitch: 0.08 };
  let hover = false, formActive = false, pointerSeen = 0;

  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (finePointer) {
    window.addEventListener('pointermove', (e) => {
      if (!visible) return;
      const b = canvas.getBoundingClientRect();
      const dx = (e.clientX - (b.left + b.width / 2)) / (window.innerWidth / 2);
      const dy = (e.clientY - (b.top + b.height / 2)) / (window.innerHeight / 2);
      goal.yaw = Math.max(-1, Math.min(1, dx)) * 0.75;
      goal.pitch = Math.max(-1, Math.min(1, dy)) * 0.32;
      pointerSeen = performance.now();
    }, { passive: true });
  }
  container.addEventListener('pointerenter', () => { hover = true; poke(); });
  container.addEventListener('pointerleave', () => { hover = false; poke(); });
  if (form) {
    form.addEventListener('focusin', () => { formActive = true; poke(); });
    form.addEventListener('focusout', () => {
      setTimeout(() => { formActive = form.contains(document.activeElement); poke(); }, 0);
    });
  }

  function applyPose() {
    pivot.rotation.y = state.yaw;
    pivot.rotation.x = state.pitch;
    shackle.position.y = smooth(state.open / 0.45) * 0.34;
    shackle.rotation.y = -smooth((state.open - 0.35) / 0.65) * 1.35;
  }

  function update(dt, now) {
    asciiUniforms.uTime.value += dt;
    const idle = now - pointerSeen > 2500;
    const sway = idle ? Math.sin(asciiUniforms.uTime.value * 0.6) * 0.35 - 0.3 : 0;
    const k = Math.min(1, dt * 3);
    state.yaw += ((idle ? sway : goal.yaw) - state.yaw) * k;
    state.pitch += ((idle ? 0.08 : goal.pitch) - state.pitch) * k;
    const openGoal = hover || formActive ? 1 : 0;
    state.open += (openGoal - state.open) * Math.min(1, dt * 3.2);
    applyPose();
  }

  function render() {
    if (!width || !height) return;
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(quadScene, quadCam);
  }

  // Boucle à 30 images/s : suffisant pour un rendu en caractères
  let raf = 0, last = 0, visible = false, lost = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 1000 / 30) return;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    update(dt, now);
    render();
  }
  function shouldRun() { return visible && !document.hidden && !reducedMotion.matches && !lost; }
  function sync() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (shouldRun()) { last = performance.now(); raf = requestAnimationFrame(frame); }
    else if (!lost) { applyPose(); render(); }
  }
  // Sans animation, l'anse change d'état d'un coup
  function poke() {
    if (raf || lost) return;
    state.open = hover || formActive ? 1 : 0;
    applyPose();
    render();
  }

  if ('ResizeObserver' in window) new ResizeObserver(() => { resize(); if (!raf) render(); }).observe(container);
  else window.addEventListener('resize', () => { resize(); if (!raf) render(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; sync(); }).observe(container);
  } else {
    visible = true;
  }
  document.addEventListener('visibilitychange', sync);
  if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', sync);

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
    container.classList.remove('lock-on');
  });

  resize();
  applyPose();
  render();
  sync();
}
