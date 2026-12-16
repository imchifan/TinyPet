// Dev-only motion preview (life.html): 小黑 with her full inner life, plus buttons to drive it.
import { createXiaohei } from './pet/xiaohei.js';
import { createMind } from './pet/mind';
import { createProps } from './pet/props';
import type { Activity } from './agents/types';
import { STATE_NAMES as NAMES, BEAT_NAMES, SAMPLE_ACT as ACT } from './pet/names';

const canvas = document.getElementById('pet') as HTMLCanvasElement;
const pet = createXiaohei(canvas);
pet.start();
addEventListener('resize', () => pet.resize());
const props = createProps(document.getElementById('fx') as HTMLCanvasElement, pet, canvas);
const mind = createMind({ pet, props, label: document.getElementById('act')!, baseMode: () => 'idle', basePose: () => 'auto' });
Object.assign(window, { __mind: mind, __pet: pet });

canvas.addEventListener('pointermove', (e) => mind.cursor(e.offsetX, e.offsetY));
// type along: keys stay lit while held, like on the real pet
const label = (k: string) => (k === 'Enter' ? '↵' : k === 'Shift' ? '⇧' : k === ' ' ? ' ' : k.length === 1 ? k.toUpperCase() : null);
addEventListener('keydown', (e) => !e.repeat && !e.metaKey && mind.key(label(e.key)));
addEventListener('keyup', (e) => mind.keyUp(label(e.key)));
canvas.addEventListener('pointerdown', (e) => {
  mind.clicked(e.offsetX, e.offsetY);
});

const stateBox = document.getElementById('states')!;

for (const s of ['idle', 'doze', ...Object.keys(ACT)]) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = NAMES[s] || s;
  b.dataset.state = s;
  b.addEventListener('click', () => {
    stopDemo();
    if (s === 'idle') mind.clear();
    else if (s === 'doze') {
      mind.clear();
      mind.setState('doze');
    } else mind.push(ACT[s]);
  });
  stateBox.append(b);
}
const beatBox = document.getElementById('beats')!;
for (const n of mind.beats()) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = BEAT_NAMES[n] || n;
  b.title = n;
  b.addEventListener('click', () => mind.play(n));
  beatBox.append(b);
}

// a replay of a real Codex turn (the steps it took when asked to look into this project)
let timers: number[] = [];
function stopDemo() {
  timers.forEach(clearTimeout);
  timers = [];
}
// desk angles: keyboard straight / angled / angled the other way (mouse always under her right hand)
{
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:6px;margin:8px 0';
  ['键盘·正放', '键盘·斜放', '键盘·反斜'].forEach((n, i) => {
    const b = document.createElement('button');
    b.textContent = n;
    b.addEventListener('click', () => pet.setDeskLayout(i));
    row.appendChild(b);
  });
  document.getElementById('demo')!.after(row);
}
document.getElementById('demo')!.addEventListener('click', () => {
  stopDemo();
  const steps: [number, Activity][] = [
    [0, { kind: 'think' }],
    [2600, { kind: 'list', target: 'TinyPet/src' }],
    [3000, { kind: 'list', target: 'src/agents', lines: ['codex.ts', 'fake.ts', 'types.ts'] }],
    [4200, { kind: 'read', target: 'agents/types.ts' }],
    [4700, { kind: 'read', target: 'agents/types.ts', lines: ['export interface Choice {'] }],
    [6000, { kind: 'read', target: 'agents/codex.ts' }],
    [7600, { kind: 'search', target: '"splitMood"' }],
    [8300, { kind: 'search', target: '"splitMood"', lines: ['types.ts:118  export function splitMood'] }],
    [10500, { kind: 'think' }],
    [13500, { kind: 'edit', target: 'chat.ts' }],
    [17000, { kind: 'run', target: 'npx tsc --noEmit' }],
    [20000, { kind: 'ask' }],
    [23500, { kind: 'run', target: 'npm test' }],
    [26500, { kind: 'done' }],
  ];
  for (const [at, a] of steps) timers.push(window.setTimeout(() => mind.push(a), at));
});

const stateEl = document.getElementById('state')!;
const beatEl = document.getElementById('beat')!;
setInterval(() => {
  const s = mind.state();
  stateEl.textContent = NAMES[s] || s;
  beatEl.textContent = BEAT_NAMES[mind.beat() || ''] || mind.beat() || '—';
  for (const b of stateBox.querySelectorAll('button')) b.classList.toggle('on', b.dataset.state === s);
}, 150);
