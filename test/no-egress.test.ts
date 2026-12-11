// The no-egress guard (Story 5.7; test/no-egress.mjs), preloaded into a child
// process as the e2e servers and CI's seed load preload it. The refused
// targets are 192.0.2.1 (TEST-NET-1, reserved for documentation, never
// routed) and names under `.invalid`, which never resolve: with the guard
// removed, the calls hang or fail without reaching any real host, and the
// tests fail on the missing log line.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { foreignOrigins } from '../e2e/origins.ts';
import { checkLog, isLoopback } from './no-egress.mjs';

const guard = pathToFileURL(path.join(import.meta.dirname, 'no-egress.mjs')).href;
const scratch = mkdtempSync(path.join(tmpdir(), 'peerless-no-egress-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

let runs = 0;

/** Runs `code` as an ES module in a child with the guard preloaded; returns its output and the log. */
function run(code: string): { stdout: string; stderr: string; status: number | null; log: ReturnType<typeof checkLog> } {
  runs += 1;
  const dir = path.join(scratch, `run-${runs}`);
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    env: { ...process.env, NODE_OPTIONS: `--import ${guard}`, PEERLESS_EGRESS_DIR: dir },
    encoding: 'utf8',
    timeout: 20_000,
  });
  const log = checkLog(dir, []); // a -e script has no argv of its own: any loaded process counts
  return { stdout: result.stdout, stderr: result.stderr, status: result.status, log };
}

describe('the no-egress guard', () => {
  it('reads loopback hosts as local and every other host as not', () => {
    for (const host of ['localhost', '127.0.0.1', '127.1.2.3', '::1', '[::1]', '::ffff:127.0.0.1', undefined, '']) expect(isLoopback(host)).toBe(true);
    for (const host of ['data.brreg.no', 'api.anthropic.com', '192.0.2.1', '0.0.0.0', '10.0.0.1', 'localhost.example']) expect(isLoopback(host)).toBe(false);
  });

  it('refuses fetch', () => {
    const { stdout, log } = run(`
      try { await fetch('http://192.0.2.1/', { signal: AbortSignal.timeout(5000) }); console.log('reached'); }
      catch (error) { console.log('failed', error.cause?.code ?? error.name); }
    `);
    expect(stdout.trim()).toBe('failed ECONNREFUSED');
    expect(log.refused).toEqual([{ via: 'net.Socket.connect', host: '192.0.2.1', port: '80', pid: expect.any(Number) }]);
    expect(log.marked).toBe(true);
  });

  it('refuses http.get and https.get', () => {
    const { stdout, log } = run(`
      import http from 'node:http';
      import https from 'node:https';
      const get = (lib, url) => new Promise((resolve) => {
        const req = lib.get(url, () => resolve('reached'));
        req.setTimeout(5000, () => req.destroy(new Error('timeout')));
        req.on('error', (error) => resolve(error.code ?? error.message));
      });
      console.log(await get(http, 'http://192.0.2.1/'), await get(https, 'https://192.0.2.1/'));
    `);
    expect(stdout.trim()).toBe('ECONNREFUSED ECONNREFUSED');
    expect(log.refused.map((r) => `${r.via} ${r.host}:${r.port}`)).toEqual([
      'net.Socket.connect 192.0.2.1:80',
      'tls.connect 192.0.2.1:443',
      'net.Socket.connect 192.0.2.1:443',
    ]);
  });

  it('refuses a raw net.connect and a name lookup', () => {
    const { stdout, log } = run(`
      import net from 'node:net';
      import dns from 'node:dns';
      const raw = await new Promise((resolve) => {
        const socket = net.connect({ host: '192.0.2.1', port: 5432 }, () => resolve('reached'));
        socket.setTimeout(5000, () => socket.destroy(new Error('timeout')));
        socket.on('error', (error) => resolve(error.code));
      });
      const looked = await new Promise((resolve) => dns.lookup('api.anthropic.invalid', (error) => resolve(error?.code ?? 'resolved')));
      const promised = await dns.promises.lookup('data.brreg.invalid').then(() => 'resolved', (error) => error.code);
      console.log(raw, looked, promised);
    `);
    expect(stdout.trim()).toBe('ECONNREFUSED ENOTFOUND ENOTFOUND');
    expect(log.refused.map((r) => `${r.via} ${r.host}`)).toEqual([
      'net.Socket.connect 192.0.2.1',
      'dns.lookup api.anthropic.invalid',
      'dns.promises.lookup data.brreg.invalid',
    ]);
  });

  // The local database listens on the loopback interface (127.0.0.1:54322 by the Supabase CLI's default). The unit
  // tests run before the database starts in CI, so a listener on 127.0.0.1 stands in for it here.
  it('lets the database connection through', () => {
    const { stdout, log } = run(`
      import net from 'node:net';
      import dns from 'node:dns';
      const server = net.createServer((socket) => socket.end('ok'));
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      const read = (host) => new Promise((resolve) => {
        const socket = net.connect({ host, port });
        let data = '';
        socket.on('data', (chunk) => { data += chunk; });
        socket.on('end', () => resolve(data));
        socket.on('error', (error) => resolve(error.code));
      });
      const local = await dns.promises.lookup('localhost');
      console.log(await read('127.0.0.1'), await read('localhost'), typeof local.address);
      server.close();
    `);
    expect(stdout.trim()).toBe('ok ok string');
    expect(log.refused).toEqual([]);
    expect(log.marked).toBe(true);
  });
});

describe('the browser side (e2e/fixtures.ts)', () => {
  it('names each request to another origin and none to the page’s own', () => {
    const own = 'http://localhost:3100';
    expect(
      foreignOrigins(
        [
          'http://localhost:3100/analyse/922425620',
          'http://localhost:3100/_next/static/chunks/a.js',
          'data:image/png;base64,AAAA',
          'blob:http://localhost:3100/1234',
          'https://data.brreg.no/regnskapsregisteret/regnskap/922425620',
          'http://localhost:3101/',
        ],
        own,
      ),
    ).toEqual(['https://data.brreg.no', 'http://localhost:3101']);
  });
});
