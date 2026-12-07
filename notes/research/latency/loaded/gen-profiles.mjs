// Stage 98 (M42): the synthetic loaded profiles for tt++ and Mudlet, made from one list so the counts are exact and
// the same in both. The counts follow MUME Cockpit's load at login as counted in the stage file's trial log
// ("M42 preparation"): 168 triggers, 263 aliases, 22 highlights, 2 substitutions, 10 key bindings, a 4 Hz ticker,
// a handler for each of the 16 GMCP packages Cockpit handles (Mudlet: 37, Cockpit's 16 primary handlers and its 21
// subscribers), every received line and every sent command logged with a microsecond (Mudlet: millisecond) time
// stamp, and a state file written on each Char.Vitals (Cockpit's status.state).
//
//   node notes/research/latency/loaded/gen-profiles.mjs     -> loaded/tt/loaded.tin, loaded/mudlet/loaded.xml,
//                                                              loaded/powwow/loaded.pow (stage 99, M54), loaded/counts.json
//
// The logs go to $WC_LOADED_DIR (default ~/.cache/webcockpit-latency/s98): tt-loaded.log / mudlet-loaded.log (the
// lines), *-state.json (Char.Vitals), *-stats.log (every 5 s: ticks, trigger hits, GMCP messages, commands).
// powwow (stage 99) logs to $WC_POWWOW_LOADED_DIR (default ~/.cache/webcockpit-latency/s99; it must exist): powwow
// has no GMCP and no per-line or per-command event, so its profile differs where the language does (see the powwow
// part below and counts.json "powwow.notMirrored").
//
// Patterns are written once in a neutral form: {*} anything, {w} a word, {d} a number; ^ and $ anchor. tt++ gets
// %*, %w, %d (its own pattern language, literal text otherwise); Mudlet gets Perl regex with (.*), (\w+), (\d+).
// 12 of the 168 match the bench's look reply (commit-bench.mjs lookReply and its prompt): about 14 firings per
// reply, as in a room with mobs; the rest are MUME lines the bench never sends (combat, deaths, channels, affects,
// casting, status), which every line is still tried against.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
// tt++ has no plain way to read the environment ($NAME is its own variable syntax): the directory is fixed here.
const LOGDIR = process.env.WC_LOADED_DIR ?? path.join(os.homedir(), '.cache/webcockpit-latency/s98');

// ------------------------------------------------------------------ the triggers (168)
const T = []; // { p: pattern, k: kind }
const add = (k, ...ps) => { for (const p of ps) T.push({ p, k }); };
add('bench', // fire on the bench's reply (look reply + prompt)
  '^{*} is standing here.$', '^A sturdy pack horse is standing here.$', '^{*} (MIN) is standing here.$', '^Exits: {*}.$',
  '^A large bulletin board, entitled "{*}", is mounted here.$', '^Imladris Private Guest Rooms {d}$',
  '^{w}, the host to guests of {w} is standing here.$', '^An elven guard is standing here at his post.$',
  '^{*} Mana:{w}>', '^!# {*}', 'Free Peoples', '^A mountain mule {*}$');
const VERBS = ['hits', 'slashes', 'pierces', 'crushes', 'cleaves', 'stabs', 'whips', 'bites', 'claws', 'smites'];
for (const v of VERBS) add('combat', `^{*} barely ${v} you.$`, `^{*} ${v} you hard.$`, `^{*} ${v} you very hard.$`, `^{*} ${v} you extremely hard.$`);
for (const v of ['hit', 'slash', 'pierce', 'crush', 'cleave', 'stab', 'whip', 'bite', 'claw', 'smite']) add('combat', `^You ${v} {*} extremely hard.$`);
add('death', '^{*} is dead! R.I.P.$', '^{*} has drawn his last breath! R.I.P.$', '^{*} has drawn her last breath! R.I.P.$',
  '^{*} disappears into nothing.$', '^You flee {w}.$', '^{*} flees {w}.$', '^You receive your share of experience.$',
  '^You are dead! Sorry...$', '^{*} panics, and attempts to flee.$', '^Your blood freezes as you hear {*} death cry.$');
add('comm', "^{*} narrates '{*}'$", "^{*} tells you '{*}'$", "^{*} says '{*}'$", "^{*} sings '{*}'$", "^{*} prays '{*}'$",
  "^{*} yells '{*}'$", "^{*} shouts '{*}'$", "^{*} tells the group '{*}'$", "^{*} whispers to you '{*}'$",
  "^You tell {*} '{*}'$", "^You narrate '{*}'$", "^You say '{*}'$");
const UP = ['You feel protected.', 'You feel stronger.', 'You start glowing.', 'A blue transparent wall slowly appears around you.',
  'You feel righteous.', 'Your eyes tingle.', 'You become sensitive of magical auras.', 'You feel aware of all that is evil.',
  'Your vision sharpens.', 'You feel lighter on your feet.', 'You feel more agile.', 'A warm feeling runs through your body.',
  'You are surrounded by a misty shroud.', 'You feel a surge of power.', 'You feel very comfortable.', 'Your mind clears.',
  'You feel your awareness improve.', 'You feel steady on your feet.', 'You feel braver.', 'You feel a pleasant warmth.',
  'The world around you slows down.', 'You feel full of energy.', 'You feel less tired.', 'You are no longer hungry.',
  'You are no longer thirsty.', 'Your wounds begin to close.', 'You feel your strength return.', 'You feel your muscles harden.',
  'A shimmering light surrounds you.', 'You feel immune to poison.'];
