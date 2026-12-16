//! 手帐 on disk (src/diary.ts): one JSON file of counts and times. Written whole to a new file that then takes the old one's place, so a crash in the middle
//! can't spoil it; a copy from an earlier day is kept beside it. A file that can't be read is put aside, never written over. 倒数日 (src/days.ts) is kept the
//! same way in days.json.

use std::path::{Path, PathBuf};
use std::time::Duration;

fn dir() -> PathBuf {
    PathBuf::from(std::env::var("HOME").unwrap_or_default()).join("Library/Application Support/com.tinypet.app")
}
/// the file's name, and how to tell that it is one
type Kind = (&'static str, fn(&serde_json::Value) -> bool);
const DIARY: Kind = ("diary", |v| v["days"].is_object());
const DAYS: Kind = ("days", |v| v["list"].is_array());
fn good(kind: Kind, text: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(text).is_ok_and(|v| kind.1(&v))
}

fn load(dir: &Path, kind: Kind) -> Result<String, String> {
    let name = kind.0;
    let file = dir.join(format!("{name}.json"));
    match std::fs::read_to_string(&file) {
        Ok(t) if good(kind, &t) => Ok(t),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(String::new()),
        Err(e) if e.kind() != std::io::ErrorKind::InvalidData => Err(e.to_string()),
        _ => {
            let n = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
            std::fs::rename(&file, dir.join(format!("{name}-broken-{n}.json"))).map_err(|e| e.to_string())?;
            Ok(std::fs::read_to_string(dir.join(format!("{name}.bak.json"))).ok().filter(|t| good(kind, t)).unwrap_or_default())
        }
    }
}

fn save(dir: &Path, kind: Kind, json: &str) -> Result<(), String> {
    if json.len() > 30_000_000 || !good(kind, json) {
        return Err("内容不对，没有保存".into());
    }
    let [file, new, bak] = ["", ".new", ".bak"].map(|x| dir.join(format!("{}{x}.json", kind.0)));
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let old = std::fs::metadata(&bak).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok());
    if file.exists() && old.map_or(true, |t| t > Duration::from_secs(20 * 3600)) {
        let _ = std::fs::copy(&file, &bak);
    }
    std::fs::write(&new, json).and_then(|_| std::fs::rename(&new, &file)).map_err(|e| e.to_string())
}

#[tauri::command(async)]
pub fn diary_load() -> Result<String, String> {
    load(&dir(), DIARY)
}
/// `wipe`: the user tore everything out — the older copy goes too
#[tauri::command(async)]
pub fn diary_save(json: String, wipe: Option<bool>) -> Result<(), String> {
    save(&dir(), DIARY, &json)?;
    if wipe == Some(true) {
        let _ = std::fs::remove_file(dir().join("diary.bak.json"));
    }
    Ok(())
}

#[tauri::command(async)]
pub fn days_load() -> Result<String, String> {
    load(&dir(), DAYS)
}
#[tauri::command(async)]
pub fn days_save(json: String) -> Result<(), String> {
    save(&dir(), DAYS, &json)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn keeps_what_it_has() {
        let d = std::env::temp_dir().join(format!("tinypet-diary-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        assert_eq!(load(&d, DIARY).unwrap(), "");
        let (a, b) = (r#"{"v":1,"days":{"2026-12-15":{"keys":3}}}"#, r#"{"v":1,"days":{"2026-12-15":{"keys":9}}}"#);
        save(&d, DIARY, a).unwrap();
        save(&d, DIARY, b).unwrap();
        assert_eq!(load(&d, DIARY).unwrap(), b);
        assert!(save(&d, DIARY, "{}").is_err() && save(&d, DIARY, "nonsense").is_err());
        assert_eq!(load(&d, DIARY).unwrap(), b);
        std::fs::write(d.join("diary.json"), "{half").unwrap();
        assert_eq!(load(&d, DIARY).unwrap(), a); // the copy
        assert!(std::fs::read_dir(&d).unwrap().flatten().any(|f| f.file_name().to_string_lossy().starts_with("diary-broken-")));
        save(&d, DAYS, r#"{"list":[]}"#).unwrap();
        assert!(save(&d, DAYS, a).is_err() && load(&d, DAYS).unwrap() == r#"{"list":[]}"#);
        let _ = std::fs::remove_dir_all(&d);
    }
}
