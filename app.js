// The 3D views of the page.
// Units are millimetres: x to the right, y to the back, z up. The rig stands on z = 0.
import * as THREE from './three.module.min.js';

const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = id => document.getElementById(id);
const RIG_BYTES = 2540525; // size of rig.json, for the loading text

// ---------------------------------------------------------------- views
// A look says where the camera stands, which box it has to show and which parts are visible.
// az and el are degrees; cut = 1 slices the front half away at y = 0; bare = 1 leaves out the soft shadows on the table.
const FEED = ['feeder', 'hopper', 'tube', 'screw'];
const FIRE = ['furnace', 'lining', 'grate', 'ash', 'wheel', 'fguard'];
const BOIL = ['pot', 'fittings', 'relief'];
const ENGINE = ['engine', 'crank', 'conrod', 'piston', 'valve', 'genpulley'];
const CONTROL = ['control', 'screenlit', 'estop', 'lamp', 'shield'];
// The outermost points of the whole machine: wheels, table corners, chimney top, control box, funnel.
const WHOLE = [[-930, -390, 0], [930, -390, 0], [-930, 390, 0], [960, 390, 0], [-905, -365, 655], [966, -330, 900], [-905, 365, 655], [966, 330, 900], [-240, 260, 1925], [890, 200, 1050], [-750, -100, 1120]];

const HERO = { az: 30, el: 15, fov: 24, points: WHOLE, pad: 1.1 };

const STEPS = [
  { az: 14, el: 12, fov: 16, box: [[-800, 0, 700], [-170, 150, 1150]], cut: 1, show: [...FEED, ...FIRE, 'trolley'], colour: FEED, fx: ['pile', 'feed'] },
  { az: 12, el: 10, fov: 16, box: [[-440, 0, 700], [130, 150, 1190]], cut: 1, show: [...FEED, ...FIRE, 'pot', 'trolley'], colour: FIRE, fx: ['fire', 'air', 'feed'] },
  { az: 8, el: 9, fov: 15, box: [[-440, 0, 800], [-40, 100, 1550]], cut: 1, show: [...FIRE, 'pot', 'fittings', 'trolley'], colour: ['pot', 'fittings'], fx: ['fire', 'boil', 'puff'] },
  { az: 24, el: 14, fov: 20, box: [[-380, -240, 690], [420, 60, 1545]], hide: ['screen', 'relief', 'gas', 'chimney', 'water', 'jug', 'safety', 'tubs', 'ashbin', 'stowed', ...CONTROL, ...FEED], bare: 1, colour: ['fittings', 'steamline', ...ENGINE], fx: ['steam'] },
  { az: -18, el: 27, fov: 20, box: [[190, -250, 690], [770, -40, 990]], hide: ['eguard', 'steamline', 'relief', 'safety', 'tubs', 'ashbin', 'stowed', ...FEED], colour: [...ENGINE, 'lamp', 'screenlit'], fx: ['power'] },
  { az: -26, el: 24, fov: 20, box: [[80, -200, 190], [560, 340, 850]], show: [...ENGINE, 'water', 'jug', 'trolley'], bare: 1, colour: ['water', 'jug'], fx: ['back', 'cool'] },
  { az: 16, el: 8, fov: 20, box: [[-560, 0, 700], [90, 330, 2230]], cut: 1, show: [...FIRE, 'pot', 'fittings', 'chimney', 'screen', 'trolley'], colour: ['chimney', 'ash'], fx: ['fire', 'smoke', 'ashes'] },
  { az: 14, el: 15, fov: 20, box: [[560, -330, 650], [920, 290, 1040]], hide: ['tubs', 'ashbin', 'stowed', 'safety', ...FEED], colour: CONTROL, fx: [] },
];

const PARTS = {
  all: { ...HERO, pad: 1.15 },
  feeder: { az: -16, el: 18, fov: 20, box: [[-830, -130, 650], [-330, 130, 1250]], colour: FEED },
  furnace: { az: 22, el: 20, fov: 20, box: [[-470, -240, 650], [140, 300, 1200]], colour: [...FIRE, 'screen'] },
  boiler: { az: 18, el: 28, fov: 20, box: [[-560, -120, 1130], [20, 140, 1500]], colour: BOIL },
  engine: { az: 24, el: 20, fov: 20, box: [[110, -270, 650], [440, 0, 940]], colour: [...ENGINE, 'eguard', 'steamline'], run: 1 },
  water: { az: 22, el: 26, fov: 20, box: [[60, -60, 190], [570, 380, 960]], colour: ['water', 'jug'], hide: ['eguard'], fx: ['cool'] },
  chimney: { az: 34, el: 12, fov: 20, box: [[-340, 150, 1000], [270, 400, 1930]], colour: ['chimney', 'gas'] },
  teg: { az: 50, el: 16, fov: 20, box: [[-110, -130, 840], [60, 180, 1090]], colour: ['teg', 'fan'], hide: ['steamline'], run: 1 },
  control: { az: 14, el: 17, fov: 20, box: [[545, -340, 640], [930, 300, 1040]], colour: CONTROL },
  safety: { az: 20, el: 13, fov: 22, box: [[-900, -330, 130], [980, 330, 600]], colour: ['safety', 'tubs', 'ashbin', 'stowed'] },
};
const WITH_PERSON = { points: [...WHOLE, [1520, 320, 0], [1520, 320, 1760]] };

// Which parts arrive in each of the ten building steps.
const BUILD = [
  ['trolley'], ['furnace', 'lining', 'grate', 'ash', 'wheel'], ['chimney', 'gas', 'screen'], FEED, ['fguard', 'teg', 'fan'], BOIL,
  [...ENGINE, 'eguard', 'steamline'], ['water', 'jug'], CONTROL, ['safety', 'tubs', 'ashbin', 'stowed'],
];