const DOWN = ['You feel less protected.', 'You feel weaker.', 'The white aura around your body fades.', 'Your magical shield wears off.',
  'You feel less righteous.', 'Your eyes stop tingling.', 'Your perception of magical auras wears off.', 'You feel less aware of evil.',
  'Your vision blurs.', 'You feel heavier again.', 'You feel less agile.', 'The warm feeling leaves your body.',
  'Your misty shroud dissipates.', 'The surge of power leaves you.', 'You no longer feel comfortable.', 'Your mind clouds over.',
  'You feel less aware of your surroundings.', 'You feel unsteady.', 'You feel less brave.', 'The pleasant warmth fades.',
  'The world around you speeds up again.', 'You feel your energy drain away.', 'You feel tired.', 'You are hungry.',
  'You are thirsty.', 'Your wounds stop closing.', 'Your strength fades.', 'Your muscles relax.',
  'The shimmering light around you fades.', 'You feel sick.'];
add('affect', ...UP.map((l) => `^${l}$`), ...DOWN.map((l) => `^${l}$`));
add('cast', '^You start to concentrate...$', '^You muster all of your concentration...$', '^Alas, not enough mana flows through you...$',
  '^You lost your concentration!$', '^Nobody here by that name.$', '^You failed.$', '^Your spell backfired!$',
  '^You quickly recall your stored spell...$', '^You stored it.$', '^Your mind is too full to store it.$',
  '^You do not know any such spell.$', '^Nothing seems to happen.$');
add('status', '^{*} of the Third Age.$', '^The current time is {*}.$', '^Wimpy set to: {d}$', '^Wimpy removed.$',
  '^The day has begun.$', '^The night has begun.$', '^The sun rises in the east.$', '^The sun sets in the west.$',
  '^You are now sneaking.$', '^Your burden is really heavy.$', '^{w} raises his hand.$', '^{*} starts following you.$');
if (T.length !== 168) throw new Error(`168 triggers wanted, ${T.length} made`);

// ------------------------------------------------------------------ the highlights (22) and substitutions (2)
const HL = ['MIN', 'pack horse', 'elven guard', // the bench's reply
  '- armour', '- shield', '- sanctuary', '- strength', '- bless', '- detect magic', '- detect evil', '- night vision',
  '- haste', '- shroud', '- comfortable', '- heavy burden', '- poison', '- blindness', '- tiredness', 'tells you',
  'narrates', 'R.I.P.', 'You flee'];
if (HL.length !== 22) throw new Error('22 highlights');
const SUB = [{ p: '^Exits: {*}.$', to: 'Exits: [{1}].' }, { p: '^{*} wounds you!$', to: '*** {1} wounds you! ***' }];

// ------------------------------------------------------------------ the aliases (263)
const A = []; // { n: name (tt++ form, %1 args), r: Perl regex, send: [commands with $1..] }
const SPELLS = ['armour', 'shield', 'sanctuary', 'strength', 'bless', 'detect magic', 'detect evil', 'detect invisibility',
  'night vision', 'sense life', 'cure light', 'cure serious', 'cure critic', 'heal', 'remove poison', 'cure blindness',
  'magic missile', 'chill touch', 'burning hands', 'shocking grasp', 'lightning bolt', 'colour spray', 'fireball',
  'harm', 'blindness', 'curse', 'poison', 'sleep', 'charm', 'teleport', 'portal', 'summon', 'locate life', 'scry',
  'word of recall', 'create light', 'breath of briskness', 'shroud', 'haste', 'block door'];
const ab = (s) => s.split(' ').map((w) => w.slice(0, 2)).join('');
for (const s of SPELLS) A.push({ n: `c${ab(s)} %1`, r: `^c${ab(s)} (.+)$`, send: [`cast '${s}' $1`] });
const DIRS = ['n', 's', 'e', 'w', 'u', 'd'], DIRN = { n: 'north', s: 'south', e: 'east', w: 'west', u: 'up', d: 'down' };
for (const [pre, verb] of [['o', 'open'], ['cl', 'close'], ['ul', 'unlock'], ['lk', 'lock'], ['pk', 'pick'], ['bsh', 'bash']])
  for (const d of DIRS) A.push({ n: `${pre}${d}`, r: `^${pre}${d}$`, send: [`${verb} door ${DIRN[d]}`] });
for (const [n, c] of [['k', 'kill'], ['bs', 'backstab'], ['ba', 'bash'], ['res', 'rescue'], ['tr', 'trip'], ['kk', 'kick'],
  ['as', 'assist'], ['fl', 'flee'], ['ex', 'examine'], ['co', 'consider'], ['gr', 'group'], ['fo', 'follow'],
  ['rr', 'ride'], ['dis', 'disarm'], ['sh', 'shoot'], ['th', 'throw'], ['hd', 'hide'], ['sn', 'sneak'], ['sc', 'scan'], ['tk', 'track']])
  A.push({ n: `${n} %1`, r: `^${n} (.+)$`, send: [`${c} $1`] });
