// A pretend agent for the browser preview (`npm run dev`), so the chat box can be tried without Codex.
import type { AccountInfo, AgentAdapter, AgentEvent, AgentSettings, Attachment, OpenedSession, SessionSummary } from './types';

const now = () => Math.floor(Date.now() / 1000);
const SESSIONS: SessionSummary[] = [
  { id: 'a', title: '整理一份旅行清单', updatedAt: now() - 3600 * 5, cwd: '/Users/me/Documents/Codex/new-chat', origin: 'Codex' },
  { id: 'b', title: '解释一段代码', updatedAt: now() - 86400 * 2, cwd: '/Users/me/demo', origin: 'Codex' },
  { id: 'c', title: '今天天气怎么样', updatedAt: now() - 86400 * 4, cwd: '/Users/me/Library/Application Support/com.tinypet.app/codex-home', origin: '小黑' },
];

export class FakeAdapter implements AgentAdapter {
  readonly name = 'Codex（预览·假回复）';
  private cb: ((e: AgentEvent) => void)[] = [];
  private session: SessionSummary | null = null;
  private timers: number[] = [];
  private emit = (e: AgentEvent) => this.cb.forEach((f) => f(e));
  private later = (ms: number, f: () => void) => this.timers.push(window.setTimeout(f, ms));

  async start() {}
  onEvent(cb: (e: AgentEvent) => void) {
    this.cb.push(cb);
  }
  async options() {
    const efforts = ['low', 'medium', 'high', 'xhigh', 'max'].map((id, i) => ({ id, label: ['低', '中', '高', '超高', '最高'][i] }));
    return {
      models: [
        { id: 'gpt-6-luna', label: 'GPT-6-Luna', efforts, defaultEffort: 'medium' },
        { id: 'gpt-5.6-luna', label: 'GPT-5.6-Luna', efforts, defaultEffort: 'medium' },
      ],
      permissions: [
        { id: 'read-only', label: '只读' },
        { id: 'workspace', label: '默认' },
        { id: 'full', label: '完全访问' },
      ],
    };
  }
  async defaults(): Promise<Partial<AgentSettings>> {
    return { model: 'gpt-6-luna', effort: 'high', permission: 'workspace', cwd: '/Users/me/Library/Application Support/com.tinypet.app/codex-home' };
  }
  async listSessions(search?: string) {
    return SESSIONS.filter((s) => !search || s.title.includes(search));
  }
  async openSession(id: string): Promise<OpenedSession> {
    this.session = SESSIONS.find((s) => s.id === id)!;
    this.emit({ type: 'session', session: this.session });
    return {
      session: this.session,
      messages: [
        { role: 'user', text: '帮我看看这个', files: ['/Users/me/Downloads/report.pdf'] },
        { role: 'agent', text: '我先读一下文件。', commentary: true },
        { role: 'agent', text: '看完了：这份报告主要讲三件事……\n[mood:idle]' },
      ],
      settings: { model: 'gpt-5.6-luna', effort: 'medium', permission: 'read-only' },
      writable: id !== 'b',
      note: id === 'b' ? '这个会话正在 Codex 里运行，只能看' : undefined,
    };
  }
  newSession() {
    this.session = null;
    this.emit({ type: 'session', session: null });
  }
  currentSession() {
    return this.session;
  }
  async archiveSession() {}
  async send(text: string, files: Attachment[]) {
    if (!this.session) {
      this.session = { id: 'new', title: text.slice(0, 20), updatedAt: now(), cwd: '/tmp', origin: '小黑' };
      this.emit({ type: 'session', session: this.session });
    }
    const reply = `（预览）收到${files.length ? ` ${files.length} 个文件和` : ''}「${text}」。真正的回答要在桌宠里用 Codex 才有。\n[mood:shy]`;
    this.later(400, () => this.emit({ type: 'status', text: '在想…' }));
    this.later(900, () => this.emit({ type: 'message', itemId: 'c1', text: '我先看一眼。', commentary: true }));
    const root = '/Users/me/Documents/Codex/work/TinyPet/src/agents';
    this.later(1000, () => this.emit({ type: 'activity', activity: { kind: 'list', target: 'src/agents', path: root, lines: ['codex.ts', 'fake.ts', 'types.ts'] } }));
    this.later(1150, () =>
      this.emit({
        type: 'activity',
        activity: {
          kind: 'read',
          target: 'agents/types.ts',
          path: root + '/types.ts',
          lines: ["// What 小黑's chat box needs from an AI agent. Each agent (Codex today; Claude and others later)", '// implements AgentAdapter on top of its own protocol; chat.ts only ever sees these types.', '', 'export interface Choice {', '  id: string;', '  label: string;'],
        },
      }),
    );
    if (/权限|删|改/.test(text))
      this.later(1200, () =>
        this.emit({
          type: 'approval',
          request: { id: 'r1', title: '要执行命令', detail: 'rm -rf ./build', choices: [{ id: 'accept', label: '允许' }, { id: 'acceptForSession', label: '这次会话都允许' }, { id: 'decline', label: '拒绝' }] },
        }),
      );
    [...reply].forEach((ch, i) => this.later(1500 + i * 25, () => this.emit({ type: 'delta', itemId: 'm1', text: ch })));
    this.later(1600 + reply.length * 25, () => {
      this.emit({ type: 'message', itemId: 'm1', text: reply, commentary: false });
      this.emit({ type: 'turnDone' });
    });
  }
  async interrupt() {
    this.timers.forEach(clearTimeout);
    this.emit({ type: 'turnDone', interrupted: true });
  }
  answer() {}
  async account(): Promise<AccountInfo> {
    return { signedIn: true, label: 'me@example.com', detail: 'free 套餐' };
  }
  async signIn() {}
  async signOut() {}
}
