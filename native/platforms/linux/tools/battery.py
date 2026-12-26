#!/usr/bin/env python3
"""What the app costs on the battery, by turns, in windows that are seen. From a terminal in Hyprland, the charger out:

  native/platforms/linux/tools/battery.py            all of it, 13 minutes
  native/platforms/linux/tools/battery.py --dry      says what it would do and what the computer is like now
  --mains [--short]     lets it run on mains, for a try (the watts say nothing then); short: one round of a few seconds each
  --busy                lets it run although other programs keep the processor at work
  --only land,rain      these alone (names below), beside the desk

It goes to an empty workspace and comes back to yours at the end. Don't touch the computer meanwhile; Ctrl+C in its terminal ends it,
as does the charger. It never logs in to MUME: the app has a folder of its own and a stand-in for the game (tools/lab-mume.ts).

A window that nobody sees draws neither the map nor the weather (map-rest.sh), and the screen itself is dearer for a light picture than
for a black one: so nothing of this can be measured on a hidden workspace. The two programs are those of
battery-builds.sh; MAIN=, LAB=: others.
"""
import atexit, glob, json, os, re, shutil, signal, socket, statistics, subprocess, sys, time

HOME = os.path.expanduser('~')
NATIVE = os.path.realpath(os.path.join(os.path.dirname(__file__), '../../..'))
WORK = f'{HOME}/.cache/webcockpit-battery'
BUILDS = {'main': os.environ.get('MAIN', f'{WORK}/main'), 'lab': os.environ.get('LAB', f'{WORK}/lab')}  # (battery-builds.sh makes them)
# name: what it is, which build, the lab's kind of map, the map alone in full screen, what the stand-in is told
STATES = {
    'desk': ('the desk alone, no app', None, None, False, ''),
    'main': ("today's app, Flat in its pane", 'main', None, False, ''),
    'flat': ('new, Flat in its pane', 'lab', 'flat', False, ''),
    'parchment': ('new, Parchment in its pane', 'lab', 'parchment', False, ''),
    'board': ('new, Board in its pane', 'lab', 'board', False, ''),
    'land': ('new, Landscape in its pane', 'lab', 'land', False, ''),
    'full': ('new, Landscape filling the screen', 'lab', 'land', True, ''),
    'walk': ('new, Landscape, walking 4 rooms a second', 'lab', 'land', False, 'walk 9999'),
    'rain': ('new, Landscape in rain', 'lab', 'land', False, 'sky "'),
}
args = sys.argv[1:]
known = {'--dry', '--mains', '--short', '--only', '--busy'}
only = args[args.index('--only') + 1].split(',') if '--only' in args[:-1] else [n for n in STATES if n != 'desk']
if any(a.startswith('-') and a not in known for a in args) or any(n not in STATES for n in only):
    sys.exit(__doc__ + '\nnames: ' + ', '.join(STATES))
MAINS, SHORT = '--mains' in args, '--short' in args
SETTLE, SPAN = (6, 5) if SHORT else (14, 27)


def read(path, other=''):
    try:
        with open(path) as f:
            return f.read().strip()
    except OSError:
        return other


def run(*a):
    return subprocess.run(a, capture_output=True, text=True).stdout.strip()


# --- what the computer says ---

BAT = next((d for d in sorted(glob.glob('/sys/class/power_supply/BAT*')) if read(d + '/type') == 'Battery'), None)
if not BAT:
    sys.exit('No battery here.')


def num(name):
    v = read(f'{BAT}/{name}')
    return int(v) if v.lstrip('-').isdigit() else None


def watts():
    p = num('power_now')
    return abs(p) / 1e6 if p is not None else abs(num('current_now') or 0) * (num('voltage_now') or 0) / 1e12


def size():
    """What the battery holds when full, and as new: watt hours."""
    if num('energy_full'):
        return num('energy_full') / 1e6, (num('energy_full_design') or 0) / 1e6
    # (It counts ampere hours: times the volts it is made for.)
    v = (num('voltage_min_design') or num('voltage_now')) / 1e12
    return num('charge_full') * v, (num('charge_full_design') or 0) * v


def mains():
    on = any(read(d + '/online') == '1' for d in glob.glob('/sys/class/power_supply/*') if read(d + '/type') in ('Mains', 'USB'))
    return on or read(BAT + '/status') != 'Discharging'


def light():
    return [(d.split('/')[-1], int(read(d + '/brightness', '0')), int(read(d + '/max_brightness', '1'))) for d in sorted(glob.glob('/sys/class/backlight/*'))]


def locked():
    return run('loginctl', 'show-session', os.environ.get('XDG_SESSION_ID', 'self'), '-p', 'LockedHint', '--value') == 'yes'


