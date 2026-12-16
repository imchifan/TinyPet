// 小黑's inner life. Three layers, the way game idles and VTuber rigs are built:
//
//  1. always-on life: micro eye movements, blinks when her gaze jumps, springy ears / tail / ahoge
//     (in the renderer), so she is never frozen;
//  2. a base state: idle, dozing, or what the AI is doing (think, read, search, edit…), each with
//     its own face, gaze pattern and hands;
//  3. beats: short gestures (~45) picked at random for the state, weighted, never twice in a row,
//     plus beats fired by events — a new step ("oh?"), a search hit, done, an error. Thinking uses
//     gaze aversion (looking up and away), which people read as "she is thinking".
//
// It also schedules the AI's activities (they come in bursts) and drives the tag above her head.
import type { Activity, ActivityKind } from '../agents/types';
import type { Face, Mode, Pose, Spring, Xiaohei } from './xiaohei.js';
import { FACES } from './faces';
import type { Burst, createProps } from './props';

type Pt = [number, number];
type Hands = [Pt | null, Pt | null] | null;
type State = ActivityKind | 'idle' | 'doze';

/** what a beat can do with her */
interface Body {
  /** where she looks during the beat (x, y in −1..1; up and left are negative) */
  look(x: number, y: number): void;
  /** make a new resting spot for the state's gaze (she "decides" to look elsewhere) */
  settle(x: number, y: number): void;
  face(f: Face | null): void;
  hands(h: Hands, speed?: number): void;
  kick(o: Partial<Record<Spring, number>>): void;
  /** both ears: + perk, − droop (as a quick spring push) */
  perk(v: number): void;
  blink(k?: 'quick' | 'slow' | 'double'): void;
  typing(on: boolean): void;
  key(): void;
  /** a one-off effect: an idea bulb, music notes… */
  fx(b: Burst): void;
  /** a random side for this beat, so gestures are not always mirrored the same way */
  side: 1 | -1;
}
type Beat = (b: Body) => Generator<number, void, unknown>;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** body drop when seated (renderer SEAT); hand points are written for sitting and follow her up when she stands */
const SEAT = 156;

