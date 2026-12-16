//! 清理桌面截图: finds the screenshots on the desktop and moves them to the Trash (never deletes), with an undo. The pet window does
//! it when G娘's tail slaps her delete key (`shots_begin`, then `shots_take` with all of them).
//!
//! What counts as a screenshot: a file lying directly on the desktop whose name is still the one macOS gave it
//! ("Screenshot 2026-12-14 at 21.40.01.png", "截屏2026-12-14 21.40.01.png", …). One the user renamed is being kept on purpose:
//! it is only counted (the system's own screenshot mark survives a rename) and left alone.

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;

use serde::Serialize;

#[derive(Clone, Serialize)]
pub struct Shot {
    path: String,
    name: String,
    size: u64,
    /// last modified, ms since 1970
    at: u64,
}
#[derive(Clone, Serialize, Default)]
pub struct Shots {
    list: Vec<Shot>,
    /// screenshots the user gave a name of their own: never touched
    renamed: usize,
    /// how many the last cleaning can bring back
    undo: usize,
}

/// (where it is in the Trash, where it was) of the last cleaning; None = not read from disk yet
static LAST: Mutex<Option<Vec<(String, String)>>> = Mutex::new(None);

/// the undo list survives a restart: one "in the Trash<TAB>where it was" per line
fn last_file() -> PathBuf {
    PathBuf::from(std::env::var("HOME").unwrap_or_default()).join("Library/Application Support/com.tinypet.app/last-shots.txt")
}
fn last<T>(f: impl FnOnce(&mut Vec<(String, String)>) -> T) -> T {
    let mut g = LAST.lock().unwrap_or_else(|e| e.into_inner());
    let v = g.get_or_insert_with(|| {
        std::fs::read_to_string(last_file()).unwrap_or_default().lines().filter_map(|l| l.split_once('\t')).map(|(a, b)| (a.to_owned(), b.to_owned())).collect()
    });
    let before = v.len();
    let r = f(v);
    if v.len() != before {
        let p = last_file();
        let _ = p.parent().map(std::fs::create_dir_all);
        let _ = std::fs::write(p, v.iter().map(|(a, b)| format!("{a}\t{b}\n")).collect::<String>());
    }
    r
}

fn desktop() -> PathBuf {
    PathBuf::from(std::env::var("HOME").unwrap_or_default()).join("Desktop")
}

/// the name macOS gives a screenshot: a known word, then a date, then a time, and an image extension
fn auto_named(name: &str) -> bool {
    let Some((stem, ext)) = name.rsplit_once('.') else { return false };
    if !["png", "jpg", "jpeg", "heic", "tiff", "tif", "gif", "pdf", "bmp"].contains(&ext.to_ascii_lowercase().as_str()) {
        return false;
    }
    let Some(rest) = ["Screenshot ", "Screen Shot ", "截屏", "截圖", "截图", "屏幕快照", "螢幕快照", "螢幕截圖"].iter().find_map(|w| stem.strip_prefix(w)) else {
        return false;
    };
    // nothing but digits, separators and the words of a date / time may follow, with at least a full date and a time in it
    let left = ["at", "AM", "PM", "am", "pm", "上午", "下午"].iter().fold(rest.to_string(), |s, w| s.replace(w, ""));
    let digits = left.chars().filter(char::is_ascii_digit).count();
    digits >= 11 && left.chars().all(|c| c.is_ascii_digit() || c.is_whitespace() || "-.:()_".contains(c))
}

fn marked(p: &Path) -> bool {
    Command::new("xattr").arg(p).stdin(Stdio::null()).output().is_ok_and(|o| String::from_utf8_lossy(&o.stdout).contains("kMDItemIsScreenCapture"))
}

