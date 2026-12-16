//! The chat box and the settings window.
//!
//! The chat box is its own small transparent window that floats above 小黑 (below her when she is
//! near the top of the screen), like a speech bubble. On macOS it is attached as a *child window* of
//! the pet window while shown, so AppKit carries it along as she is dragged — smooth, nothing chases
//! her frame by frame. When she stops, `place_chat` runs once to keep the box on screen. The pet
//! window never changes size.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::MAIN;

pub const CHAT: &str = "chat";
/// the little pill above her that says what the AI is doing while the chat box is hidden
pub const PEEK: &str = "peek";
/// the quick menu a light click on her opens
pub const MENU: &str = "menu";
/// a see-through layer over the whole screen, there only while the desktop's screenshots fly into the suitcase

/// files dropped on 小黑 before the chat page was ready to take them
#[derive(Default)]
pub struct PendingFiles(Mutex<Vec<String>>);

fn chat_window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    if let Some(w) = app.get_webview_window(CHAT) {
        return Ok(w);
    }
    let w = WebviewWindowBuilder::new(app, CHAT, WebviewUrl::App("chat.html".into()))
        .title("G娘")
        .inner_size(340.0, 400.0)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .visible_on_all_workspaces(true)
        .accept_first_mouse(true)
        .focused(false)
        .visible(false)
        .build()?;
    stay_on_desktop(&w);
    Ok(w)
}

/// Keeps a window on screen when macOS shows the desktop (a click on the wallpaper, F11, a hot corner) or Mission Control:
/// `stationary` windows stay put like the desktop itself; without it she was pushed off with every other window (user).
#[cfg(target_os = "macos")]
pub fn stay_on_desktop(w: &WebviewWindow) {
    use std::ffi::c_void;
    use std::os::raw::c_char;
    #[link(name = "objc")]
    extern "C" {
        fn sel_registerName(name: *const c_char) -> *mut c_void;
        fn objc_msgSend();
    }
    // NSWindowCollectionBehavior
    const CAN_JOIN_ALL_SPACES: usize = 1;
    const MOVE_TO_ACTIVE_SPACE: usize = 1 << 1;
    const MANAGED: usize = 1 << 2;
    const TRANSIENT: usize = 1 << 3;
    const STATIONARY: usize = 1 << 4;
    const IGNORES_CYCLE: usize = 1 << 6;
    let Ok(ns) = w.ns_window() else { return };
    let ns = ns as usize; // only touched on the main thread
    let _ = w.run_on_main_thread(move || unsafe {
        let get: unsafe extern "C" fn(usize, *mut c_void) -> usize = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        let set: unsafe extern "C" fn(usize, *mut c_void, usize) = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        let read = sel_registerName(b"collectionBehavior\0".as_ptr().cast());
        let old = get(ns, read);
        // managed / transient / stationary exclude each other, as do the two space flags
        let new = (old & !(MANAGED | TRANSIENT | MOVE_TO_ACTIVE_SPACE)) | CAN_JOIN_ALL_SPACES | STATIONARY | IGNORES_CYCLE;
        set(ns, sel_registerName(b"setCollectionBehavior:\0".as_ptr().cast()), new);
    });
}
#[cfg(not(target_os = "macos"))]
pub fn stay_on_desktop(_: &WebviewWindow) {}

/// so many window levels above (below) the pet
#[cfg(target_os = "macos")]
fn level(w: &WebviewWindow, by: isize) {
    use std::ffi::c_void;
    use std::os::raw::c_char;
    #[link(name = "objc")]
    extern "C" {
        fn sel_registerName(name: *const c_char) -> *mut c_void;
        fn objc_msgSend();
    }
    let Some(Ok(pet)) = w.get_webview_window(MAIN).map(|m| m.ns_window()) else { return };
    let Ok(ns) = w.ns_window() else { return };
    let (ns, pet) = (ns as usize, pet as usize); // only touched on the main thread
    let _ = w.run_on_main_thread(move || unsafe {
        let get: unsafe extern "C" fn(usize, *mut c_void) -> isize = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        let set: unsafe extern "C" fn(usize, *mut c_void, isize) = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        let level = get(pet, sel_registerName(b"level\0".as_ptr().cast()));
        set(ns, sel_registerName(b"setLevel:\0".as_ptr().cast()), level + by);
    });
}
#[cfg(not(target_os = "macos"))]
fn level(_: &WebviewWindow, _: isize) {}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Placement {
    /// the box sits under her (she is close to the top of the screen)
    below: bool,
    /// where her head is, in the chat window's CSS px, for the little tail
    tail_x: f64,
}

/// Where her centre is across the pet window (0…1, f32 bits). 0.5 normally; a long keyboard widens the window to the
/// right only, so main.ts reports the new fraction and the chat box / pills still sit over her head.
static PET_CX: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0x3f00_0000);
fn pet_cx(x: i32, w: i32) -> i32 {
    x + (f64::from(w) * f64::from(f32::from_bits(PET_CX.load(std::sync::atomic::Ordering::Relaxed)))).round() as i32
}

#[tauri::command]
pub fn pet_center(app: AppHandle, frac: f64, left: f64, right: f64, reach: f64) {
    *PET_REACH.lock().unwrap() = reach;
    *PET_SIDES.lock().unwrap() = (left, right);
    PET_CX.store((frac.clamp(0.05, 0.95) as f32).to_bits(), std::sync::atomic::Ordering::Relaxed);
    place_chat(&app);
    place_peek(&app);
}

