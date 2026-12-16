// The status pill's words: what the AI is doing, as "icon Who · what", plus a tone that picks its colour (src/pill.css).
// Used by the chat box (the pill above G娘 while the box is hidden) and by the 表情 / 动作 window's demo.
import type { Activity } from './types';

export type PillTone = 'think' | 'read' | 'run' | 'edit' | 'web' | 'talk' | 'ask' | 'done' | 'fail' | 'stop';
export type Pill = [text: string, tone: PillTone];

export const WHO = 'Codex';
export const shortText = (s: string, n = 34) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
};
const base = (p: string) => p.split('/').filter(Boolean).slice(-2).join('/');

export function pillOf(a: Activity, who = WHO): Pill | null {
  const t = a.target ? shortText(a.kind === 'run' || a.kind === 'tool' || a.kind === 'web' || a.kind === 'search' ? a.target : base(a.target)) : '';
  switch (a.kind) {
    case 'think': return [`🧠 ${who} · 正在思考`, 'think'];
    case 'read': return [`📄 ${who} · 正在看 ${t || '文件'}`, 'read'];
    case 'list': return [`📂 ${who} · 正在翻 ${t || '文件夹'}`, 'read'];
    case 'search': return [`🔍 ${who} · 正在找 ${t || '东西'}`, 'read'];
    case 'web': return [`🌐 ${who} · 正在查 ${t || '资料'}`, 'web'];
    case 'edit': return [`✏️ ${who} · 正在改 ${t || '文件'}`, 'edit'];
    case 'run': return [`💻 ${who} · 正在跑 ${t || '命令'}`, 'run'];
    case 'tool': return [`🧩 ${who} · 正在用 ${t || '工具'}`, 'run'];
    case 'ask': return [`✋ ${who} · 等你批准`, 'ask'];
    case 'done': return [`✅ ${who} · 好了，打开聊天框看看`, 'done'];
    case 'fail': return [`❌ ${who} · 出错了`, 'fail'];
    case 'stop': return [`⏹ ${who} · 停下了`, 'stop'];
  }
}
export const pillTalk = (line: string, who = WHO): Pill => [`💬 ${who} · ${shortText(line, 40)}`, 'talk'];
export const pillAsk = (title: string, who = WHO): Pill => [`✋ ${who} · 等你批准：${shortText(title, 22)}`, 'ask'];
export const pillFail = (error: string, who = WHO): Pill => [`❌ ${who} · ${shortText(error, 30)}`, 'fail'];

/** fill a pill element: the agent's name in the dark ink, the rest in the tone's colour */
export function renderPill(el: HTMLElement, [text, tone]: Pill) {
  const m = /^(\S+\s+)?([^·]+?)\s·\s(.*)$/.exec(text);
  const wasOn = el.classList.contains('on');
  el.className = 'tp-pill ' + tone + (wasOn ? ' on' : ''); // an update just recolours; only the first one fades in
  el.replaceChildren();
  if (m) {
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = m[2];
    el.append(m[1] || '', who, ' · ' + m[3]);
  } else el.textContent = text;
  if (!wasOn) setTimeout(() => el.classList.add('on'), 16);
}
export function hidePill(el: HTMLElement) {
  el.classList.remove('on');
}

/** a stack of at most `max` pills in `box` (a column anchored at the bottom, over her head): a new pill goes in at the
 *  bottom and pushes the older ones up (they slide, and fade a little with age); the oldest beyond `max` floats off.
 *  `replace` updates the newest pill in place (its streaming commentary). The same text twice in a row is ignored. */
export function pushPill(box: HTMLElement, p: Pill, replace = false, max = 3) {
  const live = () => [...box.children].filter((c) => !c.classList.contains('gone')) as HTMLElement[];
  const last = live().pop();
  if (last && (last.dataset.text === p[0] || (replace && last.classList.contains(p[1])))) {
    renderPill(last, p);
    last.dataset.text = p[0];
    return;
  }
  const before = new Map(live().map((c) => [c, c.getBoundingClientRect().top] as const));
  const el = document.createElement('div');
  el.dataset.text = p[0];
  box.append(el);
  renderPill(el, p);
  const all = live();
  while (all.length > max) {
    const old = all.shift()!;
    old.classList.add('gone');
    setTimeout(() => old.remove(), 260);
  }
  all.forEach((c, i) => c.style.setProperty('--age', String(all.length - 1 - i)));
  // slide the older ones up from where they were
  for (const [c, top] of before) {
    const d = top - c.getBoundingClientRect().top;
    if (d && c.animate) c.animate([{ translate: `0 ${d}px` }, { translate: '0 0' }], { duration: 220, easing: 'ease-out' });
  }
}
export function clearPills(box: HTMLElement) {
  box.replaceChildren();
}
