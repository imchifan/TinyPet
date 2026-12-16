// 小黑's chat box (runs in its own small window, see chat-window.ts). It only talks to an AgentAdapter
// (Codex today), so another agent can be plugged in without touching this file.
import type { Thing } from './diary';
import type { Expr, Mode } from './pet/xiaohei.js';
import { pillAsk, pillFail, pillOf, pillTalk } from './agents/pill';
import type { Prefs } from './prefs';
import {
  splitMood,
  type AccountInfo,
  type Activity,
  type AgentAdapter,
  type AgentEvent,
  type AgentOptions,
  type AgentSettings,
  type Attachment,
  type ChatMessage,
  type SessionSummary,
} from './agents/types';

/** things the chat asks 小黑 (in the pet window) to do */
export type PetAction =
  | { kind: 'auto'; on: boolean }
  | { kind: 'mood'; mood: Mode; ms: number }
  | { kind: 'pat' }
  | { kind: 'poke' }
  /** what the agent is doing, so 小黑 can act it out */
  | { kind: 'activity'; activity: Activity; label: boolean }
  /** from the 表情 / 动作 window: show an art expression, a key or a mouse click */
  | { kind: 'expr'; name: Expr | null }
  | { kind: 'held' }
  /** the quick menu's 'quiet for a while': she hides and comes back after that many minutes */
  | { kind: 'bump'; hard: boolean }
  | { kind: 'leave' }
  /** 手帐: show it to the phone, write a line, tear out a page (or all) */
  | { kind: 'diary'; do: 'ask' }
  | { kind: 'diary'; do: 'note'; day: string; text: string }
  | { kind: 'diary'; do: 'tear'; day?: string }
  | { kind: 'diary'; do: 'count'; what: Thing }
  | { kind: 'arrive' }
  | { kind: 'dizzy' }
  /** the help panel opens / closes (windows.rs): her flip phone */
  | { kind: 'phone'; on: boolean }
  /** the mouse over the big phone, −1…1; null = it left */
  | { kind: 'phoneHand'; x: number | null; y: number }
  | { kind: 'phoneTap' }
  /** the preview window: show one level of typing joy at once (for 1: eyes open or closed) */
  /** the preview window: drowsy (1) or asleep (2) for a while */
  | { kind: 'sleepy'; level: 1 | 2; ms: number }
  | { kind: 'joy'; tier: 0 | 1 | 2 | 3 | 4 | 5; open: boolean; ms: number }
  /** preview: as if a password were being typed */
  | { kind: 'cover' }
  /** the panel was dragged: points from where it opened */
  | { kind: 'phoneAt'; dx: number; dy: number }
  /** the help panel: the whole screen to the clipboard */
  | { kind: 'screenshot' }
  /** confirmed in the help panel: put these desktop screenshots in the Trash, with the suitcase */
  | { kind: 'shots'; paths: string[]; freed: string }
  /** 签名生成器: you write on the screen, she writes along on a small tablet (windows.rs puts it away); where your pen is, −1…1 */
  | { kind: 'pad'; on: boolean }
  | { kind: 'padHand'; x: number; y: number }
  /** she smashes her keyboard */
  | { kind: 'smash' }
  | { kind: 'key'; label: string | null }
  | { kind: 'click'; button: 'left' | 'right' };

export interface ChatHost {
  show(focus: boolean): Promise<void>;
  hide(): Promise<void>;
  isVisible(): boolean;
  pet(a: PetAction): void;
  prefs(): Prefs;
  pickFiles(): Promise<string[]>;
  pickFolder(): Promise<string | null>;
  /** turn dropped / picked paths into attachments (extracts text from PDF / Word) */
  prepareFiles(paths: string[]): Promise<Attachment[]>;
  openSettings(): void;
  /** the pill above her while this box is hidden: what the AI is doing (null = gone) */
  peek(text: string | null, tone?: string, replace?: boolean): void;
}

