//! The quick menu's helpers (a light click on G娘 opens it, see `windows::menu_*`):
//!
//! * `codex_here()`     — is there Codex on this Mac at all
//! * `codex_quota()`    — the Codex account's usage limits (5-hour and weekly windows), read from a short-lived
//!                        `codex app-server` (`account/rateLimits/read`), independent of the chat box's own session
//! * `codex_forecast()` — when everybody's limits might be reset next (codex-reset.com)
//! * `open_codex_app()` — brings up the Codex desktop app (it lives inside ChatGPT.app), else Codex on the web
//! * `codex_files()`    — hands files to the Codex app: it starts a new task with them attached
//! * `clipboard_text()` — the text on the clipboard, to ask G娘 about it

use std::io::{BufRead, BufReader, Write};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::time::Duration;

use serde_json::{json, Value};

use crate::agent::{codex_bin, shell_path};

/// Starts `codex app-server`, initializes it, asks for one thing and returns the response's `result`.
fn ask_codex(method: &str) -> Result<Value, String> {
    let bin = codex_bin().ok_or("没找到 Codex")?;
    let mut child = Command::new(bin)
        .arg("app-server")
        .env("PATH", shell_path())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("启动 Codex 失败：{e}"))?;
    let mut stdin = child.stdin.take().ok_or("no stdin")?;
    let stdout = child.stdout.take().ok_or("no stdout")?;
    let (tx, rx) = mpsc::channel::<Result<Value, String>>();
    std::thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            let Ok(v) = serde_json::from_str::<Value>(&line) else { continue };
            if v.get("id") == Some(&json!(2)) {
                let r = match (v.get("result"), v.get("error")) {
                    (Some(r), _) => Ok(r.clone()),
                    (_, Some(e)) => Err(e.get("message").and_then(Value::as_str).unwrap_or("读取失败").to_owned()),
                    _ => Err("读取失败".to_owned()),
                };
                let _ = tx.send(r);
                return;
            }
        }
    });
    let send = |stdin: &mut std::process::ChildStdin, v: Value| -> Result<(), String> {
        let mut s = v.to_string();
        s.push('\n');
        stdin.write_all(s.as_bytes()).and_then(|_| stdin.flush()).map_err(|e| e.to_string())
    };
    let r = (|| {
        send(&mut stdin, json!({ "id": 1, "method": "initialize", "params": {
            "clientInfo": { "name": "tinypet", "title": "TinyPet", "version": "0.1.0" },
            "capabilities": { "experimentalApi": true, "requestAttestation": false } } }))?;
        send(&mut stdin, json!({ "method": "initialized" }))?;
        send(&mut stdin, json!({ "id": 2, "method": method, "params": {} }))?;
        rx.recv_timeout(Duration::from_secs(12)).map_err(|_| "Codex 没有回应".to_owned())?
    })();
    let _ = child.kill();
    let _ = child.wait();
    r
}

/// What of Codex there is on this Mac: `tool` = its command (quota, tokens, the chat), `app` = the ChatGPT desktop app (files are handed to it). Without them
/// the phone shows nothing about Codex (user, 2026-12-16: 如果本机没有chatGPT app的话，也要去做兼容).
#[tauri::command(async)]
pub fn codex_here() -> Value {
    let tool = codex_bin().is_some();
    crate::tray_chat(tool);
    json!({ "tool": tool, "app": crate::agent::codex_app().is_some() })
}

#[tauri::command]
pub async fn codex_quota() -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(|| ask_codex("account/rateLimits/read")).await.map_err(|e| e.to_string())?
}

/// How many tokens the signed-in account has used, all of its computers together: `{ total, days: [[date, tokens], …] }`. Codex counts its days in UTC. At most
/// every five minutes; only numbers, nothing of the conversations.
#[tauri::command(async)]
pub fn codex_usage() -> Result<Value, String> {
    static LAST: std::sync::Mutex<Option<(std::time::Instant, Value)>> = std::sync::Mutex::new(None);
    let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((t, v)) = last.as_ref() {
        if t.elapsed() < Duration::from_secs(300) {
            return Ok(v.clone());
        }
    }
    let r = ask_codex("account/usage/read")?;
    let days: Vec<Value> = r["dailyUsageBuckets"].as_array().into_iter().flatten().filter_map(|b| Some(json!([b["startDate"].as_str()?, b["tokens"].as_f64()?]))).collect();
    let v = json!({ "total": r["summary"]["lifetimeTokens"].as_f64(), "days": days });
    *last = Some((std::time::Instant::now(), v.clone()));
    Ok(v)
}

