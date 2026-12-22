// Source of assets/land.js: three fields with elastic seams between them. The field you point at grows and its product answers.
// Nothing is drawn while everything stands still.
import { things } from './things.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), root = document.documentElement, still = root.classList.contains('still');
const sheet = $('#sheet'), panel = { reach: $('#reach'), grip: $('#grip'), tracer: $('#tracer') }, blue = $('#f-reach'), yellow = $('#f-grip'), coral = $('#f-trace');
$('#motion').setAttribute('aria-pressed', still); if (still) $('#motion').setAttribute('aria-label', 'Turn motion on'); $('#motion').title = still ? 'Turn motion on' : 'Turn motion off';
$('#motion').addEventListener('click', () => { try { localStorage.setItem('motion', still ? 'on' : 'off'); } catch { } location.reload(); });
for (const n of $$('.name')) { const t = n.textContent; n.innerHTML = `<span class="sr">${t}</span><span aria-hidden="true">${[...t].map((c, i) => `<i style="--i:${i}">${c}</i>`).join('')}</span>`; }

/* ---------- springs ---------- */
const all = [], spring = (v, k = 90, c = 15, e = .0008) => { const s = { v, to: v, d: 0, k, c, e }; all.push(s); return s; };
const move = (s, dt) => { for (let left = dt; left > 0; left -= .008) { const h = Math.min(.008, left); s.d += ((s.to - s.v) * s.k - s.d * s.c) * h; s.v += s.d * h; } if (Math.abs(s.to - s.v) < s.e && Math.abs(s.d) < s.e * 8) { s.v = s.to; s.d = 0; } };
const moving = () => all.some(s => s.v !== s.to || s.d);
const settle = () => { for (const s of all) { s.v = s.to; s.d = 0; } };
const X = spring(1.02, 90, 15, .0003), Y = spring(1.02, 90, 15, .0003), bendX = spring(0, 260, 7, .15), bendY = spring(0, 230, 7, .15); // the seams: where they are and how far they bow
const S = { reach: spring(60, 70, 12, .04), round: spring(2, 40, 13, .04), seat: spring(4, 40, 13, .04), width: spring(50, 40, 13, .04), tip: spring(-26, 30, 11, .04), thA: spring(-.42, 40, 11), phA: spring(.2, 40, 11), sA: spring(0, 60, 12), thB: spring(.35, 26, 9), phB: spring(.16, 40, 11), rzB: spring(0, 90, 10), xB: spring(0, 90, 13), sB: spring(0, 60, 12), sC: spring(0, 60, 12), lx: spring(-230, 60, 13, .05), ly: spring(60, 60, 13, .05), grow: spring(0, 5, 4.5), bright: spring(.8, 40, 12), life: spring(0, 6, 5), mx: spring(0, 60, 14), my: spring(0, 60, 14) };
const hop = Array.from({ length: 6 }, () => spring(0, 210, 10, .04));
let W = 1, H = 1, tall = false, active = null, hand = null, last = 0, born = 0, leaving = false, shapes = null, turns = 0, old = null, clock = 0, running = false, dirty = true, C = { x: 0, y: 0, s: 1 }, timers = {};

