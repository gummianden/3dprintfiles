// Source of assets/stage.js: damped scrolling, text and parallax, and the 3D film in film.js.
import Lenis from 'lenis';
import { $, $$, clamp, ease, smooth, still } from './util.js';
import { prepare, size, play, tickTune, tuneState } from './tune.js';
import { layout, start, tick, scrollTo3D, steps, state } from './film.js';

const root = document.documentElement, bar = $('.bar'), tools = $('.tools'), hero = $('.hero'), title = $('.hero h1');
root.classList.add('js');
$('#motion').addEventListener('click', () => { try { localStorage.setItem('motion', still.matches ? 'on' : 'off'); } catch { } location.reload(); });
$('#motion').setAttribute('aria-pressed', still.matches); $('#motion').title = still.matches ? 'Turn motion on' : 'Turn motion off';

/* ---------- damped scrolling: the wheel gives the page speed, and it coasts to a stop ---------- */
const lenis = still.matches ? null : new Lenis({ lerp: .065, wheelMultiplier: 1, smoothWheel: true, respectReducedMotion: false });
const here = () => lenis ? lenis.scroll : scrollY;
const go = (y, now) => lenis ? lenis.scrollTo(y, now ? { immediate: true } : { duration: clamp(Math.abs(y - here()) / 3600, 1, 2.6), easing: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2 }) : scrollTo(0, y);
addEventListener('viewer', e => lenis?.[e.detail ? 'stop' : 'start']());

/* ---------- headings are cut into words so that they can rise one after the other ---------- */
const cut = el => { const out = []; for (const n of [...el.childNodes]) { if (n.nodeType !== 3) continue; const f = document.createDocumentFragment(); for (const w of n.textContent.split(/(\s+)/)) { if (!w.trim()) { f.append(w); continue; } const o = document.createElement('span'), i = document.createElement('span'); o.className = 'w'; i.textContent = w; o.append(i); f.append(o); out.push(i); } n.replaceWith(f); } return out; };
const letters = [...title.textContent].map(c => { const s = document.createElement('span'); s.textContent = c === ' ' ? '\u00a0' : c; return s; });
title.setAttribute('aria-label', title.textContent); const inner = document.createElement('span'); inner.setAttribute('aria-hidden', true); inner.append(...letters); const br = document.createElement('br'); br.className = 'tall'; letters.find(l => l.textContent === '\u00a0').after(br); title.replaceChildren(inner);
const notes = $$('.step:not(.hero)').map(el => ({ el, note: $('.note', el), words: $$('h2', el).flatMap(cut), rest: $$('.note > :not(h2)', el) }));
const heads = $$('[data-rise]').map(el => ({ el, words: cut(el) }));
const drifts = $$('[data-drift]').map(el => ({ el, k: +el.dataset.drift })), frames = $$('[data-frame]').map(el => ({ el, img: $('img', el) }));
const open = $('.open'), rail = $('.rail'), track = $('.track');

/* ---------- places on the page, measured with every movement taken off ---------- */
const PACE = .36; // how far the page scrolls for each pixel the pictures travel sideways
let W, H, wide, titleH, railRun = 0, sections = [];
function measure() {
  W = innerWidth; H = $('#stage').clientHeight; wide = W > 760 && W > H;
  for (const { el } of drifts) el.style.transform = '';
  const pinned = wide && !still.matches; rail.classList.toggle('pinned', pinned); railRun = pinned ? Math.max(0, track.scrollWidth - W) : 0; rail.style.height = pinned ? `${H + railRun * PACE}px` : '';
  const at = el => { const r = el.getBoundingClientRect(); return [r.top + scrollY, r.height]; };
  for (const l of [heads, drifts, frames]) for (const o of l) [o.top, o.h] = at(o.el);
  [open.y0, open.h0] = at(open); [rail.y0] = at(rail); titleH = H - title.offsetTop; layout(); size();
  sections = $$('[data-tone]').map(el => { const [t, h] = at(el); return { t, b: t + h, tone: el.dataset.tone }; }); drawn = -1;
}

