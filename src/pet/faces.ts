// 小黑's face for each kind of AI work. Kept subtle (冷萌): small changes in lids, brows and mouth
// rather than big cartoon expressions. Shared by her mind (pet/mind.ts) and the sketch sheet.
import type { ActivityKind } from '../agents/types';
import type { Face } from './xiaohei.js';

export const FACES: Record<ActivityKind, Face | null> = {
  // pondering: head tilted, one-sided mouth, brows a little worried, ahoge bends over
  think: { op: 3, by: -3, bt: 5, mouth: 'hmm', roll: 0.13, aho: 0.55},
  // calm reading: heavy lids looking down, brows relaxed and low
  read: { op: 10, by: 3, bt: -1, mouth: 'flat'},
  // going through a folder: curious, a small "o"
  list: { op: 1, by: -4, bt: 2, mouth: 'flat', mo: 0.22},
  // searching: narrowed eyes, frowning brows, pressed lips
  search: { op: 13, by: 5, bt: -6, mouth: 'pout', roll: -0.04},
  // browsing: wide-ish eyes, interested
  web: { op: -3, by: -3, bt: 1, mouth: 'hmm'},
  // editing: determined, a confident little smirk
  edit: { op: 7, by: 4, bt: -5, mouth: 'smirk'},
  // running a command: watching, lips pressed
  run: { op: 6, by: 2, bt: -2, mouth: 'pout'},
  // using a tool: busy, pleased with herself
  tool: { op: 2, by: -1, mouth: 'smirk' },
  // waiting for you: wide eyes, worried brows, small "o", a little flustered
  ask: { op: -10, by: -6, bt: 6, mouth: 'flat', mo: 0.3, blush: 0.35},
  // done (after the "happy" beat's ^ ^): eyes open, a soft smile, a little flushed
  done: { op: -2, by: -3, bt: 1, mouth: 'smile', blush: 0.4, earL: 0.15, earR: 0.15},
  // failed: handled by the 'meh' mode
  fail: null,
  // stopped: a shrug of a face
  stop: { op: 8, by: 2, mouth: 'wavy'},
};
