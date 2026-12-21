// The command line of spin.mjs (see its header): one scenario of scenarios.mjs, one Firefox, everything closed after.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { BASE, Fx, MPORT, OUT, START_C, machine, read, sh, sleep, startServers, temp } from './spin.mjs';
import { scenarios } from './scenarios.mjs';

const WSN = 10; // an empty workspace for the measured window; the owner's is put back at the end
const a = process.argv.slice(2), opt = (k, d) => (a.includes(`--${k}`) ? a[a.indexOf(`--${k}`) + 1] : d);
const name = a[0];
if (!scenarios[name]) { console.log(Object.keys(scenarios).join('\n')); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const LOCK = path.join(BASE, 'RUNNING');
if (fs.existsSync(LOCK) && fs.existsSync(`/proc/${read(LOCK)}`)) { console.error(`another run (${read(LOCK)}) is going`); process.exit(1); }
if (sh('ss', ['-ltnH', `sport = :${MPORT}`])) { console.error(`port ${MPORT} is taken: a Firefox left over?`); process.exit(1); }
fs.writeFileSync(LOCK, String(process.pid));
const inhibit = spawn('systemd-inhibit', ['--what=idle:sleep', '--who=fxspin', '--why=measurement', 'sleep', '900'], { stdio: 'ignore' });
const ws0 = machine().ws; const goWs = (n) => sh('hyprctl', ['dispatch', `hl.dsp.focus({ workspace = ${n} })`]); let fx = null, srv = null, over = false;
const end = async (code) => { if (over) return; over = true; if (fx) await fx.close(); srv?.close(); goWs(ws0); inhibit.kill(); fs.rmSync(LOCK, { force: true }); process.exit(code); };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => end(130));
process.on('uncaughtException', (e) => { console.error(e); end(1); }); process.on('unhandledRejection', (e) => { console.error(e); end(1); });
// ten readings in a row at or below START_C (a single one says little: the sensor jumps 10 C), three minutes at most
for (let i = 0, ok = 0; ok < 10 && i < 180; i++) { ok = temp() <= START_C ? ok + 1 : 0; await sleep(1000); }
const mc = machine(); const fr = opt('fr', '0');
const id = `${new Date().toISOString().slice(5, 19).replace(/[:T]/g, '')}-${name}${opt('label') ? '-' + opt('label') : ''}-fr${fr}`;
console.log(`== ${id}  ${sh('/usr/bin/firefox', ['--version'])}  ${JSON.stringify(mc)} start ${temp()} C`);
try {
  goWs(WSN); await sleep(500);
  srv = startServers();
  await scenarios[name]({ srv, ws0, goWs, WSN, opt, launch: async (o = {}) => (fx = await Fx.launch({ id, scenario: name, fr: fr === 'none' ? undefined : Number(fr), ...o })) });
  await end(0);
} catch (e) { console.error(`  FAILED ${e.message}`); await end(1); }
