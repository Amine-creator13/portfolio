/*
 * Scène 3D du hero : globe en points (continents réels), Paris et Marseille signalés,
 * liaisons réseau avec paquets en transit, essaim de satellites et balayage de scan.
 * Three.js r188 (licence MIT, voir vendor/three.LICENSE.txt).
 * - Pause quand le hero n'est pas visible ou que l'onglet est caché.
 * - « Réduire les animations » : une seule image fixe (le glisser-déposer reste possible).
 * - Perte du contexte WebGL : retour au repli SVG.
 */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, BufferGeometry, BufferAttribute,
  Points, LineSegments, ShaderMaterial, AdditiveBlending, Mesh, PlaneGeometry, Vector3, Quaternion
} from '../vendor/three.module.min.js';
import { LAND_MASK } from './land-mask.js';

const ACID = rgb('#c8ff00');
const BLUE = rgb('#0a84ff');
const PAPER = rgb('#f0ece3');
const SKY = rgb('#8cc8ff');
const LAND = ACID.map((c) => c * 0.82);
const SEA = [0.42, 0.5, 0.42];

const R = 1.6;              // rayon du globe
const FIT_RADIUS = R * 1.5; // rayon à garder dans le cadre (satellites compris)
const FOV = 35;
const D2R = Math.PI / 180;

// Zones de recherche d'Amine
const CITIES = [
  { key: 'paris', lat: 48.8566, lon: 2.3522, ring: 0.62 },
  { key: 'marseille', lat: 43.2965, lon: 5.3698, ring: 0.46 }
];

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

function landTest() {
  const bin = atob(LAND_MASK);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return (lat, lon) => {
    const r = Math.min(179, Math.max(0, Math.floor(90 - lat)));
    const c = ((Math.floor(lon + 180) % 360) + 360) % 360;
    const i = r * 360 + c;
    return (bytes[i >> 3] >> (i & 7)) & 1;
  };
}

function dirFromLatLon(lat, lon, out = new Vector3()) {
  const p = lat * D2R, l = lon * D2R;
  return out.set(Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l));
}

// Points posés sur le globe : estompés sur la face cachée, éclairés par le balayage.
const POINT_VERT = /* glsl */`
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uScaleH;
  uniform float uTime;
  uniform float uScan;
  uniform float uScanAmt;
  uniform vec3 uScanColor;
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
    float twinkle = 0.8 + 0.2 * sin(uTime * 1.4 + aPhase);
    float ds = uScan - n.x;
    float line = 1.0 - smoothstep(0.0, 0.04, abs(ds));
    float glow = step(0.0, ds) * exp(-ds * 5.0);
    float front = step(0.0, n.z) * uScanAmt;
    vAlpha = aAlpha * mix(0.06, 1.0, facing) * twinkle * (1.0 + front * (glow * 0.8 + line * 1.6));
    vColor = mix(aColor, uScanColor, front * line);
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
    float a = smoothstep(0.5, 0.12, d);
    gl_FragColor = vec4(vColor, vAlpha * a);
  }
`;

// Satellites : orbite calculée dans le shader, masqués derrière le globe.
const SAT_VERT = /* glsl */`
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uScaleH;
  uniform float uTime;
  uniform float uR;
  uniform vec3 uCenter;
  attribute vec4 aOrbit; // rayon, inclinaison, longitude du nœud, vitesse angulaire
  attribute float aPhase;
  attribute float aScale;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float a = aPhase + uTime * aOrbit.w;
    vec3 p = vec3(cos(a), 0.0, sin(a)) * aOrbit.x;
    float ci = cos(aOrbit.y), si = sin(aOrbit.y);
    p = vec3(p.x, p.y * ci - p.z * si, p.y * si + p.z * ci);
    float co = cos(aOrbit.z), so = sin(aOrbit.z);
    p = vec3(p.x * co + p.z * so, p.y, -p.x * so + p.z * co);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vec3 rel = mv.xyz - uCenter;
    float behind = step(rel.z, 0.0) * (1.0 - smoothstep(uR * 0.97, uR * 1.03, length(rel.xy)));
    vAlpha = aAlpha * (1.0 - 0.92 * behind) * (0.75 + 0.25 * sin(uTime * 2.2 + aPhase * 7.0));
    vColor = aColor;
    gl_PointSize = uSize * aScale * uPixelRatio * uScaleH * (9.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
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
    vAlpha = aAlpha * mix(0.04, 1.0, smoothstep(-0.3, 0.5, n.z));
    vColor = aColor;
    gl_Position = projectionMatrix * mv;
  }
`;

