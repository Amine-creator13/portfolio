/*
 * Fond 3D discret derrière les sections : un réseau de nœuds et une grille en perspective,
 * que la caméra traverse au fil du défilement. Écrans larges seulement.
 * Three.js r188 (licence MIT, voir vendor/three.LICENSE.txt).
 */
import {
  WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, BufferAttribute, Points, LineSegments,
  ShaderMaterial, AdditiveBlending
} from '../vendor/three.module.min.js';

const ACID = [0.784, 1, 0];
const BLUE = [0.039, 0.518, 1];
const PAPER = [0.941, 0.925, 0.89];
const DEPTH = 150; // longueur du couloir parcouru par la caméra

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Estompe ce qui est très proche ou très loin de la caméra
const FADE = /* glsl */`
  float depthFade(float z) { return smoothstep(1.5, 9.0, z) * (1.0 - smoothstep(45.0, 95.0, z)); }
`;

const POINT_VERT = /* glsl */`
  uniform float uPixelRatio;
  uniform float uTime;
  attribute float aScale;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  ${FADE}
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float z = -mv.z;
    vAlpha = aAlpha * depthFade(z) * (0.75 + 0.25 * sin(uTime * 0.8 + position.x * 3.0));
    vColor = aColor;
    gl_PointSize = min(7.0, aScale * uPixelRatio * (34.0 / z));
    gl_Position = projectionMatrix * mv;
  }
`;

const POINT_FRAG = /* glsl */`
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(vColor, vAlpha * smoothstep(0.5, 0.1, d));
  }
`;

const LINE_VERT = /* glsl */`
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  ${FADE}
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vAlpha = aAlpha * depthFade(-mv.z);
    vColor = aColor;
    gl_Position = projectionMatrix * mv;
  }
`;

const LINE_FRAG = /* glsl */`
  varying float vAlpha;
  varying vec3 vColor;
  void main() { gl_FragColor = vec4(vColor, vAlpha); }
`;

function additive(vertexShader, fragmentShader, uniforms = {}) {
  return new ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending
  });
}

