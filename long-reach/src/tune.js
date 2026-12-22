// "Make it fit your desk": describe the desk, change the holder, and read the numbers for the SolidCraft file. Uses the same formulas as the file.
import { WebGLRenderer, Scene, PerspectiveCamera, Mesh, Vector3, ACESFilmicToneMapping } from 'three';
import { $, $$, clamp, fmt, onUnit, still } from './util.js';
import { holder, screw, derive, turnOf, DEF, KNOB } from './holder.js';
import { Live, plastic, light, desk } from './parts.js';

const root = $('#lab'), stage = $('.lab-stage'), canvas = $('#tune'), svg = $('#tune-lines'), rows = $$('.knob'), PI = Math.PI, NS = 'http://www.w3.org/2000/svg';
const FILE = ['screw_reach', 'width', 'top_end_round', 'jaw_end_round', 'seat_round', 'hook_length', 'lip_height', 'cable_depth', 'wall'];
// lowest, highest and first value of every slider
const R = { desk: [12, 70, 26], slope: [0, 100, 0], screw_reach: [30, 120, 42], width: [40, 90, 50], top_end_round: [2, 25, 2], jaw_end_round: [2, 25, 2], seat_round: [0, 23, 0], hook_length: [45, 110, 66], lip_height: [7, 25, 10], cable_depth: [15, 45, 25], wall: [12, 30, 15] };
const SIDE = [-.12, .05], HALF = [-.75, .5], TOP = [-.35, 1.05], BELOW = [-.5, -.8], HOOK = [-1.15, .42];
// view, ends of the measured line and the side its number sits on
const SHOW = {
  desk: [SIDE, (c, n) => [[c.topL + 26, 0, 0], [c.topL + 26, -n.desk, 0]], [1, 0]], slope: [SIDE, (c, n) => [[0, -n.desk - KNOB - c.screwL - 9, 0], [n.slope, -n.desk - KNOB - c.screwL - 9, 0]], [0, 1]],
  screw_reach: [SIDE, (c, n) => [[0, -n.desk - KNOB - c.screwL - 9, 0], [c.screw_reach, -n.desk - KNOB - c.screwL - 9, 0]], [0, 1]], width: [HALF, c => [[c.back - 7, c.seatY, -c.width / 2], [c.back - 7, c.seatY, c.width / 2]], [0, 1]],
  top_end_round: [TOP, c => [[c.topL - c.topR, c.topT, c.width / 2 - c.topR], [c.topL - c.topR + c.topR * .707, c.topT, c.width / 2 - c.topR + c.topR * .707]], [1, 0]], jaw_end_round: [BELOW, c => [[c.jawL - c.jawR, c.bottomY, c.width / 2 - c.jawR], [c.jawL - c.jawR + c.jawR * .707, c.bottomY, c.width / 2 - c.jawR + c.jawR * .707]], [1, 0]],
  seat_round: [HOOK, null], hook_length: [SIDE, c => [[c.back, c.seatY + c.lip_height + 9, 0], [-c.wall, c.seatY + c.lip_height + 9, 0]], [0, -1]], lip_height: [SIDE, c => [[c.back - 7, c.seatY, 0], [c.back - 7, c.seatY + c.lip_height, 0]], [-1, 0]],
  cable_depth: [SIDE, c => [[-c.wall - 2 - c.cable_depth, c.bottomY - 7, 0], [-c.wall - 2, c.bottomY - 7, 0]], [0, 1]], wall: [SIDE, c => [[-c.wall, c.topT + 7, 0], [0, c.topT + 7, 0]], [0, -1]],
};
let renderer, scene, camera, part, bolt, wood, W = 1, H = 1, live = false, seen = false, moving = true, dirty = true, last = 0, active = 'desk', touched = false, grow = 0, D;
const now = {}, want = {}, cam = { th: -.3, ph: .16 }, user = { th: 0, ph: 0 }, uWant = { th: 0, ph: 0 }; for (const n in R) now[n] = want[n] = R[n][2];

