export const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
export const $$ = <T extends HTMLElement = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll(s)] as T[];
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const initials = (n: string) => n.split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';

let toastT = 0;
export function toast(msg: string, ms = 3500) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = window.setTimeout(() => (t.hidden = true), ms);
}

const M = () => $('#M');
let closeCurrent: ((v: string) => void) | null = null;

/** Show a modal. Resolves with the data-v of the button pressed. `setup` can wire extra controls. */
export function ask(title: string, body: string, setup?: (box: HTMLElement) => void): Promise<string> {
  closeModal('replaced');
  return new Promise(res => {
    const m = M();
    m.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${title}</h3>${body}</div>`;
    m.hidden = false;
    const box = m.firstElementChild as HTMLElement;
    closeCurrent = v => { closeCurrent = null; m.hidden = true; m.innerHTML = ''; res(v); };
    box.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-v]');
      if (b && !(b as HTMLButtonElement).disabled) closeCurrent?.(b.dataset.v!);
    });
    setup?.(box);
    (box.querySelector('button.pri, button') as HTMLElement | null)?.focus();
  });
}
export function closeModal(v = 'closed') { closeCurrent?.(v); }
export const modalOpen = () => !M().hidden;

export function drawAvatar(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, kind: string, col: string, name: string) {
  x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.strokeStyle = '#fff';
  const u = r / 44;
  if (kind === 'tower' || kind === 'key') {
    // 'tower' and 'key' are the saved setting names; Tantrum draws them as a flame and a bolt.
    const path = new Path2D(kind === 'tower' ? 'M12 1.5c.6 3.6 4.6 5.8 5.6 9.6 1.3 4.9-1.7 9.4-5.6 9.4s-6.6-3.2-6-7.3c.4-2.6 2.2-3.7 2.8-6.3 1.3 1.2 2 2.8 1.9 4.6 1.9-2.6 2.1-6.3 1.3-10z' : 'M14.2 1.2 3.8 13.6h6.4l-1.7 9.2L20.2 9.6h-6.6z');
    x.save(); x.translate(cx - 28 * u, cy - 29 * u); x.scale(2.35 * u, 2.35 * u); x.fill(path); x.restore();
  }
  else if (kind === 'star') { x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? 11 * u : 26 * u; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); x.fill(); }
  else { x.font = `800 ${34 * u}px Inter,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(initials(name), cx, cy + 2 * u); x.textBaseline = 'alphabetic'; }
}