/// The part of the window's screen that is free for our windows: without the menu bar and the Dock (user: the phone was half
/// under the Dock). Physical px: x, y, width, height.
fn work_area(w: &WebviewWindow) -> Option<(i32, i32, i32, i32)> {
    let m = w.current_monitor().ok().flatten().or_else(|| w.primary_monitor().ok().flatten())?;
    let r = m.work_area();
    Some((r.position.x, r.position.y, r.size.width as i32, r.size.height as i32))
}

/// Puts the chat box right above 小黑's head, kept on her screen.
pub fn place_chat(app: &AppHandle) {
    let (Some(main), Some(chat)) = (app.get_webview_window(MAIN), app.get_webview_window(CHAT)) else { return };
    let (Ok(mp), Ok(ms), Ok(cs), Ok(sf)) = (main.outer_position(), main.outer_size(), chat.outer_size(), main.scale_factor()) else {
        return;
    };
    let (cw, ch, mw, mh) = (cs.width as i32, cs.height as i32, ms.width as i32, ms.height as i32);
    let overlap = (6.0 * sf) as i32; // the tail reaches her ears
    let mut x = pet_cx(mp.x, mw) - cw / 2;
    let mut y = mp.y - ch + overlap;
    let mut below = false;
    if let Some((sx, sy, sw, sh)) = work_area(&main) {
        let top = sy;
        if y < top {
            below = true;
            y = mp.y + mh - overlap;
        }
        x = x.clamp(sx, (sx + sw - cw).max(sx));
        y = y.clamp(top, (sy + sh - ch).max(top));
    }
    let _ = chat.set_position(PhysicalPosition::new(x, y));
    let tail_x = f64::from(pet_cx(mp.x, mw) - x) / sf;
    let _ = app.emit_to(CHAT, "tp-chat-place", Placement { below, tail_x });
}

/// Attach the chat box to the pet window as a macOS child window (it then moves with her), or detach
/// it. Done on every show: AppKit drops the link whenever a child window is ordered out.
#[cfg(target_os = "macos")]
fn link_to_pet(app: &AppHandle, attach: bool) {
    link_window(app, CHAT, attach);
}
#[cfg(not(target_os = "macos"))]
fn link_to_pet(_: &AppHandle, _: bool) {}

#[cfg(target_os = "macos")]
fn link_window(app: &AppHandle, label: &str, attach: bool) {
    use std::ffi::c_void;
    use std::os::raw::c_char;
    #[link(name = "objc")]
    extern "C" {
        fn sel_registerName(name: *const c_char) -> *mut c_void;
        fn objc_msgSend();
    }
    let (Some(main), Some(chat)) = (app.get_webview_window(MAIN), app.get_webview_window(label)) else { return };
    let (Ok(parent), Ok(child)) = (main.ns_window(), chat.ns_window()) else { return };
    let (parent, child) = (parent as usize, child as usize); // NSWindow pointers, only touched on the main thread
    let _ = app.run_on_main_thread(move || unsafe {
        if attach {
            // [parent addChildWindow:child ordered:NSWindowAbove]
            let sel = sel_registerName(b"addChildWindow:ordered:\0".as_ptr().cast());
            let send: unsafe extern "C" fn(usize, *mut c_void, usize, isize) = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
            send(parent, sel, child, 1);
        } else {
            // [parent removeChildWindow:child]
            let sel = sel_registerName(b"removeChildWindow:\0".as_ptr().cast());
            let send: unsafe extern "C" fn(usize, *mut c_void, usize) = std::mem::transmute(objc_msgSend as unsafe extern "C" fn());
            send(parent, sel, child);
        }
    });
}
#[cfg(not(target_os = "macos"))]
fn link_window(_: &AppHandle, _: &str, _: bool) {}

pub fn show_chat(app: &AppHandle, focus: bool) -> tauri::Result<()> {
    if let Some(main) = app.get_webview_window(MAIN) {
        // (an answer popping the box up must not bring her back while she is quiet)
        if !focus && !main.is_visible().unwrap_or(true) {
            return Ok(());
        }
        show_her(app);
    }
    hide_peek(app); // the chat box itself shows what she is doing now
    hide_menu(app);
    let w = chat_window(app)?;
    place_chat(app);
    w.show()?;
    link_to_pet(app, true);
    if focus {
        w.set_focus()?;
    }
    let _ = app.emit_to(CHAT, "tp-chat-shown", focus);
    Ok(())
}

pub fn toggle_chat(app: &AppHandle) {
    match app.get_webview_window(CHAT) {
        Some(w) if w.is_visible().unwrap_or(false) => hide_chat(app, &w),
        _ => {
            let _ = show_chat(app, true);
        }
    }
}

