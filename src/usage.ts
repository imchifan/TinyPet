// 这台电脑 on the first page of the phone (user, 2026-12-15: 把电量删掉，把CPU、内存和磁盘空间做的精细一点，点击的时候就知道哪个进程最占资源): three tiles; a click on
// one opens what is behind the number and who takes most of it, by app, and a click on an app its processes. It only looks, nothing is quit or deleted.
export type Stats = {
  battery: { percent: number; charging: boolean; onAc: boolean } | null;
  cpu: { user: number; sys: number; cores: number[] };
  mem: { total: number; app: number; wired: number; packed: number; files: number; swap: number; pressure: number };
  disk: { free: number; total: number };
};
type Proc = { name: string; pid: number; cpu: number; mem: number };
type Group = { name: string; path: string | null; cpu: number; mem: number; n: number; procs: Proc[] };
type Top = { cpu: Group[]; mem: Group[]; n: number };
type Place = { name: string; path: string; bytes: number };
type Big = { places: Place[]; files: Place[]; /** still counting */ part?: boolean };
type What = 'cpu' | 'mem' | 'disk';

/** memory counts in 1024s, disks in 1000s, as macOS does */
const gib = (b: number) => (b >= 1073741824 ? `${(b / 1073741824).toFixed(1)} GB` : `${Math.round(b / 1048576)} MB`);
const gb = (b: number) => (b >= 1e11 ? `${Math.round(b / 1e9)} GB` : b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);
const pct = (n: number) => (n >= 9.95 ? `${Math.round(n)}%` : `${n.toFixed(1)}%`);
export const usedMem = (m: Stats['mem']) => m.app + m.wired + m.packed;

/** where there is nothing to look at */
const ABOUT: Record<string, string> = { '/System': '系统本身，删不了', '/System/Volumes/VM': '内存放不下时先放这里，重启会变小' };

