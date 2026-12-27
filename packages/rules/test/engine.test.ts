import { describe, expect, it } from 'vitest';
import {
  BASE_RULES, DECK_SIZE, NUMBER_CARDS, PRESETS, RANKS, actionKind, apply, botAction, cardInfo, createGame, ladderFor, legalCards,
  rulesSummary, sanitizeTable, trickWinner, viewFor, type BotLevel, type GameState, type Play, type Rules,
} from '../src/index.js';

const players = (n: number, level: BotLevel = 1) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, bot: true, level }));
const card = (suit: number, rank: number) => suit * RANKS + rank;
const actionId = (k: string) => [...Array(DECK_SIZE - NUMBER_CARDS).keys()].map(i => i + NUMBER_CARDS).find(c => actionKind(c) === k)!;

function playOut(s: GameState, levels: BotLevel[]) {
  let guard = 0;
  while (s.phase.k !== 'over') {
    const seat = s.cur;
    const a = botAction(s, levels[seat])!;
    const r = apply(s, seat, a);
    if (!r.ok) throw new Error(`${r.error} ${JSON.stringify(a)} at round ${s.round}`);
    if (++guard > 5000) throw new Error('game did not end');
  }
}

describe('deck and setup', () => {
  it('has 96 number cards and 18 action cards', () => {
    expect(NUMBER_CARDS).toBe(96);
    expect(DECK_SIZE).toBe(114);
    expect(cardInfo(card(2, 15))).toEqual({ id: card(2, 15), type: 'number', suit: 2, rank: 15 });
  });

  it('deals the right hand sizes, no card twice, and turns up a number card for trump', () => {
    const s = createGame({ rules: BASE_RULES, ladder: 'classic', players: players(8), seed: 42 });
    expect(s.handSize).toBe(10);
    const all = [...s.players.flatMap(p => p.hand), ...s.deck, s.trumpCard!];
    expect(new Set(all).size).toBe(all.length);
    expect(s.trumpCard! < NUMBER_CARDS).toBe(true);
    expect(s.trump).toBe(cardInfo(s.trumpCard!).type === 'number' ? (cardInfo(s.trumpCard!) as any).suit : null);
    expect(s.cur).toBe((s.dealer + 1) % 8);
  });
});

describe('tricks', () => {
  const P = (seat: number, c: number, as: number | null = null): Play => ({ seat, card: c, as });

  it('highest card of the led suit wins without trump', () => {
    expect(trickWinner([P(0, card(1, 5)), P(1, card(1, 9)), P(2, card(3, 15))], null)).toBe(1);
  });
  it('any trump beats the led suit', () => {
    expect(trickWinner([P(0, card(1, 15)), P(1, card(4, 0))], 4)).toBe(1);
  });
  it('a Flare counts as a 16 of its named suit, and the first of two Flares wins', () => {
    const f = actionId('flare');
    expect(trickWinner([P(0, card(1, 15)), P(1, f, 1)], null)).toBe(1);
    expect(trickWinner([P(0, f, 2), P(1, f + 1, 2)], null)).toBe(0);
    expect(trickWinner([P(0, card(1, 3)), P(1, f, 0)], null)).toBe(0); // off-suit Flare, no trump
  });
  it('action cards with no suit never win, and the first suited card sets the led suit', () => {
    expect(trickWinner([P(0, actionId('gift')), P(1, card(2, 1)), P(2, card(2, 0))], null)).toBe(1);
    expect(trickWinner([P(0, actionId('gift'))], null)).toBe(null);
  });
});