/// The odds of the next reset of everybody's Codex limits, from codex-reset.com's public API (no key; its condition is a credit with a
/// link where the data is shown, see src/forecast.ts). A plain GET: nothing about the user or the account is sent. At most every
/// ten minutes; between, and when it can't be reached, the last answer.
#[tauri::command(async)]
pub fn codex_forecast() -> Result<Value, String> {
    static LAST: std::sync::Mutex<Option<(std::time::Instant, Value)>> = std::sync::Mutex::new(None);
    let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((t, v)) = last.as_ref() {
        if t.elapsed() < Duration::from_secs(600) {
            return Ok(v.clone());
        }
    }
    let out = Command::new("curl")
        .args(["-sSf", "--proto", "=https", "--max-time", "8", "--max-filesize", "1000000", "-A", "desktop-pet-widget/1.0 (personal use)"])
        .arg("https://codex-reset.com/api/forecast")
        .output()
        .map_err(|e| e.to_string());
    let got = out.and_then(|o| if o.status.success() { serde_json::from_slice::<Value>(&o.stdout).map_err(|e| e.to_string()) } else { Err("连不上 codex-reset.com".into()) });
    // only the fields its documentation promises to keep
    let odds = |v: &Value, k: &str| v["probabilities"][k].as_f64().filter(|p| (0.0..=100.0).contains(p));
    match got.ok().and_then(|v| Some(json!({ "p24": odds(&v, "rounded_24h")?, "p48": odds(&v, "rounded_48h")?, "last": v["last_reset_at"].as_str(), "official": !v["official_signal"].is_null() }))) {
        Some(v) => {
            *last = Some((std::time::Instant::now(), v.clone()));
            Ok(v)
        }
        None => last.as_ref().map(|(_, v)| v.clone()).ok_or("暂时查不到预测".into()),
    }
}

#[tauri::command]
pub fn open_codex_app() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        for app in ["Codex", "ChatGPT"] {
            if Command::new("open").args(["-a", app]).status().is_ok_and(|s| s.success()) {
                return Ok(());
            }
        }
        Command::new("open").arg("https://chatgpt.com/codex").status().map(|_| ()).map_err(|e| e.to_string())
    }
    #[cfg(not(target_os = "macos"))]
    {
        crate::agent::open_external("https://chatgpt.com/codex".into())
    }
}

/// Hands files to the Codex desktop app by opening them with it: the app itself then starts a new task with the files attached,
/// and nothing is sent until the user writes something there. Web pages are the exception (it only previews those), so with one
/// among the files it gets its own new-task link with the paths as text instead.
#[tauri::command(async)]
pub fn codex_files(paths: Vec<String>) -> Result<(), String> {
    let files: Vec<&String> = paths.iter().filter(|p| std::path::Path::new(p).exists()).collect();
    if files.is_empty() {
        return Err("文件不见了".into());
    }
    #[cfg(target_os = "macos")]
    {
        let page = |p: &str| [".htm", ".html", ".xht", ".xhtml"].iter().any(|e| p.to_lowercase().ends_with(e));
        let mut cmd = Command::new("open");
        cmd.args(["-b", "com.openai.codex"]);
        if files.iter().any(|p| page(p)) {
            let text = files.iter().map(|p| format!("{p}\n")).collect::<String>();
            cmd.arg(format!("codex://threads/new?prompt={}", encode(&text)));
        } else {
            cmd.args(files);
        }
        match cmd.stdout(Stdio::null()).stderr(Stdio::null()).status() {
            Ok(s) if s.success() => Ok(()),
            _ => Err("没找到 Codex 应用".into()),
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        Err("暂不支持".into())
    }
}
#[cfg(target_os = "macos")]
fn encode(s: &str) -> String {
    s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~/".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect()
}

#[tauri::command]
pub fn clipboard_text() -> Result<String, String> {
    #[cfg(target_os = "macos")]
    {
        let out = Command::new("pbpaste").output().map_err(|e| e.to_string())?;
        Ok(String::from_utf8_lossy(&out.stdout).into_owned())
    }
    #[cfg(not(target_os = "macos"))]
    {
        Err("暂不支持".into())
    }
}