// ---------------------------------------------------------------- the model file
async function fetchRig(progress) {
  const reader = (await fetch('rig.json')).body.getReader(), chunks = [];
  for (let got = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    progress(Math.min(99, Math.round((got += value.length) / RIG_BYTES * 100)));
  }
  return JSON.parse(await new Blob(chunks).text());
}

async function unpack(text) {
  const bytes = Uint8Array.from(atob(text), c => c.charCodeAt(0));
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

// One record = one group of triangles. Numbers are stored as small differences from the number before.
function readGeometry(rec, bytes) {
  const n = rec.vertices, m = rec.indices;
  let at = 0;
  const take = k => bytes.subarray(at, at += k);
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4);
  for (let a = 0; a < 3; a++) {
    const lo = take(n), hi = take(n);
    for (let i = 0, v = 0; i < n; i++) {
      const z = lo[i] | hi[i] << 8;
      v = (v + ((z >>> 1) ^ -(z & 1))) << 16 >> 16;
      pos[i * 3 + a] = v / 32 + (a === 2 ? 960 : 0);
    }
  }
  for (let a = 0; a < 3; a++) {
    const d = take(n);
    for (let i = 0, v = 0; i < n; i++) nor[i * 4 + a] = v = (v + d[i]) & 255;
  }
  const rgb = rec.colours.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  const pick = take(n), shade = take(n);
  for (let i = 0, v = 0; i < n; i++) {
    const c = rgb[pick[i]];
    v = (v + shade[i]) & 255;
    col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = v;
  }
  const b0 = take(m), b1 = take(m), b2 = take(m), idx = new Uint32Array(m);
  for (let i = 0, high = 0; i < m; i++) {
    const back = b0[i] | b1[i] << 8 | b2[i] << 16;
    idx[i] = high - back;
    if (!back) high++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// ---------------------------------------------------------------- materials
// Vertex colour carries the paint, its fourth number the baked soft shadow.
// uPale turns a part into a white model, uShow lets it fade, uCut slices it.
const SURFACE = {
  metal: { metalness: .82, roughness: .38 },
  matt: { metalness: 0, roughness: .52 },
  rough: { metalness: 0, roughness: .92 },
  clear: { metalness: 0, roughness: .12, transparent: true, opacity: .26, depthWrite: false },
  led: {},
};
const CAP = { metal: '#2b425c', matt: '#2b425c', rough: '#eeb97f' };

function patch(material, uniforms, key, colour) {
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRig;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRig = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRig;\nuniform float uPale, uShow, uCut;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vRig.y < uCut) discard;
        if (uShow < 1. && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) >= uShow) discard;`)
      .replace('#include <color_fragment>', colour)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .9, uPale);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - uPale;');
  };
  material.customProgramCacheKey = () => key;
  return material;
}

const PAINT = `
  float soft = mix(.12, 1., vColor.a);
  diffuseColor.rgb = mix(pow(vColor.rgb, vec3(2.2)), vec3(.80, .82, .84), uPale) * soft;`;

function surface(kind, u) {
  const base = kind === 'led' ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) : new THREE.MeshStandardMaterial({ vertexColors: true, ...SURFACE[kind] });
  return patch(base, u, 'rig-' + kind, kind === 'led' ? 'diffuseColor.rgb = mix(pow(vColor.rgb, vec3(2.2)), vec3(.75), uPale);' : PAINT);
}
// The inside of a sliced solid is seen as a flat colour, so the cut looks filled.
function cutFace(kind, u) {
  const m = new THREE.MeshBasicMaterial({ color: CAP[kind], side: THREE.BackSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -120 });
  return patch(m, u, 'cut-' + kind, 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.60, .66, .70), uPale);');
}

// ---------------------------------------------------------------- the scene
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(20, 1, 100, 20000);
cam.up.set(0, 0, 1);
const sun = new THREE.DirectionalLight('#fff6e8', 2.3), fill = new THREE.DirectionalLight('#dfe9ff', .6);
scene.add(sun, sun.target, fill, fill.target);
const nodes = {};
const shades = {};

function studio(renderer) {
  const s = new THREE.Scene(), cube = new THREE.BoxGeometry(1, 1, 1);
  const add = (x, y, z, w, d, h, light, side = THREE.FrontSide) => {
    const m = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(light), side }));
    m.position.set(x, y, z);
    m.scale.set(w, d, h);
    s.add(m);
  };
  add(0, 0, 3, 24, 24, 12, .62, THREE.BackSide); // walls
  add(0, 0, -2.9, 23.8, 23.8, .1, .36); // floor
  add(-3, -3, 8.6, 9, 7, .2, 11); // big lamp above
  add(6, 5, 8.6, 4, 4, .2, 7);
  add(-11.6, -2, 3, .2, 6, 5, 6); // window on the left
  add(11.6, -4, 2.5, .2, 3, 6, 3);
  add(2, 11.6, 3, 8, .2, 2.5, 2.5);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(s, .035).texture;
  pm.dispose();
  return env;
}

async function buildRig(records) {
  const rig = new THREE.Group();
  scene.add(rig);
  await Promise.all(records.map(async rec => {
    const bytes = await unpack(rec.data);
    if (rec.shade) {
      // a soft shadow painted on the floor, the table top or the shelf
      const rgba = new Uint8Array(rec.w * rec.h * 4);
      for (let i = 0; i < bytes.length; i++) {
        const edge = v => Math.min(1, Math.max(0, v * 5)), x = (i % rec.w) / (rec.w - 1), y = (i / rec.w | 0) / (rec.h - 1);
        const fade = rec.shade === 'floor' ? edge(Math.min(x, 1 - x)) * edge(Math.min(y, 1 - y)) * .7 : .8;
        rgba[i * 4 + 3] = (255 - bytes[i]) * fade;
      }
      const t = new THREE.DataTexture(rgba, rec.w, rec.h);
      t.magFilter = t.minFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      const [x0, y0, x1, y1] = rec.box;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
      p.position.set((x0 + x1) / 2, (y0 + y1) / 2, rec.z);
      p.renderOrder = 1;
      scene.add(p);
      shades[rec.shade] = p;
      return;
    }
    const node = nodes[rec.node] ||= { group: rig.add(new THREE.Group()).children.at(-1), solid: [], cut: [], u: { uPale: { value: 0 }, uShow: { value: 1 }, uCut: { value: -1e4 } } };
    const g = readGeometry(rec, bytes);
    const mesh = new THREE.Mesh(g, surface(rec.kind, node.u));
    if (rec.kind === 'clear') mesh.renderOrder = 6;
    node.solid.push(mesh);
    node.group.add(mesh);
    if (CAP[rec.kind]) {
      const face = new THREE.Mesh(g, cutFace(rec.kind, node.u));
      face.visible = false;
      node.cut.push(face);
      node.group.add(face);
    }
  }));
  for (const [name, n] of Object.entries(nodes)) n.whole = name === 'fittings' || name === 'screw'; // drawn whole in a cut view
}

// ---------------------------------------------------------------- moving parts
const turnAbout = (name, axis, x, y, z) => {
  const g = nodes[name]?.group;
  if (!g) return () => {};
  const m = new THREE.Matrix4(), back = new THREE.Matrix4().makeTranslation(-x, -y, -z);
  g.matrixAutoUpdate = false;
  return (angle, lift = 0) => {
    m['makeRotation' + axis](angle);
    g.matrix.makeTranslation(x, y, z + lift).multiply(m).multiply(back);
    g.matrixWorldNeedsUpdate = true;
  };
};
let machine;
function makeMachine() {
  const crank = turnAbout('crank', 'Y', 352, 0, 812), pulley = turnAbout('genpulley', 'Y', 284, 0, 799);
  const screw = turnAbout('screw', 'X', 0, 0, 887), wheel = turnAbout('wheel', 'Y', 110.5, 0, 815.5), fan = turnAbout('fan', 'X', 0, 62, 980);
  const R = 11, ROD = 44, POSE = Math.PI / 3, OFF = 103 * Math.PI / 180;
  const head = a => 352 - R * Math.cos(a) - Math.sqrt(ROD * ROD - (R * Math.sin(a)) ** 2); // where the piston rod ends
  const rod = nodes.conrod.group, m = new THREE.Matrix4(), t0 = new THREE.Matrix4();
  rod.matrixAutoUpdate = false;
  const tilt = a => Math.asin(R * Math.sin(a) / ROD);
  return (spin, lifts) => {
    const a = POSE + spin;
    crank(spin, lifts.crank);
    pulley(spin * 2.4, lifts.genpulley);
    m.makeRotationY(tilt(POSE) - tilt(a));
    rod.matrix.makeTranslation(head(a), 0, 812 + lifts.conrod).multiply(m).multiply(t0.makeTranslation(-head(POSE), 0, -812));
    rod.matrixWorldNeedsUpdate = true;
    nodes.piston.group.position.x = head(a) - head(POSE);
    nodes.valve.group.position.x = 3.5 * (Math.cos(POSE + OFF) - Math.cos(a + OFF));
    screw(-spin * .28, lifts.screw);
    wheel(spin * 3, lifts.wheel);
    fan(spin * 3, lifts.fan);
  };
}

// ---------------------------------------------------------------- things that flow
// Every effect has a group and a function that draws it for the time t and the strength k (0 to 1).
const fx = {};
let seed = 7;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const flat = (color, more = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, ...more });
const glass = (color, opacity) => flat(color, { transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
const effect = (name, draw, ...things) => {
  const g = new THREE.Group();
  g.add(...things);
  g.visible = false;
  scene.add(g);
  fx[name] = { g, draw };
};
const place = new THREE.Object3D();
function crowd(geometry, material, n, colours) {
  const m = new THREE.InstancedMesh(geometry, material, n);
  m.frustumCulled = false;
  if (colours) for (let i = 0; i < n; i++) m.setColorAt(i, colours[i % colours.length]);
  m.put = (i, x, y, z, s, turn = 0) => {
    place.position.set(x, y, z);
    place.scale.setScalar(Math.max(s, 1e-4));
    place.rotation.set(turn, turn * 1.7, turn * .6);
    place.updateMatrix();
    m.setMatrixAt(i, place.matrix);
    m.instanceMatrix.needsUpdate = true;
  };
  return m;
}

// A pipe line with bright bands that travel along it, and an arrow head at the end.
class Line extends THREE.Curve {
  constructor(points, bend) {
    super();
    const P = points.map(p => new THREE.Vector3(...p)), out = [P[0]];
    for (let i = 1; i < P.length - 1; i++) {
      const u = P[i - 1].clone().sub(P[i]), v = P[i + 1].clone().sub(P[i]), q = Math.min(bend, u.length() / 2.05, v.length() / 2.05);
      const s = P[i].clone().add(u.setLength(q)), e = P[i].clone().add(v.setLength(q));
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        out.push(s.clone().multiplyScalar((1 - t) ** 2).addScaledVector(P[i], 2 * t * (1 - t)).addScaledVector(e, t * t));
      }
    }
    out.push(P.at(-1));
    this.p = out;
    this.at = [0];
    for (let i = 1; i < out.length; i++) this.at.push(this.at[i - 1] + out[i].distanceTo(out[i - 1]));
    this.total = this.at.at(-1);
  }
  getPoint(t, o = new THREE.Vector3()) {
    const d = t * this.total;
    let i = 1;
    while (i < this.at.length - 1 && this.at[i] < d) i++;
    return o.copy(this.p[i - 1]).lerp(this.p[i], (d - this.at[i - 1]) / (this.at[i] - this.at[i - 1] || 1));
  }
  getPointAt(t, o) { return this.getPoint(t, o); }
  getLength() { return this.total; }
}
function flow(points, { color, end = color, band = '#ffffff', r = 8, bend = 26, speed = 220, every = 120, halo = '#ffffff', inside = false }) {
  const line = new Line(points, bend), n = Math.max(24, Math.round(line.total / 7));
  const u = { uGrow: { value: 0 }, uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uEnd: { value: new THREE.Color(end) }, uBand: { value: new THREE.Color(band) }, uLen: { value: line.total }, uEvery: { value: every } };
  const over = { transparent: true, depthTest: inside, depthWrite: inside, toneMapped: false };
  const mat = new THREE.ShaderMaterial({ uniforms: u, ...over,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uGrow, uTime, uLen, uEvery; uniform vec3 uColor, uEnd, uBand;
      void main(){ if (vUv.x > uGrow) discard; float w = fract((vUv.x * uLen - uTime) / uEvery); float b = smoothstep(.0, .06, w) * (1. - smoothstep(.30, .36, w));
      gl_FragColor = vec4(mix(mix(uColor, uEnd, smoothstep(.15, .7, vUv.x)), uBand, b * .72), 1.);
      #include <colorspace_fragment>
      }` });
  const tube = new THREE.Mesh(new THREE.TubeGeometry(line, n, r, 12), mat);
  const edgeU = { uGrow: u.uGrow };
  const edge = new THREE.Mesh(new THREE.TubeGeometry(line, n, r * 1.5, 12), new THREE.ShaderMaterial({ uniforms: { ...edgeU, uColor: { value: new THREE.Color(halo) } }, ...over, side: inside ? THREE.BackSide : THREE.FrontSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vUv; uniform float uGrow; uniform vec3 uColor; void main(){ if (vUv.x > uGrow) discard; gl_FragColor = vec4(uColor, .92);\n#include <colorspace_fragment>\n}' }));
  const tip = new THREE.Mesh(new THREE.ConeGeometry(r * 2.7, r * 4.6, 24), flat(end, over));
  const tipEdge = new THREE.Mesh(new THREE.ConeGeometry(r * 3.6, r * 5.8, 24), flat(halo, { ...over, opacity: .92, side: inside ? THREE.BackSide : THREE.FrontSide }));
  edge.renderOrder = tipEdge.renderOrder = 20;
  tube.renderOrder = 21;
  tip.renderOrder = 22;
  const g = new THREE.Group(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  g.add(edge, tipEdge, tube, tip);
  g.draw = (t, k) => {
    const grow = Math.min(1, k * 1.02);
    u.uGrow.value = grow;
    u.uTime.value = t * speed;
    line.getPoint(Math.max(0, grow - .012), a);
    line.getPoint(Math.max(.012, grow), b);
    for (const c of [tip, tipEdge]) {
      c.position.copy(b);
      c.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
      c.scale.setScalar(Math.min(1, k * 5));
    }
  };
  return g;
}

function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(.45, 'rgba(255,255,255,.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeEffects() {
  const BROWN = ['#6b4a33', '#7d5a40', '#4f3626', '#8a6446'].map(c => new THREE.Color(c));
  const rock = new THREE.DodecahedronGeometry(1, 0), mud = new THREE.MeshStandardMaterial({ roughness: 1 });
  const dot = softDot();

  { // dried sludge in the funnel, back half only
    const n = 330, m = crowd(rock, mud, n, BROWN);
    for (let i = 0; i < n; i++) {
      const z = 958 + rnd() * 92, hw = 24 + (z - 945) / 155 * 64;
      m.put(i, -645 + (rnd() * 2 - 1) * hw, 5 + rnd() * hw * .95, z, 6 + rnd() * 6, rnd() * 6);
    }
    effect('pile', () => {}, m);
  }
  { // lumps on their way along the screw, then onto the fire bars
    const n = 46, m = crowd(rock, mud, n, BROWN), lane = Array.from({ length: n }, () => [rnd() * 13, rnd() * 9, 5 + rnd() * 4.5, rnd() * 6]);
    effect('feed', (t, k) => {
      for (let i = 0; i < n; i++) {
        const d = ((i / n + t * .035) % 1) * 380, [y, z, s, r] = lane[i];
        const x = -660 + d, fall = Math.max(0, x + 334);
        m.put(i, x, 3 + y, 876 + z - Math.min(32, fall * fall * .06), s * k * Math.min(1, d / 20), r + d * .04);
      }
    }, m);
  }
  { // the fire: three layers per flame, only the back half so the cut view shows it whole
    const shape = (h, w) => new THREE.LatheGeometry(Array.from({ length: 25 }, (_, i) => new THREE.Vector2(w * Math.sin(Math.PI * (i / 24) ** .62) * (1 - i / 24 * .35) + .01, h * i / 24)), 24);
    const layers = [['#ea431a', 1, .62], ['#ff8a1f', .72, .8], ['#ffd34d', .42, .96]].map(([c, s, o]) => [s, glass(c, o)]);
    const flames = [];
    for (const [x, y, h, w] of [[0, 30, 215, 44], [-60, 22, 160, 34], [58, 26, 170, 36], [-22, 60, 185, 34], [30, 70, 150, 30], [-92, 40, 110, 26], [92, 44, 118, 26]]) {
      const f = new THREE.Group();
      layers.forEach(([s, mat], i) => {
        const m = new THREE.Mesh(shape(h * s, w * s), mat);
        m.rotation.x = Math.PI / 2;
        m.renderOrder = 8 + i;
        f.add(m);
      });
      f.position.set(-240 + x, y, 840);
      flames.push(f);
    }
    const n = 90, coal = crowd(rock, mud, n, BROWN), hot = crowd(rock, flat('#ff7a1f'), 34);
    for (let i = 0; i < n + 34; i++) {
      const a = rnd() * Math.PI, q = Math.sqrt(rnd()) * 112;
      (i < n ? coal : hot).put(i < n ? i : i - n, -240 + Math.cos(a) * q, 3 + Math.abs(Math.sin(a)) * q, 838 + rnd() * 14, 6 + rnd() * 7, rnd() * 6);
    }
    effect('fire', (t, k) => {
      flames.forEach((f, i) => {
        const s = (.9 + .13 * Math.sin(t * 7 + i * 1.9) + .08 * Math.sin(t * 12.7 + i * 4.1)) * k;
        f.scale.set(.6 * k + .4 * k * (1.05 - .1 * Math.sin(t * 7 + i * 1.9)), 1 * Math.max(k, .01), Math.max(.01, s));
        f.rotation.y = .05 * Math.sin(t * 3.1 + i);
      });
    }, coal, hot, ...flames);
  }
  { // air from the blower, up through the fire bars
    const C = { color: '#ffffff', band: '#15191c', halo: '#15191c', r: 7, every: 90, speed: 160 };
    const lines = [flow([[190, 88, 765], [40, 88, 765], [-130, 60, 765]], C), ...[-330, -240, -150].map(x => flow([[x, 50, 768], [x, 50, 822]], { ...C, r: 6 }))];
    effect('air', (t, k) => lines.forEach((l, i) => l.draw(t, i ? Math.max(0, k * 2 - 1) : Math.min(1, k * 2))), ...lines);
  }
  { // water in the opened pot, bubbles and steam above it
    const water = new THREE.Mesh(new THREE.CylinderGeometry(88.3, 88.3, 82, 48, 1, false, Math.PI / 2, Math.PI), glass('#2a90d6', .5));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(176.6, 82), glass('#2a90d6', .45));
    water.rotation.x = face.rotation.x = Math.PI / 2;
    water.position.set(-240, 0, 1207);
    face.position.set(-240, .4, 1207);
    water.renderOrder = 4;
    face.renderOrder = 5;
    const n = 60, B = crowd(new THREE.IcosahedronGeometry(1, 1), glass('#ffffff', .8), n), at = Array.from({ length: n }, () => [(rnd() * 2 - 1) * 78, rnd(), 1.6 + rnd() * 3.2, .5 + rnd() * .6]);
    B.renderOrder = 7;
    effect('boil', (t, k) => at.forEach(([x, p, s, v], i) => {
      const h = (p + t * v) % 1;
      B.put(i, -240 + x + 3 * Math.sin(t * 5 + i), 6 + (i % 7) * 4, 1170 + h * 76, s * (.5 + h * .7) * k);
    }), water, face, B);
  }
  const puffs = (n, color) => {
    const all = Array.from({ length: n }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, transparent: true, depthWrite: false, toneMapped: false }));
      s.renderOrder = 23;
      return s;
    });
    return all;
  };
  { // steam under the lid, leaving through the brass pipe
    const n = 26, P = puffs(n, '#ffffff'), at = P.map((_, i) => [rnd(), (rnd() * 2 - 1) * 70, i / n]);
    effect('puff', (t, k) => P.forEach((s, i) => {
      const [r, x, p] = at[i], h = (p + t * .33) % 1;
      const pull = Math.max(0, h * 2.2 - .6) / 1.6;
      s.position.set(-240 + x * (1 - Math.min(1, pull)), 30, 1250 + h * 58);
      s.scale.setScalar(30 + 26 * r);
      s.material.opacity = k * .75 * Math.sin(Math.PI * h);
    }), ...P);
  }
  { // steam from the boiler to the engine
    const l = flow([[-150, 0, 1350], [150, 0, 1350], [150, 0, 930], [150, -150, 930], [240, -150, 930], [240, -150, 846]], { color: '#c21e56', band: '#ffd9e4', r: 9, speed: 260 });
    effect('steam', (t, k) => l.draw(t, k), l);
  }
  { // electricity from the generator to the lamp
    const l = flow([[292, -92, 806], [372, -112, 950], [560, -140, 950], [640, -150, 700]], { color: '#15191c', band: '#ffffff', r: 5.5, bend: 90, speed: 300, every: 70 });
    const glow = puffs(2, '#58f08a');
    glow.forEach((s, i) => { s.position.set(640, -156, 668); s.scale.setScalar(i ? 46 : 120); });
    effect('power', (t, k) => {
      l.draw(t, Math.min(1, k * 1.3));
      const on = Math.max(0, k * 4 - 3);
      glow[0].material.opacity = on * (.5 + .08 * Math.sin(t * 9));
      glow[1].material.opacity = on * .95;
    }, l, ...glow);
  }
  { // used steam through the coil in the bowl: red when it goes in, blue when it comes out
    const way = [[240, -112, 800], [240, 60, 800]], turns = 3.6;
    for (let i = 0; i <= 60; i++) {
      const a = (-82 + i / 60 * turns * 360) * Math.PI / 180;
      way.push([228 + 84 * Math.cos(a), 205 + 84 * Math.sin(a), 786 - i / 60 * 118]);
    }
    way.push([240, 66, 655], [240, 45, 610], [240, 45, 372]);
    const l = flow(way, { color: '#d11a4a', end: '#0f62b5', r: 6.5, bend: 14, every: 90, speed: 170, inside: true });
    effect('back', (t, k) => l.draw(t, k), l);
  }
  { // cold water in the bowl, drops into the jug
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(122, 114, 100, 48), glass('#1f86d0', .42));
    const jug = new THREE.Mesh(new THREE.CylinderGeometry(49, 45, 55, 32), glass('#1f86d0', .6));
    const tank = new THREE.Mesh(new THREE.BoxGeometry(153, 153, 150), glass('#1f86d0', .4));
    bowl.rotation.x = jug.rotation.x = Math.PI / 2;
    bowl.position.set(228, 205, 706);
    jug.position.set(240, 45, 227);
    tank.position.set(462, 249, 748);
    for (const m of [bowl, jug, tank]) m.renderOrder = 5;
    const n = 5, D = crowd(new THREE.IcosahedronGeometry(1, 2), flat('#1670c4'), n);
    effect('cool', (t, k) => {
      for (let i = 0; i < n; i++) {
        const h = (i / n + t * .55) % 1;
        D.put(i, 240, 45, 348 - h * h * 96, 7 * k * Math.min(1, h * 6));
      }
    }, bowl, jug, tank, D);
  }
  { // smoke: a line inside the chimney, puffs above it
    const l = flow([[-240, 30, 1050], [-240, 130, 1080], [-240, 260, 1080], [-240, 260, 1850]], { color: '#4a545b', band: '#dfe5e8', r: 11, every: 150, speed: 230 });
    const n = 30, P = puffs(n, '#ffffff'), at = P.map((_, i) => [rnd() * 2 - 1, rnd(), i / n]);
    effect('smoke', (t, k) => {
      l.draw(t, k);
      P.forEach((s, i) => {
        const [x, r, p] = at[i], h = (p + t * .16) % 1;
        s.position.set(-240 + x * (20 + 90 * h) + 60 * h * h, 260, 1890 + h * 420);
        s.scale.setScalar((60 + 190 * h) * (.7 + .6 * r));
        s.material.opacity = Math.max(0, k * 2 - 1) * .8 * Math.sin(Math.PI * Math.min(1, h * 1.02)) ** .8;
      });
    }, l, ...P);
  }
  { // ash in the drawer
    const GREY = ['#8c949a', '#a9b0b5', '#c3c8cc'].map(c => new THREE.Color(c));
    const n = 170, heap = crowd(rock, mud, n, GREY), m = 26, fall = crowd(rock, mud, m, GREY);
    for (let i = 0; i < n; i++) {
      const x = (rnd() * 2 - 1) * 122;
      heap.put(i, -240 + x, 4 + rnd() * 100, 736 + rnd() * 22 * (1 - Math.abs(x) / 150), 4 + rnd() * 5, rnd() * 6);
    }
    const at = Array.from({ length: m }, () => [(rnd() * 2 - 1) * 105, rnd() * 60, rnd(), 1.6 + rnd() * 2.4]);
    effect('ashes', (t, k) => at.forEach(([x, y, p, s], i) => {
      const h = (p + t * .7) % 1;
      fall.put(i, -240 + x, 6 + y, 820 - h * h * 70, s * k, t + i);
    }), heap, fall);
  }
  { // a person of 1.75 m, as a flat sign
    const bar = (x0, x1, y0, y1, r) => {
      const s = new THREE.Shape();
      s.moveTo(x0 + r, y0);
      s.lineTo(x1 - r, y0);
      s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0);
      s.lineTo(x1, y1 - r);
      s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2);
      s.lineTo(x0 + r, y1);
      s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI);
      s.lineTo(x0, y0 + r);
      s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
      return s;
    };
    const head = new THREE.Shape();
    head.absarc(0, 1636, 114, 0, Math.PI * 2);
    const shapes = [head, bar(-150, 150, 760, 1490, 70), bar(-240, -168, 790, 1480, 36), bar(168, 240, 790, 1480, 36), bar(-215, 215, 1400, 1490, 45), bar(-150, -14, 0, 900, 46), bar(14, 150, 0, 900, 46)];
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shapes, { depth: 30, bevelEnabled: false, curveSegments: 32 }), new THREE.MeshStandardMaterial({ color: '#15191c', roughness: .75 }));
    m.rotation.x = Math.PI / 2;
    const g = new THREE.Group();
    g.add(m);
    g.position.set(1275, 320, 0);
    effect('person', (t, k) => { g.scale.setScalar(Math.max(.001, k)); }, g);
  }
}