// the desk thickness decides two numbers in the file: the thickest and the thinnest desk that fits
const deskMax = t => t > 32 ? t + 2 : t < 17 ? 20 : 32, deskMin = t => t > 32 ? t - 13 : t < 17 ? 10 : 17;
const smoothMax = t => t > 32 ? Math.min(t + 2, 32 + (t - 32) * 3) : t < 17 ? Math.max(20, 32 - (17 - t) * 6) : 32, smoothMin = t => t > 32 ? Math.max(17, t - 13) : t < 17 ? Math.max(10, 17 - (17 - t) * 3) : 17;
const params = n => ({ ...DEF, ...Object.fromEntries(FILE.map(k => [k, n[k]])), desk_max: smoothMax(n.desk), desk_min: smoothMin(n.desk) });

export function prepare() {
  const go = () => {
    try { renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { console.warn('Adjustable holder unavailable, showing the picture.', e); return; }
    renderer.toneMapping = ACESFilmicToneMapping; scene = new Scene(); camera = new PerspectiveCamera(12, 1, 100, 4000); light(renderer, scene, camera, 0xeef2ff); const mat = plastic(); part = new Mesh(new Live(), mat); bolt = new Mesh(new Live(), mat); part.frustumCulled = bolt.frustumCulled = false; mat.transparent = false;
    wood = desk(190, 210, 0x0c1026, 1.4); wood.mat.opacity = .55; scene.add(part, bolt, wood); wire(); size(); live = true; tickTune(performance.now()); root.classList.add('ready');
  };
  // starts while the page opens, once the film is running, so that it never shows as a stutter in the scrolling
  (async () => { for (let i = 0; i < 25 && !$('#stage').classList.contains('live'); i++) await new Promise(r => setTimeout(r, 100)); await new Promise(r => window.requestIdleCallback ? requestIdleCallback(r, { timeout: 500 }) : setTimeout(r, 40)); go(); })();
  new IntersectionObserver(e => { seen = e[0].isIntersecting; moving = true; }, { rootMargin: '200px' }).observe(stage);
}
export function size() { if (!renderer) return; W = stage.clientWidth; H = stage.clientHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(W, H, false); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); moving = true; }

