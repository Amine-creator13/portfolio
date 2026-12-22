/*
 * Simulateur du pare-feu (constat n° 02) : un paquet se présente devant les règles, dans l'ordre.
 * Une règle qui ne le concerne pas s'abaisse et le laisse avancer. La première qui correspond décide :
 * elle vire au rouge (Block) ou au vert (Pass). Les règles viennent de script.js, qui affiche aussi
 * le verdict en texte : la scène n'est qu'une illustration.
 * Animations coupées : seule l'image finale est dessinée.
 * Three.js r188 (licence MIT, voir vendor/three.LICENSE.txt).
 */
import {
  WebGLRenderer, Scene, OrthographicCamera, Group, BufferGeometry, BufferAttribute, Points, ShaderMaterial,
  BoxGeometry, PlaneGeometry, Mesh, MeshBasicMaterial, CanvasTexture, EdgesGeometry, LineSegments,
  LineBasicMaterial, Color, SRGBColorSpace, DoubleSide
} from '../vendor/three.module.min.js';

const INK = '#06090f', PAPER = '#f0ece3', ACID = '#c8ff00', RED = '#d7263d';
const SPEED = 5.4, HOLD = 0.42, FALL = 1.5, FLY = 0.95; // u/s, s, distance de déclenchement, hauteur du paquet
const GATE_W = 2.5, GATE_H = 2.1, REACH = 2.9;
const YAW = 0.62, ELEV = 0.42; // vue axonométrique : toutes les règles ont la même taille à l'écran

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };

function label(text, w, h, size, color) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const k = c.getContext('2d'), t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  t.userData = {
    draw(s) {
      k.clearRect(0, 0, w, h);
      k.fillStyle = color; k.textAlign = 'center'; k.textBaseline = 'middle';
      k.font = `500 ${size}px "IBM Plex Serif", Georgia, serif`;
      k.fillText(s, w / 2, h / 2 + size * 0.04);
      t.needsUpdate = true;
    }
  };
  t.userData.draw(text);
  return t;
}

