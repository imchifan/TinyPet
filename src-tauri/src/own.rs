//! TinyPet itself, at the end of 设置 (user, 2026-12-16: 打开tinypet的文件夹访达路径，再加一个卸载TinyPet): where it lies, and taking it away again. Everything goes to the
//! Trash, nothing is deleted for good; the app first, and only when that worked what it has kept.

use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

const ID: &str = "com.tinypet.app";

enum Place {
    /// TinyPet.app, wherever the user has put it
    App(PathBuf),
    /// opened right on the disk image: macOS runs a copy at a made-up, read-only place
    Image,
    /// `tauri dev`: only a program, no app
    Bare(PathBuf),
}
fn place(exe: &Path) -> Place {
    if exe.components().any(|c| c.as_os_str() == "AppTranslocation") || exe.starts_with("/Volumes") {
        return Place::Image;
    }
    match exe.ancestors().find(|p| p.extension().is_some_and(|e| e == "app")) {
        Some(p) => Place::App(p.into()),
        None => Place::Bare(exe.into()),
    }
}
fn here() -> Result<Place, String> {
    std::env::current_exe().map(|p| place(&p)).map_err(|e| e.to_string())
}
const ON_IMAGE: &str = "现在是从安装盘里直接打开的。先退出，再从「应用程序」里打开 TinyPet";

/// shown in Finder, selected in its folder
#[tauri::command(async)]
pub fn own_reveal() -> Result<(), String> {
    let p = match here()? {
        Place::App(p) | Place::Bare(p) => p,
        Place::Image => Some(PathBuf::from("/Applications/TinyPet.app")).filter(|p| p.exists()).ok_or(ON_IMAGE)?,
    };
    let ok = std::process::Command::new("/usr/bin/open").arg("-R").arg(&p).status().is_ok_and(|s| s.success());
    if ok { Ok(()) } else { Err("访达没能打开".into()) }
}

/// what it keeps: 手帐 and 倒数日, the settings and the signature, fetched pictures. Only these names
fn kept(home: &Path) -> Vec<PathBuf> {
    ["Application Support", "Caches", "WebKit", "HTTPStorages"].iter().map(|d| home.join("Library").join(d).join(ID)).chain([home.join("Library/Preferences").join(format!("{ID}.plist"))]).filter(|p| p.exists()).collect()
}
/// `trash` gives false when it couldn't
fn remove(app: &Path, home: &Path, data: bool, trash: impl Fn(&Path) -> bool) -> Result<(), String> {
    if app.extension().is_none_or(|e| e != "app") || !app.join("Contents/Info.plist").is_file() {
        return Err("没找到 TinyPet 的程序".into());
    }
    if !trash(app) {
        return Err("没能移到废纸篓。可以先退出，再在访达里把 TinyPet 拖进废纸篓".into());
    }
    if data {
        for p in kept(home) {
            trash(&p);
        }
    }
    Ok(())
}
/// Moves the app to the Trash (with `data` also what it has kept) and ends. An error means that nothing was moved
#[tauri::command(async)]
pub fn own_uninstall(app: AppHandle, data: bool) -> Result<(), String> {
    let p = match here()? {
        Place::App(p) => p,
        Place::Image => return Err(ON_IMAGE.into()),
        Place::Bare(_) => return Err("这是开发版，没有安装，不用卸载".into()),
    };
    let home = PathBuf::from(std::env::var("HOME").map_err(|e| e.to_string())?);
    remove(&p, &home, data, |p| crate::shots::to_trash(p).is_some())?;
    // (at once: nothing may write the diary anew)
    if let Some(agent) = app.try_state::<std::sync::Arc<crate::agent::Agent>>() {
        agent.stop();
    }
    std::process::exit(0);
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    #[test]
    fn knows_where_it_lies() {
        assert!(matches!(place(Path::new("/Applications/TinyPet.app/Contents/MacOS/TinyPet")), Place::App(p) if p == Path::new("/Applications/TinyPet.app")));
        assert!(matches!(place(Path::new("/private/var/folders/x/T/AppTranslocation/1/d/TinyPet.app/Contents/MacOS/TinyPet")), Place::Image));
        assert!(matches!(place(Path::new("/Volumes/TinyPet/TinyPet.app/Contents/MacOS/TinyPet")), Place::Image));
        assert!(matches!(place(Path::new("/Users/a/x/target/debug/TinyPet")), Place::Bare(_)));
    }
    #[test]
    fn takes_only_its_own() {
        let d = std::env::temp_dir().join(format!("tinypet-own-{}", std::process::id()));
        let (app, home) = (d.join("TinyPet.app"), d.join("home"));
        std::fs::create_dir_all(app.join("Contents")).unwrap();
        for p in ["Application Support/com.tinypet.app", "Application Support/other", "Caches/com.tinypet.app"] {
            std::fs::create_dir_all(home.join("Library").join(p)).unwrap();
        }
        let gone = RefCell::new(Vec::new());
        let bin = |p: &Path| (gone.borrow_mut().push(p.strip_prefix(&d).unwrap().display().to_string()), true).1;
        assert!(remove(&app, &home, true, bin).is_err() && gone.borrow().is_empty()); // not an app
        std::fs::write(app.join("Contents/Info.plist"), "").unwrap();
        assert!(remove(&d, &home, true, bin).is_err() && gone.borrow().is_empty());
        assert!(remove(&app, &home, true, |_| false).is_err());
        remove(&app, &home, false, bin).unwrap();
        assert_eq!(gone.take(), ["TinyPet.app"]);
        remove(&app, &home, true, bin).unwrap();
        assert_eq!(gone.take(), ["TinyPet.app", "home/Library/Application Support/com.tinypet.app", "home/Library/Caches/com.tinypet.app"]);
        let _ = std::fs::remove_dir_all(&d);
    }
}