fn find(dir: &Path) -> Result<Shots, String> {
    let mut out = Shots::default();
    for e in std::fs::read_dir(dir).map_err(|e| format!("看不了桌面：{e}"))?.flatten() {
        let (p, name) = (e.path(), e.file_name().to_string_lossy().into_owned());
        let Ok(m) = std::fs::symlink_metadata(&p) else { continue };
        if !m.is_file() || name.starts_with('.') {
            continue;
        }
        if auto_named(&name) {
            let at = m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as u64);
            out.list.push(Shot { path: p.to_string_lossy().into_owned(), name, size: m.len(), at });
        } else if name.rsplit('.').next().is_some_and(|x| ["png", "jpg", "jpeg", "heic", "tiff"].contains(&x.to_ascii_lowercase().as_str())) && marked(&p) {
            out.renamed += 1;
        }
    }
    out.list.sort_by(|a, b| b.at.cmp(&a.at));
    Ok(out)
}

/// NSFileManager, called directly (a JavaScript-for-Automation version crashed reading the resulting URL)
#[cfg(target_os = "macos")]
mod fm {
    use std::ffi::{c_void, CStr, CString};
    use std::os::raw::c_char;
    type Id = *mut c_void;
    #[link(name = "objc")]
    extern "C" {
        fn objc_getClass(name: *const c_char) -> Id;
        fn sel_registerName(name: *const c_char) -> Id;
        fn objc_msgSend();
        fn objc_autoreleasePoolPush() -> Id;
        fn objc_autoreleasePoolPop(pool: Id);
    }
    macro_rules! send {
        ($t:ty, $o:expr, $s:literal $(, $a:expr)*) => {
            std::mem::transmute::<unsafe extern "C" fn(), $t>(objc_msgSend)($o, sel_registerName(concat!($s, "\0").as_ptr().cast()) $(, $a)*)
        };
    }
    type F0 = unsafe extern "C" fn(Id, Id) -> Id;
    type F1 = unsafe extern "C" fn(Id, Id, Id) -> Id;
    unsafe fn string(s: &str) -> Option<Id> {
        let c = CString::new(s).ok()?;
        let o = send!(unsafe extern "C" fn(Id, Id, *const c_char) -> Id, objc_getClass(c"NSString".as_ptr()), "stringWithUTF8String:", c.as_ptr());
        (!o.is_null()).then_some(o)
    }
    unsafe fn pooled<T>(f: impl FnOnce() -> T) -> T {
        let p = objc_autoreleasePoolPush();
        let r = f();
        objc_autoreleasePoolPop(p);
        r
    }
    /// to the Trash; gives the path it has there
    pub fn trash(path: &str) -> Option<String> {
        unsafe {
            pooled(|| {
                let url = send!(F1, objc_getClass(c"NSURL".as_ptr()), "fileURLWithPath:", string(path)?);
                let mgr = send!(F0, objc_getClass(c"NSFileManager".as_ptr()), "defaultManager");
                let mut to: Id = std::ptr::null_mut();
                let ok = send!(unsafe extern "C" fn(Id, Id, Id, *mut Id, *mut Id) -> i8, mgr, "trashItemAtURL:resultingItemURL:error:", url, &mut to, std::ptr::null_mut());
                if ok == 0 || to.is_null() {
                    return None;
                }
                let c = send!(unsafe extern "C" fn(Id, Id) -> *const c_char, send!(F0, to, "path"), "UTF8String");
                (!c.is_null()).then(|| CStr::from_ptr(c).to_string_lossy().into_owned())
            })
        }
    }
    /// never overwrites: moving onto an existing file fails
    pub fn put(from: &str, to: &str) -> bool {
        unsafe {
            pooled(|| {
                let (Some(a), Some(b)) = (string(from), string(to)) else { return false };
                let mgr = send!(F0, objc_getClass(c"NSFileManager".as_ptr()), "defaultManager");
                send!(unsafe extern "C" fn(Id, Id, Id, Id, *mut Id) -> i8, mgr, "moveItemAtPath:toPath:error:", a, b, std::ptr::null_mut()) != 0
            })
        }
    }
}
#[cfg(not(target_os = "macos"))]
mod fm {
    pub fn trash(_: &str) -> Option<String> {
        None
    }
    pub fn put(_: &str, _: &str) -> bool {
        false
    }
}

