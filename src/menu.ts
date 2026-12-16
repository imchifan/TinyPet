// G娘's help panel (menu.html): a light click on her or ⌥⇧K opens it beside her. She is the bridge to the computer:
// a command bar (open an app, find a file, a website, quick maths, set a reminder, search the web, or ask her), one-tap
// actions (screenshot, mute, dark mode…), the clipboard history, the computer's state, the
// Codex quota — and, when files are dropped on her, things to do with them. Everything runs through named Rust commands.
import type { PetAction } from './chat';
import { inTauri } from './settings';
import { addTimer, parseTimer } from './timers';
import { evalMath } from './mathexpr';
import { icon } from './icons';
import { forecastText, SOURCE, type Forecast } from './forecast';
import { loadPrefs, watchPrefs } from './prefs';
import { createPhone, type From } from './phone';
import { createMirror } from './mirror';
import { createPawTap } from './pawtap';
import { mountActs } from './acts';
import { mountSettings } from './setup';
import { mountDiary, sampleDiary, sampleTokens } from './diary-page';
import { pageOf, thousands } from './diary';
import { mountStickers } from './stickers-page';
import { mountDays, sampleDays } from './days-page';
import { mountSign } from './sign-page';
import { firstPages, style } from './stickers';
import { mountUsage, type Stats } from './usage';
import { sampleUsage } from './usage-sample';

type Item = { name: string; path: string; alias?: string };
type Win = { usedPercent: number; windowDurationMins: number | null; resetsAt: number | null };
type Quota = { rateLimits?: { primary: Win | null; secondary: Win | null; planType: string | null; rateLimitReachedType: string | null; credits: { unlimited: boolean } | null } };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const card = $('card'),
  q = $<HTMLInputElement>('q'),
  results = $('results'),
  home = $('home'),
  filesSec = $('files'),
  cleanSec = $('clean'),
  toastEl = $('toast');
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

let invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T> = async (cmd) => {
  if (cmd.startsWith('shortcuts_')) return undefined as never; // (the settings page can be tried out)
  // (made-up numbers for the browser preview only: they don't go into the package)
  if (import.meta.env.DEV && cmd === 'sys_stats') return sampleUsage().stats as never;
  if (import.meta.env.DEV && cmd === 'sys_top') return sampleUsage().top as never;
  if (import.meta.env.DEV && cmd === 'sys_big') return sampleUsage().big as never;
  throw new Error('浏览器预览');
};
let emitTo: (target: string, event: string, payload?: unknown) => Promise<void> = async () => {};

let toastTimer = 0;
function toast(text: string) {
  if (!text) return;
  toastEl.textContent = text;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('on'), 2000);
}
const errText = (e: unknown) => (String(e).includes('浏览器预览') ? '预览里不能用' : String(e).replace(/^Error:\s*/, ''));
/** (a click's paw gets to land first) */
const close = () => void window.setTimeout(() => void invoke('menu_hide').catch(() => {}), paw.landed());
/** run, show its message (if any), optionally close the panel */
async function act(p: Promise<unknown>, done?: string, closeAfter = false, cheer = false) {
  try {
    const r = await p;
    if (cheer) void emitTo('main', 'tp-pet', { kind: 'expr', name: 'happy' }); // she is pleased it worked
    toast(typeof r === 'string' && r ? r : done || '');
    if (closeAfter) window.setTimeout(close, typeof r === 'string' && r ? 700 : 0);
  } catch (e) {
    toast(errText(e));
  }
}
async function askHer(text: string, send = false) {
  await invoke('chat_show', { focus: true });
  await emitTo('chat', 'tp-chat-draft', send ? { text, send: true } : text);
}

for (const el of document.querySelectorAll<HTMLElement>('[data-icon]')) el.append(icon(el.dataset.icon!));
const tileIc = (name: string) => {
  const w = make('span', 'ic');
  w.append(icon(name));
  return w;
};

// ---------------------------------------------------------------- one-tap actions
// only these (user, 2026-12-15: 常用部分只保留全屏截图、新建终端和清理截图; then 小表情 where 微信 was, and 倒数日 where 小表情 was)
const TOGGLES: [string, string, () => unknown][] = [
  ['screen', '全屏截图', () => {
    void emitTo('main', 'tp-pet', { kind: 'screenshot' }); // main.ts: waits until this phone has folded away, then takes it
    close();
  }],
  ['codex', '新建终端', () => act(invoke('sys_action', { name: 'terminal' }), '', true)],
  ['smile', '小表情', () => openPage('memes')],
  ['trash', '清理截图', () => (shots.list.length || shots.undo ? openClean() : toast('桌面上没有截图'))],
];
for (const [ic, text, run] of TOGGLES) {
  const b = make('button', 'tile');
  b.type = 'button';
  b.append(tileIc(ic), make('span', '', text));
  if (ic === 'trash') b.append(Object.assign(make('i', 'badge'), { id: 'shots-n', hidden: true }));
  b.addEventListener('click', () => void run());
  $('toggles').append(b);
}

