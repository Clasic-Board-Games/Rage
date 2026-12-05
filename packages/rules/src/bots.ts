import { RANKS, SUITS, actionKind, cardInfo, isAction, type BotLevel, type Card } from './constants.js';
import { actor, apply, bidOptions, legalCards, ledSuit, trickWinner, type Action, type GameState, type Play } from './engine.js';

/**
 * Bot levels:
 *  0 Easy: random legal moves.
 *  1 Normal: bids from high cards, tries to win when it needs tricks and duck when it doesn't.
 *  2 Hard: bids by playing the round out a few times in its head, and plays action cards on purpose
 *     (Swap to its best suit, Gift on its own tricks, Grudge on others').
 *  3 Expert: plays the round out many more times before bidding, and counts the cards already played.
 */

const rnd = (n: number) => Math.floor(Math.random() * n);
const num = (c: Card) => cardInfo(c) as { suit: number; rank: number };

/** Rough chance a card takes a trick. */
function cardStrength(s: GameState, c: Card, level: BotLevel): number {
  const n = s.players.length;
  const k = actionKind(c);
  if (k === 'flare') return 0.95;
  if (k) return k === 'swap' && level >= 2 ? 0.25 : 0;
  const { suit, rank } = num(c);
  const crowd = (n - 1) / 3; // more opponents, fewer of your high cards hold up
  if (suit === s.trump) return Math.min(1, Math.max(0, (rank - 4) / 11) * (1.15 - crowd * 0.12));
  return Math.max(0, (rank - 11) / 4) * Math.max(0.2, 0.9 - crowd * 0.25);
}

/**
 * Expert bidding: deal the cards we can't see at random many times, play each round out with Normal bots,
 * and pick the bid with the best average score.
 */
function simulateBid(s: GameState, seat: number, opts: number[], samples: number): number {
  const unknown = [...s.deck, ...s.players.flatMap((p, i) => (i === seat ? [] : p.hand))];
  const total = new Map<number, number>(opts.map(b => [b, 0]));
  for (let k = 0; k < samples; k++) {
    const pool = unknown.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = rnd(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    for (const b of opts) {
      const t: GameState = structuredClone({ ...s, log: [], history: [] });
      let at = 0;
      t.players.forEach((p, i) => { if (i !== seat) { p.hand = pool.slice(at, at + p.hand.length); at += p.hand.length; } });
      t.rounds = t.round; // stop after this round
      let guard = 0;
      while (t.phase.k !== 'over' && guard++ < 400) {
        const who = t.cur;
        const a: Action = t.phase.k === 'bid' ? { type: 'bid', n: who === seat ? b : chooseBid(t, who, 1) } : botAction(t, 1)!;
        if (!apply(t, who, a).ok) apply(t, who, botAction(t, 0)!);
      }
      total.set(b, total.get(b)! + (t.history[0]?.points[seat] ?? 0));
    }
  }
  return opts.slice().sort((a, b) => total.get(b)! - total.get(a)! || a - b)[0];
}

function chooseBid(s: GameState, seat: number, level: BotLevel): number {
  const opts = bidOptions(s, seat);
  if (level === 0) return opts[rnd(opts.length)];
  if (level >= 2) return simulateBid(s, seat, opts, level === 3 ? 24 : 6);
  const hand = s.players[seat].hand;
  const est = hand.reduce((a, c) => a + cardStrength(s, c, level), 0);
  const want = Math.round(est);
  return opts.slice().sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || a - b)[0];
}

/** Which suit to name for a Flare or Swap: the suit we hold most of (ties: highest cards). */
function bestSuit(hand: Card[], exclude: Card): number {
  const score = SUITS.map(() => 0);
  for (const c of hand) if (c !== exclude && !isAction(c)) score[num(c).suit] += 1 + num(c).rank / 20;
  return score.indexOf(Math.max(...score));
}

/** Expert card counting: how many higher cards of a suit are still unseen (not in our hand, not played). */
function higherUnseen(s: GameState, seat: number, suit: number, rank: number): number {
  const hand = new Set(s.players[seat].hand);
  const seen = new Set(s.seen);
  let k = 0;
  for (let r = rank + 1; r < RANKS; r++) { const id = suit * RANKS + r; if (!hand.has(id) && !seen.has(id)) k++; }
  return k;
}

function wouldWin(s: GameState, seat: number, card: Card, as: number | null): boolean {
  const k = actionKind(card);
  const trump = k === 'swap' ? as : k === 'snuff' ? null : s.trump;
  const plays: Play[] = [...s.trick, { seat, card, as }];
  const w = trickWinner(plays, trump);
  return w === seat;
}

