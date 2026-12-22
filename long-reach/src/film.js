// The film: every number that moves is a track over the scroll position, the sizes of the holder included.
import { WebGLRenderer, Scene, PerspectiveCamera, MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial, Mesh, Group, CylinderGeometry, BoxGeometry, BufferGeometry, Float32BufferAttribute, LineSegments, Vector3, ShaderMaterial, ACESFilmicToneMapping, DoubleSide } from 'three';
import { $, $$, clamp, ease, still, fmt, onUnit } from './util.js';
import { holder, screw, derive, turnOf, DEF, KNOB } from './holder.js';
import { Live, plastic, light, lines, desk } from './parts.js';

const PI = Math.PI, FLAT = PI / 2 - .0004, LAYERS = 250, HIGH = 50, MID = [-9.5, -17.5]; // the holder lies on its side when it is printed, 50 mm high
// The camera move. Each line is one place it passes: chapter, screens after the chapter's top, then the view.
// th turn, ph tilt, w/h millimetres in view, at look-at point, fov lens. The path between them is one curve, so it never stops and starts.
const PATH = [
  ['hero', 0, { th: -.4, ph: .2, w: 236, h: 200, at: [2, -74, 0], fov: 18, area: 'hero' }],
  ['reach', .06, { th: 0, ph: .012, w: 176, h: 140, at: [14, -36, 0], fov: 5, area: 'side' }], ['reach', .6, {}],
  ['control', .12, { th: -.62, ph: .42, w: 214, h: 150, at: [16, -30, 0], fov: 16 }],
  ['control', .75, { th: -1.02, ph: .62, w: 226, h: 170 }], ['control', 1.2, { th: -.95, ph: .5, w: 214, h: 176 }], ['control', 1.75, { th: -.5, ph: .22, w: 232, h: 178 }],
  ['size', 0, { th: 0, ph: 0, w: 188, h: 122, at: [-9.5, -23, 0], fov: 2.5, area: 'draw' }], ['size', .3, {}],
  ['size', .66, { ph: FLAT, w: 188, h: 96, at: [-9.5, 0, 0] }], ['size', .9, {}],
  ['print', -.1, { th: .55, ph: .42, w: 224, h: 176, at: [0, -8, 0], fov: 18, area: 'print' }],
  ['print', 1.2, { th: 1, ph: .36 }],
  ['settings', .05, { th: 1.2, ph: .32 }], ['settings', 1.05, { th: 1.6, ph: .28, w: 206, h: 160 }],
];
const HERO = { screw_reach: 60, desk_max: 34, seat_round: 4, width: 50 };
// Everything else that moves, on the same scale: [chapter, screens, value]
const PLAYS = {
  hp: [['hero', .12, 1], ['reach', -.3, 0]], // headphones
  tab: [['reach', .62, 1], ['reach', 1.12, 0]], // desk
  ord: [['reach', -.12, 0], ['reach', .14, 1], ['reach', .5, 1], ['reach', .76, 0]], mr: [['reach', -.05, 0], ['reach', .2, 1], ['reach', .5, 1], ['reach', .76, 0]], // an ordinary screw, and how far in this one sits
  // the sizes of the holder itself
  screw_reach: [['hero', 0, 60], ['control', .1, 60], ['control', .4, 105], ['control', .85, 105], ['control', 1.1, 60], ['size', -.55, 60], ['size', -.12, 42]],
  round: [['control', .42, 2], ['control', .68, 25], ['size', -.55, 25], ['size', -.12, 2]],
  seat_round: [['hero', 0, 4], ['control', .7, 4], ['control', .96, 21], ['size', -.55, 21], ['size', -.12, 0]],
  width: [['control', .98, 50], ['control', 1.24, 80], ['size', -.55, 80], ['size', -.12, 50]],
  desk_max: [['hero', 0, 34], ['control', 1.26, 34], ['control', 1.52, 52], ['size', -.55, 52], ['size', -.12, 32]],
  tip: [['hero', 0, 26], ['control', 1.26, 26], ['control', 1.52, 42], ['size', -.55, 42], ['size', -.12, 27]],
  // drawings: from the side, then from above
  s1: [['size', -.1, 0], ['size', .06, 1], ['size', .32, 1], ['size', .42, 0]], s2: [['size', -.04, 0], ['size', .12, 1], ['size', .32, 1], ['size', .42, 0]], s3: [['size', .54, 0], ['size', .68, 1], ['size', .92, 1], ['size', 1.06, 0]],
  // the two parts lift, turn and land on the plate, where they fade to an outline. Then they are printed once, from the first layer.
  turn: [['print', -1.02, 0], ['print', -.5, 1]], lift: [['print', -1.06, 0], ['print', -.8, 70], ['print', -.6, 56], ['print', -.4, 0]],
  bed: [['print', -.85, 0], ['print', -.55, 1]], solid: [['print', -.4, 1], ['print', -.16, 0]], ghost: [['print', -.42, 0], ['print', -.24, 1], ['print', -.14, 1], ['print', .02, 0]],
  clip: [['print', .14, .004], ['print', 1.12, 1]], pr: [['print', .08, 0], ['print', .1, 1]],
};
const REST = { hero: 0, reach: .3, control: .6, size: .15, print: 1.15 }; // where a chapter rests when motion is switched off
const CAM = ['th', 'ph', 'ht', 'x', 'y', 'z', 'ox', 'oy', 'fov'], PLAY = Object.keys(PLAYS), ALL = [...CAM, ...PLAY], SIZES = ['screw_reach', 'round', 'seat_round', 'width', 'desk_max'];

