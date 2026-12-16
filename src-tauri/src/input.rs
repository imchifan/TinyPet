//! Global input sensing. A background thread polls the cursor position (always available)
//! and the keyboard state (needs the Accessibility permission on macOS, X11 on Linux), and
//! forwards them to the pet window:
//!
//! * `tp-cursor` `{ x, y }`  — cursor in physical screen pixels, sent when it moves
//! * `tp-key` `{ key }`      — a key went down; `key` is a coarse label used only to pick
//!                             which key 小黑 hits on her toy keyboard. Nothing is stored.
//! * `tp-input-permission`   — `false` once if keyboard sensing is unavailable
//! * `tp-keyup` `{ key }`    — that key came back up (so held keys can stay lit)
//! * `tp-click` `{ button }`  — "left" / "right" / "middle" went down (not while a password field has focus)
//! * `tp-unclick` `{ button }` — that button went up again (ends a pet drag at once)
//! * `tp-copied` / `tp-cut` `bool` — after ⌘C / ⌘X: whether something was really copied (the clipboard's change count went up within
//!                             0.7 s; what is on it is never read here). Not while a password field has focus
//! * `tp-privacy` `bool`      — a password field has focus somewhere (macOS secure input): she
//!                             covers her eyes, and no keys are forwarded meanwhile

use std::thread;
use std::time::{Duration, Instant};

use device_query::{DeviceQuery, DeviceState, Keycode};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

const TICK: Duration = Duration::from_millis(16);
const RETRY: Duration = Duration::from_secs(3);

#[derive(Clone, Serialize)]
struct Cursor {
    x: f64,
    y: f64,
}

#[derive(Clone, Serialize)]
struct Click {
    button: &'static str,
}

#[derive(Clone, Serialize)]
struct Key {
    key: Option<String>,
}

pub fn spawn(app: AppHandle) {
    thread::Builder::new()
        .name("tinypet-input".into())
        .spawn(move || run(app))
        .expect("spawn input thread");
}

