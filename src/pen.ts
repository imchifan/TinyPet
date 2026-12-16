// The pen of 签名生成器, the same in the phone and on the whole screen: the hand's small tremble is taken out; slow = broad, fast = fine, and every stroke comes down
// and leaves in a point. Two canvases lie over each other: `base` with the finished strokes, `now` (which takes the mouse) with the one being written.
import { ink, paint, pen, type Pt, type Signature } from './signature';

export function createPen({ base, now, s, small = 1, changed, writing = () => {}, moved = () => {} }: {
  base: HTMLCanvasElement;
  now: HTMLCanvasElement;
  /** written into */
  s: Signature;
  /** the pen on a small paper is finer, and less is smoothed: 1 = the whole screen */
  small?: number;
  /** strokes were added or taken away by the pen */
  changed(): void;
  writing?(on: boolean): void;
  /** where the pen is, CSS px on the paper */
  moved?(x: number, y: number, e: PointerEvent): void;
}) {
  const B = base.getContext('2d')!, N = now.getContext('2d')!;
  let stroke: Pt[] | null = null, raf = 0, lastAt = 0, w = 1, W = 0, H = 0;
  const thick = () => pen(s.width) * small;
  const wipe = (g: CanvasRenderingContext2D) => g.clearRect(0, 0, W, H);
  function draw() {
    wipe(B);
    paint(B, s.strokes, ink(s.color), thick());
  }
  function size() {
    const d = Math.min(2, devicePixelRatio || 1);
    W = now.clientWidth;
    H = now.clientHeight;
    for (const [c, g] of [[base, B], [now, N]] as const) (c.width = Math.round(W * d)), (c.height = Math.round(H * d)), g.setTransform(d, 0, 0, d, 0, 0);
    draw();
  }
  function add(x: number, y: number, at: number) {
    const p = stroke!, a = p[p.length - 1], X = a[0] + (x - a[0]) * 0.5, Y = a[1] + (y - a[1]) * 0.5, d = Math.hypot(X - a[0], Y - a[1]);
    if (d < 0.8 * Math.sqrt(small)) return;
    const v = d / small / Math.max(1, at - lastAt), want = Math.min(1.2, Math.max(0.42, 1.22 - v * 0.34));
    lastAt = at;
    w += (want - w) * Math.min(1, 0.1 + (d / small) * 0.012);
    p.push([X, Y, w]);
  }
  const frame = () => {
    if (!stroke) return;
    wipe(N);
    paint(N, [stroke], ink(s.color), thick());
    raf = requestAnimationFrame(frame);
  };
  /** where on the paper (it may lie anywhere, also enlarged) */
  const at = (e: PointerEvent): [number, number] => { const r = now.getBoundingClientRect(); return [((e.clientX - r.left) / (r.width || 1)) * W, ((e.clientY - r.top) / (r.height || 1)) * H]; };
  now.style.touchAction = 'none';
  now.onpointerdown = (e) => {
    if (e.button || stroke) return;
    now.setPointerCapture(e.pointerId);
    const [x, y] = at(e);
    w = 0.85;
    lastAt = e.timeStamp;
    stroke = [[x, y, 0.85]];
    writing(true);
    moved(x, y, e);
    frame();
  };
  now.onpointermove = (e) => {
    if (!stroke) return;
    const l = e.getCoalescedEvents?.() ?? [];
    for (const q of l.length ? l : [e]) add(...at(q), q.timeStamp);
    moved(...at(e), e);
  };
  now.onpointerup = now.onpointercancel = (e) => {
    if (!stroke) return;
    // (the pen is still a little behind the mouse)
    for (let i = 0; i < 4; i++) add(...at(e), e.timeStamp + i * 4);
    const p = stroke, n = Math.min(9, Math.floor(p.length / 3));
    for (let i = 0; i < n; i++) (p[p.length - 1 - i][2] *= 0.3 + (0.7 * i) / n), (p[i][2] *= 0.72 + (0.28 * i) / n);
    s.strokes.push(p);
    stroke = null;
    cancelAnimationFrame(raf);
    wipe(N);
    draw();
    writing(false);
    changed();
  };
  return { size, draw, busy: () => !!stroke };
}
