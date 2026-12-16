//! 这台电脑 in the phone (src/usage.ts): how busy the processor is, what is in memory, how full the disk is, and what takes most of each. Only looks:
//! nothing is quit or deleted from here. `sys_stats` is cheap and asked often; `sys_top` (the processes, through macOS' own `top`) and `sys_big` (the disk,
//! from Spotlight's index, which asks for no permission) only while their details are open.

use std::collections::HashMap;
use std::ffi::{c_char, CString};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;

use crate::bridge::{battery, run, zh_name, Battery};

extern "C" {
    fn tp_cores(out: *mut u64, most: i32) -> i32;
    fn tp_memory(out: *mut f64) -> i32;
    fn tp_disk(out: *mut f64) -> i32;
    fn tp_responsible(pid: i32) -> i32;
    fn tp_pid_path(pid: i32, out: *mut c_char, most: i32) -> i32;
    fn tp_icon(path: *const c_char, out: *mut u8, most: i32) -> i32;
}

// ---------------------------------------------------------------- the three numbers
#[derive(Serialize, Clone, Default)]
pub struct Cpu {
    /// percent of the whole computer
    user: f64,
    sys: f64,
    /// each core, percent
    cores: Vec<f64>,
}
#[derive(Serialize, Clone, Default)]
pub struct Memory {
    total: f64,
    app: f64,
    wired: f64,
    packed: f64,
    files: f64,
    swap: f64,
    /// 1 fine, 2 tight, 4 critical
    pressure: i32,
}
#[derive(Serialize, Clone, Default)]
pub struct Disk {
    free: f64,
    total: f64,
}
#[derive(Serialize)]
pub struct Stats {
    battery: Option<Battery>,
    cpu: Cpu,
    mem: Memory,
    disk: Disk,
}

type Ticks = Vec<[u64; 3]>;
fn ticks() -> Ticks {
    let mut b = [0u64; 64 * 3];
    let n = unsafe { tp_cores(b.as_mut_ptr(), 64) } as usize;
    (0..n).map(|i| [b[i * 3], b[i * 3 + 1], b[i * 3 + 2]]).collect()
}
/// what happened between two looks
fn between(a: &Ticks, b: &Ticks) -> Cpu {
    let d: Vec<[f64; 3]> = a.iter().zip(b).map(|(a, b)| [0, 1, 2].map(|i| (b[i] as u32).wrapping_sub(a[i] as u32) as f64)).collect();
    let all: f64 = d.iter().flatten().sum();
    let part = |i: usize| if all > 0.0 { d.iter().map(|c| c[i]).sum::<f64>() / all * 100.0 } else { 0.0 };
    Cpu { user: part(0), sys: part(1), cores: d.iter().map(|c| (c[0] + c[1]) / (c[0] + c[1] + c[2]).max(1.0) * 100.0).collect() }
}
fn cpu() -> Cpu {
    static LAST: Mutex<Option<(Instant, Ticks, Cpu)>> = Mutex::new(None);
    let mut last = LAST.lock().unwrap();
    // asked twice in a moment: the same answer; long ago: a fresh short look
    if let Some((t, _, c)) = last.as_ref() {
        if t.elapsed() < Duration::from_millis(700) && !c.cores.is_empty() {
            return c.clone();
        }
    }
    let from = match last.take() {
        Some((t, k, _)) if t.elapsed() < Duration::from_secs(12) => k,
        _ => {
            let k = ticks();
            std::thread::sleep(Duration::from_millis(350));
            k
        }
    };
    let now = ticks();
    let c = between(&from, &now);
    *last = Some((Instant::now(), now, c.clone()));
    c
}
fn memory() -> Memory {
    let mut o = [0f64; 7];
    unsafe { tp_memory(o.as_mut_ptr()) };
    Memory { total: o[0], app: o[1], wired: o[2], packed: o[3], files: o[4], swap: o[5], pressure: o[6] as i32 }
}
fn disk() -> Disk {
    let mut o = [0f64; 2];
    unsafe { tp_disk(o.as_mut_ptr()) };
    Disk { free: o[0], total: o[1] }
}
#[tauri::command(async)]
pub fn sys_stats() -> Stats {
    Stats { battery: battery(), cpu: cpu(), mem: memory(), disk: disk() }
}

