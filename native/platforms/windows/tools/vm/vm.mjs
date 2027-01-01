// A Windows of its own on this machine, with no window here: QEMU, and an agent in it that does what it is asked.
//   node vm.mjs make <windows.iso>   puts Windows in on a new disk (some 20 min) and leaves it running
//   node vm.mjs start                starts it (stays in the foreground, as `make`: run it in the background)
//   node vm.mjs run <file.ps1 | ->   runs PowerShell in it as the player, says what it said, ends as it ended
//   node vm.mjs shot <out.png>       its screen
//   node vm.mjs key <ctrl-alt-delete…>   QEMU's names, one press for each argument
//   node vm.mjs click <x> <y>      the left button there, in the picture's px
//   node vm.mjs stop
// In the machine, http://10.0.2.2:8191/file/<name> is what lies in <WC_VM>/files.
// Folder: WC_VM (~/.cache/webcockpit-native-windows/vm). QEMU: WC_QEMU, a folder that holds usr/, or the system's.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const PORT = 8191;
const cache = path.join(os.homedir(), '.cache/webcockpit-native-windows');
const vm = process.env.WC_VM ?? path.join(cache, 'vm');
const own = process.env.WC_QEMU ?? (fs.existsSync(path.join(cache, 'qemu/root/usr')) ? path.join(cache, 'qemu/root') : '');
const usr = path.join(own || '/', 'usr');
const env = own ? { ...process.env, LD_LIBRARY_PATH: `${usr}/lib`, QEMU_MODULE_DIR: `${usr}/lib/qemu` } : process.env;
const at = (f) => path.join(vm, f);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Asks the machine itself (QMP). */
function qmp(...asks) {
  return new Promise((done, fail) => {
    const s = net.createConnection(at('qmp'));
    const queue = [{ execute: 'qmp_capabilities' }, ...asks];
    let text = '';
    s.on('error', fail);
    s.on('data', (d) => {
      text += d;
      for (let i; (i = text.indexOf('\n')) >= 0; ) {
        const m = JSON.parse(text.slice(0, i));
        text = text.slice(i + 1);
        if (m.error) return fail(new Error(m.error.desc));
        if (!m.QMP && !('return' in m)) continue;
        const next = queue.shift();
        if (!next) return s.end(), done();
        s.write(JSON.stringify(next) + '\n');
      }
    });
  });
}
const press = (keys) => ({ execute: 'send-key', arguments: { keys: keys.split('-').map((data) => ({ type: 'qcode', data })) } });

const body = async (req) => {
  const all = [];
  for await (const c of req) all.push(c);
  return Buffer.concat(all).toString();
};

