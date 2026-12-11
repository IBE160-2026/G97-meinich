// Playwright's global teardown (Story 5.7; FR-73, AD-7): the no-egress check.
// It runs after every project and before the web servers stop. Both servers
// preload test/no-egress.mjs (playwright.config.ts); the run fails when the
// guard refused any connection, and when a server's process did not load the
// guard, so a missing preload, or a server reused from a run without it,
// cannot pass for a clean run.
//
// The log directory is removed after a passing check when playwright.config.ts
// made it (a `peerless-egress-*` directory in the OS temp directory), so runs
// do not pile up there; a failing check keeps it and names it.
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkLog } from '../test/no-egress.mjs';
import { EGRESS_PORTS } from '../playwright.config.ts';

export default function globalTeardown(): void {
  const dir = process.env.PEERLESS_EGRESS_DIR;
  if (dir === undefined || dir === '') throw new Error('no-egress: PEERLESS_EGRESS_DIR is not set; playwright.config.ts sets it');
  for (const port of EGRESS_PORTS) {
    const { refused, marked, loaded } = checkLog(dir, ['next', 'start', String(port)]);
    if (refused.length > 0) {
      throw new Error(
        `no-egress: ${refused.length} connection(s) refused: ${refused.map((r) => `${r.via} ${r.host}:${r.port ?? ''}`).join(', ')}; the log is kept in ${dir}`,
      );
    }
    if (!marked) {
      throw new Error(
        `no-egress: the server on port ${port} did not load test/no-egress.mjs (${loaded} processes did); stop any server left running and run again; the log is kept in ${dir}`,
      );
    }
  }
  const made = path.dirname(path.resolve(dir)) === path.resolve(tmpdir()) && path.basename(dir).startsWith('peerless-egress-');
  if (made) rmSync(dir, { recursive: true, force: true });
}
