// The app itself in the virtual machine, against the stand-in on the real map (tools/lab-mume.ts), played by a --play file: its pictures, what it said and its log.txt come back.
//   node app.mjs install <setup.exe>            puts it in as a player does (over the one that is there)
//   node app.mjs <steps> <folder> [options]     each `snap name` in the steps becomes <folder>/name.png; `shot name` last ends the app as it ends by itself
//                      `-` for steps: nobody plays it (vm.mjs key, click), and the panes' own windows are drawn, which --play leaves white; ends at --limit
//     --name <n>       its folder in the machine (`try`): the same name again is the next start of the same app
//     --from <folder>  begins with a copy of this folder; without, and with no --name of before, it is a new player
//     --login          logs in to the stand-in first, and goes in from the start page
//     --size <WxH>     the window (1716x1056); `own`: as the app chooses
//     --limit <s>      so long it may take (300)
//     --screen         the machine's whole screen too, just before the end (screen.png)
//     --kill           ended hard after the last step, as when the power goes, and not closed
//     -- <arguments>   the app's own, as they are
// The machine is started before (vm.mjs start).
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const native = path.resolve(import.meta.dirname, '../../../..');
const vm = process.env.WC_VM ?? path.join(os.homedir(), '.cache/webcockpit-native-windows/vm');
// (Never waited for with the thread held: what comes back comes to this program.)
const run = (script) => new Promise((ok) => {
  const p = spawn('node', [path.join(import.meta.dirname, 'vm.mjs'), 'run', '-'], { stdio: ['pipe', 'pipe', 'inherit'] });
  let said = '';
  p.stdout.on('data', (d) => (said += d));
  p.on('exit', (code) => ok(code ? `${said}\n(ended with ${code})` : said));
  p.stdin.end(script);
});
const FETCH = "$ProgressPreference = 'SilentlyContinue'; $ErrorActionPreference = 'Stop'\n";
const APP = '$app = "$env:LOCALAPPDATA\\Programs\\MUME Cockpit\\mumecockpit.exe"\n';
const [first, second, ...more] = process.argv.slice(2);
if (!second) { console.error('app.mjs install <setup.exe> | app.mjs <steps> <folder> [--name …]'); process.exit(1); }

if (first === 'install') {
  fs.copyFileSync(second, path.join(vm, 'files/setup.exe'));
  console.log(await run(`${FETCH}${APP}Invoke-WebRequest http://10.0.2.2:8191/file/setup.exe -OutFile $env:TEMP\\setup.exe
$p = Start-Process "$env:TEMP\\setup.exe" -ArgumentList '/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/CURRENTUSER' -PassThru; $p.WaitForExit(); "installer: $($p.ExitCode)"
"version: $((Get-Item $app).VersionInfo.ProductVersion), $((Get-Item $app).LastWriteTime)"`));
  process.exit(0);
}
const cut = more.indexOf('--'), own = cut < 0 ? [] : more.slice(cut + 1), opts = cut < 0 ? more : more.slice(0, cut);
const has = (k) => opts.includes(k), of = (k, or) => (has(k) ? opts[opts.indexOf(k) + 1] : or);
const name = of('--name', 'try'), out = path.resolve(second), size = of('--size', '1716x1056'), limit = +of('--limit', 300);
fs.mkdirSync(out, { recursive: true });

