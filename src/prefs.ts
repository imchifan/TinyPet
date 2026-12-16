// 小黑's adjustable parameters (the 设置 window). Stored in localStorage, which all TinyPet windows
// share, so a change in the settings window reaches the pet and chat windows through `storage` events.

import { VALID } from './shortcuts';

export interface Prefs {
  /** global shortcuts, 'Alt+Shift+KeyK'; '' = none (user: 改成用户可以自定义，而不是只能干看着) */
  keyPhone: string;
  keyHide: string;

  /** which AI agent the chat box talks to; only Codex exists today */
  agent: 'codex';
  /** hide the chat box after this many idle seconds (0 = never) */
  autoHideSec: number;
  /** pop the chat box up when an answer or approval request arrives while it is hidden */
  popOnReply: boolean;
  /** chat box size in points */
  chatW: number;
  chatH: number;
  /** how long a mood from a reply stays on her face */
  moodSec: number;
  /** give the agent 小黑's persona in sessions she starts. Off by default: 小黑 adapts to the agent,
   *  not the other way round — extra instructions would change how the agent thinks and answers. */
  usePersona: boolean;
  /** persona text when usePersona is on; empty = built-in */
  persona: string;
  /** she acts out what the agent is doing (reading files, searching, typing…). Old name kept for saved settings. */
  typeWhileThinking: boolean;
  /** a small tag above her head: what she is reading / searching / running */
  activityLabel: boolean;
  /** cover her eyes while you type a password anywhere */
  privacyGuard: boolean;
  /** glance at your cursor now and then while she works */
  glances: boolean;
  /** cheeks warm up when you type fast */
  typingBlush: boolean;
  /** tap the keys at the right edge of her keyboard with her tail */
  /** the faster you type the happier she gets (three levels) */
  typingJoy: boolean;
  /** you slam your hand on the keyboard (five keys at once): she smashes hers */
  smash: boolean;
  /** ⌘C and ⌘V have a little act of their own */
  combos: boolean;
  /** gone by herself while a game is played, until she is called back (user) */
  autoQuiet: boolean;
  /** the diary writes itself (counts and times only) */
  diary: boolean;
  /** nothing from you for 30 s: she nods off; for 90 s: she sleeps */
  sleepy: boolean;
  tailTaps: boolean;
  /** random idle gestures (looking around, stretching, dozing…); off for now while the gaze is tuned */
  idleBeats: boolean;
  /** a line around her whole silhouette, −100…100 (user, 2026-12-14): 0 = none, + dark lilac, − white (sticker look);
   *  the size of the number is the width (100 = 5 px) */
  outline: number;
  /** the help panel keeps the last texts you copied (concealed / password-manager items never) */
  clipHistory: boolean;
  /** she says so when the battery runs low */
  batteryWarn: boolean;
  /** an iPhone on the charging cable shows its screen in the big phone by itself (user); off = only when its row is clicked */
  iphoneMirror: boolean;
  /** over the phone her paw follows the mouse as its pointer; off = it only comes to press what you click (user) */
  pawFollow: boolean;
  /** the panel estimates when everybody's Codex limits are reset next (asks codex-reset.com) */
  resetForecast: boolean;
  /** keyboard model on her desk (user: like KuroCat, boards with more and fewer keys) */
  keyboard: KeyboardId;
  /** which way the keyboard and mouse face: toward her (mirrored) or toward you (user) */
  kbFacing: 'her' | 'user';
  /** at most so many pictures of her a second (user); she takes fewer by herself while little moves */
  fps: '30' | '45' | '60';
  /** which of her hands holds the small phone while the other works it (user) */
  phoneHold: 'right' | 'left';
}

export type KeyboardId = 'toy' | '40' | '60' | '65' | '87' | '108';
/** (only the number of keys, user: 只给键盘数目就行; 40 %, the classic little one, 60 %, 65 % with arrows, no numpad, full size) */
export const KEYBOARDS: [KeyboardId, string][] = [
  ['40', '42 键'],
  ['toy', '49 键'],
  ['60', '61 键'],
  ['65', '68 键'],
  ['87', '87 键'],
  ['108', '108 键'],
];

/** width in CSS px and colour for the renderer's setOutline */
export const outlineOf = (v: number): [number, string] => [(Math.abs(v) / 100) * 5, v < 0 ? '#ffffff' : '#3d3560'];

export const DEFAULT_PREFS: Prefs = {
  keyPhone: 'Shift+Click', // (user: 只有按住 ⇧ 点她、单击才会打开手机)
  keyHide: 'Shift+RClick', // (user: 把⇧ +右键改成自动安静和回来)
  agent: 'codex',
  autoHideSec: 60,
  popOnReply: true,
  chatW: 340,
  chatH: 400,
  moodSec: 6,
  usePersona: false,
  persona: '',
  typeWhileThinking: true,
  activityLabel: true,
  privacyGuard: true,
  glances: true,
  typingBlush: true,
  typingJoy: true,
  smash: true,
  combos: true,
  sleepy: true,
  autoQuiet: true,
  diary: true,
  tailTaps: true,
  idleBeats: false,
  outline: 0,
  clipHistory: true,
  batteryWarn: true,
  resetForecast: true,
  pawFollow: true,
  iphoneMirror: true,
  keyboard: '60', // 61 keys, turned toward you (user, 2026-12-16)
  kbFacing: 'user',
  fps: '60',
  phoneHold: 'right',
};

