import { SUITS, actionDef, cardInfo, type ActionKind, type Card } from '@tantrum/rules';

/** 24×24 glyphs, one per suit and one per action card. Original artwork. */
export const GLYPH: Record<string, string> = {
  flame: '<path d="M12 1.5c.6 3.6 4.6 5.8 5.6 9.6 1.3 4.9-1.7 9.4-5.6 9.4s-6.6-3.2-6-7.3c.4-2.6 2.2-3.7 2.8-6.3 1.3 1.2 2 2.8 1.9 4.6 1.9-2.6 2.1-6.3 1.3-10z"/>',
  wave: '<path d="M1.5 13.5c2.6-4.6 6-5.4 8.9-2.3 2 2.1 3.5 2.4 5.2.9-1.8-.3-2.9-1.5-2.7-3.4 3.2-.2 6.5 1.6 9.6 1.1-1.7 4.2-5.4 7.6-9.8 6.4-1.6-.4-2.8-1.8-4.3-2.6-2.2-1.2-4.3-.6-6.9-.1zM1.5 18.6c3.4-1.7 6.1-1.5 8.4 0 2.6 1.6 5.6 1.8 9.1-.3l3.5-.4c-3.6 3.6-8.4 4.3-12.6 2.4-2.6-1.2-4.9-1.6-8.4-1.7z"/>',
  leaf: '<path d="M4.3 20.6C2.7 12.2 7.8 4.2 21.4 2.6c.9 12.6-6.8 18.4-14.8 16.4 2.1-4.2 5.4-7.6 9.1-10.4-4.7 1.9-8.6 5.8-11.4 12z"/>',
  bolt: '<path d="M14.2 1.2 3.8 13.6h6.4l-1.7 9.2L20.2 9.6h-6.6z"/>',
  moon: '<path d="M15.2 2.2a9.8 9.8 0 1 0 6.6 13.9A8.1 8.1 0 0 1 15.2 2.2z"/><path d="m18.6 4.2.7 1.6 1.7.2-1.3 1.1.4 1.7-1.5-.9-1.5.9.4-1.7L16.2 6l1.7-.2z"/>',
  flake: '<path d="M11 1.5h2v4.1l2.2-1.6 1.2 1.6-3.4 2.5v2.2l1.9-1.1.3-4.2 2 .2-.2 2.7 3.6-2 1 1.7-3.6 2.1 2.5 1.2-.9 1.8-3.8-1.8-1.9 1.1 1.9 1.1 3.8-1.8.9 1.8-2.5 1.2 3.6 2.1-1 1.7-3.6-2 .2 2.7-2 .2-.3-4.2-1.9-1.1v2.2l3.4 2.5-1.2 1.6-2.2-1.6v4.1h-2v-4.1L8.8 20l-1.2-1.6 3.4-2.5v-2.2l-1.9 1.1-.3 4.2-2-.2.2-2.7-3.6 2-1-1.7 3.6-2.1-2.5-1.2.9-1.8 3.8 1.8 1.9-1.1-1.9-1.1-3.8 1.8L3.5 9l2.5-1.2-3.6-2.1 1-1.7 3.6 2-.2-2.7 2-.2.3 4.2L11 8.4V6.2L7.6 3.7l1.2-1.6L11 3.7z"/>',
  flare: '<path d="m12 .8 2.1 7.4 6.5-4.1-4 6.6 7.4 2.1-7.4 2.1 4 6.6-6.5-4.1L12 23.2l-2.1-7.4-6.5 4.1 4-6.6L0 11.2l7.4-2.1-4-6.6 6.5 4.1z"/><circle cx="12" cy="12" r="3.2" fill="#fff"/>',
  swap: '<path d="M4 7.5h11.5V4l5.5 5-5.5 5v-3.5H4zM20 16.5H8.5V20L3 15l5.5-5v3.5H20z"/>',
  snuff: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 0 1 5.6 11.2L7.8 6.4A7 7 0 0 1 12 5zm-5.6 2.8 9.8 9.8A7 7 0 0 1 6.4 7.8z"/>',
  gift: '<path d="M3 9h18v4H3zM4.5 13h15v8.5h-15zM10.5 9h3v12.5h-3zM12 8.6C9.6 3.2 5.4 4.4 6.4 7c.6 1.5 3.4 1.8 5.6 1.6zm0 0c2.4-5.4 6.6-4.2 5.6-1.6-.6 1.5-3.4 1.8-5.6 1.6z"/>',
  grudge: '<path d="M12 2.5C6.5 2.5 3 6.6 3 11.2c0 2.9 1.3 4.6 2.6 5.6v3.7h3.1V19h1.6v1.5h3.4V19h1.6v1.5h3.1v-3.7c1.3-1 2.6-2.7 2.6-5.6 0-4.6-3.5-8.7-9-8.7zM5.8 9.4l4.8 1.7-.5 2.4H6.4c-.9-1.2-.9-2.8-.6-4.1zm12.4 0c.3 1.3.3 2.9-.6 4.1h-3.7l-.5-2.4zM12 14.2l1.4 2.6h-2.8z"/>',
};

