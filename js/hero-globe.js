/*
 * Scène 3D du hero : globe de points, nœuds, liaisons réseau et paquets en transit.
 * Three.js r188 (licence MIT, voir vendor/three.LICENSE.txt).
 * - Pause quand le hero n'est pas visible ou que l'onglet est caché.
 * - « Réduire les animations » : une seule image fixe, rendue à nouveau au redimensionnement.
 * - Perte du contexte WebGL : retour au repli SVG.
 */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, BufferGeometry, BufferAttribute,
  Points, LineSegments, ShaderMaterial, AdditiveBlending, Mesh, PlaneGeometry, Vector3
} from '../vendor/three.module.min.js';

const ACID = rgb('#c8ff00');
const BLUE = rgb('#0a84ff');
const PAPER = rgb('#f0ece3');
const SKY = rgb('#8cc8ff');
const DIM_ACID = ACID.map((c) => c * 0.75);

const R = 1.6;              // rayon du globe
const FIT_RADIUS = R * 1.5; // rayon à garder dans le cadre (orbite comprise)
const FOV = 35;

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// Générateur pseudo-aléatoire déterministe : la scène est la même à chaque visite.
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POINT_VERT = /* glsl */`
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uScaleH;
  uniform float uTime;
  attribute float aScale;
  attribute float aAlpha;
  attribute float aPhase;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * normalize(position));
    float facing = smoothstep(-0.25, 0.55, n.z);
    float twinkle = 0.78 + 0.22 * sin(uTime * 1.4 + aPhase);
    vAlpha = aAlpha * mix(0.07, 1.0, facing) * twinkle;
    vColor = aColor;
    gl_PointSize = uSize * aScale * uPixelRatio * uScaleH * (9.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const POINT_FRAG = /* glsl */`
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.1, d);
    gl_FragColor = vec4(vColor, vAlpha * a);
  }
`;

const LINE_VERT = /* glsl */`
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * normalize(position));
    vAlpha = aAlpha * mix(0.05, 1.0, smoothstep(-0.3, 0.5, n.z));
    vColor = aColor;
    gl_Position = projectionMatrix * mv;
  }
`;

const LINE_FRAG = /* glsl */`
  varying float vAlpha;
  varying vec3 vColor;
  void main() { gl_FragColor = vec4(vColor, vAlpha); }
`;

const HALO_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const HALO_FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform float uEdge;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float rim = smoothstep(uEdge - 0.05, uEdge, d) * (1.0 - smoothstep(uEdge, uEdge + 0.09, d));
    float inner = (1.0 - smoothstep(0.0, uEdge, d)) * 0.025;
    gl_FragColor = vec4(uColor, rim * 0.07 + inner);
  }
`;

function pointMaterial(uniforms, size) {
  return new ShaderMaterial({
    uniforms: { ...uniforms, uSize: { value: size } },
    vertexShader: POINT_VERT,
    fragmentShader: POINT_FRAG,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending
  });
}

function makePoints(count) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('aScale', new BufferAttribute(new Float32Array(count), 1));
  g.setAttribute('aAlpha', new BufferAttribute(new Float32Array(count), 1));
  g.setAttribute('aPhase', new BufferAttribute(new Float32Array(count), 1));
  g.setAttribute('aColor', new BufferAttribute(new Float32Array(count * 3), 3));
  return g;
}

function slerpDir(a, b, t, out) {
  const dot = Math.min(1, Math.max(-1, a.dot(b)));
  const omega = Math.acos(dot);
  const so = Math.sin(omega);
  if (so < 1e-5) return out.copy(a);
  const s1 = Math.sin((1 - t) * omega) / so;
  const s2 = Math.sin(t * omega) / so;
  return out.set(a.x * s1 + b.x * s2, a.y * s1 + b.y * s2, a.z * s1 + b.z * s2);
}