const film = $('#film'), stage = $('#stage'), canvas = $('#view'), svg = $('#lines'), count = $('#layer'), live = Object.fromEntries($$('[data-live]').map(e => [e.dataset.live, { row: e, out: $('dd', e) }]));
let renderer, scene, camera, W = 1, H = 1, tracks, ready = false, visible = true, moving = true, last = 0, y = 0, intro = 0, sway = 1, swayAt = 0;
let body, bolt, bodyGeo, boltGeo, mat, ghosts, rim, depths, wood, cans, canLines, ordinary, plate, plateLines, nozzle, path, D = derive({ ...DEF, ...HERO }), made = '';
const uni = { clip: { value: 999 }, cap: { value: 0 } };
const cur = {}, goal = {}, user = { th: 0, ph: 0, zoom: 1 }, uGoal = { th: 0, ph: 0, zoom: 1 }, mouse = [0, 0], lean = { v: 0 };
export const state = cur;
export let steps = [];

/* ---------- tracks: monotone cubic curves, continuous in position and speed, never overshooting ---------- */
function areaOf(name) {
  const wide = W > 760 && W > H, title = $('.hero h1');
  if (name === 'hero') { if (!wide) return [-.02, -.17, .92, .42]; const top = title.offsetTop, bar = 70, broad = clamp((W / H - 1.5) / .28); return [.15 - broad * .11, ((top + bar) / 2 - H / 2) / H + .02 + broad * .045, .5, (top - bar) / H * (1.02 - broad * .04)]; } // on a broad screen the model sits lower and closer to the text
  if (!wide) return { side: [0, -.2, .9, .36], draw: [0, -.19, .62, .34], print: [0, -.2, .94, .34] }[name];
  return { side: [.21, .01, .5, .8], draw: [.215, .01, .45, .7], print: [.2, .02, .58, .84] }[name];
}
export function layout() {
  W = stage.clientWidth; H = stage.clientHeight; const base = film.getBoundingClientRect().top + scrollY;
  steps = $$('.step').map(el => { const top = el.getBoundingClientRect().top + scrollY - base, h = el.offsetHeight; return { el, name: el.dataset.step, top: base + top, hold: Math.max(1, h - H), pane: $('.pane', el) }; });
  const by = Object.fromEntries(steps.map(s => [s.name, s])), at = (n, p) => by[n].top + p * H, raw = Object.fromEntries(ALL.map(k => [k, []])); let v = {};
  for (const [n, p, view] of PATH) { v = { ...v, ...view }; const [ox, oy, fx, fy] = areaOf(v.area), val = { ...v, x: v.at[0], y: v.at[1], z: v.at[2], ox, oy, ht: Math.log(Math.max(v.h / fy, v.w / fx * H / W)) }; for (const c of CAM) raw[c].push([at(n, p), val[c]]); }
  for (const p of PLAY) raw[p] = PLAYS[p].map(([n, s, x]) => [at(n, s), x]);
  tracks = {}; for (const p of ALL) tracks[p] = curve(raw[p]);
  if (renderer) { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, W < 760 ? 2.5 : 2)); renderer.setSize(W, H, false); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); }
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
  if (still.matches) { const s = [...steps].reverse().find(s => y > s.top - H / 2) || steps[0]; c = s.top + (s.name === 'size' ? [.15, .8][(y - s.top) / H < .5 ? 0 : 1] : s.name === 'control' ? [.44, .7, .97, 1.55][clamp(Math.floor((y - s.top) / H / .45), 0, 3)] : REST[s.name] ?? .05) * H; } // motion off: a few resting views
  for (const p of ALL) { goal[p] = tracks[p](c); if (jump && cur[p] === undefined) cur[p] = goal[p]; }
  moving = true;
}
export function scrollTo3D(pos) { const dy = pos - y; y = pos; const keep = Math.exp(-Math.abs(dy) / 320); uGoal.th *= keep; uGoal.ph *= keep; uGoal.zoom = 1 + (uGoal.zoom - 1) * keep; if (Math.abs(dy) > .5) press(null); aim(); }

