// TinyPet main window: 小黑 sits on the desktop, follows the cursor with her eyes and types along with you.
import { createXiaohei, type Mode, type Pose, type Wear } from './pet/xiaohei.js';
import { inTauri, loadSettings, saveSettings, sizeOf } from './settings';
import type { PetAction } from './chat';
import { createMind } from './pet/mind';
import { createProps } from './pet/props';
import { createVanish } from './vanish';
import { createRecorder } from './diary';
import { DEFAULT_PREFS, loadPrefs, outlineOf, savePrefs, watchPrefs } from './prefs';
import { clickOnHer, openHint, sendShortcuts } from './shortcuts';
import { loadTimers, removeTimer, addTimer, TIMERS_KEY, type Timer } from './timers';

const canvas = document.getElementById('pet') as HTMLCanvasElement;
const bubble = document.getElementById('bubble') as HTMLDivElement;
/** height of the strip above her head for the activity tag (CSS --label-h) */
const LABEL_H = 28;
const pet = createXiaohei(canvas, { direct: true, pin: true });
const settings = loadSettings();
pet.setPose(settings.pose);
pet.setMode(settings.mode);
pet.start();

addEventListener('resize', () => pet.resize());
const vanish = createVanish(pet, canvas);
if (import.meta.env.DEV) Object.assign(window, { __pet: pet, __vanish: vanish }); // handy for debugging in the devtools

let bubbleTimer = 0;
function say(text: string, ms = 6000) {
  bubble.textContent = text;
  bubble.hidden = false;
  clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(() => (bubble.hidden = true), ms);
}

function setPose(p: Pose) {
  pet.setPose(p);
  settings.pose = p;
  saveSettings(settings);
}

// ---------- pointer on the pet itself: click = a pat, ⇧ + click = the help phone, drag = move the window ----------
let down: { x: number; y: number; id: number; ox: number; oy: number } | null = null;
let dragging = false;
let startDrag: (x: number, y: number) => void = () => {};
// ⇧ + click opens and folds the help phone (user, 2026-12-15: 双击不要了); what a plain click does depends on where on her it lands (mind.clicked)
// 手帐: counts what happens here (src/diary.ts); it can read and write its file only in the app
let diaryHost: { load(): Promise<string>; save(json: string, wipe?: boolean): Promise<unknown>; show(json: string): void } | null = null;
const diary = createRecorder({ on: () => prefs.diary, load: () => diaryHost!.load(), save: (j) => diaryHost!.save(j) });
let toggleMenu: () => void = () => void window.open('menu.html', 'menu', 'width=300,height=480');

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  dragging = false; // (a native drag can swallow the pointerup: without this the next drag was ignored)
  down = { x: e.clientX, y: e.clientY, id: e.pointerId, ox: e.offsetX, oy: e.offsetY };
});
canvas.addEventListener('pointermove', (e) => {
  if (!down || dragging) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) {
    dragging = true;
    startDrag(down.ox, down.oy);
  }
});
canvas.addEventListener('pointerup', (e) => {
  if (down && !dragging) {
    mind.touched(false); // (wakes her)
    // a shortcut like ⇧ + click, which counts only on her (src/shortcuts.ts)
    const does = clickOnHer(prefs.keyPhone, 'Click', e) ? 'phone' : clickOnHer(prefs.keyHide, 'Click', e) ? 'hide' : null;
    if (does && pet.partAt(down.ox, down.oy)) {
      down = null;
      if (does === 'hide') nap();
      else toggleMenu();
      return;
    }
    // head → happy, body → shy, a key of her keyboard → she types it (user, 2026-12-15; mind.clicked), at once: there is no double click any more
    const part = pet.partAt(down.ox, down.oy)?.part;
    if (part === 'head') diary.count('pats');
    else if (part === 'body') diary.count('pokes');
    mind.clicked(down.ox, down.oy);
  }
  down = null;
  dragging = false;
});

