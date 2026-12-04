// Resizes the largest top-level window of the X display to fill the root (no window
// manager runs in the bench's Xwayland). Build: gcc -O2 -o xfit xfit.c -lX11
#include <X11/Xlib.h>
int main(void) {
  Display *d = XOpenDisplay(NULL);
  if (!d) return 1;
  Window root = DefaultRootWindow(d), r, p, *kids, best = 0;
  unsigned n, area = 0;
  XWindowAttributes ra, a;
  XGetWindowAttributes(d, root, &ra);
  XQueryTree(d, root, &r, &p, &kids, &n);
  for (unsigned i = 0; i < n; i++) {
    XGetWindowAttributes(d, kids[i], &a);
    if (a.map_state == IsViewable && (unsigned)(a.width * a.height) > area) { area = a.width * a.height; best = kids[i]; }
  }
  if (!best) return 2;
  XMoveResizeWindow(d, best, 0, 0, ra.width, ra.height);
  XSetInputFocus(d, best, RevertToParent, CurrentTime);
  XFlush(d);
  return 0;
}
