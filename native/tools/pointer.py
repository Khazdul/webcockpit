#!/usr/bin/env python3
"""A mouse for tools/own-windows.sh: speaks zwlr_virtual_pointer_v1 to $WAYLAND_DISPLAY,
which must be the nested compositor's (it refuses the owner's).
pointer.py WIDTH HEIGHT  move X Y | down [left|middle] | up [left|middle] | wheel N | wait MS ..."""
import os, socket, struct, sys, time

name = os.environ["WAYLAND_DISPLAY"]
if name == "wayland-1" or not os.environ.get("NESTED"):
    sys.exit("only for a nested compositor (NESTED=1)")
s = socket.socket(socket.AF_UNIX)
s.connect(os.path.join(os.environ["XDG_RUNTIME_DIR"], name))
def send(obj, op, fmt="", *a):
    body = struct.pack("=" + fmt, *a)
    s.sendall(struct.pack("=IHH", obj, op, 8 + len(body)) + body)
def text(t):
    b = t.encode() + b"\0"
    return struct.pack("=I", len(b)) + b + b"\0" * (-len(b) % 4)
buf = b""
def events(until):
    global buf
    while True:
        while len(buf) >= 8 and len(buf) >= (n := struct.unpack("=IHH", buf[:8])[2]):
            obj, op, _ = struct.unpack("=IHH", buf[:8])
            body, buf = buf[8:n], buf[n:]
            if obj == 1 and op == 0:
                sys.exit(f"wayland error {body!r}")
            yield obj, op, body
            if obj == until:
                return
        buf += s.recv(65536)
send(1, 1, "I", 2)  # get_registry
send(1, 0, "I", 3)  # sync
globals_ = {}
for obj, op, body in events(3):
    if obj == 2 and op == 0:
        at, n = struct.unpack("=II", body[:8])
        globals_[body[8 : 8 + n - 1].decode()] = at
want = "zwlr_virtual_pointer_manager_v1"
b = struct.pack("=I", globals_[want]) + text(want) + struct.pack("=II", 1, 4)
s.sendall(struct.pack("=IHH", 2, 0, 8 + len(b)) + b)
send(4, 0, "II", 0, 5)  # create_virtual_pointer
W, H, *do = sys.argv[1:]
now = lambda: int(time.monotonic() * 1000) & 0xFFFFFFFF
BUTTON = {"left": 0x110, "right": 0x111, "middle": 0x112}
sync = 6
while do:
    what = do.pop(0)
    if what == "move":
        send(5, 1, "IIIII", now(), int(float(do.pop(0))), int(float(do.pop(0))), int(W), int(H))
    elif what in ("down", "up"):
        b = do.pop(0) if do and do[0] in BUTTON else "left"
        send(5, 2, "III", now(), BUTTON[b], what == "down")
    elif what == "wheel":
        n = int(do.pop(0))
        send(5, 5, "I", 0)
        send(5, 7, "IIii", now(), 0, n * 15 * 256, n)
    elif what == "wait":
        time.sleep(int(do.pop(0)) / 1000)
    send(5, 4)
    send(1, 0, "I", sync)
    for _ in events(sync):
        pass
    sync += 1
    time.sleep(0.03)
