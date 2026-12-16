// 签名生成器 (user, 2026-12-16: 把这个镜头签改成在线签名生成器，然后用户就在电脑屏幕中写字即可，最终生成): the whole screen is the paper. Write with the mouse or the
// trackpad; 生成 makes a picture with a see-through ground of it, copies it, and the phone opens with it (src/sign-page.ts). Meanwhile G娘 writes along on her small
// tablet. The window (windows.rs `write_show`) is made for this and gone afterwards; it shows itself only when this page is ready, so it can never lie over the screen dead.
import { createPen } from './pen';
import { COLORS, loadSignature, png, saveSignature, type Signature } from './signature';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const inTauri = () => '__TAURI_INTERNALS__' in window;
const old = loadSignature(), s: Signature = { strokes: [], width: old.width, color: old.color, small: 1 };

let call: (cmd: string, args?: Record<string, unknown> | Uint8Array) => Promise<unknown> = async () => {};
let pet: (a: object) => void = () => {};

let handAt = 0;
const paper = createPen({
  base: $<HTMLCanvasElement>('ink'),
  now: $<HTMLCanvasElement>('now'),
  s,
  changed: () => all(),
  writing: (on) => (document.body.classList.toggle('writing', on), on && document.body.classList.add('written')),
  moved(x, y, e) {
    // she writes along
    if (e.timeStamp - handAt < 33) return;
    handAt = e.timeStamp;
    const c = (n: number) => Math.min(1, Math.max(-1, n));
    pet({ kind: 'padHand', x: c((x / innerWidth) * 2 - 1), y: c(((y / innerHeight) * 2 - 1.1) * 1.5) });
  },
});
function all() {
  paper.draw();
  document.body.classList.toggle('written', !!s.strokes.length);
  for (const id of ['undo', 'clear', 'done']) $<HTMLButtonElement>(id).disabled = !s.strokes.length;
}

// ---- the bar
const width = $<HTMLInputElement>('width');
width.value = String(s.width);
const told = () => ($('width-n').textContent = String(s.width));
told();
width.oninput = () => {
  s.width = +width.value;
  told();
  all();
};
for (const [id, name, css] of COLORS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.title = name;
  b.setAttribute('aria-label', `颜色：${name}`);
  b.style.background = css;
  b.className = id === s.color ? 'on' : '';
  b.onclick = () => {
    s.color = id;
    for (const x of $('colors').children) x.className = x === b ? 'on' : '';
    all();
  };
  $('colors').append(b);
}
const undo = () => {
  if (paper.busy()) return;
  s.strokes.pop();
  all();
};
$('undo').onclick = undo;
$('clear').onclick = () => {
  s.strokes = [];
  all();
};
const close = (done: boolean) => void call('write_hide', { done }).catch(() => {});
$('cancel').onclick = () => close(false);
async function finish() {
  if (paper.busy() || !s.strokes.length) return;
  saveSignature(s);
  try {
    await call('sign_copy', await png(s));
  } catch (e) {
    console.warn(e); // (it is kept all the same: the phone has a button for copying)
  }
  close(true);
}
$('done').onclick = () => void finish();
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') close(false);
  else if (e.key === 'Enter') void finish();
  else if (e.key === 'z' && (e.metaKey || e.ctrlKey)) (e.preventDefault(), undo());
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('resize', () => paper.size());
paper.size();
all();

if (inTauri())
  void Promise.all([import('@tauri-apps/api/core'), import('@tauri-apps/api/event')]).then(async ([{ invoke }, { emitTo }]) => {
    call = invoke as typeof call;
    pet = (a) => void emitTo('main', 'tp-pet', a);
    await invoke('write_ready');
    pet({ kind: 'pad', on: true });
    window.setTimeout(() => !s.strokes.length && pet({ kind: 'padHand', x: -0.4, y: 0.1 }), 320);
  });