// ---------------------------------------------------------------------------------------- beats
const BEATS: Record<string, Beat> = {
  // ---- idle
  *lookAround(b) {
    // the body turns with the eyes, one way then the other
    b.blink();
    b.face({ turn: -0.55 * b.side });
    b.look(-0.85 * b.side, -0.1);
    yield rnd(800, 1200);
    b.face({ turn: 0.1 * b.side });
    b.look(0.15 * b.side, -0.35);
    yield rnd(500, 800);
    b.blink();
    b.face({ turn: 0.6 * b.side });
    b.look(0.85 * b.side, 0.05);
    yield rnd(800, 1100);
  },
  *curiousTilt(b) {
    b.face({ roll: 0.17 * b.side, mo: 0.15, by: -4 });
    b.perk(5);
    b.kick({ aho: 3 });
    b.look(0.3 * b.side, -0.2);
    yield rnd(1300, 1900);
  },
  *stretch(b) {
    // a chibi stretch: sits up, head back, eyes shut, "nnn" — the hands only slide apart on the desk
    b.hands([[282, 908], [550, 908]], 6);
    b.face({ lid: 1, mo: 0.5, roll: -0.06 * b.side, earL: -0.2, earR: -0.2, tail: 1.2, art: 'stretch' });
    b.kick({ bounce: 2.4, lift: -2, pit: -2.5, aho: 3 });
    yield 1300;
    b.face({ lid: 0.25, mouth: 'smile', tail: 0.4 });
    b.hands(null, 8);
    b.kick({ bounce: 1, pit: 1 });
    yield 600;
  },
  *yawn(b) {
    b.face({ mo: 0.95, lid: 0.85, by: 3, earL: -0.25, earR: -0.25 });
    b.kick({ pit: -1.4 });
    yield 1300;
    b.face({ lid: 0.25, mouth: 'smile' });
    b.blink('double');
    b.kick({ bounce: 0.8, aho: 2 });
    yield 700;
  },
  *earFlick(b) {
    b.kick(b.side > 0 ? { earL: -7 } : { earR: 7 });
    yield 260;
    b.kick(b.side > 0 ? { earL: -5 } : { earR: 5 });
    yield 320;
  },
  *tailSwish(b) {
    b.face({ tail: 1.4 });
    yield rnd(1300, 2000);
  },
  *slowBlink(b) {
    // a cat's "I like you": look at you, close the eyes slowly
    b.look(0, 0);
    yield 350;
    b.blink('slow');
    b.face({ mouth: 'smile', blush: 0.3 });
    yield 1200;
  },
  *sigh(b) {
    b.face({ op: 10, mouth: 'wavy', earL: -0.12, earR: -0.12 });
    b.kick({ pit: 2.5, lift: 1.2 });
    yield 1300;
  },
  *humSway(b) {
    b.face({ mouth: 'smile', tail: 0.8, smileEyes: 1 });
    b.fx('notes');
    for (let i = 0; i < 3; i++) {
      b.kick({ roll: 0.9 * b.side });
      yield 480;
      b.kick({ roll: -0.9 * b.side });
      yield 480;
    }
  },
  *drumFingers(b) {
    b.look(0.1 * b.side, 0.65);
    for (let i = 0; i < 8; i++) {
      const up = i % 2;
      b.hands([[322, 914 - (up ? 0 : 9)], [508, 914 - (up ? 9 : 0)]], 20);
      yield 140;
    }
    b.hands(null);
  },
  *glanceShy(b) {
    b.look(0, 0);
    yield 600;
    // caught looking: turns half away, blushing
    b.face({ blush: 0.45, mouth: 'smile', turn: -0.6 * b.side });
    b.blink();
    b.look(-0.65 * b.side, 0.45);
    yield 1100;
  },
  *scratchEar(b) {
    // cat-like: tilts her head over and rubs the ear on her shoulder, eyes squeezed happily — no hands
    const right = b.side > 0;
    b.face({ smileEyes: 1, mouth: 'smile', blush: 0.25, roll: 0.16 * b.side, earL: right ? 0 : -0.3, earR: right ? -0.3 : 0 });
    for (let i = 0; i < 3; i++) {
      b.kick({ roll: 0.7 * b.side });
      yield 220;
      b.kick({ roll: -0.5 * b.side });
      yield 220;
    }
    b.kick(right ? { earR: -6 } : { earL: 6 });
    yield 300;
  },
  *ahogeBoing(b) {
    b.kick({ aho: 7 });
    b.look(0, -0.95);
    b.face({ mo: 0.2 });
    yield 900;
    b.blink();
    yield 200;
  },
  *peekKeyboard(b) {
    b.look(0, 0.9);
    yield 450;
    b.key();
    yield 350;
    b.look(0.3 * b.side, -0.1);
    yield 400;
  },
  *doubleBlink(b) {
    b.blink('double');
    yield 450;
  },
  *lookOutWindow(b) {
    b.blink();
    b.look(0.95 * b.side, -0.45);
    b.face({ op: 4, turn: 0.7 * b.side });
    yield rnd(1600, 2400);
    b.blink();
  },
  // ---- dozing
  *noddingOff(b) {
    b.face({ lid: 0.95, mouth: 'flat', earL: -0.2, earR: -0.2 });
    b.kick({ pit: 3.5 });
    yield 1400;
    b.kick({ pit: -4, bounce: 1, aho: 3 }); // jerks awake a little
    b.face({ lid: 0.55 });
    yield 900;
  },
  *startle(b) {
    b.face({ op: -12, by: -6, mo: 0.35, earL: 0.3, earR: 0.3, tail: 1.2 });
    b.kick({ bounce: 3, aho: 6 });
    b.perk(6);
    b.look(0, 0);
    yield 700;
    b.blink('double');
    yield 400;
  },
  // ---- thinking (gaze aversion and fillers)
  *avertUp(b) {
    b.blink();
    b.settle(0.6 * b.side, -0.8);
    yield rnd(1300, 2400);
  },
  *avertSide(b) {
    b.blink();
    b.look(0.9 * b.side, -0.05);
    b.face({ op: 6, mouth: 'hmm', turn: 0.4 * b.side });
    yield rnd(1200, 1800);
  },
  *ponderSwitch(b) {
    b.face({ roll: -0.14 * b.side });
    b.kick({ aho: -3 * b.side });
    b.blink();
    b.settle(-0.55 * b.side, -0.75);
    yield rnd(1500, 2200);
  },
  *mutter(b) {
    b.look(0.35 * b.side, -0.7);
    for (let i = 0; i < 8; i++) {
      b.face({ mo: i % 2 ? 0.05 : rnd(0.16, 0.28) });
      yield rnd(90, 160);
    }
    b.face({ mouth: 'hmm' });
    yield 300;
  },
  *closeEyes(b) {
    b.face({ lid: 1, bt: -4, by: 3, mouth: 'pout' });
    yield rnd(900, 1400);
    b.face({ lid: 0 });
    b.blink();
    b.kick({ aho: 2 });
    yield 300;
  },
  *squintHmm(b) {
    b.face({ op: 14, bt: -5, mouth: 'pout' });
    b.look(0.45 * b.side, 0.2);
    yield rnd(1100, 1600);
  },
  *checkIn(b) {
    // glance at you while thinking, then back to her thoughts
    b.look(0, 0);
    yield 500;
    b.blink();
    b.look(0.7 * b.side, -0.6);
    yield 700;
  },
  *tapDesk(b) {
    b.look(0.5 * b.side, -0.7);
    for (let i = 0; i < 6; i++) {
      b.hands([null, [500, 914 - (i % 2) * 10]], 22);
      yield 170;
    }
    b.hands(null);
  },
  *tinyShake(b) {
    b.face({ mouth: 'wavy' });
    b.kick({ yaw: -2.4 });
    yield 150;
    b.kick({ yaw: 4.5 });
    yield 150;
    b.kick({ yaw: -2.4 });
    yield 500;
  },
  *nodIdea(b) {
    b.fx('idea');
    b.face({ op: -4, mouth: 'smirk' });
    b.kick({ pit: 3, aho: 2 });
    yield 260;
    b.kick({ pit: 2.2 });
    yield 600;
  },
  // ---- reading / looking through things
  *turnPage(b) {
    b.blink();
    b.hands([null, [548, 932]], 14);
    yield 250;
    b.hands([null, [513, 916]], 14);
    b.kick({ bounce: 0.6 });
    yield 300;
  },
  *nodAlong(b) {
    b.kick({ pit: 1.8 });
    yield 320;
    b.kick({ pit: 1.6 });
    yield 400;
  },
  *leanIn(b) {
    b.face({ op: 12, bt: -3 });
    b.kick({ lift: -2.5, pit: 1 });
    yield rnd(1300, 1800);
  },
  *browRaise(b) {
    b.face({ by: -6, op: -5, mo: 0.15 });
    b.perk(3);
    yield 900;
  },
  *glanceAway(b) {
    // people don't stare at their work non-stop
    b.blink();
    b.look(0.7 * b.side, -0.3);
    yield rnd(600, 900);
    b.blink();
  },
  *quickFlip(b) {
    for (let i = 0; i < 3; i++) {
      b.kick({ yaw: 1.2 * b.side });
      yield 220;
    }
    b.blink();
  },
  *found(b) {
    b.fx('found');
    b.face({ op: -9, by: -5, mo: 0.25, earL: 0.25, earR: 0.25 });
    b.kick({ bounce: 2, aho: 4 });
    yield 650;
    b.face({ mouth: 'smirk', op: 2 });
    b.kick({ pit: 1.8 });
    yield 600;
  },
  // ---- editing
  *pauseThink(b) {
    b.typing(false);
    b.face({ mouth: 'hmm', op: 4 });
    b.look(0.5 * b.side, -0.65);
    yield rnd(1200, 1800);
    b.blink();
    b.typing(true);
  },
  *satisfiedNod(b) {
    b.face({ mouth: 'smirk', blush: 0.2 });
    b.kick({ pit: 2.4 });
    yield 280;
    b.kick({ pit: 1.6 });
    yield 500;
  },
  // ---- running commands
  *watchBar(b) {
    for (let i = 0; i <= 6; i++) {
      b.look(-0.6 + i * 0.2, 0.7);
      yield 300;
    }
  },
  *yawnSmall(b) {
    b.face({ mo: 0.55, lid: 0.6 });
    yield 900;
    b.blink();
  },
  // ---- waiting for you
  *hopeful(b) {
    b.look(0, 0);
    b.face({ op: -10, by: -6, bt: 6, mo: 0.3, blush: 0.35, tail: 1 });
    b.kick({ bounce: 1.8 });
    b.perk(5);
    yield 900;
  },
  *waveHand(b) {
    // "hey, over here": two quick taps on the desk and a little hop, eyes on you
    b.look(0, 0);
    b.face({ op: -6, by: -4, mo: 0.2 });
    for (let i = 0; i < 2; i++) {
      b.hands([[322, 902], [508, 902]], 22);
      yield 150;
      b.hands([[322, 916], [508, 916]], 22);
      b.kick({ bounce: 1.2 });
      yield 200;
    }
    b.hands(null);
    b.perk(5);
    yield 400;
  },
  // ---- endings
  *happy(b) {
    // done! eyes squeezed into ^ ^, a little open smile, flushed, ears up, tail going, a hop
    b.face({ smileEyes: 1, mouth: 'grin', by: -3, blush: 0.55, tail: 1.5, earL: 0.25, earR: 0.25 });
    b.kick({ bounce: 2.6, aho: 5 });
    yield 1000;
    b.kick({ roll: 0.8 * b.side });
    yield 700;
  },
  *wince(b) {
    b.face({ op: 14, bt: 6, mouth: 'wavy', earL: -0.3, earR: -0.3 });
    b.kick({ pit: 2, bounce: -1 });
    yield 500;
    b.kick({ yaw: -2.4 });
    yield 150;
    b.kick({ yaw: 4.5 });
    yield 150;
    b.kick({ yaw: -2.4 });
    yield 700;
  },
  *shrug(b) {
    // hands lift a little off the desk, shoulders up, "oh well"
    b.hands([[300, 892], [530, 892]], 10);
    b.face({ mouth: 'wavy', by: -3, lid: 0.3 });
    b.kick({ lift: -2.5, bounce: 1 });
    yield 800;
    b.hands(null);
    yield 300;
  },
  // ---- standing up: bigger moves
  *hop(b) {
    b.face({ mouth: 'smile', tail: 1.4, earL: 0.2, earR: 0.2 });
    b.kick({ bounce: 4.5, lift: -3, aho: 6 });
    yield 380;
    b.kick({ bounce: 3.5, aho: 4 });
    yield 500;
  },
  *peekAround(b) {
    // turns right round to one side, then the other, as if looking around something big
    b.face({ turn: 0.8 * b.side });
    b.kick({ roll: 0.6 * b.side });
    b.look(0.95 * b.side, -0.2);
    yield 800;
    b.blink();
    b.face({ turn: -0.7 * b.side });
    b.kick({ roll: -0.8 * b.side });
    b.look(-0.9 * b.side, -0.1);
    yield 900;
  },
  *leanClose(b) {
    b.face({ op: 8, bt: -3, by: 2 });
    b.kick({ pit: 3, lift: -3 });
    yield 1100;
    b.kick({ pit: -2 });
    yield 300;
  },
  *happyJump(b) {
    // done! ^ ^, a little open smile, and two hops
    b.face({ smileEyes: 1, mouth: 'grin', by: -3, blush: 0.55, tail: 1.6, earL: 0.3, earR: 0.3 });
    for (let i = 0; i < 2; i++) {
      b.kick({ bounce: 5, lift: -3.5, aho: 7 });
      yield 420;
    }
    b.kick({ roll: 0.9 * b.side });
    yield 700;
  },
  *breakFree(b) {
    // out of the statue: "!", ears up, a shake of the head and a hop
    b.face({ op: -10, by: -6, mo: 0.3, earL: 0.3, earR: 0.3, tail: 1.3 });
    b.perk(6);
    b.kick({ bounce: 4, lift: -2.5, aho: 7 });
    b.look(0, 0);
    yield 380;
    b.kick({ yaw: -2.6 });
    yield 140;
    b.kick({ yaw: 5 });
    yield 140;
    b.kick({ yaw: -2.6 });
    b.blink('double');
    yield 320;
    b.face({ mouth: 'smile', blush: 0.3 });
    yield 500;
  },
  *notice(b) {
    // a new step began: "oh?"
    b.face({ op: -7, by: -4, mo: 0.18 });
    b.perk(5);
    b.kick({ bounce: 1.4, aho: 3 });
    b.blink();
    yield 500;
  },
};