fn run(app: AppHandle) {
    let mut last_cursor = (f64::NAN, f64::NAN);
    // macOS: read the cursor from CoreGraphics ourselves (points, top-left origin of the main
    // display) and scale it like window positions. tao's cursor_position() mixes units in a way
    // that depends on the display mode (CGDisplayPixelsHigh returns points on scaled Retina
    // modes), and an earlier "fix" for that shifted the cursor a whole screen up.
    #[cfg(target_os = "macos")]
    let scale = app.primary_monitor().ok().flatten().map(|m| m.scale_factor()).unwrap_or(1.0);
    let mut keyboard: Option<DeviceState> = None;
    let mut last_try: Option<Instant> = None;
    let mut reported_missing = false;
    let mut held: Vec<Keycode> = Vec::new();
    let mut buttons_down = [false; 3];
    // a key + click shortcut that has gone down: with which button, what it does and where it was pressed
    let mut combo: Option<(usize, crate::shortcuts::Does, (f64, f64))> = None;
    let mut privacy = false;
    let mut privacy_clear = 0u8;
    let mut tick: u32 = 0;
    let mut stirred = Instant::now();
    // ⌘C / ⌘X: the clipboard's change count when ⌘ went down, and since when a copy is being waited for
    let mut clip_base = 0;
    let mut copying: Option<(Instant, &'static str)> = None;

    loop {
        #[cfg(target_os = "macos")]
        let pos = mac_cursor().map(|(x, y)| tauri::PhysicalPosition::new(x * scale, y * scale));
        #[cfg(not(target_os = "macos"))]
        let pos = app.cursor_position().ok();
        if let Some(p) = pos {
            // (NaN at start compares false with everything, so check it explicitly — otherwise nothing is ever sent)
            // (30 times a second is plenty for her eyes and her paw; every look counts while something is dragged)
            let turn = tick % 2 == 0 || buttons_down[0];
            if turn && (last_cursor.0.is_nan() || (p.x - last_cursor.0).abs() >= 0.5 || (p.y - last_cursor.1).abs() >= 0.5) {
                last_cursor = (p.x, p.y);
                stirred = Instant::now();
                let _ = app.emit_to("main", "tp-cursor", Cursor { x: p.x, y: p.y });
            }
        }

        if keyboard.is_none() && last_try.map_or(true, |t| t.elapsed() >= RETRY) {
            last_try = Some(Instant::now());
            keyboard = open_keyboard();
            if keyboard.is_none() && !reported_missing {
                reported_missing = true;
                // give the window a moment to register its listeners
                let app = app.clone();
                thread::spawn(move || {
                    thread::sleep(Duration::from_secs(2));
                    let _ = app.emit("tp-input-permission", false);
                });
            }
        }

        // typing a password somewhere? (checked ~7 times a second; leaving it waits two checks so a
        // login form moving focus between fields doesn't make her peek)
        tick = tick.wrapping_add(1);
        if tick % 9 == 0 {
            let secure = secure_input();
            if secure {
                privacy_clear = 0;
                if !privacy {
                    privacy = true;
                    let _ = app.emit_to("main", "tp-privacy", true);
                }
            } else if privacy {
                privacy_clear += 1;
                if privacy_clear >= 2 {
                    privacy = false;
                    privacy_clear = 0;
                    let _ = app.emit_to("main", "tp-privacy", false);
                }
            }
        }

        if let Some(kb) = &keyboard {
            let now = kb.get_keys();
            let cmd = |v: &[Keycode]| v.iter().any(|k| matches!(k, Keycode::Command | Keycode::LMeta | Keycode::RMeta));
            if privacy {
                copying = None;
            } else {
                if cmd(&now) && !cmd(&held) {
                    clip_base = clip_count();
                }
                // (with another modifier it is another shortcut)
                let more = now.iter().any(|k| matches!(label(k).as_deref(), Some("⇧" | "⌥" | "⌃")));
                for (k, what) in [(Keycode::C, "tp-copied"), (Keycode::X, "tp-cut")] {
                    if cmd(&now) && !more && now.contains(&k) && !held.contains(&k) {
                        copying = Some((Instant::now(), what));
                    }
                }
                if let Some((t, what)) = copying {
                    let n = clip_count();
                    if n != clip_base || t.elapsed() > Duration::from_millis(700) {
                        let _ = app.emit_to("main", what, n != clip_base);
                        clip_base = n;
                        copying = None;
                    }
                    stirred = Instant::now();
                }
            }
            if !privacy {
                for k in &now {
                    if !held.contains(k) {
                        let _ = app.emit_to("main", "tp-key", Key { key: label(k) });
                    }
                }
                for k in &held {
                    if !now.contains(k) {
                        let _ = app.emit_to("main", "tp-keyup", Key { key: label(k) });
                    }
                }
            } else if now.iter().any(|k| !held.contains(k)) {
                // only that something was pressed, never what: the plate over her keyboard shows three dots
                let _ = app.emit_to("main", "tp-privacy-key", ());
            }
            if !now.is_empty() {
                stirred = Instant::now();
            }
            held = now;
            // mouse buttons (left / right / middle): she glances at her desk mouse
            let m = kb.get_mouse();
            for (i, name) in ["left", "right", "middle"].iter().enumerate() {
                let down = m.button_pressed.get(i + 1).copied().unwrap_or(false);
                if i < 2 && down && !buttons_down[i] {
                    combo = if privacy { None } else { crate::shortcuts::clicked(&app, &codes(&held), i == 1).map(|d| (i, d, last_cursor)) };
                }
                if !down && buttons_down[i] && combo.as_ref().is_some_and(|c| c.0 == i) {
                    if let Some((_, does, (x, y))) = combo.take() {
                        if (last_cursor.0 - x).hypot(last_cursor.1 - y) < 12.0 {
                            crate::shortcuts::run(&app, does); // (not after a drag)
                        }
                    }
                }
                if down && !buttons_down[i] && !privacy {
                    let _ = app.emit_to("main", "tp-click", Click { button: name });
                }
                // released: a native window drag swallows the pointerup, so this is how the pet window learns a drag ended
                if !down && buttons_down[i] {
                    let _ = app.emit_to("main", "tp-unclick", Click { button: name });
                    crate::windows::settle_menu(&app);
                }
                buttons_down[i] = down;
            }
        }

        // nobody there: look half as often (a press lasts longer than that)
        thread::sleep(if stirred.elapsed() < Duration::from_secs(3) { TICK } else { TICK * 2 });
    }
}

/// The cursor in global display points, top-left origin (CoreGraphics), or None.
#[cfg(target_os = "macos")]
pub fn mac_cursor() -> Option<(f64, f64)> {
    use std::ffi::c_void;
    #[repr(C)]
    struct CGPoint {
        x: f64,
        y: f64,
    }
    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventCreate(source: *const c_void) -> *mut c_void;
        fn CGEventGetLocation(event: *mut c_void) -> CGPoint;
    }
    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFRelease(cf: *const c_void);
    }
    unsafe {
        let ev = CGEventCreate(std::ptr::null());
        if ev.is_null() {
            return None;
        }
        let p = CGEventGetLocation(ev);
        CFRelease(ev);
        Some((p.x, p.y))
    }
}

/// macOS turns on "secure event input" whenever a password field has keyboard focus (any app).
#[cfg(target_os = "macos")]
fn secure_input() -> bool {
    #[link(name = "Carbon", kind = "framework")]
    extern "C" {
        fn IsSecureEventInputEnabled() -> u8;
    }
    unsafe { IsSecureEventInputEnabled() != 0 }
}