/// The box rides along with her while she is dragged (child window). Once she has been still for a
/// moment, re-place it once so it stays on screen and flips below her near the top edge.
pub fn follow_pet(app: &AppHandle) {
    const SETTLE: Duration = Duration::from_millis(200);
    let app2 = app.clone();
    let moves = Arc::new(AtomicU64::new(0));
    if let Some(main) = app.get_webview_window(MAIN) {
        main.on_window_event(move |e| {
            if !matches!(e, tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_)) {
                return;
            }
            // moved by something else than a drag (sliding back in after a bump, 放回右下角): the open phone goes with her all the same
            if let tauri::WindowEvent::Moved(p) = e {
                if MENU_OPEN.load(Ordering::SeqCst) && PAIR.try_lock().is_ok_and(|d| d.is_none()) {
                    if let (Some(main), Some(menu)) = (app2.get_webview_window(MAIN), app2.get_webview_window(MENU)) {
                        let rel = *MENU_REL.lock().unwrap();
                        let (x, y) = phone_on_screen(&menu, &main, p.x + rel.0, p.y + rel.1);
                        let _ = menu.set_position(PhysicalPosition::new(x, y));
                    }
                }
            }
            let n = moves.fetch_add(1, Ordering::SeqCst) + 1;
            let (moves, app) = (moves.clone(), app2.clone());
            std::thread::spawn(move || {
                std::thread::sleep(SETTLE);
                let settled = moves.load(Ordering::SeqCst) == n;
                if settled && app.get_webview_window(CHAT).is_some_and(|w| w.is_visible().unwrap_or(false)) {
                    place_chat(&app);
                }
                if settled && app.get_webview_window(PEEK).is_some_and(|w| w.is_visible().unwrap_or(false)) {
                    place_peek(&app);
                }
            });
        });
    }
}

#[tauri::command]
pub fn chat_show(app: AppHandle, focus: bool) -> Result<(), String> {
    show_chat(&app, focus).map_err(|e| e.to_string())
}

fn hide_chat(app: &AppHandle, w: &WebviewWindow) {
    link_to_pet(app, false);
    let _ = w.hide();
    let _ = app.emit_to(CHAT, "tp-chat-hidden", ());
}

#[tauri::command]
pub fn chat_hide(app: AppHandle) {
    if let Some(w) = app.get_webview_window(CHAT) {
        hide_chat(&app, &w);
    }
}

#[tauri::command]
pub fn chat_toggle(app: AppHandle) {
    toggle_chat(&app);
}

/// the chat page asks where it sits (it may have missed the first `tp-chat-place`)
#[tauri::command]
pub fn chat_place(app: AppHandle) {
    place_chat(&app);
}

#[tauri::command]
pub fn chat_resize(app: AppHandle, width: f64, height: f64) -> Result<(), String> {
    let w = chat_window(&app).map_err(|e| e.to_string())?;
    w.set_size(LogicalSize::new(width, height)).map_err(|e| e.to_string())?;
    place_chat(&app);
    Ok(())
}

/// Files dropped on 小黑: open the chat box and hand them over.
#[tauri::command]
pub fn chat_drop(app: AppHandle, pending: State<'_, PendingFiles>, paths: Vec<String>) -> Result<(), String> {
    pending.0.lock().unwrap().extend(paths);
    show_chat(&app, true).map_err(|e| e.to_string())?;
    let _ = app.emit_to(CHAT, "tp-files-pending", ());
    Ok(())
}

#[tauri::command]
pub fn chat_take_files(pending: State<'_, PendingFiles>) -> Vec<String> {
    std::mem::take(&mut *pending.0.lock().unwrap())
}

// ---------------------------------------------------------------- the pill above her
// While the chat box is hidden and the AI works, a small dark pill floats above her head and says what it is doing
// (user: like a status toast). It never takes the mouse or focus; like the chat box it rides along as a child window.

const PEEK_W: f64 = 360.0;
const PEEK_H: f64 = 124.0; // room for three pills stacked (the newest at the bottom)

fn peek_window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    if let Some(w) = app.get_webview_window(PEEK) {
        return Ok(w);
    }
    let w = WebviewWindowBuilder::new(app, PEEK, WebviewUrl::App("peek.html".into()))
        .title("G娘")
        .inner_size(PEEK_W, PEEK_H)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .visible_on_all_workspaces(true)
        .focused(false)
        .focusable(false)
        .visible(false)
        .build()?;
    stay_on_desktop(&w);
    let _ = w.set_ignore_cursor_events(true);
    Ok(w)
}

/// right above her head (under her when she is near the top), kept on her screen
fn place_peek(app: &AppHandle) {
    let (Some(main), Some(peek)) = (app.get_webview_window(MAIN), app.get_webview_window(PEEK)) else { return };
    let (Ok(mp), Ok(ms), Ok(ps), Ok(sf)) = (main.outer_position(), main.outer_size(), peek.outer_size(), main.scale_factor()) else {
        return;
    };
    let (pw, ph, mw, mh) = (ps.width as i32, ps.height as i32, ms.width as i32, ms.height as i32);
    let mut x = pet_cx(mp.x, mw) - pw / 2;
    // close over her head (user): the lowest pill's lower edge (8 pt above the window's bottom) sits 6 pt above her
    // horn tips, which are at world y ≈ 200 of the 96…1068 box drawn under the pet window's empty 28 pt top strip
    let label = 28.0 * sf;
    let horns = label + (f64::from(mh) - label) * (200.0 - 96.0) / 972.0;
    let mut y = mp.y + (horns - 6.0 * sf + 8.0 * sf) as i32 - ph;
    if let Some((sx, sy, sw, sh)) = work_area(&main) {
        let top = sy;
        if y < top {
            y = mp.y + mh - (6.0 * sf) as i32;
        }
        x = x.clamp(sx, (sx + sw - pw).max(sx));
        y = y.clamp(top, (sy + sh - ph).max(top));
    }
    let _ = peek.set_position(PhysicalPosition::new(x, y));
}

