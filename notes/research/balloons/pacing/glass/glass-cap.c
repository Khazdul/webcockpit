// Stage 97 lead 1, remade in stage 98 (goal 3): the balloon's flight as the screen shows it. A wlr-screencopy client
// (Hyprland) that copies a FIXED region of the output on every frame the compositor renders (copy_with_damage: a frame
// comes when the output was redrawn), finds two marker squares the bench's CSS puts on the balloon (magenta on
// `.wc-balloon`, the flight; cyan on `.rig-envb`, a part that swings), and writes one line per balloon per frame:
//
//   ready_ns  got_ns  req_ns  track  rx ry  mx my mw  cx cy cw
//
// ready_ns: the compositor's timestamp of the frame (CLOCK_MONOTONIC, Hyprland: when it committed it to the
// output), got_ns / req_ns: this client's clock when the frame arrived / was asked for, rx ry: the copied box's top
// left (logical px), m* c*: each marker's centroid in device px of the output (weight sum; 0: not seen). A frame in
// which no balloon is tracked still gets a line (track 0, zeros): the analysis needs every refresh rendered.
//
// WHY FIXED (M38, 2026-12-07): Hyprland 0.57 keeps one screencopy "managed session" per (client, capture box) for
// good (ScreenshareManager::getManagedSession; a session goes only when the monitor disconnects). Stage 97's recorder
// followed each balloon with its own small region, a new box nearly every frame: tens of thousands of sessions piled
// up and every render of the compositor slowed down (a static desktop forced to render: 40 renders/s at 81 % of a
// core). So here the boxes are fixed when the process starts and never change:
//   single (default): one box, given at launch (`--box X,Y,W,H`, logical px): the column of the sky the balloons fly
//            in. Every frame copies the whole box (Hyprland copies the whole box every frame anyway: its frame damage
//            is the full buffer, "TODO: damage ring"), the markers are tracked and searched inside it.
//   grid N:  the launch box (searched every 6th frame) and N overlapping horizontal bands of it (each band 2/(N+1) of
//            its height, stride 1/(N+1)); a tracked balloon is copied through the band whose middle is nearest it.
//            Less to read back a frame; at most N + 1 boxes.
// THE GUARD: every capture request goes through `request()`, which accepts only a box of the set made at launch
// (anything else aborts the process); a `rec` command whose box differs from the launch box is refused (the process
// stops, exit 3); the distinct boxes used are counted and written at the end (must be 1, or at most N + 1), and a
// line per process goes to the ledger (`--ledger`, default ~/.cache/webcockpit-latency/glass-sessions.log): the
// sessions Hyprland holds since the last cure (README.md).
//
// One process per block (`serve`): it waits on a control FIFO, asks the compositor for nothing while it waits, and
// records when told:
//   glass-cap serve --box X,Y,W,H [--grid N] --ctl FIFO [--hypr-pid PID] [--ledger FILE] [--parent PID]
//       (--parent: stops when that process is gone) FIFO lines: `rec <seconds> <out> <X,Y,W,H>`  (writes <out>, then <out>.done) | `quit`
//   glass-cap rec <seconds> <out> --box X,Y,W,H [--grid N] [--hypr-pid PID]      one recording, then exit
//   glass-cap probe <seconds> --box X,Y,W,H [--hypr-pid PID]                     the box's cost: `copy` (not with
//       damage: Hyprland renders every refresh) back to back on a still desktop; frames/s, round trip, Hyprland CPU
// --sky (stage 99, ADR 0199; single box only): no markers. Each frame's box is compared with the last frame's, and
// a line per frame gives how many device pixels changed (any channel) and the largest channel difference:
//   ready_ns  got_ns  req_ns  0  rx ry  changed maxdiff  0 0 0 0
// (the same columns, so the file reads like a marker recording with no balloon; sky-glass-99.mjs reads it).
// Build: see build.sh.
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <poll.h>
#include <signal.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>
#include <wayland-client.h>
#include "wlr-screencopy-unstable-v1-client-protocol.h"

static struct wl_shm *shm;
static struct wl_output *output;
static struct zwlr_screencopy_manager_v1 *mgr;
static struct wl_display *dpy;
static int out_w = 0, out_h = 0, out_scale = 1;

static void out_geometry(void *d, struct wl_output *o, int32_t x, int32_t y, int32_t pw, int32_t ph, int32_t sp, const char *mk, const char *md, int32_t tr) {}
static void out_mode(void *d, struct wl_output *o, uint32_t flags, int32_t w, int32_t h, int32_t r) {
  if (flags & WL_OUTPUT_MODE_CURRENT) { out_w = w; out_h = h; }
}
static void out_done(void *d, struct wl_output *o) {}
static void out_scale_ev(void *d, struct wl_output *o, int32_t f) { out_scale = f; }
static void out_name(void *d, struct wl_output *o, const char *n) {}
static void out_desc(void *d, struct wl_output *o, const char *n) {}
static const struct wl_output_listener out_l = {out_geometry, out_mode, out_done, out_scale_ev, out_name, out_desc};

