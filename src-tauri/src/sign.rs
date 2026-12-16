//! 签名生成器: the finished signature (a PNG with a see-through ground, made by the page) on the clipboard, or as a new file on the desktop.

use tauri::ipc::{InvokeBody, Request};

extern "C" {
    fn tp_copy_png(bytes: *const u8, len: usize) -> i32;
}
/// what the page sent, if it is a PNG of a sensible size
fn picture<'a>(r: &'a Request<'_>) -> Result<&'a [u8], String> {
    match r.body() {
        InvokeBody::Raw(b) if b.len() < 20_000_000 && b.starts_with(&[0x89, b'P', b'N', b'G']) => Ok(b),
        _ => Err("这不是一张图片".into()),
    }
}
#[tauri::command(async)]
pub fn sign_copy(request: Request<'_>) -> Result<(), String> {
    let b = picture(&request)?;
    if unsafe { tp_copy_png(b.as_ptr(), b.len()) } == 1 { Ok(()) } else { Err("没复制成".into()) }
}
/// never over another file: 签名.png, 签名 2.png, …; shown in Finder; its name comes back
#[tauri::command(async)]
pub fn sign_save(request: Request<'_>) -> Result<String, String> {
    let b = picture(&request)?;
    let dir = std::path::PathBuf::from(std::env::var("HOME").map_err(|e| e.to_string())?).join("Desktop");
    for n in 1..1000 {
        let name = if n == 1 { "签名.png".to_string() } else { format!("签名 {n}.png") };
        let path = dir.join(&name);
        match std::fs::OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut f) => {
                std::io::Write::write_all(&mut f, b).map_err(|e| e.to_string())?;
                let _ = std::process::Command::new("/usr/bin/open").arg("-R").arg(&path).spawn();
                return Ok(name);
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e.to_string()),
        }
    }
    Err("桌面上的签名太多了".into())
}
