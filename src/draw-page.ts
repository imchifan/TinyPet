// Dev-only sketch board (draw.html): the user draws over a snapshot of 小黑 to show how something should look.
// "发给 Claude" posts the drawing to scripts/sketch-server.py, which saves it into ./sketches.
import { createXiaohei } from './pet/xiaohei.js';

const W = 720,
  H = 760,
  dpr = Math.min(2, devicePixelRatio || 1);
const stage = document.getElementById('stage')!;
const bg = document.getElementById('bg') as HTMLCanvasElement;
const ink = document.getElementById('ink') as HTMLCanvasElement;
stage.style.width = W + 'px';
stage.style.height = H + 'px';
for (const c of [bg, ink]) {
  c.width = W * dpr;
  c.height = H * dpr;
  c.style.width = W + 'px';
  c.style.height = H + 'px';
}
const bctx = bg.getContext('2d')!;
const ictx = ink.getContext('2d')!;
ictx.scale(dpr, dpr);

// ---- a large render of 小黑 to crop views from
const src = document.createElement('canvas');
src.style.cssText = 'position:absolute;left:-9999px;width:1520px;height:1680px';
document.body.appendChild(src);
const pet = createXiaohei(src);
pet.stop();
pet.setAuto(false);

// world-space crops (x0, y0, x1, y1); y is shifted by the body drop at draw time
const VIEWS: Record<string, { box: [number, number, number, number]; pose: 'auto' | 'stand' | 'sit'; head: boolean; look?: number; edge?: 'left' | 'right'; lean?: boolean }> = {
  'G娘趴左边': { box: [150, 110, 760, 900], pose: 'sit', head: false, edge: 'left' },
  'G娘趴左边（探出）': { box: [150, 110, 760, 900], pose: 'sit', head: false, edge: 'left', lean: true },
  'G娘趴右边': { box: [90, 110, 700, 900], pose: 'sit', head: false, edge: 'right' },
  'G娘眼睛（看左）': { box: [262, 500, 570, 625], pose: 'sit', head: false, look: -1 },
  'G娘眼睛（正视）': { box: [262, 500, 570, 625], pose: 'sit', head: false, look: 0 },
  'G娘眼睛（看右）': { box: [262, 500, 570, 625], pose: 'sit', head: false, look: 1 },
  'GPT 手臂': { box: [215, 590, 615, 900], pose: 'sit', head: false },
  'GPT 全身': { box: [30, 150, 810, 1060], pose: 'sit', head: false },
  头部: { box: [130, 70, 702, 690], pose: 'stand', head: true },
  左侧头发: { box: [120, 240, 440, 700], pose: 'stand', head: true },
  右侧头发: { box: [392, 240, 712, 700], pose: 'stand', head: true },
  全身坐着: { box: [30, 60, 810, 1080], pose: 'auto', head: false },
  全身站着: { box: [30, 40, 810, 1000], pose: 'stand', head: false },
};
let view = 'G娘趴左边';
let fade = 1;

function renderBg() {
  const v = VIEWS[view];
  pet.setPose(v.pose);
  // the edge pose (lying against a screen edge, head peeking in); the canvas is cut where the screen edge would be
  pet.setDesk(!v.edge);
  pet.setEdge(v.edge ?? null);
  pet.edgeLean(!!v.lean);
  if (v.look !== undefined) {
    const W0 = src.clientWidth || 1520;
    pet.lookAt(W0 / 2, 420, true, false);
    pet.gaze(v.look, 0);
    pet.eyesAt(v.look === 0 ? W0 / 2 : v.look * 5000, 520);
  } else pet.lookAt(760, 420, true, false);
  for (let i = 0; i < 150; i++) pet.tick();
  pet.blink('quick'); // a blink right now (and over) keeps the next one far away from this snapshot
  for (let i = 0; i < 40; i++) pet.tick();
  const vw = pet.view(),
    k = src.width / 1520,
    [x0, y0, x1, y1] = v.box,
    dy = v.head ? vw.drop : 0;
  const sx = (vw.ox + x0 * vw.sc) * k,
    sy = (vw.oy + (y0 + dy) * vw.sc) * k,
    sw = (x1 - x0) * vw.sc * k,
    sh = (y1 - y0) * vw.sc * k;
  const s = Math.min((W * dpr) / sw, (H * dpr) / sh);
  bctx.setTransform(1, 0, 0, 1, 0, 0);
  bctx.fillStyle = '#e9eaee';
  bctx.fillRect(0, 0, bg.width, bg.height);
  bctx.globalAlpha = fade;
  bctx.drawImage(src, sx, sy, sw, sh, (bg.width - sw * s) / 2, (bg.height - sh * s) / 2, sw * s, sh * s);
  bctx.globalAlpha = 1;
}

// ---- tools
type Stroke = { color: string; size: number; erase: boolean; pts: [number, number, number][] };
const strokes: Stroke[] = [];
let color = '#e0303a',
  size = 4,
  erase = false;
const COLORS = ['#e0303a', '#2f7de0', '#1fa35a', '#f2b233', '#1b1830', '#ffffff'];
const SIZES: [string, number][] = [
  ['细', 2],
  ['中', 4],
  ['粗', 8],
  ['很粗', 16],
];