static void reg_global(void *d, struct wl_registry *r, uint32_t name, const char *iface, uint32_t ver) {
  if (!strcmp(iface, wl_shm_interface.name)) shm = wl_registry_bind(r, name, &wl_shm_interface, 1);
  else if (!strcmp(iface, wl_output_interface.name) && !output) {
    output = wl_registry_bind(r, name, &wl_output_interface, ver < 4 ? ver : 4);
    wl_output_add_listener(output, &out_l, NULL);
  } else if (!strcmp(iface, zwlr_screencopy_manager_v1_interface.name))
    mgr = wl_registry_bind(r, name, &zwlr_screencopy_manager_v1_interface, ver < 3 ? ver : 3);
}
static void reg_remove(void *d, struct wl_registry *r, uint32_t n) {}
static const struct wl_registry_listener reg_l = {reg_global, reg_remove};

static int64_t now_ns(void) {
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  return (int64_t)t.tv_sec * 1000000000 + t.tv_nsec;
}

// ---- the fixed boxes (logical px), made once at launch
typedef struct { int x, y, w, h; } Box;
#define MAXB 64
static Box boxes[MAXB];
static int nboxes = 0, grid = 0, sky = 0;
static int used[MAXB];
static int box_eq(Box a, Box b) { return a.x == b.x && a.y == b.y && a.w == b.w && a.h == b.h; }
static int parse_box(const char *s, Box *b) { return sscanf(s, "%d,%d,%d,%d", &b->x, &b->y, &b->w, &b->h) == 4 && b->w > 0 && b->h > 0; }
static int nused(void) { int n = 0; for (int i = 0; i < nboxes; i++) n += used[i]; return n; }

// ---- one frame (a copy of one of the fixed boxes)
typedef struct {
  struct zwlr_screencopy_frame_v1 *fr;
  int state; // 0 waiting, 1 ready, -1 failed
  uint32_t flags, fmt, w, h, stride;
  int got_buffer, buffer_done;
  int64_t ready;
  int bi; // the box's index in `boxes`
  struct wl_buffer *buf; void *data;
} F;
static void fr_buffer(void *d, struct zwlr_screencopy_frame_v1 *f, uint32_t fmt, uint32_t w, uint32_t h, uint32_t stride) {
  F *x = d; if (x->got_buffer) return;
  x->got_buffer = 1; x->fmt = fmt; x->w = w; x->h = h; x->stride = stride;
}
static void fr_flags(void *d, struct zwlr_screencopy_frame_v1 *f, uint32_t fl) { ((F *)d)->flags = fl; }
static void fr_ready(void *d, struct zwlr_screencopy_frame_v1 *f, uint32_t hi, uint32_t lo, uint32_t ns) {
  F *x = d; x->ready = (int64_t)(((uint64_t)hi << 32) | lo) * 1000000000 + ns; x->state = 1;
}
static void fr_failed(void *d, struct zwlr_screencopy_frame_v1 *f) { ((F *)d)->state = -1; }
static void fr_damage(void *d, struct zwlr_screencopy_frame_v1 *f, uint32_t x, uint32_t y, uint32_t w, uint32_t h) {}
static void fr_dmabuf(void *d, struct zwlr_screencopy_frame_v1 *f, uint32_t fmt, uint32_t w, uint32_t h) {}
static void fr_buffer_done(void *d, struct zwlr_screencopy_frame_v1 *f) { ((F *)d)->buffer_done = 1; }
static const struct zwlr_screencopy_frame_v1_listener fr_l = {fr_buffer, fr_flags, fr_ready, fr_failed, fr_damage, fr_dmabuf, fr_buffer_done};

// a shm buffer per (cycle slot, box), made the first time it is needed and kept
static struct wl_buffer *bufs[2][MAXB];
static void *bufdata[2][MAXB];
static uint32_t known_fmt; static int fmt_known;

static void buffer_for(F *x, int slot) {
  int i = x->bi;
  if (!bufs[slot][i]) {
    size_t size = (size_t)x->stride * x->h;
    int fd = memfd_create("glass", MFD_CLOEXEC);
    if (fd < 0 || ftruncate(fd, size) < 0) { perror("memfd"); exit(1); }
    bufdata[slot][i] = mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    struct wl_shm_pool *pool = wl_shm_create_pool(shm, fd, size);
    bufs[slot][i] = wl_shm_pool_create_buffer(pool, 0, x->w, x->h, x->stride, x->fmt);
    wl_shm_pool_destroy(pool);
    close(fd);
  }
  x->buf = bufs[slot][i]; x->data = bufdata[slot][i];
}

