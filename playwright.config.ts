import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Renders the production build (`pnpm build` first), the same way the README
// runs the app. Two servers run the same build:
// - port 3100 with the database from .env, for every spec but one;
// - port 3101 with READER_DATABASE_URL pointing at a closed port, for
//   e2e/db-down.spec.ts: the front page and the analysis answer 500 with the
//   lookup-error state, and the search endpoint 500 {}.
//
// e2e/failed-subject.spec.ts (Story 2.9), e2e/synthetic-currency.spec.ts
// (Story 2.10) and e2e/synthetic-documents.spec.ts (Story 3.1b) each commit
// synthetic companies to the local database for their own run and remove
// them after (e2e/synthetic.ts); since Story 4.4 the last also commits one
// explanation row for its subject, which goes with the company. They form a
// project of their own that depends on the other two, so it runs last and no
// other spec sees them; the global setup removes any a crashed run left
// behind before any project starts.
//
// One worker, locally and on CI (Story 2.10): full runs with Playwright's
// default worker count stopped on low memory in Stories 2.7 and 2.8 (each
// worker a Chromium beside the two production servers), and passed with
// `--workers=1`. The setting lives here, not in a prompt.
const port = 3100;
const dbDownPort = 3101;
// Port 1 on the loopback interface: nothing listens, so every read is refused.
const UNREACHABLE_READER_URL = 'postgresql://reader:unreachable@127.0.0.1:1/postgres';

// No egress (Story 5.7; FR-73, AD-7): both servers preload test/no-egress.mjs,
// which refuses and logs every socket connect and every `dns.lookup` to a
// host off the loopback interface. The log directory is made once per run,
// here in the main process; the test workers inherit it through the
// environment, and e2e/global-teardown.ts fails the run on a refusal or a
// server that did not load the guard (a server reused from another run did
// not). Telemetry is off so Next.js has no reason to call out.
export const EGRESS_PORTS = [port, dbDownPort] as const;
process.env.PEERLESS_EGRESS_DIR ??= path.join(tmpdir(), `peerless-egress-${Date.now()}-${process.pid}`);
mkdirSync(process.env.PEERLESS_EGRESS_DIR, { recursive: true });
const NO_EGRESS = {
  NODE_OPTIONS: '--import ./test/no-egress.mjs',
  NEXT_TELEMETRY_DISABLED: '1',
  // Insurance only (Story 5.9, deferred-work L608): no pnpm or npm update check if a wrapper reads this.
  npm_config_update_notifier: 'false',
  PEERLESS_EGRESS_DIR: process.env.PEERLESS_EGRESS_DIR,
};

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  // Removes a synthetic company left by a crashed run before anything runs.
  globalSetup: './e2e/global-setup.ts',
  // The no-egress check, after every project, while the servers still run.
  globalTeardown: './e2e/global-teardown.ts',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'retain-on-failure',
  },
  // A layout or page-state check reads inside expect(…).toPass(), which
  // retries it until the page settles (Epic 3 retro action 8, issue #89).
  // Without a timeout it would retry until the test's own; this gives it the
  // web-first assertions' 5 s.
  expect: { toPass: { timeout: 5_000 } },
  projects: [
    {
      name: 'chromium',
      testIgnore: [/db-down\.spec\.ts/, /failed-subject\.spec\.ts/, /synthetic-currency\.spec\.ts/, /synthetic-documents\.spec\.ts/],
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${port}` },
    },
    {
      name: 'db-down',
      testMatch: /db-down\.spec\.ts/,
      // Story 5.7: a path that again takes 18 s fails here, not only at Playwright's 30 s (e2e/db-down.spec.ts).
      timeout: 15_000,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${dbDownPort}` },
    },
    {
      name: 'synthetic',
      testMatch: /(failed-subject|synthetic-currency|synthetic-documents)\.spec\.ts/,
      dependencies: ['chromium', 'db-down'],
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${port}` },
    },
  ],
  webServer: [
    {
      command: `pnpm start --port ${port}`,
      url: `http://localhost:${port}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: NO_EGRESS,
    },
    {
      command: `pnpm start --port ${dbDownPort}`,
      // /slik-fungerer-peerless answers 200 with the database down: the
      // header renders without its coverage, and the page says its data age
      // could not be read (Story 5.6).
      url: `http://localhost:${dbDownPort}/slik-fungerer-peerless`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { ...NO_EGRESS, READER_DATABASE_URL: UNREACHABLE_READER_URL },
    },
  ],
});