// ---------------------------------------------------------------- who
#[derive(Serialize, Clone)]
pub struct Proc {
    name: String,
    pid: i32,
    /// percent of the whole computer
    cpu: f64,
    /// bytes, as 活动监视器 counts (with what is compressed or swapped out)
    mem: f64,
}
#[derive(Serialize, Clone)]
pub struct Group {
    name: String,
    /// the app, for its picture
    path: Option<String>,
    cpu: f64,
    mem: f64,
    n: usize,
    procs: Vec<Proc>,
}
#[derive(Serialize)]
pub struct Top {
    cpu: Vec<Group>,
    mem: Vec<Group>,
    n: usize,
}

fn pid_path(pid: i32) -> String {
    let mut b = [0 as c_char; 4096];
    let n = unsafe { tp_pid_path(pid, b.as_mut_ptr(), 4096) };
    if n <= 0 { String::new() } else { String::from_utf8_lossy(&b[..n as usize].iter().map(|c| *c as u8).collect::<Vec<_>>()).into_owned() }
}
/// /Applications/A.app/Contents/…/B.app/… → /Applications/A.app
fn outer_app(path: &str) -> Option<&str> {
    path.find(".app/").map(|i| &path[..i + 4])
}
/// "2446M", "193M+", "1.2G", "9744K-" → bytes
fn size(s: &str) -> f64 {
    let s = s.trim_end_matches(['+', '-']);
    let (n, u) = s.split_at(s.len() - usize::from(s.ends_with(|c: char| c.is_ascii_alphabetic())));
    n.parse::<f64>().unwrap_or(0.0) * match u { "K" => 1024.0, "M" => 1048576.0, "G" => 1073741824.0, "T" => 1099511627776.0, _ => 1.0 }
}
/// the last table of `top`: pid, cpu, mem, command
fn rows(out: &str) -> Vec<(i32, i32, f64, f64, String)> {
    let at = out.rfind("\nPID").map(|i| i + 1).unwrap_or(0);
    out[at..]
        .lines()
        .skip(1)
        .filter_map(|l| {
            let mut w = l.split_whitespace();
            let pid = w.next()?.trim_end_matches(|c: char| !c.is_ascii_digit()).parse().ok()?;
            let ppid = w.next()?.parse().unwrap_or(0);
            let (cpu, mem) = (w.next()?.parse().ok()?, size(w.next()?));
            Some((pid, ppid, cpu, mem, w.collect::<Vec<_>>().join(" ")))
        })
        .collect()
}
/// what some of macOS' own processes are, in words
fn system(cmd: &str) -> Option<&'static str> {
    Some(match cmd {
        "kernel_task" => "系统内核",
        "WindowServer" => "屏幕画面",
        "mds" | "mds_stores" | "mdworker" | "mdworker_shared" | "mdbulkimport" | "corespotlightd" | "spotlightknowledged" => "聚焦搜索的索引",
        "backupd" | "backupd-helper" => "时间机器备份",
        "coreaudiod" | "audioaccessoryd" => "声音",
        "bluetoothd" => "蓝牙",
        "airportd" | "wifip2pd" | "symptomsd" | "nsurlsessiond" | "networkserviceproxy" | "mDNSResponder" => "网络",
        "photoanalysisd" | "photolibraryd" | "mediaanalysisd" => "照片分析",
        "cloudd" | "bird" | "fileproviderd" => "iCloud 同步",
        "softwareupdated" | "mobileassetd" | "MobileAssetSoftw" => "系统更新",
        "XProtectRemediat" | "XprotectService" | "XProtect" | "syspolicyd" | "trustd" => "安全检查",
        "launchd" | "logd" | "opendirectoryd" | "runningboardd" | "distnoted" | "cfprefsd" | "notifyd" | "fseventsd" => "系统后台",
        _ => return None,
    })
}
fn app_name(app: &str) -> String {
    static NAMES: Mutex<Option<HashMap<String, String>>> = Mutex::new(None);
    if let Some(n) = NAMES.lock().unwrap().get_or_insert_with(HashMap::new).get(app) {
        return n.clone();
    }
    let p = Path::new(app);
    let n = zh_name(p).filter(|n| !n.trim().is_empty()).unwrap_or_else(|| p.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default());
    NAMES.lock().unwrap().get_or_insert_with(HashMap::new).insert(app.into(), n.clone());
    n
}