/* ---------- controls ---------- */
const row = n => rows.find(r => r.dataset.name === n), text = (n, v) => fmt(Math.abs(v) < .04 ? 0 : v, 0);
function mark(n) { if (active === n) return; active = n; grow = 0; uWant.th = uWant.ph = 0; for (const r of rows) r.classList.toggle('on', r.dataset.name === n); moving = true; }
function paint(n) { const r = row(n), i = $('input', r); $('output', r).textContent = text(n, want[n]); i.value = want[n]; i.setAttribute('aria-valuetext', text(n, want[n])); r.classList.toggle('changed', want[n] !== R[n][2]); }
const numbers = () => { const o = []; if (deskMax(want.desk) !== 32) o.push(['desk_max', deskMax(want.desk)], ['desk_min', deskMin(want.desk)]); for (const k of FILE) if (want[k] !== R[k][2]) o.push([k, want[k]]); return o; };
function answer() {
  const list = numbers(), lands = want.screw_reach - 12 < want.slope, need = want.slope + 14, v = $('#verdict'), c = $('#numbers');
  const s = lands ? `The screw would press on the slope. Move it at least ${fmt(need, 0)} in.` : list.length ? 'Type these numbers in the SolidCraft file:' : 'The ready-made 3MF fits this desk.'; if (v.textContent !== s) v.textContent = s; root.classList.toggle('bad', lands);
  c.replaceChildren(...list.map(([k, x]) => Object.assign(document.createElement('li'), { textContent: `${k} ${x} mm` }))); $('#copy').hidden = !list.length; $('#tune-reset').disabled = !list.length && !want.slope && want.desk === R.desk[2];
}
function change(n, v) { want[n] = v; if (n === 'slope') { want.screw_reach = Math.max(R.screw_reach[2], v ? v + 14 : 0); paint('screw_reach'); } mark(n); paint(n); answer(); moving = true; }
function wire() {
  for (const r of rows) { const n = r.dataset.name, i = $('input', r), [lo, hi, def] = R[n]; i.min = lo; i.max = hi; i.step = 1; i.disabled = false; r.style.setProperty('--def', (def - lo) / (hi - lo)); r.classList.toggle('on', n === active); i.addEventListener('input', () => { touched = true; change(n, +i.value); }); i.addEventListener('focus', () => { if (i.matches(':focus-visible')) { touched = true; mark(n); } }); paint(n); }
  root.addEventListener('pointerdown', () => { if (touched) return; touched = true; for (const n in want) { want[n] = R[n][2]; paint(n); } answer(); moving = true; }, true);
  $('#tune-reset').addEventListener('click', () => { touched = true; for (const n in want) { want[n] = R[n][2]; paint(n); } answer(); moving = true; });
  $('#copy').addEventListener('click', async e => { const b = e.currentTarget, s = numbers().map(([k, x]) => `${k} = ${x} mm`).join('\n'); try { await navigator.clipboard.writeText(s); b.textContent = 'Copied'; } catch { const g = getSelection(); g.selectAllChildren($('#numbers')); b.textContent = 'Press Ctrl+C'; } setTimeout(() => { b.textContent = 'Copy the numbers'; }, 1800); });
  onUnit(() => { rows.forEach(r => paint(r.dataset.name)); answer(); moving = true; }); answer();
  let id = null, x = 0, y = 0; canvas.addEventListener('pointerdown', e => { id = e.pointerId; x = e.clientX; y = e.clientY; canvas.setPointerCapture(id); }); canvas.addEventListener('pointermove', e => { if (e.pointerId !== id) return; uWant.th -= (e.clientX - x) * .0075; if (e.pointerType !== 'touch') uWant.ph += (e.clientY - y) * .006; x = e.clientX; y = e.clientY; moving = true; }); for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { id = null; });
}
// Until someone takes hold, a few sizes move by themselves, one after the other and only once
const DEMO = [['slope', 50], ['desk', 48], ['seat_round', 20], ['top_end_round', 25]], TURN = 2.8; let clock = 0, before = 0;
export function play(t) {
  const dt = Math.min(.05, (t - before) / 1000 || 0); before = t; if (!live || touched || still.matches || clock >= DEMO.length * TURN) return; const b = stage.getBoundingClientRect(); if (b.top > innerHeight * .45 || b.bottom < innerHeight * .25) return;
  clock += dt; const i = Math.min(DEMO.length - 1, Math.floor(clock / TURN)), [n, to] = DEMO[i], f = clock >= DEMO.length * TURN ? 0 : Math.sin(clamp(clock / TURN - i) * PI) ** .7, v = Math.round(R[n][2] + (to - R[n][2]) * f);
  for (const [k] of DEMO) if (k !== n && want[k] !== R[k][2]) change(k, R[k][2]); if (want[n] !== v) change(n, v);
}

