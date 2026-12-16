// Entry for the chat box window (chat.html). Rust keeps this window glued above 小黑; here we wire
// the chat UI to the agent (Codex), to 小黑 in the pet window, and to the settings.
import { createChat, type ChatHost, type PetAction } from './chat';
import { CodexAdapter } from './agents/codex';
import { FakeAdapter } from './agents/fake';
import { attachmentOf, PERSONA, type Attachment } from './agents/types';
import { loadPrefs, watchPrefs, type Prefs } from './prefs';
import { inTauri } from './settings';

let prefs: Prefs = loadPrefs();
/** extra instructions for the agent — none unless the user turned the persona on */
const persona = () => (prefs.usePersona ? prefs.persona.trim() || PERSONA : '');

if (inTauri()) void bootTauri();
else bootBrowser();

/** `npm run dev` in a browser tab: a pretend agent, so the box can be tried without Codex */
function bootBrowser() {
  document.body.classList.add('browser');
  watchPrefs((p) => (prefs = p));
  const panel = document.getElementById('chat')!;
  const host: ChatHost = {
    show: async () => void (panel.hidden = false),
    hide: async () => void (panel.hidden = true),
    isVisible: () => !panel.hidden,
    pet: (a) => console.debug('pet', a),
    prefs: () => prefs,
    pickFiles: async () => ['/Users/me/Downloads/report.pdf'],
    pickFolder: async () => '/Users/me/Projects/demo',
    prepareFiles: async (paths) => paths.map(attachmentOf),
    openSettings: () => void window.open('menu.html#setup', 'menu'),
    peek: (text) => text && console.debug('peek', text),
  };
  const chat = createChat(new FakeAdapter(), host);
  // ⌥⇧Space brings it back, like on the desktop
  addEventListener('keydown', (e) => {
    if (e.altKey && e.shiftKey && e.code === 'Space') void host.show(true).then(() => chat.shown(true));
  });
}

async function bootTauri() {
  const { invoke } = await import('@tauri-apps/api/core');
  const { listen, emitTo } = await import('@tauri-apps/api/event');
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const { getCurrentWebview } = await import('@tauri-apps/api/webview');
  const { open: pick } = await import('@tauri-apps/plugin-dialog');
  const win = getCurrentWindow();
  let visible = await win.isVisible();

  const agent = new CodexAdapter(
    {
      start: (kind) => invoke('agent_start', { kind }),
      send: (line) => invoke('agent_send', { line }),
      onEvent: (cb) => void listen<Parameters<typeof cb>[0]>('tp-agent', ({ payload }) => cb(payload)),
      openExternal: (url) => invoke('open_external', { url }),
    },
    persona,
  );

  const host: ChatHost = {
    show: async (focus) => {
      await invoke('chat_show', { focus });
      visible = true;
    },
    hide: async () => {
      visible = false;
      await invoke('chat_hide');
    },
    isVisible: () => visible,
    pet: (a: PetAction) => void emitTo('main', 'tp-pet', a),
    prefs: () => prefs,
    pickFiles: async () => {
      const r = await pick({ multiple: true, title: '给G娘的文件' });
      return r ? (Array.isArray(r) ? r : [r]) : [];
    },
    pickFolder: async () => {
      const r = await pick({ directory: true, title: '新对话的工作目录' });
      return typeof r === 'string' ? r : null;
    },
    prepareFiles: (paths) => invoke<Attachment[]>('prepare_files', { paths }),
    openSettings: () => void invoke('open_settings'),
    peek: (text, tone = 'think', replace = false) => void (text ? invoke('peek_show', { text, tone, replace }) : invoke('peek_hide')).catch(() => {}),
  };
  const chat = createChat(agent, host);

  // where the box sits relative to her: above (tail down) or below (tail up)
  await listen<{ below: boolean; tailX: number }>('tp-chat-place', ({ payload }) => {
    document.body.classList.toggle('below', payload.below);
    document.documentElement.style.setProperty('--tail-x', `${Math.round(payload.tailX)}px`);
  });
  await listen<boolean>('tp-chat-shown', ({ payload }) => {
    visible = true;
    chat.shown(payload);
  });
  await listen('tp-chat-hidden', () => {
    visible = false;
    chat.hidden();
  });

  // files dropped on 小黑 arrive through Rust; files dropped on the box come straight here
  const takeFiles = async () => {
    const paths = await invoke<string[]>('chat_take_files');
    if (paths.length) await chat.addFiles(paths);
  };
  await listen('tp-files-pending', () => void takeFiles());
  // the quick menu's 'ask about the clipboard'
  await listen<string | { text: string; send?: boolean }>('tp-chat-draft', ({ payload }) =>
    typeof payload === 'string' ? chat.draft(payload) : chat.draft(payload.text, !!payload.send),
  );
  await getCurrentWebview().onDragDropEvent(({ payload }) => {
    document.body.classList.toggle('dropping', payload.type === 'enter' || payload.type === 'over');
    if (payload.type === 'drop' && payload.paths.length) void chat.addFiles(payload.paths);
  });

  const applySize = () => invoke('chat_resize', { width: prefs.chatW, height: prefs.chatH }).catch(() => {});
  watchPrefs((p) => {
    const resized = p.chatW !== prefs.chatW || p.chatH !== prefs.chatH;
    prefs = p;
    if (resized) void applySize();
  });

  await applySize();
  await invoke('chat_place');
  await takeFiles();
  if (visible) chat.shown(true);
}
