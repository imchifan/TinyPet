// A signature: strokes, each point with the pen's width. Written by hand in the phone (src/sign-page.ts) or on the whole screen (src/write.ts), with the same
// pen (src/pen.ts); drawn, made into a picture with a see-through ground, and kept (localStorage, shared by both windows) here.
export type Pt = [x: number, y: number, width: number];

export type Signature = { strokes: Pt[][]; /** 1…10, see `pen` */ width: number; color: string; /** how much finer the pen was on the paper it was written on (1 = the whole screen) */ small: number };
export const COLORS: [id: string, name: string, css: string][] = [['black', '黑', '#1c1a26'], ['red', '红', '#d72c3c'], ['blue', '蓝', '#1f50d6']];
export const ink = (id: string) => (COLORS.find((c) => c[0] === id) ?? COLORS[0])[2];
/** px of the pen at that setting, on the screen */
export const pen = (width: number) => 1.6 + width * 1.8;

/** k multiplies the points' widths */
export function paint(g: CanvasRenderingContext2D, strokes: Pt[][], color: string, k: number) {
  g.strokeStyle = g.fillStyle = color;
  g.lineCap = g.lineJoin = 'round';
  for (const p of strokes) {
    if (p.length < 3) {
      const q = p[p.length - 1];
      if (q) (g.beginPath(), g.arc(q[0], q[1], (q[2] * k) / 2, 0, 7), g.fill());
      continue;
    }
    let a = p[0];
    for (let i = 1; i < p.length; i++) {
      const q = p[i], n = p[i + 1], b: Pt = n ? [(q[0] + n[0]) / 2, (q[1] + n[1]) / 2, (q[2] + n[2]) / 2] : q;
      // (a long piece in two, so that its width changes smoothly)
      g.lineWidth = Math.max(0.4, ((a[2] + b[2] + q[2] * 2) / 4) * k);
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.quadraticCurveTo(q[0], q[1], b[0], b[1]);
      g.stroke();
      a = b;
    }
  }
}
/** the room it takes: x, y, w, h */
export function box(strokes: Pt[][], k: number): [number, number, number, number] {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const p of strokes) for (const [x, y, w] of p) { const h = (w * k) / 2 + 0.5; (l = Math.min(l, x - h)), (t = Math.min(t, y - h)), (r = Math.max(r, x + h)), (b = Math.max(b, y + h)); }
  return r < l ? [0, 0, 1, 1] : [l, t, r - l, b - t];
}
/** fitted into a canvas of that size (CSS px) */
export function fit(c: HTMLCanvasElement, s: Signature, w: number, h: number, pad: number) {
  const k = pen(s.width) * s.small, d = Math.min(2, devicePixelRatio || 1), [x, y, bw, bh] = box(s.strokes, k), z = Math.min((w - pad * 2) / bw, (h - pad * 2) / bh), g = c.getContext('2d')!;
  c.width = Math.round(w * d);
  c.height = Math.round(h * d);
  g.setTransform(z * d, 0, 0, z * d, ((w - bw * z) / 2 - x * z) * d, ((h - bh * z) / 2 - y * z) * d);
  paint(g, s.strokes, ink(s.color), k);
}
/** the picture: only the writing, nothing behind it, cut close and big enough to print */
export async function png(s: Signature): Promise<Uint8Array> {
  const k = pen(s.width) * s.small, [x, y, w, h] = box(s.strokes, k), z = Math.min(2000 / w, 1000 / h), pad = 24, c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = Math.ceil(w * z) + pad * 2;
  c.height = Math.ceil(h * z) + pad * 2;
  g.setTransform(z, 0, 0, z, pad - x * z, pad - y * z);
  paint(g, s.strokes, ink(s.color), k);
  const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  if (!b) throw new Error('图片没有生成出来');
  return new Uint8Array(await b.arrayBuffer());
}

const STORE = 'tinypet-signature';
export function loadSignature(): Signature {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Signature | null;
    const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
    if (v && Array.isArray(v.strokes) && v.strokes.every((p) => Array.isArray(p) && p.every((q) => Array.isArray(q) && q.length === 3 && q.every(num)))) return { strokes: v.strokes, width: num(v.width) ? Math.min(10, Math.max(1, v.width)) : 3, color: COLORS.some((c) => c[0] === v.color) ? v.color : 'black', small: num(v.small) && v.small > 0 && v.small <= 1 ? v.small : 1 };
  } catch {
    /* none */
  }
  return { strokes: [], width: 3, color: 'black', small: 1 };
}
export const saveSignature = (s: Signature) => localStorage.setItem(STORE, JSON.stringify({ ...s, strokes: s.strokes.map((p) => p.map((q) => q.map((n) => Math.round(n * 1000) / 1000))) }));