/* ---------- each frame ---------- */
export function tickTune(t) {
  const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; if (!live || root.classList.contains('ready') && (!seen || !moving)) return; const a = still.matches ? 1 : 1 - Math.exp(-dt * 10), b = still.matches ? 1 : 1 - Math.exp(-dt * 4.2); let rest = 0;
  for (const n in want) { const d = want[n] - now[n]; if (d) { now[n] = Math.abs(d) < .01 ? want[n] : now[n] + d * a; dirty = true; rest = 1; } }
  if (dirty) { const p = params(now); D = derive(p); part.geometry.set(holder(p, 40)); bolt.geometry.set(screw(p, 40)); wood.shape(now.desk, now.slope); bolt.position.set(D.screw_reach, -now.desk - KNOB - D.screwL, 0); bolt.rotation.y = turnOf(D, -now.desk); dirty = false; }
  const [th, ph] = SHOW[active][0]; for (const [o, k, g, e] of [[cam, 'th', th, b], [cam, 'ph', ph, b], [user, 'th', uWant.th, a], [user, 'ph', uWant.ph, a]]) { const d = g - o[k]; o[k] += d * e; rest = Math.max(rest, Math.abs(d)); }
  if (grow < 1) { grow = still.matches ? 1 : Math.min(1, grow + dt / .7); rest = 1; } draw(); moving = rest > .0005;
}
const V = new Vector3(), px = p => { V.set(...p).project(camera); return [(V.x + 1) / 2 * W, (1 - V.y) / 2 * H]; }; let size0 = null;
function draw() {
  const th = cam.th + user.th, ph = clamp(cam.ph + user.ph, -1.35, 1.5), q = Math.cos(ph), s = Math.abs(Math.sin(th)), c = Math.abs(Math.cos(th)), z = Math.abs(Math.sin(ph)), low = -now.desk - KNOB - D.screwL, x0 = D.back, x1 = Math.max(D.jawL, D.topL) + 34, y1 = Math.max(D.topT, D.seatY + D.lip_height) + 12;
  // the frame follows the holder, a little behind it
  const need = [(x0 + x1) / 2, (low - 16 + y1) / 2, Math.max(((y1 - low + 16) * q + ((x1 - x0) * s + 90 * c) * z) * 1.12, ((x1 - x0) * c + 110 * s) * 1.16 * H / W)]; size0 = size0 && !still.matches ? size0.map((v, i) => v + (need[i] - v) * .12) : need; if (Math.abs(size0[2] - need[2]) > .3) moving = true;
  const bar = innerWidth <= 760 || innerWidth < innerHeight ? 58 : 0, [ox, oy, h0] = size0, h = h0 * H / (H - bar), dist = h / 2 / Math.tan(6 * PI / 180); camera.aspect = W / H; camera.near = dist - 420; camera.far = dist + 420; camera.position.set(ox + dist * q * Math.sin(th), oy + dist * Math.sin(ph), dist * q * Math.cos(th)); camera.lookAt(ox, oy, 0); camera.setViewOffset(W, H, 0, -bar / 2, W, H); camera.updateMatrixWorld(); renderer.render(scene, camera); lines();
}
let G; const mk = t => { const e = document.createElementNS(NS, t); svg.append(e); return e; };
function lines() {
  G ||= { p: mk('path'), t: mk('text') }; const [, f, side] = SHOW[active], free = clamp(1 - (Math.abs(user.th) + Math.abs(user.ph)) * 1.4); svg.style.opacity = f && !(active === 'slope' && now.slope < 1) ? free * clamp(grow * 2) : 0; if (!f) return;
  const [A, B] = f(D, now).map(px), e = 1 - (1 - grow) ** 3, L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L, M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], a = [M[0] - ux * L / 2 * e, M[1] - uy * L / 2 * e], b = [M[0] + ux * L / 2 * e, M[1] + uy * L / 2 * e], k = 8;
  G.p.setAttribute('d', `M${a}L${b}M${[a[0] - uy * k, a[1] + ux * k]}L${[a[0] + uy * k, a[1] - ux * k]}M${[b[0] - uy * k, b[1] + ux * k]}L${[b[0] + uy * k, b[1] - ux * k]}`); const out = active.endsWith('_end_round') ? B : M; G.t.setAttribute('x', clamp(out[0] + side[0] * 18, side[0] < 0 ? 76 : 40, W - (side[0] > 0 ? 76 : 40))); G.t.setAttribute('y', out[1] + side[1] * 26); G.t.style.textAnchor = side[0] < 0 ? 'end' : side[0] > 0 ? 'start' : 'middle'; const s = text(active, want[active]); if (G.t.textContent !== s) G.t.textContent = s;
}
export const tuneState = () => ({ now: { ...now }, want: { ...want }, active, touched, live });