/** The machine, and what stands between it and the other commands. */
async function serve(iso) {
  fs.mkdirSync(at('files'), { recursive: true });
  const [asks, waiting] = [[], new Map()];
  let [n, idle] = [0, null];
  const give = () => {
    if (idle && asks.length) {
      idle.end(JSON.stringify(asks.shift()));
      idle = null;
    }
  };
  let heard = false;
  const server = http.createServer(async (req, res) => {
    if (req.url === '/next') {
      if (!heard) console.log('Windows is up');
      heard = true;
      idle?.end('{}');
      idle = res;
      res.on('close', () => idle === res && (idle = null));
      setTimeout(() => idle === res && (res.end('{}'), (idle = null)), 25_000);
      give();
    } else if (req.url === '/said') {
      const said = await body(req);
      waiting.get(JSON.parse(said).id)?.end(said);
      res.end();
    } else if (req.url === '/run') {
      const id = ++n;
      waiting.set(id, res);
      asks.push({ id, script: await body(req) });
      give();
    } else if (req.url.startsWith('/file/')) {
      const file = at(path.join('files', path.basename(decodeURIComponent(req.url))));
      if (!fs.existsSync(file)) return res.writeHead(404).end();
      res.writeHead(200, { 'content-length': fs.statSync(file).size });
      fs.createReadStream(file).pipe(res);
    } else res.writeHead(404).end();
  });
  server.requestTimeout = 0;
  await new Promise((ok, no) => server.on('error', no).listen(PORT, '127.0.0.1', ok));

  const disk = at('windows.qcow2');
  const args = [
    '-name', 'cockpit-windows', '-machine', 'q35,accel=kvm,smm=off', '-cpu', 'host,hv_relaxed,hv_vapic,hv_spinlocks=0x1fff,hv_time', '-smp', '4', '-m', '6G',
    ...(own ? ['-L', `${usr}/share/qemu`] : []),
    '-drive', `if=pflash,format=raw,readonly=on,file=${usr}/share/edk2/x64/OVMF_CODE.4m.fd`, '-drive', `if=pflash,format=raw,file=${at('efi.fd')}`,
    '-drive', `if=none,id=disk,format=qcow2,discard=unmap,file=${disk}`, '-device', 'ide-hd,drive=disk,bus=ide.0,bootindex=0',
    '-nic', 'user,model=e1000e', '-device', 'VGA,edid=on,xres=1920,yres=1080', '-device', 'qemu-xhci', '-device', 'usb-tablet',
    '-display', 'none', '-qmp', `unix:${at('qmp')},server=on,wait=off`, '-rtc', 'base=localtime',
  ];
  if (iso) {
    if (fs.existsSync(disk)) throw new Error(`${disk} is there already: remove it for a new one`);
    fs.copyFileSync(`${usr}/share/edk2/x64/OVMF_VARS.4m.fd`, at('efi.fd'));
    fs.chmodSync(at('efi.fd'), 0o600);
    const made = spawnSync(`${usr}/bin/qemu-img`, ['create', '-q', '-f', 'qcow2', disk, '64G'], { env, stdio: 'inherit' });
    if (made.status) throw new Error('no disk');
    const answers = at('answers');
    fs.mkdirSync(answers, { recursive: true });
    for (const f of ['autounattend.xml', 'agent.ps1']) fs.copyFileSync(path.join(import.meta.dirname, f), path.join(answers, f));
    args.push('-drive', `if=none,id=cd,media=cdrom,readonly=on,file=${iso}`, '-device', 'ide-cd,drive=cd,bus=ide.1,bootindex=1');
    args.push('-drive', `if=none,id=answers,format=raw,readonly=on,file=fat:${answers}`, '-device', 'usb-storage,drive=answers,removable=on');
  }
  const machine = spawn('nice', ['-n', '5', `${usr}/bin/qemu-system-x86_64`, ...args], { env, stdio: ['ignore', 'inherit', 'inherit'] });
  machine.on('exit', (code) => process.exit(code ?? 1));
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => machine.kill());
  // "Press any key to boot from CD": only the first time, for the disk is empty.
  for (let i = 0; iso && i < 30; i++) {
    await sleep(700);
    await qmp(press('ret')).catch(() => {});
  }
}

const [what, ...rest] = process.argv.slice(2);
if (what === 'make') await serve(path.resolve(rest[0]));
else if (what === 'start') await serve();
else if (what === 'run') {
  const script = fs.readFileSync(rest[0] === '-' ? 0 : rest[0], 'utf8');
  const said = await new Promise((ok, no) => {
    const r = http.request({ host: '127.0.0.1', port: PORT, path: '/run', method: 'POST' }, async (res) => ok(JSON.parse(await body(res))));
    r.on('error', no).end(script);
  });
  process.stdout.write(said.said ?? '');
  process.exitCode = said.code ?? 0;
} else if (what === 'shot') await qmp({ execute: 'screendump', arguments: { filename: path.resolve(rest[0]), format: 'png' } });
else if (what === 'key') await qmp(...rest.map(press));
else if (what === 'click') {
  // (The screen is always 1920 x 1080, and QEMU counts to 32767 over it.)
  const events = [['x', rest[0] / 1920], ['y', rest[1] / 1080]].map(([axis, v]) => ({ type: 'abs', data: { axis, value: Math.round(v * 32767) } }));
  const send = (events) => qmp({ execute: 'input-send-event', arguments: { events } });
  await send(events);
  await sleep(300);
  for (const down of [true, false]) (await send([{ type: 'btn', data: { button: 'left', down } }]), await sleep(60));
} else if (what === 'stop') await qmp({ execute: 'system_powerdown' });
else throw new Error('make <iso> | start | run <file.ps1 | -> | shot <out.png> | key <keys…> | click <x> <y> | stop');
