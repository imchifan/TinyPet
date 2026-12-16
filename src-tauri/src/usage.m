// 这台电脑 (usage.rs): what macOS itself counts with, the same numbers as 活动监视器.
#import <AppKit/AppKit.h>
#import <dlfcn.h>
#import <libproc.h>
#import <mach/mach.h>
#import <sys/sysctl.h>

// ticks since the start per core: user + nice, system, idle. How many cores
int tp_cores(unsigned long long *out, int most) {
  natural_t n = 0;
  processor_info_array_t a = NULL;
  mach_msg_type_number_t len = 0;
  if (host_processor_info(mach_host_self(), PROCESSOR_CPU_LOAD_INFO, &n, &a, &len) != KERN_SUCCESS) return 0;
  processor_cpu_load_info_t c = (processor_cpu_load_info_t)a;
  int k = MIN((int)n, most);
  for (int i = 0; i < k; i++) {
    out[i * 3] = (unsigned long long)c[i].cpu_ticks[CPU_STATE_USER] + c[i].cpu_ticks[CPU_STATE_NICE];
    out[i * 3 + 1] = c[i].cpu_ticks[CPU_STATE_SYSTEM];
    out[i * 3 + 2] = c[i].cpu_ticks[CPU_STATE_IDLE];
  }
  vm_deallocate(mach_task_self(), (vm_address_t)a, len * sizeof(integer_t));
  return k;
}

// bytes: total, apps, wired, compressed, cached files, swap used; then the pressure (1 fine, 2 tight, 4 critical)
int tp_memory(double *o) {
  vm_statistics64_data_t v;
  mach_msg_type_number_t n = HOST_VM_INFO64_COUNT;
  if (host_statistics64(mach_host_self(), HOST_VM_INFO64, (host_info64_t)&v, &n) != KERN_SUCCESS) return 0;
  double page = vm_kernel_page_size;
  uint64_t total = 0;
  size_t l = sizeof total;
  sysctlbyname("hw.memsize", &total, &l, NULL, 0);
  struct xsw_usage sw = {0};
  l = sizeof sw;
  sysctlbyname("vm.swapusage", &sw, &l, NULL, 0);
  int level = 1;
  l = sizeof level;
  sysctlbyname("kern.memorystatus_vm_pressure_level", &level, &l, NULL, 0);
  o[0] = total;
  o[1] = (v.internal_page_count > v.purgeable_count ? v.internal_page_count - v.purgeable_count : 0) * page;
  o[2] = v.wire_count * page;
  o[3] = v.compressor_page_count * page;
  o[4] = ((double)v.external_page_count + v.purgeable_count) * page;
  o[5] = sw.xsu_used;
  o[6] = level;
  return 1;
}

// bytes free (with what macOS clears by itself when it is needed, as Finder says it) and in all
int tp_disk(double *o) {
  @autoreleasepool {
    NSDictionary *d = [[NSURL fileURLWithPath:NSHomeDirectory()] resourceValuesForKeys:@[ NSURLVolumeAvailableCapacityForImportantUsageKey, NSURLVolumeTotalCapacityKey ] error:nil];
    o[0] = [d[NSURLVolumeAvailableCapacityForImportantUsageKey] doubleValue];
    o[1] = [d[NSURLVolumeTotalCapacityKey] doubleValue];
    return o[0] > 0 && o[1] > 0;
  }
}

// the process on whose behalf it runs (a web page's one → the browser), 0 = nobody's
int tp_responsible(int pid) {
  static int (*f)(int);
  static dispatch_once_t once;
  dispatch_once(&once, ^{ f = dlsym(RTLD_DEFAULT, "responsibility_get_pid_responsible_for_pid"); });
  int r = f ? f(pid) : 0;
  return r > 0 ? r : 0;
}
int tp_pid_path(int pid, char *out, int most) { return proc_pidpath(pid, out, most); }

// an app's picture, 40 × 40 px PNG; its length
int tp_icon(const char *path, unsigned char *out, int most) {
  @autoreleasepool {
    NSImage *i = [NSWorkspace.sharedWorkspace iconForFile:@(path)];
    NSBitmapImageRep *r = [[NSBitmapImageRep alloc] initWithBitmapDataPlanes:NULL pixelsWide:40 pixelsHigh:40 bitsPerSample:8 samplesPerPixel:4 hasAlpha:YES isPlanar:NO colorSpaceName:NSCalibratedRGBColorSpace bytesPerRow:0 bitsPerPixel:0];
    [NSGraphicsContext saveGraphicsState];
    NSGraphicsContext.currentContext = [NSGraphicsContext graphicsContextWithBitmapImageRep:r];
    [i drawInRect:NSMakeRect(0, 0, 40, 40) fromRect:NSZeroRect operation:NSCompositingOperationCopy fraction:1];
    [NSGraphicsContext restoreGraphicsState];
    NSData *d = [r representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
    if (!d.length || d.length > (NSUInteger)most) return 0;
    memcpy(out, d.bytes, d.length);
    return (int)d.length;
  }
}
