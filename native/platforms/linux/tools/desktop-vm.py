#!/usr/bin/env python3
"""A whole desktop (Fedora's live image: GNOME, KDE) in a virtual machine that shows nothing here.

  desktop-vm.py start <folder>      boots <folder>/live.iso and waits; ends with `stop` (in the background)
  desktop-vm.py run <folder> <cmd>  as root in it, says what it said and ends as it ended; `-`: from stdin
  desktop-vm.py user <folder> <cmd> as the desktop's user, in its session
  desktop-vm.py shot <folder> <out.png>   desktop-vm.py key <folder> <qemu's names: ctrl-l ret a…>
  desktop-vm.py type <folder> <text>      desktop-vm.py click <folder> <x> <y> [left|right|middle] [times]
  desktop-vm.py stop <folder>

FILES=<folder>: is /files in it, as it was at the start. WC_QEMU=<folder that holds usr/>, else the system's.
GAME=<port>: that port here is 10.0.2.100:4000 in it. It reaches nothing else: no network.
"""
import base64, json, os, re, socket, subprocess, sys, time

what, d, rest = sys.argv[1], os.path.abspath(sys.argv[2]), sys.argv[3:]
at = lambda n: os.path.join(d, n)
W, H = 1920, 1080


def qmp(*asks):
    s = socket.socket(socket.AF_UNIX); s.connect(at('qmp')); f = s.makefile('rw')
    f.readline()
    for a in [{'execute': 'qmp_capabilities'}, *asks]:
        f.write(json.dumps(a) + '\n'); f.flush()
        while True:
            r = json.loads(f.readline())
            if 'error' in r: raise SystemExit(r['error']['desc'])
            if 'return' in r: break


def press(names):
    ks = [{'type': 'qcode', 'data': k} for k in names.split('-')]
    qmp({'execute': 'send-key', 'arguments': {'keys': ks, 'hold-time': 40}}); time.sleep(0.12)


def run(cmd, most=60):
    """The root shell on the serial line; the command goes over as base64, so nothing in it matters to the line."""
    s = socket.socket(socket.AF_UNIX); s.connect(at('serial')); s.settimeout(most)
    n = f'{time.time_ns()}'
    b = base64.b64encode(cmd.encode()).decode()
    s.sendall(b'\x03\n'); time.sleep(0.2)  # (what an earlier one left hanging)
    s.sendall(b'stty -echo cols 9999; : > /tmp/c\n')
    for i in range(0, len(b), 800): s.sendall(f'echo {b[i:i+800]} >> /tmp/c\n'.encode()); time.sleep(0.02)
    s.sendall(f'base64 -d /tmp/c > /tmp/c.sh; timeout -k 1 {most - 3:.0f} bash /tmp/c.sh > /tmp/o 2>&1 < /dev/null; e=$?; echo "<<""{n}"; base64 -w 900 /tmp/o; echo ">>""{n} $e"\n'.encode())
    got = b''
    while not (m := re.search(rf'<<{n}\r?\n(.*?)>>{n} (\d+)'.encode(), got, re.S)):
        try: got += s.recv(65536)
        except TimeoutError: raise SystemExit(f'no answer in {most} s: {got[-400:]!r}')
    return base64.b64decode(re.sub(rb'\s', b'', m[1])), int(m[2])


