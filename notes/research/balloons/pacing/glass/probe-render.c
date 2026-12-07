// Stage 97 M38: how much a compositor render costs Hyprland now. Copies one fixed 64×64 region (one screencopy session,
// made once) with `copy` (not with damage: Hyprland damages the output, so it renders every refresh) for N seconds and
// prints the frames it got; run it beside /proc/<Hyprland>/stat to read Hyprland's CPU per render.
//   probe-render <seconds>
#define _GNU_SOURCE
#include <fcntl.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <time.h>
#include <unistd.h>
#include <wayland-client.h>
#include "wlr-screencopy-unstable-v1-client-protocol.h"
static struct wl_shm *shm; static struct wl_output *output; static struct zwlr_screencopy_manager_v1 *mgr;
static void g(void *d, struct wl_registry *r, uint32_t n, const char *i, uint32_t v) {
  if (!strcmp(i, wl_shm_interface.name)) shm = wl_registry_bind(r, n, &wl_shm_interface, 1);
  else if (!strcmp(i, wl_output_interface.name) && !output) output = wl_registry_bind(r, n, &wl_output_interface, 1);
  else if (!strcmp(i, zwlr_screencopy_manager_v1_interface.name)) mgr = wl_registry_bind(r, n, &zwlr_screencopy_manager_v1_interface, 3);
}
static void gr(void *d, struct wl_registry *r, uint32_t n) {}
static const struct wl_registry_listener rl = {g, gr};
static int st, bd; static uint32_t fmt, w, h, stride;
static void b(void *d, struct zwlr_screencopy_frame_v1 *f, uint32_t a, uint32_t bw, uint32_t bh, uint32_t s) { fmt = a; w = bw; h = bh; stride = s; }
static void fl(void *d, struct zwlr_screencopy_frame_v1 *f, uint32_t x) {}
static void rd(void *d, struct zwlr_screencopy_frame_v1 *f, uint32_t a, uint32_t b2, uint32_t c) { st = 1; }
static void fa(void *d, struct zwlr_screencopy_frame_v1 *f) { st = -1; }
static void dm(void *d, struct zwlr_screencopy_frame_v1 *f, uint32_t a, uint32_t b2, uint32_t c, uint32_t e) {}
static void db(void *d, struct zwlr_screencopy_frame_v1 *f, uint32_t a, uint32_t b2, uint32_t c) {}
static void bdn(void *d, struct zwlr_screencopy_frame_v1 *f) { bd = 1; }
static const struct zwlr_screencopy_frame_v1_listener L = {b, fl, rd, fa, dm, db, bdn};
int main(int argc, char **argv) {
  double secs = argc > 1 ? atof(argv[1]) : 5;
  struct wl_display *dpy = wl_display_connect(NULL);
  struct wl_registry *reg = wl_display_get_registry(dpy);
  wl_registry_add_listener(reg, &rl, NULL); wl_display_roundtrip(dpy);
  struct wl_buffer *buf = NULL; long n = 0;
  struct timespec t0, t; clock_gettime(CLOCK_MONOTONIC, &t0);
  for (;;) {
    clock_gettime(CLOCK_MONOTONIC, &t);
    if ((t.tv_sec - t0.tv_sec) + (t.tv_nsec - t0.tv_nsec) / 1e9 > secs) break;
    st = 0; bd = 0;
    struct zwlr_screencopy_frame_v1 *f = zwlr_screencopy_manager_v1_capture_output_region(mgr, 0, output, 0, 0, 64, 64);
    zwlr_screencopy_frame_v1_add_listener(f, &L, NULL);
    while (!bd && wl_display_dispatch(dpy) != -1) {}
    if (!buf) {
      int fd = memfd_create("p", 0); ftruncate(fd, stride * h);
      struct wl_shm_pool *p = wl_shm_create_pool(shm, fd, stride * h);
      buf = wl_shm_pool_create_buffer(p, 0, w, h, stride, fmt); wl_shm_pool_destroy(p); close(fd);
    }
    zwlr_screencopy_frame_v1_copy(f, buf);
    while (st == 0 && wl_display_dispatch(dpy) != -1) {}
    zwlr_screencopy_frame_v1_destroy(f); n++;
  }
  printf("%ld frames in %.1f s\n", n, secs);
  return 0;
}