// ---------------------------------------------------------------- 清理桌面截图 (src-tauri/src/shots.rs): only files that still have the
// name macOS gave a screenshot, only to the Trash, only after a click here, and the last cleaning can be undone
type Shot = { path: string; name: string; size: number; at: number };
type Shots = { list: Shot[]; renamed: number; undo: number };
let shots: Shots = { list: [], renamed: 0, undo: 0 };
const mb = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const sum = (l: Shot[]) => l.reduce((s, f) => s + f.size, 0);
const midnight = () => new Date(new Date().toDateString()).getTime();
const RANGES: [string, (f: Shot) => boolean][] = [
  ['全部', () => true],
  ['留下今天的', (f) => f.at < midnight()],
  ['只清一周前的', (f) => f.at < Date.now() - 7 * 86400_000],
];
let range = 0;
const picked = () => shots.list.filter(RANGES[range][1]);
function wideRow(ic: string, text: string, note: string, run: () => void) {
  const b = make('button', 'wrow');
  b.type = 'button';
  b.append(tileIc(ic), make('span', 'txt', text), make('span', 'n', note));
  b.addEventListener('click', run);
  return b;
}
async function renderShots() {
  const box = $('shots');
  try {
    shots = await invoke<Shots>('shots_list');
  } catch {
    if (inTauri()) shots = { list: [], renamed: 0, undo: 0 }; // (no access to the desktop: nothing to offer)
    else if (!shots.list.length && !shots.undo) shots = { list: Array.from({ length: 64 }, (_, i) => ({ path: `/p/${i}`, name: `Screenshot ${i}.png`, size: 268_000, at: Date.now() - i * 0.6 * 86400_000 })), renamed: 2, undo: 0 };
  }
  const binned = await invoke<number>('trash_undoable').catch(() => 0);
  box.replaceChildren();
  if (binned) box.append(wideRow('undo', '撤销删除', `放回 ${binned} 个文件`, () => void undoTrash()));
  $('shots-n').hidden = !shots.list.length;
  $('shots-n').textContent = String(shots.list.length);
  // (a cleaning is taken back on the 清理截图 page only: user, 主页不要有撤销刚刚的清理的按钮)
  box.hidden = !box.childElementCount;
}
/** unread messages as WeChat's Dock icon shows them */
let thumbRun = 0;
async function renderClean(first = false) {
  const l = picked(), yes = $<HTMLButtonElement>('clean-yes');
  $('clean-range').replaceChildren(...RANGES.map(([name, f], i) => {
    const k = shots.list.filter(f).length, b = make('button', 'chip' + (i === range ? ' on' : ''), name);
    b.type = 'button';
    b.append(make('small', '', String(k)));
    b.disabled = !k;
    b.setAttribute('aria-pressed', String(i === range));
    b.addEventListener('click', () => ((range = i), void renderClean()));
    return b;
  }));
  $('clean-note').textContent = (l.length ? `共 ${mb(sum(l))}，只移到废纸篓，随时能找回。` : shots.list.length ? '这个范围里没有截图。' : '桌面上没有截图。') + (shots.renamed ? `另有 ${shots.renamed} 张你改过名字，会留着。` : '');
  yes.textContent = `移到废纸篓（${l.length} 张）`;
  yes.disabled = !l.length;
  $('clean-undo').hidden = !shots.undo;
  $('clean-undo').textContent = `撤销上次清理，放回 ${shots.undo} 张`;
  if (first) $('clean-no').focus(); // not the button that cleans: a second Enter must not confirm by accident
  // what is about to go: the newest ones of the selection
  const run = ++thumbRun, box = $('clean-thumbs');
  let got: string[] = [];
  try {
    got = await invoke<string[]>('shots_thumbs', { paths: l.slice(0, 8).map((f) => f.path) });
  } catch {
    got = inTauri() ? [] : ['#bcd7fb', '#f9c6d8', '#cdeedd', '#fbe3ae', '#d8cffa', '#bcd7fb', '#f9c6d8', '#cdeedd'].map((c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="140" height="90"><rect width="140" height="90" fill="${c}"/><path d="M0 90L50 40L80 65L105 48L140 90" fill="#0002"/></svg>`));
  }
  if (run !== thumbRun) return;
  box.replaceChildren(...got.filter(Boolean).map((src) => {
    const i = make('img');
    i.src = src;
    i.alt = '';
    return i;
  }));
}
function openClean() {
  range = 0;
  cleanSec.hidden = false;
  update();
  void renderClean(true);
}
function closeClean() {
  cleanSec.hidden = true;
  update();
  void renderShots();
}
$('clean-close').addEventListener('click', closeClean);
$('clean-no').addEventListener('click', closeClean);
$('clean-undo').addEventListener('click', () => void undoClean().then(closeClean));
$('clean-yes').addEventListener('click', async () => {
  const l = picked(), yes = $<HTMLButtonElement>('clean-yes');
  if (!l.length || yes.disabled) return;
  // the pet window does it: one file at a time, as its picture flies off the desktop (main.ts playShots)
  yes.disabled = true;
  await emitTo('main', 'tp-pet', { kind: 'shots', paths: l.map((f) => f.path), freed: mb(sum(l)) });
  close();
  closeClean();
});
async function undoTrash() {
  try {
    toast(`${await invoke<number>('trash_undo')} 个文件放回原处了`);
  } catch (e) {
    toast(errText(e));
  }
  await renderShots();
}
async function undoClean() {
  try {
    const n = await invoke<number>('shots_undo');
    toast(`${n} 张截图放回桌面了`);
  } catch (e) {
    toast(errText(e));
  }
  await renderShots();
}

// ---------------------------------------------------------------- clipboard
async function renderClips() {
  const box = $('clips');
  let list: string[] = [];
  try {
    list = await invoke<string[]>('clip_history');
  } catch {
    /* preview */
  }
  box.replaceChildren();
  if (!list.length) box.append(make('div', 'empty', '还没有复制过文字'));
  for (const t of list.slice(0, 3)) {
    const b = make('button', 'clip', t.replace(/\s+/g, ' ').slice(0, 120));
    b.type = 'button';
    b.title = t.slice(0, 400);
    b.addEventListener('click', () => void act(invoke('clip_copy', { text: t }), '已复制，可以粘贴了'));
    box.append(b);
  }
}

// ---------------------------------------------------------------- the computer's state
function battery(percent: number, charging: boolean) {
  const b = $('batt');
  b.classList.toggle('low', percent <= 20 && !charging);
  b.classList.toggle('charging', charging);
  b.querySelector('.lv')!.setAttribute('width', String((15 * Math.max(4, Math.min(100, percent))) / 100));
  b.querySelector('span')!.textContent = `${percent}%`;
}
const usage = mountUsage({ box: $('status'), invoke: (c, a) => invoke(c, a), toast, errText, stir: () => update() });
async function renderStatus() {
  try {
    const s = await invoke<Stats>('sys_stats');
    $('batt').hidden = !s.battery;
    if (s.battery) battery(s.battery.percent, s.battery.charging);
    if (s.mem.total && s.disk.total) usage.told(s);
  } catch {
    if (inTauri()) return;
    battery(82, false);
    $('batt').hidden = false;
    if (import.meta.env.DEV) usage.told(sampleUsage().stats);
  }
}

// ---------------------------------------------------------------- Codex quota
const qLabel = (mins: number | null) =>
  !mins ? '额度' : mins <= 24 * 60 ? `${Math.round(mins / 60)} 小时` : mins === 7 * 24 * 60 ? '本周' : mins >= 28 * 24 * 60 ? '本月' : `${Math.round(mins / 1440)} 天`;
function resetText(sec: number | null) {
  if (!sec) return '';
  const d = new Date(sec * 1000),
    hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const days = Math.floor((new Date(d.toDateString()).getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
  if (days <= 0) return `今天 ${hm} 重置`;
  if (days === 1) return `明天 ${hm} 重置`;
  if (days < 7) return `周${'日一二三四五六'[d.getDay()]} ${hm} 重置`;
  return `${d.getMonth() + 1}月${d.getDate()}日 重置`;
}
const PLAN: Record<string, string> = { free: 'Free', go: 'Go', plus: 'Plus', pro: 'Pro', team: 'Team', business: 'Business', enterprise: 'Enterprise', edu: 'Edu' };
function renderQuota(qt: Quota) {
  const r = qt.rateLimits,
    body = $('q-body');
  $('plan').textContent = r?.planType ? PLAN[r.planType] ?? r.planType : '';
  const wins = [r?.primary, r?.secondary].filter((w): w is Win => !!w);
  body.className = '';
  body.replaceChildren();
  if (!wins.length) {
    body.className = 'q-note';
    body.textContent = r?.credits?.unlimited ? '不限量' : '暂时没有额度信息';
    return;
  }
  for (const w of wins) {
    const left = Math.max(0, Math.min(100, Math.round(100 - w.usedPercent)));
    const row = make('div', 'q-row');
    const bar = make('div', 'q-bar'),
      i = make('i');
    i.style.width = left + '%';
    if (left <= 0) i.classList.add('out');
    else if (left < 20) i.classList.add('low');
    bar.append(i);
    // the name and when it starts anew on the left, what is left on the right, the bar under both
    const name = make('span', 'q-name', qLabel(w.windowDurationMins)), when = resetText(w.resetsAt), n = make('b', '', `${left}%`);
    if (when) name.append(make('small', '', when));
    n.prepend(make('small', '', '剩'));
    row.append(name, n, bar);
    body.append(row);
  }
}
/** what of Codex there is on this Mac (quick.rs `codex_here`; user: 如果本机没有chatGPT app的话，也要去做兼容): without it nothing here speaks of it, and it is looked for again
 *  each time the phone opens. Shown at once as it was last time; the first time as not there */
type Here = { tool: boolean; app: boolean };
const HERE = 'tinypet-codex-here';
let here: Here = { tool: false, app: false };
try {
  here = { ...here, ...JSON.parse(localStorage.getItem(HERE) ?? '{}') };
} catch {
  /* looked for below */
}
function showHere() {
  $('quota').hidden = !here.tool;
  const b = document.getElementById('go-codex');
  if (b) b.hidden = !here.tool && !here.app;
}
async function lookForCodex() {
  here = await invoke<Here>('codex_here').catch(() => (inTauri() ? here : { tool: location.search !== '?no-codex', app: location.search !== '?no-codex' }));
  if (inTauri()) localStorage.setItem(HERE, JSON.stringify(here));
  showHere();
  setup?.codex(here.tool);
  if (here.tool) (inTauri() && void loadQuota(), void loadForecast());
}
let quotaAt = 0,
  quotaBusy = false;
async function loadQuota(force = false) {
  if (quotaBusy || (!force && Date.now() - quotaAt < 60_000)) return;
  quotaBusy = true;
  $('refresh').classList.add('spin');
  try {
    renderQuota(await invoke<Quota>('codex_quota'));
    quotaAt = Date.now();
  } catch (e) {
    const body = $('q-body');
    body.className = 'q-note';
    const t = errText(e);
    body.textContent = String(e).includes('浏览器预览') ? '（预览里查不到）' : /auth|log ?in|sign ?in|unauthorized|401/i.test(t) ? '还没登录 ChatGPT，登录后这里就有额度' : '查不到：' + t;
  } finally {
    quotaBusy = false;
    $('refresh').classList.remove('spin');
  }
}
$('refresh').addEventListener('click', () => (void loadQuota(true), void loadForecast()));
async function loadForecast() {
  const box = $('q-next');
  if (!here.tool || !loadPrefs().resetForecast) return void (box.hidden = true);
  try {
    const f = await invoke<Forecast>('codex_forecast').catch((e) => {
      if (inTauri()) throw e;
      return { p24: 11, p48: 22, last: new Date(Date.now() - 3.1 * 86400_000).toISOString(), official: false };
    });
    const t = forecastText(f);
    $('q-when').textContent = t.when;
    $('q-note').textContent = t.note;
    $('q-last').textContent = t.last;
    box.title = 'OpenAI 不定期给所有人提前重置额度。这里按近期规律估算：到这一天，重置过的可能性约一半。不是官方时间表，也不影响你自己的重置日。';
    box.hidden = false;
  } catch {
    box.hidden = !$('q-when').textContent; // (keeps what it last knew)
  }
}
$('q-src').addEventListener('click', () => void act(invoke('open_external', { url: SOURCE }), '', true));

// ---------------------------------------------------------------- pages of the phone reached from the bottom row (and her menus): everything
// happens in here, in one look (user). 表情 / 动作 (src/acts.ts) has a G娘 of its own, made when it is first opened; 设置 is src/setup.ts
type Page = 'acts' | 'setup' | 'diary' | 'memes' | 'days' | 'sign';
let page: Page | null = null;
let acts: ReturnType<typeof mountActs> | null = null;
let setup: ReturnType<typeof mountSettings> | null = null;
// 手帐: the pet window keeps it and answers with `tp-diary`
const toPet = (a: PetAction) => void emitTo('main', 'tp-pet', a);
let memes: ReturnType<typeof mountStickers> | null = null;
let sample: ReturnType<typeof sampleDiary> | null = null; // (browser preview)
/** today's page, for the card on the home page */
const askDiary = () => (inTauri() ? toPet({ kind: 'diary', do: 'ask' }) : toldDiary(JSON.stringify((sample ??= sampleDiary()))));
const diary = mountDiary({
  tokens: () => (inTauri() ? invoke('codex_usage') : Promise.resolve(sampleTokens())),
  box: $('diary'),
  ask: askDiary,
  note: (day, text) => (inTauri() ? toPet({ kind: 'diary', do: 'note', day, text }) : void (sample && (sample.days[day].note = text))),
  tear: (day) => (inTauri() ? toPet({ kind: 'diary', do: 'tear', day }) : (sample && (day ? delete sample.days[day] : (sample.days = {})), toldDiary(JSON.stringify(sample)))),
  toast,
});
function toldDiary(text: string) {
  diary.told(text);
  const d = diary.book().days[pageOf()];
  duoText('diary', d?.keys ? `今天敲了 ${thousands(d.keys)} 下` : '今天还没写');
}
// the two wide cards on the first page
function duoText(id: string, text: string) {
  const s = document.querySelector(`#duo [data-go=${id}] span`);
  if (s) s.textContent = text;
}
for (const [id, ic, title, text] of [['diary', 'book', '手帐', '今天还没写'], ['sign', 'pen', '电子签名生成', ''], ['days', 'calendar', '倒数日', '记个重要的日子']] as const) {
  const b = make('button', id === 'days' ? 'dcard line' : 'dcard');
  b.type = 'button';
  b.dataset.go = id;
  b.append(make('b', '', title), make('span', '', text), icon(ic));
  b.addEventListener('click', () => openPage(id));
  $('duo').append(b);
}
const sign = mountSign({
  box: $('sign'),
  toast,
  errText,
  home: (t) => duoText('sign', t),
  write() {
    if (!inTauri()) return void window.open('/write.html');
    void act(invoke('write_show')); // (the window shows itself when it is ready; this phone folds away meanwhile)
    close();
  },
  send: (cmd, picture) => (inTauri() ? import('@tauri-apps/api/core').then((m) => m.invoke(cmd, picture)) : Promise.resolve('签名.png')),
});
const days = mountDays({
  box: $('days'),
  load: () => (inTauri() ? invoke('days_load') : Promise.resolve(location.hash === '#days-none' ? '' : sampleDays())),
  save: (json) => (inTauri() ? invoke('days_save', { json }) : Promise.resolve()),
  toast,
  errText,
  home: (t) => (document.querySelector('#duo [data-go=days] > span') as HTMLElement).replaceChildren(t),
  alive: () => void invoke('menu_alive').catch(() => {}),
});
/** the pages one came through, for 上一页 */
let trail: Page[] = [];
function openPage(p: Page | null) {
  if (p === page) return;
  trail = p ? [...trail, ...(page ? [page] : [])].filter((x) => x !== p) : [];
  if (page === 'days') days.stop();
  if (page === 'acts') acts?.stop();
  if (page === 'setup') setup?.leave();
  if (page === 'diary') diary.stop();
  if (!p && page) askDiary(); // (back on the home page)
  page = p;
  if (p) {
    q.value = '';
    filesSec.hidden = cleanSec.hidden = true;
  }
  $('acts').hidden = p !== 'acts';
  $('setup').hidden = p !== 'setup';
  $('diary').hidden = p !== 'diary';
  $('memes').hidden = p !== 'memes';
  $('days').hidden = p !== 'days';
  $('sign').hidden = p !== 'sign';
  for (const b of $('actions').children) (b as HTMLElement).classList.toggle('on', (b as HTMLElement).dataset.page === p);
  if (p === 'acts') {
    acts ??= mountActs({ canvas: $<HTMLCanvasElement>('acts-pet'), box: $('acts-list'), now: $('acts-now') });
    acts.start();
  } else if (p === 'setup') {
    setup ??= mountSettings({ box: $('setup-list'), invoke: (c, a) => invoke(c, a), toast });
    setup.codex(here.tool);
    setup.show();
  } else if (p === 'diary') diary.start();
  else if (p === 'days') days.start();
  else if (p === 'sign') sign.start();
  else if (p === 'memes') {
    memes ??= mountStickers({
      box: $('memes'),
      invoke: (c, a) => invoke(c, a),
      toast,
      errText,
      copied: () => toPet({ kind: 'diary', do: 'count', what: 'memes' }),
    });
    memes.start();
  }
  if (p && document.activeElement === q) q.blur();
  update();
}
$('acts-close').addEventListener('click', () => openPage(null));
$('setup-close').addEventListener('click', () => openPage(null));
$('diary-close').addEventListener('click', () => openPage(null));
$('memes-close').addEventListener('click', () => openPage(null));
$('sign-close').addEventListener('click', () => openPage(null));
$('days-close').addEventListener('click', () => days.back() || openPage(null));

// ---------------------------------------------------------------- the bottom row
/** back to the first page, whatever is open */
function goHome() {
  q.value = '';
  filesSec.hidden = cleanSec.hidden = true;
  if (page) openPage(null);
  else update();
  void renderShots();
}
const atHome = () => !home.hidden;
let wentBack = -1e9;
/** one step back: what is typed, 清理截图, the editor of a 倒数日, the files, the page (to the one before it, else home). The last button and Esc */
function goBack() {
  if (atHome()) return;
  wentBack = performance.now(); // (the button turns into 关闭 under the mouse: a quick second click must not close the phone)
  if (q.value) {
    q.value = '';
    update();
  } else if (!cleanSec.hidden) closeClean();
  else if (page === 'days' && days.back()) return;
  else if (page) {
    const before = trail.slice(0, -1);
    openPage(trail.at(-1) ?? null);
    trail = before;
  } else closeFiles();
}
/** 关闭 on the home page, 上一页 everywhere else (user, 2026-12-16) */
function lastButton() {
  const b = document.getElementById('go-back'), [ic, text] = atHome() ? ['x', '关闭'] : ['left', '上一页'];
  if (!b || b.title === text) return;
  b.title = text;
  b.replaceChildren(icon(ic), make('span', '', text));
}
const ACTIONS: [string, string, () => unknown, Page?][] = [
  ['codex', 'Codex', () => act(invoke('open_codex_app'), '', true)],
  ['smile', '表情', () => openPage(page === 'acts' ? null : 'acts'), 'acts'], // (she is live in the phone; the desktop G娘 doesn't play along)
  ['home', '主页', goHome], // (安静 was here; user: 把安静换成主页 — it is ⇧ + right click on her and in her right-click menu)
  ['sliders', '设置', () => openPage(page === 'setup' ? null : 'setup'), 'setup'],
  ['x', '关闭', () => (atHome() ? performance.now() - wentBack > 400 && close() : goBack())],
];
for (const [ic, text, run, pg] of ACTIONS) {
  const b = make('button');
  if (pg) b.dataset.page = pg;
  b.type = 'button';
  if (ic === 'home') ((b.id = 'go-home'), b.classList.toggle('on', !home.hidden));
  if (ic === 'x') b.id = 'go-back';
  if (text === 'Codex') b.id = 'go-codex';
  b.title = text;
  b.append(icon(ic), make('span', '', text));
  b.addEventListener('click', () => void Promise.resolve(run()).catch((e) => toast(errText(e))));
  $('actions').append(b);
}
showHere();

// ---------------------------------------------------------------- the command bar
type Result = { ic: string; t1: string; t2?: string; group: string; run: () => unknown };
let apps: Item[] = [];
let sel = 0;
let shown: Result[] = [];
let fileHits: Item[] = [];
let fileQuery = '';
let fileTimer = 0;
const looksUrl = (s: string) => /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(s) && !/\s/.test(s);

function compute(text: string): Result[] {
  const s = text.trim();
  if (!s) return [];
  const out: Result[] = [];
  const timer = parseTimer(s);
  if (timer)
    out.push({
      ic: timer.kind === 'focus' ? 'focus' : 'clock',
      t1: timer.kind === 'focus' ? `专注 ${timer.mins} 分钟` : `${timer.mins < 1 ? Math.round(timer.mins * 60) + ' 秒' : timer.mins + ' 分钟'}后提醒：${timer.label}`,
      t2: '回车设好，到时候她会叫你',
      group: '提醒',
      run: () => {
        addTimer(timer.label, timer.mins, timer.kind);
        toast('好，到时候叫你');
        q.value = '';
        update();
      },
    });
  const math = evalMath(s);
  if (math !== null)
    out.push({ ic: 'calc', t1: `= ${math}`, t2: '回车复制结果', group: '计算', run: () => act(invoke('clip_copy', { text: String(math) }), '结果已复制') });
  if (looksUrl(s)) {
    const url = /^https?:\/\//.test(s) ? s : 'https://' + s;
    out.push({ ic: 'globe', t1: `打开 ${url}`, group: '网址', run: () => act(invoke('open_target', { target: url }), '', true) });
  }
  if (/^[~/]/.test(s)) out.push({ ic: 'folder', t1: `打开 ${s}`, group: '位置', run: () => act(invoke('open_target', { target: s }), '', true) });
  const low = s.toLowerCase();
  // apps by their file name or their Chinese name (微信 / WeChat), best match first
  const at = (n?: string) => (n ? n.toLowerCase().indexOf(low) : -1);
  const appHits = apps
    .map((a) => {
      const i = [at(a.name), at(a.alias)].filter((v) => v >= 0);
      return { a, i: i.length ? Math.min(...i) : -1 };
    })
    .filter((x) => x.i >= 0)
    .sort((x, y) => x.i - y.i || x.a.name.length - y.a.name.length)
    .slice(0, 5);
  for (const { a } of appHits)
    out.push({ ic: 'app', t1: a.alias ? `${a.alias}（${a.name}）` : a.name, t2: '打开应用', group: '应用', run: () => act(invoke('open_target', { target: a.path }), '', true) });
  if (fileQuery === s)
    for (const f of fileHits.slice(0, 5))
      out.push({ ic: /\/[^/.]+$/.test(f.path) ? 'folder' : 'file', t1: f.name, t2: f.path.replace(/^\/Users\/[^/]+/, '~'), group: '文件', run: () => act(invoke('open_target', { target: f.path }), '', true) });
  if (/截图|截屏|screenshot/i.test(s) && shots.list.length)
    out.push({ ic: 'trash', t1: '清理桌面截图', t2: `${shots.list.length} 张，移到废纸篓`, group: '常用', run: () => ((q.value = ''), openClean()) });
  if (here.tool) out.push({ ic: 'chat', t1: `问 G娘：${s}`, t2: '交给她（Codex）去办', group: '其他', run: () => askHer(s, true) });
  out.push({ ic: 'search', t1: `网上搜索：${s}`, t2: '用默认浏览器打开谷歌', group: '其他', run: () => act(invoke('open_target', { target: 'https://www.google.com/search?q=' + encodeURIComponent(s) }), '', true) });
  return out;
}
function renderResults() {
  results.replaceChildren();
  let group = '';
  shown.forEach((r, i) => {
    if (r.group !== group) {
      group = r.group;
      results.append(make('div', 'group', group));
    }
    const b = make('button', 'row' + (i === sel ? ' sel' : ''));
    b.type = 'button';
    const txt = make('span', 'txt');
    txt.append(make('span', 't1', r.t1));
    if (r.t2) txt.append(make('span', 't2', r.t2));
    b.append(tileIc(r.ic), txt);
    if (i === sel) b.append(icon('enter', 'i kbd'));
    b.addEventListener('click', () => void r.run());
    b.addEventListener('mousemove', () => {
      if (sel !== i) {
        sel = i;
        renderResults();
      }
    });
    results.append(b);
  });
  (results.querySelector('.row.sel') as HTMLElement | null)?.scrollIntoView({ block: 'nearest' });
}
let kept = false;
function update() {
  const s = q.value.trim();
  const typing = !!s;
  // the phone waits longer (30 s) before it folds by itself: something half typed, or a page that is read rather than worked
  const keep = typing || page === 'diary' || page === 'memes' || page === 'days' || page === 'sign' || usage.reading();
  if (keep !== kept) void invoke('menu_keep', { on: (kept = keep) }).catch(() => {});
  results.hidden = !typing;
  if (typing) {
    cleanSec.hidden = true;
    openPage(null);
  }
  home.hidden = typing || !filesSec.hidden || !cleanSec.hidden || !!page;
  document.getElementById('go-home')?.classList.toggle('on', !home.hidden);
  lastButton();
  if (!typing) return;
  sel = 0;
  shown = compute(s);
  renderResults();
  // files: Spotlight, a moment after typing stops
  clearTimeout(fileTimer);
  if (s.length >= 2 && fileQuery !== s && !parseTimer(s) && evalMath(s) === null)
    fileTimer = window.setTimeout(async () => {
      try {
        const hits = await invoke<Item[]>('find_files', { q: s });
        if (q.value.trim() !== s) return;
        fileHits = hits;
        fileQuery = s;
        const keep = shown[sel]?.t1;
        shown = compute(s);
        sel = Math.max(0, shown.findIndex((r) => r.t1 === keep));
        renderResults();
      } catch {
        /* preview */
      }
    }, 260);
}
q.addEventListener('input', update);
q.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!shown.length) return;
    sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
    renderResults();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    void shown[sel]?.run();
  }
});
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.isComposing) return;
  goBack();
});
// the phone folds after 5 s without anything done with it (windows.rs `watch_menu`): what counts besides the mouse moving over it
let aliveAt = 0;
const alive = () => {
  if (performance.now() - aliveAt < 500) return;
  aliveAt = performance.now();
  void invoke('menu_alive').catch(() => {});
};
for (const t of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'input']) addEventListener(t, alive, { capture: true, passive: true });
// …and something still going on in it: a preview playing, a shortcut being recorded, files being converted
window.setInterval(() => opened && ((page === 'acts' && $('acts-now').textContent) || document.querySelector('.busy, .rec:not(.keycap):not([hidden])')) && alive(), 1000);

