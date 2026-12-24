// Server text -> the window's frame handed to the compositor, for tt++ in kitty and
// for WebCockpit in the real Firefox, on a Wayland desktop. No MUME, no camera.
//
//   node commit-bench.mjs <kitty|tmux|mudlet|mmclient|native|firefox|chromium> [sends=200] [split=0] [warm=20]
//
// A loopback server plays MUME: telnet on TCP for tt++, the same bytes over a
// WebSocket for WebCockpit (a production build served by `vite preview`, URL in
// WC_URL). It sends one `look` reply at random intervals and notes when. The
// client runs with WAYLAND_DEBUG=1, which logs every protocol message with a
// microsecond wall clock: per send we take the first wl_surface.commit with a new buffer after it
// (the frame with the text is handed over) and the first frame callback `done`
// after that commit (the compositor has begun the output frame that shows it).
// After the commit both clients share the same path to the screen.
//
// split=N sends the reply in two halves N ms apart (a reply in two TCP segments).
// WC_GMCP=1 (browsers): each reply carries Room.Info (the next room of map-demo.log)
//   and Char.Vitals in the same frame, as a real `look` or step does.
// WC_PREFILL=N: N lines of scrollback before the measured sends.
// WC_LOOP=1: the whole loop without the network: `l` + Enter is injected into the
//   client (kitty's remote control socket; Marionette / DevTools key events), the
//   server answers WC_DELAY ms (default 40, a round trip) after the command arrives.
//   Adds inject -> command on the wire.
//   WC_KEYS=wtype: the keys come from a virtual keyboard through the compositor instead (see below);
//   WC_KEYS=wtype-macro (browsers): one macro key (Ctrl+F8 from wtype) that sends `l`, nothing typed in the input line.
//   The injection skips the compositor's input path in all three clients.
// WC_PREFS='{"layout.frame_rate":0}': extra Firefox prefs. WC_CHROMIUM_ARGS: extra Chromium flags.
// WC_PRE: a script run on the loaded start page, after which the page is loaded again (settings
//   in IndexedDB or a localStorage flag the page reads at load; a production build has no window.__wc).
// WC_VERIFY: a script (like WC_EVAL, may return a promise) evaluated after the warm-up and again after
//   the sends; printed as verify=<json> in the header and verify(end)=<json>, and kept in the dump.
//   A trial switch must show as active here for the run to count.
// WC_PROFILE=<path> (firefox): the Gecko profiler runs from startup (MOZ_PROFILER_STARTUP) and the
//   profile of all processes is written to <path> after the sends (Services.profiler.dumpProfileToFileAsync
//   through Marionette's chrome context). WC_PROFILE_FEATURES / _FILTERS / _INTERVAL (ms) / _ENTRIES override.
//   The profile's meta.startTime is ms since the epoch: sends[i] + midnight of the dump is on the same clock.
// WC_TRACE=<path> (chromium): a Chrome trace of all processes over the sends (DevTools protocol, Tracing on the
//   browser target; categories in WC_TRACE_CATS). The file's `wcClock` maps the trace's ts (CLOCK_MONOTONIC, µs)
//   to the bench's clock: wallMs = start.wallMs + (ts - start.monoUs) / 1000. The page also leaves the
//   user-timing marks `wc-msg` and `wc-domOut` in the trace. Tracing costs time: compare with an untraced run.
// WC_IDLE=S: after the sends, S seconds with nothing sent (what the client costs at rest).
// Cost: the machine's power from RAPL (package, cores, graphics; the whole machine, so keep it
// idle otherwise), the client's CPU time (its process tree) and pictures per second.
// firefox: Marionette (port 2828) swaps the page's WebSocket for the loopback one
// before Enter MUME; the server logs in with GMCP like bench/feeds.ts loginLog.
// WC_MMAPPER=1 (kitty, tmux, mudlet, native): MMapper (the flatpak org.mume.MMapper) is started with a private
//   copy of the owner's settings and map and sits between the client and this server: client ->
//   127.0.0.1:WC_MMAPPER_PORT (4703) -> MMapper -> this server with TLS on 4704 (MMapper has no plain mode). The server offers GMCP as MUME does, turns XML
//   mode on when MMapper asks for it (GMCP MUME.Client.XML) and then sends the prompt as <prompt>.
//   In loop mode only a whole line `l` from MMapper counts as the command. MMapper's window is moved to
//   workspace WC_MMAPPER_WS (8), away from the measured client; only this run's MMapper is stopped.
//   WC_MMAPPER_CONF / WC_MMAPPER_MAP: other sources for the settings and the map (both are copied).
// WC_MMAPPER_ROOMS=1 (with WC_MMAPPER): each reply is a room of a walk in Bree (map-demo.log) as MUME
//   sends it in XML mode (<movement/>, <room><name>, <description>, <exits>, <prompt>) with GMCP
//   Event.Moved, Room.Info and Char.Vitals, so MMapper parses a room and moves its map per reply.
// WC_WEATHER=rain|heavy|snow|clouds|clear|indoors (browsers): the weather of every Char.Vitals the server sends
//   (the login's and each reply's with WC_GMCP), which is what the page's weather effects follow
//   (src/weather/signals.ts: ' ' clear, '~' clouds, "'" rain, '"' heavy rain, '*' snow, null indoors).
//   Any other value (on, off) leaves the fixture's clear sky; the series lib reads the same variable for the setting.
// WC_STONES=1 (browsers): a second after the connection the server sends four spell lines the timers know
//   (sanctuary 270 s, bless 480 s, armour 1100 s, shield 1560 s; src/timers/data/affects.ts), so the
//   Character card shows four stones that count down through the run.
// mmclient (stage 103, M70): MMapper's own integrated client (its "Client Panel", src/client/ in MMapper) is the
//   measured client; WC_MMAPPER is implied. MMapper is started as above (the same private settings, TLS to 4704, the
//   same server bytes: WILL GMCP, XML when MMapper asks), but with WAYLAND_DEBUG=1 and QT_QPA_PLATFORM=wayland (the
//   flatpak's own default is `wayland;xcb`; forced so a fallback to Xwayland cannot pass unseen), and its window stays
//   on the active workspace (the bench's), focused, with the workspace's whole tiling area (as a lone kitty has: see
//   startClient; floated over a window already there rather than sharing a tile with it). The private settings lose the owner's
//   `Window State` (General), so the docks are MMapper's defaults: the Client Panel docked left of the map. The
//   owner's Hyprland rule floats and pins MMapper: the bench unpins it and gives it that area. The panel opens on its Play page;
//   a Space from wtype reaches MMapper but not the button, so the button is clicked through the compositor's virtual
//   pointer (wlclick.c, built to ~/.cache/webcockpit-latency/wlclick or WC_WLCLICK) at WC_MMC_PLAY (default 490,153
//   logical px from the window's corner; again after 3 s if no connection came, three tries), the pointer then parked
//   on the bar. The internal client connects to the proxy (a virtual socket, no TCP), which connects to this server.
//   On connecting the client gives the focus to its input line, so WC_KEYS=wtype (required with WC_LOOP) types
//   `l` + Enter there; the focus check takes MMapper's processes for the client's.
//   MMapper's flatpak runtime has an older libwayland whose WAYLAND_DEBUG clock is `[ms.µs]` of the wall clock's µs
//   in 32 bits: the parser unwraps it against the run's start.
//   The WAYLAND_DEBUG log is MMapper's stderr (its own output is in the same file; the parser reads protocol lines
//   only). The measured surface is MMapper's main window, the one with the most commits in the run: it holds the
//   map canvas (OpenGL) and the clock too, so the header and the dump give its commit rate at rest (the 5 s before
//   the first send, and the quiet stretches between replies: from 300 ms after a send to the next send or inject):
//   a commit that is a map or clock repaint can come first after a send, as powwow's prompt redraws did (M54).
//   Client CPU = MMapper's processes. The window's place is in the header (`measured window on workspace ...`).
// native (native/, P1): the native client is the measured client: WC_NATIVE_CMD (default native/app/target/release/mumecockpit)
//   with `--tcp 127.0.0.1:<port>` and WC_NATIVE_ARGS. It is one process with one window, measured as kitty is (the first
//   commit with a new buffer after the send); WC_KEYS=wtype types into it. With WC_MMAPPER it sits behind MMapper.
//   WC_NATIVE_WS=1 (stage 107): it connects by WebSocket straight to this server, as it does to MUME in play and as the
//   browsers do here, and gets the browsers' GMCP (WC_GMCP, WC_WEATHER, WC_GROUP_HZ). --marks or another check is needed.
//   With --marks in WC_NATIVE_ARGS it says before each picture whether that brings game text: the dump's
//   `textCommits` has those alone, so a picture of the map or a pane never passes for the reply's.
// WC_ROOMTEXT=1 (kitty, tmux, mudlet, no MMapper): the same visible room text, plain: the direct control.
// Loaded clients (stage 98, M42; all opt-in, nothing changes without them):
// WC_GMCP_TCP=1 (with WC_MMAPPER and WC_GMCP=vitals): GMCP to MMapper as MUME sends it, once MMapper said DO GMCP:
//   the login's Comm.Channel.List, Char.Name, Char.StatusVars, Char.Vitals, Group.Set a second after the connection,
//   and Char.Vitals in each reply. MMapper passes it on to a client that asked for GMCP (Mudlet, a loaded tt++).
// WC_TT_CONFIG=<file.tin> (kitty, tmux): tt++ reads it before the session is opened (a loaded profile).
// WC_KITTY_CMD="<program> [args]" (kitty): kitty runs this instead of tt++ (the owner's Cockpit through a wrapper);
//   it gets WC_CLIENT_PORT, the port the client must connect to.
// WC_CPU_MARK=KEY=VALUE: the client CPU also counts the processes outside the client's tree with this in their
//   environment (Cockpit: WC_COCKPIT_RUN=<its copy's HOME>, its tmux server and everything in it).
// WC_MUDLET_XML=<profile.xml> (mudlet): the profile Mudlet loads (copied into the fresh home's profile as current/).
// WC_CLIENT=powwow (kitty; stage 99, M54): kitty runs powwow (WC_POWWOW, default the build in
//   ~/.cache/webcockpit-latency/s99/powwow/inst/bin/powwow) instead of tt++: `powwow --no-config --no-tls 127.0.0.1 <port>`
//   (no definition file, its default key bindings), or with WC_POWWOW_CONFIG=<file.pow> a copy of that definition
//   file in the run's tmp dir (powwow locks and may save it) before the address. XDG_CONFIG_HOME points into tmp.
// WC_START=1 (browsers; stage 99 M48): the run stays on the start page: no Enter MUME, no connection, no sends (give
//   sends=0); the warm-up, the verify, then WC_IDLE s whose cost is the start page's. Pictures/s are read on the
//   surface with the most commits in the idle phase.
// WC_QUERY=a=1&b (browsers): the page's query string (the start sky's `skyHour`, `skyWeather`, `skyFreeze`, ...).
// WC_KILLS=1 (browsers; stage 100 M55): every measured reply comes while the Statistics pane's two slide-ins (the
//   row into the list and the card, 200 ms Web Animations each, src/chrome/stats-pane.ts) have just started. A kill
//   as MUME sends it at the end of a fight: the death line (`<mob> is dead! R.I.P.`, src/runs/events.ts) and a
//   Char.Vitals whose XP went up (2000-6000, so the kills rate differently), then the prompt. The run tracker folds a
//   kill 500 ms after its death line (KILL_FOLD_MS, Cockpit ADR 0008), and the pane loads at most once a second
//   (STATS_FEED_MS), so a death line IN the reply would start the slides half a second after that reply's text: the
//   kill frame goes WC_KILL_LEAD ms (default 530) before each measured send, the fold falls just before the reply,
//   and the slides run when its text arrives (the page's own start times, the trial build's __wcTrial100.t, tell the
//   reducer by how much). After the reply WC_KILL_GAP ms ± a third (default 700: 467-933) until the next kill, so the
//   kills are more than a second apart (one row slides per kill, none folded together): a send every 1.0-1.5 s
//   instead of 0.3-0.6 s. The XP starts at 5,800,000 (level 26, in the login's Char.Vitals too) and every reply's
//   Char.Vitals carries the XP so far (no xp_loss, no level-up in a run of a few hundred kills). Three kills in the
//   warm-up (2, 3.2 and 4.4 s after the connection) fill the card and the list before the first send. Not with
//   WC_LOOP or a split.
// WC_KILL_PROBE=ms (with WC_KILLS; stage 100 M55b): one kill more after the idle phase (outside every measured
//   figure), then ms (600 or so: the fold at 500 ms, the slides' 200 ms after it) before the end verify, so the verify
//   sees the Statistics pane's two slide-ins while they run (document.getAnimations(): 'paused' where the quiet page
//   steps them, 'running' on the browser's clock). The kill is in the header's count.
// WC_KILL_WARM=N (with WC_KILLS; stage 100 M58): N kills in the warm-up instead of three (2 s after the connection,
//   then every 1.2 s), so the Statistics list overflows its view before the first send (its `toBottom()` then writes
//   a scrollTop that moves; with fewer rows than the view holds it moves nothing).
// Stage 100 M56 (browsers; all opt-in, every Char.Vitals the server sends: the login's, each reply's with WC_GMCP and
//   WC_KILLS's): the movers of movers-100.md that follow Char.Vitals.
// WC_POSITION=resting|sleeping|standing: the `position` (src/weather/signals.ts vitalsState). Resting and sleeping
//   start the weather's body vignette (src/weather/worker/body.ts, breathing over 5.5 s at FPS_SLOW 12 Hz, indoors and
//   by day too; on Firefox's page path, ADR 0194). Asleep the game sends no weather (`weather` null is not indoors
//   then, signals.ts UNSEEING): with WC_WEATHER=indoors that is null anyway.
// WC_FOG='-'|'=': the `fog` (light, dense; src/weather/signals.ts): the fog module drifts at FPS_SLOW (fog.ts), after
//   the director's dwell and FOG_RATE fade-in (give it a warm-up of 20 s or more).
// WC_HP_FIGHT=1 (with WC_GMCP): each reply's Char.Vitals has a new exact `hp` (of maxhp 172, never the previous
//   one: 60 + 37·k mod 110), as in a fight, so the map's token feed (src/map/tokens-feed.ts, tokens and tokenHp on
//   by default) sends the worker a new HP fraction and the map posts a frame for it. With WC_GMCP=vitals the server
//   also sends one Room.Info (map-demo.log's first room) 3 s and 8 s after the connection (the map pane loads lazily:
//   a Room.Info before it is up is lost), so the map has a position and draws your token. Keep the warm-up ≥ 10 s.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import tls from 'node:tls';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const [mode = 'kitty', nArg = '200', splitArg = '0', warmArg = '20'] = process.argv.slice(2);
const N = Number(nArg);
const SPLIT = Number(splitArg);
const WARM = Number(warmArg);
const TCP_PORT = 4701;
const WS_PORT = 4702;
const WC_URL = process.env.WC_URL ?? 'http://localhost:5412/';
const START = !!process.env.WC_START;
const PAGE_URL = WC_URL + (process.env.WC_QUERY ? `?${process.env.WC_QUERY}` : '');
const here = path.dirname(new URL(import.meta.url).pathname);
const fixtures = path.resolve(here, '../../../tests/fixtures');
const tmp = fs.mkdtempSync(path.join(process.env.WC_TMP ?? os.tmpdir(), 'commit-bench-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Wall clock in ms since UTC midnight, the clock WAYLAND_DEBUG prints.
const midnight = Math.floor(Date.now() / 86_400_000) * 86_400_000;
const clock = () => performance.timeOrigin + performance.now() - midnight;
const runStartUs = (performance.timeOrigin + performance.now()) * 1000; // wall clock µs at the start (an old WAYLAND_DEBUG clock is unwrapped against it)

const IAC = 255;
const GA = Buffer.from([IAC, 249]);
const PROMPT = Buffer.concat([Buffer.from('\r\n!# Mana:Burning> '), GA]);
const lookReply = (k) =>
  [
    `Imladris Private Guest Rooms ${k}`,
    'A large bulletin board, entitled "Board of the Free Peoples", is mounted here.',
    'Erienal, the host to guests of Imladris is standing here.',
    'An elven guard is standing here at his post.',
    'A sturdy pack horse is standing here.',
    'A sturdy pack horse is standing here.',
    'A sturdy pack horse is standing here.',
    'A mountain mule (MIN) is standing here.',
    'Exits: north.',
  ].join('\r\n');

const SKY = { rain: "'", heavy: '"', snow: '*', clouds: '~', clear: ' ', indoors: null }[process.env.WC_WEATHER ?? ''];
/** A Char.Vitals line with the weather of WC_WEATHER (a full one, as the fixture's first is). */
const skyOnly = (json) => (SKY === undefined ? json : json.replace(/"weather":(?:null|"(?:[^"\\]|\\.)*")/, `"weather":${JSON.stringify(SKY)}`));
// WC_POSITION, WC_FOG (stage 100 M56): applied wherever the sky is (every Char.Vitals the server sends).
const POSITION = process.env.WC_POSITION ?? '';
if (POSITION && !['resting', 'sleeping', 'standing'].includes(POSITION)) throw new Error(`WC_POSITION=${POSITION}: resting, sleeping or standing`);
const FOG = process.env.WC_FOG ?? '';
if (FOG && FOG !== '-' && FOG !== '=') throw new Error(`WC_FOG=${FOG}: '-' or '='`);
const withSky = (json) => {
  let j = skyOnly(json);
  if (POSITION) j = j.replace(/"position":(?:null|"[^"]*")/, `"position":"${POSITION}"`);
  if (FOG) j = j.replace(/"fog":(?:null|"[^"]*")/, `"fog":${JSON.stringify(FOG)}`);
  return j;
};
// WC_HP_FIGHT (stage 100 M56): a new exact HP in each reply's Char.Vitals.
const HP_FIGHT = !!process.env.WC_HP_FIGHT;
const hpOf = (k) => 60 + ((k * 37) % 110);
if (HP_FIGHT && !process.env.WC_GMCP) throw new Error('WC_HP_FIGHT needs WC_GMCP (vitals or 1)');
const withHp = (json, k) => (HP_FIGHT ? json.replace(/"hp":\d+/, `"hp":${hpOf(k)}`) : json);
// WC_KILLS (stage 100): the character's XP, raised by every kill and carried by every Char.Vitals the server sends.
const KILLS = !!process.env.WC_KILLS;
const KILL_LEAD = Number(process.env.WC_KILL_LEAD ?? 530);
const KILL_GAP = Number(process.env.WC_KILL_GAP ?? 700);
const KILL_PROBE = KILLS ? Number(process.env.WC_KILL_PROBE ?? 0) : 0;
let xpNow = 5_800_000;
let killsSent = 0;
const withXp = (json) => (KILLS ? json.replace(/"xp":\d+/, `"xp":${xpNow}`) : json);
const KILL_MOBS = ['A huge black uruk', 'A snaga', 'An orc tracker', 'A wild boar', 'A cave troll (MIN)', 'A wolf'];
const STONE_LINES = ['You start glowing.', 'You begin to feel the light of Aman shine upon you.', 'A blue transparent wall slowly appears around you.', 'You feel protected.'];
function gmcpLogin() {
  const demo = fs.readFileSync(path.join(fixtures, 'gmcp-demo.log'), 'utf8').split('\n');
  const out = [Buffer.from([IAC, 251, 201])]; // WILL GMCP
  for (const w of ['Comm.Channel.List', 'Char.Name', 'Char.StatusVars', 'Char.Vitals', 'Group.Set']) {
    // A log line is `<µs> ESC GMCP <package> <json>`.
    const l = demo.find((x) => x.includes(`GMCP ${w} `));
    if (!l) throw new Error(`no ${w} in gmcp-demo.log`);
    const text = l.slice(l.indexOf('GMCP ') + 5);
    out.push(Buffer.concat([Buffer.from([IAC, 250, 201]), Buffer.from(w === 'Char.Vitals' ? withXp(withSky(text)) : text), Buffer.from([IAC, 240])]));
  }
  return out;
}

const gmcpFrame = (text) => Buffer.concat([Buffer.from([IAC, 250, 201]), Buffer.from(text), Buffer.from([IAC, 240])]);
const GMCP = process.env.WC_GMCP ? (() => {
  const rooms = fs.readFileSync(path.join(fixtures, 'map-demo.log'), 'utf8').split('\n').filter((l) => l.includes('GMCP Room.Info ')).map((l) => l.slice(l.indexOf('GMCP ') + 5));
  const vit = fs.readFileSync(path.join(fixtures, 'gmcp-demo.log'), 'utf8').split('\n').find((l) => l.includes('GMCP Char.Vitals '));
  const vitals = vit.slice(vit.indexOf('GMCP ') + 5);
  if (!rooms.length) throw new Error('no Room.Info in map-demo.log');
  // WC_GMCP=vitals: Char.Vitals only (a fight round: text, no map change).
  const room = process.env.WC_GMCP === 'vitals' ? () => Buffer.alloc(0) : (k) => gmcpFrame(rooms[k % rooms.length]);
  return (k) => Buffer.concat([room(k), gmcpFrame(withHp(withXp(withSky(vitals)), k).replace(/"mp":\d+/, `"mp":${100 + (k % 30)}`))]);
})() : null;
/** WC_KILLS: one kill as MUME ends a fight: the death line, the XP in Char.Vitals, the prompt. */
const killFrame = () => {
  killsSent++;
  xpNow += 2000 + ((killsSent * 7919) % 4001);
  const vit = fs.readFileSync(path.join(fixtures, 'gmcp-demo.log'), 'utf8').split('\n').find((l) => l.includes('GMCP Char.Vitals '));
  return Buffer.concat([
    Buffer.from(`\r\n${KILL_MOBS[killsSent % KILL_MOBS.length]} is dead! R.I.P.\r\n`),
    gmcpFrame(withXp(withSky(vit.slice(vit.indexOf('GMCP ') + 5)))),
    PROMPT,
  ]);
};
const LOOP = !!process.env.WC_LOOP;
const PREFILL = Number(process.env.WC_PREFILL ?? 0);
// WC_REPLY_LINES=N (browsers; stage 99 M51, heavy text): each reply carries N more lines after the look text, a fight's
//   text in MUME's colours (ANSI SGR spans, about 75 characters a line), so a reply is a screenful to parse and lay out.
const REPLY_LINES = Number(process.env.WC_REPLY_LINES ?? 0);
const FIGHT = [
  '\x1b[1;31mA huge black uruk\x1b[0m slashes you extremely hard, and you stagger back.',
  'You \x1b[33mpierce\x1b[0m a huge black uruk very hard in the left arm.',
  '\x1b[36mGibur\x1b[0m crushes a snaga hard; it screams in pain and staggers.',
  'A snaga tries to \x1b[1;35mbash\x1b[0m Gibur, but he stands firm against the blow.',
  '\x1b[32mYou feel a little better.\x1b[0m The orcs press in from the north.',
];
const fightLines = (k) => (REPLY_LINES > 0 ? '\r\n' + Array.from({ length: REPLY_LINES }, (_, i) => `${FIGHT[(k + i) % FIGHT.length]} [${k}.${i}]`).join('\r\n') : '');
let onCommand = null; // loop mode: called once when the next client bytes arrive

// ------------------------------------------------------- MMapper in between

const TERMINAL = ['kitty', 'tmux', 'mudlet'].includes(mode);
// WC_CLIENT=powwow (kitty only): powwow instead of tt++ in kitty.
const POWWOW = mode === 'kitty' && process.env.WC_CLIENT === 'powwow' ? (process.env.WC_POWWOW || path.join(os.homedir(), '.cache/webcockpit-latency/s99/powwow/inst/bin/powwow')) : null;
if (process.env.WC_CLIENT && process.env.WC_CLIENT !== 'powwow') { console.error(`WC_CLIENT=${process.env.WC_CLIENT}: only powwow is known`); process.exit(2); }
if (process.env.WC_CLIENT === 'powwow' && !POWWOW) { console.error('WC_CLIENT=powwow needs mode kitty'); process.exit(2); }
if (POWWOW && !fs.existsSync(POWWOW)) { console.error(`no powwow at ${POWWOW}`); process.exit(2); }
// mmclient: MMapper's integrated client is the measured client (WC_MMAPPER implied).
const MMCLIENT = mode === 'mmclient';
const WLCLICK = process.env.WC_WLCLICK ?? path.join(os.homedir(), '.cache/webcockpit-latency/wlclick'); // mmclient: wlclick.c, built
if (MMCLIENT && !fs.existsSync(WLCLICK)) { console.error(`no wlclick at ${WLCLICK} (build wlclick.c)`); process.exit(2); }
const MM = ((TERMINAL || mode === 'native') && !!process.env.WC_MMAPPER) || MMCLIENT;
if (MMCLIENT && LOOP && process.env.WC_KEYS !== 'wtype') { console.error('mmclient with WC_LOOP needs WC_KEYS=wtype'); process.exit(2); }
const MM_PORT = Number(process.env.WC_MMAPPER_PORT ?? 4703);
const MM_WS = Number(process.env.WC_MMAPPER_WS ?? 8);
const MM_TLS_PORT = Number(process.env.WC_MMAPPER_TLS_PORT ?? 4704); // where MMapper connects: this server, with TLS
const MM_ROOMS = MM && !!process.env.WC_MMAPPER_ROOMS;
const ROOMTEXT = TERMINAL && !MM && !!process.env.WC_ROOMTEXT;
const CLIENT_PORT = MM ? MM_PORT : TCP_PORT; // where the client connects
// What MMapper did and said: for the header and the dump.
const mm = { child: null, dir: null, log: null, version: 'v?', map: 'no map', mapState: 'unknown', windows: 'window unknown', gmcp: false, xml: false, telnet: [], packages: [], lines: 0, other: [], hypr: [] };
const PROMPT_XML = Buffer.concat([Buffer.from('\r\n<prompt>!# Mana:Burning&gt; </prompt>'), GA]);

// The rooms of WC_MMAPPER_ROOMS / WC_ROOMTEXT: seven rooms of map-demo.log's walk that have MUME's own
// ids (the Old East Road north to the Prancing Pony, then west), walked there and back, so every
// reply is one step from the last.
const WALK = [10599315, 4878120, 9545381, 15496063, 13430693, 5825144, 15177935];
const DIRS = { n: 'north', s: 'south', e: 'east', w: 'west', u: 'up', d: 'down' };
const ROOMS = MM_ROOMS || ROOMTEXT ? (() => {
  const byId = new Map();
  for (const l of fs.readFileSync(path.join(fixtures, 'map-demo.log'), 'utf8').split('\n')) {
    const i = l.indexOf('GMCP Room.Info ');
    if (i < 0) continue;
    const json = l.slice(i + 15);
    const r = JSON.parse(json);
    if (!byId.has(r.id)) byId.set(r.id, { ...r, json });
  }
  const chain = WALK.map((id) => byId.get(id));
  if (chain.some((r) => !r)) throw new Error('map-demo.log lacks a room of the walk');
  const vit = fs.readFileSync(path.join(fixtures, 'gmcp-demo.log'), 'utf8').split('\n').find((l) => l.includes('GMCP Char.Vitals '));
  const vitals = vit.slice(vit.indexOf('GMCP ') + 5);
  const period = 2 * (chain.length - 1);
  return { at: (k) => { const i = ((k % period) + period) % period; return chain[i < chain.length ? i : period - i]; }, vitals: (k) => vitals.replace(/"mp":\d+/, `"mp":${100 + (k % 30)}`) };
})() : null;
const xmlText = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Reply k as a room: in MUME's XML when `xml`, else the same visible text plain; GMCP frames first when `gmcp`. */
function roomReply(k, xml, gmcp) {
  const r = ROOMS.at(k);
  const dir = Object.entries(ROOMS.at(k - 1).exits).find(([, e]) => e.id === r.id)?.[0];
  const x = xml ? xmlText : (t) => t;
  const desc = x(r.desc).replace(/\n/g, '\r\n'); // ends with a line break
  const exits = `Exits: ${Object.entries(r.exits).map(([d, e]) => (e.flags?.includes('road') ? `=${DIRS[d]}=` : DIRS[d])).join(', ')}.`;
  const things = ['An elven guard is standing here at his post.', 'A sturdy pack horse is standing here.', 'A sturdy pack horse is standing here.'].join('\r\n');
  const head = LOOP ? '' : 'l\r\n';
  const text = xml
    ? `${head}${dir ? `<movement dir=${DIRS[dir]}/>` : ''}<room id=${r.id} area="${x(r.area)}" terrain=${r.environment}><name>${x(r.name)}</name>\r\n<description>${desc}</description>${things}\r\n</room><exits>${exits}\r\n</exits>`
    : `${head}${r.name}\r\n${desc}${things}\r\n${exits}\r\n`;
  const frames = gmcp ? [...(dir ? [gmcpFrame(`Event.Moved {"dir":"${DIRS[dir]}"}`)] : []), gmcpFrame(`Room.Info ${r.json}`), gmcpFrame(ROOMS.vitals(k))] : [];
  return Buffer.concat([...frames, Buffer.from(text), xml ? PROMPT_XML : PROMPT]);
}

/** The bytes MMapper sends to the server: telnet answered, GMCP and MPI noted, and only a whole line `l` is the command. */
function fromMmapper(s) {
  let st = 0, cmd = 0, sb = [], line = '', mpi = null;
  mm.gmcp = mm.xml = false;
  const NAMES = { 251: 'WILL', 252: 'WONT', 253: 'DO', 254: 'DONT' };
  const answered = new Set();
  const say = (c, o) => { if (!answered.has(`${c}:${o}`)) { answered.add(`${c}:${o}`); s.write(Buffer.from([IAC, c, o])); } };
  const neg = (c, o) => {
    if (mm.telnet.length < 40) mm.telnet.push(`${NAMES[c]} ${o}`);
    if (c === 253) { if (o === 201) mm.gmcp = true; else say(252, o); } // DO: GMCP is the one option the server offers
    else if (c === 251) say(254, o); // WILL: the server asks for nothing
    else if (c === 254 && o === 201) mm.gmcp = false;
  };
  const sub = (b) => {
    if (b[0] !== 201) { if (mm.telnet.length < 40) mm.telnet.push(`SB ${b[0]}`); return; }
    const t = b.subarray(1).toString('latin1');
    const sp = t.indexOf(' ');
    const pkg = sp < 0 ? t : t.slice(0, sp);
    if (mm.packages.length < 40) mm.packages.push(pkg);
    if (pkg.toLowerCase() === 'mume.client.xml') {
      let o = {};
      try { o = JSON.parse(t.slice(sp + 1)); } catch {}
      mm.xml = !!o.enable;
      if (o.enable && !o.silent) s.write('<xml>');
    }
  };
  const endMpi = () => { // MUME's older way to ask for XML mode: `~$#EX<length>\n<state>`, state 1 or 3 is on
    if (mm.packages.length < 40) mm.packages.push(`MPI:${mpi.cmd}`);
    if (mpi.cmd === 'X') mm.xml = /^[13]/.test(mpi.buf);
    mpi = null;
  };
  const text = (l) => {
    if (l.startsWith('~$#E')) { mpi = { cmd: l[4], need: Number(l.slice(5)) || 0, buf: '' }; if (!mpi.need) endMpi(); return; }
    if (!l) return;
    mm.lines++;
    if (LOOP && l.trim() === 'l') { const f = onCommand; onCommand = null; f?.(); }
    else if (mm.other.length < 20) mm.other.push(l.slice(0, 40));
  };
  return (d) => {
    for (const b of d) {
      if (st === 0) {
        if (b === IAC) st = 1;
        else if (mpi) { mpi.buf += String.fromCharCode(b); if (--mpi.need <= 0) endMpi(); }
        else if (b === 10) { text(line); line = ''; }
        else if (b !== 13 && b !== 0) line += String.fromCharCode(b);
      } else if (st === 1) {
        if (b >= 251 && b <= 254) { cmd = b; st = 2; }
        else if (b === 250) { sb = []; st = 3; }
        else st = 0;
      } else if (st === 2) { neg(cmd, b); st = 0; }
      else if (st === 3) { if (b === IAC) st = 4; else sb.push(b); }
      else if (b === 240) { sub(Buffer.from(sb)); st = 0; }
      else { sb.push(b); st = 3; }
    }
  };
}

const iniName = (t) => (t === 'General' ? '%General' : t.replace(/ /g, '%20'));
/** The value of a key of a QSettings ini file ('' when absent). */
function iniGet(text, group, key) {
  const lines = text.split('\n');
  const a = lines.findIndex((l) => l.trim() === `[${iniName(group)}]`);
  if (a < 0) return '';
  for (let i = a + 1; i < lines.length && !lines[i].startsWith('['); i++) if (lines[i].startsWith(`${iniName(key)}=`)) return lines[i].slice(iniName(key).length + 1).trim();
  return '';
}
/** Sets a key of a QSettings ini file; `null` removes it. */
function iniSet(text, group, key, value) {
  const lines = text.split('\n');
  const k = iniName(key);
  const a = lines.findIndex((l) => l.trim() === `[${iniName(group)}]`);
  if (a < 0) return value === null ? text : `${text}${text.endsWith('\n') || !text ? '' : '\n'}\n[${iniName(group)}]\n${k}=${value}\n`;
  let b = a + 1;
  while (b < lines.length && !lines[b].startsWith('[')) b++;
  const i = lines.findIndex((l, n) => n > a && n < b && l.startsWith(`${k}=`));
  if (value === null) { if (i >= 0) lines.splice(i, 1); }
  else if (i >= 0) lines[i] = `${k}=${value}`;
  else lines.splice(a + 1, 0, `${k}=${value}`);
  return lines.join('\n');
}
/** The processes of this run's MMapper: those that carry its private directory in their environment. */
function mmPids() {
  const out = [];
  if (!mm.dir) return out;
  const mark = `\0WC_MMAPPER_DIR=${mm.dir}\0`;
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try { if (`\0${fs.readFileSync(`/proc/${d}/environ`, 'latin1')}\0`.includes(mark)) out.push(Number(d)); } catch {}
  }
  return out;
}
const hypr = (...a) => execFileSync('hyprctl', a, { encoding: 'utf8' });
function mmWindows() {
  const pids = new Set(mmPids());
  return JSON.parse(hypr('clients', '-j')).filter((c) => pids.has(c.pid));
}
/** Where MMapper's windows are, for the header. Its map view is not composited on a hidden workspace: MMapper's favourable case. */
function mmWindowState() {
  try {
    const ws = mmWindows().map((c) => c.workspace?.id);
    const here = JSON.parse(hypr('activeworkspace', '-j')).id;
    if (!ws.length) return 'no window found';
    // mmclient: the window is the measured client and must be on the bench's workspace.
    if (MMCLIENT) return ws.every((w) => w === here) ? `measured window on workspace ${here} (the bench's)` : `measured window OFF the bench's workspace (on ${ws.join(',')}, the bench on ${here})`;
    return ws.every((w) => w !== here) ? `window on hidden workspace ${[...new Set(ws)].join(',')}` : `window NOT hidden (on workspace ${ws.join(',')}, the bench on ${here})`;
  } catch (e) {
    return `window unknown (${String(e).slice(0, 60)})`;
  }
}
/** Did the map load? From MMapper's own output; 'unknown' when it says nothing we know. */
function mmMapState() {
  let log = '';
  try { log = fs.readFileSync(mm.log, 'latin1'); } catch {}
  if (/Unable to autoload map|Failed to load autoload map/.test(log)) return 'FAILED';
  if (/Finished reading rooms/.test(log)) return 'yes';
  return mm.map === 'no map' ? 'no map' : 'unknown';
}
function stopMmapper() {
  if (!mm.child) return;
  const pids = mmPids();
  try { process.kill(-mm.child.pid, 'SIGTERM'); } catch {}
  for (const p of pids) { try { process.kill(p, 'SIGTERM'); } catch {} }
}
/** Starts MMapper on a private copy of the owner's settings and map, waits for its port and moves its window away. */
async function startMmapper() {
  const listening = () => { try { return execFileSync('ss', ['-ltnH', `sport = :${MM_PORT}`], { encoding: 'utf8' }).trim().length > 0; } catch { return false; } };
  if (listening()) throw new Error(`port ${MM_PORT} is taken already`);
  mm.dir = path.join(tmp, 'mmapper'); // the sandbox's XDG_CONFIG_HOME: QSettings reads <dir>/MUME/MMapper2.conf
  const conf = path.join(mm.dir, 'MUME', 'MMapper2.conf');
  fs.mkdirSync(path.dirname(conf), { recursive: true });
  const src = process.env.WC_MMAPPER_CONF ?? path.join(os.homedir(), '.var/app/org.mume.MMapper/config/MUME/MMapper2.conf');
  let ini = fs.existsSync(src) ? fs.readFileSync(src, 'utf8') : '';
  const mapSrc = process.env.WC_MMAPPER_MAP ?? iniGet(ini, 'Auto load world', 'File name');
  let map = '';
  if (mapSrc && fs.existsSync(mapSrc)) {
    map = path.join(mm.dir, path.basename(mapSrc));
    fs.copyFileSync(mapSrc, map);
    mm.map = `${path.basename(mapSrc)} ${fs.statSync(map).size} bytes`;
  }
  for (const [g, k, v] of [
    ['Connection', 'Server name', '127.0.0.1'],
    ['Connection', 'Remote port number', MM_TLS_PORT],
    ['Connection', 'Local port number', MM_PORT],
    ['Connection', 'Proxy listens on any interface', 'false'],
    ['Account', 'account name', null],
    ['Account', 'account password', null],
    ['Account', 'remember login', 'false'],
    ['Auto load world', 'Auto load', map ? 'true' : 'false'],
    ['Auto load world', 'File name', map || null],
    ['Auto load world', 'Last map load directory', mm.dir],
    ['Auto log', 'Auto log', 'false'],
    ['General', 'Check for update', 'false'],
    ['General', 'Run first time', 'false'],
    ['Audio', 'Music volume', 0],
    ['Audio', 'Sound volume', 0],
  ]) ini = iniSet(ini, g, k, v);
  // mmclient: MMapper's default docks (the Client Panel shown, docked left), not the owner's saved layout.
  if (MMCLIENT) ini = iniSet(ini, 'General', 'Window State', null);
  fs.writeFileSync(conf, ini);
  try { mm.version = /Version:\s*(\S+)/.exec(execFileSync('flatpak', ['info', 'org.mume.MMapper'], { encoding: 'utf8' }))?.[1] ?? 'v?'; } catch {}
  let here = null;
  try { here = JSON.parse(hypr('activeworkspace', '-j')).id; } catch {}
  // mmclient: MMapper's output is the run's WAYLAND_DEBUG log (logFd), not a file of its own.
  mm.log = MMCLIENT ? logPath : path.join(tmp, 'mmapper.log');
  const fd = MMCLIENT ? logFd : fs.openSync(mm.log, 'w');
  // The sandbox sees its own ~/.var/app directory and Documents only: the private directory is let in for this run,
  // and the shell inside points Qt's settings at it. WC_MMAPPER_DIR in the environment is how this run's processes are told apart.
  const wl = MMCLIENT ? ['--env=WAYLAND_DEBUG=1', '--env=QT_QPA_PLATFORM=wayland'] : [];
  mm.child = spawn('flatpak', ['run', '--die-with-parent', `--filesystem=${mm.dir}`, `--env=WC_MMAPPER_DIR=${mm.dir}`, ...wl, '--command=sh', 'org.mume.MMapper', '-c', 'XDG_CONFIG_HOME="$WC_MMAPPER_DIR" exec mmapper'], { env: process.env, stdio: ['ignore', fd, fd], detached: true });
  if (!MMCLIENT) fs.closeSync(fd);
  for (let i = 0; i < 150 && !listening(); i++) await sleep(200);
  if (!listening()) throw new Error(`MMapper does not listen on ${MM_PORT} after 30 s (${mm.log})`);
  mm.here = here;
  for (let i = 0; i < 40 && !mmWindows().length; i++) await sleep(250);
  await hideMmapper();
}
/**
 * MMapper's windows away from the measured client: each is sent to workspace MM_WS by its address, the focus
 * staying where it is (`window` and `follow = false` tried by hand on this Hyprland, 0.57.2, 2026-12-05).
 * MMapper maps its window again while it starts (it comes back on the active workspace), so this goes on until
 * three looks in a row find nothing to move, and is done again once the client is connected.
 */
async function hideMmapper() {
  if (MMCLIENT) return; // the measured client stays where it is
  const here = mm.here;
  if (here === null || here === undefined || here === MM_WS) return;
  try {
    for (let i = 0, calm = 0; i < 30 && calm < 3; i++) {
      const left = mmWindows().filter((c) => c.workspace?.id !== MM_WS);
      calm = left.length ? 0 : calm + 1;
      for (const c of left) mm.hypr.push(`${c.address} -> ${MM_WS}: ${hypr('dispatch', `hl.dsp.window.move({ workspace = ${MM_WS}, window = "address:${c.address}", follow = false })`).trim()}`);
      await sleep(400);
    }
    if (JSON.parse(hypr('activeworkspace', '-j')).id !== here) hypr('dispatch', `hl.dsp.focus({ workspace = ${here} })`);
  } catch (e) { mm.hypr.push(String(e).slice(0, 120)); }
}

// ---------------------------------------------------------------- the server

let isWs = false;
let write = null; // (Buffer) => void, once a client is connected
let connected;
const whenConnected = new Promise((r) => (connected = r));

const onTcp = (s) => {
  s.setNoDelay(true);
  s.on('data', MM ? fromMmapper(s) : () => { const f = onCommand; onCommand = null; f?.(); });
  s.on('error', () => {});
  if (MM) s.write(Buffer.from([IAC, 251, 201])); // WILL GMCP, as MUME offers it
  s.write(Buffer.concat([Buffer.from('Welcome to the bench.\r\n'), PROMPT]));
  write = (b) => s.write(b);
  connected();
};
const tcp = net.createServer(onTcp);
// MMapper 26.06 connects to MUME with TLS and has no plain fallback that works here (a TLS hello left
// unanswered or closed ends in "Unable to connect to MUME" after 5 s), as in real play, where MMapper <-> mume.org
// is TLS. So for MMapper the same server also listens with TLS, with a certificate made for the run; MMapper
// warns its client that it is self-signed and goes on.
let tlsServer = null;
if (MM) {
  const key = path.join(tmp, 'tls-key.pem'), cert = path.join(tmp, 'tls-cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '2', '-subj', '/CN=wc-commit-bench'], { stdio: 'ignore' });
  tlsServer = tls.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, onTcp);
  tlsServer.on('tlsClientError', () => {});
  tlsServer.listen(MM_TLS_PORT, '127.0.0.1');
}
tcp.listen(TCP_PORT, '127.0.0.1');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const wsFrame = (b) => {
  const n = b.length;
  const head = n < 126 ? Buffer.from([0x82, n]) : n < 65536 ? Buffer.from([0x82, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0x82, 127, 0, 0, 0, 0]), Buffer.from([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])]);
  return Buffer.concat([head, b]);
};
const ws = http.createServer((_, res) => res.writeHead(426).end());
ws.on('upgrade', (req, s) => {
  const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + GUID).digest('base64');
  s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Protocol: binary\r\n\r\n`);
  s.setNoDelay(true);
  s.on('data', () => { const f = onCommand; onCommand = null; f?.(); });
  s.on('error', () => {});
  isWs = true;
  write = (b) => s.write(wsFrame(b));
  for (const b of gmcpLogin()) write(b);
  write(Buffer.concat([Buffer.from('Welcome to the bench.\r\n'), PROMPT]));
  connected();
});
ws.listen(WS_PORT, '127.0.0.1');

// --------------------------------------------------------------- the clients

const logPath = path.join(tmp, 'wayland.log');
const logFd = fs.openSync(logPath, 'w');
const env = { ...process.env, WAYLAND_DEBUG: '1' };
let child;

function marionette() {
  let buf = Buffer.alloc(0);
  let id = 0;
  const waits = new Map();
  let sock;
  const pump = () => {
    for (;;) {
      const colon = buf.indexOf(':');
      if (colon < 0) return;
      const len = Number(buf.subarray(0, colon).toString());
      if (buf.length < colon + 1 + len) return;
      const msg = JSON.parse(buf.subarray(colon + 1, colon + 1 + len).toString());
      buf = buf.subarray(colon + 1 + len);
      if (Array.isArray(msg) && msg[0] === 1) {
        const w = waits.get(msg[1]);
        waits.delete(msg[1]);
        if (msg[2]) w?.rej(new Error(JSON.stringify(msg[2])));
        else w?.res(msg[3]);
      }
    }
  };
  const call = (name, params = {}) =>
    new Promise((res, rej) => {
      const body = JSON.stringify([0, ++id, name, params]);
      waits.set(id, { res, rej });
      sock.write(`${Buffer.byteLength(body)}:${body}`);
    });
  const open = async () => {
    for (let i = 0; i < 100; i++) {
      try {
        await new Promise((res, rej) => {
          sock = net.connect(2828, '127.0.0.1', res);
          sock.once('error', rej);
        });
        break;
      } catch {
        await sleep(200);
      }
    }
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      pump();
    });
    await call('WebDriver:NewSession', { capabilities: {} });
  };
  const run = async (script, args = []) => (await call('WebDriver:ExecuteScript', { script, args })).value;
  /** Writes the profile of every process to `file` (privileged script; needs -remote-allow-system-access). */
  const dumpProfile = async (file) => {
    await call('Marionette:SetContext', { value: 'chrome' });
    try {
      return (await call('WebDriver:ExecuteAsyncScript', { script: `const [file, done] = arguments; if (!Services.profiler.IsActive()) { done('profiler not active'); return; } Services.profiler.dumpProfileToFileAsync(file).then(() => done('ok'), (e) => done('error: ' + e));`, args: [file], scriptTimeout: 120000 })).value;
    } finally {
      await call('Marionette:SetContext', { value: 'content' }).catch(() => {});
    }
  };
  return { open, call, run, dumpProfile };
}

async function startClient() {
  if (MMCLIENT) {
    // MMapper is up (startMmapper): its window to the front, then Space on the Client Panel's Play button.
    let win = [];
    for (let i = 0; i < 40 && !(win = mmWindows()).length; i++) await sleep(250);
    if (!win.length) { console.error('mmclient: no MMapper window'); finish(1); await sleep(1000); }
    await sleep(2500); // the window maps again while MMapper starts (see hideMmapper): let it settle
    win = mmWindows();
    startClient.windows = win.map((c) => `${c.address} ws ${c.workspace?.id} ${c.size?.join('x')} floating ${c.floating} "${String(c.title).slice(0, 30)}"`);
    // The owner's Hyprland rule floats and pins MMapper (a third of the screen, on every workspace). Unpinned here and
    // given the workspace's whole tiling area, as a lone kitty has: tiled first, the area read as the union of the
    // workspace's tiled windows, then floated over it at that place and size, so a window already on the workspace
    // (which would halve a tile below MMapper's minimum width, 1118) changes neither its size nor its Play button.
    const top = win[0];
    const ws = top.workspace?.id;
    const dsp = (d) => { try { startClient.windows.push(`${d.slice(7, 30)}: ${hypr('dispatch', d).trim()}`); } catch (e) { startClient.windows.push(String(e).slice(0, 80)); } };
    const sel = `window = "address:${top.address}"`;
    dsp(`hl.dsp.window.pin({ action = "off", ${sel} })`);
    dsp(`hl.dsp.window.float({ action = "off", ${sel} })`);
    await sleep(1000);
    const tiles = JSON.parse(hypr('clients', '-j')).filter((c) => c.workspace?.id === ws && !c.floating && c.mapped !== false);
    const area = tiles.length ? [Math.min(...tiles.map((c) => c.at[0])), Math.min(...tiles.map((c) => c.at[1])), Math.max(...tiles.map((c) => c.at[0] + c.size[0])), Math.max(...tiles.map((c) => c.at[1] + c.size[1]))] : null;
    if (area && tiles.length > 1) {
      dsp(`hl.dsp.window.float({ action = "on", ${sel} })`);
      await sleep(300);
      dsp(`hl.dsp.window.resize({ x = ${area[2] - area[0]}, y = ${area[3] - area[1]}, ${sel} })`);
      dsp(`hl.dsp.window.move({ x = ${area[0]}, y = ${area[1]}, ${sel} })`);
    }
    await sleep(1500);
    { const w = mmWindows().find((c) => c.address === top.address); if (w) startClient.windows.push(`now ${w.size.join('x')} at ${w.at.join(',')} floating ${w.floating}, ${tiles.length - 1} other tiled window(s) on workspace ${ws}`); }
    let pressed = 0;
    for (let k = 0; k < 3 && !write; k++) {
      try { hypr('dispatch', `hl.dsp.focus({ window = "address:${top.address}" })`); } catch {}
      await sleep(300);
      const focus = JSON.parse(hypr('activewindow', '-j'));
      if (!mmPids().includes(focus.pid)) { startClient.windows.push(`focus is pid ${focus.pid} (${focus.class}), not MMapper's`); await sleep(1000); continue; }
      // The Play button does not take a key (Space reaches MMapper, wl_keyboard.key, but not the button: the focus is
      // elsewhere once the window is up), so it is clicked through the compositor's virtual pointer (wlclick.c) at
      // WC_MMC_PLAY = dx,dy logical px from the window's top left corner (MMapper's default docks: the Client Panel
      // left, its Play button at about 490,153 in a full-screen window), the pointer then parked on the bar.
      const [dx, dy] = (process.env.WC_MMC_PLAY ?? '490,153').split(',').map(Number);
      const w = mmWindows().find((c) => c.address === top.address) ?? top;
      const mon = JSON.parse(hypr('monitors', '-j')).find((m) => m.id === w.monitor) ?? JSON.parse(hypr('monitors', '-j'))[0];
      const lw = Math.round(mon.width / mon.scale), lh = Math.round(mon.height / mon.scale);
      const at = [w.at[0] + dx, w.at[1] + dy];
      const r = await new Promise((res) => spawn(WLCLICK, [String(at[0] - mon.x), String(at[1] - mon.y), String(lw), String(lh)], { stdio: 'ignore' }).on('exit', res).on('error', (e) => res(String(e))));
      startClient.windows.push(`click ${at.join(',')} in ${w.size.join('x')} at ${w.at.join(',')}: ${r}`);
      pressed++;
      for (let i = 0; i < 30 && !write; i++) await sleep(100);
    }
    startClient.play = `Play clicked ${pressed}×, ${write ? 'connected' : 'NOT connected'}`;
    return;
  }
  if (mode === 'kitty' || mode === 'tmux') {
    const tin = path.join(tmp, 'bench.tin');
    // WC_TTLOG=<file> (a check, not for measured runs): tt++ logs what it receives.
    fs.writeFileSync(tin, `${process.env.WC_TT_CONFIG ? `#read ${process.env.WC_TT_CONFIG}\n` : ''}#ses bench 127.0.0.1 ${CLIENT_PORT}\n${process.env.WC_TTLOG ? `#log overwrite ${process.env.WC_TTLOG}\n` : ''}`);
    let inner = mode === 'tmux' ? ['tmux', '-L', 'wcbench', 'new-session', `tt++ ${tin}`] : process.env.WC_KITTY_CMD ? process.env.WC_KITTY_CMD.split(' ').filter(Boolean) : ['tt++', tin];
    if (POWWOW) {
      let def = [];
      if (process.env.WC_POWWOW_CONFIG) { def = [path.join(tmp, 'loaded.pow')]; fs.copyFileSync(process.env.WC_POWWOW_CONFIG, def[0]); }
      fs.mkdirSync(path.join(tmp, 'xdg'), { recursive: true });
      inner = ['env', `XDG_CONFIG_HOME=${path.join(tmp, 'xdg')}`, POWWOW, '--no-config', '--no-tls', ...def, '127.0.0.1', String(CLIENT_PORT)];
    }
    const rc = path.join(tmp, 'kitty.sock');
    child = spawn('kitty', ['--title', 'wc-commit-bench', '-o', 'confirm_os_window_close=0', '-o', 'allow_remote_control=yes', '--listen-on', `unix:${rc}`, ...inner], { env: { ...env, WC_CLIENT_PORT: String(CLIENT_PORT) }, stdio: ['ignore', 'ignore', logFd] });
    if (LOOP) {
      let sock;
      for (let i = 0; i < 50 && !sock; i++) {
        await sleep(200);
        sock = await new Promise((res) => {
          const c = net.connect(rc, () => res(c));
          c.once('error', () => res(null));
        });
      }
      sock.on('data', () => {});
      startClient.inject = () => sock.write(`\x1bP@kitty-cmd${JSON.stringify({ cmd: 'send-text', version: [0, 26, 0], no_response: true, payload: { data: 'text:l\r' } })}\x1b\\`);
    }
    return;
  }
  if (mode === 'native') {
    const cmd = process.env.WC_NATIVE_CMD ?? path.resolve(here, '../../../native/app/target/release/mumecockpit');
    child = spawn(cmd, [...(process.env.WC_NATIVE_WS ? ['--url', `ws://127.0.0.1:${WS_PORT}/`] : ['--tcp', `127.0.0.1:${CLIENT_PORT}`]), ...(process.env.WC_NATIVE_ARGS ?? '').split(' ').filter(Boolean)], { env, stdio: ['ignore', 'ignore', logFd] });
    startClient.inject = () => spawn('wtype', ['l', '-k', 'Return'], { stdio: 'ignore' });
    return;
  }
  if (mode === 'mudlet') {
    // Mudlet's release build (MUDLET = its AppRun) has only Qt's X11 plugin: it runs in
    // an Xwayland of its own (rootful, display :77), whose commits are what we log. Keys
    // come through XTEST (WC_XKEYS = xkeys, built from xkeys.c); WC_XFIT = xfit makes its window fill the root. Its home is a fresh one.
    const home = path.join(tmp, 'mudlet-home');
    const prof = path.join(home, '.config/mudlet/profiles/bench');
    fs.mkdirSync(prof, { recursive: true });
    const qs = (t) => { const b = Buffer.alloc(4 + t.length * 2); b.writeUInt32BE(t.length * 2, 0); for (let i = 0; i < t.length; i++) b.writeUInt16BE(t.charCodeAt(i), 4 + i * 2); return b; };
    fs.writeFileSync(path.join(prof, 'url'), qs('127.0.0.1'));
    fs.writeFileSync(path.join(prof, 'port'), qs(String(CLIENT_PORT)));
    fs.writeFileSync(path.join(prof, 'autologin'), qs('2'));
    if (process.env.WC_MUDLET_XML) { fs.mkdirSync(path.join(prof, 'current'), { recursive: true }); fs.copyFileSync(process.env.WC_MUDLET_XML, path.join(prof, 'current', '07-12-2026#00-00-00.xml')); }
    const menv = { ...env, MUDLET_BENCH_HOME: home };
    child = spawn('sh', ['-c', `Xwayland :77 -geometry ${process.env.WC_XGEOM ?? '3000x1900'} -noreset & sleep 2; HOME=$MUDLET_BENCH_HOME XDG_CONFIG_HOME=$MUDLET_BENCH_HOME/.config XDG_DATA_HOME=$MUDLET_BENCH_HOME/.local/share XDG_CACHE_HOME=$MUDLET_BENCH_HOME/.cache DISPLAY=:77 WAYLAND_DISPLAY= QT_QPA_PLATFORM=xcb "${process.env.MUDLET}" --profile bench >/dev/null 2>&1; wait`], { env: menv, stdio: ['ignore', 'ignore', logFd], detached: true });
    await sleep(9000);
    // xfit exits 2 when no window is mapped yet (a slow start): tried again every 0.5 s for up to 10 s (stage 98).
    if (process.env.WC_XFIT) {
      for (let i = 0; i < 20; i++) {
        const code = await new Promise((res) => spawn(process.env.WC_XFIT, [], { env: { ...process.env, DISPLAY: ':77' }, stdio: 'ignore' }).on('exit', res).on('error', () => res(-1)));
        startClient.xfit = `xfit ${code === 0 ? 'ok' : `exit ${code}`} after ${i} retries`;
        if (code !== 2) break;
        await sleep(500);
      }
    }
    if (LOOP) {
      const keys = spawn(process.env.WC_XKEYS, [], { env: { ...process.env, DISPLAY: ':77' }, stdio: ['pipe', 'ignore', 'ignore'] });
      startClient.inject = () => keys.stdin.write('\n');
    }
    return;
  }
  const profile = path.join(tmp, 'profile');
  let m; // { run(script, args), enter() }
  if (mode === 'chromium') {
    // A Chromium binary in CHROMIUM, driven over the DevTools protocol. NOT WORKING YET (2026-12-03):
    // the start page is up but Enter MUME never opens the socket; no Chromium number exists.
    child = spawn(process.env.CHROMIUM, [...(process.env.WC_CHROMIUM_ARGS ?? '').split(' ').filter(Boolean), '--ozone-platform=wayland', `--user-data-dir=${profile}`, '--remote-debugging-port=9333', '--no-first-run', '--no-default-browser-check', PAGE_URL], { env, stdio: ['ignore', 'ignore', logFd] });
    let target;
    for (let i = 0; i < 100 && !target; i++) {
      await sleep(200);
      target = await fetch('http://127.0.0.1:9333/json').then((r) => r.json()).then((l) => l.find((t) => t.type === 'page' && t.url.startsWith(WC_URL))).catch(() => undefined);
    }
    const cdp = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => (cdp.onopen = r));
    let id = 0;
    const waits = new Map();
    cdp.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      waits.get(msg.id)?.(msg);
      waits.delete(msg.id);
    };
    const call = (method, params = {}) => new Promise((res) => (waits.set(++id, res), cdp.send(JSON.stringify({ id, method, params }))));
    if (process.env.WC_TRACE) {
      // WC_TRACE=<path> (chromium): a Chrome trace of all processes over the sends, through the browser target.
      const bws = new WebSocket((await fetch('http://127.0.0.1:9333/json/version').then((r) => r.json())).webSocketDebuggerUrl);
      await new Promise((r) => (bws.onopen = r));
      let bid = 0, complete = null, n = 0;
      const bwaits = new Map();
      const out = fs.openSync(process.env.WC_TRACE, 'w');
      // `clock`: the trace's ts is CLOCK_MONOTONIC in µs, as is process.hrtime; wallMs is the bench's clock (ms since UTC midnight).
      const stamp = () => ({ monoUs: Number(process.hrtime.bigint() / 1000n), wallMs: clock() });
      bws.onmessage = (e) => {
        const msg = JSON.parse(e.data);
        if (msg.method === 'Tracing.dataCollected') for (const ev of msg.params.value) fs.writeSync(out, `${n++ ? ',' : ''}\n${JSON.stringify(ev)}`);
        else if (msg.method === 'Tracing.tracingComplete') complete?.();
        else { bwaits.get(msg.id)?.(msg); bwaits.delete(msg.id); }
      };
      const bcall = (method, params = {}) => new Promise((res) => (bwaits.set(++bid, res), bws.send(JSON.stringify({ id: bid, method, params }))));
      const cats = (process.env.WC_TRACE_CATS ?? 'toplevel,toplevel.flow,ipc,mojom,devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.frame,blink,blink.user_timing,cc,viz,gpu,benchmark,input,latencyInfo,net,loading,ui,wayland,sequence_manager,scheduler,disabled-by-default-cc.debug.scheduler,disabled-by-default-cc.debug.scheduler.frames,disabled-by-default-viz.surface_id_flow').split(',');
      let t0;
      startClient.traceStart = async () => {
        fs.writeSync(out, '{"traceEvents":[');
        const r = await bcall('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordUntilFull', traceBufferSizeInKb: Number(process.env.WC_TRACE_KB ?? 1024 * 1024), includedCategories: cats } });
        t0 = stamp();
        return r.error ? `error: ${JSON.stringify(r.error)}` : 'ok';
      };
      startClient.traceEnd = async () => {
        const t1 = stamp();
        const done = new Promise((r) => (complete = r));
        await bcall('Tracing.end');
        await Promise.race([done, sleep(120_000)]);
        fs.writeSync(out, `\n],"wcClock":${JSON.stringify({ start: t0, end: t1, midnight })}}\n`);
        fs.closeSync(out);
        return `${n} events`;
      };
    }
    m = {
      type: async (ch) => {
        await call('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, text: ch });
        await call('Input.dispatchKeyEvent', { type: 'keyUp', key: ch });
      },
      run: async (script, args = []) => (await call('Runtime.evaluate', { expression: `(function () { ${script} }).apply(null, ${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true })).result?.result?.value,
      reload: () => call('Page.reload'),
      enter: async () => {
        await call('Page.bringToFront');
        await call('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
        await call('Input.dispatchKeyEvent', { type: 'char', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13 });
        await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
      },
    };
  } else {
    fs.mkdirSync(profile);
    fs.writeFileSync(
      path.join(profile, 'user.js'),
      [
        ['browser.shell.checkDefaultBrowser', false],
        ['browser.aboutwelcome.enabled', false],
        ['startup.homepage_welcome_url', ''],
        ['startup.homepage_welcome_url.additional', ''],
        ['datareporting.policy.dataSubmissionEnabled', false],
        ['toolkit.telemetry.reporting.policy.firstRun', false],
        ['browser.startup.homepage_override.mstone', 'ignore'],
        ['app.update.enabled', false],
        ['browser.tabs.warnOnClose', false],
        ['privacy.reduceTimerPrecision', false], // the page's own clock at 20 µs for the two marks below
      ...Object.entries(JSON.parse(process.env.WC_PREFS ?? '{}')), // WC_PREFS: extra Firefox prefs, as JSON
      ]
        .map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`)
        .join('\n'),
    );
    child = spawn('firefox', ['--no-remote', '--new-instance', '--profile', profile, '-marionette', '-remote-allow-system-access', 'about:blank'], {
      env: {
        ...env,
        MOZ_ENABLE_WAYLAND: '1',
        ...(process.env.WC_PROFILE
          ? {
              MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1', // Marionette's chrome context, for the dump
              MOZ_PROFILER_STARTUP: '1',
              MOZ_PROFILER_STARTUP_FEATURES: process.env.WC_PROFILE_FEATURES ?? 'js,stackwalk,cpu',
              MOZ_PROFILER_STARTUP_FILTERS: process.env.WC_PROFILE_FILTERS ?? 'GeckoMain,Compositor,Renderer,WRRenderBackend,WRSceneBuilder,SwComposite',
              MOZ_PROFILER_STARTUP_INTERVAL: process.env.WC_PROFILE_INTERVAL ?? '1',
              MOZ_PROFILER_STARTUP_ENTRIES: process.env.WC_PROFILE_ENTRIES ?? String(64 * 1024 * 1024), // 8 bytes each, per process, taken as used
            }
          : {}),
      },
      stdio: ['ignore', 'ignore', logFd],
    });
    const mm = marionette();
    await mm.open();
    await mm.call('WebDriver:Navigate', { url: PAGE_URL });
    if (process.env.WC_PROFILE) startClient.profile = () => mm.dumpProfile(path.resolve(process.env.WC_PROFILE));
    startClient.reload = () => mm.call('WebDriver:Navigate', { url: PAGE_URL });
    m = { run: mm.run, type: (ch) => mm.call('WebDriver:PerformActions', { actions: [{ type: 'key', id: 'k', actions: [{ type: 'keyDown', value: ch }, { type: 'keyUp', value: ch }] }] }), enter: () => mm.call('WebDriver:PerformActions', { actions: [{ type: 'key', id: 'k', actions: [{ type: 'keyDown', value: '\uE007' }, { type: 'keyUp', value: '\uE007' }] }] }) };
  }
  const ready = `return !!document.querySelector('.wc-start .wc-sm-item.is-sel')`;
  for (let i = 0; i < 100 && !(await m.run(ready)); i++) await sleep(200);
  if (process.env.WC_PRE) {
    startClient.pre = await m.run(process.env.WC_PRE);
    await (startClient.reload ?? m.reload)();
    await sleep(300);
    for (let i = 0; i < 100 && !(await m.run(ready).catch(() => false)); i++) await sleep(200);
  }
  await m.run(
    `const Real = window.WebSocket;
     const now = () => performance.timeOrigin + performance.now();
     const lat = (window.__lat = { msg: [], dom: [], domOut: [] });
     window.WebSocket = class extends Real {
       constructor(url, p) { super('ws://127.0.0.1:${WS_PORT}/', p); this.addEventListener('message', () => { lat.msg.push(now()); ${process.env.WC_TRACE ? "performance.mark('wc-msg');" : ''} }); }
     };
     // The first DOM change after a message is the output pane's flush (in its animation frame).
     window.addEventListener('MozAfterPaint', (e) => { const r = e.boundingClientRect; (lat.paint ??= []).push([now(), e.transactionId, r.left, r.top, r.width, r.height]); });
     const mark = (a) => { if (a.length < lat.msg.length) { while (a.length < lat.msg.length - 1) a.push(NaN); a.push(now()); ${process.env.WC_TRACE ? "if (a === lat.domOut) performance.mark('wc-domOut');" : ''} } };
     // The same mark from the output pane alone (.wc-output exists once the cockpit is built, on Enter MUME).
     let out = null;
     const outObs = new MutationObserver(() => mark(lat.domOut));
     new MutationObserver(() => {
       if (!out?.isConnected) { const o = document.querySelector('.wc-output'); if (o && o !== out) { out = o; outObs.disconnect(); outObs.observe(o, { childList: true, subtree: true, characterData: true }); } }
       mark(lat.dom);
     }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });`,
  );
  startClient.marks = async () => m.run('const o = document.querySelector(".wc-output"); const r = o && o.getBoundingClientRect(); return { ...window.__lat, all: window.__all ?? null, pane: r ? [r.left, r.top, r.width, r.height, devicePixelRatio, innerWidth, innerHeight] : null, map: (() => { const c = document.querySelector("canvas.wc-map-canvas"); const q = c && c.getBoundingClientRect(); return q && q.width > 0 ? [q.left, q.top, q.width, q.height] : null; })() }');
  // WC_CSS: extra CSS for the page (bisecting what makes Firefox repaint). WC_SETUP: a script before Enter MUME.
  if (process.env.WC_CSS) await m.run(`const s = document.createElement('style'); s.textContent = arguments[0]; document.head.append(s);`, [process.env.WC_CSS]);
  if (process.env.WC_SETUP) await m.run(process.env.WC_SETUP);
  // WC_EVAL: a script run after the sends; its result is printed.
  startClient.evalEnd = async () => (process.env.WC_EVAL ? m.run(process.env.WC_EVAL) : undefined);
  startClient.verify = async () => (process.env.WC_VERIFY ? m.run(process.env.WC_VERIFY) : undefined);
  if (!START) await m.enter();
  startClient.inject = async () => {
    await m.type('l');
    await m.enter();
  };
  startClient.info = async () =>
    m.run(`return { ua: navigator.userAgent, dpr: devicePixelRatio, w: innerWidth, h: innerHeight, state: document.querySelector('.wc-app') ? 'cockpit' : 'start', playing: document.body.innerText.includes('Rasta'), panes: [...document.querySelectorAll('.wc-pane')].filter((p) => p.offsetWidth > 0).map((p) => p.className.replace(/wc-pane-?/g, '').trim()).join(','), blink: document.documentElement.dataset.cursorBlink ?? null }`);
}

// ------------------------------------------------------------------ the cost

const RAPL = { package: 'intel-rapl:0', cores: 'intel-rapl:0:0', graphics: 'intel-rapl:0:1', psys: 'intel-rapl:1' };
const energy = () => Object.fromEntries(Object.entries(RAPL).map(([k, d]) => { try { return [k, Number(fs.readFileSync(`/sys/class/powercap/${d}/energy_uj`, 'utf8')) / 1e6]; } catch { return [k, NaN]; } }));
/** CPU seconds (user + system) of `pid` and all its descendants. */
function cpuTree(pid) {
  const procs = new Map();
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8');
      const f = st.slice(st.lastIndexOf(')') + 2).split(' ');
      procs.set(Number(d), { ppid: Number(f[1]), cpu: (Number(f[11]) + Number(f[12])) / 100 });
    } catch {}
  }
  // WC_CPU_MARK=KEY=VALUE: also the processes outside the tree that carry it in their environment (Cockpit's tmux
  // server and what runs in it are daemons, not kitty's children).
  const mark = process.env.WC_CPU_MARK ? `\0${process.env.WC_CPU_MARK}\0` : null;
  let sum = 0;
  for (const [id, p] of procs) {
    let a = id;
    for (let i = 0; i < 40 && a !== pid && a > 1; i++) a = procs.get(a)?.ppid ?? 0;
    if (a === pid) sum += p.cpu;
    else if (mark) { try { if (`\0${fs.readFileSync(`/proc/${id}/environ`, 'latin1')}\0`.includes(mark)) sum += p.cpu; } catch {} }
  }
  return sum;
}
/** CPU seconds of the given processes (this run's MMapper). */
const cpuOf = (pids) => pids.reduce((sum, p) => { try { const st = fs.readFileSync(`/proc/${p}/stat`, 'utf8'); const f = st.slice(st.lastIndexOf(')') + 2).split(' '); return sum + (Number(f[11]) + Number(f[12])) / 100; } catch { return sum; } }, 0);
const cost = () => ({ t: clock(), e: energy(), cpu: MMCLIENT ? cpuOf(mmPids()) : child ? cpuTree(child.pid) : NaN, ...(MM ? { mm: cpuOf(mmPids()) } : {}) });
const costs = {}; // phase -> [start, end]