def jiffies():
    """Of all processors together: at work."""
    v = [int(x) for x in read('/proc/stat').split('\n')[0].split()[1:9]]
    return sum(v) - v[3] - v[4]


def used(pid):
    v = read(f'/proc/{pid}/stat').rsplit(')', 1)[-1].split()
    return int(v[11]) + int(v[12]) if v else 0


def card(pid):
    """Seconds the card has drawn for a process, as its driver counts them."""
    n = {}
    for f in glob.glob(f'/proc/{pid}/fdinfo/*'):
        s = read(f)
        m, e = re.search(r'^drm-client-id:\s*(\d+)', s, re.M), re.search(r'^drm-engine-render:\s*(\d+)', s, re.M)
        if m and e:
            n[m[1]] = int(e[1])
    return sum(n.values()) / 1e9


# --- Hyprland, whichever the environment names (battery-try.sh has one of its own) ---

sign = os.environ.get('HYPRLAND_INSTANCE_SIGNATURE')
if not sign:
    sys.exit('This wants Hyprland: start it from a terminal there.')
compositor = int(read(f'{os.environ["XDG_RUNTIME_DIR"]}/hypr/{sign}/hyprland.lock').split('\n')[0])


def hypr(what):
    return json.loads(run('hyprctl', what, '-j'))


def do(what):
    run('hyprctl', 'dispatch', what)


def place():
    return hypr('activeworkspace')['id']


def window(pid, cls):
    return next((c for c in hypr('clients') if c['pid'] == pid and c['class'] == cls), None)


# --- the app ---

live = []


def stop():
    while live:
        p = live.pop()
        p.terminate()
        try:
            p.wait(5)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()


def start(state):
    _, build, style, full, says = STATES[state]
    home = f'{WORK}/{build}-folder'
    os.makedirs(home, exist_ok=True)
    with open(f'{home}/lab.json', 'w') as f:
        json.dump({'map': {'style': style or 'flat'}}, f)
    with open(f'{home}/settings.json', 'w') as f:
        json.dump({'windows': {'map': {'cols': 80, 'rows': 30}} if full else {}}, f)
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    log = open(f'{WORK}/{state}.log', 'w')
    mume = subprocess.Popen(['node', f'{NATIVE}/tools/lab-mume.ts', str(port)], env={**os.environ, 'IN': 'Gittan', 'DO': says, 'SEED': '1'}, stdout=subprocess.PIPE, stderr=log, start_new_session=True)
    live.append(mume)
    if b'rooms' not in mume.stdout.readline():
        raise RuntimeError(f'the stand-in did not start: see {WORK}/{state}.log')
    app = subprocess.Popen([f'{WORK}/{build}-app/mumecockpit', '--enter', '--cloud', 'none', '--tcp', f'127.0.0.1:{port}', '--dir', home], stdout=log, stderr=log, start_new_session=True)
    live.append(app)
    for _ in range(50):
        time.sleep(0.2)
        if app.poll() is not None:
            break
        if w := window(app.pid, 'mumecockpit-map' if full else 'mumecockpit'):
            if full:
                do(f'hl.dsp.focus({{ window = "address:{w["address"]}" }})')
                do(f'hl.dsp.window.fullscreen({{ mode = "fullscreen", window = "address:{w["address"]}" }})')
            return app
    raise RuntimeError(f'no window of the app: see {WORK}/{state}.log')


class Ended(Exception):
    pass


def measure(state, there):
    app = start(state) if state != 'desk' else None
    own = [app.pid, compositor] if app else [compositor]
    now = lambda: (time.time(), jiffies(), [used(p) for p in own], [card(p) for p in own])
    bad, w = set(), []

    def look():
        if mains() and not MAINS:
            raise Ended('the charger came in')
        if app and app.poll() is not None:
            raise RuntimeError(f'the app ended: see {WORK}/{state}.log')
        if place() != there:
            bad.add('another workspace was shown')

    t = time.time()
    while time.time() - t < SETTLE:
        time.sleep(1)
        look()
    a, bright = now(), light()
    while time.time() - a[0] < SPAN:
        time.sleep(1)
        w.append(watts())
        look()
        if light() != bright:
            bad.add('the brightness changed')
    b = now()
    if locked():
        bad.add('the screen was locked')
    said = read(f'{WORK}/{state}.log') if app else ''
    if 'no font' in said or (STATES[state][2] not in (None, 'flat') and 'was made in' not in said):
        raise RuntimeError(f'the app had no map or no fonts, so its cost says nothing: see {WORK}/{state}.log')
    s, hz = b[0] - a[0], os.sysconf('SC_CLK_TCK')
    cpu = [100 * (y - x) / hz / s for x, y in zip(a[2], b[2])]
    gpu = [100 * (y - x) / s for x, y in zip(a[3], b[3])]
    seen = app and window(app.pid, 'mumecockpit-map' if STATES[state][3] else 'mumecockpit')
    if app and not seen:
        bad.add('its window was gone')
    stop()
    return {
        'state': state, 'at': round(a[0]), 'watts': round(statistics.mean(w), 3), 'each': [round(x, 3) for x in w], 'values': len(set(w)),
        'app': round(cpu[0], 1) if app else 0, 'appCard': round(gpu[0], 1) if app else 0, 'desk': round(cpu[-1], 1), 'deskCard': round(gpu[-1], 1),
        'others': round(100 * (b[1] - a[1]) / hz / s - sum(cpu), 1), 'light': bright, 'size': seen and seen['size'], 'full': bool(seen and seen['fullscreen']), 'bad': sorted(bad),
    }


