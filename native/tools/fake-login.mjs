// A quiet stand-in for MUME: asks for name and password (server echo on and
// off), then answers each command. node fake-login.mjs [port] [seconds]
import net from 'node:net';
const [port = 4712, secs = 20] = process.argv.slice(2).map(Number);
net.createServer((s) => {
  const GA = Buffer.from([255, 249]);
  s.setNoDelay(true);
  s.on('error', () => {});
  let step = 0;
  let buf = Buffer.alloc(0);
  s.write('Welcome to a stand-in for MUME.\r\n\r\nBy what name do you wish to be known? ');
  s.write(GA);
  const line = (l) => {
    process.stdout.write(`< ${JSON.stringify(l)}\n`);
    if (step === 0) {
      s.write(Buffer.concat([Buffer.from([255, 251, 1]), Buffer.from('Account pass phrase: '), GA]));
    } else if (step === 1) {
      s.write(Buffer.from([255, 252, 1]));
      s.write('\r\nReconnecting.\r\n');
      for (let i = 1; i <= 120; i++) s.write(`Old line ${i} of the evening's text.\r\n`);
      s.write('\r\no HP:Fine>');
      s.write(GA);
    } else if (l === 'quit') {
      return s.end('Goodbye.\r\n');
    } else {
      s.write(`You did: ${l}\r\n\r\no HP:Fine>`);
      s.write(GA);
    }
    step++;
  };
  s.on('data', (d) => {
    // Telnet commands out: IAC SB … IAC SE and IAC x y.
    buf = Buffer.concat([buf, d]);
    let t = buf.toString('latin1').replace(/\xff\xfa[^]*?\xff\xf0/g, '').replace(/\xff[\xfb-\xfe]./gs, '');
    const parts = t.split(/\r?\n/);
    buf = Buffer.from(parts.pop(), 'latin1');
    parts.forEach(line);
  });
}).listen(port, '127.0.0.1');
setTimeout(() => process.exit(0), secs * 1000);
