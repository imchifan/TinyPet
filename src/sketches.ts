// Dev-only sketch sheet (sketches.html): 小黑's working poses for review before they go into the renderer.
// The pet itself is the real renderer (pose, hands, gaze); props are drafted on an overlay in world units.
import { createXiaohei, type Face } from './pet/xiaohei.js';
import { FACES } from './pet/faces';

type G = CanvasRenderingContext2D;
type Pt = [number, number];
interface Pose {
  title: string;
  tag: string;
  note: string;
  hands: [Pt | null, Pt | null];
  yaw: number;
  pitch: number;
  mode?: 'idle' | 'surprise' | 'shy' | 'meh';
  face: Face | null;
  type?: boolean;
  props(g: G): void;
}

const INK = '#1b0f25';

// real files from this project, so the props show what she would really be reading
const AGENTS = import.meta.glob('/src/agents/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const FILE_NAMES = Object.keys(AGENTS).map((k) => k.split('/').pop()!);
const TYPES_LINES = (AGENTS['/src/agents/types.ts'] || '').split('\n').filter((l) => l.trim());
function code(g: G, x: number, y: number, rows: string[], w: number, size = 13) {
  g.save();
  g.beginPath();
  g.rect(x, y - size, w, rows.length * (size + 4) + 4);
  g.clip();
  g.fillStyle = '#4a4458';
  g.font = `${size}px ui-monospace, Menlo, monospace`;
  g.textBaseline = 'alphabetic';
  rows.forEach((r, i) => g.fillText(r, x, y + i * (size + 4)));
  g.restore();
}

function outline(g: G, w = 5) {
  g.lineWidth = w;
  g.strokeStyle = INK;
  g.lineJoin = g.lineCap = 'round';
  g.stroke();
}
function rr(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}
function paw(g: G, x: number, y: number) {
  // the paw over a prop's edge, so it reads as "holding"
  g.beginPath();
  g.ellipse(x, y, 17, 14, 0, 0, Math.PI * 2);
  g.fillStyle = '#fbe9dd';
  g.fill();
  outline(g, 4.5);
}
function lines(g: G, x: number, y: number, w: number, n: number, gap = 11) {
  g.strokeStyle = 'rgba(90,80,110,.45)';
  g.lineWidth = 3;
  for (let i = 0; i < n; i++) {
    g.beginPath();
    g.moveTo(x, y + i * gap);
    g.lineTo(x + w * (i % 3 === 2 ? 0.6 : 1), y + i * gap);
    g.stroke();
  }
}

const POSES: Pose[] = [
  {
    title: '思考',
    tag: '💭 在想…',
    note: '歪着头、眼睛往上瞟，嘴巴撇向一边，眉毛微微皱起；呆毛弯下来，双手安静地叠在桌上。头顶思考泡泡里的「…」轮流跳动，尾巴慢慢摆。',
    hands: [[392, 904], [446, 910]],
    yaw: -0.7,
    pitch: -0.9,
    face: FACES.think,
    props(g) {
      for (const [x, y, r] of [
        [292, 318, 9],
        [250, 270, 14],
      ] as const) {
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fillStyle = '#fff';
        g.fill();
        outline(g, 4);
      }
      g.beginPath();
      g.ellipse(160, 190, 82, 52, 0, 0, Math.PI * 2);
      g.fillStyle = '#fff';
      g.fill();
      outline(g, 5);
      g.fillStyle = '#6a6576';
      for (const x of [128, 160, 192]) {
        g.beginPath();
        g.arc(x, 192, 8, 0, Math.PI * 2);
        g.fill();
      }
    },
  },
  {
    title: '翻文件',
    tag: '📄 chat.ts',
    note: '双手捧起一份文件，眼皮微垂、低头一行行看，神情平静专注；隔一会儿翻一页，连着读好几个文件时标签换成新的文件名。',
    face: FACES.read,
    hands: [[300, 872], [534, 872]],
    yaw: 0,
    pitch: 0.75,
    props(g) {
      g.save();
      g.translate(417, 836);
      g.rotate(-0.04);
      g.scale(1.35, 1.35);
      // open booklet
      g.beginPath();
      g.moveTo(-100, -46);
      g.quadraticCurveTo(-50, -58, 0, -44);
      g.quadraticCurveTo(50, -58, 100, -46);
      g.lineTo(100, 44);
      g.quadraticCurveTo(50, 32, 0, 46);
      g.quadraticCurveTo(-50, 32, -100, 44);
      g.closePath();
      g.fillStyle = '#fffdf8';
      g.fill();
      outline(g, 5);
      g.beginPath();
      g.moveTo(0, -44);
      g.lineTo(0, 46);
      outline(g, 3);
      code(g, -92, -24, TYPES_LINES.slice(0, 5), 86, 11);
      code(g, 6, -24, TYPES_LINES.slice(5, 10), 86, 11);
      g.restore();
      paw(g, 288, 872);
      paw(g, 546, 872);
    },
  },
  {
    title: '翻文件夹',
    tag: '📂 src/agents',
    note: '桌上摊开一个文件夹，一只手按住，另一只手一格一格点过去；眉毛微抬、嘴巴小小地「哦」，像在找东西。',
    face: FACES.list,
    hands: [[248, 908], [372, 880]],
    yaw: -0.3,
    pitch: 0.85,
    props(g) {
      // folder lying on the desk, papers sticking out
      g.beginPath();
      g.moveTo(206, 860);
      g.lineTo(276, 860);
      g.lineTo(290, 874);
      g.lineTo(452, 874);
      g.lineTo(460, 968);
      g.lineTo(198, 968);
      g.closePath();
      g.fillStyle = '#f0c96e';
      g.fill();
      outline(g, 5);
      const papers: [number, string][] = [
        [222, '#ffffff'],
        [300, '#eaf2ff'],
        [378, '#ffffff'],
      ];
      papers.forEach(([x, c], i) => {
        rr(g, x, 840, 70, 76, 4);
        g.fillStyle = c;
        g.fill();
        outline(g, 3.5);
        code(g, x + 6, 860, [FILE_NAMES[i] || ''], 60, 13);
        lines(g, x + 9, 876, 50, 3, 10);
      });
      g.beginPath();
      g.moveTo(196, 900);
      g.lineTo(464, 900);
      g.lineTo(462, 968);
      g.lineTo(198, 968);
      g.closePath();
      g.fillStyle = '#e8b955';
      g.fill();
      outline(g, 5);
      // pointing finger
      g.beginPath();
      g.moveTo(372, 880);
      g.lineTo(380, 852);
      outline(g, 10);
      g.strokeStyle = '#fbe9dd';
      g.lineWidth = 5;
      g.stroke();
      paw(g, 372, 884);
      paw(g, 248, 912);
    },
  },
  {
    title: '搜索',
    tag: '🔍 "splitMood"',
    note: '举着放大镜在桌面上左右扫，眯起眼、皱着眉、抿着嘴，很较真；找到了会停一下、耳朵抖一抖。',
    face: FACES.search,
    hands: [null, [560, 880]],
    yaw: 0.4,
    pitch: 0.6,
    props(g) {
      g.beginPath();
      g.moveTo(560, 880);
      g.lineTo(600, 840);
      g.lineWidth = 14;
      g.strokeStyle = INK;
      g.stroke();
      g.lineWidth = 8;
      g.strokeStyle = '#8a5a3a';
      g.stroke();
      g.beginPath();
      g.arc(640, 796, 58, 0, Math.PI * 2);
      g.fillStyle = 'rgba(200,230,255,.45)';
      g.fill();
      outline(g, 7);
      g.beginPath();
      g.arc(626, 780, 24, Math.PI * 1.05, Math.PI * 1.55);
      g.strokeStyle = 'rgba(255,255,255,.9)';
      g.lineWidth = 6;
      g.stroke();
      paw(g, 556, 884);
    },
  },
  {
    title: '改文件',
    tag: '✏️ main.ts',
    note: '认真敲键盘（比现在快），眼神坚定、嘴角微微一翘，有点得意；键盘上方冒出一小串代码符号飘走。',
    face: FACES.edit,
    hands: [null, null],
    yaw: 0.05,
    pitch: 0.7,
    type: true,
    props(g) {
      const bits: [number, number, string, number][] = [
        [176, 880, '</>', 0.95],
        [130, 812, '{ }', 0.7],
        [664, 872, '✓', 0.95],
        [712, 806, ';', 0.55],
        [190, 748, '=', 0.4],
      ];
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (const [x, y, t, a] of bits) {
        g.font = '700 46px ui-monospace, Menlo, monospace';
        g.globalAlpha = a;
        g.lineWidth = 7;
        g.strokeStyle = '#fff';
        g.strokeText(t, x, y);
        g.fillStyle = '#5d7d2a';
        g.fillText(t, x, y);
      }
      g.globalAlpha = 1;
    },
  },
  {
    title: '等你批准',
    tag: '✋ 等你批准',
    note: '转过来看着你，眼睛睁大、眉毛担心地上扬、小嘴张开，脸有点红；举起「？」小牌子，隔一会儿轻轻晃一下。',
    face: FACES.ask,
    hands: [null, [596, 668]],
    yaw: 0,
    pitch: 0,
    props(g) {
      g.beginPath();
      g.moveTo(598, 664);
      g.lineTo(622, 500);
      g.lineWidth = 12;
      g.strokeStyle = INK;
      g.stroke();
      g.lineWidth = 6;
      g.strokeStyle = '#b98a5a';
      g.stroke();
      rr(g, 556, 396, 140, 108, 16);
      g.fillStyle = '#fff4d6';
      g.fill();
      outline(g, 5);
      g.fillStyle = '#b9842d';
      g.font = '800 64px -apple-system, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('?', 626, 452);
      paw(g, 598, 668);
    },
  },
];

let wear: Record<string, unknown> = {};
try {
  wear = JSON.parse(localStorage.getItem('xiaohei-wear') || '{}') || {};
} catch {
  /* default look */
}

const grid = document.getElementById('grid')!;
for (const p of POSES) {
  const fig = document.createElement('figure');
  fig.innerHTML = `<div class="stage"><canvas class="pet"></canvas><canvas class="props"></canvas><div class="tag"></div></div><figcaption><b></b><span></span></figcaption>`;
  fig.querySelector('.tag')!.textContent = p.tag;
  fig.querySelector('b')!.textContent = p.title;
  fig.querySelector('figcaption span')!.textContent = p.note;
  grid.append(fig);

  const petCanvas = fig.querySelector<HTMLCanvasElement>('canvas.pet')!;
  const propCanvas = fig.querySelector<HTMLCanvasElement>('canvas.props')!;
  const pet = createXiaohei(petCanvas, { storage: false, box: [36, 74, 796, 1068] });
  pet.resize();
  pet.setHands(p.hands);
  pet.setFace(p.face);
  pet.shot({ ...(wear as object), mode: p.mode || 'idle', yaw: p.yaw, pitch: p.pitch, type: p.type });

  // props in world units, through the renderer's own world → screen mapping
  const dpr = Math.min(2, devicePixelRatio || 1);
  propCanvas.width = propCanvas.clientWidth * dpr;
  propCanvas.height = propCanvas.clientHeight * dpr;
  const g = propCanvas.getContext('2d')!;
  const v = pet.view();
  g.setTransform(v.sc * dpr, 0, 0, v.sc * dpr, v.ox * dpr, v.oy * dpr);
  p.props(g);
}
