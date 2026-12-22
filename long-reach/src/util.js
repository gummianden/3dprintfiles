export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = x => 1 - (1 - clamp(x)) ** 3;
export const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Motion is on until someone turns it off with the button in the bar; the choice is remembered
export const still = { matches: document.documentElement.classList.contains('still') };

let unit = 'mm'; const heard = [];
export const fmt = (mm, dp) => unit === 'mm' ? `${mm.toFixed(dp ?? (mm % 1 ? 1 : 0))} mm` : `${(mm / 25.4).toFixed(2)} in`;
export const onUnit = f => heard.push(f);
for (const b of $$('[data-unit]')) b.addEventListener('click', () => {
  unit = b.dataset.unit; for (const e of $$('[data-unit]')) e.setAttribute('aria-pressed', e.dataset.unit === unit);
  for (const e of $$('[data-mm]')) e.textContent = (e.dataset.pre || '') + (e.dataset.from ? fmt(+e.dataset.from, e.dataset.dp).replace(/ \w+$/, '') + ' to ' : '') + fmt(+e.dataset.mm, e.dataset.dp); heard.forEach(f => f());
});
