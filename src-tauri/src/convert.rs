//! Format conversion for files dropped on G娘 (user: Word → PDF, SVG → PDF…, based on open-source converters).
//!
//! For every source → target pair the best tool that is there is used:
//! 1. an open-source converter, when installed: LibreOffice (office documents, spreadsheets, slides), pandoc (Markdown
//!    and friends), librsvg's `rsvg-convert` (SVG), ImageMagick (images incl. WebP / AVIF / ICO), FFmpeg (audio, video, GIF);
//! 2. otherwise what macOS has built in: `textutil` (Word / RTF / HTML / text), Cocoa's text system printed to PDF
//!    (Word / RTF / HTML → PDF), NSImage (SVG → PDF / PNG, vector PDF), PDFKit (PDF → PNG pages / text), `sips` (images),
//!    `afconvert` (audio), `avconvert` (video);
//! 3. otherwise the target is listed as needing that open-source tool, with its official site.
//! Outputs go next to the originals under a free name; nothing is overwritten or deleted. Nothing is ever downloaded.

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use serde::Serialize;

// ---------------------------------------------------------------- the tools

struct Tools {
    soffice: Option<PathBuf>,
    pandoc: Option<PathBuf>,
    rsvg: Option<PathBuf>,
    magick: Option<PathBuf>,
    ffmpeg: Option<PathBuf>,
}

fn which(names: &[&str], extra: &[&str]) -> Option<PathBuf> {
    let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
    let mut dirs: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    dirs.extend(["/opt/homebrew/bin", "/usr/local/bin", "/opt/local/bin"].map(PathBuf::from));
    dirs.push(home.join(".local/bin"));
    // the Codex desktop app keeps open-source helpers (a headless LibreOffice, poppler…) in its runtime folder
    if let Ok(rd) = std::fs::read_dir(home.join(".cache/codex-runtimes")) {
        for e in rd.flatten() {
            dirs.push(e.path().join("dependencies/bin/override"));
            dirs.push(e.path().join("dependencies/bin/fallback"));
        }
    }
    extra.iter().map(PathBuf::from).chain(names.iter().flat_map(|n| dirs.iter().map(move |d| d.join(n)))).find(|p| p.is_file())
}