# --- before ---

full, new = size()
profile = run('powerprofilesctl', 'get') or read('/sys/firmware/acpi/platform_profile', 'unknown')
states = ['desk'] + [n for n in STATES if n in only and n != 'desk']
turns = states if SHORT else states + states[::-1]
screen = next((m for m in hypr('monitors') if m['focused']), hypr('monitors')[0])
print(f'battery  {full:.1f} Wh when full ({new:.1f} as new), {read(BAT + "/capacity")} % now, {read(BAT + "/status")}')
print(f'power    profile {profile} (not changed by this)')
print(f'screen   {screen["name"]} {screen["width"]} x {screen["height"]}, {screen["refreshRate"]:.0f} a second; brightness ' + (', '.join(f'{n} {a} of {b}' for n, a, b in light()) or 'unknown') + ' (not changed by this)')
for k, p in BUILDS.items():
    print(f'{k:8} {p}, {read(p + ".commit", "of no known commit")}, built {time.strftime("%d %b %H:%M", time.localtime(os.path.getmtime(p)))}' if os.path.exists(p) else f'{k:8} {p} IS MISSING')
j = jiffies()
time.sleep(3)
others = 100 * (jiffies() - j) / os.sysconf('SC_CLK_TCK') / 3
most = [l.split(None, 1) for l in run('ps', '-eo', 'pcpu,comm', '--sort=-pcpu').split('\n')[1:5]]
print(f'others   the computer works at {others:.0f} % of a core now; most since they began: ' + ', '.join(f'{c} {p} %' for p, c in most))
print(f'turns    {len(turns)} of {SETTLE} + {SPAN} s, some {len(turns) * (SETTLE + SPAN + 2) / 60:.0f} minutes: ' + ' '.join(turns), flush=True)
if '--dry' in args:
    sys.exit()
if any(not os.path.exists(p) for p in BUILDS.values()):
    sys.exit('A build is missing: native/platforms/linux/tools/battery-builds.sh makes them (on mains).')
if any(not os.environ.get(k.upper()) and not os.path.exists(f'{WORK}/assets-{k}/map/arda.mm2') for k in BUILDS):
    sys.exit('The builds have no map beside them: native/platforms/linux/tools/battery-builds.sh again (on mains).')
if mains() and not MAINS:
    sys.exit('On mains: pull the charger out first, and give it half a minute. (--mains: a try, whose watts say nothing.)')
if os.path.exists('/tmp/webcockpit-lab-measuring') and 'LAB_MEASURING' not in os.environ:
    sys.exit('A measuring of the lab is going on (/tmp/webcockpit-lab-measuring): wait until it is done, or both are wrong.')
if not MAINS and int(read(BAT + '/capacity', '100')) < 15:
    sys.exit('Under 15 %: charge it first.')
if others > 100 and not MAINS and '--busy' not in args:
    sys.exit('Other programs are at work: that costs more than what is to be measured. Let them end (agents, builds, tests), then again. (--busy: all the same.)')
os.makedirs(WORK, exist_ok=True)
for k, p in BUILDS.items():  # (New ones made in the middle of it change nothing. The app reads `assets` beside itself: map, fonts.)
    run('rm', '-r', '-f', f'{WORK}/{k}-app')
    os.makedirs(f'{WORK}/{k}-app')
    shutil.copy2(p, f'{WORK}/{k}-app/mumecockpit')
    if os.path.isdir(f'{WORK}/assets-{k}') and not os.environ.get(k.upper()):
        shutil.copytree(f'{WORK}/assets-{k}', f'{WORK}/{k}-app/assets')

# --- all by turns ---