#[tauri::command(async)]
pub fn sys_top() -> Result<Top, String> {
    let cores = ticks().len().max(1) as f64;
    let me = std::process::id() as i32;
    let mine = unsafe { tp_responsible(me) };
    // two looks a second apart: the first one has no processor times
    let out = run("top", &["-l", "2", "-s", "1", "-n", "2000", "-stats", "pid,ppid,cpu,mem,command"])?;
    let all = rows(&out);
    let n = all.len();
    let mut groups: HashMap<String, Group> = HashMap::new();
    for (pid, ppid, cpu, mem, cmd) in all {
        if ppid == me && cmd == "top" {
            continue; // (that is us looking)
        }
        let path = pid_path(pid);
        let file = path.rsplit('/').next().filter(|f| !f.is_empty()).map(str::to_owned).unwrap_or_else(|| cmd.clone());
        let owner = unsafe { tp_responsible(pid) };
        let web = path.contains("/com.apple.WebKit.");
        let (name, app) = if pid == me || (web && owner == mine && mine != 0) {
            ("G娘（我自己）".to_string(), None)
        } else if let Some(s) = system(&file).or_else(|| system(&cmd)) {
            (s.to_string(), None)
        } else {
            let by = if owner > 0 && owner != pid { pid_path(owner) } else { String::new() };
            match outer_app(&by).or_else(|| outer_app(&path)).map(str::to_owned) {
                Some(a) => (app_name(&a), Some(a)),
                None if path.starts_with("/System/") || path.starts_with("/usr/libexec/") || path.starts_with("/usr/sbin/") || path.is_empty() => ("系统后台".to_string(), None),
                None => (file.clone(), None),
            }
        };
        let g = groups.entry(app.clone().unwrap_or_else(|| name.clone())).or_insert(Group { name, path: app, cpu: 0.0, mem: 0.0, n: 0, procs: vec![] });
        g.cpu += cpu / cores;
        g.mem += mem;
        g.n += 1;
        g.procs.push(Proc { name: file, pid, cpu: cpu / cores, mem });
    }
    let mut l: Vec<Group> = groups.into_values().collect();
    let mut pick = |by: fn(f64, f64) -> f64| {
        l.sort_by(|a, b| by(b.cpu, b.mem).total_cmp(&by(a.cpu, a.mem)));
        l.iter()
            .take(6)
            .map(|g| {
                let mut g = g.clone();
                g.procs.sort_by(|a, b| by(b.cpu, b.mem).total_cmp(&by(a.cpu, a.mem)));
                g.procs.truncate(5);
                g
            })
            .collect::<Vec<_>>()
    };
    Ok(Top { cpu: pick(|c, _| c), mem: pick(|_, m| m), n })
}

// ---------------------------------------------------------------- the disk
#[derive(Serialize, Clone)]
pub struct Place {
    name: String,
    path: String,
    bytes: f64,
}
#[derive(Serialize, Clone)]
pub struct Big {
    places: Vec<Place>,
    files: Vec<Place>,
}
/// Spotlight: path and bytes on the disk
fn found(dir: Option<&Path>, q: &str) -> Vec<(String, f64)> {
    let mut c = Command::new("mdfind");
    if let Some(d) = dir {
        c.arg("-onlyin").arg(d);
    }
    let Ok(o) = c.args(["-attr", "kMDItemPhysicalSize", q]).stderr(Stdio::null()).output() else { return vec![] };
    String::from_utf8_lossy(&o.stdout).lines().filter_map(|l| l.rsplit_once("   kMDItemPhysicalSize = ").and_then(|(p, n)| Some((p.to_string(), n.trim().parse().ok()?)))).collect()
}
fn du(dirs: &[PathBuf]) -> f64 {
    let there: Vec<_> = dirs.iter().filter(|d| d.exists()).collect();
    if there.is_empty() {
        return 0.0;
    }
    let o = Command::new("du").arg("-skx").args(there).stderr(Stdio::null()).output();
    o.map(|o| String::from_utf8_lossy(&o.stdout).lines().filter_map(|l| l.split_whitespace().next()?.parse::<f64>().ok()).sum::<f64>() * 1024.0).unwrap_or(0.0)
}
/// bytes used on a volume
fn volume(at: &str) -> f64 {
    run("df", &["-k", at]).ok().and_then(|s| s.lines().nth(1)?.split_whitespace().nth(2)?.parse::<f64>().ok()).unwrap_or(0.0) * 1024.0
}
fn inside(dir: &Path) -> Vec<PathBuf> {
    let mut l: Vec<_> = std::fs::read_dir(dir).into_iter().flatten().flatten().filter(|f| f.file_type().is_ok_and(|t| t.is_dir())).map(|f| f.path()).collect();
    l.sort();
    l
}
/// Application Support has corners (contacts, calls, phone backups…) macOS asks the user about: not looked into
fn private(p: &Path) -> bool {
    let n = p.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    n.starts_with("com.apple.") || ["AddressBook", "CallHistoryDB", "CallHistoryTransactions", "Knowledge", "FileProvider", "CloudDocs", "MobileSync", "DifferentialPrivacy", "FaceTime", "Photos", "Messages"].contains(&n.as_str())
}

