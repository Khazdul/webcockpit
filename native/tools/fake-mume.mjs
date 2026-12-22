// A small stand-in for MUME on 127.0.0.1 for smoke checks: colours, a wide
// line, a prompt, then a line every 200 ms. node fake-mume.mjs [port] [seconds]
// ROOMS=1: each line comes with a step between two rooms of the map's.
import net from 'node:net';
const [port = 4711, secs = 6] = process.argv.slice(2).map(Number);
net.createServer((s) => {
  s.setNoDelay(true);
  s.on('error', () => {});
  s.write(Buffer.from([255, 251, 201]));
  s.write('\r\n\x1b[32mVale of the Anduin\x1b[0m\r\nThe river runs broad and slow here between meadows of tall grass. '.repeat(1) + 'Far to the west the peaks of the Misty Mountains stand against the sky, and an old road follows the bank towards the Carrock. '.repeat(3) + '\r\n\x1b[1;33mA sturdy pack horse\x1b[0m is standing here.\r\n\x1b[38;5;208mxterm orange\x1b[0m \x1b[38;2;90;200;250mtruecolour\x1b[0m \x1b[7minverse\x1b[0m \x1b[4munderlined\x1b[0m åäö ─│┌┐█▒ ó\r\n\r\no HP:Fine>');
  s.write(Buffer.from([255, 249]));
  let n = 0;
  const t = setInterval(() => { console.log('sent', (performance.timeOrigin + performance.now()) % 86400000); if (process.env.ROOMS) s.write(Buffer.concat([Buffer.from([255, 250, 201]), Buffer.from(`Room.Info {"id":${n % 2 ? 5762513 : 8466439},"name":"${n % 2 ? "Valley's End" : 'Mouth of the Valley'}"}`), Buffer.from([255, 240])])); s.write(`\r\nLine ${++n}: \x1b[31man orc\x1b[0m arrives from the north.\r\no HP:Fine>`); }, 200);
  s.on('close', () => clearInterval(t));
  s.on('data', (d) => process.stdout.write(`< ${JSON.stringify(d.toString('latin1'))}\n`));
}).listen(port, '127.0.0.1');
setTimeout(() => process.exit(0), secs * 1000);
