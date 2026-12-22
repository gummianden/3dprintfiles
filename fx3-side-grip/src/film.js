// The film: every number that moves is a track over the scroll position, so nothing ever switches from one state to the next.
import {
  WebGLRenderer, Scene, PerspectiveCamera, PMREMGenerator, DirectionalLight, HemisphereLight, MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial,
  Mesh, Group, CylinderGeometry, LatheGeometry, BoxGeometry, BufferGeometry, Float32BufferAttribute, LineSegments, InstancedMesh, Matrix4,
  Vector2, Vector3, EdgesGeometry, ShaderMaterial, ACESFilmicToneMapping, DoubleSide,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { $, $$, clamp, ease, still, fmt, onUnit } from './util.js';

// Units are millimetres, Y is up, +Z is the lens side, -X is the camera.
const HALF = new Vector3(77.08, 50.34, 38.92), SIZE = [154.2, 100.7, 77.8], LAYERS = 503;
const SIDE = new Vector3(-52.1, 12.2, 3.33), TOP = new Vector3(-69.7, 27.1, -2.87), KEY_LEN = 170, KEY_IN = -49.9, OUT = 26, PI = Math.PI;

// The camera move. Each line is one place it passes: chapter, screens after the chapter's top, then the view.
// th turn, ph tilt, w/h millimetres in view, at look-at point, fov lens. The path between them is one curve, so it never stops and starts.
const FLAT = PI / 2 - .0004;
const PATH = [
  ['hero', 0, { th: .34, ph: .16, w: 276, h: 134, at: [-54, -4, 8], fov: 18, area: 'hero' }],
  ['screws', .15, { th: -.56, ph: .46, w: 112, h: 92, at: [-50, 14, 0], area: 'side' }],
  ['key', .15, { th: .3, ph: .04, w: 226, h: 134, at: [18, 2, 0] }],
  ['fingers', .02, { th: .82, ph: .1, w: 122, h: 118, at: [38, -2, 6] }],
  ['texture', .02, { th: 1.4, ph: -.02, w: 46, h: 46, at: [66, -6, 4], tall: { w: 60, h: 72 } }],
  ['shoe', .02, { th: 1.12, ph: .6, w: 138, h: 138, at: [44, 12, 2] }],
  ['size', 0, { th: PI / 2, ph: 0, w: 142, h: 142, at: [0, 2, -6], fov: 2.5, area: 'draw' }], ['size', .16, {}],
  ['size', .44, { th: 0, w: 196, h: 142, at: [3, 2, 0] }], ['size', .64, {}],
  ['size', .92, { ph: FLAT, w: 236, h: 130, at: [14, 0, -4] }], ['size', 1.12, {}],
  ['print', -.1, { th: .6, ph: .34, w: 226, h: 186, at: [0, -6, 0], fov: 18, area: 'print' }],
  ['print', 1.2, { th: 1.05, ph: .28 }],
  ['settings', .05, { th: 1.3, ph: .24 }], ['settings', 1.05, { th: 1.75, ph: .2, w: 206, h: 170 }],
];
// Everything else that moves, on the same scale: [chapter, screens, value]
const PLAYS = {
  cam: [['hero', 0, 1], ['key', .35, 1], ['fingers', -.4, 0]], // outline of the camera
  veil: [['hero', .05, 0], ['screws', -.35, 1]], // keeps the outline away from the text
  u: [['hero', .2, 0], ['screws', -.3, 1], ['screws', .02, 1], ['screws', .34, 0], ['shoe', .3, 0], ['size', -.15, 3]], // screws backed out
  mt: [['screws', -.3, 0], ['screws', -.05, 1], ['screws', .42, 1], ['screws', .7, 0]], ms: [['screws', -.25, 0], ['screws', 0, 1], ['screws', .42, 1], ['screws', .7, 0]],
  k: [['key', -.35, 0], ['key', .32, 1], ['key', .55, 1], ['fingers', -.2, 0]], // hex key
  shoe: [['shoe', -.4, 0], ['shoe', -.1, 1], ['shoe', .25, 1], ['shoe', .5, 0]],
  d2: [['hero', 0, 1], ['hero', .3, 0], ['size', -.2, 0], ['size', .02, 1], ['size', .16, 1], ['size', .27, 0]], m9: [['size', -.12, 0], ['size', .06, 1], ['size', .16, 1], ['size', .27, 0]],
  d0: [['hero', 0, 1], ['hero', .3, 0], ['size', .32, 0], ['size', .46, 1], ['size', .64, 1], ['size', .75, 0]], d1: [['hero', 0, 1], ['hero', .3, 0], ['size', .32, 0], ['size', .46, 1], ['size', .64, 1], ['size', .75, 0]], m90: [['size', .36, 0], ['size', .5, 1], ['size', .64, 1], ['size', .75, 0]],
  m65: [['size', .82, 0], ['size', .94, 1], ['size', 1.14, 1], ['size', 1.3, 0]], m188: [['size', .85, 0], ['size', .98, 1], ['size', 1.14, 1], ['size', 1.3, 0]],
  // the part lifts, turns itself upside down and lands on the plate, where it fades to an outline and leaves the plate empty. Then it is printed once, from the first layer.
  rz: [['print', -1.02, 0], ['print', -.5, PI]], lift: [['print', -1.06, 0], ['print', -.8, 78], ['print', -.6, 62], ['print', -.4, 0]],
  bed: [['print', -.85, 0], ['print', -.55, 1]], solid: [['print', -.4, 1], ['print', -.16, 0]], ghost: [['print', -.42, 0], ['print', -.24, 1], ['print', -.14, 1], ['print', .02, 0]],
  clip: [['print', .14, .003], ['print', 1.12, 1]], pr: [['print', .08, 0], ['print', .1, 1]], sup: [['print', .1, 0], ['print', .14, 1], ['settings', -.4, 1], ['settings', .02, 0]],
};
const REST = { hero: 0, screws: .02, key: .32, size: .54, print: 1.15 }; // where a chapter rests when motion is switched off
const CAM = ['th', 'ph', 'ht', 'x', 'y', 'z', 'ox', 'oy', 'fov'], PLAY = Object.keys(PLAYS), ALL = [...CAM, ...PLAY];

const film = $('#film'), stage = $('#stage'), canvas = $('#view'), svg = $('#lines'), count = $('#layer');
let renderer, scene, camera, W = 1, H = 1, tracks, marksOf, ready = false, visible = true, moving = true, last = 0, y = 0, intro = 0, dims = false, sway = 1, swayAt = 0;
let part, solidMat, ghost, veil, outlines, sides, camScene, hardware, topScrew, sideScrew, hexKey, plate, plateLines, supports, nozzle, rings;
const uni = { clip: { value: 999 }, cap: { value: 0 } };
const cur = {}, goal = {}, user = { th: 0, ph: 0, zoom: 1 }, uGoal = { th: 0, ph: 0, zoom: 1 }, mouse = [0, 0], lean = { v: 0 };
export const state = cur;
export let steps = [];

/* ---------- tracks: monotone cubic curves, continuous in position and speed, never overshooting ---------- */
function areaOf(name) {
  const wide = W > 760 && W > H, title = $('.hero h1');
  if (name === 'hero') { if (!wide) return [-.075, -.18, .68, .36]; const top = title.offsetTop - 100, bar = 76; return [.13, ((top + bar) / 2 - H / 2) / H, .62, (top - bar) / H]; }
  if (!wide) return { side: [0, -.17, .88, .36], draw: [-.05, -.17, .74, .36], print: [0, -.2, .94, .34] }[name];
  return { side: [.21, .01, .52, .8], draw: [.2, .01, .54, .76], print: [.2, .02, .6, .84] }[name];
}
export function layout() {
  W = stage.clientWidth; H = stage.clientHeight; const base = film.getBoundingClientRect().top + scrollY;
  steps = $$('.step').map(el => { const top = el.getBoundingClientRect().top + scrollY - base, h = el.offsetHeight; return { el, name: el.dataset.step, top: base + top, hold: Math.max(1, h - H), pane: $('.pane', el) }; });
  const by = Object.fromEntries(steps.map(s => [s.name, s])), at = (n, p) => by[n].top + p * H, raw = Object.fromEntries(ALL.map(k => [k, []])); let v = {};
  for (const [n, p, view] of PATH) { v = { ...v, ...view, ...(W > 760 && W > H ? null : view.tall) }; const [ox, oy, fx, fy] = areaOf(v.area), val = { ...v, x: v.at[0], y: v.at[1], z: v.at[2], ox, oy, ht: Math.log(Math.max(v.h / fy, v.w / fx * H / W)) }; for (const c of CAM) raw[c].push([at(n, p), val[c]]); }
  for (const p of PLAY) raw[p] = PLAYS[p].map(([n, s, x]) => [at(n, s), x]);
  tracks = {}; for (const p of ALL) tracks[p] = curve(raw[p]);
  if (renderer) { const n = Math.min(devicePixelRatio || 1, W < 760 ? 2.5 : 2); renderer.setPixelRatio(n); renderer.setSize(W, H, false); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); }
  aim(true);
}
function curve(p) {
  const q = p.filter((a, i) => !i || a[0] > p[i - 1][0] + .5), n = q.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d[i] = (q[i + 1][1] - q[i][1]) / (q[i + 1][0] - q[i][0]);
  for (let i = 0; i < n; i++) { const a = d[i - 1], b = d[i]; m[i] = a === undefined || b === undefined || a * b <= 0 ? 0 : 2 * a * b / (a + b); }
  return x => { if (x <= q[0][0]) return q[0][1]; if (x >= q[n - 1][0]) return q[n - 1][1]; let i = 0; while (x > q[i + 1][0]) i++; const h = q[i + 1][0] - q[i][0], t = (x - q[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * q[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * q[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
}
function aim(jump) {
  if (!tracks) return; let c = y;
  if (still.matches) { const s = [...steps].reverse().find(s => y > s.top - H / 2) || steps[0]; c = s.top + (s.name === 'size' ? [.1, .54, 1.02][clamp(Math.round((y - s.top) / H / .5), 0, 2)] : REST[s.name] ?? .05) * H; } // reduced motion: one resting view per chapter
  for (const p of ALL) { goal[p] = tracks[p](c); if (jump && cur[p] === undefined) cur[p] = goal[p]; }
  moving = true;
}
export function scrollTo3D(pos) { const dy = pos - y; y = pos; const keep = Math.exp(-Math.abs(dy) / 320); uGoal.th *= keep; uGoal.ph *= keep; uGoal.zoom = 1 + (uGoal.zoom - 1) * keep; if (Math.abs(dy) > .5) press(null); aim(); }

/* ---------- the scene ---------- */
export function start(done) {
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { return fail(e); }
  renderer.toneMapping = ACESFilmicToneMapping; renderer.autoClear = false; scene = new Scene(); camera = new PerspectiveCamera(18, 1, 50, 4000);
  const pm = new PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .08).texture; scene.environmentIntensity = .4; pm.dispose();
  const key = new DirectionalLight(0xffffff, 2.9), rim = new DirectionalLight(0xfff1cf, 3.4);
  key.position.set(-1.1, 1.5, 1.2); rim.position.set(1.6, .7, -1.2); camera.add(key, rim); key.target = rim.target = scene; scene.add(camera, new HemisphereLight(0xffffff, 0xf4b400, .35));
  const small = Math.min(innerWidth, innerHeight) < 700;
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(`assets/model/${small ? 'grip-lite' : 'grip'}.glb`, g => {
    part = new Group(); part.add(g.scene); g.scene.updateMatrixWorld(true); const mat = solidMat = plastic(), pts = []; ghost = glass(g.scene); part.add(ghost);
    g.scene.traverse(o => { if (o.isMesh) { o.material = mat; o.renderOrder = 2; sample(o, pts); } });
    hardware = screws(); part.add(hardware); scene.add(part, bed(pts)); camScene = cameraBody(); layout(); warm(); ready = true; stage.classList.add('live'); draw(0); done?.();
  }, undefined, fail);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; moving = true; }).observe(stage);
  controls();
}
// everything is drawn once while the page opens, so that nothing has to be prepared during the scroll
function warm() {
  const all = [ghost, hexKey, plate, plateLines, supports, nozzle, ...ghost.depth], was = all.map(o => o.visible); all.forEach(o => { o.visible = true; o.frustumCulled = false; }); ghost.rim.value = .01;
  draw(0); all.forEach(o => { o.visible = true; }); renderer.clear(); renderer.render(scene, camera); renderer.render(camScene, camera); const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); all.forEach((o, i) => { o.visible = was[i]; });
}
function fail(e) { console.warn('3D view unavailable, showing still images.', e); stage.classList.add('fail'); }

// Black PETG. While the part is being printed the shader cuts it at the current layer and draws the real infill pattern, a gyroid, on the cut.
function plastic() {
  const m = new MeshStandardMaterial({ color: 0x0e0e10, roughness: .54, side: DoubleSide, transparent: true });
  m.onBeforeCompile = s => {
    s.uniforms.uClip = uni.clip; s.uniforms.uCap = uni.cap;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float uClip, uCap;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vAt.y > uClip) discard;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (uCap > .5) {
          if (!gl_FrontFacing) {
            vec3 d = normalize(vAt - cameraPosition), q = cameraPosition + d * ((uClip - cameraPosition.y) / d.y), g = q * .74;
            float f = abs(sin(g.x) * cos(g.y) + sin(g.y) * cos(g.z) + sin(g.z) * cos(g.x)), w = fwidth(f) + .02, l = 1. - smoothstep(.2, .2 + w, f);
            gl_FragColor = vec4(mix(vec3(.045, .042, .035), vec3(.957, .706, 0.), l), 1.);
          } else gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1., .74, .08), smoothstep(1.1, .15, uClip - vAt.y));
        }`);
  };
  return m;
}

// What waits on the plate: only the rim of the part, like the outline of the camera
function glass(src) {
  const g = new Group(), depth = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, transparent: true }), rim = new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uO: { value: 0 }, uClip: uni.clip }, vertexShader: 'varying vec3 vN, vP; varying float vY; void main() { vY = (modelMatrix * vec4(position, 1.)).y; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; gl_Position.z -= .00002 * gl_Position.w; }', fragmentShader: 'varying vec3 vN, vP; varying float vY; uniform float uO, uClip; void main() { if (uClip < 900. && vY < uClip) discard; float r = 1. - abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(.62, .86, .78, uO * .7 * smoothstep(.62, 1., r)); }' });
  const list = []; src.traverse(o => { if (o.isMesh) list.push(o); }); for (const o of list) for (const [m, r] of [[depth, 1], [rim, 3]]) { const c = new Mesh(o.geometry, m); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); c.renderOrder = r; g.add(c); if (m === depth) g.depth = [...(g.depth || []), c]; } g.rim = rim.uniforms.uO; g.visible = false; return g;
}

// The camera, only as an outline: a body of 129.7 x 77.8 mm, the right hand grip and a lens. The left side and the front lie where the grip expects them.
function cameraBody() {
  const S = new Scene(), pos = [], hide = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }), X = -56.6, Y0 = -55.2, Y1 = 22.6, F = 10.1, LX = -112, LY = -17;
  const block = (x0, x1, y0, y1, z0, z1) => { const g = new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); S.add(new Mesh(g, hide)); pos.push(...new EdgesGeometry(g).attributes.position.array); };
  const ring = (cx, cy, r, z, up) => { for (let i = 0; i < 72; i++) for (const j of [i, i + 1]) { const a = j / 36 * PI; if (up) pos.push(cx + Math.cos(a) * r, z, cy + Math.sin(a) * r); else pos.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z); } };
  const tube = (r, z0, z1) => { const g = new CylinderGeometry(r, r, z1 - z0, 72).rotateX(PI / 2).translate(LX, LY, (z0 + z1) / 2); S.add(new Mesh(g, hide)); ring(LX, LY, r, z0); ring(LX, LY, r, z1); };
  block(X - 129.7, X, Y0, Y1, F - 48, F); block(X - 129.7, X - 97, Y0 + 5, Y1 - 9, F, F + 25); block(X - 100, X - 22, Y0 + 9, Y1 - 15, F - 54, F - 48);
  tube(34, F, F + 5); tube(31, F + 5, F + 52); ring(LX, LY, 24, F + 52); ring(X - 113, F - 14, 6.5, Y1 + .2, true);
  const mat = new LineMaterial({ color: 0x14130f, linewidth: 2, transparent: true }), u = { veil: { value: 0 }, tall: { value: 0 }, size: { value: new Vector2(1, 1) } }; Object.assign(mat.uniforms, { uVeil: u.veil, uTall: u.tall, uSize: u.size });
  mat.fragmentShader = mat.fragmentShader.replace('void main() {', 'uniform float uVeil, uTall; uniform vec2 uSize;\nvoid main() {').replace('gl_FragColor = vec4( diffuseColor.rgb, alpha );', 'vec2 at = gl_FragCoord.xy / uSize; float f = uTall > .5 ? smoothstep(.5, .6, at.y) : smoothstep(.45, .6, at.x);\ngl_FragColor = vec4( diffuseColor.rgb, alpha * mix(1., f, uVeil) );');
  const seg = p => { const s = new LineSegments2(new LineSegmentsGeometry().setPositions(p), mat); s.frustumCulled = false; return s; };
  outlines = seg(pos); sides = seg([31, 0, F + 5, 31, 0, F + 52, -31, 0, F + 5, -31, 0, F + 52]); sides.position.set(LX, LY, 0); S.add(outlines, sides); veil = u; S.mat = mat; return S;
}

// The screw and hex key, built from the screw drawing: 1/4", 10 mm under the head, 13 mm overall, 4.5 mm thread, 8 mm head, 3 mm hex
function screws() {
  const steel = new MeshStandardMaterial({ color: 0xd3d7da, metalness: 1, roughness: .24 }), dark = new MeshStandardMaterial({ color: 0x33363a, metalness: .9, roughness: .35 });
  const p = [[0, -10], [2.7, -10]]; for (let q = -9.7; q < -5.6; q += 1.27) p.push([3.17, q + .3], [2.5, q + .9]);
  p.push([2.25, -5.4], [2.25, 0], [4, 0], [4, 2.7], [3.7, 3], [1.75, 3], [1.75, 1.2], [0, 1.2]);
  const screw = () => { const m = new Mesh(new LatheGeometry(p.map(q => new Vector2(...q)), 48), steel), s = new Mesh(new CylinderGeometry(1.74, 1.74, .1, 6), dark); s.position.y = 1.3; const g = new Group(); g.add(m, s); return g; };
  topScrew = screw(); sideScrew = new Group(); const s = screw(); s.rotation.z = -PI / 2; sideScrew.add(s);
  hexKey = new Group(); const R = 1.732, long = new Mesh(new CylinderGeometry(R, R, KEY_LEN, 6), steel), short = new Mesh(new CylinderGeometry(R, R, 30, 6), steel);
  long.rotation.z = PI / 2; long.position.x = KEY_LEN / 2; short.position.set(KEY_LEN - R, -15 + R, 0); hexKey.add(long, short);
  const g = new Group(); g.add(topScrew, sideScrew, hexKey); return g;
}

// Points on the surface, turned upside down as it is printed: x, height over the bed, z
function sample(o, out) {
  const P = o.geometry.attributes.position, I = o.geometry.index, a = new Vector3(), b = new Vector3(), c = new Vector3(), e = new Vector3(), f = new Vector3();
  for (let i = 0; i < I.count; i += 3) {
    a.fromBufferAttribute(P, I.getX(i)).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, I.getX(i + 1)).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, I.getX(i + 2)).applyMatrix4(o.matrixWorld);
    const area = e.subVectors(b, a).cross(f.subVectors(c, a)).length() / 2, n = Math.min(12, Math.ceil(Math.sqrt(area) / 1.6));
    if (n <= 1) { if (i % 9 === 0) out.push(-a.x, HALF.y - a.y, a.z); continue; }
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const p = u / n, q = v / n, r = 1 - p - q; out.push(-(a.x * r + b.x * p + c.x * q), HALF.y - (a.y * r + b.y * p + c.y * q), a.z * r + b.z * p + c.z * q); }
  }
}
function bed(pts) {
  const g = new Group(), low = -HALF.y, cell = 5, under = new Map(), BINS = 96, SEG = 72; rings = Array.from({ length: BINS }, () => ({ x: 0, z: 0, n: 0, r: new Float32Array(SEG) }));
  for (let i = 0; i < pts.length; i += 3) { const [x, h, z] = [pts[i], pts[i + 1], pts[i + 2]], k = Math.round(x / cell) + ',' + Math.round(z / cell); if (!(under.get(k) <= h)) under.set(k, h); const r = rings[clamp(Math.floor(h / 100.7 * BINS), 0, BINS - 1)]; r.x += x; r.z += z; r.n++; }
  for (const r of rings) if (r.n) { r.x /= r.n; r.z /= r.n; }
  for (let i = 0; i < pts.length; i += 3) { const r = rings[clamp(Math.floor(pts[i + 1] / 100.7 * BINS), 0, BINS - 1)], dx = pts[i] - r.x, dz = pts[i + 2] - r.z, s = Math.floor((Math.atan2(dz, dx) / (2 * PI) + .5) * SEG) % SEG; r.r[s] = Math.max(r.r[s], Math.hypot(dx, dz)); }
  plate = new Mesh(new BoxGeometry(180, 1.6, 180), new MeshBasicMaterial({ color: 0x083a32, transparent: true })); plate.position.y = low - 1; const l = [];
  for (let i = -90; i <= 90; i += 10) l.push(-90, 0, i, 90, 0, i, i, 0, -90, i, 0, 90);
  plateLines = new LineSegments(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(l, 3)), new LineBasicMaterial({ color: 0x3d8a79, transparent: true })); plateLines.position.y = low - .15;
  // supports: a thin column wherever the part hangs over the bed
  const cols = [...under].filter(([, h]) => h > 3), m4 = new Matrix4(), sm = new MeshBasicMaterial({ color: 0x4d9c8a });
  sm.onBeforeCompile = s => { s.uniforms.uClip = uni.clip; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <project_vertex>', '#include <project_vertex>\nvH = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; uniform float uClip;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vH > uClip) discard;'); };
  supports = new InstancedMesh(new BoxGeometry(.7, 1, .7), sm, cols.length); supports.frustumCulled = false;
  cols.forEach(([k, h], i) => { const [x, z] = k.split(',').map(Number); supports.setMatrixAt(i, m4.makeScale(1, h, 1).setPosition(x * cell, low + h / 2, z * cell)); });
  const brass = new MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: .32 }); nozzle = new Group();
  const tip = new Mesh(new CylinderGeometry(3.4, .5, 5, 32), brass), hex = new Mesh(new CylinderGeometry(4.6, 4.6, 4, 6), brass), block = new Group(), alu = new MeshStandardMaterial({ color: 0xaab3b0, metalness: .85, roughness: .38 }); for (let i = 0; i < 6; i++) { const fin = new Mesh(new CylinderGeometry(9, 9, 1.3, 40), alu); fin.position.y = i * 3.1 - 4; block.add(fin); } block.add(new Mesh(new CylinderGeometry(3, 3, 22, 24), alu));
  tip.position.y = 2.5; hex.position.y = 7; block.position.y = 14.5; nozzle.add(tip, hex, block); g.add(plate, plateLines, supports, nozzle); return g;
}

/* ---------- hands on ---------- */
function press(b) { for (const e of $$('[data-view]')) e.setAttribute('aria-pressed', e === b); }
function controls() {
  let id = null, x = 0, yy = 0; const PRESET = { front: [0, 0], outer: [PI / 2, 0], back: [PI, .08], top: [0, 1.5] };
  const turn = (a, b) => { uGoal.th += a; uGoal.ph = clamp(goal.ph + uGoal.ph + b, -1.2, 1.5) - goal.ph; press(null); moving = true; sway = Math.min(sway, .999); };
  const zoom = d => { uGoal.zoom = clamp(uGoal.zoom * (d > 0 ? 1.25 : .8), .7, 2.6); moving = true; };
  canvas.addEventListener('pointerdown', e => { if (e.button) return; id = e.pointerId; x = e.clientX; yy = e.clientY; canvas.setPointerCapture(id); sway = Math.min(sway, .999); stage.classList.add('held'); });
  canvas.addEventListener('pointermove', e => { if (e.pointerId !== id) return; turn((e.clientX - x) * -.0075, e.pointerType === 'touch' ? 0 : (e.clientY - yy) * .006); x = e.clientX; yy = e.clientY; });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { id = null; });
  if (matchMedia('(hover: hover)').matches && !still.matches) stage.parentElement.addEventListener('pointermove', e => { mouse[0] = e.clientX / W * 2 - 1; mouse[1] = e.clientY / H * 2 - 1; moving = true; }, { passive: true });
  canvas.addEventListener('keydown', e => { const a = { ArrowLeft: [-.2, 0], ArrowRight: [.2, 0], ArrowUp: [0, .15], ArrowDown: [0, -.15] }[e.key]; if (a) { turn(...a); e.preventDefault(); e.stopPropagation(); } else if (e.key === '+' || e.key === '=') zoom(1); else if (e.key === '-') zoom(-1); });
  for (const b of $$('[data-zoom]')) b.addEventListener('click', () => zoom(+b.dataset.zoom));
  for (const b of $$('[data-view]')) b.addEventListener('click', () => { const [t, p] = PRESET[b.dataset.view]; uGoal.th = t - goal.th + Math.round((user.th + goal.th - t) / (2 * PI)) * 2 * PI; uGoal.ph = p - goal.ph; press(b); moving = true; });
  $('#dims').addEventListener('click', e => { dims = !dims; e.currentTarget.setAttribute('aria-pressed', dims); moving = true; });
  onUnit(() => { moving = true; });
}

/* ---------- each frame: everything glides towards its goal ---------- */
const m = { x: 0, y: 0 };
export function tick(t, velocity) {
  const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; if (!ready || !visible) return;
  const printing = cur.clip < .999 && cur.pr > .5 || sway > .001 && y < H; if (!moving && !printing && intro >= 1) return;
  const snap = still.matches, k = snap ? 1 : 1 - Math.exp(-dt * 9), k2 = snap ? 1 : 1 - Math.exp(-dt * 7); let rest = 0;
  for (const p of ALL) { const d = goal[p] - cur[p]; cur[p] += d * k; rest = Math.max(rest, Math.abs(d)); }
  for (const p of ['th', 'ph', 'zoom']) { const d = uGoal[p] - user[p]; user[p] += d * k2; rest = Math.max(rest, Math.abs(d)); }
  m.x += (mouse[0] - m.x) * k2 * .5; m.y += (mouse[1] - m.y) * k2 * .5; const L = snap ? 0 : clamp(velocity * .0035, -.16, .16); lean.v += (L - lean.v) * k2; rest = Math.max(rest, Math.abs(mouse[0] - m.x), Math.abs(mouse[1] - m.y), Math.abs(L - lean.v));
  if (intro < 1) { intro = snap ? 1 : Math.min(1, intro + dt / 1.7); rest = 1; }
  // on arrival the camera swings a little by itself, to show that it can be turned; a hand on it or half a minute ends that
  if (snap) sway = 0; else if (intro >= 1) { swayAt += dt; if (sway < 1 || swayAt > 30) sway *= Math.exp(-dt * 3); }
  rest = Math.max(rest, draw(dt, t)); moving = rest > .0006;
}

function draw(dt, t = 0) {
  const c = cur, i = 1 - (1 - intro) ** 4, flat = clamp(1 - (c.fov - 2.5) / 12), hand = (1 - flat) * .05, idle = Math.sin(swayAt * .8) * .24 * sway * clamp(1 - (y - steps[0].top) / (H * .5));
  const th = c.th + user.th + m.x * hand + idle + lean.v * (1 - flat) + (1 - i) * 1.5, ph = clamp(c.ph + user.ph + m.y * hand * .6 + (1 - i) * .3, -1.3, PI / 2 - .0004);
  let ht = Math.exp(c.ht); const hand2 = clamp(Math.abs(user.th) + Math.abs(user.ph)) * clamp(1 - (y - steps[0].top) / H); // turned by hand on the first screen: keep the whole part in its place
  if (hand2 > .001) { const s = Math.abs(Math.sin(th)), cc = Math.abs(Math.cos(th)), p = Math.abs(Math.sin(ph)), q = Math.cos(ph), [, , fx, fy] = areaOf('hero'), need = Math.max((106 * q + (264 * s + 120 * cc) * p) * 1.2 / fy, (264 * cc + 120 * s) * 1.05 / fx * H / W); ht += (Math.max(ht, need) - ht) * hand2; }
  ht = ht / user.zoom * (1 + (1 - i) * .35);
  const dist = ht / 2 / Math.tan(c.fov / 2 * PI / 180), q = Math.cos(ph); camera.fov = c.fov; camera.aspect = W / H; camera.near = Math.max(4, dist - 280); camera.far = dist + 420;
  const cy = c.y + c.lift * .5; camera.position.set(c.x + dist * q * Math.sin(th), cy + dist * Math.sin(ph), c.z + dist * q * Math.cos(th)); camera.lookAt(c.x, cy, c.z); camera.setViewOffset(W, H, -c.ox * W, -c.oy * H, W, H); camera.updateMatrixWorld();
  part.rotation.z = c.rz; part.position.y = c.lift; const lit = c.pr > .5 ? 1 : c.solid; solidMat.opacity = lit; ghost.visible = c.ghost > .01 || lit > .01 && lit < .995; ghost.rim.value = c.ghost; for (const d of ghost.depth) d.visible = c.pr <= .5; part.children[0].visible = lit > .01; hardware.visible = c.bed < .5;
  const slide = clamp(c.k / .7), twist = clamp((c.k - .7) / .3), e = 1 - (1 - slide) ** 2, back = c.u * OUT;
  hexKey.visible = c.k > .002; hexKey.position.set(KEY_IN + (1 - e) * 190, SIDE.y, SIDE.z); hexKey.rotation.x = twist * PI * 1.5;
  topScrew.position.set(TOP.x, TOP.y + back, TOP.z); topScrew.rotation.y = c.u * 24; sideScrew.position.set(SIDE.x + back, SIDE.y, SIDE.z); sideScrew.rotation.x = twist * PI * 1.5 + c.u * 24;
  const sc = clamp(3 - c.u); topScrew.scale.setScalar(sc || .001); sideScrew.scale.setScalar(sc || .001); topScrew.visible = sideScrew.visible = sc > .01;
  const on = c.pr > .5 && c.clip < .999; uni.clip.value = on ? -HALF.y + c.clip * 100.68 : 999; uni.cap.value = on ? 1 : 0;
  plate.visible = plateLines.visible = c.bed > .01; plate.material.opacity = plateLines.material.opacity = clamp(c.bed); plate.scale.setScalar(.7 + .3 * clamp(c.bed) || .001); plateLines.scale.copy(plate.scale);
  supports.visible = c.pr > .5 && c.sup > .01; supports.scale.y = Math.max(.001, clamp(c.sup)); supports.position.y = -HALF.y * (1 - supports.scale.y);
  let busy = 0; nozzle.visible = c.pr > .5 && c.clip < .9995 && c.sup > .02;
  if (nozzle.visible) { const r = rings[clamp(Math.floor(c.clip * rings.length), 0, rings.length - 1)], turnN = still.matches ? .1 : (t / 1000 * .42) % 1, s = turnN * 72, a = Math.floor(s) % 72, R = r.r[a] + (r.r[(a + 1) % 72] - r.r[a]) * (s % 1), g = (turnN - .5) * 2 * PI, k = dt ? 1 - Math.exp(-dt * 10) : 1;
    nozzle.position.x += (r.x + Math.cos(g) * R - nozzle.position.x) * k; nozzle.position.z += (r.z + Math.sin(g) * R - nozzle.position.z) * k; nozzle.position.y = -HALF.y + c.clip * 100.68 + clamp((c.clip - .97) / .03) * 60; busy = still.matches ? 0 : 1; }
  if (count) { const n = String(clamp(Math.round((c.pr > .5 ? c.clip : 0) * LAYERS), 0, LAYERS)); if (count.textContent !== n) count.textContent = n; }
  renderer.clear(); if (c.cam > .01) { const n = renderer.getPixelRatio(); camScene.mat.opacity = clamp(c.cam) * i; veil.veil.value = c.veil; veil.tall.value = W > 760 && W > H ? 0 : 1; veil.size.value.set(W * n, H * n); sides.rotation.z = Math.atan2(Math.sin(ph) * 1, Math.sin(th) * q) + PI / 2; renderer.render(camScene, camera); renderer.clearDepth(); }
  renderer.render(scene, camera); return Math.max(busy, annotate(dt, i));
}

/* ---------- dimension lines that draw themselves ---------- */
const v = new Vector3(), a = new Vector3(), b = new Vector3(), slot = {}, NS = 'http://www.w3.org/2000/svg';
const px = p => { v.copy(p).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
function piece(id) { if (slot[id]) return slot[id]; const g = document.createElementNS(NS, 'g'), h = document.createElementNS(NS, 'path'), p = document.createElementNS(NS, 'path'), t = document.createElementNS(NS, 'text'); h.setAttribute('class', 'halo'); g.append(h, p, t); svg.append(g); return slot[id] = { g, h, p, t }; }
const mix = (A, B, t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], P2 = p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
function show(s, g) { const o = clamp(g * 1.6); s.g.style.opacity = o.toFixed(3); s.g.style.display = o < .004 ? 'none' : ''; return o >= .004; }
// a line from A to B that grows from its middle and leaves room for its number
function span(s, A, B, nx, ny, off, text, grow) {
  const e = ease(grow), M = mix(A, B, .5), lab = [clamp(M[0] + nx * off, 50, W - 50), clamp(M[1] + ny * off, 20, H - 20)], len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len, fs = W < 760 ? 18 : clamp(W * .017, 18, 26);
  const room = Math.min(len * .42, (Math.abs(ux) * fs * 2.6 + Math.abs(uy) * fs * .85)), o = (p, d) => [p[0] + nx * d, p[1] + ny * d], mid = o(M, off), g1 = [mid[0] - ux * room, mid[1] - uy * room], g2 = [mid[0] + ux * room, mid[1] + uy * room], a1 = mix(g1, o(A, off), e), b1 = mix(g2, o(B, off), e), tick = 9 * e;
  s.p.setAttribute('d', `M${P2(g1)}L${P2(a1)}M${P2(g2)}L${P2(b1)}M${P2([a1[0] - nx * tick, a1[1] - ny * tick])}L${P2([a1[0] + nx * tick, a1[1] + ny * tick])}M${P2([b1[0] - nx * tick, b1[1] - ny * tick])}L${P2([b1[0] + nx * tick, b1[1] + ny * tick])}`);
  put(s, lab[0], lab[1], text);
}
function put(s, x, y, text, side = 'middle') { s.t.setAttribute('x', x.toFixed(1)); s.t.setAttribute('y', y.toFixed(1)); s.t.style.textAnchor = side; if (s.t.textContent !== text) s.t.textContent = text; }
function leader(id, from, dx, dy, text, grow, halo) {
  const s = piece(id); if (!show(s, grow)) return; const A = px(from), e = ease(grow), sc = W < 760 ? .72 : 1, K = [A[0] + dx * sc, A[1] + dy * sc], d = dx < 0 ? -1 : 1, E = [K[0] + d * 22, K[1]], cut = clamp(e * 1.4), line = `M${P2(A)}L${P2(mix(A, K, cut))}${e > .7 ? 'L' + P2(mix(K, E, (e - .7) / .3)) : ''}`;
  s.p.setAttribute('d', line); s.h.setAttribute('d', line); s.h.style.stroke = halo; put(s, E[0] + d * 8, E[1], text, d < 0 ? 'end' : 'start');
}
const box = new Vector3();
function annotate(dt, intro3) {
  const c = cur, C = px(v.set(0, 0, 0)).slice(); let rest = 0; const auto = dims && user.zoom < 1.3 ? clamp((intro - .55) / .45) : 0;
  for (let ax = 0; ax < 3; ax++) {
    const s = piece('d' + ax), hero = y < steps[1].top - H * .2; let g = c['d' + ax] * (hero ? auto : 1), best = null;
    if (g > .004) for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const o = [0, 1, 2].filter(n => n !== ax); a.copy(HALF); a.setComponent(o[0], i * HALF.getComponent(o[0])); a.setComponent(o[1], j * HALF.getComponent(o[1])); b.copy(a); a.setComponent(ax, -HALF.getComponent(ax));
      const A = px(a), B = px(b), mx = (A[0] + B[0]) / 2 - C[0], my = (A[1] + B[1]) / 2 - C[1], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nx = -(B[1] - A[1]) / L, ny = (B[0] - A[0]) / L, out = mx * nx + my * ny, sg = out < 0 ? -1 : 1, score = Math.abs(out) + (ax === 1 ? sg * nx * 60 : -sg * ny * 60);
      if (!best || score > best.score) best = { A, B, L, nx: nx * sg, ny: ny * sg, score };
    }
    const long = best ? clamp((best.L - 105) / 40) : 0; if (!show(s, g * long)) { s.now = null; continue; }
    // glide to another edge of the box instead of jumping there
    const want = [...best.A, ...best.B, best.nx, best.ny]; if (!s.now) s.now = want; else { const jump = Math.hypot(want[0] - s.now[0], want[1] - s.now[1]), k = s.side !== best.nx > 0 || jump > 30 ? 1 - Math.exp(-(dt || .016) * 12) : 1; for (let q = 0; q < 6; q++) { const d = want[q] - s.now[q]; s.now[q] += d * k; if (k < 1) rest = Math.max(rest, Math.abs(d) * .01); } }
    s.side = best.nx > 0; const n = s.now; span(s, [n[0], n[1]], [n[2], n[3]], n[4], n[5], 26 + 28 * Math.abs(n[4]), fmt(SIZE[ax]), g * long);
  }
  const Y = 'var(--yellow)', w = '#fff', near = W < 760;
  leader('mt', box.set(TOP.x, TOP.y + 3 + c.u * OUT, TOP.z), 58, -84, '1/4"-20', c.mt, Y); leader('ms', box.set(SIDE.x - 9 + c.u * OUT, SIDE.y, SIDE.z), 58, 96, '1/4"-20', c.ms, Y);
  leader('shoe', box.set(68, 44.4, 9.3), 54, -150, fmt(18.8), c.shoe, Y);
  { const s = piece('m90'); if (show(s, c.m90)) { const A = px(a.set(-56.6, -17.5, 38)), B = px(b.set(33.4, -17.5, 38)); span(s, A, B, 0, 1, 0, fmt(90), c.m90); } }
  { const s = piece('m9'), A = px(box.set(77, 12.2, -1.3)), E = px(a.set(77, 12.2, near ? -42 : -50)); if (show(s, c.m9)) { const e = ease(c.m9), d = `M${P2(A)}L${P2(mix(A, E, e))}`; s.p.setAttribute('d', d); s.h.setAttribute('d', d); s.h.style.stroke = w; put(s, E[0] + 8, E[1], 'Ø ' + fmt(9), 'start'); } }
  leader('m65', box.set(TOP.x, 30, TOP.z - 2), 1, near ? -92 : -118, 'Ø ' + fmt(6.5), c.m65, w);
  { const s = piece('m188'); if (show(s, c.m188)) { const A = px(a.set(77, 50, 0)), B = px(b.set(77, 50, 18.8)); span(s, A, B, 1, 0, near ? 30 : 40, '', c.m188); put(s, (A[0] + (near ? 30 : 40)) + 14, (A[1] + B[1]) / 2, fmt(18.8), 'start'); } }
  return rest;
}