// ---------------------------------------------------------------------------------------- states
interface StateDef {
  /** she gets up for this (bigger moves; the desk goes away) */
  stand?: boolean;
  /** she turns three-quarters toward what she works with (−1 … 1, + = screen right) */
  turn?: number;
  /** base gaze, from seconds spent in the state and the spot she settled on; null = free (cursor / wander) */
  gaze?: (s: number, spot: Pt) => Pt | null;
  hands?: Hands;
  typing?: boolean;
  mouse?: boolean;
  /** gap between beats, ms */
  every: [number, number];
  pool: Record<string, number>;
  /** beat played on entering the state */
  enter?: string;
}

const AT_YOU: Pt = [0, 0.05];
const STATES: Record<State, StateDef> = {
  idle: {
    every: [2500, 6500],
    pool: { lookAround: 3, curiousTilt: 2, stretch: 1, yawn: 0.8, earFlick: 3, tailSwish: 2, slowBlink: 1.5, sigh: 0.8, humSway: 1.5, drumFingers: 1.2, glanceShy: 1.5, scratchEar: 1, ahogeBoing: 1, peekKeyboard: 1, doubleBlink: 2, lookOutWindow: 1.5 },
  },
  doze: { gaze: () => [0, 0.8], every: [2200, 4500], pool: { noddingOff: 3, earFlick: 1, doubleBlink: 0.5 } },
  think: {
    gaze: (_s, spot) => spot,
    hands: [[392, 904], [446, 910]],
    every: [1100, 3000],
    pool: { avertUp: 3, avertSide: 2, ponderSwitch: 2, mutter: 2, closeEyes: 1.5, squintHmm: 1.5, checkIn: 1, tapDesk: 1.5, tinyShake: 0.7, nodIdea: 1, earFlick: 1, doubleBlink: 1, ahogeBoing: 0.6 },
  },
  read: {
    // reading: fixations jump left → right along a line, then sweep back to the next line
    gaze: (s) => {
      const line = Math.floor(s / 1.7),
        p = (s % 1.7) / 1.7;
      return [-0.45 + 0.3 * Math.floor(p * 4), 0.6 + 0.05 * (line % 4)];
    },
    hands: [[322, 912], [508, 912]], // paws on the page's corners
    every: [1500, 3500],
    pool: { nodAlong: 2, leanIn: 1.5, browRaise: 1.2, glanceAway: 1.5, earFlick: 1, doubleBlink: 1 },
  },
  list: {
    gaze: (s) => [-0.6 + 0.4 * (Math.floor(s * 1.4) % 4), 0.75],
    hands: [[322, 912], [508, 912]], // paws on the folder's corners
    every: [1400, 3000],
    pool: { quickFlip: 2, earFlick: 1, browRaise: 1, glanceAway: 1 },
  },
  search: {
    gaze: (s) => [0.55 * Math.sin(s * 3.1), 0.7 + 0.06 * Math.sin(s * 5.1)],
    hands: [null, [540, 890]], // the magnifier is in this paw
    every: [1200, 2800],
    pool: { squintHmm: 2, earFlick: 1.5, leanIn: 1.5, tinyShake: 0.8, glanceAway: 1 },
  },
  web: {
    // stands up beside a big spinning globe, turned toward it, and studies it
    stand: true,
    turn: 0.7,
    gaze: (s) => [0.75 + 0.06 * Math.sin(s * 0.9), -0.2 + 0.06 * Math.sin(s * 1.3)],
    every: [1300, 3000],
    pool: { hop: 1, peekAround: 1.5, curiousTilt: 1.5, browRaise: 1.2, leanClose: 1, nodAlong: 0.8, earFlick: 0.8 },
  },
  edit: { typing: true, every: [2500, 5000], pool: { pauseThink: 2, satisfiedNod: 1.5, earFlick: 1, tailSwish: 1 } },
  run: {
    turn: 0.35, // toward the little terminal at the desk corner
    gaze: (s) => [0.45 + 0.06 * Math.sin(s * 0.7), 0.6],
    every: [2000, 4500],
    pool: { drumFingers: 2, watchBar: 2, earFlick: 1, sigh: 0.7, yawnSmall: 0.5 },
  },
  tool: {
    // stands up, turned toward the toolbox at her feet that throws tools up; her eyes follow them
    stand: true,
    turn: 0.5,
    gaze: () => [0.55, 0.7],
    every: [1300, 3000],
    pool: { hop: 1.2, leanClose: 1, nodAlong: 1, curiousTilt: 1, satisfiedNod: 1, earFlick: 0.8 },
  },
  ask: { gaze: () => AT_YOU, every: [1500, 3200], pool: { hopeful: 3, waveHand: 2, earFlick: 1, slowBlink: 0.8 }, enter: 'hopeful' },
  done: { stand: true, gaze: () => AT_YOU, every: [900, 1600], pool: { hop: 1, tailSwish: 1, humSway: 1 }, enter: 'happyJump' },
  fail: { gaze: () => AT_YOU, every: [1500, 2500], pool: { sigh: 1 }, enter: 'wince' },
  stop: { gaze: () => AT_YOU, every: [1500, 2500], pool: { doubleBlink: 1 }, enter: 'shrug' },
};

