// 倒数日 (user, 2026-12-15: 加一个倒计时的功能，类似于days matter那样，用户可以自己编辑正倒计时/反倒计时，倒计时的背景什么的): how many days until a day, or
// since it. Whole days by the calendar, never by 24 hours. Kept in days.json beside the diary (src-tauri/src/diary.rs). No page here: src/days-page.ts.
export type Repeat = 'none' | 'week' | 'month' | 'year';
export type Event = {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  repeat: Repeat;
  /** one of BACKS, or a picture of the user's own (a data address, made small) */
  back: string;
  /** shown big, and on the home page */
  top?: boolean;
  /** the one that is there from the beginning: the first day of next year, whichever year it is (user: 默认置顶一个当前+1年还有X天，可以手动删掉) */
  next?: boolean;
};
/** seeded: that one has been put in once; deleted, it stays away */
export type Days = { v: 1; list: Event[]; seeded?: boolean };
export const REPEATS: [Repeat, string][] = [['none', '不重复'], ['week', '每周'], ['month', '每月'], ['year', '每年']];
/** name, background, is the writing white? */
export const BACKS: [id: string, name: string, css: string, white: boolean][] = [
  // (a few soft lights of neighbouring colours over a slanted ground; the left, where the words are, stays the calm part — user: 要带点渐变，审美好一点)
  ['lilac', '紫', 'radial-gradient(75% 110% at 100% 0%, #f3b6ea 0%, rgba(243, 182, 234, 0) 70%), radial-gradient(70% 120% at 78% 110%, #8fb4ff 0%, rgba(143, 180, 255, 0) 72%), linear-gradient(115deg, #7c6ae0 0%, #9a83ee 55%, #b79cf5 100%)', true],
  ['red', '红', 'radial-gradient(75% 115% at 100% 0%, #ffc48f 0%, rgba(255, 196, 143, 0) 70%), radial-gradient(65% 115% at 80% 112%, #c95aa5 0%, rgba(201, 90, 165, 0) 72%), linear-gradient(115deg, #d9415f 0%, #ee6570 55%, #fb8f7d 100%)', true],
  ['pink', '粉', 'radial-gradient(75% 115% at 100% 0%, #ffe3c2 0%, rgba(255, 227, 194, 0) 70%), radial-gradient(70% 120% at 82% 112%, #d9c0ff 0%, rgba(217, 192, 255, 0) 72%), linear-gradient(115deg, #ffd3e2 0%, #ffb9d2 60%, #ffc6cf 100%)', false],
  ['white', '白', 'radial-gradient(65% 110% at 100% 0%, #ffe3f0 0%, rgba(255, 227, 240, 0) 72%), radial-gradient(70% 120% at 74% 115%, #d6e6ff 0%, rgba(214, 230, 255, 0) 72%), radial-gradient(50% 90% at 45% 0%, #ece4ff 0%, rgba(236, 228, 255, 0) 75%), linear-gradient(115deg, #ffffff 0%, #fbf9ff 100%)', false],
];
/** the ones there were for an evening (user: 背景换成五个，紫，红，粉，白，和上传) */
const OLD: Record<string, string> = { gniang: 'white', dusk: 'red', sakura: 'pink', peach: 'pink' };

