import { ACTIONS, BOT_LEVELS, SUITS, actionKind, cardInfo, type Card, type GameView, type Play } from '@tantrum/rules';
import { backHTML, cardHTML, cardLabel, suitChip } from './cards.js';
import { forget, net, remember, type ChatLine, type TableInfo } from './net.js';
import { app, seatColors } from './state.js';
import { $, $$, ask, closeModal, drawAvatar, esc, initials, toast } from './ui.js';
import { voice } from './voice.js';

/** What the table screen needs from a room: a server table (colyseus) or a practice table (local.ts). */
export interface TableRoom {
  roomId: string;
  reconnectionToken: string;
  onMessage(type: string, cb: (m: any) => void): unknown;
  onLeave(cb: (code: number) => void): unknown;
  send(type: string, m?: unknown): void;
  leave(consented?: boolean): Promise<unknown>;
}

let room: TableRoom | null = null;
let T: TableInfo | null = null;
let chat: ChatLine[] = [];
let lastLog = 0;
let micMode: 'open' | 'ptt' = 'open';
let ptt = false;
let ratings: any = null;
let result: any = null;
let voiceTried = '';
/** Trick shown after it completes, until this time, so people can see who took it. */
let holdUntil = 0;
let holdTrick = '';
let holdTimer = 0;
let seenRounds = 0;

const V = () => T?.view ?? null;
const you = () => T?.you ?? null;
const myTurn = () => { const v = V(); return !!v && v.you !== null && v.actor === v.you && T?.status === 'playing'; };
const colors = () => (V() ? seatColors(V()!.seats.length, you()) : []);
const nm = (v: GameView, i: number) => (i === v.you ? 'You' : v.seats[i].name);

export const currentRoom = () => room;
export const inTable = () => !!room;

/* ------------------------------------------------------------------ joining */

export async function enter(r: TableRoom) {
  if (room && room !== r) await leave(false);
  room = r; T = null; chat = []; ratings = null; result = null; lastLog = 0; voiceTried = ''; holdTrick = ''; seenRounds = 0;
  if (r.reconnectionToken) remember(r as any);
  r.onMessage('table', (t: TableInfo) => { T = t; render(); });
  r.onMessage('chat', (l: ChatLine) => { chat.push(l); chat = chat.slice(-200); renderChat(); });
  r.onMessage('chatHistory', (ls: ChatLine[]) => { chat = ls; renderChat(); });
  r.onMessage('error', (m: string) => toast(m));
  r.onMessage('notice', (m: string) => toast(m));
  r.onMessage('result', (res: any) => { result = res; setTimeout(showResult, 1800); });
  r.onMessage('ratings', (rr: any) => { ratings = rr; if (result) showResult(); });
  r.onMessage('pong', () => {});
  r.onLeave(code => {
    if (room !== r) return;
    room = null; T = null; forget(); void voice.leave();
    if (code === 4001) toast('The host removed you from the table.');
    else if (code > 1000) toast('Disconnected from the table.');
    renderEmpty();
  });
  location.hash = 'play';
}

export async function leave(goLobby = true) {
  const r = room;
  room = null; T = null; forget();
  await voice.leave();
  closeModal();
  if (r) await r.leave(true).catch(() => {});
  renderEmpty();
  if (goLobby) location.hash = 'lobby';
}

function renderEmpty() {
  $('#empty').hidden = false; $('#waiting').hidden = true;
  $('#turnPill').textContent = 'Not at a table'; $('#turnPill').className = 'pill';
  ['#roundPill', '#timerPill', '#rulePill'].forEach(s => ($(s).hidden = true));
  ['#hand', '#opps', '#trick', '#bidBar', '#trumpBox', '#meSeat'].forEach(s => ($(s).innerHTML = ''));
}

/* ------------------------------------------------------------------ voice at the table */

async function syncVoice() {
  if (!T || T.spectator || T.you === null || T.practice) { if (voice.key.startsWith('table:')) await voice.leave(); syncAV(); return; }
  const key = `table:${T.roomId}`;
  if (T.status === 'playing' && voice.key !== key && voiceTried !== key) {
    voiceTried = key; // one attempt per table, so a server without voice isn't asked on every move
    try { await voice.join(key, { mic: micMode === 'open' }); $('#avState').textContent = ''; }
    catch (e: any) { $('#avState').textContent = `(${e.message})`; }
  }
  syncAV();
}

