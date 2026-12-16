fn main() {
    #[cfg(target_os = "macos")]
    {
        println!("cargo:rerun-if-changed=src/mirror.m");
        println!("cargo:rerun-if-changed=src/front.m");
        println!("cargo:rerun-if-changed=src/drag.m");
        println!("cargo:rerun-if-changed=src/stick.m");
        println!("cargo:rerun-if-changed=src/usage.m");
        cc::Build::new().file("src/mirror.m").file("src/front.m").file("src/drag.m").file("src/stick.m").file("src/usage.m").flag("-fobjc-arc").compile("tpmirror");
        for f in ["AVFoundation", "AppKit", "CoreMedia", "CoreMediaIO", "QuartzCore", "ImageIO"] {
            println!("cargo:rustc-link-lib=framework={f}");
        }
    }
    tauri_build::build()
}
