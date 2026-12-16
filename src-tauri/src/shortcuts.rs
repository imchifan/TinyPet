//! Global shortcuts. ⌥⇧Space (chat box) is fixed; opening the phone and hiding / calling her back are the user's to set (设置 → 快捷键,
//! src/shortcuts.ts). Written like "Alt+Shift+KeyK"; empty = none; several that all work are separated by a space. "ArrowUp+Click" is the left mouse
//! button while that key is held, "…+RClick" the right one (input.rs reports them, `clicked`). One modifier + click counts only on her, the pet window looks after
//! that; while she is hidden the one that calls her back counts anywhere. They are let go while a new one is being recorded.

use std::sync::{Mutex, OnceLock};

use tauri::menu::MenuItem;
use tauri::{AppHandle, Manager, Wry};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use crate::{windows, MAIN};

const CHAT: &str = "Alt+Shift+Space";

#[derive(Clone, PartialEq)]
struct Keys {
    phone: String,
    hide: String,
}
static KEYS: Mutex<Keys> = Mutex::new(Keys { phone: String::new(), hide: String::new() });
static PAUSED: Mutex<bool> = Mutex::new(false);
/// the tray's line for the phone, which names its shortcut
pub static TRAY_PHONE: OnceLock<MenuItem<Wry>> = OnceLock::new();

fn parse(s: &str) -> Option<Shortcut> {
    s.parse::<Shortcut>().ok()
}
/// the keys held for a click, and whether it is the right button: "Shift+RClick" → ("Shift", true)
fn as_click(s: &str) -> Option<(&str, bool)> {
    s.strip_suffix("+RClick").map(|h| (h, true)).or_else(|| s.strip_suffix("+Click").map(|h| (h, false)))
}
const MODS: [&str; 4] = ["Ctrl", "Alt", "Shift", "Cmd"];
/// the ones pressed on the keyboard alone
fn keys_of(s: &str) -> impl Iterator<Item = &str> {
    s.split_whitespace().filter(|a| as_click(a).is_none())
}
fn valid(s: &str) -> bool {
    s.split_whitespace().all(|a| match as_click(a) {
        Some((h, _)) => h.split('+').all(|p| MODS.contains(&p) || parse(p).is_some()),
        None => parse(a).is_some(),
    })
}
/// is this click, with these keys held (modifiers and codes as in the settings), one of `s`?
fn click_matches(s: &str, held: &[String], right: bool, hidden: bool) -> bool {
    s.split_whitespace().filter_map(as_click).filter(|c| c.1 == right).any(|(h, _)| {
        let want: Vec<&str> = h.split('+').collect();
        let only_on_her = !hidden && want.len() == 1 && MODS.contains(&want[0]);
        !only_on_her && want.len() == held.len() && want.iter().all(|w| held.iter().any(|x| x == w))
    })
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Does {
    Phone,
    Hide,
}
/// a button went down with these keys held: which shortcut is it?
pub fn clicked(app: &AppHandle, held: &[String], right: bool) -> Option<Does> {
    if held.is_empty() || *PAUSED.lock().unwrap() {
        return None;
    }
    let keys = KEYS.lock().unwrap().clone();
    // (not while a game is in front: ⇧ + right click is sprint + aim in many of them)
    let hidden = || !crate::front::playing() && !app.get_webview_window(MAIN).is_some_and(|w| w.is_visible().unwrap_or(true));
    if click_matches(&keys.phone, held, right, false) {
        Some(Does::Phone)
    } else if click_matches(&keys.hide, held, right, true) && (click_matches(&keys.hide, held, right, false) || hidden()) {
        Some(Does::Hide)
    } else {
        None
    }
}
/// …and up again without a drag. A moment later, when the app that was clicked has taken the focus, or it would take it from the phone
pub fn run(app: &AppHandle, does: Does) {
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(80));
        match does {
            Does::Phone => {
                let app2 = app.clone();
                let _ = app.run_on_main_thread(move || drop(windows::menu_toggle(app2)));
            }
            Does::Hide => toggle_hidden(&app),
        }
    });
}

/// 安静, or back again
fn toggle_hidden(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        if app.get_webview_window(MAIN).is_some_and(|w| w.is_visible().unwrap_or(false)) {
            let _ = windows::nap_start(app);
        } else {
            windows::nap_end(app);
        }
    });
}

