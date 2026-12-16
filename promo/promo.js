// The promo film of TinyPet (user, 2026-12-16: 帮我生成一个10-15s以内的宣传视频去展示TinyPet，要有音效啥的). 14.6 s, 1920 × 1080, 60 pictures a second, each drawn here with her real
// renderer, one tick a picture; music and sounds are in sound.js, made from the same times (times.js). How to make it again: see CLAUDE.md. Not part of the app.
import { createXiaohei } from '/src/pet/xiaohei.js';
import { CUTS, END, TYPED, COMBOS, SHOTS, WIPE, SLAP, PHONE, SWIPES } from './times.js';

// always the same film
let seed = 20261216;
Math.random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

const W = 1920, H = 1080, FPS = 60;
const out = document.getElementById('out'), g = out.getContext('2d'), petCv = document.getElementById('pet');
const ROUND = '"Yuanti SC", "PingFang SC", sans-serif';
const INK = '#2f2b45', VIO = '#6f5fd0';
const img = {};
const load = (n, src) => new Promise((r, e) => { const i = new Image(); i.onload = () => ((img[n] = i), r()); i.onerror = e; i.src = src; });

const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, u) => a + (b - a) * u;
const sm = (u) => ((u = cl(u)), u * u * (3 - 2 * u)), outC = (u) => 1 - (1 - cl(u)) ** 3, inC = (u) => cl(u) ** 3;
const back = (u, s = 1.9) => ((u = cl(u) - 1), 1 + (s + 1) * u ** 3 + s * u ** 2);
const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

let pet, petImg;
export async function setup() {
  await Promise.all([load('home', './img/home.jpg'), load('days', './img/days.jpg'), load('diary', './img/diary.jpg'), load('icon', './img/icon.png'), document.fonts.load(`700 80px "Yuanti SC"`)]);
  pet = createXiaohei(petCv, { storage: false, direct: true, pin: true });
  pet.setPose('sit'); pet.setKeyboard('60'); pet.setKbFacing('user'); pet.start();
  await new Promise((r) => setTimeout(r, 1800));
  pet.stop();
  for (let i = 0; i < 90; i++) pet.tick(1 / 60);
  petImg = document.getElementById('pet-pic') || petCv;
}

// ---------- what she does, and when
const script = [];
const at = (t, f) => script.push([t, f]);
for (const [t, c] of TYPED) at(t, () => pet.key(c)), at(t + 0.06, () => pet.keyUp(c));
at(0.62, () => pet.expr('happy', 1250));
at(2.95, () => pet.joyDemo(1, true, 900));
at(3.7, () => pet.joyDemo(2, false, 1400));
for (const [t, k] of COMBOS) {
  at(t, () => (pet.key('⌘'), pet.key(k, true)));
  at(t + 0.02, () => (k === 'C' ? pet.copied(true) : k === 'V' ? pet.pasted() : pet.combo(k === 'X' ? 'cut' : 'save')));
  at(t + 0.14, () => (pet.keyUp(k), pet.keyUp('⌘')));
}
at(CUTS[2] - 0.02, () => pet.joyDemo(0, true, 1));
at(WIPE, () => pet.wipe());
at(SLAP + 0.3, () => pet.expr('happy', 1100));
at(CUTS[4], () => (pet.calm(), pet.phone(true)));
at(CUTS[5], () => (pet.calm(), pet.expr('hum')));
script.sort((a, b) => a[0] - b[0]);