const two = (n: number) => String(n).padStart(2, '0');
export const keyOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const parts = (k: string) => k.split('-').map(Number) as [number, number, number];
export const isDate = (k: unknown): k is string => {
  if (typeof k !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(k)) return false;
  const [y, m, d] = parts(k), t = new Date(Date.UTC(y, m - 1, d));
  return y > 0 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
const num = (k: string) => Date.UTC(...((([y, m, d]) => [y, m - 1, d]) as (p: number[]) => [number, number, number])(parts(k))) / 86_400_000;
/** days from a to b */
export const between = (a: string, b: string) => Math.round(num(b) - num(a));
const ofNum = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);
/** that day of that month, or the month's last one (31 → 30, 29 Feb → 28) */
const inMonth = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m, 1)), last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${String(t.getUTCFullYear()).padStart(4, '0')}-${two(t.getUTCMonth() + 1)}-${two(Math.min(d, last))}`;
};
/** the day that is counted to: for one that comes again, the next time from today on */
export function nextOf(e: Pick<Event, 'date' | 'repeat'>, today: string): string {
  if (e.repeat === 'none' || e.date >= today) return e.date;
  if (e.repeat === 'week') return ofNum(num(today) + ((((num(e.date) - num(today)) % 7) + 7) % 7));
  const [ty, tm] = parts(today), [, m, d] = parts(e.date);
  if (e.repeat === 'month') {
    const a = inMonth(ty, tm - 1, d);
    return a >= today ? a : inMonth(ty, tm, d);
  }
  const a = inMonth(ty, m - 1, d);
  return a >= today ? a : inMonth(ty + 1, m - 1, d);
}
export type Count = { n: number; /** the day itself */ day: string; state: 'ahead' | 'today' | 'past' };
export function count(e: Event, today = keyOf(new Date())): Count {
  const day = nextOf(e, today), n = between(today, day);
  return { n: Math.abs(n), day, state: n > 0 ? 'ahead' : n ? 'past' : 'today' };
}
/** what stands after the name: 考研 还有 12 天, 在一起 已经 40 天. The day alone decides which (user, 2026-12-16: 以用户输入的日期为准; no 距离 before it, no 过去) */
export const after = (state: Count['state']) => ({ ahead: '还有', today: '就是今天', past: '已经' })[state];
/** 412 days → 1 年 1 个月 17 天 (nothing for less than a month) */
export function long(e: Event, today = keyOf(new Date())): string {
  const c = count(e, today), [a, b] = c.state === 'past' ? [c.day, today] : [today, c.day];
  let [y, m, d] = parts(b).map((v, i) => v - parts(a)[i]);
  if (d < 0) (m--, (d = between(inMonth(parts(b)[0], parts(b)[1] - 2, parts(a)[2]), b)));
  if (m < 0) (y--, (m += 12));
  return y || m ? [y && `${y} 年`, m && `${m} 个月`, d && `${d} 天`].filter(Boolean).join(' ') : '';
}
export type Mark = { name: string; day: string; /** days from today, < 0 = gone by */ n: number };
/** the days worth keeping of something that began on `date` (user: 100天，200天，300天，一周年，400，500，600，700，二周年，800，900，1000天，三周年，四周年…):
 *  every hundred days up to a thousand, and every year up to the hundredth (user: 只要用户拉就显示，直到100周年). */
export function marks(date: string, today = keyOf(new Date())): Mark[] {
  const [y, m, d] = parts(date), l: Mark[] = [];
  const put = (name: string, day: string) => l.push({ name, day, n: between(today, day) });
  for (let i = 100; i <= 1000; i += 100) put(`${i} 天`, ofNum(num(date) + i));
  for (let i = 1; i <= 100; i++) put(`${i}周年`, inMonth(y + i, m - 1, d));
  return l.sort((a, b) => a.n - b.n);
}
/** YYYY-MM-DD out of what is in the field: only the digits count, the dashes come by themselves (user: 固定为YYYY-MM-DD的，其中-不需要用户输入) */
export function maskDay(text: string): string {
  const d = text.normalize('NFKC').replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 4), d.slice(4, 6), d.slice(6)].filter(Boolean).join('-');
}
/** one that is pasted may be written otherwise: 2027年1月1日 */
export function pastedDay(text: string): string {
  const m = /^\D*(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D*$/.exec(text.normalize('NFKC'));
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : maskDay(text);
}
export const dateText = (k: string) => {
  const [y, m, d] = parts(k);
  return `${y}年${m}月${d}日 星期${'日一二三四五六'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}`;
};

export function readDays(text: string): Days {
  let v: unknown = null;
  try {
    v = text ? JSON.parse(text) : null;
  } catch {
    /* none */
  }
  const l = (v as Days | null)?.list;
  const list = (Array.isArray(l) ? l : []).filter((e) => e && isDate(e.date) && typeof e.title === 'string').map((e): Event => ({
    id: String(e.id || newId()), title: e.title.slice(0, 30), date: e.date,
    repeat: REPEATS.some(([r]) => r === e.repeat) ? e.repeat : 'none',
    back: BACKS.some(([b]) => b === e.back) || (typeof e.back === 'string' && e.back.startsWith('data:image/')) ? e.back : OLD[e.back] ?? 'lilac',
    ...(e.top ? { top: true } : {}),
    ...(e.next ? { next: true } : {}),
  }));
  return { v: 1, list, ...((v as Days | null)?.seeded ? { seeded: true } : {}) };
}
const nextYear = (today: string) => ({ title: 'New Year', date: `${parts(today)[0] + 1}-01-01` });
/** put in the one that is there from the beginning, on top unless something else is */
export function seed(d: Days, today = keyOf(new Date())): Days {
  if (d.seeded) return d;
  const e: Event = { id: 'next-year', ...nextYear(today), repeat: 'none', back: 'lilac', next: true, ...(d.list.some((x) => x.top) ? {} : { top: true }) };
  return { ...d, seeded: true, list: [...d.list, e] };
}
/** …and let it go on with the years */
export const rolled = (l: Event[], today = keyOf(new Date())): Event[] => l.map((e) => (e.next ? { ...e, ...nextYear(today) } : e));
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/** the one on top first, then today's and the nearest ahead, then the ones gone by */
export function sorted(l: Event[], today = keyOf(new Date())): Event[] {
  const rank = (e: Event, c: Count) => (e.top ? 0 : c.state !== 'past' ? 1 : 2);
  return l.map((e) => ({ e, c: count(e, today) })).sort((a, b) => rank(a.e, a.c) - rank(b.e, b.c) || a.c.n - b.c.n || a.e.title.localeCompare(b.e.title)).map((x) => x.e);
}
