// Music and sounds of the promo film, all made here out of sine waves and noise (nothing recorded, nothing borrowed). The times are those of the picture.
import { CUTS, END, TYPED, COMBOS, SHOTS, WIPE, SLAP, PHONE, SWIPES, HUM } from './times.js';

export async function makeSound() {
  const R = 48000, ac = new OfflineAudioContext(2, Math.round(END * R), R);
  let seed = 77; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const noise = ac.createBuffer(1, R * 2, R), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = rnd() * 2 - 1;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3.2; comp.attack.value = 0.004; comp.release.value = 0.16; comp.connect(ac.destination);
  // a small bright room
  const ir = ac.createBuffer(2, R * 1.1, R); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.exp((-5.2 * i) / d.length); }
  const rev = ac.createConvolver(); rev.buffer = ir; const wet = ac.createGain(); wet.gain.value = 0.2; rev.connect(wet); wet.connect(comp);
  const bus = (v, r = 0.3) => { const g = ac.createGain(); g.gain.value = v; g.connect(comp); const s = ac.createGain(); s.gain.value = r; g.connect(s); s.connect(rev); return g; };
  const music = bus(0.82, 0.35), fx = bus(0.95, 0.3), dry = bus(1.1, 0.06);

  const pan = (to, p) => { const n = ac.createStereoPanner(); n.pan.value = p; n.connect(to); return n; };
  /** a tone: f → f2 over its length, up in `a`, gone after `d` */
  function tone(to, t, f, d, v, { f2 = f, type = 'sine', a = 0.004, p = 0, vib = 0 } = {}) {
    if (t < 0 || t > END) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + d * 0.85);
    if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.4; lg.gain.value = f * vib; l.connect(lg); lg.connect(o.frequency); l.start(t + 0.12); l.stop(t + d); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(v * 0.045, t + d * 0.9); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g); g.connect(pan(to, p)); o.start(t); o.stop(t + d + 0.02);
  }
  /** a breath of noise through a filter that moves f → f2 */
  function hiss(to, t, d, v, f, { f2 = f, q = 1, type = 'bandpass', a = 0.002, p = 0, p2 = p } = {}) {
    if (t < 0 || t > END) return; const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), n = ac.createStereoPanner(); s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f2 !== f) b.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(v * 0.03, t + d * 0.92); g.gain.linearRampToValueAtTime(0, t + d); n.pan.setValueAtTime(p, t); n.pan.linearRampToValueAtTime(p2, t + d); s.connect(b); b.connect(g); g.connect(n); n.connect(to); s.start(t, rnd()); s.stop(t + d + 0.02);
  }
  const N = (m) => 440 * 2 ** ((m - 69) / 12);

  // ---- sounds
  const click = (t, v = 1, p = 0.2) => { const k = 0.9 + rnd() * 0.25; hiss(dry, t, 0.028, 0.34 * v, 3300 * k, { q: 1.3, p }); hiss(dry, t + 0.004, 0.05, 0.22 * v, 900 * k, { q: 1.6, p }); tone(dry, t, 210 * k, 0.05, 0.22 * v, { f2: 120, p }); hiss(dry, t + 0.062, 0.02, 0.1 * v, 4200 * k, { q: 1.5, p }); };
  const pop = (t, f = 420, v = 0.5, p = 0) => { tone(fx, t, f, 0.11, v, { f2: f * 2.3, p }); hiss(fx, t, 0.03, v * 0.2, 2600, { p }); };
  const sparkle = (t, n = 5, base = 84, v = 0.12) => { const s = [0, 4, 7, 11, 14, 16, 19]; for (let i = 0; i < n; i++) tone(fx, t + i * 0.045, N(base + s[i % 7]), 0.5, v, { type: 'triangle', p: (i % 2 ? 1 : -1) * 0.4 }); };
  const whoosh = (t, v = 0.5, d = 0.42) => { hiss(fx, t - d * 0.5, d, v, 420, { f2: 3400, q: 0.8, a: d * 0.45, p: -0.7, p2: 0.7 }); };

  for (const c of CUTS.slice(1)) whoosh(c, 0.5);
  // she comes
  hiss(fx, 0.24, 0.26, 0.2, 500, { f2: 2400, a: 0.18 }); pop(0.46, 300, 0.6); tone(fx, 0.46, 180, 0.22, 0.5, { f2: 420 }); sparkle(0.58, 7, 84, 0.13); tone(fx, 1.02, N(88), 0.16, 0.14, { type: 'triangle' }); tone(fx, 1.12, N(91), 0.3, 0.14, { type: 'triangle' });
  // typing
  TYPED.forEach(([t, c]) => click(t, c === ' ' || c === '↵' ? 1.25 : 1, 0.12 + rnd() * 0.3)); pop(2.1, 260, 0.3, -0.4); sparkle(3.72, 4, 86, 0.08);
  // the shortcuts
  for (const [t, k] of COMBOS) {
    click(t, 1.2); click(t + 0.03, 1, 0.1);
    if (k === 'C') { tone(fx, t + 0.04, 250, 0.3, 0.4, { f2: 640 }); hiss(fx, t + 0.05, 0.3, 0.12, 1200, { f2: 2600, a: 0.1 }); tone(fx, t + 0.56, 520, 0.16, 0.36, { f2: 170 }); hiss(fx, t + 0.56, 0.12, 0.16, 900, { f2: 400 }); }
    if (k === 'V') { pop(t + 0.1, 380 + rnd() * 160, 0.44, rnd() - 0.5); for (let i = 0; i < 4; i++) hiss(fx, t + 0.18 + i * 0.055, 0.05, 0.1, 5200, { type: 'highpass' }); }
    if (k === 'X') { for (const d of [0.24, 0.36]) { hiss(fx, t + d, 0.05, 0.4, 5600, { q: 2.2 }); tone(fx, t + d, 3300, 0.07, 0.08, { f2: 2500, type: 'triangle' }); hiss(fx, t + d + 0.045, 0.03, 0.3, 7200, { q: 2 }); } }
    if (k === 'S') { tone(fx, t + 0.04, 300, 0.2, 0.26, { f2: 700 }); for (const m of [81, 88]) tone(fx, t + 0.3 + (m > 85 ? 0.07 : 0), N(m), 0.6, 0.2, { type: 'triangle' }); tone(fx, t + 0.37, N(100), 0.4, 0.05); }
  }
  // the screenshots pile up, higher and higher …
  SHOTS.forEach((t, i) => { pop(t, 300 * 2 ** (i / 13), 0.26 + i * 0.012, (i % 2 ? 1 : -1) * (0.2 + (i % 5) * 0.12)); hiss(dry, t, 0.03, 0.22, 2600 + i * 120, { q: 1.6, p: (i % 2 ? 1 : -1) * 0.4 }); });
  // … her tail goes up, trembles, and comes down
  hiss(fx, WIPE + 0.1, 0.34, 0.26, 380, { f2: 1900, a: 0.26, p: 0.5 }); tone(fx, WIPE + 0.1, 190, 0.5, 0.2, { f2: 620, a: 0.3, p: 0.5 }); hiss(fx, SLAP - 0.09, 0.09, 0.4, 2600, { f2: 700, a: 0.05, p: 0.5 });
  tone(dry, SLAP, 175, 0.55, 1.25, { f2: 36 }); hiss(dry, SLAP, 0.3, 0.75, 1700, { f2: 300, q: 0.5 }); hiss(dry, SLAP, 0.05, 0.6, 3600, { q: 0.8 }); click(SLAP, 1.6); click(SLAP + 0.02, 1.2, 0.4);
  // all gone at once
  hiss(fx, SLAP + 0.02, 0.6, 0.34, 6200, { f2: 1500, type: 'highpass', p: 0.5, p2: -0.6 }); for (let i = 0; i < 12; i++) pop(SLAP + 0.03 + i * 0.012, 1300 - i * 70, 0.1, 0.6 - i * 0.1);
  [0, 4, 7, 12, 16, 19, 24, 28].forEach((m, i) => tone(fx, SLAP + 0.16 + i * 0.04, N(76 + m), 0.6, 0.12, { type: 'triangle', p: 0.4 - i * 0.12 }));
  // the phone
  hiss(fx, PHONE - 0.02, 0.34, 0.34, 600, { f2: 2800, a: 0.14, p: 0.8, p2: 0.2 }); tone(dry, PHONE + 0.3, 900, 0.05, 0.3, { f2: 500 }); hiss(dry, PHONE + 0.3, 0.03, 0.3, 3000); pop(PHONE + 0.34, 520, 0.3, 0.3);
  for (const t of SWIPES) { hiss(fx, t, 0.2, 0.3, 1500, { f2: 4200, a: 0.06, p: 0.6, p2: 0 }); tone(fx, t + 0.14, N(84), 0.14, 0.14, { type: 'triangle', p: 0.3 }); }
  // the name
  pop(CUTS[5] + 0.12, 360, 0.4, -0.4); [0, 4, 7, 12, 16, 19, 24].forEach((m, i) => tone(fx, CUTS[5] + 0.24 + i * 0.045, N(72 + m), 0.7, 0.11, { type: 'triangle', p: -0.3 + i * 0.1 }));

  // ---- music: 120 beats a minute, C – Am – F – G; it stops for the screenshots and comes back once they are gone
  const B = 0.5, CH = [[48, [60, 64, 67, 71]], [45, [60, 64, 69, 72]], [41, [60, 65, 69, 72]], [43, [59, 62, 67, 71]]];
  const pluck = (t, m, v, p = 0) => { tone(music, t, N(m), 0.42, v, { type: 'triangle', p }); tone(music, t, N(m + 12), 0.2, v * 0.35, { p }); tone(music, t, N(m) * 3.99, 0.05, v * 0.22, { p }); };
  const kick = (t, v = 0.8) => tone(music, t, 150, 0.17, v, { f2: 46 }), hat = (t, v = 0.1) => hiss(music, t, 0.035, v, 8600, { type: 'highpass' });
  const clap = (t, v = 0.34) => [0, 0.012, 0.024].forEach((d) => hiss(music, t + d, 0.09, v, 1700, { q: 0.9 }));
  const stop = CUTS[3] - 0.05, MEL = [[0, 76], [1, 79], [1.5, 83], [2.5, 81], [3, 79], [4, 76], [5, 72], [5.5, 74], [6, 76], [8, 77], [9, 81], [9.5, 84], [10.5, 81], [11, 79], [12, 74], [13, 79], [13.5, 77], [14, 79]];
  for (let bar = 0; bar < 8; bar++) {
    const t0 = bar * 2, [bass, ch] = t0 >= 10 ? CH[[2, 0, 3][bar - 5] ?? 0] : CH[bar === 4 ? 3 : bar % 4], on = (t) => (t < stop || t >= 9) && t < 13.4;
    for (let i = 0; i < 8; i++) { const t = t0 + (i * B) / 2; if (!on(t)) continue; if (t >= 0.45 || i % 2 === 0) pluck(t, ch[[0, 2, 1, 3, 2, 1, 3, 2][i]], t < 2 ? 0.2 : 0.17, i % 2 ? 0.35 : -0.35); }
    for (let b = 0; b < 4; b++) { const t = t0 + b * B; if (!on(t)) continue; if (t >= 2 && t < 12) { kick(t); if (b % 2) clap(t); } if (t >= 1.9 && t < 12) hat(t + B / 2, 0.12); if (t >= 2 && t < 12) hat(t + B * 0.75, 0.05); if (b % 2 === 0 || rnd() < 0.4) tone(music, t, N(bass), 0.36, 0.46, { type: 'triangle', f2: N(bass) }); }
    if (on(t0)) ch.slice(0, 3).forEach((m, i) => tone(music, t0, N(m - 12), 1.98, 0.13, { a: 0.25, p: (i - 1) * 0.5 }));
  }
  // (a small tune over it, from the typing on)
  for (const [b, m] of MEL) { const t = 2 + b * B * 0.5 * 1; if (t < stop) { tone(music, t, N(m), 0.4, 0.13, { type: 'sine', p: 0.1, vib: 0.004 }); tone(music, t, N(m + 12), 0.16, 0.05); } }
  for (const [b, m] of MEL) { const t = 10 + (b - 8) * B * 0.5; if (b >= 8 && t < 12) tone(music, t, N(m), 0.4, 0.13, { p: 0.1, vib: 0.004 }); }
  // a run up to the pile, and a low growl under it
  for (let i = 0; i < 5; i++) hiss(music, 7.06 + i * 0.085, 0.07, 0.12 + i * 0.05, 1200 + i * 220, { q: 0.8 });
  tone(music, 7.7, 66, 1.0, 0.3, { f2: 104, a: 0.4, type: 'triangle' });
  // she hums
  [76, 79, 81, 84].forEach((m, i) => { const t = HUM[i]; if (t < END - 0.3) { tone(music, t, N(m), i > 1 ? 0.78 : 0.42, 0.26, { a: 0.05, vib: 0.008, p: 0.35 }); tone(music, t, N(m - 12), 0.4, 0.06, { a: 0.05, p: 0.35 }); } });
  for (const m of [48, 60, 64, 67, 72, 76]) tone(music, 13.5, N(m), 1.08, m < 60 ? 0.36 : 0.15, { type: 'triangle', a: 0.008 });
  sparkle(13.52, 6, 84, 0.07);

  const buf = await ac.startRendering(), L = buf.getChannelData(0), Q = buf.getChannelData(1); let pk = 0;
  for (let i = 0; i < L.length; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(Q[i]));
  const drive = 2.5, lim = (x) => Math.tanh(x * drive) * 0.93, fade = R * 0.3, out = new DataView(new ArrayBuffer(44 + L.length * 4)), str = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); out.setUint32(4, 36 + L.length * 4, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, R, true); out.setUint32(28, R * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, L.length * 4, true);
  const env = []; let acc = 0;
  for (let i = 0; i < L.length; i++) { const f = Math.min(1, (L.length - i) / fade) ; for (let c = 0; c < 2; c++) { const v = Math.max(-1, Math.min(1, lim((c ? Q : L)[i]) * f)); out.setInt16(44 + i * 4 + c * 2, v * 32767, true); acc += v * v; } if ((i + 1) % (R / 10) === 0) { env.push(Math.sqrt(acc / (R / 5))); acc = 0; } }
  return { wav: out.buffer, peak: pk, env };
}