/// `full`: also what has to be counted file by file (a few seconds); without it only what Spotlight knows at once
#[tauri::command(async)]
pub fn sys_big(full: bool) -> Big {
    static LAST: Mutex<Option<(Instant, Big)>> = Mutex::new(None);
    if let Some((_, b)) = LAST.lock().unwrap().as_ref().filter(|(t, _)| t.elapsed() < Duration::from_secs(600)) {
        return b.clone();
    }
    let home = PathBuf::from(std::env::var("HOME").unwrap_or_default());
    let any = "kMDItemPhysicalSize > 0";
    type Job = Box<dyn FnOnce() -> f64 + Send>;
    let mut jobs: Vec<(String, PathBuf, Job)> = vec![];
    let shown = [("应用", PathBuf::from("/Applications")), ("下载", home.join("Downloads")), ("文稿", home.join("Documents")), ("桌面", home.join("Desktop")), ("影片", home.join("Movies")), ("图片", home.join("Pictures")), ("音乐", home.join("Music")), ("iCloud 云盘", home.join("Library/Mobile Documents"))];
    for (n, d) in shown.clone() {
        let at = d.clone();
        jobs.push((n.into(), d, Box::new(move || found(Some(&at), any).iter().map(|f| f.1).sum())));
    }
    jobs.push(("内存挪过来的".into(), "/System/Volumes/VM".into(), Box::new(|| volume("/System/Volumes/VM"))));
    if full {
        jobs.push(("macOS 系统".into(), "/System".into(), Box::new(|| volume("/") + volume("/System/Volumes/Preboot") + du(&["/Library".into()]))));
        let data = home.join("Library/Application Support");
        let parts: Vec<_> = inside(&data).into_iter().filter(|p| !private(p)).collect();
        jobs.push(("软件的数据".into(), data, Box::new(move || du(&parts))));
        let caches = [home.join("Library/Caches"), home.join(".cache"), home.join(".npm")];
        jobs.push(("缓存".into(), caches[0].clone(), Box::new(move || du(&caches))));
        // the rest of the home folder, one by one
        for d in inside(&home) {
            let n = d.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
            if ["Library", "Public", ".cache", ".npm", ".Trash"].contains(&n.as_str()) || shown.iter().any(|s| s.1 == d) {
                continue;
            }
            let name = match n.as_str() {
                ".vscode" => "VS Code 的扩展".into(),
                ".codex" => "Codex 的数据".into(),
                ".claude" => "Claude Code 的数据".into(),
                _ => n,
            };
            let at = d.clone();
            jobs.push((name, d, Box::new(move || du(&[at]))));
        }
    }
    let mut places: Vec<Place> = vec![];
    let mut todo = jobs.into_iter();
    // (eight at a time)
    loop {
        let now: Vec<_> = todo.by_ref().take(8).collect();
        if now.is_empty() {
            break;
        }
        std::thread::scope(|s| {
            let l: Vec<_> = now.into_iter().map(|(n, d, f)| (n, d, s.spawn(f))).collect();
            for (name, d, j) in l {
                places.push(Place { name, path: d.display().to_string(), bytes: j.join().unwrap_or(0.0) });
            }
        });
    }
    places.sort_by(|a, b| b.bytes.total_cmp(&a.bytes));
    places.retain(|p| p.bytes > 300e6);
    places.truncate(10);
    let mut files: Vec<Place> = found(None, "kMDItemPhysicalSize > 200000000")
        .into_iter()
        .filter(|(p, _)| p.starts_with("/Applications/") || p.starts_with(&*home.to_string_lossy()))
        .map(|(p, bytes)| {
            let f = Path::new(&p);
            let name = if p.ends_with(".app") { app_name(&p) } else { f.file_name().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default() };
            Place { name, path: p, bytes }
        })
        // (a name that is only a number says nothing: the folder it is in)
        .map(|mut p| {
            if p.name.len() > 30 && p.name.bytes().all(|b| b.is_ascii_hexdigit()) {
                let l: Vec<_> = p.path.rsplit('/').take(3).collect();
                p.name = format!("{} / {}", l.get(2).unwrap_or(&""), l.get(1).unwrap_or(&""));
            }
            p
        })
        .collect();
    files.sort_by(|a, b| b.bytes.total_cmp(&a.bytes));
    files.truncate(6);
    let b = Big { places, files };
    if full {
        *LAST.lock().unwrap() = Some((Instant::now(), b.clone()));
    }
    b
}