// ------------------------------------------------------------------- the run

if (MM) await startMmapper().catch(async (e) => { console.error(`mmapper: ${e.message}`); finish(1); await sleep(1000); });
await startClient();
if (START && !['firefox', 'chromium'].includes(mode)) { console.error('WC_START=1 is for the browsers only'); finish(1); await sleep(1000); }
if (START && N !== 0) { console.error('WC_START=1 wants sends=0'); finish(1); await sleep(1000); }
const timeout = START ? null : setTimeout(() => {
  console.error('no client connected within 60 s');
  finish(1);
}, 60_000);
if (!START) await whenConnected;
clearTimeout(timeout);
if (MM) { await sleep(1000); await hideMmapper(); }
// WC_GMCP_TCP=1: the login's GMCP to MMapper (without the WILL, which onTcp sent), once it said DO GMCP.
const GMCP_TCP = MM && !!process.env.WC_GMCP_TCP && !!GMCP;
if (process.env.WC_GMCP_TCP && !GMCP_TCP) console.error('WC_GMCP_TCP needs WC_MMAPPER and WC_GMCP: ignored');
if (GMCP_TCP && mm.gmcp) for (const b of gmcpLogin().slice(1)) write(b);
if (process.env.WC_STONES && isWs) { await sleep(1000); write(Buffer.concat([Buffer.from(`\r\n${STONE_LINES.join('\r\n')}\r\n`), PROMPT])); }
if (KILLS && (!isWs || LOOP || SPLIT > 0)) { console.error('WC_KILLS is for the browsers, without WC_LOOP or a split'); finish(1); await sleep(1000); }
// WC_KILLS: three kills in the warm-up, so the card and the list are there before the first send. WC_KILL_WARM=N
// (stage 100 M58): N kills there instead (2 s, then every 1.2 s), so the list already overflows its view.
if (KILLS) for (let i = 0; i < Number(process.env.WC_KILL_WARM ?? 3); i++) { await sleep(i ? 1200 : 2000); write(killFrame()); }
const killsWarm = killsSent;
// WC_HP_FIGHT with WC_GMCP=vitals: one room (map-demo.log's first) 3 s and again 8 s after the connection, once the
// lazily loaded map is up (a Room.Info before it is lost), so the map has a position and draws your token.
if (HP_FIGHT && process.env.WC_GMCP === 'vitals' && isWs) {
  const room = gmcpFrame(fs.readFileSync(path.join(fixtures, 'map-demo.log'), 'utf8').split('\n').find((l) => l.includes('GMCP Room.Info ')).replace(/^.*?GMCP /, ''));
  setTimeout(() => write(room), 3000).unref?.();
  setTimeout(() => write(room), 8000).unref?.();
}
// WC_GROUP_HZ=N (browsers, and WC_GMCP_TCP; stage 97 M40): a group-mate's vitals (Group.Update for Gibur, id 2, maxhp 140, maxmana 90) N times
// a second from here to the end, as in a fight: hp and mana each a new value every update (the group pane's fills move).
const GROUP_HZ = Number(process.env.WC_GROUP_HZ ?? 0);
let groupUpdates = 0;
if (GROUP_HZ > 0 && (isWs || GMCP_TCP)) {
  const t = setInterval(() => {
    groupUpdates++;
    const hp = 40 + Math.floor(Math.random() * 100), mana = Math.floor(Math.random() * 90);
    write(gmcpFrame(`Group.Update {"id":2,"hp":${hp},"mana":${mana}}`));
  }, 1000 / GROUP_HZ);
  t.unref?.();
}
await sleep(WARM * 1000);
const info = startClient.info ? await startClient.info().catch((e) => ({ error: String(e) })) : null;
const verifyRun = async () => (startClient.verify ? (await startClient.verify().catch((e) => ({ error: String(e) }))) ?? null : null);
const verify = await verifyRun();
if (MM) { mm.windows = mmWindowState(); mm.mapState = mmMapState(); }

