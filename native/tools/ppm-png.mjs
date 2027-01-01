// Just enough of PNG and PPM for pictures of the app: RGB, 8 bits. { w, h, px }.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

export function readPpm(b) {
  const m = /^P6 (\d+) (\d+) 255\n/.exec(b.toString('latin1', 0, 40));
  if (!m) throw new Error('not a picture of the app');
  const [w, h] = [+m[1], +m[2]];
  const px = b.subarray(m[0].length);
  if (px.length !== w * h * 3) throw new Error('half a picture');
  return { w, h, px };
}

export function writePng({ w, h, px }) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [n, c] = [Buffer.alloc(4), Buffer.alloc(4)];
    n.writeUInt32BE(data.length);
    c.writeUInt32BE(crc32(body));
    return Buffer.concat([n, body, c]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  // Each row as the difference from the one above (filter 2).
  const n = w * 3;
  const rows = Buffer.alloc((n + 1) * h);
  for (let y = 0; y < h; y++) {
    rows[y * (n + 1)] = 2;
    for (let x = 0; x < n; x++) rows[y * (n + 1) + 1 + x] = px[y * n + x] - (y ? px[(y - 1) * n + x] : 0);
  }
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Only what `writePng` writes. */
export function readPng(b) {
  let [w, h] = [0, 0];
  const data = [];
  for (let at = 8; at < b.length; ) {
    const n = b.readUInt32BE(at);
    const type = b.toString('latin1', at + 4, at + 8);
    const body = b.subarray(at + 8, at + 8 + n);
    if (type === 'IHDR') {
      [w, h] = [body.readUInt32BE(0), body.readUInt32BE(4)];
      if (body[8] !== 8 || body[9] !== 2) throw new Error('not one of ours: 8-bit RGB');
    }
    if (type === 'IDAT') data.push(body);
    at += n + 12;
  }
  const rows = inflateSync(Buffer.concat(data));
  const n = w * 3;
  const px = Buffer.alloc(n * h);
  for (let y = 0; y < h; y++) {
    if (rows[y * (n + 1)] !== 2) throw new Error('not one of ours: made with scenes.mjs --update');
    for (let x = 0; x < n; x++) px[y * n + x] = rows[y * (n + 1) + 1 + x] + (y ? px[(y - 1) * n + x] : 0);
  }
  return { w, h, px };
}