function choosePlay(s: GameState, seat: number, level: BotLevel): Action {
  const p = s.players[seat];
  const legal = legalCards(s, seat);
  const suitFor = (c: Card) => (actionKind(c) === 'flare' || actionKind(c) === 'swap' ? bestSuit(p.hand, c) : undefined);
  if (level === 0) { const c = legal[rnd(legal.length)]; const k = actionKind(c); return { type: 'play', card: c, as: k === 'flare' || k === 'swap' ? rnd(SUITS.length) : undefined }; }

  const need = (p.bid ?? 0) - p.tricks;
  const n = s.players.length;
  const last = s.trick.length === n - 1;
  const cur = trickWinner(s.trick, s.trump);
  const numbers = legal.filter(c => !isAction(c));
  const has = (k: string) => legal.find(c => actionKind(c) === k);

  if (level >= 2) {
    // Gift: drop it on a trick we are sure to win and want; Grudge: drop it on a trick someone else is taking.
    const gift = has('gift'), grudge = has('grudge');
    if (gift && last && cur === seat && need > 0) return { type: 'play', card: gift };
    if (grudge && cur !== null && cur !== seat && (last || s.trick.length >= n - 2)) return { type: 'play', card: grudge };
    // Swap trump to our long suit when we still need several tricks.
    const swap = has('swap');
    if (swap && need >= 2 && s.trick.length === 0) { const su = bestSuit(p.hand, swap); if (su !== s.trump) return { type: 'play', card: swap, as: su }; }
    // Snuff when trump is hurting us: we want no more tricks and hold high trumps.
    const snuff = has('snuff');
    if (snuff && need <= 0 && s.trump !== null && p.hand.some(c => !isAction(c) && num(c).suit === s.trump && num(c).rank >= 9)) return { type: 'play', card: snuff };
  }

  const rank = (c: Card) => (isAction(c) ? (actionKind(c) === 'flare' ? 30 : -1) : (num(c).suit === s.trump ? 16 : 0) + num(c).rank);
  const byLow = numbers.slice().sort((a, b) => rank(a) - rank(b));
  const pool = byLow.length ? byLow : legal.slice().sort((a, b) => rank(a) - rank(b));
  const flare = has('flare');

  if (need > 0) {
    const winners = pool.filter(c => wouldWin(s, seat, c, null));
    if (winners.length) {
      // Lowest card that wins now; when leading, an Expert prefers a card nothing unseen can beat.
      if (level >= 3 && s.trick.length === 0) {
        const safe = winners.filter(c => !isAction(c) && higherUnseen(s, seat, num(c).suit, num(c).rank) === 0 && (num(c).suit === s.trump || s.trump === null));
        if (safe.length) return { type: 'play', card: safe[0] };
      }
      // Last to play: the cheapest winner is enough. Otherwise play the strongest, so later cards can't beat it.
      return { type: 'play', card: last ? winners[0] : winners[winners.length - 1] };
    }
    if (flare && (last || need >= 2)) return { type: 'play', card: flare, as: ledSuit(s.trick) ?? suitFor(flare) };
    return { type: 'play', card: pool[0] }; // can't win: throw the lowest
  }

  // Ducking: play the highest card that still loses; if every card wins, dump the highest so it can't hurt later.
  const losers = pool.filter(c => !wouldWin(s, seat, c, null));
  if (losers.length) return { type: 'play', card: losers[losers.length - 1] };
  const harmless = legal.find(c => ['snuff', 'gift', 'grudge', 'swap'].includes(actionKind(c) ?? ''));
  if (harmless) { const k = actionKind(harmless); if (k !== 'gift') return { type: 'play', card: harmless, as: k === 'swap' ? suitFor(harmless) : undefined }; }
  const c = pool[pool.length - 1];
  return { type: 'play', card: c, as: suitFor(c) };
}

/** The bot's move for whoever is to act, or null when the game is over. */
export function botAction(s: GameState, level: BotLevel): Action | null {
  const seat = actor(s);
  if (seat < 0) return null;
  if (s.phase.k === 'bid') return { type: 'bid', n: chooseBid(s, seat, level) };
  const a = choosePlay(s, seat, level);
  if (a.type === 'play') {
    const k = actionKind(a.card);
    // Every Flare and Swap names a suit: fill one in if a branch above left it out.
    if ((k === 'flare' || k === 'swap') && a.as === undefined) a.as = k === 'flare' ? ledSuit(s.trick) ?? bestSuit(s.players[seat].hand, a.card) : bestSuit(s.players[seat].hand, a.card);
    if (k !== 'flare' && k !== 'swap') delete a.as;
  }
  return a;
}