fn hide_peek(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(PEEK) {
        if w.is_visible().unwrap_or(false) {
            link_window(app, PEEK, false);
            let _ = w.hide();
        }
        let _ = app.emit_to(PEEK, "tp-peek-clear", ());
    }
}

#[derive(Clone, Serialize)]
struct PeekText {
    text: String,
    tone: String,
    /// update the newest pill instead of stacking a new one (streaming commentary)
    replace: bool,
}

/// show (or update) the pill; ignored while the chat box is open
#[tauri::command]
pub fn peek_show(app: AppHandle, text: String, tone: String, replace: Option<bool>) -> Result<(), String> {
    if app.get_webview_window(CHAT).is_some_and(|w| w.is_visible().unwrap_or(false)) {
        return Ok(());
    }
    if !app.get_webview_window(MAIN).is_some_and(|w| w.is_visible().unwrap_or(false)) {
        return Ok(()); // she is hidden in the tray
    }
    let w = peek_window(&app).map_err(|e| e.to_string())?;
    let _ = app.emit_to(PEEK, "tp-peek", PeekText { text, tone, replace: replace.unwrap_or(false) });
    if !w.is_visible().unwrap_or(false) {
        place_peek(&app);
        w.show().map_err(|e| e.to_string())?;
        link_window(&app, PEEK, true);
    }
    Ok(())
}

#[tauri::command]
pub fn peek_hide(app: AppHandle) {
    hide_peek(&app);
}

// ---------------------------------------------------------------- the quick menu
// A light click on G娘 opens a small card next to her (user): quick actions (chat, the Codex app, the clipboard, the
// 表情 / 动作 window, settings, a nap) and the Codex account's remaining usage. It closes when it loses focus.

pub const MENU_W: f64 = 320.0;
pub const MENU_H: f64 = 584.0;
/// The panel is a flip phone (user): her small one flips open in her paw while the big one unfolds beside her, and it folds shut
/// before the window hides, so "open" is this flag and not the window being visible. The number counts openings, so that a fold
/// that is still running doesn't hide a panel opened again meanwhile.
static MENU_OPEN: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
static MENU_GEN: AtomicU64 = AtomicU64::new(0);
const MENU_FOLD: Duration = Duration::from_millis(315); // src/phone.ts CLOSE
#[derive(Clone, Copy, Serialize)]
pub struct MenuFrom {
    /// which side of her the panel is on
    side: &'static str,
    /// the height of her small phone, in the panel window's CSS px
    y: f64,
}
static MENU_FROM: Mutex<MenuFrom> = Mutex::new(MenuFrom { side: "left", y: 270.0 });
#[derive(Clone, Serialize)]
struct PetPhone {
    kind: &'static str,
    on: bool,
}
/// the user drags the panel: how far it is from where it opened (points), for her small phone to follow
#[derive(Clone, Serialize)]
struct PetPhoneAt {
    kind: &'static str,
    dx: f64,
    dy: f64,
}
/// where the panel opened and where it belongs now, both from her window's corner (physical px)
static MENU_HOME: Mutex<(i32, i32)> = Mutex::new((0, 0));
static MENU_REL: Mutex<(i32, i32)> = Mutex::new((0, 0));
/// her figure's left and right edge, as fractions of her window (main.ts: wing tip to wing tip)
static PET_SIDES: Mutex<(f64, f64)> = Mutex::new((0.15, 0.9));
/// …and how far the picture really goes on the right, with a long keyboard
static PET_REACH: Mutex<f64> = Mutex::new(0.95);

/// her small phone goes by where the big one is, seen from her
fn tell_phone_at(app: &AppHandle, pet: (i32, i32), phone: (i32, i32), sf: f64) {
    let (hx, hy) = *MENU_HOME.lock().unwrap();
    let _ = app.emit_to(MAIN, "tp-pet", PetPhoneAt { kind: "phoneAt", dx: f64::from(phone.0 - pet.0 - hx) / sf, dy: f64::from(phone.1 - pet.1 - hy) / sf });
}
/// the phone wholly on the free part of the screen
fn phone_on_screen(w: &WebviewWindow, near: &WebviewWindow, x: i32, y: i32) -> (i32, i32) {
    match (w.outer_size(), work_area(near)) {
        (Ok(s), Some((sx, sy, sw, sh))) => (x.clamp(sx, (sx + sw - s.width as i32).max(sx)), y.clamp(sy, (sy + sh - s.height as i32).max(sy))),
        _ => (x, y),
    }
}

/// With the big phone open the two belong together: dragging her takes the phone along, dragging the phone takes her along (user: 拖拽人物的时候手机界面要同步移动，
/// 拖拽手机界面，人物也要同步). The phone stays wholly on the screen, her figure too while she is the one that is taken along; what was held back so catches up again.
struct Pair {
    app: AppHandle,
    /// the phone is the one being dragged
    by_phone: bool,
    /// both at the start (physical px)
    pet: (i32, i32),
    phone: (i32, i32),
    sf: f64,
}
static PAIR: Mutex<Option<Pair>> = Mutex::new(None);