fn tools() -> Tools {
    let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
    let lo_user = home.join("Applications/LibreOffice.app/Contents/MacOS/soffice").display().to_string();
    Tools {
        soffice: which(&["soffice", "libreoffice"], &["/Applications/LibreOffice.app/Contents/MacOS/soffice", &lo_user]),
        pandoc: which(&["pandoc"], &[]),
        rsvg: which(&["rsvg-convert"], &[]),
        magick: which(&["magick"], &[]),
        ffmpeg: which(&["ffmpeg"], &[]),
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolInfo {
    name: &'static str,
    /// where it was found, when it came with the Codex app
    note: &'static str,
    what: &'static str,
    found: bool,
    url: &'static str,
    brew: &'static str,
}

/// which open-source converters are installed (shown in 设置 so you know what to add)
#[tauri::command]
pub fn convert_tools() -> Vec<ToolInfo> {
    let t = tools();
    let codex = |p: &Option<PathBuf>| if p.as_ref().is_some_and(|p| p.to_string_lossy().contains("codex-runtimes")) { "Codex 自带" } else { "" };
    vec![
        ToolInfo { name: "LibreOffice", note: codex(&t.soffice), what: "Word / Excel / PPT / Pages 以外的办公文档 → PDF，排版最准", found: t.soffice.is_some(), url: "https://www.libreoffice.org/download/download-libreoffice/", brew: "brew install --cask libreoffice" },
        ToolInfo { name: "pandoc", note: codex(&t.pandoc), what: "Markdown ↔ Word / HTML / EPUB", found: t.pandoc.is_some(), url: "https://pandoc.org/installing.html", brew: "brew install pandoc" },
        ToolInfo { name: "librsvg（rsvg-convert）", note: codex(&t.rsvg), what: "SVG → PDF / PNG，渲染最准", found: t.rsvg.is_some(), url: "https://wiki.gnome.org/Projects/LibRsvg", brew: "brew install librsvg" },
        ToolInfo { name: "ImageMagick", note: codex(&t.magick), what: "图片 → WebP / AVIF / ICO 等更多格式", found: t.magick.is_some(), url: "https://imagemagick.org/script/download.php", brew: "brew install imagemagick" },
        ToolInfo { name: "FFmpeg", note: codex(&t.ffmpeg), what: "音视频 → MP3 / GIF / WebM 等", found: t.ffmpeg.is_some(), url: "https://ffmpeg.org/download.html", brew: "brew install ffmpeg" },
    ]
}

// ---------------------------------------------------------------- what can become what

#[derive(Clone, Copy, PartialEq)]
enum Kind {
    Doc,
    Markdown,
    Office,
    Svg,
    Image,
    Pdf,
    Audio,
    Video,
    Other,
}

fn ext_of(p: &Path) -> String {
    p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default()
}
fn kind(ext: &str) -> Kind {
    match ext {
        "docx" | "doc" | "rtf" | "rtfd" | "odt" | "html" | "htm" | "txt" | "webarchive" | "wordml" => Kind::Doc,
        "md" | "markdown" => Kind::Markdown,
        "xlsx" | "xls" | "ods" | "csv" | "pptx" | "ppt" | "odp" | "key" | "pages" | "numbers" => Kind::Office,
        "svg" => Kind::Svg,
        "png" | "jpg" | "jpeg" | "heic" | "heif" | "tif" | "tiff" | "gif" | "bmp" | "webp" | "avif" => Kind::Image,
        "pdf" => Kind::Pdf,
        "mp3" | "wav" | "m4a" | "aac" | "aif" | "aiff" | "flac" | "caf" | "ogg" | "opus" => Kind::Audio,
        "mov" | "mp4" | "m4v" | "avi" | "mkv" | "webm" => Kind::Video,
        _ => Kind::Other,
    }
}

/// a way to make `fmt` from this kind of file: which tool, or the open-source tool it would need
#[derive(Clone, Copy, PartialEq)]
enum Via {
    Soffice,
    Pandoc,
    Rsvg,
    Magick,
    Ffmpeg,
    TextPrint,
    Textutil,
    NsImage,
    PdfKit,
    Sips,
    Afconvert,
    Avconvert,
    Need(&'static str),
}
impl Via {
    fn label(self) -> &'static str {
        match self {
            Via::Soffice => "LibreOffice",
            Via::Pandoc => "pandoc",
            Via::Rsvg => "librsvg",
            Via::Magick => "ImageMagick",
            Via::Ffmpeg => "FFmpeg",
            Via::TextPrint | Via::Textutil | Via::NsImage | Via::PdfKit | Via::Sips | Via::Afconvert | Via::Avconvert => "系统自带",
            Via::Need(n) => n,
        }
    }
}

fn via(k: Kind, from: &str, fmt: &str, t: &Tools) -> Option<Via> {
    use Via::*;
    let so = |b: Via| if t.soffice.is_some() { Soffice } else { b };
    Some(match (k, fmt) {
        (Kind::Doc, "pdf") => so(TextPrint),
        (Kind::Doc, "docx" | "odt" | "rtf" | "txt" | "html") if from != fmt && !(fmt == "html" && from == "htm") => Textutil,
        (Kind::Markdown, "pdf" | "docx" | "html" | "odt" | "epub") => if t.pandoc.is_some() { Pandoc } else { Need("pandoc") },
        (Kind::Office, "pdf") => if t.soffice.is_some() { Soffice } else { Need("LibreOffice") },
        (Kind::Office, "xlsx" | "csv") if matches!(from, "xls" | "ods" | "csv" | "xlsx" | "numbers") && from != fmt => if t.soffice.is_some() { Soffice } else { Need("LibreOffice") },
        (Kind::Office, "pptx") if matches!(from, "ppt" | "odp" | "key") => if t.soffice.is_some() { Soffice } else { Need("LibreOffice") },
        (Kind::Office, "docx") if from == "pages" => if t.soffice.is_some() { Soffice } else { Need("LibreOffice") },
        (Kind::Svg, "pdf" | "png") => if t.rsvg.is_some() { Rsvg } else { NsImage },
        (Kind::Image, "png" | "jpg" | "heic" | "tiff" | "pdf") if from != fmt && !(fmt == "jpg" && from == "jpeg") && !(fmt == "tiff" && from == "tif") => Sips,
        (Kind::Image, "webp" | "avif" | "ico") if from != fmt => if t.magick.is_some() { Magick } else { Need("ImageMagick") },
        (Kind::Pdf, "png") => PdfKit,
        (Kind::Pdf, "txt") => PdfKit,
        // the headless LibreOffice in Codex has no PDF import (it read the PDF as text), so: PDFKit text → textutil Word
        (Kind::Pdf, "docx") => PdfKit,
        (Kind::Audio, "m4a" | "wav" | "aiff" | "flac") if from != fmt => if t.ffmpeg.is_some() { Ffmpeg } else { Afconvert },
        (Kind::Audio, "mp3" | "ogg") if from != fmt => if t.ffmpeg.is_some() { Ffmpeg } else { Need("FFmpeg") },
        (Kind::Video, "mp4") if from != "mp4" => if t.ffmpeg.is_some() { Ffmpeg } else { Avconvert },
        (Kind::Video, "m4a") => if t.ffmpeg.is_some() { Ffmpeg } else { Avconvert },
        (Kind::Video, "mp3" | "gif" | "webm") if from != fmt => if t.ffmpeg.is_some() { Ffmpeg } else { Need("FFmpeg") },
        _ => return None,
    })
}

const FORMATS: [(&str, &str); 22] = [
    ("pdf", "PDF"), ("docx", "Word"), ("odt", "ODT"), ("rtf", "RTF"), ("txt", "纯文本"), ("html", "网页"), ("epub", "EPUB"),
    ("xlsx", "Excel"), ("csv", "CSV"), ("pptx", "PPT"),
    ("png", "PNG"), ("jpg", "JPG"), ("heic", "HEIC"), ("tiff", "TIFF"), ("webp", "WebP"), ("avif", "AVIF"), ("ico", "ICO"),
    ("mp4", "MP4"), ("gif", "GIF"), ("m4a", "M4A"), ("mp3", "MP3"), ("wav", "WAV"),
];
const MORE: [(&str, &str); 4] = [("aiff", "AIFF"), ("flac", "FLAC"), ("ogg", "OGG"), ("webm", "WebM")];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    fmt: &'static str,
    label: &'static str,
    /// the tool that will do it ("系统自带" for macOS's own), or the one it needs
    via: &'static str,
    ok: bool,
}

/// the formats the dropped files can all become
#[tauri::command]
pub fn convert_options(paths: Vec<String>) -> Vec<Target> {
    let t = tools();
    let files: Vec<PathBuf> = paths.iter().map(PathBuf::from).collect();
    let mut out = Vec::new();
    for (fmt, label) in FORMATS.iter().chain(MORE.iter()) {
        let vias: Vec<Option<Via>> = files.iter().map(|p| { let e = ext_of(p); via(kind(&e), &e, fmt, &t) }).collect();
        if files.is_empty() || vias.iter().any(Option::is_none) {
            continue;
        }
        let need = vias.iter().flatten().find(|v| matches!(v, Via::Need(_)));
        let shown = need.or(vias.iter().flatten().find(|v| !matches!(v, Via::TextPrint | Via::Textutil | Via::NsImage | Via::PdfKit | Via::Sips | Via::Afconvert | Via::Avconvert))).or(vias[0].as_ref());
        out.push(Target { fmt, label, via: shown.map(|v| v.label()).unwrap_or(""), ok: need.is_none() });
    }
    out
}

// ---------------------------------------------------------------- doing it

fn free(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let mut p = dir.join(format!("{stem}.{ext}"));
    let mut i = 2;
    while p.exists() {
        p = dir.join(format!("{stem} {i}.{ext}"));
        i += 1;
    }
    p
}
fn ok(cmd: &mut Command, what: &str) -> Result<(), String> {
    let out = cmd.stdin(Stdio::null()).output().map_err(|e| format!("{what}：{e}"))?;
    if out.status.success() {
        return Ok(());
    }
    let err = String::from_utf8_lossy(&out.stderr);
    let line = err.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("").trim().chars().take(120).collect::<String>();
    Err(if line.is_empty() { format!("{what}转换失败") } else { format!("{what}：{line}") })
}
fn jxa(script: &str, args: &[&str]) -> Result<String, String> {
    let out = Command::new("osascript").args(["-l", "JavaScript", "-e", script]).args(args).stdin(Stdio::null()).output().map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().chars().take(160).collect());
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_owned())
}

