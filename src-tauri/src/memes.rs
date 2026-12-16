//! 小表情 (src/stickers.ts): its pictures, from the one site they come from, each fetched once and then kept in ~/Library/Caches (120 MB at most, the longest
//! unused go first). The page shows them through the scheme `emoji://localhost/<folder>/<file>.png`, a click copies the same file: nothing is loaded twice.

use std::collections::HashMap;
use std::ffi::{c_char, c_void, CString};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, Once};
use std::time::Duration;

use tauri::http::{Request, Response};
use tauri::{AppHandle, UriSchemeResponder};

const FROM: &str = "https://image.emojirepo.org/";
const MOST: u64 = 120_000_000;

/// "3d-emoji/cat_3d.png": one folder, one file, nothing else
fn allowed(pic: &str) -> bool {
    pic.len() < 200 && pic.ends_with(".png") && !pic.contains("..") && pic.split('/').count() == 2 && pic.split('/').all(|p| !p.is_empty() && !p.starts_with('.')) && pic.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_./".contains(&b))
}
fn dir() -> PathBuf {
    PathBuf::from(std::env::var("HOME").unwrap_or_default()).join("Library/Caches/com.tinypet.app/memes")
}
fn tidy(dir: &Path) {
    let mut all: Vec<_> = std::fs::read_dir(dir).into_iter().flatten().flatten().filter_map(|f| f.metadata().ok().map(|m| (m.accessed().or(m.modified()).ok(), m.len(), f.path()))).collect();
    all.sort_by(|a, b| b.0.cmp(&a.0));
    let mut sum = 0;
    for (_, n, p) in all {
        sum += n;
        if sum > MOST {
            let _ = std::fs::remove_file(p);
        }
    }
}

extern "C" {
    fn tp_fetch(url: *const c_char, path: *const c_char, done: extern "C" fn(*mut c_void, i32), ctx: *mut c_void);
    fn tp_sticker(from: *const c_char, to: *const c_char) -> i32;
    fn tp_copy_picture(path: *const c_char) -> i32;
}

/// 1 = there, 0 = no connection, -1 = no such picture
type Then = Box<dyn FnOnce(i32) + Send>;
/// who waits for a picture that is on its way
static COMING: Mutex<Option<HashMap<String, Vec<Then>>>> = Mutex::new(None);

extern "C" fn came(ctx: *mut c_void, ok: i32) {
    let pic = *unsafe { Box::from_raw(ctx as *mut String) };
    let then = COMING.lock().unwrap().as_mut().and_then(|m| m.remove(&pic)).unwrap_or_default();
    for f in then {
        f(ok);
    }
}
/// calls `then` as soon as the picture is on the disk
fn ensure(pic: &str, then: Then) {
    static TIDY: Once = Once::new();
    let (dir, path) = (dir(), file(pic));
    if path.exists() {
        return then(1);
    }
    let _ = std::fs::create_dir_all(&dir);
    TIDY.call_once(|| drop(std::thread::spawn(move || tidy(&dir))));
    {
        let mut m = COMING.lock().unwrap();
        let m = m.get_or_insert_with(HashMap::new);
        if let Some(l) = m.get_mut(pic) {
            return l.push(then);
        }
        m.insert(pic.into(), vec![then]);
    }
    let (Ok(u), Ok(p)) = (CString::new(format!("{FROM}{pic}")), CString::new(path.to_string_lossy().as_bytes())) else { return };
    unsafe { tp_fetch(u.as_ptr(), p.as_ptr(), came, Box::into_raw(Box::new(pic.to_string())) as *mut c_void) };
}
fn file(pic: &str) -> PathBuf {
    dir().join(pic.replace('/', "-"))
}

/// emoji://localhost/…
pub fn serve(req: Request<Vec<u8>>, out: UriSchemeResponder) {
    let pic = req.uri().path().trim_start_matches('/').to_string();
    let say = |code: u16, body: Vec<u8>| Response::builder().status(code).header("Content-Type", "image/png").header("Cache-Control", "max-age=31536000, immutable").body(body).unwrap();
    if !allowed(&pic) {
        return out.respond(say(404, vec![]));
    }
    // (never on the main thread, which draws the page)
    tauri::async_runtime::spawn_blocking(move || {
        let path = file(&pic);
        ensure(&pic, Box::new(move |_| match std::fs::read(path) {
            Ok(b) => out.respond(say(200, b)),
            Err(_) => out.respond(say(404, vec![])),
        }));
    });
}

/// fetches what will be looked at next
#[tauri::command(async)]
pub fn memes_warm(pics: Vec<String>) {
    for p in pics.iter().take(300).filter(|p| allowed(p)) {
        ensure(p, Box::new(|_| {}));
    }
}

/// the GIF of a picture, made once
fn sticker(png: &Path) -> Result<PathBuf, String> {
    let gif = png.with_extension("gif");
    if !gif.exists() {
        let c = |p: &Path| CString::new(p.to_string_lossy().as_bytes()).map_err(|e| e.to_string());
        if unsafe { tp_sticker(c(png)?.as_ptr(), c(&gif)?.as_ptr()) } != 1 {
            return Err("没能做成表情".into());
        }
    }
    Ok(gif)
}

#[tauri::command(async)]
pub fn meme_copy(app: AppHandle, pic: String) -> Result<(), String> {
    if !allowed(&pic) {
        return Err("这张图的地址不认识".into());
    }
    let (tx, rx) = std::sync::mpsc::channel();
    ensure(&pic, Box::new(move |ok| { let _ = tx.send(ok); }));
    if rx.recv_timeout(Duration::from_secs(20)) != Ok(1) {
        return Err("没拿到这张图，看看网络".into());
    }
    let p = CString::new(sticker(&file(&pic))?.to_string_lossy().as_bytes()).map_err(|e| e.to_string())?;
    let (tx, rx) = std::sync::mpsc::channel();
    app.run_on_main_thread(move || {
        let _ = tx.send(unsafe { tp_copy_picture(p.as_ptr()) });
    })
    .map_err(|e| e.to_string())?;
    match rx.recv_timeout(Duration::from_secs(10)) {
        Ok(1) => Ok(()),
        _ => Err("没能复制".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_sticker_is_a_see_through_gif() {
        let d = std::env::temp_dir().join(format!("tinypet-sticker-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let png = d.join("a.png");
        std::fs::copy(Path::new(env!("CARGO_MANIFEST_DIR")).join("icons/32x32.png"), &png).unwrap();
        let b = std::fs::read(sticker(&png).unwrap()).unwrap();
        assert!(b.starts_with(b"GIF89a") && b[6] == 64 && b.windows(3).filter(|w| *w == [0x21, 0xf9, 4]).count() == 2);
        let _ = std::fs::remove_dir_all(&d);
    }
    #[test]
    fn only_pictures_of_the_one_place() {
        assert!(allowed("3d-emoji/cat_3d.png") && allowed("apple/1f636-200d-1f32b-fe0f.png"));
        for bad in ["", "a.png", "../x.png", "apple/../x.png", "apple/x.svg", "apple/a b.png", "apple//x.png", "/apple/x.png", "apple/.x.png", "apple/x.png?y", "a/b/c.png"] {
            assert!(!allowed(bad), "{bad}");
        }
    }
}