/// drag.m, after each step: the dragged window has come x, y points since the start
#[no_mangle]
extern "C" fn tp_dragged(x: f64, y: f64, end: i32) {
    let mut pair = PAIR.lock().unwrap();
    let Some(p) = pair.as_ref() else { return };
    let (Some(main), Some(menu)) = (p.app.get_webview_window(MAIN), p.app.get_webview_window(MENU)) else { return };
    let (dx, dy) = ((x * p.sf).round() as i32, (y * p.sf).round() as i32);
    let (pet, phone);
    if p.by_phone {
        phone = (p.phone.0 + dx, p.phone.1 + dy);
        let mut at = (p.pet.0 + dx, p.pet.1 + dy);
        if let (Ok(s), Some((sx, sy, sw, sh))) = (main.outer_size(), work_area(&menu)) {
            let (l, r) = *PET_SIDES.lock().unwrap();
            let (l, r) = ((f64::from(s.width) * l) as i32, (f64::from(s.width) * r) as i32);
            // (where she was already further out, at the screen's edge, she may stay so: no jump)
            at.0 = at.0.clamp((sx - l).min(p.pet.0), (sx + sw - r).max(p.pet.0).max((sx - l).min(p.pet.0)));
            at.1 = at.1.clamp(sy.min(p.pet.1), (sy + sh - s.height as i32).max(p.pet.1).max(sy.min(p.pet.1)));
        }
        pet = at;
        let _ = main.set_position(PhysicalPosition::new(pet.0, pet.1));
    } else {
        pet = (p.pet.0 + dx, p.pet.1 + dy);
        let rel = *MENU_REL.lock().unwrap();
        phone = phone_on_screen(&menu, &main, pet.0 + rel.0, pet.1 + rel.1);
        let _ = menu.set_position(PhysicalPosition::new(phone.0, phone.1));
    }
    tell_phone_at(&p.app, pet, phone, p.sf);
    if end != 0 {
        if p.by_phone {
            *MENU_REL.lock().unwrap() = (phone.0 - pet.0, phone.1 - pet.1);
        }
        *pair = None;
    }
}

#[cfg(target_os = "macos")]
fn drag(app: &AppHandle, by_phone: bool) -> Result<(), String> {
    extern "C" {
        fn tp_drag(window: *mut std::ffi::c_void, whole: i32);
    }
    let main = app.get_webview_window(MAIN).ok_or("no pet")?;
    let menu = app.get_webview_window(MENU).filter(|_| MENU_OPEN.load(Ordering::SeqCst));
    let w = if by_phone { menu.clone().ok_or("no phone")? } else { main.clone() };
    let mut pair = None;
    if let (Some(menu), Ok(true), Ok(a), Ok(sf)) = (&menu, main.is_visible(), main.outer_position(), main.scale_factor()) {
        if let Ok(b) = menu.outer_position() {
            pair = Some(Pair { app: app.clone(), by_phone, pet: (a.x, a.y), phone: (b.x, b.y), sf });
        }
    }
    *PAIR.lock().unwrap() = pair;
    let p = w.ns_window().map_err(|e| e.to_string())? as usize;
    app.run_on_main_thread(move || unsafe { tp_drag(p as *mut _, by_phone as i32) }).map_err(|e| e.to_string())
}

/// the big phone is dragged
#[tauri::command]
pub fn menu_drag(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return drag(&app, true);
    #[cfg(not(target_os = "macos"))]
    app.get_webview_window(MENU).ok_or("no phone")?.start_dragging().map_err(|e| e.to_string())
}

fn menu_window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    if let Some(w) = app.get_webview_window(MENU) {
        return Ok(w);
    }
    let w = WebviewWindowBuilder::new(app, MENU, WebviewUrl::App("menu.html".into()))
        .title("G娘")
        .inner_size(MENU_W, MENU_H)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .visible_on_all_workspaces(true)
        .accept_first_mouse(true)
        .visible(false)
        .build()?;
    stay_on_desktop(&w);
    let app2 = app.clone();
    w.on_window_event(move |e| {
        match e {
            // (while one of the two is dragged tp_dragged does it, with both where they belong)
            tauri::WindowEvent::Moved(p) if MENU_OPEN.load(Ordering::SeqCst) && PAIR.try_lock().is_ok_and(|d| d.is_none()) => {
                if let Some((Ok(m), Ok(sf))) = app2.get_webview_window(MAIN).map(|w| (w.outer_position(), w.scale_factor())) {
                    tell_phone_at(&app2, (m.x, m.y), (p.x, p.y), sf);
                }
            }
            _ => {}
        }
    });
    Ok(w)
}

