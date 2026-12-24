#!/usr/bin/env python3
"""A keyboard with a real layout and a mouse, for checks: keyboard.py <layout> <key>...
Keys by their place on a US keyboard with what is held before them (AltGr+2,
Shift+a, F1, Enter), in the compositor of $WAYLAND_DISPLAY. wtype makes a
layout of its own instead, where no key has the place it has at the player's.
Among the keys: at:0.5,0.2 (shares of the screen), down, up, click, middle, right, wait:0.5."""
import os, socket, struct, subprocess, sys, time

NAMES = ('Esc 1 2 3 4 5 6 7 8 9 0 - = Backspace Tab q w e r t y u i o p [ ] Enter Ctrl a s d f g h j k l ; \' ` Shift \\ '
         'z x c v b n m , . / RShift KP* Alt Space Caps F1 F2 F3 F4 F5 F6 F7 F8 F9 F10').split()
CODE = {n: i + 1 for i, n in enumerate(NAMES)} | {'AltGr': 100, 'Up': 103, 'Down': 108, 'Left': 105, 'Right': 106, 'F11': 87, 'F12': 88}
MASK = {'Shift': 1, 'Ctrl': 4, 'Alt': 8, 'AltGr': 0x80}

keymap = subprocess.run(['xkbcli', 'compile-keymap', '--layout', sys.argv[1]], check=True, capture_output=True).stdout + b'\0'
at = os.environ['WAYLAND_DISPLAY']
s = socket.socket(socket.AF_UNIX)
s.connect(at if at.startswith('/') else os.path.join(os.environ['XDG_RUNTIME_DIR'], at))

def text(t):
    b = t.encode() + b'\0'
    return struct.pack('=I', len(b)) + b.ljust((len(b) + 3) & ~3, b'\0')

def say(obj, op, body=b'', fds=()):
    m = struct.pack('=II', obj, (len(body) + 8) << 16 | op) + body
    socket.send_fds(s, [m], fds) if fds else s.sendall(m)

def sync(n):
    """Everything up to here is done; the names of what the compositor has."""
    say(1, 0, struct.pack('=I', n))
    buf, has = b'', {}
    while True:
        while len(buf) < 8 or len(buf) < struct.unpack('=I', buf[4:8])[0] >> 16:
            got = s.recv(65536)
            if not got:
                sys.exit('the compositor hung up')
            buf += got
        obj, word = struct.unpack('=II', buf[:8])
        body, buf = buf[8:word >> 16], buf[word >> 16:]
        if obj == 1 and word & 0xffff == 0:
            sys.exit(f'refused: {body}')
        if obj == 2 and word & 0xffff == 0:
            name, n_ = struct.unpack('=II', body[:8])
            has[body[8:8 + n_ - 1].decode()] = name
        if obj == n:
            return has

say(1, 1, struct.pack('=I', 2))  # wl_registry
has = sync(3)
def bind(what, obj):
    say(2, 0, struct.pack('=I', has[what]) + text(what) + struct.pack('=II', 1, obj))
bind('wl_seat', 4)
bind('zwp_virtual_keyboard_manager_v1', 5)
say(5, 0, struct.pack('=II', 4, 6))
fd = os.memfd_create('keymap')
os.write(fd, keymap)
say(6, 0, struct.pack('=II', 1, len(keymap)), [fd])
sync(7)
if 'zwlr_virtual_pointer_manager_v1' in has:
    bind('zwlr_virtual_pointer_manager_v1', 8)
    say(8, 0, struct.pack('=II', 4, 9))
now = lambda: int(time.monotonic() * 1000) & 0xffffffff

def mouse(what, *v):
    say(9, what, struct.pack(f'={len(v) + 1}I', now(), *v))
    say(9, 4)
    time.sleep(0.05)

def button(n, down):
    mouse(2, n, down)

def press(code, down):
    say(6, 1, struct.pack('=III', now(), code, down))
    time.sleep(0.02)

for i, key in enumerate(sys.argv[2:]):
    if key.startswith('at:'):
        x, y = (int(float(v) * 10000) for v in key[3:].split(','))
        mouse(1, x, y, 10000, 10000)
        continue
    if key.startswith('wait:'):
        time.sleep(float(key[5:]))
        continue
    if key in ('down', 'up', 'click', 'middle', 'right'):
        n = {'middle': 0x112, 'right': 0x111}.get(key, 0x110)
        if key != 'up':
            button(n, 1)
        if key != 'down':
            button(n, 0)
        continue
    *held, k = key.split('+') if len(key) > 1 else [key]
    mask = 0
    for h in held:
        press(CODE[h], 1)
        mask |= MASK[h]
        say(6, 2, struct.pack('=IIII', mask, 0, 0, 0))
    press(CODE[k], 1)
    press(CODE[k], 0)
    for h in reversed(held):
        press(CODE[h], 0)
        mask &= ~MASK[h]
        say(6, 2, struct.pack('=IIII', mask, 0, 0, 0))
    time.sleep(0.05)
sync(10 if 'zwlr_virtual_pointer_manager_v1' in has else 8)
time.sleep(0.2)