// ---------------------------------------------------------------- one view on the page
const views = [];
class View {
  constructor(stage, look, live) {
    this.stage = stage;
    this.canvas = stage.querySelector('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.live = live; // moves all the time, not only after a change
    this.seen = false;
    this.drag = { az: 0, el: 0 };
    this.cam = null; // [az, el, fov, x, y, z, distance]
    this.speed = new Float64Array(7);
    this.part = {}; // name -> { pale, show, lift }
    this.fx = {};
    this.cut = 0;
    this.bare = 0;
    this.dirty = true;
    this.t = 1.3;
    for (const name in nodes) this.part[name] = { pale: 0, show: 1, lift: 0 };
    for (const name in fx) this.fx[name] = 0;
    this.set(look, true);
    new ResizeObserver(() => { this.goal = null; this.dirty = true; wake(); }).observe(stage);
    new IntersectionObserver(e => { this.seen = e.at(-1).isIntersecting; if (this.seen) { this.dirty = true; wake(); } }, { rootMargin: '80px' }).observe(stage);
    this.turnable();
    views.push(this);
  }
  set(look, now = false) {
    this.look = look;
    this.goal = null;
    this.jump ||= now || calm.matches;
    this.drag.az = this.drag.el = 0;
    this.dirty = true;
    wake();
  }
  turn(az, el) {
    this.drag.az += az;
    this.drag.el = Math.max(-this.look.el - 4, Math.min(80 - this.look.el, this.drag.el + el));
    this.dirty = true;
    wake();
  }
  turnable() {
    let id = null, x = 0, y = 0, way = 0;
    const s = this.stage;
    s.addEventListener('pointerdown', e => {
      if (e.button) return;
      id = e.pointerId; x = e.clientX; y = e.clientY; way = 0;
      s.setPointerCapture(id);
    });
    s.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      way += Math.abs(e.clientX - x) + Math.abs(e.clientY - y);
      this.turn((x - e.clientX) * .4, (e.clientY - y) * .25);
      x = e.clientX; y = e.clientY;
    });
    s.addEventListener('pointerup', e => { if (e.pointerId === id && way < 7) this.tapped?.(e); id = null; });
    s.addEventListener('pointercancel', () => { id = null; });
    s.addEventListener('keydown', e => {
      const by = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
      if (by) { e.preventDefault(); this.turn(...by); }
    });
  }
  // Where the camera has to stand so that the points fill the stage and sit in its middle.
  aim() {
    const { az, el, fov, box, points, pad = 1.06 } = this.look, a = az * Math.PI / 180, e = el * Math.PI / 180;
    const w = this.stage.clientWidth || 1, h = this.stage.clientHeight || 1, T = Math.tan(fov * Math.PI / 360);
    const P = points || [0, 1, 2, 3, 4, 5, 6, 7].map(i => [0, 1, 2].map(k => box[i >> k & 1][k]));
    const d = [Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)], r = [Math.cos(a), Math.sin(a), 0];
    const u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]];
    const c = [0, 1, 2].map(k => P.reduce((s, p) => s + p[k], 0) / P.length), dot = (p, v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2];
    let D = 5000;
    for (let turn = 0; turn < 12; turn++) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of P) {
        const q = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], far = Math.max(50, D - dot(q, d)), x = dot(q, r) / far, y = dot(q, u) / far;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      for (let k = 0; k < 3; k++) c[k] += (r[k] * (x0 + x1) + u[k] * (y0 + y1)) / 2 * D;
      D *= Math.max((x1 - x0) / 2 / (T * w / h), (y1 - y0) / 2 / T) * pad;
    }
    return [az, el, fov, ...c, D];
  }
  // Moves everything a little towards its goal. Returns false when nothing moves any more.
  step(dt) {
    const goal = [...(this.goal ||= this.aim())], L = this.look;
    goal[0] += this.drag.az;
    goal[1] += this.drag.el;
    if (!this.cam || this.jump) { this.cam = goal; this.speed.fill(0); }
    let moving = false;
    const w = 6.2;
    for (let i = 0; i < 7; i++) {
      const gap = goal[i] - this.cam[i];
      this.speed[i] += (gap * w * w - this.speed[i] * 2 * w) * dt;
      this.cam[i] += this.speed[i] * dt;
      if (Math.abs(gap) > (i < 3 ? .02 : .4)) moving = true;
    }
    const soft = this.jump ? 1 : 1 - Math.exp(-dt * 5.5);
    const ease = (o, k, to) => {
      const gap = to - o[k];
      if (Math.abs(gap) < .004) { o[k] = to; return; }
      o[k] += gap * soft;
      moving = true;
    };
    for (const name in this.part) {
      const p = this.part[name];
      const show = L.show ? L.show.includes(name) : !L.hide?.includes(name);
      ease(p, 'show', show ? 1 : 0);
      ease(p, 'pale', L.colour && !L.colour.includes(name) ? 1 : 0);
      if (p.lift) ease(p, 'lift', 0);
      if (Math.abs(p.lift) < .5) p.lift = 0;
    }
    for (const name in this.fx) ease(this.fx, name, L.fx?.includes(name) ? 1 : 0);
    ease(this, 'cut', L.cut || 0);
    ease(this, 'bare', L.bare || 0);
    this.jump = false;
    return moving;
  }
}

