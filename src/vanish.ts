// How she goes (安静) and comes back (user, 2026-12-15: 消失和出现的时候稍微加一点特效去过度): a small duck, then she shrinks away into a puff with a few
// stars; back out of a puff with a little bounce. Drawn over her own canvas; the canvas itself is only scaled and faded by CSS. `gone` stays until
// she comes: the window shows her last picture again before anything can run in it, and that must be nothing.
import type { createXiaohei } from './pet/xiaohei.js';

const OUT = 0.62, IN = 0.72;
export const OUT_MS = OUT * 1000;
const cl = (v: number) => Math.min(1, Math.max(0, v)), smooth = (u: number) => ((u = cl(u)), u * u * (3 - 2 * u)), easeOut = (u: number) => 1 - (1 - cl(u)) ** 3;
const CX = 415, CY = 640; // her middle (world)

export function createVanish(pet: ReturnType<typeof createXiaohei>, canvas: HTMLCanvasElement) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let state: 'here' | 'leaving' | 'gone' | 'coming' = 'here', raf = 0, fx: HTMLCanvasElement | null = null;

  function layer() {
    if (!fx) {
      fx = document.createElement('canvas');
      fx.setAttribute('aria-hidden', 'true');
      canvas.after(fx);
    }
    const d = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    fx.style.cssText = `position:fixed;left:${canvas.offsetLeft}px;top:${canvas.offsetTop}px;width:${w}px;height:${h}px;pointer-events:none`;
    fx.width = Math.round(w * d);
    fx.height = Math.round(h * d);
    const g = fx.getContext('2d') as CanvasRenderingContext2D, v = pet.view();
    return { g, begin: () => (g.setTransform(1, 0, 0, 1, 0, 0), g.clearRect(0, 0, fx!.width, fx!.height), g.setTransform(v.sc * d, 0, 0, v.sc * d, v.ox * d, v.oy * d)) };
  }

  function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, color: string) {
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = turn + (i * Math.PI) / 4, q = i % 2 ? r * 0.36 : r;
      g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }
  /** white-lilac smoke in the cleaning animation's shape (pet/shots.ts), with a soft edge so that it shows on a white page too */
  function puff(g: CanvasRenderingContext2D, t: number) {
    if (t < 0 || t > 0.5) return;
    const u = easeOut(t / 0.5), a = 1 - smooth((t - 0.14) / 0.36);
    const balls: [number, number, number][] = [[CX, CY, 190 * (1 - 0.35 * u)]];
    for (let i = 0; i < 11; i++) {
      const b = (i / 11) * Math.PI * 2 + 0.3, d = (95 + u * 135) * (i % 2 ? 1 : 0.75);
      balls.push([CX + Math.cos(b) * d, CY + Math.sin(b) * d * 1.15, (118 + (i % 3) * 22) * (1 - 0.5 * u)]);
    }
    g.save();
    for (const [grow, color] of [[7, '#c9bdf2'], [0, '#faf8ff']] as const) {
      g.globalAlpha = a * (grow ? 0.75 : 0.97);
      g.fillStyle = color;
      g.beginPath();
      for (const [x, y, r] of balls) (g.moveTo(x + r + grow, y), g.arc(x, y, r + grow, 0, Math.PI * 2));
      g.fill();
    }
    g.restore();
  }
  function stars(g: CanvasRenderingContext2D, t: number) {
    if (t < 0 || t > 0.56) return;
    const u = easeOut(t / 0.56);
    g.save();
    g.globalAlpha = 1 - smooth((t - 0.26) / 0.3);
    for (let i = 0; i < 8; i++) {
      const b = (i / 8) * Math.PI * 2 + 0.35, d = 130 + u * (185 + (i % 3) * 26);
      star(g, CX + Math.cos(b) * d, CY + Math.sin(b) * d * 1.08, (30 + (i % 3) * 9) * (1 - 0.45 * u), b + u * 1.4, ['#a594f9', '#ffc9dc', '#ffd98a', '#9fd3ff'][i % 4]);
    }
    g.restore();
  }

  function pose(sx: number, sy: number, alpha: number) {
    const v = pet.view();
    canvas.style.transformOrigin = `${v.ox + CX * v.sc}px ${v.oy + (CY + 130) * v.sc}px`;
    canvas.style.transform = sx === 1 && sy === 1 ? '' : `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    canvas.style.opacity = alpha >= 1 ? '' : alpha.toFixed(3);
  }
  function run(secs: number, frame: (t: number, g: CanvasRenderingContext2D) => void, end: () => void) {
    cancelAnimationFrame(raf);
    const l = layer();
    let t0 = -1;
    const step = (now: number) => {
      if (t0 < 0) t0 = now;
      const t = (now - t0) / 1000;
      l.begin();
      if (t >= secs) {
        fx?.remove();
        fx = null;
        return end();
      }
      frame(t, l.g);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }

  /** (pure, so a frame can be looked at by itself) */
  function outAt(t: number, g: CanvasRenderingContext2D | null) {
    if (calm.matches) return pose(1, 1, 1 - smooth(t / 0.25));
    const duck = Math.sin(cl(t / 0.17) * Math.PI) * 0.06, u = cl((t - 0.13) / 0.2), k = 1 - 0.78 * u * u;
    pose(k * (1 + duck), k * (1 - duck * 1.3), 1 - smooth((t - 0.22) / 0.12));
    if (g) (puff(g, t - 0.17), stars(g, t - 0.2));
  }
  function inAt(t: number, g: CanvasRenderingContext2D | null) {
    if (calm.matches) return pose(1, 1, smooth(t / 0.25));
    // up out of the puff, a little too tall, then settled
    const u = Math.max(0, t - 0.1), k = 1 - 0.75 * Math.exp(-13 * u) * Math.cos(15 * u), w = 1 + 0.1 * Math.exp(-7 * u) * Math.sin(15 * u);
    pose(k * w, k / w, smooth((t - 0.1) / 0.1));
    if (g) (puff(g, t), stars(g, t - 0.06));
  }

  return {
    /** she goes: OUT_MS later nothing of her is left (the window is hidden then) */
    leave() {
      if (state === 'gone' || state === 'leaving') return;
      state = 'leaving';
      run(OUT, outAt, () => ((state = 'gone'), pose(1, 1, 0)));
    },
    /** she is called back; nothing when she is there already */
    arrive() {
      if (state === 'here' || state === 'coming') return;
      state = 'coming';
      pose(1, 1, 0);
      run(IN, inAt, () => ((state = 'here'), pose(1, 1, 1)));
    },
    gone: () => state === 'gone',
    /** for looking at single frames (dev) */
    at(what: 'out' | 'in', t: number) {
      const l = layer();
      l.begin();
      (what === 'out' ? outAt : inAt)(t, l.g);
      return fx!;
    },
  };
}
