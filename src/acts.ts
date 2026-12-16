// 表情 / 动作: a live G娘 of her own and a button for everything she can show. It is a page of the help phone (src/menu.ts, user, 2026-12-15:
// 把动作表情预览也改到手机里面显示); `wardrobe.html` shows the same on a page of its own, for checking in the browser only. It plays ONLY here, the
// desktop G娘 does nothing of it (user: 不要二者同步显示了); only the keyboard, which is a setting, counts for her too.
// (The AI-work states and the choice of the character were here as well and were taken out, user 2026-12-15: 角色…删掉，ai干活时的那些预览也删掉.)
import { createXiaohei, type Expr } from './pet/xiaohei.js';
import { createMind } from './pet/mind';
import { EXPR_NAMES } from './pet/names';
import { demoShots } from './shots-demo';
import { KEYBOARDS, loadPrefs, outlineOf, savePrefs, watchPrefs } from './prefs';
import type { PetAction } from './chat';

export interface ActsHost {
  canvas: HTMLCanvasElement;
  /** where the buttons go */
  box: HTMLElement;
  /** what she is showing right now, in words */
  now: HTMLElement;
}

export function mountActs({ canvas, box, now: nowEl }: ActsHost) {
  const pet = createXiaohei(canvas, { direct: true });
  pet.setPose('sit');
  const applyOutline = (p = loadPrefs()) => (pet.setOutline(...outlineOf(p.outline)), pet.setKeyboard(p.keyboard), pet.setKbFacing(p.kbFacing), pet.phoneHold(p.phoneHold), pet.setMost(+p.fps));
  applyOutline();
  watchPrefs(applyOutline);
  pet.start();
  addEventListener('resize', () => canvas.clientWidth && pet.resize());
  const mind = createMind({ pet, simple: () => true, label: document.createElement('div'), baseMode: () => 'idle', basePose: () => 'sit', options: () => ({ glances: true, typingBlush: true, sleepy: false, combos: true }) }); // (here she sleeps only when asked to)
  if (import.meta.env.DEV) Object.assign(window, { __pet: pet, __mind: mind }); // for checking in the browser preview
  canvas.addEventListener('pointermove', (e) => mind.cursor(e.offsetX, e.offsetY));
  canvas.addEventListener('pointerdown', (e) => {
    mind.clicked(e.offsetX, e.offsetY); // as on the desktop: head, body, keyboard
  });

  /** play it on her here */
  let nowTimer = 0;
  let run = 0; // the running demo (a newer one, or leaving the page, ends it)
  const jobs: number[] = [];
  /** all that a button still has to do goes through these two, so that the next button can call it off */
  const later = (f: () => void, ms: number) => void jobs.push(window.setTimeout(f, ms));
  const every = (f: () => void, ms: number) => { const j = window.setInterval(f, ms); return jobs.push(j), j; };
  let stopShots = () => {}; // the 清理截图 preview, while it runs
  /** nothing of the last button goes on or stays: they ran into each other when you clicked quickly (typing, with her phone out, laughing; user, 2026-12-16: 连续点击…预览重复) */
  function fresh() {
    run++;
    jobs.splice(0).forEach((j) => (clearTimeout(j), clearInterval(j)));
    clearTimeout(nowTimer);
    stopShots();
    mind.clear();
    mind.calm();
    pet.calm();
    nowEl.textContent = '';
  }
  function play(a: PetAction, label: string) {
    if (a.kind === 'expr') pet.expr(a.name);
    else if (a.kind === 'pat') pet.pat();
    else if (a.kind === 'poke') pet.poke();
    else if (a.kind === 'smash') pet.smash();
    else if (a.kind === 'dizzy' || a.kind === 'held') {
      pet.held(true);
      if (a.kind === 'dizzy') pet.dizzy(true);
      // (the preview can't be moved: it is told that it is, so she sways as when you drag her)
      const t0 = performance.now(), fast = a.kind === 'dizzy';
      const sway = every(() => pet.dragMove(Math.sin(((performance.now() - t0) / 1000) * (fast ? 9 : 4)) * (fast ? 90 : 60), 0), 16);
      later(() => (clearInterval(sway), pet.dizzy(false), pet.held(false)), 2600);
    } else if (a.kind === 'bump') {
      // thrown against the edge of the screen
      pet.held(true);
      const t0 = performance.now(), hard = a.hard;
      const sway = every(() => pet.dragMove(Math.min(90, (performance.now() - t0) * 0.25), 0), 16);
      later(() => pet.bump('right', hard), 380);
      later(() => (clearInterval(sway), pet.held(false)), 700);
    } else if (a.kind === 'key') {
      mind.key(a.label);
      later(() => mind.keyUp(a.label), 90);
    } else if (a.kind === 'click') mind.click(a.button);
    else if (a.kind === 'phone') pet.phone(a.on);
    else if (a.kind === 'cover') mind.coverDemo();
    else if (a.kind === 'joy') pet.joyDemo(a.tier, a.open, a.ms);
    else if (a.kind === 'sleepy') mind.sleepDemo(a.level, a.ms);
    caption(label, a.kind === 'sleepy' ? a.ms : 5200);
  }
  function caption(label: string, ms = 5200) {
    nowEl.textContent = label;
    clearTimeout(nowTimer);
    nowTimer = window.setTimeout(() => (nowEl.textContent = ''), ms);
  }
  function phoneShow() {
    play({ kind: 'phone', on: true }, '掏出手机翻开');
    later(() => play({ kind: 'phone', on: false }, '合上收好'), 2600);
  }

  function button(text: string, onClick: () => void, cls = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    if (cls) b.className = cls;
    b.onclick = () => (fresh(), onClick());
    return b;
  }
  function group(title: string, tip = '') {
    const f = document.createElement('fieldset');
    const l = document.createElement('legend');
    l.textContent = title;
    f.append(l);
    if (tip) {
      const p = document.createElement('p');
      p.className = 'tip';
      p.textContent = tip;
      f.append(p);
    }
    box.append(f);
    return f;
  }

  // the art's own expressions (eyes from the art, mouth and blush drawn)
  {
    const f = group('表情');
    f.append(button('平常', () => play({ kind: 'expr', name: null }, '平常')));
    for (const n of pet.exprs()) f.append(button(EXPR_NAMES[n as Expr] ?? n, () => play({ kind: 'expr', name: n }, EXPR_NAMES[n as Expr] ?? n)));
  }

  // ⌘C / ⌘V, each on its own (user: 放到预览里面)
  {
    const f = group('快捷键');
    const press = (k: string, at = 60, shift = false) => {
      later(() => (shift && mind.key('⇧'), mind.key('⌘')), at);
      later(() => mind.key(k), at + 90);
      later(() => (mind.keyUp(k), mind.keyUp('⌘'), shift && mind.keyUp('⇧')), at + 200);
    };
    f.append(button('⌘C 复制', () => (caption('⌘C：小文件夹跃出来，再扎回去'), press('C'), later(() => mind.copied(true), 190))));
    f.append(button('⌘V 粘贴', () => (caption('⌘V：随机一个键，弹出一张小纸'), press('V'))));
    f.append(button('连按 ⌘V', () => {
      caption('连着按：一张接一张弹出来');
      for (let i = 0; i < 5; i++) press('V', 60 + i * 340);
    }));
    f.append(button('⌘X 剪切', () => (caption('⌘X：咔嚓，剪成两半'), press('X'), later(() => mind.copied(true, true), 190))));
    f.append(button('⌘Z 撤销', () => (caption('⌘Z：往回倒'), press('Z'))));
    f.append(button('⇧⌘Z 重做', () => (caption('⇧⌘Z：再往前'), press('Z', 60, true))));
    f.append(button('⌘S 保存', () => (caption('⌘S：存好了'), press('S'))));
    f.append(button('⌘A 全选', () => (caption('⌘A：拉个框，全选中'), press('A'))));
    f.append(button('没选中就 ⌘C', () => (caption('什么都没复制到：歪一下头'), press('C'), later(() => mind.copied(false), 400))));
  }

  // interactions
  {
    const f = group('互动');
    f.append(button('点头部', () => play({ kind: 'pat' }, '点头部：开心')));
    f.append(button('点身子', () => play({ kind: 'poke' }, '点身子：害羞')));
    f.append(button('点鼠标', () => play({ kind: 'click', button: 'left' }, '点鼠标')));
    f.append(button('翻开手机', phoneShow));
    f.append(button('输密码（捂眼）', () => play({ kind: 'cover' }, '捂住眼睛，键盘也遮住')));
    f.append(button('拖着走', () => play({ kind: 'held' }, '被拖着走，害羞地看着你')));
    f.append(button('撞到边（快）', () => play({ kind: 'bump', hard: false }, '撞了一下，三角眼')));
    f.append(button('撞到边（非常快）', () => play({ kind: 'bump', hard: true }, '咚！撞出小包子，断气了…')));
    f.append(button('左右晃（晕晕）', () => play({ kind: 'dizzy' }, '被晃来晃去，晕晕的')));
    f.append(button('打一串字', () => {
      nowEl.textContent = '打字';
      [...'HELLO G'].forEach((ch, i) => later(() => play({ kind: 'key', label: ch }, '打字'), i * 140));
      later(() => play({ kind: 'key', label: '↵' }, '打字'), 7 * 140 + 120);
    }));
    f.append(button('砸键盘', () => play({ kind: 'smash' }, '气死了，砸键盘')));
    f.append(button('接文件', () => {
      const id = ++run, r = canvas.getBoundingClientRect(), t0 = performance.now(), w = r.width, h = r.height;
      nowEl.textContent = '把文件拖到她身上';
      const go = () => {
        if (id !== run) return pet.offer(null);
        const u = Math.min(1, (performance.now() - t0) / 1300), e = u * u * (3 - 2 * u), x = w * (0.86 - 0.36 * e), y = h * (0.16 + 0.34 * e);
        pet.offer(x, y, true);
        mind.cursor(x, y);
        if (performance.now() - t0 < 1700) return void requestAnimationFrame(go);
        pet.take(1);
        nowEl.textContent = '接到啦';
        later(() => id === run && (nowEl.textContent = ''), 1700);
      };
      go();
    }));
    f.append(button('清理截图', () => {
      stopShots = demoShots(pet, canvas, (t) => (nowEl.textContent = t && '预览 · ' + t)); // (made-up pictures: no real file goes)
    }));
    f.append(button('打瞌睡', () => play({ kind: 'sleepy', level: 1, ms: 16000 }, '打瞌睡（点一下她就醒）')));
    f.append(button('睡着了', () => play({ kind: 'sleepy', level: 2, ms: 14000 }, '睡着了（点一下她就醒）')));
    // typing speed: the three levels of joy, the middle one with its two smiles — each shown at once, at its own typing speed
    const f2 = group('打字快慢');
    for (const [name, cps, secs, tier, open, says] of [
      ['常态', 3, 4, 0, false, '和平常一样'],
      ['眯眼微笑', 8, 5, 1, false, '开心'],
      ['睁眼微笑', 8, 5, 1, true, '开心'],
      ['大笑', 8, 5, 2, false, '十分开心'],
      ['冒汗', 8, 5, 3, true, '有点冒汗了'],
      ['有点累', 8, 5, 4, true, '有点累了'],
      ['干不动了', 8, 5, 5, true, '累了，干不动了'],
    ] as const)
      f2.append(button(name, () => {
        const id = ++run, n = Math.round(cps * secs), t = 'THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG ', label = says;
        play({ kind: 'joy', tier, open, ms: secs * 1000 + 600 }, label);
        for (let i = 0; i < n; i++) later(() => id === run && play({ kind: 'key', label: t[i % t.length] }, label), (i * 1000) / cps);
      }));
    // one after the other, much faster than it really goes (typing fast she sweats after 7 s, is tired after 11 and worn out after 15)
    f2.append(button('从头打到累', () => {
      const id = ++run, t = 'THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG ', says = ['一直打', '开心', '十分开心', '有点冒汗了', '有点累了', '累了，干不动了', '歇一会儿，缓过来了'];
      let said = says[0];
      ([0, 1, 2, 3, 4, 5, 4, 3, 0] as const).forEach((tier, i) => later(() => id === run && play({ kind: 'joy', tier, open: true, ms: 2600 }, (said = says[i > 5 ? 6 : tier])), i * 2100));
      for (let i = 0; i < 100; i++) later(() => id === run && play({ kind: 'key', label: t[i % t.length] }, said), 100 + i * 125);
    }));
  }

  // keyboard model (user: like KuroCat, more keys and fewer); saved in prefs, so the desktop G娘 switches too
  {
    const f = group('键盘', '桌面上的她也会一起换。');
    const paint = () => {
      f.querySelectorAll('button, .grid3').forEach((b) => b.remove());
      const grid = document.createElement('div');
      grid.className = 'grid3';
      f.append(grid);
      const cur = loadPrefs().keyboard;
      for (const [id, n] of KEYBOARDS)
        grid.append(button(n, () => {
          savePrefs({ ...loadPrefs(), keyboard: id });
          pet.setKeyboard(id);
          nowEl.textContent = n;
          paint();
        }, cur === id ? 'on' : ''));
      // which way the keyboard and mouse face (user): toward her, or toward you like your own
      const face = loadPrefs().kbFacing;
      for (const [id, n] of [['her', '朝向她'], ['user', '朝向我']] as const)
        f.append(button(n, () => {
          savePrefs({ ...loadPrefs(), kbFacing: id });
          pet.setKbFacing(id);
          nowEl.textContent = '键盘' + n;
          paint();
        }, face === id ? 'on' : ''));
    };
    paint();
    watchPrefs(paint);
  }

  return {
    pet,
    /** the page is shown: she moves */
    start() {
      pet.resize();
      pet.start();
    },
    /** the page is left: everything stops */
    stop() {
      fresh();
      pet.stop();
    },
  };
}