function syncAV() {
  $<HTMLSelectElement>('#micMode').value = micMode;
  $('#micBtn').hidden = micMode === 'ptt';
  $('#pttBtn').hidden = micMode !== 'ptt';
  $('#micBtn').textContent = voice.micOn ? 'Mute me' : 'Unmute me';
  $('#micBtn').classList.toggle('on', !voice.micOn);
  $('#camBtn').textContent = voice.camOn ? 'Turn camera off' : 'Turn camera on';
  $('#camBtn').classList.toggle('on', voice.camOn);
  const noVoice = !voice.room;
  ['#micBtn', '#pttBtn', '#camBtn'].forEach(s => (($(s) as HTMLButtonElement).disabled = noVoice));
  $('#avNote').textContent = T?.practice ? 'Practice tables have no voice: it is just you and the bots.' : 'Your camera stays off until you turn it on.';
}

/* ------------------------------------------------------------------ render */

function render() {
  if (!T) return;
  const v = T.view;
  $('#empty').hidden = true;
  $('#specBar').hidden = !T.spectator;
  $('#specTitle').textContent = `Watching ${T.settings.name}`;
  $('#avBox').hidden = !!T.spectator || !!T.practice;
  $('#rematchBtn').hidden = !(T.status === 'over' && T.seats[T.you ?? -1]?.host);
  const lad = T.ladder ? T.ladder[0].toUpperCase() + T.ladder.slice(1) : null;
  $('#rulePill').hidden = false;
  $('#rulePill').textContent = T.practice ? 'Practice · not ranked' : T.spectator ? `Watching · ${lad ? lad + ' ladder' : 'casual'}` : lad ? `Ranked · ${lad} ladder` : 'Casual · custom rules';
  $('#rulePill').className = 'pill' + (T.spectator ? ' watch' : '');
  renderWaiting();
  void syncVoice();
  if (!v) return;
  const actor = v.actor >= 0 ? v.seats[v.actor] : null;
  $('#turnPill').textContent = T.status === 'over' ? 'Game over' : myTurn() ? (v.phase.k === 'bid' ? 'Your bid' : 'Your turn: play a card') : actor ? `${actor.name} is ${v.phase.k === 'bid' ? 'bidding' : 'thinking'}…` : '';
  $('#turnPill').className = 'pill' + (myTurn() ? ' go' : '');
  $('#roundPill').hidden = false;
  $('#roundPill').textContent = `Round ${v.round} of ${v.rounds} · ${v.handSize} card${v.handSize > 1 ? 's' : ''}`;
  roundSummary(v);
  renderFelt(v);
  renderScores(v);
  renderLog(v);
}

function renderWaiting() {
  const t = T!;
  const w = $('#waiting');
  w.hidden = t.status !== 'waiting';
  if (w.hidden) return;
  const host = t.seats[t.you ?? -1]?.host;
  $('#wTitle').textContent = t.spectator ? `${t.settings.name}: waiting to start` : `${t.settings.name}: waiting for players`;
  $('#wSeats').innerHTML = t.seats.map((s, i) => `<div class="seatrow"><span><span class="dot ${s.connected ? '' : 'off'}"></span>${esc(s.name)}${s.bot ? ` <span class="note">${s.level} bot</span>` : ''}${s.host ? ' <span class="tag">host</span>' : ''}</span>${host && s.bot ? `<button class="pm" data-rm="${i}">Remove</button>` : ''}</div>`).join('') +
    Array.from({ length: t.settings.players - t.seats.length }, () => '<div class="seatrow note">Empty seat: a bot fills it at the start</div>').join('');
  $('#wRules').innerHTML = t.summary.slice(0, 4).map(x => `<li>${esc(x)}</li>`).join('');
  $('#wHost').hidden = !host;
  $('#wNote').textContent = host ? 'Share this table from the lobby, or start now and bots fill the empty seats.' : t.spectator ? 'You will watch once the host starts.' : 'Waiting for the host to start the game.';
}

/** Screen angle for a seat: you at the bottom, the next player to your left, and so on clockwise. */
function seatAngle(v: GameView, i: number) {
  const n = v.seats.length, me = v.you ?? 0;
  return (Math.PI / 2) + (((i - me + n) % n) * 2 * Math.PI) / n;
}