/* ---------- one frame of the page ---------- */
const stage = $('#stage'); let drawn = -1, lastY = 0, tone = '', dir = 0, facing = '';
const set = (el, y, o, x = 0) => { el.style.transform = x || y ? `translate3d(${x.toFixed?.(2) ?? x}px,${y.toFixed(2)}px,0)` : ''; if (o !== undefined) el.style.opacity = o.toFixed(3); };
function page(y) {
  if (Math.abs(y - drawn) < .05) return; drawn = y; const calm = still.matches; scrollTo3D(y);
  // first screen: the name sinks back below the edge letter by letter while the page holds still, then the copy leaves
  const out = clamp((y - steps[0].top) / H);
  if (!calm && y < steps[1].top + H) { const run = y / (H * .6); letters.forEach((l, i) => { const p = wide ? smooth(run, .1 + i * .045, .62 + i * .045) : 0; l.style.transform = p ? `translate3d(0,${(p * 112).toFixed(1)}%,0)` : ''; }); title.style.opacity = wide ? '' : (1 - smooth(run, .15, .8)).toFixed(3); set($('.hero-copy'), -smooth(run, .3, 1.5) * H * .1, 1 - smooth(run, .2, .62)); }
  // chapters: words rise out of their line, then the note travels up faster than the model behind it
  notes.forEach((n, i) => {
    const s = steps[i + 1], e = clamp((y - s.top + H) / H), x = clamp((y - s.top - s.hold) / H); if ((e <= 0 || x >= 1) && n.off) return; n.off = e <= 0 || x >= 1;
    if (calm) { n.note.style.opacity = (smooth(e, .5, .75) * (1 - smooth(x, .25, .5))).toFixed(3); return; }
    n.words.forEach((w, j) => { const p = ease((e - .42 - j * .035) / .5); w.style.transform = p < 1 ? `translate3d(0,${((1 - p) * 112).toFixed(1)}%,0)` : ''; });
    n.rest.forEach((r, j) => { const p = ease((e - .56 - j * .05) / .4); set(r, (1 - p) * (56 + j * 26), p); });
    set(n.note, -x * H * .16, 1 - smooth(x, wide ? .1 : .06, wide ? .36 : .3));
  });
  const past = clamp(y / (H * .40)); if (wide) tools.style.transform = `translate3d(0,${(-(1 - smooth(past, 0, 1)) * (titleH - 8)).toFixed(1)}px,0)`; else tools.style.transform = ''; tools.style.opacity = wide ? (1 - smooth(past, .02, .2) + smooth(past, .8, 1)).toFixed(3) : ''; $('.spin').hidden = y > H * .7;
  const st = steps.reduce((a, s) => y > s.top - H * .5 ? s.name : a, 'hero'), mode = st === 'size' ? 'units' : /print|settings/.test(st) || y > steps.at(-1).top + steps.at(-1).hold + H * .3 ? 'none' : 'turn'; if (tools.dataset.mode !== mode) { tools.dataset.mode = mode; } tools.dataset.at = st;
  stage.classList.toggle('dark', st === 'size'); if (st === 'size') { const face = (y - steps.find(s => s.name === 'size').top) / H < .5 ? 'side' : 'above'; if (face !== facing) { facing = face; for (const r of $$('[data-face]')) r.classList.toggle('on', r.dataset.face === face); } }
  // photographs
  for (const h of heads) { const p = (y + H - h.top) / H; if (p < -.1 && h.done === 0) continue; h.done = p < 0 ? 0 : 1; h.words.forEach((w, j) => { const q = calm ? 1 : ease((p - .06 - j * .05) / .42); w.style.transform = q < 1 ? `translate3d(0,${((1 - q) * 112).toFixed(1)}%,0)` : ''; }); }
  if (!calm) {
    for (const d of drifts) { const p = (y + H / 2 - d.top - d.h / 2) / H; if (Math.abs(p) < 1.6) set(d.el, -p * d.k * H * (wide ? 1 : .45)); }
    for (const f of frames) { const p = clamp((y + H - f.top) / (H + f.h)) - .5; f.img.style.transform = `translate3d(0,${(p * 16).toFixed(2)}%,0) scale(1.18)`; }
    // the big picture opens from a slot between two lines of type
    const p = clamp((y - open.y0) / (open.h0 - H)), a = clamp((y - open.y0 + H) / H), o = smooth(p, .04, .74), q = 1 - o, L = $$('.open-line', open);
    $('.open-frame', open).style.clipPath = `inset(${(q * (wide ? 37 : 34)).toFixed(2)}% ${(q * (wide ? 24 : 6)).toFixed(2)}%)`; $('.open-frame img', open).style.transform = `translate3d(${(-q * (wide ? 30 : 4)).toFixed(2)}%,${((1 - a) * 10).toFixed(2)}%,0) scale(${(1 + q * .35).toFixed(4)})`;
    L[0].style.transform = `translate3d(${(-o * W * .5 + (1 - ease(a)) * W * .2).toFixed(1)}px,0,0)`; L[1].style.transform = `translate3d(${(o * W * .5 - (1 - ease(a)) * W * .2).toFixed(1)}px,0,0)`;
    if (railRun) { const r = clamp((y - rail.y0) / railRun / PACE) * railRun; track.style.transform = `translate3d(${-r.toFixed(1)}px,0,0)`; for (const g of $$('.shot', track)) { const c = (g.parentElement.offsetLeft + g.offsetWidth / 2 - r - W / 2) / W; if (Math.abs(c) < 1.2) $('img', g).style.transform = `translate3d(${(c * -4.5).toFixed(2)}%,0,0) scale(1.12)`; } } else { track.style.transform = ''; for (const g of $$('.shot', track)) { const r = g.getBoundingClientRect(), c = (r.top + r.height / 2 - H / 2) / H; if (Math.abs(c) < 1) $('img', g).style.transform = `translate3d(0,${(c * -7).toFixed(2)}%,0) scale(1.16)`; } }
  }
  const now = sections.find(s => y + 32 >= s.t && y + 32 < s.b)?.tone || 'blue'; if (now !== tone) bar.dataset.tone = tone = now;
  const d = y - lastY; lastY = y; dir = Math.abs(d) < .4 ? dir : clamp(dir + Math.sign(d) * .08, 0, 1); bar.classList.toggle('away', dir > .9 && y > H * .6 && !bar.contains(document.activeElement)); if (d < -.4) dir = Math.min(dir, .5);
}
function loop(t) { requestAnimationFrame(loop); lenis?.raf(t); page(here()); tick(t, lenis?.velocity || 0); play(t); tickTune(t); }

