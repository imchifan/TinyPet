// The pills above G娘 (peek.html): what the AI is doing while the chat box is hidden — at most three, the newest at the
// bottom pushing the older ones up. Text and tone come from the chat window through Rust (`peek_show` → `tp-peek`);
// `peek_hide` clears them (`tp-peek-clear`). Words and colours are shared with the 表情 / 动作 demo.
import { clearPills, pushPill, type Pill, type PillTone } from './agents/pill';
import './pill.css';

const box = document.getElementById('pills') as HTMLDivElement;

if ('__TAURI_INTERNALS__' in window) {
  void import('@tauri-apps/api/event').then(({ listen }) => {
    void listen<{ text: string; tone: PillTone; replace: boolean }>('tp-peek', ({ payload }) => pushPill(box, [payload.text, payload.tone], payload.replace));
    void listen('tp-peek-clear', () => clearPills(box));
  });
} else {
  // browser preview: cycle through the tones
  const demo: Pill[] = [
    ['🧠 Codex · 正在思考', 'think'],
    ['📄 Codex · 正在看 agents/types.ts', 'read'],
    ['💻 Codex · 正在跑 npm test', 'run'],
    ['✏️ Codex · 正在改 chat.ts', 'edit'],
    ['✋ Codex · 等你批准：运行 rm -rf dist', 'ask'],
    ['✅ Codex · 好了', 'done'],
    ['❌ Codex · 1 项测试失败', 'fail'],
  ];
  let i = 0;
  const next = () => pushPill(box, demo[i++ % demo.length]);
  next();
  setInterval(next, 1500);
}
