import { BASE_RULES, MAX_PLAYERS, MIN_PLAYERS, PRESETS, RULE_KEYS, GIFT_POINTS, type LadderId, type Rules, type TableSettings } from './constants.js';

const clamp = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d;
};
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const pick = <T>(v: unknown, opts: T[], d: T): T => (opts.includes(Number(v) as T) ? (Number(v) as T) : d);

/** Turn untrusted input (from a host's browser) into valid rules. Unknown keys are dropped. */
export function sanitizeRules(input: any): Rules {
  const i = input ?? {}, b = BASE_RULES;
  return {
    maxHand: clamp(i.maxHand, 3, 10, b.maxHand),
    exactBonus: pick(i.exactBonus, [5, 10, 15, 20], b.exactBonus),
    missPenalty: pick(i.missPenalty, [0, 5, 10], b.missPenalty),
    actions: bool(i.actions, b.actions),
    noEvenBids: bool(i.noEvenBids, b.noEvenBids),
    timer: pick(i.timer, [0, 30, 45, 60, 90, 120], b.timer),
  };
}

export function sanitizeTable(input: any): TableSettings {
  const name = String(input?.name ?? 'My table').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40) || 'My table';
  return { ...sanitizeRules(input), name, players: clamp(input?.players, MIN_PLAYERS, MAX_PLAYERS, 4), ranked: input?.ranked !== false };
}

const rulesKey = (r: Rules) => JSON.stringify(RULE_KEYS.map(k => r[k]));

/** A table is ranked only when its rules exactly match an approved preset. Returns that preset's ladder. */
export function ladderFor(r: Rules): LadderId | null {
  const k = rulesKey(r);
  return (Object.keys(PRESETS) as LadderId[]).find(id => rulesKey(PRESETS[id].rules) === k) ?? null;
}

const pts = (n: number) => `${n} point${n === 1 ? '' : 's'}`;

/** Plain-language summary of the rules, shown before joining a table. */
export function rulesSummary(S: Rules): string[] {
  return [
    `${S.maxHand} rounds: ${S.maxHand} cards each in round 1, then one fewer every round down to 1.`,
    'Everyone bids how many tricks they will take. Follow the suit that was led if you can. Trump beats everything else.',
    `1 point per trick, plus ${pts(S.exactBonus)} for hitting your bid exactly.${S.missPenalty ? ` Miss it and you lose ${pts(S.missPenalty)}.` : ' No penalty for missing.'}`,
    S.actions ? `Action cards are in the deck: Flare, Swap, Snuff, Gift (+${GIFT_POINTS}) and Grudge (−${GIFT_POINTS}).` : 'Number cards only, no action cards.',
    S.noEvenBids ? 'The last bidder may not make the bids add up to the number of tricks, so someone always misses.' : 'Any bid is allowed.',
    S.timer ? `${S.timer}-second move timer. An Easy bot moves for you if time runs out.` : 'No move timer.',
  ];
}
