import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/big-shoulders-display/latin-900';
import '@fontsource/inter/latin-400';
import '@fontsource/inter/latin-600';
import '@fontsource/inter/latin-700';
import './style.css';
import type { BotLevel, LadderId } from '@tantrum/rules';
import { devLogin, readLaunchToken, type Me } from './auth.js';
import { DEV_LOGIN, MOCKUP } from './config.js';
import { DEV } from './device.js';
import { loadSettings } from './launcher.js';
import { LocalRoom, practiceSettings } from './local.js';
import { connectLobby, initLobby } from './lobby.js';
import { enterProfile, initProfile, leaveProfile } from './profile.js';
import { initRanks, renderRanks } from './ranks.js';
import { initSetup, renderPresets } from './setup.js';
import { app, layout } from './state.js';
import { enter, initTable, inTable, showHowTo, tryResume } from './table.js';
import { $, $$, ask } from './ui.js';
import { voice } from './voice.js';

const VIEWS = ['play', 'lobby', 'setup', 'ranks', 'player'];

function route() {
  const h = location.hash.slice(1);
  const v = VIEWS.includes(h) ? h : MOCKUP ? 'play' : 'lobby';
  $$('.view').forEach(s => s.classList.toggle('on', s.id === v));
  $$('nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  if (v !== 'player') leaveProfile();
  if (v === 'player') void enterProfile();
  if (v === 'ranks') void renderRanks();
  if (v !== 'play') document.body.classList.remove('panel');
}

/** Body classes pick the layout. */
function applyDisplay() {
  const b = document.body;
  (['phone', 'tablet', 'desktop'] as const).forEach(k => b.classList.toggle('lay-' + k, layout() === k));
  b.classList.toggle('touch', DEV.input === 'touch');
}

/** Start a practice table in this browser: no server, no launcher. */
export async function startPractice(players = 4, preset: LadderId = 'classic', bots: BotLevel | 'mix' = 1) {
  if (inTable()) {
    const ok = await ask('Leave your current table?', '<p>Starting a practice game leaves the table you are at.</p><div class="row"><button class="pri" data-v="go">Leave and practice</button><button data-v="x">Stay</button></div>');
    if (ok !== 'go') return;
  }
  await enter(new LocalRoom(practiceSettings(players, preset), bots, app.me ?? { id: 'you', name: 'You' }));
}

async function signIn(): Promise<Me | null> {
  const me = readLaunchToken();
  if (me) return me;
  const box = $('#login');
  box.hidden = false;
  return new Promise(res => {
    $('#loginPractice').addEventListener('click', () => { box.hidden = true; res(null); });
    if (!DEV_LOGIN) return;
    $('#devLogin').hidden = false;
    $('#loginMsg').textContent = 'No launcher sign-in found. This build allows a quick dev sign-in with just a name.';
    $('#devLogin').addEventListener('submit', async e => {
      e.preventDefault();
      const n = $<HTMLInputElement>('#devName').value.trim();
      if (!n) return;
      try { const m = await devLogin(n); box.hidden = true; res(m); }
      catch (err: any) { $('#loginMsg').textContent = err.message; }
    });
  });
}

/** Which practice options the person picked. */
const practiceOpts = (): [number, LadderId, BotLevel | 'mix'] => {
  const d = $<HTMLSelectElement>('#xdiff').value;
  return [+$<HTMLSelectElement>('#xcount').value, $<HTMLSelectElement>('#xpreset').value as LadderId, (d === 'mix' ? 'mix' : +d) as BotLevel | 'mix'];
};

async function boot() {
  const orient = () => { document.body.classList.toggle('portrait', matchMedia('(orientation: portrait)').matches); applyDisplay(); };
  addEventListener('resize', orient);
  orient();
  applyDisplay();
  document.body.classList.toggle('mockup', MOCKUP);
  const signed = MOCKUP ? null : await signIn();
  app.me = signed ?? { id: 'you', name: 'You' };
  if (signed) { try { app.settings = await loadSettings(); } catch { app.offline = true; } }
  else app.offline = true;
  voice.prefs = { noiseSuppression: app.settings.shared.noiseSuppression, speakerVolume: app.settings.shared.speakerVolume, micVolume: app.settings.shared.micVolume };
  applyDisplay();
  initTable(); initLobby(); initSetup(); initRanks(); initProfile(applyDisplay);
  renderPresets();
  $('#practice').addEventListener('click', () => void startPractice(...practiceOpts()));
  $('#emptyPractice').addEventListener('click', () => void startPractice(...practiceOpts()));
  addEventListener('hashchange', route);
  addEventListener('auth-expired', () => { $('#login').hidden = false; $('#loginMsg').textContent = 'Your sign-in expired. Open the game from your launcher again.'; });
  route();
  if (MOCKUP) { await startPractice(4, 'classic', 1); showHowTo(); return; }
  if (signed) void connectLobby();
  else $('#lobbyState').textContent = 'Not signed in: the online lobby needs the game launcher. Practice vs bots works right here.';
  if (signed && await tryResume()) location.hash = 'play';
  if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => {});
}

void boot();