/* ---------- links and keyboard focus know where a chapter comes to rest ---------- */
const rest = id => { const el = document.getElementById(id); if (!el) return null; const s = steps.find(s => s.el === el); return id === 'top' ? 0 : s ? s.top + Math.min(s.hold * .3, H * .1) : el === rail.parentElement ? open.y0 : el.getBoundingClientRect().top + scrollY; };
for (const a of $$('a[href^="#"]')) a.addEventListener('click', e => { const y = rest(a.hash.slice(1)); if (y === null) return; e.preventDefault(); history.replaceState(null, '', a.hash); go(y); document.getElementById(a.hash.slice(1)).focus?.({ preventScroll: true }); });
track.addEventListener('focusin', e => { track.parentElement.scrollLeft = 0; const f = e.target.closest('figure'); if (railRun && f && e.target.matches(':focus-visible')) go(rail.y0 + clamp(f.offsetLeft - (W - f.offsetWidth) / 2, 0, railRun) * PACE); });

window.longReach = state; window.longReachTune = tuneState; prepare(); measure(); let w0 = innerWidth, h0 = innerHeight;
addEventListener('resize', () => { if (innerWidth === w0 && Math.abs(innerHeight - h0) < 120 && W < 900) return; w0 = innerWidth; h0 = innerHeight; measure(); });
document.fonts.ready.then(measure); addEventListener('load', measure);
start(() => { measure(); setTimeout(() => { const i = $('.open-frame img'); i.loading = 'eager'; i.decode().catch(() => { }); }, 600); }); // the big picture is fetched before anyone scrolls to it if (location.hash) { const y = rest(location.hash.slice(1)); if (y !== null) requestAnimationFrame(() => go(y, true)); }
requestAnimationFrame(loop); requestAnimationFrame(() => root.classList.add('in'));
