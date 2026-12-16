// 小表情 as a page of the phone (user, 2026-12-15: 一次显示20-30个; emojirepo.org 的小表情; 把换一批改成上下拖拽的样子; 点击默认是复制，就不要点进去还选什么了): five by five on
// one screen, pages dragged up and down (mouse, trackpad) like a tape; a click on one copies its picture, ⌘V puts it into any chat. For the emoji the user
// picks which drawing is shown and copied.
import { BATCH, firstPages, GROUPS, pack, sample, setStyle, src, style, STYLES, type Kind, type Sticker } from './stickers';

const TABS: [Kind, string][] = [['all', 'Emoji'], ['red', '小红书'], ['tik', 'TikTok']];

export function mountStickers({ box, invoke, toast, errText, copied }: {
  box: HTMLElement;
  invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  toast(t: string): void;
  errText(e: unknown): string;
  /** one was copied (the diary counts it) */
  copied(): void;
}) {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const btn = (cls: string, label: string, run: () => void) => {
    const b = el('button', cls, label);
    b.type = 'button';
    b.onclick = run;
    return b;
  };
  let tab: Kind = 'all', group = 0, run = 0, look = style();
  /** everything there is here, the page one is on, and whether it goes round */
  let all: Sticker[] = [], cur = 0, ring = false;

  const find = el('input', 'm-find');
  find.type = 'text';
  find.placeholder = '搜表情：哭、猫、加油…';
  find.spellcheck = false;
  find.setAttribute('aria-label', '搜表情');
  let typed = 0;
  const search = () => {
    clearTimeout(typed);
    void restart();
  };
  find.oninput = () => (clearTimeout(typed), (typed = window.setTimeout(search, 250)));
  find.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) search();
  };
  const tabs = el('div', 'm-tabs'), groups = el('div', 'm-groups'), chips = new Map<Kind, HTMLButtonElement>();
  for (const [id, name] of TABS) {
    const b = btn('chip', name, () => ((find.value = ''), pick(id), void restart()));
    chips.set(id, b);
    tabs.append(b);
  }
  const kinds = GROUPS.map((name, i) => btn('', name, () => ((group = i), (find.value = ''), pick('all'), void restart())));
  groups.append(...kinds);
  const looks = el('div', 'm-looks');
  looks.setAttribute('role', 'group');
  looks.setAttribute('aria-label', '表情风格');
  const ways = STYLES.map(([id, name]) => {
    const b = btn('', name, () => {
      setStyle((look = id));
      mark();
      for (const g of list.children) g.replaceChildren(); // (the same page, drawn anew)
      fill();
    }), i = el('img');
    i.referrerPolicy = 'no-referrer';
    i.alt = '';
    i.src = sample(id);
    b.prepend(i);
    return b;
  });
  looks.append(...ways);
  // the mouse comes near: this page in the other drawings too
  looks.onpointerenter = () => void invoke('memes_warm', { pics: [...new Set(part(cur).flatMap((m) => STYLES.map(([s]) => m.pics(s)[0])))] }).catch(() => {});
  const mark = () => STYLES.forEach(([id], i) => (ways[i].classList.toggle('on', id === look), ways[i].setAttribute('aria-pressed', String(id === look))));
  mark();
  const note = el('p', 'm-note'), list = el('div', 'm-list'), foot = el('div', 'm-foot');
  box.append(find, tabs, looks, groups, note, list, foot);

  function pick(t: Kind) {
    tab = t;
    for (const [id, b] of chips) b.classList.toggle('on', id === t);
  }
  const count = () => Math.max(1, Math.ceil(all.length / BATCH));
  const part = (p: number) => all.slice((p % count()) * BATCH, (p % count()) * BATCH + BATCH);
  async function restart() {
    const id = ++run, q = find.value.trim();
    looks.hidden = tab !== 'all' && !q;
    groups.hidden = tab !== 'all' || !!q;
    kinds.forEach((b, i) => b.classList.toggle('on', i === group));
    try {
      const l = await pack(tab, group, q);
      if (id !== run) return;
      all = l;
      ring = !q && l.length > BATCH;
      note.textContent = l.length ? '' : `没找到「${q}」，换个词试试`;
    } catch (e) {
      if (id !== run) return;
      all = [];
      note.textContent = errText(e);
    }
    stop();
    list.hidden = !all.length;
    list.replaceChildren();
    list.scrollTop = 0;
    cur = 0;
    fill();
  }

  // ---- the tape of pages
  /** pages up to two ahead are there; only those near have pictures in them. The one that is looked at loads first, the others once it is complete */
  let later = 0;
  function fill() {
    const want = ring ? cur + 3 : Math.min(count(), cur + 3);
    if (all.length) while (list.childElementCount < want) list.append(el('div', 'm-grid'));
    const put = (p: number) => {
      const g = list.children[p];
      if (g && !g.childElementCount) g.append(...part(p).map(card));
    };
    [...list.children].forEach((g, p) => Math.abs(p - cur) > 2 && g.childElementCount && g.replaceChildren());
    if (all.length) put(cur);
    clearTimeout(later);
    const here = list.children[cur], id = run, at = cur, t0 = performance.now();
    const rest = () => {
      if (id !== run || at !== cur || !here) return;
      if (here.querySelectorAll('.in').length < here.childElementCount && performance.now() - t0 < 1500) return void (later = window.setTimeout(rest, 40));
      for (const p of [cur + 1, cur - 1, cur + 2, cur - 2]) if (p >= 0) put(p);
      ahead();
    };
    later = window.setTimeout(rest, 30);
    foot.hidden = count() < 2;
    foot.textContent = `${(cur % count()) + 1} / ${count()}` + (known ? '' : ' · 上下拖动换一批');
  }
  /** onto the disk, a little later: the pages after these, and the first page of everything else (once for each style) */
  const warmed = new Set<string>();
  let soon = 0;
  function ahead() {
    clearTimeout(soon);
    soon = window.setTimeout(async () => {
      const l = [3, 4, 5].flatMap((d) => (ring || cur + d < count() ? part(cur + d) : [])).map((m) => m.pics(look)[0]);
      if (!warmed.has(look)) l.push(...(await firstPages(look)));
      warmed.add(look);
      if (l.length) void invoke('memes_warm', { pics: [...new Set(l)] }).catch(() => {});
    }, 350);
  }
  let known = !!localStorage.getItem('tinypet-tape');
  const now = () => {
    const p = Math.round(list.scrollTop / (list.clientHeight || 1));
    if (p === cur) return;
    cur = p;
    if (!known) localStorage.setItem('tinypet-tape', '1');
    known = true;
    fill();
  };
  list.onscroll = now;
  let glide = 0, sure = 0;
  function stop() {
    cancelAnimationFrame(glide);
    clearTimeout(sure);
    glide = 0;
    list.style.scrollSnapType = '';
  }
  /** on to a page, softly */
  function go(p: number) {
    stop();
    const from = list.scrollTop, to = Math.max(0, Math.min(list.childElementCount - 1, p)) * list.clientHeight, t0 = performance.now(), ms = 130 + Math.min(170, Math.abs(to - from) * 0.6);
    list.style.scrollSnapType = 'none';
    const step = (t: number) => {
      const u = Math.min(1, Math.max(0, (t - t0) / ms));
      list.scrollTop = from + (to - from) * (1 - (1 - u) ** 3);
      if (u < 1) return void (glide = requestAnimationFrame(step));
      stop();
      now();
    };
    glide = requestAnimationFrame(step);
    sure = window.setTimeout(() => (stop(), (list.scrollTop = to), now()), ms + 150); // (always on a whole page, also when frames are missing)
  }
  // dragged with the mouse (a trackpad or wheel scrolls it by itself, page by page)
  let drag: { y: number; top: number; page: number; on: boolean; v: number; ly: number; lt: number } | null = null, dragged = false;
  list.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    stop();
    now();
    dragged = false;
    drag = { y: e.clientY, top: list.scrollTop, page: cur, on: false, v: 0, ly: e.clientY, lt: e.timeStamp };
  });
  list.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!(e.buttons & 1)) return drop();
    const d = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(d) < 5) return;
      drag.on = dragged = true;
      list.setPointerCapture(e.pointerId);
      list.style.scrollSnapType = 'none';
      list.classList.add('drag');
    }
    if (e.timeStamp > drag.lt) drag.v = drag.v * 0.5 + (0.5 * (e.clientY - drag.ly)) / (e.timeStamp - drag.lt);
    drag.ly = e.clientY;
    drag.lt = e.timeStamp;
    const want = drag.top - d, most = list.scrollHeight - list.clientHeight, over = want < 0 ? want : want > most ? want - most : 0;
    list.scrollTop = want;
    list.style.transform = over ? `translateY(${(-over * 0.22).toFixed(1)}px)` : ''; // (the end gives a little)
  });
  function drop() {
    if (!drag) return;
    const { on, page, v, ly, y } = drag, d = ly - y;
    drag = null;
    if (!on) return;
    list.classList.remove('drag');
    window.setTimeout(() => (dragged = false), 80); // (the click that comes with letting go is over by then)
    list.style.transform = '';
    go(page + (d < -list.clientHeight * 0.16 || (v < -0.35 && d < -12) ? 1 : d > list.clientHeight * 0.16 || (v > 0.35 && d > 12) ? -1 : 0));
  }
  list.addEventListener('pointerup', drop);
  list.addEventListener('pointercancel', drop);
  // (a drag is not a click on the face it began on)
  list.addEventListener('click', (e) => dragged && ((dragged = false), e.stopPropagation(), e.preventDefault()), true);

  function card(m: Sticker) {
    const b = el('button', 'm-card'), i = el('img'), from = m.pics(look);
    b.type = 'button';
    b.title = m.name;
    b.setAttribute('aria-label', `复制 ${m.name}`);
    i.decoding = 'async';
    i.referrerPolicy = 'no-referrer';
    i.alt = '';
    i.draggable = false;
    let at = 0;
    i.onload = () => b.classList.add('in');
    i.onerror = () => {
      if (++at < from.length) i.src = src(from[at]);
      else (i.replaceWith(el('span', 'm-char', m.text ?? '?')), b.classList.add('in')); // (no picture of it anywhere)
    };
    i.src = src(from[0]);
    b.append(i);
    b.onclick = () => void copy(m, b, from[at]);
    return b;
  }
  /** its picture onto the clipboard, as it is shown here; of several quick clicks the last one counts */
  let last = 0, line: Promise<unknown> = Promise.resolve();
  function copy(m: Sticker, b: HTMLElement, pic?: string) {
    const id = ++last;
    b.classList.remove('ok');
    b.classList.add('busy');
    line = line.then(async () => {
      try {
        if (id !== last) return;
        await (pic ? invoke('meme_copy', { pic }) : invoke('clip_copy', { text: m.text ?? '' }));
        if (id !== last) return;
        copied();
        b.classList.add('ok');
        window.setTimeout(() => b.classList.remove('ok'), 1100);
        toast(`「${m.name}」复制好了，按 ⌘V 粘贴`);
      } catch (e) {
        if (id === last) toast(errText(e));
      } finally {
        b.classList.remove('busy');
      }
    });
    return line;
  }

  return {
    start() {
      pick(tab);
      if (!all.length) void restart();
    },
  };
}