for (let i = 0; i < 50; i++) { const steps = Array.from({ length: 4 + (i % 9) }, (_, j) => DIRS[(i + j * 7) % 6]); A.push({ n: `go${i}`, r: `^go${i}$`, send: steps }); }
for (const [n, c] of [['nr', 'narrate'], ['sy', 'say'], ['tg', 'tell group'], ['sg', 'sing'], ['pr', 'pray'], ['yl', 'yell'],
  ['emo', 'emote'], ['wh', 'whisper'], ['rp', 'reply'], ['ot', 'tell']]) A.push({ n: `${n} %1`, r: `^${n} (.+)$`, send: [`${c} $1`] });
for (let i = 0; i < 15; i++) { A.push({ n: `w${i}`, r: `^w${i}$`, send: [`wear item${i}`] }); A.push({ n: `rem${i}`, r: `^rem${i}$`, send: [`remove item${i}`] }); }
for (let i = 0; i < 20; i++) A.push({ n: `sk${i} %1`, r: `^sk${i} (.+)$`, send: [`skill${i} $1`] });
for (let i = 0; i < 15; i++) A.push({ n: `eat${i}`, r: `^eat${i}$`, send: [`get herb${i} bag`, `eat herb${i}`] });
for (let i = 0; i < 20; i++) A.push({ n: `buy${i}`, r: `^buy${i}$`, send: [`buy ware${i}`, `put ware${i} bag`] });
for (let i = 0; i < 22; i++) A.push({ n: `gt${i}`, r: `^gt${i}$`, send: [`tell group signal ${i}`] });
if (A.length !== 263) throw new Error(`263 aliases wanted, ${A.length} made`);
if (A.some((a) => /^l( |$)/.test(a.n))) throw new Error('no alias may take the bench command l');

// The 16 GMCP packages Cockpit handles (lua/core/*: one primary writer each) and its 21 subscribers (Mudlet only).
const GMCP = ['Char.Name', 'Char.StatusVars', 'Char.Vitals', 'Comm.Channel.Text', 'Comm.Channel.List', 'Core.Goodbye', 'Core.Ping',
  'Event.Darkness', 'Event.Sun', 'Event.Moon', 'Event.Moved', 'Event.Achieved', 'Group.Set', 'Group.Add', 'Group.Update', 'Group.Remove'];
const SUBS = { 'Char.Name': 12, 'Char.Vitals': 4, 'Char.StatusVars': 2, 'Comm.Channel.Text': 2, 'Comm.Channel.List': 1 }; // 21
if (Object.values(SUBS).reduce((a, b) => a + b, 0) !== 21 || GMCP.length !== 16) throw new Error('GMCP counts');

// ------------------------------------------------------------------ tt++
const ttPat = (p) => p.replace(/\{\*\}/g, '%*').replace(/\{w\}/g, '%w').replace(/\{d\}/g, '%d');
const ttBody = (k, i) => {
  switch (k) {
    case 'bench': return `#math {nhit} {$nhit + 1}; #var {lastline} {%0}`;
    case 'combat': return `#math {dmg_taken} {$dmg_taken + 1}; #var {attacker} {%1}`;
    case 'death': return `#math {kills} {$kills + 1}; #var {lastkill} {%1}`;
    case 'comm': return `#line log {$wc_dir/tt-loaded-comm.log} {%0}`;
    case 'affect': return `#var {aff[${i}]} {${i % 2 ? 'down' : 'up'}}; #math {affn} {$affn + 1}`;
    case 'cast': return `#var {castst} {${i}}`;
    default: return `#var {st[${i}]} {%0}`;
  }
};
const tin = [];
tin.push('#nop Stage 98 (M42): a synthetic loaded tt++ profile, generated by notes/research/latency/loaded/gen-profiles.mjs. Do not edit.',
  '#nop Read by commit-bench.mjs before the session is opened (WC_TT_CONFIG); the session copies these lists.',
  ...['aliases', 'actions', 'variables', 'delays', 'macros', 'substitutes', 'highlights', 'classes', 'events', 'tickers'].map((m) => `#message {${m}} {off}`),
  `#var {wc_dir} {${LOGDIR}}`,
  '#system {mkdir -p "$wc_dir"; : > "$wc_dir/tt-loaded.log"; : > "$wc_dir/tt-loaded-stats.log"; : > "$wc_dir/tt-loaded-comm.log"}',
  '#var {nhit} {0}', '#var {dmg_taken} {0}', '#var {kills} {0}', '#var {affn} {0}', '#var {ngmcp} {0}', '#var {nsent} {0}', '#var {ticks} {0}', '#var {xp0} {0}',
  '#var {IAC} {\\xFF}', '#var {DO} {\\xFD}', '#var {SB} {\\xFA}', '#var {SE} {\\xF0}', '#var {GMCP} {\\xC9}', '#var {iac1} {\\xFF}');