/* ---------- the scene ---------- */
export function start(done) {
  try { renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { console.warn('3D view unavailable, showing still images.', e); stage.classList.add('fail'); return; }
  renderer.toneMapping = ACESFilmicToneMapping; scene = new Scene(); camera = new PerspectiveCamera(18, 1, 50, 4000); light(renderer, scene, camera, 0xdfe7ff);
  mat = plastic(); cutaway(mat); bodyGeo = new Live(); boltGeo = new Live(); body = new Group(); bolt = new Group(); depths = []; rim = rimMaterial(); const hide = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide, transparent: true });
  ghosts = []; for (const [g, geo] of [[body, bodyGeo], [bolt, boltGeo]]) { const solid = new Mesh(geo, mat), d = new Mesh(geo, hide), o = new Mesh(geo, rim); solid.renderOrder = 2; d.renderOrder = 1; o.renderOrder = 3; for (const m of [solid, d, o]) m.frustumCulled = false; g.add(solid, d, o); g.solid = solid; depths.push(d); ghosts.push(o); }
  wood = desk(330, 520, 0xffffff); wood.shape(26, 44); scene.add(body, bolt, wood, headphones(), ordinaryScrew(), bed());
  for (const p of PLAY) cur[p] ??= 0; layout(); warm(); ready = true; stage.classList.add('live'); draw(0); done?.();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; moving = true; }).observe(stage); controls();
}
// everything is drawn once while the page opens, so that nothing has to be prepared during the scroll
function warm() { draw(0); const all = [plate, plateLines, nozzle, ordinary, cans, wood, ...depths, ...ghosts], was = all.map(o => o.visible); all.forEach(o => { o.visible = true; }); renderer.render(scene, camera); const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); all.forEach((o, i) => { o.visible = was[i]; }); }