export function mountUsage({ box, invoke, toast, errText, stir }: {
  box: HTMLElement;
  invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  toast(t: string): void;
  errText(e: unknown): string;
  /** details were opened or closed (the phone waits longer while they are read) */
  stir(): void;
}) {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const bar = (share: number, cls = '') => {
    const b = el('span', 'u-bar ' + cls), i = el('i');
    i.style.width = `${Math.max(0, Math.min(100, share))}%`;
    b.append(i);
    return b;
  };

  let stats: Stats | null = null, top: Top | null = null, big: Big | null = null;
  let open: What | null = null, unfolded = '', timer = 0, run = 0, wrong = '', bring = false;
  const tiles = el('div', 'status'), more = el('div', 'u-more');
  more.hidden = true;
  box.replaceChildren(tiles, more);
  box.addEventListener('wheel', () => (bring = false), { passive: true });
  // the mouse comes near: start looking already (who is busy takes two looks, a second apart)
  let early: Promise<void> | null = null, earlyAt = 0;
  tiles.onpointerenter = () => {
    if (open || early || performance.now() - earlyAt < 8000) return;
    early = invoke<Top>('sys_top').then((t) => void (top = t), () => {}).finally(() => ((early = null), (earlyAt = performance.now())));
  };
  const tile = {} as Record<What, { b: HTMLButtonElement; v: HTMLElement; s: HTMLElement; i: HTMLElement }>;
  for (const [id, name] of [['cpu', 'CPU'], ['mem', '内存'], ['disk', '磁盘']] as [What, string][]) {
    const b = el('button', 'stat'), v = el('b', '', '–'), s = el('span', 'u-sub'), w = bar(0);
    b.type = 'button';
    b.setAttribute('aria-expanded', 'false');
    b.append(el('span', '', name), v, w, s);
    b.onclick = () => show(open === id ? null : id);
    tiles.append(b);
    tile[id] = { b, v, s, i: w.firstElementChild as HTMLElement };
  }

  // ---- app pictures, asked for once
  const icons = new Map<string, HTMLElement>(); // (the same element every time the list is drawn: no flicker)
  function picture(g: { name: string; path: string | null }) {
    const had = g.path && icons.get(g.path);
    if (had) return had;
    const s = el('span', 'u-ic');
    if (!g.path) {
      s.classList.add('none');
      s.textContent = g.name.startsWith('G娘') ? 'G' : '';
      return s;
    }
    const path = g.path;
    icons.set(path, s);
    void invoke<string>('app_icon', { path }).catch(() => '').then((u) => {
      if (!u) return s.classList.add('none');
      const i = el('img');
      i.alt = '';
      i.src = u;
      s.append(i);
    });
    return s;
  }
  function line(parts: [string, number, string][], whole: number) {
    const b = el('div', 'u-parts'), k = el('div', 'u-key');
    for (const [name, n, cls] of parts) {
      const i = el('i', cls);
      i.style.width = `${(n / whole) * 100}%`;
      b.append(i);
      const s = el('span', cls, name);
      s.append(el('em', '', whole > 2e11 || open === 'disk' ? gb(n) : gib(n)));
      k.append(s);
    }
    return [b, k];
  }
  function groups(l: Group[], by: 'cpu' | 'mem') {
    const say = by === 'cpu' ? pct : gib, most = Math.max(...l.map((g) => g[by]), by === 'cpu' ? 5 : 1);
    return l.flatMap((g) => {
      const key = g.path ?? g.name, on = unfolded === key, b = el('button', 'u-row' + (on ? ' on' : '')), t = el('span', 'u-name', g.name);
      b.type = 'button';
      b.setAttribute('aria-expanded', String(on));
      if (g.n > 1) t.append(el('em', '', `${g.n} 个进程`));
      b.append(picture(g), t, el('b', '', say(g[by])), bar((g[by] / most) * 100));
      b.onclick = () => ((unfolded = on ? '' : key), draw());
      if (!on) return [b];
      const d = el('div', 'u-procs');
      for (const p of g.procs) {
        const r = el('div'), n = el('span', '', p.name);
        n.title = `${p.name}（PID ${p.pid}）`;
        r.append(n, el('em', '', `PID ${p.pid}`), el('b', '', say(p[by])));
        d.append(r);
      }
      if (g.n > g.procs.length) d.append(el('div', 'u-rest', `还有 ${g.n - g.procs.length} 个更小的`));
      return [b, d];
    });
  }
  function places(l: Place[], act: (p: Place) => void, hint: string, folders = false) {
    const most = Math.max(...l.map((p) => p.bytes), 1);
    return l.map((p) => {
      const b = el('button', 'u-row');
      b.type = 'button';
      b.title = `${p.path}\n${hint}`;
      b.append(folders ? el('span', 'u-ic dir') : picture({ name: '', path: p.path }), el('span', 'u-name', p.name), el('b', '', gb(p.bytes)), bar((p.bytes / most) * 100));
      b.onclick = () => act(p);
      return b;
    });
  }
  const reveal = (p: Place) => void invoke('reveal_path', { path: p.path }).catch((e) => toast(errText(e)));

  function head(a: string, b: string) {
    const h = el('div', 'u-head', a);
    h.append(el('em', '', b));
    return h;
  }
  function draw() {
    if (!open || !stats) return;
    const out: HTMLElement[] = [], s = stats;
    if (open === 'cpu') {
      const c = el('div', 'u-cores');
      s.cpu.cores.forEach((n, i) => {
        const x = el('span'), f = el('i', n > 85 ? 'hot' : '');
        f.style.height = `${Math.max(4, n)}%`;
        x.title = `核心 ${i + 1}：${Math.round(n)}%`;
        x.append(f);
        c.append(x);
      });
      out.push(head(`${s.cpu.cores.length} 个核心`, `软件 ${pct(s.cpu.user)} · 系统 ${pct(s.cpu.sys)}`), c);
      out.push(head('谁最忙', '占整台电脑'), ...(top ? groups(top.cpu, 'cpu') : [wait()]));
    } else if (open === 'mem') {
      const m = s.mem, rest = Math.max(0, m.total - usedMem(m) - m.files);
      const state = m.pressure >= 4 ? '很紧张' : m.pressure >= 2 ? '有点紧' : '够用';
      out.push(head(`共 ${Math.round(m.total / 1073741824)} GB，${state}`, m.swap > 5e7 ? `另有 ${gib(m.swap)} 挪到了硬盘` : ''));
      out.push(...line([['软件', m.app, 'a'], ['系统', m.wired, 'b'], ['压缩', m.packed, 'c'], ['文件缓存', m.files, 'd'], ['空闲', rest, 'e']], m.total));
      out.push(head('谁占得最多', '含压缩和挪走的'), ...(top ? groups(top.mem, 'mem') : [wait()]));
    } else {
      const used = s.disk.total - s.disk.free;
      out.push(head(`共 ${gb(s.disk.total)}`, `用了 ${gb(used)}，剩 ${gb(s.disk.free)}`));
      if (big) {
        const all = big.places.reduce((n, p) => n + p.bytes, 0), own = big.places.filter((p) => p.path.startsWith('/System')).reduce((n, p) => n + p.bytes, 0);
        out.push(...line([['系统', own, 'b'], ['软件和文件', all - own, 'a'], ['没细分的', Math.max(0, used - all), 'd'], ['空闲', s.disk.free, 'e']], s.disk.total));
        out.push(head('哪里占得多', big.part ? '还在量，稍等几秒…' : '点一下在访达里看'), ...places(big.places, (p) => (ABOUT[p.path] ? toast(ABOUT[p.path]) : reveal(p)), '在访达里看', true));
        if (big.files.length) out.push(head('最大的几个', ''), ...places(big.files, reveal, '在访达里看'));
      } else out.push(wait());
    }
    const b = el('button', 'u-link', open === 'disk' ? '打开系统的储存空间' : '打开活动监视器');
    b.type = 'button';
    const what = open;
    b.onclick = () => void invoke('sys_more', { what }).catch((e) => toast(errText(e)));
    out.push(b);
    more.replaceChildren(...out);
    // up into view, again when the list has come and made it taller
    if (bring) (box.closest('section') ?? box).scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  const wait = () => el('div', 'u-wait', wrong || (open === 'disk' ? '正在量…' : '正在看谁在忙…'));

  async function look() {
    clearTimeout(timer);
    const id = ++run, what = open;
    if (!what) return;
    try {
      if (what === 'disk') {
        // at once what is known, then the whole count
        if (!big) {
          big = { ...(await invoke<Big>('sys_big', { full: false })), part: true };
          if (id !== run) return;
          draw();
        }
        big = await invoke<Big>('sys_big', { full: true });
      }
      else if (early) await early;
      else {
        const [t, s] = await Promise.all([invoke<Top>('sys_top'), invoke<Stats>('sys_stats')]);
        [top, stats] = [t, s];
      }
      wrong = '';
    } catch (e) {
      wrong = errText(e);
    }
    if (id !== run) return;
    if (stats) told(stats);
    draw();
    bring = false;
    if (what !== 'disk') timer = window.setTimeout(() => box.offsetParent && void look(), 2500);
  }
  function show(what: What | null) {
    open = what;
    unfolded = '';
    for (const [k, t] of Object.entries(tile)) (t.b.classList.toggle('on', k === what), t.b.setAttribute('aria-expanded', String(k === what)));
    more.hidden = !what;
    stir();
    if (!what) return void (clearTimeout(timer), run++);
    bring = true;
    draw();
    void look();
  }
  function told(s: Stats) {
    stats = s;
    const cpu = s.cpu.user + s.cpu.sys, mem = (usedMem(s.mem) / s.mem.total) * 100, disk = ((s.disk.total - s.disk.free) / s.disk.total) * 100;
    const put = (t: (typeof tile)[What], v: string, sub: string, share: number, warm: boolean, hot: boolean) => {
      t.v.textContent = v;
      t.s.textContent = sub;
      t.i.style.width = `${share}%`;
      t.i.className = hot ? 'out' : warm ? 'low' : '';
    };
    put(tile.cpu, `${Math.round(cpu)}%`, `${s.cpu.cores.length} 核`, cpu, cpu > 60, cpu > 85);
    put(tile.mem, `${Math.round(mem)}%`, `${(usedMem(s.mem) / 1073741824).toFixed(1)} / ${Math.round(s.mem.total / 1073741824)} GB`, mem, s.mem.pressure >= 2, s.mem.pressure >= 4);
    put(tile.disk, gb(s.disk.free), '可用', disk, disk > 85, disk > 94);
  }
  return {
    told,
    /** details open? */
    reading: () => !!open,
    /** back to the three tiles */
    close: () => open && show(null),
  };
}