T.forEach((t, i) => tin.push(`#action {${ttPat(t.p)}} {${ttBody(t.k, i)}} {5}`));
for (const h of HL) tin.push(`#highlight {${h}} {bold cyan} {5}`);
for (const s of SUB) tin.push(`#substitute {${ttPat(s.p)}} {<138>${s.to.replace('{1}', '%1')}<088>} {5}`);
for (const a of A) tin.push(`#alias {${a.n}} {${a.send.map((c) => c.replace(/\$1/g, '%1')).join(';')}} {5}`);
const FKEYS = ['\\eOP', '\\eOQ', '\\eOR', '\\eOS', '\\e[15~', '\\e[17~', '\\e[18~', '\\e[19~', '\\e[20~', '\\e[21~'];
FKEYS.forEach((k, i) => tin.push(`#macro {${k}} {${A[i].send[0].replace(/\$1/g, '$target')}}`));
// Logging (Cockpit's run log: every received line and every sent command with a microsecond stamp, #line log).
tin.push('#event {RECEIVED LINE} {#format {ts} {%U}; #line log {$wc_dir/tt-loaded.log} {$ts %0}}',
  '#event {SENT OUTPUT} {#format {first} {%.1s} {%0}; #if {"$first" != "$iac1"} {#format {ts} {%U}; #line log {$wc_dir/tt-loaded.log} {$ts > %0}; #math {nsent} {$nsent + 1}; #var {lastcmd} {%0}}}',
  '#event {RECEIVED INPUT} {#if {"%0" == ""} {#var {empty_enter} {1}}}',
  '#event {IAC WILL GMCP} {#send {$IAC$DO$GMCP\\}; #send {$IAC$SB${GMCP}Core.Hello \\x7B"client":"wc-loaded","version":"1"\\x7D$IAC$SE\\}; #send {$IAC$SB${GMCP}Core.Supports.Set ["Char 1","Comm.Channel 1","Event 1","Core 1","Group 1"]$IAC$SE\\}}');
// GMCP: one handler per package. Char.Vitals does the work of Cockpit's primary writer and its four subscribers:
// the state kept, the run's xp delta, the group bars' opponent, and the state written out (status.state).
for (const g of GMCP) {
  const key = g.toLowerCase().replace(/\./g, '_');
  const body = g === 'Char.Vitals'
    ? `#math {ngmcp} {$ngmcp + 1}; #var {vitals} {%1}; #if {&vitals[xp]} {#math {runxp} {$vitals[xp] - $xp0}}; #if {&vitals[opponent]} {#var {opponent} {$vitals[opponent]}}; #format {ts} {%U}; #line log {$wc_dir/tt-loaded-state.json} {$ts %2}`
    : `#math {ngmcp} {$ngmcp + 1}; #var {gmcp_${key}} {%1}`;
  tin.push(`#event {IAC SB GMCP ${g} IAC SE} {${body}}`); // tt++ 2.02: the event is named "IAC SB GMCP <module> IAC SE"
}
// Cockpit's clock: 4 Hz. Every 5 s a stats line (the smoke test's proof that triggers fire).
tin.push('#ticker {clock} {#math {ticks} {$ticks + 1}; #if {$ticks % 20 == 0} {#format {ts} {%U}; #line log {$wc_dir/tt-loaded-stats.log} {$ts ticks $ticks hits $nhit gmcp $ngmcp sent $nsent}}} {0.25}');
fs.mkdirSync(path.join(here, 'tt'), { recursive: true });
fs.writeFileSync(path.join(here, 'tt/loaded.tin'), tin.join('\n') + '\n');

