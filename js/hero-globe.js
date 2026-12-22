/*
 * Globe de la page de garde : trame de demi-teinte sur les continents réels (Natural Earth 1:110m,
 * domaine public), éclairée de côté, graticule, Paris et Marseille cerclés de rouge.
 * Three.js r188 (licence MIT, voir vendor/three.LICENSE.txt).
 * - Pause quand la figure n'est pas visible ou que l'onglet est caché.
 * - Animations coupées : une image fixe (le glisser pour pivoter reste possible).
 * - Perte du contexte WebGL : retour au globe SVG.
 */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, BufferGeometry, BufferAttribute,
  Points, LineSegments, LineLoop, ShaderMaterial, Vector3
} from '../vendor/three.module.min.js';
import { LAND_MASK } from './land-mask.js';

const D2R = Math.PI / 180;
const LIGHT = 'vec3(0.941, 0.925, 0.890)';
const RED = 'vec3(1.0, 0.325, 0.392)';

// Zones de recherche d'Amine
const CITIES = [
  { key: 'paris', lat: 48.8566, lon: 2.3522 },
  { key: 'marseille', lat: 43.2965, lon: 5.3698 }
];

const dir = (lat, lon) => new Vector3(
  Math.cos(lat * D2R) * Math.sin(lon * D2R),
  Math.sin(lat * D2R),
  Math.cos(lat * D2R) * Math.cos(lon * D2R)
);

function landTest() {
  const bits = Uint8Array.from(atob(LAND_MASK), (c) => c.charCodeAt(0));
  return (lat, lon) => {
    const r = Math.min(179, Math.max(0, Math.floor(90 - lat)));
    const c = Math.min(359, Math.max(0, Math.floor(lon + 180)));
    const i = r * 360 + c;
    return (bits[i >> 3] >> (7 - (i & 7))) & 1;
  };
}

function geometry(arr) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(arr), 3));
  return g;
}

