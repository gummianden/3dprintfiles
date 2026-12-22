// The adjustable grip. Every end shape was rebuilt in SolidCraft; this only blends between those shapes. Loaded when its section comes near.
import {
  WebGLRenderer, Scene, PerspectiveCamera, PMREMGenerator, DirectionalLight, HemisphereLight, MeshStandardMaterial, MeshBasicMaterial, Mesh, BufferGeometry, BufferAttribute,
  Vector3, ACESFilmicToneMapping, DoubleSide, AlwaysStencilFunc, NotEqualStencilFunc, ReplaceStencilOp, KeepStencilOp, IncrementStencilOp,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { $, $$, clamp, fmt, onUnit, still } from './util.js';

const root = $('#lab'), stage = $('.lab-stage'), canvas = $('#tune'), svg = $('#tune-lines'), rows = $$('.knob'), PI = Math.PI, NS = 'http://www.w3.org/2000/svg';
// CAD millimetres (x out from the camera, y back, z up from the table) to the scene
const C = [56.595, 10.13, 55.205], at = (x, y, z) => new Vector3(x - C[0], z - C[2], C[1] - y);
const FRONT = [.0, .06], SIDE = [PI / 2, .05], ABOVE = [0, 1.42], HALF = [.5, .32];
// view, ends of the measured line for a value, side of the line the number sits on
const SHOW = {
  arm_gap: [FRONT, v => [at(0, -28, 40), at(v, -28, 40)], [0, 1]],
  table_clearance: [FRONT, v => [at(74, -14, 0), at(74, -14, v)], [-1, 0], true],
  grip_shift: [SIDE, v => [at(134, 10, 108), at(134, 10 + v, 108)], [0, -1]],
  arm_thickness: [FRONT, (v, a) => [at(30, -8, a.arm_height - v / 2), at(30, -8, a.arm_height + v / 2)], [-1, 0]],
  arm_width: [ABOVE, v => [at(38, 10 - v / 2, 90), at(38, 10 + v / 2, 90)], [-1, 0]],
  arm_height: [FRONT, v => [at(40, -8, 0), at(40, -8, v)], [-1, 0], true],
  joint_height: [FRONT, (v, a) => [at(a.arm_gap - 3, -12, a.joint_top - v), at(a.arm_gap - 3, -12, a.joint_top)], [-1, 0]],
  joint_width: [ABOVE, (v, a) => [at(a.arm_gap - 4, 10 - v / 2, 92), at(a.arm_gap - 4, 10 + v / 2, 92)], [-1, 0]],
  joint_top: [FRONT, (v, a) => [at(a.arm_gap - 6, -12, 0), at(a.arm_gap - 6, -12, v)], [-1, 0], true],
  blend_length: [HALF, (v, a) => [at(a.arm_gap - v, -10, 96), at(a.arm_gap, -10, 96)], [0, -1]],
  screwdriver_hole: [SIDE, v => [at(136, 6.8 - v / 2, 67.4), at(136, 6.8 + v / 2, 67.4)], [0, 1]],
};
let renderer, scene, camera, part, ghost, mask, data, W = 1, H = 1, live = false, seen = false, moving = true, last = 0, active = 'arm_gap', touched = false, grow = 0, dirty = true;
const now = {}, want = {}, cam = { th: .35, ph: .2 }, user = { th: 0, ph: 0 }, uWant = { th: 0, ph: 0 };

async function read() {
  const r = await fetch('assets/model/tune.bin'), b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n;
  m.P = new Int16Array(b, o + m.pos, m.count * 3); m.N = new Int8Array(b, o + m.nor, m.count * 3); m.I = new Uint16Array(b, o + m.index, m.indices);
  for (const p of Object.values(m.params)) for (const t of p.t) { t.i = new Uint16Array(b, o + t.i, t.n); t.p = new Int16Array(b, o + t.p, t.n * 3); t.q = new Int8Array(b, o + t.q, t.n * 3); }
  return m;
}
// waits for a moment with time to spare, so that starting up never shows as a stutter in the scrolling
const calm = () => new Promise(r => window.requestIdleCallback ? requestIdleCallback(r, { timeout: 400 }) : setTimeout(r, 30));
export function prepare() {
  // the heavy part of starting up happens while the page is still opening, before anyone scrolls
  const started = (async () => { for (let i = 0; i < 20 && !$('#stage').classList.contains('live'); i++) await new Promise(r => setTimeout(r, 100)); renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true }); renderer.toneMapping = ACESFilmicToneMapping; scene = new Scene(); camera = new PerspectiveCamera(9, 1, 100, 4000); const pm = new PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .08).texture; scene.environmentIntensity = .5; pm.dispose(); })(); started.catch(() => {});
  const go = async () => {
    try {
      await started; data = await read(); await calm();
    } catch (e) { console.warn('Adjustable grip unavailable, showing the picture.', e); return; }
    
    const key = new DirectionalLight(0xffffff, 2.9), rim = new DirectionalLight(0xffffff, 3); key.position.set(-1.1, 1.5, 1.2); rim.position.set(1.6, .7, -1.2); camera.add(key, rim); scene.add(camera, new HemisphereLight(0xffffff, 0xffffff, .3));
    const G = () => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(Float32Array.from(data.P, x => x / 200), 3)); g.setAttribute('normal', new BufferAttribute(Float32Array.from(data.N, x => x / 127), 3)); g.setIndex(new BufferAttribute(data.I, 1)); return g; };
    part = new Mesh(G(), new MeshStandardMaterial({ color: 0x0e0e10, roughness: .54, side: DoubleSide }));
    await calm();
    // the original as a yellow outline that stays visible on top: first its shape in the stencil, then a slightly swollen copy everywhere else
    const g0 = G(), sum = new Map(), g1 = g0.clone(), k = i => data.P[i * 3] + ',' + data.P[i * 3 + 1] + ',' + data.P[i * 3 + 2]; for (let i = 0; i < data.count; i++) { const s = sum.get(k(i)) || [0, 0, 0]; for (let q = 0; q < 3; q++) s[q] += data.N[i * 3 + q]; sum.set(k(i), s); }
    const n1 = g1.attributes.normal; for (let i = 0; i < data.count; i++) { const s = sum.get(k(i)), l = Math.hypot(...s) || 1; n1.setXYZ(i, s[0] / l, s[1] / l, s[2] / l); }
    mask = new Mesh(g0, new MeshBasicMaterial({ colorWrite: false, depthTest: false, depthWrite: false, side: DoubleSide, stencilWrite: true, stencilRef: 1, stencilFunc: AlwaysStencilFunc, stencilZPass: ReplaceStencilOp }));
    const line = new MeshBasicMaterial({ color: 0xf4b400, depthTest: false, depthWrite: false, side: DoubleSide, toneMapped: false, stencilWrite: true, stencilRef: 1, stencilFunc: NotEqualStencilFunc, stencilFail: KeepStencilOp, stencilZPass: KeepStencilOp });
    line.onBeforeCompile = s => { s.vertexShader = 'attribute vec3 normal2;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal2 * .62;'); }; g1.setAttribute('normal2', n1); ghost = new Mesh(g1, line);
    mask.renderOrder = 2; ghost.renderOrder = 3; for (const m of [part, mask, ghost]) m.frustumCulled = false; scene.add(part, mask, ghost); await calm(); await renderer.compileAsync(scene, camera); await calm();
    for (const [n, p] of Object.entries(data.params)) now[n] = want[n] = p.def; wire(); size(); await calm(); now.arm_gap += .2; draw(); now.arm_gap -= .2; const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); await calm(); draw(); live = true; root.classList.add('ready'); if (Object.keys(SHOW).some(n => !data.params[n])) console.warn('missing shape');
  };
  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); go(); } }, { rootMargin: '3000px' }).observe(root);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; moving = true; }).observe(stage);
}
export function size() { if (!renderer) return; W = stage.clientWidth; H = stage.clientHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(W, H, false); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); moving = true; }