// ------------------------------------------------------------------ Mudlet
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const reEsc = (s) => s.replace(/[.()[\]?+*|\\{}]/g, (c) => `\\${c}`);
const perl = (p) => {
  const a = p.startsWith('^'), z = p.endsWith('$');
  let body = p.slice(a ? 1 : 0, z ? -1 : undefined);
  body = body.split(/(\{\*\}|\{w\}|\{d\})/).map((x) => (x === '{*}' ? '(.*)' : x === '{w}' ? '(\\w+)' : x === '{d}' ? '(\\d+)' : reEsc(x))).join('');
  return `${a ? '^' : ''}${body}${z ? '$' : ''}`;
};
const luaBody = (k, i) => {
  switch (k) {
    case 'bench': return 'WCL.hits = WCL.hits + 1; WCL.lastline = line';
    case 'combat': return 'WCL.dmg = WCL.dmg + 1; WCL.attacker = matches[2]';
    case 'death': return 'WCL.kills = WCL.kills + 1; raiseEvent("wc_mob_death", matches[2])';
    case 'comm': return 'WCL.append(WCL.dir .. "/mudlet-loaded-comm.log", line)';
    case 'affect': return `WCL.aff[${i}] = "${i % 2 ? 'down' : 'up'}"; raiseEvent("wc_affect", ${i})`;
    case 'cast': return `WCL.castst = ${i}`;
    default: return `WCL.st[${i}] = line`;
  }
};
const trig = (name, regexes, script, { colorizer = false, fg = '#ff0000' } = {}) =>
  `\t\t<Trigger isActive="yes" isFolder="no" isTempTrigger="no" isMultiline="no" isPerlSlashGOption="no" isColorizerTrigger="${colorizer ? 'yes' : 'no'}" isFilterTrigger="no" isSoundTrigger="no" isColorTrigger="no" isColorTriggerFg="no" isColorTriggerBg="no">
\t\t\t<name>${esc(name)}</name>
\t\t\t<script>${esc(script)}</script>
\t\t\t<triggerType>0</triggerType>
\t\t\t<conditonLineDelta>0</conditonLineDelta>
\t\t\t<mStayOpen>0</mStayOpen>
\t\t\t<mCommand></mCommand>
\t\t\t<packageName></packageName>
\t\t\t<mFgColor>${fg}</mFgColor>
\t\t\t<mBgColor>transparent</mBgColor>
\t\t\t<mSoundFile></mSoundFile>
\t\t\t<colorTriggerFgColor>#000000</colorTriggerFgColor>
\t\t\t<colorTriggerBgColor>#000000</colorTriggerBgColor>
\t\t\t<regexCodeList>
${regexes.map((r) => `\t\t\t\t<string>${esc(r)}</string>`).join('\n')}
\t\t\t</regexCodeList>
\t\t\t<regexCodePropertyList>
${regexes.map(() => '\t\t\t\t<integer>1</integer>').join('\n')}
\t\t\t</regexCodePropertyList>
\t\t</Trigger>`;
const triggers = [];
T.forEach((t, i) => triggers.push(trig(`t${i} ${t.k}`, [perl(t.p)], luaBody(t.k, i))));
HL.forEach((h, i) => triggers.push(trig(`hl${i}`, [reEsc(h)], '', { colorizer: true, fg: '#00ffff' })));
SUB.forEach((s, i) => triggers.push(trig(`sub${i}`, [perl(s.p)], `selectString(line, 1); replace(${s.to.split('{1}').map((x) => JSON.stringify(x)).join(' .. matches[2] .. ')}); resetFormat()`)));
// The log: every line, as Cockpit's RECEIVED LINE does (one catch-all trigger, not counted among the 168).
triggers.push(trig('log every line', ['^'], 'WCL.append(WCL.dir .. "/mudlet-loaded.log", string.format("%.3f %s", getEpoch(), line))'));
const aliases = A.map((a, i) => `\t\t<Alias isActive="yes" isFolder="no">
\t\t\t<name>a${i}</name>
\t\t\t<script>${esc(a.send.map((c) => `send(${JSON.stringify(c).replace(/\$1/g, '" .. matches[2] .. "')})`).join('; '))}</script>
\t\t\t<command></command>
\t\t\t<packageName></packageName>
\t\t\t<regex>${esc(a.r)}</regex>
\t\t</Alias>`);
const QTKEY = [0x01000030, 0x01000031, 0x01000032, 0x01000033, 0x01000034, 0x01000035, 0x01000036, 0x01000037, 0x01000038, 0x01000039]; // Qt::Key_F1..F10
const keys = QTKEY.map((code, i) => `\t\t<Key isActive="yes" isFolder="no">
\t\t\t<name>k${i}</name>
\t\t\t<packageName></packageName>
\t\t\t<script>${esc(`send(${JSON.stringify(A[i].send[0].replace(/\$1/g, 'target'))})`)}</script>
\t\t\t<command></command>
\t\t\t<keyCode>${code}</keyCode>
\t\t\t<keyModifier>0</keyModifier>
\t\t</Key>`);
const lua = `-- Stage 98 (M42): the loaded profile's runtime. Generated by gen-profiles.mjs.
WCL = { hits = 0, dmg = 0, kills = 0, gmcp = 0, sent = 0, ticks = 0, aff = {}, st = {}, castst = 0, xp0 = nil }
WCL.dir = os.getenv("WC_LOADED_DIR") or ((os.getenv("HOME") or ".") .. "/.cache/webcockpit-latency/s98")
os.execute('mkdir -p "' .. WCL.dir .. '"')
for _, f in ipairs({ "/mudlet-loaded.log", "/mudlet-loaded-stats.log", "/mudlet-loaded-comm.log" }) do local h = io.open(WCL.dir .. f, "w"); if h then h:close() end end
-- Cockpit's #line log opens, appends and closes for each line; so does this.
function WCL.append(file, text) local h = io.open(file, "a"); if h then h:write(text, "\\n"); h:close() end end
-- Cockpit's SENT OUTPUT: every command logged.
registerAnonymousEventHandler("sysDataSendRequest", function(_, cmd) WCL.sent = WCL.sent + 1; WCL.append(WCL.dir .. "/mudlet-loaded.log", string.format("%.3f > %s", getEpoch(), cmd)) end)
-- The GMCP modules Cockpit asks for (Mudlet asks for Char on its own).
registerAnonymousEventHandler("sysConnectionEvent", function() sendGMCP('Core.Supports.Add ["Char 1", "Comm.Channel 1", "Event 1", "Core 1", "Group 1"]') end)
-- 16 primary handlers, one per package (Cockpit's lua/core writers).
local function keep(pkg) local t = gmcp; for part in pkg:gmatch("[^.]+") do t = t and t[part] end; return t end
${GMCP.map((g) => g === 'Char.Vitals'
    ? `registerAnonymousEventHandler("gmcp.Char.Vitals", function() WCL.gmcp = WCL.gmcp + 1; WCL.vitals = gmcp.Char and gmcp.Char.Vitals end)`
    : `registerAnonymousEventHandler("gmcp.${g}", function() WCL.gmcp = WCL.gmcp + 1; WCL["${g}"] = keep("${g}") end)`).join('\n')}
-- 21 subscribers (Cockpit's events.subscribe("gmcp_...")): Char.Vitals has four: the state file, the run's xp,
-- the group bars' opponent, the run log's baseline.
local STATE = WCL.dir .. "/mudlet-loaded-state.json"
local subs = {
  ["Char.Vitals"] = {
    function() local v = WCL.vitals or {}; local h = io.open(STATE .. ".tmp", "w"); if h then h:write(yajl.to_string(v)); h:close(); os.rename(STATE .. ".tmp", STATE) end end,
    function() local v = WCL.vitals or {}; if v.xp then WCL.xp0 = WCL.xp0 or v.xp; WCL.runxp = v.xp - WCL.xp0 end end,
    function() local v = WCL.vitals or {}; if v.opponent ~= nil then WCL.opponent = v.opponent end end,
    function() WCL.runstarted = WCL.runstarted or os.time() end,
  },
}
${Object.entries(SUBS).filter(([g]) => g !== 'Char.Vitals').map(([g, n]) => `subs["${g}"] = {}; for i = 1, ${n} do subs["${g}"][i] = function() WCL["sub_${g}_" .. i] = keep("${g}") end end`).join('\n')}
for pkg, fns in pairs(subs) do for _, fn in ipairs(fns) do registerAnonymousEventHandler("gmcp." .. pkg, fn) end end
`;
const timerScript = 'WCL.ticks = WCL.ticks + 1; if WCL.ticks % 20 == 0 then WCL.append(WCL.dir .. "/mudlet-loaded-stats.log", string.format("%.3f ticks %d hits %d gmcp %d sent %d", getEpoch(), WCL.ticks, WCL.hits, WCL.gmcp, WCL.sent)) end';
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE MudletPackage>
<!-- Stage 98 (M42): a synthetic loaded Mudlet profile, generated by notes/research/latency/loaded/gen-profiles.mjs. Do not edit. -->
<MudletPackage version="1.001">
\t<TriggerPackage>
${triggers.join('\n')}
\t</TriggerPackage>
\t<TimerPackage>
\t\t<Timer isActive="yes" isFolder="no" isTempTimer="no" isOffsetTimer="no">
\t\t\t<name>clock</name>
\t\t\t<script>${esc(timerScript)}</script>
\t\t\t<command></command>
\t\t\t<packageName></packageName>
\t\t\t<time>00:00:00.250</time>
\t\t</Timer>
\t</TimerPackage>
\t<AliasPackage>
${aliases.join('\n')}
\t</AliasPackage>
\t<ActionPackage />
\t<ScriptPackage>
\t\t<Script isActive="yes" isFolder="no">
\t\t\t<name>wc loaded runtime</name>
\t\t\t<packageName></packageName>
\t\t\t<script>${esc(lua)}</script>
\t\t\t<eventHandlerList />
\t\t</Script>
\t</ScriptPackage>
\t<KeyPackage>
${keys.join('\n')}
\t</KeyPackage>
\t<VariablePackage>
\t\t<HiddenVariables />
\t</VariablePackage>
</MudletPackage>
`;
fs.mkdirSync(path.join(here, 'mudlet'), { recursive: true });
fs.writeFileSync(path.join(here, 'mudlet/loaded.xml'), xml);

// ------------------------------------------------------------------ powwow (stage 99, M54)
// powwow 2.0.0 (github.com/MUME/powwow). What its language gives, and where it differs from the tt++ profile:
// - Triggers: #action (one per line fires, the first that matches, as tt++) with powwow's own matcher: ^ anchors the
//   start, $n is one word, &n the shortest string; there is no end anchor, so the trailing $ is dropped (the pattern
//   then also matches a longer line). {d} is a word ($n): the plain matcher has no digit class. The bench's prompt
//   pattern is a #prompt (powwow's trigger on prompts; it runs #isprompt, so the prompt is not matched again as a
//   line when the next text comes), the other 167 are #actions: 168 triggers.
// - An #action takes its line off the screen unless it #prints it: #option +autoprint prints every matched line.
// - Logging: no RECEIVED LINE event. Every action's command writes its line to the log (#write: fopen, append, fclose
//   per line, as Cockpit's #line log), and a last catch-all regexp #action (not counted among the 168, as Mudlet's
//   catch-all trigger) writes the lines no other action took: each received line is written once. Prompts: the
//   #prompt writes it. The stamp is powwow's `timer` (ms since start; it has no wall clock but by a shell).
// - Sent commands: no SENT OUTPUT event and no hook on a typed line; #record writes every typed line to a file through
//   stdio (buffered, no stamp): cheaper than Cockpit's per-command #line log, and not counted.
// - Highlights: 22 #mark. Substitutions: 2 #substitute, whose text is fixed (no captured part in it).
// - Aliases: 263 #alias, looked up by their first word in a hash table (tt++ tries every alias's pattern).
// - Keys: 10 #bind (F1-F10) beside powwow's default editing keys and its 8 keypad walk keys, as a fresh powwow has
//   them (the bare row runs powwow without a definition file, with those defaults). `#savefile-version 1` makes powwow
//   add its default editing keys after the file (as demo.powwow does); it also adds 9 compatibility aliases
//   (#compact ... #settimer), which #init deletes again on connecting.
// - Ticker: #in clock (250), which sets itself again: 4 Hz. NOTE: powwow clears and redraws the prompt row whenever a
//   delayed command runs while a prompt is shown (main.c exec_delays): 4 small terminal writes a second, which kitty
//   paints. A real cost of powwow's timers, and a bias for the bench's "first commit after the send" (a redraw may be
//   the first commit after a send): m54-numbers.mjs reports the background commit rate.
// - GMCP: none. powwow answers MMapper's WILL GMCP with DONT (tcp.c: it accepts only ECHO, SGA, CHARSET, COMPRESS2),
//   so MMapper sends it no GMCP: no 16 package handlers, no 21 subscribers. Stand-in for the per-reply work of the
//   Char.Vitals handler (a state line written per reply): the #prompt writes the prompt to the state file.
// - #option -info (no "#now" line per tick), -save (the copy is not written back), -echo is left on (default).
const PW_LOGDIR = process.env.WC_POWWOW_LOADED_DIR ?? path.join(os.homedir(), '.cache/webcockpit-latency/s99');
const pwPat = (p) => {
  let n = 0;
  const body = p.endsWith('$') ? p.slice(0, -1) : p;
  if (/[;={}\\$&]/.test(body.replace(/\{\*\}|\{w\}|\{d\}/g, ''))) throw new Error(`powwow pattern needs escaping: ${p}`);
  return body.replace(/\{\*\}|\{w\}|\{d\}/g, (m) => (m === '{*}' ? '&' : '$') + ++n);
};
const pwq = (x) => JSON.stringify(x); // a powwow string ("..." with \ escapes; the paths and words here have none)
const pwLog = (file, expr) => `#write (%(timer)+" "+${expr};${pwq(`${PW_LOGDIR}/${file}`)})`;
const pwBody = (k, i) => {
  switch (k) {
    case 'bench': return `#(@nhit++);#($lastline=$(0))`;
    case 'combat': return `#(@dmg_taken++);#($attacker=$(1))`;
    case 'death': return `#(@kills++);#($lastkill=$(1))`;
    case 'comm': return `#write ($(0);${pwq(`${PW_LOGDIR}/powwow-loaded-comm.log`)})`;
    case 'affect': return `#($aff_${i}="${i % 2 ? 'down' : 'up'}");#(@affn++)`;
    case 'cast': return `#(@castst=${i})`;
    default: return `#($st_${i}=$(0))`;
  }
};
const PW_PROMPT = T.findIndex((t) => t.p === '^{*} Mana:{w}>');
if (PW_PROMPT < 0) throw new Error('the prompt trigger');
const pw = [];
pw.push('#savefile-version 1',
  '# Stage 99 (M54): a synthetic loaded powwow profile, generated by notes/research/latency/loaded/gen-profiles.mjs. Do not edit.',
  '# Read by powwow as its definition file (commit-bench.mjs WC_CLIENT=powwow WC_POWWOW_CONFIG, a copy in the run tmp dir).',
  '#option -save -info +autoprint',
  // The 9 compatibility aliases that #savefile-version 1 adds after the file, deleted on connecting.
  `#init ={${['#compact', '#debug', '#echo', '#info', '#keyecho', '#speedwalk', '#wrap', '#lines', '#settimer'].map((a) => `#alias ${a}=`).join(';')}}`,
  ...['powwow-loaded.log', 'powwow-loaded-stats.log', 'powwow-loaded-comm.log', 'powwow-loaded-state.log'].map((fl) => `#write >("powwow loaded start";${pwq(`${PW_LOGDIR}/${fl}`)})`),
  `#record ${PW_LOGDIR}/powwow-loaded-sent.log`,
  '#(@nhit=0,@dmg_taken=0,@kills=0,@affn=0,@ticks=0,@castst=0)');
