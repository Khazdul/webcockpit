// Stage 101 (the account mark, M65): the e2e fake of the account API (tests/e2e/cloud-account-fake.ts) behind a
// plain Node HTTP handler, so a production build served by `vite preview` can log in and sync in any browser
// (the system Firefox over Marionette has no `page.route`). The routing is fakeAccountApi's, for one device
// (one FakeBrowser: its cookie jar stands for the browser's). Bundled with esbuild by serve-bench.mjs.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { FakeAccountServer, seedAccount } from '../../../../tests/e2e/cloud-account-fake';

export const NAME = 'Olev';
export const PASSWORD = 'correct horse battery';

export async function makeFakeApi(): Promise<(req: IncomingMessage, res: ServerResponse, next: () => void) => void> {
  const server = new FakeAccountServer();
  server.flags = { accounts: true, sync: true };
  await seedAccount(server, NAME, PASSWORD);
  const browser = server.browser();
  const body = (req: IncomingMessage): Promise<Buffer> =>
    new Promise((res) => {
      const parts: Buffer[] = [];
      req.on('data', (c: Buffer) => parts.push(c));
      req.on('end', () => res(Buffer.concat(parts)));
    });
  return (req, res, next) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
    if (!url.pathname.startsWith('/api/')) return next();
    void (async () => {
      const buf = await body(req);
      res.on('finish', () => {
        if (process.env.WC_FAKE_LOG) console.log(`${new Date().toISOString().slice(11, 23)} ${req.method} ${url.pathname} ${res.statusCode}`);
      });
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers[k.toLowerCase()] = v;
      const json = (status: number, b: unknown, h: Record<string, string> = {}): void => {
        res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...h });
        res.end(JSON.stringify(b));
      };
      const empty = (status: number, h: Record<string, string> = {}): void => {
        res.writeHead(status, h);
        res.end();
      };
      const drop = (): void => void req.socket.destroy();
      const fr = (b: string | null) => ({ method: req.method ?? 'GET', path: url.pathname, search: url.search, headers, body: b, origin: url.origin });
      const p = url.pathname;
      if (p === '/api/config') return json(200, server.config());
      if (p === '/api/beat') return empty(204);
      if (FakeAccountServer.isCommunityPath(p)) {
        const r = browser.communityRequest(fr(buf.length ? buf.toString('utf8') : null));
        if (r === 'offline') return drop();
        if (r.body === undefined) return empty(r.status);
        return json(r.status, r.body);
      }
      if (!p.startsWith('/api/auth/') && !p.startsWith('/api/u/')) return json(404, { error: 'not_found' });
      if (p.startsWith('/api/u/sync/')) {
        const r = browser.syncRequest(fr(null), buf.length ? new Uint8Array(buf) : null);
        if (r === 'offline') return drop();
        return json(r.status, r.body);
      }
      if (p === '/api/u/runs' || p.startsWith('/api/u/runs/')) {
        const r = await browser.runsRequest(fr(null), buf.length ? new Uint8Array(buf) : null);
        if (r === 'offline') return drop();
        if (r.body instanceof Uint8Array) {
          res.writeHead(r.status, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' });
          return res.end(Buffer.from(r.body));
        }
        return json(r.status, r.body);
      }
      if (p === '/api/u/pub' || p.startsWith('/api/u/pub/')) {
        const r = browser.pubRequest(fr(req.method === 'PATCH' ? buf.toString('utf8') : null), buf.length ? new Uint8Array(buf) : null);
        if (r === 'offline') return drop();
        if (r.body === undefined) return empty(r.status);
        return json(r.status, r.body);
      }
      const r = browser.request(fr(buf.length ? buf.toString('utf8') : null));
      if (r === 'offline') return drop();
      if (r === 'hang') return;
      if (r.body === undefined) return empty(r.status, r.headers ?? {});
      return json(r.status, r.body, r.headers);
    })().catch((e) => {
      res.writeHead(500);
      res.end(String(e));
    });
  };
}
