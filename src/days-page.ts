// 倒数日 as a page of the phone (src/days.ts): the most important one big on its background, the others as strips under it; a click on one edits it: name, date,
// (which alone says whether it counts down or up), coming again, background (ready-made ones or a picture of one's own), and which one is on top and on the home page.
import { icon } from './icons';
import { after, BACKS, count, dateText, isDate, keyOf, long, marks, maskDay, newId, pastedDay, readDays, REPEATS, rolled, seed, sorted, type Count, type Days, type Event } from './days';

const W = 268, H = 124;

export function mountDays({ box, load, save, toast, errText, home, alive }: {
  box: HTMLElement;
  load(): Promise<string>;
  save(json: string): Promise<unknown>;
  toast(t: string): void;
  errText(e: unknown): string;
  /** the line on the home page's card */
  home(what: string | HTMLElement): void;
  /** the phone is to stay open (a picture is being chosen in another window) */
  alive(): void;
}) {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const btn = (cls: string, text: string, run: () => void) => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.onclick = run;
    return b;
  };
  let book: Days = { v: 1, list: [] }, ready = false, open = false, seen = '';
  /** being edited: a copy, which survives the phone folding */
  let draft: Event | null = null, isNew = false;

  const head = box.querySelector('.sec-head') as HTMLElement, title = head.querySelector('span') as HTMLElement;
  const add = btn('mini', '', () => edit(null));
  add.title = '新建';
  add.setAttribute('aria-label', '新建倒数日');
  add.append(icon('plus'));
  head.insertBefore(add, head.lastElementChild);
  const body = el('div', 'y-body');
  box.append(body);

  // ---- how one looks
  function dress(c: HTMLElement, back: string) {
    const b = BACKS.find(([id]) => id === back);
    c.classList.toggle('white', b ? b[3] : true);
    c.classList.toggle('photo', !b);
    c.classList.toggle('plain', back === 'white');
    c.style.background = b ? b[2] : `linear-gradient(rgba(24, 20, 50, .12), rgba(24, 20, 50, .46)), url("${back}") center / cover`;
  }
  /** 考研 还有 / 在一起 已经: only the name is cut when it is too long */
  function line(cls: string, e: Event, state: Count['state']) {
    const l = el('span', `y-line ${cls}`);
    l.append(el('b', '', e.title.trim() || '这一天'));
    if (state !== 'today' || cls === 'home') l.append(el('small', '', after(state)));
    return l;
  }
  function big(e: Event) {
    const d = el('div', 'y-big'), n = el('div', 'y-num');
    if (!e.date) {
      // (new, no day chosen yet)
      dress(d, e.back);
      n.append(el('b', '', '–'), el('span', '', '天'));
      const f = el('div', 'y-foot');
      f.append(el('span', '', '写上目标日就开始数'));
      d.append(line('y-title', e, 'ahead'), n, f);
      return d;
    }
    const c = count(e);
    dress(d, e.back);
    if (c.state === 'today') n.append(el('b', 'now', after('today')));
    else n.append(el('b', '', String(c.n)), el('span', '', '天'));
    const foot = el('div', 'y-foot'), more = long(e), again = REPEATS.find(([r]) => r === e.repeat)![1];
    foot.append(el('span', '', dateText(c.day)), el('span', '', e.repeat !== 'none' ? again : more));
    d.append(line('y-title', e, c.state), n, foot);
    return d;
  }
  function strip(e: Event) {
    const c = count(e), b = btn('y-row', '', () => edit(e)), l = el('span', 'y-l'), r = el('span', 'y-r');
    dress(b, e.back);
    l.append(line('', e, c.state), el('small', '', dateText(c.day)));
    if (c.state === 'today') r.append(el('b', '', '今天'));
    else r.append(el('b', '', String(c.n)), el('small', '', '天'));
    b.append(l, r);
    return b;
  }

  // ---- the list
  function list() {
    title.textContent = '倒数日';
    add.hidden = false;
    const l = sorted(rolled(book.list)), out: HTMLElement[] = [];
    if (!l.length) {
      const year = new Date().getFullYear() + 1;
      out.push(el('p', 'y-none', ready ? '还没有记下日子。从一个开始：' : '翻日历中…'));
      if (ready) {
        const row = el('div', 'y-quick');
        const ideas: [string, Partial<Event>][] = [['新年', { title: `${year} 新年`, date: `${year}-01-01`, repeat: 'year', back: 'red' }], ['生日', { title: '生日', repeat: 'year', back: 'pink' }], ['考试', { title: '考试', back: 'lilac' }], ['在一起', { title: '在一起', back: 'pink' }]];
        for (const [name, e] of ideas) row.append(btn('chip', name, () => edit(null, e)));
        out.push(row);
      }
    } else {
      const first = big(l[0]), hold = btn('y-hold', '', () => edit(l[0]));
      hold.setAttribute('aria-label', `编辑 ${l[0].title}`);
      hold.append(first);
      out.push(hold, ...l.slice(1).map(strip));
    }
    body.replaceChildren(...out);
  }

  // ---- the editor
  function edit(e: Event | null, idea: Partial<Event> = {}) {
    isNew = !e;
    draft = e ? { ...e } : { id: newId(), title: '', date: '', repeat: 'none', back: BACKS[book.list.length % BACKS.length][0], ...idea };
    draw();
    body.scrollTop = 0;
    if (isNew && !draft.title) body.querySelector<HTMLInputElement>('.y-name')?.focus();
  }
  function form(e: Event) {
    title.textContent = isNew ? '新的倒数日' : '编辑倒数日';
    add.hidden = true;
    const look = el('div', 'y-look'), feast = el('div', 'y-feast'), again = () => (look.replaceChildren(big(e)), feasts());
    // 100 天, 1周年 … of what has been going on since a day, under 置顶 (user)
    const feasts = () => {
      const c = e.date ? count(e) : null, l = c?.state === 'past' ? marks(e.date) : [], next = l.find((x) => x.n >= 0);
      feast.hidden = !l.length;
      if (!l.length) return feast.replaceChildren();
      const h = el('div', 'y-feast-h'), g = el('div', 'y-marks');
      h.append(el('span', '', '纪念日'));
      // (a click goes there: it may be far down)
      if (next) h.append(btn('', next.n ? `离 ${next.name}还有 ${next.n} 天` : `今天是 ${next.name}`, () => g.querySelector('.next')?.scrollIntoView({ block: 'center', behavior: 'smooth' })));
      g.append(...l.map((x) => {
        const b = el('div', x === next ? 'next' : x.n < 0 ? 'gone' : '');
        b.append(el('b', '', x.name), el('small', '', x.day), el('small', '', x.n < 0 ? `过去 ${-x.n} 天` : x.n ? `还有 ${x.n} 天` : '就是今天'));
        return b;
      }));
      feast.replaceChildren(h, g);
    };
    again();
    const name = el('input', 'y-name');
    name.type = 'text';
    name.maxLength = 20;
    name.placeholder = '名字：生日、考试、在一起…';
    name.value = e.title;
    name.spellcheck = false;
    name.oninput = () => ((e.title = name.value), again());
    // typed, not picked (user): digits only, always YYYY-MM-DD; what is still missing stands there in grey
    const when = el('div', 'y-when'), ghost = el('span'), date = el('input', 'y-date');
    when.append(ghost, date);
    date.type = 'text';
    date.inputMode = 'numeric';
    date.value = e.date;
    date.spellcheck = false;
    date.setAttribute('aria-label', '目标日，年月日八位数字');
    const read = () => {
      const v = date.value, full = v.length === 10;
      ghost.replaceChildren(el('i', '', v), 'YYYY-MM-DD'.slice(v.length));
      e.date = full && isDate(v) && v >= '1000' ? v : '';
      date.classList.toggle('bad', full && !e.date);
      again();
    };
    const tidy = (how = '') => {
      const at = maskDay(date.value.slice(0, date.selectionStart ?? 99)).length, v = how === 'insertFromPaste' ? pastedDay(date.value) : maskDay(date.value);
      if (v !== date.value) {
        date.value = v;
        // (the caret stays behind the digit it was behind; typed on at the end it is at the end)
        const c = how.startsWith('delete') ? at : v.length > at && v[at] === '-' ? at + 1 : how === 'insertFromPaste' ? v.length : at;
        date.setSelectionRange(c, c);
      }
      read();
    };
    date.oninput = (i) => {
      if (!(i as InputEvent).isComposing) tidy((i as InputEvent).inputType);
    };
    date.addEventListener('compositionend', () => window.setTimeout(tidy));
    date.onblur = () => {
      tidy();
      date.classList.toggle('bad', !e.date && !!date.value);
    };
    const field = (label: string, ...w: HTMLElement[]) => {
      const f = el('div', 'y-field');
      f.append(el('span', '', label), ...w);
      return f;
    };
    const pick = (cls: string, l: [string, string][], now: () => string, set: (v: string) => void) => {
      const r = el('div', cls), all = l.map(([id, text]) => {
        const b = btn('chip', text, () => (set(id), mark(), again()));
        b.dataset.id = id;
        r.append(b);
        return b;
      }), mark = () => all.forEach((b) => (b.classList.toggle('on', b.dataset.id === now()), b.setAttribute('aria-pressed', String(b.dataset.id === now()))));
      mark();
      return r;
    };
    const rep = field('重复', pick('y-chips', REPEATS, () => e.repeat, (v) => (e.repeat = v as Event['repeat'])));

    // backgrounds
    const backs = el('div', 'y-backs'), file = el('input');
    file.type = 'file';
    file.accept = 'image/*';
    file.hidden = true;
    let own = e.back.startsWith('data:') ? e.back : '';
    const swatch = (id: string, n: string, run: () => void) => {
      const b = btn('y-sw' + (e.back === id ? ' on' : ''), '', run), s = el('i'); // (the card itself, small)
      dress(s, id);
      b.append(s);
      b.title = n;
      b.setAttribute('aria-label', `背景：${n}`);
      return b;
    };
    const use = (id: string) => ((e.back = id), swatches(), again());
    // the fifth is the user's own picture: chosen first, then shown there; a click on it while it is on chooses another
    const swatches = () => backs.replaceChildren(...BACKS.map(([id, n]) => swatch(id, n, () => use(id))), own ? swatch(own, e.back === own ? '换一张图片' : '我的图片', () => (e.back === own ? pickFile() : use(own))) : up, file);
    let stay = 0;
    const pickFile = () => {
      // (the chooser is another window: the phone stays meanwhile)
      clearInterval(stay);
      stay = window.setInterval(alive, 2000);
      window.setTimeout(() => clearInterval(stay), 180_000);
      file.click();
    };
    const up = btn('y-sw y-up', '', pickFile);
    up.title = '用自己的图片';
    up.setAttribute('aria-label', '用自己的图片做背景');
    up.append(icon('image'));
    file.oncancel = () => clearInterval(stay);
    file.onchange = async () => {
      clearInterval(stay);
      const f = file.files?.[0];
      file.value = '';
      if (!f) return;
      try {
        e.back = own = await small(f);
        swatches();
        again();
      } catch {
        toast('这张图打不开，换一张试试');
      }
    };
    swatches();

    const top = btn('y-top', '', () => ((e.top = !e.top), mark())), mark = () => (top.classList.toggle('on', !!e.top), top.setAttribute('aria-checked', String(!!e.top)));
    top.setAttribute('role', 'switch');
    top.append(el('span', '', '置顶'), el('i'));
    mark();

    const foot = el('div', 'y-do'), ok = btn('main', '保存', () => void keep());
    if (!isNew) {
      const del = btn('del', '删除', () => {
        if (!del.dataset.sure) {
          del.dataset.sure = '1';
          del.textContent = '确定删除？';
          window.setTimeout(() => del.isConnected && (delete del.dataset.sure, (del.textContent = '删除')), 2600);
          return;
        }
        void store(book.list.filter((x) => x.id !== e.id), '删掉了');
      });
      foot.append(del);
    }
    foot.append(btn('', '取消', () => ((draft = null), draw())), ok);
    async function keep() {
      e.title = e.title.trim();
      if (!e.title) return void (toast('先起个名字'), name.focus());
      if (!isDate(e.date)) return void (date.classList.add('bad'), toast(date.value.length === 10 ? '没有这一天，看看目标日对不对' : date.value ? '目标日还没写完整' : '再写上目标日'), date.focus());
      const rest = book.list.filter((x) => x.id !== e.id).map((x) => (e.top && x.top ? { ...x, top: false } : x)); // (only one is on top)
      const was = e.next && rolled([e])[0];
      if (was && (was.title !== e.title || was.date !== e.date || e.repeat !== 'none')) delete e.next; // (made one's own: it no longer goes on with the years)
      await store([...rest, e], isNew ? '记下了' : '改好了');
    }
    for (const i of [name, date])
      i.onkeydown = (k) => {
        if (k.key === 'Enter' && !k.isComposing) void keep(); // (never return false here: that cancels every other key, Backspace too)
      };
    read();
    body.replaceChildren(look, name, field('目标日', when), rep, field('背景', backs), top, feast, foot);
  }
  /** a picture as it is shown: cut to the card's shape and made small */
  async function small(f: File): Promise<string> {
    const url = URL.createObjectURL(f);
    try {
      const i = new Image();
      i.src = url;
      await i.decode();
      const c = document.createElement('canvas'), w = (c.width = W * 3), h = (c.height = H * 3), k = Math.max(w / i.naturalWidth, h / i.naturalHeight);
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, w, h);
      g.imageSmoothingQuality = 'high';
      g.drawImage(i, (w - i.naturalWidth * k) / 2, (h - i.naturalHeight * k) / 2, i.naturalWidth * k, i.naturalHeight * k);
      return c.toDataURL('image/jpeg', 0.82);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function store(l: Event[], said: string) {
    if (!ready) return toast('还没读到之前的记录，稍等一下');
    const next: Days = { ...book, list: l };
    try {
      await save(JSON.stringify(next));
    } catch (e) {
      return toast(errText(e)); // (what was typed stays)
    }
    book = next;
    draft = null;
    draw();
    tell();
    toast(said);
  }

  function draw() {
    seen = keyOf(new Date());
    if (draft) form(draft);
    else list();
  }
  function tell() {
    const e = sorted(rolled(book.list))[0];
    if (!e) return home('记个重要的日子');
    const c = count(e), l = line('home', e, c.state);
    if (c.state === 'today') l.lastElementChild!.classList.add('now');
    else l.append(el('strong', '', String(c.n)), el('small', '', '天')); // (the number stands out, user)
    home(l);
  }
  async function refresh() {
    if (!ready)
      try {
        book = readDays(await load());
        ready = true;
        if (!book.seeded) await save(JSON.stringify((book = seed(book)))).catch(() => {}); // (not kept now: it comes with the next change, or the next start)
      } catch (e) {
        return void (open && toast(errText(e))); // (nothing is written over a file that couldn't be read)
      }
    tell();
    if (open && !draft) draw();
  }
  // a new day begins while it is looked at
  window.setInterval(() => seen && seen !== keyOf(new Date()) && (tell(), open && !draft ? draw() : (seen = keyOf(new Date()))), 30_000);

  return {
    refresh,
    start() {
      open = true;
      draw();
      void refresh();
    },
    stop: () => (open = false),
    /** Esc / the cross: first out of the editor */
    back() {
      if (!draft) return false;
      draft = null;
      draw();
      return true;
    },
  };
}

/** made-up ones for the browser preview */
export function sampleDays(): string {
  const at = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return keyOf(d); };
  const l: Event[] = [
    { id: '1', title: '考研', date: at(12), repeat: 'none', back: 'lilac', top: true },
    { id: '2', title: '和 G娘 在一起', date: at(-40), repeat: 'none', back: 'white' },
    { id: '3', title: '妈妈生日', date: at(-300), repeat: 'year', back: 'pink' },
    { id: '4', title: '发工资', date: at(-20), repeat: 'month', back: 'red' },
    { id: '5', title: '毕业旅行', date: at(-412), repeat: 'none', back: 'lilac' },
  ];
  return JSON.stringify({ v: 1, list: l });
}
