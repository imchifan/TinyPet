// 设置, as a page of the help phone (src/menu.ts; user, 2026-12-15: 设置也改成在手机里面调整，相当于所有内容都在大手机里面操作). Every change is saved at once;
// the pet and chat windows pick it up through `storage` events (and the rest of this window through one sent here: the browser gives none to the
// window that wrote).
// (the chat box, the persona, moods and acting out the AI's work are not offered here, user: 不要出现小黑、表情 / 聊天框有关的内容; those prefs still exist)
import { DEFAULT_PREFS, KEYBOARDS, loadPrefs, PREFS_KEY, savePrefs, type Prefs } from './prefs';
import { loadSettings, saveSettings } from './settings';
import { clickNote, heldLabel, isModKey, keyLabel, modsOf, recorded, sendShortcuts, type Held, type ShortcutKey } from './shortcuts';

type CheckKey = { [K in keyof Prefs]: Prefs[K] extends boolean ? K : never }[keyof Prefs];
type Row =
  | { check: CheckKey; text: string; hint?: string }
  | { slide: 'size' | 'outline'; text: string; hint?: string; ends: [string, string] }
  | { pick: 'keyboard' | 'kbFacing' | 'phoneHold' | 'fps'; grid?: boolean; text: string; hint?: string; from: readonly (readonly [string, string])[] }
  | { keys: ShortcutKey; text: string; hint?: string };

const GROUPS: [string, Row[]][] = [
  ['她的样子', [
    { slide: 'size', text: '大小', ends: ['一半大', '两倍大'] },
    { slide: 'outline', text: '外轮廓描边', hint: '离中间越远，线越粗', ends: ['白色', '深紫'] },
    { pick: 'fps', text: '画面帧数', hint: '动起来时的上限，越低越省电；不动时会自动更低', from: [['30', '最多 30'], ['45', '最多 45'], ['60', '最多 60']] },
  ]],
  ['键盘和手机', [
    { pick: 'keyboard', text: '键盘型号', grid: true, from: KEYBOARDS },
    { pick: 'kbFacing', text: '键盘和鼠标朝向', from: [['her', '朝向她'], ['user', '朝向我']] },
    { pick: 'phoneHold', text: '她用哪只手托手机', hint: '按她自己的左右算', from: [['right', '右手'], ['left', '左手']] },
  ]],
  ['她会做的事', [
    { check: 'typingJoy', text: '你打字快她就开心', hint: '打顺了微笑，打得快就大笑；一直飞快地打会冒汗、累趴，歇一会儿就好' },
    { check: 'combos', text: '常用快捷键有小动作', hint: '⌘C ⌘V ⌘X ⌘Z ⌘S ⌘A；不看你复制了什么' },
    { check: 'smash', text: '你拍键盘时她也跟着砸', hint: '一巴掌同时拍下五个键以上' },
    { check: 'typingBlush', text: '你打字快时她会脸红', hint: '每秒 7 键以上' },
    { check: 'tailTaps', text: '用尾巴敲远处的键' },
    { check: 'sleepy', text: '你不动时她会犯困', hint: '30 秒打瞌睡，90 秒睡着，一动就醒' },
    { check: 'idleBeats', text: '闲着时做随机小动作', hint: '东张西望、伸懒腰…' },
    { check: 'autoQuiet', text: '玩游戏时自动安静', hint: '全屏看视频、放幻灯片也算；要你叫她才回来' },
    { check: 'privacyGuard', text: '你输密码时她捂住眼睛', hint: '这时她也不跟着你敲键盘' },
  ]],
  ['手机', [
    { check: 'pawFollow', text: '小手跟着鼠标走', hint: '指尖在哪就点哪；关掉后用普通鼠标' },
    { check: 'iphoneMirror', text: '插上 iPhone 就显示画面', hint: '只能看不能点，不保存也不上传' },
    { check: 'diary', text: '每天记手帐', hint: '只记次数和时间，不记你打了什么；存在这台电脑里' },
    { check: 'clipHistory', text: '记住最近复制的文字', hint: '只留最近三条，密码不会记；关掉会清空' },
    { check: 'batteryWarn', text: '电量低于 15% 时提醒' },
    { check: 'resetForecast', text: '预测 Codex 下次重置', hint: '数据来自 codex-reset.com，不发送你的用量' },
  ]],
  // (they were only listed; user: 把这里的内容改成用户可以自定义，而不是只能干看着)
  ['快捷键', [
    { keys: 'keyPhone', text: '打开 / 收回手机', hint: '再按一次就收回' },
    { keys: 'keyHide', text: '安静 / 回来', hint: '她藏着时，在哪点都能叫回来' },
  ]],
];
type Tool = { name: string; note: string; what: string; found: boolean; url: string; brew: string };