export const PREFS_KEY = 'tinypet-prefs';

const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

// The default keyboard used to be the one with 49 keys turned toward her, and every save writes all settings: whoever still has exactly that never chose it. Once only,
// so that it stays when it is picked from now on
try {
  if (!localStorage.getItem('tinypet-kb-61')) {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (raw && raw.keyboard === 'toy' && raw.kbFacing !== 'user') localStorage.setItem(PREFS_KEY, JSON.stringify({ ...raw, keyboard: DEFAULT_PREFS.keyboard, kbFacing: DEFAULT_PREFS.kbFacing }));
    localStorage.setItem('tinypet-kb-61', '1');
  }
} catch {
  /* storage blocked */
}

export function loadPrefs(): Prefs {
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {};
  } catch {
    /* corrupted: defaults */
  }
  const d = DEFAULT_PREFS;
  return {
    agent: 'codex',
    keyPhone: VALID(raw.keyPhone) ? raw.keyPhone : d.keyPhone,
    keyHide: VALID(raw.keyHide) ? raw.keyHide : d.keyHide,
    autoHideSec: clamp(raw.autoHideSec, 0, 3600, d.autoHideSec),
    popOnReply: typeof raw.popOnReply === 'boolean' ? raw.popOnReply : d.popOnReply,
    chatW: clamp(raw.chatW, 280, 640, d.chatW),
    chatH: clamp(raw.chatH, 260, 800, d.chatH),
    moodSec: clamp(raw.moodSec, 0, 60, d.moodSec),
    usePersona: typeof raw.usePersona === 'boolean' ? raw.usePersona : d.usePersona,
    persona: typeof raw.persona === 'string' ? raw.persona : d.persona,
    typeWhileThinking: typeof raw.typeWhileThinking === 'boolean' ? raw.typeWhileThinking : d.typeWhileThinking,
    activityLabel: typeof raw.activityLabel === 'boolean' ? raw.activityLabel : d.activityLabel,
    privacyGuard: typeof raw.privacyGuard === 'boolean' ? raw.privacyGuard : d.privacyGuard,
    glances: typeof raw.glances === 'boolean' ? raw.glances : d.glances,
    typingBlush: typeof raw.typingBlush === 'boolean' ? raw.typingBlush : d.typingBlush,
    diary: typeof raw.diary === 'boolean' ? raw.diary : d.diary,
    autoQuiet: typeof raw.autoQuiet === 'boolean' ? raw.autoQuiet : d.autoQuiet,
    sleepy: typeof raw.sleepy === 'boolean' ? raw.sleepy : d.sleepy,
    typingJoy: typeof raw.typingJoy === 'boolean' ? raw.typingJoy : d.typingJoy,
    smash: typeof raw.smash === 'boolean' ? raw.smash : d.smash,
    combos: typeof raw.combos === 'boolean' ? raw.combos : d.combos,
    tailTaps: typeof raw.tailTaps === 'boolean' ? raw.tailTaps : d.tailTaps,
    idleBeats: typeof raw.idleBeats === 'boolean' ? raw.idleBeats : d.idleBeats,
    outline: Math.round(clamp(raw.outline, -100, 100, d.outline)),
    clipHistory: typeof raw.clipHistory === 'boolean' ? raw.clipHistory : d.clipHistory,
    batteryWarn: typeof raw.batteryWarn === 'boolean' ? raw.batteryWarn : d.batteryWarn,
    iphoneMirror: typeof raw.iphoneMirror === 'boolean' ? raw.iphoneMirror : d.iphoneMirror,
    pawFollow: typeof raw.pawFollow === 'boolean' ? raw.pawFollow : d.pawFollow,
    resetForecast: typeof raw.resetForecast === 'boolean' ? raw.resetForecast : d.resetForecast,
    kbFacing: raw.kbFacing === 'user' || raw.kbFacing === 'her' ? raw.kbFacing : d.kbFacing,
    fps: raw.fps === '30' || raw.fps === '45' ? raw.fps : '60',
    phoneHold: raw.phoneHold === 'left' ? 'left' : 'right',
    keyboard: KEYBOARDS.some(([id]) => id === raw.keyboard) ? (raw.keyboard as KeyboardId) : d.keyboard,
  };
}

export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* storage blocked */
  }
}

/** calls back with fresh prefs whenever another window changes them */
export function watchPrefs(cb: (p: Prefs) => void) {
  addEventListener('storage', (e) => {
    if (e.key === PREFS_KEY) cb(loadPrefs());
  });
}