// THE GUARD: the only place a capture box goes to the compositor. A box not in the launch set ends the process.
static void request(F *x, int slot, int damage) {
  if (x->bi < 0 || x->bi >= nboxes) { fprintf(stderr, "glass-cap: GUARD: box index %d outside the launch set (%d boxes): abort\n", x->bi, nboxes); exit(4); }
  Box b = boxes[x->bi];
  if (b.x < 0 || b.y < 0 || b.x + b.w > out_w / out_scale || b.y + b.h > out_h / out_scale) { fprintf(stderr, "glass-cap: GUARD: box %d,%d,%d,%d off the output: abort\n", b.x, b.y, b.w, b.h); exit(4); }
  used[x->bi] = 1;
  x->got_buffer = x->buffer_done = 0; x->state = 0; x->flags = 0;
  x->fr = zwlr_screencopy_manager_v1_capture_output_region(mgr, 0, output, b.x, b.y, b.w, b.h);
  zwlr_screencopy_frame_v1_add_listener(x->fr, &fr_l, x);
  if (!fmt_known) {
    while (!x->buffer_done && wl_display_dispatch(dpy) != -1) {}
    known_fmt = x->fmt; fmt_known = 1;
  } else { x->fmt = known_fmt; x->w = b.w * out_scale; x->h = b.h * out_scale; x->stride = x->w * 4; }
  buffer_for(x, slot);
  if (damage) zwlr_screencopy_frame_v1_copy_with_damage(x->fr, x->buf);
  else zwlr_screencopy_frame_v1_copy(x->fr, x->buf);
}

// ---- the markers: magenta (255,0,255) and cyan (0,255,255), weighted by how strongly a pixel is the colour
static const F *cf; // the frame being read
static inline void px(const uint8_t *p, int *r, int *g, int *b) {
  if (cf->fmt == WL_SHM_FORMAT_XRGB8888 || cf->fmt == WL_SHM_FORMAT_ARGB8888) { *b = p[0]; *g = p[1]; *r = p[2]; }
  else { *r = p[0]; *g = p[1]; *b = p[2]; }
}
static inline int w_mag(int r, int g, int b) { int m = (r < b ? r : b) - g; return m > 60 && r > 120 && b > 120 ? m : 0; }
static inline int w_cyan(int r, int g, int b) { int m = (g < b ? g : b) - r; return m > 60 && g > 120 && b > 120 ? m : 0; }
static inline const uint8_t *rowp(int y) {
  int yy = (cf->flags & ZWLR_SCREENCOPY_FRAME_V1_FLAGS_Y_INVERT) ? (int)cf->h - 1 - y : y;
  return (const uint8_t *)cf->data + (size_t)yy * cf->stride;
}
typedef struct { double x, y, w; } C;
static C centroid(int which, int x0, int y0, int x1, int y1) {
  if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > (int)cf->w) x1 = cf->w; if (y1 > (int)cf->h) y1 = cf->h;
  double sx = 0, sy = 0, sw = 0;
  for (int y = y0; y < y1; y++) {
    const uint8_t *row = rowp(y);
    for (int x = x0; x < x1; x++) {
      int r, g, b; px(row + 4 * x, &r, &g, &b);
      int w = which ? w_cyan(r, g, b) : w_mag(r, g, b);
      if (w) { sx += w * (x + 0.5); sy += w * (y + 0.5); sw += w; }
    }
  }
  C c = {sw ? sx / sw : 0, sw ? sy / sw : 0, sw};
  return c;
}
// every magenta cluster in the frame (32 px tiles over a threshold, each tile's neighbourhood's centroid), at most n
static int clusters(C *out, int n) {
  const int T = 32;
  int nx = (cf->w + T - 1) / T, ny = (cf->h + T - 1) / T, k = 0;
  double *tw = calloc((size_t)nx * ny, sizeof(double));
  for (int y = 0; y < (int)cf->h; y++) {
    const uint8_t *row = rowp(y);
    for (int x = 0; x < (int)cf->w; x++) {
      int r, g, b; px(row + 4 * x, &r, &g, &b);
      int w = w_mag(r, g, b);
      if (w) tw[(y / T) * nx + x / T] += w;
    }
  }
  for (;;) {
    int best = -1; double bw = 0;
    for (int i = 0; i < nx * ny; i++) if (tw[i] > bw) { bw = tw[i]; best = i; }
    if (best < 0 || bw < 3000 || k >= n) break;
    int bx = best % nx, by = best / nx;
    int tx = bx * T + T / 2, ty = by * T + T / 2;
    C c = centroid(0, tx - 48, ty - 48, tx + 48, ty + 48);
    if (c.w > 0) out[k++] = c;
    for (int dy = -2; dy <= 2; dy++) for (int dx = -2; dx <= 2; dx++) {
      int X = bx + dx, Y = by + dy;
      if (X >= 0 && Y >= 0 && X < nx && Y < ny) tw[Y * nx + X] = 0;
    }
  }
  free(tw);
  return k;
}

