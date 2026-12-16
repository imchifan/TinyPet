//! G娘 as a bridge to the computer (the help panel a light click opens, see `windows::menu_*` and src/menu.ts).
//!
//! Every action here is a fixed, named thing — the webview can never run an arbitrary program:
//! * `app_list()`               — installed apps (name + path), for the command bar
//! * `find_files(q)`            — Spotlight (`mdfind -name`) in the home folder, a few hits
//! * `open_target(target)`      — open an existing file / folder / app, or an http(s) link
//! * `reveal_path(path)`        — show it in Finder
//! * `sys_action(name)`         — full-screen screenshot to the clipboard, a new Terminal window, the Mac's own menu bar items
//! * `file_action(name, paths)` — copy path, reveal, zip, convert / shrink images (new files next to the old)
//! * `notify(title, body)`      — a macOS notification (reminders)
//! * `clip_history()` / `clip_copy(text)` — the last texts you copied (passwords marked concealed are skipped)
//! * `bridge_drop(paths)`       — files dropped on her: the panel opens with actions for them

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

fn home() -> PathBuf {
    std::env::var_os("HOME").map(PathBuf::from).unwrap_or_else(|| PathBuf::from("/"))
}
fn expand(p: &str) -> PathBuf {
    if let Some(rest) = p.strip_prefix("~/") {
        home().join(rest)
    } else if p == "~" {
        home()
    } else {
        PathBuf::from(p)
    }
}
pub(crate) fn run(cmd: &str, args: &[&str]) -> Result<String, String> {
    let out = Command::new(cmd).args(args).stdin(Stdio::null()).output().map_err(|e| format!("{cmd}: {e}"))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_owned();
        return Err(if err.is_empty() { format!("{cmd} 失败") } else { err });
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}
fn osa(script: &str) -> Result<String, String> {
    run("osascript", &["-e", script]).map(|s| s.trim().to_owned())
}

// ---------------------------------------------------------------- status

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Battery {
    percent: u32,
    charging: bool,
    on_ac: bool,
}
pub(crate) fn battery() -> Option<Battery> {
    let s = run("pmset", &["-g", "batt"]).ok()?;
    let line = s.lines().find(|l| l.contains('%'))?;
    let pct = line.split('\t').nth(1).unwrap_or(line).split('%').next()?.trim().rsplit(' ').next()?.parse().ok()?;
    Some(Battery { percent: pct, charging: line.contains("; charging") || line.contains("charged"), on_ac: s.contains("'AC Power'") })
}
// ---------------------------------------------------------------- apps, files, opening

#[derive(Serialize, Clone)]
pub struct Item {
    name: String,
    path: String,
    /// the app's Chinese name (微信 for WeChat, 系统设置 for System Settings), so you can type either
    #[serde(skip_serializing_if = "Option::is_none")]
    alias: Option<String>,
}

/// an app's Chinese display name, from its zh-Hans / zh_CN InfoPlist.strings or InfoPlist.loctable
pub(crate) fn zh_name(app: &Path) -> Option<String> {
    let res = app.join("Contents/Resources");
    let json = |f: &Path| -> Option<serde_json::Value> {
        let out = Command::new("plutil").args(["-convert", "json", "-o", "-"]).arg(f).stderr(Stdio::null()).output().ok()?;
        serde_json::from_slice(&out.stdout).ok()
    };
    let pick = |v: &serde_json::Value| -> Option<String> {
        v.get("CFBundleDisplayName").or_else(|| v.get("CFBundleName")).and_then(|x| x.as_str()).map(str::to_owned)
    };
    for l in ["zh-Hans.lproj", "zh_CN.lproj", "zh-Hans-CN.lproj"] {
        let f = res.join(l).join("InfoPlist.strings");
        if f.exists() {
            if let Some(n) = json(&f).as_ref().and_then(pick) {
                return Some(n);
            }
        }
    }
    let f = res.join("InfoPlist.loctable");
    if f.exists() {
        let v = json(&f)?;
        for k in ["zh_CN", "zh-Hans", "zh_Hans"] {
            if let Some(n) = v.get(k).and_then(pick) {
                return Some(n);
            }
        }
    }
    None
}