/** Six players or more: opponents sit along the sides and the top, clear of your hand at the bottom. */
const crowded = (v: GameView) => v.seats.length > 5;
function seatSpot(v: GameView, i: number): [number, number] {
  const n = v.seats.length;
  if (!crowded(v)) { const a = seatAngle(v, i); return [50 + Math.cos(a) * 41, 46 + Math.sin(a) * 40]; }
  const spots: [number, number][] = [[50, 84], [12.5, 55], [12.5, 35], ...[[50], [36, 64], [27, 52, 77]][n - 6].map((x): [number, number] => [x, 8]), [87.5, 35], [87.5, 55]];
  return spots[(i - (v.you ?? 0) + n) % n];
}

function seatBox(v: GameView, i: number, cols: string[]) {
  const p = v.seats[i], si = T!.seats[i];
  const active = v.actor === i && T!.status === 'playing';
  const status = si && !si.bot && (!si.connected || si.autopilot) ? `<span class="st">${si.autopilot ? 'bot playing' : 'reconnecting'}</span>` : '';
  const bid = p.bid === null ? (v.phase.k === 'bid' ? '<span class="bid wait">bidding…</span>' : '') : `<span class="bid ${p.tricks === p.bid ? 'hit' : p.tricks > p.bid ? 'over' : ''}">took <b>${p.tricks}</b> of <b>${p.bid}</b></span>`;
  const backs = i === v.you ? '' : `<span class="backs">${Array.from({ length: Math.min(p.handCount, 10) }, () => backHTML('mini')).join('')}</span>`;
  return `<div class="seat ${active ? 'on' : ''} ${i === v.you ? 'me' : ''}" style="--pc:${cols[i]}" data-seat="${i}">
    <span class="av"><canvas width="88" height="88" data-av="${i}"></canvas>${v.dealer === i ? '<span class="dealer" title="Dealer">D</span>' : ''}</span>
    <span class="who"><b>${esc(nm(v, i))}</b>${p.bot ? ` <span class="lv">${BOT_LEVELS[p.level]}</span>` : ''}${status}<span class="sc">${p.score} pts</span>${bid}</span>${backs}
    ${i !== v.you && !p.bot && !T!.practice ? `<button class="pm" data-pm="${i}" aria-label="Options for ${esc(p.name)}">⋯</button>` : ''}</div>`;
}

/** A compact player chip for the phone strip. */
function chip(v: GameView, i: number, cols: string[]) {
  const p = v.seats[i], si = T!.seats[i];
  const active = v.actor === i && T!.status === 'playing';
  const menu = i !== v.you && !p.bot && !T!.practice;
  const bid = p.bid === null ? (v.phase.k === 'bid' ? '<span class="bid wait">bidding…</span>' : '<span class="bid">no bid</span>') : `<span class="bid ${p.tricks === p.bid ? 'hit' : p.tricks > p.bid ? 'over' : ''}"><b>${p.tricks}</b>/<b>${p.bid}</b></span>`;
  const away = si && !si.bot && (!si.connected || si.autopilot) ? ' · away' : '';
  return `<${menu ? 'button' : 'div'} class="chipS ${active ? 'on' : ''} ${i === v.you ? 'me' : ''}" style="--pc:${cols[i]}" ${menu ? `data-pm="${i}" aria-label="Options for ${esc(p.name)}"` : ''}>
    <span class="av"><canvas width="88" height="88" data-av="${i}"></canvas>${v.dealer === i ? '<span class="dealer" title="Dealer">D</span>' : ''}</span>
    <span class="who"><b>${esc(nm(v, i))}${away}</b><span><span class="sc">${p.score}</span> ${bid}</span></span>${i === v.you || !p.handCount ? '' : `<span class="cnt" title="${p.handCount} cards left">${p.handCount}</span>`}</${menu ? 'button' : 'div'}>`;
}

