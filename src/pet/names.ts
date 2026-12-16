// Display names shared by the motion preview (life.html) and the 表情 / 动作 window: her states, beats and expressions,
// plus a sample of each kind of AI work to act out.
import type { Activity } from '../agents/types';
import type { Expr } from './xiaohei.js';

export const STATE_NAMES: Record<string, string> = {
  idle: '闲着', doze: '打瞌睡', think: '思考', read: '读文件', list: '翻文件夹', search: '搜索', web: '查资料', edit: '改文件',
  run: '跑命令', tool: '用工具', ask: '等你批准', done: '完成', fail: '出错', stop: '被打断',
};
export const BEAT_NAMES: Record<string, string> = {
  lookAround: '东张西望', curiousTilt: '好奇歪头', stretch: '伸懒腰', yawn: '打哈欠', earFlick: '抖耳朵', tailSwish: '甩尾巴', slowBlink: '慢眨眼(喜欢你)',
  sigh: '叹气', humSway: '哼歌摇头', drumFingers: '手指敲桌', glanceShy: '偷看你', scratchEar: '挠耳朵', ahogeBoing: '呆毛弹一下', peekKeyboard: '看键盘',
  doubleBlink: '眨两下眼', lookOutWindow: '望向远处', noddingOff: '打盹点头', startle: '惊醒', avertUp: '眼睛往上想', avertSide: '看向一边想',
  ponderSwitch: '换边歪头', mutter: '小声嘀咕', closeEyes: '闭眼思考', squintHmm: '眯眼琢磨', checkIn: '瞄你一眼', tapDesk: '指尖点桌', tinyShake: '轻轻摇头',
  nodIdea: '有主意了', turnPage: '翻页', nodAlong: '边看边点头', leanIn: '凑近看', browRaise: '挑眉', glanceAway: '移开视线', quickFlip: '快速翻找',
  found: '找到了！', hop: '蹦一下', peekAround: '左右探头', leanClose: '凑近细看', happyJump: '开心连跳', pauseThink: '停下想想', satisfiedNod: '满意点头', watchBar: '盯进度', yawnSmall: '小哈欠', hopeful: '期待地看你', waveHand: '挥手',
  happy: '开心', wince: '皱眉', shrug: '耸肩', notice: '嗯？', breakFree: '破壳而出',
};
export const SAMPLE_ACT: Record<string, Activity> = {
  think: { kind: 'think' },
  read: { kind: 'read', target: 'agents/types.ts', lines: ['export interface Choice {'] },
  list: { kind: 'list', target: 'TinyPet/src' },
  search: { kind: 'search', target: '"splitMood"', lines: ['types.ts:118  export function splitMood'] },
  web: { kind: 'web', target: 'Tauri child window' },
  edit: { kind: 'edit', target: 'chat.ts' },
  run: { kind: 'run', target: 'npm test' },
  tool: { kind: 'tool', target: 'Gmail' },
  ask: { kind: 'ask' },
  done: { kind: 'done' },
  fail: { kind: 'fail' },
  stop: { kind: 'stop' },
};
/** G娘's expressions from her art */
export const EXPR_NAMES: Record<Expr, string> = { happy: '开心', shy: '害羞', stretch: '伸懒腰', huff: '假装生气', hum: '哼歌' };
