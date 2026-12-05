import { GIFT_POINTS, SUITS, actionKind, cardInfo, cardName, fullDeck, type BotLevel, type Card, type LadderId, type Rules } from './constants.js';

/* ------------------------------------------------------------------ types */

export interface Tally { exact: number; tricks: number; giftPoints: number; bestRound: number }

export interface PlayerState {
  id: string;
  name: string;
  bot: boolean;
  /** Bot level. For people it is the level used if they time out or drop (always Easy). */
  level: BotLevel;
  score: number;
  hand: Card[];
  /** This round's bid, null until they bid. */
  bid: number | null;
  /** Tricks taken this round. */
  tricks: number;
  tally: Tally;
}

/** One card on the table. `as` is the suit named for a Flare or Swap. */
export interface Play { seat: number; card: Card; as: number | null }

export interface TrickRecord { plays: Play[]; winner: number; bonus: number; trump: number | null }

export interface RoundRecord { round: number; hand: number; trump: number | null; bids: number[]; tricks: number[]; points: number[] }

export type Phase = { k: 'bid' } | { k: 'play' } | { k: 'over'; reason: string };

export interface LogEntry { n: number; text: string }

export interface FinalStanding { seat: number; id: string; name: string; bot: boolean; score: number; place: number }

export interface GameState {
  v: 1;
  rules: Rules;
  ladder: LadderId | null;
  players: PlayerState[];
  /** Cards left after dealing (never shown to players). */
  deck: Card[];
  round: number;
  rounds: number;
  handSize: number;
  dealer: number;
  /** Trump suit, or null when trump is out (Snuff, or a round without one). */
  trump: number | null;
  /** The card turned up to set trump this round. */
  trumpCard: Card | null;
  cur: number;
  leader: number;
  trick: Play[];
  trickNo: number;
  lastTrick: TrickRecord | null;
  /** Every card played this round, for the bots that count cards. */
  seen: Card[];
  history: RoundRecord[];
  turn: number;
  startedAt: number;
  endedAt: number | null;
  phase: Phase;
  log: LogEntry[];
  logN: number;
  seed: number;
  final: FinalStanding[] | null;
}

export type Action = { type: 'bid'; n: number } | { type: 'play'; card: Card; as?: number };

export type Result = { ok: true } | { ok: false; error: string };

export interface NewPlayer { id: string; name: string; bot: boolean; level?: BotLevel }

/* ------------------------------------------------------------------ helpers */

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function log(s: GameState, text: string) {
  s.log.push({ n: ++s.logN, text });
  if (s.log.length > 200) s.log.shift();
}

const tallyOf = (p: PlayerState) => p.tally;
export { tallyOf };

/** Seat expected to act now, or -1 when the game is over. */
export const actor = (s: GameState) => (s.phase.k === 'over' ? -1 : s.cur);

/** Suit a played card counts as: number card's suit, a Flare's named suit, or null for other actions. */
export function playSuit(p: Play): number | null {
  const c = cardInfo(p.card);
  if (c.type === 'number') return c.suit;
  return c.kind === 'flare' ? p.as : null;
}
/** Rank a played card counts as (Flare is 16), or -1 when it cannot win. */
export function playRank(p: Play): number {
  const c = cardInfo(p.card);
  if (c.type === 'number') return c.rank;
  return c.kind === 'flare' ? 16 : -1;
}

/** The suit everyone must follow: the first card in the trick that has a suit. */
export const ledSuit = (trick: Play[]): number | null => {
  for (const p of trick) { const su = playSuit(p); if (su !== null) return su; }
  return null;
};

/** Seat that wins these plays with this trump, or null if no card can win yet (only actions). */
export function trickWinner(trick: Play[], trump: number | null): number | null {
  const led = ledSuit(trick);
  if (led === null) return null;
  let best: Play | null = null, bestScore = -1;
  for (const p of trick) {
    const su = playSuit(p);
    if (su === null) continue;
    const r = playRank(p);
    const score = su === trump ? 100 + r : su === led ? r : -1;
    if (score > bestScore) { best = p; bestScore = score; } // ties (two Flares): the first one played stays
  }
  return best ? best.seat : null;
}

