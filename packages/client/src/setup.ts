import { PRESETS, RULE_KEYS, ladderFor, rulesSummary, type BotLevel, type LadderId, type Rules, type TableSettings } from '@tantrum/rules';
import { net } from './net.js';
import { app, setSetting } from './state.js';
import { enter, inTable, type TableRoom } from './table.js';
import { $, $$, ask, esc, toast } from './ui.js';

let CUR: TableSettings & { _p?: string } = { ...structuredClone(PRESETS.classic.rules), name: 'My table', players: 4, ranked: true, _p: 'classic' };
let DIFF: BotLevel | 'mix' = 1;

const SEL = (k: string, lbl: string, opts: (string | number)[][]) => `<label class="field"><span>${lbl}</span><select data-s="${k}">${opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
const saved = () => app.settings.game.savedPresets ?? [];

function buildForm() {
  $('#form').innerHTML = `
  <div class="card"><h3>Table</h3>
    <label class="field"><span>Table name</span><input data-s="name" maxlength="40"></label>
    ${SEL('players', 'Players', [2, 3, 4, 5, 6, 7, 8].map(n => [n, n + ' players']))}
    <label class="field"><span>Bots fill empty seats at</span><select data-s="diff"><option value="0">Easy</option><option value="1">Normal</option><option value="2">Hard</option><option value="3">Expert</option><option value="mix">Mixed levels</option></select></label>
    ${SEL('timer', 'Move timer', [[0, 'Off'], [30, '30 seconds'], [45, '45 seconds'], [60, '60 seconds'], [90, '90 seconds'], [120, '2 minutes']])}
    <label class="chk"><input type="checkbox" data-c="ranked"> Ranked game <span class="note" id="rankNote"></span></label>
  </div>
  <div class="card"><h3>Rounds and cards</h3>
    ${SEL('maxHand', 'Cards in the first round', [3, 4, 5, 6, 7, 8, 9, 10].map(v => [v, `${v} cards (${v} rounds)`]))}
    <p class="note" style="margin:0">Every round deals one card fewer, down to a single card.</p>
    <label class="chk"><input type="checkbox" data-c="actions"> Action cards in the deck (Flare, Swap, Snuff, Gift, Grudge)</label>
  </div>
  <div class="card"><h3>Scoring</h3>
    ${SEL('exactBonus', 'Bonus for hitting your bid exactly', [5, 10, 15, 20].map(v => [v, `+${v} points`]))}
    ${SEL('missPenalty', 'Missing your bid', [[0, 'No penalty'], [5, '−5 points'], [10, '−10 points']])}
    <label class="chk"><input type="checkbox" data-c="noEvenBids"> No even bids: the dealer can't make the bids add up to the tricks</label>
    <p class="note" style="margin:0">Every trick is worth 1 point. Gift and Grudge cards add or take 5.</p>
  </div>`;
}

function fillForm() {
  const f = $('#form');
  $$<HTMLInputElement>('[data-s]', f).forEach(el => (el.value = String(el.dataset.s === 'diff' ? DIFF : (CUR as any)[el.dataset.s!])));
  $$<HTMLInputElement>('[data-c]', f).forEach(el => (el.checked = !!(CUR as any)[el.dataset.c!]));
  summarize();
}

function readForm() {
  const f = $('#form');
  $$<HTMLInputElement>('[data-s]', f).forEach(el => {
    const k = el.dataset.s!;
    if (k === 'diff') { DIFF = (el.value === 'mix' ? 'mix' : +el.value) as BotLevel | 'mix'; return; }
    (CUR as any)[k] = k === 'name' ? el.value : +el.value;
  });
  $$<HTMLInputElement>('[data-c]', f).forEach(el => ((CUR as any)[el.dataset.c!] = el.checked));
  summarize();
}

const rulesOf = (r: Partial<Rules>) => JSON.stringify(RULE_KEYS.map(k => r[k]));

function summarize() {
  const lad = ladderFor(CUR), rk = $<HTMLInputElement>('#form [data-c=ranked]');
  if (!lad) { CUR.ranked = false; rk.checked = false; }
  rk.disabled = !lad;
  $('#rankNote').textContent = lad ? `counts on the ${PRESETS[lad].label} ladder` : 'only built-in presets can be ranked';
  const st = $('#sumStatus');
  st.className = 'status ' + (CUR.ranked ? 'rk' : 'cs');
  st.textContent = CUR.ranked && lad ? `Ranked · ${PRESETS[lad].label} ladder` : lad ? `Casual · ${PRESETS[lad].label} rules` : 'Casual · custom rules';
  const warn: string[] = [];
  if (!CUR.missPenalty && CUR.exactBonus <= 5) warn.push('With a small bonus and no penalty, bidding matters very little.');
  $('#sumList').innerHTML = rulesSummary(CUR).map(x => `<li>${esc(x)}</li>`).join('') + warn.map(w => `<li class="neg">${esc(w)}</li>`).join('');
  $$('#presets button').forEach(b => {
    const k = b.dataset.p!;
    const src = k.startsWith('saved') ? (saved()[+k.slice(5)]?.rules as Rules) : PRESETS[k as LadderId]?.rules;
    b.classList.toggle('on', k === CUR._p && !!src && rulesOf(CUR) === rulesOf(src));
  });
}

export function renderPresets() {
  $('#presets').innerHTML = Object.entries(PRESETS).map(([k, p]) => `<button data-p="${k}"><b>${p.label}</b><small>${p.desc} · ranked</small></button>`).join('') +
    saved().map((p, i) => `<button data-p="saved${i}"><b>${esc(p.name)}</b><small>Your preset · casual</small></button>`).join('');
  summarize();
}

export function initSetup() {
  buildForm();
  renderPresets();
  fillForm();
  $('#presets').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-p]'); if (!b) return;
    const k = b.dataset.p!;
    const src = (k.startsWith('saved') ? saved()[+k.slice(5)].rules : PRESETS[k as LadderId].rules) as any;
    RULE_KEYS.forEach(x => ((CUR as any)[x] = structuredClone(src[x])));
    CUR.ranked = !k.startsWith('saved'); CUR._p = k;
    fillForm();
  });
  $('#form').addEventListener('input', readForm);
  $('#form').addEventListener('change', readForm);
  $('#create').addEventListener('click', async () => {
    readForm();
    if (inTable()) {
      const ok = await ask('Leave your current table?', '<p>Creating a new table leaves the one you are at.</p><div class="row"><button class="pri" data-v="go">Leave and create</button><button data-v="x">Stay</button></div>');
      if (ok !== 'go') return;
    }
    const { _p, ...settings } = CUR;
    try { await enter((await net.createTable(settings, DIFF)) as unknown as TableRoom); } catch (err: any) { toast(err.message ?? 'Could not create the table'); }
  });
  $('#saveForm').addEventListener('submit', e => {
    e.preventDefault();
    const n = $<HTMLInputElement>('#presetName').value.trim().slice(0, 24);
    if (!n) { $('#saveNote').textContent = 'Give the preset a name first.'; return; }
    const rules: any = {}; RULE_KEYS.forEach(k => (rules[k] = structuredClone((CUR as any)[k])));
    const list = saved().slice();
    const i = list.findIndex(p => p.name === n);
    if (i >= 0) list[i] = { name: n, rules }; else list.push({ name: n, rules });
    setSetting('game', 'savedPresets', list);
    CUR._p = 'saved' + (i >= 0 ? i : list.length - 1);
    $<HTMLInputElement>('#presetName').value = '';
    $('#saveNote').textContent = `Saved "${n}" to your launcher account. It plays as casual.`;
    renderPresets();
  });
}