// What comes back.
const got = [];
const server = http.createServer(async (q, r) => {
  const all = [];
  for await (const c of q) all.push(c);
  const file = path.join(out, path.basename(decodeURIComponent(q.url)));
  fs.writeFileSync(file, Buffer.concat(all));
  got.push(file);
  r.end();
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const back = server.address().port, port = 20000 + Math.floor(Math.random() * 20000);
const game = spawn('node', [path.join(native, 'tools/lab-mume.ts'), port, limit + 60], { stdio: ['ignore', 'pipe', 'inherit'] });
let heard = '';
game.stdout.on('data', (d) => (heard += d));
for (let i = 0; !heard.includes('rooms') && i < 200; i++) await new Promise((r) => setTimeout(r, 100));

const login = has('--login') ? 'until By what name\ntype Gittan\nkey Enter\nuntil pass phrase\ntype pw\nkey Enter\nwait 1500\n' : '';
const free = first === '-';
const steps = `${login}${(free ? '' : fs.readFileSync(first, 'utf8')).replace(/^(snap|shot) (\S+)$/gm, '$1 @OUT@\\$2.ppm').trimEnd()}\n`;
fs.writeFileSync(path.join(vm, 'files/steps'), steps);
if (has('--from')) {
  fs.rmSync(path.join(vm, 'files/from.zip'), { force: true });
  const z = spawnSync('bsdtar', ['-a', '-cf', path.join(vm, 'files/from.zip'), '-C', path.resolve(of('--from')), '.']);
  if (z.status) throw new Error(String(z.stderr));
}
const shape = size === 'own' ? '' : `'--size','${size}@1',`;
const spoken = await run(`${FETCH}${APP}$d = "$env:TEMP\\app-${name}"; $o = "$d-out"
${has('--from') ? `if (Test-Path $d) { Remove-Item -Recurse -Force $d }
Invoke-WebRequest http://10.0.2.2:8191/file/from.zip -OutFile "$d.zip"; Expand-Archive "$d.zip" $d` : `New-Item -ItemType Directory -Force $d | Out-Null`}
if (Test-Path $o) { Remove-Item -Recurse -Force $o }
New-Item -ItemType Directory $o | Out-Null
$s = (Invoke-WebRequest -UseBasicParsing http://10.0.2.2:8191/file/steps).Content; if ($s -is [byte[]]) { $s = [Text.Encoding]::UTF8.GetString($s) }
[IO.File]::WriteAllText("$o\\steps", $s.Replace('@OUT@', $o))
$t = [Diagnostics.Stopwatch]::StartNew() # (Not the clock: Windows sets it now and then.)
$p = Start-Process $app -ArgumentList '--tcp','10.0.2.2:${port}','--dir',$d,${shape}${has('--login') ? "'--enter'," : ''}${free ? "'--after','1'" : "'--play',\"$o\\steps\""}${own.map((a) => `,'${a}'`).join('')} -PassThru -RedirectStandardError "$o\\said.txt" -RedirectStandardOutput "$o\\dump.txt"
$null = $p.Handle
$ends = $s -match '(?m)^(shot|close)'
$last = [regex]::Match($s, '(?m)^snap (\\S+)\\s*$', 'RightToLeft').Groups[1].Value.Replace('@OUT@', $o)
$n = 0
while (-not $p.HasExited -and $t.Elapsed.TotalSeconds -lt ${limit}) { Start-Sleep -Milliseconds 300; if (-not $ends -and $last -and (Test-Path $last)) { $n++; if ($n -gt 4) { break } } }
$secs = [int]$t.Elapsed.TotalSeconds
${has('--screen') ? `Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$b = New-Object Drawing.Bitmap 1920, 1080; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0, 0, 0, 0, $b.Size); $b.Save("$o\\screen.png")` : ''}
if ($p.HasExited) { "it ended by itself after $secs s with $($p.ExitCode)" } else { "it runs after $secs s: $([int]($p.WorkingSet64 / 1MB)) MB, $([int]$p.CPU) s of the processor"; ${has('--kill') ? 'Stop-Process -Id $p.Id -Force; Start-Sleep 1' : 'Stop-Process -Id $p.Id -Force; Start-Sleep 1; "ended hard, as the steps had no end of their own"'} }
if (Test-Path "$d\\log.txt") { Copy-Item "$d\\log.txt" $o }
foreach ($f in Get-ChildItem $o) { try { Invoke-WebRequest -UseBasicParsing -Method Post -InFile $f.FullName "http://10.0.2.2:${back}/$($f.Name)" | Out-Null } catch { "$($f.Name): $_" } }
exit 0`);
console.log(spoken.trim());
game.kill();
server.close();
fs.writeFileSync(path.join(out, 'game.txt'), heard);
for (const f of got) if (f.endsWith('.ppm')) {
  const png = f.replace(/ppm$/, 'png'), r = spawnSync('magick', [f, png]);
  if (!r.status) fs.rmSync(f), console.log(png);
}
process.exit(0);
