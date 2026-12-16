// The iPhone on the charging cable, shown inside the big phone (mirror.rs). macOS offers a trusted iPhone's screen as a video device,
// the way QuickTime records it. The picture goes straight from that device into a system video layer that lies UNDER the panel's
// transparent web view: no copies, nothing is stored or sent, and it moves with the window.
#import <AVFoundation/AVFoundation.h>
#import <dlfcn.h>
#import <AppKit/AppKit.h>
#import <CoreMediaIO/CMIOHardware.h>
#import <dlfcn.h>

typedef void (*tp_mirror_cb)(int kind, double a, double b);
enum { TP_DEVICES = 1, TP_LIVE = 2, TP_GONE = 3, TP_AUTH = 4 };

static tp_mirror_cb gCb;
static AVCaptureDeviceDiscoverySession *gFind;
static AVCaptureSession *gSession;
static AVCaptureDeviceInput *gInput;
static NSView *gView;
static AVCaptureVideoPreviewLayer *gLayer;
static dispatch_queue_t gQueue;
static int gRun, gHad = -1, gTries;
static BOOL gLive;

static AVCaptureDevice *phone(void) {
  for (AVCaptureDevice *d in gFind.devices)
    if (d.isConnected && [d.modelID hasPrefix:@"iOS"]) return d;
  return nil;
}

int tp_mirror_connected(void) { return phone() != nil; }
int tp_mirror_auth(void) { return (int)[AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeVideo]; }
// macOS gives the permission to the app that started this one (during development that isn't TinyPet): its name, as the prompt shows it
void tp_mirror_host(char *out, int n) {
  pid_t (*who)(pid_t) = (pid_t (*)(pid_t))dlsym(RTLD_DEFAULT, "responsibility_get_pid_responsible_for_pid");
  pid_t me = getpid(), p = who ? who(me) : me;
  NSString *name = p > 0 ? [NSRunningApplication runningApplicationWithProcessIdentifier:p].localizedName : nil;
  strlcpy(out, (name ?: @"").UTF8String, (size_t)n);
}
void tp_mirror_ask(void) {
  [AVCaptureDevice requestAccessForMediaType:AVMediaTypeVideo completionHandler:^(BOOL ok) {
    dispatch_async(dispatch_get_main_queue(), ^{ gCb(TP_AUTH, ok, 0); });
  }];
}

static void tell_size(void) {
  for (AVCaptureInputPort *p in gInput.ports) {
    CMFormatDescriptionRef f = p.formatDescription;
    if (!f || CMFormatDescriptionGetMediaType(f) == kCMMediaType_Audio) continue;
    CMVideoDimensions d = CMVideoFormatDescriptionGetDimensions(f);
    if (d.width > 0 && d.height > 0) {
      gLive = YES;
      return gCb(TP_LIVE, d.width, d.height);
    }
  }
}

// main thread
void tp_mirror_stop(void) {
  gRun++;
  [gView removeFromSuperview];
  gLayer.session = nil;
  gView = nil;
  gLayer = nil;
  gInput = nil;
  AVCaptureSession *s = gSession;
  gSession = nil;
  if (s) dispatch_async(gQueue, ^{ [s stopRunning]; });
}

static void devices_changed(void) {
  int has = phone() != nil;
  if (has == gHad) return;
  gHad = has;
  if (!has && gSession) tp_mirror_stop();
  gCb(TP_DEVICES, has, 0);
}

@interface TPMirrorWatch : NSObject
@end
@implementation TPMirrorWatch
- (void)observeValueForKeyPath:(NSString *)k ofObject:(id)o change:(NSDictionary *)c context:(void *)x {
  dispatch_async(dispatch_get_main_queue(), ^{ devices_changed(); });
}
@end
static TPMirrorWatch *gWatch;