/// moves those of `paths` that really are screenshots in `dir` to the Trash; gives (in the Trash, where it was)
fn trash(dir: &Path, paths: &[String]) -> Result<Vec<(String, String)>, String> {
    // look again instead of trusting the caller: only what `find` itself would list
    let ok = find(dir)?.list.into_iter().map(|s| s.path).filter(|p| paths.contains(p));
    Ok(ok.filter_map(|p| fm::trash(&p).map(|to| (to, p))).collect())
}
#[cfg(test)]
fn restore(pairs: &[(String, String)]) -> usize {
    pairs.iter().filter(|(now, was)| fm::put(now, was)).count()
}

/// to the Trash; the path it has there
pub(crate) fn to_trash(p: &Path) -> Option<String> {
    fm::trash(p.to_str()?)
}
#[tauri::command(async)]
pub fn shots_list() -> Result<Shots, String> {
    let mut s = find(&desktop())?;
    s.undo = last(|v| v.len());
    Ok(s)
}

/// a new cleaning starts: from here on undo means this one
#[tauri::command(async)]
pub fn shots_begin() {
    last(Vec::clear);
}

/// moves these to the Trash and adds them to the undo list; gives how many went
#[tauri::command(async)]
pub fn shots_take(paths: Vec<String>) -> Result<usize, String> {
    let done = trash(&desktop(), &paths)?;
    let n = done.len();
    last(|v| v.extend(done));
    Ok(n)
}

/// puts the last cleaning back on the desktop; what can't go back now stays on the list
#[tauri::command(async)]
pub fn shots_undo() -> Result<usize, String> {
    let n = last(|v| {
        let before = v.len();
        v.retain(|(now, was)| !fm::put(now, was));
        before - v.len()
    });
    if n == 0 {
        last(Vec::clear);
        return Err("放不回来了，可以自己去废纸篓里拿".into());
    }
    Ok(n)
}

/// (when, (in the Trash, where it was)…) of the last 删除 in the help panel
static BINNED: Mutex<Option<(std::time::Instant, Vec<(String, String)>)>> = Mutex::new(None);
const BINNED_FOR: std::time::Duration = std::time::Duration::from_secs(600);

/// 删除 in the help panel: the files dropped on her go to the Trash (never deleted for good). Only what was really dropped counts.
#[tauri::command(async)]
pub fn trash_dropped(dropped: tauri::State<'_, crate::bridge::Dropped>, paths: Vec<String>) -> Result<usize, String> {
    let ok: Vec<String> = dropped.0.lock().unwrap().iter().filter(|p| paths.contains(p)).cloned().collect();
    let done: Vec<(String, String)> = ok.into_iter().filter_map(|p| fm::trash(&p).map(|to| (to, p))).collect();
    if done.is_empty() {
        return Err("没能移到废纸篓".into());
    }
    let n = done.len();
    *BINNED.lock().unwrap() = Some((std::time::Instant::now(), done));
    Ok(n)
}
/// how many files the last 删除 can bring back (offered for ten minutes)
#[tauri::command]
pub fn trash_undoable() -> usize {
    BINNED.lock().unwrap().as_ref().filter(|(t, _)| t.elapsed() < BINNED_FOR).map_or(0, |(_, v)| v.len())
}
#[tauri::command(async)]
pub fn trash_undo() -> Result<usize, String> {
    let v = BINNED.lock().unwrap().take().map(|(_, v)| v).unwrap_or_default();
    match v.iter().filter(|(now, was)| fm::put(now, was)).count() {
        0 => Err("放不回来了，可以自己去废纸篓里拿".into()),
        n => Ok(n),
    }
}

