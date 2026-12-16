//! Agent bridge: runs a local AI agent's own protocol server as a child process and pipes its
//! JSON lines to / from the pet window. The protocol itself (sessions, turns, approvals…) is
//! spoken by the frontend adapter in `src/agents/`; this side only knows how to find and start
//! each agent, so the webview can never launch an arbitrary program.
//!
//! * `agent_start(kind)`  — (re)start the agent; only `"codex"` exists today (`codex app-server`)
//! * `agent_send(line)`   — write one JSON line to its stdin
//! * `agent_stop()`
//! * event `tp-agent`     — `{ kind: "line", line }` for every stdout line,
//!                          `{ kind: "exit", code, stderr }` when the process ends

use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Default)]
pub struct Agent {
    inner: Mutex<Option<Running>>,
}

struct Running {
    kind: String,
    child: Child,
    stdin: ChildStdin,
    /// bumped on every start so an old reader thread can't report the new process as exited
    run_id: u64,
}

static RUN_ID: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

impl Agent {
    pub fn stop(&self) {
        if let Some(mut r) = self.inner.lock().unwrap().take() {
            let _ = r.child.kill();
            let _ = r.child.wait();
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum Event {
    Line { line: String },
    Exit { code: Option<i32>, stderr: String },
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Started {
    kind: String,
    bin: String,
    /// default working folder for new conversations started from 小黑
    home_dir: String,
}

/// the codex binary (for the quick menu's quota check)
pub fn codex_bin() -> Option<PathBuf> {
    find_codex()
}

/// for trying how everything looks on a Mac without ChatGPT: TINYPET_CODEX=none
fn none_here() -> bool {
    std::env::var_os("TINYPET_CODEX").is_some_and(|v| v == "none")
}
/// the ChatGPT desktop app with Codex in it, wherever it lies
pub fn codex_app() -> Option<PathBuf> {
    #[cfg(target_os = "macos")]
    {
        extern "C" {
            fn tp_app_path(bid: *const std::os::raw::c_char, out: *mut std::os::raw::c_char, len: usize) -> i32;
        }
        let mut b = [0 as std::os::raw::c_char; 2048];
        if !none_here() && unsafe { tp_app_path(c"com.openai.codex".as_ptr(), b.as_mut_ptr(), b.len()) } == 1 {
            return Some(PathBuf::from(unsafe { std::ffi::CStr::from_ptr(b.as_ptr()) }.to_string_lossy().into_owned())).filter(|p| p.is_dir());
        }
    }
    None
}

/// GUI apps on macOS start with a bare PATH, so look in the usual places ourselves.
fn find_codex() -> Option<PathBuf> {
    if none_here() {
        return None;
    }
    if let Some(p) = std::env::var_os("TINYPET_CODEX").map(PathBuf::from).filter(|p| p.is_file()) {
        return Some(p);
    }
    let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
    let fixed = [
        PathBuf::from("/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex"),
        PathBuf::from("/Applications/Codex.app/Contents/Resources/codex-cli/bin/codex"),
        home.join("Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex"),
        PathBuf::from("/opt/homebrew/bin/codex"),
        PathBuf::from("/usr/local/bin/codex"),
        home.join(".local/bin/codex"),
        home.join(".npm-global/bin/codex"),
        home.join(".volta/bin/codex"),
        home.join(".bun/bin/codex"),
    ];
    let in_app = codex_app().into_iter().flat_map(|a| ["codex-cli/bin/codex", "codex"].map(|p| a.join("Contents/Resources").join(p)));
    let on_path = std::env::var_os("PATH")
        .map(|p| std::env::split_paths(&p).map(|d| d.join("codex")).collect::<Vec<_>>())
        .unwrap_or_default();
    in_app.chain(fixed).chain(on_path).find(|p| p.is_file())
}

pub fn shell_path() -> String {
    let extra = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin";
    match std::env::var("PATH") {
        Ok(p) if !p.is_empty() => format!("{p}:{extra}"),
        _ => extra.into(),
    }
}

#[tauri::command]
pub fn agent_start(app: AppHandle, window: tauri::WebviewWindow, agent: State<'_, Arc<Agent>>, kind: String) -> Result<Started, String> {
    // events go back to whichever window runs the chat (the chat box window)
    let target = window.label().to_owned();
    let (bin, args): (PathBuf, &[&str]) = match kind.as_str() {
        "codex" => (
            find_codex().ok_or("没找到 Codex。请先安装 ChatGPT 桌面版（自带 Codex），或者装好 codex 命令行。")?,
            &["app-server"],
        ),
        other => return Err(format!("还不支持 {other}")),
    };
    let home_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("TinyPet"))
        .join("codex-home");
    let _ = std::fs::create_dir_all(&home_dir);

    agent.stop();
    let mut child = Command::new(&bin)
        .args(args)
        .current_dir(&home_dir)
        .env("PATH", shell_path())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("启动 {kind} 失败：{e}"))?;
    let stdin = child.stdin.take().ok_or("no stdin")?;
    let stdout = child.stdout.take().ok_or("no stdout")?;
    let stderr = child.stderr.take().ok_or("no stderr")?;
    let run_id = RUN_ID.fetch_add(1, std::sync::atomic::Ordering::SeqCst) + 1;

    // keep the last lines of stderr to explain a crash
    let tail = Arc::new(Mutex::new(VecDeque::<String>::new()));
    {
        let tail = tail.clone();
        thread::spawn(move || {
            for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                let mut t = tail.lock().unwrap();
                t.push_back(line);
                if t.len() > 12 {
                    t.pop_front();
                }
            }
        });
    }
    {
        let app = app.clone();
        let agent = Arc::clone(&agent);
        thread::Builder::new()
            .name(format!("tinypet-{kind}"))
            .spawn(move || {
                for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                    let _ = app.emit_to(target.as_str(), "tp-agent", Event::Line { line });
                }
                // stdout closed: the process is gone (or going)
                let mut slot = agent.inner.lock().unwrap();
                let mine = slot.as_ref().is_some_and(|r| r.run_id == run_id);
                let code = if mine { slot.take().and_then(|mut r| r.child.wait().ok()).and_then(|s| s.code()) } else { None };
                drop(slot);
                if mine {
                    let stderr = tail.lock().unwrap().iter().cloned().collect::<Vec<_>>().join("\n");
                    let _ = app.emit_to(target.as_str(), "tp-agent", Event::Exit { code, stderr });
                }
            })
            .map_err(|e| e.to_string())?;
    }
    *agent.inner.lock().unwrap() = Some(Running { kind: kind.clone(), child, stdin, run_id });
    Ok(Started { kind, bin: bin.display().to_string(), home_dir: home_dir.display().to_string() })
}

#[tauri::command]
pub fn agent_send(agent: State<'_, Arc<Agent>>, line: String) -> Result<(), String> {
    let mut slot = agent.inner.lock().unwrap();
    let r = slot.as_mut().ok_or("agent 没在运行")?;
    let mut buf = line.replace('\n', " "); // one message per line, always
    buf.push('\n');
    r.stdin.write_all(buf.as_bytes()).and_then(|_| r.stdin.flush()).map_err(|e| format!("{} 断开了：{e}", r.kind))
}

#[tauri::command]
pub fn agent_stop(agent: State<'_, Arc<Agent>>) {
    agent.stop();
}

/// Opens a sign-in page in the default browser. Only https links, so the webview can't use this to run things.
#[tauri::command]
pub fn open_external(url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("只能打开 https 链接".into());
    }
    #[cfg(target_os = "macos")]
    let r = Command::new("open").arg(&url).status();
    #[cfg(target_os = "windows")]
    let r = Command::new("explorer").arg(&url).status();
    #[cfg(all(unix, not(target_os = "macos")))]
    let r = Command::new("xdg-open").arg(&url).status();
    r.map(|_| ()).map_err(|e| e.to_string())
}