if (PREFILL > 0) {
  for (let i = 0; i < PREFILL; i += 500) {
    let chunk = '';
    for (let j = i; j < Math.min(PREFILL, i + 500); j++) chunk += `Scrollback line ${j}: a sturdy pack horse is standing here, and an elven guard at his post.\r\n`;
    write(Buffer.from(chunk));
    await sleep(60);
  }
  write(PROMPT);
  await sleep(4000);
}
// WC_KEYS=wtype: the same key source for every client, a virtual keyboard through the
// compositor (wtype). The key's time is then read from the client's own protocol log
// (wl_keyboard.key), so "key -> ..." rows mean the same thing for every client. The keys
// go to the focused window: refuse to type unless that window is the bench's client.
// WC_KEYS=wtype-macro (browsers): one key press instead, Ctrl+F8, on which the page has a macro that sends
// `l` (the series lib's WC_MACRO=1 puts it in the stored profile): a command that does not touch the input
// line. The server counts the line `l` as before. The macro's name in the page is `Ctrl+Escape`, not F8:
// the page names a macro key by KeyboardEvent.code (the physical key, src/script/keys.ts keyNameFromEvent),
// and wtype makes a keymap of its own in which its first key has keycode 9, the place of Escape, whatever
// its keysym. A bare Escape cannot be bound (it opens the menu), so Ctrl is held (wtype sets the modifier
// state only: still one wl_keyboard.key press per inject).
const WTYPE_MACRO = process.env.WC_KEYS === 'wtype-macro';
if (WTYPE_MACRO && !isWs) { console.error('WC_KEYS=wtype-macro is for the browsers only'); finish(1); await sleep(1000); }
if (LOOP && (process.env.WC_KEYS === 'wtype' || WTYPE_MACRO) && mode !== 'mudlet') {
  const pidOfFocus = JSON.parse(execFileSync('hyprctl', ['activewindow', '-j'], { encoding: 'utf8' })).pid;
  let a = pidOfFocus, ok = MMCLIENT && mmPids().includes(pidOfFocus);
  for (let i = 0; i < 40 && a > 1 && !MMCLIENT; i++) {
    if (a === child.pid) { ok = true; break; }
    try { const st = fs.readFileSync(`/proc/${a}/stat`, 'utf8'); a = Number(st.slice(st.lastIndexOf(')') + 2).split(' ')[1]); } catch { break; }
  }
  if (!ok) { console.error(`wtype: the focused window (pid ${pidOfFocus}) is not the bench's client; not typing`); finish(1); await sleep(1000); }
  startClient.inject = WTYPE_MACRO
    ? () => spawn('wtype', ['-M', 'ctrl', '-k', 'F8', '-m', 'ctrl'], { stdio: 'ignore' })
    : () => spawn('wtype', ['l', '-k', 'Return'], { stdio: 'ignore' });
}
const PAUSE = Number(process.env.WC_PAUSE ?? 0), SPELLS = Number(process.env.WC_SPELLS ?? 10);
const traced = startClient.traceStart ? [await startClient.traceStart().catch((e) => `error: ${e}`)] : null;
// WC_PHASE_FILE (stage 97, glass-97.sh): a line per phase as it starts (sends, idle, end), for a recorder running beside.
const phase = (name) => { if (process.env.WC_PHASE_FILE) fs.appendFileSync(process.env.WC_PHASE_FILE, `${name} ${Date.now()}\n`); };
phase('sends');
costs.sends = [cost()];
const sends = [];
const injects = []; // loop mode: [inject, command on the wire]
const reply = (k) => (ROOMS ? roomReply(k, MM && mm.xml, MM && mm.gmcp) : Buffer.concat([...(GMCP && (isWs || (GMCP_TCP && mm.gmcp)) ? [GMCP(k)] : []), Buffer.from(`${LOOP ? '' : 'l\r\n'}${lookReply(k)}${isWs ? fightLines(k) : ''}\r\n`), MM && mm.xml ? PROMPT_XML : PROMPT]));
for (let k = 1; k <= N; k++) {
  const body = reply(k);
  if (LOOP) {
    const got = new Promise((res) => (onCommand = res));
    const t = clock();
    startClient.inject();
    const ok = await Promise.race([got.then(() => true), sleep(2000).then(() => false)]);
    if (!ok) { console.error(`loop: no command from the client at ${k}`); break; }
    injects.push([t, clock()]);
    // WC_JITTER=ms: the delay is uniform in WC_DELAY ± WC_JITTER (a fixed delay locks to a client's own tick).
    await sleep(Number(process.env.WC_DELAY ?? 40) + (Math.random() * 2 - 1) * Number(process.env.WC_JITTER ?? 0));
    sends.push(clock());
    write(body);
  } else if (SPLIT > 0) {
    const cut = body.length >> 1;
    sends.push(clock());
    write(body.subarray(0, cut));
    await sleep(SPLIT);
    write(body.subarray(cut));
  } else if (KILLS) {
    // the kill, then the reply WC_KILL_LEAD ms later (its Char.Vitals with the new XP)
    write(killFrame());
    await sleep(KILL_LEAD);
    sends.push(clock());
    write(reply(k));
  } else {
    sends.push(clock());
    write(body);
  }
  if (KILLS) { await sleep(KILL_GAP * (2 / 3 + (2 / 3) * Math.random())); continue; }
  // WC_GAP=ms: a steady stream (ms ± half) instead of a reply every 300–600 ms.
  const gap = Number(process.env.WC_GAP ?? 0);
  // WC_PAUSE=s: after the first N - WC_SPELLS sends, a quiet spell of s seconds before each send.
  if (PAUSE && k >= N - SPELLS) await sleep(PAUSE * 1000 + Math.random() * 500);
  else await sleep(gap ? gap * (0.5 + Math.random()) : 300 + Math.random() * 300);
}
await sleep(500);
const end = clock();
costs.sends.push(cost());
if (process.env.WC_IDLE) {
  costs.idle = [cost()];
  phase('idle');
  await sleep(Number(process.env.WC_IDLE) * 1000);
  costs.idle.push(cost());
}
phase('end');
if (KILL_PROBE > 0) { write(killFrame()); await sleep(KILL_PROBE); }
const evalEnd = startClient.evalEnd ? await startClient.evalEnd().catch((e) => String(e)) : undefined;
const verifyEnd = await verifyRun();
if (MM) mm.windowsEnd = mmWindowState();
const marks = startClient.marks ? await startClient.marks().catch(() => null) : null;
const profiled = startClient.profile ? await startClient.profile().catch((e) => `error: ${e}`) : undefined;
if (traced) traced.push(await startClient.traceEnd().catch((e) => `error: ${e}`));
finish(0);