// ---------- what the chat box asks of her: act out the AI's work, show a mood… ----------
// her inner life: idle fidgets, dozing, and acting out the AI's work (see pet/mind.ts)
// plain mode for GPT: her art doesn't fit the drawn props / tag / statue (user, 2026-12-14), so they are off
const SIMPLE = true;
const props = SIMPLE ? undefined : createProps(document.getElementById('fx') as HTMLCanvasElement, pet, canvas);
// once (user, 2026-12-15: 只有按住 ⇧ 点她、单击才会打开手机，双击不要了)
// and 把⇧ +右键改成自动安静和回来
if (localStorage.getItem('tinypet-key-click') !== '3') {
  const p = loadPrefs();
  savePrefs({ ...p, keyPhone: localStorage.getItem('tinypet-key-click') === '2' ? p.keyPhone : DEFAULT_PREFS.keyPhone, keyHide: p.keyHide || DEFAULT_PREFS.keyHide });
  localStorage.setItem('tinypet-key-click', '3');
}
let prefs = loadPrefs();
pet.setTailTaps(prefs.tailTaps);
pet.setTypingJoy(prefs.typingJoy);
pet.setOutline(...outlineOf(prefs.outline));
pet.setKeyboard(prefs.keyboard);
pet.setKbFacing(prefs.kbFacing);
pet.setMost(+prefs.fps);
pet.phoneHold(prefs.phoneHold);
// a long keyboard widens the canvas to the right (renderer box); the window follows (set up below)
const boxW = () => { const b = pet.box(); return b[2] - b[0]; };
let onBoxChange = () => {};
watchPrefs((p) => {
  const bw = boxW();
  pet.setKeyboard(p.keyboard);
  pet.setKbFacing(p.kbFacing);
  pet.setMost(+p.fps);
  pet.phoneHold(p.phoneHold);
  // (a shorter board: the window gets narrower only when the light has run over the old one)
  const d = boxW() - bw;
  if (d) window.setTimeout(() => onBoxChange(), d < 0 ? 700 : 0);
  prefs = p;
  pet.setTailTaps(p.tailTaps);
  pet.setTypingJoy(p.typingJoy);
  pet.setOutline(...outlineOf(p.outline));
  if (!p.privacyGuard) mind.privacy(false);
});
const mind = createMind({
  pet,
  props,
  simple: () => SIMPLE,
  label: document.getElementById('act') as HTMLElement,
  baseMode: () => settings.mode,
  basePose: () => settings.pose,
  options: () => prefs,
});
if (import.meta.env.DEV) Object.assign(window, { __mind: mind });
let moodTimer = 0;
function petAction(a: PetAction) {
  if (a.kind === 'activity') mind.push(a.activity, a.label);
  else if (a.kind === 'auto') pet.setAuto(a.on);
  else if (a.kind === 'pat') pet.pat();
  else if (a.kind === 'poke') pet.poke();
  else if (a.kind === 'smash') pet.smash();
  else if (a.kind === 'expr') pet.expr(a.name);
  else if (a.kind === 'dizzy' || a.kind === 'held') {
    // the 表情 / 动作 window's preview of being dragged (shy) or shaken (dizzy)
    pet.held(true);
    if (a.kind === 'dizzy') pet.dizzy(true);
    window.setTimeout(() => (pet.dizzy(false), pet.held(false)), 2600);
  }
  else if (a.kind === 'key') {
    mind.key(a.label);
    window.setTimeout(() => mind.keyUp(a.label), 90);
  } else if (a.kind === 'click') mind.click(a.button);
  else if (a.kind === 'phone') pet.phone(a.on);
  else if (a.kind === 'pad') (pet.sleepy(0), pet.pad(a.on));
  else if (a.kind === 'padHand') pet.phoneHand(a.x, a.y);
  else if (a.kind === 'phoneHand') pet.phoneHand(a.x, a.y);
  else if (a.kind === 'phoneTap') pet.phoneTap();
  else if (a.kind === 'joy') pet.joyDemo(a.tier, a.open, a.ms);
  else if (a.kind === 'sleepy') mind.sleepDemo(a.level, a.ms);
  else if (a.kind === 'cover') mind.coverDemo();
  else if (a.kind === 'phoneAt') pet.phoneAt(a.dx, a.dy);
  else if (a.kind === 'diary') {
    if (a.do === 'note') diary.note(a.day, a.text);
    else if (a.do === 'tear') diary.tear(a.day);
    else if (a.do === 'count') diary.count(a.what);
    if (a.do === 'tear' && !a.day) void diaryHost?.save(diary.text(), true);
    if (a.do !== 'ask') void diary.flush();
    if (a.do !== 'count') diaryHost?.show(diary.text());
  } else if (a.kind === 'leave') vanish.leave(); // (windows.rs hides the window when she is gone)
  else if (a.kind === 'arrive') vanish.arrive();
  else if (a.kind === 'screenshot') void screenshot();
  else if (a.kind === 'shots') void playShots(a.paths, a.freed);
  else if (a.kind === 'mood') {
    clearTimeout(moodTimer);
    pet.setMode(a.mood);
    moodTimer = window.setTimeout(() => pet.getMode() === a.mood && pet.setMode(settings.mode), a.ms);
  }
}

// ---------- 清理桌面截图 (confirmed in the help panel): her tail slaps the delete key and they are all gone at once (user, 2026-12-16: 瞬间清理完, 现在的过程动画有点杂; a snap of
// her fingers was 很奇怪; before that a suitcase, flying pictures and two dragons: art-source/old-shots)
/** set by bootTauri */
interface ShotsHost {
  call<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  pill(p: [string, string] | null, replace?: boolean): void;
}
let shotsHost: ShotsHost | null = null;
async function screenshot() {
  const host = shotsHost;
  if (!host) return;
  let ok = true;
  await host.call('sys_action', { name: 'screenshot' }).catch(() => (ok = false));
  host.pill(ok ? ['📸 G娘 · 全屏截图已复制，可以直接粘贴', 'done'] : ['⚠️ G娘 · 没截成，看看「屏幕录制」权限', 'fail']);
  window.setTimeout(() => host.pill(null), ok ? 3000 : 7000);
}
let shotsRun = false;
async function playShots(paths: string[], freed: string) {
  const host = shotsHost, n = paths.length;
  if (!host || !n || shotsRun) return;
  shotsRun = true;
  const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
  let gone = 0, failed = '';
  try {
    await Promise.all([host.call('shots_begin'), wait(420)]); // (the phone folds away first)
    // (a hair early: Finder takes a moment to take the icons away)
    const ms = pet.wipe();
    await wait(Math.max(0, ms - 120));
    gone = await host.call<number>('shots_take', { paths });
    if (ms && gone) window.setTimeout(() => pet.expr('happy', 1500), 260);
  } catch (e) {
    failed = String(e);
  }
  if (gone) diary.count('shots', gone);
  host.pill(gone >= n ? [`✅ G娘 · ${n} 张截图进废纸篓了${freed ? `，共 ${freed}` : ''}`, 'done'] : [`⚠️ G娘 · 清了 ${gone} 张，${n - gone} 张没清掉${failed ? '：' + failed : ''}`, gone ? 'ask' : 'fail'], true);
  window.setTimeout(() => host.pill(null), gone >= n ? 4500 : 9000);
  shotsRun = false;
}

