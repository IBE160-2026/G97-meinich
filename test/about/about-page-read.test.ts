// The about page's reads (Story 5.6, spec row 8): when the database client
// throws, the page still renders, with the data-age section and the coverage
// sentence saying the figures could not be read, and logs one line,
// about.dataAgeFailed, naming only the error's class and SQLSTATE, never the
// driver's message. When the reads succeed, it logs nothing.
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import nb from '../../src/messages/nb.json' with { type: 'json' };

class PostgresError extends Error {
  readonly code = '57P01';
}

const DRIVER_MESSAGE = 'terminating connection: select … register.filing';

const database = vi.hoisted(() => ({ down: true }));

vi.mock('server-only', () => ({}));
vi.mock('../../src/server/db.ts', () => ({
  readerSql: () => {
    if (database.down) throw new PostgresError(DRIVER_MESSAGE);
    const sql = async () => [{ code: '99.999', beskrivelse: 'Prøvebransje' }];
    return Object.assign(sql, {
      unsafe: async () => [
        {
          filings_from: new Date('2026-10-02T10:00:00Z'),
          filings_to: new Date('2026-10-03T10:00:00Z'),
          documents_from: null,
          documents_to: null,
          dataset: 'demo',
        },
      ],
    });
  },
}));
// The page awaits connection() first; outside a request it would throw.
vi.mock('next/server', () => ({ connection: async () => {} }));

const { default: AboutPage } = await import('../../src/app/slik-fungerer-peerless/page.tsx');

afterEach(() => {
  vi.restoreAllMocks();
});

const renderPage = async () => renderToStaticMarkup(await AboutPage());

describe('the about page reads', () => {
  it('a failed read renders the page, says so twice and logs about.dataAgeFailed', async () => {
    database.down = true;
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const html = await renderPage();
    expect(html).toContain(`<div data-testid="about-age"><p class="m-0">${nb['about.age.failed']}</p></div>`);
    expect(html).toContain(`data-testid="about-limit-coverage">${nb['about.age.failed']}</li>`);
    expect(html).not.toContain('terminating');
    expect(error.mock.calls).toEqual([['{"level":"error","event":"about.dataAgeFailed","failure":"PostgresError 57P01"}']]);
  });

  it('a read that succeeds logs nothing and shows the dates', async () => {
    database.down = false;
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const html = await renderPage();
    expect(html).toContain('mellom 2. okt. 2026 og 3. okt. 2026.');
    expect(html).toContain('Peerless dekker foreløpig bare prøvebransje (99.999).');
    expect(html).not.toContain(nb['about.age.failed']);
    expect(error.mock.calls).toEqual([]);
  });
});
