// Props and effects around 小黑, drawn on a transparent 2D canvas laid over her (same world coords as
// the renderer). Her arms are short, so things come to her: folders pop out of thin air and float
// into her hands, a page flutters down, a magnifier appears in her paw, a thought bubble grows…
// Coordinates are written for her sitting at the desk; they follow her when she stands.
import type { Xiaohei } from './xiaohei.js';

type Pt = [number, number];
type G = CanvasRenderingContext2D;
export type Scene = 'idle' | 'doze' | 'think' | 'read' | 'list' | 'search' | 'web' | 'edit' | 'run' | 'tool' | 'ask' | 'done' | 'fail' | 'stop';
export type Burst = 'found' | 'idea' | 'notes' | 'confetti' | 'sweat' | 'poof' | 'hearts';

const INK = '#1b0f25';
const SK = '#fdeee6';
const SEAT = 156;
const FONT = '-apple-system, "PingFang SC", "Noto Sans CJK SC", sans-serif';
const MONO = 'ui-monospace, Menlo, monospace';

const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function line(g: G, w = 5) {
  g.lineWidth = w;
  g.strokeStyle = INK;
  g.lineJoin = g.lineCap = 'round';
  g.stroke();
}
function rr(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}
function star(g: G, x: number, y: number, r: number, color = '#ffe08a') {
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      rr2 = i % 2 ? r * 0.35 : r;
    g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2);
  }
  g.closePath();
  g.fillStyle = color;
  g.fill();
}
function paw(g: G, p: Pt) {
  g.beginPath();
  g.ellipse(p[0], p[1], 22, 22, 0, 0, Math.PI * 2); // the same round ball hand as the renderer's
  g.fillStyle = SK;
  g.fill();
  line(g, 6);
  g.save();
  g.globalAlpha = 0.55;
  g.fillStyle = '#fff';
  g.beginPath();
  g.ellipse(p[0] - 6, p[1] - 7, 7, 5, -0.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
function fit(g: G, text: string, max: number) {
  if (g.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}

// ------------------------------------------------------------------------------- drawings
function folder(g: G, w: number, h: number, open: number, label: string, papers: string[]) {
  // back
  g.beginPath();
  g.moveTo(-w / 2, -h / 2 + 12);
  g.lineTo(-w / 2 + 44, -h / 2 + 12);
  g.lineTo(-w / 2 + 56, -h / 2);
  g.lineTo(w / 2, -h / 2);
  g.lineTo(w / 2, h / 2);
  g.lineTo(-w / 2, h / 2);
  g.closePath();
  g.fillStyle = '#e8b955';
  g.fill();
  line(g, 5);
  // papers sticking out as it opens
  const n = Math.min(3, Math.max(papers.length, 2));
  for (let i = 0; i < n; i++) {
    const px = -w / 2 + 14 + i * ((w - 28) / n),
      lift = open * (26 + (i % 2) * 8);
    rr(g, px, -h / 2 + 8 - lift, (w - 28) / n - 6, h - 10, 4);
    g.fillStyle = i % 2 ? '#eef4ff' : '#ffffff';
    g.fill();
    line(g, 3);
    if (papers[i] && open > 0.4) {
      g.fillStyle = '#4a4458';
      g.font = `600 13px ${MONO}`;
      g.fillText(fit(g, papers[i], (w - 28) / n - 14), px + 5, -h / 2 + 26 - lift);
    }
  }
  // front flap (swings down as it opens)
  g.save();
  g.translate(0, h / 2);
  g.scale(1, 1 - open * 0.45);
  g.beginPath();
  g.moveTo(-w / 2 - 2, -h + 22);
  g.lineTo(w / 2 + 2, -h + 22);
  g.lineTo(w / 2 - 2, 0);
  g.lineTo(-w / 2 + 2, 0);
  g.closePath();
  g.fillStyle = '#f3c967';
  g.fill();
  line(g, 5);
  g.restore();
  if (label) {
    g.fillStyle = '#6b4a12';
    g.font = `700 18px ${FONT}`;
    g.textAlign = 'center';
    g.fillText(fit(g, label, w - 20), 0, h / 2 - 12 - (h - 22) * (1 - open * 0.45) * 0.35);
    g.textAlign = 'left';
  }
}

function paper(g: G, w: number, h: number, lines: string[], name: string) {
  rr(g, -w / 2, -h / 2, w, h, 6);
  g.fillStyle = '#fffdf8';
  g.fill();
  line(g, 5);
  // folded corner
  g.beginPath();
  g.moveTo(w / 2 - 22, -h / 2);
  g.lineTo(w / 2, -h / 2 + 22);
  g.lineTo(w / 2 - 22, -h / 2 + 22);
  g.closePath();
  g.fillStyle = '#ece6da';
  g.fill();
  line(g, 3);
  g.fillStyle = '#8a6d3b';
  g.font = `700 14px ${FONT}`;
  g.fillText(fit(g, name, w - 40), -w / 2 + 12, -h / 2 + 22);
  g.font = `11px ${MONO}`;
  const rows = lines.length ? lines : ['', '', '', '', ''];
  rows.slice(0, 7).forEach((l, i) => {
    const y = -h / 2 + 42 + i * 15;
    if (l) {
      g.fillStyle = '#4a4458';
      g.fillText(fit(g, l, w - 24), -w / 2 + 12, y);
    } else {
      g.fillStyle = 'rgba(90,80,110,.35)';
      g.fillRect(-w / 2 + 12, y - 6, (w - 30) * (i % 3 === 2 ? 0.55 : 1), 3);
    }
  });
}

function magnifier(g: G, glint: number) {
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(38, -40);
  g.lineWidth = 16;
  g.strokeStyle = INK;
  g.lineCap = 'round';
  g.stroke();
  g.lineWidth = 9;
  g.strokeStyle = '#a0683f';
  g.stroke();
  g.beginPath();
  g.arc(68, -72, 44, 0, Math.PI * 2);
  g.fillStyle = 'rgba(200,232,255,.45)';
  g.fill();
  line(g, 8);
  g.save();
  g.clip();
  g.strokeStyle = 'rgba(255,255,255,.85)';
  g.lineWidth = 8;
  const gx = lerp(20, 120, glint);
  g.beginPath();
  g.moveTo(gx - 30, -110);
  g.lineTo(gx - 60, -30);
  g.stroke();
  g.restore();
}

function cloud(g: G, w: number, h: number, fill = '#ffffff') {
  g.beginPath();
  const bumps = 7;
  for (let i = 0; i <= bumps; i++) {
    const a = (i / bumps) * Math.PI * 2;
    const x = Math.cos(a) * w * 0.5,
      y = Math.sin(a) * h * 0.5;
    g.arc(x, y, Math.min(w, h) * 0.32, 0, Math.PI * 2);
  }
  g.fillStyle = fill;
  g.fill();
  g.beginPath();
  g.ellipse(0, 0, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
  g.fill();
}
function cloudOutline(g: G, w: number, h: number, fill: string) {
  g.save();
  // outline: draw a slightly bigger dark cloud, then the light one on top
  g.save();
  g.scale(1 + 10 / w, 1 + 10 / h);
  cloud(g, w, h, INK);
  g.restore();
  cloud(g, w, h, fill);
  g.restore();
}

function gear(g: G, r: number, a: number) {
  g.save();
  g.rotate(a);
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2,
      rr2 = i % 2 ? r * 0.78 : r;
    g.lineTo(Math.cos(ang) * rr2, Math.sin(ang) * rr2);
  }
  g.closePath();
  g.fillStyle = '#9aa3b8';
  g.fill();
  line(g, 3.5);
  g.beginPath();
  g.arc(0, 0, r * 0.32, 0, Math.PI * 2);
  g.fillStyle = '#fff';
  g.fill();
  line(g, 3);
  g.restore();
}

function bulb(g: G, glow: number) {
  g.save();
  g.globalAlpha = 0.35 * glow;
  g.beginPath();
  g.arc(0, -6, 40, 0, Math.PI * 2);
  g.fillStyle = '#ffe48a';
  g.fill();
  g.restore();
  g.beginPath();
  g.arc(0, -8, 20, Math.PI * 0.8, Math.PI * 2.2);
  g.lineTo(9, 16);
  g.lineTo(-9, 16);
  g.closePath();
  g.fillStyle = '#ffe06a';
  g.fill();
  line(g, 4);
  rr(g, -9, 16, 18, 10, 3);
  g.fillStyle = '#9aa3b8';
  g.fill();
  line(g, 3);
}

function globe(g: G, spin: number) {
  g.beginPath();
  g.arc(0, 0, 40, 0, Math.PI * 2);
  g.fillStyle = '#8fc8f0';
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = '#7fbf6a';
  for (let i = 0; i < 3; i++) {
    const x = ((spin * 60 + i * 55) % 160) - 80;
    g.beginPath();
    g.ellipse(x, (i - 1) * 16, 18, 11, 0.4, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(255,255,255,.7)';
  g.lineWidth = 3;
  for (const k of [-0.6, 0, 0.6]) {
    g.beginPath();
    g.ellipse(0, 0, 40 * Math.abs(Math.cos(spin + k * 2)), 40, 0, 0, Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(-40, 0);
  g.lineTo(40, 0);
  g.stroke();
  g.restore();
  g.beginPath();
  g.arc(0, 0, 40, 0, Math.PI * 2);
  line(g, 5);
}

function terminal(g: G, cmd: string, t: number) {
  const w = 230,
    h = 120;
  rr(g, -w / 2, -h / 2, w, h, 12);
  g.fillStyle = '#2a2738';
  g.fill();
  line(g, 5);
  for (const [i, c] of ['#f27b7b', '#f2c94c', '#7bd389'].entries()) {
    g.beginPath();
    g.arc(-w / 2 + 16 + i * 14, -h / 2 + 14, 4.5, 0, Math.PI * 2);
    g.fillStyle = c;
    g.fill();
  }
  g.font = `13px ${MONO}`;
  g.fillStyle = '#9fd38a';
  g.fillText(fit(g, '$ ' + cmd, w - 24), -w / 2 + 12, -h / 2 + 40);
  // output lines scrolling
  g.fillStyle = 'rgba(244,241,234,.55)';
  for (let i = 0; i < 3; i++) {
    const len = ((Math.sin(t * 3 + i * 1.7) + 1) / 2) * (w - 60) + 30;
    g.fillRect(-w / 2 + 12, -h / 2 + 52 + i * 12, len, 3);
  }
  // progress bar
  const p = (t * 0.35) % 1;
  rr(g, -w / 2 + 12, h / 2 - 20, w - 24, 9, 4.5);
  g.fillStyle = 'rgba(244,241,234,.18)';
  g.fill();
  rr(g, -w / 2 + 12, h / 2 - 20, (w - 24) * ease(p), 9, 4.5);
  g.fillStyle = '#e6b866';
  g.fill();
}

function toolbox(g: G, open: number, t: number) {
  rr(g, -70, -30, 140, 62, 8);
  g.fillStyle = '#d9534f';
  g.fill();
  line(g, 5);
  g.save();
  g.translate(-70, -30);
  g.rotate(-open * 0.9);
  rr(g, 0, -18, 140, 18, 6);
  g.fillStyle = '#e66b66';
  g.fill();
  line(g, 4.5);
  g.restore();
  rr(g, -16, -2, 32, 10, 3);
  g.fillStyle = '#f3e9da';
  g.fill();
  line(g, 3);
  if (open > 0.5 && t >= 0) {
    // a wrench spinning above
    g.save();
    g.translate(10, -86 + Math.sin(t * 3) * 6);
    g.rotate(t * 2.4);
    rr(g, -6, -30, 12, 60, 6);
    g.fillStyle = '#b8c0cf';
    g.fill();
    line(g, 4);
    g.beginPath();
    g.arc(0, -32, 14, 0.6, Math.PI * 2 - 0.6 + Math.PI);
    g.fillStyle = '#b8c0cf';
    g.fill();
    line(g, 4);
    g.restore();
  }
}

/** 0 wrench, 1 gear, 2 screwdriver */
function tool(g: G, kind: number) {
  if (kind === 1) return gear(g, 26, 0);
  if (kind === 2) {
    rr(g, -7, -40, 14, 34, 6);
    g.fillStyle = '#f2c94c';
    g.fill();
    line(g, 4);
    rr(g, -3, -6, 6, 40, 2);
    g.fillStyle = '#b8c0cf';
    g.fill();
    line(g, 3.5);
    return;
  }
  rr(g, -6, -26, 12, 52, 6);
  g.fillStyle = '#b8c0cf';
  g.fill();
  line(g, 4);
  g.beginPath();
  g.arc(0, -30, 13, 0.7, Math.PI * 2 - 0.7 + Math.PI);
  g.fillStyle = '#b8c0cf';
  g.fill();
  line(g, 4);
}

function speech(g: G, text: string, bob: number) {
  g.save();
  g.translate(0, bob);
  rr(g, -46, -40, 92, 70, 26);
  g.fillStyle = '#fff4d6';
  g.fill();
  line(g, 5);
  g.beginPath();
  g.moveTo(-26, 26);
  g.lineTo(-44, 52);
  g.lineTo(-6, 30);
  g.fillStyle = '#fff4d6';
  g.fill();
  line(g, 5);
  g.fillStyle = '#b9842d';
  g.font = `800 50px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 0, -4);
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.restore();
}

// ------------------------------------------------------------------------------- moving things
interface Sprite {
  born: number;
  life: number; // seconds; Infinity = until removed
  draw(g: G, age: number): void;
}

interface Held {
  kind: 'folder' | 'paper';
  name: string;
  lines: string[];
  born: number;
  from: Pt; // where it popped out of thin air
  fly: number; // seconds to reach her hands
  flip: number; // last page turn
}

/** CSS filter that turns her into a bronze statue (applied to the pet canvas) */
const BRONZE = 'grayscale(1) sepia(0.7) saturate(1.6) hue-rotate(-12deg) brightness(0.78) contrast(1.2)';

export function createProps(canvas: HTMLCanvasElement, pet: Xiaohei, petCanvas?: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!;
  let scene: Scene = 'idle';
  let sceneAt = 0;
  let target = '';
  let held: Held | null = null;
  const sprites: Sprite[] = [];
  let attention: Pt | null = null;
  let toolOpen = 0;
  /** statue: when she turned to bronze, and when the cracks started (0 = not cracking) */
  let stoneAt = 0;
  let crackAt = 0;
  let crackSeed: [number, number, number][] = [];
  /** the rough stone the Thinker sits on (replaces the desk while she is a statue) */
  let rockAt = 0;
  const ROCK: Pt[] = [
    [150, 1068], [160, 930], [178, 898], [214, 884], [262, 890], [300, 876], [352, 882], [405, 870],
    [455, 878], [505, 868], [552, 880], [600, 874], [640, 890], [668, 912], [680, 950], [690, 1068],
  ];

  const now = () => performance.now() / 1000;
  /** seated coords → where they are now (she may be standing) */
  let dy = 0;
  const at = (p: Pt): Pt => [p[0], p[1] + dy];
  /** where a folder / page settles: standing on the desk right in front of her, between her paws */
  const rest = (kind: Held['kind']): Pt => at([415, kind === 'folder' ? 852 : 838]);

  function add(s: Omit<Sprite, 'born'>) {
    sprites.push({ ...s, born: now() });
  }

  function poof(p: Pt, color = '#fff6c9') {
    // a puff and a few sparkles where something appears out of nowhere
    const seeds = Array.from({ length: 6 }, (_, i) => [((i / 6) * Math.PI * 2 + rnd(-0.3, 0.3)), rnd(30, 60)] as const);
    add({
      life: 0.6,
      draw(g, a) {
        const k = easeOut(a / 0.6);
        g.globalAlpha = 1 - k;
        g.beginPath();
        g.arc(p[0], p[1], 14 + k * 46, 0, Math.PI * 2);
        g.fillStyle = color;
        g.fill();
        for (const [ang, d] of seeds) star(g, p[0] + Math.cos(ang) * d * k * 1.4, p[1] + Math.sin(ang) * d * k * 1.4, 12 * (1 - k * 0.6));
        g.globalAlpha = 1;
      },
    });
  }

  function toss(h: Held) {
    // the old one is put aside: it slides off to the side of the desk and fades
    const from = rest(h.kind);
    const side = Math.random() < 0.5 ? -1 : 1;
    const to: Pt = at([415 + side * 280, 905]);
    add({
      life: 1.6,
      draw(g, a) {
        const k = easeOut(a / 0.7);
        const x = lerp(from[0], to[0], k),
          y = lerp(from[1], to[1], k) - Math.sin(k * Math.PI) * 60;
        g.save();
        g.globalAlpha = a < 0.9 ? 1 : Math.max(0, 1 - (a - 0.9) / 0.7);
        g.translate(x, y);
        g.rotate(side * k * 0.5);
        g.scale(lerp(1, 0.6, k), lerp(1, 0.6, k));
        if (h.kind === 'folder') folder(g, 170, 110, 0, h.name, []);
        else paper(g, 170, 136, h.lines, h.name);
        g.restore();
      },
    });
  }

  function spawn(kind: Held['kind'], name: string, lines: string[]) {
    if (held) toss(held);
    const from = at(kind === 'folder' ? [rnd(150, 680), rnd(170, 300)] : [rnd(300, 530), rnd(90, 150)]);
    poof(from);
    held = { kind, name, lines, born: now(), from, fly: kind === 'folder' ? 0.8 : 1.2, flip: now() };
  }

  function burst(b: Burst) {
    const head = at([415, 300]);
    if (b === 'found') {
      add({
        life: 1.2,
        draw(g, a) {
          const k = easeOut(a / 0.3);
          g.save();
          g.translate(head[0] + 150, head[1] - 40);
          g.scale(k * (1 + Math.sin(a * 12) * 0.05 * (1 - a)), k);
          g.globalAlpha = a > 0.9 ? 1 - (a - 0.9) / 0.3 : 1;
          g.font = `900 90px ${FONT}`;
          g.textAlign = 'center';
          g.lineWidth = 10;
          g.strokeStyle = INK;
          g.strokeText('!', 0, 30);
          g.fillStyle = '#ffcf4a';
          g.fillText('!', 0, 30);
          g.restore();
        },
      });
      const [, r] = pet.handPos();
      for (let i = 0; i < 5; i++) {
        const ang = rnd(0, Math.PI * 2),
          d = rnd(40, 80);
        add({
          life: 0.7,
          draw(g, a) {
            const k = easeOut(a / 0.7);
            g.globalAlpha = 1 - k;
            star(g, r[0] + 68 + Math.cos(ang) * d * k, r[1] - 72 + Math.sin(ang) * d * k, 16 * (1 - k * 0.5));
            g.globalAlpha = 1;
          },
        });
      }
    } else if (b === 'idea') {
      add({
        life: 1.4,
        draw(g, a) {
          g.save();
          g.translate(head[0] + 170, head[1] - 90 - easeOut(a) * 20);
          g.scale(easeOut(a / 0.25), easeOut(a / 0.25));
          g.globalAlpha = a > 1.1 ? 1 - (a - 1.1) / 0.3 : 1;
          bulb(g, 0.6 + Math.sin(a * 10) * 0.4);
          g.restore();
        },
      });
    } else if (b === 'notes') {
      for (let i = 0; i < 4; i++) {
        const delay = i * 0.45,
          dir = Math.random() < 0.5 ? -1 : 1;
        add({
          life: 1.8 + delay,
          draw(g, a) {
            const t = a - delay;
            if (t < 0) return;
            const k = t / 1.8;
            g.globalAlpha = Math.min(1, (1 - k) * 2);
            g.font = `800 ${34 + k * 10}px ${FONT}`;
            g.lineWidth = 6;
            g.strokeStyle = '#fff';
            const x = head[0] + dir * (120 + k * 60) + Math.sin(t * 5) * 12,
              y = head[1] + 120 - k * 160;
            const ch = i % 2 ? '♫' : '♪';
            g.strokeText(ch, x, y);
            g.fillStyle = '#7d6bb5';
            g.fillText(ch, x, y);
            g.globalAlpha = 1;
          },
        });
      }
    } else if (b === 'confetti') {
      const colors = ['#f27b7b', '#f2c94c', '#7bd389', '#7fb8f0', '#c49bf0', '#ffffff'];
      for (let i = 0; i < 48; i++) {
        const ang = rnd(-Math.PI * 0.95, -Math.PI * 0.05),
          v = rnd(260, 520),
          spin = rnd(-8, 8),
          c = colors[i % colors.length];
        add({
          life: 1.8,
          draw(g, a) {
            const x = head[0] + Math.cos(ang) * v * a,
              y = head[1] + 40 + Math.sin(ang) * v * a + 380 * a * a;
            g.save();
            g.globalAlpha = Math.min(1, (1.8 - a) * 2);
            g.translate(x, y);
            g.rotate(spin * a);
            g.fillStyle = c;
            g.fillRect(-7, -4, 14, 8);
            g.restore();
          },
        });
      }
      for (let i = 0; i < 6; i++) {
        const p: Pt = [head[0] + rnd(-220, 220), head[1] + rnd(-120, 160)],
          d = rnd(0, 0.6);
        add({
          life: 1.4 + d,
          draw(g, a) {
            const t = a - d;
            if (t < 0) return;
            g.globalAlpha = Math.max(0, 1 - t / 1.4);
            star(g, p[0], p[1], 14 + Math.sin(t * 14) * 5);
            g.globalAlpha = 1;
          },
        });
      }
    } else if (b === 'sweat') {
      add({
        life: 1.6,
        draw(g, a) {
          const p = at([590, 470]);
          g.globalAlpha = a > 1.2 ? 1 - (a - 1.2) / 0.4 : 1;
          g.beginPath();
          const y = p[1] + easeOut(a / 1.6) * 30;
          g.moveTo(p[0], y - 26);
          g.quadraticCurveTo(p[0] + 16, y, p[0], y + 8);
          g.quadraticCurveTo(p[0] - 16, y, p[0], y - 26);
          g.fillStyle = '#a8d8f5';
          g.fill();
          line(g, 4);
          g.globalAlpha = 1;
        },
      });
    } else if (b === 'hearts') {
      // patted: a few little hearts float up from her head
      for (let i = 0; i < 4; i++) {
        const delay = i * 0.18,
          x0 = head[0] + rnd(-90, 90),
          sway = rnd(-30, 30);
        add({
          life: 1.4 + delay,
          draw(g, a) {
            const t = a - delay;
            if (t < 0) return;
            const k = t / 1.4,
              x = x0 + Math.sin(t * 6) * 10 + sway * k,
              y = head[1] - 40 - k * 170,
              r = 16 * Math.min(1, t / 0.15);
            g.save();
            g.globalAlpha = Math.min(1, (1 - k) * 2);
            g.translate(x, y);
            g.beginPath();
            g.moveTo(0, r * 0.9);
            g.bezierCurveTo(-r * 1.6, -r * 0.2, -r * 0.6, -r * 1.3, 0, -r * 0.45);
            g.bezierCurveTo(r * 0.6, -r * 1.3, r * 1.6, -r * 0.2, 0, r * 0.9);
            g.fillStyle = '#ff8fab';
            g.fill();
            line(g, 4);
            g.restore();
          },
        });
      }
    } else if (b === 'poof') poof(head);
  }

  /** a rough stone rises out of the ground where the desk was (she will sit on it as the statue) */
  function pedestal(on: boolean) {
    if (on && !rockAt) {
      rockAt = now();
      poof(at([415, 960]), '#d9d2c4');
    } else if (!on) rockAt = 0;
  }

  function drawRock(g: G, rise: number) {
    g.save();
    g.translate(0, (1 - rise) * 130 + dy);
    g.beginPath();
    ROCK.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath();
    const gr = g.createLinearGradient(0, 870, 0, 1068);
    gr.addColorStop(0, '#a19c95');
    gr.addColorStop(1, '#6f6b66');
    g.fillStyle = gr;
    g.fill();
    line(g, 6);
    // strata, chips and cracks so it reads as rough stone
    g.strokeStyle = 'rgba(40,34,30,.45)';
    g.lineWidth = 3.5;
    for (const [x1, y1, x2, y2] of [
      [190, 940, 300, 952], [330, 925, 420, 936], [470, 945, 600, 934], [220, 1000, 340, 1012], [520, 1005, 650, 996],
      [380, 975, 395, 1010], [610, 920, 628, 962],
    ]) {
      g.beginPath();
      g.moveTo(x1, y1);
      g.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + 6, x2, y2);
      g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,.35)';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(220, 892);
    g.lineTo(300, 882);
    g.moveTo(455, 884);
    g.lineTo(540, 876);
    g.stroke();
    // the museum plaque on its front
    if (stoneAt) {
      g.globalAlpha = easeOut((now() - stoneAt) / 0.8);
      rr(g, 415 - 96, 968, 192, 46, 8);
      g.fillStyle = '#c9a24e';
      g.fill();
      line(g, 4);
      g.fillStyle = '#5a3f12';
      g.font = `800 24px ${FONT}`;
      g.textAlign = 'center';
      g.fillText('《思考者》', 415, 1000);
      g.textAlign = 'left';
      g.globalAlpha = 1;
    }
    g.restore();
  }

  /** she turns to bronze (the Thinker) */
  function statue() {
    stoneAt = now();
    crackAt = 0;
    if (petCanvas) {
      petCanvas.style.transition = 'filter 0.9s ease-in';
      petCanvas.style.filter = BRONZE;
    }
  }

  /** the statue cracks and bursts; returns ms until she is free */
  function shatter(): number {
    if (!stoneAt) return 0;
    crackAt = now();
    crackSeed = Array.from({ length: 7 }, () => [rnd(0, Math.PI * 2), rnd(120, 260), rnd(-0.5, 0.5)]);
    window.setTimeout(burstStatue, 320);
    return 340;
  }

  function burstStatue() {
    stoneAt = 0;
    crackAt = 0;
    if (petCanvas) {
      petCanvas.style.transition = 'none';
      petCanvas.style.filter = '';
    }
    const c = at([415, 640]);
    const tones = ['#8a6a45', '#a7834f', '#6e5233', '#b8935c'];
    for (let i = 0; i < 30; i++) {
      const p: Pt = [c[0] + rnd(-190, 190), c[1] + rnd(-330, 250)];
      const ang = Math.atan2(p[1] - c[1], p[0] - c[0]) + rnd(-0.4, 0.4),
        v = rnd(220, 520),
        spin = rnd(-9, 9),
        size = rnd(14, 34),
        col = tones[i % tones.length];
      const pts = Array.from({ length: 3 + (i % 2) }, (_, j) => {
        const a2 = (j / (3 + (i % 2))) * Math.PI * 2 + rnd(-0.4, 0.4);
        return [Math.cos(a2) * size * rnd(0.6, 1.1), Math.sin(a2) * size * rnd(0.6, 1.1)] as Pt;
      });
      add({
        life: 1.3,
        draw(g, a) {
          const x = p[0] + Math.cos(ang) * v * a,
            y = p[1] + Math.sin(ang) * v * a + 700 * a * a;
          g.save();
          g.globalAlpha = Math.min(1, (1.3 - a) * 2.5);
          g.translate(x, y);
          g.rotate(spin * a);
          g.beginPath();
          pts.forEach((q, j) => (j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
          g.closePath();
          g.fillStyle = col;
          g.fill();
          line(g, 3);
          g.restore();
        },
      });
    }
    poof(c, '#e0cfaa');
    poof(at([415, 420]), '#efe3c8');
    if (rockAt) {
      rockAt = 0;
      for (let i = 0; i < 16; i++) {
        const p: Pt = at([rnd(170, 670), rnd(890, 1040)]),
          vx = rnd(-160, 160),
          vy = rnd(-320, -120),
          spin = rnd(-6, 6),
          size = rnd(18, 40);
        add({
          life: 1.2,
          draw(g, a) {
            g.save();
            g.globalAlpha = Math.min(1, (1.2 - a) * 2.5);
            g.translate(p[0] + vx * a, p[1] + vy * a + 800 * a * a);
            g.rotate(spin * a);
            rr(g, -size / 2, -size / 2, size, size * 0.8, 5);
            g.fillStyle = i % 2 ? '#8d8882' : '#a39e97';
            g.fill();
            line(g, 3.5);
            g.restore();
          },
        });
      }
      poof(at([415, 980]), '#d9d2c4');
    }
  }

  function set(s: Scene) {
    if (s === scene) return;
    const was = scene;
    scene = s;
    sceneAt = now();
    attention = null;
    // things in her hands go away unless the new scene keeps holding the same kind of thing
    if (held && !((s === 'list' && held.kind === 'folder') || (s === 'read' && held.kind === 'paper'))) {
      toss(held);
      held = null;
    }
    if (s === 'done') burst('confetti');
    if (s === 'fail') burst('sweat');
    // things that appear out of nowhere arrive with a puff
    const [, r] = pet.handPos();
    if (s === 'search') poof([r[0] + 68, r[1] - 72]);
    if (s === 'web') poof(at([665, 560]));
    if (s === 'tool') poof(at([655, 1000]), '#ffe2d8');
    if (s === 'run') poof(at([668, 800]));
    if (s === 'ask') poof(at([630, 330]), '#fff4d6');
    if (was === 'tool') toolOpen = 0;
  }

  function work(name: string, lines: string[] = []) {
    if (scene === 'list' || scene === 'read') {
      const kind = scene === 'list' ? 'folder' : 'paper';
      if (held && held.kind === kind && held.name === name) {
        if (lines.length) held.lines = lines; // its real contents arrived
        return;
      }
      spawn(kind, name, lines);
    }
    target = name;
  }

  // ------------------------------------------------------------------ per-frame drawing
  function frame() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr),
      h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    const v = pet.view();
    dy = v.drop - SEAT;
    g.setTransform(v.sc * dpr, 0, 0, v.sc * dpr, v.ox * dpr, v.oy * dpr);
    g.lineJoin = g.lineCap = 'round';
    const t = now(),
      st = t - sceneAt;
    attention = null;

    // ---- the scene's standing props
    const head = at([415, 300]);
    if (scene === 'think') {
      // a thought bubble grows out of her head: little circles, then a cloud with dots or a gear
      const k = easeOut(st / 0.5);
      const cx = head[0] + 190,
        cy = head[1] - 120;
      for (const [i, r] of [
        [0, 9],
        [1, 14],
      ] as const) {
        if (k < 0.3 + i * 0.25) continue;
        g.beginPath();
        g.arc(head[0] + 95 + i * 40, head[1] - 20 - i * 40, r, 0, Math.PI * 2);
        g.fillStyle = '#fff';
        g.fill();
        line(g, 4);
      }
      if (k > 0.7) {
        g.save();
        g.translate(cx, cy);
        const s2 = ease((k - 0.7) / 0.3);
        g.scale(s2, s2);
        cloudOutline(g, 180, 112, '#ffffff');
        if (Math.floor(st / 4) % 2 === 1) gear(g, 26, st * 1.6);
        else
          for (let i = 0; i < 3; i++) {
            g.beginPath();
            g.arc(-34 + i * 34, -Math.max(0, Math.sin(st * 5 - i * 0.9)) * 12, 9, 0, Math.PI * 2);
            g.fillStyle = '#6a6576';
            g.fill();
          }
        g.restore();
      }
    } else if (scene === 'search') {
      // a magnifier appears in her paw and sweeps over the desk
      const [, r] = pet.handPos();
      const k = easeOut(st / 0.35);
      g.save();
      g.translate(r[0], r[1]);
      g.rotate(Math.sin(st * 2.2) * 0.25 - 0.1);
      g.scale(k, k);
      magnifier(g, (st * 0.7) % 1);
      g.restore();
      paw(g, r);
    } else if (scene === 'web') {
      // she has stood up; a big globe hovers beside her head, spinning, with little sparkles orbiting
      const c = at([665, 560 + Math.sin(st * 1.6) * 10]);
      const k = easeOut(st / 0.5);
      g.save();
      g.translate(c[0], c[1]);
      g.scale(1.7 * k, 1.7 * k);
      globe(g, st * 1.1);
      g.restore();
      for (let i = 0; i < 3; i++) {
        const ang = st * 1.8 + (i * Math.PI * 2) / 3;
        star(g, c[0] + Math.cos(ang) * 95 * k, c[1] + Math.sin(ang) * 40 * k, 9 + Math.sin(st * 6 + i) * 3);
      }
      attention = c;
    } else if (scene === 'edit') {
      // little code bits pop out of the keyboard as she types
      if (Math.random() < 0.06) {
        const ch = ['{ }', '</>', ';', '=>', '()', '#', '+'][Math.floor(rnd(0, 7))];
        const x0 = rnd(250, 600),
          drift = rnd(-40, 40);
        add({
          life: 1.3,
          draw(g, a) {
            const k = a / 1.3,
              p = at([x0 + drift * k, 920 - k * 170]);
            g.globalAlpha = Math.min(1, (1 - k) * 1.6);
            g.font = `800 ${30 + k * 6}px ${MONO}`;
            g.lineWidth = 7;
            g.strokeStyle = '#fff';
            g.strokeText(ch, p[0], p[1]);
            g.fillStyle = '#5d8a2a';
            g.fillText(ch, p[0], p[1]);
            g.globalAlpha = 1;
          },
        });
      }
    } else if (scene === 'run') {
      // a little terminal floats beside her, over the corner of the desk
      const p = at([668, 800 + Math.sin(st * 1.4) * 5]);
      g.save();
      g.translate(p[0], p[1]);
      const k = easeOut(st / 0.4) * 0.8;
      g.scale(k, k);
      terminal(g, target || 'running…', st);
      g.restore();
      attention = p;
    } else if (scene === 'tool') {
      // she has stood up; a toolbox at her feet opens and tosses tools up one by one
      toolOpen = Math.min(1, toolOpen + 0.04);
      const p = at([655, 1010]);
      g.save();
      g.translate(p[0], p[1]);
      toolbox(g, ease(toolOpen), -1); // -1: no built-in wrench, the tools fly instead
      g.restore();
      const period = 1.1,
        n = Math.floor(st / period),
        ft = st - n * period;
      if (toolOpen > 0.6) {
        const kind = n % 3,
          side = n % 2 ? 1 : -1,
          up = 230 + (n % 3) * 30;
        const x = p[0] + side * ft * 40,
          y = p[1] - 40 - (4 * up * (ft / period) * (1 - ft / period));
        g.save();
        g.translate(x, y);
        g.rotate(ft * 7 * side);
        tool(g, kind);
        g.restore();
        attention = [x, y];
      } else attention = [p[0], p[1] - 40];
    } else if (scene === 'ask') {
      g.save();
      const p = at([630, 330]);
      g.translate(p[0], p[1]);
      const k = easeOut(st / 0.35);
      g.scale(k, k);
      speech(g, '?', Math.sin(st * 4) * 6);
      g.restore();
    } else if (scene === 'fail') {
      g.save();
      const p = at([415, 175]);
      g.translate(p[0] + Math.sin(st * 2) * 10, p[1]);
      const k = easeOut(st / 0.4);
      g.scale(k, k);
      cloudOutline(g, 170, 80, '#b8bcc8');
      g.restore();
      for (let i = 0; i < 3; i++) {
        const y = ((st * 160 + i * 40) % 110) + 0;
        g.beginPath();
        g.moveTo(p[0] - 40 + i * 40, p[1] + 40 + y);
        g.lineTo(p[0] - 46 + i * 40, p[1] + 56 + y);
        line(g, 4);
      }
    } else if (scene === 'doze') {
      // Z z z drifting up
      for (let i = 0; i < 3; i++) {
        const k = ((st * 0.35 + i / 3) % 1),
          p = at([520 + k * 120, 430 - k * 220]);
        g.globalAlpha = Math.sin(k * Math.PI);
        g.font = `900 ${28 + k * 30}px ${FONT}`;
        g.lineWidth = 6;
        g.strokeStyle = '#fff';
        g.strokeText('Z', p[0], p[1]);
        g.fillStyle = '#6f7fb0';
        g.fillText('Z', p[0], p[1]);
        g.globalAlpha = 1;
      }
    } else if (scene === 'stop') {
      g.save();
      const p = at([610, 330]);
      g.translate(p[0], p[1]);
      g.globalAlpha = Math.max(0, 1 - st / 2.5);
      speech(g, '…', 0);
      g.restore();
    }

    // ---- the Thinker: the rock she sits on (with its plaque), and cracks just before she bursts out
    if (rockAt) drawRock(g, easeOut((t - rockAt) / 0.3));
    if (stoneAt) {
      if (crackAt) {
        const c = at([415, 600]),
          k2 = easeOut((t - crackAt) / 0.3);
        for (const [ang, len, bend] of crackSeed) {
          g.beginPath();
          g.moveTo(c[0], c[1]);
          const mx = c[0] + Math.cos(ang + bend) * len * 0.5 * k2,
            my = c[1] + Math.sin(ang + bend) * len * 0.5 * k2;
          g.lineTo(mx, my);
          g.lineTo(c[0] + Math.cos(ang) * len * k2, c[1] + Math.sin(ang) * len * k2);
          g.lineWidth = 5;
          g.strokeStyle = '#2b1d0c';
          g.stroke();
        }
      }
    }

    // ---- the folder / page: flies in from thin air and lands on the desk in front of her
    if (held) {
      const a = t - held.born,
        k = ease(a / held.fly);
      const to = rest(held.kind);
      let x: number, y: number, rot: number, sc: number;
      if (held.kind === 'folder') {
        // an arc from where it popped up into her hands, spinning a little
        const mid: Pt = [(held.from[0] + to[0]) / 2, Math.min(held.from[1], to[1]) - 120];
        x = (1 - k) * (1 - k) * held.from[0] + 2 * k * (1 - k) * mid[0] + k * k * to[0];
        y = (1 - k) * (1 - k) * held.from[1] + 2 * k * (1 - k) * mid[1] + k * k * to[1];
        rot = (1 - k) * Math.sin(a * 9) * 0.5;
        sc = lerp(0.35, 1, easeOut(a / 0.35));
      } else {
        // a page flutters down, swaying side to side
        x = lerp(held.from[0], to[0], k) + Math.sin(a * 5) * 50 * (1 - k);
        y = lerp(held.from[1], to[1], k);
        rot = Math.sin(a * 5) * 0.45 * (1 - k);
        sc = lerp(0.5, 1, easeOut(a / 0.4));
      }
      if (k < 1) attention = [x, y]; // she watches it come
      const caught = a >= held.fly;
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.scale(sc, sc);
      if (caught) {
        // a little squash as it lands on the desk, pivoting on its bottom edge
        const land = (a - held.fly) / 0.3;
        const squash = land < 1 ? 1 - Math.sin(land * Math.PI) * 0.1 : 1;
        const hh = held.kind === 'folder' ? 60 : 75;
        g.translate(0, hh);
        g.scale(1 + (1 - squash) * 0.6, squash);
        g.translate(0, -hh);
      }
      if (held.kind === 'folder') folder(g, 190, 120, ease((a - held.fly) / 0.4), held.name, held.lines);
      else {
        // page turns now and then: squash horizontally and come back
        const ft = t - held.flip;
        if (caught && ft > 2.6) held.flip = t;
        const squash = ft < 0.35 ? Math.abs(Math.cos((ft / 0.35) * Math.PI)) : 1;
        g.scale(Math.max(0.08, squash), 1);
        paper(g, 190, 150, held.lines, held.name);
      }
      g.restore();
      if (caught && dy > -20) {
        // her paws resting on its two bottom corners, keeping it open on the desk
        const [l, r] = pet.handPos();
        paw(g, l);
        paw(g, r);
      }
    }

    // ---- one-off effects
    for (let i = sprites.length - 1; i >= 0; i--) {
      const s = sprites[i],
        a = t - s.born;
      if (a > s.life) {
        sprites.splice(i, 1);
        continue;
      }
      s.draw(g, a);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    /** which scene to show (follows her state) */
    set,
    /** a new thing to work on: a folder / file name, and the real contents when they arrive */
    work,
    burst,
    /** a world point she should be looking at (something flying in), or null */
    attention: () => attention,
    /** is she holding something (her hands should stay in holding position) */
    holding: () => held !== null,
    statue,
    shatter,
    pedestal,
  };
}