// ---------------------------------------------------------------- drawing
let gl, wide = 2, high = 2, quality = 1;
function draw(v) {
  const dpr = Math.min(devicePixelRatio || 1, 2) * quality, w = Math.max(2, Math.round(v.stage.clientWidth * dpr)), h = Math.max(2, Math.round(v.stage.clientHeight * dpr));
  if (v.canvas.width !== w || v.canvas.height !== h) { v.canvas.width = w; v.canvas.height = h; }
  if (w > wide || h > high) gl.setSize(wide = Math.max(w, wide), high = Math.max(h, high), false);

  const lifts = {};
  for (const name in nodes) {
    const n = nodes[name], p = v.part[name];
    const cutting = v.cut > .003 && !n.whole;
    n.u.uPale.value = p.pale;
    n.u.uShow.value = p.show;
    n.u.uCut.value = cutting ? -420 + 420 * v.cut : -1e4;
    n.group.visible = p.show > .01;
    n.group.position.z = p.lift;
    lifts[name] = p.lift;
    for (const f of n.cut) f.visible = cutting;
  }
  machine(v.t * 5, lifts);
  const table = v.part.trolley.show;
  shades.floor.material.opacity = table * (1 - v.cut * .999);
  shades.table.material.opacity = shades.shelf.material.opacity = table * (1 - v.cut) * (1 - v.bare);
  shades.floor.visible = v.cut < .9 && !v.building;
  shades.table.visible = shades.shelf.visible = v.cut < .9 && !v.building;
  for (const name in fx) {
    const k = v.fx[name];
    fx[name].g.visible = k > .01;
    if (k > .01) fx[name].draw(v.t, k);
  }

  const [az, el, fov, x, y, z, D] = v.cam, a = az * Math.PI / 180, e = el * Math.PI / 180;
  const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)), right = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
  cam.fov = fov;
  cam.aspect = w / h;
  cam.near = Math.max(60, D - 2600);
  cam.far = D + 4200;
  cam.position.set(x, y, z).addScaledVector(dir, D);
  cam.lookAt(x, y, z);
  cam.updateProjectionMatrix();
  sun.target.position.set(x, y, z);
  sun.position.copy(sun.target.position).addScaledVector(dir, 550).addScaledVector(right, -750);
  sun.position.z += 1150;
  fill.target.position.copy(sun.target.position);
  fill.position.copy(sun.target.position).addScaledVector(right, 3000).addScaledVector(dir, 2000);

  gl.setViewport(0, 0, w, h);
  gl.setScissor(0, 0, w, h);
  gl.setScissorTest(true);
  gl.clear();
  gl.render(scene, cam);
  v.ctx.clearRect(0, 0, w, h);
  v.ctx.drawImage(gl.domElement, 0, high - h, w, h, 0, 0, w, h);
}

