// 手帐 as a page of the phone: one sheet of dotted paper per day, the way she would have kept it — her two lines, the day's numbers, its hours, a little drawing
// for everything that happened, and a line of your own. ‹ › turn the pages, the calendar shows the month. The pet window keeps the book (src/main.ts).
import { clock, dateOf, dayNo, dayTitle, emptyDay, hasLife, keyOf, pageOf, readDiary, span, thousands, written, type Day, type Diary, type Thing } from './diary';
import { icon } from './icons';

// small drawings, in her ink (40 × 40)
const INK = 'stroke="#5f5890" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const DOODLE: Record<Thing, string> = {
  faints: `<path d="M9 17c0-8 5-12 11-12s11 4 11 12c0 6-3 10-9 12-4 1.5-6 2-9 6 0-5-4-9-4-18z" fill="#fff" ${INK}/><path d="M14 16l4 4m0-4l-4 4M23 16l4 4m0-4l-4 4" fill="none" ${INK}/><ellipse cx="20" cy="3" rx="6" ry="2" fill="none" stroke="#e5b64c" stroke-width="2"/>`,
  bumps: `<path d="M7 29c-1-12 6-19 13-19s14 7 13 19c-7 4-19 4-26 0z" fill="#ffd3d0" ${INK}/><path d="M20 10v7M15 11.500l-2 5M25 11.500l2 5" fill="none" ${INK}/><path d="M20 2v4M9 5l2 3M31 5l-2 3" fill="none" stroke="#f0708a" stroke-width="2" stroke-linecap="round"/>`,
  dizzy: `<circle cx="20" cy="21" r="13" fill="#f3f0ff" ${INK}/><path d="M20 21c0-2 3-2 3 .5s-5 4-7 .5 2-8 7-7 7 8 3 11-12 2-13-5" fill="none" ${INK}/><path d="M31 5l1 3 3 .5-2.5 2 .8 3-2.8-1.6" fill="#ffe08a" stroke="#d9a93a" stroke-width="1.5" stroke-linejoin="round"/>`,
  tired: `<path d="M20 5c5 7 9 11.5 9 17a9 9 0 0 1-18 0c0-5.5 4-10 9-17z" fill="#bfe1ff" ${INK}/><path d="M15.5 22c.5 3 2 4.5 4.5 5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M33 22c2 2.5 3 4 3 6a3 3 0 0 1-6 0c0-2 1-3.5 3-6z" fill="#dcefff" ${INK}/>`,
  pats: `<path d="M20 33C8 25 5 19 6 13.5 7.5 7 16 6 20 13c4-7 12.5-6 14 .5C35 19 32 25 20 33z" fill="#ffc6d6" ${INK}/><path d="M12 13c.5-1.5 2-2.5 3.5-2" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`,
  pokes: `<circle cx="20" cy="20" r="14" fill="#fff3ee" ${INK}/><path d="M13 17.500v2M27 17.500v2" fill="none" ${INK}/><path d="M17.5 25.500c1.5 1 3.5 1 5 0" fill="none" ${INK}/><path d="M9.5 24.500l2-3M12.5 25l2-3M25.5 25l2-3M28.5 24.500l2-3" fill="none" stroke="#f08ba6" stroke-width="1.8" stroke-linecap="round"/>`,
  peeks: `<path d="M9 4v32" fill="none" ${INK}/><path d="M9 10c11-2 19 4 19 11s-8 12-19 10z" fill="#fff" ${INK}/><path d="M18 17v3M17 25c1.5.8 3 .5 4-.5" fill="none" ${INK}/><path d="M9 14.500h5M9 27.500h5" fill="none" stroke="#f4b9a7" stroke-width="5" stroke-linecap="round"/>`,
  drags: `<path d="M14 21v-8a2.5 2.5 0 0 1 5 0v6-9a2.5 2.5 0 0 1 5 0v9-6a2.5 2.5 0 0 1 5 0v11c0 6-3.5 10-9 10-4.5 0-6.5-2-8.5-6l-3.5-6c-1-2 1.5-4 3.5-2z" fill="#fdeee6" ${INK}/><path d="M4 12h5M4 12l2.5-2.500M4 12l2.5 2.500M36 12h-3" fill="none" stroke="#a594f9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  naps: `<path d="M27 24A11 11 0 1 1 17 8a9 9 0 0 0 10 16z" fill="#fff2c4" ${INK}/><path d="M25 6h6l-6 7h6M32 16h4l-4 5h4" fill="none" stroke="#8f83d6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  shots: `<rect x="5" y="13" width="30" height="20" rx="3" fill="#ddd5fb" ${INK}/><path d="M15 13V9.500A1.5 1.5 0 0 1 16.5 8h7A1.5 1.5 0 0 1 25 9.500V13M12 13v20M28 13v20" fill="none" ${INK}/>`,
  memes: `<rect x="6" y="6" width="28" height="28" rx="5" fill="#fff6d8" ${INK} transform="rotate(-6 20 20)"/><path d="M13 16c1-1.5 3-1.5 4 0M23 15c1-1.5 3-1.5 4 0" fill="none" ${INK}/><path d="M13 22c3 7 12 6 14-1z" fill="#f7a3ad" ${INK}/>`,
};
/** what happened, and what it is counted in */
const SAYS: Record<Thing, [string, string]> = {
  faints: ['撞断气', '次'], bumps: ['撞到边', '次'], dizzy: ['被晃晕', '次'], tired: ['打字累趴', '次'], pats: ['摸头', '次'], pokes: ['戳身子', '次'],
  peeks: ['贴边偷看', '次'], drags: ['被拖走', '次'], naps: ['睡着', '次'], shots: ['清走截图', '张'], memes: ['发表情', '个'],
};
const ORDER: Thing[] = ['faints', 'tired', 'dizzy', 'bumps', 'shots', 'memes', 'pats', 'peeks', 'pokes', 'drags', 'naps'];

