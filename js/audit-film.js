/*
 * Film de l'audit, piloté par le défilement de la page.
 * Une seule matière rouge traverse les scènes : un point, puis 15 colonnes (une par
 * vulnérabilité critique : 11 sur la première machine, 4 sur la seconde), puis tout l'écran, puis le sceau du rapport de 33 pages.
 * render(t) est déterministe : même position de défilement, même image.
 * Three.js r188 (licence MIT, voir vendor/three.LICENSE.txt).
 */
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, BufferGeometry, BufferAttribute, Points,
  ShaderMaterial, BoxGeometry, PlaneGeometry, Mesh, MeshBasicMaterial, CanvasTexture,
  EdgesGeometry, LineSegments, LineBasicMaterial, Color, SRGBColorSpace, DoubleSide
} from '../vendor/three.module.min.js';

const INK = '#06090f', PAPER = '#f0ece3', ACID = '#c8ff00', RED = '#e5394f', RED_DARK = '#8e1526', RED_MID = '#b41d31';
const COLS = 52, ROWS = 32, PAGES = 33, TOP = 10;

// Les deux machines : l'emprise au sol de chacune, puis ses vulnérabilités critiques.
// Les emplacements sont libres ; le nombre de colonnes par machine vient du rapport.
const HOSTS = [
  { name: 'Metasploitable 2', x: -9.5, z: 0, w: 23, d: 21 },
  { name: 'Windows XP', x: 13.5, z: 0, w: 13, d: 21 }
];
const SPOTS = [
  [-19, -7], [-17, 3], [-14, -3], [-13, 7], [-11, -8], [-9, 1], [-6, -5], [-6, 7], [-3, 2], [-2, -8], [0, 6],
  [9, -6], [12, 4], [15, -2], [18, 6]
];
const HERO = 12; // colonne dans laquelle la caméra plonge : Windows XP, MS08-067

const clamp = (x) => Math.min(1, Math.max(0, x));
const lin = (t, a, b) => clamp((t - a) / (b - a));
const ease = (t, a, b) => { const x = lin(t, a, b); return x * x * x * (x * (x * 6 - 15) + 10); };
const mix = (a, b, k) => a + (b - a) * k;
const logMix = (a, b, k) => Math.exp(mix(Math.log(a), Math.log(b), k));
const rise = (x) => { const k = clamp(x); return k === 0 ? 0 : 1 - Math.pow(1 - k, 4) * Math.cos(5.2 * k); };

function gauge() {
  // Faces des colonnes : dix graduations. « Critique » est le dernier palier de l'échelle CVSS (9 à 10)
  const c = document.createElement('canvas'); c.width = 64; c.height = 640;
  const k = c.getContext('2d');
  k.fillStyle = RED_MID; k.fillRect(0, 0, 64, 640);
  k.fillStyle = 'rgba(6,9,15,.55)';
  for (let i = 1; i < 10; i++) k.fillRect(0, i * 64 - 1.5, i === 5 ? 64 : 30, 3);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function hostName(text) {
  const c = document.createElement('canvas'); c.width = 896; c.height = 140;
  const k = c.getContext('2d'), t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  const paint = () => {
    k.clearRect(0, 0, 896, 140); k.fillStyle = PAPER; k.font = '500 104px "IBM Plex Serif", Georgia, serif';
    k.fillText(text, 0, 104); t.needsUpdate = true;
  };
  paint();
  if (document.fonts && document.fonts.load) document.fonts.load('500 104px "IBM Plex Serif"').then(paint, () => { });
  return t;
}

function cover() {
  // Première page du rapport. Le carré rouge est le sceau d'où la caméra recule.
  const c = document.createElement('canvas'); c.width = 1050; c.height = 1485;
  const k = c.getContext('2d');
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  const paint = () => {
    k.fillStyle = '#fbf9f4'; k.fillRect(0, 0, 1050, 1485);
    k.fillStyle = INK;
    k.font = '500 150px "IBM Plex Serif", Georgia, serif';
    k.fillText('Rapport', 84, 220); k.fillText("d'audit", 84, 370);
    k.fillRect(84, 440, 882, 4);
    k.font = '500 34px "IBM Plex Mono", monospace';
    k.fillText('Test d\'intrusion, boîte grise', 84, 510);
    k.fillText('SAE 3.04, en binôme', 84, 560);
    k.fillText('33 pages', 84, 1400);
    k.fillStyle = RED; k.fillRect(84, 700, 420, 420);
    t.needsUpdate = true;
  };
  paint();
  // Les polices peuvent arriver après la scène : la page est alors réimprimée
  if (document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load('500 150px "IBM Plex Serif"'), document.fonts.load('500 34px "IBM Plex Mono"')
    ]).then(paint, () => { });
  }
  return t;
}