/// small previews (data: URLs), in the order asked for, "" where there is none
#[tauri::command(async)]
pub fn shots_thumbs(paths: Vec<String>) -> Vec<String> {
    static RUN: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
    let known: Vec<String> = find(&desktop()).map(|s| s.list.into_iter().map(|x| x.path).collect()).unwrap_or_default();
    let tmp = std::env::temp_dir().join(format!("TinyPet-thumbs-{}-{}", std::process::id(), RUN.fetch_add(1, std::sync::atomic::Ordering::Relaxed)));
    let _ = std::fs::create_dir_all(&tmp);
    let one = |i: usize, p: &String| {
        let to = tmp.join(format!("{i}.jpg"));
        let ok = known.contains(p) && Command::new("sips").args(["-s", "format", "jpeg", "-s", "formatOptions", "60", "-Z", "150"]).arg(p).arg("--out").arg(&to).stdout(Stdio::null()).stderr(Stdio::null()).status().is_ok_and(|s| s.success());
        if ok { std::fs::read(&to).map(|b| format!("data:image/jpeg;base64,{}", base64(&b))).unwrap_or_default() } else { String::new() }
    };
    let next = std::sync::atomic::AtomicUsize::new(0);
    let out = Mutex::new(vec![String::new(); paths.len()]);
    std::thread::scope(|s| {
        for _ in 0..8.min(paths.len()) {
            s.spawn(|| loop {
                let i = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                let Some(p) = paths.get(i).filter(|_| i < 240) else { break };
                let t = one(i, p);
                out.lock().unwrap()[i] = t;
            });
        }
    });
    let _ = std::fs::remove_dir_all(&tmp);
    out.into_inner().unwrap()
}
pub(crate) fn base64(b: &[u8]) -> String {
    const A: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    b.chunks(3).flat_map(|c| {
        let n = u32::from(c[0]) << 16 | u32::from(*c.get(1).unwrap_or(&0)) << 8 | u32::from(*c.get(2).unwrap_or(&0));
        (0..4).map(move |i| if i <= c.len() { A[(n >> (18 - 6 * i) & 63) as usize] as char } else { '=' })
    }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        for n in ["Screenshot 2026-12-14 at 9.41.22 PM.png", "Screenshot 2026-12-14 at 21.41.22.png", "Screenshot 2026-12-14 at 9.41.22\u{202f}PM.png", "Screen Shot 2020-01-02 at 10.11.12.png", "截屏2026-12-14 21.41.22.png", "截屏2026-12-14 下午9.41.22.png", "屏幕快照 2019-03-04 上午8.07.06.png", "Screenshot 2026-12-14 at 21.41.22 (2).png"] {
            assert!(auto_named(n), "{n}");
        }
        for n in ["Screenshot of the contract.png", "Screenshot 2026-12-14 at 21.41.22 发票.png", "截图.png", "合同 2026-12-14.png", "IMG_2031.jpg", "Screenshot 2026-12-14 at 21.41.22.docx", "Screenshot 2026.png", "截屏教程2026-12-14 21.41.22.png"] {
            assert!(!auto_named(n), "{n}");
        }
        assert_eq!(base64(b"TinyPet"), "VGlueVBldA==");
        assert_eq!(base64(b"abc"), "YWJj");
    }

    /// in a throwaway folder: only the screenshots go to the Trash, and undo brings every one back unchanged
    #[test]
    fn trash_and_undo() {
        let d = std::env::temp_dir().join(format!("tinypet-shots-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(d.join("Screenshot 2026-01-01 at 1.01.01.png")).unwrap(); // a FOLDER with such a name
        let (a, b) = (d.join("Screenshot 2026-01-02 at 1.02.03.png"), d.join("截屏2026-01-02 1.02.04.png"));
        std::fs::write(&a, b"one").unwrap();
        std::fs::write(&b, b"two").unwrap();
        for k in ["合同.png", "Screenshot 2026-01-02 at 1.02.03 发票.png", "周报.docx"] {
            std::fs::write(d.join(k), b"keep").unwrap();
        }
        let list: Vec<String> = find(&d).unwrap().list.into_iter().map(|s| s.path).collect();
        assert_eq!(list.len(), 2);
        // asking for a file that is no screenshot, or lies elsewhere, does nothing to it
        let mut ask = list.clone();
        ask.extend([d.join("合同.png").to_string_lossy().into_owned(), "/etc/hosts".into()]);
        let done = trash(&d, &ask).unwrap();
        assert_eq!(done.len(), 2);
        assert!(!a.exists() && !b.exists());
        assert_eq!(std::fs::read_dir(&d).unwrap().count(), 4);
        assert_eq!(restore(&done), 2);
        assert_eq!(std::fs::read(&a).unwrap(), b"one");
        assert_eq!(std::fs::read(&b).unwrap(), b"two");
        std::fs::remove_dir_all(&d).unwrap();
    }
}
