// Times "send a line at the login prompt -> first reply byte / last reply byte" over
// MUME's two transports. No login. Usage: node probe.mjs [samples]
import tls from 'node:tls';
const N = Number(process.argv[2] ?? 12);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function openTls() {
  return new Promise((res, rej) => {
    const s = tls.connect({ host: 'mume.org', port: 4242, servername: 'mume.org' }, () => {
      s.setNoDelay(true);
      const c = { name: 'tls4242', onData: null, send: (b) => s.write(b), close: () => s.destroy() };
      s.on('data', (d) => c.onData?.(d));
      res(c);
    });
    s.on('error', rej);
  });
}
function openWs() {
  return new Promise((res, rej) => {
    const ws = new WebSocket('wss://mume.org/ws-play/', ['binary']);
    ws.binaryType = 'arraybuffer';
    const c = { name: 'ws443', onData: null, send: (b) => ws.send(b), close: () => ws.close() };
    ws.onmessage = (e) => c.onData?.(Buffer.from(e.data));
    ws.onopen = () => res(c);
    ws.onerror = () => rej(new Error('ws error'));
  });
}
function fire(c, line) {
  const r = { first: 0, last: 0, chunks: 0, bytes: 0, text: '', t0: 0 };
  c.onData = (d) => { const t = performance.now(); if (!r.first) r.first = t; r.last = t; r.chunks++; r.bytes += d.length; r.text += d.toString('latin1'); };
  r.t0 = performance.now();
  c.send(Buffer.from(line + '\r\n'));
  return r;
}
const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const conns = [await openTls(), await openWs()];
for (const c of conns) c.onData = () => {};
await sleep(1500); // banner
const rows = [];
for (let i = 0; i < N; i++) {
  const line = i % 2 ? 'n' : 'Qzxprobe';
  const order = (i >> 1) % 2 ? conns : conns.slice().reverse();
  const rs = order.map((c) => [c.name, fire(c, line)]); // both within the same instant
  await sleep(350 + Math.random() * 300);
  const o = Object.fromEntries(rs);
  if (i < 2) console.log(JSON.stringify(o.ws443.text.slice(0, 100)));
  if (!o.ws443.first || !o.tls4242.first) { console.log('no reply', i); continue; }
  rows.push({ tls: o.tls4242.first - o.tls4242.t0, ws: o.ws443.first - o.ws443.t0, wsLast: o.ws443.last - o.ws443.t0, tlsLast: o.tls4242.last - o.tls4242.t0, wc: o.ws443.chunks, tc: o.tls4242.chunks });
}
const d = rows.map((r) => r.ws - r.tls);
console.log('pairs', rows.length);
console.log('tls first: med', med(rows.map((r) => r.tls)).toFixed(1), 'min', Math.min(...rows.map((r) => r.tls)).toFixed(1), 'max', Math.max(...rows.map((r) => r.tls)).toFixed(1));
console.log('ws  first: med', med(rows.map((r) => r.ws)).toFixed(1), 'min', Math.min(...rows.map((r) => r.ws)).toFixed(1), 'max', Math.max(...rows.map((r) => r.ws)).toFixed(1));
console.log('ws - tls (paired): med', med(d).toFixed(1), 'min', Math.min(...d).toFixed(1), 'max', Math.max(...d).toFixed(1));
console.log('chunks ws/tls max', Math.max(...rows.map((r) => r.wc)), Math.max(...rows.map((r) => r.tc)));
console.log(rows.map((r) => r.tls.toFixed(0) + '/' + r.ws.toFixed(0)).join(' '));
for (const c of conns) c.close();
