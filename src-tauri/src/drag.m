// Dragging her window by ourselves. macOS' own window drag (performWindowDragWithEvent:) sticks to the edges of other apps' windows when it passes them, with her
// transparent margins at that (user: 有时候会吸错边界，比如吸到了别的网页/软件的边界). Here the window just keeps its distance to the mouse while the left
// button is down, and stops below the menu bar (`whole`: stays wholly on the free part of the screen, as the big phone does). After each step the Rust side
// is told (tp_dragged): with the phone open the other one of the two moves along.
#import <AppKit/AppKit.h>

static dispatch_source_t gDrag;
extern void tp_dragged(double x, double y, int end);  // windows.rs: how far it has come since the start (points, y down); end = the button is up

// where the window belongs for this mouse position; never above the free part of the screen the mouse is on
NSPoint tp_drag_place(NSPoint mouse, NSSize grab, NSRect from, BOOL whole) {
  double height = from.size.height;
  NSPoint o = NSMakePoint(mouse.x - grab.width, mouse.y - grab.height);
  for (NSScreen *s in NSScreen.screens)
    if (NSMouseInRect(mouse, s.frame, NO)) {
      NSRect v = s.visibleFrame;
      o.y = MIN(o.y, NSMaxY(v) - height);
      if (whole) {
        // (where it was already further out at the start it may stay so: no jump)
        o.x = MAX(MIN(NSMinX(v), from.origin.x), MIN(MAX(NSMaxX(v) - from.size.width, from.origin.x), o.x));
        o.y = MAX(MIN(NSMinY(v), from.origin.y), o.y);
      }
      break;
    }
  return NSMakePoint(round(o.x * 2) / 2, round(o.y * 2) / 2);
}

// main thread
void tp_drag(void *window, int whole) {
  if (gDrag) dispatch_source_cancel(gDrag);
  gDrag = nil;
  if (!(NSEvent.pressedMouseButtons & 1)) {
    tp_dragged(0, 0, 1);
    return;
  }
  NSWindow *w = (__bridge NSWindow *)window;
  NSPoint m = NSEvent.mouseLocation;
  NSRect from = w.frame;
  NSSize grab = NSMakeSize(m.x - w.frame.origin.x, m.y - w.frame.origin.y);
  dispatch_source_t t = dispatch_source_create(DISPATCH_SOURCE_TYPE_TIMER, 0, 0, dispatch_get_main_queue());
  dispatch_source_set_timer(t, DISPATCH_TIME_NOW, NSEC_PER_SEC / 120, NSEC_PER_MSEC);
  dispatch_source_set_event_handler(t, ^{
    NSPoint o = tp_drag_place(NSEvent.mouseLocation, grab, from, whole);
    BOOL end = !(NSEvent.pressedMouseButtons & 1), moved = !NSEqualPoints(o, w.frame.origin);
    if (moved) [w setFrameOrigin:o];
    if (moved || end) tp_dragged(o.x - from.origin.x, from.origin.y - o.y, end);
    if (end) {
      dispatch_source_cancel(t);
      if (gDrag == t) gDrag = nil;
    }
  });
  gDrag = t;
  dispatch_resume(t);
}