// 'quiet for a while' from the quick menu: she hides and comes back by herself (the tray brings her back earlier)
let nap: () => void = () => {}; // 安静: gone until she is called back

if (inTauri()) void bootTauri();
else bootBrowser();

// ---------- plain browser (npm run dev, opened in a normal tab) ----------
function bootBrowser() {
  document.body.classList.add('browser');
  addEventListener('pointermove', (e) => mind.cursor(e.clientX, e.clientY - LABEL_H));
  addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey) return;
    mind.key(keyLabel(e.key));
  });
  addEventListener('keyup', (e) => mind.keyUp(keyLabel(e.key)));
  addEventListener('pointerdown', (e) => e.target === document.body && mind.click(e.button === 2 ? 'right' : 'left'));
  say('浏览器预览：移动鼠标、敲键盘、单击头部（开心）、身子（害羞）或键盘（敲那个键）、按住 ⇧ 点她打开手机。聊天框在 /chat.html，设置和表情在 /menu.html', 8000);
}

function keyLabel(k: string): string | null {
  if (k === 'Enter') return '↵';
  if (k === 'Shift') return '⇧';
  if (k === ' ') return ' ';
  return k.length === 1 ? k.toUpperCase() : null;
}

// ---------- desktop (Tauri) ----------
async function bootTauri() {
  const { getCurrentWindow, LogicalSize, PhysicalPosition, availableMonitors, primaryMonitor } = await import('@tauri-apps/api/window');
  const { emitTo, listen } = await import('@tauri-apps/api/event');
  const { invoke } = await import('@tauri-apps/api/core');
  const { Menu } = await import('@tauri-apps/api/menu');
  const win = getCurrentWindow();

  // geometry of this window in physical screen pixels, to map the global cursor into the canvas
  let origin = await win.outerPosition();
  let scale = await win.scaleFactor();
  const refreshGeometry = async () => {
    origin = await win.outerPosition();
    scale = await win.scaleFactor();
  };

  // picked up and dragged (user): once a drag has gone on for 0.3 s the keyboard and mouse go at once, a shy blush, eyes on
  // you; she settles back to her desk (the keyboard and mouse ease back in) 1 s after the window last moved (user). Shaking her left and right (two reversals of at least 30 pt
  // within a second) makes her dizzy until the shaking stops.
  let heldOn = false;
  let endTimer = 0;
  let dizzyTimer = 0;
  // left-right-left-right, or the other way round (user: 改成左右来回判定为“左-右-左-右”或“右-左-右-左”): four strokes of at least 30 pt, so three
  // turns, within SHAKE_IN ms. from: where the present stroke began
  const SHAKE_IN = 1500;
  let shake = { dir: 0, from: 0, ext: 0, flips: [] as number[], peak: 0 };
  // dizziness builds with how fast you shake her: every reversal adds 0.5 s + 1 s per 700 pt/s of the swing's top speed,
  // up to 3 s ahead (user); it lasts after she is put down (user: 速度越快…眩晕时长更久)
  let dizzyUntil = 0, heldSince = 0;
  const dizzyFor = (ms: number) => {
    if (!pet.isDizzy()) diary.count('dizzy');
    dizzyUntil = performance.now() + ms;
    pet.dizzy(true);
    clearTimeout(dizzyTimer);
    dizzyTimer = window.setTimeout(() => pet.dizzy(false), ms);
  };
  let lastMove = { x: 0, t: 0 };
  let lastX = origin.x;
  let dragAt = -1; // when the current drag began (−1: not dragging)
  let movedSinceDrag = false;
  let moveTimer = 0;
  const dragTick = () => {
    clearTimeout(moveTimer);
    moveTimer = window.setTimeout(() => (leftDown ? dragTick() : (dragAt = -1)), 800); // no move for 0.8 s and the button is up: that drag is over
  };
  // while you drag her (by any part) she leaves your mouse alone, and a moment longer after you let go. `tp-unclick` ends it;
  // the timer is only for when that event never comes
  let leftDown = false;
  let quietTimer = 0;
  const dragQuiet = (on: boolean) => {
    clearTimeout(quietTimer);
    pet.dragging(on);
    if (on) quietTimer = window.setTimeout(() => dragQuiet(false), leftDown ? 10_000 : 1500);
  };
  const setHeld = (on: boolean) => {
    if (on === heldOn) return;
    heldOn = on;
    const t = performance.now();
    if (on) heldSince = t;
    // shaken dizzy: she gets over it the more slowly the longer you dragged her, 3 s at most (user)
    else if (dizzyUntil > t) dizzyFor(Math.min(3000, Math.max(dizzyUntil - t, (t - heldSince) * 0.3)));
    // (she keeps her keyboard and mouse while you drag her, user: 拖拽的时候就不要把键盘和鼠标去掉了; only lying against a screen edge is without)
    pet.held(on);
    if (!on) void putDown();
    // (put back at her desk she stays dizzy until it wears off — see shook())
  };
  const keepHeld = (ms: number) => {
    setHeld(true);
    clearTimeout(endTimer);
    // (still pressed but not moving: she is still held)
    endTimer = window.setTimeout(() => (leftDown ? keepHeld(500) : setHeld(false)), ms);
  };
  // put down against a screen edge (user, like KuroCat's 大肥鱼): she lies against it, turned 90°, only her head peeking
  // in with her paws gripping the edge; the window slides so the edge cuts her at the neck. Dragged away: upright again.
  let edge: 'left' | 'right' | null = null;
  let leanTimer = 0;
  // She takes the edge pose once the outermost point of her figure on that side (the wing tip) touches the screen's edge (user: 对左右的吸附判定改成人物身形的最右边或
  // 最左边是否触碰到了; before that her eye had to reach it, at the very first the window only had to be near). A very hard knock doesn't count, an ordinary drag and
  // a lesser knock do. The window stays where it is: she turns and glides over to the edge by herself (pet.edgeTo), and keeps to it while you move on.
  // Pulled clear of it she turns back. Works whatever you grabbed her by.
  let mons: { x: number; y: number; w: number; h: number; top: number }[] = []; // (top: below the menu bar)
  const screens = (l: Awaited<ReturnType<typeof availableMonitors>>) => l.map((m) => ({ x: m.position.x, y: m.position.y, w: m.size.width, h: m.size.height, top: m.workArea?.position.y ?? m.position.y }));
  let edgeWant: 'left' | 'right' | null = null; // the pose she is in
  let edgeAt: 'left' | 'right' | null = null; // which side touches right now
  let edgeTimer = 0;
  let edgeLine = 0; // where that edge is (physical px)
  function hidden(): 'left' | 'right' | null {
    const y = origin.y + (innerHeight / 2) * scale;
    for (const side of ['left', 'right'] as const) {
      const x = origin.x + pet.sideX(side)[(edgeWant ?? edge) === side ? 1 : 0] * scale;
      for (const m of mons) {
        if (y < m.y || y >= m.y + m.h) continue;
        const e = side === 'left' ? m.x : m.x + m.w, past = side === 'left' ? e - x : x - e;
        // (only an outer edge: beside another screen she just goes over to it)
        if (past >= 0 && past < innerWidth * scale && !mons.some((o) => o !== m && y >= o.y && y < o.y + o.h && (side === 'left' ? e - 4 : e + 4) >= o.x && (side === 'left' ? e - 4 : e + 4) < o.x + o.w)) {
          edgeLine = e;
          return side;
        }
      }
    }
    return null;
  }
  // Dragged into an edge with her head, and not gently: she gets a bump and faints for a moment (pet.bump; user: 如果拖拽撞到电脑边界的话给一个头被撞出来小包子
  // 然后断气的过程动画). Slowly pushed over the edge she peeks in from there as before.
  // pt/s: a knock (三角眼) and a very fast one (the bump, she faints); an ordinary drag to the edge is neither (user: 正常情况下拖拽就是眩晕，只有拖拽并以某个比较
  // 快的速度撞向边界才出现撞击的; 撞击速度分两个档)
  // She faints only when the throw was a long one as well: this stroke, since you last turned round, covered more than a quarter of the screen (user:
  // 不仅要超过3600的速度，还要拖拽距离超过四分之一个屏幕); shorter ones are a knock
  const BUMP_SPEED = 2000, FAINT_SPEED = 3600, FAINT_RUN = 0.25;
  type Run = { dir: number; from: number; ext: number };
  let runs: Run[] = [];
  const stroke = (r: Run, v: number) => {
    const d = v - r.ext;
    if (!r.dir ? Math.abs(d) >= 4 * scale : d * r.dir > 0) ((r.dir = Math.sign(d)), (r.ext = v));
    else if (r.dir && Math.abs(d) > 12 * scale) ((r.from = r.ext), (r.dir = -r.dir), (r.ext = v));
    return r.dir * (v - r.from); // (how far, always ≥ 0 but for a wobble)
  };
  let trail: { x: number; y: number; t: number }[] = [], speeds: { x: number; y: number; t: number }[] = [];
  let armed = true; // (one bump, then she must be clear of the edge first)
  let fainted = false; // from a very hard one: no clinging to that edge until she is clear of it or put down
  const outer = (m: (typeof mons)[number], side: 'left' | 'right', y: number) => {
    const e = side === 'left' ? m.x - 4 : m.x + m.w + 4;
    return !mons.some((o) => o !== m && y >= o.y && y < o.y + o.h && e >= o.x && e < o.x + o.w);
  };
  function bumpDuringDrag() {
    const t = performance.now(), b = pet.headBox(), k = scale;
    if (!runs.length) runs = [origin.x, origin.y].map((v) => ({ dir: 0, from: v, ext: v }));
    const far = [stroke(runs[0], origin.x), stroke(runs[1], origin.y)];
    trail.push({ x: origin.x, y: origin.y, t });
    while (trail.length > 2 && t - trail[1].t > 60) trail.shift();
    const a = trail[0], dt = (t - a.t) / 1000;
    // the fastest of the last .12 s each way: moves come in bunches sometimes, and the one that crosses the edge may look slow
    if (dt > 0.012) speeds.push({ x: (origin.x - a.x) / k / dt, y: (origin.y - a.y) / k / dt, t });
    speeds = speeds.filter((v) => t - v.t < 120);
    const vr = Math.max(0, ...speeds.map((v) => v.x)), vl = Math.max(0, ...speeds.map((v) => -v.x)), vu = Math.max(0, ...speeds.map((v) => -v.y));
    const L = origin.x + b.l * k, R = origin.x + b.r * k, top = origin.y + (b.t + LABEL_H) * k, cx = (L + R) / 2, cy = top + ((b.b - b.t) / 2) * k;
    const m = mons.find((o) => cx >= o.x - 200 && cx < o.x + o.w + 200 && cy >= o.y - 200 && cy < o.y + o.h);
    if (!m || edge || edgeWant || pet.bumped()) return;
    const right = R >= m.x + m.w && outer(m, 'right', cy), left = L <= m.x && outer(m, 'left', cy), high = origin.y <= m.top + 2 * k; // (macOS stops the window at the menu bar)
    if (!right && !left && !high) {
      if (origin.x + pet.sideX('right')[0] * k < m.x + m.w - 4 * k && origin.x + pet.sideX('left')[0] * k > m.x + 4 * k && origin.y > m.top + 12 * k) ((armed = true), (fainted = false));
      return;
    }
    if (!armed) return;
    const side = right && vr > BUMP_SPEED ? 'right' : left && vl > BUMP_SPEED ? 'left' : high && vu > BUMP_SPEED ? 'top' : null;
    if (!side) return;
    if (!heldOn) keepHeld(1000);
    const v = side === 'right' ? vr : side === 'left' ? vl : vu;
    const long = side === 'top' ? far[1] > m.h * FAINT_RUN : far[0] > m.w * FAINT_RUN;
    if (!pet.bump(side, v > FAINT_SPEED && long)) return;
    diary.count(v > FAINT_SPEED && long ? 'faints' : 'bumps');
    armed = false;
    if (!pet.bumped()) return;
    fainted = true;
    clearTimeout(edgeTimer);
    edgeAt = null;
  }
  /** put down while she has fainted: she comes back onto the screen, so that it can be seen */
  async function backIn() {
    const b = pet.headBox(), p0 = await win.outerPosition(), y = p0.y + (innerHeight / 2) * scale, cx = p0.x + ((b.l + b.r) / 2) * scale;
    const m = mons.find((o) => y >= o.y && y < o.y + o.h && cx >= o.x - 300 * scale && cx < o.x + o.w + 300 * scale);
    if (!m) return;
    let dx = 0;
    if (outer(m, 'right', y)) dx = Math.min(0, m.x + m.w - 6 * scale - (p0.x + pet.sideX('right')[0] * scale));
    if (!dx && outer(m, 'left', y)) dx = Math.max(0, m.x + 6 * scale - (p0.x + pet.sideX('left')[0] * scale));
    if (!dx) return;
    for (let i = 1; i <= 12; i++) {
      const u = 1 - (1 - i / 12) ** 3;
      await win.setPosition(new PhysicalPosition(Math.round(p0.x + dx * u), p0.y));
      await new Promise((r) => setTimeout(r, 14));
    }
  }
  /** She may cling to nothing but a real screen edge: whatever moves the window (a drag, 放回右下角, another size, the system), if that edge isn't at
   *  her side any more she lets go, else she keeps to it (user: 有时候会吸错边界，比如吸到了别的网页/软件的边界) */
  let sliding = false;
  function keepToEdge() {
    if (!edge || sliding) return;
    if (hidden() === edge) return void pet.edgeTo(edge, (edgeLine - origin.x) / scale);
    edge = edgeWant = edgeAt = null;
    pet.edgeLean(false);
    pet.setEdge(null);
    pet.setDesk(true);
  }
  window.setInterval(() => edge && !sliding && void Promise.all([win.outerPosition(), availableMonitors()]).then(([p, l]) => ((origin = p), (mons = screens(l)), keepToEdge())), 1000);
  function edgeDuringDrag() {
    if (pet.bumped() || fainted) return;
    const want = hidden();
    if (want) pet.edgeTo(want, (edgeLine - origin.x) / scale); // (she keeps to the edge while the window moves)
    if (want === edgeAt) return;
    edgeAt = want;
    // only when it stays there a moment: a fast shake brushes the edge for 20–80 ms, and switching the pose each time threw her
    // paws up to her face for a few frames (user's recording)
    clearTimeout(edgeTimer);
    if (!want) return showEdge(null);
    edgeTimer = window.setTimeout(() => {
      if (!heldOn) keepHeld(1000); // (dragged by her body: picked up now, so that a put-down follows)
      showEdge(want);
    }, 150);
  }
  function showEdge(want: 'left' | 'right' | null) {
    if (want === edgeWant || (want && !heldOn)) return;
    edgeWant = want;
    pet.setEdge(want);
    pet.setDesk(!want);
  }
  async function putDown() {
    try {
      if (pet.bumped() || fainted) {
        await backIn();
        fainted = false;
        edgeWant = edgeAt = null;
        pet.setEdge(null);
      } else if (await toEdge()) return; // the desk stays away
    } catch (e) {
      console.warn('edge check failed', e);
    }
    pet.setDesk(true);
  }
  async function toEdge() {
    const pos = (origin = await win.outerPosition());
    clearTimeout(edgeTimer);
    const side = hidden();
    if (side) {
      edgeWant = edgeAt = null;
      diary.count('peeks');
      edge = side;
      pet.setEdge(side);
      pet.setDesk(false); // no room for it at the edge
      // only when the edge lies so far in or out that the picture has no room for her there, the window gives way, gently
      const over = pet.edgeTo(side, (edgeLine - pos.x) / scale) * scale;
      sliding = Math.abs(over) > 1;
      for (let i = 1; Math.abs(over) > 1 && i <= 22 && dragAt < 0; i++) {
        const u = i / 22, x = Math.round(pos.x + over * u * u * (3 - 2 * u));
        await win.setPosition(new PhysicalPosition(x, pos.y));
        pet.edgeTo(side, (edgeLine - x) / scale);
        await new Promise((r) => setTimeout(r, 15));
      }
      sliding = false;
      return true;
    }
    edgeWant = edgeAt = null;
    pet.setEdge(null);
    return false;
  }
  function shook(x: number) {
    // top speed of this swing (logical pt/s)
    const now = performance.now();
    if (lastMove.t && now - lastMove.t < 200) shake.peak = Math.max(shake.peak, (Math.abs(x - lastMove.x) / scale / Math.max(8, now - lastMove.t)) * 1000);
    lastMove = { x, t: now };
    const d = x - shake.ext;
    if (!shake.dir) {
      if (Math.abs(d) < 4 * scale) return;
      shake.dir = Math.sign(d);
    }
    if (d * shake.dir >= 0) {
      shake.ext = x; // still going the same way: the turning point moves along
      return;
    }
    if (Math.abs(d) < 30 * scale) return; // a small wobble back is not a shake
    const t = performance.now();
    const peak = shake.peak;
    const stroke = Math.abs(shake.ext - shake.from) >= 30 * scale; // (the very first one may have been a twitch)
    shake = { dir: -shake.dir, from: shake.ext, ext: x, flips: [...(stroke ? shake.flips.filter((f) => t - f < SHAKE_IN) : []), ...(stroke ? [t] : [])], peak: 0 };
    if (shake.flips.length >= 3) {
      dizzyFor(Math.min(3_000, Math.max(dizzyUntil - t, 0) + 500 + (peak / 700) * 1000));
    }
  }

  let saveTimer = 0;
  await win.onMoved(({ payload }) => {
    origin = payload;
    if (dragAt >= 0 || leftDown) dragQuiet(true);
    if (dragAt >= 0) {
      dragTick();
      movedSinceDrag = true;
      bumpDuringDrag();
      edgeDuringDrag();
      if (!heldOn && performance.now() - dragAt >= 60) keepHeld(1000); // picked up almost at once (user: 更快一点进入收键盘)
      pet.dragMove(payload.x / scale, payload.y / scale); // (fed from the start, so the swing has the motion's history)
    }
    if (heldOn) {
      keepHeld(1000);
      shook(payload.x);
    }
    if (dragAt < 0) keepToEdge();
    lastX = payload.x;
    // a native drag swallows the pointerup on some platforms: forget the press so click-through resumes
    down = null;
    dragging = false;
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      settings.pos = { x: payload.x, y: payload.y };
      saveSettings(settings);
    }, 400);
  });
  await win.onScaleChanged(({ payload }) => {
    scale = payload.scaleFactor;
    void refreshGeometry();
  });
  // ---------- reminders / focus timers (set in the help panel, kept in localStorage): she rings them
  const ring = (t: Timer) => {
    const text =
      t.kind === 'focus' ? `专注 ${Math.round(t.mins)} 分钟完成！休息 5 分钟吧` : t.kind === 'break' ? '休息结束，继续加油' : t.label;
    pet.expr('happy', 2400); // (while she is quiet she doesn't come back for it: the notification is enough)
    if (t.kind === 'focus') pet.celebrate();
    void invoke('peek_show', { text: `${t.kind === 'focus' ? '🍅' : t.kind === 'break' ? '☕️' : '⏰'} G娘 · ${text}`, tone: t.kind === 'remind' ? 'ask' : 'done' }).catch(() => {});
    window.setTimeout(() => void invoke('peek_hide').catch(() => {}), 9000);
    void invoke('notify', { title: t.kind === 'remind' ? '⏰ G娘提醒你' : 'G娘', body: text }).catch(() => {});
    if (t.kind === 'focus') addTimer('休息结束', 5, 'break');
  };
  const timerIds = new Map<string, number>();
  const schedule = () => {
    const list = loadTimers();
    for (const [id, h] of timerIds) if (!list.some((t) => t.id === id)) (clearTimeout(h), timerIds.delete(id));
    for (const t of list) {
      if (timerIds.has(t.id)) continue;
      timerIds.set(t.id, window.setTimeout(() => {
        timerIds.delete(t.id);
        removeTimer(t.id);
        ring(t);
      }, Math.max(0, t.at - Date.now())));
    }
  };
  schedule();
  addEventListener('storage', (e) => e.key === TIMERS_KEY && schedule());

  // ---------- low battery: she says so once per discharge (below 15 %, not plugged in)
  let batteryWarned = false;
  const checkBattery = async () => {
    try {
      const s = await invoke<{ battery: { percent: number; onAc: boolean } | null }>('sys_stats');
      const b = s.battery;
      if (!b || !prefs.batteryWarn) return;
      if (b.onAc || b.percent > 20) batteryWarned = false;
      else if (b.percent <= 15 && !batteryWarned) {
        batteryWarned = true;
        void invoke('peek_show', { text: `🪫 G娘 · 电量只剩 ${b.percent}%，插个电吧`, tone: 'fail' }).catch(() => {});
        window.setTimeout(() => void invoke('peek_hide').catch(() => {}), 10000);
      }
    } catch {
      /* no battery info */
    }
  };
  window.setTimeout(checkBattery, 20_000);
  window.setInterval(checkBattery, 120_000);

  // the clipboard history follows its switch in 设置
  void invoke('clip_enable', { on: prefs.clipHistory }).catch(() => {});
  watchPrefs((p) => void invoke('clip_enable', { on: p.clipHistory }).catch(() => {}));

  // hidden (windows.rs; the timer is there too: a hidden page's own timers may stop)
  nap = () => void invoke('nap_start').catch(() => void win.hide());
  // (a safety net: on the screen again by some way that didn't say so, she must not stay invisible)
  window.setInterval(() => vanish.gone() && void win.isVisible().then((v) => v && window.setTimeout(() => vanish.gone() && void win.isVisible().then((w) => w && vanish.arrive()), 900)), 1500);
  // ---------- 手帐: read once, written every 20 s when something was added
  diaryHost = {
    load: () => invoke<string>('diary_load'),
    save: (json, wipe) => invoke('diary_save', { json, wipe }),
    show: (json) => void emitTo('menu', 'tp-diary', json).catch(() => {}),
  };
  void diary.open().catch((e) => console.warn('diary', e));
  let wasTired = false, wasAsleep = false;
  window.setInterval(() => {
    const t = pet.joyTier() === 5, z = pet.sleepyLevel() === 2;
    if (t && !wasTired) diary.count('tired');
    if (z && !wasAsleep) diary.count('naps');
    [wasTired, wasAsleep] = [t, z];
  }, 1000);
  window.setInterval(() => void diary.flush(), 20_000);
  // …by herself while a game is played (front.rs)
  void invoke('auto_quiet', { on: prefs.autoQuiet }).catch(() => {});
  watchPrefs((p) => void invoke('auto_quiet', { on: p.autoQuiet }).catch(() => {}));
  // only a grab on her head picks her up (keyboard + mouse away, she hangs and swings from where you hold her); grabbed by
  // the body or lower she stays at her desk and the whole set just moves along (user)
  let headGrab = false;
  shotsHost = {
    call: invoke,
    pill: (p, replace = false) => void (p ? invoke('peek_show', { text: p[0], tone: p[1], replace }) : invoke('peek_hide')).catch(() => {}),
  };
  startDrag = (gx, gy) => {
    diary.count('drags');
    headGrab = pet.onHead(gx, gy);
    if (headGrab) pet.grabAt(gx, gy);
    // taken from the edge: she clings to it until she is clear of it
    edgeWant = edgeAt = edge;
    edge = null;
    pet.edgeLean(false);
    fainted = false;
    clearTimeout(edgeTimer);
    void availableMonitors().then((l) => (mons = screens(l)));
    trail = [];
    speeds = [];
    runs = [origin.x, origin.y].map((v) => ({ dir: 0, from: v, ext: v }));
    armed = true;
    shake = { dir: 0, from: origin.x, ext: origin.x, flips: [], peak: 0 };
    lastX = origin.x;
    dragAt = performance.now();
    movedSinceDrag = false;
    dragTick();
    dragQuiet(true);
    // 0.06 s into the drag (and she has actually moved): picked up
    window.setTimeout(() => dragAt >= 0 && movedSinceDrag && !heldOn && keepHeld(1000), 60);
    void invoke('pet_drag').catch(() => win.startDragging()); // (not the system's drag: it sticks to other windows' edges)
  };
  toggleMenu = () => void invoke('menu_toggle').catch(() => {});
  // the user's shortcuts (the app itself can't read the settings)
  void sendShortcuts(invoke, prefs).catch((e) => console.warn(e));
  watchPrefs((p) => void sendShortcuts(invoke, p).catch((e) => console.warn(e)));

  // size + position (the chat box is its own window, so this window is always just 小黑)
  // the base size is for the default 848-wide world box; a long keyboard's wider box makes the window wider by the same ratio
  const widthOf = (id: number) => Math.round((sizeOf(id)[0] * boxW()) / 848);
  const applySize = async (id: number) => {
    const [, h] = sizeOf(id);
    const w = widthOf(id);
    await win.setSize(new LogicalSize(w, h + LABEL_H));
    settings.size = id;
    saveSettings(settings);
    pet.resize();
    await refreshGeometry();
  };
  const placeDefault = async () => {
    const mon = await primaryMonitor();
    if (!mon) return;
    const [w, h0] = sizeOf(settings.size);
    const h = h0 + LABEL_H;
    const sf = mon.scaleFactor;
    const x = mon.position.x + mon.size.width - Math.round((w + 48) * sf);
    const y = mon.position.y + mon.size.height - Math.round((h + 72) * sf);
    await win.setPosition(new PhysicalPosition(x, y));
  };
  const restorePosition = async () => {
    const p = settings.pos;
    if (p) {
      const mons = await availableMonitors();
      const visible = mons.some(
        (m) => p.x > m.position.x - 100 && p.y > m.position.y - 100 && p.x < m.position.x + m.size.width - 60 && p.y < m.position.y + m.size.height - 60,
      );
      if (visible) return win.setPosition(new PhysicalPosition(p.x, p.y));
    }
    return placeDefault();
  };
  await applySize(settings.size);
  // keyboard model changed: the window grows / shrinks on the right only (a long board extends to the right), so she stays
  // put; the chat box and pills centre on her (world x 428), no longer on the window, so tell windows.rs where she is
  const tellCenter = () => { const b = pet.box(); const f = (x: number) => (x - b[0]) / (b[2] - b[0]); void invoke('pet_center', { frac: f(428), left: f(65), right: f(793), reach: f(b[2] > 912 ? b[2] - 16 : 860) }).catch(() => {}); };
  tellCenter();
  onBoxChange = () => void (async () => {
    await applySize(settings.size);
    tellCenter();
  })();
  await restorePosition();
  await win.show();
  await refreshGeometry();

  // Keep the transparent pet window mouse-enabled. macOS cursor hit-testing can
  // disagree with the WebGL canvas coordinates on Retina displays; if that
  // happens, dynamic click-through makes every click on 小黑 disappear.
  await win.setIgnoreCursorEvents(false);

  let overHer = false; // the cursor is on her window
  await listen<{ x: number; y: number }>('tp-cursor', ({ payload }) => {
    const x = (payload.x - origin.x) / scale;
    const y = (payload.y - origin.y) / scale - LABEL_H;
    overHer = x >= 0 && x <= innerWidth && y >= -LABEL_H && y <= innerHeight - LABEL_H;
    // at the edge: your cursor over the visible part of her window → she leans out a little (off again 0.4 s after it leaves)
    if (edge) {
      if (overHer) {
        clearTimeout(leanTimer);
        leanTimer = 0;
        pet.edgeLean(true);
      } else if (!leanTimer) leanTimer = window.setTimeout(() => ((leanTimer = 0), pet.edgeLean(false)), 400);
    }
    mind.cursor(x, y); // she decides whether to watch it (not while she is busy with the AI's work)
  });
  // while the AI works she acts out its work instead of typing along with you
  await listen<{ key: string | null }>('tp-key', ({ payload }) => {
    diary.key(); // (that one was pressed, not which)
    mind.key(payload.key);
  });
  await listen<{ key: string | null }>('tp-keyup', ({ payload }) => mind.keyUp(payload.key));
  await listen<boolean>('tp-cut', ({ payload }) => mind.copied(payload, true));
  await listen<boolean>('tp-copied', ({ payload }) => mind.copied(payload)); // after ⌘C: whether anything was copied, not what
  await listen<{ button: 'left' | 'right' | 'middle' }>('tp-click', ({ payload }) => {
    const b = payload?.button ?? 'left';
    if (b === 'left') leftDown = true;
    diary.click();
    if (b === 'left' && overHer) return; // pressing her (a pat, or the start of a drag) is not a click for her desk mouse
    mind.click(b);
  });
  // the left button went up (input.rs): a drag of her ends now, not after the 1 s quiet timeout — she is put down 0.15 s later
  await listen<{ button: string }>('tp-unclick', ({ payload }) => {
    if (payload?.button !== 'left') return;
    leftDown = false;
    dragQuiet(false);
    if (dragAt < 0) return;
    dragAt = -1;
    clearTimeout(moveTimer);
    if (heldOn) keepHeld(150);
    else if (edgeWant) void putDown();
  });
  // a password field has focus somewhere: she covers her eyes until you are done
  await listen('tp-privacy-key', () => prefs.privacyGuard && pet.coverKey());
  await listen<boolean>('tp-privacy', ({ payload }) => mind.privacy(payload && prefs.privacyGuard));
  await listen<Wear>('tp-wear', ({ payload }) => pet.setWear(payload, false));
  await listen('tp-reset-position', async () => {
    settings.pos = undefined;
    saveSettings(settings);
    await placeDefault();
  });
  await listen<boolean>('tp-input-permission', ({ payload }) => {
    if (!payload)
      say('想让G娘跟着你打字：请在「系统设置 → 隐私与安全性 → 辅助功能」里打开 TinyPet，然后重启它', 12000);
  });

  await listen<PetAction>('tp-pet', ({ payload }) => petAction(payload));
  // the settings window changed her size
  addEventListener('storage', (e) => {
    if (e.key !== 'tinypet-settings') return;
    const fresh = loadSettings();
    if (fresh.size !== settings.size) void applySize(fresh.size);
  });

  // drop files / folders on 小黑 to talk about them in the chat box
  const { getCurrentWebview } = await import('@tauri-apps/api/webview');
  await getCurrentWebview().onDragDropEvent(({ payload }) => {
    // a file over her: she holds out her paws for it and it drops into them (user, 2026-12-16: 不要用黄色的光)
    if (payload.type === 'enter' || payload.type === 'over') {
      // (called physical, but on a Mac these are points: wry hands on what AppKit says)
      pet.offer(payload.position.x, payload.position.y - LABEL_H);
    } else if (payload.type === 'drop' && payload.paths.length) {
      // dropped on her: the help panel opens with things to do with them (Codex, zip, convert…), as soon as she has them
      const { paths } = payload, ms = pet.take(paths.length);
      window.setTimeout(() => void invoke('bridge_drop', { paths }), ms ? ms + 350 : 0);
    } else pet.offer(null);
  });

  // right-click menu
  canvas.addEventListener('contextmenu', async (e) => {
    e.preventDefault();
    // ⇧ + right click on her: 安静; the same anywhere brings her back (shortcuts.rs)
    if (pet.partAt(e.offsetX, e.offsetY)) {
      if (clickOnHer(prefs.keyHide, 'RClick', e)) return nap();
      if (clickOnHer(prefs.keyPhone, 'RClick', e)) return toggleMenu();
    }
    const menu = await Menu.new({
      items: [
        // only these three above the line (user: 上面只保留设置，表情预览，助手面板); the size is in 设置, the chat box has ⌥⇧Space and the tray
        { id: 'panel', text: openHint(prefs) ? `助手面板（${openHint(prefs)}）` : '助手面板', action: () => void invoke('menu_toggle') },
        { id: 'wardrobe', text: '表情预览…', action: () => void invoke('open_acts') },
        { id: 'settings', text: '设置…', action: () => void invoke('open_settings') },
        { item: 'Separator' },
        { id: 'hide', text: /Shift\+RClick/.test(prefs.keyHide) ? '安静（按住 ⇧ 点右键回来）' : '安静', action: () => nap() },
        { id: 'quit', text: '退出 TinyPet', action: () => void invoke('quit_app') },
      ],
    });
    await menu.popup();
  });
}