/** Cards this seat may play now. Action cards are always allowed. */
export function legalCards(s: GameState, seat: number): Card[] {
  const hand = s.players[seat].hand;
  const led = ledSuit(s.trick);
  if (led === null) return hand.slice();
  const follow = hand.filter(c => { const i = cardInfo(c); return i.type === 'number' && i.suit === led; });
  if (!follow.length) return hand.slice();
  return hand.filter(c => c >= 96 || follow.includes(c));
}

/** Bids this seat may make now. */
export function bidOptions(s: GameState, seat: number): number[] {
  const all = [...Array(s.handSize + 1).keys()];
  const lastToBid = s.dealer === seat && s.players.filter(p => p.bid === null).length === 1;
  if (!s.rules.noEvenBids || !lastToBid) return all;
  const sum = s.players.reduce((a, p) => a + (p.bid ?? 0), 0);
  return all.filter(b => b + sum !== s.handSize);
}

/* ------------------------------------------------------------------ setup */

export function createGame(opts: { rules: Rules; ladder: LadderId | null; players: NewPlayer[]; seed?: number; now?: number }): GameState {
  const { rules } = opts;
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const n = opts.players.length;
  const s: GameState = {
    v: 1, rules, ladder: opts.ladder,
    players: opts.players.map(p => ({ id: p.id, name: p.name, bot: p.bot, level: p.level ?? 0, score: 0, hand: [], bid: null, tricks: 0, tally: { exact: 0, tricks: 0, giftPoints: 0, bestRound: 0 } })),
    deck: [], round: 0, rounds: rules.maxHand, handSize: 0, dealer: n - 1, trump: null, trumpCard: null,
    cur: 0, leader: 0, trick: [], trickNo: 0, lastTrick: null, seen: [], history: [],
    turn: 0, startedAt: opts.now ?? Date.now(), endedAt: null, phase: { k: 'bid' }, log: [], logN: 0, seed, final: null,
  };
  log(s, `New ${opts.ladder ? 'ranked' : 'casual'} table with ${n} players. ${rules.maxHand} rounds to play.`);
  startRound(s);
  return s;
}

function startRound(s: GameState) {
  const n = s.players.length;
  s.round++;
  s.handSize = s.rules.maxHand - s.round + 1;
  s.dealer = (s.dealer + 1) % n;
  const rng = mulberry32(s.seed + s.round * 7919);
  const deck = fullDeck(s.rules.actions);
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  for (const p of s.players) { p.hand = deck.splice(0, s.handSize); p.bid = null; p.tricks = 0; }
  // Turn up cards until a number card shows: its suit is trump.
  let up: Card | undefined;
  while ((up = deck.pop()) !== undefined && up >= 96) { /* action cards are set aside */ }
  s.trumpCard = up ?? null;
  s.trump = up === undefined ? null : cardInfo(up).type === 'number' ? (cardInfo(up) as { suit: number }).suit : null;
  s.deck = deck;
  s.trick = []; s.trickNo = 0; s.seen = []; // lastTrick stays, so the last trick of a round can still be shown
  s.cur = (s.dealer + 1) % n;
  s.leader = s.cur;
  s.phase = { k: 'bid' };
  s.turn++;
  log(s, `Round ${s.round}: ${s.handSize} card${s.handSize > 1 ? 's' : ''} each. ${s.players[s.dealer].name} deals. Trump is ${s.trump === null ? 'out' : SUITS[s.trump].name}.`);
}

function endRound(s: GameState, now: number) {
  const R = s.rules;
  const rec: RoundRecord = { round: s.round, hand: s.handSize, trump: s.trump, bids: [], tricks: [], points: [] };
  const parts: string[] = [];
  for (const p of s.players) {
    const hit = p.bid === p.tricks;
    const pts = p.tricks + (hit ? R.exactBonus : -R.missPenalty);
    p.score += pts;
    if (hit) p.tally.exact++;
    p.tally.bestRound = Math.max(p.tally.bestRound, pts);
    rec.bids.push(p.bid ?? 0); rec.tricks.push(p.tricks); rec.points.push(pts);
    parts.push(`${p.name} ${p.tricks}/${p.bid} ${pts >= 0 ? '+' : ''}${pts}`);
  }
  s.history.push(rec);
  log(s, `Round ${s.round} scores: ${parts.join(', ')}.`);
  if (s.round >= s.rounds) return endGame(s, `All ${s.rounds} rounds played`, now);
  startRound(s);
}

/** No clock-based ending in this game. The server still calls this between moves. */
export function checkClock(_s: GameState, _now: number): boolean { return false; }

