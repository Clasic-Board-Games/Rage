import { actor, bidOptions, legalCards, ledSuit, trickWinner, type GameState, type Phase, type Play, type RoundRecord, type TrickRecord } from './engine.js';
import type { Card, LadderId, Rules } from './constants.js';

export interface SeatView { id: string; name: string; bot: boolean; level: number; score: number; bid: number | null; tricks: number; handCount: number }

export interface GameView {
  rules: Rules;
  ladder: LadderId | null;
  seats: SeatView[];
  round: number;
  rounds: number;
  handSize: number;
  dealer: number;
  trump: number | null;
  trumpCard: Card | null;
  leader: number;
  trick: Play[];
  led: number | null;
  /** Who is winning the trick on the table right now. */
  winning: number | null;
  lastTrick: TrickRecord | null;
  trickNo: number;
  history: RoundRecord[];
  turn: number;
  startedAt: number;
  phase: Phase;
  actor: number;
  log: GameState['log'];
  final: GameState['final'];
  /** Your seat, or null for spectators. */
  you: number | null;
  hand: Card[];
  legal: Card[];
  bids: number[];
}

/** Sort a hand by suit then rank, action cards last. */
export const sortHand = (h: Card[]) => h.slice().sort((a, b) => a - b);

/** What one seat (or a spectator, seat null) is allowed to see. Never includes the deck or other hands. */
export function viewFor(s: GameState, seat: number | null): GameView {
  const a = actor(s);
  const mine = seat !== null && a === seat;
  return {
    rules: s.rules, ladder: s.ladder,
    seats: s.players.map(p => ({ id: p.id, name: p.name, bot: p.bot, level: p.level, score: p.score, bid: p.bid, tricks: p.tricks, handCount: p.hand.length })),
    round: s.round, rounds: s.rounds, handSize: s.handSize, dealer: s.dealer, trump: s.trump, trumpCard: s.trumpCard,
    leader: s.leader, trick: s.trick.slice(), led: ledSuit(s.trick), winning: trickWinner(s.trick, s.trump), lastTrick: s.lastTrick, trickNo: s.trickNo,
    history: s.history, turn: s.turn, startedAt: s.startedAt, phase: s.phase, actor: a, log: s.log.slice(-80), final: s.final, you: seat,
    hand: seat === null ? [] : sortHand(s.players[seat].hand),
    legal: mine && s.phase.k === 'play' ? legalCards(s, seat) : [],
    bids: mine && s.phase.k === 'bid' ? bidOptions(s, seat) : [],
  };
}
