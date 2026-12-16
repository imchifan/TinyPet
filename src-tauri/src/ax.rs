//! Other programs' interface through the macOS Accessibility API (the pet already has that permission for typing along):
//! the menu bar's own Wi‑Fi / battery / clock items.
#![cfg(target_os = "macos")]

use std::ffi::{c_char, c_void, CStr, CString};
type Ref = *const c_void;
#[link(name = "ApplicationServices", kind = "framework")]
extern "C" {
    fn AXIsProcessTrusted() -> u8;
    fn AXUIElementCreateApplication(pid: i32) -> Ref;
    fn AXUIElementSetMessagingTimeout(e: Ref, s: f32) -> i32;
    fn AXUIElementCopyAttributeValue(e: Ref, name: Ref, out: *mut Ref) -> i32;
    fn AXUIElementPerformAction(e: Ref, action: Ref) -> i32;
}
#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFRelease(r: Ref);
    fn CFGetTypeID(r: Ref) -> usize;
    fn CFArrayGetTypeID() -> usize;
    fn CFStringGetTypeID() -> usize;
    fn CFArrayGetCount(a: Ref) -> isize;
    fn CFArrayGetValueAtIndex(a: Ref, i: isize) -> Ref;
    fn CFStringCreateWithCString(alloc: Ref, s: *const c_char, enc: u32) -> Ref;
    fn CFStringGetCString(s: Ref, buf: *mut c_char, n: isize, enc: u32) -> u8;
}
const UTF8: u32 = 0x0800_0100;

/// an owned Core Foundation object
struct Own(Ref);
impl Drop for Own {
    fn drop(&mut self) {
        if !self.0.is_null() {
            unsafe { CFRelease(self.0) }
        }
    }
}
fn get(e: Ref, name: &str) -> Option<Own> {
    unsafe {
        let c = CString::new(name).ok()?;
        let key = Own(CFStringCreateWithCString(std::ptr::null(), c.as_ptr(), UTF8));
        let mut out: Ref = std::ptr::null();
        (AXUIElementCopyAttributeValue(e, key.0, &mut out) == 0 && !out.is_null()).then(|| Own(out))
    }
}
/// calls f with every child (they live as long as the array does)
fn each(e: Ref, f: &mut dyn FnMut(Ref)) {
    if let Some(a) = get(e, "AXChildren") {
        unsafe {
            if CFGetTypeID(a.0) == CFArrayGetTypeID() {
                for i in 0..CFArrayGetCount(a.0) {
                    f(CFArrayGetValueAtIndex(a.0, i));
                }
            }
        }
    }
}
fn text(e: Ref, name: &str) -> String {
    get(e, name).map_or(String::new(), |s| unsafe {
        let mut b = [0 as c_char; 256];
        if CFGetTypeID(s.0) == CFStringGetTypeID() && CFStringGetCString(s.0, b.as_mut_ptr(), 256, UTF8) != 0 { CStr::from_ptr(b.as_ptr()).to_string_lossy().into_owned() } else { String::new() }
    })
}
fn pid(name: &str) -> Option<i32> {
    let o = std::process::Command::new("pgrep").args(["-x", name]).output().ok()?;
    String::from_utf8_lossy(&o.stdout).lines().next()?.trim().parse().ok()
}
/// One of macOS's own menu bar items ("wifi", "battery", "clock"): how it describes itself ("Wi‑Fi, connected, 3 bars", in the
/// system's language). press = click it, as with the mouse. None = not in the menu bar (or no Accessibility permission).
pub fn menu_extra(which: &str, press: bool) -> Option<String> {
    let want = format!("com.apple.menuextra.{which}");
    let pid = pid("ControlCenter")?;
    unsafe {
        if AXIsProcessTrusted() == 0 {
            return None;
        }
        let app = Own(AXUIElementCreateApplication(pid));
        AXUIElementSetMessagingTimeout(app.0, 1.5);
        let bar = get(app.0, "AXExtrasMenuBar")?;
        let mut found = None;
        each(bar.0, &mut |item| {
            if found.is_none() && text(item, "AXIdentifier") == want {
                found = Some(text(item, "AXDescription"));
                if press {
                    let name = Own(CFStringCreateWithCString(std::ptr::null(), c"AXPress".as_ptr(), UTF8));
                    // (a menu that stays open can make this run into the timeout; it was pressed all the same)
                    AXUIElementPerformAction(item, name.0);
                }
            }
        });
        found
    }
}
