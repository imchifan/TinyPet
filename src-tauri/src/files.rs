//! Files dropped on 小黑. Agents read plain text far more reliably than PDF or Word files, so
//! documents get a `.txt` copy of their text next to the agent's working folder (macOS only:
//! PDFKit for PDFs, `textutil` for Word / RTF / HTML / ODT). The original path is always kept.

use std::path::{Path, PathBuf};
use std::process::Command;

use serde::Serialize;
use tauri::{AppHandle, Manager};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Prepared {
    path: String,
    name: String,
    image: bool,
    dir: bool,
    /// plain-text copy for documents, when one could be made
    text_path: Option<String>,
    note: Option<String>,
}

const IMAGES: &[&str] = &["png", "jpg", "jpeg", "gif", "webp", "heic", "bmp", "tif", "tiff"];
const TEXTUTIL: &[&str] = &["doc", "docx", "rtf", "rtfd", "odt", "html", "htm", "webarchive", "wordml"];

fn ext(p: &Path) -> String {
    p.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase()
}

#[cfg(target_os = "macos")]
fn extract(p: &Path) -> Result<Option<String>, String> {
    let out = match ext(p).as_str() {
        "pdf" => Command::new("osascript")
            .args([
                "-l",
                "JavaScript",
                "-e",
                "function run(a){ObjC.import('PDFKit');var d=$.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(a[0]));\
                 if(!d||d.isNil())throw new Error('打不开这个 PDF');var s=d.string;return (s&&!s.isNil())?s.js:''}",
            ])
            .arg(p)
            .output(),
        e if TEXTUTIL.contains(&e) => Command::new("textutil").args(["-convert", "txt", "-stdout"]).arg(p).output(),
        _ => return Ok(None),
    }
    .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).lines().last().unwrap_or("提取失败").to_owned());
    }
    Ok(Some(String::from_utf8_lossy(&out.stdout).into_owned()))
}

#[cfg(not(target_os = "macos"))]
fn extract(_: &Path) -> Result<Option<String>, String> {
    Ok(None)
}

fn prepare(dir: &Path, stamp: u128, i: usize, path: &str) -> Prepared {
    let p = PathBuf::from(path);
    let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| path.to_owned());
    let mut r = Prepared { path: path.to_owned(), name: name.clone(), image: IMAGES.contains(&ext(&p).as_str()), dir: p.is_dir(), text_path: None, note: None };
    if r.dir || r.image {
        return r;
    }
    match extract(&p) {
        Ok(Some(text)) if text.trim().is_empty() => r.note = Some("里面没有文字层（可能是扫描件），只能让 AI 自己想办法".into()),
        Ok(Some(text)) => {
            let out = dir.join(format!("{stamp}-{i}-{name}.txt"));
            match std::fs::write(&out, text) {
                Ok(()) => r.text_path = Some(out.display().to_string()),
                Err(e) => r.note = Some(format!("文字存不下来：{e}")),
            }
        }
        Ok(None) => {}
        Err(e) => r.note = Some(e),
    }
    r
}

#[tauri::command]
pub async fn prepare_files(app: AppHandle, paths: Vec<String>) -> Result<Vec<Prepared>, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("codex-home").join("attachments");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    Ok(paths.iter().enumerate().map(|(i, p)| prepare(&dir, stamp, i, p)).collect())
}