/// beside her: to the side of her head with more room, kept on her screen
fn place_menu(app: &AppHandle) {
    let (Some(main), Some(menu)) = (app.get_webview_window(MAIN), app.get_webview_window(MENU)) else { return };
    let (Ok(mp), Ok(ms), Ok(ws), Ok(sf)) = (main.outer_position(), main.outer_size(), menu.outer_size(), main.scale_factor()) else {
        return;
    };
    let (w, h, mw, mh) = (ws.width as i32, ws.height as i32, ms.width as i32, ms.height as i32);
    let gap = (4.0 * sf) as i32;
    // half as far from her wing tip as the two windows side by side would leave it (user: 这个距离还可以减半); 9 pt: the phone's own margin in its window
    let near = |empty: f64| ((empty + (4.0 + 9.0) * sf) / 2.0).round() as i32;
    let (left, right) = (near(f64::from(mw) * PET_SIDES.lock().unwrap().0), near(f64::from(mw) * (1.0 - *PET_REACH.lock().unwrap())));
    let mut x = mp.x - w - gap + left;
    let mut y = mp.y + mh / 2 - h / 2;
    if let Some((sx, sy, sw, sh)) = work_area(&main) {
        // more room on her right? go there
        if mp.x - sx < w + gap && sx + sw - (mp.x + mw) > mp.x - sx {
            x = mp.x + mw + gap - right;
        }
        let top = sy;
        x = x.clamp(sx, (sx + sw - w).max(sx));
        y = y.clamp(top, (sy + sh - h).max(top));
    }
    *MENU_HOME.lock().unwrap() = (x - mp.x, y - mp.y);
    *MENU_REL.lock().unwrap() = (x - mp.x, y - mp.y);
    let _ = menu.set_position(PhysicalPosition::new(x, y));
    aim_menu(app, x, y);
}

/// works out which way the panel at x, y unfolds from / folds back to
fn aim_menu(app: &AppHandle, x: i32, y: i32) {
    let (Some(main), Some(menu)) = (app.get_webview_window(MAIN), app.get_webview_window(MENU)) else { return };
    let (Ok(mp), Ok(ms), Ok(ws), Ok(sf)) = (main.outer_position(), main.outer_size(), menu.outer_size(), main.scale_factor()) else {
        return;
    };
    let (w, h, mw, mh) = (ws.width as i32, ws.height as i32, ms.width as i32, ms.height as i32);
    // her phone is at world y ≈ 735 of the 96…1068 box under the window's 28 pt top strip
    let label = 28.0 * sf;
    let phone = f64::from(mp.y) + label + (f64::from(mh) - label) * (735.0 - 96.0) / 972.0;
    *MENU_FROM.lock().unwrap() = MenuFrom { side: if x + w / 2 < mp.x + mw / 2 { "left" } else { "right" }, y: ((phone - f64::from(y)) / sf).clamp(0.0, f64::from(h) / sf) };
}

/// a mouse button was let go (input.rs): a panel dragged partly off the screen or under the Dock comes back in
pub fn settle_menu(app: &AppHandle) {
    if !MENU_OPEN.load(Ordering::SeqCst) {
        return;
    }
    let Some(w) = app.get_webview_window(MENU) else { return };
    let (Ok(p), Ok(s), Some((sx, sy, sw, sh))) = (w.outer_position(), w.outer_size(), work_area(&w)) else { return };
    let (x, y) = (p.x.clamp(sx, (sx + sw - s.width as i32).max(sx)), p.y.clamp(sy, (sy + sh - s.height as i32).max(sy)));
    if (x, y) != (p.x, p.y) {
        let _ = w.set_position(PhysicalPosition::new(x, y));
    }
}

/// is the big phone open (not merely its window loaded)?
pub fn menu_is_open() -> bool {
    MENU_OPEN.load(Ordering::SeqCst)
}

/// the panel took another size (mirror.rs): what counts as "where it opened" moves along, so her small phone stays put
pub fn menu_shifted(app: &AppHandle, dx: i32, dy: i32) {
    for at in [&MENU_HOME, &MENU_REL] {
        let mut a = at.lock().unwrap();
        *a = (a.0 + dx, a.1 + dy);
    }
    let (Some(main), Some(w)) = (app.get_webview_window(MAIN), app.get_webview_window(MENU).filter(|_| MENU_OPEN.load(Ordering::SeqCst))) else { return };
    if let (Ok(m), Ok(p), Ok(sf)) = (main.outer_position(), w.outer_position(), w.scale_factor()) {
        tell_phone_at(app, (m.x, m.y), (p.x, p.y), sf);
    }
}

/// where the panel unfolds from
#[tauri::command]
pub fn menu_from() -> MenuFrom {
    *MENU_FROM.lock().unwrap()
}

fn hide_menu(app: &AppHandle) {
    if !MENU_OPEN.swap(false, Ordering::SeqCst) {
        return;
    }
    let _ = app.run_on_main_thread(crate::mirror::mirror_stop);
    let app2 = app.clone();
    let _ = app.run_on_main_thread(move || crate::shortcuts::shortcuts_pause(app2, false)); // (it closed while a shortcut was being recorded)
    // (it may have been dragged since it opened: fold toward where she is now)
    if let Some(p) = app.get_webview_window(MENU).and_then(|w| w.outer_position().ok()) {
        aim_menu(app, p.x, p.y);
    }
    let _ = app.emit_to(MENU, "tp-menu-fold", menu_from());
    let _ = app.emit_to(MAIN, "tp-pet", PetPhone { kind: "phone", on: false });
    let (app, gen) = (app.clone(), MENU_GEN.load(Ordering::SeqCst));
    std::thread::spawn(move || {
        std::thread::sleep(MENU_FOLD);
        if MENU_GEN.load(Ordering::SeqCst) == gen {
            if let Some(w) = app.get_webview_window(MENU) {
                let _ = w.hide();
                let app2 = app.clone();
                let _ = app.run_on_main_thread(move || crate::mirror::mirror_panel(app2)); // (it may have had the iPhone's shape)
            }
        }
    });
}