// ---------------------------------------------------------------- files dropped on her
const IMG = /\.(png|jpe?g|gif|heic|heif|webp|tiff?|bmp)$/i;
async function showFiles() {
  let paths: string[] = [];
  try {
    paths = await invoke<string[]>('dropped_files');
  } catch {
    paths = ['/Users/me/Downloads/照片.heic', '/Users/me/Downloads/报告.pdf'];
  }
  if (!paths.length) return;
  q.value = '';
  cleanSec.hidden = true;
  openPage(null);
  filesSec.hidden = false;
  update();
  $('files-title').textContent = `拿到 ${paths.length} 个文件，要做什么？`;
  $('files-names').textContent = paths.map((p) => p.split('/').pop()).join('、');
  const imgs = paths.filter((p) => IMG.test(p));
  const acts: [string, string, () => Promise<unknown>][] = [
    // the Codex app starts a new task with the files attached (user: 自动对接到 Codex)
    ...(!here.app ? [] : [['codex', '交给 Codex', async () => {
      try {
        await invoke('codex_files', { paths });
        closeFiles();
        close();
      } catch (e) {
        toast(errText(e));
      }
    }] as [string, string, () => Promise<unknown>]]),
    ['copy', '复制路径', () => act(invoke('file_action', { name: 'copy_path', paths }))],
    ['folder', '在访达显示', () => act(invoke('file_action', { name: 'reveal', paths }), '', true)],
    ['zip', '压缩 zip', () => act(invoke('file_action', { name: 'zip', paths }), '', false, true)],
  ];
  if (imgs.length) acts.push(['shrink', '缩小图片', () => act(invoke('file_action', { name: 'shrink', paths: imgs }), '', false, true)]); // (other formats: 转换成 below)
  acts.push(['trash', '删除', async () => {
    try {
      const n = await invoke<number>('trash_dropped', { paths });
      toast(n < paths.length ? `${n} 个已移到废纸篓，${paths.length - n} 个没能移走` : n > 1 ? `${n} 个文件已移到废纸篓` : '已移到废纸篓');
      closeFiles();
      await renderShots(); // offers 撤销删除
    } catch (e) {
      toast(errText(e));
    }
  }]);
  void showConvert(paths);
  const box = $('files-actions');
  box.replaceChildren();
  for (const [ic, text, run] of acts) {
    const b = make('button', ic === 'trash' ? 'tile del' : 'tile');
    b.type = 'button';
    b.append(tileIc(ic), make('span', '', text));
    b.addEventListener('click', () => void run());
    box.append(b);
  }
}
// ---------------------------------------------------------------- format conversion (open-source tools when installed,
// macOS's own otherwise; see src-tauri/src/convert.rs)
type Target = { fmt: string; label: string; via: string; ok: boolean };
async function showConvert(paths: string[]) {
  const box = $('conv');
  box.replaceChildren();
  let list: Target[] = [];
  try {
    list = await invoke<Target[]>('convert_options', { paths });
  } catch {
    list = [
      { fmt: 'pdf', label: 'PDF', via: '系统自带', ok: true },
      { fmt: 'png', label: 'PNG', via: '系统自带', ok: true },
      { fmt: 'webp', label: 'WebP', via: 'ImageMagick', ok: false },
    ];
  }
  $('conv-hint').textContent = list.length ? '放在原文件旁边' : '这类文件暂时没有可转的格式';
  for (const t of list) {
    const b = make('button', 'chip conv' + (t.ok ? '' : ' need'));
    b.type = 'button';
    b.append(t.label);
    b.append(make('small', '', t.ok ? (t.via === '系统自带' ? '' : t.via) : '需 ' + t.via));
    b.title = t.ok ? `用${t.via}转成 ${t.label}` : `要先装开源工具 ${t.via}（免费），设置 → 格式转换 里有安装方法`;
    b.addEventListener('click', async () => {
      if (!t.ok) return toast(`要先装开源工具 ${t.via}，设置 → 格式转换 里有方法`);
      if (box.querySelector('.busy')) return;
      b.classList.add('busy');
      toast('转换中…');
      await act(invoke('convert_files', { paths, fmt: t.fmt }), '', false, true);
      b.classList.remove('busy');
    });
    box.append(b);
  }
}
function closeFiles() {
  filesSec.hidden = true;
  update();
}
$('files-close').addEventListener('click', closeFiles);