static APPS: Mutex<Option<(Instant, Vec<Item>)>> = Mutex::new(None);

#[tauri::command]
pub async fn app_list() -> Vec<Item> {
    tauri::async_runtime::spawn_blocking(apps).await.unwrap_or_default()
}

/// installed apps, cached for 10 minutes (reading the Chinese names takes a moment); also warmed at start
pub fn apps() -> Vec<Item> {
    let mut cache = APPS.lock().unwrap();
    if let Some((t, v)) = cache.as_ref() {
        if t.elapsed() < Duration::from_secs(600) {
            return v.clone();
        }
    }
    let mut out = Vec::new();
    let dirs = [
        PathBuf::from("/Applications"),
        PathBuf::from("/Applications/Utilities"),
        PathBuf::from("/System/Applications"),
        PathBuf::from("/System/Applications/Utilities"),
        home().join("Applications"),
    ];
    for d in dirs {
        let Ok(rd) = std::fs::read_dir(&d) else { continue };
        for e in rd.flatten() {
            let p = e.path();
            if p.extension().is_some_and(|x| x == "app") {
                let name = p.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
                let alias = zh_name(&p).filter(|a| a != &name && !a.is_ascii()); // only real Chinese names
                out.push(Item { name, path: p.display().to_string(), alias });
            }
        }
    }
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    out.dedup_by(|a, b| a.name == b.name);
    *cache = Some((Instant::now(), out.clone()));
    out
}

#[tauri::command]
pub async fn find_files(q: String) -> Vec<Item> {
    let q = q.trim().to_owned();
    if q.chars().count() < 2 {
        return vec![];
    }
    tauri::async_runtime::spawn_blocking(move || {
        let home = home();
        let Ok(mut child) = Command::new("mdfind").args(["-onlyin", &home.display().to_string(), "-name", &q]).stdout(Stdio::piped()).stderr(Stdio::null()).spawn() else {
            return vec![];
        };
        // Spotlight can take a while on a cold index: give it 1.5 s
        let start = Instant::now();
        loop {
            match child.try_wait() {
                Ok(Some(_)) => break,
                Ok(None) if start.elapsed() < Duration::from_millis(1500) => std::thread::sleep(Duration::from_millis(40)),
                _ => {
                    let _ = child.kill();
                    break;
                }
            }
        }
        let out = child.wait_with_output().map(|o| String::from_utf8_lossy(&o.stdout).into_owned()).unwrap_or_default();
        // your own files first (Desktop, Documents, Downloads…), never build output, caches or hidden folders
        const JUNK: [&str; 9] = ["/Library/", "/node_modules/", "/target/", "/build/", "/dist/", "/.git/", "/DerivedData/", "/__pycache__/", "/venv/"];
        let mut hits: Vec<&str> = out.lines().filter(|l| !JUNK.iter().any(|j| l.contains(j)) && !l.split('/').any(|seg| seg.starts_with('.'))).collect();
        let rank = |l: &str| ["/Desktop/", "/Documents/", "/Downloads/"].iter().position(|d| l.contains(d)).unwrap_or(3) * 1000 + l.matches('/').count();
        hits.sort_by_key(|l| rank(l));
        hits.into_iter()
            .take(8)
            .map(|l| Item { name: Path::new(l).file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default(), path: l.to_owned(), alias: None })
            .collect()
    })
    .await
    .unwrap_or_default()
}

/// an http(s) link, or a file / folder / app that exists
#[tauri::command]
pub fn open_target(target: String) -> Result<(), String> {
    let t = target.trim();
    if t.starts_with("https://") || t.starts_with("http://") {
        return run("open", &[t]).map(|_| ());
    }
    let p = expand(t);
    if !p.exists() {
        return Err("找不到这个位置".into());
    }
    run("open", &[&p.display().to_string()]).map(|_| ())
}