/// ⇧ + click on her: open the phone, or fold it if it is open
#[tauri::command]
pub fn menu_toggle(app: AppHandle) -> Result<(), String> {
    if MENU_OPEN.load(Ordering::SeqCst) {
        hide_menu(&app);
        return Ok(());
    }
    menu_open(&app).map_err(|e| e.to_string())
}

/// show the panel beside her (also for files dropped on her, and the ⌥⇧K shortcut)
pub fn menu_open(app: &AppHandle) -> tauri::Result<()> {
    let w = menu_window(app)?;
    show_her(app);
    hide_peek(app);
    let again = MENU_OPEN.swap(true, Ordering::SeqCst);
    MENU_GEN.fetch_add(1, Ordering::SeqCst);
    if !again {
        crate::mirror::mirror_panel(app.clone());
        place_menu(app);
    }
    w.show()?;
    let _ = w.set_focus();
    let _ = app.emit_to(MAIN, "tp-pet", PetPhone { kind: "phone", on: true });
    let _ = app.emit_to(MENU, "tp-menu-shown", ());
    MENU_KEEP.store(false, Ordering::SeqCst);
    menu_alive();
    watch_menu(app.clone());
    Ok(())
}

/// which page the phone should show when it opens (None: its first one); the page takes it once
static MENU_PAGE: Mutex<Option<&'static str>> = Mutex::new(None);
pub fn menu_open_page(app: &AppHandle, page: &'static str) -> tauri::Result<()> {
    *MENU_PAGE.lock().unwrap() = Some(page);
    // (already open: only turn the page)
    if !MENU_OPEN.load(Ordering::SeqCst) {
        menu_open(app)?;
    }
    app.emit_to(MENU, "tp-menu-page", ())
}
#[tauri::command]
pub fn menu_page() -> Option<&'static str> {
    MENU_PAGE.lock().unwrap().take()
}

/// something is typed in the command bar: more time before the phone folds
static MENU_KEEP: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
#[tauri::command]
pub fn menu_keep(on: bool) {
    MENU_KEEP.store(on, Ordering::SeqCst);
}
/// the last time something was done with the phone: the mouse moving over it (seen here), a click, a key, scrolling, or something still running in
/// it (the page tells)
static MENU_ALIVE: Mutex<Option<std::time::Instant>> = Mutex::new(None);
#[tauri::command]
pub fn menu_alive() {
    *MENU_ALIVE.lock().unwrap() = Some(std::time::Instant::now());
}

/// The phone folds only by ⇧ + click on her, its own ✕ (and the things in it that lead elsewhere), or by itself (user, 2026-12-15: 只有⇧ 点她、单击或者点
/// 手机中的X或者鼠标停留太远或超过5s没有反应才收回): the mouse more than FAR points from both the phone and her for FAR_FOR, or nothing done with it for
/// IDLE. A click in another window no longer folds it. Half-typed text gets IDLE_TYPED; the iPhone's picture stays.
const FAR: f64 = 200.0;
const FAR_FOR: Duration = Duration::from_secs(3); // (user; it was 0.7 s)
const IDLE: Duration = Duration::from_secs(5);
const IDLE_TYPED: Duration = Duration::from_secs(30);
fn watch_menu(app: AppHandle) {
    let gen = MENU_GEN.load(Ordering::SeqCst);
    std::thread::spawn(move || {
        // (far counts only once the mouse has been near: it may be opened from across the screen)
        let (mut been_near, mut far_since, mut last) = (false, None::<std::time::Instant>, crate::input::mac_cursor());
        loop {
            std::thread::sleep(Duration::from_millis(120));
            if !MENU_OPEN.load(Ordering::SeqCst) || MENU_GEN.load(Ordering::SeqCst) != gen {
                return;
            }
            if crate::mirror::busy() {
                menu_alive();
                far_since = None;
                continue;
            }
            let at = |l: &str| app.get_webview_window(l).and_then(|w| mouse_distance(&w));
            let (phone, her) = (at(MENU), at(MAIN));
            let now = crate::input::mac_cursor();
            if phone == Some(0.0) && now != last {
                menu_alive();
            }
            last = now;
            let typed = MENU_KEEP.load(Ordering::SeqCst);
            if MENU_ALIVE.lock().unwrap().is_some_and(|t| t.elapsed() >= if typed { IDLE_TYPED } else { IDLE }) {
                return hide_menu(&app);
            }
            let Some(d) = [phone, her].into_iter().flatten().reduce(f64::min) else { continue };
            if d <= FAR {
                (been_near, far_since) = (true, None);
            } else if been_near && !typed && far_since.get_or_insert_with(std::time::Instant::now).elapsed() >= FAR_FOR {
                return hide_menu(&app);
            }
        }
    });
}
/// points from the mouse to the window's rectangle (0 = over it)
fn mouse_distance(w: &WebviewWindow) -> Option<f64> {
    #[cfg(target_os = "macos")]
    let (cx, cy) = crate::input::mac_cursor()?;
    let (p, s, sf) = (w.outer_position().ok()?, w.outer_size().ok()?, w.scale_factor().ok()?);
    #[cfg(not(target_os = "macos"))]
    let (cx, cy) = w.cursor_position().ok().map(|c| (c.x / sf, c.y / sf))?;
    let (x, y) = (f64::from(p.x) / sf, f64::from(p.y) / sf);
    let (r, b) = (x + f64::from(s.width) / sf, y + f64::from(s.height) / sf);
    Some((x - cx).max(cx - r).max(0.0).hypot((y - cy).max(cy - b).max(0.0)))
}