// ---- Hyprland's CPU (utime + stime of /proc/<pid>/stat, clock ticks)
static int hypr_pid = 0;
static long long hypr_ticks(void) {
  if (!hypr_pid) return -1;
  char p[64], buf[1024]; snprintf(p, sizeof p, "/proc/%d/stat", hypr_pid);
  FILE *f = fopen(p, "r"); if (!f) return -1;
  size_t n = fread(buf, 1, sizeof buf - 1, f); fclose(f); buf[n] = 0;
  char *s = strrchr(buf, ')'); if (!s) return -1;
  long long ut = 0, st = 0; // fields 14 and 15; after ')' comes field 3
  int field = 2; char *tok = strtok(s + 1, " ");
  while (tok) { field++; if (field == 14) ut = atoll(tok); if (field == 15) { st = atoll(tok); break; } tok = strtok(NULL, " "); }
  return ut + st;
}

#define MAXT 6
typedef struct { int id; double mx, my, vx, vy, cx, cy; int age; int fi; } Track; // fi: its frame in the cycle
typedef struct { F f[MAXT + 1]; int nf, search; int64_t req; Track snap[MAXT]; int nt; } Cyc;

static Track tr[MAXT]; static int nt = 0, next_id = 1;
static long cycles = 0;
static int64_t last_full = 0;

// the band of the grid whose middle is nearest a device-px y (grid mode), as an index into `boxes`
static int band_for(double my) {
  int best = 1; double bd = 1e18;
  for (int i = 1; i < nboxes; i++) { double c = (boxes[i].y + boxes[i].h / 2.0) * out_scale, d = fabs(c - my); if (d < bd) { bd = d; best = i; } }
  return best;
}

// builds a cycle from the tracks as known now (their places 2 refreshes ago: predicted 2 ahead)
static void build(Cyc *c) {
  c->nf = 0; c->search = -1; c->nt = nt;
  memcpy(c->snap, tr, sizeof tr);
  if (!grid) {
    // single: one frame of the box; it serves every track and the search
    c->f[0].bi = 0; c->nf = 1;
    for (int i = 0; i < nt; i++) c->snap[i].fi = 0;
    if (nt == 0 || cycles % 6 == 0) c->search = 0;
    return;
  }
  for (int i = 0; i < nt; i++) {
    int b = band_for(tr[i].my + 2 * tr[i].vy), fi = -1;
    for (int j = 0; j < c->nf; j++) if (c->f[j].bi == b) fi = j;
    if (fi < 0) { fi = c->nf++; c->f[fi].bi = b; }
    c->snap[i].fi = fi;
  }
  if (nt == 0) {
    // nothing tracked: the whole box twice a second
    int64_t n = now_ns(); if (n - last_full < 500000000) usleep((useconds_t)((500000000 - (n - last_full)) / 1000)); last_full = now_ns();
    c->search = c->nf; c->f[c->nf++].bi = 0;
  } else if (cycles % 6 == 0) { c->search = c->nf; c->f[c->nf++].bi = 0; }
}

static void send_cycle(Cyc *c, int slot) {
  c->req = now_ns();
  for (int i = 0; i < c->nf; i++) request(&c->f[i], slot, 1);
  wl_display_flush(dpy);
}

// waits for a frame's answer until `deadline` (a still screen sends no frame with damage): 1 answered, 0 not
static int wait_frame(F *x, int64_t deadline) {
  while (x->state == 0) {
    while (wl_display_prepare_read(dpy) != 0) wl_display_dispatch_pending(dpy);
    wl_display_flush(dpy);
    int64_t left = deadline - now_ns();
    struct pollfd p = {wl_display_get_fd(dpy), POLLIN, 0};
    int r = left > 0 ? poll(&p, 1, (int)(left / 1000000) + 1) : 0;
    if (r > 0) { wl_display_read_events(dpy); wl_display_dispatch_pending(dpy); }
    else { wl_display_cancel_read(dpy); if (r < 0 && errno == EINTR) continue; if (now_ns() >= deadline) return x->state != 0; }
  }
  return 1;
}

// Stage 99 (M49, the clips for the owner): `rec ... <frames>` also writes every frame of the box (single mode),
// downscaled to logical px (each logical px the mean of its S x S device px), as raw RGB24 into <frames>, and the
// frames' compositor timestamps into <frames>.idx (first line `# w h`). Meant for a few seconds after the measured
// recording (about 70 MB/s for the default box); glass-clip.sh makes the clips from it.
static FILE *frames_out = NULL, *frames_idx = NULL;
static uint8_t *frames_row = NULL;
static void write_frame(const F *x) {
  int S = out_scale, w = (int)x->w / S, h = (int)x->h / S;
  if (!frames_row) frames_row = malloc((size_t)w * 3);
  cf = x;
  for (int y = 0; y < h; y++) {
    for (int X = 0; X < w; X++) {
      int sr = 0, sg = 0, sb = 0;
      for (int dy = 0; dy < S; dy++) { const uint8_t *row = rowp(y * S + dy); for (int dx = 0; dx < S; dx++) { int r, g, b; px(row + 4 * (X * S + dx), &r, &g, &b); sr += r; sg += g; sb += b; } }
      frames_row[3 * X] = sr / (S * S); frames_row[3 * X + 1] = sg / (S * S); frames_row[3 * X + 2] = sb / (S * S);
    }
    fwrite(frames_row, 3, w, frames_out);
  }
  fprintf(frames_idx, "%lld\n", (long long)x->ready);
}