// ---------- pieces of the picture
const BG = [['#e9e3ff', '#ffe6f1', '#d9ccff'], ['#e3ecff', '#f0e6ff', '#c9dbff'], ['#ffe9f2', '#e8e6ff', '#ffd2e4'], ['#5b4a9e', '#8a5fb8', '#473a86'], ['#e2f3ff', '#ece4ff', '#c6e2ff'], ['#efe7ff', '#ffe9f3', '#dccfff']];
function ground(n, t) {
  const [a, b, c] = BG[n], q = g.createLinearGradient(0, 0, W, H);
  q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, W, H);
  for (const [x, y, r, s] of [[300, 240, 420, 0.5], [1620, 860, 520, 0.36], [1250, 120, 300, 0.7]]) {
    const px = x + Math.sin(t * s + x) * 50, py = y + Math.cos(t * s * 1.2 + y) * 40, k = g.createRadialGradient(px, py, 0, px, py, r);
    k.addColorStop(0, c); k.addColorStop(1, c + '00'); g.globalAlpha = 0.75; g.fillStyle = k; g.fillRect(px - r, py - r, r * 2, r * 2);
  }
  g.globalAlpha = n === 3 ? 0.1 : 0.32; g.fillStyle = '#fff';
  for (let y = 0; y < 12; y++) for (let x = 0; x < 20; x++) { g.beginPath(); g.arc(x * 100 + (y % 2) * 50 - ((t * 14) % 100), y * 96 + 20, 4, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}
/** big words, one letter after the other */
function words(s, x, y, size, t0, t, { color = INK, step = 0.035, weight = 700, shadow = true } = {}) {
  g.save(); g.font = `${weight} ${size}px ${ROUND}`; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  let px = x;
  [...s].forEach((c, i) => {
    const w = g.measureText(c).width, u = (t - t0 - i * step) / 0.34;
    if (u > 0) {
      const k = back(u, 2.4);
      g.save(); g.globalAlpha = cl(u * 3); g.translate(px + w / 2, y - size * 0.36 + (1 - outC(u)) * 60); g.scale(mix(0.5, 1, k), mix(0.5, 1, k)); g.rotate((1 - outC(u)) * -0.2);
      g.textAlign = 'center';
      if (shadow) { g.lineJoin = 'round'; g.lineWidth = size * 0.16; g.strokeStyle = color === '#ffffff' ? 'rgba(60,40,120,.55)' : 'rgba(255,255,255,.95)'; g.strokeText(c, 0, size * 0.36); }
      g.fillStyle = color; g.fillText(c, 0, size * 0.36); g.restore();
    }
    px += w;
  });
  g.restore();
  return px;
}
function small(s, x, y, size, t0, t, color = '#6b6590', align = 'left') {
  const u = outC((t - t0) / 0.35); if (u <= 0) return;
  g.save(); g.globalAlpha = u; g.font = `600 ${size}px ${ROUND}`; g.textAlign = align; g.fillStyle = color; g.fillText(s, x, y + (1 - u) * 24); g.restore();
}
/** her, the middle of her picture at x, y */
function her(x, y, k = 1, rot = 0, sx = 1, sy = 1) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(k * sx, k * sy); g.imageSmoothingQuality = 'high'; g.drawImage(petImg, -500, -490, 1000, 980); g.restore();
}
function keycap(s, x, y, size, t0, t, color = '#ffffff', side = '#b5a6ee', ink = INK, until = 1e9) {
  const u = (t - t0) / 0.24; if (u <= 0 || t > until + 0.16) return;
  const k = back(u, 2.6) * (1 - inC((t - until) / 0.16)), press = Math.max(0, 1 - Math.abs(t - t0 - 0.16) / 0.07) * size * 0.07;
  g.save(); g.translate(x, y); g.scale(k, k); g.shadowColor = 'rgba(70,50,140,.28)'; g.shadowBlur = 34; g.shadowOffsetY = 16;
  g.fillStyle = side; rr(-size / 2, -size / 2 + size * 0.09, size, size, size * 0.24); g.fill(); g.shadowColor = 'transparent';
  g.fillStyle = color; rr(-size / 2, -size / 2 + press, size, size, size * 0.24); g.fill();
  g.font = `700 ${size * 0.54}px ui-rounded, "SF Pro Rounded", -apple-system, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText(s, 0, size * 0.03 + press); g.restore();
}
const STAR = ['#a594f9', '#ff9acb', '#78bfff', '#ffd36b'];
function burst(x, y, t0, t, n = 16, R = 320, seedy = 1) {
  const u = (t - t0) / 0.7; if (u <= 0 || u >= 1) return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + seedy, d = R * outC(u) * (0.6 + 0.4 * Math.sin(i * 7.3 + seedy) ** 2), s = (14 + ((i * 37) % 16)) * (1 - u);
    g.save(); g.translate(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.82); g.rotate(a + u * 2); g.fillStyle = STAR[i % 4];
    g.beginPath(); for (let j = 0; j < 4; j++) { const b = (j * Math.PI) / 2, c = b + Math.PI / 4; j || g.moveTo(s, 0); g.quadraticCurveTo(Math.cos(c) * s * 0.3, Math.sin(c) * s * 0.3, Math.cos(b + Math.PI / 2) * s, Math.sin(b + Math.PI / 2) * s); } g.fill(); g.restore();
  }
}
/** a plain editor window in which the typed letters appear */
function editor(x, y, w, h, t) {
  const u = back((t - CUTS[1]) / 0.42, 1.5); if (u <= 0) return;
  g.save(); g.translate(x + w / 2, y + h / 2); g.scale(mix(0.7, 1, u), mix(0.7, 1, u)); g.globalAlpha = cl((t - CUTS[1]) * 6); g.translate(-w / 2, -h / 2);
  g.shadowColor = 'rgba(70,60,140,.26)'; g.shadowBlur = 60; g.shadowOffsetY = 24; g.fillStyle = '#fff'; rr(0, 0, w, h, 30); g.fill(); g.shadowColor = 'transparent';
  g.fillStyle = '#f2effb'; g.beginPath(); g.roundRect(0, 0, w, 62, [30, 30, 0, 0]); g.fill();
  ['#ff9aa8', '#ffd27a', '#8fdcae'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(38 + i * 34, 31, 10, 0, 7); g.fill(); });
  const lines = ['']; let hue = 0;
  for (const [tt, c, s] of TYPED) if (tt <= t) { if (c === '↵') lines.push(''); else lines[lines.length - 1] += s; hue = tt; }
  g.font = `700 56px ${ROUND}`; g.fillStyle = INK; g.textBaseline = 'alphabetic';
  lines.forEach((l, i) => g.fillText(l, 46, 150 + i * 84));
  const cx = 46 + g.measureText(lines.at(-1)).width + 8, cy = 150 + (lines.length - 1) * 84;
  if (t - hue < 0.3 || (t * 2.2) % 1 < 0.6) { g.fillStyle = VIO; rr(cx, cy - 50, 6, 62, 3); g.fill(); }
  g.restore();
}
/** the big phone with a page of it; `from` slides out to the left as `to` comes in */
function phone(x, y, h, rot, from, to, u) {
  const w = h * (610 / 1134), S = [15, 13, 610, 1134];
  g.save(); g.translate(x, y); g.rotate(rot); g.shadowColor = 'rgba(80,60,160,.36)'; g.shadowBlur = 70; g.shadowOffsetY = 30; g.fillStyle = '#b9aaf0'; rr(-w / 2, -h / 2, w, h, w * 0.105); g.fill(); g.shadowColor = 'transparent';
  rr(-w / 2, -h / 2, w, h, w * 0.105); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(img[to], ...S, -w / 2, -h / 2, w, h);
  if (u < 1) { // only the page between the status bar and the bottom row moves
    const k = h / 1134, top = 60 * k, bot = 1000 * k, e = sm(u);
    g.save(); g.beginPath(); g.rect(-w / 2 + 18 * k, -h / 2 + top, w - 36 * k, bot - top); g.clip(); g.fillStyle = '#fff'; g.fillRect(-w / 2, -h / 2, w, h);
    g.drawImage(img[from], ...S, -w / 2 - e * w, -h / 2, w, h); g.drawImage(img[to], ...S, -w / 2 + (1 - e) * w, -h / 2, w, h); g.restore();
  }
  g.restore();
}
/** made-up screenshots strewn over the desktop: [x, y, turn, size] */
const LAY = [[190, 560, -9, 1], [470, 470, 6, 0.95], [760, 560, -5, 1], [300, 760, 8, 1.05], [620, 730, -7, 1.1], [130, 900, 5, 0.95], [480, 940, -4, 1.05], [820, 890, 9, 1], [1760, 300, 8, 0.95], [1800, 560, -7, 1], [1690, 130, -5, 0.85], [60, 700, 11, 0.9], [930, 420, 10, 0.85], [700, 1000, 4, 0.95], [1830, 820, 6, 0.95], [350, 620, -12, 1]];
const pics = LAY.map((_, i) => {
  const c = document.createElement('canvas'), w = (c.width = 560), h = (c.height = [350, 310, 400, 340][i % 4]), q = c.getContext('2d'), hue = (i * 67 + 250) % 360, dark = i % 3 === 1;
  q.fillStyle = dark ? '#2b2940' : '#fdfcff'; q.fillRect(0, 0, w, h); q.fillStyle = dark ? '#3a3756' : '#ece8f8'; q.fillRect(0, 0, w, 40);
  ['#ff9aa8', '#ffd27a', '#8fdcae'].forEach((k, n) => { q.fillStyle = k; q.beginPath(); q.arc(26 + n * 26, 20, 8, 0, 7); q.fill(); });
  if (i % 4 === 0) for (let k = 0; k < 8; k++) { const b = 50 + ((i * 53 + k * 87) % (h - 150)); q.fillStyle = `hsl(${hue},62%,${62 + (k % 3) * 7}%)`; q.beginPath(); q.roundRect(40 + k * 61, h - 34 - b, 42, b, 8); q.fill(); }
  else if (i % 4 === 2) { const s = q.createLinearGradient(0, 60, 0, h); s.addColorStop(0, `hsl(${hue},70%,84%)`); s.addColorStop(1, `hsl(${(hue + 50) % 360},75%,90%)`); q.fillStyle = s; q.fillRect(24, 62, w - 48, h - 86); q.fillStyle = '#fff'; q.beginPath(); q.arc(430, 130, 30, 0, 7); q.fill(); q.fillStyle = `hsl(${(hue + 20) % 360},48%,62%)`; q.beginPath(); q.moveTo(24, h - 24); q.lineTo(190, 160); q.lineTo(300, h - 110); q.lineTo(390, 200); q.lineTo(w - 24, h - 24); q.fill(); }
  else for (let k = 0; k < (h - 90) / 34; k++) { q.fillStyle = k % 4 === 0 ? `hsl(${hue},65%,66%)` : dark ? '#6f6c92' : '#cfc9e4'; q.beginPath(); q.roundRect(k % 3 ? 64 : 36, 66 + k * 34, 150 + ((i * 71 + k * 113) % 300), 14, 7); q.fill(); }
  return c;
});
function shots(t) {
  LAY.forEach(([x, y, turn, k], i) => {
    const d = Math.hypot(x - 1650, y - 800) / 1700, gone = (t - SLAP - d * 0.09) / 0.13, u = (t - SHOTS[i]) / 0.3; if (u <= 0) return;
    if (gone < 1) {
      const z = back(u, 2.6) * 0.5 * k * (1 - inC(gone)), c = pics[i], wob = Math.sin(t * 3 + i) * 0.6;
      g.save(); g.translate(x, y + (1 - outC(u)) * 50); g.rotate(((turn + wob) * Math.PI) / 180 + cl(gone) * 0.5); g.scale(z, z); g.shadowColor = 'rgba(20,10,60,.4)'; g.shadowBlur = 40; g.shadowOffsetY = 14;
      g.fillStyle = '#fff'; rr(-c.width / 2 - 7, -c.height / 2 - 7, c.width + 14, c.height + 14, 22); g.fill(); g.shadowColor = 'transparent'; rr(-c.width / 2, -c.height / 2, c.width, c.height, 16); g.clip(); g.drawImage(c, -c.width / 2, -c.height / 2); g.restore();
    }
    if (gone > 0) burst(x, y, SLAP + d * 0.09, t, 7, 150, i);
  });
}
/** from one scene to the next: slanted bands run across */
function wipe(tc, t, cols) {
  const u = (t - tc + 0.2) / 0.4; if (u <= 0 || u >= 1) return;
  cols.forEach((c, i) => {
    const a = mix(-900, W + 500, sm(cl(u * 1.16 - 0.04 * i))), wd = 1250 - i * 300; g.fillStyle = c; g.beginPath(); g.moveTo(a - wd + 220, 0); g.lineTo(a + 220, 0); g.lineTo(a - 120, H); g.lineTo(a - wd - 120, H); g.closePath(); g.fill();
  });
}

// ---------- one picture
let ticks = 0, next = 0;
function picture(t) {
  const n = CUTS.filter((c) => t >= c).length - 1;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.shadowColor = 'transparent';
  ground(n, t);
  const s = t - CUTS[n];
  if (n === 0) {
    const t0 = 0.42, u = (t - t0) / 0.5;
    if (u > 0) { const k = back(u, 2.2), sq = Math.sin(cl((t - t0 - 0.16) / 0.42) * Math.PI * 2) * 0.07 * (1 - cl((t - t0 - 0.16) / 0.42)); her(1330, 590 + (1 - outC(u)) * 420, mix(0.2, 1.02, k), 0, 1 + sq, 1 - sq); }
    burst(1330, 560, 0.55, t, 22, 620, 0.4);
    words('桌面上，', 120, 480, 116, 0.18, t); words('住进一位新伙伴', 120, 644, 116, 0.78, t, { color: VIO });
  } else if (n === 1) {
    const z = 1 + 0.03 * Math.sin(s * 2) + 0.05 * sm((t - 3.4) / 1.2);
    her(1385, 575, 1.0 * z);
    editor(110, 400, 820, 420, t);
    words('你打字，', 120, 190, 104, 2.12, t); words('她也跟着打', 120, 322, 104, 2.45, t, { color: VIO });
    small('打得越快，她越开心', 122, 920, 50, 3.6, t);
  } else if (n === 2) {
    // (close to the keyboard: that is where it happens)
    const u = sm((t - CUTS[2]) / 0.55); her(mix(1330, 1338, u), mix(560, 462, u), mix(1.12, 1.25, u));
    words('快捷键，', 130, 250, 112, CUTS[2] + 0.08, t); words('也有小动作', 130, 392, 112, CUTS[2] + 0.3, t, { color: '#e0689c' });
    COMBOS.forEach(([tc, k, label], i) => {
      const nx = COMBOS[i + 1]?.[0] ?? 99, same = COMBOS[i - 1]?.[1] === k, last = nx > 90 ? 99 : COMBOS[i + 1][1] === k ? 99 : nx - 0.1;
      if (t < tc || (last < 90 && t > last + 0.16)) return;
      if (COMBOS[i + 1]?.[1] === k && t >= nx) return;
      const t0 = same ? tc - 0.12 : tc;
      keycap('⌘', 250, 650, 210, t0, t, '#ffffff', '#b5a6ee', INK, last); keycap(k, 495, 650, 210, t0 + 0.04, t, '#b9aaf0', '#8c7bcf', '#ffffff', last);
      const a = outC((t - t0) / 0.3) * (1 - cl((t - last) / 0.12)); g.save(); g.globalAlpha = a; g.font = `700 72px ${ROUND}`; g.fillStyle = INK; g.textBaseline = 'middle'; g.fillText(label, 640, 655); g.restore();
    });
  } else if (n === 3) {
    const d = t - SLAP, sh = d >= 0 && d < 0.6 ? 32 * Math.exp(-8 * d) : 0, full = sm((t - WIPE) / 0.5) * (d < 0 ? 1 : Math.exp(-6 * d));
    g.save(); g.translate(Math.sin(t * 97) * sh, Math.cos(t * 83) * sh);
    if (d >= 0) { const u = d / 0.55; g.save(); g.globalAlpha = 0.46 * (1 - cl(u)); g.fillStyle = '#fff'; g.translate(1690, 770); for (let i = 0; i < 18; i++) { g.rotate(6.283 / 18); g.beginPath(); g.moveTo(0, -20); g.lineTo(2600, -90 * (1 - cl(u)) - 10); g.lineTo(2600, 90 * (1 - cl(u)) + 10); g.lineTo(0, 20); g.fill(); } g.restore(); }
    shots(t);
    her(1330, 560, 1.1 + 0.05 * full + (d >= 0 ? 0.06 * Math.exp(-6 * d) : 0));
    const off = 1 - cl(d / 0.1); if (off > 0) { g.save(); g.globalAlpha = off; words('桌面全是截图？', 110, 236, 122, CUTS[3] + 0.02, t, { color: '#ffffff' }); g.restore(); }
    if (d > 0.05) { words('一拍，', 120, 480, 170, SLAP + 0.06, t, { color: '#ffffff' }); words('全清空！', 120, 690, 190, SLAP + 0.2, t, { color: '#f0468c' }); }
    g.restore();
    if (d >= 0 && d < 0.1) { g.globalAlpha = 0.7 * (1 - d / 0.1); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  } else if (n === 4) {
    her(470, 610, 0.94);
    const u = back((t - PHONE) / 0.55, 1.25), i = SWIPES.filter((q) => t >= q).length, pages = ['home', 'days', 'diary'];
    if (t > PHONE) phone(mix(W + 500, 1150, u), 545 + Math.sin(t * 2) * 8, 900, mix(0.5, 0.045, outC((t - PHONE) / 0.6)), pages[Math.max(0, i - 1)], pages[i], i ? (t - SWIPES[i - 1]) / 0.26 : 1);
    words('翻开手机', 1440, 420, 104, CUTS[4] + 0.3, t); words('随手好用', 1440, 552, 104, CUTS[4] + 0.55, t, { color: VIO });
    ['快捷工具', '倒数日', '手帐'].forEach((q, k) => small(q, 1444, 660 + k * 66, 46, [PHONE + 0.45, ...SWIPES][k], t));
  } else {
    const e = back(s / 0.5, 1.4);
    her(1395, mix(760, 585, outC(s / 0.45)), mix(0.9, 1.0, e));
    g.save(); const k = back((t - CUTS[5] - 0.08) / 0.36, 2.2); if (t > CUTS[5] + 0.08) { g.translate(212, 350); g.scale(k, k); g.shadowColor = 'rgba(80,60,160,.35)'; g.shadowBlur = 40; g.shadowOffsetY = 16; g.drawImage(img.icon, -96, -96, 192, 192); } g.restore();
    words('TinyPet', 110, 640, 208, CUTS[5] + 0.2, t, { color: VIO, step: 0.045 });
    small('会陪你打字的 Mac 桌面宠物', 120, 740, 60, CUTS[5] + 0.62, t, INK);
    small('支持 Apple 芯片 / Intel', 122, 818, 42, CUTS[5] + 0.85, t);
    small('角色立绘来自 CrossPet · 角色设计「御姐白龙」ZipZipPipe · CC BY-NC-SA 4.0，有改动', 122, 1030, 26, CUTS[5] + 0.9, t, '#8a84ab');
    burst(212, 350, CUTS[5] + 0.14, t, 14, 260, 1.2);
  }
  CUTS.slice(1).forEach((c, i) => wipe(c, t, [['#b9aaf0', '#ffffff', '#ffc3dc'], ['#ffb3d1', '#ffffff', '#b9aaf0'], ['#4b3c8f', '#ff9acb', '#6f5fd0'], ['#9fd0ff', '#ffffff', '#b9aaf0'], ['#ffc3dc', '#ffffff', '#b9aaf0']][i]));
  if (t > END - 0.35) { g.globalAlpha = sm((t - END + 0.35) / 0.35); g.fillStyle = '#f4efff'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
}
/** go on to the next picture (always one after the other: she lives on) */
export function step(draw = true) {
  const t = ticks / FPS;
  while (next < script.length && script[next][0] <= t + 1e-6) script[next++][1]();
  pet.tick(1 / FPS); ticks++;
  if (draw) picture(t);
  return t;
}
export const TOTAL = Math.round(END * FPS);
/** one picture for the README: docs/privacy.jpg (typing.jpg and shortcuts.jpg there are moments of the film) */
function privacy() {
  pet.setMode('cover');
  for (let i = 0; i < 100; i++) { if (i === 60 || i === 76) pet.coverKey(); pet.tick(1 / 60); }
  ground(1, 3); words('你输密码，', 110, 250, 122, 0, 9); words('她捂住眼睛', 110, 410, 122, 0, 9, { color: VIO });
  g.save(); g.shadowColor = 'rgba(70,50,140,.22)'; g.shadowBlur = 50; g.shadowOffsetY = 20; g.fillStyle = '#fff'; rr(110, 520, 760, 150, 40); g.fill(); g.restore();
  g.fillStyle = INK; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(190 + i * 62, 595, 17, 0, 7); g.fill(); }
  g.fillStyle = VIO; g.fillRect(680, 560, 5, 70);
  her(1400, 560, 1.06);
}
/** docs/clean.jpg: the screenshots still there, her tail up */
function clean() {
  pet.wipe(); for (let i = 0; i < 37; i++) pet.tick(1 / 60);
  ground(3, 8.4); shots(SLAP - 0.02); her(1330, 560, 1.12);
  words('尾巴一拍，', 90, 190, 112, 0, 9, { color: '#ffffff' }); words('截图全清空', 90, 330, 112, 0, 9, { color: '#f0468c' });
}
window.promo = { setup, step, privacy, clean, TOTAL, out, get ticks() { return ticks; } };