#[tauri::command]
pub fn reveal_path(path: String) -> Result<(), String> {
    let p = expand(&path);
    if !p.exists() {
        return Err("找不到这个位置".into());
    }
    run("open", &["-R", &p.display().to_string()]).map(|_| ())
}

// ---------------------------------------------------------------- one-tap system actions

/// a free name next to `base`: "x.zip", "x 2.zip", …
fn free_name(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let mut p = dir.join(format!("{stem}.{ext}"));
    let mut i = 2;
    while p.exists() {
        p = dir.join(format!("{stem} {i}.{ext}"));
        i += 1;
    }
    p
}

#[tauri::command]
pub async fn sys_action(name: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || match name.as_str() {
        // the whole screen to the clipboard, once her phone has folded away (windows.rs MENU_FOLD) and is out of the picture
        "screenshot" => {
            std::thread::sleep(Duration::from_millis(540));
            run("screencapture", &["-c"]).map(|_| String::new())
        }
        // a folder opened with Terminal always gets a window of its own (and needs no Automation permission)
        "terminal" => run("open", &["-b", "com.apple.Terminal", &home().display().to_string()]).map(|_| String::new()),
        "downloads" => run("open", &[&home().join("Downloads").display().to_string()]).map(|_| String::new()),
        "desktop" => run("open", &[&home().join("Desktop").display().to_string()]).map(|_| String::new()),
        // the status bar of her phone does what the Mac's own does (user)
        "camera_settings" => run("open", &["x-apple.systempreferences:com.apple.preference.security?Privacy_Camera"]).map(|_| String::new()),
        "bar_wifi" => bar("wifi", "x-apple.systempreferences:com.apple.wifi-settings-extension"),
        "bar_battery" => bar("battery", "x-apple.systempreferences:com.apple.Battery-Settings.extension"),
        "bar_clock" => bar("clock", "x-apple.systempreferences:com.apple.Date-Time-Settings.extension"),
        other => Err(format!("不认识的操作 {other}")),
    })
    .await
    .map_err(|e| e.to_string())?
}

/// presses that item of the Mac's menu bar; the settings page when it isn't there
fn bar(which: &str, settings: &str) -> Result<String, String> {
    #[cfg(target_os = "macos")]
    if crate::ax::menu_extra(which, true).is_some() {
        return Ok(String::new());
    }
    let _ = which;
    run("open", &[settings]).map(|_| String::new())
}
/// Wi‑Fi strength as the menu bar shows it: 1…3 bars, 0 = off or not connected, None = unknown (the item isn't in the menu bar)
#[tauri::command(async)]
pub fn wifi_bars() -> Option<u32> {
    #[cfg(target_os = "macos")]
    return crate::ax::menu_extra("wifi", false).map(|s| s.chars().find_map(|c| c.to_digit(10)).unwrap_or(0).min(3));
    #[cfg(not(target_os = "macos"))]
    None
}

// ---------------------------------------------------------------- dropped files

#[derive(Default)]
pub struct Dropped(pub Mutex<Vec<String>>);

/// files dropped on her: kept here, and the panel opens to offer actions for them
#[tauri::command]
pub fn bridge_drop(app: AppHandle, dropped: State<'_, Dropped>, paths: Vec<String>) -> Result<(), String> {
    *dropped.0.lock().unwrap() = paths;
    crate::windows::menu_open(&app).map_err(|e| e.to_string())?;
    let _ = app.emit_to(crate::windows::MENU, "tp-menu-files", ());
    Ok(())
}
#[tauri::command]
pub fn dropped_files(dropped: State<'_, Dropped>) -> Vec<String> {
    dropped.0.lock().unwrap().clone()
}

