// The global shortcuts, as the user sets them in 设置 (src/setup.ts). A shortcut is kept as 'Alt+Shift+KeyK' (what
// the Rust side parses: src-tauri/src/shortcuts.rs), '' = none. 'ArrowUp+Click' = the left mouse button while that key is held (user), '…+RClick' the right one; several
// that all work are separated by a space. One modifier + click ('Shift+Click') counts only ON HER, since every app uses those clicks itself (⇧ selects; while she is hidden, the one for 安静 / 回来 counts anywhere);
// anything else + click counts anywhere on the screen.
import type { Prefs } from './prefs';

export type ShortcutKey = 'keyPhone' | 'keyHide';
const MODS: [string, string, (e: KeyboardEvent) => boolean][] = [
  ['Ctrl', '⌃', (e) => e.ctrlKey],
  ['Alt', '⌥', (e) => e.altKey],
  ['Shift', '⇧', (e) => e.shiftKey],
  ['Cmd', '⌘', (e) => e.metaKey],
];
const KEYS: Record<string, string> = {
  Space: '空格', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`', Enter: '↵',
};
const isKey = (code: string) => /^(Key[A-Z]|Digit[0-9]|F([1-9]|1[0-9]))$/.test(code) || code in KEYS;
const ok1 = (s: string) => /^((Ctrl|Alt|Shift|Cmd)\+)*\w+$/.test(s) && (isClick(s.split('+').pop()!) ? s.split('+').slice(0, -1).every((p) => isMod(p) || isKey(p)) : isKey(s.split('+').pop()!));
const isClick = (p: string) => p === 'Click' || p === 'RClick';
const isMod = (p: string) => MODS.some(([m]) => m === p);
export const VALID = (s: unknown): s is string => typeof s === 'string' && (s === '' || s.split(' ').every((a) => ok1(a) || /^((Ctrl|Alt|Shift|Cmd)\+)*\w+\+R?Click$/.test(a)));

const sign = (parts: string[]) => MODS.filter(([m]) => parts.includes(m)).map(([, g]) => g).join('') + parts.filter((p) => !isMod(p)).map((k) => KEYS[k] ?? k.replace(/^(Key|Digit)/, '')).join('');
const onHer = (a: string[]) => a.length === 2 && isMod(a[0]) && isClick(a[1]);
/** 'Alt+Shift+KeyK' → ⌥⇧K, 'Shift+Click' → ⇧ + 点她, 'ArrowUp+Click' → ↑ + 左键 */
export const keyLabel = (s: string) =>
  s.split(' ').filter(Boolean).map((a) => a.split('+')).map((a) => (!isClick(a[a.length - 1]) ? sign(a) : sign(a.slice(0, -1)) + ' + ' + (a[a.length - 1] === 'RClick' ? '右键' : onHer(a) ? '' : '左键') + (onHer(a) ? '点她' : ''))).join(' / ');
/** a key + click counts anywhere on the screen, in words */
export const clickNote = (s: string) => {
  const any = s.split(' ').map((a) => a.split('+')).filter((a) => isClick(a[a.length - 1]) && !onHer(a)).map((a) => sign(a.slice(0, -1)));
  return any.length ? `按住 ${any.join('、')}，点哪里都行` : '';
};
/** a click on her (the right button: 'RClick') with one modifier held: is it this shortcut? */
export const clickOnHer = (s: string, click: 'Click' | 'RClick', e: { altKey: boolean; shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }) => {
  const m = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Cmd'].filter(Boolean);
  return m.length === 1 && s.split(' ').includes(m[0] + '+' + click);
};
// a global shortcut takes the keys away from every app, so the ones macOS and most apps live on are refused
const TAKEN = new Set(['Shift+Cmd+KeyZ', 'Shift+Cmd+Digit3', 'Shift+Cmd+Digit4', 'Shift+Cmd+Digit5', 'Ctrl+Cmd+KeyQ', 'Ctrl+Cmd+KeyF', 'Ctrl+Cmd+Space', 'Alt+Cmd+Space', 'Shift+Cmd+KeyT', 'Shift+Cmd+KeyN', 'Shift+Cmd+KeyV', 'Shift+Cmd+KeyS', 'Alt+Cmd+KeyV', 'Alt+Cmd+KeyD', 'Alt+Cmd+KeyH', 'Alt+Cmd+KeyW']);
export type Held = { mods: string[]; key: string | null };
export const modsOf = (e: KeyboardEvent | PointerEvent) => MODS.filter(([, , on]) => on(e as KeyboardEvent)).map(([m]) => m);
export const isModKey = (code: string) => /^(Alt|Shift|Control|Meta|CapsLock|Fn)/.test(code) || !code;
export const heldLabel = (h: Held) => sign([...h.mods, ...(h.key ? [h.key] : [])]);
/** what was held, with or without a click: a shortcut, or why it can't be one */
export function recorded(h: Held, click: 'Click' | 'RClick' | null): { key: string } | { why: string } {
  const { mods, key } = h;
  if (key && !isKey(key)) return { why: '这个键不能用，换一个' };
  if (click) {
    if (!key && !mods.length) return { why: '先按住一个键，再点鼠标' };
    if (!key && mods.length === 1 && mods[0] === 'Ctrl' && click === 'Click') return { why: '⌃ + 左键就是右键，换一个' };
    return { key: [...mods, ...(key ? [key] : []), click].join('+') };
  }
  if (!key) return { why: '再加一个字母，或者按住它点一下鼠标' };
  const s = [...mods, key].join('+'), arrow = key.startsWith('Arrow');
  if (!/^F\d/.test(key) && mods.length < (arrow ? 3 : 2)) return { why: `只按 ${heldLabel(h)} 会影响别的软件；可以按住它再点鼠标，或加上 ⌥⇧` };
  if (TAKEN.has(s)) return { why: keyLabel(s) + ' 是系统常用的，换一组' };
  return { key: s };
}

/** how the phone is opened, for the menus */
export const openHint = (p: Prefs) => keyLabel(p.keyPhone);
/** tell the app; it answers with an error when a shortcut can't be had (and keeps the old ones) */
export const sendShortcuts = (invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>, p: Prefs) => invoke('shortcuts_set', { phone: p.keyPhone, hide: p.keyHide, hint: openHint(p) });