describe('play rules', () => {
  function rigged(): GameState {
    const s = createGame({ rules: { ...BASE_RULES, maxHand: 3 }, ladder: null, players: players(2), seed: 1 });
    s.players[0].hand = [card(0, 5), card(1, 7), actionId('snuff')];
    s.players[1].hand = [card(0, 9), card(1, 2), actionId('swap')];
    s.trump = 2;
    s.dealer = 1; s.cur = 0; s.leader = 0;
    return s;
  }

  it('makes you follow suit, but always allows action cards', () => {
    const s = rigged();
    expect(apply(s, 0, { type: 'bid', n: 1 }).ok).toBe(true);
    expect(apply(s, 1, { type: 'bid', n: 1 }).ok).toBe(true);
    expect(apply(s, 0, { type: 'play', card: card(0, 5) }).ok).toBe(true);
    expect(legalCards(s, 1).sort()).toEqual([card(0, 9), actionId('swap')].sort());
    expect(apply(s, 1, { type: 'play', card: card(1, 2) }).ok).toBe(false);
    expect(apply(s, 1, { type: 'play', card: actionId('swap') }).ok).toBe(false); // needs a suit
    expect(apply(s, 1, { type: 'play', card: actionId('swap'), as: 0 }).ok).toBe(true);
    // Swap made Ember (0) trump right away, but seat 0's 5 is still the only suited card: seat 0 wins.
    expect(s.lastTrick!.winner).toBe(0);
    expect(s.trump).toBe(0);
  });

  it('Snuff puts trump out for the rest of the round', () => {
    const s = rigged();
    apply(s, 0, { type: 'bid', n: 0 }); apply(s, 1, { type: 'bid', n: 0 });
    apply(s, 0, { type: 'play', card: actionId('snuff') });
    expect(s.trump).toBe(null);
  });

  it('Gift and Grudge move the trick winner\'s score by 5', () => {
    const s = rigged();
    s.players[0].hand[2] = actionId('grudge');
    apply(s, 0, { type: 'bid', n: 0 }); apply(s, 1, { type: 'bid', n: 0 });
    apply(s, 0, { type: 'play', card: actionId('grudge') });
    apply(s, 1, { type: 'play', card: card(0, 9) });
    expect(s.lastTrick!.winner).toBe(1);
    expect(s.players[1].score).toBe(-5);
  });

  it('scores 1 per trick plus the exact bonus, or minus the miss penalty', () => {
    const s = createGame({ rules: { ...BASE_RULES, maxHand: 1, actions: false }, ladder: null, players: players(2), seed: 3 });
    s.players[0].hand = [card(1, 10)]; s.players[1].hand = [card(1, 4)]; s.trump = 5;
    const first = s.cur, second = 1 - first;
    apply(s, first, { type: 'bid', n: 1 }); apply(s, second, { type: 'bid', n: 1 });
    apply(s, first, { type: 'play', card: s.players[first].hand[0] }); apply(s, second, { type: 'play', card: s.players[second].hand[0] });
    expect(s.phase.k).toBe('over');
    const w = s.history[0].tricks.indexOf(1);
    expect(s.players[w].score).toBe(1 + 10);
    expect(s.players[1 - w].score).toBe(-5);
    expect(s.final![0].seat).toBe(w);
  });

  it('with no even bids, the dealer cannot make the bids add up', () => {
    const s = createGame({ rules: { ...BASE_RULES, noEvenBids: true }, ladder: 'cutthroat', players: players(3), seed: 5 });
    const order = [s.cur, (s.cur + 1) % 3, s.dealer];
    apply(s, order[0], { type: 'bid', n: 3 });
    apply(s, order[1], { type: 'bid', n: 3 });
    const r = apply(s, order[2], { type: 'bid', n: 4 });
    expect(r.ok).toBe(false);
    expect(apply(s, order[2], { type: 'bid', n: 5 }).ok).toBe(true);
  });

  it('rejects moves out of turn', () => {
    const s = createGame({ rules: BASE_RULES, ladder: null, players: players(3), seed: 9 });
    expect(apply(s, (s.cur + 1) % 3, { type: 'bid', n: 1 }).ok).toBe(false);
  });
});

describe('full games', () => {
  for (const n of [2, 3, 4, 5, 6, 7, 8]) {
    it(`plays to the end with ${n} players at mixed bot levels`, () => {
      for (let seed = 1; seed <= 6; seed++) {
        const levels = Array.from({ length: n }, (_, i) => ((seed + i) % 4) as BotLevel);
        const s = createGame({ rules: PRESETS.classic.rules, ladder: 'classic', players: players(n).map((p, i) => ({ ...p, level: levels[i] })), seed });
        playOut(s, levels);
        expect(s.history).toHaveLength(10);
        s.history.forEach((h, i) => expect(h.tricks.reduce((a, b) => a + b, 0)).toBe(10 - i));
        expect(s.final!.map(f => f.place)[0]).toBe(1);
      }
    }, 60000);
  }

  it('cutthroat games never end a round with bids equal to tricks', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = createGame({ rules: PRESETS.cutthroat.rules, ladder: 'cutthroat', players: players(4, 2), seed });
      playOut(s, [2, 2, 2, 2]);
      s.history.forEach(h => expect(h.bids.reduce((a, b) => a + b, 0)).not.toBe(h.hand));
    }
  }, 60000);

  it('smarter bots beat random bots over many games', () => {
    let smart = 0, easy = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const levels: BotLevel[] = seed % 2 ? [3, 0, 3, 0] : [0, 3, 0, 3];
      const s = createGame({ rules: PRESETS.classic.rules, ladder: null, players: players(4), seed });
      playOut(s, levels);
      s.players.forEach((p, i) => (levels[i] ? (smart += p.score) : (easy += p.score)));
    }
    expect(smart).toBeGreaterThan(easy);
  }, 60000);
});

describe('hidden information', () => {
  it('a view shows only your own hand, and spectators see none', () => {
    const s = createGame({ rules: BASE_RULES, ladder: null, players: players(4), seed: 11 });
    const v = viewFor(s, 2);
    expect(v.hand.sort()).toEqual(s.players[2].hand.slice().sort());
    expect(JSON.stringify(v)).not.toContain('"deck"');
    expect(v.seats.every(x => !('hand' in x))).toBe(true);
    expect(viewFor(s, null).hand).toEqual([]);
  });
});

describe('settings', () => {
  it('only exact presets are ranked', () => {
    expect(ladderFor(PRESETS.quick.rules)).toBe('quick');
    expect(ladderFor({ ...PRESETS.quick.rules, exactBonus: 15 } as Rules)).toBe(null);
  });
  it('cleans up untrusted table settings', () => {
    const t = sanitizeTable({ maxHand: 99, players: 12, exactBonus: 7, name: ' x '.repeat(40) });
    expect(t.maxHand).toBe(10);
    expect(t.players).toBe(8);
    expect(t.exactBonus).toBe(BASE_RULES.exactBonus);
    expect(t.name.length).toBeLessThanOrEqual(40);
    expect(rulesSummary(t).length).toBeGreaterThan(3);
  });
});
