// What is in front: a game, a film / a presentation on the whole screen, or neither. Only the app's own description (its name, place and App Store
// category) and the size of its windows are looked at, never their content.
#import <AppKit/AppKit.h>

static BOOL has(NSString *s, NSArray<NSString *> *parts) {
  for (NSString *p in parts)
    if ([s rangeOfString:p options:NSCaseInsensitiveSearch].location != NSNotFound) return YES;
  return NO;
}

// does one of its windows cover a whole display?
static BOOL covers(pid_t pid) {
  CGDirectDisplayID ids[8];
  uint32_t n = 0;
  CGGetActiveDisplayList(8, ids, &n);
  NSArray *all = CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, kCGNullWindowID));
  for (NSDictionary *w in all) {
    if ([w[(id)kCGWindowOwnerPID] intValue] != pid) continue;
    CGRect r;
    if (!CGRectMakeWithDictionaryRepresentation((__bridge CFDictionaryRef)w[(id)kCGWindowBounds], &r)) continue;
    for (uint32_t i = 0; i < n; i++) {
      CGRect d = CGDisplayBounds(ids[i]);
      // (a full-screen window may leave out the strip beside the camera)
      if (r.size.width >= d.size.width - 1 && r.size.height >= d.size.height - 40) return YES;
    }
  }
  return NO;
}

int tp_kind(const char *bid, const char *path, const char *category) {
  NSString *b = @(bid), *p = @(path), *c = @(category);
  // the shops and launchers are not the game
  if (has(b, @[ @"com.valvesoftware.steam", @"com.epicgames.EpicGamesLauncher", @"net.battle.app", @"com.riotgames.RiotGames.RiotClient", @"com.tinypet" ]) && !has(p, @[ @"/steamapps/common/" ])) return 0;
  if ([c hasSuffix:@"games"]) return 1;
  if (has(p, @[ @"/steamapps/common/", @"minecraft", @"/Epic Games/", @"/GOG Games/" ])) return 1;
  if (has(b, @[ @"com.riotgames.", @"com.blizzard.", @"com.mojang.", @"net.minecraft", @"com.roblox.", @"com.mihoyo.", @"com.hypergryph.", @"com.netease.game", @"com.nvidia.gfnpc", @"org.openemu", @"org.ryujinx", @"org.libretro" ])) return 1;
  if ([c hasSuffix:@".video"] || [c hasSuffix:@".entertainment"] ||
      has(b, @[ @"com.colliderli.iina", @"org.videolan.vlc", @"com.apple.QuickTimePlayerX", @"com.apple.TV", @"com.apple.iWork.Keynote", @"com.microsoft.Powerpoint", @"tv.danmaku", @"com.tencent.tenvideo", @"com.iqiyi", @"com.youku" ])) return 2;
  return 0;
}

// main thread. 1 = a game, 2 = a film or a presentation that fills the screen, 0 = neither; its pid in *pid
int tp_front(int *pid) {
  NSRunningApplication *a = NSWorkspace.sharedWorkspace.frontmostApplication;
  *pid = a ? a.processIdentifier : 0;
  if (!a || a.processIdentifier == NSProcessInfo.processInfo.processIdentifier) return 0;
  NSString *cat = a.bundleURL ? [[NSBundle bundleWithURL:a.bundleURL] objectForInfoDictionaryKey:@"LSApplicationCategoryType"] : nil;
  NSString *path = a.executableURL.path ?: a.bundleURL.path;
  int k = tp_kind((a.bundleIdentifier ?: @"").UTF8String, (path ?: @"").UTF8String, [cat isKindOfClass:NSString.class] ? cat.UTF8String : "");
  return k == 2 && !covers(a.processIdentifier) ? 0 : k;
}

// where an app lies, wherever the user has put it (LaunchServices knows); 0 = there is none
int tp_app_path(const char *bid, char *out, size_t len) {
  @autoreleasepool {
    NSURL *u = [NSWorkspace.sharedWorkspace URLForApplicationWithBundleIdentifier:@(bid)];
    return u && [u.path getFileSystemRepresentation:out maxLength:len] ? 1 : 0;
  }
}
