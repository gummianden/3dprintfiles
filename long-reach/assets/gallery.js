// Opens the renders in full size. Without this script the pictures are plain links to the same files.
const links = [...document.querySelectorAll('.shot')], box = document.querySelector('.viewer');
if (links.length && box?.showModal) {
  const img = box.querySelector('img'), text = box.querySelector('p'), count = box.querySelector('.viewer-count');
  let at = 0, from = 0, x0 = null;
  const lock = on => { document.documentElement.style.overflow = on ? 'hidden' : ''; dispatchEvent(new CustomEvent('viewer', { detail: on })); };
  const show = i => {
    at = (i + links.length) % links.length; const a = links[at], small = a.querySelector('img');
    img.src = a.href; img.alt = small.alt; text.textContent = a.dataset.text; count.textContent = `${at + 1} of ${links.length}`;
    new Image().src = links[(at + 1) % links.length].href;
  };
  links.forEach((a, i) => a.addEventListener('click', e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); from = i; show(i); box.showModal(); lock(true); }));
  box.querySelector('[data-go="-1"]').addEventListener('click', () => show(at - 1));
  box.querySelector('[data-go="1"]').addEventListener('click', () => show(at + 1));
  box.querySelector('[data-close]').addEventListener('click', () => box.close());
  box.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(at - 1); else if (e.key === 'ArrowRight') show(at + 1); });
  box.addEventListener('close', () => { lock(false); links[from].focus({ preventScroll: true }); });
  img.addEventListener('pointerdown', e => { x0 = e.clientX; });
  img.addEventListener('pointerup', e => { if (x0 === null) return; const d = e.clientX - x0; x0 = null; if (Math.abs(d) > 40) show(at + (d < 0 ? 1 : -1)); });
  img.addEventListener('dragstart', e => e.preventDefault());
}