const el = (tag: string, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const viewsRow = document.getElementById('views')!;
for (const name of Object.keys(VIEWS)) {
  const b = el('button', name === view ? 'on' : '', name);
  b.onclick = () => {
    view = name;
    [...viewsRow.children].forEach((c) => c.classList.toggle('on', c === b));
    renderBg();
  };
  viewsRow.appendChild(b);
}
const colorsRow = document.getElementById('colors')!;
for (const c of COLORS) {
  const b = el('button', 'sw' + (c === color ? ' on' : ''));
  b.style.background = c;
  b.onclick = () => {
    color = c;
    erase = false;
    eraserBtn.classList.remove('on');
    [...colorsRow.children].forEach((x) => x.classList.toggle('on', x === b));
  };
  colorsRow.appendChild(b);
}
const sizesRow = document.getElementById('sizes')!;
for (const [n, v] of SIZES) {
  const b = el('button', v === size ? 'on' : '', n);
  b.onclick = () => {
    size = v;
    [...sizesRow.children].forEach((x) => x.classList.toggle('on', x === b));
  };
  sizesRow.appendChild(b);
}
const eraserBtn = document.getElementById('eraser')!;
eraserBtn.onclick = () => {
  erase = !erase;
  eraserBtn.classList.toggle('on', erase);
};
document.getElementById('undo')!.onclick = () => {
  strokes.pop();
  redraw();
};
document.getElementById('clear')!.onclick = () => {
  strokes.length = 0;
  redraw();
};
addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    strokes.pop();
    redraw();
  }
});
(document.getElementById('fade') as HTMLInputElement).oninput = (e) => {
  fade = +(e.target as HTMLInputElement).value / 100;
  renderBg();
};

// ---- drawing (smoothed, pressure when a pen gives it)
function drawStroke(s: Stroke) {
  const p = s.pts;
  if (!p.length) return;
  ictx.save();
  ictx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
  ictx.strokeStyle = s.color;
  ictx.fillStyle = s.color;
  ictx.lineCap = ictx.lineJoin = 'round';
  if (p.length === 1) {
    ictx.beginPath();
    ictx.arc(p[0][0], p[0][1], (s.size * (s.erase ? 3 : 1) * p[0][2]) / 2, 0, 7);
    ictx.fill();
  }
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      b = p[i],
      m0 = i > 1 ? [(p[i - 2][0] + a[0]) / 2, (p[i - 2][1] + a[1]) / 2] : a,
      m1 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    ictx.lineWidth = s.size * (s.erase ? 3 : 1) * (a[2] + b[2]) / 2;
    ictx.beginPath();
    ictx.moveTo(m0[0], m0[1]);
    ictx.quadraticCurveTo(a[0], a[1], m1[0], m1[1]);
    ictx.stroke();
  }
  ictx.restore();
}
function redraw() {
  ictx.clearRect(0, 0, W, H);
  strokes.forEach(drawStroke);
}
let cur: Stroke | null = null;
const pos = (e: PointerEvent): [number, number, number] => {
  const r = ink.getBoundingClientRect();
  const pr = e.pointerType === 'pen' && e.pressure > 0 ? 0.4 + e.pressure * 1.2 : 1;
  return [e.clientX - r.left, e.clientY - r.top, pr];
};
ink.addEventListener('pointerdown', (e) => {
  ink.setPointerCapture(e.pointerId);
  cur = { color, size, erase, pts: [pos(e)] };
  strokes.push(cur);
  redraw();
});
ink.addEventListener('pointermove', (e) => {
  if (!cur) return;
  cur.pts.push(pos(e));
  redraw();
});
const end = () => (cur = null);
ink.addEventListener('pointerup', end);
ink.addEventListener('pointercancel', end);

// ---- output
function composite() {
  const c = document.createElement('canvas');
  c.width = bg.width;
  c.height = bg.height;
  const g = c.getContext('2d')!;
  g.drawImage(bg, 0, 0);
  g.drawImage(ink, 0, 0);
  return c;
}
const status = document.getElementById('status')!;
document.getElementById('send')!.onclick = async () => {
  status.textContent = '发送中…';
  try {
    const r = await fetch('http://127.0.0.1:1498/', {
      method: 'POST',
      body: JSON.stringify({ composite: composite().toDataURL('image/png'), overlay: ink.toDataURL('image/png'), note: (document.getElementById('note') as HTMLTextAreaElement).value, view }),
    });
    status.textContent = r.ok ? `已发送（${await r.text()}），在对话里说一声就行` : '发送失败：' + r.status;
  } catch {
    status.textContent = '发送失败：接收服务没开，先用「下载 PNG」，再把图片拖进对话';
  }
};
document.getElementById('download')!.onclick = () => {
  const a = document.createElement('a');
  a.href = composite().toDataURL('image/png');
  a.download = `xiaohei-sketch-${Date.now()}.png`;
  a.click();
};

renderBg();
// GPT is drawn from images that load a moment later
setTimeout(renderBg, 1200);
setTimeout(renderBg, 3000);
