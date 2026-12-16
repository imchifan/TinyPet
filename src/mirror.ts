// The real iPhone in the big phone's screen while it hangs on the charging cable (user, 2026-12-15). The picture itself is a system
// video layer UNDER this page (src-tauri/src/mirror.m), so the page only opens a hole for it: `#mirror` is the shell's rim around a see-
// through screen, `.veil` a black sheet over it that hides every change of size. Only to look at; macOS passes no touches on.
import { icon } from './icons';

type Told = { kind: 'devices' | 'live' | 'gone' | 'auth'; on: boolean; w: number; h: number };
type State = { connected: boolean; open?: boolean; auth: number; host: string };
interface Deps {
  phone: HTMLElement;
  row: HTMLElement;
  invoke: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  toast: (text: string) => void;
  /** the big phone has finished unfolding in this many ms (0: it is open; null: it is shut) */
  opensIn: () => number | null;
  auto: () => boolean;
  makeRow: (ic: string, text: string, note: string, run: () => void) => HTMLElement;
  close: () => void;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createMirror(d: Deps) {
  const { phone } = d;
  const root = document.createElement('div');
  root.id = 'mirror';
  root.innerHTML = '<div class="veil"></div><div class="rim"></div><div class="hud"></div>';
  phone.append(root);
  const veil = root.querySelector<HTMLElement>('.veil')!, hud = root.querySelector<HTMLElement>('.hud')!;
  const button = (ic: string, text: string, run: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.append(icon(ic), text);
    b.onclick = run;
    hud.append(b);
  };
  button('app', '助手面板', () => void back(true));
  button('x', '关闭', () => d.close());

  let state: State = { connected: false, auth: 0, host: '' };
  // the user went back to the panel: it stays there until the cable is plugged in again (or the row is clicked)
  let stay = false, starting = false, on = false, run = 0, size = { w: 0, h: 0 }, idle = 0, slow = 0;

  const fade = (to: number, ms: number) => veil.animate([{ opacity: getComputedStyle(veil).opacity }, { opacity: to }], { duration: ms, fill: 'forwards', easing: 'ease-out' });
  /** the shell grows / shrinks from the size it had to the one the window has now */
  function morph(w: number, h: number) {
    const b = { w: phone.offsetWidth, h: phone.offsetHeight };
    if (Math.abs(b.w - w) + Math.abs(b.h - h) < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    phone.style.transformOrigin = '50% 50%';
    phone.animate([{ transform: `scale(${w / b.w}, ${h / b.h})` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.25,.8,.3,1)' });
  }
  /** resolves when the page has the window's new size */
  const resized = (w0: number, h0: number) =>
    new Promise<void>((done) => {
      const t0 = performance.now();
      const look = () => (innerWidth !== w0 || innerHeight !== h0 || performance.now() - t0 > 160 ? done() : void setTimeout(look, 8));
      look();
    });

  function render() {
    d.row.replaceChildren();
    d.row.hidden = !state.connected;
    if (!state.connected) return;
    const note = starting ? '正在连接…' : state.auth === 3 ? '看它的画面' : state.auth === 0 ? '点这里显示画面' : '需要允许摄像头';
    d.row.append(d.makeRow('phone', 'iPhone 已连接', note, () => void clicked()));
  }
  async function clicked() {
    stay = false;
    if (state.auth === 3) return start();
    if (state.auth === 0) {
      d.toast(state.host && state.host !== 'TinyPet' ? `弹窗写的是「${state.host}」（它启动了 TinyPet），点允许` : 'macOS 会问能不能用摄像头，点允许');
      return d.invoke<void>('mirror_ask').catch(() => {});
    }
    d.toast(`在「摄像头」里打开「${state.host || 'TinyPet'}」，再点一次`);
    await wait(1500);
    void d.invoke('sys_action', { name: 'camera_settings' }).catch(() => {});
  }
  async function start() {
    if (starting || on) return;
    starting = true;
    render();
    window.clearTimeout(slow);
    slow = window.setTimeout(() => starting && d.toast('还没收到画面：解锁 iPhone，弹出「信任此电脑」时点信任'), 6000);
    try {
      await d.invoke('mirror_start');
    } catch (e) {
      starting = false;
      d.toast(String(e).replace(/^Error:\s*/, ''));
      render();
    }
  }
  /** the first picture is there, or the iPhone was turned */
  async function live(w: number, h: number) {
    if (on && w === size.w && h === size.h) return;
    const id = ++run, left = d.opensIn();
    if (left === null) return;
    if (left) await wait(left); // let it unfold first
    if (id !== run || d.opensIn() === null) return;
    starting = false;
    window.clearTimeout(slow);
    size = { w, h };
    on = true;
    render();
    const w0 = phone.offsetWidth, h0 = phone.offsetHeight, iw = innerWidth, ih = innerHeight;
    root.classList.add('on');
    await fade(1, 130).finished.catch(() => {});
    if (id !== run) return;
    phone.classList.add('mirror'); // the panel steps aside: now the screen is see-through behind the veil
    try {
      await d.invoke('mirror_show', { w, h });
    } catch {
      return void back(false);
    }
    await resized(iw, ih);
    if (id !== run) return;
    morph(w0, h0);
    await wait(120);
    if (id === run) (fade(0, 260), peek());
  }
  /** to the panel: the user's choice (it stays), or the cable is gone */
  async function back(chosen: boolean) {
    if (chosen) stay = true;
    starting = false;
    if (!on) return render();
    const id = ++run;
    on = false;
    await fade(1, 130).finished.catch(() => {});
    if (id !== run) return;
    const w0 = phone.offsetWidth, h0 = phone.offsetHeight, iw = innerWidth, ih = innerHeight;
    await d.invoke('mirror_stop').catch(() => {});
    await d.invoke('mirror_panel').catch(() => {});
    await resized(iw, ih);
    if (id !== run) return;
    phone.classList.remove('mirror');
    morph(Math.min(w0, innerWidth - 18), Math.min(h0, innerHeight - 20));
    render();
    await fade(0, 240).finished.catch(() => {});
    if (id === run) root.classList.remove('on');
  }
  // the two buttons come with the mouse and go when it rests
  function peek() {
    root.classList.add('hud-on');
    window.clearTimeout(idle);
    idle = window.setTimeout(() => !hud.matches(':hover') && root.classList.remove('hud-on'), 1800);
  }
  root.addEventListener('pointermove', peek);
  root.addEventListener('pointerleave', () => root.classList.remove('hud-on'));

  async function refresh(opened = false) {
    state = await d.invoke<State>('mirror_state').catch(() => state);
    if (!state.connected) stay = false;
    render();
    if (opened && state.open && state.connected && state.auth === 3 && d.auto() && !stay && d.opensIn() !== null) void start();
  }
  return {
    root,
    /** the phone unfolds: with an iPhone on the cable it goes on to show that */
    opened: () => void refresh(true),
    /** it folds shut now: a dark screen, then the panel as it was */
    folding() {
      run++;
      starting = false;
      render();
      window.clearTimeout(slow);
      for (const a of veil.getAnimations()) a.cancel();
      root.classList.remove('on', 'hud-on');
      if (!on) return;
      on = false;
      phone.classList.remove('mirror');
      phone.classList.add('asleep');
      window.setTimeout(() => phone.classList.remove('asleep'), 340);
    },
    told(t: Told) {
      if (t.kind === 'live') return void live(t.w, t.h);
      if (t.kind === 'gone') return (d.toast('iPhone 的画面断开了'), void back(false));
      if (t.kind === 'auth') return void (t.on ? refresh().then(() => void (d.opensIn() !== null && start())) : refresh().then(() => d.toast('没有允许，画面显示不了')));
      if (!t.on) void back(false);
      void refresh(t.on && d.opensIn() !== null);
    },
    /** browser preview */
    fake: (s: State) => ((state = s), render()),
  };
}