const MAX_MESSAGES = 60;
const STORE = 'tinypet-agent-settings';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const home = (p: string) => p.replace(/^\/Users\/[^/]+/, '~');
function ago(sec: number) {
  const d = Date.now() / 1000 - sec;
  if (d < 60) return '刚刚';
  if (d < 3600) return `${Math.floor(d / 60)} 分钟前`;
  if (d < 86400) return `${Math.floor(d / 3600)} 小时前`;
  if (d < 86400 * 30) return `${Math.floor(d / 86400)} 天前`;
  return new Date(sec * 1000).toLocaleDateString();
}

export function createChat(agent: AgentAdapter, host: ChatHost) {
  const panel = el('chat');
  const log = el<HTMLDivElement>('chat-log');
  const input = el<HTMLTextAreaElement>('chat-input');
  const statusRow = el('chat-status');
  const statusText = el('chat-status-text');
  const title = el<HTMLButtonElement>('chat-title');
  const filesRow = el('chat-files');
  const views = { log, sessions: el('chat-sessions'), settings: el('chat-settings') };
  const search = el<HTMLInputElement>('chat-search');
  const sessionList = el('chat-session-list');
  const selModel = el<HTMLSelectElement>('chat-model');
  const selEffort = el<HTMLSelectElement>('chat-effort');
  const selPerm = el<HTMLSelectElement>('chat-perm');
  const peekBox = el('chat-peek');

  let busy = false;
  let readOnlySession = false;
  let booted: Promise<void> | null = null;
  let options: AgentOptions = { models: [], permissions: [] };
  let account: AccountInfo | null = null;
  let files: Attachment[] = [];
  let openAsks = 0;
  let lastActive = Date.now();
  /** streaming agent messages by item id */
  const live = new Map<string, HTMLDivElement>();
  let lastAnswer = '';

  const settings: AgentSettings = { model: '', effort: '', permission: 'workspace', cwd: '' };
  try {
    Object.assign(settings, JSON.parse(localStorage.getItem(STORE) || '{}'));
  } catch {
    /* fresh start */
  }
  const saveSettings = () => {
    try {
      localStorage.setItem(STORE, JSON.stringify(settings));
    } catch {
      /* ignore */
    }
  };

  // ---------------------------------------------------------------- rendering
  function scrollDown() {
    log.scrollTop = log.scrollHeight;
  }
  function trim() {
    while (log.childElementCount > MAX_MESSAGES) log.firstElementChild?.remove();
  }
  function fileChips(paths: string[]) {
    const box = make('div', 'chips');
    for (const p of paths) box.append(make('span', 'chip', p.split('/').pop() || p));
    return box;
  }
  function add(m: ChatMessage | { role: 'err'; text: string }) {
    const div = make('div', 'msg ' + (m.role === 'agent' ? 'her' : m.role === 'user' ? 'me' : m.role));
    if ('commentary' in m && m.commentary) div.classList.add('commentary');
    div.textContent = m.role === 'agent' ? splitMood(m.text).text : m.text;
    if ('files' in m && m.files?.length) div.append(fileChips(m.files));
    log.append(div);
    trim();
    scrollDown();
    return div;
  }
  const note = (text: string) => add({ role: 'note', text });
  const err = (text: string) => add({ role: 'err', text });

  // ---------------------------------------------------------------- the pill above her (while this box is hidden)
  // user: when the box is hidden, show what the AI is thinking / doing in a small coloured pill over her head instead
  let pill: [string, string] | null = null;
  let pillTimer = 0;
  let pillAt = 0;
  function setPill(text: string | null, tone = 'think', linger = 0) {
    clearTimeout(pillTimer);
    const replace = tone === 'talk' && pill?.[1] === 'talk'; // streaming commentary updates its own pill
    pill = text ? [text, tone] : null;
    if (!host.isVisible()) host.peek(text, tone, replace);
    if (text && linger) pillTimer = window.setTimeout(() => setPill(null), linger);
  }
  /** what it says in between (its commentary), as it streams: the latest bit, at most every 300 ms */
  function talk(text: string) {
    const last = splitMood(text).text.split(/\n+/).filter((l) => l.trim()).pop() || '';
    if (!last || Date.now() - pillAt < 300) return;
    pillAt = Date.now();
    setPill(...pillTalk(last));
  }

  function setBusy(on: boolean, text = '在想…') {
    busy = on;
    if (on) setPill(...pillOf({ kind: 'think' })!);
    statusRow.hidden = !on;
    statusText.textContent = text;
    if (on) act({ kind: 'think' });
    else peekBox.hidden = true;
    updateComposer();
  }

  function updateComposer() {
    input.disabled = readOnlySession;
    input.placeholder = readOnlySession
      ? '这个会话只能看，点「＋」开个新对话'
      : busy
        ? '她在忙…（可以先打好下一句）'
        : files.length
          ? '想让她拿这些文件做什么？'
          : '问问G娘…  Enter 发送，Shift+Enter 换行';
  }

  /** "she is looking at": the real path on this machine and what the agent actually saw there */
  let peekPath = '';
  function peek(a: Activity) {
    const icon: Partial<Record<Activity['kind'], string>> = { read: '📄', list: '📂', search: '🔍', edit: '✏️' };
    if (!icon[a.kind] || (!a.path && !a.lines?.length)) return;
    const where = a.kind === 'search' && a.target ? `${a.target} · ${home(a.path || '')}` : home(a.path || a.target || '');
    const lines = peekBox.querySelector('.peek-lines') as HTMLElement;
    if (where !== peekPath) lines.replaceChildren(); // new file: old lines go
    peekPath = where;
    peekBox.dataset.kind = a.kind;
    (peekBox.querySelector('.peek-icon') as HTMLElement).textContent = icon[a.kind]!;
    const w = peekBox.querySelector('.peek-where') as HTMLElement;
    const text = document.createElement('bdi'); // keeps the path in order inside the right-to-left box
    text.dir = 'ltr';
    text.textContent = where;
    w.replaceChildren(text);
    w.title = a.path || where;
    if (a.lines?.length) {
      if (a.kind === 'list') lines.replaceChildren(...a.lines.map((n) => make('span', 'peek-name', n)));
      else lines.replaceChildren(...a.lines.slice(0, 6).map((l) => make('div', /^\+/.test(l) ? 'add' : /^-/.test(l) ? 'del' : '', l)));
    }
    peekBox.hidden = false;
  }

  /** tell 小黑 what the agent is doing (she reads files, searches, types…) */
  function act(a: Activity) {
    const p = host.prefs();
    if (p.typeWhileThinking) host.pet({ kind: 'activity', activity: a, label: p.activityLabel });
  }

  function showMood(m: Mode | undefined) {
    host.pet({ kind: 'poke' });
    const ms = host.prefs().moodSec * 1000;
    if (m && m !== 'idle' && ms > 0) host.pet({ kind: 'mood', mood: m, ms });
  }

  function setTitle(s: SessionSummary | null) {
    title.textContent = (s ? s.title : '新对话') + ' ▾';
    title.title = s ? `${s.title}\n${home(s.cwd)} · ${s.origin}` : '新对话（点这里看历史会话）';
  }

  function show(view: keyof typeof views) {
    for (const [k, v] of Object.entries(views)) v.hidden = k !== view;
    panel.dataset.view = view;
  }

  /** pop the box up for something the user should see, if they want that */
  function attention() {
    if (!host.isVisible() && host.prefs().popOnReply) void host.show(false);
  }

  // ---------------------------------------------------------------- composer: model / effort / permission
  function fillSelect(sel: HTMLSelectElement, items: { id: string; label: string; hint?: string }[], value: string) {
    sel.replaceChildren(
      ...items.map((i) => {
        const o = make('option', '', i.label);
        o.value = i.id;
        if (i.hint) o.title = i.hint;
        return o;
      }),
    );
    if (items.some((i) => i.id === value)) sel.value = value;
    else if (items[0]) sel.value = items[0].id;
    sel.title = items.find((i) => i.id === sel.value)?.hint || '';
  }
  function renderControls() {
    if (!options.models.some((m) => m.id === settings.model)) settings.model = options.models[0]?.id || '';
    fillSelect(selModel, options.models, settings.model);
    const model = options.models.find((m) => m.id === settings.model);
    const efforts = model?.efforts || [];
    if (!efforts.some((e) => e.id === settings.effort)) settings.effort = model?.defaultEffort || efforts[0]?.id || '';
    fillSelect(selEffort, efforts, settings.effort);
    fillSelect(selPerm, options.permissions, settings.permission);
    selPerm.dataset.level = settings.permission;
  }
  selModel.addEventListener('change', () => {
    settings.model = selModel.value;
    renderControls();
    saveSettings();
  });
  selEffort.addEventListener('change', () => {
    settings.effort = selEffort.value;
    saveSettings();
    renderControls();
  });
  selPerm.addEventListener('change', () => {
    settings.permission = selPerm.value;
    saveSettings();
    renderControls();
    if (settings.permission === 'full') note('完全访问：她不会再问你，能改任何文件、能联网');
  });

  // ---------------------------------------------------------------- attachments
  function renderFiles() {
    filesRow.replaceChildren(
      ...files.map((f, i) => {
        const chip = make('span', 'chip' + (f.note ? ' warn' : ''), (f.dir ? '📁 ' : f.image ? '🖼 ' : '📄 ') + f.name);
        chip.title = f.path + (f.textPath ? '\n已提取文字，方便 AI 阅读' : '') + (f.note ? '\n' + f.note : '');
        const x = make('button', 'chip-x', '×');
        x.type = 'button';
        x.title = '去掉';
        x.addEventListener('click', () => {
          files.splice(i, 1);
          renderFiles();
        });
        chip.append(x);
        return chip;
      }),
    );
    filesRow.hidden = !files.length;
    updateComposer();
  }
  async function addFiles(paths: string[]) {
    if (!paths.length) return;
    if (!host.isVisible()) await host.show(true);
    const fresh = paths.filter((p) => !files.some((f) => f.path === p));
    if (!fresh.length) return;
    statusRow.hidden = false;
    statusText.textContent = '在读文件…';
    try {
      files.push(...(await host.prepareFiles(fresh)));
    } catch (e) {
      err('文件读不了：' + e);
    } finally {
      statusRow.hidden = !busy;
      if (busy) statusText.textContent = '在想…';
    }
    renderFiles();
    show('log');
    input.focus();
    host.pet({ kind: 'pat' });
  }
  el('chat-attach').addEventListener('click', async () => addFiles(await host.pickFiles()));

  // ---------------------------------------------------------------- sending
  async function send() {
    if (busy || readOnlySession) return;
    let text = input.value.trim();
    if (!text && !files.length) return;
    if (!text) text = files.length > 1 ? '帮我看看这些文件' : '帮我看看这个文件';
    const sent = files;
    add({ role: 'user', text, files: sent.map((f) => f.path) });
    input.value = '';
    fit();
    files = [];
    renderFiles();
    lastAnswer = '';
    setBusy(true);
    try {
      await agent.send(text, sent, settings);
    } catch (e) {
      setBusy(false);
      err(String((e as Error).message || e));
    }
  }

  // one line by default, grows with what you type (up to the CSS max-height)
  const fit = () => {
    input.style.height = 'auto';
    input.style.height = input.scrollHeight + 'px';
  };
  input.addEventListener('input', fit);

  input.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return; // Chinese IME: Enter confirms the candidate
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault();
      void host.hide();
    }
  });
  el('chat-stop').addEventListener('click', () => void agent.interrupt().catch((e) => err(String(e))));
  el('chat-close').addEventListener('click', () => void host.hide());

  // ---------------------------------------------------------------- agent events
  agent.onEvent((e: AgentEvent) => {
    lastActive = Date.now();
    switch (e.type) {
      case 'status':
        if (busy) statusText.textContent = e.text;
        return;
      case 'activity':
        if (!busy) return;
        act(e.activity);
        peek(e.activity);
        {
          const p = pillOf(e.activity);
          if (p) setPill(...p);
        }
        return;
      case 'delta': {
        let div = live.get(e.itemId);
        if (!div) {
          div = add({ role: 'agent', text: '' }) as HTMLDivElement;
          div.dataset.raw = '';
          live.set(e.itemId, div);
        }
        div.dataset.raw += e.text;
        div.textContent = splitMood(div.dataset.raw || '').text;
        if (busy) talk(div.dataset.raw || '');
        scrollDown();
        return;
      }
      case 'message': {
        const div = live.get(e.itemId) || (add({ role: 'agent', text: '' }) as HTMLDivElement);
        live.delete(e.itemId);
        div.textContent = splitMood(e.text).text || '……';
        div.classList.toggle('commentary', e.commentary);
        if (!e.commentary) lastAnswer = e.text;
        scrollDown();
        return;
      }
      case 'turnDone':
        setBusy(false);
        live.clear();
        act({ kind: e.error ? 'fail' : e.interrupted ? 'stop' : 'done' });
        if (e.error) setPill(...pillFail(e.error), 6000);
        else if (e.interrupted) setPill(...pillOf({ kind: 'stop' })!, 3000);
        else setPill(...pillOf({ kind: 'done' })!, 5000);
        if (e.error) {
          err(e.error);
          showMood('meh');
        } else if (e.interrupted) note('好，不做了');
        else showMood(splitMood(lastAnswer).mood);
        attention();
        return;
      case 'approval': {
        openAsks++;
        const card = make('div', 'msg ask');
        card.append(make('b', '', e.request.title));
        if (e.request.detail) card.append(make('pre', '', e.request.detail));
        const row = make('div', 'ask-row');
        for (const c of e.request.choices) {
          const b = make('button', c.id.startsWith('decline') ? 'no' : '', c.label);
          b.type = 'button';
          b.addEventListener('click', () => {
            agent.answer(e.request.id, c.id);
            openAsks = Math.max(0, openAsks - 1);
            if (busy) act({ kind: 'think' });
            row.replaceChildren(make('span', 'done', '→ ' + c.label));
          });
          row.append(b);
        }
        card.append(row);
        log.append(card);
        trim();
        show('log');
        scrollDown();
        act({ kind: 'ask' });
        setPill(...pillAsk(e.request.title));
        attention();
        return;
      }
      case 'session':
        setTitle(e.session);
        return;
      case 'account':
        account = e.account;
        renderAccount();
        if (e.note) note(e.note);
        return;
      case 'fatal':
        err(e.text);
        return;
    }
  });

  // ---------------------------------------------------------------- sessions view
  let searchTimer = 0;
  async function loadSessions() {
    sessionList.replaceChildren(make('div', 'msg note', '加载中…'));
    try {
      const list = await agent.listSessions(search.value);
      const current = agent.currentSession()?.id;
      sessionList.replaceChildren(
        ...list.map((s) => {
          const row = make('button', 'session' + (s.id === current ? ' current' : ''));
          row.type = 'button';
          row.append(make('span', 'session-title', s.title), make('span', 'session-meta', `${ago(s.updatedAt)} · ${s.origin} · ${home(s.cwd).split('/').slice(-2).join('/')}`));
          row.title = `${s.title}\n${home(s.cwd)}`;
          row.addEventListener('click', () => void openSession(s.id));
          return row;
        }),
      );
      if (!list.length) sessionList.replaceChildren(make('div', 'msg note', search.value ? '没找到' : '还没有会话'));
    } catch (e) {
      sessionList.replaceChildren(make('div', 'msg err', '读不到会话：' + e));
    }
  }
  search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = window.setTimeout(loadSessions, 250);
  });
  title.addEventListener('click', () => {
    if (panel.dataset.view === 'sessions') return show('log');
    show('sessions');
    void loadSessions();
    search.focus();
  });

  async function openSession(id: string) {
    if (busy) return note('她还在忙，等这一轮做完再换会话');
    show('log');
    log.replaceChildren(make('div', 'msg note', '正在打开…'));
    try {
      const r = await agent.openSession(id);
      log.replaceChildren();
      for (const m of r.messages) add(m);
      if (!r.messages.length) note('（这个会话还没有内容）');
      readOnlySession = !r.writable;
      if (r.note) note(r.note);
      // follow the session's own settings, like the Codex app does
      if (r.settings.model) settings.model = r.settings.model;
      if (r.settings.effort) settings.effort = r.settings.effort;
      if (r.settings.permission) settings.permission = r.settings.permission;
      renderControls();
      updateComposer();
      input.focus();
    } catch (e) {
      log.replaceChildren();
      err('打不开：' + e);
    }
  }

  function newSession() {
    if (busy) return note('她还在忙，等这一轮做完或点「停下」');
    agent.newSession();
    readOnlySession = false;
    log.replaceChildren();
    note(`新对话 · 工作目录 ${home(settings.cwd)}`);
    show('log');
    updateComposer();
    input.focus();
  }
  el('chat-new').addEventListener('click', newSession);

  // ---------------------------------------------------------------- account view (agent specific, so it lives here)
  function renderAccount() {
    el('acct-name').textContent = account ? account.label : '…';
    el('acct-plan').textContent = account?.detail || (account && !account.signedIn ? '登录后才能聊天' : '');
    el('acct-signout').hidden = !account?.signedIn;
    el('acct-signin').textContent = account?.signedIn ? '切换账号…' : '登录…';
    el('set-cwd').textContent = home(settings.cwd || '（默认）');
  }
  el('chat-gear').addEventListener('click', async () => {
    if (panel.dataset.view === 'settings') return show('log');
    show('settings');
    renderAccount();
    try {
      account = await agent.account();
    } catch (e) {
      account = { signedIn: false, label: '读不到账号：' + e };
    }
    renderAccount();
  });
  el('chat-back').addEventListener('click', () => show('log'));
  el('chat-more').addEventListener('click', () => host.openSettings());
  // switching account switches the Codex app too, so ask twice
  const signin = el<HTMLButtonElement>('acct-signin');
  let armed = 0;
  signin.addEventListener('click', async () => {
    if (account?.signedIn && Date.now() - armed > 4000) {
      armed = Date.now();
      signin.textContent = `再点一次：${agent.name} 桌面版也会换账号`;
      return;
    }
    armed = 0;
    try {
      await agent.signIn();
      note('浏览器里登录一下，好了她会告诉你');
    } catch (e) {
      err('登录打不开：' + e);
    }
    renderAccount();
  });
  el('acct-signout').addEventListener('click', async () => {
    try {
      await agent.signOut();
    } catch (e) {
      err(String(e));
    }
  });
  el('set-cwd-pick').addEventListener('click', async () => {
    const dir = await host.pickFolder();
    if (!dir) return;
    settings.cwd = dir;
    saveSettings();
    renderAccount();
    note(`新对话会在 ${home(dir)} 里进行`);
  });

  // ---------------------------------------------------------------- auto-hide when idle
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'input', 'wheel']) addEventListener(ev, () => (lastActive = Date.now()), { passive: true });
  window.setInterval(() => {
    const sec = host.prefs().autoHideSec;
    if (!sec || !host.isVisible() || busy || openAsks > 0) return;
    if (input.value.trim() || files.length) return; // a half-written message keeps the box open
    if (Date.now() - lastActive > sec * 1000) void host.hide();
  }, 1000);

  // ---------------------------------------------------------------- start
  async function boot() {
    try {
      await agent.start();
      const [opts, defs] = await Promise.all([agent.options(), agent.defaults()]);
      options = opts;
      for (const k of ['model', 'effort', 'permission', 'cwd'] as const) if (!settings[k] && defs[k]) settings[k] = defs[k]!;
      renderControls();
      account = await agent.account().catch(() => null);
      if (account && !account.signedIn) note(`还没登录 ${agent.name}：点右上角 ⚙ 登录`);
      el('chat-engine').textContent = agent.name;
    } catch (e) {
      booted = null;
      err(String((e as Error).message || e));
    }
  }

  setTitle(null);
  show('log');
  updateComposer();
  booted = boot();

  return {
    addFiles,
    /** text to ask about (the quick menu's 'ask about the clipboard'): put it in the input, ready to send */
    draft(text: string, go = false) {
      input.value = text;
      input.dispatchEvent(new Event('input'));
      input.focus();
      input.setSelectionRange(0, 0);
      // from the help panel's command bar ("ask her"): send it straight away
      if (go) void (booted ?? Promise.resolve()).then(() => send());
    },
    /** the window was just hidden: the pill takes over if the AI is still at it (or just finished) */
    hidden() {
      if (pill) host.peek(...pill);
    },
    /** the window was just shown */
    shown(focus: boolean) {
      lastActive = Date.now();
      if (focus) input.focus();
      if (!booted) booted = boot();
    },
  };
}