/// Cocoa's text system reads Word / RTF / HTML / text / ODT and prints it to a paginated A4-ish PDF
const TEXT_TO_PDF: &str = r#"
ObjC.import('AppKit');
function run(argv) {
  const attr = $.NSAttributedString.alloc.initWithURLOptionsDocumentAttributesError($.NSURL.fileURLWithPath(argv[0]), $({}), null, null);
  if (!attr || attr.isNil()) throw new Error('读不出这个文档');
  const pi = $.NSPrintInfo.sharedPrintInfo.copy;
  pi.jobDisposition = $.NSPrintSaveJob;
  pi.dictionary.setObjectForKey($.NSURL.fileURLWithPath(argv[1]), $.NSPrintJobSavingURL);
  pi.topMargin = 56; pi.bottomMargin = 56; pi.leftMargin = 56; pi.rightMargin = 56;
  pi.horizontalPagination = $.NSPrintingPaginationModeFit;
  pi.verticallyCentered = false;
  const W = pi.paperSize.width - 112;
  const tv = $.NSTextView.alloc.initWithFrame($.NSMakeRect(0, 0, W, 10));
  tv.textStorage.setAttributedString(attr);
  tv.layoutManager.ensureLayoutForTextContainer(tv.textContainer);
  const h = tv.layoutManager.usedRectForTextContainer(tv.textContainer).size.height;
  tv.setFrame($.NSMakeRect(0, 0, W, Math.max(h + 20, 10)));
  const op = $.NSPrintOperation.printOperationWithViewPrintInfo(tv, pi);
  op.showsPrintPanel = false; op.showsProgressPanel = false;
  return op.runOperation ? 'ok' : 'fail';
}"#;