pub fn init(app: &AppHandle) -> tauri::Result<()> {
    app.plugin(
        tauri_plugin_global_shortcut::Builder::new()
            .with_handler(|app, shortcut, event| {
                if event.state() != ShortcutState::Pressed {
                    return;
                }
                let keys = KEYS.lock().unwrap().clone();
                let is = |s: &str| keys_of(s).any(|a| parse(a).as_ref() == Some(shortcut));
                if is(CHAT) {
                    windows::toggle_chat(app);
                } else if is(&keys.phone) {
                    windows::toggle_menu(app);
                } else if is(&keys.hide) {
                    toggle_hidden(app);
                }
            })
            .build(),
    )?;
    // (what the user chose comes from the pet window as soon as it is up)
    if let Err(e) = register(app) {
        eprintln!("TinyPet: {e}");
    }
    Ok(())
}

fn register(app: &AppHandle) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    if *PAUSED.lock().unwrap() {
        return Ok(());
    }
    if let Err(e) = gs.register(CHAT) {
        eprintln!("TinyPet: could not register {CHAT}: {e}");
    }
    let keys = KEYS.lock().unwrap().clone();
    for s in [&keys.phone, &keys.hide] {
        for a in keys_of(s) {
            gs.register(a).map_err(|e| format!("{a}: {e}"))?;
        }
    }
    Ok(())
}

/// the user's choice; on an error the old ones stay
#[tauri::command]
pub fn shortcuts_set(app: AppHandle, phone: String, hide: String, hint: String) -> Result<(), String> {
    if !valid(&phone) || !valid(&hide) {
        return Err("这组键不能用，换一组".into());
    }
    if phone.split_whitespace().any(|a| hide.split_whitespace().any(|b| a == b)) {
        return Err("这组键已经给另一个功能用了".into());
    }
    let chat = parse(CHAT);
    if keys_of(&phone).chain(keys_of(&hide)).any(|a| parse(a) == chat) {
        return Err("这组键已经用来打开聊天框了".into());
    }
    let new = Keys { phone, hide };
    let old = std::mem::replace(&mut *KEYS.lock().unwrap(), new.clone());
    let was_paused = std::mem::replace(&mut *PAUSED.lock().unwrap(), false);
    if old != new || was_paused {
        if let Err(e) = register(&app) {
            eprintln!("TinyPet: {e}");
            *KEYS.lock().unwrap() = old;
            let _ = register(&app);
            return Err("这组键被别的程序占用了，换一组".into());
        }
    }
    if let Some(item) = TRAY_PHONE.get() {
        let _ = item.set_text(if hint.is_empty() { "G娘助手面板".to_string() } else { format!("G娘助手面板（{hint}）") });
    }
    Ok(())
}

/// a new shortcut is being recorded: the old ones must not fire (or swallow the keys) meanwhile
#[tauri::command]
pub fn shortcuts_pause(app: AppHandle, on: bool) {
    if std::mem::replace(&mut *PAUSED.lock().unwrap(), on) != on {
        let _ = register(&app);
    }
}

#[cfg(test)]
mod tests {
    use super::{click_matches, parse, valid};
    #[test]
    fn key_and_click() {
        let h = |s: &str| s.split('+').map(String::from).collect::<Vec<_>>();
        let s = "Shift+Click ArrowUp+Click";
        assert!(valid("Shift+RClick") && valid(s) && valid("") && valid("Alt+Shift+KeyK") && !valid("Bla+Click"));
        assert!(click_matches(s, &h("ArrowUp"), false, false));
        assert!(!click_matches(s, &h("Shift"), false, false)); // only on her
        assert!(click_matches("Shift+RClick", &h("Shift"), true, true)); // she is hidden: anywhere
        assert!(!click_matches("Shift+RClick", &h("Shift"), false, true));
        assert!(!click_matches("Shift+RClick", &h("Shift"), true, false));
        assert!(!click_matches(s, &h("Shift+ArrowUp"), false, false));
        assert!(!click_matches(s, &h("KeyA"), false, false));
        assert!(click_matches("Alt+Shift+Click", &h("Shift+Alt"), false, false));
    }
    #[test]
    fn reads_what_the_settings_page_writes() {
        for s in ["Alt+Shift+KeyK", "Ctrl+Alt+Shift+Cmd+Digit1", "F5", "Ctrl+Alt+Space", "Ctrl+Alt+Cmd+ArrowUp", "Ctrl+Alt+Minus", "Ctrl+Alt+Equal", "Ctrl+Alt+BracketLeft", "Ctrl+Alt+BracketRight", "Ctrl+Alt+Backslash", "Ctrl+Alt+Semicolon", "Ctrl+Alt+Quote", "Ctrl+Alt+Comma", "Ctrl+Alt+Period", "Ctrl+Alt+Slash", "Ctrl+Alt+Backquote", "Ctrl+Alt+Enter", "F19"] {
            assert!(parse(s).is_some(), "{s}");
        }
        assert!(parse("").is_none());
        assert!(parse("Alt+Shift+KeyK") != parse("Alt+KeyK"));
    }
}
