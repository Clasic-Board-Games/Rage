import {
  BOT_LEVELS, PRESETS, actor, apply, botAction, createGame, rulesSummary, viewFor,
  type Action, type BotLevel, type GameState, type TableSettings,
} from '@tantrum/rules';
import type { ChatLine, TableInfo } from './net.js';

const BOT_NAMES = ['Marisol', 'Teo', 'Aiko', 'Ruth', 'Dev', 'Lars', 'Noor', 'Quinn'];

/**
 * A practice table that runs entirely in the browser: the same rules engine and bots as the game server,
 * no launcher and no network. It speaks the same messages as a server table room, so the table screen
 * can't tell the difference. Practice games are never ranked or reported.
 */
export class LocalRoom {
  roomId = 'practice-' + Math.random().toString(36).slice(2, 8);
  reconnectionToken = '';
  private handlers = new Map<string, (m: any) => void>();
  private leaveCb: ((code: number) => void) | null = null;
  private game: GameState;
  private timer = 0;
  private chat: ChatLine[] = [];
  private status: TableInfo['status'] = 'playing';
  private names: string[];
  private levels: BotLevel[];

  constructor(private settings: TableSettings, botLevel: BotLevel | 'mix', private me: { id: string; name: string }, private botDelay = 750) {
    this.levels = Array.from({ length: settings.players - 1 }, (_, i) => (botLevel === 'mix' ? ([3, 2, 1, 0] as BotLevel[])[i % 4] : botLevel));
    this.names = BOT_NAMES.slice(0, settings.players - 1);
    this.game = this.newGame();
    setTimeout(() => { this.say('Practice table: you against bots. Nothing here counts toward your rankings.'); this.changed(); }, 0);
  }

  private newGame() {
    return createGame({
      rules: this.settings, ladder: null,
      players: [{ id: this.me.id, name: this.me.name, bot: false }, ...this.names.map((n, i) => ({ id: `bot-${i}`, name: n, bot: true, level: this.levels[i] }))],
    });
  }

  onMessage(type: string, cb: (m: any) => void) { this.handlers.set(type, cb); }
  onLeave(cb: (code: number) => void) { this.leaveCb = cb; }
  private emit(type: string, m: unknown) { this.handlers.get(type)?.(structuredClone(m)); }

  send(type: string, m?: any) {
    if (type === 'act') {
      if (this.status !== 'playing' || actor(this.game) !== 0) return this.emit('error', 'It is not your move');
      const r = apply(this.game, 0, m as Action);
      if (!r.ok) return this.emit('error', r.error);
      this.changed();
    } else if (type === 'chat') {
      const text = String(m?.text ?? '').trim().slice(0, 300);
      if (text) { const l = { at: Date.now(), id: this.me.id, name: this.me.name, text }; this.chat.push(l); this.emit('chat', l); }
    } else if (type === 'rematch') {
      this.game = this.newGame();
      this.status = 'playing';
      this.say('New practice game.');
      this.changed();
    }
  }

  async leave() { clearTimeout(this.timer); this.status = 'over'; this.leaveCb?.(1000); }

  private say(text: string) { const l = { at: Date.now(), id: '', name: '', text, sys: true }; this.chat.push(l); this.emit('chat', l); }

  private changed() {
    clearTimeout(this.timer);
    const g = this.game;
    if (this.status === 'playing') {
      if (g.phase.k === 'over') this.finish();
      else if (actor(g) !== 0) {
        // A short extra pause after a trick lets everyone see who took it.
        const pause = g.trick.length === 0 && g.lastTrick ? this.botDelay * 1.6 : this.botDelay;
        this.timer = window.setTimeout(() => this.botMove(), pause * (0.8 + Math.random() * 0.5));
      }
    }
    this.emit('table', this.info());
  }

  private botMove() {
    const i = actor(this.game);
    if (i <= 0) return;
    const a = botAction(this.game, this.levels[i - 1])!;
    if (!apply(this.game, i, a).ok) apply(this.game, i, botAction(this.game, 0)!);
    this.changed();
  }

  private finish() {
    this.status = 'over';
    const s = this.game;
    this.emit('result', {
      practice: true, ranked: false, ladder: null, tableName: this.settings.name, endReason: s.phase.k === 'over' ? s.phase.reason : '',
      seats: s.final!.map(f => ({ seat: f.seat, playerId: f.bot ? null : f.id, displayName: f.name, bot: f.bot, place: f.place, finalCash: f.score, finalScore: f.score })),
    });
  }

  private info(): TableInfo {
    const s = this.game;
    return {
      roomId: this.roomId, matchId: '', status: this.status, hostId: this.me.id, settings: this.settings, ladder: null,
      summary: rulesSummary(this.settings), deadline: 0, botLevel: 1, spectators: 0, practice: true,
      seats: s.players.map((p, i) => ({ id: p.id, name: p.name, bot: p.bot, level: p.bot ? BOT_LEVELS[this.levels[i - 1]] : null, connected: true, autopilot: false, host: i === 0 })),
      you: 0, spectator: false, view: viewFor(s, 0),
    };
  }
}

export const practiceSettings = (players: number, preset: keyof typeof PRESETS = 'classic'): TableSettings =>
  ({ ...PRESETS[preset].rules, timer: 0, name: 'Practice table', players, ranked: false });