/// NSImage draws SVG as vectors: a vector PDF page of the SVG's size, or a PNG at 2×
const SVG_OUT: &str = r#"
ObjC.import('AppKit');
function run(argv) {
  const img = $.NSImage.alloc.initWithContentsOfFile(argv[0]);
  if (!img || img.isNil()) throw new Error('读不出这个 SVG');
  const sz = img.size;
  if (argv[2] === 'pdf') {
    const v = $.NSImageView.alloc.initWithFrame($.NSMakeRect(0, 0, sz.width, sz.height));
    v.imageScaling = $.NSImageScaleAxesIndependently;
    v.image = img;
    return v.dataWithPDFInsideRect(v.bounds).writeToFileAtomically(argv[1], true) ? 'ok' : 'fail';
  }
  const w = Math.round(sz.width * 2), h = Math.round(sz.height * 2);
  const rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(null, w, h, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0);
  $.NSGraphicsContext.saveGraphicsState;
  $.NSGraphicsContext.currentContext = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep);
  img.drawInRect($.NSMakeRect(0, 0, w, h));
  $.NSGraphicsContext.restoreGraphicsState;
  return rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({})).writeToFileAtomically(argv[1], true) ? 'ok' : 'fail';
}"#;

/// PDFKit: every page as a PNG (2×), or all the text. argv: pdf, output base (no extension), 'png' | 'txt'
const PDF_OUT: &str = r#"
ObjC.import('AppKit'); ObjC.import('PDFKit');
function run(argv) {
  const doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(argv[0]));
  if (!doc || doc.isNil()) throw new Error('读不出这个 PDF');
  if (argv[2] === 'txt') {
    const s = doc.string;
    if (!s || s.isNil()) throw new Error('这个 PDF 里没有文字（可能是扫描件）');
    s.writeToFileAtomicallyEncodingError(argv[1] + '.txt', true, $.NSUTF8StringEncoding, null);
    return argv[1] + '.txt';
  }
  const n = doc.pageCount, outs = [];
  for (let i = 0; i < n && i < 200; i++) {
    const p = doc.pageAtIndex(i), b = p.boundsForBox($.kPDFDisplayBoxMediaBox);
    const img = p.thumbnailOfSizeForBox($.NSMakeSize(b.size.width * 2, b.size.height * 2), $.kPDFDisplayBoxMediaBox);
    const rep = $.NSBitmapImageRep.imageRepWithData(img.TIFFRepresentation);
    const f = n > 1 ? argv[1] + '-第' + (i + 1) + '页.png' : argv[1] + '.png';
    rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({})).writeToFileAtomically(f, true);
    outs.push(f);
  }
  return outs.join('\n');
}"#;

