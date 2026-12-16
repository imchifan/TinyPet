// 小表情 (memes.rs): fetching pictures and putting one on the clipboard.
#import <AppKit/AppKit.h>
#import <ImageIO/ImageIO.h>

// One session for all of them: the site is far away (~0.5 s before the first byte), and over one kept HTTP/2 connection a whole page comes as fast as one picture.
// Writes the file only when it is a whole PNG. `done` is called once, on some thread.
void tp_fetch(const char *url, const char *path, void (*done)(void *, int), void *ctx) {
  static NSURLSession *s;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    NSURLSessionConfiguration *c = NSURLSessionConfiguration.ephemeralSessionConfiguration; // (no cookies, nothing kept but our own files)
    c.HTTPAdditionalHeaders = @{@"User-Agent" : @"desktop-pet-widget/1.0 (personal use)"};
    c.HTTPCookieAcceptPolicy = NSHTTPCookieAcceptPolicyNever;
    c.HTTPMaximumConnectionsPerHost = 4;
    c.timeoutIntervalForRequest = 15;
    c.timeoutIntervalForResource = 30;
    c.URLCache = nil;
    s = [NSURLSession sessionWithConfiguration:c];
  });
  NSString *to = @(path);
  [[s dataTaskWithURL:[NSURL URLWithString:@(url)]
      completionHandler:^(NSData *d, NSURLResponse *r, NSError *e) {
        const unsigned char png[4] = {0x89, 'P', 'N', 'G'};
        BOOL ok = !e && [(NSHTTPURLResponse *)r statusCode] == 200 && d.length > 60 && d.length < 2000000 && !memcmp(d.bytes, png, 4) && [d writeToFile:to atomically:YES];
        done(ctx, ok ? 1 : e ? 0 : -1);
      }] resume];
}

// A sticker out of a picture: a GIF with a see-through ground. WeChat flattens a PNG onto white when it is pasted, but takes a GIF as a sticker and leaves it as
// it is (user: 粘贴出来的表情有白色的底，能不能消掉). A GIF knows only "there" or "not there", so half-clear edge pixels become one or the other, in their own colour;
// two equal frames, because a single one may be taken for an ordinary picture. Pictures of 64 px are made twice as big. 1 = done
int tp_sticker(const char *from, const char *to) {
  @autoreleasepool {
    NSBitmapImageRep *src = [NSBitmapImageRep imageRepWithData:[NSData dataWithContentsOfFile:@(from)]];
    if (!src.CGImage) return 0;
    size_t k = src.pixelsWide < 100 ? 2 : 1, w = src.pixelsWide * k, h = src.pixelsHigh * k;
    if (!w || !h || w > 1024 || h > 1024) return 0;
    CGColorSpaceRef rgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGContextRef c = CGBitmapContextCreate(NULL, w, h, 8, w * 4, rgb, (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
    CGColorSpaceRelease(rgb);
    if (!c) return 0;
    CGContextSetInterpolationQuality(c, kCGInterpolationHigh);
    CGContextDrawImage(c, CGRectMake(0, 0, w, h), src.CGImage);
    unsigned char *p = CGBitmapContextGetData(c);
    for (size_t i = 0; i < w * h; i++, p += 4) {
      unsigned a = p[3];
      if (a < 110) p[0] = p[1] = p[2] = p[3] = 0;
      else if (a < 255) {
        for (int j = 0; j < 3; j++) p[j] = (unsigned char)MIN(255u, p[j] * 255u / a);
        p[3] = 255;
      }
    }
    CGImageRef img = CGBitmapContextCreateImage(c);
    CGContextRelease(c);
    NSString *tmp = [@(to) stringByAppendingString:@".part"];
    CGImageDestinationRef d = CGImageDestinationCreateWithURL((__bridge CFURLRef)[NSURL fileURLWithPath:tmp], CFSTR("com.compuserve.gif"), 2, NULL);
    BOOL ok = NO;
    if (img && d) {
      CGImageDestinationSetProperties(d, (__bridge CFDictionaryRef) @{(id)kCGImagePropertyGIFDictionary : @{(id)kCGImagePropertyGIFLoopCount : @0}});
      NSDictionary *one = @{(id)kCGImagePropertyGIFDictionary : @{(id)kCGImagePropertyGIFDelayTime : @1.0}};
      CGImageDestinationAddImage(d, img, (__bridge CFDictionaryRef)one);
      CGImageDestinationAddImage(d, img, (__bridge CFDictionaryRef)one);
      ok = CGImageDestinationFinalize(d);
    }
    if (d) CFRelease(d);
    if (img) CGImageRelease(img);
    // (ImageIO calls it GIF87a although only 89a knows clear pixels)
    NSFileHandle *f = ok ? [NSFileHandle fileHandleForWritingAtPath:tmp] : nil;
    [f seekToOffset:4 error:nil];
    [f writeData:[@"9" dataUsingEncoding:NSASCIIStringEncoding] error:nil];
    [f closeAndReturnError:nil];
    return ok && rename(tmp.fileSystemRepresentation, to) == 0;
  }
}

// main thread. The file itself (what WeChat, QQ and Finder take) and the GIF's data (what editors take). No PNG beside it: WeChat might take that. 1 = done
int tp_copy_picture(const char *path) {
  NSURL *u = [NSURL fileURLWithPath:@(path)];
  NSData *d = [NSData dataWithContentsOfURL:u];
  if (!d.length) return 0;
  NSPasteboardItem *it = [NSPasteboardItem new];
  [it setString:u.absoluteString forType:NSPasteboardTypeFileURL];
  [it setData:d forType:@"com.compuserve.gif"];
  NSPasteboard *b = NSPasteboard.generalPasteboard;
  [b clearContents];
  return [b writeObjects:@[ it ]] ? 1 : 0;
}

// ⌘C (input.rs): how many times the clipboard has changed. Only this number: what is on it is not looked at
long tp_clip_count(void) {
  @autoreleasepool {
    return (long)NSPasteboard.generalPasteboard.changeCount;
  }
}

// 签名生成器 (sign.rs): the PNG as it is, so that its ground stays see-through wherever it is pasted. 1 = done
int tp_copy_png(const unsigned char *bytes, size_t len) {
  @autoreleasepool {
    NSData *d = [NSData dataWithBytes:bytes length:len];
    if (![NSBitmapImageRep imageRepWithData:d]) return 0;
    __block BOOL ok = NO;
    void (^put)(void) = ^{
      NSPasteboard *p = NSPasteboard.generalPasteboard;
      [p clearContents];
      ok = [p setData:d forType:NSPasteboardTypePNG];
    };
    if (NSThread.isMainThread) put();
    else dispatch_sync(dispatch_get_main_queue(), put);
    return ok ? 1 : 0;
  }
}