function renderFelt(v: GameView) {
  const cols = colors(), n = v.seats.length, me = v.you;
  $('#felt').classList.toggle('ring', crowded(v));
  $('#felt').classList.toggle('crowd', n > 6);
  $('#felt').classList.toggle('five', n > 4);
  // Opponents around the table
  $('#opps').innerHTML = v.seats.map((_, i) => {
    if (i === me) return '';
    const [x, y] = seatSpot(v, i);
    return `<div class="spot" style="left:${x}%;top:${y}%">${seatBox(v, i, cols)}</div>`;
  }).join('');
  $('#meSeat').innerHTML = me === null ? '' : seatBox(v, me, cols);
  // Phones: every player in one strip along the top, you first, then in play order
  const order = Array.from({ length: n }, (_, k) => ((me ?? 0) + k) % n);
  $('#strip').innerHTML = order.map(i => chip(v, i, cols)).join('');
  $('#strip').style.setProperty('--cols', String(n === 4 || n === 2 ? 2 : n > 6 ? 4 : 3));
  $$<HTMLCanvasElement>('canvas[data-av]').forEach(c => {
    const i = +c.dataset.av!, x = c.getContext('2d')!;
    x.clearRect(0, 0, 88, 88);
    drawAvatar(x, 44, 44, 44, i === me ? app.settings.game.avatar : 'initials', cols[i], v.seats[i].name);
  });

  // Trump
  const tc = v.trumpCard;
  $('#trumpBox').innerHTML = `<div class="lbl2">Trump</div>${tc !== null ? cardHTML(tc, { cls: v.trump === null || cardInfo(tc).type !== 'number' || (cardInfo(tc) as any).suit !== v.trump ? 'dim sm' : 'sm' }) : ''}${suitChip(v.trump)}`;

  // Trick in the middle (or the last one, held for a moment)
  let plays: Play[] = v.trick, winner: number | null = v.winning, done = false;
  const key = `${v.round}:${v.trickNo}`;
  if (!plays.length && v.lastTrick && v.lastTrick.plays.length === n) {
    if (holdTrick !== key) { holdTrick = key; holdUntil = Date.now() + 1500; clearTimeout(holdTimer); holdTimer = window.setTimeout(() => V() && renderFelt(V()!), 1550); }
    if (Date.now() < holdUntil) { plays = v.lastTrick.plays; winner = v.lastTrick.winner; done = true; }
  }
  $('#trick').innerHTML = plays.map(p => {
    const a = seatAngle(v, p.seat);
    return `<div class="tc ${p.seat === winner ? 'win' : ''}" style="left:${50 + Math.cos(a) * (crowded(v) ? 34 : 21)}%;top:${50 + Math.sin(a) * (crowded(v) ? 37 : 24)}%;--r:${(a * 57.3 - 90) % 360 / 12}deg;--pc:${cols[p.seat]}">${cardHTML(p.card, { as: p.as })}<span class="tn">${esc(p.seat === me ? 'You' : v.seats[p.seat].name)}</span></div>`;
  }).join('');
  const lead = v.led !== null && !done ? `${SUITS[v.led].name} led` : '';
  $('#trickNote').innerHTML = done && winner !== null
    ? `<b>${esc(nm(v, winner))}</b> ${winner === me ? 'take' : 'takes'} the trick${v.lastTrick!.bonus ? ` (${v.lastTrick!.bonus > 0 ? '+' : ''}${v.lastTrick!.bonus} pts)` : ''}`
    : v.phase.k === 'bid' ? `Bids so far: <b>${v.seats.reduce((a, s) => a + (s.bid ?? 0), 0)}</b> for ${v.handSize} trick${v.handSize > 1 ? 's' : ''}` : lead || (myTurn() ? 'Lead any card' : '');

  renderBid(v);
  renderHand(v);
}

function renderBid(v: GameView) {
  const bar = $('#bidBar');
  if (!(myTurn() && v.phase.k === 'bid')) { bar.innerHTML = ''; bar.hidden = true; return; }
  bar.hidden = false;
  const all = [...Array(v.handSize + 1).keys()];
  bar.innerHTML = `<span>How many tricks will you take?</span><div class="bids">${all.map(b => `<button data-bid="${b}" ${v.bids.includes(b) ? '' : 'disabled title="The bids may not add up to the number of tricks"'}>${b}</button>`).join('')}</div>`;
}

