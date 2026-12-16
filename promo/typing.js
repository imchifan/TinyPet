// The moving picture at the top of the README (user, 2026-12-16: 演示能不能直接在github里面展示, 就演示敲键盘从开始敲到趴下的即可): she types, is happy, laughs, sweats, gets tired
// and lies down. Drawn with her real renderer; only the time each mood takes is shortened (in the app it is about 15 s of fast typing, JSEC). Each picture goes
// to sink.py as WebP, webp.py puts them together. Not part of the app.
import { createXiaohei } from '/src/pet/xiaohei.js';
let seed = 20261217;
Math.random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const W = 960, H = 540, out = document.getElementById('out'), g = out.getContext('2d', { alpha: false }), petCv = document.getElementById('pet');
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), back = (u, s = 2) => ((u = cl(u) - 1), 1 + (s + 1) * u ** 3 + s * u ** 2);
/** [from, mood (null = none yet), keys a second, words, colour, what is under them] */
const ACTS = [[0, null, 4.5, '开始打字', '#2f2b45', '你敲哪个键，她就敲哪个键'], [1.8, 1, 6, '越打越开心', '#6f5fd0', '打得快，她会微笑'], [3.7, 2, 8, '大笑', '#e0559a', '再快一点'], [5.9, 3, 9, '冒汗了', '#3d93d6', '一直飞快地打'], [8.1, 4, 7.5, '有点累', '#8a7fb8', '还在打…'], [10.2, 5, 0, '干不动了', '#5d567d', '歇一会儿就好']];
export const END = 13.2;
const TEXT = 'SHE TYPES ALONG WITH YOU AND THE FASTER YOU GO THE HAPPIER SHE GETS UNTIL IT IS ALL A BIT TOO MUCH FOR ONE SMALL DRAGON';
const script = [];
let i = 0;
for (let n = 0; n < ACTS.length; n++) {
  const [from, mood, rate] = ACTS[n], to = ACTS[n + 1]?.[0] ?? END;
  if (mood) script.push([from, () => pet.joyDemo(mood, false, (to - from + 0.1) * 1000)]);
  if (rate) for (let t = from + (n ? 0 : 0.35); t < to - 0.02; t += (0.72 + Math.random() * 0.56) / rate) { const c = TEXT[i++ % TEXT.length], k = c === ' ' ? ' ' : c; script.push([t, () => pet.key(k)], [t + 0.07, () => pet.keyUp(k)]); }
}
script.sort((a, b) => a[0] - b[0]);
let pet, pic, ticks = 0, at = 0;
export async function setup() {
  await document.fonts.load('700 60px "Yuanti SC"');
  pet = createXiaohei(petCv, { storage: false, direct: true, pin: true });
  pet.setPose('sit'); pet.setKeyboard('60'); pet.setKbFacing('user'); pet.start();
  await new Promise((r) => setTimeout(r, 1800));
  pet.stop();
  for (let k = 0; k < 90; k++) pet.tick(1 / 60);
  pic = document.getElementById('pet-pic') || petCv;
}
function picture(t) {
  const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, '#ece7ff'); q.addColorStop(1, '#ffeaf3'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  const h = 520, w = (h * pic.width) / pic.height; g.drawImage(pic, 400, 16, w, h);
  let n = 0; while (ACTS[n + 1]?.[0] <= t) n++;
  const [from, , , s, color, small] = ACTS[n], u = (t - from) / 0.3, k = 0.7 + 0.3 * back(u);
  g.save(); g.globalAlpha = n ? cl(u * 3) : 1; g.translate(64, 236); g.scale(n ? k : 1, n ? k : 1); g.font = '700 60px "Yuanti SC", "PingFang SC", sans-serif'; g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = '#fff'; g.strokeText(s, 0, 0); g.fillStyle = color; g.fillText(s, 0, 0);
  g.font = '400 24px "Yuanti SC", "PingFang SC", sans-serif'; g.fillStyle = '#6b6488'; g.fillText(small, 3, 50); g.restore();
  for (let d = 0; d < ACTS.length; d++) { g.fillStyle = d <= n ? ACTS[n][4] : '#d3cbea'; g.beginPath(); g.roundRect(67 + d * 34, 320, 24, 7, 3.5); g.fill(); } // how far it has got
  const fade = Math.max(1 - t / 0.2, (t - END + 0.25) / 0.25); if (fade > 0) { g.globalAlpha = cl(fade); g.fillStyle = '#f3ebfb'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
}
function tickTo(t) { while (ticks / 60 < t) { ticks++; while (script[at]?.[0] <= ticks / 60) script[at++][1](); pet.tick(1 / 60); } }
window.typing = { setup, END, out, show(t) { tickTo(t); picture(t); } };