pub fn toggle_menu(app: &AppHandle) {
    if MENU_OPEN.load(Ordering::SeqCst) {
        hide_menu(app);
    } else {
        let _ = menu_open(app);
    }
}

#[tauri::command]
pub fn menu_hide(app: AppHandle) {
    hide_menu(&app);
}

/// Her window follows the mouse until the left button is up (drag.m: the system's own drag sticks to other windows' edges)
#[tauri::command]
pub fn pet_drag(app: AppHandle) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return drag(&app, false);
    #[cfg(not(target_os = "macos"))]
    {
        app.get_webview_window(MAIN).ok_or("no pet")?.start_dragging().map_err(|e| e.to_string())
    }
}

// ---------------------------------------------------------------- hidden for a while
// 安静: in the panel, ⇧ + right click on her, her right-click menu, or by itself while a game is played (front.rs). Nothing of her stays on the screen (a
// 叫醒 tab at its edge did at first; user: 这个给去掉), and she comes back only when she is called, never by herself (it was 30 minutes; user: 除非用户手动
// 操作唤醒，不然就不要回来): ⇧ + right click anywhere (shortcuts.rs), the tray, or opening her phone. Reminders still come as notifications.

static NAP_GEN: AtomicU64 = AtomicU64::new(0);

#[tauri::command(async)]
pub fn nap_start(app: AppHandle) -> Result<(), String> {
    let main = app.get_webview_window(MAIN).ok_or("no pet")?;
    let gen = NAP_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    let folding = MENU_OPEN.load(Ordering::SeqCst);
    hide_menu(&app);
    std::thread::spawn(move || {
        if folding {
            std::thread::sleep(Duration::from_millis(330)); // her phone folds first
        }
        hide_peek(&app);
        if NAP_GEN.load(Ordering::SeqCst) != gen {
            return;
        }
        let _ = app.emit_to(MAIN, "tp-pet", serde_json::json!({ "kind": "leave" }));
        std::thread::sleep(LEAVE); // she goes in a puff
        if NAP_GEN.load(Ordering::SeqCst) == gen {
            let _ = main.hide();
        }
    });
    Ok(())
}
/// src/vanish.ts OUT, and a moment more
const LEAVE: Duration = Duration::from_millis(690);

/// Her window, on the screen again: every way that brings her back goes through here, since she comes out of a puff (src/vanish.ts) and her
/// canvas is empty until then
pub fn show_her(app: &AppHandle) {
    NAP_GEN.fetch_add(1, Ordering::SeqCst); // (called while she is just going: she turns round)
    if let Some(w) = app.get_webview_window(MAIN) {
        let _ = w.show();
    }
    let _ = app.emit_to(MAIN, "tp-pet", serde_json::json!({ "kind": "arrive" }));
}

/// call her back
#[tauri::command]
pub fn nap_end(app: AppHandle) {
    show_her(&app);
    let _ = app.emit_to(MAIN, "tp-pet", serde_json::json!({ "kind": "expr", "name": "happy" }));
}

pub fn open_settings_window(app: &AppHandle) -> tauri::Result<()> {
    menu_open_page(app, "setup")
}

#[tauri::command]
pub fn open_settings(app: AppHandle) -> Result<(), String> {
    open_settings_window(&app).map_err(|e| e.to_string())
}


// ---------------------------------------------------------------- 签名生成器: the whole screen to write on (write.html, src/write.ts)
const WRITE: &str = "write";
/// Made hidden; the page calls `write_ready` when it can be written on and left again, so it can't lie over the screen dead. She stays in front of it: she writes along.
#[tauri::command]
pub async fn write_show(app: AppHandle) -> Result<(), String> {
    if app.get_webview_window(WRITE).is_some() {
        return Ok(());
    }
    let main = app.get_webview_window(MAIN).ok_or("no pet window")?;
    let m = main.current_monitor().map_err(|e| e.to_string())?.ok_or("no screen")?;
    let w = WebviewWindowBuilder::new(&app, WRITE, WebviewUrl::App("write.html".into()))
        .title("签名")
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .accept_first_mouse(true)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    let _ = w.set_position(*m.position());
    let _ = w.set_size(*m.size());
    Ok(())
}
#[tauri::command]
pub async fn write_ready(app: AppHandle) -> Result<(), String> {
    let w = app.get_webview_window(WRITE).ok_or("gone")?;
    stay_on_desktop(&w);
    w.show().map_err(|e| e.to_string())?;
    level(&w, -1);
    w.set_focus().map_err(|e| e.to_string())
}
/// `done`: a signature was made, the phone opens with it
#[tauri::command(async)]
pub fn write_hide(app: AppHandle, done: bool) {
    if let Some(w) = app.get_webview_window(WRITE) {
        let _ = w.destroy();
    }
    let _ = app.emit_to(MAIN, "tp-pet", PetPhone { kind: "pad", on: false });
    if done {
        std::thread::sleep(Duration::from_millis(340)); // (she puts the tablet away first)
        let _ = menu_open_page(&app, "sign");
    }
}