function renderHand(v: GameView) {
  const can = myTurn() && v.phase.k === 'play';
  const n = v.hand.length;
  const spread = Math.min(8, 40 / Math.max(1, n));
  const hand = $('#hand');
  hand.style.setProperty('--n', String(n));
  // Phones: cards sit side by side with no overlap, so every card is a full-size tap target.
  // In portrait a big hand splits into two rows; in landscape it stays one row.
  if (document.body.classList.contains('lay-phone')) {
    const W = Math.min(innerWidth, hand.parentElement?.clientWidth || innerWidth) - 20, gap = 6;
    const fits = (k: number) => (W - (k - 1) * gap) / k;
    const portrait = innerHeight > innerWidth;
    const per = Math.max(1, portrait && fits(n) < 52 ? Math.ceil(n / 2) : n);
    const cap = portrait ? (innerWidth >= 600 ? 96 : 66) : innerHeight >= 600 ? 84 : 62;
    const w = Math.max(34, Math.min(cap, Math.floor(fits(per))));
    hand.style.setProperty('--cw', `${w}px`);
    hand.style.setProperty('--per', String(per));
  }
  $('#hand').innerHTML = T!.spectator ? '<p class="note">Spectators don\'t see anyone\'s cards.</p>' : v.hand.map((c, k) => {
    const ok = can && v.legal.includes(c);
    const rot = (k - (n - 1) / 2) * spread * 0.6;
    return `<button class="hc ${can ? (ok ? 'ok' : 'no') : ''}" data-card="${c}" style="--rot:${rot}deg;--lift:${Math.abs(k - (n - 1) / 2) * spread * 0.5}px" ${ok ? '' : can ? 'aria-disabled="true"' : ''} aria-label="${esc(cardLabel(c))}${ok ? '' : can ? ', can\'t play now' : ''}">${cardHTML(c)}</button>`;
  }).join('');
}

function renderScores(v: GameView) {
  const cols = colors(), me = v.you, over = v.phase.k === 'over';
  const order = v.seats.map((s, i) => ({ s, i })).sort((a, b) => b.s.score - a.s.score);
  $('#ptab').innerHTML = '<tr><th>Player</th><th class="num">Bid</th><th class="num">Took</th><th class="num">Score</th></tr>' + order.map(({ s, i }) => {
    const flags = voice.blocked.has(s.id) ? ' <span class="note">blocked</span>' : voice.mutedByMe.has(s.id) ? ' <span class="note">muted</span>' : '';
    return `<tr class="${i === me ? 'me' : ''} ${i === v.actor && !over ? 'cur' : ''}"><td><span class="sw" style="background:${cols[i]};border-radius:50%"></span>${esc(s.name)}${s.bot ? ` <span class="note">${BOT_LEVELS[s.level]}</span>` : ''}${flags}</td><td class="num">${s.bid ?? '–'}</td><td class="num">${s.tricks}</td><td class="num"><b>${s.score}</b></td></tr>`;
  }).join('');
  $('#trumpNote').innerHTML = `${suitChip(v.trump)} <span class="note">${v.trump === null ? 'No suit beats the led suit this round.' : `${SUITS[v.trump].name} beats every other suit.`}</span>`;
}

function renderLog(v: GameView) {
  const last = v.log[v.log.length - 1]?.n ?? 0;
  if (last === lastLog) return;
  lastLog = last;
  $('#log').innerHTML = v.log.map(l => `<div>${esc(l.text)}</div>`).join('');
  $('#log').scrollTop = 1e6;
}

function renderChat() {
  const f = $('#gchat');
  f.innerHTML = chat.map(m => m.sys ? `<div class="sys">${esc(m.text)}</div>` : voice.blocked.has(m.id) ? '<div class="sys">Message from a blocked player hidden.</div>' : `<div><b>${esc(m.name)}${m.spectator ? ' (watching)' : ''}</b> ${esc(m.text)}</div>`).join('');
  f.scrollTop = f.scrollHeight;
}