// one recording of `secs` seconds into `outp`
static int record(double secs, const char *outp) {
  FILE *out = fopen(outp, "w");
  if (!out) { perror(outp); return 1; }
  int S = out_scale;
  Box B = boxes[0];
  fprintf(out, "# output %dx%d scale %d logical %dx%d box %d,%d,%d,%d mode %s (fixed boxes, pipelined)\n", out_w, out_h, S, out_w / S, out_h / S, B.x, B.y, B.w, B.h,
          grid ? "grid" : "single");
  if (grid) fprintf(out, "# grid %d bands, %d boxes in all\n", grid, nboxes);
  if (sky) fprintf(out, "# sky: ready_ns got_ns req_ns 0 rx ry changed maxdiff 0 0 0 0 (changed device px against the last frame)\n");
  else fprintf(out, "# ready_ns got_ns req_ns track rx ry mx my mw cx cy cw\n");
  static uint32_t *prev = NULL; static size_t prevn = 0; int have_prev = 0;
  nt = 0; cycles = 0; last_full = 0;
  long frames = 0, fails = 0, mism = 0;
  long long h0 = hypr_ticks(); int64_t t0 = now_ns();
  int64_t t_end = t0 + (int64_t)(secs * 1e9);
  static Cyc cy[2];
  int cur = 0;
  build(&cy[cur]); send_cycle(&cy[cur], cur);
  int stalled = 0;
  while (now_ns() < t_end) {
    Cyc *c = &cy[cur];
    for (int i = 0; i < c->nf; i++) if (!wait_frame(&c->f[i], t_end + 1000000000LL)) stalled = 1;
    if (stalled) break; // nothing rendered until past the end (a still screen): the recording ends here
    int64_t got = now_ns();
    cycles++;
    // tracks out of this cycle's snapshot are read against the tracks now (ids match)
    Cyc *nx_ = &cy[cur ^ 1];
    build(nx_); send_cycle(nx_, cur ^ 1);
    int rows = 0; int64_t ready0 = 0;
    for (int i = 0; i < c->nf; i++) { frames++; if (c->f[i].state < 0) fails++; else if (!ready0) ready0 = c->f[i].ready;
      F *x = &c->f[i]; Box b = boxes[x->bi]; if (x->got_buffer && (x->w != (uint32_t)(b.w * S) || x->stride != x->w * 4)) mism++; }
    if (sky) {
      // the box against the last frame: changed pixels (alpha ignored) and the largest channel difference
      F *x = &c->f[0];
      if (x->state > 0) {
        size_t n = (size_t)x->w * x->h;
        if (prevn != n) { free(prev); prev = malloc(n * 4); prevn = n; have_prev = 0; }
        const uint32_t *px = x->data;
        long changed = 0; int maxd = 0;
        if (have_prev) for (size_t k = 0; k < n; k++) {
          uint32_t a = px[k] & 0xffffff, q = prev[k] & 0xffffff;
          if (a == q) continue;
          changed++;
          for (int sh = 0; sh < 24; sh += 8) { int d = abs((int)((a >> sh) & 255) - (int)((q >> sh) & 255)); if (d > maxd) maxd = d; }
        }
        fprintf(out, "%lld %lld %lld 0 %d %d %ld %d 0 0 0 0\n", (long long)x->ready, (long long)got, (long long)c->req, B.x, B.y, have_prev ? changed : -1L, maxd);
        memcpy(prev, px, n * 4); have_prev = 1;
        // stage 101 (goal 1): the frames too, when asked (`rec ... <frames>`)
        if (frames_out) write_frame(x);
      }
      for (int i = 0; i < c->nf; i++) zwlr_screencopy_frame_v1_destroy(c->f[i].fr);
      cur ^= 1;
      continue;
    }
    for (int k = 0; k < c->nt; k++) {
      int ti = -1; for (int j = 0; j < nt; j++) if (tr[j].id == c->snap[k].id) ti = j;
      if (ti < 0) continue;
      F *x = &c->f[c->snap[k].fi]; cf = x;
      if (x->state < 0) continue;
      Box b = boxes[x->bi];
      Track *t = &tr[ti];
      double lmx = t->mx + t->vx - b.x * S, lmy = t->my + t->vy - b.y * S;
      C m = centroid(0, (int)lmx - 50, (int)lmy - 50, (int)lmx + 50, (int)lmy + 50);
      if (m.w <= 0) { fprintf(out, "%lld %lld %lld %d %d %d 0 0 0 0 0 0\n", (long long)x->ready, (long long)got, (long long)c->req, t->id, b.x, b.y); rows++; t->id = -t->id; continue; }
      double nx = m.x + b.x * S, ny = m.y + b.y * S;
      t->vx = nx - t->mx; t->vy = ny - t->my; t->mx = nx; t->my = ny; t->age++;
      // the cyan part near the magenta marker (M38: within 0–20 device px of it, a few at 30–60)
      C cc = centroid(1, (int)m.x - 70, (int)m.y - 70, (int)m.x + 70, (int)m.y + 70);
      if (cc.w > 0) { t->cx = cc.x + b.x * S; t->cy = cc.y + b.y * S; } else t->cx = t->cy = 0;
      fprintf(out, "%lld %lld %lld %d %d %d %.3f %.3f %.0f %.3f %.3f %.0f\n", (long long)x->ready, (long long)got, (long long)c->req, t->id, b.x, b.y, t->mx, t->my, m.w, t->cx, t->cy, cc.w);
      rows++;
    }
    // a refresh rendered with no balloon read: a line of its own (the analysis's grid of rendered refreshes)
    if (!rows && ready0) fprintf(out, "%lld %lld %lld 0 %d %d 0 0 0 0 0 0\n", (long long)ready0, (long long)got, (long long)c->req, B.x, B.y);
    // lost tracks out; two tracks on one balloon: the older stays
    int keep = 0;
    for (int i = 0; i < nt; i++) {
      if (tr[i].id < 0) continue;
      int dup = 0; for (int j = 0; j < keep; j++) if (fabs(tr[j].mx - tr[i].mx) < 30 && fabs(tr[j].my - tr[i].my) < 30) dup = 1;
      if (!dup) tr[keep++] = tr[i];
    }
    nt = keep;
    if (c->search >= 0 && c->f[c->search].state > 0) {
      F *x = &c->f[c->search]; cf = x; Box b = boxes[x->bi];
      C cs[8]; int k = clusters(cs, 8);
      for (int j = 0; j < k && nt < MAXT; j++) {
        double nx = cs[j].x + b.x * S, ny = cs[j].y + b.y * S;
        int known = 0; for (int i = 0; i < nt; i++) if (fabs(tr[i].mx - nx) < 60 && fabs(tr[i].my - ny) < 60) known = 1;
        if (known) continue;
        Track t = {next_id++, nx, ny, 0, 0, 0, 0, 0, 0};
        tr[nt++] = t;
        fprintf(out, "# new track %d at %.1f %.1f\n", t.id, nx, ny);
      }
    }
    if (frames_out && !grid && c->f[0].state > 0) write_frame(&c->f[0]);
    for (int i = 0; i < c->nf; i++) zwlr_screencopy_frame_v1_destroy(c->f[i].fr);
    cur ^= 1;
  }
  // the cycle still out: waited for (at most 1 s) and dropped (the next recording starts clean)
  Cyc *c = &cy[cur];
  for (int i = 0; i < c->nf; i++) { wait_frame(&c->f[i], now_ns() + 1000000000LL); zwlr_screencopy_frame_v1_destroy(c->f[i].fr); }
  wl_display_flush(dpy);
  if (stalled) fprintf(out, "# stalled: no frame came for over a second past the end (a still screen)\n");
  double span = (now_ns() - t0) / 1e9;
  long long h1 = hypr_ticks();
  fprintf(out, "# cycles %ld frames %ld (%.1f cycles/s) failed %ld buffer mismatches %ld\n", cycles, frames, cycles / span, fails, mism);
  if (h0 >= 0 && h1 >= 0) fprintf(out, "# hyprland cpu %.1f %% of a core during the recording (pid %d)\n", 100.0 * (h1 - h0) / sysconf(_SC_CLK_TCK) / span, hypr_pid);
  fprintf(out, "# distinct boxes used by this process so far: %d (allowed %d)\n", nused(), nboxes);
  fclose(out);
  return 0;
}

