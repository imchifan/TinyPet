// 手帐 (user, 2026-12-15): every day writes itself a page — how much was typed, how long you were there, what happened to her. Only counts and times: never
// which keys, which apps or which pages. The pet window records (src/main.ts), the phone shows it (src/diary-page.ts); on disk it is one file in
// ~/Library/Application Support/com.tinypet.app (src-tauri/src/diary.rs), so it survives a new build. A day ends at 4 in the morning: 2:13 is still "last night".

/** things that are simply counted */
export const THINGS = ['pats', 'pokes', 'drags', 'dizzy', 'bumps', 'faints', 'peeks', 'tired', 'naps', 'shots', 'memes'] as const;
export type Thing = (typeof THINGS)[number];
export type Day = {
  keys: number;
  clicks: number;
  /** most keys within one second */
  best: number;
  /** minutes since that day's 0:00 (over 1440 = after midnight); −1 = nothing yet */
  first: number;
  last: number;
  /** minutes in which something was typed or clicked */
  mins: number;
  /** keys per hour, from 4:00 on */
  hours: number[];
  /** the user's own line */
  note?: string;
} & Partial<Record<Thing, number>>;
export type Diary = { v: 1; days: Record<string, Day> };

const CUT = 4; // o'clock
const pad = (n: number) => String(n).padStart(2, '0');
export const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** the page a moment belongs to */
export const pageOf = (d = new Date()) => keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getHours() < CUT ? 1 : 0)));
export const dateOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const emptyDay = (): Day => ({ keys: 0, clicks: 0, best: 0, first: -1, last: -1, mins: 0, hours: Array(24).fill(0) });
const num = (v: unknown, max = 1e9) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0);

/** whatever is in the file → a diary; what doesn't fit is left out */
export function readDiary(text: string): Diary {
  const out: Diary = { v: 1, days: {} };
  if (!text.trim()) return out;
  const raw = JSON.parse(text);
  for (const [k, v] of Object.entries((raw?.days ?? {}) as Record<string, Record<string, unknown>>)) {
    if (!/^\d{4}-\d\d-\d\d$/.test(k) || !v || typeof v !== 'object') continue;
    const d = emptyDay();
    d.keys = num(v.keys);
    d.clicks = num(v.clicks);
    d.best = num(v.best, 60);
    d.mins = num(v.mins, 1440);
    d.first = typeof v.first === 'number' && v.first >= 0 ? num(v.first, 1680) : -1;
    d.last = typeof v.last === 'number' && v.last >= 0 ? num(v.last, 1680) : -1;
    if (Array.isArray(v.hours)) d.hours = d.hours.map((_, i) => num((v.hours as unknown[])[i]));
    for (const t of THINGS) if (num(v[t])) d[t] = num(v[t]);
    if (typeof v.note === 'string' && v.note.trim()) d.note = v.note.slice(0, 80);
    out.days[k] = d;
  }
  return out;
}

/** one day onto another (what was counted before the file had been read) */
function add(a: Day, b: Day) {
  a.keys += b.keys;
  a.clicks += b.clicks;
  a.best = Math.max(a.best, b.best);
  a.mins += b.mins;
  if (b.first >= 0) a.first = a.first < 0 ? b.first : Math.min(a.first, b.first);
  a.last = Math.max(a.last, b.last);
  a.hours = a.hours.map((h, i) => h + b.hours[i]);
  for (const t of THINGS) if (b[t]) a[t] = (a[t] ?? 0) + b[t]!;
}

export function createRecorder(o: { on(): boolean; load(): Promise<string>; save(json: string): Promise<unknown>; now?: () => Date }) {
  const now = o.now ?? (() => new Date());
  let book: Diary = { v: 1, days: {} }, ready = false, dirty = false;
  let sec = -1, inSec = 0, minute = -1;
  const today = () => (book.days[pageOf(now())] ??= emptyDay());
  /** something was typed or clicked just now */
  function here(): Day {
    const t = now(), d = today(), m = Math.floor(t.getTime() / 60_000);
    if (m !== minute) {
      minute = m;
      const at = t.getHours() * 60 + t.getMinutes() + (t.getHours() < CUT ? 1440 : 0);
      if (d.first < 0) d.first = at;
      d.last = Math.max(d.last, at);
      d.mins++;
    }
    dirty = true;
    return d;
  }
  async function flush() {
    if (!ready || !dirty) return;
    dirty = false;
    try {
      await o.save(JSON.stringify(book));
    } catch (e) {
      dirty = true;
      console.warn('diary', e);
    }
  }
  return {
    async open() {
      const text = await o.load(); // (throws: nothing is ever written over a file that could not be read)
      const disk = readDiary(text);
      for (const [k, d] of Object.entries(book.days)) add((disk.days[k] ??= emptyDay()), d);
      book = disk;
      ready = true;
    },
    key() {
      if (!o.on()) return;
      const d = here(), t = now(), s = Math.floor(t.getTime() / 1000);
      d.keys++;
      d.hours[(t.getHours() + 24 - CUT) % 24]++;
      inSec = s === sec ? inSec + 1 : 1;
      sec = s;
      if (inSec > d.best) d.best = inSec;
    },
    click() {
      if (o.on()) here().clicks++;
    },
    count(what: Thing, n = 1) {
      if (!o.on() || n <= 0) return;
      const d = today();
      d[what] = (d[what] ?? 0) + n;
      dirty = true;
    },
    note(key: string, text: string) {
      if (!/^\d{4}-\d\d-\d\d$/.test(key)) return;
      const d = (book.days[key] ??= emptyDay()), t = text.trim().slice(0, 80);
      if (t) d.note = t;
      else delete d.note;
      dirty = true;
    },
    /** one page, or all of them */
    tear(key?: string) {
      if (key) delete book.days[key];
      else book.days = {};
      minute = sec = -1;
      dirty = true;
    },
    flush,
    text: () => JSON.stringify(book),
    ready: () => ready,
  };
}

// ---------------------------------------------------------------- words
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
export const dayTitle = (key: string) => {
  const d = dateOf(key);
  return { date: `${d.getMonth() + 1}月${d.getDate()}日`, week: '星期' + WEEK[d.getDay()] };
};
export function clock(m: number): string {
  const h = Math.floor(m / 60) % 24, t = `${h}:${pad(m % 60)}`;
  return (h < CUT ? '凌晨 ' : h < 6 ? '清晨 ' : h < 12 ? '早上 ' : h < 13 ? '中午 ' : h < 18 ? '下午 ' : '晚上 ') + t;
}
export const span = (m: number) => (m < 60 ? `${m} 分钟` : `${Math.floor(m / 60)} 小时${m % 60 ? ` ${m % 60} 分` : ''}`);
export const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');

/** pages with something on them, oldest first */
export const written = (b: Diary) => Object.keys(b.days).filter((k) => hasLife(b.days[k])).sort();
export const hasLife = (d?: Day) => !!d && (d.keys > 0 || d.clicks > 0 || !!d.note || THINGS.some((t) => d[t]));
/** 在一起的第 n 天, from the first page on */
export function dayNo(b: Diary, key: string): number {
  const first = written(b)[0] ?? key;
  return Math.max(1, Math.round((dateOf(key).getTime() - dateOf(first).getTime()) / 86_400_000) + 1);
}