// ---------------------------------------------------------------------------------------- scheduling the AI's work
const PRIORITY: Record<ActivityKind, number> = { think: 1, read: 3, list: 3, search: 3, web: 4, tool: 5, run: 5, edit: 6, ask: 8, done: 9, fail: 9, stop: 9 };
const ENDINGS: ActivityKind[] = ['done', 'fail', 'stop'];
const HOLD_MS = 1400;
const CUT_IN_MS = 400;
const LABEL_MS = 650;
const QUIET_MS = 3500;
const END_MS = 3200;
const DROWSY_MS = 30_000; // G娘: nothing from you (and no AI work) for this long: she gets drowsy and nods off again and again …
const SLEEP_MS = 90_000; // … and for this long: she is asleep (user, 2026-12-15)
const DOZE_MS = 90_000; // no input and no AI work for this long: she nods off
const CURSOR_MS = 1500; // the cursor moved this recently: she watches it

/** idle gestures that pull her eyes away from your cursor */
const GAZE_BEATS = new Set(['lookAround', 'lookOutWindow', 'glanceShy', 'peekKeyboard', 'ahogeBoing', 'drumFingers', 'curiousTilt']);
const USER_AROUND_MS = 20_000;
/** idle gestures that keep her eyes shut for a while: not right after you moved the mouse */
const EYES_SHUT_BEATS = new Set(['humSway', 'stretch', 'yawn', 'scratchEar']);
const JUST_MOVED_MS = 8_000;

const ICON: Record<ActivityKind, string> = { think: '💭', read: '📄', list: '📂', search: '🔍', web: '🌐', edit: '✏️', run: '⌘', tool: '🧩', ask: '✋', done: '✨', fail: '💦', stop: '…' };
const WORDS: Partial<Record<ActivityKind, string>> = { think: '在想…', read: '在看文件', list: '在翻文件夹', search: '在找东西', web: '在查资料', edit: '在改文件', run: '在跑命令', tool: '在用工具', ask: '等你批准', done: '好了', fail: '出错了', stop: '停下了' };

export interface MindHost {
  pet: Xiaohei;
  /** the props / effects layer (optional: the sketch pages run without it) */
  props?: ReturnType<typeof createProps>;
  /** the tag element above her head */
  label: HTMLElement;
  /** the mood picked in the menu, to go back to */
  baseMode(): Mode;
  /** sit / stand as picked in the menu, to go back to after standing up for something */
  basePose?(): Pose;
  /** feature switches from the settings window */
  options?(): { glances: boolean; typingBlush: boolean; idleBeats?: boolean; sleepy?: boolean; /** you slam your hand on the keyboard: she smashes hers */ smash?: boolean; /** ⌘C / ⌘V have a little act of their own */ combos?: boolean };
  /** plain mode (GPT, 2026-12-14): no tag over her head, no props, no statue, no prop-holding hand poses — only face, gaze and typing */
  simple?(): boolean;
}

