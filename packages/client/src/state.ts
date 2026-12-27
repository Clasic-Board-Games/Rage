import type { Me } from './auth.js';
import { DEV } from './device.js';
import { DEFAULTS, saveSettings, type GameSettings, type Settings, type SharedSettings } from './launcher.js';

export const PCOL = ['#ff3b2f', '#2d7ff0', '#27a85a', '#9255e0', '#f5a31b', '#25c6d6', '#ff3fa4', '#8a93a6'];

export const app = {
  me: null as Me | null,
  settings: structuredClone(DEFAULTS) as Settings,
  /** Settings could not be loaded from the launcher (offline): changes are kept in memory only. */
  offline: false,
};

/** The layout to use. "auto" picks the phone layout for any small screen (a phone, a narrow window, a small launcher frame). */
export const layout = () => {
  const l = app.settings.game.layout;
  if (l !== 'auto') return l;
  if (DEV.kind === 'phone' || innerWidth < 900 || innerHeight < 500) return 'phone';
  return DEV.kind;
};

let saveT = 0;
let pending: { shared?: Partial<SharedSettings>; game?: Partial<GameSettings> } = {};
const listeners = new Set<() => void>();
export const onSettings = (f: () => void) => listeners.add(f);

/** Change a setting locally right away, then save it to the launcher (debounced). */
export function setSetting<K extends 'shared' | 'game'>(scope: K, key: keyof Settings[K], value: unknown) {
  (app.settings[scope] as any)[key] = value;
  (pending[scope] ??= {} as any);
  (pending[scope] as any)[key] = value;
  listeners.forEach(f => f());
  clearTimeout(saveT);
  saveT = window.setTimeout(async () => {
    const p = pending; pending = {};
    if (app.offline) return;
    try { await saveSettings(p); document.dispatchEvent(new CustomEvent('settings-saved', { detail: true })); }
    catch { document.dispatchEvent(new CustomEvent('settings-saved', { detail: false })); }
  }, 600);
}

/** Seat colors: you get your chosen color, everyone else gets the rest of the palette in order. */
export function seatColors(n: number, you: number | null): string[] {
  const mine = app.settings.game.seatColor;
  const rest = you === null ? PCOL : PCOL.filter(c => c !== mine);
  return Array.from({ length: n }, (_, i) => (i === you ? mine : rest[(you === null || i < you ? i : i - 1) % rest.length]));
}