export async function start({ stage, canvas, reducedMotion }) {
  if (document.fonts && document.fonts.load) {
    await document.fonts.load('500 60px "IBM Plex Serif"').catch(() => { });
  }
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  const scene = new Scene(); scene.background = new Color(INK);
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);

  // Sol : la même trame de points que le film de l'audit
  const pts = [];
  for (let x = -14; x <= 14; x += 0.7) for (let z = -5.6; z <= 5.6; z += 0.7) pts.push(x, 0, z);
  const floor = new BufferGeometry(); floor.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3));
  const floorMat = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uPx: { value: 1 } },
    vertexShader: `uniform float uPx; varying float vA;
      void main() {
        vA = 0.34 * smoothstep(14.0, 5.0, length(position.xz * vec2(1.0, 1.9)));
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv; gl_PointSize = uPx * 2.6;
      }`,
    fragmentShader: `varying float vA;
      void main() { vec2 p = gl_PointCoord - 0.5; if (dot(p, p) > 0.25) discard; gl_FragColor = vec4(0.94, 0.925, 0.89, vA); }`
  });
  scene.add(new Points(floor, floorMat));

  // Départ et arrivée : le nom de la zone, face au lecteur
  const pad = () => {
    const tex = label('', 640, 200, 118, PAPER);
    const m = new Mesh(new PlaneGeometry(3.2, 1), new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.renderOrder = 2; scene.add(m);
    return { m, tex };
  };
  const from = pad(), to = pad();

  // Règles : cinq au plus, articulées à leur base
  const plane = new PlaneGeometry(GATE_W, GATE_H); plane.rotateY(-Math.PI / 2); plane.translate(0, GATE_H / 2, 0);
  const rim = new EdgesGeometry(new BoxGeometry(0.02, GATE_H, GATE_W)); rim.translate(0, GATE_H / 2, 0);
  const numGeo = new PlaneGeometry(0.95, 0.95); numGeo.rotateY(-Math.PI / 2); numGeo.translate(-0.03, 1.5, -0.82);
  const cPaper = new Color(PAPER), cRed = new Color(RED), cAcid = new Color(ACID);
  const gates = [0, 1, 2, 3, 4].map((i) => {
    const g = new Group();
    const face = new MeshBasicMaterial({ color: PAPER, transparent: true, opacity: 0.1, side: DoubleSide, depthWrite: false });
    const line = new LineBasicMaterial({ color: PAPER, transparent: true });
    const num = new MeshBasicMaterial({ map: label(String(i + 1), 160, 160, 132, '#ffffff'), transparent: true, side: DoubleSide, depthWrite: false });
    const tag = new Mesh(numGeo, num); tag.renderOrder = 1;
    g.add(new Mesh(plane, face), new LineSegments(rim, line), tag);
    scene.add(g);
    return { g, face, line, num };
  });

  // Paquet et sa trace
  const cube = new BoxGeometry(0.46, 0.46, 0.46);
  const packet = new Group();
  packet.add(new Mesh(cube, new MeshBasicMaterial({ color: ACID })), new LineSegments(new EdgesGeometry(cube), new LineBasicMaterial({ color: INK })));
  const trailGeo = new BoxGeometry(1, 0.05, 0.05); trailGeo.translate(0.5, 0, 0);
  const trail = new Mesh(trailGeo, new MeshBasicMaterial({ color: ACID, transparent: true, opacity: 0.55 }));
  scene.add(packet, trail);

  let gap = 1.75, n = 5, hit = 0, pass = false, x0 = 0, x1 = 0, xHit = 0, total = 0, clock = 1e9;
  const gateX = (i) => (i - (n - 1) / 2) * gap;

  function frame(t) {
    // Position du paquet : avance, marque l'arrêt devant la règle qui décide, puis repart ou reste bloqué
    const stop = xHit - 0.4, tStop = (stop - x0) / SPEED;
    let x = x0 + SPEED * t, squash = 0;
    const verdict = smooth((t - tStop) / 0.18);
    if (t > tStop) {
      if (pass) x = stop + SPEED * Math.max(0, t - tStop - HOLD);
      else { const k = t - tStop; x = stop - 0.55 * Math.sin(Math.min(Math.PI / 2, k * 5)) * clamp(k * 4); squash = Math.exp(-k * 9) * Math.sin(Math.min(Math.PI, k * 16)); }
    }
    x = Math.min(x, x1);
    packet.position.set(x, FLY, 0);
    packet.scale.set(1 - 0.45 * squash, 1 + 0.3 * squash, 1 + 0.3 * squash);
    trail.position.set(x0, FLY, 0); trail.scale.x = Math.max(0.001, x - x0);

    gates.forEach((o, i) => {
      o.g.visible = i < n;
      if (i >= n) return;
      const gx = gateX(i);
      o.g.position.x = gx;
      // Avant la règle qui décide : s'abaisse à l'approche. Après un « Pass », les suivantes ne sont pas lues.
      let down = 0;
      if (i < hit) down = smooth((x - (gx - FALL)) / (FALL - 0.35));
      else if (i > hit && pass) down = smooth((t - tStop - 0.08 * (i - hit)) / 0.32);
      o.g.rotation.z = -down * (Math.PI / 2 - 0.02);
      const on = i === hit ? verdict : 0;
      const tint = pass ? cAcid : cRed;
      o.face.color.copy(cPaper).lerp(tint, on);
      o.face.opacity = (0.1 + (pass ? 0.3 : 0.8) * on) * (1 - 0.6 * down);
      o.line.color.copy(cPaper).lerp(tint, on);
      o.line.opacity = 1 - 0.62 * down;
      o.num.opacity = 1 - 0.7 * down;
    });
    renderer.render(scene, cam);
  }

  function layout() {
    gap = stage.clientWidth < 560 ? 1.4 : 1.75;
    const half = ((n - 1) / 2) * gap + REACH;
    x0 = -half; x1 = half; xHit = gateX(hit);
    from.m.position.set(x0 + 0.2, 0.12, 0); to.m.position.set(x1 + 0.35, 0.12, 0);
    total = pass ? (x1 - x0) / SPEED + HOLD + 0.1 : (xHit - x0) / SPEED + 0.9;
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const px = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(px); renderer.setSize(w, h, false);
    floorMat.uniforms.uPx.value = px;
    // Cadre assez large pour les deux zones, assez haut pour les règles
    const halfH = Math.max(2.5, (x1 * Math.cos(YAW) + 2.05) * h / w), halfW = halfH * w / h;
    cam.left = -halfW; cam.right = halfW; cam.top = halfH; cam.bottom = -halfH;
    cam.position.set(-30 * Math.sin(YAW) * Math.cos(ELEV), 30 * Math.sin(ELEV) + 0.75, 30 * Math.cos(YAW) * Math.cos(ELEV));
    cam.lookAt(0, 0.75, 0);
    cam.updateProjectionMatrix();
    from.m.quaternion.copy(cam.quaternion); to.m.quaternion.copy(cam.quaternion);
  }

  let raf = 0, last = 0, visible = true;
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    clock += dt; frame(clock);
    raf = clock < total && visible && !document.hidden ? requestAnimationFrame(tick) : 0;
    if (!raf && clock >= total) frame(1e3);
  }
  function resume() {
    if (raf || clock >= total || !visible || document.hidden) return;
    last = performance.now(); raf = requestAnimationFrame(tick);
  }
  new ResizeObserver(() => { resize(); if (!raf) frame(Math.min(clock, 1e3)); }).observe(stage);
  new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; resume(); }, { threshold: 0.35 }).observe(stage);
  document.addEventListener('visibilitychange', resume);

  return {
    // rules : nombre de règles ; index : celle qui décide ; ok : Pass ou Block
    play({ rules, index, ok, source, dest }) {
      n = rules; hit = index; pass = ok;
      from.tex.userData.draw(source); to.tex.userData.draw(dest);
      layout(); resize();
      cancelAnimationFrame(raf); raf = 0;
      if (reducedMotion.matches) { clock = 1e9; frame(1e3); return; }
      clock = 0; frame(0); resume();
    },
    onLost(fn) { canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; fn(); }); }
  };
}