const LINE_FRAG = /* glsl */`
  varying float vAlpha;
  varying vec3 vColor;
  void main() { gl_FragColor = vec4(vColor, vAlpha); }
`;

const QUAD_VERT = /* glsl */`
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
    float inner = (1.0 - smoothstep(0.0, uEdge, d)) * 0.03;
    gl_FragColor = vec4(uColor, rim * 0.08 + inner);
  }
`;

// Ondes concentriques autour d'une ville
const RING_FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uFacing;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = 0.0;
    for (int k = 0; k < 3; k++) {
      float t = fract(uTime * 0.35 + float(k) / 3.0);
      a += (1.0 - smoothstep(0.0, 0.07, abs(d - t))) * (1.0 - t);
    }
    a += (1.0 - smoothstep(0.0, 0.05, abs(d - 0.18))) * 0.5;
    gl_FragColor = vec4(uColor, a * 0.85 * uFacing);
  }
`;

function pointMaterial(uniforms, size, scanAmt) {
  return new ShaderMaterial({
    uniforms: { ...uniforms, uSize: { value: size }, uScanAmt: { value: scanAmt } },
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

export function start({ container, canvas, reducedMotion, hud = {} }) {
  const small = window.matchMedia('(max-width: 900px)').matches;
  const rand = mulberry32(1307);
  const isLand = landTest();

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  const uniforms = {
    uPixelRatio: { value: renderer.getPixelRatio() },
    uScaleH: { value: 1 },
    uTime: { value: 0 },
    uScan: { value: -5 },
    uScanColor: { value: new Vector3(...PAPER) }
  };

  // Hiérarchie : parallaxe → inclinaison de l'axe → rotation du globe
  const parallax = new Group();
  const tilt = new Group();
  tilt.rotation.set(0.42, 0, 0.16);
  const globe = new Group();
  const parisLon = CITIES[0].lon * D2R;
  globe.rotation.y = -parisLon - 0.42; // l'Europe entre par la gauche
  scene.add(parallax);
  parallax.add(tilt);
  tilt.add(globe);

  // 1. Continents et océans en points (rangées de latitude)
  const STEP = small ? 2.6 : 1.55;
  const land = [], sea = [];
  let row = 0;
  for (let lat = -84; lat <= 84; lat += STEP, row++) {
    const n = Math.max(1, Math.round((360 * Math.cos(lat * D2R)) / STEP));
    for (let i = 0; i < n; i++) {
      const lon = -180 + ((i + (row % 2) * 0.5) * 360) / n;
      if (isLand(lat, lon) && lat > -60) land.push(lat, lon);
      else if (row % 2 === 0 && i % 3 === 0) sea.push(lat, lon);
    }
  }
  function dotCloud(list, color, alpha, scale) {
    const count = list.length / 2;
    const g = makePoints(count);
    const v = new Vector3();
    for (let i = 0; i < count; i++) {
      dirFromLatLon(list[i * 2], list[i * 2 + 1], v).multiplyScalar(R);
      g.attributes.position.array.set([v.x, v.y, v.z], i * 3);
      g.attributes.aScale.array[i] = scale * (0.85 + rand() * 0.3);
      g.attributes.aAlpha.array[i] = alpha;
      g.attributes.aPhase.array[i] = rand() * Math.PI * 2;
      g.attributes.aColor.array.set(color, i * 3);
    }
    return g;
  }
  globe.add(new Points(dotCloud(sea, SEA, 0.16, 0.8), pointMaterial(uniforms, 2.4, 0.5)));
  globe.add(new Points(dotCloud(land, LAND, 0.62, 1), pointMaterial(uniforms, 2.4, 1)));

  // 2. Nœuds du réseau : Paris, Marseille, puis des points pris sur les continents
  const K = small ? 22 : 34;
  const dirs = CITIES.map((c) => dirFromLatLon(c.lat, c.lon));
  let guard = 0;
  while (dirs.length < K && guard++ < 5000) {
    const i = Math.floor(rand() * (land.length / 2));
    const d = dirFromLatLon(land[i * 2], land[i * 2 + 1]);
    if (dirs.every((o) => o.angleTo(d) > 0.28)) dirs.push(d);
  }
  const nodes = makePoints(dirs.length);
  dirs.forEach((d, i) => {
    const city = i < CITIES.length;
    nodes.attributes.position.array.set([d.x * R * 1.006, d.y * R * 1.006, d.z * R * 1.006], i * 3);
    nodes.attributes.aScale.array[i] = city ? 4.2 : 2.2 + rand() * 1.1;
    nodes.attributes.aAlpha.array[i] = city ? 1.0 : 0.9;
    nodes.attributes.aPhase.array[i] = city ? 1.57 : rand() * Math.PI * 2;
    nodes.attributes.aColor.array.set(city ? PAPER : ACID, i * 3);
  });
  globe.add(new Points(nodes, pointMaterial(uniforms, 2.6, 0.6)));

  // 3. Liaisons : Paris et Marseille vers le reste du réseau, plus quelques liens entre nœuds
  const pairs = [];
  const want = (from, count, lo, hi) => {
    const c = [];
    for (let j = CITIES.length; j < dirs.length; j++) {
      const ang = dirs[from].angleTo(dirs[j]);
      if (ang > lo && ang < hi) c.push(j);
    }
    for (let k = 0; k < count && c.length; k++) pairs.push([from, c.splice(Math.floor(rand() * c.length), 1)[0]]);
  };
  want(0, small ? 5 : 8, 0.25, 2.2);
  want(1, small ? 2 : 4, 0.25, 2.0);
  const M = pairs.length + (small ? 8 : 14);
  for (let g = 0; pairs.length < M && g < 400; g++) {
    const a = CITIES.length + Math.floor(rand() * (dirs.length - CITIES.length));
    const b = CITIES.length + Math.floor(rand() * (dirs.length - CITIES.length));
    const ang = dirs[a].angleTo(dirs[b]);
    if (a !== b && ang > 0.4 && ang < 1.8 && !pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) pairs.push([a, b]);
  }

  const SEG = 40;
  const arcs = [];
  const linePos = new Float32Array(pairs.length * SEG * 2 * 3);
  const lineCol = new Float32Array(pairs.length * SEG * 2 * 3);
  const lineAlpha = new Float32Array(pairs.length * SEG * 2);
  const tmp = new Vector3();
  pairs.forEach(([a, b], k) => {
    const omega = dirs[a].angleTo(dirs[b]);
    const lift = 0.05 + 0.22 * (omega / Math.PI);
    const samples = new Float32Array((SEG + 1) * 3);
    for (let s = 0; s <= SEG; s++) {
      const t = s / SEG;
      slerpDir(dirs[a], dirs[b], t, tmp).multiplyScalar(R * (1 + lift * Math.sin(Math.PI * t)));
      samples.set([tmp.x, tmp.y, tmp.z], s * 3);
    }
    const fromCity = a < CITIES.length;
    const blue = !fromCity && rand() < 0.45;
    const col = blue ? BLUE : ACID;
    arcs.push({ samples, blue });
    const base = fromCity ? 0.36 : 0.22;
    for (let s = 0; s < SEG; s++) {
      const v = (k * SEG + s) * 2;
      linePos.set(samples.subarray(s * 3, s * 3 + 6), v * 3);
      lineCol.set(col, v * 3); lineCol.set(col, (v + 1) * 3);
      lineAlpha[v] = base * (0.4 + 0.6 * Math.sin((Math.PI * s) / SEG));
      lineAlpha[v + 1] = base * (0.4 + 0.6 * Math.sin((Math.PI * (s + 1)) / SEG));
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
  const packets = arcs.map((arc) => ({ arc, t: rand() * 1.6, speed: 0.16 + rand() * 0.14, gap: 0.3 + rand() * 0.9 }));
  const pk = makePoints(packets.length * TRAIL);
  packets.forEach((p, i) => {
    for (let k = 0; k < TRAIL; k++) {
      const idx = i * TRAIL + k;
      pk.attributes.aScale.array[idx] = [3.2, 2.4, 1.8, 1.3][k];
      pk.attributes.aPhase.array[idx] = 1.57;
      pk.attributes.aColor.array.set(p.arc.blue ? SKY : PAPER, idx * 3);
    }
  });
  globe.add(new Points(pk, pointMaterial(uniforms, 3.0, 0)));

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
        samplePos(p.arc, tk, pOut);
        pos[idx * 3] = pOut[0]; pos[idx * 3 + 1] = pOut[1]; pos[idx * 3 + 2] = pOut[2];
        alpha[idx] = tk >= 0 && tk <= 1 ? [1.0, 0.55, 0.3, 0.15][k] : 0;
      }
    });
    pk.attributes.position.needsUpdate = true;
    pk.attributes.aAlpha.needsUpdate = true;
  }

  // 5. Ondes autour de Paris et de Marseille
  const rings = CITIES.map((c, i) => {
    const mat = new ShaderMaterial({
      uniforms: {
        uColor: { value: new Vector3(...(i === 0 ? ACID : PAPER)) },
        uTime: { value: i * 0.5 },
        uFacing: { value: 1 }
      },
      vertexShader: QUAD_VERT, fragmentShader: RING_FRAG,
      transparent: true, depthWrite: false, blending: AdditiveBlending
    });
    const mesh = new Mesh(new PlaneGeometry(c.ring, c.ring), mat);
    const d = dirs[i];
    mesh.position.copy(d).multiplyScalar(R * 1.004);
    mesh.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), d));
    globe.add(mesh);
    return { mesh, mat, local: d.clone().multiplyScalar(R * 1.006), label: hud[c.key] || null };
  });

  // 6. Essaim de satellites (orbites basses, moyennes et polaires)
  const S = small ? 240 : 620;
  const sat = new BufferGeometry();
  const sPos = new Float32Array(S * 3);
  const sOrbit = new Float32Array(S * 4);
  const sPhase = new Float32Array(S);
  const sScale = new Float32Array(S);
  const sAlpha = new Float32Array(S);
  const sColor = new Float32Array(S * 3);
  const shells = [
    { share: 0.42, r: [1.09, 1.17], inc: 53 },
    { share: 0.2, r: [1.12, 1.22], inc: 97 },
    { share: 0.14, r: [1.1, 1.2], inc: 70 },
    { share: 0.24, r: [1.3, 1.46], inc: 56 }
  ];
  for (let i = 0; i < S; i++) {
    let u = rand(), sh = shells[0];
    for (const s of shells) { if (u < s.share) { sh = s; break; } u -= s.share; }
    const radius = R * (sh.r[0] + rand() * (sh.r[1] - sh.r[0]));
    const speed = 0.34 * Math.pow(radius / R, -1.5) * (0.9 + rand() * 0.2);
    sOrbit.set([radius, (sh.inc + (rand() - 0.5) * 4) * D2R, rand() * Math.PI * 2, speed], i * 4);
    sPhase[i] = rand() * Math.PI * 2;
    const c = rand();
    const col = c < 0.06 ? ACID : c < 0.1 ? SKY : PAPER;
    sScale[i] = col === PAPER ? 0.9 + rand() * 0.5 : 1.5;
    sAlpha[i] = col === PAPER ? 0.32 + rand() * 0.25 : 0.85;
    sColor.set(col, i * 3);
  }
  sat.setAttribute('position', new BufferAttribute(sPos, 3));
  sat.setAttribute('aOrbit', new BufferAttribute(sOrbit, 4));
  sat.setAttribute('aPhase', new BufferAttribute(sPhase, 1));
  sat.setAttribute('aScale', new BufferAttribute(sScale, 1));
  sat.setAttribute('aAlpha', new BufferAttribute(sAlpha, 1));
  sat.setAttribute('aColor', new BufferAttribute(sColor, 3));
  const satUniforms = {
    uPixelRatio: uniforms.uPixelRatio, uScaleH: uniforms.uScaleH, uTime: uniforms.uTime,
    uSize: { value: 2.2 }, uR: { value: R }, uCenter: { value: new Vector3(0, 0, -9) }
  };
  const satPoints = new Points(sat, new ShaderMaterial({
    uniforms: satUniforms, vertexShader: SAT_VERT, fragmentShader: POINT_FRAG,
    transparent: true, depthWrite: false, blending: AdditiveBlending
  }));
  satPoints.frustumCulled = false; // positions calculées dans le shader
  tilt.add(satPoints);

  // 7. Halo autour du globe (toujours face à la caméra)
  const HALO_SCALE = 1.7;
  scene.add(new Mesh(
    new PlaneGeometry(R * 2 * HALO_SCALE, R * 2 * HALO_SCALE),
    new ShaderMaterial({
      uniforms: { uColor: { value: new Vector3(...ACID) }, uEdge: { value: 1 / HALO_SCALE } },
      vertexShader: QUAD_VERT, fragmentShader: HALO_FRAG,
      transparent: true, depthWrite: false, blending: AdditiveBlending
    })
  ));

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
    satUniforms.uCenter.value.set(0, 0, -camera.position.z);
    uniforms.uScaleH.value = Math.min(1.35, Math.max(0.65, Math.min(width, height) / 620));
  }

  // Parallaxe et rotation à la souris (pointeur précis seulement)
  const target = { x: 0, y: 0 };
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  let dragging = false, lastX = 0, lastY = 0, lastMove = 0, spinVel = 0, tiltTarget = 0.42;
  if (finePointer) {
    window.addEventListener('pointermove', (e) => {
      target.y = (e.clientX / window.innerWidth - 0.5) * 0.24;
      target.x = (e.clientY / window.innerHeight - 0.5) * 0.14;
    }, { passive: true });
    container.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.pointerType === 'touch') return;
      dragging = true; lastX = e.clientX; lastY = e.clientY; lastMove = performance.now(); spinVel = 0;
      container.setPointerCapture(e.pointerId);
      container.classList.add('is-dragging');
    });
    container.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const now = performance.now();
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      const da = dx * 0.006;
      globe.rotation.y += da;
      tiltTarget = Math.min(0.95, Math.max(-0.2, tiltTarget + dy * 0.004));
      spinVel = da / Math.max(0.008, (now - lastMove) / 1000);
      lastX = e.clientX; lastY = e.clientY; lastMove = now;
      if (!raf) { tilt.rotation.x = tiltTarget; render(); }
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      if (performance.now() - lastMove > 90) spinVel = 0;
      container.classList.remove('is-dragging');
    };
    container.addEventListener('pointerup', end);
    container.addEventListener('pointercancel', end);
  }

  // Balayage de scan : passe de gauche à droite, puis pause
  const SWEEP = 4.6, PAUSE = 3.2;
  let scanClock = 0, scanShown = '';
  function updateScan(dt) {
    scanClock = (scanClock + dt) % (SWEEP + PAUSE);
    const sweeping = scanClock < SWEEP;
    const p = sweeping ? scanClock / SWEEP : 1;
    uniforms.uScan.value = sweeping ? -1.15 + p * 2.3 : -5;
    const txt = sweeping ? String(Math.round(p * 100)).padStart(3, '0') + '%' : 'OK';
    if (hud.scan && txt !== scanShown) { hud.scan.textContent = txt; scanShown = txt; }
  }

  // Horloge UTC du HUD
  let clockShown = '';
  function updateClock() {
    if (!hud.clock) return;
    const t = new Date().toISOString().slice(11, 19);
    if (t !== clockShown) { hud.clock.textContent = t; clockShown = t; }
  }

  // Étiquettes des villes : projetées à l'écran, masquées sur la face cachée
  const wv = new Vector3();
  function updateLabels() {
    rings.forEach((rg) => {
      wv.copy(rg.local).applyMatrix4(globe.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const facing = (wv.z - satUniforms.uCenter.value.z) / R;
      const f = Math.min(1, Math.max(0, (facing - 0.12) / 0.3));
      rg.mat.uniforms.uFacing.value = f;
      if (!rg.label) return;
      wv.applyMatrix4(camera.projectionMatrix);
      const x = (wv.x * 0.5 + 0.5) * width;
      const y = (-wv.y * 0.5 + 0.5) * height;
      rg.label.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      rg.label.style.opacity = f.toFixed(2);
    });
  }

  function update(dt) {
    uniforms.uTime.value += dt;
    rings.forEach((rg) => { rg.mat.uniforms.uTime.value += dt; });
    if (!dragging) {
      globe.rotation.y += dt * (0.05 + spinVel);
      spinVel *= Math.exp(-dt * 1.6);
    }
    const k = Math.min(1, dt * 2.5);
    tilt.rotation.x += (tiltTarget - tilt.rotation.x) * k;
    if (!dragging) tiltTarget += (0.42 - tiltTarget) * Math.min(1, dt * 0.4);
    parallax.rotation.x += (target.x - parallax.rotation.x) * k;
    parallax.rotation.y += (target.y - parallax.rotation.y) * k;
    updatePackets(dt);
    updateScan(dt);
  }

  function render() {
    if (!width || !height) return;
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    updateLabels();
    updateClock();
    renderer.render(scene, camera);
  }

  // Image fixe (« réduire les animations ») : paquets figés, pas de balayage
  function renderStatic() {
    packets.forEach((p, i) => { p.t = 0.25 + ((i * 0.37) % 0.6); });
    updatePackets(0);
    uniforms.uScan.value = -5;
    if (hud.scan) hud.scan.textContent = 'OK';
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