export function start({ canvas, reducedMotion, watch = [] }) {
  const rand = mulberry32(4242);
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 0.1, 200);
  const uniforms = { uPixelRatio: { value: renderer.getPixelRatio() }, uTime: { value: 0 } };

  // Nœuds répartis dans un couloir, en laissant le centre plus vide (zone de lecture)
  const N = 240;
  const pts = [];
  for (let i = 0; i < N; i++) {
    let x = (rand() * 2 - 1) * 18;
    if (Math.abs(x) < 4) x += Math.sign(x || 1) * 4;
    pts.push([x, (rand() * 2 - 1) * 9, 6 - rand() * DEPTH]);
  }
  const g = new BufferGeometry();
  const pos = new Float32Array(N * 3), scale = new Float32Array(N), alpha = new Float32Array(N), col = new Float32Array(N * 3);
  pts.forEach((p, i) => {
    pos.set(p, i * 3);
    const c = rand();
    const color = c < 0.68 ? ACID : c < 0.9 ? BLUE : PAPER;
    scale[i] = 1.2 + rand() * 1.6;
    alpha[i] = 0.35 + rand() * 0.3;
    col.set(color, i * 3);
  });
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aScale', new BufferAttribute(scale, 1));
  g.setAttribute('aAlpha', new BufferAttribute(alpha, 1));
  g.setAttribute('aColor', new BufferAttribute(col, 3));
  scene.add(new Points(g, additive(POINT_VERT, POINT_FRAG, uniforms)));

  // Liens vers les deux voisins les plus proches
  const links = [];
  for (let i = 0; i < N; i++) {
    const near = [];
    for (let j = 0; j < N; j++) {
      if (i === j) continue;
      const dx = pts[i][0] - pts[j][0], dy = pts[i][1] - pts[j][1], dz = pts[i][2] - pts[j][2];
      const d = dx * dx + dy * dy + dz * dz;
      if (d < 64) near.push([d, j]);
    }
    near.sort((a, b) => a[0] - b[0]);
    near.slice(0, 2).forEach(([, j]) => { if (!links.some(([a, b]) => a === j && b === i)) links.push([i, j]); });
  }

  // Grille au sol, façon horizon de terminal
  const grid = [];
  for (let x = -40; x <= 40; x += 4) grid.push([x, -9, 10], [x, -9, -DEPTH - 20]);
  for (let z = 10; z >= -DEPTH - 20; z -= 4) grid.push([-40, -9, z], [40, -9, z]);

  const lineCount = links.length * 2 + grid.length;
  const lp = new Float32Array(lineCount * 3), la = new Float32Array(lineCount), lc = new Float32Array(lineCount * 3);
  let v = 0;
  links.forEach(([a, b]) => {
    [a, b].forEach((k) => { lp.set(pts[k], v * 3); la[v] = 0.13; lc.set(ACID, v * 3); v++; });
  });
  grid.forEach((p) => { lp.set(p, v * 3); la[v] = 0.07; lc.set(ACID, v * 3); v++; });
  const lg = new BufferGeometry();
  lg.setAttribute('position', new BufferAttribute(lp, 3));
  lg.setAttribute('aAlpha', new BufferAttribute(la, 1));
  lg.setAttribute('aColor', new BufferAttribute(lc, 3));
  scene.add(new LineSegments(lg, additive(LINE_VERT, LINE_FRAG)));

  // Paquets qui circulent sur les liens
  const P = 36;
  const packets = [];
  for (let i = 0; i < P; i++) packets.push({ link: links[Math.floor(rand() * links.length)], t: rand(), speed: 0.25 + rand() * 0.35 });
  const pg = new BufferGeometry();
  const pp = new Float32Array(P * 3), ps = new Float32Array(P).fill(2.6), pa = new Float32Array(P).fill(0.9), pc = new Float32Array(P * 3);
  for (let i = 0; i < P; i++) pc.set(PAPER, i * 3);
  pg.setAttribute('position', new BufferAttribute(pp, 3));
  pg.setAttribute('aScale', new BufferAttribute(ps, 1));
  pg.setAttribute('aAlpha', new BufferAttribute(pa, 1));
  pg.setAttribute('aColor', new BufferAttribute(pc, 3));
  const packetPoints = new Points(pg, additive(POINT_VERT, POINT_FRAG, uniforms));
  packetPoints.frustumCulled = false;
  scene.add(packetPoints);
  function updatePackets(dt) {
    packets.forEach((p, i) => {
      p.t += dt * p.speed;
      if (p.t > 1) { p.t -= 1; p.link = links[Math.floor(rand() * links.length)]; }
      const a = pts[p.link[0]], b = pts[p.link[1]];
      pp[i * 3] = a[0] + (b[0] - a[0]) * p.t;
      pp[i * 3 + 1] = a[1] + (b[1] - a[1]) * p.t;
      pp[i * 3 + 2] = a[2] + (b[2] - a[2]) * p.t;
    });
    pg.attributes.position.needsUpdate = true;
  }

  // Caméra : avance avec le défilement, légère dérive avec la souris
  let width = 0, height = 0;
  function resize() {
    width = window.innerWidth; height = window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  function scrollGoal() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    return 8 - (max > 0 ? window.scrollY / max : 0) * (DEPTH - 30);
  }
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('pointermove', (e) => {
    look.tx = (e.clientX / window.innerWidth - 0.5) * 1.6;
    look.ty = -(e.clientY / window.innerHeight - 0.5) * 1.0;
  }, { passive: true });
  camera.position.z = scrollGoal();

  function update(dt) {
    uniforms.uTime.value += dt;
    const k = Math.min(1, dt * 3);
    camera.position.z += (scrollGoal() - camera.position.z) * k;
    look.x += (look.tx - look.x) * k * 0.6;
    look.y += (look.ty - look.y) * k * 0.6;
    camera.position.x = look.x;
    camera.position.y = look.y;
    camera.rotation.z = Math.sin(uniforms.uTime.value * 0.05) * 0.03;
    updatePackets(dt);
  }
  function render() { if (width && height) renderer.render(scene, camera); }

  // Ne tourne que lorsqu'une section transparente est à l'écran
  const shown = new Set();
  let raf = 0, last = 0, lost = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    update(dt);
    render();
  }
  function shouldRun() { return shown.size > 0 && !document.hidden && !reducedMotion.matches && !lost; }
  function sync() {
    canvas.classList.toggle('is-active', shown.size > 0 && !lost);
    cancelAnimationFrame(raf);
    raf = 0;
    if (shouldRun()) { last = performance.now(); raf = requestAnimationFrame(frame); }
    else if (!lost) render();
  }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) shown.add(e.target); else shown.delete(e.target); });
      sync();
    }, { rootMargin: '-15% 0px -15% 0px' });
    watch.forEach((el) => io.observe(el));
  }
  window.addEventListener('resize', () => { resize(); if (!raf) render(); });
  document.addEventListener('visibilitychange', sync);
  if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', sync);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
    canvas.classList.remove('is-active');
  });

  resize();
  updatePackets(0);
  render();
  sync();
}