function finish(code) {
  stopMmapper();
  try {
    if (mode === 'tmux') spawn('tmux', ['-L', 'wcbench', 'kill-server']);
    if (mode === 'mudlet') process.kill(-child.pid, 'SIGTERM');
    child?.kill('SIGTERM');
  } catch {}
  fs.closeSync(logFd);
  if (code === 0) report();
  tcp.close();
  tlsServer?.close();
  ws.close();
  setTimeout(() => process.exit(code), 300);
}

// ---------------------------------------------------------------- the report

function report() {
  const commits = []; // [time, surface]
  const dones = []; // frame callback done times
  const frameCbs = new Set();
  const attached = new Set();
  const damage = new Map(); // damage rectangle -> commits in the run
  const all = []; // every picture: [time, surface, damage rectangles]
  const pending = new Map(); // surface -> damage since its last commit
  const texts = []; // `--marks`: the pictures with game text
  let marked = false;
  const keys = []; // key presses the client received (wl_keyboard.key, state 1)
  const re = /^\[\s*(\d+):(\d+):(\d+)\.(\d+)\]\s+(?:\{[^}]*\}\s+)?(->)?\s*(\w+)#(\d+)\.(\w+)\((.*)\)/;
  // An older libwayland (MMapper's flatpak runtime) prints `[ms.µs]` of the wall clock's µs in 32 bits (it wraps
  // every 71.6 min): unwrapped against the run's start, line by line, then on the bench's clock.
  const OLD = /^\[\s*(\d+)\.(\d{3})\]/;
  const W32 = 2 ** 32;
  const DAY = 86_400_000;
  let lastUs = runStartUs;
  for (const line of fs.readFileSync(logPath, 'latin1').split('\n')) {
    if (line === 'mark text' || line === 'mark other') { marked = line === 'mark text'; continue; }
    const o = OLD.exec(line);
    const m = re.exec(o ? `[0:0:0.0]${line.slice(o[0].length)}` : line);
    if (!m) continue;
    let t;
    if (o) {
      const v = Number(o[1]) * 1000 + Number(o[2]);
      lastUs = v + W32 * Math.round((lastUs - v) / W32);
      t = lastUs / 1000 - midnight;
    } else {
      t = ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + Number(`0.${m[4]}`) * 1000;
      // The log's clock starts over at midnight UTC, the bench's goes on: the day nearest the run's start.
      t += DAY * Math.round((runStartUs / 1000 - midnight - t) / DAY);
    }
    if (!m[5] && m[6] === 'wl_keyboard' && m[8] === 'key' && /,\s*1$/.test(m[9])) keys.push(t);
    // Only a commit with a new buffer is a picture: Firefox also commits bare frame requests (its vsync source).
    if (m[5] && m[6] === 'wl_surface' && m[8] === 'attach') attached.add(m[7]);
    else if (m[5] && m[6] === 'wl_surface' && (m[8] === 'damage_buffer' || m[8] === 'damage')) {
      if (t >= sends[0] && t <= end) damage.set(m[9], (damage.get(m[9]) ?? 0) + 1);
      pending.set(m[7], [...(pending.get(m[7]) ?? []), (m[8] === 'damage' ? 's:' : '') + m[9].replace(/\s/g, '')]);
    }
    else if (m[5] && m[6] === 'wl_surface' && m[8] === 'commit') {
      if (attached.delete(m[7])) { commits.push([t, m[7]]); if (marked) { texts.push(t); marked = false; } all.push([t, m[7], pending.get(m[7]) ?? []]); }
      pending.delete(m[7]);
    } else if (m[5] && m[6] === 'wl_surface' && m[8] === 'frame') {
      const id = /wl_callback#(\d+)/.exec(m[9]);
      if (id) frameCbs.add(id[1]);
    } else if (!m[5] && m[6] === 'wl_callback' && m[8] === 'done' && frameCbs.delete(m[7])) dones.push(t);
  }
  const bySurface = new Map();
  // WC_START: no sends; the main surface is the one with the most commits in the idle phase.
  const [w0, w1] = START && costs.idle ? [costs.idle[0].t, costs.idle[1].t] : [sends[0], end];
  for (const [t, s] of commits) if (t >= w0 && t <= w1) bySurface.set(s, (bySurface.get(s) ?? 0) + 1);
  const main = [...bySurface.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const ct = commits.filter((c) => c[1] === main).map((c) => c[0]);
  const first = [], shown = [], count = [], toMsg = [], toDom = [], toDomOut = [], domToCommit = [];
  // The page's marks (firefox): message handled and the flush's DOM change, on the same clock.
  const pick = (a, t, until) => a?.map((x) => x - midnight).find((x) => x >= t && x < until);
  let ci = 0, di = 0, none = 0;
  for (let i = 0; i < sends.length; i++) {
    const t = sends[i];
    const until = sends[i + 1] ?? end;
    let from = t;
    if (marks) {
      const msg = pick(marks.msg, t - 1, until - 1); // the page's clock can be some tenths of a ms ahead of ours
      const dom = pick(marks.dom, t, until);
      if (msg !== undefined) toMsg.push(msg - t);
      const domOut = pick(marks.domOut, t, until);
      if (domOut !== undefined) toDomOut.push(domOut - t);
      if (dom !== undefined) {
        toDom.push(dom - t);
        from = dom; // the picture with the text comes after the DOM change
      }
    }
    while (ci < ct.length && ct[ci] < from) ci++;
    if (ci >= ct.length || ct[ci] >= until) {
      none++;
      continue;
    }
    first.push(ct[ci] - t);
    if (from !== t) domToCommit.push(ct[ci] - from);
    let n = 0;
    for (let j = ci; j < ct.length && ct[j] < until; j++) n++;
    count.push(n);
    while (di < dones.length && dones[di] < ct[ci]) di++;
    if (di < dones.length && dones[di] < until) shown.push(dones[di] - t);
  }
  const q = (a, p) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN);
  const row = (name, a) =>
    console.log(`  ${name.padEnd(26)} n ${String(a.length).padStart(4)}  min ${q(a, 0).toFixed(1).padStart(5)}  p10 ${q(a, 0.1).toFixed(1).padStart(5)}  median ${q(a, 0.5).toFixed(1).padStart(5)}  p90 ${q(a, 0.9).toFixed(1).padStart(5)}  max ${q(a, 0.999).toFixed(1).padStart(6)} ms`);
  const hist = {};
  for (const n of count) hist[n] = (hist[n] ?? 0) + 1;
  const power = fs.readdirSync('/sys/class/power_supply').filter((d) => d.startsWith('BAT')).map((d) => fs.readFileSync(`/sys/class/power_supply/${d}/status`, 'utf8').trim()).join(',');
  console.log(`${mode} sends ${sends.length} split ${SPLIT} ms${GMCP ? ` gmcp${process.env.WC_GMCP === 'vitals' ? ' (vitals only)' : ''}` : ''}${PREFILL ? ` prefill ${PREFILL}` : ''}${REPLY_LINES && isWs ? ` reply-lines ${REPLY_LINES}` : ''}${LOOP ? ' loop' : ''}${process.env.WC_CSS ? ' css' : ''}${ROOMTEXT ? ' roomtext' : ''}${SKY !== undefined ? ` sky ${process.env.WC_WEATHER}` : ''}${process.env.WC_STONES ? ' stones' : ''}${POSITION ? ` position ${POSITION}` : ''}${FOG ? ` fog ${FOG}` : ''}${HP_FIGHT ? ` hp-fight (hp ${hpOf(1)}..)` : ''}${KILLS ? ` kills ${killsSent} (warm-up ${killsWarm}, lead ${KILL_LEAD} ms, gap ${KILL_GAP} ms, xp ${xpNow}${KILL_PROBE > 0 ? `, probe ${KILL_PROBE} ms` : ''})` : ''}${GROUP_HZ ? ` group ${GROUP_HZ}/s (${groupUpdates} updates)` : ''}${GMCP_TCP ? ` gmcp-tcp ${mm.gmcp ? 'on' : 'NOT NEGOTIATED'}` : ''}${process.env.WC_TT_CONFIG ? ` tt-config ${path.basename(process.env.WC_TT_CONFIG)}` : ''}${process.env.WC_KITTY_CMD ? ` kitty-cmd ${path.basename(process.env.WC_KITTY_CMD.split(' ')[0])}` : ''}${process.env.WC_MUDLET_XML ? ` mudlet-xml ${path.basename(process.env.WC_MUDLET_XML)}` : ''}${startClient.xfit ? ` ${startClient.xfit}` : ''}${POWWOW ? ` client powwow${process.env.WC_POWWOW_CONFIG ? ` powwow-config ${path.basename(process.env.WC_POWWOW_CONFIG)}` : ''}` : ''}${MM ? `  mmapper ${mm.version} on (port ${MM_PORT}${MM_ROOMS ? ', rooms' : ''}; ${mm.windows}${mm.windowsEnd && mm.windowsEnd !== mm.windows ? `, at the end: ${mm.windowsEnd}` : ''}; map ${mm.map}, loaded: ${mm.mapState}; xml ${mm.xml ? 'on' : 'off'}, gmcp ${mm.gmcp ? 'on' : 'off'})` : ''}  battery ${power}${process.env.WC_VERIFY ? `  verify=${JSON.stringify(verify)}` : ''}  ${info ? JSON.stringify(info) : ''}`);
  if (MM) console.log(`  mmapper: window moves [${mm.hypr.join(' | ')}]`);
  // mmclient: the measured surface's commits at rest (the 5 s before the first send; the quiet stretches between replies).
  let mmc = null;
  if (MMCLIENT) {
    const before = ct.filter((t) => t >= sends[0] - 5000 && t < sends[0]).length / 5;
    let n = 0, ms = 0;
    for (let i = 0; i < sends.length - 1; i++) {
      const from = sends[i] + 300, to = injects[i + 1]?.[0] ?? sends[i + 1];
      if (!(to > from)) continue;
      ms += to - from; n += ct.filter((t) => t >= from && t < to).length;
    }
    mmc = { surface: main, restBefore: before, restBetween: ms > 0 ? (n * 1000) / ms : NaN, windows: startClient.windows, play: startClient.play };
    console.log(`  mmclient: measured surface #${main}; its commits at rest ${before.toFixed(1)}/s (the 5 s before the first send), ${mmc.restBetween.toFixed(1)}/s (between replies); ${mmc.play}; windows [${(mmc.windows ?? []).join(' | ')}]`);
  }
  if (MM) console.log(`  mmapper -> server: telnet [${mm.telnet.join(', ')}]  gmcp [${mm.packages.join(', ')}]  lines ${mm.lines}, not the command: ${JSON.stringify(mm.other)}`);
  console.log(`  surfaces (commits in the run): ${[...bySurface.entries()].map(([s, n]) => `#${s}:${n}`).join(' ')}  sends with no commit: ${none}`);
  if (marks) {
    row('send -> message handled', toMsg);
    row('send -> DOM changed', toDom);
    row('send -> output DOM changed', toDomOut);
    row('DOM changed -> commit', domToCommit);
  }
  if (LOOP) {
    row('inject -> command on wire', injects.map((x) => x[1] - x[0]));
    row('inject -> commit', first.length === injects.length ? first.map((v, i) => v + sends[i] - injects[i][0]) : []);
  }
  if (LOOP && mode === 'mudlet' && !keys.length) for (const [a] of injects) keys.push(a + 0.001); // XTEST: the key is the injection
  if (LOOP && keys.length) {
    // The Enter of each command: the last key press between the injection and the command on the wire.
    const enter = injects.map(([a, b]) => keys.filter((k) => k >= a && k <= b).pop());
    const have = enter.map((k, i) => (k === undefined ? null : i)).filter((i) => i !== null);
    row('key -> command on wire', have.map((i) => injects[i][1] - enter[i]));
    if (first.length === injects.length) row('key -> commit', have.map((i) => first[i] + sends[i] - enter[i]));
    report.enter = enter;
  }
  row('send -> commit', first);
  if (texts.length) row('send -> commit with text', sends.map((t, i) => texts.find((c) => c >= t && c < (sends[i + 1] ?? end)) - t).filter(Number.isFinite));
  if (PAUSE && none === 0) { row('  before the spells', first.slice(1, N - SPELLS)); row('  after a quiet spell', first.slice(N - SPELLS)); console.log(`  after a quiet spell, each: ${first.slice(N - SPELLS).map((v) => v.toFixed(1)).join(' ')}`); }
  row('send -> frame shown', shown);
  console.log(`  commits per send: ${Object.entries(hist).map(([k, v]) => `${k}×${v}`).join(' ')}   log: ${logPath}`);
  for (const [phase, [a, b]] of Object.entries(costs)) {
    const s = (b.t - a.t) / 1000;
    const w = (k) => ((b.e[k] - a.e[k]) / s).toFixed(2);
    const pics = commits.filter((c) => c[1] === main && c[0] >= a.t && c[0] < b.t).length / s;
    console.log(`  cost ${phase.padEnd(5)} ${s.toFixed(0)} s: package ${w('package')} W  cores ${w('cores')} W  graphics ${w('graphics')} W  psys ${w('psys')} W  client CPU ${(((b.cpu - a.cpu) / s) * 100).toFixed(1)} %${MM ? `  mmapper CPU ${(((b.mm - a.mm) / s) * 100).toFixed(1)} %` : ''}  pictures ${pics.toFixed(1)}/s`);
  }
  console.log(`  damage: ${[...damage.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([d, n]) => `[${d}]×${n}`).join('  ')}`);
  if (process.env.WC_VERIFY) console.log(`  verify(end)=${JSON.stringify(verifyEnd)}`);
  if (process.env.WC_PRE) console.log(`  pre=${JSON.stringify(startClient.pre ?? null)}`);
  if (process.env.WC_PROFILE) console.log(`  profile: ${profiled ?? 'none (firefox only)'}${profiled === 'ok' ? `, ${fs.statSync(process.env.WC_PROFILE).size} bytes in ${process.env.WC_PROFILE}` : ''}`);
  if (traced) console.log(`  trace: ${traced.join(', ')} in ${process.env.WC_TRACE}`);
  if (evalEnd !== undefined) console.log(typeof evalEnd === 'string' ? evalEnd : JSON.stringify(evalEnd, null, 1));
  if (process.env.WC_DUMP) fs.writeFileSync(process.env.WC_DUMP, JSON.stringify({ mode, sends, commits: ct, ...(texts.length ? { textCommits: texts } : {}), main, all: START ? [] : all.filter((c) => c[0] >= sends[0] - 1000 && c[0] <= (costs.idle?.[1]?.t ?? end)), end, dones, marks, midnight, injects, enter: report.enter, first, keys, info, verify, verifyEnd, pre: startClient.pre, costs, ...(MM ? { mmapper: { ...mm, child: undefined } } : {}), ...(mmc ? { mmclient: mmc } : {}), env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('WC_'))) }));
  if (process.env.WC_DUMP) { try { execFileSync('sh', ['-c', `gzip -c "${logPath}" > "${process.env.WC_DUMP.replace(/\.json$/, '')}.wayland.log.gz"`]); } catch {} }
  if (MM && !MMCLIENT && process.env.WC_DUMP) { try { fs.copyFileSync(mm.log, `${process.env.WC_DUMP.replace(/\.json$/, '')}.mmapper.log`); } catch {} }
  void (0);
}
