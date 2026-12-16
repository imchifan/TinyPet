// Makes public/characters/gpt/gpt_body_bare.png: the art's body without its own arms, sleeves and left side panel (the user marked them red in
// mark.html: sketches/024826-*, 025233-*), as finely as possible (user: 遮的力度细一点，不要把头发也遮住). Runs in a page of the dev server
// (`bareBody(original, gpt_body_free)` → canvas); there are no image libraries here.
//  - The sleeve is cut along the MIDDLE of its black outline; then only dark pixels of that line go as well. No hair pixel is touched.
//  - What was behind it is filled in from the lilac of the hair around it (Laplace: every edge continues its neighbour's colour).
//  - The locks that went behind the sleeves get their ends back.
window.bareBody = (base) => {
  const W = 569, H = 640, mk = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
  const out = mk(), g = out.getContext('2d', { willReadFrequently: true });
  g.drawImage(base, 0, 0);
  const im = g.getImageData(0, 0, W, H), d = im.data, lum = (i) => 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
  const poly = (pts, close = true) => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (close) p.closePath(); return p; };
  const raster = (draw) => { const c = mk(), q = c.getContext('2d'); q.lineJoin = q.lineCap = 'round'; draw(q); const a = q.getImageData(0, 0, W, H).data, m = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) m[i] = a[i * 4 + 3] > 110 ? 1 : 0; return m; };
  // the outlines' middle lines, art px. [o]uter edge, then the body side ([i]nner: just beside the bodice line, which stays)
  // (of the bare shoulders only the bit beside her neck stays, user: 稍微留原来的肩膀，留一点点然后去拼接新的手. The drawn arm's shoulder is a fixed
  // circle — xiaohei.js GSH, r 17.5 — and the shoulder line is led onto it as its tangent, `SHL` below)
  const L = { top: [], o: [[247.5, 341.5], [231, 345.5], [219, 354], [209.5, 365], [205, 365.5], [200, 372.5], [193, 380], [182, 386.3], [182, 393], [170, 402], [165, 406.8]], hair: [[168, 409.6], [163.5, 412.4], [159, 411.6]],
    o2: [[159, 411.6], [154, 415], [146, 422], [145, 429], [149, 438], [144, 447.5], [137.7, 457.5], [137, 470]], i: [[137, 492], [177.5, 492], [180, 486.5], [186.5, 473.5], [192.4, 462.5], [199, 457.5], [203.8, 452.5], [201.4, 440], [203.8, 430], [214.6, 420.3], [219, 410], [221.6, 401.5], [219.2, 397.5], [218.2, 390], [219.4, 382], [211.5, 362], [215.5, 351.8], [226, 347.9], [236, 344.3], [241, 342.8]] };
  const R = { top: [], o: [[304.5, 340.8], [314, 343.4], [322, 345.8], [330, 350.6], [337, 357]], hair: [[337.4, 366], [339.4, 372.6], [346.4, 379.8], [353, 383.2], [358.5, 384.2], [362.2, 389.3], [361, 397], [351.5, 403], [366, 405.8], [374, 401.5], [377.5, 397.5]],
    o2: [[377.5, 397.5], [391, 410], [404, 420], [404, 426], [400.5, 431], [409, 442.5], [416, 457.5], [417.5, 466]], i: [[424, 492], [361, 492], [352.2, 466], [337.2, 424], [328.2, 403.5], [322.5, 392], [331, 364], [327.6, 352.7], [318, 347.4], [309, 342.6]] };
  // the panel beside the mouse
  const P = { o: [[137, 470], [126, 480], [105, 497.5], [94, 509.5], [84, 524], [75.5, 540], [74, 546], [80, 552], [95, 558], [91, 569], [95, 576], [103, 580], [98, 593], [100, 606], [120, 611], [150, 612], [163, 608]], i: [[163, 598], [159.5, 594], [149.8, 589], [147.8, 583], [152, 578], [158, 571], [160.3, 566], [155.5, 560], [156, 555], [163.5, 551.5], [180, 548], [185, 543.5], [180, 537.6], [171.8, 529.3], [164.2, 524], [166.4, 518.5], [171.6, 504.5], [180, 486.5], [170, 470]] };
  const tips = 'M76.5 537 C 81 549 90 559 101 566 C 101 560 102 556 104 552 C 110 568 122 580 138 588 C 137 580 138 574 141 568 C 148 580 158 588 172 592', shape = new Path2D(tips + ' L196 560 L200 466 L124 466 L104 492 L90 505 L76 522 Z');
  const inside = raster((q) => { for (const S of [L, R]) q.fill(poly([...S.top, ...S.o, ...S.hair, ...S.o2, ...S.i])); });
  const panel = raster((q) => q.fill(poly([...P.o, ...P.i]))), hairShape = raster((q) => q.fill(shape));
  const outer = [[L.o], [L.o2], [R.o], [R.o2], [P.o]];
  const core = raster((q) => { q.lineWidth = 1.6; for (const [p] of outer) q.stroke(poly(p, false)); }), band = raster((q) => { q.lineWidth = 5; for (const [p] of outer) q.stroke(poly(p, false)); });
  const low = raster((q) => { q.lineWidth = 5; q.stroke(poly(P.o, false)); });
  const M = new Uint8Array(W * H); // 1 = filled with hair colour, 2 = gone
  for (let i = 0; i < W * H; i++) {
    const line = core[i] || (band[i] && lum(i) < 172);
    if (panel[i] || (low[i] && line)) M[i] = hairShape[i] ? 1 : 2;
    if (inside[i] || (line && !low[i])) M[i] = 1;
  }
  // ---- what is left of the outline's soft edge on the hair's side takes the colour of the hair right behind it
  const seg = [];
  for (const [p] of outer) for (let i = 1; i < p.length; i++) seg.push([...p[i - 1], ...p[i]]);
  const dist = (x, y) => { let m = 99; for (const [a, b, c, e] of seg) { const u = c - a, w = e - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * w) / (u * u + w * w || 1))); m = Math.min(m, Math.hypot(x - a - u * t, y - b - w * t)); } return m; };
  const far = new Float32Array(W * H).fill(99);
  for (let y = 336; y < 618; y++) for (let x = 62; x < 452; x++) far[y * W + x] = dist(x + 0.5, y + 0.5);
  const src = d.slice();
  for (let y = 340; y < 614; y++) for (let x = 66; x < 448; x++) {
    const i = y * W + x;
    if (inside[i] || panel[i] || far[i] > 2.7 || src[i * 4 + 3] < 200) continue;
    let best = 99, at = -1;
    for (let v0 = -5; v0 <= 5; v0++) for (let u0 = -5; u0 <= 5; u0++) { const j = i + v0 * W + u0, r0 = Math.hypot(u0, v0); if (r0 < best && !inside[j] && !panel[j] && far[j] > 2.7 && src[j * 4 + 3] > 250) ((best = r0), (at = j)); }
    if ((y < 372 && y > 340 && ((x > 196 && x < 229) || (x > 312 && x < 336))) || (x > 106 && x < 130 && y > 472 && y < 494) || (x > 76 && x < 97 && y > 510 && y < 537) || (x > 167 && x < 183 && y > 388 && y < 403)) { M[i] = 1; continue; } // (small light flecks there: filled smoothly instead)
    if (x < 84 && y > 538) { M[i] = hairShape[i] ? 1 : 2; continue; } // specks of the old outline outside her
    if (at >= 0) { for (let k = 0; k < 3; k++) d[i * 4 + k] = src[at * 4 + k]; M[i] = 0; }
  }
  // ---- fill
  const dark = new Uint8Array(W * H); // beside a drawn line the colour is mixed with it: not to be spread
  for (let i = W * 2; i < W * (H - 2); i++) if (M[i] !== 1 && d[i * 4 + 3] > 200 && lum(i) < 158) for (const j of [i, i - 1, i + 1, i - W, i + W, i - 2, i + 2, i - 2 * W, i + 2 * W]) dark[j] = 1;
  const v = [0, 1, 2].map(() => new Float32Array(W * H)), ok = new Uint8Array(W * H), list = [];
  for (let i = 0; i < W * H; i++) {
    const l = lum(i), lilac = d[i * 4 + 3] > 250 && l > 176 && l < 224 && d[i * 4 + 2] - d[i * 4] > 14 && !dark[i], soft = i % W < 100 && i > 504 * W && l > 190 && !dark[i]; // (soft: the pale lock at the bottom left runs out into the shade)
    for (let k = 0; k < 3; k++) v[k][i] = M[i] === 1 ? [207, 198, 235][k] : d[i * 4 + k];
    ok[i] = M[i] === 1 || (!M[i] && (lilac || soft)) ? 1 : 0;
    if (M[i] === 1) list.push(i);
  }
  for (let t = 0; t < 1500; t++) for (const i of t % 2 ? list.slice().reverse() : list) {
    let n = 0, a = 0, b = 0, c = 0;
    for (const j of [i - 1, i + 1, i - W, i + W]) if (ok[j]) (n++, (a += v[0][j]), (b += v[1][j]), (c += v[2][j]));
    // a light pull to the general shade, so far from any edge it doesn't drift
    if (n) ((v[0][i] = (a + 0.01 * 206) / (n + 0.01)), (v[1][i] = (b + 0.01 * 197) / (n + 0.01)), (v[2][i] = (c + 0.01 * 236) / (n + 0.01)));
  }
  for (let i = 0; i < W * H; i++) {
    if (M[i] === 2) d[i * 4 + 3] = 0;
    if (M[i] !== 1) continue;
    // toward the skirt it thins out on the right, so that the panel there comes out of it (on the left the panel is gone too)
    const x = i % W, y = (i / W) | 0, f = inside[i] && x > 285 ? Math.min(1, Math.max(0, (489 - y) / 31)) : 1;
    for (let k = 0; k < 3; k++) d[i * 4 + k] = d[i * 4 + k] * (1 - f) + v[k][i] * f;
    d[i * 4 + 3] = 255;
  }
  // the outline of the panel that stays on the right begins softly instead of as a black stump
  for (let y = 460; y < 482; y++) for (let x = 415; x < 437; x++) { const i = y * W + x, f = Math.max(0, 1 - (x - 416) / 17); if (!M[i] && lum(i) < 190 && d[i * 4 + 3] > 200 && Math.abs(y - 466 - (x - 417.5) * 0.85) < 4) for (let k = 0; k < 3; k++) d[i * 4 + k] = d[i * 4 + k] * (1 - f) + [206, 197, 235][k] * f; }
  g.putImageData(im, 0, 0);
  // ---- strands, only inside the filled part
  const ink = mk(), q = ink.getContext('2d');
  q.lineCap = q.lineJoin = 'round';
  const line = (p, w, col) => { q.strokeStyle = col; q.lineWidth = w; q.stroke(new Path2D(p)); };
  for (const [p, w, a] of [['M216 374 Q202 420 187 488', 0.9, 0.28], ['M206 372 Q188 420 168 560', 1, 0.28], ['M196 386 Q170 440 150 570', 0.9, 0.26], ['M150 474 Q128 520 120 570', 0.9, 0.28], ['M126 484 Q106 516 98 556', 0.9, 0.28], ['M204 396 Q196 440 188 484', 5, 0.1], ['M172 420 Q152 470 140 560', 6, 0.1],
    ['M326 382 Q342 420 356 488', 0.9, 0.28], ['M336 374 Q358 420 378 488', 1, 0.28], ['M366 410 Q384 450 396 488', 0.9, 0.24], ['M340 396 Q350 440 358 484', 5, 0.1], ['M380 410 Q396 450 402 484', 5, 0.1]]) line(p, w, `rgba(132,118,184,${a})`);
  line(tips, 1.5, '#3c3654');
  // two thin hair lines run on a little and fade
  const run = (p, x0, x1) => { const c = q.createLinearGradient(x0, 0, x1, 0); c.addColorStop(0, 'rgba(110,98,148,.8)'); c.addColorStop(1, 'rgba(110,98,148,0)'); q.strokeStyle = c; q.lineWidth = 1; q.stroke(new Path2D(p)); };
  run('M143 429.5 Q154 427 168 431', 143, 168);
  run('M405.5 425.5 Q394 421 380 424', 405.5, 380);
  const a = q.getImageData(0, 0, W, H);
  for (let i = 0; i < W * H; i++) if (M[i] !== 1) { const x = i % W, y = (i / W) | 0; if (!(M[i] === 2 && a.data[i * 4 + 3])) a.data[i * 4 + 3] = 0; }
  q.putImageData(a, 0, 0);
  g.drawImage(ink, 0, 0);
  // ---- her shoulder line: along the art's beside the neck, then straight onto the round shoulder of the drawn arm
  g.fillStyle = '#fdf1e9'; // (on the left it runs a little above the art's: skin under it)
  g.fill(new Path2D('M235 345 L216 351.6 L212 361 L221 354.5 L229 348.6 Z'));
  g.strokeStyle = '#322c42'; g.lineWidth = 2.1; g.lineCap = g.lineJoin = 'round';
  for (const SHL of ['M247.5 341.6 Q241 342.5 236 344.3 L216 351.5', 'M303.6 341 Q306.5 341.2 309 342.6 L327.4 352.6']) g.stroke(new Path2D(SHL));
  // ---- the locks' ends that lay behind the sleeves: they come to a point, with the art's thin violet-grey outline; and the tip of the front lock
  // on the left, whose outline ran into the hand's
  g.lineCap = g.lineJoin = 'round';
  const tip = (fill, up, down, w = 1.1, col = 'rgba(96,84,128,.85)') => { g.fillStyle = fill; g.fill(new Path2D(up[0] + ' ' + up[1] + ' Z')); g.strokeStyle = col; g.lineWidth = w; g.stroke(new Path2D(up[0])); g.stroke(new Path2D(down)); };
  const white = (x0, x1) => { const c = g.createLinearGradient(x0, 0, x1, 0); c.addColorStop(0, '#f6f2fc'); c.addColorStop(1, '#ebe5f8'); return c; };
  tip(white(137, 161), ['M136.5 453 C 143 455.4 152 456 161 453.4', 'C 153 461 145 463.2 135.5 462.2'], 'M161 453.4 C 153 461 146 463 139 462.5');
  tip(white(418, 395), ['M418.5 458.9 C 411 461.6 404 461.8 395 459', 'C 402 466 410 467.4 419 464.6'], 'M395 459 C 402 466 409 467.2 416 465.6');
  // the long white lock beside her mouse (user: 这个地方还是有一点发丝没处理好被挡住): it went behind the side panel
  const lock = g.createLinearGradient(92, 496, 128, 514); lock.addColorStop(0, '#f1ecfa'); lock.addColorStop(1, '#e6dff6');
  tip(lock, ['M96.3 487 C 99 496 108 506.5 127 512.5', 'C 114 518.5 100 516.5 88 508.6 L 91 496'], 'M127 512.5 C 114 518.5 101 516.8 90 510', 1.1);
  g.strokeStyle = 'rgba(150,136,196,.4)'; g.lineWidth = 0.9; g.stroke(new Path2D('M92.5 498 C 98 506 106 511 116 513'));
  tip('#f3effb', ['M160.2 402 C 161.8 405.8 165.4 408.8 171.5 410.8', 'C 165 412.3 159.5 412.3 154.5 410.4 L 157 404'], 'M171.5 410.8 C 165 412.3 159.5 412.3 154.5 410.4', 1.3, 'rgba(62,52,84,.95)');
  return window.armholes(out);
};