// Which group of parts is under the finger?
const ray = new THREE.Raycaster();
function nodeAt(v, e) {
  draw(v);
  const b = v.stage.getBoundingClientRect(), list = [];
  for (const name in nodes) if (v.part[name].show > .5) for (const m of nodes[name].solid) { m.userData.node = name; list.push(m); }
  ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam);
  return ray.intersectObjects(list, false)[0]?.object.userData.node;
}

let frameId = 0, last = 0, slow = 0, count = 0;
function wake() { if (gl && !frameId) { last = 0; frameId = requestAnimationFrame(frame); } }
function frame(now) {
  frameId = 0;
  const real = last ? (now - last) / 1000 : 1 / 60, dt = Math.min(.04, real);
  last = now;
  let again = false;
  for (const v of views) {
    if (!v.seen) continue;
    const alive = (v.live || v.look.run || v.look.fx?.length) && !calm.matches;
    if (alive) v.t += dt;
    const moving = v.step(dt);
    if (!moving && !alive && !v.dirty) continue;
    v.dirty = false;
    draw(v);
    again = true;
  }
  if (!again) return;
  // Slower devices get fewer pixels, so that the picture keeps moving.
  slow += real;
  if (++count === 24) {
    if (slow / count > .042 && quality > .5) quality *= .82;
    slow = count = 0;
  }
  frameId = requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- the page
function followSteps(view) {
  const section = $('how'), steps = [...section.querySelectorAll('.step')], poster = view?.stage.querySelector('.poster') || $('how-stage').querySelector('.poster');
  let now = 0;
  const check = () => {
    const line = innerHeight * (innerWidth > 860 ? .5 : .72);
    let n = 1;
    for (const s of steps) if (s.getBoundingClientRect().top < line) n = +s.dataset.n;
    if (n === now) return;
    now = n;
    section.dataset.step = n;
    poster.src = `img/step${n}.webp`;
    followSteps.view?.set(STEPS[n - 1]);
  };
  addEventListener('scroll', check, { passive: true });
  addEventListener('resize', check);
  check();
  followSteps.now = () => now;
}

function start() {
  const canvas = document.createElement('canvas');
  gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.setPixelRatio(1);
  gl.setSize(wide, high, false);
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.08;
  scene.environment = studio(gl);
  scene.environmentIntensity = .62;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); giveUp(); });
}

