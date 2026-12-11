import 'server-only';
// The request path's only database client (AD-3, AD-19). It connects as
// `reader`, the SELECT-only role, and READER_DATABASE_URL is read here and
// nowhere else (test/reader-url.test.ts). One client per process: it is kept
// on globalThis so a dev-server reload does not open a second pool. Every
// statement has a 5 s timeout (statement_timeout), because the request path
// is open and unauthenticated, and every transaction is read-only
// (default_transaction_read_only), so a request cannot write even by mistake;
// `reader` holds no write grant either (AD-3).
//
// postgres.js is used with its default types: int8 and numeric arrive as
// strings and are parsed by src/engine/inputs.ts (AD-8). Do not add a
// `types` or `transform` option that turns them into numbers
// (test/db/read-types.test.ts).
import postgres from 'postgres';

export type ReaderSql = postgres.Sql;

const holder = globalThis as typeof globalThis & { peerlessReaderSql?: ReaderSql };

/** The shared reader client, created on first use. Throws when READER_DATABASE_URL is unset. */
export function readerSql(): ReaderSql {
  if (holder.peerlessReaderSql === undefined) {
    const url = process.env.READER_DATABASE_URL;
    if (url === undefined || url === '') {
      throw new Error('READER_DATABASE_URL is not set; see .env.example and run `pnpm db:roles`');
    }
    holder.peerlessReaderSql = postgres(url, {
      max: 5,
      idle_timeout: 60,
      connect_timeout: 10,
      onnotice: () => {},
      // A fixed 0.1 s before a connection that failed is tried again
      // (Story 5.7; deferred-work.md, the db-down entry). postgres.js's default
      // backoff grows with every failure across the pool, up to 20 s, so with
      // the database down a later request waited 10-18 s before its read
      // could even fail, and the db-down e2e ran into Playwright's limit. A
      // request now fails as fast as the database refuses; a reconnect is
      // tried only when a request reads, never in a loop.
      backoff: () => 0.1,
      // The request path is open to anyone: no query may hold a connection
      // longer than five seconds, and no transaction may write.
      connection: { application_name: 'peerless-web', statement_timeout: 5000, default_transaction_read_only: true },
    });
  }
  return holder.peerlessReaderSql;
}