// While the parts are being printed the shader cuts them at the current layer and draws the real infill pattern, a gyroid, on the cut.
function cutaway(m) {
  m.onBeforeCompile = s => {
    s.uniforms.uClip = uni.clip; s.uniforms.uCap = uni.cap;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float uClip, uCap;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vAt.y > uClip) discard;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (uCap > .5) {
          if (!gl_FrontFacing) {
            vec3 d = normalize(vAt - cameraPosition), q = cameraPosition + d * ((uClip - cameraPosition.y) / d.y), g = q * .74;
            float f = abs(sin(g.x) * cos(g.y) + sin(g.y) * cos(g.z) + sin(g.z) * cos(g.x)), w = fwidth(f) + .02, l = 1. - smoothstep(.2, .2 + w, f);
            gl_FragColor = vec4(mix(vec3(.03, .045, .13), vec3(.86, .9, 1.), l), 1.);
          } else gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.42, .55, 1.), smoothstep(1.1, .15, uClip - vAt.y));
        }`);
  };
}
// What waits on the plate: only the rim of the parts
const rimMaterial = () => new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uO: { value: 0 }, uClip: uni.clip }, vertexShader: 'varying vec3 vN, vP; varying float vY; void main() { vY = (modelMatrix * vec4(position, 1.)).y; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; gl_Position.z -= .00002 * gl_Position.w; }', fragmentShader: 'varying vec3 vN, vP; varying float vY; uniform float uO, uClip; void main() { if (uClip < 900. && vY < uClip) discard; float r = 1. - abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(.72, .8, 1., uO * .7 * smoothstep(.55, 1., r)); }' });

// Headphones, only as an outline: a band over the hook, two arms and two cups that hide each other
function headphones() {
  cans = new Group(); const O = [], hide = new MeshBasicMaterial({ colorWrite: false, transparent: true, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }), seg = p => { for (let i = 1; i < p.length; i++) O.push(...p[i - 1], ...p[i]); };
  const arc = (x, r) => Array.from({ length: 73 }, (_, i) => { const q = -.12 + (PI + .24) * i / 72; return [x, -83.2 + Math.sin(q) * r, Math.cos(q) * r]; }); for (const x of [-57, -23]) for (const r of [80.6, 87]) seg(arc(x, r));
  for (const x of [-57, -23]) for (const e of [0, 72]) seg([arc(x, 80.6)[e], arc(x, 87)[e]]); for (const r of [80.6, 87]) for (const e of [0, 72]) seg([arc(-57, r)[e], arc(-23, r)[e]]);
  for (const s of [-1, 1]) { const z = s * 78, ring = (d, rx, ry) => Array.from({ length: 73 }, (_, i) => { const q = i / 36 * PI; return [-40 + Math.cos(q) * rx, -122 + Math.sin(q) * ry, z + s * d]; }); for (const [d, a, b] of [[11, 24, 31], [8, 33, 41], [-6, 33, 41], [-9, 31, 38], [-20, 28, 36]]) seg(ring(d, a, b));
    for (const [d0, d1, a, b] of [[-6, 8, 33, 41], [-20, -9, 29, 37]]) { const m = new Mesh(new CylinderGeometry(1, 1, d1 - d0, 48).rotateX(PI / 2), hide); m.scale.set(a, b, 1); m.position.set(-40, -122, z + s * (d0 + d1) / 2); m.renderOrder = 6.5; cans.add(m); }
    for (const x of [-52, -28]) seg([[x, -91, z + s * 7], [x, -84.5, z + s * 7]]); }
  canLines = lines(O, 0xffffff, 2.4); canLines.renderOrder = 7; cans.add(canLines); return cans;
}
// The screw of an ordinary holder, close to the edge. It meets the slope with one side only.
function ordinaryScrew() {
  const O = [], x = 20, r = 9, top = -8.3 - (26 - 8.3) * (x + r) / 44, ring = (y, q) => { for (let i = 0; i < 48; i++) for (const j of [i, i + 1]) O.push(x + Math.cos(j / 24 * PI) * q, y, Math.sin(j / 24 * PI) * q); };
  ring(top, r); ring(top - 38, r); ring(top - 38, 14); ring(top - 50, 14); for (const [q, a, b] of [[r, top, top - 38], [14, top - 38, top - 50]]) for (const s of [-1, 1]) O.push(x + s * q, a, 0, x + s * q, b, 0); for (const s of [-1, 1]) O.push(x + s * r, top - 38, 0, x + s * 14, top - 38, 0);
  ordinary = lines(O, 0xffffff, 2.4); ordinary.material.dashed = true; ordinary.material.dashSize = 2.6; ordinary.material.gapSize = 1.8; ordinary.computeLineDistances(); ordinary.material.depthTest = false; ordinary.renderOrder = 8; return ordinary;
}
function bed() {
  const g = new Group(), low = -HIGH / 2; plate = new Mesh(new BoxGeometry(180, 1.6, 180), new MeshBasicMaterial({ color: 0x122a86, transparent: true })); plate.position.y = low - 1; const l = []; for (let i = -90; i <= 90; i += 10) l.push(-90, 0, i, 90, 0, i, i, 0, -90, i, 0, 90);
  plateLines = new LineSegments(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(l, 3)), new LineBasicMaterial({ color: 0x6d8cff, transparent: true })); plateLines.position.y = low - .15;
  const brass = new MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: .32 }), alu = new MeshStandardMaterial({ color: 0xaab3c4, metalness: .85, roughness: .38 }); nozzle = new Group(); const add = (geo, m, h) => { const o = new Mesh(geo, m); o.position.y = h; nozzle.add(o); };
  add(new CylinderGeometry(3.4, .5, 5, 32), brass, 2.5); add(new CylinderGeometry(4.6, 4.6, 4, 6), brass, 7); for (let i = 0; i < 6; i++) add(new CylinderGeometry(9, 9, 1.3, 40), alu, 10.5 + i * 3.1); add(new CylinderGeometry(3, 3, 22, 24), alu, 14.5); g.add(plate, plateLines, nozzle);
  // the outline the nozzle follows: the holder seen from the side, which is the same in every layer
  const m = holder(DEF, 8), p = []; { const c = derive(DEF); p.push([c.topL, c.topT], [-c.wall, c.topT], [-c.wall, c.seatY], [c.back + 12, c.seatY], [c.back + 8, c.seatY + 10], [c.back, c.seatY + 10], [c.back, c.underY + 5], [c.back + 8, c.underY], [-38, c.underY], [-22, c.underY - 5], [-17, c.bottomY + 8], [-42, c.bottomY + 8], [-42, c.bottomY + 12], [-47, c.bottomY + 12], [-47, c.bottomY], [c.jawL, c.bottomY], [c.jawL, -32], [4, -32], [0, -26], [0, 0], [c.topL, 0]); }
  let s = 0; path = p.map((q, i) => { const b = p[(i + 1) % p.length], o = { s, a: q, b, l: Math.hypot(b[0] - q[0], b[1] - q[1]) }; s += o.l; return o; }); path.all = s; return g;
}

/* ---------- hands on ---------- */
function press(b) { for (const e of $$('[data-view]')) e.setAttribute('aria-pressed', e === b); }
function controls() {
  let id = null, x = 0, yy = 0; const PRESET = { side: [0, 0], front: [-PI / 2, .06], below: [-.5, -.75], top: [0, 1.5] };
  const turn = (a, b) => { uGoal.th += a; uGoal.ph = clamp(goal.ph + uGoal.ph + b, -1.3, 1.5) - goal.ph; press(null); moving = true; sway = Math.min(sway, .999); };
  const zoom = d => { uGoal.zoom = clamp(uGoal.zoom * (d > 0 ? 1.25 : .8), .7, 2.6); moving = true; };
  canvas.addEventListener('pointerdown', e => { if (e.button) return; id = e.pointerId; x = e.clientX; yy = e.clientY; canvas.setPointerCapture(id); sway = Math.min(sway, .999); stage.classList.add('held'); });
  canvas.addEventListener('pointermove', e => { if (e.pointerId !== id) return; turn((e.clientX - x) * -.0075, e.pointerType === 'touch' ? 0 : (e.clientY - yy) * .006); x = e.clientX; yy = e.clientY; });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { id = null; });
  if (matchMedia('(hover: hover)').matches && !still.matches) stage.parentElement.addEventListener('pointermove', e => { mouse[0] = e.clientX / W * 2 - 1; mouse[1] = e.clientY / H * 2 - 1; moving = true; }, { passive: true });
  canvas.addEventListener('keydown', e => { const a = { ArrowLeft: [-.2, 0], ArrowRight: [.2, 0], ArrowUp: [0, .15], ArrowDown: [0, -.15] }[e.key]; if (a) { turn(...a); e.preventDefault(); e.stopPropagation(); } else if (e.key === '+' || e.key === '=') zoom(1); else if (e.key === '-') zoom(-1); });
  for (const b of $$('[data-zoom]')) b.addEventListener('click', () => zoom(+b.dataset.zoom));
  for (const b of $$('[data-view]')) b.addEventListener('click', () => { const [t, p] = PRESET[b.dataset.view]; uGoal.th = t - goal.th + Math.round((user.th + goal.th - t) / (2 * PI)) * 2 * PI; uGoal.ph = p - goal.ph; press(b); moving = true; sway = Math.min(sway, .999); });
  onUnit(() => { moving = true; made = ''; });
}

/* ---------- each frame: everything glides towards its goal ---------- */
const m = { x: 0, y: 0 };
export function tick(t, velocity) {
  const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; if (!ready || !visible) return;
  const printing = cur.clip < .999 && cur.pr > .5 || sway > .001 && y < H; if (!moving && !printing && intro >= 1) return;
  const snap = still.matches, k = snap ? 1 : 1 - Math.exp(-dt * 9), k2 = snap ? 1 : 1 - Math.exp(-dt * 7); let rest = 0;
  for (const p of ALL) { const d = goal[p] - cur[p]; cur[p] += Math.abs(d) < 1e-5 ? d : d * k; rest = Math.max(rest, Math.abs(d)); }
  for (const p of ['th', 'ph', 'zoom']) { const d = uGoal[p] - user[p]; user[p] += d * k2; rest = Math.max(rest, Math.abs(d)); }
  m.x += (mouse[0] - m.x) * k2 * .5; m.y += (mouse[1] - m.y) * k2 * .5; const L = snap ? 0 : clamp(velocity * .0035, -.16, .16); lean.v += (L - lean.v) * k2; rest = Math.max(rest, Math.abs(mouse[0] - m.x), Math.abs(mouse[1] - m.y), Math.abs(L - lean.v));
  if (intro < 1) { intro = snap ? 1 : Math.min(1, intro + dt / 1.7); rest = 1; }
  // on arrival the camera swings a little by itself, to show that it can be turned; a hand on it or half a minute ends that
  if (snap) sway = 0; else if (intro >= 1) { swayAt += dt; if (sway < 1 || swayAt > 30) sway *= Math.exp(-dt * 3); }
  rest = Math.max(rest, draw(dt, t)); moving = rest > .0006;
}
// rebuilds the holder when one of its sizes has changed
function sizes() {
  const c = cur, key = SIZES.map(s => c[s].toFixed(2)).join(); if (key === made) return; made = key; const p = { ...DEF, screw_reach: c.screw_reach, desk_max: c.desk_max, desk_min: Math.min(17, c.desk_max - 12), seat_round: c.seat_round, width: c.width, top_end_round: c.round, jaw_end_round: c.round };
  D = derive(p); bodyGeo.set(holder(p, 40)); boltGeo.set(screw(p, 40));
  for (const s of SIZES) if (live[s]) { const q = tracks[s], x = y, on = Math.abs(goal[s] - c[s]) > .12; live[s].row.classList.toggle('on', on); const t = s === 'desk_max' ? `17–${fmt(c[s], 0)}` : fmt(c[s] < .1 ? 0 : c[s], 0); if (live[s].out.textContent !== t) live[s].out.textContent = t; }
}
const A3 = new Vector3();
function draw(dt, t = 0) {
  const c = cur, i = 1 - (1 - intro) ** 4, flat = clamp(1 - (c.fov - 2.5) / 12), hand = (1 - flat) * .05, idle = Math.sin(swayAt * .8) * .2 * sway * clamp(1 - (y - steps[0].top) / (H * .5));
  const th = c.th + user.th + m.x * hand + idle + lean.v * (1 - flat) - (1 - i) * 1.1, ph = clamp(c.ph + user.ph + m.y * hand * .6 + (1 - i) * .3, -1.3, FLAT); let ht = Math.exp(c.ht) / user.zoom * (1 + (1 - i) * .35);
  sizes(); const dist = ht / 2 / Math.tan(c.fov / 2 * PI / 180), q = Math.cos(ph); camera.fov = c.fov; camera.aspect = W / H; camera.near = Math.max(8, dist - 480); camera.far = dist + 700;
  const cy = c.y + c.lift * .5; camera.position.set(c.x + dist * q * Math.sin(th), cy + dist * Math.sin(ph), c.z + dist * q * Math.cos(th)); camera.lookAt(c.x, cy, c.z); camera.setViewOffset(W, H, -c.ox * W, -c.oy * H, W, H); camera.updateMatrixWorld();
  // from the desk to the plate
  const e = c.turn, a = -PI / 2 * e, tipY = -c.tip; body.rotation.x = a; A3.set(MID[0], MID[1], 0).applyEuler(body.rotation); body.position.set(MID[0] * (1 - e) - A3.x, MID[1] * (1 - e) - A3.y + c.lift, 24.5 * e - A3.z);
  bolt.position.set(D.screw_reach * (1 - e) + 29.5 * e, (tipY - KNOB - D.screwL) * (1 - e) - HIGH / 2 * e + c.lift * 1.25, -38 * e); bolt.rotation.y = turnOf(D, tipY) * (1 - e);
  const lit = c.pr > .5 ? 1 : c.solid; mat.opacity = lit; body.solid.visible = bolt.solid.visible = lit > .01; for (const o of ghosts) o.visible = c.ghost > .01; rim.uniforms.uO.value = c.ghost; for (const d of depths) d.visible = c.pr <= .5 && (c.ghost > .01 || lit < .995);
  const hp = clamp(c.hp); cans.visible = hp > .01; canLines.material.opacity = hp * hp * i; cans.position.y = (1 - hp) * 46; const tab = clamp(c.tab); wood.visible = tab > .01; wood.mat.opacity = .62 * tab * i; wood.edge.opacity = tab * i; wood.position.x = (1 - tab) * 60; ordinary.visible = c.ord > .01; ordinary.material.opacity = clamp(c.ord) * (1 - clamp((Math.abs(user.th) + Math.abs(user.ph)) * 1.5)); ordinary.position.y = (1 - clamp(c.ord)) * -26;
  const on = c.pr > .5 && c.clip < .999; uni.clip.value = on ? -HIGH / 2 + c.clip * HIGH : 999; uni.cap.value = on ? 1 : 0;
  plate.visible = plateLines.visible = c.bed > .01; plate.material.opacity = plateLines.material.opacity = clamp(c.bed); plate.scale.setScalar(.7 + .3 * clamp(c.bed)); plateLines.scale.copy(plate.scale);
  let busy = 0; nozzle.visible = c.pr > .5 && c.clip < .9995;
  if (nozzle.visible) { const turn = still.matches ? .1 : (t / 1000 * .3) % 1, k = dt ? 1 - Math.exp(-dt * 14) : 1; let nx, nz; if (turn > .84 && c.clip < .88) { const g = (turn - .84) / .16 * 2 * PI, r = c.clip * HIGH < KNOB ? 15.6 : 11.4; nx = 29.5 + Math.cos(g) * r; nz = -38 + Math.sin(g) * r; } else { const s = (c.clip < .88 ? turn / .84 : turn) * path.all, o = path.findLast(o => o.s <= s) || path[0], f = (s - o.s) / o.l; nx = o.a[0] + (o.b[0] - o.a[0]) * f - MID[0]; nz = 24.5 - (o.a[1] + (o.b[1] - o.a[1]) * f - MID[1]); }
    nozzle.position.x += (nx - nozzle.position.x) * k; nozzle.position.z += (nz - nozzle.position.z) * k; nozzle.position.y = -HIGH / 2 + c.clip * HIGH + clamp((c.clip - .97) / .03) * 60; busy = still.matches ? 0 : 1; }
  if (count) { const n = String(clamp(Math.round((c.pr > .5 ? c.clip : 0) * LAYERS), 0, LAYERS)); if (count.textContent !== n) count.textContent = n; }
  renderer.render(scene, camera); annotate(); return busy;
}

/* ---------- dimension lines that draw themselves ---------- */
const v = new Vector3(), slot = {}, NS = 'http://www.w3.org/2000/svg', px = (x, y, z = 0) => { v.set(x, y, z).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
function piece(id) { if (slot[id]) return slot[id]; const g = document.createElementNS(NS, 'g'), h = document.createElementNS(NS, 'path'), p = document.createElementNS(NS, 'path'), t = document.createElementNS(NS, 'text'); h.setAttribute('class', 'thin'); g.append(h, p, t); svg.append(g); return slot[id] = { g, h, p, t }; }
const mix = (A, B, t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], P2 = p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
function show(s, g) { const o = clamp(g * 1.6); s.g.style.opacity = o.toFixed(3); s.g.style.display = o < .004 ? 'none' : ''; return o >= .004; }
function put(s, x, y, text, side = 'middle') { s.t.setAttribute('x', clamp(x, 34, W - 34).toFixed(1)); s.t.setAttribute('y', y.toFixed(1)); s.t.style.textAnchor = side; if (s.t.textContent !== text) s.t.textContent = text; }
// a line from A to B, moved out by `off`, that grows from its middle and leaves room for its number; thin lines lead back to the part
function span(id, A, B, nx, ny, off, text, grow, beside) {
  const s = piece(id); if (!show(s, grow)) return; const e = ease(grow), o = p => [p[0] + nx * off, p[1] + ny * off], a = o(A), b = o(B), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, fs = W < 760 ? 18 : clamp(W * .017, 18, 26), M = mix(a, b, .5), tight = !beside && Math.abs(ux) > .7 && L < fs * 5, room = beside || tight ? 0 : Math.min(L * .42, Math.abs(ux) * fs * 2.3 + Math.abs(uy) * fs * .85), g1 = [M[0] - ux * room, M[1] - uy * room], g2 = [M[0] + ux * room, M[1] + uy * room], a1 = mix(g1, a, e), b1 = mix(g2, b, e), k = 8 * e;
  s.p.setAttribute('d', `M${P2(g1)}L${P2(a1)}M${P2(g2)}L${P2(b1)}M${P2([a1[0] - nx * k, a1[1] - ny * k])}L${P2([a1[0] + nx * k, a1[1] + ny * k])}M${P2([b1[0] - nx * k, b1[1] - ny * k])}L${P2([b1[0] + nx * k, b1[1] + ny * k])}`);
  s.h.setAttribute('d', `M${P2(A)}L${P2(mix(A, a, e))}M${P2(B)}L${P2(mix(B, b, e))}`); beside ? put(s, M[0] + beside * 16, M[1], text, beside > 0 ? 'start' : 'end') : put(s, M[0] + (tight ? nx * fs : 0), M[1] + (tight ? ny * fs : 0), text);
}
function leader(id, A, dx, dy, text, grow) { const s = piece(id); if (!show(s, grow)) return; const e = ease(grow), k = W < 760 ? .6 : 1, K = [A[0] + dx * k, A[1] + dy * k], d = dx < 0 ? -1 : 1, E = [K[0] + d * 18, K[1]], c = clamp(e * 1.4); s.p.setAttribute('d', `M${P2(A)}L${P2(mix(A, K, c))}${e > .7 ? 'L' + P2(mix(K, E, (e - .7) / .3)) : ''}`); put(s, E[0] + d * 8, E[1], text, d < 0 ? 'end' : 'start'); }
function annotate() {
  const c = cur, tall = !(W > 760 && W > H), low = -c.tip - KNOB - D.screwL, u = tall ? .6 : 1; const g = 1 - clamp((Math.abs(user.th) + Math.abs(user.ph)) * 1.5);
  span('reach', px(0, low), px(D.screw_reach, low), 0, 1, 34 * u, fmt(D.screw_reach, 0), c.mr * g); leader('ord', px(6, -66), -54, tall ? 30 : 60, 'Most holders', c.ord * g);
  span('len', px(D.back, D.bottomY), px(D.jawL, D.bottomY), 0, 1, (tall ? 62 : 92), fmt(143, 0), c.s1); span('hi', px(D.back, D.topT), px(D.back, D.bottomY), -1, 0, 34 * u, fmt(59, 0), c.s1, -1);
  span('open', px(D.topL, 0), px(D.topL, -D.desk_max), 1, 0, 46 * u, fmt(32, 0), c.s2, 1); span('in', px(0, D.topT), px(D.screw_reach, D.topT), 0, -1, 40 * u, fmt(42, 0), c.s2);
  span('w', px(D.back, 0, -25), px(D.back, 0, 25), -1, 0, 34 * u, fmt(50, 0), c.s3, -1); span('over', px(0, 12, 25), px(D.topL, 12, 25), 0, 1, 40 * u, fmt(55, 0), c.s3);
}