/** A short banner when a round is scored. */
function roundSummary(v: GameView) {
  if (v.history.length <= seenRounds) { seenRounds = v.history.length; return; }
  const first = seenRounds === 0 && v.history.length > 1; // joined mid-game: don't replay old rounds
  seenRounds = v.history.length;
  if (first) return;
  const h = v.history[v.history.length - 1];
  const me = v.you;
  const line = me === null ? '' : h.tricks[me] === h.bids[me] ? `You hit your bid of ${h.bids[me]}: +${h.points[me]}` : `You took ${h.tricks[me]} of ${h.bids[me]}: ${h.points[me] >= 0 ? '+' : ''}${h.points[me]}`;
  const box = $('#roundBanner');
  box.innerHTML = `<b>Round ${h.round} scored</b><span>${esc(line)}</span>`;
  box.classList.remove('show'); void box.offsetWidth; box.classList.add('show');
}

/* ------------------------------------------------------------------ moves */

function act(a: object) { room?.send('act', a); }

async function playCard(c: Card) {
  const v = V();
  if (!v || !myTurn() || v.phase.k !== 'play') return;
  if (!v.legal.includes(c)) { toast(v.led !== null ? `Follow ${SUITS[v.led].name} if you can, or play an action card.` : 'You can\'t play that card now.'); return; }
  const k = actionKind(c);
  if (k === 'flare' || k === 'swap') {
    const r = await ask(k === 'flare' ? 'Flare: name a suit' : 'Swap: name the new trump', `<p>${k === 'flare' ? 'Your Flare counts as a 16 of the suit you pick.' : 'Trump changes right away, for this trick too.'}${v.led !== null && k === 'flare' ? ` ${SUITS[v.led].name} was led.` : ''}</p>
      <div class="suits">${SUITS.map((s, i) => `<button class="opt" data-v="${i}" style="--c:${s.color}">${suitChip(i)}</button>`).join('')}</div><button data-v="x">Cancel</button>`);
    if (!/^\d$/.test(r)) return;
    act({ type: 'play', card: c, as: +r });
  } else act({ type: 'play', card: c });
}

async function showResult() {
  if (!result || !T) return;
  const order = [...result.seats].sort((a: any, b: any) => a.place - b.place);
  const mine = order.find((s: any) => s.seat === T!.you);
  const delta = (s: any) => { const r = ratings?.ratings?.find((x: any) => x.playerId === s.playerId); return r ? r.after - r.before : null; };
  const title = T.spectator ? `${esc(order[0].displayName)} wins ${esc(result.tableName)}` : mine?.place === 1 ? 'You win!' : `You finished ${['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][mine?.place ?? 0] ?? ''}`;
  const host = T.seats[T.you ?? -1]?.host;
  const note = T.practice ? 'Practice game: nothing is recorded.' : T.spectator ? 'You watched as a spectator, so your record does not change.' : result.ranked ? (ratings ? 'Ratings updated by your launcher.' : 'Sending the result to your launcher…') : 'Casual game: wins and losses count, ratings do not change.';
  const r = await ask(title, `<p>${esc(result.endReason)}.</p><table>${order.map((s: any) => { const d = delta(s); return `<tr class="${s.seat === T!.you ? 'me' : ''}"><td>${s.place}. ${esc(s.displayName)}${s.bot ? ' <span class="note">bot</span>' : ''}</td><td class="num">${s.finalScore ?? s.finalCash} pts</td>${result.ranked ? `<td class="num ${d === null ? '' : d >= 0 ? 'pos' : 'neg'}">${d === null ? '' : (d >= 0 ? '+' : '') + d}</td>` : ''}</tr>`; }).join('')}</table><p>${note}</p>
    <div class="row">${host ? `<button class="pri" data-v="again">${T.practice ? 'Play again' : 'Rematch'}</button>` : ''}<button data-v="sheet">Score sheet</button>${T.practice ? '' : '<button data-v="ranks">See rankings</button><button data-v="lobby">Back to lobby</button>'}<button data-v="stay">Look at the table</button></div>`);
  if (r === 'again') { result = null; ratings = null; seenRounds = 0; room?.send('rematch'); }
  else if (r === 'sheet') scoreSheet();
  else if (r === 'ranks') location.hash = 'ranks';
  else if (r === 'lobby') void leave();
}