// the box's cost: `copy` back to back (Hyprland damages the output for it, so it renders every refresh)
static int probe(double secs) {
  long long h0 = hypr_ticks(); int64_t t0 = now_ns(), t_end = t0 + (int64_t)(secs * 1e9);
  static double rt[20000]; int n = 0, fails = 0;
  F x = {0}; x.bi = 0;
  while (now_ns() < t_end && n < 20000) {
    int64_t a = now_ns();
    request(&x, 0, 0);
    wl_display_flush(dpy);
    while (x.state == 0 && wl_display_dispatch(dpy) != -1) {}
    if (x.state < 0) fails++;
    rt[n++] = (now_ns() - a) / 1e6;
    zwlr_screencopy_frame_v1_destroy(x.fr);
  }
  double span = (now_ns() - t0) / 1e9; long long h1 = hypr_ticks();
  for (int i = 1; i < n; i++) { double v = rt[i]; int j = i - 1; while (j >= 0 && rt[j] > v) { rt[j + 1] = rt[j]; j--; } rt[j + 1] = v; }
  Box b = boxes[0];
  printf("probe box %d,%d,%d,%d (%d x %d device px, %.2f MB a frame): %d frames in %.1f s (%.1f/s), round trip p50 %.2f p90 %.2f p99 %.2f ms, failed %d",
         b.x, b.y, b.w, b.h, b.w * out_scale, b.h * out_scale, b.w * out_scale * b.h * out_scale * 4 / 1e6, n, span, n / span, rt[n / 2], rt[n * 9 / 10], rt[n * 99 / 100], fails);
  if (h0 >= 0 && h1 >= 0) printf(", hyprland cpu %.1f %% of a core", 100.0 * (h1 - h0) / sysconf(_SC_CLK_TCK) / span);
  printf("\n");
  return 0;
}