export async function start({ section, stage, canvas, onUpdate }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const cam = new PerspectiveCamera(32, 1, 0.02, 300);

  /* ── Scène 1 : le réseau et les vulnérabilités ── */
  const net = new Scene(); net.background = new Color(INK);
  const pos = new Float32Array(COLS * ROWS * 3);
  for (let i = 0, n = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
    pos[n++] = i - (COLS - 1) / 2; pos[n++] = 0; pos[n++] = j - (ROWS - 1) / 2;
  }
  const field = new BufferGeometry(); field.setAttribute('position', new BufferAttribute(pos, 3));
  const fieldMat = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScan: { value: -40 }, uPx: { value: 1 }, uIn: { value: 0 } },
    vertexShader: `uniform float uScan; uniform float uPx; uniform float uIn; varying float vA; varying float vHot;
      void main() {
        float d = uScan - position.x;
        vHot = d > 0.0 ? exp(-d * 0.7) : 0.0;
        float seen = smoothstep(uIn * 34.0, uIn * 34.0 - 4.0, length(position.xz));
        vA = seen * mix(0.32, 0.62, step(0.0, d)) ;
        vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, vHot * 0.55, 0.0), 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uPx * (120.0 + 130.0 * vHot) / -mv.z, 1.5, 18.0 * uPx);
      }`,
    fragmentShader: `varying float vA; varying float vHot;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        if (dot(p, p) > 0.25) discard;
        gl_FragColor = vec4(mix(vec3(0.94, 0.925, 0.89), vec3(0.784, 1.0, 0.0), clamp(vHot * 1.4, 0.0, 1.0)), max(vA, vHot));
      }`
  });
  net.add(new Points(field, fieldMat));

  const scan = new Group();
  const beam = new Mesh(new BoxGeometry(0.09, 0.09, ROWS + 2), new MeshBasicMaterial({ color: ACID }));
  const veil = new Mesh(new PlaneGeometry(ROWS + 2, 5), new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main() { gl_FragColor = vec4(0.784, 1.0, 0.0, 0.2 * pow(1.0 - vUv.y, 2.2)); }'
  }));
  veil.rotation.y = Math.PI / 2; veil.position.y = 2.5;
  scan.add(beam, veil); net.add(scan);

  const side = new MeshBasicMaterial({ map: gauge() });
  const dark = new MeshBasicMaterial({ color: RED_DARK });
  const lid = new MeshBasicMaterial({ color: RED });
  const colGeo = new BoxGeometry(0.9, 1, 0.9); colGeo.translate(0, 0.5, 0);
  // ordre des faces : +x, -x, +y, -y, +z, -z
  const pillars = SPOTS.map(([x, z]) => {
    const m = new Mesh(colGeo, [dark, side, lid, dark, side, dark]);
    m.position.set(x, 0, z); m.visible = false; net.add(m);
    return m;
  });
  // Emprise de chaque machine, avec son nom au sol
  const hostLine = new LineBasicMaterial({ color: PAPER, transparent: true, opacity: 0 }), hostTags = [];
  HOSTS.forEach((o) => {
    const y = 0.02, a = o.x - o.w / 2, b = o.x + o.w / 2, c = o.z - o.d / 2, d = o.z + o.d / 2;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([a, y, c, b, y, c, b, y, c, b, y, d, b, y, d, a, y, d, a, y, d, a, y, c]), 3));
    net.add(new LineSegments(g, hostLine));
    const tag = new Mesh(new PlaneGeometry(11, 1.72), new MeshBasicMaterial({ map: hostName(o.name), transparent: true, depthWrite: false }));
    tag.rotation.x = -Math.PI / 2; tag.position.set(a + 5.5, y, d + 1.3); net.add(tag); hostTags.push(tag.material);
  });
  // Le point de départ
  const seed = new Mesh(new BoxGeometry(0.9, 0.05, 0.9), lid);
  seed.position.set(SPOTS[HERO][0], 0.03, SPOTS[HERO][1]); net.add(seed);

  /* ── Scène 2 : le rapport ── */
  const desk = new Scene(); desk.background = new Color(PAPER);
  const W = 7, H = 9.9, TH = 0.05;
  const sheetGeo = new BoxGeometry(W, TH, H);
  const white = new MeshBasicMaterial({ color: '#fbf9f4' });
  const edge = new MeshBasicMaterial({ color: '#d9d3c5' });
  const front = new MeshBasicMaterial({ map: cover() });
  const lines = new EdgesGeometry(sheetGeo), lineMat = new LineBasicMaterial({ color: INK });
  const stack = new Group(); desk.add(stack);
  const sheets = [];
  for (let i = 0; i < PAGES; i++) {
    const g = new Group();
    g.add(new Mesh(sheetGeo, [edge, edge, i ? white : front, white, edge, edge]), new LineSegments(lines, lineMat));
    g.rotation.y = i ? Math.sin(i * 12.9898) * 0.012 : 0;
    stack.add(g); sheets.push(g);
  }
  // Centre du sceau dans le repère de la première page
  const SEAL = { x: ((84 + 210) / 1050 - 0.5) * W, z: ((700 + 210) / 1485 - 0.5) * H };

  let w = 0, h = 0, wide = true;
  function resize() {
    w = stage.clientWidth; h = stage.clientHeight;
    if (!w || !h) return;
    const px = Math.min(window.devicePixelRatio || 1, w < 700 ? 1.75 : 2);
    renderer.setPixelRatio(px); renderer.setSize(w, h, false);
    fieldMat.uniforms.uPx.value = px * h / 800;
    wide = w / h > 1.05;
    cam.aspect = w / h;
  }

  function look(tx, ty, tz, r, polar, az, shift) {
    cam.position.set(
      tx + r * Math.sin(polar) * Math.sin(az), ty + r * Math.cos(polar), tz + r * Math.sin(polar) * Math.cos(az)
    );
    cam.lookAt(tx, ty, tz);
    // Décale l'image pour laisser la place au texte : à droite sur grand écran, en haut sur mobile
    cam.setViewOffset(w, h, wide ? -w * 0.17 * shift : 0, wide ? 0 : h * 0.13 * shift, w, h);
  }

  function render(t) {
    const state = { count: 0, pages: 0 };
    if (t < 0.7) {
      const intro = ease(t, 0, 0.1), tilt = ease(t, 0.12, 0.33), dive = ease(t, 0.5, 0.632), aim = ease(t, 0.49, 0.57);
      const scanX = mix(-30, 30, lin(t, 0.17, 0.48));
      hostLine.opacity = 0.55 * intro; hostTags.forEach((m) => { m.opacity = tilt * (1 - dive); });
      fieldMat.uniforms.uIn.value = mix(0.32, 1.1, intro);
      fieldMat.uniforms.uScan.value = scanX;
      scan.visible = t > 0.165 && t < 0.485; scan.position.x = scanX;
      pillars.forEach((m, i) => {
        const k = rise((scanX - SPOTS[i][0]) / 7);
        if (scanX >= SPOTS[i][0]) state.count++;
        m.visible = k > 0.002; m.scale.y = Math.max(0.001, TOP * k);
      });
      seed.visible = !pillars[HERO].visible;
      const far = wide ? 1 : mix(1.55, 1.95, tilt), [hx, hz] = SPOTS[HERO];
      const base = mix(24, 47, intro);
      look(
        mix(mix(hx, 0, intro), hx, aim), mix(mix(0, wide ? -0.6 : 2.6, tilt), TOP, aim), mix(mix(hz, 0, intro), hz, aim),
        logMix(mix(base, wide ? 72 : 60, tilt) * far, 0.3, dive),
        mix(mix(0.0012, 1.0, tilt), 0.0012, aim),
        mix(0, -0.62, tilt) + lin(t, 0.33, 0.6) * 0.42,
        mix(mix(1, 1.2, tilt), 0, aim)
      );
      cam.updateProjectionMatrix();
      renderer.render(net, cam);
    } else {
      const back = ease(t, 0.742, 0.875);
      const open = ease(t, 0.8, 0.925), shut = ease(t, 0.945, 0.995);
      const gap = 0.21 * open * (1 - shut);
      sheets.forEach((g, i) => { g.position.y = -i * (TH + 0.004 + gap); });
      state.pages = Math.max(1, Math.round(PAGES * open));
      const depth = (PAGES - 1) * gap;
      look(
        mix(SEAL.x, 0, back), mix(TH / 2, -depth * 0.46, back), mix(SEAL.z, 0, back),
        logMix(1.7, wide ? 25 : 47, back), mix(0.0012, 0.98, back), mix(0, 0.62, back) + 0.12 * lin(t, 0.88, 1), back
      );
      cam.updateProjectionMatrix();
      renderer.render(desk, cam);
    }
    return state;
  }

  /* ── Lecture : le défilement donne la cible, l'image la rejoint en douceur ── */
  let raf = 0, visible = false, active = true, t = 0, last = 0, drawn = -1;
  function target() {
    const r = section.getBoundingClientRect(), top = parseFloat(getComputedStyle(stage).top) || 0;
    return clamp((top - r.top) / Math.max(1, r.height - stage.offsetHeight));
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    const goal = target();
    t = Math.abs(goal - t) < 0.0002 ? goal : mix(t, goal, 1 - Math.exp(-dt * 9));
    if (t !== drawn) { drawn = t; onUpdate(t, render(t)); }
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    const run = visible && active && !document.hidden;
    if (run && !raf) { last = performance.now(); t = target(); drawn = -1; raf = requestAnimationFrame(frame); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  resize(); render(0.47); render(0.9); // prépare les deux scènes, pour éviter un à-coup pendant le défilement
  t = target(); onUpdate(t, render(t));
  new ResizeObserver(() => { resize(); drawn = -1; if (!raf && active) onUpdate(t, render(t)); }).observe(stage);
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; sync(); }, { rootMargin: '100px' }).observe(section);
  document.addEventListener('visibilitychange', sync);
  return {
    setActive(on) { active = on; if (on) resize(); sync(); },
    onLost(fn) { canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); active = false; sync(); fn(); }); }
  };
}