/// LibreOffice headless into a temp folder (its own profile, so an open LibreOffice doesn't get in the way), then moved
fn soffice(bin: &Path, src: &Path, filter: &str, fmt: &str, out: &Path) -> Result<(), String> {
    let tmp = std::env::temp_dir().join(format!("TinyPet-lo-{}", std::process::id()));
    let _ = std::fs::create_dir_all(&tmp);
    let profile = format!("-env:UserInstallation=file://{}", std::env::temp_dir().join("TinyPet-lo-profile").display());
    let mut c = Command::new(bin);
    c.args(["--headless", "--norestore", &profile]);
    c.args(["--convert-to", filter, "--outdir"]).arg(&tmp).arg(src);
    ok(&mut c, "LibreOffice")?;
    let made = tmp.join(format!("{}.{fmt}", src.file_stem().unwrap_or_default().to_string_lossy()));
    if !made.exists() {
        return Err("LibreOffice 没有生成文件".into());
    }
    std::fs::rename(&made, out).or_else(|_| std::fs::copy(&made, out).map(|_| ())).map_err(|e| e.to_string())
}

fn convert_one(src: &Path, fmt: &str, t: &Tools) -> Result<Vec<PathBuf>, String> {
    let e = ext_of(src);
    let k = kind(&e);
    let v = via(k, &e, fmt, t).ok_or_else(|| format!("{} 转不了 {}", e.to_uppercase(), fmt.to_uppercase()))?;
    let dir = src.parent().unwrap_or(Path::new("/"));
    let stem = src.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_else(|| "转换".into());
    let out = free(dir, &stem, fmt);
    let s = src.display().to_string();
    let o = out.display().to_string();
    match v {
        Via::Need(n) => return Err(format!("需要先装开源工具 {n}")),
        Via::Soffice => {
            let filter = match (k, fmt) {
                (Kind::Office, "pdf") if matches!(e.as_str(), "xlsx" | "xls" | "ods" | "csv" | "numbers") => "pdf:calc_pdf_Export",
                (Kind::Office, "pdf") if matches!(e.as_str(), "pptx" | "ppt" | "odp" | "key") => "pdf:impress_pdf_Export",
                (_, "pdf") => "pdf:writer_pdf_Export",
                (_, "docx") => "docx:MS Word 2007 XML",
                (_, "xlsx") => "xlsx:Calc MS Excel 2007 XML",
                (_, "pptx") => "pptx:Impress MS PowerPoint 2007 XML",
                (_, "csv") => "csv:Text - txt - csv (StarCalc):44,34,76",
                _ => fmt,
            };
            soffice(t.soffice.as_deref().unwrap(), src, filter, fmt, &out)?;
        }
        Via::Pandoc => {
            if fmt == "pdf" {
                // pandoc → standalone HTML, then the built-in text printer makes the PDF (no LaTeX needed)
                let html = std::env::temp_dir().join(format!("TinyPet-{}.html", std::process::id()));
                ok(Command::new(t.pandoc.as_deref().unwrap()).arg(src).args(["-s", "-o"]).arg(&html), "pandoc")?;
                jxa(TEXT_TO_PDF, &[&html.display().to_string(), &o])?;
                let _ = std::fs::remove_file(&html);
            } else {
                ok(Command::new(t.pandoc.as_deref().unwrap()).arg(src).arg("-o").arg(&out), "pandoc")?;
            }
        }
        Via::Rsvg => ok(Command::new(t.rsvg.as_deref().unwrap()).args(["-f", fmt]).args(if fmt == "png" { vec!["-z", "2"] } else { vec![] }).arg("-o").arg(&out).arg(src), "rsvg-convert")?,
        Via::Magick => ok(Command::new(t.magick.as_deref().unwrap()).arg(src).arg(&out), "ImageMagick")?,
        Via::Ffmpeg => {
            let mut c = Command::new(t.ffmpeg.as_deref().unwrap());
            c.args(["-hide_banner", "-loglevel", "error", "-y", "-i"]).arg(src);
            match fmt {
                "gif" => { c.args(["-vf", "fps=12,scale=480:-1:flags=lanczos"]); }
                "mp3" => { c.args(["-vn", "-q:a", "2"]); }
                "m4a" => { c.args(["-vn", "-c:a", "aac", "-b:a", "192k"]); }
                "mp4" => { c.args(["-c:v", "libx264", "-crf", "22", "-preset", "medium", "-c:a", "aac", "-movflags", "+faststart"]); }
                _ => {}
            }
            ok(c.arg(&out), "FFmpeg")?;
        }
        Via::TextPrint => { jxa(TEXT_TO_PDF, &[&s, &o])?; }
        Via::Textutil => {
            let f = match fmt { "txt" => "txt", "html" => "html", "rtf" => "rtf", "odt" => "odt", _ => "docx" };
            ok(Command::new("textutil").args(["-convert", f]).arg(src).arg("-output").arg(&out), "textutil")?;
        }
        Via::NsImage => { jxa(SVG_OUT, &[&s, &o, fmt])?; }
        Via::PdfKit if fmt == "docx" => {
            // text only (PDFKit), then textutil makes the Word file; the temp text goes away
            let tmp = std::env::temp_dir().join(format!("TinyPet-pdf-{}", std::process::id()));
            let txt = jxa(PDF_OUT, &[&s, &tmp.display().to_string(), "txt"])?;
            let r = ok(Command::new("textutil").args(["-convert", "docx", "-inputencoding", "UTF-8"]).arg(&txt).arg("-output").arg(&out), "textutil");
            let _ = std::fs::remove_file(&txt);
            r?;
        }
        Via::PdfKit => {
            let base = dir.join(&stem);
            let base = if fmt == "txt" { free(dir, &stem, "txt").with_extension("") } else { base };
            let made = jxa(PDF_OUT, &[&s, &base.display().to_string(), fmt])?;
            return Ok(made.lines().map(PathBuf::from).collect());
        }
        Via::Sips => {
            let f = match fmt { "jpg" => "jpeg", other => other };
            ok(Command::new("sips").args(["-s", "format", f]).arg(src).arg("--out").arg(&out), "sips")?;
        }
        Via::Afconvert => {
            let (f, d) = match fmt { "m4a" => ("m4af", "aac"), "wav" => ("WAVE", "LEI16"), "aiff" => ("AIFF", "BEI16"), _ => ("flac", "flac") };
            ok(Command::new("afconvert").args(["-f", f, "-d", d]).arg(src).arg(&out), "afconvert")?;
        }
        Via::Avconvert => {
            let preset = if fmt == "m4a" { "PresetAppleM4A" } else { "PresetHighestQuality" };
            ok(Command::new("avconvert").args(["--source", &s, "--preset", preset, "--output", &o]), "avconvert")?;
        }
    }
    if !out.exists() {
        return Err("没有生成文件".into());
    }
    Ok(vec![out])
}

/// convert every file to `fmt`; the results are shown in Finder
#[tauri::command]
pub async fn convert_files(paths: Vec<String>, fmt: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let t = tools();
        let mut made = Vec::new();
        let mut errs = Vec::new();
        for p in &paths {
            let src = PathBuf::from(p);
            if !src.exists() {
                errs.push(format!("{} 不见了", src.file_name().unwrap_or_default().to_string_lossy()));
                continue;
            }
            match convert_one(&src, &fmt, &t) {
                Ok(v) => made.extend(v),
                Err(e) => errs.push(format!("{}：{e}", src.file_name().unwrap_or_default().to_string_lossy())),
            }
        }
        if let Some(last) = made.last() {
            let _ = Command::new("open").arg("-R").arg(last).status();
        }
        match (made.len(), errs.first()) {
            (0, Some(e)) => Err(e.clone()),
            (0, None) => Err("没有可转换的文件".into()),
            (n, None) => Ok(format!("转好了 {n} 个文件，放在原文件旁边")),
            (n, Some(e)) => Ok(format!("转好 {n} 个；{e}")),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}