/// an app's picture as a data address
#[tauri::command(async)]
pub fn app_icon(path: String) -> Result<String, String> {
    if !path.starts_with('/') || !Path::new(&path).exists() {
        return Err("没有".into());
    }
    let (c, mut b) = (CString::new(path).map_err(|e| e.to_string())?, vec![0u8; 65536]);
    let n = unsafe { tp_icon(c.as_ptr(), b.as_mut_ptr(), b.len() as i32) } as usize;
    if n == 0 { Err("没有".into()) } else { Ok(format!("data:image/png;base64,{}", crate::shots::base64(&b[..n]))) }
}

/// macOS' own tool for looking closer
#[tauri::command(async)]
pub fn sys_more(what: String) -> Result<(), String> {
    let a: &[&str] = if what == "disk" { &["x-apple.systempreferences:com.apple.settings.Storage"] } else { &["-b", "com.apple.ActivityMonitor"] };
    run("open", a).map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reads_top() {
        let t = "Processes: 1\n\nPID PPID %CPU MEM COMMAND\n1 0 0.0 1M launchd\n\nProcesses: 2\n\nPID    PPID  %CPU MEM    COMMAND\n78566* 1     29.0 193M+  com.apple.WebKit\n75393  75341 26.5 1.5G-  Code Helper (Ren\n0      0     14.6 9744K  kernel_task\n";
        let r = rows(t);
        assert_eq!(r.len(), 3);
        assert_eq!((r[0].0, r[0].2, r[0].3), (78566, 29.0, 193.0 * 1048576.0));
        assert_eq!((r[1].3, r[1].4.as_str()), (1.5 * 1073741824.0, "Code Helper (Ren"));
        assert_eq!(size("0B"), 0.0);
        assert_eq!(outer_app("/Applications/A.app/Contents/B.app/Contents/MacOS/b"), Some("/Applications/A.app"));
    }
    #[test]
    fn counts_this_computer() {
        let (a, m, d) = (cpu(), memory(), disk());
        assert!(!a.cores.is_empty() && a.user + a.sys <= 100.1 && a.cores.iter().all(|c| (0.0..=100.0).contains(c)));
        assert!(m.total > 1e9 && m.app + m.wired + m.packed < m.total * 1.05 && m.pressure >= 1);
        assert!(d.free > 0.0 && d.free < d.total);
        assert!(pid_path(std::process::id() as i32).contains("tiny_pet"));
    }
    #[test]
    #[ignore]
    fn show() {
        let t = Instant::now();
        let c = cpu();
        println!("cpu {:.0}+{:.0} {:?}", c.user, c.sys, c.cores.iter().map(|x| x.round()).collect::<Vec<_>>());
        println!("mem {}", serde_json::to_string(&memory()).unwrap());
        println!("disk {} {:?}", serde_json::to_string(&disk()).unwrap(), t.elapsed());
        let t = Instant::now();
        let x = sys_top().unwrap();
        for (k, l) in [("CPU", &x.cpu), ("MEM", &x.mem)] {
            for g in l {
                println!("{k} {:28} {:5.1}% {:6.2}G {}个 {}", g.name, g.cpu, g.mem / 1073741824.0, g.n, g.procs.iter().take(2).map(|p| format!("{}({:.1})", p.name, p.cpu)).collect::<Vec<_>>().join(" "));
            }
        }
        println!("top {:?} {}", t.elapsed(), x.n);
        let t = Instant::now();
        println!("quick {} {:?}", sys_big(false).places.len(), t.elapsed());
        let t = Instant::now();
        let b = sys_big(true);
        for p in b.places.iter().chain(&b.files) {
            println!("{:8.2}G {} {}", p.bytes / 1e9, p.name, p.path);
        }
        println!("big {:?} icon {}", t.elapsed(), app_icon("/Applications/WeChat.app".into()).map(|s| s.len()).unwrap_or(0));
    }
}