#[cfg(not(target_os = "macos"))]
fn secure_input() -> bool {
    false
}

#[cfg(target_os = "macos")]
fn open_keyboard() -> Option<DeviceState> {
    DeviceState::checked_new()
}

#[cfg(not(target_os = "macos"))]
fn open_keyboard() -> Option<DeviceState> {
    // device_query panics instead of failing when no X display is reachable (e.g. pure Wayland)
    std::panic::catch_unwind(DeviceState::new).ok()
}

/// how many times the clipboard has changed
#[cfg(target_os = "macos")]
fn clip_count() -> i64 {
    extern "C" {
        fn tp_clip_count() -> std::os::raw::c_long;
    }
    unsafe { tp_clip_count() as i64 }
}
#[cfg(not(target_os = "macos"))]
fn clip_count() -> i64 {
    0
}

/// What is held, named as in the shortcut settings: "Shift", "ArrowUp", "KeyK"…
fn codes(held: &[Keycode]) -> Vec<String> {
    let mut v: Vec<String> = held
        .iter()
        .filter_map(|k| label(k))
        .map(|l| match l.as_str() {
            "⌃" => "Ctrl".into(),
            "⌥" => "Alt".into(),
            "⇧" => "Shift".into(),
            "⌘" => "Cmd".into(),
            "↑" => "ArrowUp".into(),
            "↓" => "ArrowDown".into(),
            "←" => "ArrowLeft".into(),
            "→" => "ArrowRight".into(),
            " " => "Space".into(),
            "↵" => "Enter".into(),
            "-" => "Minus".into(),
            "=" => "Equal".into(),
            "[" => "BracketLeft".into(),
            "]" => "BracketRight".into(),
            ";" => "Semicolon".into(),
            "'" => "Quote".into(),
            "\\" => "Backslash".into(),
            "," => "Comma".into(),
            "." => "Period".into(),
            "/" => "Slash".into(),
            "`" => "Backquote".into(),
            c if c.len() == 1 && c.as_bytes()[0].is_ascii_digit() => format!("Digit{c}"),
            c if c.len() == 1 && c.as_bytes()[0].is_ascii_uppercase() => format!("Key{c}"),
            c => c.to_string(),
        })
        .collect();
    v.sort();
    v.dedup(); // (left and right ⇧ are one)
    v
}

/// Coarse key label matching the toy keyboard in the renderer; `None` = any key.
fn label(k: &Keycode) -> Option<String> {
    use Keycode::*;
    let s = match k {
        Space => " ",
        Enter => "↵",
        LShift | RShift => "⇧",
        Minus => "-",
        Equal => "=",
        LeftBracket => "[",
        RightBracket => "]",
        Semicolon => ";",
        Apostrophe => "'",
        BackSlash => "\\",
        Comma => ",",
        Dot => ".",
        Slash => "/",
        // the bigger keyboard models (40% … 108) have these keys too; ids match the renderer's KBM tokens
        Grave => "`",
        Escape => "Esc",
        Tab => "Tab",
        CapsLock => "⇪",
        Backspace => "⌫",
        Delete => "Del",
        Insert => "Ins",
        Home => "Hm",
        End => "End",
        PageUp => "PU",
        PageDown => "PD",
        Up => "↑",
        Down => "↓",
        Left => "←",
        Right => "→",
        LControl | RControl => "⌃",
        LAlt | RAlt | LOption | ROption => "⌥",
        Command | LMeta | RMeta => "⌘",
        F1 => "F1", F2 => "F2", F3 => "F3", F4 => "F4", F5 => "F5", F6 => "F6",
        F7 => "F7", F8 => "F8", F9 => "F9", F10 => "F10", F11 => "F11", F12 => "F12",
        Numpad0 => "n0", Numpad1 => "n1", Numpad2 => "n2", Numpad3 => "n3", Numpad4 => "n4",
        Numpad5 => "n5", Numpad6 => "n6", Numpad7 => "n7", Numpad8 => "n8", Numpad9 => "n9",
        NumpadSubtract => "n-", NumpadAdd => "n+", NumpadDivide => "n/", NumpadMultiply => "n*",
        NumpadEnter => "n↵", NumpadDecimal => "n.",
        _ => {
            let name = format!("{k:?}");
            let tail = name.strip_prefix("Key").unwrap_or(&name);
            return (tail.len() == 1).then(|| tail.to_string());
        }
    };
    Some(s.to_string())
}

/// Opens System Settings → Privacy & Security → Accessibility (macOS only).
pub fn open_permission_settings() {
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")
            .spawn();
    }
}
