// When what happens (s): the picture (promo.js) and the sound (sound.js) both go by these
export const CUTS = [0, 2, 5, 7.6, 10, 12];
export const END = 14.6;
// [time, key, what it writes]
export const TYPED = [];
{
  let t = 2.2;
  for (const c of 'good morning') { TYPED.push([t, c === ' ' ? ' ' : c.toUpperCase(), c]); t += c === ' ' ? 0.1 : 0.092; }
  TYPED.push([t + 0.02, '↵', '']); t += 0.16;
  for (const c of "let's get it done") { TYPED.push([t, c === ' ' ? ' ' : c.toUpperCase(), c]); t += 0.078; }
}
export const COMBOS = [[5.28, 'C', '复制'], [5.86, 'V', '粘贴'], [6.06, 'V', '粘贴'], [6.26, 'V', '粘贴'], [6.5, 'X', '剪切'], [7.02, 'S', '保存']];
// the screenshots: they pop up one after the other, quicker and quicker; her tail goes up and slaps the delete key (pet.wipe: .665 s from the start to the blow)
export const SHOTS = Array.from({ length: 16 }, (_, i) => 7.5 + 0.86 * (i / 15) ** 0.72);
export const WIPE = 8.1;
export const SLAP = WIPE + 0.665;
export const PHONE = 10.12;
export const SWIPES = [10.92, 11.42];
// the tune she hums in the end (HMT in xiaohei.js)
export const HUM = [0.4, 0.7, 1, 1.65, 2.25].map((h) => 12 + h);