const fit = y => Math.min(C.s, Math.max(1, C.y - y * H - 12) / 131); // the tallest thing always has room under the seam
const wake = () => { if (!running && !document.hidden) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
const later = (name, s, f) => { clearTimeout(timers[name]); timers[name] = setTimeout(f, s * 1000); };
function measure() {
  W = sheet.clientWidth; H = sheet.clientHeight; tall = W <= 760 || W <= H; shapes?.size(W, H);
  // the row of things in the lower field: middle, floor and scale stay put while the field grows upwards
  C = tall ? { x: W * .48, y: H * .665 + H * .335 * .47, s: Math.min(W * .9 / 400, H * .335 * .36 / 122) } : { x: W * .69, y: H - Math.max(92, H * .118), s: Math.min(W * .54 / 400, H * .272 / 122) };
  aim(); if (still || leaving) settle(); dirty = true; wake();
}

/* ---------- what each field does when it has your attention ---------- */
function aim() {
  if (leaving) return; const a = active;
  if (tall) { X.to = a === 'reach' ? .37 : a === 'grip' ? .305 : a === 'tracer' ? .31 : .335; Y.to = a === 'reach' ? .69 : a === 'grip' ? .69 : a === 'tracer' ? .62 : .665; }
  else { X.to = a === 'reach' ? .555 : a === 'grip' ? .44 : .5; Y.to = a === 'tracer' ? .46 : a ? .615 : .575; }
  S.reach.to = a === 'reach' ? 120 : a === 'grip' ? 44 : 62; S.round.to = a === 'reach' ? 25 : 2; S.seat.to = a === 'reach' ? 20 : 4; S.width.to = a === 'reach' ? 56 : 50; S.tip.to = a === 'reach' ? -12 : -26;
  S.sA.to = a === 'reach' && tall ? .86 : 1; S.thA.to = a === 'reach' ? -.5 : -.36; S.phA.to = a === 'tracer' ? .5 : .2;
  S.sB.to = a === 'grip' ? 1.06 : 1; S.thB.to = .42 + turns * Math.PI * 2; S.phB.to = a === 'tracer' ? (tall ? .32 : .55) : .16; S.xB.to = a === 'reach' ? 1 : 0; S.rzB.to = a === 'reach' ? -.2 : 0;
  S.ly.to = Math.min(S.ly.to, (C.y - Y.to * H) / fit(Y.to) - 16); S.sC.to = 1; S.bright.to = a === 'tracer' ? 1 : .8;
}
function look(name) {
  if (name === active || leaving) return; active = name; if (name === 'grip' && !still) turns++; aim(); S.life.to = name && !still ? 1 : 0;
  // the balls hop as the light arrives
  if (name === 'tracer' && !still) hop.forEach((s, i) => setTimeout(() => { s.d += 330; wake(); }, 90 + i * 75));
  for (const k in panel) { panel[k].classList.toggle('on', k === name); if (k === name && performance.now() - born > 2200) { const p = panel[k]; p.classList.remove('wave'); void p.offsetWidth; p.classList.add('wave'); } } if (still) settle(); dirty = true; wake();
}

/* ---------- when nobody points, each field takes one turn, twice around, and then the page rests ---------- */
const ROUND = ['reach', 'tracer', 'grip', 'tracer']; let step = 0;
function show() {
  if (still || leaving || hand || document.hidden || step >= 8) return; const k = ROUND[step++ % 4]; look(k);
  if (k === 'tracer') { const d = step % 4 === 2 ? 1 : -1; lamp(d > 0 ? -200 : 215, 130); later('sweep', 1.2, () => lamp(d > 0 ? 215 : -196, 150, 5)); }
  later('show', k === 'tracer' ? 4.6 : 3.4, () => { if (hand) return; look(null); later('show', 2.4, show); });
}
const lamp = (x, y, k = 60) => { for (const s of [S.lx, S.ly]) { s.k = k; s.c = 2 * Math.sqrt(k) * .85; } S.lx.to = x; S.ly.to = clamp(y, 14, (C.y - Y.to * H) / fit(Y.to) - 16); wake(); };
const rest = () => { hand = null; look(null); S.mx.to = S.my.to = 0; step = 0; later('show', 6, show); };

for (const k in panel) {
  const p = panel[k]; p.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hand = k; look(k); } }); p.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') rest(); });
  p.addEventListener('focus', () => { if (p.matches(':focus-visible')) { hand = k; look(k); later('calm', 4, () => { S.life.to = 0; wake(); }); } }); p.addEventListener('blur', rest);
  // the chosen field fills the screen before its site opens
  p.addEventListener('click', e => { if (still || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); look(k); leaving = true; root.classList.add('leaving'); if (tall) { X.to = k === 'reach' ? 1.05 : -.05; Y.to = k === 'tracer' ? -.05 : 1.05; } else { X.to = k === 'reach' ? 1.05 : k === 'grip' ? -.05 : .5; Y.to = k === 'tracer' ? -.05 : 1.05; } for (const s of [X, Y]) { s.k = 130; s.c = 21; } S.sA.to = S.sB.to = 0; if (k !== 'tracer') S.sC.to = 0; wake(); setTimeout(() => { location.href = p.href; }, 520); });
}
addEventListener('pageshow', e => { if (e.persisted) { leaving = false; root.classList.remove('leaving'); for (const s of [X, Y]) { s.k = 90; s.c = 15; } active = null; aim(); dirty = true; wake(); rest(); } });
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || still) return; const r = sheet.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  if (hand) { S.mx.to = x / W * 2 - 1; S.my.to = y / H * 2 - 1; S.life.to = 1; later('calm', 4, () => { S.life.to = 0; wake(); }); }
  // passing over a seam plucks it like a string
  if (old) { const sx = X.v * W, sy = Y.v * H; if (tall) { for (const [v, b] of [[X.v * H, bendX], [sy, bendY]]) if ((old[1] - v) * (y - v) < 0) b.d += clamp((y - old[1]) * 16, -900, 900); } else { if (y < sy && (old[0] - sx) * (x - sx) < 0) bendX.d += clamp((x - old[0]) * 16, -1100, 1100); if ((old[1] - sy) * (y - sy) < 0) bendY.d += clamp((y - old[1]) * 16, -900, 900); } } old = [x, y];
  if (hand === 'tracer') { clearTimeout(timers.sweep); lamp((x - C.x) / C.s, (C.y - y) / C.s); } wake();
}, { passive: true });
addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' && step >= 8) { step = 0; later('show', 1, show); } }, { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { dirty = true; wake(); if (!hand && step < 8) later('show', 2, show); } });