#[tauri::command]
pub async fn file_action(name: String, paths: Vec<String>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let files: Vec<PathBuf> = paths.iter().map(|p| expand(p)).filter(|p| p.exists()).collect();
        if files.is_empty() {
            return Err("文件不见了".into());
        }
        match name.as_str() {
            "copy_path" => {
                let text = files.iter().map(|p| p.display().to_string()).collect::<Vec<_>>().join("\n");
                copy_text(&text)?;
                Ok(if files.len() > 1 { format!("已复制 {} 个路径", files.len()) } else { "路径已复制".into() })
            }
            "reveal" => run("open", &["-R", &files[0].display().to_string()]).map(|_| String::new()),
            "zip" => {
                let dir = files[0].parent().unwrap_or(Path::new("/")).to_path_buf();
                let stem = if files.len() == 1 { files[0].file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or("压缩".into()) } else { "压缩文件".into() };
                let out = free_name(&dir, &stem, "zip");
                let mut args = vec!["-r".to_string(), "-q".to_string(), out.display().to_string()];
                // zip relative names, from inside the folder
                args.extend(files.iter().map(|p| p.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default()));
                let st = Command::new("zip").args(&args).current_dir(&dir).stdin(Stdio::null()).status().map_err(|e| e.to_string())?;
                if !st.success() {
                    return Err("压缩失败".into());
                }
                let _ = run("open", &["-R", &out.display().to_string()]);
                Ok(format!("已压缩成 {}", out.file_name().unwrap_or_default().to_string_lossy()))
            }
            "to_jpg" | "to_png" | "shrink" => {
                let mut done = 0;
                let mut last = None;
                for p in &files {
                    let dir = p.parent().unwrap_or(Path::new("/"));
                    let stem = p.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
                    let (out, args): (PathBuf, Vec<String>) = match name.as_str() {
                        "to_jpg" => { let o = free_name(dir, &stem, "jpg"); (o.clone(), vec!["-s".into(), "format".into(), "jpeg".into()]) }
                        "to_png" => { let o = free_name(dir, &stem, "png"); (o.clone(), vec!["-s".into(), "format".into(), "png".into()]) }
                        _ => {
                            let ext = p.extension().map(|s| s.to_string_lossy().into_owned()).unwrap_or("png".into());
                            (free_name(dir, &format!("{stem}-小"), &ext), vec!["-Z".into(), "1600".into()])
                        }
                    };
                    let mut a = args;
                    a.push(p.display().to_string());
                    a.push("--out".into());
                    a.push(out.display().to_string());
                    if Command::new("sips").args(&a).stdout(Stdio::null()).stderr(Stdio::null()).status().is_ok_and(|s| s.success()) {
                        done += 1;
                        last = Some(out);
                    }
                }
                if done == 0 {
                    return Err("这些不是图片吧？".into());
                }
                if let Some(o) = last {
                    let _ = run("open", &["-R", &o.display().to_string()]);
                }
                Ok(format!("处理好 {done} 张图片，放在原图旁边"))
            }
            other => Err(format!("不认识的操作 {other}")),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------------------------------------------------------------- notifications

#[tauri::command]
pub fn notify(title: String, body: String) -> Result<(), String> {
    // AppleScript string literals: escape backslashes and quotes
    let q = |s: &str| s.replace('\\', "\\\\").replace('"', "\\\"");
    osa(&format!("display notification \"{}\" with title \"{}\" sound name \"Glass\"", q(&body), q(&title))).map(|_| ())
}

// ---------------------------------------------------------------- clipboard history

static CLIPS: Mutex<Vec<String>> = Mutex::new(Vec::new());
/// (user, 2026-12-16: 剪贴板上最多保留近三次的记录)
const CLIPS_MAX: usize = 3;
/// the clipboard history can be switched off in 设置 (then nothing is kept, and what was kept is forgotten)
static CLIP_ON: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(true);

#[tauri::command]
pub fn clip_enable(on: bool) {
    CLIP_ON.store(on, std::sync::atomic::Ordering::SeqCst);
    if !on {
        CLIPS.lock().unwrap().clear();
    }
}

fn copy_text(text: &str) -> Result<(), String> {
    use std::io::Write;
    let mut child = Command::new("pbcopy").stdin(Stdio::piped()).spawn().map_err(|e| e.to_string())?;
    child.stdin.as_mut().ok_or("pbcopy")?.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
    child.wait().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn clip_history() -> Vec<String> {
    CLIPS.lock().unwrap().clone()
}
#[tauri::command]
pub fn clip_copy(text: String) -> Result<(), String> {
    copy_text(&text)
}

/// Watches the clipboard (NSPasteboard's change count, once a second) and keeps the last three texts.
/// Items a password manager marks as concealed / transient are never kept.
#[cfg(target_os = "macos")]
pub fn watch_clipboard() {
    use std::ffi::{c_void, CStr};
    use std::os::raw::c_char;
    #[link(name = "AppKit", kind = "framework")]
    extern "C" {}
    #[link(name = "objc")]
    extern "C" {
        fn objc_getClass(name: *const c_char) -> *mut c_void;
        fn sel_registerName(name: *const c_char) -> *mut c_void;
        fn objc_msgSend();
    }
    std::thread::Builder::new()
        .name("tinypet-clipboard".into())
        .spawn(|| unsafe {
            let send0: unsafe extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
            let send0i: unsafe extern "C" fn(*mut c_void, *mut c_void) -> isize = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
            let send1: unsafe extern "C" fn(*mut c_void, *mut c_void, *mut c_void) -> *mut c_void = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
            let send1s: unsafe extern "C" fn(*mut c_void, *mut c_void, *const c_char) -> *mut c_void = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
            let sel = |s: &[u8]| sel_registerName(s.as_ptr().cast());
            let nsstring = objc_getClass(b"NSString\0".as_ptr().cast());
            let pool_cls = objc_getClass(b"NSAutoreleasePool\0".as_ptr().cast());
            let pb_cls = objc_getClass(b"NSPasteboard\0".as_ptr().cast());
            if nsstring.is_null() || pb_cls.is_null() {
                return;
            }
            let mk = |s: &[u8]| send1s(nsstring, sel(b"stringWithUTF8String:\0"), s.as_ptr().cast());
            let mut last = -1isize;
            loop {
                let pool = send0(send0(pool_cls, sel(b"alloc\0")), sel(b"init\0"));
                let pb = send0(pb_cls, sel(b"generalPasteboard\0"));
                let n = send0i(pb, sel(b"changeCount\0"));
                if n != last && CLIP_ON.load(std::sync::atomic::Ordering::SeqCst) {
                    last = n;
                    let concealed = !send1(pb, sel(b"dataForType:\0"), mk(b"org.nspasteboard.ConcealedType\0")).is_null()
                        || !send1(pb, sel(b"dataForType:\0"), mk(b"org.nspasteboard.TransientType\0")).is_null();
                    let s = send1(pb, sel(b"stringForType:\0"), mk(b"public.utf8-plain-text\0"));
                    if !concealed && !s.is_null() {
                        let c = send0(s, sel(b"UTF8String\0")) as *const c_char;
                        if !c.is_null() {
                            let text = CStr::from_ptr(c).to_string_lossy().into_owned();
                            if !text.trim().is_empty() && text.len() < 20_000 {
                                let mut v = CLIPS.lock().unwrap();
                                v.retain(|t| t != &text);
                                v.insert(0, text);
                                v.truncate(CLIPS_MAX);
                            }
                        }
                    }
                }
                let _: *mut c_void = send0(pool, sel(b"drain\0"));
                std::thread::sleep(Duration::from_millis(900));
            }
        })
        .ok();
}
#[cfg(not(target_os = "macos"))]
pub fn watch_clipboard() {}
