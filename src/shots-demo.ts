// 清理截图 as a preview on a small stage: the phone's 表情 / 动作 page (src/acts.ts, user 2026-12-15: 要把清理截图也放进表情预览中). Made-up screenshots lie on both sides of
// her; her tail slaps the delete key and they are gone. No real file is looked at or touched.
import type { createXiaohei } from './pet/xiaohei.js';

/** a made-up screenshot: a little window with text, a chart or a picture in it */
function fakeShot(i: number) {
  const c = document.createElement('canvas'), w = (c.width = 150), h = (c.height = [94, 70, 110, 84][i % 4]), g = c.getContext('2d')!, hue = (i * 47) % 360;
  const dark = i % 3 === 0;
  g.fillStyle = dark ? '#20222b' : '#fbfbfd'; g.fillRect(0, 0, w, h); g.fillStyle = dark ? '#2d303b' : '#e9e9ef'; g.fillRect(0, 0, w, 11);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((q, k) => { g.fillStyle = q; g.beginPath(); g.arc(7 + k * 8, 5.5, 2.4, 0, 7); g.fill(); });
  if (i % 4 === 1) for (let k = 0; k < 7; k++) { g.fillStyle = `hsl(${hue},60%,${55 + k * 4}%)`; const q = 8 + ((i * 13 + k * 29) % (h - 30)); g.fillRect(14 + k * 18, h - 6 - q, 12, q); }
  else if (i % 4 === 2) { g.fillStyle = `hsl(${hue},55%,72%)`; g.fillRect(8, 18, w - 16, h - 26); g.fillStyle = `hsl(${(hue + 40) % 360},50%,50%)`; g.beginPath(); g.moveTo(8, h - 8); g.lineTo(52, 40); g.lineTo(84, h - 30); g.lineTo(104, 52); g.lineTo(w - 8, h - 8); g.fill(); }
  else for (let k = 0; k < (h - 24) / 8; k++) { g.fillStyle = k % 4 === 1 ? `hsl(${hue},70%,60%)` : dark ? '#7d8190' : '#b9bcc8'; g.fillRect(k % 3 ? 16 : 9, 19 + k * 8, 40 + ((i * 31 + k * 53) % 84), 3); }
  return c.toDataURL();
}

/** plays it once over `canvas` (hers); `says` gets what to say meanwhile, '' at the end. Gives a stop function */
export function demoShots(pet: ReturnType<typeof createXiaohei>, canvas: HTMLCanvasElement, says: (text: string) => void): () => void {
  const stage = canvas.parentElement as HTMLElement, W = stage.clientWidth, H = stage.clientHeight, w = Math.min(40, W * 0.15), rows = 5, box = document.createElement('div');
  box.style.cssText = 'position:absolute;inset:0;pointer-events:none';
  for (let i = 0; i < rows * 2; i++) {
    const p = new Image();
    p.src = fakeShot(i);
    p.alt = '';
    p.style.cssText = `position:absolute;width:${w}px;${i % 2 ? 'right' : 'left'}:7px;top:${8 + Math.floor(i / 2) * ((H * 0.74) / rows)}px;border-radius:2px;box-shadow:0 1px 3px rgba(60,50,110,.3)`;
    box.append(p);
  }
  canvas.after(box);
  let over = false;
  const timers: number[] = [], later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
  function stop() {
    if (over) return;
    over = true;
    timers.forEach(clearTimeout);
    box.remove();
    says('');
  }
  says('桌面上有 10 张截图');
  later(700, () => later(pet.wipe() || 1, () => {
    box.hidden = true;
    says('啪，全没了');
    later(300, () => pet.expr('happy', 1500));
  }));
  later(3200, stop);
  return stop;
}