# (The desk dims and locks itself while nobody touches it: not until this has ended.)
awake = subprocess.Popen(['systemd-inhibit', '--what=idle', '--who=battery.py', '--why=Measuring the battery', 'cat'], stdin=subprocess.PIPE)
home = place()


def end():
    stop()
    if awake.poll() is None:
        awake.stdin.close()
        awake.wait()
    if place() != home:
        do(f'hl.dsp.focus({{ workspace = "{home}" }})')


atexit.register(end)
signal.signal(signal.SIGINT, signal.default_int_handler)  # (Also when it was started with that turned off.)
for s in (signal.SIGTERM, signal.SIGHUP):
    signal.signal(s, lambda *_: sys.exit(1))
got, why = [], ''
try:
    print('\nIt begins in 5 s, on an empty workspace. Hands off until your own comes back.', flush=True)
    time.sleep(5)
    if awake.poll() is not None:
        raise RuntimeError('the desk could not be kept awake (systemd-inhibit)')
    do('hl.dsp.focus({ workspace = "empty" })')
    time.sleep(1)
    there = place()
    for i, s in enumerate(turns):
        r = measure(s, there)
        got.append(r)
        print(f'{i + 1:2}/{len(turns)} {s:10}{r["watts"]:6.2f} W  app: processor {r["app"]:5.1f} %, card {r["appCard"]:4.1f} %  desk: {r["desk"]:4.1f}, {r["deskCard"]:4.1f} %  others {r["others"]:5.1f} %' + ''.join('  ! ' + b for b in r['bad']), flush=True)
except (Ended, RuntimeError) as e:
    why = str(e)
except KeyboardInterrupt:
    why = 'it was stopped'
end()
after = run('powerprofilesctl', 'get')
if after and after != profile:
    why = '; '.join(x for x in (why, f'the power profile went from {profile} to {after} meanwhile') if x)

# --- what it comes to ---

out = f'{WORK}/{time.strftime("%m%d-%H%M")}{"-mains" if MAINS else ""}.json'
with open(out, 'w') as f:
    json.dump({'full': full, 'new': new, 'profile': profile, 'mains': MAINS, 'turns': got, 'ended': why}, f, indent=1)
by = {s: [r for r in got if r['state'] == s and not r['bad']] for s in states}
mean = {s: statistics.mean(r['watts'] for r in rs) for s, rs in by.items() if rs}
print(f'\n{"":44}{"watts":>7}{"over desk":>11}{"hours":>8}{"each turn":>15}{"app":>9}{"card":>7}')
for s, w in mean.items():
    rs = by[s]
    over = f'{w - mean["desk"]:+.1f}' if 'desk' in mean and s != 'desk' else ''
    hours = f'{full / w:.1f}' if w > 0.5 else '-'
    each = ' / '.join(f'{r["watts"]:.1f}' for r in rs)
    print(f'{STATES[s][0]:44}{w:7.1f}{over:>11}{hours:>8}{each:>15}{statistics.mean(r["app"] for r in rs):7.0f} %{statistics.mean(r["appCard"] for r in rs):5.0f} %')
print(f'\nhours: from full ({full:.1f} Wh) to empty at that alone. app: % of one core; card: % of its time.')
twice = [rs[0]['watts'] - rs[-1]['watts'] for rs in by.values() if len(rs) > 1]
if MAINS:
    print("A TRY ON MAINS: the watts and hours above say nothing, and the app keeps its pace for mains, not the battery's.")
elif len(twice) > 2:
    # (Two turns that differ by d: a line's mean is off by some d / 2; over all lines together, twice that for 95 %.)
    e = (sum(d * d for d in twice) / len(twice)) ** 0.5
    print(f'how sure: about +-{e:.1f} W for a line, +-{e * 1.4:.1f} W between two (95 %, from how the two turns of each differ). What differs by less is no difference.')
else:
    print('how sure: not known, too few were measured twice.')
few = sorted({r['state'] for r in got if r['values'] < 5})
if few and not MAINS:
    print(f'The battery told its watts seldom ({", ".join(few)}: under 5 values in a turn): less sure than it looks.')
if got:
    o = [r['others'] for r in got]
    mid = statistics.median(o)
    print(f'Other programs: {min(o):.0f} to {max(o):.0f} % of a core.' + ''.join(f' More than usual in a turn of {r["state"]} ({r["others"]:.0f} %).' for r in got if r['others'] > mid + 40))
if any(r['light'] != got[0]['light'] for r in got):
    print('! The brightness was not the same in all turns.')
if left := [f'{r["state"]} ({", ".join(r["bad"])})' for r in got if r['bad']]:
    print('Left out: ' + '; '.join(left))
if why:
    print(f'! It ended early or was disturbed: {why}.')
print(f'All of it: {out}')