/* ---------- controls ---------- */
const row = n => rows.find(r => r.dataset.name === n), val = (n, v) => `${n === 'grip_shift' && v > .04 ? '+' : ''}${fmt(Math.abs(v) < .04 ? 0 : v, 1).replace('-', '\u2212')}`;
function mark(n) { if (active === n) return; active = n; grow = 0; uWant.th = uWant.ph = 0; for (const r of rows) r.classList.toggle('on', r.dataset.name === n); help(n); moving = true; }
function help(n) { const r = row(n); $('#tune-help').replaceChildren(Object.assign(document.createElement('code'), { textContent: n }), ' ' + $('p', r).textContent); }
function paint(n) { const r = row(n), p = data.params[n], i = $('input', r), v = want[n]; $('output', r).textContent = val(n, v); i.value = v; i.setAttribute('aria-valuetext', val(n, v)); r.classList.toggle('changed', Math.abs(v - p.def) > .04); }
function wire() {
  for (const r of rows) { const n = r.dataset.name, i = $('input', r), p = data.params[n]; i.min = p.lo; i.max = p.hi; i.step = .5; i.disabled = false; r.style.setProperty('--def', (p.def - p.lo) / (p.hi - p.lo)); if ((p.def - p.lo) % .5) i.step = .1; r.classList.toggle('on', n === active);
    i.addEventListener('input', () => { if (!touched) { touched = true; for (const q in want) if (q !== n) want[q] = data.params[q].def; Object.keys(want).forEach(q => q !== n && paint(q)); } want[n] = Math.abs(i.value - p.def) < (p.hi - p.lo) * .012 ? p.def : +i.value; mark(n); paint(n); $('#tune-reset').disabled = false; moving = true; }); i.addEventListener('focus', () => { if (i.matches(':focus-visible')) { touched = true; mark(n); } }); r.addEventListener('pointerenter', e => { if (touched && e.pointerType === 'mouse') mark(n); }); paint(n); }
  help(active); root.addEventListener('pointerdown', () => { if (!touched) { touched = true; for (const q in want) if (Math.abs(want[q] - data.params[q].def) > .01) { want[q] = data.params[q].def; paint(q); } moving = true; } });
  $('#tune-reset').addEventListener('click', () => { touched = true; for (const n in want) { want[n] = data.params[n].def; paint(n); } $('#tune-reset').disabled = true; moving = true; });
  onUnit(() => { rows.forEach(r => paint(r.dataset.name)); moving = true; });
  let id = null, x = 0, y = 0; canvas.addEventListener('pointerdown', e => { id = e.pointerId; x = e.clientX; y = e.clientY; canvas.setPointerCapture(id); }); canvas.addEventListener('pointermove', e => { if (e.pointerId !== id) return; uWant.th -= (e.clientX - x) * .0075; if (e.pointerType !== 'touch') uWant.ph += (e.clientY - y) * .006; x = e.clientX; y = e.clientY; moving = true; }); for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { id = null; });
}
// Until someone takes hold, a few values move by themselves, one after the other and only once
const DEMO = ['arm_gap', 'grip_shift', 'arm_width', 'joint_height', 'table_clearance', 'arm_gap'], TURN = 2.6; let clock = 0, before = 0;
export function play(t) {
  const dt = Math.min(.05, (t - before) / 1000 || 0); before = t; if (!live || touched || still.matches || clock >= DEMO.length * TURN) return; const b = stage.getBoundingClientRect(); if (b.top > innerHeight * .45 || b.bottom < innerHeight * .25) return;
  clock += dt; const i = Math.floor(clock / TURN); for (const n of new Set(DEMO)) { const p = data.params[n], s = i < DEMO.length - 1 && n === DEMO[i] ? Math.sin((clock / TURN % 1) * 2 * PI) : 0, v = p.def + (s > 0 ? p.hi - p.def : p.def - p.lo) * s * .9; if (Math.abs(v - want[n]) > .01) { want[n] = v; paint(n); moving = true; } } mark(DEMO[Math.min(i, DEMO.length - 1)]);
}

