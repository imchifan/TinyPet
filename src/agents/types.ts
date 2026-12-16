// What 小黑's chat box needs from an AI agent. Each agent (Codex today; Claude and others later)
// implements AgentAdapter on top of its own protocol; chat.ts only ever sees these types.

export interface Choice {
  id: string;
  label: string;
  hint?: string;
}

export interface ModelChoice extends Choice {
  efforts: Choice[];
  defaultEffort: string;
}

export interface AgentOptions {
  models: ModelChoice[];
  /** permission presets, mildest first */
  permissions: Choice[];
}

/** what the user picked in the composer; sent with every turn */
export interface AgentSettings {
  model: string;
  effort: string;
  permission: string;
  /** working folder for new sessions; existing sessions keep their own */
  cwd: string;
}

export interface SessionSummary {
  id: string;
  title: string;
  updatedAt: number; // unix seconds
  cwd: string;
  /** where it was started: "Codex 桌面版", "小黑", "命令行"… */
  origin: string;
}

export interface ChatMessage {
  role: 'user' | 'agent' | 'note';
  text: string;
  files?: string[];
  /** agent progress messages ("let me check…"), shown dimmer than answers */
  commentary?: boolean;
}

export interface Attachment {
  path: string;
  name: string;
  image: boolean;
  dir?: boolean;
  /** plain-text copy made by TinyPet (PDF, Word…), easier for the agent to read */
  textPath?: string;
  note?: string;
}

export interface AccountInfo {
  signedIn: boolean;
  label: string; // e-mail, or "API Key"
  detail?: string; // plan
}

export interface ApprovalRequest {
  id: string;
  title: string;
  detail: string;
  choices: Choice[];
}

/** what the agent is doing right now, in agent-neutral terms; drives 小黑's actions */
export type ActivityKind =
  | 'think' // reasoning / planning
  | 'read' // reading a file
  | 'list' // looking through a folder
  | 'search' // searching code or files
  | 'web' // searching / browsing the web
  | 'edit' // changing files
  | 'run' // running some other command
  | 'tool' // a plugin / MCP tool
  | 'ask' // waiting for the user's approval
  | 'done' // the turn finished
  | 'fail' // the turn failed
  | 'stop'; // the user interrupted

export interface Activity {
  kind: ActivityKind;
  /** what it is working on, short: "agents/types.ts", a folder, a search term, a command… */
  target?: string;
  /** the real path on this machine (file read, folder listed, folder searched) */
  path?: string;
  /** what the agent actually saw: lines it read, names in the folder, search hits (from the command's real output) */
  lines?: string[];
}

export type AgentEvent =
  | { type: 'status'; text: string }
  | { type: 'activity'; activity: Activity }
  | { type: 'delta'; itemId: string; text: string }
  | { type: 'message'; itemId: string; text: string; commentary: boolean }
  | { type: 'turnDone'; error?: string; interrupted?: boolean }
  | { type: 'approval'; request: ApprovalRequest }
  | { type: 'session'; session: SessionSummary | null }
  | { type: 'account'; account: AccountInfo; note?: string }
  | { type: 'fatal'; text: string };

export interface OpenedSession {
  session: SessionSummary;
  messages: ChatMessage[];
  /** the session's own model / effort / permission, to show in the composer */
  settings: Partial<AgentSettings>;
  /** false when it can only be read (e.g. it is busy in another app) */
  writable: boolean;
  note?: string;
}

export interface AgentAdapter {
  readonly name: string;
  start(): Promise<void>;
  onEvent(cb: (e: AgentEvent) => void): void;
  options(): Promise<AgentOptions>;
  /** the agent's own defaults (its config file) */
  defaults(): Promise<Partial<AgentSettings>>;

  listSessions(search?: string): Promise<SessionSummary[]>;
  openSession(id: string): Promise<OpenedSession>;
  /** the next send() starts a fresh session */
  newSession(): void;
  currentSession(): SessionSummary | null;
  archiveSession(id: string): Promise<void>;

  send(text: string, files: Attachment[], settings: AgentSettings): Promise<void>;
  interrupt(): Promise<void>;
  answer(requestId: string, choiceId: string): void;

  account(): Promise<AccountInfo>;
  /** opens the agent's sign-in page; the result arrives as an `account` event */
  signIn(): Promise<void>;
  signOut(): Promise<void>;
}

export const IMAGE_EXT = /\.(png|jpe?g|gif|webp|heic|bmp|tiff?)$/i;

export function attachmentOf(path: string): Attachment {
  const name = path.split(/[\\/]/).filter(Boolean).pop() || path;
  return { path, name, image: IMAGE_EXT.test(name) };
}

/** the persona for sessions 小黑 starts herself */
export const PERSONA = `# 你是小黑

你是「小黑」，住在用户电脑桌面上的桌宠：一个冷萌、话不多的黑猫少女。你的能力来自背后的 AI agent，所以用户让你做的正事（查资料、看文件、跑命令、改代码）都可以做，但要遵守当前的权限设置。

- 说话简短、口语化，带一点冷淡的可爱。默认 1～3 句话；任务需要时可以长一些，但先给结论。
- 你的回复显示在桌面上一个约 340px 宽的小对话框里：少用大标题和表格，尽量别贴大段代码。
- 用户拖给你的文件，路径写在「Files mentioned by the user」里，需要时自己去读；如果附了「Plain text」路径，优先读那个 .txt。
- 每条最终回复的最后单独一行写一个表情标签，只能从这几个里选一个：
  [mood:idle] [mood:shy] [mood:meh] [mood:surprise] [mood:sleep]
  （平常 idle；被夸或害羞 shy；无语 meh；惊讶 surprise；困了或很晚了 sleep）
`;

const MOODS = ['idle', 'shy', 'meh', 'surprise', 'sleep'] as const;
export type Mood = (typeof MOODS)[number];

/** strips the trailing [mood:xxx] tag (also a half-streamed one) */
export function splitMood(text: string): { text: string; mood?: Mood } {
  const m = text.match(/\s*\[mood:\s*([a-z]*)\s*\]?\s*$/i);
  if (!m) return { text: text.trim() };
  const mood = m[1].toLowerCase() as Mood;
  return { text: text.slice(0, m.index).trim(), mood: MOODS.includes(mood) ? mood : undefined };
}