export function start({ container, canvas, reducedMotion }) {
  const small = window.matchMedia('(max-width: 900px)').matches;
  const rand = mulberry32(1307);

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  const uniforms = {
    uPixelRatio: { value: renderer.getPixelRatio() },
    uScaleH: { value: 1 },
    uTime: { value: 0 }
  };

  // Hiérarchie : parallaxe → inclinaison de l'axe → rotation du globe
  const parallax = new Group();
  const tilt = new Group();
  tilt.rotation.set(0.32, 0, 0.36);
  const globe = new Group();
  scene.add(parallax);
  parallax.add(tilt);
  tilt.add(globe);

  // 1. Treillis de points (sphère de Fibonacci)
  const N = small ? 750 : 1600;
  const lattice = makePoints(N);
  {
    const pos = lattice.attributes.position.array;
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = golden * i;
      pos[i * 3] = Math.cos(th) * r * R;
      pos[i * 3 + 1] = y * R;
      pos[i * 3 + 2] = Math.sin(th) * r * R;
      lattice.attributes.aScale.array[i] = 0.8 + rand() * 0.5;
      lattice.attributes.aAlpha.array[i] = 0.5;
      lattice.attributes.aPhase.array[i] = rand() * Math.PI * 2;
      lattice.attributes.aColor.array.set(DIM_ACID, i * 3);
    }
  }
  globe.add(new Points(lattice, pointMaterial(uniforms, 3.4)));

  // 2. Nœuds du réseau
  const K = small ? 26 : 40;
  const dirs = [];
  const nodes = makePoints(K);
  for (let i = 0; i < K; i++) {
    const y = (rand() * 2 - 1) * 0.85;
    const th = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y);
    const d = new Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
    dirs.push(d);
    nodes.attributes.position.array.set([d.x * R * 1.005, d.y * R * 1.005, d.z * R * 1.005], i * 3);
    nodes.attributes.aScale.array[i] = 2.2 + rand() * 1.2;
    nodes.attributes.aAlpha.array[i] = 0.95;
    nodes.attributes.aPhase.array[i] = rand() * Math.PI * 2;
    nodes.attributes.aColor.array.set(ACID, i * 3);
  }
  globe.add(new Points(nodes, pointMaterial(uniforms, 3.4)));

  // 3. Liaisons (arcs au-dessus de la surface)
  const M = small ? 16 : 28;
  const SEG = 40;
  const pairs = [];
  for (let i = 0; i < K && pairs.length < M; i++) {
    const cands = [];
    for (let j = 0; j < K; j++) {
      if (j === i) continue;
      const ang = Math.acos(Math.min(1, Math.max(-1, dirs[i].dot(dirs[j]))));
      if (ang > 0.45 && ang < 1.9) cands.push(j);
    }
    if (!cands.length) continue;
    const j = cands[Math.floor(rand() * cands.length)];
    if (!pairs.some(([a, b]) => a === j && b === i)) pairs.push([i, j]);
  }

  const arcs = []; // échantillons par arc, pour faire circuler les paquets
  const linePos = new Float32Array(pairs.length * SEG * 2 * 3);
  const lineCol = new Float32Array(pairs.length * SEG * 2 * 3);
  const lineAlpha = new Float32Array(pairs.length * SEG * 2);
  const tmp = new Vector3();
  pairs.forEach(([a, b], k) => {
    const omega = Math.acos(Math.min(1, Math.max(-1, dirs[a].dot(dirs[b]))));
    const lift = 0.06 + 0.2 * (omega / Math.PI);
    const samples = new Float32Array((SEG + 1) * 3);
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG;
      slerpDir(dirs[a], dirs[b], t, tmp).multiplyScalar(R * (1 + lift * Math.sin(Math.PI * t)));
      samples.set([tmp.x, tmp.y, tmp.z], s * 3);
    }
    const blue = rand() < 0.28;
    const col = blue ? BLUE : ACID;
    arcs.push({ samples, blue });
    for (let s = 0; s < SEG; s++) {
      const v = (k * SEG + s) * 2;
      linePos.set(samples.subarray(s * 3, s * 3 + 6), v * 3);
      lineCol.set(col, v * 3); lineCol.set(col, (v + 1) * 3);
      const t0 = s / SEG, t1 = (s + 1) / SEG;
      lineAlpha[v] = 0.3 * (0.45 + 0.55 * Math.sin(Math.PI * t0));
      lineAlpha[v + 1] = 0.3 * (0.45 + 0.55 * Math.sin(Math.PI * t1));
    }
  });
  const lineGeo = new BufferGeometry();
  lineGeo.setAttribute('position', new BufferAttribute(linePos, 3));
  lineGeo.setAttribute('aColor', new BufferAttribute(lineCol, 3));
  lineGeo.setAttribute('aAlpha', new BufferAttribute(lineAlpha, 1));
  globe.add(new LineSegments(lineGeo, new ShaderMaterial({
    vertexShader: LINE_VERT, fragmentShader: LINE_FRAG,
    transparent: true, depthWrite: false, blending: AdditiveBlending
  })));

  // 4. Paquets en transit (tête + traînée)
  const TRAIL = 4;
  const TRAIL_STEP = 0.028;
  const packets = arcs.map((arc) => ({
    arc,
    t: rand() * 1.6,
    speed: 0.14 + rand() * 0.12,
    gap: 0.4 + rand() * 1.0
  }));
  const pk = makePoints(packets.length * TRAIL);
  packets.forEach((p, i) => {
    for (let k = 0; k < TRAIL; k++) {
      const idx = i * TRAIL + k;
      pk.attributes.aScale.array[idx] = [3.4, 2.5, 1.9, 1.4][k];
      pk.attributes.aPhase.array[idx] = 1.57; // pas de scintillement visible sur les paquets
      pk.attributes.aColor.array.set(p.arc.blue ? SKY : PAPER, idx * 3);
    }
  });
  globe.add(new Points(pk, pointMaterial(uniforms, 3.4)));

  function samplePos(arc, t, out) {
    const f = Math.min(Math.max(t, 0), 1) * SEG;
    const i = Math.min(Math.floor(f), SEG - 1);
    const u = f - i;
    const s = arc.samples;
    out[0] = s[i * 3] + (s[i * 3 + 3] - s[i * 3]) * u;
    out[1] = s[i * 3 + 1] + (s[i * 3 + 4] - s[i * 3 + 1]) * u;
    out[2] = s[i * 3 + 2] + (s[i * 3 + 5] - s[i * 3 + 2]) * u;
  }
  const pOut = [0, 0, 0];
  function updatePackets(dt) {
    const pos = pk.attributes.position.array;
    const alpha = pk.attributes.aAlpha.array;
    packets.forEach((p, i) => {
      p.t += dt * p.speed;
      if (p.t > 1 + p.gap) p.t -= 1 + p.gap;
      for (let k = 0; k < TRAIL; k++) {
        const idx = i * TRAIL + k;
        const tk = p.t - k * TRAIL_STEP;
        const on = tk >= 0 && tk <= 1;
        samplePos(p.arc, tk, pOut);
        pos[idx * 3] = pOut[0]; pos[idx * 3 + 1] = pOut[1]; pos[idx * 3 + 2] = pOut[2];
        alpha[idx] = on ? [1.0, 0.55, 0.3, 0.15][k] : 0;
      }
    });
    pk.attributes.position.needsUpdate = true;
    pk.attributes.aAlpha.needsUpdate = true;
  }

  // 5. Orbite en pointillés (anneau incliné qui tourne lentement)
  const orbitTilt = new Group();
  orbitTilt.rotation.set(1.18, 0.2, -0.42);
  const orbit = new Group();
  orbitTilt.add(orbit);
  tilt.add(orbitTilt);
  const O = 150;
  const ring = makePoints(O);
  for (let i = 0; i < O; i++) {
    const a = (i / O) * Math.PI * 2;
    ring.attributes.position.array.set([Math.cos(a) * R * 1.4, Math.sin(a) * R * 1.4, 0], i * 3);
    const sat = i === 0;
    ring.attributes.aScale.array[i] = sat ? 3.2 : 0.9;
    ring.attributes.aAlpha.array[i] = sat ? 1.0 : 0.45;
    ring.attributes.aPhase.array[i] = 1.57;
    ring.attributes.aColor.array.set(sat ? PAPER : ACID, i * 3);
  }
  orbit.add(new Points(ring, pointMaterial(uniforms, 3.0)));

  // 6. Halo autour du globe (toujours face à la caméra)
  const HALO_SCALE = 1.7;
  const halo = new Mesh(
    new PlaneGeometry(R * 2 * HALO_SCALE, R * 2 * HALO_SCALE),
    new ShaderMaterial({
      uniforms: { uColor: { value: new Vector3(...ACID) }, uEdge: { value: 1 / HALO_SCALE } },
      vertexShader: HALO_VERT, fragmentShader: HALO_FRAG,
      transparent: true, depthWrite: false, blending: AdditiveBlending
    })
  );
  scene.add(halo);

  // Taille et cadrage
  let width = 0, height = 0;
  function resize() {
    width = container.clientWidth;
    height = container.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    camera.aspect = aspect;
    camera.position.z = FIT_RADIUS / (Math.tan((FOV * Math.PI) / 360) * Math.min(1, aspect));
    camera.updateProjectionMatrix();
    uniforms.uScaleH.value = Math.min(1.35, Math.max(0.65, Math.min(width, height) / 620));
  }

  // Parallaxe à la souris (pointeur précis seulement)
  const target = { x: 0, y: 0 };
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (finePointer) {
    window.addEventListener('pointermove', (e) => {
      target.y = (e.clientX / window.innerWidth - 0.5) * 0.3;
      target.x = (e.clientY / window.innerHeight - 0.5) * 0.18;
    }, { passive: true });
  }

  function update(dt) {
    uniforms.uTime.value += dt;
    globe.rotation.y += dt * 0.07;
    orbit.rotation.z += dt * 0.12;
    const k = Math.min(1, dt * 2.5);
    parallax.rotation.x += (target.x - parallax.rotation.x) * k;
    parallax.rotation.y += (target.y - parallax.rotation.y) * k;
    updatePackets(dt);
  }

  function render() {
    if (width && height) renderer.render(scene, camera);
  }

  // Image fixe (« réduire les animations ») : paquets figés au milieu de leur trajet
  function renderStatic() {
    packets.forEach((p, i) => { p.t = 0.25 + ((i * 0.37) % 0.6); });
    updatePackets(0);
    render();
  }

  // Boucle d'animation
  let raf = 0, last = 0, visible = true, lost = false;
  const minFrame = small ? 1000 / 30 : 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (minFrame && now - last < minFrame) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    update(dt);
    render();
  }
  function shouldRun() {
    return visible && !document.hidden && !reducedMotion.matches && !lost;
  }
  function sync() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (shouldRun()) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    } else if (!lost) {
      if (reducedMotion.matches) renderStatic(); else render();
    }
  }

  if ('ResizeObserver' in window) {
    new ResizeObserver(() => { resize(); if (!raf) render(); }).observe(container);
  } else {
    window.addEventListener('resize', () => { resize(); if (!raf) render(); });
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; sync(); }).observe(container);
  }
  document.addEventListener('visibilitychange', sync);
  if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', sync);

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
    document.documentElement.classList.remove('webgl-on');
  });

  resize();
  updatePackets(0.001);
  if (reducedMotion.matches) renderStatic(); else render();
  sync();
}