/* ---------- each frame ---------- */
export function tickTune(t) {
  const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; if (!live || !seen || !moving) return; const a = still.matches ? 1 : 1 - Math.exp(-dt * 9), b = still.matches ? 1 : 1 - Math.exp(-dt * 4.2); let rest = 0;
  for (const n in want) { const d = want[n] - now[n]; if (Math.abs(d) > .002) { now[n] += d * a; dirty = true; rest = 1; } }
  if (dirty) { shape(); dirty = false; } const [th, ph] = SHOW[active][0]; for (const [o, k, g, e] of [[cam, 'th', th, b], [cam, 'ph', ph, b], [user, 'th', uWant.th, a], [user, 'ph', uWant.ph, a]]) { const d = g - o[k]; o[k] += d * e; rest = Math.max(rest, Math.abs(d)); }
  if (grow < 1) { grow = still.matches ? 1 : Math.min(1, grow + dt / .7); rest = 1; } draw(); moving = rest > .0005;
}
function shape() {
  const P = part.geometry.attributes.position, N = part.geometry.attributes.normal, p = P.array, n = N.array; for (let i = 0; i < p.length; i++) { p[i] = data.P[i] / 200; n[i] = data.N[i] / 127; }
  for (const [name, m] of Object.entries(data.params)) { const v = now[name], up = v > m.def, w = up ? (v - m.def) / (m.hi - m.def) : (m.def - v) / (m.def - m.lo); if (w < .0005) continue; const t = m.t[up ? 1 : 0]; for (let j = 0; j < t.n; j++) { const i = t.i[j] * 3, q = j * 3; for (let k = 0; k < 3; k++) { p[i + k] += t.p[q + k] / 200 * w; n[i + k] += t.q[q + k] * 2 / 127 * w; } } }
  P.needsUpdate = N.needsUpdate = true;
}
const V = new Vector3(), px = p => { V.copy(p).project(camera); return [(V.x + 1) / 2 * W, (1 - V.y) / 2 * H]; };
function draw() {
  const th = cam.th + user.th, ph = clamp(cam.ph + user.ph, -1.2, 1.5), c = Math.abs(Math.cos(th)), s = Math.abs(Math.sin(th)), q = Math.cos(ph), z = Math.abs(Math.sin(ph)), h = Math.max((118 * q + (190 * s + 84 * c) * z) * 1.2, (196 * c + 92 * s) * 1.12 * H / W), D = h / 2 / Math.tan(4.5 * PI / 180), o = [14 * c, -3 * q, 0];
  camera.aspect = W / H; camera.near = D - 260; camera.far = D + 260; camera.position.set(o[0] + D * q * Math.sin(th), o[1] + D * Math.sin(ph), o[2] + D * q * Math.cos(th)); camera.lookAt(...o); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const off = Object.keys(now).some(n => Math.abs(now[n] - data.params[n].def) > .15); mask.visible = ghost.visible = off; renderer.render(scene, camera); lines();
}
let G; const mk = (t, c) => { const e = document.createElementNS(NS, t); if (c) e.setAttribute('class', c); svg.append(e); return e; };
function lines() {
  G ||= { table: mk('path', 'table'), halo: mk('path', 'halo'), p: mk('path'), t: mk('text') }; const [, f, side, table] = SHOW[active], v = now[active], free = clamp(1 - (Math.abs(user.th) + Math.abs(user.ph)) * 1.4), [A, B] = f(v, now).map(px), e = 1 - (1 - grow) ** 3, L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  svg.style.opacity = free * clamp(grow * 2); const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], ux = L > .5 ? (B[0] - A[0]) / L : 1, uy = L > .5 ? (B[1] - A[1]) / L : 0, a = [M[0] - ux * L / 2 * e, M[1] - uy * L / 2 * e], b = [M[0] + ux * L / 2 * e, M[1] + uy * L / 2 * e], k = 9, d = `M${a}L${b}M${[a[0] - uy * k, a[1] + ux * k]}L${[a[0] + uy * k, a[1] - ux * k]}M${[b[0] - uy * k, b[1] + ux * k]}L${[b[0] + uy * k, b[1] - ux * k]}`;
  G.p.setAttribute('d', d); G.halo.setAttribute('d', d); const w = side[0] ? 16 : 0, low = table && L < 54 ? 24 + L / 2 : 0; G.t.setAttribute('x', M[0] + side[0] * w); G.t.setAttribute('y', M[1] + side[1] * 30 + low); G.t.style.textAnchor = side[0] < 0 ? 'end' : side[0] > 0 ? 'start' : 'middle'; const s = val(active, Math.abs(v - want[active]) < .06 ? want[active] : v); if (G.t.textContent !== s) G.t.textContent = s;
  if (table) { const l = px(at(-30, -14, 0)), r = px(at(180, -14, 0)), m = mid => [l[0] + (r[0] - l[0]) * mid, l[1]]; G.table.setAttribute('d', `M${m(.5 - e / 2)}L${m(.5 + e / 2)}`); } else G.table.setAttribute('d', '');
}
export const tuneState = () => ({ now: { ...now }, want: { ...want }, active, touched, live });