const svg = (g: string, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${GLYPH[g]}</svg>`;

/** Accessible name of a card, including the suit picked for a Flare or Swap. */
export function cardLabel(id: Card, as?: number | null): string {
  const c = cardInfo(id);
  if (c.type === 'number') return `${SUITS[c.suit].name} ${c.rank}`;
  const d = actionDef(c.kind);
  return as != null && (c.kind === 'flare' || c.kind === 'swap') ? `${d.name}, ${SUITS[as].name}` : `${d.name} action card`;
}

/**
 * One card as HTML. `as` tints a played Flare or Swap with the suit it named.
 * Number cards: suit colour with the rank big in the middle and the suit glyph in two corners.
 * Action cards: black, with a neon icon and the card's name.
 */
export function cardHTML(id: Card, opts: { as?: number | null; cls?: string; attrs?: string } = {}): string {
  const c = cardInfo(id);
  const cls = `pc ${opts.cls ?? ''}`;
  if (c.type === 'number') {
    const s = SUITS[c.suit];
    return `<div class="${cls} num" style="--c:${s.color};--d:${s.dark}" role="img" aria-label="${cardLabel(id)}" ${opts.attrs ?? ''}>
      <span class="ix tl"><b>${c.rank}</b>${svg(s.glyph)}</span><span class="mid">${svg(s.glyph, 'bg')}<b>${c.rank}</b></span><span class="ix br"><b>${c.rank}</b>${svg(s.glyph)}</span></div>`;
  }
  const d = actionDef(c.kind);
  const tint = opts.as != null ? SUITS[opts.as].color : ACTION_COLOR[c.kind];
  return `<div class="${cls} act ${c.kind}" style="--c:${tint}" role="img" aria-label="${cardLabel(id, opts.as)}" ${opts.attrs ?? ''}>
    <span class="ix tl">${svg(c.kind)}</span><span class="mid">${svg(c.kind, 'ic')}<em>${d.name}</em>${opts.as != null ? `<small>${SUITS[opts.as].name}</small>` : ''}</span><span class="ix br">${svg(c.kind)}</span></div>`;
}

export const ACTION_COLOR: Record<ActionKind, string> = { flare: '#ffb21a', swap: '#ff3fa4', snuff: '#9aa3b5', gift: '#3be08a', grudge: '#ff3b2f' };

export const backHTML = (cls = '') => `<div class="pc back ${cls}" aria-hidden="true"><span>${svg('flame')}</span></div>`;

export const suitChip = (i: number | null) => (i === null ? '<span class="chip off">No trump</span>' : `<span class="chip" style="--c:${SUITS[i].color}">${svg(SUITS[i].glyph)}${SUITS[i].name}</span>`);