export function endGame(s: GameState, reason: string, now = Date.now()) {
  const order = s.players.map((p, seat) => ({ seat, p })).sort((a, b) => b.p.score - a.p.score);
  s.final = order.map(({ seat, p }) => ({ seat, id: p.id, name: p.name, bot: p.bot, score: p.score, place: order.findIndex(x => x.p.score === p.score) + 1 }));
  s.phase = { k: 'over', reason };
  s.endedAt = now;
  log(s, `Game over: ${reason}. ${s.final.filter(f => f.place === 1).map(f => f.name).join(' and ')} win${s.final.filter(f => f.place === 1).length > 1 ? '' : 's'} with ${order[0].p.score} points.`);
}

function finishTrick(s: GameState, now: number) {
  const winner = trickWinner(s.trick, s.trump) ?? s.leader;
  const w = s.players[winner];
  let bonus = 0;
  for (const p of s.trick) {
    const k = actionKind(p.card);
    if (k === 'gift') bonus += GIFT_POINTS;
    if (k === 'grudge') bonus -= GIFT_POINTS;
  }
  w.tricks++; w.tally.tricks++;
  if (bonus) { w.score += bonus; w.tally.giftPoints += bonus; }
  s.lastTrick = { plays: s.trick, winner, bonus, trump: s.trump };
  log(s, `${w.name} takes the trick${bonus ? ` and ${bonus > 0 ? 'gains' : 'loses'} ${Math.abs(bonus)} points` : ''}.`);
  s.trick = [];
  s.trickNo++;
  s.leader = s.cur = winner;
  if (s.players.every(p => !p.hand.length)) endRound(s, now);
}

/* ------------------------------------------------------------------ actions */

const isInt = (v: unknown): v is number => Number.isInteger(v);

export function apply(s: GameState, seat: number, a: Action, now = Date.now()): Result {
  if (s.phase.k === 'over') return { ok: false, error: 'The game is over' };
  if (seat !== actor(s)) return { ok: false, error: 'It is not your move' };
  const p = s.players[seat], n = s.players.length;
  switch (a?.type) {
    case 'bid': {
      if (s.phase.k !== 'bid') return { ok: false, error: 'Bidding is over for this round' };
      if (!isInt(a.n) || !bidOptions(s, seat).includes(a.n)) {
        return { ok: false, error: isInt(a.n) && a.n >= 0 && a.n <= s.handSize ? `You can't bid ${a.n}: the bids may not add up to ${s.handSize}` : 'Invalid bid' };
      }
      p.bid = a.n;
      log(s, `${p.name} bids ${a.n}.`);
      s.turn++;
      if (s.players.every(x => x.bid !== null)) { s.phase = { k: 'play' }; s.cur = s.leader; }
      else s.cur = (s.cur + 1) % n;
      return { ok: true };
    }
    case 'play': {
      if (s.phase.k !== 'play') return { ok: false, error: 'Not time to play a card' };
      if (!isInt(a.card) || !p.hand.includes(a.card)) return { ok: false, error: 'That card is not in your hand' };
      if (!legalCards(s, seat).includes(a.card)) return { ok: false, error: `You must follow ${SUITS[ledSuit(s.trick)!].name} if you can (or play an action card)` };
      const k = actionKind(a.card);
      const needsSuit = k === 'flare' || k === 'swap';
      if (needsSuit && !(isInt(a.as) && a.as >= 0 && a.as < SUITS.length)) return { ok: false, error: 'Pick a suit for that card' };
      const play: Play = { seat, card: a.card, as: needsSuit ? a.as! : null };
      p.hand.splice(p.hand.indexOf(a.card), 1);
      s.trick.push(play);
      s.seen.push(a.card);
      if (k === 'swap') { s.trump = play.as; log(s, `${p.name} plays Swap: trump is now ${SUITS[play.as!].name}.`); }
      else if (k === 'snuff') { s.trump = null; log(s, `${p.name} plays Snuff: no trump for the rest of the round.`); }
      else log(s, `${p.name} plays ${cardName(a.card, play.as)}.`);
      s.turn++;
      if (s.trick.length === n) finishTrick(s, now);
      else s.cur = (s.cur + 1) % n;
      return { ok: true };
    }
    default:
      return { ok: false, error: 'Unknown action' };
  }
}