def start():
    q = os.environ.get('WC_QEMU', ''); usr = f'{q}/usr'
    env = {**os.environ, 'LD_LIBRARY_PATH': f'{usr}/lib', 'QEMU_MODULE_DIR': f'{usr}/lib/qemu'} if q else None
    for f in ('linux', 'initrd'):
        subprocess.run(['bsdtar', '-xf', at('live.iso'), '-C', d, '--strip-components', '3', f'boot/x86_64/loader/{f}'], check=True)
    cfg = subprocess.run(['bsdtar', '-xOf', at('live.iso'), 'boot/grub2/grub.cfg'], capture_output=True, text=True, check=True).stdout
    label = re.search(r'CDLABEL=(\S+)', cfg)[1]
    for f in ('qmp', 'serial'):
        if os.path.exists(at(f)): os.remove(at(f))
    nic = 'user,model=virtio-net-pci,restrict=on'
    if os.environ.get('GAME'): nic += f",guestfwd=tcp:10.0.2.100:4000-tcp:127.0.0.1:{int(os.environ['GAME'])}"
    a = [f'{usr}/bin/qemu-system-x86_64', '-name', 'cockpit-linux', '-machine', 'q35,accel=kvm', '-cpu', 'host', '-smp', '6', '-m', os.environ.get('MEM', '5G'),
         *(['-L', f'{usr}/share/qemu'] if q else []),
         '-kernel', at('linux'), '-initrd', at('initrd'),
         '-append', f'root=live:CDLABEL={label} rd.live.image quiet systemd.debug_shell=ttyS0 enforcing=0',
         '-drive', f"file={at('live.iso')},media=cdrom,readonly=on,if=none,id=cd", '-device', 'ide-cd,drive=cd',
         '-device', f'VGA,edid=on,xres={W},yres={H}', '-device', 'qemu-xhci', '-device', 'usb-tablet', '-nic', nic,
         '-display', 'none', '-qmp', f"unix:{at('qmp')},server=on,wait=off", '-serial', f"unix:{at('serial')},server=on,wait=off"]
    if os.environ.get('FILES'):
        subprocess.run(['mksquashfs', os.environ['FILES'], at('files.img'), '-noappend', '-quiet', '-no-progress', '-comp', 'zstd', '-Xcompression-level', '1'], check=True)
        a += ['-drive', f"file={at('files.img')},format=raw,readonly=on,if=virtio"]
    os.execvpe('nice', ['nice', '-n', '5', *a], env or os.environ)


if what == 'start': start()
elif what in ('run', 'user'):
    cmd = sys.stdin.read() if rest[0] == '-' else ' '.join(rest)
    if what == 'user':
        b = base64.b64encode(cmd.encode()).decode()
        cmd = f'''u=$(loginctl list-users --no-legend | awk '$1 >= 1000 {{ print $2; exit }}'); i=$(id -u $u)
echo {b} | base64 -d > /tmp/u.sh; chmod 644 /tmp/u.sh
systemctl --user -M $u@ show-environment | grep -E '^(WAYLAND_DISPLAY|DISPLAY|XDG_|DBUS|XAUTH|KDE|DESKTOP)' | sed "s/^/export /" > /tmp/u.env
echo "export XDG_RUNTIME_DIR=/run/user/$i DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$i/bus" >> /tmp/u.env
runuser -u $u -- bash -c '. /tmp/u.env; cd; . /tmp/u.sh' '''
    out, code = run(cmd, float(os.environ.get('MOST', 60)))
    sys.stdout.buffer.write(out); raise SystemExit(code)
elif what == 'shot': qmp({'execute': 'screendump', 'arguments': {'filename': os.path.abspath(rest[0]), 'format': 'png'}})
elif what == 'key':
    for k in rest: press(k)
elif what == 'type':
    names = {' ': 'spc', '/': 'slash', '.': 'dot', '-': 'minus', '#': 'shift-3', '\n': 'ret', ',': 'comma', '_': 'shift-minus'}
    for c in ' '.join(rest): press(names.get(c, f'shift-{c.lower()}' if c.isupper() else c))
elif what == 'click':
    x, y = (int(int(v) * 32767 / m) for v, m in zip(rest[:2], (W, H)))
    b, n = (rest[2:3] or ['left'])[0], int((rest[3:4] or ['1'])[0])
    go = lambda *e: qmp({'execute': 'input-send-event', 'arguments': {'events': list(e)}})
    go({'type': 'abs', 'data': {'axis': 'x', 'value': x}}, {'type': 'abs', 'data': {'axis': 'y', 'value': y}}); time.sleep(0.15)
    for _ in range(n):
        for down in (True, False): go({'type': 'btn', 'data': {'button': b, 'down': down}}); time.sleep(0.06)
elif what == 'stop': qmp({'execute': 'quit'})
else: raise SystemExit(__doc__)
