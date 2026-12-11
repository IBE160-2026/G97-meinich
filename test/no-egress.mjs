// The no-egress guard (Story 5.7; FR-73, AD-7): preloaded with
// `NODE_OPTIONS=--import ./test/no-egress.mjs` into the built server in every
// e2e project (playwright.config.ts) and into CI's first `pnpm seed`, it
// refuses every socket connect and every `dns.lookup` to a host that is not
// the loopback interface, where the local database runs. Nothing a user
// reaches and nothing the seed load does may call the register or a model
// host; with this guard such a call fails and leaves a line in the log, so the
// run fails.
//
// It patches exactly four functions, at the lowest level Node offers to
// JavaScript (decision 7d): `net.Socket.prototype.connect` (which
// `net.connect`, `http.get`, `https.get`, `tls.connect` and `fetch`, through
// undici, all reach), `tls.connect`, `dns.lookup` and `dns.promises.lookup`.
// `dns.resolve*`, `dns.promises.resolve*` and `dns.Resolver` are not patched:
// they send a DNS query through c-ares, which reaches the configured resolver
// but no register or model host, and the connect that would follow the answer
// is refused by the `net.Socket.prototype.connect` patch (Story 5.9,
// deferred-work L612; no code in src/ or scripts/ calls them).
//
// With PEERLESS_EGRESS_DIR set, each process that loads it appends one line
// to `<dir>/loaded.log` (the marker: a missing preload fails the check), and
// each refusal one line to `<dir>/refused.log`: the call, the host and the
// port, nothing else. A refusal is also written to stderr.
//
// `node test/no-egress.mjs --check <dir> <argv-fragment>...` is the check: it
// exits 1 when refused.log holds a line, or when no loaded process's argv
// holds every fragment (e2e/global-teardown.ts runs the same check).
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import dns from 'node:dns';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import { pathToFileURL } from 'node:url';

export const LOADED_FILE = 'loaded.log';
export const REFUSED_FILE = 'refused.log';

/** Whether a host is on the loopback interface, where the local database runs. */
export function isLoopback(host) {
  if (host === undefined || host === null || host === '') return true; // Node's default host is localhost
  const h = String(host).toLowerCase().replace(/^\[|\]$/g, '');
  return h === 'localhost' || h === '::1' || h === '0:0:0:0:0:0:0:1' || /^127\.\d+\.\d+\.\d+$/.test(h) || /^::ffff:127\.\d+\.\d+\.\d+$/.test(h);
}

const dir = process.env.PEERLESS_EGRESS_DIR;

function append(file, line) {
  if (dir === undefined || dir === '') return;
  mkdirSync(dir, { recursive: true });
  appendFileSync(path.join(dir, file), `${JSON.stringify(line)}\n`);
}

function refuse(via, host, port) {
  const line = { via, host: String(host), port: port === undefined ? null : String(port), pid: process.pid };
  append(REFUSED_FILE, line);
  process.stderr.write(`no-egress: refused ${via} to ${line.host}${line.port === null ? '' : `:${line.port}`}\n`);
  return Object.assign(new Error(`no-egress: refused ${via} to ${line.host}`), { code: 'ECONNREFUSED' });
}

// The target of a connect call: {host, port}, or null for a local IPC path.
function targetOf(args) {
  let first = args[0];
  if (Array.isArray(first)) first = first[0]; // net.connect passes its normalised arguments
  if (first !== null && typeof first === 'object') {
    if (typeof first.path === 'string') return null;
    return { host: first.host ?? first.hostname, port: first.port };
  }
  if (typeof first === 'number' || (typeof first === 'string' && /^\d+$/.test(first))) {
    return { host: typeof args[1] === 'string' ? args[1] : undefined, port: first };
  }
  return null; // a path string: IPC
}

function install() {
  const connect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function guardedConnect(...args) {
    const target = targetOf(args);
    if (target !== null && !isLoopback(target.host)) {
      const error = refuse('net.Socket.connect', target.host, target.port);
      process.nextTick(() => this.destroy(error));
      return this;
    }
    return connect.apply(this, args);
  };

  const tlsConnect = tls.connect;
  tls.connect = function guardedTlsConnect(...args) {
    const target = targetOf(args);
    // The socket's own connect (patched above) refuses it; this line names the TLS call too.
    if (target !== null && !isLoopback(target.host) && args.every((a) => a?.socket === undefined)) {
      refuse('tls.connect', target.host, target.port);
    }
    return tlsConnect.apply(this, args);
  };

  const lookup = dns.lookup;
  dns.lookup = function guardedLookup(hostname, options, callback) {
    const cb = typeof options === 'function' ? options : callback;
    if (!isLoopback(hostname)) {
      const error = Object.assign(refuse('dns.lookup', hostname, undefined), { code: 'ENOTFOUND' });
      process.nextTick(() => cb(error));
      return {};
    }
    return lookup.call(this, hostname, options, callback);
  };

  const promisesLookup = dns.promises.lookup;
  dns.promises.lookup = function guardedPromisesLookup(hostname, options) {
    if (!isLoopback(hostname)) {
      return Promise.reject(Object.assign(refuse('dns.promises.lookup', hostname, undefined), { code: 'ENOTFOUND' }));
    }
    return promisesLookup.call(this, hostname, options);
  };

  syncBuiltinESMExports();
  append(LOADED_FILE, { pid: process.pid, argv: process.argv.slice(1) });
}

/** The check: refusal lines, and whether a loaded process's argv holds every fragment. */
export function checkLog(logDir, fragments) {
  const read = (file) => {
    const full = path.join(logDir, file);
    if (!existsSync(full)) return [];
    return readFileSync(full, 'utf8')
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => JSON.parse(line));
  };
  const refused = read(REFUSED_FILE);
  const loaded = read(LOADED_FILE);
  const marked = loaded.some((entry) => fragments.every((fragment) => entry.argv.some((arg) => String(arg).includes(fragment))));
  return { refused, marked, loaded: loaded.length };
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain && process.argv[2] === '--check') {
  const [, , , logDir, ...fragments] = process.argv;
  if (logDir === undefined || fragments.length === 0) {
    process.stderr.write('no-egress: usage: --check <dir> <argv-fragment>...\n');
    process.exitCode = 1;
  } else {
    const { refused, marked, loaded } = checkLog(logDir, fragments);
    if (refused.length > 0) {
      process.stderr.write(`no-egress: ${refused.length} refused connection(s): ${refused.map((r) => `${r.via} ${r.host}`).join(', ')}\n`);
      process.exitCode = 1;
    } else if (!marked) {
      process.stderr.write(`no-egress: no process with ${fragments.join(' ')} loaded the guard (${loaded} loaded); was it preloaded?\n`);
      process.exitCode = 1;
    } else {
      process.stdout.write(`no-egress: no connection refused; the guard was loaded (${loaded} processes)\n`);
    }
  }
} else {
  install();
}