// ---------------------------------------------------------------- shown
const phone = createPhone($('phone'), card);
// her paw presses what you click, and on her own little phone her thumb taps too
const opensIn = () => (opened ? Math.max(0, openedAt + 760 - performance.now()) : null);
// the real iPhone on the charging cable, live in the big phone (src/mirror.ts)
const mirror = createMirror({ phone: $('phone'), row: $('iphone'), invoke: (c, a) => invoke(c, a), toast, opensIn, auto: () => loadPrefs().iphoneMirror, makeRow: wideRow, close: () => close() });
const paw = createPawTap($('phone'), [card, mirror.root], () => void emitTo('main', 'tp-pet', { kind: 'phoneTap' }), (x, y) => void emitTo('main', 'tp-pet', { kind: 'phoneHand', x, y }));
paw.setFollow(loadPrefs().pawFollow);
watchPrefs((p) => paw.setFollow(p.pawFollow));
// the phone can be moved: by its shell, the status bar or any empty spot (user); she comes along, and it comes along with her (windows.rs `Pair`)
let startDrag = () => {};
let grab: { x: number; y: number } | null = null;
for (const s of [card, mirror.root]) s.addEventListener('pointerdown', (e) => {
  const t = e.target as HTMLElement;
  if (e.button !== 0 || t.closest('button, input, a, label, .m-list, .g-paper')) return;
  if (e.offsetX > t.clientWidth && t.scrollHeight > t.clientHeight && t !== card) return; // a scroll bar
  grab = { x: e.clientX, y: e.clientY };
});
addEventListener('pointermove', (e) => {
  if (!grab || !(e.buttons & 1)) return void (grab = null);
  if (Math.hypot(e.clientX - grab.x, e.clientY - grab.y) > 3) ((grab = null), startDrag());
});
addEventListener('pointerup', () => (grab = null));
let openedAt = -1e9, opened = false;
function clock() {
  const d = new Date();
  $('now').textContent = `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  // bars as the Mac's own menu bar shows them (unknown: drawn full)
  void invoke<number | null>('wifi_bars').then((n) => ($('s-wifi').dataset.bars = n == null ? '' : String(n)), () => {});
}
// the top edge of the phone is tied to the Mac (user): its own battery / Wi‑Fi / clock menus
for (const [id, name] of [['s-wifi', 'bar_wifi'], ['batt', 'bar_battery'], ['now', 'bar_clock']]) $(id).onclick = () => void act(invoke('sys_action', { name }));
/** her right-click menu / the tray asked for a page of the phone (it is taken once) */
async function showPage() {
  const p = await invoke<string | null>('menu_page').catch(() => null);
  if (p === 'acts' || p === 'setup' || p === 'sign') openPage(p);
  if (p === 'sign') (sign.fresh(), toast('签名生成好了，已经复制，按 ⌘V 粘贴'));
}
async function shownNow() {
  clock();
  // (the first time both the page itself and the event say so)
  if (performance.now() - openedAt > 300) {
    openedAt = performance.now();
    void invoke<From>('menu_from').catch((): From => ({ side: 'left', y: 260 })).then((f) => phone.open(f));
  }
  opened = true;
  mirror.opened();
  filesSec.hidden = true;
  cleanSec.hidden = true;
  openPage(null);
  q.value = '';
  kept = false;
  usage.close();
  update();
  q.focus();
  void showPage();
  void renderShots();
  void renderClips();
  void renderStatus();
  void days.refresh();
  askDiary();
  // the first page of 小表情 is there before it is opened
  if (inTauri()) window.setTimeout(() => void firstPages(style(), 0).then((pics) => invoke('memes_warm', { pics })).catch(() => {}), 1200);
  void lookForCodex();
  try {
    apps = await invoke<Item[]>('app_list');
  } catch {
    /* preview */
  }
}
setInterval(() => !home.hidden && document.visibilityState === 'visible' && $('phone').classList.contains('on') && (clock(), void renderStatus()), 6000);

if (inTauri()) {
  void Promise.all([import('@tauri-apps/api/core'), import('@tauri-apps/api/event')]).then(([core, ev]) => {
    invoke = core.invoke;
    emitTo = ev.emitTo;
    void ev.listen('tp-menu-shown', () => void shownNow());
    void ev.listen('tp-menu-files', () => void showFiles());
    void ev.listen('tp-menu-page', () => void showPage());
    void ev.listen<string>('tp-diary', ({ payload }) => toldDiary(payload));
    void ev.listen<Parameters<typeof mirror.told>[0]>('tp-mirror', ({ payload }) => mirror.told(payload));
    void ev.listen<From>('tp-menu-fold', ({ payload }) => ((opened = false), mirror.folding(), phone.close(payload), window.setTimeout(() => !opened && openPage(null), 330)));
    void import('@tauri-apps/api/window').then((w) => (startDrag = () => void invoke('menu_drag').catch(() => w.getCurrentWindow().startDragging())));
    void shownNow();
  });
} else {
  // browser preview: made-up numbers
  apps = [['Safari', 'Safari浏览器'], ['Music', '音乐'], ['Notes', '备忘录'], ['Calendar', '日历'], ['Visual Studio Code', ''], ['WeChat', '微信']].map(([n, a]) => ({ name: n, alias: a || undefined, path: '/Applications/' + n + '.app' }));
  renderQuota({ rateLimits: { primary: { usedPercent: 15, windowDurationMins: 300, resetsAt: Date.now() / 1000 + 7200 }, secondary: { usedPercent: 83, windowDurationMins: 10080, resetsAt: Date.now() / 1000 + 3 * 86400 }, planType: 'plus', rateLimitReachedType: null, credits: null } });
  void days.refresh();
  void lookForCodex();
  void renderClips();
  void renderStatus();
  void renderShots().then(() => location.hash === '#clean' && openClean());
  clock();
  phone.open({ side: 'left', y: 260 });
  if (import.meta.env.DEV) Object.assign(window, { __phone: phone, __mirror: mirror });
  opened = true;
  mirror.fake({ connected: true, auth: 0, host: '' }); // (try it: __phone.close(), __phone.open({ side: 'right', y: 260 }))
  if (location.hash === '#files') void showFiles();
  if (['#acts', '#setup', '#diary', '#memes', '#days', '#sign'].includes(location.hash)) openPage(location.hash.slice(1) as Page);
}
