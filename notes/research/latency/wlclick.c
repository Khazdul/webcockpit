// A left click at a point of the Wayland desktop through the compositor's virtual pointer
// (zwlr_virtual_pointer_v1; Hyprland has it), for the bench's mmclient mode: MMapper's Play button.
//
//   wlclick <x> <y> <width> <height> [park_x park_y]
//
// x, y in the layout's logical pixels, width and height the layout's extent (one monitor: its logical size).
// After the click the pointer is moved to park_x, park_y (default x, 5: the bar above the windows), so no
// hover effect of the clicked window repaints it later. Build (the protocol from Hyprland's source tree):
//   P=wlr-virtual-pointer-unstable-v1.xml
//   wayland-scanner client-header $P wlr-vp.h && wayland-scanner private-code $P wlr-vp.c
//   gcc -O2 -o ~/.cache/webcockpit-latency/wlclick wlclick.c wlr-vp.c -I. -lwayland-client
#include <linux/input-event-codes.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <wayland-client.h>
#include "wlr-vp.h"

static struct zwlr_virtual_pointer_manager_v1 *mgr;
static struct wl_seat *seat;

static void global(void *d, struct wl_registry *r, uint32_t name, const char *iface, uint32_t v) {
  (void)d;
  if (!strcmp(iface, zwlr_virtual_pointer_manager_v1_interface.name)) mgr = wl_registry_bind(r, name, &zwlr_virtual_pointer_manager_v1_interface, 1);
  else if (!strcmp(iface, wl_seat_interface.name) && !seat) seat = wl_registry_bind(r, name, &wl_seat_interface, 1);
}
static void global_remove(void *d, struct wl_registry *r, uint32_t name) { (void)d; (void)r; (void)name; }
static const struct wl_registry_listener rl = { global, global_remove };
static uint32_t ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000 + t.tv_nsec / 1000000; }

int main(int argc, char **argv) {
  if (argc != 5 && argc != 7) { fprintf(stderr, "usage: wlclick x y width height [park_x park_y]\n"); return 2; }
  int x = atoi(argv[1]), y = atoi(argv[2]), w = atoi(argv[3]), h = atoi(argv[4]);
  int px = argc == 7 ? atoi(argv[5]) : x, py = argc == 7 ? atoi(argv[6]) : 5;
  struct wl_display *dpy = wl_display_connect(NULL);
  if (!dpy) { fprintf(stderr, "no wayland display\n"); return 1; }
  struct wl_registry *reg = wl_display_get_registry(dpy);
  wl_registry_add_listener(reg, &rl, NULL);
  wl_display_roundtrip(dpy);
  if (!mgr) { fprintf(stderr, "no zwlr_virtual_pointer_manager_v1\n"); return 1; }
  struct zwlr_virtual_pointer_v1 *p = zwlr_virtual_pointer_manager_v1_create_virtual_pointer(mgr, seat);
  zwlr_virtual_pointer_v1_motion_absolute(p, ms(), x, y, w, h);
  zwlr_virtual_pointer_v1_frame(p);
  wl_display_roundtrip(dpy); usleep(80000);
  zwlr_virtual_pointer_v1_button(p, ms(), BTN_LEFT, WL_POINTER_BUTTON_STATE_PRESSED);
  zwlr_virtual_pointer_v1_frame(p);
  wl_display_roundtrip(dpy); usleep(60000);
  zwlr_virtual_pointer_v1_button(p, ms(), BTN_LEFT, WL_POINTER_BUTTON_STATE_RELEASED);
  zwlr_virtual_pointer_v1_frame(p);
  wl_display_roundtrip(dpy); usleep(300000);
  zwlr_virtual_pointer_v1_motion_absolute(p, ms(), px, py, w, h);
  zwlr_virtual_pointer_v1_frame(p);
  wl_display_roundtrip(dpy); usleep(50000);
  zwlr_virtual_pointer_v1_destroy(p);
  wl_display_roundtrip(dpy);
  wl_display_disconnect(dpy);
  return 0;
}
