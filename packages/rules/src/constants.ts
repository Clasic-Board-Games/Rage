/* Tantrum: an original bid-your-tricks card game. Names, art and wording are our own. */

export interface Suit { name: string; color: string; dark: string; glyph: 'flame' | 'wave' | 'leaf' | 'bolt' | 'moon' | 'flake' }

/** Six suits of 16 cards, ranked 0 to 15. */
export const SUITS: readonly Suit[] = [
  { name: 'Ember', color: '#ff4b2b', dark: '#9e1f0b', glyph: 'flame' },
  { name: 'Tide', color: '#2d7ff0', dark: '#123f8a', glyph: 'wave' },
  { name: 'Moss', color: '#27a85a', dark: '#11602f', glyph: 'leaf' },
  { name: 'Volt', color: '#f5c21b', dark: '#8a6a00', glyph: 'bolt' },
  { name: 'Dusk', color: '#9255e0', dark: '#4b2287', glyph: 'moon' },
  { name: 'Frost', color: '#25c6d6', dark: '#0d6b75', glyph: 'flake' },
];
export const RANKS = 16;
export const NUMBER_CARDS = SUITS.length * RANKS;

export type ActionKind = 'flare' | 'snuff' | 'swap' | 'grudge' | 'gift';
export interface ActionDef { kind: ActionKind; name: string; count: number; text: string }

/** Action cards. Any of them can be played at any time, even when you could follow suit. */
export const ACTIONS: readonly ActionDef[] = [
  { kind: 'flare', name: 'Flare', count: 6, text: 'Name a suit. Counts as a 16 of that suit, higher than any number card.' },
  { kind: 'swap', name: 'Swap', count: 4, text: 'Name a new trump suit. It takes effect right away, for this trick too.' },
  { kind: 'snuff', name: 'Snuff', count: 4, text: 'Puts out trump for the rest of the round, starting with this trick.' },
  { kind: 'gift', name: 'Gift', count: 2, text: 'Whoever wins this trick gains 5 points.' },
  { kind: 'grudge', name: 'Grudge', count: 2, text: 'Whoever wins this trick loses 5 points.' },
];
export const GIFT_POINTS = 5;

export type LadderId = 'classic' | 'quick' | 'cutthroat';

export interface Rules {
  /** Cards dealt in round 1. Each round deals one fewer, down to 1, so this is also the number of rounds. */
  maxHand: number;
  /** Points for hitting your bid exactly, on top of 1 point per trick. */
  exactBonus: number;
  /** Points lost when you miss your bid (over or under). */
  missPenalty: number;
  /** Shuffle the action cards into the deck. */
  actions: boolean;
  /** The last bidder may not make the total bids equal the number of tricks, so someone always misses. */
  noEvenBids: boolean;
  /** Seconds per move, 0 for no timer. An Easy bot moves when it runs out. */
  timer: number;
}

export interface TableOptions { name: string; players: number; ranked: boolean }
export type TableSettings = Rules & TableOptions;

export const BASE_RULES: Rules = { maxHand: 10, exactBonus: 10, missPenalty: 5, actions: true, noEvenBids: false, timer: 60 };

export interface Preset { label: string; desc: string; rules: Rules }

export const PRESETS: Record<LadderId, Preset> = {
  classic: { label: 'Classic', desc: '10 rounds, 10 cards down to 1', rules: { ...BASE_RULES } },
  quick: { label: 'Quick', desc: '6 rounds, about 15 minutes', rules: { ...BASE_RULES, maxHand: 6, timer: 45 } },
  cutthroat: { label: 'Cutthroat', desc: 'Someone always misses, misses cost 10', rules: { ...BASE_RULES, missPenalty: 10, noEvenBids: true } },
};

export const RULE_KEYS = Object.keys(BASE_RULES) as (keyof Rules)[];

export const BOT_LEVELS = ['Easy', 'Normal', 'Hard', 'Expert'] as const;
export type BotLevel = 0 | 1 | 2 | 3;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

/* ------------------------------------------------------------------ cards */

/**
 * A card is a number. 0..95 are number cards (suit = floor(id / 16), rank = id % 16).
 * 96 and up are action cards, in the order of ACTIONS, `count` of each.
 */
export type Card = number;

const ACTION_IDS: ActionKind[] = ACTIONS.flatMap(a => Array<ActionKind>(a.count).fill(a.kind));
export const DECK_SIZE = NUMBER_CARDS + ACTION_IDS.length;

export type CardInfo =
  | { id: Card; type: 'number'; suit: number; rank: number }
  | { id: Card; type: 'action'; kind: ActionKind };

export function cardInfo(id: Card): CardInfo {
  if (id < NUMBER_CARDS) return { id, type: 'number', suit: Math.floor(id / RANKS), rank: id % RANKS };
  return { id, type: 'action', kind: ACTION_IDS[id - NUMBER_CARDS] };
}
export const isAction = (id: Card) => id >= NUMBER_CARDS;
export const actionKind = (id: Card): ActionKind | null => (isAction(id) ? ACTION_IDS[id - NUMBER_CARDS] : null);
export const actionDef = (k: ActionKind) => ACTIONS.find(a => a.kind === k)!;
export const fullDeck = (actions: boolean): Card[] => [...Array(actions ? DECK_SIZE : NUMBER_CARDS).keys()];

export function cardName(id: Card, as?: number | null): string {
  const c = cardInfo(id);
  if (c.type === 'number') return `${SUITS[c.suit].name} ${c.rank}`;
  const n = actionDef(c.kind).name;
  return (c.kind === 'flare' || c.kind === 'swap') && as != null ? `${n} (${SUITS[as].name})` : n;
}