T.forEach((t, i) => {
  if (i === PW_PROMPT) pw.push(`#prompt >t${i} ${pwPat(t.p)}={#isprompt;${pwLog('powwow-loaded.log', '$(0)')};${pwBody(t.k, i)};${pwLog('powwow-loaded-state.log', '$(0)')}}`);
  else pw.push(`#action >t${i} ${pwPat(t.p)}={${pwLog('powwow-loaded.log', '$(0)')};${pwBody(t.k, i)}}`);
});
// The catch-all, last: every line no other action took is written to the log (regexp: ^ matches every line).
pw.push(`#action %log ^={${pwLog('powwow-loaded.log', '$(0)')}}`);
for (const h of HL) pw.push(`#mark ${h}=bold cyan`);
const PW_SUB = [{ p: '^Exits:', to: '[Exits]:' }, { p: 'wounds you!', to: '*** wounds you! ***' }];
if (PW_SUB.length !== SUB.length) throw new Error('powwow substitutions');
for (const s of PW_SUB) pw.push(`#substitute ${s.p}=${s.to}`);
const pwNames = new Set();
for (const a of A) {
  // Four spell abbreviations come out twice (cbl bless/blindness, cha harm/haste, cpo poison/portal, csh
  // shield/shroud); tt++ keeps the last of each (259 of its 263 #alias lines live). powwow gets a digit on the second
  // (cbl2 ...), so all 263 are live.
  let name = a.n.split(' ')[0];
  for (let k = 2; pwNames.has(name); k++) name = `${a.n.split(' ')[0]}${k}`;
  pwNames.add(name);
  const cmds = a.send.map((c) => c.replace(/\$1/g, '$0'));
  pw.push(`#alias ${name}=${cmds.length > 1 ? `{${cmds.join(';')}}` : cmds[0]}`);
}
const PW_KEYS = ['^[OP', '^[OQ', '^[OR', '^[OS', '^[[15~', '^[[17~', '^[[18~', '^[[19~', '^[[20~', '^[[21~'];
PW_KEYS.forEach((k, i) => pw.push(`#bind f${i + 1} ${k}=${A[i].send[0].replace(/\$1/g, 'target')}`));
// powwow's keypad walk keys (tty.c walk_binds), which a fresh powwow has and a definition file must name.
for (const [kp, sq, cmd] of [['KP2', 'r', 's'], ['KP3', 's', 'd'], ['KP4', 't', 'w'], ['KP5', 'u', 'exits'], ['KP6', 'v', 'e'], ['KP7', 'w', 'look'], ['KP8', 'x', 'n'], ['KP9', 'y', 'u']])
  pw.push(`#bind ${kp} ^[O${sq}=${cmd}`);
