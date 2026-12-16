// The moving picture at the top of the README (user, 2026-12-16: 演示能不能直接在github里面展示, 就演示敲键盘从开始敲到趴下的即可): she types, is happy, laughs, sweats, gets tired
// and lies down. Drawn with her real renderer; only the time each mood takes is shortened (in the app it is about 15 s of fast typing, JSEC). Each picture goes
// to sink.py as WebP (only what has changed: `film`), webp.py puts them together. Kept small: GitHub can be so slow that a big one stutters (user: 太卡了). Not part of the app.
import { createXiaohei } from '/src/pet/xiaohei.js';
let seed = 20261217;
Math.random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const K = +(new URLSearchParams(location.search).get('k') || 1), W = 800 * K, H = 400 * K, out = document.getElementById('out'), g = out.getContext('2d', { alpha: false, willReadFrequently: true }), petCv = document.getElementById('pet');
out.width = W; out.height = H;
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), back = (u, s = 2) => ((u = cl(u) - 1), 1 + (s + 1) * u ** 3 + s * u ** 2);
/** [from, mood (null = none yet), keys a second, words, colour, what is under them] */
const ACTS = [[0, null, 5, '开始打字', '#2f2b45', '你敲哪个键，她就敲哪个键'], [1.4, 1, 6.5, '越打越开心', '#6f5fd0', '打得快，她会微笑'], [3.0, 2, 8, '大笑', '#e0559a', '再快一点'], [4.7, 3, 9, '冒汗了', '#3d93d6', '一直飞快地打'], [6.4, 4, 7.5, '有点累', '#8a7fb8', '还在打…'], [8.0, 5, 0, '干不动了', '#5d567d', '歇一会儿就好']];
export const END = 10.4;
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
  // (one plain colour behind her, so that only what moves has to be stored again)
  g.setTransform(K, 0, 0, K, 0, 0); g.fillStyle = '#f1ebff'; g.fillRect(0, 0, 800, 400);
  g.imageSmoothingQuality = 'high'; const h = 398, w = (h * pic.width) / pic.height; g.drawImage(pic, 378, 4, w, h);
  let n = 0; while (ACTS[n + 1]?.[0] <= t) n++;
  const [from, , , s, color, small] = ACTS[n], u = (t - from) / 0.26, k = n ? 0.75 + 0.25 * back(u) : 1;
  g.save(); g.translate(48, 180); g.scale(k, k); g.font = '700 50px "Yuanti SC", "PingFang SC", sans-serif'; g.lineJoin = 'round'; g.lineWidth = 8; g.strokeStyle = '#fff'; g.strokeText(s, 0, 0); g.fillStyle = color; g.fillText(s, 0, 0);
  g.font = '400 20px "Yuanti SC", "PingFang SC", sans-serif'; g.fillStyle = '#6b6488'; g.fillText(small, 3, 40); g.restore();
  for (let d = 0; d < ACTS.length; d++) { g.fillStyle = d <= n ? ACTS[n][4] : '#d3cbea'; g.beginPath(); g.roundRect(51 + d * 28, 246, 20, 6, 3); g.fill(); } // how far it has got
}
function tickTo(t) { while (ticks / 60 < t) { ticks++; while (script[at]?.[0] <= ticks / 60) script[at++][1](); pet.tick(1 / 60); } }
/** every picture as what has changed since the one before: { x, y, blob }, see-through where nothing has, as a film does it. A square of 16 pixels is stored again as
 *  soon as `few` of its pixels look different (by more than `far`, 0 … 765; by the mean of a square, bits of her lines stayed behind round her horns); anything that
 *  differs at all is stored after `late` pictures */
async function film(fps, q, far, few, late, each) {
  const X = out.width, Y = out.height, B = 16, bx = Math.ceil(X / B), by = Math.ceil(Y / B), part = document.createElement('canvas'), p = part.getContext('2d');
  const shown = new Uint8ClampedArray(X * Y * 4), age = new Uint8Array(bx * by);
  for (let f = 0; f < Math.round(END * fps); f++) {
    tickTo(f / fps); picture(f / fps);
    const now = g.getImageData(0, 0, X, Y).data, take = new Uint8Array(bx * by);
    let x0 = bx, y0 = by, x1 = 0, y1 = 0;
    for (let v = 0; v < by; v++) for (let u = 0; u < bx; u++) {
      let any = 0, sum = 0; const xe = Math.min(X, (u + 1) * B), ye = Math.min(Y, (v + 1) * B);
      for (let y = v * B; y < ye; y++) for (let x = u * B, i = (y * X + x) * 4; x < xe; x++, i += 4) { const d = Math.abs(now[i] - shown[i]) + Math.abs(now[i + 1] - shown[i + 1]) + Math.abs(now[i + 2] - shown[i + 2]); if (d) any = 1; if (d > far) sum++; }
      const k = v * bx + u; age[k] = any ? age[k] + 1 : 0;
      if (f && sum < few && !(any && age[k] >= late)) continue;
      take[k] = 1; age[k] = 0; x0 = Math.min(x0, u); x1 = Math.max(x1, u + 1); y0 = Math.min(y0, v); y1 = Math.max(y1, v + 1);
    }
    if (!x1) (x0 = y0 = 0), (x1 = y1 = 1);
    part.width = Math.min(X, x1 * B) - x0 * B; part.height = Math.min(Y, y1 * B) - y0 * B;
    for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) if (take[v * bx + u]) {
      const w = Math.min(X, (u + 1) * B) - u * B, h = Math.min(Y, (v + 1) * B) - v * B;
      p.drawImage(out, u * B, v * B, w, h, (u - x0) * B, (v - y0) * B, w, h);
      for (let y = v * B; y < v * B + h; y++) { const a = (y * X + u * B) * 4; shown.set(now.subarray(a, a + w * 4), a); }
    }
    await each(f, { x: x0 * B, y: y0 * B, blob: await new Promise((r) => part.toBlob(r, 'image/webp', q)) });
  }
}
window.typing = { setup, END, out, film, show(t) { tickTo(t); picture(t); } };