function scoreSheet() {
  const v = V(); if (!v) return;
  const cols = colors();
  const run = v.seats.map(() => 0);
  void ask('Score sheet', `<div class="scroll"><table class="sheet"><tr><th>Round</th>${v.seats.map((s, i) => `<th class="num" style="color:${cols[i]}">${esc(initials(s.name))}</th>`).join('')}</tr>${v.history.map(h => `<tr><td>${h.round} <span class="note">${h.hand} card${h.hand > 1 ? 's' : ''}</span></td>${h.points.map((p, i) => { run[i] += p; return `<td class="num ${h.tricks[i] === h.bids[i] ? 'pos' : 'neg'}" title="took ${h.tricks[i]} of ${h.bids[i]}">${h.tricks[i]}/${h.bids[i]} <b>${run[i]}</b></td>`; }).join('')}</tr>`).join('') || `<tr><td colspan="${v.seats.length + 1}" class="note">No rounds scored yet.</td></tr>`}
    <tr><td><b>Now</b></td>${v.seats.map(s => `<td class="num"><b>${s.score}</b></td>`).join('')}</tr></table></div><p class="note">Each cell shows tricks taken / bid, then the running total. Gift and Grudge points are in the totals.</p><button data-v="x">Close</button>`);
}

function howTo() {
  const S = T?.settings;
  void ask('How to play Tantrum', `<ol class="howto">
    <li><b>Deal.</b> Round 1 deals ${S?.maxHand ?? 10} cards each, then one fewer every round. A card is turned up: its suit is <b>trump</b>.</li>
    <li><b>Bid.</b> Everyone says how many tricks they'll take.</li>
    <li><b>Play.</b> The player after the dealer leads. Follow the led suit if you can. Highest trump wins the trick, otherwise the highest card of the led suit.</li>
    <li><b>Score.</b> 1 point per trick, plus ${S?.exactBonus ?? 10} for hitting your bid exactly. ${S?.missPenalty ? `Miss it and lose ${S.missPenalty}.` : ''}</li></ol>
    ${S?.actions === false ? '' : `<div class="acts">${ACTIONS.map(a => `<div>${cardHTML(96 + ACTIONS.slice(0, ACTIONS.indexOf(a)).reduce((x, y) => x + y.count, 0), { cls: 'sm' })}<p><b>${a.name}</b> ×${a.count}. ${esc(a.text)}</p></div>`).join('')}</div><p class="note">Action cards can be played any time, even when you could follow suit.</p>`}
    <button class="pri" data-v="x">Got it</button>`);
}

/* ------------------------------------------------------------------ player menu */

async function playerMenu(i: number) {
  const v = V(); if (!v || !T) return;
  const p = v.seats[i], host = T.seats[T.you ?? -1]?.host;
  const r = await ask(esc(p.name), `<div class="row"><button data-v="mute">${voice.mutedByMe.has(p.id) ? 'Unmute' : 'Mute'} for me</button><button data-v="block">${voice.blocked.has(p.id) ? 'Unblock' : 'Block'}</button><button data-v="report">Report</button>${host ? '<button data-v="kick">Remove from table</button>' : ''}<button data-v="x">Close</button></div><p class="note">Mute and block only change what you hear and see. Removing someone hands their seat to an Easy bot.</p>`);
  if (r === 'mute') voice.setMuted(p.id, !voice.mutedByMe.has(p.id));
  else if (r === 'block') { voice.setBlocked(p.id, !voice.blocked.has(p.id)); toast(voice.blocked.has(p.id) ? `You blocked ${p.name}. You won't see their video or messages.` : `You unblocked ${p.name}.`); }
  else if (r === 'report') {
    const why = await ask(`Report ${esc(p.name)}`, '<p>What happened? The family admins see reports.</p><div class="row"><button data-v="Rude or abusive talk">Rude or abusive talk</button><button data-v="Inappropriate video">Inappropriate video</button><button data-v="Cheating or stalling">Cheating or stalling</button><button data-v="x">Cancel</button></div>');
    if (why !== 'x' && why !== 'closed' && why !== 'replaced') room?.send('report', { playerId: p.id, reason: why });
  } else if (r === 'kick') room?.send('kick', { playerId: p.id });
  renderScores(v); renderChat();
}

/* ------------------------------------------------------------------ wiring */