// Cockpit's clock: 4 Hz, set again each time it runs. Every 5 s a stats line (the smoke test's proof that triggers fire).
pw.push(`#in clock (250) {#(@ticks++);#if (@ticks%20==0) {#write (%(timer)+" ticks "+%(@ticks)+" hits "+%(@nhit)+" gmcp na sent na";${pwq(`${PW_LOGDIR}/powwow-loaded-stats.log`)})};#in clock (250)}`);
fs.mkdirSync(path.join(here, 'powwow'), { recursive: true });
fs.writeFileSync(path.join(here, 'powwow/loaded.pow'), pw.join('\n') + '\n');

const counts = {
  source: 'MUME Cockpit 0.15.0 at login through the bench (stage 98 trial log, "M42 preparation")',
  cockpit: { actions: 168, aliases: 263, highlights: 22, substitutes: 2, gags: 0, macros: 10, tickers: 1, gmcpPackages: 16, gmcpSubscribers: 21, perLineEvents: 1, perCommandEvents: 2 },
  tt: { actions: T.length, benchMatching: T.filter((t) => t.k === 'bench').length, aliases: A.length, aliasesLive: new Set(A.map((a) => a.n)).size, highlights: HL.length, substitutes: SUB.length, macros: FKEYS.length, tickers: 1, gmcpEvents: GMCP.length, otherEvents: 4, byKind: Object.fromEntries([...new Set(T.map((t) => t.k))].map((k) => [k, T.filter((t) => t.k === k).length])) },
  powwow: { triggers: T.length, actions: T.length - 1, prompts: 1, benchMatching: T.filter((t) => t.k === 'bench').length, logAction: 1, aliases: A.length, marks: HL.length, substitutes: PW_SUB.length, binds: PW_KEYS.length, walkBinds: 8, delays: 1, gmcpHandlers: 0, stateWrites: 'one per prompt (stand-in for Char.Vitals)',
    notMirrored: ['GMCP: powwow refuses it (DONT GMCP), so no 16 package handlers, no 21 subscribers, no Char.Vitals state from GMCP (stand-in: the prompt trigger writes the state line)',
      'no end anchor: the trailing $ of 165 of the 168 patterns is dropped; {d} (2 patterns) matches a word',
      'substitutions have fixed text (no captured part)',
      'sent commands: #record (stdio, buffered, no stamp) instead of a per-command log line; no command counter',
      'stamps: powwow timer (ms since start), not the wall clock',
      'aliases are found by name in a hash table, not tried one by one',
      'the 4 Hz delay makes powwow clear and redraw the prompt row each time (terminal output 4 times a second)'] },
  mudlet: { triggers: T.length, highlightTriggers: HL.length, substitutionTriggers: SUB.length, logTrigger: 1, aliases: A.length, keys: QTKEY.length, timers: 1, gmcpHandlers: GMCP.length + 21, otherHandlers: 2 },
};
fs.writeFileSync(path.join(here, 'counts.json'), JSON.stringify(counts, null, 1) + '\n');
console.log(JSON.stringify(counts));