function giveUp() {
  gl = null;
  root.classList.remove('gl');
  for (const s of document.querySelectorAll('.stage')) s.classList.remove('live');
}

async function main() {
  followSteps(null);
  const records = await fetchRig(p => { for (const e of document.querySelectorAll('.pct')) e.textContent = p + '%'; });
  start();
  await buildRig(records);
  machine = makeMachine();
  makeEffects();

  const hero = new View($('hero-stage'), HERO);
  const how = followSteps.view = new View($('how-stage'), STEPS[followSteps.now() - 1], true);
  const look = new View($('look-stage'), PARTS.all);
  const build = new View($('build-stage'), HERO);

  let part = 'all', person = false;
  const showPart = () => {
    const L = PARTS[part];
    look.set(part === 'all' && person ? { ...L, ...WITH_PERSON, fx: ['person'] } : L);
  };
  addEventListener('part', e => {
    part = e.detail;
    if (part !== 'all') { person = false; $('size').setAttribute('aria-pressed', false); }
    showPart();
  });
  $('size').addEventListener('click', () => {
    person = !person;
    $('size').setAttribute('aria-pressed', person);
    if (person && part !== 'all') $('parts').querySelector('[data-part=all]').click();
    showPart();
  });
  look.tapped = e => {
    const node = nodeAt(look, e);
    if (!node) return;
    const name = Object.keys(PARTS).find(k => PARTS[k].colour?.includes(node)) || 'all';
    if (name !== part) $('parts').querySelector(`[data-part=${name}]`).click();
  };
  const open = $('parts').querySelector('[aria-expanded=true]').dataset.part;
  if (open !== 'all') { part = open; showPart(); }

  build.building = true;
  const buildTo = n => {
    const there = BUILD.slice(0, n).flat(), fresh = BUILD[n - 1];
    for (const name of fresh) if (build.part[name] && build.part[name].show < .5 && !calm.matches) build.part[name].lift = n === 1 ? 0 : 170;
    build.set({ az: 33, el: 17, fov: 24, points: WHOLE, show: there, colour: n === 10 ? undefined : fresh });
  };
  const step = () => +[...$('say').children].find(d => !d.hidden).dataset.b;
  build.jump = true;
  buildTo(step());
  addEventListener('build', e => buildTo(e.detail));

  for (const v of [hero, how, look, build]) { v.step(0); draw(v); v.stage.classList.add('live'); }
  if (!calm.matches && scrollY < innerHeight / 2) { hero.cam[0] += 62; hero.cam[1] += 9; } // one slow turn as a greeting
  wake();
}

if (root.classList.contains('gl')) main().catch(e => { console.error(e); giveUp(); });
