// Reminders and focus timers, shared by the help panel (adds / cancels / shows them) and the pet window (rings them).
// Kept in localStorage, so they survive a restart and every window sees changes through `storage` events.

export interface Timer {
  id: string;
  /** what to remind of ("喝水"), or the focus session's name */
  label: string;
  /** when it rings, ms since epoch */
  at: number;
  /** how long it was set for, minutes (for the text) */
  mins: number;
  /** 'focus': a Pomodoro (when it ends, a 5-minute break is offered); 'remind': a plain reminder */
  kind: 'focus' | 'remind' | 'break';
}

export const TIMERS_KEY = 'tinypet-timers';

export function loadTimers(): Timer[] {
  try {
    const v = JSON.parse(localStorage.getItem(TIMERS_KEY) || '[]');
    return Array.isArray(v) ? v.filter((t) => t && typeof t.at === 'number' && typeof t.id === 'string') : [];
  } catch {
    return [];
  }
}
function save(list: Timer[]) {
  try {
    localStorage.setItem(TIMERS_KEY, JSON.stringify(list));
  } catch {
    /* storage blocked */
  }
}
export function addTimer(label: string, mins: number, kind: Timer['kind'] = 'remind'): Timer {
  const t: Timer = { id: Math.random().toString(36).slice(2, 9), label: label.trim() || (kind === 'focus' ? '专注' : '时间到'), at: Date.now() + mins * 60_000, mins, kind };
  save([...loadTimers(), t].sort((a, b) => a.at - b.at));
  return t;
}
export function removeTimer(id: string) {
  save(loadTimers().filter((t) => t.id !== id));
}

/** "10分钟后提醒我喝水", "半小时后开会", "番茄钟", "提醒我 1.5 小时后 下班" → a timer (or null) */
export function parseTimer(text: string): { label: string; mins: number; kind: Timer['kind'] } | null {
  const s = text.trim();
  if (/^(番茄|专注|pomodoro)/i.test(s)) {
    const m = s.match(/(\d+(?:\.\d+)?)/);
    return { label: s.replace(/^(番茄钟?|专注|pomodoro)/i, '').replace(/\d+(?:\.\d+)?\s*(分钟|分|min|m)?/i, '').trim() || '专注', mins: m ? +m[1] : 25, kind: 'focus' };
  }
  const half = /半(个)?小时/.test(s);
  const m = s.match(/(\d+(?:\.\d+)?)\s*(秒钟?|s(?:ec)?|分钟|分|min|m(?![a-z])|个?小时|h(?:our)?s?)/i);
  if (!m && !half) return null;
  // only when it reads like a reminder: a time phrase plus 后 / 提醒 / 叫我 / 倒计时 / 定时, or just "10分钟"
  const timeOnly = s.replace(m ? m[0] : '半小时', '').replace(/[个之以]?后|提醒我?|叫我|倒计时|定时|计时/g, '').trim() === '';
  if (!timeOnly && !/后|提醒|叫我|倒计时|定时|计时/.test(s)) return null;
  let mins = half ? 30 : +m![1];
  if (m) {
    const u = m[2].toLowerCase();
    if (/^(秒|s)/.test(u)) mins = mins / 60;
    else if (/小时|h/.test(u)) mins = mins * 60;
  }
  if (!(mins > 0) || mins > 24 * 60) return null;
  const label = s
    .replace(m ? m[0] : /半(个)?小时/, '\u0000') // where the time was
    .replace(/\u0000\s*[个之以]?后/, '')
    .replace(/\u0000/, '')
    .replace(/(提醒我?|叫我|倒计时|定时|计时|一下|记得)/g, '')
    .replace(/^[，,。\s]+|[，,。\s]+$/g, '')
    .trim();
  return { label: label || '时间到', mins, kind: 'remind' };
}

/** "25:00" / "1:05:00" left */
export function leftText(at: number, now = Date.now()) {
  const s = Math.max(0, Math.round((at - now) / 1000)),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    sec = s % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(sec).padStart(2, '0')}`;
}