// main thread, once
void tp_mirror_init(tp_mirror_cb cb) {
  gCb = cb;
  gQueue = dispatch_queue_create("tinypet.mirror", DISPATCH_QUEUE_SERIAL);
  CMIOObjectPropertyAddress a = {kCMIOHardwarePropertyAllowScreenCaptureDevices, kCMIOObjectPropertyScopeGlobal, kCMIOObjectPropertyElementMain};
  UInt32 on = 1;
  CMIOObjectSetPropertyData(kCMIOObjectSystemObject, &a, 0, NULL, sizeof on, &on);
  // (looked up by name: @available needs a runtime library that a release build doesn't link)
  AVCaptureDeviceType const *found = (AVCaptureDeviceType const *)dlsym(RTLD_DEFAULT, "AVCaptureDeviceTypeExternal"); // macOS 14 and later
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
  AVCaptureDeviceType type = found ? *found : AVCaptureDeviceTypeExternalUnknown;
#pragma clang diagnostic pop
  gFind = [AVCaptureDeviceDiscoverySession discoverySessionWithDeviceTypes:@[ type ] mediaType:AVMediaTypeMuxed position:AVCaptureDevicePositionUnspecified];
  gWatch = [TPMirrorWatch new];
  [gFind addObserver:gWatch forKeyPath:@"devices" options:0 context:NULL];
  NSNotificationCenter *nc = NSNotificationCenter.defaultCenter;
  for (NSNotificationName n in @[ AVCaptureDeviceWasConnectedNotification, AVCaptureDeviceWasDisconnectedNotification ])
    [nc addObserverForName:n object:nil queue:NSOperationQueue.mainQueue usingBlock:^(__unused NSNotification *x) { devices_changed(); }];
  // the picture's size: known with the first frame, and again whenever the phone is turned
  [nc addObserverForName:AVCaptureInputPortFormatDescriptionDidChangeNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *x) {
    if (gInput && [gInput.ports containsObject:x.object]) tell_size();
  }];
  [nc addObserverForName:AVCaptureSessionRuntimeErrorNotification object:nil queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *x) {
    if (x.object != gSession) return;
    tp_mirror_stop();
    gCb(TP_GONE, 0, 0);
  }];
  devices_changed();
}

// main thread: opens the phone's screen; TP_LIVE follows with the first picture. 0 = started, 1 = no phone, 2 = not allowed, 3 = refused
static int open_phone(void);
int tp_mirror_start(void) {
  gTries = 0;
  return open_phone();
}
static int open_phone(void) {
  if (gSession) {
    tell_size();
    return 0;
  }
  AVCaptureDevice *d = phone();
  if (!d) return 1;
  if (tp_mirror_auth() != AVAuthorizationStatusAuthorized) return 2;
  AVCaptureDeviceInput *in = [AVCaptureDeviceInput deviceInputWithDevice:d error:nil];
  AVCaptureSession *s = [AVCaptureSession new];
  if (!in || ![s canAddInput:in]) return 3;
  [s addInput:in];
  gInput = in;
  gSession = s;
  gLayer = [AVCaptureVideoPreviewLayer layerWithSession:s];
  gLayer.videoGravity = AVLayerVideoGravityResizeAspectFill; // (the hole has the picture's own shape)
  gLive = NO;
  int run = ++gRun;
  // now and then the phone doesn't begin to send (the last connection wasn't quite gone): hang up and try again
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 3 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
    if (run != gRun || gLive || ++gTries > 8) return;
    tp_mirror_stop();
    int again = gRun;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 600 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
      if (again == gRun) open_phone();
    });
  });
  dispatch_async(gQueue, ^{
    [s startRunning]; // (takes a moment: not on the main thread)
    dispatch_async(dispatch_get_main_queue(), ^{ if (run == gRun) tell_size(); });
  });
  return 0;
}

// main thread: the window w × h (points), around its old middle but wholly on the free part of its screen
void tp_mirror_fit(void *window, double w, double h) {
  NSWindow *win = (__bridge NSWindow *)window;
  NSRect f = win.frame, v = (win.screen ?: NSScreen.mainScreen).visibleFrame;
  double x = NSMidX(f) - w / 2, y = NSMidY(f) - h / 2;
  x = MAX(NSMinX(v), MIN(x, NSMaxX(v) - w));
  y = MIN(NSMaxY(v) - h, MAX(y, NSMinY(v)));
  [win setFrame:NSMakeRect(round(x), round(y), w, h) display:YES];
}
// the free part of the window's screen
void tp_mirror_room(void *window, double *w, double *h) {
  NSWindow *win = (__bridge NSWindow *)window;
  NSSize s = (win.screen ?: NSScreen.mainScreen).visibleFrame.size;
  *w = s.width;
  *h = s.height;
}

// main thread: the picture at x, y (from the window's top left), under the web view
void tp_mirror_place(void *window, double x, double y, double w, double h, double radius) {
  if (!gLayer) return;
  NSView *content = ((__bridge NSWindow *)window).contentView;
  if (!gView) {
    gView = [NSView new];
    gView.wantsLayer = YES;
    gView.layer.backgroundColor = NSColor.blackColor.CGColor;
    gView.layer.masksToBounds = YES;
    [gView.layer addSublayer:gLayer];
    [content addSubview:gView positioned:NSWindowBelow relativeTo:nil];
  }
  [CATransaction begin];
  [CATransaction setDisableActions:YES];
  gView.frame = NSMakeRect(x, content.isFlipped ? y : content.bounds.size.height - y - h, w, h);
  gView.layer.cornerRadius = radius;
  gLayer.frame = gView.bounds;
  [CATransaction commit];
}