export function createMind(host: MindHost) {
  const { pet, label } = host;
  const now = () => performance.now();

  // ---- state + beats
  let state: State = 'idle';
  let stateSince = now();
  let spot: Pt = [0.6, -0.8];
  let beat: { name: string; gen: Generator<number, void, unknown>; until: number } | null = null;
  let nextBeatAt = now() + 2500;
  const recent: string[] = [];
  const ov: { gaze: Pt | null; face: Face | null; hands: Hands | undefined; speed: number; typing: boolean | undefined } = {
    gaze: null,
    face: null,
    hands: undefined,
    speed: 10,
    typing: undefined,
  };
  // the Thinker: after a while of thinking she poses, turns to bronze and freezes; she bursts out when the thinking ends
  type Statue = 'none' | 'posing' | 'stone';
  let statue: Statue = 'none';
  let statueAt = 0;
  let lastStatue = -1e9;
  let frozen = false;
  const STATUE_AFTER = 2200; // thinking this long: become a statue
  const STATUE_GAP = 15000; // not more often than this
  const THINKER: Face = { lid: 1, bt: -5, by: 3, mouth: 'flat', roll: 0.06, earL: -0.05, earR: -0.05, turn: -0.65 };
  function breakStatue() {
    if (statue === 'none') return;
    const wasStone = statue === 'stone';
    statue = 'none';
    lastStatue = now();
    endBeat();
    const d = wasStone ? host.props?.shatter() ?? 0 : 0;
    if (!wasStone) host.props?.pedestal(false);
    window.setTimeout(() => {
      if (frozen) pet.start();
      frozen = false;
      pet.setDesk(true); // the desk and keyboard are back
      if (wasStone) play('breakFree');
    }, d);
  }
  // glances at your cursor (KuroCat-style: the eyes lead, the head only follows part way)
  let glanceUntil = 0;
  let nextGlanceAt = now() + rnd(5000, 11000);
  let lastCursorMove = { t: 0, x: 0, y: 0 };
  // you are typing: her eyes go to the key you just pressed on her keyboard (KuroCat: ~0.9 s per key)
  const KEY_GAZE_MS = 1800; // eyes stay on the keyboard between keystrokes while you type
  let keyGazeUntil = 0;
  let keyLabel: string | null = null;
  // you clicked: a glance at her desk mouse
  let clickGazeUntil = 0;
  // password field focused somewhere: she covers her eyes
  let privacyOn = false;
  // typing-speed blush (with hysteresis so it doesn't flicker)
  const keyTimes: number[] = [];
  let lettersAt: number[] = [], smashedAt = -1e9; // (keys but not ⇧ ⌃ ⌥ ⌘: a shortcut is no slam)
  let typingBlush = 0;
  let lastInput = now();
  let cmdDown = false; // ⌘ is held
  const mods = new Set<string>(); // and ⇧ ⌥ ⌃
  let sleepDemoUntil = 0;
  let coverJobs: number[] = [];
  let sleepDemoLevel: 0 | 1 | 2 = 0;
  let lastCursor = -1e9;
  // now and then, while you are not typing, she shifts her keyboard + mouse to another spot on the desk
  let lastKeyAt = 0;
  let nextDeskAt = now() + rnd(20000, 40000);
  let cursorPt: Pt = [0, 0];
  let micro: Pt = [0, 0];
  let microAt = 0;
  let lastGaze: Pt = [0, 0];
  let typingNow = false;

  const body = (): Body => ({
    look: (x, y) => (ov.gaze = [x, y]),
    settle: (x, y) => {
      spot = [x, y];
      ov.gaze = null;
    },
    face: (f) => (ov.face = f ? { ...(ov.face || {}), ...f } : null),
    hands: (h, speed = 10) => {
      ov.hands = h;
      ov.speed = speed;
    },

    kick: (o) => pet.kick(o),
    perk: (v) => pet.kick({ earL: v, earR: -v }),
    blink: (k) => pet.blink(k),
    typing: (on) => (ov.typing = on),
    key: () => pet.key(null),
    fx: (b) => host.props?.burst(b),
    side: Math.random() < 0.5 ? 1 : -1,
  });

  function play(name: string) {
    const make = BEATS[name];
    if (!make) return;
    endBeat();
    beat = { name, gen: make(body()), until: 0 };
    recent.unshift(name);
    recent.length = Math.min(recent.length, 3);
  }
  function endBeat() {
    beat = null;
    ov.gaze = null;
    ov.face = null;
    ov.hands = undefined;
    ov.typing = undefined;
  }
  function pickBeat() {
    // plain (calm) mode: while the AI works she only types along — no gestures (user: the old ones were too big)
    if (simple() && state !== 'idle' && state !== 'doze') {
      nextBeatAt = now() + 2000;
      return;
    }
    // random idle gestures can be switched off (then idle she just watches your mouse and keyboard)
    if ((state === 'idle' || state === 'doze') && host.options?.().idleBeats === false) {
      nextBeatAt = now() + 2000;
      return;
    }
    // while you are around (moved the mouse in the last 20 s) she doesn't look away from you on her own
    const since = now() - lastCursor;
    const userAround = state === 'idle' && since < USER_AROUND_MS;
    const justMoved = state === 'idle' && since < JUST_MOVED_MS;
    const pool = Object.entries(STATES[state].pool).filter(
      ([n]) => !recent.slice(0, 2).includes(n) && !(userAround && GAZE_BEATS.has(n)) && !(justMoved && EYES_SHUT_BEATS.has(n)),
    );
    const total = pool.reduce((t, [, w]) => t + w, 0);
    let r = Math.random() * total;
    for (const [n, w] of pool) if ((r -= w) <= 0) return play(n);
  }
  function setState(s: State) {
    if (s === state) return;
    if (s !== 'think') breakStatue(); // the thinking is over: the statue bursts
    state = s;
    stateSince = now();
    host.props?.set(s);
    pet.setPose(STATES[s].stand && !simple() ? 'stand' : host.basePose?.() || 'auto');
    if (s === 'think') spot = [(Math.random() < 0.5 ? -1 : 1) * 0.6, -0.8];
    endBeat();
    const enter = STATES[s].enter;
    if (simple()) {
      if (s === 'done') {
        pet.expr('happy', 1600); // calm mode: her happy face when the work is done…
        pet.celebrate(); // …with confetti and little fireworks (user)
      }
    } else if (enter) play(enter);
    const [a, b] = STATES[s].every;
    nextBeatAt = now() + rnd(a, b) * 0.6;
  }

  // ---- the AI's work
  let cur: (Activity & { since: number; lastNews: number }) | null = null;
  let queue: Activity[] = [];
  let showLabel = true;
  let labelAt = 0;
  let pendingTarget: string | undefined;
  let moodSet: Mode | null = null;
  const seenHits = new Set<string>();
  const ending = (k: ActivityKind) => ENDINGS.includes(k);

  const simple = () => !!host.simple?.();
  function setLabel(a: Activity) {
    if (!showLabel || simple()) return void (label.hidden = true);
    label.textContent = `${ICON[a.kind]} ${a.target || WORDS[a.kind] || ''}`.trim();
    label.dataset.kind = a.kind;
    label.hidden = false;
    labelAt = now();
    pendingTarget = undefined;
  }
  function setMood(m: Mode | null) {
    if (m) {
      pet.setMode(m);
      moodSet = m;
    } else if (moodSet) {
      if (pet.getMode() === moodSet) pet.setMode(host.baseMode());
      moodSet = null;
    }
  }
  function start(a: Activity) {
    const t = now();
    const was = cur?.kind;
    cur = { ...a, since: t, lastNews: t };
    setMood(a.kind === 'fail' ? 'meh' : null);
    setState(a.kind);
    if (a.target) host.props?.work(a.target, a.lines);
    if (simple()) aiBegin(a);
    // a new kind of work: a little "oh?" now and then, as if she noticed it herself
    if (!simple() && was && was !== a.kind && !STATES[a.kind].enter && a.kind !== 'think' && Math.random() < 0.55) play('notice');
    setLabel(a);
  }
  function clear() {
    cur = null;
    aiBegin(null);
    queue = [];
    setMood(null);
    label.hidden = true;
    setState('idle');
  }

  function react(a: Activity) {
    // the real output arrived: search hits light her eyes up once; reading sometimes raises a brow
    if (!a.lines?.length) return;
    if (a.target && cur?.kind === a.kind) host.props?.work(a.target, a.lines); // the real contents fill in
    if (simple() && cur?.kind === a.kind) aiMore(a.lines);
    const key = `${a.kind}:${a.target}`;
    if (seenHits.has(key)) return;
    seenHits.add(key);
    if (simple()) return; // calm mode: no reactions, she just keeps typing
    if (a.kind === 'search') play('found');
    else if (a.kind === 'read' && Math.random() < 0.35) play('browRaise');
  }

  // ---- calm mode (simple): while the AI works she types along on her keyboard — the bubbles show what it is really
  // working on (the command, the file, what it read), in lilac. (A small terminal / folder card was tried and replaced by
  // the chat box's pill above her, user.)
  let aiBuf = ''; // what is left to type
  let aiTyped = ''; // typed so far (shown on the card)
  let aiKind: ActivityKind | null = null;
  let aiTimer = 0;
  let aiGazeUntil = 0;
  let aiLabel: string | null = null;
  const textOf = (a: Activity) => {
    const lines = (a.lines || []).slice(0, 4).join('\n');
    if (a.kind === 'run' || a.kind === 'tool') return a.target || '';
    return lines || a.target || '';
  };
  function aiBegin(a: Activity | null) {
    clearTimeout(aiTimer);
    aiKind = a && !ending(a.kind) && a.kind !== 'ask' ? a.kind : null;
    aiBuf = a && aiKind ? textOf(a) : '';
    aiTyped = '';
    if (aiKind) aiTimer = window.setTimeout(aiStep, rnd(250, 600));
  }
  function aiMore(lines?: string[]) {
    if (!aiKind || !lines?.length || aiKind === 'run' || aiKind === 'tool') return;
    const more = lines.slice(0, 4).join('\n');
    if (aiTyped.includes(more) || aiBuf.includes(more)) return;
    if (!aiTyped && aiBuf === cur?.target) aiBuf = more; // the real text replaces the file name
    else aiBuf += '\n' + more;
  }
  function aiStep() {
    if (!aiKind || !cur || ending(cur.kind)) return;
    let wait: number;
    if (aiKind === 'think' || !aiBuf) {
      // nothing real to type (thinking, or all typed): idle taps now and then
      pet.aiKey('asdfghjkl'[Math.floor(Math.random() * 9)]);
      aiLabel = null;
      wait = aiKind === 'think' ? rnd(70, 170) : rnd(110, 260); // user: much faster
    } else {
      const ch = aiBuf[0];
      aiBuf = aiBuf.slice(1);
      if (ch === '\n') {
        pet.aiKey('↵');
        wait = rnd(140, 260);
      } else {
        pet.aiKey(ch);
        wait = ch === ' ' ? rnd(70, 130) : rnd(35, 80);
      }
      aiLabel = ch === '\n' ? '↵' : ch.toUpperCase();
      aiTyped = (aiTyped + ch).slice(-240);
      if (!aiBuf) wait += rnd(250, 500);
    }
    aiGazeUntil = now() + 900;
    aiTimer = window.setTimeout(aiStep, wait);
  }

  // ---- every frame: compose base state + beat + always-on life, and hand it to the renderer
  function frame() {
    const t = now();
    if (beat && t >= beat.until) {
      const r = beat.gen.next();
      if (r.done) {
        endBeat();
        const [a, b] = STATES[state].every;
        nextBeatAt = t + rnd(a, b);
      } else beat.until = t + r.value;
    }
    const def = STATES[state];
    const cursorLive = t - lastCursor < CURSOR_MS && (state === 'idle' || state === 'doze');
    const cv = pet.view();
    const toCursor: Pt = pet.toward(cursorPt[0], cursorPt[1]);
    // far away: not only the eyes — she leans her upper body toward it, as if to get a closer look
    const leanTo = ([x, y]: Pt): [number, number, number] => {
      const mag = Math.hypot(x, y),
        f = Math.max(0, Math.min(1, (mag - 0.7) / 0.35));
      if (!f) return [0, 0, 0];
      return [(x / mag) * f * 16, (y / mag) * f * 5, f * 0.7];
    };
    // idle and she knows where your cursor is: facing it is her resting direction
    const faceYou = state === 'idle' && lastCursor > 0 && !privacyOn;
    // the Thinker statue
    if (state === 'think' && statue === 'none' && !beat && !simple() && t - stateSince > STATUE_AFTER && t - lastStatue > STATUE_GAP) {
      statue = 'posing';
      statueAt = t;
      // a rough stone rises for her to sit on; the desk goes once the stone covers it
      host.props?.pedestal(true);
    }
    if (statue !== 'none') {
      ov.face = THINKER; // head bowed, eyes shut, brow knit, paw at the chin
      ov.gaze = [-0.4, 0.95];
      ov.hands = [[420, 868], [468, 770]]; // one paw on her knee (the rock's top), the other at her chin
      ov.speed = 6;
      if (statue === 'posing' && t - statueAt > 220) pet.setDesk(false);
      if (statue === 'posing' && t - statueAt > 900) {
        statue = 'stone';
        statueAt = t;
        host.props?.statue();
      } else if (statue === 'stone' && !frozen && t - statueAt > 1000) {
        frozen = true;
        pet.stop(); // a statue doesn't breathe or blink
      }
    } else if (!beat && t >= nextBeatAt && !cursorLive && !privacyOn) pickBeat();

    // face: the work's face with the beat's tweaks on top
    const base = state === 'idle' || (simple() && state !== 'doze') ? null : state === 'doze' ? { lid: 0.72, op: 4, tail: -0.5, earL: -0.15, earR: -0.15 } : FACES[state as ActivityKind];
    // typing (大肥鱼-style): she leans toward the side of the key you just pressed
    const typingLean = t < keyGazeUntil && !privacyOn && statue === 'none' && state === 'idle';
    let keyNX = 0;
    if (typingLean) {
      const [kx] = pet.keyAt(keyLabel),
        [cx] = pet.keyAt(null);
      keyNX = Math.max(-1, Math.min(1, (kx - cx) / (240 * cv.sc)));
    }
    const turned = def.turn && !simple()
      ? { turn: def.turn }
      : typingLean && !ov.gaze
        ? { turn: 0.45 * keyNX, roll: 0.08 * keyNX }
        : faceYou && !ov.gaze
          ? { turn: 0.4 * toCursor[0], roll: 0.03 * toCursor[0], lean: leanTo(toCursor) } // she turns toward your cursor, and leans in when it is far
          : null;
    let face: Face | null = base || ov.face || turned ? { ...(base || {}), ...(turned || {}), ...(ov.face || {}) } : null;
    // typing fast makes her cheeks warm, more the faster, and slowly (no switching on and off)
    while (keyTimes.length && t - keyTimes[0] > 2500) keyTimes.shift();
    typingBlush += (Math.max(0, Math.min(1, (keyTimes.length / 2.5 - 4) / 4)) - typingBlush) * 0.03;
    if (typingBlush > 0.02 && (host.options?.().typingBlush ?? true)) face = { ...(face || {}), blush: Math.max(face?.blush || 0, 0.45 * typingBlush) };
    pet.setFace(face);

    const typing = simple() ? false : (ov.typing ?? !!def.typing);
    if (typing !== typingNow) pet.setAuto((typingNow = typing));
    const h = simple() ? null : ov.hands !== undefined ? ov.hands : def.hands || null;
    const dy = pet.view().drop - SEAT; // 0 sitting, about −100 standing
    pet.setHands(h && (h.map((p) => (p ? [p[0], p[1] + dy] : null)) as Hands), ov.speed);

    // her eyes on your cursor: while you move it (idle), or a quick glance now and then while she works
    const opts = host.options?.() ?? { glances: true, typingBlush: true };
    if (opts.glances && !cursorLive && statue === 'none' && !privacyOn && t >= nextGlanceAt && lastCursor > 0) {
      glanceUntil = t + rnd(700, 1300);
      nextGlanceAt = t + rnd(5000, 11000);
    }
    const glancing = t < glanceUntil && statue === 'none';
    // idle: her eyes stay on your cursor even when it is still (unless a gesture has her looking elsewhere)
    const idleTrack = (state === 'idle' || cursorLive) && !ov.gaze && lastCursor > 0;
    // her own typing for the AI counts too: eyes down on the key she just hit
    const aiTyping = t < aiGazeUntil && !!cur && !ending(cur.kind);
    const typingNowUser = ((t < keyGazeUntil && !privacyOn) || aiTyping) && statue === 'none';
    const clicking = t < clickGazeUntil && !privacyOn && statue === 'none';
    if (typingNowUser) {
      // typing: eyes down on the key you just pressed (the head is pointed down at the keyboard by the renderer)
      pet.keyGaze(aiTyping ? aiLabel : keyLabel);
    } else if (clicking) {
      const [mx, my] = pet.mouseAt();
      pet.eyesAt(mx, my);
    } else if ((cursorLive || glancing || idleTrack) && !privacyOn && statue === 'none') pet.eyesAt(cursorPt[0], cursorPt[1]);
    else pet.eyesAt(null);

    if (!typing) {
      if (typingNowUser && !ov.gaze) {
        const [kx, ky] = pet.keyAt(aiTyping ? aiLabel : keyLabel);
        pet.lookAt(kx, ky, true, false);
      } else if (clicking && !ov.gaze) {
        const [mx, my] = pet.mouseAt();
        pet.lookAt(mx, my, true, true); // and her paw goes to the mouse
      } else if (cursorLive && !ov.gaze) {
        // the head turns part of the way toward the cursor; the eyes go all the way
        const v = pet.view(),
          hx = v.ox + 415 * v.sc,
          hy = v.oy + (430 + v.drop) * v.sc;
        pet.lookAt(hx + (cursorPt[0] - hx) * 0.45, hy + (cursorPt[1] - hy) * 0.45, true, false);
      } else {
        const s = (t - stateSince) / 1000;
        const att = host.props?.attention();
        const dy = pet.view().drop - SEAT;
        const watch: Pt | null = att ? [(att[0] - 415) / 330, (att[1] - (600 + dy)) / 260] : null;
        let g: Pt =
          ov.gaze ||
          watch ||
          def.gaze?.(s, spot) ||
          (faceYou ? [toCursor[0] * 0.55, toCursor[1] * 0.55] : [lastGaze[0] * 0.98, lastGaze[1] * 0.98]);
        // a glance at your cursor while she works: the head comes round a little, not only the eyes
        if (glancing && !ov.gaze && state !== 'idle') g = [g[0] + (toCursor[0] - g[0]) * 0.5, g[1] + (toCursor[1] - g[1]) * 0.5];
        // micro saccades: tiny jumps so the eyes are never glued in place
        if (t > microAt) {
          micro = [rnd(-0.05, 0.05), rnd(-0.04, 0.04)];
          microAt = t + rnd(300, 1400);
        }
        // (not while she faces your cursor: there her eyes are on it and the head should stay calm)
        if (!faceYou || ov.gaze) g = [g[0] + micro[0], g[1] + micro[1]];
        // a big jump of the eyes comes with a blink, like people do
        if (Math.hypot(g[0] - lastGaze[0], g[1] - lastGaze[1]) > 0.45 && Math.random() < 0.55) pet.blink();
        lastGaze = g;
        const working = state !== 'idle';
        pet.gaze(g[0], g[1], working, !!def.mouse);
      }
    }
    pet.next(frame);
  }
  pet.next(frame);

  // ---- ten times a second: the work queue, dozing off
  setInterval(() => {
    const t = now();
    if (cur) {
      const held = t - cur.since;
      if (ending(cur.kind)) {
        if (held > END_MS) clear();
      } else {
        if (pendingTarget && t - labelAt > LABEL_MS) setLabel({ kind: cur.kind, target: pendingTarget });
        if (queue.length && held >= HOLD_MS) start(queue.shift()!);
        else if (cur.kind !== 'think' && cur.kind !== 'ask' && t - cur.lastNews > QUIET_MS) start({ kind: 'think' });
      }
    }
    if (state === 'idle' && !cur && statue === 'none' && !privacyOn && t > nextDeskAt && t - lastKeyAt > 5000 && t > clickGazeUntil + 2000) {
      const others = [0, 1, 2].filter((i) => i !== pet.deskLayout());
      pet.setDeskLayout(others[Math.floor(Math.random() * others.length)]);
      nextDeskAt = t + rnd(35000, 80000);
    }
    if (simple()) {
      // busy with the AI, on her phone, covering her eyes, being dragged: that is being awake
      if (cur || privacyOn || pet.handsOff()) lastInput = t;
      const quiet = t - lastInput;
      const level = t < sleepDemoUntil ? sleepDemoLevel : (host.options?.().sleepy ?? true) === false ? 0 : quiet > SLEEP_MS ? 2 : quiet > DROWSY_MS ? 1 : 0;
      if (level !== pet.sleepyLevel()) pet.sleepy(level, t < sleepDemoUntil);
    } else if (!cur && state === 'idle' && t - lastInput > DOZE_MS && host.options?.().idleBeats !== false) setState('doze');
  }, 100);

  function wake() {
    lastInput = now();
    sleepDemoUntil = 0;
    if (pet.sleepyLevel()) pet.sleepy(0);
    if (state === 'doze') {
      setState('idle');
      play('startle');
    }
  }

  return {
    /** what she is doing right now (for debugging) */
    debug: () => ({ state, cur: cur?.kind ?? null, statue, privacyOn, lastCursorAgo: Math.round(now() - lastCursor), cursorPt: cursorPt.map(Math.round), toCursor: pet.toward(cursorPt[0], cursorPt[1]).map((v) => +v.toFixed(2)), keyGazeLeft: Math.round(keyGazeUntil - now()), clickGazeLeft: Math.round(clickGazeUntil - now()) }),
    /** busy with the AI's work (then your cursor and keys don't steer her) */
    busy: () => cur !== null && !ending(cur.kind),
    /** the cursor, in canvas CSS px */
    cursor(x: number, y: number) {
      const t = now();
      const moved = Math.hypot(x - cursorPt[0], y - cursorPt[1]) > 2;
      cursorPt = [x, y];
      if (!moved) return;
      if (t < sleepDemoUntil) return; // the preview button: you are only moving the mouse to watch her, don't wake her
      if (!privacyOn) pet.aimMouse(x, y); // her desk mouse moves with yours
      if (lastCursor < 0) lastCursor = 1; // we have seen the cursor at least once
      // a fast flick, or the cursor coming close to her: she glances at it right away, ears up
      const dt = Math.max(16, t - lastCursorMove.t);
      const speed = Math.hypot(x - lastCursorMove.x, y - lastCursorMove.y) / dt; // px per ms
      lastCursorMove = { t, x, y };
      const v = pet.view();
      const near = Math.hypot(x - (v.ox + 415 * v.sc), y - (v.oy + (560 + v.drop) * v.sc)) < 260 * v.sc;
      if ((host.options?.().glances ?? true) && cur && !ending(cur.kind) && (speed > 2.2 || near) && t > glanceUntil + 2500 && statue === 'none') {
        glanceUntil = t + rnd(700, 1100);
        nextGlanceAt = t + rnd(5000, 11000);
        pet.kick({ earL: 4, earR: -4 });
      }
      if (cur) return;
      lastCursor = t;
      wake();
    },
    /** you typed a key somewhere */
    key(label: string | null) {
      if (privacyOn || pet.isDizzy()) return; // dizzy: no reaction to your typing (user)
      if (label === '⌘') cmdDown = true;
      if (label && '⇧⌥⌃'.includes(label)) mods.add(label);
      const combo = cmdDown && label !== '⌘' && (host.options?.().combos ?? false);
      if (!cmdDown) keyTimes.push(now()); // (a shortcut is no typing)
      lastKeyAt = now();
      if (cur && !ending(cur.kind)) return; // she is busy with the AI's work
      if (pet.handsOff()) return wake(); // picked up, or her desk is away / still coming back: no typing along (user)
      keyLabel = label;
      keyGazeUntil = now() + KEY_GAZE_MS;
      wake();
      pet.key(label, combo);
      // (with ⌥ or ⌃ as well they are other shortcuts; ⌘C and ⌘X come when something was really copied)
      if (combo && !mods.has('⌥') && !mods.has('⌃')) {
        const up = mods.has('⇧');
        if (label === 'V') pet.pasted();
        else if (label === 'Z') pet.combo(up ? 'redo' : 'undo');
        else if (label === 'S') pet.combo('save');
        else if (label === 'A' && !up) pet.combo('all');
      }
      // five keys within 120 ms: that is no typing, that is a hand coming down on the keyboard (user, 2026-12-16: 砸键盘; four were too few, six too many)
      if (!cmdDown && (!label || !'⇧⌃⌥⌘⇪'.includes(label))) lettersAt = [...lettersAt.filter((t) => now() - t < 120), now()];
      if (lettersAt.length >= 5 && now() - smashedAt > 6000 && (host.options?.().smash ?? false) && pet.smash()) ((smashedAt = now()), (lettersAt = []));
    },
    /** that key came back up (always passed on, so no key stays lit) */
    keyUp(label: string | null) {
      if (label === '⌘') cmdDown = false;
      if (label) mods.delete(label);
      pet.keyUp(label);
    },
    /** after ⌘C / ⌘X: whether something was copied (only that, never what) */
    copied(ok: boolean, cut = false) {
      if (privacyOn || !(host.options?.().combos ?? false) || (cur && !ending(cur.kind))) return;
      if (cut) pet.combo('cut', ok);
      else pet.copied(ok);
    },
    /** you clicked a mouse button somewhere: her paw presses the same button on her desk mouse */
    click(button: 'left' | 'right' | 'middle' = 'left') {
      if (privacyOn || pet.handsOff() || (cur && !ending(cur.kind))) return;
      clickGazeUntil = now() + 650;
      pet.click(button);
      wake();
    },
    /** you clicked on her (canvas CSS px): her head makes her happy, her body shy, a key of her keyboard gets typed, her desk mouse clicked (user, 2026-12-15) */
    clicked(x: number, y: number) {
      const at = pet.partAt(x, y);
      this.touched(false); // (wakes her)
      if (!at) return;
      if (at.part === 'head') pet.pat();
      else if (at.part === 'body') pet.poke(x);
      else if (privacyOn) return;
      else if (at.part === 'mouse') this.click('left');
      else {
        const label = pet.tapAt(x, y);
        if (label === null) return;
        lastKeyAt = now();
        keyLabel = label;
        keyGazeUntil = now() + KEY_GAZE_MS;
      }
    },
    /** you clicked / patted her */
    touched(onHead = false) {
      wake();
      breakStatue(); // tapping the statue breaks it
      if (onHead && statue === 'none') host.props?.burst('hearts');
    },
    /** a password field has focus somewhere: she covers her eyes (and stops typing along) */
    /** preview of it (表情 / 动作 window): 3 s with a few key presses */
    /** the preview window's buttons: drowsy (1) or asleep (2) for a while; moving the mouse doesn't wake her then (a key, a click or a touch does), and she nods off at once, without the stretch */
    sleepDemo(level: 1 | 2, ms: number) {
      lastInput = now();
      pet.sleepy(0);
      sleepDemoLevel = level;
      sleepDemoUntil = now() + ms;
    },
    /** something else woke her (a reminder, her phone) */
    awake: () => wake(),
    coverDemo() {
      if (privacyOn) return;
      this.privacy(true);
      coverJobs = [700, 950, 1150, 1500, 1750].map((t) => window.setTimeout(() => pet.coverKey(), t));
      coverJobs.push(window.setTimeout(() => this.privacy(false), 3000));
    },
    /** the previews (coverDemo, sleepDemo) and what was typed for one end now */
    calm() {
      coverJobs.forEach(clearTimeout);
      coverJobs = [];
      this.privacy(false);
      sleepDemoUntil = 0;
      cmdDown = false;
      mods.clear();
      lastInput = now();
      keyTimes.length = 0;
      lettersAt = [];
      typingBlush = 0;
    },
    privacy(on: boolean) {
      if (on === privacyOn) return;
      privacyOn = on;
      cmdDown = false;
      mods.clear();
      if (on) {
        breakStatue();
        endBeat();
        pet.setMode('cover');
        label.textContent = '🙈 不看不看';
        label.dataset.kind = 'ask';
        label.hidden = simple();
      } else {
        if (pet.getMode() === 'cover') pet.setMode(host.baseMode());
        if (cur) setLabel(cur);
        else label.hidden = true;
        // peeks out: "done?"
        pet.blink('double');
        pet.kick({ earL: 5, earR: -5, aho: 3 });
      }
    },
    push(a: Activity, withLabel = true) {
      showLabel = withLabel;
      if (!withLabel) label.hidden = true;
      wake();
      const t = now();
      react(a);
      if (ending(a.kind) || !cur || ending(cur.kind)) {
        if (!ending(a.kind)) seenHits.clear();
        return start(a);
      }
      if (a.kind === cur.kind) {
        cur.lastNews = t;
        if (a.target && a.target !== cur.target) {
          cur.target = a.target;
          host.props?.work(a.target, a.lines); // the next folder / page flies in
          if (simple()) aiBegin(a); // the next file / command: she starts typing that
          if (Math.random() < 0.35 && !beat) play('doubleBlink'); // next file: a blink, as if turning to it
          if (t - labelAt > LABEL_MS) setLabel(a);
          else pendingTarget = a.target;
        }
        return;
      }
      const held = t - cur.since;
      if (cur.kind === 'think' || (PRIORITY[a.kind] > PRIORITY[cur.kind] && held > CUT_IN_MS)) return start(a);
      if (held >= HOLD_MS) return start(a);
      cur.lastNews = t;
      const last = queue[queue.length - 1];
      if (last && last.kind === a.kind) last.target = a.target || last.target;
      else queue.push(a);
      if (queue.length > 3) queue.splice(0, queue.length - 3);
    },
    clear,
    /** for the preview page */
    play,
    beats: () => Object.keys(BEATS),
    state: () => state,
    beat: () => beat?.name || null,
    setState,
  };
}
