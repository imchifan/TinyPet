//! The real iPhone on the charging cable, live inside the big phone (user, 2026-12-15: 用充电线连接 mac 的时候，大手机可以同步我真实
//! 手机的画面). The native part is mirror.m. Only to look at: macOS gives no way to touch the phone through this. The picture stays on
//! this Mac: it is shown, never stored, read or sent.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

use crate::windows::MENU;

static APP: OnceLock<AppHandle> = OnceLock::new();
/// the panel shows the iPhone: it stays open then, wherever the mouse or the focus goes
static SHOWN: AtomicBool = AtomicBool::new(false);
pub fn shown() -> bool {
    SHOWN.load(Ordering::SeqCst)
}
/// macOS's question is on the screen: the panel waits for the answer
static ASKING: AtomicBool = AtomicBool::new(false);
pub fn busy() -> bool {
    shown() || ASKING.load(Ordering::SeqCst)
}

#[derive(Clone, Serialize)]
pub struct State {
    connected: bool,
    /// the big phone is open
    open: bool,
    /// 0 not asked yet, 1 / 2 not allowed, 3 allowed (macOS counts the iPhone's screen as a camera)
    auth: i32,
    /// the app macOS gives the permission to
    host: String,
}
#[derive(Clone, Serialize)]
struct Event {
    kind: &'static str,
    on: bool,
    w: f64,
    h: f64,
}

#[cfg(target_os = "macos")]
extern "C" {
    fn tp_mirror_init(cb: extern "C" fn(i32, f64, f64));
    fn tp_mirror_connected() -> i32;
    fn tp_mirror_auth() -> i32;
    fn tp_mirror_ask();
    fn tp_mirror_host(out: *mut std::ffi::c_char, n: i32);
    fn tp_mirror_start() -> i32;
    fn tp_mirror_stop();
    fn tp_mirror_fit(window: *mut std::ffi::c_void, w: f64, h: f64);
    fn tp_mirror_room(window: *mut std::ffi::c_void, w: *mut f64, h: *mut f64);
    fn tp_mirror_place(window: *mut std::ffi::c_void, x: f64, y: f64, w: f64, h: f64, radius: f64);
}

#[cfg(target_os = "macos")]
extern "C" fn told(kind: i32, a: f64, b: f64) {
    let Some(app) = APP.get() else { return };
    let e = match kind {
        1 => Event { kind: "devices", on: a > 0.0, w: 0.0, h: 0.0 },
        2 => Event { kind: "live", on: true, w: a, h: b },
        3 => Event { kind: "gone", on: false, w: 0.0, h: 0.0 },
        _ => {
            ASKING.store(false, Ordering::SeqCst);
            if let Some(w) = app.get_webview_window(MENU) {
                let _ = w.set_focus();
            }
            Event { kind: "auth", on: a > 0.0, w: 0.0, h: 0.0 }
        }
    };
    let _ = app.emit_to(MENU, "tp-mirror", e);
}

/// (main thread)
pub fn init(app: &AppHandle) {
    let _ = APP.set(app.clone());
    #[cfg(target_os = "macos")]
    unsafe {
        tp_mirror_init(told)
    }
}

// Commands without `async` run on the main thread, where AppKit wants them.
#[tauri::command]
pub fn mirror_state() -> State {
    #[cfg(target_os = "macos")]
    return unsafe {
        let mut name = [0 as std::ffi::c_char; 128];
        tp_mirror_host(name.as_mut_ptr(), 128);
        let host = std::ffi::CStr::from_ptr(name.as_ptr()).to_string_lossy().into_owned();
        State { connected: tp_mirror_connected() != 0, open: crate::windows::menu_is_open(), auth: tp_mirror_auth(), host }
    };
    #[cfg(not(target_os = "macos"))]
    State { connected: false, open: false, auth: 1, host: String::new() }
}
/// macOS asks the user; the answer comes as `tp-mirror` auth. Only ever called by the user's own click.
#[tauri::command]
pub fn mirror_ask() {
    #[cfg(target_os = "macos")]
    {
        ASKING.store(true, Ordering::SeqCst);
        unsafe { tp_mirror_ask() }
    }
}
#[tauri::command]
pub fn mirror_start() -> Result<(), String> {
    // never behind the user's back: only while the big phone is open in front of them
    if !crate::windows::menu_is_open() {
        return Err("手机没有打开".into());
    }
    #[cfg(target_os = "macos")]
    return match unsafe { tp_mirror_start() } {
        0 => Ok(()),
        1 => Err("没有找到 iPhone".into()),
        2 => Err("还没有允许使用摄像头".into()),
        _ => Err("iPhone 的画面打不开，可能正被别的程序使用".into()),
    };
    #[cfg(not(target_os = "macos"))]
    Err("只支持 Mac".into())
}

// the shell around the picture: menu.css `#phone` (8 / 9 / 12 pt of shadow) and its 7 pt rim
const LEFT: f64 = 16.0;
const TOP: f64 = 15.0;
const EXTRA_W: f64 = 32.0;
const EXTRA_H: f64 = 34.0;

/// the window takes the shape of the iPhone (w × h: the picture's pixels) and the picture goes into its screen
#[tauri::command]
pub fn mirror_show(app: AppHandle, w: f64, h: f64) -> Result<(), String> {
    let win = app.get_webview_window(MENU).filter(|_| crate::windows::menu_is_open()).ok_or("手机没有打开")?;
    if !(w > 0.0 && h > 0.0) {
        return Err("还没有画面".into());
    }
    #[cfg(target_os = "macos")]
    unsafe {
        let ns = win.ns_window().map_err(|e| e.to_string())?;
        let (mut rw, mut rh) = (0.0, 0.0);
        tp_mirror_room(ns, &mut rw, &mut rh);
        // upright: as wide as the panel's screen, 300 pt; lying: as long as that is high
        let (short, long) = (w.min(h), w.max(h));
        let k = (300.0 / short).min((if h >= w { rh - EXTRA_H } else { rw - EXTRA_W }) / long);
        let (iw, ih) = ((w * k).round(), (h * k).round());
        SHOWN.store(true, Ordering::SeqCst);
        fit(&app, &win, iw + EXTRA_W, ih + EXTRA_H);
        // half a point under the rim on every side, so no gap shows between them
        tp_mirror_place(ns, LEFT - 0.5, TOP - 0.5, iw + 1.0, ih + 1.0, 23.0);
    }
    Ok(())
}

/// no picture any more; the window keeps its size until `mirror_panel`
#[tauri::command]
pub fn mirror_stop() {
    SHOWN.store(false, Ordering::SeqCst);
    #[cfg(target_os = "macos")]
    unsafe {
        tp_mirror_stop()
    }
}
/// back to the panel's own size
#[tauri::command]
pub fn mirror_panel(app: AppHandle) {
    let Some(win) = app.get_webview_window(MENU) else { return };
    if !shown() {
        fit(&app, &win, crate::windows::MENU_W, crate::windows::MENU_H);
    }
}

fn fit(app: &AppHandle, win: &WebviewWindow, w: f64, h: f64) {
    #[cfg(target_os = "macos")]
    if let (Ok(ns), Ok(a)) = (win.ns_window(), win.outer_position()) {
        unsafe { tp_mirror_fit(ns, w, h) };
        if let Ok(b) = win.outer_position() {
            crate::windows::menu_shifted(app, b.x - a.x, b.y - a.y);
        }
    }
}