/** made-up pages for the browser preview */
export function sampleDiary(): Diary {
  const b: Diary = { v: 1, days: {} }, now = new Date();
  for (let i = 0; i < 40; i++) {
    const r = (n: number) => ((i * 7919 + n * 104729) % 997) / 997;
    if (i && r(1) < 0.16) continue;
    const d = emptyDay(), busy = i ? r(2) : 0.75;
    d.hours = d.hours.map((_, h) => (h < 4 || h > 21 ? 0 : Math.round(busy * 1500 * Math.max(0, Math.sin(((h - 3) / 19) * Math.PI)) * (0.4 + r(h + 5)))));
    if (!i) d.hours[22] = 260;
    d.keys = d.hours.reduce((a, x) => a + x, 0);
    d.clicks = Math.round(d.keys / 6);
    d.best = 5 + Math.round(r(3) * 6);
    d.first = 480 + Math.round(r(4) * 120);
    d.last = i ? 1200 + Math.round(r(6) * 260) : 1573;
    d.mins = Math.round(d.keys / 38);
    d.pats = Math.round(r(8) * 9);
    if (!i) Object.assign(d, { faints: 1, bumps: 3, shots: 64, tired: 2, dizzy: 2, memes: 4, peeks: 1 });
    else if (r(9) > 0.6) d.dizzy = 1;
    if (i === 3) d.note = '第一次把方案改到自己满意';
    b.days[pageOf(new Date(now.getTime() - i * 86_400_000))] = d;
  }
  return b;
}

/** tokens the Codex account has used, by day (its own days: UTC) */
export type Tokens = { total: number | null; days: [string, number][] };
const KEPT = 'tinypet-codex-usage';
/** 4733 → 4,733 · 47333 → 4.7 万 · 11454011 → 1,145 万 · 1.6e8 → 1.6 亿 */
export const many = (n: number) => (n < 1e4 ? thousands(Math.round(n)) : n < 1e6 ? `${(n / 1e4).toFixed(1)} 万` : n < 1e8 ? `${thousands(Math.round(n / 1e4))} 万` : `${(n / 1e8).toFixed(1)} 亿`);