/* ---------- drawing ---------- */
const box = (el, x, y, w, h) => { el.style.left = x.toFixed(1) + 'px'; el.style.top = y.toFixed(1) + 'px'; el.style.width = Math.max(0, w).toFixed(1) + 'px'; el.style.height = Math.max(0, h).toFixed(1) + 'px'; };
function fields() {
  const n = v => v.toFixed(1), y = Y.v * H, by = bendY.v; yellow.style.clipPath = 'none';
  if (tall) { const a = X.v * H, b = bendX.v; blue.style.clipPath = `path("M0 -9H${W}V${n(a)}Q${W / 2} ${n(a + b * 2)} 0 ${n(a)}Z")`; box(panel.reach, 0, 0, W, a); box(panel.grip, 0, a, W, y - a); }
  else { const x = X.v * W, b = bendX.v; blue.style.clipPath = `path("M-9 -9H${n(x)}Q${n(x + b * 2)} ${n(y / 2)} ${n(x)} ${n(y + 60)}H-9Z")`; box(panel.reach, 0, 0, x, y); box(panel.grip, x, 0, W - x, y); }
  coral.style.clipPath = `path("M-9 ${n(y)}Q${W / 2} ${n(y + by * 2)} ${W + 9} ${n(y)}V${H + 9}H-9Z")`; box(panel.tracer, 0, y, W, H - y);
}
function models(t) {
  if (!shapes) return; const sway = S.life.v, mx = S.mx.v, my = S.my.v, head = 60; let a, b;
  if (tall) {
    const s = Math.min(W * .56 / 170, H * .335 * .52 / 96), g = Math.min(W * .5 / 165, H * .33 * .6 / 112); a = { x: W * .6 - S.xB.v * W * .03, y: head + H * .335 * .245, s: s * S.sA.v, rz: 0 }; b = { x: W * .68, y: X.v * H + (Y.v - X.v) * H * .36, s: g * S.sB.v };
  } else {
    const text = Math.min(W * .06, H * .15) * .95 + Math.max(90, H * .1), room = Math.max(60, clamp(Y.v, .3, .66) * H - head - text), s = Math.min(W * .325 / 163, room / 90), g = Math.min(W * .29 / 154, room / 100);
    // the tip of the arm rests just before the seam, so anything longer crosses it
    a = { x: W * .5 - 90 * s, y: head + room * .5 - S.xB.v * H * .024, s: s * S.sA.v, rz: 0 }; b = { x: X.v * W + (1 - X.v) * W * .54 + S.xB.v * 46, y: head + room * .5, s: g * S.sB.v };
  }
  Object.assign(a, { reach: clamp(S.reach.v, 40, 128), round: clamp(S.round.v, 2, 26), seat: clamp(S.seat.v, 0, 24), width: S.width.v, tip: S.tip.v + Math.sin(t * .7) * 2 * sway, th: S.thA.v + mx * .12 + Math.sin(t * .55) * .07 * sway, ph: S.phA.v + my * .1 });
  Object.assign(b, { th: S.thB.v + mx * .22 + Math.sin(t * .5 + 1) * .16 * sway, ph: S.phB.v + my * .12, rz: S.rzB.v + Math.sin(t * .7) * .015 * sway });
  const s = fit(Math.min(Y.v, tall ? .72 : .64)) * S.sC.v; shapes.draw(a, b, { x: C.x, y: C.y, s, th: 0, ph: .17, lx: S.lx.v, ly: S.ly.v, seam: Math.min(H - 1, Math.max(0, Y.v * H)), grow: S.grow.v, bright: S.bright.v, hop: hop.map(h => Math.abs(h.v)) });
}
let drawn = 0;
function frame(now) {
  const dt = clamp((now - last) / 1000, .001, .05); last = now; dirty = false;
  // a seam that is moved bows the other way
  if (!still) { bendX.d -= X.d * (tall ? H : W) * dt * 6; bendY.d -= Y.d * H * dt * 6; clock += dt * S.life.v; for (const s of all) move(s, dt); } else settle();
  fields(); models(clock); drawn++;
  if (moving() || S.life.v || dirty) requestAnimationFrame(frame); else running = false;
}
born = performance.now(); try { shapes = things($('#things'), () => { dirty = true; wake(); }); } catch (e) { console.warn('3D view unavailable, showing still images.', e); root.classList.add('fail'); }
if (still) { S.grow.to = 1; S.lx.to = -196; S.ly.to = 112; measure(); } else { measure(); X.to = Y.to = 1.02; S.sA.to = S.sB.to = S.sC.to = 0; later('a', .25, () => { X.to = tall ? .335 : .5; S.sA.to = 1; wake(); }); later('b', .45, () => { aim(); wake(); }); later('c', .8, () => { S.grow.to = 1; lamp(tall ? -150 : -196, 118, 12); }); later('show', 4, show); }
addEventListener('resize', measure);
window.landing = () => ({ X: X.v, Y: Y.v, active, reach: S.reach.v, drawn, running, step });