// The bodice's own armhole lines and the strip of skin beside them are painted over with the bodice's white (the collar's lilac above), so the drawn
// arms may be slimmer than the art's shoulder without a second line showing beside theirs (user, 2026-12-15: 内侧的黑线稍微收一丁点)
window.armholes = (im) => {
  const W = 569, H = 640, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  const I = g.getImageData(0, 0, W, H), d = I.data;
  const at = (L, y) => { for (let i = 1; i < L.length; i++) if (y <= L[i][1]) { const a = L[i - 1], b = L[i]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); } return L[L.length - 1][0]; };
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, lilac = [205, 195, 232], white = [248, 246, 252];
  // [the line, the side the arm is on]
  for (const [L, sd] of [[[[246, 343], [240, 357], [230, 371], [222, 383], [219.5, 392]], -1], [[[302.4, 343], [304, 351], [309.5, 367], [315, 383], [317.5, 395], [319, 406]], 1]]) {
    const y1 = L[L.length - 1][1];
    for (let y = 344; y <= y1; y++) for (let k = -4; k <= 7; k++) {
      const j = (y * W + Math.round(at(L, y) + sd * k)) * 4;
      if (d[j + 3] < 200) continue;
      const e = (1 - ss(y1 - 9, y1, y)) * ss(-3.6, -1.6, k) * (1 - ss(y < 384 ? 7 : 4.5, y < 384 ? 8 : 7, k)), u = ss(357, 364, y);
      for (let m = 0; m < 3; m++) d[j + m] = d[j + m] * (1 - e) + (lilac[m] * (1 - u) + white[m] * u) * e;
    }
  }
  // the second dark line beside the rosette on the right, left over from the art's sleeve, just outside the skirt's own edge (user: 上面一根的有点不自然，也要扣掉):
  // everything between the skirt's edge (x `B`) and a little past that line (`R`) takes the lilac of the hair right beside it
  const B = [[396, 323.6], [400, 321.2], [413, 320.4], [421, 324.4], [426, 328.2], [428, 331.2], [430, 334.6], [435, 335.9], [440, 337.7], [445, 338.7], [449, 339.2], [452, 341.4], [456, 344], [460, 347], [464, 350.4]];
  const R = [[396, 329], [405, 332], [412, 334], [419, 337.5], [425, 340.5], [431, 342.5], [437, 345], [443, 347], [449, 349.5], [455, 352], [464, 356]];
  const xAt = (L, y) => { for (let i = 1; i < L.length; i++) if (y <= L[i][0]) { const a = L[i - 1], b = L[i]; return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]); } return L[L.length - 1][1]; };
  const src = d.slice();
  for (let y = 396; y <= 464; y++) {
    const r = xAt(R, y), b = xAt(B, y), col = [0, 0, 0];
    for (let m = 0; m < 3; m++) { let n = 0; for (let k = 2; k <= 6; k++) for (let t = -2; t <= 2; t++) (n++, (col[m] += src[((y + t) * W + Math.round(r + k)) * 4 + m])); col[m] /= n; }
    for (let x = Math.floor(b); x <= r; x++) {
      const j = (y * W + x) * 4, e = Math.min(1, Math.max(0, x + 0.5 - b)) * Math.min(1, (r - x) / 2 + 0.2) * Math.min(1, (466 - y) / 4);
      for (let m = 0; m < 3; m++) d[j + m] = src[j + m] * (1 - e) + col[m] * e;
    }
  }
  g.putImageData(I, 0, 0);
  // the bodice's side on the right goes on up under the arm: it ended in a bare white patch just below the arm's line (user: 这个地方有点没做好，
  // 手臂还是要稍微遮挡住这里)
  const side = new Path2D('M322.6 366 C 323.4 377 322.6 388 320.4 396 C 319.6 399.5 319.2 402 319.1 405');
  g.save();
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = '#cdc3eb';
  g.fill(new Path2D('M322.6 366 C 323.4 377 322.6 388 320.4 396 C 319.6 399.5 319.2 402 319.1 404 L 326 404 L 333 398 L 336 366 Z'));
  g.fillStyle = '#f8f6fc';
  g.fill(new Path2D('M322.6 366 C 323.4 377 322.6 388 320.4 396 L 319.4 401.5 L 316.2 401 L 315.6 385 L 313 366 Z'));
  // … and the same on the left
  const left = new Path2D('M219.4 366 C 218.4 375 218.3 383 219.6 390');
  g.fillStyle = '#cdc3eb';
  g.fill(new Path2D('M219.4 366 C 218.4 375 218.3 383 219.4 389 L 213 389 L 206 382 L 205 366 Z'));
  g.fillStyle = '#f8f6fc';
  g.fill(new Path2D('M219.4 366 C 218.4 375 218.3 383 219.8 389 L 224 387 L 229 366 Z'));
  g.strokeStyle = '#2c2740';
  g.lineWidth = 1.7;
  g.stroke(side);
  g.stroke(left);
  g.restore();
  return c;
};
