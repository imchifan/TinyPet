//! TinyPet desktop shell: a transparent always-on-top pet window, a tray menu,
//! a wardrobe window, global cursor / keyboard sensing (see `input`) and the AI agent bridge (see `agent`).

mod agent;
#[cfg(target_os = "macos")]
mod ax;
mod files;
mod front;
mod input;
mod memes;
mod mirror;
mod quick;
mod shortcuts;
mod shots;
mod own;
mod sign;
mod bridge;
mod diary;
mod convert;
mod usage;
mod windows;

use std::sync::Arc;

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};

pub(crate) const MAIN: &str = "main";

/// the tray: 安静, or back again
fn toggle_pet(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        if app.get_webview_window(MAIN).is_some_and(|w| w.is_visible().unwrap_or(false)) {
            let _ = windows::nap_start(app);
        } else {
            windows::nap_end(app);
        }
    });
}

/// 表情 / 动作 is a page of the help phone now (it was a window of its own)
#[tauri::command]
fn open_acts(app: AppHandle) -> Result<(), String> {
    windows::menu_open_page(&app, "acts").map_err(|e| e.to_string())
}

/// Stop a running AI turn so its process does not outlive the app.
fn shut_down(app: &AppHandle) {
    if let Some(agent) = app.try_state::<Arc<agent::Agent>>() {
        agent.stop();
    }
    app.exit(0);
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    shut_down(&app);
}

/// 和G娘说话 in the tray needs Codex: without it the line is grey and says so; `codex_here` looks again whenever the phone opens
static TRAY_CHAT: std::sync::OnceLock<MenuItem<tauri::Wry>> = std::sync::OnceLock::new();
fn chat_words(on: bool) -> &'static str {
    if on { "和G娘说话（⌥⇧Space）" } else { "和G娘说话（需要 ChatGPT 桌面版）" }
}
pub(crate) fn tray_chat(on: bool) {
    if let Some(m) = TRAY_CHAT.get() {
        let _ = m.set_text(chat_words(on));
        let _ = m.set_enabled(on);
    }
}

fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let toggle = MenuItem::with_id(app, "toggle", "显示 / 隐藏G娘", true, None::<&str>)?;
    let talks = agent::codex_bin().is_some();
    let chat = MenuItem::with_id(app, "chat", chat_words(talks), talks, None::<&str>)?;
    let _ = TRAY_CHAT.set(chat.clone());
    let panel = MenuItem::with_id(app, "panel", "G娘助手面板", true, None::<&str>)?;
    let _ = shortcuts::TRAY_PHONE.set(panel.clone()); // (names its shortcut, which the user can change)
    let wardrobe = MenuItem::with_id(app, "wardrobe", "表情预览…", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "设置…", true, None::<&str>)?;
    let reset = MenuItem::with_id(app, "reset", "把G娘放回右下角", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出 TinyPet", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    #[cfg(target_os = "macos")]
    let menu = {
        let perm = MenuItem::with_id(app, "permission", "开启键盘感知（辅助功能）…", true, None::<&str>)?;
        Menu::with_items(app, &[&toggle, &chat, &panel, &wardrobe, &settings, &reset, &perm, &sep, &quit])?
    };
    #[cfg(not(target_os = "macos"))]
    let menu = Menu::with_items(app, &[&toggle, &chat, &panel, &wardrobe, &settings, &reset, &sep, &quit])?;

    let icon = tauri::image::Image::from_bytes(include_bytes!("../icons/tray-icon.png"))?;
    TrayIconBuilder::with_id("tinypet")
        .icon(icon)
        .tooltip("TinyPet · G娘")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "toggle" => toggle_pet(app),
            "chat" => {
                let _ = windows::show_chat(app, true);
            }
            "settings" => {
                let _ = windows::open_settings_window(app);
            }
            "panel" => windows::toggle_menu(app),
            "wardrobe" => {
                let _ = windows::menu_open_page(app, "acts");
            }
            "reset" => {
                windows::show_her(app);
                windows::chat_hide(app.clone());
                let _ = app.emit_to(MAIN, "tp-reset-position", ());
            }
            "permission" => input::open_permission_settings(),
            "quit" => shut_down(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                toggle_pet(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .register_asynchronous_uri_scheme_protocol("emoji", |_, req, out| memes::serve(req, out))
        .invoke_handler(tauri::generate_handler![
            open_acts,
            shortcuts::shortcuts_set,
            shortcuts::shortcuts_pause,
            windows::menu_page,
            quit_app,
            own::own_reveal,
            own::own_uninstall,
            agent::agent_start,
            agent::agent_send,
            agent::agent_stop,
            agent::open_external,
            files::prepare_files,
            windows::chat_show,
            windows::pet_center,
            windows::chat_hide,
            windows::chat_toggle,
            windows::chat_place,
            windows::chat_resize,
            windows::chat_drop,
            windows::chat_take_files,
            windows::open_settings,
            windows::peek_show,
            windows::peek_hide,
            windows::nap_start,
            memes::meme_copy,
            memes::memes_warm,
            diary::days_load,
            diary::days_save,
            diary::diary_load,
            diary::diary_save,
            windows::pet_drag,
            windows::menu_drag,
            front::auto_quiet,
            windows::nap_end,
            windows::menu_toggle,
            windows::menu_from,
            windows::menu_keep,
            windows::menu_alive,
            windows::menu_hide,
            mirror::mirror_state,
            mirror::mirror_ask,
            mirror::mirror_start,
            mirror::mirror_show,
            mirror::mirror_stop,
            mirror::mirror_panel,
            quick::codex_here,
            quick::codex_quota,
            quick::codex_usage,
            quick::open_codex_app,
            quick::codex_files,
            quick::codex_forecast,
            quick::clipboard_text,
            usage::sys_stats,
            usage::sys_top,
            usage::sys_big,
            usage::sys_more,
            usage::app_icon,
            bridge::app_list,
            bridge::find_files,
            bridge::open_target,
            bridge::reveal_path,
            bridge::sys_action,
            bridge::wifi_bars,
            bridge::bridge_drop,
            bridge::dropped_files,
            bridge::file_action,
            bridge::notify,
            bridge::clip_history,
            bridge::clip_copy,
            bridge::clip_enable,
            convert::convert_tools,
            convert::convert_options,
            convert::convert_files,
            shots::shots_list,
            shots::shots_begin,
            shots::shots_take,
            windows::write_show,
            windows::write_ready,
            windows::write_hide,
            sign::sign_copy,
            sign::sign_save,
            shots::shots_undo,
            shots::trash_dropped,
            shots::trash_undoable,
            shots::trash_undo,
            shots::shots_thumbs
        ])
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            // menu-bar style app on macOS: no Dock icon
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            app.manage(Arc::new(agent::Agent::default()));
            app.manage(windows::PendingFiles::default());
            app.manage(bridge::Dropped::default());
            bridge::watch_clipboard();
            std::thread::spawn(|| drop(bridge::apps())); // warm the app list (Chinese names take a moment)
            if let Some(w) = app.get_webview_window(MAIN) {
                windows::stay_on_desktop(&w); // she stays when macOS shows the desktop
            }
            windows::follow_pet(app.handle());
            build_tray(app.handle())?;
            shortcuts::init(app.handle())?;
            mirror::init(app.handle());
            front::watch(app.handle().clone());
            input::spawn(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running TinyPet");
}
