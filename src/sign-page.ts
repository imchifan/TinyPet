// 签名生成器 as a page of the phone (user, 2026-12-16: 输入的部分给删掉，就手绘，手绘改成手机里面直接手绘和电脑上绘的不同的操作): written by hand, either right here on the phone's
// paper, or on the whole screen (src/write.ts). A picture with a see-through ground comes out, to copy or to put on the desktop.
import { icon } from './icons';
import { createPen } from './pen';
import { COLORS, fit, loadSignature, png, saveSignature } from './signature';

const SMALL = 0.55; // the pen on the phone's paper
const STORE = 'tinypet-sign-where';

export function mountSign({ box, write, send, toast, errText, home }: {
  box: HTMLElement;
  /** open the whole screen to write on */
  write(): void;
  send(cmd: 'sign_copy' | 'sign_save', picture: Uint8Array): Promise<unknown>;
  toast(t: string): void;
  errText(e: unknown): string;
  home(text: string): void;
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
  let where: 'phone' | 'screen' = localStorage.getItem(STORE) === 'screen' ? 'screen' : 'phone';
  const s = loadSignature();

  const body = el('div', 'y-body g-body'), seg = el('div', 'y-way'), paper = el('div', 'g-paper'), base = el('canvas'), now = el('canvas', 'g-now'), none = el('span', 'g-none');
  const tabs = (['phone', 'screen'] as const).map((w) => btn('chip', w === 'phone' ? '在手机里写' : '在电脑屏幕上写', () => {
    where = w;
    localStorage.setItem(STORE, w);
    draw();
  }));
  seg.append(...tabs);
  const tool = (ic: string, name: string, run: () => void) => {
    const b = btn('g-tool', '', run);
    b.title = name;
    b.setAttribute('aria-label', name);
    b.append(icon(ic));
    return b;
  };
  const undo = tool('undo', '撤销一笔', () => (s.strokes.pop(), keep())), clear = tool('trash', '清空', () => ((s.strokes = []), keep())), tools = el('div', 'g-tools');
  tools.append(undo, clear);
  paper.append(el('i'), base, now, none, tools);
  const pen = createPen({ base, now, s, small: SMALL, changed: () => keep(), writing: (on) => (paper.classList.toggle('writing', on), on && (none.textContent = '')) });
  /** the phone's paper shows what was written on it as it is; a signature from the big screen is shown fitted in, and writing here begins a new one */
  const here = () => where === 'phone' && (s.small === SMALL || !s.strokes.length);
  now.addEventListener('pointerdown', (e) => {
    if (e.button || here()) return;
    s.strokes = [];
    s.small = SMALL;
    pen.size();
  }, true);
  const keep = () => {
    if (where === 'phone') s.small = SMALL;
    saveSignature(s);
    draw();
  };

  const start = btn('g-write', '', write);
  const field = (label: string, what: HTMLElement) => {
    const f = el('div', 'y-field');
    f.append(el('span', '', label), what);
    return f;
  };
  const dots = el('div', 'g-dots'), width = el('input', 'g-width');
  const dotBtns = COLORS.map(([id, n, css]) => {
    const b = btn('g-dot', '', () => {
      s.color = id;
      saveSignature(s);
      draw();
    });
    b.dataset.id = id;
    b.title = n;
    b.setAttribute('aria-label', `颜色：${n}`);
    b.style.background = css;
    return b;
  });
  dots.append(...dotBtns);
  width.type = 'range';
  width.min = '1';
  width.max = '10';
  width.setAttribute('aria-label', '笔画粗细');
  width.oninput = () => {
    s.width = +width.value;
    saveSignature(s);
    draw();
  };
  const copy = btn('main', '复制', () => void out('sign_copy')), save = btn('', '存到桌面', () => void out('sign_save')), foot = el('div', 'y-do');
  foot.append(save, copy);
  body.append(seg, paper, start, field('颜色', dots), field('粗细', width), foot);
  box.append(body);

  async function out(cmd: 'sign_copy' | 'sign_save') {
    if (!s.strokes.length) return;
    try {
      const said = await send(cmd, await png(s));
      toast(cmd === 'sign_copy' ? '签名复制好了，按 ⌘V 粘贴' : `存到桌面了：${typeof said === 'string' ? said : '签名.png'}`);
    } catch (e) {
      toast(errText(e));
    }
  }
  function draw() {
    const any = !!s.strokes.length, phone = where === 'phone';
    tabs.forEach((b, i) => (b.classList.toggle('on', !i === phone), b.setAttribute('aria-pressed', String(!i === phone))));
    dotBtns.forEach((b) => (b.classList.toggle('on', b.dataset.id === s.color), b.setAttribute('aria-pressed', String(b.dataset.id === s.color))));
    width.value = String(s.width);
    paper.classList.toggle('phone', phone);
    start.hidden = phone;
    start.textContent = any ? '重新写一个' : '开始写';
    tools.hidden = !phone || !any;
    undo.hidden = !here();
    none.textContent = any ? '' : phone ? '按住鼠标或触控板，在这里写' : '点下面的按钮，整个屏幕就是纸';
    copy.disabled = save.disabled = !any;
    if (!paper.clientWidth) return;
    if (here()) pen.size();
    else if (any) fit(base, s, base.clientWidth, base.clientHeight, 16);
    else pen.size();
  }
  home('手写，生成透明图片');
  return {
    start: () => void requestAnimationFrame(draw),
    /** one was just written on the screen */
    fresh() {
      Object.assign(s, loadSignature());
      where = 'screen';
      requestAnimationFrame(draw);
    },
  };
}