static const char *ledger = NULL;
static const char *mode = "?";
static void write_ledger(void) {
  if (!ledger) return;
  FILE *f = fopen(ledger, "a"); if (!f) return;
  time_t now = time(NULL); char ts[32]; strftime(ts, sizeof ts, "%F %T", localtime(&now));
  fprintf(f, "%s pid %d %s boxes %d:", ts, (int)getpid(), mode, nused());
  for (int i = 0; i < nboxes; i++) if (used[i]) fprintf(f, " %d,%d,%d,%d", boxes[i].x, boxes[i].y, boxes[i].w, boxes[i].h);
  fprintf(f, "\n"); fclose(f);
}
// the sessions Hyprland holds from this tool since the last cure (`# cure` line): one per (process, box) in the ledger
static int ledger_sessions(void) {
  if (!ledger) return -1;
  FILE *f = fopen(ledger, "r"); if (!f) return 0;
  char line[4096]; int n = 0;
  while (fgets(line, sizeof line, f)) { if (!strncmp(line, "# cure", 6)) n = 0; else { char *p = strstr(line, " boxes "); if (p) n += atoi(p + 7); } }
  fclose(f); return n;
}

static void usage(void) {
  fprintf(stderr, "glass-cap serve --box X,Y,W,H [--grid N | --sky] --ctl FIFO [--hypr-pid PID] [--ledger FILE] [--parent PID]\n"
                  "glass-cap rec <seconds> <out> --box X,Y,W,H [--grid N] [--hypr-pid PID] [--ledger FILE]\n"
                  "glass-cap probe <seconds> --box X,Y,W,H [--hypr-pid PID] [--ledger FILE]\n");
  exit(2);
}