export async function start({ container, canvas, reducedMotion, pins = {} }) {
  const small = window.matchMedia('(max-width: 700px)').matches;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new Scene();
  const camera = new PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 0, 4.55);

  // Continents : trame de points dont la taille suit l'orientation (effet demi-teinte)
  const land = landTest();
  const STEP = small ? 2.2 : 1.5;
  const pts = [];
  for (let lat = -58; lat <= 84; lat += STEP) {
    const n = Math.max(1, Math.round((360 * Math.cos(lat * D2R)) / STEP));
    const shift = (Math.round(lat / STEP) % 2) * 0.5;
    for (let k = 0; k < n; k++) {
      const lon = -180 + ((k + shift) * 360) / n;
      if (land(lat, lon)) { const v = dir(lat, lon); pts.push(v.x, v.y, v.z); }
    }
  }
  const dotMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uPx: { value: 1 }, uScale: { value: 1 } },
    vertexShader: `uniform float uPx; uniform float uScale; varying float vF; varying float vL;
      void main() {
        vec3 n = normalize(mat3(modelViewMatrix) * position);
        vF = n.z;
        vL = smoothstep(-0.25, 0.95, dot(n, normalize(vec3(0.5, 0.5, 0.7))));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = uPx * uScale * (0.6 + 1.5 * max(n.z, 0.0) + 0.9 * vL);
      }`,
    fragmentShader: `varying float vF; varying float vL;
      void main() {
        if (vF < 0.02) discard;
        vec2 p = gl_PointCoord - 0.5;
        if (dot(p, p) > 0.25) discard;
        gl_FragColor = vec4(${LIGHT}, 0.16 + 0.74 * vL);
      }`
  });

  // Graticule tous les 30°
  const gl = [];
  const seg = (a, b) => gl.push(a.x, a.y, a.z, b.x, b.y, b.z);
  for (let lon = -180; lon < 180; lon += 30) for (let lat = -88; lat < 88; lat += 4) seg(dir(lat, lon), dir(lat + 4, lon));
  for (let lat = -60; lat <= 60; lat += 30) for (let lon = -180; lon < 180; lon += 4) seg(dir(lat, lon), dir(lat, lon + 4));
  const lineMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying float vF;
      void main() {
        vF = normalize(mat3(modelViewMatrix) * position).z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `varying float vF;
      void main() { if (vF < 0.0) discard; gl_FragColor = vec4(${LIGHT}, 0.13); }`
  });

  // Repères des villes : cercle, point et onde à l'encre rouge
  const cityPos = [];
  CITIES.forEach((c) => { const v = dir(c.lat, c.lon); cityPos.push(v.x, v.y, v.z); });
  const cityMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: { uPx: { value: 1 }, uT: { value: 0.4 } },
    vertexShader: `uniform float uPx; varying float vF;
      void main() {
        vF = normalize(mat3(modelViewMatrix) * position).z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = 30.0 * uPx;
      }`,
    fragmentShader: `uniform float uT; varying float vF;
      void main() {
        if (vF < 0.05) discard;
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float ring = smoothstep(0.08, 0.0, abs(d - 0.62));
        float core = smoothstep(0.2, 0.14, d);
        float w = fract(uT * 0.35);
        float pulse = smoothstep(0.06, 0.0, abs(d - w)) * (1.0 - w);
        float a = max(max(ring, core), pulse * 0.8);
        if (a < 0.01) discard;
        gl_FragColor = vec4(${RED}, a);
      }`
  });

  const spin = new Group();
  spin.add(new Points(geometry(pts), dotMat), new LineSegments(geometry(gl), lineMat), new Points(geometry(cityPos), cityMat));
  const tilt = new Group();
  tilt.add(spin);
  scene.add(tilt);

  // Contour du globe : cercle fixe face à la caméra
  const ring = [];
  for (let i = 0; i < 160; i++) { const a = (i / 160) * Math.PI * 2; ring.push(Math.cos(a), Math.sin(a), 0); }
  scene.add(new LineLoop(geometry(ring), new ShaderMaterial({
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `void main() { gl_FragColor = vec4(${LIGHT}, 0.55); }`
  })));

  // Orientation : l'Europe face au lecteur
  const BASE_YAW = -CITIES[0].lon * D2R + 0.24;
  const BASE_TILT = 0.98;
  let yaw = 0, tiltX = BASE_TILT, vYaw = 0, vTilt = 0;
  let dragging = false, lastX = 0, lastY = 0, t0 = performance.now(), clock = 0;

  const pinList = CITIES.map((c, i) => ({ v: dir(c.lat, c.lon), el: pins[c.key], dy: i === 0 ? -32 : 8 }));
  const tmp = new Vector3();

  function resize() {
    pinList.forEach((p) => { p.lw = 0; });
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const px = renderer.getPixelRatio();
    dotMat.uniforms.uPx.value = px;
    dotMat.uniforms.uScale.value = Math.min(1.35, Math.max(0.75, w / 480));
    cityMat.uniforms.uPx.value = px;
  }

  function render() {
    const still = reducedMotion.matches;
    spin.rotation.y = BASE_YAW + yaw + (still ? 0 : Math.sin(clock * 0.12) * 0.22);
    tilt.rotation.x = tiltX;
    cityMat.uniforms.uT.value = still ? 0.4 : clock;
    scene.updateMatrixWorld();
    renderer.render(scene, camera);
    const w = container.clientWidth, h = container.clientHeight;
    pinList.forEach((p) => {
      if (!p.el) return;
      tmp.copy(p.v).applyMatrix4(spin.matrixWorld);
      const facing = tmp.z; // le globe est centré à l'origine : z>0 = face visible
      tmp.project(camera);
      const x = (tmp.x * 0.5 + 0.5) * w, y = (-tmp.y * 0.5 + 0.5) * h;
      if (!p.lw) p.lw = p.el.offsetWidth;
      const lx = x + 18 + p.lw > w - 6 ? x - 18 - p.lw : x + 18; // étiquette à gauche si elle déborde
      p.el.style.transform = `translate(${Math.max(6, lx).toFixed(1)}px, ${(y + p.dy).toFixed(1)}px)`;
      p.el.style.opacity = facing > 0.25 ? '1' : '0';
    });
  }

  // Glisser pour pivoter (souris uniquement : sur écran tactile, le défilement reste libre)
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fine) {
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true; lastX = e.clientX; lastY = e.clientY; vYaw = vTilt = 0;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = (e.clientX - lastX) * 0.006, dy = (e.clientY - lastY) * 0.006;
      lastX = e.clientX; lastY = e.clientY;
      yaw += dx; tiltX = Math.min(1.25, Math.max(-0.3, tiltX + dy));
      vYaw = dx; vTilt = dy;
      if (!raf) render();
    });
    const end = () => { dragging = false; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  let raf = 0, visible = true, last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    clock = (now - t0) / 1000;
    if (!dragging) {
      yaw += vYaw; tiltX = Math.min(1.25, Math.max(-0.3, tiltX + vTilt));
      vYaw *= 0.92; vTilt *= 0.92;
      tiltX += (BASE_TILT - tiltX) * Math.min(1, dt * 0.8);
      yaw -= yaw * Math.min(1, dt * 0.35); // après un glisser, l'Europe revient doucement de face
    }
    render();
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    const run = visible && !document.hidden && !reducedMotion.matches;
    if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; render(); }
  }

  resize();
  render();
  if ('ResizeObserver' in window) new ResizeObserver(() => { resize(); if (!raf) render(); }).observe(container);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; sync(); }).observe(container);
  }
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', sync);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    cancelAnimationFrame(raf); raf = 0;
    document.documentElement.classList.remove('webgl-on');
  });
  sync();
}