export function initTable() {
  $('#hand').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-card]'); if (b) void playCard(+b.dataset.card!); });
  $('#bidBar').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-bid]'); if (b && !b.disabled) act({ type: 'bid', n: +b.dataset.bid! }); });
  document.addEventListener('keydown', e => {
    const v = V();
    if (!v || !myTurn() || !$('#play').classList.contains('on') || /INPUT|SELECT|TEXTAREA/.test((document.activeElement as HTMLElement)?.tagName) || !$('#M').hidden) return;
    if (v.phase.k === 'bid' && /^\d$/.test(e.key) && v.bids.includes(+e.key)) act({ type: 'bid', n: +e.key });
  });
  $('#panelBtn').addEventListener('click', () => document.body.classList.add('panel'));
  $('#panelClose').addEventListener('click', () => document.body.classList.remove('panel'));
  $('#felt').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pm]'); if (b) void playerMenu(+b.dataset.pm!); });
  let rz = 0;
  addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { const v = V(); if (v) renderHand(v); }); });
  $('#gsay').addEventListener('submit', e => { e.preventDefault(); const i = $<HTMLInputElement>('#gmsg'); if (i.value.trim()) room?.send('chat', { text: i.value }); i.value = ''; });
  $('#gemo').addEventListener('click', e => { const b = e.target as HTMLElement; if (b.tagName === 'BUTTON') room?.send('chat', { text: b.textContent }); });
  document.querySelector('.tabs')!.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]'); if (!b) return;
    $$('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    $('#chatPane').hidden = b.dataset.tab !== 'chat'; $('#logPane').hidden = b.dataset.tab !== 'log';
  });
  $('#rulesBtn').addEventListener('click', () => { if (T) void ask(`Rules for ${esc(T.settings.name)}`, `<ul>${T.summary.map(x => `<li>${esc(x)}</li>`).join('')}</ul><button data-v="x">Close</button>`); });
  $('#howBtn').addEventListener('click', howTo);
  $('#sheetBtn').addEventListener('click', scoreSheet);
  $('#leaveBtn').addEventListener('click', () => void leave());
  $('#wLeave').addEventListener('click', () => void leave());
  $('#specLeave').addEventListener('click', () => void leave());
  $('#rematchBtn').addEventListener('click', () => { result = null; ratings = null; seenRounds = 0; room?.send('rematch'); });
  $('#wStart').addEventListener('click', () => room?.send('start'));
  $('#wBot').addEventListener('click', () => room?.send('addBot', {}));
  $('#wSeats').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rm]'); if (b) room?.send('removeSeat', { seat: +b.dataset.rm! }); });
  $('#micMode').addEventListener('change', e => { micMode = (e.target as HTMLSelectElement).value as 'open' | 'ptt'; void voice.setMic(micMode === 'open'); syncAV(); });
  $('#micBtn').addEventListener('click', () => void voice.setMic(!voice.micOn).then(syncAV));
  $('#camBtn').addEventListener('click', () => void voice.setCamera(!voice.camOn).then(syncAV));
  const pttOn = (on: boolean) => { if (micMode !== 'ptt' || !voice.room || !voice.key.startsWith('table:')) return; ptt = on; $('#pttBtn').classList.toggle('hold', on); void voice.setMic(on); };
  (['pointerdown', 'pointerup', 'pointerleave'] as const).forEach(ev => $('#pttBtn').addEventListener(ev, () => pttOn(ev === 'pointerdown')));
  document.addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat && !/INPUT|SELECT|TEXTAREA|BUTTON/.test((document.activeElement as HTMLElement)?.tagName) && $('#play').classList.contains('on')) { e.preventDefault(); pttOn(true); } });
  document.addEventListener('keyup', e => { if (e.code === 'Space') pttOn(false); });
  voice.onChange(() => { syncAV(); if (V()) renderScores(V()!); });
  setInterval(() => {
    const tp = $('#timerPill');
    if (!T || T.status !== 'playing' || !T.deadline) { tp.hidden = true; return; }
    const left = Math.max(0, Math.ceil((T.deadline - Date.now()) / 1000));
    tp.hidden = false;
    tp.textContent = left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left${myTurn() ? '' : ` for ${V()?.seats[V()!.actor]?.name ?? ''}`}` : 'Time up';
    tp.classList.toggle('warn', left <= 10 && myTurn());
  }, 250);
  void ptt;
}

export const showHowTo = howTo;

export async function tryResume() {
  const r = await net.resume();
  if (r) await enter(r as unknown as TableRoom);
  return !!r;
}
