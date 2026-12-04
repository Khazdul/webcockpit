// Reads lines on stdin; for each, types "l" + Return on the X display through XTEST.
#include <X11/Xlib.h>
#include <X11/keysym.h>
#include <X11/extensions/XTest.h>
#include <stdio.h>
int main(void) {
  Display *d = XOpenDisplay(NULL);
  if (!d) return 1;
  KeyCode k[2] = { XKeysymToKeycode(d, XK_l), XKeysymToKeycode(d, XK_Return) };
  char buf[64];
  while (fgets(buf, sizeof buf, stdin)) {
    for (int i = 0; i < 2; i++) { XTestFakeKeyEvent(d, k[i], True, 0); XTestFakeKeyEvent(d, k[i], False, 0); }
    XFlush(d);
  }
  return 0;
}