int main(int argc, char **argv) {
  if (argc < 2) usage();
  mode = argv[1];
  const char *ctl = NULL; double secs = 0; const char *outp = NULL;
  int have_box = 0, parent = 0;
  static char ledger_default[512];
  snprintf(ledger_default, sizeof ledger_default, "%s/.cache/webcockpit-latency/glass-sessions.log", getenv("HOME") ? getenv("HOME") : "/tmp");
  ledger = ledger_default;
  int ai = 2;
  if (!strcmp(mode, "rec")) { if (argc < 4) usage(); secs = atof(argv[2]); outp = argv[3]; ai = 4; }
  else if (!strcmp(mode, "probe")) { if (argc < 3) usage(); secs = atof(argv[2]); ai = 3; }
  else if (strcmp(mode, "serve")) usage();
  for (int i = ai; i < argc; i++) {
    if (!strcmp(argv[i], "--box") && i + 1 < argc) { have_box = parse_box(argv[++i], &boxes[0]); if (!have_box) { fprintf(stderr, "bad --box %s\n", argv[i]); return 2; } }
    else if (!strcmp(argv[i], "--grid") && i + 1 < argc) grid = atoi(argv[++i]);
    else if (!strcmp(argv[i], "--ctl") && i + 1 < argc) ctl = argv[++i];
    else if (!strcmp(argv[i], "--hypr-pid") && i + 1 < argc) hypr_pid = atoi(argv[++i]);
    else if (!strcmp(argv[i], "--ledger") && i + 1 < argc) ledger = argv[++i];
    else if (!strcmp(argv[i], "--parent") && i + 1 < argc) parent = atoi(argv[++i]);
    else if (!strcmp(argv[i], "--sky")) sky = 1;
    else usage();
  }
  // the guard, at launch: a box must be given (nothing follows the balloons any more)
  if (!have_box) { fprintf(stderr, "glass-cap: REFUSED: no --box given (the capture box is fixed at launch)\n"); return 3; }
  if (!strcmp(mode, "serve") && !ctl) usage();
  if (!strcmp(mode, "probe")) grid = 0;
  if (sky && grid) { fprintf(stderr, "glass-cap: --sky takes the single box only\n"); return 2; }
  if (grid < 0 || grid > MAXB - 1) { fprintf(stderr, "bad --grid %d\n", grid); return 2; }
  nboxes = 1;
  if (grid) {
    Box B = boxes[0];
    int h = (int)lround(2.0 * B.h / (grid + 1));
    for (int k = 0; k < grid; k++) {
      int y = B.y + (int)lround((double)k * B.h / (grid + 1));
      if (y + h > B.y + B.h) y = B.y + B.h - h;
      Box b = {B.x, y, B.w, h};
      boxes[nboxes++] = b;
    }
  }
  dpy = wl_display_connect(NULL);
  if (!dpy) { fprintf(stderr, "no wayland display\n"); return 1; }
  struct wl_registry *reg = wl_display_get_registry(dpy);
  wl_registry_add_listener(reg, &reg_l, NULL);
  wl_display_roundtrip(dpy);
  wl_display_roundtrip(dpy);
  if (!shm || !output || !mgr) { fprintf(stderr, "missing globals\n"); return 1; }
  for (int i = 0; i < nboxes; i++) {
    Box b = boxes[i];
    if (b.x < 0 || b.y < 0 || b.x + b.w > out_w / out_scale || b.y + b.h > out_h / out_scale) { fprintf(stderr, "glass-cap: REFUSED: box %d,%d,%d,%d is off the output (%dx%d logical)\n", b.x, b.y, b.w, b.h, out_w / out_scale, out_h / out_scale); return 3; }
  }
  fprintf(stderr, "glass-cap %s: pid %d, box %d,%d,%d,%d, %s, %d boxes allowed; sessions left in Hyprland by this tool since the last cure (ledger %s): %d\n",
          mode, (int)getpid(), boxes[0].x, boxes[0].y, boxes[0].w, boxes[0].h, grid ? "grid" : "single", nboxes, ledger, ledger_sessions());
  int rc = 0;
  if (!strcmp(mode, "probe")) rc = probe(secs);
  else if (!strcmp(mode, "rec")) rc = record(secs, outp);
  else {
    int fd = open(ctl, O_RDWR); // read and write: never an end of file when a writer closes
    if (fd < 0) { perror(ctl); return 1; }
    FILE *in = fdopen(fd, "r");
    setvbuf(in, NULL, _IONBF, 0); // unbuffered: poll() sees every line that is not read yet
    char line[4096];
    for (;;) {
      // waits for a command; gone with the block's shell (`--parent`), whatever killed it
      struct pollfd pf = {fd, POLLIN, 0};
      int pr = poll(&pf, 1, 1000);
      if (pr == 0) { if (parent && kill(parent, 0) != 0) { fprintf(stderr, "glass-cap: the block's shell %d is gone: stopping\n", parent); break; } continue; }
      if (pr < 0 && errno == EINTR) continue;
      if (!fgets(line, sizeof line, in)) break;
      line[strcspn(line, "\n")] = 0;
      if (!strcmp(line, "quit")) break;
      double s; char o[3000], bx[200], fr[3000]; Box b;
      int nargs = sscanf(line, "rec %lf %2999s %199s %2999s", &s, o, bx, fr);
      if (nargs >= 3) {
        if (!parse_box(bx, &b) || !box_eq(b, boxes[0])) {
          // THE GUARD: a run that asks for another box than the block's does not start; the block stops
          FILE *f = fopen(o, "w");
          if (f) { fprintf(f, "# REFUSED: asked for box %s, the recorder was launched with %d,%d,%d,%d\n", bx, boxes[0].x, boxes[0].y, boxes[0].w, boxes[0].h); fclose(f); }
          fprintf(stderr, "glass-cap: REFUSED: asked for box %s, launched with %d,%d,%d,%d: stopping\n", bx, boxes[0].x, boxes[0].y, boxes[0].w, boxes[0].h);
          rc = 3; break;
        }
        fprintf(stderr, "glass-cap: rec %.0f s -> %s%s%s\n", s, o, nargs == 4 ? " frames " : "", nargs == 4 ? fr : "");
        if (nargs == 4 && !grid) {
          char ix[3100]; snprintf(ix, sizeof ix, "%s.idx", fr);
          frames_out = fopen(fr, "w"); frames_idx = fopen(ix, "w");
          if (frames_out && frames_idx) fprintf(frames_idx, "# %d %d\n", boxes[0].w, boxes[0].h);
          else { if (frames_out) fclose(frames_out); if (frames_idx) fclose(frames_idx); frames_out = frames_idx = NULL; }
        }
        record(s, o);
        if (frames_out) { fclose(frames_out); fclose(frames_idx); frames_out = frames_idx = NULL; }
        char d[3100]; snprintf(d, sizeof d, "%s.done", o);
        FILE *f = fopen(d, "w"); if (f) fclose(f);
      } else fprintf(stderr, "glass-cap: unknown command '%s'\n", line);
    }
  }
  fprintf(stderr, "glass-cap %s: end, distinct boxes used %d (allowed %d)\n", mode, nused(), nboxes);
  write_ledger();
  return rc;
}
