//! 安静 by itself while a game is played (user, 2026-12-15: 当检测到用户玩游戏啥的时候就自动进入安静模式), also while a film or a presentation
//! fills the screen. She doesn't come back by herself afterwards, only when she is called. Once per game: called back while it still runs, she stays.

use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::{AppHandle, Manager};

use crate::{windows, MAIN};

/// the switch `autoQuiet` in 设置
static ON: AtomicBool = AtomicBool::new(false);
static PLAYING: AtomicBool = AtomicBool::new(false);

#[tauri::command]
pub fn auto_quiet(on: bool) {
    ON.store(on, Ordering::SeqCst);
}

/// a game (or film) is in front: ⇧ + right click belongs to it then, and doesn't call her back
pub fn playing() -> bool {
    PLAYING.load(Ordering::SeqCst)
}

#[cfg(target_os = "macos")]
extern "C" {
    fn tp_front(pid: *mut i32) -> i32;
}

/// what to do at one look: quiet now? (`streak`: how many looks in a row this app has been in front, playing)
fn decide(kind: i32, pid: i32, done: &mut HashSet<i32>, streak: &mut (i32, u32)) -> bool {
    if kind == 0 {
        *streak = (0, 0);
        return false;
    }
    *streak = if streak.0 == pid { (pid, streak.1 + 1) } else { (pid, 1) };
    streak.1 >= 2 && done.insert(pid)
}

pub fn watch(app: AppHandle) {
    #[cfg(target_os = "macos")]
    std::thread::spawn(move || {
        let (mut done, mut streak) = (HashSet::new(), (0, 0));
        loop {
            std::thread::sleep(Duration::from_millis(1500));
            let (tx, rx) = std::sync::mpsc::channel();
            let _ = app.run_on_main_thread(move || {
                let mut pid = 0;
                let kind = unsafe { tp_front(&mut pid) };
                let _ = tx.send((kind, pid));
            });
            let Ok((kind, pid)) = rx.recv_timeout(Duration::from_secs(5)) else { continue };
            PLAYING.store(kind != 0, Ordering::SeqCst);
            if !ON.load(Ordering::SeqCst) {
                continue;
            }
            if decide(kind, pid, &mut done, &mut streak) && app.get_webview_window(MAIN).is_some_and(|w| w.is_visible().unwrap_or(false)) {
                let _ = windows::nap_start(app.clone());
            }
        }
    });
    #[cfg(not(target_os = "macos"))]
    let _ = app;
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;
    use std::ffi::{c_char, CString};
    extern "C" {
        fn tp_kind(bid: *const c_char, path: *const c_char, category: *const c_char) -> i32;
    }
    fn kind(b: &str, p: &str, c: &str) -> i32 {
        let s = |x: &str| CString::new(x).unwrap();
        let (b, p, c) = (s(b), s(p), s(c));
        unsafe { tp_kind(b.as_ptr(), p.as_ptr(), c.as_ptr()) }
    }
    #[test]
    fn knows_games() {
        assert_eq!(kind("com.apple.Chess", "/System/Applications/Chess.app/Contents/MacOS/Chess", "public.app-category.board-games"), 1);
        assert_eq!(kind("x", "/Applications/A.app", "public.app-category.games"), 1);
        assert_eq!(kind("", "/Users/me/Library/Application Support/Steam/steamapps/common/Hades/Hades", ""), 1);
        assert_eq!(kind("com.valvesoftware.steam", "/Applications/Steam.app/Contents/MacOS/steam_osx", "public.app-category.games"), 0);
        assert_eq!(kind("com.colliderli.iina", "/Applications/IINA.app", "public.app-category.video"), 2);
        assert_eq!(kind("com.microsoft.VSCode", "/Applications/Visual Studio Code.app", "public.app-category.developer-tools"), 0);
        assert_eq!(kind("com.google.Chrome", "/Applications/Google Chrome.app", "public.app-category.productivity"), 0);
    }
    #[test]
    fn once_per_game() {
        let (mut done, mut streak) = (HashSet::new(), (0, 0));
        let mut look = |k, p| decide(k, p, &mut done, &mut streak);
        assert!(!look(1, 7)); // just came to the front
        assert!(look(1, 7));
        assert!(!look(1, 7));
        assert!(!look(0, 9));
        assert!(!look(1, 7) && !look(1, 7)); // called back meanwhile: she stays
        assert!(!look(1, 8) && look(1, 8)); // another game
    }
}