export function mountSettings({ box, invoke, toast }: { box: HTMLElement; invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>; toast(text: string): void }) {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const paint: (() => void)[] = []; // shows what is saved
  const commit = (patch: Partial<Prefs>) => {
    savePrefs({ ...loadPrefs(), ...patch });
    dispatchEvent(new StorageEvent('storage', { key: PREFS_KEY }));
    for (const p of paint) p();
  };
  const words = (text: string, hint?: string) => {
    const w = el('span', 'w', text);
    if (hint) w.append(el('small', '', hint));
    return w;
  };
  const group = (title: string) => {
    const s = el('section'), list = el('div', 'list');
    const head = el('div', 'sec-head');
    head.append(el('span', '', title));
    s.append(head, list);
    box.append(s);
    return list;
  };

  // a shortcut: click it and a pad opens below: hold the keys you want and let go, or hold a key and click the pad (either button). What is held is
  // shown big, why something can't be used is said right there (the first version only took two modifiers + a letter and cancelled on a click: the user
  // tried several times in vain). Esc, 取消, a click elsewhere or 25 s without anything leave it as it was
  const READY: Record<ShortcutKey, string[]> = { keyPhone: ['Shift+Click', 'ArrowUp+Click', 'Alt+Shift+KeyK'], keyHide: ['Shift+RClick', 'Alt+Shift+KeyH'] };
  let stopRec = () => {};
  function shortcut(r: { keys: ShortcutKey; text: string; hint?: string }) {
    const k = r.keys, d = el('div', 'set tall'), top = el('div', 'top mid'), w = words(r.text, ' '), note = w.querySelector('small')!;
    const ks = el('span', 'keys'), b = el('button', 'keycap'), x = el('button', 'keyx', '✕');
    b.type = x.type = 'button';
    b.title = '点一下来修改';
    x.title = '不用快捷键';
    x.setAttribute('aria-label', '不用快捷键');
    ks.append(b, x);
    top.append(w, ks);
    const ed = el('div', 'rec'), pad = el('button', 'pad'), big = el('b'), sub = el('span'), ready = el('div', 'chips'), no = el('button', 'chip', '取消');
    pad.type = no.type = 'button';
    pad.append(big, sub);
    ed.append(pad, ready);
    ed.hidden = true;
    d.append(top, ed);
    const show = () => {
      const s = loadPrefs()[k];
      b.textContent = keyLabel(s) || '点这里设置';
      b.classList.toggle('empty', !s);
      x.hidden = !s;
      note.textContent = clickNote(s) || r.hint || '';
      note.hidden = !note.textContent;
    };
    const save = async (key: string) => {
      stopRec();
      try {
        await sendShortcuts(invoke, { ...loadPrefs(), [k]: key });
      } catch (e) {
        toast(String(e).replace(/^Error:\s*/, ''));
        return;
      }
      commit({ [k]: key } as Partial<Prefs>);
      toast(key ? '已改成 ' + keyLabel(key) : '已去掉这个快捷键');
    };
    for (const s of READY[k]) {
      const c = el('button', 'chip', keyLabel(s));
      c.type = 'button';
      c.onclick = () => void save(s);
      ready.append(c);
    }
    ready.append(no);
    no.onclick = () => stopRec();
    pad.oncontextmenu = (e) => e.preventDefault();
    function record() {
      stopRec();
      const held: Held = { mods: [], key: null };
      let timer = 0, done = false, most: Held = { mods: [], key: null }; // (most: the fullest it got, for when the keys come up one by one)
      const say = (t = '', bad = false) => {
        const l = heldLabel(held);
        big.textContent = l || '按住想用的键';
        sub.textContent = t || (l ? ('key' in recorded(held, null) ? '松开就存好，或者在这里点一下鼠标' : '按住别放，在这里点一下鼠标') : '再松开；或者按住一个键，在这里点左键或右键');
        pad.classList.toggle('bad', bad);
        pad.classList.toggle('on', !!l);
      };
      const wait = () => (clearTimeout(timer), (timer = window.setTimeout(() => stopRec(), 25000)));
      const take = (h: Held, click: 'Click' | 'RClick' | null) => {
        const got = recorded(h, click);
        if ('why' in got) {
          most = { mods: [], key: null };
          held.key = null;
          held.mods = [];
          return say(got.why, true);
        }
        done = true;
        big.textContent = keyLabel(got.key);
        sub.textContent = '好了';
        // (a moment later: the app must still be deaf to shortcuts while the button / keys of this very one come up)
        window.setTimeout(() => void save(got.key), 160);
      };
      const down = (e: KeyboardEvent) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat || done) return;
        wait();
        if (e.code === 'Escape') return stopRec();
        held.mods = modsOf(e);
        if (!isModKey(e.code)) held.key = e.code;
        most = { mods: [...held.mods], key: held.key };
        say();
        // (macOS sends no key-up for a key pressed with ⌘)
        if (held.key && e.metaKey) take(most, null);
      };
      const up = (e: KeyboardEvent) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (done) return;
        if (most.key ? e.code === most.key || isModKey(e.code) : most.mods.length && !modsOf(e).length) take(most, null);
      };
      const press = (e: PointerEvent) => {
        if (done) return e.stopImmediatePropagation();
        if (!ed.contains(e.target as Node)) return stopRec();
        if (!pad.contains(e.target as Node)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        wait();
        const h = { mods: modsOf(e), key: held.key };
        done = true; // (the keys coming up now are no shortcut of their own)
        addEventListener('pointerup', () => ((done = false), take(h, e.button === 2 ? 'RClick' : 'Click')), { capture: true, once: true });
      };
      const off = () => stopRec();
      stopRec = () => {
        stopRec = () => {};
        clearTimeout(timer);
        removeEventListener('keydown', down, true);
        removeEventListener('keyup', up, true);
        removeEventListener('pointerdown', press, true);
        removeEventListener('blur', off);
        ed.hidden = true;
        b.classList.remove('rec');
        void invoke('shortcuts_pause', { on: false }).catch(() => {});
      };
      void invoke('shortcuts_pause', { on: true }).catch(() => {}); // the old ones would fire, or swallow the keys
      addEventListener('keydown', down, true);
      addEventListener('keyup', up, true);
      addEventListener('pointerdown', press, true);
      addEventListener('blur', off);
      b.classList.add('rec');
      ed.hidden = false;
      say();
      wait();
      (document.activeElement as HTMLElement | null)?.blur?.();
      ed.scrollIntoView({ block: 'nearest' });
    }
    b.onclick = () => (ed.hidden ? record() : stopRec());
    x.onclick = () => void save('');
    paint.push(show);
    return d;
  }

  function row(r: Row) {
    if ('check' in r) {
      const l = el('label', 'set'), c = el('input');
      c.type = 'checkbox';
      c.className = 'sw';
      c.onchange = () => commit({ [r.check]: c.checked } as Partial<Prefs>);
      paint.push(() => (c.checked = loadPrefs()[r.check]));
      l.append(words(r.text, r.hint), c);
      return l;
    }
    if ('keys' in r) return shortcut(r);
    const d = el('div', 'set tall');
    if ('pick' in r) {
      const chips = el('div', r.grid ? 'chips grid3' : 'chips');
      for (const [id, name] of r.from) {
        const b = el('button', 'chip', name);
        b.type = 'button';
        b.onclick = () => commit({ [r.pick]: id } as Partial<Prefs>);
        paint.push(() => b.classList.toggle('on', loadPrefs()[r.pick] === id));
        chips.append(b);
      }
      d.append(words(r.text, r.hint), chips);
    } else {
      // −100…100, 0 in the middle = as it comes; saved when you let go, the number follows while you drag
      const top = el('div', 'top'), v = el('button', 'v'), s = el('input'), ends = el('div', 'ends');
      v.type = 'button';
      v.title = '回到 0（默认）';
      s.type = 'range';
      s.min = '-100';
      s.max = '100';
      const get = () => (r.slide === 'size' ? loadSettings().size : loadPrefs().outline);
      const show = (n: number) => (v.textContent = n ? (n > 0 ? '+' : '') + n + ' · 归零' : '默认');
      const set = (n: number) => {
        if (r.slide === 'size') (saveSettings({ ...loadSettings(), size: n }), paint.forEach((p) => p()));
        else commit({ outline: n });
      };
      s.oninput = () => show(+s.value);
      s.onchange = () => set(Math.abs(+s.value) < 4 ? 0 : +s.value);
      v.onclick = () => set(0);
      paint.push(() => ((s.value = String(get())), void show(get())));
      top.append(words(r.text, r.hint), v);
      ends.append(el('span', '', r.ends[0]), el('span', '', r.ends[1]));
      d.append(top, s, ends);
    }
    return d;
  }
  // what is about Codex is shown where there is Codex; elsewhere one line says what it would bring
  let aboutReset: HTMLElement | null = null;
  const without = el('div', 'set');
  for (const [title, rows] of GROUPS) {
    const list = group(title);
    for (const r of rows) {
      const e = row(r);
      list.append(e);
      if ('check' in r && r.check === 'resetForecast') ((aboutReset = e), list.append(without));
    }
  }
  {
    const b = el('button', 'chip', '官网');
    b.type = 'button';
    b.onclick = () => void invoke('open_target', { target: 'https://chatgpt.com/download' }).catch((e) => toast(String(e)));
    without.append(words('和 Codex 一起用', '没找到 ChatGPT 桌面版。装上并登录后，会多出 Codex 额度、问 G娘、把文件交给 Codex；不装也不影响别的'), b);
  }

  // which open-source converters are installed (src-tauri/src/convert.rs); nothing is downloaded or installed from here
  const conv = group('格式转换');
  conv.append(el('p', 'note', '把文件拖给她就能转。装了下面这些开源工具会自动用上，效果更好；她不会自己下载安装。'));
  const tools = el('div');
  conv.append(tools);
  async function showTools() {
    const list = await invoke<Tool[]>('convert_tools').catch(() => [] as Tool[]);
    tools.replaceChildren(...list.map((t) => {
      const d = el('div', 'set');
      d.append(words(t.name, t.what + (t.found ? '' : ' · ' + t.brew)));
      if (t.found) d.append(el('span', 'v ok', t.note || '已安装'));
      else {
        const b = el('button', 'chip', '官网');
        b.type = 'button';
        b.onclick = () => void invoke('open_target', { target: t.url }).catch((e) => toast(String(e)));
        d.append(b);
      }
      return d;
    }));
  }

  const reset = el('button', 'chip reset', '全部恢复默认');
  reset.type = 'button';
  let sure = 0;
  reset.onclick = () => {
    if (!sure) {
      reset.textContent = '再点一次，全部恢复默认';
      sure = window.setTimeout(() => ((sure = 0), (reset.textContent = '全部恢复默认')), 2600);
      return;
    }
    clearTimeout(sure);
    sure = 0;
    reset.textContent = '全部恢复默认';
    // only what this page shows
    const keys = GROUPS.flatMap(([, rows]) => rows.flatMap((r) => ('check' in r ? [r.check] : 'pick' in r ? [r.pick] : 'keys' in r ? [r.keys] : 'slide' in r && r.slide === 'outline' ? ['outline' as const] : [])));
    saveSettings({ ...loadSettings(), size: 0 });
    commit(Object.fromEntries(keys.map((k) => [k, DEFAULT_PREFS[k]])) as Partial<Prefs>);
    toast('已恢复默认');
  };
  box.append(reset);

  // TinyPet itself: where it lies, and taking it away again (src-tauri/src/own.rs)
  const own = group('TinyPet');
  const ownRow = (text: string, hint: string, label: string, run: () => void, cls = 'chip') => {
    const d = el('div', 'set'), b = el('button', cls, label);
    b.type = 'button';
    b.onclick = run;
    d.append(words(text, hint), b);
    return d;
  };
  const bye = el('div', 'bye'), all = el('label'), data = el('input');
  const askBye = (on: boolean) => {
    bye.hidden = !on;
    data.checked = false;
    if (on) bye.scrollIntoView({ block: 'nearest' });
  };
  data.type = 'checkbox';
  all.append(data, '手帐、倒数日、设置和签名也一起移走');
  const no = el('button', 'chip', '取消'), yes = el('button', 'chip danger', '确定卸载'), two = el('div', 'two');
  no.type = yes.type = 'button';
  no.onclick = () => askBye(false);
  yes.onclick = () => {
    yes.disabled = true;
    void invoke('own_uninstall', { data: data.checked }).catch((e) => (toast(String(e)), (yes.disabled = false)));
  };
  two.append(no, yes);
  bye.append(el('p', '', 'TinyPet 会移到废纸篓，然后退出。想反悔，可以从废纸篓里放回去。'), all, two);
  bye.hidden = true;
  own.append(
    ownRow('TinyPet 的位置', '在访达里显示这个程序', '打开', () => void invoke('own_reveal').catch((e) => toast(String(e)))),
    ownRow('卸载 TinyPet', '', '卸载', () => askBye(bye.hidden), 'chip danger'),
    bye,
  );

  // who made what (the art's licence asks for it to be said)
  const about = el('div', 'about'), link = (text: string, url: string) => {
    const b = el('button', '', text);
    b.type = 'button';
    b.onclick = () => void invoke('open_target', { target: url }).catch((e) => toast(String(e)));
    return b;
  };
  const ver = el('b', '', 'TinyPet');
  void import('@tauri-apps/api/app').then((a) => a.getVersion()).then((v) => (ver.textContent = `TinyPet ${v}`), () => {});
  const line = (...l: (string | HTMLElement)[]) => { const p = el('p'); p.append(...l); return p; };
  about.append(
    line(ver),
    line('G娘立绘来自 ', link('CrossPet', 'https://github.com/lokicorvus/crosspet'), '，角色设计「御姐白龙」ZipZipPipe，', link('CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/'), '，不可商用；本应用改动了眼睛、手和尾巴'),
    line('桌宠外壳源自 ', link('KuroCat', 'https://github.com/qianyiai/KuroCat'), '（MIT）'),
  );
  box.append(about);

  return {
    /** is there Codex on this Mac */
    codex(on: boolean) {
      if (aboutReset) aboutReset.hidden = !on;
      without.hidden = on;
    },
    /** the page is left */
    leave: () => (stopRec(), askBye(false)),
    /** the page is shown */
    show() {
      for (const p of paint) p();
      void showTools();
    },
  };
}