export function mountDiary({ box, ask, note, tear, toast, tokens }: { /** asks Codex */ tokens(): Promise<Tokens>; box: HTMLElement; ask(): void; note(day: string, text: string): void; tear(day?: string): void; toast(t: string): void }) {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const btn = (cls: string, label: string, run: () => void, ic = '') => {
    const b = el('button', cls, ic ? '' : label);
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    if (ic) b.append(icon(ic));
    b.onclick = run;
    return b;
  };
  let book: Diary = { v: 1, days: {} }, day = pageOf(), month: Date | null = null, timer = 0, got = false;
  const today = () => pageOf();
  const firstDay = () => [written(book)[0], today()].filter(Boolean).sort()[0];
  const turn = (by: number) => {
    const d = dateOf(day);
    d.setDate(d.getDate() + by);
    const k = keyOf(d);
    if (k > today() || k < firstDay()) return;
    day = k;
    sheet.classList.remove('next', 'prev');
    void sheet.offsetWidth;
    sheet.classList.add(by > 0 ? 'next' : 'prev');
    render();
    sheet.scrollTop = 0;
  };
  const nav = el('div', 'd-nav'), back = btn('mini', '前一天', () => turn(-1), 'left'), title = btn('d-date', '看整月', () => ((month = month ? null : new Date(dateOf(day).getFullYear(), dateOf(day).getMonth(), 1)), render())), on = btn('mini', '后一天', () => turn(1), 'right');
  nav.append(back, title, on);
  const sheet = el('div', 'd-sheet');
  box.append(nav, sheet);

  function bars(d: Day) {
    const top = Math.max(1, ...d.hours), w = el('div', 'd-hours');
    d.hours.forEach((n, i) => {
      const b = el('i');
      b.style.height = n ? `${Math.max(7, (n / top) * 100)}%` : '3%';
      if (!n) b.className = 'none';
      else if (n === top) b.className = 'top';
      b.title = `${(i + 4) % 24} 点：${thousands(n)} 下`;
      w.append(b);
    });
    const l = el('div', 'd-axis');
    for (const t of ['4点', '10点', '16点', '22点', '']) l.append(el('span', '', t));
    const o = el('div', 'd-chart');
    o.append(w, l);
    return o;
  }
  let typing = false;
  // ---- Codex' tokens (user, 2026-12-15: 把codex账户的token消耗也显示在这里): from the account, not part of the diary's own file; what was last known is shown at once
  let used: Tokens | null = null;
  try {
    used = JSON.parse(localStorage.getItem(KEPT) || 'null');
  } catch {
    /* none */
  }
  function loadTokens() {
    void tokens().then((t) => {
      const now = JSON.stringify(t);
      if (now === JSON.stringify(used)) return;
      used = t;
      localStorage.setItem(KEPT, now);
      if (timer && !typing) render();
    }, () => {}); // (no Codex, not signed in, no network: what is known stays)
  }
  const tokensOf = (k: string) => used?.days.find(([d]) => d === k)?.[1] ?? 0;
  /** the day's tokens and the fortnight up to it */
  function codex() {
    const n = tokensOf(day), isToday = day === today();
    if (!used?.days.length || (!n && !isToday)) return null;
    const w = el('div', 'd-work d-codex'), big = el('div', 'd-big'), l = el('div', 'd-hours'), from = new Date(Date.UTC(2000, 0, 1)).getHours();
    const back = Array.from({ length: 14 }, (_, i) => { const t = dateOf(day); t.setDate(t.getDate() - 13 + i); return keyOf(t); }), top = Math.max(1, ...back.map(tokensOf));
    const [num, unit] = many(n).split(' ');
    big.append(el('span', '', 'Codex 用了'), el('b', '', num), el('span', '', `${unit ?? ''} token`));
    if (used.total) big.append(el('em', '', `累计 ${many(used.total)}`));
    for (const k of back) {
      const v = tokensOf(k), b = el('i', k === day ? 'top' : v ? '' : 'none');
      b.style.height = v ? `${Math.max(8, Math.sqrt(v / top) * 100)}%` : '4%';
      b.title = `${dayTitle(k).date}：${many(v)} token`;
      l.append(b);
    }
    // Codex changes the date at midnight UTC: west of it that is in the evening, and what comes after belongs to its next day
    const next = dateOf(day);
    next.setDate(next.getDate() + 1);
    const late = isToday ? tokensOf(keyOf(next)) : 0;
    w.title = `整个 Codex 账户的用量，来自 Codex。它按世界标准时间换日期，在这里是 ${from} 点。`;
    const foot = el('div', 'd-axis2');
    foot.append(el('span', '', '最近 14 天'), el('span', '', late ? `${from} 点后又用了 ${many(late)}` : !from ? '' : from >= 12 ? `${from} 点后算第二天` : `${from} 点前算前一天`));
    w.append(big, l, foot);
    return w;
  }
  /** what stands in the line of your own goes into the book: on Enter, on leaving it, on turning the page and when the phone folds */
  let keepMine = () => {};
  function page() {
    const d = book.days[day], isToday = day === today(), life = hasLife(d);
    sheet.className = 'd-sheet paper' + (sheet.classList.contains('next') ? ' next' : sheet.classList.contains('prev') ? ' prev' : '');
    const head = el('div', 'd-head'), t = dayTitle(day);
    head.append(el('b', '', t.date), el('span', '', t.week), el('em', '', got ? `一起的第 ${dayNo(book, day)} 天` : ''));
    const out: HTMLElement[] = [el('i', 'tape'), head];
    if (life && d) {
      const big = el('div', 'd-big');
      big.append(el('span', '', isToday ? '今天敲了' : '这天敲了'), el('b', '', thousands(d.keys)), el('span', '', '下'));
      const most = Math.max(...d.hours);
      if (most > 0) big.append(el('em', '', `${(d.hours.indexOf(most) + 4) % 24} 点最忙`));
      const facts = el('div', 'd-facts');
      for (const [k, v] of [['最快', d.best ? `一秒 ${d.best} 下` : '—'], ['在电脑前', d.mins ? span(d.mins) : '—'], ['最早', d.first >= 0 ? clock(d.first) : '—'], ['最晚', d.last >= 0 ? clock(d.last) : '—']]) {
        const f = el('div');
        f.append(el('span', '', k), el('b', '', v));
        facts.append(f);
      }
      const work = el('div', 'd-work');
      work.append(big, ...(d.keys ? [bars(d)] : []));
      out.push(work, facts);
      const l = ORDER.filter((x) => d[x]);
      if (l.length) {
        const things = el('div', 'd-things');
        l.forEach((x, i) => {
          const s = el('div', 'd-thing');
          s.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true">${DOODLE[x]}</svg>`;
          s.style.setProperty('--tilt', `${[-3, 2, -1, 3][i % 4]}deg`);
          const n = el('b', '', thousands(d[x]!));
          n.append(el('small', '', SAYS[x][1]));
          s.append(n, el('span', '', SAYS[x][0]));
          things.append(s);
        });
        out.push(things);
      }
    }
    const c = codex();
    if (c) out.splice(life ? 4 : 2, 0, c);
    const mine = el('input', 'd-note');
    mine.maxLength = 80;
    mine.value = d?.note ?? '';
    mine.placeholder = isToday ? '今天想记点什么…' : '给这天补一句…';
    mine.setAttribute('aria-label', '自己写一句');
    mine.onfocus = () => (typing = true);
    const on = day;
    let was = mine.value;
    keepMine = () => {
      const t = mine.value.trim();
      if (t === was) return;
      was = t;
      if (book.days[on]) book.days[on].note = t || undefined;
      note(on, t);
    };
    mine.onblur = () => ((typing = false), keepMine());
    mine.onkeydown = (e) => {
      if (e.isComposing) return;
      if (e.key === 'Enter') (mine.blur(), keepMine(), toast('记下了'));
    };
    out.push(mine);
    if (life) out.push(twice('撕掉这一页', '真的撕掉？再点一次', () => tear(day), 'd-tear'));
    sheet.replaceChildren(...out);
  }
  /** only the second click does it */
  function twice(text: string, sure: string, run: () => void, cls: string) {
    const b = btn(cls, text, () => {
      if (b.dataset.sure) return run();
      b.dataset.sure = '1';
      b.textContent = sure;
      window.setTimeout(() => (delete b.dataset.sure, (b.textContent = text)), 2600);
    });
    return b;
  }
  function calendar(m: Date) {
    sheet.className = 'd-sheet';
    const n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), grid = el('div', 'd-cal');
    for (const w of '一二三四五六日') grid.append(el('span', 'wk', w));
    for (let i = (m.getDay() + 6) % 7; i > 0; i--) grid.append(el('span'));
    const keys = Array.from({ length: n }, (_, i) => keyOf(new Date(m.getFullYear(), m.getMonth(), i + 1))), top = Math.max(1, ...keys.map((k) => book.days[k]?.keys ?? 0));
    let all = 0, days = 0;
    for (const k of keys) {
      const d = book.days[k], b = btn('cell', `${dayTitle(k).date}${d ? ` · ${thousands(d.keys)} 下` : ''}`, () => ((day = k), (month = null), render()));
      b.textContent = String(+k.slice(8));
      if (hasLife(d)) (days++, (all += d.keys), b.classList.add('has'), b.style.setProperty('--fill', String(0.12 + 0.75 * Math.sqrt(d.keys / top))), d.keys / top > 0.45 && b.classList.add('deep'));
      if (d?.note) b.classList.add('noted');
      if (k === today()) b.classList.add('today');
      b.disabled = k > today() || k < firstDay();
      grid.append(b);
    }
    const sum = el('p', 'd-sum', days ? `这个月写了 ${days} 页，一共敲了 ${thousands(all)} 下` : '这个月还没有写');
    const month14 = keys.reduce((n, k) => n + tokensOf(k), 0);
    if (month14) sum.append(el('br'), `Codex 用了 ${many(month14)} token`);
    sheet.replaceChildren(grid, sum, twice('清空整本手帐', '全部撕掉，找不回来。再点一次', () => tear(), 'd-tear'));
  }
  function render() {
    keepMine();
    keepMine = () => {};
    if (day > today() || day < firstDay()) day = today();
    title.textContent = month ? `${month.getFullYear()} 年 ${month.getMonth() + 1} 月` : `${dayTitle(day).date} ▾`;
    if (month) {
      const m = month, step = (by: number) => ((month = new Date(m.getFullYear(), m.getMonth() + by, 1)), render()), f = dateOf(firstDay()), l = dateOf(today());
      back.onclick = () => step(-1);
      on.onclick = () => step(1);
      back.disabled = m <= f;
      on.disabled = new Date(m.getFullYear(), m.getMonth() + 1, 1) > l;
      return calendar(m);
    }
    back.onclick = () => turn(-1);
    on.onclick = () => turn(1);
    back.disabled = day <= firstDay();
    on.disabled = day >= today();
    page();
  }
  return {
    /** the book, as the pet window has it */
    told(text: string) {
      try {
        book = readDiary(text);
      } catch {
        return;
      }
      got = true;
      if (!typing && box.isConnected && !box.hidden && timer) render();
    },
    book: () => book,
    start() {
      day = today();
      month = null;
      clearInterval(timer);
      timer = window.setInterval(ask, 4000); // (it goes on being written)
      render();
      ask();
      loadTokens();
    },
    stop() {
      (document.activeElement as HTMLElement | null)?.blur?.();
      typing = false;
      keepMine();
      clearInterval(timer);
      timer = 0;
    },
  };
}
export function sampleTokens(): Tokens {
  const days = Array.from({ length: 20 }, (_, i): [string, number] => { const t = new Date(); t.setDate(t.getDate() - i); return [keyOf(t), i % 6 === 4 ? 0 : Math.round(47333 + 3.1e6 * Math.abs(Math.sin(i * 1.7)))]; });
  return { total: days.reduce((n, d) => n + d[1], 0), days: days.filter((d) => d[1]) };
}
